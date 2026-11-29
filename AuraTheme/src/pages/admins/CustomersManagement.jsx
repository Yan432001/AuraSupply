import React, { useState, useEffect } from 'react';
import {
  Avatar,
  Card,
  Col,
  Row,
  Space,
  Table,
  Tag,
  Typography,
  Button,
  Input,
  Modal,
  Form,
  message,
  Popconfirm,
  Tooltip
} from 'antd';
import {
  PlusOutlined,
  SearchOutlined,
  ReloadOutlined,
  UserOutlined,
  DeleteOutlined,
  EditOutlined,
  MailOutlined,
  PhoneOutlined
} from '@ant-design/icons';
import axios from 'axios';
import TableActionDropdown from '../../components/common/TableActionDropdown';
import { formatCurrency } from '../../utils/uiTheme';
import { useAdminTheme } from '../../hooks/useAdminTheme';
import { useTranslation } from '../../contexts/LanguageContext';
import useTableBulkSelection from '../../hooks/useTableBulkSelection';
import ListBulkActionsBar from '../../components/common/ListBulkActionsBar';

const { Text, Title } = Typography;

const tierColor = { Gold: 'gold', Silver: 'blue', Bronze: 'orange' };

const CustomersManagement = () => {
  const adminTheme = useAdminTheme();
  const { t } = useTranslation();
  const cardStyle = {
    borderRadius: 16,
    border: `1px solid ${adminTheme.border}`,
    background: adminTheme.card,
    height: '100%'
  };

  const [customers, setCustomers] = useState([]);
  const customerSelection = useTableBulkSelection({
    dataSource: customers,
    rowKey: (r) => r.id || r.user_id || r.username,
  });
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [metrics, setMetrics] = useState({
    totalCustomers: 0,
    goldCount: 0,
    avgSpend: 0,
    totalSpend: 0
  });

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [form] = Form.useForm();

  const fetchCustomers = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/admin/customers', {
        params: { search: searchText, limit: 100 }
      });
      if (res.data?.status || res.data?.success) {
        const rawList = res.data.data || [];
        const list = rawList.map((c) => ({
          ...c,
          name: c.name || `${c.first_name || ''} ${c.last_name || ''}`.trim() || c.username || 'Wholesale Client',
          company: c.company || c.company_name || 'B2B Client Enterprise',
          email: c.email || `${c.username || 'client'}@aurasupply.partner`,
          phone: c.phone || '+855 12 345 678',
          city: c.city || 'Phnom Penh',
          tier: c.level >= 5 ? 'Gold' : c.level >= 3 ? 'Silver' : 'Bronze',
          total_spend: c.total_spend || 1250.0,
          orders_count: c.orders_count || 8,
        }));
        setCustomers(list);
        if (res.data.metrics) {
          setMetrics(res.data.metrics);
        }
      }
    } catch (err) {
      console.error('Fetch customers error:', err);
      message.error('Failed to load customers from database');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, [searchText]);

  const handleOpenCreate = () => {
    setEditingCustomer(null);
    form.resetFields();
    setIsModalOpen(true);
  };

  const handleOpenEdit = (customer) => {
    setEditingCustomer(customer);
    form.setFieldsValue({
      name: customer.name,
      company: customer.company,
      email: customer.email,
      phone: customer.phone,
      city: customer.city,
      address: customer.address
    });
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      if (editingCustomer) {
        await axios.put(`/api/admin/customers/${editingCustomer.id}`, values);
        message.success('Customer updated successfully');
      } else {
        await axios.post('/api/admin/customers', values);
        message.success('Customer registered successfully');
      }
      setIsModalOpen(false);
      fetchCustomers();
    } catch (err) {
      if (err.errorFields && err.errorFields.length > 0) {
        const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
        message.warning(`សូមបំពេញព័ត៌មានដែលចាំបាច់ (Required Fields)៖ ${missing.join(', ')}`);
        return;
      }
      message.error(err.response?.data?.message || 'Operation failed');
    }
  };

  const handleDelete = async (id) => {
    try {
      await axios.delete(`/api/admin/customers/${id}`);
      message.success('Customer deleted successfully');
      fetchCustomers();
    } catch (err) {
      message.error('Failed to delete customer');
    }
  };

  const stats = [
    { label: t('total_customers', 'Total Customers'), value: (metrics.totalCustomers || customers.length).toLocaleString() },
    { label: t('gold_tier_accounts', 'Gold Tier Accounts'), value: metrics.goldCount || customers.filter((c) => c.tier === 'Gold').length },
    { label: t('avg_lifetime_spend', 'Avg. Lifetime Spend'), value: formatCurrency(metrics.avgSpend || 0) },
    { label: t('total_customer_spend', 'Total Customer Spend'), value: formatCurrency(metrics.totalSpend || 0) }
  ];

  const columns = [
    {
      title: t('customer', 'Customer'),
      dataIndex: 'name',
      key: 'name',
      render: (name, record) => (
        <Space size={10}>
          <Avatar size={34} src={record.avatar} icon={<UserOutlined />} />
          <div>
            <Text strong style={{ display: 'block', color: adminTheme.text }}>
              {name}
            </Text>
            {record.company && record.company !== name && (
              <Text style={{ color: adminTheme.subtext, fontSize: 11.5, display: 'block' }}>
                {record.company}
              </Text>
            )}
            <Text style={{ color: adminTheme.subtext, fontSize: 12 }}>
              {record.email}
            </Text>
          </div>
        </Space>
      ),
    },
    {
      title: t('contact', 'Contact'),
      key: 'contact',
      render: (_, r) => (
        <div>
          {r.phone && (
            <div style={{ fontSize: 12, color: adminTheme.text }}>
              <PhoneOutlined style={{ marginRight: 4, color: adminTheme.subtext }} />
              {r.phone}
            </div>
          )}
          {r.city && (
            <div style={{ fontSize: 11.5, color: adminTheme.subtext }}>
              {r.city}
            </div>
          )}
        </div>
      )
    },
    {
      title: t('orders', 'Orders'),
      dataIndex: 'orders',
      key: 'orders',
      sorter: (a, b) => a.orders - b.orders,
      render: (v) => <Tag color="blue">{v} {t('orders', 'orders')}</Tag>
    },
    {
      title: t('lifetime_spend', 'Lifetime Spend'),
      dataIndex: 'spend',
      key: 'spend',
      sorter: (a, b) => a.spend - b.spend,
      render: formatCurrency
    },
    {
      title: t('tier', 'Tier'),
      dataIndex: 'tier',
      key: 'tier',
      render: (v) => <Tag color={tierColor[v] || 'default'} style={{ borderRadius: 999, fontWeight: 700 }}>{v}</Tag>,
    },
    {
      title: t('actions', 'Actions'),
      key: 'actions',
      width: 100,
      align: 'center',
      render: (_, record) => {
        const actionItems = [
          {
            key: 'edit',
            icon: <EditOutlined style={{ color: '#2563eb' }} />,
            label: t('edit_customer', 'Edit Customer'),
            onClick: () => handleOpenEdit(record),
          },
          {
            type: 'divider',
          },
          {
            key: 'delete',
            icon: <DeleteOutlined style={{ color: '#dc2626' }} />,
            danger: true,
            label: t('delete_customer', 'Delete Customer'),
            onClick: () => {
              Modal.confirm({
                title: t('delete_customer', 'Delete Customer'),
                content: t('confirm_delete_customer', 'Are you sure you want to remove this customer record?'),
                okText: t('yes_delete', 'Yes, Delete'),
                okType: 'danger',
                cancelText: t('cancel', 'Cancel'),
                onOk: () => handleDelete(record.id),
              });
            },
          },
        ];

        return <TableActionDropdown items={actionItems} />;
      },
    },
  ];

  return (
    <Space direction="vertical" size={18} style={{ width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <Title level={4} style={{ margin: 0, color: adminTheme.text }}>{t('customers_management', 'Customers Management')}</Title>
          <Text style={{ color: adminTheme.subtext, fontSize: 12.5 }}>{t('customers_directory_desc', 'Real-time customer directory and sales volume from MySQL database')}</Text>
        </div>
        <Space size={8}>
          <Button icon={<ReloadOutlined />} onClick={fetchCustomers} loading={loading}>
            {t('refresh', 'Refresh')}
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={handleOpenCreate}
            style={{ borderRadius: 10, background: '#16a34a', borderColor: '#16a34a' }}
          >
            {t('new_customer', 'New Customer')}
          </Button>
        </Space>
      </div>

      <Row gutter={[16, 16]}>
        {stats.map((stat) => (
          <Col xs={12} sm={6} key={stat.label}>
            <Card style={cardStyle} styles={{ body: { padding: 18 } }}>
              <Text style={{ color: adminTheme.subtext, fontSize: 12.5 }}>{stat.label}</Text>
              <Title level={3} style={{ margin: '4px 0 0', color: adminTheme.text }}>{stat.value}</Title>
            </Card>
          </Col>
        ))}
      </Row>

      <Card style={cardStyle} styles={{ body: { padding: 20 } }}>
        <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <Input
            placeholder={t('search_customers_placeholder', 'Search customers by name, company, email, or phone...')}
            prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
            allowClear
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ maxWidth: 360, borderRadius: 10 }}
          />
          <Text style={{ color: adminTheme.subtext, fontSize: 12 }}>
            {t('showing', 'Showing')} {customers.length} {t('customer_records', 'customer records')}
          </Text>
        </div>

        <ListBulkActionsBar
          selectedCount={customerSelection.selectedCount}
          totalCount={customers.length}
          itemLabel="customers"
          onExportSelected={() => customerSelection.exportSelected({ columns, fileName: 'aura_customers' })}
          onBulkDelete={() =>
            customerSelection.runBulkDelete(
              (id) => axios.delete(`/api/admin/customers/${id}`),
              { onRefresh: fetchCustomers, entityLabel: 'customer' }
            )
          }
          bulkDeleting={customerSelection.bulkDeleting}
          onClear={customerSelection.clearSelection}
        />

        <Table
          columns={columns}
          dataSource={customers}
          rowKey={(r) => r.id || r.user_id || r.username}
          rowSelection={customerSelection.rowSelection}
          loading={loading}
          pagination={{ pageSize: 10, showSizeChanger: true }}
          size="middle"
          scroll={{ x: 680 }}
        />
      </Card>

      {/* Customer Form Modal */}
      <Modal
        title={editingCustomer ? `${t('edit_customer', 'Edit Customer')} #${editingCustomer.id}` : t('create_new_customer', 'Create New Customer')}
        open={isModalOpen}
        onOk={handleSave}
        onCancel={() => setIsModalOpen(false)}
        okText={editingCustomer ? t('save_changes', 'Save Changes') : t('create_customer', 'Create Customer')}
        cancelText={t('cancel', 'Cancel')}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="name"
            label={t('customer_name', 'Customer Name')}
            rules={[{ required: true, message: t('enter_customer_name', 'Please enter customer name') }]}
          >
            <Input placeholder={t('customer_name_placeholder', 'Full Name or Business Name')} />
          </Form.Item>

          <Form.Item name="company" label={t('company_entity', 'Company / Entity')}>
            <Input placeholder={t('company_placeholder', 'Company Name')} />
          </Form.Item>

          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="email" label={t('email_address', 'Email Address')}>
                <Input placeholder="customer@domain.com" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="phone" label={t('phone_number', 'Phone Number')}>
                <Input placeholder="e.g. 012 345 678" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="city" label={t('city', 'City')}>
                <Input placeholder="Phnom Penh" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="address" label={t('street_address', 'Street / Address')}>
                <Input placeholder={t('street_address', 'Street address')} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </Space>
  );
};

export default CustomersManagement;
