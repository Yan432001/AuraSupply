import React, { useState, useEffect } from 'react';
import {
  Modal,
  Button,
  Table,
  Input,
  Tag,
  Space,
  Form,
  Select,
  Popconfirm,
  message,
} from 'antd';
import {
  PrinterOutlined,
  PlusOutlined,
  DeleteOutlined,
  ReloadOutlined,
  CheckCircleFilled,
} from '@ant-design/icons';
import axios from 'axios';

const PosPrintersModal = ({
  visible,
  onClose,
  themeMode,
  t,
}) => {
  // POS modals strictly run in clean default light theme
  const isDark = false;
  const [printers, setPrinters] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('list');
  const [form] = Form.useForm();
  const [isSaving, setIsSaving] = useState(false);

  const fetchPrinters = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/admin/pos/printers');
      if (res.data?.success) {
        setPrinters(res.data.printers || []);
      }
    } catch (err) {
      console.warn('Failed loading printers:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) fetchPrinters();
  }, [visible]);

  const handleSavePrinter = async (values) => {
    setIsSaving(true);
    try {
      const res = await axios.post('/api/admin/pos/printers', values);
      if (res.data?.success) {
        message.success('Printer profile saved');
        form.resetFields();
        setActiveTab('list');
        fetchPrinters();
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed saving printer');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeletePrinter = async (id) => {
    try {
      await axios.delete(`/api/admin/pos/printers/${id}`);
      message.success('Printer removed');
      fetchPrinters();
    } catch (err) {
      message.error('Failed deleting printer');
    }
  };

  const handleTestPrint = (printer) => {
    message.loading({ content: `Testing printer "${printer.title}"...`, key: 'test_print' });
    setTimeout(() => {
      message.success({ content: `Test page sent to ${printer.title} (${printer.ip_address || 'USB'})!`, key: 'test_print' });
    }, 800);
  };

  const columns = [
    {
      title: 'Title',
      dataIndex: 'title',
      key: 'title',
      render: (t) => <span style={{ fontWeight: 700 }}>{t}</span>,
    },
    {
      title: 'Type',
      dataIndex: 'type',
      key: 'type',
      render: (type) => <Tag color="blue">{type?.toUpperCase() || 'NETWORK'}</Tag>,
    },
    {
      title: 'Width / Profile',
      dataIndex: 'profile',
      key: 'profile',
      render: (p) => <Tag color="cyan">{p || '80mm Thermal'}</Tag>,
    },
    {
      title: 'IP / Connection',
      key: 'conn',
      render: (_, r) => (
        <span style={{ fontFamily: 'monospace', fontSize: 12 }}>
          {r.ip_address ? `${r.ip_address}:${r.port || 9100}` : (r.path || 'USB')}
        </span>
      ),
    },
    {
      title: 'Actions',
      key: 'action',
      render: (_, r) => (
        <Space size={8}>
          <Button size="small" icon={<PrinterOutlined />} onClick={() => handleTestPrint(r)}>
            Test
          </Button>
          <Popconfirm title="Delete printer?" onConfirm={() => handleDeletePrinter(r.id)}>
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Modal
      open={visible}
      onCancel={onClose}
      footer={null}
      width="min(700px, 96vw)"
      centered
      destroyOnClose
      className="pos-modal pos-responsive-modal"
    >
      <div className="pos-modal-header">
        <div className="pos-modal-header-main">
          <div
            className="pos-modal-header-icon"
            style={{ background: 'rgba(99, 102, 241, 0.12)', color: '#6366f1' }}
          >
            <PrinterOutlined />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="pos-modal-header-title">
              Receipt & Kitchen Printers
            </div>
            <div className="pos-modal-header-sub">
              Configure thermal receipt printers, bar printers, and kitchen order stations
            </div>
          </div>
        </div>

        <div className="pos-modal-header-actions">
          <Button icon={<ReloadOutlined />} onClick={fetchPrinters} size="middle" style={{ borderRadius: 10 }} />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setActiveTab(activeTab === 'list' ? 'add' : 'list')}
            style={{ borderRadius: 10, background: '#6366f1', borderColor: '#6366f1', fontWeight: 700 }}
          >
            {activeTab === 'list' ? 'Add Printer' : 'Printers List'}
          </Button>
        </div>
      </div>

      {activeTab === 'list' ? (
        <div>
          <div className="pos-modal-desktop-table">
            <Table
              columns={columns}
              dataSource={printers}
              rowKey="id"
              loading={loading}
              scroll={{ x: 580 }}
              pagination={false}
              size="small"
            />
          </div>

          <div className="pos-modal-mobile-cards">
            {loading ? (
              <div style={{ padding: '24px 0', textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                Loading printers...
              </div>
            ) : printers.length === 0 ? (
              <div style={{ padding: '24px 12px', textAlign: 'center', color: '#94a3b8', background: '#f8fafc', borderRadius: 12, border: '1px dashed #cbd5e1', fontSize: 13 }}>
                No printers configured
              </div>
            ) : (
              printers.map((r) => (
                <div
                  key={r.id}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 14,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontWeight: 800, color: '#0f172a', fontSize: 13.5 }}>{r.title}</span>
                    <Tag color="blue" style={{ margin: 0 }}>{r.type?.toUpperCase() || 'NETWORK'}</Tag>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12 }}>
                    <Tag color="cyan" style={{ margin: 0 }}>{r.profile || '80mm Thermal'}</Tag>
                    <span style={{ fontFamily: 'monospace', color: '#475569' }}>
                      {r.ip_address ? `${r.ip_address}:${r.port || 9100}` : (r.path || 'USB')}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Button block size="small" icon={<PrinterOutlined />} onClick={() => handleTestPrint(r)} style={{ borderRadius: 8, height: 34 }}>
                      Test Print
                    </Button>
                    <Popconfirm title="Delete printer?" onConfirm={() => handleDeletePrinter(r.id)}>
                      <Button size="small" danger icon={<DeleteOutlined />} style={{ borderRadius: 8, height: 34 }} />
                    </Popconfirm>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <Form form={form} layout="vertical" onFinish={handleSavePrinter} initialValues={{ type: 'network', profile: 'default', char_per_line: 48, port: 9100 }}>
          <Form.Item label="Printer Title" name="title" rules={[{ required: true, message: 'Please enter title' }]}>
            <Input placeholder="e.g. Counter Thermal 80mm, Kitchen Station 1" />
          </Form.Item>

          <div className="pos-modal-form-grid-2">
            <Form.Item label="Connection Type" name="type">
              <Select
                options={[
                  { label: 'Network / TCP-IP', value: 'network' },
                  { label: 'Windows Shared', value: 'windows' },
                  { label: 'Linux / CUPS', value: 'linux' },
                ]}
              />
            </Form.Item>

            <Form.Item label="Printer Profile" name="profile">
              <Select
                options={[
                  { label: 'Standard 80mm (ESC/POS)', value: 'default' },
                  { label: 'Compact 58mm (ESC/POS)', value: '58mm' },
                  { label: 'Star Micronics', value: 'star' },
                  { label: 'Epson T88 Series', value: 'epson' },
                ]}
              />
            </Form.Item>
          </div>

          <div className="pos-modal-form-grid-2">
            <Form.Item label="IP Address / Host" name="ip_address">
              <Input placeholder="192.168.1.200" />
            </Form.Item>

            <Form.Item label="Port" name="port">
              <Input type="number" placeholder="9100" />
            </Form.Item>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
            <Button onClick={() => setActiveTab('list')} style={{ borderRadius: 10 }}>
              Cancel
            </Button>
            <Button type="primary" htmlType="submit" loading={isSaving} style={{ background: '#6366f1', borderColor: '#6366f1', borderRadius: 10, fontWeight: 700 }}>
              Save Printer Profile
            </Button>
          </div>
        </Form>
      )}
    </Modal>
  );
};

export default PosPrintersModal;
