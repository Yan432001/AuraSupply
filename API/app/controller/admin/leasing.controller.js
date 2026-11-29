const LeasingModel = require('../../models/admins/leasing.model');
const { logError } = require('../../config/utill/logErr');
const { logAuditTrail } = require('../../utils/bpasCoreLibrary');

/**
 * Leasing & Asset Financing Controller
 * Aligned with AURA_v1 Leasing.php & Loans.php Architecture
 */

/**
 * GET /api/admin/leasing/leases
 */
exports.getLeases = async (req, res) => {
  try {
    const {
      search,
      status,
      biller_id,
      warehouse_id,
      borrower_id,
      customer_id,
      start_date,
      end_date,
      page = 1,
      limit = 50
    } = req.query;

    const result = await LeasingModel.getLeases({
      search,
      status,
      biller_id,
      warehouse_id,
      borrower_id: borrower_id || customer_id,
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
    logError('leasing.controller.getLeases', err, res);
  }
};

/**
 * GET /api/admin/leasing/leases/:id
 */
exports.getLeaseById = async (req, res) => {
  try {
    const { id } = req.params;
    const lease = await LeasingModel.getLeaseById(id);
    if (!lease) {
      return res.status(404).json({ status: false, message: 'Lease contract not found' });
    }
    res.json({ status: true, data: lease });
  } catch (err) {
    logError('leasing.controller.getLeaseById', err, res);
  }
};

/**
 * POST /api/admin/leasing/leases
 */
exports.createLease = async (req, res) => {
  try {
    const created = await LeasingModel.createLease(req.body);

    await logAuditTrail({
      userId: req.user?.id || 1,
      username: req.user?.username || 'admin',
      module: 'leasing',
      action: 'CREATE_LEASE',
      referenceNo: created.reference_no,
      details: { principal: req.body.principal_amount, borrower: req.body.borrower },
      ip: req.ip
    });

    res.status(201).json({
      status: true,
      message: 'Lease contract and amortization schedule created successfully',
      data: created
    });
  } catch (err) {
    logError('leasing.controller.createLease', err, res);
  }
};

/**
 * POST /api/admin/leasing/schedule/:itemId/pay
 */
exports.payScheduleItem = async (req, res) => {
  try {
    const { itemId } = req.params;
    const updated = await LeasingModel.recordSchedulePayment(itemId);
    if (!updated) {
      return res.status(404).json({ status: false, message: 'Schedule item not found' });
    }
    res.json({ status: true, message: 'Installment payment recorded successfully' });
  } catch (err) {
    logError('leasing.controller.payScheduleItem', err, res);
  }
};

/**
 * DELETE /api/admin/leasing/leases/:id
 */
exports.deleteLease = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await LeasingModel.deleteLease(id);
    if (!deleted) {
      return res.status(404).json({ status: false, message: 'Lease contract not found' });
    }
    res.json({ status: true, message: 'Lease contract deleted successfully' });
  } catch (err) {
    logError('leasing.controller.deleteLease', err, res);
  }
};
