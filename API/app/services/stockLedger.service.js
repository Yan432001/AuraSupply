/**
 * AURA ERP - UNIFIED DYNAMIC STOCK MOVEMENT LEDGER SERVICE (v2)
 * =============================================================
 * Single Source of Truth Engine for ALL Inventory & Quantity Control.
 *
 * Architectural Guarantees:
 * 1. ZERO Split-Brain: NO model or controller may manually UPDATE aura_products.quantity,
 *    aura_warehouses_products.quantity, aura_warehouses_products_variants.quantity, or
 *    aura_product_variants.quantity. ALL mutations go through aura_stock_movement and
 *    deterministic MySQL triggers (insertStock, updateStock, deleteStock) update all 6 tables.
 * 2. Multi-Dimensional Control: Tracks live quantities by:
 *    - Warehouse (warehouse_id)
 *    - Variant / Option (option_id)
 *    - Rack / Bin Location (rack_id, rack_code)
 *    - Batch / Lot Number (batch_no, mfg_date)
 *    - Expiry Date (expiry) with automatic FEFO / FIFO / LIFO allocation
 *    - Serial / IMEI Number (serial_no)
 * 3. Overselling & Negative Stock:
 *    - Enforces Global (aura_settings.overselling) + Warehouse (aura_warehouses.overselling)
 *      inside ACID transactions with FOR UPDATE locks.
 *    - When overselling is enabled (or product is service/digital), allows stock to go
 *      cleanly negative (e.g., 0 -> -9) across ledger, balances, warehouse, and product master.
 * 4. Strict Unit Semantics:
 *    - aura_stock_movement.quantity       = SIGNED Base-Unit Quantity (+ IN, - OUT)
 *    - aura_stock_movement.unit_quantity  = Transaction-Unit Quantity (absolute)
 *    - aura_stock_movement.unit_factor    = Snapshot conversion multiplier at transaction time
 *    - aura_stock_movement.real_unit_cost = Base-Unit Cost
 */

const { pool } = require('../config/dbPool');
const {
  unitToBaseQty,
  baseToUnitQty,
  convertToBasePrice,
  convertFromBasePrice,
} = require('../utils/unitConverter');

const TX = {
  OPENING: 'Opening',
  PURCHASE: 'Purchases',
  PURCHASE_REVERSAL: 'Purchase Reversal',
  RECEIVES: 'Receives',
  STOCK_RECEIVED: 'stock_received',
  POS: 'POS',
  SALE: 'Sale',
  SALE_REVERSAL: 'Sale Reversal',
  TRANSFER_OUT: 'transfer_out',
  TRANSFER_IN: 'transfer_in',
  TRANSFER_REVERSAL: 'transfer_reversal',
  ADJUSTMENT: 'QuantityAdjustment',
  USING_STOCK: 'using_stock',
  USING_STOCK_RETURN: 'using_stock_return',
  CONSIGNMENT: 'Consignment',
  CONSIGNMENT_RETURN: 'Consignment Return',
  REWARD: 'Reward',
  CONVERT: 'Convert',
};

const EPSILON = 1e-6;

function round4(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 10000) / 10000;
}

function round6(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 1;
  return Math.round(n * 1000000) / 1000000;
}

function normalizePositiveInt(v) {
  if (v === null || v === undefined || v === '' || v === 'null' || v === 'false') return null;
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function normalizeStr(v, maxLen = 100) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s || s.toLowerCase() === 'null' || s.toLowerCase() === 'undefined') return null;
  return s.slice(0, maxLen);
}

function normalizeDateOnly(v) {
  if (!v) return null;
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return null;
    return v.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  if (!s || s === '0000-00-00' || s === '00/00/0000' || s.toLowerCase() === 'null') return null;
  // Support YYYY-MM-DD or ISO datetime
  const isoMatch = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function normalizeDateTime(v) {
  if (!v) return new Date().toISOString().slice(0, 19).replace('T', ' ');
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return new Date().toISOString().slice(0, 19).replace('T', ' ');
    return v.toISOString().slice(0, 19).replace('T', ' ');
  }
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return s.replace('T', ' ').slice(0, 19);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `${s} 00:00:00`;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 19).replace('T', ' ');
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

/**
 * Fetch global ERP settings
 */
async function getSettings(conn = pool) {
  const [rows] = await conn.query(
    `SELECT setting_id, overselling, default_warehouse, accounting_method,
            product_expiry, product_serial, racks, fefo, update_cost, default_currency
     FROM aura_settings LIMIT 1`
  );
  return rows[0] || {
    setting_id: 1,
    overselling: 0,
    default_warehouse: 1,
    accounting_method: 0,
    product_expiry: 0,
    product_serial: 0,
    racks: 0,
    fefo: 1,
    update_cost: 0,
    default_currency: 'USD',
  };
}

/**
 * Fetch warehouse configuration
 */
async function getWarehouse(warehouseId, conn = pool) {
  const whId = normalizePositiveInt(warehouseId);
  if (!whId) return null;
  const [rows] = await conn.query(
    'SELECT id, code, name, overselling, saleable, biller_id FROM aura_warehouses WHERE id = ? LIMIT 1',
    [whId]
  );
  return rows[0] || null;
}

/**
 * Single Source of Truth for whether a product enforces stock quantity tracking & overselling controls:
 * - Standard & Combo products track stock by default (unless explicitly track_quantity === 0).
 * - Service & Digital products ONLY track stock when track_quantity === 1
 *   (pure services with track_quantity === 0 bypass stock checks and do NOT deduct stock).
 */
function shouldTrackQuantity(prod) {
  if (!prod) return false;
  const pType = String(prod.type || prod.product_type || 'standard').toLowerCase();
  if (pType === 'service' || pType === 'digital') {
    return Number(prod.track_quantity) === 1;
  }
  return prod.track_quantity === undefined || prod.track_quantity === null
    ? true
    : Number(prod.track_quantity) !== 0;
}

/**
 * Determine whether overselling (negative stock) is allowed for a warehouse.
 * Rules:
 * - Global aura_settings.overselling == 0 => Disallowed everywhere for quantity-tracked products
 * - Global aura_settings.overselling == 1 => Allowed unless warehouse.overselling === 0
 */
async function canOversell(warehouseId, conn = pool) {
  const settings = await getSettings(conn);
  const globalOversell = parseInt(settings.overselling, 10) === 1;
  if (!globalOversell) return false;

  if (warehouseId) {
    const wh = await getWarehouse(warehouseId, conn);
    if (wh && wh.overselling !== null && wh.overselling !== undefined) {
      return parseInt(wh.overselling, 10) === 1;
    }
  }
  return true;
}

/**
 * Resolve unit details and compute base-unit quantity & cost cleanly
 */
async function resolveUnitConversion(conn, {
  productId = null,
  unitId = null,
  unitCode = null,
  quantity = 0,
  baseQuantity = null,
  unitFactor = null,
  unitCost = 0,
  baseUnitCost = null,
}) {
  const parsedUnitId = normalizePositiveInt(unitId);
  let unitObj = null;
  let resolvedUnitId = parsedUnitId;
  let resolvedUnitCode = normalizeStr(unitCode, 50) || 'Unit';

  if (parsedUnitId) {
    const [uRows] = await conn.query('SELECT * FROM aura_units WHERE id = ? LIMIT 1', [parsedUnitId]);
    if (uRows.length > 0) {
      unitObj = uRows[0];
      resolvedUnitCode = unitObj.code || unitObj.name || resolvedUnitCode;
    }
  } else if (productId) {
    const [pRows] = await conn.query(
      `SELECT u.* FROM aura_products p
       JOIN aura_units u ON u.id = COALESCE(p.unit, p.sale_unit)
       WHERE p.id = ? LIMIT 1`,
      [productId]
    );
    if (pRows.length > 0) {
      unitObj = pRows[0];
      resolvedUnitId = unitObj.id;
      resolvedUnitCode = unitObj.code || unitObj.name || resolvedUnitCode;
    }
  }

  const txUnitQty = Math.abs(parseFloat(quantity) || 0);
  let computedBaseQty;
  let computedFactor = 1;

  if (baseQuantity !== null && baseQuantity !== undefined && Number.isFinite(parseFloat(baseQuantity))) {
    computedBaseQty = Math.abs(parseFloat(baseQuantity));
    computedFactor = txUnitQty > EPSILON ? round6(computedBaseQty / txUnitQty) : 1;
  } else if (unitFactor !== null && unitFactor !== undefined && parseFloat(unitFactor) > 0) {
    computedFactor = round6(parseFloat(unitFactor));
    computedBaseQty = round4(txUnitQty * computedFactor);
  } else if (unitObj && unitObj.operator && unitObj.operation_value) {
    computedBaseQty = round4(unitToBaseQty(txUnitQty, unitObj));
    computedFactor = txUnitQty > EPSILON ? round6(computedBaseQty / txUnitQty) : (parseFloat(unitObj.operation_value) || 1);
  } else {
    computedBaseQty = round4(txUnitQty);
    computedFactor = 1;
  }

  const rawUnitCost = Math.max(0, parseFloat(unitCost) || 0);
  let computedBaseCost;
  if (baseUnitCost !== null && baseUnitCost !== undefined && Number.isFinite(parseFloat(baseUnitCost))) {
    computedBaseCost = round4(Math.max(0, parseFloat(baseUnitCost)));
  } else if (unitObj && unitObj.operator && unitObj.operation_value) {
    computedBaseCost = round4(convertToBasePrice(rawUnitCost, unitObj));
  } else if (computedFactor > EPSILON && computedFactor !== 1) {
    computedBaseCost = round4(rawUnitCost / computedFactor);
  } else {
    computedBaseCost = round4(rawUnitCost);
  }

  return {
    unitId: resolvedUnitId,
    unitCode: resolvedUnitCode,
    unitQuantity: round4(txUnitQty),
    baseQuantity: round4(computedBaseQty),
    unitFactor: computedFactor,
    baseUnitCost: computedBaseCost,
    unitObj,
  };
}

/**
 * Resolve rack_id & rack_code (supports explicit rack_id, rack_code, or warehouse default rack)
 */
async function resolveRack(conn, { productId, warehouseId, rackId = null, rackCode = null, fallbackToDefault = false }) {
  let rId = normalizePositiveInt(rackId);
  let rCode = normalizeStr(rackCode, 55);

  if (rId && !rCode) {
    const [rows] = await conn.query('SELECT id, code, name FROM aura_product_rack WHERE id = ? LIMIT 1', [rId]);
    if (rows.length > 0) {
      rCode = rows[0].code || rows[0].name || null;
    }
  } else if (!rId && rCode) {
    const [rows] = await conn.query(
      'SELECT id, code, name FROM aura_product_rack WHERE code = ? OR name = ? LIMIT 1',
      [rCode, rCode]
    );
    if (rows.length > 0) {
      rId = rows[0].id;
      rCode = rows[0].code || rows[0].name || rCode;
    }
  } else if (!rId && !rCode && fallbackToDefault && productId && warehouseId) {
    const [wpRows] = await conn.query(
      'SELECT rack_id, rack FROM aura_warehouses_products WHERE product_id = ? AND warehouse_id = ? LIMIT 1',
      [productId, warehouseId]
    );
    if (wpRows.length > 0) {
      rId = normalizePositiveInt(wpRows[0].rack_id);
      rCode = normalizeStr(wpRows[0].rack, 55);
    }
  }

  return { rackId: rId, rackCode: rCode };
}

/**
 * Fetch product master metadata (with optional FOR UPDATE lock)
 */
async function getProductInfo(conn, productId, lock = false) {
  const pid = normalizePositiveInt(productId);
  if (!pid) return null;
  const sql = `SELECT id, code, name, type, cost, price, unit, sale_unit, purchase_unit, quantity, track_quantity, biller_id
               FROM aura_products WHERE id = ? LIMIT 1${lock ? ' FOR UPDATE' : ''}`;
  const [rows] = await conn.query(sql, [pid]);
  return rows[0] || null;
}

/**
 * Get current live warehouse stock directly from ledger summary (optionally locked)
 */
async function getWarehouseStock(productId, warehouseId, optionId = null, conn = pool, { lock = false } = {}) {
  const pid = normalizePositiveInt(productId);
  const whId = normalizePositiveInt(warehouseId);
  const optId = normalizePositiveInt(optionId);
  if (!pid || !whId) return 0;

  if (optId) {
    const [rows] = await conn.query(
      `SELECT COALESCE(quantity, 0) AS qoh
       FROM aura_warehouses_products_variants
       WHERE product_id = ? AND warehouse_id = ? AND option_id = ?
       LIMIT 1${lock ? ' FOR UPDATE' : ''}`,
      [pid, whId, optId]
    );
    return rows.length > 0 ? round4(rows[0].qoh) : 0;
  }

  const [rows] = await conn.query(
    `SELECT COALESCE(quantity, 0) AS qoh
     FROM aura_warehouses_products
     WHERE product_id = ? AND warehouse_id = ?
     LIMIT 1${lock ? ' FOR UPDATE' : ''}`,
    [pid, whId]
  );
  return rows.length > 0 ? round4(rows[0].qoh) : 0;
}

/**
 * Check if deducting requestedBaseQty is permitted under overselling configuration.
 * Throws ERR_OVERSELLING_BLOCKED (HTTP 400) when blocked.
 */
async function checkOverselling({
  productId,
  warehouseId,
  requestedBaseQty,
  optionId = null,
  productName = '',
  forceAllowOversell = false,
  forceBlockOversell = false,
}, conn = pool) {
  const prod = await getProductInfo(conn, productId, false);
  if (!prod) return false;

  if (forceAllowOversell) return false;

  // Pure untracked service/digital items (track_quantity = 0) never trigger out-of-stock block.
  // Quantity-tracked items (standard, combo, OR service/digital with track_quantity = 1) strictly obey overselling settings!
  if (!shouldTrackQuantity(prod) && !forceBlockOversell) {
    return false;
  }

  const allowed = forceBlockOversell ? false : await canOversell(warehouseId, conn);
  if (allowed) {
    return false;
  }

  const currentQOH = await getWarehouseStock(productId, warehouseId, optionId, conn, { lock: true });
  const reqQty = round4(Math.abs(parseFloat(requestedBaseQty) || 0));
  const remaining = round4(currentQOH - reqQty);

  if (remaining < -EPSILON) {
    const wh = await getWarehouse(warehouseId, conn);
    const whName = wh ? wh.name : `Warehouse #${warehouseId}`;
    const pName = productName || prod.name || `Product #${productId}`;
    const err = new Error(
      `Insufficient inventory for "${pName}" in ${whName}. Available: ${currentQOH}, Requested: ${reqQty}. Overselling is disabled.`
    );
    err.code = 'ERR_OVERSELLING_BLOCKED';
    err.statusCode = 400;
    err.details = {
      product_id: productId,
      warehouse_id: warehouseId,
      option_id: optionId,
      available: currentQOH,
      requested: reqQty,
      remaining,
    };
    throw err;
  }

  return false;
}

/**
 * Recalculate Weighted Average Cost (WAC) on Stock IN (AURA_v1 Site.php parity,
 * including negative-stock recovery: if oldQty < 0 and newQty > 0 => avgCost = incomingCost).
 */
async function updateWeightedAverageCost(conn, { productId, warehouseId, incomingBaseQty, incomingBaseCost, oldWarehouseQty }) {
  const cost = round4(incomingBaseCost);
  if (cost <= 0 || incomingBaseQty <= 0) return cost;

  const [wpRows] = await conn.query(
    'SELECT COALESCE(avg_cost, 0) AS avg_cost FROM aura_warehouses_products WHERE product_id = ? AND warehouse_id = ? LIMIT 1',
    [productId, warehouseId]
  );
  const oldAvgCost = parseFloat(wpRows[0]?.avg_cost || 0);
  const totalQty = round4(oldWarehouseQty + incomingBaseQty);

  let nextAvgCost = cost;
  if (oldWarehouseQty > EPSILON && oldAvgCost > 0 && totalQty > EPSILON) {
    nextAvgCost = round4(((oldWarehouseQty * oldAvgCost) + (incomingBaseQty * cost)) / totalQty);
  } else if (oldWarehouseQty <= EPSILON && totalQty > EPSILON) {
    // Recovering from 0 or negative oversell stock: reset avg_cost to latest purchase cost
    nextAvgCost = cost;
  } else if (oldAvgCost > 0) {
    nextAvgCost = oldAvgCost;
  }

  await conn.query(
    'UPDATE aura_warehouses_products SET avg_cost = ? WHERE product_id = ? AND warehouse_id = ?',
    [nextAvgCost, productId, warehouseId]
  );

  // Sync aura_products.cost if settings.update_cost is enabled or current product cost is 0
  const settings = await getSettings(conn);
  if (parseInt(settings.update_cost, 10) === 1) {
    await conn.query('UPDATE aura_products SET cost = ? WHERE id = ?', [nextAvgCost, productId]);
  } else {
    await conn.query(
      'UPDATE aura_products SET cost = CASE WHEN COALESCE(cost, 0) = 0 THEN ? ELSE cost END WHERE id = ?',
      [nextAvgCost, productId]
    );
  }

  return nextAvgCost;
}

/**
 * Low-level atomic ledger insert into aura_stock_movement.
 * Triggers automatically update aura_stock_balances, aura_warehouses_products,
 * aura_warehouses_products_variants, aura_product_variants, aura_products, and aura_product_serials.
 */
async function insertMovementRow(conn, row) {
  if (!conn) {
    throw new Error('Active DB connection is required for StockLedgerService.insertMovementRow');
  }

  const [res] = await conn.query(
    `INSERT INTO aura_stock_movement (
      date, reference_no, transaction, transaction_id, transaction_item_id,
      warehouse_id, biller_id, product_id, product_type, product_code, product_name,
      real_unit_cost, avg_cost_snapshot, quantity, balance_after, unit_quantity, unit_factor,
      weight, unit_code, unit_id, option_id, rack_id, rack_code,
      batch_no, mfg_date, expiry, serial_no, user_id, actual_date
    ) VALUES (
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, NOW()
    )`,
    [
      normalizeDateTime(row.date),
      normalizeStr(row.reference_no, 100) || 'SYS-MOVE',
      normalizeStr(row.transaction, 50) || TX.ADJUSTMENT,
      parseInt(row.transaction_id, 10) || 0,
      normalizePositiveInt(row.transaction_item_id),
      parseInt(row.warehouse_id, 10),
      normalizePositiveInt(row.biller_id),
      parseInt(row.product_id, 10),
      normalizeStr(row.product_type, 20) || 'standard',
      normalizeStr(row.product_code, 100) || '',
      normalizeStr(row.product_name, 225) || '',
      round4(row.real_unit_cost || 0),
      round4(row.avg_cost_snapshot || row.real_unit_cost || 0),
      round4(row.quantity),
      row.balance_after !== null && row.balance_after !== undefined ? round4(row.balance_after) : null,
      round4(row.unit_quantity !== undefined ? row.unit_quantity : Math.abs(row.quantity)),
      round6(row.unit_factor || 1),
      round4(row.weight || 0),
      normalizeStr(row.unit_code, 50) || 'Unit',
      normalizePositiveInt(row.unit_id),
      normalizePositiveInt(row.option_id),
      normalizePositiveInt(row.rack_id),
      normalizeStr(row.rack_code, 55),
      normalizeStr(row.batch_no, 100),
      normalizeDateOnly(row.mfg_date),
      normalizeDateOnly(row.expiry),
      normalizeStr(row.serial_no, 100),
      normalizePositiveInt(row.user_id) || 1,
    ]
  );

  return res.insertId;
}

/**
 * POST STOCK IN (+)
 * Records positive inventory arrival across all dimensions (warehouse, variant, rack, batch, expiry, serial).
 */
async function postStockIn(conn, payload) {
  if (!conn) throw new Error('Active DB transaction connection is required for postStockIn');

  const productId = normalizePositiveInt(payload.product_id ?? payload.productId);
  const warehouseId = normalizePositiveInt(payload.warehouse_id ?? payload.warehouseId);
  if (!productId || !warehouseId) return { insertedIds: [], baseQuantity: 0 };

  const prod = await getProductInfo(conn, productId, true);
  if (!prod) {
    throw new Error(`Product #${productId} not found for Stock IN`);
  }

  const optionId = normalizePositiveInt(payload.option_id ?? payload.optionId);
  const batchNo = normalizeStr(payload.batch_no ?? payload.batchNo, 100);
  const serialNo = normalizeStr(payload.serial_no ?? payload.serialNo, 100);
  const expiry = normalizeDateOnly(payload.expiry);
  const mfgDate = normalizeDateOnly(payload.mfg_date ?? payload.mfgDate);

  const conv = await resolveUnitConversion(conn, {
    productId,
    unitId: payload.unit_id ?? payload.unitId ?? payload.product_unit_id,
    unitCode: payload.unit_code ?? payload.unitCode ?? payload.product_unit_code,
    quantity: payload.unit_quantity ?? payload.unitQty ?? payload.quantity ?? 0,
    baseQuantity: payload.base_quantity ?? payload.baseQty ?? null,
    unitFactor: payload.unit_factor ?? payload.operation_value ?? null,
    unitCost: payload.unit_cost ?? payload.unitCost ?? payload.real_unit_cost ?? prod.cost ?? 0,
    baseUnitCost: payload.base_unit_cost ?? payload.baseUnitCost ?? null,
  });

  if (conv.baseQuantity <= EPSILON) {
    return { insertedIds: [], baseQuantity: 0 };
  }

  const rack = await resolveRack(conn, {
    productId,
    warehouseId,
    rackId: payload.rack_id ?? payload.rackId,
    rackCode: payload.rack_code ?? payload.rackCode ?? payload.rack,
    fallbackToDefault: false,
  });

  const oldWhQty = await getWarehouseStock(productId, warehouseId, null, conn, { lock: true });
  const nextWhQty = round4(oldWhQty + conv.baseQuantity);
  const effectiveCost = conv.baseUnitCost > 0 ? conv.baseUnitCost : round4(prod.cost || 0);

  // If serial_no is provided on Stock IN, ensure it exists in aura_product_serials
  if (serialNo) {
    const [serRows] = await conn.query(
      'SELECT id FROM aura_product_serials WHERE product_id = ? AND warehouse_id = ? AND serial = ? LIMIT 1',
      [productId, warehouseId, serialNo]
    );
    if (serRows.length === 0) {
      await conn.query(
        `INSERT INTO aura_product_serials (date, product_id, warehouse_id, serial, cost, price, inactive)
         VALUES (CURDATE(), ?, ?, ?, ?, ?, 0)`,
        [productId, warehouseId, serialNo, effectiveCost, parseFloat(prod.price || 0)]
      );
    }
  }

  const movementId = await insertMovementRow(conn, {
    date: payload.date,
    reference_no: payload.reference_no ?? payload.referenceNo,
    transaction: payload.transaction || TX.STOCK_RECEIVED,
    transaction_id: payload.transaction_id ?? payload.transactionId ?? 0,
    transaction_item_id: payload.transaction_item_id ?? payload.transactionItemId ?? null,
    warehouse_id: warehouseId,
    biller_id: payload.biller_id ?? payload.billerId ?? prod.biller_id ?? null,
    product_id: productId,
    product_type: payload.product_type ?? payload.productType ?? prod.type ?? 'standard',
    product_code: payload.product_code ?? payload.productCode ?? prod.code,
    product_name: payload.product_name ?? payload.productName ?? prod.name,
    real_unit_cost: effectiveCost,
    avg_cost_snapshot: effectiveCost,
    quantity: conv.baseQuantity,
    balance_after: nextWhQty,
    unit_quantity: conv.unitQuantity,
    unit_factor: conv.unitFactor,
    weight: Math.abs(parseFloat(payload.weight) || 0),
    unit_code: conv.unitCode,
    unit_id: conv.unitId,
    option_id: optionId,
    rack_id: rack.rackId,
    rack_code: rack.rackCode,
    batch_no: batchNo,
    mfg_date: mfgDate,
    expiry,
    serial_no: serialNo,
    user_id: payload.user_id ?? payload.userId ?? 1,
  });

  // Update WAC after trigger ensures aura_warehouses_products row exists
  if (effectiveCost > 0) {
    await updateWeightedAverageCost(conn, {
      productId,
      warehouseId,
      incomingBaseQty: conv.baseQuantity,
      incomingBaseCost: effectiveCost,
      oldWarehouseQty: oldWhQty,
    });
  }

  return {
    insertedIds: [movementId],
    baseQuantity: conv.baseQuantity,
    unitQuantity: conv.unitQuantity,
    balanceAfter: nextWhQty,
  };
}

/**
 * POST STOCK OUT (-)
 * Dynamic Multi-Dimensional Deduction Engine:
 * - Explodes Combo products into component deductions automatically
 * - Deducts ALL non-combo products (including standard AND service/digital when sold) so
 *   negative overselling works cleanly (0 -> -9)
 * - Enforces global + warehouse overselling rules inside transaction
 * - Automatically allocates across Batch / Expiry (FEFO) / FIFO / LIFO / Rack buckets when available,
 *   and posts any oversell shortfall cleanly to an unallocated negative bucket
 */
async function postStockOut(conn, payload) {
  if (!conn) throw new Error('Active DB transaction connection is required for postStockOut');

  const productId = normalizePositiveInt(payload.product_id ?? payload.productId);
  const warehouseId = normalizePositiveInt(payload.warehouse_id ?? payload.warehouseId);
  if (!productId || !warehouseId) return { insertedIds: [], baseQuantity: 0, allocations: [] };

  const prod = await getProductInfo(conn, productId, true);
  if (!prod) {
    // Non-catalog/manual custom item with invalid product_id
    return { insertedIds: [], baseQuantity: 0, allocations: [] };
  }

  // Pure untracked service/digital items (track_quantity = 0) do not check or deduct inventory on sales/POS
  const txName = String(payload.transaction || TX.SALE);
  const isManualLedgerOp = txName === TX.ADJUSTMENT || txName === TX.STOCK_COUNT || txName === TX.OPENING;
  if (!shouldTrackQuantity(prod) && !isManualLedgerOp) {
    return { insertedIds: [], baseQuantity: 0, allocations: [], skippedUntracked: true };
  }

  const conv = await resolveUnitConversion(conn, {
    productId,
    unitId: payload.unit_id ?? payload.unitId ?? payload.product_unit_id,
    unitCode: payload.unit_code ?? payload.unitCode ?? payload.product_unit_code,
    quantity: payload.unit_quantity ?? payload.unitQty ?? payload.quantity ?? 0,
    baseQuantity: payload.base_quantity ?? payload.baseQty ?? null,
    unitFactor: payload.unit_factor ?? payload.operation_value ?? null,
    unitCost: payload.unit_cost ?? payload.unitCost ?? payload.real_unit_cost ?? prod.cost ?? 0,
    baseUnitCost: payload.base_unit_cost ?? payload.baseUnitCost ?? null,
  });

  if (conv.baseQuantity <= EPSILON) {
    return { insertedIds: [], baseQuantity: 0, allocations: [] };
  }

  // Handle COMBO Product Explosion (matching AURA_v1 Pos_model / Sales_model)
  if (prod.type === 'combo') {
    const [comboItems] = await conn.query(
      `SELECT ci.quantity AS combo_qty, p.id AS child_id, p.code AS child_code,
              p.name AS child_name, p.type AS child_type, p.cost AS child_cost, p.unit AS child_unit
       FROM aura_combo_items ci
       JOIN aura_products p ON p.code = ci.item_code
       WHERE ci.product_id = ?`,
      [productId]
    );

    const allInserted = [];
    const allAllocations = [];
    for (const ci of comboItems) {
      const childBaseQty = round4((parseFloat(ci.combo_qty) || 1) * conv.baseQuantity);
      if (childBaseQty <= EPSILON) continue;
      const childRes = await postStockOut(conn, {
        ...payload,
        product_id: ci.child_id,
        product_code: ci.child_code,
        product_name: ci.child_name,
        product_type: ci.child_type,
        option_id: null,
        unit_id: ci.child_unit || null,
        unit_code: null,
        quantity: childBaseQty,
        base_quantity: childBaseQty,
        unit_factor: 1,
        base_unit_cost: parseFloat(ci.child_cost || 0),
      });
      allInserted.push(...childRes.insertedIds);
      allAllocations.push(...childRes.allocations);
    }

    return {
      insertedIds: allInserted,
      baseQuantity: conv.baseQuantity,
      allocations: allAllocations,
    };
  }

  const optionId = normalizePositiveInt(payload.option_id ?? payload.optionId);
  const explicitBatchNo = normalizeStr(payload.batch_no ?? payload.batchNo, 100);
  const explicitSerialNo = normalizeStr(payload.serial_no ?? payload.serialNo, 100);
  const explicitExpiry = normalizeDateOnly(payload.expiry);
  const explicitRack = await resolveRack(conn, {
    productId,
    warehouseId,
    rackId: payload.rack_id ?? payload.rackId,
    rackCode: payload.rack_code ?? payload.rackCode ?? payload.rack,
    fallbackToDefault: false,
  });

  // 1. Enforce overselling guard (locks warehouse stock row atomically)
  await checkOverselling(
    {
      productId,
      warehouseId,
      requestedBaseQty: conv.baseQuantity,
      optionId,
      productName: payload.product_name ?? payload.productName ?? prod.name,
      forceAllowOversell: Boolean(payload.forceAllowOversell),
      forceBlockOversell: Boolean(payload.forceBlockOversell),
    },
    conn
  );

  // Resolve current warehouse QOH & avg_cost for running balance & cost snapshot
  const currentWhQty = await getWarehouseStock(productId, warehouseId, null, conn, { lock: true });
  const [wpCostRows] = await conn.query(
    'SELECT COALESCE(avg_cost, 0) AS avg_cost, rack_id, rack FROM aura_warehouses_products WHERE product_id = ? AND warehouse_id = ? LIMIT 1',
    [productId, warehouseId]
  );
  const whAvgCost = parseFloat(wpCostRows[0]?.avg_cost || 0);
  const effectiveCost = conv.baseUnitCost > 0
    ? conv.baseUnitCost
    : (whAvgCost > 0 ? round4(whAvgCost) : round4(prod.cost || 0));

  const settings = await getSettings(conn);
  const useFefo = parseInt(settings.product_expiry, 10) === 1 && parseInt(settings.fefo, 10) === 1;
  const useLifo = parseInt(settings.accounting_method, 10) === 1;

  const hasExplicitDim = Boolean(explicitBatchNo || explicitExpiry || explicitRack.rackId || explicitSerialNo);
  const allocations = [];
  let remainingBase = conv.baseQuantity;

  if (hasExplicitDim) {
    // Explicit Batch / Expiry / Rack / Serial targeted deduction
    // First try consuming matching positive stock in that exact dimension; if insufficient and oversell allowed,
    // allow deducting directly into negative on that exact bucket (or spillover if caller opts in)
    allocations.push({
      rackId: explicitRack.rackId,
      rackCode: explicitRack.rackCode,
      batchNo: explicitBatchNo,
      expiry: explicitExpiry,
      serialNo: explicitSerialNo,
      baseQty: remainingBase,
      cost: effectiveCost,
    });
    remainingBase = 0;
  } else {
    // Auto-Allocation across positive dimensional buckets in aura_stock_balances (FEFO / FIFO / LIFO)
    const orderSql = useFefo
      ? 'ORDER BY (expiry IS NULL) ASC, expiry ASC, first_in_date ASC, id ASC'
      : (useLifo
        ? 'ORDER BY first_in_date DESC, id DESC'
        : 'ORDER BY first_in_date ASC, id ASC');

    const [buckets] = await conn.query(
      `SELECT id, rack_id, rack_code, batch_no, expiry, serial_no, quantity, avg_cost
       FROM aura_stock_balances
       WHERE product_id = ? AND warehouse_id = ?
         AND (option_id <=> ?)
         AND quantity > 0
         AND (batch_no IS NOT NULL OR expiry IS NOT NULL OR rack_id IS NOT NULL OR serial_no IS NOT NULL)
       ${orderSql}
       FOR UPDATE`,
      [productId, warehouseId, optionId]
    );

    for (const b of buckets) {
      if (remainingBase <= EPSILON) break;
      const avail = round4(b.quantity);
      if (avail <= EPSILON) continue;
      const take = round4(Math.min(avail, remainingBase));
      allocations.push({
        rackId: normalizePositiveInt(b.rack_id),
        rackCode: normalizeStr(b.rack_code, 55),
        batchNo: normalizeStr(b.batch_no, 100),
        expiry: normalizeDateOnly(b.expiry),
        serialNo: normalizeStr(b.serial_no, 100),
        baseQty: take,
        cost: parseFloat(b.avg_cost) > 0 ? round4(b.avg_cost) : effectiveCost,
      });
      remainingBase = round4(remainingBase - take);
    }

    // Any remaining quantity (including 100% of an oversell when QOH <= 0!) goes into the base/unallocated warehouse bucket
    // so total QOH goes cleanly negative (e.g., 0 -> -9) without polluting closed batches/expiries!
    if (remainingBase > EPSILON) {
      allocations.push({
        rackId: null,
        rackCode: null,
        batchNo: null,
        expiry: null,
        serialNo: null,
        baseQty: remainingBase,
        cost: effectiveCost,
      });
      remainingBase = 0;
    }
  }

  const insertedIds = [];
  let runningWhBalance = currentWhQty;
  const totalWeight = Math.abs(parseFloat(payload.weight) || 0);

  for (const alloc of allocations) {
    runningWhBalance = round4(runningWhBalance - alloc.baseQty);
    const allocUnitQty = conv.unitFactor > EPSILON
      ? round4(alloc.baseQty / conv.unitFactor)
      : alloc.baseQty;
    const allocWeight = conv.baseQuantity > EPSILON
      ? round4((totalWeight * alloc.baseQty) / conv.baseQuantity)
      : 0;

    const moveId = await insertMovementRow(conn, {
      date: payload.date,
      reference_no: payload.reference_no ?? payload.referenceNo,
      transaction: payload.transaction || TX.SALE,
      transaction_id: payload.transaction_id ?? payload.transactionId ?? 0,
      transaction_item_id: payload.transaction_item_id ?? payload.transactionItemId ?? null,
      warehouse_id: warehouseId,
      biller_id: payload.biller_id ?? payload.billerId ?? prod.biller_id ?? null,
      product_id: productId,
      product_type: payload.product_type ?? payload.productType ?? prod.type ?? 'standard',
      product_code: payload.product_code ?? payload.productCode ?? prod.code,
      product_name: payload.product_name ?? payload.productName ?? prod.name,
      real_unit_cost: alloc.cost,
      avg_cost_snapshot: alloc.cost,
      quantity: -Math.abs(alloc.baseQty),
      balance_after: runningWhBalance,
      unit_quantity: allocUnitQty,
      unit_factor: conv.unitFactor,
      weight: allocWeight > 0 ? -allocWeight : 0,
      unit_code: conv.unitCode,
      unit_id: conv.unitId,
      option_id: optionId,
      rack_id: alloc.rackId,
      rack_code: alloc.rackCode,
      batch_no: alloc.batchNo,
      expiry: alloc.expiry,
      serial_no: alloc.serialNo,
      user_id: payload.user_id ?? payload.userId ?? 1,
    });

    insertedIds.push(moveId);
  }

  return {
    insertedIds,
    baseQuantity: conv.baseQuantity,
    unitQuantity: conv.unitQuantity,
    balanceAfter: runningWhBalance,
    allocations,
  };
}

/**
 * Post a signed stock delta directly (routes >0 to postStockIn and <0 to postStockOut).
 * Used by Quantity Adjustments, Stock Counts, and Reconciliations.
 */
async function postStockDelta(conn, payload) {
  const signedQty = parseFloat(payload.signed_quantity ?? payload.delta ?? payload.quantity ?? 0);
  if (!Number.isFinite(signedQty) || Math.abs(signedQty) <= EPSILON) {
    return { insertedIds: [], baseQuantity: 0 };
  }
  if (signedQty > 0) {
    return postStockIn(conn, { ...payload, quantity: signedQty });
  }
  return postStockOut(conn, { ...payload, quantity: Math.abs(signedQty) });
}

/**
 * Set a product's warehouse (or variant) stock to an exact target quantity via a ledger movement
 * instead of overwriting aura_products / aura_warehouses_products directly!
 */
async function setTargetStockViaLedger(conn, {
  productId,
  warehouseId,
  optionId = null,
  rackId = null,
  rackCode = null,
  batchNo = null,
  expiry = null,
  targetQuantity,
  unitCost = 0,
  referenceNo = null,
  transaction = TX.OPENING,
  transactionId = 0,
  userId = 1,
}) {
  const pid = normalizePositiveInt(productId);
  const whId = normalizePositiveInt(warehouseId);
  const optId = normalizePositiveInt(optionId);
  if (!pid || !whId) return { delta: 0, insertedIds: [] };

  const currentQty = await getWarehouseStock(pid, whId, optId, conn, { lock: true });
  const target = round4(parseFloat(targetQuantity) || 0);
  const delta = round4(target - currentQty);

  if (Math.abs(delta) <= EPSILON) {
    return { delta: 0, insertedIds: [], balanceAfter: currentQty };
  }

  const ref = referenceNo || `SYNC-${pid}-${whId}-${Date.now().toString().slice(-4)}`;
  if (delta > 0) {
    const res = await postStockIn(conn, {
      product_id: pid,
      warehouse_id: whId,
      option_id: optId,
      rack_id: rackId,
      rack_code: rackCode,
      batch_no: batchNo,
      expiry,
      quantity: delta,
      base_quantity: delta,
      unit_cost: unitCost,
      reference_no: ref,
      transaction,
      transaction_id: transactionId,
      user_id: userId,
    });
    return { delta, ...res };
  }

  const res = await postStockOut(conn, {
    product_id: pid,
    warehouse_id: whId,
    option_id: optId,
    rack_id: rackId,
    rack_code: rackCode,
    batch_no: batchNo,
    expiry,
    quantity: Math.abs(delta),
    base_quantity: Math.abs(delta),
    unit_cost: unitCost,
    reference_no: ref,
    transaction,
    transaction_id: transactionId,
    user_id: userId,
    forceAllowOversell: true,
  });
  return { delta, ...res };
}

/**
 * Delete all stock movements belonging to a specific transaction (supports string or array of transaction names).
 * MySQL `deleteStock` trigger automatically recalculates all 6 summary tables deterministically!
 */
async function deleteTransactionMovements(conn, transactions, transactionId) {
  if (!conn) throw new Error('Active DB connection is required for deleteTransactionMovements');
  const txList = Array.isArray(transactions) ? transactions : [transactions];
  if (txList.length === 0) return 0;

  const placeholders = txList.map(() => '?').join(', ');
  const [res] = await conn.query(
    `DELETE FROM aura_stock_movement WHERE transaction IN (${placeholders}) AND transaction_id = ?`,
    [...txList, parseInt(transactionId, 10)]
  );
  return res.affectedRows || 0;
}

/**
 * Query live dimensional stock balances (by Warehouse, Variant, Rack, Batch, Expiry, Serial)
 */
async function getDimensionalBalances({
  productId = null,
  warehouseId = null,
  optionId = null,
  rackId = null,
  batchNo = null,
  expiryStatus = 'all', // 'all' | 'expired' | 'expiring_soon' | 'valid'
  includeZero = false,
  page = 1,
  limit = 100,
} = {}, conn = pool) {
  const conditions = ['1=1'];
  const params = [];

  if (productId) {
    conditions.push('sb.product_id = ?');
    params.push(parseInt(productId, 10));
  }
  if (warehouseId && warehouseId !== 'all') {
    conditions.push('sb.warehouse_id = ?');
    params.push(parseInt(warehouseId, 10));
  }
  if (optionId) {
    conditions.push('sb.option_id = ?');
    params.push(parseInt(optionId, 10));
  }
  if (rackId && rackId !== 'all') {
    conditions.push('sb.rack_id = ?');
    params.push(parseInt(rackId, 10));
  }
  if (batchNo && String(batchNo).trim()) {
    conditions.push('sb.batch_no LIKE ?');
    params.push(`%${String(batchNo).trim()}%`);
  }
  if (!includeZero) {
    conditions.push('ABS(sb.quantity) > 0.0001');
  }
  if (expiryStatus === 'expired') {
    conditions.push('sb.expiry IS NOT NULL AND sb.expiry < CURDATE()');
  } else if (expiryStatus === 'expiring_soon') {
    conditions.push('sb.expiry IS NOT NULL AND sb.expiry >= CURDATE() AND sb.expiry <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)');
  } else if (expiryStatus === 'valid') {
    conditions.push('(sb.expiry IS NULL OR sb.expiry > DATE_ADD(CURDATE(), INTERVAL 30 DAY))');
  }

  const whereSql = conditions.join(' AND ');
  const numLimit = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 500);
  const numPage = Math.max(parseInt(page, 10) || 1, 1);
  const offset = (numPage - 1) * numLimit;

  const [[countRow]] = await conn.query(
    `SELECT COUNT(*) AS total FROM aura_stock_balances sb WHERE ${whereSql}`,
    params
  );

  const [rows] = await conn.query(
    `SELECT sb.*,
            p.code AS product_code,
            p.name AS product_name,
            p.type AS product_type,
            w.code AS warehouse_code,
            w.name AS warehouse_name,
            pv.name AS variant_name,
            pv.sku AS variant_sku,
            COALESCE(pr.name, sb.rack_code) AS rack_name,
            DATEDIFF(sb.expiry, CURDATE()) AS days_until_expiry
     FROM aura_stock_balances sb
     JOIN aura_products p ON p.id = sb.product_id
     JOIN aura_warehouses w ON w.id = sb.warehouse_id
     LEFT JOIN aura_product_variants pv ON pv.id = sb.option_id
     LEFT JOIN aura_product_rack pr ON pr.id = sb.rack_id
     WHERE ${whereSql}
     ORDER BY sb.warehouse_id ASC, (sb.expiry IS NULL) ASC, sb.expiry ASC, sb.product_id ASC, sb.id ASC
     LIMIT ? OFFSET ?`,
    [...params, numLimit, offset]
  );

  return {
    balances: rows.map((r) => ({
      ...r,
      quantity: round4(r.quantity),
      weight: round4(r.weight),
      avg_cost: round4(r.avg_cost),
      expiry: normalizeDateOnly(r.expiry),
      mfg_date: normalizeDateOnly(r.mfg_date),
      is_negative: Number(r.quantity) < 0,
      expiry_status: !r.expiry
        ? 'none'
        : (r.days_until_expiry < 0 ? 'expired' : (r.days_until_expiry <= 30 ? 'expiring_soon' : 'valid')),
    })),
    total: countRow?.total || 0,
    page: numPage,
    limit: numLimit,
  };
}

/**
 * Audit stock integrity across all 6 tables vs aura_stock_movement
 */
async function getStockHealthAudit(conn = pool) {
  const [[pDrift]] = await conn.query(`
    SELECT COUNT(*) AS total_products,
           SUM(CASE WHEN ABS(p.quantity - COALESCE(sm.sq, 0)) > 0.0001 THEN 1 ELSE 0 END) AS drifted_products
    FROM aura_products p
    LEFT JOIN (SELECT product_id, SUM(quantity) AS sq FROM aura_stock_movement GROUP BY product_id) sm ON sm.product_id = p.id
  `);

  const [[wpDrift]] = await conn.query(`
    SELECT COUNT(*) AS total_warehouse_rows,
           SUM(CASE WHEN ABS(wp.quantity - COALESCE(sm.sq, 0)) > 0.0001 THEN 1 ELSE 0 END) AS drifted_warehouse_rows
    FROM aura_warehouses_products wp
    LEFT JOIN (SELECT product_id, warehouse_id, SUM(quantity) AS sq FROM aura_stock_movement GROUP BY product_id, warehouse_id) sm
      ON sm.product_id = wp.product_id AND sm.warehouse_id = wp.warehouse_id
  `);

  const [[sbDrift]] = await conn.query(`
    SELECT COUNT(*) AS total_buckets,
           SUM(CASE WHEN quantity < 0 THEN 1 ELSE 0 END) AS negative_buckets,
           SUM(CASE WHEN expiry IS NOT NULL AND expiry < CURDATE() AND quantity > 0 THEN 1 ELSE 0 END) AS expired_buckets
    FROM aura_stock_balances
  `);

  const [[varDrift]] = await conn.query(`
    SELECT COUNT(*) AS total_variants,
           SUM(CASE WHEN ABS(pv.quantity - COALESCE(sm.sq, 0)) > 0.0001 THEN 1 ELSE 0 END) AS drifted_variants
    FROM aura_product_variants pv
    LEFT JOIN (SELECT product_id, option_id, SUM(quantity) AS sq FROM aura_stock_movement WHERE option_id IS NOT NULL GROUP BY product_id, option_id) sm
      ON sm.product_id = pv.product_id AND sm.option_id = pv.id
  `);

  const healthy =
    Number(pDrift.drifted_products || 0) === 0 &&
    Number(wpDrift.drifted_warehouse_rows || 0) === 0 &&
    Number(varDrift.drifted_variants || 0) === 0;

  return {
    healthy,
    products: pDrift,
    warehouses_products: wpDrift,
    variants: varDrift,
    stock_balances: sbDrift,
    checked_at: new Date().toISOString(),
  };
}

/**
 * Rebuild all materialized summary tables deterministically from aura_stock_movement
 */
async function rebuildAllBalancesFromLedger(connection = null) {
  const conn = connection || (await pool.getConnection());
  const manageTx = !connection;
  try {
    if (manageTx) await conn.beginTransaction();

    await conn.query('DELETE FROM aura_stock_balances');
    await conn.query(`
      INSERT INTO aura_stock_balances (
        bucket_key, product_id, warehouse_id, option_id, rack_id, rack_code,
        batch_no, mfg_date, expiry, serial_no,
        quantity, weight, avg_cost, first_in_date, last_movement_id
      )
      SELECT
        CONCAT_WS('|',
          sm.product_id, sm.warehouse_id, IFNULL(sm.option_id, 0), IFNULL(sm.rack_id, 0),
          IFNULL(sm.batch_no, ''), IFNULL(DATE_FORMAT(sm.expiry, '%Y-%m-%d'), ''), IFNULL(sm.serial_no, '')
        ) AS bucket_key,
        sm.product_id, sm.warehouse_id, sm.option_id, sm.rack_id, MAX(sm.rack_code),
        sm.batch_no, MAX(sm.mfg_date), sm.expiry, sm.serial_no,
        COALESCE(SUM(sm.quantity), 0), COALESCE(SUM(COALESCE(sm.weight, 0)), 0),
        COALESCE(AVG(CASE WHEN sm.real_unit_cost > 0 THEN sm.real_unit_cost ELSE NULL END), 0),
        MIN(CASE WHEN sm.quantity > 0 THEN sm.date ELSE NULL END),
        MAX(sm.id)
      FROM aura_stock_movement sm
      WHERE sm.product_id IS NOT NULL AND sm.product_id > 0
        AND sm.warehouse_id IS NOT NULL AND sm.warehouse_id > 0
      GROUP BY sm.product_id, sm.warehouse_id, sm.option_id, sm.rack_id, sm.batch_no, sm.expiry, sm.serial_no
    `);

    await conn.query(`
      UPDATE aura_warehouses_products wp
      LEFT JOIN (
        SELECT product_id, warehouse_id, COALESCE(SUM(quantity), 0) AS qty, COALESCE(SUM(COALESCE(weight, 0)), 0) AS wt
        FROM aura_stock_movement
        WHERE product_id IS NOT NULL AND warehouse_id IS NOT NULL
        GROUP BY product_id, warehouse_id
      ) sm ON sm.product_id = wp.product_id AND sm.warehouse_id = wp.warehouse_id
      SET wp.quantity = COALESCE(sm.qty, 0), wp.weight = COALESCE(sm.wt, 0)
    `);

    await conn.query(`
      INSERT INTO aura_warehouses_products (product_id, warehouse_id, quantity, weight)
      SELECT sm.product_id, sm.warehouse_id, COALESCE(SUM(sm.quantity), 0), COALESCE(SUM(COALESCE(sm.weight, 0)), 0)
      FROM aura_stock_movement sm
      LEFT JOIN aura_warehouses_products wp ON wp.product_id = sm.product_id AND wp.warehouse_id = sm.warehouse_id
      WHERE sm.product_id IS NOT NULL AND sm.product_id > 0
        AND sm.warehouse_id IS NOT NULL AND sm.warehouse_id > 0
        AND wp.id IS NULL
      GROUP BY sm.product_id, sm.warehouse_id
    `);

    await conn.query(`
      UPDATE aura_warehouses_products_variants wpv
      LEFT JOIN (
        SELECT product_id, warehouse_id, option_id, COALESCE(SUM(quantity), 0) AS qty, COALESCE(SUM(COALESCE(weight, 0)), 0) AS wt
        FROM aura_stock_movement
        WHERE option_id IS NOT NULL AND option_id > 0
        GROUP BY product_id, warehouse_id, option_id
      ) sm ON sm.product_id = wpv.product_id AND sm.warehouse_id = wpv.warehouse_id AND sm.option_id = wpv.option_id
      SET wpv.quantity = COALESCE(sm.qty, 0), wpv.weight = COALESCE(sm.wt, 0)
    `);

    await conn.query(`
      UPDATE aura_product_variants pv
      LEFT JOIN (
        SELECT product_id, option_id, COALESCE(SUM(quantity), 0) AS qty
        FROM aura_stock_movement
        WHERE option_id IS NOT NULL AND option_id > 0
        GROUP BY product_id, option_id
      ) sm ON sm.product_id = pv.product_id AND sm.option_id = pv.id
      SET pv.quantity = COALESCE(sm.qty, 0)
    `);

    await conn.query(`
      UPDATE aura_products p
      LEFT JOIN (
        SELECT product_id, COALESCE(SUM(quantity), 0) AS qty, COALESCE(SUM(COALESCE(weight, 0)), 0) AS wt
        FROM aura_stock_movement
        WHERE product_id IS NOT NULL AND product_id > 0
        GROUP BY product_id
      ) sm ON sm.product_id = p.id
      SET p.quantity = COALESCE(sm.qty, 0), p.weight = COALESCE(sm.wt, 0)
    `);

    if (manageTx) await conn.commit();
    return getStockHealthAudit(conn);
  } catch (err) {
    if (manageTx) await conn.rollback();
    throw err;
  } finally {
    if (manageTx) conn.release();
  }
}

module.exports = {
  TX,
  round4,
  round6,
  normalizePositiveInt,
  normalizeStr,
  normalizeDateOnly,
  normalizeDateTime,
  unitToBaseQty,
  baseToUnitQty,
  convertToBasePrice,
  convertFromBasePrice,
  getSettings,
  getWarehouse,
  shouldTrackQuantity,
  canOversell,
  resolveUnitConversion,
  resolveRack,
  getProductInfo,
  getWarehouseStock,
  checkOverselling,
  insertMovementRow,
  postStockIn,
  postStockOut,
  postStockDelta,
  setTargetStockViaLedger,
  deleteTransactionMovements,
  getDimensionalBalances,
  getStockHealthAudit,
  rebuildAllBalancesFromLedger,
};
