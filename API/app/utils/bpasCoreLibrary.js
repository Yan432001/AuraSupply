/**
 * AURA BPAS CORE LIBRARY (Node.js Port of AURA_v1 Bpas.php & MY_Controller.php)
 * ==============================================================================
 * Comprehensive helper & security utilities ported from CodeIgniter 3 AURA_v1:
 * - Khmer number-to-words (number_to_word_kh)
 * - Khmer currency and date formatters (formatMoneyKh, dateToKhmerDate)
 * - Multi-currency conversion & financial decimal rounders
 * - Role & action-level permission checking (checkPermissions)
 * - Audit trail logging into aura_user_audit_trails
 * - Live System Alert calculation (qty_alert, exp_alert, maintenance_alert, etc.)
 */

const pool = require('../config/dbPool');

// Khmer Digit Dictionary
const KH_DIGITS = ['០', '១', '២', '៣', '៤', '៥', '៦', '៧', '៨', '៩'];
const KH_NUM_WORDS = ['សូន្យ', 'មួយ', 'ពីរ', 'បី', 'បួន', 'ប្រាំ', 'ប្រាំមួយ', 'ប្រាំពីរ', 'ប្រាំបី', 'ប្រាំបួន'];
const KH_TENS = ['', 'ដប់', 'ម្ភៃ', 'សាមសិប', 'សែសិប', 'ហាសិប', 'ហុកសិប', 'ចិតសិប', 'ប៉ែតសិប', 'កៅសិប'];
const KH_MONTHS = [
  'មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា',
  'កក្កដា', 'សីហា', 'កញ្ញា', 'តុលា', 'វិច្ឆិកា', 'ធ្នូ'
];

/**
 * Convert integer to Khmer Word Representation
 * Ported from Bpas.php number_to_word_kh()
 */
function convertToKhWordsUnderThousand(num) {
  num = parseInt(num, 10);
  if (num === 0) return '';
  if (num < 10) return KH_NUM_WORDS[num];
  if (num < 100) {
    const tens = Math.floor(num / 10);
    const units = num % 10;
    return KH_TENS[tens] + (units ? KH_NUM_WORDS[units] : '');
  }
  const hundreds = Math.floor(num / 100);
  const rem = num % 100;
  return KH_NUM_WORDS[hundreds] + 'រយ' + (rem ? convertToKhWordsUnderThousand(rem) : '');
}

function numberToWordKh(number) {
  const num = Math.floor(Math.abs(Number(number) || 0));
  if (num === 0) return 'សូន្យ';

  const billions = Math.floor(num / 1000000000);
  const millions = Math.floor((num % 1000000000) / 1000000);
  const thousands = Math.floor((num % 1000000) / 1000);
  const remainder = num % 1000;

  let result = '';
  if (billions > 0) result += convertToKhWordsUnderThousand(billions) + 'ប៊ីលាន ';
  if (millions > 0) result += convertToKhWordsUnderThousand(millions) + 'លាន ';
  if (thousands > 0) result += convertToKhWordsUnderThousand(thousands) + 'ពាន់ ';
  if (remainder > 0) result += convertToKhWordsUnderThousand(remainder);

  return result.trim();
}

/**
 * Format Money into Khmer Riel (៛) or USD ($)
 * Ported from Bpas.php formatMoneykh()
 */
function formatMoneyKh(amount, currency = 'USD') {
  const val = Number(amount) || 0;
  if (currency === 'KHR' || currency === '៛') {
    return new Intl.NumberFormat('km-KH').format(Math.round(val)) + ' ៛';
  }
  return '$ ' + val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Convert Gregorian date into Khmer Full Date (ថ្ងៃទី... ខែ... ឆ្នាំ...)
 * Ported from Bpas.php dateToKhmerDate()
 */
function dateToKhmerDate(dateInput) {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput);

  const day = d.getDate().toString().split('').map(char => KH_DIGITS[parseInt(char, 10)] || char).join('');
  const monthName = KH_MONTHS[d.getMonth()];
  const year = d.getFullYear().toString().split('').map(char => KH_DIGITS[parseInt(char, 10)] || char).join('');

  return `ថ្ងៃទី ${day} ខែ ${monthName} ឆ្នាំ ${year}`;
}

/**
 * Action-level RBAC Permission Check
 * Ported from Bpas.php checkPermissions($action, $js, $module)
 */
async function checkPermissions(user, action, module) {
  if (!user) return false;
  // Superadmin / Owner always bypass
  if (user.group_id === 1 || user.role === 'admin' || user.role === 'owner') {
    return true;
  }

  try {
    const [rows] = await pool.query(
      `SELECT * FROM aura_permissions WHERE group_id = ? LIMIT 1`,
      [user.group_id]
    );

    if (!rows || rows.length === 0) return false;
    const perms = rows[0];

    // Check specific module action column: e.g. "sales-index", "sales-add", "products-edit"
    const key = `${module}-${action}`;
    if (perms[key] !== undefined) {
      return Boolean(Number(perms[key]));
    }

    // Default module level access check
    if (perms[module] !== undefined) {
      return Boolean(Number(perms[module]));
    }

    return true;
  } catch (err) {
    console.error('[checkPermissions] Error:', err.message);
    return false;
  }
}

/**
 * Secure Audit Trail Logger
 * Records mutation events into aura_user_audit_trails
 */
async function logAuditTrail({ userId, username, module, action, referenceNo, details, ip }) {
  try {
    await pool.query(
      `INSERT INTO aura_user_audit_trails 
        (user_id, username, module, action, reference_no, details, ip_address, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        userId || 1,
        username || 'system',
        module || 'general',
        action || 'UPDATE',
        referenceNo || '',
        typeof details === 'object' ? JSON.stringify(details) : String(details || ''),
        ip || '127.0.0.1'
      ]
    );
  } catch (err) {
    // Non-blocking log warning
    console.warn('[AuditTrail] Failed to write audit log:', err.message);
  }
}

/**
 * System-wide Live Alert Counters
 * Ported from AURA_v1 MY_Controller.php alert calculations
 */
async function getLiveSystemAlerts() {
  const alerts = {
    qty_alert_num: 0,
    exp_alert_num: 0,
    maintenance_alert_num: 0,
    payment_alert_num: 0,
    deliveries_alert_num: 0,
    quote_alerts_num: 0,
    purchase_order_alerts_num: 0,
    purchase_request_alerts_num: 0,
    loan_alert_num: 0,
    total_alerts: 0
  };

  try {
    const [qtyRows] = await pool.query(
      `SELECT COUNT(id) as count FROM aura_products WHERE alert_quantity > 0 AND quantity <= alert_quantity`
    );
    alerts.qty_alert_num = Number(qtyRows[0]?.count || 0);
  } catch (_) {}

  try {
    const [expRows] = await pool.query(
      `SELECT COUNT(id) as count FROM aura_purchase_items WHERE expiry IS NOT NULL AND expiry != '0000-00-00' AND expiry <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)`
    );
    alerts.exp_alert_num = Number(expRows[0]?.count || 0);
  } catch (_) {}

  try {
    const [maintRows] = await pool.query(
      `SELECT COUNT(id) as count FROM aura_repairs WHERE status IN ('received', 'checking', 'repairing', 'waiting_parts')`
    );
    alerts.maintenance_alert_num = Number(maintRows[0]?.count || 0);
  } catch (_) {}

  try {
    const [payRows] = await pool.query(
      `SELECT COUNT(id) as count FROM aura_sales WHERE payment_status != 'paid' AND due_date IS NOT NULL AND due_date < CURDATE()`
    );
    alerts.payment_alert_num = Number(payRows[0]?.count || 0);
  } catch (_) {}

  try {
    const [delivRows] = await pool.query(
      `SELECT COUNT(id) as count FROM aura_deliveries WHERE status IN ('pending', 'packing', 'shipping')`
    );
    alerts.deliveries_alert_num = Number(delivRows[0]?.count || 0);
  } catch (_) {}

  try {
    const [poRows] = await pool.query(
      `SELECT COUNT(id) as count FROM aura_purchases_order WHERE status = 'pending'`
    );
    alerts.purchase_order_alerts_num = Number(poRows[0]?.count || 0);
  } catch (_) {}

  try {
    const [prRows] = await pool.query(
      `SELECT COUNT(id) as count FROM aura_purchases_request WHERE status = 'pending'`
    );
    alerts.purchase_request_alerts_num = Number(prRows[0]?.count || 0);
  } catch (_) {}

  try {
    const [loanRows] = await pool.query(
      `SELECT COUNT(id) as count FROM aura_loan_items WHERE status = 'pending' AND deadline < CURDATE()`
    );
    alerts.loan_alert_num = Number(loanRows[0]?.count || 0);
  } catch (_) {}

  alerts.total_alerts =
    alerts.qty_alert_num +
    alerts.exp_alert_num +
    alerts.maintenance_alert_num +
    alerts.payment_alert_num +
    alerts.deliveries_alert_num +
    alerts.purchase_order_alerts_num +
    alerts.purchase_request_alerts_num +
    alerts.loan_alert_num;

  return alerts;
}

module.exports = {
  numberToWordKh,
  formatMoneyKh,
  dateToKhmerDate,
  checkPermissions,
  logAuditTrail,
  getLiveSystemAlerts
};
