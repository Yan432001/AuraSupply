import React, { useState, useEffect } from 'react';
import {
  Modal,
  Button,
  Table,
  Input,
  Tag,
  Space,
} from 'antd';
import {
  HistoryOutlined,
  SearchOutlined,
  PrinterOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import axios from 'axios';

const PosSalesHistoryModal = ({
  visible,
  onClose,
  onReprintReceipt,
  themeMode,
  t,
}) => {
  // POS modals strictly run in clean default light theme
  const isDark = false;
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  const fetchSales = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/admin/pos/sales?limit=50');
      if (res.data?.success) {
        setSales(res.data.sales || []);
      }
    } catch (err) {
      console.warn('Failed loading POS sales:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) fetchSales();
  }, [visible]);

  const filtered = sales.filter((s) => {
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return (
      (s.reference_no && s.reference_no.toLowerCase().includes(term)) ||
      (s.customer && s.customer.toLowerCase().includes(term)) ||
      (s.cashier_username && s.cashier_username.toLowerCase().includes(term))
    );
  });

  const columns = [
    {
      title: 'Reference',
      dataIndex: 'reference_no',
      key: 'reference_no',
      render: (ref, r) => (
        <span style={{ fontWeight: 800, color: '#2F6FED' }}>
          {ref || `INV-${r.id}`}
        </span>
      ),
    },
    {
      title: 'Date & Time',
      dataIndex: 'date',
      key: 'date',
      render: (d) => (d ? new Date(d).toLocaleString('en-GB') : '-'),
    },
    {
      title: 'Customer',
      dataIndex: 'customer',
      key: 'customer',
      render: (c) => c || 'General Customer',
    },
    {
      title: 'Store / Biller',
      dataIndex: 'biller_name',
      key: 'biller_name',
      render: (b) => (b ? <Tag color="blue" style={{ borderRadius: 6 }}>{b}</Tag> : <span style={{ color: '#94a3b8' }}>-</span>),
    },
    {
      title: 'Warehouse',
      dataIndex: 'warehouse_name',
      key: 'warehouse_name',
      render: (w) => (w ? <Tag color="cyan" style={{ borderRadius: 6 }}>{w}</Tag> : <span style={{ color: '#94a3b8' }}>-</span>),
    },
    {
      title: 'Grand Total',
      dataIndex: 'grand_total',
      key: 'grand_total',
      render: (t) => (
        <span style={{ fontWeight: 800, color: '#10b981' }}>
          ${parseFloat(t || 0).toFixed(2)}
        </span>
      ),
    },
    {
      title: 'Status',
      dataIndex: 'payment_status',
      key: 'payment_status',
      render: (st) => (
        <Tag color={st === 'paid' ? 'success' : 'warning'} style={{ borderRadius: 6, fontWeight: 700 }}>
          {(st || 'paid').toUpperCase()}
        </Tag>
      ),
    },
    {
      title: 'Reprint',
      key: 'action',
      render: (_, r) => (
        <Button
          size="small"
          icon={<PrinterOutlined />}
          onClick={() => {
            if (onReprintReceipt) {
              onReprintReceipt(r);
              onClose();
            }
          }}
          style={{ borderRadius: 6 }}
        >
          Reprint
        </Button>
      ),
    },
  ];

  return (
    <Modal
      open={visible}
      onCancel={onClose}
      footer={null}
      width="min(840px, 96vw)"
      centered
      destroyOnClose
      className="pos-modal pos-responsive-modal"
    >
      <div className="pos-modal-header">
        <div className="pos-modal-header-main">
          <div
            className="pos-modal-header-icon"
            style={{ background: 'rgba(47, 111, 237, 0.12)', color: '#2F6FED' }}
          >
            <HistoryOutlined />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="pos-modal-header-title">
              POS Completed Sales History
            </div>
            <div className="pos-modal-header-sub">
              Browse past transactions, check payment details, and reprint receipts
            </div>
          </div>
        </div>

        <div className="pos-modal-header-actions">
          <Button icon={<ReloadOutlined />} onClick={fetchSales} size="middle" style={{ borderRadius: 10 }}>
            Refresh
          </Button>
        </div>
      </div>

      <div style={{ marginBottom: 14 }}>
        <Input
          prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
          placeholder="Search invoice reference, customer name..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          allowClear
          size="large"
          style={{ borderRadius: 10, fontSize: 13.5 }}
        />
      </div>

      <div className="pos-modal-desktop-table">
        <Table
          columns={columns}
          dataSource={filtered}
          rowKey="id"
          loading={loading}
          scroll={{ x: 760 }}
          pagination={{ pageSize: 7, showSizeChanger: false }}
          size="small"
        />
      </div>

      <div className="pos-modal-mobile-cards">
        {loading ? (
          <div style={{ padding: '24px 0', textAlign: 'center', color: '#64748b', fontSize: 13 }}>
            Loading sales history...
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: '24px 12px', textAlign: 'center', color: '#94a3b8', background: '#f8fafc', borderRadius: 12, border: '1px dashed #cbd5e1', fontSize: 13 }}>
            No completed sales found
          </div>
        ) : (
          filtered.slice(0, 20).map((r) => (
            <div
              key={r.id}
              style={{
                padding: '12px 14px',
                borderRadius: 14,
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontWeight: 800, color: '#2F6FED', fontSize: 13.5 }}>
                  {r.reference_no || `INV-${r.id}`}
                </span>
                <span style={{ fontWeight: 900, color: '#10b981', fontSize: 14.5 }}>
                  ${parseFloat(r.grand_total || 0).toFixed(2)}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 12 }}>
                <span style={{ fontWeight: 600, color: '#0f172a' }}>{r.customer || 'General Customer'}</span>
                <Tag color={r.payment_status === 'paid' ? 'success' : 'warning'} style={{ margin: 0, borderRadius: 6, fontWeight: 700 }}>
                  {(r.payment_status || 'paid').toUpperCase()}
                </Tag>
              </div>
              <div style={{ fontSize: 11.5, color: '#64748b', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span>{r.date ? new Date(r.date).toLocaleString('en-GB') : '-'}</span>
                {r.biller_name && <Tag color="blue" style={{ margin: 0, borderRadius: 6 }}>{r.biller_name}</Tag>}
              </div>
              <Button
                block
                icon={<PrinterOutlined />}
                onClick={() => {
                  if (onReprintReceipt) {
                    onReprintReceipt(r);
                    onClose();
                  }
                }}
                style={{ borderRadius: 10, fontWeight: 700, height: 34, marginTop: 2 }}
              >
                Reprint Receipt
              </Button>
            </div>
          ))
        )}
      </div>
    </Modal>
  );
};

export default PosSalesHistoryModal;
