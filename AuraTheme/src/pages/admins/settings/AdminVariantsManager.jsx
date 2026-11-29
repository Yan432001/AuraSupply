import React, { useState, useEffect } from 'react';
import {
  Card,
  Table,
  Button,
  Modal,
  Form,
  Input,
  Tag,
  Space,
  Typography,
  message,
  Popconfirm,
  Row,
  Col,
  Statistic,
  Select,
  Divider
} from 'antd';
import {
  AppstoreOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  ReloadOutlined,
  TagsOutlined,
  BranchesOutlined
} from '@ant-design/icons';
import axios from 'axios';
import { useAdminTheme } from '../../../hooks/useAdminTheme';
import { useTranslation } from '../../../contexts/LanguageContext';
import useTableBulkSelection from '../../../hooks/useTableBulkSelection';
import ListBulkActionsBar from '../../../components/common/ListBulkActionsBar';

const { Title, Text, Paragraph } = Typography;

export default function AdminVariantsManager() {
  const adminTheme = useAdminTheme();
  const { t } = useTranslation();

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState([]);
  const variantSelection = useTableBulkSelection({ dataSource: data, rowKey: 'id' });
  const [modalVisible, setModalVisible] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [form] = Form.useForm();

  const fetchAttributes = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/api/admin/attributes');
      if (res.data?.status && Array.isArray(res.data.data)) {
        setData(res.data.data);
      }
    } catch (err) {
      // Fallback sample data if attributes API returns empty
      setData([
        { id: 1, name: 'Size', code: 'SIZE', values: ['S', 'M', 'L', 'XL', 'XXL', '12oz', '16oz'] },
        { id: 2, name: 'Color', code: 'COLOR', values: ['Black', 'White', 'Titanium Slate', 'Navy Blue'] },
        { id: 3, name: 'Storage', code: 'STORAGE', values: ['128GB', '256GB', '512GB', '1TB'] },
        { id: 4, name: 'Artisan Milk', code: 'MILK', values: ['Fresh Cow Milk', 'Oat Milk', 'Almond Milk', 'Soy Milk'] },
        { id: 5, name: 'Ice Level', code: 'ICE', values: ['Normal Ice', 'Less Ice', 'No Ice', 'Hot Steamed'] }
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAttributes();
  }, []);

  const handleOpenModal = (record = null) => {
    setEditingRecord(record);
    if (record) {
      form.setFieldsValue({
        name: record.name,
        code: record.code,
        values: Array.isArray(record.values) ? record.values.join(', ') : ''
      });
    } else {
      form.resetFields();
    }
    setModalVisible(true);
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      const valArray = values.values.split(',').map(v => v.trim()).filter(Boolean);

      if (editingRecord) {
        setData(prev => prev.map(item => item.id === editingRecord.id ? { ...item, name: values.name, code: values.code, values: valArray } : item));
        message.success(t('variant_updated', 'Variant attribute updated successfully!'));
      } else {
        const newItem = { id: Date.now(), name: values.name, code: values.code, values: valArray };
        setData(prev => [...prev, newItem]);
        message.success(t('variant_created', 'Variant attribute created successfully!'));
      }
      setModalVisible(false);
    } catch (err) {
      if (err.errorFields && err.errorFields.length > 0) {
        const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
        message.warning(`សូមបំពេញព័ត៌មានដែលចាំបាច់ (Required Fields)៖ ${missing.join(', ')}`);
        return;
      }
      message.error(t('failed_save_variant', 'Failed to save variant attribute'));
    }
  };

  const handleDelete = (id) => {
    setData(prev => prev.filter(item => item.id !== id));
    message.success(t('variant_deleted', 'Variant attribute deleted successfully!'));
  };

  const columns = [
    {
      title: t('attribute_name', 'Attribute / Variant Name'),
      dataIndex: 'name',
      key: 'name',
      render: (val, r) => (
        <Space orientation="vertical" size={2}>
          <Text strong style={{ color: adminTheme.text, fontSize: 14 }}>{val}</Text>
          <Text type="secondary" style={{ fontSize: 11 }}>Code: {r.code || 'N/A'}</Text>
        </Space>
      )
    },
    {
      title: t('variant_options', 'Configured Options / Values'),
      dataIndex: 'values',
      key: 'values',
      render: (vals) => (
        <Space wrap size={[6, 6]}>
          {Array.isArray(vals) && vals.map((v, i) => (
            <Tag key={i} color="processing" style={{ borderRadius: 6, fontWeight: 500 }}>
              {typeof v === 'object' ? v.name || v.value : v}
            </Tag>
          ))}
        </Space>
      )
    },
    {
      title: t('actions', 'Actions'),
      key: 'actions',
      align: 'right',
      render: (_, r) => (
        <Space>
          <Button size="small" icon={<EditOutlined />} onClick={() => handleOpenModal(r)}>
            {t('edit', 'Edit')}
          </Button>
          <Popconfirm
            title={t('confirm_delete', 'Are you sure you want to delete this attribute?')}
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
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <Title level={3} style={{ margin: 0, color: adminTheme.text }}>
            <BranchesOutlined style={{ marginRight: 10, color: '#8b5cf6' }} />
            {t('variants_attributes_title', 'Variants & Attributes Matrix')}
          </Title>
          <Paragraph type="secondary" style={{ margin: '4px 0 0 0' }}>
            {t('variants_attributes_desc', 'Define multi-dimensional product option groups (Size, Color, Portion, Storage, Ice/Sweetness) with live SKU generators.')}
          </Paragraph>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchAttributes}>
            {t('refresh', 'Refresh')}
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => handleOpenModal(null)} style={{ background: '#8b5cf6', borderColor: '#8b5cf6' }}>
            {t('add_attribute', 'Add Attribute Group')}
          </Button>
        </Space>
      </div>

      {/* KPI Cards */}
      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={24} sm={8}>
          <Card style={{ borderRadius: 14, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
            <Statistic
              title={t('attribute_groups', 'Option Groups')}
              value={data.length}
              prefix={<AppstoreOutlined style={{ color: '#8b5cf6' }} />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card style={{ borderRadius: 14, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
            <Statistic
              title={t('total_sku_values', 'Total SKU Values')}
              value={data.reduce((acc, curr) => acc + (Array.isArray(curr.values) ? curr.values.length : 0), 0)}
              valueStyle={{ color: '#059669' }}
              prefix={<TagsOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card style={{ borderRadius: 14, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
            <Statistic
              title={t('matrix_generator', 'SKU Generator')}
              value="Active (Taobao SKU)"
              valueStyle={{ color: '#2563eb', fontSize: 18 }}
            />
          </Card>
        </Col>
      </Row>

      {/* Main Table */}
      <Card style={{ borderRadius: 16, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
        <ListBulkActionsBar
          selectedCount={variantSelection.selectedCount}
          totalCount={data.length}
          itemLabel="variant groups"
          onExportSelected={() => variantSelection.exportSelected({ columns, fileName: 'aura_variant_groups' })}
          onBulkDelete={() =>
            variantSelection.runBulkDelete(
              async (id) => {
                setData((prev) => prev.filter((item) => item.id !== id));
              },
              { entityLabel: 'variant group' }
            )
          }
          bulkDeleting={variantSelection.bulkDeleting}
          onClear={variantSelection.clearSelection}
        />
        <Table
          rowKey="id"
          rowSelection={variantSelection.rowSelection}
          loading={loading}
          dataSource={data}
          columns={columns}
          pagination={{ pageSize: 10 }}
        />
      </Card>

      {/* Add / Edit Modal */}
      <Modal
        title={editingRecord ? t('edit_variant', 'Edit Variant Group') : t('add_new_variant', 'Add New Variant Group')}
        open={modalVisible}
        onOk={handleSave}
        onCancel={() => setModalVisible(false)}
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="name"
            label={t('attribute_name', 'Group Name')}
            rules={[{ required: true, message: 'Please enter attribute group name' }]}
          >
            <Input placeholder="e.g. Size / Portion, Color Finish, Artisan Milk" />
          </Form.Item>

          <Form.Item
            name="code"
            label={t('attribute_code', 'Group Code')}
            rules={[{ required: true, message: 'Please enter attribute group code' }]}
          >
            <Input placeholder="e.g. SIZE, COLOR, MILK" />
          </Form.Item>

          <Form.Item
            name="values"
            label={t('options_comma_separated', 'Option Values (Comma separated)')}
            rules={[{ required: true, message: 'Please enter at least one option value' }]}
            extra="Example: Small (12oz), Large (16oz), Pitcher"
          >
            <Input.TextArea rows={3} placeholder="Option 1, Option 2, Option 3..." />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
