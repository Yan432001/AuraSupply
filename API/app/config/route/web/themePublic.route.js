const ctrl = require('../../../controller/web/themePublic.controller');
const { getProductMetadata } = require('../../../controller/admin/products.controller');
const { authenticate, requireRole } = require('../../../middleware/permission.middleware');

module.exports = (app) => {
  // Product Metadata Options (MUST be registered before /api/products/:slug)
  app.get('/api/products/meta/options', getProductMetadata);
  app.get('/api/admin/products/meta/options', getProductMetadata);

  // Products Catalog (Single Source of Truth = aura_products via InventoryModel)
  app.get('/api/products', ctrl.getProducts);
  app.get('/api/products/:slug', ctrl.getProductBySlug);

  // Categories & Brands
  app.get('/api/categories', ctrl.getCategories);
  app.get('/api/brands', ctrl.getBrands);

  // Multi-Store & Verified Suppliers
  app.get('/api/shops', ctrl.getShops);
  app.get('/api/shops/:id', ctrl.getShopById);
  app.post('/api/shops', ctrl.saveShop);
  app.put('/api/shops/:id', ctrl.saveShop);
  app.patch('/api/shops/:id/emenu', authenticate, requireRole('owner', 'admin'), ctrl.toggleShopEmenu);
  app.put('/api/shops/:id/emenu', authenticate, requireRole('owner', 'admin'), ctrl.toggleShopEmenu);
  app.patch('/api/shops/:id/telegram', authenticate, requireRole('owner', 'admin'), ctrl.toggleShopTelegram);
  app.put('/api/shops/:id/telegram', authenticate, requireRole('owner', 'admin'), ctrl.toggleShopTelegram);
  app.get('/api/stores', ctrl.getShops);
  app.get('/api/store/:id', ctrl.getShopById);

  // Store Settings & Banners
  app.get('/api/shop-settings', ctrl.getShopSettings);
  app.post('/api/shop-settings', ctrl.saveShopSettings);
  app.put('/api/shop-settings', ctrl.saveShopSettings);
  app.get('/api/banners', ctrl.getBanners);
  app.post('/api/banners', ctrl.saveBanner);
  app.put('/api/banners/:id', ctrl.saveBanner);
  app.delete('/api/banners/:id', ctrl.deleteBanner);

  // CMS Pages & Menu
  app.get('/api/pages/:slug', ctrl.getPage);
  app.get('/api/menu', ctrl.getMenu);
  app.get('/api/emenu/tables', ctrl.getEmenuTables);

  // Knowledge Base & Articles
  app.get('/api/posts', ctrl.getPosts);
  app.get('/api/posts/:slug', ctrl.getPage);

  // Customer Reviews
  app.get('/api/reviews', ctrl.getReviews);
  app.post('/api/reviews', ctrl.submitReview);

  // Newsletter & Contact Inquiries
  app.post('/api/newsletter', ctrl.submitNewsletter);
  app.post('/api/contact', ctrl.submitContact);

  // Commercial Orders
  app.post('/api/orders', ctrl.submitOrder);
  app.get('/api/orders', ctrl.getOrders);

  // Customer Account Registration
  app.post('/api/register', ctrl.registerCustomer);
  app.post('/api/auth/register-public', ctrl.registerCustomer);

  // Currency & Branch Locations
  app.get('/api/currencies', ctrl.getCurrencies);
  app.get('/api/branches', ctrl.getBranches);

  // Billers (Stores where group_name = 'biller' and group_id IS NULL) & Store Projects
  app.get('/api/billers', ctrl.getBillers);
  app.get('/api/admin/billers', ctrl.getBillers);
  app.get('/api/projects', ctrl.getProjects);
  app.get('/api/admin/projects', ctrl.getProjects);

  // Units & Warehouses (public dropdown list; full CRUD & hierarchy managed via /api/admin/warehouses in erpMaster.route.js)
  app.get('/api/warehouses', ctrl.getWarehouses);

  // Multi-tab Product Insert & Update
  app.post('/api/products', ctrl.createProduct);
  app.put('/api/products/:id', ctrl.updateProduct);
};
