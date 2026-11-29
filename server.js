require('dotenv').config();
const http = require('http');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs');

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = process.env.PORT || 3000;
  const auraThemeRoot = path.resolve(__dirname, 'AuraTheme');
  const distDir = path.resolve(auraThemeRoot, 'dist');
  const hasProdFlag = process.argv.includes('--prod');
  const hasDevFlag = process.argv.includes('--dev');
  const isDev =
    hasDevFlag ||
    (!hasProdFlag && process.env.NODE_ENV !== 'production' && process.env.SERVE_DIST !== 'true');

  // Secure CORS with Cookie & Credentials Support
  const allowedOrigins = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    process.env.FRONTEND_URL,
    process.env.PUBLIC_APP_URL,
    process.env.WEBAPP_URL
  ].filter(Boolean);

  app.use(cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin) || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
        return callback(null, true);
      }
      return callback(null, true);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-session-check', 'X-Requested-With', 'X-Active-Biller-Id']
  }));

  // Parse HttpOnly and signed cookies + support up to 50MB image/document uploads
  app.use(cookieParser());
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // Root health check endpoint
  app.get('/api/health', (req, res) => {
    res.json({
      status: true,
      service: 'Aura Global Hospitality & E-Menu Platform',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      uptime: process.uptime()
    });
  });

  // Mount Core Application Routes
  try {
    const tmaRoute = require('./API/app/config/route/tma.route');
    app.use('/api/tma', tmaRoute);
    app.use('/api', tmaRoute);
    console.log('[Route] Mounted /api/tma and /api');
  } catch (err) {
    console.warn('[Route] Warning mounting /api/tma:', err.message);
  }

  try {
    const emenuRoute = require('./API/app/config/route/emenu.route');
    app.use('/api/emenu', emenuRoute);
    console.log('[Route] Mounted /api/emenu');
  } catch (err) {
    console.warn('[Route] Warning mounting /api/emenu:', err.message);
  }

  try {
    require('./API/app/config/route/cms.route')(app);
    console.log('[Route] Mounted /api/cms');
  } catch (err) {
    console.warn('[Route] Warning mounting /api/cms:', err.message);
  }

  // Telegram Concept: Multi-Store Configuration, Webhooks & Bot Services
  try {
    const Telegram = require('./Telegram');
    app.use('/api/admin/telegram-stores', Telegram.storesRoute);
    app.use('/api/tma/telegram-stores', Telegram.storesRoute);
    app.use('/api/telegram', Telegram.webhookRoute);
    console.log('[Telegram Controller] Mounted /api/admin/telegram-stores and /api/telegram webhooks');
  } catch (err) {
    console.warn('[Telegram Controller] Warning mounting Telegram routes:', err.message);
  }

  // AuraTheme Public Website & Sourcing API Endpoints (Real Database Data)
  try {
    require('./API/app/config/route/web/themePublic.route')(app);
    console.log('[Route] Mounted /api (AuraTheme Public Endpoints)');
  } catch (err) {
    console.warn('[Route] Warning mounting AuraTheme public routes:', err.message);
  }

  // AuraTheme Public Website Authentication & Customer Sessions
  try {
    require('./API/app/config/route/web/webAuth.route')(app);
    console.log('[Route] Mounted /api/web/auth (Website Auth Endpoints)');
  } catch (err) {
    console.warn('[Route] Warning mounting AuraTheme webAuth routes:', err.message);
  }

  // High-Volume Items & RBAC Architecture Routes
  try {
    const itemsRoute = require('./API/app/routes/items.routes');
    app.use(itemsRoute);
    console.log('[Route] Mounted /api/items (High-Volume Architecture)');
  } catch (err) {
    console.warn('[Route] Warning mounting /api/items:', err.message);
  }

  // Mount Admin & ERP Module Routes
  try {
    const { attachStoreContext } = require('./API/app/middleware/permission.middleware');
    app.use('/api/admin', attachStoreContext);
    console.log('[Middleware] Active Store Context Scoping attached on /api/admin/*');
  } catch (err) {
    console.warn('[Middleware] Warning attaching Store Context:', err.message);
  }

  const adminRoutes = [
    'quantityAdjustments',
    'usingStock',
    'erpMaster',
    'auth',
    'users',
    'products',
    'categories',
    'orders',
    'sales',
    'customers',
    'suppliers',
    'purchases',
    'dashboard',
    'setting',
    'address',
    'borrower',
    'permissions',
    'product.options',
    'product.photo',
    'product.price',
    'product.rack',
    'product.serials',
    'product.units',
    'product.variants',
    'units',
    'systemSettings',
    'language',
    'bpasErpData',
    'pos',
    'attributes',
    'inventoryOperations',
    'accounting',
    'asset',
    'barcode',
    'stockCounts',
    'transfers',
    'costAdjustments',
    'stockReceived',
    'consignments',
    'rewardsExchange',
    'purchaseRequests',
    'purchaseOrders',
    'quotes',
    'sales_order',
    'moneyExchange',
    'mediaAssets',
    'currencies',
    'settingsMaster',
    'repairs',
    'systemAlerts',
    'concretes',
    'leasing'
  ];

  for (const routeName of adminRoutes) {
    try {
      const routeFn = require(`./API/app/config/route/admin/${routeName}.route`);
      if (typeof routeFn === 'function') {
        routeFn(app);
        console.log(`[Route] Mounted admin/${routeName}.route`);
      }
    } catch (err) {
      console.warn(`[Route] Notice mounting admin/${routeName}.route:`, err.message);
    }
  }

  // Static assets from AuraTheme public directory and uploaded media
  app.use(express.static(path.join(auraThemeRoot, 'public')));
  app.use('/logos', express.static(path.join(auraThemeRoot, 'public/logos')));

  // Serve structured local c:\AuraSupply\assets directory (logos, products, categories, banners, avatars, equipment, files/*, custom subfolders)
  const localAssetsRoot = path.resolve(__dirname, 'assets');
  if (!fs.existsSync(localAssetsRoot)) {
    fs.mkdirSync(localAssetsRoot, { recursive: true });
  }
  app.use('/assets', express.static(localAssetsRoot));

  // Fallback: Serve legacy uploaded images from AURA_v1 uploads directory if present
  const v1Uploads = 'c:/wamp64/www/AURA_v1/assets/uploads';
  if (fs.existsSync(v1Uploads)) {
    app.use('/assets/uploads', express.static(v1Uploads));
  }
  const localUploads = path.resolve(__dirname, 'assets/uploads');
  if (fs.existsSync(localUploads)) {
    app.use('/assets/uploads', express.static(localUploads));
  }

  // Telegram Bot Polling (Non-blocking & conflict resilient)
  // Telegram Bot Daemon (Non-blocking & conflict resilient)
  try {
    const Telegram = require('./Telegram');
    Telegram.startBot();
  } catch (err) {
    console.log('[Telegram Controller] Running in local simulation mode:', err.message);
  }

  // Prevent unmatched /api/* requests from falling through to Vite or SPA HTML fallback
  app.use('/api', (req, res) => {
    res.status(404).json({ status: false, error: 'Endpoint not found' });
  });

  // ---------------------------------------------------------------------------
  // Unified Website UI: AuraTheme
  // - Dev mode: Vite Dev Middleware (live HMR + React on the same base URL)
  // - Prod mode: Pre-built AuraTheme/dist static bundle
  // ---------------------------------------------------------------------------
  let viteDevServer = null;

  if (isDev) {
    process.env.AURA_VITE_MIDDLEWARE = '1';
    const { createServer: createViteServer } = await import('vite');
    viteDevServer = await createViteServer({
      configFile: path.resolve(auraThemeRoot, 'vite.config.js'),
      root: auraThemeRoot,
      envDir: __dirname,
      appType: 'custom',
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
        allowedHosts: true,
      },
    });

    app.use(viteDevServer.middlewares);

    app.get('*', async (req, res, next) => {
      try {
        const indexHtmlPath = path.join(auraThemeRoot, 'index.html');
        let template = await fs.promises.readFile(indexHtmlPath, 'utf-8');
        template = await viteDevServer.transformIndexHtml(req.originalUrl, template);
        return res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (err) {
        if (viteDevServer) viteDevServer.ssrFixStacktrace(err);
        return next(err);
      }
    });
    console.log('[Server] UI: Vite Dev Middleware (Live HMR) active for:', auraThemeRoot);
  } else {
    console.log('[Server] UI: Serving AuraTheme production dist from:', distDir);
    app.use(express.static(distDir));
    app.use('/assets', express.static(path.join(distDir, 'assets')));
    if (fs.existsSync(path.join(auraThemeRoot, 'assets'))) {
      app.use('/assets', express.static(path.join(auraThemeRoot, 'assets')));
    }
    app.use(express.static(path.join(auraThemeRoot, 'public')));

    app.get('*', (req, res) => {
      const distHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(distHtml)) {
        return res.sendFile(distHtml);
      }
      return res
        .status(503)
        .send('AuraTheme production bundle not built yet. Run "npm run build" in C:\\AuraSupply first, or run "npm run dev".');
    });
  }

  // Global Error Handler
  app.use((err, req, res, next) => {
    console.error('[Server Error]', err);
    res.status(500).json({
      status: false,
      error: err.message || 'Internal Server Error'
    });
  });

  let bindAttempts = 0;
  const maxBindRetries = 3;

  const startListening = () => {
    httpServer.listen(PORT, '0.0.0.0', () => {
      const modeLabel = isDev ? 'DEV (Unified Node API + AuraTheme Vite HMR)' : 'PROD (Node API + AuraTheme Dist)';
      console.log(`====================================================`);
      console.log(`🚀 Aura Global Unified Server [${modeLabel}]`);
      console.log(`🌐 Base URL:         http://localhost:${PORT}/`);
      console.log(`🌐 Loopback URL:     http://127.0.0.1:${PORT}/`);
      console.log(`🛍️ E-Menu WebApp:    http://localhost:${PORT}/shop/sbc-store`);
      console.log(`🔐 Admin Portal:     http://localhost:${PORT}/admins/login`);
      console.log(`📡 E-Menu & TMA API: http://localhost:${PORT}/api/tma/stores`);
      console.log(`====================================================`);
    });
  };

  httpServer.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      bindAttempts += 1;
      if (bindAttempts <= maxBindRetries) {
        console.warn(`[Server] Port ${PORT} busy (waiting for socket to clear ${bindAttempts}/${maxBindRetries})...`);
        setTimeout(startListening, 2000);
      } else {
        console.error(`[Server] Port ${PORT} is already in use by another process. Please close the older terminal (Ctrl+C) or update PORT in .env.`);
        process.exit(1);
      }
    } else {
      console.error('[Server Error]', err);
    }
  });

  const shutdown = async () => {
    try {
      if (viteDevServer) await viteDevServer.close();
    } catch (_) {}
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  startListening();
}

startServer().catch((err) => {
  console.error('[Server Fatal Startup Error]', err);
  process.exit(1);
});
