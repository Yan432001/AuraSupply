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
  Avatar
} from 'antd';
import {
  ShopOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  ReloadOutlined,
  PictureOutlined
} from '@ant-design/icons';
import axios from 'axios';
import { useAdminTheme } from '../../../hooks/useAdminTheme';
import { useTranslation } from '../../../contexts/LanguageContext';
import AuraAssetUploader from '../../../components/common/AuraAssetUploader';
import useTableBulkSelection from '../../../hooks/useTableBulkSelection';
import ListBulkActionsBar from '../../../components/common/ListBulkActionsBar';

const { Title, Text, Paragraph } = Typography;
const { TextArea } = Input;

export default function AdminBrandsManager() {
  const adminTheme = useAdminTheme();
  const { t } = useTranslation();

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState([]);
  const brandSelection = useTableBulkSelection({ dataSource: data, rowKey: 'id' });
  const [modalVisible, setModalVisible] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [form] = Form.useForm();

  const fetchBrands = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/api/admin/brands');
      if (res.data?.status && Array.isArray(res.data.data)) {
        setData(res.data.data);
      }
    } catch (err) {
      message.error(t('failed_load_brands', 'Failed to load brands'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBrands();
  }, []);

  const handleOpenModal = (record = null) => {
    setEditingRecord(record);
    if (record) {
      form.setFieldsValue({
        name: record.name,
        code: record.code,
        slug: record.slug,
        image: record.image,
        description: record.description
      });
    } else {
      form.resetFields();
    }
    setModalVisible(true);
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      if (editingRecord) {
        await axios.put(`/api/admin/brands/${editingRecord.id}`, values);
        message.success(t('brand_updated', 'Brand updated successfully!'));
      } else {
        await axios.post('/api/admin/brands', values);
        message.success(t('brand_created', 'Brand created successfully!'));
      }
      setModalVisible(false);
      fetchBrands();
    } catch (err) {
      if (err.errorFields && err.errorFields.length > 0) {
        const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
        message.warning(`សូមបំពេញព័ត៌មានដែលចាំបាច់ (Required Fields)៖ ${missing.join(', ')}`);
        return;
      }
      message.error(t('failed_save_brand', 'Failed to save brand'));
    }
  };

  const handleDelete = async (id) => {
    try {
      await axios.delete(`/api/admin/brands/${id}`);
      message.success(t('brand_deleted', 'Brand deleted successfully!'));
      fetchBrands();
    } catch (err) {
      message.error(t('failed_delete_brand', 'Failed to delete brand'));
    }
  };

  const columns = [
    {
      title: t('brand', 'Brand'),
      dataIndex: 'name',
      key: 'name',
      render: (val, r) => (
        <Space size={12}>
          {r.image ? (
            <Avatar shape="square" size={44} src={r.image.startsWith('http') || r.image.startsWith('/') ? r.image : `/assets/uploads/${r.image}`} />
          ) : (
            <Avatar shape="square" size={44} style={{ background: '#e0f2fe', color: '#0284c7' }}>
              {val?.slice(0, 2).toUpperCase()}
            </Avatar>
          )}
          <Space orientation="vertical" size={2}>
            <Text strong style={{ color: adminTheme.text, fontSize: 14 }}>{val}</Text>
            <Text type="secondary" style={{ fontSize: 11 }}>Code: {r.code || 'N/A'}</Text>
          </Space>
        </Space>
      )
    },
    {
      title: t('slug', 'Slug / URL Key'),
      dataIndex: 'slug',
      key: 'slug',
      render: (val) => <Tag color="blue">{val || 'auto'}</Tag>
    },
    {
      title: t('description', 'Description'),
      dataIndex: 'description',
      key: 'description',
      render: (val) => <Text type="secondary" ellipsis={{ tooltip: val }} style={{ maxWidth: 300 }}>{val || '-'}</Text>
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
            title={t('confirm_delete', 'Are you sure you want to delete this brand?')}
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
            <ShopOutlined style={{ marginRight: 10, color: '#3b82f6' }} />
            {t('brands_title', 'Brand Master Data')}
          </Title>
          <Paragraph type="secondary" style={{ margin: '4px 0 0 0' }}>
            {t('brands_desc', 'Manage product manufacturers, authentic brand labels, logos, and catalog filtering tags.')}
          </Paragraph>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchBrands}>
            {t('refresh', 'Refresh')}
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => handleOpenModal(null)}>
            {t('add_brand', 'Add Brand')}
          </Button>
        </Space>
      </div>

      {/* KPI Cards */}
      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={24} sm={8}>
          <Card style={{ borderRadius: 14, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
            <Statistic
              title={t('total_brands', 'Total Registered Brands')}
              value={data.length}
              prefix={<ShopOutlined style={{ color: '#3b82f6' }} />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card style={{ borderRadius: 14, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
            <Statistic
              title={t('with_logo', 'Brands with Logo')}
              value={data.filter(b => b.image).length}
              valueStyle={{ color: '#059669' }}
              prefix={<PictureOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card style={{ borderRadius: 14, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
            <Statistic
              title={t('catalog_status', 'Catalog Status')}
              value="Synchronized"
              valueStyle={{ color: '#0284c7', fontSize: 18 }}
            />
          </Card>
        </Col>
      </Row>

      {/* Table */}
      <Card style={{ borderRadius: 16, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
        <ListBulkActionsBar
          selectedCount={brandSelection.selectedCount}
          totalCount={data.length}
          itemLabel="brands"
          onExportSelected={() => brandSelection.exportSelected({ columns, fileName: 'aura_brands' })}
          onBulkDelete={() =>
            brandSelection.runBulkDelete(
              (id) => axios.delete(`/api/admin/brands/${id}`),
              { onRefresh: fetchBrands, entityLabel: 'brand' }
            )
          }
          bulkDeleting={brandSelection.bulkDeleting}
          onClear={brandSelection.clearSelection}
        />
        <Table
          rowKey="id"
          rowSelection={brandSelection.rowSelection}
          loading={loading}
          dataSource={data}
          columns={columns}
          pagination={{ pageSize: 10 }}
        />
      </Card>

      {/* Add / Edit Modal */}
      <Modal
        title={editingRecord ? t('edit_brand', 'Edit Brand') : t('add_new_brand', 'Add New Brand')}
        open={modalVisible}
        onOk={handleSave}
        onCancel={() => setModalVisible(false)}
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="name"
            label={t('brand_name', 'Brand Name')}
            rules={[{ required: true, message: 'Please enter brand name' }]}
          >
            <Input placeholder="e.g. Starbucks, Nissin Japan, Apple" />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="code" label={t('brand_code', 'Brand Code')}>
                <Input placeholder="e.g. BR-001" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="slug" label={t('slug', 'Slug / URL Key')}>
                <Input placeholder="e.g. nissin-japan" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="image" label={t('brand_logo', 'Brand Logo URL')}>
            <AuraAssetUploader
              value={form.getFieldValue('image')}
              onChange={(url) => form.setFieldsValue({ image: url })}
              targetFolder="logos"
            />
          </Form.Item>

          <Form.Item name="description" label={t('description', 'Description')}>
            <TextArea rows={3} placeholder="Brief brand overview or manufacturer details" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
