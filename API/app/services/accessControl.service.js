const { db } = require('../config/utill/helper');

/**
 * Bidirectional permission alias groups (AURA_v1 legacy keys <-> AuraSupply POS/ERP keys)
 */
const PERMISSION_ALIAS_GROUPS = [
  ['pos-cancel_item', 'remove_item'],
  ['pos-change_price', 'edit_price'],
  ['pos-close_table', 'close_table'],
  ['pos-settings', 'pos_settings'],
  ['pos-printers', 'list_printers'],
];

const PERMISSION_ALIAS_MAP = new Map();
for (const group of PERMISSION_ALIAS_GROUPS) {
  for (const key of group) {
    PERMISSION_ALIAS_MAP.set(key, group.filter((k) => k !== key));
  }
}

function getPermissionAliases(permissionKey) {
  return PERMISSION_ALIAS_MAP.get(permissionKey) || [];
}

/**
 * Maps raw aura_permission_keys.module values onto AuraSupply's canonical ERP modules
 * (aligned with AuraTheme/src/data/erpModules.js & aura_module_settings)
 */
const RAW_MODULE_TO_ERP_MODULE = {
  pos: 'pos',
  pos_settings: 'pos',
  list_printers: 'pos',
  tables: 'pos',
  remove_item: 'pos',
  edit_price: 'pos',
  close_table: 'pos',
  unlimited: 'pos',

  inventory: 'inventory',
  products: 'inventory',
  transfers: 'inventory',
  stock_received: 'inventory',
  reward_exchange: 'inventory',
  brands: 'inventory',
  categories: 'inventory',
  units: 'inventory',
  variants: 'inventory',
  warehouses: 'inventory',

  procurement: 'procurement',
  purchases: 'procurement',
  purchases_order: 'procurement',
  purchases_request: 'procurement',
  purchase_request: 'procurement',
  suppliers: 'procurement',
  supplier_opening_balances: 'procurement',

  sales: 'sales',
  quotes: 'sales',
  sales_order: 'sales',
  sale_order: 'sales',
  returns: 'sales',
  change_date: 'sales',
  change_invoiceNo: 'sales',

  store_sales: 'store_sales',
  store_sales_order: 'store_sales',

  assets: 'asset',
  asset: 'asset',
  leasing: 'leasing',
  rental: 'leasing',
  repairs: 'repairs',
  repair: 'repairs',

  concretes: 'concretes',
  concrete: 'concretes',
  truckings: 'truckings',
  drivers: 'truckings',
  clearances: 'clearances',
  clearance: 'clearances',
  projects: 'projects',
  project: 'projects',
  workorder: 'workorder',
  manufaturing: 'workorder',

  clinic: 'clinic',
  schools: 'schools',
  school: 'schools',
  rooms: 'rooms',
  room: 'rooms',
  hotel_apartment: 'rooms',
  tickets: 'tickets',
  e_ticket: 'tickets',
  express: 'tickets',
  gym: 'gym',
  memberships: 'gym',
  trainees: 'gym',
  trainers: 'gym',
  workouts: 'gym',
  class: 'gym',
  category: 'gym',

  crm: 'crm',
  customers: 'crm',
  leads: 'crm',
  customer_groups: 'crm',
  customer_price: 'crm',
  customer_opening_balances: 'crm',

  people: 'people',
  users: 'people',
  auth: 'people',

  hr: 'hr',
  attendance: 'attendance',
  attendances: 'attendance',
  schedules: 'attendance',
  payroll: 'payroll',
  payrolls: 'payroll',

  accounting: 'accounting',
  accounts: 'accounting',
  account: 'accounting',
  account_report: 'accounting',
  account_setting: 'accounting',
  bank_reconcile: 'accounting',
  loans: 'loans',
  loan: 'loans',
  pawns: 'pawns',
  pawn: 'pawns',
  savings: 'savings',
  saving: 'savings',
  installments: 'installments',
  installment: 'installments',
  property: 'property',
  commission: 'commission',
  saleman_targets: 'commission',
  money_change: 'money_change',
  currencies: 'money_change',
  exchange: 'money_change',
  tax: 'tax',
  taxs: 'tax',
  tax_rates: 'tax',
  expenses: 'expenses',
  expense: 'expenses',

  companies: 'companies',
  billers: 'companies',
  calendar: 'calendar',
  'front-end': 'front-end',
  web: 'front-end',
  ecommerce: 'front-end',
  emenu: 'emenu',
  telegram: 'telegram',
  reports: 'reports',
  eports: 'reports',

  settings: 'settings',
  system_settings: 'settings',
  group_permissions: 'settings',
  backups: 'settings',
  email_templates: 'settings',
  change_logo: 'settings',
  payment_terms: 'settings',
  price_groups: 'settings',
  areas: 'settings',
  activitys: 'settings',
  levels: 'settings',
  bulk_actions: 'settings',
};

function mapToErpModule(rawModule, permissionKey = '') {
  const m = String(rawModule || '').trim();
  if (RAW_MODULE_TO_ERP_MODULE[m]) return RAW_MODULE_TO_ERP_MODULE[m];
  const prefix = String(permissionKey || '').split('-')[0].trim();
  if (RAW_MODULE_TO_ERP_MODULE[prefix]) return RAW_MODULE_TO_ERP_MODULE[prefix];
  return m || 'settings';
}

function isOwnerContext(groupId, groupLevel, roleName = '') {
  const r = String(roleName || '').toLowerCase();
  return Number(groupId) === 1 || Number(groupLevel) === 1 || r === 'owner' || r === 'super_admin';
}

/**
 * Authoritative Effective User Permission Profile
 * Single Source of Truth across login, profile, middleware, POS, and Permission Matrix UI.
 * Evaluates:
 *   1. Owner (group_id = 1 / level = 1) -> full unrestricted bypass
 *   2. Base Role permissions (aura_group_permissions where allowed = 1)
 *   3. Per-User Overrides (aura_user_permissions where effect = 'allow' | 'deny'; DENY ALWAYS WINS)
 *   4. Bidirectional AURA_v1 alias synchronization (pos-cancel_item <-> remove_item, etc.)
 */
async function getEffectiveUserPermissionProfile(userId, groupId, groupLevel, options = {}) {
  const roleName = options.role || options.groupName || '';
  const owner = isOwnerContext(groupId, groupLevel, roleName);

  try {
    if (owner) {
      const [allKeys] = await db.query(
        'SELECT permission_key FROM aura_permission_keys WHERE is_active = 1'
      );
      const keys = allKeys.map((k) => k.permission_key);
      const GP = { all: 1 };
      for (const k of keys) GP[k] = 1;
      return {
        isOwner: true,
        permissions: keys,
        GP,
        groupPermissions: keys,
        userOverrides: {},
      };
    }

    // 1. Base role permissions from aura_group_permissions
    const [groupPerms] = await db.query(`
      SELECT gp.permission_key
      FROM aura_group_permissions gp
      JOIN aura_permission_keys pk ON pk.permission_key = gp.permission_key
      WHERE gp.group_id = ? AND gp.allowed = 1 AND pk.is_active = 1
    `, [groupId || 0]);

    const groupAllowedSet = new Set(groupPerms.map((p) => p.permission_key));

    // Propagate legacy alias pairs at group level
    for (const key of Array.from(groupAllowedSet)) {
      for (const alias of getPermissionAliases(key)) {
        groupAllowedSet.add(alias);
      }
    }

    // 2. Per-user explicit overrides from aura_user_permissions
    const [overrides] = await db.query(
      'SELECT permission_key, effect FROM aura_user_permissions WHERE user_id = ?',
      [userId || 0]
    );

    const userOverrides = {};
    for (const ov of overrides || []) {
      if (ov.permission_key && (ov.effect === 'allow' || ov.effect === 'deny')) {
        userOverrides[ov.permission_key] = ov.effect;
      }
    }

    // 3. Compute effective allowed set (Allow first, then DENY ALWAYS WINS including aliases)
    const allowedSet = new Set(groupAllowedSet);
    const explicitDenySet = new Set();

    for (const [key, effect] of Object.entries(userOverrides)) {
      if (effect === 'deny') {
        explicitDenySet.add(key);
        for (const alias of getPermissionAliases(key)) {
          explicitDenySet.add(alias);
        }
      }
    }

    for (const [key, effect] of Object.entries(userOverrides)) {
      if (effect === 'allow' && !explicitDenySet.has(key)) {
        allowedSet.add(key);
        for (const alias of getPermissionAliases(key)) {
          if (!explicitDenySet.has(alias)) {
            allowedSet.add(alias);
          }
        }
      }
    }

    for (const deniedKey of explicitDenySet) {
      allowedSet.delete(deniedKey);
    }

    // 4. Build authoritative GP map (1 for effective allow, 0 for explicit deny)
    const GP = {};
    for (const key of allowedSet) {
      GP[key] = 1;
    }
    for (const deniedKey of explicitDenySet) {
      GP[deniedKey] = 0;
    }

    return {
      isOwner: false,
      permissions: Array.from(allowedSet),
      GP,
      groupPermissions: Array.from(groupAllowedSet),
      userOverrides,
    };
  } catch (err) {
    console.error('[getEffectiveUserPermissionProfile error]:', err.message);
    return {
      isOwner: owner,
      permissions: [],
      GP: owner ? { all: 1 } : {},
      groupPermissions: [],
      userOverrides: {},
    };
  }
}

/**
 * Evaluate permission against an already-loaded effective profile / GP map
 */
function checkPermissionFromProfile(profileOrGP, permissionKey, isOwner = false) {
  if (isOwner) return true;
  if (!permissionKey) return false;

  const keysToCheck = Array.isArray(permissionKey) ? permissionKey : [permissionKey];
  const expanded = new Set();
  for (const k of keysToCheck) {
    if (!k) continue;
    expanded.add(k);
    for (const alias of getPermissionAliases(k)) {
      expanded.add(alias);
    }
  }

  const gp = profileOrGP?.GP || profileOrGP || {};
  const permArr = Array.isArray(profileOrGP?.permissions) ? profileOrGP.permissions : null;

  for (const k of expanded) {
    if (gp[k] === 0 || gp[k] === false) continue;
    if (gp[k] === 1 || gp[k] === true || gp[k] === '1') return true;
    if (permArr && permArr.includes(k)) return true;
  }
  return false;
}

/**
 * Check if a user has a specific permission key (handles Owner bypass, aliases & overrides)
 */
async function userCan(userId, permissionKey) {
  if (!userId || !permissionKey) return false;
  try {
    const [rows] = await db.query(`
      SELECT u.id, u.group_id, u.status, u.active, u.role, g.name AS group_name, g.level AS group_level
      FROM aura_users u
      LEFT JOIN aura_groups g ON g.id = u.group_id
      WHERE u.id = ? AND u.deleted_at IS NULL
      LIMIT 1
    `, [userId]);

    if (!rows || rows.length === 0) return false;
    const u = rows[0];
    if (u.active === 0 || (u.status && u.status !== 'active')) return false;

    const profile = await getEffectiveUserPermissionProfile(u.id, u.group_id, u.group_level, {
      role: u.role,
      groupName: u.group_name,
    });
    return checkPermissionFromProfile(profile, permissionKey, profile.isOwner);
  } catch (err) {
    console.error(`[userCan check error for user ${userId}, key ${permissionKey}]:`, err.message);
    return false;
  }
}

/**
 * Get all active permission keys allowed for a user
 */
async function getUserAllowedPermissions(userId, groupId, groupLevel, options = {}) {
  const profile = await getEffectiveUserPermissionProfile(userId, groupId, groupLevel, options);
  return profile.permissions;
}

/**
 * Get complete per-user matrix state for Admin UI (user info + role defaults + user overrides + effective)
 */
async function getUserPermissionMatrix(userId) {
  const uid = Number(userId);
  const [users] = await db.query(`
    SELECT u.id, u.username, u.email, u.first_name, u.last_name, u.name_kh, u.phone,
           u.group_id, u.status, u.active, u.allow_discount, u.show_cost, u.show_price,
           g.name AS group_name, g.description AS group_description, g.level AS group_level
    FROM aura_users u
    LEFT JOIN aura_groups g ON g.id = u.group_id
    WHERE u.id = ? AND u.deleted_at IS NULL
    LIMIT 1
  `, [uid]);

  if (!users || users.length === 0) return null;
  const user = users[0];

  const profile = await getEffectiveUserPermissionProfile(user.id, user.group_id, user.group_level, {
    groupName: user.group_name,
  });

  const [overrideRows] = await db.query(`
    SELECT up.permission_key, up.effect, up.created_at, pk.module, pk.label
    FROM aura_user_permissions up
    LEFT JOIN aura_permission_keys pk ON pk.permission_key = up.permission_key
    WHERE up.user_id = ?
    ORDER BY up.permission_key ASC
  `, [uid]);

  return {
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      name_kh: user.name_kh,
      name: `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.username,
      phone: user.phone,
      group_id: user.group_id,
      role: user.group_name || 'staff',
      group_name: user.group_name || 'staff',
      group_description: user.group_description || '',
      level: user.group_level,
      status: user.status,
      isOwner: profile.isOwner,
      allow_discount: user.allow_discount,
      show_cost: user.show_cost,
      show_price: user.show_price,
    },
    isOwner: profile.isOwner,
    groupPermissions: profile.groupPermissions,
    overrides: overrideRows,
    overridesMap: profile.userOverrides,
    effectivePermissions: profile.permissions,
    effectiveGP: profile.GP,
  };
}

/**
 * Upsert or bulk-replace per-user permission overrides, keeping AURA_v1 aliases & aura_users flags in sync
 */
async function saveUserPermissionOverrides(userId, payload = {}, actorUserId = null) {
  const uid = Number(userId);
  if (!uid) throw new Error('Invalid user ID');

  // Mode A: Single-key patch ({ permissionKey, effect: 'allow'|'deny'|'inherit'|'clear'|null })
  if (payload.permissionKey) {
    const key = String(payload.permissionKey).trim();
    const effect = payload.effect;
    const keysToTouch = [key, ...getPermissionAliases(key)];

    if (!effect || effect === 'inherit' || effect === 'clear') {
      await db.query(
        'DELETE FROM aura_user_permissions WHERE user_id = ? AND permission_key IN (?)',
        [uid, keysToTouch]
      );
    } else if (effect === 'allow' || effect === 'deny') {
      for (const k of keysToTouch) {
        await db.query(
          `INSERT INTO aura_user_permissions (user_id, permission_key, effect, created_by, created_at)
           VALUES (?, ?, ?, ?, NOW())
           ON DUPLICATE KEY UPDATE effect = VALUES(effect), created_by = VALUES(created_by), created_at = NOW()`,
          [uid, k, effect, actorUserId]
        );
      }
    }
  } else {
    // Mode B: Bulk replace ({ overrides: [{ permission_key, effect }] or Record<key, 'allow'|'deny'> })
    const normalizedMap = new Map();
    const rawOverrides = payload.overrides;

    if (Array.isArray(rawOverrides)) {
      for (const ov of rawOverrides) {
        const k = String(ov?.permission_key || ov?.permissionKey || '').trim();
        const eff = ov?.effect;
        if (k && (eff === 'allow' || eff === 'deny')) {
          normalizedMap.set(k, eff);
        }
      }
    } else if (rawOverrides && typeof rawOverrides === 'object') {
      for (const [k, eff] of Object.entries(rawOverrides)) {
        if (k && (eff === 'allow' || eff === 'deny')) {
          normalizedMap.set(k.trim(), eff);
        }
      }
    }

    // Expand aliases cleanly (deny wins if conflict)
    const expandedMap = new Map(normalizedMap);
    for (const [k, eff] of normalizedMap.entries()) {
      for (const alias of getPermissionAliases(k)) {
        if (!expandedMap.has(alias) || eff === 'deny') {
          expandedMap.set(alias, eff);
        }
      }
    }

    await db.query('DELETE FROM aura_user_permissions WHERE user_id = ?', [uid]);

    const entries = Array.from(expandedMap.entries());
    if (entries.length > 0) {
      const values = entries.map(([k, eff]) => [uid, k, eff, actorUserId]);
      const chunkSize = 200;
      for (let i = 0; i < values.length; i += chunkSize) {
        await db.query(
          `INSERT INTO aura_user_permissions (user_id, permission_key, effect, created_by, created_at)
           VALUES ${values.slice(i, i + chunkSize).map(() => '(?, ?, ?, ?, NOW())').join(', ')}`,
          values.slice(i, i + chunkSize).flat()
        );
      }
    }
  }

  // Sync legacy aura_users quick flags (allow_discount, show_cost, show_price) with effective profile
  const matrix = await getUserPermissionMatrix(uid);
  if (matrix && !matrix.isOwner) {
    const effSet = new Set(matrix.effectivePermissions);
    const allowDiscountFlag = (effSet.has('pos-product_discount') || effSet.has('pos-order_discount')) ? 1 : 0;
    const showCostFlag = effSet.has('products-cost') ? 1 : 0;
    const showPriceFlag = effSet.has('products-price') ? 1 : 0;
    await db.query(
      'UPDATE aura_users SET allow_discount = ?, show_cost = ?, show_price = ? WHERE id = ?',
      [allowDiscountFlag, showCostFlag, showPriceFlag, uid]
    ).catch(() => {});
  }

  return matrix;
}

/**
 * Get allowed branches / stores / shops for a user
 * If level <= 2 (owner/admin/system creator), user has access to ALL active stores & billers.
 * Otherwise, returns branches assigned in aura_user_billers (with fallback to aura_users.biller_id).
 * @param {number} userId
 * @param {number} groupLevel
 * @param {number|null} fallbackBillerId
 * @returns {Promise<Array<{ id: number, name: string, code: string, company_type: string, is_default: boolean }>>}
 */
async function getUserAllowedBranches(userId, groupLevel, fallbackBillerId = null) {
  try {
    if (Number(groupLevel) <= 2) {
      // Owner or Super Admin sees EVERY active store / branch / biller across the system
      const [allBranches] = await db.query(`
        SELECT id, name, company, code, slug, store_slug, city, address, phone, email, logo,
               warehouse_id, company_type, group_name, status, 1 AS is_default
        FROM aura_companies
        WHERE (
            (group_name = 'biller' AND group_id IS NULL)
            OR company_type IN ('branch','store','shop','biller')
          )
          AND (status = 'active' OR status IS NULL)
          AND deleted_at IS NULL
        ORDER BY id ASC
      `);
      return allBranches;
    }

    // Standard staff: query assigned branches via aura_user_billers
    const [assigned] = await db.query(`
      SELECT c.id, c.name, c.company, c.code, c.slug, c.store_slug, c.city, c.address, c.phone, c.email, c.logo,
             c.warehouse_id, c.company_type, c.group_name, c.status, ub.is_default
      FROM aura_user_billers ub
      JOIN aura_companies c ON c.id = ub.biller_id
      WHERE ub.user_id = ?
        AND (c.status = 'active' OR c.status IS NULL)
        AND c.deleted_at IS NULL
      ORDER BY ub.is_default DESC, c.id ASC
    `, [userId]);

    if (assigned && assigned.length > 0) {
      return assigned;
    }

    // Fallback to user's direct biller_id if assigned in aura_users
    if (fallbackBillerId && Number(fallbackBillerId) > 0) {
      const [direct] = await db.query(`
        SELECT id, name, company, code, slug, store_slug, city, address, phone, email, logo,
               warehouse_id, company_type, group_name, status, 1 AS is_default
        FROM aura_companies
        WHERE id = ?
          AND (
            (group_name = 'biller' AND group_id IS NULL)
            OR company_type IN ('branch','store','shop','biller')
          )
          AND (status = 'active' OR status IS NULL)
          AND deleted_at IS NULL
        LIMIT 1
      `, [Number(fallbackBillerId)]);
      if (direct && direct.length > 0) {
        return direct;
      }
    }

    return [];
  } catch (err) {
    console.error('[getUserAllowedBranches error]:', err.message);
    return [];
  }
}

/**
 * Parse comma-separated warehouse_id values (AURA_v1 multi_warehouse format e.g. "1,8,12")
 */
function parseWarehouseIdList(rawVal) {
  if (!rawVal) return [];
  if (Array.isArray(rawVal)) {
    return rawVal.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
  }
  return String(rawVal)
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
}

/**
 * Get allowed warehouses (Groups + Sub-Warehouses) for a user.
 * Algorithm aligned with AURA_v1 Auth.php + extended with Warehouse Group -> Sub-Warehouse inheritance:
 *  - Owner / Super Admin (level <= 2): access to ALL active warehouses & warehouse groups.
 *  - Standard staff: combines aura_user_warehouses + legacy aura_users.warehouse_id (comma-separated).
 *    Assigning a user to a Warehouse Group automatically expands access to all child Sub-Warehouses.
 */
async function getUserAllowedWarehouses(userId, groupLevel, fallbackWarehouseId = null) {
  try {
    const [allWarehouses] = await db.query(`
      SELECT id, code, name, parent_id, COALESCE(is_group, 0) AS is_group,
             biller_id, address, phone, email, atten_name, price_group_id,
             default_currency, overselling, saleable, COALESCE(status, 'active') AS status
      FROM aura_warehouses
      WHERE COALESCE(status, 'active') = 'active'
      ORDER BY COALESCE(is_group, 0) DESC, COALESCE(parent_id, id) ASC, id ASC
    `);

    if (!allWarehouses || allWarehouses.length === 0) return [];

    if (Number(groupLevel) <= 2) {
      return allWarehouses.map((w) => ({
        ...w,
        is_group: Number(w.is_group) === 1,
        can_manage: true,
        can_transfer: true,
        can_adjust: true,
        is_default: false,
      }));
    }

    const permMap = new Map();
    const directIds = new Set();

    try {
      const [uwRows] = await db.query(
        'SELECT warehouse_id, can_manage, can_transfer, can_adjust, is_default FROM aura_user_warehouses WHERE user_id = ?',
        [userId]
      );
      for (const row of uwRows || []) {
        const wid = Number(row.warehouse_id);
        if (wid > 0) {
          directIds.add(wid);
          permMap.set(wid, {
            can_manage: Number(row.can_manage) === 1,
            can_transfer: Number(row.can_transfer) === 1,
            can_adjust: Number(row.can_adjust) === 1,
            is_default: Number(row.is_default) === 1,
          });
        }
      }
    } catch (_) {}

    // Backward-compatible fallback to AURA_v1 comma-separated aura_users.warehouse_id
    if (directIds.size === 0) {
      for (const wid of parseWarehouseIdList(fallbackWarehouseId)) {
        directIds.add(wid);
        permMap.set(wid, { can_manage: true, can_transfer: true, can_adjust: true, is_default: false });
      }
    }

    if (directIds.size === 0) return [];

    // BFS hierarchical expansion: assigning a Warehouse Group automatically grants access to its child Sub-Warehouses
    const allowedIds = new Set(directIds);
    const queue = Array.from(directIds);
    while (queue.length > 0) {
      const currentParentId = queue.shift();
      const parentPerms = permMap.get(currentParentId) || {
        can_manage: true,
        can_transfer: true,
        can_adjust: true,
        is_default: false,
      };
      for (const w of allWarehouses) {
        if (w.parent_id && Number(w.parent_id) === Number(currentParentId) && !allowedIds.has(Number(w.id))) {
          allowedIds.add(Number(w.id));
          if (!permMap.has(Number(w.id))) {
            permMap.set(Number(w.id), { ...parentPerms, is_default: false });
          }
          queue.push(Number(w.id));
        }
      }
    }

    return allWarehouses
      .filter((w) => allowedIds.has(Number(w.id)))
      .map((w) => {
        const p = permMap.get(Number(w.id)) || {
          can_manage: true,
          can_transfer: true,
          can_adjust: true,
          is_default: false,
        };
        return {
          ...w,
          is_group: Number(w.is_group) === 1,
          ...p,
        };
      });
  } catch (err) {
    console.error('[getUserAllowedWarehouses error]:', err.message);
    return [];
  }
}

/**
 * Sync a user's warehouse assignments in aura_user_warehouses and legacy aura_users.warehouse_id
 */
async function syncUserWarehouseAssignments(userId, warehouseEntries = []) {
  const uid = Number(userId);
  if (!uid) return [];

  const normalized = [];
  const seen = new Set();
  for (const entry of warehouseEntries || []) {
    const wid = typeof entry === 'object' ? Number(entry.warehouse_id || entry.id) : Number(entry);
    if (!Number.isInteger(wid) || wid <= 0 || seen.has(wid)) continue;
    seen.add(wid);
    normalized.push({
      warehouse_id: wid,
      can_manage: typeof entry === 'object' && entry.can_manage !== undefined ? (entry.can_manage ? 1 : 0) : 1,
      can_transfer: typeof entry === 'object' && entry.can_transfer !== undefined ? (entry.can_transfer ? 1 : 0) : 1,
      can_adjust: typeof entry === 'object' && entry.can_adjust !== undefined ? (entry.can_adjust ? 1 : 0) : 1,
      is_default: typeof entry === 'object' && entry.is_default !== undefined ? (entry.is_default ? 1 : 0) : 0,
    });
  }

  await db.query('DELETE FROM aura_user_warehouses WHERE user_id = ?', [uid]);
  for (const item of normalized) {
    await db.query(
      `INSERT INTO aura_user_warehouses (user_id, warehouse_id, can_manage, can_transfer, can_adjust, is_default)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         can_manage = VALUES(can_manage),
         can_transfer = VALUES(can_transfer),
         can_adjust = VALUES(can_adjust),
         is_default = VALUES(is_default)`,
      [uid, item.warehouse_id, item.can_manage, item.can_transfer, item.can_adjust, item.is_default]
    );
  }

  // Keep AURA_v1 comma-separated aura_users.warehouse_id synchronized
  const csv = normalized.map((i) => i.warehouse_id).join(',');
  await db.query('UPDATE aura_users SET warehouse_id = ? WHERE id = ?', [csv, uid]).catch(() => {});
  return normalized.map((i) => i.warehouse_id);
}

/**
 * Log an action to aura_user_audit_trails
 */
async function logAuditTrail({
  userId,
  tableName,
  action,
  recordId = null,
  oldValues = null,
  newValues = null,
  ipAddress = null
}) {
  try {
    const eventVal = ['insert', 'update', 'delete'].includes(String(action || '').toLowerCase())
      ? String(action).toLowerCase()
      : (action === 'create' ? 'insert' : (action === 'delete' || action === 'remove' ? 'delete' : 'update'));

    await db.query(`
      INSERT INTO aura_user_audit_trails (
        user_id, table_name, event, old_values, new_values, ip_address, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, NOW())
    `, [
      userId || null,
      tableName || 'system',
      eventVal,
      oldValues ? JSON.stringify(oldValues) : null,
      newValues ? JSON.stringify(newValues) : null,
      ipAddress || null
    ]);
  } catch (err) {
    // Fail silently so auditing never crashes transaction
    console.warn('[AuditTrail log warning]:', err.message);
  }
}

module.exports = {
  PERMISSION_ALIAS_GROUPS,
  getPermissionAliases,
  mapToErpModule,
  isOwnerContext,
  getEffectiveUserPermissionProfile,
  checkPermissionFromProfile,
  getUserPermissionMatrix,
  saveUserPermissionOverrides,
  userCan,
  getUserAllowedPermissions,
  getUserAllowedBranches,
  getUserAllowedWarehouses,
  syncUserWarehouseAssignments,
  parseWarehouseIdList,
  logAuditTrail
};
