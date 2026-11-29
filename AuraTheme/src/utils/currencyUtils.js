/**
 * ============================================================================
 * UNIVERSAL CURRENCY & EXCHANGE RATE MATHEMATICAL ENGINE
 * ============================================================================
 * Production-grade currency conversion, formatting, dual-currency calculation,
 * and POS tendered-payment change calculation matching the cdp standard architecture.
 */

export const FALLBACK_CURRENCIES = [
  { id: 1, code: 'USD', name: 'US Dollar', rate: 1.0, symbol: '$', is_default: true },
  { id: 2, code: 'KHR', name: 'Cambodian Riel', rate: 4100.0, symbol: '៛', is_default: false },
  { id: 3, code: 'THB', name: 'Thai Baht', rate: 36.0, symbol: '฿', is_default: false },
  { id: 4, code: 'EUR', name: 'Euro', rate: 0.92, symbol: '€', is_default: false },
  { id: 5, code: 'CNY', name: 'Chinese Yuan', rate: 7.23, symbol: '¥', is_default: false },
];

/**
 * Standard decimal precision by currency
 */
export const CURRENCY_DECIMALS = {
  USD: 2,
  KHR: 0,
  THB: 2,
  BAHT: 2,
  EUR: 2,
  GBP: 2,
  JPY: 0,
  CNY: 2,
  VND: 0,
};

/**
 * Get currency symbol by code
 */
export function getCurrencySymbol(code, currencies = []) {
  if (!code) return '$';
  const clean = String(code).trim().toUpperCase();
  const found = currencies.find((c) => c.code?.toUpperCase() === clean);
  if (found?.symbol) return found.symbol;
  if (clean === 'USD') return '$';
  if (clean === 'KHR') return '៛';
  if (clean === 'THB' || clean === 'BAHT') return '฿';
  if (clean === 'EUR') return '€';
  if (clean === 'CNY') return '¥';
  if (clean === 'VND') return '₫';
  return clean;
}

/**
 * Convert any amount from one currency to another using exchange rates
 *
 * @param {number|string} amount Amount to convert
 * @param {string} fromCode Source currency code (e.g. 'USD')
 * @param {string} toCode Target currency code (e.g. 'KHR')
 * @param {Array} currencies List of currencies with rates relative to base
 * @param {boolean} roundKhr Whether to round KHR cash to nearest 100 Riels (default true)
 * @returns {number} Converted amount
 */
export function convertCurrency(amount, fromCode = 'USD', toCode = 'KHR', currencies = [], roundKhr = false) {
  const num = parseFloat(amount) || 0;
  if (num === 0) return 0;

  const from = String(fromCode).trim().toUpperCase();
  const to = String(toCode).trim().toUpperCase();
  if (from === to) return num;

  const pool = currencies.length > 0 ? currencies : FALLBACK_CURRENCIES;
  const fromObj = pool.find((c) => c.code?.toUpperCase() === from);
  const toObj = pool.find((c) => c.code?.toUpperCase() === to);

  const fromRate = fromObj ? parseFloat(fromObj.rate) || 1 : (from === 'KHR' ? 4100 : 1);
  const toRate = toObj ? parseFloat(toObj.rate) || 1 : (to === 'KHR' ? 4100 : 1);

  // Conversion: amount_in_base = amount / from_rate; converted = amount_in_base * to_rate
  const amountInBase = num / fromRate;
  let converted = amountInBase * toRate;

  if ((to === 'KHR' || to === 'RIEL') && roundKhr) {
    converted = Math.round(converted / 100) * 100;
  }

  return converted;
}

/**
 * Round Cambodian Riel cash transactions to nearest 100 Riels
 */
export function roundKhrCash(amount) {
  const num = parseFloat(amount) || 0;
  return Math.round(num / 100) * 100;
}

/**
 * Format currency with symbol, thousands separators, and appropriate decimals
 *
 * @param {number|string} amount
 * @param {string} code Currency code ('USD', 'KHR', 'THB')
 * @param {object} options { showSymbol: true, decimals: null, symbolPosition: 'prefix'|'suffix' }
 * @returns {string} Formatted string, e.g. "$12.50" or "51,250 ៛"
 */
export function formatCurrency(amount, code = 'USD', options = {}) {
  const num = parseFloat(amount) || 0;
  const cleanCode = String(code || 'USD').trim().toUpperCase();
  const decimals = options.decimals !== undefined && options.decimals !== null
    ? options.decimals
    : (CURRENCY_DECIMALS[cleanCode] !== undefined ? CURRENCY_DECIMALS[cleanCode] : 2);

  const formattedNum = num.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  if (options.showSymbol === false) {
    return formattedNum;
  }

  const symbol = getCurrencySymbol(cleanCode, options.currencies);
  const position = options.symbolPosition || (cleanCode === 'KHR' ? 'suffix' : 'prefix');

  if (position === 'suffix') {
    return `${formattedNum} ${symbol}`;
  }
  return `${symbol}${formattedNum}`;
}

/**
 * Dual Currency Calculator (e.g. Grand Total in USD + Equivalent in KHR)
 */
export function calculateDualCurrency(baseAmount, baseCode = 'USD', secondaryCode = 'KHR', currencies = []) {
  const numBase = parseFloat(baseAmount) || 0;
  const secondaryAmount = convertCurrency(numBase, baseCode, secondaryCode, currencies, true);

  return {
    baseAmount: numBase,
    secondaryAmount,
    baseFormatted: formatCurrency(numBase, baseCode, { currencies }),
    secondaryFormatted: formatCurrency(secondaryAmount, secondaryCode, { currencies }),
    rateText: `1 ${baseCode} = ${convertCurrency(1, baseCode, secondaryCode, currencies).toLocaleString()} ${secondaryCode}`,
  };
}

/**
 * POS Tendered & Change Multi-Currency Calculator
 * Accurately supports paying in mixed currencies (USD + KHR) and calculates change
 * in both base currency (USD) and local currency (KHR).
 */
export function calculatePosTenderedChange(amountDueBase, payments = [], currencies = [], baseCode = 'USD') {
  const due = parseFloat(amountDueBase) || 0;
  const pool = currencies.length > 0 ? currencies : FALLBACK_CURRENCIES;

  let totalPaidInBase = 0;
  const paymentBreakdown = [];

  for (const p of payments) {
    const pAmt = parseFloat(p.amount) || 0;
    if (pAmt > 0) {
      const pCur = (p.currency || baseCode).toUpperCase();
      const inBase = convertCurrency(pAmt, pCur, baseCode, pool, false);
      totalPaidInBase += inBase;

      paymentBreakdown.push({
        currency: pCur,
        amount: pAmt,
        amountInBase: inBase,
        formatted: formatCurrency(pAmt, pCur, { currencies: pool }),
      });
    }
  }

  const balanceBase = due - totalPaidInBase;
  const isFullyPaid = balanceBase <= 0.000001;
  const changeBase = isFullyPaid ? Math.abs(balanceBase) : 0;
  const changeKHR = isFullyPaid ? roundKhrCash(convertCurrency(changeBase, baseCode, 'KHR', pool, true)) : 0;
  const remainingDueKHR = !isFullyPaid ? roundKhrCash(convertCurrency(balanceBase, baseCode, 'KHR', pool, true)) : 0;

  return {
    amountDueBase: due,
    totalPaidInBase,
    isFullyPaid,
    balanceBase: Math.max(0, balanceBase),
    changeBase,
    changeKHR,
    remainingDueKHR,
    changeFormattedBase: formatCurrency(changeBase, baseCode, { currencies: pool }),
    changeFormattedKHR: formatCurrency(changeKHR, 'KHR', { currencies: pool }),
    paymentBreakdown,
  };
}
