const quotesCtrl = require('../../../controller/admin/quotes.controller');

module.exports = (app) => {
  // Metadata & Next Reference
  const metaPaths = [
    '/api/admin/quotes/meta/options',
    '/api/admin/sales/quotes/meta/options',
  ];
  metaPaths.forEach((p) => app.get(p, quotesCtrl.getMetadata));

  // Workflow Conversions: Quote -> Sale Order & Quote -> Sale Invoice
  const convertToSoPaths = [
    '/api/admin/quotes/:id/convert-to-sale-order',
    '/api/admin/sales/quotes/:id/convert-to-sale-order',
  ];
  convertToSoPaths.forEach((p) => app.post(p, quotesCtrl.convertToSaleOrder));

  const convertToSalePaths = [
    '/api/admin/quotes/:id/convert-to-sale',
    '/api/admin/sales/quotes/:id/convert-to-sale',
  ];
  convertToSalePaths.forEach((p) => app.post(p, quotesCtrl.convertToSale));

  // Duplicate Quote
  const duplicatePaths = [
    '/api/admin/quotes/:id/duplicate',
    '/api/admin/sales/quotes/:id/duplicate',
  ];
  duplicatePaths.forEach((p) => app.post(p, quotesCtrl.duplicateQuote));

  // Status updates (pending / sent / completed)
  const statusPaths = [
    '/api/admin/quotes/:id/status',
    '/api/admin/sales/quotes/:id/status',
  ];
  statusPaths.forEach((p) => {
    app.put(p, quotesCtrl.updateStatus);
    app.patch(p, quotesCtrl.updateStatus);
  });

  // Core Quotes CRUD
  const listPaths = [
    '/api/admin/quotes',
    '/api/admin/sales/quotes',
  ];
  listPaths.forEach((p) => {
    app.get(p, quotesCtrl.getQuotes);
    app.post(p, quotesCtrl.createQuote);
  });

  const itemPaths = [
    '/api/admin/quotes/:id',
    '/api/admin/sales/quotes/:id',
  ];
  itemPaths.forEach((p) => {
    app.get(p, quotesCtrl.getQuoteById);
    app.put(p, quotesCtrl.updateQuote);
    app.delete(p, quotesCtrl.deleteQuote);
  });
};
