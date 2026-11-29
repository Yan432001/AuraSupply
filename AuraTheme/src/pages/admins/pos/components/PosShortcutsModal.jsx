import React from 'react';
import { Modal, Button, Tag, Divider } from 'antd';
import { QuestionCircleOutlined } from '@ant-design/icons';

const PosShortcutsModal = ({ visible, onClose, themeMode, t }) => {
  // POS modals strictly run in clean default light theme
  const isDark = false;

  const shortcuts = [
    { key: 'F1', desc: 'Display Keyboard Shortcuts Cheatsheet' },
    { key: 'F2', desc: 'Quick Add New Customer' },
    { key: 'F3', desc: 'Add Custom Manual Product to Cart' },
    { key: 'F4 / Space', desc: 'Open Payment / Checkout Modal' },
    { key: 'F6', desc: 'Print Pre-check Table Bill' },
    { key: 'F7', desc: 'Hold / Suspend Current Order' },
    { key: 'F8', desc: 'Void / Clear Entire Cart' },
    { key: 'F9', desc: 'Open POS Hardware & Settings' },
    { key: 'Enter', desc: 'Search Barcode / Confirm Checkout & Print' },
    { key: 'Esc', desc: 'Close any active modal / Exit current dialog' },
  ];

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
            style={{ background: 'rgba(47, 111, 237, 0.1)', color: '#2F6FED' }}
          >
            <QuestionCircleOutlined />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="pos-modal-header-title">
              POS Keyboard Shortcuts
            </div>
            <div className="pos-modal-header-sub">
              Speed up your sales checkout workflow with physical keyboard shortcuts
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {shortcuts.map((s, idx) => (
          <div
            key={idx}
            style={{
              padding: '8px 12px',
              borderRadius: 10,
              background: isDark ? '#1e293b' : '#f8fafc',
              border: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <Tag color="blue" style={{ borderRadius: 6, fontWeight: 800, fontSize: 12.5, padding: '2px 8px', margin: 0, flexShrink: 0 }}>
              {s.key}
            </Tag>
            <span style={{ fontSize: 'clamp(12px, 1vw, 13px)', fontWeight: 600, color: isDark ? '#cbd5e1' : '#334155', flex: '1 1 180px' }}>
              {s.desc}
            </span>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 20, textAlign: 'right' }}>
        <Button type="primary" onClick={onClose} style={{ borderRadius: 10, background: '#2F6FED', borderColor: '#2F6FED', fontWeight: 700 }}>
          Got It
        </Button>
      </div>
    </Modal>
  );
};

export default PosShortcutsModal;
