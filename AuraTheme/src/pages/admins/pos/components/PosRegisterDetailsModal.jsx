import React from 'react';
import { Modal, Button, Divider, Table } from 'antd';
import { PrinterOutlined, DollarCircleOutlined } from '@ant-design/icons';

const PosRegisterDetailsModal = ({
  visible,
  onClose,
  shiftSummary,
  currentRegister,
  themeMode,
  t,
}) => {
  // POS modals strictly run in clean default light theme
  const isDark = false;

  const cashInHand = parseFloat(shiftSummary?.cash_in_hand || currentRegister?.cash_in_hand || 0);
  const cashSales = parseFloat(shiftSummary?.cash_sales || 0);
  const ccSales = parseFloat(shiftSummary?.cc_sales || 0);
  const chSales = parseFloat(shiftSummary?.ch_sales || 0);
  const gcSales = parseFloat(shiftSummary?.gc_sales || 0);
  const abaSales = parseFloat(shiftSummary?.aba_sales || 0);
  const acledaSales = parseFloat(shiftSummary?.acleda_sales || 0);
  const otherSales = parseFloat(shiftSummary?.other_sales || 0);
  const refunds = parseFloat(shiftSummary?.refunds || 0);
  const returns = parseFloat(shiftSummary?.returns || 0);
  const expenses = parseFloat(shiftSummary?.expenses || 0);

  const totalSales = cashSales + ccSales + chSales + gcSales + abaSales + acledaSales + otherSales;
  const totalCashInDrawer = cashInHand + cashSales - expenses - refunds - returns;

  const handlePrint = () => {
    window.print();
  };

  return (
    <Modal
      open={visible}
      onCancel={onClose}
      footer={null}
      width="min(520px, 96vw)"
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
            <DollarCircleOutlined />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="pos-modal-header-title">
              Register Shift Details
            </div>
            <div className="pos-modal-header-sub">
              Shift #{currentRegister?.id || 'Active'} • {currentRegister?.date ? new Date(currentRegister.date).toLocaleString() : 'Now'}
            </div>
          </div>
        </div>

        <div className="pos-modal-header-actions">
          <Button icon={<PrinterOutlined />} onClick={handlePrint} size="middle" style={{ borderRadius: 10 }}>
            Print Details
          </Button>
        </div>
      </div>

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
              <span style={{ color: isDark ? '#94a3b8' : '#64748b' }}>Cash in Hand (Opening):</span>
              <span style={{ fontWeight: 700 }}>${cashInHand.toFixed(2)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: rowBorder }}>
              <span style={{ color: isDark ? '#94a3b8' : '#64748b' }}>Cash Sales:</span>
              <span style={{ fontWeight: 700, color: '#10b981' }}>+${cashSales.toFixed(2)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: rowBorder }}>
              <span style={{ color: isDark ? '#94a3b8' : '#64748b' }}>Credit Card Sales:</span>
              <span style={{ fontWeight: 600 }}>${ccSales.toFixed(2)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: rowBorder }}>
              <span style={{ color: isDark ? '#94a3b8' : '#64748b' }}>Cheque Sales:</span>
              <span style={{ fontWeight: 600 }}>${chSales.toFixed(2)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: rowBorder }}>
              <span style={{ color: isDark ? '#94a3b8' : '#64748b' }}>Gift Card / Member Card Sales:</span>
              <span style={{ fontWeight: 600 }}>${gcSales.toFixed(2)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: rowBorder }}>
              <span style={{ color: isDark ? '#94a3b8' : '#64748b' }}>ABA / KHQR Sales:</span>
              <span style={{ fontWeight: 600 }}>${abaSales.toFixed(2)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: rowBorder }}>
              <span style={{ color: isDark ? '#94a3b8' : '#64748b' }}>ACLEDA Sales:</span>
              <span style={{ fontWeight: 600 }}>${acledaSales.toFixed(2)}</span>
            </div>
            {otherSales > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: rowBorder }}>
                <span style={{ color: isDark ? '#94a3b8' : '#64748b' }}>Other Sales:</span>
                <span style={{ fontWeight: 600 }}>${otherSales.toFixed(2)}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 14, color: '#2F6FED', borderBottom: rowBorder }}>
              <span>Total Gross Sales:</span>
              <span>${totalSales.toFixed(2)}</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: rowBorder, color: '#ef4444' }}>
              <span>Refunds & Returns:</span>
              <span>-${(refunds + returns).toFixed(2)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: rowBorder, color: '#ef4444' }}>
              <span>Drawer Expenses:</span>
              <span>-${expenses.toFixed(2)}</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900, fontSize: 16, color: '#10b981', paddingTop: 6 }}>
              <span>Total Expected Cash:</span>
              <span>${totalCashInDrawer.toFixed(2)}</span>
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

export default PosRegisterDetailsModal;
