const db = require('../../config/utill/connection');
const { logError } = require('../../config/utill/logErr');
const https = require('https');

/**
 * Controller for comprehensive Currency & Exchange Rate Management
 * Based on cdp standard architecture + Cambodia Ministry of Economy and Finance (MEF) Realtime API:
 * - Base/Default Currency stored in aura_settings.default_currency (rate = 1.000000)
 * - All secondary currencies store exchange rate relative to the base currency
 * - Mathematical precision with DECIMAL(18,6)
 * - Safe rebasing when default currency is switched
 * - Official MEF API Auto Exchange Rate synchronization: https://data.mef.gov.kh/api/v1/realtime-api/exchange-rate
 */

// Helper to fetch current default currency code from aura_settings
async function getDefaultCurrencyCode() {
  try {
    const [rows] = await db.query('SELECT default_currency FROM aura_settings WHERE setting_id = 1 LIMIT 1');
    return rows[0]?.default_currency || 'USD';
  } catch (_) {
    return 'USD';
  }
}

/**
 * Fetch official exchange rate data from Cambodia MEF API
 */
function fetchMefData(currencyId = '') {
  return new Promise((resolve, reject) => {
    const url = currencyId
      ? `https://data.mef.gov.kh/api/v1/realtime-api/exchange-rate?currency_id=${encodeURIComponent(currencyId)}`
      : 'https://data.mef.gov.kh/api/v1/realtime-api/exchange-rate';

    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': 'AuraSupply-ERP/1.0',
          Accept: 'application/json',
        },
        timeout: 10000,
      },
      (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          return reject(new Error(`MEF API returned HTTP status ${res.statusCode}`));
        }
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(raw);
            resolve(parsed);
          } catch (err) {
            reject(new Error(`Failed to parse MEF API response: ${err.message}`));
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('MEF API request timed out (10 seconds)'));
    });

    req.on('error', (err) => reject(err));
  });
}

/**
 * Compute the exchange rate of targetCode relative to baseCode using MEF API items
 */
function computeMefRelativeRate(targetCode, baseCode, mefItems) {
  const cleanTarget = (targetCode === 'BAHT' ? 'THB' : targetCode).toUpperCase();
  const cleanBase = (baseCode === 'BAHT' ? 'THB' : baseCode).toUpperCase();

  if (cleanTarget === cleanBase) return 1.0;

  // Build lookup map from MEF items
  const mefMap = {};
  for (const item of mefItems) {
    if (item.currency_id) {
      mefMap[item.currency_id.toUpperCase()] = item;
    }
  }

  const getKhrPerUnit = (code) => {
    if (code === 'KHR') return 1.0;
    const it = mefMap[code];
    if (!it) return null;
    const unit = parseFloat(it.unit) || 1;
    const avg = parseFloat(it.average) || 0;
    return unit > 0 ? avg / unit : null;
  };

  const baseKhrValue = getKhrPerUnit(cleanBase);
  const targetKhrValue = getKhrPerUnit(cleanTarget);

  if (!baseKhrValue || !targetKhrValue) return null;

  // Rate of target relative to base: 1 base unit = (baseKhrValue / targetKhrValue) target units
  return parseFloat((baseKhrValue / targetKhrValue).toFixed(6));
}

/**
 * GET /api/admin/currencies
 * List all currencies with their rates, inverse rates, default indicator, and formatted preview
 */
exports.getCurrencies = async (req, res) => {
  try {
    const defaultCurrency = await getDefaultCurrencyCode();
    const [rows] = await db.query(
      'SELECT id, code, name, rate, auto_update, symbol, day FROM aura_currencies ORDER BY (CASE WHEN code = ? THEN 0 ELSE 1 END), id ASC',
      [defaultCurrency]
    );

    const formatted = rows.map((cur) => {
      const numRate = parseFloat(cur.rate) || 1;
      const inverseRate = numRate > 0 ? parseFloat((1 / numRate).toFixed(6)) : 0;
      const isDefault = cur.code.toUpperCase() === defaultCurrency.toUpperCase();
      const symbol = cur.symbol || cur.code;

      return {
        ...cur,
        code: cur.code.toUpperCase(),
        rate: numRate,
        inverse_rate: inverseRate,
        is_default: isDefault,
        symbol,
        sample_display: isDefault ? `${symbol} 100.00` : `${symbol} ${(100 * numRate).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      };
    });

    return res.json({
      status: true,
      success: true,
      default_currency: defaultCurrency,
      data: formatted,
      currencies: formatted,
    });
  } catch (err) {
    logError('currencies.controller.getCurrencies', err, res);
  }
};

/**
 * GET /api/admin/currencies/:id
 */
exports.getCurrencyById = async (req, res) => {
  try {
    const { id } = req.params;
    const defaultCurrency = await getDefaultCurrencyCode();
    const [rows] = await db.query('SELECT * FROM aura_currencies WHERE id = ? LIMIT 1', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ status: false, message: 'Currency not found' });
    }
    const cur = rows[0];
    const numRate = parseFloat(cur.rate) || 1;

    return res.json({
      status: true,
      data: {
        ...cur,
        code: cur.code.toUpperCase(),
        rate: numRate,
        inverse_rate: numRate > 0 ? parseFloat((1 / numRate).toFixed(6)) : 0,
        is_default: cur.code.toUpperCase() === defaultCurrency.toUpperCase(),
      },
    });
  } catch (err) {
    logError('currencies.controller.getCurrencyById', err, res);
  }
};

/**
 * POST /api/admin/currencies
 * Add a new currency
 */
exports.addCurrency = async (req, res) => {
  try {
    const { code, name, rate, symbol, auto_update = 0 } = req.body;

    if (!code || !name) {
      return res.status(400).json({ status: false, message: 'Currency code and name are required' });
    }

    const cleanCode = code.trim().toUpperCase();
    const numRate = parseFloat(rate);
    if (isNaN(numRate) || numRate <= 0) {
      return res.status(400).json({ status: false, message: 'Exchange rate must be a positive number' });
    }

    // Check unique code
    const [existing] = await db.query('SELECT id FROM aura_currencies WHERE code = ? LIMIT 1', [cleanCode]);
    if (existing.length > 0) {
      return res.status(400).json({ status: false, message: `Currency code ${cleanCode} already exists` });
    }

    const [result] = await db.query(
      'INSERT INTO aura_currencies (code, name, rate, auto_update, symbol, day) VALUES (?, ?, ?, ?, ?, NOW())',
      [cleanCode, name.trim(), numRate, auto_update ? 1 : 0, symbol ? symbol.trim() : cleanCode]
    );

    return res.json({
      status: true,
      message: 'Currency created successfully',
      data: {
        id: result.insertId,
        code: cleanCode,
        name: name.trim(),
        rate: numRate,
        symbol: symbol ? symbol.trim() : cleanCode,
      },
    });
  } catch (err) {
    logError('currencies.controller.addCurrency', err, res);
  }
};

/**
 * PUT /api/admin/currencies/:id
 * Edit currency code, name, rate, or symbol
 */
exports.updateCurrency = async (req, res) => {
  try {
    const { id } = req.params;
    const { code, name, rate, symbol, auto_update = 0 } = req.body;

    const [existing] = await db.query('SELECT * FROM aura_currencies WHERE id = ? LIMIT 1', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ status: false, message: 'Currency not found' });
    }

    const cur = existing[0];
    const defaultCurrency = await getDefaultCurrencyCode();
    const isDefault = cur.code.toUpperCase() === defaultCurrency.toUpperCase();

    const cleanCode = code ? code.trim().toUpperCase() : cur.code;
    let numRate = rate !== undefined ? parseFloat(rate) : parseFloat(cur.rate);

    if (isNaN(numRate) || numRate <= 0) {
      return res.status(400).json({ status: false, message: 'Exchange rate must be a positive number' });
    }

    // Base currency rate MUST remain exactly 1.000000
    if (isDefault) {
      numRate = 1.0;
    }

    // If code changed, check uniqueness
    if (cleanCode !== cur.code) {
      const [dup] = await db.query('SELECT id FROM aura_currencies WHERE code = ? AND id != ? LIMIT 1', [cleanCode, id]);
      if (dup.length > 0) {
        return res.status(400).json({ status: false, message: `Currency code ${cleanCode} is already in use` });
      }
    }

    await db.query(
      'UPDATE aura_currencies SET code = ?, name = ?, rate = ?, symbol = ?, auto_update = ?, day = NOW() WHERE id = ?',
      [cleanCode, name ? name.trim() : cur.name, numRate, symbol ? symbol.trim() : cur.symbol, auto_update ? 1 : 0, id]
    );

    // If currency is KHR, synchronize exchange_rate_khr in theme settings
    if (cleanCode === 'KHR' && defaultCurrency === 'USD') {
      try {
        await db.query(
          "INSERT INTO aura_theme_settings (biller_id, setting_key, setting_value) VALUES (1, 'exchange_rate_khr', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
          [String(numRate)]
        );
      } catch (_) {}
    }

    return res.json({
      status: true,
      message: 'Currency updated successfully',
      data: {
        id: Number(id),
        code: cleanCode,
        name: name ? name.trim() : cur.name,
        rate: numRate,
        symbol: symbol ? symbol.trim() : cur.symbol,
        is_default: isDefault,
      },
    });
  } catch (err) {
    logError('currencies.controller.updateCurrency', err, res);
  }
};

/**
 * DELETE /api/admin/currencies/:id
 * Delete currency (guarded against default currency)
 */
exports.deleteCurrency = async (req, res) => {
  try {
    const { id } = req.params;
    const [existing] = await db.query('SELECT * FROM aura_currencies WHERE id = ? LIMIT 1', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ status: false, message: 'Currency not found' });
    }

    const cur = existing[0];
    const defaultCurrency = await getDefaultCurrencyCode();
    if (cur.code.toUpperCase() === defaultCurrency.toUpperCase()) {
      return res.status(400).json({
        status: false,
        message: `Cannot delete '${cur.code}' because it is currently the active base/default currency. Please set another currency as default first.`,
      });
    }

    await db.query('DELETE FROM aura_currencies WHERE id = ?', [id]);

    return res.json({
      status: true,
      message: `Currency '${cur.code}' deleted successfully`,
    });
  } catch (err) {
    logError('currencies.controller.deleteCurrency', err, res);
  }
};

/**
 * POST /api/admin/currencies/set-default
 * Mathematically rebase all exchange rates when switching default base currency!
 * Formula:
 * New Base Currency rate becomes 1.000000
 * All other currency rates: new_rate = old_rate / R_new_base
 */
exports.setDefaultCurrency = async (req, res) => {
  try {
    const { code } = req.body;
    if (!code) {
      return res.status(400).json({ status: false, message: 'Target currency code is required' });
    }

    const targetCode = code.trim().toUpperCase();
    const [curRows] = await db.query('SELECT * FROM aura_currencies');
    const targetCurrency = curRows.find((c) => c.code.toUpperCase() === targetCode);

    if (!targetCurrency) {
      return res.status(404).json({ status: false, message: `Currency ${targetCode} not found in database` });
    }

    const rNewBase = parseFloat(targetCurrency.rate);
    if (!rNewBase || rNewBase <= 0) {
      return res.status(400).json({ status: false, message: 'Target currency has an invalid exchange rate' });
    }

    // Rebase each currency in database
    for (const cur of curRows) {
      const oldRate = parseFloat(cur.rate) || 1;
      let newRate;

      if (cur.code.toUpperCase() === targetCode) {
        newRate = 1.0;
      } else {
        // new_rate = old_rate / rNewBase
        newRate = parseFloat((oldRate / rNewBase).toFixed(6));
      }

      await db.query('UPDATE aura_currencies SET rate = ?, day = NOW() WHERE id = ?', [newRate, cur.id]);
    }

    // Update aura_settings.default_currency
    await db.query('UPDATE aura_settings SET default_currency = ? WHERE setting_id = 1', [targetCode]);

    // Update aura_theme_settings.currency_default
    try {
      await db.query(
        "INSERT INTO aura_theme_settings (biller_id, setting_key, setting_value) VALUES (1, 'currency_default', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
        [targetCode]
      );
    } catch (_) {}

    return res.json({
      status: true,
      message: `Base currency successfully switched to ${targetCode}. All exchange rates have been mathematically rebased.`,
      default_currency: targetCode,
    });
  } catch (err) {
    logError('currencies.controller.setDefaultCurrency', err, res);
  }
};

/**
 * POST /api/admin/currencies/convert
 * Universal server-side currency conversion calculator
 * Supports cash rounding for KHR (nearest 100 Riels)
 */
exports.convert = async (req, res) => {
  try {
    const { amount, from, to, round_khr = true } = req.body;
    const numAmount = parseFloat(amount);

    if (isNaN(numAmount)) {
      return res.status(400).json({ status: false, message: 'Valid numeric amount is required' });
    }

    const fromCode = (from || 'USD').toUpperCase();
    const toCode = (to || 'KHR').toUpperCase();

    const [rows] = await db.query('SELECT code, rate, symbol FROM aura_currencies');
    const fromCur = rows.find((c) => c.code.toUpperCase() === fromCode);
    const toCur = rows.find((c) => c.code.toUpperCase() === toCode);

    if (!fromCur || !toCur) {
      return res.status(404).json({ status: false, message: 'One or both currency codes not found' });
    }

    const fromRate = parseFloat(fromCur.rate) || 1;
    const toRate = parseFloat(toCur.rate) || 1;

    // Convert: amount_in_base = amount / from_rate; converted = amount_in_base * to_rate
    const amountInBase = numAmount / fromRate;
    let convertedAmount = amountInBase * toRate;

    // Standard cash rounding for KHR to nearest 100 Riels
    if (toCode === 'KHR' && round_khr) {
      convertedAmount = Math.round(convertedAmount / 100) * 100;
    } else {
      convertedAmount = parseFloat(convertedAmount.toFixed(4));
    }

    return res.json({
      status: true,
      data: {
        original: {
          amount: numAmount,
          currency: fromCode,
          symbol: fromCur.symbol,
        },
        converted: {
          amount: convertedAmount,
          currency: toCode,
          symbol: toCur.symbol,
        },
        rate: parseFloat((toRate / fromRate).toFixed(6)),
      },
    });
  } catch (err) {
    logError('currencies.controller.convert', err, res);
  }
};

/**
 * PATCH /api/admin/currencies/:id/auto-update
 * Toggle auto exchange rate via Cambodia MEF API for a specific currency row
 * If set to 1 (checked), immediately syncs with latest MEF rate!
 */
exports.toggleAutoUpdate = async (req, res) => {
  try {
    const { id } = req.params;
    const { auto_update } = req.body;
    const isAuto = auto_update === true || Number(auto_update) === 1 ? 1 : 0;

    const [rows] = await db.query('SELECT * FROM aura_currencies WHERE id = ? LIMIT 1', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ status: false, message: 'Currency not found' });
    }

    const cur = rows[0];
    const defaultCurrency = await getDefaultCurrencyCode();
    const isDefault = cur.code.toUpperCase() === defaultCurrency.toUpperCase();

    let newRate = parseFloat(cur.rate);
    let validDate = cur.day;
    let mefMessage = '';

    // If turned ON, attempt to fetch live MEF rate immediately
    if (isAuto && !isDefault) {
      try {
        const mefRes = await fetchMefData();
        const mefItems = Array.isArray(mefRes?.data) ? mefRes.data : [];
        if (mefItems.length > 0) {
          validDate = mefItems[0]?.valid_date || new Date().toISOString().slice(0, 10);
          const computed = computeMefRelativeRate(cur.code, defaultCurrency, mefItems);
          if (computed && computed > 0) {
            newRate = computed;
            mefMessage = ` (Updated to ${newRate} via MEF API valid for ${validDate})`;
          }
        }
      } catch (mefErr) {
        console.warn('[MEF Sync Notice]', mefErr.message);
        mefMessage = ' (MEF API currently unreachable; keeping existing rate)';
      }
    }

    await db.query(
      'UPDATE aura_currencies SET auto_update = ?, rate = ?, day = ? WHERE id = ?',
      [isAuto, newRate, validDate, id]
    );

    // If KHR and base is USD, synchronize theme settings
    if (cur.code.toUpperCase() === 'KHR' && defaultCurrency === 'USD') {
      try {
        await db.query(
          "INSERT INTO aura_theme_settings (biller_id, setting_key, setting_value) VALUES (1, 'exchange_rate_khr', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
          [String(newRate)]
        );
      } catch (_) {}
    }

    return res.json({
      status: true,
      message: isAuto
        ? `Auto Exchange Rate enabled for ${cur.code}${mefMessage}`
        : `Manual Exchange Rate mode activated for ${cur.code}`,
      data: {
        id: Number(id),
        code: cur.code,
        auto_update: isAuto,
        rate: newRate,
        day: validDate,
      },
    });
  } catch (err) {
    logError('currencies.controller.toggleAutoUpdate', err, res);
  }
};

/**
 * POST /api/admin/currencies/sync-mef
 * Synchronize all currencies that have auto_update = 1 using Cambodia MEF Realtime API
 */
exports.syncAllMefCurrencies = async (req, res) => {
  try {
    const defaultCurrency = await getDefaultCurrencyCode();
    const mefRes = await fetchMefData();
    const mefItems = Array.isArray(mefRes?.data) ? mefRes.data : [];

    if (mefItems.length === 0) {
      return res.status(502).json({
        status: false,
        message: 'Could not retrieve exchange rates from Cambodia MEF API',
      });
    }

    const validDate = mefItems[0]?.valid_date || new Date().toISOString().slice(0, 10);
    const [autoCurrencies] = await db.query(
      'SELECT id, code, name, rate FROM aura_currencies WHERE auto_update = 1'
    );

    const updatedList = [];

    for (const cur of autoCurrencies) {
      const isDefault = cur.code.toUpperCase() === defaultCurrency.toUpperCase();
      let targetRate = 1.0;

      if (!isDefault) {
        const computed = computeMefRelativeRate(cur.code, defaultCurrency, mefItems);
        if (computed && computed > 0) {
          targetRate = computed;
        } else {
          targetRate = parseFloat(cur.rate);
        }
      }

      await db.query('UPDATE aura_currencies SET rate = ?, day = ? WHERE id = ?', [targetRate, validDate, cur.id]);

      updatedList.push({
        id: cur.id,
        code: cur.code,
        name: cur.name,
        old_rate: parseFloat(cur.rate),
        new_rate: targetRate,
      });

      // Synchronize KHR rate if applicable
      if (cur.code.toUpperCase() === 'KHR' && defaultCurrency === 'USD') {
        try {
          await db.query(
            "INSERT INTO aura_theme_settings (biller_id, setting_key, setting_value) VALUES (1, 'exchange_rate_khr', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
            [String(targetRate)]
          );
        } catch (_) {}
      }
    }

    return res.json({
      status: true,
      message: `Successfully synchronized ${updatedList.length} currencies from Cambodia MEF API (Valid: ${validDate})`,
      valid_date: validDate,
      source: 'https://data.mef.gov.kh/api/v1/realtime-api/exchange-rate',
      synced_count: updatedList.length,
      data: updatedList,
    });
  } catch (err) {
    logError('currencies.controller.syncAllMefCurrencies', err, res);
  }
};

/**
 * POST /api/admin/currencies/:id/sync-mef
 * Synchronize a single specific currency from MEF API on demand
 */
exports.syncSingleMefCurrency = async (req, res) => {
  try {
    const { id } = req.params;
    const defaultCurrency = await getDefaultCurrencyCode();

    const [rows] = await db.query('SELECT * FROM aura_currencies WHERE id = ? LIMIT 1', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ status: false, message: 'Currency not found' });
    }

    const cur = rows[0];
    const isDefault = cur.code.toUpperCase() === defaultCurrency.toUpperCase();

    if (isDefault) {
      return res.json({
        status: true,
        message: `${cur.code} is the Base Currency (Rate = 1.000000)`,
        data: { id: cur.id, code: cur.code, rate: 1.0 },
      });
    }

    const mefRes = await fetchMefData();
    const mefItems = Array.isArray(mefRes?.data) ? mefRes.data : [];
    const validDate = mefItems[0]?.valid_date || new Date().toISOString().slice(0, 10);
    const computed = computeMefRelativeRate(cur.code, defaultCurrency, mefItems);

    if (!computed || computed <= 0) {
      return res.status(400).json({
        status: false,
        message: `Exchange rate for ${cur.code} was not found in MEF API payload`,
      });
    }

    await db.query('UPDATE aura_currencies SET rate = ?, day = ? WHERE id = ?', [computed, validDate, id]);

    if (cur.code.toUpperCase() === 'KHR' && defaultCurrency === 'USD') {
      try {
        await db.query(
          "INSERT INTO aura_theme_settings (biller_id, setting_key, setting_value) VALUES (1, 'exchange_rate_khr', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
          [String(computed)]
        );
      } catch (_) {}
    }

    return res.json({
      status: true,
      message: `Successfully updated ${cur.code} to ${computed} from MEF API (Valid: ${validDate})`,
      valid_date: validDate,
      data: {
        id: cur.id,
        code: cur.code,
        rate: computed,
        day: validDate,
      },
    });
  } catch (err) {
    logError('currencies.controller.syncSingleMefCurrency', err, res);
  }
};

/**
 * GET /api/admin/currencies/mef-rates
 * Returns live raw exchange rate data directly from Cambodia MEF API
 */
exports.getMefRates = async (req, res) => {
  try {
    const mefRes = await fetchMefData();
    return res.json({
      status: true,
      source: 'https://data.mef.gov.kh/api/v1/realtime-api/exchange-rate',
      valid_date: mefRes?.data?.[0]?.valid_date || null,
      data: mefRes?.data || [],
    });
  } catch (err) {
    logError('currencies.controller.getMefRates', err, res);
  }
};
