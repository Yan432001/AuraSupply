import React, { useState, useMemo, useEffect } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import axios from 'axios';
import {
  StarFilled,
  HeartOutlined,
  HeartFilled,
  EyeOutlined,
  ShoppingCartOutlined,
  CloseOutlined,
  PlusOutlined,
  MinusOutlined,
  CheckOutlined,
  ShopOutlined,
  ArrowLeftOutlined,
  SearchOutlined,
  FireOutlined,
  EnvironmentOutlined,
  ClockCircleOutlined,
  SendOutlined,
  DeleteOutlined,
  CameraOutlined,
  ReloadOutlined,
  PictureOutlined,
  BellOutlined,
  TableOutlined,
  SwapOutlined,
  AppstoreOutlined,
  CheckCircleOutlined,
  QrcodeOutlined,
} from '@ant-design/icons';
import { Button, message, Modal, Drawer, notification, Badge, Result, Tooltip, Spin } from 'antd';
import { fetchShops, fetchProducts, submitOrder } from '../utils/apiconfig';
import { useCart } from '../contexts/CartContext';
import { useAdminModules } from '../contexts/AdminModulesContext';
import MenuSearchBar, { HighlightMatch } from '../components/emenu/MenuSearchBar';
import OrderStatusMiniBanner from '../components/emenu/OrderStatusMiniBanner';
import ProductDetailModal from '../components/emenu/ProductDetailModal';
import { useFavorites } from '../hooks/useFavorites';
import { useHeaderHeight } from '../hooks/useHeaderHeight';
import { routeOrderToTelegramGroup } from '../data/telegramStoreGroupManager';
import {
  isImageDeleted,
  deleteProductImage,
  restoreProductImage,
} from '../data/menuImageManager';

const formatScannedTableLabel = (raw, isRoom = false) => {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return 'Table #06';
  if (/^\d+$/.test(cleaned)) {
    return `${isRoom ? 'Room' : 'Table'} #${cleaned.padStart(2, '0')}`;
  }
  return cleaned;
};

const getCategoryEmoji = (cat = '') => {
  const lower = String(cat || '').toLowerCase();
  if (lower.includes('coffee') || lower.includes('espresso') || lower.includes('latte')) return '☕';
  if (lower.includes('pastr') || lower.includes('bakery') || lower.includes('bread') || lower.includes('croissant')) return '🥐';
  if (lower.includes('brunch') || lower.includes('food') || lower.includes('meal') || lower.includes('rice') || lower.includes('noodle')) return '🍽️';
  if (lower.includes('dessert') || lower.includes('sweet') || lower.includes('cake')) return '🍰';
  if (lower.includes('juice') || lower.includes('smoothie') || lower.includes('drink') || lower.includes('soda')) return '🥤';
  return '🍵';
};

export default function WebEMenuPage() {
  const { storeSlug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const urlMode = String(
    searchParams.get('mode') || searchParams.get('type') || searchParams.get('dining') || ''
  )
    .trim()
    .toLowerCase();
  const urlCounter = searchParams.get('counter');
  const isTakeawayParam =
    urlMode === 'takeaway' || urlMode === 'pickup' || urlMode === 'to-go' || Boolean(urlCounter);
  const urlRoom = searchParams.get('room');
  const urlTable = searchParams.get('table') || searchParams.get('table_name') || urlRoom;
  const urlTableId = searchParams.get('tableId') || searchParams.get('table_id');
  const isRoomParam = Boolean(urlRoom);
  const isQrScanned = Boolean(urlTable || urlTableId || isTakeawayParam);
  const isPosMode = searchParams.get('pos') === 'true' || searchParams.get('pos') === '1';

  const { addItem, cartItems = [] } = useCart();
  const { isWebsiteOnline, isEmenuEnabled, websiteStatusLoaded } = useAdminModules();
  const { headerRef } = useHeaderHeight();

  const [dbStores, setDbStores] = useState([]);
  const [dbFoods, setDbFoods] = useState([]);
  const [dbTables, setDbTables] = useState([]);
  const [loading, setLoading] = useState(true);

  // Table & Dining Context
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [storeModalOpen, setStoreModalOpen] = useState(false);
  const [selectedTableId, setSelectedTableId] = useState(() => (urlTableId ? Number(urlTableId) || urlTableId : null));
  const [selectedTableFloor, setSelectedTableFloor] = useState('');
  const [takeawayGuestName, setTakeawayGuestName] = useState('');
  const [tableNumber, setTableNumber] = useState(() => {
    if (urlTable) {
      return formatScannedTableLabel(urlTable, isRoomParam);
    }
    return 'Table #06';
  });
  const [diningOption, setDiningOption] = useState(() => (isTakeawayParam ? 'Takeaway' : 'Dine-In'));

  useEffect(() => {
    if (isTakeawayParam) {
      setDiningOption('Takeaway');
    } else if (urlTable || urlTableId) {
      if (urlTable) setTableNumber(formatScannedTableLabel(urlTable, isRoomParam));
      if (urlTableId) setSelectedTableId(Number(urlTableId) || urlTableId);
      setDiningOption('Dine-In');
    }
  }, [urlTable, urlTableId, isRoomParam, isTakeawayParam]);

  // Fetch real restaurant tables so QR tableId/name resolves accurately & modal shows real tables
  useEffect(() => {
    let active = true;
    axios
      .get('/api/emenu/tables')
      .then((res) => {
        if (!active) return;
        const rows = res.data?.tables || [];
        if (Array.isArray(rows) && rows.length > 0) {
          setDbTables(rows);
          let matched = null;
          if (urlTableId) {
            matched = rows.find((t) => String(t.id) === String(urlTableId) || String(t.note_id) === String(urlTableId));
          }
          if (!matched && urlTable) {
            const normalized = String(urlTable).trim().toLowerCase();
            matched = rows.find((t) => String(t.name || '').trim().toLowerCase() === normalized);
          }
          if (matched) {
            setSelectedTableId(matched.id);
            setTableNumber(matched.name);
            setSelectedTableFloor(matched.floor_name || '');
          } else if (!urlTable && !urlTableId && rows[0]) {
            setSelectedTableId(rows[0].id);
            setTableNumber(rows[0].name);
            setSelectedTableFloor(rows[0].floor_name || '');
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [urlTableId, urlTable]);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    Promise.all([fetchShops(), fetchProducts({ limit: 150 })])
      .then(([sRes, pRes]) => {
        const rawStores = sRes?.data || sRes?.shops || sRes?.stores || (Array.isArray(sRes) ? sRes : []);
        if (Array.isArray(rawStores)) {
          setDbStores(rawStores);
        }
        const rawProds = pRes?.data || pRes?.products || (Array.isArray(pRes) ? pRes : []);
        if (Array.isArray(rawProds) && rawProds.length > 0) {
          const mapped = rawProds.map((p) => {
            const foundStore = rawStores.find((s) => Number(s.id) === Number(p.shop_id || p.biller_id));
            const promoPrice = Number(p.promo_price || 0);
            const regularPrice = Number(p.regular_price || p.price || 0);
            const effectivePrice = p.isPromoActive && promoPrice > 0 ? promoPrice : Number(p.price || 0);
            return {
              id: String(p.id),
              rawId: p.id,
              name: p.name,
              category: p.category || p.category_name || 'Specialty',
              price: effectivePrice,
              regularPrice,
              promo_price: promoPrice > 0 ? promoPrice : null,
              isPromoActive: Boolean(p.isPromoActive),
              originalPrice: p.original_price ? Number(p.original_price) : regularPrice,
              rating: Number(p.rating || 4.9),
              reviews: Number(p.reviews_count || p.reviews || 0),
              time: '10-15 min',
              image: p.image || '/assets/uploads/no_image.png',
              images: Array.isArray(p.images) ? p.images : undefined,
              code: p.code || p.barcode || '',
              unit: p.unit_name || p.unit || 'Pcs',
              unit_id: p.unit_id,
              unit_prices: Array.isArray(p.unit_prices) ? p.unit_prices : [],
              units: Array.isArray(p.units) ? p.units : [],
              variants: Array.isArray(p.variants) ? p.variants : [],
              inStock: p.inStock !== false,
              stockCount: typeof p.stockCount === 'number' ? p.stockCount : p.quantity,
              biller_id: p.biller_id || p.shop_id,
              storeSlug: foundStore?.slug || foundStore?.store_slug || p.shop?.slug || (p.biller_id ? `store-${p.biller_id}` : 'store'),
              storeName: foundStore?.name || p.storeName || p.brand || 'Aura Partner',
              description: p.details || p.description || p.product_details || p.name,
              badge: p.featured ? 'Chef Special' : undefined,
              nutrition: { calories: '320 kcal', prep: 'Artisan Batch' },
            };
          });
          setDbFoods(mapped);
        }
      })
      .catch((e) => console.warn('EMenu DB fetch error:', e))
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => { isMounted = false; };
  }, []);

  const activeFoods = dbFoods;

  // Only stores with per-store eMenu enabled can participate in /menu
  const emenuStores = useMemo(
    () => (dbStores || []).filter((s) => Boolean(Number(s?.emenu_enabled ?? 0))),
    [dbStores]
  );

  const explicitStore = useMemo(() => {
    if (!storeSlug) return null;
    return (
      dbStores.find(
        (s) => s.slug === storeSlug || s.store_slug === storeSlug || String(s.id) === String(storeSlug)
      ) || null
    );
  }, [storeSlug, dbStores]);

  // Active Store
  const currentSlug = useMemo(() => {
    if (storeSlug) return storeSlug;
    const preferred =
      emenuStores.find((s) => s.slug === 'aura-bakery' || s.store_slug === 'aura-bakery') ||
      emenuStores.find((s) => s.slug === 'aura-lounge' || s.store_slug === 'aura-lounge') ||
      emenuStores[0];
    return preferred?.slug || preferred?.store_slug || (preferred?.id ? String(preferred.id) : 'aura-bakery');
  }, [storeSlug, emenuStores]);

  const currentStore = useMemo(() => {
    if (storeSlug) return explicitStore || null;
    return (
      emenuStores.find(
        (s) => s.slug === currentSlug || s.store_slug === currentSlug || String(s.id) === String(currentSlug)
      ) ||
      emenuStores[0] ||
      null
    );
  }, [storeSlug, explicitStore, emenuStores, currentSlug]);

  // Categories dynamically extracted for current store
  const storeCategories = useMemo(() => {
    const foodsForStore = activeFoods.filter(
      (f) => f.storeSlug === currentSlug || (currentStore && Number(f.biller_id) === Number(currentStore.id))
    );
    const uniqueCats = Array.from(new Set(foodsForStore.map((f) => f.category).filter(Boolean)));
    return uniqueCats;
  }, [currentSlug, activeFoods, currentStore]);

  // Active category filter ('all' or specific category name)
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Favorites hook
  const { isFavorite, toggleFavorite } = useFavorites();
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);

  // Total favorites count for current store items
  const currentStoreFavoritesCount = useMemo(() => {
    const list = activeFoods.filter(
      (f) => f.storeSlug === currentSlug || (currentStore && Number(f.biller_id) === Number(currentStore.id))
    );
    return list.filter((f) => isFavorite(f.id)).length;
  }, [currentSlug, currentStore, isFavorite, activeFoods]);

  // Dynamic quick tags
  const categoryQuickTags = useMemo(() => {
    const foodsInCat = activeFoods.filter(
      (f) =>
        (f.storeSlug === currentSlug || (currentStore && Number(f.biller_id) === Number(currentStore.id))) &&
        (activeCategory === 'all' || f.category === activeCategory)
    );
    return foodsInCat.slice(0, 6).map((f) => f.name);
  }, [currentSlug, currentStore, activeCategory, activeFoods]);

  // Modal & Cart Drawer State
  const [quickViewItem, setQuickViewItem] = useState(null);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);

  // Local cart state
  const [localCart, setLocalCart] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('aura_web_emenu_cart') || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('aura_web_emenu_cart', JSON.stringify(localCart));
    } catch (_) {}
  }, [localCart]);

  const handleAddToCart = (item, quantity = 1) => {
    const itemKey = item.cartKey || item.id;
    setLocalCart((prev) => {
      const existing = prev.find((i) => (i.cartKey || i.id) === itemKey);
      if (existing) {
        return prev.map((i) =>
          (i.cartKey || i.id) === itemKey ? { ...i, quantity: i.quantity + quantity } : i
        );
      }
      return [
        ...prev,
        {
          id: item.id,
          cartKey: itemKey,
          name: item.name,
          price: Number(item.price),
          image: item.image,
          quantity,
          category: item.category,
          variantLabel: item.variantLabel || '',
          note: item.note || '',
          unit_id: item.unit_id,
          unit_name: item.unit_name,
          storeSlug: item.storeSlug || currentSlug,
        },
      ];
    });

    try {
      addItem?.({
        id: item.id,
        name: item.name,
        price: Number(item.price),
        image: item.image,
        quantity,
      });
    } catch (_) {}

    notification.success({
      message: <span className="font-bold text-sm text-slate-900">Added to Order</span>,
      description: (
        <div className="flex items-center gap-2.5 mt-1">
          <img src={item.image} alt="" className="w-9 h-9 rounded-lg object-cover border border-slate-200" />
          <div>
            <div className="font-semibold text-slate-800 text-xs">{item.name}</div>
            <div className="font-bold text-emerald-700 text-xs">${Number(item.price).toFixed(2)}</div>
          </div>
        </div>
      ),
      placement: 'bottomRight',
      duration: 2.5,
    });
  };

  const handleUpdateQuantity = (itemKeyOrId, delta) => {
    setLocalCart((prev) => {
      const hasExactKey = prev.some((i) => (i.cartKey || i.id) === itemKeyOrId);
      let updatedFallback = false;
      return prev
        .map((i) => {
          const key = i.cartKey || i.id;
          const isMatch = hasExactKey
            ? key === itemKeyOrId
            : !updatedFallback && i.id === itemKeyOrId;
          if (isMatch) {
            updatedFallback = true;
            const nextQty = i.quantity + delta;
            return nextQty > 0 ? { ...i, quantity: nextQty } : null;
          }
          return i;
        })
        .filter(Boolean);
    });
  };

  const getItemCartQuantity = (itemId) => {
    return localCart
      .filter((i) => i.id === itemId)
      .reduce((sum, i) => sum + (i.quantity || 0), 0);
  };

  const totalCartCount = useMemo(() => {
    return localCart.reduce((sum, i) => sum + i.quantity, 0);
  }, [localCart]);

  const cartTotalAmount = useMemo(() => {
    return localCart.reduce((sum, i) => sum + i.price * i.quantity, 0).toFixed(2);
  }, [localCart]);

  // Total foods count for active store
  const storeTotalFoodsCount = useMemo(() => {
    const list = activeFoods.filter(
      (f) => f.storeSlug === currentSlug || (currentStore && Number(f.biller_id) === Number(currentStore.id))
    );
    return list.length;
  }, [currentSlug, currentStore, activeFoods]);

  // Filter foods based on store, category, favorites, and search query
  const displayedFoods = useMemo(() => {
    let list = activeFoods.filter(
      (f) => f.storeSlug === currentSlug || (currentStore && Number(f.biller_id) === Number(currentStore.id))
    );

    if (showFavoritesOnly) {
      list = list.filter((f) => isFavorite(f.id));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (f) =>
          (f.name || '').toLowerCase().includes(q) ||
          (f.category || '').toLowerCase().includes(q) ||
          (f.description || '').toLowerCase().includes(q)
      );
    } else if (activeCategory !== 'all' && !showFavoritesOnly) {
      list = list.filter((f) => f.category === activeCategory);
    }

    return list;
  }, [currentSlug, activeCategory, searchQuery, showFavoritesOnly, isFavorite, activeFoods, currentStore]);

  const handleCallWaiter = () => {
    message.success(`A staff member has been notified for ${tableNumber}! Please wait a moment.`);
  };

  // eMenu runs completely independently from the E-commerce Website module:
  // Wait for live /api/public/website-status before showing a disabled notice on fresh devices.
  if (!websiteStatusLoaded && !isEmenuEnabled) {
    return (
      <div className="bg-[#FAF9F6] min-h-screen flex items-center justify-center p-6">
        <Spin size="large" tip="Loading Digital eMenu..." />
      </div>
    );
  }

  if (!isEmenuEnabled) {
    return (
      <div className="bg-[#FAF9F6] min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
          <Result
            status="warning"
            title="eMenu Module Is Disabled"
            subTitle="Digital eMenu is currently turned off in Admin Module Settings. Enable the eMenu module independently in Modules Switchboard to view digital restaurant and cafe menus."
            extra={[
              isWebsiteOnline ? (
                <Button key="home" type="primary" onClick={() => navigate('/')}>
                  Return to Website Home
                </Button>
              ) : (
                <Button key="modules" type="primary" onClick={() => navigate('/admins/modules')}>
                  Open Modules Switchboard
                </Button>
              ),
            ]}
          />
        </div>
      </div>
    );
  }

  if (!loading && ((storeSlug && (!currentStore || !currentStore.emenu_enabled)) || (!storeSlug && emenuStores.length === 0))) {
    const firstEnabledSlug = emenuStores[0]?.slug || emenuStores[0]?.store_slug || emenuStores[0]?.id;
    return (
      <div className="bg-[#FAF9F6] min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
          <Result
            status="info"
            title={
              currentStore && !currentStore.emenu_enabled
                ? `eMenu Is Disabled for ${currentStore.name}`
                : 'eMenu Unavailable'
            }
            subTitle={
              currentStore && !currentStore.emenu_enabled
                ? 'This store does not have eMenu ordering enabled yet. Enable eMenu for this store in Admin Branches.'
                : 'No stores currently have eMenu enabled. Enable eMenu on a store in Admin Branches settings.'
            }
            extra={[
              firstEnabledSlug ? (
                <Button key="other" type="primary" onClick={() => navigate(`/menu/${firstEnabledSlug}`)}>
                  Open Available eMenu
                </Button>
              ) : null,
              currentStore && isWebsiteOnline ? (
                <Button key="store" onClick={() => navigate(`/shops/${currentStore.id}`)}>
                  Visit Storefront
                </Button>
              ) : null,
              isWebsiteOnline ? (
                <Button key="home" onClick={() => navigate('/')}>
                  Back to Home
                </Button>
              ) : (
                <Button key="branches" onClick={() => navigate('/admins/branches')}>
                  Manage Store eMenu
                </Button>
              ),
            ].filter(Boolean)}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="emenu-responsive-root bg-[#FAF9F6] min-h-screen text-slate-800 font-sans antialiased">
      {/* 1. RESPONSIVE STICKY HEADER (Phone / iPad / PC) */}
      <header
        ref={headerRef}
        className="sticky top-0 z-[100] bg-white/95 backdrop-blur-md border-b border-slate-200/80 transition-all shadow-2xs"
      >
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3">
          {/* Row 1: Primary Brand + Actions */}
          <div className="flex items-center justify-between gap-2 sm:gap-4">
            {/* Left: Back / Store Icon + Store Name + (Desktop Table/Mode row) */}
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => {
                  if (isPosMode) {
                    navigate('/admins?module=pos');
                  } else if (isWebsiteOnline) {
                    navigate('/');
                  } else {
                    setStoreModalOpen(true);
                  }
                }}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition cursor-pointer shrink-0 active:scale-95"
                title={
                  isPosMode
                    ? 'Return to Admin POS Terminal'
                    : isWebsiteOnline
                    ? 'Return to Website Home'
                    : 'Switch eMenu Store'
                }
              >
                {isPosMode || isWebsiteOnline ? (
                  <ArrowLeftOutlined style={{ fontSize: 13 }} />
                ) : (
                  <ShopOutlined style={{ fontSize: 15 }} />
                )}
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                  <span className="emenu-t-brand font-extrabold text-slate-900 tracking-tight truncate">
                    {currentStore?.name || 'Aura Botanical Lounge'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setStoreModalOpen(true)}
                    className="emenu-t-2xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2 sm:px-2.5 py-0.5 rounded-full border border-emerald-200/70 transition cursor-pointer inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                  >
                    <span className="sm:hidden">Switch</span>
                    <span className="hidden sm:inline">Switch Store</span>
                    <SwapOutlined style={{ fontSize: 9 }} />
                  </button>
                </div>

                {/* Desktop-only Inline Table / Dining Switcher */}
                <div className="hidden lg:flex items-center gap-2 mt-0.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setTableModalOpen(true)}
                    className="emenu-t-xs font-semibold text-slate-500 hover:text-emerald-700 flex items-center gap-1.5 transition cursor-pointer"
                    title="Click to change table or dining mode"
                  >
                    <span
                      className={`w-2 h-2 rounded-full animate-pulse ${
                        diningOption === 'Takeaway' ? 'bg-orange-500' : 'bg-emerald-500'
                      }`}
                    />
                    <span className="font-bold text-slate-700">
                      {diningOption === 'Takeaway' ? '🛍️ Takeaway' : tableNumber}
                    </span>
                    <span>•</span>
                    <span>{diningOption === 'Takeaway' ? 'Counter Pickup' : diningOption}</span>
                    <span className="emenu-t-2xs text-slate-400 underline">(Change)</span>
                  </button>
                  <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200/80">
                    <button
                      type="button"
                      onClick={() => setDiningOption('Dine-In')}
                      className={`px-2 py-0.5 rounded-md emenu-t-2xs font-bold transition cursor-pointer ${
                        diningOption === 'Dine-In'
                          ? 'bg-emerald-700 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      🍽️ Dine-In
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiningOption('Takeaway')}
                      className={`px-2 py-0.5 rounded-md emenu-t-2xs font-bold transition cursor-pointer ${
                        diningOption === 'Takeaway'
                          ? 'bg-orange-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      🛍️ Takeaway
                    </button>
                  </div>
                  {isPosMode && (
                    <span className="emenu-t-2xs font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                      POS Linked
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Search (iPad/PC) + Call Staff + Basket Trigger */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 lg:gap-3 shrink-0">
              {/* Search Input in Top Bar (iPad & PC) */}
              <div className="hidden md:flex items-center relative w-48 lg:w-64 xl:w-80">
                <input
                  type="text"
                  placeholder="Search menu items..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="emenu-t-sm w-full bg-slate-100/90 hover:bg-slate-100 focus:bg-white text-slate-800 placeholder-slate-400 pl-8 pr-7 py-2 rounded-xl border border-transparent focus:border-emerald-600 focus:outline-hidden transition shadow-2xs"
                />
                <SearchOutlined className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <CloseOutlined style={{ fontSize: 10 }} />
                  </button>
                )}
              </div>

              {/* Call Waiter Button (Compact icon on Phone when Dine-In, labeled on iPad/PC) */}
              {diningOption === 'Dine-In' && (
                <button
                  type="button"
                  onClick={handleCallWaiter}
                  className="flex items-center justify-center gap-1.5 w-8 h-8 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200/80 text-amber-800 emenu-t-xs font-bold transition cursor-pointer active:scale-95"
                  title="Notify staff at your table"
                  aria-label="Call Staff"
                >
                  <BellOutlined style={{ fontSize: 14 }} />
                  <span className="hidden sm:inline">Call Staff</span>
                </button>
              )}

              {/* Cart / Basket Button */}
              <button
                type="button"
                onClick={() => setCartDrawerOpen(true)}
                className="flex items-center gap-1.5 sm:gap-2 bg-slate-900 hover:bg-emerald-800 text-white px-2.5 sm:px-3.5 lg:px-4 py-1.5 sm:py-2 rounded-xl font-bold emenu-t-xs shadow-md shadow-slate-900/10 active:scale-95 transition cursor-pointer"
              >
                <ShoppingCartOutlined style={{ fontSize: 14 }} />
                <span className="hidden sm:inline">Basket</span>
                <span className="bg-emerald-500 text-white min-w-[20px] text-center px-1.5 py-0.5 rounded-full emenu-t-2xs font-black">
                  {totalCartCount}
                </span>
                {totalCartCount > 0 && (
                  <span className="font-extrabold text-emerald-300 hidden md:inline">
                    ${cartTotalAmount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Row 2 (Phone & iPad < 1024px): Clean Single-Line Table / Mode Context Bar */}
          <div className="flex lg:hidden items-center justify-between gap-2 mt-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setTableModalOpen(true)}
              className="emenu-t-xs font-semibold text-slate-600 hover:text-emerald-700 flex items-center gap-1.5 min-w-0 truncate cursor-pointer"
              title="Click to change table or dining mode"
            >
              <span
                className={`w-2 h-2 rounded-full animate-pulse shrink-0 ${
                  diningOption === 'Takeaway' ? 'bg-orange-500' : 'bg-emerald-500'
                }`}
              />
              <span className="font-bold text-slate-800 truncate">
                {diningOption === 'Takeaway' ? '🛍️ Takeaway Pickup' : tableNumber}
              </span>
              {diningOption === 'Dine-In' && selectedTableFloor && (
                <span className="hidden sm:inline text-slate-400 truncate">• {selectedTableFloor}</span>
              )}
              <span className="emenu-t-2xs text-emerald-700 font-bold underline shrink-0">Change</span>
            </button>

            <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200/80 shrink-0">
              <button
                type="button"
                onClick={() => setDiningOption('Dine-In')}
                className={`px-2 sm:px-2.5 py-1 rounded-md emenu-t-2xs font-bold transition cursor-pointer whitespace-nowrap ${
                  diningOption === 'Dine-In'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                🍽️ Dine-In
              </button>
              <button
                type="button"
                onClick={() => setDiningOption('Takeaway')}
                className={`px-2 sm:px-2.5 py-1 rounded-md emenu-t-2xs font-bold transition cursor-pointer whitespace-nowrap ${
                  diningOption === 'Takeaway'
                    ? 'bg-orange-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                🛍️ Takeaway
              </button>
            </div>
          </div>
        </div>

        {/* Row 3 (Phone & iPad < 1024px): Sticky Horizontal Category Pill Bar */}
        <div className="lg:hidden border-t border-slate-100 bg-white/95">
          <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-2 flex items-center gap-1.5 sm:gap-2 overflow-x-auto emenu-no-scrollbar">
            {/* All Items Pill */}
            <button
              type="button"
              onClick={() => {
                setShowFavoritesOnly(false);
                setActiveCategory('all');
                setSearchQuery('');
              }}
              className={`emenu-t-xs shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-bold transition cursor-pointer whitespace-nowrap active:scale-95 ${
                !showFavoritesOnly && activeCategory === 'all'
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'bg-slate-100/90 text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <AppstoreOutlined style={{ fontSize: 11 }} />
              <span>All</span>
              <span
                className={`emenu-t-2xs px-1.5 py-0.2 rounded-full font-extrabold ${
                  !showFavoritesOnly && activeCategory === 'all'
                    ? 'bg-white/20 text-white'
                    : 'bg-white text-slate-500'
                }`}
              >
                {storeTotalFoodsCount}
              </span>
            </button>

            {/* Dynamic Category Pills */}
            {storeCategories.map((cat) => {
              const isActive = !showFavoritesOnly && activeCategory === cat;
              const catCount = activeFoods.filter(
                (f) =>
                  (f.storeSlug === currentSlug || (currentStore && Number(f.biller_id) === Number(currentStore.id))) &&
                  f.category === cat
              ).length;

              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setShowFavoritesOnly(false);
                    setActiveCategory(cat);
                    setSearchQuery('');
                  }}
                  className={`emenu-t-xs shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-bold transition cursor-pointer whitespace-nowrap active:scale-95 ${
                    isActive
                      ? 'bg-emerald-800 text-white shadow-xs'
                      : 'bg-slate-100/90 text-slate-700 hover:bg-slate-200/70'
                  }`}
                >
                  <span>{getCategoryEmoji(cat)}</span>
                  <span>{cat}</span>
                  <span
                    className={`emenu-t-2xs px-1.5 py-0.2 rounded-full font-extrabold ${
                      isActive ? 'bg-white/20 text-white' : 'bg-white text-slate-500'
                    }`}
                  >
                    {catCount}
                  </span>
                </button>
              );
            })}

            {/* Saved Favorites Pill */}
            <button
              type="button"
              onClick={() => {
                setShowFavoritesOnly(true);
                setSearchQuery('');
              }}
              className={`emenu-t-xs shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-bold transition cursor-pointer whitespace-nowrap active:scale-95 ${
                showFavoritesOnly
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-rose-50 text-rose-700 border border-rose-200/70 hover:bg-rose-100'
              }`}
            >
              <HeartFilled style={{ fontSize: 11 }} />
              <span>Saved</span>
              <span
                className={`emenu-t-2xs px-1.5 py-0.2 rounded-full font-extrabold ${
                  showFavoritesOnly ? 'bg-white/20 text-white' : 'bg-white text-rose-600'
                }`}
              >
                {currentStoreFavoritesCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* 2. MAIN BODY LAYOUT (Desktop 2-Column Sidebar + Grid | Mobile & iPad Full-Width Grid) */}
      <div
        className={`max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 pt-3.5 sm:pt-5 lg:pt-6 ${
          totalCartCount > 0 ? 'pb-24 sm:pb-28' : 'pb-10 sm:pb-12'
        }`}
      >
        <div className="flex flex-col lg:flex-row gap-6 xl:gap-8 items-start">
          
          {/* ======================================================== */}
          {/* LEFT SIDEBAR: DESKTOP ONLY (lg: 1024px+)                 */}
          {/* ======================================================== */}
          <aside className="hidden lg:block lg:w-64 xl:w-72 shrink-0 lg:sticky lg:top-20 space-y-5">
            {/* Store Profile Card */}
            <div className="bg-white rounded-2xl p-4 xl:p-5 border border-slate-200/80 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-xl shrink-0">
                  🍵
                </div>
                <div className="min-w-0">
                  <h2 className="emenu-t-sm font-extrabold text-slate-900 truncate">
                    {currentStore?.name || 'Aura Botanical Lounge'}
                  </h2>
                  <p className="emenu-t-2xs text-slate-500 truncate">
                    {currentStore?.tagline || 'Digital Menu & Instant Ordering'}
                  </p>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span className="emenu-t-2xs font-bold text-emerald-700">
                      {diningOption === 'Takeaway' ? 'Open for Takeaway' : 'Open for Dine-In'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* SIDE MENU (CATEGORIES) */}
            <div className="bg-white rounded-2xl p-3 border border-slate-200/80 shadow-xs">
              <div className="px-3 pt-2 pb-2 emenu-t-2xs font-extrabold uppercase tracking-wider text-slate-400">
                Menu Categories
              </div>

              <nav className="space-y-1">
                {/* 1. All Items */}
                <button
                  type="button"
                  onClick={() => {
                    setShowFavoritesOnly(false);
                    setActiveCategory('all');
                    setSearchQuery('');
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl emenu-t-sm font-bold transition cursor-pointer text-left ${
                    !showFavoritesOnly && activeCategory === 'all'
                      ? 'bg-emerald-800 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-slate-100/80'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <AppstoreOutlined style={{ fontSize: 13 }} />
                    <span className="truncate">All Menu Items</span>
                  </div>
                  <span
                    className={`emenu-t-2xs px-2 py-0.5 rounded-full font-bold ${
                      !showFavoritesOnly && activeCategory === 'all'
                        ? 'bg-emerald-900/60 text-white'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {storeTotalFoodsCount}
                  </span>
                </button>

                {/* 2. Dynamic Categories */}
                {storeCategories.map((cat) => {
                  const isActive = !showFavoritesOnly && activeCategory === cat;
                  const catCount = activeFoods.filter(
                    (f) =>
                      (f.storeSlug === currentSlug || (currentStore && Number(f.biller_id) === Number(currentStore.id))) &&
                      f.category === cat
                  ).length;

                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setShowFavoritesOnly(false);
                        setActiveCategory(cat);
                        setSearchQuery('');
                      }}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl emenu-t-sm font-bold transition cursor-pointer text-left ${
                        isActive
                          ? 'bg-emerald-800 text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-100/80'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <span>{getCategoryEmoji(cat)}</span>
                        <span className="truncate">{cat}</span>
                      </div>
                      <span
                        className={`emenu-t-2xs px-2 py-0.5 rounded-full font-bold ${
                          isActive ? 'bg-emerald-900/60 text-white' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {catCount}
                      </span>
                    </button>
                  );
                })}

                {/* 3. Bookmarked Favorites */}
                <button
                  type="button"
                  onClick={() => {
                    setShowFavoritesOnly(true);
                    setSearchQuery('');
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl emenu-t-sm font-bold transition cursor-pointer text-left ${
                    showFavoritesOnly
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'text-rose-700 hover:bg-rose-50/70'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <HeartFilled className={showFavoritesOnly ? 'text-white' : 'text-rose-500'} />
                    <span className="truncate">Saved Favorites</span>
                  </div>
                  <span
                    className={`emenu-t-2xs px-2 py-0.5 rounded-full font-bold ${
                      showFavoritesOnly ? 'bg-rose-700 text-white' : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {currentStoreFavoritesCount}
                  </span>
                </button>
              </nav>
            </div>

            {/* Table / Takeaway & Waiter Card */}
            <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="emenu-t-2xs font-bold text-slate-400 uppercase tracking-wider">
                    {diningOption === 'Takeaway' ? 'Current Order Mode' : 'Current Ordering Table'}
                  </div>
                  <div className="emenu-t-sm font-black text-white mt-0.5 truncate">
                    {diningOption === 'Takeaway' ? '🛍️ Takeaway • Pickup' : `${tableNumber} • Dine-In`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTableModalOpen(true)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 emenu-t-2xs font-bold text-slate-300 transition cursor-pointer shrink-0"
                >
                  Change
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5 bg-slate-800/80 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setDiningOption('Dine-In')}
                  className={`py-1.5 rounded-lg emenu-t-2xs font-bold transition cursor-pointer ${
                    diningOption === 'Dine-In'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  🍽️ Dine-In
                </button>
                <button
                  type="button"
                  onClick={() => setDiningOption('Takeaway')}
                  className={`py-1.5 rounded-lg emenu-t-2xs font-bold transition cursor-pointer ${
                    diningOption === 'Takeaway'
                      ? 'bg-orange-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  🛍️ Takeaway
                </button>
              </div>

              {diningOption === 'Dine-In' && (
                <button
                  type="button"
                  onClick={handleCallWaiter}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white emenu-t-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <BellOutlined />
                  <span>Call Waiter to Table</span>
                </button>
              )}
            </div>
          </aside>

          {/* ======================================================== */}
          {/* MAIN AREA: MENU PRODUCTS DISPLAY (Phone / iPad / PC)     */}
          {/* ======================================================== */}
          <main className="flex-1 min-w-0 w-full space-y-3.5 sm:space-y-5">

            {/* Phone-Only Inline Search Input (< 768px) */}
            <div className="md:hidden relative">
              <SearchOutlined className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm pointer-events-none" />
              <input
                type="text"
                placeholder="Search drinks, dishes, snacks..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="emenu-t-sm w-full bg-white text-slate-800 placeholder-slate-400 pl-9 pr-9 py-2.5 rounded-2xl border border-slate-200/90 focus:border-emerald-600 focus:outline-hidden shadow-2xs transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
                >
                  <CloseOutlined style={{ fontSize: 10 }} />
                </button>
              )}
            </div>

            {/* Scanned Table / Takeaway QR Confirmation Banner */}
            {(isQrScanned || diningOption === 'Takeaway') && (
              <div
                className={`${
                  diningOption === 'Takeaway'
                    ? 'bg-orange-50/90 border-orange-200/90'
                    : 'bg-emerald-50/90 border-emerald-200/90'
                } border rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl text-white flex items-center justify-center shrink-0 shadow-xs ${
                      diningOption === 'Takeaway' ? 'bg-orange-600' : 'bg-emerald-600'
                    }`}
                  >
                    <QrcodeOutlined style={{ fontSize: 16 }} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`emenu-t-sm font-extrabold ${
                          diningOption === 'Takeaway' ? 'text-orange-950' : 'text-emerald-950'
                        }`}
                      >
                        {diningOption === 'Takeaway'
                          ? '🛍️ Takeaway Order (Pickup)'
                          : `Ordering for ${tableNumber}`}
                      </span>
                      {diningOption === 'Dine-In' && selectedTableFloor && (
                        <span className="emenu-t-2xs font-bold px-2 py-0.5 rounded-full bg-white text-emerald-700 border border-emerald-200">
                          {selectedTableFloor}
                        </span>
                      )}
                    </div>
                    <div
                      className={`emenu-t-2xs ${
                        diningOption === 'Takeaway' ? 'text-orange-700' : 'text-emerald-700'
                      }`}
                    >
                      {diningOption === 'Takeaway'
                        ? 'Order now and pick up fresh at the counter'
                        : `QR verified • Sent directly to POS & Kitchen`}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setDiningOption((prev) => (prev === 'Takeaway' ? 'Dine-In' : 'Takeaway'))
                    }
                    className={`emenu-t-2xs font-bold px-2.5 sm:px-3 py-1.5 rounded-xl border transition cursor-pointer ${
                      diningOption === 'Takeaway'
                        ? 'text-orange-800 bg-white hover:bg-orange-100 border-orange-200'
                        : 'text-emerald-800 bg-white hover:bg-emerald-100 border-emerald-200'
                    }`}
                  >
                    {diningOption === 'Takeaway' ? '🍽️ Dine-In' : '🛍️ Takeaway'}
                  </button>
                  {diningOption === 'Dine-In' && (
                    <button
                      type="button"
                      onClick={() => setTableModalOpen(true)}
                      className="emenu-t-2xs font-bold text-emerald-800 bg-white hover:bg-emerald-100 border border-emerald-200 px-2.5 sm:px-3 py-1.5 rounded-xl transition cursor-pointer"
                    >
                      Switch Table
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Section Header */}
            <div className="flex items-end justify-between gap-2 pb-2 border-b border-slate-200/80">
              <div className="min-w-0">
                <h1 className="emenu-t-heading font-extrabold text-slate-900 tracking-tight truncate">
                  {showFavoritesOnly
                    ? 'Saved Favorites'
                    : searchQuery
                    ? `Results for "${searchQuery}"`
                    : activeCategory === 'all'
                    ? 'Full Digital Menu'
                    : activeCategory}
                </h1>
                <p className="emenu-t-xs text-slate-500 mt-0.5">
                  {displayedFoods.length} items ready for {diningOption === 'Takeaway' ? 'takeaway pickup' : 'immediate dine-in serving'}
                </p>
              </div>
            </div>

            {/* Quick Tag Pills */}
            {categoryQuickTags.length > 0 && !searchQuery && (
              <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto emenu-no-scrollbar pb-0.5">
                <span className="emenu-t-2xs text-slate-400 font-bold uppercase tracking-wide shrink-0">Popular:</span>
                {categoryQuickTags.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setSearchQuery(name)}
                    className="emenu-t-xs shrink-0 bg-white hover:bg-slate-100 text-slate-700 px-2.5 sm:px-3 py-1 rounded-full border border-slate-200/80 font-semibold transition cursor-pointer whitespace-nowrap active:scale-95"
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}

            {/* Responsive Product Cards Grid: 2 cols (Phone) | 3 cols (iPad) | 3-4 cols (PC) */}
            {displayedFoods.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 sm:p-12 text-center max-w-md mx-auto my-6">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-slate-100 flex items-center justify-center text-2xl mx-auto mb-3">
                  🍃
                </div>
                <h3 className="emenu-t-card-title font-bold text-slate-900 mb-1">No items found</h3>
                <p className="emenu-t-xs text-slate-500 mb-4">
                  {showFavoritesOnly
                    ? 'You have not added any favorites yet. Tap the heart on dishes you like!'
                    : 'Try clearing your search query or selecting another category.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowFavoritesOnly(false);
                    setActiveCategory('all');
                    setSearchQuery('');
                  }}
                  className="emenu-t-xs px-4 py-2 rounded-xl bg-slate-900 text-white font-bold hover:bg-slate-800 transition cursor-pointer"
                >
                  View All Menu Items
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 2xl:grid-cols-4 gap-2.5 sm:gap-3.5 md:gap-4 lg:gap-5">
                {displayedFoods.map((item) => {
                  const isFav = isFavorite(item.id);
                  const inCartQty = getItemCartQuantity(item.id);

                  return (
                    <div
                      key={item.id}
                      className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs hover:shadow-lg hover:border-emerald-200 transition-all duration-200 flex flex-col justify-between overflow-hidden group"
                    >
                      <div>
                        {/* Full-Bleed Edge-to-Edge Image Container */}
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => setQuickViewItem(item)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') setQuickViewItem(item);
                          }}
                          className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden cursor-pointer"
                        >
                          <img
                            src={item.image}
                            alt={item.name}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = '/assets/uploads/no_image.png';
                            }}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            loading="lazy"
                          />

                          {/* Category Badge top-left */}
                          <div className="absolute top-2 left-2 max-w-[68%]">
                            <span className="emenu-t-2xs inline-block px-2 py-0.5 rounded-lg bg-black/60 backdrop-blur-xs text-white font-bold truncate max-w-full">
                              {item.category}
                            </span>
                          </div>

                          {/* Favorite Heart top-right */}
                          <button
                            type="button"
                            onClick={(e) => toggleFavorite(item.id, item.name, e)}
                            className="absolute top-2 right-2 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/92 backdrop-blur-xs flex items-center justify-center shadow-xs transition hover:scale-110 active:scale-95 cursor-pointer"
                            title={isFav ? 'Remove from favorites' : 'Add to favorites'}
                            aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
                          >
                            {isFav ? (
                              <HeartFilled className="text-rose-600 text-xs sm:text-sm" />
                            ) : (
                              <HeartOutlined className="text-slate-400 hover:text-rose-500 text-xs sm:text-sm" />
                            )}
                          </button>

                          {/* Quick Prep Time indicator bottom-left */}
                          {item.time && (
                            <div className="absolute bottom-1.5 left-2 px-1.5 sm:px-2 py-0.5 rounded-md bg-white/92 backdrop-blur-xs text-slate-700 emenu-t-2xs font-bold flex items-center gap-1 shadow-2xs">
                              <ClockCircleOutlined style={{ fontSize: 9 }} />
                              <span>{item.time}</span>
                            </div>
                          )}
                        </div>

                        {/* Card Text Content */}
                        <div className="px-2.5 pt-2.5 sm:px-3.5 sm:pt-3 lg:px-4 lg:pt-3.5 space-y-1">
                          <h3
                            onClick={() => setQuickViewItem(item)}
                            className="emenu-t-card-title font-extrabold text-slate-900 group-hover:text-emerald-800 transition line-clamp-1 cursor-pointer"
                          >
                            <HighlightMatch text={item.name} query={searchQuery} />
                          </h3>
                          <p className="emenu-t-xs text-slate-500 line-clamp-2 min-h-[2.4em]">
                            {item.description}
                          </p>
                        </div>
                      </div>

                      {/* Bottom Row: Price & Quantity / Add Button */}
                      <div className="px-2.5 pb-2.5 pt-2 sm:px-3.5 sm:pb-3.5 sm:pt-2.5 lg:px-4 lg:pb-4 lg:pt-3 mt-2 border-t border-slate-100 flex items-center justify-between gap-1.5 sm:gap-2">
                        <div className="min-w-0">
                          <span className="emenu-t-2xs text-slate-400 font-bold hidden sm:block uppercase tracking-wide">
                            Price
                          </span>
                          <span className="emenu-t-price font-extrabold text-emerald-800 block truncate">
                            ${Number(item.price).toFixed(2)}
                          </span>
                        </div>

                        {/* Cart Controller: Touch-friendly Stepper or "+ Add" */}
                        {inCartQty > 0 ? (
                          <div className="flex items-center gap-1 sm:gap-1.5 bg-emerald-50 border border-emerald-200/80 rounded-xl p-0.5 sm:px-1.5 sm:py-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleUpdateQuantity(item.id, -1)}
                              aria-label="Decrease quantity"
                              className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-white border border-emerald-200 flex items-center justify-center emenu-t-xs font-black text-emerald-800 hover:bg-emerald-100 active:scale-95 transition cursor-pointer"
                            >
                              -
                            </button>
                            <span className="min-w-[18px] sm:min-w-[22px] text-center font-black emenu-t-xs text-emerald-900">
                              {inCartQty}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleUpdateQuantity(item.id, 1)}
                              aria-label="Increase quantity"
                              className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-emerald-700 text-white flex items-center justify-center emenu-t-xs font-black hover:bg-emerald-800 active:scale-95 transition cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleAddToCart(item)}
                            className="bg-slate-900 hover:bg-emerald-800 text-white emenu-t-xs font-bold px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl transition-all shadow-xs active:scale-95 cursor-pointer flex items-center gap-1 shrink-0 whitespace-nowrap"
                          >
                            <PlusOutlined style={{ fontSize: 10 }} />
                            <span>Add</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </main>
        </div>
      </div>

      {/* 3. STICKY FLOATING ORDER BAR (Phone / iPad / PC Safe-Area Aware) */}
      {totalCartCount > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-50 px-3 sm:px-4 pt-2 emenu-safe-bottom pointer-events-none">
          <div className="max-w-2xl mx-auto bg-slate-900/95 backdrop-blur-md text-white rounded-2xl p-2.5 sm:p-3.5 shadow-2xl flex items-center justify-between gap-3 border border-slate-700/60 pointer-events-auto">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center font-black emenu-t-sm shrink-0">
                {totalCartCount}
              </div>
              <div className="min-w-0">
                <div className="emenu-t-2xs text-slate-300 truncate">
                  <span className="font-bold text-white">
                    {diningOption === 'Takeaway' ? '🛍️ Takeaway' : tableNumber}
                  </span>{' '}
                  • Order Total
                </div>
                <div className="emenu-t-price font-black text-emerald-400">
                  ${cartTotalAmount}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black emenu-t-sm px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-xl transition active:scale-95 cursor-pointer flex items-center gap-1.5 sm:gap-2 shrink-0 whitespace-nowrap"
            >
              <span>View Order</span>
              <ShoppingCartOutlined />
            </button>
          </div>
        </div>
      )}

      {/* 4. PRODUCT DETAIL MODAL */}
      {quickViewItem && (
        <ProductDetailModal
          mode="emenu"
          open={Boolean(quickViewItem)}
          product={quickViewItem}
          storeName={currentStore?.name || quickViewItem.storeName}
          tableNumber={tableNumber}
          diningOption={diningOption}
          isFavorite={isFavorite(quickViewItem.id)}
          onToggleFavorite={(e) => toggleFavorite(quickViewItem.id, quickViewItem.name, e)}
          inCartQty={getItemCartQuantity(quickViewItem.id)}
          onClose={() => setQuickViewItem(null)}
          onAddToCart={(item) => {
            handleAddToCart(item, item.quantity || 1);
            setQuickViewItem(null);
          }}
          onBuyNow={(item) => {
            handleAddToCart(item, item.quantity || 1);
            setQuickViewItem(null);
            setCartDrawerOpen(true);
          }}
        />
      )}

      {/* 5. SLIM CENTERED ORDER BASKET MODAL (PC, iPad, Phone Responsive) */}
      <Modal
        open={cartDrawerOpen}
        onCancel={() => setCartDrawerOpen(false)}
        footer={null}
        centered
        width="min(460px, 94vw)"
        className="emenu-responsive-modal"
        destroyOnClose
        title={
          <div className="flex items-center justify-between pr-5 pt-0.5 gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center text-sm font-bold shrink-0">
                {diningOption === 'Takeaway' ? '🛍️' : '🍽️'}
              </span>
              <div className="min-w-0">
                <h3 className="font-extrabold text-[13.5px] sm:text-[15px] text-slate-900 leading-tight truncate">
                  {diningOption === 'Takeaway' ? 'Takeaway Basket' : `${tableNumber} • Order Basket`}
                </h3>
                <span className="text-[11px] sm:text-xs font-semibold text-slate-400 block truncate">
                  {currentStore?.name || 'Aura Botanical Lounge'}
                </span>
              </div>
            </div>
            <span
              className={`text-[10.5px] sm:text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border shrink-0 ${
                diningOption === 'Takeaway'
                  ? 'text-orange-700 bg-orange-50 border-orange-200/80'
                  : 'text-emerald-700 bg-emerald-50 border-emerald-200/80'
              }`}
            >
              {diningOption}
            </span>
          </div>
        }
      >
        <div className="pt-1.5 space-y-3.5 sm:space-y-4">
          {/* Order Items List */}
          <div className="space-y-2.5 max-h-[38dvh] sm:max-h-[320px] overflow-y-auto pr-1">
            {localCart.length === 0 ? (
              <div className="text-center py-8 sm:py-10 text-slate-400">
                <ShoppingCartOutlined className="text-3xl text-slate-300 mb-2" />
                <p className="text-xs sm:text-sm font-semibold">Your order basket is empty</p>
                <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">Please add some items to place an order</p>
              </div>
            ) : (
              localCart.map((item) => {
                const rowKey = item.cartKey || item.id;
                return (
                <div
                  key={rowKey}
                  className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center gap-2.5 sm:gap-3 justify-between hover:border-slate-300 transition"
                >
                  <img
                    src={item.image}
                    alt=""
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = '/assets/uploads/no_image.png';
                    }}
                    className="w-11 h-11 sm:w-12 sm:h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <h4 className="font-bold text-xs sm:text-[13px] text-slate-900 truncate leading-snug">
                      {item.name}
                    </h4>
                    {(item.variantLabel || item.note) && (
                      <div className="text-[10px] sm:text-[11px] text-slate-400 truncate mt-0.5">
                        {[item.variantLabel, item.note ? `Note: ${item.note}` : ''].filter(Boolean).join(' • ')}
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 sm:gap-2 mt-0.5">
                      <span className="text-[11px] sm:text-xs text-slate-500">${Number(item.price).toFixed(2)} ea</span>
                      <span className="text-slate-300">•</span>
                      <span className="text-xs sm:text-[13px] font-extrabold text-emerald-800">
                        ${(item.price * item.quantity).toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* Touch-Friendly Quantity Stepper */}
                  <div className="flex items-center gap-1 shrink-0 bg-white border border-slate-200 rounded-lg p-0.5">
                    <button
                      type="button"
                      onClick={() => handleUpdateQuantity(rowKey, -1)}
                      aria-label="Decrease quantity"
                      className="w-6 h-6 sm:w-7 sm:h-7 rounded flex items-center justify-center text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                    >
                      -
                    </button>
                    <span className="w-5 text-center font-black text-xs text-slate-800">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUpdateQuantity(rowKey, 1)}
                      aria-label="Increase quantity"
                      className="w-6 h-6 sm:w-7 sm:h-7 rounded bg-emerald-800 text-white flex items-center justify-center text-xs font-bold hover:bg-emerald-700 transition cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
                );
              })
            )}
          </div>

          {localCart.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-3">
              {/* Quick Order Mode Toggle inside Basket */}
              <div className="grid grid-cols-2 gap-2">
                {['Dine-In', 'Takeaway'].map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDiningOption(mode)}
                    className={`py-2 rounded-xl font-bold text-xs transition cursor-pointer border ${
                      diningOption === mode
                        ? mode === 'Takeaway'
                          ? 'bg-orange-600 text-white border-orange-600'
                          : 'bg-emerald-800 text-white border-emerald-800'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {mode === 'Dine-In' ? `🍽️ Dine-In (${tableNumber})` : '🛍️ Takeaway'}
                  </button>
                ))}
              </div>

              {/* Optional Pickup Guest Name when Takeaway */}
              {diningOption === 'Takeaway' && (
                <div>
                  <input
                    type="text"
                    placeholder="Your name or phone for Takeaway pickup (optional)..."
                    value={takeawayGuestName}
                    onChange={(e) => setTakeawayGuestName(e.target.value)}
                    className="w-full bg-orange-50/50 focus:bg-white text-xs text-slate-800 placeholder-slate-400 px-3 py-2 rounded-xl border border-orange-200 focus:border-orange-500 focus:outline-hidden transition"
                  />
                </div>
              )}

              {/* Optional Kitchen Note Input */}
              <div>
                <input
                  type="text"
                  placeholder="Note for kitchen (e.g. less ice, extra hot, no sugar)..."
                  id="emenu-order-note"
                  className="w-full bg-slate-50 focus:bg-white text-xs text-slate-800 placeholder-slate-400 px-3 py-2 rounded-xl border border-slate-200 focus:border-emerald-600 focus:outline-hidden transition"
                />
              </div>

              {/* Bill Summary */}
              <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100 space-y-1.5 text-xs">
                <div className="flex justify-between items-center text-slate-500">
                  <span>Selected Items:</span>
                  <span className="font-bold text-slate-700">{totalCartCount} items</span>
                </div>
                <div className="flex justify-between items-center text-slate-500">
                  <span>{diningOption === 'Takeaway' ? 'Order Mode:' : 'Dine-In Table:'}</span>
                  <span className="font-bold text-slate-700">
                    {diningOption === 'Takeaway'
                      ? `🛍️ Takeaway${takeawayGuestName.trim() ? ` (${takeawayGuestName.trim()})` : ''}`
                      : tableNumber}
                  </span>
                </div>
                <div className="flex justify-between items-center pt-1.5 border-t border-slate-200/60 font-black text-sm text-slate-900">
                  <span>Subtotal Amount:</span>
                  <span className="text-base text-emerald-800 font-black">${cartTotalAmount}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const noteInput = document.getElementById('emenu-order-note')?.value || '';
                    const refNo = `ORD-${Date.now().toString().slice(-4)}`;
                    const isTakeawayOrder = diningOption === 'Takeaway';
                    const orderTargetLabel = isTakeawayOrder
                      ? (takeawayGuestName.trim() ? `Takeaway (${takeawayGuestName.trim()})` : 'Takeaway / Pickup')
                      : tableNumber;
                    const orderData = {
                      referenceNo: refNo,
                      storeName: currentStore?.name || 'Aura Botanical Lounge',
                      status: 'Preparing',
                      placedAt: Date.now(),
                      itemsCount: localCart.reduce((sum, item) => sum + item.quantity, 0),
                      grandTotal: parseFloat(cartTotalAmount),
                      table: orderTargetLabel,
                      tableId: isTakeawayOrder ? null : (selectedTableId || null),
                      diningOption,
                      note: noteInput,
                    };
                    try {
                      localStorage.setItem('aura_emenu_active_order', JSON.stringify(orderData));
                      window.dispatchEvent(new Event('aura_order_updated'));
                    } catch (_) {}

                    try {
                      routeOrderToTelegramGroup(currentSlug, {
                        referenceNo: refNo,
                        storeName: currentStore?.name || 'Aura Botanical Lounge',
                        items: localCart,
                        grandTotal: parseFloat(cartTotalAmount),
                        customer: {
                          name: isTakeawayOrder
                            ? (takeawayGuestName.trim() || 'Takeaway Guest')
                            : `Customer at ${tableNumber}`,
                          address: orderTargetLabel,
                        },
                        note: noteInput,
                      });
                    } catch (tgErr) {
                      console.warn('[WebEMenuPage] Telegram routing skipped:', tgErr);
                    }

                    submitOrder({
                      customer: {
                        name: isTakeawayOrder
                          ? (takeawayGuestName.trim() || 'Takeaway Guest')
                          : `Customer at ${tableNumber}`,
                        address: orderTargetLabel,
                      },
                      items: localCart.map((i) => ({
                        id: i.id,
                        name: i.name,
                        quantity: i.quantity,
                        price: i.price,
                        variantLabel: i.variantLabel || '',
                        note: i.note || '',
                        unit_id: i.unit_id,
                        unit_name: i.unit_name,
                        shop_id: currentStore?.id || 252,
                      })),
                      biller_id: currentStore?.id || 252,
                      biller_name: currentStore?.name || 'Aura eMenu',
                      table_id: isTakeawayOrder ? null : (selectedTableId || null),
                      table_name: isTakeawayOrder ? 'Takeaway / Walk-in' : tableNumber,
                      source: 'emenu_table_qr',
                      notes: `E-Menu QR Order: ${diningOption} - ${orderTargetLabel}${noteInput ? ` (Note: ${noteInput})` : ''}`,
                      deliveryMethod: diningOption.toLowerCase(),
                    }).catch((err) => console.warn('EMenu order submission:', err));

                    message.success(`Order #${refNo} (${orderTargetLabel}) sent to POS / Kitchen! 🎉`);
                    setLocalCart([]);
                    setCartDrawerOpen(false);
                  }}
                  className="w-full py-3 rounded-xl bg-slate-900 hover:bg-emerald-800 text-white font-extrabold text-xs transition cursor-pointer flex items-center justify-center gap-2 shadow-md shadow-slate-900/10 active:scale-98"
                >
                  <span>
                    {diningOption === 'Takeaway'
                      ? `Send Takeaway Order ($${cartTotalAmount})`
                      : `Send Order to Kitchen ($${cartTotalAmount})`}
                  </span>
                  <SendOutlined style={{ fontSize: 11 }} />
                </button>

                <button
                  type="button"
                  onClick={() => setCartDrawerOpen(false)}
                  className="w-full py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-600 font-bold text-xs border border-slate-200 transition cursor-pointer"
                >
                  + Add More Items
                </button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* 6. TABLE SELECTOR MODAL (Phone / iPad / PC Responsive) */}
      <Modal
        open={tableModalOpen}
        onCancel={() => setTableModalOpen(false)}
        footer={null}
        title={<span className="font-extrabold text-[14px] sm:text-[15px] text-slate-900">Select Table & Dining Mode</span>}
        centered
        width="min(420px, 94vw)"
        className="emenu-responsive-modal"
      >
        <div className="space-y-4 pt-2">
          <div>
            <label className="text-xs font-bold text-slate-500 block mb-1.5">Dining Option:</label>
            <div className="grid grid-cols-2 gap-2">
              {['Dine-In', 'Takeaway'].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDiningOption(mode)}
                  className={`py-2 rounded-xl font-bold text-xs transition cursor-pointer border ${
                    diningOption === mode
                      ? 'bg-emerald-800 text-white border-emerald-800'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {mode === 'Dine-In' ? '🍽️ Dine-In' : '🛍️ Takeaway'}
                </button>
              ))}
            </div>
          </div>

          {diningOption === 'Dine-In' && (
            <div>
              <label className="text-xs font-bold text-slate-500 block mb-1.5">
                {dbTables.length > 0 ? 'Select Table / Room:' : 'Table Number:'}
              </label>
              {dbTables.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                  {dbTables.map((tbl) => {
                    const isSel =
                      (selectedTableId && String(selectedTableId) === String(tbl.id)) ||
                      tableNumber === tbl.name;
                    const isRm = tbl.type === 'room' || tbl.type === 'vip' || tbl.type === 'bungalow';
                    return (
                      <button
                        key={tbl.id}
                        type="button"
                        onClick={() => {
                          setSelectedTableId(tbl.id);
                          setTableNumber(tbl.name);
                          setSelectedTableFloor(tbl.floor_name || '');
                        }}
                        className={`px-2.5 py-2 rounded-xl text-left transition cursor-pointer border ${
                          isSel
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="text-xs font-bold truncate">
                          {isRm ? '🛏️' : '🍽️'} {tbl.name}
                        </div>
                        <div className={`text-[10px] truncate ${isSel ? 'text-slate-300' : 'text-slate-400'}`}>
                          {tbl.floor_name || 'Main Area'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-1">
                  {Array.from({ length: 16 }, (_, i) => {
                    const tStr = `Table #${String(i + 1).padStart(2, '0')}`;
                    const isSel = tableNumber === tStr;
                    return (
                      <button
                        key={tStr}
                        type="button"
                        onClick={() => {
                          setSelectedTableId(null);
                          setTableNumber(tStr);
                        }}
                        className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer border ${
                          isSel
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        #{String(i + 1).padStart(2, '0')}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              message.success(`Table set to ${tableNumber}`);
              setTableModalOpen(false);
            }}
            className="w-full mt-2 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-xs transition cursor-pointer"
          >
            Confirm Selection
          </button>
        </div>
      </Modal>

      {/* 7. STORE SELECTOR MODAL (Phone / iPad / PC Responsive) */}
      <Modal
        open={storeModalOpen}
        onCancel={() => setStoreModalOpen(false)}
        footer={null}
        title={<span className="font-extrabold text-[14px] sm:text-[15px] text-slate-900">Switch E-Menu Store / Partner</span>}
        centered
        width="min(440px, 94vw)"
        className="emenu-responsive-modal"
      >
        <div className="space-y-2 pt-2 max-h-80 overflow-y-auto pr-1">
          {emenuStores.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No stores currently have eMenu enabled.
            </div>
          ) : (
            emenuStores.map((st) => {
              const isSelected = currentSlug === (st.slug || st.store_slug || String(st.id));
              return (
                <button
                  key={st.slug || st.id}
                  type="button"
                  onClick={() => {
                    navigate(`/menu/${st.slug || st.store_slug || st.id}${location.search}`);
                    setStoreModalOpen(false);
                    setActiveCategory('all');
                    setSearchQuery('');
                  }}
                  className={`w-full flex items-center justify-between p-3 rounded-xl text-left border transition cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold'
                      : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <span className="text-base">🏪</span>
                    <div className="truncate">
                      <div className="text-xs truncate">{st.name || st.company}</div>
                      <div className="text-[10px] text-slate-400 truncate">{st.company}</div>
                    </div>
                  </div>
                  {isSelected && <CheckCircleOutlined className="text-emerald-700 text-sm shrink-0" />}
                </button>
              );
            })
          )}
        </div>
      </Modal>
    </div>
  );
}
