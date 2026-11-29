import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CloseOutlined,
  ClockCircleOutlined,
  HeartFilled,
  HeartOutlined,
  MinusOutlined,
  PlusOutlined,
  ShoppingCartOutlined,
} from '@ant-design/icons';
import TaobaoProductDetail from '../common/TaobaoProductDetail';

function isPlaceholderImage(src) {
  if (!src) return true;
  const normalized = String(src).toLowerCase();
  return normalized.includes('no_image.png') || normalized.includes('no-image');
}

function CompactEMenuProductView({
  product,
  storeName,
  tableNumber,
  diningOption,
  isFavorite = false,
  onToggleFavorite,
  inCartQty = 0,
  onClose,
  onAddToCart,
}) {
  const realUnits = useMemo(() => {
    const list =
      Array.isArray(product?.unit_prices) && product.unit_prices.length > 0
        ? product.unit_prices
        : Array.isArray(product?.units)
        ? product.units
        : [];
    return list.filter(Boolean);
  }, [product]);

  const realVariants = useMemo(
    () => (Array.isArray(product?.variants) ? product.variants.filter(Boolean) : []),
    [product]
  );

  const galleryImages = useMemo(() => {
    const raw = [
      product?.image,
      ...(Array.isArray(product?.images) ? product.images : []),
    ].filter((img) => Boolean(img) && !isPlaceholderImage(img));
    return Array.from(new Set(raw));
  }, [product]);

  const [selectedUnitIdx, setSelectedUnitIdx] = useState(0);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [imgError, setImgError] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const [descExpanded, setDescExpanded] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const selectedUnit = realUnits[selectedUnitIdx] || null;
  const selectedVariant = realVariants[selectedVariantIdx] || null;

  const basePrice = Number(product?.price || 0);
  const activePrice = useMemo(() => {
    if (realVariants.length > 0 && selectedVariant) {
      const vp = Number(selectedVariant.price);
      if (vp > 0) return vp;
    }
    if (realUnits.length > 1 && selectedUnit) {
      const up = Number(selectedUnit.price ?? selectedUnit.unit_price);
      if (up > 0) return up;
    }
    return basePrice;
  }, [basePrice, realUnits.length, realVariants.length, selectedUnit, selectedVariant]);

  const regularPrice = Number(
    product?.regularPrice || product?.regular_price || product?.original_price || 0
  );
  const hasRealPromo = Boolean(product?.isPromoActive && regularPrice > activePrice);
  const discountPct = hasRealPromo
    ? Math.max(1, Math.round(((regularPrice - activePrice) / regularPrice) * 100))
    : 0;

  // In Web eMenu, items rendered on the menu can be ordered even when ERP warehouse stock is <= 0 / -1.
  const hasTrackedStock =
    typeof product?.stockCount === 'number' && product.stockCount > 0;
  const stockLabel = hasTrackedStock ? 'In Stock' : 'Available';

  const unitLabel =
    selectedUnit?.unit_name || selectedUnit?.name || product?.unit || '';
  const description = (product?.description || '').trim();
  const hasDistinctDesc =
    description.length > 0 &&
    description.toLowerCase() !== String(product?.name || '').trim().toLowerCase();
  const isLongDesc = description.length > 110;

  const currentImage =
    !imgError && galleryImages[activeImgIdx] ? galleryImages[activeImgIdx] : null;

  const handleCloseClick = (e) => {
    e?.stopPropagation?.();
    onClose?.();
  };

  const handleConfirmAdd = () => {
    const variantParts = [];
    if (realUnits.length > 1 && unitLabel) variantParts.push(unitLabel);
    if (realVariants.length > 0 && selectedVariant) {
      const vName = selectedVariant.name || selectedVariant.sku;
      if (vName) variantParts.push(vName);
    }
    const variantLabel = variantParts.join(' · ');
    const trimmedNote = note.trim();
    const cartKey =
      variantLabel || trimmedNote
        ? `${product.id}::${variantLabel}::${trimmedNote}`
        : product.id;

    onAddToCart?.({
      ...product,
      id: product.id,
      cartKey,
      price: activePrice,
      unit_id: selectedUnit?.unit_id || selectedUnit?.id || product?.unit_id,
      unit_name: unitLabel || product?.unit_name || 'Pcs',
      variantLabel,
      note: trimmedNote,
      quantity,
      image: currentImage || product?.image,
    });
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={product?.name || 'Menu Item Details'}
      className="fixed inset-0 z-[1150] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/55 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[440px] lg:max-w-[480px] max-h-[88dvh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden flex flex-col"
      >
        {/* Mobile Sheet Drag Handle */}
        <div className="sm:hidden flex justify-center pt-2 pb-1 bg-white shrink-0">
          <span className="w-10 h-1 rounded-full bg-slate-200" />
        </div>
        {currentImage ? (
          /* Compact Photo Header */
          <div className="relative h-44 sm:h-52 lg:h-56 w-full bg-slate-100 shrink-0 overflow-hidden">
            <img
              src={currentImage}
              alt={product.name}
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-black/20 pointer-events-none" />

            <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 max-w-[66%]">
              {product.category && (
                <span className="px-2.5 py-0.5 rounded-full bg-black/55 text-white text-[10px] font-bold truncate">
                  {product.category}
                </span>
              )}
              {discountPct > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold shrink-0">
                  -{discountPct}%
                </span>
              )}
            </div>

            <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5">
              {onToggleFavorite && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavorite(e);
                  }}
                  aria-label={isFavorite ? 'Remove from favorites' : 'Save favorite'}
                  className="w-8 h-8 rounded-full bg-white/95 hover:bg-white text-slate-600 flex items-center justify-center shadow-sm transition cursor-pointer"
                >
                  {isFavorite ? (
                    <HeartFilled className="text-rose-500 text-xs" />
                  ) : (
                    <HeartOutlined className="text-slate-600 text-xs" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={handleCloseClick}
                aria-label="Close popup"
                className="w-8 h-8 rounded-full bg-white/95 hover:bg-white text-slate-700 hover:text-slate-900 flex items-center justify-center shadow-sm transition cursor-pointer"
              >
                <CloseOutlined style={{ fontSize: 12 }} />
              </button>
            </div>

            <div className="absolute bottom-2.5 left-3 right-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
              {product.time ? (
                <span className="px-2 py-0.5 rounded-full bg-white/95 text-slate-700 text-[10px] font-bold flex items-center gap-1 shadow-2xs">
                  <ClockCircleOutlined style={{ fontSize: 9 }} />
                  <span>{product.time}</span>
                </span>
              ) : (
                <span />
              )}

              {galleryImages.length > 1 && (
                <div className="flex items-center gap-1 bg-black/45 px-2 py-1 rounded-full pointer-events-auto">
                  {galleryImages.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`View photo ${idx + 1}`}
                      onClick={() => {
                        setActiveImgIdx(idx);
                        setImgError(false);
                      }}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        activeImgIdx === idx ? 'w-3.5 bg-white' : 'w-1.5 bg-white/55 hover:bg-white/80'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Ultra-Compact Clean Header Strip when no product photo is uploaded */
          <div className="px-4 py-3 bg-gradient-to-r from-emerald-50/90 via-teal-50/40 to-white border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              {product.category && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-800 text-white text-[10px] font-bold truncate max-w-[175px]">
                  {product.category}
                </span>
              )}
              {discountPct > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold shrink-0">
                  -{discountPct}%
                </span>
              )}
              {product.time && (
                <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200/80 text-slate-600 text-[10px] font-semibold inline-flex items-center gap-1 shrink-0">
                  <ClockCircleOutlined style={{ fontSize: 9 }} />
                  <span>{product.time}</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {onToggleFavorite && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavorite(e);
                  }}
                  aria-label={isFavorite ? 'Remove from favorites' : 'Save favorite'}
                  className="w-7 h-7 rounded-full bg-white border border-slate-200/80 hover:border-rose-200 flex items-center justify-center shadow-2xs transition cursor-pointer"
                >
                  {isFavorite ? (
                    <HeartFilled className="text-rose-500 text-xs" />
                  ) : (
                    <HeartOutlined className="text-slate-500 text-xs" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={handleCloseClick}
                aria-label="Close popup"
                className="w-7 h-7 rounded-full bg-white border border-slate-200/80 hover:bg-slate-100 text-slate-600 hover:text-slate-900 flex items-center justify-center shadow-2xs transition cursor-pointer"
              >
                <CloseOutlined style={{ fontSize: 11 }} />
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Compact Body */}
        <div className="p-3.5 sm:p-4 lg:p-5 space-y-2.5 sm:space-y-3 overflow-y-auto flex-1">
          {/* Title & Price Row */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h3 className="font-extrabold text-[15px] sm:text-[17px] lg:text-[18px] text-slate-900 leading-snug">
                {product.name}
              </h3>
              <div className="flex items-center gap-1.5 flex-wrap mt-1 text-[11px] sm:text-xs text-slate-500">
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  {stockLabel}
                </span>
                {(storeName || product.storeName) && (
                  <>
                    <span className="text-slate-300">•</span>
                    <span className="truncate max-w-[200px]">
                      {storeName || product.storeName}
                    </span>
                  </>
                )}
                {realUnits.length <= 1 && unitLabel && (
                  <>
                    <span className="text-slate-300">•</span>
                    <span>{unitLabel}</span>
                  </>
                )}
              </div>
            </div>

            <div className="text-right shrink-0">
              <div className="font-black text-lg sm:text-xl text-emerald-800 leading-none">
                ${activePrice.toFixed(2)}
              </div>
              {hasRealPromo && (
                <div className="text-[11px] sm:text-xs font-medium text-slate-400 line-through mt-0.5">
                  ${regularPrice.toFixed(2)}
                </div>
              )}
            </div>
          </div>

          {/* Concise Description */}
          {hasDistinctDesc && (
            <div className="text-xs sm:text-[13px] text-slate-500 leading-relaxed">
              <p className={!descExpanded && isLongDesc ? 'line-clamp-2' : ''}>
                {description}
              </p>
              {isLongDesc && (
                <button
                  type="button"
                  onClick={() => setDescExpanded((v) => !v)}
                  className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 mt-0.5 cursor-pointer"
                >
                  {descExpanded ? 'Show less' : 'Read more'}
                </button>
              )}
            </div>
          )}

          {/* Real Multi-Unit Options (only when >1 unit exists) */}
          {realUnits.length > 1 && (
            <div className="space-y-1.5 pt-0.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Unit / Size
              </div>
              <div className="flex flex-wrap gap-1.5">
                {realUnits.map((u, idx) => {
                  const uName = u.unit_name || u.name || u.code || `Option ${idx + 1}`;
                  const uPrice = Number(u.price ?? u.unit_price ?? basePrice);
                  const active = idx === selectedUnitIdx;
                  return (
                    <button
                      key={u.id || u.unit_id || idx}
                      type="button"
                      onClick={() => setSelectedUnitIdx(idx)}
                      className={`px-2.5 py-1 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        active
                          ? 'bg-emerald-800 text-white border-emerald-800 shadow-2xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-300'
                      }`}
                    >
                      {uName}
                      {uPrice > 0 && (
                        <span className={`ml-1 ${active ? 'text-emerald-100' : 'text-slate-400'}`}>
                          ${uPrice.toFixed(2)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Real Variants (only when defined in catalog) */}
          {realVariants.length > 0 && (
            <div className="space-y-1.5 pt-0.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Options
              </div>
              <div className="flex flex-wrap gap-1.5">
                {realVariants.map((v, idx) => {
                  const active = idx === selectedVariantIdx;
                  return (
                    <button
                      key={v.id || idx}
                      type="button"
                      onClick={() => setSelectedVariantIdx(idx)}
                      className={`px-2.5 py-1 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        active
                          ? 'bg-emerald-800 text-white border-emerald-800 shadow-2xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-300'
                      }`}
                    >
                      {v.name || v.sku || `Option ${idx + 1}`}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Single-Line Special Note */}
          <div className="pt-0.5">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Special note (e.g. less ice, no sugar)..."
              maxLength={120}
              className="w-full h-8 px-3 rounded-xl bg-slate-50 focus:bg-white border border-slate-200/90 focus:border-emerald-600 focus:outline-hidden text-xs text-slate-800 placeholder-slate-400 transition"
            />
          </div>
        </div>

        {/* Sticky Compact Footer */}
        <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 border-t border-slate-100 bg-slate-50/75 flex items-center justify-between gap-2.5 shrink-0">
          <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-0.5 shadow-2xs">
            <button
              type="button"
              disabled={quantity <= 1}
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="Decrease quantity"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-35 transition cursor-pointer"
            >
              <MinusOutlined style={{ fontSize: 10 }} />
            </button>
            <span className="w-7 text-center font-black text-xs sm:text-sm text-slate-900">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => q + 1)}
              aria-label="Increase quantity"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-emerald-800 hover:bg-emerald-50 transition cursor-pointer"
            >
              <PlusOutlined style={{ fontSize: 10 }} />
            </button>
          </div>

          <button
            type="button"
            onClick={handleConfirmAdd}
            className="flex-1 h-9 sm:h-10 px-3.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-xs sm:text-[13px] shadow-xs active:scale-[0.99] transition cursor-pointer flex items-center justify-center gap-1.5"
          >
            <ShoppingCartOutlined />
            <span>
              {`${inCartQty > 0 ? 'Add More' : 'Add to Order'} · $${(activePrice * quantity).toFixed(2)}`}
            </span>
          </button>
        </div>

        {(tableNumber || diningOption) && (
          <div className="px-3.5 sm:px-4 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] bg-emerald-50/70 border-t border-emerald-100/80 text-[10.5px] sm:text-[11px] font-semibold text-emerald-800 flex items-center justify-between">
            <span>
              {diningOption === 'Takeaway'
                ? '🛍️ Takeaway • Counter Pickup'
                : `${tableNumber || 'Table'} ${diningOption ? `• ${diningOption}` : ''}`}
            </span>
            {inCartQty > 0 && <span>{inCartQty} already in basket</span>}
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}

export default function ProductDetailModal({
  open,
  product,
  mode = 'taobao',
  storeName,
  tableNumber,
  diningOption,
  isFavorite,
  onToggleFavorite,
  inCartQty,
  onClose,
  onAddToCart,
  onBuyNow,
  triggerHaptic,
}) {
  if (!open || !product) return null;

  if (mode === 'emenu') {
    return (
      <CompactEMenuProductView
        key={product.id ?? product.code ?? product.name ?? 'emenu-item'}
        product={product}
        storeName={storeName}
        tableNumber={tableNumber}
        diningOption={diningOption}
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
        inCartQty={inCartQty}
        onClose={onClose}
        onAddToCart={onAddToCart}
      />
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[1100] flex items-end sm:items-center justify-center p-0 sm:p-3 bg-black/60 backdrop-blur-xs transition-opacity animate-fadeIn product-detail-modal-wrapper"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className="w-full max-w-[430px] sm:max-w-[440px] h-full sm:h-auto sm:max-h-[92vh] bg-white rounded-t-2xl sm:rounded-2xl overflow-y-auto overflow-x-hidden shadow-2xl flex flex-col border border-slate-200"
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
          onAddToCart={onAddToCart}
          onBuyNow={onBuyNow}
          isModal={true}
          isInModalContainer={true}
          forceLightMode={true}
          triggerHaptic={triggerHaptic}
        />
      </div>
    </div>
  );
}
