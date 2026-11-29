import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Card,
  Table,
  Button,
  Input,
  Select,
  Space,
  Row,
  Col,
  Tag,
  Typography,
  Modal,
  Drawer,
  Form,
  InputNumber,
  Tabs,
  Badge,
  Popconfirm,
  Statistic,
  Progress,
  Switch,
  Divider,
  Descriptions,
  Checkbox,
  Alert,
  Tooltip,
  Empty,
  message,
} from 'antd';
import {
  PlusOutlined,
  SearchOutlined,
  ReloadOutlined,
  DeleteOutlined,
  EditOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  DollarOutlined,
  EyeOutlined,
  PrinterOutlined,
  CalculatorOutlined,
  UserOutlined,
  SafetyCertificateOutlined,
  WarningOutlined,
  SettingOutlined,
  ThunderboltOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  SyncOutlined,
  FileTextOutlined,
  TeamOutlined,
  BankOutlined,
  PercentageOutlined,
  CheckSquareOutlined,
} from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import BpasUnifiedModuleWorkspace from './BpasUnifiedModuleWorkspace';
import TableActionDropdown from '../../components/common/TableActionDropdown';
import { useAdminTheme } from '../../hooks/useAdminTheme';
import { useTranslation } from '../../contexts/LanguageContext';
import { useAdminModules } from '../../contexts/AdminModulesContext';
import useTableBulkSelection from '../../hooks/useTableBulkSelection';
import ListBulkActionsBar from '../../components/common/ListBulkActionsBar';

const { Text, Title } = Typography;
const { Option } = Select;

const LOAN_MENU_KEYS = [
  'loan-applications',
  'loans-list',
  'missed-repayments',
  'loan-borrowers',
  'loan-products',
  'loan-admin-fees',
  'loan-charges',
  'loan-calculator',
  'loan-settings',
];

const METHOD_LABELS = {
  1: 'Amortize (Annuity)',
  2: 'Effective (Declining)',
  3: 'Flat Rate',
  4: 'Interest Only',
  5: 'Negotiate',
};

const PENALTY_CALC_LABELS = {
  0: 'Fixed Amount',
  1: '% of Principal',
  2: '% of Total Payment',
  3: '% of Unpaid Amount',
};

const STATUS_COLORS = {
  active: 'green',
  approved: 'cyan',
  applied: 'blue',
  pending: 'gold',
  partial: 'orange',
  paid: 'success',
  completed: 'emerald',
  declined: 'red',
  suspended: 'purple',
  payoff: 'geekblue',
  overdue: 'volcano',
};

const todayYMD = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const toYMD = (val) => {
  if (!val) return '-';
  return String(val).slice(0, 10);
};

const fmtMoney = (val, currency = 'USD') => {
  const num = Number(val || 0);
  if (currency === 'KHR') {
    return `${Math.round(num).toLocaleString('en-US')} ៛`;
  }
  const sym = currency === 'THB' || currency === 'BAHT' ? '฿' : currency === 'EUR' ? '€' : '$';
  return `${sym}${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const roundDec = (v, dec = 2) => {
  const n = Number(v) || 0;
  const f = Math.pow(10, dec);
  return Math.round((n + Number.EPSILON) * f) / f;
};

// Khmer number-to-words ported from amy_moto/application_agreement.php
function numberToWordsKhmer(num) {
  const digits = ['', 'មួយ', 'ពីរ', 'បី', 'បួន', 'ប្រាំ', 'ប្រាំមួយ', 'ប្រាំពីរ', 'ប្រាំបី', 'ប្រាំបួន'];
  const tens = ['', 'ដប់', 'ម្ភៃ', 'សាមសិប', 'សែសិប', 'ហាសិប', 'ហុកសិប', 'ចិតសិប', 'ប៉ែតសិប', 'កៅសិប'];
  const units = [
    [1000000, 'លាន'],
    [100000, 'សែន'],
    [10000, 'ម៉ឺន'],
    [1000, 'ពាន់'],
    [100, 'រយ'],
  ];

  const convertInt = (n) => {
    if (n === 0) return 'សូន្យ';
    const out = [];
    let rem = Math.floor(n);
    for (const [val, label] of units) {
      if (rem >= val) {
        const cnt = Math.floor(rem / val);
        rem %= val;
        out.push(`${convertInt(cnt)} ${label}`);
      }
    }
    if (rem > 0 && rem < 100) {
      if (rem < 10) out.push(digits[rem]);
      else if (rem < 20) out.push(rem === 10 ? tens[1] : tens[1] + digits[rem % 10]);
      else out.push(tens[Math.floor(rem / 10)] + digits[rem % 10]);
    }
    return out.join(' ');
  };

  const whole = Math.floor(Number(num || 0));
  const dec = Math.round((Number(num || 0) - whole) * 100);
  const res = convertInt(whole);
  return dec > 0 ? `${res} ក្បៀស ${convertInt(dec)}` : res;
}

function renderStatusTag(status) {
  const s = String(status || 'pending').toLowerCase();
  return (
    <Tag color={STATUS_COLORS[s] || 'default'} style={{ borderRadius: 6, fontWeight: 600, margin: 0 }}>
      {s.toUpperCase()}
    </Tag>
  );
}

/**
 * Interactive local schedule computation matching backend computeLoanSchedule & calculator.php
 */
function computeLocalSchedule(cfg, periodDaysMap = { 1: 30, 2: 7, 3: 360, 4: 1, 5: 15, 6: 14, 7: 360 }) {
  const principalAmount = Number(cfg.principal_amount || 0);
  const interestRate = Number(cfg.interest_rate || 0);
  const insuranceRate = Number(cfg.insurance_rate || 0);
  const term = Math.max(1, parseInt(cfg.term || 12, 10));
  const frequency = Math.max(1, parseInt(cfg.frequency || 30, 10));
  const method = parseInt(cfg.interest_method || 1, 10);
  const periodId = parseInt(cfg.interest_period || 1, 10);
  const grace = Math.max(0, parseInt(cfg.grace_interest_charge || 0, 10));
  const decimals = cfg.currency === 'KHR' && principalAmount >= 1000 ? 0 : 2;
  const openSat = cfg.open_saturday !== false;
  const openSun = Boolean(cfg.open_sunday);
  const skipWeekends = cfg.skip_weekends !== false;

  const baseStr = cfg.first_payment_date || todayYMD();
  const [y0, m0, d0] = baseStr.split('-').map(Number);
  const startDt = y0 && m0 && d0 ? new Date(y0, m0 - 1, d0, 12, 0, 0) : new Date();
  const anchorDay = startDt.getDate();

  const periodDays = Number(periodDaysMap[periodId] || 30);
  const ratio = frequency / (periodDays || 30);
  const stepRate = (interestRate / 100) * ratio;
  const insRatio = interestRate > 0 && insuranceRate > 0 ? Math.min(1, insuranceRate / interestRate) : 0;

  let fixedAnnuity = 0;
  if (method === 1) {
    if (stepRate <= 0) fixedAnnuity = principalAmount / term;
    else {
      const f = Math.pow(1 + stepRate, term);
      fixedAnnuity = (principalAmount * stepRate * f) / (f - 1);
    }
  }

  let balance = principalAmount;
  let offset = 0;
  let prevDeadline = null;
  const rows = [];

  for (let i = 1; i <= term; i++) {
    let dt;
    if (i === 1) {
      dt = new Date(startDt.getTime());
    } else if (frequency === 30) {
      const tm = startDt.getMonth() + offset;
      const ty = startDt.getFullYear() + Math.floor(tm / 12);
      const nm = ((tm % 12) + 12) % 12;
      const maxD = new Date(ty, nm + 1, 0).getDate();
      dt = new Date(ty, nm, Math.min(anchorDay, maxD), 12, 0, 0);
    } else {
      dt = new Date(startDt.getTime());
      dt.setDate(dt.getDate() + offset);
    }

    if (skipWeekends) {
      const nudge = (d) => {
        if (d.getDay() === 6 && !openSat) d.setDate(d.getDate() + (openSun ? 1 : 2));
        else if (d.getDay() === 0 && !openSun) d.setDate(d.getDate() + 1);
      };
      nudge(dt);
      if (prevDeadline) {
        let g = 0;
        while (dt <= prevDeadline && g < 14) {
          dt.setDate(dt.getDate() + 1);
          nudge(dt);
          g += 1;
        }
      }
    }
    prevDeadline = new Date(dt.getTime());

    let intr = 0;
    let prin = 0;
    let pay = 0;

    if (method === 1) {
      intr = grace >= i ? 0 : balance * stepRate;
      pay = grace >= i ? Math.max(0, fixedAnnuity - balance * stepRate) : fixedAnnuity;
      prin = Math.max(0, pay - intr);
      if (i === term || balance - prin <= 0.01) {
        prin = balance;
        pay = prin + intr;
        balance = 0;
      } else balance -= prin;
    } else if (method === 2) {
      intr = grace >= i ? 0 : balance * stepRate;
      prin = i === term ? balance : principalAmount / term;
      pay = prin + intr;
      balance = Math.max(0, balance - prin);
    } else if (method === 4) {
      intr = grace >= i ? 0 : balance * stepRate;
      prin = i === term ? balance : 0;
      pay = prin + intr;
      if (i === term) balance = 0;
    } else {
      intr = grace >= i ? 0 : principalAmount * stepRate;
      prin = i === term ? balance : principalAmount / term;
      pay = prin + intr;
      balance = Math.max(0, balance - prin);
    }

    const rIntr = roundDec(intr, decimals);
    const rPrin = roundDec(prin, decimals);
    rows.push({
      period: i,
      deadline: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`,
      principal: rPrin,
      interest: rIntr,
      insurance: insRatio > 0 ? roundDec(rIntr * insRatio, decimals) : 0,
      payment: roundDec(rPrin + rIntr, decimals),
      balance: i === term ? 0 : roundDec(Math.max(0, balance), decimals),
    });
    offset += frequency === 30 ? 1 : frequency;
  }

  return rows;
}

// ---------------------------------------------------------------------------
// Clean Bilingual Print Window Helper (Schedule / Official Receipt / Contract)
// ---------------------------------------------------------------------------
function openPrintDocument(title, bodyHtml) {
  const win = window.open('', '_blank', 'width=940,height=780');
  if (!win) {
    message.warning('Please allow pop-ups in your browser to print.');
    return;
  }
  win.document.write(`
    <!doctype html>
    <html>
    <head>
      <meta charset="utf-8" />
      <title>${title}</title>
      <link href="https://fonts.googleapis.com/css2?family=Battambang:wght@400;700&family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
      <style>
        body { font-family: 'Battambang', 'Inter', Arial, sans-serif; color: #111827; margin: 24px; font-size: 13px; line-height: 1.5; }
        h1, h2, h3 { margin: 4px 0; }
        .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111827; padding-bottom: 12px; margin-bottom: 16px; }
        .title-center { text-align: center; font-size: 17px; font-weight: 700; margin: 10px 0 14px; text-transform: uppercase; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        th, td { border: 1px solid #d1d5db; padding: 6px 8px; }
        th { background: #f3f4f6; text-align: center; font-weight: 700; }
        .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 24px; background: #f9fafb; border: 1px solid #e5e7eb; padding: 12px; border-radius: 6px; margin-bottom: 14px; }
        .info-row { display: flex; justify-content: space-between; font-size: 12px; padding: 2px 0; border-bottom: 1px dashed #e5e7eb; }
        .right { text-align: right; }
        .center { text-align: center; }
        .signatures { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 24px; margin-top: 44px; text-align: center; }
        .sig-line { margin-top: 56px; border-top: 1px solid #374151; padding-top: 4px; font-weight: 600; }
        @media print { .no-print { display: none; } body { margin: 10mm; } }
      </style>
    </head>
    <body>
      <div class="no-print" style="text-align:right;margin-bottom:12px;">
        <button onclick="window.print()" style="padding:8px 16px;background:#059669;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:600;">Print Document</button>
      </div>
      ${bodyHtml}
    </body>
    </html>
  `);
  win.document.close();
}

// ---------------------------------------------------------------------------
// Main Loan Management System Workspace
// ---------------------------------------------------------------------------
const LOAN_TAB_SUBMODULE_MAP = {
  'loan-applications': 'loan-applications-toggle',
  'loan-admin-fees': 'loan-adminfee-toggle',
  'loan-charges': 'loan-charges-toggle',
};

function LoanManagementWorkspace() {
  const adminTheme = useAdminTheme();
  const { t } = useTranslation();
  const { isSubmoduleOpen } = useAdminModules() || {};
  const location = useLocation();
  const navigate = useNavigate();

  const isLoanTabAllowed = (tabKey) => {
    const subKey = LOAN_TAB_SUBMODULE_MAP[tabKey];
    if (!subKey) return true;
    return isSubmoduleOpen ? isSubmoduleOpen(subKey) : true;
  };

  const searchParams = new URLSearchParams(location.search);
  const urlMenu = searchParams.get('menu');
  const activeTab = LOAN_MENU_KEYS.includes(urlMenu) && isLoanTabAllowed(urlMenu) ? urlMenu : 'loans-list';

  const setActiveMenu = (menuKey) => {
    navigate(`/admins?module=loans&menu=${menuKey}`);
  };

  // Master Lookups & Settings
  const [meta, setMeta] = useState({
    frequencies: [],
    interest_methods: [],
    interest_periods: [],
    currencies: [],
    loan_products: [],
    borrower_types: [],
    working_statuses: [],
    unique_types: [],
    charges: [],
    billers: [],
    officers: [],
    budgets: [],
    borrowers: [],
    settings: {},
  });

  // Data Collections
  const [loans, setLoans] = useState([]);
  const [metrics, setMetrics] = useState({});
  const [applications, setApplications] = useState([]);
  const [missedList, setMissedList] = useState([]);
  const [borrowers, setBorrowers] = useState([]);
  const [adminFees, setAdminFees] = useState([]);
  const [loading, setLoading] = useState(false);

  const loansSelection = useTableBulkSelection({ dataSource: loans, rowKey: 'id' });
  const appsSelection = useTableBulkSelection({ dataSource: applications, rowKey: 'id' });
  const missedSelection = useTableBulkSelection({ dataSource: missedList, rowKey: 'id' });
  const borrowersSelection = useTableBulkSelection({ dataSource: borrowers, rowKey: 'id' });
  const loanProductsSelection = useTableBulkSelection({ dataSource: meta.loan_products || [], rowKey: 'id' });
  const adminFeesSelection = useTableBulkSelection({ dataSource: adminFees, rowKey: 'id' });
  const chargesSelection = useTableBulkSelection({ dataSource: meta.charges || [], rowKey: 'id' });

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [billerFilter, setBillerFilter] = useState('all');
  const [missedScope, setMissedScope] = useState('all');

  // Detail Inspection Drawer
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [selectedScheduleIds, setSelectedScheduleIds] = useState([]);

  // Application / Quick Loan Modal
  const [appModalOpen, setAppModalOpen] = useState(false);
  const [appMode, setAppMode] = useState('application'); // 'application' | 'quick' | 'edit'
  const [editingAppId, setEditingAppId] = useState(null);
  const [appForm] = Form.useForm();
  const [appPreviewRows, setAppPreviewRows] = useState([]);
  const [appCalcMeta, setAppCalcMeta] = useState({ admin_fee_amount: 0, charges_fee_amount: 0, net_disbursement: 0 });

  // Disburse Modal
  const [disburseModalOpen, setDisburseModalOpen] = useState(false);
  const [disburseTarget, setDisburseTarget] = useState(null);
  const [disburseForm] = Form.useForm();

  // Single Payment & Multi-Pay & Payoff Modals
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payTargetItem, setPayTargetItem] = useState(null);
  const [payForm] = Form.useForm();

  const [multiPayOpen, setMultiPayOpen] = useState(false);
  const [multiPayForm] = Form.useForm();

  const [payoffOpen, setPayoffOpen] = useState(false);
  const [payoffForm] = Form.useForm();

  // Edit Schedule Modal
  const [editSchedOpen, setEditSchedOpen] = useState(false);
  const [editSchedRows, setEditSchedRows] = useState([]);
  const [editSchedForm] = Form.useForm();

  // Collateral & Guarantor & Admin Fee Pay Modals
  const [collModalOpen, setCollModalOpen] = useState(false);
  const [editingColl, setEditingColl] = useState(null);
  const [collForm] = Form.useForm();

  const [guarModalOpen, setGuarModalOpen] = useState(false);
  const [editingGuar, setEditingGuar] = useState(null);
  const [guarForm] = Form.useForm();

  const [adminFeePayOpen, setAdminFeePayOpen] = useState(false);
  const [adminFeeTarget, setAdminFeeTarget] = useState(null);
  const [adminFeePayForm] = Form.useForm();

  // Borrower KYC Modal
  const [borrowerModalOpen, setBorrowerModalOpen] = useState(false);
  const [editingBorrower, setEditingBorrower] = useState(null);
  const [borrowerForm] = Form.useForm();

  // Product / Charge / Lookup Modals
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [editingProd, setEditingProd] = useState(null);
  const [prodForm] = Form.useForm();

  const [chargeModalOpen, setChargeModalOpen] = useState(false);
  const [editingCharge, setEditingCharge] = useState(null);
  const [chargeForm] = Form.useForm();

  const [lookupModal, setLookupModal] = useState({ open: false, kind: 'borrower_types', item: null });
  const [lookupForm] = Form.useForm();
  const [settingsForm] = Form.useForm();

  // Standalone Loan Calculator State
  const [calcCfg, setCalcCfg] = useState({
    principal_amount: 10000,
    interest_rate: 1.5,
    insurance_rate: 0,
    term: 12,
    frequency: 30,
    interest_method: 1,
    interest_period: 1,
    grace_interest_charge: 0,
    currency: 'USD',
    first_payment_date: todayYMD(),
    skip_weekends: true,
    open_saturday: true,
    open_sunday: false,
  });
  const [calcRows, setCalcRows] = useState(() => computeLocalSchedule({
    principal_amount: 10000,
    interest_rate: 1.5,
    term: 12,
    frequency: 30,
    interest_method: 1,
    interest_period: 1,
    first_payment_date: todayYMD(),
  }));
  const [customFlatPayment, setCustomFlatPayment] = useState('');

  const periodDaysMap = useMemo(() => {
    const map = { 1: 30, 2: 7, 3: 360, 4: 1, 5: 15, 6: 14, 7: 360 };
    (meta.interest_periods || []).forEach((p) => {
      map[Number(p.id)] = Number(p.day) || 30;
    });
    return map;
  }, [meta.interest_periods]);

  const fetchMeta = useCallback(async () => {
    try {
      const res = await axios.get('/api/admin/loans/meta');
      if (res.data?.status) {
        setMeta(res.data.data);
        if (res.data.data?.settings) {
          settingsForm.setFieldsValue(res.data.data.settings);
        }
      }
    } catch (err) {
      console.warn('[Loans] Meta load failed:', err.message);
    }
  }, [settingsForm]);

  const fetchActiveViewData = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        search: search || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        biller_id: billerFilter !== 'all' ? billerFilter : undefined,
      };
      // Always refresh portfolio summary KPIs
      const loansReq = axios.get('/api/admin/loans', { params });
      if (activeTab === 'loan-applications') {
        const [lr, ar] = await Promise.all([loansReq, axios.get('/api/admin/loans/applications', { params })]);
        setLoans(lr.data?.data || []);
        setMetrics(lr.data?.metrics || {});
        setApplications(ar.data?.data || []);
      } else if (activeTab === 'missed-repayments') {
        const [lr, mr] = await Promise.all([
          loansReq,
          axios.get('/api/admin/loans/missed-repayments', { params: { ...params, scope: missedScope } }),
        ]);
        setLoans(lr.data?.data || []);
        setMetrics(lr.data?.metrics || {});
        setMissedList(mr.data?.data || []);
      } else if (activeTab === 'loan-borrowers') {
        const [lr, br] = await Promise.all([loansReq, axios.get('/api/admin/loans/borrowers', { params })]);
        setLoans(lr.data?.data || []);
        setMetrics(lr.data?.metrics || {});
        setBorrowers(br.data?.data || []);
      } else if (activeTab === 'loan-admin-fees') {
        const [lr, afr] = await Promise.all([loansReq, axios.get('/api/admin/loans/admin-fees')]);
        setLoans(lr.data?.data || []);
        setMetrics(lr.data?.metrics || {});
        setAdminFees(afr.data?.data || []);
      } else {
        const lr = await loansReq;
        setLoans(lr.data?.data || []);
        setMetrics(lr.data?.metrics || {});
      }
    } catch (err) {
      message.error(err.response?.data?.message || err.message || 'Failed to load loan data');
    } finally {
      setLoading(false);
    }
  }, [activeTab, search, statusFilter, billerFilter, missedScope]);

  useEffect(() => {
    fetchMeta();
  }, [fetchMeta]);

  useEffect(() => {
    const tmr = setTimeout(() => {
      fetchActiveViewData();
    }, 200);
    return () => clearTimeout(tmr);
  }, [fetchActiveViewData]);

  // Open Loan Detail Drawer
  const openLoanDetail = async (loanId) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setSelectedScheduleIds([]);
    try {
      const res = await axios.get(`/api/admin/loans/${loanId}`);
      if (res.data?.status) {
        setDetailData(res.data.data);
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to load loan details');
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  // Recalculate Application modal live preview
  const refreshAppPreview = async (overrideVals = null) => {
    const vals = overrideVals || appForm.getFieldsValue(true);
    if (!vals.principal_amount) return;
    const rows = computeLocalSchedule(
      {
        ...vals,
        open_saturday: meta.settings?.loan_saturday_working ?? true,
        open_sunday: meta.settings?.loan_sunday_working ?? false,
      },
      periodDaysMap
    );
    setAppPreviewRows(rows);
    try {
      const res = await axios.post('/api/admin/loans/calculate', vals);
      if (res.data?.status && res.data.data) {
        setAppCalcMeta({
          admin_fee_amount: res.data.data.admin_fee_amount || 0,
          charges_fee_amount: res.data.data.charges_fee_amount || 0,
          net_disbursement: res.data.data.net_disbursement ?? vals.principal_amount,
        });
      }
    } catch {}
  };

  const handleSelectProductInApp = (productId) => {
    const prod = (meta.loan_products || []).find((p) => Number(p.id) === Number(productId));
    if (!prod) return;
    let parsedCharges = [];
    try {
      parsedCharges = (JSON.parse(prod.charge_ids || '[]') || []).map(Number).filter((x) => x > 0);
    } catch {}
    const nextVals = {
      principal_amount: Number(prod.principal_amount_default || 5000),
      interest_rate: Number(prod.interest_rate_default || 1),
      term: Number(prod.term_default || 12),
      frequency: Number(prod.frequency || 30),
      currency: prod.currency || 'USD',
      interest_method: Number(prod.interest_method || 1),
      interest_period: Number(prod.interest_period || 1),
      grace_interest_charge: Number(prod.grace_interest_charge || 0),
      late_repayment_penalty_period: Number(prod.late_repayment_penalty_period || 0),
      late_repayment_penalty_recurring: Number(prod.late_repayment_penalty_recurring || 0),
      late_repayment_penalty_calculate: Number(prod.late_repayment_penalty_calculate || 0),
      late_repayment_penalty_amount: Number(prod.late_repayment_penalty_amount || 0),
      charge_ids: parsedCharges,
    };
    appForm.setFieldsValue(nextVals);
    refreshAppPreview({ ...appForm.getFieldsValue(true), ...nextVals });
  };

  const openNewLoanModal = (mode = 'application', prefill = null, editApp = null) => {
    setAppMode(mode);
    setEditingAppId(editApp?.id || null);
    const defProd = meta.loan_products?.[0];
    const defaults = editApp
      ? {
          ...editApp,
          interest_rate: Number(editApp.interest_rate || 0),
          first_payment_date: toYMD(editApp.first_payment_date || todayYMD()),
          charge_ids: (() => {
            try {
              return (JSON.parse(editApp.charge_ids || '[]') || []).map(Number).filter((x) => x > 0);
            } catch {
              return [];
            }
          })(),
        }
      : {
          biller_id: meta.settings?.default_biller || meta.billers?.[0]?.id || 3,
          borrower_id: meta.borrowers?.[0]?.id,
          loan_product_id: prefill ? undefined : defProd?.id,
          borrower_type_id: meta.borrower_types?.[0]?.id,
          loan_officer_id: meta.officers?.[0]?.id || 1,
          teller_id: meta.officers?.[0]?.id || 1,
          principal_amount: prefill?.principal_amount ?? defProd?.principal_amount_default ?? 5000,
          interest_rate: prefill?.interest_rate ?? defProd?.interest_rate_default ?? 1.5,
          insurance_rate: prefill?.insurance_rate ?? 0,
          term: prefill?.term ?? defProd?.term_default ?? 12,
          frequency: prefill?.frequency ?? defProd?.frequency ?? 30,
          interest_method: prefill?.interest_method ?? defProd?.interest_method ?? 1,
          interest_period: prefill?.interest_period ?? defProd?.interest_period ?? 1,
          grace_interest_charge: prefill?.grace_interest_charge ?? defProd?.grace_interest_charge ?? 0,
          currency: prefill?.currency ?? defProd?.currency ?? 'USD',
          admin_fee: '0',
          first_payment_date: prefill?.first_payment_date ?? todayYMD(),
          disbursement_date: todayYMD(),
          paid_by: 'cash',
          late_repayment_penalty_period: defProd?.late_repayment_penalty_period ?? 0,
          late_repayment_penalty_recurring: defProd?.late_repayment_penalty_recurring ?? 1,
          late_repayment_penalty_calculate: defProd?.late_repayment_penalty_calculate ?? 0,
          late_repayment_penalty_amount: defProd?.late_repayment_penalty_amount ?? 0,
          charge_ids: [],
        };
    appForm.setFieldsValue(defaults);
    setAppModalOpen(true);
    setTimeout(() => refreshAppPreview(defaults), 30);
  };

  const handleSaveApplicationOrQuick = async (values) => {
    try {
      if (appMode === 'quick') {
        const res = await axios.post('/api/admin/loans/quick-create', values);
        message.success(res.data?.message || 'Loan created & disbursed!');
        setAppModalOpen(false);
        await Promise.all([fetchActiveViewData(), fetchMeta()]);
        if (res.data?.data?.loan_id) {
          openLoanDetail(res.data.data.loan_id);
        }
      } else if (appMode === 'pending_loan') {
        const res = await axios.post('/api/admin/loans', { ...values, initial_status: 'pending' });
        message.success(res.data?.message || 'Loan created as Pending Approval!');
        setAppModalOpen(false);
        await Promise.all([fetchActiveViewData(), fetchMeta()]);
        if (res.data?.data?.loan_id) {
          openLoanDetail(res.data.data.loan_id);
        }
      } else if (editingAppId) {
        await axios.put(`/api/admin/loans/applications/${editingAppId}`, values);
        if (values.status === 'approved') {
          await axios.post(`/api/admin/loans/applications/${editingAppId}/approve`);
        } else if (values.status === 'applied') {
          await axios.post(`/api/admin/loans/applications/${editingAppId}/approve`, { unapprove: true }).catch(() => {});
        }
        message.success('Application updated successfully');
        setAppModalOpen(false);
        fetchActiveViewData();
      } else {
        const res = await axios.post('/api/admin/loans/applications', values);
        const createdAppId = res.data?.data?.id || res.data?.id;
        if (values.status === 'approved' && createdAppId) {
          await axios.post(`/api/admin/loans/applications/${createdAppId}/approve`);
          message.success('Loan application submitted & approved');
        } else {
          message.success('Loan application submitted successfully');
        }
        setAppModalOpen(false);
        fetchActiveViewData();
      }
    } catch (err) {
      message.error(err.response?.data?.message || err.message || 'Operation failed');
    }
  };

  const handleApproveApplication = async (appRecord, { unapprove = false } = {}) => {
    try {
      const res = await axios.post(`/api/admin/loans/applications/${appRecord.id}/approve`, { unapprove });
      message.success(res.data?.message || (unapprove ? 'Application moved back to Applied' : 'Application approved — ready to Create Loan'));
      fetchActiveViewData();
    } catch (err) {
      message.error(err.response?.data?.message || err.message || 'Action failed');
    }
  };

  const handleDeclineApplication = async (appRecord, undecline = false) => {
    try {
      const res = await axios.post(`/api/admin/loans/applications/${appRecord.id}/decline`, { undecline });
      if (undecline) message.success(res.data?.message || 'Application re-opened to Applied');
      else message.warning(res.data?.message || 'Application declined');
      fetchActiveViewData();
    } catch (err) {
      message.error(err.response?.data?.message || err.message || 'Action failed');
    }
  };

  const handleApproveLoan = async (loanRecord, payload = {}) => {
    try {
      const res = await axios.post(`/api/admin/loans/${loanRecord.id}/approve`, payload);
      message.success(res.data?.message || 'Loan status updated');
      await fetchActiveViewData();
      if (detailOpen && detailData?.loan?.id === loanRecord.id) {
        openLoanDetail(loanRecord.id);
      }
    } catch (err) {
      message.error(err.response?.data?.message || err.message || 'Failed to update loan');
    }
  };

  const handleDeclineLoan = async (loanRecord, undecline = false) => {
    try {
      const res = await axios.post(`/api/admin/loans/${loanRecord.id}/decline`, { undecline });
      if (undecline) message.success(res.data?.message || 'Loan restored to Pending');
      else message.warning(res.data?.message || 'Loan declined');
      await fetchActiveViewData();
      if (detailOpen && detailData?.loan?.id === loanRecord.id) {
        openLoanDetail(loanRecord.id);
      }
    } catch (err) {
      message.error(err.response?.data?.message || err.message || 'Failed to decline loan');
    }
  };

  // Disburse modal from an approved application
  const openDisburseModal = (appRecord, options = {}) => {
    setDisburseTarget({ ...appRecord, _initialPending: Boolean(options.pendingOnly), _autoApprove: Boolean(options.autoApprove) });
    disburseForm.setFieldsValue({
      disbursement_date: todayYMD(),
      first_payment_date: appRecord.first_payment_date ? toYMD(appRecord.first_payment_date) : todayYMD(),
      paid_by: 'cash',
      budget_id: meta.budgets?.[0]?.id,
      note: '',
    });
    setDisburseModalOpen(true);
  };

  const handleConfirmDisburse = async (vals) => {
    if (!disburseTarget) return;
    try {
      if (disburseTarget._initialPending) {
        if (disburseTarget.status !== 'approved' && disburseTarget.status !== 'completed') {
          await axios.post(`/api/admin/loans/applications/${disburseTarget.id}/approve`);
        }
        const res = await axios.post('/api/admin/loans', {
          ...vals,
          application_id: disburseTarget.id,
          initial_status: 'pending',
        });
        message.success(res.data?.message || 'Loan created as Pending Approval');
        setDisburseModalOpen(false);
        await fetchActiveViewData();
        if (res.data?.data?.loan_id) openLoanDetail(res.data.data.loan_id);
        return;
      }

      const res = await axios.post(`/api/admin/loans/applications/${disburseTarget.id}/disburse`, {
        ...vals,
        auto_approve: Boolean(disburseTarget._autoApprove || disburseTarget.status === 'approved'),
      });
      message.success(res.data?.message || 'Loan created & disbursed successfully');
      setDisburseModalOpen(false);
      await fetchActiveViewData();
      if (res.data?.data?.loan_id) openLoanDetail(res.data.data.loan_id);
    } catch (err) {
      message.error(err.response?.data?.message || err.message);
    }
  };

  // Pay single installment
  const openPayModal = (item, currency = 'USD') => {
    setPayTargetItem({ ...item, currency });
    const alreadyPaid = Number(item.paid || 0);
    const remInterest = Math.max(0, roundDec(Number(item.interest || 0) - Number(item.insurance || 0)));
    const remInsurance = Number(item.insurance || 0);
    const dueTotal = Math.max(0, roundDec(Number(item.payment || 0) + Number(item.penalty || 0) - alreadyPaid));
    const prinDefault = alreadyPaid === 0 ? Number(item.principal || 0) : Math.max(0, roundDec(dueTotal - remInterest - Number(item.penalty || 0)));

    payForm.setFieldsValue({
      date: todayYMD(),
      paid_by: 'cash',
      principal_paid: prinDefault,
      interest_paid: alreadyPaid === 0 ? remInterest : 0,
      insurance_paid: alreadyPaid === 0 ? remInsurance : 0,
      penalty_paid: Number(item.penalty || 0),
      fee_charge: Number(item.fee_charge || 0),
      discount: 0,
      payoff: false,
      note: '',
    });
    setPayModalOpen(true);
  };

  const handleSubmitPayment = async (vals) => {
    try {
      const res = await axios.post(`/api/admin/loans/items/${payTargetItem.id}/pay`, vals);
      message.success(res.data?.message || 'Repayment recorded');
      setPayModalOpen(false);
      if (detailData?.loan?.id) openLoanDetail(detailData.loan.id);
      fetchActiveViewData();
    } catch (err) {
      message.error(err.response?.data?.message || err.message);
    }
  };

  const handleMultiPaySubmit = async (vals) => {
    if (!detailData?.loan?.id) return;
    try {
      const res = await axios.post(`/api/admin/loans/${detailData.loan.id}/multi-pay`, {
        ...vals,
        loan_item_ids: selectedScheduleIds,
      });
      message.success(res.data?.message || 'Multi-period payment posted');
      setMultiPayOpen(false);
      openLoanDetail(detailData.loan.id);
      fetchActiveViewData();
    } catch (err) {
      message.error(err.response?.data?.message || err.message);
    }
  };

  const handlePayoffSubmit = async (vals) => {
    if (!detailData?.loan?.id) return;
    try {
      const res = await axios.post(`/api/admin/loans/${detailData.loan.id}/payoff`, vals);
      message.success(res.data?.message || 'Loan settled and paid off');
      setPayoffOpen(false);
      openLoanDetail(detailData.loan.id);
      fetchActiveViewData();
    } catch (err) {
      message.error(err.response?.data?.message || err.message);
    }
  };

  const openEditScheduleModal = () => {
    if (!detailData?.loan) return;
    const l = detailData.loan;
    editSchedForm.setFieldsValue({
      term: Number(l.term),
      frequency: Number(l.frequency),
      interest_rate: Number(l.interest_rate),
      insurance_rate: Number(l.insurance_rate || 0),
      interest_method: Number(l.interest_method),
      interest_period: Number(l.interest_period),
      grace_interest_charge: Number(l.grace_interest_charge || 0),
      payment_date: toYMD(l.payment_date || todayYMD()),
    });
    setEditSchedRows(
      (detailData.items || []).map((r) => ({
        ...r,
        deadline: toYMD(r.deadline),
      }))
    );
    setEditSchedOpen(true);
  };

  const handleRecalcEditSchedule = () => {
    const v = editSchedForm.getFieldsValue(true);
    const next = computeLocalSchedule(
      {
        principal_amount: detailData?.loan?.principal_amount || 0,
        ...v,
        first_payment_date: v.payment_date,
        currency: detailData?.loan?.currency || 'USD',
        open_saturday: meta.settings?.loan_saturday_working ?? true,
        open_sunday: meta.settings?.loan_sunday_working ?? false,
      },
      periodDaysMap
    );
    setEditSchedRows(next);
  };

  const handleSaveEditedSchedule = async (vals) => {
    try {
      await axios.put(`/api/admin/loans/${detailData.loan.id}/schedule`, {
        ...vals,
        items: editSchedRows.filter((r) => r.status !== 'paid'),
      });
      message.success('Schedule updated successfully');
      setEditSchedOpen(false);
      openLoanDetail(detailData.loan.id);
      fetchActiveViewData();
    } catch (err) {
      message.error(err.response?.data?.message || err.message);
    }
  };

  // Printable Bilingual Views (amy_moto payment_schedule.php / payment_note.php / application_agreement.php)
  const printPaymentSchedule = (loan, borrower, items = []) => {
    const cur = loan?.currency || 'USD';
    const totPrin = items.reduce((s, r) => s + Number(r.principal || 0), 0);
    const totInt = items.reduce((s, r) => s + Number(r.interest || 0), 0);
    const totPay = items.reduce((s, r) => s + Number(r.payment || 0), 0);
    openPrintDocument(
      `Payment Schedule - ${loan?.reference_no}`,
      `
      <div class="header">
        <div>
          <h2>${loan?.biller_name || loan?.biller || 'Aura Financing Co., Ltd'}</h2>
          <div>Tel: ${loan?.biller_phone || '-'} | ${loan?.biller_address || ''}</div>
        </div>
        <div class="right">
          <div><b>Ref No:</b> ${loan?.reference_no}</div>
          <div><b>Date:</b> ${toYMD(loan?.disbursed_at || todayYMD())}</div>
        </div>
      </div>
      <div class="title-center">តារាងកាលវិភាគសងប្រាក់ / REPAYMENT SCHEDULE</div>
      <div class="info-grid">
        <div>
          <div class="info-row"><span>អតិថិជន / Borrower:</span><b>${borrower ? `${borrower.first_name} ${borrower.last_name}` : loan?.borrower}</b></div>
          <div class="info-row"><span>លេខកូដ / Code:</span><b>${borrower?.code || '-'}</b></div>
          <div class="info-row"><span>ទូរស័ព្ទ / Phone:</span><b>${borrower?.phone || '-'}</b></div>
          <div class="info-row"><span>អាសយដ្ឋាន / Address:</span><b>${borrower?.address || borrower?.province_name || '-'}</b></div>
        </div>
        <div>
          <div class="info-row"><span>ប្រាក់ដើម / Principal:</span><b>${fmtMoney(loan?.principal_amount, cur)}</b></div>
          <div class="info-row"><span>អត្រាការប្រាក់ / Rate:</span><b>${loan?.interest_rate}% (${METHOD_LABELS[loan?.interest_method] || ''})</b></div>
          <div class="info-row"><span>រយៈពេល / Term:</span><b>${loan?.term} periods / ${loan?.frequency}d</b></div>
          <div class="info-row"><span>ថ្ងៃបង់ដំបូង / 1st Pay:</span><b>${toYMD(loan?.payment_date || items[0]?.deadline)}</b></div>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th>ល.រ<br/>#</th>
            <th>ថ្ងៃត្រូវសង<br/>Deadline</th>
            <th>ប្រាក់ត្រូវបង់<br/>Payment</th>
            <th>ការប្រាក់<br/>Interest</th>
            <th>ប្រាក់ដើម<br/>Principal</th>
            <th>សមតុល្យ<br/>Balance</th>
            <th>ស្ថានភាព<br/>Status</th>
          </tr>
        </thead>
        <tbody>
          ${items
            .map(
              (r) => `
            <tr>
              <td class="center">${r.period}</td>
              <td class="center">${toYMD(r.deadline)}</td>
              <td class="right"><b>${fmtMoney(r.payment, cur)}</b></td>
              <td class="right">${fmtMoney(r.interest, cur)}</td>
              <td class="right">${fmtMoney(r.principal, cur)}</td>
              <td class="right">${fmtMoney(r.balance, cur)}</td>
              <td class="center">${String(r.status || 'pending').toUpperCase()}</td>
            </tr>`
            )
            .join('')}
        </tbody>
        <tfoot>
          <tr>
            <th colspan="2">សរុប / TOTAL</th>
            <th class="right">${fmtMoney(totPay, cur)}</th>
            <th class="right">${fmtMoney(totInt, cur)}</th>
            <th class="right">${fmtMoney(totPrin, cur)}</th>
            <th colspan="2"></th>
          </tr>
        </tfoot>
      </table>
      <div class="signatures">
        <div><div class="sig-line">អ្នកខ្ចីប្រាក់ / Borrower</div></div>
        <div><div class="sig-line">មន្ត្រីឥណទាន / Credit Officer</div></div>
        <div><div class="sig-line">ប្រធានសាខា / Approved By</div></div>
      </div>
      `
    );
  };

  const printOfficialReceipt = (payment, loan, borrower) => {
    const cur = payment?.currency || loan?.currency || 'USD';
    const totalAmt =
      Number(payment.amount || 0) +
      Number(payment.interest_paid || 0) +
      Number(payment.insurance_paid || 0) +
      Number(payment.penalty_paid || 0) +
      Number(payment.fee_charge || 0);
    openPrintDocument(
      `Receipt - ${payment?.reference_no}`,
      `
      <div class="header">
        <div>
          <h2>${loan?.biller_name || loan?.biller || 'Aura Financing Co., Ltd'}</h2>
          <div>${loan?.biller_address || ''} | Tel: ${loan?.biller_phone || '-'}</div>
        </div>
        <div class="right" style="background:#f9fafb;padding:8px 14px;border:1px solid #d1d5db;border-radius:6px;">
          <div>ប័ណ្ណលេខ / Voucher: <b>${payment?.voucher_no || payment?.reference_no}</b></div>
          <div>ថ្ងៃទី / Date: <b>${toYMD(payment?.date)}</b></div>
          <div>លេខកម្ចី / Loan Ref: <b>${loan?.reference_no}</b></div>
        </div>
      </div>
      <div class="title-center">បង្កាន់ដៃទទួលប្រាក់ / OFFICIAL RECEIPT</div>
      <div class="info-grid">
        <div>
          <div class="info-row"><span>ឈ្មោះអតិថិជន / Customer:</span><b>${borrower ? `${borrower.first_name} ${borrower.last_name}` : loan?.borrower}</b></div>
          <div class="info-row"><span>លេខកូដ / Code:</span><b>${borrower?.code || '-'}</b></div>
        </div>
        <div>
          <div class="info-row"><span>ទូរស័ព្ទ / Phone:</span><b>${borrower?.phone || '-'}</b></div>
          <div class="info-row"><span>បង់ដោយ / Paid By:</span><b>${String(payment?.paid_by || 'Cash').toUpperCase()}</b></div>
        </div>
      </div>
      <table>
        <thead>
          <tr><th>ប្រភេទប្រតិបត្តិការ / Transaction Breakdown</th><th style="width:180px;">ទឹកប្រាក់ (${cur})</th></tr>
        </thead>
        <tbody>
          <tr><td>[x] 1-ប្រាក់ដើម / Principal Repayment</td><td class="right">${fmtMoney(payment.amount, cur)}</td></tr>
          <tr><td>[${Number(payment.interest_paid) > 0 ? 'x' : ' '}] 2-ការប្រាក់ / Interest Paid</td><td class="right">${fmtMoney(payment.interest_paid, cur)}</td></tr>
          <tr><td>[${Number(payment.insurance_paid) > 0 ? 'x' : ' '}] 3-សេវាធានា / Insurance Service</td><td class="right">${fmtMoney(payment.insurance_paid, cur)}</td></tr>
          <tr><td>[${Number(payment.penalty_paid) > 0 ? 'x' : ' '}] 4-ប្រាក់ពិន័យ / Penalty Paid</td><td class="right">${fmtMoney(payment.penalty_paid, cur)}</td></tr>
          <tr><td>[${Number(payment.fee_charge) > 0 ? 'x' : ' '}] 5-ថ្លៃសេវា / Fee Charge</td><td class="right">${fmtMoney(payment.fee_charge, cur)}</td></tr>
        </tbody>
        <tfoot>
          <tr><th>ទឹកប្រាក់សរុប / TOTAL RECEIVED</th><th class="right" style="font-size:16px;">${fmtMoney(totalAmt, cur)}</th></tr>
        </tfoot>
      </table>
      <p style="margin-top:10px;"><b>សរសេរជាអក្សរ / In Words:</b> ${numberToWordsKhmer(totalAmt)} (${cur})</p>
      <div class="signatures">
        <div><div class="sig-line">អ្នកប្រគល់ប្រាក់ / Payer</div></div>
        <div><div class="sig-line">បេឡាធិការ / Cashier</div></div>
        <div><div class="sig-line">អ្នកត្រួតពិនិត្យ / Verified By</div></div>
      </div>
      `
    );
  };

  const printLoanAgreement = (loan, borrower, collaterals = [], guarantors = []) => {
    const cur = loan?.currency || 'USD';
    openPrintDocument(
      `Loan Agreement - ${loan?.reference_no}`,
      `
      <div class="center" style="margin-bottom:10px;">
        <h3>ព្រះរាជាណាចក្រកម្ពុជា</h3>
        <div>ជាតិ សាសនា ព្រះមហាក្សត្រ</div>
      </div>
      <div class="title-center">កិច្ចសន្យាខ្ចីប្រាក់ / LOAN CONTRACT AGREEMENT (${loan?.reference_no})</div>
      <p><b>ភាគី ក (អ្នកឱ្យខ្ចី / Lender):</b> ${loan?.biller_name || loan?.biller || 'Aura Financing Co., Ltd'} (${loan?.biller_address || 'Phnom Penh'})</p>
      <p><b>ភាគី ខ (អ្នកខ្ចី / Borrower):</b> ${borrower ? `${borrower.first_name} ${borrower.last_name}` : loan?.borrower}
      | លេខកូដ: ${borrower?.code || '-'} | ភេទ: ${borrower?.gender || '-'} | លេខអត្តសញ្ញាណប័ណ្ណ: ${borrower?.unique_no || '-'} | ទូរស័ព្ទ: ${borrower?.phone || '-'}</p>
      <p><b>ចំនួនទឹកប្រាក់កម្ចី / Loan Amount:</b> <b>${fmtMoney(loan?.principal_amount, cur)}</b> (${numberToWordsKhmer(loan?.principal_amount)} ${cur})
      | <b>អត្រាការប្រាក់:</b> ${loan?.interest_rate}% | <b>រយៈពេល:</b> ${loan?.term} ដង (${METHOD_LABELS[loan?.interest_method] || ''})</p>
      ${
        collaterals.length
          ? `<h4>ទ្រព្យបញ្ចាំ / Pledged Collaterals:</h4>
             <ul>${collaterals.map((c) => `<li>${c.name} (Model: ${c.model || '-'}, S/N: ${c.serial_number || '-'}) — Value: ${fmtMoney(c.value, cur)}</li>`).join('')}</ul>`
          : ''
      }
      ${
        guarantors.length
          ? `<h4>អ្នកធានា / Guarantors:</h4>
             <ul>${guarantors.map((g) => `<li>${g.first_name} ${g.last_name} (${g.relationship || 'Guarantor'}) — ID: ${g.unique_no || '-'}, Tel: ${g.phone || '-'}</li>`).join('')}</ul>`
          : ''
      }
      <p style="margin-top:12px;">ភាគី ខ យល់ព្រមទទួលស្គាល់ និងអនុវត្តតាមលក្ខខណ្ឌនៃការសងប្រាក់តាមកាលវិភាគដែលបានកំណត់ជាក់លាក់ខាងលើ។</p>
      <div class="signatures">
        <div><div class="sig-line">ស្នាមមេដៃភាគី ខ / Borrower</div></div>
        <div><div class="sig-line">អ្នកធានា / Guarantor</div></div>
        <div><div class="sig-line">ភាគី ក / Lender</div></div>
      </div>
      `
    );
  };

  // Interactive Loan Calculator Handlers
  const updateCalculator = (patch) => {
    const next = { ...calcCfg, ...patch };
    setCalcCfg(next);
    setCalcRows(computeLocalSchedule(next, periodDaysMap));
  };

  const handleCalculatorCellEdit = (periodIdx, field, val) => {
    const copy = [...calcRows];
    const row = { ...copy[periodIdx], [field]: Number(val || 0) };
    if (field === 'principal' || field === 'interest') {
      row.payment = roundDec(Number(row.principal || 0) + Number(row.interest || 0));
    } else if (field === 'payment') {
      row.principal = Math.max(0, roundDec(Number(row.payment || 0) - Number(row.interest || 0)));
    }
    copy[periodIdx] = row;
    let bal = Number(calcCfg.principal_amount || 0);
    for (let i = 0; i < copy.length; i++) {
      bal = Math.max(0, roundDec(bal - Number(copy[i].principal || 0)));
      copy[i] = { ...copy[i], balance: bal };
    }
    setCalcRows(copy);
  };

  const handleApplyFlatPaymentToAll = (val) => {
    setCustomFlatPayment(val);
    const pmt = Number(val);
    if (!pmt || pmt <= 0) return;
    let bal = Number(calcCfg.principal_amount || 0);
    const ratio = Number(calcCfg.frequency || 30) / Number(periodDaysMap[calcCfg.interest_period] || 30);
    const stepRate = (Number(calcCfg.interest_rate || 0) / 100) * ratio;
    const updated = calcRows.map((r, i) => {
      const intr = roundDec(bal * stepRate);
      const prin = i === calcRows.length - 1 ? bal : Math.max(0, roundDec(pmt - intr));
      bal = Math.max(0, roundDec(bal - prin));
      return { ...r, interest: intr, principal: prin, payment: roundDec(prin + intr), balance: i === calcRows.length - 1 ? 0 : bal };
    });
    setCalcRows(updated);
  };

  // Shared Filter Bar
  const renderFilterToolbar = (extra = null) => (
    <Row gutter={[12, 12]} align="middle" style={{ marginBottom: 14 }}>
      <Col xs={24} sm={10} md={8}>
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Search ref no, borrower name, code, phone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </Col>
      {['loans-list', 'loan-applications', 'missed-repayments'].includes(activeTab) && (
        <Col xs={12} sm={6} md={4}>
          <Select value={billerFilter} onChange={setBillerFilter} style={{ width: '100%' }}>
            <Option value="all">All Branches</Option>
            {(meta.billers || []).map((b) => (
              <Option key={b.id} value={b.id}>
                {b.name || b.company}
              </Option>
            ))}
          </Select>
        </Col>
      )}
      {['loans-list', 'loan-applications'].includes(activeTab) && (
        <Col xs={12} sm={6} md={4}>
          <Select value={statusFilter} onChange={setStatusFilter} style={{ width: '100%' }}>
            <Option value="all">All Statuses</Option>
            {activeTab === 'loans-list' ? (
              <>
                <Option value="pending">Pending Approval</Option>
                <Option value="active">Active</Option>
                <Option value="completed">Completed</Option>
                <Option value="payoff">Payoff</Option>
                <Option value="suspended">Suspended</Option>
                <Option value="declined">Declined</Option>
              </>
            ) : (
              <>
                <Option value="applied">Applied</Option>
                <Option value="approved">Approved</Option>
                <Option value="declined">Declined</Option>
                <Option value="completed">Disbursed</Option>
              </>
            )}
          </Select>
        </Col>
      )}
      <Col flex="auto" style={{ textAlign: 'right' }}>
        <Space wrap>
          {extra}
          <Button icon={<ReloadOutlined />} onClick={() => { fetchMeta(); fetchActiveViewData(); }}>
            Refresh
          </Button>
        </Space>
      </Col>
    </Row>
  );

  // Table Columns Definitions
  const loanColumns = [
    {
      title: 'Loan Ref & Date',
      key: 'ref',
      render: (_, r) => (
        <div>
          <a onClick={() => openLoanDetail(r.id)} style={{ fontWeight: 700, fontSize: 13 }}>
            {r.reference_no}
          </a>
          <div style={{ fontSize: 11, color: adminTheme.subtext }}>
            {toYMD(r.disbursed_at || r.date)} · {r.biller}
          </div>
        </div>
      ),
    },
    {
      title: 'Borrower (អតិថិជន)',
      key: 'borrower',
      render: (_, r) => (
        <div>
          <Text strong>{r.borrower}</Text>
          <div style={{ fontSize: 11, color: adminTheme.subtext }}>
            {r.borrower_code || '-'} · {r.borrower_phone || 'No phone'}
          </div>
        </div>
      ),
    },
    {
      title: 'Product & Method',
      key: 'product',
      render: (_, r) => (
        <div>
          <div>{r.product_name || 'Custom Loan'}</div>
          <Tag color="geekblue" style={{ fontSize: 10 }}>
            {METHOD_LABELS[r.interest_method] || r.interest_method_name} · {r.interest_rate}%
          </Tag>
        </div>
      ),
    },
    {
      title: 'Principal & Paid',
      key: 'principal',
      align: 'right',
      render: (_, r) => {
        const total = Number(r.total_scheduled_payment || r.principal_amount || 0);
        const paid = Number(r.total_paid || 0);
        const pct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;
        return (
          <div style={{ minWidth: 140 }}>
            <Text strong>{fmtMoney(r.principal_amount, r.currency)}</Text>
            <Progress percent={pct} size="small" status={r.overdue_periods > 0 ? 'exception' : undefined} />
            <div style={{ fontSize: 11, color: adminTheme.subtext }}>
              Paid {fmtMoney(paid, r.currency)} ({r.paid_periods}/{r.term})
            </div>
          </div>
        );
      },
    },
    {
      title: 'Overdue / Next',
      key: 'next',
      render: (_, r) => (
        <div>
          {Number(r.overdue_periods) > 0 ? (
            <Tag color="volcano">{r.overdue_periods} overdue</Tag>
          ) : (
            <Tag color="green">On Track</Tag>
          )}
          <div style={{ fontSize: 11, color: adminTheme.subtext, marginTop: 2 }}>
            {r.next_deadline ? `Next: ${toYMD(r.next_deadline)}` : 'Settled'}
          </div>
        </div>
      ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      align: 'center',
      render: (s) => renderStatusTag(s),
    },
    {
      title: 'Actions',
      key: 'act',
      align: 'right',
      render: (_, r) => {
        const hasNoPayments = Number(r.paid_periods || 0) === 0 && Number(r.total_paid || 0) === 0;
        const actionItems = [
          {
            key: 'view',
            label: 'Manage / View Schedule',
            icon: <EyeOutlined />,
            onClick: () => openLoanDetail(r.id),
          },
          ...(r.status === 'pending' || r.status === 'declined'
            ? [
                {
                  key: 'approve-loan',
                  label: 'Approve & Activate Loan',
                  icon: <CheckCircleOutlined />,
                  onClick: () => handleApproveLoan(r),
                },
              ]
            : []),
          ...(r.status === 'pending'
            ? [
                {
                  key: 'decline-loan',
                  label: 'Decline Loan',
                  icon: <CloseCircleOutlined />,
                  onClick: () => handleDeclineLoan(r, false),
                },
              ]
            : []),
          ...(r.status === 'declined'
            ? [
                {
                  key: 'restore-loan',
                  label: 'Restore to Pending',
                  icon: <SyncOutlined />,
                  onClick: () => handleDeclineLoan(r, true),
                },
              ]
            : []),
          ...(r.status === 'active' && hasNoPayments
            ? [
                {
                  key: 'unapprove-loan',
                  label: 'Unapprove (Back to Pending)',
                  icon: <SyncOutlined />,
                  onClick: () => handleApproveLoan(r, { unapprove: true }),
                },
              ]
            : []),
          ...(r.status === 'active' || r.status === 'suspended'
            ? [
                {
                  key: 'suspend',
                  label: r.status === 'suspended' ? 'Reactivate Loan' : 'Suspend Loan',
                  icon: r.status === 'suspended' ? <PlayCircleOutlined /> : <PauseCircleOutlined />,
                  onClick: async () => {
                    await axios.post(`/api/admin/loans/${r.id}/suspend`, { unsuspend: r.status === 'suspended' });
                    message.success('Loan status updated');
                    fetchActiveViewData();
                  },
                },
              ]
            : []),
          {
            key: 'delete',
            label: 'Delete Loan',
            icon: <DeleteOutlined />,
            danger: true,
            onClick: async () => {
              await axios.delete(`/api/admin/loans/${r.id}`);
              message.success('Loan deleted');
              fetchActiveViewData();
            },
          },
        ];

        return (
          <Space size={4}>
            {r.status === 'pending' && (
              <Popconfirm
                title="Approve & disburse this loan now?"
                onConfirm={() => handleApproveLoan(r)}
                okText="Approve & Activate"
              >
                <Button size="small" type="primary" icon={<CheckCircleOutlined />}>
                  Approve Loan
                </Button>
              </Popconfirm>
            )}
            <Tooltip title="Open Loan Schedule & Payments">
              <Button
                size="small"
                type={r.status === 'pending' ? 'default' : 'primary'}
                icon={<EyeOutlined />}
                onClick={() => openLoanDetail(r.id)}
              >
                Manage
              </Button>
            </Tooltip>
            <TableActionDropdown items={actionItems} />
          </Space>
        );
      },
    },
  ];

  const applicationColumns = [
    {
      title: 'Application Ref',
      key: 'ref',
      render: (_, r) => (
        <div>
          <Text strong>{r.reference_no}</Text>
          <div style={{ fontSize: 11, color: adminTheme.subtext }}>{toYMD(r.date)}</div>
        </div>
      ),
    },
    {
      title: 'Borrower',
      key: 'borrower',
      render: (_, r) => (
        <div>
          <Text strong>{r.borrower}</Text>
          <div style={{ fontSize: 11, color: adminTheme.subtext }}>
            {r.borrower_code} · {r.borrower_phone || '-'}
          </div>
        </div>
      ),
    },
    {
      title: 'Product & Purpose',
      key: 'prod',
      render: (_, r) => (
        <div>
          <div>{r.product_name || '-'}</div>
          <div style={{ fontSize: 11, color: adminTheme.subtext }}>{r.borrower_type_name || '-'}</div>
        </div>
      ),
    },
    {
      title: 'Terms',
      key: 'terms',
      align: 'right',
      render: (_, r) => (
        <div>
          <Text strong>{fmtMoney(r.principal_amount, r.currency)}</Text>
          <div style={{ fontSize: 11, color: adminTheme.subtext }}>
            {r.interest_rate}% · {r.term}x ({r.frequency}d)
          </div>
        </div>
      ),
    },
    {
      title: 'Security / KYC',
      key: 'kyc',
      render: (_, r) => (
        <Space size={4}>
          <Tag color={r.collaterals_count > 0 ? 'blue' : 'default'}>Coll: {r.collaterals_count || 0}</Tag>
          <Tag color={r.guarantors_count > 0 ? 'cyan' : 'default'}>Guar: {r.guarantors_count || 0}</Tag>
        </Space>
      ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      align: 'center',
      render: (s) => renderStatusTag(s),
    },
    {
      title: 'Actions',
      key: 'act',
      align: 'right',
      render: (_, r) => {
        const hasLinkedLoan = Boolean(r.disbursed_loan_id);
        const isOrphanCompleted = r.status === 'completed' && !hasLinkedLoan;
        const canEditOrApprove = !hasLinkedLoan;

        const previewSchedule = () => {
          const sched = computeLocalSchedule(
            {
              principal_amount: Number(r.principal_amount || 0),
              interest_rate: Number(r.interest_rate || 0),
              insurance_rate: Number(r.insurance_rate || 0),
              term: Number(r.term || 12),
              frequency: Number(r.frequency || 30),
              interest_method: Number(r.interest_method || 1),
              interest_period: Number(r.interest_period || 1),
              grace_interest_charge: Number(r.grace_interest_charge || 0),
              first_payment_date: toYMD(r.first_payment_date || todayYMD()),
              currency: r.currency || 'USD',
              open_saturday: meta.settings?.loan_saturday_working ?? true,
              open_sunday: meta.settings?.loan_sunday_working ?? false,
            },
            periodDaysMap
          );
          printPaymentSchedule({ ...r, disbursed_at: r.date, payment_date: r.first_payment_date }, null, sched.items || []);
        };

        const actionItems = [
          ...(hasLinkedLoan
            ? [
                {
                  key: 'view-loan',
                  label: `View Loan (${r.disbursed_loan_ref || `#${r.disbursed_loan_id}`})`,
                  icon: <EyeOutlined />,
                  onClick: () => openLoanDetail(r.disbursed_loan_id),
                },
              ]
            : []),
          ...(canEditOrApprove && r.status !== 'approved'
            ? [
                {
                  key: 'approve',
                  label: 'Approve Application',
                  icon: <CheckCircleOutlined />,
                  onClick: () => handleApproveApplication(r),
                },
              ]
            : []),
          ...(r.status === 'approved' || isOrphanCompleted
            ? [
                {
                  key: 'create-loan-disburse',
                  label: 'Create Loan & Disburse Now',
                  icon: <ThunderboltOutlined />,
                  onClick: () => openDisburseModal(r, { autoApprove: isOrphanCompleted }),
                },
                {
                  key: 'create-loan-pending',
                  label: 'Create Loan (Pending Approval)',
                  icon: <FileTextOutlined />,
                  onClick: () => openDisburseModal(r, { pendingOnly: true, autoApprove: true }),
                },
              ]
            : canEditOrApprove && r.status !== 'declined'
            ? [
                {
                  key: 'approve-and-create-loan',
                  label: 'Approve & Create Loan',
                  icon: <ThunderboltOutlined />,
                  onClick: () => openDisburseModal(r, { autoApprove: true }),
                },
              ]
            : []),
          ...(canEditOrApprove && (r.status === 'approved' || isOrphanCompleted)
            ? [
                {
                  key: 'unapprove',
                  label: 'Unapprove (Back to Applied)',
                  icon: <SyncOutlined />,
                  onClick: () => handleApproveApplication(r, { unapprove: true }),
                },
              ]
            : []),
          ...(canEditOrApprove && r.status === 'declined'
            ? [
                {
                  key: 'reopen',
                  label: 'Re-open to Applied',
                  icon: <SyncOutlined />,
                  onClick: () => handleDeclineApplication(r, true),
                },
              ]
            : []),
          {
            key: 'preview-schedule',
            label: 'Print Repayment Schedule',
            icon: <PrinterOutlined />,
            onClick: previewSchedule,
          },
          ...(canEditOrApprove
            ? [
                {
                  key: 'edit',
                  label: 'Edit Application',
                  icon: <EditOutlined />,
                  onClick: () => openNewLoanModal('edit', null, r),
                },
                ...(r.status !== 'declined'
                  ? [
                      {
                        key: 'decline',
                        label: 'Decline Application',
                        icon: <CloseCircleOutlined />,
                        onClick: () => handleDeclineApplication(r, false),
                      },
                    ]
                  : []),
                {
                  key: 'delete',
                  label: 'Delete Application',
                  icon: <DeleteOutlined />,
                  danger: true,
                  onClick: async () => {
                    try {
                      await axios.delete(`/api/admin/loans/applications/${r.id}`);
                      message.success('Application removed');
                      fetchActiveViewData();
                    } catch (e) {
                      message.error(e.response?.data?.message || e.message);
                    }
                  },
                },
              ]
            : []),
        ];

        return (
          <Space size={4}>
            {(r.status === 'applied' || r.status === 'pending' || isOrphanCompleted) && (
              <Button
                size="small"
                type="primary"
                ghost
                icon={<CheckCircleOutlined />}
                onClick={() => handleApproveApplication(r)}
              >
                Approve
              </Button>
            )}
            {(r.status === 'approved' || isOrphanCompleted) && (
              <Button
                size="small"
                type="primary"
                icon={<ThunderboltOutlined />}
                onClick={() => openDisburseModal(r, { autoApprove: isOrphanCompleted })}
              >
                Create Loan
              </Button>
            )}
            {r.status === 'declined' && (
              <Button
                size="small"
                icon={<SyncOutlined />}
                onClick={() => handleDeclineApplication(r, true)}
              >
                Re-open
              </Button>
            )}
            {hasLinkedLoan && (
              <Button size="small" icon={<EyeOutlined />} onClick={() => openLoanDetail(r.disbursed_loan_id)}>
                View Loan
              </Button>
            )}
            <TableActionDropdown items={actionItems} />
          </Space>
        );
      },
    },
  ];

  // Render Active Tab Content
  const renderTabBody = () => {
    if (activeTab === 'loans-list') {
      return (
        <>
          {renderFilterToolbar(
            <>
              <Button icon={<SyncOutlined />} onClick={async () => {
                const res = await axios.post('/api/admin/loans/sync-penalties');
                message.success(res.data?.message || 'Penalties synchronized');
                fetchActiveViewData();
              }}>
                Sync Penalties
              </Button>
              <Button icon={<PlusOutlined />} onClick={() => openNewLoanModal('application')}>
                New Application
              </Button>
              <Button type="primary" icon={<ThunderboltOutlined />} onClick={() => openNewLoanModal('quick')}>
                Quick Loan & Disburse
              </Button>
            </>
          )}
          <ListBulkActionsBar
            selectedCount={loansSelection.selectedCount}
            totalCount={loans.length}
            itemLabel="loans"
            onExportSelected={() => loansSelection.exportSelected({ columns: loanColumns, fileName: 'aura_loans' })}
            onBulkDelete={() =>
              loansSelection.runBulkDelete(
                (id) => axios.delete(`/api/admin/loans/${id}`),
                { onRefresh: fetchActiveViewData, entityLabel: 'loan' }
              )
            }
            bulkDeleting={loansSelection.bulkDeleting}
            onClear={loansSelection.clearSelection}
          />
          <Table
            rowKey="id"
            rowSelection={loansSelection.rowSelection}
            loading={loading}
            dataSource={loans}
            columns={loanColumns}
            pagination={{ pageSize: 15, showSizeChanger: true }}
            scroll={{ x: 900 }}
          />
        </>
      );
    }

    if (activeTab === 'loan-applications') {
      return (
        <>
          {renderFilterToolbar(
            <>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => openNewLoanModal('application')}>
                Add Application
              </Button>
              <Button icon={<ThunderboltOutlined />} onClick={() => openNewLoanModal('quick')}>
                Quick Loan & Disburse
              </Button>
            </>
          )}
          <ListBulkActionsBar
            selectedCount={appsSelection.selectedCount}
            totalCount={applications.length}
            itemLabel="loan applications"
            onExportSelected={() => appsSelection.exportSelected({ columns: applicationColumns, fileName: 'aura_loan_applications' })}
            onBulkDelete={() =>
              appsSelection.runBulkDelete(
                (id) => axios.delete(`/api/admin/loans/applications/${id}`),
                { onRefresh: fetchActiveViewData, entityLabel: 'loan application' }
              )
            }
            bulkDeleting={appsSelection.bulkDeleting}
            onClear={appsSelection.clearSelection}
          />
          <Table
            rowKey="id"
            rowSelection={appsSelection.rowSelection}
            loading={loading}
            dataSource={applications}
            columns={applicationColumns}
            pagination={{ pageSize: 15 }}
            scroll={{ x: 880 }}
          />
        </>
      );
    }

    if (activeTab === 'missed-repayments') {
      return (
        <>
          {renderFilterToolbar(
            <>
              <Select value={missedScope} onChange={setMissedScope} style={{ width: 170 }}>
                <Option value="all">Overdue + Upcoming Alert</Option>
                <Option value="overdue">Strictly Overdue</Option>
              </Select>
              <Button
                icon={<SyncOutlined />}
                onClick={async () => {
                  const res = await axios.post('/api/admin/loans/sync-penalties');
                  message.success(res.data?.message);
                  fetchActiveViewData();
                }}
              >
                Recalculate Penalties
              </Button>
            </>
          )}
          <ListBulkActionsBar
            selectedCount={missedSelection.selectedCount}
            totalCount={missedList.length}
            itemLabel="repayment schedules"
            onExportSelected={() => missedSelection.exportSelected({ fileName: 'aura_missed_repayments' })}
            onClear={missedSelection.clearSelection}
          />
          <Table
            rowKey="id"
            rowSelection={missedSelection.rowSelection}
            loading={loading}
            dataSource={missedList}
            scroll={{ x: 920 }}
            columns={[
              {
                title: 'Loan / Period',
                render: (_, r) => (
                  <div>
                    <a onClick={() => openLoanDetail(r.loan_id)} style={{ fontWeight: 700 }}>
                      {r.loan_reference_no}
                    </a>
                    <div style={{ fontSize: 11 }}>Period #{r.period}</div>
                  </div>
                ),
              },
              {
                title: 'Borrower & Phone',
                render: (_, r) => (
                  <div>
                    <Text strong>{r.borrower}</Text>
                    <div style={{ fontSize: 11 }}>{r.borrower_phone || '-'} · {r.working_status || '-'}</div>
                  </div>
                ),
              },
              {
                title: 'Deadline & Overdue',
                render: (_, r) => (
                  <div>
                    <div>{toYMD(r.deadline)}</div>
                    {Number(r.overdue_days) > 0 ? (
                      <Tag color="volcano">{r.overdue_days} days late</Tag>
                    ) : (
                      <Tag color="gold">Due in {Math.abs(Number(r.overdue_days))}d</Tag>
                    )}
                  </div>
                ),
              },
              {
                title: 'Installment',
                align: 'right',
                render: (_, r) => fmtMoney(r.payment, r.currency),
              },
              {
                title: 'Penalty',
                align: 'right',
                render: (_, r) => <Text type="danger">{fmtMoney(r.penalty, r.currency)}</Text>,
              },
              {
                title: 'Remaining Due',
                align: 'right',
                render: (_, r) => (
                  <Text strong style={{ color: '#dc2626' }}>
                    {fmtMoney(Math.max(0, Number(r.payment) + Number(r.penalty) - Number(r.paid)), r.currency)}
                  </Text>
                ),
              },
              {
                title: 'Status',
                dataIndex: 'status',
                render: (s) => renderStatusTag(s),
              },
              {
                title: 'Action',
                align: 'right',
                render: (_, r) => (
                  <Space size={4}>
                    <Button size="small" type="primary" onClick={() => openPayModal(r, r.currency)}>
                      Collect Payment
                    </Button>
                    <Button size="small" icon={<EyeOutlined />} onClick={() => openLoanDetail(r.loan_id)} />
                  </Space>
                ),
              },
            ]}
          />
        </>
      );
    }

    if (activeTab === 'loan-borrowers') {
      return (
        <>
          {renderFilterToolbar(
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditingBorrower(null);
                borrowerForm.resetFields();
                borrowerForm.setFieldsValue({ gender: 'male', marital_status: 'single', unique_type_id: 1, status: 'active' });
                setBorrowerModalOpen(true);
              }}
            >
              Add Borrower (KYC)
            </Button>
          )}
          <ListBulkActionsBar
            selectedCount={borrowersSelection.selectedCount}
            totalCount={borrowers.length}
            itemLabel="borrowers"
            onExportSelected={() => borrowersSelection.exportSelected({ fileName: 'aura_loan_borrowers' })}
            onBulkDelete={() =>
              borrowersSelection.runBulkDelete(
                (id) => axios.delete(`/api/admin/loans/borrowers/${id}`),
                { onRefresh: fetchActiveViewData, entityLabel: 'borrower' }
              )
            }
            bulkDeleting={borrowersSelection.bulkDeleting}
            onClear={borrowersSelection.clearSelection}
          />
          <Table
            rowKey="id"
            rowSelection={borrowersSelection.rowSelection}
            loading={loading}
            dataSource={borrowers}
            scroll={{ x: 920 }}
            columns={[
              {
                title: 'Code & Name',
                render: (_, r) => (
                  <div>
                    <Text strong>{`${r.first_name || ''} ${r.last_name || ''}`.trim()}</Text>
                    <div style={{ fontSize: 11, color: adminTheme.subtext }}>
                      {r.code} · {r.gender} · {r.marital_status}
                    </div>
                  </div>
                ),
              },
              {
                title: 'Identity / KYC',
                render: (_, r) => (
                  <div>
                    <div>{r.unique_no || '-'}</div>
                    <div style={{ fontSize: 11, color: adminTheme.subtext }}>{r.unique_type_name || 'ID'}</div>
                  </div>
                ),
              },
              {
                title: 'Contact & Portal Login',
                render: (_, r) => (
                  <div>
                    <div>{r.phone || '-'}</div>
                    <div style={{ fontSize: 11, color: adminTheme.subtext }}>
                      {r.working_status_name || '-'}
                      {r.portal_username ? ` · @${r.portal_username}` : ''}
                    </div>
                  </div>
                ),
              },
              {
                title: 'Loans',
                render: (_, r) => (
                  <Tag color={r.active_loans > 0 ? 'blue' : 'default'}>
                    {r.active_loans || 0} active / {r.total_loans || 0} total
                  </Tag>
                ),
              },
              {
                title: 'KYC Verified',
                render: (_, r) =>
                  r.verified ? <Tag color="green">Verified</Tag> : <Tag color="gold">Unverified</Tag>,
              },
              {
                title: 'Actions',
                align: 'right',
                render: (_, r) => (
                  <Space size={4}>
                    {!r.verified && (
                      <Button
                        size="small"
                        onClick={async () => {
                          await axios.post(`/api/admin/loans/borrowers/${r.id}/verify`, { verified: true });
                          message.success('Borrower verified');
                          fetchActiveViewData();
                          fetchMeta();
                        }}
                      >
                        Verify
                      </Button>
                    )}
                    <Button
                      size="small"
                      icon={<EditOutlined />}
                      onClick={() => {
                        setEditingBorrower(r);
                        borrowerForm.setFieldsValue({
                          ...r,
                          username: r.portal_username || '',
                          dob: r.dob ? toYMD(r.dob) : '',
                          working_status: r.working_status ? Number(r.working_status) : undefined,
                        });
                        setBorrowerModalOpen(true);
                      }}
                    />
                    <Popconfirm
                      title="Delete borrower?"
                      onConfirm={async () => {
                        try {
                          await axios.delete(`/api/admin/loans/borrowers/${r.id}`);
                          message.success('Borrower deleted');
                          fetchActiveViewData();
                          fetchMeta();
                        } catch (e) {
                          message.error(e.response?.data?.message || e.message);
                        }
                      }}
                    >
                      <Button size="small" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                  </Space>
                ),
              },
            ]}
          />
        </>
      );
    }

    if (activeTab === 'loan-products') {
      return (
        <>
          <div style={{ marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text type="secondary">Configure principal ranges, interest computation methods, and automated overdue penalty rules.</Text>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditingProd(null);
                prodForm.resetFields();
                prodForm.setFieldsValue({
                  currency: 'USD',
                  frequency: 30,
                  interest_method: 1,
                  interest_period: 1,
                  principal_amount_min: 100,
                  principal_amount_default: 5000,
                  principal_amount_max: 50000,
                  interest_rate_min: 0.5,
                  interest_rate_default: 1.5,
                  interest_rate_max: 5,
                  term_min: 1,
                  term_default: 12,
                  term_max: 60,
                  grace_interest_charge: 0,
                  late_repayment_penalty_period: 3,
                  late_repayment_penalty_recurring: 1,
                  late_repayment_penalty_calculate: 2,
                  late_repayment_penalty_amount: 1,
                });
                setProdModalOpen(true);
              }}
            >
              Add Loan Product
            </Button>
          </div>
          <ListBulkActionsBar
            selectedCount={loanProductsSelection.selectedCount}
            totalCount={(meta.loan_products || []).length}
            itemLabel="loan products"
            onExportSelected={() => loanProductsSelection.exportSelected({ fileName: 'aura_loan_products' })}
            onBulkDelete={() =>
              loanProductsSelection.runBulkDelete(
                (id) => axios.delete(`/api/admin/loans/products/${id}`),
                { onRefresh: fetchMeta, entityLabel: 'loan product' }
              )
            }
            bulkDeleting={loanProductsSelection.bulkDeleting}
            onClear={loanProductsSelection.clearSelection}
          />
          <Table
            rowKey="id"
            rowSelection={loanProductsSelection.rowSelection}
            dataSource={meta.loan_products || []}
            scroll={{ x: 860 }}
            columns={[
              { title: 'Product Name', dataIndex: 'name', render: (v) => <Text strong>{v}</Text> },
              {
                title: 'Principal Range',
                render: (_, r) => `${fmtMoney(r.principal_amount_min, r.currency)} – ${fmtMoney(r.principal_amount_max, r.currency)}`,
              },
              {
                title: 'Rate & Method',
                render: (_, r) => (
                  <div>
                    <Text strong>{r.interest_rate_default}%</Text> ({r.interest_period_name || 'monthly'})
                    <div>
                      <Tag color="blue">{METHOD_LABELS[r.interest_method] || r.interest_method_name}</Tag>
                    </div>
                  </div>
                ),
              },
              {
                title: 'Term / Freq',
                render: (_, r) => `${r.term_default}x (${r.frequency_name || `${r.frequency}d`})`,
              },
              {
                title: 'Late Penalty Rule',
                render: (_, r) =>
                  Number(r.late_repayment_penalty_amount) > 0 ? (
                    <span style={{ fontSize: 12 }}>
                      After {r.late_repayment_penalty_period}d · every {r.late_repayment_penalty_recurring || 1}d: <b>{r.late_repayment_penalty_amount}</b>{' '}
                      ({PENALTY_CALC_LABELS[r.late_repayment_penalty_calculate]})
                    </span>
                  ) : (
                    <Tag>None</Tag>
                  ),
              },
              {
                title: 'Actions',
                align: 'right',
                render: (_, r) => (
                  <Space size={4}>
                    <Button
                      size="small"
                      icon={<EditOutlined />}
                      onClick={() => {
                        setEditingProd(r);
                        let cids = [];
                        try {
                          cids = (JSON.parse(r.charge_ids || '[]') || []).map(Number).filter((x) => x > 0);
                        } catch {}
                        prodForm.setFieldsValue({ ...r, charge_ids: cids });
                        setProdModalOpen(true);
                      }}
                    />
                    <Popconfirm
                      title="Delete loan product?"
                      onConfirm={async () => {
                        await axios.delete(`/api/admin/loans/products/${r.id}`);
                        message.success('Product deleted');
                        fetchMeta();
                      }}
                    >
                      <Button size="small" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                  </Space>
                ),
              },
            ]}
          />
        </>
      );
    }

    if (activeTab === 'loan-admin-fees') {
      return (
        <>
          <div style={{ marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text type="secondary">Track & collect upfront loan administration fees generated from loan applications (`amy_moto` adminfee ledger).</Text>
            <Button icon={<ReloadOutlined />} onClick={fetchActiveViewData}>
              Refresh
            </Button>
          </div>
          <ListBulkActionsBar
            selectedCount={adminFeesSelection.selectedCount}
            totalCount={adminFees.length}
            itemLabel="admin fees"
            onExportSelected={() => adminFeesSelection.exportSelected({ fileName: 'aura_loan_admin_fees' })}
            onBulkDelete={() =>
              adminFeesSelection.runBulkDelete(
                (id) => axios.delete(`/api/admin/loans/admin-fees/${id}`),
                { onRefresh: fetchActiveViewData, entityLabel: 'admin fee record' }
              )
            }
            bulkDeleting={adminFeesSelection.bulkDeleting}
            onClear={adminFeesSelection.clearSelection}
          />
          <Table
            rowKey="id"
            rowSelection={adminFeesSelection.rowSelection}
            loading={loading}
            dataSource={adminFees}
            scroll={{ x: 820 }}
            columns={[
              { title: 'Date', dataIndex: 'created_at', render: toYMD },
              { title: 'App / Ref No', dataIndex: 'reference_no', render: (v) => <Text strong>{v}</Text> },
              {
                title: 'Borrower',
                render: (_, r) => (
                  <div>
                    <div>{r.borrower_name || '-'}</div>
                    <div style={{ fontSize: 11, color: adminTheme.subtext }}>{r.borrower_phone || ''}</div>
                  </div>
                ),
              },
              { title: 'Fee Input', dataIndex: 'admin_fee' },
              { title: 'Total Fee', align: 'right', render: (_, r) => fmtMoney(r.total_amount, r.currency) },
              { title: 'Paid', align: 'right', render: (_, r) => fmtMoney(r.amount_paid, r.currency) },
              {
                title: 'Balance',
                align: 'right',
                render: (_, r) => (
                  <Text strong style={{ color: '#dc2626' }}>
                    {fmtMoney(Math.max(0, Number(r.total_amount) - Number(r.amount_paid)), r.currency)}
                  </Text>
                ),
              },
              { title: 'Status', dataIndex: 'charge_status', render: renderStatusTag },
              {
                title: 'Action',
                align: 'right',
                render: (_, r) => (
                  <Space size={4}>
                    {r.charge_status !== 'paid' && (
                      <Button
                        size="small"
                        type="primary"
                        onClick={() => {
                          setAdminFeeTarget(r);
                          adminFeePayForm.setFieldsValue({
                            amount: Math.max(0, roundDec(Number(r.total_amount) - Number(r.amount_paid))),
                            paid_by: 'cash',
                            date: todayYMD(),
                            note: '',
                          });
                          setAdminFeePayOpen(true);
                        }}
                      >
                        Collect Fee
                      </Button>
                    )}
                    <Popconfirm
                      title="Delete admin fee record?"
                      onConfirm={async () => {
                        await axios.delete(`/api/admin/loans/admin-fees/${r.id}`);
                        message.success('Removed');
                        fetchActiveViewData();
                      }}
                    >
                      <Button size="small" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                  </Space>
                ),
              },
            ]}
          />
        </>
      );
    }

    if (activeTab === 'loan-charges') {
      return (
        <>
          <div style={{ marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text type="secondary">Manage processing, origination, and documentation fee templates.</Text>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditingCharge(null);
                chargeForm.resetFields();
                chargeForm.setFieldsValue({ type: 0, calculate: 1, amount: 2 });
                setChargeModalOpen(true);
              }}
            >
              Add Charge Template
            </Button>
          </div>
          <ListBulkActionsBar
            selectedCount={chargesSelection.selectedCount}
            totalCount={(meta.charges || []).length}
            itemLabel="loan charges"
            onExportSelected={() => chargesSelection.exportSelected({ fileName: 'aura_loan_charges' })}
            onBulkDelete={() =>
              chargesSelection.runBulkDelete(
                (id) => axios.delete(`/api/admin/loans/charges/${id}`),
                { onRefresh: fetchMeta, entityLabel: 'charge' }
              )
            }
            bulkDeleting={chargesSelection.bulkDeleting}
            onClear={chargesSelection.clearSelection}
          />
          <Table
            rowKey="id"
            rowSelection={chargesSelection.rowSelection}
            dataSource={meta.charges || []}
            columns={[
              { title: 'Charge Name', dataIndex: 'name', render: (v) => <Text strong>{v}</Text> },
              {
                title: 'Calculation Type',
                dataIndex: 'calculate',
                render: (c) => (Number(c) === 1 || Number(c) === 5 ? <Tag color="blue">% of Principal</Tag> : <Tag color="gold">Fixed Amount</Tag>),
              },
              {
                title: 'Amount / Rate',
                render: (_, r) => (Number(r.calculate) === 1 || Number(r.calculate) === 5 ? `${r.amount}%` : fmtMoney(r.amount)),
              },
              {
                title: 'Actions',
                align: 'right',
                render: (_, r) => (
                  <Space size={4}>
                    <Button
                      size="small"
                      icon={<EditOutlined />}
                      onClick={() => {
                        setEditingCharge(r);
                        chargeForm.setFieldsValue(r);
                        setChargeModalOpen(true);
                      }}
                    />
                    <Popconfirm
                      title="Delete charge?"
                      onConfirm={async () => {
                        await axios.delete(`/api/admin/loans/charges/${r.id}`);
                        message.success('Charge deleted');
                        fetchMeta();
                      }}
                    >
                      <Button size="small" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                  </Space>
                ),
              },
            ]}
          />
        </>
      );
    }

    if (activeTab === 'loan-calculator') {
      const totPay = calcRows.reduce((s, r) => s + Number(r.payment || 0), 0);
      const totInt = calcRows.reduce((s, r) => s + Number(r.interest || 0), 0);
      const totPrin = calcRows.reduce((s, r) => s + Number(r.principal || 0), 0);
      return (
        <div>
          <Card size="small" style={{ marginBottom: 16 }}>
            <Row gutter={[12, 12]}>
              <Col xs={12} sm={8} md={6} xl={4}>
                <Text style={{ fontSize: 12 }}>Principal Amount</Text>
                <InputNumber
                  style={{ width: '100%' }}
                  min={1}
                  value={calcCfg.principal_amount}
                  onChange={(v) => updateCalculator({ principal_amount: v })}
                />
              </Col>
              <Col xs={12} sm={8} md={6} xl={4}>
                <Text style={{ fontSize: 12 }}>Interest Rate (%)</Text>
                <InputNumber
                  style={{ width: '100%' }}
                  min={0}
                  step={0.1}
                  value={calcCfg.interest_rate}
                  onChange={(v) => updateCalculator({ interest_rate: v })}
                />
              </Col>
              <Col xs={12} sm={12} md={6} xl={4}>
                <Text style={{ fontSize: 12 }}>Interest Method</Text>
                <Select style={{ width: '100%' }} value={calcCfg.interest_method} onChange={(v) => updateCalculator({ interest_method: v })}>
                  {Object.entries(METHOD_LABELS)
                    .filter(([k]) => Number(k) <= 4)
                    .map(([k, lbl]) => (
                      <Option key={k} value={Number(k)}>
                        {lbl}
                      </Option>
                    ))}
                </Select>
              </Col>
              <Col xs={12} sm={12} md={6} xl={4}>
                <Text style={{ fontSize: 12 }}>Interest Period</Text>
                <Select style={{ width: '100%' }} value={calcCfg.interest_period} onChange={(v) => updateCalculator({ interest_period: v })}>
                  {(meta.interest_periods || []).map((p) => (
                    <Option key={p.id} value={Number(p.id)}>
                      {p.name} ({p.day}d)
                    </Option>
                  ))}
                </Select>
              </Col>
              <Col xs={12} sm={8} md={6} xl={4}>
                <Text style={{ fontSize: 12 }}>Term (Periods)</Text>
                <InputNumber style={{ width: '100%' }} min={1} max={360} value={calcCfg.term} onChange={(v) => updateCalculator({ term: v })} />
              </Col>
              <Col xs={12} sm={8} md={6} xl={4}>
                <Text style={{ fontSize: 12 }}>Frequency</Text>
                <Select style={{ width: '100%' }} value={calcCfg.frequency} onChange={(v) => updateCalculator({ frequency: v })}>
                  {(meta.frequencies || []).map((f) => (
                    <Option key={f.day} value={Number(f.day)}>
                      {f.description} ({f.day}d)
                    </Option>
                  ))}
                </Select>
              </Col>
              <Col xs={12} sm={8} md={6} xl={4}>
                <Text style={{ fontSize: 12 }}>Grace Interest Periods</Text>
                <InputNumber
                  style={{ width: '100%' }}
                  min={0}
                  value={calcCfg.grace_interest_charge}
                  onChange={(v) => updateCalculator({ grace_interest_charge: v })}
                />
              </Col>
              <Col xs={12} sm={8} md={6} xl={4}>
                <Text style={{ fontSize: 12 }}>First Payment Date</Text>
                <Input type="date" value={calcCfg.first_payment_date} onChange={(e) => updateCalculator({ first_payment_date: e.target.value })} />
              </Col>
              <Col xs={12} sm={8} md={6} xl={4}>
                <Text style={{ fontSize: 12 }}>Currency</Text>
                <Select style={{ width: '100%' }} value={calcCfg.currency} onChange={(v) => updateCalculator({ currency: v })}>
                  <Option value="USD">USD ($)</Option>
                  <Option value="KHR">KHR (៛)</Option>
                  <Option value="BAHT">THB (฿)</Option>
                </Select>
              </Col>
              <Col xs={24} md={18} xl={12} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'flex-end', gap: 8 }}>
                <Input
                  style={{ width: 170 }}
                  placeholder="Key-in custom pmt..."
                  value={customFlatPayment}
                  onChange={(e) => setCustomFlatPayment(e.target.value)}
                  onPressEnter={(e) => handleApplyFlatPaymentToAll(e.target.value)}
                />
                <Button
                  icon={<PrinterOutlined />}
                  onClick={() => printPaymentSchedule({ ...calcCfg, reference_no: 'SIMULATION' }, null, calcRows)}
                >
                  Print Preview
                </Button>
                <Button type="primary" icon={<ThunderboltOutlined />} onClick={() => openNewLoanModal('quick', calcCfg)}>
                  Create Loan From Calc
                </Button>
              </Col>
            </Row>
          </Card>

          <Table
            rowKey="period"
            size="small"
            pagination={false}
            dataSource={calcRows}
            scroll={{ x: 760 }}
            columns={[
              { title: '#', dataIndex: 'period', width: 55, align: 'center' },
              {
                title: 'Deadline',
                dataIndex: 'deadline',
                render: (val, _, idx) => (
                  <Input
                    size="small"
                    type="date"
                    value={val}
                    onChange={(e) => {
                      const copy = [...calcRows];
                      copy[idx] = { ...copy[idx], deadline: e.target.value };
                      setCalcRows(copy);
                    }}
                  />
                ),
              },
              {
                title: 'Payment',
                dataIndex: 'payment',
                align: 'right',
                render: (val, _, idx) => (
                  <InputNumber
                    size="small"
                    style={{ width: 120 }}
                    value={val}
                    onChange={(v) => handleCalculatorCellEdit(idx, 'payment', v)}
                  />
                ),
              },
              {
                title: 'Interest',
                dataIndex: 'interest',
                align: 'right',
                render: (val, _, idx) => (
                  <InputNumber
                    size="small"
                    style={{ width: 110 }}
                    value={val}
                    onChange={(v) => handleCalculatorCellEdit(idx, 'interest', v)}
                  />
                ),
              },
              {
                title: 'Principal',
                dataIndex: 'principal',
                align: 'right',
                render: (val, _, idx) => (
                  <InputNumber
                    size="small"
                    style={{ width: 120 }}
                    value={val}
                    onChange={(v) => handleCalculatorCellEdit(idx, 'principal', v)}
                  />
                ),
              },
              {
                title: 'Remaining Balance',
                dataIndex: 'balance',
                align: 'right',
                render: (v) => <Text strong>{fmtMoney(v, calcCfg.currency)}</Text>,
              },
            ]}
            summary={() => (
              <Table.Summary fixed>
                <Table.Summary.Row style={{ fontWeight: 700, background: 'rgba(5, 150, 105, 0.06)' }}>
                  <Table.Summary.Cell index={0} colSpan={2}>
                    TOTAL ({calcRows.length} Periods)
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={2} align="right">
                    {fmtMoney(totPay, calcCfg.currency)}
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={3} align="right">
                    {fmtMoney(totInt, calcCfg.currency)}
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={4} align="right">
                    {fmtMoney(totPrin, calcCfg.currency)}
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={5} />
                </Table.Summary.Row>
              </Table.Summary>
            )}
          />
        </div>
      );
    }

    // activeTab === 'loan-settings'
    return (
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={10}>
          <Card title="Loan Rules, Prefixes & Working Days" size="small">
            <Form
              form={settingsForm}
              layout="vertical"
              onFinish={async (vals) => {
                await axios.put('/api/admin/loans/settings', vals);
                message.success('Loan settings saved');
                fetchMeta();
              }}
            >
              <Row gutter={12}>
                <Col span={8}>
                  <Form.Item name="loan_prefix" label="Loan Prefix">
                    <Input placeholder="LN" />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item name="app_prefix" label="App Prefix">
                    <Input placeholder="APP" />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item name="borrower_prefix" label="Borrower Prefix">
                    <Input placeholder="borrower" />
                  </Form.Item>
                </Col>
              </Row>
              <Form.Item name="loan_alert_days" label="Missed Repayment Alert Window (Days)">
                <InputNumber min={0} max={90} style={{ width: '100%' }} />
              </Form.Item>
              <Row gutter={12}>
                <Col span={12}>
                  <Form.Item name="loan_saturday_working" label="Saturday Working Day" valuePropName="checked">
                    <Switch checkedChildren="Open" unCheckedChildren="Skip" />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="loan_sunday_working" label="Sunday Working Day" valuePropName="checked">
                    <Switch checkedChildren="Open" unCheckedChildren="Skip" />
                  </Form.Item>
                </Col>
              </Row>
              <Button type="primary" htmlType="submit" block>
                Save Loan Settings
              </Button>
            </Form>
          </Card>
        </Col>
        <Col xs={24} lg={14}>
          <Space direction="vertical" style={{ width: '100%' }} size={16}>
            {[
              { kind: 'borrower_types', title: 'Loan Purposes / Borrower Types', rows: meta.borrower_types || [] },
              { kind: 'working_status', title: 'Borrower Working Statuses', rows: meta.working_statuses || [] },
              { kind: 'unique_types', title: 'Identity Verification Types', rows: meta.unique_types || [] },
            ].map((sec) => (
              <Card
                key={sec.kind}
                title={sec.title}
                size="small"
                extra={
                  <Button
                    size="small"
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={() => {
                      lookupForm.resetFields();
                      setLookupModal({ open: true, kind: sec.kind, item: null });
                    }}
                  >
                    Add
                  </Button>
                }
              >
                <Table
                  rowKey="id"
                  size="small"
                  pagination={false}
                  dataSource={sec.rows}
                  columns={[
                    { title: 'Name', dataIndex: 'name' },
                    ...(sec.kind === 'borrower_types' ? [{ title: 'Description', dataIndex: 'description' }] : []),
                    {
                      title: 'Action',
                      align: 'right',
                      width: 110,
                      render: (_, r) => (
                        <Space size={4}>
                          <Button
                            size="small"
                            icon={<EditOutlined />}
                            onClick={() => {
                              lookupForm.setFieldsValue(r);
                              setLookupModal({ open: true, kind: sec.kind, item: r });
                            }}
                          />
                          <Popconfirm
                            title="Delete item?"
                            onConfirm={async () => {
                              await axios.delete(`/api/admin/loans/lookups/${sec.kind}/${r.id}`);
                              message.success('Deleted');
                              fetchMeta();
                            }}
                          >
                            <Button size="small" danger icon={<DeleteOutlined />} />
                          </Popconfirm>
                        </Space>
                      ),
                    },
                  ]}
                />
              </Card>
            ))}
          </Space>
        </Col>
      </Row>
    );
  };

  return (
    <div style={{ padding: '16px 20px', maxWidth: 1600, margin: '0 auto' }}>
      {/* Header & Quick Launch */}
      <Card
        size="small"
        style={{ marginBottom: 14, borderRadius: 12 }}
        bodyStyle={{ padding: '14px 18px' }}
      >
        <Row gutter={[16, 12]} align="middle" justify="space-between">
          <Col>
            <Space align="center" size={12}>
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 10,
                  background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                  fontSize: 20,
                }}
              >
                <BankOutlined />
              </div>
              <div>
                <Title level={4} style={{ margin: 0 }}>
                  Loans & Microfinance Management (ប្រព័ន្ធគ្រប់គ្រងកម្ចីឥណទាន)
                </Title>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Underwriting applications, collateral & guarantor KYC, amortization schedules, collections & penalty automation
                </Text>
              </div>
            </Space>
          </Col>
          <Col>
            <Space wrap>
              <Button icon={<CalculatorOutlined />} onClick={() => setActiveMenu('loan-calculator')}>
                Calculator
              </Button>
              <Button icon={<PlusOutlined />} onClick={() => openNewLoanModal('application')}>
                New Application
              </Button>
              <Button
                icon={<CheckCircleOutlined />}
                onClick={() => {
                  openNewLoanModal('quick');
                  setAppMode('pending_loan');
                }}
              >
                New Loan (Pending Approval)
              </Button>
              <Button type="primary" icon={<ThunderboltOutlined />} onClick={() => openNewLoanModal('quick')}>
                Quick Loan & Disburse
              </Button>
            </Space>
          </Col>
        </Row>
      </Card>

      {/* Portfolio KPI Cards */}
      <Row gutter={[12, 12]} style={{ marginBottom: 14 }}>
        <Col xs={12} sm={8} md={4}>
          <Card
            size="small"
            hoverable
            onClick={() => {
              setActiveMenu('loans-list');
              setStatusFilter(Number(metrics.pending_loans || 0) > 0 ? 'pending' : 'active');
            }}
            style={{ borderRadius: 10 }}
          >
            <Statistic
              title={Number(metrics.pending_loans || 0) > 0 ? `Active (${metrics.pending_loans} Pending)` : 'Active Loans'}
              value={Number(metrics.active_loans || 0)}
              valueStyle={{ color: '#059669' }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={5}>
          <Card size="small" style={{ borderRadius: 10 }}>
            <Statistic
              title="Total Disbursed"
              value={Number(metrics.total_principal_disbursed || 0)}
              precision={2}
              prefix="$"
            />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={5}>
          <Card size="small" style={{ borderRadius: 10 }}>
            <Statistic
              title="Outstanding Principal"
              value={Number(metrics.outstanding_principal || 0)}
              precision={2}
              prefix="$"
              valueStyle={{ color: '#2563eb' }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={12} md={5}>
          <Card
            size="small"
            hoverable
            onClick={() => setActiveMenu('missed-repayments')}
            style={{ borderRadius: 10, borderColor: Number(metrics.overdue_count) > 0 ? '#fecaca' : undefined }}
          >
            <Statistic
              title={`Overdue (${Number(metrics.overdue_count || 0)})`}
              value={Number(metrics.overdue_amount || 0)}
              precision={2}
              prefix="$"
              valueStyle={{ color: Number(metrics.overdue_count) > 0 ? '#dc2626' : '#6b7280' }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={12} md={5}>
          <Card
            size="small"
            hoverable
            onClick={() => setActiveMenu('loan-applications')}
            style={{ borderRadius: 10 }}
          >
            <Statistic
              title="Pending / Approved Apps"
              value={`${Number(metrics.pending_applications || 0)} / ${Number(metrics.approved_applications || 0)}`}
              valueStyle={{ color: '#d97706' }}
            />
          </Card>
        </Col>
      </Row>

      {/* Main Module Tabs + Body */}
      <Card style={{ borderRadius: 12 }}>
        <Tabs
          activeKey={activeTab}
          onChange={setActiveMenu}
          items={[
            { key: 'loans-list', label: 'List Loans (កម្ចី)' },
            {
              key: 'loan-applications',
              label: (
                <Badge count={Number(metrics.pending_applications || 0) + Number(metrics.approved_applications || 0)} size="small" offset={[8, 0]}>
                  <span>Applications</span>
                </Badge>
              ),
            },
            {
              key: 'missed-repayments',
              label: (
                <Badge count={Number(metrics.overdue_count || 0)} size="small" offset={[8, 0]}>
                  <span>Missed Repayments</span>
                </Badge>
              ),
            },
            { key: 'loan-borrowers', label: 'Borrowers' },
            { key: 'loan-products', label: 'Loan Products' },
            { key: 'loan-admin-fees', label: 'Admin Fees' },
            { key: 'loan-charges', label: 'Charges' },
            { key: 'loan-calculator', label: 'Calculator' },
            { key: 'loan-settings', label: 'Settings & Masters' },
          ].filter((item) => isLoanTabAllowed(item.key))}
        />
        {renderTabBody()}
      </Card>

      {/* ---------------- MODAL: NEW / EDIT APPLICATION OR QUICK DISBURSE ---------------- */}
      <Modal
        open={appModalOpen}
        onCancel={() => setAppModalOpen(false)}
        footer={null}
        width={980}
        destroyOnClose
        title={
          appMode === 'quick'
            ? 'Quick Loan Creation & Immediate Disbursement (បង្កើតកម្ចី និងទម្លាក់ទុនភ្លាមៗ)'
            : editingAppId
            ? 'Edit Loan Application'
            : 'New Loan Application (ពាក្យស្នើសុំខ្ចីប្រាក់)'
        }
      >
        <Form
          form={appForm}
          layout="vertical"
          onValuesChange={(_, all) => refreshAppPreview(all)}
          onFinish={handleSaveApplicationOrQuick}
        >
          <Row gutter={12}>
            <Col xs={24} sm={8}>
              <Form.Item name="borrower_id" label="Borrower" rules={[{ required: true }]}>
                <Select
                  showSearch
                  optionFilterProp="children"
                  placeholder="Select Borrower"
                  dropdownRender={(menu) => (
                    <>
                      {menu}
                      <Divider style={{ margin: '6px 0' }} />
                      <Button
                        type="link"
                        icon={<PlusOutlined />}
                        onClick={() => {
                          setEditingBorrower(null);
                          borrowerForm.resetFields();
                          borrowerForm.setFieldsValue({ gender: 'male', marital_status: 'single', unique_type_id: 1, status: 'active' });
                          setBorrowerModalOpen(true);
                        }}
                      >
                        Quick Add New Borrower
                      </Button>
                    </>
                  )}
                >
                  {(meta.borrowers || []).map((b) => (
                    <Option key={b.id} value={b.id}>
                      {b.code} - {b.first_name} {b.last_name} ({b.phone})
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="biller_id" label="Branch / Biller" rules={[{ required: true }]}>
                <Select>
                  {(meta.billers || []).map((b) => (
                    <Option key={b.id} value={b.id}>
                      {b.name || b.company}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="loan_product_id" label="Loan Product (Auto-fills Rules)">
                <Select allowClear onChange={handleSelectProductInApp} placeholder="Select Product">
                  {(meta.loan_products || []).map((p) => (
                    <Option key={p.id} value={p.id}>
                      {p.name} ({p.currency})
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item name="principal_amount" label="Principal Amount" rules={[{ required: true }]}>
                <InputNumber style={{ width: '100%' }} min={1} />
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item name="currency" label="Currency" rules={[{ required: true }]}>
                <Select>
                  <Option value="USD">USD ($)</Option>
                  <Option value="KHR">KHR (៛)</Option>
                  <Option value="BAHT">THB (฿)</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item name="interest_rate" label="Interest Rate (%)" rules={[{ required: true }]}>
                <InputNumber style={{ width: '100%' }} min={0} step={0.1} />
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item name="term" label="Term (Periods)" rules={[{ required: true }]}>
                <InputNumber style={{ width: '100%' }} min={1} max={360} />
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item name="frequency" label="Repayment Frequency" rules={[{ required: true }]}>
                <Select>
                  {(meta.frequencies || []).map((f) => (
                    <Option key={f.day} value={f.day}>
                      {f.description} ({f.day}d)
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item name="interest_method" label="Interest Method" rules={[{ required: true }]}>
                <Select>
                  {Object.entries(METHOD_LABELS).map(([k, lbl]) => (
                    <Option key={k} value={Number(k)}>
                      {lbl}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item name="interest_period" label="Interest Period" rules={[{ required: true }]}>
                <Select>
                  {(meta.interest_periods || []).map((p) => (
                    <Option key={p.id} value={p.id}>
                      {p.name} ({p.day}d)
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item name="first_payment_date" label="First Payment Date" rules={[{ required: true }]}>
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item name="borrower_type_id" label="Loan Purpose">
                <Select allowClear>
                  {(meta.borrower_types || []).map((bt) => (
                    <Option key={bt.id} value={bt.id}>
                      {bt.name}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item name="loan_officer_id" label="Credit Officer">
                <Select showSearch optionFilterProp="children">
                  {(meta.officers || []).map((u) => (
                    <Option key={u.id} value={u.id}>
                      {`${u.first_name || ''} ${u.last_name || ''}`.trim() || u.username}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item name="admin_fee" label="Admin Fee (e.g. 2% or 25)">
                <Input placeholder="0 or 2%" />
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item name="charge_ids" label="Origination Charges">
                <Select mode="multiple" allowClear placeholder="Select charges">
                  {(meta.charges || []).map((c) => (
                    <Option key={c.id} value={c.id}>
                      {c.name}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            {appMode === 'quick' && (
              <>
                <Col xs={12} sm={6}>
                  <Form.Item name="disbursement_date" label="Disbursement Date">
                    <Input type="date" />
                  </Form.Item>
                </Col>
                <Col xs={12} sm={6}>
                  <Form.Item name="paid_by" label="Disbursement Channel">
                    <Select>
                      <Option value="cash">Cash</Option>
                      <Option value="ABA">ABA Bank</Option>
                      <Option value="Wing">Wing</Option>
                      <Option value="bank">Bank Transfer</Option>
                    </Select>
                  </Form.Item>
                </Col>
              </>
            )}
            <Col xs={24}>
              <Form.Item name="note" label="Internal Notes">
                <Input.TextArea rows={2} placeholder="Collateral summary or underwriting remarks..." />
              </Form.Item>
            </Col>
          </Row>

          {/* Live Schedule Preview Strip */}
          {appPreviewRows.length > 0 && (
            <Alert
              type="info"
              style={{ marginBottom: 12 }}
              message={
                <Space wrap size={16}>
                  <span>
                    <b>Schedule Preview:</b> {appPreviewRows.length} installments
                  </span>
                  <span>
                    <b>1st Installment:</b> {fmtMoney(appPreviewRows[0]?.payment)} ({appPreviewRows[0]?.deadline})
                  </span>
                  <span>
                    <b>Total Interest:</b> {fmtMoney(appPreviewRows.reduce((s, r) => s + Number(r.interest), 0))}
                  </span>
                  <span>
                    <b>Admin Fee:</b> {fmtMoney(appCalcMeta.admin_fee_amount)}
                  </span>
                  <span>
                    <b>Net Disbursement:</b> {fmtMoney(appCalcMeta.net_disbursement)}
                  </span>
                </Space>
              }
            />
          )}

          {(appMode === 'application' || appMode === 'edit') && (
            <Form.Item
              name="status"
              label="Application Approval Status"
              initialValue="applied"
              extra="Applied requires Approve before Create Loan; Approved allows creating/disbursing the Loan immediately."
            >
              <Select>
                <Option value="applied">Applied (Pending Approval)</Option>
                <Option value="approved">Approved (Ready to Create Loan)</Option>
              </Select>
            </Form.Item>
          )}
          <div style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setAppModalOpen(false)}>Cancel</Button>
              <Button type="primary" htmlType="submit">
                {appMode === 'quick'
                  ? 'Create & Disburse Loan Now'
                  : appMode === 'pending_loan'
                  ? 'Create Loan (Pending Approval)'
                  : editingAppId
                  ? 'Update Application'
                  : 'Submit Application'}
              </Button>
            </Space>
          </div>
        </Form>
      </Modal>

      {/* ---------------- MODAL: DISBURSE APPLICATION ---------------- */}
      <Modal
        open={disburseModalOpen}
        onCancel={() => setDisburseModalOpen(false)}
        footer={null}
        title={`Disburse Loan — ${disburseTarget?.reference_no || ''}`}
      >
        <Form form={disburseForm} layout="vertical" onFinish={handleConfirmDisburse}>
          <Alert
            type="success"
            style={{ marginBottom: 12 }}
            message={`Borrower: ${disburseTarget?.borrower || ''} | Principal: ${fmtMoney(
              disburseTarget?.principal_amount,
              disburseTarget?.currency
            )} | Term: ${disburseTarget?.term} periods`}
          />
          <Form.Item name="disbursement_date" label="Disbursement Date" rules={[{ required: true }]}>
            <Input type="date" />
          </Form.Item>
          <Form.Item name="first_payment_date" label="First Repayment Date" rules={[{ required: true }]}>
            <Input type="date" />
          </Form.Item>
          <Form.Item name="paid_by" label="Disbursement Account / Method" rules={[{ required: true }]}>
            <Select>
              <Option value="cash">Cash</Option>
              <Option value="ABA">ABA Bank</Option>
              <Option value="Wing">Wing</Option>
              <Option value="bank">Bank Transfer</Option>
            </Select>
          </Form.Item>
          {meta.budgets?.length > 0 && (
            <Form.Item name="budget_id" label="Budget Source (Optional)">
              <Select allowClear>
                {meta.budgets.map((bg) => (
                  <Option key={bg.id} value={bg.id}>
                    {bg.reference} - {bg.title}
                  </Option>
                ))}
              </Select>
            </Form.Item>
          )}
          <Form.Item name="note" label="Disbursement Remark">
            <Input />
          </Form.Item>
          <div style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setDisburseModalOpen(false)}>Cancel</Button>
              <Button type="primary" htmlType="submit" icon={<ThunderboltOutlined />}>
                Confirm Disburse & Generate Schedule
              </Button>
            </Space>
          </div>
        </Form>
      </Modal>

      {/* ---------------- DRAWER: LOAN 360 DETAIL WORKSPACE (amy_moto view.php) ---------------- */}
      <Drawer
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        width={1160}
        title={
          detailData?.loan ? (
            <Space>
              <span>Loan {detailData.loan.reference_no}</span>
              {renderStatusTag(detailData.loan.status)}
              <Tag color="blue">{detailData.loan.borrower}</Tag>
            </Space>
          ) : (
            'Loan Details'
          )
        }
        extra={
          detailData?.loan && (
            <Space wrap>
              <Button
                size="small"
                icon={<PrinterOutlined />}
                onClick={() => printPaymentSchedule(detailData.loan, detailData.borrower, detailData.items)}
              >
                Print Schedule
              </Button>
              <Button
                size="small"
                icon={<FileTextOutlined />}
                onClick={() =>
                  printLoanAgreement(detailData.loan, detailData.borrower, detailData.collaterals, detailData.guarantors)
                }
              >
                Print Contract
              </Button>
              {(detailData.loan.status === 'pending' || detailData.loan.status === 'declined') && (
                <>
                  <Popconfirm
                    title="Approve & activate this loan now?"
                    onConfirm={() => handleApproveLoan(detailData.loan)}
                    okText="Approve & Activate"
                  >
                    <Button size="small" type="primary" icon={<CheckCircleOutlined />}>
                      Approve & Activate Loan
                    </Button>
                  </Popconfirm>
                  {detailData.loan.status === 'pending' && (
                    <>
                      <Button size="small" icon={<EditOutlined />} onClick={openEditScheduleModal}>
                        Edit Schedule
                      </Button>
                      <Button
                        size="small"
                        danger
                        icon={<CloseCircleOutlined />}
                        onClick={() => handleDeclineLoan(detailData.loan, false)}
                      >
                        Decline Loan
                      </Button>
                    </>
                  )}
                </>
              )}
              {detailData.loan.status === 'active' && (
                <>
                  <Button size="small" icon={<EditOutlined />} onClick={openEditScheduleModal}>
                    Edit Schedule
                  </Button>
                  <Button
                    size="small"
                    type="primary"
                    onClick={() => {
                      const openItems = (detailData.items || []).filter((i) => i.status !== 'paid');
                      const totalOpen = openItems.reduce((s, r) => s + Math.max(0, Number(r.payment) + Number(r.penalty) - Number(r.paid)), 0);
                      multiPayForm.setFieldsValue({ date: todayYMD(), paid_by: 'cash', total_amount: roundDec(totalOpen), note: '' });
                      setMultiPayOpen(true);
                    }}
                  >
                    Multi-Pay
                  </Button>
                  <Button
                    size="small"
                    danger
                    onClick={() => {
                      payoffForm.setFieldsValue({
                        date: todayYMD(),
                        paid_by: 'cash',
                        principal_amount: detailData.summary?.principal_balance || 0,
                        interest_amount: 0,
                        penalty_amount: 0,
                        fee_amount: 0,
                        note: '',
                      });
                      setPayoffOpen(true);
                    }}
                  >
                    Early Payoff
                  </Button>
                </>
              )}
            </Space>
          )
        }
      >
        {detailLoading || !detailData?.loan ? (
          <Card loading />
        ) : (
          <>
            {/* Summary Top Metric Strip */}
            <Row gutter={[12, 12]} style={{ marginBottom: 14 }}>
              <Col span={6}>
                <Card size="small">
                  <Statistic
                    title="Principal Amount"
                    value={detailData.summary.principal_amount}
                    precision={2}
                    prefix={detailData.loan.currency}
                  />
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small">
                  <Statistic
                    title="Principal Collected"
                    value={detailData.summary.principal_paid}
                    precision={2}
                    valueStyle={{ color: '#059669' }}
                  />
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small">
                  <Statistic
                    title="Remaining Principal"
                    value={detailData.summary.principal_balance}
                    precision={2}
                    valueStyle={{ color: '#2563eb' }}
                  />
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small">
                  <Statistic
                    title="Interest + Penalty Paid"
                    value={detailData.summary.interest_paid + detailData.summary.penalty_paid}
                    precision={2}
                  />
                </Card>
              </Col>
            </Row>

            <Tabs
              defaultActiveKey="repayments"
              items={[
                {
                  key: 'summary',
                  label: 'Summary & KYC',
                  children: (
                    <Row gutter={[16, 16]}>
                      <Col xs={24} md={12}>
                        <Card title="Borrower KYC Profile" size="small">
                          <Descriptions column={1} size="small" bordered>
                            <Descriptions.Item label="Code">{detailData.borrower?.code || '-'}</Descriptions.Item>
                            <Descriptions.Item label="Full Name">
                              {detailData.borrower ? `${detailData.borrower.first_name} ${detailData.borrower.last_name}` : detailData.loan.borrower}
                            </Descriptions.Item>
                            <Descriptions.Item label="Phone">{detailData.borrower?.phone || '-'}</Descriptions.Item>
                            <Descriptions.Item label="ID Number">
                              {detailData.borrower?.unique_no || '-'} ({detailData.borrower?.unique_type_name || 'ID'})
                            </Descriptions.Item>
                            <Descriptions.Item label="Gender / Marital">
                              {detailData.borrower?.gender || '-'} / {detailData.borrower?.marital_status || '-'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Working Status">{detailData.borrower?.working_status_name || '-'}</Descriptions.Item>
                            <Descriptions.Item label="Address">
                              {[
                                detailData.borrower?.home_no,
                                detailData.borrower?.street_no,
                                detailData.borrower?.village_name,
                                detailData.borrower?.commune_name,
                                detailData.borrower?.district_name,
                                detailData.borrower?.province_name,
                                detailData.borrower?.address,
                              ]
                                .filter(Boolean)
                                .join(', ') || '-'}
                            </Descriptions.Item>
                            {(detailData.borrower?.latitude || detailData.borrower?.longitude) && (
                              <Descriptions.Item label="GPS Coordinates">
                                {detailData.borrower.latitude}, {detailData.borrower.longitude}
                              </Descriptions.Item>
                            )}
                          </Descriptions>
                        </Card>
                      </Col>
                      <Col xs={24} md={12}>
                        <Card title="Loan Terms & Officers" size="small">
                          <Descriptions column={1} size="small" bordered>
                            <Descriptions.Item label="Loan Ref">{detailData.loan.reference_no}</Descriptions.Item>
                            <Descriptions.Item label="Product">{detailData.loan.product_name || 'Custom'}</Descriptions.Item>
                            <Descriptions.Item label="Interest Method">
                              <Tag color="red">{METHOD_LABELS[detailData.loan.interest_method] || detailData.loan.interest_method_name}</Tag>
                            </Descriptions.Item>
                            <Descriptions.Item label="Interest Rate / Period">
                              {detailData.loan.interest_rate}% / {detailData.loan.interest_period_name} (Insurance: {detailData.loan.insurance_rate || 0}%)
                            </Descriptions.Item>
                            <Descriptions.Item label="Term & Frequency">
                              {detailData.loan.term} periods · {detailData.loan.frequency_name || `${detailData.loan.frequency}d`}
                            </Descriptions.Item>
                            <Descriptions.Item label="Disbursed Date">{toYMD(detailData.loan.disbursed_at)}</Descriptions.Item>
                            <Descriptions.Item label="1st Payment Date">{toYMD(detailData.loan.payment_date)}</Descriptions.Item>
                            <Descriptions.Item label="Officer / Teller">
                              {detailData.loan.loan_officer_name || '-'} / {detailData.loan.teller_name || '-'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Loan Cycle">Cycle #{detailData.loan.cycle || 1}</Descriptions.Item>
                          </Descriptions>
                        </Card>
                      </Col>
                    </Row>
                  ),
                },
                {
                  key: 'repayments',
                  label: `Repayments Schedule (${detailData.items?.length || 0})`,
                  children: (
                    <>
                      {selectedScheduleIds.length > 0 && detailData.loan.status === 'active' && (
                        <Alert
                          style={{ marginBottom: 10 }}
                          type="info"
                          message={
                            <Space>
                              <span>{selectedScheduleIds.length} installment period(s) selected</span>
                              <Button
                                size="small"
                                type="primary"
                                onClick={() => {
                                  const sel = (detailData.items || []).filter((i) => selectedScheduleIds.includes(i.id));
                                  const sum = sel.reduce(
                                    (s, r) => s + Math.max(0, Number(r.payment) + Number(r.penalty) - Number(r.paid)),
                                    0
                                  );
                                  multiPayForm.setFieldsValue({ date: todayYMD(), paid_by: 'cash', total_amount: roundDec(sum), note: '' });
                                  setMultiPayOpen(true);
                                }}
                              >
                                Pay Selected Periods
                              </Button>
                            </Space>
                          }
                        />
                      )}
                      <Table
                        rowKey="id"
                        size="small"
                        pagination={false}
                        dataSource={detailData.items || []}
                        scroll={{ x: 900 }}
                        rowSelection={
                          detailData.loan.status === 'active'
                            ? {
                                selectedRowKeys: selectedScheduleIds,
                                onChange: setSelectedScheduleIds,
                                getCheckboxProps: (r) => ({ disabled: r.status === 'paid' }),
                              }
                            : undefined
                        }
                        onRow={(r) => {
                          const isOver = r.status !== 'paid' && Number(r.overdue_days) > 0;
                          const bg =
                            r.status === 'paid'
                              ? '#f0fdf4'
                              : r.status === 'partial'
                              ? '#fffbeb'
                              : isOver
                              ? '#fef2f2'
                              : undefined;
                          return { style: bg ? { background: bg } : undefined };
                        }}
                        columns={[
                          { title: '#', dataIndex: 'period', width: 45, align: 'center' },
                          {
                            title: 'Deadline',
                            render: (_, r) => (
                              <span>
                                {toYMD(r.deadline)}{' '}
                                {r.status !== 'paid' && Number(r.overdue_days) > 0 && (
                                  <Tag color="red" style={{ fontSize: 10 }}>
                                    +{r.overdue_days}d
                                  </Tag>
                                )}
                              </span>
                            ),
                          },
                          { title: 'Payment', align: 'right', render: (_, r) => <b>{fmtMoney(r.payment, detailData.loan.currency)}</b> },
                          { title: 'Interest', align: 'right', render: (_, r) => fmtMoney(r.interest, detailData.loan.currency) },
                          { title: 'Principal', align: 'right', render: (_, r) => fmtMoney(r.principal, detailData.loan.currency) },
                          { title: 'Penalty', align: 'right', render: (_, r) => <Text type="danger">{fmtMoney(r.penalty, detailData.loan.currency)}</Text> },
                          { title: 'Paid', align: 'right', render: (_, r) => <Text style={{ color: '#059669' }}>{fmtMoney(r.paid, detailData.loan.currency)}</Text> },
                          { title: 'Balance', align: 'right', render: (_, r) => fmtMoney(r.balance, detailData.loan.currency) },
                          { title: 'Status', dataIndex: 'status', render: renderStatusTag },
                          {
                            title: 'Action',
                            align: 'right',
                            render: (_, r) =>
                              r.status !== 'paid' && detailData.loan.status === 'active' ? (
                                <Button size="small" type="primary" onClick={() => openPayModal(r, detailData.loan.currency)}>
                                  Pay
                                </Button>
                              ) : r.payoff ? (
                                <Tag color="geekblue">Payoff</Tag>
                              ) : null,
                          },
                        ]}
                      />
                    </>
                  ),
                },
                {
                  key: 'transactions',
                  label: `Transactions & Receipts (${detailData.payments?.length || 0})`,
                  children: (
                    <Table
                      rowKey="id"
                      size="small"
                      pagination={false}
                      dataSource={detailData.payments || []}
                      columns={[
                        { title: 'Date', dataIndex: 'date', render: toYMD },
                        { title: 'Ref / Voucher', dataIndex: 'reference_no' },
                        {
                          title: 'Type',
                          dataIndex: 'type',
                          render: (tp) => <Tag color={tp === 'sent' ? 'orange' : 'green'}>{String(tp).toUpperCase()}</Tag>,
                        },
                        { title: 'Method', dataIndex: 'paid_by' },
                        { title: 'Principal', align: 'right', render: (_, r) => fmtMoney(r.amount, detailData.loan.currency) },
                        { title: 'Interest', align: 'right', render: (_, r) => fmtMoney(r.interest_paid, detailData.loan.currency) },
                        { title: 'Penalty', align: 'right', render: (_, r) => fmtMoney(r.penalty_paid, detailData.loan.currency) },
                        { title: 'Note', dataIndex: 'note' },
                        {
                          title: 'Actions',
                          align: 'right',
                          render: (_, r) => (
                            <Space size={4}>
                              {r.type === 'received' && (
                                <Button
                                  size="small"
                                  icon={<PrinterOutlined />}
                                  onClick={() => printOfficialReceipt(r, detailData.loan, detailData.borrower)}
                                >
                                  Receipt
                                </Button>
                              )}
                              <Popconfirm
                                title="Void & delete payment?"
                                onConfirm={async () => {
                                  await axios.delete(`/api/admin/loans/payments/${r.id}`);
                                  message.success('Payment voided');
                                  openLoanDetail(detailData.loan.id);
                                  fetchActiveViewData();
                                }}
                              >
                                <Button size="small" danger icon={<DeleteOutlined />} />
                              </Popconfirm>
                            </Space>
                          ),
                        },
                      ]}
                    />
                  ),
                },
                {
                  key: 'collaterals',
                  label: `Collaterals (${detailData.collaterals?.length || 0})`,
                  children: (
                    <>
                      {detailData.loan.application_id && (
                        <Button
                          type="primary"
                          size="small"
                          icon={<PlusOutlined />}
                          style={{ marginBottom: 10 }}
                          onClick={() => {
                            setEditingColl(null);
                            collForm.resetFields();
                            collForm.setFieldsValue({ application_id: detailData.loan.application_id, value: 0 });
                            setCollModalOpen(true);
                          }}
                        >
                          Add Collateral
                        </Button>
                      )}
                      <Table
                        rowKey="id"
                        size="small"
                        pagination={false}
                        dataSource={detailData.collaterals || []}
                        columns={[
                          { title: 'Asset Name', dataIndex: 'name', render: (v) => <b>{v}</b> },
                          { title: 'Model', dataIndex: 'model' },
                          { title: 'Serial / Plate No', dataIndex: 'serial_number' },
                          { title: 'Valuation', align: 'right', render: (_, r) => fmtMoney(r.value, detailData.loan.currency) },
                          { title: 'Description', dataIndex: 'description' },
                          {
                            title: 'Action',
                            align: 'right',
                            render: (_, r) => (
                              <Space size={4}>
                                <Button
                                  size="small"
                                  icon={<EditOutlined />}
                                  onClick={() => {
                                    setEditingColl(r);
                                    collForm.setFieldsValue(r);
                                    setCollModalOpen(true);
                                  }}
                                />
                                <Popconfirm
                                  title="Delete collateral?"
                                  onConfirm={async () => {
                                    await axios.delete(`/api/admin/loans/collaterals/${r.id}`);
                                    openLoanDetail(detailData.loan.id);
                                  }}
                                >
                                  <Button size="small" danger icon={<DeleteOutlined />} />
                                </Popconfirm>
                              </Space>
                            ),
                          },
                        ]}
                      />
                    </>
                  ),
                },
                {
                  key: 'guarantors',
                  label: `Guarantors (${detailData.guarantors?.length || 0})`,
                  children: (
                    <>
                      {detailData.loan.application_id && (
                        <Button
                          type="primary"
                          size="small"
                          icon={<PlusOutlined />}
                          style={{ marginBottom: 10 }}
                          onClick={() => {
                            setEditingGuar(null);
                            guarForm.resetFields();
                            guarForm.setFieldsValue({ application_id: detailData.loan.application_id, gender: 'male', unique_type_id: 1 });
                            setGuarModalOpen(true);
                          }}
                        >
                          Add Guarantor
                        </Button>
                      )}
                      <Table
                        rowKey="id"
                        size="small"
                        pagination={false}
                        dataSource={detailData.guarantors || []}
                        columns={[
                          { title: 'Full Name', render: (_, r) => <b>{`${r.first_name || ''} ${r.last_name || ''}`.trim()}</b> },
                          { title: 'Relationship', dataIndex: 'relationship' },
                          { title: 'Phone', dataIndex: 'phone' },
                          { title: 'ID Number', dataIndex: 'unique_no' },
                          { title: 'Address', dataIndex: 'address' },
                          {
                            title: 'Action',
                            align: 'right',
                            render: (_, r) => (
                              <Space size={4}>
                                <Button
                                  size="small"
                                  icon={<EditOutlined />}
                                  onClick={() => {
                                    setEditingGuar(r);
                                    guarForm.setFieldsValue(r);
                                    setGuarModalOpen(true);
                                  }}
                                />
                                <Popconfirm
                                  title="Remove guarantor?"
                                  onConfirm={async () => {
                                    await axios.delete(`/api/admin/loans/guarantors/${r.id}`);
                                    openLoanDetail(detailData.loan.id);
                                  }}
                                >
                                  <Button size="small" danger icon={<DeleteOutlined />} />
                                </Popconfirm>
                              </Space>
                            ),
                          },
                        ]}
                      />
                    </>
                  ),
                },
              ]}
            />
          </>
        )}
      </Drawer>

      {/* ---------------- MODAL: INSTALLMENT PAYMENT ---------------- */}
      <Modal
        open={payModalOpen}
        onCancel={() => setPayModalOpen(false)}
        footer={null}
        title={`Record Installment Payment — Period #${payTargetItem?.period || ''}`}
      >
        <Form form={payForm} layout="vertical" onFinish={handleSubmitPayment}>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="date" label="Payment Date" rules={[{ required: true }]}>
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="paid_by" label="Payment Channel" rules={[{ required: true }]}>
                <Select>
                  <Option value="cash">Cash</Option>
                  <Option value="ABA">ABA Bank</Option>
                  <Option value="Wing">Wing</Option>
                  <Option value="KHQR">KHQR</Option>
                  <Option value="bank">Bank Transfer</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="principal_paid" label="Principal Paid" rules={[{ required: true }]}>
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="interest_paid" label="Interest Paid" rules={[{ required: true }]}>
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="insurance_paid" label="Insurance">
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="penalty_paid" label="Penalty Paid">
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="fee_charge" label="Fee Charge">
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="payoff" valuePropName="checked">
                <Checkbox>Mark this period as Payoff-Settled</Checkbox>
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="note" label="Note">
                <Input />
              </Form.Item>
            </Col>
          </Row>
          <div style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setPayModalOpen(false)}>Cancel</Button>
              <Button type="primary" htmlType="submit">
                Submit Payment
              </Button>
            </Space>
          </div>
        </Form>
      </Modal>

      {/* ---------------- MODAL: MULTI-PERIOD LUMP SUM PAYMENT ---------------- */}
      <Modal open={multiPayOpen} onCancel={() => setMultiPayOpen(false)} footer={null} title="Multi-Period Repayment Allocation">
        <Form form={multiPayForm} layout="vertical" onFinish={handleMultiPaySubmit}>
          <Form.Item name="total_amount" label="Total Cash Received" rules={[{ required: true }]}>
            <InputNumber style={{ width: '100%' }} min={0.01} />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="date" label="Payment Date" rules={[{ required: true }]}>
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="paid_by" label="Channel" rules={[{ required: true }]}>
                <Select>
                  <Option value="cash">Cash</Option>
                  <Option value="ABA">ABA Bank</Option>
                  <Option value="KHQR">KHQR</Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="note" label="Note">
            <Input />
          </Form.Item>
          <Button type="primary" htmlType="submit" block>
            Allocate Payment Across Periods
          </Button>
        </Form>
      </Modal>

      {/* ---------------- MODAL: EARLY PAYOFF SETTLEMENT ---------------- */}
      <Modal open={payoffOpen} onCancel={() => setPayoffOpen(false)} footer={null} title="Early Loan Payoff Settlement">
        <Form form={payoffForm} layout="vertical" onFinish={handlePayoffSubmit}>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="date" label="Settlement Date" rules={[{ required: true }]}>
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="paid_by" label="Channel">
                <Select>
                  <Option value="cash">Cash</Option>
                  <Option value="ABA">ABA Bank</Option>
                  <Option value="bank">Bank Transfer</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="principal_amount" label="Remaining Principal" rules={[{ required: true }]}>
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="interest_amount" label="Settlement Interest">
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="penalty_amount" label="Penalty Paid">
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="fee_amount" label="Closure Fee">
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="note" label="Settlement Note">
                <Input />
              </Form.Item>
            </Col>
          </Row>
          <Button type="primary" danger htmlType="submit" block>
            Confirm Full Loan Payoff & Close Loan
          </Button>
        </Form>
      </Modal>

      {/* ---------------- MODAL: EDIT LOAN SCHEDULE ---------------- */}
      <Modal open={editSchedOpen} onCancel={() => setEditSchedOpen(false)} footer={null} width={860} title="Edit Loan Repayment Schedule">
        <Form form={editSchedForm} layout="vertical" onFinish={handleSaveEditedSchedule}>
          <Row gutter={12} align="bottom">
            <Col span={4}>
              <Form.Item name="term" label="Term">
                <InputNumber style={{ width: '100%' }} min={1} />
              </Form.Item>
            </Col>
            <Col span={4}>
              <Form.Item name="interest_rate" label="Rate (%)">
                <InputNumber style={{ width: '100%' }} min={0} step={0.1} />
              </Form.Item>
            </Col>
            <Col span={5}>
              <Form.Item name="interest_method" label="Method">
                <Select>
                  {Object.entries(METHOD_LABELS).map(([k, lbl]) => (
                    <Option key={k} value={Number(k)}>
                      {lbl}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={5}>
              <Form.Item name="payment_date" label="1st Pay Date">
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={6} style={{ marginBottom: 24 }}>
              <Button onClick={handleRecalcEditSchedule} block>
                Recalculate Schedule
              </Button>
            </Col>
          </Row>
          <Table
            rowKey="period"
            size="small"
            pagination={false}
            scroll={{ y: 280 }}
            dataSource={editSchedRows}
            columns={[
              { title: '#', dataIndex: 'period', width: 50 },
              {
                title: 'Deadline',
                dataIndex: 'deadline',
                render: (val, r, idx) =>
                  r.status === 'paid' ? (
                    toYMD(val)
                  ) : (
                    <Input
                      size="small"
                      type="date"
                      value={toYMD(val)}
                      onChange={(e) => {
                        const c = [...editSchedRows];
                        c[idx] = { ...c[idx], deadline: e.target.value };
                        setEditSchedRows(c);
                      }}
                    />
                  ),
              },
              {
                title: 'Interest',
                dataIndex: 'interest',
                render: (val, r, idx) =>
                  r.status === 'paid' ? (
                    val
                  ) : (
                    <InputNumber
                      size="small"
                      value={val}
                      onChange={(v) => {
                        const c = [...editSchedRows];
                        const intr = Number(v || 0);
                        c[idx] = { ...c[idx], interest: intr, payment: roundDec(Number(c[idx].principal || 0) + intr) };
                        setEditSchedRows(c);
                      }}
                    />
                  ),
              },
              {
                title: 'Principal',
                dataIndex: 'principal',
                render: (val, r, idx) =>
                  r.status === 'paid' ? (
                    val
                  ) : (
                    <InputNumber
                      size="small"
                      value={val}
                      onChange={(v) => {
                        const c = [...editSchedRows];
                        const prin = Number(v || 0);
                        c[idx] = { ...c[idx], principal: prin, payment: roundDec(prin + Number(c[idx].interest || 0)) };
                        setEditSchedRows(c);
                      }}
                    />
                  ),
              },
              { title: 'Payment', dataIndex: 'payment', align: 'right' },
              { title: 'Status', dataIndex: 'status', render: renderStatusTag },
            ]}
          />
          <div style={{ textAlign: 'right', marginTop: 14 }}>
            <Space>
              <Button onClick={() => setEditSchedOpen(false)}>Cancel</Button>
              <Button type="primary" htmlType="submit">
                Save Updated Schedule
              </Button>
            </Space>
          </div>
        </Form>
      </Modal>

      {/* ---------------- MODAL: COLLATERAL ---------------- */}
      <Modal
        open={collModalOpen}
        onCancel={() => setCollModalOpen(false)}
        footer={null}
        title={editingColl ? 'Edit Collateral' : 'Add Collateral'}
      >
        <Form
          form={collForm}
          layout="vertical"
          onFinish={async (vals) => {
            if (editingColl) await axios.put(`/api/admin/loans/collaterals/${editingColl.id}`, vals);
            else await axios.post('/api/admin/loans/collaterals', vals);
            message.success('Collateral saved');
            setCollModalOpen(false);
            if (detailData?.loan?.id) openLoanDetail(detailData.loan.id);
          }}
        >
          <Form.Item name="application_id" hidden>
            <Input />
          </Form.Item>
          <Form.Item name="name" label="Asset / Property Name" rules={[{ required: true }]}>
            <Input placeholder="e.g. Honda Dream 125cc / Land Title" />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="model" label="Model / Type">
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="serial_number" label="Serial / Plate / Title No">
                <Input />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="value" label="Appraised Value ($)">
            <InputNumber style={{ width: '100%' }} min={0} />
          </Form.Item>
          <Form.Item name="description" label="Notes / Condition">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Button type="primary" htmlType="submit" block>
            Save Collateral
          </Button>
        </Form>
      </Modal>

      {/* ---------------- MODAL: GUARANTOR ---------------- */}
      <Modal
        open={guarModalOpen}
        onCancel={() => setGuarModalOpen(false)}
        footer={null}
        title={editingGuar ? 'Edit Guarantor' : 'Add Guarantor'}
      >
        <Form
          form={guarForm}
          layout="vertical"
          onFinish={async (vals) => {
            if (editingGuar) await axios.put(`/api/admin/loans/guarantors/${editingGuar.id}`, vals);
            else await axios.post('/api/admin/loans/guarantors', vals);
            message.success('Guarantor saved');
            setGuarModalOpen(false);
            if (detailData?.loan?.id) openLoanDetail(detailData.loan.id);
          }}
        >
          <Form.Item name="application_id" hidden>
            <Input />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="first_name" label="First Name" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="last_name" label="Last Name" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="phone" label="Phone" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="relationship" label="Relationship">
                <Input placeholder="Spouse, Parent, Colleague..." />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="unique_type_id" label="ID Type">
                <Select>
                  {(meta.unique_types || []).map((u) => (
                    <Option key={u.id} value={u.id}>
                      {u.name}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="unique_no" label="National ID / Passport">
                <Input />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="address" label="Address">
            <Input />
          </Form.Item>
          <Button type="primary" htmlType="submit" block>
            Save Guarantor
          </Button>
        </Form>
      </Modal>

      {/* ---------------- MODAL: ADMIN FEE COLLECTION ---------------- */}
      <Modal open={adminFeePayOpen} onCancel={() => setAdminFeePayOpen(false)} footer={null} title="Collect Admin Fee Payment">
        <Form
          form={adminFeePayForm}
          layout="vertical"
          onFinish={async (vals) => {
            await axios.post(`/api/admin/loans/admin-fees/${adminFeeTarget.id}/pay`, vals);
            message.success('Admin fee payment collected');
            setAdminFeePayOpen(false);
            fetchActiveViewData();
          }}
        >
          <Form.Item name="amount" label="Payment Amount" rules={[{ required: true }]}>
            <InputNumber style={{ width: '100%' }} min={0.01} />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="date" label="Date" rules={[{ required: true }]}>
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="paid_by" label="Paid By">
                <Select>
                  <Option value="cash">Cash</Option>
                  <Option value="ABA">ABA Bank</Option>
                  <Option value="KHQR">KHQR</Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="note" label="Note">
            <Input />
          </Form.Item>
          <Button type="primary" htmlType="submit" block>
            Confirm Fee Payment
          </Button>
        </Form>
      </Modal>

      {/* ---------------- MODAL: BORROWER KYC ---------------- */}
      <Modal
        open={borrowerModalOpen}
        onCancel={() => setBorrowerModalOpen(false)}
        footer={null}
        width={760}
        title={editingBorrower ? 'Edit Borrower KYC' : 'Register New Borrower'}
      >
        <Form
          form={borrowerForm}
          layout="vertical"
          onFinish={async (vals) => {
            if (editingBorrower) {
              await axios.put(`/api/admin/loans/borrowers/${editingBorrower.id}`, vals);
              message.success('Borrower updated');
            } else {
              const res = await axios.post('/api/admin/loans/borrowers', vals);
              message.success('Borrower created');
              if (appModalOpen && res.data?.data?.id) {
                appForm.setFieldsValue({ borrower_id: res.data.data.id });
              }
            }
            setBorrowerModalOpen(false);
            fetchMeta();
            if (activeTab === 'loan-borrowers') fetchActiveViewData();
          }}
        >
          <Row gutter={12}>
            <Col span={8}>
              <Form.Item name="first_name" label="First Name" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="last_name" label="Last Name" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="phone" label="Phone Number" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="gender" label="Gender">
                <Select>
                  <Option value="male">Male</Option>
                  <Option value="female">Female</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="marital_status" label="Marital Status">
                <Select>
                  <Option value="single">Single</Option>
                  <Option value="married">Married</Option>
                  <Option value="divorced">Divorced</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="dob" label="Date of Birth">
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="working_status" label="Working Status">
                <Select allowClear>
                  {(meta.working_statuses || []).map((w) => (
                    <Option key={w.id} value={w.id}>
                      {w.name}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="unique_type_id" label="ID Type">
                <Select>
                  {(meta.unique_types || []).map((u) => (
                    <Option key={u.id} value={u.id}>
                      {u.name}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="unique_no" label="National ID / Passport No">
                <Input />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="email" label="Email">
                <Input />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="province_name" label="Province / City">
                <Input />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="district_name" label="District">
                <Input />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="commune_name" label="Commune">
                <Input />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="village_name" label="Village">
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="address" label="Full Address">
                <Input />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="latitude" label="GPS Latitude">
                <Input />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="longitude" label="GPS Longitude">
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="username" label="Portal Login Username (aura_users)">
                <Input placeholder="Optional — auto-generated from code/phone if empty" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="password" label={editingBorrower ? 'Reset Portal Password (optional)' : 'Portal Login Password (aura_users)'}>
                <Input.Password placeholder="Optional — defaults to Aura@123 for new borrowers" />
              </Form.Item>
            </Col>
          </Row>
          <Button type="primary" htmlType="submit" block>
            Save Borrower KYC & Login Account
          </Button>
        </Form>
      </Modal>

      {/* ---------------- MODAL: LOAN PRODUCT ---------------- */}
      <Modal
        open={prodModalOpen}
        onCancel={() => setProdModalOpen(false)}
        footer={null}
        width={780}
        title={editingProd ? 'Edit Loan Product' : 'Create Loan Product'}
      >
        <Form
          form={prodForm}
          layout="vertical"
          onFinish={async (vals) => {
            if (editingProd) await axios.put(`/api/admin/loans/products/${editingProd.id}`, vals);
            else await axios.post('/api/admin/loans/products', vals);
            message.success('Loan product saved');
            setProdModalOpen(false);
            fetchMeta();
          }}
        >
          <Row gutter={12}>
            <Col span={16}>
              <Form.Item name="name" label="Product Name" rules={[{ required: true }]}>
                <Input placeholder="e.g. Moto Installment 1.5%" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="currency" label="Currency" rules={[{ required: true }]}>
                <Select>
                  <Option value="USD">USD</Option>
                  <Option value="KHR">KHR</Option>
                  <Option value="BAHT">BAHT</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="principal_amount_min" label="Min Principal">
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="principal_amount_default" label="Default Principal">
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="principal_amount_max" label="Max Principal">
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="interest_rate_min" label="Min Rate (%)">
                <InputNumber style={{ width: '100%' }} min={0} step={0.1} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="interest_rate_default" label="Default Rate (%)">
                <InputNumber style={{ width: '100%' }} min={0} step={0.1} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="interest_rate_max" label="Max Rate (%)">
                <InputNumber style={{ width: '100%' }} min={0} step={0.1} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="term_default" label="Default Term">
                <InputNumber style={{ width: '100%' }} min={1} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="frequency" label="Frequency">
                <Select>
                  {(meta.frequencies || []).map((f) => (
                    <Option key={f.day} value={f.day}>
                      {f.description}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="interest_method" label="Interest Method">
                <Select>
                  {Object.entries(METHOD_LABELS).map(([k, lbl]) => (
                    <Option key={k} value={Number(k)}>
                      {lbl}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="interest_period" label="Interest Period">
                <Select>
                  {(meta.interest_periods || []).map((p) => (
                    <Option key={p.id} value={p.id}>
                      {p.name}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="grace_interest_charge" label="Grace Interest Periods">
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="late_repayment_penalty_period" label="Penalty Grace (Days)">
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="late_repayment_penalty_recurring" label="Recur Every (Days)">
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="late_repayment_penalty_calculate" label="Penalty Method">
                <Select>
                  {Object.entries(PENALTY_CALC_LABELS).map(([k, lbl]) => (
                    <Option key={k} value={Number(k)}>
                      {lbl}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="late_repayment_penalty_amount" label="Penalty Amount or %">
                <InputNumber style={{ width: '100%' }} min={0} step={0.1} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="charge_ids" label="Default Charges">
                <Select mode="multiple" allowClear>
                  {(meta.charges || []).map((c) => (
                    <Option key={c.id} value={c.id}>
                      {c.name}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
          </Row>
          <Button type="primary" htmlType="submit" block>
            Save Loan Product
          </Button>
        </Form>
      </Modal>

      {/* ---------------- MODAL: LOAN CHARGE ---------------- */}
      <Modal
        open={chargeModalOpen}
        onCancel={() => setChargeModalOpen(false)}
        footer={null}
        title={editingCharge ? 'Edit Charge Template' : 'Add Charge Template'}
      >
        <Form
          form={chargeForm}
          layout="vertical"
          onFinish={async (vals) => {
            if (editingCharge) await axios.put(`/api/admin/loans/charges/${editingCharge.id}`, vals);
            else await axios.post('/api/admin/loans/charges', vals);
            message.success('Charge saved');
            setChargeModalOpen(false);
            fetchMeta();
          }}
        >
          <Form.Item name="name" label="Charge Name" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="calculate" label="Calculation Formula" rules={[{ required: true }]}>
            <Select>
              <Option value={1}>% of Principal Amount</Option>
              <Option value={0}>Fixed Flat Amount</Option>
            </Select>
          </Form.Item>
          <Form.Item name="amount" label="Rate (%) or Flat Amount" rules={[{ required: true }]}>
            <InputNumber style={{ width: '100%' }} min={0} step={0.1} />
          </Form.Item>
          <Button type="primary" htmlType="submit" block>
            Save Charge Template
          </Button>
        </Form>
      </Modal>

      {/* ---------------- MODAL: MASTER LOOKUP ---------------- */}
      <Modal
        open={lookupModal.open}
        onCancel={() => setLookupModal({ ...lookupModal, open: false })}
        footer={null}
        title={lookupModal.item ? 'Edit Lookup Item' : 'Add Lookup Item'}
      >
        <Form
          form={lookupForm}
          layout="vertical"
          onFinish={async (vals) => {
            if (lookupModal.item) await axios.put(`/api/admin/loans/lookups/${lookupModal.kind}/${lookupModal.item.id}`, vals);
            else await axios.post(`/api/admin/loans/lookups/${lookupModal.kind}`, vals);
            message.success('Saved');
            setLookupModal({ ...lookupModal, open: false });
            fetchMeta();
          }}
        >
          <Form.Item name="name" label="Name" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          {lookupModal.kind === 'borrower_types' && (
            <Form.Item name="description" label="Description">
              <Input />
            </Form.Item>
          )}
          <Button type="primary" htmlType="submit" block>
            Save
          </Button>
        </Form>
      </Modal>
    </div>
  );
}

const ModuleWorkspace = () => {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const mod = (params.get('module') || '').toLowerCase();
  const menu = (params.get('menu') || '').toLowerCase();

  if (mod === 'loans' || mod === 'loan' || LOAN_MENU_KEYS.includes(menu)) {
    return <LoanManagementWorkspace />;
  }

  return <BpasUnifiedModuleWorkspace />;
};

export default ModuleWorkspace;
