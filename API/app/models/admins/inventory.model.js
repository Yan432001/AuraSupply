const { db } = require('../../config/utill/helper');
const { logError } = require('../../config/utill/logErr');
const UnitsModel = require('./units.model');
const { createGrnTransaction } = require('../../services/stockReceiving.service');
const StockLedger = require('../../services/stockLedger.service');

/**
 * AURA Inventory & Variant Domain Model
 * Ported from and aligned with AURA_v1 (bpas/models/admin/Products_model.php & Transfers_model.php)
 */
class InventoryModel {
  /**
   * List products with search, category, warehouse, stockStatus filters, pagination, and sorting
   */
  static async getProducts({
    search = '',
    category_id = null,
    brand_id = null,
    biller_id = null,
    biller_ids = null,
    shop_id = null,
    warehouse_id = null,
    stock_status = 'all', // 'all', 'in_stock', 'low_stock', 'out_of_stock'
    status = 'all', // 'all', 'active', 'inactive'
    type = 'all',
    page = 1,
    limit = 50,
    sort_by = 'p.id',
    sort_order = 'DESC'
  } = {}) {
    try {
      const offset = (Math.max(1, parseInt(page)) - 1) * Math.max(1, parseInt(limit));
      const params = [];
      let whereClauses = ['1=1'];

      if (search && search.trim() !== '') {
        const term = `%${search.trim()}%`;
        whereClauses.push(`(
          p.name LIKE ? OR 
          p.code LIKE ? OR 
          p.barcode LIKE ? OR 
          p.sku LIKE ? OR 
          p.item_code LIKE ? OR 
          p.second_name LIKE ? OR 
          p.barcode_symbology LIKE ? OR 
          p.details LIKE ? OR
          EXISTS (
            SELECT 1 FROM aura_product_variants pv 
            WHERE pv.product_id = p.id AND (pv.name LIKE ? OR pv.sku LIKE ? OR pv.barcode LIKE ?)
          )
        )`);
        params.push(term, term, term, term, term, term, term, term, term, term, term);
      }

      if (category_id && category_id !== 'all') {
        whereClauses.push('p.category_id = ?');
        params.push(parseInt(category_id));
      }

      if (brand_id && brand_id !== 'all') {
        whereClauses.push('(p.brand_id = ? OR p.brand = ?)');
        params.push(parseInt(brand_id), parseInt(brand_id));
      }

      const effectiveBillerId = biller_id || shop_id;
      if (Array.isArray(biller_ids)) {
        if (biller_ids.length === 0) {
          whereClauses.push('1 = 0');
        } else if (biller_ids.length === 1) {
          whereClauses.push('p.biller_id = ?');
          params.push(parseInt(biller_ids[0], 10));
        } else {
          whereClauses.push(`p.biller_id IN (${biller_ids.map(() => '?').join(', ')})`);
          params.push(...biller_ids.map((id) => parseInt(id, 10)));
        }
      } else if (effectiveBillerId && effectiveBillerId !== 'all') {
        whereClauses.push('p.biller_id = ?');
        params.push(parseInt(effectiveBillerId));
      }

      if (warehouse_id && warehouse_id !== 'all') {
        whereClauses.push(`EXISTS (
          SELECT 1 FROM aura_warehouses_products wp 
          WHERE wp.product_id = p.id AND wp.warehouse_id = ?
        )`);
        params.push(parseInt(warehouse_id));
      }

      if (status === 'active') {
        whereClauses.push('(p.status = 1 OR p.status IS NULL)');
      } else if (status === 'inactive') {
        whereClauses.push('p.status = 0');
      }

      if (type && type !== 'all') {
        whereClauses.push('p.type = ?');
        params.push(type);
      }

      if (stock_status === 'low_stock') {
        whereClauses.push('p.quantity > 0 AND p.quantity <= COALESCE(p.alert_quantity, 10)');
      } else if (stock_status === 'out_of_stock') {
        whereClauses.push('p.quantity <= 0');
      } else if (stock_status === 'in_stock') {
        whereClauses.push('p.quantity > COALESCE(p.alert_quantity, 10)');
      }

      const whereSql = whereClauses.join(' AND ');

      // Total count
      const [countResult] = await db.query(`SELECT COUNT(*) as total FROM aura_products p WHERE ${whereSql}`, params);
      const total = countResult[0]?.total || 0;

      // Safe sorting column
      const safeSortCols = {
        'id': 'p.id',
        'code': 'p.code',
        'name': 'p.name',
        'price': 'p.price',
        'cost': 'p.cost',
        'quantity': 'p.quantity',
        'category': 'category_name'
      };
      const orderCol = safeSortCols[sort_by] || 'p.id';
      const orderDir = String(sort_order).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

      const selectSql = `
        SELECT 
          p.*,
          c.name AS category_name,
          c.code AS category_code,
          c.slug AS category_slug,
          b.name AS brand_name,
          u.name AS unit_name,
          u.code AS unit_code,
          comp.name AS biller_name,
          comp.company AS biller_company,
          comp.slug AS biller_slug,
          comp.logo AS biller_logo,
          (SELECT COUNT(*) FROM aura_product_variants pv WHERE pv.product_id = p.id) AS variant_count,
          (SELECT GROUP_CONCAT(CONCAT(w.name, ': ', wp.quantity) SEPARATOR ', ')
           FROM aura_warehouses_products wp
           JOIN aura_warehouses w ON w.id = wp.warehouse_id
           WHERE wp.product_id = p.id) AS warehouse_stocks_summary
        FROM aura_products p
        LEFT JOIN aura_categories c ON p.category_id = c.id
        LEFT JOIN aura_brands b ON b.id = COALESCE(p.brand_id, p.brand)
        LEFT JOIN aura_units u ON p.unit = u.id
        LEFT JOIN aura_companies comp ON p.biller_id = comp.id AND comp.group_name = 'biller'
        WHERE ${whereSql}
        ORDER BY ${orderCol} ${orderDir}
        LIMIT ? OFFSET ?
      `;

      const [products] = await db.query(selectSql, [...params, parseInt(limit), parseInt(offset)]);

      // Fetch variants for all loaded products
      const productIds = products.map(p => p.id);
      let variantsByProductId = {};
      let warehousesByProductId = {};
      let unitPricesByProductId = {};

      if (productIds.length > 0) {
        const placeholders = productIds.map(() => '?').join(',');
        
        // 1. Fetch variants
        const [variants] = await db.query(`
          SELECT pv.*,
                 (SELECT GROUP_CONCAT(CONCAT(w.name, ': ', wpv.quantity) SEPARATOR ', ')
                  FROM aura_warehouses_products_variants wpv
                  JOIN aura_warehouses w ON w.id = wpv.warehouse_id
                  WHERE wpv.option_id = pv.id) AS warehouse_stocks_summary
          FROM aura_product_variants pv
          WHERE pv.product_id IN (${placeholders})
          ORDER BY pv.id ASC
        `, productIds);

        variants.forEach(v => {
          let parsedAttrs = null;
          try {
            parsedAttrs = v.attributes ? (typeof v.attributes === 'string' ? JSON.parse(v.attributes) : v.attributes) : null;
          } catch (_) {}

          if (!variantsByProductId[v.product_id]) variantsByProductId[v.product_id] = [];
          variantsByProductId[v.product_id].push({
            ...v,
            price: parseFloat(v.price) || 0,
            cost: parseFloat(v.cost) || 0,
            quantity: parseFloat(v.quantity) || 0,
            attributes: parsedAttrs,
            status: v.status !== 0 ? 'active' : 'inactive'
          });
        });

        // 2. Fetch warehouse stock balances
        const [whStocks] = await db.query(`
          SELECT wp.product_id, wp.warehouse_id, wp.quantity, wp.rack, w.name as warehouse_name, w.code as warehouse_code
          FROM aura_warehouses_products wp
          JOIN aura_warehouses w ON w.id = wp.warehouse_id
          WHERE wp.product_id IN (${placeholders})
        `, productIds);

        whStocks.forEach(ws => {
          if (!warehousesByProductId[ws.product_id]) warehousesByProductId[ws.product_id] = [];
          warehousesByProductId[ws.product_id].push({
            warehouse_id: ws.warehouse_id,
            warehouse_name: ws.warehouse_name,
            warehouse_code: ws.warehouse_code,
            quantity: parseFloat(ws.quantity) || 0,
            rack: ws.rack || ''
          });
        });

        // 3. Fetch unit_prices for all loaded products
        const [unitRows] = await db.query(`
          SELECT 
            cp.product_id,
            u.id AS unit_id,
            u.code,
            u.name,
            u.base_unit,
            u.operator,
            u.unit_value,
            u.operation_value,
            COALESCE(CAST(u.operation_value AS DECIMAL(15,4)), 1) AS unit_qty,
            COALESCE(cp.price, 0) AS price,
            COALESCE(cp.cost, 0) AS cost,
            cp.product_code AS product_code
          FROM aura_cost_price_by_units cp
          JOIN aura_units u ON u.id = cp.unit_id
          WHERE cp.product_id IN (${placeholders})
          ORDER BY (u.id = u.base_unit OR u.base_unit IS NULL) DESC, cp.id ASC
        `, productIds);

        unitRows.forEach(ur => {
          if (!unitPricesByProductId[ur.product_id]) unitPricesByProductId[ur.product_id] = [];
          unitPricesByProductId[ur.product_id].push({
            id: ur.unit_id,
            unit_id: ur.unit_id,
            code: ur.code,
            name: ur.name,
            base_unit: ur.base_unit,
            operator: ur.operator,
            unit_value: ur.unit_value,
            operation_value: ur.operation_value,
            unit_qty: parseFloat(ur.unit_qty) || 1,
            price: parseFloat(ur.price) || 0,
            cost: parseFloat(ur.cost) || 0,
            product_code: ur.product_code || '',
            is_base: ur.base_unit === null
          });
        });
      }

      const formattedProducts = products.map(p => {
        const price = parseFloat(p.price) || 0;
        const cost = parseFloat(p.cost) || 0;
        const quantity = parseFloat(p.quantity) || 0;
        const alertQuantity = parseFloat(p.alert_quantity) || 10;
        const pVariants = variantsByProductId[p.id] || [];
        const pWarehouses = warehousesByProductId[p.id] || [];
        let pUnitPrices = unitPricesByProductId[p.id] || [];
        if (pUnitPrices.length === 0 && p.unit) {
          pUnitPrices = [
            {
              id: p.unit,
              unit_id: p.unit,
              code: p.unit_name || 'Unit',
              name: p.unit_name || 'Unit',
              unit_qty: 1,
              price: price,
              cost: cost,
              product_code: p.code || '',
              is_base: true
            }
          ];
        }

        let imageUrl = p.image || '/placeholder.png';
        if (imageUrl && !imageUrl.startsWith('http') && !imageUrl.startsWith('/')) {
          imageUrl = `/assets/uploads/${imageUrl}`;
        }

        let stockStatusTag = 'in_stock';
        if (quantity <= 0) {
          stockStatusTag = 'out_of_stock';
        } else if (quantity <= alertQuantity) {
          stockStatusTag = 'low_stock';
        }

        const resolvedBillerName = p.biller_name || p.biller_company || 'Aura Specialty Coffee';
        const resolvedBillerId = p.biller_id && p.biller_id !== 1 ? p.biller_id : 3;

        return {
          id: p.id,
          key: p.id,
          code: p.code || '',
          barcode: p.barcode || p.code || '',
          sku: p.sku || p.code || '',
          name: p.name || '',
          second_name: p.second_name || '',
          slug: p.slug || `prod-${p.id}`,
          item_code: p.item_code || '',
          barcode_symbology: p.barcode_symbology || 'Code128',
          category_id: p.category_id,
          category: p.category_name || 'Uncategorized',
          category_name: p.category_name || 'Uncategorized',
          categorySlug: p.category_slug || 'general',
          unit_id: p.unit,
          unit: p.unit_name || 'Pcs',
          unit_name: p.unit_name || 'Pcs',
          price,
          originalPrice: p.promo_price ? price : Number((price * 1.25).toFixed(2)),
          promo_price: p.promo_price ? parseFloat(p.promo_price) : null,
          promotion: Boolean(p.promotion),
          cost,
          quantity,
          stock: quantity,
          stockCount: quantity,
          alert_quantity: alertQuantity,
          alertQuantity,
          stock_status: stockStatusTag,
          inStock: quantity > 0,
          image: imageUrl,
          type: p.type || 'standard',
          track_quantity: p.track_quantity !== undefined && p.track_quantity !== null
            ? Number(p.track_quantity)
            : ((p.type === 'service' || p.type === 'digital') ? 0 : 1),
          status: p.status === 0 ? 'inactive' : 'active',
          visibleOnWebsite: p.status !== 0,
          featured: Boolean(p.featured),
          brand_id: p.brand_id || p.brand || null,
          brand: p.brand_name || p.brand || '',
          brand_name: p.brand_name || p.brand || '',
          biller_id: resolvedBillerId,
          storeId: resolvedBillerId,
          shop_id: resolvedBillerId,
          shopId: resolvedBillerId,
          billerName: resolvedBillerName,
          biller_name: resolvedBillerName,
          shopName: resolvedBillerName,
          storeName: resolvedBillerName,
          store_name: resolvedBillerName,
          seller: resolvedBillerName,
          storeSlug: p.biller_slug || `store-${resolvedBillerId}`,
          sellerLogo: p.biller_logo || null,
          moq: parseInt(p.moq) || 1,
          details: p.details || p.product_details || '',
          description: p.details || p.product_details || '',
          product_details: p.product_details || p.details || '',
          variants: pVariants,
          variant_count: pVariants.length,
          unit_prices: pUnitPrices,
          units: pUnitPrices,
          warehouses: pWarehouses,
          warehouse_stock: pWarehouses,
          warehouse_stocks_summary: p.warehouse_stocks_summary || ''
        };
      });

      // Defensive deduplication to guarantee unique product keys in React tables and selectors
      const seenInvIds = new Set();
      const uniqueInvProducts = formattedProducts.filter(p => {
        if (!p || !p.id || seenInvIds.has(p.id)) return false;
        seenInvIds.add(p.id);
        return true;
      });

      return {
        products: uniqueInvProducts,
        total: Math.max(total, uniqueInvProducts.length),
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(total / limit) || 1
      };
    } catch (err) {
      logError('InventoryModel.getProducts', err, null);
      throw err;
    }
  }

  /**
   * Get single product with full variants, warehouse balances, photos, and multi-units
  /**
   * Get single product with complete AURA_v1-parity details:
   * - Category, Subcategory, Brand, Store/Biller, Base/Sale/Purchase Units, Tax Rate, Project
   * - Suppliers (supplier1..5 + purchase history suppliers)
   * - Warehouse stock balances (with Warehouse Group, Store, Rack, Weight, Avg Cost, Alert Qty)
   * - Multi-Unit cost & selling prices (aura_units + aura_cost_price_by_units + aura_product_units)
   * - Price Group tier pricing (aura_product_prices + aura_multi_buys_prices + aura_price_groups)
   * - Product Expiry quantities by Warehouse (aura_stock_movement + aura_purchase_items fallback)
   * - Product Variants, Options & Warehouse-Variant quantities
   * - Combo items, Add-On items, Multi-photo Gallery, Custom Fields & Recent Stock Movements
   */
  static async getProductById(id, options = {}) {
    try {
      const { allowedWarehouseIds = null, isAdmin = true } = options || {};
      const shouldFilterWh = !isAdmin && Array.isArray(allowedWarehouseIds);

      const [rows] = await db.query(`
        SELECT 
          p.*,
          c.name AS category_name,
          sc.name AS subcategory_name,
          b.name AS brand_name,
          u.name AS unit_name,
          u.code AS unit_code,
          su.name AS sale_unit_name,
          su.code AS sale_unit_code,
          pu.name AS purchase_unit_name,
          pu.code AS purchase_unit_code,
          tr.name AS tax_rate_name,
          tr.code AS tax_rate_code,
          tr.rate AS tax_rate_value,
          tr.type AS tax_rate_type,
          proj.project_name AS project_name,
          comp.name AS biller_name,
          comp.company AS biller_company,
          comp.logo AS biller_logo,
          comp.phone AS biller_phone,
          comp.address AS biller_address
        FROM aura_products p
        LEFT JOIN aura_categories c ON p.category_id = c.id
        LEFT JOIN aura_categories sc ON p.subcategory_id = sc.id
        LEFT JOIN aura_brands b ON b.id = COALESCE(NULLIF(p.brand_id, 0), NULLIF(p.brand, 0))
        LEFT JOIN aura_units u ON p.unit = u.id
        LEFT JOIN aura_units su ON p.sale_unit = su.id
        LEFT JOIN aura_units pu ON p.purchase_unit = pu.id
        LEFT JOIN aura_tax_rates tr ON p.tax_rate = tr.id
        LEFT JOIN aura_projects proj ON p.project_id = proj.project_id
        LEFT JOIN aura_companies comp ON p.biller_id = comp.id
        WHERE p.id = ?
        LIMIT 1
      `, [id]);

      if (!rows || rows.length === 0) return null;
      const p = rows[0];

      // 1. Resolve Configured Suppliers (supplier1..5 from both aura_companies and aura_users) + Purchase History Suppliers
      const suppliers = [];
      const configuredSupplierIds = [];
      for (let idx = 1; idx <= 5; idx++) {
        const sid = Number(p[`supplier${idx}`] || 0);
        if (sid > 0) configuredSupplierIds.push(sid);
      }

      const supCompMap = new Map();
      const supUserMap = new Map();
      if (configuredSupplierIds.length > 0) {
        try {
          const [scRows] = await db.query(
            `SELECT id, name, company, phone, email, address FROM aura_companies WHERE id IN (?)`,
            [configuredSupplierIds]
          );
          (scRows || []).forEach(r => supCompMap.set(Number(r.id), r));
        } catch (_) {}
        try {
          const [suRows] = await db.query(
            `SELECT id, username, first_name, last_name, company, phone, email FROM aura_users WHERE id IN (?)`,
            [configuredSupplierIds]
          );
          (suRows || []).forEach(r => supUserMap.set(Number(r.id), r));
        } catch (_) {}
      }

      for (let idx = 1; idx <= 5; idx++) {
        const sid = Number(p[`supplier${idx}`] || 0);
        const sPrice = p[`supplier${idx}price`];
        const sPartNo = p[`supplier${idx}_part_no`];
        if (sid > 0 || (sPrice !== null && sPrice !== undefined && Number(sPrice) > 0) || (sPartNo && String(sPartNo).trim())) {
          const compRec = supCompMap.get(sid);
          const userRec = supUserMap.get(sid);
          const name = compRec
            ? (compRec.company && compRec.name && compRec.company !== compRec.name ? `${compRec.name} (${compRec.company})` : (compRec.name || compRec.company))
            : userRec
            ? (`${userRec.first_name || ''} ${userRec.last_name || ''}`.trim() || userRec.company || userRec.username)
            : (sid > 0 ? `Supplier #${sid}` : `Supplier Slot ${idx}`);
          suppliers.push({
            slot: idx,
            id: sid || null,
            name,
            company: compRec?.company || userRec?.company || '',
            phone: compRec?.phone || userRec?.phone || '',
            email: compRec?.email || userRec?.email || '',
            part_no: sPartNo || '',
            price: sPrice !== null && sPrice !== undefined ? parseFloat(sPrice) : null,
            source: 'configured',
          });
        }
      }

      // Also fetch distinct suppliers from purchase history for this product
      try {
        const [histSup] = await db.query(`
          SELECT pur.supplier_id, COALESCE(NULLIF(pur.supplier, ''), sc.name, sc.company, CONCAT(su.first_name, ' ', su.last_name)) AS supplier_name,
                 COALESCE(sc.company, su.company, '') AS company,
                 COALESCE(sc.phone, su.phone, '') AS phone,
                 COALESCE(sc.email, su.email, '') AS email,
                 MAX(pur.date) AS last_purchase_date,
                 AVG(pi.net_unit_cost) AS avg_unit_cost,
                 SUM(pi.quantity) AS total_purchased_qty,
                 MAX(pi.supplier_part_no) AS part_no
          FROM aura_purchase_items pi
          JOIN aura_purchases pur ON pur.id = pi.purchase_id
          LEFT JOIN aura_companies sc ON sc.id = pur.supplier_id
          LEFT JOIN aura_users su ON su.id = pur.supplier_id
          WHERE pi.product_id = ? AND (pur.supplier_id > 0 OR (pur.supplier IS NOT NULL AND pur.supplier != ''))
          GROUP BY pur.supplier_id, supplier_name, company, phone, email
          ORDER BY last_purchase_date DESC
          LIMIT 5
        `, [id]);

        const existingSupIds = new Set(suppliers.filter(s => s.id).map(s => Number(s.id)));
        for (const hs of histSup || []) {
          if (hs.supplier_id && existingSupIds.has(Number(hs.supplier_id))) continue;
          suppliers.push({
            slot: null,
            id: hs.supplier_id ? Number(hs.supplier_id) : null,
            name: String(hs.supplier_name || '').trim() || `Supplier #${hs.supplier_id}`,
            company: hs.company || '',
            phone: hs.phone || '',
            email: hs.email || '',
            part_no: hs.part_no || '',
            price: hs.avg_unit_cost ? Number(parseFloat(hs.avg_unit_cost).toFixed(4)) : null,
            last_purchase_date: hs.last_purchase_date,
            total_purchased_qty: parseFloat(hs.total_purchased_qty) || 0,
            source: 'purchase_history',
          });
        }
      } catch (_) {}

      // 2. Variants with warehouse quantities
      const [variants] = await db.query(`
        SELECT pv.*,
               wpv.warehouse_id,
               wpv.quantity AS warehouse_quantity,
               wpv.weight AS warehouse_weight,
               wpv.rack AS warehouse_rack,
               w.name AS warehouse_name,
               w.code AS warehouse_code
        FROM aura_product_variants pv
        LEFT JOIN aura_warehouses_products_variants wpv ON wpv.option_id = pv.id
        LEFT JOIN aura_warehouses w ON w.id = wpv.warehouse_id
        WHERE pv.product_id = ?
        ORDER BY pv.id ASC
      `, [id]);

      const variantMap = new Map();
      const variantWarehouseStocks = [];
      (variants || []).forEach(v => {
        if (!variantMap.has(v.id)) {
          let parsedAttrs = null;
          try {
            parsedAttrs = v.attributes ? (typeof v.attributes === 'string' ? JSON.parse(v.attributes) : v.attributes) : null;
          } catch (_) {}

          variantMap.set(v.id, {
            id: v.id,
            product_id: v.product_id,
            name: v.name,
            sku: v.sku || '',
            barcode: v.barcode || '',
            image: v.image || '',
            attributes: parsedAttrs,
            price: parseFloat(v.price) || parseFloat(p.price) || 0,
            cost: parseFloat(v.cost) || parseFloat(p.cost) || 0,
            quantity: parseFloat(v.quantity) || 0,
            status: v.status !== 0 ? 'active' : 'inactive',
            warehouses: []
          });
        }

        if (v.warehouse_id && (!shouldFilterWh || allowedWarehouseIds.includes(Number(v.warehouse_id)))) {
          const whQty = parseFloat(v.warehouse_quantity) || 0;
          variantMap.get(v.id).warehouses.push({
            warehouse_id: Number(v.warehouse_id),
            warehouse_name: v.warehouse_name,
            warehouse_code: v.warehouse_code || '',
            quantity: whQty,
            weight: parseFloat(v.warehouse_weight) || 0,
            rack: v.warehouse_rack || '',
          });
          variantWarehouseStocks.push({
            variant_id: Number(v.id),
            variant_name: v.name,
            sku: v.sku || '',
            warehouse_id: Number(v.warehouse_id),
            warehouse_name: v.warehouse_name || `Warehouse #${v.warehouse_id}`,
            warehouse_code: v.warehouse_code || '',
            quantity: whQty,
            weight: parseFloat(v.warehouse_weight) || 0,
            rack: v.warehouse_rack || '',
            cost: parseFloat(v.cost) || parseFloat(p.cost) || 0,
            price: parseFloat(v.price) || parseFloat(p.price) || 0,
          });
        }
      });

      // Product Options (legacy BPAS product_options)
      let productOptions = [];
      try {
        const [optRows] = await db.query(
          'SELECT id, option_id, name, start_no, last_no FROM aura_product_options WHERE product_id = ? ORDER BY id ASC',
          [id]
        );
        productOptions = optRows || [];
      } catch (_) {}

      // 3. Warehouse Stock Balances (with Warehouse Group, Store/Biller, Rack, Weight, Avg Cost, Alert Qty)
      let whStocks = [];
      try {
        const [rawWhStocks] = await db.query(`
          SELECT wp.warehouse_id, wp.quantity, wp.weight, wp.rack, wp.rack_id, wp.avg_cost, wp.qty_alert,
                 w.name AS warehouse_name, w.code AS warehouse_code,
                 w.parent_id, pw.name AS parent_warehouse_name, pw.code AS parent_warehouse_code,
                 w.biller_id AS warehouse_biller_id,
                 COALESCE(wb.company, wb.name) AS warehouse_store_name,
                 COALESCE(NULLIF(wp.rack, ''), pr.name) AS rack_name
          FROM aura_warehouses_products wp
          JOIN aura_warehouses w ON w.id = wp.warehouse_id
          LEFT JOIN aura_warehouses pw ON pw.id = w.parent_id
          LEFT JOIN aura_companies wb ON wb.id = w.biller_id
          LEFT JOIN aura_product_rack pr ON pr.id = wp.rack_id
          WHERE wp.product_id = ?
          ORDER BY COALESCE(w.parent_id, w.id) ASC, w.id ASC
        `, [id]);

        whStocks = (rawWhStocks || [])
          .filter(r => !shouldFilterWh || allowedWarehouseIds.includes(Number(r.warehouse_id)))
          .map(r => {
            const qty = parseFloat(r.quantity) || 0;
            const alertQ = r.qty_alert !== null && r.qty_alert !== undefined ? parseFloat(r.qty_alert) : (p.alert_quantity ? parseFloat(p.alert_quantity) : null);
            const avgCost = parseFloat(r.avg_cost) || parseFloat(p.cost) || 0;
            return {
              warehouse_id: Number(r.warehouse_id),
              warehouse_name: r.warehouse_name,
              warehouse_code: r.warehouse_code || '',
              parent_id: r.parent_id ? Number(r.parent_id) : null,
              parent_warehouse_name: r.parent_warehouse_name || null,
              parent_warehouse_code: r.parent_warehouse_code || null,
              store_name: r.warehouse_store_name || null,
              quantity: qty,
              weight: parseFloat(r.weight) || 0,
              rack: r.rack_name || r.rack || '',
              avg_cost: avgCost,
              qty_alert: alertQ,
              stock_value: Number((qty * avgCost).toFixed(2)),
              is_low_stock: alertQ !== null && alertQ > 0 && qty <= alertQ,
            };
          });
      } catch (_) {}

      // 4. Product Expiry Quantities by Warehouse (mirrors AURA_v1 getStockMovement_ExpiryQuantityByProduct + purchase_items fallback)
      let productExpiry = [];
      try {
        const [smExpiry] = await db.query(`
          SELECT sm.warehouse_id, w.name AS warehouse_name, w.code AS warehouse_code,
                 DATE_FORMAT(sm.expiry, '%Y-%m-%d') AS expiry_date,
                 SUM(COALESCE(sm.quantity, 0)) AS quantity
          FROM aura_stock_movement sm
          JOIN aura_warehouses w ON w.id = sm.warehouse_id
          WHERE sm.product_id = ? AND sm.expiry IS NOT NULL
          GROUP BY sm.warehouse_id, w.name, w.code, expiry_date
          HAVING ABS(SUM(COALESCE(sm.quantity, 0))) > 0.0001
          ORDER BY expiry_date ASC, sm.warehouse_id ASC
        `, [id]);

        let rawExpiry = smExpiry || [];
        if (rawExpiry.length === 0) {
          const [piExpiry] = await db.query(`
            SELECT pi.warehouse_id, w.name AS warehouse_name, w.code AS warehouse_code,
                   DATE_FORMAT(pi.expiry, '%Y-%m-%d') AS expiry_date,
                   SUM(COALESCE(pi.quantity_balance, pi.quantity, 0)) AS quantity
            FROM aura_purchase_items pi
            JOIN aura_warehouses w ON w.id = pi.warehouse_id
            WHERE pi.product_id = ? AND pi.expiry IS NOT NULL
            GROUP BY pi.warehouse_id, w.name, w.code, expiry_date
            HAVING SUM(COALESCE(pi.quantity_balance, pi.quantity, 0)) > 0
            ORDER BY expiry_date ASC, pi.warehouse_id ASC
          `, [id]);
          rawExpiry = piExpiry || [];
        }

        const nowMs = Date.now();
        const alertDays = Number(p.expiry_alert_days) || 30;
        productExpiry = rawExpiry
          .filter(r => r.expiry_date && r.expiry_date !== '0000-00-00')
          .filter(r => !shouldFilterWh || allowedWarehouseIds.includes(Number(r.warehouse_id)))
          .map(r => {
            const expMs = new Date(`${r.expiry_date}T00:00:00`).getTime();
            const daysLeft = Number.isFinite(expMs) ? Math.ceil((expMs - nowMs) / (1000 * 60 * 60 * 24)) : null;
            let status = 'valid';
            if (daysLeft !== null && daysLeft < 0) status = 'expired';
            else if (daysLeft !== null && daysLeft <= alertDays) status = 'expiring_soon';
            return {
              warehouse_id: Number(r.warehouse_id),
              warehouse_name: r.warehouse_name,
              warehouse_code: r.warehouse_code || '',
              expiry: r.expiry_date,
              quantity: parseFloat(r.quantity) || 0,
              days_until_expiry: daysLeft,
              status,
            };
          });
      } catch (_) {}

      // 5. Price Group Prices (Wholesale / Retail / VIP / Tiered pricing by Unit from aura_product_prices & aura_multi_buys_prices)
      let priceGroupPrices = [];
      try {
        const [ppRows] = await db.query(`
          SELECT pp.id, pp.price_group_id, pg.name AS price_group_name, pg.type AS price_group_type,
                 pp.unit_id, u.name AS unit_name, u.code AS unit_code,
                 pp.price, pp.qty_from, pp.qty_to
          FROM aura_product_prices pp
          LEFT JOIN aura_price_groups pg ON pg.id = pp.price_group_id
          LEFT JOIN aura_units u ON u.id = pp.unit_id
          WHERE pp.product_id = ?
          ORDER BY pp.unit_id ASC, pp.price_group_id ASC, pp.qty_from ASC
        `, [id]);
        priceGroupPrices = (ppRows || []).map(r => ({
          id: Number(r.id),
          price_group_id: Number(r.price_group_id),
          price_group_name: r.price_group_name || `Price Group #${r.price_group_id}`,
          unit_id: r.unit_id ? Number(r.unit_id) : (p.unit ? Number(p.unit) : null),
          unit_name: r.unit_name || p.unit_name || 'Unit',
          unit_code: r.unit_code || p.unit_code || '',
          price: parseFloat(r.price) || 0,
          qty_from: r.qty_from !== null && r.qty_from !== undefined ? parseFloat(r.qty_from) : null,
          qty_to: r.qty_to !== null && r.qty_to !== undefined ? parseFloat(r.qty_to) : null,
          source: 'price_group',
        }));
      } catch (_) {}

      try {
        const [mbRows] = await db.query(`
          SELECT mb.id, mb.price_group_id, pg.name AS price_group_name,
                 mb.qty_from, mb.qty_to, mb.price
          FROM aura_multi_buys_prices mb
          LEFT JOIN aura_price_groups pg ON pg.id = mb.price_group_id
          WHERE mb.product_id = ?
          ORDER BY mb.qty_from ASC
        `, [id]);
        for (const r of mbRows || []) {
          priceGroupPrices.push({
            id: `mb-${r.id}`,
            price_group_id: r.price_group_id ? Number(r.price_group_id) : null,
            price_group_name: r.price_group_name || 'Bulk / Wholesale Tier',
            unit_id: p.unit ? Number(p.unit) : null,
            unit_name: p.unit_name || 'Unit',
            unit_code: p.unit_code || '',
            price: parseFloat(r.price) || 0,
            qty_from: r.qty_from !== null && r.qty_from !== undefined ? parseFloat(r.qty_from) : null,
            qty_to: r.qty_to !== null && r.qty_to !== undefined ? parseFloat(r.qty_to) : null,
            source: 'multi_buy',
          });
        }
      } catch (_) {}

      // 6. Multi-Unit Configuration (aura_units + aura_cost_price_by_units + aura_product_units + nested price_groups)
      let unitPrices = [];
      try {
        const baseUnitId = p.unit ? Number(p.unit) : null;
        const [uRows] = await db.query(`
          SELECT 
            u.id,
            u.id AS unit_id,
            u.code,
            u.name,
            u.base_unit,
            u.operator,
            u.unit_value,
            u.operation_value,
            cp.cost AS cp_cost,
            cp.price AS cp_price,
            cp.product_code AS product_code,
            pu.unit_qty AS pu_unit_qty,
            pu.unit_price AS pu_unit_price
          FROM aura_units u
          LEFT JOIN aura_cost_price_by_units cp ON cp.unit_id = u.id AND cp.product_id = ?
          LEFT JOIN aura_product_units pu ON pu.unit_id = u.id AND pu.product_id = ?
          WHERE (? IS NOT NULL AND (u.id = ? OR u.base_unit = ?))
             OR cp.id IS NOT NULL
             OR pu.id IS NOT NULL
             OR u.id IN (SELECT DISTINCT unit_id FROM aura_product_prices WHERE product_id = ? AND unit_id IS NOT NULL)
          GROUP BY u.id, u.code, u.name, u.base_unit, u.operator, u.unit_value, u.operation_value,
                   cp.cost, cp.price, cp.product_code, pu.unit_qty, pu.unit_price
          ORDER BY (u.id = COALESCE(?, 0)) DESC, COALESCE(CAST(u.operation_value AS DECIMAL(15,4)), 1) ASC, u.id ASC
        `, [id, id, baseUnitId, baseUnitId, baseUnitId, id, baseUnitId]);

        const basePrice = parseFloat(p.price) || 0;
        const baseCost = parseFloat(p.cost) || 0;
        const totalQty = parseFloat(p.quantity) || 0;
        const baseUnitName = p.unit_name || p.unit_code || 'Unit';

        unitPrices = (uRows || []).map(u => {
          const uid = Number(u.id);
          const isBase = baseUnitId !== null && uid === baseUnitId;
          const op = u.operator || '*';
          const opVal = parseFloat(u.operation_value || u.unit_value || u.pu_unit_qty || 1) || 1;
          const factor = isBase ? 1 : (op === '/' ? (1 / opVal) : opVal);

          // Resolve cost & price priority: aura_cost_price_by_units -> aura_product_units -> calculated from base unit
          let unitCost = u.cp_cost !== null && u.cp_cost !== undefined && parseFloat(u.cp_cost) > 0
            ? parseFloat(u.cp_cost)
            : (isBase ? baseCost : Number((baseCost * factor).toFixed(4)));
          let unitPrice = u.cp_price !== null && u.cp_price !== undefined && parseFloat(u.cp_price) > 0
            ? parseFloat(u.cp_price)
            : (u.pu_unit_price !== null && u.pu_unit_price !== undefined && parseFloat(u.pu_unit_price) > 0
              ? parseFloat(u.pu_unit_price)
              : (isBase ? basePrice : Number((basePrice * factor).toFixed(4))));

          const isCalculatedPrice = !(
            (u.cp_price !== null && u.cp_price !== undefined && parseFloat(u.cp_price) > 0) ||
            (u.pu_unit_price !== null && u.pu_unit_price !== undefined && parseFloat(u.pu_unit_price) > 0) ||
            isBase
          );

          const groupTiers = priceGroupPrices.filter(pg => Number(pg.unit_id) === uid);
          const equivalentQty = factor > 0 ? Number((totalQty / factor).toFixed(2)) : totalQty;

          return {
            id: uid,
            unit_id: uid,
            code: u.code,
            name: u.name,
            base_unit: u.base_unit ? Number(u.base_unit) : null,
            operator: isBase ? '=' : op,
            operation_value: isBase ? 1 : opVal,
            operation_math: isBase ? `Base (1 ${u.name})` : `${op} ${opVal} ${baseUnitName}`,
            unit_qty: factor,
            cost: unitCost,
            price: unitPrice,
            is_calculated_price: isCalculatedPrice,
            product_code: u.product_code || (isBase ? p.code : ''),
            is_base_unit: isBase,
            is_default_sale_unit: p.sale_unit ? Number(p.sale_unit) === uid : isBase,
            is_default_purchase_unit: p.purchase_unit ? Number(p.purchase_unit) === uid : isBase,
            equivalent_stock: equivalentQty,
            price_groups: groupTiers,
          };
        });
      } catch (_) {}

      // 7. Combo Items & Add-On Items
      let comboItems = [];
      if (String(p.type || '').toLowerCase() === 'combo') {
        try {
          const [cRows] = await db.query(`
            SELECT ci.id, ci.item_code, ci.quantity, ci.unit_price,
                   pr.id AS item_product_id, pr.name AS item_name, pr.image AS item_image, pr.quantity AS item_stock
            FROM aura_combo_items ci
            LEFT JOIN aura_products pr ON pr.code = ci.item_code
            WHERE ci.product_id = ?
            ORDER BY ci.id ASC
          `, [id]);
          comboItems = (cRows || []).map(r => ({
            id: Number(r.id),
            product_id: r.item_product_id ? Number(r.item_product_id) : null,
            code: r.item_code,
            name: r.item_name || r.item_code,
            quantity: parseFloat(r.quantity) || 0,
            unit_price: parseFloat(r.unit_price) || 0,
            item_stock: parseFloat(r.item_stock) || 0,
          }));
        } catch (_) {}
      }

      let addonItems = [];
      try {
        const [aRows] = await db.query(`
          SELECT ai.id, ai.item_code, ai.price, ai.description,
                 pr.id AS item_product_id, pr.name AS item_name
          FROM aura_addon_items ai
          LEFT JOIN aura_products pr ON pr.code = ai.item_code
          WHERE ai.product_id = ?
          ORDER BY ai.id ASC
        `, [id]);
        addonItems = (aRows || []).map(r => ({
          id: Number(r.id),
          product_id: r.item_product_id ? Number(r.item_product_id) : null,
          code: r.item_code,
          name: r.item_name || r.item_code,
          price: parseFloat(r.price) || 0,
          description: r.description || '',
        }));
      } catch (_) {}

      // 8. Gallery Photos
      const [photos] = await db.query('SELECT id, photo FROM aura_product_photos WHERE product_id = ?', [id]).catch(() => [[]]);
      const normalizeImg = (val) => {
        if (!val) return '/assets/uploads/no_image.png';
        if (val.startsWith('http') || val.startsWith('/')) return val;
        return `/assets/uploads/${val}`;
      };
      const imageUrl = normalizeImg(p.image);
      const gallery = (photos || [])
        .map(ph => normalizeImg(ph.photo))
        .filter(Boolean);

      // 9. Custom Fields (cf1..cf6)
      const customFields = [];
      for (let i = 1; i <= 6; i++) {
        const val = p[`cf${i}`];
        if (val !== null && val !== undefined && String(val).trim() !== '') {
          customFields.push({ key: `cf${i}`, label: `Custom Field ${i}`, value: String(val).trim() });
        }
      }

      // 4b. Multi-Dimensional Stock Balances (Warehouse + Variant + Rack + Batch + Expiry + Serial)
      let stockBalances = [];
      try {
        const rawBalances = await StockLedger.getDimensionalBalances({
          productId: id,
          includeZero: false,
        });
        stockBalances = (rawBalances || [])
          .filter(r => !shouldFilterWh || allowedWarehouseIds.includes(Number(r.warehouse_id)));
      } catch (_) {}

      // 10. Recent Stock Movements (last 10 for quick audit inside detail modal)
      let recentMovements = [];
      try {
        const [mvRows] = await db.query(`
          SELECT sm.id, sm.date, sm.reference_no, sm.transaction, sm.warehouse_id,
                 w.name AS warehouse_name, sm.quantity, sm.unit_quantity, sm.unit_factor,
                 sm.unit_code, sm.real_unit_cost, sm.balance_after,
                 sm.rack_id, COALESCE(NULLIF(sm.rack_code, ''), pr.code) AS rack_code, pr.name AS rack_name,
                 sm.batch_no, sm.serial_no,
                 DATE_FORMAT(sm.expiry, '%Y-%m-%d') AS expiry
          FROM aura_stock_movement sm
          LEFT JOIN aura_warehouses w ON w.id = sm.warehouse_id
          LEFT JOIN aura_product_rack pr ON pr.id = sm.rack_id
          WHERE sm.product_id = ?
          ORDER BY sm.date DESC, sm.id DESC
          LIMIT 10
        `, [id]);
        recentMovements = (mvRows || [])
          .filter(r => !shouldFilterWh || !r.warehouse_id || allowedWarehouseIds.includes(Number(r.warehouse_id)))
          .map(r => ({
            ...r,
            quantity: parseFloat(r.quantity) || 0,
            unit_quantity: parseFloat(r.unit_quantity) || 0,
            unit_factor: parseFloat(r.unit_factor) || 1,
            real_unit_cost: parseFloat(r.real_unit_cost) || 0,
            balance_after: r.balance_after !== null && r.balance_after !== undefined ? parseFloat(r.balance_after) : null,
            expiry: r.expiry && r.expiry !== '0000-00-00' ? r.expiry : null,
          }));
      } catch (_) {}

      const storeName = p.biller_company || p.biller_name || '';

      return {
        ...p,
        unit_id: p.unit,
        price: parseFloat(p.price) || 0,
        cost: parseFloat(p.cost) || 0,
        other_cost: parseFloat(p.other_cost) || 0,
        other_price: parseFloat(p.other_price) || 0,
        promo_price: p.promo_price !== null && p.promo_price !== undefined ? parseFloat(p.promo_price) : null,
        sale_price: p.sale_price !== null && p.sale_price !== undefined ? parseFloat(p.sale_price) : null,
        quantity: parseFloat(p.quantity) || 0,
        alertQuantity: p.alert_quantity !== null && p.alert_quantity !== undefined ? parseFloat(p.alert_quantity) : 0,
        weight: parseFloat(p.weight) || 0,
        category: p.category_name || 'Uncategorized',
        subcategory: p.subcategory_name || null,
        store_name: storeName,
        unit: p.unit,
        unit_label: p.unit_name || 'Pcs',
        image: imageUrl,
        gallery,
        suppliers,
        variants: Array.from(variantMap.values()),
        variant_warehouse_stocks: variantWarehouseStocks,
        product_options: productOptions,
        warehouse_stocks: whStocks,
        stock_balances: stockBalances,
        product_expiry: productExpiry,
        unit_prices: unitPrices,
        price_group_prices: priceGroupPrices,
        combo_items: comboItems,
        addon_items: addonItems,
        custom_fields: customFields,
        recent_movements: recentMovements,
      };
    } catch (err) {
      logError('InventoryModel.getProductById', err, null);
      throw err;
    }
  }

  /**
   * Create product with multiple variants, warehouse stock, and audit trail in an atomic transaction
   */
  static async createProduct(productData) {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const {
        name,
        second_name = '',
        code,
        barcode,
        sku,
        type = 'standard',
        category_id = 1,
        subcategory_id = null,
        unit = 1,
        purchase_unit = 1,
        sale_unit = 1,
        currency = 'USD',
        price = 0,
        sale_price = null,
        cost = 0,
        biller_id = 3,
        shop_id = null,
        store_id = null,
        project_id = null,
        image = '',
        gallery = [],
        barcode_symbology = 'Code128',
        barcode_type = 'CODE128',
        brand = null,
        brand_id = null,
        tax_rate = null,
        tax_method = 'exclusive',
        alert_quantity = 10,
        weight = null,
        p_length = null,
        p_width = null,
        p_height = null,
        cf1 = '',
        cf2 = '',
        cf3 = '',
        cf4 = '',
        cf5 = '',
        cf6 = '',
        supplier1 = null,
        supplier1price = null,
        supplier1_part_no = '',
        supplier2 = null,
        supplier2price = null,
        supplier2_part_no = '',
        supplier3 = null,
        supplier3price = null,
        supplier3_part_no = '',
        promotion = 0,
        promo_price = null,
        start_date = null,
        end_date = null,
        details = '',
        product_details = '',
        featured = 0,
        status = 1,
        variants = [],
        warehouse_id = 1,
        initial_quantity = 0,
        warehouse_allocations = []
      } = productData;

      if (!name || name.trim() === '') {
        throw new Error('Product name is required.');
      }

      const safeCode = (code || barcode || '').trim() || `PRD-${Date.now().toString().slice(-6)}`;

      // Check code uniqueness across aura_products
      const [existingCode] = await conn.query('SELECT id FROM aura_products WHERE code = ? LIMIT 1', [safeCode]);
      if (existingCode && existingCode.length > 0) {
        throw new Error(`Product SKU/Code '${safeCode}' already exists. Please choose a unique SKU.`);
      }

      // Check variant SKUs and combinations uniqueness within payload
      if (Array.isArray(variants) && variants.length > 0) {
        const seenCombinations = new Set();
        const seenSkus = new Set([safeCode.toLowerCase()]);

        for (const v of variants) {
          const vName = (v.name || '').trim().toLowerCase();
          if (!vName) throw new Error('Every variant must have a valid name or attribute combination.');
          if (seenCombinations.has(vName)) {
            throw new Error(`Duplicate variant combination '${v.name}' detected for this product.`);
          }
          seenCombinations.add(vName);

          if (v.sku && v.sku.trim()) {
            const vSku = v.sku.trim().toLowerCase();
            if (seenSkus.has(vSku)) {
              throw new Error(`Duplicate SKU '${v.sku}' detected among variants.`);
            }
            seenSkus.add(vSku);

            // Check against existing database products & variants
            const [existingProdSku] = await conn.query('SELECT id FROM aura_products WHERE LOWER(code) = ? LIMIT 1', [vSku]);
            if (existingProdSku.length > 0) {
              throw new Error(`Variant SKU '${v.sku}' is already in use by another product.`);
            }
            const [existingVarSku] = await conn.query('SELECT id FROM aura_product_variants WHERE LOWER(sku) = ? LIMIT 1', [vSku]);
            if (existingVarSku.length > 0) {
              throw new Error(`Variant SKU '${v.sku}' is already in use by another variant.`);
            }
          }
        }
      }

      // Calculate total initial stock: if variants exist, sum variants; else sum warehouse_allocations or use initial_quantity
      let totalStock = parseFloat(initial_quantity) || 0;
      if (Array.isArray(variants) && variants.length > 0) {
        totalStock = variants.reduce((acc, v) => acc + (parseFloat(v.quantity) || 0), 0);
      } else if (totalStock <= 0 && Array.isArray(warehouse_allocations) && warehouse_allocations.length > 0) {
        totalStock = warehouse_allocations.reduce((acc, w) => acc + (parseFloat(w.quantity) || 0), 0);
      }

      // Resolve valid store (biller_id) in aura_companies where group_name = 'biller'
      let resolvedBillerId = parseInt(biller_id || shop_id || store_id) || 3;
      const [billerRows] = await conn.query(
        "SELECT id FROM aura_companies WHERE id = ? AND group_name = 'biller' LIMIT 1",
        [resolvedBillerId]
      );
      if (!billerRows || billerRows.length === 0) {
        const [firstBiller] = await conn.query(
          "SELECT id FROM aura_companies WHERE group_name = 'biller' AND (group_id IS NULL OR group_id = 0) ORDER BY id ASC LIMIT 1"
        );
        resolvedBillerId = firstBiller && firstBiller[0] ? firstBiller[0].id : 3;
      }

      const safePrice = Math.max(0, parseFloat(price) || 0);
      const safeCost = Math.max(0, parseFloat(cost) || 0);
      const safeSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + Date.now().toString().slice(-4);

      const safeBarcode = (barcode || safeCode).trim();
      const safeSku = (sku || safeCode).trim();
      const safeBrand = brand_id || brand || null;
      const safeStatus = (status === 0 || status === '0' || status === 'inactive' || status === false) ? 0 : 1;
      const safeFeatured = (featured === 1 || featured === '1' || featured === true) ? 1 : 0;
      const safeTrackQuantity = productData.track_quantity !== undefined && productData.track_quantity !== null
        ? (productData.track_quantity === 1 || productData.track_quantity === '1' || productData.track_quantity === true ? 1 : 0)
        : ((type === 'service' || type === 'digital') ? 0 : 1);

      // 1. Insert parent product
      const [result] = await conn.query(`
        INSERT INTO aura_products (
          code, barcode, sku, name, second_name, type, track_quantity, category_id, subcategory_id,
          unit, purchase_unit, sale_unit, currency, price, sale_price, cost,
          biller_id, project_id, image, slug, barcode_symbology, barcode_type,
          brand, brand_id, tax_rate, tax_method, alert_quantity, details, product_details,
          weight, p_length, p_width, p_height, cf1, cf2, cf3, cf4, cf5, cf6,
          supplier1, supplier1price, supplier1_part_no,
          supplier2, supplier2price, supplier2_part_no,
          supplier3, supplier3price, supplier3_part_no,
          promotion, promo_price, start_date, end_date,
          quantity, featured, status
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?
        )
      `, [
        safeCode,
        safeBarcode,
        safeSku,
        name.trim(),
        second_name ? second_name.trim() : null,
        type,
        safeTrackQuantity,
        parseInt(category_id) || 1,
        subcategory_id ? parseInt(subcategory_id) : null,
        unit,
        purchase_unit,
        sale_unit,
        currency,
        safePrice,
        sale_price ? parseFloat(sale_price) : (promo_price ? parseFloat(promo_price) : null),
        safeCost,
        resolvedBillerId,
        project_id ? parseInt(project_id) : null,
        image || '',
        safeSlug,
        barcode_symbology || 'Code128',
        barcode_type || 'CODE128',
        safeBrand,
        safeBrand,
        tax_rate || null,
        tax_method || 'exclusive',
        parseFloat(alert_quantity) || 10,
        details || '',
        product_details || details || '',
        weight ? parseFloat(weight) : null,
        p_length ? parseFloat(p_length) : null,
        p_width ? parseFloat(p_width) : null,
        p_height ? parseFloat(p_height) : null,
        cf1 || null,
        cf2 || null,
        cf3 || null,
        cf4 || null,
        cf5 || null,
        cf6 || null,
        supplier1 ? parseInt(supplier1) : null,
        supplier1price ? parseFloat(supplier1price) : null,
        supplier1_part_no || null,
        supplier2 ? parseInt(supplier2) : null,
        supplier2price ? parseFloat(supplier2price) : null,
        supplier2_part_no || null,
        supplier3 ? parseInt(supplier3) : null,
        supplier3price ? parseFloat(supplier3price) : null,
        supplier3_part_no || null,
        promotion ? 1 : 0,
        promo_price ? parseFloat(promo_price) : null,
        start_date || null,
        end_date || null,
        0, // Initial quantity starts at 0; StockLedger opening movements + triggers set exact balance
        safeFeatured,
        safeStatus
      ]);

      const newProductId = result.insertId;

      // 2. Seed warehouse metadata rows with quantity = 0 (StockLedger opening movements below populate quantities cleanly!)
      if (Array.isArray(warehouse_allocations) && warehouse_allocations.length > 0) {
        for (const alloc of warehouse_allocations) {
          const wId = alloc.warehouse_id || alloc.id;
          if (wId) {
            await conn.query(`
              INSERT INTO aura_warehouses_products (product_id, warehouse_id, quantity, avg_cost, qty_alert, rack, rack_id)
              VALUES (?, ?, 0, ?, ?, ?, ?)
              ON DUPLICATE KEY UPDATE avg_cost = VALUES(avg_cost), qty_alert = VALUES(qty_alert),
                rack = COALESCE(NULLIF(VALUES(rack), ''), rack), rack_id = COALESCE(VALUES(rack_id), rack_id)
            `, [newProductId, wId, safeCost, alert_quantity, alloc.rack || alloc.rack_code || '', alloc.rack_id || null]);
          }
        }
      } else {
        await conn.query(`
          INSERT INTO aura_warehouses_products (product_id, warehouse_id, quantity, avg_cost, qty_alert)
          VALUES (?, ?, 0, ?, ?)
          ON DUPLICATE KEY UPDATE avg_cost = VALUES(avg_cost), qty_alert = VALUES(qty_alert)
        `, [newProductId, warehouse_id || 1, safeCost, alert_quantity]);
      }

      // 3. Process variants if provided
      if (Array.isArray(variants) && variants.length > 0) {
        for (const v of variants) {
          const vName = v.name.trim();
          const vSku = (v.sku || `${safeCode}-${vName.replace(/[^a-zA-Z0-9]+/g, '-').toUpperCase()}`).trim();
          const vBarcode = (v.barcode || vSku).trim();
          const vPrice = v.price !== undefined ? Math.max(0, parseFloat(v.price)) : safePrice;
          const vCost = v.cost !== undefined ? Math.max(0, parseFloat(v.cost)) : safeCost;
          const vQty = Math.max(0, parseFloat(v.quantity) || 0);
          const vAttrs = v.attributes ? (typeof v.attributes === 'object' ? JSON.stringify(v.attributes) : v.attributes) : null;
          const vStatus = v.status === 0 || v.status === 'inactive' ? 0 : 1;
          const vWarehouseId = v.warehouse_id || warehouse_id || 1;

          const [varResult] = await conn.query(`
            INSERT INTO aura_product_variants (
              product_id, name, sku, barcode, image, attributes, cost, price, quantity, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
          `, [
            newProductId,
            vName,
            vSku,
            vBarcode,
            v.image || null,
            vAttrs,
            vCost,
            vPrice,
            vStatus
          ]);

          const variantId = varResult.insertId;

          // Seed variant warehouse row with quantity = 0 (ledger trigger updates it)
          await conn.query(`
            INSERT INTO aura_warehouses_products_variants (
              option_id, product_id, warehouse_id, quantity
            ) VALUES (?, ?, ?, 0)
            ON DUPLICATE KEY UPDATE option_id = option_id
          `, [variantId, newProductId, vWarehouseId]);

          // Link normalized attributes in aura_product_variant_values if attributes object is provided
          if (v.attributes && typeof v.attributes === 'object') {
            for (const [attrName, attrVal] of Object.entries(v.attributes)) {
              if (attrName && attrVal) {
                // Find or insert attribute
                const attrCode = attrName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
                let attrId;
                const [attrRows] = await conn.query('SELECT id FROM aura_attributes WHERE code = ? LIMIT 1', [attrCode]);
                if (attrRows.length > 0) {
                  attrId = attrRows[0].id;
                } else {
                  const [newAttr] = await conn.query('INSERT INTO aura_attributes (name, code) VALUES (?, ?)', [attrName, attrCode]);
                  attrId = newAttr.insertId;
                }

                // Find or insert attribute value
                let valId;
                const [valRows] = await conn.query('SELECT id FROM aura_attribute_values WHERE attribute_id = ? AND value = ? LIMIT 1', [attrId, String(attrVal)]);
                if (valRows.length > 0) {
                  valId = valRows[0].id;
                } else {
                  const [newVal] = await conn.query('INSERT INTO aura_attribute_values (attribute_id, value) VALUES (?, ?)', [attrId, String(attrVal)]);
                  valId = newVal.insertId;
                }

                await conn.query(`
                  INSERT INTO aura_product_variant_values (product_id, variant_id, attribute_id, attribute_value_id)
                  VALUES (?, ?, ?, ?)
                  ON DUPLICATE KEY UPDATE attribute_value_id = VALUES(attribute_value_id)
                `, [newProductId, variantId, attrId, valId]);
              }
            }
          }

          // Post initial opening stock strictly via StockLedgerService (triggers sync all summary tables!)
          if (vQty > 0) {
            await StockLedger.postStockIn(conn, {
              reference_no: `INIT-${newProductId}-${variantId}`,
              transaction: StockLedger.TX.OPENING,
              transaction_id: newProductId,
              warehouse_id: vWarehouseId,
              biller_id: resolvedBillerId,
              product_id: newProductId,
              product_type: type || 'standard',
              product_code: vSku,
              product_name: `${name} (${vName})`,
              option_id: variantId,
              rack_id: v.rack_id || null,
              rack_code: v.rack_code || v.rack || null,
              batch_no: v.batch_no || null,
              expiry: v.expiry || null,
              unit_id: unit || null,
              quantity: vQty,
              base_quantity: vQty,
              unit_cost: vCost,
              user_id: productData.user_id || 1,
            });
          }
        }
      } else if (Array.isArray(warehouse_allocations) && warehouse_allocations.length > 0) {
        // Post per-warehouse opening balances via StockLedgerService
        for (const alloc of warehouse_allocations) {
          const wId = alloc.warehouse_id || alloc.id;
          const wQty = parseFloat(alloc.quantity) || 0;
          if (wId && wQty > 0) {
            await StockLedger.postStockIn(conn, {
              reference_no: `INIT-${newProductId}-W${wId}`,
              transaction: StockLedger.TX.OPENING,
              transaction_id: newProductId,
              warehouse_id: wId,
              biller_id: resolvedBillerId,
              product_id: newProductId,
              product_type: type || 'standard',
              product_code: safeCode,
              product_name: name,
              rack_id: alloc.rack_id || null,
              rack_code: alloc.rack_code || alloc.rack || null,
              batch_no: alloc.batch_no || null,
              expiry: alloc.expiry || null,
              unit_id: unit || null,
              quantity: wQty,
              base_quantity: wQty,
              unit_cost: safeCost,
              user_id: productData.user_id || 1,
            });
          }
        }
      } else if (totalStock > 0) {
        // Post single-warehouse opening balance via StockLedgerService
        await StockLedger.postStockIn(conn, {
          reference_no: `INIT-${newProductId}`,
          transaction: StockLedger.TX.OPENING,
          transaction_id: newProductId,
          warehouse_id: warehouse_id || 1,
          biller_id: resolvedBillerId,
          product_id: newProductId,
          product_type: type || 'standard',
          product_code: safeCode,
          product_name: name,
          rack_id: productData.rack_id || null,
          rack_code: productData.rack_code || productData.rack || null,
          batch_no: productData.batch_no || null,
          expiry: productData.expiry || null,
          unit_id: unit || null,
          quantity: totalStock,
          base_quantity: totalStock,
          unit_cost: safeCost,
          user_id: productData.user_id || 1,
        });
      }

      // 4. Save Gallery photos
      if (Array.isArray(gallery) && gallery.length > 0) {
        for (const photoUrl of gallery) {
          if (photoUrl && String(photoUrl).trim()) {
            await conn.query('INSERT INTO aura_product_photos (product_id, photo) VALUES (?, ?)', [newProductId, String(photoUrl).trim()]);
          }
        }
      }

      // 5. Save Multi-Unit Cost/Price/Barcode records (aura_cost_price_by_units & aura_product_units)
      const incomingUnitPrices = productData.unit_prices || productData.unitPrices || [];
      if (Array.isArray(incomingUnitPrices) && incomingUnitPrices.length > 0) {
        await UnitsModel.saveProductUnits(newProductId, {
          unit,
          sale_unit: sale_unit || unit,
          purchase_unit: purchase_unit || unit,
          unitPrices: incomingUnitPrices
        }, conn);
      } else if (unit) {
        await UnitsModel.saveProductUnits(newProductId, {
          unit,
          sale_unit: sale_unit || unit,
          purchase_unit: purchase_unit || unit,
          unitPrices: [{
            unit_id: unit,
            cost: safeCost,
            price: safePrice,
            product_code: safeCode,
            unit_qty: 1
          }]
        }, conn);
      }

      await conn.commit();
      return this.getProductById(newProductId);
    } catch (err) {
      await conn.rollback();
      logError('InventoryModel.createProduct', err, null);
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Update product and its variants with transaction safety
   */
  static async updateProduct(id, productData) {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const {
        name,
        code,
        price,
        cost,
        quantity,
        alert_quantity,
        category_id,
        biller_id,
        project_id,
        unit,
        purchase_unit,
        sale_unit,
        currency,
        image,
        barcode_symbology,
        brand,
        tax_rate,
        tax_method,
        details,
        product_details,
        status,
        featured,
        variants = null,
        warehouse_id = 1
      } = productData;

      // Check product existence
      const [existing] = await conn.query('SELECT * FROM aura_products WHERE id = ? LIMIT 1', [id]);
      if (!existing || existing.length === 0) {
        throw new Error(`Product #${id} not found.`);
      }

      // If code changed, check uniqueness
      if (code && code.trim() !== '' && code.trim() !== existing[0].code) {
        const [codeCheck] = await conn.query('SELECT id FROM aura_products WHERE code = ? AND id != ? LIMIT 1', [code.trim(), id]);
        if (codeCheck.length > 0) {
          throw new Error(`SKU/Code '${code}' is already used by another product.`);
        }
      }

      const fields = [];
      const values = [];

      if (name !== undefined) {
        fields.push('name = ?');
        values.push(name.trim());
        fields.push('slug = ?');
        values.push(name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''));
      }
      if (code !== undefined) {
        fields.push('code = ?');
        values.push(code.trim());
      }
      if (price !== undefined) {
        fields.push('price = ?');
        values.push(Math.max(0, parseFloat(price) || 0));
      }
      if (cost !== undefined) {
        fields.push('cost = ?');
        values.push(Math.max(0, parseFloat(cost) || 0));
      }
      if (alert_quantity !== undefined) {
        fields.push('alert_quantity = ?');
        values.push(Math.max(0, parseFloat(alert_quantity) || 10));
      }
      if (category_id !== undefined) {
        fields.push('category_id = ?');
        values.push(parseInt(category_id) || 1);
      }
      if (biller_id !== undefined) {
        fields.push('biller_id = ?');
        values.push(parseInt(biller_id) || 1);
      }
      if (project_id !== undefined) {
        fields.push('project_id = ?');
        values.push(project_id ? parseInt(project_id) : null);
      }
      if (unit !== undefined) {
        fields.push('unit = ?');
        values.push(unit);
      }
      if (purchase_unit !== undefined) {
        fields.push('purchase_unit = ?');
        values.push(purchase_unit);
      }
      if (sale_unit !== undefined) {
        fields.push('sale_unit = ?');
        values.push(sale_unit);
      }
      if (currency !== undefined) {
        fields.push('currency = ?');
        values.push(currency);
      }
      if (image !== undefined && image !== '') {
        fields.push('image = ?');
        values.push(image);
      }
      if (barcode_symbology !== undefined) {
        fields.push('barcode_symbology = ?');
        values.push(barcode_symbology);
      }
      if (productData.second_name !== undefined) {
        fields.push('second_name = ?');
        values.push(productData.second_name || null);
      }
      if (productData.track_quantity !== undefined && productData.track_quantity !== null) {
        fields.push('track_quantity = ?');
        values.push(
          productData.track_quantity === 1 || productData.track_quantity === '1' || productData.track_quantity === true ? 1 : 0
        );
      }
      if (productData.barcode !== undefined) {
        fields.push('barcode = ?');
        values.push(productData.barcode || null);
      }
      if (productData.sku !== undefined) {
        fields.push('sku = ?');
        values.push(productData.sku || null);
      }
      if (productData.barcode_type !== undefined) {
        fields.push('barcode_type = ?');
        values.push(productData.barcode_type);
      }
      if (productData.brand_id !== undefined || brand !== undefined) {
        const bVal = productData.brand_id || brand || null;
        fields.push('brand = ?', 'brand_id = ?');
        values.push(bVal, bVal);
      }
      if (productData.subcategory_id !== undefined) {
        fields.push('subcategory_id = ?');
        values.push(productData.subcategory_id ? parseInt(productData.subcategory_id) : null);
      }
      if (productData.weight !== undefined) {
        fields.push('weight = ?');
        values.push(productData.weight ? parseFloat(productData.weight) : null);
      }
      if (productData.p_length !== undefined) {
        fields.push('p_length = ?');
        values.push(productData.p_length ? parseFloat(productData.p_length) : null);
      }
      if (productData.p_width !== undefined) {
        fields.push('p_width = ?');
        values.push(productData.p_width ? parseFloat(productData.p_width) : null);
      }
      if (productData.p_height !== undefined) {
        fields.push('p_height = ?');
        values.push(productData.p_height ? parseFloat(productData.p_height) : null);
      }
      if (productData.cf1 !== undefined) { fields.push('cf1 = ?'); values.push(productData.cf1 || null); }
      if (productData.cf2 !== undefined) { fields.push('cf2 = ?'); values.push(productData.cf2 || null); }
      if (productData.cf3 !== undefined) { fields.push('cf3 = ?'); values.push(productData.cf3 || null); }
      if (productData.cf4 !== undefined) { fields.push('cf4 = ?'); values.push(productData.cf4 || null); }
      if (productData.cf5 !== undefined) { fields.push('cf5 = ?'); values.push(productData.cf5 || null); }
      if (productData.cf6 !== undefined) { fields.push('cf6 = ?'); values.push(productData.cf6 || null); }
      if (productData.supplier1 !== undefined) { fields.push('supplier1 = ?'); values.push(productData.supplier1 ? parseInt(productData.supplier1) : null); }
      if (productData.supplier1price !== undefined) { fields.push('supplier1price = ?'); values.push(productData.supplier1price ? parseFloat(productData.supplier1price) : null); }
      if (productData.supplier1_part_no !== undefined) { fields.push('supplier1_part_no = ?'); values.push(productData.supplier1_part_no || null); }
      if (productData.supplier2 !== undefined) { fields.push('supplier2 = ?'); values.push(productData.supplier2 ? parseInt(productData.supplier2) : null); }
      if (productData.supplier2price !== undefined) { fields.push('supplier2price = ?'); values.push(productData.supplier2price ? parseFloat(productData.supplier2price) : null); }
      if (productData.supplier2_part_no !== undefined) { fields.push('supplier2_part_no = ?'); values.push(productData.supplier2_part_no || null); }
      if (productData.supplier3 !== undefined) { fields.push('supplier3 = ?'); values.push(productData.supplier3 ? parseInt(productData.supplier3) : null); }
      if (productData.supplier3price !== undefined) { fields.push('supplier3price = ?'); values.push(productData.supplier3price ? parseFloat(productData.supplier3price) : null); }
      if (productData.supplier3_part_no !== undefined) { fields.push('supplier3_part_no = ?'); values.push(productData.supplier3_part_no || null); }
      if (productData.promotion !== undefined) { fields.push('promotion = ?'); values.push(productData.promotion ? 1 : 0); }
      if (productData.promo_price !== undefined) { fields.push('promo_price = ?'); values.push(productData.promo_price ? parseFloat(productData.promo_price) : null); }
      if (productData.sale_price !== undefined) { fields.push('sale_price = ?'); values.push(productData.sale_price ? parseFloat(productData.sale_price) : null); }
      if (productData.start_date !== undefined) { fields.push('start_date = ?'); values.push(productData.start_date || null); }
      if (productData.end_date !== undefined) { fields.push('end_date = ?'); values.push(productData.end_date || null); }
      if (tax_rate !== undefined) {
        fields.push('tax_rate = ?');
        values.push(tax_rate);
      }
      if (tax_method !== undefined) {
        fields.push('tax_method = ?');
        values.push(tax_method);
      }
      if (details !== undefined) {
        fields.push('details = ?');
        values.push(details);
      }
      if (product_details !== undefined) {
        fields.push('product_details = ?');
        values.push(product_details);
      }
      if (status !== undefined) {
        fields.push('status = ?');
        values.push(status === 'active' || status === 1 || status === true ? 1 : 0);
      }
      if (featured !== undefined) {
        fields.push('featured = ?');
        values.push(featured ? 1 : 0);
      }

      // Update parent fields if changed
      if (fields.length > 0) {
        values.push(id);
        await conn.query(`UPDATE aura_products SET ${fields.join(', ')} WHERE id = ?`, values);
      }

      // If variants are supplied, sync variants
      if (Array.isArray(variants)) {
        const seenCombinations = new Set();
        const incomingVariantIds = [];

        for (const v of variants) {
          const vName = (v.name || '').trim();
          if (!vName) continue;

          const vKey = vName.toLowerCase();
          if (seenCombinations.has(vKey)) {
            throw new Error(`Duplicate variant combination '${v.name}' detected.`);
          }
          seenCombinations.add(vKey);

          const vPrice = v.price !== undefined ? Math.max(0, parseFloat(v.price)) : parseFloat(price) || existing[0].price;
          const vCost = v.cost !== undefined ? Math.max(0, parseFloat(v.cost)) : parseFloat(cost) || existing[0].cost;
          const hasVQty = v.quantity !== undefined && v.quantity !== '' && v.quantity !== null;
          const vQty = hasVQty ? (parseFloat(v.quantity) || 0) : null;
          const vSku = (v.sku || `${existing[0].code}-${vName.replace(/[^a-zA-Z0-9]+/g, '-').toUpperCase()}`).trim();
          const vBarcode = (v.barcode || vSku).trim();
          const vAttrs = v.attributes ? (typeof v.attributes === 'object' ? JSON.stringify(v.attributes) : v.attributes) : null;
          const vStatus = v.status === 0 || v.status === 'inactive' ? 0 : 1;
          const vWhId = v.warehouse_id || warehouse_id || 1;
          let targetVarId = v.id;

          if (v.id) {
            // Update existing variant metadata only (quantity is strictly managed by StockLedger triggers!)
            incomingVariantIds.push(v.id);
            await conn.query(`
              UPDATE aura_product_variants
              SET name = ?, sku = ?, barcode = ?, image = COALESCE(?, image),
                  attributes = COALESCE(?, attributes), cost = ?, price = ?, status = ?
              WHERE id = ? AND product_id = ?
            `, [vName, vSku, vBarcode, v.image || null, vAttrs, vCost, vPrice, vStatus, v.id, id]);
          } else {
            // Insert new variant with quantity = 0 (StockLedger below posts opening/sync movement)
            const [newV] = await conn.query(`
              INSERT INTO aura_product_variants (
                product_id, name, sku, barcode, image, attributes, cost, price, quantity, status
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
            `, [id, vName, vSku, vBarcode, v.image || null, vAttrs, vCost, vPrice, vStatus]);

            targetVarId = newV.insertId;
            incomingVariantIds.push(targetVarId);

            await conn.query(`
              INSERT INTO aura_warehouses_products_variants (option_id, product_id, warehouse_id, quantity)
              VALUES (?, ?, ?, 0)
              ON DUPLICATE KEY UPDATE option_id = option_id
            `, [targetVarId, id, vWhId]);
          }

          if (hasVQty && Number.isFinite(vQty)) {
            await StockLedger.setTargetStockViaLedger(conn, {
              productId: id,
              warehouseId: vWhId,
              optionId: targetVarId,
              rackId: v.rack_id || null,
              rackCode: v.rack_code || v.rack || null,
              batchNo: v.batch_no || null,
              expiry: v.expiry || null,
              targetQuantity: vQty,
              unitCost: vCost,
              referenceNo: `VAR-SYNC-${id}-${targetVarId}`,
              transaction: StockLedger.TX.ADJUSTMENT,
              transactionId: id,
              userId: productData.user_id || 1,
            });
          }
        }

        // Handle variants that were omitted (safe deletion or deactivation)
        const [existingVariants] = await conn.query('SELECT id FROM aura_product_variants WHERE product_id = ?', [id]);
        for (const ev of existingVariants) {
          if (!incomingVariantIds.includes(ev.id)) {
            // Check if variant is referenced in transactions
            const [txs] = await conn.query(`
              SELECT 1 FROM aura_stock_movement WHERE option_id = ? LIMIT 1
              UNION
              SELECT 1 FROM aura_transfer_items WHERE option_id = ? LIMIT 1
              UNION
              SELECT 1 FROM aura_adjustment_items WHERE option_id = ? LIMIT 1
            `, [ev.id, ev.id, ev.id]);

            if (txs.length > 0) {
              // Archive variant instead of deleting
              await conn.query('UPDATE aura_product_variants SET status = 0 WHERE id = ?', [ev.id]);
            } else {
              await conn.query('DELETE FROM aura_product_variant_values WHERE variant_id = ?', [ev.id]);
              await conn.query('DELETE FROM aura_warehouses_products_variants WHERE option_id = ?', [ev.id]);
              await conn.query('DELETE FROM aura_product_variants WHERE id = ?', [ev.id]);
            }
          }
        }
      } else if (quantity !== undefined && quantity !== '' && quantity !== null) {
        // Route non-variant stock edits through StockLedgerService (supports negative target & zero drift!)
        const qVal = parseFloat(quantity);
        if (Number.isFinite(qVal)) {
          await StockLedger.setTargetStockViaLedger(conn, {
            productId: id,
            warehouseId: warehouse_id || 1,
            targetQuantity: qVal,
            unitCost: parseFloat(cost) || parseFloat(existing[0].cost) || 0,
            referenceNo: `PROD-SYNC-${id}`,
            transaction: StockLedger.TX.ADJUSTMENT,
            transactionId: id,
            userId: productData.user_id || 1,
          });
        }
      }

      // Save Multi-Unit Cost/Price/Barcode records if supplied
      const incomingUnitPrices = productData.unit_prices || productData.unitPrices || [];
      if (Array.isArray(incomingUnitPrices) && incomingUnitPrices.length > 0) {
        await UnitsModel.saveProductUnits(id, {
          unit: unit || existing[0].unit,
          sale_unit: sale_unit || unit || existing[0].sale_unit,
          purchase_unit: purchase_unit || unit || existing[0].purchase_unit,
          unitPrices: incomingUnitPrices
        }, conn);
      }

      await conn.commit();
      return this.getProductById(id);
    } catch (err) {
      await conn.rollback();
      logError('InventoryModel.updateProduct', err, null);
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Safe Delete / Archive Product
   * Checks if referenced in sales, purchases, adjustments, transfers, or stock movements
   */
  static async deleteProduct(id) {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [pRows] = await conn.query('SELECT id, name, code FROM aura_products WHERE id = ? LIMIT 1', [id]);
      if (!pRows || pRows.length === 0) {
        throw new Error('Product not found.');
      }
      const prod = pRows[0];

      // Check transaction references
      const [sales] = await conn.query('SELECT id FROM aura_sale_items WHERE product_id = ? LIMIT 1', [id]).catch(() => [[]]);
      const [purchases] = await conn.query('SELECT id FROM aura_purchase_items WHERE product_id = ? LIMIT 1', [id]).catch(() => [[]]);
      const [adjustments] = await conn.query('SELECT id FROM aura_adjustment_items WHERE product_id = ? LIMIT 1', [id]).catch(() => [[]]);
      const [transfers] = await conn.query('SELECT id FROM aura_transfer_items WHERE product_id = ? LIMIT 1', [id]).catch(() => [[]]);
      const [movements] = await conn.query('SELECT id FROM aura_stock_movement WHERE product_id = ? LIMIT 1', [id]).catch(() => [[]]);

      const hasTransactions = (sales.length > 0) || (purchases.length > 0) || (adjustments.length > 0) || (transfers.length > 0) || (movements.length > 0);

      if (hasTransactions) {
        // Safe archival (mark inactive)
        await conn.query('UPDATE aura_products SET status = 0 WHERE id = ?', [id]);
        await conn.query('UPDATE aura_product_variants SET status = 0 WHERE product_id = ?', [id]);
        await conn.commit();
        return {
          deleted: false,
          archived: true,
          message: `Product '${prod.name}' (#${id}) is linked to historical transactions and has been safely archived (marked inactive) instead of deleted.`
        };
      }

      // Hard delete if completely unreferenced
      await conn.query('DELETE FROM aura_product_variant_values WHERE product_id = ?', [id]);
      await conn.query('DELETE FROM aura_warehouses_products_variants WHERE product_id = ?', [id]);
      await conn.query('DELETE FROM aura_product_variants WHERE product_id = ?', [id]);
      await conn.query('DELETE FROM aura_warehouses_products WHERE product_id = ?', [id]);
      await conn.query('DELETE FROM aura_product_photos WHERE product_id = ?', [id]);
      await conn.query('DELETE FROM aura_products WHERE id = ?', [id]);

      await conn.commit();
      return {
        deleted: true,
        archived: false,
        message: `Product '${prod.name}' (#${id}) and its variants were deleted successfully.`
      };
    } catch (err) {
      await conn.rollback();
      logError('InventoryModel.deleteProduct', err, null);
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Receive stock into a warehouse (creates a linked Stock Received GRN voucher + Stock Movement entry)
   */
  static async receiveStock({
    product_id,
    option_id = null,
    warehouse_id = 1,
    quantity,
    unit_cost = 0,
    unit_id = null,
    unit_code = null,
    rack_id = null,
    rack_code = null,
    batch_no = null,
    mfg_date = null,
    expiry = null,
    serial_no = null,
    reference_no = null,
    note = '',
    user_id = null,
    supplier_id = null,
    purchase_id = null,
  }) {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const qty = parseFloat(quantity);
      if (!qty || qty <= 0) throw new Error('Quantity must be greater than 0.');

      const [pRows] = await conn.query(
        `SELECT p.id, p.name, p.code, p.cost, p.type, p.unit, u.code AS unit_code
         FROM aura_products p
         LEFT JOIN aura_units u ON u.id = p.unit
         WHERE p.id = ? LIMIT 1`,
        [product_id]
      );
      if (!pRows.length) throw new Error('Product not found.');
      const prod = pRows[0];
      const cost = parseFloat(unit_cost) || parseFloat(prod.cost) || 0;
      const refNo = reference_no || `RCV-${Date.now().toString().slice(-6)}`;

      let variantName = '';
      let variantSku = prod.code;

      if (option_id) {
        const [vRows] = await conn.query(
          'SELECT id, name, sku FROM aura_product_variants WHERE id = ? AND product_id = ? LIMIT 1',
          [option_id, product_id]
        );
        if (!vRows.length) throw new Error('Variant not found.');
        variantName = vRows[0].name;
        variantSku = vRows[0].sku || `${prod.code}-${variantName}`;
      }

      const grn = await createGrnTransaction(
        conn,
        {
          date: new Date().toISOString().slice(0, 19).replace('T', ' '),
          warehouse_id,
          supplier_id,
          purchase_id,
          re_reference_no: refNo,
          note: note || 'Direct warehouse stock receipt',
          status: 'completed',
          items: [
            {
              product_id,
              product_code: variantSku,
              product_name: variantName ? `${prod.name} (${variantName})` : prod.name,
              product_type: prod.type || 'standard',
              product_unit_id: unit_id || prod.unit || null,
              product_unit_code: unit_code || prod.unit_code || 'Unit',
              option_id: option_id || null,
              rack_id: rack_id || null,
              rack_code: rack_code || null,
              batch_no: batch_no || null,
              mfg_date: mfg_date || null,
              expiry: expiry || null,
              serial_no: serial_no || null,
              unit_cost: cost,
              quantity: qty,
            },
          ],
        },
        { id: user_id || 1 }
      );

      await conn.commit();
      return {
        success: true,
        stock_received_id: grn.stockReceivedId,
        reference_no: grn.referenceNo,
        received_quantity: qty,
      };
    } catch (err) {
      await conn.rollback();
      logError('InventoryModel.receiveStock', err, null);
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Issue / use stock out of warehouse (via StockLedgerService; respects overselling config & dimensional allocation)
   */
  static async issueStock({
    product_id,
    option_id = null,
    warehouse_id = 1,
    quantity,
    unit_id = null,
    unit_code = null,
    rack_id = null,
    rack_code = null,
    batch_no = null,
    expiry = null,
    serial_no = null,
    reason = 'store_consumption',
    reference_no = null,
    user_id = null
  }) {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const qty = parseFloat(quantity);
      if (!qty || qty <= 0) throw new Error('Quantity must be greater than 0.');

      const [pRows] = await conn.query('SELECT id, name, code, type, cost FROM aura_products WHERE id = ? LIMIT 1', [product_id]);
      if (!pRows.length) throw new Error('Product not found.');
      const prod = pRows[0];
      const refNo = reference_no || `ISS-${Date.now().toString().slice(-6)}`;

      let variantName = '';
      let variantSku = prod.code;

      if (option_id) {
        const [vRows] = await conn.query('SELECT id, name, sku FROM aura_product_variants WHERE id = ? AND product_id = ? LIMIT 1', [option_id, product_id]);
        if (!vRows.length) throw new Error('Variant not found.');
        variantName = vRows[0].name;
        variantSku = vRows[0].sku || `${prod.code}-${variantName}`;
      }

      const ledgerRes = await StockLedger.postStockOut(conn, {
        reference_no: refNo,
        transaction: StockLedger.TX.USING_STOCK,
        transaction_id: 0,
        warehouse_id,
        product_id,
        product_type: prod.type || 'standard',
        product_code: variantSku,
        product_name: variantName ? `${prod.name} (${variantName})` : prod.name,
        option_id: option_id || null,
        rack_id: rack_id || null,
        rack_code: rack_code || null,
        batch_no: batch_no || null,
        expiry: expiry || null,
        serial_no: serial_no || null,
        unit_id: unit_id || null,
        unit_code: unit_code || null,
        quantity: qty,
        unit_cost: parseFloat(prod.cost) || 0,
        user_id: user_id || 1,
      });

      await conn.commit();
      return {
        success: true,
        reference_no: refNo,
        issued_quantity: ledgerRes.baseQuantity || qty,
        balance_after: ledgerRes.balanceAfter,
      };
    } catch (err) {
      await conn.rollback();
      logError('InventoryModel.issueStock', err, null);
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Adjust inventory with audit history and reason (strictly via StockLedgerService; supports negative stock & batch/rack/expiry)
   */
  static async adjustStock({
    product_id,
    option_id = null,
    warehouse_id = 1,
    type = 'addition', // 'addition' | 'subtraction'
    quantity,
    unit_id = null,
    unit_code = null,
    rack_id = null,
    rack_code = null,
    batch_no = null,
    expiry = null,
    serial_no = null,
    reason = 'Inventory audit count',
    reference_no = null,
    user_id = null
  }) {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const qty = parseFloat(quantity);
      if (!qty || qty <= 0) throw new Error('Adjustment quantity must be greater than 0.');

      const isSub = (type === 'subtraction');
      const delta = isSub ? -qty : qty;
      const refNo = reference_no || `ADJ-${Date.now().toString().slice(-6)}`;

      const [pRows] = await conn.query('SELECT id, name, code, type, cost FROM aura_products WHERE id = ? LIMIT 1', [product_id]);
      if (!pRows.length) throw new Error('Product not found.');
      const prod = pRows[0];

      let variantName = '';
      let variantSku = prod.code;

      if (option_id) {
        const [vRows] = await conn.query('SELECT id, name, sku FROM aura_product_variants WHERE id = ? AND product_id = ? LIMIT 1', [option_id, product_id]);
        if (!vRows.length) throw new Error('Variant not found.');
        variantName = vRows[0].name;
        variantSku = vRows[0].sku || `${prod.code}-${variantName}`;
      }

      // Insert adjustment header & item
      const [adjRes] = await conn.query(`
        INSERT INTO aura_adjustments (date, reference_no, warehouse_id, note, created_by)
        VALUES (NOW(), ?, ?, ?, ?)
      `, [refNo, warehouse_id, reason, user_id || 1]);
      const adjustmentId = adjRes.insertId;

      await conn.query(`
        INSERT INTO aura_adjustment_items (
          adjustment_id, product_id, option_id, quantity, warehouse_id, type,
          batch_no, rack_id, expiry, serial_no
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        adjustmentId,
        product_id,
        option_id || 0,
        qty,
        warehouse_id,
        type,
        batch_no || null,
        rack_id || null,
        expiry || null,
        serial_no || null,
      ]);

      // Record stock movement strictly via StockLedgerService (triggers sync all 6 summary tables!)
      const ledgerRes = await StockLedger.postStockDelta(conn, {
        reference_no: refNo,
        transaction: StockLedger.TX.ADJUSTMENT,
        transaction_id: adjustmentId,
        warehouse_id,
        product_id,
        product_type: prod.type || 'standard',
        product_code: variantSku,
        product_name: variantName ? `${prod.name} (${variantName})` : prod.name,
        option_id: option_id || null,
        rack_id: rack_id || null,
        rack_code: rack_code || null,
        batch_no: batch_no || null,
        expiry: expiry || null,
        serial_no: serial_no || null,
        unit_id: unit_id || null,
        unit_code: unit_code || null,
        signed_quantity: delta,
        unit_cost: parseFloat(prod.cost) || 0,
        user_id: user_id || 1,
      });

      await conn.commit();
      return {
        success: true,
        reference_no: refNo,
        adjustment_id: adjustmentId,
        delta,
        balance_after: ledgerRes.balanceAfter,
      };
    } catch (err) {
      await conn.rollback();
      logError('InventoryModel.adjustStock', err, null);
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Transfer stock between warehouses (strictly via StockLedgerService dual movements)
   */
  static async transferStock({
    from_warehouse_id,
    to_warehouse_id,
    items = [], // [{ product_id, option_id, quantity, batch_no, rack_id, to_rack_id, expiry, serial_no }]
    note = '',
    user_id = null
  }) {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      if (from_warehouse_id === to_warehouse_id) {
        throw new Error('Source warehouse and destination warehouse must be different.');
      }
      if (!Array.isArray(items) || items.length === 0) {
        throw new Error('At least one item must be included in the transfer.');
      }

      const [fromWh] = await conn.query('SELECT name, code FROM aura_warehouses WHERE id = ? LIMIT 1', [from_warehouse_id]);
      const [toWh] = await conn.query('SELECT name, code FROM aura_warehouses WHERE id = ? LIMIT 1', [to_warehouse_id]);
      if (!fromWh.length || !toWh.length) throw new Error('Invalid warehouse selected.');

      const transferNo = `TR-${Date.now().toString().slice(-6)}`;

      // Insert master transfer
      const [trRes] = await conn.query(`
        INSERT INTO aura_transfers (
          transfer_no, date, from_warehouse_id, from_warehouse_code, from_warehouse_name,
          to_warehouse_id, to_warehouse_code, to_warehouse_name, note, created_by, status
        ) VALUES (
          ?, NOW(), ?, ?, ?,
          ?, ?, ?, ?, ?, 'completed'
        )
      `, [
        transferNo,
        from_warehouse_id,
        fromWh[0].code,
        fromWh[0].name,
        to_warehouse_id,
        toWh[0].code,
        toWh[0].name,
        note,
        user_id || 1
      ]);
      const transferId = trRes.insertId;

      for (const item of items) {
        const pId = item.product_id;
        const oId = item.option_id || null;
        const qty = parseFloat(item.quantity);
        if (!qty || qty <= 0) continue;

        const [pRows] = await conn.query('SELECT id, name, code, type, cost FROM aura_products WHERE id = ? LIMIT 1', [pId]);
        if (!pRows.length) throw new Error(`Product #${pId} not found.`);
        const prod = pRows[0];

        let variantName = '';
        let variantSku = prod.code;

        if (oId) {
          const [vRows] = await conn.query('SELECT id, name, sku FROM aura_product_variants WHERE id = ? AND product_id = ? LIMIT 1', [oId, pId]);
          if (!vRows.length) throw new Error(`Variant #${oId} not found.`);
          variantName = vRows[0].name;
          variantSku = vRows[0].sku || `${prod.code}-${variantName}`;
        }

        // Insert transfer item with dimensional fields
        await conn.query(`
          INSERT INTO aura_transfer_items (
            transfer_id, product_id, product_code, product_name, option_id,
            batch_no, rack_id, to_rack_id, expiry, quantity, unit_cost, date
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
        `, [
          transferId,
          pId,
          variantSku,
          variantName ? `${prod.name} (${variantName})` : prod.name,
          oId || 0,
          item.batch_no || null,
          item.rack_id || null,
          item.to_rack_id || null,
          item.expiry || null,
          qty,
          parseFloat(prod.cost) || 0
        ]);

        // Dual ledger movements (triggers update source, destination, balances, variants & product totals atomically!)
        await StockLedger.postStockOut(conn, {
          reference_no: transferNo,
          transaction: StockLedger.TX.TRANSFER_OUT,
          transaction_id: transferId,
          warehouse_id: from_warehouse_id,
          product_id: pId,
          product_type: prod.type || 'standard',
          product_code: variantSku,
          product_name: variantName ? `${prod.name} (${variantName})` : prod.name,
          option_id: oId,
          rack_id: item.rack_id || null,
          rack_code: item.rack_code || null,
          batch_no: item.batch_no || null,
          expiry: item.expiry || null,
          serial_no: item.serial_no || null,
          unit_id: item.unit_id || null,
          quantity: qty,
          unit_cost: parseFloat(prod.cost) || 0,
          user_id: user_id || 1,
        });

        await StockLedger.postStockIn(conn, {
          reference_no: transferNo,
          transaction: StockLedger.TX.TRANSFER_IN,
          transaction_id: transferId,
          warehouse_id: to_warehouse_id,
          product_id: pId,
          product_type: prod.type || 'standard',
          product_code: variantSku,
          product_name: variantName ? `${prod.name} (${variantName})` : prod.name,
          option_id: oId,
          rack_id: item.to_rack_id || null,
          rack_code: item.to_rack_code || null,
          batch_no: item.batch_no || null,
          expiry: item.expiry || null,
          serial_no: item.serial_no || null,
          unit_id: item.unit_id || null,
          quantity: qty,
          unit_cost: parseFloat(prod.cost) || 0,
          user_id: user_id || 1,
        });
      }

      await conn.commit();
      return { success: true, transfer_id: transferId, transfer_no: transferNo, items_count: items.length };
    } catch (err) {
      await conn.rollback();
      logError('InventoryModel.transferStock', err, null);
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Warehouse stock overview: grouped by warehouse, product, and variants
   */
  static async getWarehouseStockOverview(warehouse_id = null) {
    try {
      let whFilter = '';
      const params = [];
      if (warehouse_id && warehouse_id !== 'all') {
        whFilter = 'WHERE w.id = ?';
        params.push(parseInt(warehouse_id));
      }

      const [rows] = await db.query(`
        SELECT 
          wp.id AS wp_id,
          w.id AS warehouse_id,
          w.name AS warehouse_name,
          w.code AS warehouse_code,
          p.id AS product_id,
          p.name AS product_name,
          p.code AS product_code,
          p.alert_quantity,
          wp.quantity AS product_warehouse_quantity,
          COALESCE(wp.avg_cost, p.cost, 0) AS avg_cost,
          COALESCE(p.cost, 0) AS product_cost,
          wp.rack AS product_rack,
          pv.id AS variant_id,
          pv.id AS option_id,
          pv.name AS variant_name,
          pv.sku AS variant_sku,
          wpv.quantity AS variant_warehouse_quantity,
          CONCAT(w.id, '_', p.id, '_', COALESCE(pv.id, 0), '_', wp.id) AS unique_row_key
        FROM aura_warehouses w
        JOIN aura_warehouses_products wp ON wp.warehouse_id = w.id
        JOIN aura_products p ON p.id = wp.product_id
        LEFT JOIN aura_product_variants pv ON pv.product_id = p.id
        LEFT JOIN aura_warehouses_products_variants wpv ON wpv.option_id = pv.id AND wpv.warehouse_id = w.id
        ${whFilter}
        ORDER BY w.id ASC, p.name ASC, pv.name ASC
      `, params);

      return rows;
    } catch (err) {
      logError('InventoryModel.getWarehouseStockOverview', err, null);
      throw err;
    }
  }

  /**
   * Get Stock Movements Audit Trail (with Warehouse, Variant, Rack, Batch, Expiry, Serial, Balance After)
   */
  static async getStockMovements({
    product_id = null,
    warehouse_id = null,
    transaction = null,
    batch_no = null,
    rack_id = null,
    serial_no = null,
    expiry_status = null, // 'expired' | 'expiring_soon' | 'has_expiry'
    search = '',
    start_date = null,
    end_date = null,
    page = 1,
    limit = 50
  } = {}) {
    try {
      const offset = (Math.max(1, parseInt(page, 10)) - 1) * Math.max(1, parseInt(limit, 10));
      const params = [];
      const whereClauses = ['1=1'];

      if (product_id) {
        whereClauses.push('sm.product_id = ?');
        params.push(parseInt(product_id, 10));
      }
      if (warehouse_id && warehouse_id !== 'all') {
        whereClauses.push('sm.warehouse_id = ?');
        params.push(parseInt(warehouse_id, 10));
      }
      if (transaction && transaction !== 'all') {
        whereClauses.push('sm.transaction = ?');
        params.push(transaction);
      }
      if (batch_no && String(batch_no).trim() !== '') {
        whereClauses.push('sm.batch_no LIKE ?');
        params.push(`%${String(batch_no).trim()}%`);
      }
      if (rack_id && rack_id !== 'all') {
        whereClauses.push('sm.rack_id = ?');
        params.push(parseInt(rack_id, 10));
      }
      if (serial_no && String(serial_no).trim() !== '') {
        whereClauses.push('sm.serial_no LIKE ?');
        params.push(`%${String(serial_no).trim()}%`);
      }
      if (expiry_status === 'expired') {
        whereClauses.push('sm.expiry IS NOT NULL AND sm.expiry < CURDATE()');
      } else if (expiry_status === 'expiring_soon') {
        whereClauses.push('sm.expiry IS NOT NULL AND sm.expiry >= CURDATE() AND sm.expiry <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)');
      } else if (expiry_status === 'has_expiry') {
        whereClauses.push('sm.expiry IS NOT NULL');
      }
      if (search && String(search).trim() !== '') {
        const term = `%${String(search).trim()}%`;
        whereClauses.push('(sm.reference_no LIKE ? OR sm.product_name LIKE ? OR sm.product_code LIKE ? OR sm.transaction LIKE ? OR sm.batch_no LIKE ? OR sm.rack_code LIKE ? OR sm.serial_no LIKE ? OR sr.pu_reference_no LIKE ?)');
        params.push(term, term, term, term, term, term, term, term);
      }
      if (start_date) {
        whereClauses.push('DATE(sm.date) >= ?');
        params.push(start_date);
      }
      if (end_date) {
        whereClauses.push('DATE(sm.date) <= ?');
        params.push(end_date);
      }

      const whereSql = whereClauses.join(' AND ');

      const [countRows] = await db.query(
        `SELECT COUNT(*) AS total
         FROM aura_stock_movement sm
         LEFT JOIN aura_stock_received sr
           ON sr.id = sm.transaction_id AND sm.transaction IN ('Receives', 'stock_received')
         WHERE ${whereSql}`,
        params
      );
      const total = countRows[0]?.total || 0;

      const [rows] = await db.query(`
        SELECT sm.*,
               sm.date AS created_at,
               sm.transaction AS type,
               sm.real_unit_cost AS unit_cost,
               pv.name AS variant_name,
               w.name AS warehouse_name,
               w.code AS warehouse_code,
               COALESCE(NULLIF(sm.rack_code, ''), pr.code) AS rack_code,
               pr.name AS rack_name,
               DATE_FORMAT(sm.expiry, '%Y-%m-%d') AS expiry_formatted,
               DATE_FORMAT(sm.mfg_date, '%Y-%m-%d') AS mfg_date_formatted,
               u.username AS created_by_username,
               sr.id AS stock_received_id,
               sr.purchase_id AS stock_received_purchase_id,
               sr.pu_reference_no AS pu_reference_no,
               sr.supplier AS supplier_name,
               p.reference_no AS direct_purchase_ref
        FROM aura_stock_movement sm
        LEFT JOIN aura_warehouses w ON w.id = sm.warehouse_id
        LEFT JOIN aura_product_variants pv ON pv.id = sm.option_id AND sm.option_id > 0
        LEFT JOIN aura_product_rack pr ON pr.id = sm.rack_id
        LEFT JOIN aura_users u ON u.id = sm.user_id
        LEFT JOIN aura_stock_received sr
          ON sr.id = sm.transaction_id AND sm.transaction IN ('Receives', 'stock_received')
        LEFT JOIN aura_purchases p
          ON p.id = COALESCE(sr.purchase_id, CASE WHEN sm.transaction IN ('Purchases', 'Purchase Reversal') THEN sm.transaction_id ELSE NULL END)
        WHERE ${whereSql}
        ORDER BY sm.id DESC
        LIMIT ? OFFSET ?
      `, [...params, parseInt(limit, 10), parseInt(offset, 10)]);

      const enriched = rows.map(r => ({
        ...r,
        created_at: r.date || r.actual_date,
        type: r.transaction,
        unit_cost: parseFloat(r.real_unit_cost || 0),
        quantity: parseFloat(r.quantity || 0),
        unit_quantity: parseFloat(r.unit_quantity || 0),
        unit_factor: parseFloat(r.unit_factor || 1),
        balance_after: r.balance_after !== null && r.balance_after !== undefined ? parseFloat(r.balance_after) : null,
        rack_id: r.rack_id ? Number(r.rack_id) : null,
        rack_code: r.rack_code || null,
        rack_name: r.rack_name || null,
        batch_no: r.batch_no || null,
        serial_no: r.serial_no || null,
        expiry: r.expiry_formatted && r.expiry_formatted !== '0000-00-00' ? r.expiry_formatted : null,
        mfg_date: r.mfg_date_formatted && r.mfg_date_formatted !== '0000-00-00' ? r.mfg_date_formatted : null,
        purchase_id: r.stock_received_purchase_id || (['Purchases', 'Purchase Reversal'].includes(r.transaction) ? r.transaction_id : null),
        purchase_reference_no: r.pu_reference_no || r.direct_purchase_ref || null,
      }));

      return {
        movements: enriched,
        total,
        page: parseInt(page, 10),
        limit: parseInt(limit, 10)
      };
    } catch (err) {
      logError('InventoryModel.getStockMovements', err, null);
      throw err;
    }
  }
  /**
   * Get complete product metadata (categories, units, brands, warehouses, suppliers, tax rates, attributes)
   */
  static async getProductMetadata() {
    try {
      const [categories] = await db.query('SELECT id, name, code, parent_id FROM aura_categories ORDER BY name ASC');
      const [units] = await db.query('SELECT id, code, name, base_unit, operator, operation_value FROM aura_units ORDER BY name ASC');
      const [brands] = await db.query('SELECT id, name, code FROM aura_brands ORDER BY name ASC');
      const [warehouses] = await db.query('SELECT id, code, name, address FROM aura_warehouses ORDER BY name ASC');
      const [suppliers] = await db.query("SELECT id, name, company, email, phone FROM aura_companies WHERE group_name = 'supplier' ORDER BY name ASC");
      const [billers] = await db.query("SELECT id, name, company, code, slug, store_slug, logo, banner, email, phone, address, city FROM aura_companies WHERE group_name = 'biller' AND (group_id IS NULL OR group_id = 0) ORDER BY id ASC");
      const [taxRates] = await db.query('SELECT id, name, rate, type FROM aura_tax_rates ORDER BY id ASC');
      
      let attributes = [];
      try {
        const [attrs] = await db.query('SELECT id, name, code FROM aura_product_attributes ORDER BY sort_order ASC, name ASC');
        attributes = attrs || [];
        for (const attr of attributes) {
          const [vals] = await db.query('SELECT id, attribute_id, value, color_code FROM aura_product_attribute_values WHERE attribute_id = ? ORDER BY sort_order ASC', [attr.id]);
          attr.values = vals || [];
        }
      } catch (e) {
        console.warn('Attributes fetch note in metadata:', e.message);
      }

      let accounts = [];
      try {
        const [accs] = await db.query('SELECT id, account_code, account_name, type FROM aura_gl_accounts ORDER BY account_code ASC');
        accounts = accs || [];
      } catch (e) {
        // Fallback to aura_accounts
        try {
          const [accs2] = await db.query('SELECT accountcode AS account_code, accountname AS account_name FROM aura_accounts ORDER BY accountcode ASC');
          accounts = accs2.map((a, idx) => ({ id: idx + 1, ...a }));
        } catch (_) {}
      }

      return {
        categories: categories || [],
        units: units || [],
        brands: brands || [],
        warehouses: warehouses || [],
        suppliers: suppliers || [],
        billers: billers || [],
        stores: billers || [],
        tax_rates: taxRates || [],
        attributes,
        accounts,
        product_types: ['standard', 'combo', 'digital', 'service'],
        barcode_symbologies: ['Code128', 'EAN13', 'UPC', 'Code39', 'QR']
      };
    } catch (err) {
      logError('InventoryModel.getProductMetadata', err, null);
      throw err;
    }
  }
}

module.exports = InventoryModel;
