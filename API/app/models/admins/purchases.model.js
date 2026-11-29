const db = require('../../config/utill/connection');
const { unitToBaseQty, convertToBasePrice } = require('../../utils/unitConverter');
const StockLedger = require('../../services/stockLedger.service');
const {
  revertStockMovementsForReceipt,
  syncVariantTotalQuantity,
  recomputePurchaseReceiptProgress,
  createGrnTransaction,
} = require('../../services/stockReceiving.service');

/**
 * Purchases Model for Aura ERP
 * Aligned with AURA_v1 Purchases_model.php and database schemas
 */
const PurchasesModel = {
  /**
   * Read live Procurement sub-module flags from aura_settings (AURA_v1 parity)
   * - stockReceivedEnabled = true  -> GRN mode (Purchase creates pending/ordered; stock added via Stock Received)
   * - stockReceivedEnabled = false -> Direct mode (Setting Purchase status = 'received' adds stock immediately)
   */
  async getProcurementModuleFlags(connOrDb = db) {
    try {
      const [rows] = await connOrDb.query(
        'SELECT purchase_request, purchase_order, stock_received FROM aura_settings LIMIT 1'
      );
      if (rows && rows[0]) {
        return {
          purchaseRequestEnabled: Number(rows[0].purchase_request) === 1,
          purchaseOrderEnabled: Number(rows[0].purchase_order) === 1,
          stockReceivedEnabled: Number(rows[0].stock_received) === 1,
        };
      }
    } catch (_) {}
    return {
      purchaseRequestEnabled: true,
      purchaseOrderEnabled: true,
      stockReceivedEnabled: true,
    };
  },

  /**
   * Generate next purchase reference number (e.g. PO-202610-0001)
   */
  async generateNextReference() {
    const date = new Date();
    const yearMonth = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}`;
    const prefix = `PO-${yearMonth}-`;

    const [rows] = await db.query(
      `SELECT reference_no FROM aura_purchases WHERE reference_no LIKE ? ORDER BY id DESC LIMIT 1`,
      [`${prefix}%`]
    );

    if (rows && rows.length > 0 && rows[0].reference_no) {
      const parts = rows[0].reference_no.split('-');
      const lastSeq = parseInt(parts[parts.length - 1], 10);
      if (!isNaN(lastSeq)) {
        return `${prefix}${String(lastSeq + 1).padStart(4, '0')}`;
      }
    }

    // Also check total purchases count for fallback
    const [countRows] = await db.query(`SELECT COUNT(*) AS total FROM aura_purchases`);
    const nextNum = (countRows[0]?.total || 0) + 1;
    return `${prefix}${String(nextNum).padStart(4, '0')}`;
  },

  /**
   * Get paginated purchases with search, filters, and summary metrics
   */
  async getPurchases({
    search = '',
    status = 'all',
    payment_status = 'all',
    supplier_id = null,
    biller_id = null,
    biller_ids = null,
    warehouse_id = null,
    start_date = null,
    end_date = null,
    sortBy = 'id',
    sortOrder = 'DESC',
    page = 1,
    limit = 50
  } = {}) {
    let whereConditions = ['1=1'];
    const params = [];

    if (search && search.trim() !== '') {
      whereConditions.push('(p.reference_no LIKE ? OR p.supplier LIKE ? OR c.name LIKE ? OR c.company LIKE ? OR p.note LIKE ?)');
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term, term);
    }

    if (status && status !== 'all') {
      whereConditions.push('p.status = ?');
      params.push(status);
    }

    if (payment_status && payment_status !== 'all') {
      if (payment_status === 'unpaid' || payment_status === 'due') {
        whereConditions.push('(p.payment_status IN ("due", "unpaid") OR p.payment_status IS NULL OR p.paid = 0)');
      } else {
        whereConditions.push('p.payment_status = ?');
        params.push(payment_status);
      }
    }

    if (supplier_id && supplier_id !== 'all') {
      whereConditions.push('p.supplier_id = ?');
      params.push(parseInt(supplier_id, 10));
    }

    if (Array.isArray(biller_ids)) {
      if (biller_ids.length === 0) {
        whereConditions.push('1 = 0');
      } else if (biller_ids.length === 1) {
        whereConditions.push('p.biller_id = ?');
        params.push(parseInt(biller_ids[0], 10));
      } else {
        whereConditions.push(`p.biller_id IN (${biller_ids.map(() => '?').join(', ')})`);
        params.push(...biller_ids.map((id) => parseInt(id, 10)));
      }
    } else if (biller_id && biller_id !== 'all') {
      whereConditions.push('p.biller_id = ?');
      params.push(parseInt(biller_id, 10));
    }

    if (warehouse_id && warehouse_id !== 'all') {
      whereConditions.push('p.warehouse_id = ?');
      params.push(parseInt(warehouse_id, 10));
    }

    if (start_date) {
      whereConditions.push('DATE(p.date) >= ?');
      params.push(start_date);
    }

    if (end_date) {
      whereConditions.push('DATE(p.date) <= ?');
      params.push(end_date);
    }

    const whereClause = whereConditions.join(' AND ');

    // Order by safely
    const allowedSortFields = ['id', 'reference_no', 'date', 'supplier', 'grand_total', 'paid', 'status', 'payment_status'];
    const orderCol = allowedSortFields.includes(sortBy) ? `p.${sortBy}` : 'p.id';
    const orderDir = String(sortOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    // Count total rows matching filters
    const [countRows] = await db.query(
      `SELECT COUNT(*) AS total FROM aura_purchases p LEFT JOIN aura_companies c ON p.supplier_id = c.id WHERE ${whereClause}`,
      params
    );
    const totalRecords = countRows[0]?.total || 0;

    // Pagination bounds
    const numLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);
    const numPage = Math.max(parseInt(page, 10) || 1, 1);
    const numOffset = (numPage - 1) * numLimit;

    // Query purchases list
    const query = `
      SELECT 
        p.*,
        c.name AS supplier_name,
        c.company AS supplier_company,
        c.email AS supplier_email,
        c.phone AS supplier_phone,
        w.name AS warehouse_name,
        w.code AS warehouse_code,
        (SELECT COUNT(*) FROM aura_purchase_items pi WHERE pi.purchase_id = p.id) AS items_count,
        (SELECT COALESCE(SUM(pi.quantity), 0) FROM aura_purchase_items pi WHERE pi.purchase_id = p.id) AS total_quantity,
        (SELECT COALESCE(SUM(pi.quantity_received), 0) FROM aura_purchase_items pi WHERE pi.purchase_id = p.id) AS total_received_quantity,
        (SELECT COUNT(*) FROM aura_stock_received sr WHERE sr.purchase_id = p.id AND COALESCE(sr.status, '') != 'cancelled') AS stock_received_count
      FROM aura_purchases p
      LEFT JOIN aura_companies c ON p.supplier_id = c.id
      LEFT JOIN aura_warehouses w ON p.warehouse_id = w.id
      WHERE ${whereClause}
      ORDER BY ${orderCol} ${orderDir}
      LIMIT ${numLimit} OFFSET ${numOffset}
    `;

    const [rows] = await db.query(query, params);

    // Compute metrics across entire table
    const [statsRows] = await db.query(`
      SELECT 
        COUNT(*) AS total_purchases,
        COALESCE(SUM(grand_total), 0) AS total_spend,
        COALESCE(SUM(paid), 0) AS total_paid,
        COALESCE(SUM(grand_total - paid), 0) AS total_balance,
        SUM(CASE WHEN status = 'received' THEN 1 ELSE 0 END) AS received_count,
        SUM(CASE WHEN status = 'partial' THEN 1 ELSE 0 END) AS partial_count,
        SUM(CASE WHEN status = 'ordered' THEN 1 ELSE 0 END) AS ordered_count,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
        SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draft_count,
        SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_count,
        SUM(CASE WHEN payment_status = 'paid' THEN 1 ELSE 0 END) AS paid_count,
        SUM(CASE WHEN payment_status = 'partial' THEN 1 ELSE 0 END) AS partial_paid_count,
        SUM(CASE WHEN payment_status IN ('due', 'unpaid') OR payment_status IS NULL OR paid = 0 THEN 1 ELSE 0 END) AS unpaid_count
      FROM aura_purchases
    `);

    const stats = statsRows[0] || {};

    return {
      records: rows.map(p => {
        const grandTotal = parseFloat(p.grand_total || 0);
        const paid = parseFloat(p.paid || 0);
        const balance = Math.max(0, grandTotal - paid);

        let paymentStatus = p.payment_status || 'due';
        if (paid >= grandTotal && grandTotal > 0) {
          paymentStatus = 'paid';
        } else if (paid > 0 && paid < grandTotal) {
          paymentStatus = 'partial';
        } else if (paid === 0) {
          paymentStatus = 'due';
        }

        return {
          id: p.id,
          key: p.id,
          referenceNo: p.reference_no,
          orderRef: p.order_ref || '',
          date: p.date,
          dueDate: p.due_date,
          supplierId: p.supplier_id,
          supplier: p.supplier || p.supplier_name || 'General Supplier',
          supplierCompany: p.supplier_company || '',
          supplierPhone: p.supplier_phone || '',
          supplierEmail: p.supplier_email || '',
          warehouseId: p.warehouse_id,
          warehouseName: p.warehouse_name || `Warehouse #${p.warehouse_id}`,
          billerId: p.biller_id,
          status: p.status || 'received',
          paymentStatus: paymentStatus,
          total: parseFloat(p.total || 0),
          productDiscount: parseFloat(p.product_discount || 0),
          orderDiscount: parseFloat(p.order_discount || 0),
          totalDiscount: parseFloat(p.total_discount || 0),
          productTax: parseFloat(p.product_tax || 0),
          orderTax: parseFloat(p.order_tax || 0),
          totalTax: parseFloat(p.total_tax || 0),
          shipping: parseFloat(p.shipping || 0),
          grandTotal: grandTotal,
          paid: paid,
          balance: balance,
          itemsCount: parseInt(p.items_count, 10) || 0,
          totalQuantity: parseFloat(p.total_quantity || 0),
          totalReceivedQuantity: parseFloat(p.total_received_quantity || 0),
          totalRemainingQuantity: Math.max(0, (parseFloat(p.total_quantity || 0) - parseFloat(p.total_received_quantity || 0))),
          stockReceivedCount: parseInt(p.stock_received_count, 10) || 0,
          purchaseOrderId: p.purchase_order_id || null,
          note: p.note || ''
        };
      }),
      pagination: {
        page: numPage,
        limit: numLimit,
        totalRecords,
        totalPages: Math.ceil(totalRecords / numLimit) || 1
      },
      metrics: {
        totalPurchases: parseInt(stats.total_purchases, 10) || 0,
        totalSpend: parseFloat(stats.total_spend) || 0,
        totalPaid: parseFloat(stats.total_paid) || 0,
        totalBalance: parseFloat(stats.total_balance) || 0,
        received: parseInt(stats.received_count, 10) || 0,
        partial: parseInt(stats.partial_count, 10) || 0,
        ordered: parseInt(stats.ordered_count, 10) || 0,
        pending: parseInt(stats.pending_count, 10) || 0,
        draft: parseInt(stats.draft_count, 10) || 0,
        cancelled: parseInt(stats.cancelled_count, 10) || 0,
        paidCount: parseInt(stats.paid_count, 10) || 0,
        partialPaidCount: parseInt(stats.partial_paid_count, 10) || 0,
        unpaidCount: parseInt(stats.unpaid_count, 10) || 0
      }
    };
  },

  /**
   * Get single purchase details by ID with items, variant details, payments, and receipt history
   */
  async getPurchaseById(id) {
    const purchaseId = parseInt(id, 10);
    if (!purchaseId) return null;

    const [purchases] = await db.query(
      `
      SELECT 
        p.*,
        c.name AS supplier_name,
        c.company AS supplier_company,
        c.email AS supplier_email,
        c.phone AS supplier_phone,
        c.address AS supplier_address,
        c.city AS supplier_city,
        c.country AS supplier_country,
        c.vat_no AS supplier_vat_no,
        w.name AS warehouse_name,
        w.code AS warehouse_code,
        w.address AS warehouse_address
      FROM aura_purchases p
      LEFT JOIN aura_companies c ON p.supplier_id = c.id
      LEFT JOIN aura_warehouses w ON p.warehouse_id = w.id
      WHERE p.id = ?
      LIMIT 1
      `,
      [purchaseId]
    );

    if (!purchases || purchases.length === 0) {
      return null;
    }

    const p = purchases[0];

    // Fetch items with variant and unit details
    const [items] = await db.query(
      `
      SELECT 
        pi.*,
        pv.name AS variant_name,
        pv.cost AS variant_cost,
        pv.price AS variant_price,
        u.name AS unit_name,
        p.image AS product_image
      FROM aura_purchase_items pi
      LEFT JOIN aura_product_variants pv ON pi.option_id = pv.id
      LEFT JOIN aura_units u ON pi.product_unit_id = u.id
      LEFT JOIN aura_products p ON pi.product_id = p.id
      WHERE pi.purchase_id = ?
      ORDER BY pi.id ASC
      `,
      [purchaseId]
    );

    // Fetch payments
    const [payments] = await db.query(
      `
      SELECT 
        id,
        date,
        reference_no,
        amount,
        paid_by,
        cheque_no,
        note,
        created_by
      FROM aura_payments
      WHERE purchase_id = ?
      ORDER BY id DESC
      `,
      [purchaseId]
    );

    // Fetch linked Stock Received (GRN) vouchers
    const [stockReceipts] = await db.query(
      `
      SELECT sr.id, sr.date, sr.re_reference_no, sr.pu_reference_no, sr.si_reference_no,
             sr.dn_reference, sr.truck, sr.status, sr.received_by, sr.note,
             sr.total_qty, sr.total_amount, sr.warehouse_id,
             w.name AS warehouse_name, w.code AS warehouse_code
      FROM aura_stock_received sr
      LEFT JOIN aura_warehouses w ON sr.warehouse_id = w.id
      WHERE sr.purchase_id = ?
      ORDER BY sr.id DESC
      `,
      [purchaseId]
    );

    // Fetch goods receipt stock movements (both direct 'Purchases' and linked GRN 'Receives'/'stock_received')
    const [movements] = await db.query(
      `
      SELECT 
        sm.id,
        sm.date,
        sm.reference_no,
        sm.transaction,
        sm.transaction_id,
        sm.product_id,
        sm.product_code,
        sm.product_name,
        sm.option_id,
        pv.name AS variant_name,
        sm.quantity,
        sm.unit_quantity,
        sm.unit_code,
        sm.warehouse_id,
        w.name AS warehouse_name,
        sm.real_unit_cost,
        sm.user_id,
        sr.id AS stock_received_id,
        sr.re_reference_no AS grn_reference_no
      FROM aura_stock_movement sm
      LEFT JOIN aura_warehouses w ON sm.warehouse_id = w.id
      LEFT JOIN aura_product_variants pv ON pv.id = sm.option_id AND sm.option_id > 0
      LEFT JOIN aura_stock_received sr
        ON sr.id = sm.transaction_id AND sm.transaction IN ('Receives', 'stock_received')
      WHERE (sm.transaction IN ('Purchases', 'Purchase Reversal') AND sm.transaction_id = ?)
         OR (sm.transaction IN ('Receives', 'stock_received') AND sr.purchase_id = ?)
      ORDER BY sm.id DESC
      `,
      [purchaseId, purchaseId]
    );

    const grandTotal = parseFloat(p.grand_total || 0);
    const paid = parseFloat(p.paid || 0);
    const balance = Math.max(0, grandTotal - paid);

    return {
      id: p.id,
      key: p.id,
      referenceNo: p.reference_no,
      orderRef: p.order_ref || '',
      requestRef: p.request_ref || '',
      date: p.date,
      dueDate: p.due_date,
      supplierId: p.supplier_id,
      supplier: p.supplier || p.supplier_name || 'General Supplier',
      supplierDetails: {
        name: p.supplier_name || p.supplier || 'General Supplier',
        company: p.supplier_company || '-',
        email: p.supplier_email || '',
        phone: p.supplier_phone || '',
        address: p.supplier_address || '',
        city: p.supplier_city || '',
        country: p.supplier_country || '',
        vatNo: p.supplier_vat_no || ''
      },
      warehouseId: p.warehouse_id,
      warehouseName: p.warehouse_name || `Warehouse #${p.warehouse_id}`,
      warehouseCode: p.warehouse_code || 'HQ',
      warehouseAddress: p.warehouse_address || '',
      billerId: p.biller_id,
      status: p.status || 'received',
      paymentStatus: p.payment_status || 'due',
      note: p.note || '',
      total: parseFloat(p.total || 0),
      productDiscount: parseFloat(p.product_discount || 0),
      orderDiscount: parseFloat(p.order_discount || 0),
      totalDiscount: parseFloat(p.total_discount || 0),
      productTax: parseFloat(p.product_tax || 0),
      orderTax: parseFloat(p.order_tax || 0),
      totalTax: parseFloat(p.total_tax || 0),
      shipping: parseFloat(p.shipping || 0),
      grandTotal: grandTotal,
      paid: paid,
      balance: balance,
      items: items.map(it => {
        const qty = parseFloat(it.quantity || 0);
        const qtyRcvd = parseFloat(it.quantity_received || 0);
        const rawBal = it.quantity_balance !== null ? parseFloat(it.quantity_balance) : null;
        const qtyBal = (qtyRcvd < qty && (rawBal === null || (rawBal === 0 && qtyRcvd === 0)))
          ? Math.max(0, qty - qtyRcvd)
          : (rawBal !== null ? rawBal : Math.max(0, qty - qtyRcvd));

        return {
          id: it.id,
          purchaseId: it.purchase_id,
          productId: it.product_id,
          productCode: it.product_code,
          productName: it.product_name,
          productImage: it.product_image || null,
          optionId: it.option_id || null,
          variantName: it.variant_name || null,
          unitId: it.product_unit_id,
          unitCode: it.product_unit_code || 'Unit',
          unitName: it.unit_name || it.product_unit_code || 'Unit',
          warehouseId: it.warehouse_id,
          quantity: qty,
          unitQuantity: parseFloat(it.unit_quantity || qty),
          quantityReceived: qtyRcvd,
          quantityBalance: qtyBal,
          unitCost: parseFloat(it.unit_cost || 0),
          realUnitCost: parseFloat(it.real_unit_cost || it.unit_cost || 0),
          baseUnitCost: parseFloat(it.base_unit_cost || it.unit_cost || 0),
          itemDiscount: parseFloat(it.item_discount || 0),
          discount: it.discount || '0',
          itemTax: parseFloat(it.item_tax || 0),
          tax: it.tax || '0',
          subtotal: parseFloat(it.subtotal || 0),
          status: it.status || p.status,
          expiry: it.expiry || null
        };
      }),
      payments: payments.map(pay => ({
        id: pay.id,
        date: pay.date,
        referenceNo: pay.reference_no,
        amount: parseFloat(pay.amount || 0),
        paidBy: pay.paid_by || 'cash',
        chequeNo: pay.cheque_no || '',
        note: pay.note || '',
        createdBy: pay.created_by
      })),
      stockReceipts: stockReceipts.map(sr => ({
        id: sr.id,
        date: sr.date,
        referenceNo: sr.re_reference_no,
        puReferenceNo: sr.pu_reference_no,
        siReferenceNo: sr.si_reference_no || '',
        dnReference: sr.dn_reference || '',
        truck: sr.truck || '',
        status: sr.status || 'completed',
        receivedBy: sr.received_by || '',
        note: sr.note || '',
        totalQty: parseFloat(sr.total_qty || 0),
        totalAmount: parseFloat(sr.total_amount || 0),
        warehouseId: sr.warehouse_id,
        warehouseName: sr.warehouse_name || ''
      })),
      stockMovements: movements.map(sm => ({
        id: sm.id,
        date: sm.date,
        referenceNo: sm.reference_no,
        transaction: sm.transaction,
        transactionId: sm.transaction_id,
        stockReceivedId: sm.stock_received_id || null,
        grnReferenceNo: sm.grn_reference_no || null,
        productId: sm.product_id,
        productCode: sm.product_code,
        productName: sm.product_name,
        optionId: sm.option_id,
        variantName: sm.variant_name || null,
        quantity: parseFloat(sm.quantity || 0),
        unitQuantity: parseFloat(sm.unit_quantity || 0),
        unitCode: sm.unit_code,
        warehouseId: sm.warehouse_id,
        warehouseName: sm.warehouse_name || '',
        realUnitCost: parseFloat(sm.real_unit_cost || 0)
      }))
    };
  },

  /**
   * Create a purchase order with items, calculation, and stock receipt handling
   */
  async createPurchase(purchaseData, items = [], user = {}) {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      let refNo = purchaseData.reference_no;
      if (!refNo || refNo.trim() === '') {
        refNo = await PurchasesModel.generateNextReference();
      }

      // Check unique reference
      const [existingRef] = await conn.query(
        'SELECT id FROM aura_purchases WHERE reference_no = ? LIMIT 1',
        [refNo]
      );
      if (existingRef.length > 0) {
        refNo = `${refNo}-${Date.now().toString().slice(-4)}`;
      }

      const supplierId = parseInt(purchaseData.supplier_id, 10) || 1;
      let supplierName = purchaseData.supplier;
      if (!supplierName) {
        const [supRows] = await conn.query('SELECT name, company FROM aura_companies WHERE id = ?', [supplierId]);
        supplierName = supRows[0]?.name || supRows[0]?.company || 'General Supplier';
      }

      const warehouseId = parseInt(purchaseData.warehouse_id, 10) || 1;
      const billerId = parseInt(purchaseData.biller_id, 10) || 1;
      const purchaseDate = purchaseData.date || new Date().toISOString().slice(0, 19).replace('T', ' ');
      const dueDate = purchaseData.due_date || null;
      const { stockReceivedEnabled } = await PurchasesModel.getProcurementModuleFlags(conn);
      // AURA_v1 Concept:
      // - When Stock Received (GRN) sub-module is ON: new Purchase starts as pending/ordered/draft; stock enters via Stock Received voucher.
      // - When Stock Received (GRN) sub-module is OFF: new Purchase can be set directly to 'received' to post stock immediately!
      const requestedStatus = purchaseData.status || (stockReceivedEnabled ? 'pending' : 'received');
      const initialStatus = stockReceivedEnabled && requestedStatus === 'received'
        ? 'pending'
        : requestedStatus;
      const note = purchaseData.note || '';

      const orderDiscount = parseFloat(purchaseData.order_discount || 0);
      const orderTax = parseFloat(purchaseData.order_tax || 0);
      const shipping = parseFloat(purchaseData.shipping || 0);

      // Pre-calculate items subtotals
      let productSubtotal = 0;
      let productDiscountTotal = 0;
      let productTaxTotal = 0;

      const processedItems = [];
      for (const item of items) {
        const prodId = parseInt(item.product_id, 10) || 0;
        const optId = item.option_id ? parseInt(item.option_id, 10) : null;
        const itemQty = Math.max(parseFloat(item.quantity) || 1, 0);
        const unitCost = Math.max(parseFloat(item.unit_cost) || 0, 0);

        // Fetch Unit details
        let unitId = item.product_unit_id || item.unit_id || null;
        let unitCode = item.product_unit_code || item.unit_code || null;
        let unitObj = null;

        if (unitId) {
          const [uRows] = await conn.query('SELECT * FROM aura_units WHERE id = ?', [unitId]);
          if (uRows.length) {
            unitObj = uRows[0];
            unitCode = unitObj.code;
          }
        } else if (prodId) {
          const [pRows] = await conn.query(
            'SELECT p.purchase_unit, p.unit, u.code, u.operator, u.operation_value FROM aura_products p LEFT JOIN aura_units u ON u.id = COALESCE(p.purchase_unit, p.unit) WHERE p.id = ?',
            [prodId]
          );
          if (pRows.length && pRows[0].code) {
            unitId = pRows[0].purchase_unit || pRows[0].unit;
            unitCode = pRows[0].code;
            unitObj = pRows[0];
          }
        }

        const baseUnitQty = unitToBaseQty(itemQty, unitObj);
        const baseUnitCost = convertToBasePrice(unitCost, unitObj);

        // Discounts and taxes per item
        const itemDisc = parseFloat(item.item_discount || item.discount || 0);
        const itemTax = parseFloat(item.item_tax || item.tax || 0);
        const lineTotal = Math.max(0, (itemQty * unitCost) - itemDisc + itemTax);

        productSubtotal += (itemQty * unitCost);
        productDiscountTotal += itemDisc;
        productTaxTotal += itemTax;

        // If status is received, immediately mark all received
        const qtyReceived = (initialStatus === 'received') ? itemQty : 0;
        const qtyBalance = (initialStatus === 'received') ? 0 : itemQty;

        processedItems.push({
          productId: prodId,
          productCode: item.product_code || '',
          productName: item.product_name || 'Product',
          productType: item.product_type || 'standard',
          unitId: unitId,
          unitCode: unitCode,
          unitObj: unitObj,
          optionId: optId,
          warehouseId: warehouseId,
          quantity: itemQty,
          unitQuantity: baseUnitQty,
          quantityReceived: qtyReceived,
          quantityBalance: qtyBalance,
          unitCost: unitCost,
          realUnitCost: unitCost,
          baseUnitCost: baseUnitCost,
          itemDiscount: itemDisc,
          itemTax: itemTax,
          subtotal: lineTotal,
          batchNo: StockLedger.normalizeStr(item.batch_no, 100),
          rackId: StockLedger.normalizePositiveInt(item.rack_id),
          serialNo: StockLedger.normalizeStr(item.serial_no, 100),
          expiry: StockLedger.normalizeDateOnly(item.expiry),
          status: initialStatus
        });
      }

      const total = productSubtotal;
      const totalDiscount = productDiscountTotal + orderDiscount;
      const totalTax = productTaxTotal + orderTax;
      const grandTotal = Math.max(0, (total - totalDiscount) + totalTax + shipping);

      const paid = parseFloat(purchaseData.paid || 0);
      let paymentStatus = 'due';
      if (paid >= grandTotal && grandTotal > 0) {
        paymentStatus = 'paid';
      } else if (paid > 0) {
        paymentStatus = 'partial';
      }

      // Insert Purchase Header
      const [insertResult] = await conn.query(
        `
        INSERT INTO aura_purchases 
        (
          purchase_order_id, reference_no, order_ref, request_ref, date, due_date,
          supplier_id, supplier, biller_id, warehouse_id, note,
          total, product_discount, order_discount, total_discount,
          product_tax, order_tax, total_tax, shipping,
          grand_total, paid, status, payment_status, created_by
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          purchaseData.purchase_order_id ? parseInt(purchaseData.purchase_order_id, 10) : null,
          refNo,
          purchaseData.order_ref || '',
          purchaseData.request_ref || '',
          purchaseDate,
          dueDate,
          supplierId,
          supplierName,
          billerId,
          warehouseId,
          note,
          total,
          productDiscountTotal,
          orderDiscount,
          totalDiscount,
          productTaxTotal,
          orderTax,
          totalTax,
          shipping,
          grandTotal,
          paid,
          initialStatus,
          paymentStatus,
          user.id || 1
        ]
      );

      const purchaseId = insertResult.insertId;

      // Insert Purchase Items
      for (const it of processedItems) {
        const [piRes] = await conn.query(
          `
          INSERT INTO aura_purchase_items
          (
            purchase_id, product_id, product_type, product_code, product_name,
            product_unit_id, product_unit_code, warehouse_id, option_id,
            quantity, unit_quantity, quantity_received, quantity_balance,
            unit_cost, real_unit_cost, net_unit_cost, base_unit_cost,
            item_discount, item_tax, subtotal, status, expiry, batch_no, rack_id, serial_no, date
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `,
          [
            purchaseId,
            it.productId,
            it.productType,
            it.productCode,
            it.productName,
            it.unitId,
            it.unitCode,
            it.warehouseId,
            it.optionId,
            it.quantity,
            it.unitQuantity,
            it.quantityReceived,
            it.quantityBalance,
            it.unitCost,
            it.realUnitCost,
            it.unitCost,
            it.baseUnitCost,
            it.itemDiscount,
            it.itemTax,
            it.subtotal,
            it.status,
            it.expiry,
            it.batchNo,
            it.rackId,
            it.serialNo,
            purchaseDate
          ]
        );

        // If status is 'received', post Stock IN via unified StockLedgerService (trigger syncs all 6 tables!)
        if (initialStatus === 'received' && it.productId > 0) {
          await StockLedger.postStockIn(conn, {
            date: purchaseDate,
            reference_no: refNo,
            transaction: StockLedger.TX.PURCHASE,
            transaction_id: purchaseId,
            transaction_item_id: piRes.insertId,
            warehouse_id: it.warehouseId,
            biller_id: billerId,
            product_id: it.productId,
            product_type: it.productType,
            product_code: it.productCode,
            product_name: it.productName,
            base_unit_cost: it.baseUnitCost,
            base_quantity: it.unitQuantity,
            unit_quantity: it.quantity,
            weight: it.weight || 0,
            unit_code: it.unitCode,
            unit_id: it.unitId,
            option_id: it.optionId,
            rack_id: it.rackId,
            batch_no: it.batchNo,
            serial_no: it.serialNo,
            expiry: it.expiry,
            user_id: user.id || 1,
          });
        }
      }

      if (purchaseData.purchase_order_id) {
        await conn.query(
          `UPDATE aura_purchases_order SET order_status = 'completed' WHERE id = ?`,
          [parseInt(purchaseData.purchase_order_id, 10)]
        );
      }
      if (purchaseData.purchase_request_id) {
        await conn.query(
          `UPDATE aura_purchases_request SET order_status = 'completed' WHERE id = ?`,
          [parseInt(purchaseData.purchase_request_id, 10)]
        ).catch(() => {});
      }

      // If initial payment is provided, record it in aura_payments
      if (paid > 0) {
        const payRef = `PAY-${refNo}`;
        await conn.query(
          `
          INSERT INTO aura_payments
          (
            date, purchase_id, reference_no, paid_by, amount, amount_usd, type, note, created_by
          )
          VALUES (?, ?, ?, ?, ?, ?, 'sent', 'Initial purchase payment', ?)
          `,
          [
            purchaseDate,
            purchaseId,
            payRef,
            purchaseData.paid_by || 'cash',
            paid,
            paid,
            user.id || 1
          ]
        );
      }

      await conn.commit();
      return PurchasesModel.getPurchaseById(purchaseId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  /**
   * Update purchase order
   * Disallows item destruction if goods are already received
   */
  async updatePurchase(id, purchaseData, items = [], user = {}) {
    const purchaseId = parseInt(id, 10);
    const existing = await PurchasesModel.getPurchaseById(purchaseId);
    if (!existing) {
      throw new Error(`Purchase order #${purchaseId} not found`);
    }

    // Safety checks: If already received or partially received, prevent destructive line rewriting
    if (existing.status === 'received' || existing.status === 'partial') {
      // Allow only metadata update (note, due_date, supplier info)
      await db.query(
        `
        UPDATE aura_purchases 
        SET note = ?, due_date = ?, order_ref = ?, updated_by = ?, updated_at = NOW()
        WHERE id = ?
        `,
        [
          purchaseData.note || existing.note,
          purchaseData.due_date || existing.dueDate,
          purchaseData.order_ref || existing.orderRef,
          user.id || 1,
          purchaseId
        ]
      );
      return PurchasesModel.getPurchaseById(purchaseId);
    }

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const supplierId = parseInt(purchaseData.supplier_id, 10) || existing.supplierId;
      let supplierName = purchaseData.supplier;
      if (!supplierName) {
        const [supRows] = await conn.query('SELECT name, company FROM aura_companies WHERE id = ?', [supplierId]);
        supplierName = supRows[0]?.name || supRows[0]?.company || existing.supplier;
      }

      const warehouseId = parseInt(purchaseData.warehouse_id, 10) || existing.warehouseId;
      const billerId = parseInt(purchaseData.biller_id, 10) || existing.billerId || 1;
      const purchaseDate = purchaseData.date || existing.date;
      const dueDate = purchaseData.due_date || existing.dueDate;
      const status = purchaseData.status || existing.status;
      const note = purchaseData.note !== undefined ? purchaseData.note : existing.note;

      const { stockReceivedEnabled } = await PurchasesModel.getProcurementModuleFlags(conn);
      if (status === 'received' && stockReceivedEnabled) {
        const err = new Error('Stock Received (GRN) module is enabled. Please use Add Stock Received to receive items into inventory.');
        err.statusCode = 400;
        throw err;
      }
      const isDirectReceiveOnSave = status === 'received' && !stockReceivedEnabled;

      const orderDiscount = parseFloat(purchaseData.order_discount !== undefined ? purchaseData.order_discount : existing.orderDiscount);
      const orderTax = parseFloat(purchaseData.order_tax !== undefined ? purchaseData.order_tax : existing.orderTax);
      const shipping = parseFloat(purchaseData.shipping !== undefined ? purchaseData.shipping : existing.shipping);

      // Delete existing unreceived items
      await conn.query('DELETE FROM aura_purchase_items WHERE purchase_id = ?', [purchaseId]);

      // Re-insert items (and directly post stock if transitioning to 'received' in Direct Mode)
      let productSubtotal = 0;
      let productDiscountTotal = 0;
      let productTaxTotal = 0;

      for (const item of items) {
        const prodId = parseInt(item.product_id, 10) || 0;
        const optId = item.option_id ? parseInt(item.option_id, 10) : null;
        const itemQty = Math.max(parseFloat(item.quantity) || 1, 0);
        const unitCost = Math.max(parseFloat(item.unit_cost) || 0, 0);

        let unitId = item.product_unit_id || item.unit_id || null;
        let unitCode = item.product_unit_code || item.unit_code || null;
        let unitObj = null;

        if (unitId) {
          const [uRows] = await conn.query('SELECT * FROM aura_units WHERE id = ?', [unitId]);
          if (uRows.length) {
            unitObj = uRows[0];
            unitCode = unitObj.code;
          }
        } else if (prodId) {
          const [pRows] = await conn.query(
            'SELECT p.purchase_unit, p.unit, u.code, u.operator, u.operation_value FROM aura_products p LEFT JOIN aura_units u ON u.id = COALESCE(p.purchase_unit, p.unit) WHERE p.id = ?',
            [prodId]
          );
          if (pRows.length && pRows[0].code) {
            unitId = pRows[0].purchase_unit || pRows[0].unit;
            unitCode = pRows[0].code;
            unitObj = pRows[0];
          }
        }

        const baseUnitQty = unitToBaseQty(itemQty, unitObj);
        const baseUnitCost = convertToBasePrice(unitCost, unitObj);

        const itemDisc = parseFloat(item.item_discount || item.discount || 0);
        const itemTax = parseFloat(item.item_tax || item.tax || 0);
        const lineTotal = Math.max(0, (itemQty * unitCost) - itemDisc + itemTax);

        productSubtotal += (itemQty * unitCost);
        productDiscountTotal += itemDisc;
        productTaxTotal += itemTax;

        const qtyReceived = isDirectReceiveOnSave ? itemQty : 0;
        const qtyBalance = isDirectReceiveOnSave ? 0 : itemQty;

        const [piRes] = await conn.query(
          `
          INSERT INTO aura_purchase_items
          (
            purchase_id, product_id, product_type, product_code, product_name,
            product_unit_id, product_unit_code, warehouse_id, option_id,
            quantity, unit_quantity, quantity_received, quantity_balance,
            unit_cost, real_unit_cost, net_unit_cost, base_unit_cost,
            item_discount, item_tax, subtotal, status, expiry, date
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `,
          [
            purchaseId,
            prodId,
            item.product_type || 'standard',
            item.product_code || '',
            item.product_name || 'Product',
            unitId,
            unitCode,
            warehouseId,
            optId,
            itemQty,
            baseUnitQty,
            qtyReceived,
            qtyBalance,
            unitCost,
            unitCost,
            unitCost,
            baseUnitCost,
            itemDisc,
            itemTax,
            lineTotal,
            status,
            item.expiry || null,
            purchaseDate
          ]
        );

        if (isDirectReceiveOnSave && prodId > 0) {
          await StockLedger.postStockIn(conn, {
            date: purchaseDate,
            reference_no: existing.referenceNo,
            transaction: StockLedger.TX.PURCHASE,
            transaction_id: purchaseId,
            transaction_item_id: piRes.insertId,
            warehouse_id: warehouseId,
            biller_id: billerId,
            product_id: prodId,
            product_type: item.product_type || 'standard',
            product_code: item.product_code || '',
            product_name: item.product_name || 'Product',
            base_unit_cost: baseUnitCost,
            base_quantity: baseUnitQty,
            unit_quantity: itemQty,
            weight: item.weight || 0,
            unit_code: unitCode,
            unit_id: unitId,
            option_id: optId,
            rack_id: StockLedger.normalizePositiveInt(item.rack_id),
            batch_no: StockLedger.normalizeStr(item.batch_no, 100),
            serial_no: StockLedger.normalizeStr(item.serial_no, 100),
            expiry: StockLedger.normalizeDateOnly(item.expiry),
            user_id: user.id || 1,
          });
        }
      }

      const total = productSubtotal;
      const totalDiscount = productDiscountTotal + orderDiscount;
      const totalTax = productTaxTotal + orderTax;
      const grandTotal = Math.max(0, (total - totalDiscount) + totalTax + shipping);

      // Recalculate payment status based on existing paid
      let paymentStatus = 'due';
      if (existing.paid >= grandTotal && grandTotal > 0) {
        paymentStatus = 'paid';
      } else if (existing.paid > 0) {
        paymentStatus = 'partial';
      }

      await conn.query(
        `
        UPDATE aura_purchases 
        SET 
          supplier_id = ?, supplier = ?, warehouse_id = ?, biller_id = ?,
          date = ?, due_date = ?, note = ?, total = ?,
          product_discount = ?, order_discount = ?, total_discount = ?,
          product_tax = ?, order_tax = ?, total_tax = ?, shipping = ?,
          grand_total = ?, payment_status = ?, status = ?,
          updated_by = ?, updated_at = NOW()
        WHERE id = ?
        `,
        [
          supplierId,
          supplierName,
          warehouseId,
          billerId,
          purchaseDate,
          dueDate,
          note,
          total,
          productDiscountTotal,
          orderDiscount,
          totalDiscount,
          productTaxTotal,
          orderTax,
          totalTax,
          shipping,
          grandTotal,
          paymentStatus,
          status,
          user.id || 1,
          purchaseId
        ]
      );

      await conn.commit();
      return PurchasesModel.getPurchaseById(purchaseId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  /**
   * Update purchase order status (draft -> pending -> ordered -> cancelled)
   */
  async updateStatus(id, newStatus, user = {}) {
    const purchaseId = parseInt(id, 10);
    const purchase = await PurchasesModel.getPurchaseById(purchaseId);
    if (!purchase) {
      throw new Error(`Purchase #${purchaseId} not found`);
    }

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      // If cancelling a purchase that had received goods, reverse both GRN stock receipts and direct 'Purchases' movements
      if (newStatus === 'cancelled' && (purchase.status === 'received' || purchase.status === 'partial')) {
        // 1. Revert any active Stock Received (GRN) vouchers linked to this purchase
        const [linkedGrns] = await conn.query(
          `SELECT id FROM aura_stock_received
           WHERE purchase_id = ? AND LOWER(COALESCE(status, '')) != 'cancelled'`,
          [purchaseId]
        );
        for (const grn of linkedGrns) {
          await revertStockMovementsForReceipt(conn, grn.id);
          await conn.query(
            `UPDATE aura_stock_received SET status = 'cancelled', updated_by = ?, updated_at = NOW() WHERE id = ?`,
            [user.id || 1, grn.id]
          );
        }

        // 2. Delete direct 'Purchases' stock movements cleanly via StockLedgerService (deleteStock trigger updates all 6 tables!)
        await StockLedger.deleteTransactionMovements(
          conn,
          [StockLedger.TX.PURCHASE, StockLedger.TX.PURCHASE_REVERSAL],
          purchaseId
        );

        await conn.query(
          `UPDATE aura_purchase_items SET quantity_received = 0, quantity_balance = quantity, status = 'cancelled' WHERE purchase_id = ?`,
          [purchaseId]
        );
      }

      // Direct Stock Receiving when transitioning status -> 'received' while Stock Received (GRN) sub-module is OFF (AURA_v1 concept)
      if (newStatus === 'received' && purchase.status !== 'received') {
        if (purchase.status === 'cancelled' || purchase.status === 'returned') {
          throw new Error(`Cannot mark a ${purchase.status} purchase as received.`);
        }
        const { stockReceivedEnabled } = await PurchasesModel.getProcurementModuleFlags(conn);
        if (stockReceivedEnabled) {
          const err = new Error(
            'Stock Received (GRN) sub-module is ON. Please use "Add Stock Received" to receive stock, or disable "Stock Received" in Module Settings to receive directly on Purchase.'
          );
          err.statusCode = 400;
          throw err;
        }

        const receiveDate = new Date().toISOString().slice(0, 19).replace('T', ' ');
        for (const it of purchase.items || []) {
          const remainingQty = Math.max(0, parseFloat(it.quantityBalance ?? (it.quantity - it.quantityReceived)) || 0);
          if (remainingQty <= 0 || !it.productId) continue;

          const conversionRatio = (parseFloat(it.quantity) > 0 && parseFloat(it.unitQuantity) > 0)
            ? (parseFloat(it.unitQuantity) / parseFloat(it.quantity))
            : 1;
          const remainingBaseQty = remainingQty * conversionRatio;

          await StockLedger.postStockIn(conn, {
            date: receiveDate,
            reference_no: purchase.referenceNo,
            transaction: StockLedger.TX.PURCHASE,
            transaction_id: purchaseId,
            transaction_item_id: it.id,
            warehouse_id: it.warehouseId || purchase.warehouseId || 1,
            biller_id: purchase.billerId || 1,
            product_id: it.productId,
            product_type: 'standard',
            product_code: it.productCode || '',
            product_name: it.productName || 'Product',
            base_unit_cost: parseFloat(it.baseUnitCost || it.unitCost || 0),
            base_quantity: remainingBaseQty,
            unit_quantity: remainingQty,
            weight: 0,
            unit_code: it.unitCode || 'Unit',
            unit_id: it.unitId || null,
            option_id: it.optionId || null,
            expiry: StockLedger.normalizeDateOnly(it.expiry),
            user_id: user.id || 1,
          });
        }

        await conn.query(
          `UPDATE aura_purchase_items SET quantity_received = quantity, quantity_balance = 0, status = 'received' WHERE purchase_id = ?`,
          [purchaseId]
        );
      }

      await conn.query(
        `UPDATE aura_purchases SET status = ?, updated_by = ?, updated_at = NOW() WHERE id = ?`,
        [newStatus, user.id || 1, purchaseId]
      );

      await conn.commit();
      return PurchasesModel.getPurchaseById(purchaseId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  /**
   * Receive goods for a purchase order (creates Stock Received GRN voucher + posts to aura_stock_movement)
   */
  async receiveGoods(id, receivePayload = [], user = {}) {
    const purchaseId = parseInt(id, 10);
    const purchase = await PurchasesModel.getPurchaseById(purchaseId);
    if (!purchase) {
      throw new Error(`Purchase #${purchaseId} not found`);
    }

    if (purchase.status === 'cancelled' || purchase.status === 'returned') {
      throw new Error(`Cannot receive goods for a ${purchase.status} purchase`);
    }

    const isArrayPayload = Array.isArray(receivePayload);
    const receiveItems = isArrayPayload ? receivePayload : (receivePayload?.items || []);
    const meta = isArrayPayload ? {} : (receivePayload || {});

    const grnItems = [];
    for (const recItem of receiveItems) {
      const itemId = parseInt(recItem.item_id || recItem.purchase_item_id || recItem.id, 10);
      const qtyToReceive = Math.max(parseFloat(recItem.quantity_to_receive ?? recItem.received_quantity ?? recItem.quantity ?? 0), 0);
      if (qtyToReceive <= 0) continue;

      const dbItem = purchase.items.find(it => it.id === itemId);
      if (!dbItem) {
        throw new Error(`Purchase item #${itemId} not found in this order`);
      }

      if (qtyToReceive > (dbItem.quantityBalance + 0.0001)) {
        throw new Error(`Cannot receive ${qtyToReceive} for ${dbItem.productName}. Maximum remaining balance is ${dbItem.quantityBalance}`);
      }

      grnItems.push({
        purchase_item_id: dbItem.id,
        product_id: dbItem.productId,
        product_code: dbItem.productCode,
        product_name: dbItem.productName,
        product_type: 'standard',
        product_unit_id: dbItem.unitId,
        product_unit_code: dbItem.unitCode || 'Unit',
        option_id: dbItem.optionId || null,
        unit_cost: parseFloat(recItem.unit_cost ?? dbItem.unitCost ?? 0),
        quantity: qtyToReceive,
        quantity_ordered: dbItem.quantity,
        quantity_rejected: Math.max(0, parseFloat(recItem.quantity_rejected || 0)),
        batch_no: recItem.batch_no || '',
        expiry: recItem.expiry || dbItem.expiry || null,
      });
    }

    if (grnItems.length === 0) {
      throw new Error('Please provide at least one item with a positive quantity to receive.');
    }

    // Determine whether this receipt completes all remaining balances on the purchase
    const receivingMap = new Map(grnItems.map(g => [g.purchase_item_id, g.quantity]));
    const completesAll = purchase.items.every(it => {
      const incoming = receivingMap.get(it.id) || 0;
      return (it.quantityReceived + incoming) + 1e-6 >= it.quantity;
    });
    const grnStatus = meta.status || (completesAll ? 'received' : 'partial');

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const receiptDate = meta.date
        ? String(meta.date).replace('T', ' ').slice(0, 19)
        : new Date().toISOString().slice(0, 19).replace('T', ' ');

      const grnResult = await createGrnTransaction(conn, {
        date: receiptDate,
        biller_id: purchase.billerId || null,
        supplier_id: purchase.supplierId,
        supplier: purchase.supplier,
        warehouse_id: meta.warehouse_id || purchase.warehouseId,
        purchase_id: purchaseId,
        purchase_order_id: purchase.purchaseOrderId || null,
        re_reference_no: meta.reference_no || meta.re_reference_no || null,
        pu_reference_no: purchase.referenceNo,
        si_reference_no: meta.si_reference_no || null,
        dn_reference: meta.dn_reference || null,
        truck: meta.truck || null,
        note: meta.note || `Goods received against Purchase ${purchase.referenceNo}`,
        status: grnStatus,
        received_by: meta.received_by || null,
        items: grnItems,
      }, user);

      await conn.commit();
      const updated = await PurchasesModel.getPurchaseById(purchaseId);
      if (updated) {
        updated.latestStockReceived = grnResult;
      }
      return updated;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  /**
   * Add payment to purchase
   */
  async addPayment(id, paymentData, user = {}) {
    const purchaseId = parseInt(id, 10);
    const purchase = await PurchasesModel.getPurchaseById(purchaseId);
    if (!purchase) {
      throw new Error(`Purchase #${purchaseId} not found`);
    }

    const amount = parseFloat(paymentData.amount);
    if (isNaN(amount) || amount <= 0) {
      throw new Error('Payment amount must be greater than 0');
    }

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      let payRef = paymentData.reference_no;
      if (!payRef || payRef.trim() === '') {
        const [cnt] = await conn.query('SELECT COUNT(*) AS total FROM aura_payments WHERE purchase_id = ?', [purchaseId]);
        payRef = `PAY-${purchase.referenceNo}-${(cnt[0]?.total || 0) + 1}`;
      }

      const payDate = paymentData.date || new Date().toISOString().slice(0, 19).replace('T', ' ');
      const paidBy = paymentData.paid_by || 'cash';
      const chequeNo = paymentData.cheque_no || null;
      const note = paymentData.note || '';

      await conn.query(
        `
        INSERT INTO aura_payments
        (
          date, purchase_id, reference_no, paid_by, cheque_no,
          amount, amount_usd, type, note, created_by
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, 'sent', ?, ?)
        `,
        [
          payDate,
          purchaseId,
          payRef,
          paidBy,
          chequeNo,
          amount,
          amount,
          note,
          user.id || 1
        ]
      );

      // Re-sum payments for purchase
      const [sumRows] = await conn.query(
        'SELECT COALESCE(SUM(amount), 0) AS total_paid FROM aura_payments WHERE purchase_id = ?',
        [purchaseId]
      );

      const totalPaid = parseFloat(sumRows[0]?.total_paid || 0);
      let paymentStatus = 'due';
      if (totalPaid >= purchase.grandTotal && purchase.grandTotal > 0) {
        paymentStatus = 'paid';
      } else if (totalPaid > 0) {
        paymentStatus = 'partial';
      }

      await conn.query(
        'UPDATE aura_purchases SET paid = ?, payment_status = ?, updated_by = ?, updated_at = NOW() WHERE id = ?',
        [totalPaid, paymentStatus, user.id || 1, purchaseId]
      );

      await conn.commit();
      return PurchasesModel.getPurchaseById(purchaseId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  /**
   * Delete payment from purchase
   */
  async deletePayment(purchaseId, paymentId) {
    const pId = parseInt(purchaseId, 10);
    const payId = parseInt(paymentId, 10);

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      await conn.query('DELETE FROM aura_payments WHERE id = ? AND purchase_id = ?', [payId, pId]);

      // Re-sum payments
      const [sumRows] = await conn.query(
        'SELECT COALESCE(SUM(amount), 0) AS total_paid FROM aura_payments WHERE purchase_id = ?',
        [pId]
      );

      const totalPaid = parseFloat(sumRows[0]?.total_paid || 0);
      const [purch] = await conn.query('SELECT grand_total FROM aura_purchases WHERE id = ?', [pId]);
      const grandTotal = parseFloat(purch[0]?.grand_total || 0);

      let paymentStatus = 'due';
      if (totalPaid >= grandTotal && grandTotal > 0) {
        paymentStatus = 'paid';
      } else if (totalPaid > 0) {
        paymentStatus = 'partial';
      }

      await conn.query(
        'UPDATE aura_purchases SET paid = ?, payment_status = ?, updated_at = NOW() WHERE id = ?',
        [totalPaid, paymentStatus, pId]
      );

      await conn.commit();
      return PurchasesModel.getPurchaseById(pId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  /**
   * Safe Delete Purchase
   * Forbids deletion if goods have already been received or payments exist
   */
  async deletePurchase(id) {
    const purchaseId = parseInt(id, 10);
    const purchase = await PurchasesModel.getPurchaseById(purchaseId);
    if (!purchase) {
      throw new Error(`Purchase #${purchaseId} not found`);
    }

    // Safety checks
    if (purchase.payments && purchase.payments.length > 0) {
      throw new Error(`Cannot delete purchase #${purchase.referenceNo} because it has ${purchase.payments.length} associated payment records. Please delete payments first or cancel the purchase.`);
    }

    const hasReceivedItems = purchase.items.some(it => it.quantityReceived > 0);
    if (hasReceivedItems || purchase.status === 'received' || purchase.status === 'partial') {
      throw new Error(`Cannot delete purchase #${purchase.referenceNo} because stock has already been received into the warehouse. Please cancel the purchase order instead to safely reverse inventory.`);
    }

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      // Delete items
      await conn.query('DELETE FROM aura_purchase_items WHERE purchase_id = ?', [purchaseId]);
      // Delete header
      await conn.query('DELETE FROM aura_purchases WHERE id = ?', [purchaseId]);

      await conn.commit();
      return { success: true, message: `Purchase #${purchase.referenceNo} deleted successfully` };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  /**
   * Get metadata options (suppliers, warehouses, units, next reference)
   */
  async getMetadata() {
    const [suppliers] = await db.query(
      `SELECT id, name, company, email, phone, address, city FROM aura_companies WHERE group_name = 'supplier' ORDER BY name ASC`
    );

    const [warehouses] = await db.query(
      `SELECT id, code, name, address, phone FROM aura_warehouses ORDER BY name ASC`
    );

    const [units] = await db.query(
      `SELECT id, code, name, base_unit, operator, operation_value FROM aura_units ORDER BY name ASC`
    );

    const [nextRef, moduleFlags] = await Promise.all([
      PurchasesModel.generateNextReference(),
      PurchasesModel.getProcurementModuleFlags(),
    ]);

    return {
      suppliers: suppliers.map(s => ({
        id: s.id,
        name: s.name || s.company,
        company: s.company || '-',
        email: s.email || '',
        phone: s.phone || '',
        address: s.address || ''
      })),
      warehouses: warehouses.map(w => ({
        id: w.id,
        code: w.code,
        name: w.name
      })),
      units: units.map(u => ({
        id: u.id,
        code: u.code,
        name: u.name,
        baseUnit: u.base_unit,
        operator: u.operator,
        operationValue: parseFloat(u.operation_value || 1)
      })),
      nextReference: nextRef,
      ...moduleFlags,
    };
  }
};

module.exports = PurchasesModel;
