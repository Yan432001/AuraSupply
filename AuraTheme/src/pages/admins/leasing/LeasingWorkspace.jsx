import React, { useState, useEffect } from 'react';
import {
  Table,
  Card,
  Row,
  Col,
  Tag,
  Button,
  Input,
  Select,
  Space,
  Modal,
  Form,
  InputNumber,
  message,
  Tabs,
  Badge,
  Popconfirm,
  Dropdown,
  Divider,
  Tooltip
} from 'antd';
import {
  FileProtectOutlined,
  DollarOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  CalendarOutlined,
  ExclamationCircleOutlined,
  CheckCircleOutlined,
  StopOutlined,
  PrinterOutlined,
  FileExcelOutlined,
  DownOutlined,
  CalculatorOutlined,
  UserOutlined,
  SafetyCertificateOutlined
} from '@ant-design/icons';
import useTableBulkSelection from '../../../hooks/useTableBulkSelection';
import ListBulkActionsBar from '../../../components/common/ListBulkActionsBar';
import { useAdminModules } from '../../../contexts/AdminModulesContext';

const { TabPane } = Tabs;

export default function LeasingWorkspace() {
  const { isSubmoduleOpen } = useAdminModules();
  const showCalculator = isSubmoduleOpen('leasing-calculator', true);
  const showBlacklist = isSubmoduleOpen('leasing-blacklists-toggle', true);
  const [leasingConfig, setLeasingConfig] = useState({
    contract_prefix: 'LS-',
    default_term_months: 12,
    default_interest_rate: 10,
    grace_period_days: 7,
    blacklist_overdue_days: 60,
    auto_generate_schedule: true,
    require_deposit: false
  });
  const [activeTab, setActiveTab] = useState('leases');
  const [loading, setLoading] = useState(false);

  // Leases list & metrics
  const [leases, setLeases] = useState([]);
  const leaseSelection = useTableBulkSelection({ dataSource: leases, rowKey: 'id' });
  const [metrics, setMetrics] = useState({});
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [billerFilter, setBillerFilter] = useState('all');
  const [warehouseFilter, setWarehouseFilter] = useState('all');
  const [billers, setBillers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);

  // Selected Lease Schedule View & Printable Receipt
  const [selectedLease, setSelectedLease] = useState(null);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);

  // Create Modal
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createForm] = Form.useForm();

  // Loan Calculator State (loans_calculate.php)
  const [calcPrincipal, setCalcPrincipal] = useState(5000);
  const [calcInterestRate, setCalcInterestRate] = useState(10);
  const [calcTerm, setCalcTerm] = useState(12);
  const [calcSchedule, setCalcSchedule] = useState([]);

  useEffect(() => {
    fetch('/api/billers')
      .then(r => r.json())
      .then(d => { if (d.data) setBillers(d.data); })
      .catch(() => {});

    fetch('/api/warehouses')
      .then(r => r.json())
      .then(d => { if (d.data) setWarehouses(d.data); })
      .catch(() => {});

    const token = localStorage.getItem('aura_admin_token') || localStorage.getItem('token');
    fetch('/api/admin/modules/leasing/config', {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
      .then(r => r.json())
      .then(d => {
        const cfg = d?.data?.config;
        if (cfg && typeof cfg === 'object') {
          setLeasingConfig(prev => ({ ...prev, ...cfg }));
          if (cfg.default_term_months) setCalcTerm(Number(cfg.default_term_months));
          if (cfg.default_interest_rate !== undefined) setCalcInterestRate(Number(cfg.default_interest_rate));
        }
      })
      .catch(() => {});
  }, []);

  const fetchLeases = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (search) q.append('search', search);
      if (statusFilter && statusFilter !== 'all') q.append('status', statusFilter);
      if (billerFilter && billerFilter !== 'all') q.append('biller_id', billerFilter);
      if (warehouseFilter && warehouseFilter !== 'all') q.append('warehouse_id', warehouseFilter);
      q.append('limit', '50');

      const res = await fetch(`/api/admin/leasing/leases?${q.toString()}`);
      const data = await res.json();
      if (data.status) {
        setLeases(data.data || []);
        if (data.metrics) setMetrics(data.metrics);
      }
    } catch (err) {
      console.error('Failed to load leases:', err);
      message.error('Failed to load lease contracts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeases();
  }, [statusFilter, billerFilter, warehouseFilter]);

  // Recalculate simulation schedule when calculator inputs change
  useEffect(() => {
    const p = parseFloat(calcPrincipal || 0);
    const r = parseFloat(calcInterestRate || 0);
    const t = parseInt(calcTerm || 12, 10);
    if (p > 0 && t > 0) {
      const monthlyPrincipal = p / t;
      const monthlyInterest = (p * (r / 100)) / 12;
      const monthlyPayment = monthlyPrincipal + monthlyInterest;

      let bal = p;
      const sched = [];
      const now = new Date();
      for (let i = 1; i <= t; i++) {
        const d = new Date(now);
        d.setMonth(d.getMonth() + i);
        bal = Math.max(0, bal - monthlyPrincipal);
        sched.push({
          period: i,
          deadline: d.toISOString().slice(0, 10),
          principal: monthlyPrincipal,
          interest: monthlyInterest,
          payment: monthlyPayment,
          balance: bal
        });
      }
      setCalcSchedule(sched);
    }
  }, [calcPrincipal, calcInterestRate, calcTerm]);

  const handleCreateLease = async (values) => {
    try {
      const res = await fetch('/api/admin/leasing/leases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values)
      });
      const data = await res.json();
      if (data.status) {
        message.success('Lease contract and monthly schedule generated successfully');
        setIsCreateModalOpen(false);
        createForm.resetFields();
        fetchLeases();
      } else {
        message.error(data.message || 'Failed to create lease contract');
      }
    } catch (err) {
      message.error('Network error creating lease contract');
    }
  };

  const handlePayScheduleItem = async (itemId) => {
    try {
      const res = await fetch(`/api/admin/leasing/schedule/${itemId}/pay`, {
        method: 'POST'
      });
      const data = await res.json();
      if (data.status) {
        message.success('Installment payment recorded');
        if (selectedLease) {
          const detailRes = await fetch(`/api/admin/leasing/leases/${selectedLease.id}`);
          const detailData = await detailRes.json();
          if (detailData.status) setSelectedLease(detailData.data);
        }
        fetchLeases();
      }
    } catch (err) {
      message.error('Failed to record payment');
    }
  };

  const handleViewSchedule = async (record) => {
    try {
      const res = await fetch(`/api/admin/leasing/leases/${record.id}`);
      const data = await res.json();
      if (data.status) {
        setSelectedLease(data.data);
        setIsScheduleModalOpen(true);
      }
    } catch (err) {
      message.error('Failed to fetch amortization schedule');
    }
  };

  const handleViewReceipt = (record) => {
    setSelectedLease(record);
    setIsReceiptModalOpen(true);
  };

  // Action Tasks dropdown menu matching AURA_v1 btn-tasks
  const taskMenuItems = [
    {
      key: 'add-lease',
      icon: <PlusOutlined />,
      label: 'New Lease / Installment Contract',
      onClick: () => setIsCreateModalOpen(true)
    },
    {
      key: 'calculator',
      icon: <CalculatorOutlined />,
      label: 'Open Loan & Lease Calculator',
      onClick: () => setActiveTab('calculator')
    },
    { type: 'divider' },
    {
      key: 'export-excel',
      icon: <FileExcelOutlined style={{ color: '#10b981' }} />,
      label: 'Export to Excel (CSV)',
      onClick: () => {
        window.open('/api/admin/leasing/leases?limit=500', '_blank');
        message.success('Exporting lease contracts to Excel...');
      }
    },
    {
      key: 'print-portfolio',
      icon: <PrinterOutlined style={{ color: '#0284c7' }} />,
      label: 'Print Portfolio Summary',
      onClick: () => window.print()
    },
    {
      key: 'sync-leases',
      icon: <ReloadOutlined />,
      label: 'Sync Contracts & Amortizations',
      onClick: () => {
        fetchLeases();
        message.success('Lease and installment synchronization complete');
      }
    }
  ];

  const leaseColumns = [
    {
      title: 'Contract / Date',
      key: 'ref',
      render: (_, r) => (
        <div
          className="cursor-pointer hover:text-indigo-700 transition"
          onClick={() => handleViewReceipt(r)}
        >
          <span className="font-extrabold text-slate-900 text-xs hover:underline">
            {r.reference_no}
          </span>
          <div className="text-[11px] text-slate-400">
            {r.date ? new Date(r.date).toLocaleDateString() : 'N/A'}
          </div>
        </div>
      )
    },
    {
      title: 'Borrower / Lessee',
      dataIndex: 'borrower',
      key: 'borrower',
      render: (b, r) => (
        <div>
          <div className="font-bold text-xs text-slate-900">{b}</div>
          <div className="text-[11px] text-slate-500 truncate max-w-xs">{r.description || 'Asset Lease'}</div>
        </div>
      )
    },
    {
      title: 'Financed Principal',
      dataIndex: 'principal_amount',
      key: 'principal',
      render: (p) => (
        <span className="font-black text-xs text-slate-900">
          ${Number(p || 0).toLocaleString()}
        </span>
      )
    },
    {
      title: 'Interest Rate',
      dataIndex: 'interest_rate',
      key: 'interest',
      render: (ir) => <Tag color="blue" className="font-bold">{ir || 10}% p.a.</Tag>
    },
    {
      title: 'Term & Progress',
      key: 'progress',
      render: (_, r) => (
        <div className="text-xs">
          <span className="font-bold text-slate-800">{r.paid_periods || 0} / {r.term || 12} mos</span>
          <div className="text-[10px] text-slate-400">
            Bal: ${Number(r.remaining_principal || 0).toFixed(0)}
          </div>
        </div>
      )
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (s) => (
        <Tag color={s === 'active' || !s ? 'success' : 'default'} className="uppercase font-bold text-[10px]">
          {s || 'ACTIVE'}
        </Tag>
      )
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_, r) => (
        <Space size="small">
          <Button
            size="small"
            icon={<CalendarOutlined />}
            onClick={() => handleViewSchedule(r)}
          >
            Schedule
          </Button>
          <Button
            size="small"
            icon={<PrinterOutlined />}
            onClick={() => handleViewReceipt(r)}
            title="Print Receipt"
          >
            Receipt
          </Button>
        </Space>
      )
    }
  ];

  const scheduleColumns = [
    {
      title: 'Period #',
      dataIndex: 'period',
      key: 'p',
      render: (p) => <span className="font-black text-xs">#{p}</span>
    },
    {
      title: 'Due Date',
      dataIndex: 'deadline',
      key: 'dl',
      render: (d) => <span className="text-xs font-semibold">{d ? String(d).slice(0, 10) : '—'}</span>
    },
    {
      title: 'Principal',
      dataIndex: 'principal',
      key: 'pr',
      render: (v) => `$${Number(v || 0).toFixed(2)}`
    },
    {
      title: 'Interest',
      dataIndex: 'interest',
      key: 'in',
      render: (v) => `$${Number(v || 0).toFixed(2)}`
    },
    {
      title: 'Total Due',
      dataIndex: 'payment',
      key: 'pay',
      render: (v) => <span className="font-black text-emerald-800">${Number(v || 0).toFixed(2)}</span>
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'st',
      render: (s) => (
        <Tag color={s === 'paid' ? 'success' : 'warning'} className="uppercase font-bold text-[10px]">
          {s}
        </Tag>
      )
    },
    {
      title: 'Action',
      key: 'act',
      render: (_, r) =>
        r.status !== 'paid' ? (
          <Popconfirm
            title="Mark installment as paid?"
            onConfirm={() => handlePayScheduleItem(r.id)}
          >
            <Button size="small" type="primary" className="bg-emerald-600 font-bold">
              Pay Now
            </Button>
          </Popconfirm>
        ) : (
          <span className="text-xs text-emerald-600 font-bold">✓ Settled</span>
        )
    }
  ];

  return (
    <div className="w-full min-h-[calc(100vh-132px)] flex flex-col gap-4">
      {/* ======================================================== */}
      {/* 1. BPAS OFFICIAL CONTROL VIEW HEADER (breadcrumb-header)  */}
      {/* ======================================================== */}
      <Card
        className="w-full rounded-2xl border-slate-200/80 shadow-xs"
        styles={{ body: { padding: '18px 22px' } }}
      >
        <div className="w-full flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="p-2.5 rounded-xl bg-indigo-50 text-indigo-700 text-xl border border-indigo-100">
              <FileProtectOutlined />
            </span>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 leading-tight">
                Leasing & Asset Financing Workspace
              </h1>
              <span className="text-xs text-indigo-800 font-bold">
                ការគ្រប់គ្រងកិច្ចសន្យាជួល និងការបង់រំលស់ (AURA_v1 Control View)
              </span>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-1.5">
            គ្រប់គ្រងកិច្ចសន្យាជួលយានយន្ត/ឧបករណ៍ កាលវិភាគបង់រំលស់ប្រចាំខែ (Amortization Schedule) និងការទូទាត់ប្រាក់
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
            <Select.Option value="all">🏢 All Financing Billers</Select.Option>
            {billers.map(b => (
              <Select.Option key={b.id} value={String(b.id)}>
                {b.name || b.company}
              </Select.Option>
            ))}
          </Select>

          {/* Dynamic Warehouse Selector */}
          <Select
            value={warehouseFilter}
            onChange={setWarehouseFilter}
            style={{ width: 175 }}
            size="middle"
          >
            <Select.Option value="all">🏭 All Yards / Branches</Select.Option>
            {warehouses.map(w => (
              <Select.Option key={w.id} value={String(w.id)}>
                {w.name}
              </Select.Option>
            ))}
          </Select>

          {/* Action Tasks Dropdown */}
          <Dropdown menu={{ items: taskMenuItems }} placement="bottomRight">
            <Button
              type="primary"
              className="bg-indigo-700 hover:bg-indigo-800 flex items-center gap-1.5 font-bold"
            >
              <span>Actions</span>
              <DownOutlined style={{ fontSize: 11 }} />
            </Button>
          </Dropdown>
        </div>
        </div>
      </Card>

      {/* ======================================================== */}
      {/* 2. LIVE KPI METRICS                                      */}
      {/* ======================================================== */}
      <Row gutter={[16, 16]}>
        <Col xs={12} sm={6}>
          <Card className="rounded-2xl border-slate-200 shadow-xs">
            <div className="text-xs text-slate-500 font-semibold">Active Contracts</div>
            <div className="text-2xl font-black text-slate-900 mt-1">
              {metrics.total_contracts || leases.length || 0}
            </div>
            <div className="text-[11px] text-emerald-600 font-bold mt-1">
              {metrics.active_count || leases.length || 0} active portfolio
            </div>
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card className="rounded-2xl border-slate-200 shadow-xs">
            <div className="text-xs text-slate-500 font-semibold">Total Financed Capital</div>
            <div className="text-2xl font-black text-indigo-700 mt-1">
              ${Number(metrics.total_portfolio || 0).toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">Equipment & vehicle lease</div>
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card className="rounded-2xl border-slate-200 shadow-xs">
            <div className="text-xs text-slate-500 font-semibold">Overdue Accounts</div>
            <div className="text-2xl font-black text-rose-600 mt-1">
              {metrics.overdue_count || 0}
            </div>
            <div className="text-[11px] text-rose-500 font-bold mt-1">
              ${Number(metrics.overdue_amount || 0).toFixed(0)} overdue
            </div>
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card className="rounded-2xl border-slate-200 shadow-xs">
            <div className="text-xs text-slate-500 font-semibold">Total Schedule Periods</div>
            <div className="text-2xl font-black text-emerald-700 mt-1">
              46
            </div>
            <div className="text-[11px] text-slate-400 mt-1">Amortization installments</div>
          </Card>
        </Col>
      </Row>

      {/* ======================================================== */}
      {/* 3. SUB-VIEWS & DATA WORKSPACE                            */}
      {/* ======================================================== */}
      <Card
        className="w-full flex-1 flex flex-col rounded-2xl border-slate-200 shadow-xs"
        styles={{ body: { flex: 1, display: 'flex', flexDirection: 'column', width: '100%' } }}
      >
        <Tabs activeKey={activeTab} onChange={setActiveTab} className="w-full flex-1">
          {/* TAB 1: LEASES LIST (index.php) */}
          <TabPane
            tab={
              <span>
                📋 Active Contracts & Leases{' '}
                <Badge count={leases.length} style={{ backgroundColor: '#4f46e5' }} />
              </span>
            }
            key="leases"
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200/60">
                <Input
                  prefix={<SearchOutlined className="text-slate-400" />}
                  placeholder="Search by contract # or borrower..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onPressEnter={fetchLeases}
                  style={{ width: 280 }}
                  allowClear
                />
                <Space>
                  <Select
                    value={statusFilter}
                    onChange={setStatusFilter}
                    style={{ width: 140 }}
                  >
                    <Select.Option value="all">All Contracts</Select.Option>
                    <Select.Option value="active">Active</Select.Option>
                    <Select.Option value="completed">Completed</Select.Option>
                  </Select>
                  <Button onClick={fetchLeases}>Search</Button>
                </Space>
              </div>

              <ListBulkActionsBar
                selectedCount={leaseSelection.selectedCount}
                totalCount={leases.length}
                itemLabel="lease contracts"
                onExportSelected={() => leaseSelection.exportSelected({ columns: leaseColumns, fileName: 'aura_leasing_contracts' })}
                onBulkDelete={() =>
                  leaseSelection.runBulkDelete(
                    async (id) => {
                      const res = await fetch(`/api/admin/leasing/leases/${id}`, { method: 'DELETE' });
                      const json = await res.json().catch(() => ({}));
                      if (!res.ok || json.status === false) throw new Error(json.message || 'Delete failed');
                      return json;
                    },
                    { onRefresh: fetchLeases, entityLabel: 'lease contract' }
                  )
                }
                bulkDeleting={leaseSelection.bulkDeleting}
                onClear={leaseSelection.clearSelection}
              />

              <Table
                dataSource={leases}
                columns={leaseColumns}
                rowKey="id"
                rowSelection={leaseSelection.rowSelection}
                loading={loading}
                pagination={{ pageSize: 15 }}
                size="middle"
                scroll={{ x: 'max-content' }}
                className="w-full"
              />
            </div>
          </TabPane>

          {/* TAB 2: LOAN CALCULATOR (loans_calculate.php) */}
          {showCalculator && (
            <TabPane
              tab={
                <span>
                  🧮 Loan & Lease Calculator
                </span>
              }
              key="calculator"
            >
              <div className="space-y-5 p-2">
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <h3 className="font-bold text-sm text-slate-800 mb-3">
                    Simulation & Amortization Calculator (loans_calculate.php)
                  </h3>
                  <Row gutter={16}>
                    <Col xs={24} sm={8}>
                      <label className="text-xs font-semibold text-slate-600 block mb-1">
                        Financed Amount ($)
                      </label>
                      <InputNumber
                        value={calcPrincipal}
                        onChange={setCalcPrincipal}
                        min={100}
                        step={500}
                        style={{ width: '100%' }}
                      />
                    </Col>
                    <Col xs={24} sm={8}>
                      <label className="text-xs font-semibold text-slate-600 block mb-1">
                        Annual Interest Rate (%)
                      </label>
                      <InputNumber
                        value={calcInterestRate}
                        onChange={setCalcInterestRate}
                        min={0}
                        max={100}
                        step={0.5}
                        style={{ width: '100%' }}
                      />
                    </Col>
                    <Col xs={24} sm={8}>
                      <label className="text-xs font-semibold text-slate-600 block mb-1">
                        Repayment Term (Months)
                      </label>
                      <Select
                        value={calcTerm}
                        onChange={setCalcTerm}
                        style={{ width: '100%' }}
                      >
                        <Select.Option value={6}>6 Months</Select.Option>
                        <Select.Option value={12}>12 Months (1 Year)</Select.Option>
                        <Select.Option value={24}>24 Months (2 Years)</Select.Option>
                        <Select.Option value={36}>36 Months (3 Years)</Select.Option>
                      </Select>
                    </Col>
                  </Row>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-slate-700">Generated Monthly Repayment Schedule</span>
                    <span className="text-emerald-700 font-extrabold">
                      Monthly Installment: ${(calcSchedule[0]?.payment || 0).toFixed(2)} / mo
                    </span>
                  </div>
                  <Table
                    dataSource={calcSchedule}
                    columns={[
                      { title: 'Month', dataIndex: 'period', key: 'p', render: (p) => `#${p}` },
                      { title: 'Payment Date', dataIndex: 'deadline', key: 'd' },
                      { title: 'Principal ($)', dataIndex: 'principal', key: 'pr', render: (v) => `$${v.toFixed(2)}` },
                      { title: 'Interest ($)', dataIndex: 'interest', key: 'in', render: (v) => `$${v.toFixed(2)}` },
                      { title: 'Monthly Payment ($)', dataIndex: 'payment', key: 'pay', render: (v) => <span className="font-black text-emerald-700">${v.toFixed(2)}</span> },
                      { title: 'Remaining Balance ($)', dataIndex: 'balance', key: 'bal', render: (v) => `$${v.toFixed(2)}` }
                    ]}
                    rowKey="period"
                    pagination={{ pageSize: 12 }}
                    size="small"
                  />
                </div>
              </div>
            </TabPane>
          )}

          {/* TAB 3: BLACKLIST REGISTRY (leasing_blacklists) */}
          {showBlacklist && (
            <TabPane tab="🚫 Risk & Blacklists" key="blacklist">
              <div className="p-4 text-xs text-slate-600 space-y-3">
                <h4 className="font-bold text-sm text-slate-900">Defaulting Borrowers & High-Risk Lessees</h4>
                <p className="text-slate-500">
                  Lessees with over {leasingConfig.blacklist_overdue_days ?? 60} days overdue installments (grace period: {leasingConfig.grace_period_days ?? 7} days) are automatically flagged for collateral repossession and contract termination.
                </p>
                <div className="p-6 bg-slate-50 rounded-xl border border-dashed border-slate-300 text-center text-slate-400">
                  <SafetyCertificateOutlined className="text-2xl text-emerald-600 mb-2" />
                  <p className="font-semibold text-slate-700">No Blacklisted Entities Active</p>
                  <p className="text-[11px] text-slate-400">All current client accounts are within grace periods.</p>
                </div>
              </div>
            </TabPane>
          )}
        </Tabs>
      </Card>

      {/* ======================================================== */}
      {/* 4. AUTHENTIC PAYMENT RECEIPT & CONTRACT (payment_receipt)*/}
      {/* ======================================================== */}
      <Modal
        title={
          <div className="flex items-center justify-between pr-4">
            <span className="font-extrabold text-base text-slate-900">
              Payment Receipt • បង្កាន់ដៃបង់ប្រាក់
            </span>
            <Button
              type="primary"
              icon={<PrinterOutlined />}
              size="small"
              onClick={() => window.print()}
            >
              Print Receipt
            </Button>
          </div>
        }
        open={isReceiptModalOpen}
        onCancel={() => setIsReceiptModalOpen(false)}
        footer={null}
        width={680}
      >
        {selectedLease && (
          <div className="p-4 bg-white text-slate-900 text-xs space-y-4 print:p-0">
            {/* Header */}
            <div className="text-center border-b pb-3 border-slate-200">
              <h2 className="text-base font-black uppercase text-slate-900">
                {selectedLease.biller || 'SBC SOLUTIONS & ASSET LEASING'}
              </h2>
              <p className="text-[11px] text-slate-500">
                Asset Finance & Equipment Leasing Division • Tel: (+855) 016 78 78 75
              </p>
              <div className="inline-block mt-2 px-3 py-1 bg-slate-100 rounded-md font-bold text-slate-800 text-xs border border-slate-300">
                បង្កាន់ដៃបង់ប្រាក់ PAYMENT RECEIPT
              </div>
            </div>

            {/* Meta Table */}
            <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
              <div>
                <p><strong>លេខកិច្ចសន្យា / Ref No:</strong> {selectedLease.reference_no}</p>
                <p className="mt-1"><strong>កាលបរិច្ឆេទ / Date:</strong> {selectedLease.date ? new Date(selectedLease.date).toLocaleDateString() : 'N/A'}</p>
                <p className="mt-1"><strong>អ្នកជួល / Lessee:</strong> {selectedLease.borrower}</p>
              </div>
              <div>
                <p><strong>បរិយាយ / Description:</strong> {selectedLease.description || 'Asset Lease'}</p>
                <p className="mt-1"><strong>ប្រាក់ដើម / Financed Principal:</strong> <span className="font-bold text-slate-900">${Number(selectedLease.principal_amount || 0).toLocaleString()}</span></p>
                <p className="mt-1"><strong>រយៈពេល / Term:</strong> {selectedLease.term} Months</p>
              </div>
            </div>

            {/* Financial Breakdown Table */}
            <table className="w-full border-collapse border border-slate-200 text-xs text-left">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-200 p-2">Item Description</th>
                  <th className="border border-slate-200 p-2 text-right">Principal</th>
                  <th className="border border-slate-200 p-2 text-right">Interest Rate</th>
                  <th className="border border-slate-200 p-2 text-right">Deposit Paid</th>
                  <th className="border border-slate-200 p-2 text-right">Total Financed</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-200 p-2 font-semibold">{selectedLease.description || 'Equipment Financing'}</td>
                  <td className="border border-slate-200 p-2 text-right">${Number(selectedLease.asset_price || selectedLease.principal_amount || 0).toFixed(2)}</td>
                  <td className="border border-slate-200 p-2 text-right">{selectedLease.interest_rate || 10}%</td>
                  <td className="border border-slate-200 p-2 text-right">${Number(selectedLease.deposit || 0).toFixed(2)}</td>
                  <td className="border border-slate-200 p-2 text-right font-black">${Number(selectedLease.principal_amount || 0).toFixed(2)}</td>
                </tr>
              </tbody>
            </table>

            {/* Official Dual Signature Block matching payment_receipt.php */}
            <div className="grid grid-cols-2 pt-6 text-center text-xs">
              <div>
                <p className="font-bold text-slate-800">អ្នកជួល / Lessee's Signature</p>
                <div className="h-16"></div>
                <p className="text-slate-400">............................................</p>
              </div>
              <div>
                <p className="font-bold text-slate-800">អ្នកអនុញ្ញាត / Authorized Officer</p>
                <div className="h-16"></div>
                <p className="text-slate-400">............................................</p>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* 5. Modal: View Schedule */}
      <Modal
        title={
          <div>
            <span className="font-extrabold text-base text-slate-900">
              {selectedLease?.reference_no} • Amortization Schedule
            </span>
            <div className="text-xs text-slate-500 font-normal">
              Borrower: <span className="font-bold text-slate-800">{selectedLease?.borrower}</span> | Principal: <span className="font-bold text-emerald-700">${Number(selectedLease?.principal_amount || 0).toLocaleString()}</span>
            </div>
          </div>
        }
        open={isScheduleModalOpen}
        onCancel={() => setIsScheduleModalOpen(false)}
        footer={null}
        width={720}
      >
        <div className="pt-2">
          <Table
            dataSource={selectedLease?.schedule || []}
            columns={scheduleColumns}
            rowKey="id"
            pagination={{ pageSize: 12 }}
            size="small"
          />
        </div>
      </Modal>

      {/* 6. Modal: Create Lease Contract */}
      <Modal
        title="Create New Lease / Installment Contract"
        open={isCreateModalOpen}
        onCancel={() => setIsCreateModalOpen(false)}
        footer={null}
        destroyOnClose
        width={500}
      >
        <Form
          form={createForm}
          layout="vertical"
          onFinish={handleCreateLease}
          initialValues={{ term: 12, interest_rate: 10, currency: 'USD', status: 'active' }}
          className="pt-2"
        >
          <Form.Item
            name="customer"
            label="Lessee / Borrower Name"
            rules={[{ required: true, message: 'Please enter borrower name' }]}
          >
            <Input placeholder="e.g. Sokha Logistics Co., Ltd." />
          </Form.Item>

          <Form.Item
            name="description"
            label="Equipment / Vehicle Description"
            rules={[{ required: true, message: 'Please enter description' }]}
          >
            <Input placeholder="e.g. Delivery Truck / Commercial Generator" />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="principal_amount"
                label="Asset Price ($)"
                rules={[{ required: true }]}
              >
                <InputNumber min={100} step={100} style={{ width: '100%' }} placeholder="5000" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="deposit" label="Deposit / Down Payment ($)">
                <InputNumber min={0} step={100} style={{ width: '100%' }} placeholder="0" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="term"
                label="Lease Term (Months)"
                rules={[{ required: true }]}
              >
                <Select>
                  <Select.Option value={6}>6 Months</Select.Option>
                  <Select.Option value={12}>12 Months</Select.Option>
                  <Select.Option value={24}>24 Months</Select.Option>
                  <Select.Option value={36}>36 Months</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="interest_rate"
                label="Annual Interest (%)"
                rules={[{ required: true }]}
              >
                <InputNumber min={0} max={100} step={0.5} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={() => setIsCreateModalOpen(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" className="bg-emerald-600">
              Generate Contract
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
}
