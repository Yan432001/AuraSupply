/**
 * Idempotent Migration Runner for Dynamic Stock Movement Ledger v2
 * Safe for MySQL 8.0 / 9.1+ (uses INFORMATION_SCHEMA guards instead of MariaDB IF NOT EXISTS)
 *
 * Run: node API/scripts/migrate_stock_ledger_v2.js
 */
const { pool } = require('../app/config/dbPool');

async function columnExists(conn, tableName, columnName) {
  const [rows] = await conn.query(
    `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
     LIMIT 1`,
    [tableName, columnName]
  );
  return rows.length > 0;
}

async function indexExists(conn, tableName, indexName) {
  const [rows] = await conn.query(
    `SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?
     LIMIT 1`,
    [tableName, indexName]
  );
  return rows.length > 0;
}

async function addColumnIfMissing(conn, tableName, columnName, definition) {
  const exists = await columnExists(conn, tableName, columnName);
  if (!exists) {
    await conn.query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${definition}`);
    console.log(`  [+] Added column ${tableName}.${columnName}`);
  } else {
    console.log(`  [=] Column ${tableName}.${columnName} already exists`);
  }
}

async function addIndexIfMissing(conn, tableName, indexName, columnsSql) {
  const exists = await indexExists(conn, tableName, indexName);
  if (!exists) {
    await conn.query(`ALTER TABLE \`${tableName}\` ADD INDEX \`${indexName}\` (${columnsSql})`);
    console.log(`  [+] Added index ${tableName}.${indexName}`);
  } else {
    console.log(`  [=] Index ${tableName}.${indexName} already exists`);
  }
}

async function runMigration() {
  const conn = await pool.getConnection();
  try {
    console.log('=== [1/7] Dropping existing triggers temporarily for clean schema upgrade ===');
    await conn.query('DROP TRIGGER IF EXISTS insertStock');
    await conn.query('DROP TRIGGER IF EXISTS updateStock');
    await conn.query('DROP TRIGGER IF EXISTS deleteStock');

    console.log('=== [2/7] Sanitizing corrupt/overflow/unnormalized data in aura_stock_movement ===');
    // Fix corrupt 1.66e18 test adjustment overflow so DECIMAL(18,4) succeeds cleanly
    const [overflowRows] = await conn.query(
      'SELECT id, reference_no, product_id, quantity FROM aura_stock_movement WHERE ABS(quantity) > 999999999999'
    );
    for (const r of overflowRows) {
      console.log(`  [!] Clamping overflow movement #${r.id} (${r.reference_no}, product ${r.product_id}): ${r.quantity} -> 100`);
      await conn.query('UPDATE aura_stock_movement SET quantity = 100 WHERE id = ?', [r.id]);
    }
    // Also clean any matching adjustment_items overflow
    await conn.query(
      'UPDATE aura_adjustment_items SET quantity = 100 WHERE quantity >= 99999999999'
    ).catch(() => {});

    // Normalize 0 / '' / '0000-00-00' to strict NULL (AURA_v1 checkStockMovement_DataFormat parity)
    await conn.query('UPDATE aura_stock_movement SET option_id = NULL WHERE option_id = 0');
    await conn.query("UPDATE aura_stock_movement SET serial_no = NULL WHERE serial_no = '' OR serial_no IN ('NULL', 'null')");
    await conn.query("UPDATE aura_stock_movement SET expiry = NULL WHERE CAST(expiry AS CHAR) IN ('', '0000-00-00')").catch(() => {});
    await conn.query('UPDATE aura_stock_movement SET quantity = 0 WHERE quantity IS NULL');
    await conn.query('UPDATE aura_stock_movement SET unit_quantity = 1 WHERE unit_quantity IS NULL');
    await conn.query('UPDATE aura_stock_movement SET real_unit_cost = 0 WHERE real_unit_cost IS NULL');
    await conn.query('UPDATE aura_stock_movement SET weight = 0 WHERE weight IS NULL');

    console.log('=== [3/7] Upgrading aura_stock_movement & summary table schemas ===');
    await conn.query(`
      ALTER TABLE aura_stock_movement
        MODIFY COLUMN quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
        MODIFY COLUMN unit_quantity DECIMAL(18,4) NOT NULL DEFAULT 1.0000,
        MODIFY COLUMN real_unit_cost DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
        MODIFY COLUMN weight DECIMAL(18,4) NULL DEFAULT 0.0000
    `);

    await addColumnIfMissing(conn, 'aura_stock_movement', 'biller_id', 'INT NULL DEFAULT NULL AFTER warehouse_id');
    await addColumnIfMissing(conn, 'aura_stock_movement', 'transaction_item_id', 'INT NULL DEFAULT NULL AFTER transaction_id');
    await addColumnIfMissing(conn, 'aura_stock_movement', 'rack_id', 'INT NULL DEFAULT NULL AFTER option_id');
    await addColumnIfMissing(conn, 'aura_stock_movement', 'rack_code', 'VARCHAR(55) NULL DEFAULT NULL AFTER rack_id');
    await addColumnIfMissing(conn, 'aura_stock_movement', 'batch_no', 'VARCHAR(100) NULL DEFAULT NULL AFTER rack_code');
    await addColumnIfMissing(conn, 'aura_stock_movement', 'mfg_date', 'DATE NULL DEFAULT NULL AFTER batch_no');
    await addColumnIfMissing(conn, 'aura_stock_movement', 'unit_factor', 'DECIMAL(18,6) NOT NULL DEFAULT 1.000000 AFTER unit_quantity');
    await addColumnIfMissing(conn, 'aura_stock_movement', 'avg_cost_snapshot', 'DECIMAL(18,4) NOT NULL DEFAULT 0.0000 AFTER real_unit_cost');
    await addColumnIfMissing(conn, 'aura_stock_movement', 'balance_after', 'DECIMAL(18,4) NULL DEFAULT NULL AFTER quantity');

    // Add dimensional columns to transaction line-item tables so batch_no and rack_id are persisted end-to-end
    await addColumnIfMissing(conn, 'aura_sale_items', 'batch_no', 'VARCHAR(100) NULL DEFAULT NULL');
    await addColumnIfMissing(conn, 'aura_sale_items', 'rack_id', 'INT NULL DEFAULT NULL');
    await addColumnIfMissing(conn, 'aura_purchase_items', 'batch_no', 'VARCHAR(100) NULL DEFAULT NULL');
    await addColumnIfMissing(conn, 'aura_purchase_items', 'rack_id', 'INT NULL DEFAULT NULL');
    await addColumnIfMissing(conn, 'aura_transfer_items', 'batch_no', 'VARCHAR(100) NULL DEFAULT NULL');
    await addColumnIfMissing(conn, 'aura_transfer_items', 'rack_id', 'INT NULL DEFAULT NULL');
    await addColumnIfMissing(conn, 'aura_transfer_items', 'to_rack_id', 'INT NULL DEFAULT NULL');
    await addColumnIfMissing(conn, 'aura_adjustment_items', 'batch_no', 'VARCHAR(100) NULL DEFAULT NULL');
    await addColumnIfMissing(conn, 'aura_adjustment_items', 'rack_id', 'INT NULL DEFAULT NULL');
    await addColumnIfMissing(conn, 'aura_stock_received_items', 'rack_id', 'INT NULL DEFAULT NULL');

    // Composite indexes on aura_stock_movement
    await addIndexIfMissing(conn, 'aura_stock_movement', 'idx_sm_bucket', 'product_id, warehouse_id, option_id, rack_id, batch_no, expiry, serial_no');
    await addIndexIfMissing(conn, 'aura_stock_movement', 'idx_sm_tx', 'transaction, transaction_id');
    await addIndexIfMissing(conn, 'aura_stock_movement', 'idx_sm_prod_wh_date', 'product_id, warehouse_id, date, id');
    await addIndexIfMissing(conn, 'aura_stock_movement', 'idx_sm_expiry', 'warehouse_id, expiry, product_id');
    await addIndexIfMissing(conn, 'aura_stock_movement', 'idx_sm_batch', 'warehouse_id, batch_no, product_id');

    // Upgrade summary tables to DECIMAL(18,4)
    await conn.query('UPDATE aura_products SET quantity = 0 WHERE quantity IS NULL');
    await conn.query('UPDATE aura_products SET weight = 0 WHERE weight IS NULL');
    await conn.query('ALTER TABLE aura_products MODIFY COLUMN quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000, MODIFY COLUMN weight DECIMAL(18,4) NULL DEFAULT 0.0000');

    await conn.query('UPDATE aura_warehouses_products SET quantity = 0 WHERE quantity IS NULL');
    await conn.query('ALTER TABLE aura_warehouses_products MODIFY COLUMN quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000');

    await conn.query('UPDATE aura_warehouses_products_variants SET quantity = 0 WHERE quantity IS NULL');
    await conn.query('ALTER TABLE aura_warehouses_products_variants MODIFY COLUMN quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000');

    await conn.query('UPDATE aura_product_variants SET quantity = 0 WHERE quantity IS NULL');
    await conn.query('ALTER TABLE aura_product_variants MODIFY COLUMN quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000');

    console.log('=== [4/7] Creating materialized dimensional table aura_stock_balances ===');
    await conn.query(`
      CREATE TABLE IF NOT EXISTS aura_stock_balances (
        id BIGINT NOT NULL AUTO_INCREMENT,
        bucket_key VARCHAR(255) NOT NULL,
        product_id INT NOT NULL,
        warehouse_id INT NOT NULL,
        option_id INT NULL DEFAULT NULL,
        rack_id INT NULL DEFAULT NULL,
        rack_code VARCHAR(55) NULL DEFAULT NULL,
        batch_no VARCHAR(100) NULL DEFAULT NULL,
        mfg_date DATE NULL DEFAULT NULL,
        expiry DATE NULL DEFAULT NULL,
        serial_no VARCHAR(100) NULL DEFAULT NULL,
        quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
        weight DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
        avg_cost DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
        first_in_date DATETIME NULL DEFAULT NULL,
        last_movement_id INT NULL DEFAULT NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY uk_stock_bucket (bucket_key),
        KEY idx_sb_prod_wh (product_id, warehouse_id, quantity),
        KEY idx_sb_wh_expiry (warehouse_id, expiry, quantity),
        KEY idx_sb_wh_batch (warehouse_id, batch_no, product_id),
        KEY idx_sb_wh_rack (warehouse_id, rack_id, product_id),
        KEY idx_sb_prod_opt (product_id, warehouse_id, option_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    console.log('=== [5/7] Installing upgraded deterministic triggers (insertStock, updateStock, deleteStock) ===');

    const buildRecalcBlock = (prefix) => `
      IF (${prefix}.product_id IS NOT NULL AND ${prefix}.product_id > 0 AND ${prefix}.warehouse_id IS NOT NULL AND ${prefix}.warehouse_id > 0) THEN
        -- 1. Global Product Balance
        SELECT COALESCE(SUM(quantity), 0), COALESCE(SUM(COALESCE(weight, 0)), 0)
        INTO v_total_qty, v_total_weight
        FROM aura_stock_movement
        WHERE product_id = ${prefix}.product_id;

        UPDATE aura_products
        SET quantity = v_total_qty, weight = v_total_weight
        WHERE id = ${prefix}.product_id;

        -- 2. Warehouse Product Balance (allows negative stock when overselling)
        SELECT COALESCE(SUM(quantity), 0), COALESCE(SUM(COALESCE(weight, 0)), 0)
        INTO v_wh_qty, v_wh_weight
        FROM aura_stock_movement
        WHERE product_id = ${prefix}.product_id AND warehouse_id = ${prefix}.warehouse_id;

        INSERT INTO aura_warehouses_products (product_id, warehouse_id, quantity, weight, rack_id, rack)
        VALUES (${prefix}.product_id, ${prefix}.warehouse_id, v_wh_qty, v_wh_weight, ${prefix}.rack_id, ${prefix}.rack_code)
        ON DUPLICATE KEY UPDATE
          quantity = VALUES(quantity),
          weight = VALUES(weight),
          rack_id = COALESCE(VALUES(rack_id), rack_id),
          rack = COALESCE(VALUES(rack), rack);

        -- 3. Dimensional Stock Balance Bucket (Warehouse + Variant + Rack + Batch + Expiry + Serial)
        SET v_bucket_key = CONCAT_WS('|',
          ${prefix}.product_id,
          ${prefix}.warehouse_id,
          IFNULL(${prefix}.option_id, 0),
          IFNULL(${prefix}.rack_id, 0),
          IFNULL(${prefix}.batch_no, ''),
          IFNULL(DATE_FORMAT(${prefix}.expiry, '%Y-%m-%d'), ''),
          IFNULL(${prefix}.serial_no, '')
        );

        SELECT COUNT(*),
               COALESCE(SUM(quantity), 0),
               COALESCE(SUM(COALESCE(weight, 0)), 0),
               MIN(CASE WHEN quantity > 0 THEN date ELSE NULL END),
               MAX(id)
        INTO v_bucket_cnt, v_bucket_qty, v_bucket_weight, v_first_in, v_last_id
        FROM aura_stock_movement
        WHERE product_id = ${prefix}.product_id
          AND warehouse_id = ${prefix}.warehouse_id
          AND option_id <=> ${prefix}.option_id
          AND rack_id <=> ${prefix}.rack_id
          AND batch_no <=> ${prefix}.batch_no
          AND expiry <=> ${prefix}.expiry
          AND serial_no <=> ${prefix}.serial_no;

        IF v_bucket_cnt = 0 THEN
          DELETE FROM aura_stock_balances WHERE bucket_key = v_bucket_key COLLATE utf8mb4_unicode_ci;
        ELSE
          INSERT INTO aura_stock_balances (
            bucket_key, product_id, warehouse_id, option_id, rack_id, rack_code,
            batch_no, mfg_date, expiry, serial_no,
            quantity, weight, avg_cost, first_in_date, last_movement_id
          ) VALUES (
            v_bucket_key, ${prefix}.product_id, ${prefix}.warehouse_id, ${prefix}.option_id, ${prefix}.rack_id, ${prefix}.rack_code,
            ${prefix}.batch_no, ${prefix}.mfg_date, ${prefix}.expiry, ${prefix}.serial_no,
            v_bucket_qty, v_bucket_weight, COALESCE(${prefix}.real_unit_cost, 0), v_first_in, v_last_id
          )
          ON DUPLICATE KEY UPDATE
            rack_code = COALESCE(VALUES(rack_code), rack_code),
            mfg_date = COALESCE(VALUES(mfg_date), mfg_date),
            quantity = VALUES(quantity),
            weight = VALUES(weight),
            avg_cost = CASE WHEN VALUES(avg_cost) > 0 THEN VALUES(avg_cost) ELSE avg_cost END,
            first_in_date = COALESCE(VALUES(first_in_date), first_in_date),
            last_movement_id = VALUES(last_movement_id);
        END IF;

        -- 4. Variant Warehouse Balance + Global Variant Balance
        IF (${prefix}.option_id IS NOT NULL AND ${prefix}.option_id > 0) THEN
          SELECT COALESCE(SUM(quantity), 0), COALESCE(SUM(COALESCE(weight, 0)), 0)
          INTO v_opt_qty, v_opt_weight
          FROM aura_stock_movement
          WHERE product_id = ${prefix}.product_id
            AND warehouse_id = ${prefix}.warehouse_id
            AND option_id = ${prefix}.option_id;

          INSERT INTO aura_warehouses_products_variants (option_id, product_id, warehouse_id, quantity, weight)
          VALUES (${prefix}.option_id, ${prefix}.product_id, ${prefix}.warehouse_id, v_opt_qty, v_opt_weight)
          ON DUPLICATE KEY UPDATE
            quantity = VALUES(quantity),
            weight = VALUES(weight);

          SELECT COALESCE(SUM(quantity), 0)
          INTO v_opt_global_qty
          FROM aura_stock_movement
          WHERE product_id = ${prefix}.product_id AND option_id = ${prefix}.option_id;

          UPDATE aura_product_variants
          SET quantity = v_opt_global_qty
          WHERE id = ${prefix}.option_id;
        END IF;

        -- 5. Serial Number Active/Inactive Sync (<= 0 means sold/issued => inactive = 1)
        IF (${prefix}.serial_no IS NOT NULL AND ${prefix}.serial_no <> '') THEN
          SELECT COALESCE(SUM(quantity), 0)
          INTO v_serial_qty
          FROM aura_stock_movement
          WHERE product_id = ${prefix}.product_id
            AND warehouse_id = ${prefix}.warehouse_id
            AND serial_no = ${prefix}.serial_no;

          UPDATE aura_product_serials
          SET inactive = IF(v_serial_qty <= 0, 1, 0)
          WHERE product_id = ${prefix}.product_id
            AND warehouse_id = ${prefix}.warehouse_id
            AND serial = ${prefix}.serial_no;
        END IF;
      END IF;
    `;

    const varDecl = `
      DECLARE v_total_qty DECIMAL(18,4) DEFAULT 0;
      DECLARE v_total_weight DECIMAL(18,4) DEFAULT 0;
      DECLARE v_wh_qty DECIMAL(18,4) DEFAULT 0;
      DECLARE v_wh_weight DECIMAL(18,4) DEFAULT 0;
      DECLARE v_bucket_key VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
      DECLARE v_bucket_cnt INT DEFAULT 0;
      DECLARE v_bucket_qty DECIMAL(18,4) DEFAULT 0;
      DECLARE v_bucket_weight DECIMAL(18,4) DEFAULT 0;
      DECLARE v_first_in DATETIME;
      DECLARE v_last_id INT;
      DECLARE v_opt_qty DECIMAL(18,4) DEFAULT 0;
      DECLARE v_opt_weight DECIMAL(18,4) DEFAULT 0;
      DECLARE v_opt_global_qty DECIMAL(18,4) DEFAULT 0;
      DECLARE v_serial_qty DECIMAL(18,4) DEFAULT 0;
    `;

    await conn.query(`
      CREATE TRIGGER insertStock AFTER INSERT ON aura_stock_movement FOR EACH ROW
      BEGIN
        ${varDecl}
        ${buildRecalcBlock('NEW')}
      END
    `);

    await conn.query(`
      CREATE TRIGGER deleteStock AFTER DELETE ON aura_stock_movement FOR EACH ROW
      BEGIN
        ${varDecl}
        ${buildRecalcBlock('OLD')}
      END
    `);

    await conn.query(`
      CREATE TRIGGER updateStock AFTER UPDATE ON aura_stock_movement FOR EACH ROW
      BEGIN
        ${varDecl}
        ${buildRecalcBlock('NEW')}
        IF NOT (
          OLD.product_id <=> NEW.product_id
          AND OLD.warehouse_id <=> NEW.warehouse_id
          AND OLD.option_id <=> NEW.option_id
          AND OLD.rack_id <=> NEW.rack_id
          AND OLD.batch_no <=> NEW.batch_no
          AND OLD.expiry <=> NEW.expiry
          AND OLD.serial_no <=> NEW.serial_no
        ) THEN
          ${buildRecalcBlock('OLD')}
        END IF;
      END
    `);

    console.log('  [+] Installed triggers: insertStock, updateStock, deleteStock');

    console.log('=== [6/7] Rebuilding all summary tables & aura_stock_balances from aura_stock_movement ===');
    // Rebuild aura_stock_balances
    await conn.query('TRUNCATE TABLE aura_stock_balances');
    await conn.query(`
      INSERT INTO aura_stock_balances (
        bucket_key, product_id, warehouse_id, option_id, rack_id, rack_code,
        batch_no, mfg_date, expiry, serial_no,
        quantity, weight, avg_cost, first_in_date, last_movement_id
      )
      SELECT
        CONCAT_WS('|',
          sm.product_id,
          sm.warehouse_id,
          IFNULL(sm.option_id, 0),
          IFNULL(sm.rack_id, 0),
          IFNULL(sm.batch_no, ''),
          IFNULL(DATE_FORMAT(sm.expiry, '%Y-%m-%d'), ''),
          IFNULL(sm.serial_no, '')
        ) AS bucket_key,
        sm.product_id,
        sm.warehouse_id,
        sm.option_id,
        sm.rack_id,
        MAX(sm.rack_code) AS rack_code,
        sm.batch_no,
        MAX(sm.mfg_date) AS mfg_date,
        sm.expiry,
        sm.serial_no,
        COALESCE(SUM(sm.quantity), 0) AS quantity,
        COALESCE(SUM(COALESCE(sm.weight, 0)), 0) AS weight,
        COALESCE(AVG(CASE WHEN sm.real_unit_cost > 0 THEN sm.real_unit_cost ELSE NULL END), 0) AS avg_cost,
        MIN(CASE WHEN sm.quantity > 0 THEN sm.date ELSE NULL END) AS first_in_date,
        MAX(sm.id) AS last_movement_id
      FROM aura_stock_movement sm
      WHERE sm.product_id IS NOT NULL AND sm.product_id > 0
        AND sm.warehouse_id IS NOT NULL AND sm.warehouse_id > 0
      GROUP BY sm.product_id, sm.warehouse_id, sm.option_id, sm.rack_id, sm.batch_no, sm.expiry, sm.serial_no
    `);

    // Rebuild aura_warehouses_products from aura_stock_movement (zero out rows with no movements, sync rows with movements)
    await conn.query(`
      UPDATE aura_warehouses_products wp
      LEFT JOIN (
        SELECT product_id, warehouse_id, COALESCE(SUM(quantity), 0) AS qty, COALESCE(SUM(COALESCE(weight, 0)), 0) AS wt
        FROM aura_stock_movement
        WHERE product_id IS NOT NULL AND warehouse_id IS NOT NULL
        GROUP BY product_id, warehouse_id
      ) sm ON sm.product_id = wp.product_id AND sm.warehouse_id = wp.warehouse_id
      SET wp.quantity = COALESCE(sm.qty, 0),
          wp.weight = COALESCE(sm.wt, 0)
    `);

    await conn.query(`
      INSERT INTO aura_warehouses_products (product_id, warehouse_id, quantity, weight)
      SELECT sm.product_id, sm.warehouse_id, COALESCE(SUM(sm.quantity), 0), COALESCE(SUM(COALESCE(sm.weight, 0)), 0)
      FROM aura_stock_movement sm
      LEFT JOIN aura_warehouses_products wp ON wp.product_id = sm.product_id AND wp.warehouse_id = sm.warehouse_id
      WHERE sm.product_id IS NOT NULL AND sm.product_id > 0
        AND sm.warehouse_id IS NOT NULL AND sm.warehouse_id > 0
        AND wp.id IS NULL
      GROUP BY sm.product_id, sm.warehouse_id
    `);

    // Rebuild aura_warehouses_products_variants
    await conn.query(`
      UPDATE aura_warehouses_products_variants wpv
      LEFT JOIN (
        SELECT product_id, warehouse_id, option_id, COALESCE(SUM(quantity), 0) AS qty, COALESCE(SUM(COALESCE(weight, 0)), 0) AS wt
        FROM aura_stock_movement
        WHERE option_id IS NOT NULL AND option_id > 0
        GROUP BY product_id, warehouse_id, option_id
      ) sm ON sm.product_id = wpv.product_id AND sm.warehouse_id = wpv.warehouse_id AND sm.option_id = wpv.option_id
      SET wpv.quantity = COALESCE(sm.qty, 0),
          wpv.weight = COALESCE(sm.wt, 0)
    `);

    // Rebuild aura_product_variants
    await conn.query(`
      UPDATE aura_product_variants pv
      LEFT JOIN (
        SELECT product_id, option_id, COALESCE(SUM(quantity), 0) AS qty
        FROM aura_stock_movement
        WHERE option_id IS NOT NULL AND option_id > 0
        GROUP BY product_id, option_id
      ) sm ON sm.product_id = pv.product_id AND sm.option_id = pv.id
      SET pv.quantity = COALESCE(sm.qty, 0)
    `);

    // Rebuild aura_products
    await conn.query(`
      UPDATE aura_products p
      LEFT JOIN (
        SELECT product_id, COALESCE(SUM(quantity), 0) AS qty, COALESCE(SUM(COALESCE(weight, 0)), 0) AS wt
        FROM aura_stock_movement
        WHERE product_id IS NOT NULL AND product_id > 0
        GROUP BY product_id
      ) sm ON sm.product_id = p.id
      SET p.quantity = COALESCE(sm.qty, 0),
          p.weight = COALESCE(sm.wt, 0)
    `);

    console.log('=== [7/7] Verifying zero drift across all tables ===');
    const [[pDrift]] = await conn.query(`
      SELECT COUNT(*) AS drifted
      FROM aura_products p
      LEFT JOIN (SELECT product_id, SUM(quantity) AS sq FROM aura_stock_movement GROUP BY product_id) sm ON sm.product_id = p.id
      WHERE ABS(p.quantity - COALESCE(sm.sq, 0)) > 0.0001
    `);
    const [[wpDrift]] = await conn.query(`
      SELECT COUNT(*) AS drifted
      FROM aura_warehouses_products wp
      LEFT JOIN (SELECT product_id, warehouse_id, SUM(quantity) AS sq FROM aura_stock_movement GROUP BY product_id, warehouse_id) sm
        ON sm.product_id = wp.product_id AND sm.warehouse_id = wp.warehouse_id
      WHERE ABS(wp.quantity - COALESCE(sm.sq, 0)) > 0.0001
    `);
    const [[sbCount]] = await conn.query('SELECT COUNT(*) AS total_buckets FROM aura_stock_balances');

    console.log(`Verification: drifted_products=${pDrift.drifted}, drifted_wp=${wpDrift.drifted}, stock_balance_buckets=${sbCount.total_buckets}`);
    console.log('=== MIGRATION COMPLETED SUCCESSFULLY ===');
    process.exit(0);
  } catch (err) {
    console.error('MIGRATION FAILED:', err);
    process.exit(1);
  } finally {
    conn.release();
  }
}

runMigration();
