import React, { useState, useEffect } from 'react';
import {
  Modal,
  Button,
  Table,
  Tag,
  Space,
} from 'antd';
import {
  UnorderedListOutlined,
  ReloadOutlined,
  EyeOutlined,
} from '@ant-design/icons';
import axios from 'axios';

const PosRegistersListModal = ({
  visible,
  onClose,
  onViewShiftSummary,
  themeMode,
  t,
}) => {
  // POS modals strictly run in clean default light theme
  const isDark = false;
  const [registers, setRegisters] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchRegisters = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/admin/pos/registers');
      if (res.data?.success) {
        setRegisters(res.data.registers || []);
      }
    } catch (err) {
      console.warn('Failed loading registers:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) fetchRegisters();
  }, [visible]);

  const columns = [
    {
      title: 'Shift #',
      dataIndex: 'id',
      key: 'id',
      width: 85,
      fixed: 'left',
      render: (id) => <span style={{ fontWeight: 800 }}>#{id}</span>,
    },
    {
      title: 'Cashier',
      dataIndex: 'cashier_username',
      key: 'cashier_username',
      width: 135,
      render: (c, r) => c || r.user_id || 'Cashier',
    },
    {
      title: 'Store / Biller',
      dataIndex: 'biller_name',
      key: 'biller_name',
      width: 260,
      render: (b) => (b ? <Tag color="blue" style={{ borderRadius: 6, margin: 0 }}>{b}</Tag> : <span style={{ color: '#94a3b8' }}>-</span>),
    },
    {
      title: 'Warehouse',
      dataIndex: 'warehouse_name',
      key: 'warehouse_name',
      width: 155,
      render: (w) => (w ? <Tag color="cyan" style={{ borderRadius: 6, margin: 0 }}>{w}</Tag> : <span style={{ color: '#94a3b8' }}>-</span>),
    },
    {
      title: 'Open Time',
      dataIndex: 'date',
      key: 'date',
      width: 180,
      render: (d) => (d ? new Date(d).toLocaleString('en-GB') : '-'),
    },
    {
      title: 'Close Time',
      dataIndex: 'closed_at',
      key: 'closed_at',
      width: 180,
      render: (d, r) => (r.status === 'open' ? <Tag color="processing" style={{ margin: 0 }}>In Progress</Tag> : d ? new Date(d).toLocaleString('en-GB') : '-'),
    },
    {
      title: 'Opening Cash',
      dataIndex: 'cash_in_hand',
      key: 'cash_in_hand',
      width: 130,
      align: 'right',
      render: (c) => `$${parseFloat(c || 0).toFixed(2)}`,
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 110,
      align: 'center',
      render: (st) => (
        <Tag color={st === 'open' ? 'success' : 'default'} style={{ borderRadius: 6, fontWeight: 700, margin: 0 }}>
          {st?.toUpperCase() || 'CLOSED'}
        </Tag>
      ),
    },
    {
      title: 'Action',
      key: 'action',
      width: 120,
      align: 'center',
      render: (_, r) => (
        <Button
          size="small"
          icon={<EyeOutlined />}
          onClick={() => {
            if (onViewShiftSummary) {
              onViewShiftSummary(r);
              onClose();
            }
          }}
          style={{ borderRadius: 6 }}
        >
          View Shift
        </Button>
      ),
    },
  ];

  return (
    <Modal
      open={visible}
      onCancel={onClose}
      footer={null}
      width="min(960px, 96vw)"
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
            <UnorderedListOutlined />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="pos-modal-header-title">
              Cash Registers Shift History
            </div>
            <div className="pos-modal-header-sub">
              Shift records, opening cash, closing times, and cash drawer reconciliations
            </div>
          </div>
        </div>

        <div className="pos-modal-header-actions">
          <Button icon={<ReloadOutlined />} onClick={fetchRegisters} size="middle" style={{ borderRadius: 10 }}>
            Refresh
          </Button>
        </div>
      </div>

      <div
        className="pos-locked-modal-table pos-modal-desktop-table"
        style={{ width: '100%', minWidth: 0, overflow: 'hidden' }}
      >
        <Table
          columns={columns}
          dataSource={registers}
          rowKey="id"
          loading={loading}
          scroll={{ x: 1355, y: 'calc(75vh - 190px)' }}
          pagination={{ pageSize: 6, showSizeChanger: false }}
          size="small"
        />
      </div>

      <div className="pos-modal-mobile-cards">
        {loading ? (
          <div style={{ padding: '24px 0', textAlign: 'center', color: '#64748b', fontSize: 13 }}>
            Loading shift history...
          </div>
        ) : registers.length === 0 ? (
          <div style={{ padding: '24px 12px', textAlign: 'center', color: '#94a3b8', background: '#f8fafc', borderRadius: 12, border: '1px dashed #cbd5e1', fontSize: 13 }}>
            No register shifts recorded
          </div>
        ) : (
          registers.slice(0, 20).map((r) => (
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
                <span style={{ fontWeight: 800, color: '#0f172a', fontSize: 13.5 }}>
                  Shift #{r.id} • {r.cashier_username || r.user_id || 'Cashier'}
                </span>
                <Tag color={r.status === 'open' ? 'success' : 'default'} style={{ margin: 0, fontWeight: 700, borderRadius: 6 }}>
                  {r.status?.toUpperCase() || 'CLOSED'}
                </Tag>
              </div>
              <div style={{ fontSize: 12, color: '#475569', display: 'flex', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                <span>Open: {r.date ? new Date(r.date).toLocaleString('en-GB') : '-'}</span>
                <span style={{ fontWeight: 800, color: '#2F6FED' }}>
                  Opening: ${parseFloat(r.cash_in_hand || 0).toFixed(2)}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {r.biller_name && <Tag color="blue" style={{ margin: 0, borderRadius: 6 }}>{r.biller_name}</Tag>}
                {r.warehouse_name && <Tag color="cyan" style={{ margin: 0, borderRadius: 6 }}>{r.warehouse_name}</Tag>}
              </div>
              <Button
                block
                size="small"
                icon={<EyeOutlined />}
                onClick={() => {
                  if (onViewShiftSummary) {
                    onViewShiftSummary(r);
                    onClose();
                  }
                }}
                style={{ borderRadius: 10, fontWeight: 700, height: 34, marginTop: 2 }}
              >
                View Shift Summary
              </Button>
            </div>
          ))
        )}
      </div>
    </Modal>
  );
};

export default PosRegistersListModal;
