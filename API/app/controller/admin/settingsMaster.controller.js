const db = require('../../config/utill/connection');
const { logError } = require('../../config/utill/logErr');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ============================================================================
// 1. TAX RATES CRUD
// ============================================================================
exports.getTaxRates = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT id, name, code, rate, type FROM aura_tax_rates ORDER BY id ASC');
    res.json({
      status: true,
      data: rows.map(r => ({
        id: r.id,
        name: r.name,
        code: r.code || '',
        rate: Number(r.rate || 0),
        type: String(r.type || '1') // 1: Percentage, 2: Fixed amount
      }))
    });
  } catch (err) {
    logError('settingsMaster.controller.getTaxRates', err, res);
  }
};

exports.createTaxRate = async (req, res) => {
  try {
    const { name, code, rate, type = '1' } = req.body;
    if (!name) {
      return res.status(400).json({ status: false, message: 'Tax name is required' });
    }

    const [result] = await db.query(
      'INSERT INTO aura_tax_rates (name, code, rate, type) VALUES (?, ?, ?, ?)',
      [name, code || '', Number(rate || 0), String(type)]
    );

    res.json({
      status: true,
      message: 'Tax rate created successfully',
      data: { id: result.insertId, name, code, rate: Number(rate || 0), type: String(type) }
    });
  } catch (err) {
    logError('settingsMaster.controller.createTaxRate', err, res);
  }
};

exports.updateTaxRate = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, code, rate, type } = req.body;

    await db.query(
      'UPDATE aura_tax_rates SET name = ?, code = ?, rate = ?, type = ? WHERE id = ?',
      [name, code || '', Number(rate || 0), String(type || '1'), id]
    );

    res.json({
      status: true,
      message: 'Tax rate updated successfully'
    });
  } catch (err) {
    logError('settingsMaster.controller.updateTaxRate', err, res);
  }
};

exports.deleteTaxRate = async (req, res) => {
  try {
    const { id } = req.params;
    await db.query('DELETE FROM aura_tax_rates WHERE id = ?', [id]);
    res.json({ status: true, message: 'Tax rate deleted successfully' });
  } catch (err) {
    logError('settingsMaster.controller.deleteTaxRate', err, res);
  }
};

// ============================================================================
// 2. BRANDS CRUD
// ============================================================================
exports.getBrands = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT id, code, name, image, slug, description FROM aura_brands ORDER BY name ASC');
    res.json({
      status: true,
      data: rows
    });
  } catch (err) {
    logError('settingsMaster.controller.getBrands', err, res);
  }
};

exports.createBrand = async (req, res) => {
  try {
    const { name, code, image, slug, description } = req.body;
    if (!name) {
      return res.status(400).json({ status: false, message: 'Brand name is required' });
    }

    const cleanSlug = slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const [result] = await db.query(
      'INSERT INTO aura_brands (name, code, image, slug, description) VALUES (?, ?, ?, ?, ?)',
      [name, code || name, image || null, cleanSlug, description || '']
    );

    res.json({
      status: true,
      message: 'Brand created successfully',
      data: { id: result.insertId, name, code, image, slug: cleanSlug, description }
    });
  } catch (err) {
    logError('settingsMaster.controller.createBrand', err, res);
  }
};

exports.updateBrand = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, code, image, slug, description } = req.body;

    const cleanSlug = slug || name?.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    await db.query(
      'UPDATE aura_brands SET name = ?, code = ?, image = ?, slug = ?, description = ? WHERE id = ?',
      [name, code, image, cleanSlug, description, id]
    );

    res.json({ status: true, message: 'Brand updated successfully' });
  } catch (err) {
    logError('settingsMaster.controller.updateBrand', err, res);
  }
};

exports.deleteBrand = async (req, res) => {
  try {
    const { id } = req.params;
    await db.query('DELETE FROM aura_brands WHERE id = ?', [id]);
    res.json({ status: true, message: 'Brand deleted successfully' });
  } catch (err) {
    logError('settingsMaster.controller.deleteBrand', err, res);
  }
};

// ============================================================================
// 3. DATABASE BACKUPS
// ============================================================================
const backupsDir = path.resolve(__dirname, '../../../../backups');

function ensureBackupsDir() {
  if (!fs.existsSync(backupsDir)) {
    fs.mkdirSync(backupsDir, { recursive: true });
  }
}

exports.listBackups = async (req, res) => {
  try {
    ensureBackupsDir();
    const files = fs.readdirSync(backupsDir);
    const backups = files
      .filter(f => f.endsWith('.sql') || f.endsWith('.json') || f.endsWith('.gz'))
      .map(filename => {
        const fullPath = path.join(backupsDir, filename);
        const stats = fs.statSync(fullPath);
        return {
          filename,
          size: stats.size,
          sizeFormatted: `${(stats.size / (1024 * 1024)).toFixed(2)} MB`,
          createdAt: stats.birthtime || stats.mtime,
          path: `/api/admin/backups/download/${filename}`
        };
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json({
      status: true,
      data: backups
    });
  } catch (err) {
    logError('settingsMaster.controller.listBackups', err, res);
  }
};

exports.createBackup = async (req, res) => {
  try {
    ensureBackupsDir();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `aura_db_backup_${timestamp}.json`;
    const fullPath = path.join(backupsDir, filename);

    // Export core setting and catalog tables
    const tables = [
      'aura_settings',
      'aura_pos_settings',
      'aura_currencies',
      'aura_tax_rates',
      'aura_brands',
      'aura_categories',
      'aura_units',
      'aura_attributes',
      'aura_api_keys'
    ];

    const backupDump = {
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      database: 'aura_v1_db',
      tables: {}
    };

    for (const tbl of tables) {
      try {
        const [rows] = await db.query(`SELECT * FROM ${tbl}`);
        backupDump.tables[tbl] = rows;
      } catch (e) {
        // Table might not exist or empty
        backupDump.tables[tbl] = [];
      }
    }

    fs.writeFileSync(fullPath, JSON.stringify(backupDump, null, 2), 'utf-8');
    const stats = fs.statSync(fullPath);

    res.json({
      status: true,
      message: 'Database backup generated successfully!',
      data: {
        filename,
        size: stats.size,
        sizeFormatted: `${(stats.size / 1024).toFixed(1)} KB`,
        createdAt: stats.mtime
      }
    });
  } catch (err) {
    logError('settingsMaster.controller.createBackup', err, res);
  }
};

exports.downloadBackup = (req, res) => {
  try {
    const { filename } = req.params;
    const safeFilename = path.basename(filename);
    const filePath = path.join(backupsDir, safeFilename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ status: false, message: 'Backup file not found' });
    }

    res.download(filePath, safeFilename);
  } catch (err) {
    logError('settingsMaster.controller.downloadBackup', err, res);
  }
};

// ============================================================================
// 4. API KEYS MANAGEMENT
// ============================================================================
exports.getApiKeys = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT k.id, k.user_id, k.reference, k.key, k.level, k.ignore_limits, k.is_private_key, k.ip_addresses, k.date_created, u.username, u.email
      FROM aura_api_keys k
      LEFT JOIN aura_users u ON u.id = k.user_id
      ORDER BY k.id DESC
    `);

    res.json({
      status: true,
      data: rows.map(r => ({
        id: r.id,
        user_id: r.user_id,
        username: r.username || 'System Admin',
        reference: r.reference || 'Integration Token',
        key: r.key,
        level: r.level || 1,
        ignore_limits: Boolean(r.ignore_limits),
        is_private_key: Boolean(r.is_private_key),
        ip_addresses: r.ip_addresses || '0.0.0.0/0',
        date_created: r.date_created ? new Date(r.date_created * 1000).toISOString() : new Date().toISOString()
      }))
    });
  } catch (err) {
    logError('settingsMaster.controller.getApiKeys', err, res);
  }
};

exports.createApiKey = async (req, res) => {
  try {
    const { reference, level = 1, ignore_limits = 0, is_private_key = 0, ip_addresses = '' } = req.body;
    const generatedKey = 'aura_' + crypto.randomBytes(16).toString('hex');
    const nowUnix = Math.floor(Date.now() / 1000);

    const [result] = await db.query(
      `INSERT INTO aura_api_keys (user_id, reference, \`key\`, level, ignore_limits, is_private_key, ip_addresses, date_created)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [1, reference || 'External Integration', generatedKey, Number(level), ignore_limits ? 1 : 0, is_private_key ? 1 : 0, ip_addresses, nowUnix]
    );

    res.json({
      status: true,
      message: 'API Key generated successfully',
      data: {
        id: result.insertId,
        reference,
        key: generatedKey,
        level,
        date_created: new Date().toISOString()
      }
    });
  } catch (err) {
    logError('settingsMaster.controller.createApiKey', err, res);
  }
};

exports.deleteApiKey = async (req, res) => {
  try {
    const { id } = req.params;
    await db.query('DELETE FROM aura_api_keys WHERE id = ?', [id]);
    res.json({ status: true, message: 'API Key revoked successfully' });
  } catch (err) {
    logError('settingsMaster.controller.deleteApiKey', err, res);
  }
};

// ============================================================================
// 5. TELEGRAM BOT SETTINGS
// ============================================================================
exports.getTelegramSettings = async (req, res) => {
  try {
    const [shopRows] = await db.query('SELECT setting_id, site_name, owner_telegram_username, owner_telegram_phone, telegram_bot_token, telegram_chat_id FROM aura_settings WHERE setting_id = 1 LIMIT 1');
    const row = shopRows[0] || {};

    res.json({
      status: true,
      data: {
        site_name: row.site_name || 'AURA ERP',
        owner_telegram_username: row.owner_telegram_username || '@AuraOwner',
        owner_telegram_phone: row.owner_telegram_phone || '+855 12 345 678',
        telegram_bot_username: '@AuraSupplyOrderBot',
        telegram_bot_token: row.telegram_bot_token ? `${row.telegram_bot_token.slice(0, 6)}...` : '',
        telegram_chat_id: row.telegram_chat_id || '',
        webhook_status: 'Active',
        last_synced: new Date().toISOString()
      }
    });
  } catch (err) {
    logError('settingsMaster.controller.getTelegramSettings', err, res);
  }
};

exports.updateTelegramSettings = async (req, res) => {
  try {
    const { owner_telegram_username, owner_telegram_phone, telegram_bot_token, telegram_chat_id } = req.body;

    // Check existing columns
    const [cols] = await db.query('DESCRIBE aura_settings');
    const colSet = new Set(cols.map(c => c.Field));

    const fields = [];
    const vals = [];

    if (colSet.has('owner_telegram_username')) {
      fields.push('owner_telegram_username = ?');
      vals.push(owner_telegram_username);
    }
    if (colSet.has('owner_telegram_phone')) {
      fields.push('owner_telegram_phone = ?');
      vals.push(owner_telegram_phone);
    }
    if (colSet.has('telegram_bot_token') && telegram_bot_token && !telegram_bot_token.includes('...')) {
      fields.push('telegram_bot_token = ?');
      vals.push(telegram_bot_token);
    }
    if (colSet.has('telegram_chat_id')) {
      fields.push('telegram_chat_id = ?');
      vals.push(telegram_chat_id);
    }

    if (fields.length > 0) {
      await db.query(`UPDATE aura_settings SET ${fields.join(', ')} WHERE setting_id = 1`, vals);
    }

    res.json({
      status: true,
      message: 'Telegram settings updated successfully'
    });
  } catch (err) {
    logError('settingsMaster.controller.updateTelegramSettings', err, res);
  }
};
