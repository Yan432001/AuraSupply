const ConcretesModel = require('../../models/admins/concretes.model');
const { logError } = require('../../config/utill/logErr');
const { logAuditTrail } = require('../../utils/bpasCoreLibrary');

/**
 * Ready-Mix Concretes & Command Fleet Controller
 * Aligned with AURA_v1 Concretes.php Architecture
 */

/**
 * GET /api/admin/concretes/deliveries
 */
exports.getDeliveries = async (req, res) => {
  try {
    const {
      search,
      status,
      biller_id,
      warehouse_id,
      customer_id,
      start_date,
      end_date,
      page = 1,
      limit = 50
    } = req.query;

    const result = await ConcretesModel.getDeliveries({
      search,
      status,
      biller_id,
      warehouse_id,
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
    logError('concretes.controller.getDeliveries', err, res);
  }
};

/**
 * GET /api/admin/concretes/deliveries/:id
 */
exports.getDeliveryById = async (req, res) => {
  try {
    const { id } = req.params;
    const delivery = await ConcretesModel.getDeliveryById(id);
    if (!delivery) {
      return res.status(404).json({ status: false, message: 'Concrete delivery record not found' });
    }
    res.json({ status: true, data: delivery });
  } catch (err) {
    logError('concretes.controller.getDeliveryById', err, res);
  }
};

/**
 * POST /api/admin/concretes/deliveries
 */
exports.createDelivery = async (req, res) => {
  try {
    const { items, ...data } = req.body;
    const created = await ConcretesModel.createDelivery(data, items);

    await logAuditTrail({
      userId: req.user?.id || 1,
      username: req.user?.username || 'admin',
      module: 'concretes',
      action: 'CREATE_DELIVERY',
      referenceNo: created.reference_no,
      details: { volume_m3: data.volume_m3, customer: data.customer },
      ip: req.ip
    });

    res.status(201).json({
      status: true,
      message: 'Concrete delivery dispatch created successfully',
      data: created
    });
  } catch (err) {
    logError('concretes.controller.createDelivery', err, res);
  }
};

/**
 * PUT /api/admin/concretes/deliveries/:id/status
 */
exports.updateDeliveryStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    if (!status) {
      return res.status(400).json({ status: false, message: 'Status is required' });
    }

    const updated = await ConcretesModel.updateDeliveryStatus(id, status);
    if (!updated) {
      return res.status(404).json({ status: false, message: 'Concrete delivery record not found' });
    }

    res.json({ status: true, message: `Delivery status updated to ${status}` });
  } catch (err) {
    logError('concretes.controller.updateDeliveryStatus', err, res);
  }
};

/**
 * DELETE /api/admin/concretes/deliveries/:id
 */
exports.deleteDelivery = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await ConcretesModel.deleteDelivery(id);
    if (!deleted) {
      return res.status(404).json({ status: false, message: 'Concrete delivery record not found' });
    }
    res.json({ status: true, message: 'Concrete delivery record deleted successfully' });
  } catch (err) {
    logError('concretes.controller.deleteDelivery', err, res);
  }
};

/**
 * GET /api/admin/concretes/trucks
 */
exports.getTrucks = async (req, res) => {
  try {
    const { search, type, page = 1, limit = 50 } = req.query;
    const result = await ConcretesModel.getTrucks({ search, type, page, limit });
    res.json({ status: true, data: result.records, pagination: result.pagination });
  } catch (err) {
    logError('concretes.controller.getTrucks', err, res);
  }
};

/**
 * POST /api/admin/concretes/trucks
 */
exports.createTruck = async (req, res) => {
  try {
    const result = await ConcretesModel.createTruck(req.body);
    res.status(201).json({ status: true, message: 'Truck added to fleet successfully', data: result });
  } catch (err) {
    logError('concretes.controller.createTruck', err, res);
  }
};

/**
 * GET /api/admin/concretes/drivers
 */
exports.getDrivers = async (req, res) => {
  try {
    const drivers = await ConcretesModel.getDrivers();
    res.json({ status: true, data: drivers });
  } catch (err) {
    logError('concretes.controller.getDrivers', err, res);
  }
};

/**
 * GET /api/admin/concretes/fuels
 */
exports.getFuels = async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const records = await ConcretesModel.getFuels({ page, limit });
    res.json({ status: true, data: records });
  } catch (err) {
    logError('concretes.controller.getFuels', err, res);
  }
};

/**
 * GET /api/admin/concretes/missions
 */
exports.getMissions = async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const records = await ConcretesModel.getMissions({ page, limit });
    res.json({ status: true, data: records });
  } catch (err) {
    logError('concretes.controller.getMissions', err, res);
  }
};

/**
 * GET /api/admin/concretes/slumps
 */
exports.getSlumps = (req, res) => {
  res.json({ status: true, data: ConcretesModel.getSlumps() });
};

/**
 * GET /api/admin/concretes/casting-types
 */
exports.getCastingTypes = (req, res) => {
  res.json({ status: true, data: ConcretesModel.getCastingTypes() });
};
