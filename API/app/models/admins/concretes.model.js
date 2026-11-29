const pool = require('../../config/dbPool');

/**
 * Concretes & Command Fleet Model
 * Ported from AURA_v1 Concretes.php & Concretes_model.php
 * Handles Ready-Mix Concrete Sales, Mixers, Pump Trucks, Deliveries & Fuel
 */
const ConcretesModel = {
  /**
   * Get Concrete Deliveries / Sales
   */
  async getDeliveries({ search, status, biller_id, warehouse_id, customer_id, start_date, end_date, page = 1, limit = 50 }) {
    const offset = (Math.max(1, parseInt(page, 10)) - 1) * parseInt(limit, 10);
    const params = [];
    let where = 'WHERE 1=1';

    if (search) {
      where += ' AND (cs.reference_no LIKE ? OR cs.customer LIKE ? OR cs.location_name LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s, s);
    }
    if (status) {
      where += ' AND cs.sale_status = ?';
      params.push(status);
    }
    if (biller_id && biller_id !== 'all') {
      where += ' AND cs.biller_id = ?';
      params.push(biller_id);
    }
    if (warehouse_id && warehouse_id !== 'all') {
      where += ' AND cs.warehouse_id = ?';
      params.push(warehouse_id);
    }
    if (customer_id) {
      where += ' AND cs.customer_id = ?';
      params.push(customer_id);
    }
    if (start_date) {
      where += ' AND DATE(cs.date) >= ?';
      params.push(start_date);
    }
    if (end_date) {
      where += ' AND DATE(cs.date) <= ?';
      params.push(end_date);
    }

    const countSql = `SELECT COUNT(cs.id) as total FROM aura_con_sales cs ${where}`;
    const [totalRows] = await pool.query(countSql, params);
    const total = totalRows[0]?.total || 0;

    const dataSql = `
      SELECT 
        cs.id,
        cs.date,
        cs.reference_no,
        cs.customer_id,
        cs.customer,
        cs.biller_id,
        cs.biller,
        cs.warehouse_id,
        cs.location_name,
        cs.sale_status as status,
        cs.total_items as volume_m3,
        cs.grand_total,
        cs.truck_charge,
        cs.pump_charge,
        cs.note
      FROM aura_con_sales cs
      ${where}
      ORDER BY cs.id DESC
      LIMIT ? OFFSET ?
    `;
    const [records] = await pool.query(dataSql, [...params, parseInt(limit, 10), offset]);

    // Live Concrete KPIs
    const [metricsRows] = await pool.query(`
      SELECT 
        COUNT(id) as total_deliveries,
        COALESCE(SUM(total_items), 0) as total_volume_m3,
        COALESCE(SUM(grand_total), 0) as total_revenue,
        SUM(CASE WHEN sale_status = 'pending' THEN 1 ELSE 0 END) as pending_count,
        SUM(CASE WHEN sale_status = 'completed' THEN 1 ELSE 0 END) as completed_count
      FROM aura_con_sales
    `);

    return {
      records,
      pagination: {
        page: parseInt(page, 10),
        limit: parseInt(limit, 10),
        total,
        totalPages: Math.ceil(total / parseInt(limit, 10))
      },
      metrics: metricsRows[0] || {}
    };
  },

  /**
   * Get Delivery by ID with items
   */
  async getDeliveryById(id) {
    const [rows] = await pool.query(
      `SELECT * FROM aura_con_sales WHERE id = ? LIMIT 1`,
      [id]
    );
    if (!rows || rows.length === 0) return null;

    const delivery = rows[0];
    const [items] = await pool.query(
      `SELECT * FROM aura_con_sale_items WHERE con_sale_id = ?`,
      [id]
    );
    delivery.items = items || [];
    return delivery;
  },

  /**
   * Create Concrete Delivery
   */
  async createDelivery(data, items = []) {
    const refNo = data.reference_no || `CND-${Date.now().toString().slice(-6)}`;
    const [result] = await pool.query(
      `INSERT INTO aura_con_sales (
        date, reference_no, customer_id, customer, biller_id, biller,
        warehouse_id, location_name, note, grand_total, total, sale_status,
        truck_charge, pump_charge, total_items, created_by
      ) VALUES (NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        refNo,
        data.customer_id || 1,
        data.customer || 'Direct Customer',
        data.biller_id || 1,
        data.biller || 'Aura Ready-Mix Concrete',
        data.warehouse_id || 1,
        data.location_name || '',
        data.note || '',
        parseFloat(data.grand_total || 0),
        parseFloat(data.total || 0),
        data.status || 'pending',
        parseFloat(data.truck_charge || 0),
        parseFloat(data.pump_charge || 0),
        parseFloat(data.volume_m3 || data.total_items || 0),
        data.created_by || 1
      ]
    );

    const conSaleId = result.insertId;

    if (items && Array.isArray(items) && items.length > 0) {
      for (const it of items) {
        await pool.query(
          `INSERT INTO aura_con_sale_items (
            con_sale_id, product_id, product_code, product_name, quantity, unit_price, subtotal
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            conSaleId,
            it.product_id || 0,
            it.product_code || 'CONCRETE',
            it.product_name || 'Standard Concrete Mix',
            parseFloat(it.quantity || 1),
            parseFloat(it.unit_price || 0),
            parseFloat(it.subtotal || 0)
          ]
        );
      }
    }

    return { id: conSaleId, reference_no: refNo };
  },

  /**
   * Update Concrete Delivery Status
   */
  async updateDeliveryStatus(id, status) {
    const [res] = await pool.query(
      `UPDATE aura_con_sales SET sale_status = ?, updated_at = NOW() WHERE id = ?`,
      [status, id]
    );
    return res.affectedRows > 0;
  },

  /**
   * Delete Delivery
   */
  async deleteDelivery(id) {
    await pool.query(`DELETE FROM aura_con_sale_items WHERE con_sale_id = ?`, [id]);
    const [res] = await pool.query(`DELETE FROM aura_con_sales WHERE id = ?`, [id]);
    return res.affectedRows > 0;
  },

  /**
   * Get Concrete Fleet Trucks (Mixer & Pump Trucks)
   */
  async getTrucks({ search, type, page = 1, limit = 50 }) {
    const offset = (Math.max(1, parseInt(page, 10)) - 1) * parseInt(limit, 10);
    const params = [];
    let where = 'WHERE 1=1';

    if (search) {
      where += ' AND (code LIKE ? OR plate LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }
    if (type) {
      where += ' AND type = ?';
      params.push(type);
    }

    const [totalRows] = await pool.query(`SELECT COUNT(id) as total FROM aura_con_trucks ${where}`, params);
    const total = totalRows[0]?.total || 0;

    const [records] = await pool.query(
      `SELECT * FROM aura_con_trucks ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
      [...params, parseInt(limit, 10), offset]
    );

    return {
      records,
      pagination: {
        page: parseInt(page, 10),
        limit: parseInt(limit, 10),
        total,
        totalPages: Math.ceil(total / parseInt(limit, 10))
      }
    };
  },

  /**
   * Create Concrete Truck
   */
  async createTruck(data) {
    const [result] = await pool.query(
      `INSERT INTO aura_con_trucks (code, plate, type, m3, note, driver_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        data.code || `TRK-${Date.now().toString().slice(-4)}`,
        data.plate || '',
        data.type || 'mixer',
        parseFloat(data.m3 || 6.0),
        data.note || '',
        data.driver_id || null
      ]
    );
    return { id: result.insertId, ...data };
  },

  /**
   * Get Drivers from companies table
   */
  async getDrivers() {
    const [rows] = await pool.query(
      `SELECT id, name, company, phone, email FROM aura_companies WHERE group_name = 'driver' OR group_id = 6 ORDER BY name ASC`
    );
    return rows;
  },

  async getFuels({ page = 1, limit = 50 } = {}) {
    const offset = (Math.max(1, parseInt(page, 10)) - 1) * parseInt(limit, 10);
    const [rows] = await pool.query(
      `SELECT * FROM aura_con_fuels ORDER BY id DESC LIMIT ? OFFSET ?`,
      [parseInt(limit, 10), offset]
    );
    return rows;
  },

  async getMissions({ page = 1, limit = 50 } = {}) {
    const offset = (Math.max(1, parseInt(page, 10)) - 1) * parseInt(limit, 10);
    const [rows] = await pool.query(
      `SELECT * FROM aura_con_missions ORDER BY id DESC LIMIT ? OFFSET ?`,
      [parseInt(limit, 10), offset]
    );
    return rows;
  },

  /**
   * Standard Concrete Slumps & Casting Types
   */
  getSlumps() {
    return [
      { id: 1, name: '10 ± 2 cm (Pavement & Mass Concrete)', code: 'SL-10' },
      { id: 2, name: '12 ± 2 cm (Foundations & Beams)', code: 'SL-12' },
      { id: 3, name: '15 ± 2 cm (Standard Pumpable Slabs & Columns)', code: 'SL-15' },
      { id: 4, name: '18 ± 2 cm (High-Flow & Tremie Pipe Casting)', code: 'SL-18' }
    ];
  },

  getCastingTypes() {
    return [
      { id: 1, name: 'Footing & Foundation', code: 'CAST-FT' },
      { id: 2, name: 'Column & Shear Wall', code: 'CAST-COL' },
      { id: 3, name: 'Slab & Beam (Floor Deck)', code: 'CAST-SLB' },
      { id: 4, name: 'Bored Pile / Deep Foundation', code: 'CAST-BPL' },
      { id: 5, name: 'Road Pavement & Hardstand', code: 'CAST-RD' }
    ];
  }
};

module.exports = ConcretesModel;
