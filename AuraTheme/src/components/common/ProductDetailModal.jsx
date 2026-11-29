import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Modal,
  Row,
  Col,
  Tag,
  Space,
  Typography,
  Table,
  Tabs,
  Button,
  Divider,
  Spin,
  Empty,
  Alert,
  Tooltip,
  Badge,
  QRCode,
  Flex,
} from 'antd';
import {
  PrinterOutlined,
  EditOutlined,
  BarcodeOutlined,
  ShopOutlined,
  BankOutlined,
  ApartmentOutlined,
  CalendarOutlined,
  TeamOutlined,
  TagsOutlined,
  AppstoreOutlined,
  HistoryOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  DollarOutlined,
  InboxOutlined,
  GiftOutlined,
  FileTextOutlined,
  InfoCircleOutlined,
  PhoneOutlined,
  MailOutlined,
} from '@ant-design/icons';
import axios from 'axios';
import JsBarcode from 'jsbarcode';
import { formatCurrency } from '../../utils/uiTheme';
import { useAdminTheme } from '../../hooks/useAdminTheme';
import { useTranslation } from '../../contexts/LanguageContext';

const { Title, Text } = Typography;

const getAuthHeaders = () => {
  const token =
    localStorage.getItem('aura_admin_token') ||
    localStorage.getItem('admin_token') ||
    localStorage.getItem('token') ||
    localStorage.getItem('auth_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const normalizeImageUrl = (val) => {
  if (!val) return '/assets/uploads/no_image.png';
  if (val.startsWith('http') || val.startsWith('/') || val.startsWith('data:')) return val;
  return `/assets/uploads/${val}`;
};

const formatQty = (val) => {
  const n = Number(val || 0);
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n) ? n.toLocaleString() : n.toLocaleString(undefined, { maximumFractionDigits: 2 });
};

const formatDateShort = (val) => {
  if (!val || val === '0000-00-00') return '—';
  const str = String(val);
  return str.length >= 10 ? str.slice(0, 10) : str;
};

const stripHtml = (val = '') => String(val || '').replace(/<[^>]*>/g, '').trim();

/**
 * Reusable Barcode SVG renderer powered by JsBarcode (matches AURA_v1 barcode_symbology)
 */
const ProductBarcodeSvg = ({ code, symbology = 'CODE128', dark = false }) => {
  const svgRef = useRef(null);

  useEffect(() => {
    if (!svgRef.current || !code) return;
    const cleanCode = String(code).trim();
    if (!cleanCode) return;
    const fmtMap = {
      code128: 'CODE128',
      code39: 'CODE39',
      ean13: 'EAN13',
      ean8: 'EAN8',
      upca: 'UPC',
    };
    const requested = fmtMap[String(symbology || 'code128').toLowerCase()] || 'CODE128';
    try {
      JsBarcode(svgRef.current, cleanCode, {
        format: requested,
        width: 1.45,
        height: 38,
        displayValue: true,
        fontSize: 11,
        margin: 4,
        background: 'transparent',
        lineColor: dark ? '#f8fafc' : '#0f172a',
      });
    } catch {
      try {
        JsBarcode(svgRef.current, cleanCode, {
          format: 'CODE128',
          width: 1.45,
          height: 38,
          displayValue: true,
          fontSize: 11,
          margin: 4,
          background: 'transparent',
          lineColor: dark ? '#f8fafc' : '#0f172a',
        });
      } catch {
        // Fallback SVG remains empty; code text displays underneath
      }
    }
  }, [code, symbology, dark]);

  if (!code) {
    return (
      <Text code style={{ fontSize: 12 }}>
        N/A
      </Text>
    );
  }

  return <svg ref={svgRef} style={{ maxWidth: '100%', height: 52 }} />;
};

/**
 * Full AURA_v1-parity Product View Detail Modal.
 * Fetches complete product details on open:
 * - Store/Biller, Category/Subcategory, Brand, Pricing, Promotion, Tax
 * - Multi-Unit pricing (Retail, Wholesale, Bottle, Case, Box) + Price Groups
 * - Warehouse Stock Breakdown (with Warehouse Group, Store, Rack, Weight, Alert)
 * - Quantity by Expiry Date (with Expired / Expiring Soon badges)
 * - Suppliers (configured supplier1..5 + purchase history suppliers)
 * - Variants & Warehouse-Variant Quantities, Combo Items, Add-On Items, Gallery & Recent Stock Movements
 */
export default function ProductDetailModal({
  open,
  productId,
  initialProduct = null,
  onClose,
  onEdit,
  onPrintBarcode,
}) {
  const adminTheme = useAdminTheme();
  const { t } = useTranslation();

  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState(null);
  const [activeImage, setActiveImage] = useState('');
  const [activeTab, setActiveTab] = useState('overview');

  const resolvedId = productId || initialProduct?.id || null;

  useEffect(() => {
    if (!open || !resolvedId) return;
    let cancelled = false;

    const loadFullProduct = async () => {
      setLoading(true);
      setActiveTab('overview');
      setDetail(initialProduct || null);
      setActiveImage(normalizeImageUrl(initialProduct?.image));
      try {
        let fetched = null;
        try {
          const res = await axios.get(`/api/admin/products/${resolvedId}`, {
            headers: getAuthHeaders(),
          });
          fetched = res.data?.data || null;
        } catch {
          const res2 = await axios.get(`/api/admin/inventory/products/${resolvedId}`, {
            headers: getAuthHeaders(),
          });
          fetched = res2.data?.data || null;
        }
        if (!cancelled && fetched) {
          setDetail(fetched);
          setActiveImage(normalizeImageUrl(fetched.image));
        }
      } catch (err) {
        console.warn('[ProductDetailModal] Could not fetch full details, showing list snapshot:', err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    const timer = setTimeout(loadFullProduct, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, resolvedId, initialProduct]);

  const product = detail || initialProduct;

  const galleryImages = useMemo(() => {
    if (!product) return [];
    const list = [];
    const main = normalizeImageUrl(product.image);
    if (main) list.push(main);
    (product.gallery || []).forEach((img) => {
      const normalized = normalizeImageUrl(img);
      if (normalized && !list.includes(normalized)) list.push(normalized);
    });
    return list;
  }, [product]);

  const warehouseStocks = Array.isArray(product?.warehouse_stocks) ? product.warehouse_stocks : [];
  const unitPrices = useMemo(
    () => (Array.isArray(product?.unit_prices) ? product.unit_prices : []),
    [product]
  );
  const priceGroupPrices = Array.isArray(product?.price_group_prices) ? product.price_group_prices : [];
  const productExpiry = Array.isArray(product?.product_expiry) ? product.product_expiry : [];
  const suppliers = Array.isArray(product?.suppliers) ? product.suppliers : [];
  const variants = Array.isArray(product?.variants) ? product.variants : [];
  const variantWhStocks = Array.isArray(product?.variant_warehouse_stocks) ? product.variant_warehouse_stocks : [];
  const productOptions = Array.isArray(product?.product_options) ? product.product_options : [];
  const comboItems = Array.isArray(product?.combo_items) ? product.combo_items : [];
  const addonItems = Array.isArray(product?.addon_items) ? product.addon_items : [];
  const customFields = Array.isArray(product?.custom_fields) ? product.custom_fields : [];
  const recentMovements = Array.isArray(product?.recent_movements) ? product.recent_movements : [];

  const totalQty = Number(product?.quantity ?? product?.stockCount ?? 0);
  const alertQty = Number(product?.alertQuantity ?? product?.alert_quantity ?? 0);
  const isOversold = totalQty < 0;
  const isLowStock = alertQty > 0 && totalQty > 0 && totalQty <= alertQty;
  const isOutOfStock = totalQty <= 0;

  // Compute readable multi-unit stock breakdown (e.g. "4 Case + 4 Can")
  const stockUnitSummary = useMemo(() => {
    if (!unitPrices.length || totalQty <= 0) return null;
    const largest = unitPrices
      .filter((u) => !u.is_base_unit && Number(u.unit_qty) > 1)
      .sort((a, b) => Number(b.unit_qty) - Number(a.unit_qty))[0];
    if (!largest) return null;
    const factor = Number(largest.unit_qty);
    const whole = Math.floor(totalQty / factor);
    const rem = Number((totalQty - whole * factor).toFixed(2));
    const baseName = product?.unit_name || product?.unit_label || 'Unit';
    if (whole <= 0) return null;
    return rem > 0 ? `${whole} ${largest.name} + ${formatQty(rem)} ${baseName}` : `${whole} ${largest.name}`;
  }, [unitPrices, totalQty, product]);

  const sectionCardStyle = {
    borderRadius: 12,
    border: `1px solid ${adminTheme.border}`,
    background: adminTheme.cardMuted || (adminTheme.isDark ? 'rgba(15,23,42,0.45)' : '#f8fafc'),
    padding: '12px 14px',
  };

  const sectionTitleStyle = {
    fontSize: 13.5,
    fontWeight: 700,
    color: adminTheme.text,
    marginBottom: 10,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  };

  const specRow = (label, value) => (
    <div
      key={label}
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '6px 10px',
        borderBottom: `1px solid ${adminTheme.border}`,
        gap: 12,
        fontSize: 12.5,
      }}
    >
      <Text style={{ color: adminTheme.subtext, flexShrink: 0 }}>{label}</Text>
      <div style={{ color: adminTheme.text, fontWeight: 600, textAlign: 'right', wordBreak: 'break-word' }}>
        {value}
      </div>
    </div>
  );

  // Table columns: Multi-Unit Pricing
  const multiUnitColumns = [
    {
      title: t('unit_name', 'Unit / Package'),
      key: 'unit',
      render: (_, u) => (
        <Space size={6} wrap>
          <Text strong style={{ color: adminTheme.text }}>{u.name}</Text>
          {u.code && <Tag style={{ margin: 0, fontSize: 11 }}>{u.code}</Tag>}
          {u.is_base_unit && <Tag color="blue" style={{ margin: 0, fontSize: 10.5 }}>Base</Tag>}
          {u.product_code && u.product_code !== product?.code && (
            <Tag icon={<BarcodeOutlined />} color="default" style={{ margin: 0, fontSize: 10.5 }}>
              {u.product_code}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: t('conversion', 'Conversion'),
      dataIndex: 'operation_math',
      key: 'operation_math',
      width: 140,
      render: (val) => (
        <Tag color="geekblue" style={{ fontWeight: 600, fontSize: 11.5 }}>
          {val || '× 1'}
        </Tag>
      ),
    },
    {
      title: t('cost', 'Unit Cost'),
      dataIndex: 'cost',
      key: 'cost',
      align: 'right',
      width: 145,
      render: (val, u) => (
        <Space size={4}>
          <Text strong style={{ color: adminTheme.text }}>{formatCurrency(val || 0)}</Text>
          {u.is_default_purchase_unit && (
            <Tag color="purple" style={{ margin: 0, fontSize: 10 }}>Def Purchase</Tag>
          )}
        </Space>
      ),
    },
    {
      title: t('price', 'Selling Price'),
      dataIndex: 'price',
      key: 'price',
      align: 'right',
      width: 165,
      render: (val, u) => (
        <Space size={4}>
          <Text strong style={{ color: '#16a34a', fontSize: 13.5 }}>{formatCurrency(val || 0)}</Text>
          {u.is_default_sale_unit && (
            <Tag color="green" style={{ margin: 0, fontSize: 10 }}>Def Sale</Tag>
          )}
          {u.is_calculated_price && (
            <Tooltip title="Calculated automatically from Base Unit price × conversion factor">
              <Tag color="default" style={{ margin: 0, fontSize: 10 }}>Est.</Tag>
            </Tooltip>
          )}
        </Space>
      ),
    },
    {
      title: t('stock_equiv', 'Stock Equiv.'),
      dataIndex: 'equivalent_stock',
      key: 'equivalent_stock',
      align: 'right',
      width: 115,
      render: (val, u) => (
        <Text style={{ color: '#2563eb', fontWeight: 700 }}>
          {formatQty(val)} {u.code || u.name}
        </Text>
      ),
    },
    ...(priceGroupPrices.length > 0
      ? [
          {
            title: t('tier_prices', 'Price Groups / Tiers'),
            key: 'tiers',
            render: (_, u) => {
              const tiers = Array.isArray(u.price_groups) ? u.price_groups : [];
              if (tiers.length === 0) return <Text type="secondary">—</Text>;
              return (
                <Space size={4} wrap>
                  {tiers.map((tg) => (
                    <Tag key={tg.id} color="gold" style={{ margin: 0, fontSize: 11, fontWeight: 600 }}>
                      {tg.price_group_name}: {formatCurrency(tg.price)}
                      {tg.qty_from ? ` (${tg.qty_from}${tg.qty_to ? `-${tg.qty_to}` : '+'})` : ''}
                    </Tag>
                  ))}
                </Space>
              );
            },
          },
        ]
      : []),
  ];

  // Table columns: Warehouse Quantity Breakdown
  const warehouseColumns = [
    {
      title: t('warehouse_name', 'Warehouse / Group'),
      key: 'warehouse',
      render: (_, w) => (
        <div>
          <Space size={6} wrap>
            <Text strong style={{ color: adminTheme.text }}>{w.warehouse_name}</Text>
            {w.warehouse_code && <Tag style={{ margin: 0, fontSize: 10.5 }}>{w.warehouse_code}</Tag>}
            {w.parent_warehouse_name && (
              <Tag icon={<ApartmentOutlined />} color="purple" style={{ margin: 0, fontSize: 10.5 }}>
                {w.parent_warehouse_name}
              </Tag>
            )}
          </Space>
          {w.store_name && (
            <div style={{ fontSize: 11, color: adminTheme.subtext, marginTop: 2 }}>
              <ShopOutlined style={{ marginRight: 4 }} />
              {w.store_name}
            </div>
          )}
        </div>
      ),
    },
    {
      title: t('quantity', 'Quantity'),
      dataIndex: 'quantity',
      key: 'quantity',
      align: 'right',
      width: 120,
      render: (q, w) => (
        <Space size={4}>
          <Text
            strong
            style={{
              fontSize: 13.5,
              color: Number(q) <= 0 ? '#ef4444' : w.is_low_stock ? '#f59e0b' : '#2563eb',
            }}
          >
            {formatQty(q)}
          </Text>
          {w.is_low_stock && (
            <Tooltip title={`Low stock (Alert ≤ ${w.qty_alert})`}>
              <WarningOutlined style={{ color: '#f59e0b' }} />
            </Tooltip>
          )}
        </Space>
      ),
    },
    {
      title: t('rack_bin', 'Rack / Bin'),
      dataIndex: 'rack',
      key: 'rack',
      width: 110,
      render: (r) => (r ? <Tag color="cyan">{r}</Tag> : <Text type="secondary">—</Text>),
    },
    {
      title: t('weight', 'Weight'),
      dataIndex: 'weight',
      key: 'weight',
      align: 'right',
      width: 90,
      render: (w) => (Number(w) > 0 ? `${formatQty(w)}` : '—'),
    },
    {
      title: t('avg_cost', 'Avg Cost'),
      dataIndex: 'avg_cost',
      key: 'avg_cost',
      align: 'right',
      width: 110,
      render: (c) => formatCurrency(c || 0),
    },
    {
      title: t('stock_value', 'Stock Value'),
      dataIndex: 'stock_value',
      key: 'stock_value',
      align: 'right',
      width: 120,
      render: (v) => <Text strong style={{ color: '#16a34a' }}>{formatCurrency(v || 0)}</Text>,
    },
  ];

  // Table columns: Expiry Breakdown
  const expiryColumns = [
    {
      title: t('warehouse_name', 'Warehouse'),
      key: 'warehouse',
      render: (_, r) => (
        <Space size={6}>
          <Text strong style={{ color: adminTheme.text }}>{r.warehouse_name}</Text>
          {r.warehouse_code && <Tag style={{ margin: 0, fontSize: 10.5 }}>{r.warehouse_code}</Tag>}
        </Space>
      ),
    },
    {
      title: t('expiry_date', 'Expiry Date'),
      dataIndex: 'expiry',
      key: 'expiry',
      width: 140,
      render: (d) => <Text strong>{formatDateShort(d)}</Text>,
    },
    {
      title: t('status', 'Expiry Status'),
      key: 'status',
      width: 170,
      render: (_, r) => {
        if (r.status === 'expired') {
          return (
            <Tag color="red" icon={<WarningOutlined />}>
              Expired ({Math.abs(r.days_until_expiry || 0)}d ago)
            </Tag>
          );
        }
        if (r.status === 'expiring_soon') {
          return (
            <Tag color="orange" icon={<CalendarOutlined />}>
              In {r.days_until_expiry}d
            </Tag>
          );
        }
        return (
          <Tag color="green" icon={<CheckCircleOutlined />}>
            Valid ({r.days_until_expiry}d left)
          </Tag>
        );
      },
    },
    {
      title: t('quantity', 'Quantity'),
      dataIndex: 'quantity',
      key: 'quantity',
      align: 'right',
      width: 110,
      render: (q) => <Text strong style={{ color: '#2563eb' }}>{formatQty(q)}</Text>,
    },
  ];

  // Table columns: Suppliers
  const supplierColumns = [
    {
      title: t('supplier', 'Supplier'),
      key: 'name',
      render: (_, s) => (
        <div>
          <Space size={6}>
            <Text strong style={{ color: adminTheme.text }}>{s.name}</Text>
            <Tag color={s.source === 'configured' ? 'blue' : 'cyan'} style={{ margin: 0, fontSize: 10.5 }}>
              {s.source === 'configured' ? `Supplier #${s.slot}` : 'Purchase History'}
            </Tag>
          </Space>
          {(s.phone || s.email) && (
            <div style={{ fontSize: 11, color: adminTheme.subtext, marginTop: 2 }}>
              {s.phone && (
                <span style={{ marginRight: 10 }}>
                  <PhoneOutlined style={{ marginRight: 3 }} />
                  {s.phone}
                </span>
              )}
              {s.email && (
                <span>
                  <MailOutlined style={{ marginRight: 3 }} />
                  {s.email}
                </span>
              )}
            </div>
          )}
        </div>
      ),
    },
    {
      title: t('part_no', 'Supplier Part No'),
      dataIndex: 'part_no',
      key: 'part_no',
      width: 140,
      render: (pno) => (pno ? <Tag>{pno}</Tag> : <Text type="secondary">—</Text>),
    },
    {
      title: t('supply_price', 'Supply / Avg Cost'),
      dataIndex: 'price',
      key: 'price',
      align: 'right',
      width: 140,
      render: (p) => (p !== null && p !== undefined ? <Text strong>{formatCurrency(p)}</Text> : '—'),
    },
    {
      title: t('last_purchase', 'Last Purchase / Qty'),
      key: 'last',
      align: 'right',
      width: 165,
      render: (_, s) =>
        s.last_purchase_date ? (
          <div style={{ fontSize: 11.5 }}>
            <div>{formatDateShort(s.last_purchase_date)}</div>
            <Text type="secondary">Qty: {formatQty(s.total_purchased_qty)}</Text>
          </div>
        ) : (
          <Text type="secondary">Assigned</Text>
        ),
    },
  ];

  const hasPromo =
    Boolean(Number(product?.promotion)) &&
    product?.promo_price !== null &&
    product?.promo_price !== undefined &&
    Number(product?.promo_price) > 0;

  return (
    <Modal
      className="aura-admin-product-detail-modal"
      open={open}
      onCancel={onClose}
      width={1020}
      destroyOnHidden
      styles={{
        body: {
          maxHeight: '78vh',
          overflowY: 'auto',
          padding: '16px 20px',
        },
      }}
      title={
        product ? (
          <Flex justify="space-between" align="center" wrap="wrap" gap={8} style={{ paddingRight: 28 }}>
            <Space size={8} wrap>
              <AppstoreOutlined style={{ color: '#2563eb', fontSize: 18 }} />
              <span style={{ fontWeight: 700, fontSize: 16, color: adminTheme.text }}>
                {product.name}
              </span>
              {product.second_name && (
                <Text style={{ color: adminTheme.subtext, fontSize: 13 }}>
                  ({product.second_name})
                </Text>
              )}
              <Tag color="geekblue" style={{ fontWeight: 700 }}>
                {product.code}
              </Tag>
              {product.store_name && (
                <Tag icon={<ShopOutlined />} color="purple">
                  {product.store_name}
                </Tag>
              )}
            </Space>
            <Space size={6}>
              <Tag color={isOversold ? 'red' : isOutOfStock ? 'volcano' : isLowStock ? 'orange' : 'green'} style={{ fontWeight: 700 }}>
                {isOversold ? `Oversold (${formatQty(totalQty)})` : isOutOfStock ? 'Out of Stock' : isLowStock ? 'Low Stock' : 'In Stock'}
              </Tag>
              <Button size="small" icon={<PrinterOutlined />} onClick={() => window.print()}>
                {t('print', 'Print')}
              </Button>
            </Space>
          </Flex>
        ) : (
          t('product_details', 'Product Details')
        )
      }
      footer={
        <Flex justify="space-between" align="center" wrap="wrap" gap={8}>
          <Space size={8} wrap>
            <Button icon={<PrinterOutlined />} onClick={() => window.print()}>
              {t('print_details', 'Print Details')}
            </Button>
            {onPrintBarcode && product && (
              <Button
                icon={<BarcodeOutlined />}
                onClick={() => {
                  onClose?.();
                  onPrintBarcode(product);
                }}
              >
                {t('print_barcode_label', 'Print Barcode Label')}
              </Button>
            )}
          </Space>
          <Space size={8}>
            {onEdit && product && (
              <Button
                type="primary"
                icon={<EditOutlined />}
                onClick={() => {
                  onClose?.();
                  onEdit(product);
                }}
              >
                {t('edit_product', 'Edit Product')}
              </Button>
            )}
            <Button onClick={onClose}>{t('close', 'Close')}</Button>
          </Space>
        </Flex>
      }
    >
      {!product && loading ? (
        <div style={{ padding: 60, textAlign: 'center' }}>
          <Spin size="large" tip="Loading product details..." />
        </div>
      ) : !product ? (
        <Empty description="No product selected" />
      ) : (
        <Spin spinning={loading} tip="Syncing live warehouse, unit & expiry details...">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* TOP SECTION: Gallery + Barcode/QR on Left | Pricing KPIs + Specs Table on Right */}
            <Row gutter={[20, 16]}>
              {/* Left Column: Image + Gallery + Barcode & QR */}
              <Col xs={24} md={9}>
                <div
                  style={{
                    width: '100%',
                    aspectRatio: '4 / 3',
                    borderRadius: 12,
                    overflow: 'hidden',
                    border: `1px solid ${adminTheme.border}`,
                    background: adminTheme.isDark ? '#0f172a' : '#f8fafc',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <img
                    src={activeImage || normalizeImageUrl(product.image)}
                    alt={product.name}
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = '/assets/uploads/no_image.png';
                    }}
                  />
                </div>

                {/* Multi-Image Thumbnails */}
                {galleryImages.length > 1 && (
                  <Space size={8} wrap style={{ marginTop: 10 }}>
                    {galleryImages.map((img, i) => (
                      <div
                        key={i}
                        onClick={() => setActiveImage(img)}
                        style={{
                          width: 52,
                          height: 52,
                          borderRadius: 8,
                          overflow: 'hidden',
                          cursor: 'pointer',
                          border:
                            activeImage === img
                              ? '2px solid #2563eb'
                              : `1px solid ${adminTheme.border}`,
                          padding: 2,
                        }}
                      >
                        <img
                          src={img}
                          alt={`Photo ${i + 1}`}
                          style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 5 }}
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = '/assets/uploads/no_image.png';
                          }}
                        />
                      </div>
                    ))}
                  </Space>
                )}

                {/* Barcode + Scannable QR Code Card (AURA_v1 parity) */}
                <div style={{ ...sectionCardStyle, marginTop: 12 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: adminTheme.subtext, marginBottom: 8, textTransform: 'uppercase' }}>
                    <BarcodeOutlined style={{ marginRight: 5 }} />
                    Barcode &amp; QR Code
                  </div>
                  <Flex align="center" justify="space-between" gap={10} wrap="wrap">
                    <div style={{ flex: 1, minWidth: 140, overflow: 'hidden' }}>
                      <ProductBarcodeSvg
                        code={product.barcode || product.code}
                        symbology={product.barcode_symbology || product.barcode_type}
                        dark={adminTheme.isDark}
                      />
                    </div>
                    <div
                      style={{
                        background: adminTheme.isDark ? 'rgba(15, 23, 42, 0.72)' : '#ffffff',
                        padding: 4,
                        borderRadius: 8,
                        border: `1px solid ${adminTheme.border}`,
                        flexShrink: 0,
                      }}
                    >
                      <QRCode
                        value={String(product.code || product.id)}
                        size={62}
                        bordered={false}
                        color={adminTheme.isDark ? '#f8fafc' : '#0f172a'}
                        bgColor="transparent"
                      />
                    </div>
                  </Flex>
                </div>
              </Col>

              {/* Right Column: Price/Stock KPIs + Complete Specifications */}
              <Col xs={24} md={15}>
                {/* 3 KPI Summary Tiles */}
                <Row gutter={[10, 10]} style={{ marginBottom: 12 }}>
                  <Col xs={12} sm={8}>
                    <div style={{ ...sectionCardStyle, padding: '10px 12px', height: '100%' }}>
                      <Text style={{ fontSize: 11, color: adminTheme.subtext, display: 'block' }}>
                        {t('cost_price', 'COST PRICE')}
                      </Text>
                      <div style={{ fontSize: 18, fontWeight: 800, color: adminTheme.text, marginTop: 2 }}>
                        {formatCurrency(product.cost || 0)}
                      </div>
                      {Number(product.other_cost) > 0 && product.currency && product.currency !== 'USD' && (
                        <Text style={{ fontSize: 11, color: adminTheme.subtext }}>
                          {product.currency}: {Number(product.other_cost).toLocaleString()}
                        </Text>
                      )}
                    </div>
                  </Col>

                  <Col xs={12} sm={8}>
                    <div style={{ ...sectionCardStyle, padding: '10px 12px', height: '100%' }}>
                      <Text style={{ fontSize: 11, color: adminTheme.subtext, display: 'block' }}>
                        {t('selling_price', 'SELLING PRICE')}
                      </Text>
                      <div style={{ fontSize: 18, fontWeight: 900, color: '#16a34a', marginTop: 2 }}>
                        {formatCurrency(product.price || 0)}
                      </div>
                      {hasPromo && (
                        <Tag color="volcano" style={{ marginTop: 3, fontSize: 10.5, fontWeight: 700 }}>
                          Promo: {formatCurrency(product.promo_price)}
                          {product.end_date ? ` (→ ${formatDateShort(product.end_date)})` : ''}
                        </Tag>
                      )}
                      {Number(product.other_price) > 0 && product.currency && product.currency !== 'USD' && (
                        <Text style={{ fontSize: 11, color: adminTheme.subtext, display: 'block' }}>
                          {product.currency}: {Number(product.other_price).toLocaleString()}
                        </Text>
                      )}
                    </div>
                  </Col>

                  <Col xs={24} sm={8}>
                    <div style={{ ...sectionCardStyle, padding: '10px 12px', height: '100%' }}>
                      <Text style={{ fontSize: 11, color: adminTheme.subtext, display: 'block' }}>
                        {t('total_quantity', 'TOTAL STOCK QTY')}
                      </Text>
                      <div
                        style={{
                          fontSize: 18,
                          fontWeight: 900,
                          color: isOutOfStock ? '#ef4444' : isLowStock ? '#f59e0b' : '#2563eb',
                          marginTop: 2,
                        }}
                      >
                        {formatQty(totalQty)} {product.unit_name || product.unit_label || 'Unit'}
                      </div>
                      {stockUnitSummary && (
                        <Text style={{ fontSize: 11, color: '#0284c7', fontWeight: 600 }}>
                          ≈ {stockUnitSummary}
                        </Text>
                      )}
                    </div>
                  </Col>
                </Row>

                {/* Detailed Product Specifications Table (AURA_v1 dfTable style) */}
                <div
                  style={{
                    borderRadius: 12,
                    border: `1px solid ${adminTheme.border}`,
                    overflow: 'hidden',
                    background: adminTheme.card,
                  }}
                >
                  {specRow(
                    t('store_branch', 'Store / Shop'),
                    product.store_name ? (
                      <Tag icon={<ShopOutlined />} color="purple" style={{ margin: 0 }}>
                        {product.store_name}
                      </Tag>
                    ) : (
                      'All Stores / Global'
                    )
                  )}
                  {specRow(
                    t('type', 'Product Type'),
                    <Tag color="blue" style={{ margin: 0, textTransform: 'capitalize' }}>
                      {product.type || 'standard'}
                    </Tag>
                  )}
                  {specRow(
                    t('category', 'Category'),
                    <Space size={4}>
                      <Tag color="cyan" style={{ margin: 0 }}>
                        {product.category_name || product.category || 'Uncategorized'}
                      </Tag>
                      {product.subcategory_name && (
                        <Tag color="geekblue" style={{ margin: 0 }}>
                          / {product.subcategory_name}
                        </Tag>
                      )}
                    </Space>
                  )}
                  {product.brand_name && specRow(t('brand', 'Brand'), product.brand_name)}
                  {specRow(
                    t('unit', 'Base / Sale / Purchase Unit'),
                    <span>
                      {product.unit_name || product.unit_label || 'Unit'}
                      {product.unit_code ? ` (${product.unit_code})` : ''}
                      {product.sale_unit_name && product.sale_unit_name !== product.unit_name
                        ? ` · Sale: ${product.sale_unit_name}`
                        : ''}
                      {product.purchase_unit_name && product.purchase_unit_name !== product.unit_name
                        ? ` · Purchase: ${product.purchase_unit_name}`
                        : ''}
                    </span>
                  )}
                  {specRow(
                    t('currency_tax', 'Currency & Tax'),
                    <Space size={6}>
                      <Tag style={{ margin: 0 }}>{product.currency || 'USD'}</Tag>
                      {product.tax_rate_name ? (
                        <Tag color="default" style={{ margin: 0 }}>
                          {product.tax_rate_name} ({Number(product.tax_method) === 0 ? 'Inclusive' : 'Exclusive'})
                        </Tag>
                      ) : (
                        <Text type="secondary">No Tax</Text>
                      )}
                    </Space>
                  )}
                  {alertQty > 0 &&
                    specRow(
                      t('alert_quantity', 'Alert Quantity'),
                      <Tag color="orange" style={{ margin: 0 }}>
                        ≤ {formatQty(alertQty)} {product.unit_name || product.unit_label || ''}
                      </Tag>
                    )}
                  {Number(product.weight) > 0 && specRow(t('weight', 'Weight'), `${formatQty(product.weight)}`)}
                  {product.serial_no && specRow(t('serial_no', 'Serial No'), product.serial_no)}
                  {product.max_serial && specRow(t('max_serial', 'Max Serial'), product.max_serial)}
                  {product.project_name && specRow(t('project', 'Project'), product.project_name)}
                  {variants.length > 0 &&
                    specRow(
                      t('product_variants', 'Product Variants'),
                      <Space size={4} wrap style={{ justifyContent: 'flex-end' }}>
                        {variants.map((v) => (
                          <Tag key={v.id} color="blue" style={{ margin: 0 }}>
                            {v.name}
                          </Tag>
                        ))}
                      </Space>
                    )}
                  {productOptions.length > 0 &&
                    specRow(
                      t('product_options', 'Product Options'),
                      <Space size={4} wrap style={{ justifyContent: 'flex-end' }}>
                        {productOptions.map((o) => (
                          <Tag key={o.id} color="geekblue" style={{ margin: 0 }}>
                            {o.name}
                          </Tag>
                        ))}
                      </Space>
                    )}
                </div>
              </Col>
            </Row>

            {/* TABS: Full Breakdown (AURA_v1 style) vs Stock Movement History */}
            <Tabs
              activeKey={activeTab}
              onChange={setActiveTab}
              items={[
                {
                  key: 'overview',
                  label: (
                    <Space size={6}>
                      <InfoCircleOutlined />
                      <span>{t('full_breakdown', 'Full Details (Units, Stock, Expiry & Suppliers)')}</span>
                    </Space>
                  ),
                  children: (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                      {/* 1. MULTI-UNIT PRICING & WHOLESALE/RETAIL TIERS */}
                      <div style={sectionCardStyle}>
                        <div style={sectionTitleStyle}>
                          <Space size={8}>
                            <DollarOutlined style={{ color: '#16a34a' }} />
                            <span>
                              {t('multi_unit_pricing', 'Multi-Unit Pricing (តម្លៃតាមខ្នាត — លក់រាយ / លក់ដុំ / កេះ / ដប)')}
                            </span>
                          </Space>
                          <Badge
                            count={unitPrices.length}
                            showZero
                            style={{ backgroundColor: '#16a34a' }}
                          />
                        </div>
                        {unitPrices.length > 0 ? (
                          <Table
                            size="small"
                            rowKey={(r) => r.unit_id || r.id}
                            pagination={false}
                            dataSource={unitPrices}
                            columns={multiUnitColumns}
                            scroll={{ x: 650 }}
                          />
                        ) : (
                          <Alert
                            type="info"
                            showIcon
                            message={`Single base unit (${product.unit_name || product.unit_label || 'Unit'}): Cost ${formatCurrency(product.cost || 0)} · Selling Price ${formatCurrency(product.price || 0)}`}
                          />
                        )}

                        {/* Dedicated Price Groups / Wholesale Tier Table if configured */}
                        {priceGroupPrices.length > 0 && (
                          <div style={{ marginTop: 12 }}>
                            <Text strong style={{ fontSize: 12.5, display: 'block', marginBottom: 6, color: adminTheme.text }}>
                              <TagsOutlined style={{ marginRight: 6, color: '#d97706' }} />
                              Price Groups &amp; Wholesale Tiers ({priceGroupPrices.length})
                            </Text>
                            <Table
                              size="small"
                              rowKey="id"
                              pagination={false}
                              dataSource={priceGroupPrices}
                              columns={[
                                { title: 'Price Group', dataIndex: 'price_group_name', key: 'pg', render: (v) => <Tag color="gold">{v}</Tag> },
                                { title: 'Unit', key: 'unit', render: (_, r) => `${r.unit_name}${r.unit_code ? ` (${r.unit_code})` : ''}` },
                                {
                                  title: 'Qty Range',
                                  key: 'qty_range',
                                  render: (_, r) =>
                                    r.qty_from !== null || r.qty_to !== null
                                      ? `${r.qty_from ?? 1} – ${r.qty_to ?? '∞'}`
                                      : 'Any Qty',
                                },
                                {
                                  title: 'Tier Price',
                                  dataIndex: 'price',
                                  key: 'price',
                                  align: 'right',
                                  render: (p) => <Text strong style={{ color: '#16a34a' }}>{formatCurrency(p)}</Text>,
                                },
                              ]}
                            />
                          </div>
                        )}
                      </div>

                      {/* 2. WAREHOUSE QUANTITY BREAKDOWN */}
                      <div style={sectionCardStyle}>
                        <div style={sectionTitleStyle}>
                          <Space size={8}>
                            <BankOutlined style={{ color: '#2563eb' }} />
                            <span>{t('warehouse_quantity', 'Warehouse Stock Quantities (ចំនួនស្តុកតាមឃ្លាំង)')}</span>
                          </Space>
                          <Badge
                            count={warehouseStocks.length}
                            showZero
                            style={{ backgroundColor: '#2563eb' }}
                          />
                        </div>
                        {warehouseStocks.length > 0 ? (
                          <Table
                            size="small"
                            rowKey="warehouse_id"
                            pagination={false}
                            dataSource={warehouseStocks}
                            columns={warehouseColumns}
                            scroll={{ x: 640 }}
                            summary={(rows) => {
                              const sumQty = rows.reduce((acc, r) => acc + Number(r.quantity || 0), 0);
                              const sumVal = rows.reduce((acc, r) => acc + Number(r.stock_value || 0), 0);
                              return (
                                <Table.Summary.Row>
                                  <Table.Summary.Cell index={0}>
                                    <Text strong>Total Across {rows.length} Warehouse(s)</Text>
                                  </Table.Summary.Cell>
                                  <Table.Summary.Cell index={1} align="right">
                                    <Text strong style={{ color: '#2563eb' }}>{formatQty(sumQty)}</Text>
                                  </Table.Summary.Cell>
                                  <Table.Summary.Cell index={2} colSpan={3} />
                                  <Table.Summary.Cell index={5} align="right">
                                    <Text strong style={{ color: '#16a34a' }}>{formatCurrency(sumVal)}</Text>
                                  </Table.Summary.Cell>
                                </Table.Summary.Row>
                              );
                            }}
                          />
                        ) : (
                          <Empty
                            image={Empty.PRESENTED_IMAGE_SIMPLE}
                            description="No warehouse stock rows assigned yet"
                          />
                        )}
                      </div>

                      {/* 3. QUANTITY BY EXPIRY DATE (Shown when expiry batches exist) */}
                      {productExpiry.length > 0 && (
                        <div style={sectionCardStyle}>
                          <div style={sectionTitleStyle}>
                            <Space size={8}>
                              <CalendarOutlined style={{ color: '#ea580c' }} />
                              <span>{t('product_expiry', 'Quantity by Expiry Date (ចំនួនស្តុកតាមថ្ងៃផុតកំណត់)')}</span>
                            </Space>
                            <Badge count={productExpiry.length} style={{ backgroundColor: '#ea580c' }} />
                          </div>
                          <Table
                            size="small"
                            rowKey={(r, i) => `${r.warehouse_id}-${r.expiry}-${i}`}
                            pagination={false}
                            dataSource={productExpiry}
                            columns={expiryColumns}
                            scroll={{ x: 540 }}
                          />
                        </div>
                      )}

                      {/* 4. SUPPLIERS (Shown when configured or purchased from suppliers) */}
                      {suppliers.length > 0 && (
                        <div style={sectionCardStyle}>
                          <div style={sectionTitleStyle}>
                            <Space size={8}>
                              <TeamOutlined style={{ color: '#7c3aed' }} />
                              <span>{t('suppliers', 'Suppliers (អ្នកផ្គត់ផ្គង់)')}</span>
                            </Space>
                            <Badge count={suppliers.length} style={{ backgroundColor: '#7c3aed' }} />
                          </div>
                          <Table
                            size="small"
                            rowKey={(r, i) => `${r.source}-${r.id || r.slot || i}`}
                            pagination={false}
                            dataSource={suppliers}
                            columns={supplierColumns}
                            scroll={{ x: 580 }}
                          />
                        </div>
                      )}

                      {/* 5. VARIANTS & WAREHOUSE-VARIANT QUANTITIES */}
                      {(variants.length > 0 || variantWhStocks.length > 0) && (
                        <div style={sectionCardStyle}>
                          <div style={sectionTitleStyle}>
                            <Space size={8}>
                              <InboxOutlined style={{ color: '#0891b2' }} />
                              <span>{t('product_variants_quantity', 'Product Variants & Stock by Warehouse')}</span>
                            </Space>
                            <Badge count={variants.length} style={{ backgroundColor: '#0891b2' }} />
                          </div>
                          {variants.length > 0 && (
                            <Table
                              size="small"
                              rowKey="id"
                              pagination={false}
                              dataSource={variants}
                              scroll={{ x: 580 }}
                              columns={[
                                { title: 'Variant', dataIndex: 'name', key: 'name', render: (n) => <Text strong>{n}</Text> },
                                { title: 'SKU', dataIndex: 'sku', key: 'sku', render: (s) => (s ? <Tag color="geekblue">{s}</Tag> : '—') },
                                { title: 'Barcode', dataIndex: 'barcode', key: 'barcode', render: (b) => b || '—' },
                                { title: 'Cost', dataIndex: 'cost', key: 'cost', align: 'right', render: (c) => formatCurrency(c || 0) },
                                { title: 'Price', dataIndex: 'price', key: 'price', align: 'right', render: (p) => <Text strong style={{ color: '#16a34a' }}>{formatCurrency(p || 0)}</Text> },
                                { title: 'Total Qty', dataIndex: 'quantity', key: 'quantity', align: 'right', render: (q) => <Text strong style={{ color: '#2563eb' }}>{formatQty(q)}</Text> },
                              ]}
                            />
                          )}
                          {variantWhStocks.length > 0 && (
                            <div style={{ marginTop: 12 }}>
                              <Text strong style={{ fontSize: 12, display: 'block', marginBottom: 6, color: adminTheme.subtext }}>
                                Variant Stock Distribution by Warehouse
                              </Text>
                              <Table
                                size="small"
                                rowKey={(r, i) => `${r.variant_id}-${r.warehouse_id}-${i}`}
                                pagination={false}
                                dataSource={variantWhStocks}
                                columns={[
                                  { title: 'Warehouse', dataIndex: 'warehouse_name', key: 'wh' },
                                  { title: 'Variant', dataIndex: 'variant_name', key: 'var', render: (v) => <Tag color="blue">{v}</Tag> },
                                  { title: 'Rack', dataIndex: 'rack', key: 'rack', render: (r) => r || '—' },
                                  { title: 'Qty', dataIndex: 'quantity', key: 'qty', align: 'right', render: (q) => <Text strong>{formatQty(q)}</Text> },
                                  { title: 'Price', dataIndex: 'price', key: 'price', align: 'right', render: (p) => formatCurrency(p || 0) },
                                ]}
                              />
                            </div>
                          )}
                        </div>
                      )}

                      {/* 6. COMBO ITEMS & ADD-ON ITEMS */}
                      {comboItems.length > 0 && (
                        <div style={sectionCardStyle}>
                          <div style={sectionTitleStyle}>
                            <Space size={8}>
                              <GiftOutlined style={{ color: '#db2777' }} />
                              <span>{t('combo_items', 'Combo Bundle Items')}</span>
                            </Space>
                          </div>
                          <Table
                            size="small"
                            rowKey="id"
                            pagination={false}
                            dataSource={comboItems}
                            columns={[
                              { title: 'Item', key: 'name', render: (_, r) => `${r.name} (${r.code})` },
                              { title: 'Qty in Bundle', dataIndex: 'quantity', key: 'qty', align: 'right', render: (q) => formatQty(q) },
                              { title: 'Unit Price', dataIndex: 'unit_price', key: 'price', align: 'right', render: (p) => formatCurrency(p) },
                            ]}
                          />
                        </div>
                      )}

                      {addonItems.length > 0 && (
                        <div style={sectionCardStyle}>
                          <div style={sectionTitleStyle}>
                            <Space size={8}>
                              <GiftOutlined style={{ color: '#059669' }} />
                              <span>{t('addon_items', 'Add-On Items')}</span>
                            </Space>
                          </div>
                          <Table
                            size="small"
                            rowKey="id"
                            pagination={false}
                            dataSource={addonItems}
                            columns={[
                              { title: 'Add-On Product', key: 'name', render: (_, r) => `${r.name} (${r.code})` },
                              { title: 'Price', dataIndex: 'price', key: 'price', align: 'right', render: (p) => formatCurrency(p) },
                              { title: 'Description', dataIndex: 'description', key: 'desc' },
                            ]}
                          />
                        </div>
                      )}

                      {/* 7. CUSTOM FIELDS & PRODUCT / INVOICE DETAILS */}
                      {(customFields.length > 0 || stripHtml(product.details) || stripHtml(product.product_details)) && (
                        <Row gutter={[12, 12]}>
                          {customFields.length > 0 && (
                            <Col xs={24} md={10}>
                              <div style={sectionCardStyle}>
                                <div style={sectionTitleStyle}>
                                  <span>{t('custom_fields', 'Custom Fields')}</span>
                                </div>
                                {customFields.map((cf) => specRow(cf.label, cf.value))}
                              </div>
                            </Col>
                          )}
                          {(stripHtml(product.details) || stripHtml(product.product_details)) && (
                            <Col xs={24} md={customFields.length > 0 ? 14 : 24}>
                              <div style={sectionCardStyle}>
                                <div style={sectionTitleStyle}>
                                  <Space size={6}>
                                    <FileTextOutlined />
                                    <span>{t('product_notes', 'Product & Invoice Details')}</span>
                                  </Space>
                                </div>
                                {stripHtml(product.details) && (
                                  <div style={{ marginBottom: 8 }}>
                                    <Text strong style={{ fontSize: 12, color: '#16a34a', display: 'block' }}>
                                      Invoice Note:
                                    </Text>
                                    <Text style={{ fontSize: 12.5, color: adminTheme.text }}>
                                      {stripHtml(product.details)}
                                    </Text>
                                  </div>
                                )}
                                {stripHtml(product.product_details) && (
                                  <div>
                                    <Text strong style={{ fontSize: 12, color: '#2563eb', display: 'block' }}>
                                      Full Description:
                                    </Text>
                                    <Text style={{ fontSize: 12.5, color: adminTheme.text }}>
                                      {stripHtml(product.product_details)}
                                    </Text>
                                  </div>
                                )}
                              </div>
                            </Col>
                          )}
                        </Row>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'movements',
                  label: (
                    <Space size={6}>
                      <HistoryOutlined />
                      <span>{t('recent_movements', 'Stock Movements')}</span>
                      <Badge count={recentMovements.length} size="small" style={{ backgroundColor: '#64748b' }} />
                    </Space>
                  ),
                  children: recentMovements.length > 0 ? (
                    <Table
                      size="small"
                      rowKey="id"
                      pagination={false}
                      dataSource={recentMovements}
                      scroll={{ x: 640 }}
                      columns={[
                        { title: 'Date', dataIndex: 'date', key: 'date', width: 115, render: (d) => formatDateShort(d) },
                        { title: 'Reference', dataIndex: 'reference_no', key: 'ref', render: (r) => r || '—' },
                        {
                          title: 'Transaction',
                          dataIndex: 'transaction',
                          key: 'tx',
                          render: (tx) => <Tag color="blue">{tx || 'Movement'}</Tag>,
                        },
                        { title: 'Warehouse', dataIndex: 'warehouse_name', key: 'wh', render: (w) => w || '—' },
                        { title: 'Expiry', dataIndex: 'expiry', key: 'exp', render: (e) => (e ? <Tag color="orange">{e}</Tag> : '—') },
                        {
                          title: 'Qty',
                          dataIndex: 'quantity',
                          key: 'qty',
                          align: 'right',
                          render: (q) => (
                            <Text strong style={{ color: Number(q) >= 0 ? '#16a34a' : '#ef4444' }}>
                              {Number(q) > 0 ? `+${formatQty(q)}` : formatQty(q)}
                            </Text>
                          ),
                        },
                        {
                          title: 'Unit Cost',
                          dataIndex: 'real_unit_cost',
                          key: 'cost',
                          align: 'right',
                          render: (c) => formatCurrency(c || 0),
                        },
                      ]}
                    />
                  ) : (
                    <Empty description="No recent stock movements recorded for this product" />
                  ),
                },
              ]}
            />
          </div>
        </Spin>
      )}
    </Modal>
  );
}
