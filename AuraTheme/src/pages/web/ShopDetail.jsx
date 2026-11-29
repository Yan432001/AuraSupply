import React, { useMemo, useState, useEffect } from 'react';
import {
  Avatar,
  Button,
  Card,
  Col,
  Grid,
  Input,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
  notification,
  Spin,
} from 'antd';
import {
  ArrowLeftOutlined,
  CoffeeOutlined,
  SearchOutlined,
  SendOutlined,
  StarFilled,
  CheckCircleFilled,
  EnvironmentOutlined,
  ClockCircleOutlined,
  ShopOutlined,
  ShareAltOutlined,
  AppstoreOutlined,
  BarsOutlined,
  TableOutlined,
  ShoppingCartOutlined,
  EyeOutlined,
} from '@ant-design/icons';
import { useNavigate, useParams, Link } from 'react-router-dom';
import ProductQuickViewModal from '../../components/web/shared/ProductQuickViewModal';
import RetailProductCard from '../../components/web/shared/RetailProductCard';
import TelegramMiniAppModal from '../../components/web/shared/TelegramMiniAppModal';
import { fetchShopById, fetchProducts } from '../../utils/apiconfig';
import { mapShop, mapProduct, normalizeImageUrl } from '../../utils/dataMappers';
import { useCart } from '../../contexts/CartContext';
import { useWishlist } from '../../contexts/WishlistContext';
import { useTranslation } from '../../contexts/LanguageContext';
import { useAdminModules } from '../../contexts/AdminModulesContext';
import { animateAddToCart } from '../../utils/helpers';
import { publicTheme, formatCurrency, calculateTierPrice } from '../../utils/webTheme';

const { useBreakpoint } = Grid;
const { Paragraph, Text, Title } = Typography;

export default function ShopDetail() {
  const { t } = useTranslation();
  const { canShowWebsiteEmenu, canShowWebsiteTelegram } = useAdminModules();
  const screens = useBreakpoint();
  const navigate = useNavigate();
  const { shopId } = useParams();
  const { addToCart } = useCart();
  const { wishlist, toggleWishlist } = useWishlist();
  const [messageApi, contextHolder] = message.useMessage();
  const [notificationApi, notificationContextHolder] = notification.useNotification();
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('featured');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [viewMode, setViewMode] = useState('grid4');
  const [previewProduct, setPreviewProduct] = useState(null);
  const [telegramModal, setTelegramModal] = useState({ open: false, shop: null, product: null });
  const [shop, setShop] = useState(null);
  const [shopProducts, setShopProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    fetchShopById(shopId)
      .then((res) => {
        if (!isMounted) return;
        const rawShop = res?.data || res?.shop || res?.store || (res?.id ? res : null);
        if (rawShop && typeof rawShop === 'object') {
          const mapped = mapShop(rawShop);
          setShop(mapped);
          const storeBillerId = mapped.biller_id || mapped.id;
          return fetchProducts({ biller_id: storeBillerId, limit: 100 });
        }
        return null;
      })
      .then((pRes) => {
        if (!isMounted) return;
        const rawProds = pRes?.data || pRes?.products || (Array.isArray(pRes) ? pRes : []);
        if (Array.isArray(rawProds)) {
          const mapped = rawProds.map(mapProduct).filter(Boolean);
          const seen = new Set();
          const unique = mapped.filter(p => {
            if (!p || !p.id || seen.has(p.id)) return false;
            seen.add(p.id);
            return true;
          });
          setShopProducts(unique);
        }
        setLoading(false);
      })
      .catch((err) => {
        console.warn('Error fetching shop detail from API:', err);
        if (isMounted) setLoading(false);
      });

    return () => { isMounted = false; };
  }, [shopId]);

  const categories = useMemo(() => {
    const cats = Array.from(new Set(shopProducts.map((p) => p.category).filter(Boolean)));
    return ['all', ...cats];
  }, [shopProducts]);

  const filteredProducts = useMemo(() => {
    let list = [...shopProducts];
    const query = search.toLowerCase().trim();
    if (query) {
      list = list.filter(
        (product) =>
          product.name?.toLowerCase().includes(query) ||
          product.brand?.toLowerCase().includes(query) ||
          product.category?.toLowerCase().includes(query) ||
          product.code?.toLowerCase().includes(query)
      );
    }
    if (selectedCategory && selectedCategory !== 'all') {
      list = list.filter((product) => product.category === selectedCategory);
    }
    if (sortBy === 'price-low') {
      list.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    } else if (sortBy === 'price-high') {
      list.sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
    } else if (sortBy === 'rating') {
      list.sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0));
    } else if (sortBy === 'name') {
      list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    }
    return list;
  }, [search, selectedCategory, sortBy, shopProducts]);

  const productColumnProps = useMemo(() => {
    return viewMode === 'grid6'
      ? { xs: 12, sm: 8, md: 6, lg: 6, xl: 4, xxl: 4 }
      : { xs: 12, sm: 12, md: 8, lg: 6, xl: 6, xxl: 4 };
  }, [viewMode]);

  const handleOrder = (product, triggerElement) => {
    animateAddToCart({
      triggerElement,
      productImage: product.image,
    });
    addToCart(product);
    notificationApi.success({
      message: `${product.name} ${t('added_to_cart_success', 'added to cart')}`,
      description: t('wholesale_item_recorded', 'Wholesale procurement item recorded.'),
      placement: 'bottomRight',
    });
  };

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      messageApi.success(t('storefront_link_copied', 'Storefront link copied!'));
    }
  };

  const handleShareProduct = async (product) => {
    const url = `${window.location.origin}/products/${product.id}`;
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      messageApi.success(`${product.name} ${t('link_copied', 'link copied!')}`);
    }
  };

  const procurementTableColumns = [
    {
      title: t('product_item', 'Product Item'),
      key: 'product',
      render: (_, record) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <img
            src={normalizeImageUrl(record.image)}
            alt={record.name}
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = '/assets/uploads/no_image.png';
            }}
            style={{ width: 48, height: 48, borderRadius: 10, objectFit: 'cover', flexShrink: 0, border: '1px solid #e2e8f0' }}
          />
          <div>
            <div
              onClick={() => setPreviewProduct(record)}
              style={{ fontWeight: 800, fontSize: 13, color: publicTheme.primary, cursor: 'pointer' }}
            >
              {record.name}
            </div>
            <div style={{ fontSize: 11, color: publicTheme.subtext }}>
              {record.brand || record.shopName} • {record.badge || t('standard_sku', 'Standard SKU')}
            </div>
          </div>
        </div>
      ),
    },
    {
      title: t('category', 'Category'),
      dataIndex: 'category',
      key: 'category',
      render: (cat) => <Tag color="blue" style={{ borderRadius: 6, fontSize: 11 }}>{cat || t('general', 'General')}</Tag>,
    },
    {
      title: t('moq', 'MOQ'),
      key: 'moq',
      render: (_, record) => (
        <span className="moq-pill">
          MOQ: {record.moq || (record.price > 100 ? '2' : '5')} {t('pcs', 'pcs')}
        </span>
      ),
    },
    {
      title: t('stock_status', 'Stock Status'),
      key: 'stock',
      render: (_, record) => (
        <Tag color={record.inStock ? 'green' : 'orange'} style={{ borderRadius: 6, fontSize: 11 }}>
          {record.inStock ? `✓ ${t('ready_in_hub', 'Ready in Hub')}` : t('lead_time_5d', 'Lead Time 5d')}
        </Tag>
      ),
    },
    {
      title: t('wholesale_tier_price', 'Wholesale Tier Price'),
      key: 'price',
      render: (_, record) => {
        const tier10 = calculateTierPrice(record.price, 10);
        return (
          <div>
            <div style={{ fontWeight: 800, fontSize: 14, color: publicTheme.text }}>
              {formatCurrency(record.price)} <span style={{ fontSize: 10.5, fontWeight: 500, color: publicTheme.subtext }}>/ {t('pc', 'pc')}</span>
            </div>
            <div style={{ fontSize: 10.5, color: '#10b981', fontWeight: 700 }}>
              10+ {t('pcs', 'pcs')}: {formatCurrency(tier10.unitPrice)} (-12%)
            </div>
          </div>
        );
      },
    },
    {
      title: t('action', 'Action'),
      key: 'action',
      render: (_, record) => (
        <Space size={6}>
          <Button
            type="primary"
            size="small"
            icon={<ShoppingCartOutlined />}
            onClick={(e) => handleOrder(record, e.currentTarget)}
            style={{
              borderRadius: 8,
              fontWeight: 700,
              fontSize: 11.5,
              background: publicTheme.primary,
            }}
          >
            {t('order', 'Order')}
          </Button>
          <Button
            size="small"
            icon={<EyeOutlined />}
            onClick={() => setPreviewProduct(record)}
            style={{ borderRadius: 8 }}
          />
        </Space>
      ),
    },
  ];

  if (loading) {
    return (
      <div style={{ padding: '100px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <Spin size="large" />
        <span style={{ fontSize: 13, color: '#64748b' }}>{t('loading_supplier_profile', 'Loading supplier profile and catalog from database...')}</span>
      </div>
    );
  }

  if (!shop) {
    return (
      <div style={{ padding: 40, textAlign: 'center' }}>
        <Title level={3}>{t('supplier_not_found', 'Supplier not found')}</Title>
        <Button type="primary" onClick={() => navigate('/shops')}>{t('back_to_suppliers', 'Back to Suppliers')}</Button>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', paddingBottom: 56 }}>
      {contextHolder}
      {notificationContextHolder}

      {/* Supplier Profile Banner */}
      <Card
        style={{
          borderRadius: 24,
          border: `1px solid ${publicTheme.border}`,
          overflow: 'hidden',
          marginBottom: 28,
          boxShadow: publicTheme.shadow,
        }}
        styles={{ body: { padding: 0 } }}
      >
        <div style={{ height: 200, position: 'relative', overflow: 'hidden' }}>
          <img
            src={shop.heroImage || shop.banner}
            alt={shop.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'linear-gradient(to top, rgba(15, 23, 42, 0.75) 0%, transparent 70%)',
            }}
          />
          <Button
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate('/shops')}
            style={{
              position: 'absolute',
              top: 16,
              left: 16,
              borderRadius: 12,
              background: 'rgba(255,255,255,0.85)',
              fontWeight: 700,
            }}
          >
            {t('all_suppliers', 'All Suppliers')}
          </Button>
        </div>

        <div style={{ padding: '24px 28px', background: '#ffffff' }}>
          <Row gutter={[24, 20]} align="middle" justify="space-between">
            <Col xs={24} md={16}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <Avatar
                  size={64}
                  src={shop.logo}
                  style={{
                    background: publicTheme.primary,
                    fontWeight: 800,
                    fontSize: 22,
                    border: '3px solid #ffffff',
                    boxShadow: '0 4px 14px rgba(0,0,0,0.1)',
                  }}
                >
                  {shop.logoText || shop.name.slice(0, 2)}
                </Avatar>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <Title level={2} style={{ margin: 0, fontWeight: 850, color: publicTheme.text }}>
                      {shop.name}
                    </Title>
                    <span className="verified-supplier-pill">
                      <CheckCircleFilled /> {t('verified_factory_store', 'Verified Factory Store')}
                    </span>
                  </div>
                  <Text style={{ color: publicTheme.subtext, fontSize: 13 }}>
                    {shop.summary}
                  </Text>
                </div>
              </div>

              {/* Meta stats */}
              <div style={{ display: 'flex', gap: 18, marginTop: 16, flexWrap: 'wrap', fontSize: 12.5, color: publicTheme.subtext }}>
                <span><EnvironmentOutlined style={{ color: publicTheme.primary }} /> {shop.address || shop.branch || 'Phnom Penh'}</span>
                <span><StarFilled style={{ color: '#f59e0b' }} /> <strong>{shop.rating || 4.9}</strong> ({shop.reviews || 140} {t('reviews', 'reviews')})</span>
                <span><ClockCircleOutlined style={{ color: '#10b981' }} /> {t('response', 'Response')}: {shop.responseTime || t('under_5_min', 'under 5 min')}</span>
              </div>
            </Col>

            <Col xs={24} md={8} style={{ textAlign: screens.xs ? 'left' : 'right' }}>
              <Space wrap size={10}>
                {canShowWebsiteEmenu && Boolean(shop?.emenu_enabled) && (
                  <Button
                    icon={<CoffeeOutlined style={{ color: '#A31D1D' }} />}
                    onClick={() => navigate(`/menu/${shop.slug || shop.id}`)}
                    style={{
                      borderRadius: 12,
                      height: 44,
                      fontWeight: 700,
                      borderColor: 'rgba(163, 29, 29, 0.35)',
                      color: '#A31D1D',
                      background: 'rgba(163, 29, 29, 0.08)',
                    }}
                  >
                    {t('digital_emenu', 'Digital E-Menu')}
                  </Button>
                )}
                {canShowWebsiteTelegram && shop?.telegram_enabled !== false && (
                  <Button
                    type="primary"
                    icon={<SendOutlined />}
                    onClick={() => setTelegramModal({ open: true, shop, product: null })}
                    style={{
                      borderRadius: 12,
                      height: 44,
                      fontWeight: 700,
                      background: 'linear-gradient(135deg, #2f6fed 0%, #1d4ed8 100%)',
                      border: 'none',
                    }}
                  >
                    {t('telegram_mini_app', 'Telegram Mini App')}
                  </Button>
                )}
                <Button
                  icon={<ShareAltOutlined />}
                  onClick={handleShare}
                  style={{ borderRadius: 12, height: 44 }}
                />
              </Space>
            </Col>
          </Row>
        </div>
      </Card>

      {/* Category Pills (if store has categories) */}
      {categories.length > 2 && (
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 10, marginBottom: 12 }}>
          {categories.map((cat) => {
            const isActive = selectedCategory === cat;
            return (
              <Button
                key={cat}
                type={isActive ? 'primary' : 'default'}
                size="small"
                onClick={() => setSelectedCategory(cat)}
                style={{
                  borderRadius: 20,
                  fontWeight: 700,
                  fontSize: 12,
                  background: isActive ? publicTheme.primary : '#ffffff',
                  borderColor: isActive ? publicTheme.primary : publicTheme.border,
                  color: isActive ? '#ffffff' : publicTheme.text,
                }}
              >
                {cat === 'all' ? t('all_items', 'All Items') : cat}
              </Button>
            );
          })}
        </div>
      )}

      {/* Supplier Catalog Toolbar */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: 18,
          padding: '12px 18px',
          border: `1px solid ${publicTheme.border}`,
          boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)',
          marginBottom: 20,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 13.5, fontWeight: 800, color: publicTheme.text }}>
            <strong>{filteredProducts.length}</strong> {t('products_found', 'Products Found')}
          </span>
          {selectedCategory !== 'all' && (
            <Tag
              closable
              onClose={() => setSelectedCategory('all')}
              color="blue"
              style={{ borderRadius: 12, fontWeight: 600 }}
            >
              {selectedCategory}
            </Tag>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Input
            prefix={<SearchOutlined style={{ color: publicTheme.subtext }} />}
            placeholder={t('filter_supplier_catalog', 'Filter catalog...')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            allowClear
            style={{ width: screens.xs ? '100%' : 200, borderRadius: 10 }}
          />

          <Select
            value={sortBy}
            onChange={setSortBy}
            style={{ width: 170 }}
            options={[
              { value: 'featured', label: t('sort_recommended', '⭐ Recommended') },
              { value: 'price-low', label: t('price_low_to_high', '💵 Price: Low to High') },
              { value: 'price-high', label: t('price_high_to_low', '💎 Price: High to Low') },
              { value: 'rating', label: t('supplier_rating', '🏆 Supplier Rating') },
              { value: 'name', label: t('product_name', '🔤 Product Name') },
            ]}
          />

          {screens.md && (
            <div style={{ display: 'flex', background: '#f1f5f9', borderRadius: 10, padding: 2 }}>
              <Button
                type={viewMode === 'grid4' ? 'primary' : 'text'}
                size="small"
                icon={<AppstoreOutlined />}
                onClick={() => setViewMode('grid4')}
                style={{ borderRadius: 8, height: 28, width: 32, padding: 0 }}
                title={t('spacious_grid', 'Spacious Grid')}
              />
              <Button
                type={viewMode === 'grid6' ? 'primary' : 'text'}
                size="small"
                icon={<BarsOutlined />}
                onClick={() => setViewMode('grid6')}
                style={{ borderRadius: 8, height: 28, width: 32, padding: 0 }}
                title={t('dense_grid', 'Dense Grid')}
              />
              <Button
                type={viewMode === 'table' ? 'primary' : 'text'}
                size="small"
                icon={<TableOutlined />}
                onClick={() => setViewMode('table')}
                style={{ borderRadius: 8, height: 28, width: 32, padding: 0 }}
                title={t('procurement_table_view', 'Procurement Table View')}
              />
            </div>
          )}
        </div>
      </div>

      {/* Product Content: Grid or Table */}
      {filteredProducts.length === 0 ? (
        <Card style={{ borderRadius: 16, textAlign: 'center', padding: '60px 20px', border: `1px solid ${publicTheme.border}` }}>
          <ShopOutlined style={{ fontSize: 44, color: '#94a3b8', marginBottom: 12 }} />
          <Title level={4} style={{ color: publicTheme.text, marginBottom: 6 }}>
            {search || selectedCategory !== 'all' ? t('no_products_match_search', 'No products match your search keyword') : t('no_products_published', 'This store currently has no products published in its catalog.')}
          </Title>
          <Text style={{ color: publicTheme.subtext, display: 'block', marginBottom: 16 }}>
            {search || selectedCategory !== 'all' ? t('clear_search_hint', 'Try clearing your search term to see other items.') : t('check_back_later_hint', 'Check back later or browse other verified factory suppliers.')}
          </Text>
          {search || selectedCategory !== 'all' ? (
            <Button onClick={() => { setSearch(''); setSelectedCategory('all'); }}>{t('clear_search', 'Clear Filters')}</Button>
          ) : (
            <Button type="primary" onClick={() => navigate('/shops')}>{t('explore_all_suppliers', 'Explore All Suppliers')}</Button>
          )}
        </Card>
      ) : viewMode === 'table' && screens.md ? (
        <Card
          style={{
            borderRadius: 20,
            border: `1px solid ${publicTheme.border}`,
            overflow: 'hidden',
            boxShadow: publicTheme.lightShadow,
          }}
          styles={{ body: { padding: 0 } }}
        >
          <Table
            dataSource={filteredProducts}
            columns={procurementTableColumns}
            rowKey={(record, idx) => record.id ? `${record.id}-${idx}` : idx}
            pagination={filteredProducts.length > 20 ? { pageSize: 20 } : false}
          />
        </Card>
      ) : (
        <Row gutter={screens.xs ? [10, 10] : screens.sm ? [12, 12] : viewMode === 'grid6' ? [14, 14] : [16, 16]}>
          {filteredProducts.map((product, idx) => (
            <Col {...productColumnProps} key={`${product.id}-${idx}`}>
              <RetailProductCard
                product={product}
                dense={viewMode === 'grid6'}
                onPreview={setPreviewProduct}
                onOrder={handleOrder}
                onWishlist={toggleWishlist}
                isWishlisted={wishlist.some((item) => item.id === product.id)}
                onLike={() => messageApi.success(`${t('liked_product', 'Liked')} ${product.name}`)}
                onShare={handleShareProduct}
                onOpenTelegram={(item) => setTelegramModal({ open: true, shop, product: item })}
              />
            </Col>
          ))}
        </Row>
      )}

      {/* Quick View Modal */}
      <ProductQuickViewModal
        product={previewProduct}
        open={Boolean(previewProduct)}
        onClose={() => setPreviewProduct(null)}
        onOrder={handleOrder}
      />

      {/* Telegram Gateway Modal */}
      <TelegramMiniAppModal
        open={telegramModal.open}
        onClose={() => setTelegramModal({ open: false, shop: null, product: null })}
        shop={telegramModal.shop}
        allProducts={shopProducts}
      />
    </div>
  );
}
