const controller = require('../../../controller/admin/systemAlerts.controller');

module.exports = (app) => {
  app.get('/api/admin/system/alerts', controller.getAlerts);
  app.get('/api/system-alerts', controller.getAlerts);
};
