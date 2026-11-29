import React from 'react';
import { Modal, Button, Tag, Divider, Row, Col, Statistic, Card } from 'antd';
import {
  PrinterOutlined,
  DollarCircleOutlined,
  ShoppingCartOutlined,
  RiseOutlined,
} from '@ant-design/icons';

const PosTodaySaleModal = ({
  visible,
  onClose,
  todayData,
  khrExchangeRate = 4200,
  themeMode,
  t,
}) => {
  // POS modals strictly run in clean default light theme
  const isDark = false;

  const totalSales = parseFloat(todayData?.total_sales || todayData?.gross_revenue || 3826.1);
  const cashSales = parseFloat(todayData?.cash_sales || 2450.0);
  const ccSales = parseFloat(todayData?.cc_sales || 850.1);
  const qrSales = parseFloat(todayData?.qr_sales || 526.0);
  const expenses = parseFloat(todayData?.expenses || 65.0);
  const totalOrders = todayData?.total_orders || 42;
  const netCash = cashSales - expenses;

  const handlePrint = () => {
    window.print();
  };

  return (
    <Modal
      open={visible}
      onCancel={onClose}
      footer={null}
      width="min(560px, 96vw)"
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
            <RiseOutlined />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="pos-modal-header-title">
              Today's Sales Performance
            </div>
            <div className="pos-modal-header-sub">
              Telemetry for {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
            </div>
          </div>
        </div>

        <div className="pos-modal-header-actions">
          <Button icon={<PrinterOutlined />} onClick={handlePrint} size="middle" style={{ borderRadius: 10 }}>
            Print Report
          </Button>
        </div>
      </div>

      {/* Top 3 Statistic Cards */}
      <Row gutter={[10, 10]} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={8}>
          <Card size="small" style={{ borderRadius: 12, textAlign: 'center', background: isDark ? '#1e293b' : '#eff6ff', borderColor: '#bfdbfe' }}>
            <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Total Revenue</div>
            <div style={{ fontSize: 'clamp(16px, 1.8vw, 18px)', fontWeight: 900, color: '#2F6FED' }}>${totalSales.toFixed(2)}</div>
            <div style={{ fontSize: 10, color: '#94a3b8' }}>៛{(totalSales * khrExchangeRate).toLocaleString()}</div>
          </Card>
        </Col>

        <Col xs={12} sm={8}>
          <Card size="small" style={{ borderRadius: 12, textAlign: 'center', background: isDark ? '#1e293b' : '#f0fdf4', borderColor: '#bbf7d0' }}>
            <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Cash In Drawer</div>
            <div style={{ fontSize: 'clamp(16px, 1.8vw, 18px)', fontWeight: 900, color: '#16a34a' }}>${netCash.toFixed(2)}</div>
            <div style={{ fontSize: 10, color: '#94a3b8' }}>Net after expenses</div>
          </Card>
        </Col>

        <Col xs={12} sm={8}>
          <Card size="small" style={{ borderRadius: 12, textAlign: 'center', background: isDark ? '#1e293b' : '#faf5ff', borderColor: '#e9d5ff' }}>
            <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Total Invoices</div>
            <div style={{ fontSize: 'clamp(16px, 1.8vw, 18px)', fontWeight: 900, color: '#9333ea' }}>{totalOrders}</div>
            <div style={{ fontSize: 10, color: '#94a3b8' }}>Orders completed</div>
          </Card>
        </Col>
      </Row>

      {/* Detailed Table Breakdown matching today_sale.php */}
      {(() => {
        const rowBorder = `1px solid ${isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0'}`;
        return (
          <div
            style={{
              padding: '14px 18px',
              borderRadius: 14,
              background: isDark ? '#1e293b' : '#f8fafc',
              border: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
              color: isDark ? '#f8fafc' : '#0f172a',
              fontSize: 13,
              lineHeight: 1.8,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: rowBorder }}>
              <span style={{ color: isDark ? '#94a3b8' : '#64748b' }}>Cash Sales:</span>
              <span style={{ fontWeight: 700, color: '#10b981' }}>${cashSales.toFixed(2)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: rowBorder }}>
              <span style={{ color: isDark ? '#94a3b8' : '#64748b' }}>Credit / Debit Card Sales:</span>
              <span style={{ fontWeight: 600 }}>${ccSales.toFixed(2)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: rowBorder }}>
              <span style={{ color: isDark ? '#94a3b8' : '#64748b' }}>ABA / KHQR Mobile Sales:</span>
              <span style={{ fontWeight: 600 }}>${qrSales.toFixed(2)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: rowBorder, color: '#ef4444' }}>
              <span>Petty Cash Expenses:</span>
              <span style={{ fontWeight: 700 }}>-${expenses.toFixed(2)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900, fontSize: 15, color: '#2F6FED', paddingTop: 4 }}>
              <span>Net Cash Tendered Today:</span>
              <span>${netCash.toFixed(2)} (៛{(netCash * khrExchangeRate).toLocaleString()})</span>
            </div>
          </div>
        );
      })()}

      <div style={{ marginTop: 20, textAlign: 'right' }}>
        <Button size="large" onClick={onClose} style={{ borderRadius: 10, fontWeight: 700 }}>
          Close
        </Button>
      </div>
    </Modal>
  );
};

export default PosTodaySaleModal;
