const pool = require('../../config/dbPool');

class RepairsModel {
  /**
   * Filterable, paginated repairs list with KPI metrics
   */
  static async getRepairs({
    search,
    status,
    warehouse_id,
    biller_id,
    customer_id,
    start_date,
    end_date,
    page = 1,
    limit = 50
  } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 50);
    const offset = (pageNum - 1) * limitNum;

    const whereClauses = ['1=1'];
    const params = [];

    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      whereClauses.push('(r.reference_no LIKE ? OR r.customer LIKE ? OR r.phone LIKE ? OR r.imei_number LIKE ? OR r.note LIKE ?)');
      params.push(term, term, term, term, term);
    }

    if (status && status !== 'all') {
      whereClauses.push('r.status = ?');
      params.push(status);
    }

    if (warehouse_id && warehouse_id !== 'all') {
      whereClauses.push('r.warehouse_id = ?');
      params.push(warehouse_id);
    }

    if (biller_id && biller_id !== 'all') {
      whereClauses.push('r.biller_id = ?');
      params.push(biller_id);
    }

    if (customer_id && customer_id !== 'all') {
      whereClauses.push('r.customer_id = ?');
      params.push(customer_id);
    }

    if (start_date) {
      whereClauses.push('DATE(r.date) >= ?');
      params.push(start_date);
    }

    if (end_date) {
      whereClauses.push('DATE(r.date) <= ?');
      params.push(end_date);
    }

    const whereSql = whereClauses.join(' AND ');

    // 1. Fetch paginated records
    const listSql = `
      SELECT 
        r.*,
        COALESCE(mt.name, 'General Device') AS machine_type_name,
        COALESCE(w.name, 'Main Warehouse') AS warehouse_name,
        COALESCE(u.username, 'Technician') AS created_by_name,
        (SELECT COUNT(*) FROM aura_repair_items ri WHERE ri.repair_id = r.id) AS item_count
      FROM aura_repairs r
      LEFT JOIN aura_machine_types mt ON r.machine_type_id = mt.id
      LEFT JOIN aura_warehouses w ON r.warehouse_id = w.id
      LEFT JOIN aura_users u ON r.created_by = u.id
      WHERE ${whereSql}
      ORDER BY r.date DESC, r.id DESC
      LIMIT ? OFFSET ?
    `;

    const [records] = await pool.query(listSql, [...params, limitNum, offset]);

    // 2. Fetch total count
    const countSql = `
      SELECT COUNT(*) AS total
      FROM aura_repairs r
      WHERE ${whereSql}
    `;
    const [countRows] = await pool.query(countSql, params);
    const totalRecords = countRows[0]?.total || 0;

    // 3. Compute KPI summary metrics
    const [metricsRows] = await pool.query(`
      SELECT 
        COUNT(*) AS total_jobs,
        SUM(CASE WHEN status IN ('received', 'checking', 'repairing', 'waiting_parts') THEN 1 ELSE 0 END) AS in_progress,
        SUM(CASE WHEN status IN ('done', 'completed') THEN 1 ELSE 0 END) AS done_count,
        SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS delivered_count,
        COALESCE(SUM(grand_total), 0) AS total_revenue
      FROM aura_repairs
    `);

    const [checkCount] = await pool.query(`
      SELECT COUNT(*) AS pending_checks FROM aura_repair_checks WHERE status = 'received' OR status = 'pending'
    `);

    const [maintCount] = await pool.query(`
      SELECT COUNT(*) AS scheduled_maintenances FROM aura_maintenance WHERE maintenance_status != 'completed'
    `);

    const m = metricsRows[0] || {};

    return {
      records,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: totalRecords,
        totalPages: Math.ceil(totalRecords / limitNum) || 1
      },
      metrics: {
        totalJobs: parseInt(m.total_jobs, 10) || 0,
        inProgress: parseInt(m.in_progress, 10) || 0,
        readyForDelivery: parseInt(m.done_count, 10) || 0,
        delivered: parseInt(m.delivered_count, 10) || 0,
        totalRevenue: parseFloat(m.total_revenue) || 0,
        pendingChecks: parseInt(checkCount[0]?.pending_checks, 10) || 0,
        scheduledMaintenances: parseInt(maintCount[0]?.scheduled_maintenances, 10) || 0
      }
    };
  }

  /**
   * Get single repair by ID with items
   */
  static async getRepairById(id) {
    const [repRows] = await pool.query(`
      SELECT 
        r.*,
        COALESCE(mt.name, 'General Device') AS machine_type_name,
        COALESCE(w.name, 'Main Warehouse') AS warehouse_name
      FROM aura_repairs r
      LEFT JOIN aura_machine_types mt ON r.machine_type_id = mt.id
      LEFT JOIN aura_warehouses w ON r.warehouse_id = w.id
      WHERE r.id = ?
      LIMIT 1
    `, [id]);

    if (!repRows.length) return null;
    const repair = repRows[0];

    const [items] = await pool.query(`
      SELECT 
        ri.*,
        COALESCE(p.name, ri.product_name) AS display_name,
        COALESCE(p.code, ri.product_code) AS display_code
      FROM aura_repair_items ri
      LEFT JOIN aura_products p ON ri.product_id = p.id
      WHERE ri.repair_id = ?
      ORDER BY ri.id ASC
    `, [id]);

    repair.items = items;
    return repair;
  }

  /**
   * Create a new repair order
   */
  static async createRepair(data, items = []) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      // Generate Reference No if not supplied
      let refNo = data.reference_no;
      if (!refNo) {
        const year = new Date().getFullYear();
        const [seqRow] = await conn.query(
          "SELECT COUNT(*) AS cnt FROM aura_repairs WHERE reference_no LIKE ?",
          [`REP/${year}/%`]
        );
        const nextSeq = (seqRow[0]?.cnt || 0) + 1;
        refNo = `REP/${year}/${String(nextSeq).padStart(4, '0')}`;
      }

      const totalAmount = items.reduce((sum, item) => sum + (parseFloat(item.subtotal) || (parseFloat(item.unit_price) * parseFloat(item.quantity) || 0)), 0);
      const grandTotal = parseFloat(data.grand_total) || totalAmount;

      const [insertRes] = await conn.query(`
        INSERT INTO aura_repairs (
          date, reference_no, customer_id, customer, phone,
          warehouse_id, biller_id, biller, note, staff_note,
          total, grand_total, status, machine_type_id, imei_number,
          receive_date, created_by
        ) VALUES (
          COALESCE(?, NOW()), ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, COALESCE(?, 'received'), ?, ?,
          COALESCE(?, NOW()), ?
        )
      `, [
        data.date || null,
        refNo,
        data.customer_id || null,
        data.customer || 'General Client',
        data.phone || '',
        data.warehouse_id || 1,
        data.biller_id || 3,
        data.biller || 'Aura Specialty Coffee Co., Ltd.',
        data.note || '',
        data.staff_note || '',
        totalAmount,
        grandTotal,
        data.status || 'received',
        data.machine_type_id || 1,
        data.imei_number || '',
        data.receive_date || null,
        data.created_by || 1
      ]);

      const repairId = insertRes.insertId;

      // Insert line items
      if (Array.isArray(items) && items.length > 0) {
        for (const it of items) {
          const qty = parseFloat(it.quantity) || 1;
          const price = parseFloat(it.unit_price) || 0;
          const sub = parseFloat(it.subtotal) || (qty * price);
          await conn.query(`
            INSERT INTO aura_repair_items (
              repair_id, product_id, product_code, product_name,
              real_unit_price, net_unit_price, unit_price, quantity,
              subtotal, problem_note, problem_status, warranty
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `, [
            repairId,
            it.product_id || null,
            it.product_code || 'AUR-SP',
            it.product_name || 'Repair Service / Spare Part',
            price,
            price,
            price,
            qty,
            sub,
            it.problem_note || '',
            it.problem_status || 'repairing',
            it.warranty || '30 Days'
          ]);
        }
      }

      await conn.commit();
      return { id: repairId, reference_no: refNo };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Update Repair Status
   */
  static async updateRepairStatus(id, status, staff_note = '') {
    const updates = ['status = ?'];
    const params = [status];

    if (staff_note) {
      updates.push('staff_note = CONCAT(COALESCE(staff_note, ""), "\n[", NOW(), "]: ", ?)');
      params.push(staff_note);
    }
    params.push(id);

    const [res] = await pool.query(
      `UPDATE aura_repairs SET ${updates.join(', ')} WHERE id = ?`,
      params
    );
    return res.affectedRows > 0;
  }

  /**
   * Delete Repair Order
   */
  static async deleteRepair(id) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query('DELETE FROM aura_repair_items WHERE repair_id = ?', [id]);
      const [res] = await conn.query('DELETE FROM aura_repairs WHERE id = ?', [id]);
      await conn.commit();
      return res.affectedRows > 0;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Get all repair spare parts / items
   */
  static async getRepairItems({ repair_id, search, page = 1, limit = 50 } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 50);
    const offset = (pageNum - 1) * limitNum;

    const whereClauses = ['1=1'];
    const params = [];

    if (repair_id) {
      whereClauses.push('ri.repair_id = ?');
      params.push(repair_id);
    }

    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      whereClauses.push('(ri.product_name LIKE ? OR ri.product_code LIKE ? OR r.reference_no LIKE ?)');
      params.push(term, term, term);
    }

    const whereSql = whereClauses.join(' AND ');

    const [records] = await pool.query(`
      SELECT 
        ri.*,
        r.reference_no AS repair_reference,
        r.customer AS customer_name,
        r.date AS repair_date
      FROM aura_repair_items ri
      LEFT JOIN aura_repairs r ON ri.repair_id = r.id
      WHERE ${whereSql}
      ORDER BY ri.id DESC
      LIMIT ? OFFSET ?
    `, [...params, limitNum, offset]);

    const [cnt] = await pool.query(`
      SELECT COUNT(*) AS total
      FROM aura_repair_items ri
      LEFT JOIN aura_repairs r ON ri.repair_id = r.id
      WHERE ${whereSql}
    `, params);

    return {
      records,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: cnt[0]?.total || 0
      }
    };
  }

  /**
   * Get pre-inspection checks
   */
  static async getRepairChecks({ search, status, page = 1, limit = 50 } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 50);
    const offset = (pageNum - 1) * limitNum;

    const whereClauses = ['1=1'];
    const params = [];

    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      whereClauses.push('(c.reference_no LIKE ? OR c.repair_reference_no LIKE ? OR c.customer LIKE ? OR c.imei_number LIKE ?)');
      params.push(term, term, term, term);
    }

    if (status && status !== 'all') {
      whereClauses.push('c.status = ?');
      params.push(status);
    }

    const whereSql = whereClauses.join(' AND ');

    const [records] = await pool.query(`
      SELECT 
        c.*,
        COALESCE(mt.name, 'Machinery') AS machine_type_name
      FROM aura_repair_checks c
      LEFT JOIN aura_machine_types mt ON c.machine_type_id = mt.id
      WHERE ${whereSql}
      ORDER BY c.date DESC, c.id DESC
      LIMIT ? OFFSET ?
    `, [...params, limitNum, offset]);

    const [cnt] = await pool.query(`
      SELECT COUNT(*) AS total FROM aura_repair_checks c WHERE ${whereSql}
    `, params);

    return {
      records,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: cnt[0]?.total || 0
      }
    };
  }

  /**
   * Get Maintenance Records (AURA_v1 aura_maintenance)
   */
  static async getMaintenances({ search, status, alert, page = 1, limit = 50 } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 50);
    const offset = (pageNum - 1) * limitNum;

    const whereClauses = ['1=1'];
    const params = [];

    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      whereClauses.push('(m.reference_no LIKE ? OR c.name LIKE ? OR s.reference_no LIKE ? OR m.note LIKE ?)');
      params.push(term, term, term, term);
    }

    if (status && status !== 'all') {
      whereClauses.push('m.maintenance_status = ?');
      params.push(status);
    }

    if (alert === 'true' || alert === '1') {
      // Due within next 7 days or overdue
      whereClauses.push('m.maintenance_date <= DATE_ADD(NOW(), INTERVAL 7 DAY) AND m.maintenance_status != "completed"');
    }

    const whereSql = whereClauses.join(' AND ');

    const [records] = await pool.query(`
      SELECT 
        m.*,
        COALESCE(c.name, 'Commercial Client') AS customer_name,
        COALESCE(c.phone, '') AS customer_phone,
        COALESCE(s.reference_no, 'INV-N/A') AS sale_reference_no,
        COALESCE(u.username, 'Admin') AS created_by_name
      FROM aura_maintenance m
      LEFT JOIN aura_companies c ON m.customer_id = c.id
      LEFT JOIN aura_sales s ON m.sale_id = s.id
      LEFT JOIN aura_users u ON m.created_by = u.id
      WHERE ${whereSql}
      ORDER BY m.maintenance_date ASC, m.id DESC
      LIMIT ? OFFSET ?
    `, [...params, limitNum, offset]);

    const [cnt] = await pool.query(`
      SELECT COUNT(*) AS total
      FROM aura_maintenance m
      LEFT JOIN aura_companies c ON m.customer_id = c.id
      LEFT JOIN aura_sales s ON m.sale_id = s.id
      WHERE ${whereSql}
    `, params);

    return {
      records,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: cnt[0]?.total || 0
      }
    };
  }

  /**
   * Create Maintenance Schedule Record
   */
  static async createMaintenance(data) {
    let refNo = data.reference_no;
    if (!refNo) {
      const yy = String(new Date().getFullYear()).slice(-2);
      const [seq] = await pool.query(
        "SELECT COUNT(*) AS cnt FROM aura_maintenance WHERE reference_no LIKE ?",
        [`MAIN${yy}/%`]
      );
      const nextSeq = (seq[0]?.cnt || 0) + 1;
      refNo = `MAIN${yy}/${String(nextSeq).padStart(4, '0')}`;
    }

    const [res] = await pool.query(`
      INSERT INTO aura_maintenance (
        date, maintenance_date, reference_no, sale_id, customer_id,
        amount, payment, note, maintenance_status, frequency, term, status, created_by
      ) VALUES (
        COALESCE(?, NOW()), ?, ?, ?, ?,
        ?, ?, ?, COALESCE(?, 'pending'), ?, ?, 1, ?
      )
    `, [
      data.date || null,
      data.maintenance_date || new Date(),
      refNo,
      data.sale_id || null,
      data.customer_id || 156,
      parseFloat(data.amount) || 0,
      parseFloat(data.payment) || 0,
      data.note || '',
      data.maintenance_status || 'pending',
      data.frequency || 'Monthly',
      parseInt(data.term, 10) || 12,
      data.created_by || 1
    ]);

    return { id: res.insertId, reference_no: refNo };
  }

  /**
   * Update Maintenance Record
   */
  static async updateMaintenance(id, data) {
    const [res] = await pool.query(`
      UPDATE aura_maintenance SET
        maintenance_status = COALESCE(?, maintenance_status),
        maintenance_date = COALESCE(?, maintenance_date),
        amount = COALESCE(?, amount),
        note = COALESCE(?, note)
      WHERE id = ?
    `, [
      data.maintenance_status || null,
      data.maintenance_date || null,
      data.amount !== undefined ? parseFloat(data.amount) : null,
      data.note !== undefined ? data.note : null,
      id
    ]);
    return res.affectedRows > 0;
  }

  /**
   * Delete Maintenance Record
   */
  static async deleteMaintenance(id) {
    const [res] = await pool.query('DELETE FROM aura_maintenance WHERE id = ?', [id]);
    return res.affectedRows > 0;
  }

  /**
   * Get Diagnostic Tests & Symptoms
   */
  static async getDiagnostics({ search } = {}) {
    let sql = 'SELECT * FROM aura_repair_diagnostics';
    const params = [];
    if (search && search.trim()) {
      sql += ' WHERE code LIKE ? OR name LIKE ? OR characteristic LIKE ?';
      const term = `%${search.trim()}%`;
      params.push(term, term, term);
    }
    sql += ' ORDER BY id ASC';
    const [rows] = await pool.query(sql, params);
    return rows;
  }

  /**
   * Get Machine & Equipment Types
   */
  static async getMachineTypes() {
    const [rows] = await pool.query('SELECT * FROM aura_machine_types ORDER BY id ASC');
    return rows;
  }
}

module.exports = RepairsModel;
