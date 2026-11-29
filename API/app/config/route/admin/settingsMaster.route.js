const ctrl = require('../../../controller/admin/settingsMaster.controller');

module.exports = (app) => {
  // 1. Tax Rates Endpoints
  app.get('/api/admin/tax-rates', ctrl.getTaxRates);
  app.get('/api/tax_rates', ctrl.getTaxRates);
  app.get('/api/tax-rates', ctrl.getTaxRates);
  app.post('/api/admin/tax-rates', ctrl.createTaxRate);
  app.put('/api/admin/tax-rates/:id', ctrl.updateTaxRate);
  app.delete('/api/admin/tax-rates/:id', ctrl.deleteTaxRate);

  // 2. Brands CRUD Endpoints
  app.get('/api/admin/brands', ctrl.getBrands);
  app.post('/api/admin/brands', ctrl.createBrand);
  app.put('/api/admin/brands/:id', ctrl.updateBrand);
  app.delete('/api/admin/brands/:id', ctrl.deleteBrand);

  // 3. Backups Endpoints
  app.get('/api/admin/backups', ctrl.listBackups);
  app.post('/api/admin/backups/create', ctrl.createBackup);
  app.get('/api/admin/backups/download/:filename', ctrl.downloadBackup);

  // 4. API Keys Endpoints
  app.get('/api/admin/api-keys', ctrl.getApiKeys);
  app.post('/api/admin/api-keys', ctrl.createApiKey);
  app.delete('/api/admin/api-keys/:id', ctrl.deleteApiKey);

  // 5. Telegram Integration Endpoints
  app.get('/api/admin/telegram-settings', ctrl.getTelegramSettings);
  app.put('/api/admin/telegram-settings', ctrl.updateTelegramSettings);

  console.log('[Route] Mounted admin/settingsMaster.route (Tax Rates, Brands, Backups, API Keys, Telegrams)');
};
