import React, { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Avatar,
  Button,
  Card,
  Space,
  Table,
  Tag,
  Typography,
  Switch,
  Modal,
  Form,
  Input,
  Select,
  Popconfirm,
  message,
  Tooltip,
  Row,
  Col,
  Badge,
  Checkbox,
  Drawer,
  Timeline,
  Divider,
  Alert,
  Flex,
  Tabs
} from 'antd';
import {
  PlusOutlined,
  ReloadOutlined,
  UserOutlined,
  EditOutlined,
  DeleteOutlined,
  SafetyCertificateOutlined,
  KeyOutlined,
  SearchOutlined,
  CheckSquareOutlined,
  BorderOutlined,
  HistoryOutlined,
  PoweroffOutlined,
  CrownOutlined,
  TeamOutlined,
  ShopOutlined,
  AuditOutlined,
  SettingOutlined,
  FilterOutlined,
  LoginOutlined,
  ApartmentOutlined,
  DatabaseOutlined,
  FolderOpenOutlined
} from '@ant-design/icons';
import axios from 'axios';
import TableActionDropdown from '../../components/common/TableActionDropdown';
import { useAdminTheme } from '../../hooks/useAdminTheme';
import { useAdminModules } from '../../hooks/useAdminModules';
import { useTranslation } from '../../contexts/LanguageContext';
import useTableBulkSelection from '../../hooks/useTableBulkSelection';
import ListBulkActionsBar from '../../components/common/ListBulkActionsBar';
import UserPermissionMatrixEditor from '../../components/admin/UserPermissionMatrixEditor';

const { Text, Title } = Typography;
const { Option } = Select;

// Standard ERP Module Registry for Permission Matrix
const PERMISSION_MODULES = [
  { key: 'inventory', label: 'Inventory & Catalog', description: 'Product listings, stock movements, and valuation' },
  { key: 'purchases', label: 'Purchases & Sourcing', description: 'Purchase orders, receiving, and vendor invoices' },
  { key: 'sales', label: 'Sales & Distribution', description: 'Wholesale sales orders, invoices, and deliveries' },
  { key: 'loans', label: 'Loans & Microfinance', description: 'Loan products, applications, borrowers, and collections' },
  { key: 'crm', label: 'Buyers & Suppliers (CRM)', description: 'Customer & vendor relationships from aura_users' },
  { key: 'accounts', label: 'General Accounting', description: 'Financial ledgers, payments, and account balances' },
  { key: 'hr', label: 'Human Resources', description: 'Staff directory, departments, and designations' },
  { key: 'attendance', label: 'Staff Attendance', description: 'Shift rosters, clock-in, and daily attendance' },
  { key: 'payroll', label: 'Payroll & Payslips', description: 'Salary calculations, deductions, and payouts' },
  { key: 'expenses', label: 'Operational Expenses', description: 'Operating expense vouchers and category logs' },
  { key: 'reports', label: 'Analytics & Reports', description: 'Business intelligence and tax audit reports' },
  { key: 'settings', label: 'System & Security Settings', description: 'Platform configurations, roles, and site info' },
  { key: 'notifications', label: 'Alerts & Notifications', description: 'Broadcast notices and low stock alerts' },
  { key: 'calendar', label: 'Events & Calendar', description: 'Corporate schedule and delivery reminders' }
];

const PERMISSION_ACTIONS = [
  { key: 'view', label: 'View' },
  { key: 'create', label: 'Create' },
  { key: 'edit', label: 'Edit' },
  { key: 'delete', label: 'Delete' },
  { key: 'approve', label: 'Approve' },
  { key: 'export', label: 'Export' }
];

const ROLE_PRESETS = [
  { key: 'owner', label: 'Enterprise Owner', level: 1, color: 'purple', badge: 'LEVEL 1', category: 'staff' },
  { key: 'admin', label: 'Administrator', level: 2, color: 'blue', badge: 'LEVEL 2', category: 'staff' },
  { key: 'branch', label: 'Branch Manager', level: 10, color: 'cyan', badge: 'MANAGER', category: 'staff' },
  { key: 'manager', label: 'Store Manager', level: 10, color: 'cyan', badge: 'MANAGER', category: 'staff' },
  { key: 'staff', label: 'Staff / Operator', level: 35, color: 'default', badge: 'STAFF', category: 'staff' },
  { key: 'officer', label: 'Loan / Field Officer', level: 25, color: 'processing', badge: 'OFFICER', category: 'officer' },
  { key: 'salesman', label: 'Commercial Agent', level: 30, color: 'green', badge: 'AGENT', category: 'officer' },
  { key: 'employee', label: 'Employee', level: 40, color: 'geekblue', badge: 'EMPLOYEE', category: 'employee' },
  { key: 'teacher', label: 'Teacher / Instructor', level: 45, color: 'blue', badge: 'TEACHER', category: 'teacher' },
  { key: 'cashier', label: 'POS Cashier', level: 30, color: 'gold', badge: 'CASHIER', category: 'staff' },
  { key: 'stock', label: 'Warehouse Controller', level: 20, color: 'geekblue', badge: 'STOCK', category: 'staff' },
  { key: 'account', label: 'Senior Accountant', level: 20, color: 'magenta', badge: 'ACCOUNT', category: 'staff' },
  { key: 'audit', label: 'Tax Auditor', level: 40, color: 'orange', badge: 'AUDIT', category: 'staff' },
  { key: 'driver', label: 'Delivery Driver', level: 60, color: 'cyan', badge: 'DRIVER', category: 'employee' },
  { key: 'borrower', label: 'Loan Borrower', level: 85, color: 'orange', badge: 'BORROWER', category: 'borrower' },
  { key: 'customer', label: 'Customer', level: 90, color: 'lime', badge: 'CUSTOMER', category: 'customer' },
  { key: 'buyer', label: 'Commercial Buyer', level: 90, color: 'lime', badge: 'BUYER', category: 'customer' },
  { key: 'supplier', label: 'Verified Supplier', level: 90, color: 'volcano', badge: 'SUPPLIER', category: 'supplier' },
  { key: 'student', label: 'Student', level: 88, color: 'magenta', badge: 'STUDENT', category: 'student' },
  { key: 'parent', label: 'Parent / Guardian', level: 89, color: 'gold', badge: 'PARENT', category: 'parent' },
];

const PEOPLE_CATEGORIES = [
  { key: 'all', label: 'All People', defaultRole: 'staff' },
  { key: 'staff', label: 'Staff & Users', defaultRole: 'staff' },
  { key: 'officer', label: 'Officers / Agents', defaultRole: 'officer', moduleKeys: ['loans', 'pawns', 'savings', 'installments', 'commission'] },
  { key: 'employee', label: 'Employees', defaultRole: 'employee', moduleKeys: ['hr', 'payroll', 'attendance'] },
  { key: 'customer', label: 'Customers', defaultRole: 'customer', moduleKeys: ['sales', 'pos', 'crm', 'ecommerce', 'emenu', 'clinic', 'repairs', 'leasing', 'rooms', 'tickets', 'gym', 'store_sales', 'property'] },
  { key: 'supplier', label: 'Suppliers', defaultRole: 'supplier', moduleKeys: ['procurement'] },
  { key: 'student', label: 'Students', defaultRole: 'student', moduleKeys: ['schools'] },
  { key: 'parent', label: 'Parents', defaultRole: 'parent', moduleKeys: ['schools'] },
  { key: 'teacher', label: 'Teachers', defaultRole: 'teacher', moduleKeys: ['schools'] },
];

const ROLE_CATEGORY_MODULE_KEYS = {
  officer: ['loans', 'pawns', 'savings', 'installments', 'commission'],
  borrower: ['loans', 'pawns', 'savings', 'installments'],
  employee: ['hr', 'payroll', 'attendance'],
  customer: ['sales', 'pos', 'crm', 'ecommerce', 'emenu', 'clinic', 'repairs', 'leasing', 'rooms', 'tickets', 'gym', 'store_sales', 'property'],
  supplier: ['procurement'],
  student: ['schools'],
  parent: ['schools'],
  teacher: ['schools'],
};

const MENU_TO_CATEGORY_MAP = {
  'users-list': 'all',
  users: 'all',
  people: 'all',
  'staff-list': 'staff',
  'user-groups': 'staff',
  employees: 'employee',
  'officers-list': 'officer',
  'borrowers-list': 'all',
  'customers-list': 'customer',
  customers: 'customer',
  'suppliers-list': 'supplier',
  suppliers: 'supplier',
  'students-list': 'student',
  'parents-list': 'parent',
};

const getDefaultPermissionsForRole = (roleKey) => {
  const perms = {};
  PERMISSION_MODULES.forEach((mod) => {
    perms[mod.key] = { view: false, create: false, edit: false, delete: false, approve: false, export: false };
  });

  if (roleKey === 'owner') {
    PERMISSION_MODULES.forEach((mod) => {
      perms[mod.key] = { view: true, create: true, edit: true, delete: true, approve: true, export: true };
    });
  } else if (roleKey === 'admin') {
    PERMISSION_MODULES.forEach((mod) => {
      perms[mod.key] = {
        view: true,
        create: true,
        edit: true,
        delete: mod.key !== 'settings',
        approve: true,
        export: true
      };
    });
  } else if (roleKey === 'manager') {
    ['inventory', 'purchases', 'sales', 'crm', 'attendance', 'reports'].forEach((m) => {
      perms[m] = { view: true, create: true, edit: true, delete: false, approve: true, export: true };
    });
  } else if (roleKey === 'salesman') {
    perms['sales'] = { view: true, create: true, edit: true, delete: false, approve: false, export: true };
    perms['crm'] = { view: true, create: true, edit: false, delete: false, approve: false, export: false };
    perms['inventory'] = { view: true, create: false, edit: false, delete: false, approve: false, export: false };
    perms['calendar'] = { view: true, create: true, edit: false, delete: false, approve: false, export: false };
  } else if (roleKey === 'cashier') {
    perms['sales'] = { view: true, create: true, edit: false, delete: false, approve: false, export: false };
    perms['attendance'] = { view: true, create: false, edit: false, delete: false, approve: false, export: false };
  } else if (roleKey === 'stock') {
    perms['inventory'] = { view: true, create: true, edit: true, delete: false, approve: true, export: true };
    perms['purchases'] = { view: true, create: true, edit: false, delete: false, approve: false, export: false };
  } else if (roleKey === 'account') {
    ['accounts', 'payroll', 'expenses', 'reports'].forEach((m) => {
      perms[m] = { view: true, create: true, edit: true, delete: false, approve: true, export: true };
    });
  } else if (roleKey === 'audit') {
    ['accounts', 'expenses', 'reports', 'inventory', 'sales'].forEach((m) => {
      perms[m] = { view: true, create: false, edit: false, delete: false, approve: false, export: true };
    });
  } else if (roleKey === 'supplier') {
    perms['purchases'] = { view: true, create: false, edit: true, delete: false, approve: false, export: false };
    perms['inventory'] = { view: true, create: false, edit: false, delete: false, approve: false, export: false };
  } else if (roleKey === 'buyer') {
    perms['sales'] = { view: true, create: true, edit: false, delete: false, approve: false, export: false };
    perms['inventory'] = { view: true, create: false, edit: false, delete: false, approve: false, export: false };
  } else {
    // staff
    perms['inventory'] = { view: true, create: false, edit: false, delete: false, approve: false, export: false };
    perms['sales'] = { view: true, create: true, edit: false, delete: false, approve: false, export: false };
    perms['attendance'] = { view: true, create: true, edit: false, delete: false, approve: false, export: false };
  }

  return perms;
};

const UserManagement = () => {
  const adminTheme = useAdminTheme();
  const { isModuleOpen, moduleState } = useAdminModules() || {};
  const location = useLocation();
  const { t } = useTranslation();

  const visibleCategories = useMemo(() => (
    PEOPLE_CATEGORIES.filter((cat) => (
      !cat.moduleKeys || cat.moduleKeys.some((mk) => (isModuleOpen ? isModuleOpen(mk) : true))
    ))
  ), [isModuleOpen, moduleState]);

  const visibleRolePresets = useMemo(() => (
    ROLE_PRESETS.filter((r) => {
      const reqModules = ROLE_CATEGORY_MODULE_KEYS[r.category];
      if (!reqModules) return true;
      return reqModules.some((mk) => (isModuleOpen ? isModuleOpen(mk) : true));
    })
  ), [isModuleOpen, moduleState]);

  const urlParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const initialMenuKey = urlParams.get('menu') || urlParams.get('category') || 'all';
  const initialCategory = MENU_TO_CATEGORY_MAP[initialMenuKey] || 'all';

  const [users, setUsers] = useState([]);
  const [categoryCounts, setCategoryCounts] = useState({});
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(
    visibleCategories.some((c) => c.key === initialCategory) ? initialCategory : 'all'
  );
  const [selectedRole, setSelectedRole] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const mKey = params.get('menu') || params.get('category') || '';
    const mapped = mKey && MENU_TO_CATEGORY_MAP[mKey]
      ? MENU_TO_CATEGORY_MAP[mKey]
      : (mKey && PEOPLE_CATEGORIES.some((c) => c.key === mKey) ? mKey : '');
    if (mapped) {
      setSelectedCategory(visibleCategories.some((c) => c.key === mapped) ? mapped : 'all');
    } else if (params.get('module') === 'people' && !mKey) {
      setSelectedCategory('all');
    }
  }, [location.search, visibleCategories]);

  useEffect(() => {
    if (!visibleCategories.some((c) => c.key === selectedCategory)) {
      setSelectedCategory('all');
    }
  }, [selectedCategory, visibleCategories]);

  useEffect(() => {
    if (selectedRole !== 'all' && !visibleRolePresets.some((r) => r.key === selectedRole)) {
      setSelectedRole('all');
    }
  }, [selectedRole, visibleRolePresets]);

  // Create / Edit User Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [form] = Form.useForm();

  // Permission Matrix Modal
  const [isMatrixOpen, setIsMatrixOpen] = useState(false);
  const [matrixUser, setMatrixUser] = useState(null);
  const [matrixPermissions, setMatrixPermissions] = useState({});
  const [savingMatrix, setSavingMatrix] = useState(false);

  // User Activity Drawer
  const [isActivityOpen, setIsActivityOpen] = useState(false);
  const [activityUser, setActivityUser] = useState(null);
  const [activityLogs, setActivityLogs] = useState([]);
  const [loadingActivity, setLoadingActivity] = useState(false);
  const userSelection = useTableBulkSelection({ dataSource: users, rowKey: 'id' });

  // Available Warehouses & Groups for multi-select assignment
  const [availableWarehouses, setAvailableWarehouses] = useState([]);

  const getAuthHeader = () => {
    const token = localStorage.getItem('aura_admin_token') || localStorage.getItem('token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const fetchAvailableWarehouses = async () => {
    try {
      const res = await axios.get('/api/admin/warehouses', {
        headers: getAuthHeader(),
      });
      if (res.data?.success) {
        const list = Array.isArray(res.data?.data?.warehouses)
          ? res.data.data.warehouses
          : (Array.isArray(res.data?.data) ? res.data.data : []);
        setAvailableWarehouses(list);
      }
    } catch (err) {
      console.warn('Failed to load warehouses for user assignment:', err.message);
    }
  };

  useEffect(() => {
    fetchAvailableWarehouses();
  }, []);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/admin/people', {
        headers: getAuthHeader(),
        params: {
          search: searchText,
          category: selectedCategory,
          role: selectedRole,
          status: selectedStatus,
          limit: 150
        }
      });
      if (res.data?.success && res.data?.data) {
        setUsers(res.data.data || []);
        if (res.data.counts) {
          setCategoryCounts(res.data.counts);
        }
      }
    } catch (err) {
      console.warn('Failed to load users from API:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [searchText, selectedCategory, selectedRole, selectedStatus]);

  // Modal Open Handlers
  const handleOpenCreate = () => {
    setEditingUser(null);
    form.resetFields();
    const catMeta = visibleCategories.find((c) => c.key === selectedCategory) || visibleCategories[0];
    const defaultRole = catMeta?.defaultRole || 'staff';
    form.setFieldsValue({
      role: defaultRole,
      user_type: selectedCategory !== 'all' && visibleCategories.some((c) => c.key === selectedCategory) ? selectedCategory : defaultRole,
      gender: 'male',
      status: 'active',
      warehouse_ids: []
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (user) => {
    setEditingUser(user);
    const assignedWarehouseIds = Array.isArray(user.warehouse_ids)
      ? user.warehouse_ids.map((id) => Number(id)).filter((n) => Number.isFinite(n) && n > 0)
      : (Array.isArray(user.warehouses) ? user.warehouses.map((w) => Number(w.id)).filter((n) => Number.isFinite(n) && n > 0) : []);
    form.setFieldsValue({
      username: user.username,
      first_name: user.first_name,
      last_name: user.last_name,
      name_kh: user.name_kh,
      gender: user.gender || 'male',
      email: user.email,
      phone: user.phone,
      emp_code: user.emp_code,
      unique_no: user.unique_no,
      address: user.address,
      company: user.company,
      role: user.role || user.user_type || 'staff',
      user_type: user.user_type || user.people_category || user.role || 'staff',
      status: user.status || (user.active ? 'active' : 'inactive'),
      warehouse_ids: assignedWarehouseIds
    });
    setIsModalOpen(true);
  };

  const handleSaveUser = async () => {
    try {
      const values = await form.validateFields();
      const rolePreset = ROLE_PRESETS.find((r) => r.key === values.role);
      const payload = {
        ...values,
        user_type: values.user_type || rolePreset?.category || values.role || 'staff',
        warehouse_ids: Array.isArray(values.warehouse_ids) ? values.warehouse_ids : [],
      };
      if (editingUser) {
        await axios.put(`/api/admin/people/${editingUser.id}`, payload, {
          headers: getAuthHeader()
        });
        message.success(`@${editingUser.username} updated successfully in aura_users!`);
      } else {
        const res = await axios.post('/api/admin/people', payload, {
          headers: getAuthHeader()
        });
        const createdName = res.data?.data?.username || values.username || values.first_name;
        message.success(`@${createdName} created in aura_users (ready for self-login)!`);
      }
      setIsModalOpen(false);
      fetchUsers();
    } catch (err) {
      if (err.errorFields && err.errorFields.length > 0) {
        const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
        message.warning(`សូមបំពេញព័ត៌មានដែលចាំបាច់ (Required Fields)៖ ${missing.join(', ')}`);
        return;
      }
      message.error(err.response?.data?.message || 'Operation failed');
    }
  };

  const handleToggleStatus = async (user, checked) => {
    const targetStatus = checked ? 'active' : 'inactive';
    try {
      await axios.put(
        `/api/admin/users/${user.id}/status`,
        { status: targetStatus },
        { headers: getAuthHeader() }
      );
      message.success(`User @${user.username} status updated to ${targetStatus}`);
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, status: targetStatus, active: checked ? 1 : 0 } : u))
      );
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to change status');
    }
  };

  const handleDeleteUser = async (id, username) => {
    try {
      await axios.delete(`/api/admin/users/${id}`, {
        headers: getAuthHeader()
      });
      message.success(`User @${username} removed`);
      fetchUsers();
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to delete user');
    }
  };

  // Permission Matrix Handlers (Live per-user aura_user_permissions + current ERP modules)
  const handleOpenMatrix = (user) => {
    setMatrixUser(user);
    setIsMatrixOpen(true);
  };

  const handleTogglePermission = (moduleKey, actionKey, checked) => {
    setMatrixPermissions((prev) => ({
      ...prev,
      [moduleKey]: {
        ...(prev[moduleKey] || {}),
        [actionKey]: checked
      }
    }));
  };

  const handleApplyPreset = (presetKey) => {
    const preset = getDefaultPermissionsForRole(presetKey);
    setMatrixPermissions(preset);
    message.info(`Loaded default permission template for '${presetKey}'`);
  };

  const handleSelectAllPermissions = (enableAll) => {
    const next = {};
    PERMISSION_MODULES.forEach((mod) => {
      next[mod.key] = {
        view: enableAll,
        create: enableAll,
        edit: enableAll,
        delete: enableAll,
        approve: enableAll,
        export: enableAll
      };
    });
    setMatrixPermissions(next);
  };

  const handleSaveMatrix = async () => {
    if (!matrixUser) return;
    setSavingMatrix(true);
    try {
      await axios.put(
        `/api/admin/users/${matrixUser.id}`,
        { permissions: matrixPermissions },
        { headers: getAuthHeader() }
      );
      message.success(`Permission matrix saved for @${matrixUser.username}`);
      setIsMatrixOpen(false);
      fetchUsers();
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to save permissions');
    } finally {
      setSavingMatrix(false);
    }
  };

  // Activity Log Handlers
  const handleOpenActivity = async (user) => {
    setActivityUser(user);
    setIsActivityOpen(true);
    setLoadingActivity(true);
    try {
      const res = await axios.get(`/api/admin/users/${user.id}/activity`, {
        headers: getAuthHeader()
      });
      if (res.data?.success && res.data?.data) {
        setActivityLogs(res.data.data);
      } else {
        setActivityLogs([]);
      }
    } catch (err) {
      setActivityLogs([]);
    } finally {
      setLoadingActivity(false);
    }
  };

  // Force Session Logout
  const handleForceLogout = async (user) => {
    try {
      await axios.put(
        `/api/admin/users/${user.id}/status`,
        { status: 'inactive' },
        { headers: getAuthHeader() }
      );
      message.success(`Revoked all active sessions for @${user.username}`);
      fetchUsers();
    } catch (err) {
      message.error('Failed to revoke session');
    }
  };

  const roleMetaMap = useMemo(() => {
    const map = {};
    ROLE_PRESETS.forEach((r) => {
      map[r.key] = r;
    });
    return map;
  }, []);

  const columns = [
    {
      title: t('user_account', 'User / Account'),
      key: 'account',
      render: (_, record) => {
        const fullName = [record.first_name, record.last_name].filter(Boolean).join(' ');
        const seed = (record.id % 70) + 1;
        const isSuper = record.role === 'owner' || record.level === 1;

        return (
          <Space orientation="horizontal" size={12}>
            <Avatar
              size={40}
              src={record.avatar || `https://i.pravatar.cc/80?img=${seed}`}
              icon={<UserOutlined />}
              style={{ border: isSuper ? '2px solid #7c3aed' : '1px solid #e2e8f0' }}
            />
            <div>
              <Flex orientation="horizontal" align="center" gap={6}>
                <Text strong style={{ color: adminTheme.text, fontSize: 13.5 }}>
                  {fullName || record.username}
                </Text>
                {record.name_kh && (
                  <Text style={{ color: adminTheme.subtext, fontSize: 12 }}>({record.name_kh})</Text>
                )}
                {isSuper && <CrownOutlined style={{ color: '#7c3aed' }} />}
              </Flex>
              <Text style={{ color: adminTheme.subtext, fontSize: 12, display: 'block' }}>
                @{record.username} &bull; {record.email}
                {record.emp_code ? ` · #${record.emp_code}` : ''}
              </Text>
            </div>
          </Space>
        );
      }
    },
    {
      title: t('role_level', 'People Type & Role'),
      dataIndex: 'role',
      key: 'role',
      render: (roleKey, record) => {
        const catKey = (record.people_category || record.user_type || roleKey || 'staff').toLowerCase();
        const meta = roleMetaMap[catKey] || roleMetaMap[roleKey?.toLowerCase()] || { label: roleKey, color: 'blue', badge: `L${record.level || 3}` };
        return (
          <Space orientation="horizontal" size={6} wrap>
            <Tag color={meta.color} style={{ borderRadius: 6, fontWeight: 700, textTransform: 'uppercase', fontSize: 11 }}>
              <SafetyCertificateOutlined style={{ marginRight: 4 }} />
              {meta.badge || catKey.toUpperCase()}
            </Tag>
            <Tag style={{ borderRadius: 6, fontSize: 10.5, fontWeight: 600, background: adminTheme.cardMuted }}>
              {record.role_description || record.role}
            </Tag>
            {record.borrower_id && (
              <Tag color="orange" style={{ borderRadius: 6, fontSize: 10, fontWeight: 600 }}>
                KYC #{record.borrower_id}
              </Tag>
            )}
          </Space>
        );
      }
    },
    {
      title: t('contact_phone', 'Contact & ID'),
      dataIndex: 'phone',
      key: 'phone',
      render: (phone, record) => (
        <div>
          <Text style={{ color: adminTheme.text, fontSize: 12.5, display: 'block' }}>
            {phone || '—'}
          </Text>
          {(record.unique_no || record.address) && (
            <Text style={{ color: adminTheme.subtext, fontSize: 11 }}>
              {record.unique_no ? `ID: ${record.unique_no}` : record.address}
            </Text>
          )}
        </div>
      )
    },
    {
      title: t('assigned_warehouses', 'Warehouses Access'),
      key: 'warehouses',
      width: 200,
      render: (_, record) => {
        const isSuperAdmin =
          Number(record.level) <= 2 ||
          Number(record.group_id) === 1 ||
          Number(record.group_id) === 2 ||
          ['owner', 'admin'].includes((record.role || '').toLowerCase());
        if (isSuperAdmin) {
          return (
            <Tag icon={<ApartmentOutlined />} color="purple" style={{ borderRadius: 6, fontSize: 11, fontWeight: 600 }}>
              All Warehouses
            </Tag>
          );
        }
        const assigned = Array.isArray(record.warehouses) ? record.warehouses : [];
        if (assigned.length === 0) {
          return (
            <Text style={{ color: adminTheme.subtext, fontSize: 11.5 }}>
              Unassigned
            </Text>
          );
        }
        return (
          <Space size={4} wrap>
            {assigned.slice(0, 3).map((wh) => (
              <Tag
                key={wh.id}
                icon={Number(wh.is_group) === 1 ? <FolderOpenOutlined /> : <DatabaseOutlined />}
                color={Number(wh.is_group) === 1 ? 'geekblue' : 'cyan'}
                style={{ borderRadius: 6, fontSize: 11, marginInlineEnd: 0 }}
              >
                {wh.code ? `${wh.code}` : wh.name}
              </Tag>
            ))}
            {assigned.length > 3 && (
              <Tag style={{ borderRadius: 6, fontSize: 11 }}>+{assigned.length - 3}</Tag>
            )}
          </Space>
        );
      }
    },
    {
      title: t('self_login', 'Self-Login Portal'),
      key: 'self_login',
      width: 155,
      render: (_, record) => {
        const canAdmin = Number(record.allow_admin_login) === 1;
        const canWeb = Number(record.allow_web_login) === 1;
        return (
          <Tag
            icon={<LoginOutlined />}
            color={canAdmin ? 'geekblue' : canWeb ? 'green' : 'default'}
            style={{ borderRadius: 6, fontSize: 11, fontWeight: 600 }}
          >
            {canAdmin ? 'Admin + Web Login' : canWeb ? 'Self-Service Login' : 'Portal Disabled'}
          </Tag>
        );
      }
    },
    {
      title: t('status', 'Status'),
      key: 'status',
      width: 140,
      render: (_, record) => {
        const isActive = record.status === 'active' || record.active === 1;
        return (
          <Space orientation="horizontal" size={8}>
            <Switch
              checked={isActive}
              onChange={(checked) => handleToggleStatus(record, checked)}
              size="small"
              style={{ background: isActive ? '#16a34a' : '#94a3b8' }}
            />
            <Text style={{ fontSize: 12, fontWeight: 600, color: isActive ? '#16a34a' : '#94a3b8' }}>
              {isActive ? t('active', 'ACTIVE') : t('inactive', 'SUSPENDED')}
            </Text>
          </Space>
        );
      }
    },
    {
      title: t('actions', 'Actions'),
      key: 'actions',
      width: 100,
      align: 'center',
      render: (_, record) => {
        const actionItems = [
          {
            key: 'matrix',
            icon: <SafetyCertificateOutlined style={{ color: '#7c3aed' }} />,
            label: t('configure_permissions', 'Permission Matrix'),
            onClick: () => handleOpenMatrix(record),
          },
          {
            key: 'audit',
            icon: <HistoryOutlined style={{ color: '#0284c7' }} />,
            label: t('view_audit', 'Activity Audit Log'),
            onClick: () => handleOpenActivity(record),
          },
          {
            key: 'edit',
            icon: <EditOutlined style={{ color: '#2563eb' }} />,
            label: t('edit_details_password', 'Edit Details & Password'),
            onClick: () => handleOpenEdit(record),
          },
          {
            key: 'force_logout',
            icon: <PoweroffOutlined style={{ color: '#ea580c' }} />,
            label: t('force_logout', 'Force Terminate Session'),
            onClick: () => {
              Modal.confirm({
                title: t('force_logout', 'Force Logout'),
                content: t('force_logout_desc', 'Revoke active token and force @{username} to log in again?').replace('{username}', record.username),
                okText: t('force_logout', 'Force Logout'),
                cancelText: t('cancel', 'Cancel'),
                onOk: () => handleForceLogout(record),
              });
            },
          },
          {
            type: 'divider',
          },
          {
            key: 'delete',
            icon: <DeleteOutlined style={{ color: '#dc2626' }} />,
            danger: true,
            label: t('delete_account', 'Delete Account'),
            onClick: () => {
              Modal.confirm({
                title: t('delete_user_account', 'Delete User Account'),
                content: t('delete_user_desc', 'Permanently delete @{username}? Soft-delete will mark as deleted_at.').replace('{username}', record.username),
                okText: t('delete', 'Delete'),
                okType: 'danger',
                cancelText: t('cancel', 'Cancel'),
                onOk: () => handleDeleteUser(record.id, record.username),
              });
            },
          },
        ];

        return <TableActionDropdown items={actionItems} />;
      },
    },
  ];

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      {/* 1. Header Banner */}
      <Flex orientation="horizontal" justify="space-between" align="flex-start" wrap="wrap" gap={12}>
        <div>
          <Title level={3} style={{ margin: 0, color: adminTheme.text, fontWeight: 700 }}>
            {t('people_unified_directory', 'Unified People Directory & Users (aura_users)')}
          </Title>
          <Text style={{ color: adminTheme.subtext, fontSize: 13, marginTop: 4, display: 'block' }}>
            {t('users_directory_desc', 'Single Source of Truth: aura_users. Manage Staff, Employees, Loan Officers, Borrowers, Customers, Suppliers, Students, and Parents — all with self-login support.')}
          </Text>
        </div>

        <Space orientation="horizontal" size={10} wrap>
          <Button icon={<ReloadOutlined />} onClick={fetchUsers} loading={loading} style={{ borderRadius: 10 }}>
            {t('refresh', 'Refresh')}
          </Button>
          <Button
            icon={<SafetyCertificateOutlined />}
            onClick={() => window.location.href = '/admins/access-control'}
            style={{ borderRadius: 10, borderColor: '#7c3aed', color: '#7c3aed', fontWeight: 600 }}
          >
            {t('role_governance_matrix', 'Role Governance & Matrix')}
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={handleOpenCreate}
            style={{ borderRadius: 10, background: '#2563eb', borderColor: '#2563eb', fontWeight: 600 }}
          >
            {selectedCategory !== 'all'
              ? `${t('add', 'Add')} ${visibleCategories.find((c) => c.key === selectedCategory)?.label || 'Person'}`
              : t('add_person_user', 'Add Person / User')}
          </Button>
        </Space>
      </Flex>

      {/* 2. People Category Tabs (Hidden/Shown dynamically via Module Control & stored in aura_users) */}
      <Card style={{ borderRadius: 16, border: `1px solid ${adminTheme.border}`, background: adminTheme.card }} styles={{ body: { padding: '10px 18px 0 18px' } }}>
        <Tabs
          activeKey={selectedCategory}
          onChange={(key) => {
            setSelectedCategory(key);
            setSelectedRole('all');
          }}
          items={visibleCategories.map((cat) => {
            const countVal = categoryCounts[cat.key] ?? 0;
            return {
              key: cat.key,
              label: (
                <Space size={6}>
                  <span style={{ fontWeight: selectedCategory === cat.key ? 700 : 500 }}>
                    {cat.label}
                  </span>
                  <Badge
                    count={countVal}
                    showZero
                    overflowCount={999}
                    style={{
                      backgroundColor: selectedCategory === cat.key ? '#2563eb' : '#10b98122',
                      color: selectedCategory === cat.key ? '#fff' : '#059669',
                      boxShadow: 'none',
                      fontWeight: 700,
                    }}
                  />
                </Space>
              ),
            };
          })}
        />
      </Card>

      {/* 3. Filter & Stats Bar */}
      <Card style={{ borderRadius: 16, border: `1px solid ${adminTheme.border}`, background: adminTheme.card }} styles={{ body: { padding: '16px 20px' } }}>
        <Row gutter={[16, 16]} align="middle">
          <Col xs={24} md={10}>
            <Input
              placeholder={t('search_users_placeholder', 'Search by username, name, Khmer name, phone, code, or ID...')}
              prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
              allowClear
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              style={{ borderRadius: 10 }}
            />
          </Col>

          <Col xs={24} md={8}>
            <Space orientation="horizontal" size={8} wrap>
              <Select
                value={selectedRole}
                onChange={setSelectedRole}
                style={{ width: 190 }}
                placeholder={t('filter_role', 'Filter Role')}
              >
                <Option value="all">{t('all_roles', 'All Roles')} ({visibleRolePresets.length})</Option>
                {visibleRolePresets.map((r) => (
                  <Option key={r.key} value={r.key}>
                    {t(r.key, r.label)} ({r.badge})
                  </Option>
                ))}
              </Select>

              <Select
                value={selectedStatus}
                onChange={setSelectedStatus}
                style={{ width: 130 }}
                placeholder={t('status', 'Status')}
              >
                <Option value="all">{t('all_status', 'All Status')}</Option>
                <Option value="active">{t('active', 'Active')}</Option>
                <Option value="inactive">{t('inactive', 'Suspended')}</Option>
              </Select>
            </Space>
          </Col>

          <Col xs={24} md={6} style={{ textAlign: 'right' }}>
            <Text style={{ color: adminTheme.subtext, fontSize: 12.5 }}>
              <strong>{users.length}</strong> {t('people_records_found', 'records in aura_users')}
            </Text>
          </Col>
        </Row>
      </Card>

      {/* 4. Main People Data Table */}
      <Card style={{ borderRadius: 16, border: `1px solid ${adminTheme.border}`, background: adminTheme.card }} styles={{ body: { padding: 0 } }}>
        <div style={{ padding: userSelection.selectedCount > 0 || users.length > 0 ? '12px 16px 0' : 0 }}>
          <ListBulkActionsBar
            selectedCount={userSelection.selectedCount}
            totalCount={users.length}
            itemLabel={t('users', 'people records')}
            onExportSelected={() => userSelection.exportSelected({ columns, fileName: 'aura_people_users' })}
            onBulkDelete={() =>
              userSelection.runBulkDelete(
                (id) => axios.delete(`/api/admin/users/${id}`, { headers: getAuthHeader() }),
                { onRefresh: fetchUsers, entityLabel: 'user' }
              )
            }
            bulkDeleting={userSelection.bulkDeleting}
            onClear={userSelection.clearSelection}
          />
        </div>
        <Table
          columns={columns}
          dataSource={users}
          rowKey="id"
          rowSelection={userSelection.rowSelection}
          loading={loading}
          pagination={{ pageSize: 15, showSizeChanger: true }}
          size="middle"
          scroll={{ x: 960 }}
        />
      </Card>

      {/* 5. Unified Person Create / Edit Modal */}
      <Modal
        width={680}
        title={
          <Flex orientation="horizontal" align="center" gap={8}>
            <UserOutlined style={{ color: '#2563eb' }} />
            <span>{editingUser ? `${t('edit_account', 'Edit Account')}: @${editingUser.username}` : t('create_person_account', 'Register Person & Login Account (aura_users)')}</span>
          </Flex>
        }
        open={isModalOpen}
        onOk={handleSaveUser}
        onCancel={() => setIsModalOpen(false)}
        okText={editingUser ? t('save_changes', 'Save Changes') : t('create_user', 'Create Person')}
        cancelText={t('cancel', 'Cancel')}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" style={{ marginTop: 14 }}>
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 14, borderRadius: 10 }}
            message="Unified aura_users Storage & Self-Login"
            description="Every Staff, Employee, Officer, Borrower, Customer, Supplier, Student, and Parent is saved in aura_users and can sign in immediately when Active."
          />
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="role"
                label={t('role_privilege_preset', 'People Role / Group')}
                rules={[{ required: true, message: t('please_select_role', 'Please select role') }]}
              >
                <Select
                  showSearch
                  optionFilterProp="children"
                  placeholder={t('select_role_preset', 'Select role preset')}
                  onChange={(val) => {
                    const preset = ROLE_PRESETS.find((r) => r.key === val);
                    if (preset?.category) {
                      form.setFieldValue('user_type', preset.category);
                    }
                  }}
                >
                  {ROLE_PRESETS.filter((r) => visibleRolePresets.some((vr) => vr.key === r.key) || editingUser?.role === r.key).map((r) => (
                    <Option key={r.key} value={r.key}>
                      {t(r.key, r.label)} ({r.badge})
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="user_type" label={t('people_category', 'People Category (user_type)')}>
                <Select>
                  {visibleCategories.filter((c) => c.key !== 'all').map((c) => (
                    <Option key={c.key} value={c.key}>{c.label}</Option>
                  ))}
                  {editingUser?.user_type && !visibleCategories.some((c) => c.key === editingUser.user_type) && (
                    <Option key={editingUser.user_type} value={editingUser.user_type}>
                      {editingUser.user_type}
                    </Option>
                  )}
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col span={8}>
              <Form.Item name="first_name" label={t('first_name', 'First Name')} rules={[{ required: true, message: 'First name required' }]}>
                <Input placeholder={t('first_name', 'First Name')} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="last_name" label={t('last_name', 'Last Name')}>
                <Input placeholder={t('last_name', 'Last Name')} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="name_kh" label={t('khmer_name', 'Khmer Name')}>
                <Input placeholder="ឈ្មោះជាភាសាខ្មែរ" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col span={8}>
              <Form.Item name="phone" label={t('phone_number', 'Phone Number')}>
                <Input placeholder="e.g. 012 345 678" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="gender" label={t('gender', 'Gender')}>
                <Select>
                  <Option value="male">Male</Option>
                  <Option value="female">Female</Option>
                  <Option value="other">Other</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="emp_code" label={t('code_id', 'Code / Staff / Borrower ID')}>
                <Input placeholder="e.g. BRW-001 or EMP-01" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="unique_no" label={t('national_id', 'National ID / Passport')}>
                <Input placeholder="ID Card / Passport No" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="address" label={t('address', 'Address')}>
                <Input placeholder="Street / Village / City" />
              </Form.Item>
            </Col>
          </Row>

          <Divider orientation="left" style={{ margin: '6px 0 12px', fontSize: 12 }}>
            Self-Login Credentials (aura_users)
          </Divider>

          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="username"
                label={t('username', 'Username')}
              >
                <Input placeholder="Auto-generated from phone/code if blank" disabled={Boolean(editingUser)} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="email"
                label={t('email_address', 'Email Address')}
                rules={[{ type: 'email', message: t('valid_email_required', 'Valid email required') }]}
              >
                <Input placeholder="Optional — @aura.local fallback if blank" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="password"
                label={editingUser ? t('reset_password_optional', 'Reset Password (optional)') : t('account_password', 'Self-Login Password')}
              >
                <Input.Password placeholder={editingUser ? 'Leave blank to keep existing' : 'Default Aura@123 if blank'} prefix={<KeyOutlined />} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="status"
                label={t('account_status', 'Account Status')}
                rules={[{ required: true }]}
              >
                <Select>
                  <Option value="active">{t('active', 'Active (Can Login)')}</Option>
                  <Option value="inactive">{t('inactive', 'Suspended')}</Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Divider orientation="left" style={{ margin: '6px 0 12px', fontSize: 12 }}>
            <ApartmentOutlined style={{ marginRight: 6, color: '#2563eb' }} />
            Warehouse Access Scope (Groups &amp; Sub-Warehouses)
          </Divider>

          <Form.Item
            name="warehouse_ids"
            label={t('assigned_warehouses_label', 'Assigned Warehouses / Warehouse Groups')}
            extra="Assigning a Warehouse Group automatically grants access to all Sub-Warehouses inside it. Owner/Admin roles always have access to all warehouses."
          >
            <Select
              mode="multiple"
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="Select one or more Warehouse Groups or Sub-Warehouses..."
              options={availableWarehouses.map((wh) => {
                const isGroup = Number(wh.is_group) === 1;
                const parentLabel = wh.parent_name ? ` — under ${wh.parent_name}` : '';
                return {
                  value: Number(wh.id),
                  label: `${isGroup ? '[GROUP]' : '[Sub-WH]'} ${wh.code ? `${wh.code} · ` : ''}${wh.name}${parentLabel}`,
                };
              })}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* 5. Live Per-User Permission Matrix Modal (All Current ERP Modules + POS/Cashier Granular Controls) */}
      <Modal
        title={
          <Flex orientation="horizontal" justify="space-between" align="center" style={{ width: '100%', paddingRight: 28 }}>
            <Flex orientation="horizontal" align="center" gap={8}>
              <SafetyCertificateOutlined style={{ color: '#7c3aed', fontSize: 18 }} />
              <span>
                Per-User Permission Matrix (កំណត់សិទ្ធិតាម User): @{matrixUser?.username} ({matrixUser?.role})
              </span>
            </Flex>
            <Tag color="purple" style={{ borderRadius: 6, fontWeight: 700 }}>
              LEVEL {matrixUser?.level || 3}
            </Tag>
          </Flex>
        }
        open={isMatrixOpen}
        onCancel={() => setIsMatrixOpen(false)}
        footer={null}
        width={1080}
        styles={{ body: { maxHeight: '78vh', overflowY: 'auto', paddingTop: 12 } }}
        destroyOnHidden
      >
        {matrixUser?.id && (
          <UserPermissionMatrixEditor
            userId={matrixUser.id}
            compact
            onSaved={() => {
              fetchUsers();
            }}
            onCancel={() => setIsMatrixOpen(false)}
          />
        )}
      </Modal>

      {/* 6. User Activity History Drawer */}
      <Drawer
        title={
          <Flex orientation="horizontal" align="center" gap={8}>
            <HistoryOutlined style={{ color: '#0284c7' }} />
            <span>Activity Log: @{activityUser?.username}</span>
          </Flex>
        }
        open={isActivityOpen}
        onClose={() => setIsActivityOpen(false)}
        width={480}
      >
        {loadingActivity ? (
          <Text>Loading audit history...</Text>
        ) : activityLogs.length === 0 ? (
          <Alert message="No recorded activity yet for this account." type="info" />
        ) : (
          <Timeline
            items={activityLogs.map((log) => ({
              color: (log.action || '').includes('delete') ? 'red' : (log.action || '').includes('login') ? 'green' : 'blue',
              children: (
                <div>
                  <Flex orientation="horizontal" justify="space-between" align="center">
                    <Tag color="blue" style={{ borderRadius: 6, fontWeight: 700, fontSize: 10 }}>
                      {(log.action || 'ACTION').toUpperCase()}
                    </Tag>
                    <Text style={{ fontSize: 11, color: adminTheme.subtext }}>
                      {new Date(log.created_at).toLocaleString()}
                    </Text>
                  </Flex>
                  <Text style={{ fontSize: 12, color: adminTheme.text, display: 'block', marginTop: 4 }}>
                    Table: <code>{log.table_name}</code> (Record: {log.record_id || 'N/A'})
                  </Text>
                  <Text style={{ fontSize: 11, color: adminTheme.subtext }}>
                    IP: {log.ip_address || '127.0.0.1'}
                  </Text>
                </div>
              )
            }))}
          />
        )}
      </Drawer>
    </Space>
  );
};

export default UserManagement;
