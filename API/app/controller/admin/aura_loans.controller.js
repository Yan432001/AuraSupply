const { db } = require('../../config/utill/helper');
const { logError } = require('../../config/utill/logErr');

const DEFAULT_PERIOD_DAYS = {
  1: 30,  // monthly
  2: 7,   // weekly
  3: 360, // yearly fallback
  4: 1,   // daily
  5: 15,  // half-monthly
  6: 14,  // bi-weekly
  7: 360, // yearly
};

const roundMoney = (val, decimals = 2) => {
  const num = Number(val) || 0;
  const factor = Math.pow(10, decimals);
  return Math.round((num + Number.EPSILON) * factor) / factor;
};

const padNum = (n, len = 4) => String(n).padStart(len, '0');

async function generateReference(prefixFallback, table, conn = db) {
  const prefix = (prefixFallback || 'LN').toUpperCase();
  const yy = String(new Date().getFullYear()).slice(-2);
  const base = `${prefix}${yy}/`;
  try {
    const [rows] = await conn.query(
      `SELECT reference_no FROM \`${table}\` WHERE reference_no LIKE ? ORDER BY id DESC LIMIT 1`,
      [`${base}%`]
    );
    let nextSeq = 1;
    if (rows && rows.length && rows[0].reference_no) {
      const m = String(rows[0].reference_no).match(/(\d+)\s*$/);
      if (m) nextSeq = parseInt(m[1], 10) + 1;
    } else {
      const [cntRows] = await conn.query(`SELECT COUNT(*) AS cnt FROM \`${table}\``);
      nextSeq = Number(cntRows?.[0]?.cnt || 0) + 1;
    }
    return `${base}${padNum(nextSeq, 4)}`;
  } catch {
    return `${base}${padNum(Date.now() % 10000, 4)}`;
  }
}

async function getLoanSettings(conn = db) {
  try {
    const [rows] = await conn.query('SELECT * FROM aura_settings LIMIT 1');
    const s = rows?.[0] || {};
    return {
      loan_prefix: s.loan_prefix || 'LN',
      app_prefix: s.app_prefix || 'APP',
      borrower_prefix: s.borrower_prefix || 'BRW',
      payment_prefix: s.payment_prefix || 'LPAY',
      default_currency: s.default_currency || 'USD',
      default_biller: Number(s.default_biller || 3),
      loan_alert_days: Number(s.loan_alert_days ?? 7),
      loan_saturday_working: Number(s.loan_saturday_working ?? 1) === 1,
      loan_sunday_working: Number(s.loan_sunday_working ?? 0) === 1,
    };
  } catch {
    return {
      loan_prefix: 'LN',
      app_prefix: 'APP',
      borrower_prefix: 'BRW',
      payment_prefix: 'LPAY',
      default_currency: 'USD',
      default_biller: 3,
      loan_alert_days: 7,
      loan_saturday_working: true,
      loan_sunday_working: false,
    };
  }
}

async function getInterestPeriodMap(conn = db) {
  const map = { ...DEFAULT_PERIOD_DAYS };
  try {
    const [rows] = await conn.query('SELECT id, day, name FROM aura_interest_period');
    for (const r of rows || []) {
      map[Number(r.id)] = Number(r.day) || DEFAULT_PERIOD_DAYS[Number(r.id)] || 30;
    }
  } catch {}
  return map;
}

function parseYMD(dateStr) {
  if (!dateStr) return new Date();
  if (dateStr instanceof Date) return new Date(dateStr.getTime());
  const str = String(dateStr).trim();
  const slashMatch = str.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (slashMatch) {
    return new Date(Number(slashMatch[3]), Number(slashMatch[2]) - 1, Number(slashMatch[1]), 12, 0, 0);
  }
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]), 12, 0, 0);
  }
  const d = new Date(str);
  return isNaN(d.getTime()) ? new Date() : d;
}

function formatYMD(d) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function addMonthsSafe(baseDate, months, anchorDay) {
  const targetMonth = baseDate.getMonth() + months;
  const targetYear = baseDate.getFullYear() + Math.floor(targetMonth / 12);
  const normMonth = ((targetMonth % 12) + 12) % 12;
  const maxDayInMonth = new Date(targetYear, normMonth + 1, 0).getDate();
  const clampedDay = Math.min(anchorDay, maxDayInMonth);
  return new Date(targetYear, normMonth, clampedDay, 12, 0, 0);
}

/**
 * Adjust date forward to a working day matching amy_moto Loans::adjustToWorkingDay
 */
function adjustToWorkingDay(dateObj, openSaturday = true, openSunday = false, prevDate = null) {
  const d = new Date(dateObj.getTime());
  const shiftWeekend = (dt) => {
    const day = dt.getDay(); // 0 = Sun, 6 = Sat
    if (day === 6 && !openSaturday) dt.setDate(dt.getDate() + (openSunday ? 1 : 2));
    else if (day === 0 && !openSunday) dt.setDate(dt.getDate() + 1);
  };
  shiftWeekend(d);
  if (prevDate) {
    let guard = 0;
    while (formatYMD(d) <= formatYMD(prevDate) && guard < 14) {
      d.setDate(d.getDate() + 1);
      shiftWeekend(d);
      guard += 1;
    }
  }
  return d;
}

/**
 * Full schedule calculation engine ported faithfully from amy_moto Loans.php + calculator.php + loan_helper.php
 * Methods:
 *   1 = amortize (equal installment / annuity)
 *   2 = effective (fixed principal, declining interest)
 *   3 = flat_rate (fixed principal + fixed flat interest)
 *   4 = interest_only (interest each period, balloon principal at final period)
 *   5 = negotiate (custom schedule rows)
 */
function computeLoanSchedule(params, periodDaysMap = DEFAULT_PERIOD_DAYS) {
  const principalAmount = Number(params.principal_amount || 0);
  const interestRate = Number(params.interest_rate || 0);
  const insuranceRate = Number(params.insurance_rate || 0);
  const term = Math.max(1, parseInt(params.term || 12, 10));
  const frequency = Math.max(1, parseInt(params.frequency || 30, 10));
  const interestMethod = parseInt(params.interest_method || 1, 10);
  const interestPeriod = parseInt(params.interest_period || 1, 10);
  const gracePeriods = Math.max(0, parseInt(params.grace_interest_charge || 0, 10));
  const decimals = params.currency === 'KHR' && principalAmount >= 1000 ? 0 : Number(params.decimals ?? 2);
  const skipWeekends = params.skip_weekends !== false;
  const openSaturday = params.open_saturday !== undefined ? Boolean(params.open_saturday) : true;
  const openSunday = params.open_sunday !== undefined ? Boolean(params.open_sunday) : false;

  const firstPaymentDate = parseYMD(params.first_payment_date || params.payment_date || formatYMD(new Date()));
  const anchorDay = firstPaymentDate.getDate();
  const periodDays = Number(periodDaysMap[interestPeriod] || 30);
  const periodRatio = frequency / (periodDays || 30);
  const ratePerStep = (interestRate / 100) * periodRatio;
  const insuranceRatio = interestRate > 0 && insuranceRate > 0 ? Math.min(1, insuranceRate / interestRate) : 0;

  // Custom schedule override (Negotiate / Manual edit)
  if (Array.isArray(params.custom_items) && params.custom_items.length > 0 && (interestMethod === 5 || params.use_custom_items)) {
    let runningBalance = principalAmount;
    const rows = params.custom_items.map((it, idx) => {
      const p = roundMoney(it.principal, decimals);
      const intr = roundMoney(it.interest, decimals);
      const fee = roundMoney(it.fee_charge || 0, decimals);
      const ins = roundMoney(it.insurance !== undefined ? it.insurance : intr * insuranceRatio, decimals);
      runningBalance = Math.max(0, roundMoney(runningBalance - p, decimals));
      return {
        period: idx + 1,
        deadline: formatYMD(parseYMD(it.deadline)),
        principal: p,
        interest: intr,
        insurance: ins,
        fee_charge: fee,
        payment: roundMoney(it.payment !== undefined ? it.payment : p + intr + fee, decimals),
        balance: runningBalance,
      };
    });
    return summarizeSchedule(rows, decimals);
  }

  let balance = principalAmount;
  let stepOffset = 0;
  let lastDeadline = null;
  const items = [];

  let fixedAnnuityPayment = 0;
  if (interestMethod === 1) {
    if (ratePerStep <= 0) {
      fixedAnnuityPayment = principalAmount / term;
    } else {
      const factor = Math.pow(1 + ratePerStep, term);
      fixedAnnuityPayment = (principalAmount * ratePerStep * factor) / (factor - 1);
    }
  }

  for (let i = 1; i <= term; i++) {
    let rawDate;
    if (i === 1) {
      rawDate = new Date(firstPaymentDate.getTime());
    } else if (frequency === 30) {
      rawDate = addMonthsSafe(firstPaymentDate, stepOffset, anchorDay);
    } else {
      rawDate = new Date(firstPaymentDate.getTime());
      rawDate.setDate(rawDate.getDate() + stepOffset);
    }

    const deadlineDate = skipWeekends
      ? adjustToWorkingDay(rawDate, openSaturday, openSunday, lastDeadline)
      : rawDate;
    lastDeadline = deadlineDate;

    let rateAmt = 0;
    let principalAmt = 0;
    let paymentAmt = 0;

    if (interestMethod === 1) {
      // Amortize (Annuity)
      rateAmt = balance * ratePerStep;
      if (gracePeriods >= i) {
        rateAmt = 0;
        paymentAmt = Math.max(0, fixedAnnuityPayment - balance * ratePerStep);
      } else {
        paymentAmt = fixedAnnuityPayment;
      }
      principalAmt = Math.max(0, paymentAmt - rateAmt);
      if (i === term || balance - principalAmt <= 0.01) {
        principalAmt = balance;
        paymentAmt = principalAmt + rateAmt;
        balance = 0;
      } else {
        balance = balance - principalAmt;
      }
    } else if (interestMethod === 2) {
      // Effective / Declining Balance
      rateAmt = gracePeriods >= i ? 0 : balance * ratePerStep;
      principalAmt = principalAmount / term;
      if (i === term) {
        principalAmt = balance;
      }
      paymentAmt = principalAmt + rateAmt;
      balance = Math.max(0, balance - principalAmt);
    } else if (interestMethod === 4) {
      // Interest Only (Balloon Principal at maturity)
      rateAmt = gracePeriods >= i ? 0 : balance * ratePerStep;
      principalAmt = i === term ? balance : 0;
      paymentAmt = principalAmt + rateAmt;
      if (i === term) balance = 0;
    } else {
      // Method 3: Flat Rate (default fallback)
      rateAmt = gracePeriods >= i ? 0 : principalAmount * ratePerStep;
      principalAmt = principalAmount / term;
      if (i === term) {
        principalAmt = balance;
      }
      paymentAmt = principalAmt + rateAmt;
      balance = Math.max(0, balance - principalAmt);
    }

    const rInterest = roundMoney(rateAmt, decimals);
    const rPrincipal = roundMoney(principalAmt, decimals);
    const rPayment = roundMoney(rPrincipal + rInterest, decimals);
    const rBalance = i === term ? 0 : roundMoney(Math.max(0, balance), decimals);
    const rInsurance = insuranceRatio > 0 ? roundMoney(rInterest * insuranceRatio, decimals) : 0;

    items.push({
      period: i,
      deadline: formatYMD(deadlineDate),
      principal: rPrincipal,
      interest: rInterest,
      insurance: rInsurance,
      fee_charge: 0,
      payment: rPayment,
      balance: rBalance,
    });

    stepOffset += frequency === 30 ? 1 : frequency;
  }

  return summarizeSchedule(items, decimals);
}

function summarizeSchedule(items, decimals = 2) {
  const totals = items.reduce(
    (acc, r) => {
      acc.total_principal += Number(r.principal || 0);
      acc.total_interest += Number(r.interest || 0);
      acc.total_insurance += Number(r.insurance || 0);
      acc.total_fee_charge += Number(r.fee_charge || 0);
      acc.total_payment += Number(r.payment || 0);
      return acc;
    },
    { total_principal: 0, total_interest: 0, total_insurance: 0, total_fee_charge: 0, total_payment: 0 }
  );
  return {
    items,
    totals: {
      total_principal: roundMoney(totals.total_principal, decimals),
      total_interest: roundMoney(totals.total_interest, decimals),
      total_insurance: roundMoney(totals.total_insurance, decimals),
      total_fee_charge: roundMoney(totals.total_fee_charge, decimals),
      total_payment: roundMoney(totals.total_payment, decimals),
      installments_count: items.length,
    },
  };
}

function parseAdminFee(rawAdminFee, principalAmount) {
  if (rawAdminFee === undefined || rawAdminFee === null || rawAdminFee === '') return 0;
  const s = String(rawAdminFee).trim();
  if (s.includes('%')) {
    const pct = parseFloat(s.replace('%', '')) || 0;
    return roundMoney((Number(principalAmount || 0) * pct) / 100, 2);
  }
  return roundMoney(parseFloat(s) || 0, 2);
}

async function computeSelectedChargesFee(chargeIdsRaw, principalAmount, conn = db) {
  let ids = [];
  if (Array.isArray(chargeIdsRaw)) ids = chargeIdsRaw;
  else if (typeof chargeIdsRaw === 'string' && chargeIdsRaw.trim()) {
    try {
      const parsed = JSON.parse(chargeIdsRaw);
      if (Array.isArray(parsed)) ids = parsed;
    } catch {
      ids = chargeIdsRaw.split(',').map((x) => x.trim());
    }
  }
  const cleanIds = ids.map((x) => Number(x)).filter((n) => n > 0);
  if (!cleanIds.length) return 0;

  const [charges] = await conn.query(
    `SELECT * FROM aura_loan_charges WHERE id IN (${cleanIds.map(() => '?').join(',')})`,
    cleanIds
  );
  let total = 0;
  for (const ch of charges || []) {
    const amt = Number(ch.amount || 0);
    // calculate == 1 or 5 means percentage of principal (amy_moto add_disburse.php:35-46)
    if (Number(ch.calculate) === 1 || Number(ch.calculate) === 5) {
      total += (amt * Number(principalAmount || 0)) / 100;
    } else {
      total += amt;
    }
  }
  return roundMoney(total, 2);
}

/**
 * Sync overdue penalties onto unpaid/partial loan_items for active loans
 * Ported from amy_moto Loans_model::synLoanPenalty + synLoanPenaltyByApplication
 */
async function runPenaltySync(conn = db) {
  try {
    const [items] = await conn.query(`
      SELECT li.id, li.loan_id, li.deadline, li.principal, li.interest, li.payment, li.paid, li.penalty,
             DATEDIFF(CURDATE(), li.deadline) AS overdue_days,
             l.loan_product_id,
             COALESCE(NULLIF(l.late_repayment_penalty_period, 0), lp.late_repayment_penalty_period, 0) AS penalty_period,
             COALESCE(NULLIF(l.late_repayment_penalty_recurring, 0), lp.late_repayment_penalty_recurring, 0) AS penalty_recurring,
             COALESCE(NULLIF(l.late_repayment_penalty_calculate, 0), lp.late_repayment_penalty_calculate, 0) AS penalty_calculate,
             COALESCE(NULLIF(l.late_repayment_penalty_amount, 0), lp.late_repayment_penalty_amount, 0) AS penalty_amount
      FROM aura_loan_items li
      JOIN aura_loans l ON l.id = li.loan_id
      LEFT JOIN aura_loan_products lp ON lp.id = l.loan_product_id
      WHERE l.status = 'active'
        AND li.status IN ('pending', 'partial')
        AND li.deadline < CURDATE()
    `);

    let updated = 0;
    for (const item of items || []) {
      const overdue = Number(item.overdue_days || 0);
      const gracePeriod = Number(item.penalty_period || 0);
      const ruleAmount = Number(item.penalty_amount || 0);
      if (overdue <= gracePeriod || ruleAmount <= 0) continue;

      const chargeDays = overdue - gracePeriod;
      const recurring = Number(item.penalty_recurring || 0);
      const cycles = recurring > 0 ? Math.floor(chargeDays / recurring) || 1 : chargeDays;
      const method = Number(item.penalty_calculate || 0);

      let calcPenalty = 0;
      if (method === 1) {
        calcPenalty = cycles * ((Number(item.principal || 0) * ruleAmount) / 100);
      } else if (method === 2) {
        calcPenalty = cycles * ((Number(item.payment || 0) * ruleAmount) / 100);
      } else if (method === 3) {
        const unpaid = Math.max(0, Number(item.payment || 0) - Number(item.paid || 0));
        calcPenalty = cycles * ((unpaid * ruleAmount) / 100);
      } else {
        calcPenalty = cycles * ruleAmount;
      }

      const roundedPenalty = roundMoney(calcPenalty, 2);
      if (roundedPenalty >= 0 && Math.abs(roundedPenalty - Number(item.penalty || 0)) > 0.009) {
        await conn.query('UPDATE aura_loan_items SET penalty = ? WHERE id = ?', [roundedPenalty, item.id]);
        updated += 1;
      }
    }
    return updated;
  } catch (err) {
    console.warn('[Loan Penalty Sync Warning]:', err.message);
    return 0;
  }
}

async function syncLoanItemStatus(loanItemId, payoffFlag = 0, conn = db) {
  const [itemRows] = await conn.query('SELECT * FROM aura_loan_items WHERE id = ? LIMIT 1', [loanItemId]);
  const item = itemRows?.[0];
  if (!item) return null;

  const [payRows] = await conn.query(
    `SELECT COALESCE(SUM(amount + interest_paid + fee_charge + penalty_paid + insurance_paid), 0) AS total_paid
     FROM aura_payments WHERE loan_item_id = ? AND type = 'received'`,
    [loanItemId]
  );
  const totalPaid = roundMoney(payRows?.[0]?.total_paid || 0, 2);
  const due = roundMoney(Number(item.payment || 0) + Number(item.fee_charge || 0) + Number(item.penalty || 0), 2);

  let status = 'pending';
  if (payoffFlag || (due > 0 && totalPaid + 0.01 >= due)) status = 'paid';
  else if (totalPaid > 0.009) status = 'partial';

  await conn.query(
    'UPDATE aura_loan_items SET paid = ?, status = ?, payoff = ? WHERE id = ?',
    [totalPaid, status, payoffFlag ? 1 : Number(item.payoff || 0), loanItemId]
  );
  return { id: loanItemId, paid: totalPaid, status };
}

async function syncLoanOverallStatus(loanId, conn = db) {
  const [loanRows] = await conn.query('SELECT * FROM aura_loans WHERE id = ? LIMIT 1', [loanId]);
  const loan = loanRows?.[0];
  if (!loan || ['suspended', 'payoff', 'pending', 'declined'].includes(loan.status)) return loan?.status;

  const [pendingRows] = await conn.query(
    `SELECT COUNT(*) AS open_cnt FROM aura_loan_items WHERE loan_id = ? AND status != 'paid'`,
    [loanId]
  );
  const openCnt = Number(pendingRows?.[0]?.open_cnt || 0);
  const nextStatus = openCnt === 0 ? 'completed' : 'active';
  if (loan.status !== nextStatus) {
    await conn.query('UPDATE aura_loans SET status = ?, updated_at = NOW() WHERE id = ?', [nextStatus, loanId]);
  }
  return nextStatus;
}

// ---------------------------------------------------------------------------
// 1. META & SETTINGS & CALCULATOR
// ---------------------------------------------------------------------------
exports.getMeta = async (req, res) => {
  try {
    const [
      [frequencies],
      [interestMethods],
      [interestPeriods],
      [currencies],
      [loanProducts],
      [borrowerTypes],
      [workingStatuses],
      [uniqueTypes],
      [charges],
      [billers],
      [officers],
      [borrowers],
    ] = await Promise.all([
      db.query('SELECT * FROM aura_frequency ORDER BY day ASC').catch(() => [[]]),
      db.query('SELECT * FROM aura_interest_method ORDER BY id ASC').catch(() => [[]]),
      db.query('SELECT * FROM aura_interest_period ORDER BY id ASC').catch(() => [[]]),
      db.query('SELECT * FROM aura_currencies ORDER BY id ASC').catch(() => [[]]),
      db.query('SELECT * FROM aura_loan_products ORDER BY id DESC').catch(() => [[]]),
      db.query('SELECT * FROM aura_loan_borrower_types ORDER BY id ASC').catch(() => [[]]),
      db.query('SELECT * FROM aura_loan_working_status ORDER BY id ASC').catch(() => [[]]),
      db.query('SELECT * FROM aura_loan_unique_types ORDER BY id ASC').catch(() => [[]]),
      db.query('SELECT * FROM aura_loan_charges ORDER BY id ASC').catch(() => [[]]),
      db.query("SELECT id, name, company, code, phone, email, address, logo FROM aura_companies WHERE group_name = 'biller' AND deleted_at IS NULL ORDER BY id ASC").catch(() => [[]]),
      db.query(
        `SELECT u.id, u.username, u.first_name, u.last_name, u.phone, u.group_id, u.user_type, g.name AS role
         FROM aura_users u
         LEFT JOIN aura_groups g ON g.id = u.group_id
         WHERE u.deleted_at IS NULL
           AND u.active = 1
           AND COALESCE(u.user_type, '') NOT IN ('borrower', 'customer', 'buyer', 'supplier', 'student', 'parent')
           AND LOWER(COALESCE(g.name, u.role, '')) NOT IN ('borrower', 'customer', 'buyer', 'supplier', 'student', 'parent')
         ORDER BY u.id ASC`
      ).catch(() => [[]]),
      db.query("SELECT id, code, first_name, last_name, gender, phone, unique_no, status, verified FROM aura_loan_borrowers WHERE COALESCE(type, 'Customer') != 'Guarantor' ORDER BY id DESC").catch(() => [[]]),
    ]);

    let budgets = [];
    try {
      const [bRows] = await db.query('SELECT id, reference, title, amount, biller_id FROM aura_budgets ORDER BY id DESC LIMIT 100');
      budgets = bRows || [];
    } catch {}

    const loanSettings = await getLoanSettings();

    res.json({
      status: true,
      data: {
        frequencies: frequencies || [],
        interest_methods: interestMethods || [],
        interest_periods: interestPeriods || [],
        currencies: currencies || [],
        loan_products: loanProducts || [],
        borrower_types: borrowerTypes || [],
        working_statuses: workingStatuses || [],
        unique_types: uniqueTypes || [],
        charges: charges || [],
        billers: billers || [],
        officers: officers || [],
        budgets,
        borrowers: borrowers || [],
        settings: loanSettings,
      },
    });
  } catch (err) {
    logError('aura_loans.controller.getMeta', err, res);
  }
};

exports.updateSettings = async (req, res) => {
  try {
    const {
      loan_prefix,
      app_prefix,
      borrower_prefix,
      loan_alert_days,
      loan_saturday_working,
      loan_sunday_working,
    } = req.body;

    await db.query(
      `UPDATE aura_settings SET
         loan_prefix = COALESCE(?, loan_prefix),
         app_prefix = COALESCE(?, app_prefix),
         borrower_prefix = COALESCE(?, borrower_prefix),
         loan_alert_days = COALESCE(?, loan_alert_days),
         loan_saturday_working = COALESCE(?, loan_saturday_working),
         loan_sunday_working = COALESCE(?, loan_sunday_working)
       LIMIT 1`,
      [
        loan_prefix !== undefined ? String(loan_prefix) : null,
        app_prefix !== undefined ? String(app_prefix) : null,
        borrower_prefix !== undefined ? String(borrower_prefix) : null,
        loan_alert_days !== undefined ? Number(loan_alert_days) : null,
        loan_saturday_working !== undefined ? (loan_saturday_working ? 1 : 0) : null,
        loan_sunday_working !== undefined ? (loan_sunday_working ? 1 : 0) : null,
      ]
    );

    const updated = await getLoanSettings();
    res.json({ status: true, message: 'Loan settings updated successfully', data: updated });
  } catch (err) {
    logError('aura_loans.controller.updateSettings', err, res);
  }
};

exports.calculateSchedule = async (req, res) => {
  try {
    const [periodMap, settings] = await Promise.all([getInterestPeriodMap(), getLoanSettings()]);
    const result = computeLoanSchedule(
      {
        ...req.body,
        open_saturday: req.body.open_saturday ?? settings.loan_saturday_working,
        open_sunday: req.body.open_sunday ?? settings.loan_sunday_working,
      },
      periodMap
    );

    const principalAmount = Number(req.body.principal_amount || 0);
    const adminFeeAmount = parseAdminFee(req.body.admin_fee, principalAmount);
    const chargesFeeAmount = await computeSelectedChargesFee(req.body.charge_ids, principalAmount);

    res.json({
      status: true,
      data: {
        ...result,
        admin_fee_amount: adminFeeAmount,
        charges_fee_amount: chargesFeeAmount,
        net_disbursement: roundMoney(principalAmount - chargesFeeAmount, 2),
      },
    });
  } catch (err) {
    logError('aura_loans.controller.calculateSchedule', err, res);
  }
};

exports.syncPenalties = async (req, res) => {
  try {
    const updated = await runPenaltySync();
    res.json({ status: true, message: `Synchronized overdue penalties on ${updated} installment(s)`, updated });
  } catch (err) {
    logError('aura_loans.controller.syncPenalties', err, res);
  }
};

// ---------------------------------------------------------------------------
// 2. LOANS LIST, PORTFOLIO KPIS, DETAILS, SCHEDULE EDIT, SUSPEND, PAYOFF
// ---------------------------------------------------------------------------
exports.getLoans = async (req, res) => {
  try {
    await runPenaltySync();
    const { search, status, biller_id, borrower_id, loan_officer_id, start_date, end_date, page = 1, limit = 50 } = req.query;
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push(`(l.reference_no LIKE ? OR l.borrower LIKE ? OR lb.code LIKE ? OR lb.phone LIKE ?)`);
      const pat = `%${search}%`;
      params.push(pat, pat, pat, pat);
    }
    if (status && status !== 'all') {
      where.push('l.status = ?');
      params.push(status);
    }
    if (biller_id && biller_id !== 'all') {
      where.push('l.biller_id = ?');
      params.push(Number(biller_id));
    }
    if (borrower_id) {
      where.push('l.borrower_id = ?');
      params.push(Number(borrower_id));
    }
    if (loan_officer_id && loan_officer_id !== 'all') {
      where.push('l.loan_officer_id = ?');
      params.push(Number(loan_officer_id));
    }
    if (start_date) {
      where.push('DATE(l.disbursed_at) >= ?');
      params.push(start_date);
    }
    if (end_date) {
      where.push('DATE(l.disbursed_at) <= ?');
      params.push(end_date);
    }

    const whereSql = where.join(' AND ');
    const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const offset = (Math.max(1, parseInt(page, 10) || 1) - 1) * safeLimit;

    const [rows] = await db.query(
      `SELECT l.*,
              lb.code AS borrower_code,
              lb.phone AS borrower_phone,
              lb.gender AS borrower_gender,
              lb.photo AS borrower_photo,
              lp.name AS product_name,
              im.name AS interest_method_name,
              ip.name AS interest_period_name,
              CONCAT_WS(' ', uo.first_name, uo.last_name) AS loan_officer_name,
              CONCAT_WS(' ', ut.first_name, ut.last_name) AS teller_name,
              COALESCE(agg.total_interest, 0) AS total_interest,
              COALESCE(agg.total_scheduled_payment, 0) AS total_scheduled_payment,
              COALESCE(agg.total_penalty, 0) AS total_penalty,
              COALESCE(agg.total_paid, 0) AS total_paid,
              COALESCE(agg.paid_periods, 0) AS paid_periods,
              COALESCE(agg.overdue_periods, 0) AS overdue_periods,
              agg.next_deadline
       FROM aura_loans l
       LEFT JOIN aura_loan_borrowers lb ON lb.id = l.borrower_id
       LEFT JOIN aura_loan_products lp ON lp.id = l.loan_product_id
       LEFT JOIN aura_interest_method im ON im.id = l.interest_method
       LEFT JOIN aura_interest_period ip ON ip.id = l.interest_period
       LEFT JOIN aura_users uo ON uo.id = l.loan_officer_id
       LEFT JOIN aura_users ut ON ut.id = l.teller_id
       LEFT JOIN (
         SELECT loan_id,
                SUM(interest) AS total_interest,
                SUM(payment) AS total_scheduled_payment,
                SUM(penalty) AS total_penalty,
                SUM(paid) AS total_paid,
                SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid_periods,
                SUM(CASE WHEN status IN ('pending','partial') AND deadline < CURDATE() THEN 1 ELSE 0 END) AS overdue_periods,
                MIN(CASE WHEN status IN ('pending','partial') THEN deadline ELSE NULL END) AS next_deadline
         FROM aura_loan_items
         GROUP BY loan_id
       ) agg ON agg.loan_id = l.id
       WHERE ${whereSql}
       ORDER BY l.id DESC
       LIMIT ? OFFSET ?`,
      [...params, safeLimit, offset]
    );

    const [[countRow]] = await db.query(
      `SELECT COUNT(*) AS total FROM aura_loans l LEFT JOIN aura_loan_borrowers lb ON lb.id = l.borrower_id WHERE ${whereSql}`,
      params
    );

    const [[portfolioKpi]] = await db.query(`
      SELECT
        COUNT(*) AS total_loans,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_loans,
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_loans,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_loans,
        SUM(CASE WHEN status = 'payoff' THEN 1 ELSE 0 END) AS payoff_loans,
        SUM(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END) AS suspended_loans,
        SUM(CASE WHEN status = 'declined' THEN 1 ELSE 0 END) AS declined_loans,
        COALESCE(SUM(principal_amount), 0) AS total_principal_disbursed
      FROM aura_loans
    `);

    const [[itemKpi]] = await db.query(`
      SELECT
        COALESCE(SUM(CASE WHEN li.status IN ('pending','partial') AND l.status = 'active' THEN GREATEST(0, li.principal - LEAST(li.principal, li.paid)) ELSE 0 END), 0) AS outstanding_principal,
        COALESCE(SUM(CASE WHEN li.status IN ('pending','partial') AND l.status = 'active' THEN GREATEST(0, (li.payment + li.penalty) - li.paid) ELSE 0 END), 0) AS outstanding_total,
        SUM(CASE WHEN li.status IN ('pending','partial') AND li.deadline < CURDATE() AND l.status = 'active' THEN 1 ELSE 0 END) AS overdue_count,
        COALESCE(SUM(CASE WHEN li.status IN ('pending','partial') AND li.deadline < CURDATE() AND l.status = 'active' THEN GREATEST(0, (li.payment + li.penalty) - li.paid) ELSE 0 END), 0) AS overdue_amount,
        COALESCE(SUM(li.paid), 0) AS total_collected
      FROM aura_loan_items li
      JOIN aura_loans l ON l.id = li.loan_id
    `);

    const [[appKpi]] = await db.query(`
      SELECT
        SUM(CASE WHEN status IN ('applied','pending') THEN 1 ELSE 0 END) AS pending_applications,
        SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved_applications
      FROM aura_loan_applications
    `);

    const [[feeKpi]] = await db.query(`
      SELECT
        COUNT(*) AS admin_fee_count,
        COALESCE(SUM(CASE WHEN charge_status != 'paid' THEN GREATEST(0, total_amount - amount_paid) ELSE 0 END), 0) AS pending_admin_fees
      FROM aura_loan_charge
    `).catch(() => [[{ admin_fee_count: 0, pending_admin_fees: 0 }]]);

    res.json({
      status: true,
      data: rows || [],
      total: Number(countRow?.total || 0),
      metrics: {
        ...portfolioKpi,
        ...itemKpi,
        ...appKpi,
        ...feeKpi,
      },
    });
  } catch (err) {
    logError('aura_loans.controller.getLoans', err, res);
  }
};

exports.getLoanById = async (req, res) => {
  try {
    const loanId = Number(req.params.id);
    if (!loanId) return res.status(400).json({ status: false, message: 'Invalid loan ID' });

    const [loanRows] = await db.query(
      `SELECT l.*,
              lp.name AS product_name,
              im.name AS interest_method_name,
              ip.name AS interest_period_name,
              f.description AS frequency_name,
              CONCAT_WS(' ', uo.first_name, uo.last_name) AS loan_officer_name,
              CONCAT_WS(' ', ut.first_name, ut.last_name) AS teller_name,
              c.name AS biller_name, c.phone AS biller_phone, c.address AS biller_address, c.logo AS biller_logo
       FROM aura_loans l
       LEFT JOIN aura_loan_products lp ON lp.id = l.loan_product_id
       LEFT JOIN aura_interest_method im ON im.id = l.interest_method
       LEFT JOIN aura_interest_period ip ON ip.id = l.interest_period
       LEFT JOIN aura_frequency f ON f.day = l.frequency
       LEFT JOIN aura_users uo ON uo.id = l.loan_officer_id
       LEFT JOIN aura_users ut ON ut.id = l.teller_id
       LEFT JOIN aura_companies c ON c.id = l.biller_id
       WHERE l.id = ? LIMIT 1`,
      [loanId]
    );

    const loan = loanRows?.[0];
    if (!loan) return res.status(404).json({ status: false, message: 'Loan not found' });

    const [
      [borrowers],
      [apps],
      [items],
      [payments],
      [collaterals],
      [guarantors],
      [adminFees],
    ] = await Promise.all([
      db.query(
        `SELECT lb.*, lws.name AS working_status_name, lut.name AS unique_type_name
         FROM aura_loan_borrowers lb
         LEFT JOIN aura_loan_working_status lws ON lws.id = lb.working_status
         LEFT JOIN aura_loan_unique_types lut ON lut.id = lb.unique_type_id
         WHERE lb.id = ? LIMIT 1`,
        [loan.borrower_id]
      ),
      loan.application_id
        ? db.query('SELECT * FROM aura_loan_applications WHERE id = ? LIMIT 1', [loan.application_id])
        : [[]],
      db.query(
        `SELECT li.*,
                GREATEST(0, DATEDIFF(CURDATE(), li.deadline)) AS overdue_days
         FROM aura_loan_items li
         WHERE li.loan_id = ?
         ORDER BY li.period ASC`,
        [loanId]
      ),
      db.query(
        `SELECT p.*, CONCAT_WS(' ', u.first_name, u.last_name) AS created_by_name
         FROM aura_payments p
         LEFT JOIN aura_users u ON u.id = p.created_by
         WHERE p.loan_id = ?
         ORDER BY p.date DESC, p.id DESC`,
        [loanId]
      ),
      loan.application_id
        ? db.query('SELECT * FROM aura_loan_collaterals WHERE application_id = ? ORDER BY id DESC', [loan.application_id])
        : [[]],
      loan.application_id
        ? db.query(
            `SELECT lb.*, lut.name AS unique_type_name, lws.name AS working_status_name
             FROM aura_loan_borrowers lb
             LEFT JOIN aura_loan_unique_types lut ON lut.id = lb.unique_type_id
             LEFT JOIN aura_loan_working_status lws ON lws.id = lb.working_status
             WHERE lb.application_id = ? AND lb.type = 'Guarantor'
             ORDER BY lb.id DESC`,
            [loan.application_id]
          )
        : [[]],
      db.query(
        `SELECT * FROM aura_loan_charge WHERE loan_id = ? OR (application_id IS NOT NULL AND application_id = ?) ORDER BY id DESC`,
        [loanId, loan.application_id || -1]
      ).catch(() => [[]]),
    ]);

    const principalPaid = (payments || [])
      .filter((p) => p.type === 'received')
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const interestPaid = (payments || [])
      .filter((p) => p.type === 'received')
      .reduce((s, p) => s + Number(p.interest_paid || 0), 0);
    const penaltyPaid = (payments || [])
      .filter((p) => p.type === 'received')
      .reduce((s, p) => s + Number(p.penalty_paid || 0), 0);

    res.json({
      status: true,
      data: {
        loan,
        borrower: borrowers?.[0] || null,
        application: apps?.[0] || null,
        items: items || [],
        payments: payments || [],
        collaterals: collaterals || [],
        guarantors: guarantors || [],
        admin_fees: adminFees || [],
        summary: {
          principal_amount: Number(loan.principal_amount || 0),
          principal_paid: roundMoney(principalPaid, 2),
          principal_balance: roundMoney(Math.max(0, Number(loan.principal_amount || 0) - principalPaid), 2),
          interest_paid: roundMoney(interestPaid, 2),
          penalty_paid: roundMoney(penaltyPaid, 2),
          total_interest: roundMoney((items || []).reduce((s, r) => s + Number(r.interest || 0), 0), 2),
          total_penalty: roundMoney((items || []).reduce((s, r) => s + Number(r.penalty || 0), 0), 2),
          total_payment: roundMoney((items || []).reduce((s, r) => s + Number(r.payment || 0), 0), 2),
          total_paid: roundMoney((items || []).reduce((s, r) => s + Number(r.paid || 0), 0), 2),
        },
      },
    });
  } catch (err) {
    logError('aura_loans.controller.getLoanById', err, res);
  }
};

exports.editLoanSchedule = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const loanId = Number(req.params.id);
    const [loanRows] = await conn.query('SELECT * FROM aura_loans WHERE id = ? LIMIT 1', [loanId]);
    const loan = loanRows?.[0];
    if (!loan) {
      conn.release();
      return res.status(404).json({ status: false, message: 'Loan not found' });
    }
    if (loan.status !== 'active') {
      conn.release();
      return res.status(400).json({ status: false, message: 'Only active loans can edit repayment schedules' });
    }

    const {
      term = loan.term,
      frequency = loan.frequency,
      interest_rate = loan.interest_rate,
      insurance_rate = loan.insurance_rate,
      interest_period = loan.interest_period,
      interest_method = loan.interest_method,
      payment_date = loan.payment_date,
      grace_interest_charge = loan.grace_interest_charge,
      items: customItems,
    } = req.body;

    const periodMap = await getInterestPeriodMap(conn);
    const settings = await getLoanSettings(conn);

    const [paidItems] = await conn.query(
      `SELECT * FROM aura_loan_items WHERE loan_id = ? AND status = 'paid' ORDER BY period ASC`,
      [loanId]
    );

    let newItems = [];
    if (Array.isArray(customItems) && customItems.length > 0) {
      newItems = customItems.map((it, idx) => ({
        period: Number(it.period || idx + 1),
        deadline: formatYMD(parseYMD(it.deadline)),
        payment: Number(it.payment || 0),
        principal: Number(it.principal || 0),
        interest: Number(it.interest || 0),
        insurance: Number(it.insurance || 0),
        fee_charge: Number(it.fee_charge || 0),
        penalty: Number(it.penalty || 0),
        balance: Number(it.balance || 0),
        paid: Number(it.paid || 0),
        status: it.status || 'pending',
      }));
    } else {
      const principalAlreadyPaid = (paidItems || []).reduce((s, r) => s + Number(r.principal || 0), 0);
      const remainingPrincipal = Math.max(0, Number(loan.principal_amount || 0) - principalAlreadyPaid);
      const remainingTerm = Math.max(1, Number(term) - (paidItems || []).length);
      const calc = computeLoanSchedule(
        {
          principal_amount: remainingPrincipal,
          interest_rate,
          insurance_rate,
          term: remainingTerm,
          frequency,
          interest_method,
          interest_period,
          grace_interest_charge: Math.max(0, Number(grace_interest_charge || 0) - (paidItems || []).length),
          first_payment_date: payment_date,
          currency: loan.currency,
          open_saturday: settings.loan_saturday_working,
          open_sunday: settings.loan_sunday_working,
        },
        periodMap
      );
      const startPeriod = (paidItems || []).length;
      newItems = calc.items.map((it, idx) => ({
        ...it,
        period: startPeriod + idx + 1,
        penalty: 0,
        paid: 0,
        status: 'pending',
      }));
    }

    await conn.beginTransaction();
    await conn.query(
      `UPDATE aura_loans SET
         term = ?, frequency = ?, interest_rate = ?, insurance_rate = ?,
         interest_period = ?, interest_method = ?, grace_interest_charge = ?,
         payment_date = ?, updated_by = ?, updated_at = NOW()
       WHERE id = ?`,
      [
        Number(term),
        Number(frequency),
        String(interest_rate),
        Number(insurance_rate || 0),
        Number(interest_period),
        Number(interest_method),
        Number(grace_interest_charge || 0),
        formatYMD(parseYMD(payment_date)),
        req.user?.id || 1,
        loanId,
      ]
    );

    if (Array.isArray(customItems) && customItems.length > 0 && req.body.replace_all) {
      await conn.query('DELETE FROM aura_loan_items WHERE loan_id = ?', [loanId]);
    } else {
      await conn.query(`DELETE FROM aura_loan_items WHERE loan_id = ? AND status != 'paid'`, [loanId]);
    }

    for (const row of newItems) {
      await conn.query(
        `INSERT INTO aura_loan_items (loan_id, deadline, period, payment, principal, interest, insurance, penalty, fee_charge, balance, paid, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          loanId,
          row.deadline,
          row.period,
          row.payment,
          row.principal,
          row.interest,
          row.insurance || 0,
          row.penalty || 0,
          row.fee_charge || 0,
          row.balance,
          row.paid || 0,
          row.status || 'pending',
        ]
      );
    }

    await syncLoanOverallStatus(loanId, conn);
    await conn.commit();
    res.json({ status: true, message: 'Loan repayment schedule updated successfully' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    logError('aura_loans.controller.editLoanSchedule', err, res);
  } finally {
    conn.release();
  }
};

exports.suspendLoan = async (req, res) => {
  try {
    const loanId = Number(req.params.id);
    const [rows] = await db.query('SELECT id, status FROM aura_loans WHERE id = ? LIMIT 1', [loanId]);
    const loan = rows?.[0];
    if (!loan) return res.status(404).json({ status: false, message: 'Loan not found' });

    const unsuspend = req.body.unsuspend ?? (loan.status === 'suspended');
    const nextStatus = unsuspend ? 'active' : 'suspended';
    await db.query('UPDATE aura_loans SET status = ?, updated_by = ?, updated_at = NOW() WHERE id = ?', [
      nextStatus,
      req.user?.id || 1,
      loanId,
    ]);
    res.json({ status: true, message: `Loan marked as ${nextStatus}`, loan_status: nextStatus });
  } catch (err) {
    logError('aura_loans.controller.suspendLoan', err, res);
  }
};

exports.createLoan = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const b = req.body || {};
    const appId = b.application_id ? Number(b.application_id) : null;
    let application = null;

    if (appId) {
      const [appRows] = await conn.query('SELECT * FROM aura_loan_applications WHERE id = ? LIMIT 1', [appId]);
      application = appRows?.[0];
      if (!application) {
        conn.release();
        return res.status(404).json({ status: false, message: 'Loan application not found' });
      }
      const [existingLoans] = await conn.query('SELECT id, reference_no FROM aura_loans WHERE application_id = ? LIMIT 1', [appId]);
      if (existingLoans?.length) {
        conn.release();
        return res.status(400).json({
          status: false,
          message: `Application already has loan ${existingLoans[0].reference_no || `#${existingLoans[0].id}`}`,
        });
      }
      if (application.status === 'declined') {
        conn.release();
        return res.status(400).json({ status: false, message: 'Declined application must be approved before creating a loan' });
      }
      if (application.status !== 'approved' && application.status !== 'completed' && !b.auto_approve) {
        conn.release();
        return res.status(400).json({ status: false, message: 'Application must be approved before creating a loan' });
      }
    }

    const src = application || b;
    const borrowerId = Number(b.borrower_id ?? src.borrower_id);
    if (!borrowerId) {
      conn.release();
      return res.status(400).json({ status: false, message: 'Borrower is required' });
    }

    const [borRows] = await conn.query('SELECT first_name, last_name FROM aura_loan_borrowers WHERE id = ? LIMIT 1', [borrowerId]);
    const borrowerObj = borRows?.[0];
    const borrowerName = borrowerObj
      ? `${borrowerObj.first_name || ''} ${borrowerObj.last_name || ''}`.trim()
      : (src.borrower || b.borrower || 'Borrower');

    const billerId = Number(b.biller_id ?? src.biller_id ?? 0);
    let billerName = src.biller || b.biller || '';
    if (billerId) {
      const [bilRows] = await conn.query('SELECT name, company FROM aura_companies WHERE id = ? LIMIT 1', [billerId]);
      if (bilRows?.[0]) billerName = bilRows[0].company || bilRows[0].name || billerName;
    }

    const principalAmount = Number(b.principal_amount ?? src.principal_amount ?? 0);
    if (principalAmount <= 0) {
      conn.release();
      return res.status(400).json({ status: false, message: 'Principal amount must be greater than zero' });
    }

    const [periodMap, settings] = await Promise.all([getInterestPeriodMap(), getLoanSettings(conn)]);
    const currency = b.currency || src.currency || 'USD';
    const interestRate = Number(b.interest_rate ?? src.interest_rate ?? 0);
    const insuranceRate = Number(b.insurance_rate ?? src.insurance_rate ?? 0);
    const interestPeriod = Number(b.interest_period ?? src.interest_period ?? 1);
    const interestMethod = Number(b.interest_method ?? src.interest_method ?? 1);
    const gracePeriods = Number(b.grace_interest_charge ?? src.grace_interest_charge ?? 0);
    const term = Math.max(1, Number(b.term ?? src.term ?? 12));
    const frequency = Math.max(1, Number(b.frequency ?? src.frequency ?? 30));
    const firstPaymentDate = (b.first_payment_date || b.payment_date || src.first_payment_date || new Date()).toString().slice(0, 10);
    const initialStatus = b.initial_status === 'active' ? 'active' : 'pending';
    const disburseDate = b.disbursement_date || b.disbursed_at || new Date().toISOString().slice(0, 10);
    const paidBy = b.paid_by || 'cash';
    const userId = req.user?.id || 1;

    const chargeIdsRaw = b.charge_ids !== undefined ? b.charge_ids : src.charge_ids;
    const rawAdminFee = b.admin_fee !== undefined ? b.admin_fee : src.admin_fee;
    const adminFeeAmount = parseAdminFee(rawAdminFee, principalAmount);
    const feeChargeAmount = await computeSelectedChargesFee(chargeIdsRaw, principalAmount, conn);
    const disburseAmount = roundMoney(principalAmount - feeChargeAmount, 2);

    const scheduleResult = computeLoanSchedule(
      {
        principal_amount: principalAmount,
        interest_rate: interestRate,
        insurance_rate: insuranceRate,
        interest_period: interestPeriod,
        interest_method: interestMethod,
        grace_interest_charge: gracePeriods,
        term,
        frequency,
        first_payment_date: firstPaymentDate,
        currency,
        open_saturday: b.open_saturday ?? settings.loan_saturday_working,
        open_sunday: b.open_sunday ?? settings.loan_sunday_working,
        custom_items: b.custom_items,
        use_custom_items: b.use_custom_items,
      },
      periodMap
    );

    const loanRef = b.reference_no || (await generateReference(settings.loan_prefix || 'LN', 'aura_loans', conn));
    const normalizedChargeIds = Array.isArray(chargeIdsRaw)
      ? JSON.stringify(chargeIdsRaw)
      : (chargeIdsRaw ? String(chargeIdsRaw) : null);

    await conn.beginTransaction();
    const [loanRes] = await conn.query(
      `INSERT INTO aura_loans
       (date, application_id, biller_id, biller, reference_no, borrower_id, borrower,
        principal_amount, currency, interest_rate, insurance_rate, interest_period, interest_method,
        grace_interest_charge, term, frequency, payment_date, loan_product_id, borrower_type_id,
        loan_officer_id, teller_id, disburse_amount, fee_charge_amount, disbursed_at, disbursed_by,
        created_by, updated_by, updated_at, status, admin_fee, admin_fee_amount, charge_ids,
        budget_id, cycle, late_repayment_penalty_recurring, late_repayment_penalty_calculate,
        late_repayment_penalty_amount, late_repayment_penalty_period, note, paid_by)
       VALUES (NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        appId,
        billerId,
        billerName,
        loanRef,
        borrowerId,
        borrowerName,
        principalAmount,
        currency,
        String(interestRate),
        insuranceRate,
        interestPeriod,
        interestMethod,
        gracePeriods,
        term,
        frequency,
        firstPaymentDate,
        b.loan_product_id ?? src.loan_product_id ?? null,
        b.borrower_type_id ?? src.borrower_type_id ?? null,
        b.loan_officer_id ?? src.loan_officer_id ?? null,
        b.teller_id ?? src.teller_id ?? userId,
        disburseAmount,
        feeChargeAmount,
        initialStatus === 'active' ? disburseDate : null,
        initialStatus === 'active' ? userId : null,
        userId,
        userId,
        initialStatus,
        rawAdminFee !== undefined && rawAdminFee !== null ? String(rawAdminFee) : '',
        adminFeeAmount,
        normalizedChargeIds,
        b.budget_id ? Number(b.budget_id) : null,
        Number(b.cycle ?? src.cycle ?? 1),
        Number(b.late_repayment_penalty_recurring ?? src.late_repayment_penalty_recurring ?? 0),
        Number(b.late_repayment_penalty_calculate ?? src.late_repayment_penalty_calculate ?? 0),
        Number(b.late_repayment_penalty_amount ?? src.late_repayment_penalty_amount ?? 0),
        Number(b.late_repayment_penalty_period ?? src.late_repayment_penalty_period ?? 0),
        b.note ?? src.note ?? '',
        paidBy,
      ]
    );
    const loanId = loanRes.insertId;

    for (const item of scheduleResult.items || []) {
      await conn.query(
        `INSERT INTO aura_loan_items
         (loan_id, deadline, period, payment, principal, interest, penalty, fee_charge, balance, paid, status, insurance, payoff, note)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, 0, 'pending', ?, 0, '')`,
        [
          loanId,
          item.deadline,
          item.period,
          item.payment,
          item.principal,
          item.interest,
          item.fee_charge || 0,
          item.balance,
          item.insurance || 0,
        ]
      );
    }

    if (initialStatus === 'active') {
      const disbRef = await generateReference(settings.payment_prefix || 'LPAY', 'aura_payments', conn);
      await conn.query(
        `INSERT INTO aura_payments
         (date, biller_id, loan_id, reference_no, voucher_no, paid_by, amount, amount_usd, amount_khr, amount_thb,
          currency, created_by, updated_by, type, note, commission_product, commission_amount)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sent', ?, 0, 0)`,
        [
          disburseDate,
          billerId,
          loanId,
          disbRef,
          disbRef,
          paidBy,
          disburseAmount,
          currency === 'USD' ? disburseAmount : 0,
          currency === 'KHR' ? disburseAmount : 0,
          currency === 'THB' || currency === 'BAHT' ? disburseAmount : 0,
          currency,
          userId,
          userId,
          `Loan Disbursement (${loanRef})`,
        ]
      );
    }

    if (appId) {
      await conn.query(
        `UPDATE aura_loan_applications SET status = 'completed', updated_by = ?, updated_at = NOW() WHERE id = ?`,
        [userId, appId]
      );
    }

    await conn.commit();
    res.json({
      status: true,
      message:
        initialStatus === 'pending'
          ? `Loan ${loanRef} created as Pending Approval`
          : `Loan ${loanRef} created & disbursed successfully`,
      data: { loan_id: loanId, reference_no: loanRef, status: initialStatus },
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    logError('aura_loans.controller.createLoan', err, res);
  } finally {
    conn.release();
  }
};

exports.approveLoan = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const loanId = Number(req.params.id);
    const [rows] = await conn.query('SELECT * FROM aura_loans WHERE id = ? LIMIT 1', [loanId]);
    const loan = rows?.[0];
    if (!loan) {
      conn.release();
      return res.status(404).json({ status: false, message: 'Loan not found' });
    }

    const userId = req.user?.id || 1;
    const unapprove = Boolean(req.body?.unapprove);

    if (unapprove) {
      if (loan.status !== 'active') {
        conn.release();
        return res.status(400).json({ status: false, message: 'Only active loans can be unapproved back to pending' });
      }
      const [[payInfo]] = await conn.query(
        `SELECT COUNT(*) AS cnt FROM aura_payments WHERE loan_id = ? AND type = 'received'`,
        [loanId]
      );
      const [[itemInfo]] = await conn.query(
        `SELECT COALESCE(SUM(paid), 0) AS total_paid FROM aura_loan_items WHERE loan_id = ?`,
        [loanId]
      );
      if (Number(payInfo?.cnt || 0) > 0 || Number(itemInfo?.total_paid || 0) > 0) {
        conn.release();
        return res.status(400).json({
          status: false,
          message: 'Cannot unapprove a loan that already has repayments recorded',
        });
      }

      await conn.beginTransaction();
      await conn.query(`DELETE FROM aura_payments WHERE loan_id = ? AND type = 'sent'`, [loanId]);
      await conn.query(
        `UPDATE aura_loans SET status = 'pending', disbursed_at = NULL, disbursed_by = NULL, updated_by = ?, updated_at = NOW() WHERE id = ?`,
        [userId, loanId]
      );
      await conn.commit();
      return res.json({ status: true, message: `Loan ${loan.reference_no} moved back to Pending`, loan_status: 'pending' });
    }

    if (!['pending', 'declined'].includes(loan.status)) {
      conn.release();
      return res.status(400).json({ status: false, message: `Loan with status '${loan.status}' cannot be approved` });
    }

    const [periodMap, settings] = await Promise.all([getInterestPeriodMap(), getLoanSettings(conn)]);
    const disburseDate = req.body?.disbursement_date || loan.disbursed_at || new Date().toISOString().slice(0, 10);
    const paidBy = req.body?.paid_by || loan.paid_by || 'cash';
    const budgetId = req.body?.budget_id !== undefined ? (req.body.budget_id ? Number(req.body.budget_id) : null) : loan.budget_id;
    const firstPayDate = req.body?.first_payment_date || loan.payment_date || disburseDate;

    await conn.beginTransaction();
    const [[itemCntRow]] = await conn.query(`SELECT COUNT(*) AS cnt FROM aura_loan_items WHERE loan_id = ?`, [loanId]);
    if (Number(itemCntRow?.cnt || 0) === 0 || req.body?.recalculate) {
      await conn.query(`DELETE FROM aura_loan_items WHERE loan_id = ?`, [loanId]);
      const sched = computeLoanSchedule(
        {
          principal_amount: loan.principal_amount,
          interest_rate: loan.interest_rate,
          insurance_rate: loan.insurance_rate,
          interest_period: loan.interest_period,
          interest_method: loan.interest_method,
          grace_interest_charge: loan.grace_interest_charge,
          term: loan.term,
          frequency: loan.frequency,
          first_payment_date: String(firstPayDate).slice(0, 10),
          currency: loan.currency,
          open_saturday: settings.loan_saturday_working,
          open_sunday: settings.loan_sunday_working,
        },
        periodMap
      );
      for (const item of sched.items || []) {
        await conn.query(
          `INSERT INTO aura_loan_items
           (loan_id, deadline, period, payment, principal, interest, penalty, fee_charge, balance, paid, status, insurance, payoff, note)
           VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, 0, 'pending', ?, 0, '')`,
          [
            loanId,
            item.deadline,
            item.period,
            item.payment,
            item.principal,
            item.interest,
            item.fee_charge || 0,
            item.balance,
            item.insurance || 0,
          ]
        );
      }
    }

    const [[sentRow]] = await conn.query(
      `SELECT id FROM aura_payments WHERE loan_id = ? AND type = 'sent' LIMIT 1`,
      [loanId]
    );
    if (!sentRow) {
      const disbAmount = roundMoney(
        Number(loan.disburse_amount ?? Number(loan.principal_amount || 0) - Number(loan.fee_charge_amount || 0)),
        2
      );
      const cur = loan.currency || 'USD';
      const disbRef = await generateReference(settings.payment_prefix || 'LPAY', 'aura_payments', conn);
      await conn.query(
        `INSERT INTO aura_payments
         (date, biller_id, loan_id, reference_no, voucher_no, paid_by, amount, amount_usd, amount_khr, amount_thb,
          currency, created_by, updated_by, type, note, commission_product, commission_amount)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sent', ?, 0, 0)`,
        [
          disburseDate,
          loan.biller_id || 0,
          loanId,
          disbRef,
          disbRef,
          paidBy,
          disbAmount,
          cur === 'USD' ? disbAmount : 0,
          cur === 'KHR' ? disbAmount : 0,
          cur === 'THB' || cur === 'BAHT' ? disbAmount : 0,
          cur,
          userId,
          userId,
          req.body?.note || `Loan Disbursement Approved (${loan.reference_no})`,
        ]
      );
    }

    await conn.query(
      `UPDATE aura_loans
       SET status = 'active', disbursed_at = ?, disbursed_by = ?, paid_by = ?, budget_id = ?,
           payment_date = COALESCE(?, payment_date), updated_by = ?, updated_at = NOW()
       WHERE id = ?`,
      [disburseDate, userId, paidBy, budgetId, firstPayDate ? String(firstPayDate).slice(0, 10) : null, userId, loanId]
    );

    await conn.commit();
    res.json({
      status: true,
      message: `Loan ${loan.reference_no} approved & activated`,
      loan_status: 'active',
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    logError('aura_loans.controller.approveLoan', err, res);
  } finally {
    conn.release();
  }
};

exports.declineLoan = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const loanId = Number(req.params.id);
    const [rows] = await conn.query('SELECT * FROM aura_loans WHERE id = ? LIMIT 1', [loanId]);
    const loan = rows?.[0];
    if (!loan) {
      conn.release();
      return res.status(404).json({ status: false, message: 'Loan not found' });
    }

    const userId = req.user?.id || 1;
    if (req.body?.undecline) {
      await conn.query(
        `UPDATE aura_loans SET status = 'pending', updated_by = ?, updated_at = NOW() WHERE id = ?`,
        [userId, loanId]
      );
      conn.release();
      return res.json({ status: true, message: `Loan ${loan.reference_no} restored to Pending`, loan_status: 'pending' });
    }

    const [[payInfo]] = await conn.query(
      `SELECT COUNT(*) AS cnt FROM aura_payments WHERE loan_id = ? AND type = 'received'`,
      [loanId]
    );
    const [[itemInfo]] = await conn.query(
      `SELECT COALESCE(SUM(paid), 0) AS total_paid FROM aura_loan_items WHERE loan_id = ?`,
      [loanId]
    );
    if (Number(payInfo?.cnt || 0) > 0 || Number(itemInfo?.total_paid || 0) > 0) {
      conn.release();
      return res.status(400).json({ status: false, message: 'Cannot decline a loan that already has repayments' });
    }

    await conn.beginTransaction();
    await conn.query(`DELETE FROM aura_payments WHERE loan_id = ? AND type = 'sent'`, [loanId]);
    await conn.query(
      `UPDATE aura_loans SET status = 'declined', disbursed_at = NULL, disbursed_by = NULL, updated_by = ?, updated_at = NOW() WHERE id = ?`,
      [userId, loanId]
    );
    await conn.commit();

    res.json({ status: true, message: `Loan ${loan.reference_no} marked as declined`, loan_status: 'declined' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    logError('aura_loans.controller.declineLoan', err, res);
  } finally {
    conn.release();
  }
};

exports.payoffLoan = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const loanId = Number(req.params.id);
    const [rows] = await conn.query('SELECT * FROM aura_loans WHERE id = ? LIMIT 1', [loanId]);
    const loan = rows?.[0];
    if (!loan) {
      conn.release();
      return res.status(404).json({ status: false, message: 'Loan not found' });
    }
    if (loan.status !== 'active') {
      conn.release();
      return res.status(400).json({ status: false, message: 'Only active loans can be paid off early' });
    }

    const [openItems] = await conn.query(
      `SELECT * FROM aura_loan_items WHERE loan_id = ? AND status != 'paid' ORDER BY period ASC`,
      [loanId]
    );
    const [paidRows] = await conn.query(
      `SELECT COALESCE(SUM(amount), 0) AS principal_paid FROM aura_payments WHERE loan_id = ? AND type = 'received'`,
      [loanId]
    );

    const principalPaid = Number(paidRows?.[0]?.principal_paid || 0);
    const remainingPrincipal = roundMoney(Math.max(0, Number(loan.principal_amount || 0) - principalPaid), 2);
    const remainingInterest = req.body.include_interest === false
      ? 0
      : roundMoney((openItems || []).reduce((s, r) => s + Number(r.interest || 0), 0), 2);
    const remainingPenalty = req.body.waive_penalty
      ? 0
      : roundMoney((openItems || []).reduce((s, r) => s + Number(r.penalty || 0), 0), 2);
    const remainingFee = roundMoney((openItems || []).reduce((s, r) => s + Number(r.fee_charge || 0), 0), 2);

    const payPrincipal = req.body.principal_amount !== undefined ? Number(req.body.principal_amount) : remainingPrincipal;
    const payInterest = req.body.interest_amount !== undefined ? Number(req.body.interest_amount) : remainingInterest;
    const payPenalty = req.body.penalty_amount !== undefined ? Number(req.body.penalty_amount) : remainingPenalty;
    const payFee = req.body.fee_amount !== undefined ? Number(req.body.fee_amount) : remainingFee;
    const paidBy = req.body.paid_by || 'cash';
    const settings = await getLoanSettings(conn);
    const refNo = req.body.reference_no || (await generateReference(settings.payment_prefix || 'LPAY', 'aura_payments', conn));

    await conn.beginTransaction();
    await conn.query(
      `INSERT INTO aura_payments
       (date, biller_id, loan_id, loan_item_id, reference_no, voucher_no, paid_by, amount, interest_paid, penalty_paid, fee_charge, payoff, type, note, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'received', ?, ?)`,
      [
        req.body.date || new Date(),
        loan.biller_id,
        loanId,
        openItems?.[0]?.id || null,
        refNo,
        refNo,
        paidBy,
        payPrincipal,
        payInterest,
        payPenalty,
        payFee,
        req.body.note || `Early Payoff Settlement (${loan.reference_no})`,
        req.user?.id || 1,
      ]
    );

    await conn.query(
      `UPDATE aura_loan_items
       SET status = 'paid', payoff = 1, paid = payment + penalty
       WHERE loan_id = ? AND status != 'paid'`,
      [loanId]
    );
    await conn.query(`UPDATE aura_loans SET status = 'payoff', updated_by = ?, updated_at = NOW() WHERE id = ?`, [
      req.user?.id || 1,
      loanId,
    ]);
    await conn.commit();

    res.json({
      status: true,
      message: 'Loan paid off and settled successfully',
      data: { reference_no: refNo, total_settled: roundMoney(payPrincipal + payInterest + payPenalty + payFee, 2) },
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    logError('aura_loans.controller.payoffLoan', err, res);
  } finally {
    conn.release();
  }
};

exports.deleteLoan = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const loanId = Number(req.params.id);
    await conn.beginTransaction();
    await conn.query('DELETE FROM aura_payments WHERE loan_id = ?', [loanId]);
    await conn.query('DELETE FROM aura_loan_items WHERE loan_id = ?', [loanId]);
    const [result] = await conn.query('DELETE FROM aura_loans WHERE id = ?', [loanId]);
    await conn.commit();
    if (!result.affectedRows) return res.status(404).json({ status: false, message: 'Loan not found' });
    res.json({ status: true, message: 'Loan deleted successfully' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    logError('aura_loans.controller.deleteLoan', err, res);
  } finally {
    conn.release();
  }
};

// ---------------------------------------------------------------------------
// 3. APPLICATIONS WORKFLOW + DISBURSEMENT + QUICK LOAN
// ---------------------------------------------------------------------------
exports.getApplications = async (req, res) => {
  try {
    const { search, status, biller_id, borrower_id } = req.query;
    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(la.reference_no LIKE ? OR la.borrower LIKE ? OR lb.code LIKE ? OR lb.phone LIKE ?)');
      const pat = `%${search}%`;
      params.push(pat, pat, pat, pat);
    }
    if (status && status !== 'all') {
      where.push('la.status = ?');
      params.push(status);
    }
    if (biller_id && biller_id !== 'all') {
      where.push('la.biller_id = ?');
      params.push(Number(biller_id));
    }
    if (borrower_id) {
      where.push('la.borrower_id = ?');
      params.push(Number(borrower_id));
    }

    const [rows] = await db.query(
      `SELECT la.*,
              lb.code AS borrower_code,
              lb.phone AS borrower_phone,
              lb.gender AS borrower_gender,
              lp.name AS product_name,
              im.name AS interest_method_name,
              ip.name AS interest_period_name,
              lbt.name AS borrower_type_name,
              CONCAT_WS(' ', uo.first_name, uo.last_name) AS loan_officer_name,
              CONCAT_WS(' ', ut.first_name, ut.last_name) AS teller_name,
              (SELECT COUNT(*) FROM aura_loan_collaterals lc WHERE lc.application_id = la.id) AS collaterals_count,
              (SELECT COUNT(*) FROM aura_loan_borrowers lg WHERE lg.application_id = la.id AND lg.type = 'Guarantor') AS guarantors_count,
              (SELECT l.id FROM aura_loans l WHERE l.application_id = la.id LIMIT 1) AS disbursed_loan_id
       FROM aura_loan_applications la
       LEFT JOIN aura_loan_borrowers lb ON lb.id = la.borrower_id
       LEFT JOIN aura_loan_products lp ON lp.id = la.loan_product_id
       LEFT JOIN aura_interest_method im ON im.id = la.interest_method
       LEFT JOIN aura_interest_period ip ON ip.id = la.interest_period
       LEFT JOIN aura_loan_borrower_types lbt ON lbt.id = la.borrower_type_id
       LEFT JOIN aura_users uo ON uo.id = la.loan_officer_id
       LEFT JOIN aura_users ut ON ut.id = la.teller_id
       WHERE ${where.join(' AND ')}
       ORDER BY la.id DESC`,
      params
    );

    res.json({ status: true, data: rows || [] });
  } catch (err) {
    logError('aura_loans.controller.getApplications', err, res);
  }
};

exports.getApplicationById = async (req, res) => {
  try {
    const appId = Number(req.params.id);
    const [rows] = await db.query(
      `SELECT la.*,
              lp.name AS product_name,
              im.name AS interest_method_name,
              ip.name AS interest_period_name,
              f.description AS frequency_name,
              lbt.name AS borrower_type_name,
              CONCAT_WS(' ', uo.first_name, uo.last_name) AS loan_officer_name,
              CONCAT_WS(' ', ut.first_name, ut.last_name) AS teller_name
       FROM aura_loan_applications la
       LEFT JOIN aura_loan_products lp ON lp.id = la.loan_product_id
       LEFT JOIN aura_interest_method im ON im.id = la.interest_method
       LEFT JOIN aura_interest_period ip ON ip.id = la.interest_period
       LEFT JOIN aura_frequency f ON f.day = la.frequency
       LEFT JOIN aura_loan_borrower_types lbt ON lbt.id = la.borrower_type_id
       LEFT JOIN aura_users uo ON uo.id = la.loan_officer_id
       LEFT JOIN aura_users ut ON ut.id = la.teller_id
       WHERE la.id = ? LIMIT 1`,
      [appId]
    );
    const application = rows?.[0];
    if (!application) return res.status(404).json({ status: false, message: 'Application not found' });

    const [[borrowers], [collaterals], [guarantors], [adminFees], periodMap, settings] = await Promise.all([
      db.query(
        `SELECT lb.*, lws.name AS working_status_name, lut.name AS unique_type_name
         FROM aura_loan_borrowers lb
         LEFT JOIN aura_loan_working_status lws ON lws.id = lb.working_status
         LEFT JOIN aura_loan_unique_types lut ON lut.id = lb.unique_type_id
         WHERE lb.id = ? LIMIT 1`,
        [application.borrower_id]
      ),
      db.query('SELECT * FROM aura_loan_collaterals WHERE application_id = ? ORDER BY id DESC', [appId]),
      db.query(
        `SELECT lb.*, lut.name AS unique_type_name, lws.name AS working_status_name
         FROM aura_loan_borrowers lb
         LEFT JOIN aura_loan_unique_types lut ON lut.id = lb.unique_type_id
         LEFT JOIN aura_loan_working_status lws ON lws.id = lb.working_status
         WHERE lb.application_id = ? AND lb.type = 'Guarantor'
         ORDER BY lb.id DESC`,
        [appId]
      ),
      db.query('SELECT * FROM aura_loan_charge WHERE application_id = ? ORDER BY id DESC', [appId]).catch(() => [[]]),
      getInterestPeriodMap(),
      getLoanSettings(),
    ]);

    const schedulePreview = computeLoanSchedule(
      {
        principal_amount: application.principal_amount,
        interest_rate: application.interest_rate,
        insurance_rate: application.insurance_rate,
        term: application.term,
        frequency: application.frequency,
        interest_method: application.interest_method,
        interest_period: application.interest_period,
        grace_interest_charge: application.grace_interest_charge,
        first_payment_date: application.first_payment_date || formatYMD(new Date()),
        currency: application.currency,
        open_saturday: settings.loan_saturday_working,
        open_sunday: settings.loan_sunday_working,
      },
      periodMap
    );

    const chargesFee = await computeSelectedChargesFee(application.charge_ids, application.principal_amount);

    res.json({
      status: true,
      data: {
        application,
        borrower: borrowers?.[0] || null,
        collaterals: collaterals || [],
        guarantors: guarantors || [],
        admin_fees: adminFees || [],
        schedule_preview: schedulePreview,
        charges_fee: chargesFee,
      },
    });
  } catch (err) {
    logError('aura_loans.controller.getApplicationById', err, res);
  }
};

exports.createApplication = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const body = req.body;
    const borrowerId = Number(body.borrower_id);
    if (!borrowerId) {
      conn.release();
      return res.status(400).json({ status: false, message: 'Borrower is required' });
    }

    const [bRows] = await conn.query('SELECT * FROM aura_loan_borrowers WHERE id = ? LIMIT 1', [borrowerId]);
    const borrowerObj = bRows?.[0];
    if (!borrowerObj) {
      conn.release();
      return res.status(404).json({ status: false, message: 'Borrower not found' });
    }

    const settings = await getLoanSettings(conn);
    const billerId = Number(body.biller_id || settings.default_biller || 3);
    const [blRows] = await conn.query('SELECT id, name, company FROM aura_companies WHERE id = ? LIMIT 1', [billerId]);
    const billerName = blRows?.[0]?.company && blRows[0].company !== '-' ? blRows[0].company : blRows?.[0]?.name || 'Aura Branch';

    const principalAmount = Number(body.principal_amount || 0);
    const adminFeeRaw = body.admin_fee !== undefined ? String(body.admin_fee) : '';
    const adminFeeAmount = parseAdminFee(adminFeeRaw, principalAmount);
    const referenceNo = body.reference_no || (await generateReference(settings.app_prefix || 'APP', 'aura_loan_applications', conn));
    const chargeIdsJson = Array.isArray(body.charge_ids) ? JSON.stringify(body.charge_ids) : (body.charge_ids || null);
    const borrowerFullName = `${borrowerObj.first_name || ''} ${borrowerObj.last_name || ''}`.trim();

    await conn.beginTransaction();
    const [appRes] = await conn.query(
      `INSERT INTO aura_loan_applications
       (date, biller_id, biller, reference_no, borrower_id, borrower, principal_amount, currency,
        interest_rate, interest_period, interest_method, insurance_rate, grace_interest_charge,
        term, frequency, loan_product_id, borrower_type_id, loan_officer_id, teller_id,
        admin_fee, admin_fee_amount, first_payment_date, charge_ids,
        late_repayment_penalty_recurring, late_repayment_penalty_calculate,
        late_repayment_penalty_amount, late_repayment_penalty_period, note, created_by, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        body.date || new Date(),
        billerId,
        billerName,
        referenceNo,
        borrowerId,
        borrowerFullName,
        principalAmount,
        body.currency || settings.default_currency || 'USD',
        String(body.interest_rate ?? 0),
        Number(body.interest_period || 1),
        Number(body.interest_method || 1),
        Number(body.insurance_rate || 0),
        Number(body.grace_interest_charge || 0),
        Number(body.term || 12),
        Number(body.frequency || 30),
        body.loan_product_id ? Number(body.loan_product_id) : null,
        body.borrower_type_id ? Number(body.borrower_type_id) : null,
        body.loan_officer_id ? Number(body.loan_officer_id) : (req.user?.id || 1),
        body.teller_id ? Number(body.teller_id) : (req.user?.id || 1),
        adminFeeRaw || null,
        adminFeeAmount,
        body.first_payment_date ? formatYMD(parseYMD(body.first_payment_date)) : null,
        chargeIdsJson,
        Number(body.late_repayment_penalty_recurring || 0),
        Number(body.late_repayment_penalty_calculate || 0),
        Number(body.late_repayment_penalty_amount || 0),
        Number(body.late_repayment_penalty_period || 0),
        body.note || null,
        req.user?.id || 1,
        body.status || 'applied',
      ]
    );
    const applicationId = appRes.insertId;

    // Insert admin fee ledger row matching amy_moto if adminFeeAmount > 0
    if (adminFeeAmount > 0) {
      await conn.query(
        `INSERT INTO aura_loan_charge
         (created_at, reference_no, biller_id, borrower_id, application_id, currency, admin_fee, total_amount, amount_paid, principal_amount, loan_officer_id, created_by, charge_status)
         VALUES (NOW(), ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'pending')`,
        [
          referenceNo,
          billerId,
          borrowerId,
          applicationId,
          body.currency || 'USD',
          adminFeeRaw,
          adminFeeAmount,
          principalAmount,
          body.loan_officer_id ? Number(body.loan_officer_id) : (req.user?.id || 1),
          req.user?.id || 1,
        ]
      );
    }

    // Optional initial collaterals
    if (Array.isArray(body.collaterals)) {
      for (const c of body.collaterals) {
        if (!c?.name) continue;
        await conn.query(
          `INSERT INTO aura_loan_collaterals (application_id, name, value, description, model, serial_number, registered_date, registered_by)
           VALUES (?, ?, ?, ?, ?, ?, NOW(), ?)`,
          [applicationId, c.name, Number(c.value || 0), c.description || '', c.model || '', c.serial_number || '', String(req.user?.id || 1)]
        );
      }
    }

    // Optional initial guarantors
    if (Array.isArray(body.guarantors)) {
      for (const g of body.guarantors) {
        if (!g?.first_name && !g?.last_name) continue;
        await conn.query(
          `INSERT INTO aura_loan_borrowers
           (application_id, type, unique_type_id, unique_no, code, first_name, last_name, gender, phone, email, relationship, address, note, created_by, created_at, status)
           VALUES (?, 'Guarantor', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), 'active')`,
          [
            applicationId,
            g.unique_type_id ? Number(g.unique_type_id) : 1,
            g.unique_no || '',
            `GR-${applicationId}-${Math.floor(100 + Math.random() * 900)}`,
            g.first_name || '',
            g.last_name || '',
            g.gender || 'male',
            g.phone || '',
            g.email || '',
            g.relationship || '',
            g.address || '',
            g.note || '',
            req.user?.id || 1,
          ]
        );
      }
    }

    await conn.commit();
    res.json({
      status: true,
      message: 'Loan application created successfully',
      data: { id: applicationId, reference_no: referenceNo },
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    logError('aura_loans.controller.createApplication', err, res);
  } finally {
    conn.release();
  }
};

exports.updateApplication = async (req, res) => {
  try {
    const appId = Number(req.params.id);
    const body = req.body;
    const [existingRows] = await db.query('SELECT * FROM aura_loan_applications WHERE id = ? LIMIT 1', [appId]);
    const existing = existingRows?.[0];
    if (!existing) return res.status(404).json({ status: false, message: 'Application not found' });

    const principalAmount = Number(body.principal_amount ?? existing.principal_amount);
    const adminFeeRaw = body.admin_fee !== undefined ? String(body.admin_fee) : (existing.admin_fee || '');
    const adminFeeAmount = parseAdminFee(adminFeeRaw, principalAmount);
    const chargeIdsJson = Array.isArray(body.charge_ids) ? JSON.stringify(body.charge_ids) : (body.charge_ids ?? existing.charge_ids);

    let borrowerName = existing.borrower;
    if (body.borrower_id && Number(body.borrower_id) !== Number(existing.borrower_id)) {
      const [bRows] = await db.query('SELECT first_name, last_name FROM aura_loan_borrowers WHERE id = ? LIMIT 1', [Number(body.borrower_id)]);
      if (bRows?.[0]) borrowerName = `${bRows[0].first_name || ''} ${bRows[0].last_name || ''}`.trim();
    }

    await db.query(
      `UPDATE aura_loan_applications SET
         borrower_id = ?, borrower = ?, biller_id = ?, principal_amount = ?, currency = ?,
         interest_rate = ?, interest_period = ?, interest_method = ?, insurance_rate = ?,
         grace_interest_charge = ?, term = ?, frequency = ?, loan_product_id = ?,
         borrower_type_id = ?, loan_officer_id = ?, teller_id = ?,
         admin_fee = ?, admin_fee_amount = ?, first_payment_date = ?, charge_ids = ?,
         late_repayment_penalty_recurring = ?, late_repayment_penalty_calculate = ?,
         late_repayment_penalty_amount = ?, late_repayment_penalty_period = ?,
         note = ?, updated_by = ?, updated_at = NOW()
       WHERE id = ?`,
      [
        Number(body.borrower_id ?? existing.borrower_id),
        borrowerName,
        Number(body.biller_id ?? existing.biller_id),
        principalAmount,
        body.currency ?? existing.currency,
        String(body.interest_rate ?? existing.interest_rate),
        Number(body.interest_period ?? existing.interest_period),
        Number(body.interest_method ?? existing.interest_method),
        Number(body.insurance_rate ?? existing.insurance_rate ?? 0),
        Number(body.grace_interest_charge ?? existing.grace_interest_charge ?? 0),
        Number(body.term ?? existing.term),
        Number(body.frequency ?? existing.frequency),
        body.loan_product_id !== undefined ? Number(body.loan_product_id) : existing.loan_product_id,
        body.borrower_type_id !== undefined ? Number(body.borrower_type_id) : existing.borrower_type_id,
        body.loan_officer_id !== undefined ? Number(body.loan_officer_id) : existing.loan_officer_id,
        body.teller_id !== undefined ? Number(body.teller_id) : existing.teller_id,
        adminFeeRaw || null,
        adminFeeAmount,
        body.first_payment_date ? formatYMD(parseYMD(body.first_payment_date)) : existing.first_payment_date,
        chargeIdsJson,
        Number(body.late_repayment_penalty_recurring ?? existing.late_repayment_penalty_recurring ?? 0),
        Number(body.late_repayment_penalty_calculate ?? existing.late_repayment_penalty_calculate ?? 0),
        Number(body.late_repayment_penalty_amount ?? existing.late_repayment_penalty_amount ?? 0),
        Number(body.late_repayment_penalty_period ?? existing.late_repayment_penalty_period ?? 0),
        body.note ?? existing.note,
        req.user?.id || 1,
        appId,
      ]
    );

    res.json({ status: true, message: 'Loan application updated successfully' });
  } catch (err) {
    logError('aura_loans.controller.updateApplication', err, res);
  }
};

exports.approveApplication = async (req, res) => {
  try {
    const appId = Number(req.params.id);
    const [appRows] = await db.query('SELECT id, status, reference_no FROM aura_loan_applications WHERE id = ? LIMIT 1', [appId]);
    const application = appRows?.[0];
    if (!application) return res.status(404).json({ status: false, message: 'Loan application not found' });

    const [loanRows] = await db.query('SELECT id, reference_no FROM aura_loans WHERE application_id = ? LIMIT 1', [appId]);
    if (loanRows?.length) {
      return res.status(400).json({
        status: false,
        message: `Cannot change approval status after loan ${loanRows[0].reference_no || `#${loanRows[0].id}`} has been created`,
      });
    }

    const nextStatus = req.body.unapprove ? 'applied' : 'approved';
    await db.query('UPDATE aura_loan_applications SET status = ?, updated_by = ?, updated_at = NOW() WHERE id = ?', [
      nextStatus,
      req.user?.id || 1,
      appId,
    ]);
    res.json({ status: true, message: `Application status updated to ${nextStatus}`, application_status: nextStatus });
  } catch (err) {
    logError('aura_loans.controller.approveApplication', err, res);
  }
};

exports.declineApplication = async (req, res) => {
  try {
    const appId = Number(req.params.id);
    const [appRows] = await db.query('SELECT id, status, reference_no FROM aura_loan_applications WHERE id = ? LIMIT 1', [appId]);
    const application = appRows?.[0];
    if (!application) return res.status(404).json({ status: false, message: 'Loan application not found' });

    const [loanRows] = await db.query('SELECT id, reference_no FROM aura_loans WHERE application_id = ? LIMIT 1', [appId]);
    if (loanRows?.length) {
      return res.status(400).json({
        status: false,
        message: `Cannot decline application because loan ${loanRows[0].reference_no || `#${loanRows[0].id}`} already exists`,
      });
    }

    const nextStatus = (req.body.undecline || req.body.reopen) ? 'applied' : 'declined';
    await db.query('UPDATE aura_loan_applications SET status = ?, updated_by = ?, updated_at = NOW() WHERE id = ?', [
      nextStatus,
      req.user?.id || 1,
      appId,
    ]);
    res.json({ status: true, message: `Application status updated to ${nextStatus}`, application_status: nextStatus });
  } catch (err) {
    logError('aura_loans.controller.declineApplication', err, res);
  }
};

exports.deleteApplication = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const appId = Number(req.params.id);
    const [existing] = await conn.query('SELECT status FROM aura_loan_applications WHERE id = ? LIMIT 1', [appId]);
    if (existing?.[0]?.status === 'completed') {
      conn.release();
      return res.status(400).json({ status: false, message: 'Cannot delete an already disbursed application' });
    }
    await conn.beginTransaction();
    await conn.query('DELETE FROM aura_loan_collaterals WHERE application_id = ?', [appId]);
    await conn.query(`DELETE FROM aura_loan_borrowers WHERE application_id = ? AND type = 'Guarantor'`, [appId]);
    await conn.query('DELETE FROM aura_loan_charge WHERE application_id = ? AND amount_paid = 0', [appId]).catch(() => {});
    await conn.query('DELETE FROM aura_loan_applications WHERE id = ?', [appId]);
    await conn.commit();
    res.json({ status: true, message: 'Application deleted successfully' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    logError('aura_loans.controller.deleteApplication', err, res);
  } finally {
    conn.release();
  }
};

async function disburseApplicationInternal(conn, application, options, userId) {
  const settings = await getLoanSettings(conn);
  const periodMap = await getInterestPeriodMap(conn);
  const loanRef = options.reference_no || (await generateReference(settings.loan_prefix || 'LN', 'aura_loans', conn));
  const payRef = await generateReference(settings.payment_prefix || 'LPAY', 'aura_payments', conn);
  const disbursedDate = formatYMD(parseYMD(options.disbursement_date || options.disbursed_at || formatYMD(new Date())));
  const firstPaymentDate = formatYMD(
    parseYMD(options.first_payment_date || application.first_payment_date || formatYMD(new Date()))
  );

  const feeChargeAmount =
    options.charge_fee !== undefined
      ? Number(options.charge_fee)
      : await computeSelectedChargesFee(application.charge_ids, application.principal_amount, conn);

  const disburseAmount =
    options.total_disbursement !== undefined
      ? Number(options.total_disbursement)
      : roundMoney(Number(application.principal_amount || 0) - feeChargeAmount, 2);

  let scheduleItems = [];
  if (Array.isArray(options.items) && options.items.length > 0) {
    scheduleItems = computeLoanSchedule(
      {
        ...application,
        first_payment_date: firstPaymentDate,
        use_custom_items: true,
        custom_items: options.items,
      },
      periodMap
    ).items;
  } else {
    scheduleItems = computeLoanSchedule(
      {
        principal_amount: application.principal_amount,
        interest_rate: application.interest_rate,
        insurance_rate: application.insurance_rate,
        term: application.term,
        frequency: application.frequency,
        interest_method: application.interest_method,
        interest_period: application.interest_period,
        grace_interest_charge: application.grace_interest_charge,
        first_payment_date: firstPaymentDate,
        currency: application.currency,
        open_saturday: settings.loan_saturday_working,
        open_sunday: settings.loan_sunday_working,
      },
      periodMap
    ).items;
  }

  const [cycleRows] = await conn.query(
    'SELECT COUNT(*) AS cnt FROM aura_loans WHERE borrower_id = ?',
    [application.borrower_id]
  );
  const cycle = Number(cycleRows?.[0]?.cnt || 0) + 1;

  const [loanRes] = await conn.query(
    `INSERT INTO aura_loans
     (date, application_id, biller_id, biller, reference_no, borrower_id, borrower,
      principal_amount, currency, interest_rate, insurance_rate, interest_period, interest_method,
      grace_interest_charge, term, frequency, payment_date, loan_product_id, borrower_type_id,
      loan_officer_id, teller_id, disburse_amount, fee_charge_amount, disbursed_at, disbursed_by,
      admin_fee, admin_fee_amount, charge_ids, budget_id, cycle, paid_by,
      late_repayment_penalty_recurring, late_repayment_penalty_calculate,
      late_repayment_penalty_amount, late_repayment_penalty_period, note, created_by, status)
     VALUES (NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      application.id,
      application.biller_id,
      application.biller,
      loanRef,
      application.borrower_id,
      application.borrower,
      application.principal_amount,
      application.currency || 'USD',
      String(application.interest_rate || 0),
      Number(application.insurance_rate || 0),
      Number(application.interest_period || 1),
      Number(application.interest_method || 1),
      Number(application.grace_interest_charge || 0),
      Number(application.term || 12),
      Number(application.frequency || 30),
      firstPaymentDate,
      application.loan_product_id || null,
      application.borrower_type_id || null,
      application.loan_officer_id || userId,
      application.teller_id || userId,
      disburseAmount,
      feeChargeAmount,
      disbursedDate,
      userId,
      application.admin_fee || null,
      Number(application.admin_fee_amount || 0),
      application.charge_ids || null,
      options.budget_id ? Number(options.budget_id) : null,
      cycle,
      options.paid_by || 'cash',
      Number(application.late_repayment_penalty_recurring || 0),
      Number(application.late_repayment_penalty_calculate || 0),
      Number(application.late_repayment_penalty_amount || 0),
      Number(application.late_repayment_penalty_period || 0),
      options.note || application.note || null,
      userId,
      scheduleItems.length > 0 ? 'active' : 'pending',
    ]
  );
  const loanId = loanRes.insertId;

  for (const item of scheduleItems) {
    await conn.query(
      `INSERT INTO aura_loan_items
       (loan_id, deadline, period, payment, principal, interest, insurance, penalty, fee_charge, balance, paid, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 0, 'pending')`,
      [
        loanId,
        item.deadline,
        item.period,
        item.payment,
        item.principal,
        item.interest,
        item.insurance || 0,
        item.balance,
      ]
    );
  }

  // Record outgoing disbursement cash flow in aura_payments
  await conn.query(
    `INSERT INTO aura_payments
     (date, biller_id, loan_id, reference_no, voucher_no, amount, fee_charge, paid_by, type, note, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'sent', ?, ?)`,
    [
      disbursedDate,
      application.biller_id,
      loanId,
      payRef,
      payRef,
      disburseAmount,
      feeChargeAmount,
      options.paid_by || 'cash',
      `Loan Disbursement for ${loanRef}`,
      userId,
    ]
  );

  // Mark application completed & link any admin fee row to loan_id
  await conn.query(
    `UPDATE aura_loan_applications SET status = 'completed', updated_by = ?, updated_at = NOW() WHERE id = ?`,
    [userId, application.id]
  );
  await conn.query('UPDATE aura_loan_charge SET loan_id = ? WHERE application_id = ?', [loanId, application.id]).catch(() => {});

  return { loan_id: loanId, reference_no: loanRef, items_count: scheduleItems.length };
}

exports.disburseApplication = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const appId = Number(req.params.id);
    const [appRows] = await conn.query('SELECT * FROM aura_loan_applications WHERE id = ? LIMIT 1', [appId]);
    const application = appRows?.[0];
    if (!application) {
      conn.release();
      return res.status(404).json({ status: false, message: 'Loan application not found' });
    }
    const [existingLoans] = await conn.query('SELECT id, reference_no FROM aura_loans WHERE application_id = ? LIMIT 1', [appId]);
    if (existingLoans?.length) {
      conn.release();
      return res.status(400).json({
        status: false,
        message: `This application already has loan ${existingLoans[0].reference_no || `#${existingLoans[0].id}`}`,
      });
    }
    if (application.status === 'declined') {
      conn.release();
      return res.status(400).json({ status: false, message: 'Declined application must be approved before creating a loan' });
    }
    if (application.status !== 'approved' && application.status !== 'completed' && !req.body.auto_approve) {
      conn.release();
      return res.status(400).json({ status: false, message: 'Application must be approved before disbursement' });
    }

    await conn.beginTransaction();
    const resData = await disburseApplicationInternal(conn, application, req.body, req.user?.id || 1);
    await conn.commit();

    res.json({
      status: true,
      message: `Loan ${resData.reference_no} disbursed successfully`,
      data: resData,
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    logError('aura_loans.controller.disburseApplication', err, res);
  } finally {
    conn.release();
  }
};

exports.quickCreateAndDisburse = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const body = req.body;
    const borrowerId = Number(body.borrower_id);
    if (!borrowerId) {
      conn.release();
      return res.status(400).json({ status: false, message: 'Borrower is required' });
    }
    const [bRows] = await conn.query('SELECT * FROM aura_loan_borrowers WHERE id = ? LIMIT 1', [borrowerId]);
    const borrowerObj = bRows?.[0];
    if (!borrowerObj) {
      conn.release();
      return res.status(404).json({ status: false, message: 'Borrower not found' });
    }

    const settings = await getLoanSettings(conn);
    const billerId = Number(body.biller_id || settings.default_biller || 3);
    const [blRows] = await conn.query('SELECT id, name, company FROM aura_companies WHERE id = ? LIMIT 1', [billerId]);
    const billerName = blRows?.[0]?.company && blRows[0].company !== '-' ? blRows[0].company : blRows?.[0]?.name || 'Aura Branch';
    const principalAmount = Number(body.principal_amount || 0);
    const adminFeeRaw = body.admin_fee !== undefined ? String(body.admin_fee) : '';
    const adminFeeAmount = parseAdminFee(adminFeeRaw, principalAmount);
    const appRef = await generateReference(settings.app_prefix || 'APP', 'aura_loan_applications', conn);
    const chargeIdsJson = Array.isArray(body.charge_ids) ? JSON.stringify(body.charge_ids) : (body.charge_ids || null);
    const borrowerFullName = `${borrowerObj.first_name || ''} ${borrowerObj.last_name || ''}`.trim();
    const userId = req.user?.id || 1;

    await conn.beginTransaction();
    const [appRes] = await conn.query(
      `INSERT INTO aura_loan_applications
       (date, biller_id, biller, reference_no, borrower_id, borrower, principal_amount, currency,
        interest_rate, interest_period, interest_method, insurance_rate, grace_interest_charge,
        term, frequency, loan_product_id, borrower_type_id, loan_officer_id, teller_id,
        admin_fee, admin_fee_amount, first_payment_date, charge_ids,
        late_repayment_penalty_recurring, late_repayment_penalty_calculate,
        late_repayment_penalty_amount, late_repayment_penalty_period, note, created_by, status)
       VALUES (NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved')`,
      [
        billerId,
        billerName,
        appRef,
        borrowerId,
        borrowerFullName,
        principalAmount,
        body.currency || settings.default_currency || 'USD',
        String(body.interest_rate ?? 0),
        Number(body.interest_period || 1),
        Number(body.interest_method || 1),
        Number(body.insurance_rate || 0),
        Number(body.grace_interest_charge || 0),
        Number(body.term || 12),
        Number(body.frequency || 30),
        body.loan_product_id ? Number(body.loan_product_id) : null,
        body.borrower_type_id ? Number(body.borrower_type_id) : null,
        body.loan_officer_id ? Number(body.loan_officer_id) : userId,
        body.teller_id ? Number(body.teller_id) : userId,
        adminFeeRaw || null,
        adminFeeAmount,
        body.first_payment_date ? formatYMD(parseYMD(body.first_payment_date)) : null,
        chargeIdsJson,
        Number(body.late_repayment_penalty_recurring || 0),
        Number(body.late_repayment_penalty_calculate || 0),
        Number(body.late_repayment_penalty_amount || 0),
        Number(body.late_repayment_penalty_period || 0),
        body.note || null,
        userId,
      ]
    );
    const [[application]] = await conn.query('SELECT * FROM aura_loan_applications WHERE id = ?', [appRes.insertId]);

    if (adminFeeAmount > 0) {
      await conn.query(
        `INSERT INTO aura_loan_charge
         (created_at, reference_no, biller_id, borrower_id, application_id, currency, admin_fee, total_amount, amount_paid, principal_amount, loan_officer_id, created_by, charge_status)
         VALUES (NOW(), ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'pending')`,
        [appRef, billerId, borrowerId, application.id, application.currency, adminFeeRaw, adminFeeAmount, principalAmount, application.loan_officer_id, userId]
      );
    }

    const loanData = await disburseApplicationInternal(conn, application, body, userId);
    await conn.commit();

    res.json({
      status: true,
      message: `Application ${appRef} & Loan ${loanData.reference_no} created and disbursed!`,
      data: { application_id: application.id, ...loanData },
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    logError('aura_loans.controller.quickCreateAndDisburse', err, res);
  } finally {
    conn.release();
  }
};

// ---------------------------------------------------------------------------
// 4. REPAYMENTS, MULTI-PAY, VOID PAYMENT, MISSED REPAYMENTS
// ---------------------------------------------------------------------------
exports.payInstallment = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const itemId = Number(req.params.itemId);
    const [itemRows] = await conn.query('SELECT * FROM aura_loan_items WHERE id = ? LIMIT 1', [itemId]);
    const item = itemRows?.[0];
    if (!item) {
      conn.release();
      return res.status(404).json({ status: false, message: 'Installment period not found' });
    }
    const [loanRows] = await conn.query('SELECT * FROM aura_loans WHERE id = ? LIMIT 1', [item.loan_id]);
    const loan = loanRows?.[0];
    if (!loan || loan.status !== 'active') {
      conn.release();
      return res.status(400).json({ status: false, message: 'Payments can only be recorded on active loans' });
    }
    if (item.status === 'paid') {
      conn.release();
      return res.status(400).json({ status: false, message: 'This installment is already fully paid' });
    }

    const principalPaid = Number(req.body.principal_paid ?? req.body.principal ?? req.body.amount ?? 0);
    const interestPaid = Number(req.body.interest_paid ?? req.body.interest ?? 0);
    const feeCharge = Number(req.body.fee_charge ?? 0);
    const insurancePaid = Number(req.body.insurance_paid ?? req.body.insurance ?? 0);
    const penaltyPaid = Number(req.body.penalty_paid ?? req.body.penalty ?? 0);
    const discount = Number(req.body.discount ?? 0);
    const payoffFlag = req.body.payoff ? 1 : 0;

    if (principalPaid + interestPaid + feeCharge + insurancePaid + penaltyPaid <= 0) {
      conn.release();
      return res.status(400).json({ status: false, message: 'Payment amount must be greater than zero' });
    }

    const settings = await getLoanSettings(conn);
    const refNo = req.body.reference_no || (await generateReference(settings.payment_prefix || 'LPAY', 'aura_payments', conn));

    await conn.beginTransaction();
    const [payRes] = await conn.query(
      `INSERT INTO aura_payments
       (date, biller_id, loan_id, loan_item_id, reference_no, voucher_no, paid_by,
        amount, interest_paid, fee_charge, penalty_paid, insurance_paid, discount, payoff,
        currency, currencies, note, type, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?)`,
      [
        req.body.date || new Date(),
        loan.biller_id,
        loan.id,
        itemId,
        refNo,
        refNo,
        req.body.paid_by || 'cash',
        principalPaid,
        interestPaid,
        feeCharge,
        penaltyPaid,
        insurancePaid,
        discount,
        payoffFlag,
        loan.currency || 'USD',
        req.body.currencies ? JSON.stringify(req.body.currencies) : null,
        req.body.note || `Period #${item.period} Repayment`,
        req.user?.id || 1,
      ]
    );

    const syncedItem = await syncLoanItemStatus(itemId, payoffFlag, conn);
    const syncedLoanStatus = await syncLoanOverallStatus(loan.id, conn);
    await conn.commit();

    res.json({
      status: true,
      message: `Payment ${refNo} recorded successfully`,
      data: { payment_id: payRes.insertId, reference_no: refNo, item: syncedItem, loan_status: syncedLoanStatus },
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    logError('aura_loans.controller.payInstallment', err, res);
  } finally {
    conn.release();
  }
};

exports.multiPayLoan = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const loanId = Number(req.params.id);
    const [loanRows] = await conn.query('SELECT * FROM aura_loans WHERE id = ? LIMIT 1', [loanId]);
    const loan = loanRows?.[0];
    if (!loan || loan.status !== 'active') {
      conn.release();
      return res.status(400).json({ status: false, message: 'Loan is not active' });
    }

    const itemIds = Array.isArray(req.body.loan_item_ids) ? req.body.loan_item_ids.map(Number) : [];
    const totalCash = Number(req.body.total_amount || 0);
    if (totalCash <= 0) {
      conn.release();
      return res.status(400).json({ status: false, message: 'Total payment amount must be positive' });
    }

    let query = `SELECT * FROM aura_loan_items WHERE loan_id = ? AND status != 'paid'`;
    const qParams = [loanId];
    if (itemIds.length > 0) {
      query += ` AND id IN (${itemIds.map(() => '?').join(',')})`;
      qParams.push(...itemIds);
    }
    query += ' ORDER BY period ASC';

    const [openItems] = await conn.query(query, qParams);
    if (!openItems.length) {
      conn.release();
      return res.status(400).json({ status: false, message: 'No unpaid installments found to allocate' });
    }

    const settings = await getLoanSettings(conn);
    const baseRef = req.body.reference_no || (await generateReference(settings.payment_prefix || 'LPAY', 'aura_payments', conn));
    let remainingBudget = totalCash;
    const createdPayments = [];

    await conn.beginTransaction();
    for (let idx = 0; idx < openItems.length && remainingBudget > 0.009; idx++) {
      const item = openItems[idx];
      const [prevRows] = await conn.query(
        `SELECT COALESCE(SUM(amount),0) AS p, COALESCE(SUM(interest_paid),0) AS i,
                COALESCE(SUM(fee_charge),0) AS f, COALESCE(SUM(penalty_paid),0) AS pen
         FROM aura_payments WHERE loan_item_id = ? AND type = 'received'`,
        [item.id]
      );
      const prev = prevRows?.[0] || {};
      const remPen = Math.max(0, Number(item.penalty || 0) - Number(prev.pen || 0));
      const remFee = Math.max(0, Number(item.fee_charge || 0) - Number(prev.f || 0));
      const remInt = Math.max(0, Number(item.interest || 0) - Number(prev.i || 0));
      const remPri = Math.max(0, Number(item.principal || 0) - Number(prev.p || 0));

      const takePen = roundMoney(Math.min(remainingBudget, remPen), 2);
      remainingBudget = roundMoney(remainingBudget - takePen, 2);

      const takeFee = roundMoney(Math.min(remainingBudget, remFee), 2);
      remainingBudget = roundMoney(remainingBudget - takeFee, 2);

      const takeInt = roundMoney(Math.min(remainingBudget, remInt), 2);
      remainingBudget = roundMoney(remainingBudget - takeInt, 2);

      const takePri = roundMoney(Math.min(remainingBudget, remPri), 2);
      remainingBudget = roundMoney(remainingBudget - takePri, 2);

      if (takePen + takeFee + takeInt + takePri <= 0) continue;

      const ref = openItems.length > 1 ? `${baseRef}-${idx + 1}` : baseRef;
      const [pRes] = await conn.query(
        `INSERT INTO aura_payments
         (date, biller_id, loan_id, loan_item_id, reference_no, voucher_no, paid_by,
          amount, interest_paid, fee_charge, penalty_paid, currency, note, type, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?)`,
        [
          req.body.date || new Date(),
          loan.biller_id,
          loanId,
          item.id,
          ref,
          baseRef,
          req.body.paid_by || 'cash',
          takePri,
          takeInt,
          takeFee,
          takePen,
          loan.currency || 'USD',
          req.body.note || `Multi-Period Payment (Period #${item.period})`,
          req.user?.id || 1,
        ]
      );
      createdPayments.push(pRes.insertId);
      await syncLoanItemStatus(item.id, 0, conn);
    }

    const loanStatus = await syncLoanOverallStatus(loanId, conn);
    await conn.commit();

    res.json({
      status: true,
      message: `Allocated payment across ${createdPayments.length} period(s)`,
      data: { payment_ids: createdPayments, voucher_no: baseRef, unallocated_change: remainingBudget, loan_status: loanStatus },
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    logError('aura_loans.controller.multiPayLoan', err, res);
  } finally {
    conn.release();
  }
};

exports.deletePayment = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const paymentId = Number(req.params.paymentId);
    const [rows] = await conn.query('SELECT * FROM aura_payments WHERE id = ? LIMIT 1', [paymentId]);
    const payment = rows?.[0];
    if (!payment) {
      conn.release();
      return res.status(404).json({ status: false, message: 'Payment record not found' });
    }

    await conn.beginTransaction();
    await conn.query('DELETE FROM aura_payments WHERE id = ?', [paymentId]);
    if (payment.loan_item_id) {
      await syncLoanItemStatus(payment.loan_item_id, 0, conn);
    }
    if (payment.loan_id) {
      await syncLoanOverallStatus(payment.loan_id, conn);
    }
    await conn.commit();

    res.json({ status: true, message: 'Payment voided and schedule recalculated' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    logError('aura_loans.controller.deletePayment', err, res);
  } finally {
    conn.release();
  }
};

exports.getMissedRepayments = async (req, res) => {
  try {
    await runPenaltySync();
    const settings = await getLoanSettings();
    const alertDays = Number(req.query.alert_days ?? settings.loan_alert_days ?? 7);
    const { search, biller_id, scope = 'all' } = req.query;

    const where = ["l.status = 'active'", "li.status IN ('pending', 'partial')"];
    const params = [];

    if (scope === 'overdue') {
      where.push('li.deadline < CURDATE()');
    } else {
      where.push('li.deadline <= DATE_ADD(CURDATE(), INTERVAL ? DAY)');
      params.push(alertDays);
    }

    if (biller_id && biller_id !== 'all') {
      where.push('l.biller_id = ?');
      params.push(Number(biller_id));
    }
    if (search) {
      where.push('(l.reference_no LIKE ? OR l.borrower LIKE ? OR lb.phone LIKE ?)');
      const pat = `%${search}%`;
      params.push(pat, pat, pat);
    }

    const [rows] = await db.query(
      `SELECT li.*,
              l.reference_no AS loan_reference_no,
              l.currency,
              l.borrower_id,
              l.borrower,
              l.principal_amount AS loan_principal,
              l.biller_id,
              l.biller,
              lb.code AS borrower_code,
              lb.phone AS borrower_phone,
              lb.address AS borrower_address,
              lws.name AS working_status,
              CONCAT_WS(' ', uo.first_name, uo.last_name) AS loan_officer_name,
              DATEDIFF(CURDATE(), li.deadline) AS overdue_days
       FROM aura_loan_items li
       JOIN aura_loans l ON l.id = li.loan_id
       LEFT JOIN aura_loan_borrowers lb ON lb.id = l.borrower_id
       LEFT JOIN aura_loan_working_status lws ON lws.id = lb.working_status
       LEFT JOIN aura_users uo ON uo.id = l.loan_officer_id
       WHERE ${where.join(' AND ')}
       ORDER BY li.deadline ASC, li.id ASC`,
      params
    );

    res.json({ status: true, data: rows || [], alert_days: alertDays });
  } catch (err) {
    logError('aura_loans.controller.getMissedRepayments', err, res);
  }
};

// ---------------------------------------------------------------------------
// 5. COLLATERALS, GUARANTORS, PRODUCTS, CHARGES, ADMIN FEES, MASTERS
// ---------------------------------------------------------------------------
exports.createCollateral = async (req, res) => {
  try {
    const b = req.body;
    const [result] = await db.query(
      `INSERT INTO aura_loan_collaterals (application_id, name, value, description, attachment, model, serial_number, registered_date, registered_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), ?)`,
      [Number(b.application_id), b.name, Number(b.value || 0), b.description || '', b.attachment || '', b.model || '', b.serial_number || '', String(req.user?.id || 1)]
    );
    res.json({ status: true, message: 'Collateral added', data: { id: result.insertId } });
  } catch (err) {
    logError('aura_loans.controller.createCollateral', err, res);
  }
};

exports.updateCollateral = async (req, res) => {
  try {
    const b = req.body;
    await db.query(
      `UPDATE aura_loan_collaterals SET name=?, value=?, description=?, attachment=?, model=?, serial_number=? WHERE id=?`,
      [b.name, Number(b.value || 0), b.description || '', b.attachment || '', b.model || '', b.serial_number || '', Number(req.params.id)]
    );
    res.json({ status: true, message: 'Collateral updated' });
  } catch (err) {
    logError('aura_loans.controller.updateCollateral', err, res);
  }
};

exports.deleteCollateral = async (req, res) => {
  try {
    await db.query('DELETE FROM aura_loan_collaterals WHERE id = ?', [Number(req.params.id)]);
    res.json({ status: true, message: 'Collateral removed' });
  } catch (err) {
    logError('aura_loans.controller.deleteCollateral', err, res);
  }
};

exports.createGuarantor = async (req, res) => {
  try {
    const g = req.body;
    const [result] = await db.query(
      `INSERT INTO aura_loan_borrowers
       (application_id, type, unique_type_id, unique_no, code, first_name, last_name, gender, phone, email, marital_status, working_status, relationship, address, note, created_by, created_at, status)
       VALUES (?, 'Guarantor', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), 'active')`,
      [
        Number(g.application_id),
        g.unique_type_id ? Number(g.unique_type_id) : 1,
        g.unique_no || '',
        g.code || `GR-${g.application_id || '0'}-${Date.now() % 1000}`,
        g.first_name || '',
        g.last_name || '',
        g.gender || 'male',
        g.phone || '',
        g.email || '',
        g.marital_status || 'single',
        g.working_status || '',
        g.relationship || '',
        g.address || '',
        g.note || '',
        req.user?.id || 1,
      ]
    );
    res.json({ status: true, message: 'Guarantor added', data: { id: result.insertId } });
  } catch (err) {
    logError('aura_loans.controller.createGuarantor', err, res);
  }
};

exports.updateGuarantor = async (req, res) => {
  try {
    const g = req.body;
    await db.query(
      `UPDATE aura_loan_borrowers
       SET unique_type_id=?, unique_no=?, first_name=?, last_name=?, gender=?, phone=?, email=?, relationship=?, address=?, note=?
       WHERE id=? AND type='Guarantor'`,
      [
        g.unique_type_id ? Number(g.unique_type_id) : 1,
        g.unique_no || '',
        g.first_name || '',
        g.last_name || '',
        g.gender || 'male',
        g.phone || '',
        g.email || '',
        g.relationship || '',
        g.address || '',
        g.note || '',
        Number(req.params.id),
      ]
    );
    res.json({ status: true, message: 'Guarantor updated' });
  } catch (err) {
    logError('aura_loans.controller.updateGuarantor', err, res);
  }
};

exports.deleteGuarantor = async (req, res) => {
  try {
    await db.query(`DELETE FROM aura_loan_borrowers WHERE id = ? AND type = 'Guarantor'`, [Number(req.params.id)]);
    res.json({ status: true, message: 'Guarantor removed' });
  } catch (err) {
    logError('aura_loans.controller.deleteGuarantor', err, res);
  }
};

exports.getProducts = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT lp.*, im.name AS interest_method_name, ip.name AS interest_period_name, f.description AS frequency_name
       FROM aura_loan_products lp
       LEFT JOIN aura_interest_method im ON im.id = lp.interest_method
       LEFT JOIN aura_interest_period ip ON ip.id = lp.interest_period
       LEFT JOIN aura_frequency f ON f.day = lp.frequency
       ORDER BY lp.id DESC`
    );
    res.json({ status: true, data: rows || [] });
  } catch (err) {
    logError('aura_loans.controller.getProducts', err, res);
  }
};

exports.saveProduct = async (req, res) => {
  try {
    const b = req.body;
    const chargeIdsJson = Array.isArray(b.charge_ids) ? JSON.stringify(b.charge_ids) : (b.charge_ids || '[]');
    const fields = [
      b.name,
      Number(b.principal_amount_default || 0),
      Number(b.principal_amount_min || 0),
      Number(b.principal_amount_max || 0),
      Number(b.interest_rate_default || 0),
      Number(b.interest_rate_min || 0),
      Number(b.interest_rate_max || 0),
      Number(b.term_default || 12),
      Number(b.term_min || 1),
      Number(b.term_max || 120),
      Number(b.frequency || 30),
      b.currency || 'USD',
      Number(b.interest_method || 1),
      Number(b.interest_period || 1),
      Number(b.grace_interest_charge || 0),
      Number(b.late_repayment_penalty_recurring || 0),
      Number(b.late_repayment_penalty_calculate || 0),
      Number(b.late_repayment_penalty_amount || 0),
      Number(b.late_repayment_penalty_period || 0),
      chargeIdsJson,
    ];

    if (req.params.id) {
      await db.query(
        `UPDATE aura_loan_products SET
           name=?, principal_amount_default=?, principal_amount_min=?, principal_amount_max=?,
           interest_rate_default=?, interest_rate_min=?, interest_rate_max=?,
           term_default=?, term_min=?, term_max=?, frequency=?, currency=?,
           interest_method=?, interest_period=?, grace_interest_charge=?,
           late_repayment_penalty_recurring=?, late_repayment_penalty_calculate=?,
           late_repayment_penalty_amount=?, late_repayment_penalty_period=?, charge_ids=?
         WHERE id=?`,
        [...fields, Number(req.params.id)]
      );
      return res.json({ status: true, message: 'Loan product updated successfully' });
    }

    const [ins] = await db.query(
      `INSERT INTO aura_loan_products
       (name, principal_amount_default, principal_amount_min, principal_amount_max,
        interest_rate_default, interest_rate_min, interest_rate_max,
        term_default, term_min, term_max, frequency, currency,
        interest_method, interest_period, grace_interest_charge,
        late_repayment_penalty_recurring, late_repayment_penalty_calculate,
        late_repayment_penalty_amount, late_repayment_penalty_period, charge_ids)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      fields
    );
    res.json({ status: true, message: 'Loan product created successfully', data: { id: ins.insertId } });
  } catch (err) {
    logError('aura_loans.controller.saveProduct', err, res);
  }
};

exports.deleteProduct = async (req, res) => {
  try {
    await db.query('DELETE FROM aura_loan_products WHERE id = ?', [Number(req.params.id)]);
    res.json({ status: true, message: 'Loan product deleted' });
  } catch (err) {
    logError('aura_loans.controller.deleteProduct', err, res);
  }
};

exports.getCharges = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM aura_loan_charges ORDER BY id DESC');
    res.json({ status: true, data: rows || [] });
  } catch (err) {
    logError('aura_loans.controller.getCharges', err, res);
  }
};

exports.saveCharge = async (req, res) => {
  try {
    const b = req.body;
    const params = [b.name, Number(b.type || 0), Number(b.calculate || 0), Number(b.amount || 0), Number(b.fee_income_account || 0)];
    if (req.params.id) {
      await db.query('UPDATE aura_loan_charges SET name=?, type=?, calculate=?, amount=?, fee_income_account=? WHERE id=?', [
        ...params,
        Number(req.params.id),
      ]);
      return res.json({ status: true, message: 'Loan charge updated' });
    }
    const [ins] = await db.query(
      'INSERT INTO aura_loan_charges (name, type, calculate, amount, fee_income_account) VALUES (?, ?, ?, ?, ?)',
      params
    );
    res.json({ status: true, message: 'Loan charge added', data: { id: ins.insertId } });
  } catch (err) {
    logError('aura_loans.controller.saveCharge', err, res);
  }
};

exports.deleteCharge = async (req, res) => {
  try {
    await db.query('DELETE FROM aura_loan_charges WHERE id = ?', [Number(req.params.id)]);
    res.json({ status: true, message: 'Loan charge deleted' });
  } catch (err) {
    logError('aura_loans.controller.deleteCharge', err, res);
  }
};

exports.getAdminFees = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT lc.*,
              CONCAT_WS(' ', lb.first_name, lb.last_name) AS borrower_name,
              lb.code AS borrower_code,
              lb.phone AS borrower_phone,
              CONCAT_WS(' ', uo.first_name, uo.last_name) AS loan_officer_name,
              l.reference_no AS loan_reference_no
       FROM aura_loan_charge lc
       LEFT JOIN aura_loan_borrowers lb ON lb.id = lc.borrower_id
       LEFT JOIN aura_users uo ON uo.id = lc.loan_officer_id
       LEFT JOIN aura_loans l ON l.id = lc.loan_id
       ORDER BY lc.id DESC`
    );
    res.json({ status: true, data: rows || [] });
  } catch (err) {
    logError('aura_loans.controller.getAdminFees', err, res);
  }
};

exports.payAdminFee = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const id = Number(req.params.id);
    const [rows] = await conn.query('SELECT * FROM aura_loan_charge WHERE id = ? LIMIT 1', [id]);
    const fee = rows?.[0];
    if (!fee) {
      conn.release();
      return res.status(404).json({ status: false, message: 'Admin fee record not found' });
    }
    const payAmt = Number(req.body.amount || 0);
    if (payAmt <= 0) {
      conn.release();
      return res.status(400).json({ status: false, message: 'Payment amount must be greater than zero' });
    }
    const refNo = req.body.reference_no || (await generateReference('AFEE', 'aura_payments', conn));
    const newPaid = roundMoney(Number(fee.amount_paid || 0) + payAmt, 2);
    const chargeStatus = newPaid + 0.01 >= Number(fee.total_amount || 0) ? 'paid' : 'partial';

    await conn.beginTransaction();
    await conn.query(
      `INSERT INTO aura_payments (date, biller_id, loan_id, adminfee_id, reference_no, voucher_no, amount, paid_by, currency, type, note, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?, ?)`,
      [
        req.body.date || new Date(),
        fee.biller_id,
        fee.loan_id || null,
        id,
        refNo,
        refNo,
        payAmt,
        req.body.paid_by || 'cash',
        fee.currency || 'USD',
        req.body.note || `Admin Fee Payment (${fee.reference_no})`,
        req.user?.id || 1,
      ]
    );
    await conn.query('UPDATE aura_loan_charge SET amount_paid = ?, charge_status = ? WHERE id = ?', [newPaid, chargeStatus, id]);
    await conn.commit();

    res.json({ status: true, message: 'Admin fee payment recorded', data: { amount_paid: newPaid, charge_status: chargeStatus } });
  } catch (err) {
    await conn.rollback().catch(() => {});
    logError('aura_loans.controller.payAdminFee', err, res);
  } finally {
    conn.release();
  }
};

exports.deleteAdminFee = async (req, res) => {
  try {
    await db.query('DELETE FROM aura_loan_charge WHERE id = ?', [Number(req.params.id)]);
    res.json({ status: true, message: 'Admin fee record deleted' });
  } catch (err) {
    logError('aura_loans.controller.deleteAdminFee', err, res);
  }
};

exports.saveMasterLookup = async (req, res) => {
  try {
    const kind = req.params.kind;
    const tableMap = {
      borrower_types: { table: 'aura_loan_borrower_types', hasDesc: true },
      working_status: { table: 'aura_loan_working_status', hasDesc: false },
      unique_types: { table: 'aura_loan_unique_types', hasDesc: false },
    };
    const cfg = tableMap[kind];
    if (!cfg) return res.status(400).json({ status: false, message: 'Invalid lookup kind' });

    const { name, description = '' } = req.body;
    if (!name) return res.status(400).json({ status: false, message: 'Name is required' });

    if (req.params.id) {
      if (cfg.hasDesc) {
        await db.query(`UPDATE \`${cfg.table}\` SET name = ?, description = ? WHERE id = ?`, [
          name,
          description,
          Number(req.params.id),
        ]);
      } else {
        await db.query(`UPDATE \`${cfg.table}\` SET name = ? WHERE id = ?`, [name, Number(req.params.id)]);
      }
      return res.json({ status: true, message: 'Updated successfully' });
    }

    const [ins] = cfg.hasDesc
      ? await db.query(`INSERT INTO \`${cfg.table}\` (name, description) VALUES (?, ?)`, [name, description])
      : await db.query(`INSERT INTO \`${cfg.table}\` (name) VALUES (?)`, [name]);
    res.json({ status: true, message: 'Created successfully', data: { id: ins.insertId } });
  } catch (err) {
    logError('aura_loans.controller.saveMasterLookup', err, res);
  }
};

exports.deleteMasterLookup = async (req, res) => {
  try {
    const tableMap = {
      borrower_types: 'aura_loan_borrower_types',
      working_status: 'aura_loan_working_status',
      unique_types: 'aura_loan_unique_types',
    };
    const table = tableMap[req.params.kind];
    if (!table) return res.status(400).json({ status: false, message: 'Invalid lookup kind' });
    await db.query(`DELETE FROM \`${table}\` WHERE id = ?`, [Number(req.params.id)]);
    res.json({ status: true, message: 'Deleted successfully' });
  } catch (err) {
    logError('aura_loans.controller.deleteMasterLookup', err, res);
  }
};
