const RepairsModel = require('../../models/admins/repairs.model');
const { logError } = require('../../config/utill/logErr');

/**
 * Repairs & Workshop Maintenance Controller
 * Fully aligned with AURA_v1 BPAS Repairs & Sales Maintenance Architecture
 */

/**
 * GET /api/admin/repairs
 * Filterable repair orders with live KPIs
 */
exports.getRepairs = async (req, res) => {
  try {
    const {
      search,
      status,
      warehouse_id,
      biller_id,
      customer_id,
      start_date,
      end_date,
      page = 1,
      limit = 50
    } = req.query;

    const result = await RepairsModel.getRepairs({
      search,
      status,
      warehouse_id,
      biller_id,
      customer_id,
      start_date,
      end_date,
      page,
      limit
    });

    res.json({
      status: true,
      data: result.records,
      pagination: result.pagination,
      metrics: result.metrics
    });
  } catch (err) {
    logError('repairs.controller.getRepairs', err, res);
  }
};

/**
 * GET /api/admin/repairs/:id
 * Single repair ticket details with items
 */
exports.getRepairById = async (req, res) => {
  try {
    const { id } = req.params;
    const repair = await RepairsModel.getRepairById(id);
    if (!repair) {
      return res.status(404).json({ status: false, message: 'Repair record not found' });
    }
    res.json({ status: true, data: repair });
  } catch (err) {
    logError('repairs.controller.getRepairById', err, res);
  }
};

/**
 * POST /api/admin/repairs
 * Intake new repair order
 */
exports.createRepair = async (req, res) => {
  try {
    const { items, ...data } = req.body;
    const created = await RepairsModel.createRepair(data, items);
    res.status(201).json({
      status: true,
      message: 'Repair intake ticket created successfully',
      data: created
    });
  } catch (err) {
    logError('repairs.controller.createRepair', err, res);
  }
};

/**
 * PUT /api/admin/repairs/:id/status
 * Update repair status (received, checking, repairing, waiting_parts, done, delivered)
 */
exports.updateStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, staff_note } = req.body;
    if (!status) {
      return res.status(400).json({ status: false, message: 'Status is required' });
    }

    const updated = await RepairsModel.updateRepairStatus(id, status, staff_note);
    if (!updated) {
      return res.status(404).json({ status: false, message: 'Repair record not found' });
    }

    res.json({ status: true, message: `Repair status updated to ${status}` });
  } catch (err) {
    logError('repairs.controller.updateStatus', err, res);
  }
};

/**
 * DELETE /api/admin/repairs/:id
 * Remove repair ticket
 */
exports.deleteRepair = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await RepairsModel.deleteRepair(id);
    if (!deleted) {
      return res.status(404).json({ status: false, message: 'Repair record not found' });
    }
    res.json({ status: true, message: 'Repair order deleted successfully' });
  } catch (err) {
    logError('repairs.controller.deleteRepair', err, res);
  }
};

/**
 * GET /api/admin/repairs/sub/items
 * Spare parts and service labor items
 */
exports.getRepairItems = async (req, res) => {
  try {
    const { repair_id, search, page = 1, limit = 50 } = req.query;
    const result = await RepairsModel.getRepairItems({ repair_id, search, page, limit });
    res.json({ status: true, data: result.records, pagination: result.pagination });
  } catch (err) {
    logError('repairs.controller.getRepairItems', err, res);
  }
};

/**
 * GET /api/admin/repairs/sub/checks
 * Pre-intake inspection checklists
 */
exports.getRepairChecks = async (req, res) => {
  try {
    const { search, status, page = 1, limit = 50 } = req.query;
    const result = await RepairsModel.getRepairChecks({ search, status, page, limit });
    res.json({ status: true, data: result.records, pagination: result.pagination });
  } catch (err) {
    logError('repairs.controller.getRepairChecks', err, res);
  }
};

/**
 * GET /api/admin/repairs/sub/maintenances
 * Scheduled preventive maintenance contracts
 */
exports.getMaintenances = async (req, res) => {
  try {
    const { search, status, alert, page = 1, limit = 50 } = req.query;
    const result = await RepairsModel.getMaintenances({ search, status, alert, page, limit });
    res.json({ status: true, data: result.records, pagination: result.pagination });
  } catch (err) {
    logError('repairs.controller.getMaintenances', err, res);
  }
};

/**
 * POST /api/admin/repairs/sub/maintenances
 * Create scheduled maintenance contract
 */
exports.createMaintenance = async (req, res) => {
  try {
    const result = await RepairsModel.createMaintenance(req.body);
    res.status(201).json({ status: true, message: 'Maintenance schedule created successfully', data: result });
  } catch (err) {
    logError('repairs.controller.createMaintenance', err, res);
  }
};

/**
 * PUT /api/admin/repairs/sub/maintenances/:id
 * Update scheduled maintenance contract
 */
exports.updateMaintenance = async (req, res) => {
  try {
    const { id } = req.params;
    const updated = await RepairsModel.updateMaintenance(id, req.body);
    if (!updated) {
      return res.status(404).json({ status: false, message: 'Maintenance record not found' });
    }
    res.json({ status: true, message: 'Maintenance schedule updated successfully' });
  } catch (err) {
    logError('repairs.controller.updateMaintenance', err, res);
  }
};

/**
 * DELETE /api/admin/repairs/sub/maintenances/:id
 * Delete scheduled maintenance contract
 */
exports.deleteMaintenance = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await RepairsModel.deleteMaintenance(id);
    if (!deleted) {
      return res.status(404).json({ status: false, message: 'Maintenance record not found' });
    }
    res.json({ status: true, message: 'Maintenance schedule deleted successfully' });
  } catch (err) {
    logError('repairs.controller.deleteMaintenance', err, res);
  }
};

/**
 * GET /api/admin/repairs/sub/diagnostics
 * Diagnostic symptom codes
 */
exports.getDiagnostics = async (req, res) => {
  try {
    const { search } = req.query;
    const records = await RepairsModel.getDiagnostics({ search });
    res.json({ status: true, data: records });
  } catch (err) {
    logError('repairs.controller.getDiagnostics', err, res);
  }
};

/**
 * GET /api/admin/repairs/sub/machine-types
 * Machine & equipment categories
 */
exports.getMachineTypes = async (req, res) => {
  try {
    const records = await RepairsModel.getMachineTypes();
    res.json({ status: true, data: records });
  } catch (err) {
    logError('repairs.controller.getMachineTypes', err, res);
  }
};
