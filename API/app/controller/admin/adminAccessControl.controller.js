const { db } = require('../../config/utill/helper');
const { sendSuccess, sendError, sendPaginated } = require('../../config/utill/response');
const accessControlService = require('../../services/accessControl.service');
const permissionsUtil = require('../../config/utill/permissions');
const { logAuditTrail, mapToErpModule, getPermissionAliases } = accessControlService;

// ==============================================================================
// 1. GROUPS & ROLE MANAGEMENT
// ==============================================================================

/**
 * GET /api/admin/access/groups
 * List all user roles with login/register switches and level
 */
exports.getGroups = async (req, res) => {
  try {
    const [groups] = await db.query(`
      SELECT g.id, g.name, g.description, g.level,
             g.allow_admin_login, g.allow_web_login, g.allow_web_register,
             g.requires_approval, g.is_system, g.created_at, g.updated_at,
             COUNT(u.id) AS user_count
      FROM aura_groups g
      LEFT JOIN aura_users u ON u.group_id = g.id AND u.deleted_at IS NULL
      GROUP BY g.id
      ORDER BY g.level ASC, g.id ASC
    `);

    return sendSuccess(res, groups);
  } catch (err) {
    return sendError(res, 'Failed to fetch user groups', 500, err.message);
  }
};

/**
 * PUT /api/admin/access/groups/:id
 * Update group settings (login switches, approval rules, level)
 */
exports.updateGroup = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      description,
      level,
      allow_admin_login,
      allow_web_login,
      allow_web_register,
      requires_approval
    } = req.body;

    const [existing] = await db.query('SELECT * FROM aura_groups WHERE id = ? LIMIT 1', [id]);
    if (!existing || existing.length === 0) {
      return sendError(res, 'Group not found', 404);
    }

    const updates = [];
    const params = [];

    if (description !== undefined) { updates.push('description = ?'); params.push(description); }
    if (level !== undefined) { updates.push('level = ?'); params.push(level); }
    if (allow_admin_login !== undefined) { updates.push('allow_admin_login = ?'); params.push(allow_admin_login ? 1 : 0); }
    if (allow_web_login !== undefined) { updates.push('allow_web_login = ?'); params.push(allow_web_login ? 1 : 0); }
    if (allow_web_register !== undefined) { updates.push('allow_web_register = ?'); params.push(allow_web_register ? 1 : 0); }
    if (requires_approval !== undefined) { updates.push('requires_approval = ?'); params.push(requires_approval ? 1 : 0); }

    if (updates.length > 0) {
      params.push(id);
      await db.query(`UPDATE aura_groups SET ${updates.join(', ')} WHERE id = ?`, params);

      await logAuditTrail({
        userId: req.user.id,
        tableName: 'aura_groups',
        action: 'update_group_policy',
        recordId: id,
        newValues: req.body,
        ipAddress: req.ip
      });
    }

    return sendSuccess(res, null, 'Group updated successfully');
  } catch (err) {
    return sendError(res, 'Failed to update group', 500, err.message);
  }
};

// ==============================================================================
// 2. PERMISSION KEYS CATALOG & GROUP PERMISSION MATRIX
// ==============================================================================

/**
 * GET /api/admin/access/permission-keys
 * Returns catalogue of all permission keys grouped by current active ERP modules
 */
exports.getPermissionKeys = async (req, res) => {
  try {
    const [[keys], [modSettings]] = await Promise.all([
      db.query(`
        SELECT permission_key, module, action, area, label
        FROM aura_permission_keys
        WHERE is_active = 1
        ORDER BY module ASC, permission_key ASC
      `),
      db.query(`
        SELECT module_key, title, is_enabled, sort_order
        FROM aura_module_settings
        ORDER BY sort_order ASC, id ASC
      `).catch(() => [[]])
    ]);

    const enabledModuleSet = new Set();
    const moduleTitleMap = {};
    for (const m of modSettings || []) {
      const canonical = mapToErpModule(m.module_key);
      if (Number(m.is_enabled) === 1) {
        enabledModuleSet.add(m.module_key);
        enabledModuleSet.add(canonical);
      }
      if (m.title) {
        moduleTitleMap[m.module_key] = m.title;
        if (!moduleTitleMap[canonical]) moduleTitleMap[canonical] = m.title;
      }
    }
    // Always treat core modules as enabled
    ['settings', 'reports', 'people', 'companies', 'calendar', 'pos', 'inventory', 'sales', 'procurement'].forEach((k) => {
      if (enabledModuleSet.size === 0) enabledModuleSet.add(k);
    });

    const enrichedKeys = keys.map((k) => {
      const erpModule = mapToErpModule(k.module, k.permission_key);
      return {
        ...k,
        erp_module: erpModule,
        is_module_enabled: enabledModuleSet.size === 0 ? true : enabledModuleSet.has(erpModule),
      };
    });

    // Group keys by canonical ERP module for UI display
    const moduleMap = {};
    for (const k of enrichedKeys) {
      const mod = k.erp_module || 'settings';
      if (!moduleMap[mod]) {
        moduleMap[mod] = {
          module: mod,
          title: moduleTitleMap[mod] || mod,
          area: k.area,
          is_enabled: k.is_module_enabled,
          keys: []
        };
      }
      moduleMap[mod].keys.push(k);
    }

    return sendSuccess(res, {
      total: enrichedKeys.length,
      keys: enrichedKeys,
      catalog: enrichedKeys,
      grouped: Object.values(moduleMap),
      enabledModules: Array.from(enabledModuleSet),
      moduleSettings: modSettings || []
    });
  } catch (err) {
    return sendError(res, 'Failed to fetch permission keys catalogue', 500, err.message);
  }
};

/**
 * GET /api/admin/access/groups/:id/permissions
 * Get allowed permission keys for a specific group
 */
exports.getGroupPermissions = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await db.query(
      `SELECT gp.permission_key
       FROM aura_group_permissions gp
       JOIN aura_permission_keys pk ON pk.permission_key = gp.permission_key
       WHERE gp.group_id = ? AND gp.allowed = 1 AND pk.is_active = 1`,
      [id]
    );

    const allowedSet = new Set(rows.map((r) => r.permission_key));
    for (const k of Array.from(allowedSet)) {
      for (const alias of getPermissionAliases(k)) {
        allowedSet.add(alias);
      }
    }
    const allowedKeys = Array.from(allowedSet);
    return sendSuccess(res, {
      groupId: Number(id),
      permissions: allowedKeys,
      allowedKeys
    });
  } catch (err) {
    return sendError(res, 'Failed to fetch group permissions', 500, err.message);
  }
};

/**
 * PUT /api/admin/access/groups/:id/permissions
 * Bulk update permission matrix for a group (UPSERT safe + legacy aura_permissions sync)
 */
exports.updateGroupPermissions = async (req, res) => {
  try {
    const groupId = parseInt(req.params.id, 10);
    const rawKeys = req.body.allowedKeys !== undefined ? req.body.allowedKeys : req.body.permissions;

    if (!Array.isArray(rawKeys)) {
      return sendError(res, 'allowedKeys (or permissions) must be an array of permission keys', 400);
    }

    // Safety: owner cannot have permissions restricted
    if (groupId === 1) {
      return sendError(res, 'Root Owner group permissions are hardwired and bypass all checks.', 400);
    }

    // Expand bidirectional AURA_v1 alias pairs
    const allowedSet = new Set(rawKeys.map((k) => String(k || '').trim()).filter(Boolean));
    for (const k of Array.from(allowedSet)) {
      for (const alias of getPermissionAliases(k)) {
        allowedSet.add(alias);
      }
    }
    const finalAllowedKeys = Array.from(allowedSet);

    // 1. Reset all allowed = 0 for this group
    await db.query('UPDATE aura_group_permissions SET allowed = 0 WHERE group_id = ?', [groupId]);

    // 2. Upsert allowed = 1 for all selected keys (supports newly added keys cleanly!)
    if (finalAllowedKeys.length > 0) {
      const chunkSize = 200;
      for (let i = 0; i < finalAllowedKeys.length; i += chunkSize) {
        const chunk = finalAllowedKeys.slice(i, i + chunkSize);
        const placeholders = chunk.map(() => '(?, ?, 1)').join(', ');
        const params = [];
        for (const key of chunk) {
          params.push(groupId, key);
        }
        await db.query(
          `INSERT INTO aura_group_permissions (group_id, permission_key, allowed)
           VALUES ${placeholders}
           ON DUPLICATE KEY UPDATE allowed = 1`,
          params
        );
      }
    }

    // 3. Best-effort sync to legacy wide aura_permissions table so old queries never drift
    try {
      const legacyCols = await permissionsUtil.getPermissionKeys();
      const legacyPayload = {};
      for (const col of legacyCols) {
        legacyPayload[col] = allowedSet.has(col) ? 1 : 0;
      }
      await permissionsUtil.updateGroupPermissions(groupId, legacyPayload);
    } catch (_) {}

    await logAuditTrail({
      userId: req.user.id,
      tableName: 'aura_group_permissions',
      action: 'update_group_matrix',
      recordId: groupId,
      newValues: { totalAllowed: finalAllowedKeys.length },
      ipAddress: req.ip
    });

    return sendSuccess(res, {
      groupId,
      allowedCount: finalAllowedKeys.length,
      permissions: finalAllowedKeys
    }, 'Group permissions matrix saved successfully');
  } catch (err) {
    return sendError(res, 'Failed to save group permissions', 500, err.message);
  }
};

// ==============================================================================
// 3. PER-USER PERMISSION MATRIX & OVERRIDES (aura_user_permissions)
// ==============================================================================

/**
 * GET /api/admin/access/users/:id/overrides
 * GET /api/admin/access/users/:id/matrix
 * GET /api/admin/access/users/:id/permissions
 */
exports.getUserOverrides = async (req, res) => {
  try {
    const { id } = req.params;
    const matrix = await accessControlService.getUserPermissionMatrix(id);
    if (!matrix) {
      return sendError(res, 'User not found', 404);
    }
    return sendSuccess(res, matrix);
  } catch (err) {
    return sendError(res, 'Failed to fetch user permission matrix', 500, err.message);
  }
};

/**
 * PUT /api/admin/access/users/:id/overrides
 * PUT /api/admin/access/users/:id/matrix
 * PUT /api/admin/access/users/:id/permissions
 * Save per-user allow/deny overrides (supports both single-key patch & bulk save; deny always wins)
 */
exports.updateUserOverrides = async (req, res) => {
  try {
    const userId = parseInt(req.params.id, 10);
    if (!userId) {
      return sendError(res, 'Invalid user ID', 400);
    }

    const existing = await accessControlService.getUserPermissionMatrix(userId);
    if (!existing) {
      return sendError(res, 'User not found', 404);
    }
    if (existing.isOwner) {
      return sendError(res, 'Root Owner account permissions cannot be restricted.', 400);
    }

    const updatedMatrix = await accessControlService.saveUserPermissionOverrides(
      userId,
      req.body || {},
      req.user?.id || null
    );

    await logAuditTrail({
      userId: req.user.id,
      tableName: 'aura_user_permissions',
      action: 'update_user_overrides',
      recordId: userId,
      newValues: {
        overrideCount: updatedMatrix?.overrides?.length || 0,
        effectiveCount: updatedMatrix?.effectivePermissions?.length || 0
      },
      ipAddress: req.ip
    });

    return sendSuccess(res, updatedMatrix, 'Per-user permission matrix saved successfully');
  } catch (err) {
    return sendError(res, 'Failed to save user permission overrides', 500, err.message);
  }
};

// ==============================================================================
// 4. USER BRANCH ASSIGNMENT (aura_user_billers)
// ==============================================================================

/**
 * GET /api/admin/access/users/:id/branches
 */
exports.getUserBranches = async (req, res) => {
  try {
    const { id } = req.params;
    const [branches] = await db.query(`
      SELECT c.id, c.name, c.code, c.company_type, c.status, ub.is_default
      FROM aura_user_billers ub
      JOIN aura_companies c ON c.id = ub.biller_id
      WHERE ub.user_id = ? AND c.deleted_at IS NULL
      ORDER BY ub.is_default DESC, c.id ASC
    `, [id]);

    return sendSuccess(res, { branches, list: branches });
  } catch (err) {
    return sendError(res, 'Failed to fetch user branches', 500, err.message);
  }
};

/**
 * PUT /api/admin/access/users/:id/branches
 * Assign user to one or more branches / stores / shops
 */
exports.updateUserBranches = async (req, res) => {
  try {
    const { id } = req.params;
    const branchIds = Array.isArray(req.body.branchIds) ? req.body.branchIds : [];
    const defaultBranchId = req.body.defaultBranchId ?? req.body.defaultBillerId ?? null;

    await db.query('DELETE FROM aura_user_billers WHERE user_id = ?', [id]);

    for (const bId of branchIds) {
      const isDefault = Number(bId) === Number(defaultBranchId) ? 1 : 0;
      await db.query(`
        INSERT INTO aura_user_billers (user_id, biller_id, is_default, created_at)
        VALUES (?, ?, ?, NOW())
      `, [id, bId, isDefault]);
    }

    if (defaultBranchId) {
      await db.query('UPDATE aura_users SET biller_id = ? WHERE id = ?', [Number(defaultBranchId), id]).catch(() => {});
    }

    await logAuditTrail({
      userId: req.user.id,
      tableName: 'aura_user_billers',
      action: 'assign_branches',
      recordId: id,
      newValues: { branchIds, defaultBranchId },
      ipAddress: req.ip
    });

    return sendSuccess(res, { branchIds, defaultBranchId }, 'User branch assignments saved');
  } catch (err) {
    return sendError(res, 'Failed to assign branches to user', 500, err.message);
  }
};

// ==============================================================================
// 5. BRANCHES / STORES / SHOPS (aura_companies by company_type)
// ==============================================================================

/**
 * GET /api/admin/access/branches
 * List all branch / store / shop records
 */
function parseNullableFlag(val) {
  if (val === undefined || val === null || val === '') return null;
  return (val === true || val === 1 || val === '1' || val === 'true') ? 1 : 0;
}

exports.getBranches = async (req, res) => {
  try {
    const canViewAllStores = Boolean(
      req.canViewAllStores ||
      req.Owner ||
      req.Admin ||
      Number(req.user?.group_id) === 1 ||
      Number(req.user?.group_id) === 2 ||
      Number(req.user?.level) <= 2
    );

    const allowedIds = Array.isArray(req.branchIds)
      ? req.branchIds.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0)
      : [];

    let whereSql = `
      WHERE (c.company_type IN ('branch','store','shop','warehouse','biller') OR (c.group_name = 'biller' AND c.group_id IS NULL))
        AND c.deleted_at IS NULL
    `;
    const params = [];

    if (!canViewAllStores) {
      if (allowedIds.length > 0) {
        whereSql += ` AND c.id IN (${allowedIds.map(() => '?').join(', ')})`;
        params.push(...allowedIds);
      } else {
        return res.json({
          success: true,
          status: true,
          canViewAllStores: false,
          data: [],
        });
      }
    }

    const [branches] = await db.query(`
      SELECT c.id, c.code, c.name, c.company, c.name_kh, c.company_kh, c.company_type,
             c.slug, c.store_slug, c.phone, c.email, c.address, c.city, c.logo, c.theme_color,
             c.contact_person, c.tagline, c.operating_hours, c.rating,
             c.vat_no, c.currency_code, c.currency_symbol,
             c.invoice_prefix, c.next_invoice_no, c.tax_rate, c.exchange_rate_khr,
             c.bank_name, c.bank_account_no, c.bank_account_name, c.bakong_id,
             c.registers_count, COALESCE(c.is_default, 0) AS is_default,
             c.warehouse_id, w.name AS warehouse_name, w.code AS warehouse_code,
             COALESCE(c.emenu_enabled, 0) AS emenu_enabled,
             COALESCE(c.telegram_enabled, 1) AS telegram_enabled,
             COALESCE(c.pos_mode, 'inherit') AS pos_mode,
             c.pos_has_table, c.pos_has_room, c.pos_has_emenu, c.pos_has_kitchen,
             c.status, c.is_active, c.manager_user_id, c.updated_at,
             u.username AS manager_username,
             u.first_name AS manager_name
      FROM aura_companies c
      LEFT JOIN aura_users u ON u.id = c.manager_user_id
      LEFT JOIN aura_warehouses w ON w.id = c.warehouse_id
      ${whereSql}
      ORDER BY COALESCE(c.is_default, 0) DESC, c.id ASC
    `, params);

    const hasExplicitDefault = branches.some((b) => Number(b.is_default) === 1);
    const formatted = branches.map((b, idx) => ({
      ...b,
      is_active: b.status === 'active' || (b.status !== 'inactive' && Number(b.is_active) !== 0),
      is_default: hasExplicitDefault ? Number(b.is_default) === 1 : idx === 0,
      emenu_enabled: Boolean(Number(b.emenu_enabled)),
      telegram_enabled: b.telegram_enabled === undefined ? true : Boolean(Number(b.telegram_enabled)),
      pos_mode: b.pos_mode || 'inherit',
      pos_has_table: b.pos_has_table === null || b.pos_has_table === undefined ? null : Boolean(Number(b.pos_has_table)),
      pos_has_room: b.pos_has_room === null || b.pos_has_room === undefined ? null : Boolean(Number(b.pos_has_room)),
      pos_has_emenu: b.pos_has_emenu === null || b.pos_has_emenu === undefined ? null : Boolean(Number(b.pos_has_emenu)),
      pos_has_kitchen: b.pos_has_kitchen === null || b.pos_has_kitchen === undefined ? null : Boolean(Number(b.pos_has_kitchen)),
    }));

    return res.json({
      success: true,
      status: true,
      canViewAllStores,
      totalStores: formatted.length,
      data: formatted,
    });
  } catch (err) {
    return sendError(res, 'Failed to fetch companies/branches', 500, err.message);
  }
};

/**
 * POST /api/admin/companies & POST /api/admin/access/branches
 * Create a new unified Company / Branch / Biller / Store record in aura_companies
 */
exports.createBranch = async (req, res) => {
  try {
    const body = req.body || {};
    const name = String(body.name || body.trading_name || body.company_name || body.company || '').trim();
    const companyName = String(body.company || body.company_name || name).trim();
    const code = String(body.code || '').trim() || `CMP-${Date.now().toString().slice(-4)}`;

    if (!name) {
      return sendError(res, 'Company / Store Name is required', 400);
    }

    const slugBase = String(body.store_slug || body.slug || code || name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || `company-${Date.now()}`;

    const companyType = body.company_type || 'branch';
    const isActiveFlag = body.is_active === false || body.is_active === 0 || body.status === 'inactive' ? 0 : 1;
    const statusVal = isActiveFlag ? 'active' : 'inactive';
    const isDefaultFlag = body.is_default === true || body.is_default === 1 || body.is_default === '1' ? 1 : 0;
    const emenuFlag = (body.emenu_enabled === true || body.emenu_enabled === 1 || body.emenu_enabled === '1' || body.emenu_enabled === 'true') ? 1 : 0;
    const telegramFlag = (body.telegram_enabled === false || body.telegram_enabled === 0 || body.telegram_enabled === '0' || body.telegram_enabled === 'false') ? 0 : 1;
    const posModeVal = ['inherit', 'pos', 'table', 'room', 'hybrid'].includes(String(body.pos_mode)) ? String(body.pos_mode) : 'inherit';
    const hasTableFlag = parseNullableFlag(body.pos_has_table);
    const hasRoomFlag = parseNullableFlag(body.pos_has_room);
    const hasEmenuFlag = parseNullableFlag(body.pos_has_emenu);
    const hasKitchenFlag = parseNullableFlag(body.pos_has_kitchen);

    const currencyCode = body.currency_code || 'USD';
    const currencySymbol = body.currency_symbol || (currencyCode === 'KHR' ? '៛' : '$');

    if (isDefaultFlag === 1) {
      await db.query("UPDATE aura_companies SET is_default = 0 WHERE group_name = 'biller' AND group_id IS NULL");
    }

    const [result] = await db.query(`
      INSERT INTO aura_companies (
        group_name, group_id, company_type, name, company, code, slug, store_slug,
        city, address, phone, email, contact_person, tagline, operating_hours, logo,
        vat_no, currency_code, currency_symbol,
        invoice_prefix, next_invoice_no, tax_rate, exchange_rate_khr,
        bank_name, bank_account_no, bank_account_name, bakong_id,
        registers_count, is_default,
        warehouse_id, manager_user_id, emenu_enabled, telegram_enabled,
        pos_mode, pos_has_table, pos_has_room, pos_has_emenu, pos_has_kitchen,
        status, is_active, updated_at
      ) VALUES (
        'biller', NULL, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, NOW()
      )
    `, [
      companyType,
      name,
      companyName,
      code,
      slugBase,
      slugBase,
      body.city || 'Phnom Penh',
      body.address || '',
      body.phone || '',
      body.email || '',
      body.contact_person || body.manager_name || '',
      body.tagline || body.shop_type || '',
      body.operating_hours || '7:00 AM - 9:00 PM',
      body.logo || null,
      body.vat_no || body.vat_tin || null,
      currencyCode,
      currencySymbol,
      body.invoice_prefix || `INV-${code.toUpperCase().slice(0, 4)}-`,
      Number(body.next_invoice_no) || 1001,
      body.tax_rate !== undefined && body.tax_rate !== '' ? Number(body.tax_rate) : 10,
      body.exchange_rate_khr !== undefined && body.exchange_rate_khr !== '' ? Number(body.exchange_rate_khr) : 4100,
      body.bank_name || null,
      body.bank_account_no || null,
      body.bank_account_name || null,
      body.bakong_id || null,
      Number(body.registers_count) || 2,
      isDefaultFlag,
      body.warehouse_id || null,
      body.manager_user_id || null,
      emenuFlag,
      telegramFlag,
      posModeVal,
      hasTableFlag,
      hasRoomFlag,
      hasEmenuFlag,
      hasKitchenFlag,
      statusVal,
      isActiveFlag
    ]);

    const newId = result.insertId;

    await logAuditTrail({
      userId: req.user.id,
      tableName: 'aura_companies',
      action: 'create_company',
      recordId: newId,
      newValues: {
        name,
        company: companyName,
        code,
        company_type: companyType,
        vat_no: body.vat_no || body.vat_tin || null,
        emenu_enabled: Boolean(emenuFlag),
        telegram_enabled: Boolean(telegramFlag),
        pos_mode: posModeVal
      },
      ipAddress: req.ip
    });

    return sendSuccess(res, {
      id: newId,
      name,
      company: companyName,
      code,
      slug: slugBase,
      store_slug: slugBase,
      is_active: Boolean(isActiveFlag),
      is_default: Boolean(isDefaultFlag),
      emenu_enabled: Boolean(emenuFlag),
      telegram_enabled: Boolean(telegramFlag),
      pos_mode: posModeVal
    }, 'Company created successfully', null, 201);
  } catch (err) {
    return sendError(res, 'Failed to create company', 500, err.message);
  }
};

/**
 * PUT /api/admin/companies/:id & PUT /api/admin/access/branches/:id
 * Update unified Company / Branch / Biller / Store details in aura_companies
 */
exports.updateBranch = async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body || {};

    const updates = [];
    const params = [];

    const nameVal = body.name !== undefined ? body.name : body.trading_name;
    const companyVal = body.company !== undefined ? body.company : body.company_name;
    const vatVal = body.vat_no !== undefined ? body.vat_no : body.vat_tin;
    const taglineVal = body.tagline !== undefined ? body.tagline : body.shop_type;
    const contactVal = body.contact_person !== undefined ? body.contact_person : body.manager_name;
    const slugVal = body.store_slug !== undefined ? body.store_slug : body.slug;

    if (nameVal !== undefined) { updates.push('name = ?'); params.push(String(nameVal).trim()); }
    if (companyVal !== undefined) { updates.push('company = ?'); params.push(String(companyVal).trim()); }
    if (body.code !== undefined) { updates.push('code = ?'); params.push(String(body.code).trim()); }
    if (body.company_type !== undefined) { updates.push('company_type = ?'); params.push(body.company_type); }
    if (body.city !== undefined) { updates.push('city = ?'); params.push(body.city); }
    if (body.phone !== undefined) { updates.push('phone = ?'); params.push(body.phone); }
    if (body.email !== undefined) { updates.push('email = ?'); params.push(body.email); }
    if (body.address !== undefined) { updates.push('address = ?'); params.push(body.address); }
    if (contactVal !== undefined) { updates.push('contact_person = ?'); params.push(contactVal); }
    if (taglineVal !== undefined) { updates.push('tagline = ?'); params.push(taglineVal); }
    if (body.operating_hours !== undefined) { updates.push('operating_hours = ?'); params.push(body.operating_hours); }
    if (body.logo !== undefined) { updates.push('logo = ?'); params.push(body.logo); }
    if (vatVal !== undefined) { updates.push('vat_no = ?'); params.push(vatVal); }
    if (body.currency_code !== undefined) {
      updates.push('currency_code = ?');
      params.push(body.currency_code);
      if (body.currency_symbol === undefined) {
        updates.push('currency_symbol = ?');
        params.push(body.currency_code === 'KHR' ? '៛' : '$');
      }
    }
    if (body.currency_symbol !== undefined) { updates.push('currency_symbol = ?'); params.push(body.currency_symbol); }
    if (body.invoice_prefix !== undefined) { updates.push('invoice_prefix = ?'); params.push(body.invoice_prefix); }
    if (body.next_invoice_no !== undefined && body.next_invoice_no !== '') { updates.push('next_invoice_no = ?'); params.push(Number(body.next_invoice_no) || 1001); }
    if (body.tax_rate !== undefined && body.tax_rate !== '') { updates.push('tax_rate = ?'); params.push(Number(body.tax_rate)); }
    if (body.exchange_rate_khr !== undefined && body.exchange_rate_khr !== '') { updates.push('exchange_rate_khr = ?'); params.push(Number(body.exchange_rate_khr)); }
    if (body.bank_name !== undefined) { updates.push('bank_name = ?'); params.push(body.bank_name); }
    if (body.bank_account_no !== undefined) { updates.push('bank_account_no = ?'); params.push(body.bank_account_no); }
    if (body.bank_account_name !== undefined) { updates.push('bank_account_name = ?'); params.push(body.bank_account_name); }
    if (body.bakong_id !== undefined) { updates.push('bakong_id = ?'); params.push(body.bakong_id); }
    if (body.registers_count !== undefined && body.registers_count !== '') { updates.push('registers_count = ?'); params.push(Number(body.registers_count) || 2); }
    if (body.warehouse_id !== undefined) { updates.push('warehouse_id = ?'); params.push(body.warehouse_id || null); }
    if (body.manager_user_id !== undefined) { updates.push('manager_user_id = ?'); params.push(body.manager_user_id || null); }
    if (slugVal !== undefined && slugVal !== '') { updates.push('store_slug = ?', 'slug = ?'); params.push(slugVal, slugVal); }
    if (body.emenu_enabled !== undefined) {
      const emenuFlag = (body.emenu_enabled === true || body.emenu_enabled === 1 || body.emenu_enabled === '1' || body.emenu_enabled === 'true') ? 1 : 0;
      updates.push('emenu_enabled = ?');
      params.push(emenuFlag);
    }
    if (body.telegram_enabled !== undefined) {
      const telegramFlag = (body.telegram_enabled === true || body.telegram_enabled === 1 || body.telegram_enabled === '1' || body.telegram_enabled === 'true') ? 1 : 0;
      updates.push('telegram_enabled = ?');
      params.push(telegramFlag);
    }
    if (body.pos_mode !== undefined) {
      const cleanMode = ['inherit', 'pos', 'table', 'room', 'hybrid'].includes(String(body.pos_mode)) ? String(body.pos_mode) : 'inherit';
      updates.push('pos_mode = ?');
      params.push(cleanMode);
    }
    for (const [field, val] of Object.entries({
      pos_has_table: body.pos_has_table,
      pos_has_room: body.pos_has_room,
      pos_has_emenu: body.pos_has_emenu,
      pos_has_kitchen: body.pos_has_kitchen
    })) {
      if (val !== undefined) {
        updates.push(`${field} = ?`);
        params.push(parseNullableFlag(val));
      }
    }
    if (body.is_active !== undefined && body.status === undefined) {
      const activeFlag = (body.is_active === true || body.is_active === 1 || body.is_active === '1') ? 1 : 0;
      updates.push('is_active = ?', 'status = ?');
      params.push(activeFlag, activeFlag ? 'active' : 'inactive');
    } else if (body.status !== undefined) {
      updates.push('status = ?', 'is_active = ?');
      params.push(body.status, body.status === 'active' ? 1 : 0);
    }
    if (body.is_default !== undefined) {
      const defFlag = (body.is_default === true || body.is_default === 1 || body.is_default === '1') ? 1 : 0;
      if (defFlag === 1) {
        await db.query("UPDATE aura_companies SET is_default = 0 WHERE group_name = 'biller' AND group_id IS NULL");
      }
      updates.push('is_default = ?');
      params.push(defFlag);
    }

    if (updates.length > 0) {
      updates.push('updated_at = NOW()');
      params.push(id);
      await db.query(`UPDATE aura_companies SET ${updates.join(', ')} WHERE id = ?`, params);

      await logAuditTrail({
        userId: req.user.id,
        tableName: 'aura_companies',
        action: 'update_company',
        recordId: id,
        newValues: req.body,
        ipAddress: req.ip
      });
    }

    return sendSuccess(res, { id: Number(id) }, 'Company updated successfully');
  } catch (err) {
    return sendError(res, 'Failed to update company', 500, err.message);
  }
};

/**
 * DELETE /api/admin/companies/:id & DELETE /api/admin/access/branches/:id
 * Soft-delete a company/branch/biller record in aura_companies
 */
exports.deleteBranch = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await db.query(
      'SELECT id, name, company, is_default FROM aura_companies WHERE id = ? AND deleted_at IS NULL LIMIT 1',
      [id]
    );
    if (!rows || rows.length === 0) {
      return sendError(res, 'Company not found', 404);
    }
    if (Number(rows[0].is_default) === 1) {
      return sendError(res, 'Default company cannot be deleted. Please set another company as default first.', 400);
    }

    await db.query(
      "UPDATE aura_companies SET deleted_at = NOW(), is_active = 0, status = 'inactive', updated_at = NOW() WHERE id = ?",
      [id]
    );

    await logAuditTrail({
      userId: req.user?.id || null,
      tableName: 'aura_companies',
      action: 'delete_company',
      recordId: id,
      newValues: { deleted: true },
      ipAddress: req.ip
    });

    return sendSuccess(res, { id: Number(id) }, 'Company deleted successfully');
  } catch (err) {
    return sendError(res, 'Failed to delete company', 500, err.message);
  }
};

/**
 * PATCH /api/admin/access/branches/:id/emenu
 * Toggle eMenu activation status for an individual store/branch
 */
exports.toggleBranchEmenu = async (req, res) => {
  try {
    const { id } = req.params;
    const { emenu_enabled } = req.body || {};

    const [rows] = await db.query('SELECT id, name, emenu_enabled FROM aura_companies WHERE id = ? LIMIT 1', [id]);
    if (!rows || rows.length === 0) {
      return sendError(res, 'Store / Branch not found', 404);
    }

    const nextFlag = emenu_enabled !== undefined
      ? ((emenu_enabled === true || emenu_enabled === 1 || emenu_enabled === '1' || emenu_enabled === 'true') ? 1 : 0)
      : (Number(rows[0].emenu_enabled) === 1 ? 0 : 1);

    await db.query('UPDATE aura_companies SET emenu_enabled = ?, updated_at = NOW() WHERE id = ?', [nextFlag, id]);

    await logAuditTrail({
      userId: req.user?.id || null,
      tableName: 'aura_companies',
      action: nextFlag ? 'enable_store_emenu' : 'disable_store_emenu',
      recordId: id,
      newValues: { emenu_enabled: Boolean(nextFlag) },
      ipAddress: req.ip
    });

    return sendSuccess(res, { id: Number(id), emenu_enabled: Boolean(nextFlag) }, `Store eMenu ${nextFlag ? 'enabled' : 'disabled'} successfully`);
  } catch (err) {
    return sendError(res, 'Failed to toggle store eMenu', 500, err.message);
  }
};

/**
 * PATCH /api/admin/access/branches/:id/telegram
 * Toggle Telegram Mini App activation status for an individual store/branch
 */
exports.toggleBranchTelegram = async (req, res) => {
  try {
    const { id } = req.params;
    const { telegram_enabled } = req.body || {};

    const [rows] = await db.query('SELECT id, name, COALESCE(telegram_enabled, 1) AS telegram_enabled FROM aura_companies WHERE id = ? LIMIT 1', [id]);
    if (!rows || rows.length === 0) {
      return sendError(res, 'Store / Branch not found', 404);
    }

    const nextFlag = telegram_enabled !== undefined
      ? ((telegram_enabled === true || telegram_enabled === 1 || telegram_enabled === '1' || telegram_enabled === 'true') ? 1 : 0)
      : (Number(rows[0].telegram_enabled) === 1 ? 0 : 1);

    await db.query('UPDATE aura_companies SET telegram_enabled = ?, updated_at = NOW() WHERE id = ?', [nextFlag, id]);

    await logAuditTrail({
      userId: req.user?.id || null,
      tableName: 'aura_companies',
      action: nextFlag ? 'enable_store_telegram' : 'disable_store_telegram',
      recordId: id,
      newValues: { telegram_enabled: Boolean(nextFlag) },
      ipAddress: req.ip
    });

    return sendSuccess(res, { id: Number(id), telegram_enabled: Boolean(nextFlag) }, `Store Telegram Mini App ${nextFlag ? 'enabled' : 'disabled'} successfully`);
  } catch (err) {
    return sendError(res, 'Failed to toggle store Telegram Mini App', 500, err.message);
  }
};

// ==============================================================================
// 6. PENDING SUPPLIER APPROVALS
// ==============================================================================

/**
 * GET /api/admin/access/suppliers/pending
 * List all suppliers awaiting admin approval (status = 'pending')
 */
exports.getPendingSuppliers = async (req, res) => {
  try {
    const [suppliers] = await db.query(`
      SELECT u.id, u.username, u.email, u.first_name, u.company, u.phone,
             u.status, u.register_source, u.created_at,
             p.company_kh, p.contact_person, p.business_type, p.vat_no,
             p.address, p.city, p.attachment, p.telegram_chat_id
      FROM aura_users u
      JOIN aura_groups g ON g.id = u.group_id
      LEFT JOIN aura_user_profiles p ON p.user_id = u.id
      WHERE g.name = 'supplier' AND u.status = 'pending' AND u.deleted_at IS NULL
      ORDER BY u.id DESC
    `);

    return sendSuccess(res, suppliers);
  } catch (err) {
    return sendError(res, 'Failed to fetch pending suppliers', 500, err.message);
  }
};

/**
 * PUT /api/admin/access/suppliers/:id/approve
 * Approve supplier account -> status = 'active', set approved_by and approved_at
 */
exports.approveSupplier = async (req, res) => {
  try {
    const { id } = req.params;

    await db.query(`
      UPDATE aura_users
      SET status = 'active',
          active = 1,
          approved_by = ?,
          approved_at = NOW(),
          updated_at = NOW()
      WHERE id = ? AND deleted_at IS NULL
    `, [req.user.id, id]);

    await logAuditTrail({
      userId: req.user.id,
      tableName: 'aura_users',
      action: 'approve_supplier',
      recordId: id,
      newValues: { status: 'active', approved_by: req.user.id },
      ipAddress: req.ip
    });

    return sendSuccess(res, { id: parseInt(id) }, 'Supplier account approved and activated.');
  } catch (err) {
    return sendError(res, 'Failed to approve supplier', 500, err.message);
  }
};

/**
 * PUT /api/admin/access/suppliers/:id/reject
 * Reject supplier account
 */
exports.rejectSupplier = async (req, res) => {
  try {
    const { id } = req.params;

    await db.query(`
      UPDATE aura_users
      SET status = 'suspended',
          active = 0,
          updated_at = NOW()
      WHERE id = ?
    `, [id]);

    await logAuditTrail({
      userId: req.user.id,
      tableName: 'aura_users',
      action: 'reject_supplier',
      recordId: id,
      newValues: { status: 'suspended' },
      ipAddress: req.ip
    });

    return sendSuccess(res, { id: parseInt(id) }, 'Supplier account rejected.');
  } catch (err) {
    return sendError(res, 'Failed to reject supplier', 500, err.message);
  }
};

// ==============================================================================
// 7. LOGIN HISTORY & AUDIT TRAILS
// ==============================================================================

/**
 * GET /api/admin/access/logs/logins
 * List login events from aura_user_logins with area filter
 */
exports.getLoginHistory = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 25));
    const offset = (page - 1) * limit;
    const area = req.query.area && req.query.area !== 'all' ? req.query.area : null;

    let whereSql = 'WHERE 1=1';
    const params = [];

    if (area) {
      whereSql += ' AND l.area = ?';
      params.push(area);
    }

    const [countRows] = await db.query(`SELECT COUNT(*) AS total FROM aura_user_logins l ${whereSql}`, params);
    const total = countRows?.[0]?.total || 0;

    const [logs] = await db.query(`
      SELECT l.id, l.user_id, l.area, l.success, l.ip_address, l.user_agent, l.time,
             u.username, u.email, g.name AS role_name
      FROM aura_user_logins l
      LEFT JOIN aura_users u ON u.id = l.user_id
      LEFT JOIN aura_groups g ON g.id = u.group_id
      ${whereSql}
      ORDER BY l.id DESC
      LIMIT ? OFFSET ?
    `, [...params, limit, offset]);

    return sendPaginated(res, logs, total, page, limit);
  } catch (err) {
    return sendError(res, 'Failed to fetch login history', 500, err.message);
  }
};

/**
 * GET /api/admin/access/logs/audit-trails
 * List immutable change events from aura_user_audit_trails
 */
exports.getAuditTrails = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 25));
    const offset = (page - 1) * limit;

    const [countRows] = await db.query('SELECT COUNT(*) AS total FROM aura_user_audit_trails');
    const total = countRows?.[0]?.total || 0;

    const [logs] = await db.query(`
      SELECT a.id, a.user_id, a.table_name, a.event AS action, a.event, a.old_values, a.new_values,
             a.ip_address, a.created_at,
             u.username, u.first_name
      FROM aura_user_audit_trails a
      LEFT JOIN aura_users u ON u.id = a.user_id
      ORDER BY a.id DESC
      LIMIT ? OFFSET ?
    `, [limit, offset]);

    return sendPaginated(res, logs, total, page, limit);
  } catch (err) {
    return sendError(res, 'Failed to fetch audit trails', 500, err.message);
  }
};
