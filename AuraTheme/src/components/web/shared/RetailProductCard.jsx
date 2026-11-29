import React from 'react';
import { Button, Card, Grid, Tag, Typography } from 'antd';
import {
  EyeOutlined,
  HeartFilled,
  HeartOutlined,
  LikeOutlined,
  SendOutlined,
  ShareAltOutlined,
  ShoppingCartOutlined,
} from '@ant-design/icons';
import { formatCurrency, publicTheme } from '../../../utils/webTheme';
import { normalizeImageUrl } from '../../../utils/dataMappers';
import { useTranslation } from '../../../contexts/LanguageContext';
import { useAdminModules } from '../../../contexts/AdminModulesContext';

const { useBreakpoint } = Grid;
const { Text } = Typography;

const RetailProductCard = ({
  product,
  dense = false,
  onPreview,
  onQuickView,
  onOrder,
  onAddToCart,
  onWishlist,
  onToggleWishlist,
  isWishlisted = false,
  onLike,
  onShare,
  onOpenTelegram,
}) => {
  const { t } = useTranslation();
  const { canShowWebsiteTelegram } = useAdminModules();
  const screens = useBreakpoint();
  const isPhone = !screens.sm;

  const canShowProductTelegram =
    canShowWebsiteTelegram &&
    (product?.storeTelegramEnabled ?? product?.store_telegram_enabled ?? product?.raw?.store_telegram_enabled ?? true) !== false;

  const handleView = onPreview || onQuickView;
  const handleAdd = onOrder || onAddToCart;
  const handleWish = onWishlist || onToggleWishlist;

  const cardRadius = isPhone ? 12 : 14;

  return (
    <Card
      hoverable
      className="app-product-card retail-product-card-wrapper transition-all duration-200"
      style={{
        borderRadius: cardRadius,
        border: `1px solid ${publicTheme.border || '#e2e8f0'}`,
        background: '#ffffff',
        boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
        height: '100%',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        transition: 'all 0.25s ease',
      }}
      styles={{
        body: {
          padding: isPhone ? '10px 10px 12px' : dense ? '10px 12px 12px' : '12px 14px 14px',
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
        },
      }}
      cover={
        <div
          role="button"
          tabIndex={0}
          onClick={() => handleView?.(product)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              handleView?.(product);
            }
          }}
          style={{
            position: 'relative',
            width: '100%',
            aspectRatio: '1 / 1',
            overflow: 'hidden',
            background: '#f8fafc',
            cursor: 'pointer',
            borderTopLeftRadius: cardRadius,
            borderTopRightRadius: cardRadius,
          }}
        >
          <img
            data-product-image="true"
            src={normalizeImageUrl(product.image)}
            alt={product.name}
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = '/assets/uploads/no_image.png';
            }}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block',
              transition: 'transform 0.35s ease',
            }}
          />

          {/* Brand / Category Pill & Promo Badge */}
          <div
            style={{
              position: 'absolute',
              top: 8,
              left: 8,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
              zIndex: 2,
              alignItems: 'flex-start',
            }}
          >
            {Boolean(product.isPromoActive || product.is_promo || (product.promotion && product.originalPrice > product.price)) ? (
              <span
                style={{
                  borderRadius: 999,
                  background: 'linear-gradient(135deg, #ef4444, #e11d48)',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: 10,
                  padding: '2px 7px',
                  boxShadow: '0 2px 6px rgba(239,68,68,0.3)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 3,
                  lineHeight: 1.2,
                }}
              >
                <span>🔥 PROMO</span>
                {product.discountPercent > 0 && <span>-{product.discountPercent}%</span>}
              </span>
            ) : product.badge ? (
              <span
                style={{
                  borderRadius: 999,
                  background: product.badge.includes('🔥')
                    ? '#ef4444'
                    : product.badge.includes('⚡')
                    ? '#f59e0b'
                    : product.badge.includes('Price')
                    ? '#10b981'
                    : '#2563eb',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: 10,
                  padding: '2px 7px',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                  display: 'inline-block',
                  lineHeight: 1.2,
                }}
              >
                {product.badge}
              </span>
            ) : null}

            {product.brand && (
              <Tag
                style={{
                  margin: 0,
                  borderRadius: 999,
                  border: 'none',
                  background: 'rgba(255,255,255,0.92)',
                  color: '#2563eb',
                  fontWeight: 700,
                  fontSize: 10,
                  padding: '1px 6px',
                  boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
                  backdropFilter: 'blur(4px)',
                }}
              >
                {product.brand}
              </Tag>
            )}
          </div>

          {/* Quick Favorite / Wishlist Heart Button */}
          <Button
            type="text"
            shape="circle"
            icon={
              isWishlisted ? (
                <HeartFilled style={{ color: '#ef4444', fontSize: 13 }} />
              ) : (
                <HeartOutlined style={{ color: '#64748b', fontSize: 13 }} />
              )
            }
            onClick={(event) => {
              event.stopPropagation();
              handleWish?.(product);
            }}
            style={{
              position: 'absolute',
              top: 8,
              right: 8,
              width: 28,
              height: 28,
              borderRadius: '50%',
              background: 'rgba(255,255,255,0.92)',
              boxShadow: '0 2px 6px rgba(0,0,0,0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: 'none',
              padding: 0,
            }}
            title={isWishlisted ? t('remove_from_wishlist', 'Remove from wishlist') : t('add_to_wishlist', 'Add to wishlist')}
          />

          {/* Quick View Button */}
          <Button
            type="text"
            shape="circle"
            icon={<EyeOutlined style={{ fontSize: 13, color: '#334155' }} />}
            onClick={(event) => {
              event.stopPropagation();
              handleView?.(product);
            }}
            style={{
              position: 'absolute',
              right: 8,
              bottom: 8,
              width: 28,
              height: 28,
              borderRadius: '50%',
              background: 'rgba(255,255,255,0.92)',
              boxShadow: '0 2px 6px rgba(0,0,0,0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: 'none',
              padding: 0,
            }}
            title={t('quick_preview', 'Quick preview')}
          />
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
        {/* Supplier / Brand & MOQ */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
          <Text
            style={{
              color: '#2563eb',
              fontSize: 10.5,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.02em',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: '70%',
            }}
          >
            ✓ {product.shopName || product.brand || 'Aura Partner'}
          </Text>
          <span
            className="moq-pill"
            style={{
              fontSize: 9.5,
              padding: '1px 5px',
              borderRadius: 4,
              background: '#f1f5f9',
              color: '#475569',
              fontWeight: 600,
            }}
          >
            {t('moq_label', 'MOQ')}: {product.moq || (product.price > 100 ? '2' : '5')}
          </span>
        </div>

        {/* Product Name (Natural flow, clicks to preview) */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => handleView?.(product)}
          style={{
            fontWeight: 700,
            fontSize: isPhone ? 13 : dense ? 13 : 14,
            lineHeight: 1.35,
            color: '#0f172a',
            cursor: 'pointer',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            marginBottom: 4,
          }}
          title={product.name}
        >
          {product.name}
        </div>

        {/* Price & Stock Status (Immediately below product name - no big empty gap!) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 4,
            marginBottom: 2,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, flexWrap: 'wrap' }}>
            <span
              style={{
                color: Boolean(product.isPromoActive || product.is_promo || product.promotion) ? '#ef4444' : '#1d4ed8',
                fontSize: isPhone ? 15 : 17,
                fontWeight: 850,
                lineHeight: 1.1,
              }}
            >
              {(() => {
                const uPrices = (product.unit_prices || product.units || [])
                  .map((u) => parseFloat(u.unit_price !== undefined ? u.unit_price : u.price))
                  .filter((p) => !isNaN(p) && p > 0);
                if (uPrices.length > 1) {
                  const min = Math.min(...uPrices);
                  const max = Math.max(...uPrices);
                  if (min !== max) return `${formatCurrency(min)} - ${formatCurrency(max)}`;
                }
                return formatCurrency(product.price);
              })()}
            </span>
            <span style={{ fontSize: 10.5, color: '#64748b', fontWeight: 600 }}>
              {product.unit_prices && product.unit_prices.length > 1
                ? `(${product.unit_prices.length} ${t('units', 'Units')})`
                : product.unit_name || product.unit ? `/ ${product.unit_name || product.unit}` : t('per_unit', '/ unit')}
            </span>
          </div>

          <Tag
            style={{
              margin: 0,
              borderRadius: 6,
              border: 'none',
              background: product.inStock ? '#ecfdf5' : '#fff7ed',
              color: product.inStock ? '#059669' : '#ea580c',
              fontWeight: 700,
              fontSize: 10,
              padding: '1px 6px',
              lineHeight: '16px',
            }}
          >
            {product.inStock ? t('in_stock', 'In Stock') : t('lead_time_days', 'Lead Time 5d')}
          </Tag>
        </div>

        {/* Discount / Bulk Tier */}
        <div style={{ minHeight: 18, marginBottom: 8 }}>
          {product.originalPrice && product.originalPrice > product.price ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
              <Text delete style={{ color: '#94a3b8', fontSize: 11 }}>
                {formatCurrency(product.originalPrice)}
              </Text>
              <span style={{ color: '#ef4444', fontWeight: 700, fontSize: 11 }}>
                -{Math.round((1 - product.price / product.originalPrice) * 100)}%
              </span>
              {Boolean(product.isPromoActive || product.promotion) && Boolean(product.end_date || product.endDate) ? (
                <span style={{ fontSize: 10, color: '#f43f5e', fontWeight: 600 }}>
                  · {t('ends', 'Ends')}: {product.end_date || product.endDate}
                </span>
              ) : null}
            </div>
          ) : (
            <div style={{ fontSize: 10.5, color: '#059669', fontWeight: 600 }}>
              {t('tier_save_bulk', 'Tier: Save 12% on 10+')}
            </div>
          )}
        </div>

        {/* Action Buttons Row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            width: '100%',
            marginTop: 'auto',
            paddingTop: 4,
          }}
        >
          <Button
            type="primary"
            size="small"
            icon={<ShoppingCartOutlined style={{ fontSize: 12 }} />}
            onClick={(event) => handleAdd?.(product, event.currentTarget)}
            style={{
              flex: 1,
              borderRadius: 8,
              background: '#2563eb',
              borderColor: '#2563eb',
              fontWeight: 700,
              fontSize: 12,
              height: isPhone ? 30 : 32,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
            }}
          >
            {t('order', 'Order')}
          </Button>

          {canShowProductTelegram && (
            <Button
              size="small"
              icon={<SendOutlined style={{ color: '#2481cc', fontSize: 12 }} />}
              onClick={(event) => {
                event.stopPropagation();
                onOpenTelegram?.(product);
              }}
              style={{
                width: isPhone ? 30 : 32,
                height: isPhone ? 30 : 32,
                minWidth: isPhone ? 30 : 32,
                borderRadius: 8,
                padding: 0,
                background: '#f0f9ff',
                border: '1px solid #bae6fd',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              title={t('telegram_mini_app', 'Telegram Mini App')}
            />
          )}

          {!dense && (
            <>
              <Button
                size="small"
                icon={
                  isWishlisted ? (
                    <HeartFilled style={{ color: '#ef4444', fontSize: 12 }} />
                  ) : (
                    <HeartOutlined style={{ color: '#64748b', fontSize: 12 }} />
                  )
                }
                onClick={(event) => {
                  event.stopPropagation();
                  handleWish?.(product);
                }}
                style={{
                  width: isPhone ? 30 : 32,
                  height: isPhone ? 30 : 32,
                  minWidth: isPhone ? 30 : 32,
                  borderRadius: 8,
                  padding: 0,
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                title={isWishlisted ? t('remove_from_wishlist', 'Remove from wishlist') : t('add_to_wishlist', 'Add to wishlist')}
              />

              <Button
                size="small"
                icon={<LikeOutlined style={{ fontSize: 12, color: '#64748b' }} />}
                onClick={(event) => {
                  event.stopPropagation();
                  onLike?.(product);
                }}
                style={{
                  width: isPhone ? 30 : 32,
                  height: isPhone ? 30 : 32,
                  minWidth: isPhone ? 30 : 32,
                  borderRadius: 8,
                  padding: 0,
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                title={t('like_product', 'Like product')}
              />

              <Button
                size="small"
                icon={<ShareAltOutlined style={{ fontSize: 12, color: '#64748b' }} />}
                onClick={(event) => {
                  event.stopPropagation();
                  onShare?.(product);
                }}
                style={{
                  width: isPhone ? 30 : 32,
                  height: isPhone ? 30 : 32,
                  minWidth: isPhone ? 30 : 32,
                  borderRadius: 8,
                  padding: 0,
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                title={t('share_product', 'Share product')}
              />
            </>
          )}
        </div>
      </div>
    </Card>
  );
};

export default RetailProductCard;
