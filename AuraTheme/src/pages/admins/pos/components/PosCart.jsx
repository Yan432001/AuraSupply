import React, { useState } from 'react';
import {
  Space,
  Button,
  Input,
  Select,
  Tag,
  Tooltip,
  Divider,
  Avatar,
  Badge,
  Popover,
} from 'antd';
import {
  UserOutlined,
  UserAddOutlined,
  DeleteOutlined,
  PlusOutlined,
  MinusOutlined,
  EditOutlined,
  CommentOutlined,
  PauseCircleOutlined,
  ClearOutlined,
  PrinterOutlined,
  CreditCardOutlined,
  TagOutlined,
  PercentageOutlined,
  CarOutlined,
  BarcodeOutlined,
  CheckCircleFilled,
  EnvironmentOutlined,
  SwapOutlined,
  ThunderboltFilled,
  ClockCircleOutlined,
  CoffeeOutlined,
  QrcodeOutlined,
} from '@ant-design/icons';
import { PosTableQrModal } from './PosTableQrModal';

const PosCart = ({
  cart = [],
  posPerms = {},
  updateItemQuantity,
  onUpdateCartItem,
  removeItemFromCart,
  clearCart,
  selectedCustomerId,
  setSelectedCustomerId,
  customers = [],
  onOpenQuickAddCustomer,
  onOpenViewCustomer,
  currentTable,
  setCurrentTable,
  selectedTableId = null,
  onSelectTableFromPicker = null,
  onClearActiveTable = null,
  activeSubBillName = null,
  setActiveSubBillName,
  activeSubBillId = null,
  tables = ['Takeaway / Walk-in', 'Table 1', 'Table 2', 'Table 3', 'Table 4', 'VIP Room 1', 'VIP Room 2'],
  tablesList = [],
  onOpenTablePlan,
  posProfile = null,
  onStoreEmenuEnabled = null,
  heldOrders = [],
  resumeHeldOrder,
  onHoldOrder,
  onPrintBill,
  onOpenCheckout,
  onEditItem,
  onCommentItem,
  onOpenOrderDiscount,
  onOpenOrderTax,
  onOpenDeliveryFee,
  orderDiscountValue = 0,
  orderDiscountType = 'fixed',
  orderDiscountAmount = 0,
  productDiscountTotal = 0,
  orderTaxRate = 0,
  shippingFee = 0,
  grossSubtotal = 0,
  subtotal = 0,
  totalDiscount = 0,
  taxAmount = 0,
  grandTotal = 0,
  khrExchangeRate = 4200,
  thbExchangeRate = 36.5,
  themeMode,
  adminTheme,
  customSettings,
  t,
}) => {
  // POS strictly runs in clean default light theme (like website default)
  const isDark = false;
  const primaryColor = '#2F6FED';
  const borderRadius = 10;

  // Per-User POS Permissions (default true only when omitted in standalone previews)
  const canCheckout = posPerms.canCheckout !== false;
  const canCancelItem = posPerms.canCancelItem !== false;
  const canVoidCart = posPerms.canVoidCart !== false;
  const canProductDiscount = posPerms.canProductDiscount !== false;
  const canOrderDiscount = posPerms.canOrderDiscount !== false;
  const canEditPrice = posPerms.canEditPrice !== false;
  const canOrderTax = posPerms.canOrderTax !== false;
  const canShipping = posPerms.canShipping !== false;
  const canHold = posPerms.canHold !== false;
  const canPrintBill = posPerms.canPrintBill !== false;
  const cardBorderRadius = 12;
  const totalKHR = Math.round(grandTotal * khrExchangeRate);
  const totalTHB = Number(grandTotal * thbExchangeRate).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const isOrderDiscountPercent = orderDiscountType === 'percent' || orderDiscountType === 'percentage';
  const orderDiscountPercentEquiv = subtotal > 0 ? ((orderDiscountAmount / subtotal) * 100).toFixed(0) : 0;
  const hasSpaces = posProfile ? Boolean(posProfile.hasSpaces) : true;
  const showRoomsOnly = posProfile ? (posProfile.hasRoom && !posProfile.hasTable) : false;
  const showPrecheckBill = posProfile ? Boolean(posProfile.hasSplitBill || posProfile.hasSpaces) : true;
  const isTableOrderActive = Boolean(selectedTableId || (currentTable && currentTable !== 'Takeaway / Walk-in'));
  const activeTableObj = tablesList.find((x) => x.id === selectedTableId || x.name === currentTable) || null;
  const allowQrInCart = Boolean(posProfile?.billerSlug && posProfile?.globalFlags?.globalHasEmenu !== false);
  const allowActiveTableQr = Boolean(allowQrInCart && isTableOrderActive);
  const isBranchEmenuOn = posProfile ? Boolean(posProfile.branchEmenuAllowed !== false) : true;
  const [tableQrOpen, setTableQrOpen] = useState(false);
  const [takeawayQrOpen, setTakeawayQrOpen] = useState(false);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: adminTheme?.isTransparent
          ? (adminTheme?.card || (isDark ? 'rgba(15, 23, 42, 0.75)' : 'rgba(255, 255, 255, 0.8)'))
          : (isDark ? (adminTheme?.cardBg || '#0f172a') : '#ffffff'),
        backdropFilter: adminTheme?.isTransparent ? `blur(${adminTheme?.glassBlur || 16}px)` : 'none',
        WebkitBackdropFilter: adminTheme?.isTransparent ? `blur(${adminTheme?.glassBlur || 16}px)` : 'none',
        borderLeft: `1px solid ${adminTheme?.border || (isDark ? 'rgba(51, 65, 85, 0.4)' : '#e2e8f0')}`,
      }}
    >
      {/* 1. TOP CONTROLS: Customer & Table / Order Type */}
      <div
        style={{
          padding: '12px 14px',
          borderBottom: `1px solid ${adminTheme?.border || (isDark ? 'rgba(51, 65, 85, 0.4)' : '#f1f5f9')}`,
          background: isDark ? 'rgba(15, 23, 42, 0.5)' : (adminTheme?.isTransparent ? 'rgba(255, 255, 255, 0.4)' : '#fafafa'),
        }}
      >
        {/* Customer Selector & Quick Add */}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
          <Select
            showSearch
            value={selectedCustomerId}
            onChange={setSelectedCustomerId}
            placeholder="Select or Search Customer"
            style={{ flex: 1 }}
            size="middle"
            filterOption={(input, option) =>
              (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
            }
            options={customers.map((c) => ({
              value: c.id,
              label: `${c.name} ${c.phone ? `(${c.phone})` : ''}`,
            }))}
          />

          <Tooltip title="Quick Add Customer (F2)">
            <Button
              type="primary"
              icon={<UserAddOutlined />}
              onClick={onOpenQuickAddCustomer}
              style={{
                borderRadius: Math.min(8, borderRadius),
                background: primaryColor,
                borderColor: primaryColor,
                height: 36,
                padding: '0 12px',
              }}
            />
          </Tooltip>

          <Tooltip title="View Customer Profile & Loyalty Points">
            <Button
              icon={<UserOutlined />}
              onClick={onOpenViewCustomer}
              style={{
                borderRadius: 8,
                height: 36,
                padding: '0 10px',
              }}
            />
          </Tooltip>
        </div>

        {/* Table / Room Selector + Active Table Context Banner */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {!hasSpaces ? (
            <Tag
              style={{
                borderRadius: 6,
                fontWeight: 700,
                fontSize: 11,
                margin: 0,
                padding: '3px 10px',
                background: '#f1f5f9',
                borderColor: '#cbd5e1',
                color: '#334155',
              }}
            >
              Quick Retail / Mart Counter (Walk-in Mode)
            </Tag>
          ) : (
            <>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <Select
                  showSearch
                  value={currentTable}
                  onChange={(val) => {
                    if (onSelectTableFromPicker) {
                      onSelectTableFromPicker(val);
                    } else {
                      setCurrentTable(val);
                      if (val === 'Takeaway / Walk-in' && setActiveSubBillName) {
                        setActiveSubBillName(null);
                      }
                    }
                  }}
                  filterOption={(input, option) =>
                    (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
                  }
                  style={{ flex: 1, minWidth: 0 }}
                  size="middle"
                  popupMatchSelectWidth={false}
                  options={
                    tablesList && tablesList.length > 0
                      ? [
                          { value: 'Takeaway / Walk-in', label: '🚶 Takeaway / Walk-in' },
                          ...tablesList.map((tbl) => {
                            const statusDot = tbl.is_occupied ? (tbl.is_shared ? '🟣' : '🔴') : tbl.is_booked ? '🟡' : '🟢';
                            const billTag = tbl.is_occupied && tbl.bill_total > 0
                              ? ` • $${Number(tbl.bill_total).toFixed(2)}`
                              : '';
                            return {
                              value: tbl.name,
                              label: `${statusDot} ${tbl.name} (${tbl.seats || 4}p)${billTag}`,
                            };
                          }),
                        ]
                      : tables.map((tbl) => ({ value: tbl, label: `📍 ${tbl}` }))
                  }
                />

                {allowQrInCart && (
                  <Tooltip title={isTableOrderActive ? `Show eMenu QR for ${currentTable}` : 'Show Takeaway eMenu QR'}>
                    <Button
                      size="middle"
                      icon={<QrcodeOutlined />}
                      onClick={() => (isTableOrderActive ? setTableQrOpen(true) : setTakeawayQrOpen(true))}
                      style={{
                        borderRadius: 8,
                        color: isTableOrderActive ? '#047857' : '#c2410c',
                        borderColor: isTableOrderActive ? '#a7f3d0' : '#fdba74',
                        background: isTableOrderActive ? '#ecfdf5' : '#fff7ed',
                        padding: '0 9px',
                        flexShrink: 0,
                      }}
                    />
                  </Tooltip>
                )}

                {onOpenTablePlan && (
                  <Tooltip title={showRoomsOnly ? 'Open Rooms & VIP Plan (F3)' : 'Open Floor Plan (F3)'}>
                    <Button
                      size="middle"
                      icon={<CoffeeOutlined />}
                      onClick={onOpenTablePlan}
                      style={{
                        borderRadius: 8,
                        fontWeight: 700,
                        fontSize: 12,
                        background: '#fffaf5',
                        borderColor: '#f59e0b',
                        color: '#b45309',
                        padding: '0 10px',
                        flexShrink: 0,
                      }}
                    >
                      {showRoomsOnly ? 'Rooms' : 'Floor Plan'}
                    </Button>
                  </Tooltip>
                )}
              </div>

              {/* Active Dine-In Table Quick Banner */}
              {isTableOrderActive && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '6px 10px',
                    borderRadius: 8,
                    background: activeTableObj?.is_occupied ? '#fef2f2' : '#eff6ff',
                    border: `1px solid ${activeTableObj?.is_occupied ? '#fecaca' : '#bfdbfe'}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12, fontWeight: 800, color: activeTableObj?.is_occupied ? '#991b1b' : '#1d4ed8' }}>
                      {showRoomsOnly ? '🛏️' : '🍽️'} {currentTable}
                    </span>
                    {activeSubBillName && (
                      <Tag color="purple" style={{ borderRadius: 6, fontWeight: 800, fontSize: 10.5, margin: 0 }}>
                        {activeSubBillName}
                      </Tag>
                    )}
                    {activeSubBillId ? (
                      <Tag color="red" style={{ borderRadius: 6, fontWeight: 700, fontSize: 10, margin: 0 }}>
                        Open Order
                      </Tag>
                    ) : (
                      <Tag color="blue" style={{ borderRadius: 6, fontWeight: 700, fontSize: 10, margin: 0 }}>
                        New Seat
                      </Tag>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                    {allowActiveTableQr && (
                      <Tooltip title={`Show / Print eMenu QR for ${currentTable}`}>
                        <Button
                          size="small"
                          icon={<QrcodeOutlined />}
                          onClick={() => setTableQrOpen(true)}
                          style={{
                            height: 24,
                            width: 26,
                            padding: 0,
                            borderRadius: 6,
                            color: '#047857',
                            borderColor: '#a7f3d0',
                            background: '#ecfdf5',
                          }}
                        />
                      </Tooltip>
                    )}
                    {cart.length > 0 && (
                      <Button
                        size="small"
                        type="primary"
                        onClick={onHoldOrder}
                        style={{
                          height: 24,
                          fontSize: 11,
                          fontWeight: 700,
                          borderRadius: 6,
                          background: '#d97706',
                          borderColor: '#d97706',
                        }}
                      >
                        Save Table
                      </Button>
                    )}
                    <Tooltip title="Detach back to Walk-in / New Counter Order">
                      <Button
                        size="small"
                        type="text"
                        onClick={() => {
                          if (onClearActiveTable) onClearActiveTable();
                          else if (onSelectTableFromPicker) onSelectTableFromPicker('Takeaway / Walk-in');
                          else setCurrentTable('Takeaway / Walk-in');
                        }}
                        style={{ height: 24, padding: '0 6px', fontSize: 11, fontWeight: 700, color: '#64748b' }}
                      >
                        Walk-in ✕
                      </Button>
                    </Tooltip>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Held Walk-in Orders Quick Chips (only visible when any walk-in order is held) */}
          {heldOrders.length > 0 && (
            <div
              className="pos-no-scrollbar"
              style={{
                display: 'flex',
                gap: 6,
                overflowX: 'auto',
                scrollbarWidth: 'none',
                msOverflowStyle: 'none',
                paddingTop: 2,
              }}
            >
              {heldOrders.map((h, idx) => (
                <div
                  key={h.id || idx}
                  onClick={() => resumeHeldOrder(h.id)}
                  className="pos-held-pill"
                  style={{
                    cursor: 'pointer',
                    borderRadius: 20,
                    fontSize: 11,
                    fontWeight: 700,
                    margin: 0,
                    padding: '3px 10px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    background: `${primaryColor}14`,
                    border: `1px solid ${primaryColor}40`,
                    color: primaryColor,
                    whiteSpace: 'nowrap',
                  }}
                >
                  <ClockCircleOutlined style={{ fontSize: 11, color: primaryColor }} />
                  <span>{h.table && h.table !== 'Takeaway / Walk-in' ? `${h.table} • ` : ''}{h.reference || `Hold #${idx + 1}`}</span>
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: primaryColor }}>
                    (${parseFloat(h.total || 0).toFixed(2)})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 2. CART ITEMS LIST */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '8px 12px',
        }}
      >
        {cart.length === 0 ? (
          <div
            style={{
              height: '100%',
              minHeight: 220,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#94a3b8',
              gap: 8,
            }}
          >
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                background: isDark ? 'rgba(30, 41, 59, 0.6)' : '#f1f5f9',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 28,
                color: '#cbd5e1',
              }}
            >
              🛒
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, color: isDark ? '#e2e8f0' : '#475569' }}>
              Cart is Empty
            </div>
            <div style={{ fontSize: 12, textAlign: 'center', maxWidth: 240, color: '#94a3b8' }}>
              Scan barcodes or tap products from the catalog on the left
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {cart.map((item, index) => {
              const unitPrice = parseFloat(item.unit_price || 0);
              const qty = parseFloat(item.quantity || 1);
              const isItemPercent = item.discount_type === 'percent';
              const rawDiscountVal = parseFloat(item.discount_val !== undefined ? item.discount_val : (item.item_discount || 0)) || 0;
              const discountUnitUSD = isItemPercent
                ? (unitPrice * Math.min(100, Math.max(0, rawDiscountVal))) / 100
                : Math.min(unitPrice, Math.max(0, rawDiscountVal));
              const percentEquiv = unitPrice > 0 ? ((discountUnitUSD / unitPrice) * 100).toFixed(0) : 0;
              const netUnitPrice = Math.max(0, unitPrice - discountUnitUSD);
              const lineTotal = netUnitPrice * qty;

              // Calculate special instruction / comment count
              const commentCount = (() => {
                if (Array.isArray(item.comments) && item.comments.length > 0) return item.comments.length;
                const note = item.item_note || item.comment || '';
                if (!note.trim()) return 0;
                return note.split(/[,;\n]/).filter((s) => s.trim().length > 0).length || 1;
              })();

              return (
                <div
                  key={`${item.id}-${index}`}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 14,
                    background: isDark ? 'rgba(30, 41, 59, 0.6)' : '#ffffff',
                    border: `1px solid ${isDark ? 'rgba(51, 65, 85, 0.4)' : '#e2e8f0'}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    transition: 'all 0.15s ease',
                    boxShadow: isDark ? 'none' : '0 2px 8px rgba(0,0,0,0.02)',
                  }}
                >
                  {/* Item Row 1: Name, Code, Badges, Comments, Action Tools */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: isDark ? '#f8fafc' : '#0f172a', lineHeight: 1.25 }}>
                        {item.name}
                      </div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 3, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>{item.code}</span>
                        {item.units && item.units.length > 1 ? (
                          <Select
                            size="small"
                            bordered={false}
                            value={item.unit_id}
                            onChange={(newUnitId) => {
                              const matchedUnit = item.units.find(
                                (u) => (u.unit_id || u.id) === newUnitId
                              );
                              if (matchedUnit && onUpdateCartItem) {
                                const newPrice = parseFloat(
                                  matchedUnit.unit_price !== undefined
                                    ? matchedUnit.unit_price
                                    : matchedUnit.price || item.unit_price
                                );
                                const newName = matchedUnit.unit_name || matchedUnit.name;
                                const newCode = matchedUnit.unit_code || matchedUnit.code;
                                const newCost = parseFloat(
                                  matchedUnit.unit_cost !== undefined
                                    ? matchedUnit.unit_cost
                                    : matchedUnit.cost || item.cost
                                );
                                const newBarcode = matchedUnit.product_code || item.code;
                                onUpdateCartItem(index, {
                                  unit_id: newUnitId,
                                  unit_name: newName,
                                  unit_code: newCode,
                                  unit_price: newPrice,
                                  cost: newCost,
                                  code: newBarcode,
                                  cart_item_id: `${item.product_id}_u${newUnitId}`,
                                });
                              }
                            }}
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              background: isDark ? '#1e293b' : '#eff6ff',
                              color: '#2563eb',
                              borderRadius: 6,
                              border: '1px solid #bfdbfe',
                              padding: '0 2px',
                              height: 22,
                              lineHeight: '22px',
                            }}
                            options={item.units.map((u) => ({
                              value: u.unit_id || u.id,
                              label: `${u.unit_name || u.name} ($${parseFloat(
                                u.unit_price !== undefined ? u.unit_price : u.price || 0
                              ).toFixed(2)})`,
                            }))}
                          />
                        ) : (
                          item.unit_name && (
                            <Tag style={{ fontSize: 10, borderRadius: 4, margin: 0, padding: '0 5px', background: isDark ? '#1e293b' : '#f1f5f9' }}>
                              {item.unit_name}
                            </Tag>
                          )
                        )}
                        {/* Discount Badge showing both Percentage (%) and Price ($) */}
                        {discountUnitUSD > 0 && (
                          <Tag
                            color="red"
                            style={{
                              fontSize: 11,
                              borderRadius: 6,
                              margin: 0,
                              padding: '1px 7px',
                              fontWeight: 700,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              background: isDark ? 'rgba(239, 68, 68, 0.15)' : '#fff1f2',
                              border: '1px solid #fca5a5',
                              color: '#dc2626',
                            }}
                          >
                            <span>🏷️</span>
                            <span>
                              {isItemPercent
                                ? `-${rawDiscountVal}% (-$${discountUnitUSD.toFixed(2)})`
                                : `-$${discountUnitUSD.toFixed(2)} (-${percentEquiv}%)`}
                            </span>
                            <span style={{ fontSize: 9.5, opacity: 0.85 }}>off</span>
                            <Tooltip title="Remove discount">
                              <span
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (onUpdateCartItem) {
                                    onUpdateCartItem(index, {
                                      discount_val: 0,
                                      discount_type: 'percent',
                                      item_discount: 0,
                                    });
                                  }
                                }}
                                style={{
                                  cursor: 'pointer',
                                  marginLeft: 2,
                                  fontWeight: 900,
                                  color: '#dc2626',
                                  lineHeight: 1,
                                  fontSize: 12,
                                }}
                              >
                                ×
                              </span>
                            </Tooltip>
                          </Tag>
                        )}
                      </div>

                      {/* Comment tags below item title */}
                      {commentCount > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                          {(item.item_note || item.comment).split(/[,;\n]/).map((n, i) => n.trim() && (
                            <Tag
                              key={i}
                              color="success"
                              style={{ borderRadius: 6, fontSize: 10.5, margin: 0, padding: '1px 6px', fontWeight: 600 }}
                            >
                              💬 {n.trim()}
                            </Tag>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Action Tools: Comment (with Count Badge), Edit Pencil, Delete */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                      {/* Comment Icon with Comment Count Badge */}
                      <Tooltip title={commentCount > 0 ? `${commentCount} Special Note(s)` : 'Add cooking / special note (cmModal)'}>
                        <Badge count={commentCount} size="small" offset={[2, -2]}>
                          <button
                            type="button"
                            onClick={() => onCommentItem(item, index)}
                            style={{
                              background: commentCount > 0 ? 'rgba(5, 150, 105, 0.12)' : 'transparent',
                              border: `1px solid ${commentCount > 0 ? '#059669' : isDark ? '#334155' : '#cbd5e1'}`,
                              color: commentCount > 0 ? '#059669' : '#64748b',
                              cursor: 'pointer',
                              fontSize: 13,
                              width: 28,
                              height: 28,
                              borderRadius: 7,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              transition: 'all 0.15s ease',
                            }}
                          >
                            <CommentOutlined />
                          </button>
                        </Badge>
                      </Tooltip>

                      {/* Pencil Edit Icon (for advanced modal details) */}
                      <Tooltip title="Advanced Item Details (prModal)">
                        <button
                          type="button"
                          onClick={() => onEditItem(item, index)}
                          style={{
                            background: 'transparent',
                            border: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
                            color: '#64748b',
                            cursor: 'pointer',
                            fontSize: 12,
                            width: 28,
                            height: 28,
                            borderRadius: 7,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <EditOutlined />
                        </button>
                      </Tooltip>

                      {/* Remove / Cancel Item Button (Guarded by pos-cancel_item / remove_item) */}
                      <Tooltip
                        title={
                          canCancelItem
                            ? 'Remove / Cancel item'
                            : 'អ្នកមិនមានសិទ្ធិ Cancel / លុបផលិតផលទេ (No permission: Cancel Product)'
                        }
                      >
                        <button
                          type="button"
                          disabled={!canCancelItem}
                          onClick={() => canCancelItem && removeItemFromCart(index)}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: canCancelItem ? '#ef4444' : '#cbd5e1',
                            cursor: canCancelItem ? 'pointer' : 'not-allowed',
                            fontSize: 14,
                            width: 28,
                            height: 28,
                            borderRadius: 7,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            opacity: canCancelItem ? 0.85 : 0.5,
                          }}
                        >
                          <DeleteOutlined />
                        </button>
                      </Tooltip>
                    </div>
                  </div>

                  {/* Item Row 2: Direct Price & Dual Discount Control (% vs $) + Stepper + Line Total */}
                  <div className="pos-cart-row-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, paddingTop: 2 }}>
                    {/* Direct Price & Discount Controls */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      {/* Direct Unit Price Input (Guarded by pos-change_price / edit_price) */}
                      <Tooltip
                        title={
                          canEditPrice
                            ? 'Directly adjust unit price without opening pencil modal'
                            : 'អ្នកមិនមានសិទ្ធិកែប្រែតម្លៃផលិតផលទេ (No permission: Edit Price)'
                        }
                      >
                        <div
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            background: canEditPrice ? (isDark ? '#1e293b' : '#f8fafc') : '#f1f5f9',
                            border: `1px solid ${isDark ? '#334155' : '#cbd5e1'}`,
                            borderRadius: 8,
                            padding: '1px 6px',
                            height: 28,
                            opacity: canEditPrice ? 1 : 0.72,
                          }}
                        >
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', marginRight: 2 }}>$</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            disabled={!canEditPrice}
                            readOnly={!canEditPrice}
                            className="pos-clean-number-input"
                            value={item.unit_price ?? ''}
                            onChange={(e) => {
                              if (!canEditPrice) return;
                              const val = parseFloat(e.target.value) || 0;
                              const updatedDiscountUSD = isItemPercent
                                ? (val * Math.min(100, Math.max(0, rawDiscountVal))) / 100
                                : Math.min(val, Math.max(0, rawDiscountVal));
                              if (onUpdateCartItem) {
                                onUpdateCartItem(index, {
                                  unit_price: val,
                                  item_discount: updatedDiscountUSD,
                                });
                              }
                            }}
                            style={{
                              width: 54,
                              background: 'transparent',
                              border: 'none',
                              outline: 'none',
                              fontWeight: 700,
                              fontSize: 12.5,
                              color: canEditPrice ? (isDark ? '#f8fafc' : '#0f172a') : '#64748b',
                              cursor: canEditPrice ? 'text' : 'not-allowed',
                            }}
                          />
                        </div>
                      </Tooltip>

                      {/* Dual Discount Control (% vs $) — Guarded by pos-product_discount */}
                      <Tooltip
                        title={
                          canProductDiscount
                            ? `Discount Concept: ${isItemPercent ? 'Percentage (%)' : 'Fixed Price ($)'}. Click % or $ to switch.`
                            : 'អ្នកមិនមានសិទ្ធិបញ្ចុះតម្លៃលើផលិតផលទេ (No permission: Product Discount)'
                        }
                      >
                        <div
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            background: !canProductDiscount
                              ? '#f1f5f9'
                              : discountUnitUSD > 0
                              ? (isDark ? 'rgba(239, 68, 68, 0.15)' : '#fff1f2')
                              : (isDark ? '#1e293b' : '#f8fafc'),
                            border: `1px solid ${
                              discountUnitUSD > 0
                                ? '#f43f5e'
                                : (isDark ? '#334155' : '#cbd5e1')
                            }`,
                            borderRadius: 8,
                            padding: '2px 4px',
                            height: 28,
                            gap: 3,
                            opacity: canProductDiscount ? 1 : 0.55,
                            boxShadow: discountUnitUSD > 0 ? '0 0 0 1px rgba(244, 63, 94, 0.2)' : 'none',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          {/* Segmented Mode Switcher: [%] vs [$] */}
                          <div
                            style={{
                              display: 'inline-flex',
                              background: isDark ? '#0f172a' : '#e2e8f0',
                              borderRadius: 6,
                              padding: 1.5,
                              gap: 1.5,
                            }}
                          >
                            <button
                              type="button"
                              disabled={!canProductDiscount}
                              onClick={() => {
                                if (!canProductDiscount) return;
                                if (!isItemPercent) {
                                  const nextPercent = unitPrice > 0 ? Math.round((discountUnitUSD / unitPrice) * 100) : rawDiscountVal;
                                  const nextDiscountUSD = (unitPrice * Math.min(100, Math.max(0, nextPercent))) / 100;
                                  if (onUpdateCartItem) {
                                    onUpdateCartItem(index, {
                                      discount_type: 'percent',
                                      discount_val: nextPercent,
                                      item_discount: nextDiscountUSD,
                                    });
                                  }
                                }
                              }}
                              style={{
                                background: isItemPercent ? '#e11d48' : 'transparent',
                                color: isItemPercent ? '#ffffff' : (isDark ? '#94a3b8' : '#64748b'),
                                border: 'none',
                                borderRadius: 4,
                                fontSize: 10,
                                fontWeight: 800,
                                height: 20,
                                padding: '0 5px',
                                cursor: canProductDiscount ? 'pointer' : 'not-allowed',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                transition: 'all 0.12s ease',
                              }}
                              title="Percentage Discount (%)"
                            >
                              %
                            </button>
                            <button
                              type="button"
                              disabled={!canProductDiscount}
                              onClick={() => {
                                if (!canProductDiscount) return;
                                if (isItemPercent) {
                                  const nextFixed = parseFloat(discountUnitUSD.toFixed(2));
                                  const nextDiscountUSD = Math.min(unitPrice, Math.max(0, nextFixed));
                                  if (onUpdateCartItem) {
                                    onUpdateCartItem(index, {
                                      discount_type: 'fixed',
                                      discount_val: nextFixed,
                                      item_discount: nextDiscountUSD,
                                    });
                                  }
                                }
                              }}
                              style={{
                                background: !isItemPercent ? primaryColor : 'transparent',
                                color: !isItemPercent ? '#ffffff' : (isDark ? '#94a3b8' : '#64748b'),
                                border: 'none',
                                borderRadius: 4,
                                fontSize: 10,
                                fontWeight: 800,
                                height: 20,
                                padding: '0 5px',
                                cursor: canProductDiscount ? 'pointer' : 'not-allowed',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                transition: 'all 0.12s ease',
                              }}
                              title="Fixed Price Discount ($)"
                            >
                              $
                            </button>
                          </div>

                          {/* Direct Input Value with clean number styling (no spinners) */}
                          <input
                            type="text"
                            inputMode="decimal"
                            disabled={!canProductDiscount}
                            readOnly={!canProductDiscount}
                            className="pos-clean-number-input"
                            placeholder={isItemPercent ? '0%' : '0.00'}
                            value={rawDiscountVal > 0 ? `${rawDiscountVal}` : ''}
                            onChange={(e) => {
                              if (!canProductDiscount) return;
                              let rawText = e.target.value.trim();
                              let isPercentInput = isItemPercent;
                              if (rawText.includes('%')) {
                                isPercentInput = true;
                                rawText = rawText.replace('%', '').trim();
                              } else if (rawText.startsWith('$')) {
                                isPercentInput = false;
                                rawText = rawText.replace('$', '').trim();
                              }
                              const val = parseFloat(rawText) || 0;
                              const updatedDiscountUSD = isPercentInput
                                ? (unitPrice * Math.min(100, Math.max(0, val))) / 100
                                : Math.min(unitPrice, Math.max(0, val));
                              if (onUpdateCartItem) {
                                onUpdateCartItem(index, {
                                  discount_val: val,
                                  discount_type: isPercentInput ? 'percent' : 'fixed',
                                  item_discount: updatedDiscountUSD,
                                });
                              }
                            }}
                            style={{
                              width: 44,
                              background: 'transparent',
                              border: 'none',
                              outline: 'none',
                              fontWeight: 800,
                              fontSize: 12,
                              textAlign: 'center',
                              cursor: canProductDiscount ? 'text' : 'not-allowed',
                              color: discountUnitUSD > 0 ? '#dc2626' : (isDark ? '#cbd5e1' : '#64748b'),
                            }}
                          />

                          {/* Quick Presets Popover ⚡ (only interactive if user canProductDiscount) */}
                          {canProductDiscount && (
                          <Popover
                            trigger="click"
                            placement="bottom"
                            content={
                              <div style={{ width: 220, padding: 4 }}>
                                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', marginBottom: 6 }}>
                                  Quick Discount for <span style={{ color: '#0f172a' }}>{item.name}</span>
                                </div>

                                {/* Percentage Presets */}
                                <div style={{ fontSize: 10, fontWeight: 700, color: '#e11d48', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                                  Percentage (%)
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 4, marginBottom: 8 }}>
                                  {[5, 10, 15, 20, 50].map((pct) => (
                                    <button
                                      key={pct}
                                      type="button"
                                      className="pos-preset-chip"
                                      onClick={() => {
                                        const discUSD = (unitPrice * pct) / 100;
                                        if (onUpdateCartItem) {
                                          onUpdateCartItem(index, {
                                            discount_type: 'percent',
                                            discount_val: pct,
                                            item_discount: discUSD,
                                          });
                                        }
                                      }}
                                      style={{
                                        padding: '3px 0',
                                        fontSize: 11,
                                        fontWeight: 700,
                                        borderRadius: 6,
                                        border: rawDiscountVal === pct && isItemPercent ? '1.5px solid #e11d48' : '1px solid #e2e8f0',
                                        background: rawDiscountVal === pct && isItemPercent ? '#ffe4e6' : '#f8fafc',
                                        color: rawDiscountVal === pct && isItemPercent ? '#e11d48' : '#334155',
                                      }}
                                    >
                                      {pct}%
                                    </button>
                                  ))}
                                </div>

                                {/* Fixed Dollar Presets */}
                                <div style={{ fontSize: 10, fontWeight: 700, color: primaryColor, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                                  Fixed Dollar ($)
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 4, marginBottom: 10 }}>
                                  {[0.5, 1, 2, 5, 10].map((fix) => (
                                    <button
                                      key={fix}
                                      type="button"
                                      className="pos-preset-chip"
                                      onClick={() => {
                                        const discUSD = Math.min(unitPrice, fix);
                                        if (onUpdateCartItem) {
                                          onUpdateCartItem(index, {
                                            discount_type: 'fixed',
                                            discount_val: fix,
                                            item_discount: discUSD,
                                          });
                                        }
                                      }}
                                      style={{
                                        padding: '3px 0',
                                        fontSize: 11,
                                        fontWeight: 700,
                                        borderRadius: 6,
                                        border: rawDiscountVal === fix && !isItemPercent ? `1.5px solid ${primaryColor}` : `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
                                        background: rawDiscountVal === fix && !isItemPercent ? (isDark ? 'rgba(255, 255, 255, 0.12)' : `${primaryColor}15`) : (isDark ? '#1e293b' : '#f8fafc'),
                                        color: rawDiscountVal === fix && !isItemPercent ? primaryColor : (isDark ? '#cbd5e1' : '#334155'),
                                      }}
                                    >
                                      ${fix}
                                    </button>
                                  ))}
                                </div>

                                {/* Clear Discount Button */}
                                {discountUnitUSD > 0 && (
                                  <Button
                                    size="small"
                                    danger
                                    block
                                    onClick={() => {
                                      if (onUpdateCartItem) {
                                        onUpdateCartItem(index, {
                                          discount_type: 'percent',
                                          discount_val: 0,
                                          item_discount: 0,
                                        });
                                      }
                                    }}
                                    style={{ borderRadius: 6, fontSize: 11, fontWeight: 700, height: 26 }}
                                  >
                                    Clear Item Discount
                                  </Button>
                                )}
                              </div>
                            }
                          >
                            <button
                              type="button"
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: discountUnitUSD > 0 ? '#f43f5e' : '#94a3b8',
                                cursor: 'pointer',
                                fontSize: 12,
                                padding: '0 2px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                              title="Quick Discount Presets"
                            >
                              ⚡
                            </button>
                          </Popover>
                          )}

                          {/* Quick Clear "×" Button when discount > 0 */}
                          {canProductDiscount && discountUnitUSD > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                if (onUpdateCartItem) {
                                  onUpdateCartItem(index, {
                                    discount_type: 'percent',
                                    discount_val: 0,
                                    item_discount: 0,
                                  });
                                }
                              }}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: '#dc2626',
                                cursor: 'pointer',
                                fontSize: 13,
                                fontWeight: 800,
                                padding: '0 2px',
                                lineHeight: 1,
                              }}
                              title="Reset discount to 0"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      </Tooltip>
                    </div>

                    {/* Quantity Stepper & Line Total (with strikethrough original when discounted) */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {/* Quantity Stepper */}
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          background: isDark ? '#1e293b' : '#f1f5f9',
                          borderRadius: 9,
                          padding: '2px',
                          border: `1px solid ${isDark ? '#334155' : '#cbd5e1'}`,
                        }}
                      >
                        <Tooltip
                          title={
                            !canCancelItem && (item.quantity || 1) <= 1
                              ? 'មិនអាចលុបផលិតផលបានទេ (No permission: Cancel Product)'
                              : undefined
                          }
                        >
                          <button
                            type="button"
                            className="pos-stepper-btn"
                            disabled={!canCancelItem && (item.quantity || 1) <= 1}
                            onClick={() => updateItemQuantity(index, (item.quantity || 1) - 1)}
                            style={{
                              width: 28,
                              height: 28,
                              opacity: !canCancelItem && (item.quantity || 1) <= 1 ? 0.35 : 1,
                              borderRadius: 7,
                              background: 'transparent',
                              border: 'none',
                              color: isDark ? '#f8fafc' : '#0f172a',
                              fontWeight: 700,
                              cursor: !canCancelItem && (item.quantity || 1) <= 1 ? 'not-allowed' : 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <MinusOutlined style={{ fontSize: 11 }} />
                          </button>
                        </Tooltip>

                        <input
                          type="number"
                          min="1"
                          className="pos-clean-number-input"
                          value={item.quantity || 1}
                          onChange={(e) => updateItemQuantity(index, parseFloat(e.target.value) || 1)}
                          style={{
                            width: 38,
                            textAlign: 'center',
                            background: 'transparent',
                            border: 'none',
                            fontWeight: 800,
                            fontSize: 13.5,
                            color: isDark ? '#f8fafc' : '#0f172a',
                            outline: 'none',
                          }}
                        />

                        <button
                          type="button"
                          className="pos-stepper-btn"
                          onClick={() => updateItemQuantity(index, (item.quantity || 1) + 1)}
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 7,
                            background: 'transparent',
                            border: 'none',
                            color: isDark ? '#f8fafc' : '#0f172a',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <PlusOutlined style={{ fontSize: 11 }} />
                        </button>
                      </div>

                      {/* Line Total with Strikethrough Original Total if Discounted */}
                      <div style={{ minWidth: 68, textAlign: 'right' }}>
                        {discountUnitUSD > 0 && (
                          <div style={{ fontSize: 11, color: '#94a3b8', textDecoration: 'line-through', lineHeight: 1.1 }}>
                            ${(unitPrice * qty).toFixed(2)}
                          </div>
                        )}
                        <div style={{ fontSize: 15.5, fontWeight: 900, color: primaryColor, lineHeight: 1.2 }}>
                          ${lineTotal.toFixed(2)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. ORDER SUMMARY FOOTER */}
      <div
        style={{
          padding: '12px 14px',
          borderTop: `1px solid ${adminTheme?.border || (isDark ? 'rgba(51, 65, 85, 0.4)' : '#e2e8f0')}`,
          background: isDark ? 'rgba(15, 23, 42, 0.8)' : '#f8fafc',
        }}
      >
        {/* Adjustment Quick Buttons: Discount, Tax, Shipping (Guarded by Per-User Permissions) */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, marginBottom: 10 }}>
          <Tooltip title={canOrderDiscount ? 'Apply Order Total Discount' : 'អ្នកមិនមានសិទ្ធិបញ្ចុះតម្លៃលើវិក្កយបត្រសរុបទេ (No permission: Order Discount)'}>
            <Button
              size="small"
              className="pos-press"
              icon={<PercentageOutlined />}
              disabled={!canOrderDiscount}
              onClick={onOpenOrderDiscount}
              style={{
                borderRadius: Math.min(8, borderRadius),
                fontSize: 11,
                fontWeight: 700,
                height: 30,
                color: orderDiscountValue > 0 ? '#ef4444' : undefined,
                borderColor: orderDiscountValue > 0 ? '#fca5a5' : undefined,
                background: orderDiscountValue > 0 ? 'rgba(239, 68, 68, 0.08)' : undefined,
              }}
            >
              {orderDiscountValue > 0
                ? (isOrderDiscountPercent
                    ? `-${orderDiscountValue}% (-$${orderDiscountAmount.toFixed(2)})`
                    : `-$${parseFloat(orderDiscountValue).toFixed(2)} (-${orderDiscountPercentEquiv}%)`)
                : 'Discount (% / $)'}
            </Button>
          </Tooltip>

          <Tooltip title={canOrderTax ? 'Apply / Edit Order Tax' : 'អ្នកមិនមានសិទ្ធិកែប្រែពន្ធលើវិក្កយបត្រទេ (No permission: Order Tax)'}>
            <Button
              size="small"
              className="pos-press"
              icon={<TagOutlined />}
              disabled={!canOrderTax}
              onClick={onOpenOrderTax}
              style={{
                borderRadius: Math.min(8, borderRadius),
                fontSize: 11.5,
                fontWeight: 700,
                height: 30,
                color: orderTaxRate > 0 ? primaryColor : undefined,
                borderColor: orderTaxRate > 0 ? `${primaryColor}66` : undefined,
                background: orderTaxRate > 0 ? `${primaryColor}15` : undefined,
              }}
            >
              {orderTaxRate > 0 ? `Tax ${orderTaxRate}%` : 'Order Tax'}
            </Button>
          </Tooltip>

          <Tooltip title={canShipping ? 'Apply / Edit Shipping Fee' : 'អ្នកមិនមានសិទ្ធិកែប្រែថ្លៃដឹកជញ្ជូនទេ (No permission: Shipping Fee)'}>
            <Button
              size="small"
              className="pos-press"
              icon={<CarOutlined />}
              disabled={!canShipping}
              onClick={onOpenDeliveryFee}
              style={{
                borderRadius: 8,
                fontSize: 11.5,
                fontWeight: 700,
                height: 30,
                color: shippingFee > 0 ? '#d97706' : undefined,
                borderColor: shippingFee > 0 ? '#fcd34d' : undefined,
                background: shippingFee > 0 ? 'rgba(245, 158, 11, 0.08)' : undefined,
              }}
            >
              {shippingFee > 0 ? `+$${shippingFee}` : 'Shipping'}
            </Button>
          </Tooltip>
        </div>

        {/* Calculation Rows: Subtotal, Item Discounts, Order Discount, Total Savings */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 12, color: '#64748b', marginBottom: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Subtotal ({cart.reduce((s, i) => s + (i.quantity || 1), 0)} items)</span>
            <span style={{ fontWeight: 600, color: isDark ? '#cbd5e1' : '#334155' }}>${(grossSubtotal || subtotal).toFixed(2)}</span>
          </div>

          {/* Product Line-Item Discounts */}
          {productDiscountTotal > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#e11d48' }}>
              <span>Product Discounts (Items)</span>
              <span style={{ fontWeight: 700 }}>-${productDiscountTotal.toFixed(2)}</span>
            </div>
          )}

          {/* Order-Level Discount */}
          {orderDiscountAmount > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#e11d48' }}>
              <span>
                Order Discount ({isOrderDiscountPercent ? `${orderDiscountValue}%` : `$${parseFloat(orderDiscountValue).toFixed(2)}`})
              </span>
              <span style={{ fontWeight: 700 }}>
                -${orderDiscountAmount.toFixed(2)} ({isOrderDiscountPercent ? `${orderDiscountValue}%` : `${orderDiscountPercentEquiv}%`} off)
              </span>
            </div>
          )}

          {/* Combined Total Discount */}
          {totalDiscount > 0 && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                color: '#ef4444',
                fontWeight: 700,
                background: 'rgba(239, 68, 68, 0.06)',
                padding: '2px 6px',
                borderRadius: 6,
              }}
            >
              <span>Total Savings / Discount</span>
              <span>
                -${totalDiscount.toFixed(2)}
                {(grossSubtotal || subtotal) > 0 ? ` (${(((totalDiscount) / (grossSubtotal || subtotal)) * 100).toFixed(0)}% off)` : ''}
              </span>
            </div>
          )}

          {taxAmount > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Order Tax</span>
              <span style={{ fontWeight: 600 }}>+${taxAmount.toFixed(2)}</span>
            </div>
          )}

          {shippingFee > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Delivery Fee</span>
              <span style={{ fontWeight: 600 }}>+${parseFloat(shippingFee).toFixed(2)}</span>
            </div>
          )}
        </div>

        {/* High-Contrast Creative Total Payable Card */}
        <div
          style={{
            background: isDark
              ? 'rgba(30, 41, 59, 0.7)'
              : `linear-gradient(135deg, ${primaryColor}12 0%, ${primaryColor}06 100%)`,
            border: `1.5px solid ${isDark ? '#334155' : `${primaryColor}33`}`,
            borderRadius: cardBorderRadius,
            padding: '10px 14px',
            marginBottom: 10,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <div style={{ fontSize: 'clamp(10px, 0.85vw, 11px)', fontWeight: 800, textTransform: 'uppercase', color: primaryColor, letterSpacing: '0.6px' }}>
              Total Payable
            </div>
            <div style={{ fontSize: 'clamp(11.5px, 0.95vw, 13px)', fontWeight: 700, color: '#059669', marginTop: 2 }}>
              ៛{totalKHR.toLocaleString()} KHR <span style={{ fontSize: 'clamp(10px, 0.85vw, 11px)', color: '#64748b' }}>• ฿{totalTHB} THB</span>
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 'clamp(21px, 2vw, 27px)', fontWeight: 900, color: primaryColor, lineHeight: 1 }}>
              ${grandTotal.toFixed(2)}
            </div>
          </div>
        </div>

        {/* 4. ACTION BUTTONS: Void, Hold, Bill (Guarded by Per-User Permissions) */}
        <div style={{ display: 'grid', gridTemplateColumns: showPrecheckBill ? '1fr 1fr 1fr' : '1fr 1fr', gap: 6, marginBottom: 8 }}>
          <Tooltip title={canVoidCart ? 'Void / Clear Entire Cart (F8)' : 'អ្នកមិនមានសិទ្ធិ Void / លុបវិក្កយបត្រទាំងមូលទេ (No permission: Void Bill)'}>
            <Button
              danger
              icon={<ClearOutlined />}
              onClick={clearCart}
              disabled={cart.length === 0 || !canVoidCart}
              className="pos-press"
              style={{
                borderRadius: 10,
                height: 38,
                fontWeight: 700,
                fontSize: 'clamp(11px, 0.95vw, 12px)',
                background: cart.length === 0 || !canVoidCart ? '#f8fafc' : '#ffffff',
                color: cart.length === 0 || !canVoidCart ? '#94a3b8' : '#ef4444',
                borderColor: cart.length === 0 || !canVoidCart ? '#e2e8f0' : '#fca5a5',
              }}
            >
              Void <span className="pos-kbd-hint" style={{ fontSize: 10, opacity: 0.75 }}>F8</span>
            </Button>
          </Tooltip>

          <Tooltip title={!canHold ? 'អ្នកមិនមានសិទ្ធិ Hold / រក្សាទុកវិក្កយបត្រទេ (No permission: Hold Bill)' : (isTableOrderActive ? 'Save order to Table & Kitchen (F7)' : 'Hold / Suspend Walk-in Order (F7)')}>
            <Button
              icon={<PauseCircleOutlined />}
              onClick={onHoldOrder}
              disabled={cart.length === 0 || !canHold}
              className="pos-press"
              style={{
                borderRadius: 10,
                height: 38,
                fontWeight: 700,
                fontSize: 'clamp(11px, 0.95vw, 12px)',
                background: cart.length === 0 || !canHold ? '#f8fafc' : '#fffbeb',
                color: cart.length === 0 || !canHold ? '#94a3b8' : '#b45309',
                borderColor: cart.length === 0 || !canHold ? '#e2e8f0' : '#fcd34d',
              }}
            >
              {isTableOrderActive ? 'Save Table' : 'Hold'} <span className="pos-kbd-hint" style={{ fontSize: 10, opacity: 0.75 }}>F7</span>
            </Button>
          </Tooltip>

          {showPrecheckBill && (
            <Tooltip title={canPrintBill ? 'Print Pre-check Table Bill (F6)' : 'អ្នកមិនមានសិទ្ធិព្រីនវិក្កយបត្រមុនគិតលុយទេ (No permission: Print Bill)'}>
              <Button
                icon={<PrinterOutlined />}
                onClick={onPrintBill}
                disabled={cart.length === 0 || !canPrintBill}
                className="pos-press"
                style={{
                  borderRadius: 10,
                  height: 38,
                  fontWeight: 700,
                  fontSize: 'clamp(11px, 0.95vw, 12px)',
                  background: cart.length === 0 || !canPrintBill ? '#f8fafc' : '#ffffff',
                  color: cart.length === 0 || !canPrintBill ? '#94a3b8' : '#0284c7',
                  borderColor: cart.length === 0 || !canPrintBill ? '#e2e8f0' : '#7dd3fc',
                }}
              >
                Bill <span className="pos-kbd-hint" style={{ fontSize: 10, opacity: 0.75 }}>F6</span>
              </Button>
            </Tooltip>
          )}
        </div>

        {/* Primary Pay / Checkout Button with Crisp Disabled & Active Contrast */}
        <Tooltip title={!canCheckout ? 'អ្នកមិនមានសិទ្ធិ Checkout លក់ក្នុង POS ទេ (No permission: Complete Sale & Checkout)' : undefined}>
          <Button
            type="primary"
            block
            size="large"
            icon={<CreditCardOutlined style={{ fontSize: 'clamp(16px, 1.3vw, 18px)' }} />}
            onClick={onOpenCheckout}
            disabled={cart.length === 0 || !canCheckout}
            className="pos-checkout-btn pos-press"
            style={{
              height: 'clamp(44px, 5.8vh, 52px)',
              borderRadius: cardBorderRadius,
              fontSize: 'clamp(14px, 1.25vw, 16px)',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              background: cart.length > 0 && canCheckout ? `linear-gradient(135deg, ${primaryColor} 0%, #1D4ED8 100%)` : '#e2e8f0',
              color: cart.length > 0 && canCheckout ? '#ffffff' : '#64748b',
              boxShadow: cart.length > 0 && canCheckout ? `0 8px 24px ${primaryColor}55` : 'none',
              border: 'none',
              cursor: cart.length === 0 || !canCheckout ? 'not-allowed' : 'pointer',
            }}
          >
            <span>CHECKOUT</span>
            <span style={{ fontSize: 'clamp(14.5px, 1.35vw, 17px)', fontWeight: 900 }}>(${grandTotal.toFixed(2)})</span>
            <Tag
            className="pos-kbd-hint"
            style={{
              borderRadius: 6,
              fontSize: 11,
              fontWeight: 800,
              padding: '1px 6px',
              margin: 0,
              background: cart.length > 0 ? 'rgba(255, 255, 255, 0.25)' : 'rgba(15, 23, 42, 0.08)',
              border: 'none',
              color: cart.length > 0 ? '#ffffff' : '#475569',
            }}
          >
            ↵ Enter / F4
          </Tag>
        </Button>
        </Tooltip>
      </div>

      {allowActiveTableQr && (
        <PosTableQrModal
          visible={tableQrOpen}
          onClose={() => setTableQrOpen(false)}
          table={
            activeTableObj || {
              id: selectedTableId || '',
              name: currentTable,
              floor_name: 'Main Area',
              seats: 4,
              type: showRoomsOnly ? 'room' : 'table',
            }
          }
          storeSlug={posProfile?.billerSlug || ''}
          storeName={posProfile?.billerName || 'Aura eMenu'}
          billerId={posProfile?.billerId || null}
          isBranchEmenuOn={isBranchEmenuOn}
          onStoreEmenuEnabled={onStoreEmenuEnabled}
          primaryColor={primaryColor}
        />
      )}

      {allowQrInCart && (
        <PosTableQrModal
          visible={takeawayQrOpen}
          onClose={() => setTakeawayQrOpen(false)}
          table={{
            id: 'takeaway-counter',
            name: 'Takeaway / Pickup',
            floor_name: 'Counter Self-Order',
            type: 'takeaway',
            isTakeaway: true,
          }}
          storeSlug={posProfile?.billerSlug || ''}
          storeName={posProfile?.billerName || 'Aura eMenu'}
          billerId={posProfile?.billerId || null}
          isBranchEmenuOn={isBranchEmenuOn}
          onStoreEmenuEnabled={onStoreEmenuEnabled}
          primaryColor={primaryColor}
        />
      )}
    </div>
  );
};

export default PosCart;
