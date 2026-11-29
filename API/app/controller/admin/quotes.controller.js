const QuotesModel = require('../../models/admins/quotes.model');
const { logError } = require('../../config/utill/logErr');

/**
 * Quotes Controller
 * Replicated from AURA_v1 (Quotes.php)
 * Supports Quotation CRUD, status transitions, duplication,
 * 1-click conversion to Sale Order, and 1-click conversion to Sale Final Invoice (with stock deduction).
 */

exports.getQuotes = async (req, res) => {
  try {
    const {
      search,
      status,
      customer_id,
      biller_id,
      warehouse_id,
      saleman_by,
      start_date,
      end_date,
      sortBy,
      sortOrder,
      page = 1,
      limit = 20,
    } = req.query;

    const scopedIds = req.storeScope?.effectiveBillerIds ?? null;
    const result = await QuotesModel.getQuotes({
      search,
      status,
      customer_id,
      biller_id: scopedIds ? null : biller_id,
      biller_ids: scopedIds,
      warehouse_id,
      saleman_by,
      start_date,
      end_date,
      sortBy,
      sortOrder,
      page,
      limit,
    });

    res.json({
      status: true,
      success: true,
      data: result.quotes,
      pagination: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: result.totalPages,
      },
      metrics: result.metrics,
    });
  } catch (err) {
    logError('quotes.controller.getQuotes', err, res);
  }
};

exports.getMetadata = async (req, res) => {
  try {
    const meta = await QuotesModel.getMetadata();
    res.json({
      status: true,
      success: true,
      data: meta,
    });
  } catch (err) {
    logError('quotes.controller.getMetadata', err, res);
  }
};

exports.getQuoteById = async (req, res) => {
  try {
    const { id } = req.params;
    const quote = await QuotesModel.getQuoteById(id);
    if (!quote) {
      return res.status(404).json({
        status: false,
        success: false,
        message: 'Quotation not found',
      });
    }
    res.json({
      status: true,
      success: true,
      data: quote,
    });
  } catch (err) {
    logError('quotes.controller.getQuoteById', err, res);
  }
};

exports.createQuote = async (req, res) => {
  try {
    const rawQuote = req.body.quote || req.body;
    const items = req.body.items || rawQuote.items;

    if (!rawQuote || !rawQuote.customer_id) {
      return res.status(400).json({
        status: false,
        success: false,
        message: 'Customer is required for creating a Quotation',
      });
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        status: false,
        success: false,
        message: 'Please add at least one line item to the Quotation',
      });
    }

    if (!rawQuote.biller_id && req.storeScope?.activeBillerId) {
      rawQuote.biller_id = req.storeScope.activeBillerId;
    }

    const userId = req.user?.id || 1;
    const created = await QuotesModel.createQuote(rawQuote, items, userId);

    res.status(201).json({
      status: true,
      success: true,
      message: 'Quotation created successfully',
      data: created,
    });
  } catch (err) {
    logError('quotes.controller.createQuote', err, res);
  }
};

exports.updateQuote = async (req, res) => {
  try {
    const { id } = req.params;
    const rawQuote = req.body.quote || req.body;
    const items = req.body.items || rawQuote.items;

    if (!rawQuote || !rawQuote.customer_id) {
      return res.status(400).json({
        status: false,
        success: false,
        message: 'Customer is required',
      });
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        status: false,
        success: false,
        message: 'Please provide at least one product line item',
      });
    }

    const userId = req.user?.id || 1;
    const updated = await QuotesModel.updateQuote(id, rawQuote, items, userId);

    res.json({
      status: true,
      success: true,
      message: 'Quotation updated successfully',
      data: updated,
    });
  } catch (err) {
    logError('quotes.controller.updateQuote', err, res);
  }
};

exports.updateStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, note } = req.body;
    const userId = req.user?.id || 1;
    const updated = await QuotesModel.updateStatus(id, { status, note }, userId);

    res.json({
      status: true,
      success: true,
      message: 'Quotation status updated successfully',
      data: updated,
    });
  } catch (err) {
    if (String(err.message || '').includes('Invalid status') || String(err.message || '').includes('not found')) {
      return res.status(400).json({ status: false, success: false, message: err.message });
    }
    logError('quotes.controller.updateStatus', err, res);
  }
};

exports.duplicateQuote = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user?.id || 1;
    const duplicated = await QuotesModel.duplicateQuote(id, userId);

    res.status(201).json({
      status: true,
      success: true,
      message: `Quotation duplicated as ${duplicated.reference_no}`,
      data: duplicated,
    });
  } catch (err) {
    logError('quotes.controller.duplicateQuote', err, res);
  }
};

exports.convertToSaleOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user?.id || 1;
    const result = await QuotesModel.convertToSaleOrder(id, userId);

    res.status(201).json({
      status: true,
      success: true,
      message: `Quotation converted to Sale Order (${result.referenceNo})`,
      data: result,
    });
  } catch (err) {
    if (String(err.message || '').includes('not found') || String(err.message || '').includes('no line items')) {
      return res.status(400).json({ status: false, success: false, message: err.message });
    }
    logError('quotes.controller.convertToSaleOrder', err, res);
  }
};

exports.convertToSale = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await QuotesModel.convertToSale(id, req.user || { id: 1 }, req.body || {});

    res.status(201).json({
      status: true,
      success: true,
      message: `Quotation converted to Sale Invoice (${result.referenceNo}) and stock deducted`,
      data: result,
    });
  } catch (err) {
    const msg = String(err.message || '');
    if (
      msg.includes('not found') ||
      msg.includes('no line items') ||
      msg.includes('Insufficient stock') ||
      msg.includes('oversell') ||
      err.statusCode === 400
    ) {
      return res.status(400).json({ status: false, success: false, message: msg });
    }
    logError('quotes.controller.convertToSale', err, res);
  }
};

exports.deleteQuote = async (req, res) => {
  try {
    const { id } = req.params;
    await QuotesModel.deleteQuote(id);

    res.json({
      status: true,
      success: true,
      message: 'Quotation deleted successfully',
    });
  } catch (err) {
    logError('quotes.controller.deleteQuote', err, res);
  }
};
