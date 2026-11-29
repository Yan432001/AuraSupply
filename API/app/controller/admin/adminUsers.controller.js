const bcrypt = require('bcryptjs');
const { db } = require('../../config/utill/helper');
const { sendSuccess, sendError } = require('../../config/utill/response');
const { logAuditTrail, getUserAllowedPermissions, getUserAllowedBranches, syncUserWarehouseAssignments } = require('../../services/accessControl.service');

const PEOPLE_CATEGORY_CASE = `
  CASE
    WHEN LOWER(COALESCE(u.user_type, '')) = 'borrower' OR LOWER(COALESCE(u.role, '')) = 'borrower' OR LOWER(COALESCE(g.name, '')) = 'borrower' THEN 'borrower'
    WHEN LOWER(COALESCE(u.user_type, '')) = 'student' OR LOWER(COALESCE(u.role, '')) = 'student' OR LOWER(COALESCE(g.name, '')) = 'student' THEN 'student'
    WHEN LOWER(COALESCE(u.user_type, '')) = 'parent' OR LOWER(COALESCE(u.role, '')) = 'parent' OR LOWER(COALESCE(g.name, '')) = 'parent' THEN 'parent'
    WHEN LOWER(COALESCE(u.user_type, '')) = 'teacher' OR LOWER(COALESCE(u.role, '')) = 'teacher' OR LOWER(COALESCE(g.name, '')) = 'teacher' THEN 'teacher'
    WHEN LOWER(COALESCE(u.user_type, '')) = 'officer' OR LOWER(COALESCE(u.role, '')) IN ('officer', 'loan_officer', 'credit_officer', 'salesman') OR LOWER(COALESCE(g.name, '')) IN ('officer', 'salesman') THEN 'officer'
    WHEN LOWER(COALESCE(u.user_type, '')) = 'supplier' OR LOWER(COALESCE(u.role, '')) = 'supplier' OR (LOWER(COALESCE(g.name, '')) = 'supplier' AND LOWER(COALESCE(u.role, '')) NOT IN ('buyer', 'customer')) THEN 'supplier'
    WHEN LOWER(COALESCE(u.user_type, '')) IN ('customer', 'buyer') OR LOWER(COALESCE(u.role, '')) IN ('customer', 'buyer') OR LOWER(COALESCE(g.name, '')) = 'customer' THEN 'customer'
    WHEN LOWER(COALESCE(u.user_type, '')) IN ('employee', 'driver') OR LOWER(COALESCE(u.role, '')) IN ('employee', 'driver') OR LOWER(COALESCE(g.name, '')) IN ('employee', 'driver') THEN 'employee'
    ELSE 'staff'
  END
`;

const ROLE_TO_GROUP_ALIAS = {
  buyer: 'customer',
  loan_officer: 'officer',
  credit_officer: 'officer',
  manager: 'branch',
};

async function resolveGroupAndType({ group_id, role, user_type }) {
  let targetGroup = null;
  if (group_id) {
    const [rows] = await db.query('SELECT id, name, level FROM aura_groups WHERE id = ? LIMIT 1', [parseInt(group_id)]);
    if (rows?.[0]) targetGroup = rows[0];
  }
  const candidateNames = [role, user_type]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());

  for (const cand of candidateNames) {
    if (targetGroup) break;
    const mapped = ROLE_TO_GROUP_ALIAS[cand] || cand;
    const [rows] = await db.query('SELECT id, name, level FROM aura_groups WHERE LOWER(name) = ? LIMIT 1', [mapped]);
    if (rows?.[0]) targetGroup = rows[0];
  }

  if (!targetGroup) {
    const [fallback] = await db.query("SELECT id, name, level FROM aura_groups WHERE LOWER(name) IN ('staff', 'employee', 'customer') ORDER BY id ASC LIMIT 1");
    targetGroup = fallback?.[0] || { id: 8, name: 'employee', level: 40 };
  }

  const normalizedType = (user_type || role || targetGroup.name || 'staff').toString().trim().toLowerCase();
  const effectiveType = normalizedType === 'buyer' ? 'customer' : normalizedType === 'loan_officer' ? 'officer' : normalizedType;

  return {
    groupId: targetGroup.id,
    groupName: targetGroup.name,
    level: targetGroup.level || 30,
    userType: effectiveType,
    roleName: (role || targetGroup.name || 'staff').toString().trim().toLowerCase(),
  };
}

async function generateUniqueUsername(seedText, fallbackPrefix = 'user') {
  const cleaned = String(seedText || '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  const base = cleaned || `${fallbackPrefix}_${Date.now().toString().slice(-6)}`;
  let candidate = base;
  for (let i = 0; i < 10; i++) {
    const [dup] = await db.query('SELECT id FROM aura_users WHERE LOWER(username) = LOWER(?) LIMIT 1', [candidate]);
    if (!dup || dup.length === 0) return candidate;
    candidate = `${base}_${Math.floor(100 + Math.random() * 900)}`;
  }
  return `${base}_${Date.now()}`;
}

async function syncUserToBorrowerProfile(userRow, extra = {}) {
  if (!userRow || !userRow.id) return null;
  const cat = String(userRow.user_type || userRow.role || '').toLowerCase();
  if (cat !== 'borrower') return null;

  try {
    let [[existing]] = await db.query('SELECT * FROM aura_loan_borrowers WHERE user_id = ? LIMIT 1', [userRow.id]);
    if (!existing && userRow.phone) {
      const [byPhone] = await db.query(
        "SELECT * FROM aura_loan_borrowers WHERE phone = ? AND (user_id IS NULL OR user_id = 0) AND COALESCE(type, 'Customer') != 'Guarantor' LIMIT 1",
        [userRow.phone]
      );
      if (byPhone?.[0]) existing = byPhone[0];
    }

    if (existing) {
      await db.query(
        `UPDATE aura_loan_borrowers SET
           user_id = ?,
           first_name = COALESCE(?, first_name),
           last_name = COALESCE(?, last_name),
           gender = COALESCE(?, gender),
           phone = COALESCE(?, phone),
           email = COALESCE(?, email),
           unique_no = COALESCE(?, unique_no),
           unique_type_id = COALESCE(?, unique_type_id),
           dob = COALESCE(?, dob),
           address = COALESCE(?, address),
           note = COALESCE(?, note),
           status = ?
         WHERE id = ?`,
        [
          userRow.id,
          userRow.first_name ?? null,
          userRow.last_name ?? null,
          userRow.gender ?? null,
          userRow.phone ?? null,
          userRow.email && !String(userRow.email).endsWith('.local') ? userRow.email : null,
          userRow.unique_no ?? null,
          userRow.unique_type_id ? Number(userRow.unique_type_id) : null,
          userRow.dob ? String(userRow.dob).slice(0, 10) : null,
          userRow.address ?? null,
          userRow.note ?? null,
          userRow.status === 'active' ? 'active' : 'inactive',
          existing.id,
        ]
      );
      return existing.id;
    }

    const [sRows] = await db.query('SELECT borrower_prefix FROM aura_settings LIMIT 1').catch(() => [[]]);
    const prefix = sRows?.[0]?.borrower_prefix || 'BRW';
    const [cntRows] = await db.query("SELECT COUNT(*) AS cnt FROM aura_loan_borrowers WHERE COALESCE(type, 'Customer') != 'Guarantor'");
    const nextNum = Number(cntRows?.[0]?.cnt || 0) + 1;
    const code = extra.code || userRow.emp_code || `${prefix}/${String(nextNum).padStart(4, '0')}`;

    const [ins] = await db.query(
      `INSERT INTO aura_loan_borrowers
       (user_id, unique_type_id, unique_no, code, type, first_name, last_name, gender, phone, email,
        dob, address, note, created_by, created_at, status)
       VALUES (?, ?, ?, ?, 'Customer', ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?)`,
      [
        userRow.id,
        userRow.unique_type_id ? Number(userRow.unique_type_id) : 1,
        userRow.unique_no || '',
        code,
        userRow.first_name || userRow.username || 'Borrower',
        userRow.last_name || '',
        userRow.gender || 'male',
        userRow.phone || '',
        userRow.email || '',
        userRow.dob ? String(userRow.dob).slice(0, 10) : null,
        userRow.address || '',
        userRow.note || '',
        extra.createdBy || 1,
        userRow.status === 'active' ? 'active' : 'inactive',
      ]
    );
    return ins.insertId;
  } catch (err) {
    console.warn('[AdminUsers syncUserToBorrowerProfile]', err.message);
    return null;
  }
}

/**
 * Shared helper called by domain controllers (e.g. borrower.controller.js) to ensure
 * every ERP person is stored in aura_users with valid login credentials & group_id.
 */
exports.upsertAuraUserForPerson = async (payload = {}) => {
  const {
    existingUserId = null,
    username,
    email,
    password,
    first_name = '',
    last_name = '',
    name_kh = null,
    phone = '',
    company = null,
    gender = 'male',
    address = null,
    emp_code = null,
    unique_no = null,
    unique_type_id = null,
    dob = null,
    note = null,
    biller_id = null,
    group_id = null,
    role = 'borrower',
    user_type = 'borrower',
    status = 'active',
    register_source = 'admin',
  } = payload;

  const { groupId, level, userType, roleName } = await resolveGroupAndType({ group_id, role, user_type });
  const normalizedStatus = status === 'active' || status === 1 || status === true ? 'active' : 'inactive';
  const activeBit = normalizedStatus === 'active' ? 1 : 0;

  let targetId = existingUserId ? Number(existingUserId) : null;
  if (!targetId && phone) {
    const [byPhone] = await db.query(
      'SELECT id FROM aura_users WHERE phone = ? AND deleted_at IS NULL LIMIT 1',
      [String(phone).trim()]
    );
    if (byPhone?.[0]?.id) targetId = byPhone[0].id;
  }
  if (!targetId && email && !String(email).endsWith('.local')) {
    const [byEmail] = await db.query(
      'SELECT id FROM aura_users WHERE LOWER(email) = LOWER(?) AND deleted_at IS NULL LIMIT 1',
      [String(email).trim()]
    );
    if (byEmail?.[0]?.id) targetId = byEmail[0].id;
  }

  if (targetId) {
    const updates = [];
    const params = [];
    if (username && String(username).trim()) {
      const cleanU = String(username).trim();
      const [conflict] = await db.query('SELECT id FROM aura_users WHERE LOWER(username) = LOWER(?) AND id != ? LIMIT 1', [cleanU, targetId]);
      if (!conflict || conflict.length === 0) {
        updates.push('username = ?');
        params.push(cleanU);
      }
    }
    if (first_name !== undefined) { updates.push('first_name = ?'); params.push(first_name || ''); }
    if (last_name !== undefined) { updates.push('last_name = ?'); params.push(last_name || ''); }
    if (name_kh !== undefined && name_kh !== null) { updates.push('name_kh = ?'); params.push(name_kh); }
    if (phone !== undefined) { updates.push('phone = ?'); params.push(phone || ''); }
    if (email && String(email).includes('@')) { updates.push('email = ?'); params.push(String(email).trim()); }
    if (gender) { updates.push('gender = ?'); params.push(gender); }
    if (address !== undefined) { updates.push('address = ?'); params.push(address); }
    if (emp_code !== undefined) { updates.push('emp_code = ?'); params.push(emp_code); }
    if (unique_no !== undefined) { updates.push('unique_no = ?'); params.push(unique_no); }
    if (unique_type_id !== undefined) { updates.push('unique_type_id = ?'); params.push(unique_type_id ? Number(unique_type_id) : null); }
    if (dob !== undefined) { updates.push('dob = ?'); params.push(dob ? String(dob).slice(0, 10) : null); }
    if (note !== undefined) { updates.push('note = ?'); params.push(note); }
    updates.push('user_type = COALESCE(user_type, ?)', 'status = ?', 'active = ?', 'updated_at = NOW()');
    params.push(userType, normalizedStatus, activeBit);
    if (password && String(password).trim().length > 0) {
      const hash = await bcrypt.hash(String(password).trim(), 10);
      updates.push('password = ?', 'password_hash = ?', "password_algo = 'bcrypt'");
      params.push(hash, hash);
    }
    params.push(targetId);
    await db.query(`UPDATE aura_users SET ${updates.join(', ')} WHERE id = ?`, params);
    const [[row]] = await db.query('SELECT id, username, email, phone, user_type, role, group_id, active, status FROM aura_users WHERE id = ?', [targetId]);
    return row;
  }

  const finalUsername = await generateUniqueUsername(username || emp_code || phone || `${first_name}_${last_name}`, userType);
  const finalEmail = email && String(email).includes('@') ? String(email).trim() : `${finalUsername}@aura.local`;
  const rawPassword = password && String(password).trim().length > 0 ? String(password).trim() : 'Aura@123';
  const hash = await bcrypt.hash(rawPassword, 10);

  const [ins] = await db.query(
    `INSERT INTO aura_users (
       uuid, username, email, password, password_hash, password_algo, group_id, role, level, user_type,
       first_name, last_name, name_kh, gender, phone, company, address, emp_code, unique_no, unique_type_id,
       dob, note, biller_id, status, active, register_source, created_on, created_at, emp_id
     ) VALUES (UUID(), ?, ?, ?, ?, 'bcrypt', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UNIX_TIMESTAMP(), NOW(), 0)`,
    [
      finalUsername,
      finalEmail,
      hash,
      hash,
      groupId,
      roleName,
      level,
      userType,
      first_name || '',
      last_name || '',
      name_kh || null,
      gender || 'male',
      phone || '',
      company || null,
      address || null,
      emp_code || null,
      unique_no || null,
      unique_type_id ? Number(unique_type_id) : null,
      dob ? String(dob).slice(0, 10) : null,
      note || null,
      biller_id ? Number(biller_id) : null,
      normalizedStatus,
      activeBit,
      register_source,
    ]
  );

  const [[created]] = await db.query('SELECT id, username, email, phone, user_type, role, group_id, active, status FROM aura_users WHERE id = ?', [ins.insertId]);
  return created;
};

/**
 * GET /api/admin/users  (and /api/admin/people)
 * List unified people records from aura_users joined with aura_groups and branches
 */
exports.listUsers = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit) || 50));
    const offset = (page - 1) * limit;
    const search = req.query.search ? `%${req.query.search.trim()}%` : null;
    const role = req.query.role && req.query.role !== 'all' ? req.query.role.trim() : null;
    const category = (req.query.category || req.query.user_type || '').trim().toLowerCase();
    const status = req.query.status && req.query.status !== 'all' ? req.query.status.trim() : null;
    const branchId = req.query.branch_id ? parseInt(req.query.branch_id) : null;

    let whereSql = 'WHERE u.deleted_at IS NULL';
    const params = [];

    if (search) {
      whereSql += ' AND (u.username LIKE ? OR u.email LIKE ? OR u.first_name LIKE ? OR u.last_name LIKE ? OR u.name_kh LIKE ? OR u.phone LIKE ? OR u.company LIKE ? OR u.emp_code LIKE ? OR u.unique_no LIKE ?)';
      params.push(search, search, search, search, search, search, search, search, search);
    }

    if (category && category !== 'all') {
      whereSql += ` AND (${PEOPLE_CATEGORY_CASE}) = ?`;
      params.push(category);
    }

    if (role) {
      whereSql += ' AND (LOWER(g.name) = LOWER(?) OR LOWER(u.role) = LOWER(?) OR LOWER(COALESCE(u.user_type, "")) = LOWER(?) OR u.group_id = ?)';
      params.push(role, role, role, parseInt(role) || 0);
    }

    if (status) {
      if (status === 'active') {
        whereSql += " AND (u.status = 'active' OR u.active = 1)";
      } else {
        whereSql += " AND (u.status != 'active' AND (u.active = 0 OR u.active IS NULL))";
      }
    }

    const scopedIds = req.storeScope?.effectiveBillerIds ?? null;
    if (branchId) {
      whereSql += ' AND (u.biller_id = ? OR EXISTS (SELECT 1 FROM aura_user_billers ub WHERE ub.user_id = u.id AND ub.biller_id = ?))';
      params.push(branchId, branchId);
    } else if (Array.isArray(scopedIds)) {
      if (scopedIds.length === 0) {
        whereSql += ' AND 1 = 0';
      } else {
        const ph = scopedIds.map(() => '?').join(', ');
        whereSql += ` AND (u.biller_id IN (${ph}) OR EXISTS (SELECT 1 FROM aura_user_billers ub WHERE ub.user_id = u.id AND ub.biller_id IN (${ph})))`;
        params.push(...scopedIds, ...scopedIds);
      }
    }

    const [[countRow], [catRows], [users]] = await Promise.all([
      db.query(
        `SELECT COUNT(*) AS total
         FROM aura_users u
         LEFT JOIN aura_groups g ON g.id = u.group_id
         ${whereSql}`,
        params
      ),
      db.query(
        `SELECT (${PEOPLE_CATEGORY_CASE}) AS cat, COUNT(*) AS cnt
         FROM aura_users u
         LEFT JOIN aura_groups g ON g.id = u.group_id
         WHERE u.deleted_at IS NULL
         GROUP BY cat`
      ),
      db.query(
        `SELECT u.id, u.username, u.email, u.first_name, u.last_name, u.name_kh, u.gender,
                u.phone, u.company, u.address, u.emp_code, u.unique_no, u.unique_type_id, u.dob, u.note,
                u.biller_id, u.group_id, u.permissions, u.user_type,
                (${PEOPLE_CATEGORY_CASE}) AS people_category,
                COALESCE(g.name, u.role, 'staff') AS role,
                g.description AS role_description,
                COALESCE(g.level, u.level, 30) AS level,
                COALESCE(g.allow_admin_login, 0) AS allow_admin_login,
                COALESCE(g.allow_web_login, 1) AS allow_web_login,
                u.status, u.active, u.theme, u.avatar, u.register_source,
                u.failed_login_count, u.locked_until, u.created_at, u.updated_at, u.last_login_at,
                (SELECT MAX(lb.id) FROM aura_loan_borrowers lb WHERE lb.user_id = u.id) AS borrower_id
         FROM aura_users u
         LEFT JOIN aura_groups g ON g.id = u.group_id
         ${whereSql}
         ORDER BY u.id DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      ),
    ]);

    const total = countRow?.[0]?.total || 0;
    const counts = {
      all: 0,
      staff: 0,
      employee: 0,
      officer: 0,
      borrower: 0,
      customer: 0,
      supplier: 0,
      student: 0,
      parent: 0,
      teacher: 0,
    };
    for (const cr of catRows || []) {
      const k = cr.cat || 'staff';
      const n = Number(cr.cnt || 0);
      counts[k] = (counts[k] || 0) + n;
      counts.all += n;
    }

    const userIds = users.map(u => u.id);
    let billerMap = {};
    let warehouseMap = {};
    if (userIds.length > 0) {
      const [billers] = await db.query(`
        SELECT ub.user_id, ub.biller_id, ub.is_default, c.name AS branch_name, c.company_type
        FROM aura_user_billers ub
        JOIN aura_companies c ON c.id = ub.biller_id
        WHERE ub.user_id IN (?)
      `, [userIds]);

      for (const b of billers) {
        if (!billerMap[b.user_id]) billerMap[b.user_id] = [];
        billerMap[b.user_id].push({
          id: b.biller_id,
          name: b.branch_name,
          company_type: b.company_type,
          is_default: b.is_default === 1
        });
      }

      try {
        const [uwRows] = await db.query(`
          SELECT uw.user_id, uw.warehouse_id, uw.can_manage, uw.can_transfer, uw.can_adjust, uw.is_default,
                 w.code AS warehouse_code, w.name AS warehouse_name, COALESCE(w.is_group, 0) AS is_group, w.parent_id
          FROM aura_user_warehouses uw
          JOIN aura_warehouses w ON w.id = uw.warehouse_id
          WHERE uw.user_id IN (?)
        `, [userIds]);

        for (const w of uwRows || []) {
          if (!warehouseMap[w.user_id]) warehouseMap[w.user_id] = [];
          warehouseMap[w.user_id].push({
            id: Number(w.warehouse_id),
            code: w.warehouse_code,
            name: w.warehouse_name,
            is_group: Number(w.is_group) === 1,
            parent_id: w.parent_id ? Number(w.parent_id) : null,
            can_manage: Number(w.can_manage) === 1,
            can_transfer: Number(w.can_transfer) === 1,
            can_adjust: Number(w.can_adjust) === 1,
            is_default: Number(w.is_default) === 1
          });
        }
      } catch (_) {}
    }

    const formatted = users.map(u => {
      let parsedPerms = u.permissions;
      if (typeof parsedPerms === 'string') {
        try { parsedPerms = JSON.parse(parsedPerms); } catch { parsedPerms = {}; }
      }
      const userWarehouses = warehouseMap[u.id] || [];
      return {
        ...u,
        permissions: parsedPerms || {},
        can_self_login: Boolean(Number(u.active) === 1 && u.status === 'active' && (Number(u.allow_web_login) === 1 || Number(u.allow_admin_login) === 1)),
        branches: billerMap[u.id] || [],
        warehouses: userWarehouses,
        warehouse_ids: userWarehouses.map((w) => w.id)
      };
    });

    const totalPages = Math.ceil(total / limit) || 1;
    return res.status(200).json({
      success: true,
      message: 'Data retrieved successfully',
      data: formatted,
      counts,
      errors: null,
      pagination: {
        total,
        page,
        limit,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1
      }
    });
  } catch (err) {
    console.error('[AdminUsers list error]', err);
    return sendError(res, 'Failed to fetch users', 500, err.message);
  }
};

/**
 * GET /api/admin/users/:id
 */
exports.getUser = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await db.query(`
      SELECT u.id, u.username, u.email, u.first_name, u.last_name, u.phone, u.company,
             u.group_id, g.name AS role, g.description AS role_description, g.level,
             u.status, u.active, u.theme, u.avatar, u.register_source,
             u.created_at, u.updated_at, u.last_login_at
      FROM aura_users u
      JOIN aura_groups g ON g.id = u.group_id
      WHERE u.id = ? AND u.deleted_at IS NULL
      LIMIT 1
    `, [id]);

    if (!rows || rows.length === 0) {
      return sendError(res, 'User not found', 404);
    }

    const user = rows[0];
    const [permissions, branches] = await Promise.all([
      getUserAllowedPermissions(user.id, user.group_id, user.level),
      getUserAllowedBranches(user.id, user.level)
    ]);

    return sendSuccess(res, {
      ...user,
      permissions,
      branches
    });
  } catch (err) {
    return sendError(res, 'Failed to retrieve user', 500, err.message);
  }
};

/**
 * POST /api/admin/users  (and /api/admin/people)
 * Create any person/user (staff, employee, officer, borrower, customer, supplier, student, parent)
 * directly in aura_users with self-login credentials & synced domain profiles.
 */
exports.createUser = async (req, res) => {
  try {
    const {
      username,
      password,
      email,
      first_name,
      last_name,
      name_kh,
      gender = 'male',
      phone,
      company,
      address,
      emp_code,
      unique_no,
      unique_type_id,
      dob,
      note,
      biller_id,
      group_id,
      role,
      user_type,
      status = 'active',
      permissions,
      branch_ids = [],
      default_branch_id = null,
      warehouse_ids = []
    } = req.body;

    if (!username && !phone && !email && !first_name) {
      return sendError(res, 'Name, phone, or username is required', 400);
    }

    const { groupId, level, userType, roleName } = await resolveGroupAndType({ group_id, role, user_type });
    const finalUsername = username && username.trim()
      ? username.trim()
      : await generateUniqueUsername(emp_code || phone || `${first_name || ''}_${last_name || ''}`, userType);
    const finalEmail = email && email.trim()
      ? email.trim()
      : `${finalUsername}@aura.local`;
    const rawPassword = password && String(password).trim() ? String(password).trim() : 'Aura@123';

    // Check unique username and email (skip .local auto-generated emails on collision check)
    const [dup] = await db.query(
      'SELECT id FROM aura_users WHERE (LOWER(username) = LOWER(?) OR (LOWER(email) = LOWER(?) AND ? NOT LIKE "%.local")) AND deleted_at IS NULL LIMIT 1',
      [finalUsername, finalEmail, finalEmail]
    );
    if (dup && dup.length > 0) {
      return sendError(res, 'A user with that username or email already exists', 409);
    }

    const hash = await bcrypt.hash(rawPassword, 10);
    const normalizedStatus = status === 'active' || status === 1 || status === true ? 'active' : 'inactive';
    const activeBit = normalizedStatus === 'active' ? 1 : 0;

    const [result] = await db.query(`
      INSERT INTO aura_users (
        uuid, username, password, password_hash, password_algo, email, first_name, last_name, name_kh,
        gender, phone, company, address, emp_code, unique_no, unique_type_id, dob, note,
        biller_id, group_id, role, level, user_type, permissions, status, active,
        register_source, created_on, created_at, emp_id
      ) VALUES (UUID(), ?, ?, ?, 'bcrypt', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'admin', UNIX_TIMESTAMP(), NOW(), 0)
    `, [
      finalUsername,
      hash,
      hash,
      finalEmail,
      first_name || '',
      last_name || '',
      name_kh || null,
      gender || 'male',
      phone || null,
      company || null,
      address || null,
      emp_code || null,
      unique_no || null,
      unique_type_id ? Number(unique_type_id) : null,
      dob ? String(dob).slice(0, 10) : null,
      note || null,
      biller_id ? Number(biller_id) : (default_branch_id ? Number(default_branch_id) : null),
      groupId,
      roleName,
      level,
      userType,
      permissions ? JSON.stringify(permissions) : null,
      normalizedStatus,
      activeBit
    ]);

    const newId = result.insertId;

    // Assign branches in aura_user_billers
    if (Array.isArray(branch_ids) && branch_ids.length > 0) {
      for (const bId of branch_ids) {
        const isDefault = Number(bId) === Number(default_branch_id) ? 1 : 0;
        await db.query(`
          INSERT IGNORE INTO aura_user_billers (user_id, biller_id, is_default, created_at)
          VALUES (?, ?, ?, NOW())
        `, [newId, bId, isDefault]);
      }
    }

    // Assign warehouses (Groups & Sub-Warehouses) in aura_user_warehouses + aura_users.warehouse_id
    if (Array.isArray(warehouse_ids) && warehouse_ids.length > 0) {
      await syncUserWarehouseAssignments(newId, warehouse_ids);
    }

    // Sync to borrower table if created person is a Borrower
    const borrowerId = await syncUserToBorrowerProfile({
      id: newId,
      username: finalUsername,
      email: finalEmail,
      first_name: first_name || '',
      last_name: last_name || '',
      gender: gender || 'male',
      phone: phone || '',
      unique_no: unique_no || '',
      unique_type_id: unique_type_id || 1,
      dob: dob || null,
      address: address || '',
      note: note || '',
      emp_code: emp_code || '',
      user_type: userType,
      role: roleName,
      status: normalizedStatus,
    }, { createdBy: req.user?.id || 1, code: emp_code });

    await logAuditTrail({
      userId: req.user.id,
      tableName: 'aura_users',
      action: 'create_user',
      recordId: newId,
      newValues: { username: finalUsername, email: finalEmail, group_id: groupId, user_type: userType, status: normalizedStatus },
      ipAddress: req.ip
    });

    return sendSuccess(res, { id: newId, username: finalUsername, email: finalEmail, user_type: userType, borrower_id: borrowerId }, 'Person created in aura_users successfully', null, 201);
  } catch (err) {
    console.error('[AdminUsers create error]', err);
    return sendError(res, 'Failed to create user', 500, err.message);
  }
};

/**
 * PUT /api/admin/users/:id  (and /api/admin/people/:id)
 * Update person details, role/user_type, status, permissions, and branches
 */
exports.updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      first_name,
      last_name,
      name_kh,
      gender,
      email,
      phone,
      company,
      address,
      emp_code,
      unique_no,
      unique_type_id,
      dob,
      note,
      biller_id,
      group_id,
      role,
      user_type,
      status,
      password,
      permissions,
      branch_ids,
      default_branch_id,
      warehouse_ids
    } = req.body;

    const [existing] = await db.query(
      'SELECT * FROM aura_users WHERE id = ? AND deleted_at IS NULL LIMIT 1',
      [id]
    );
    if (!existing || existing.length === 0) {
      return sendError(res, 'User not found', 404);
    }
    const oldUser = existing[0];

    const updates = [];
    const params = [];

    if (first_name !== undefined) { updates.push('first_name = ?'); params.push(first_name); }
    if (last_name !== undefined) { updates.push('last_name = ?'); params.push(last_name); }
    if (name_kh !== undefined) { updates.push('name_kh = ?'); params.push(name_kh); }
    if (gender !== undefined) { updates.push('gender = ?'); params.push(gender); }
    if (email !== undefined) { updates.push('email = ?'); params.push(email.trim()); }
    if (phone !== undefined) { updates.push('phone = ?'); params.push(phone); }
    if (company !== undefined) { updates.push('company = ?'); params.push(company); }
    if (address !== undefined) { updates.push('address = ?'); params.push(address); }
    if (emp_code !== undefined) { updates.push('emp_code = ?'); params.push(emp_code); }
    if (unique_no !== undefined) { updates.push('unique_no = ?'); params.push(unique_no); }
    if (unique_type_id !== undefined) { updates.push('unique_type_id = ?'); params.push(unique_type_id ? Number(unique_type_id) : null); }
    if (dob !== undefined) { updates.push('dob = ?'); params.push(dob ? String(dob).slice(0, 10) : null); }
    if (note !== undefined) { updates.push('note = ?'); params.push(note); }
    if (biller_id !== undefined) { updates.push('biller_id = ?'); params.push(biller_id ? Number(biller_id) : null); }

    let resolvedInfo = null;
    if (group_id !== undefined || role !== undefined || user_type !== undefined) {
      resolvedInfo = await resolveGroupAndType({
        group_id: group_id ?? undefined,
        role: role ?? oldUser.role,
        user_type: user_type ?? oldUser.user_type,
      });
      updates.push('group_id = ?', 'role = ?', 'level = ?', 'user_type = ?');
      params.push(resolvedInfo.groupId, resolvedInfo.roleName, resolvedInfo.level, resolvedInfo.userType);
    }

    if (permissions !== undefined) {
      updates.push('permissions = ?');
      params.push(permissions ? JSON.stringify(permissions) : null);
    }

    if (status !== undefined) {
      const normStatus = status === 'active' || status === 1 || status === true ? 'active' : 'inactive';
      updates.push('status = ?', 'active = ?');
      params.push(normStatus, normStatus === 'active' ? 1 : 0);
    }

    if (password && password.trim().length > 0) {
      const hash = await bcrypt.hash(password.trim(), 10);
      updates.push('password = ?', 'password_hash = ?', "password_algo = 'bcrypt'");
      params.push(hash, hash);
    }

    if (updates.length > 0) {
      updates.push('updated_at = NOW()');
      params.push(id);
      await db.query(`UPDATE aura_users SET ${updates.join(', ')} WHERE id = ?`, params);
    }

    // Update branches if provided
    if (Array.isArray(branch_ids)) {
      await db.query('DELETE FROM aura_user_billers WHERE user_id = ?', [id]);
      for (const bId of branch_ids) {
        const isDefault = Number(bId) === Number(default_branch_id) ? 1 : 0;
        await db.query(`
          INSERT IGNORE INTO aura_user_billers (user_id, biller_id, is_default, created_at)
          VALUES (?, ?, ?, NOW())
        `, [id, bId, isDefault]);
      }
    }

    // Update assigned warehouses if provided
    if (Array.isArray(warehouse_ids)) {
      await syncUserWarehouseAssignments(id, warehouse_ids);
    }

    const [[freshUser]] = await db.query('SELECT * FROM aura_users WHERE id = ? LIMIT 1', [id]);
    if (freshUser) {
      await syncUserToBorrowerProfile(freshUser, { createdBy: req.user?.id || 1 });
    }

    await logAuditTrail({
      userId: req.user.id,
      tableName: 'aura_users',
      action: 'update_user',
      recordId: id,
      oldValues: { group_id: oldUser.group_id, status: oldUser.status, email: oldUser.email, user_type: oldUser.user_type },
      newValues: { group_id: freshUser?.group_id, status: freshUser?.status, email: freshUser?.email, user_type: freshUser?.user_type },
      ipAddress: req.ip
    });

    return sendSuccess(res, { id: parseInt(id) }, 'User updated successfully');
  } catch (err) {
    console.error('[AdminUsers update error]', err);
    return sendError(res, 'Failed to update user', 500, err.message);
  }
};

/**
 * PUT /api/admin/users/:id/status
 */
exports.toggleUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const newStatus = status === 'active' || status === 1 ? 'active' : 'suspended';
    const activeBit = newStatus === 'active' ? 1 : 0;

    await db.query(
      'UPDATE aura_users SET status = ?, active = ?, updated_at = NOW() WHERE id = ?',
      [newStatus, activeBit, id]
    );

    await logAuditTrail({
      userId: req.user.id,
      tableName: 'aura_users',
      action: 'toggle_user_status',
      recordId: id,
      newValues: { status: newStatus },
      ipAddress: req.ip
    });

    return sendSuccess(res, { id: parseInt(id), status: newStatus }, `User status set to ${newStatus}`);
  } catch (err) {
    return sendError(res, 'Failed to toggle user status', 500, err.message);
  }
};

/**
 * DELETE /api/admin/users/:id
 */
exports.deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (parseInt(id) === 1) {
      return sendError(res, 'Root owner account cannot be deleted', 400);
    }

    await db.query(
      'UPDATE aura_users SET deleted_at = NOW(), status = "suspended", active = 0 WHERE id = ?',
      [id]
    );

    await logAuditTrail({
      userId: req.user.id,
      tableName: 'aura_users',
      action: 'delete_user',
      recordId: id,
      ipAddress: req.ip
    });

    return sendSuccess(res, { id: parseInt(id) }, 'User successfully deleted');
  } catch (err) {
    return sendError(res, 'Failed to delete user', 500, err.message);
  }
};
