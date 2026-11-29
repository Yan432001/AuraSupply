import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Collapse,
  Divider,
  Empty,
  Flex,
  Input,
  Segmented,
  Select,
  Space,
  Spin,
  Switch,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd';
import {
  CheckCircleFilled,
  CloseCircleFilled,
  CrownOutlined,
  DeleteOutlined,
  PercentageOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SaveOutlined,
  SearchOutlined,
  SettingOutlined,
  ShopOutlined,
  StopOutlined,
  ThunderboltOutlined,
  UndoOutlined,
  UserOutlined,
} from '@ant-design/icons';
import axios from 'axios';
import { useAdminTheme } from '../../hooks/useAdminTheme';
import { useAdminModules } from '../../hooks/useAdminModules';
import { useAuth } from '../../contexts/AuthContext';

const { Text, Title } = Typography;

/**
 * Canonical ERP Module Directory aligned with AuraSupply erpModules.js (40 Active Modules)
 */
export const ERP_MODULE_META = [
  // Operations
  { key: 'pos', label: 'POS Terminal & Cashier', labelKh: 'ប្រព័ន្ធលក់ POS & អ្នកគិតលុយ', section: 'Operations', color: '#2563eb', priority: 1 },
  { key: 'inventory', label: 'Inventory & Products', labelKh: 'ស្តុក និងផលិតផល', section: 'Operations', color: '#0ea5e9', priority: 2 },
  { key: 'sales', label: 'Sales & Quotations', labelKh: 'ការលក់ និងសម្រង់តម្លៃ', section: 'Operations', color: '#10b981', priority: 3 },
  { key: 'procurement', label: 'Procurement & Purchases', labelKh: 'ការទិញចូល និងផ្គត់ផ្គង់', section: 'Operations', color: '#f59e0b', priority: 4 },
  { key: 'store_sales', label: 'Store Sales', labelKh: 'ការលក់តាមសាខា', section: 'Operations', color: '#14b8a6', priority: 5 },
  { key: 'asset', label: 'Asset Management', labelKh: 'គ្រប់គ្រងទ្រព្យសកម្ម', section: 'Operations', color: '#6366f1', priority: 6 },
  { key: 'leasing', label: 'Leasing / Vehicles', labelKh: 'ជួលរថយន្ត / យានយន្ត', section: 'Operations', color: '#8b5cf6', priority: 7 },
  { key: 'repairs', label: 'Repairs & Maintenance', labelKh: 'ជួសជុល និងថែទាំ', section: 'Operations', color: '#ec4899', priority: 8 },

  // People & HR
  { key: 'crm', label: 'CRM & Customers', labelKh: 'អតិថិជន និង CRM', section: 'People & HR', color: '#06b6d4', priority: 9 },
  { key: 'people', label: 'People & Users', labelKh: 'បុគ្គលិក និងអ្នកប្រើប្រាស់', section: 'People & HR', color: '#3b82f6', priority: 10 },
  { key: 'hr', label: 'Human Resources (HR)', labelKh: 'ធនធានមនុស្ស', section: 'People & HR', color: '#6366f1', priority: 11 },
  { key: 'attendance', label: 'Attendance & Shifts', labelKh: 'វត្តមាន និងវេនធ្វើការ', section: 'People & HR', color: '#0891b2', priority: 12 },
  { key: 'payroll', label: 'Payroll & Salaries', labelKh: 'ប្រាក់បៀវត្សរ៍', section: 'People & HR', color: '#16a34a', priority: 13 },

  // Finance & Banking
  { key: 'accounting', label: 'Accounting & Ledgers', labelKh: 'គណនេយ្យ និងសៀវភៅបញ្ជី', section: 'Finance & Banking', color: '#059669', priority: 14 },
  { key: 'expenses', label: 'Expenses', labelKh: 'ចំណាយប្រតិបត្តិការ', section: 'Finance & Banking', color: '#ef4444', priority: 15 },
  { key: 'money_change', label: 'Money Exchange', labelKh: 'ប្តូរប្រាក់', section: 'Finance & Banking', color: '#10b981', priority: 16 },
  { key: 'tax', label: 'Tax & VAT', labelKh: 'ពន្ធដារ', section: 'Finance & Banking', color: '#d97706', priority: 17 },
  { key: 'commission', label: 'Commissions', labelKh: 'កម្រៃជើងសារ', section: 'Finance & Banking', color: '#f97316', priority: 18 },
  { key: 'loans', label: 'Loans & Microfinance', labelKh: 'កម្ចីឥណទាន', section: 'Finance & Banking', color: '#0d9488', priority: 19 },
  { key: 'pawns', label: 'Pawns', labelKh: 'បញ្ចាំ', section: 'Finance & Banking', color: '#ca8a04', priority: 20 },
  { key: 'savings', label: 'Savings', labelKh: 'សន្សំ', section: 'Finance & Banking', color: '#16a34a', priority: 21 },
  { key: 'installments', label: 'Installments', labelKh: 'បង់រំលស់', section: 'Finance & Banking', color: '#7c3aed', priority: 22 },
  { key: 'property', label: 'Property & Real Estate', labelKh: 'អចលនទ្រព្យ', section: 'Finance & Banking', color: '#0284c7', priority: 23 },

  // Logistics & Projects
  { key: 'concretes', label: 'Concretes & Batching', labelKh: 'បេតុងលាយស្រេច', section: 'Logistics & Projects', color: '#64748b', priority: 24 },
  { key: 'truckings', label: 'Truckings & Fleet', labelKh: 'ដឹកជញ្ជូន និងរថយន្តធំ', section: 'Logistics & Projects', color: '#475569', priority: 25 },
  { key: 'clearances', label: 'Customs Clearances', labelKh: 'សេវាគយ និងនាំចូល', section: 'Logistics & Projects', color: '#0f766e', priority: 26 },
  { key: 'projects', label: 'Projects & Tasks', labelKh: 'គម្រោងការងារ', section: 'Logistics & Projects', color: '#4f46e5', priority: 27 },
  { key: 'workorder', label: 'Work Orders / Manufacturing', labelKh: 'ផលិតកម្ម និងបញ្ជាការងារ', section: 'Logistics & Projects', color: '#7c3aed', priority: 28 },

  // Specialty & Industry
  { key: 'clinic', label: 'Clinic & Healthcare', labelKh: 'គ្លីនិក និងសុខាភិបាល', section: 'Specialty & Industry', color: '#e11d48', priority: 29 },
  { key: 'schools', label: 'Schools & Academy', labelKh: 'សាលារៀន', section: 'Specialty & Industry', color: '#2563eb', priority: 30 },
  { key: 'rooms', label: 'Hotel & Rooms', labelKh: 'សណ្ឋាគារ និងបន្ទប់ជួល', section: 'Specialty & Industry', color: '#9333ea', priority: 31 },
  { key: 'tickets', label: 'Express Tickets', labelKh: 'សំបុត្រដឹកជញ្ជូន', section: 'Specialty & Industry', color: '#ea580c', priority: 32 },
  { key: 'gym', label: 'Gym & Fitness', labelKh: 'ក្លឹបហាត់ប្រាណ', section: 'Specialty & Industry', color: '#dc2626', priority: 33 },

  // Administration & Web
  { key: 'companies', label: 'Companies & Stores', labelKh: 'ក្រុមហ៊ុន និងសាខា', section: 'Administration & Web', color: '#0284c7', priority: 34 },
  { key: 'calendar', label: 'Calendar & Events', labelKh: 'ប្រតិទិន និងព្រឹត្តិការណ៍', section: 'Administration & Web', color: '#0ea5e9', priority: 35 },
  { key: 'front-end', label: 'Website & Storefront', labelKh: 'គេហទំព័រលក់អនឡាញ', section: 'Administration & Web', color: '#10b981', priority: 36 },
  { key: 'emenu', label: 'eMenu (QR Ordering)', labelKh: 'ម៉ឺនុយឌីជីថល eMenu', section: 'Administration & Web', color: '#f97316', priority: 37 },
  { key: 'telegram', label: 'Telegram Mini App', labelKh: 'កម្មវិធី Telegram Mini App', section: 'Administration & Web', color: '#0284c7', priority: 38 },
  { key: 'reports', label: 'Reports & Analytics', labelKh: 'របាយការណ៍ និងស្ថិតិ', section: 'Administration & Web', color: '#7c3aed', priority: 39 },
  { key: 'settings', label: 'System & Security Settings', labelKh: 'ការកំណត់ប្រព័ន្ធ', section: 'Administration & Web', color: '#475569', priority: 40 },
];

export const ERP_MODULE_META_MAP = Object.fromEntries(ERP_MODULE_META.map((m) => [m.key, m]));

/**
 * High-priority POS & Cashier Operational Controls surfaced right at the top
 * Matches AURA_v1 cashier restrictions (cancel product, void bill, product/order discount, edit price, etc.)
 */
export const CASHIER_QUICK_CONTROLS = [
  {
    key: 'pos-index',
    title: 'Access POS Terminal',
    kh: 'ចូលប្រើប្រាស់ផ្ទាំង POS',
    tag: 'CORE',
    color: '#2563eb',
  },
  {
    key: 'pos-checkout',
    title: 'Checkout & Print Receipt',
    kh: 'ទូទាត់ប្រាក់ និងព្រីនវិក្កយបត្រ',
    tag: 'CORE',
    color: '#16a34a',
  },
  {
    key: 'pos-cancel_item',
    title: 'Cancel / Remove Product',
    kh: 'លុប/Cancel ផលិតផលចេញពីកន្ត្រក',
    tag: 'CRITICAL',
    color: '#dc2626',
  },
  {
    key: 'pos-void',
    title: 'Void / Clear Entire Bill',
    kh: 'លុបវិក្កយបត្រទាំងមូល (Void F8)',
    tag: 'CRITICAL',
    color: '#dc2626',
  },
  {
    key: 'pos-product_discount',
    title: 'Product Item Discount',
    kh: 'បញ្ចុះតម្លៃលើផលិតផលនីមួយៗ',
    tag: 'DISCOUNT',
    color: '#d97706',
  },
  {
    key: 'pos-order_discount',
    title: 'Order Total Discount',
    kh: 'បញ្ចុះតម្លៃលើវិក្កយបត្រសរុប',
    tag: 'DISCOUNT',
    color: '#d97706',
  },
  {
    key: 'pos-change_price',
    title: 'Edit Product Unit Price',
    kh: 'កែប្រែតម្លៃផលិតផលក្នុង POS',
    tag: 'PRICE',
    color: '#7c3aed',
  },
  {
    key: 'pos-order_tax',
    title: 'Edit Order Tax',
    kh: 'កែប្រែពន្ធលើវិក្កយបត្រ',
    tag: 'BILL',
    color: '#0284c7',
  },
  {
    key: 'pos-shipping',
    title: 'Edit Shipping / Delivery Fee',
    kh: 'កែប្រែថ្លៃដឹកជញ្ជូន',
    tag: 'BILL',
    color: '#0284c7',
  },
  {
    key: 'pos-hold',
    title: 'Hold / Save Table Bill',
    kh: 'ផ្អាក/រក្សាទុកវិក្កយបត្រ (Hold F7)',
    tag: 'TABLE',
    color: '#0891b2',
  },
  {
    key: 'pos-delete_suspended',
    title: 'Delete Held / Suspended Bill',
    kh: 'លុបវិក្កយបត្រដែលបាន Hold',
    tag: 'CRITICAL',
    color: '#dc2626',
  },
  {
    key: 'pos-close_table',
    title: 'Close / Release Table',
    kh: 'បិទ ឬ Release តុ/បន្ទប់',
    tag: 'TABLE',
    color: '#0891b2',
  },
  {
    key: 'pos-print_bill',
    title: 'Print Pre-Check Bill',
    kh: 'ព្រីនវិក្កយបត្រមុនគិតលុយ (Bill F6)',
    tag: 'BILL',
    color: '#4f46e5',
  },
  {
    key: 'pos-close_register',
    title: 'Close Cash Register (Shift)',
    kh: 'បិទវេន Cash Register',
    tag: 'SHIFT',
    color: '#ea580c',
  },
  {
    key: 'pos-view_today_sales',
    title: 'View Today Sales Summary',
    kh: 'មើលរបាយការណ៍លក់ប្រចាំថ្ងៃ',
    tag: 'REPORT',
    color: '#059669',
  },
  {
    key: 'pos-view_profit',
    title: 'View Today Profit & Margin',
    kh: 'មើលប្រាក់ចំណេញក្នុង POS',
    tag: 'SENSITIVE',
    color: '#9333ea',
  },
  {
    key: 'pos-add_expense',
    title: 'Add Cash Drawer Expense',
    kh: 'បន្ថែមចំណាយក្នុង POS',
    tag: 'SHIFT',
    color: '#ea580c',
  },
  {
    key: 'products-cost',
    title: 'View Product Cost Price',
    kh: 'មើលថ្លៃដើមផលិតផល (Cost)',
    tag: 'SENSITIVE',
    color: '#9333ea',
  },
];

const CASHIER_PRESETS = [
  {
    id: 'cashier_strict',
    label: 'Cashier Strict (No Cancel / No Discount)',
    color: '#dc2626',
    overrides: {
      'pos-index': 'allow',
      'pos-checkout': 'allow',
      'pos-hold': 'allow',
      'pos-print_bill': 'allow',
      'pos-view_today_sales': 'allow',
      'pos-cancel_item': 'deny',
      'pos-void': 'deny',
      'pos-delete_suspended': 'deny',
      'pos-product_discount': 'deny',
      'pos-order_discount': 'deny',
      'pos-change_price': 'deny',
      'pos-close_register': 'deny',
      'pos-view_profit': 'deny',
      'pos-add_expense': 'deny',
      'products-cost': 'deny',
    },
  },
  {
    id: 'cashier_discount_no_cancel',
    label: 'Cashier + Discount (No Cancel)',
    color: '#d97706',
    overrides: {
      'pos-index': 'allow',
      'pos-checkout': 'allow',
      'pos-hold': 'allow',
      'pos-print_bill': 'allow',
      'pos-view_today_sales': 'allow',
      'pos-product_discount': 'allow',
      'pos-order_discount': 'allow',
      'pos-cancel_item': 'deny',
      'pos-void': 'deny',
      'pos-delete_suspended': 'deny',
      'pos-change_price': 'deny',
      'pos-view_profit': 'deny',
      'products-cost': 'deny',
    },
  },
  {
    id: 'cashier_cancel_no_discount',
    label: 'Cashier + Cancel (No Discount)',
    color: '#2563eb',
    overrides: {
      'pos-index': 'allow',
      'pos-checkout': 'allow',
      'pos-hold': 'allow',
      'pos-print_bill': 'allow',
      'pos-view_today_sales': 'allow',
      'pos-cancel_item': 'allow',
      'pos-void': 'allow',
      'pos-product_discount': 'deny',
      'pos-order_discount': 'deny',
      'pos-change_price': 'deny',
      'pos-view_profit': 'deny',
      'products-cost': 'deny',
    },
  },
  {
    id: 'cashier_senior',
    label: 'Senior Cashier (Cancel + Discount + Close Shift)',
    color: '#16a34a',
    overrides: {
      'pos-index': 'allow',
      'pos-checkout': 'allow',
      'pos-hold': 'allow',
      'pos-print_bill': 'allow',
      'pos-view_today_sales': 'allow',
      'pos-cancel_item': 'allow',
      'pos-void': 'allow',
      'pos-delete_suspended': 'allow',
      'pos-close_table': 'allow',
      'pos-product_discount': 'allow',
      'pos-order_discount': 'allow',
      'pos-change_price': 'allow',
      'pos-close_register': 'allow',
      'pos-add_expense': 'allow',
      'pos-view_profit': 'deny',
      'products-cost': 'deny',
    },
  },
];

// Hide raw legacy alias duplicates from the expanded module list (backend syncs them automatically)
const HIDDEN_ALIAS_KEYS = new Set(['remove_item', 'edit_price', 'close_table', 'pos_settings', 'list_printers']);

export default function UserPermissionMatrixEditor({
  userId,
  catalog: externalCatalog = null,
  compact = false,
  onSaved = null,
  onCancel = null,
}) {
  const adminTheme = useAdminTheme();
  const { isModuleOpen } = useAdminModules() || {};
  const { user: currentLoggedUser, refreshUserPermissions } = useAuth() || {};

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [catalog, setCatalog] = useState(externalCatalog || []);
  const [matrixData, setMatrixData] = useState(null);
  const [overridesMap, setOverridesMap] = useState({});
  const [initialOverridesJson, setInitialOverridesJson] = useState('{}');

  // Filters
  const [searchText, setSearchText] = useState('');
  const [selectedModule, setSelectedModule] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [onlyActiveModules, setOnlyActiveModules] = useState(true);
  const [expandedModules, setExpandedModules] = useState(['pos', 'inventory', 'sales']);

  const getAuthHeader = useCallback(() => {
    const token = localStorage.getItem('aura_admin_token') || localStorage.getItem('token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, []);

  const loadData = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const requests = [
        axios.get(`/api/admin/access/users/${userId}/matrix`, { headers: getAuthHeader() }),
      ];
      if (!externalCatalog || externalCatalog.length === 0) {
        requests.push(
          axios.get('/api/admin/access/permission-keys', { headers: getAuthHeader() })
        );
      }

      const [matrixRes, catRes] = await Promise.all(requests);
      if (matrixRes.data?.success && matrixRes.data?.data) {
        const m = matrixRes.data.data;
        setMatrixData(m);
        const cleanOverrides = {};
        for (const [k, eff] of Object.entries(m.overridesMap || {})) {
          if (!HIDDEN_ALIAS_KEYS.has(k) && (eff === 'allow' || eff === 'deny')) {
            cleanOverrides[k] = eff;
          }
        }
        setOverridesMap(cleanOverrides);
        setInitialOverridesJson(JSON.stringify(cleanOverrides));
      }
      if (catRes?.data?.success) {
        const keysList = catRes.data.data?.keys || catRes.data.data?.catalog || [];
        setCatalog(keysList);
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to load user permission matrix');
    } finally {
      setLoading(false);
    }
  }, [userId, externalCatalog, getAuthHeader]);

  useEffect(() => {
    if (externalCatalog && externalCatalog.length > 0) {
      setCatalog(externalCatalog);
    }
  }, [externalCatalog]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const groupPermSet = useMemo(
    () => new Set(matrixData?.groupPermissions || []),
    [matrixData]
  );

  const isOwnerTarget = Boolean(matrixData?.isOwner);

  const getEffectiveState = useCallback((permKey) => {
    if (isOwnerTarget) {
      return { effective: true, source: 'owner', override: 'inherit', roleAllowed: true };
    }
    const roleAllowed = groupPermSet.has(permKey);
    const ov = overridesMap[permKey];
    if (ov === 'deny') {
      return { effective: false, source: 'deny', override: 'deny', roleAllowed };
    }
    if (ov === 'allow') {
      return { effective: true, source: 'allow', override: 'allow', roleAllowed };
    }
    return { effective: roleAllowed, source: 'inherit', override: 'inherit', roleAllowed };
  }, [isOwnerTarget, groupPermSet, overridesMap]);

  const setKeyOverride = useCallback((permKey, effect) => {
    if (isOwnerTarget) return;
    setOverridesMap((prev) => {
      const next = { ...prev };
      if (!effect || effect === 'inherit') {
        delete next[permKey];
      } else {
        next[permKey] = effect;
      }
      return next;
    });
  }, [isOwnerTarget]);

  const applyModuleBulk = useCallback((keysInMod, effect) => {
    if (isOwnerTarget) return;
    setOverridesMap((prev) => {
      const next = { ...prev };
      for (const item of keysInMod) {
        if (!effect || effect === 'inherit') {
          delete next[item.permission_key];
        } else {
          next[item.permission_key] = effect;
        }
      }
      return next;
    });
  }, [isOwnerTarget]);

  const applyPreset = (preset) => {
    if (isOwnerTarget) return;
    setOverridesMap((prev) => ({
      ...prev,
      ...preset.overrides,
    }));
    message.info(`Applied preset: ${preset.label} (Click Save to commit)`);
  };

  const resetAllOverrides = () => {
    if (isOwnerTarget) return;
    setOverridesMap({});
    message.info('Reset all per-user overrides to Role Defaults (Click Save to commit)');
  };

  const handleSave = async () => {
    if (!userId || isOwnerTarget) return;
    setSaving(true);
    try {
      const overridesArr = Object.entries(overridesMap).map(([permission_key, effect]) => ({
        permission_key,
        effect,
      }));
      const res = await axios.put(
        `/api/admin/access/users/${userId}/overrides`,
        { overrides: overridesArr },
        { headers: getAuthHeader() }
      );
      if (res.data?.success) {
        const updated = res.data.data;
        setMatrixData(updated);
        const cleanOverrides = {};
        for (const [k, eff] of Object.entries(updated?.overridesMap || {})) {
          if (!HIDDEN_ALIAS_KEYS.has(k) && (eff === 'allow' || eff === 'deny')) {
            cleanOverrides[k] = eff;
          }
        }
        setOverridesMap(cleanOverrides);
        setInitialOverridesJson(JSON.stringify(cleanOverrides));
        message.success(`រក្សាទុកសិទ្ធិសម្រាប់ @${matrixData?.user?.username || userId} បានជោគជ័យ!`);

        // Immediately sync session if admin edited their own permissions
        if (currentLoggedUser && Number(currentLoggedUser.id) === Number(userId) && refreshUserPermissions) {
          refreshUserPermissions();
        }
        if (onSaved) onSaved(updated);
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to save user permissions');
    } finally {
      setSaving(false);
    }
  };

  // Group catalog keys by canonical ERP module
  const groupedModules = useMemo(() => {
    const map = new Map();
    for (const item of catalog || []) {
      if (!item?.permission_key || HIDDEN_ALIAS_KEYS.has(item.permission_key)) continue;
      const modKey = item.erp_module || item.module || 'settings';
      if (!map.has(modKey)) {
        const meta = ERP_MODULE_META_MAP[modKey] || {
          key: modKey,
          label: modKey.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
          labelKh: '',
          section: 'Other Modules',
          color: '#64748b',
          priority: 99,
        };
        const moduleEnabled = isModuleOpen
          ? (modKey === 'settings' || modKey === 'reports' || modKey === 'people' || isModuleOpen(modKey))
          : (item.is_module_enabled !== false);
        map.set(modKey, {
          ...meta,
          isEnabled: Boolean(moduleEnabled),
          keys: [],
        });
      }
      map.get(modKey).keys.push(item);
    }

    return Array.from(map.values()).sort((a, b) => (a.priority || 99) - (b.priority || 99));
  }, [catalog, isModuleOpen]);

  // Apply UI filters
  const filteredModules = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return groupedModules
      .filter((mod) => {
        if (onlyActiveModules && !mod.isEnabled) return false;
        if (selectedModule !== 'all' && mod.key !== selectedModule) return false;
        return true;
      })
      .map((mod) => {
        const matchingKeys = mod.keys.filter((k) => {
          const st = getEffectiveState(k.permission_key);
          if (statusFilter === 'overridden' && st.override === 'inherit') return false;
          if (statusFilter === 'allowed' && !st.effective) return false;
          if (statusFilter === 'denied' && st.effective) return false;
          if (q) {
            const hay = `${k.permission_key} ${k.label || ''} ${mod.label} ${mod.labelKh || ''}`.toLowerCase();
            return hay.includes(q);
          }
          return true;
        });
        return { ...mod, keys: matchingKeys };
      })
      .filter((mod) => mod.keys.length > 0);
  }, [groupedModules, onlyActiveModules, selectedModule, statusFilter, searchText, getEffectiveState]);

  const stats = useMemo(() => {
    let allowOverrides = 0;
    let denyOverrides = 0;
    let totalEffective = 0;
    let totalVisibleKeys = 0;
    for (const mod of groupedModules) {
      if (onlyActiveModules && !mod.isEnabled) continue;
      for (const k of mod.keys) {
        totalVisibleKeys++;
        const st = getEffectiveState(k.permission_key);
        if (st.effective) totalEffective++;
        if (st.override === 'allow') allowOverrides++;
        if (st.override === 'deny') denyOverrides++;
      }
    }
    return {
      allowOverrides,
      denyOverrides,
      totalOverrides: allowOverrides + denyOverrides,
      totalEffective,
      totalVisibleKeys,
    };
  }, [groupedModules, onlyActiveModules, getEffectiveState]);

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(overridesMap) !== initialOverridesJson,
    [overridesMap, initialOverridesJson]
  );

  if (loading && !matrixData) {
    return (
      <div style={{ padding: 48, textAlign: 'center' }}>
        <Spin size="large" />
        <div style={{ marginTop: 12, color: adminTheme.subtext }}>
          Loading per-user permission matrix...
        </div>
      </div>
    );
  }

  if (!matrixData) {
    return <Empty description="Select a user to configure their individual Permission Matrix" />;
  }

  const targetUser = matrixData.user;

  return (
    <Space direction="vertical" size={14} style={{ width: '100%' }}>
      {/* 1. Target User Banner & Save Toolbar */}
      <Card
        size="small"
        style={{
          borderRadius: 12,
          border: `1px solid ${adminTheme.border}`,
          background: adminTheme.isDark ? 'rgba(30,41,59,0.7)' : '#f8fafc',
        }}
        styles={{ body: { padding: '12px 16px' } }}
      >
        <Flex justify="space-between" align="center" wrap="wrap" gap={12}>
          <Space size={10} wrap>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: isOwnerTarget ? '#f3e8ff' : '#dbeafe',
                color: isOwnerTarget ? '#7c3aed' : '#2563eb',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 18,
              }}
            >
              {isOwnerTarget ? <CrownOutlined /> : <UserOutlined />}
            </div>
            <div>
              <Space size={6} wrap>
                <Text strong style={{ fontSize: 15, color: adminTheme.text }}>
                  {targetUser.name}
                </Text>
                <Tag color="blue" style={{ margin: 0, borderRadius: 6 }}>
                  @{targetUser.username}
                </Tag>
                <Tag color={isOwnerTarget ? 'purple' : 'gold'} style={{ margin: 0, borderRadius: 6, fontWeight: 700 }}>
                  Role: {targetUser.group_name?.toUpperCase()}
                </Tag>
              </Space>
              <div style={{ fontSize: 12, color: adminTheme.subtext, marginTop: 2 }}>
                Effective Allowed: <strong style={{ color: '#16a34a' }}>{stats.totalEffective}</strong> / {stats.totalVisibleKeys} keys
                {' · '}
                Custom Allow: <strong style={{ color: '#2563eb' }}>{stats.allowOverrides}</strong>
                {' · '}
                Custom Deny: <strong style={{ color: '#dc2626' }}>{stats.denyOverrides}</strong>
              </div>
            </div>
          </Space>

          <Space wrap>
            {hasUnsavedChanges && (
              <Tag color="warning" style={{ fontWeight: 600, borderRadius: 6 }}>
                Unsaved Changes
              </Tag>
            )}
            <Button
              size="small"
              icon={<ReloadOutlined />}
              onClick={loadData}
              loading={loading}
              style={{ borderRadius: 8 }}
            >
              Reload
            </Button>
            {!isOwnerTarget && (
              <>
                <Button
                  size="small"
                  icon={<UndoOutlined />}
                  onClick={resetAllOverrides}
                  disabled={stats.totalOverrides === 0}
                  style={{ borderRadius: 8 }}
                >
                  Reset to Role Default
                </Button>
                <Button
                  type="primary"
                  icon={<SaveOutlined />}
                  onClick={handleSave}
                  loading={saving}
                  style={{
                    borderRadius: 8,
                    background: hasUnsavedChanges ? '#2563eb' : '#16a34a',
                    borderColor: hasUnsavedChanges ? '#2563eb' : '#16a34a',
                    fontWeight: 600,
                  }}
                >
                  Save User Matrix
                </Button>
              </>
            )}
            {onCancel && (
              <Button size="small" onClick={onCancel} style={{ borderRadius: 8 }}>
                Close
              </Button>
            )}
          </Space>
        </Flex>
      </Card>

      {isOwnerTarget && (
        <Alert
          type="info"
          showIcon
          icon={<CrownOutlined />}
          style={{ borderRadius: 10 }}
          message="Root Owner Account — Unrestricted Access"
          description="Owner accounts (Level 1) always bypass all permission checks across every ERP module and POS action."
        />
      )}

      {/* 2. POS & Cashier Granular Controls Panel (Highlight Card) */}
      <Card
        size="small"
        style={{
          borderRadius: 12,
          border: '1px solid #bfdbfe',
          background: adminTheme.isDark ? 'rgba(30, 58, 138, 0.16)' : '#eff6ff',
        }}
        styles={{ body: { padding: compact ? 12 : 16 } }}
      >
        <Flex justify="space-between" align="center" wrap="wrap" gap={10} style={{ marginBottom: 12 }}>
          <div>
            <Space size={6}>
              <ShopOutlined style={{ color: '#2563eb', fontSize: 16 }} />
              <Text strong style={{ fontSize: 14, color: adminTheme.text }}>
                POS &amp; Cashier Operational Controls (ការគ្រប់គ្រងសិទ្ធិលម្អិតសម្រាប់ User ក្នុង POS)
              </Text>
            </Space>
            <div style={{ fontSize: 11.5, color: adminTheme.subtext, marginTop: 2 }}>
              គ្រប់គ្រងសិទ្ធិដាច់ដោយឡែកសម្រាប់ User ម្នាក់ៗ — ឧ. Cashier A អាច Discount តែមិនអាច Cancel Product / Cashier B អាច Cancel តែមិនអាច Discount (Deny ឈ្នះលើ Role ជានិច្ច)
            </div>
          </div>

          {!isOwnerTarget && (
            <Space size={6} wrap>
              <Text style={{ fontSize: 11.5, color: adminTheme.subtext, fontWeight: 600 }}>
                <ThunderboltOutlined /> Presets:
              </Text>
              {CASHIER_PRESETS.map((preset) => (
                <Button
                  key={preset.id}
                  size="small"
                  onClick={() => applyPreset(preset)}
                  style={{
                    borderRadius: 6,
                    fontSize: 11,
                    borderColor: `${preset.color}55`,
                    color: preset.color,
                    fontWeight: 600,
                  }}
                >
                  {preset.label}
                </Button>
              ))}
            </Space>
          )}
        </Flex>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: compact ? 'repeat(auto-fill, minmax(260px, 1fr))' : 'repeat(auto-fill, minmax(290px, 1fr))',
            gap: 8,
          }}
        >
          {CASHIER_QUICK_CONTROLS.map((ctrl) => {
            const st = getEffectiveState(ctrl.key);
            const borderCol =
              st.override === 'deny'
                ? '#fca5a5'
                : st.override === 'allow'
                ? '#86efac'
                : adminTheme.border;
            const bgCol =
              st.override === 'deny'
                ? (adminTheme.isDark ? 'rgba(220,38,38,0.12)' : '#fef2f2')
                : st.override === 'allow'
                ? (adminTheme.isDark ? 'rgba(22,163,74,0.12)' : '#f0fdf4')
                : adminTheme.card;

            return (
              <div
                key={ctrl.key}
                style={{
                  border: `1px solid ${borderCol}`,
                  background: bgCol,
                  borderRadius: 10,
                  padding: '8px 10px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 6,
                }}
              >
                <Flex justify="space-between" align="flex-start" gap={6}>
                  <div style={{ minWidth: 0 }}>
                    <Flex align="center" gap={5}>
                      {st.effective ? (
                        <CheckCircleFilled style={{ color: '#16a34a', fontSize: 13 }} />
                      ) : (
                        <CloseCircleFilled style={{ color: '#dc2626', fontSize: 13 }} />
                      )}
                      <Text strong style={{ fontSize: 12.5, color: adminTheme.text }}>
                        {ctrl.title}
                      </Text>
                    </Flex>
                    <div style={{ fontSize: 11, color: adminTheme.subtext, marginTop: 1 }}>
                      {ctrl.kh}
                    </div>
                  </div>
                  <Tag
                    style={{
                      margin: 0,
                      fontSize: 10,
                      borderRadius: 5,
                      border: 'none',
                      background: `${ctrl.color}18`,
                      color: ctrl.color,
                      fontWeight: 700,
                    }}
                  >
                    {ctrl.tag}
                  </Tag>
                </Flex>

                <Flex justify="space-between" align="center" gap={6}>
                  <Text style={{ fontSize: 10.5, color: adminTheme.subtext }}>
                    Role: <strong style={{ color: st.roleAllowed ? '#16a34a' : '#94a3b8' }}>
                      {st.roleAllowed ? 'Allow' : 'Deny'}
                    </strong>
                  </Text>
                  <Segmented
                    size="small"
                    disabled={isOwnerTarget}
                    value={st.override}
                    onChange={(val) => setKeyOverride(ctrl.key, val)}
                    options={[
                      { label: 'Inherit', value: 'inherit' },
                      {
                        label: <span style={{ color: st.override === 'allow' ? '#16a34a' : undefined, fontWeight: 600 }}>Allow</span>,
                        value: 'allow',
                      },
                      {
                        label: <span style={{ color: st.override === 'deny' ? '#dc2626' : undefined, fontWeight: 600 }}>Deny</span>,
                        value: 'deny',
                      },
                    ]}
                  />
                </Flex>
              </div>
            );
          })}
        </div>
      </Card>

      {/* 3. Full Current ERP Modules Matrix Filter Bar */}
      <Card
        size="small"
        style={{
          borderRadius: 12,
          border: `1px solid ${adminTheme.border}`,
          background: adminTheme.card,
        }}
        styles={{ body: { padding: '10px 14px' } }}
      >
        <Flex justify="space-between" align="center" wrap="wrap" gap={10}>
          <Space wrap size={8}>
            <Input
              allowClear
              size="middle"
              prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
              placeholder="Search module or permission key..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              style={{ width: compact ? 220 : 280, borderRadius: 8 }}
            />
            <Select
              showSearch
              optionFilterProp="label"
              value={selectedModule}
              onChange={(val) => {
                setSelectedModule(val);
                if (val !== 'all') setExpandedModules([val]);
              }}
              style={{ width: 220 }}
              options={[
                { value: 'all', label: `All Active ERP Modules (${groupedModules.filter((m) => !onlyActiveModules || m.isEnabled).length})` },
                ...groupedModules
                  .filter((m) => !onlyActiveModules || m.isEnabled)
                  .map((m) => ({
                    value: m.key,
                    label: `${m.label} (${m.keys.length})`,
                  })),
              ]}
            />
            <Segmented
              size="small"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { label: 'All', value: 'all' },
                { label: `Overrides (${stats.totalOverrides})`, value: 'overridden' },
                { label: 'Allowed', value: 'allowed' },
                { label: 'Denied', value: 'denied' },
              ]}
            />
          </Space>

          <Space size={8}>
            <Text style={{ fontSize: 12, color: adminTheme.subtext }}>Active Modules Only:</Text>
            <Switch size="small" checked={onlyActiveModules} onChange={setOnlyActiveModules} />
          </Space>
        </Flex>
      </Card>

      {/* 4. Module-by-Module Permission Matrix */}
      <div style={{ maxHeight: compact ? 380 : 620, overflowY: 'auto', paddingRight: 4 }}>
        {filteredModules.length === 0 ? (
          <Empty description="No matching permissions found for this filter" />
        ) : (
          <Collapse
            activeKey={expandedModules}
            onChange={(keys) => setExpandedModules(Array.isArray(keys) ? keys : [keys])}
            style={{ background: 'transparent', border: 'none' }}
            items={filteredModules.map((mod) => {
              let effCount = 0;
              let ovCount = 0;
              for (const k of mod.keys) {
                const st = getEffectiveState(k.permission_key);
                if (st.effective) effCount++;
                if (st.override !== 'inherit') ovCount++;
              }

              return {
                key: mod.key,
                style: {
                  marginBottom: 8,
                  borderRadius: 10,
                  border: `1px solid ${adminTheme.border}`,
                  background: adminTheme.card,
                  overflow: 'hidden',
                },
                label: (
                  <Flex justify="space-between" align="center" wrap="wrap" gap={8} style={{ width: '100%' }}>
                    <Space size={8} wrap>
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: '50%',
                          background: mod.color || '#2563eb',
                          display: 'inline-block',
                        }}
                      />
                      <Text strong style={{ color: adminTheme.text, fontSize: 13 }}>
                        {mod.label}
                      </Text>
                      {mod.labelKh && (
                        <Text style={{ color: adminTheme.subtext, fontSize: 11.5 }}>
                          ({mod.labelKh})
                        </Text>
                      )}
                      <Tag style={{ margin: 0, fontSize: 10.5, borderRadius: 5 }}>
                        {mod.section}
                      </Tag>
                      {!mod.isEnabled && (
                        <Tag color="default" style={{ margin: 0, fontSize: 10 }}>
                          Module Off
                        </Tag>
                      )}
                    </Space>

                    <Space size={6} onClick={(e) => e.stopPropagation()}>
                      <Tag color={effCount > 0 ? 'green' : 'default'} style={{ margin: 0, borderRadius: 6, fontWeight: 600 }}>
                        {effCount} / {mod.keys.length} Allowed
                      </Tag>
                      {ovCount > 0 && (
                        <Tag color="purple" style={{ margin: 0, borderRadius: 6, fontWeight: 600 }}>
                          {ovCount} Custom
                        </Tag>
                      )}
                      {!isOwnerTarget && (
                        <>
                          <Tooltip title="Allow all permissions in this module for this user">
                            <Button
                              size="small"
                              type="text"
                              style={{ color: '#16a34a', fontSize: 11, padding: '0 6px' }}
                              onClick={() => applyModuleBulk(mod.keys, 'allow')}
                            >
                              Allow All
                            </Button>
                          </Tooltip>
                          <Tooltip title="Deny all permissions in this module for this user">
                            <Button
                              size="small"
                              type="text"
                              style={{ color: '#dc2626', fontSize: 11, padding: '0 6px' }}
                              onClick={() => applyModuleBulk(mod.keys, 'deny')}
                            >
                              Deny All
                            </Button>
                          </Tooltip>
                          <Tooltip title="Reset this module back to Role Defaults">
                            <Button
                              size="small"
                              type="text"
                              style={{ color: '#64748b', fontSize: 11, padding: '0 6px' }}
                              onClick={() => applyModuleBulk(mod.keys, 'inherit')}
                            >
                              Inherit
                            </Button>
                          </Tooltip>
                        </>
                      )}
                    </Space>
                  </Flex>
                ),
                children: (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
                      gap: 8,
                    }}
                  >
                    {mod.keys.map((k) => {
                      const st = getEffectiveState(k.permission_key);
                      const borderC =
                        st.override === 'deny'
                          ? '#fca5a5'
                          : st.override === 'allow'
                          ? '#86efac'
                          : adminTheme.border;
                      const bgC =
                        st.override === 'deny'
                          ? (adminTheme.isDark ? 'rgba(220,38,38,0.1)' : '#fef2f2')
                          : st.override === 'allow'
                          ? (adminTheme.isDark ? 'rgba(22,163,74,0.1)' : '#f0fdf4')
                          : 'transparent';

                      return (
                        <div
                          key={k.permission_key}
                          style={{
                            border: `1px solid ${borderC}`,
                            background: bgC,
                            borderRadius: 8,
                            padding: '7px 10px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <Flex align="center" gap={5}>
                              {st.effective ? (
                                <CheckCircleFilled style={{ color: '#16a34a', fontSize: 12, flexShrink: 0 }} />
                              ) : (
                                <CloseCircleFilled style={{ color: '#cbd5e1', fontSize: 12, flexShrink: 0 }} />
                              )}
                              <Text
                                strong={st.override !== 'inherit'}
                                ellipsis={{ tooltip: `${k.label || k.permission_key} (${k.permission_key})` }}
                                style={{ fontSize: 12, color: adminTheme.text }}
                              >
                                {k.label || k.permission_key}
                              </Text>
                            </Flex>
                            <div style={{ fontSize: 10.5, color: adminTheme.subtext, marginTop: 1 }}>
                              <code>{k.permission_key}</code>
                              {' · '}
                              Role: <span style={{ color: st.roleAllowed ? '#16a34a' : '#94a3b8', fontWeight: 600 }}>
                                {st.roleAllowed ? 'Allow' : 'Deny'}
                              </span>
                            </div>
                          </div>

                          <Segmented
                            size="small"
                            disabled={isOwnerTarget}
                            value={st.override}
                            onChange={(val) => setKeyOverride(k.permission_key, val)}
                            options={[
                              { label: 'Inherit', value: 'inherit' },
                              { label: 'Allow', value: 'allow' },
                              { label: 'Deny', value: 'deny' },
                            ]}
                          />
                        </div>
                      );
                    })}
                  </div>
                ),
              };
            })}
          />
        )}
      </div>
    </Space>
  );
}
