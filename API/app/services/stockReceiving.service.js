const db = require('../config/utill/connection');
const { unitToBaseQty, convertToBasePrice } = require('../utils/unitConverter');
const StockLedger = require('./stockLedger.service');

const STOCK_POSTING_STATUSES = new Set(['completed', 'received', 'partial']);

function isStockPostingStatus(status) {
  return STOCK_POSTING_STATUSES.has(String(status || '').trim().toLowerCase());
}

/**
 * Generate sequential Stock Received reference (e.g., STR-202611-0001)
 */
async function generateStockReceivedRef(conn = db, prefix = 'STR') {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const refPrefix = `${prefix}-${ym}-`;

  const [rows] = await conn.query(
    `SELECT re_reference_no FROM aura_stock_received
     WHERE re_reference_no LIKE ?
     ORDER BY id DESC LIMIT 1`,
    [`${refPrefix}%`]
  );

  if (rows.length > 0 && rows[0].re_reference_no) {
    const parts = String(rows[0].re_reference_no).split('-');
    const lastSeq = parseInt(parts[parts.length - 1], 10);
    if (!Number.isNaN(lastSeq)) {
      return `${refPrefix}${String(lastSeq + 1).padStart(4, '0')}`;
    }
  }

  const [cntRows] = await conn.query('SELECT COUNT(*) AS cnt FROM aura_stock_received');
  return `${refPrefix}${String((cntRows[0]?.cnt || 0) + 1).padStart(4, '0')}`;
}

/**
 * Re-sync aura_product_variants.quantity from aura_stock_movement.
 * DB triggers update aura_products, aura_warehouses_products, and aura_warehouses_products_variants,
 * but do not update aura_product_variants.quantity directly.
 */
async function syncVariantTotalQuantity(conn, productId, optionId) {
  const prodId = parseInt(productId, 10) || 0;
  const optId = parseInt(optionId, 10) || 0;
  if (!prodId || !optId) return;

  const [rows] = await conn.query(
    `SELECT COALESCE(SUM(quantity), 0) AS total_qty
     FROM aura_stock_movement
     WHERE product_id = ? AND option_id = ?`,
    [prodId, optId]
  );

  await conn.query(
    `UPDATE aura_product_variants SET quantity = ? WHERE id = ?`,
    [parseFloat(rows[0]?.total_qty || 0), optId]
  );
}

/**
 * Convert unit quantity and unit cost into base-unit equivalents using aura_units.
 */
async function resolveUnitConversion(conn, unitId, qty, unitCost, fallbackUnitCode = 'Unit') {
  const unitQty = Math.max(0, parseFloat(qty) || 0);
  const costVal = Math.max(0, parseFloat(unitCost) || 0);
  const parsedUnitId = unitId ? parseInt(unitId, 10) : null;

  let unitObj = null;
  let unitCode = fallbackUnitCode || 'Unit';

  if (parsedUnitId) {
    const [uRows] = await conn.query('SELECT * FROM aura_units WHERE id = ? LIMIT 1', [parsedUnitId]);
    if (uRows.length > 0) {
      unitObj = uRows[0];
      unitCode = unitObj.code || unitObj.name || unitCode;
    }
  }

  const baseQty = unitToBaseQty(unitQty, unitObj);
  const baseUnitCost = convertToBasePrice(costVal, unitObj);

  return {
    unitId: parsedUnitId,
    unitCode,
    unitQty,
    baseQty,
    unitCost: costVal,
    baseUnitCost,
  };
}

/**
 * Post a single GRN item into aura_stock_movement (triggers insertStock to update product/warehouse stock)
 * and sync aura_product_variants.quantity + fill missing avg_cost.
 */
async function postStockMovementForReceiptItem(conn, {
  date,
  referenceNo,
  stockReceivedId,
  purchaseId = null,
  warehouseId,
  billerId = null,
  productId,
  productType = 'standard',
  productCode = '',
  productName = 'Product',
  baseUnitCost = 0,
  baseQty = 0,
  unitQty = 0,
  weight = 0,
  unitCode = 'Unit',
  unitId = null,
  optionId = 0,
  rackId = null,
  rackCode = null,
  batchNo = null,
  mfgDate = null,
  serialNo = '',
  expiry = null,
  userId = 1,
}) {
  const prodId = parseInt(productId, 10) || 0;
  const whId = parseInt(warehouseId, 10) || 1;
  const optId = parseInt(optionId, 10) || 0;
  if (!prodId || baseQty <= 0) return;

  const transactionType = purchaseId ? StockLedger.TX.RECEIVES : StockLedger.TX.STOCK_RECEIVED;

  await StockLedger.postStockIn(conn, {
    date,
    reference_no: referenceNo,
    transaction: transactionType,
    transaction_id: stockReceivedId,
    warehouse_id: whId,
    biller_id: billerId,
    product_id: prodId,
    product_type: productType || 'standard',
    product_code: productCode || '',
    product_name: productName || 'Product',
    base_unit_cost: parseFloat(baseUnitCost || 0),
    base_quantity: parseFloat(baseQty || 0),
    unit_quantity: parseFloat(unitQty || baseQty || 0),
    weight: parseFloat(weight || 0),
    unit_code: unitCode || 'Unit',
    unit_id: unitId || null,
    option_id: optId || null,
    rack_id: rackId || null,
    rack_code: rackCode || null,
    batch_no: batchNo || null,
    mfg_date: mfgDate || null,
    serial_no: serialNo || null,
    expiry: expiry || null,
    user_id: userId || 1,
  });
}

/**
 * Delete aura_stock_movement rows belonging to a stock_received voucher
 * (fires upgraded deleteStock trigger to restore all 6 balance tables deterministically).
 */
async function revertStockMovementsForReceipt(conn, stockReceivedId) {
  const srId = parseInt(stockReceivedId, 10);
  if (!srId) return;

  await StockLedger.deleteTransactionMovements(
    conn,
    [StockLedger.TX.RECEIVES, StockLedger.TX.STOCK_RECEIVED],
    srId
  );
}

/**
 * Recompute quantity_received, quantity_balance, item status on aura_purchase_items
 * and overall receipt status on aura_purchases from active GRNs + direct Purchase receipts.
 */
async function recomputePurchaseReceiptProgress(conn, purchaseId) {
  const pId = parseInt(purchaseId, 10);
  if (!pId) return null;

  const [pRows] = await conn.query('SELECT id, status FROM aura_purchases WHERE id = ? LIMIT 1', [pId]);
  if (!pRows.length) return null;
  const currentPurchaseStatus = String(pRows[0].status || 'pending').toLowerCase();

  const [purchaseItems] = await conn.query(
    `SELECT id, product_id, COALESCE(option_id, 0) AS option_id,
            COALESCE(quantity, 0) AS quantity,
            COALESCE(unit_quantity, quantity, 0) AS unit_quantity
     FROM aura_purchase_items
     WHERE purchase_id = ?
     ORDER BY id ASC`,
    [pId]
  );

  if (!purchaseItems.length) return currentPurchaseStatus;

  // 1. Sum active Stock Received (GRN) items linked to this purchase
  const [grnRows] = await conn.query(
    `SELECT sri.purchase_item_id, sri.product_id, COALESCE(sri.option_id, 0) AS option_id,
            COALESCE(SUM(COALESCE(NULLIF(sri.unit_quantity, 0), sri.quantity)), 0) AS grn_qty
     FROM aura_stock_received_items sri
     INNER JOIN aura_stock_received sr ON sr.id = sri.stock_received_id
     WHERE sr.purchase_id = ?
       AND LOWER(COALESCE(sr.status, '')) IN ('completed', 'received', 'partial')
     GROUP BY sri.purchase_item_id, sri.product_id, COALESCE(sri.option_id, 0)`,
    [pId]
  );

  const grnByItemId = new Map();
  const grnFallbackByProdOpt = new Map();
  for (const r of grnRows) {
    const qty = parseFloat(r.grn_qty || 0);
    if (r.purchase_item_id) {
      grnByItemId.set(r.purchase_item_id, (grnByItemId.get(r.purchase_item_id) || 0) + qty);
    } else {
      const key = `${r.product_id}:${r.option_id || 0}`;
      grnFallbackByProdOpt.set(key, (grnFallbackByProdOpt.get(key) || 0) + qty);
    }
  }

  // 2. Sum direct 'Purchases' minus 'Purchase Reversal' movements (legacy/immediate receipts)
  const [directRows] = await conn.query(
    `SELECT product_id, COALESCE(option_id, 0) AS option_id,
            COALESCE(SUM(CASE
              WHEN transaction = 'Purchases' THEN COALESCE(NULLIF(unit_quantity, 0), quantity)
              WHEN transaction = 'Purchase Reversal' THEN -ABS(COALESCE(NULLIF(unit_quantity, 0), quantity))
              ELSE 0
            END), 0) AS direct_qty
     FROM aura_stock_movement
     WHERE transaction IN ('Purchases', 'Purchase Reversal') AND transaction_id = ?
     GROUP BY product_id, COALESCE(option_id, 0)`,
    [pId]
  );

  const directPool = new Map();
  for (const d of directRows) {
    const key = `${d.product_id}:${d.option_id || 0}`;
    directPool.set(key, Math.max(0, parseFloat(d.direct_qty || 0)));
  }

  let totalOrderedAll = 0;
  let totalReceivedAll = 0;
  let allFullyReceived = true;

  for (const pi of purchaseItems) {
    const ordered = Math.max(0, parseFloat(pi.quantity || 0));
    const key = `${pi.product_id}:${pi.option_id || 0}`;

    let rcvdFromGrn = grnByItemId.get(pi.id) || 0;
    if (grnFallbackByProdOpt.has(key) && grnFallbackByProdOpt.get(key) > 0) {
      const avail = grnFallbackByProdOpt.get(key);
      const take = Math.min(avail, Math.max(0, ordered - rcvdFromGrn));
      rcvdFromGrn += take;
      grnFallbackByProdOpt.set(key, avail - take);
    }

    let rcvdFromDirect = 0;
    if (directPool.has(key) && directPool.get(key) > 0) {
      const avail = directPool.get(key);
      const take = Math.min(avail, Math.max(0, ordered - rcvdFromGrn));
      rcvdFromDirect = take;
      directPool.set(key, avail - take);
    }

    const totalReceivedForLine = Math.max(0, rcvdFromGrn + rcvdFromDirect);
    const remainingForLine = Math.max(0, ordered - totalReceivedForLine);
    const lineStatus = totalReceivedForLine <= 1e-6
      ? 'pending'
      : (remainingForLine <= 1e-6 ? 'received' : 'partial');

    await conn.query(
      `UPDATE aura_purchase_items
       SET quantity_received = ?, quantity_balance = ?, status = ?
       WHERE id = ?`,
      [totalReceivedForLine, remainingForLine, lineStatus, pi.id]
    );

    totalOrderedAll += ordered;
    totalReceivedAll += totalReceivedForLine;
    if (remainingForLine > 1e-6) {
      allFullyReceived = false;
    }
  }

  if (currentPurchaseStatus === 'cancelled' || currentPurchaseStatus === 'returned') {
    return currentPurchaseStatus;
  }

  let nextPurchaseStatus = currentPurchaseStatus;
  if (totalReceivedAll <= 1e-6) {
    if (currentPurchaseStatus === 'received' || currentPurchaseStatus === 'partial') {
      nextPurchaseStatus = 'pending';
    }
  } else if (allFullyReceived && totalOrderedAll > 0) {
    nextPurchaseStatus = 'received';
  } else {
    nextPurchaseStatus = 'partial';
  }

  if (nextPurchaseStatus !== currentPurchaseStatus) {
    await conn.query(
      'UPDATE aura_purchases SET status = ?, updated_at = NOW() WHERE id = ?',
      [nextPurchaseStatus, pId]
    );
  }

  return nextPurchaseStatus;
}

/**
 * Create a complete Stock Received (GRN) voucher and post stock movement entries inside a transaction.
 */
async function createGrnTransaction(conn, payload, user = {}) {
  const {
    date,
    biller_id = null,
    project_id = null,
    supplier_id = null,
    warehouse_id,
    purchase_id = null,
    purchase_order_id = null,
    re_reference_no,
    pu_reference_no = null,
    si_reference_no = null,
    dn_reference = null,
    truck = null,
    address = null,
    note = null,
    status = 'completed',
    received_by = null,
    items = [],
  } = payload;

  if (!warehouse_id) throw new Error('Warehouse is required for Stock Received voucher.');
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('At least one product item is required for Stock Received voucher.');
  }

  const parsedWhId = parseInt(warehouse_id, 10);
  const parsedPurchaseId = purchase_id ? parseInt(purchase_id, 10) : null;
  let parsedSupplierId = supplier_id ? parseInt(supplier_id, 10) : null;
  let parsedBillerId = biller_id ? parseInt(biller_id, 10) : null;
  let parsedPoId = purchase_order_id ? parseInt(purchase_order_id, 10) : null;
  let purchaseRef = pu_reference_no || null;

  // Lookup supplier & purchase defaults if linked
  let supplierName = payload.supplier || '';
  if (parsedPurchaseId) {
    const [poRows] = await conn.query(
      `SELECT id, reference_no, supplier_id, supplier, biller_id, purchase_order_id, status
       FROM aura_purchases WHERE id = ? LIMIT 1`,
      [parsedPurchaseId]
    );
    if (!poRows.length) throw new Error(`Linked purchase #${parsedPurchaseId} not found.`);
    const po = poRows[0];
    if (String(po.status).toLowerCase() === 'cancelled') {
      throw new Error(`Cannot receive stock against cancelled purchase ${po.reference_no}.`);
    }
    purchaseRef = purchaseRef || po.reference_no;
    parsedSupplierId = parsedSupplierId || po.supplier_id;
    parsedBillerId = parsedBillerId || po.biller_id;
    parsedPoId = parsedPoId || po.purchase_order_id;
    supplierName = supplierName || po.supplier || '';
  }

  if (parsedSupplierId && !supplierName) {
    const [supRows] = await conn.query(
      'SELECT COALESCE(NULLIF(company, ""), NULLIF(company, "-"), name) AS s_name FROM aura_companies WHERE id = ? LIMIT 1',
      [parsedSupplierId]
    );
    supplierName = supRows[0]?.s_name || 'General Supplier';
  }
  if (!supplierName) supplierName = 'General Supplier';
  supplierName = String(supplierName).slice(0, 55);

  let billerName = null;
  if (parsedBillerId) {
    const [bRows] = await conn.query(
      'SELECT COALESCE(NULLIF(company, ""), name) AS b_name FROM aura_companies WHERE id = ? LIMIT 1',
      [parsedBillerId]
    );
    billerName = bRows[0]?.b_name || null;
  }

  const refNo = (re_reference_no && String(re_reference_no).trim())
    ? String(re_reference_no).trim().slice(0, 50)
    : await generateStockReceivedRef(conn);

  const grnDate = date
    ? String(date).replace('T', ' ').slice(0, 19)
    : new Date().toISOString().slice(0, 19).replace('T', ' ');

  const normalizedStatus = String(status || 'completed').trim().toLowerCase().slice(0, 15);
  const receivedByName = String(
    received_by || user.name || user.username || user.first_name || 'Warehouse Admin'
  ).slice(0, 50);

  // Convert items & validate remaining balance if linked to purchase items
  const resolvedItems = [];
  let totalQty = 0;
  let totalAmount = 0;

  for (const rawItem of items) {
    const prodId = parseInt(rawItem.product_id || rawItem.productId, 10) || 0;
    const inputQty = parseFloat(rawItem.quantity ?? rawItem.qty ?? 0) || 0;
    if (!prodId || inputQty <= 0) continue;

    const unitCostVal = parseFloat(rawItem.unit_cost ?? rawItem.unitCost ?? 0) || 0;
    const conv = await resolveUnitConversion(
      conn,
      rawItem.product_unit_id || rawItem.unit_id || rawItem.unitId,
      inputQty,
      unitCostVal,
      rawItem.product_unit_code || rawItem.unit_code || rawItem.unitCode || 'Unit'
    );

    let purchaseItemId = rawItem.purchase_item_id || rawItem.purchaseItemId || null;
    if (parsedPurchaseId && !purchaseItemId) {
      const optMatch = parseInt(rawItem.option_id || rawItem.optionId || 0, 10) || 0;
      const [piMatch] = await conn.query(
        `SELECT id FROM aura_purchase_items
         WHERE purchase_id = ? AND product_id = ? AND COALESCE(option_id, 0) = ?
         LIMIT 1`,
        [parsedPurchaseId, prodId, optMatch]
      );
      if (piMatch.length) purchaseItemId = piMatch[0].id;
    }

    if (purchaseItemId && isStockPostingStatus(normalizedStatus)) {
      const [piRows] = await conn.query(
        `SELECT COALESCE(quantity, 0) AS ordered_qty, COALESCE(quantity_received, 0) AS received_qty, product_name
         FROM aura_purchase_items WHERE id = ? LIMIT 1`,
        [purchaseItemId]
      );
      if (piRows.length > 0) {
        const remaining = Math.max(0, parseFloat(piRows[0].ordered_qty) - parseFloat(piRows[0].received_qty));
        if (conv.unitQty > remaining + 0.0001) {
          throw new Error(
            `Cannot receive ${conv.unitQty} of "${piRows[0].product_name}" — only ${remaining} remaining on purchase order.`
          );
        }
      }
    }

    const subtotal = conv.unitQty * conv.unitCost;
    totalQty += conv.unitQty;
    totalAmount += subtotal;

    resolvedItems.push({
      raw: rawItem,
      purchaseItemId,
      productId: prodId,
      productCode: rawItem.product_code || rawItem.productCode || '',
      productName: rawItem.product_name || rawItem.productName || 'Product',
      productType: rawItem.product_type || rawItem.productType || 'standard',
      optionId: parseInt(rawItem.option_id || rawItem.optionId || 0, 10) || 0,
      quantityOrdered: parseFloat(rawItem.quantity_ordered ?? rawItem.ordered_qty ?? conv.unitQty) || conv.unitQty,
      quantityRejected: Math.max(0, parseFloat(rawItem.quantity_rejected || 0) || 0),
      serialNo: rawItem.serial_no || null,
      batchNo: rawItem.batch_no || null,
      rackId: StockLedger.normalizePositiveInt(rawItem.rack_id),
      rackCode: rawItem.rack_code || rawItem.rack || null,
      mfgDate: rawItem.mfg_date || null,
      expiry: rawItem.expiry || null,
      comment: rawItem.comment || null,
      subtotal,
      ...conv,
    });
  }

  if (resolvedItems.length === 0) {
    throw new Error('No valid positive item quantities were provided for stock receipt.');
  }

  // Insert GRN Header
  const [srInsert] = await conn.query(
    `INSERT INTO aura_stock_received (
      date, biller_id, project_id, biller, supplier_id, supplier,
      warehouse_id, purchase_id, purchase_order_id,
      re_reference_no, pu_reference_no, si_reference_no, dn_reference, truck,
      address, note, status, received_by, created_by, total_qty, total_amount
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      grnDate,
      parsedBillerId,
      project_id || null,
      billerName,
      parsedSupplierId,
      supplierName,
      parsedWhId,
      parsedPurchaseId,
      parsedPoId,
      refNo,
      purchaseRef ? String(purchaseRef).slice(0, 50) : null,
      si_reference_no ? String(si_reference_no).slice(0, 50) : null,
      dn_reference ? String(dn_reference).slice(0, 50) : null,
      truck ? String(truck).slice(0, 100) : null,
      address || null,
      note || null,
      normalizedStatus,
      receivedByName,
      user.id || 1,
      totalQty,
      totalAmount,
    ]
  );

  const stockReceivedId = srInsert.insertId;
  const shouldPostStock = isStockPostingStatus(normalizedStatus);

  for (const it of resolvedItems) {
    // Store unit_quantity = received display-unit qty, quantity = base-unit qty (aligned with stock_movement triggers)
    await conn.query(
      `INSERT INTO aura_stock_received_items (
        stock_received_id, purchase_item_id, product_id, product_code, product_name,
        product_type, option_id, product_unit_id, product_unit_code,
        unit_cost, real_unit_cost, net_unit_cost,
        quantity, unit_quantity, warehouse_id, subtotal,
        serial_no, comment, expiry, quantity_ordered, quantity_rejected, batch_no, rack_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        stockReceivedId,
        it.purchaseItemId,
        it.productId,
        String(it.productCode).slice(0, 55),
        String(it.productName).slice(0, 255),
        it.productType,
        it.optionId || null,
        it.unitId,
        it.unitCode,
        it.unitCost,
        it.baseUnitCost,
        it.unitCost,
        it.baseQty,
        it.unitQty,
        parsedWhId,
        it.subtotal,
        it.serialNo,
        it.comment,
        it.expiry,
        it.quantityOrdered,
        it.quantityRejected,
        it.batchNo,
        it.rackId,
      ]
    );

    if (shouldPostStock) {
      await postStockMovementForReceiptItem(conn, {
        date: grnDate,
        referenceNo: refNo,
        stockReceivedId,
        purchaseId: parsedPurchaseId,
        warehouseId: parsedWhId,
        billerId: parsedBillerId,
        productId: it.productId,
        productType: it.productType,
        productCode: it.productCode,
        productName: it.productName,
        baseUnitCost: it.baseUnitCost,
        baseQty: it.baseQty,
        unitQty: it.unitQty,
        unitCode: it.unitCode,
        unitId: it.unitId,
        optionId: it.optionId,
        rackId: it.rackId,
        rackCode: it.rackCode,
        batchNo: it.batchNo,
        mfgDate: it.mfgDate,
        serialNo: it.serialNo,
        expiry: it.expiry,
        userId: user.id || 1,
      });
    }
  }

  let nextPurchaseStatus = null;
  if (parsedPurchaseId && shouldPostStock) {
    nextPurchaseStatus = await recomputePurchaseReceiptProgress(conn, parsedPurchaseId);
  }

  return {
    stockReceivedId,
    referenceNo: refNo,
    totalQty,
    totalAmount,
    status: normalizedStatus,
    postedToStock: shouldPostStock,
    purchaseId: parsedPurchaseId,
    puReferenceNo: purchaseRef,
    purchaseStatus: nextPurchaseStatus,
  };
}

module.exports = {
  STOCK_POSTING_STATUSES,
  isStockPostingStatus,
  generateStockReceivedRef,
  syncVariantTotalQuantity,
  resolveUnitConversion,
  postStockMovementForReceiptItem,
  revertStockMovementsForReceipt,
  recomputePurchaseReceiptProgress,
  createGrnTransaction,
};
