const jwt = require('jsonwebtoken');
const { db, access_token_key } = require('../config/utill/helper');
const { sendError } = require('../config/utill/response');
const permissionsUtil = require('../config/utill/permissions');
const accessControlService = require('../services/accessControl.service');
const sessionService = require('../services/session.service');
const authConfig = require('../config/auth.config');

const JWT_SECRET = process.env.JWT_SECRET || access_token_key || 'AURA_ERP_SECRET_TOKEN_2026';

/**
 * 1. Base Controller Authenticate Middleware
 * Cloned directly from CodeIgniter 3 (AURA_v1 MY_Controller::__construct):
 *   - Verifies session token (Bearer header OR HttpOnly cookies)
 *   - Enforces automatic inactivity timeout
 *   - Defines $this->loggedIn, $this->Owner, $this->Admin, $this->Store, $this->GP
 *   - Injects complete session context into req.user & req.GP
 */
const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    let token = null;
    let userId = null;

    const isSilent = req.query.silent === '1' || req.headers['x-session-check'] === '1';

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    } else if (req.cookies) {
      const isAdminEndpoint = req.originalUrl && (req.originalUrl.includes('/admin') || req.baseUrl.includes('/admin'));
      if (isAdminEndpoint && req.cookies[authConfig.session.adminCookieName]) {
        token = req.cookies[authConfig.session.adminCookieName];
      } else if (!isAdminEndpoint && req.cookies[authConfig.session.webCookieName]) {
        token = req.cookies[authConfig.session.webCookieName];
      } else {
        token = req.cookies[authConfig.session.adminCookieName] || req.cookies[authConfig.session.webCookieName] || req.cookies['token'];
      }
    }

    if (token) {
      // Server-side Inactivity Check (Requirement 5)
      const skipTouch = req.headers['x-no-activity-touch'] === '1';
      const inactivity = await sessionService.validateInactivity(token, { skipTouch });
      if (!inactivity.valid) {
        sessionService.clearSessionCookie(res, 'admin');
        sessionService.clearSessionCookie(res, 'web');
        if (isSilent) {
          return res.json({ success: false, authenticated: false, code: inactivity.reason || 'SESSION_INACTIVE', message: inactivity.message, data: null });
        }
        return res.status(401).json({
          success: false,
          status: false,
          code: inactivity.reason || 'SESSION_INACTIVE',
          message: inactivity.message || 'Session expired due to inactivity. Please log in again.'
        });
      }

      try {
        const decoded = jwt.verify(token, JWT_SECRET);
        userId = decoded?.id || decoded?.user_id || decoded?.data?.profile?.id || decoded?.data?.id;
        req.token = token;
      } catch (err) {
        if (isSilent) {
          return res.json({ success: false, authenticated: false, message: 'Session token expired or invalid.', data: null });
        }
        return sendError(res, 'Session token expired or invalid. Please sign in again.', 401);
      }
    } else if (req.session && req.session.user_id) {
      userId = req.session.user_id;
    } else if (req.query.dev === '1') {
      // Dev explicit bypass when requested via ?dev=1
      userId = 1;
    } else {
      if (isSilent) {
        return res.json({ success: false, authenticated: false, message: 'Authentication required. No session token provided.', data: null });
      }
      return sendError(res, 'Authentication required. No session token provided.', 401);
    }

    if (!userId) {
      if (isSilent) {
        return res.json({ success: false, authenticated: false, message: 'Malformed credentials.', data: null });
      }
      return sendError(res, 'Malformed credentials.', 401);
    }

    // Query aura_users joined with aura_groups
    const [rows] = await db.query(`
      SELECT u.id, u.username, u.email, u.first_name, u.last_name, u.phone,
             u.group_id, u.active, u.status, u.theme, u.avatar, u.gender,
             u.biller_id, u.warehouse_id, u.company_id, u.view_right, u.edit_right,
             u.show_cost, u.show_price,
             g.name AS group_name, g.description AS group_description, g.level AS group_level,
             g.allow_admin_login, g.allow_web_login
      FROM aura_users u
      LEFT JOIN aura_groups g ON g.id = u.group_id
      WHERE u.id = ? AND u.deleted_at IS NULL
      LIMIT 1
    `, [userId]);

    if (!rows || rows.length === 0) {
      if (isSilent) {
        return res.json({ success: false, authenticated: false, message: 'User account not found or deactivated.', data: null });
      }
      return sendError(res, 'User account not found or deactivated.', 401);
    }

    const user = rows[0];
    if (user.active === 0 || (user.status && user.status !== 'active')) {
      return sendError(res, 'Account is currently inactive or deactivated. Access denied.', 403);
    }

    // Role flags matching CodeIgniter 3 MY_Controller
    const roleName = (user.group_name || '').toLowerCase();
    const isCustomer = roleName === 'customer' || Number(user.group_id) === 4 || Number(user.allow_admin_login) === 0;

    // Strict Admin Protection: Customers are strictly blocked from /api/admin/* endpoints
    const isAdminEndpoint = req.originalUrl && (req.originalUrl.includes('/api/admin') || req.baseUrl.includes('/api/admin'));
    if (isAdminEndpoint && isCustomer) {
      return sendError(
        res,
        'Access denied: Customer accounts are strictly prohibited from accessing administrative endpoints.',
        403,
        { code: 'FORBIDDEN_CUSTOMER' }
      );
    }

    const isOwner = Number(user.group_id) === 1 || Number(user.group_level) === 1 || roleName === 'owner';
    const isAdmin = Number(user.group_id) === 2 || Number(user.group_level) === 2 || roleName === 'admin';
    const isStore = roleName === 'store';
    const isSupplier = roleName === 'supplier';
    const isSalesman = roleName === 'salesman' || roleName === 'sale-agents' || roleName === 'saleman';

    // Unified Effective Permissions (Owner bypass -> Base Group Permissions -> Per-User Allow/Deny Overrides where DENY wins)
    const effectiveProfile = await accessControlService.getEffectiveUserPermissionProfile(
      user.id,
      user.group_id,
      user.group_level,
      { groupName: user.group_name }
    );

    const GP = isOwner
      ? new Proxy({ all: 1 }, {
          get: (target, prop) => (typeof prop === 'string' && prop !== 'then' ? 1 : target[prop])
        })
      : effectiveProfile.GP;

    // Allowed branches (Owner/Admin -> all active stores; Staff -> assigned billers + direct fallback)
    const allowedBranches = await accessControlService.getUserAllowedBranches(user.id, user.group_level, user.biller_id);

    // Allowed warehouses (Owner/Admin -> all active groups & sub-warehouses; Staff -> assigned + expanded group children)
    const allowedWarehouses = await accessControlService.getUserAllowedWarehouses(user.id, user.group_level, user.warehouse_id);

    // Attach to request object (matching CodeIgniter 3 MY_Controller)
    req.loggedIn = true;
    req.Owner = isOwner;
    req.Admin = isAdmin;
    req.Store = isStore;
    req.Supplier = isSupplier;
    req.Customer = isCustomer;
    req.Salesman = isSalesman;
    req.GP = GP;
    req.permissions = effectiveProfile.permissions;
    req.userOverrides = effectiveProfile.userOverrides;
    req.user_id = user.id;

    req.user = {
      id: user.id,
      user_id: user.id,
      username: user.username,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      phone: user.phone,
      avatar: user.avatar,
      gender: user.gender,
      group_id: user.group_id,
      role: user.group_name || 'admin',
      group_name: user.group_name || 'admin',
      level: user.group_level,
      warehouse_id: user.warehouse_id,
      biller_id: user.biller_id,
      company_id: user.company_id,
      view_right: user.view_right,
      edit_right: user.edit_right,
      show_cost: user.show_cost,
      show_price: user.show_price,
      Owner: isOwner,
      Admin: isAdmin,
      Store: isStore,
      Supplier: isSupplier,
      Customer: isCustomer,
      Salesman: isSalesman,
      canViewAllStores: Boolean(isOwner || isAdmin),
      GP: isOwner ? { all: 1 } : effectiveProfile.GP,
      permissions: effectiveProfile.permissions,
      userOverrides: effectiveProfile.userOverrides
    };

    // Authoritative permission check helper on req (supports single key or array of keys + AURA_v1 aliases)
    req.can = (permissionKey) => {
      if (req.Owner) return true;
      return accessControlService.checkPermissionFromProfile(effectiveProfile, permissionKey, false);
    };

    req.branches = allowedBranches;
    req.branchIds = allowedBranches.map(b => Number(b.id)).filter(Boolean);
    req.warehouses = allowedWarehouses;
    req.warehouseIds = allowedWarehouses.map(w => Number(w.id)).filter(Boolean);
    applyStoreScopeToRequest(req);

    next();
  } catch (err) {
    console.error('[Auth Middleware Error]', err);
    return sendError(res, 'Authorization verification failed', 500);
  }
};

/**
 * 2. Granular Server-Side Permission Check
 * Modeled on CodeIgniter 3 controller permission checks:
 *   if (!$this->Owner && !$this->Admin && !$this->GP['products-cost'])
 */
const requirePermission = (permissionKey) => {
  return async (req, res, next) => {
    if (!req.user) {
      return sendError(res, 'Unauthenticated', 401);
    }

    // Root Owner bypasses checks automatically
    if (req.Owner || Number(req.user.group_id) === 1 || Number(req.user.level) === 1 || req.user.role === 'owner') {
      return next();
    }

    // Check unified effective permissions (Group + Per-User Overrides where DENY always wins)
    if (typeof req.can === 'function') {
      if (req.can(permissionKey)) {
        return next();
      }
      const keyLabel = Array.isArray(permissionKey) ? permissionKey.join(' / ') : permissionKey;
      return sendError(res, `Access denied: Missing required permission '${keyLabel}'`, 403);
    }

    // Fallback live database check via unified accessControlService
    const hasPerm = await accessControlService.userCan(req.user.id, permissionKey);
    if (hasPerm) {
      return next();
    }

    const keyLabel = Array.isArray(permissionKey) ? permissionKey.join(' / ') : permissionKey;
    return sendError(res, `Access denied: Missing required permission '${keyLabel}'`, 403);
  };
};

/**
 * 3. Enforce Role-based access ('owner' or level 1 always passes)
 */
const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, 'Unauthenticated', 401);
    }

    const userRoleLower = (req.user.role || '').toLowerCase();
    const userGroupLower = (req.user.group_name || '').toLowerCase();

    // Super-admin bypass (Owner / group_id 1 / level 1)
    if (
      req.Owner ||
      req.user.Owner ||
      Number(req.user.group_id) === 1 ||
      Number(req.user.level) === 1 ||
      userRoleLower === 'owner' ||
      userGroupLower === 'owner'
    ) {
      return next();
    }

    const flatRoles = allowedRoles.flat().map(r => String(r).toLowerCase());

    // Administrator bypass when 'admin' is allowed (supports group_id 2 / level 2 / renamed admin group)
    if (
      flatRoles.includes('admin') &&
      (
        req.Admin ||
        req.user.Admin ||
        Number(req.user.group_id) === 2 ||
        Number(req.user.level) === 2 ||
        userRoleLower === 'admin' ||
        userGroupLower === 'admin'
      )
    ) {
      return next();
    }

    if (flatRoles.includes(userRoleLower) || (userGroupLower && flatRoles.includes(userGroupLower))) {
      return next();
    }

    const activeRole = req.user.group_name || req.user.role || 'unknown';
    return sendError(res, `Access denied for role '${activeRole}'. Requires one of roles: [${flatRoles.join(', ')}]`, 403);
  };
};

/**
 * 4. Check if an ERP Module (or any of a list of modules) is enabled in aura_module_settings
 */
const checkModuleEnabled = (moduleKey) => {
  return async (req, res, next) => {
    try {
      const keys = Array.isArray(moduleKey) ? moduleKey : [moduleKey];
      const placeholders = keys.map(() => '?').join(', ');
      const [rows] = await db.query(
        `SELECT module_key, is_enabled FROM aura_module_settings WHERE module_key IN (${placeholders})`,
        keys
      );

      if (rows && rows.length > 0) {
        const anyEnabled = rows.some((r) => Number(r.is_enabled) === 1);
        if (!anyEnabled) {
          // If 'people' is requested and any ERP module is enabled, allow People Directory access
          if (keys.includes('people')) {
            const [anyBiz] = await db.query(
              "SELECT id FROM aura_module_settings WHERE is_enabled = 1 AND module_key NOT IN ('settings','dashboard') LIMIT 1"
            );
            if (anyBiz && anyBiz.length > 0) return next();
          }
          return sendError(res, `Module '${keys.join(' / ')}' is currently disabled in ERP settings.`, 403);
        }
      }

      next();
    } catch (err) {
      next();
    }
  };
};

/**
 * Resolve Active Store / Multi-Store Scope for a Request
 * - Owner / Super Admin / System Creator (group_id 1|2, level <= 2):
 *     canViewAllStores = true -> supports 'all' (unrestricted) OR any specific store ID
 * - Branch / Store Staff:
 *     canViewAllStores = false -> strictly restricted to req.branchIds (assigned stores only)
 */
function applyStoreScopeToRequest(req) {
  const user = req.user || null;
  const roleName = String(user?.role || user?.group_name || '').toLowerCase();
  const username = String(user?.username || '').toLowerCase();
  const groupId = Number(user?.group_id || 0);
  const level = Number(user?.level || 99);

  const canViewAllStores = Boolean(
    req.Owner ||
    req.Admin ||
    groupId === 1 ||
    groupId === 2 ||
    level <= 2 ||
    roleName === 'owner' ||
    roleName === 'admin' ||
    roleName === 'developer' ||
    username === 'admin' ||
    username === 'aurasupply' ||
    username === 'sbcsolutions'
  );

  const rawRequested =
    req.query?.biller_id ??
    req.query?.shop_id ??
    req.query?.store_id ??
    req.headers?.['x-active-biller-id'] ??
    null;

  const normalizedReq =
    rawRequested === null || rawRequested === undefined
      ? ''
      : String(rawRequested).trim().toLowerCase();

  const requestedNumericId =
    normalizedReq && normalizedReq !== 'all' && normalizedReq !== '0' && /^\d+$/.test(normalizedReq)
      ? Number(normalizedReq)
      : null;

  const allowedBranchIds = Array.isArray(req.branchIds)
    ? req.branchIds.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0)
    : [];

  let mode = 'all';
  let activeBillerId = null;
  let effectiveBillerIds = null;

  if (!user) {
    // Unauthenticated/legacy admin route fallback: still honor explicit store filter header/query when valid
    if (requestedNumericId) {
      mode = 'single';
      activeBillerId = requestedNumericId;
      effectiveBillerIds = [requestedNumericId];
    } else {
      mode = 'all';
      activeBillerId = null;
      effectiveBillerIds = null;
    }
  } else if (canViewAllStores) {
    if (requestedNumericId) {
      mode = 'single';
      activeBillerId = requestedNumericId;
      effectiveBillerIds = [requestedNumericId];
    } else {
      mode = 'all';
      activeBillerId = null;
      effectiveBillerIds = null;
    }
  } else {
    // Strict store isolation for non-owner / branch staff
    if (requestedNumericId && allowedBranchIds.includes(requestedNumericId)) {
      mode = 'single';
      activeBillerId = requestedNumericId;
      effectiveBillerIds = [requestedNumericId];
    } else if (allowedBranchIds.length === 1) {
      mode = 'single';
      activeBillerId = allowedBranchIds[0];
      effectiveBillerIds = [allowedBranchIds[0]];
    } else if (allowedBranchIds.length > 1) {
      mode = 'multi';
      activeBillerId = null;
      effectiveBillerIds = [...allowedBranchIds];
    } else {
      mode = 'none';
      activeBillerId = -1;
      effectiveBillerIds = [-1];
    }
  }

  req.canViewAllStores = canViewAllStores;
  req.isUnrestrictedBranch = canViewAllStores && mode === 'all';
  req.activeBillerId = activeBillerId;
  req.effectiveBillerIds = effectiveBillerIds;
  req.storeScope = {
    canViewAllStores,
    mode,
    activeBillerId,
    effectiveBillerIds,
    allowedBranchIds,
  };

  return req.storeScope;
}

/**
 * Helper to build parameterized SQL clause for store scoping on a biller_id column
 */
function buildStoreSqlFilter(col = 'biller_id', storeScope = null) {
  if (!storeScope || !Array.isArray(storeScope.effectiveBillerIds)) {
    return { clause: '', params: [] };
  }
  const ids = storeScope.effectiveBillerIds;
  if (ids.length === 0) {
    return { clause: 'AND 1 = 0', params: [] };
  }
  if (ids.length === 1) {
    return { clause: `AND ${col} = ?`, params: [ids[0]] };
  }
  return {
    clause: `AND ${col} IN (${ids.map(() => '?').join(', ')})`,
    params: [...ids],
  };
}

/**
 * Non-blocking Global /api/admin Store Context Middleware
 * Decodes JWT (if present) and attaches req.storeScope & req.activeBillerId for every /api/admin/* route
 */
const attachStoreContext = async (req, res, next) => {
  try {
    if (!req.user) {
      const authHeader = req.headers.authorization;
      let token = null;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.split(' ')[1];
      } else if (req.cookies) {
        token = req.cookies[authConfig.session.adminCookieName] || req.cookies['token'] || null;
      }

      if (token) {
        try {
          const decoded = jwt.verify(token, JWT_SECRET);
          const userId = decoded?.id || decoded?.user_id || decoded?.data?.profile?.id || decoded?.data?.id;
          if (userId) {
            const [rows] = await db.query(`
              SELECT u.id, u.username, u.email, u.first_name, u.last_name, u.group_id,
                     u.biller_id, u.warehouse_id, u.company_id, u.show_cost, u.show_price,
                     g.name AS group_name, g.level AS group_level
              FROM aura_users u
              LEFT JOIN aura_groups g ON g.id = u.group_id
              WHERE u.id = ? AND u.deleted_at IS NULL
              LIMIT 1
            `, [userId]);

            if (rows && rows[0]) {
              const u = rows[0];
              const roleName = String(u.group_name || '').toLowerCase();
              const isOwner = Number(u.group_id) === 1 || Number(u.group_level) === 1 || roleName === 'owner';
              const isAdmin = Number(u.group_id) === 2 || Number(u.group_level) === 2 || roleName === 'admin';
              const [allowedBranches, effectiveProfile] = await Promise.all([
                accessControlService.getUserAllowedBranches(u.id, u.group_level, u.biller_id),
                accessControlService.getEffectiveUserPermissionProfile(u.id, u.group_id, u.group_level, { groupName: u.group_name })
              ]);

              req.Owner = isOwner;
              req.Admin = isAdmin;
              req.user_id = u.id;
              req.GP = isOwner ? { all: 1 } : effectiveProfile.GP;
              req.permissions = effectiveProfile.permissions;
              req.userOverrides = effectiveProfile.userOverrides;
              req.can = (permissionKey) => {
                if (req.Owner) return true;
                return accessControlService.checkPermissionFromProfile(effectiveProfile, permissionKey, false);
              };
              req.user = {
                ...u,
                user_id: u.id,
                role: u.group_name || 'user',
                level: u.group_level,
                Owner: isOwner,
                Admin: isAdmin,
                canViewAllStores: Boolean(isOwner || isAdmin),
                GP: isOwner ? { all: 1 } : effectiveProfile.GP,
                permissions: effectiveProfile.permissions,
                userOverrides: effectiveProfile.userOverrides,
              };
              req.branches = allowedBranches;
              req.branchIds = allowedBranches.map((b) => Number(b.id)).filter(Boolean);
            }
          }
        } catch {
          // Ignore invalid/expired token here; protected routes enforce 401 inside authenticate
        }
      }
    }

    applyStoreScopeToRequest(req);
  } catch (err) {
    console.warn('[StoreContext Middleware Warning]', err.message);
  }
  return next();
};

/**
 * 5. Branch Scope Filter
 */
const branchScopeFilter = (req, res, next) => {
  applyStoreScopeToRequest(req);
  next();
};

/**
 * 6. Require Administrative Role Guard
 * Strictly blocks any account with the 'customer' role or without admin login capability
 */
const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return sendError(res, 'Authentication required', 401);
  }

  const role = (req.user.role || req.user.group_name || '').toLowerCase();
  const groupId = Number(req.user.group_id);
  const allowAdminLogin = req.user.allow_admin_login !== undefined ? Number(req.user.allow_admin_login) : null;

  if (role === 'customer' || groupId === 4 || allowAdminLogin === 0 || req.Customer) {
    return sendError(
      res,
      'Access denied: Customer accounts are strictly prohibited from accessing administrative endpoints.',
      403,
      { code: 'FORBIDDEN_CUSTOMER' }
    );
  }

  next();
};

module.exports = {
  authenticate,
  requirePermission,
  requireRole,
  requireAdmin,
  checkModuleEnabled,
  branchScopeFilter,
  attachStoreContext,
  applyStoreScopeToRequest,
  buildStoreSqlFilter
};
