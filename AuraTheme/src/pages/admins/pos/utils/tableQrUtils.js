const QR_BASE_URL_STORAGE_KEY = 'aura_emenu_qr_base_url';

export const getDefaultQrBaseUrl = () => {
  if (typeof window === 'undefined') return 'https://aura-global.app';
  return window.location.origin;
};

export const getStoredQrBaseUrl = () => {
  try {
    const saved = localStorage.getItem(QR_BASE_URL_STORAGE_KEY);
    if (saved && saved.trim()) {
      return saved.trim().replace(/\/+$/, '');
    }
  } catch {
    return getDefaultQrBaseUrl();
  }
  return getDefaultQrBaseUrl();
};

export const setStoredQrBaseUrl = (val) => {
  try {
    const cleaned = String(val || '').trim().replace(/\/+$/, '');
    if (!cleaned || cleaned === getDefaultQrBaseUrl()) {
      localStorage.removeItem(QR_BASE_URL_STORAGE_KEY);
    } else {
      localStorage.setItem(QR_BASE_URL_STORAGE_KEY, cleaned);
    }
  } catch {
    // Ignore storage quota / privacy mode failures
  }
};

export const isRoomSpace = (tbl) => {
  const kind = String(tbl?.type || 'table').toLowerCase();
  return kind === 'room' || kind === 'bungalow' || kind === 'vip';
};

export const isTakeawaySpace = (tbl) => {
  const kind = String(tbl?.type || '').toLowerCase();
  return Boolean(tbl?.isTakeaway || kind === 'takeaway' || kind === 'pickup');
};

export const buildTableEmenuUrl = ({
  baseUrl = '',
  storeSlug = '',
  table = null,
  mode = '',
  includePos = false,
}) => {
  const origin = String(baseUrl || getDefaultQrBaseUrl()).trim().replace(/\/+$/, '');
  const slug = encodeURIComponent(storeSlug || 'sbc-store');
  const isTakeaway = mode === 'takeaway' || isTakeawaySpace(table);

  if (isTakeaway) {
    const params = new URLSearchParams();
    params.set('mode', 'takeaway');
    if (table?.name && table.name !== 'Takeaway / Pickup') {
      params.set('counter', table.name);
    }
    if (includePos) params.set('pos', '1');
    return `${origin}/menu/${slug}?${params.toString()}`;
  }

  if (!table) {
    return `${origin}/menu/${slug}${includePos ? '?pos=1' : ''}`;
  }
  const paramKey = isRoomSpace(table) ? 'room' : 'table';
  const params = new URLSearchParams();
  if (table.name) params.set(paramKey, table.name);
  if (table.id !== undefined && table.id !== null && table.id !== '') {
    params.set('tableId', String(table.id));
  }
  if (mode === 'dine-in') params.set('mode', 'dine-in');
  if (includePos) params.set('pos', '1');
  return `${origin}/menu/${slug}?${params.toString()}`;
};

export const escapeHtml = (str) =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const drawRoundedRect = (ctx, x, y, w, h, r) => {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
};

export const renderTableStandDataUrl = ({
  qrCanvas,
  storeName = 'Aura eMenu',
  tableName = 'Table 1',
  floorName = '',
  seats = 4,
  isRoom = false,
  isTakeaway = false,
  primaryColor = '#2F6FED',
}) => {
  if (!qrCanvas) return null;

  const cardWidth = 720;
  const cardHeight = 980;
  const offCanvas = document.createElement('canvas');
  offCanvas.width = cardWidth;
  offCanvas.height = cardHeight;
  const ctx = offCanvas.getContext('2d');

  // Background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cardWidth, cardHeight);

  // Header Banner
  const headerGrad = ctx.createLinearGradient(0, 0, cardWidth, 220);
  headerGrad.addColorStop(0, isTakeaway ? '#ea580c' : (primaryColor || '#2F6FED'));
  headerGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 0, cardWidth, 210);

  // Outer card frame
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, cardWidth - 4, cardHeight - 4);

  // Store Title
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px "Segoe UI", Roboto, sans-serif';
  ctx.fillText(String(storeName || 'Aura eMenu').slice(0, 32), cardWidth / 2, 74);

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '18px "Segoe UI", Roboto, sans-serif';
  ctx.fillText(
    isTakeaway ? 'Fast Self-Order Takeaway & Pickup' : 'Digital Menu & Instant Table Ordering',
    cardWidth / 2,
    114
  );

  // Pill Tag
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  drawRoundedRect(ctx, cardWidth / 2 - 185, 138, 370, 44, 22);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px "Segoe UI", Roboto, sans-serif';
  ctx.fillText(isTakeaway ? 'SCAN FOR TAKEAWAY eMENU' : 'SCAN QR TO OPEN eMENU', cardWidth / 2, 167);

  // Table / Takeaway Name Badge
  ctx.fillStyle = isTakeaway ? '#fff7ed' : '#f8fafc';
  drawRoundedRect(ctx, cardWidth / 2 - 220, 240, 440, 84, 16);
  ctx.fill();
  ctx.strokeStyle = isTakeaway ? '#fdba74' : '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = isTakeaway ? '#9a3412' : '#0f172a';
  ctx.font = 'bold 32px "Segoe UI", Roboto, sans-serif';
  ctx.fillText(
    isTakeaway
      ? 'TAKEAWAY / PICKUP'
      : `${isRoom ? 'ROOM' : 'TABLE'}: ${tableName}`.toUpperCase(),
    cardWidth / 2,
    286
  );

  ctx.fillStyle = '#64748b';
  ctx.font = '600 16px "Segoe UI", Roboto, sans-serif';
  const subMeta = isTakeaway
    ? 'Order from your phone • Pick up at counter'
    : [floorName || 'Main Area', seats ? `${seats} Seats` : ''].filter(Boolean).join('  •  ');
  ctx.fillText(subMeta, cardWidth / 2, 312);

  // QR Container (crisp white quiet zone)
  const qrDrawSize = 370;
  const qrX = (cardWidth - qrDrawSize) / 2;
  const qrY = 358;

  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, qrX - 20, qrY - 20, qrDrawSize + 40, qrDrawSize + 40, 20);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.drawImage(qrCanvas, qrX, qrY, qrDrawSize, qrDrawSize);

  // Instructions
  const stepY = 790;
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 24px "Segoe UI", Roboto, sans-serif';
  ctx.fillText('HOW TO ORDER', cardWidth / 2, stepY);

  ctx.fillStyle = '#475569';
  ctx.font = '18px "Segoe UI", Roboto, sans-serif';
  ctx.fillText('1. Open your phone camera & scan this QR code', cardWidth / 2, stepY + 36);
  ctx.fillText(
    isTakeaway
      ? '2. Browse menu items & place your takeaway order'
      : '2. Browse menu items & customize your order',
    cardWidth / 2,
    stepY + 68
  );
  ctx.fillText(
    isTakeaway
      ? '3. Collect your freshly prepared order at the counter!'
      : '3. Tap "Send Order" — served directly to your table!',
    cardWidth / 2,
    stepY + 100
  );

  // Footer
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 14px "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Powered by Aura eMenu • Contactless Ordering', cardWidth / 2, 946);

  return offCanvas.toDataURL('image/png');
};
