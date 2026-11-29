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
  Alert,
  Tooltip
} from 'antd';
import {
  KeyOutlined,
  PlusOutlined,
  DeleteOutlined,
  ReloadOutlined,
  CopyOutlined,
  SafetyCertificateOutlined,
  LockOutlined
} from '@ant-design/icons';
import axios from 'axios';
import { useAdminTheme } from '../../../hooks/useAdminTheme';
import { useTranslation } from '../../../contexts/LanguageContext';
import useTableBulkSelection from '../../../hooks/useTableBulkSelection';
import ListBulkActionsBar from '../../../components/common/ListBulkActionsBar';

const { Title, Text, Paragraph } = Typography;

export default function AdminApiKeysManager() {
  const adminTheme = useAdminTheme();
  const { t } = useTranslation();

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState([]);
  const apiKeySelection = useTableBulkSelection({ dataSource: data, rowKey: 'id' });
  const [modalVisible, setModalVisible] = useState(false);
  const [form] = Form.useForm();

  const fetchKeys = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/api/admin/api-keys');
      if (res.data?.status && Array.isArray(res.data.data)) {
        setData(res.data.data);
      }
    } catch (err) {
      message.error(t('failed_load_api_keys', 'Failed to retrieve API keys'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchKeys();
  }, []);

  const handleCreate = async () => {
    try {
      const values = await form.validateFields();
      const res = await axios.post('/api/admin/api-keys', values);
      if (res.data?.status) {
        message.success(t('api_key_created', 'New API Key generated successfully!'));
        setModalVisible(false);
        form.resetFields();
        fetchKeys();
      }
    } catch (err) {
      if (err.errorFields && err.errorFields.length > 0) {
        const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
        message.warning(`សូមបំពេញព័ត៌មានដែលចាំបាច់ (Required Fields)៖ ${missing.join(', ')}`);
        return;
      }
      message.error(t('failed_generate_api_key', 'Failed to generate API key'));
    }
  };

  const handleDelete = async (id) => {
    try {
      await axios.delete(`/api/admin/api-keys/${id}`);
      message.success(t('api_key_revoked', 'API Key revoked successfully!'));
      fetchKeys();
    } catch (err) {
      message.error(t('failed_revoke_key', 'Failed to revoke API key'));
    }
  };

  const copyToClipboard = (text) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      message.success(t('copied_clipboard', 'API key copied to clipboard!'));
    }
  };

  const columns = [
    {
      title: t('integration_reference', 'Integration Reference'),
      dataIndex: 'reference',
      key: 'reference',
      render: (val, r) => (
        <Space orientation="vertical" size={2}>
          <Text strong style={{ color: adminTheme.text, fontSize: 14 }}>{val}</Text>
          <Text type="secondary" style={{ fontSize: 11 }}>User: {r.username} (ID: #{r.user_id})</Text>
        </Space>
      )
    },
    {
      title: t('api_key', 'API Bearer Key'),
      dataIndex: 'key',
      key: 'key',
      render: (val) => (
        <Space>
          <Text code style={{ fontSize: 12, fontWeight: 600 }}>
            {val.length > 20 ? `${val.slice(0, 10)}••••••••••••${val.slice(-6)}` : val}
          </Text>
          <Tooltip title={t('copy_key', 'Copy Key')}>
            <Button size="small" type="text" icon={<CopyOutlined />} onClick={() => copyToClipboard(val)} />
          </Tooltip>
        </Space>
      )
    },
    {
      title: t('permission_level', 'Access Level'),
      dataIndex: 'level',
      key: 'level',
      render: (val) => (
        <Tag color={val >= 10 ? 'red' : val >= 5 ? 'orange' : 'green'}>
          {val >= 10 ? 'SuperAdmin' : val >= 5 ? 'Read/Write' : 'Read Only'} (Lvl {val})
        </Tag>
      )
    },
    {
      title: t('ip_whitelist', 'IP Restrictions'),
      dataIndex: 'ip_addresses',
      key: 'ip_addresses',
      render: (val) => <Tag color="default">{val || 'Any IP (0.0.0.0/0)'}</Tag>
    },
    {
      title: t('created_at', 'Created Date'),
      dataIndex: 'date_created',
      key: 'date_created',
      render: (val) => <Text style={{ fontSize: 12 }}>{new Date(val).toLocaleDateString()}</Text>
    },
    {
      title: t('action', 'Action'),
      key: 'action',
      align: 'right',
      render: (_, r) => (
        <Popconfirm
          title={t('confirm_revoke', 'Revoke this API Key immediately? External apps using this key will lose access.')}
          onConfirm={() => handleDelete(r.id)}
          okText={t('revoke', 'Revoke')}
          cancelText={t('cancel', 'Cancel')}
          okButtonProps={{ danger: true }}
        >
          <Button size="small" danger icon={<DeleteOutlined />}>
            {t('revoke', 'Revoke')}
          </Button>
        </Popconfirm>
      )
    }
  ];

  return (
    <div style={{ padding: '24px 28px', maxWidth: 1300, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <Title level={3} style={{ margin: 0, color: adminTheme.text }}>
            <KeyOutlined style={{ marginRight: 10, color: '#f59e0b' }} />
            {t('api_keys_title', 'Developer API Keys & Webhooks')}
          </Title>
          <Paragraph type="secondary" style={{ margin: '4px 0 0 0' }}>
            {t('api_keys_desc', 'Issue and revoke secure bearer tokens for mobile apps, external ERP connectors, and third-party accounting software.')}
          </Paragraph>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchKeys}>
            {t('refresh', 'Refresh')}
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalVisible(true)} style={{ background: '#f59e0b', borderColor: '#f59e0b' }}>
            {t('generate_new_key', 'Generate API Key')}
          </Button>
        </Space>
      </div>

      {/* Security Alert */}
      <Alert
        message={t('api_security_header', 'Production Security Notice')}
        description={t('api_security_desc', 'All API keys grant direct programmatic access to products, sales, and inventory data. Keep private keys secure and restrict IP addresses where possible.')}
        type="warning"
        showIcon
        icon={<LockOutlined />}
        style={{ marginBottom: 20, borderRadius: 12 }}
      />

      {/* KPI Cards */}
      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={24} sm={8}>
          <Card style={{ borderRadius: 14, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
            <Statistic
              title={t('active_keys', 'Active API Keys')}
              value={data.length}
              prefix={<KeyOutlined style={{ color: '#f59e0b' }} />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card style={{ borderRadius: 14, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
            <Statistic
              title={t('gateway_status', 'REST API Gateway')}
              value="Online (v1/v2)"
              valueStyle={{ color: '#059669', fontSize: 18 }}
              prefix={<SafetyCertificateOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card style={{ borderRadius: 14, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
            <Statistic
              title={t('auth_protocol', 'Authentication Protocol')}
              value="Bearer Token / HTTP Header"
              valueStyle={{ color: '#2563eb', fontSize: 14 }}
            />
          </Card>
        </Col>
      </Row>

      {/* Table */}
      <Card style={{ borderRadius: 16, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
        <ListBulkActionsBar
          selectedCount={apiKeySelection.selectedCount}
          totalCount={data.length}
          itemLabel="API keys"
          onExportSelected={() => apiKeySelection.exportSelected({ columns, fileName: 'aura_api_keys' })}
          onBulkDelete={() =>
            apiKeySelection.runBulkDelete(
              (id) => axios.delete(`/api/admin/api-keys/${id}`),
              { onRefresh: fetchKeys, entityLabel: 'API key' }
            )
          }
          bulkDeleting={apiKeySelection.bulkDeleting}
          onClear={apiKeySelection.clearSelection}
        />
        <Table
          rowKey="id"
          rowSelection={apiKeySelection.rowSelection}
          loading={loading}
          dataSource={data}
          columns={columns}
          pagination={{ pageSize: 10 }}
        />
      </Card>

      {/* Modal */}
      <Modal
        title={t('generate_api_key_modal', 'Generate New Integration API Key')}
        open={modalVisible}
        onOk={handleCreate}
        onCancel={() => setModalVisible(false)}
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }} initialValues={{ level: 1, ip_addresses: '' }}>
          <Form.Item
            name="reference"
            label={t('integration_name', 'Integration / Application Name')}
            rules={[{ required: true, message: 'Please enter a reference name' }]}
          >
            <Input placeholder="e.g. Mobile POS Sync, Accounting Webhook, Telegram Bot" />
          </Form.Item>

          <Form.Item name="level" label={t('access_level', 'Access Level')}>
            <Input.Group compact>
              <InputNumber min={1} max={10} style={{ width: '100%' }} />
            </Input.Group>
          </Form.Item>

          <Form.Item
            name="ip_addresses"
            label={t('ip_restrictions', 'Allowed IP Addresses (Optional)')}
            extra="Leave blank to allow requests from any IP address"
          >
            <Input placeholder="e.g. 192.168.1.100, 10.0.0.5" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
