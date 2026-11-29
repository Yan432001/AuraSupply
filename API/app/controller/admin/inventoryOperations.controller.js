const InventoryModel = require('../../models/admins/inventory.model');
const { sendSuccess, sendError, sendPaginated } = require('../../config/utill/response');

/**
 * POST /api/admin/inventory/receive
 * Receive stock into warehouse for product or variant
 */
exports.receiveStock = async (req, res) => {
  try {
    const {
      product_id, option_id, warehouse_id, quantity, unit_cost,
      unit_id, unit_code, rack_id, rack_code, batch_no, mfg_date, expiry, serial_no,
      reference_no, note
    } = req.body;
    const userId = req.user_id || req.user?.id || 1;

    if (!product_id) return sendError(res, 'Product ID is required', 400);
    if (!quantity || parseFloat(quantity) <= 0) return sendError(res, 'Valid quantity greater than 0 is required', 400);

    const result = await InventoryModel.receiveStock({
      product_id: parseInt(product_id),
      option_id: option_id ? parseInt(option_id) : null,
      warehouse_id: parseInt(warehouse_id) || 1,
      quantity: parseFloat(quantity),
      unit_cost: parseFloat(unit_cost) || 0,
      unit_id: unit_id ? parseInt(unit_id) : null,
      unit_code: unit_code || null,
      rack_id: rack_id ? parseInt(rack_id) : null,
      rack_code: rack_code || null,
      batch_no: batch_no || null,
      mfg_date: mfg_date || null,
      expiry: expiry || null,
      serial_no: serial_no || null,
      reference_no,
      note,
      user_id: userId
    });

    return sendSuccess(res, result, 'Stock received successfully', null, 201);
  } catch (err) {
    return sendError(res, err.message || 'Failed to receive stock', err.statusCode || 400);
  }
};

/**
 * POST /api/admin/inventory/issue
 * Issue / consume stock out of warehouse
 */
exports.issueStock = async (req, res) => {
  try {
    const {
      product_id, option_id, warehouse_id, quantity,
      unit_id, unit_code, rack_id, rack_code, batch_no, expiry, serial_no,
      reason, reference_no
    } = req.body;
    const userId = req.user_id || req.user?.id || 1;

    if (!product_id) return sendError(res, 'Product ID is required', 400);
    if (!quantity || parseFloat(quantity) <= 0) return sendError(res, 'Valid quantity greater than 0 is required', 400);

    const result = await InventoryModel.issueStock({
      product_id: parseInt(product_id),
      option_id: option_id ? parseInt(option_id) : null,
      warehouse_id: parseInt(warehouse_id) || 1,
      quantity: parseFloat(quantity),
      unit_id: unit_id ? parseInt(unit_id) : null,
      unit_code: unit_code || null,
      rack_id: rack_id ? parseInt(rack_id) : null,
      rack_code: rack_code || null,
      batch_no: batch_no || null,
      expiry: expiry || null,
      serial_no: serial_no || null,
      reason,
      reference_no,
      user_id: userId
    });

    return sendSuccess(res, result, 'Stock issued successfully');
  } catch (err) {
    return sendError(res, err.message || 'Failed to issue stock', err.statusCode || 400);
  }
};

/**
 * POST /api/admin/inventory/adjust
 * Adjust stock balance with reason and audit history
 */
exports.adjustStock = async (req, res) => {
  try {
    const {
      product_id, option_id, warehouse_id, type = 'addition', quantity,
      unit_id, unit_code, rack_id, rack_code, batch_no, expiry, serial_no,
      reason, reference_no
    } = req.body;
    const userId = req.user_id || req.user?.id || 1;

    if (!product_id) return sendError(res, 'Product ID is required', 400);
    if (!quantity || parseFloat(quantity) <= 0) return sendError(res, 'Quantity must be greater than 0', 400);

    const result = await InventoryModel.adjustStock({
      product_id: parseInt(product_id),
      option_id: option_id ? parseInt(option_id) : null,
      warehouse_id: parseInt(warehouse_id) || 1,
      type: type === 'subtraction' ? 'subtraction' : 'addition',
      quantity: parseFloat(quantity),
      unit_id: unit_id ? parseInt(unit_id) : null,
      unit_code: unit_code || null,
      rack_id: rack_id ? parseInt(rack_id) : null,
      rack_code: rack_code || null,
      batch_no: batch_no || null,
      expiry: expiry || null,
      serial_no: serial_no || null,
      reason: reason || 'Inventory audit adjustment',
      reference_no,
      user_id: userId
    });

    return sendSuccess(res, result, 'Stock adjusted successfully');
  } catch (err) {
    return sendError(res, err.message || 'Failed to adjust stock', err.statusCode || 400);
  }
};

/**
 * POST /api/admin/inventory/transfer
 * Transfer stock between warehouses (with negative stock prevention and dual audit moves)
 */
exports.transferStock = async (req, res) => {
  try {
    const { from_warehouse_id, to_warehouse_id, items, note } = req.body;
    const userId = req.user_id || req.user?.id || 1;

    if (!from_warehouse_id || !to_warehouse_id) {
      return sendError(res, 'Source and destination warehouses are required', 400);
    }
    if (!Array.isArray(items) || items.length === 0) {
      return sendError(res, 'At least one item must be included in the transfer', 400);
    }

    const result = await InventoryModel.transferStock({
      from_warehouse_id: parseInt(from_warehouse_id),
      to_warehouse_id: parseInt(to_warehouse_id),
      items,
      note,
      user_id: userId
    });

    return sendSuccess(res, result, 'Stock transfer completed successfully', null, 201);
  } catch (err) {
    return sendError(res, err.message || 'Failed to transfer stock', 400);
  }
};

/**
 * GET /api/admin/inventory/warehouse-stock
 * Warehouse stock balances overview
 */
exports.getWarehouseStock = async (req, res) => {
  try {
    const { warehouse_id } = req.query;
    const data = await InventoryModel.getWarehouseStockOverview(warehouse_id);
    return sendSuccess(res, data, 'Warehouse stock overview fetched successfully');
  } catch (err) {
    return sendError(res, 'Failed to fetch warehouse stock', 500, err.message);
  }
};

/**
 * GET /api/admin/inventory/movements
 * Stock movement audit trail
 */
exports.getStockMovements = async (req, res) => {
  try {
    const {
      product_id,
      warehouse_id,
      transaction,
      batch_no = null,
      rack_id = null,
      serial_no = null,
      expiry_status = null,
      search = '',
      start_date = null,
      end_date = null,
      page = 1,
      limit = 50
    } = req.query;
    const data = await InventoryModel.getStockMovements({
      product_id: product_id ? parseInt(product_id, 10) : null,
      warehouse_id: warehouse_id || null,
      transaction: transaction || null,
      batch_no: batch_no || null,
      rack_id: rack_id || null,
      serial_no: serial_no || null,
      expiry_status: expiry_status || null,
      search: search || '',
      start_date: start_date || null,
      end_date: end_date || null,
      page: parseInt(page, 10) || 1,
      limit: parseInt(limit, 10) || 50
    });

    return sendPaginated(res, data.movements, data.total, data.page, data.limit, 'Stock movements retrieved');
  } catch (err) {
    return sendError(res, 'Failed to fetch stock movements', 500, err.message);
  }
};

/**
 * GET /api/admin/inventory/overselling-config
 * Retrieve global and warehouse-level overselling configurations
 */
exports.getOversellingConfig = async (req, res) => {
  try {
    const inventoryService = require('../../services/inventory.service');
    const settings = await inventoryService.getSettings();
    const db = require('../../config/utill/connection');
    const [warehouses] = await db.query(
      'SELECT id, code, name, overselling, saleable FROM aura_warehouses ORDER BY name ASC'
    );

    return sendSuccess(res, {
      global_overselling: parseInt(settings.overselling, 10) === 1,
      default_warehouse: settings.default_warehouse,
      accounting_method: settings.accounting_method,
      warehouses: warehouses.map(w => ({
        id: w.id,
        code: w.code,
        name: w.name,
        overselling: w.overselling !== null ? parseInt(w.overselling, 10) === 1 : null,
        effective_overselling: (parseInt(settings.overselling, 10) === 1) && (w.overselling !== 0),
        saleable: w.saleable !== null ? parseInt(w.saleable, 10) === 1 : true
      }))
    }, 'Overselling configuration retrieved');
  } catch (err) {
    return sendError(res, err.message || 'Failed to fetch overselling config', 500);
  }
};

/**
 * PUT /api/admin/inventory/overselling-config
 * Update global and warehouse-level overselling toggles
 */
exports.updateOversellingConfig = async (req, res) => {
  try {
    const { global_overselling, warehouse_configs } = req.body;
    const db = require('../../config/utill/connection');

    if (global_overselling !== undefined) {
      await db.query(
        'UPDATE aura_settings SET overselling = ? WHERE setting_id = 1',
        [global_overselling ? 1 : 0]
      );
    }

    if (Array.isArray(warehouse_configs)) {
      for (const wc of warehouse_configs) {
        if (wc.id) {
          const val = wc.overselling === null || wc.overselling === undefined ? null : (wc.overselling ? 1 : 0);
          await db.query(
            'UPDATE aura_warehouses SET overselling = ? WHERE id = ?',
            [val, wc.id]
          );
        }
      }
    }

    return sendSuccess(res, null, 'Overselling configuration updated successfully');
  } catch (err) {
    return sendError(res, err.message || 'Failed to update overselling config', 500);
  }
};

/**
 * POST /api/admin/inventory/sync-opening-stock
 * Ensure every warehouse product has backing stock_movement rows
 */
exports.syncOpeningStock = async (req, res) => {
  try {
    const inventoryService = require('../../services/inventory.service');
    const count = await inventoryService.syncMissingOpeningStock();
    return sendSuccess(res, { synced_records: count }, `Successfully synchronized ${count} opening stock movements`);
  } catch (err) {
    return sendError(res, err.message || 'Failed to sync opening stock', 500);
  }
};

/**
 * POST /api/admin/inventory/check-availability
 * Check if a product can be sold/issued from warehouse given current stock and overselling rules
 */
exports.checkStockAvailability = async (req, res) => {
  try {
    const { product_id, warehouse_id, quantity, option_id, unit_id } = req.body;
    const inventoryService = require('../../services/inventory.service');

    if (!product_id || !warehouse_id) {
      return sendError(res, 'Product ID and Warehouse ID are required', 400);
    }

    const unit = await inventoryService.getProductUnit(product_id, unit_id);
    const requestedBaseQty = inventoryService.unitToBaseQty(quantity || 1, unit);
    const currentQOH = await inventoryService.getWarehouseStock(product_id, warehouse_id, option_id);
    const canOversellStock = await inventoryService.canOversell(warehouse_id);

    const willOversell = (currentQOH - requestedBaseQty) < 0;
    const isAllowed = canOversellStock || !willOversell;

    return sendSuccess(res, {
      product_id,
      warehouse_id,
      current_qoh: currentQOH,
      requested_unit_qty: parseFloat(quantity) || 1,
      requested_base_qty: requestedBaseQty,
      remaining_qoh: currentQOH - requestedBaseQty,
      can_oversell: canOversellStock,
      is_allowed: isAllowed,
      unit_info: {
        code: unit.code,
        operator: unit.operator,
        operation_value: unit.operation_value
      }
    }, 'Stock availability calculated');
  } catch (err) {
    return sendError(res, err.message || 'Failed to check stock availability', 500);
  }
};

/**
 * GET /api/admin/inventory/balances
 * Multi-dimensional stock balances (Warehouse, Variant, Rack, Batch, Expiry, Serial)
 */
exports.getDimensionalBalances = async (req, res) => {
  try {
    const StockLedger = require('../../services/stockLedger.service');
    const {
      product_id = null,
      warehouse_id = null,
      option_id = null,
      rack_id = null,
      batch_no = null,
      expiry_status = 'all',
      include_zero = 'false',
      page = 1,
      limit = 100
    } = req.query;

    const data = await StockLedger.getDimensionalBalances({
      productId: product_id,
      warehouseId: warehouse_id,
      optionId: option_id,
      rackId: rack_id,
      batchNo: batch_no,
      expiryStatus: expiry_status,
      includeZero: include_zero === 'true' || include_zero === '1',
      page,
      limit
    });

    return sendPaginated(res, data.balances, data.total, data.page, data.limit, 'Dimensional stock balances retrieved');
  } catch (err) {
    return sendError(res, err.message || 'Failed to fetch dimensional stock balances', 500);
  }
};

/**
 * GET /api/admin/inventory/health
 * Verify zero drift across aura_stock_movement, aura_stock_balances, aura_warehouses_products, aura_products
 */
exports.getStockHealth = async (req, res) => {
  try {
    const StockLedger = require('../../services/stockLedger.service');
    const audit = await StockLedger.getStockHealthAudit();
    return sendSuccess(res, audit, audit.healthy ? 'Stock ledger is 100% synchronized' : 'Stock drift detected');
  } catch (err) {
    return sendError(res, err.message || 'Failed to run stock health audit', 500);
  }
};

/**
 * POST /api/admin/inventory/rebuild-balances
 * Deterministically rebuild all summary tables from aura_stock_movement
 */
exports.rebuildStockBalances = async (req, res) => {
  try {
    const StockLedger = require('../../services/stockLedger.service');
    const audit = await StockLedger.rebuildAllBalancesFromLedger();
    return sendSuccess(res, audit, 'All stock balances rebuilt deterministically from aura_stock_movement');
  } catch (err) {
    return sendError(res, err.message || 'Failed to rebuild stock balances', 500);
  }
};
