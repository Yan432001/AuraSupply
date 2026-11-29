const { db } = require('../../config/utill/helper');
const { sendSuccess, sendError } = require('../../config/utill/response');
const { buildStoreSqlFilter } = require('../../middleware/permission.middleware');

// Unified module alias table matching AdminModulesContext & adminModules.controller
const MODULE_ALIAS_GROUPS = [
  ['inventory', 'module_inventory', 'products'],
  ['asset', 'assets', 'module_asset'],
  ['procurement', 'purchases', 'module_purchase'],
  ['sales', 'sale', 'module_sale'],
  ['pos'],
  ['projects', 'project'],
  ['workorder', 'manufaturing', 'manufacturing', 'module_manufacturing'],
  ['accounting', 'account', 'accounts', 'module_account'],
  ['hr', 'module_hr'],
  ['payroll'],
  ['attendance'],
  ['crm', 'module_crm'],
  ['property', 'module_property'],
  ['clinic', 'module_clinic'],
  ['tax', 'module_tax'],
  ['schools', 'school', 'module_school'],
  ['rooms', 'hotel_apartment', 'module_hotel_apartment'],
  ['front-end', 'ecommerce', 'shop', 'cms', 'frontend', 'storefront'],
  ['emenu', 'e_menu', 'module_emenu'],
  ['telegram', 'telegram_mini_app', 'tma', 'enable_telegram', 'module_telegram'],
  ['email_marketing', 'module_email'],
  ['express', 'module_express'],
  ['loans', 'loan', 'module_loan'],
  ['pawns', 'pawn', 'module_pawn'],
  ['savings', 'saving', 'module_save'],
  ['installments', 'installment', 'module_installment'],
  ['gym', 'module_gym'],
  ['repairs', 'repair', 'module_repair'],
  ['maintenance', 'maintenance-toggle'],
  ['leasing', 'rental', 'module_rental'],
  ['concretes', 'concrete', 'module_concrete'],
  ['truckings', 'module_truckings'],
  ['clearances', 'clearance', 'module_clearance'],
  ['reward_exchange', 'reward-exchange'],
  ['money_change', 'exchange', 'module_exchange'],
  ['fuel', 'module_fuel'],
  ['tickets', 'e_ticket', 'module_e_ticket'],
  ['expenses', 'expense', 'module_expense'],
  ['store_sales'],
  ['commission', 'sale_man'],
  ['multi_biller', 'multi-biller', 'multi-biller-toggle', 'companies'],
  ['reports'],
  ['settings', 'system_settings'],
  ['people'],
  ['calendar'],
];

const MODULE_PERMISSION_MAP = {
  inventory: ['products-index', 'inventory-index', 'products', 'inventory'],
  procurement: ['purchases-index', 'purchases', 'procurement-index', 'procurement', 'purchases_order-index', 'purchases_request-index'],
  sales: ['sales-index', 'sales', 'quotes-index', 'sale_order-index', 'sales_order-index'],
  pos: ['pos-index', 'pos', 'pos_settings-index'],
  asset: ['assets-index', 'asset-index', 'assets', 'asset'],
  leasing: ['leasing-index', 'leasing', 'rental-index', 'rental', 'sales-index'],
  store_sales: ['store_sales-index', 'store_sales', 'store_sales_order-index', 'sales-index'],
  repairs: ['repairs-index', 'repair-index', 'repairs', 'repair'],
  concretes: ['concretes-index', 'concrete-index', 'concretes', 'concrete'],
  truckings: ['truckings-index', 'truckings', 'drivers-index'],
  clearances: ['clearances-index', 'clearance-index', 'clearances'],
  projects: ['projects-index', 'project-index', 'projects', 'project'],
  workorder: ['workorder-index', 'workorder', 'manufacturing-index', 'manufaturing-index', 'products-making'],
  clinic: ['clinic', 'clinic-index', 'patients-index'],
  schools: ['schools-index', 'school-index', 'schools', 'school', 'class-index'],
  rooms: ['rooms-index', 'room-index', 'rooms', 'room', 'hotel_apartment-index', 'tables-index'],
  tickets: ['tickets-index', 'e_ticket-index', 'tickets', 'e_ticket'],
  gym: ['gym-index', 'gym', 'memberships-index', 'trainees-index', 'workouts-index'],
  crm: ['customers-index', 'leads-index', 'crm-index', 'crm'],
  people: ['users-index', 'customers-index', 'suppliers-index', 'billers-index', 'people-index'],
  hr: ['hr-index', 'employees-index', 'hr'],
  attendance: ['attendance-index', 'attendances-index', 'schedules-index', 'attendance'],
  payroll: ['payrolls-index', 'payroll-index', 'payroll'],
  accounting: ['accounts-index', 'account-index', 'accounting-index', 'accounts', 'account_report-index'],
  loans: ['loans-index', 'loan-index', 'loans', 'loan'],
  pawns: ['pawns-index', 'pawn-index', 'pawns', 'pawn'],
  savings: ['savings-index', 'saving-index', 'savings', 'saving'],
  installments: ['installments-index', 'installment-index', 'installments', 'installment'],
  property: ['property-index', 'property'],
  commission: ['commission-index', 'saleman_targets-index', 'commission'],
  money_change: ['money_change-index', 'currencies-index', 'money_change'],
  tax: ['tax-index', 'taxs-index', 'tax_rates-index', 'tax'],
  expenses: ['expenses-index', 'expense-index', 'expenses', 'expense'],
  companies: ['companies-index', 'billers-index', 'warehouses-index', 'companies'],
  calendar: ['calendar-index', 'schedules-index', 'calendar'],
  reports: ['reports-index', 'reports', 'account_report-index'],
  settings: ['settings-index', 'system_settings-index', 'system_settings', 'users-index', 'group_permissions-index'],
  'front-end': ['settings-index', 'front-end', 'ecommerce-index', 'web-index', 'products-index'],
  emenu: ['emenu-index', 'emenu', 'pos-index', 'tables-index', 'settings-index'],
  telegram: ['telegram-index', 'telegram', 'ecommerce-index', 'web-index', 'settings-index'],
};

const ALL_CANONICAL_MODULES = [
  'inventory', 'procurement', 'sales', 'pos', 'asset', 'leasing', 'store_sales', 'repairs',
  'concretes', 'truckings', 'clearances', 'projects', 'workorder',
  'clinic', 'schools', 'rooms', 'tickets', 'gym',
  'crm', 'people', 'hr', 'attendance', 'payroll',
  'accounting', 'loans', 'pawns', 'savings', 'installments', 'property', 'commission', 'money_change', 'tax', 'expenses',
  'companies', 'calendar', 'front-end', 'emenu', 'telegram', 'reports', 'settings',
];

const num = (v) => Number((parseFloat(v || 0) || 0).toFixed(2));
const int = (v) => parseInt(v || 0, 10) || 0;

async function safeRows(sql, params = []) {
  try {
    const [rows] = await db.query(sql, params);
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

async function safeRow(sql, params = [], fallback = {}) {
  const rows = await safeRows(sql, params);
  return rows[0] || fallback;
}

function getDateFilter(col, range, startDate, endDate) {
  if (!col || !range || range === 'all') return { clause: '', params: [] };
  if (range === 'today') return { clause: `AND DATE(${col}) = CURDATE()`, params: [] };
  if (range === '7d' || range === 'week') return { clause: `AND ${col} >= DATE_SUB(NOW(), INTERVAL 7 DAY)`, params: [] };
  if (range === 'month' || range === '30d') return { clause: `AND ${col} >= DATE_SUB(NOW(), INTERVAL 30 DAY)`, params: [] };
  if (range === 'year') return { clause: `AND ${col} >= DATE_SUB(NOW(), INTERVAL 365 DAY)`, params: [] };
  if (range === 'custom' && startDate && endDate) {
    return { clause: `AND DATE(${col}) BETWEEN ? AND ?`, params: [startDate, endDate] };
  }
  return { clause: '', params: [] };
}

function getAliasesForKey(rawKey) {
  const k = String(rawKey || '').trim();
  for (const group of MODULE_ALIAS_GROUPS) {
    if (group.includes(k)) return group;
  }
  return [k];
}

async function resolveEnabledModulesMap() {
  const [settingsRows, auraMods, moduleSettings, subRows] = await Promise.all([
    safeRows('SELECT * FROM aura_settings LIMIT 1'),
    safeRows('SELECT id, name, module, active FROM aura_modules'),
    safeRows('SELECT module_key, is_enabled FROM aura_module_settings'),
    safeRows('SELECT sub_module_key, is_enabled FROM aura_sub_module_settings'),
  ]);

  const settingsRow = settingsRows[0] || {};
  const map = {};
  const setGroup = (key, val) => {
    const b = Boolean(val);
    getAliasesForKey(key).forEach((alias) => {
      map[alias] = b;
    });
  };

  for (const ms of moduleSettings) {
    if (ms?.module_key) setGroup(ms.module_key, Number(ms.is_enabled) === 1);
  }
  for (const m of auraMods) {
    if (!m) continue;
    const hasCol = Boolean(m.module && settingsRow[m.module] !== undefined);
    const enabled = hasCol ? Number(settingsRow[m.module]) === 1 : Number(m.active) === 1;
    setGroup(m.name, enabled);
    if (m.module) setGroup(m.module, enabled);
  }
  // Master columns in aura_settings override earlier flags consistently with adminModules.controller
  for (const group of MODULE_ALIAS_GROUPS) {
    for (const candidateCol of group) {
      if (settingsRow[candidateCol] !== undefined && settingsRow[candidateCol] !== null) {
        setGroup(candidateCol, Number(settingsRow[candidateCol]) === 1);
        break;
      }
    }
  }
  for (const s of subRows) {
    if (s?.sub_module_key) map[s.sub_module_key] = Number(s.is_enabled) === 1;
  }

  const checkKey = (key) => {
    const aliases = getAliasesForKey(key);
    for (const a of aliases) {
      if (map[a] === false) return false;
    }
    for (const a of aliases) {
      if (map[a] === true) return true;
    }
    return map[key] !== false;
  };

  const resolved = {};
  for (const mk of ALL_CANONICAL_MODULES) {
    if (mk === 'settings') {
      resolved[mk] = true;
    } else if (mk === 'front-end') {
      resolved[mk] = map.ecommerce !== false && map.shop !== false && map['front-end'] !== false;
    } else if (mk === 'emenu') {
      resolved[mk] = Boolean(map.emenu || map.module_emenu || map.e_menu);
    } else if (mk === 'companies') {
      resolved[mk] = checkKey('multi_biller');
    } else if (mk === 'commission') {
      resolved[mk] = checkKey('commission') && (checkKey('sales') || checkKey('crm') || checkKey('accounting') || checkKey('hr'));
    } else if (mk === 'calendar') {
      resolved[mk] = checkKey('calendar') && (
        checkKey('hr') || checkKey('attendance') || checkKey('projects') || checkKey('crm') ||
        checkKey('schools') || checkKey('clinic') || checkKey('gym')
      );
    } else if (mk === 'people') {
      const anyBiz = ALL_CANONICAL_MODULES.some((k) => !['settings', 'reports', 'people'].includes(k) && checkKey(k));
      resolved[mk] = anyBiz || checkKey('people');
    } else {
      resolved[mk] = checkKey(mk);
    }
  }
  resolved.fuel = checkKey('fuel');
  return { resolved, rawMap: map };
}

function buildPermissionChecker(req, extraGroupPermSet) {
  const user = req.user || {};
  const role = String(user.role || user.group_name || '').toLowerCase();
  const isPrivileged = Boolean(req.Owner || req.Admin || Number(user.level) <= 2 || role === 'owner' || role === 'admin');
  const gp = req.GP || {};

  return (moduleKey) => {
    if (isPrivileged) return true;
    if (role === 'buyer' && !['sales', 'inventory', 'reports'].includes(moduleKey)) return false;
    if (role === 'supplier' && !['procurement', 'inventory', 'reports'].includes(moduleKey)) return false;

    const candidates = MODULE_PERMISSION_MAP[moduleKey] || [`${moduleKey}-index`, moduleKey];
    for (const key of candidates) {
      if (Number(gp[key]) === 1 || gp[key] === true || extraGroupPermSet.has(key)) {
        return true;
      }
    }
    return false;
  };
}

function buildModuleCollectors({ range, startDate, endDate, canViewCost, canViewPrice, storeScope }) {
  const money = (v) => (canViewPrice ? num(v) : null);
  const costVal = (v) => (canViewCost ? num(v) : null);
  const maskedFinancials = (!canViewPrice || !canViewCost) ? ['financial_values_restricted'] : [];
  const sf = (col = 'biller_id') => buildStoreSqlFilter(col, storeScope);

  return {
    inventory: async () => {
      const bf = sf('biller_id');
      const [prod, cat, brand, wh, trf, adj, cnt, rec, con, usg, rew] = await Promise.all([
        safeRow(`SELECT COUNT(*) total_products, COALESCE(SUM(quantity),0) total_units,
                 COALESCE(SUM(CASE WHEN quantity > 0 THEN quantity ELSE 0 END),0) pos_units,
                 COALESCE(SUM(price * quantity),0) retail_val, COALESCE(SUM(cost * quantity),0) cost_val,
                 COALESCE(SUM(CASE WHEN quantity > 0 THEN price * quantity ELSE 0 END),0) pos_retail_val,
                 COALESCE(SUM(CASE WHEN quantity > 0 THEN cost * quantity ELSE 0 END),0) pos_cost_val,
                 SUM(CASE WHEN quantity > 0 AND quantity <= COALESCE(alert_quantity, 5) THEN 1 ELSE 0 END) low_stock,
                 SUM(CASE WHEN quantity <= 0 THEN 1 ELSE 0 END) out_of_stock
                 FROM aura_products WHERE 1=1 ${bf.clause}`, bf.params),
        safeRow('SELECT COUNT(*) c FROM aura_categories'),
        safeRow('SELECT COUNT(*) c FROM aura_brands'),
        safeRow('SELECT COUNT(*) c FROM aura_warehouses'),
        safeRow('SELECT COUNT(*) c FROM aura_transfers'),
        safeRow(`SELECT COUNT(*) c FROM aura_adjustments WHERE 1=1 ${bf.clause}`, bf.params),
        safeRow('SELECT COUNT(*) c FROM aura_stock_counts'),
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(total_amount),0) amt FROM aura_stock_received WHERE 1=1 ${bf.clause}`, bf.params),
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(grand_total),0) amt FROM aura_consignments WHERE 1=1 ${bf.clause}`, bf.params),
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(total_cost),0) amt FROM aura_enter_using_stock WHERE 1=1 ${bf.clause}`, bf.params),
        safeRow('SELECT COUNT(*) c, COALESCE(SUM(points_used),0) pts FROM aura_rewards_exchange'),
      ]);
      return {
        maskedFields: maskedFinancials,
        metrics: {
          totalProducts: int(prod.total_products),
          totalStockUnits: num(prod.total_units),
          positiveStockUnits: num(prod.pos_units),
          stockValuation: money(prod.retail_val),
          positiveStockValuation: money(prod.pos_retail_val),
          stockCostValuation: costVal(prod.cost_val),
          positiveCostValuation: costVal(prod.pos_cost_val),
          lowStockCount: int(prod.low_stock),
          outOfStockCount: int(prod.out_of_stock),
          categoriesCount: int(cat.c),
          brandsCount: int(brand.c),
          warehousesCount: int(wh.c),
          transfersCount: int(trf.c),
          adjustmentsCount: int(adj.c),
          stockCountsCount: int(cnt.c),
          stockReceivedCount: int(rec.c),
          stockReceivedAmount: costVal(rec.amt),
          consignmentsCount: int(con.c),
          usingStockCount: int(usg.c),
          rewardsExchangeCount: int(rew.c),
        },
      };
    },

    procurement: async () => {
      const df = getDateFilter('date', range, startDate, endDate);
      const bf = sf('biller_id');
      const [pur, po, pr, sup] = await Promise.all([
        safeRow(`SELECT COUNT(*) total, COALESCE(SUM(grand_total),0) spend, COALESCE(SUM(paid),0) paid,
                 COALESCE(SUM(GREATEST(grand_total - COALESCE(paid,0), 0)),0) payable,
                 SUM(CASE WHEN status = 'received' THEN 1 ELSE 0 END) received_cnt
                 FROM aura_purchases WHERE 1=1 ${df.clause} ${bf.clause}`, [...df.params, ...bf.params]),
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(grand_total),0) amt,
                 SUM(CASE WHEN status IN ('pending','ordered') THEN 1 ELSE 0 END) open_cnt
                 FROM aura_purchases_order WHERE 1=1 ${df.clause} ${bf.clause}`, [...df.params, ...bf.params]),
        safeRow(`SELECT COUNT(*) c, SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) open_cnt
                 FROM aura_purchases_request WHERE 1=1 ${df.clause} ${bf.clause}`, [...df.params, ...bf.params]),
        safeRow("SELECT COUNT(*) c FROM aura_companies WHERE group_name = 'supplier'"),
      ]);
      return {
        maskedFields: !canViewCost ? ['spend_amounts_restricted'] : [],
        metrics: {
          totalPurchases: int(pur.total),
          receivedCount: int(pur.received_cnt),
          totalSpend: costVal(pur.spend),
          totalPaid: costVal(pur.paid),
          totalPayable: costVal(pur.payable),
          purchaseOrdersCount: int(po.c),
          openPOs: int(po.open_cnt),
          poValue: costVal(po.amt),
          purchaseRequestsCount: int(pr.c),
          pendingPRs: int(pr.open_cnt),
          suppliersCount: int(sup.c),
        },
      };
    },

    sales: async () => {
      const df = getDateFilter('date', range, startDate, endDate);
      const bf = sf('biller_id');
      const [sal, qot, so, del, ret, fuel] = await Promise.all([
        safeRow(`SELECT COUNT(*) total_sales, COALESCE(SUM(grand_total),0) total_rev, COALESCE(SUM(paid),0) total_paid,
                 COALESCE(SUM(GREATEST(grand_total - COALESCE(paid,0), 0)),0) receivable,
                 SUM(CASE WHEN pos IS NULL OR pos = 0 THEN 1 ELSE 0 END) wholesale_cnt,
                 COALESCE(SUM(CASE WHEN pos IS NULL OR pos = 0 THEN grand_total ELSE 0 END),0) wholesale_rev,
                 SUM(CASE WHEN pos = 1 THEN 1 ELSE 0 END) pos_cnt,
                 COALESCE(SUM(CASE WHEN pos = 1 THEN grand_total ELSE 0 END),0) pos_rev,
                 SUM(CASE WHEN sale_status IN ('completed','delivered','paid') THEN 1 ELSE 0 END) completed_cnt,
                 SUM(CASE WHEN sale_status IN ('pending','processing','') OR sale_status IS NULL THEN 1 ELSE 0 END) pending_cnt
                 FROM aura_sales WHERE 1=1 ${df.clause} ${bf.clause}`, [...df.params, ...bf.params]),
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(grand_total),0) amt FROM aura_quotes WHERE 1=1 ${df.clause} ${bf.clause}`, [...df.params, ...bf.params]),
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(grand_total),0) amt FROM aura_sales_order WHERE 1=1 ${df.clause} ${bf.clause}`, [...df.params, ...bf.params]),
        safeRow(`SELECT COUNT(*) c FROM aura_deliveries WHERE 1=1 ${df.clause} ${bf.clause}`, [...df.params, ...bf.params]),
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(grand_total),0) amt FROM aura_returns WHERE 1=1 ${df.clause}`, df.params),
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(total),0) amt FROM aura_fuel_sales WHERE 1=1 ${df.clause}`, df.params),
      ]);
      return {
        maskedFields: !canViewPrice ? ['revenue_amounts_restricted'] : [],
        metrics: {
          totalSales: int(sal.total_sales),
          totalRevenue: money(sal.total_rev),
          totalPaid: money(sal.total_paid),
          totalReceivable: money(sal.receivable),
          wholesaleCount: int(sal.wholesale_cnt),
          wholesaleRevenue: money(sal.wholesale_rev),
          posCount: int(sal.pos_cnt),
          posRevenue: money(sal.pos_rev),
          completedOrders: int(sal.completed_cnt),
          pendingOrders: int(sal.pending_cnt),
          quotesCount: int(qot.c),
          quotesValue: money(qot.amt),
          salesOrdersCount: int(so.c),
          salesOrdersValue: money(so.amt),
          deliveriesCount: int(del.c),
          returnsCount: int(ret.c),
          returnsValue: money(ret.amt),
          fuelSalesCount: int(fuel.c),
          fuelRevenue: money(fuel.amt),
        },
      };
    },

    pos: async () => {
      const df = getDateFilter('date', range, startDate, endDate);
      const bf = sf('biller_id');
      const [posSal, reg, susp, gift] = await Promise.all([
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(grand_total),0) rev, COALESCE(SUM(paid),0) paid
                 FROM aura_sales WHERE pos = 1 ${df.clause} ${bf.clause}`, [...df.params, ...bf.params]),
        safeRow(`SELECT COUNT(*) total_shifts,
                 SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) open_cnt,
                 SUM(CASE WHEN status = 'close' OR status = 'closed' THEN 1 ELSE 0 END) closed_cnt,
                 COALESCE(SUM(CASE WHEN status = 'open' THEN cash_in_hand ELSE 0 END),0) active_cash
                 FROM aura_pos_register WHERE 1=1 ${bf.clause}`, bf.params),
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(total),0) amt FROM aura_suspended_bills WHERE 1=1 ${bf.clause}`, bf.params),
        safeRow('SELECT COUNT(*) c, COALESCE(SUM(balance),0) bal FROM aura_gift_cards'),
      ]);
      return {
        maskedFields: !canViewPrice ? ['pos_amounts_restricted'] : [],
        metrics: {
          posOrdersCount: int(posSal.c),
          posRevenue: money(posSal.rev),
          posPaid: money(posSal.paid),
          totalShifts: int(reg.total_shifts),
          openRegisters: int(reg.open_cnt),
          closedRegisters: int(reg.closed_cnt),
          activeCashInHand: money(reg.active_cash),
          suspendedBillsCount: int(susp.c),
          suspendedAmount: money(susp.amt),
          giftCardsCount: int(gift.c),
          giftCardsBalance: money(gift.bal),
        },
      };
    },

    asset: async () => {
      const [ast, maint, assign, cats] = await Promise.all([
        safeRow(`SELECT COUNT(*) total, COALESCE(SUM(purchase_cost),0) pcost,
                 COALESCE(SUM(current_value),0) cval, COALESCE(SUM(accumulated_depreciation),0) dep,
                 SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) active_cnt
                 FROM aura_assets`),
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(cost),0) cost,
                 SUM(CASE WHEN status IN ('scheduled','pending','in_progress') THEN 1 ELSE 0 END) due_cnt
                 FROM aura_asset_maintenances`),
        safeRow("SELECT COUNT(*) c FROM aura_asset_assignments WHERE returned_date IS NULL"),
        safeRow('SELECT COUNT(*) c FROM aura_asset_categories'),
      ]);
      return {
        maskedFields: maskedFinancials,
        metrics: {
          totalAssets: int(ast.total),
          activeAssets: int(ast.active_cnt),
          purchaseCost: costVal(ast.pcost),
          currentValue: money(ast.cval),
          accumulatedDepreciation: money(ast.dep),
          maintenancesCount: int(maint.c),
          maintenanceDue: int(maint.due_cnt),
          maintenanceCost: costVal(maint.cost),
          activeAssignments: int(assign.c),
          categoriesCount: int(cats.c),
        },
      };
    },

    leasing: async () => {
      const [veh, resv, leases] = await Promise.all([
        safeRow('SELECT COUNT(*) c FROM aura_vehicles'),
        safeRow('SELECT COUNT(*) c FROM aura_reservation'),
        safeRow("SELECT COUNT(*) c, COALESCE(SUM(grand_total),0) amt FROM aura_sales_order WHERE module_type LIKE '%leas%' OR module_type LIKE '%rent%'"),
      ]);
      return {
        maskedFields: !canViewPrice ? ['lease_amounts_restricted'] : [],
        metrics: {
          vehiclesCount: int(veh.c),
          reservationsCount: int(resv.c),
          leaseContractsCount: int(leases.c),
          leaseRevenue: money(leases.amt),
        },
      };
    },

    store_sales: async () => {
      const bf = sf('biller_id');
      const [st, so, del] = await Promise.all([
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(grand_total),0) amt FROM aura_sales_order WHERE store_sale = 1 ${bf.clause}`, bf.params),
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(grand_total),0) amt FROM aura_sales_order WHERE 1=1 ${bf.clause}`, bf.params),
        safeRow(`SELECT COUNT(*) c FROM aura_deliveries WHERE 1=1 ${bf.clause}`, bf.params),
      ]);
      return {
        maskedFields: !canViewPrice ? ['store_amounts_restricted'] : [],
        metrics: {
          storeOrdersCount: int(st.c),
          storeRevenue: money(st.amt),
          totalSalesOrders: int(so.c),
          deliveriesCount: int(del.c),
        },
      };
    },

    repairs: async () => {
      const [rep, chk, maint, mach] = await Promise.all([
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(grand_total),0) rev,
                 SUM(CASE WHEN status NOT IN ('completed','delivered','done') THEN 1 ELSE 0 END) open_cnt
                 FROM aura_repairs`),
        safeRow('SELECT COUNT(*) c FROM aura_repair_checks'),
        safeRow('SELECT COUNT(*) c, COALESCE(SUM(amount),0) amt FROM aura_maintenance'),
        safeRow('SELECT COUNT(*) c FROM aura_machine_types'),
      ]);
      return {
        maskedFields: !canViewPrice ? ['repair_amounts_restricted'] : [],
        metrics: {
          totalRepairs: int(rep.c),
          openRepairs: int(rep.open_cnt),
          repairsRevenue: money(rep.rev),
          repairChecksCount: int(chk.c),
          maintenancesCount: int(maint.c),
          maintenanceAmount: money(maint.amt),
          machineTypesCount: int(mach.c),
        },
      };
    },

    concretes: async () => {
      const [sal, trk, adj, fuel] = await Promise.all([
        safeRow('SELECT COUNT(*) c, COALESCE(SUM(grand_total),0) rev, COALESCE(SUM(total_items),0) qty FROM aura_con_sales'),
        safeRow('SELECT COUNT(*) c FROM aura_con_trucks'),
        safeRow('SELECT COUNT(*) c FROM aura_con_adjustments'),
        safeRow('SELECT COUNT(*) c FROM aura_con_fuels'),
      ]);
      return {
        maskedFields: !canViewPrice ? ['concrete_amounts_restricted'] : [],
        metrics: {
          concreteSalesCount: int(sal.c),
          concreteRevenue: money(sal.rev),
          totalVolumeM3: num(sal.qty),
          mixerTrucksCount: int(trk.c),
          adjustmentsCount: int(adj.c),
          fuelLogsCount: int(fuel.c),
        },
      };
    },

    truckings: async () => {
      const [trk, ctrk, del] = await Promise.all([
        safeRow('SELECT COUNT(*) c FROM aura_con_trucks'),
        safeRow('SELECT COUNT(*) c FROM aura_customer_trucks'),
        safeRow('SELECT COUNT(*) c FROM aura_deliveries'),
      ]);
      return {
        maskedFields: [],
        metrics: {
          fleetTrucks: int(trk.c),
          customerTrucks: int(ctrk.c),
          deliveriesCount: int(del.c),
        },
      };
    },

    clearances: async () => {
      const row = await safeRow(`
        SELECT COUNT(*) total,
               SUM(CASE WHEN clear_reference_no IS NOT NULL OR clear_date IS NOT NULL THEN 1 ELSE 0 END) cleared_cnt,
               SUM(CASE WHEN clear_reference_no IS NULL AND clear_date IS NULL THEN 1 ELSE 0 END) pending_cnt,
               COALESCE(SUM(clear_amount),0) cleared_amt
        FROM aura_deliveries`);
      return {
        maskedFields: !canViewPrice ? ['clearance_amounts_restricted'] : [],
        metrics: {
          totalDeliveries: int(row.total),
          clearedCount: int(row.cleared_cnt),
          pendingClearance: int(row.pending_cnt),
          clearedAmount: money(row.cleared_amt),
        },
      };
    },

    projects: async () => {
      const [proj, task, mile, mem] = await Promise.all([
        safeRow("SELECT COUNT(*) c, SUM(CASE WHEN status = 1 OR approve_status = 'approved' THEN 1 ELSE 0 END) active_cnt FROM aura_projects"),
        safeRow('SELECT COUNT(*) c, COALESCE(AVG(progress),0) avg_prog FROM aura_projects_tasks'),
        safeRow('SELECT COUNT(*) c FROM aura_projects_milestones'),
        safeRow('SELECT COUNT(*) c FROM aura_projects_members'),
      ]);
      return {
        maskedFields: [],
        metrics: {
          totalProjects: int(proj.c),
          activeProjects: int(proj.active_cnt),
          tasksCount: int(task.c),
          avgTaskProgress: num(task.avg_prog),
          milestonesCount: int(mile.c),
          membersCount: int(mem.c),
        },
      };
    },

    workorder: async () => {
      const [bom, conv, cost] = await Promise.all([
        safeRow('SELECT COUNT(*) c, SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END) active_cnt FROM aura_boms'),
        safeRow('SELECT COUNT(*) c, COALESCE(SUM(quantity),0) qty FROM aura_converts'),
        safeRow('SELECT COUNT(*) c FROM aura_costing'),
      ]);
      return {
        maskedFields: [],
        metrics: {
          bomsCount: int(bom.c),
          activeBoms: int(bom.active_cnt),
          conversionsCount: int(conv.c),
          producedQuantity: num(conv.qty),
          costingsCount: int(cost.c),
        },
      };
    },

    clinic: async () => {
      const [vis, ops, cats, patho] = await Promise.all([
        safeRow(`SELECT COUNT(*) total,
                 SUM(CASE WHEN UPPER(COALESCE(patience_type,'')) = 'OPD' OR patience_type IS NULL THEN 1 ELSE 0 END) opd_cnt,
                 SUM(CASE WHEN UPPER(COALESCE(patience_type,'')) = 'IPD' THEN 1 ELSE 0 END) ipd_cnt
                 FROM aura_clinic_ipd_opd`),
        safeRow('SELECT COUNT(*) c FROM aura_clinic_operations'),
        safeRow('SELECT COUNT(*) c FROM aura_clinic_op_categories'),
        safeRow('SELECT COUNT(*) c FROM aura_clinic_pathology'),
      ]);
      return {
        maskedFields: [],
        metrics: {
          totalVisits: int(vis.total),
          opdVisits: int(vis.opd_cnt),
          ipdAdmissions: int(vis.ipd_cnt),
          operationsCount: int(ops.c),
          categoriesCount: int(cats.c),
          pathologyCount: int(patho.c),
        },
      };
    },

    schools: async () => {
      const [enr, cls, tch, sch, fees] = await Promise.all([
        safeRow('SELECT COUNT(*) c FROM aura_sh_study_infos'),
        safeRow('SELECT COUNT(*) c FROM aura_sh_classes'),
        safeRow('SELECT COUNT(*) c FROM aura_sh_teachers'),
        safeRow('SELECT COUNT(*) c FROM aura_sh_scholarships'),
        safeRow('SELECT COUNT(*) c, COALESCE(SUM(amount),0) amt FROM aura_sh_student_fees_master'),
      ]);
      return {
        maskedFields: !canViewPrice ? ['tuition_amounts_restricted'] : [],
        metrics: {
          enrollmentsCount: int(enr.c),
          classesCount: int(cls.c),
          teachersCount: int(tch.c),
          scholarshipsCount: int(sch.c),
          feeRecordsCount: int(fees.c),
          totalTuitionFees: money(fees.amt),
        },
      };
    },

    rooms: async () => {
      const [fl, rm, rsv, susp] = await Promise.all([
        safeRow('SELECT COUNT(*) c FROM aura_floors'),
        safeRow('SELECT COUNT(*) c FROM aura_sh_rooms'),
        safeRow('SELECT COUNT(*) c FROM aura_reservation'),
        safeRow('SELECT COUNT(*) c FROM aura_suspended_bills WHERE table_name IS NOT NULL'),
      ]);
      return {
        maskedFields: [],
        metrics: {
          floorsCount: int(fl.c),
          roomsCount: int(rm.c),
          reservationsCount: int(rsv.c),
          activeOccupied: int(susp.c),
        },
      };
    },

    tickets: async () => {
      const [tkt, sch] = await Promise.all([
        safeRow("SELECT COUNT(*) c, SUM(CASE WHEN status = 1 OR status = 'active' THEN 1 ELSE 0 END) active_cnt FROM aura_event_tickets"),
        safeRow('SELECT COUNT(*) c FROM aura_event_schedule'),
      ]);
      return {
        maskedFields: [],
        metrics: {
          ticketsCount: int(tkt.c),
          activeTickets: int(tkt.active_cnt),
          schedulesCount: int(sch.c),
        },
      };
    },

    gym: async () => {
      const [wk, slot, bk] = await Promise.all([
        safeRow('SELECT COUNT(*) c FROM aura_gym_workouts'),
        safeRow('SELECT COUNT(*) c FROM aura_gym_workout_time'),
        safeRow('SELECT COUNT(*) c FROM aura_gym_booking'),
      ]);
      return {
        maskedFields: [],
        metrics: {
          workoutsCount: int(wk.c),
          workoutSlotsCount: int(slot.c),
          bookingsCount: int(bk.c),
        },
      };
    },

    crm: async () => {
      const [comp, grp, leads, msgs] = await Promise.all([
        safeRow(`SELECT SUM(CASE WHEN group_name = 'customer' THEN 1 ELSE 0 END) cust_cnt,
                 SUM(CASE WHEN group_name = 'lead' OR source IS NOT NULL THEN 1 ELSE 0 END) lead_cnt
                 FROM aura_companies`),
        safeRow('SELECT COUNT(*) c FROM aura_customer_groups'),
        safeRow('SELECT COUNT(*) c FROM aura_leads'),
        safeRow('SELECT COUNT(*) c, SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) unread_cnt FROM aura_theme_contact_messages'),
      ]);
      return {
        maskedFields: [],
        metrics: {
          customersCount: int(comp.cust_cnt),
          leadsCount: int(comp.lead_cnt) + int(leads.c),
          customerGroupsCount: int(grp.c),
          inquiriesCount: int(msgs.c),
          unreadInquiries: int(msgs.unread_cnt),
        },
      };
    },

    people: async () => {
      const hasStoreFilter = Array.isArray(storeScope?.effectiveBillerIds);
      const uFilterClause = hasStoreFilter
        ? storeScope.effectiveBillerIds.length === 0
          ? 'AND 1 = 0'
          : `AND (u.biller_id IN (${storeScope.effectiveBillerIds.map(() => '?').join(',')}) OR EXISTS (SELECT 1 FROM aura_user_billers ub WHERE ub.user_id = u.id AND ub.biller_id IN (${storeScope.effectiveBillerIds.map(() => '?').join(',')})))`
        : '';
      const uFilterParams = hasStoreFilter && storeScope.effectiveBillerIds.length > 0
        ? [...storeScope.effectiveBillerIds, ...storeScope.effectiveBillerIds]
        : [];
      const [summary, roles] = await Promise.all([
        safeRow(`SELECT COUNT(*) total_users,
                 SUM(CASE WHEN u.active = 1 OR u.status = 'active' THEN 1 ELSE 0 END) active_users,
                 SUM(CASE WHEN u.active = 0 OR u.status = 'inactive' THEN 1 ELSE 0 END) inactive_users
                 FROM aura_users u WHERE u.deleted_at IS NULL ${uFilterClause}`, uFilterParams),
        safeRows(`SELECT COALESCE(LOWER(g.name), 'other') AS role_name, COUNT(*) AS cnt
                  FROM aura_users u
                  LEFT JOIN aura_groups g ON g.id = u.group_id
                  WHERE u.deleted_at IS NULL ${uFilterClause}
                  GROUP BY COALESCE(LOWER(g.name), 'other')
                  ORDER BY cnt DESC`, uFilterParams),
      ]);
      const roleMap = {};
      roles.forEach((r) => { roleMap[r.role_name] = int(r.cnt); });
      return {
        maskedFields: [],
        metrics: {
          totalUsers: int(summary.total_users),
          activeUsers: int(summary.active_users),
          inactiveUsers: int(summary.inactive_users),
          customersCount: roleMap.customer || 0,
          suppliersCount: roleMap.supplier || 0,
          borrowersCount: roleMap.borrower || 0,
          staffCount: (roleMap.employee || 0) + (roleMap.staff || 0) + (roleMap.salesman || 0) + (roleMap.branch || 0) + (roleMap.audit || 0) + (roleMap.teacher || 0) + (roleMap.driver || 0),
          ownersCount: roleMap.owner || 0,
          roleBreakdown: roles.map((r) => ({ role: r.role_name, count: int(r.cnt) })),
        },
      };
    },

    hr: async () => {
      const [emp, dept, pos, cntr, kpi] = await Promise.all([
        safeRow('SELECT COUNT(*) c FROM aura_hr_employees'),
        safeRow('SELECT COUNT(*) c FROM aura_hr_departments'),
        safeRow('SELECT COUNT(*) c FROM aura_hr_positions'),
        safeRow('SELECT COUNT(*) c FROM aura_hr_employees_contract'),
        safeRow('SELECT COUNT(*) c FROM aura_hr_kpi'),
      ]);
      return {
        maskedFields: [],
        metrics: {
          employeesCount: int(emp.c),
          departmentsCount: int(dept.c),
          positionsCount: int(pos.c),
          contractsCount: int(cntr.c),
          kpiEvaluationsCount: int(kpi.c),
        },
      };
    },

    attendance: async () => {
      const [att, shft, lvs, dev] = await Promise.all([
        safeRow(`SELECT COUNT(*) total, COALESCE(SUM(present),0) presents, COALESCE(SUM(absent),0) absents,
                 COALESCE(SUM(COALESCE(normal_ot,0) + COALESCE(weekend_ot,0) + COALESCE(holiday_ot,0)),0) ot_hrs
                 FROM aura_att_attedances`),
        safeRow(`SELECT COUNT(*) c, SUM(CASE WHEN shift_date = CURDATE() THEN 1 ELSE 0 END) today_cnt FROM aura_attendances`),
        safeRow("SELECT COUNT(*) c, SUM(CASE WHEN status IS NULL OR status = 'pending' OR status = 0 THEN 1 ELSE 0 END) pending_cnt FROM aura_att_take_leaves"),
        safeRow('SELECT COUNT(*) c FROM aura_att_devices'),
      ]);
      return {
        maskedFields: [],
        metrics: {
          attendanceRecords: int(att.total),
          presentsTotal: int(att.presents),
          absentsTotal: int(att.absents),
          overtimeHours: num(att.ot_hrs),
          shiftRecordsCount: int(shft.c),
          todayCheckins: int(shft.today_cnt),
          leaveRequestsCount: int(lvs.c),
          pendingLeavesCount: int(lvs.pending_cnt),
          devicesCount: int(dev.c),
        },
      };
    },

    payroll: async () => {
      const [sal, adv] = await Promise.all([
        safeRow(`SELECT COUNT(*) runs, COALESCE(SUM(total_gross_salary),0) gross,
                 COALESCE(SUM(total_net_pay),0) net, COALESCE(SUM(total_paid),0) paid,
                 COALESCE(SUM(total_tax_payment),0) tax
                 FROM aura_pay_salaries`),
        safeRow('SELECT COUNT(*) c, COALESCE(SUM(amount),0) amt FROM aura_pay_cash_advances'),
      ]);
      return {
        maskedFields: !canViewCost ? ['payroll_amounts_restricted'] : [],
        metrics: {
          payrollRuns: int(sal.runs),
          totalGrossSalary: costVal(sal.gross),
          totalNetPay: costVal(sal.net),
          totalPaidSalary: costVal(sal.paid),
          totalTaxWithheld: costVal(sal.tax),
          cashAdvancesCount: int(adv.c),
          cashAdvancesAmount: costVal(adv.amt),
        },
      };
    },

    accounting: async () => {
      const [charts, gl, cash, jrn, ar, ap] = await Promise.all([
        safeRow('SELECT COUNT(*) c FROM aura_gl_charts'),
        safeRow(`SELECT COUNT(*) c,
                 COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END),0) debits,
                 COALESCE(SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END),0) credits
                 FROM aura_gl_trans`),
        safeRow('SELECT COUNT(*) c FROM aura_cash_accounts'),
        safeRow('SELECT COUNT(*) c FROM aura_account_journals'),
        safeRow('SELECT COALESCE(SUM(GREATEST(grand_total - COALESCE(paid,0), 0)),0) ar FROM aura_sales'),
        safeRow('SELECT COALESCE(SUM(GREATEST(grand_total - COALESCE(paid,0), 0)),0) ap FROM aura_purchases'),
      ]);
      return {
        maskedFields: !canViewPrice ? ['ledger_amounts_restricted'] : [],
        metrics: {
          accountsCount: int(charts.c),
          glTransactionsCount: int(gl.c),
          debitTotal: money(gl.debits),
          creditTotal: money(gl.credits),
          cashAccountsCount: int(cash.c),
          journalsCount: int(jrn.c),
          openReceivable: money(ar.ar),
          openPayable: costVal(ap.ap),
        },
      };
    },

    loans: async () => {
      const [ln, app, pay, bor, prod] = await Promise.all([
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(principal_amount),0) principal, COALESCE(SUM(disburse_amount),0) disbursed,
                 SUM(CASE WHEN status IN ('active','approved','disbursed') THEN 1 ELSE 0 END) active_cnt
                 FROM aura_loans`),
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(principal_amount),0) amt,
                 SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) pending_cnt,
                 SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) approved_cnt,
                 SUM(CASE WHEN status IN ('completed','disbursed') THEN 1 ELSE 0 END) disbursed_cnt
                 FROM aura_loan_applications`),
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(paid),0) paid, COALESCE(SUM(balance),0) bal,
                 SUM(CASE WHEN status = 'pending' AND pay_date < CURDATE() THEN 1 ELSE 0 END) overdue_cnt
                 FROM aura_loan_payment`),
        safeRow('SELECT COUNT(*) c FROM aura_loan_borrowers'),
        safeRow('SELECT COUNT(*) c FROM aura_loan_products'),
      ]);
      return {
        maskedFields: !canViewPrice ? ['loan_amounts_restricted'] : [],
        metrics: {
          loansCount: int(ln.c),
          activeLoans: int(ln.active_cnt),
          disbursedPortfolio: money(num(ln.principal) > 0 ? ln.principal : app.amt),
          applicationsCount: int(app.c),
          applicationsTotalAmount: money(app.amt),
          pendingApplications: int(app.pending_cnt),
          approvedApplications: int(app.approved_cnt),
          completedApplications: int(app.disbursed_cnt),
          borrowersCount: int(bor.c),
          loanProductsCount: int(prod.c),
          repaymentSchedulesCount: int(pay.c),
          repaymentsPaid: money(pay.paid),
          outstandingBalance: money(pay.bal),
          overdueRepayments: int(pay.overdue_cnt),
        },
      };
    },

    pawns: async () => {
      const [pw, items] = await Promise.all([
        safeRow('SELECT COUNT(*) c, COALESCE(SUM(principal),0) principal, COALESCE(SUM(payment),0) paid FROM aura_pawns'),
        safeRow('SELECT COUNT(*) c FROM aura_pawn_items'),
      ]);
      return {
        maskedFields: !canViewPrice ? ['pawn_amounts_restricted'] : [],
        metrics: {
          pawnsCount: int(pw.c),
          principalTotal: money(pw.principal),
          paidTotal: money(pw.paid),
          pawnItemsCount: int(items.c),
        },
      };
    },

    savings: async () => {
      const [sav, prod] = await Promise.all([
        safeRow('SELECT COUNT(*) c, COALESCE(SUM(initial_amount),0) bal FROM aura_savings'),
        safeRow('SELECT COUNT(*) c FROM aura_saving_products'),
      ]);
      return {
        maskedFields: !canViewPrice ? ['savings_amounts_restricted'] : [],
        metrics: {
          accountsCount: int(sav.c),
          totalDeposits: money(sav.bal),
          savingProductsCount: int(prod.c),
        },
      };
    },

    installments: async () => {
      const [inst, itm] = await Promise.all([
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(principal_amount),0) principal, COALESCE(SUM(deposit),0) dep,
                 SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) active_cnt
                 FROM aura_installments`),
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(paid),0) paid, COALESCE(SUM(balance),0) bal, COALESCE(SUM(penalty),0) pen
                 FROM aura_installment_items`),
      ]);
      return {
        maskedFields: !canViewPrice ? ['installment_amounts_restricted'] : [],
        metrics: {
          contractsCount: int(inst.c),
          activeContracts: int(inst.active_cnt),
          principalTotal: money(inst.principal),
          depositsTotal: money(inst.dep),
          scheduleItemsCount: int(itm.c),
          paidTotal: money(itm.paid),
          outstandingBalance: money(itm.bal),
          penaltyTotal: money(itm.pen),
        },
      };
    },

    property: async () => {
      const [proj, pkg] = await Promise.all([
        safeRow('SELECT COUNT(*) c FROM aura_projects'),
        safeRow('SELECT COUNT(*) c, COALESCE(SUM(price),0) amt FROM aura_customer_package'),
      ]);
      return {
        maskedFields: !canViewPrice ? ['property_amounts_restricted'] : [],
        metrics: {
          projectsCount: int(proj.c),
          packagesCount: int(pkg.c),
          packagesValue: money(pkg.amt),
        },
      };
    },

    commission: async () => {
      const [com, rnk, tgt] = await Promise.all([
        safeRow('SELECT COUNT(*) c, COALESCE(SUM(amount),0) amt FROM aura_commissions'),
        safeRow('SELECT COUNT(*) c FROM aura_sales_rank_commission'),
        safeRow('SELECT COUNT(*) c, COALESCE(SUM(amount),0) amt FROM aura_sale_targets'),
      ]);
      return {
        maskedFields: !canViewPrice ? ['commission_amounts_restricted'] : [],
        metrics: {
          commissionsCount: int(com.c),
          commissionsAmount: money(com.amt),
          rankRulesCount: int(rnk.c),
          targetsCount: int(tgt.c),
          targetsAmount: money(tgt.amt),
        },
      };
    },

    money_change: async () => {
      const [mx, rt, rng] = await Promise.all([
        safeRow('SELECT COUNT(*) c, COALESCE(SUM(grand_total),0) turnover, COALESCE(SUM(commission_amount),0) comm FROM aura_money_exchange'),
        safeRow('SELECT COUNT(*) c FROM aura_money_exchange_rate'),
        safeRow('SELECT COUNT(*) c FROM aura_money_transfer_range'),
      ]);
      return {
        maskedFields: !canViewPrice ? ['exchange_amounts_restricted'] : [],
        metrics: {
          transactionsCount: int(mx.c),
          totalTurnover: money(mx.turnover),
          commissionTotal: money(mx.comm),
          exchangeRatesCount: int(rt.c),
          transferRangesCount: int(rng.c),
        },
      };
    },

    tax: async () => {
      const [itm, rt, dec] = await Promise.all([
        safeRow('SELECT COUNT(*) c, COALESCE(SUM(order_tax),0) tax_amt, COALESCE(SUM(grand_total),0) taxable FROM aura_tax_items'),
        safeRow('SELECT COUNT(*) c FROM aura_tax_rates'),
        safeRow('SELECT COUNT(*) c FROM aura_tax_declaration'),
      ]);
      return {
        maskedFields: !canViewPrice ? ['tax_amounts_restricted'] : [],
        metrics: {
          taxItemsCount: int(itm.c),
          totalOrderTax: money(itm.tax_amt),
          taxableAmount: money(itm.taxable),
          taxRatesCount: int(rt.c),
          declarationsCount: int(dec.c),
        },
      };
    },

    expenses: async () => {
      const df = getDateFilter('date', range, startDate, endDate);
      const bf = sf('biller_id');
      const [exp, cat, bdg] = await Promise.all([
        safeRow(`SELECT COUNT(*) c, COALESCE(SUM(COALESCE(grand_total, amount)),0) total, COALESCE(SUM(paid),0) paid
                 FROM aura_expenses WHERE 1=1 ${df.clause} ${bf.clause}`, [...df.params, ...bf.params]),
        safeRow('SELECT COUNT(*) c FROM aura_expense_categories'),
        safeRow('SELECT COUNT(*) c, COALESCE(SUM(amount),0) amt FROM aura_expenses_budget'),
      ]);
      return {
        maskedFields: !canViewCost ? ['expense_amounts_restricted'] : [],
        metrics: {
          expensesCount: int(exp.c),
          totalAmount: costVal(exp.total),
          totalPaid: costVal(exp.paid),
          categoriesCount: int(cat.c),
          budgetsCount: int(bdg.c),
          budgetAmount: costVal(bdg.amt),
        },
      };
    },

    companies: async () => {
      const [comp, wh, zn] = await Promise.all([
        safeRow(`SELECT COUNT(*) total,
                 SUM(CASE WHEN group_name = 'biller' OR company_type = 'biller' THEN 1 ELSE 0 END) biller_cnt,
                 SUM(CASE WHEN (group_name = 'biller' OR company_type = 'biller') AND (is_active = 1 OR status = 'active') THEN 1 ELSE 0 END) active_billers
                 FROM aura_companies`),
        safeRow('SELECT COUNT(*) c FROM aura_warehouses'),
        safeRow('SELECT COUNT(*) c FROM aura_zones'),
      ]);
      return {
        maskedFields: [],
        metrics: {
          billersCount: int(comp.biller_cnt),
          activeBillers: int(comp.active_billers),
          totalDirectoryCompanies: int(comp.total),
          warehousesCount: int(wh.c),
          zonesCount: int(zn.c),
        },
      };
    },

    calendar: async () => {
      const [cal, ev] = await Promise.all([
        safeRow('SELECT COUNT(*) c, SUM(CASE WHEN holiday = 1 THEN 1 ELSE 0 END) hol_cnt FROM aura_calendar'),
        safeRow('SELECT COUNT(*) c FROM aura_event_schedule'),
      ]);
      return {
        maskedFields: [],
        metrics: {
          eventsCount: int(cal.c),
          holidaysCount: int(cal.hol_cnt),
          schedulesCount: int(ev.c),
        },
      };
    },

    'front-end': async () => {
      const [pst, bnr, msg, rev, news] = await Promise.all([
        safeRow('SELECT COUNT(*) c, COALESCE(SUM(views),0) views FROM aura_theme_posts'),
        safeRow('SELECT COUNT(*) c FROM aura_theme_banners'),
        safeRow('SELECT COUNT(*) c, SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) unread FROM aura_theme_contact_messages'),
        safeRow('SELECT COUNT(*) c FROM aura_theme_reviews'),
        safeRow('SELECT COUNT(*) c FROM aura_theme_newsletter'),
      ]);
      return {
        maskedFields: [],
        metrics: {
          postsCount: int(pst.c),
          totalViews: int(pst.views),
          bannersCount: int(bnr.c),
          contactMessagesCount: int(msg.c),
          unreadMessages: int(msg.unread),
          reviewsCount: int(rev.c),
          newsletterSubscribers: int(news.c),
        },
      };
    },

    emenu: async () => {
      const bf = sf('biller_id');
      const cf = sf('id');
      const [stores, fl, prd] = await Promise.all([
        safeRow(`SELECT COUNT(*) c FROM aura_companies WHERE emenu_enabled = 1 AND (group_name = 'biller' OR company_type = 'biller') ${cf.clause}`, cf.params),
        safeRow('SELECT COUNT(*) c FROM aura_floors'),
        safeRow(`SELECT COUNT(*) c FROM aura_products WHERE 1=1 ${bf.clause}`, bf.params),
      ]);
      return {
        maskedFields: [],
        metrics: {
          enabledStoresCount: int(stores.c),
          floorsCount: int(fl.c),
          menuItemsCount: int(prd.c),
        },
      };
    },

    telegram: async () => {
      const [bots, cust] = await Promise.all([
        safeRow("SELECT COUNT(*) c, SUM(CASE WHEN status = 1 OR status = 'active' THEN 1 ELSE 0 END) active_cnt FROM aura_telegram_bots"),
        safeRow('SELECT COUNT(*) c FROM aura_telegram_customers'),
      ]);
      return {
        maskedFields: [],
        metrics: {
          botsCount: int(bots.c),
          activeBots: int(bots.active_cnt),
          telegramCustomersCount: int(cust.c),
        },
      };
    },

    reports: async () => {
      const [sal, pur, gl, aud] = await Promise.all([
        safeRow('SELECT COUNT(*) c FROM aura_sales'),
        safeRow('SELECT COUNT(*) c FROM aura_purchases'),
        safeRow('SELECT COUNT(*) c FROM aura_gl_trans'),
        safeRow('SELECT COUNT(*) c FROM aura_user_audit_trails'),
      ]);
      return {
        maskedFields: [],
        metrics: {
          salesRecords: int(sal.c),
          purchaseRecords: int(pur.c),
          glTransactions: int(gl.c),
          auditEntries: int(aud.c),
        },
      };
    },

    settings: async () => {
      const [grp, pkey, lgn, aud, api, cur, lic] = await Promise.all([
        safeRow('SELECT COUNT(*) c FROM aura_groups'),
        safeRow('SELECT COUNT(*) c FROM aura_permission_keys'),
        safeRow('SELECT COUNT(*) c FROM aura_user_logins'),
        safeRow('SELECT COUNT(*) c FROM aura_user_audit_trails'),
        safeRow('SELECT COUNT(*) c FROM aura_api_keys'),
        safeRow('SELECT COUNT(*) c FROM aura_currencies'),
        safeRow('SELECT status, expires_at FROM aura_license ORDER BY id DESC LIMIT 1'),
      ]);
      return {
        maskedFields: [],
        metrics: {
          groupsCount: int(grp.c),
          permissionKeysCount: int(pkey.c),
          loginHistoryCount: int(lgn.c),
          auditTrailsCount: int(aud.c),
          apiKeysCount: int(api.c),
          currenciesCount: int(cur.c),
          licenseStatus: String(lic.status || 'active'),
          licenseExpiresAt: lic.expires_at ? new Date(lic.expires_at).toISOString().slice(0, 10) : 'Perpetual',
        },
      };
    },
  };
}

// In-Memory Telemetry Cache: ensures instant sub-millisecond responses on repeated visits
const DASHBOARD_TELEMETRY_CACHE = new Map();
const DASHBOARD_CACHE_TTL_MS = 25 * 1000; // 25 seconds TTL

function getDashboardCacheKey(req, range, start_date, end_date) {
  const userId = req.user?.id || 'anon';
  const role = req.user?.role || req.user?.group_name || 'user';
  const billerId = req.storeScope?.activeBillerId || req.headers['x-active-biller-id'] || req.query?.biller_id || 'all';
  const showCost = Boolean(req.Owner || req.Admin || Number(req.user?.show_cost) !== 0);
  const showPrice = Boolean(req.Owner || req.Admin || Number(req.user?.show_price) !== 0);
  return `${userId}_${role}_${billerId}_${range}_${start_date || ''}_${end_date || ''}_${showCost}_${showPrice}`;
}

exports.invalidateDashboardCache = () => {
  DASHBOARD_TELEMETRY_CACHE.clear();
};

/**
 * GET /api/admin/dashboard  &  GET /api/admin/dashboard/stats
 * Comprehensive per-module live telemetry with strict module-toggle + RBAC + cost/price security.
 */
exports.getDashboardData = async (req, res) => {
  try {
    const { range = 'all', start_date, end_date } = req.query;
    const isForceRefresh = req.query.refresh === '1' || req.query.refresh === 'true' || req.headers['x-force-refresh'] === '1';
    const cacheKey = getDashboardCacheKey(req, range, start_date, end_date);

    // Fast-path: return cached telemetry if not explicitly refreshing
    if (!isForceRefresh) {
      const cached = DASHBOARD_TELEMETRY_CACHE.get(cacheKey);
      if (cached && (Date.now() - cached.timestamp < DASHBOARD_CACHE_TTL_MS)) {
        return sendSuccess(res, cached.data, 'Dashboard metrics loaded (instant cache)');
      }
    }

    const { resolved: enabledMap } = await resolveEnabledModulesMap();

    // Load group permissions from aura_group_permissions if non-Owner/non-Admin
    const extraGroupPermSet = new Set();
    if (!req.Owner && !req.Admin && req.user?.group_id) {
      const gpRows = await safeRows(
        'SELECT permission_key FROM aura_group_permissions WHERE group_id = ? AND allowed = 1',
        [req.user.group_id]
      );
      gpRows.forEach((r) => {
        if (r.permission_key) extraGroupPermSet.add(r.permission_key);
      });
    }

    const canAccessModule = buildPermissionChecker(req, extraGroupPermSet);
    const canViewCost = Boolean(req.Owner || req.Admin || Number(req.user?.show_cost) !== 0);
    const canViewPrice = Boolean(req.Owner || req.Admin || Number(req.user?.show_price) !== 0);
    const storeScope = req.storeScope || {
      canViewAllStores: Boolean(req.Owner || req.Admin),
      mode: req.Owner || req.Admin ? 'all' : 'scoped',
      activeBillerId: null,
      effectiveBillerIds: null,
      allowedBranchIds: Array.isArray(req.branchIds) ? req.branchIds : [],
    };
    const activeStoreRow = storeScope.activeBillerId
      ? await safeRow('SELECT id, name, company, slug, city FROM aura_companies WHERE id = ? LIMIT 1', [storeScope.activeBillerId])
      : null;

    const collectors = buildModuleCollectors({
      range,
      startDate: start_date,
      endDate: end_date,
      canViewCost,
      canViewPrice,
      storeScope,
    });

    const moduleDetails = {};
    const restrictedModuleKeys = [];
    const activeAuthorizedKeys = [];
    let openModulesCount = 0;

    // Collect telemetry ONLY for modules that are BOTH enabled AND RBAC-authorized
    await Promise.all(
      ALL_CANONICAL_MODULES.map(async (moduleKey) => {
        const enabled = Boolean(enabledMap[moduleKey]);
        if (!enabled) {
          moduleDetails[moduleKey] = { key: moduleKey, enabled: false, authorized: false, status: 'disabled', metrics: {} };
          return;
        }
        openModulesCount += 1;

        const authorized = canAccessModule(moduleKey);
        if (!authorized) {
          restrictedModuleKeys.push(moduleKey);
          moduleDetails[moduleKey] = {
            key: moduleKey,
            enabled: true,
            authorized: false,
            status: 'restricted',
            metrics: null,
          };
          return;
        }

        activeAuthorizedKeys.push(moduleKey);
        const collector = collectors[moduleKey];
        const result = collector ? await collector() : { maskedFields: [], metrics: {} };
        moduleDetails[moduleKey] = {
          key: moduleKey,
          enabled: true,
          authorized: true,
          status: 'active',
          maskedFields: result.maskedFields || [],
          metrics: result.metrics || {},
        };
      })
    );

    // Query chart datasets & operational feeds ONLY if user is authorized for the source module
    const hasSales = Boolean(moduleDetails.sales?.authorized);
    const hasPurchases = Boolean(moduleDetails.procurement?.authorized);
    const hasInventory = Boolean(moduleDetails.inventory?.authorized);
    const hasPos = Boolean(moduleDetails.pos?.authorized);
    const hasAsset = Boolean(moduleDetails.asset?.authorized);
    const hasLoans = Boolean(moduleDetails.loans?.authorized);
    const hasSettings = Boolean(moduleDetails.settings?.authorized);

    const bfMain = buildStoreSqlFilter('biller_id', storeScope);
    const bfSale = buildStoreSqlFilter('s.biller_id', storeScope);

    const [
      salesTrend,
      purchasesTrend,
      topProducts,
      lowStockAlerts,
      recentTransactions,
      assetCategoryRows,
      posPaymentMix,
      recentLoanApps,
      recentAuditRows,
      licenseRow,
    ] = await Promise.all([
      hasSales
        ? safeRows(`
            SELECT DATE_FORMAT(date, '%b %Y') AS month_label, YEAR(date) AS yr, MONTH(date) AS mo,
                   COALESCE(SUM(CASE WHEN pos IS NULL OR pos = 0 THEN grand_total ELSE 0 END), 0) AS wholesale_sales,
                   COALESCE(SUM(CASE WHEN pos = 1 THEN grand_total ELSE 0 END), 0) AS pos_sales,
                   COALESCE(SUM(grand_total), 0) AS total_sales,
                   COUNT(id) AS orders_count
            FROM aura_sales
            WHERE date IS NOT NULL ${bfMain.clause}
            GROUP BY DATE_FORMAT(date, '%b %Y'), YEAR(date), MONTH(date)
            ORDER BY yr DESC, mo DESC
            LIMIT 12
          `, bfMain.params)
        : Promise.resolve([]),
      hasPurchases
        ? safeRows(`
            SELECT DATE_FORMAT(date, '%b %Y') AS month_label, YEAR(date) AS yr, MONTH(date) AS mo,
                   COALESCE(SUM(grand_total), 0) AS purchase_spend,
                   COUNT(id) AS purchase_count
            FROM aura_purchases
            WHERE date IS NOT NULL ${bfMain.clause}
            GROUP BY DATE_FORMAT(date, '%b %Y'), YEAR(date), MONTH(date)
            ORDER BY yr DESC, mo DESC
            LIMIT 12
          `, bfMain.params)
        : Promise.resolve([]),
      hasSales
        ? safeRows(`
            SELECT si.product_name AS name, si.product_code AS code,
                   COALESCE(SUM(si.quantity), 0) AS units_sold,
                   COALESCE(SUM(si.subtotal), 0) AS revenue
            FROM aura_sale_items si
            INNER JOIN aura_sales s ON s.id = si.sale_id
            WHERE 1=1 ${bfSale.clause}
            GROUP BY si.product_id, si.product_name, si.product_code
            ORDER BY units_sold DESC
            LIMIT 6
          `, bfSale.params)
        : Promise.resolve([]),
      hasInventory
        ? safeRows(`
            SELECT id, code, name, quantity, COALESCE(alert_quantity, 5) AS alert_quantity, price
            FROM aura_products
            WHERE quantity <= COALESCE(alert_quantity, 5) ${bfMain.clause}
            ORDER BY quantity ASC
            LIMIT 10
          `, bfMain.params)
        : Promise.resolve([]),
      hasSales
        ? safeRows(`
            SELECT id, reference_no, date, customer, biller, grand_total, paid, pos, sale_status, payment_status
            FROM aura_sales
            WHERE 1=1 ${bfMain.clause}
            ORDER BY id DESC
            LIMIT 10
          `, bfMain.params)
        : Promise.resolve([]),
      hasAsset
        ? safeRows(`
            SELECT COALESCE(c.name, 'Uncategorized') AS category,
                   COUNT(a.id) AS count,
                   COALESCE(SUM(a.current_value), 0) AS current_value,
                   COALESCE(SUM(a.purchase_cost), 0) AS purchase_cost
            FROM aura_assets a
            LEFT JOIN aura_asset_categories c ON c.id = a.category_id
            GROUP BY COALESCE(c.name, 'Uncategorized')
          `)
        : Promise.resolve([]),
      hasPos
        ? safeRows(`
            SELECT COALESCE(NULLIF(LOWER(TRIM(paid_by)), ''), 'cash') AS method,
                   COUNT(*) AS tx_count,
                   COALESCE(SUM(amount), 0) AS total_amount
            FROM aura_payments
            WHERE 1=1 ${bfMain.clause}
            GROUP BY COALESCE(NULLIF(LOWER(TRIM(paid_by)), ''), 'cash')
            ORDER BY tx_count DESC
            LIMIT 6
          `, bfMain.params)
        : Promise.resolve([]),
      hasLoans
        ? safeRows(`
            SELECT id, reference_no, date, borrower, principal_amount, interest_rate, term, status
            FROM aura_loan_applications
            ORDER BY id DESC
            LIMIT 8
          `)
        : Promise.resolve([]),
      hasSettings && (req.Owner || req.Admin || String(req.user?.role).toLowerCase() === 'audit')
        ? safeRows(`
            SELECT id, user_id, name, event, table_name, ip_address, created_at
            FROM aura_user_audit_trails
            ORDER BY id DESC
            LIMIT 8
          `)
        : Promise.resolve([]),
      safeRow('SELECT status, expires_at FROM aura_license ORDER BY id DESC LIMIT 1'),
    ]);

    // Merge real monthly Sales vs Purchases strictly chronologically
    const trendMap = {};
    salesTrend.forEach((s) => {
      const sortKey = (int(s.yr) * 100) + int(s.mo);
      trendMap[s.month_label] = {
        month: s.month_label,
        sortKey,
        sales: canViewPrice ? num(s.total_sales) : 0,
        wholesaleSales: canViewPrice ? num(s.wholesale_sales) : 0,
        posSales: canViewPrice ? num(s.pos_sales) : 0,
        purchases: 0,
        ordersCount: int(s.orders_count),
      };
    });
    purchasesTrend.forEach((p) => {
      const sortKey = (int(p.yr) * 100) + int(p.mo);
      if (!trendMap[p.month_label]) {
        trendMap[p.month_label] = { month: p.month_label, sortKey, sales: 0, wholesaleSales: 0, posSales: 0, purchases: 0, ordersCount: 0 };
      }
      trendMap[p.month_label].purchases = canViewCost ? num(p.purchase_spend) : 0;
    });
    const sortedTrendSeries = Object.values(trendMap)
      .sort((a, b) => a.sortKey - b.sortKey)
      .slice(-12)
      .map(({ sortKey, ...rest }) => rest);

    const invM = moduleDetails.inventory?.metrics || {};
    const purM = moduleDetails.procurement?.metrics || {};
    const salM = moduleDetails.sales?.metrics || {};
    const pplM = moduleDetails.people?.metrics || {};
    const attM = moduleDetails.attendance?.metrics || {};
    const lonM = moduleDetails.loans?.metrics || {};
    const crmM = moduleDetails.crm?.metrics || {};

    const responsePayload = {
      range,
      generatedAt: new Date().toISOString(),
      security: {
        role: req.user?.role || 'user',
        groupName: req.user?.group_name || req.user?.role || 'user',
        isOwner: Boolean(req.Owner),
        isAdmin: Boolean(req.Admin),
        canViewAllStores: Boolean(storeScope.canViewAllStores),
        activeBillerId: storeScope.activeBillerId || null,
        activeStoreName: activeStoreRow?.name || activeStoreRow?.company || null,
        storeScopeMode: storeScope.mode || 'all',
        showCost: canViewCost,
        showPrice: canViewPrice,
        branchScope: storeScope.mode === 'all' ? 'all_branches' : 'scoped_branches',
        allowedBranchCount: Array.isArray(req.branchIds) ? req.branchIds.length : 0,
        openModulesCount,
        authorizedModulesCount: activeAuthorizedKeys.length,
        restrictedModulesCount: restrictedModuleKeys.length,
        restrictedModuleKeys,
      },
      enabledModulesMap: enabledMap,
      kpis: {
        revenue: { value: salM.totalRevenue ?? null, label: 'Total Sales Revenue' },
        wholesaleRevenue: { value: salM.wholesaleRevenue ?? null, label: 'Wholesale / B2B Sales' },
        posRevenue: { value: moduleDetails.pos?.metrics?.posRevenue ?? null, label: 'POS Register Sales' },
        purchases: { value: purM.totalSpend ?? null, label: 'Procurement Spend' },
        orders: { value: salM.totalSales ?? 0, label: 'Total Sales Orders' },
        customers: { value: pplM.customersCount ?? 0, label: 'Customers' },
        suppliers: { value: pplM.suppliersCount ?? 0, label: 'Suppliers' },
        products: { value: invM.totalProducts ?? 0, label: 'Catalog SKUs' },
        stockValuation: { value: invM.stockValuation ?? null, label: 'Inventory Valuation' },
        stockUnits: { value: invM.totalStockUnits ?? 0, label: 'Tracked Units' },
        totalUsers: { value: pplM.totalUsers ?? 0, label: 'People Directory' },
        employees: { value: moduleDetails.hr?.metrics?.employeesCount ?? pplM.staffCount ?? 0, label: 'Employees' },
        attendance: { value: attM.todayCheckins ?? 0, label: 'Today Check-ins' },
        leaves: { value: attM.pendingLeavesCount ?? 0, label: 'Pending Leaves' },
        loanPortfolio: { value: lonM.disbursedPortfolio ?? null, label: 'Loan Portfolio' },
      },
      moduleDetails,
      charts: {
        salesVsPurchases: sortedTrendSeries,
        topProducts: topProducts.map((tp) => ({
          name: tp.name,
          code: tp.code,
          unitsSold: num(tp.units_sold),
          revenue: canViewPrice ? num(tp.revenue) : null,
        })),
        assetCategories: assetCategoryRows.map((a) => ({
          category: a.category,
          count: int(a.count),
          currentValue: canViewPrice ? num(a.current_value) : null,
          purchaseCost: canViewCost ? num(a.purchase_cost) : null,
        })),
        posPaymentMix: posPaymentMix.map((p) => ({
          method: p.method,
          txCount: int(p.tx_count),
          amount: canViewPrice ? num(p.total_amount) : null,
        })),
        usersByRole: pplM.roleBreakdown || [],
      },
      alerts: {
        lowStock: lowStockAlerts.map((item) => ({
          ...item,
          price: canViewPrice ? num(item.price) : null,
        })),
        pendingOrdersCount: int(salM.pendingOrders),
        pendingLeavesCount: int(attM.pendingLeavesCount),
        unreadMessagesCount: int(crmM.unreadInquiries),
        pendingApplicationsCount: int(lonM.pendingApplications),
        overdueLoanPaymentsCount: int(lonM.overdueRepayments),
        licenseStatus: licenseRow.status || 'active',
        licenseExpiresAt: licenseRow.expires_at || null,
      },
      recentTransactions: recentTransactions.map((t) => ({
        ...t,
        grand_total: canViewPrice ? num(t.grand_total) : null,
        paid: canViewPrice ? num(t.paid) : null,
      })),
      recentLoanApplications: recentLoanApps.map((l) => ({
        ...l,
        principal_amount: canViewPrice ? num(l.principal_amount) : null,
      })),
      recentAuditTrails: recentAuditRows,
    };

    // Store in backend cache for instant subsequent requests
    DASHBOARD_TELEMETRY_CACHE.set(cacheKey, { timestamp: Date.now(), data: responsePayload });
    if (DASHBOARD_TELEMETRY_CACHE.size > 100) {
      const now = Date.now();
      for (const [k, v] of DASHBOARD_TELEMETRY_CACHE.entries()) {
        if (now - v.timestamp > 120000) DASHBOARD_TELEMETRY_CACHE.delete(k);
      }
    }

    return sendSuccess(res, responsePayload, 'Dashboard metrics loaded');
  } catch (err) {
    console.error('[AdminDashboard error]', err);
    return sendError(res, 'Failed to fetch dashboard metrics', 500, err.message);
  }
};

exports.getDashboardStats = exports.getDashboardData;
