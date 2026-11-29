import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Card,
  Table,
  Button,
  Input,
  Select,
  Tag,
  Space,
  Row,
  Col,
  Statistic,
  Typography,
  Modal,
  Form,
  InputNumber,
  message,
  Popconfirm,
  Tooltip,
  Badge,
  Divider,
  DatePicker,
  Flex,
  Alert,
  Tabs,
  Descriptions,
  List,
  Dropdown
} from 'antd';
import {
  PlusOutlined,
  SearchOutlined,
  ReloadOutlined,
  DeleteOutlined,
  EditOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  SyncOutlined,
  CloseCircleOutlined,
  ToolOutlined,
  DollarOutlined,
  CalendarOutlined,
  EyeOutlined,
  PrinterOutlined,
  DownloadOutlined,
  AlertOutlined,
  CheckOutlined,
  SettingOutlined,
  AppstoreOutlined,
  DownOutlined,
  FileExcelOutlined,
  ShopOutlined,
  BankOutlined,
  BarcodeOutlined,
  QrcodeOutlined
} from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import TableActionDropdown from '../../../components/common/TableActionDropdown';
import { formatCurrency } from '../../../utils/uiTheme';
import { useAdminTheme } from '../../../hooks/useAdminTheme';
import { useTranslation } from '../../../contexts/LanguageContext';
import { useAdminModules } from '../../../contexts/AdminModulesContext';
import useTableBulkSelection from '../../../hooks/useTableBulkSelection';
import ListBulkActionsBar from '../../../components/common/ListBulkActionsBar';

const { Text, Title, Paragraph } = Typography;
const { Option } = Select;
const { TextArea } = Input;

const STATUS_COLOR_MAP = {
  received: { color: 'default', label: 'Received' },
  checking: { color: 'processing', label: 'Checking' },
  repairing: { color: 'warning', label: 'Repairing' },
  waiting_parts: { color: 'error', label: 'Waiting Parts' },
  done: { color: 'success', label: 'Ready / Done' },
  completed: { color: 'success', label: 'Completed' },
  delivered: { color: 'purple', label: 'Delivered' },
  cancelled: { color: 'default', label: 'Cancelled' }
};

const RepairWorkspace = () => {
  const adminTheme = useAdminTheme();
  const { t } = useTranslation();
  const { isSubmoduleOpen } = useAdminModules();
  const isIntakeChecksOpen = isSubmoduleOpen('repair-intake-checks', true);
  const isMaintenanceOpen = isSubmoduleOpen('maintenance-schedules-toggle', true);
  const isDiagnosticsOpen = isSubmoduleOpen('repair-diagnostics-toggle', true);
  const location = useLocation();
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(location.search);
  const activeTabParam = searchParams.get('menu') || searchParams.get('tab') || 'repairs-list';

  // Navigation tab state
  const [activeTab, setActiveTab] = useState(() => {
    if (['repairs-list', 'repair-items', 'repair-checks', 'maintenance-schedules', 'repair-diagnostics', 'machine-types'].includes(activeTabParam)) {
      if (
        (activeTabParam === 'repair-checks' && !isIntakeChecksOpen) ||
        (activeTabParam === 'maintenance-schedules' && !isMaintenanceOpen) ||
        (activeTabParam === 'repair-diagnostics' && !isDiagnosticsOpen)
      ) {
        return 'repairs-list';
      }
      return activeTabParam;
    }
    return 'repairs-list';
  });

  useEffect(() => {
    const tab = searchParams.get('menu') || searchParams.get('tab');
    if (tab && ['repairs-list', 'repair-items', 'repair-checks', 'maintenance-schedules', 'repair-diagnostics', 'machine-types'].includes(tab)) {
      if (
        (tab === 'repair-checks' && !isIntakeChecksOpen) ||
        (tab === 'maintenance-schedules' && !isMaintenanceOpen) ||
        (tab === 'repair-diagnostics' && !isDiagnosticsOpen)
      ) {
        setActiveTab('repairs-list');
      } else {
        setActiveTab(tab);
      }
    }
  }, [location.search, isIntakeChecksOpen, isMaintenanceOpen, isDiagnosticsOpen]);

  // Tab switch handler
  const handleTabChange = (key) => {
    setActiveTab(key);
    const params = new URLSearchParams(location.search);
    params.set('module', 'repairs');
    params.set('menu', key);
    navigate({ search: params.toString() });
  };

  // Data States
  const [loading, setLoading] = useState(false);
  const [repairs, setRepairs] = useState([]);
  const [repairItems, setRepairItems] = useState([]);
  const [repairChecks, setRepairChecks] = useState([]);
  const [maintenances, setMaintenances] = useState([]);
  const [diagnostics, setDiagnostics] = useState([]);
  const [machineTypes, setMachineTypes] = useState([]);

  const repairSelection = useTableBulkSelection({ dataSource: repairs, rowKey: 'id' });
  const repairItemsSelection = useTableBulkSelection({ dataSource: repairItems, rowKey: 'id' });
  const repairChecksSelection = useTableBulkSelection({ dataSource: repairChecks, rowKey: 'id' });
  const maintenancesSelection = useTableBulkSelection({ dataSource: maintenances, rowKey: 'id' });
  const diagnosticsSelection = useTableBulkSelection({ dataSource: diagnostics, rowKey: 'code' });
  const machineTypesSelection = useTableBulkSelection({ dataSource: machineTypes, rowKey: 'id' });

  // BPAS Biller & Warehouse dynamic options
  const [billers, setBillers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [billerFilter, setBillerFilter] = useState('all');
  const [warehouseFilter, setWarehouseFilter] = useState('all');

  // KPIs
  const [metrics, setMetrics] = useState({
    totalJobs: 0,
    inProgress: 0,
    readyForDelivery: 0,
    delivered: 0,
    totalRevenue: 0,
    pendingChecks: 0,
    scheduledMaintenances: 0
  });

  // Filters & Pagination
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [total, setTotal] = useState(0);

  // Modals
  const [createRepairVisible, setCreateRepairVisible] = useState(false);
  const [statusModalVisible, setStatusModalVisible] = useState(false);
  const [viewModalVisible, setViewModalVisible] = useState(false);
  const [createMaintVisible, setCreateMaintVisible] = useState(false);
  const [selectedRepair, setSelectedRepair] = useState(null);

  const [repairForm] = Form.useForm();
  const [statusForm] = Form.useForm();
  const [maintForm] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);

  // Load BPAS Billers & Warehouses
  useEffect(() => {
    axios.get('/api/billers').then(res => {
      if (res.data?.data) setBillers(res.data.data);
    }).catch(() => {});

    axios.get('/api/warehouses').then(res => {
      if (res.data?.data) setWarehouses(res.data.data);
    }).catch(() => {});

    axios.get('/api/admin/repairs/sub/machine-types')
      .then(r => { if (r.data?.status) setMachineTypes(r.data.data || []); })
      .catch(() => {});
  }, []);

  // Fetch data based on active tab and filters
  const fetchData = async () => {
    setLoading(true);
    try {
      if (activeTab === 'repairs-list') {
        const res = await axios.get('/api/admin/repairs', {
          params: {
            page,
            limit: pageSize,
            search: search || undefined,
            status: statusFilter !== 'all' ? statusFilter : undefined,
            biller_id: billerFilter !== 'all' ? billerFilter : undefined,
            warehouse_id: warehouseFilter !== 'all' ? warehouseFilter : undefined
          }
        });
        if (res.data?.status) {
          setRepairs(res.data.data || []);
          setTotal(res.data.pagination?.total || 0);
          if (res.data.metrics) setMetrics(res.data.metrics);
        }
      } else if (activeTab === 'repair-items') {
        const res = await axios.get('/api/admin/repairs/sub/items', {
          params: { page, limit: pageSize, search: search || undefined }
        });
        if (res.data?.status) {
          setRepairItems(res.data.data || []);
          setTotal(res.data.pagination?.total || 0);
        }
      } else if (activeTab === 'repair-checks') {
        const res = await axios.get('/api/admin/repairs/sub/checks', {
          params: { page, limit: pageSize, search: search || undefined }
        });
        if (res.data?.status) {
          setRepairChecks(res.data.data || []);
          setTotal(res.data.pagination?.total || 0);
        }
      } else if (activeTab === 'maintenance-schedules') {
        const res = await axios.get('/api/admin/repairs/sub/maintenances', {
          params: { page, limit: pageSize, search: search || undefined }
        });
        if (res.data?.status) {
          setMaintenances(res.data.data || []);
          setTotal(res.data.pagination?.total || 0);
        }
      } else if (activeTab === 'repair-diagnostics') {
        const res = await axios.get('/api/admin/repairs/sub/diagnostics', {
          params: { search: search || undefined }
        });
        if (res.data?.status) {
          setDiagnostics(res.data.data || []);
          setTotal(res.data.data?.length || 0);
        }
      } else if (activeTab === 'machine-types') {
        const res = await axios.get('/api/admin/repairs/sub/machine-types');
        if (res.data?.status) {
          setMachineTypes(res.data.data || []);
          setTotal(res.data.data?.length || 0);
        }
      }
    } catch (err) {
      console.warn('[RepairWorkspace] Error loading data:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [activeTab, page, pageSize, statusFilter, billerFilter, warehouseFilter]);

  // Debounced search
  const isFirstSearch = useRef(true);
  useEffect(() => {
    if (isFirstSearch.current) {
      isFirstSearch.current = false;
      return;
    }
    const timer = setTimeout(() => {
      setPage(1);
      fetchData();
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  // Open Detailed Modal View
  const handleViewDetail = async (record) => {
    try {
      const res = await axios.get(`/api/admin/repairs/${record.id}`);
      if (res.data?.status && res.data?.data) {
        setSelectedRepair(res.data.data);
      } else {
        setSelectedRepair(record);
      }
    } catch (_) {
      setSelectedRepair(record);
    }
    setViewModalVisible(true);
  };

  // Status Updater
  const handleOpenStatusModal = (record) => {
    setSelectedRepair(record);
    statusForm.setFieldsValue({
      status: record.status || 'received',
      staff_note: ''
    });
    setStatusModalVisible(true);
  };

  const handleStatusSubmit = async (values) => {
    if (!selectedRepair) return;
    setSubmitting(true);
    try {
      const res = await axios.put(`/api/admin/repairs/${selectedRepair.id}/status`, values);
      if (res.data?.status) {
        message.success(t('status_updated', 'Repair status updated successfully!'));
        setStatusModalVisible(false);
        statusForm.resetFields();
        fetchData();
      }
    } catch (err) {
      message.error(err.response?.data?.message || err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Delete Repair
  const handleDeleteRepair = async (id) => {
    try {
      const res = await axios.delete(`/api/admin/repairs/${id}`);
      if (res.data?.status) {
        message.success(t('deleted', 'Repair ticket deleted successfully.'));
        fetchData();
      }
    } catch (err) {
      message.error(err.response?.data?.message || err.message);
    }
  };

  // Create Repair Intake Form Submit
  const handleCreateRepairSubmit = async (values) => {
    setSubmitting(true);
    try {
      const payload = {
        ...values,
        date: values.date ? values.date.format('YYYY-MM-DD HH:mm:ss') : undefined,
        receive_date: values.receive_date ? values.receive_date.format('YYYY-MM-DD HH:mm:ss') : undefined
      };
      const res = await axios.post('/api/admin/repairs', payload);
      if (res.data?.status) {
        message.success(t('created_ticket', 'Repair Intake Ticket created successfully!'));
        setCreateRepairVisible(false);
        repairForm.resetFields();
        fetchData();
      }
    } catch (err) {
      message.error(err.response?.data?.message || err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Create Maintenance Contract Submit
  const handleCreateMaintSubmit = async (values) => {
    setSubmitting(true);
    try {
      const payload = {
        ...values,
        maintenance_date: values.maintenance_date ? values.maintenance_date.format('YYYY-MM-DD') : undefined
      };
      const res = await axios.post('/api/admin/repairs/sub/maintenances', payload);
      if (res.data?.status) {
        message.success(t('maintenance_scheduled', 'Maintenance contract scheduled successfully!'));
        setCreateMaintVisible(false);
        maintForm.resetFields();
        if (activeTab === 'maintenance-schedules') fetchData();
      }
    } catch (err) {
      message.error(err.response?.data?.message || err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const renderStatusTag = (st) => {
    const config = STATUS_COLOR_MAP[st] || { color: 'default', label: st || 'Unknown' };
    return (
      <Tag color={config.color} style={{ fontWeight: 600, textTransform: 'capitalize' }}>
        {t(st, config.label)}
      </Tag>
    );
  };

  // Action Tasks Menu matching AURA_v1 btn-tasks
  const taskMenuItems = [
    {
      key: 'add-repair',
      icon: <PlusOutlined />,
      label: t('new_repair_ticket', 'New Repair Intake Ticket'),
      onClick: () => setCreateRepairVisible(true)
    },
    {
      key: 'add-maint',
      icon: <CalendarOutlined />,
      label: t('add_maintenance_schedule', 'Add Maintenance Schedule'),
      onClick: () => setCreateMaintVisible(true)
    },
    { type: 'divider' },
    {
      key: 'export-excel',
      icon: <FileExcelOutlined style={{ color: '#10b981' }} />,
      label: t('export_to_excel', 'Export to Excel (CSV)'),
      onClick: () => {
        window.open('/api/admin/repairs?limit=500', '_blank');
        message.success('Exporting repair tickets to Excel...');
      }
    },
    {
      key: 'print-orders',
      icon: <PrinterOutlined style={{ color: '#0284c7' }} />,
      label: t('print_work_orders', 'Print Workshop Summary'),
      onClick: () => window.print()
    },
    {
      key: 'sync-repairs',
      icon: <ReloadOutlined />,
      label: t('sync_tickets', 'Sync Workshop Tickets'),
      onClick: () => {
        fetchData();
        message.success('Workshop tickets synchronization complete');
      }
    }
  ];

  // 1. REPAIR ORDERS COLUMNS
  const repairColumns = [
    {
      title: t('reference_no', 'Reference No'),
      dataIndex: 'reference_no',
      key: 'reference_no',
      render: (ref, r) => (
        <div
          className="cursor-pointer hover:text-rose-600 transition"
          onClick={() => handleViewDetail(r)}
        >
          <span style={{ fontWeight: 700, color: '#e11d48' }}>{ref}</span>
          <div style={{ fontSize: 11, color: '#94a3b8' }}>
            {r.date ? new Date(r.date).toLocaleDateString() : '—'}
          </div>
        </div>
      )
    },
    {
      title: t('customer', 'Customer / Phone'),
      key: 'customer',
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{r.customer || 'General Client'}</div>
          {r.phone && (
            <div style={{ fontSize: 11, color: '#64748b' }}>
              <span role="img" aria-label="phone">📞</span> {r.phone}
            </div>
          )}
        </div>
      )
    },
    {
      title: t('machine_type', 'Equipment / Brand'),
      key: 'device',
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 500 }}>{r.machine_type_name || 'Machine'}</div>
          {(r.brand_name || r.model_name) && (
            <div style={{ fontSize: 11, color: '#94a3b8' }}>
              {[r.brand_name, r.model_name].filter(Boolean).join(' - ')}
            </div>
          )}
        </div>
      )
    },
    {
      title: t('serial_imei', 'Serial / IMEI'),
      dataIndex: 'imei_number',
      key: 'imei_number',
      render: (imei) => (
        <span style={{ fontFamily: 'monospace', fontSize: 12 }}>
          {imei || <Text type="secondary">-</Text>}
        </span>
      )
    },
    {
      title: t('defect_note', 'Defect / Symptom'),
      dataIndex: 'note',
      key: 'note',
      ellipsis: true,
      render: (txt) => txt || <Text type="secondary">-</Text>
    },
    {
      title: t('grand_total', 'Amount'),
      dataIndex: 'grand_total',
      key: 'grand_total',
      align: 'right',
      render: (amt) => (
        <span style={{ fontWeight: 700, color: '#16a34a' }}>
          {formatCurrency(amt || 0)}
        </span>
      )
    },
    {
      title: t('status', 'Status'),
      dataIndex: 'status',
      key: 'status',
      align: 'center',
      render: (st) => renderStatusTag(st)
    },
    {
      title: t('actions', 'Actions'),
      key: 'actions',
      align: 'center',
      render: (_, r) => (
        <TableActionDropdown
          items={[
            {
              key: 'view',
              label: t('view_details', 'View Job Card'),
              icon: <EyeOutlined />,
              onClick: () => handleViewDetail(r)
            },
            {
              key: 'status',
              label: t('change_status', 'Change Status'),
              icon: <SyncOutlined />,
              onClick: () => handleOpenStatusModal(r)
            },
            {
              type: 'divider'
            },
            {
              key: 'delete',
              label: t('delete', 'Delete Ticket'),
              icon: <DeleteOutlined />,
              danger: true,
              onClick: () => {
                Modal.confirm({
                  title: t('confirm_delete', 'Delete Repair Ticket?'),
                  content: `Are you sure you want to delete repair ticket ${r.reference_no}?`,
                  okText: t('delete', 'Delete'),
                  okType: 'danger',
                  onOk: () => handleDeleteRepair(r.id)
                });
              }
            }
          ]}
        />
      )
    }
  ];

  // 2. REPAIR ITEMS COLUMNS
  const itemColumns = [
    {
      title: t('part_code', 'Part Code'),
      dataIndex: 'product_code',
      key: 'product_code',
      render: (code) => <Tag color="blue">{code || 'N/A'}</Tag>
    },
    {
      title: t('part_name', 'Part / Labor Description'),
      dataIndex: 'product_name',
      key: 'product_name',
      render: (name, r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{name}</div>
          {r.problem_note && <Text type="secondary" style={{ fontSize: 12 }}>{r.problem_note}</Text>}
        </div>
      )
    },
    {
      title: t('repair_ref', 'Repair Ticket'),
      dataIndex: 'repair_reference',
      key: 'repair_reference',
      render: (ref) => <span style={{ fontWeight: 500 }}>{ref || 'N/A'}</span>
    },
    {
      title: t('unit_price', 'Unit Price'),
      dataIndex: 'unit_price',
      key: 'unit_price',
      align: 'right',
      render: (p) => formatCurrency(p || 0)
    },
    {
      title: t('qty', 'Quantity'),
      dataIndex: 'quantity',
      key: 'quantity',
      align: 'center',
      render: (q) => <Badge count={q || 1} overflowCount={999} style={{ backgroundColor: '#0284c7' }} />
    },
    {
      title: t('subtotal', 'Subtotal'),
      dataIndex: 'subtotal',
      key: 'subtotal',
      align: 'right',
      render: (sub) => <span style={{ fontWeight: 700 }}>{formatCurrency(sub || 0)}</span>
    },
    {
      title: t('warranty', 'Warranty'),
      dataIndex: 'warranty',
      key: 'warranty',
      render: (w) => (w ? <Tag color="purple">{w}</Tag> : <Text type="secondary">-</Text>)
    }
  ];

  // 3. REPAIR CHECKS COLUMNS
  const checkColumns = [
    {
      title: t('check_ref', 'Check Ref'),
      dataIndex: 'reference_no',
      key: 'reference_no',
      render: (ref) => <span style={{ fontWeight: 700, color: '#0284c7' }}>{ref}</span>
    },
    {
      title: t('customer', 'Customer'),
      dataIndex: 'customer',
      key: 'customer',
      render: (c) => c || 'Client'
    },
    {
      title: t('equipment', 'Equipment / Brand'),
      key: 'equip',
      render: (_, r) => [r.brand_name, r.model_name].filter(Boolean).join(' ') || 'Device'
    },
    {
      title: t('check_status', 'Diagnostic Status'),
      dataIndex: 'status',
      key: 'status',
      render: (st) => renderStatusTag(st)
    },
    {
      title: t('technician_note', 'Inspection Finding'),
      dataIndex: 'note',
      key: 'note',
      ellipsis: true,
      render: (n) => n || <Text type="secondary">All standard tests passed</Text>
    }
  ];

  // 4. MAINTENANCE CONTRACTS COLUMNS
  const maintenanceColumns = [
    {
      title: t('reference_no', 'Reference No'),
      dataIndex: 'reference_no',
      key: 'reference_no',
      render: (ref) => <span style={{ fontWeight: 700, color: '#e11d48' }}>{ref}</span>
    },
    {
      title: t('customer', 'Client / Location'),
      dataIndex: 'customer',
      key: 'customer',
      render: (c, r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{c || 'Contract Partner'}</div>
          {r.location_name && <div style={{ fontSize: 11, color: '#64748b' }}>{r.location_name}</div>}
        </div>
      )
    },
    {
      title: t('service_cadence', 'Cadence / Frequency'),
      dataIndex: 'frequency',
      key: 'frequency',
      render: (f) => <Tag color="cyan">{f || 'Monthly'}</Tag>
    },
    {
      title: t('next_service_date', 'Next Service Date'),
      dataIndex: 'maintenance_date',
      key: 'maintenance_date',
      render: (d) => (
        <span style={{ fontWeight: 600 }}>
          {d ? new Date(d).toLocaleDateString() : 'Scheduled'}
        </span>
      )
    },
    {
      title: t('contract_fee', 'Contract Fee'),
      dataIndex: 'amount',
      key: 'amount',
      align: 'right',
      render: (amt) => (
        <span style={{ fontWeight: 700, color: '#16a34a' }}>
          {formatCurrency(amt || 0)}
        </span>
      )
    },
    {
      title: t('status', 'Status'),
      dataIndex: 'status',
      key: 'status',
      render: (st) => renderStatusTag(st || 'pending')
    }
  ];

  // 5. DIAGNOSTICS TROUBLE CODES
  const diagnosticColumns = [
    {
      title: t('code', 'Trouble Code'),
      dataIndex: 'code',
      key: 'code',
      render: (c) => <Tag color="magenta" style={{ fontWeight: 700 }}>{c}</Tag>
    },
    {
      title: t('name', 'Symptom / Description'),
      dataIndex: 'name',
      key: 'name',
      render: (n) => <span style={{ fontWeight: 600 }}>{n}</span>
    },
    {
      title: t('category', 'Category'),
      dataIndex: 'category',
      key: 'category',
      render: (cat) => <Tag color="blue">{cat || 'Mechanical'}</Tag>
    },
    {
      title: t('standard_labor_hrs', 'Est. Labor Hours'),
      dataIndex: 'standard_hours',
      key: 'standard_hours',
      render: (h) => `${h || 1.5} hrs`
    }
  ];

  // 6. MACHINE TYPES COLUMNS
  const machineTypeColumns = [
    {
      title: '#',
      dataIndex: 'id',
      key: 'id',
      width: 60
    },
    {
      title: t('name', 'Machine / Equipment Type'),
      dataIndex: 'name',
      key: 'name',
      render: (n) => <span style={{ fontWeight: 700 }}>{n}</span>
    },
    {
      title: t('price_group', 'Standard Labor Rate Group'),
      dataIndex: 'price_group_id',
      key: 'price_group_id',
      render: (g) => <Tag color="geekblue">Rate Tier #{g || 1}</Tag>
    }
  ];

  // Submodule Tab Items matching AURA_v1
  const tabItems = useMemo(() => {
    const items = [
      {
        key: 'repairs-list',
        label: (
          <span>
            <ToolOutlined /> {t('repair_orders', 'Repairs & Service Orders')}
          </span>
        )
      },
      {
        key: 'repair-items',
        label: (
          <span>
            <AppstoreOutlined /> {t('repair_items', 'Spare Parts & Workshop Items')}
          </span>
        )
      }
    ];

    if (isIntakeChecksOpen) {
      items.push({
        key: 'repair-checks',
        label: (
          <span>
            <CheckCircleOutlined /> {t('repair_checks', 'Intake Inspection Checks')}
          </span>
        )
      });
    }

    if (isMaintenanceOpen) {
      items.push({
        key: 'maintenance-schedules',
        label: (
          <span>
            <CalendarOutlined /> {t('maintenance_schedules', 'Scheduled Maintenance Contracts')}
          </span>
        )
      });
    }

    if (isDiagnosticsOpen) {
      items.push({
        key: 'repair-diagnostics',
        label: (
          <span>
            <AlertOutlined /> {t('diagnostics', 'Diagnostics & Trouble Codes')}
          </span>
        )
      });
    }

    items.push({
      key: 'machine-types',
      label: (
        <span>
          <SettingOutlined /> {t('machine_types', 'Machine & Device Types')}
        </span>
      )
    });

    return items;
  }, [isIntakeChecksOpen, isMaintenanceOpen, isDiagnosticsOpen, t]);

  const currentBillerName = useMemo(() => {
    if (billerFilter === 'all') return t('all_billers', 'All Billers');
    const found = billers.find(b => String(b.id) === String(billerFilter));
    return found ? (found.name || found.company) : `Biller #${billerFilter}`;
  }, [billerFilter, billers, t]);

  const currentWarehouseName = useMemo(() => {
    if (warehouseFilter === 'all') return t('all_warehouses', 'All Warehouses');
    const found = warehouses.find(w => String(w.id) === String(warehouseFilter));
    return found ? found.name : `Yard #${warehouseFilter}`;
  }, [warehouseFilter, warehouses, t]);

  return (
    <div style={{ padding: '20px 24px', background: adminTheme?.isDark ? '#0f172a' : '#f8fafc', minHeight: '100vh' }}>
      {/* ======================================================== */}
      {/* 1. BPAS OFFICIAL CONTROL VIEW HEADER (breadcrumb-header)  */}
      {/* ======================================================== */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs mb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="p-2.5 rounded-xl bg-rose-50 text-rose-600 text-xl border border-rose-100">
              <ToolOutlined />
            </span>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 leading-tight">
                Repairs & Maintenance Workshop
              </h1>
              <span className="text-xs text-rose-700 font-bold">
                វិស្វកម្មជួសជុល និងថែទាំម៉ាស៊ីន (AURA_v1 Control View) — ({currentBillerName}) ({currentWarehouseName})
              </span>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-1.5">
            គ្រប់គ្រងសំបុត្រទទួលជួសជុល (Intake), ការត្រួតពិនិត្យរោគវិនិច្ឆ័យ (Diagnostics), ការផ្លាស់ប្តូរគ្រឿងបន្លាស់ (Spare Parts), និងកិច្ចសន្យាថែទាំតាមកាលកំណត់
          </p>
        </div>

        {/* BPAS Tasks Action Menu & Control Selectors */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Dynamic Biller Selector */}
          <Select
            value={billerFilter}
            onChange={setBillerFilter}
            style={{ width: 175 }}
            size="middle"
          >
            <Option value="all">🏢 {t('all_billers', 'All Billers')}</Option>
            {billers.map(b => (
              <Option key={b.id} value={String(b.id)}>
                {b.name || b.company}
              </Option>
            ))}
          </Select>

          {/* Dynamic Warehouse Selector */}
          <Select
            value={warehouseFilter}
            onChange={setWarehouseFilter}
            style={{ width: 175 }}
            size="middle"
          >
            <Option value="all">🏭 {t('all_warehouses', 'All Warehouses')}</Option>
            {warehouses.map(w => (
              <Option key={w.id} value={String(w.id)}>
                {w.name}
              </Option>
            ))}
          </Select>

          {/* Action Tasks Dropdown */}
          <Dropdown menu={{ items: taskMenuItems }} placement="bottomRight">
            <Button
              type="primary"
              className="bg-rose-600 hover:bg-rose-700 flex items-center gap-1.5 font-bold"
            >
              <span>Actions</span>
              <DownOutlined style={{ fontSize: 11 }} />
            </Button>
          </Dropdown>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 2. LIVE KPI METRICS                                      */}
      {/* ======================================================== */}
      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={24} sm={12} md={8} lg={4}>
          <Card size="small" bordered={false} style={{ borderRadius: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
            <Statistic
              title={<span style={{ fontSize: 13, color: '#64748b' }}>{t('total_repairs', 'Total Repairs')}</span>}
              value={metrics.totalJobs}
              valueStyle={{ color: '#0f172a', fontWeight: 700 }}
              prefix={<ToolOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8} lg={4}>
          <Card size="small" bordered={false} style={{ borderRadius: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
            <Statistic
              title={<span style={{ fontSize: 13, color: '#64748b' }}>{t('in_repair', 'Repairing')}</span>}
              value={metrics.inProgress}
              valueStyle={{ color: '#eab308' }}
              prefix={<SyncOutlined spin />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8} lg={4}>
          <Card size="small" bordered={false} style={{ borderRadius: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
            <Statistic
              title={<span style={{ fontSize: 13, color: '#64748b' }}>{t('ready_done', 'Ready / Done')}</span>}
              value={metrics.readyForDelivery}
              valueStyle={{ color: '#16a34a' }}
              prefix={<CheckCircleOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8} lg={4}>
          <Card size="small" bordered={false} style={{ borderRadius: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
            <Statistic
              title={<span style={{ fontSize: 13, color: '#64748b' }}>{t('delivered', 'Delivered')}</span>}
              value={metrics.delivered}
              valueStyle={{ color: '#8b5cf6' }}
              prefix={<CheckOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8} lg={4}>
          <Card size="small" bordered={false} style={{ borderRadius: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
            <Statistic
              title={<span style={{ fontSize: 13, color: '#64748b' }}>{t('scheduled_maintenances', 'Maintenances')}</span>}
              value={metrics.scheduledMaintenances}
              valueStyle={{ color: '#e11d48' }}
              prefix={<CalendarOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8} lg={4}>
          <Card size="small" bordered={false} style={{ borderRadius: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
            <Statistic
              title={<span style={{ fontSize: 13, color: '#64748b' }}>{t('total_revenue', 'Repair Revenue')}</span>}
              value={metrics.totalRevenue}
              precision={2}
              valueStyle={{ color: '#059669', fontWeight: 700 }}
              prefix={<DollarOutlined />}
            />
          </Card>
        </Col>
      </Row>

      {/* ======================================================== */}
      {/* 3. MAIN WORKSPACE TABS & DATA VIEWS                      */}
      {/* ======================================================== */}
      <Card
        bordered={false}
        style={{ borderRadius: 12, boxShadow: '0 4px 16px rgba(0,0,0,0.05)' }}
      >
        <Tabs
          activeKey={activeTab}
          onChange={handleTabChange}
          type="line"
          items={tabItems}
        />

        {/* Filters Row */}
        <div style={{ marginBottom: 16, marginTop: 8 }}>
          <Flex justify="space-between" align="center" wrap="wrap" gap={12}>
            <Space wrap>
              <Input
                placeholder={t('search_repairs_placeholder', 'Search reference, customer, phone, IMEI, notes...')}
                prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                allowClear
                style={{ width: 320, borderRadius: 8 }}
              />
              {activeTab === 'repairs-list' && (
                <Select
                  value={statusFilter}
                  onChange={setStatusFilter}
                  style={{ width: 160, borderRadius: 8 }}
                >
                  <Option value="all">{t('all_statuses', 'All Statuses')}</Option>
                  <Option value="received">Received</Option>
                  <Option value="checking">Checking</Option>
                  <Option value="repairing">Repairing</Option>
                  <Option value="waiting_parts">Waiting Parts</Option>
                  <Option value="done">Ready / Done</Option>
                  <Option value="delivered">Delivered</Option>
                </Select>
              )}
            </Space>

            <Space>
              <Button icon={<ReloadOutlined />} onClick={fetchData} loading={loading}>
                {t('refresh', 'Refresh')}
              </Button>
            </Space>
          </Flex>
        </div>

        {/* Tab 1: Repair Orders */}
        {activeTab === 'repairs-list' && (
          <>
            <ListBulkActionsBar
              selectedCount={repairSelection.selectedCount}
              totalCount={total || repairs.length}
              itemLabel="repair tickets"
              onExportSelected={() => repairSelection.exportSelected({ columns: repairColumns, fileName: 'aura_repairs' })}
              onBulkDelete={() =>
                repairSelection.runBulkDelete(
                  (id) => axios.delete(`/api/admin/repairs/${id}`),
                  { onRefresh: fetchData, entityLabel: 'repair ticket' }
                )
              }
              bulkDeleting={repairSelection.bulkDeleting}
              onClear={repairSelection.clearSelection}
            />
            <Table
              columns={repairColumns}
              dataSource={repairs}
              rowKey="id"
              rowSelection={repairSelection.rowSelection}
              loading={loading}
              pagination={{
                current: page,
                pageSize,
                total,
                showSizeChanger: true,
                onChange: (p, ps) => { setPage(p); setPageSize(ps); },
                showTotal: (tot) => `Total ${tot} Repair Orders`
              }}
            />
          </>
        )}

        {/* Tab 2: Spare Parts & Used Items */}
        {activeTab === 'repair-items' && (
          <>
            <ListBulkActionsBar
              selectedCount={repairItemsSelection.selectedCount}
              totalCount={total || repairItems.length}
              itemLabel="spare parts items"
              onExportSelected={() => repairItemsSelection.exportSelected({ columns: itemColumns, fileName: 'aura_repair_items' })}
              onClear={repairItemsSelection.clearSelection}
            />
            <Table
              columns={itemColumns}
              dataSource={repairItems}
              rowKey="id"
              rowSelection={repairItemsSelection.rowSelection}
              loading={loading}
              pagination={{
                current: page,
                pageSize,
                total,
                showSizeChanger: true,
                onChange: (p, ps) => { setPage(p); setPageSize(ps); },
                showTotal: (tot) => `Total ${tot} Spare Parts Line Items`
              }}
            />
          </>
        )}

        {/* Tab 3: Intake Inspection Checks */}
        {activeTab === 'repair-checks' && (
          <>
            <ListBulkActionsBar
              selectedCount={repairChecksSelection.selectedCount}
              totalCount={total || repairChecks.length}
              itemLabel="intake checks"
              onExportSelected={() => repairChecksSelection.exportSelected({ columns: checkColumns, fileName: 'aura_repair_checks' })}
              onClear={repairChecksSelection.clearSelection}
            />
            <Table
              columns={checkColumns}
              dataSource={repairChecks}
              rowKey="id"
              rowSelection={repairChecksSelection.rowSelection}
              loading={loading}
              pagination={{
                current: page,
                pageSize,
                total,
                showSizeChanger: true,
                onChange: (p, ps) => { setPage(p); setPageSize(ps); },
                showTotal: (tot) => `Total ${tot} Intake Checks`
              }}
            />
          </>
        )}

        {/* Tab 4: Scheduled Maintenance Contracts */}
        {activeTab === 'maintenance-schedules' && (
          <>
            <ListBulkActionsBar
              selectedCount={maintenancesSelection.selectedCount}
              totalCount={total || maintenances.length}
              itemLabel="maintenance contracts"
              onExportSelected={() => maintenancesSelection.exportSelected({ columns: maintenanceColumns, fileName: 'aura_maintenance_schedules' })}
              onClear={maintenancesSelection.clearSelection}
            />
            <Table
              columns={maintenanceColumns}
              dataSource={maintenances}
              rowKey="id"
              rowSelection={maintenancesSelection.rowSelection}
              loading={loading}
              pagination={{
                current: page,
                pageSize,
                total,
                showSizeChanger: true,
                onChange: (p, ps) => { setPage(p); setPageSize(ps); },
                showTotal: (tot) => `Total ${tot} Maintenance Contracts`
              }}
            />
          </>
        )}

        {/* Tab 5: Trouble Codes & Diagnostics */}
        {activeTab === 'repair-diagnostics' && (
          <>
            <ListBulkActionsBar
              selectedCount={diagnosticsSelection.selectedCount}
              totalCount={diagnostics.length}
              itemLabel="diagnostic codes"
              onExportSelected={() => diagnosticsSelection.exportSelected({ columns: diagnosticColumns, fileName: 'aura_repair_diagnostics' })}
              onClear={diagnosticsSelection.clearSelection}
            />
            <Table
              columns={diagnosticColumns}
              dataSource={diagnostics}
              rowKey="code"
              rowSelection={diagnosticsSelection.rowSelection}
              loading={loading}
              pagination={false}
            />
          </>
        )}

        {/* Tab 6: Machine Types */}
        {activeTab === 'machine-types' && (
          <>
            <ListBulkActionsBar
              selectedCount={machineTypesSelection.selectedCount}
              totalCount={machineTypes.length}
              itemLabel="machine types"
              onExportSelected={() => machineTypesSelection.exportSelected({ columns: machineTypeColumns, fileName: 'aura_machine_types' })}
              onClear={machineTypesSelection.clearSelection}
            />
            <Table
              columns={machineTypeColumns}
              dataSource={machineTypes}
              rowKey="id"
              rowSelection={machineTypesSelection.rowSelection}
              loading={loading}
              pagination={false}
            />
          </>
        )}
      </Card>

      {/* ======================================================== */}
      {/* 4. MODAL 1: Create Repair Intake Ticket                   */}
      {/* ======================================================== */}
      <Modal
        title={
          <Space>
            <ToolOutlined style={{ color: '#e11d48' }} />
            <span>{t('new_repair_ticket', 'Create Repair Intake Ticket')}</span>
          </Space>
        }
        open={createRepairVisible}
        onCancel={() => setCreateRepairVisible(false)}
        onOk={() => repairForm.submit()}
        confirmLoading={submitting}
        width={720}
        destroyOnClose
      >
        <Form
          form={repairForm}
          layout="vertical"
          onFinish={handleCreateRepairSubmit}
          initialValues={{
            customer_id: 156,
            machine_type_id: 1,
            date: undefined,
            warranty: '30 Days Standard'
          }}
        >
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="customer_id"
                label={t('customer', 'Customer / Client')}
                rules={[{ required: true, message: 'Please select customer' }]}
              >
                <Select placeholder="Select customer">
                  <Option value={156}>Market ABC (098765432)</Option>
                  <Option value={170}>Hokaido (121321)</Option>
                  <Option value={2}>General Customer</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="phone" label={t('phone', 'Contact Phone')}>
                <Input placeholder="e.g. 098 765 432" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={8}>
              <Form.Item
                name="machine_type_id"
                label={t('machine_type', 'Machine / Equipment Type')}
                rules={[{ required: true }]}
              >
                <Select placeholder="Select machine type">
                  {machineTypes.map((mt) => (
                    <Option key={mt.id} value={mt.id}>{mt.name}</Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="brand_id" label={t('brand', 'Brand')}>
                <Select placeholder="Select brand" allowClear>
                  <Option value={1}>DeLonghi</Option>
                  <Option value={2}>La Marzocco</Option>
                  <Option value={3}>Nuova Simonelli</Option>
                  <Option value={4}>Epson / Sunmi</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="imei_number" label={t('serial_imei', 'Serial / IMEI / Barcode')}>
                <Input placeholder="Serial / Asset Tag #" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="note"
            label={t('defect_symptoms', 'Reported Defect & Customer Symptoms')}
            rules={[{ required: true, message: 'Please describe the fault symptom' }]}
          >
            <TextArea rows={3} placeholder="Describe issue (e.g. water leakage, high pressure pump error, screen display glitch...)" />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="staff_note" label={t('technician_initial_note', 'Technician Intake Notes')}>
                <TextArea rows={2} placeholder="Physical condition, missing parts, accessories received..." />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="warranty" label={t('warranty_terms', 'Warranty Terms')}>
                <Input placeholder="e.g. 30 Days Workshop Warranty" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      {/* ======================================================== */}
      {/* 5. MODAL 2: Change Status & Technician Log               */}
      {/* ======================================================== */}
      <Modal
        title={
          <Space>
            <SyncOutlined style={{ color: '#0284c7' }} />
            <span>{t('update_repair_status', 'Update Repair Stage & Note')}</span>
          </Space>
        }
        open={statusModalVisible}
        onCancel={() => setStatusModalVisible(false)}
        onOk={() => statusForm.submit()}
        confirmLoading={submitting}
        destroyOnClose
      >
        <Form form={statusForm} layout="vertical" onFinish={handleStatusSubmit}>
          <Form.Item name="status" label={t('status', 'Repair Stage')} rules={[{ required: true }]}>
            <Select>
              <Option value="received">Received (Awaiting Inspection)</Option>
              <Option value="checking">Checking (Diagnostics in Progress)</Option>
              <Option value="repairing">Repairing (Work Ongoing)</Option>
              <Option value="waiting_parts">Waiting Parts (Spare On Order)</Option>
              <Option value="done">Ready / Done (Tested & Working)</Option>
              <Option value="delivered">Delivered (Handed to Customer)</Option>
              <Option value="cancelled">Cancelled</Option>
            </Select>
          </Form.Item>
          <Form.Item name="staff_note" label={t('technician_progress_note', 'Technician Progress Note / Action Log')}>
            <TextArea rows={3} placeholder="Describe parts replaced, tests conducted, calibration status..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* ======================================================== */}
      {/* 6. MODAL 3: AUTHENTIC BILINGUAL PRINTABLE MODAL VIEW     */}
      {/* (modal_view.php: វិក្កយបត្រជួសជុល REPAIR INVOICE)           */}
      {/* ======================================================== */}
      <Modal
        open={viewModalVisible}
        onCancel={() => setViewModalVisible(false)}
        width={780}
        footer={[
          <Button key="close" onClick={() => setViewModalVisible(false)}>
            {t('close', 'Close')}
          </Button>,
          <Button
            key="print"
            type="primary"
            icon={<PrinterOutlined />}
            style={{ background: '#e11d48', borderColor: '#e11d48' }}
            onClick={() => window.print()}
          >
            {t('print', 'Print Invoice / Job Sheet')}
          </Button>
        ]}
        destroyOnClose
      >
        {selectedRepair && (
          <div id="print-repair-job-sheet" className="p-3 text-slate-800 font-sans">
            {/* Header Letterhead */}
            <div className="text-center border-b border-slate-200 pb-3 mb-4">
              <h2 className="text-xl font-black uppercase tracking-wider text-slate-900 mb-0.5">
                {selectedRepair.biller || 'AURA SPECIALTY COFFEE CO., LTD.'}
              </h2>
              <p className="text-xs text-slate-500 mb-1">
                No. 128, Preah Norodom Blvd, Daun Penh, Phnom Penh, Cambodia &bull; Tel: +855 23 888 999
              </p>
              <div className="inline-block px-4 py-1 bg-rose-50 border border-rose-200 rounded-lg mt-1">
                <h3 className="text-base font-extrabold text-rose-700 uppercase tracking-wide mb-0">
                  វិក្កយបត្រជួសជុល &bull; REPAIR INVOICE & JOB CARD
                </h3>
              </div>
            </div>

            {/* Bilingual Metadata Tables */}
            <div className="grid grid-cols-2 gap-4 text-xs mb-4 bg-slate-50 p-3.5 rounded-xl border border-slate-200/70">
              <div>
                <table className="w-full">
                  <tbody>
                    <tr>
                      <td className="py-1 text-slate-500 font-medium">អតិថិជន Customer:</td>
                      <td className="py-1 font-bold text-slate-900">{selectedRepair.customer || 'General Client'}</td>
                    </tr>
                    <tr>
                      <td className="py-1 text-slate-500 font-medium">ទូរស័ព្ទ Tel:</td>
                      <td className="py-1 font-semibold">{selectedRepair.phone || '—'}</td>
                    </tr>
                    <tr>
                      <td className="py-1 text-slate-500 font-medium">ម៉ាក Brand:</td>
                      <td className="py-1 font-semibold">{selectedRepair.brand_name || '—'}</td>
                    </tr>
                    <tr>
                      <td className="py-1 text-slate-500 font-medium">ម៉ូដែល Model:</td>
                      <td className="py-1 font-semibold">{selectedRepair.model_name || '—'}</td>
                    </tr>
                    <tr>
                      <td className="py-1 text-slate-500 font-medium">លេខសម្គាល់ IMEI/Serial:</td>
                      <td className="py-1 font-mono font-bold text-slate-800">{selectedRepair.imei_number || '—'}</td>
                    </tr>
                    <tr>
                      <td className="py-1 text-slate-500 font-medium">ប្រភេទម៉ាស៊ីន Equipment:</td>
                      <td className="py-1 font-semibold text-rose-700">{selectedRepair.machine_type_name || 'Coffee/POS Equipment'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div>
                <table className="w-full text-right">
                  <tbody>
                    <tr>
                      <td className="py-1 text-slate-500 font-medium">លេខវិក្កយបត្រ Ref No:</td>
                      <td className="py-1 font-black text-rose-700">{selectedRepair.reference_no}</td>
                    </tr>
                    {selectedRepair.check_reference_no && (
                      <tr>
                        <td className="py-1 text-slate-500 font-medium">លេខត្រួតពិនិត្យ Check Ref:</td>
                        <td className="py-1 font-bold text-slate-700">{selectedRepair.check_reference_no}</td>
                      </tr>
                    )}
                    <tr>
                      <td className="py-1 text-slate-500 font-medium">កាលបរិច្ឆេទ Date:</td>
                      <td className="py-1 font-semibold">
                        {selectedRepair.date ? new Date(selectedRepair.date).toLocaleDateString() : '—'}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1 text-slate-500 font-medium">កាលបរិច្ឆេទទទួល Receive Date:</td>
                      <td className="py-1 font-semibold">
                        {selectedRepair.receive_date ? new Date(selectedRepair.receive_date).toLocaleDateString() : '—'}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1 text-slate-500 font-medium">សាខា / Yard:</td>
                      <td className="py-1 font-semibold">{selectedRepair.warehouse_name || 'Main HQ Workshop'}</td>
                    </tr>
                    <tr>
                      <td className="py-1 text-slate-500 font-medium">ស្ថានភាព Status:</td>
                      <td className="py-1">{renderStatusTag(selectedRepair.status)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Symptom & Defect Description */}
            <div className="mb-4 bg-amber-50/70 border border-amber-200/80 p-3 rounded-xl text-xs">
              <span className="font-bold text-amber-900 block mb-0.5">
                ⚠️ រោគសញ្ញាខូច / Reported Problem:
              </span>
              <p className="text-slate-700 mb-0">
                {selectedRepair.note || 'General servicing and overhaul required.'}
              </p>
            </div>

            {/* Replaced Parts & Labor Items Table */}
            <div className="mb-4">
              <h4 className="text-xs font-black uppercase text-slate-700 tracking-wider mb-2">
                គ្រឿងបន្លាស់ និងថ្លៃសេវាជួសជុល &bull; SPARE PARTS & WORKSHOP SERVICES
              </h4>
              <table className="w-full text-xs border border-slate-200 rounded-lg overflow-hidden">
                <thead className="bg-slate-100 text-slate-700 font-bold">
                  <tr>
                    <th className="p-2 border-b border-slate-200 text-center w-10">#</th>
                    <th className="p-2 border-b border-slate-200 text-left">បរិយាយ Description</th>
                    <th className="p-2 border-b border-slate-200 text-center w-16">បរិមា Qty</th>
                    <th className="p-2 border-b border-slate-200 text-right w-24">តម្លៃ Unit ($)</th>
                    <th className="p-2 border-b border-slate-200 text-right w-24">សរុប Subtotal ($)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedRepair.items && selectedRepair.items.length > 0 ? (
                    selectedRepair.items.map((it, idx) => (
                      <tr key={it.id || idx}>
                        <td className="p-2 text-center text-slate-400">{idx + 1}</td>
                        <td className="p-2">
                          <span className="font-bold text-slate-800">{it.product_name}</span>
                          {it.product_code && <span className="text-[11px] text-slate-400 ml-1">({it.product_code})</span>}
                          {it.warranty && <div className="text-[11px] text-rose-600 font-medium">Warranty: {it.warranty}</div>}
                          {it.comment && <div className="text-[11px] text-slate-500 italic">{it.comment}</div>}
                        </td>
                        <td className="p-2 text-center font-bold">{it.quantity || 1}</td>
                        <td className="p-2 text-right font-medium">${Number(it.unit_price || 0).toFixed(2)}</td>
                        <td className="p-2 text-right font-bold text-slate-900">${Number(it.subtotal || 0).toFixed(2)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="p-2 text-center text-slate-400">1</td>
                      <td className="p-2">
                        <span className="font-bold text-slate-800">Diagnostic Inspection & Technical Labor</span>
                        <div className="text-[11px] text-slate-500">Standard overhaul & testing labor service</div>
                      </td>
                      <td className="p-2 text-center font-bold">1</td>
                      <td className="p-2 text-right font-medium">${Number(selectedRepair.grand_total || 25).toFixed(2)}</td>
                      <td className="p-2 text-right font-bold text-slate-900">${Number(selectedRepair.grand_total || 25).toFixed(2)}</td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="bg-slate-50 font-bold border-t border-slate-200">
                  <tr>
                    <td colSpan={4} className="p-2 text-right text-slate-600">សរុបរួម &bull; GRAND TOTAL:</td>
                    <td className="p-2 text-right text-rose-700 font-black text-sm">
                      ${Number(selectedRepair.grand_total || 0).toFixed(2)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Technician Notes */}
            {selectedRepair.staff_note && (
              <div className="mb-4 bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-xs">
                <span className="font-bold text-slate-600 block mb-0.5">កំណត់សម្គាល់ជាង Technician Note:</span>
                <p className="text-slate-700 mb-0 font-sans">{selectedRepair.staff_note}</p>
              </div>
            )}

            {/* Dual Signature Blocks & QR Code */}
            <div className="pt-4 border-t border-slate-200 grid grid-cols-3 gap-4 items-end text-center text-xs">
              <div>
                <p className="font-bold text-slate-700 mb-14">ហត្ថលេខាអតិថិជន<br/><span className="text-[11px] font-normal text-slate-400">Customer Signature</span></p>
                <div className="w-32 border-b border-dashed border-slate-300 mx-auto" />
              </div>

              <div className="flex flex-col items-center">
                <div className="w-16 h-16 bg-white border border-slate-200 rounded-lg flex items-center justify-center p-1 shadow-2xs mb-1">
                  <QrcodeOutlined style={{ fontSize: 44, color: '#0f172a' }} />
                </div>
                <span className="text-[10px] text-slate-400 font-mono">REP-VERIFY-PASS</span>
              </div>

              <div>
                <p className="font-bold text-slate-700 mb-14">ហត្ថលេខាអ្នកទទួល / ជាង<br/><span className="text-[11px] font-normal text-slate-400">Technician Signature</span></p>
                <div className="w-32 border-b border-dashed border-slate-300 mx-auto" />
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* ======================================================== */}
      {/* 7. MODAL 4: Create Maintenance Contract Schedule          */}
      {/* ======================================================== */}
      <Modal
        title={
          <Space>
            <CalendarOutlined style={{ color: '#e11d48' }} />
            <span>{t('create_maintenance_schedule', 'Add Maintenance Schedule')}</span>
          </Space>
        }
        open={createMaintVisible}
        onCancel={() => setCreateMaintVisible(false)}
        onOk={() => maintForm.submit()}
        confirmLoading={submitting}
        destroyOnClose
      >
        <Form
          form={maintForm}
          layout="vertical"
          onFinish={handleCreateMaintSubmit}
          initialValues={{
            frequency: 'Monthly',
            term: 12,
            amount: 150,
            maintenance_status: 'pending'
          }}
        >
          <Form.Item
            name="customer_id"
            label={t('client_customer', 'Client / Customer')}
            rules={[{ required: true }]}
            initialValue={156}
          >
            <Select>
              <Option value={156}>Market ABC (098765432)</Option>
              <Option value={170}>Hokaido (121321)</Option>
              <Option value={2}>General Customer (02897424)</Option>
            </Select>
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="maintenance_date"
                label={t('first_visit_date', 'Next Scheduled Service Date')}
                rules={[{ required: true }]}
              >
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="frequency" label={t('cadence', 'Service Frequency')}>
                <Select>
                  <Option value="Monthly">Monthly Visit</Option>
                  <Option value="Quarterly">Quarterly Check</Option>
                  <Option value="Bi-Annual">Bi-Annual Overhaul</Option>
                  <Option value="Annual">Annual Maintenance</Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="term" label={t('contract_term_months', 'Contract Term (Months)')}>
                <InputNumber style={{ width: '100%' }} min={1} max={60} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="amount" label={t('contract_fee', 'Contract Fee')}>
                <InputNumber style={{ width: '100%' }} min={0} prefix="$" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="note" label={t('maintenance_notes', 'Maintenance Scope / Notes')}>
            <TextArea rows={3} placeholder="Preventive servicing scope, filter replacement, lubrication, safety test..." />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default RepairWorkspace;
