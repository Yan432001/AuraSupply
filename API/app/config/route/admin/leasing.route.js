const controller = require('../../../controller/admin/leasing.controller');

module.exports = (app) => {
  app.get('/api/admin/leasing/leases', controller.getLeases);
  app.get('/api/admin/leasing/leases/:id', controller.getLeaseById);
  app.post('/api/admin/leasing/leases', controller.createLease);
  app.post('/api/admin/leasing/schedule/:itemId/pay', controller.payScheduleItem);
  app.delete('/api/admin/leasing/leases/:id', controller.deleteLease);

  // Fallback aliases matching AURA_v1
  app.get('/api/leasing', controller.getLeases);
};
