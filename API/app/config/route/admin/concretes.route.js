const controller = require('../../../controller/admin/concretes.controller');

module.exports = (app) => {
  app.get('/api/admin/concretes/deliveries', controller.getDeliveries);
  app.get('/api/admin/concretes/deliveries/:id', controller.getDeliveryById);
  app.post('/api/admin/concretes/deliveries', controller.createDelivery);
  app.put('/api/admin/concretes/deliveries/:id/status', controller.updateDeliveryStatus);
  app.delete('/api/admin/concretes/deliveries/:id', controller.deleteDelivery);

  app.get('/api/admin/concretes/trucks', controller.getTrucks);
  app.post('/api/admin/concretes/trucks', controller.createTruck);

  app.get('/api/admin/concretes/fuels', controller.getFuels);
  app.get('/api/admin/concretes/missions', controller.getMissions);
  app.get('/api/admin/concretes/drivers', controller.getDrivers);
  app.get('/api/admin/concretes/slumps', controller.getSlumps);
  app.get('/api/admin/concretes/casting-types', controller.getCastingTypes);

  // Fallback aliases matching AURA_v1
  app.get('/api/concretes', controller.getDeliveries);
  app.get('/api/concretes/trucks', controller.getTrucks);
};
