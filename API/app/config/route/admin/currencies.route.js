const {
  getCurrencies,
  getCurrencyById,
  addCurrency,
  updateCurrency,
  deleteCurrency,
  setDefaultCurrency,
  convert,
  toggleAutoUpdate,
  syncAllMefCurrencies,
  syncSingleMefCurrency,
  getMefRates,
} = require('../../../controller/admin/currencies.controller');

module.exports = (app) => {
  // Currencies CRUD & Management
  app.get('/api/admin/currencies', getCurrencies);
  app.get('/api/admin/currencies/mef-rates', getMefRates);
  app.get('/api/admin/currencies/:id', getCurrencyById);
  app.post('/api/admin/currencies', addCurrency);
  app.put('/api/admin/currencies/:id', updateCurrency);
  app.delete('/api/admin/currencies/:id', deleteCurrency);

  // Set Default / Base Currency & Rebase
  app.post('/api/admin/currencies/set-default', setDefaultCurrency);

  // MEF Cambodia Realtime Exchange Rate Integration
  app.patch('/api/admin/currencies/:id/auto-update', toggleAutoUpdate);
  app.post('/api/admin/currencies/sync-mef', syncAllMefCurrencies);
  app.post('/api/admin/currencies/:id/sync-mef', syncSingleMefCurrency);

  // Currency Converter & Calculator
  app.post('/api/admin/currencies/convert', convert);
};
