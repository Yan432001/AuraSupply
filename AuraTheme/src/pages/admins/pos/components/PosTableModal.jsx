import React from 'react';
import { Modal } from 'antd';
import PosFloorPlanBoard from './PosFloorPlanBoard';

export default function PosTableModal({
  visible,
  onClose,
  tables = null,
  floors = null,
  onTablesChanged = null,
  currentTable,
  currentTableId,
  activeSubBillId,
  onSelectTable,
  onLoadTableOrder,
  onCheckoutTable,
  onStartNewSubBill,
  activeBillerColor = '#2F6FED',
  khrExchangeRate = 4100,
  posProfile = null,
  activeBillerSlug = '',
  activeBillerName = '',
  onStoreEmenuEnabled = null,
  t = (k, d) => d,
}) {
  return (
    <Modal
      open={visible}
      onCancel={onClose}
      footer={null}
      width="min(1060px, 96vw)"
      centered
      destroyOnClose
      className="pos-modal pos-table-modal"
      styles={{
        content: { background: '#ffffff', borderRadius: 20, overflow: 'hidden' },
        body: { padding: 'clamp(12px, 2vw, 24px)', background: '#f8fafc', overflow: 'hidden' },
      }}
    >
      <PosFloorPlanBoard
        embedded={false}
        visible={visible}
        onClose={onClose}
        tables={tables}
        floors={floors}
        onTablesChanged={onTablesChanged}
        currentTable={currentTable}
        currentTableId={currentTableId}
        activeSubBillId={activeSubBillId}
        onSelectTable={onSelectTable}
        onLoadTableOrder={onLoadTableOrder}
        onCheckoutTable={onCheckoutTable}
        onStartNewSubBill={onStartNewSubBill}
        activeBillerColor={activeBillerColor}
        khrExchangeRate={khrExchangeRate}
        posProfile={posProfile}
        activeBillerSlug={activeBillerSlug}
        activeBillerName={activeBillerName}
        onStoreEmenuEnabled={onStoreEmenuEnabled}
        t={t}
      />
    </Modal>
  );
}
