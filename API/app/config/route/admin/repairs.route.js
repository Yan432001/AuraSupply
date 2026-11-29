const repairsCtrl = require('../../../controller/admin/repairs.controller');

module.exports = (app) => {
  // Auxiliary routes first
  app.get('/api/admin/repairs/sub/items', repairsCtrl.getRepairItems);
  app.get('/api/admin/repairs/sub/checks', repairsCtrl.getRepairChecks);
  app.get('/api/admin/repairs/sub/maintenances', repairsCtrl.getMaintenances);
  app.post('/api/admin/repairs/sub/maintenances', repairsCtrl.createMaintenance);
  app.put('/api/admin/repairs/sub/maintenances/:id', repairsCtrl.updateMaintenance);
  app.delete('/api/admin/repairs/sub/maintenances/:id', repairsCtrl.deleteMaintenance);
  app.get('/api/admin/repairs/sub/diagnostics', repairsCtrl.getDiagnostics);
  app.get('/api/admin/repairs/sub/machine-types', repairsCtrl.getMachineTypes);

  // Core Repair Ticket endpoints
  app.get('/api/admin/repairs', repairsCtrl.getRepairs);
  app.get('/api/admin/repairs/:id', repairsCtrl.getRepairById);
  app.post('/api/admin/repairs', repairsCtrl.createRepair);
  app.put('/api/admin/repairs/:id/status', repairsCtrl.updateStatus);
  app.delete('/api/admin/repairs/:id', repairsCtrl.deleteRepair);

  console.log('[Route] Mounted admin/repairs.route');
};
