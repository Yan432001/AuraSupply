const crypto = require('crypto');
const db = require('../../config/utill/connection');
const SalesOrderModel = require('./sales_order.model');
const SalesModel = require('./sales.model');

/**
 * Normalize MySQL zero-dates ('0000-00-00' / 1899-11-29) to null
 */
function normalizeDateValue(val) {
  if (!val) return null;
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime()) || val.getFullYear() < 1970) return null;
    return val.toISOString().slice(0, 10);
  }
  const str = String(val).trim();
  if (!str || str.startsWith('0000-00-00') || str.startsWith('1899-')) return null;
  return str.slice(0, 10);
}

/**
 * Parse discount string ('10%' or '15') against a base amount
 */
function calculateDiscountAmount(rawDiscount, baseAmount) {
  if (rawDiscount === null || rawDiscount === undefined || rawDiscount === '') return 0;
  const str = String(rawDiscount).trim();
  if (str.endsWith('%')) {
    const pct = parseFloat(str.slice(0, -1));
    if (Number.isNaN(pct) || pct <= 0) return 0;
    return Number(((baseAmount * pct) / 100).toFixed(4));
  }
  const flat = parseFloat(str);
  return Number.isNaN(flat) || flat <= 0 ? 0 : Number(flat.toFixed(4));
}

/**
 * Quotes Model for Aura ERP
 * Replicated faithfully from AURA_v1 (Quotes.php & Quotes_model.php)
 * Workflow: Quotation (no stock deduction) -> Sale Order (no stock deduction) -> Sale Final Invoice (deducts stock)
 */
const QuotesModel = {
  /**
   * Generate next quotation reference number (e.g. QU-202611-0001)
   */
  async generateNextReference(customPrefix = null) {
    let prefix = customPrefix;
    if (!prefix) {
      try {
        const [st] = await db.query('SELECT quote_prefix FROM aura_settings LIMIT 1');
        const raw = String(st?.[0]?.quote_prefix || '').trim().replace(/[-/\s]+$/, '');
        prefix = raw || 'QU';
      } catch (_) {
        prefix = 'QU';
      }
    }

    const date = new Date();
    const yearMonth = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}`;
    const pattern = `${prefix}-${yearMonth}-%`;

    const [rows] = await db.query(
      `SELECT reference_no FROM aura_quotes WHERE reference_no LIKE ? ORDER BY id DESC LIMIT 1`,
      [pattern]
    );

    if (rows && rows.length > 0 && rows[0].reference_no) {
      const parts = String(rows[0].reference_no).split('-');
      const lastSeq = parseInt(parts[parts.length - 1], 10);
      if (!Number.isNaN(lastSeq)) {
        return `${prefix}-${yearMonth}-${String(lastSeq + 1).padStart(4, '0')}`;
      }
    }

    const [countRows] = await db.query(`SELECT COUNT(*) AS total FROM aura_quotes`);
    const nextNum = (countRows[0]?.total || 0) + 1;
    return `${prefix}-${yearMonth}-${String(nextNum).padStart(4, '0')}`;
  },

  /**
   * Get dropdown metadata for Quote forms & list filters
   */
  async getMetadata() {
    const baseMeta = await SalesModel.getMetadata();
    const nextReference = await this.generateNextReference();

    let salemans = [];
    try {
      const [uRows] = await db.query(
        `SELECT id, username, first_name, last_name, email
         FROM aura_users
         WHERE active = 1
         ORDER BY first_name ASC, username ASC
         LIMIT 200`
      );
      salemans = uRows.map((u) => ({
        id: u.id,
        name: [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username,
        username: u.username,
        email: u.email,
      }));
    } catch (_) {}

    let settings = { quotation: 1, sale_order: 1 };
    try {
      const [sRows] = await db.query(
        `SELECT quotation, sale_order, stok_sale_order, delivery, quote_prefix FROM aura_settings LIMIT 1`
      );
      if (sRows[0]) {
        settings = {
          quotation: Number(sRows[0].quotation) === 1,
          sale_order: Number(sRows[0].sale_order) === 1,
          stok_sale_order: Number(sRows[0].stok_sale_order) === 1,
          delivery: Number(sRows[0].delivery) === 1,
          quote_prefix: sRows[0].quote_prefix || 'QU',
        };
      }
    } catch (_) {}

    return {
      ...baseMeta,
      salemans,
      settings,
      nextReference,
      nextReferenceNo: nextReference,
    };
  },

  /**
   * Paginated list of Quotations with search, status, biller, warehouse, customer, date range & KPI metrics
   */
  async getQuotes({
    search = '',
    status = 'all',
    customer_id = null,
    biller_id = null,
    biller_ids = null,
    warehouse_id = null,
    saleman_by = null,
    start_date = null,
    end_date = null,
    sortBy = 'id',
    sortOrder = 'DESC',
    page = 1,
    limit = 20,
  } = {}) {
    const whereConditions = ['1=1'];
    const params = [];

    if (search && search.trim() !== '') {
      whereConditions.push(
        '(q.reference_no LIKE ? OR q.customer LIKE ? OR c.name LIKE ? OR c.phone LIKE ? OR q.note LIKE ? OR q.biller LIKE ?)'
      );
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term, term, term);
    }

    if (status && status !== 'all') {
      whereConditions.push('q.status = ?');
      params.push(status);
    }

    if (customer_id && customer_id !== 'all') {
      whereConditions.push('q.customer_id = ?');
      params.push(parseInt(customer_id, 10));
    }

    if (Array.isArray(biller_ids)) {
      if (biller_ids.length === 0) {
        whereConditions.push('1 = 0');
      } else if (biller_ids.length === 1) {
        whereConditions.push('q.biller_id = ?');
        params.push(parseInt(biller_ids[0], 10));
      } else {
        whereConditions.push(`q.biller_id IN (${biller_ids.map(() => '?').join(', ')})`);
        params.push(...biller_ids.map((id) => parseInt(id, 10)));
      }
    } else if (biller_id && biller_id !== 'all') {
      whereConditions.push('q.biller_id = ?');
      params.push(parseInt(biller_id, 10));
    }

    if (warehouse_id && warehouse_id !== 'all') {
      whereConditions.push('q.warehouse_id = ?');
      params.push(parseInt(warehouse_id, 10));
    }

    if (saleman_by && saleman_by !== 'all') {
      whereConditions.push('q.saleman_by = ?');
      params.push(parseInt(saleman_by, 10));
    }

    if (start_date) {
      whereConditions.push('DATE(q.date) >= ?');
      params.push(start_date);
    }
    if (end_date) {
      whereConditions.push('DATE(q.date) <= ?');
      params.push(end_date);
    }

    const whereClause = whereConditions.join(' AND ');

    const [metricsRows] = await db.query(
      `SELECT
        COUNT(*) AS total_quotes,
        COALESCE(SUM(q.grand_total), 0) AS total_value,
        COUNT(CASE WHEN q.status = 'pending' OR q.status IS NULL OR q.status = '' THEN 1 END) AS pending_count,
        COUNT(CASE WHEN q.status = 'sent' THEN 1 END) AS sent_count,
        COUNT(CASE WHEN q.status = 'completed' THEN 1 END) AS completed_count
       FROM aura_quotes q
       LEFT JOIN aura_companies c ON c.id = q.customer_id
       WHERE ${whereClause}`,
      params
    );

    const [countResult] = await db.query(
      `SELECT COUNT(*) AS total
       FROM aura_quotes q
       LEFT JOIN aura_companies c ON c.id = q.customer_id
       WHERE ${whereClause}`,
      params
    );
    const totalRecords = countResult[0]?.total || 0;

    const allowedSortColumns = {
      id: 'q.id',
      date: 'q.date',
      reference_no: 'q.reference_no',
      customer: 'q.customer',
      biller: 'q.biller',
      grand_total: 'q.grand_total',
      status: 'q.status',
      valid_day: 'q.valid_day',
    };
    const orderColumn = allowedSortColumns[sortBy] || 'q.id';
    const direction = String(sortOrder || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (safePage - 1) * safeLimit;

    const [rows] = await db.query(
      `SELECT
        q.id,
        q.date,
        q.reference_no,
        q.biller_id,
        q.biller,
        q.customer_id,
        q.customer,
        c.phone AS customer_phone,
        c.email AS customer_email,
        q.warehouse_id,
        w.name AS warehouse_name,
        q.total,
        q.product_discount,
        q.order_discount_id,
        q.order_discount,
        q.total_discount,
        q.product_tax,
        q.order_tax_id,
        q.order_tax,
        q.total_tax,
        q.shipping,
        q.grand_total,
        q.status,
        q.valid_day,
        q.note,
        q.internal_note,
        q.payment_note,
        q.saleman_by,
        q.service,
        q.attachment,
        u.username AS created_by_username,
        sm.username AS saleman_username,
        CONCAT(COALESCE(sm.first_name, ''), ' ', COALESCE(sm.last_name, '')) AS saleman_fullname,
        (SELECT COUNT(*) FROM aura_quote_items qi WHERE qi.quote_id = q.id) AS total_items
       FROM aura_quotes q
       LEFT JOIN aura_companies c ON c.id = q.customer_id
       LEFT JOIN aura_warehouses w ON w.id = q.warehouse_id
       LEFT JOIN aura_users u ON u.id = q.created_by
       LEFT JOIN aura_users sm ON sm.id = q.saleman_by
       WHERE ${whereClause}
       ORDER BY ${orderColumn} ${direction}
       LIMIT ? OFFSET ?`,
      [...params, safeLimit, offset]
    );

    const quotes = rows.map((r) => ({
      ...r,
      status: r.status || 'pending',
      valid_day: normalizeDateValue(r.valid_day),
      saleman_name:
        String(r.saleman_fullname || '').trim() ||
        r.saleman_username ||
        r.created_by_username ||
        null,
      total: parseFloat(r.total || 0),
      total_discount: parseFloat(r.total_discount || 0),
      total_tax: parseFloat(r.total_tax || 0),
      shipping: parseFloat(r.shipping || 0),
      grand_total: parseFloat(r.grand_total || 0),
      total_items: Number(r.total_items || 0),
    }));

    return {
      quotes,
      total: totalRecords,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(totalRecords / safeLimit)),
      metrics: {
        totalQuotes: Number(metricsRows[0]?.total_quotes || 0),
        totalValue: parseFloat(metricsRows[0]?.total_value || 0),
        pendingCount: Number(metricsRows[0]?.pending_count || 0),
        sentCount: Number(metricsRows[0]?.sent_count || 0),
        completedCount: Number(metricsRows[0]?.completed_count || 0),
      },
    };
  },

  /**
   * Single Quote by ID with full customer, biller, warehouse, saleman & item details
   */
  async getQuoteById(id) {
    const quoteId = parseInt(id, 10);
    if (!quoteId) return null;

    const [rows] = await db.query(
      `SELECT
        q.*,
        w.name AS warehouse_name,
        w.code AS warehouse_code,
        u.username AS created_by_name,
        u.email AS created_by_email,
        sm.username AS saleman_username,
        CONCAT(COALESCE(sm.first_name, ''), ' ', COALESCE(sm.last_name, '')) AS saleman_fullname
       FROM aura_quotes q
       LEFT JOIN aura_warehouses w ON w.id = q.warehouse_id
       LEFT JOIN aura_users u ON u.id = q.created_by
       LEFT JOIN aura_users sm ON sm.id = q.saleman_by
       WHERE q.id = ?`,
      [quoteId]
    );

    if (!rows || rows.length === 0) return null;
    const quote = rows[0];

    let customerDetails = null;
    if (quote.customer_id) {
      const [cRows] = await db.query(`SELECT * FROM aura_companies WHERE id = ?`, [quote.customer_id]);
      if (cRows.length > 0) customerDetails = cRows[0];
    }

    let billerDetails = null;
    if (quote.biller_id) {
      const [bRows] = await db.query(`SELECT * FROM aura_companies WHERE id = ?`, [quote.biller_id]);
      if (bRows.length > 0) billerDetails = bRows[0];
    }

    const [items] = await db.query(
      `SELECT
        qi.*,
        p.image AS product_image,
        p.unit AS product_base_unit_id,
        p.cost AS product_cost,
        u.name AS unit_name,
        u.code AS unit_code,
        COALESCE(wp.quantity, 0) AS qoh
       FROM aura_quote_items qi
       LEFT JOIN aura_products p ON p.id = qi.product_id
       LEFT JOIN aura_units u ON u.id = qi.product_unit_id
       LEFT JOIN aura_warehouses_products wp
         ON wp.product_id = qi.product_id AND wp.warehouse_id = COALESCE(qi.warehouse_id, ?)
       WHERE qi.quote_id = ?
       ORDER BY qi.id ASC`,
      [quote.warehouse_id || 1, quoteId]
    );

    return {
      ...quote,
      status: quote.status || 'pending',
      valid_day: normalizeDateValue(quote.valid_day),
      saleman_name:
        String(quote.saleman_fullname || '').trim() ||
        quote.saleman_username ||
        quote.created_by_name ||
        null,
      total: parseFloat(quote.total || 0),
      product_discount: parseFloat(quote.product_discount || 0),
      order_discount: parseFloat(quote.order_discount || 0),
      total_discount: parseFloat(quote.total_discount || 0),
      product_tax: parseFloat(quote.product_tax || 0),
      order_tax: parseFloat(quote.order_tax || 0),
      total_tax: parseFloat(quote.total_tax || 0),
      shipping: parseFloat(quote.shipping || 0),
      grand_total: parseFloat(quote.grand_total || 0),
      customerDetails,
      billerDetails,
      items: items.map((it) => ({
        ...it,
        net_unit_price: parseFloat(it.net_unit_price || it.unit_price || 0),
        unit_price: parseFloat(it.unit_price || it.net_unit_price || 0),
        real_unit_price: parseFloat(it.real_unit_price || it.unit_price || 0),
        quantity: parseFloat(it.quantity || 1),
        unit_quantity: parseFloat(it.unit_quantity || it.quantity || 1),
        item_discount: parseFloat(it.item_discount || 0),
        item_tax: parseFloat(it.item_tax || 0),
        subtotal: parseFloat(it.subtotal || 0),
        qoh: parseFloat(it.qoh || 0),
      })),
    };
  },

  /**
   * Compute normalized line items & totals matching AURA_v1 Quotes.php
   */
  async _computeQuoteFinancials(conn, data, items = []) {
    let itemsTotal = 0;
    let productDiscountTotal = 0;
    let productTaxTotal = 0;

    const processedItems = [];
    const warehouseId = parseInt(data.warehouse_id, 10) || 1;

    for (const it of items) {
      const qty = Math.max(0.0001, parseFloat(it.quantity || it.unit_quantity || 1));
      const unitQty = Math.max(0.0001, parseFloat(it.unit_quantity || qty));
      const basePrice = Math.max(0, parseFloat(it.real_unit_price ?? it.unit_price ?? it.net_unit_price ?? it.price ?? 0));
      const rawLineDisc = it.discount !== undefined && it.discount !== null && it.discount !== '' ? it.discount : it.item_discount;

      let lineDiscountTotal = 0;
      if (typeof rawLineDisc === 'string' && rawLineDisc.trim().endsWith('%')) {
        lineDiscountTotal = calculateDiscountAmount(rawLineDisc, basePrice * qty);
      } else if (it.item_discount !== undefined && it.item_discount !== null && !String(it.item_discount).includes('%')) {
        lineDiscountTotal = Math.max(0, parseFloat(it.item_discount) || 0);
      } else {
        lineDiscountTotal = calculateDiscountAmount(rawLineDisc, basePrice * qty);
      }

      const lineTaxTotal = Math.max(0, parseFloat(it.item_tax || 0));
      const netUnitPrice = qty > 0 ? Math.max(0, Number(((basePrice * qty - lineDiscountTotal) / qty).toFixed(4))) : basePrice;
      const effectiveUnitPrice = qty > 0 ? Number((netUnitPrice + lineTaxTotal / qty).toFixed(4)) : basePrice;
      const subtotal = Math.max(0, Number((basePrice * qty - lineDiscountTotal + lineTaxTotal).toFixed(4)));

      itemsTotal += basePrice * qty;
      productDiscountTotal += lineDiscountTotal;
      productTaxTotal += lineTaxTotal;

      processedItems.push({
        product_id: parseInt(it.product_id, 10) || 0,
        product_code: String(it.product_code || '').slice(0, 55),
        product_name: String(it.product_name || 'Item').slice(0, 255),
        product_type: String(it.product_type || 'standard').slice(0, 20),
        option_id: it.option_id ? parseInt(it.option_id, 10) : null,
        net_unit_price: netUnitPrice,
        unit_price: effectiveUnitPrice,
        real_unit_price: basePrice,
        quantity: qty,
        unit_quantity: unitQty,
        product_unit_id: it.product_unit_id || it.unit_id ? parseInt(it.product_unit_id || it.unit_id, 10) : null,
        product_unit_code: String(it.product_unit_code || it.unit_code || it.unit_name || 'Unit').slice(0, 10),
        warehouse_id: parseInt(it.warehouse_id, 10) || warehouseId,
        item_tax: lineTaxTotal,
        tax_rate_id: it.tax_rate_id ? parseInt(it.tax_rate_id, 10) : null,
        tax: String(it.tax || it.tax_rate_name || '').slice(0, 55),
        discount: String(rawLineDisc ?? '0').slice(0, 55),
        item_discount: lineDiscountTotal,
        subtotal,
        serial_no: String(it.serial_no || '').slice(0, 255),
        comment: it.comment || it.description || '',
      });
    }

    const netAfterItemTotals = Math.max(0, itemsTotal - productDiscountTotal + productTaxTotal);
    const orderDiscountId = String(data.order_discount_id ?? data.order_discount ?? '0').slice(0, 20);
    const orderDiscount = calculateDiscountAmount(orderDiscountId, netAfterItemTotals);
    const netAfterOrderDiscount = Math.max(0, netAfterItemTotals - orderDiscount);

    let orderTax = 0;
    const orderTaxId = data.order_tax_id ? parseInt(data.order_tax_id, 10) : null;
    if (data.order_tax !== undefined && data.order_tax !== null && Number(data.order_tax) > 0) {
      orderTax = parseFloat(data.order_tax) || 0;
    } else if (orderTaxId) {
      const [tRows] = await conn.query('SELECT rate, type FROM aura_tax_rates WHERE id = ?', [orderTaxId]);
      if (tRows[0]) {
        const rate = parseFloat(tRows[0].rate || 0);
        orderTax = Number(tRows[0].type) === 2 ? rate : Number(((netAfterOrderDiscount * rate) / 100).toFixed(4));
      }
    }

    const shipping = Math.max(0, parseFloat(data.shipping || 0));
    const totalDiscount = Number((productDiscountTotal + orderDiscount).toFixed(4));
    const totalTax = Number((productTaxTotal + orderTax).toFixed(4));
    const grandTotal = Math.max(
      0,
      Number((itemsTotal - totalDiscount + totalTax + shipping).toFixed(4))
    );

    return {
      processedItems,
      total: Number(itemsTotal.toFixed(4)),
      productDiscountTotal: Number(productDiscountTotal.toFixed(4)),
      orderDiscountId,
      orderDiscount,
      totalDiscount,
      productTaxTotal: Number(productTaxTotal.toFixed(4)),
      orderTaxId,
      orderTax,
      totalTax,
      shipping,
      grandTotal,
    };
  },

  /**
   * Create a new Quotation (NEVER deducts inventory)
   */
  async createQuote(data, items = [], userId = 1) {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const referenceNo =
        data.reference_no && String(data.reference_no).trim() !== ''
          ? String(data.reference_no).trim()
          : await this.generateNextReference();

      const customerId = parseInt(data.customer_id, 10) || 1;
      let customerName = data.customer || '';
      if (customerId) {
        const [cRow] = await conn.query('SELECT name, company FROM aura_companies WHERE id = ?', [customerId]);
        if (cRow.length > 0) {
          customerName = cRow[0].company && cRow[0].company !== '-' ? cRow[0].company : cRow[0].name;
        }
      }

      const billerId = parseInt(data.biller_id, 10) || 1;
      let billerName = data.biller || '';
      if (billerId) {
        const [bRow] = await conn.query('SELECT name, company FROM aura_companies WHERE id = ?', [billerId]);
        if (bRow.length > 0) {
          billerName = bRow[0].company && bRow[0].company !== '-' ? bRow[0].company : bRow[0].name;
        }
      }

      let supplierId = data.supplier_id ? parseInt(data.supplier_id, 10) : null;
      let supplierName = data.supplier || null;
      if (supplierId && !supplierName) {
        const [sRow] = await conn.query('SELECT name, company FROM aura_companies WHERE id = ?', [supplierId]);
        if (sRow.length > 0) {
          supplierName = sRow[0].company && sRow[0].company !== '-' ? sRow[0].company : sRow[0].name;
        }
      }

      const fin = await this._computeQuoteFinancials(conn, data, items);
      const quoteDate = data.date ? new Date(data.date) : new Date();
      const validDay = normalizeDateValue(data.valid_day);
      const hash = crypto.createHash('sha256').update(`${referenceNo}-${Date.now()}-${Math.random()}`).digest('hex');

      const [insertRes] = await conn.query(
        `INSERT INTO aura_quotes (
          date, reference_no, customer_id, customer, warehouse_id, biller_id, biller,
          note, internal_note, total, product_discount, order_discount, order_discount_id,
          total_discount, product_tax, order_tax_id, order_tax, total_tax, shipping,
          grand_total, status, created_by, supplier_id, supplier, valid_day, hash,
          payment_note, saleman_by, service, attachment
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          quoteDate,
          referenceNo,
          customerId,
          String(customerName || 'Customer').slice(0, 55),
          parseInt(data.warehouse_id, 10) || 1,
          billerId,
          String(billerName || 'Biller').slice(0, 55),
          String(data.note || '').slice(0, 1000),
          String(data.internal_note || data.staff_note || '').slice(0, 1000),
          fin.total,
          fin.productDiscountTotal,
          fin.orderDiscount,
          fin.orderDiscountId,
          fin.totalDiscount,
          fin.productTaxTotal,
          fin.orderTaxId,
          fin.orderTax,
          fin.totalTax,
          fin.shipping,
          fin.grandTotal,
          data.status || 'pending',
          userId || 1,
          supplierId,
          supplierName ? String(supplierName).slice(0, 55) : null,
          validDay,
          hash,
          data.payment_note || '',
          data.saleman_by ? parseInt(data.saleman_by, 10) : null,
          data.service ? String(data.service).slice(0, 250) : null,
          data.attachment ? String(data.attachment).slice(0, 55) : null,
        ]
      );

      const quoteId = insertRes.insertId;

      for (const item of fin.processedItems) {
        await conn.query(
          `INSERT INTO aura_quote_items (
            quote_id, product_id, product_code, product_name, product_type, option_id,
            net_unit_price, unit_price, quantity, warehouse_id, item_tax, tax_rate_id,
            tax, discount, item_discount, subtotal, serial_no, real_unit_price,
            product_unit_id, product_unit_code, unit_quantity, comment
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            quoteId,
            item.product_id,
            item.product_code,
            item.product_name,
            item.product_type,
            item.option_id,
            item.net_unit_price,
            item.unit_price,
            item.quantity,
            item.warehouse_id,
            item.item_tax,
            item.tax_rate_id,
            item.tax,
            item.discount,
            item.item_discount,
            item.subtotal,
            item.serial_no,
            item.real_unit_price,
            item.product_unit_id,
            item.product_unit_code,
            item.unit_quantity,
            item.comment,
          ]
        );
      }

      // Increment order_ref.qu counter (best-effort)
      try {
        await conn.query('UPDATE aura_order_ref SET qu = COALESCE(qu, 1) + 1 WHERE ref_id = 1');
      } catch (_) {}

      await conn.commit();
      return this.getQuoteById(quoteId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  /**
   * Update existing Quotation and replace its line items
   */
  async updateQuote(id, data, items = [], userId = 1) {
    const quoteId = parseInt(id, 10);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [existingRows] = await conn.query('SELECT * FROM aura_quotes WHERE id = ?', [quoteId]);
      if (!existingRows || existingRows.length === 0) {
        throw new Error('Quotation not found');
      }
      const existing = existingRows[0];

      const customerId = parseInt(data.customer_id, 10) || existing.customer_id;
      let customerName = data.customer || existing.customer;
      if (customerId) {
        const [cRow] = await conn.query('SELECT name, company FROM aura_companies WHERE id = ?', [customerId]);
        if (cRow.length > 0) {
          customerName = cRow[0].company && cRow[0].company !== '-' ? cRow[0].company : cRow[0].name;
        }
      }

      const billerId = parseInt(data.biller_id, 10) || existing.biller_id;
      let billerName = data.biller || existing.biller;
      if (billerId) {
        const [bRow] = await conn.query('SELECT name, company FROM aura_companies WHERE id = ?', [billerId]);
        if (bRow.length > 0) {
          billerName = bRow[0].company && bRow[0].company !== '-' ? bRow[0].company : bRow[0].name;
        }
      }

      const fin = await this._computeQuoteFinancials(conn, { ...existing, ...data }, items);
      const quoteDate = data.date ? new Date(data.date) : existing.date;
      const validDay = data.valid_day !== undefined ? normalizeDateValue(data.valid_day) : normalizeDateValue(existing.valid_day);

      await conn.query(
        `UPDATE aura_quotes SET
          date = ?,
          reference_no = ?,
          customer_id = ?,
          customer = ?,
          warehouse_id = ?,
          biller_id = ?,
          biller = ?,
          note = ?,
          internal_note = ?,
          total = ?,
          product_discount = ?,
          order_discount = ?,
          order_discount_id = ?,
          total_discount = ?,
          product_tax = ?,
          order_tax_id = ?,
          order_tax = ?,
          total_tax = ?,
          shipping = ?,
          grand_total = ?,
          status = ?,
          valid_day = ?,
          payment_note = ?,
          saleman_by = ?,
          service = ?,
          updated_by = ?,
          updated_at = NOW()
         WHERE id = ?`,
        [
          quoteDate,
          data.reference_no || existing.reference_no,
          customerId,
          String(customerName || 'Customer').slice(0, 55),
          parseInt(data.warehouse_id, 10) || existing.warehouse_id || 1,
          billerId,
          String(billerName || 'Biller').slice(0, 55),
          String(data.note ?? existing.note ?? '').slice(0, 1000),
          String(data.internal_note ?? data.staff_note ?? existing.internal_note ?? '').slice(0, 1000),
          fin.total,
          fin.productDiscountTotal,
          fin.orderDiscount,
          fin.orderDiscountId,
          fin.totalDiscount,
          fin.productTaxTotal,
          fin.orderTaxId,
          fin.orderTax,
          fin.totalTax,
          fin.shipping,
          fin.grandTotal,
          data.status || existing.status || 'pending',
          validDay,
          data.payment_note ?? existing.payment_note ?? '',
          data.saleman_by !== undefined ? (data.saleman_by ? parseInt(data.saleman_by, 10) : null) : existing.saleman_by,
          data.service !== undefined ? data.service : existing.service,
          userId || 1,
          quoteId,
        ]
      );

      await conn.query('DELETE FROM aura_quote_items WHERE quote_id = ?', [quoteId]);

      for (const item of fin.processedItems) {
        await conn.query(
          `INSERT INTO aura_quote_items (
            quote_id, product_id, product_code, product_name, product_type, option_id,
            net_unit_price, unit_price, quantity, warehouse_id, item_tax, tax_rate_id,
            tax, discount, item_discount, subtotal, serial_no, real_unit_price,
            product_unit_id, product_unit_code, unit_quantity, comment
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            quoteId,
            item.product_id,
            item.product_code,
            item.product_name,
            item.product_type,
            item.option_id,
            item.net_unit_price,
            item.unit_price,
            item.quantity,
            item.warehouse_id,
            item.item_tax,
            item.tax_rate_id,
            item.tax,
            item.discount,
            item.item_discount,
            item.subtotal,
            item.serial_no,
            item.real_unit_price,
            item.product_unit_id,
            item.product_unit_code,
            item.unit_quantity,
            item.comment,
          ]
        );
      }

      await conn.commit();
      return this.getQuoteById(quoteId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  /**
   * Update Quotation status (pending / sent / completed) & optional note
   */
  async updateStatus(id, { status, note } = {}, userId = 1) {
    const quoteId = parseInt(id, 10);
    const allowedStatuses = ['pending', 'sent', 'completed'];
    if (!status || !allowedStatuses.includes(status)) {
      throw new Error(`Invalid status. Allowed values: ${allowedStatuses.join(', ')}`);
    }

    const updates = ['status = ?', 'updated_by = ?', 'updated_at = NOW()'];
    const params = [status, userId || 1];

    if (note !== undefined) {
      updates.push('note = ?');
      params.push(String(note || '').slice(0, 1000));
    }

    params.push(quoteId);
    const [res] = await db.query(`UPDATE aura_quotes SET ${updates.join(', ')} WHERE id = ?`, params);
    if (!res.affectedRows) {
      throw new Error('Quotation not found');
    }
    return this.getQuoteById(quoteId);
  },

  /**
   * Duplicate an existing Quotation with a new reference number & pending status
   */
  async duplicateQuote(id, userId = 1) {
    const source = await this.getQuoteById(id);
    if (!source) throw new Error('Quotation not found');

    const newRef = await this.generateNextReference();
    const clonedData = {
      date: new Date(),
      reference_no: newRef,
      customer_id: source.customer_id,
      customer: source.customer,
      biller_id: source.biller_id,
      biller: source.biller,
      warehouse_id: source.warehouse_id,
      note: source.note,
      internal_note: source.internal_note,
      payment_note: source.payment_note,
      order_discount_id: source.order_discount_id || '0',
      order_discount: source.order_discount || 0,
      order_tax_id: source.order_tax_id || null,
      order_tax: source.order_tax || 0,
      shipping: source.shipping || 0,
      valid_day: source.valid_day,
      saleman_by: source.saleman_by,
      service: source.service,
      status: 'pending',
    };

    const clonedItems = (source.items || []).map((it) => ({
      product_id: it.product_id,
      product_code: it.product_code,
      product_name: it.product_name,
      product_type: it.product_type,
      option_id: it.option_id,
      real_unit_price: it.real_unit_price || it.unit_price,
      net_unit_price: it.net_unit_price,
      unit_price: it.unit_price,
      quantity: it.quantity,
      unit_quantity: it.unit_quantity,
      product_unit_id: it.product_unit_id,
      product_unit_code: it.product_unit_code,
      warehouse_id: it.warehouse_id,
      tax_rate_id: it.tax_rate_id,
      tax: it.tax,
      item_tax: it.item_tax,
      discount: it.discount,
      item_discount: it.item_discount,
      subtotal: it.subtotal,
      serial_no: it.serial_no,
      comment: it.comment,
    }));

    return this.createQuote(clonedData, clonedItems, userId);
  },

  /**
   * 1-Click Conversion: Quotation -> Sale Order (no stock cut yet; marks quote as 'completed')
   */
  async convertToSaleOrder(id, userId = 1) {
    const quote = await this.getQuoteById(id);
    if (!quote) throw new Error('Quotation not found');
    if (!quote.items || quote.items.length === 0) {
      throw new Error('Quotation has no line items to convert into a Sale Order.');
    }

    const soPayload = {
      date: new Date(),
      customer_id: quote.customer_id,
      customer: quote.customer,
      biller_id: quote.biller_id,
      biller: quote.biller,
      warehouse_id: quote.warehouse_id,
      order_discount: quote.order_discount || 0,
      order_tax: quote.order_tax || 0,
      shipping: quote.shipping || 0,
      sale_status: 'order',
      order_status: 'pending',
      due_date: quote.valid_day || null,
      note: quote.note
        ? `${quote.note}\n[Converted from Quote ${quote.reference_no}]`
        : `Converted from Quotation ${quote.reference_no}`,
      staff_note: quote.internal_note || '',
      quote_id: quote.id,
    };

    const soItems = quote.items.map((it) => ({
      product_id: it.product_id,
      product_code: it.product_code,
      product_name: it.product_name,
      product_type: it.product_type || 'standard',
      option_id: it.option_id || null,
      real_unit_price: it.real_unit_price || it.unit_price,
      net_unit_price: it.net_unit_price || it.unit_price,
      unit_price: it.unit_price || it.net_unit_price,
      quantity: it.quantity,
      unit_quantity: it.unit_quantity || it.quantity,
      product_unit_id: it.product_unit_id || null,
      product_unit_code: it.product_unit_code || 'Unit',
      item_discount: it.item_discount || 0,
      discount_str: it.discount || String(it.item_discount || 0),
      item_tax: it.item_tax || 0,
      tax_rate_id: it.tax_rate_id || 0,
      tax_rate_name: it.tax || '',
      subtotal: it.subtotal,
      comment: it.comment || '',
    }));

    const createdSo = await SalesOrderModel.createSaleOrder(soPayload, soItems, null, userId);

    return {
      quoteId: quote.id,
      quoteReferenceNo: quote.reference_no,
      saleOrderId: createdSo.id,
      referenceNo: createdSo.reference_no,
    };
  },

  /**
   * 1-Click Conversion: Quotation -> Sale Final Invoice (deducts stock via existing SalesModel / StockLedger)
   */
  async convertToSale(id, user = {}, options = {}) {
    const quote = await this.getQuoteById(id);
    if (!quote) throw new Error('Quotation not found');
    if (!quote.items || quote.items.length === 0) {
      throw new Error('Quotation has no line items to convert into a Sale Invoice.');
    }

    const saleStatus = options.sale_status || 'completed';
    const saleData = {
      date: options.date || new Date(),
      due_date: options.due_date || quote.valid_day || null,
      customer_id: quote.customer_id,
      customer: quote.customer,
      biller_id: quote.biller_id,
      biller: quote.biller,
      warehouse_id: quote.warehouse_id,
      order_discount: quote.order_discount || 0,
      order_tax: quote.order_tax || 0,
      shipping: quote.shipping || 0,
      sale_status: saleStatus,
      paid: parseFloat(options.paid || 0),
      paid_by: options.paid_by || 'cash',
      pos: 0,
      note: quote.note
        ? `${quote.note}\n[Converted from Quote ${quote.reference_no}]`
        : `Converted from Quotation ${quote.reference_no}`,
      staff_note: quote.internal_note || '',
      quote_id: quote.id,
    };

    const saleItems = quote.items.map((it) => ({
      product_id: it.product_id,
      product_code: it.product_code,
      product_name: it.product_name,
      product_type: it.product_type || 'standard',
      option_id: it.option_id || null,
      product_unit_id: it.product_unit_id || null,
      product_unit_code: it.product_unit_code || 'Unit',
      quantity: it.quantity,
      unit_price: it.real_unit_price || it.unit_price || it.net_unit_price,
      cost: it.product_cost || 0,
      item_discount: it.item_discount || 0,
      discount: it.discount || '0',
      item_tax: it.item_tax || 0,
      serial_no: it.serial_no || '',
      comment: it.comment || '',
    }));

    const createdSale = await SalesModel.createSale(saleData, saleItems, options.payment || null, user);

    return {
      quoteId: quote.id,
      quoteReferenceNo: quote.reference_no,
      saleId: createdSale.id,
      referenceNo: createdSale.referenceNo,
      sale: createdSale,
    };
  },

  /**
   * Delete Quotation and its line items atomically
   */
  async deleteQuote(id) {
    const quoteId = parseInt(id, 10);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query('DELETE FROM aura_quote_items WHERE quote_id = ?', [quoteId]);
      const [res] = await conn.query('DELETE FROM aura_quotes WHERE id = ?', [quoteId]);
      if (!res.affectedRows) {
        throw new Error('Quotation not found');
      }
      await conn.commit();
      return true;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },
};

module.exports = QuotesModel;
