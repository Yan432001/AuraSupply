import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Typography,
  Row,
  Col,
  Card,
  Button,
  Avatar,
  Grid,
  Space,
  message,
  Spin,
  Tag,
  Input,
  Select,
} from 'antd';
import {
  ArrowRightOutlined,
  CoffeeOutlined,
  SendOutlined,
  ShopOutlined,
  SafetyCertificateOutlined,
  RocketOutlined,
  CustomerServiceOutlined,
  FireOutlined,
  ThunderboltOutlined,
  LockOutlined,
  SyncOutlined,
  StarFilled,
  HeartOutlined,
  HeartFilled,
  PlusOutlined,
  CheckOutlined,
  ShareAltOutlined,
  LoadingOutlined,
  CalculatorOutlined,
  GlobalOutlined,
  FileProtectOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { fetchProducts, fetchCategories, fetchShops, fetchShopSettings } from '../../utils/apiconfig';
import { mapShop, mapProduct, mapCategory, mapShopSettings } from '../../utils/dataMappers';
import { useCart } from '../../contexts/CartContext';

import { useWishlist } from '../../contexts/WishlistContext';
import { useTranslation } from '../../contexts/LanguageContext';
import { useAdminModules } from '../../contexts/AdminModulesContext';
import { publicTheme, formatCurrency, formatCompact } from '../../utils/webTheme';
import { animateAddToCart } from '../../utils/helpers';
import TelegramMiniAppModal, { BOTFATHER_CONFIG } from '../../components/web/shared/TelegramMiniAppModal';
import RetailProductCard from '../../components/web/shared/RetailProductCard';
import RetailShopCard from '../../components/web/shared/RetailShopCard';
import ProductQuickViewModal from '../../components/web/shared/ProductQuickViewModal';
import ShopQuickViewModal from '../../components/web/shared/ShopQuickViewModal';
import PromotionPosterSlider from '../../components/web/shared/PromotionPosterSlider';
import EducationTemplateView from '../../components/web/templates/EducationTemplateView';
import CompanyProfileTemplateView from '../../components/web/templates/CompanyProfileTemplateView';
import ServiceBookingTemplateView from '../../components/web/templates/ServiceBookingTemplateView';

const { Title, Text, Paragraph } = Typography;
const { useBreakpoint } = Grid;

const useCountdown = (hours = 24) => {
  const [target] = useState(() => Date.now() + hours * 60 * 60 * 1000);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const remaining = Math.max(target - now, 0);
  const totalSeconds = Math.floor(remaining / 1000);
  return {
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
};

export default function Home() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const screens = useBreakpoint();
  const countdown = useCountdown(18);
  const { addItem, addToCart } = useCart();
  const { wishlist, toggleWishlist } = useWishlist();
  const { activeWebsiteTemplate, canShowWebsiteEmenu, canShowWebsiteTelegram } = useAdminModules();
  const [activeCategory, setActiveCategory] = useState('all');
  const [activeRetailCategory, setActiveRetailCategory] = useState('all');

  // Render Sub-Module Website Template based on Admin setting
  if (activeWebsiteTemplate === 'education') {
    return <EducationTemplateView />;
  }
  if (activeWebsiteTemplate === 'company') {
    return <CompanyProfileTemplateView />;
  }
  if (activeWebsiteTemplate === 'booking') {
    return <ServiceBookingTemplateView />;
  }
  const [telegramShop, setTelegramShop] = useState(null);
  const [previewShop, setPreviewShop] = useState(null);
  const [previewProduct, setPreviewProduct] = useState(null);
  const [telegramProduct, setTelegramProduct] = useState(null);

  // Real Database Data State
  const [shops, setShops] = useState([]);
  const [retailProducts, setRetailProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [storefrontSettings, setStorefrontSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadHomeData = useCallback(() => {
    Promise.all([
      fetchShops(),
      fetchProducts({ limit: 200 }),
      fetchCategories(),
      fetchShopSettings(),
    ])
      .then(([shopsRes, prodsRes, catsRes, settingsRes]) => {
        const rawShops = shopsRes?.data || shopsRes?.shops || shopsRes?.stores || (Array.isArray(shopsRes) ? shopsRes : []);
        if (Array.isArray(rawShops)) {
          setShops(rawShops.map(mapShop).filter(Boolean));
        }
        const rawProds = prodsRes?.data || prodsRes?.products || (Array.isArray(prodsRes) ? prodsRes : []);
        if (Array.isArray(rawProds)) {
          setRetailProducts(rawProds.map(mapProduct).filter(Boolean));
        }
        const rawCats = catsRes?.data || catsRes?.categories || (Array.isArray(catsRes) ? catsRes : []);
        if (Array.isArray(rawCats)) {
          setCategories(rawCats.map(mapCategory).filter(Boolean));
        }
        const rawSettings = settingsRes?.data || settingsRes;
        if (rawSettings && typeof rawSettings === 'object') {
          setStorefrontSettings(mapShopSettings(rawSettings));
        }
        setLoading(false);
      })
      .catch((err) => {
        console.warn('Home data load notice:', err);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    loadHomeData();
    window.addEventListener('aura_live_products_updated', loadHomeData);
    window.addEventListener('aura_storefront_updated', loadHomeData);
    return () => {
      window.removeEventListener('aura_live_products_updated', loadHomeData);
      window.removeEventListener('aura_storefront_updated', loadHomeData);
    };
  }, [loadHomeData]);

  // Shop favorites & wishlist
  const [wishlistedShopIds, setWishlistedShopIds] = useState(() => {
    try {
      const saved = localStorage.getItem('aura_favorite_shops');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const toggleShopWishlist = (shop) => {
    const isSaved = wishlistedShopIds.includes(shop.id);
    const updated = isSaved
      ? wishlistedShopIds.filter((id) => id !== shop.id)
      : [...wishlistedShopIds, shop.id];

    setWishlistedShopIds(updated);
    try {
      localStorage.setItem('aura_favorite_shops', JSON.stringify(updated));
    } catch {}

    if (isSaved) {
      message.info(`${shop.name} ${t('removed_from_favorites', 'removed from favorites')}`);
    } else {
      message.success(`${shop.name} ${t('added_to_favorites', 'added to favorites')}`);
    }
  };

  const stores = shops;
  const products = retailProducts;

  const handleOpenTelegramModal = (storeOrShop) => {
    if (!storeOrShop) return;

    const resolvedSlug =
      storeOrShop.slug ||
      storeOrShop.store_slug ||
      storeOrShop.id ||
      'sbc-store';

    const matchedStore = (shops || []).find((s) => s.slug === resolvedSlug || s.id === storeOrShop.id);

    setTelegramShop({
      ...storeOrShop,
      id: storeOrShop.id || resolvedSlug,
      slug: resolvedSlug,
      name: storeOrShop.name || matchedStore?.name || 'Aura Store',

      branch: storeOrShop.branch || 'phnom-penh',
      rating: storeOrShop.rating || matchedStore?.rating || 4.9,
      followers: storeOrShop.followers || 12400,
      heroImage:
        storeOrShop.heroImage ||
        storeOrShop.banner ||
        matchedStore?.banner ||
        '/assets/uploads/no_image.png',
      logo: storeOrShop.logo || matchedStore?.logo,
      logoText: storeOrShop.logoText || storeOrShop.name?.slice(0, 2)?.toUpperCase() || 'AS',
      summary:
        storeOrShop.summary ||
        storeOrShop.tagline ||
        matchedStore?.tagline ||
        t('digital_emenu_summary', 'Digital contactless dining and takeaway e-menu.'),
      specialties: ['E-Menu', 'Online Order', 'Telegram Mini App'],
      responseTime: storeOrShop.responseTime || 'instant',
    });
  };

  const handleShareShop = async (storeOrShop, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    const shopId = storeOrShop.id || storeOrShop.slug;
    const shareUrl = `${window.location.origin}/shops/${shopId}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: storeOrShop.name,
          text: storeOrShop.summary || `Check out ${storeOrShop.name} on Aura Global!`,
          url: shareUrl,
        });
        return;
      } catch (_) {}
    }
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(shareUrl);
      message.success(`🔗 ${storeOrShop.name} ${t('link_copied_clipboard', 'link copied to clipboard!')}`);
    }
  };

  const filteredProducts = useMemo(() => {
    const list = Array.isArray(products) ? products : [];
    if (activeCategory === 'all') return list;
    return list.filter((p) => Number(p.category_id) === Number(activeCategory));
  }, [products, activeCategory]);

  const discountedProducts = useMemo(() => {
    const list = Array.isArray(retailProducts) ? retailProducts : [];
    return list.filter((p) => p.originalPrice && p.originalPrice > p.price);
  }, [retailProducts]);

  const handleOrderRetailProduct = (product, triggerElement) => {
    animateAddToCart({
      triggerElement,
      productImage: product.image,
    });
    addItem({
      id: product.id,
      name: product.name,
      price: product.price,
      image: product.image,
      quantity: 1,
    });
    message.success(`${product.name} ${t('added_to_cart_success', 'added to cart!')}`);
  };

  const handleShareProduct = async (product) => {
    const shareUrl = `${window.location.origin}/products#${product.id}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: product.name, text: product.description, url: shareUrl });
        return;
      } catch (_) {}
    }
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(shareUrl);
      message.success(t('product_link_copied', 'Product link copied to clipboard!'));
    }
  };


  return (
    <div style={{ width: '100%', paddingBottom: 48 }}>
      {/* 1. Premier B2B Storefront Hero */}
      <div
        className="stagger-rise b2b-grid-backdrop"
        style={{
          width: '100%',
          borderRadius: 28,
          background: publicTheme.heroBackground,
          border: `1px solid ${publicTheme.border}`,
          boxShadow: publicTheme.shadow,
          position: 'relative',
          overflow: 'hidden',
          padding: screens.xs ? '32px 20px 28px' : screens.md ? '48px 44px' : '56px 52px',
          marginBottom: 36,
        }}
      >
        {/* Decorative Ambient Accents */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            width: 360,
            height: 360,
            top: -80,
            right: -60,
            background: publicTheme.primary,
            borderRadius: '50%',
            filter: 'blur(80px)',
            opacity: 0.12,
            pointerEvents: 'none',
          }}
        />
        <div
          aria-hidden
          style={{
            position: 'absolute',
            width: 300,
            height: 300,
            bottom: -60,
            left: '25%',
            background: publicTheme.accent,
            borderRadius: '50%',
            filter: 'blur(80px)',
            opacity: 0.09,
            pointerEvents: 'none',
          }}
        />

        <Row gutter={[40, 36]} align="middle" style={{ position: 'relative', zIndex: 1 }}>
          <Col xs={24} lg={13}>
            {/* Header Kicker Badge */}
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 14px', borderRadius: 999, background: 'rgba(47, 111, 237, 0.08)', border: '1px solid rgba(47, 111, 237, 0.2)', marginBottom: 18 }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: publicTheme.primary,
                  boxShadow: `0 0 10px ${publicTheme.primary}`,
                }}
              />
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  color: publicTheme.primary,
                  textTransform: 'uppercase',
                }}
              >
                {t('premier_b2b_supply_platform', 'Premier B2B Supply & Multi-Store E-Menu Platform')}
              </span>
            </div>

            <Title
              level={1}
              style={{
                color: publicTheme.text,
                fontSize: screens.xs ? 28 : screens.md ? 42 : 46,
                fontWeight: 850,
                lineHeight: 1.14,
                letterSpacing: '-0.025em',
                marginBottom: 16,
              }}
            >
              {t('wholesale_sourcing', 'Wholesale Sourcing')}, <span style={{ color: publicTheme.primary }}>{t('automated_dispatch', 'Automated Dispatch')}</span> & {t('commercial_supply', 'Commercial Supply')}
            </Title>

            <Paragraph
              style={{
                color: publicTheme.subtext,
                fontSize: 14.5,
                lineHeight: 1.6,
                maxWidth: 580,
                marginBottom: 24,
              }}
            >
              {t('hero_paragraph', 'Connect directly with verified regional roasters, artisan bakeries, and industrial equipment manufacturers. Enjoy volume tier discounts, escrow payment protection, and automated Telegram kitchen ticket dispatch.')}
            </Paragraph>

            {/* Main Action Buttons */}
            <Space wrap size={12} style={{ width: screens.xs ? '100%' : 'auto' }}>
              <Button
                type="primary"
                size="large"
                icon={<ShopOutlined />}
                onClick={() => navigate('/products')}
                style={{
                  height: 48,
                  width: screens.xs ? '100%' : 'auto',
                  borderRadius: 14,
                  background: publicTheme.primary,
                  borderColor: publicTheme.primary,
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: 14,
                  paddingInline: 24,
                  boxShadow: '0 10px 24px rgba(47, 111, 237, 0.28)',
                }}
              >
                {t('browse_wholesale_catalog', 'Browse Wholesale Catalog')}
              </Button>
              {canShowWebsiteEmenu && (shops || []).some((s) => Boolean(s?.emenu_enabled)) && (
                <Button
                  size="large"
                  icon={<CoffeeOutlined />}
                  onClick={() => navigate('/menu')}
                  style={{
                    height: 48,
                    width: screens.xs ? '100%' : 'auto',
                    borderRadius: 14,
                    background: '#A31D1D',
                    borderColor: '#A31D1D',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: 14,
                    paddingInline: 22,
                  }}
                >
                  {t('digital_emenu', 'Digital E-Menu')}
                </Button>
              )}
              {canShowWebsiteTelegram && (shops || []).some((s) => s?.telegram_enabled !== false) && (
                <Button
                  size="large"
                  icon={<SendOutlined />}
                  onClick={() =>
                    handleOpenTelegramModal(
                      (shops || []).find((s) => s?.telegram_enabled !== false) || shops[0]
                    )
                  }
                  style={{
                    height: 48,
                    width: screens.xs ? '100%' : 'auto',
                    borderRadius: 14,
                    background: '#ffffff',
                    borderColor: publicTheme.border,
                    color: '#0f172a',
                    fontWeight: 700,
                    fontSize: 14,
                    paddingInline: 22,
                  }}
                >
                  {t('launch_telegram_mini_app', 'Launch Telegram Mini App')}
                </Button>
              )}
            </Space>

            {/* Quick Metrics */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: screens.xs ? 14 : 28,
                marginTop: 32,
                paddingTop: 24,
                borderTop: `1px solid ${publicTheme.softBorder}`,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div style={{ fontSize: 22, fontWeight: 850, color: publicTheme.text }}>18,500+</div>
                <div style={{ fontSize: 11.5, color: publicTheme.subtext }}>{t('verified_skus', 'Verified SKUs')}</div>
              </div>
              <div style={{ width: 1, height: 28, background: publicTheme.softBorder }} />
              <div>
                <div style={{ fontSize: 22, fontWeight: 850, color: publicTheme.primary }}>99.4%</div>
                <div style={{ fontSize: 11.5, color: publicTheme.subtext }}>{t('fulfillment_rate', 'Fulfillment Rate')}</div>
              </div>
              <div style={{ width: 1, height: 28, background: publicTheme.softBorder }} />
              <div>
                <div style={{ fontSize: 22, fontWeight: 850, color: publicTheme.accent }}>&lt; 2 hrs</div>
                <div style={{ fontSize: 11.5, color: publicTheme.subtext }}>{t('warehouse_dispatch', 'Warehouse Dispatch')}</div>
              </div>
              <div style={{ width: 1, height: 28, background: publicTheme.softBorder }} />
              <div>
                <div style={{ fontSize: 22, fontWeight: 850, color: '#10b981' }}>4 Hubs</div>
                <div style={{ fontSize: 11.5, color: publicTheme.subtext }}>{t('regional_network', 'Regional Network')}</div>
              </div>
            </div>
          </Col>

          {/* Dynamic Promotion Poster Slider */}
          <Col xs={24} lg={11}>
            <PromotionPosterSlider />
          </Col>
        </Row>
      </div>

      {/* 2. B2B Trust & Supply Assurance Bar */}
      <div style={{ marginBottom: 36 }}>
        <Row gutter={[16, 16]}>
          {[
            {
              icon: <FileProtectOutlined style={{ fontSize: 24, color: publicTheme.primary }} />,
              title: t('escrow_buyer_protection', 'Escrow Buyer Protection'),
              desc: t('escrow_buyer_protection_desc', 'Funds safely held until quality inspection & sign-off. Net-30 credit available.'),
            },
            {
              icon: <SafetyCertificateOutlined style={{ fontSize: 24, color: '#10b981' }} />,
              title: t('factory_audited_quality', 'Factory-Audited Quality'),
              desc: t('factory_audited_quality_desc', 'ISO 9001 and HACCP compliance certified on all regional wholesale lots.'),
            },
            {
              icon: <RocketOutlined style={{ fontSize: 24, color: publicTheme.accent }} />,
              title: t('express_logistics', 'Express Cross-Border Logistics'),
              desc: t('express_logistics_desc', 'Direct overland and air freight routing between Phnom Penh, Bangkok, and Rayong.'),
            },
            ...(canShowWebsiteEmenu
              ? [
                  {
                    icon: <CoffeeOutlined style={{ fontSize: 24, color: '#A31D1D' }} />,
                    title: t('contactless_digital_emenu', 'Digital Web E-Menu (/menu)'),
                    desc: t('contactless_digital_emenu_desc', 'Contactless restaurant & cafe menu links per enabled store with table ordering.'),
                  },
                ]
              : []),
            ...(canShowWebsiteTelegram
              ? [
                  {
                    icon: <SendOutlined style={{ fontSize: 24, color: '#38bdf8' }} />,
                    title: t('turnkey_telegram_mini_app', 'Turnkey Telegram Mini App'),
                    desc: t('turnkey_telegram_mini_app_desc', 'Instant Telegram WebApp storefront & bot QR ordering routed directly to kitchen groups.'),
                  },
                ]
              : []),
          ].map((pillar, index) => (
            <Col xs={24} sm={12} lg={(canShowWebsiteEmenu && canShowWebsiteTelegram) ? 6 : (canShowWebsiteEmenu || canShowWebsiteTelegram ? 6 : 8)} key={index}>
              <div
                className="b2b-card"
                style={{
                  background: '#ffffff',
                  borderRadius: 20,
                  padding: '20px 18px',
                  border: `1px solid ${publicTheme.softBorder}`,
                  boxShadow: publicTheme.lightShadow,
                  height: '100%',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 14,
                }}
              >
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 14,
                    background: 'rgba(240, 244, 255, 0.8)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {pillar.icon}
                </div>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 800, color: publicTheme.text, marginBottom: 4 }}>
                    {pillar.title}
                  </div>
                  <div style={{ fontSize: 11.5, color: publicTheme.subtext, lineHeight: 1.5 }}>
                    {pillar.desc}
                  </div>
                </div>
              </div>
            </Col>
          ))}
        </Row>
      </div>

      {/* 4. Verified Supplier Stores Network */}
      <div style={{ width: '100%', marginBottom: screens.xs ? 28 : 40 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: screens.xs ? 'flex-start' : 'flex-end', marginBottom: screens.xs ? 12 : 20, flexDirection: screens.xs ? 'column' : 'row', gap: screens.xs ? 6 : 0 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', color: publicTheme.primary, textTransform: 'uppercase', marginBottom: 4 }}>
              {t('vetted_supplier_network', 'Vetted Supplier Network')}
            </div>
            <Title level={screens.xs ? 3 : 2} style={{ margin: 0, fontWeight: 850, color: publicTheme.text }}>
              {t('verified_manufacturers_stores', 'Verified Manufacturers & Stores')}
            </Title>
            <Paragraph style={{ color: publicTheme.subtext, fontSize: 13, margin: '4px 0 0' }}>
              {t('verified_stores_subtitle', 'Direct factory stores with live Telegram Mini App dispatch, local warehouse inventory, and fast response times.')}
            </Paragraph>
          </div>
          <Button
            type="link"
            onClick={() => navigate('/shops')}
            style={{ fontWeight: 700, color: publicTheme.primary, padding: 0 }}
          >
            {t('all_suppliers', 'All Suppliers')} ({shops.length}) <ArrowRightOutlined />
          </Button>
        </div>

        {/* 6-Card Responsive Grid matching Shops Page */}
        <Row gutter={screens.xs ? [12, 12] : screens.sm ? [14, 14] : [18, 18]} style={{ width: '100%' }}>
          {shops.map((shop) => {
            const shopProducts = retailProducts.filter((p) => Number(p.biller_id || p.shop_id || p.shopId) === Number(shop.biller_id || shop.id));
            const isWishlisted = wishlistedShopIds.includes(shop.id);

            return (
              <Col xs={24} sm={12} md={8} lg={4} key={shop.id}>
                <RetailShopCard
                  shop={shop}
                  shopProducts={shopProducts}
                  gridMode={screens.xs ? 4 : 6}
                  onPreview={(s) => setPreviewShop(s)}
                  onWishlist={toggleShopWishlist}
                  isWishlisted={isWishlisted}
                  onLike={(s) => message.success(`You liked ${s.name}!`)}
                  onShare={handleShareShop}
                  onOpenTelegram={(s) => handleOpenTelegramModal(s)}
                  onOpenEMenu={(s) => navigate(`/menu/${s.slug || s.id}`)}
                />
              </Col>
            );
          })}
        </Row>
      </div>

      {/* 5. Flash Wholesale Deals & Volume Discounts */}
      <div style={{ width: '100%', marginBottom: screens.xs ? 28 : 40 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 18 }}>
          <div>
            <div style={{ fontSize: 'var(--font-small)', fontWeight: 800, letterSpacing: '0.06em', color: publicTheme.danger, textTransform: 'uppercase', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
              <FireOutlined style={{ color: publicTheme.danger }} />
              {t('limited_time_wholesale_drops', 'Limited-Time Wholesale Price Drops')}
            </div>
            <Title level={screens.xs ? 3 : 2} style={{ margin: 0, fontWeight: 850, color: publicTheme.text }}>
              {t('volume_procurement_deals', 'Volume Procurement Deals')}
            </Title>
            <Paragraph style={{ color: publicTheme.subtext, fontSize: 'var(--font-base)', margin: '4px 0 0' }}>
              {t('volume_deals_subtitle', 'Specialty equipment, direct-trade micro-lots, and packaging supplies with exclusive wholesale discounts.')}
            </Paragraph>
          </div>
          <Button
            type="link"
            onClick={() => navigate('/products')}
            style={{ fontWeight: 700, color: publicTheme.primary, padding: 0 }}
          >
            {t('all_volume_deals', 'All Volume Deals')} ({discountedProducts.length}) <ArrowRightOutlined />
          </Button>
        </div>

        {/* Discount Products Grid */}
        <Row gutter={screens.xs ? [12, 12] : [18, 18]} style={{ width: '100%' }}>
          {discountedProducts.slice(0, screens.xs ? 4 : 6).map((product, idx) => (
            <Col xs={24} sm={12} md={8} lg={4} key={`${product.id}-${idx}`}>
              <RetailProductCard
                product={product}
                onPreview={setPreviewProduct}
                onQuickView={setPreviewProduct}
                onOrder={handleOrderRetailProduct}
                onAddToCart={handleOrderRetailProduct}
                onWishlist={toggleWishlist}
                onToggleWishlist={toggleWishlist}
                isWishlisted={wishlist.some((item) => item.id === product.id)}
                onLike={() => message.success(`❤️ Liked ${product.name}`)}
                onShare={handleShareProduct}
                onOpenTelegram={(item) => setTelegramProduct(item)}
              />
            </Col>
          ))}
        </Row>
      </div>

      {/* Product Quick View Modal */}
      <ProductQuickViewModal
        product={previewProduct}
        open={Boolean(previewProduct)}
        onClose={() => setPreviewProduct(null)}
        onOrder={handleOrderRetailProduct}
      />

      {/* Shop Quick View Modal */}
      <ShopQuickViewModal
        shop={previewShop}
        open={Boolean(previewShop)}
        onClose={() => setPreviewShop(null)}
        onOpenTelegram={(s) => handleOpenTelegramModal(s)}
        shopProducts={previewShop ? retailProducts.filter((p) => Number(p.biller_id || p.shop_id || p.shopId) === Number(previewShop.biller_id || previewShop.id)) : []}
      />

      {/* Telegram Mini App Gateway Modal */}
      <TelegramMiniAppModal
        open={Boolean(telegramShop || telegramProduct)}
        onClose={() => {
          setTelegramShop(null);
          setTelegramProduct(null);
        }}
        shop={telegramShop}
        product={telegramProduct}
        allProducts={retailProducts}
      />
    </div>
  );
}
