const { authenticate, requireAdmin, checkModuleEnabled } = require('../../../middleware/permission.middleware');
const {
    getBorrower,
    addBorrower,
    updateBorrower,
    verifyBorrower,
    deleteBorrower
} = require('../../../controller/admin/borrower.controller');

module.exports = (app) => {
    const guard = [authenticate, requireAdmin];
    app.get('/api/borrower', ...guard, getBorrower);
    app.post('/api/borrower', ...guard, addBorrower);
    app.put('/api/borrower', ...guard, updateBorrower);
    app.delete('/api/borrower', ...guard, deleteBorrower);

    app.get('/api/admin/loans/borrowers', ...guard, checkModuleEnabled('loans'), getBorrower);
    app.post('/api/admin/loans/borrowers', ...guard, checkModuleEnabled('loans'), addBorrower);
    app.put('/api/admin/loans/borrowers/:id', ...guard, checkModuleEnabled('loans'), updateBorrower);
    app.post('/api/admin/loans/borrowers/:id/verify', ...guard, checkModuleEnabled('loans'), verifyBorrower);
    app.delete('/api/admin/loans/borrowers/:id', ...guard, checkModuleEnabled('loans'), deleteBorrower);
};