import React, { useState, useEffect } from 'react';
import {
  Card,
  Table,
  Button,
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  Tag,
  Space,
  Typography,
  message,
  Popconfirm,
  Row,
  Col,
  Statistic,
  Alert
} from 'antd';
import {
  PercentageOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  ReloadOutlined,
  DollarOutlined,
  CheckCircleOutlined
} from '@ant-design/icons';
import axios from 'axios';
import { useAdminTheme } from '../../../hooks/useAdminTheme';
import { useTranslation } from '../../../contexts/LanguageContext';
import useTableBulkSelection from '../../../hooks/useTableBulkSelection';
import ListBulkActionsBar from '../../../components/common/ListBulkActionsBar';

const { Title, Text, Paragraph } = Typography;
const { Option } = Select;

export default function AdminTaxRatesManager() {
  const adminTheme = useAdminTheme();
  const { t } = useTranslation();

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState([]);
  const taxSelection = useTableBulkSelection({ dataSource: data, rowKey: 'id' });
  const [modalVisible, setModalVisible] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [form] = Form.useForm();

  const fetchTaxRates = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/api/admin/tax-rates');
      if (res.data?.status && Array.isArray(res.data.data)) {
        setData(res.data.data);
      }
    } catch (err) {
      message.error(t('failed_load_tax_rates', 'Failed to load tax rates'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTaxRates();
  }, []);

  const handleOpenModal = (record = null) => {
    setEditingRecord(record);
    if (record) {
      form.setFieldsValue({
        name: record.name,
        code: record.code,
        rate: record.rate,
        type: String(record.type || '1')
      });
    } else {
      form.resetFields();
      form.setFieldsValue({ type: '1', rate: 10 });
    }
    setModalVisible(true);
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      if (editingRecord) {
        await axios.put(`/api/admin/tax-rates/${editingRecord.id}`, values);
        message.success(t('tax_rate_updated', 'Tax rate updated successfully!'));
      } else {
        await axios.post('/api/admin/tax-rates', values);
        message.success(t('tax_rate_created', 'Tax rate created successfully!'));
      }
      setModalVisible(false);
      fetchTaxRates();
    } catch (err) {
      if (err.errorFields && err.errorFields.length > 0) {
        const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
        message.warning(`សូមបំពេញព័ត៌មានដែលចាំបាច់ (Required Fields)៖ ${missing.join(', ')}`);
        return;
      }
      message.error(t('failed_save_tax_rate', 'Failed to save tax rate'));
    }
  };

  const handleDelete = async (id) => {
    try {
      await axios.delete(`/api/admin/tax-rates/${id}`);
      message.success(t('tax_rate_deleted', 'Tax rate deleted successfully!'));
      fetchTaxRates();
    } catch (err) {
      message.error(t('failed_delete_tax_rate', 'Failed to delete tax rate'));
    }
  };

  const columns = [
    {
      title: t('tax_name', 'Tax Name'),
      dataIndex: 'name',
      key: 'name',
      render: (val, r) => (
        <Space orientation="vertical" size={2}>
          <Text strong style={{ color: adminTheme.text, fontSize: 14 }}>{val}</Text>
          <Text type="secondary" style={{ fontSize: 11 }}>ID: #{r.id}</Text>
        </Space>
      )
    },
    {
      title: t('tax_code', 'Code / Symbol'),
      dataIndex: 'code',
      key: 'code',
      render: (val) => <Tag color="blue">{val || 'N/A'}</Tag>
    },
    {
      title: t('tax_rate', 'Rate'),
      dataIndex: 'rate',
      key: 'rate',
      render: (val, r) => (
        <Text strong style={{ color: '#059669', fontSize: 15, fontFamily: 'monospace' }}>
          {r.type === '1' ? `${val}%` : `$${Number(val).toFixed(2)}`}
        </Text>
      )
    },
    {
      title: t('tax_type', 'Calculation Type'),
      dataIndex: 'type',
      key: 'type',
      render: (val) => (
        <Tag color={val === '1' ? 'purple' : 'cyan'}>
          {val === '1' ? t('percentage', 'Percentage (%)') : t('fixed_amount', 'Fixed Amount ($)')}
        </Tag>
      )
    },
    {
      title: t('actions', 'Actions'),
      key: 'actions',
      align: 'right',
      render: (_, r) => (
        <Space>
          <Button
            size="small"
            icon={<EditOutlined />}
            onClick={() => handleOpenModal(r)}
          >
            {t('edit', 'Edit')}
          </Button>
          <Popconfirm
            title={t('confirm_delete', 'Are you sure you want to delete this tax rate?')}
            onConfirm={() => handleDelete(r.id)}
            okText={t('yes', 'Yes')}
            cancelText={t('no', 'No')}
          >
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <div style={{ padding: '24px 28px', maxWidth: 1300, margin: '0 auto' }}>
      {/* Page Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <Title level={3} style={{ margin: 0, color: adminTheme.text }}>
            <PercentageOutlined style={{ marginRight: 10, color: '#f43f5e' }} />
            {t('tax_rates_title', 'Tax Rates Management')}
          </Title>
          <Paragraph type="secondary" style={{ margin: '4px 0 0 0' }}>
            {t('tax_rates_desc', 'Configure VAT, GST, and sales tax rules applied automatically during POS checkout and invoicing.')}
          </Paragraph>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchTaxRates}>
            {t('refresh', 'Refresh')}
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => handleOpenModal(null)} style={{ background: '#f43f5e', borderColor: '#f43f5e' }}>
            {t('add_tax_rate', 'Add Tax Rate')}
          </Button>
        </Space>
      </div>

      {/* KPI Cards */}
      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={24} sm={8}>
          <Card style={{ borderRadius: 14, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
            <Statistic
              title={t('configured_taxes', 'Configured Tax Rates')}
              value={data.length}
              prefix={<PercentageOutlined style={{ color: '#f43f5e' }} />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card style={{ borderRadius: 14, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
            <Statistic
              title={t('standard_vat', 'Standard VAT (Cambodia)')}
              value="10%"
              valueStyle={{ color: '#059669' }}
              prefix={<CheckCircleOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card style={{ borderRadius: 14, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
            <Statistic
              title={t('zero_rate', 'Zero / Non-Taxable')}
              value="0%"
              prefix={<DollarOutlined style={{ color: '#64748b' }} />}
            />
          </Card>
        </Col>
      </Row>

      {/* Main Table */}
      <Card style={{ borderRadius: 16, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
        <ListBulkActionsBar
          selectedCount={taxSelection.selectedCount}
          totalCount={data.length}
          itemLabel="tax rates"
          onExportSelected={() => taxSelection.exportSelected({ columns, fileName: 'aura_tax_rates' })}
          onBulkDelete={() =>
            taxSelection.runBulkDelete(
              (id) => axios.delete(`/api/admin/tax-rates/${id}`),
              { onRefresh: fetchTaxRates, entityLabel: 'tax rate' }
            )
          }
          bulkDeleting={taxSelection.bulkDeleting}
          onClear={taxSelection.clearSelection}
        />
        <Table
          rowKey="id"
          rowSelection={taxSelection.rowSelection}
          loading={loading}
          dataSource={data}
          columns={columns}
          pagination={{ pageSize: 10 }}
        />
      </Card>

      {/* Add / Edit Modal */}
      <Modal
        title={editingRecord ? t('edit_tax_rate', 'Edit Tax Rate') : t('add_new_tax_rate', 'Add New Tax Rate')}
        open={modalVisible}
        onOk={handleSave}
        onCancel={() => setModalVisible(false)}
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="name"
            label={t('tax_name', 'Tax Name')}
            rules={[{ required: true, message: 'Please enter tax rate name' }]}
          >
            <Input placeholder="e.g. VAT 10%, Service Charge 5%" />
          </Form.Item>

          <Form.Item
            name="code"
            label={t('tax_code', 'Code / Abbreviation')}
            rules={[{ required: true, message: 'Please enter a code' }]}
          >
            <Input placeholder="e.g. VAT10, SC5, NT" />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="rate"
                label={t('rate_value', 'Rate Value')}
                rules={[{ required: true }]}
              >
                <InputNumber min={0} max={100} step={0.5} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="type"
                label={t('type', 'Rate Type')}
                rules={[{ required: true }]}
              >
                <Select>
                  <Option value="1">{t('percentage', 'Percentage (%)')}</Option>
                  <Option value="2">{t('fixed_amount', 'Fixed Amount ($)')}</Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </div>
  );
}
