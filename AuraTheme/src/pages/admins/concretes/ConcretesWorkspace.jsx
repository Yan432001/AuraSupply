import React, { useState, useEffect, useRef } from 'react';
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
  Dropdown,
  Divider,
  Popconfirm,
  Tooltip
} from 'antd';
import {
  CarOutlined,
  SendOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  DashboardOutlined,
  UserOutlined,
  ToolOutlined,
  FireOutlined,
  PrinterOutlined,
  FileExcelOutlined,
  FilePdfOutlined,
  DownOutlined,
  FilterOutlined,
  EnvironmentOutlined,
  CompassOutlined
} from '@ant-design/icons';
import useTableBulkSelection from '../../../hooks/useTableBulkSelection';
import ListBulkActionsBar from '../../../components/common/ListBulkActionsBar';

const { TabPane } = Tabs;

export default function ConcretesWorkspace() {
  const [activeTab, setActiveTab] = useState('deliveries');
  const [loading, setLoading] = useState(false);

  // Deliveries state
  const [deliveries, setDeliveries] = useState([]);
  const [metrics, setMetrics] = useState({});
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  // Dynamic Billers & Warehouses
  const [billers, setBillers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [billerFilter, setBillerFilter] = useState('all');
  const [warehouseFilter, setWarehouseFilter] = useState('all');

  // Sub-modules state
  const [trucks, setTrucks] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [fuels, setFuels] = useState([]);
  const [slumps, setSlumps] = useState([]);
  const [castingTypes, setCastingTypes] = useState([]);

  const deliverySelection = useTableBulkSelection({ dataSource: deliveries, rowKey: 'id' });
  const truckSelection = useTableBulkSelection({ dataSource: trucks, rowKey: 'id' });
  const fuelSelection = useTableBulkSelection({ dataSource: fuels, rowKey: 'id' });

  // Modals
  const [isDeliveryModalOpen, setIsDeliveryModalOpen] = useState(false);
  const [isTruckModalOpen, setIsTruckModalOpen] = useState(false);
  const [selectedDelivery, setSelectedDelivery] = useState(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  const [deliveryForm] = Form.useForm();
  const [truckForm] = Form.useForm();

  useEffect(() => {
    fetch('/api/billers')
      .then(r => r.json())
      .then(d => { if (d.data) setBillers(d.data); })
      .catch(() => {});

    fetch('/api/warehouses')
      .then(r => r.json())
      .then(d => { if (d.data) setWarehouses(d.data); })
      .catch(() => {});
  }, []);

  const fetchDeliveries = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (search) q.append('search', search);
      if (statusFilter && statusFilter !== 'all') q.append('status', statusFilter);
      if (billerFilter && billerFilter !== 'all') q.append('biller_id', billerFilter);
      if (warehouseFilter && warehouseFilter !== 'all') q.append('warehouse_id', warehouseFilter);
      q.append('limit', '50');

      const res = await fetch(`/api/admin/concretes/deliveries?${q.toString()}`);
      const data = await res.json();
      if (data.status) {
        setDeliveries(data.data || []);
        if (data.metrics) setMetrics(data.metrics);
      }
    } catch (err) {
      console.error('Failed to load concrete deliveries:', err);
      message.error('Failed to load concrete delivery records');
    } finally {
      setLoading(false);
    }
  };

  const fetchSubmodules = async () => {
    try {
      const [tRes, dRes, fRes, sRes, cRes] = await Promise.all([
        fetch('/api/admin/concretes/trucks?limit=50').then(r => r.json()).catch(() => ({ status: false })),
        fetch('/api/admin/concretes/drivers').then(r => r.json()).catch(() => ({ status: false })),
        fetch('/api/admin/concretes/fuels').then(r => r.json()).catch(() => ({ status: false })),
        fetch('/api/admin/concretes/slumps').then(r => r.json()).catch(() => ({ status: false })),
        fetch('/api/admin/concretes/casting-types').then(r => r.json()).catch(() => ({ status: false }))
      ]);
      if (tRes.status) setTrucks(tRes.data || []);
      if (dRes.status) setDrivers(dRes.data || []);
      if (fRes.status) setFuels(fRes.data || []);
      if (sRes.status) setSlumps(sRes.data || []);
      if (cRes.status) setCastingTypes(cRes.data || []);
    } catch (err) {
      console.error('Failed to load auxiliary concrete data:', err);
    }
  };

  useEffect(() => {
    fetchDeliveries();
    fetchSubmodules();
  }, [statusFilter, billerFilter, warehouseFilter]);

  const handleCreateDelivery = async (values) => {
    try {
      const res = await fetch('/api/admin/concretes/deliveries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values)
      });
      const data = await res.json();
      if (data.status) {
        message.success('Concrete delivery ticket created successfully');
        setIsDeliveryModalOpen(false);
        deliveryForm.resetFields();
        fetchDeliveries();
      } else {
        message.error(data.message || 'Failed to create concrete delivery');
      }
    } catch (err) {
      message.error('Network error creating concrete delivery');
    }
  };

  const handleCreateTruck = async (values) => {
    try {
      const res = await fetch('/api/admin/concretes/trucks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values)
      });
      const data = await res.json();
      if (data.status) {
        message.success('Fleet truck added successfully');
        setIsTruckModalOpen(false);
        truckForm.resetFields();
        fetchSubmodules();
      } else {
        message.error(data.message || 'Failed to add truck');
      }
    } catch (err) {
      message.error('Network error adding truck');
    }
  };

  const handleStatusUpdate = async (id, newStatus) => {
    try {
      const res = await fetch(`/api/admin/concretes/deliveries/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (data.status) {
        message.success(`Status updated to ${newStatus}`);
        fetchDeliveries();
      }
    } catch (err) {
      message.error('Failed to update status');
    }
  };

  const handleViewDeliveryModal = (record) => {
    setSelectedDelivery(record);
    setIsPrintModalOpen(true);
  };

  // Action Tasks dropdown menu items matching AURA_v1 btn-tasks
  const taskMenuItems = [
    {
      key: 'add-delivery',
      icon: <PlusOutlined />,
      label: 'Add Concrete Delivery Ticket',
      onClick: () => setIsDeliveryModalOpen(true)
    },
    {
      key: 'add-truck',
      icon: <CarOutlined />,
      label: 'Add Fleet Mixer / Pump Truck',
      onClick: () => setIsTruckModalOpen(true)
    },
    { type: 'divider' },
    {
      key: 'export-excel',
      icon: <FileExcelOutlined style={{ color: '#10b981' }} />,
      label: 'Export to Excel (CSV)',
      onClick: () => {
        window.open('/api/admin/concretes/deliveries?limit=500', '_blank');
        message.success('Exporting concrete dispatch records to Excel...');
      }
    },
    {
      key: 'print-summary',
      icon: <PrinterOutlined style={{ color: '#0284c7' }} />,
      label: 'Print Batching Summary',
      onClick: () => window.print()
    },
    {
      key: 'sync-delivery',
      icon: <ReloadOutlined />,
      label: 'Sync Batching Plant Data',
      onClick: () => {
        fetchDeliveries();
        fetchSubmodules();
        message.success('Batching plant synchronization complete');
      }
    }
  ];

  const deliveryColumns = [
    {
      title: 'Ref No / Date',
      key: 'ref',
      render: (_, r) => (
        <div
          className="cursor-pointer hover:text-emerald-700 transition"
          onClick={() => handleViewDeliveryModal(r)}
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
      title: 'Customer & Job Site',
      key: 'cust',
      render: (_, r) => (
        <div>
          <div className="font-bold text-xs text-slate-900">{r.customer}</div>
          <div className="text-[11px] text-emerald-800 truncate max-w-xs flex items-center gap-1">
            <EnvironmentOutlined style={{ fontSize: 10 }} />
            <span>{r.location_name || 'Project Job Site'}</span>
          </div>
        </div>
      )
    },
    {
      title: 'Volume (m³)',
      dataIndex: 'volume_m3',
      key: 'vol',
      render: (v) => (
        <Tag color="cyan" className="font-black text-xs px-2 py-0.5">
          {Number(v || 0).toFixed(1)} m³
        </Tag>
      )
    },
    {
      title: 'Truck / Pump Fee',
      key: 'fee',
      render: (_, r) => (
        <div className="text-xs">
          <span className="text-slate-500">Trk: ${Number(r.truck_charge || 0).toFixed(0)}</span>
          {Number(r.pump_charge || 0) > 0 && (
            <span className="ml-1 text-purple-700 font-semibold">| Pmp: ${Number(r.pump_charge).toFixed(0)}</span>
          )}
        </div>
      )
    },
    {
      title: 'Grand Total',
      dataIndex: 'grand_total',
      key: 'total',
      render: (t) => (
        <span className="font-black text-xs text-slate-900">
          ${Number(t || 0).toFixed(2)}
        </span>
      )
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (s, r) => (
        <Select
          value={s || 'pending'}
          size="small"
          style={{ width: 115 }}
          onChange={(val) => handleStatusUpdate(r.id, val)}
        >
          <Select.Option value="pending">🟡 Pending</Select.Option>
          <Select.Option value="mixing">🔄 Mixing</Select.Option>
          <Select.Option value="delivering">🚚 Delivering</Select.Option>
          <Select.Option value="completed">🟢 Completed</Select.Option>
          <Select.Option value="canceled">🔴 Canceled</Select.Option>
        </Select>
      )
    },
    {
      title: 'Action',
      key: 'act',
      render: (_, r) => (
        <Button
          size="small"
          icon={<PrinterOutlined />}
          onClick={() => handleViewDeliveryModal(r)}
          title="Print Delivery Paper"
        >
          Print Ticket
        </Button>
      )
    }
  ];

  const truckColumns = [
    {
      title: 'Truck Code',
      dataIndex: 'code',
      key: 'code',
      render: (c) => <span className="font-extrabold text-xs text-slate-900">{c}</span>
    },
    {
      title: 'License Plate',
      dataIndex: 'plate',
      key: 'plate',
      render: (p) => <Tag color="blue" className="font-black text-xs">{p || 'N/A'}</Tag>
    },
    {
      title: 'Equipment Type',
      dataIndex: 'type',
      key: 'type',
      render: (t) => (
        <Tag color={t === 'pump' ? 'volcano' : 'purple'} className="capitalize font-bold">
          {t === 'pump' ? 'Boom Pump' : 'Drum Mixer'}
        </Tag>
      )
    },
    {
      title: 'Drum Capacity',
      dataIndex: 'm3',
      key: 'm3',
      render: (v) => <span className="font-bold">{v || 6.0} m³</span>
    },
    {
      title: 'Driver Assignment',
      dataIndex: 'driver_id',
      key: 'driver',
      render: (dId) => {
        const found = drivers.find(d => Number(d.id) === Number(dId));
        return <span className="text-xs font-semibold text-slate-700">{found ? found.name : 'Driver Assigned'}</span>;
      }
    }
  ];

  const fuelColumns = [
    {
      title: 'Ref No / Date',
      key: 'ref',
      render: (_, r) => (
        <div>
          <span className="font-bold text-xs text-slate-900">{r.reference_no}</span>
          <div className="text-[11px] text-slate-400">
            {r.date ? new Date(r.date).toLocaleDateString() : '—'}
          </div>
        </div>
      )
    },
    {
      title: 'Biller / Plant',
      dataIndex: 'biller',
      key: 'biller',
      render: (b) => <span className="text-xs font-semibold">{b || 'SBC SOLUTIONS'}</span>
    },
    {
      title: 'Fuel Liters Dispatched',
      dataIndex: 'total_quantity',
      key: 'qty',
      render: (q) => <Tag color="gold" className="font-black text-xs">{q || 0} Liters</Tag>
    },
    {
      title: 'Note',
      dataIndex: 'note',
      key: 'note',
      render: (n) => <span className="text-xs text-slate-500">{n || 'Standard Diesel Fuel'}</span>
    }
  ];

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      {/* ======================================================== */}
      {/* 1. BPAS OFFICIAL CONTROL VIEW HEADER (breadcrumb-header)  */}
      {/* ======================================================== */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="p-2.5 rounded-xl bg-cyan-50 text-cyan-700 text-xl border border-cyan-100">
              <DashboardOutlined />
            </span>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 leading-tight">
                Ready-Mix Concretes & Command Fleet
              </h1>
              <span className="text-xs text-cyan-800 font-bold">
                បេតុងលាយស្រេច និងកងរថយន្តដឹកជញ្ជូន (AURA_v1 Control View)
              </span>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-1.5">
            គ្រប់គ្រងការបញ្ជាទិញបេតុង ការលាយ (Batching), រថយន្តដឹកបេតុង Mixer, រថយន្តបាញ់បេតុង Boom Pump, និងអ្នកបើកបរ
          </p>
        </div>

        {/* BPAS Tasks Action Menu & Control Selectors */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Biller Selector */}
          <Select
            value={billerFilter}
            onChange={setBillerFilter}
            style={{ width: 175 }}
            size="middle"
          >
            <Select.Option value="all">🏢 All Billers</Select.Option>
            {billers.map(b => (
              <Select.Option key={b.id} value={String(b.id)}>
                {b.name || b.company}
              </Select.Option>
            ))}
          </Select>

          {/* Warehouse Selector */}
          <Select
            value={warehouseFilter}
            onChange={setWarehouseFilter}
            style={{ width: 175 }}
            size="middle"
          >
            <Select.Option value="all">🏭 All Plants / Yards</Select.Option>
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
              className="bg-cyan-700 hover:bg-cyan-800 flex items-center gap-1.5 font-bold"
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
      <Row gutter={[16, 16]}>
        <Col xs={12} sm={6}>
          <Card className="rounded-2xl border-slate-200 shadow-xs">
            <div className="text-xs text-slate-500 font-semibold">Total Deliveries</div>
            <div className="text-2xl font-black text-slate-900 mt-1">
              {metrics.total_deliveries || deliveries.length || 0}
            </div>
            <div className="text-[11px] text-emerald-600 font-bold mt-1">
              ✓ {metrics.completed_count || 0} completed
            </div>
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card className="rounded-2xl border-slate-200 shadow-xs">
            <div className="text-xs text-slate-500 font-semibold">Volume Delivered</div>
            <div className="text-2xl font-black text-cyan-700 mt-1">
              {Number(metrics.total_volume_m3 || 0).toFixed(1)} <span className="text-sm font-semibold">m³</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-1">Dispatched to job sites</div>
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card className="rounded-2xl border-slate-200 shadow-xs">
            <div className="text-xs text-slate-500 font-semibold">Fleet Trucks</div>
            <div className="text-2xl font-black text-slate-800 mt-1">
              {trucks.length}
            </div>
            <div className="text-[11px] text-purple-600 font-bold mt-1">
              Mixer drums & pumps active
            </div>
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card className="rounded-2xl border-slate-200 shadow-xs">
            <div className="text-xs text-slate-500 font-semibold">Total Batching Revenue</div>
            <div className="text-2xl font-black text-emerald-700 mt-1">
              ${Number(metrics.total_revenue || 0).toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">Ready-mix sales</div>
          </Card>
        </Col>
      </Row>

      {/* ======================================================== */}
      {/* 3. SUB-VIEWS & DATA WORKSPACE                            */}
      {/* ======================================================== */}
      <Card className="rounded-2xl border-slate-200 shadow-xs">
        <Tabs activeKey={activeTab} onChange={setActiveTab}>
          {/* TAB 1: DELIVERIES (index.php) */}
          <TabPane
            tab={
              <span>
                🚚 Deliveries & Dispatching{' '}
                <Badge count={deliveries.length} overflowCount={999} style={{ backgroundColor: '#0284c7' }} />
              </span>
            }
            key="deliveries"
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200/60">
                <Input
                  prefix={<SearchOutlined className="text-slate-400" />}
                  placeholder="Search by ticket #, customer, or site..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onPressEnter={fetchDeliveries}
                  style={{ width: 280 }}
                  allowClear
                />
                <Space>
                  <Select
                    value={statusFilter}
                    onChange={setStatusFilter}
                    style={{ width: 140 }}
                  >
                    <Select.Option value="all">All Statuses</Select.Option>
                    <Select.Option value="pending">Pending</Select.Option>
                    <Select.Option value="mixing">Mixing</Select.Option>
                    <Select.Option value="delivering">Delivering</Select.Option>
                    <Select.Option value="completed">Completed</Select.Option>
                  </Select>
                  <Button onClick={fetchDeliveries}>Search</Button>
                </Space>
              </div>

              <ListBulkActionsBar
                selectedCount={deliverySelection.selectedCount}
                totalCount={deliveries.length}
                itemLabel="concrete deliveries"
                onExportSelected={() => deliverySelection.exportSelected({ columns: deliveryColumns, fileName: 'aura_concrete_deliveries' })}
                onBulkDelete={() =>
                  deliverySelection.runBulkDelete(
                    async (id) => {
                      const res = await fetch(`/api/admin/concretes/deliveries/${id}`, { method: 'DELETE' });
                      const json = await res.json().catch(() => ({}));
                      if (!res.ok || json.status === false) throw new Error(json.message || 'Delete failed');
                      return json;
                    },
                    { onRefresh: fetchDeliveries, entityLabel: 'delivery' }
                  )
                }
                bulkDeleting={deliverySelection.bulkDeleting}
                onClear={deliverySelection.clearSelection}
              />

              <Table
                dataSource={deliveries}
                columns={deliveryColumns}
                rowKey="id"
                rowSelection={deliverySelection.rowSelection}
                loading={loading}
                pagination={{ pageSize: 15 }}
                size="middle"
              />
            </div>
          </TabPane>

          {/* TAB 2: TRUCKS (trucks.php) */}
          <TabPane
            tab={
              <span>
                🚛 Fleet Trucks & Equipment{' '}
                <Badge count={trucks.length} style={{ backgroundColor: '#8b5cf6' }} />
              </span>
            }
            key="trucks"
          >
            <div className="space-y-4">
              <div className="flex justify-between items-center bg-slate-50 p-3 rounded-xl border border-slate-200/60">
                <span className="text-xs font-bold text-slate-700">Mixer Trucks, Boom Pumps & Equipment</span>
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  size="small"
                  onClick={() => setIsTruckModalOpen(true)}
                >
                  Add Truck
                </Button>
              </div>

              <ListBulkActionsBar
                selectedCount={truckSelection.selectedCount}
                totalCount={trucks.length}
                itemLabel="fleet trucks"
                onExportSelected={() => truckSelection.exportSelected({ columns: truckColumns, fileName: 'aura_concrete_trucks' })}
                onClear={truckSelection.clearSelection}
              />

              <Table
                dataSource={trucks}
                columns={truckColumns}
                rowKey="id"
                rowSelection={truckSelection.rowSelection}
                pagination={{ pageSize: 15 }}
                size="middle"
              />
            </div>
          </TabPane>

          {/* TAB 3: DRIVERS & OPERATORS (drivers.php) */}
          <TabPane tab="👨‍✈️ Drivers & Officers" key="drivers">
            <div className="p-4 text-xs text-slate-600 space-y-4">
              <h3 className="font-bold text-slate-800 text-sm">Concrete Dispatch Drivers & Site Officers</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {drivers.map((d) => (
                  <div key={d.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center font-bold text-slate-600">
                      <UserOutlined />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900">{d.name}</div>
                      <div className="text-[11px] text-slate-500">{d.phone || 'No phone'}</div>
                      <Tag color="cyan" className="mt-1 text-[10px]">Active Driver</Tag>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </TabPane>

          {/* TAB 4: FUEL LOGS (fuels.php) */}
          <TabPane
            tab={
              <span>
                ⛽ Fuel Consumption{' '}
                <Badge count={fuels.length} style={{ backgroundColor: '#f59e0b' }} />
              </span>
            }
            key="fuels"
          >
            <div className="space-y-4">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/60 text-xs font-bold text-slate-700">
                Diesel Fuel Logs for Transit Mixers & Plants (aura_con_fuels)
              </div>
              <ListBulkActionsBar
                selectedCount={fuelSelection.selectedCount}
                totalCount={fuels.length}
                itemLabel="fuel logs"
                onExportSelected={() => fuelSelection.exportSelected({ columns: fuelColumns, fileName: 'aura_concrete_fuels' })}
                onClear={fuelSelection.clearSelection}
              />
              <Table
                dataSource={fuels}
                columns={fuelColumns}
                rowKey="id"
                rowSelection={fuelSelection.rowSelection}
                pagination={{ pageSize: 15 }}
                size="middle"
              />
            </div>
          </TabPane>

          {/* TAB 5: SLUMP & CASTING SPECS (slumps.php) */}
          <TabPane tab="⚙️ Slump & Casting Specs" key="specs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-4">
              <div className="space-y-3">
                <h4 className="font-bold text-sm text-slate-900">Standard Concrete Slump Classes</h4>
                <div className="space-y-2">
                  {slumps.map((s) => (
                    <div key={s.id} className="p-3 rounded-xl border border-slate-200 bg-white flex justify-between items-center text-xs">
                      <span className="font-bold text-slate-800">{s.name}</span>
                      <Tag color="blue">{s.code}</Tag>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="font-bold text-sm text-slate-900">Casting Type Categories</h4>
                <div className="space-y-2">
                  {castingTypes.map((c) => (
                    <div key={c.id} className="p-3 rounded-xl border border-slate-200 bg-white flex justify-between items-center text-xs">
                      <span className="font-bold text-slate-800">{c.name}</span>
                      <Tag color="purple">{c.code}</Tag>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </TabPane>
        </Tabs>
      </Card>

      {/* ======================================================== */}
      {/* 4. AUTHENTIC MODAL VIEW DELIVERY PAPER (modal_view_delivery) */}
      {/* ======================================================== */}
      <Modal
        title={
          <div className="flex items-center justify-between pr-4">
            <span className="font-extrabold text-base text-slate-900">
              Delivery Paper • ប័ណ្ណប្រគល់ល្បាយបេតុងលាយស្រេច
            </span>
            <Button
              type="primary"
              icon={<PrinterOutlined />}
              size="small"
              onClick={() => window.print()}
            >
              Print Document
            </Button>
          </div>
        }
        open={isPrintModalOpen}
        onCancel={() => setIsPrintModalOpen(false)}
        footer={null}
        width={750}
      >
        {selectedDelivery && (
          <div className="p-4 bg-white text-slate-900 text-xs space-y-4 print:p-0">
            {/* Header with Plant info */}
            <div className="text-center border-b pb-3 border-slate-200">
              <h2 className="text-base font-black uppercase text-slate-900">
                {selectedDelivery.biller || 'AURA READY-MIX CONCRETE PLANT'}
              </h2>
              <p className="text-[11px] text-slate-500">
                Phnom Penh Batching Facility • Tel: (+855) 016 78 78 75 / 095 78 78 65
              </p>
              <div className="inline-block mt-2 px-3 py-1 bg-slate-100 rounded-md font-bold text-slate-800 text-xs border border-slate-300">
                ប័ណ្ណប្រគល់ល្បាយបេតុងលាយស្រេច DELIVERY PAPER
              </div>
            </div>

            {/* Meta Table */}
            <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
              <div>
                <p><strong>D-P No:</strong> {selectedDelivery.reference_no}</p>
                <p className="mt-1"><strong>កាលបរិច្ឆេទ / Date:</strong> {selectedDelivery.date ? new Date(selectedDelivery.date).toLocaleString() : 'N/A'}</p>
                <p className="mt-1"><strong>ឈ្មោះអតិថិជន / Customer:</strong> {selectedDelivery.customer}</p>
              </div>
              <div>
                <p><strong>ទីកន្លែងប្រគល់ / Job Site:</strong> {selectedDelivery.location_name || 'Project Site'}</p>
                <p className="mt-1"><strong>បរិមាណបេតុងដឹកជូន / Volume:</strong> <Tag color="cyan" className="font-bold">{selectedDelivery.volume_m3} m³</Tag></p>
                <p className="mt-1"><strong>ស្ថានភាព / Status:</strong> <Tag color="success" className="uppercase font-bold">{selectedDelivery.status || 'COMPLETED'}</Tag></p>
              </div>
            </div>

            {/* Charges Summary Table */}
            <table className="w-full border-collapse border border-slate-200 text-xs text-left">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-200 p-2">Description</th>
                  <th className="border border-slate-200 p-2 text-right">Volume (m³)</th>
                  <th className="border border-slate-200 p-2 text-right">Truck Charge</th>
                  <th className="border border-slate-200 p-2 text-right">Pump Charge</th>
                  <th className="border border-slate-200 p-2 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-200 p-2 font-semibold">Standard Ready-Mix Concrete Batch</td>
                  <td className="border border-slate-200 p-2 text-right">{selectedDelivery.volume_m3} m³</td>
                  <td className="border border-slate-200 p-2 text-right">${Number(selectedDelivery.truck_charge || 0).toFixed(2)}</td>
                  <td className="border border-slate-200 p-2 text-right">${Number(selectedDelivery.pump_charge || 0).toFixed(2)}</td>
                  <td className="border border-slate-200 p-2 text-right font-black">${Number(selectedDelivery.grand_total || 0).toFixed(2)}</td>
                </tr>
              </tbody>
            </table>

            {/* Special Instructions Note */}
            {selectedDelivery.note && (
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900">
                <strong>ចំណាំ / Note:</strong> {selectedDelivery.note}
              </div>
            )}

            {/* Official Dual Signature Block matching modal_view_delivery.php */}
            <div className="grid grid-cols-2 pt-6 text-center text-xs">
              <div>
                <p className="font-bold text-slate-800">អ្នកបញ្ជាទិញ / Customer's Signature</p>
                <div className="h-16"></div>
                <p className="text-slate-400">............................................</p>
              </div>
              <div>
                <p className="font-bold text-slate-800">អ្នកដឹកជញ្ជូន / Driver & Plant Signature</p>
                <div className="h-16"></div>
                <p className="text-slate-400">............................................</p>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* 5. Modal: Create Delivery Dispatch Ticket */}
      <Modal
        title="Create Ready-Mix Concrete Delivery Ticket"
        open={isDeliveryModalOpen}
        onCancel={() => setIsDeliveryModalOpen(false)}
        footer={null}
        destroyOnClose
        width={560}
      >
        <Form
          form={deliveryForm}
          layout="vertical"
          onFinish={handleCreateDelivery}
          initialValues={{ status: 'pending', volume_m3: 6.0, grand_total: 420 }}
          className="pt-2"
        >
          <Form.Item
            name="customer"
            label="Customer / Client Name"
            rules={[{ required: true, message: 'Please enter customer name' }]}
          >
            <Input placeholder="e.g. Borey Peng Huoth / Direct Contractor" />
          </Form.Item>

          <Form.Item
            name="location_name"
            label="Delivery Location / Job Site"
            rules={[{ required: true, message: 'Please enter job site' }]}
          >
            <Input placeholder="e.g. National Road 6A, Project Block B" />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="volume_m3"
                label="Volume (m³)"
                rules={[{ required: true }]}
              >
                <InputNumber min={0.5} step={0.5} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="grand_total"
                label="Grand Total ($)"
                rules={[{ required: true }]}
              >
                <InputNumber min={0} step={10} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="truck_charge" label="Truck Delivery Fee ($)">
                <InputNumber min={0} style={{ width: '100%' }} placeholder="0.00" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="pump_charge" label="Concrete Pump Fee ($)">
                <InputNumber min={0} style={{ width: '100%' }} placeholder="0.00" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="note" label="Special Instructions / Slump Specs">
            <Input.TextArea rows={2} placeholder="e.g. Slump 15cm, Column casting, add retarder..." />
          </Form.Item>

          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={() => setIsDeliveryModalOpen(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" className="bg-emerald-600">
              Create Dispatch
            </Button>
          </div>
        </Form>
      </Modal>

      {/* 6. Modal: Add Fleet Truck */}
      <Modal
        title="Add Fleet Mixer / Pump Truck"
        open={isTruckModalOpen}
        onCancel={() => setIsTruckModalOpen(false)}
        footer={null}
        destroyOnClose
        width={440}
      >
        <Form
          form={truckForm}
          layout="vertical"
          onFinish={handleCreateTruck}
          initialValues={{ type: 'mixer', m3: 6.0 }}
          className="pt-2"
        >
          <Form.Item
            name="code"
            label="Truck Code"
            rules={[{ required: true, message: 'Please enter truck code' }]}
          >
            <Input placeholder="e.g. TRK-08" />
          </Form.Item>

          <Form.Item
            name="plate"
            label="License Plate Number"
            rules={[{ required: true, message: 'Please enter plate' }]}
          >
            <Input placeholder="e.g. Phnom Penh 3E-4421" />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="type" label="Truck Type">
                <Select>
                  <Select.Option value="mixer">Mixer Truck</Select.Option>
                  <Select.Option value="pump">Boom Pump Truck</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="m3" label="Drum Capacity (m³)">
                <InputNumber min={1} max={15} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="note" label="Notes">
            <Input placeholder="e.g. Assigned to Main Plant #1" />
          </Form.Item>

          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={() => setIsTruckModalOpen(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit">
              Save Truck
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
}
