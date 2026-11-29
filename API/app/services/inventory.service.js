/**
 * CENTRAL INVENTORY & STOCK MOVEMENT SERVICE (Compatibility Facade -> StockLedgerService v2)
 * ==========================================================================================
 * Delegates all ledger, overselling, unit conversion, and multi-dimensional operations
 * to the unified StockLedgerService (Single Source of Truth: aura_stock_movement).
 */

const { pool } = require('../config/dbPool');
const StockLedger = require('./stockLedger.service');

async function getProductUnit(productId, unitId, connection = null) {
  const conn = connection || pool;
  if (unitId) {
    const [units] = await conn.query('SELECT * FROM aura_units WHERE id = ? LIMIT 1', [unitId]);
    if (units.length > 0) return units[0];
  }
  if (productId) {
    const [pUnits] = await conn.query(
      `SELECT u.* FROM aura_products p
       JOIN aura_units u ON u.id = COALESCE(p.unit, p.sale_unit)
       WHERE p.id = ? LIMIT 1`,
      [productId]
    );
    if (pUnits.length > 0) return pUnits[0];
  }
  return { id: 1, code: 'Unit', name: 'Unit', operator: '*', operation_value: 1 };
}

async function getProductStock(productId, connection = null) {
  const conn = connection || pool;
  const [rows] = await conn.query(
    'SELECT COALESCE(quantity, 0) AS qoh, type, name, code, track_quantity FROM aura_products WHERE id = ? LIMIT 1',
    [productId]
  );
  return rows[0] || { qoh: 0, type: 'standard', name: '', code: '', track_quantity: 1 };
}

/**
 * Legacy-compatible recordStockMovement wrapper -> routes to StockLedgerService.postStockIn / postStockOut
 */
async function recordStockMovement(data, connection) {
  if (!connection) {
    throw new Error('Active database connection is required for recordStockMovement transaction atomicity');
  }
  const signedQty = parseFloat(data.quantity) || 0;
  if (signedQty >= 0) {
    const res = await StockLedger.postStockIn(connection, {
      ...data,
      base_quantity: signedQty,
      quantity: data.unit_quantity !== undefined ? Math.abs(parseFloat(data.unit_quantity) || signedQty) : signedQty,
    });
    return res.insertedIds[0] || 0;
  }
  const res = await StockLedger.postStockOut(connection, {
    ...data,
    base_quantity: Math.abs(signedQty),
    quantity: data.unit_quantity !== undefined ? Math.abs(parseFloat(data.unit_quantity) || Math.abs(signedQty)) : Math.abs(signedQty),
    forceAllowOversell: Boolean(data.forceAllowOversell),
  });
  return res.insertedIds[0] || 0;
}

async function deleteStockMovement(transaction, transactionId, connection) {
  return StockLedger.deleteTransactionMovements(connection, transaction, transactionId);
}

async function syncMissingOpeningStock(connection = null) {
  const conn = connection || pool;
  const [missing] = await conn.query(`
    SELECT wp.product_id, wp.warehouse_id, wp.quantity, p.code, p.name, p.cost, p.type, p.unit
    FROM aura_warehouses_products wp
    JOIN aura_products p ON p.id = wp.product_id
    LEFT JOIN aura_stock_movement sm ON sm.product_id = wp.product_id AND sm.warehouse_id = wp.warehouse_id
    WHERE sm.id IS NULL AND ABS(wp.quantity) > 0.0001
  `);

  let seededCount = 0;
  for (const m of missing) {
    await StockLedger.postStockDelta(conn, {
      date: new Date(),
      reference_no: 'OPENING-SYNC',
      transaction: StockLedger.TX.OPENING,
      transaction_id: 0,
      warehouse_id: m.warehouse_id,
      product_id: m.product_id,
      product_type: m.type || 'standard',
      product_code: m.code,
      product_name: m.name,
      base_unit_cost: parseFloat(m.cost || 0),
      signed_quantity: parseFloat(m.quantity),
      base_quantity: Math.abs(parseFloat(m.quantity)),
      unit_id: m.unit || 1,
      user_id: 1,
      forceAllowOversell: true,
    });
    seededCount++;
  }
  return seededCount;
}

module.exports = {
  ...StockLedger,
  getProductUnit,
  getProductStock,
  recordStockMovement,
  deleteStockMovement,
  syncMissingOpeningStock,
};
