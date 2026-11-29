const fs = require('fs');
const path = require('path');

const SCHEMA_FILE = path.resolve(__dirname, '../../../../database_schema_cms.sql');
const MIGRATION_FILE = path.resolve(__dirname, '../../../../migrations/001_telegram_store_dedicated_bots.sql');

async function runSqlFile(pool, filePath) {
  if (!fs.existsSync(filePath)) return;
  const sqlContent = fs.readFileSync(filePath, 'utf-8');
  const statements = sqlContent
    .split(/;\s*[\r\n]+/)
    .map(s => s.trim())
    .filter(s => s.length > 5 && !s.startsWith('--') && !s.startsWith('SET ') && !s.startsWith('START ') && !s.startsWith('COMMIT'));

  for (const statement of statements) {
    try {
      await pool.query(statement);
    } catch (err) {
      if (!err.message.includes('already exists') && !err.message.includes('Duplicate entry') && !err.message.includes('Duplicate column')) {
        console.warn('[CMS Bootstrap] Notice on statement:', err.message);
      }
    }
  }
}

async function ensureEmenuSchemaAndDefaults(pool) {
  // 1. Add aura_settings.module_emenu column if missing (default OFF = 0)
  try {
    const [cols] = await pool.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'aura_settings' AND COLUMN_NAME = 'module_emenu'`
    );
    if (!cols || cols.length === 0) {
      await pool.query('ALTER TABLE aura_settings ADD COLUMN module_emenu TINYINT(1) NOT NULL DEFAULT 0');
    }
  } catch (err) {
    console.warn('[CMS Bootstrap] Notice ensuring aura_settings.module_emenu:', err.message);
  }

  // 2. Ensure 'emenu' exists in aura_modules (independent from 'ecommerce'/'shop', default OFF = 0)
  try {
    const [existingMod] = await pool.query(
      "SELECT id FROM aura_modules WHERE name = 'emenu' OR module = 'module_emenu' LIMIT 1"
    );
    if (!existingMod || existingMod.length === 0) {
      await pool.query(
        `INSERT INTO aura_modules (name, status, module, active, image, favicon, style, controller, description)
         VALUES ('emenu', 1, 'module_emenu', 0, 'emenu.png', 'fa-regular fa-utensils', 'borange', 'emenu', 'Contactless restaurant & cafe digital eMenu module')`
      );
    }
  } catch (err) {
    console.warn('[CMS Bootstrap] Notice ensuring aura_modules emenu row:', err.message);
  }

  // 3. Ensure 'emenu' exists in aura_module_settings (default OFF = 0)
  try {
    const [existingMs] = await pool.query(
      "SELECT id FROM aura_module_settings WHERE module_key = 'emenu' LIMIT 1"
    );
    if (!existingMs || existingMs.length === 0) {
      await pool.query(
        `INSERT INTO aura_module_settings (module_key, title, is_enabled, sort_order, config)
         VALUES ('emenu', 'eMenu', 0, 17, ?)`,
        [JSON.stringify({ category: 'Commerce & Orders', description: 'Contactless restaurant & cafe digital eMenu module' })]
      );
    }
  } catch (err) {
    console.warn('[CMS Bootstrap] Notice ensuring aura_module_settings emenu row:', err.message);
  }

  // 4. Add aura_companies.emenu_enabled column if missing (default OFF = 0; enable F&B stores initially)
  try {
    const [cCols] = await pool.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'aura_companies' AND COLUMN_NAME = 'emenu_enabled'`
    );
    if (!cCols || cCols.length === 0) {
      await pool.query('ALTER TABLE aura_companies ADD COLUMN emenu_enabled TINYINT(1) NOT NULL DEFAULT 0');
      await pool.query(
        `UPDATE aura_companies
         SET emenu_enabled = 1
         WHERE group_name = 'biller'
           AND (slug IN ('sbc-store', 'aura-bakery', 'aura-lounge', 'aura-bistro', 'solstice-cafe')
             OR store_slug IN ('sbc-store', 'aura-bakery', 'aura-lounge', 'aura-bistro', 'solstice-cafe'))`
      );
    }
  } catch (err) {
    console.warn('[CMS Bootstrap] Notice ensuring aura_companies.emenu_enabled:', err.message);
  }
}

async function ensureTelegramSchemaAndDefaults(pool) {
  // 1. Add aura_settings.enable_telegram column if missing (default ON = 1)
  try {
    const [cols] = await pool.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'aura_settings' AND COLUMN_NAME = 'enable_telegram'`
    );
    if (!cols || cols.length === 0) {
      await pool.query('ALTER TABLE aura_settings ADD COLUMN enable_telegram TINYINT(1) NOT NULL DEFAULT 1');
    }
  } catch (err) {
    console.warn('[CMS Bootstrap] Notice ensuring aura_settings.enable_telegram:', err.message);
  }

  // 2. Ensure 'telegram' exists in aura_modules (independent from 'emenu' and 'ecommerce')
  try {
    const [existingMod] = await pool.query(
      "SELECT id FROM aura_modules WHERE name = 'telegram' OR module = 'enable_telegram' LIMIT 1"
    );
    if (!existingMod || existingMod.length === 0) {
      await pool.query(
        `INSERT INTO aura_modules (name, status, module, active, image, favicon, style, controller, description)
         VALUES ('telegram', 1, 'enable_telegram', 1, 'telegram.png', 'fa-brands fa-telegram', 'blightBlue', 'telegram', 'Telegram Mini App (TMA), store bots and group order dispatch module')`
      );
      await pool.query('UPDATE aura_settings SET enable_telegram = 1 LIMIT 1').catch(() => {});
    }
  } catch (err) {
    console.warn('[CMS Bootstrap] Notice ensuring aura_modules telegram row:', err.message);
  }

  // 3. Ensure 'telegram' exists in aura_module_settings
  try {
    const [existingMs] = await pool.query(
      "SELECT id FROM aura_module_settings WHERE module_key = 'telegram' LIMIT 1"
    );
    if (!existingMs || existingMs.length === 0) {
      await pool.query(
        `INSERT INTO aura_module_settings (module_key, title, is_enabled, sort_order, config)
         VALUES ('telegram', 'Telegram Mini App', 1, 18, ?)`,
        [JSON.stringify({ category: 'Commerce & Orders', description: 'Telegram Mini App (/tg, /tma, /shop), bots & group order routing' })]
      );
    }
  } catch (err) {
    console.warn('[CMS Bootstrap] Notice ensuring aura_module_settings telegram row:', err.message);
  }

  // 4. Add aura_companies.telegram_enabled column if missing (default ON = 1, independent per store)
  try {
    const [cCols] = await pool.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'aura_companies' AND COLUMN_NAME = 'telegram_enabled'`
    );
    if (!cCols || cCols.length === 0) {
      await pool.query('ALTER TABLE aura_companies ADD COLUMN telegram_enabled TINYINT(1) NOT NULL DEFAULT 1');
    }
  } catch (err) {
    console.warn('[CMS Bootstrap] Notice ensuring aura_companies.telegram_enabled:', err.message);
  }
}

async function ensureColumnIfMissing(pool, tableName, columnName, columnDef) {
  const [cols] = await pool.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [tableName, columnName]
  );
  if (!cols || cols.length === 0) {
    await pool.query(`ALTER TABLE \`${tableName}\` ADD COLUMN ${columnDef}`);
    return true;
  }
  return false;
}

async function ensurePosAndSubmodulesSchemaAndDefaults(pool) {
  // 1. Ensure aura_sub_module_settings exists (stores sub-module toggles for POS, eCommerce, etc.)
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS aura_sub_module_settings (
        id INT AUTO_INCREMENT PRIMARY KEY,
        module_key VARCHAR(80) NOT NULL,
        sub_module_key VARCHAR(100) NOT NULL,
        label VARCHAR(150) NOT NULL DEFAULT '',
        description VARCHAR(500) DEFAULT '',
        is_enabled TINYINT(1) NOT NULL DEFAULT 1,
        sort_order INT NOT NULL DEFAULT 0,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uniq_sub_module_key (sub_module_key),
        KEY idx_module_key (module_key)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  } catch (err) {
    console.warn('[CMS Bootstrap] Notice ensuring aura_sub_module_settings:', err.message);
  }

  // 2. Ensure modular POS columns on aura_pos_settings
  let posRow = null;
  try {
    const [pRows] = await pool.query('SELECT * FROM aura_pos_settings LIMIT 1');
    posRow = pRows[0] || null;
  } catch (_) {}

  const posType = String(posRow?.pos_type || 'table').toLowerCase();
  const isHospitality = posType !== 'pos';

  try {
    await ensureColumnIfMissing(pool, 'aura_pos_settings', 'pos_has_table', `pos_has_table TINYINT(1) NOT NULL DEFAULT ${isHospitality ? 1 : 0}`);
    await ensureColumnIfMissing(pool, 'aura_pos_settings', 'pos_has_room', `pos_has_room TINYINT(1) NOT NULL DEFAULT ${isHospitality ? 1 : 0}`);
    await ensureColumnIfMissing(pool, 'aura_pos_settings', 'pos_has_emenu', 'pos_has_emenu TINYINT(1) NOT NULL DEFAULT 1');
    await ensureColumnIfMissing(pool, 'aura_pos_settings', 'pos_has_kitchen', `pos_has_kitchen TINYINT(1) NOT NULL DEFAULT ${isHospitality ? 1 : 0}`);
    await ensureColumnIfMissing(pool, 'aura_pos_settings', 'pos_has_split_bill', `pos_has_split_bill TINYINT(1) NOT NULL DEFAULT ${isHospitality ? 1 : 0}`);
    await ensureColumnIfMissing(pool, 'aura_pos_settings', 'pos_has_customer_stock', 'pos_has_customer_stock TINYINT(1) NOT NULL DEFAULT 0');
  } catch (err) {
    console.warn('[CMS Bootstrap] Notice ensuring aura_pos_settings modular columns:', err.message);
  }

  // 3. Seed POS & core eCommerce sub-modules (INSERT IGNORE preserves user preferences)
  const posSubmodules = [
    { key: 'pos-table-toggle', label: 'POS Tables & Floor Plan', desc: 'Enable restaurant dining tables, floor zones, shared bills and chair tracking.', enabled: isHospitality ? 1 : 0, sort: 10 },
    { key: 'pos-room-toggle', label: 'POS Rooms & VIP / KTV', desc: 'Enable private rooms or bungalows, reservations, guest capacity and hourly billing.', enabled: isHospitality ? 1 : 0, sort: 20 },
    { key: 'pos-emenu-toggle', label: 'POS QR e-Menu Integration', desc: 'Allow generating QR codes and opening contactless table/room e-Menu links from POS.', enabled: 1, sort: 30 },
    { key: 'pos-kitchen-toggle', label: 'Kitchen Display & Order Tickets', desc: 'Enable Kitchen Display System (KDS) and pre-payment kitchen order tickets.', enabled: isHospitality ? 1 : 0, sort: 40 },
    { key: 'pos-split-bill-toggle', label: 'Split Bill & Pre-Check Bill', desc: 'Allow splitting open table or room bills across guests and printing F6 pre-check bills.', enabled: isHospitality ? 1 : 0, sort: 50 },
    { key: 'member-card-toggle', label: 'Member Cards', desc: 'Enable customer loyalty member card verification and point tracking in POS.', enabled: Number(posRow?.member_card ?? 1) ? 1 : 0, sort: 60 },
    { key: 'coupon-toggle', label: 'Coupons', desc: 'Support promotional coupon campaigns and discount vouchers in POS.', enabled: Number(posRow?.coupon_card ?? 1) ? 1 : 0, sort: 70 },
    { key: 'customer-stock-toggle', label: 'Customer Stock / Bottle Keep', desc: 'Track held customer goods or VIP bottle keep across restaurant and room visits.', enabled: 0, sort: 80 },
  ];

  const ecommerceSubmodules = [
    { key: 'ecommerce-default', label: 'Default E-commerce', desc: 'Base retail store with product catalog, cart, and checkout.', enabled: 1, sort: 10 },
    { key: 'ecommerce-education', label: 'Education Website', desc: 'Interactive courses, academy LMS portal, and admissions.', enabled: 0, sort: 20 },
    { key: 'ecommerce-company', label: 'Company Profile', desc: 'Corporate showcase, enterprise solutions, and portfolio.', enabled: 0, sort: 30 },
    { key: 'ecommerce-booking', label: 'Service / Booking Website', desc: 'Service consultation menu, appointments, and booking engine.', enabled: 0, sort: 40 },
    { key: 'frontend-stores-toggle', label: 'Stores Directory', desc: 'Segment public stores by biller ID.', enabled: 1, sort: 50 },
    { key: 'frontend-slider-toggle', label: 'Hero Banners & Sliders', desc: 'Promotional marketing banner carousel.', enabled: 1, sort: 60 },
  ];

  try {
    for (const s of posSubmodules) {
      await pool.query(
        `INSERT IGNORE INTO aura_sub_module_settings
         (module_key, sub_module_key, label, description, is_enabled, sort_order)
         VALUES ('pos', ?, ?, ?, ?, ?)`,
        [s.key, s.label, s.desc, s.enabled, s.sort]
      );
    }
    for (const s of ecommerceSubmodules) {
      await pool.query(
        `INSERT IGNORE INTO aura_sub_module_settings
         (module_key, sub_module_key, label, description, is_enabled, sort_order)
         VALUES ('ecommerce', ?, ?, ?, ?, ?)`,
        [s.key, s.label, s.desc, s.enabled, s.sort]
      );
    }
  } catch (err) {
    console.warn('[CMS Bootstrap] Notice seeding aura_sub_module_settings:', err.message);
  }

  // 4. Add per-branch POS profile columns to aura_companies
  try {
    const addedMode = await ensureColumnIfMissing(pool, 'aura_companies', 'pos_mode', "pos_mode VARCHAR(30) DEFAULT 'inherit'");
    await ensureColumnIfMissing(pool, 'aura_companies', 'pos_has_table', 'pos_has_table TINYINT(1) DEFAULT NULL');
    await ensureColumnIfMissing(pool, 'aura_companies', 'pos_has_room', 'pos_has_room TINYINT(1) DEFAULT NULL');
    await ensureColumnIfMissing(pool, 'aura_companies', 'pos_has_emenu', 'pos_has_emenu TINYINT(1) DEFAULT NULL');
    await ensureColumnIfMissing(pool, 'aura_companies', 'pos_has_kitchen', 'pos_has_kitchen TINYINT(1) DEFAULT NULL');

    if (addedMode) {
      // Pure retail/mart biller defaults to fast Mart mode without tables/rooms/eMenu
      await pool.query(
        `UPDATE aura_companies
         SET pos_mode = 'pos', pos_has_table = 0, pos_has_room = 0, pos_has_emenu = 0, pos_has_kitchen = 0
         WHERE group_name = 'biller'
           AND (LOWER(name) LIKE '%mart%' OR slug IN ('seller-247'))`
      );
      // Flagship hospitality/lounge stores default to hybrid (supports counter + tables/rooms + eMenu)
      await pool.query(
        `UPDATE aura_companies
         SET pos_mode = 'hybrid', pos_has_table = 1, pos_has_room = 1, pos_has_emenu = 1, pos_has_kitchen = 1
         WHERE group_name = 'biller'
           AND (slug IN ('aura-lounge', 'aura-bistro') OR store_slug IN ('aura-lounge', 'aura-bistro'))`
      );
    }
  } catch (err) {
    console.warn('[CMS Bootstrap] Notice ensuring aura_companies POS profile columns:', err.message);
  }
}

async function ensureLoanSchemaAndDefaults(pool) {
  try {
    // 1. aura_loan_applications upgraded columns (matching amy_moto 2026)
    await ensureColumnIfMissing(pool, 'aura_loan_applications', 'admin_fee', 'admin_fee VARCHAR(50) NULL');
    await ensureColumnIfMissing(pool, 'aura_loan_applications', 'admin_fee_amount', 'admin_fee_amount DECIMAL(25,4) NOT NULL DEFAULT 0');
    await ensureColumnIfMissing(pool, 'aura_loan_applications', 'first_payment_date', 'first_payment_date DATE NULL');
    await ensureColumnIfMissing(pool, 'aura_loan_applications', 'charge_ids', 'charge_ids VARCHAR(255) NULL');
    await ensureColumnIfMissing(pool, 'aura_loan_applications', 'late_repayment_penalty_recurring', 'late_repayment_penalty_recurring INT NOT NULL DEFAULT 0');
    await ensureColumnIfMissing(pool, 'aura_loan_applications', 'late_repayment_penalty_calculate', 'late_repayment_penalty_calculate INT NOT NULL DEFAULT 0');
    await ensureColumnIfMissing(pool, 'aura_loan_applications', 'late_repayment_penalty_amount', 'late_repayment_penalty_amount DOUBLE NOT NULL DEFAULT 0');
    await ensureColumnIfMissing(pool, 'aura_loan_applications', 'late_repayment_penalty_period', 'late_repayment_penalty_period INT NOT NULL DEFAULT 0');
    await ensureColumnIfMissing(pool, 'aura_loan_applications', 'note', 'note TEXT NULL');
    await ensureColumnIfMissing(pool, 'aura_loan_applications', 'cycle', 'cycle INT NOT NULL DEFAULT 1');
    await ensureColumnIfMissing(pool, 'aura_loan_applications', 'attachment', 'attachment VARCHAR(255) NULL');
    await pool.query("ALTER TABLE aura_loan_applications MODIFY COLUMN status VARCHAR(30) NULL DEFAULT 'applied'").catch(() => {});

    // 2. aura_loans upgraded columns
    await ensureColumnIfMissing(pool, 'aura_loans', 'admin_fee', 'admin_fee VARCHAR(50) NULL');
    await ensureColumnIfMissing(pool, 'aura_loans', 'admin_fee_amount', 'admin_fee_amount DECIMAL(25,4) NOT NULL DEFAULT 0');
    await ensureColumnIfMissing(pool, 'aura_loans', 'charge_ids', 'charge_ids VARCHAR(255) NULL');
    await ensureColumnIfMissing(pool, 'aura_loans', 'budget_id', 'budget_id INT NULL');
    await ensureColumnIfMissing(pool, 'aura_loans', 'cycle', 'cycle INT NOT NULL DEFAULT 1');
    await ensureColumnIfMissing(pool, 'aura_loans', 'late_repayment_penalty_recurring', 'late_repayment_penalty_recurring INT NOT NULL DEFAULT 0');
    await ensureColumnIfMissing(pool, 'aura_loans', 'late_repayment_penalty_calculate', 'late_repayment_penalty_calculate INT NOT NULL DEFAULT 0');
    await ensureColumnIfMissing(pool, 'aura_loans', 'late_repayment_penalty_amount', 'late_repayment_penalty_amount DOUBLE NOT NULL DEFAULT 0');
    await ensureColumnIfMissing(pool, 'aura_loans', 'late_repayment_penalty_period', 'late_repayment_penalty_period INT NOT NULL DEFAULT 0');
    await ensureColumnIfMissing(pool, 'aura_loans', 'note', 'note TEXT NULL');
    await ensureColumnIfMissing(pool, 'aura_loans', 'paid_by', 'paid_by VARCHAR(50) NULL');
    await pool.query("ALTER TABLE aura_loans MODIFY COLUMN status VARCHAR(30) NULL DEFAULT 'active'").catch(() => {});

    // 3. aura_loan_items & aura_loan_collaterals integrity
    await ensureColumnIfMissing(pool, 'aura_loan_items', 'insurance', 'insurance DOUBLE NOT NULL DEFAULT 0');
    await ensureColumnIfMissing(pool, 'aura_loan_items', 'payoff', 'payoff TINYINT(1) NOT NULL DEFAULT 0');
    await ensureColumnIfMissing(pool, 'aura_loan_items', 'note', 'note VARCHAR(255) NULL');
    await pool.query('ALTER TABLE aura_loan_items MODIFY COLUMN paid DOUBLE NOT NULL DEFAULT 0').catch(() => {});

    try {
      const [collIdCols] = await pool.query("SHOW COLUMNS FROM aura_loan_collaterals LIKE 'id'");
      const collIdCol = collIdCols?.[0];
      if (collIdCol && !String(collIdCol.Extra || '').toLowerCase().includes('auto_increment')) {
        const [zeroRows] = await pool.query('SELECT COUNT(*) AS cnt FROM aura_loan_collaterals WHERE id <= 0');
        const [dupRows] = await pool.query('SELECT id, COUNT(*) AS c FROM aura_loan_collaterals GROUP BY id HAVING c > 1');
        if (Number(zeroRows?.[0]?.cnt || 0) > 0 || (dupRows && dupRows.length > 0)) {
          await pool.query('SET @aura_coll_rn := 0');
          await pool.query('UPDATE aura_loan_collaterals SET id = (@aura_coll_rn := @aura_coll_rn + 1)');
        }
        const [pkIdx] = await pool.query("SHOW INDEX FROM aura_loan_collaterals WHERE Key_name = 'PRIMARY'");
        if (!pkIdx || pkIdx.length === 0) {
          await pool.query('ALTER TABLE aura_loan_collaterals ADD PRIMARY KEY (id)');
        }
        await pool.query('ALTER TABLE aura_loan_collaterals MODIFY COLUMN id INT NOT NULL AUTO_INCREMENT');
      }
    } catch (collErr) {
      console.warn('[CMS Bootstrap] Notice fixing aura_loan_collaterals id:', collErr.message);
    }

    // 4. aura_payments upgraded loan columns
    await ensureColumnIfMissing(pool, 'aura_payments', 'insurance_paid', 'insurance_paid DECIMAL(15,4) NOT NULL DEFAULT 0');
    await ensureColumnIfMissing(pool, 'aura_payments', 'adminfee_id', 'adminfee_id INT NULL');
    await ensureColumnIfMissing(pool, 'aura_payments', 'payoff', 'payoff TINYINT(1) NOT NULL DEFAULT 0');
    await ensureColumnIfMissing(pool, 'aura_payments', 'voucher_no', 'voucher_no VARCHAR(100) NULL');

    // 5. aura_loan_borrowers KYC & Guarantor columns
    await ensureColumnIfMissing(pool, 'aura_loan_borrowers', 'verified', 'verified TINYINT(1) NOT NULL DEFAULT 0');
    await ensureColumnIfMissing(pool, 'aura_loan_borrowers', 'verified_by', 'verified_by INT NULL');
    await ensureColumnIfMissing(pool, 'aura_loan_borrowers', 'verified_at', 'verified_at DATETIME NULL');
    await ensureColumnIfMissing(pool, 'aura_loan_borrowers', 'relationship', 'relationship VARCHAR(100) NULL');
    await ensureColumnIfMissing(pool, 'aura_loan_borrowers', 'province_name', 'province_name VARCHAR(100) NULL');
    await ensureColumnIfMissing(pool, 'aura_loan_borrowers', 'district_name', 'district_name VARCHAR(100) NULL');
    await ensureColumnIfMissing(pool, 'aura_loan_borrowers', 'commune_name', 'commune_name VARCHAR(100) NULL');
    await ensureColumnIfMissing(pool, 'aura_loan_borrowers', 'village_name', 'village_name VARCHAR(100) NULL');
    await pool.query("ALTER TABLE aura_loan_borrowers MODIFY COLUMN status VARCHAR(30) NULL DEFAULT 'active'").catch(() => {});
    await pool.query("ALTER TABLE aura_loan_borrowers MODIFY COLUMN gender VARCHAR(20) NULL").catch(() => {});
    await pool.query("ALTER TABLE aura_loan_borrowers MODIFY COLUMN marital_status VARCHAR(30) NULL").catch(() => {});

    // 6. aura_loan_charge (Admin Fee Ledger matching amy_moto loan_charge)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS aura_loan_charge (
        id INT AUTO_INCREMENT PRIMARY KEY,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        reference_no VARCHAR(100),
        biller_id INT NULL,
        borrower_id INT NULL,
        application_id INT NULL,
        loan_id INT NULL,
        currency VARCHAR(20) DEFAULT 'USD',
        admin_fee VARCHAR(50) NULL,
        total_amount DECIMAL(25,4) NOT NULL DEFAULT 0,
        amount_paid DECIMAL(25,4) NOT NULL DEFAULT 0,
        principal_amount DECIMAL(25,4) NOT NULL DEFAULT 0,
        loan_officer_id INT NULL,
        created_by INT NULL,
        charge_status VARCHAR(30) NOT NULL DEFAULT 'pending',
        note TEXT NULL,
        KEY idx_app (application_id),
        KEY idx_loan (loan_id),
        KEY idx_borrower (borrower_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 7. aura_settings loan weekend working-day columns
    await ensureColumnIfMissing(pool, 'aura_settings', 'loan_saturday_working', 'loan_saturday_working TINYINT(1) NOT NULL DEFAULT 1');
    await ensureColumnIfMissing(pool, 'aura_settings', 'loan_sunday_working', 'loan_sunday_working TINYINT(1) NOT NULL DEFAULT 0');

    // 8. Seed loan sub-modules
    const loanSubmodules = [
      { key: 'loan-applications-toggle', label: 'Applications', desc: 'Support multi-step credit committee approvals & underwriting.', enabled: 1, sort: 10 },
      { key: 'loan-charges-toggle', label: 'Charges', desc: 'Automate penalty fees & processing charges on loans.', enabled: 1, sort: 20 },
      { key: 'loan-adminfee-toggle', label: 'Admin Fees Collection', desc: 'Track and collect upfront loan administration fees separately.', enabled: 1, sort: 30 },
      { key: 'loan-weekend-skip-toggle', label: 'Working Day Schedule Skip', desc: 'Automatically shift repayment deadlines off closed weekends.', enabled: 1, sort: 40 },
    ];
    for (const s of loanSubmodules) {
      await pool.query(
        `INSERT IGNORE INTO aura_sub_module_settings
         (module_key, sub_module_key, label, description, is_enabled, sort_order)
         VALUES ('loans', ?, ?, ?, ?, ?)`,
        [s.key, s.label, s.desc, s.enabled, s.sort]
      );
    }
  } catch (err) {
    console.warn('[CMS Bootstrap] Notice ensuring loan schema and defaults:', err.message);
  }
}

async function ensurePeopleAndUserGroupsSchema(pool) {
  const canonicalGroups = [
    { name: 'staff', description: 'Staff / System User', level: 35, allow_admin_login: 1, allow_web_login: 1, allow_web_register: 0, is_system: 1 },
    { name: 'officer', description: 'Loan / Field Officer', level: 25, allow_admin_login: 1, allow_web_login: 1, allow_web_register: 0, is_system: 1 },
    { name: 'teacher', description: 'Teacher / Instructor', level: 45, allow_admin_login: 1, allow_web_login: 1, allow_web_register: 0, is_system: 1 },
    { name: 'borrower', description: 'Loan Borrower', level: 85, allow_admin_login: 0, allow_web_login: 1, allow_web_register: 1, is_system: 1 },
    { name: 'student', description: 'Student', level: 88, allow_admin_login: 0, allow_web_login: 1, allow_web_register: 1, is_system: 1 },
    { name: 'parent', description: 'Parent / Guardian', level: 89, allow_admin_login: 0, allow_web_login: 1, allow_web_register: 1, is_system: 1 },
  ];

  for (const g of canonicalGroups) {
    const [existing] = await pool.query('SELECT id FROM aura_groups WHERE LOWER(name) = ? LIMIT 1', [g.name]);
    if (!existing || existing.length === 0) {
      await pool.query(
        `INSERT INTO aura_groups
           (name, description, status, level, allow_admin_login, allow_web_login, allow_web_register, requires_approval, is_system, created_at, updated_at)
         VALUES (?, ?, 1, ?, ?, ?, ?, 0, ?, NOW(), NOW())`,
        [g.name, g.description, g.level, g.allow_admin_login, g.allow_web_login, g.allow_web_register, g.is_system]
      );
    }
  }

  await pool.query("UPDATE aura_groups SET allow_web_login = 1 WHERE LOWER(name) IN ('employee','driver','staff','officer','teacher','borrower','student','parent','customer','supplier')").catch(() => {});
  await pool.query("UPDATE aura_groups SET description = 'Customer / Buyer' WHERE LOWER(name) = 'customer' AND description = 'Cashier'").catch(() => {});
  await pool.query("UPDATE aura_groups SET description = 'Supplier / Vendor' WHERE LOWER(name) = 'supplier' AND description LIKE 'Inventory%'").catch(() => {});

  // Ensure unified aura_users profile columns + linking columns on domain people tables
  await ensureColumnIfMissing(pool, 'aura_users', 'unique_type_id', '`unique_type_id` INT NULL');
  await ensureColumnIfMissing(pool, 'aura_users', 'unique_no', '`unique_no` VARCHAR(100) NULL');
  await ensureColumnIfMissing(pool, 'aura_users', 'dob', '`dob` DATE NULL');
  await ensureColumnIfMissing(pool, 'aura_users', 'note', '`note` TEXT NULL');

  await ensureColumnIfMissing(pool, 'aura_loan_borrowers', 'user_id', '`user_id` INT NULL');
  await ensureColumnIfMissing(pool, 'aura_hr_employees', 'user_id', '`user_id` INT NULL');
  await ensureColumnIfMissing(pool, 'aura_sh_teachers', 'user_id', '`user_id` INT NULL');

  // Ensure 'people' module entry exists in module governance tables
  try {
    const [msPeople] = await pool.query("SELECT id FROM aura_module_settings WHERE module_key = 'people' LIMIT 1");
    if (!msPeople || msPeople.length === 0) {
      await pool.query(
        "INSERT INTO aura_module_settings (module_key, title, is_enabled, sort_order) VALUES ('people', 'People Directory & Users', 1, 25)"
      );
    }
  } catch {}
  try {
    const [mPeople] = await pool.query("SELECT id FROM aura_modules WHERE name = 'people' OR module = 'people' LIMIT 1");
    if (!mPeople || mPeople.length === 0) {
      await pool.query(
        "INSERT INTO aura_modules (name, status, module, active, image, favicon, style, controller, description) VALUES ('people', 1, 'people', 1, '', '', '', 'users', 'Unified People & Users Directory')"
      );
    }
  } catch {}

  // Fast pre-computed bcrypt hash of 'Aura@123' so legacy people without user accounts can self-login cleanly
  const bcrypt = require('bcryptjs');
  let defaultPasswordHash = null;
  const getDefaultHash = async () => {
    if (!defaultPasswordHash) {
      defaultPasswordHash = await bcrypt.hash('Aura@123', 10);
    }
    return defaultPasswordHash;
  };

  const syncDomainRowsToAuraUsers = async ({ table, selectSql, groupName, userType, mapRow }) => {
    try {
      const [grpRows] = await pool.query('SELECT id, level FROM aura_groups WHERE LOWER(name) = ? LIMIT 1', [groupName]);
      const groupId = grpRows?.[0]?.id || 4;
      const level = grpRows?.[0]?.level || 85;
      const [rows] = await pool.query(selectSql);
      if (!rows || rows.length === 0) return;

      for (const r of rows) {
        const mapped = mapRow(r);
        let matchedUserId = null;
        if (mapped.phone) {
          const [uPhone] = await pool.query('SELECT id FROM aura_users WHERE phone = ? AND deleted_at IS NULL LIMIT 1', [mapped.phone]);
          if (uPhone?.[0]?.id) matchedUserId = uPhone[0].id;
        }
        if (!matchedUserId && mapped.email && !mapped.email.endsWith('.local')) {
          const [uEmail] = await pool.query('SELECT id FROM aura_users WHERE LOWER(email) = LOWER(?) AND deleted_at IS NULL LIMIT 1', [mapped.email]);
          if (uEmail?.[0]?.id) matchedUserId = uEmail[0].id;
        }
        if (!matchedUserId) {
          const [uCode] = await pool.query('SELECT id FROM aura_users WHERE LOWER(username) = LOWER(?) LIMIT 1', [mapped.username]);
          if (uCode?.[0]?.id) matchedUserId = uCode[0].id;
        }

        if (!matchedUserId) {
          const pwdHash = await getDefaultHash();
          const finalUsername = mapped.username + '_' + r.id;
          const uniqueCheck = await pool.query('SELECT id FROM aura_users WHERE LOWER(username) = LOWER(?) LIMIT 1', [mapped.username]);
          const chosenUsername = uniqueCheck[0]?.length ? finalUsername : mapped.username;
          const chosenEmail = mapped.email || `${chosenUsername}@aura.local`;
          const [ins] = await pool.query(
            `INSERT INTO aura_users
               (uuid, username, email, password, password_hash, password_algo, group_id, role, level, user_type,
                first_name, last_name, name_kh, gender, phone, address, emp_code, unique_no, dob,
                active, status, created_on, created_at, emp_id, register_source)
             VALUES (UUID(), ?, ?, ?, ?, 'bcrypt', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UNIX_TIMESTAMP(), NOW(), 0, 'import')`,
            [
              chosenUsername,
              chosenEmail,
              pwdHash,
              pwdHash,
              groupId,
              groupName,
              level,
              userType,
              mapped.firstName,
              mapped.lastName,
              mapped.nameKh || null,
              mapped.gender || 'Male',
              mapped.phone || '',
              mapped.address || null,
              mapped.code || null,
              mapped.uniqueNo || null,
              mapped.dob || null,
              mapped.isActive ? 1 : 0,
              mapped.isActive ? 'active' : 'inactive',
            ]
          );
          matchedUserId = ins.insertId;
        } else {
          await pool.query(
            `UPDATE aura_users SET
               user_type = COALESCE(user_type, ?),
               unique_no = COALESCE(unique_no, ?),
               emp_code = COALESCE(emp_code, ?)
             WHERE id = ?`,
            [userType, mapped.uniqueNo || null, mapped.code || null, matchedUserId]
          );
        }

        if (matchedUserId) {
          await pool.query(`UPDATE ${table} SET user_id = ? WHERE id = ?`, [matchedUserId, r.id]);
        }
      }
    } catch (syncErr) {
      console.warn(`[CMS Bootstrap] Sync warning for ${table}:`, syncErr.message);
    }
  };

  await syncDomainRowsToAuraUsers({
    table: 'aura_loan_borrowers',
    selectSql: "SELECT * FROM aura_loan_borrowers WHERE user_id IS NULL AND COALESCE(type, 'Customer') != 'Guarantor'",
    groupName: 'borrower',
    userType: 'borrower',
    mapRow: (r) => ({
      username: (r.code || r.phone || `borrower_${r.id}`).toLowerCase().replace(/[^a-z0-9._-]/g, ''),
      email: r.email && r.email.includes('@') ? r.email : `borrower_${r.id}@aura.local`,
      firstName: r.first_name || 'Borrower',
      lastName: r.last_name || '',
      gender: r.gender || 'Male',
      phone: r.phone || '',
      address: r.address || '',
      code: r.code || '',
      uniqueNo: r.unique_no || '',
      dob: r.dob || null,
      isActive: (r.status || 'active').toLowerCase() !== 'inactive' && (r.status || '').toLowerCase() !== 'suspended',
    }),
  });

  await syncDomainRowsToAuraUsers({
    table: 'aura_hr_employees',
    selectSql: 'SELECT * FROM aura_hr_employees WHERE user_id IS NULL',
    groupName: 'employee',
    userType: 'employee',
    mapRow: (r) => ({
      username: (r.empcode || r.phone || `emp_${r.id}`).toLowerCase().replace(/[^a-z0-9._-]/g, ''),
      email: r.email && r.email.includes('@') ? r.email : `emp_${r.id}@aura.local`,
      firstName: r.firstname || 'Employee',
      lastName: r.lastname || '',
      nameKh: [r.firstname_kh, r.lastname_kh].filter(Boolean).join(' ') || null,
      gender: r.gender || 'Male',
      phone: r.phone || '',
      address: r.address || '',
      code: r.empcode || '',
      uniqueNo: r.nric_no || '',
      dob: r.dob || null,
      isActive: true,
    }),
  });

  await syncDomainRowsToAuraUsers({
    table: 'aura_sh_teachers',
    selectSql: 'SELECT * FROM aura_sh_teachers WHERE user_id IS NULL',
    groupName: 'teacher',
    userType: 'teacher',
    mapRow: (r) => ({
      username: (r.code || r.phone || `teacher_${r.id}`).toLowerCase().replace(/[^a-z0-9._-]/g, ''),
      email: r.email && r.email.includes('@') ? r.email : `teacher_${r.id}@aura.local`,
      firstName: r.firstname || 'Teacher',
      lastName: r.lastname || '',
      nameKh: [r.firstname_other, r.lastname_other].filter(Boolean).join(' ') || null,
      gender: r.gender || 'Male',
      phone: r.phone || '',
      address: r.address || '',
      code: r.code || '',
      dob: r.dob || null,
      isActive: (r.status || 'active').toLowerCase() !== 'inactive',
    }),
  });
}

async function ensureLeasingAndRepairsModuleSettings(pool) {
  const defaultLeasingConfig = {
    category: 'Logistics & Fleet',
    accent: '#0284c7',
    description: 'Vehicle fleet management, equipment lease contracts, amortization calculator, recurring billing, and risk blacklist governance.',
    contract_prefix: 'LS-',
    default_term_months: 12,
    default_interest_rate: 10,
    grace_period_days: 7,
    blacklist_overdue_days: 60,
    auto_generate_schedule: true,
    require_deposit: false,
  };

  const defaultRepairsConfig = {
    category: 'Operations & Servicing',
    accent: '#e11d48',
    description: 'Workshop service repair tickets, pre-repair intake checklists, diagnostics, spare parts tracking, warranty management, and preventive maintenance contracts.',
    ticket_prefix: 'REP-',
    maintenance_prefix: 'MNT-',
    default_warranty_days: 90,
    maintenance_reminder_days: 7,
    default_labor_rate: 25,
    require_intake_checklist: true,
    auto_notify_ready: true,
  };

  // 1. Ensure aura_settings columns exist
  try {
    await ensureColumnIfMissing(pool, 'aura_settings', 'module_rental', 'module_rental TINYINT(1) NOT NULL DEFAULT 0');
    await ensureColumnIfMissing(pool, 'aura_settings', 'module_repair', 'module_repair TINYINT(1) NOT NULL DEFAULT 0');
  } catch (err) {
    console.warn('[CMS Bootstrap] Notice ensuring leasing/repair columns on aura_settings:', err.message);
  }

  // 2. Ensure aura_modules has clean entries & descriptions for rental (Leasing) and repair (Repairs & Maintenance)
  try {
    const [rentalMod] = await pool.query(
      "SELECT id, description FROM aura_modules WHERE name IN ('rental', 'leasing') OR module = 'module_rental' LIMIT 1"
    );
    if (!rentalMod || rentalMod.length === 0) {
      await pool.query(
        `INSERT INTO aura_modules (name, status, module, active, image, favicon, style, controller, description)
         VALUES ('rental', 1, 'module_rental', 0, 'rental.png', 'fa-regular fa-car', 'bblue', 'leasing', ?)`,
        [defaultLeasingConfig.description]
      );
    } else if (!rentalMod[0].description || !String(rentalMod[0].description).trim()) {
      await pool.query('UPDATE aura_modules SET description = ? WHERE id = ?', [defaultLeasingConfig.description, rentalMod[0].id]);
    }

    const [repairMod] = await pool.query(
      "SELECT id, description FROM aura_modules WHERE name IN ('repair', 'repairs') OR module = 'module_repair' LIMIT 1"
    );
    if (!repairMod || repairMod.length === 0) {
      await pool.query(
        `INSERT INTO aura_modules (name, status, module, active, image, favicon, style, controller, description)
         VALUES ('repair', 1, 'module_repair', 0, 'repair.png', 'fa-regular fa-screwdriver-wrench', 'bred', 'repairs', ?)`,
        [defaultRepairsConfig.description]
      );
    } else if (!repairMod[0].description || !String(repairMod[0].description).trim()) {
      await pool.query('UPDATE aura_modules SET description = ? WHERE id = ?', [defaultRepairsConfig.description, repairMod[0].id]);
    }
  } catch (err) {
    console.warn('[CMS Bootstrap] Notice ensuring aura_modules leasing/repair rows:', err.message);
  }

  // 3. Ensure aura_module_settings has rich config JSON for 'leasing' and 'repairs' (preserving user customizations)
  const ensureModuleSettingRow = async (moduleKey, aliasKey, title, sortOrder, defaultCfg) => {
    try {
      const [rows] = await pool.query(
        'SELECT id, title, is_enabled, config FROM aura_module_settings WHERE module_key = ? LIMIT 1',
        [moduleKey]
      );
      if (!rows || rows.length === 0) {
        let initialEnabled = 0;
        const [aliasRows] = await pool.query(
          'SELECT is_enabled FROM aura_module_settings WHERE module_key = ? LIMIT 1',
          [aliasKey]
        );
        if (aliasRows && aliasRows.length > 0) {
          initialEnabled = Number(aliasRows[0].is_enabled) === 1 ? 1 : 0;
        }
        await pool.query(
          `INSERT INTO aura_module_settings (module_key, title, is_enabled, sort_order, config)
           VALUES (?, ?, ?, ?, ?)`,
          [moduleKey, title, initialEnabled, sortOrder, JSON.stringify(defaultCfg)]
        );
      } else {
        let existingCfg = {};
        if (rows[0].config) {
          try {
            existingCfg = typeof rows[0].config === 'string' ? JSON.parse(rows[0].config) : rows[0].config;
          } catch (_) {
            existingCfg = {};
          }
        }
        const mergedCfg = { ...defaultCfg, ...existingCfg };
        const needsConfigUpdate = !rows[0].config || Object.keys(existingCfg).length < Object.keys(defaultCfg).length;
        const needsTitleUpdate = !rows[0].title || rows[0].title === 'Leasing' || rows[0].title === 'Repairs' || rows[0].title === 'Rental' || rows[0].title === 'Repair';
        if (needsConfigUpdate || needsTitleUpdate) {
          await pool.query(
            'UPDATE aura_module_settings SET title = ?, config = ? WHERE id = ?',
            [title, JSON.stringify(mergedCfg), rows[0].id]
          );
        }
      }
      // Keep alias row config/title consistent if present
      await pool.query(
        'UPDATE aura_module_settings SET title = ?, config = COALESCE(config, ?) WHERE module_key = ?',
        [title, JSON.stringify(defaultCfg), aliasKey]
      ).catch(() => {});
    } catch (err) {
      console.warn(`[CMS Bootstrap] Notice ensuring aura_module_settings (${moduleKey}):`, err.message);
    }
  };

  await ensureModuleSettingRow('leasing', 'rental', 'Leasing / Vehicles', 24, defaultLeasingConfig);
  await ensureModuleSettingRow('repairs', 'repair', 'Repairs & Maintenance', 27, defaultRepairsConfig);

  // 4. Seed sub-module capabilities in aura_sub_module_settings (INSERT IGNORE preserves user toggles)
  const leasingSubmodules = [
    { key: 'leasing-fleet-assets', label: 'Fleet & Vehicle Assets', desc: 'Manage fleet vehicles, license plates, chassis numbers, and odometer logs.', enabled: 1, sort: 10 },
    { key: 'leasing-billing', label: 'Auto Recurring Billing', desc: 'Automatically generate monthly lease invoices and amortization schedules.', enabled: 1, sort: 20 },
    { key: 'leasing-calculator', label: 'Lease & Loan Calculator', desc: 'Enable interactive financing & monthly amortization simulation calculator.', enabled: 1, sort: 30 },
    { key: 'leasing-blacklists-toggle', label: 'Blacklist & Risk Governance', desc: 'Flag defaulting lessees (60+ days overdue) and enforce repossession checks.', enabled: 1, sort: 40 },
  ];

  const repairsSubmodules = [
    { key: 'repair-intake-checks', label: 'Intake Checklists', desc: 'Enable pre-repair device inspection checklists, physical condition & accessories log.', enabled: 1, sort: 10 },
    { key: 'repair-diagnostics-toggle', label: 'Diagnostics & Trouble Codes', desc: 'Track technical fault symptoms, trouble codes, and standard labor estimates.', enabled: 1, sort: 20 },
    { key: 'maintenance-schedules-toggle', label: 'Preventive Maintenance Schedules', desc: 'Enable scheduled post-sale maintenance contracts, visit frequency & due dates.', enabled: 1, sort: 30 },
    { key: 'sms-repair-notify', label: 'SMS Customer Alerts', desc: 'Notify clients via SMS when repairs are ready for collection.', enabled: 1, sort: 40 },
    { key: 'maintenance-alerts', label: 'Maintenance Due Reminders', desc: 'Alert dispatchers before scheduled preventive maintenance visits are due.', enabled: 1, sort: 50 },
  ];

  try {
    for (const s of leasingSubmodules) {
      await pool.query(
        `INSERT IGNORE INTO aura_sub_module_settings
         (module_key, sub_module_key, label, description, is_enabled, sort_order)
         VALUES ('leasing', ?, ?, ?, ?, ?)`,
        [s.key, s.label, s.desc, s.enabled, s.sort]
      );
    }
    for (const s of repairsSubmodules) {
      await pool.query(
        `INSERT IGNORE INTO aura_sub_module_settings
         (module_key, sub_module_key, label, description, is_enabled, sort_order)
         VALUES ('repairs', ?, ?, ?, ?, ?)`,
        [s.key, s.label, s.desc, s.enabled, s.sort]
      );
    }
  } catch (err) {
    console.warn('[CMS Bootstrap] Notice seeding leasing/repairs sub-modules:', err.message);
  }
}

async function ensureWarehouseHierarchySchema(pool) {
  try {
    // 1. Upgrade aura_warehouses with hierarchical Warehouse Group -> Sub-Warehouse + Store/Biller columns
    await ensureColumnIfMissing(pool, 'aura_warehouses', 'parent_id', 'parent_id INT NULL DEFAULT NULL');
    await ensureColumnIfMissing(pool, 'aura_warehouses', 'is_group', 'is_group TINYINT(1) NOT NULL DEFAULT 0');
    await ensureColumnIfMissing(pool, 'aura_warehouses', 'biller_id', 'biller_id INT NULL DEFAULT NULL');
    await ensureColumnIfMissing(pool, 'aura_warehouses', 'status', "status VARCHAR(20) NOT NULL DEFAULT 'active'");
    await ensureColumnIfMissing(pool, 'aura_warehouses', 'description', 'description TEXT NULL');
    await ensureColumnIfMissing(pool, 'aura_warehouses', 'created_at', 'created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP');
    await ensureColumnIfMissing(pool, 'aura_warehouses', 'updated_at', 'updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP');

    // Add helpful indexes on parent_id and biller_id if missing
    try {
      const [idxRows] = await pool.query("SHOW INDEX FROM aura_warehouses WHERE Key_name = 'idx_wh_parent_id'");
      if (!idxRows || idxRows.length === 0) {
        await pool.query('ALTER TABLE aura_warehouses ADD INDEX idx_wh_parent_id (parent_id)');
      }
    } catch (_) {}
    try {
      const [idxRows] = await pool.query("SHOW INDEX FROM aura_warehouses WHERE Key_name = 'idx_wh_biller_id'");
      if (!idxRows || idxRows.length === 0) {
        await pool.query('ALTER TABLE aura_warehouses ADD INDEX idx_wh_biller_id (biller_id)');
      }
    } catch (_) {}

    // 2. Create aura_user_warehouses mapping table (granular user <-> warehouse group / sub-warehouse access)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS aura_user_warehouses (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        warehouse_id INT NOT NULL,
        can_manage TINYINT(1) NOT NULL DEFAULT 1,
        can_transfer TINYINT(1) NOT NULL DEFAULT 1,
        can_adjust TINYINT(1) NOT NULL DEFAULT 1,
        is_default TINYINT(1) NOT NULL DEFAULT 0,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uniq_user_warehouse (user_id, warehouse_id),
        KEY idx_uw_user (user_id),
        KEY idx_uw_warehouse (warehouse_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 3. Widen aura_users.warehouse_id to VARCHAR(255) for AURA_v1 comma-separated multi-warehouse compatibility
    await pool.query("ALTER TABLE aura_users MODIFY COLUMN warehouse_id VARCHAR(255) NOT NULL DEFAULT ''").catch(() => {});

    // 4. Register granular warehouse permission keys in aura_permission_keys
    const whPermKeys = [
      ['warehouses-index', 'warehouses', 'index', 'admin', 'Warehouses / View & List'],
      ['warehouses-add', 'warehouses', 'add', 'admin', 'Warehouses / Create Group or Sub-Warehouse'],
      ['warehouses-edit', 'warehouses', 'edit', 'admin', 'Warehouses / Edit Warehouse Settings'],
      ['warehouses-delete', 'warehouses', 'delete', 'admin', 'Warehouses / Delete Warehouse'],
      ['warehouses-manage_stock', 'warehouses', 'manage_stock', 'admin', 'Warehouses / Assign & Edit Product Stock'],
      ['warehouses-assign_users', 'warehouses', 'assign_users', 'admin', 'Warehouses / Assign User Access Permissions'],
    ];
    for (const [pKey, mod, act, area, lbl] of whPermKeys) {
      await pool.query(
        `INSERT IGNORE INTO aura_permission_keys (permission_key, module, action, area, label, is_active)
         VALUES (?, ?, ?, ?, ?, 1)`,
        [pKey, mod, act, area, lbl]
      ).catch(() => {});
    }
  } catch (err) {
    console.warn('[CMS Bootstrap] Notice ensuring warehouse hierarchy schema:', err.message);
  }
}

async function ensureUserSessionsAndPolicySchema(pool) {
  try {
    // 1. Create aura_user_sessions table for server-side session & inactivity tracking
    await pool.query(`
      CREATE TABLE IF NOT EXISTS aura_user_sessions (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        area VARCHAR(32) NOT NULL DEFAULT 'admin',
        session_token VARCHAR(128) NOT NULL,
        ip_address VARCHAR(64) NULL,
        user_agent VARCHAR(512) NULL,
        expires_at DATETIME NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        revoked_at DATETIME NULL DEFAULT NULL,
        logout_reason VARCHAR(64) NULL DEFAULT NULL,
        UNIQUE KEY uniq_session_token (session_token),
        KEY idx_aus_user_id (user_id),
        KEY idx_aus_area (area),
        KEY idx_aus_revoked_expires (revoked_at, expires_at),
        KEY idx_aus_last_seen (last_seen_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // Ensure extra columns exist if table was created by an older migration
    await ensureColumnIfMissing(pool, 'aura_user_sessions', 'area', "area VARCHAR(32) NOT NULL DEFAULT 'admin'");
    await ensureColumnIfMissing(pool, 'aura_user_sessions', 'last_seen_at', 'last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP');
    await ensureColumnIfMissing(pool, 'aura_user_sessions', 'revoked_at', 'revoked_at DATETIME NULL DEFAULT NULL');
    await ensureColumnIfMissing(pool, 'aura_user_sessions', 'logout_reason', 'logout_reason VARCHAR(64) NULL DEFAULT NULL');

    // 2. Add configurable Session Inactivity Auto-Logout policy columns to aura_settings
    await ensureColumnIfMissing(pool, 'aura_settings', 'session_auto_logout_enabled', 'session_auto_logout_enabled TINYINT(1) NOT NULL DEFAULT 1');
    await ensureColumnIfMissing(pool, 'aura_settings', 'session_timeout_minutes', 'session_timeout_minutes INT NOT NULL DEFAULT 20');
    await ensureColumnIfMissing(pool, 'aura_settings', 'session_warning_seconds', 'session_warning_seconds INT NOT NULL DEFAULT 60');
  } catch (err) {
    console.warn('[CMS Bootstrap] Notice ensuring user sessions & policy schema:', err.message);
  }
}

async function ensureUnifiedCompanyColumns(pool) {
  try {
    // Unified Company / Branch / Biller / Store columns on aura_companies
    await ensureColumnIfMissing(pool, 'aura_companies', 'invoice_prefix', 'invoice_prefix VARCHAR(32) NULL DEFAULT NULL');
    await ensureColumnIfMissing(pool, 'aura_companies', 'next_invoice_no', 'next_invoice_no INT NULL DEFAULT 1001');
    await ensureColumnIfMissing(pool, 'aura_companies', 'tax_rate', 'tax_rate DECIMAL(6,2) NULL DEFAULT 10.00');
    await ensureColumnIfMissing(pool, 'aura_companies', 'exchange_rate_khr', 'exchange_rate_khr DECIMAL(12,2) NULL DEFAULT 4100.00');
    await ensureColumnIfMissing(pool, 'aura_companies', 'bank_name', 'bank_name VARCHAR(150) NULL DEFAULT NULL');
    await ensureColumnIfMissing(pool, 'aura_companies', 'bank_account_no', 'bank_account_no VARCHAR(80) NULL DEFAULT NULL');
    await ensureColumnIfMissing(pool, 'aura_companies', 'bank_account_name', 'bank_account_name VARCHAR(150) NULL DEFAULT NULL');
    await ensureColumnIfMissing(pool, 'aura_companies', 'bakong_id', 'bakong_id VARCHAR(120) NULL DEFAULT NULL');
    await ensureColumnIfMissing(pool, 'aura_companies', 'registers_count', 'registers_count INT NULL DEFAULT 2');
    await ensureColumnIfMissing(pool, 'aura_companies', 'is_default', 'is_default TINYINT(1) NOT NULL DEFAULT 0');
  } catch (err) {
    console.warn('[CMS Bootstrap] Notice ensuring unified company columns:', err.message);
  }
}

async function bootstrapDatabase(pool) {
  if (!pool) return;
  try {
    console.log('[CMS Bootstrap] Checking MySQL connection and tables...');
    const [rows] = await pool.query('SELECT 1 + 1 AS result');
    console.log('[CMS Bootstrap] MySQL connected successfully! Result:', rows[0]?.result);

    await runSqlFile(pool, SCHEMA_FILE);
    await runSqlFile(pool, MIGRATION_FILE);
    await ensureEmenuSchemaAndDefaults(pool);
    await ensureTelegramSchemaAndDefaults(pool);
    await ensurePosAndSubmodulesSchemaAndDefaults(pool);
    await ensureLoanSchemaAndDefaults(pool);
    await ensureLeasingAndRepairsModuleSettings(pool);
    await ensureWarehouseHierarchySchema(pool);
    await ensurePeopleAndUserGroupsSchema(pool);
    await ensureUserSessionsAndPolicySchema(pool);
    await ensureUnifiedCompanyColumns(pool);
    console.log('[CMS Bootstrap] Database tables and migrations verified successfully!');
  } catch (err) {
    console.log('[CMS Bootstrap] Notice: Local MySQL server not actively running on this host/port. Using resilient fallback store:', err.message);
  }
}

module.exports = { bootstrapDatabase, ensureEmenuSchemaAndDefaults, ensureTelegramSchemaAndDefaults, ensurePosAndSubmodulesSchemaAndDefaults, ensureLoanSchemaAndDefaults, ensureLeasingAndRepairsModuleSettings, ensureWarehouseHierarchySchema, ensurePeopleAndUserGroupsSchema, ensureUserSessionsAndPolicySchema, ensureUnifiedCompanyColumns };
