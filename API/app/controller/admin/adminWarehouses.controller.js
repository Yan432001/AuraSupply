const { db } = require('../../config/utill/helper');
const { sendSuccess, sendError } = require('../../config/utill/response');
const { logAuditTrail, parseWarehouseIdList } = require('../../services/accessControl.service');
const StockLedger = require('../../services/stockLedger.service');

const stripHtml = (val = '') => String(val || '').replace(/<[^>]*>/g, '').trim();

function canAccessWarehouse(req, warehouseId) {
  if (req.Owner || req.Admin || Number(req.user?.level) <= 2) return true;
  const ids = Array.isArray(req.warehouseIds) ? req.warehouseIds : [];
  return ids.includes(Number(warehouseId));
}

async function getDescendantWarehouseIds(rootId) {
  const [rows] = await db.query('SELECT id, parent_id FROM aura_warehouses');
  const descendants = new Set();
  const queue = [Number(rootId)];
  while (queue.length > 0) {
    const curr = queue.shift();
    for (const r of rows || []) {
      if (r.parent_id && Number(r.parent_id) === curr && !descendants.has(Number(r.id))) {
        descendants.add(Number(r.id));
        queue.push(Number(r.id));
      }
    }
  }
  return Array.from(descendants);
}

// Note: aura_products.quantity and aura_warehouses_products.quantity are maintained
// deterministically by MySQL triggers on aura_stock_movement via StockLedgerService.
async function syncProductTotalQty(_productId) {
  return;
}

async function resyncUserWarehouseCsv(userId) {
  const uid = Number(userId);
  if (!uid) return;
  try {
    const [rows] = await db.query(
      'SELECT warehouse_id FROM aura_user_warehouses WHERE user_id = ? ORDER BY is_default DESC, warehouse_id ASC',
      [uid]
    );
    const csv = (rows || []).map((r) => Number(r.warehouse_id)).filter(Boolean).join(',');
    await db.query('UPDATE aura_users SET warehouse_id = ? WHERE id = ?', [csv, uid]);
  } catch (err) {
    console.warn('[AdminWarehouses resyncUserWarehouseCsv]', err.message);
  }
}

/**
 * GET /api/admin/warehouses
 * Returns hierarchical Warehouse Groups -> Sub-Warehouses tree + flat list + stock & user assignment metrics
 */
exports.listWarehouses = async (req, res) => {
  try {
    const { biller_id, parent_id, is_group, search, status } = req.query;
    const isSuper = Boolean(req.Owner || req.Admin || Number(req.user?.level) <= 2);
    const allowedIds = Array.isArray(req.warehouseIds) ? req.warehouseIds : [];

    const [allRows] = await db.query(`
      SELECT w.id, w.code, w.name, w.address, w.map, w.phone, w.email,
             w.atten_name, w.fax, w.price_group_id, w.logo,
             w.default_currency, w.overselling, w.saleable,
             w.parent_id, COALESCE(w.is_group, 0) AS is_group,
             w.biller_id, COALESCE(w.status, 'active') AS status,
             w.description,
             pw.name AS parent_name, pw.code AS parent_code,
             c.name AS biller_name, c.code AS biller_code,
             pg.name AS price_group_name,
             cur.code AS currency_code, cur.name AS currency_name, cur.symbol AS currency_symbol
      FROM aura_warehouses w
      LEFT JOIN aura_warehouses pw ON pw.id = w.parent_id
      LEFT JOIN aura_companies c ON c.id = w.biller_id
      LEFT JOIN aura_price_groups pg ON pg.id = w.price_group_id
      LEFT JOIN aura_currencies cur ON cur.id = w.default_currency
      ORDER BY COALESCE(w.is_group, 0) DESC, COALESCE(w.parent_id, w.id) ASC, w.id ASC
    `);

    // Aggregate per-warehouse product stock stats
    const stockStatsMap = new Map();
    try {
      const [stockStats] = await db.query(`
        SELECT wp.warehouse_id,
               COUNT(DISTINCT wp.product_id) AS products_count,
               COALESCE(SUM(wp.quantity), 0) AS total_quantity,
               SUM(CASE WHEN wp.qty_alert IS NOT NULL AND wp.qty_alert > 0 AND wp.quantity <= wp.qty_alert THEN 1 ELSE 0 END) AS low_stock_count,
               COALESCE(SUM(wp.quantity * COALESCE(NULLIF(wp.avg_cost, 0), p.cost, p.price, 0)), 0) AS stock_value
        FROM aura_warehouses_products wp
        LEFT JOIN aura_products p ON p.id = wp.product_id
        GROUP BY wp.warehouse_id
      `);
      for (const s of stockStats || []) {
        stockStatsMap.set(Number(s.warehouse_id), {
          products_count: Number(s.products_count || 0),
          total_quantity: Number(s.total_quantity || 0),
          low_stock_count: Number(s.low_stock_count || 0),
          stock_value: Number(s.stock_value || 0),
        });
      }
    } catch (_) {}

    // Aggregate user assignments from aura_user_warehouses
    const usersByWhMap = new Map();
    const uniqueAssignedUsers = new Set();
    try {
      const [uwRows] = await db.query(`
        SELECT uw.warehouse_id, uw.user_id, uw.can_manage, uw.can_transfer, uw.can_adjust, uw.is_default,
               u.username, u.first_name, u.last_name, u.email, u.phone,
               COALESCE(g.name, u.role, 'staff') AS role_name
        FROM aura_user_warehouses uw
        JOIN aura_users u ON u.id = uw.user_id AND u.deleted_at IS NULL
        LEFT JOIN aura_groups g ON g.id = u.group_id
        ORDER BY u.id ASC
      `);
      for (const r of uwRows || []) {
        const wid = Number(r.warehouse_id);
        uniqueAssignedUsers.add(Number(r.user_id));
        if (!usersByWhMap.has(wid)) usersByWhMap.set(wid, []);
        usersByWhMap.get(wid).push({
          user_id: Number(r.user_id),
          username: r.username,
          name: `${r.first_name || ''} ${r.last_name || ''}`.trim() || r.username,
          email: r.email,
          phone: r.phone,
          role: r.role_name,
          can_manage: Number(r.can_manage) === 1,
          can_transfer: Number(r.can_transfer) === 1,
          can_adjust: Number(r.can_adjust) === 1,
          is_default: Number(r.is_default) === 1,
        });
      }
    } catch (_) {}

    // Scoped rows for non-admin staff
    const visibleBase = isSuper
      ? allRows
      : allRows.filter((w) => allowedIds.includes(Number(w.id)));

    // Enrich rows
    const enrichedAll = visibleBase.map((w) => {
      const wid = Number(w.id);
      const st = stockStatsMap.get(wid) || { products_count: 0, total_quantity: 0, low_stock_count: 0, stock_value: 0 };
      const assignedUsers = usersByWhMap.get(wid) || [];
      return {
        ...w,
        id: wid,
        parent_id: w.parent_id ? Number(w.parent_id) : null,
        biller_id: w.biller_id ? Number(w.biller_id) : null,
        price_group_id: w.price_group_id ? Number(w.price_group_id) : null,
        default_currency: w.default_currency ? Number(w.default_currency) : 1,
        is_group: Number(w.is_group) === 1,
        saleable: Number(w.saleable) === 1,
        overselling: Number(w.overselling || 0) === 1,
        clean_address: stripHtml(w.address),
        products_count: st.products_count,
        total_quantity: st.total_quantity,
        low_stock_count: st.low_stock_count,
        stock_value: st.stock_value,
        assigned_users: assignedUsers,
        assigned_users_count: assignedUsers.length,
        sub_warehouses_count: 0,
      };
    });

    // Compute child counts & group rollups
    const childrenByParent = new Map();
    for (const w of enrichedAll) {
      if (w.parent_id) {
        if (!childrenByParent.has(w.parent_id)) childrenByParent.set(w.parent_id, []);
        childrenByParent.get(w.parent_id).push(w);
      }
    }

    for (const w of enrichedAll) {
      const kids = childrenByParent.get(w.id) || [];
      w.sub_warehouses_count = kids.length;
      if (w.is_group && kids.length > 0) {
        w.group_products_count = kids.reduce((sum, k) => sum + k.products_count, 0) + w.products_count;
        w.group_total_quantity = kids.reduce((sum, k) => sum + k.total_quantity, 0) + w.total_quantity;
        w.group_low_stock_count = kids.reduce((sum, k) => sum + k.low_stock_count, 0) + w.low_stock_count;
      } else {
        w.group_products_count = w.products_count;
        w.group_total_quantity = w.total_quantity;
        w.group_low_stock_count = w.low_stock_count;
      }
    }

    // Apply optional UI filters
    let filtered = enrichedAll;
    if (biller_id && biller_id !== 'all') {
      const bid = Number(biller_id);
      filtered = filtered.filter((w) => Number(w.biller_id) === bid);
    }
    if (parent_id && parent_id !== 'all') {
      if (parent_id === 'root') {
        filtered = filtered.filter((w) => !w.parent_id);
      } else {
        const pid = Number(parent_id);
        filtered = filtered.filter((w) => w.id === pid || w.parent_id === pid);
      }
    }
    if (is_group === '1' || is_group === 'true') {
      filtered = filtered.filter((w) => w.is_group);
    } else if (is_group === '0' || is_group === 'false') {
      filtered = filtered.filter((w) => !w.is_group);
    }
    if (status && status !== 'all') {
      filtered = filtered.filter((w) => w.status === status);
    }
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      filtered = filtered.filter((w) =>
        (w.name || '').toLowerCase().includes(q) ||
        (w.code || '').toLowerCase().includes(q) ||
        (w.clean_address || '').toLowerCase().includes(q) ||
        (w.atten_name || '').toLowerCase().includes(q) ||
        (w.biller_name || '').toLowerCase().includes(q) ||
        (w.parent_name || '').toLowerCase().includes(q)
      );
    }

    // Build nested hierarchy tree for Tree/Group view
    const filteredById = new Map(filtered.map((w) => [w.id, { ...w, children: [] }]));
    const tree = [];
    for (const node of filteredById.values()) {
      if (node.parent_id && filteredById.has(node.parent_id)) {
        filteredById.get(node.parent_id).children.push(node);
      } else {
        tree.push(node);
      }
    }

    // Fetch dropdown metadata (price_groups, currencies, billers)
    let priceGroups = [];
    let currencies = [];
    let billers = [];
    try {
      const [pgRows] = await db.query('SELECT id, name FROM aura_price_groups ORDER BY id ASC');
      priceGroups = pgRows || [];
    } catch (_) {}
    try {
      const [curRows] = await db.query('SELECT id, code, name, symbol, rate FROM aura_currencies ORDER BY id ASC');
      currencies = curRows || [];
    } catch (_) {}
    try {
      const [bRows] = await db.query(`
        SELECT id, name, company, code
        FROM aura_companies
        WHERE ((group_name = 'biller' AND group_id IS NULL) OR company_type IN ('branch','store','shop','biller'))
          AND (status = 'active' OR status IS NULL)
          AND deleted_at IS NULL
        ORDER BY id ASC
      `);
      billers = bRows || [];
    } catch (_) {}

    const groups = enrichedAll.filter((w) => w.is_group);
    const subWarehouses = enrichedAll.filter((w) => !w.is_group);

    return sendSuccess(res, {
      warehouses: filtered,
      tree,
      groups: groups.map((g) => ({ id: g.id, code: g.code, name: g.name, biller_id: g.biller_id })),
      price_groups: priceGroups,
      currencies,
      billers,
      stats: {
        total: enrichedAll.length,
        groups: groups.length,
        sub_warehouses: subWarehouses.length,
        tracked_skus: enrichedAll.reduce((sum, w) => sum + w.products_count, 0),
        assigned_users: uniqueAssignedUsers.size,
      },
    });
  } catch (err) {
    console.error('[AdminWarehouses listWarehouses error]', err);
    return sendError(res, 'Failed to fetch warehouses', 500, err.message);
  }
};

/**
 * POST /api/admin/warehouses
 * Create a Warehouse Group (is_group = 1) or Sub-Warehouse / Depot (is_group = 0)
 */
exports.createWarehouse = async (req, res) => {
  try {
    const {
      code,
      name,
      atten_name = '',
      phone = '',
      email = '',
      address = '',
      price_group_id = null,
      default_currency = 1,
      saleable = true,
      overselling = false,
      is_group = false,
      parent_id = null,
      biller_id = null,
      status = 'active',
      description = '',
      assigned_user_ids = [],
    } = req.body;

    if (!code || !String(code).trim() || !name || !String(name).trim()) {
      return sendError(res, 'Warehouse code and name are required', 400);
    }

    const cleanCode = String(code).trim().toUpperCase();
    const cleanName = String(name).trim();
    const isGroupInt = is_group === true || is_group === 1 || is_group === '1' ? 1 : 0;
    const parentIdNum = !isGroupInt && parent_id ? Number(parent_id) : null;
    const billerIdNum = biller_id ? Number(biller_id) : null;

    // Enforce unique warehouse code (matching AURA_v1 System_settings::add_warehouse)
    const [dup] = await db.query('SELECT id FROM aura_warehouses WHERE LOWER(code) = LOWER(?) LIMIT 1', [cleanCode]);
    if (dup && dup.length > 0) {
      return sendError(res, `Warehouse code '${cleanCode}' already exists`, 400);
    }

    if (parentIdNum) {
      const [parentRow] = await db.query('SELECT id, is_group FROM aura_warehouses WHERE id = ? LIMIT 1', [parentIdNum]);
      if (!parentRow || parentRow.length === 0) {
        return sendError(res, 'Selected parent Warehouse Group not found', 400);
      }
      // Ensure parent is marked as a group if a sub-warehouse is attached under it
      if (Number(parentRow[0].is_group) !== 1) {
        await db.query('UPDATE aura_warehouses SET is_group = 1 WHERE id = ?', [parentIdNum]);
      }
    }

    const [ins] = await db.query(
      `INSERT INTO aura_warehouses
         (code, name, address, phone, email, atten_name, price_group_id, default_currency,
          overselling, saleable, parent_id, is_group, biller_id, status, description, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [
        cleanCode,
        cleanName,
        address ? String(address).trim() : '',
        phone ? String(phone).trim() : '',
        email ? String(email).trim() : '',
        atten_name ? String(atten_name).trim() : '',
        price_group_id ? Number(price_group_id) : null,
        default_currency ? Number(default_currency) : 1,
        overselling ? 1 : 0,
        isGroupInt === 1 ? 0 : (saleable === false || saleable === 0 || saleable === '0' ? 0 : 1),
        parentIdNum,
        isGroupInt,
        billerIdNum,
        status === 'inactive' ? 'inactive' : 'active',
        description ? String(description).trim() : '',
      ]
    );

    const newId = ins.insertId;

    // Optional initial user assignments
    if (Array.isArray(assigned_user_ids) && assigned_user_ids.length > 0) {
      for (const uid of assigned_user_ids) {
        const userIdNum = Number(uid);
        if (!userIdNum) continue;
        await db.query(
          `INSERT IGNORE INTO aura_user_warehouses (user_id, warehouse_id, can_manage, can_transfer, can_adjust, is_default)
           VALUES (?, ?, 1, 1, 1, 0)`,
          [userIdNum, newId]
        );
        await resyncUserWarehouseCsv(userIdNum);
      }
    }

    await logAuditTrail({
      userId: req.user?.id,
      tableName: 'aura_warehouses',
      action: 'create',
      recordId: newId,
      newValues: { code: cleanCode, name: cleanName, is_group: isGroupInt, parent_id: parentIdNum, biller_id: billerIdNum },
      ipAddress: req.ip,
    });

    return sendSuccess(
      res,
      { id: newId, code: cleanCode, name: cleanName, is_group: isGroupInt === 1, parent_id: parentIdNum },
      isGroupInt ? 'Warehouse Group created successfully' : 'Sub-Warehouse created successfully',
      null,
      201
    );
  } catch (err) {
    console.error('[AdminWarehouses createWarehouse error]', err);
    return sendError(res, 'Failed to create warehouse', 500, err.message);
  }
};

/**
 * PUT /api/admin/warehouses/:id
 * Update a Warehouse Group or Sub-Warehouse
 */
exports.updateWarehouse = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return sendError(res, 'Invalid warehouse ID', 400);

    const [[existing]] = await db.query('SELECT * FROM aura_warehouses WHERE id = ? LIMIT 1', [id]);
    if (!existing) return sendError(res, 'Warehouse not found', 404);

    const {
      code,
      name,
      atten_name,
      phone,
      email,
      address,
      price_group_id,
      default_currency,
      saleable,
      overselling,
      is_group,
      parent_id,
      biller_id,
      status,
      description,
    } = req.body;

    const cleanCode = code !== undefined ? String(code).trim().toUpperCase() : existing.code;
    const cleanName = name !== undefined ? String(name).trim() : existing.name;
    if (!cleanCode || !cleanName) {
      return sendError(res, 'Warehouse code and name are required', 400);
    }

    if (cleanCode.toLowerCase() !== String(existing.code || '').toLowerCase()) {
      const [dup] = await db.query('SELECT id FROM aura_warehouses WHERE LOWER(code) = LOWER(?) AND id != ? LIMIT 1', [cleanCode, id]);
      if (dup && dup.length > 0) {
        return sendError(res, `Warehouse code '${cleanCode}' already exists`, 400);
      }
    }

    const nextIsGroup = is_group !== undefined
      ? (is_group === true || is_group === 1 || is_group === '1' ? 1 : 0)
      : Number(existing.is_group || 0);

    let nextParentId = parent_id !== undefined ? (parent_id ? Number(parent_id) : null) : existing.parent_id;
    if (nextIsGroup === 1) {
      nextParentId = null;
    }

    // Prevent circular hierarchy
    if (nextParentId) {
      if (nextParentId === id) {
        return sendError(res, 'A warehouse cannot be its own parent group', 400);
      }
      const descendants = await getDescendantWarehouseIds(id);
      if (descendants.includes(nextParentId)) {
        return sendError(res, 'Circular hierarchy detected: cannot set a child warehouse as parent', 400);
      }
      await db.query('UPDATE aura_warehouses SET is_group = 1 WHERE id = ?', [nextParentId]);
    }

    await db.query(
      `UPDATE aura_warehouses SET
         code = ?,
         name = ?,
         atten_name = ?,
         phone = ?,
         email = ?,
         address = ?,
         price_group_id = ?,
         default_currency = ?,
         saleable = ?,
         overselling = ?,
         is_group = ?,
         parent_id = ?,
         biller_id = ?,
         status = ?,
         description = ?,
         updated_at = NOW()
       WHERE id = ?`,
      [
        cleanCode,
        cleanName,
        atten_name !== undefined ? String(atten_name || '').trim() : existing.atten_name,
        phone !== undefined ? String(phone || '').trim() : existing.phone,
        email !== undefined ? String(email || '').trim() : existing.email,
        address !== undefined ? String(address || '').trim() : existing.address,
        price_group_id !== undefined ? (price_group_id ? Number(price_group_id) : null) : existing.price_group_id,
        default_currency !== undefined ? (default_currency ? Number(default_currency) : 1) : existing.default_currency,
        saleable !== undefined ? (saleable === true || saleable === 1 || saleable === '1' ? 1 : 0) : existing.saleable,
        overselling !== undefined ? (overselling === true || overselling === 1 || overselling === '1' ? 1 : 0) : existing.overselling,
        nextIsGroup,
        nextParentId,
        biller_id !== undefined ? (biller_id ? Number(biller_id) : null) : existing.biller_id,
        status !== undefined ? (status === 'inactive' ? 'inactive' : 'active') : (existing.status || 'active'),
        description !== undefined ? String(description || '').trim() : existing.description,
        id,
      ]
    );

    await logAuditTrail({
      userId: req.user?.id,
      tableName: 'aura_warehouses',
      action: 'update',
      recordId: id,
      oldValues: { code: existing.code, name: existing.name, parent_id: existing.parent_id, is_group: existing.is_group },
      newValues: { code: cleanCode, name: cleanName, parent_id: nextParentId, is_group: nextIsGroup },
      ipAddress: req.ip,
    });

    return sendSuccess(res, { id, code: cleanCode, name: cleanName }, 'Warehouse updated successfully');
  } catch (err) {
    console.error('[AdminWarehouses updateWarehouse error]', err);
    return sendError(res, 'Failed to update warehouse', 500, err.message);
  }
};

/**
 * DELETE /api/admin/warehouses/:id
 * Delete a Warehouse or Warehouse Group safely
 */
exports.deleteWarehouse = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return sendError(res, 'Invalid warehouse ID', 400);

    const [[existing]] = await db.query('SELECT * FROM aura_warehouses WHERE id = ? LIMIT 1', [id]);
    if (!existing) return sendError(res, 'Warehouse not found', 404);

    // Block deletion if Warehouse Group still owns child Sub-Warehouses
    const [children] = await db.query('SELECT id, name FROM aura_warehouses WHERE parent_id = ?', [id]);
    if (children && children.length > 0) {
      return sendError(
        res,
        `Cannot delete '${existing.name}' because it still contains ${children.length} sub-warehouse(s). Move or delete them first.`,
        400
      );
    }

    // Track affected users & products so we keep all synced tables clean
    const [affectedUsers] = await db.query('SELECT user_id FROM aura_user_warehouses WHERE warehouse_id = ?', [id]);
    const [affectedProds] = await db.query(
      'SELECT product_id, quantity, avg_cost FROM aura_warehouses_products WHERE warehouse_id = ?',
      [id]
    );

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      // Zero any non-zero balances via ledger so aura_products.quantity stays 100% consistent with aura_stock_movement
      for (const p of affectedProds || []) {
        if (Math.abs(parseFloat(p.quantity || 0)) > 0.0001) {
          await StockLedger.setTargetStockViaLedger(conn, {
            productId: p.product_id,
            warehouseId: id,
            targetQuantity: 0,
            unitCost: parseFloat(p.avg_cost || 0),
            referenceNo: `WH-DEL-${id}-${p.product_id}`,
            transaction: StockLedger.TX.ADJUSTMENT,
            transactionId: id,
            userId: req.user?.id || 1,
          });
        }
      }
      await conn.query('DELETE FROM aura_user_warehouses WHERE warehouse_id = ?', [id]);
      await conn.query('DELETE FROM aura_warehouses_products WHERE warehouse_id = ?', [id]);
      await conn.query('DELETE FROM aura_warehouses WHERE id = ?', [id]);
      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    for (const u of affectedUsers || []) {
      await resyncUserWarehouseCsv(u.user_id);
    }

    await logAuditTrail({
      userId: req.user?.id,
      tableName: 'aura_warehouses',
      action: 'delete',
      recordId: id,
      oldValues: { code: existing.code, name: existing.name },
      ipAddress: req.ip,
    });

    return sendSuccess(res, { id }, `Warehouse '${existing.name}' deleted successfully`);
  } catch (err) {
    console.error('[AdminWarehouses deleteWarehouse error]', err);
    return sendError(res, 'Failed to delete warehouse', 500, err.message);
  }
};

/**
 * GET /api/admin/warehouses/:id/products
 * List products stored inside a Sub-Warehouse (or aggregated across all Sub-Warehouses of a Group)
 */
exports.getWarehouseProducts = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return sendError(res, 'Invalid warehouse ID', 400);
    if (!canAccessWarehouse(req, id)) {
      return sendError(res, 'Access denied: you do not have permission to view this warehouse', 403);
    }

    const [[wh]] = await db.query('SELECT id, code, name, is_group, parent_id FROM aura_warehouses WHERE id = ? LIMIT 1', [id]);
    if (!wh) return sendError(res, 'Warehouse not found', 404);

    const targetIds = [id];
    if (Number(wh.is_group) === 1) {
      const desc = await getDescendantWarehouseIds(id);
      targetIds.push(...desc);
    }

    const { search, low_stock_only } = req.query;
    let whereSql = 'WHERE wp.warehouse_id IN (?)';
    const params = [targetIds];

    if (search && String(search).trim()) {
      const q = `%${String(search).trim()}%`;
      whereSql += ' AND (p.name LIKE ? OR p.code LIKE ? OR wp.rack LIKE ? OR c.name LIKE ?)';
      params.push(q, q, q, q);
    }
    if (low_stock_only === '1' || low_stock_only === 'true') {
      whereSql += ' AND wp.qty_alert IS NOT NULL AND wp.qty_alert > 0 AND wp.quantity <= wp.qty_alert';
    }

    const [rows] = await db.query(
      `SELECT wp.id, wp.product_id, wp.warehouse_id, wp.quantity, wp.weight, wp.rack, wp.rack_id,
              wp.avg_cost, wp.qty_alert,
              w.code AS warehouse_code, w.name AS warehouse_name,
              p.code AS product_code, p.name AS product_name, p.image, p.price, p.cost,
              p.unit AS unit_id, c.name AS category_name
       FROM aura_warehouses_products wp
       JOIN aura_products p ON p.id = wp.product_id
       JOIN aura_warehouses w ON w.id = wp.warehouse_id
       LEFT JOIN aura_categories c ON c.id = p.category_id
       ${whereSql}
       ORDER BY w.id ASC, p.name ASC
       LIMIT 500`,
      params
    );

    const formatted = (rows || []).map((r) => {
      const qty = Number(r.quantity || 0);
      const unitCost = Number(r.avg_cost || 0) > 0 ? Number(r.avg_cost) : Number(r.cost || r.price || 0);
      const alertQty = r.qty_alert !== null && r.qty_alert !== undefined ? Number(r.qty_alert) : null;
      return {
        ...r,
        quantity: qty,
        avg_cost: Number(r.avg_cost || 0),
        price: Number(r.price || 0),
        cost: Number(r.cost || 0),
        qty_alert: alertQty,
        stock_value: Number((qty * unitCost).toFixed(2)),
        is_low_stock: alertQty !== null && alertQty > 0 && qty <= alertQty,
      };
    });

    return sendSuccess(res, {
      warehouse: { ...wh, is_group: Number(wh.is_group) === 1 },
      products: formatted,
      total: formatted.length,
    });
  } catch (err) {
    console.error('[AdminWarehouses getWarehouseProducts error]', err);
    return sendError(res, 'Failed to fetch warehouse products', 500, err.message);
  }
};

/**
 * GET /api/admin/warehouses/:id/available-products
 * Searchable catalog of products to assign/add into this warehouse
 */
exports.getAvailableProductsForWarehouse = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return sendError(res, 'Invalid warehouse ID', 400);
    if (!canAccessWarehouse(req, id)) {
      return sendError(res, 'Access denied to this warehouse', 403);
    }

    const { search = '', limit = 80 } = req.query;
    const lim = Math.min(200, Math.max(10, Number(limit) || 80));
    const params = [id];
    let whereSql = 'WHERE 1=1';
    if (search && String(search).trim()) {
      const q = `%${String(search).trim()}%`;
      whereSql += ' AND (p.name LIKE ? OR p.code LIKE ?)';
      params.push(q, q);
    }
    params.push(lim);

    const [rows] = await db.query(
      `SELECT p.id, p.code, p.name, p.price, p.cost, p.image, c.name AS category_name,
              wp.quantity AS warehouse_qty, wp.rack AS warehouse_rack, wp.qty_alert AS warehouse_qty_alert,
              CASE WHEN wp.id IS NOT NULL THEN 1 ELSE 0 END AS is_assigned
       FROM aura_products p
       LEFT JOIN aura_categories c ON c.id = p.category_id
       LEFT JOIN aura_warehouses_products wp ON wp.product_id = p.id AND wp.warehouse_id = ?
       ${whereSql}
       ORDER BY is_assigned ASC, p.name ASC
       LIMIT ?`,
      params
    );

    return sendSuccess(res, { products: rows || [] });
  } catch (err) {
    console.error('[AdminWarehouses getAvailableProductsForWarehouse error]', err);
    return sendError(res, 'Failed to load available products', 500, err.message);
  }
};

/**
 * POST /api/admin/warehouses/:id/products
 * PUT  /api/admin/warehouses/:id/products/:productId
 * Assign one or multiple products into a warehouse or update qty/rack/qty_alert/avg_cost
 */
exports.upsertWarehouseProducts = async (req, res) => {
  try {
    const warehouseId = Number(req.params.id);
    if (!warehouseId) return sendError(res, 'Invalid warehouse ID', 400);
    if (!canAccessWarehouse(req, warehouseId)) {
      return sendError(res, 'Access denied: you cannot manage stock in this warehouse', 403);
    }

    const [[wh]] = await db.query('SELECT id, name, is_group FROM aura_warehouses WHERE id = ? LIMIT 1', [warehouseId]);
    if (!wh) return sendError(res, 'Warehouse not found', 404);
    if (Number(wh.is_group) === 1) {
      return sendError(res, 'Products must be assigned to a Sub-Warehouse rather than a top-level Warehouse Group', 400);
    }

    const items = Array.isArray(req.body.items)
      ? req.body.items
      : [{
          product_id: req.params.productId || req.body.product_id,
          quantity: req.body.quantity,
          rack: req.body.rack,
          qty_alert: req.body.qty_alert,
          avg_cost: req.body.avg_cost,
        }];

    let updatedCount = 0;
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      for (const item of items) {
        const pid = Number(item.product_id);
        if (!pid) continue;

        const [[prod]] = await conn.query('SELECT id, cost, price FROM aura_products WHERE id = ? LIMIT 1', [pid]);
        if (!prod) continue;

        const hasQty = item.quantity !== undefined && item.quantity !== '' && item.quantity !== null;
        const qty = hasQty ? Number(item.quantity) : null;
        const rack = item.rack !== undefined ? String(item.rack || '').trim() : null;
        const rackId = item.rack_id ? Number(item.rack_id) : null;
        const qtyAlert = item.qty_alert !== undefined && item.qty_alert !== '' && item.qty_alert !== null ? Number(item.qty_alert) : null;
        const avgCost = item.avg_cost !== undefined && item.avg_cost !== '' ? Number(item.avg_cost) : Number(prod.cost || prod.price || 0);

        const [[existing]] = await conn.query(
          'SELECT id FROM aura_warehouses_products WHERE warehouse_id = ? AND product_id = ? LIMIT 1',
          [warehouseId, pid]
        );

        // Update metadata ONLY (rack, rack_id, qty_alert, avg_cost); quantity is strictly owned by StockLedger triggers
        if (existing) {
          await conn.query(
            `UPDATE aura_warehouses_products
             SET rack = COALESCE(?, rack), rack_id = COALESCE(?, rack_id), qty_alert = ?, avg_cost = ?
             WHERE id = ?`,
            [rack, rackId, qtyAlert, avgCost, existing.id]
          );
        } else {
          await conn.query(
            `INSERT INTO aura_warehouses_products (product_id, warehouse_id, quantity, weight, rack, rack_id, avg_cost, qty_alert)
             VALUES (?, ?, 0, 0, ?, ?, ?, ?)`,
            [pid, warehouseId, rack || '', rackId, avgCost, qtyAlert]
          );
        }

        // Route any quantity change through aura_stock_movement so zero drift occurs
        if (hasQty && Number.isFinite(qty)) {
          await StockLedger.setTargetStockViaLedger(conn, {
            productId: pid,
            warehouseId,
            rackId,
            rackCode: rack,
            batchNo: item.batch_no || null,
            expiry: item.expiry || null,
            targetQuantity: qty,
            unitCost: avgCost,
            referenceNo: `WH-SYNC-${warehouseId}-${pid}`,
            transaction: StockLedger.TX.ADJUSTMENT,
            transactionId: warehouseId,
            userId: req.user?.id || 1,
          });
        }

        updatedCount++;
      }

      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    await logAuditTrail({
      userId: req.user?.id,
      tableName: 'aura_warehouses_products',
      action: 'update',
      recordId: warehouseId,
      newValues: { warehouse_id: warehouseId, updated_count: updatedCount },
      ipAddress: req.ip,
    });

    return sendSuccess(res, { warehouse_id: warehouseId, updated_count: updatedCount }, `${updatedCount} product(s) saved in ${wh.name}`);
  } catch (err) {
    console.error('[AdminWarehouses upsertWarehouseProducts error]', err);
    return sendError(res, 'Failed to update warehouse product stock', 500, err.message);
  }
};

/**
 * DELETE /api/admin/warehouses/:id/products/:productId
 * Remove a product record from a warehouse and resync total stock
 */
exports.removeWarehouseProduct = async (req, res) => {
  try {
    const warehouseId = Number(req.params.id);
    const productId = Number(req.params.productId);
    if (!warehouseId || !productId) return sendError(res, 'Invalid warehouse or product ID', 400);
    if (!canAccessWarehouse(req, warehouseId)) {
      return sendError(res, 'Access denied to this warehouse', 403);
    }

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      await StockLedger.setTargetStockViaLedger(conn, {
        productId,
        warehouseId,
        targetQuantity: 0,
        referenceNo: `WH-RM-${warehouseId}-${productId}`,
        transaction: StockLedger.TX.ADJUSTMENT,
        transactionId: warehouseId,
        userId: req.user?.id || 1,
      });
      await conn.query(
        'DELETE FROM aura_warehouses_products WHERE warehouse_id = ? AND product_id = ?',
        [warehouseId, productId]
      );
      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    return sendSuccess(res, { warehouse_id: warehouseId, product_id: productId }, 'Product removed from warehouse');
  } catch (err) {
    console.error('[AdminWarehouses removeWarehouseProduct error]', err);
    return sendError(res, 'Failed to remove product from warehouse', 500, err.message);
  }
};

/**
 * GET /api/admin/warehouses/:id/users
 * Return all staff users + direct/inherited access permissions for this warehouse or group
 */
exports.getWarehouseUsers = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return sendError(res, 'Invalid warehouse ID', 400);

    const [[wh]] = await db.query('SELECT id, code, name, is_group, parent_id FROM aura_warehouses WHERE id = ? LIMIT 1', [id]);
    if (!wh) return sendError(res, 'Warehouse not found', 404);

    // Fetch all admin/staff accounts (excluding customer/student/borrower/parent portal-only users)
    const [users] = await db.query(`
      SELECT u.id, u.username, u.first_name, u.last_name, u.email, u.phone, u.warehouse_id,
             u.group_id, COALESCE(g.name, u.role, 'staff') AS role_name,
             COALESCE(g.level, u.level, 30) AS level,
             COALESCE(g.description, g.name, u.role) AS role_label
      FROM aura_users u
      LEFT JOIN aura_groups g ON g.id = u.group_id
      WHERE u.deleted_at IS NULL
        AND LOWER(COALESCE(g.name, u.role, 'staff')) NOT IN ('customer', 'buyer', 'borrower', 'student', 'parent')
      ORDER BY COALESCE(g.level, 30) ASC, u.id ASC
    `);

    const [directRows] = await db.query(
      'SELECT user_id, can_manage, can_transfer, can_adjust, is_default FROM aura_user_warehouses WHERE warehouse_id = ?',
      [id]
    );
    const directMap = new Map((directRows || []).map((r) => [Number(r.user_id), r]));

    // Check inherited permissions if this warehouse belongs to a parent Warehouse Group
    const inheritedUserIds = new Set();
    if (wh.parent_id) {
      const [parentRows] = await db.query(
        'SELECT user_id FROM aura_user_warehouses WHERE warehouse_id = ?',
        [Number(wh.parent_id)]
      );
      for (const pr of parentRows || []) {
        inheritedUserIds.add(Number(pr.user_id));
      }
    }

    const formatted = (users || []).map((u) => {
      const uid = Number(u.id);
      const isRoot = Number(u.level) <= 2 || ['owner', 'admin'].includes(String(u.role_name || '').toLowerCase());
      const direct = directMap.get(uid);
      const legacyIds = parseWarehouseIdList(u.warehouse_id);
      const hasLegacy = !direct && legacyIds.includes(id);
      const inheritedFromGroup = inheritedUserIds.has(uid);

      return {
        user_id: uid,
        username: u.username,
        name: `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.username,
        email: u.email,
        phone: u.phone,
        role: u.role_name,
        role_label: u.role_label,
        level: Number(u.level || 30),
        is_root: isRoot,
        assigned: Boolean(direct || hasLegacy),
        inherited_from_group: inheritedFromGroup,
        can_manage: isRoot || (direct ? Number(direct.can_manage) === 1 : hasLegacy || inheritedFromGroup),
        can_transfer: isRoot || (direct ? Number(direct.can_transfer) === 1 : hasLegacy || inheritedFromGroup),
        can_adjust: isRoot || (direct ? Number(direct.can_adjust) === 1 : hasLegacy || inheritedFromGroup),
        is_default: direct ? Number(direct.is_default) === 1 : false,
      };
    });

    return sendSuccess(res, {
      warehouse: { ...wh, is_group: Number(wh.is_group) === 1 },
      users: formatted,
    });
  } catch (err) {
    console.error('[AdminWarehouses getWarehouseUsers error]', err);
    return sendError(res, 'Failed to fetch warehouse user assignments', 500, err.message);
  }
};

/**
 * PUT /api/admin/warehouses/:id/users
 * Save per-user access permissions for a Warehouse Group or Sub-Warehouse
 */
exports.updateWarehouseUsers = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return sendError(res, 'Invalid warehouse ID', 400);

    const [[wh]] = await db.query('SELECT id, name FROM aura_warehouses WHERE id = ? LIMIT 1', [id]);
    if (!wh) return sendError(res, 'Warehouse not found', 404);

    const rawList = Array.isArray(req.body.assignments)
      ? req.body.assignments
      : Array.isArray(req.body.user_ids)
      ? req.body.user_ids.map((uid) => ({ user_id: uid, can_manage: true, can_transfer: true, can_adjust: true, is_default: false }))
      : [];

    // Remember previously assigned users so their CSV warehouse_id gets resynced too
    const [prevRows] = await db.query('SELECT user_id FROM aura_user_warehouses WHERE warehouse_id = ?', [id]);
    const affectedUserIds = new Set((prevRows || []).map((r) => Number(r.user_id)));

    await db.query('DELETE FROM aura_user_warehouses WHERE warehouse_id = ?', [id]);

    for (const item of rawList) {
      const uid = Number(item.user_id || item.id);
      if (!uid) continue;
      affectedUserIds.add(uid);
      await db.query(
        `INSERT INTO aura_user_warehouses (user_id, warehouse_id, can_manage, can_transfer, can_adjust, is_default)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           can_manage = VALUES(can_manage),
           can_transfer = VALUES(can_transfer),
           can_adjust = VALUES(can_adjust),
           is_default = VALUES(is_default)`,
        [
          uid,
          id,
          item.can_manage !== false ? 1 : 0,
          item.can_transfer !== false ? 1 : 0,
          item.can_adjust !== false ? 1 : 0,
          item.is_default ? 1 : 0,
        ]
      );
    }

    for (const uid of affectedUserIds) {
      await resyncUserWarehouseCsv(uid);
    }

    await logAuditTrail({
      userId: req.user?.id,
      tableName: 'aura_user_warehouses',
      action: 'update',
      recordId: id,
      newValues: { warehouse_id: id, assigned_count: rawList.length },
      ipAddress: req.ip,
    });

    return sendSuccess(res, { warehouse_id: id, assigned_count: rawList.length }, `User access updated for '${wh.name}'`);
  } catch (err) {
    console.error('[AdminWarehouses updateWarehouseUsers error]', err);
    return sendError(res, 'Failed to update warehouse users', 500, err.message);
  }
};
