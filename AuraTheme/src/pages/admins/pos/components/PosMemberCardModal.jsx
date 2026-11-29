import React, { useState, useEffect } from 'react';
import {
  Modal,
  Button,
  Table,
  Input,
  Tag,
  Space,
  Form,
  DatePicker,
  message,
  Popconfirm,
  Tabs,
} from 'antd';
import {
  GiftOutlined,
  PlusOutlined,
  SearchOutlined,
  ReloadOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons';
import axios from 'axios';

const PosMemberCardModal = ({
  visible,
  onClose,
  onSelectCardForSale,
  themeMode,
  t,
}) => {
  // POS modals strictly run in clean default light theme
  const isDark = false;
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('list');
  const [addForm] = Form.useForm();
  const [isAdding, setIsAdding] = useState(false);

  const fetchCards = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`/api/admin/pos/member-cards?search=${encodeURIComponent(search)}`);
      if (res.data?.success) {
        setCards(res.data.cards || []);
      }
    } catch (err) {
      console.warn('Failed loading member cards:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) {
      fetchCards();
    }
  }, [visible, search]);

  const handleCreateCard = async (values) => {
    setIsAdding(true);
    try {
      const payload = {
        card_no: values.card_no,
        value: values.value || 0,
        discount: values.discount || 0,
        customer: values.customer || '-',
        expiry: values.expiry ? values.expiry.format('YYYY-MM-DD') : undefined,
      };
      const res = await axios.post('/api/admin/pos/member-cards', payload);
      if (res.data?.success) {
        message.success('Member card created successfully');
        addForm.resetFields();
        setActiveTab('list');
        fetchCards();
      } else {
        message.error(res.data?.message || 'Failed to create card');
      }
    } catch (err) {
      message.error(err.response?.data?.message || err.message || 'Creation failed');
    } finally {
      setIsAdding(false);
    }
  };

  const columns = [
    {
      title: 'Card Number',
      dataIndex: 'card_no',
      key: 'card_no',
      render: (num) => (
        <span style={{ fontWeight: 800, color: '#be185d', fontFamily: 'monospace' }}>
          {num}
        </span>
      ),
    },
    {
      title: 'Customer',
      dataIndex: 'customer_name',
      key: 'customer_name',
      render: (name, r) => name || r.customer || 'General Member',
    },
    {
      title: 'Available Balance',
      dataIndex: 'balance',
      key: 'balance',
      render: (bal) => (
        <Tag color="green" style={{ fontWeight: 800, fontSize: 13 }}>
          ${parseFloat(bal || 0).toFixed(2)}
        </Tag>
      ),
    },
    {
      title: 'VIP Discount',
      dataIndex: 'discount',
      key: 'discount',
      render: (disc) => (disc > 0 ? <Tag color="pink">{disc}% OFF</Tag> : '-'),
    },
    {
      title: 'Expiry',
      dataIndex: 'expiry',
      key: 'expiry',
      render: (exp) => (exp ? new Date(exp).toLocaleDateString('en-GB') : 'No Expiry'),
    },
    {
      title: 'Action',
      key: 'action',
      render: (_, r) => (
        <Button
          size="small"
          type="primary"
          style={{ background: '#be185d', borderRadius: 6, fontWeight: 700 }}
          onClick={() => {
            if (onSelectCardForSale) {
              onSelectCardForSale(r);
              onClose();
            }
          }}
        >
          Use in Sale
        </Button>
      ),
    },
  ];

  return (
    <Modal
      open={visible}
      onCancel={onClose}
      footer={null}
      width="min(760px, 96vw)"
      centered
      destroyOnClose
      className="pos-modal pos-responsive-modal"
    >
      <div className="pos-modal-header">
        <div className="pos-modal-header-main">
          <div
            className="pos-modal-header-icon"
            style={{ background: 'rgba(190, 24, 93, 0.1)', color: '#be185d' }}
          >
            <GiftOutlined />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="pos-modal-header-title">
              Member Cards & VIP Loyalty
            </div>
            <div className="pos-modal-header-sub">
              Manage VIP customer cards, balances, points, and auto-discounts
            </div>
          </div>
        </div>

        <div className="pos-modal-header-actions">
          <Button icon={<ReloadOutlined />} onClick={fetchCards} size="middle" style={{ borderRadius: 10 }} />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setActiveTab(activeTab === 'list' ? 'add' : 'list')}
            style={{ borderRadius: 10, background: '#be185d', borderColor: '#be185d', fontWeight: 700 }}
          >
            {activeTab === 'list' ? 'Issue New Card' : 'Back to Cards List'}
          </Button>
        </div>
      </div>

      {activeTab === 'list' ? (
        <div>
          <div style={{ marginBottom: 14 }}>
            <Input
              prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
              placeholder="Search card number, customer, phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              allowClear
              size="large"
              style={{ borderRadius: 10, fontSize: 13.5 }}
            />
          </div>

          {/* Desktop & Tablet Table View */}
          <div className="pos-modal-desktop-table">
            <Table
              columns={columns}
              dataSource={cards}
              rowKey="id"
              loading={loading}
              scroll={{ x: 640 }}
              pagination={{ pageSize: 6, showSizeChanger: false }}
              size="small"
            />
          </div>

          {/* Mobile Phone Card List View */}
          <div className="pos-modal-mobile-cards">
            {loading ? (
              <div style={{ padding: '28px 0', textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                Loading member cards...
              </div>
            ) : cards.length === 0 ? (
              <div style={{ padding: '28px 12px', textAlign: 'center', color: '#94a3b8', background: '#f8fafc', borderRadius: 12, border: '1px dashed #cbd5e1', fontSize: 13 }}>
                No member cards found
              </div>
            ) : (
              cards.map((r) => (
                <div
                  key={r.id || r.card_no}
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
                    <span
                      style={{
                        fontWeight: 800,
                        color: '#be185d',
                        fontFamily: 'monospace',
                        fontSize: 13.5,
                        wordBreak: 'break-all',
                      }}
                    >
                      {r.card_no}
                    </span>
                    <Tag color="green" style={{ fontWeight: 800, fontSize: 12.5, margin: 0, borderRadius: 8, flexShrink: 0 }}>
                      ${parseFloat(r.balance || 0).toFixed(2)}
                    </Tag>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12.5 }}>
                    <span style={{ fontWeight: 700, color: '#0f172a' }}>
                      {r.customer_name || r.customer || 'General Member'}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {Number(r.discount || 0) > 0 && (
                        <Tag color="pink" style={{ margin: 0, fontWeight: 700, borderRadius: 6 }}>
                          {r.discount}% OFF
                        </Tag>
                      )}
                      <span style={{ fontSize: 11.5, color: '#64748b' }}>
                        {r.expiry ? `Exp: ${new Date(r.expiry).toLocaleDateString('en-GB')}` : 'No Expiry'}
                      </span>
                    </div>
                  </div>

                  <Button
                    type="primary"
                    block
                    icon={<CheckCircleOutlined />}
                    style={{ background: '#be185d', borderColor: '#be185d', borderRadius: 10, fontWeight: 700, height: 36 }}
                    onClick={() => {
                      if (onSelectCardForSale) {
                        onSelectCardForSale(r);
                        onClose();
                      }
                    }}
                  >
                    Use in Sale
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <Form form={addForm} layout="vertical" onFinish={handleCreateCard}>
          <Form.Item
            label="Card Number (Optional - Auto generated if blank)"
            name="card_no"
          >
            <Input placeholder="Leave blank to generate 16-digit number" />
          </Form.Item>

          <Form.Item label="Customer Name / Memo" name="customer">
            <Input placeholder="Customer name or VIP ID" />
          </Form.Item>

          <div className="pos-modal-form-grid-2">
            <Form.Item label="Initial Balance ($)" name="value">
              <Input type="number" step="any" min="0" placeholder="0.00" />
            </Form.Item>

            <Form.Item label="VIP Discount Percentage (%)" name="discount">
              <Input type="number" step="any" min="0" max="100" placeholder="0%" />
            </Form.Item>
          </div>

          <Form.Item label="Expiry Date" name="expiry">
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <Button onClick={() => setActiveTab('list')} style={{ borderRadius: 10 }}>
              Cancel
            </Button>
            <Button type="primary" htmlType="submit" loading={isAdding} style={{ background: '#be185d', borderColor: '#be185d', borderRadius: 10, fontWeight: 700 }}>
              Issue Member Card
            </Button>
          </div>
        </Form>
      )}
    </Modal>
  );
};

export default PosMemberCardModal;
