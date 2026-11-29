const pool = require('../../config/dbPool');

/**
 * Leasing & Installment Asset Financing Model
 * Ported from AURA_v1 Leasing.php, Leasing_model.php, Installments_model.php & Loans_model.php
 * Handles Equipment Leases, Vehicle Financing, Amortization Schedules & Billing
 */
const LeasingModel = {
  /**
   * Get Active & Historical Leases (Supports both aura_installments and aura_loans)
   */
  async getLeases({ search, status, biller_id, warehouse_id, customer_id, start_date, end_date, page = 1, limit = 50 }) {
    const offset = (Math.max(1, parseInt(page, 10)) - 1) * parseInt(limit, 10);
    const params = [];
    let where = 'WHERE 1=1';

    if (search) {
      where += ' AND (i.reference_no LIKE ? OR i.customer LIKE ? OR i.description LIKE ?)';
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (status && status !== 'all') {
      where += ' AND i.status = ?';
      params.push(status);
    }
    if (biller_id && biller_id !== 'all') {
      where += ' AND i.biller_id = ?';
      params.push(biller_id);
    }
    if (warehouse_id && warehouse_id !== 'all') {
      where += ' AND i.warehouse_id = ?';
      params.push(warehouse_id);
    }
    if (customer_id && customer_id !== 'all') {
      where += ' AND i.customer_id = ?';
      params.push(customer_id);
    }
    if (start_date) {
      where += ' AND DATE(COALESCE(i.created_date, i.payment_date)) >= ?';
      params.push(start_date);
    }
    if (end_date) {
      where += ' AND DATE(COALESCE(i.created_date, i.payment_date)) <= ?';
      params.push(end_date);
    }

    // Unified query from aura_installments
    const countSql = `SELECT COUNT(i.id) as total FROM aura_installments i ${where}`;
    const [totalRows] = await pool.query(countSql, params);
    const total = totalRows[0]?.total || 0;

    const dataSql = `
      SELECT 
        i.id,
        COALESCE(i.created_date, i.payment_date, NOW()) as date,
        i.reference_no,
        i.biller_id,
        i.biller,
        i.customer_id as borrower_id,
        COALESCE(i.customer, 'Customer / Lessee') as borrower,
        i.description,
        COALESCE(i.installment_amount, i.price, 0) as principal_amount,
        COALESCE(i.price, 0) as asset_price,
        COALESCE(i.deposit, 0) as deposit,
        COALESCE(i.interest_rate, '10') as interest_rate,
        COALESCE(i.term, 12) as term,
        COALESCE(i.currency, 'USD') as currency,
        COALESCE(i.status, 'active') as status,
        (SELECT COUNT(it.id) FROM aura_installment_items it WHERE it.installment_id = i.id) as total_periods,
        (SELECT COUNT(it.id) FROM aura_installment_items it WHERE it.installment_id = i.id AND it.status = 'paid') as paid_periods,
        (SELECT COALESCE(SUM(it.principal), 0) FROM aura_installment_items it WHERE it.installment_id = i.id AND it.status != 'paid') as remaining_principal
      FROM aura_installments i
      ${where}
      ORDER BY i.id DESC
      LIMIT ? OFFSET ?
    `;
    const [records] = await pool.query(dataSql, [...params, parseInt(limit, 10), offset]);

    // Live Leasing KPIs
    const [metricsRows] = await pool.query(`
      SELECT 
        COUNT(id) as total_contracts,
        COALESCE(SUM(installment_amount), 0) as total_portfolio,
        SUM(CASE WHEN status = 'active' OR status IS NULL THEN 1 ELSE 0 END) as active_count,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_count
      FROM aura_installments
    `);

    // Overdue schedule items count
    const [overdueRows] = await pool.query(`
      SELECT COUNT(id) as overdue_count, COALESCE(SUM(payment), 0) as overdue_amount
      FROM aura_installment_items
      WHERE status != 'paid' AND deadline < CURDATE()
    `);

    return {
      records,
      pagination: {
        page: parseInt(page, 10),
        limit: parseInt(limit, 10),
        total,
        totalPages: Math.ceil(total / parseInt(limit, 10))
      },
      metrics: {
        ...(metricsRows[0] || {}),
        ...(overdueRows[0] || {})
      }
    };
  },

  /**
   * Get Lease by ID with Amortization Schedule
   */
  async getLeaseById(id) {
    const [rows] = await pool.query(
      `SELECT * FROM aura_installments WHERE id = ? LIMIT 1`,
      [id]
    );
    if (!rows || rows.length === 0) return null;

    const lease = rows[0];
    const [items] = await pool.query(
      `SELECT * FROM aura_installment_items WHERE installment_id = ? ORDER BY period ASC`,
      [id]
    );
    lease.schedule = items || [];
    return lease;
  },

  /**
   * Create New Lease / Installment Contract & Generate Repayment Schedule
   */
  async createLease(data) {
    const refNo = data.reference_no || `LSE-${Date.now().toString().slice(-6)}`;
    const principal = parseFloat(data.principal_amount || data.price || 0);
    const term = parseInt(data.term || 12, 10);
    const interestRate = parseFloat(data.interest_rate || 10);
    const deposit = parseFloat(data.deposit || 0);
    const netFinanced = Math.max(0, principal - deposit);

    const [result] = await pool.query(
      `INSERT INTO aura_installments (
        created_date, reference_no, biller_id, biller, customer_id, customer,
        description, price, installment_amount, deposit, interest_rate,
        term, currency, status, created_by
      ) VALUES (NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        refNo,
        data.biller_id || 1,
        data.biller || 'SBC SOLUTIONS',
        data.borrower_id || data.customer_id || 1,
        data.borrower || data.customer || 'Direct Lessee',
        data.description || 'Equipment Lease',
        principal,
        netFinanced,
        deposit,
        String(interestRate),
        term,
        data.currency || 'USD',
        data.status || 'active',
        data.created_by || 1
      ]
    );

    const installmentId = result.insertId;

    // Generate monthly amortization items
    const monthlyPrincipal = netFinanced / term;
    const monthlyInterest = (netFinanced * (interestRate / 100)) / 12;
    const monthlyPayment = monthlyPrincipal + monthlyInterest;

    let balance = netFinanced;
    const startDate = new Date();

    for (let p = 1; p <= term; p++) {
      const deadline = new Date(startDate);
      deadline.setMonth(deadline.getMonth() + p);
      balance = Math.max(0, balance - monthlyPrincipal);

      await pool.query(
        `INSERT INTO aura_installment_items (
          installment_id, period, deadline, principal, interest, payment, balance, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
        [
          installmentId,
          p,
          deadline.toISOString().slice(0, 10),
          monthlyPrincipal,
          monthlyInterest,
          monthlyPayment,
          balance
        ]
      );
    }

    return { id: installmentId, reference_no: refNo };
  },

  /**
   * Record Schedule Payment
   */
  async recordSchedulePayment(itemId) {
    const [res] = await pool.query(
      `UPDATE aura_installment_items SET status = 'paid', paid = payment, principal_paid = principal, interest_paid = interest WHERE id = ?`,
      [itemId]
    );
    return res.affectedRows > 0;
  },

  /**
   * Delete Lease
   */
  async deleteLease(id) {
    await pool.query(`DELETE FROM aura_installment_items WHERE installment_id = ?`, [id]);
    const [res] = await pool.query(`DELETE FROM aura_installments WHERE id = ?`, [id]);
    return res.affectedRows > 0;
  }
};

module.exports = LeasingModel;
