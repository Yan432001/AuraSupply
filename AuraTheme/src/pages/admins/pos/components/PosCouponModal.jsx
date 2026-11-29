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
} from 'antd';
import {
  TagOutlined,
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import axios from 'axios';

const PosCouponModal = ({
  visible,
  onClose,
  onApplyCouponToCart,
  themeMode,
  t,
}) => {
  // POS modals strictly run in clean default light theme
  const isDark = false;
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('list');
  const [form] = Form.useForm();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchCoupons = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/admin/pos/coupons');
      if (res.data?.success) {
        setCoupons(res.data.coupons || []);
      }
    } catch (err) {
      console.warn('Failed to load coupons:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) fetchCoupons();
  }, [visible]);

  const handleCreateCoupon = async (values) => {
    setIsSubmitting(true);
    try {
      const payload = {
        card_no: values.card_no,
        value: values.value,
        customer: values.customer || '-',
        expiry: values.expiry ? values.expiry.format('YYYY-MM-DD') : undefined,
      };
      const res = await axios.post('/api/admin/pos/coupons', payload);
      if (res.data?.success) {
        message.success('Coupon created successfully');
        form.resetFields();
        setActiveTab('list');
        fetchCoupons();
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed creating coupon');
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns = [
    {
      title: 'Coupon Code',
      dataIndex: 'card_no',
      key: 'card_no',
      render: (code) => <Tag color="blue" style={{ fontWeight: 800 }}>{code}</Tag>,
    },
    {
      title: 'Discount Value',
      dataIndex: 'value',
      key: 'value',
      render: (val) => <span style={{ fontWeight: 800, color: '#10b981' }}>${parseFloat(val || 0).toFixed(2)} OFF</span>,
    },
    {
      title: 'Status',
      dataIndex: 'used',
      key: 'used',
      render: (used) => (
        <Tag color={used === 1 ? 'default' : 'success'}>
          {used === 1 ? 'Redeemed' : 'Available'}
        </Tag>
      ),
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
          disabled={r.used === 1}
          style={{ background: '#14b8a6', borderRadius: 6, fontWeight: 700 }}
          onClick={() => {
            if (onApplyCouponToCart) {
              onApplyCouponToCart(r);
              onClose();
            }
          }}
        >
          Apply to Cart
        </Button>
      ),
    },
  ];

  return (
    <Modal
      open={visible}
      onCancel={onClose}
      footer={null}
      width="min(680px, 96vw)"
      centered
      destroyOnClose
      className="pos-modal pos-responsive-modal"
    >
      <div className="pos-modal-header">
        <div className="pos-modal-header-main">
          <div
            className="pos-modal-header-icon"
            style={{ background: 'rgba(20, 184, 166, 0.12)', color: '#0d9488' }}
          >
            <TagOutlined />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="pos-modal-header-title">
              Promotions & Coupons
            </div>
            <div className="pos-modal-header-sub">
              Browse active discount coupons and 1-click apply to active sale
            </div>
          </div>
        </div>

        <div className="pos-modal-header-actions">
          <Button icon={<ReloadOutlined />} onClick={fetchCoupons} size="middle" style={{ borderRadius: 10 }} />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setActiveTab(activeTab === 'list' ? 'add' : 'list')}
            style={{ borderRadius: 10, background: '#14b8a6', borderColor: '#14b8a6', fontWeight: 700 }}
          >
            {activeTab === 'list' ? 'Create Coupon' : 'Coupons List'}
          </Button>
        </div>
      </div>

      {activeTab === 'list' ? (
        <div>
          <div className="pos-modal-desktop-table">
            <Table
              columns={columns}
              dataSource={coupons}
              rowKey="id"
              loading={loading}
              scroll={{ x: 560 }}
              pagination={{ pageSize: 6, showSizeChanger: false }}
              size="small"
            />
          </div>

          <div className="pos-modal-mobile-cards">
            {loading ? (
              <div style={{ padding: '24px 0', textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                Loading coupons...
              </div>
            ) : coupons.length === 0 ? (
              <div style={{ padding: '24px 12px', textAlign: 'center', color: '#94a3b8', background: '#f8fafc', borderRadius: 12, border: '1px dashed #cbd5e1', fontSize: 13 }}>
                No coupons available
              </div>
            ) : (
              coupons.map((r) => (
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
                    <Tag color="blue" style={{ fontWeight: 800, margin: 0, borderRadius: 6 }}>{r.card_no}</Tag>
                    <span style={{ fontWeight: 900, color: '#10b981', fontSize: 14 }}>
                      ${parseFloat(r.value || 0).toFixed(2)} OFF
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                    <Tag color={r.used === 1 ? 'default' : 'success'} style={{ margin: 0 }}>
                      {r.used === 1 ? 'Redeemed' : 'Available'}
                    </Tag>
                    <span style={{ color: '#64748b' }}>
                      {r.expiry ? `Exp: ${new Date(r.expiry).toLocaleDateString('en-GB')}` : 'No Expiry'}
                    </span>
                  </div>
                  <Button
                    type="primary"
                    block
                    disabled={r.used === 1}
                    style={{ background: '#14b8a6', borderColor: '#14b8a6', borderRadius: 10, fontWeight: 700, height: 36 }}
                    onClick={() => {
                      if (onApplyCouponToCart) {
                        onApplyCouponToCart(r);
                        onClose();
                      }
                    }}
                  >
                    Apply to Cart
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <Form form={form} layout="vertical" onFinish={handleCreateCoupon}>
          <Form.Item label="Coupon Code" name="card_no" rules={[{ required: true, message: 'Please enter a code' }]}>
            <Input placeholder="e.g. SUMMER2026, VIP10" />
          </Form.Item>

          <Form.Item label="Discount Amount ($)" name="value" rules={[{ required: true, message: 'Please enter amount' }]}>
            <Input type="number" step="any" min="0" placeholder="e.g. 5.00" />
          </Form.Item>

          <Form.Item label="Valid Until (Expiry Date)" name="expiry">
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
            <Button onClick={() => setActiveTab('list')} style={{ borderRadius: 10 }}>
              Cancel
            </Button>
            <Button type="primary" htmlType="submit" loading={isSubmitting} style={{ background: '#14b8a6', borderColor: '#14b8a6', borderRadius: 10, fontWeight: 700 }}>
              Save Coupon
            </Button>
          </div>
        </Form>
      )}
    </Modal>
  );
};

export default PosCouponModal;
