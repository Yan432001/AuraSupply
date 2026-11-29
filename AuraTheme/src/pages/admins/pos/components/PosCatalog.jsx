import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  Input,
  Button,
  Tag,
  Tooltip,
  Badge,
  Spin,
  Empty,
  Segmented,
} from 'antd';
import {
  SearchOutlined,
  BarcodeOutlined,
  AppstoreOutlined,
  BarsOutlined,
  PlusOutlined,
  PlusCircleOutlined,
  InboxOutlined,
  PictureOutlined,
  LeftOutlined,
  RightOutlined,
  ThunderboltFilled,
  CheckCircleFilled,
} from '@ant-design/icons';

// Helper to assign vibrant emojis based on category name
const getCategoryEmoji = (name = '') => {
  const n = String(name).toLowerCase();
  if (!n || n === 'all' || n.includes('all')) return '🌟';
  if (n.includes('coffee') || n.includes('cafe')) return '☕';
  if (n.includes('tea') || n.includes('boba')) return '🧋';
  if (n.includes('drink') || n.includes('beverage') || n.includes('water') || n.includes('juice') || n.includes('soda')) return '🥤';
  if (n.includes('bakery') || n.includes('bread') || n.includes('cake') || n.includes('pastry')) return '🥐';
  if (n.includes('food') || n.includes('meal') || n.includes('dish') || n.includes('rice') || n.includes('noodle')) return '🍜';
  if (n.includes('burger') || n.includes('fast food')) return '🍔';
  if (n.includes('pizza')) return '🍕';
  if (n.includes('snack') || n.includes('chip') || n.includes('candy')) return '🍿';
  if (n.includes('beer') || n.includes('alcohol') || n.includes('wine') || n.includes('liquor')) return '🍺';
  if (n.includes('pharma') || n.includes('medicine') || n.includes('drug') || n.includes('health') || n.includes('pill')) return '💊';
  if (n.includes('beauty') || n.includes('cosmetic') || n.includes('skin') || n.includes('care')) return '💄';
  if (n.includes('phone') || n.includes('tech') || n.includes('electronic') || n.includes('digital') || n.includes('computer')) return '📱';
  if (n.includes('cloth') || n.includes('fashion') || n.includes('wear') || n.includes('shirt') || n.includes('apparel')) return '👕';
  if (n.includes('shoe') || n.includes('footwear')) return '👟';
  if (n.includes('grocery') || n.includes('market') || n.includes('super')) return '🛒';
  if (n.includes('fruit') || n.includes('fresh') || n.includes('veg')) return '🍎';
  if (n.includes('book') || n.includes('stationery') || n.includes('paper')) return '📚';
  return '🏷️';
};

const PosCatalog = ({
  products,
  categories,
  selectedCategory,
  setSelectedCategory,
  searchProductKeyword,
  setSearchProductKeyword,
  searchInputRef,
  onBarcodeScanSubmit,
  onAddToCart,
  loadingProducts,
  onOpenManualAddProduct,
  catalogViewMode = 'grid',
  setCatalogViewMode,
  khrExchangeRate = 4200,
  allowOverselling = false,
  themeMode,
  adminTheme,
  customSettings,
  t,
  isPhone = false,
  isTablet = false,
  bottomClearancePx = 0,
}) => {
  // POS strictly runs in clean default light theme (like website default)
  const isDark = false;
  const primaryColor = '#2F6FED';
  const borderRadius = 10;
  const cardBorderRadius = 12;
  const categoryScrollRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  // Deduplicate products defensively by unique id or code
  const uniqueProducts = React.useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const p of products || []) {
      const key = p.id ?? p.code;
      if (!seen.has(key)) {
        seen.add(key);
        list.push(p);
      }
    }
    return list;
  }, [products]);

  // Check category track scrollability
  const checkCategoryScroll = useCallback(() => {
    const el = categoryScrollRef.current;
    if (el) {
      setCanScrollLeft(el.scrollLeft > 6);
      setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 6);
    }
  }, []);

  useEffect(() => {
    checkCategoryScroll();
    window.addEventListener('resize', checkCategoryScroll);
    return () => window.removeEventListener('resize', checkCategoryScroll);
  }, [categories, uniqueProducts, checkCategoryScroll]);

  const handleCategoryScroll = (distance) => {
    if (categoryScrollRef.current) {
      categoryScrollRef.current.scrollBy({ left: distance, behavior: 'smooth' });
      setTimeout(checkCategoryScroll, 200);
    }
  };

  // Filter products by selected category and search keyword
  const filteredProducts = uniqueProducts.filter((p) => {
    const matchCategory =
      !selectedCategory ||
      selectedCategory === 'all' ||
      String(p.category_id) === String(selectedCategory) ||
      (p.category_name && p.category_name.toLowerCase() === String(selectedCategory).toLowerCase());

    const keyword = searchProductKeyword.trim().toLowerCase();
    const matchKeyword =
      !keyword ||
      (p.name && p.name.toLowerCase().includes(keyword)) ||
      (p.code && p.code.toLowerCase().includes(keyword)) ||
      (p.barcode && p.barcode.toLowerCase().includes(keyword));

    return matchCategory && matchKeyword;
  });

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: adminTheme?.isTransparent ? 'transparent' : (isDark ? '#090d16' : '#f8fafc'),
      }}
    >
      {/* 1. TOP SEARCH & SCANNER TOOLBAR */}
      <div
        style={{
          padding: isPhone ? '10px 10px' : '12px 16px',
          background: adminTheme?.isTransparent
            ? (adminTheme?.card || (isDark ? 'rgba(15, 23, 42, 0.75)' : 'rgba(255, 255, 255, 0.85)'))
            : (isDark ? (adminTheme?.headerBg || '#0f172a') : '#ffffff'),
          backdropFilter: adminTheme?.isTransparent ? `blur(${adminTheme?.glassBlur || 16}px)` : 'none',
          WebkitBackdropFilter: adminTheme?.isTransparent ? `blur(${adminTheme?.glassBlur || 16}px)` : 'none',
          borderBottom: `1px solid ${adminTheme?.border || (isDark ? 'rgba(51, 65, 85, 0.4)' : '#e2e8f0')}`,
          display: 'flex',
          gap: isPhone ? 6 : 10,
          alignItems: 'center',
        }}
      >
        {/* Barcode & Search Combined Input */}
        <Input
          ref={searchInputRef}
          size={isPhone ? 'middle' : 'large'}
          prefix={<BarcodeOutlined style={{ color: primaryColor, fontSize: isPhone ? 16 : 18, marginRight: isPhone ? 2 : 4 }} />}
          suffix={
            <Tooltip title="Press F2 to focus scanner">
              <span
                className="pos-kbd-hint"
                style={{
                  fontSize: 10.5,
                  fontWeight: 800,
                  padding: '2px 6px',
                  borderRadius: Math.min(6, borderRadius),
                  background: isDark ? '#334155' : `${primaryColor}15`,
                  color: isDark ? '#94a3b8' : primaryColor,
                }}
              >
                F2
              </span>
            </Tooltip>
          }
          placeholder={isPhone ? 'Search or scan...' : 'Scan barcode or type product name/code (Enter to add)...'}
          value={searchProductKeyword}
          onChange={(e) => setSearchProductKeyword(e.target.value)}
          onPressEnter={onBarcodeScanSubmit}
          allowClear
          style={{
            borderRadius: borderRadius,
            background: isDark ? 'rgba(255, 255, 255, 0.05)' : '#f8fafc',
            borderColor: adminTheme?.border || (isDark ? '#334155' : '#cbd5e1'),
            fontSize: 'clamp(12px, 1vw, 14px)',
          }}
        />

        {/* 1-Click Manual Add Item (F3) */}
        <Tooltip title="Manually Add Custom Item (F3)">
          <Button
            icon={<PlusCircleOutlined />}
            onClick={onOpenManualAddProduct}
            size={isPhone ? 'middle' : 'large'}
            style={{
              borderRadius: borderRadius,
              fontWeight: 600,
              fontSize: 'clamp(11.5px, 0.95vw, 14px)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              paddingInline: isPhone ? 10 : undefined,
              flexShrink: 0,
            }}
          >
            {isPhone ? 'Item' : 'Custom Item'}
          </Button>
        </Tooltip>

        {/* Grid vs List View Mode Toggle */}
        {setCatalogViewMode && (
          <Segmented
            value={catalogViewMode}
            onChange={setCatalogViewMode}
            options={[
              { value: 'grid', icon: <AppstoreOutlined /> },
              { value: 'list', icon: <BarsOutlined /> },
            ]}
            style={{
              background: isDark ? '#1e293b' : '#f1f5f9',
            }}
          />
        )}
      </div>

      {/* 2. CATEGORY PILL SCROLLBAR WITH SMOOTH SCROLL FUNCTION */}
      <div
        style={{
          position: 'relative',
          background: isDark ? 'rgba(15, 23, 42, 0.5)' : '#ffffff',
          borderBottom: `1px solid ${isDark ? 'rgba(51, 65, 85, 0.3)' : '#f1f5f9'}`,
          display: 'flex',
          alignItems: 'center',
        }}
      >
        {/* Scroll Left Button */}
        {canScrollLeft && (
          <Button
            shape="circle"
            size="small"
            icon={<LeftOutlined style={{ fontSize: 11 }} />}
            onClick={() => handleCategoryScroll(-240)}
            style={{
              position: 'absolute',
              left: 6,
              zIndex: 10,
              boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
              background: isDark ? '#1e293b' : '#ffffff',
              borderColor: isDark ? '#334155' : '#cbd5e1',
            }}
          />
        )}

        {/* Horizontal Category Scroll Track */}
        <div
          ref={categoryScrollRef}
          onScroll={checkCategoryScroll}
          onWheel={(e) => {
            if (e.deltaY !== 0) {
              e.currentTarget.scrollLeft += e.deltaY;
              checkCategoryScroll();
            }
          }}
          style={{
            padding: '10px 16px',
            display: 'flex',
            gap: 8,
            overflowX: 'auto',
            whiteSpace: 'nowrap',
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
            scrollBehavior: 'smooth',
            width: '100%',
          }}
        >
          <button
            type="button"
            className={`pos-category-pill ${selectedCategory === 'all' ? 'active' : ''}`}
            onClick={() => setSelectedCategory('all')}
            style={{
              padding: '6px 14px',
              borderRadius: 20,
              fontSize: 12.5,
              fontWeight: 700,
              cursor: 'pointer',
              border: selectedCategory === 'all' ? 'none' : isDark ? '1px solid rgba(255, 255, 255, 0.12)' : '1px solid rgba(226, 232, 240, 0.85)',
              background: selectedCategory === 'all' ? `linear-gradient(135deg, ${primaryColor}, #5B8DEF)` : isDark ? '#1e293b' : '#ffffff',
              color: selectedCategory === 'all' ? '#ffffff' : isDark ? '#cbd5e1' : '#475569',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              flexShrink: 0,
            }}
          >
            <span>🌟 All Items</span>
            <span
              style={{
                fontSize: 10.5,
                padding: '1px 6px',
                borderRadius: 10,
                background: selectedCategory === 'all' ? 'rgba(255,255,255,0.28)' : isDark ? 'rgba(255,255,255,0.1)' : 'rgba(47, 111, 237, 0.08)',
                color: selectedCategory === 'all' ? '#ffffff' : primaryColor,
                fontWeight: 800,
              }}
            >
              {uniqueProducts.length}
            </span>
          </button>

          {categories
            .filter((cat) => cat.id !== 'all' && cat.name?.toLowerCase() !== 'all items')
            .map((cat) => {
              const isSelected = String(selectedCategory) === String(cat.id);
              const count = uniqueProducts.filter(
                (p) => String(p.category_id) === String(cat.id) || (p.category_name && p.category_name.toLowerCase() === cat.name?.toLowerCase())
              ).length;
              const emoji = getCategoryEmoji(cat.name);

              return (
                <button
                  key={cat.id}
                  type="button"
                  className={`pos-category-pill ${isSelected ? 'active' : ''}`}
                  onClick={() => setSelectedCategory(cat.id)}
                  style={{
                    padding: '6px 14px',
                    borderRadius: 20,
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: isSelected ? 'none' : isDark ? '1px solid rgba(255, 255, 255, 0.12)' : '1px solid rgba(226, 232, 240, 0.85)',
                    background: isSelected ? `linear-gradient(135deg, ${primaryColor}, #5B8DEF)` : isDark ? '#1e293b' : '#ffffff',
                    color: isSelected ? '#ffffff' : isDark ? '#cbd5e1' : '#475569',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    flexShrink: 0,
                  }}
                >
                  <span>{emoji} {cat.name}</span>
                  <span
                    style={{
                      fontSize: 10.5,
                      padding: '1px 6px',
                      borderRadius: 10,
                      background: isSelected ? 'rgba(255,255,255,0.28)' : isDark ? 'rgba(255,255,255,0.1)' : 'rgba(47, 111, 237, 0.08)',
                      color: isSelected ? '#ffffff' : primaryColor,
                      fontWeight: 800,
                    }}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
        </div>

        {/* Scroll Right Button */}
        {canScrollRight && (
          <Button
            shape="circle"
            size="small"
            icon={<RightOutlined style={{ fontSize: 11 }} />}
            onClick={() => handleCategoryScroll(240)}
            style={{
              position: 'absolute',
              right: 6,
              zIndex: 10,
              boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
              background: isDark ? '#1e293b' : '#ffffff',
              borderColor: isDark ? '#334155' : '#cbd5e1',
            }}
          />
        )}
      </div>

      {/* 3. PRODUCT CATALOG GRID / LIST */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: isPhone ? '10px 10px' : isTablet ? '12px 14px' : 16,
          paddingBottom: (isPhone ? 12 : 16) + bottomClearancePx,
        }}
      >
        {loadingProducts ? (
          <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
            <Spin size="large" />
            <span style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>Loading catalog...</span>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Empty
              description="No products found in this category"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          </div>
        ) : catalogViewMode === 'list' ? (
          /* Enlarged, Spacious, Informative List Mode */
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {filteredProducts.map((p) => {
              const qty = parseFloat(p.quantity ?? 0);
              const isServiceOrDigital = p.type === 'service' || p.type === 'digital';
              const tracksStock = p.tracks_stock !== undefined
                ? Boolean(p.tracks_stock)
                : (isServiceOrDigital ? Number(p.track_quantity) === 1 : Number(p.track_quantity ?? 1) !== 0);
              const isUntrackedService = !tracksStock;
              const canOversell = Boolean(isUntrackedService || allowOverselling || p.can_oversell);
              const hasNoStock = tracksStock && qty <= 0;
              const isBlocked = hasNoStock && !canOversell;
              const isLowStock = tracksStock && !hasNoStock && qty < 10;
              const khrPrice = Math.round((parseFloat(p.price) || 0) * khrExchangeRate);
              const fallbackEmoji = getCategoryEmoji(p.category_name);

              return (
                <div
                  key={p.id}
                  onClick={() => !isBlocked && onAddToCart(p)}
                  className={`pos-press pos-list-item-row ${!isBlocked ? 'pos-product-card' : ''}`}
                  style={{
                    padding: isPhone ? '10px 12px' : '12px 16px',
                    borderRadius: cardBorderRadius,
                    background: adminTheme?.isTransparent
                      ? (adminTheme?.card || (isDark ? 'rgba(15, 23, 42, 0.75)' : 'rgba(255, 255, 255, 0.85)'))
                      : (isDark ? (adminTheme?.cardBg || '#0f172a') : '#ffffff'),
                    backdropFilter: adminTheme?.isTransparent ? `blur(${adminTheme?.glassBlur || 12}px)` : 'none',
                    WebkitBackdropFilter: adminTheme?.isTransparent ? `blur(${adminTheme?.glassBlur || 12}px)` : 'none',
                    border: `1px solid ${adminTheme?.border || (isDark ? '#1e293b' : '#e2e8f0')}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: isPhone ? 10 : 12,
                    cursor: isBlocked ? 'not-allowed' : 'pointer',
                    opacity: isBlocked ? 0.45 : 1,
                    transition: 'all 0.18s ease',
                    boxShadow: isDark ? 'none' : '0 2px 8px rgba(0,0,0,0.02)',
                  }}
                >
                  {/* Left Column: Larger 56px Thumbnail & Rich Product Info */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: isPhone ? 10 : 14, flex: 1, minWidth: 0, paddingRight: isPhone ? 0 : 12 }}>
                    <div
                      style={{
                        width: isPhone ? 46 : 56,
                        height: isPhone ? 46 : 56,
                        minWidth: isPhone ? 46 : 56,
                        borderRadius: 12,
                        background: isDark ? '#1e293b' : '#f8fafc',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: isPhone ? 22 : 26,
                        overflow: 'hidden',
                        border: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
                      }}
                    >
                      {p.image_url ? (
                        <img
                          src={p.image_url}
                          alt={p.name}
                          className="pos-card-img"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = '/assets/uploads/no_image.png';
                          }}
                        />
                      ) : (
                        <span>{fallbackEmoji}</span>
                      )}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 14.5,
                          fontWeight: 700,
                          color: isDark ? '#f8fafc' : '#0f172a',
                          lineHeight: 1.3,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {p.name}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>{p.code}</span>
                        {p.category_name && (
                          <Tag style={{ fontSize: 11, borderRadius: 6, margin: 0, padding: '0 7px', background: isDark ? '#1e293b' : '#f1f5f9' }}>
                            {p.category_name}
                          </Tag>
                        )}
                        {p.unit_name && (
                          <Tag color="cyan" style={{ fontSize: 11, borderRadius: 6, margin: 0, padding: '0 7px' }}>
                            Unit: {p.unit_name}
                          </Tag>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Column: In-Stock Tag, Large Price, + Add Button */}
                  <div className="pos-list-item-actions" style={{ display: 'flex', alignItems: 'center', gap: isPhone ? 10 : 16, flexShrink: 0, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        padding: '3px 10px',
                        borderRadius: 20,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        background: isBlocked
                          ? 'rgba(239, 68, 68, 0.12)'
                          : isUntrackedService
                          ? 'rgba(99, 102, 241, 0.12)'
                          : qty < 0
                          ? 'rgba(239, 68, 68, 0.12)'
                          : hasNoStock
                          ? 'rgba(245, 158, 11, 0.12)'
                          : isLowStock
                          ? 'rgba(245, 158, 11, 0.12)'
                          : 'rgba(16, 185, 129, 0.12)',
                        color: isBlocked
                          ? '#ef4444'
                          : isUntrackedService
                          ? '#4f46e5'
                          : qty < 0
                          ? '#dc2626'
                          : hasNoStock
                          ? '#d97706'
                          : isLowStock
                          ? '#d97706'
                          : '#059669',
                        border: `1px solid ${
                          isBlocked
                            ? '#fca5a5'
                            : isUntrackedService
                            ? '#c7d2fe'
                            : qty < 0
                            ? '#fca5a5'
                            : hasNoStock
                            ? '#fcd34d'
                            : isLowStock
                            ? '#fcd34d'
                            : '#86efac'
                        }`,
                      }}
                    >
                      <span
                        className={!isBlocked && !hasNoStock && !isLowStock ? 'pos-pulse-dot' : ''}
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: '50%',
                          background: isBlocked
                            ? '#ef4444'
                            : isUntrackedService
                            ? '#4f46e5'
                            : qty < 0
                            ? '#dc2626'
                            : hasNoStock
                            ? '#d97706'
                            : isLowStock
                            ? '#d97706'
                            : '#10b981',
                        }}
                      />
                      {isBlocked
                        ? (qty < 0 ? `Sold Out (${qty})` : 'Sold Out')
                        : isUntrackedService
                        ? 'Service'
                        : qty < 0
                        ? `${qty} (Oversold)`
                        : hasNoStock
                        ? `${qty} (Oversell)`
                        : isLowStock
                        ? `⚡ ${qty} left`
                        : `${qty} in stock`}
                    </span>

                    <div style={{ textAlign: 'right', minWidth: isPhone ? 70 : 85 }}>
                      <div style={{ fontSize: 'clamp(14.5px, 1.25vw, 17px)', fontWeight: 900, color: primaryColor }}>${parseFloat(p.price || 0).toFixed(2)}</div>
                      <div style={{ fontSize: 'clamp(10px, 0.85vw, 11px)', color: '#94a3b8', fontWeight: 600 }}>៛{khrPrice.toLocaleString()}</div>
                    </div>

                    <Button
                      type="primary"
                      icon={<PlusOutlined />}
                      disabled={isBlocked}
                      className="pos-add-btn"
                      style={{
                        background: `linear-gradient(135deg, ${primaryColor} 0%, #5B8DEF 100%)`,
                        border: 'none',
                        borderRadius: Math.min(10, borderRadius),
                        fontWeight: 700,
                        height: isPhone ? 34 : 38,
                        padding: isPhone ? '0 10px' : '0 14px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        boxShadow: `0 3px 10px ${primaryColor}48`,
                      }}
                    >
                      Add
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Grid Mode - Creative Tactile Product Cards */
          <div className="pos-catalog-grid">
            {filteredProducts.map((p) => {
              const qty = parseFloat(p.quantity ?? 0);
              const isServiceOrDigital = p.type === 'service' || p.type === 'digital';
              const tracksStock = p.tracks_stock !== undefined
                ? Boolean(p.tracks_stock)
                : (isServiceOrDigital ? Number(p.track_quantity) === 1 : Number(p.track_quantity ?? 1) !== 0);
              const isUntrackedService = !tracksStock;
              const canOversell = Boolean(isUntrackedService || allowOverselling || p.can_oversell);
              const hasNoStock = tracksStock && qty <= 0;
              const isBlocked = hasNoStock && !canOversell;
              const isLowStock = tracksStock && !hasNoStock && qty < 10;
              const khrPrice = Math.round((parseFloat(p.price) || 0) * khrExchangeRate);
              const fallbackEmoji = getCategoryEmoji(p.category_name);

              return (
                <div
                  key={p.id}
                  onClick={() => !isBlocked && onAddToCart(p)}
                  className={`pos-press ${!isBlocked ? 'pos-product-card' : ''}`}
                  style={{
                    borderRadius: cardBorderRadius,
                    background: adminTheme?.isTransparent
                      ? (adminTheme?.card || (isDark ? 'rgba(15, 23, 42, 0.75)' : 'rgba(255, 255, 255, 0.85)'))
                      : (isDark ? (adminTheme?.cardBg || '#0f172a') : '#ffffff'),
                    backdropFilter: adminTheme?.isTransparent ? `blur(${adminTheme?.glassBlur || 12}px)` : 'none',
                    WebkitBackdropFilter: adminTheme?.isTransparent ? `blur(${adminTheme?.glassBlur || 12}px)` : 'none',
                    border: `1px solid ${adminTheme?.border || (isDark ? 'rgba(51, 65, 85, 0.4)' : '#e2e8f0')}`,
                    padding: 'var(--pos-card-pad, 10px)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    cursor: isBlocked ? 'not-allowed' : 'pointer',
                    opacity: isBlocked ? 0.45 : 1,
                    position: 'relative',
                    overflow: 'hidden',
                    boxShadow: isDark ? '0 4px 12px rgba(0,0,0,0.2)' : '0 2px 8px rgba(0,0,0,0.03)',
                  }}
                >
                  {/* Stock Level Badge */}
                  <div style={{ position: 'absolute', top: 8, right: 8, zIndex: 2 }}>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: 12,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        background: isBlocked
                          ? 'rgba(239, 68, 68, 0.15)'
                          : isUntrackedService
                          ? 'rgba(99, 102, 241, 0.15)'
                          : qty < 0
                          ? 'rgba(239, 68, 68, 0.16)'
                          : hasNoStock
                          ? 'rgba(245, 158, 11, 0.15)'
                          : isLowStock
                          ? 'rgba(245, 158, 11, 0.15)'
                          : 'rgba(16, 185, 129, 0.15)',
                        color: isBlocked
                          ? '#ef4444'
                          : isUntrackedService
                          ? '#4f46e5'
                          : qty < 0
                          ? '#dc2626'
                          : hasNoStock
                          ? '#d97706'
                          : isLowStock
                          ? '#d97706'
                          : '#059669',
                        backdropFilter: 'blur(4px)',
                        border: `1px solid ${
                          isBlocked
                            ? '#fca5a5'
                            : isUntrackedService
                            ? '#c7d2fe'
                            : qty < 0
                            ? '#fca5a5'
                            : hasNoStock
                            ? '#fcd34d'
                            : isLowStock
                            ? '#fcd34d'
                            : '#86efac'
                        }`,
                      }}
                    >
                      <span
                        className={!isBlocked && !hasNoStock && !isLowStock ? 'pos-pulse-dot' : ''}
                        style={{
                          width: 5,
                          height: 5,
                          borderRadius: '50%',
                          background: isBlocked
                            ? '#ef4444'
                            : isUntrackedService
                            ? '#4f46e5'
                            : qty < 0
                            ? '#dc2626'
                            : hasNoStock
                            ? '#d97706'
                            : isLowStock
                            ? '#d97706'
                            : '#10b981',
                        }}
                      />
                      {isBlocked
                        ? (qty < 0 ? `Sold Out (${qty})` : 'Sold Out')
                        : isUntrackedService
                        ? 'Service'
                        : qty < 0
                        ? `${qty}`
                        : hasNoStock
                        ? `${qty}`
                        : isLowStock
                        ? `⚡ ${qty}`
                        : `${qty}`}
                    </span>
                  </div>

                  {/* Thumbnail Container */}
                  <div
                    style={{
                      height: 'var(--pos-card-img-h, 96px)',
                      borderRadius: 12,
                      background: isDark ? '#1e293b' : '#f8fafc',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                      marginBottom: isPhone ? 6 : 8,
                      border: `1px solid ${isDark ? '#334155' : '#f1f5f9'}`,
                    }}
                  >
                    {p.image_url ? (
                      <img
                        src={p.image_url}
                        alt={p.name}
                        className="pos-card-img"
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/assets/uploads/no_image.png';
                        }}
                      />
                    ) : (
                      <span style={{ fontSize: 'clamp(28px, 3vw, 36px)', opacity: 0.85 }}>{fallbackEmoji}</span>
                    )}
                  </div>

                  {/* Name and Code */}
                  <div style={{ flex: 1 }}>
                    <div
                      style={{
                        fontSize: 'clamp(12px, 1vw, 13.5px)',
                        fontWeight: 700,
                        color: isDark ? '#f8fafc' : '#0f172a',
                        lineHeight: 1.25,
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        minHeight: isPhone ? 30 : 34,
                      }}
                      title={p.name}
                    >
                      {p.name}
                    </div>
                    <div style={{ fontSize: 'clamp(10px, 0.85vw, 11px)', color: '#64748b', fontWeight: 600, marginTop: 2 }}>
                      {p.code}
                    </div>
                  </div>

                  {/* Price Tag & Tactile + Add Button */}
                  <div
                    style={{
                      marginTop: isPhone ? 6 : 8,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-end',
                      paddingTop: 6,
                      borderTop: `1px dashed ${isDark ? '#1e293b' : '#f1f5f9'}`,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 'clamp(14px, 1.2vw, 16px)', fontWeight: 900, color: primaryColor, lineHeight: 1 }}>
                        ${parseFloat(p.price || 0).toFixed(2)}
                      </div>
                      <div style={{ fontSize: 'clamp(9.5px, 0.8vw, 10.5px)', fontWeight: 600, color: '#94a3b8', marginTop: 2 }}>
                        ៛{khrPrice.toLocaleString()}
                      </div>
                    </div>

                    <div
                      className="pos-add-btn"
                      style={{
                        width: isPhone ? 26 : 30,
                        height: isPhone ? 26 : 30,
                        borderRadius: Math.min(10, borderRadius),
                        background: isBlocked
                          ? '#94a3b8'
                          : `linear-gradient(135deg, ${primaryColor} 0%, #5B8DEF 100%)`,
                        color: '#ffffff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: isPhone ? 12 : 14,
                        boxShadow: isBlocked ? 'none' : `0 3px 10px ${primaryColor}55`,
                        cursor: isBlocked ? 'not-allowed' : 'pointer',
                        pointerEvents: isBlocked ? 'none' : 'auto',
                        opacity: isBlocked ? 0.6 : 1,
                      }}
                    >
                      <PlusOutlined />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default PosCatalog;
