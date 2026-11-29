const {
  listEntityRecords,
  createEntityRecord,
  updateEntityRecord,
  deleteEntityRecord
} = require("../../../controller/admin/bpasErpData.controller");
const { authenticate, requireAdmin, checkModuleEnabled } = require("../../../middleware/permission.middleware");
const loansCtrl = require("../../../controller/admin/aura_loans.controller");

module.exports = (app) => {
  // Dynamic multi-module endpoints
  app.get("/api/admin/erp/entity/:entity", listEntityRecords);
  app.post("/api/admin/erp/entity/:entity", createEntityRecord);
  app.put("/api/admin/erp/entity/:entity/:id", updateEntityRecord);
  app.delete("/api/admin/erp/entity/:entity/:id", deleteEntityRecord);

  // Dedicated shortcuts matching BPAS URLs
  app.get("/api/admin/quotes", (req, res, next) => {
    req.params.entity = 'quotes';
    listEntityRecords(req, res, next);
  });

  app.get("/api/admin/sales-orders", (req, res, next) => {
    req.params.entity = 'sales_orders';
    listEntityRecords(req, res, next);
  });

  app.get("/api/admin/deliveries", (req, res, next) => {
    req.params.entity = 'deliveries';
    listEntityRecords(req, res, next);
  });

  app.get("/api/admin/expenses", (req, res, next) => {
    req.params.entity = 'expenses';
    listEntityRecords(req, res, next);
  });

  // Upgraded Enterprise Loans & Microfinance Engine (amy_moto architecture)
  const loanGuard = [authenticate, requireAdmin, checkModuleEnabled('loans')];

  app.get("/api/admin/loans/meta", ...loanGuard, loansCtrl.getMeta);
  app.put("/api/admin/loans/settings", ...loanGuard, loansCtrl.updateSettings);
  app.post("/api/admin/loans/calculate", ...loanGuard, loansCtrl.calculateSchedule);
  app.post("/api/admin/loans/sync-penalties", ...loanGuard, loansCtrl.syncPenalties);
  app.get("/api/admin/loans/missed-repayments", ...loanGuard, loansCtrl.getMissedRepayments);

  app.get("/api/admin/loans/applications", ...loanGuard, loansCtrl.getApplications);
  app.get("/api/admin/loans/applications/:id", ...loanGuard, loansCtrl.getApplicationById);
  app.post("/api/admin/loans/applications", ...loanGuard, loansCtrl.createApplication);
  app.put("/api/admin/loans/applications/:id", ...loanGuard, loansCtrl.updateApplication);
  app.post("/api/admin/loans/applications/:id/approve", ...loanGuard, loansCtrl.approveApplication);
  app.post("/api/admin/loans/applications/:id/decline", ...loanGuard, loansCtrl.declineApplication);
  app.post("/api/admin/loans/applications/:id/disburse", ...loanGuard, loansCtrl.disburseApplication);
  app.delete("/api/admin/loans/applications/:id", ...loanGuard, loansCtrl.deleteApplication);
  app.post("/api/admin/loans/quick-create", ...loanGuard, loansCtrl.quickCreateAndDisburse);

  app.post("/api/admin/loans/collaterals", ...loanGuard, loansCtrl.createCollateral);
  app.put("/api/admin/loans/collaterals/:id", ...loanGuard, loansCtrl.updateCollateral);
  app.delete("/api/admin/loans/collaterals/:id", ...loanGuard, loansCtrl.deleteCollateral);
  app.post("/api/admin/loans/guarantors", ...loanGuard, loansCtrl.createGuarantor);
  app.put("/api/admin/loans/guarantors/:id", ...loanGuard, loansCtrl.updateGuarantor);
  app.delete("/api/admin/loans/guarantors/:id", ...loanGuard, loansCtrl.deleteGuarantor);

  app.get("/api/admin/loans/products", ...loanGuard, loansCtrl.getProducts);
  app.post("/api/admin/loans/products", ...loanGuard, loansCtrl.saveProduct);
  app.put("/api/admin/loans/products/:id", ...loanGuard, loansCtrl.saveProduct);
  app.delete("/api/admin/loans/products/:id", ...loanGuard, loansCtrl.deleteProduct);

  app.get("/api/admin/loans/charges", ...loanGuard, loansCtrl.getCharges);
  app.post("/api/admin/loans/charges", ...loanGuard, loansCtrl.saveCharge);
  app.put("/api/admin/loans/charges/:id", ...loanGuard, loansCtrl.saveCharge);
  app.delete("/api/admin/loans/charges/:id", ...loanGuard, loansCtrl.deleteCharge);

  app.get("/api/admin/loans/admin-fees", ...loanGuard, loansCtrl.getAdminFees);
  app.post("/api/admin/loans/admin-fees/:id/pay", ...loanGuard, loansCtrl.payAdminFee);
  app.delete("/api/admin/loans/admin-fees/:id", ...loanGuard, loansCtrl.deleteAdminFee);

  app.post("/api/admin/loans/lookups/:kind", ...loanGuard, loansCtrl.saveMasterLookup);
  app.put("/api/admin/loans/lookups/:kind/:id", ...loanGuard, loansCtrl.saveMasterLookup);
  app.delete("/api/admin/loans/lookups/:kind/:id", ...loanGuard, loansCtrl.deleteMasterLookup);

  app.post("/api/admin/loans/items/:itemId/pay", ...loanGuard, loansCtrl.payInstallment);
  app.delete("/api/admin/loans/payments/:paymentId", ...loanGuard, loansCtrl.deletePayment);

  app.get("/api/admin/loans", ...loanGuard, loansCtrl.getLoans);
  app.post("/api/admin/loans", ...loanGuard, loansCtrl.createLoan);
  app.get("/api/admin/loans/:id", ...loanGuard, loansCtrl.getLoanById);
  app.put("/api/admin/loans/:id/schedule", ...loanGuard, loansCtrl.editLoanSchedule);
  app.post("/api/admin/loans/:id/approve", ...loanGuard, loansCtrl.approveLoan);
  app.post("/api/admin/loans/:id/decline", ...loanGuard, loansCtrl.declineLoan);
  app.post("/api/admin/loans/:id/suspend", ...loanGuard, loansCtrl.suspendLoan);
  app.post("/api/admin/loans/:id/payoff", ...loanGuard, loansCtrl.payoffLoan);
  app.post("/api/admin/loans/:id/multi-pay", ...loanGuard, loansCtrl.multiPayLoan);
  app.delete("/api/admin/loans/:id", ...loanGuard, loansCtrl.deleteLoan);

  app.get("/api/admin/attendances", (req, res, next) => {
    req.params.entity = 'attendances';
    listEntityRecords(req, res, next);
  });

  app.get("/api/admin/payrolls", (req, res, next) => {
    req.params.entity = 'payrolls';
    listEntityRecords(req, res, next);
  });

  app.get("/api/admin/assets", (req, res, next) => {
    req.params.entity = 'assets';
    listEntityRecords(req, res, next);
  });

  console.log('[Route] Mounted BPAS ERP Universal Entity Routes (/api/admin/erp/entity/*)');
};
