import React, { useState, useMemo, useRef } from 'react';
import {
  Modal,
  Button,
  QRCode,
  Input,
  Tag,
  Tooltip,
  Select,
  Empty,
  Alert,
  Checkbox,
  Radio,
  message,
} from 'antd';
import {
  QrcodeOutlined,
  PrinterOutlined,
  DownloadOutlined,
  CopyOutlined,
  LinkOutlined,
  ExportOutlined,
  SearchOutlined,
  GlobalOutlined,
  CheckOutlined,
  ReloadOutlined,
  ShoppingOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons';
import axios from 'axios';
import {
  getDefaultQrBaseUrl,
  getStoredQrBaseUrl,
  setStoredQrBaseUrl,
  isRoomSpace,
  isTakeawaySpace,
  buildTableEmenuUrl,
  escapeHtml,
  renderTableStandDataUrl,
} from '../utils/tableQrUtils';

/**
 * Single Table / Room / Takeaway QR Code Modal
 * Allows guests to scan immediately on screen, or staff to Download PNG / Print Tent / Print 80mm Slip.
 */
export function PosTableQrModal({
  visible,
  onClose,
  table,
  storeSlug = '',
  storeName = '',
  billerId = null,
  isBranchEmenuOn = true,
  onStoreEmenuEnabled = null,
  primaryColor = '#2F6FED',
  isPhone = false,
}) {
  const qrContainerRef = useRef(null);
  const [baseUrl, setBaseUrl] = useState(() => getStoredQrBaseUrl());
  const [showHostEditor, setShowHostEditor] = useState(false);
  const [copied, setCopied] = useState(false);
  const [enablingEmenu, setEnablingEmenu] = useState(false);
  const [qrModeOverride, setQrModeOverride] = useState(null); // null | 'dine-in' | 'takeaway'

  const baseIsTakeaway = isTakeawaySpace(table);
  const effectiveMode = qrModeOverride || (baseIsTakeaway ? 'takeaway' : 'dine-in');
  const isTakeaway = effectiveMode === 'takeaway';

  const isLocalhost = useMemo(() => {
    try {
      const parsed = new URL(baseUrl);
      return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    } catch {
      return false;
    }
  }, [baseUrl]);

  const effectiveStoreName = storeName || 'Aura eMenu';
  const isRoom = !isTakeaway && isRoomSpace(table);
  const accentColor = isTakeaway ? '#ea580c' : primaryColor;

  const qrUrl = useMemo(
    () =>
      buildTableEmenuUrl({
        baseUrl,
        storeSlug,
        table: isTakeaway ? { name: 'Takeaway / Pickup', type: 'takeaway', isTakeaway: true } : table,
        mode: effectiveMode,
        includePos: false,
      }),
    [baseUrl, storeSlug, table, isTakeaway, effectiveMode]
  );

  const handleEnableStoreEmenu = async () => {
    if (!billerId) {
      message.warning('Select a store first or enable eMenu in Admin → Branches');
      return;
    }
    setEnablingEmenu(true);
    try {
      const res = await axios.patch(`/api/shops/${billerId}/emenu`, { emenu_enabled: true });
      if (res.data?.success !== false) {
        message.success(`eMenu enabled for ${effectiveStoreName}! Customers can scan & order now.`);
        if (onStoreEmenuEnabled) onStoreEmenuEnabled(billerId);
      } else {
        message.error(res.data?.message || 'Unable to enable eMenu for this store');
      }
    } catch (err) {
      message.error(err?.response?.data?.message || 'Admin/Owner permission required to enable eMenu for this store');
    } finally {
      setEnablingEmenu(false);
    }
  };

  const handleBaseUrlChange = (val) => {
    setBaseUrl(val);
    setStoredQrBaseUrl(val);
  };

  const handleResetHost = () => {
    const def = getDefaultQrBaseUrl();
    setBaseUrl(def);
    setStoredQrBaseUrl(def);
    message.info(`Reset host to ${def}`);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(qrUrl);
      setCopied(true);
      message.success(`Copied eMenu link for ${isTakeaway ? 'Takeaway' : (table?.name || 'Table')}`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      message.warning('Copy failed — please copy the URL manually');
    }
  };

  const getQrCanvas = () => qrContainerRef.current?.querySelector('canvas') || null;

  const handleDownloadStandPng = () => {
    const canvas = getQrCanvas();
    if (!canvas) {
      message.error('QR code is not ready yet');
      return;
    }
    const dataUrl = renderTableStandDataUrl({
      qrCanvas: canvas,
      storeName: effectiveStoreName,
      tableName: isTakeaway ? 'Takeaway / Pickup' : (table?.name || 'Table'),
      floorName: isTakeaway ? 'Counter Self-Order' : (table?.floor_name || 'Main Floor'),
      seats: table?.seats || table?.effective_seats || 4,
      isRoom,
      isTakeaway,
      primaryColor,
    });
    if (!dataUrl) return;
    const safeName = String(isTakeaway ? 'Takeaway' : (table?.name || 'table')).replace(/[^a-z0-9_-]+/gi, '_');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `eMenu_QR_${storeSlug || 'store'}_${safeName}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    message.success(`Downloaded QR stand card for ${isTakeaway ? 'Takeaway' : table?.name}`);
  };

  const handlePrintQr = (mode = 'stand') => {
    const canvas = getQrCanvas();
    if (!canvas) {
      message.error('QR code is not ready yet');
      return;
    }

    const qrPng = canvas.toDataURL('image/png');
    const standPng =
      mode === 'stand'
        ? renderTableStandDataUrl({
            qrCanvas: canvas,
            storeName: effectiveStoreName,
            tableName: isTakeaway ? 'Takeaway / Pickup' : (table?.name || 'Table'),
            floorName: isTakeaway ? 'Counter Self-Order' : (table?.floor_name || 'Main Floor'),
            seats: table?.seats || table?.effective_seats || 4,
            isRoom,
            isTakeaway,
            primaryColor,
          })
        : null;

    const printWin = window.open('', '_blank', 'width=820,height=920');
    if (!printWin) {
      message.warning('Please allow pop-ups to print the QR code');
      return;
    }

    const labelText = isTakeaway ? 'Takeaway / Pickup' : (table?.name || 'Table');
    const titleText = `${effectiveStoreName} — ${labelText} eMenu QR`;
    const html =
      mode === 'thermal'
        ? `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(titleText)}</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    body { margin: 0; padding: 8px; font-family: "Segoe UI", Arial, sans-serif; text-align: center; color: #000; width: 72mm; margin: 0 auto; }
    .store { font-size: 16px; font-weight: 900; margin-bottom: 2px; }
    .sub { font-size: 11px; color: #333; margin-bottom: 8px; }
    .table-box { border: 2px solid #000; border-radius: 6px; padding: 6px 8px; font-size: 18px; font-weight: 900; margin-bottom: 10px; }
    .floor { font-size: 11px; font-weight: 600; margin-top: 2px; }
    .qr { width: 52mm; height: 52mm; margin: 4px auto; display: block; }
    .cta { font-size: 13px; font-weight: 800; margin-top: 8px; letter-spacing: 0.4px; }
    .note { font-size: 10px; color: #333; margin-top: 4px; line-height: 1.4; }
    .url { font-size: 8px; word-break: break-all; color: #555; margin-top: 8px; border-top: 1px dashed #999; padding-top: 6px; }
  </style>
</head>
<body>
  <div class="store">${escapeHtml(effectiveStoreName)}</div>
  <div class="sub">${isTakeaway ? 'Scan for Takeaway eMenu' : 'Scan to Open Digital eMenu'}</div>
  <div class="table-box">
    ${escapeHtml(labelText)}
    <div class="floor">${escapeHtml(isTakeaway ? 'Counter Pickup' : (table?.floor_name || 'Main Area'))}</div>
  </div>
  <img class="qr" src="${qrPng}" alt="eMenu QR Code" />
  <div class="cta">${isTakeaway ? 'SCAN FOR TAKEAWAY ORDER' : 'SCAN WITH CAMERA TO ORDER'}</div>
  <div class="note">${
    isTakeaway
      ? 'Scan with your smartphone camera to place a takeaway order and pick it up at the counter.'
      : 'Point your smartphone camera at this QR code to browse the menu and send orders directly to the kitchen.'
  }</div>
  <div class="url">${escapeHtml(qrUrl)}</div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 180); };</script>
</body>
</html>`
        : `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(titleText)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    body { margin: 0; padding: 20px; display: flex; justify-content: center; align-items: center; min-height: 92vh; background: #f8fafc; font-family: "Segoe UI", Arial, sans-serif; }
    .sheet { background: #fff; padding: 0; border-radius: 14px; box-shadow: 0 10px 30px rgba(0,0,0,0.08); overflow: hidden; max-width: 115mm; width: 100%; border: 1px dashed #94a3b8; }
    .sheet img { width: 100%; height: auto; display: block; }
    @media print {
      body { background: #fff; padding: 0; min-height: auto; }
      .sheet { box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <img src="${standPng}" alt="${escapeHtml(titleText)}" />
  </div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 220); };</script>
</body>
</html>`;

    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
  };

  if (!table) return null;

  return (
    <Modal
      open={visible}
      onCancel={onClose}
      afterOpenChange={(open) => {
        if (open) {
          setBaseUrl(getStoredQrBaseUrl());
          setCopied(false);
          setQrModeOverride(null);
        }
      }}
      footer={null}
      centered
      destroyOnClose
      width="min(470px, 95vw)"
      className="pos-modal pos-responsive-modal"
      styles={{
        content: { background: '#ffffff', borderRadius: 20, overflow: 'hidden', padding: 0 },
        body: { padding: isPhone ? '14px' : '18px 20px 20px' },
      }}
      title={null}
    >
      {/* Header */}
      <div className="pos-modal-header" style={{ marginBottom: 12, paddingRight: 28 }}>
        <div className="pos-modal-header-main">
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: `${accentColor}16`,
              border: `1px solid ${accentColor}35`,
              color: accentColor,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 18,
              flexShrink: 0,
            }}
          >
            {isTakeaway ? <ShoppingOutlined /> : <QrcodeOutlined />}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>
              {isTakeaway ? '🛍️ Takeaway — eMenu QR' : `${isRoom ? '🛏️' : '🍽️'} ${table.name} — eMenu QR`}
            </div>
            <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
              {isTakeaway
                ? 'Customers scan to order Takeaway & pick up at the counter'
                : `Scan with any phone camera to open eMenu directly for this ${isRoom ? 'room' : 'table'}`}
            </div>
          </div>
        </div>
      </div>

      {/* Store eMenu OFF warning + 1-click enable */}
      {!isBranchEmenuOn && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12, borderRadius: 12 }}
          message={<span style={{ fontWeight: 800, fontSize: 12 }}>eMenu is currently OFF for {effectiveStoreName}</span>}
          description={
            <div style={{ fontSize: 11.5, marginTop: 2 }}>
              Turn on eMenu for this store (or switch to an eMenu store) so customers scanning this QR can view the menu.
              {billerId && (
                <div style={{ marginTop: 6 }}>
                  <Button
                    size="small"
                    type="primary"
                    icon={<CheckCircleOutlined />}
                    loading={enablingEmenu}
                    onClick={handleEnableStoreEmenu}
                    style={{ borderRadius: 7, background: '#059669', borderColor: '#059669', fontWeight: 700 }}
                  >
                    Enable eMenu for {effectiveStoreName}
                  </Button>
                </div>
              )}
            </div>
          }
        />
      )}

      {/* Dine-In vs Takeaway Mode Switcher (when opened from a real table) */}
      {!baseIsTakeaway && (
        <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'center' }}>
          <Radio.Group
            value={effectiveMode}
            onChange={(e) => setQrModeOverride(e.target.value)}
            optionType="button"
            buttonStyle="solid"
            size="small"
            style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr' }}
          >
            <Radio.Button value="dine-in" style={{ textAlign: 'center', fontWeight: 700 }}>
              🍽️ Dine-In ({table.name})
            </Radio.Button>
            <Radio.Button value="takeaway" style={{ textAlign: 'center', fontWeight: 700 }}>
              🛍️ Takeaway QR
            </Radio.Button>
          </Radio.Group>
        </div>
      )}

      {/* Live Table / Takeaway Stand Card Preview */}
      <div
        style={{
          borderRadius: 16,
          overflow: 'hidden',
          border: '1.5px solid #e2e8f0',
          background: '#ffffff',
          boxShadow: '0 8px 24px rgba(15, 23, 42, 0.06)',
        }}
      >
        <div
          style={{
            background: `linear-gradient(135deg, ${accentColor} 0%, #0f172a 100%)`,
            padding: '14px 16px',
            color: '#ffffff',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: 15, fontWeight: 900, letterSpacing: '-0.2px' }}>
            {effectiveStoreName}
          </div>
          <div style={{ fontSize: 11, opacity: 0.88, marginTop: 2 }}>
            {isTakeaway ? 'Fast Self-Order Takeaway & Counter Pickup' : 'Scan QR Code to Browse Menu & Order'}
          </div>
        </div>

        <div style={{ padding: isPhone ? '14px 12px' : '16px 18px', textAlign: 'center' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '5px 14px',
              borderRadius: 999,
              background: isTakeaway ? '#fff7ed' : '#f1f5f9',
              border: `1px solid ${isTakeaway ? '#fdba74' : '#cbd5e1'}`,
              marginBottom: 14,
              flexWrap: 'wrap',
              justifyContent: 'center',
            }}
          >
            <span style={{ fontSize: 14, fontWeight: 900, color: isTakeaway ? '#9a3412' : '#0f172a' }}>
              {isTakeaway ? '🛍️ Takeaway / Pickup' : `${isRoom ? '🛏️' : '🍽️'} ${table.name}`}
            </span>
            {!isTakeaway && table.floor_name && (
              <Tag color="blue" style={{ margin: 0, borderRadius: 999, fontWeight: 700, fontSize: 11 }}>
                {table.floor_name}
              </Tag>
            )}
            {isTakeaway ? (
              <Tag color="orange" style={{ margin: 0, borderRadius: 999, fontWeight: 700, fontSize: 11 }}>
                Self-Order
              </Tag>
            ) : (
              <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 700 }}>
                {table.seats || table.effective_seats || 4} seats
              </span>
            )}
          </div>

          {/* High-Contrast Scannable QR Box */}
          <div
            ref={qrContainerRef}
            style={{
              display: 'inline-flex',
              padding: 14,
              borderRadius: 16,
              background: '#ffffff',
              border: '2px solid #e2e8f0',
              boxShadow: '0 4px 12px rgba(15, 23, 42, 0.05)',
            }}
          >
            <QRCode
              value={qrUrl}
              size={isPhone ? 184 : 216}
              color="#0f172a"
              bgColor="#ffffff"
              errorLevel="H"
              bordered={false}
            />
          </div>

          <div style={{ fontSize: 11.5, fontWeight: 800, color: '#0f172a', marginTop: 10 }}>
            {isTakeaway ? 'SCAN FOR TAKEAWAY DIGITAL eMENU' : 'SCAN TO OPEN DIGITAL eMENU'}
          </div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
            {isTakeaway
              ? 'Orders open in Takeaway mode & send directly to POS / Kitchen'
              : <>Orders placed from this QR link directly to <b>{table.name}</b></>}
          </div>
        </div>
      </div>

      {/* URL Preview + Host Override for Local / LAN Testing */}
      <div
        style={{
          marginTop: 12,
          padding: '9px 11px',
          borderRadius: 10,
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 4 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: '#475569', display: 'flex', alignItems: 'center', gap: 5 }}>
            <LinkOutlined /> Scannable eMenu Link
          </span>
          <button
            type="button"
            onClick={() => setShowHostEditor((prev) => !prev)}
            style={{
              background: 'transparent',
              border: 'none',
              padding: 0,
              cursor: 'pointer',
              fontSize: 11,
              fontWeight: 700,
              color: primaryColor,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <GlobalOutlined />
            {showHostEditor ? 'Hide Host' : 'Change Host / LAN IP'}
          </button>
        </div>

        <div
          style={{
            fontSize: 11.5,
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            color: '#0f172a',
            wordBreak: 'break-all',
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 7,
            padding: '5px 8px',
          }}
        >
          {qrUrl}
        </div>

        {(showHostEditor || isLocalhost) && (
          <div style={{ marginTop: 8 }}>
            {isLocalhost && !showHostEditor && (
              <div style={{ fontSize: 11, color: '#b45309', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 7, padding: '5px 8px' }}>
                Tip: Phones cannot scan <b>localhost</b>. Click <b>Change Host / LAN IP</b> to set your Wi-Fi IP (e.g. <code>http://192.168.1.x:3000</code>) or domain.
              </div>
            )}
            {showHostEditor && (
              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                <Input
                  size="small"
                  prefix={<GlobalOutlined style={{ color: '#94a3b8' }} />}
                  value={baseUrl}
                  onChange={(e) => handleBaseUrlChange(e.target.value)}
                  placeholder="https://yourdomain.com or http://192.168.1.10:3000"
                  style={{ borderRadius: 7 }}
                />
                <Tooltip title="Reset to current browser origin">
                  <Button size="small" icon={<ReloadOutlined />} onClick={handleResetHost} />
                </Tooltip>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 14 }}>
        <Button
          icon={copied ? <CheckOutlined /> : <CopyOutlined />}
          onClick={handleCopyLink}
          style={{ borderRadius: 10, fontWeight: 700, height: 36 }}
        >
          {copied ? 'Copied!' : 'Copy Link'}
        </Button>
        <Button
          icon={<ExportOutlined />}
          onClick={() => window.open(qrUrl, '_blank')}
          style={{ borderRadius: 10, fontWeight: 700, height: 36 }}
        >
          Open eMenu
        </Button>
        <Button
          icon={<PrinterOutlined />}
          onClick={() => handlePrintQr('thermal')}
          style={{ borderRadius: 10, fontWeight: 700, height: 36 }}
        >
          Print 80mm Slip
        </Button>
        <Button
          icon={<DownloadOutlined />}
          onClick={handleDownloadStandPng}
          style={{ borderRadius: 10, fontWeight: 700, height: 36 }}
        >
          Save PNG Card
        </Button>
      </div>

      <Button
        type="primary"
        block
        size="large"
        icon={<PrinterOutlined />}
        onClick={() => handlePrintQr('stand')}
        style={{
          marginTop: 8,
          borderRadius: 10,
          fontWeight: 800,
          background: accentColor,
          borderColor: accentColor,
        }}
      >
        {isTakeaway ? 'Print Takeaway QR Stand Card' : 'Print Table Stand QR Card'}
      </Button>
    </Modal>
  );
}

/**
 * Batch "All Tables + Takeaway QR Sheet" Modal
 * Displays a scannable QR card for every table/room (plus Takeaway) and prints a clean multi-card A4 sheet.
 */
export function PosAllTablesQrModal({
  visible,
  onClose,
  tables = [],
  floors = [],
  storeSlug = '',
  storeName = '',
  billerId = null,
  isBranchEmenuOn = true,
  onStoreEmenuEnabled = null,
  primaryColor = '#2F6FED',
  onSelectSingleQr = null,
  isPhone = false,
}) {
  const gridRef = useRef(null);
  const [baseUrl, setBaseUrl] = useState(() => getStoredQrBaseUrl());
  const [floorFilter, setFloorFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [includeTakeawayCard, setIncludeTakeawayCard] = useState(true);
  const [enablingEmenu, setEnablingEmenu] = useState(false);

  const effectiveStoreName = storeName || 'Aura eMenu';

  const visibleTables = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = (tables || []).filter((tbl) => {
      const matchFloor =
        floorFilter === 'all' ||
        String(tbl.floor) === String(floorFilter) ||
        String(tbl.floor_name || '').toLowerCase() === String(floorFilter).toLowerCase();
      const matchSearch =
        !q ||
        String(tbl.name || '').toLowerCase().includes(q) ||
        String(tbl.floor_name || '').toLowerCase().includes(q);
      return matchFloor && matchSearch;
    });

    if (includeTakeawayCard && (!q || 'takeaway pickup counter'.includes(q))) {
      return [
        {
          id: 'takeaway-counter',
          name: 'Takeaway / Pickup',
          floor_name: 'Counter Self-Order',
          type: 'takeaway',
          isTakeaway: true,
        },
        ...filtered,
      ];
    }
    return filtered;
  }, [tables, floorFilter, search, includeTakeawayCard]);

  const handleBaseUrlChange = (val) => {
    setBaseUrl(val);
    setStoredQrBaseUrl(val);
  };

  const handleEnableStoreEmenu = async () => {
    if (!billerId) return;
    setEnablingEmenu(true);
    try {
      const res = await axios.patch(`/api/shops/${billerId}/emenu`, { emenu_enabled: true });
      if (res.data?.success !== false) {
        message.success(`eMenu enabled for ${effectiveStoreName}!`);
        if (onStoreEmenuEnabled) onStoreEmenuEnabled(billerId);
      } else {
        message.error(res.data?.message || 'Unable to enable eMenu');
      }
    } catch (err) {
      message.error(err?.response?.data?.message || 'Admin/Owner permission required');
    } finally {
      setEnablingEmenu(false);
    }
  };

  const handlePrintAllSheet = () => {
    if (!gridRef.current || visibleTables.length === 0) {
      message.warning('No QR cards available to print');
      return;
    }

    const cardsHtml = visibleTables
      .map((tbl) => {
        const holder = gridRef.current.querySelector(`[data-table-qr-id="${tbl.id}"] canvas`);
        const qrPng = holder ? holder.toDataURL('image/png') : '';
        const isTakeaway = isTakeawaySpace(tbl);
        const isRoom = !isTakeaway && isRoomSpace(tbl);
        const url = buildTableEmenuUrl({
          baseUrl,
          storeSlug,
          table: tbl,
          mode: isTakeaway ? 'takeaway' : 'dine-in',
        });
        const cardHeadColor = isTakeaway ? '#ea580c' : primaryColor;
        return `
          <div class="qr-card">
            <div class="qr-card-head" style="background: linear-gradient(135deg, ${escapeHtml(cardHeadColor)} 0%, #0f172a 100%);">
              <div class="store-name">${escapeHtml(effectiveStoreName)}</div>
              <div class="store-sub">${isTakeaway ? 'SCAN FOR TAKEAWAY eMENU' : 'SCAN TO OPEN eMENU'}</div>
            </div>
            <div class="qr-card-body">
              <div class="tbl-badge">${
                isTakeaway
                  ? 'TAKEAWAY / PICKUP'
                  : `${isRoom ? 'ROOM' : 'TABLE'}: ${escapeHtml(tbl.name)}`
              }</div>
              <div class="tbl-meta">${
                isTakeaway
                  ? 'Order from phone • Pick up at counter'
                  : `${escapeHtml(tbl.floor_name || 'Main Area')} • ${tbl.seats || tbl.effective_seats || 4} Seats`
              }</div>
              <div class="qr-box">
                ${qrPng ? `<img src="${qrPng}" alt="${escapeHtml(tbl.name)}" />` : ''}
              </div>
              <div class="cta">${isTakeaway ? 'Scan to Order Takeaway' : 'Scan with Phone Camera to Order'}</div>
              <div class="url">${escapeHtml(url)}</div>
            </div>
          </div>
        `;
      })
      .join('');

    const printWin = window.open('', '_blank', 'width=960,height=920');
    if (!printWin) {
      message.warning('Please allow pop-ups to print the QR sheet');
      return;
    }

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(effectiveStoreName)} — All Table & Takeaway eMenu QR Codes</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 14px; font-family: "Segoe UI", Roboto, Arial, sans-serif; background: #f8fafc; color: #0f172a; }
    .toolbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; padding: 10px 14px; background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
    .qr-card { background: #fff; border: 1.5px dashed #94a3b8; border-radius: 14px; overflow: hidden; break-inside: avoid; page-break-inside: avoid; }
    .qr-card-head { color: #fff; padding: 10px 12px; text-align: center; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .store-name { font-size: 14px; font-weight: 900; }
    .store-sub { font-size: 10px; opacity: 0.9; margin-top: 2px; letter-spacing: 0.6px; font-weight: 700; }
    .qr-card-body { padding: 12px 10px 10px; text-align: center; }
    .tbl-badge { display: inline-block; padding: 3px 12px; border-radius: 999px; background: #f1f5f9; border: 1px solid #cbd5e1; font-size: 14px; font-weight: 900; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .tbl-meta { font-size: 10.5px; color: #64748b; margin-top: 4px; font-weight: 600; }
    .qr-box { margin: 10px auto 8px; width: 146px; height: 146px; padding: 6px; border: 1px solid #e2e8f0; border-radius: 10px; background: #fff; }
    .qr-box img { width: 100%; height: 100%; display: block; }
    .cta { font-size: 11px; font-weight: 800; color: #0f172a; }
    .url { font-size: 8px; color: #64748b; word-break: break-all; margin-top: 4px; }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div><strong>${escapeHtml(effectiveStoreName)}</strong> — ${visibleTables.length} eMenu QR Cards</div>
    <button onclick="window.print()" style="padding:7px 14px;border-radius:8px;border:none;background:${escapeHtml(primaryColor)};color:#fff;font-weight:700;cursor:pointer;">Print Now</button>
  </div>
  <div class="grid">${cardsHtml}</div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
</body>
</html>`;

    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
  };

  return (
    <Modal
      open={visible}
      onCancel={onClose}
      afterOpenChange={(open) => {
        if (open) {
          setBaseUrl(getStoredQrBaseUrl());
        }
      }}
      footer={null}
      centered
      destroyOnClose
      width="min(1020px, 96vw)"
      className="pos-modal pos-responsive-modal"
      styles={{
        content: { background: '#ffffff', borderRadius: 20, overflow: 'hidden', padding: 0 },
        body: { padding: isPhone ? '12px' : '18px 22px 20px', background: '#f8fafc' },
      }}
      title={null}
    >
      {/* Header */}
      <div className="pos-modal-header" style={{ marginBottom: 12, paddingRight: 28 }}>
        <div className="pos-modal-header-main">
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              background: `${primaryColor}16`,
              border: `1px solid ${primaryColor}35`,
              color: primaryColor,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 18,
              flexShrink: 0,
            }}
          >
            <QrcodeOutlined />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 'clamp(14px, 1.3vw, 17px)', fontWeight: 900, color: '#0f172a' }}>
              All Table &amp; Takeaway eMenu QR Codes ({visibleTables.length})
            </div>
            <div style={{ fontSize: 11.5, color: '#64748b' }}>
              Unique QR code for each table, room &amp; takeaway counter in <b>{effectiveStoreName}</b>
            </div>
          </div>
        </div>

        <div className="pos-modal-header-actions">
          <Button
            type="primary"
            icon={<PrinterOutlined />}
            onClick={handlePrintAllSheet}
            disabled={visibleTables.length === 0}
            style={{
              borderRadius: 9,
              fontWeight: 800,
              background: primaryColor,
              borderColor: primaryColor,
            }}
          >
            Print All ({visibleTables.length})
          </Button>
        </div>
      </div>

      {!isBranchEmenuOn && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 10, borderRadius: 12 }}
          message={
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700 }}>
                eMenu is currently OFF for <b>{effectiveStoreName}</b>. Enable it so scanned QRs open the menu live.
              </span>
              {billerId && (
                <Button
                  size="small"
                  type="primary"
                  loading={enablingEmenu}
                  onClick={handleEnableStoreEmenu}
                  style={{ borderRadius: 7, background: '#059669', borderColor: '#059669', fontWeight: 700 }}
                >
                  Enable eMenu Now
                </Button>
              )}
            </div>
          }
        />
      )}

      {/* Filters & Host Config */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isPhone ? '1fr' : '1fr 0.75fr 1.2fr auto',
          gap: 8,
          alignItems: 'center',
          background: '#ffffff',
          borderRadius: 12,
          border: '1px solid #e2e8f0',
          padding: 10,
          marginBottom: 12,
        }}
      >
        <Input
          placeholder="Search table or room..."
          prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          allowClear
          style={{ borderRadius: 8 }}
        />

        <Select
          value={floorFilter}
          onChange={setFloorFilter}
          style={{ width: '100%' }}
          options={[
            { value: 'all', label: `All Floors (${tables.length})` },
            ...floors.map((f) => ({ value: String(f.id), label: f.name })),
          ]}
        />

        <Input
          prefix={<GlobalOutlined style={{ color: '#94a3b8' }} />}
          value={baseUrl}
          onChange={(e) => handleBaseUrlChange(e.target.value)}
          placeholder="Base URL (e.g. http://192.168.1.x:3000)"
          style={{ borderRadius: 8 }}
        />

        <Checkbox
          checked={includeTakeawayCard}
          onChange={(e) => setIncludeTakeawayCard(e.target.checked)}
          style={{ fontWeight: 700, fontSize: 12, whiteSpace: 'nowrap' }}
        >
          🛍️ Takeaway QR
        </Checkbox>
      </div>

      {/* Responsive QR Cards Grid */}
      <div
        ref={gridRef}
        style={{
          maxHeight: 'min(60dvh, 540px)',
          overflowY: 'auto',
          paddingRight: 2,
        }}
      >
        {visibleTables.length === 0 ? (
          <div style={{ background: '#ffffff', borderRadius: 14, padding: '40px 0', border: '1px dashed #cbd5e1' }}>
            <Empty description="No matching tables found" />
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: isPhone ? 'repeat(auto-fill, minmax(150px, 1fr))' : 'repeat(auto-fill, minmax(195px, 1fr))',
              gap: 10,
            }}
          >
            {visibleTables.map((tbl) => {
              const isTakeaway = isTakeawaySpace(tbl);
              const isRoom = !isTakeaway && isRoomSpace(tbl);
              const url = buildTableEmenuUrl({
                baseUrl,
                storeSlug,
                table: tbl,
                mode: isTakeaway ? 'takeaway' : 'dine-in',
              });
              const cardAccent = isTakeaway ? '#ea580c' : primaryColor;
              return (
                <div
                  key={tbl.id}
                  data-table-qr-id={tbl.id}
                  style={{
                    background: isTakeaway ? '#fff7ed' : '#ffffff',
                    borderRadius: 14,
                    border: `1.5px solid ${isTakeaway ? '#fdba74' : '#e2e8f0'}`,
                    padding: '12px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 8,
                    boxShadow: '0 2px 6px rgba(15, 23, 42, 0.04)',
                  }}
                >
                  <div style={{ textAlign: 'center', width: '100%' }}>
                    <div
                      style={{
                        fontSize: 13.5,
                        fontWeight: 900,
                        color: isTakeaway ? '#9a3412' : '#0f172a',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {isTakeaway ? '🛍️ Takeaway / Pickup' : `${isRoom ? '🛏️' : '🍽️'} ${tbl.name}`}
                    </div>
                    <div style={{ fontSize: 10.5, color: '#64748b', fontWeight: 600 }}>
                      {isTakeaway
                        ? 'Counter Self-Order'
                        : `${tbl.floor_name || 'Main Area'} • ${tbl.seats || tbl.effective_seats || 4}p`}
                    </div>
                  </div>

                  <div
                    style={{
                      padding: 6,
                      borderRadius: 10,
                      background: '#ffffff',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    <QRCode
                      value={url}
                      size={isPhone ? 116 : 136}
                      color="#0f172a"
                      bgColor="#ffffff"
                      errorLevel="M"
                      bordered={false}
                    />
                  </div>

                  <div style={{ display: 'flex', gap: 5, width: '100%' }}>
                    {onSelectSingleQr && (
                      <Button
                        size="small"
                        type="primary"
                        onClick={() => onSelectSingleQr(tbl)}
                        style={{
                          flex: 1,
                          borderRadius: 7,
                          fontSize: 11,
                          fontWeight: 700,
                          background: cardAccent,
                          borderColor: cardAccent,
                        }}
                      >
                        Print / Save
                      </Button>
                    )}
                    <Tooltip title="Copy eMenu Link">
                      <Button
                        size="small"
                        icon={<CopyOutlined />}
                        onClick={() => {
                          navigator.clipboard.writeText(url);
                          message.success(`Copied ${tbl.name} QR link`);
                        }}
                        style={{ borderRadius: 7 }}
                      />
                    </Tooltip>
                    <Tooltip title="Open eMenu">
                      <Button
                        size="small"
                        icon={<ExportOutlined />}
                        onClick={() => window.open(url, '_blank')}
                        style={{ borderRadius: 7 }}
                      />
                    </Tooltip>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
