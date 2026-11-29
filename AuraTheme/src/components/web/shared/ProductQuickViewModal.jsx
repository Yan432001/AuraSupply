import React from 'react';
import { Modal } from 'antd';
import TaobaoProductDetail from '../../common/TaobaoProductDetail';
import { useNavigate } from 'react-router-dom';

export default function ProductQuickViewModal({ product, open, onClose, onOrder }) {
  const navigate = useNavigate();

  if (!open || !product) {
    return null;
  }

  const handleAddToCart = (item) => {
    onOrder?.(item);
  };

  const handleBuyNow = (item) => {
    onOrder?.(item);
    onClose?.();
    navigate('/cart');
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={1060}
      centered
      destroyOnHidden
      rootClassName="product-quick-view-modal"
      styles={{
        body: {
          padding: 0,
          maxHeight: '90vh',
          overflowY: 'auto',
          borderRadius: 24,
          background: '#ffffff',
          color: '#0f172a',
        },
        content: {
          padding: 0,
          borderRadius: 24,
          overflow: 'hidden',
          background: '#ffffff',
          border: '1px solid rgba(226, 232, 240, 0.9)',
          boxShadow: '0 25px 60px -15px rgba(15, 23, 42, 0.25)',
        },
      }}
      title={null}
      closable={false}
    >
      <div
        className="w-full product-quick-view-wrapper"
        style={{
          background: '#ffffff',
          color: '#0f172a',
          '--tg-theme-bg-color': '#ffffff',
          '--tg-theme-section-bg-color': '#ffffff',
          '--tg-theme-secondary-bg-color': '#f8fafc',
          '--tg-theme-header-bg-color': '#ffffff',
          '--tg-theme-text-color': '#0f172a',
          '--tg-theme-hint-color': '#64748b',
          '--tg-theme-button-color': '#2F6FED',
          '--tg-theme-button-text-color': '#ffffff',
          '--tg-theme-subtitle-text-color': '#94a3b8',
        }}
      >
        <TaobaoProductDetail
          product={product}
          onClose={onClose}
          onAddToCart={handleAddToCart}
          onBuyNow={handleBuyNow}
          isModal={false}
          isInModalContainer={true}
          forceLightMode={true}
        />
      </div>
    </Modal>
  );
}
