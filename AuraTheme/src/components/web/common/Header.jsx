import React, { useMemo, useState, useRef, useEffect, useCallback } from 'react';
import {
  Avatar,
  Badge,
  Button,
  Drawer,
  Dropdown,
  Grid,
  Space,
  Tag,
} from 'antd';
import {
  AppstoreOutlined,
  ArrowRightOutlined,
  BookOutlined,
  CheckOutlined,
  CloseOutlined,
  CoffeeOutlined,
  CompassOutlined,
  CopyOutlined,
  DownOutlined,
  HeartOutlined,
  HomeOutlined,
  LinkOutlined,
  LoginOutlined,
  LogoutOutlined,
  MenuOutlined,
  PhoneOutlined,
  SearchOutlined,
  SendOutlined,
  ShopOutlined,
  ShoppingCartOutlined,
  StarFilled,
  TeamOutlined,
  ThunderboltOutlined,
  ToolOutlined,
  UserAddOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useCart } from '../../../contexts/CartContext';
import { useWishlist } from '../../../contexts/WishlistContext';
import { useAuth } from '../../../contexts/AuthContext';
import { useLanguage, useTranslation, SUPPORTED_LANGUAGES } from '../../../contexts/LanguageContext';
import { useAdminModules } from '../../../contexts/AdminModulesContext';
import { fetchProducts, fetchShops } from '../../../utils/apiconfig';
import { normalizeImageUrl } from '../../../utils/dataMappers';
import { formatCurrency, publicTheme } from '../../../utils/webTheme';
import {
  analyzeHeaderSearchInput,
  getWebsiteBaseUrl,
  normalizePastedSearchText,
  toWebsiteBaseUrl,
} from '../../../utils/websiteUrl';
import OfflineWarningBanner from '../../common/OfflineWarningBanner';
import AuraLogo from '../../common/AuraLogo';
import './Header.css';

const { useBreakpoint } = Grid;

const toSafeLower = (val) => (val !== undefined && val !== null ? String(val).toLowerCase() : '');

// Universal website service topics
const serviceItems = [
  { id: 'srv-1', title: 'Telegram Mini App & E-Menu Deployment', description: 'Turnkey digital menu with table QR ordering and automated Telegram kitchen dispatch.', tag: 'E-Menu', path: '/service' },
  { id: 'srv-2', title: 'Specialty Coffee Wholesale & Roastery', description: 'Direct-trade single-origin beans, custom espresso roasting, and barista training.', tag: 'Roastery', path: '/service' },
  { id: 'srv-3', title: 'Artisan Bakery & Viennoiserie Supply', description: 'Daily fresh supply of 72-hour sourdough loaves and French butter croissants.', tag: 'Bakery', path: '/service' },
  { id: 'srv-4', title: 'Kitchen Display System & POS Integration', description: 'Real-time order ticket routing, kitchen status stepper, and offline sync.', tag: 'POS / KDS', path: '/service' },
  { id: 'srv-5', title: 'Private Catering & Mobile Espresso Bars', description: 'Pop-up coffee carts and bespoke pastry grazing tables for corporate events.', tag: 'Catering', path: '/service' },
  { id: 'srv-6', title: 'Franchise & Partner Onboarding', description: 'End-to-end store setup, digital catalog digitization, and 24/7 technical SLA.', tag: 'Onboarding', path: '/service' },
];

// Universal website learning tracks
const learnItems = [
  { id: 'lrn-1', title: 'Business Basics & Operations', description: 'Understand pricing, customer trust, operations, and small business management.', tag: '7 courses', path: '/learn' },
  { id: 'lrn-2', title: 'Shop Setup & Product Publishing', description: 'Learn shop onboarding, SKU publishing, order flow, and Telegram E-Menu automation.', tag: '9 courses', path: '/learn' },
  { id: 'lrn-3', title: 'Education and School Community', description: 'Learning paths for students, school communities, and educational teams.', tag: '6 courses', path: '/learn' },
  { id: 'lrn-4', title: 'Startup Guide: 12 Steps to Launch', description: 'A guided checklist for launching a shop and setting up your first warehouse products.', tag: 'Guide', path: '/learn' },
  { id: 'lrn-5', title: 'Seller Resources & Playbooks', description: 'Templates, playbooks, and operating procedures to help teams run their sourcing better.', tag: '24 files', path: '/learn' },
];

// Universal website pages
const websitePages = [
  { id: 'pg-1', title: 'Home', path: '/', description: 'Aura Supply portal overview, featured shops and highlights' },
  { id: 'pg-2', title: 'Shops Directory', path: '/shops', description: 'Directory of all verified shops, warehouse systems, and packaging suppliers' },
  { id: 'pg-3', title: 'Products Catalog', path: '/products', description: 'Browse and filter all available equipment, spare parts, and supplies' },
  { id: 'pg-4', title: 'Services & Solutions', path: '/service', description: 'Digital E-Menu setup, wholesale coffee/bakery supply, POS integration, and event catering' },
  { id: 'pg-5', title: 'Learning Academy', path: '/learn', description: 'Courses, onboarding tracks, and operational playbooks' },
  { id: 'pg-6', title: 'Operations Portal', path: '/admins/dashboard', description: 'Management dashboard for sales, inventory, and system settings' },
  { id: 'pg-7', title: 'Web E-Menu (Our Tasty Foods)', path: '/menu', description: 'Interactive website contactless digital e-menu with table ordering' },
  { id: 'pg-8', title: 'Wishlist', path: '/wishlist', description: 'Your saved products and bookmarked equipment' },
  { id: 'pg-9', title: 'Cart & Orders', path: '/cart', description: 'Review your items and proceed to order fulfillment' },
];

const Header = ({ currentPage = '/' }) => {
  const { cartItemCount, cartTotal = 0 } = useCart();
  const { wishlistItemCount } = useWishlist();
  const { user, logout, canAccessOperationsPortal } = useAuth();
  const { activeWebsiteTemplate, canShowWebsiteEmenu, canShowWebsiteTelegram } = useAdminModules();
  const {
    currentLanguage,
    setLanguage,
    activeLanguage,
    supportedLanguages: ctxLangs,
    languages: ctxLangs2,
  } = useLanguage();
  const supportedLanguages =
    Array.isArray(ctxLangs) && ctxLangs.length
      ? ctxLangs
      : Array.isArray(ctxLangs2) && ctxLangs2.length
      ? ctxLangs2
      : SUPPORTED_LANGUAGES;
  const { t } = useTranslation();
  const navigate = useNavigate();
  const screens = useBreakpoint();
  const [searchParams] = useSearchParams();

  const [drawerVisible, setDrawerVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [activeCategory, setActiveCategory] = useState('all'); // 'all' | 'products' | 'shops' | 'services' | 'learn' | 'pages'
  const [selectedStoreFilter, setSelectedStoreFilter] = useState('all');
  const [copiedUrlFeedback, setCopiedUrlFeedback] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  const [dbProducts, setDbProducts] = useState([]);
  const [dbShops, setDbShops] = useState([]);

  const searchContainerRef = useRef(null);
  const searchPopoverRef = useRef(null);
  const searchInputRef = useRef(null);

  const [windowWidth, setWindowWidth] = useState(
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    const handleScroll = () => setIsScrolled(window.scrollY > 8);
    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  const isSmallMobile = windowWidth < 640;
  const isTabletOrMobile = windowWidth < 1024;
  const isPhone = windowWidth < 768 || Boolean(screens?.xs);

  // Global Ctrl+K / Cmd+K shortcut to focus search & Escape to close
  useEffect(() => {
    const handleKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
        setIsSearchFocused(true);
      } else if (event.key === 'Escape' && isSearchFocused) {
        setIsSearchFocused(false);
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSearchFocused]);

  // Close search dropdown when clicking outside search capsule & popover
  useEffect(() => {
    const handleClickOutside = (event) => {
      const clickedInsideCapsule =
        searchContainerRef.current && searchContainerRef.current.contains(event.target);
      const clickedInsidePopover =
        searchPopoverRef.current && searchPopoverRef.current.contains(event.target);
      if (!clickedInsideCapsule && !clickedInsidePopover) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Load live shops & products catalog from backend API
  useEffect(() => {
    let isMounted = true;
    Promise.all([fetchShops(), fetchProducts({ limit: 100 })])
      .then(([sRes, pRes]) => {
        if (!isMounted) return;
        if (sRes?.success && Array.isArray(sRes.data)) setDbShops(sRes.data);
        if (pRes?.success && Array.isArray(pRes.data)) setDbProducts(pRes.data);
      })
      .catch((err) => console.warn('Header catalog load notice:', err));
    return () => {
      isMounted = false;
    };
  }, []);

  // Sync URL ?q= parameter when navigating externally while input is unfocused
  useEffect(() => {
    const urlQ = searchParams.get('q');
    if (urlQ !== null && !isSearchFocused) {
      setSearchQuery(urlQ);
    }
  }, [searchParams, isSearchFocused]);

  // Consolidated Master Catalog of all products across all stores
  const allStoresCatalog = useMemo(() => {
    const storeMap = new Map();
    (dbShops || []).forEach((st) => {
      if (!st) return;
      if (st.id !== undefined) storeMap.set(st.id, st);
      if (st.slug) storeMap.set(st.slug, st);
    });

    return (dbProducts || []).filter(Boolean).map((p) => {
      const store =
        storeMap.get(p.shop_id) ||
        storeMap.get(p.biller_id) || {
          name: p.brand || 'Aura Partner',
          slug: 'sbc-store',
          emoji: '🏪',
        };

      const storeName = String(store.name || p.brand || 'Aura Partner');
      const storeSlug = String(store.slug || 'sbc-store');
      const storeEmoji =
        store.emoji ||
        (storeName.includes('Bakery')
          ? '🥐'
          : storeName.includes('Coffee')
          ? '☕'
          : storeName.includes('Bistro')
          ? '🍽️'
          : storeName.includes('Lounge')
          ? '🍵'
          : storeName.includes('Mobile')
          ? '📱'
          : storeName.includes('PC')
          ? '🖥️'
          : storeName.includes('Tech')
          ? '💻'
          : '🏪');

      const rawTags = Array.isArray(p.tags)
        ? p.tags
        : typeof p.tags === 'string' && p.tags.trim()
        ? p.tags.split(',').map((item) => item.trim())
        : [];

      return {
        id: `store_prod_${p.id}`,
        rawId: p.id,
        code: String(p.code || ''),
        name: String(p.name || 'Unnamed Product'),
        price: Number(p.price || 0),
        image: normalizeImageUrl(p.image || p.photo),
        category: String(p.category_name || p.category || 'Supplies'),
        brand: String(p.brand_name || p.brand || storeName),
        storeName,
        storeSlug,
        storeEmoji,
        tags: rawTags,
        isStoreItem: true,
        description: String(p.description || p.details || `Available from ${storeName}.`),
        targetUrl: `/products/${p.id}`,
        menuUrl:
          canShowWebsiteEmenu &&
          Boolean(
            (dbShops || []).find((s) => s.slug === storeSlug || Number(s.id) === Number(p.biller_id || p.shop_id))?.emenu_enabled
          )
            ? `/menu/${storeSlug}`
            : null,
      };
    });
  }, [dbProducts, dbShops, canShowWebsiteEmenu]);

  // Analyze query for Website Base URL / pasted links + safe keyword extraction
  const analyzedSearch = useMemo(
    () => analyzeHeaderSearchInput(searchQuery),
    [searchQuery]
  );

  // Universal Global Search Computation (100% crash-safe on text, Khmer, symbols, or URLs)
  const searchResults = useMemo(() => {
    const q = analyzedSearch.keyword;
    const rawTrimmed = analyzedSearch.raw;

    if (!rawTrimmed) {
      return {
        shops: (dbShops || []).slice(0, 3),
        simpleStores: [],
        products: allStoresCatalog.slice(0, 5),
        matchedStoreNames: [],
        services: serviceItems.slice(0, 2),
        learn: learnItems.slice(0, 2),
        pages: websitePages
          .filter((pg) => pg.id !== 'pg-7' || canShowWebsiteEmenu)
          .filter((pg) => !pg.path.startsWith('/admins') || canAccessOperationsPortal)
          .slice(0, 3),
        total: 0,
        isDefaultSuggestions: true,
      };
    }

    // If pasted URL had root path "/" with empty extracted keyword, still match home/pages cleanly
    const effectiveQ = q || toSafeLower(rawTrimmed);

    const matchedShops = (dbShops || []).filter((s) => {
      if (!s) return false;
      const specsMatch =
        Array.isArray(s.specialties) &&
        s.specialties.some((spec) => toSafeLower(spec).includes(effectiveQ));
      return (
        String(s.id || '') === effectiveQ ||
        toSafeLower(s.slug).includes(effectiveQ) ||
        toSafeLower(s.name).includes(effectiveQ) ||
        toSafeLower(s.summary).includes(effectiveQ) ||
        toSafeLower(s.tagline).includes(effectiveQ) ||
        toSafeLower(s.branch).includes(effectiveQ) ||
        toSafeLower(s.city).includes(effectiveQ) ||
        specsMatch
      );
    });

    const matchedProductsAllStores = allStoresCatalog.filter((p) => {
      const tagsMatch =
        Array.isArray(p.tags) && p.tags.some((tag) => toSafeLower(tag).includes(effectiveQ));
      return (
        String(p.rawId || '') === effectiveQ ||
        toSafeLower(p.code).includes(effectiveQ) ||
        toSafeLower(p.name).includes(effectiveQ) ||
        toSafeLower(p.storeName).includes(effectiveQ) ||
        toSafeLower(p.category).includes(effectiveQ) ||
        toSafeLower(p.brand).includes(effectiveQ) ||
        toSafeLower(p.description).includes(effectiveQ) ||
        tagsMatch
      );
    });

    const storeMap = new Map();
    matchedProductsAllStores.forEach((p) => {
      if (!storeMap.has(p.storeSlug)) {
        storeMap.set(p.storeSlug, {
          slug: p.storeSlug,
          name: p.storeName,
          emoji: p.storeEmoji,
        });
      }
    });
    const matchedStoreNames = Array.from(storeMap.values());

    const matchedProducts = matchedProductsAllStores.filter(
      (p) =>
        selectedStoreFilter === 'all' ||
        p.storeSlug === selectedStoreFilter ||
        p.storeName === selectedStoreFilter
    );

    const matchedServices = serviceItems.filter(
      (s) =>
        toSafeLower(s.title).includes(effectiveQ) ||
        toSafeLower(s.description).includes(effectiveQ) ||
        toSafeLower(s.tag).includes(effectiveQ)
    );

    const matchedLearn = learnItems.filter(
      (l) =>
        toSafeLower(l.title).includes(effectiveQ) ||
        toSafeLower(l.description).includes(effectiveQ) ||
        toSafeLower(l.tag).includes(effectiveQ)
    );

    const matchedPages = websitePages
      .filter((pg) => pg.id !== 'pg-7' || canShowWebsiteEmenu)
      .filter((pg) => !pg.path.startsWith('/admins') || canAccessOperationsPortal)
      .filter(
        (pg) =>
          toSafeLower(pg.title).includes(effectiveQ) ||
          toSafeLower(pg.description).includes(effectiveQ) ||
          toSafeLower(pg.path).includes(effectiveQ) ||
          (analyzedSearch.internalPath && pg.path === analyzedSearch.internalPath)
      );

    const total =
      matchedShops.length +
      matchedProducts.length +
      matchedServices.length +
      matchedLearn.length +
      matchedPages.length;

    return {
      shops: matchedShops,
      simpleStores: matchedStoreNames,
      products: matchedProducts,
      matchedStoreNames,
      services: matchedServices,
      learn: matchedLearn,
      pages: matchedPages,
      total,
      isDefaultSuggestions: false,
    };
  }, [
    analyzedSearch,
    dbShops,
    allStoresCatalog,
    selectedStoreFilter,
    canAccessOperationsPortal,
  ]);

  // Ctrl+V Paste Handler: converts any pasted URL to Website Base URL & sanitizes plain text
  const handleSearchPaste = useCallback(
    (event) => {
      const rawClipboard = event.clipboardData?.getData('text/plain') ?? '';
      if (!rawClipboard) return;

      event.preventDefault();
      const normalized = normalizePastedSearchText(rawClipboard);

      if (normalized.isUrl) {
        setSearchQuery(normalized.displayValue);
        setIsSearchFocused(true);
        return;
      }

      const inputEl = event.currentTarget;
      const selStart =
        typeof inputEl.selectionStart === 'number'
          ? inputEl.selectionStart
          : searchQuery.length;
      const selEnd =
        typeof inputEl.selectionEnd === 'number'
          ? inputEl.selectionEnd
          : searchQuery.length;

      const mergedText = `${searchQuery.slice(0, selStart)}${normalized.displayValue}${searchQuery.slice(selEnd)}`.replace(
        /^\s+/,
        ''
      );
      setSearchQuery(mergedText);
      setIsSearchFocused(true);
    },
    [searchQuery]
  );

  const handleSelectResult = useCallback(
    (targetUrl) => {
      if (!targetUrl) return;
      setIsSearchFocused(false);
      if (/^https?:\/\//i.test(targetUrl)) {
        const base = getWebsiteBaseUrl();
        if (base && targetUrl.startsWith(base)) {
          const relative = targetUrl.slice(base.length) || '/';
          navigate(relative);
          return;
        }
        window.location.href = targetUrl;
        return;
      }
      navigate(targetUrl);
    },
    [navigate]
  );

  const handlePerformGlobalSearch = useCallback(
    (overrideQuery) => {
      const raw = (overrideQuery !== undefined ? overrideQuery : searchQuery).trim();
      if (!raw) return;

      const analyzed = analyzeHeaderSearchInput(raw);
      setIsSearchFocused(false);

      // Direct navigation when a Website Base URL / internal path was pasted
      if (analyzed.isUrl && analyzed.internalPath) {
        navigate(analyzed.internalPath);
        return;
      }

      const qParam = encodeURIComponent(analyzed.raw);
      if (
        activeCategory === 'shops' ||
        (searchResults.shops.length > 0 && searchResults.products.length === 0)
      ) {
        navigate(`/shops?q=${qParam}`);
      } else {
        navigate(`/products?q=${qParam}`);
      }
    },
    [searchQuery, activeCategory, searchResults.shops.length, searchResults.products.length, navigate]
  );

  const handleCopyBaseUrl = useCallback(async (urlToCopy) => {
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopiedUrlFeedback(true);
      setTimeout(() => setCopiedUrlFeedback(false), 1800);
    } catch (_) {
      // Clipboard fallback ignored cleanly
    }
  }, []);

  const languageMenuItems = useMemo(() => {
    return supportedLanguages.map((lang) => {
      const isSelected = currentLanguage === lang.code;
      return {
        key: `lang-${lang.code}`,
        icon: <span style={{ fontSize: 16 }}>{lang.flag}</span>,
        label: (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 14,
              minWidth: 145,
              padding: '2px 0',
            }}
          >
            <div>
              <div
                style={{
                  fontWeight: isSelected ? 700 : 500,
                  color: isSelected ? publicTheme.primary : undefined,
                  fontSize: 13,
                }}
              >
                {lang.native}
              </div>
              <div style={{ fontSize: 11, color: publicTheme.subtext }}>{lang.name}</div>
            </div>
            {isSelected && <CheckOutlined style={{ color: publicTheme.primary, fontSize: 12 }} />}
          </div>
        ),
        onClick: () => setLanguage(lang.code),
      };
    });
  }, [supportedLanguages, currentLanguage, setLanguage]);

  const scopeMenuItems = useMemo(
    () => [
      { key: 'all', label: t('all_categories', 'All Categories') },
      { key: 'products', label: t('products', 'Products') },
      { key: 'shops', label: t('shops', 'Shops & Stores') },
      { key: 'services', label: t('service', 'Services') },
      { key: 'learn', label: t('learn', 'Academy') },
      { key: 'pages', label: t('pages', 'Website Pages') },
    ],
    [t]
  );

  const activeScopeLabel = useMemo(() => {
    const map = {
      all: t('all', 'All'),
      products: t('products', 'Products'),
      shops: t('shops', 'Stores'),
      services: t('service', 'Services'),
      learn: t('learn', 'Learn'),
      pages: t('pages', 'Pages'),
    };
    return map[activeCategory] || 'All';
  }, [activeCategory, t]);

  const navItems = useMemo(() => {
    if (activeWebsiteTemplate === 'education') {
      return [
        { key: '/', icon: <HomeOutlined />, label: t('home', 'Home') },
        { key: '/learn', icon: <BookOutlined />, label: t('courses_lms', 'Courses & LMS') },
        { key: '/service', icon: <TeamOutlined />, label: t('faculty', 'Faculty') },
        { key: '/products', icon: <AppstoreOutlined />, label: t('materials', 'Study Packs') },
      ];
    }
    if (activeWebsiteTemplate === 'company') {
      return [
        { key: '/', icon: <HomeOutlined />, label: t('home', 'Home') },
        { key: '/service', icon: <TeamOutlined />, label: t('solutions', 'Solutions') },
        { key: '/shops', icon: <ShopOutlined />, label: t('case_studies', 'Case Studies') },
        { key: '/products', icon: <AppstoreOutlined />, label: t('equipment', 'Equipment') },
      ];
    }
    if (activeWebsiteTemplate === 'booking') {
      return [
        { key: '/', icon: <HomeOutlined />, label: t('home', 'Home') },
        { key: '/service', icon: <TeamOutlined />, label: t('services', 'Services') },
        { key: '/shops', icon: <ShopOutlined />, label: t('locations', 'Locations') },
        { key: '/learn', icon: <BookOutlined />, label: t('advisory', 'Advisory') },
      ];
    }
    return [
      { key: '/', icon: <HomeOutlined />, label: t('home', 'Home') },
      { key: '/shops', icon: <ShopOutlined />, label: t('shops', 'Shops') },
      { key: '/products', icon: <AppstoreOutlined />, label: t('products', 'Products') },
      { key: '/service', icon: <TeamOutlined />, label: t('service', 'Service') },
      { key: '/learn', icon: <BookOutlined />, label: t('learn', 'Learn') },
    ];
  }, [activeWebsiteTemplate, t]);

  const handleMenuClick = ({ key }) => {
    switch (key) {
      case 'profile':
        navigate('/profile');
        break;
      case 'login':
        navigate('/login');
        break;
      case 'signup':
        navigate('/login?tab=register');
        break;
      case 'admins':
        navigate('/admins/dashboard');
        break;
      case 'logout':
        logout();
        navigate('/');
        break;
      default:
        break;
    }
    setDrawerVisible(false);
  };

  const userMenuItems = useMemo(() => {
    if (user) {
      const items = [
        {
          key: 'user-info',
          disabled: true,
          label: (
            <div style={{ padding: '2px 0' }}>
              <div style={{ fontWeight: 800, fontSize: 13, color: publicTheme.text }}>
                {user.name}
              </div>
              <div style={{ fontSize: 11, color: publicTheme.subtext }}>
                {user.email || user.role || 'Member'}
              </div>
            </div>
          ),
        },
        { type: 'divider' },
        {
          key: 'profile',
          icon: <UserOutlined style={{ color: publicTheme.primary }} />,
          label: t('profile', 'My Profile & Settings'),
        },
      ];

      if (canAccessOperationsPortal) {
        items.push({
          key: 'admins',
          icon: <ThunderboltOutlined style={{ color: '#f59e0b' }} />,
          label: t('operations_portal', 'Operations & ERP Portal'),
        });
      }

      items.push(
        { type: 'divider' },
        {
          key: 'logout',
          icon: <LogoutOutlined style={{ color: '#ef4444' }} />,
          label: t('logout', 'Sign Out of Workspace'),
          danger: true,
        }
      );

      return items;
    }

    return [
      {
        key: 'guest-info',
        disabled: true,
        label: (
          <div style={{ padding: '2px 0' }}>
            <div style={{ fontWeight: 800, fontSize: 12.5, color: publicTheme.text }}>
              {t('guest_workspace', 'Guest Workspace')}
            </div>
            <div style={{ fontSize: 11, color: publicTheme.subtext }}>
              {t('public_catalog_mode', 'Public Catalog & Ordering Mode')}
            </div>
          </div>
        ),
      },
      { type: 'divider' },
      {
        key: 'login',
        icon: <LoginOutlined style={{ color: publicTheme.primary }} />,
        label: t('sign_in_workspace', 'Sign In to Workspace'),
      },
      {
        key: 'signup',
        icon: <UserAddOutlined style={{ color: '#10b981' }} />,
        label: t('create_account', 'Create Account / Register'),
      },
    ];
  }, [user, canAccessOperationsPortal, t]);

  // Render Universal Search Popover
  const renderSearchDropdown = () => {
    if (!isSearchFocused) return null;

    const {
      shops: sList,
      products: pList,
      matchedStoreNames,
      services: svList,
      learn: lList,
      pages: pgList,
      total,
      isDefaultSuggestions,
    } = searchResults;

    return (
      <>
        {isTabletOrMobile && (
          <div
            className="aura-search-backdrop"
            onClick={() => setIsSearchFocused(false)}
            aria-hidden="true"
          />
        )}
        <div
          ref={searchPopoverRef}
          className="aura-search-popover"
          role="dialog"
          aria-label="Universal Search Results"
        >
          {/* Direct Website Base URL Card when user pastes a link (Ctrl+V) */}
          {analyzedSearch.isUrl && analyzedSearch.internalPath && (
            <div className="aura-direct-url-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    background: '#2f6fed',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    fontSize: 16,
                  }}
                >
                  <LinkOutlined />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      color: '#1d4ed8',
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                    }}
                  >
                    Website Base URL Ready
                  </div>
                  <div
                    style={{
                      fontSize: 12.5,
                      fontWeight: 700,
                      color: '#0f172a',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    title={analyzedSearch.canonicalUrl}
                  >
                    {analyzedSearch.canonicalUrl || toWebsiteBaseUrl(analyzedSearch.internalPath)}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                <Button
                  size="small"
                  icon={copiedUrlFeedback ? <CheckOutlined /> : <CopyOutlined />}
                  onClick={() =>
                    handleCopyBaseUrl(
                      analyzedSearch.canonicalUrl || toWebsiteBaseUrl(analyzedSearch.internalPath)
                    )
                  }
                  style={{ borderRadius: 8, fontSize: 11.5, fontWeight: 600 }}
                >
                  {copiedUrlFeedback ? 'Copied' : 'Copy'}
                </Button>
                <Button
                  size="small"
                  type="primary"
                  icon={<ArrowRightOutlined />}
                  onClick={() => handleSelectResult(analyzedSearch.internalPath)}
                  style={{ borderRadius: 8, fontSize: 11.5, fontWeight: 700 }}
                >
                  Open
                </Button>
              </div>
            </div>
          )}

          {/* Header & Category Filter Pills */}
          <div style={{ marginBottom: 12 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '2px 4px',
                marginBottom: 8,
              }}
            >
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  color: publicTheme.subtext,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                }}
              >
                {isDefaultSuggestions
                  ? t('popular_products_stores', '⭐ Popular Products & Verified Stores')
                  : `🔍 ${total} ${t('results_found', 'Matching Results Across Portal')}`}
              </span>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedStoreFilter('all');
                    searchInputRef.current?.focus();
                  }}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    fontSize: 11.5,
                    color: publicTheme.primary,
                    cursor: 'pointer',
                    fontWeight: 700,
                    padding: '2px 4px',
                  }}
                >
                  {t('clear_all', 'Clear')}
                </button>
              )}
            </div>

            <Space
              size={5}
              wrap
              style={{ paddingInline: 2, marginBottom: matchedStoreNames?.length > 1 ? 8 : 0 }}
            >
              {[
                { id: 'all', label: `All (${total})` },
                { id: 'products', label: `Products (${pList.length})` },
                { id: 'shops', label: `Stores (${sList.length})` },
                { id: 'services', label: `Services (${svList.length})` },
                { id: 'learn', label: `Learn (${lList.length})` },
                { id: 'pages', label: `Pages (${pgList.length})` },
              ].map((cat) => (
                <Tag
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  style={{
                    cursor: 'pointer',
                    borderRadius: 999,
                    background: activeCategory === cat.id ? publicTheme.primary : '#f1f5f9',
                    color: activeCategory === cat.id ? '#ffffff' : publicTheme.text,
                    border: 'none',
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '3px 10px',
                    margin: 0,
                  }}
                >
                  {cat.label}
                </Tag>
              ))}
            </Space>

            {/* Quick Store Filter Chips when multi-store matches exist */}
            {matchedStoreNames && matchedStoreNames.length > 1 && (
              <div
                style={{
                  marginTop: 8,
                  paddingTop: 8,
                  borderTop: `1px dashed ${publicTheme.softBorder}`,
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 800,
                    color: publicTheme.subtext,
                    marginBottom: 5,
                    textTransform: 'uppercase',
                  }}
                >
                  Filter by Store:
                </div>
                <Space size={5} wrap>
                  <Tag
                    onClick={() => setSelectedStoreFilter('all')}
                    style={{
                      cursor: 'pointer',
                      borderRadius: 999,
                      background: selectedStoreFilter === 'all' ? '#0f172a' : '#f1f5f9',
                      color: selectedStoreFilter === 'all' ? '#ffffff' : '#475569',
                      border: 'none',
                      fontSize: 10.5,
                      fontWeight: 700,
                      margin: 0,
                    }}
                  >
                    All Stores
                  </Tag>
                  {matchedStoreNames.map((st) => (
                    <Tag
                      key={st.slug}
                      onClick={() =>
                        setSelectedStoreFilter(selectedStoreFilter === st.slug ? 'all' : st.slug)
                      }
                      style={{
                        cursor: 'pointer',
                        borderRadius: 999,
                        background:
                          selectedStoreFilter === st.slug ? publicTheme.primary : '#f1f5f9',
                        color: selectedStoreFilter === st.slug ? '#ffffff' : publicTheme.text,
                        border: 'none',
                        fontSize: 10.5,
                        fontWeight: 700,
                        margin: 0,
                      }}
                    >
                      {st.emoji} {st.name}
                    </Tag>
                  ))}
                </Space>
              </div>
            )}
          </div>

          {/* Categorized Results */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {/* 1. PRODUCTS */}
            {(activeCategory === 'all' || activeCategory === 'products') && pList.length > 0 && (
              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '2px 6px',
                    marginBottom: 6,
                  }}
                >
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      color: publicTheme.primary,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                    }}
                  >
                    🛍️ Products Catalog ({pList.length})
                  </span>
                  <span
                    onClick={() => handlePerformGlobalSearch()}
                    style={{
                      fontSize: 11.5,
                      fontWeight: 700,
                      color: publicTheme.primary,
                      cursor: 'pointer',
                    }}
                  >
                    View All →
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {pList.slice(0, activeCategory === 'products' ? 12 : 5).map((prod) => (
                    <div
                      key={prod.id}
                      className="aura-search-item-card"
                      onClick={() => handleSelectResult(prod.targetUrl)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                        <img
                          src={normalizeImageUrl(prod.image) || '/assets/uploads/no_image.png'}
                          alt={prod.name}
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = '/assets/uploads/no_image.png';
                          }}
                          style={{
                            width: 42,
                            height: 42,
                            borderRadius: 10,
                            objectFit: 'cover',
                            flexShrink: 0,
                            border: `1px solid ${publicTheme.softBorder}`,
                            background: '#f8fafc',
                          }}
                        />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span
                              style={{
                                fontSize: 13,
                                fontWeight: 700,
                                color: publicTheme.text,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                maxWidth: '100%',
                              }}
                            >
                              {prod.name}
                            </span>
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 700,
                                padding: '1px 6px',
                                borderRadius: 6,
                                background: 'rgba(47, 111, 237, 0.08)',
                                color: publicTheme.primary,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 3,
                              }}
                            >
                              {prod.storeEmoji} {prod.storeName}
                            </span>
                          </div>
                          <div style={{ fontSize: 11.5, color: publicTheme.subtext, marginTop: 2 }}>
                            <span style={{ fontWeight: 800, color: '#dc2626', marginRight: 6 }}>
                              {formatCurrency(prod.price)}
                            </span>
                            <span>• {prod.category}</span>
                          </div>
                        </div>
                      </div>
                      <ArrowRightOutlined style={{ color: '#94a3b8', fontSize: 12, flexShrink: 0 }} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 2. STORES */}
            {(activeCategory === 'all' || activeCategory === 'shops') && sList.length > 0 && (
              <div>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    color: publicTheme.primary,
                    padding: '2px 6px',
                    marginBottom: 6,
                    textTransform: 'uppercase',
                  }}
                >
                  🏪 Verified Stores & Suppliers ({sList.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {sList.slice(0, activeCategory === 'shops' ? 8 : 3).map((shop) => (
                    <div
                      key={shop.id}
                      className="aura-search-item-card"
                      onClick={() => handleSelectResult(`/shops/${shop.id}`)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <Avatar
                          size={36}
                          src={shop.logo || shop.image ? normalizeImageUrl(shop.logo || shop.image) : undefined}
                          style={{
                            background: publicTheme.ribbon,
                            fontWeight: 800,
                            flexShrink: 0,
                          }}
                        >
                          {shop.logoText || String(shop.name || 'ST').slice(0, 2)}
                        </Avatar>
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color: publicTheme.text,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {shop.name}
                          </div>
                          <div style={{ fontSize: 11, color: publicTheme.subtext }}>
                            {shop.branch || shop.city || 'Official Partner'} •{' '}
                            <StarFilled style={{ color: publicTheme.warning }} /> {shop.rating || '5.0'}
                          </div>
                        </div>
                      </div>
                      <Tag
                        style={{
                          borderRadius: 999,
                          background: 'rgba(47, 111, 237, 0.1)',
                          color: publicTheme.primary,
                          border: 'none',
                          fontSize: 10,
                          fontWeight: 700,
                          margin: 0,
                        }}
                      >
                        Store
                      </Tag>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 3. SERVICES */}
            {(activeCategory === 'all' || activeCategory === 'services') && svList.length > 0 && (
              <div>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    color: publicTheme.primary,
                    padding: '2px 6px',
                    marginBottom: 6,
                    textTransform: 'uppercase',
                  }}
                >
                  🛠️ Services & Solutions
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {svList.slice(0, 3).map((srv) => (
                    <div
                      key={srv.id}
                      className="aura-search-item-card"
                      onClick={() => handleSelectResult(srv.path)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <div
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 9,
                            background: publicTheme.pill,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: publicTheme.primary,
                            flexShrink: 0,
                          }}
                        >
                          <ToolOutlined />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color: publicTheme.text,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {srv.title}
                          </div>
                          <div
                            style={{
                              fontSize: 11,
                              color: publicTheme.subtext,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {srv.description}
                          </div>
                        </div>
                      </div>
                      <Tag
                        style={{
                          borderRadius: 999,
                          background: 'rgba(255, 122, 61, 0.12)',
                          color: publicTheme.accentDark,
                          border: 'none',
                          fontSize: 10,
                          fontWeight: 700,
                          margin: 0,
                        }}
                      >
                        {srv.tag}
                      </Tag>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 4. LEARNING ACADEMY */}
            {(activeCategory === 'all' || activeCategory === 'learn') && lList.length > 0 && (
              <div>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    color: publicTheme.primary,
                    padding: '2px 6px',
                    marginBottom: 6,
                    textTransform: 'uppercase',
                  }}
                >
                  🎓 Learning Academy
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {lList.slice(0, 2).map((lrn) => (
                    <div
                      key={lrn.id}
                      className="aura-search-item-card"
                      onClick={() => handleSelectResult(lrn.path)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <div
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 9,
                            background: 'rgba(245, 158, 11, 0.14)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#d97706',
                            flexShrink: 0,
                          }}
                        >
                          <BookOutlined />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color: publicTheme.text,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {lrn.title}
                          </div>
                          <div
                            style={{
                              fontSize: 11,
                              color: publicTheme.subtext,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {lrn.description}
                          </div>
                        </div>
                      </div>
                      <Tag
                        style={{
                          borderRadius: 999,
                          background: 'rgba(245, 158, 11, 0.14)',
                          color: '#b45309',
                          border: 'none',
                          fontSize: 10,
                          fontWeight: 700,
                          margin: 0,
                        }}
                      >
                        {lrn.tag}
                      </Tag>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 5. WEBSITE PAGES */}
            {(activeCategory === 'all' || activeCategory === 'pages') && pgList.length > 0 && (
              <div>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    color: publicTheme.primary,
                    padding: '2px 6px',
                    marginBottom: 6,
                    textTransform: 'uppercase',
                  }}
                >
                  🧭 Website Quick Navigation
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {pgList.slice(0, 4).map((page) => (
                    <div
                      key={page.id}
                      className="aura-search-item-card"
                      onClick={() => handleSelectResult(page.path)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <div
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 9,
                            background: '#f1f5f9',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#475569',
                            flexShrink: 0,
                          }}
                        >
                          <CompassOutlined />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: publicTheme.text }}>
                            {page.title}
                          </div>
                          <div
                            style={{
                              fontSize: 11,
                              color: publicTheme.subtext,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {toWebsiteBaseUrl(page.path)}
                          </div>
                        </div>
                      </div>
                      <ArrowRightOutlined style={{ color: publicTheme.subtext, fontSize: 12 }} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Empty State */}
            {total === 0 && !isDefaultSuggestions && !analyzedSearch.isUrl && (
              <div style={{ textAlign: 'center', padding: '24px 12px', color: publicTheme.subtext }}>
                <div style={{ fontSize: 26, marginBottom: 6 }}>🔍</div>
                <div style={{ fontWeight: 700, color: publicTheme.text }}>
                  {t('no_results_for', 'No direct match found for')} &ldquo;{searchQuery}&rdquo;
                </div>
                <div style={{ fontSize: 12, marginTop: 4 }}>
                  {t(
                    'search_try_hint',
                    'Press Enter to search across the full product & supplier catalog, or paste any website URL.'
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Footer Submit Bar */}
          {searchQuery.trim() && (
            <div
              onClick={() => handlePerformGlobalSearch()}
              style={{
                marginTop: 12,
                padding: '10px 14px',
                borderRadius: 12,
                background: publicTheme.pill,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
                color: publicTheme.primary,
                fontWeight: 700,
                fontSize: 12.5,
              }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', paddingRight: 8 }}>
                {analyzedSearch.isUrl
                  ? `Open ${analyzedSearch.canonicalUrl}`
                  : `${t('search_all_for', 'Search full catalog for')} "${searchQuery.trim()}"`}
              </span>
              <ArrowRightOutlined style={{ flexShrink: 0 }} />
            </div>
          )}
        </div>
      </>
    );
  };

  // Single Unified Omni-Search Capsule (mounted in main row >=640px, or dedicated full-width row <640px)
  const renderOmniSearchBox = () => (
    <div ref={searchContainerRef} className="aura-omni-search-wrap">
      <div className={`aura-omni-capsule ${isSearchFocused ? 'is-focused' : ''}`}>
        <Dropdown
          menu={{
            items: scopeMenuItems,
            selectedKeys: [activeCategory],
            onClick: ({ key }) => {
              setActiveCategory(key);
              setIsSearchFocused(true);
              searchInputRef.current?.focus();
            },
          }}
          trigger={['click']}
          placement="bottomLeft"
        >
          <button type="button" className="aura-scope-trigger" aria-label="Search Scope">
            <span>{activeScopeLabel}</span>
            <DownOutlined style={{ fontSize: 9, opacity: 0.7 }} />
          </button>
        </Dropdown>

        <span className="aura-omni-input-icon">
          <SearchOutlined />
        </span>

        <input
          ref={searchInputRef}
          type="text"
          className="aura-omni-input"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            if (!isSearchFocused) setIsSearchFocused(true);
          }}
          onFocus={() => setIsSearchFocused(true)}
          onPaste={handleSearchPaste}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handlePerformGlobalSearch();
            }
          }}
          placeholder={t(
            'search_placeholder',
            'Search products, stores, categories, or paste URL...'
          )}
          aria-label="Search website or paste URL"
          autoComplete="off"
        />

        {searchQuery ? (
          <button
            type="button"
            className="aura-omni-clear-btn"
            aria-label="Clear search"
            onClick={() => {
              setSearchQuery('');
              setSelectedStoreFilter('all');
              searchInputRef.current?.focus();
            }}
          >
            <CloseOutlined />
          </button>
        ) : (
          <span className="aura-omni-kbd">Ctrl K</span>
        )}

        <button
          type="button"
          className="aura-omni-submit-btn"
          onClick={() => handlePerformGlobalSearch()}
          aria-label="Submit search"
        >
          <SearchOutlined style={{ fontSize: 14 }} />
          <span className="aura-omni-submit-label">{t('search', 'Search')}</span>
        </button>
      </div>

      {renderSearchDropdown()}
    </div>
  );

  return (
    <div className="aura-web-header-root">
      <OfflineWarningBanner />

      {/* 1. Top B2B Announcement & Utility Strip (Desktop >= 1024px) */}
      <div className="aura-header-topbar">
        <div className="aura-header-topbar-inner">
          <div className="aura-topbar-left">
            <span className="aura-live-badge">
              <span className="aura-live-dot" />
              <span>{t('b2b_network_live', 'Aura B2B Supply Network')}</span>
            </span>
            <span className="aura-topbar-tagline">
              {t(
                'wholesale_sourcing_strip',
                'Direct Wholesale Sourcing • Phnom Penh & Regional Automated Dispatch'
              )}
            </span>
          </div>

          <div className="aura-topbar-right">
            <a href="tel:+85512345678" className="aura-topbar-link">
              <PhoneOutlined />
              <span>+855 12 345 678</span>
            </a>
            {canShowWebsiteTelegram && (
              <>
                <span className="aura-topbar-divider">|</span>
                <a
                  href="https://t.me/aura_emenu_order_bot"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="aura-topbar-link telegram"
                >
                  <SendOutlined />
                  <span>{t('telegram_bot_direct', 'Telegram Order Bot')}</span>
                </a>
              </>
            )}
            <span className="aura-topbar-divider">|</span>
            <Link to="/service" className="aura-topbar-cta">
              <span>{t('request_quote_rfq', 'Request Quote (RFQ)')}</span>
              <ArrowRightOutlined style={{ fontSize: 10 }} />
            </Link>
          </div>
        </div>
      </div>

      {/* 2. Main Glassmorphic Sticky Shell */}
      <div className={`aura-header-glass ${isScrolled ? 'is-scrolled' : ''}`}>
        {/* Primary Row: Brand + Omni-Search (>=640px) + Action Cluster */}
        <div className="aura-header-main-row">
          {/* Left: Hamburger (<1024px) + Brand Logo */}
          <div className="aura-brand-cluster">
            <button
              type="button"
              className="aura-hamburger-btn"
              aria-label="Open Navigation Menu"
              onClick={() => setDrawerVisible(true)}
            >
              <MenuOutlined />
            </button>

            <Link to="/" className="aura-brand-link">
              <AuraLogo
                size={isSmallMobile ? 29 : isTabletOrMobile ? 33 : 37}
                showText={true}
                subtitle="B2B SUPPLY"
                textColor={publicTheme.text}
              />
            </Link>
          </div>

          {/* Center: Omni-Search Capsule on Tablet & Desktop (>= 640px) */}
          {!isSmallMobile && renderOmniSearchBox()}

          {/* Right: Action Cluster */}
          <div className="aura-actions-cluster">
            {/* Language Switcher */}
            <Dropdown menu={{ items: languageMenuItems }} trigger={['click']} placement="bottomRight">
              <button type="button" className="aura-action-pill" aria-label="Change Language">
                <span style={{ fontSize: 16, lineHeight: 1 }}>{activeLanguage?.flag || '🇰🇭'}</span>
                <span className="aura-lang-iso-text">
                  {(activeLanguage?.iso || currentLanguage || 'KM').toUpperCase()}
                </span>
                <DownOutlined style={{ fontSize: 9, opacity: 0.6 }} />
              </button>
            </Dropdown>

            {/* Wishlist Button (>= 640px; on phones available in MobileBottomNav & Drawer) */}
            <span className="aura-wishlist-header-btn">
              <Badge count={wishlistItemCount} size="small" offset={[-2, 4]}>
                <button
                  type="button"
                  className="aura-action-pill icon-only"
                  aria-label="Wishlist"
                  onClick={() => navigate('/wishlist')}
                >
                  <HeartOutlined style={{ fontSize: 16 }} />
                </button>
              </Badge>
            </span>

            {/* Shopping Cart Pill */}
            {(() => {
              const displayCount = Number.isFinite(cartItemCount) ? Math.max(0, cartItemCount) : 0;
              const displayTotal = Number.isFinite(cartTotal) ? Math.max(0, cartTotal) : 0;
              return (
                <button
                  type="button"
                  data-cart-target="true"
                  className={`aura-action-pill ${displayCount > 0 ? 'cart-active' : ''}`}
                  aria-label="Shopping Cart"
                  onClick={() => navigate('/cart')}
                >
                  <Badge
                    count={isTabletOrMobile ? displayCount : 0}
                    size="small"
                    offset={[2, -3]}
                  >
                    <ShoppingCartOutlined style={{ fontSize: 17 }} />
                  </Badge>
                  <span className="aura-cart-label-text">{t('cart', 'Cart')}</span>
                  {!isTabletOrMobile && displayCount > 0 && (
                    <span className="aura-cart-count-pill">{displayCount}</span>
                  )}
                  {displayTotal > 0 && (
                    <span className="aura-cart-subtotal-text" style={{ fontWeight: 800 }}>
                      {formatCurrency(displayTotal)}
                    </span>
                  )}
                </button>
              );
            })()}

            {/* Operations ERP Portal Quick Button (Staff / Admin) */}
            {canAccessOperationsPortal && (
              <button
                type="button"
                className="aura-portal-pill"
                onClick={() => navigate('/admins/dashboard')}
              >
                <ThunderboltOutlined style={{ color: '#fbbf24', fontSize: 14 }} />
                <span className="aura-portal-label-text">
                  {t('operations_portal', 'ERP Portal')}
                </span>
              </button>
            )}

            {/* Account / Workspace Dropdown */}
            <Dropdown
              menu={{
                items: userMenuItems,
                onClick: handleMenuClick,
              }}
              placement="bottomRight"
              trigger={['click']}
            >
              <button type="button" className="aura-account-pill" aria-label="Account Menu">
                <Avatar
                  size={27}
                  src={user?.avatar ? normalizeImageUrl(user.avatar) : undefined}
                  icon={<UserOutlined />}
                  style={{
                    background: user ? publicTheme.primary : '#64748b',
                    flexShrink: 0,
                  }}
                />
                <span className="aura-account-meta">
                  <span className="aura-account-name">
                    {user ? user.name : t('guest', 'Account')}
                  </span>
                  <span className="aura-account-role">
                    {user ? t('workspace_ready', 'Workspace') : t('sign_in', 'Sign in ▾')}
                  </span>
                </span>
              </button>
            </Dropdown>
          </div>
        </div>

        {/* Dedicated Full-Width Search Row on Mobile Phones (< 640px) */}
        {isSmallMobile && (
          <div className="aura-mobile-search-row">{renderOmniSearchBox()}</div>
        )}

        {/* Secondary Sub-Navigation & Quick Scrollable Category Strip (Hidden on mobile phones) */}
        {!isPhone && (
          <nav className="aura-subnav-bar" aria-label="Primary Website Navigation">
            <div className="aura-subnav-inner">
              <div className="aura-nav-scroll-track">
                {navItems.map((item) => {
                  const isActive =
                    currentPage === item.key ||
                    (item.key !== '/' && currentPage.startsWith(item.key));
                  return (
                    <Link
                      key={item.key}
                      to={item.key}
                      className={`aura-nav-pill ${isActive ? 'is-active' : ''}`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </Link>
                  );
                })}

                {/* Quick Mobile/Tablet E-Menu Pill inside horizontal scroll track */}
                {isTabletOrMobile && canShowWebsiteEmenu && (
                  <Link to="/menu" className="aura-nav-pill">
                    <CoffeeOutlined style={{ color: '#ea580c' }} />
                    <span>{t('digital_emenu', 'E-Menu')}</span>
                  </Link>
                )}
              </div>

              {/* Desktop Right-Side Value Highlights */}
              <div className="aura-subnav-highlights">
                {canShowWebsiteEmenu && (
                  <Link to="/menu" className="aura-highlight-chip emenu">
                    <CoffeeOutlined />
                    <span>{t('live_digital_emenu', 'Live Digital E-Menu')}</span>
                  </Link>
                )}
                <Link to="/products" className="aura-highlight-chip wholesale">
                  <span>⚡ {t('bulk_b2b_pricing', 'Bulk Tier Pricing (-22%)')}</span>
                </Link>
              </div>
            </div>
          </nav>
        )}
      </div>

      {/* 3. Slide-Over Navigation & Workspace Drawer (Mobile & Tablet) */}
      <Drawer
        title={
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <AuraLogo size={28} showText={true} subtitle="B2B SUPPLY" textColor={publicTheme.text} />
          </div>
        }
        placement="left"
        onClose={() => setDrawerVisible(false)}
        open={drawerVisible}
        styles={{
          body: { padding: '14px 16px 24px' },
          header: { padding: '12px 16px', borderBottom: `1px solid ${publicTheme.softBorder}` },
        }}
        width={screens.xs ? 295 : 330}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Account Hero Card */}
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 16,
              background: user
                ? 'linear-gradient(135deg, rgba(47, 111, 237, 0.09), rgba(59, 130, 246, 0.04))'
                : '#f8fafc',
              border: `1px solid ${publicTheme.softBorder}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <Avatar
                size={38}
                src={user?.avatar ? normalizeImageUrl(user.avatar) : undefined}
                icon={<UserOutlined />}
                style={{ background: user ? publicTheme.primary : '#64748b', flexShrink: 0 }}
              />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontWeight: 800,
                    fontSize: 13.5,
                    color: publicTheme.text,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {user ? user.name : t('guest_workspace', 'Guest Workspace')}
                </div>
                <div style={{ fontSize: 11, color: publicTheme.subtext }}>
                  {user
                    ? user.email || user.role || t('authenticated', 'Authenticated Member')
                    : t('public_catalog_mode', 'Sign in for wholesale orders & tracking')}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              {!user ? (
                <>
                  <Button
                    type="primary"
                    icon={<LoginOutlined />}
                    onClick={() => {
                      navigate('/login');
                      setDrawerVisible(false);
                    }}
                    style={{ flex: 1, borderRadius: 10, fontWeight: 700, height: 36 }}
                  >
                    {t('sign_in', 'Sign In')}
                  </Button>
                  <Button
                    icon={<UserAddOutlined />}
                    onClick={() => {
                      navigate('/login?tab=register');
                      setDrawerVisible(false);
                    }}
                    style={{ flex: 1, borderRadius: 10, fontWeight: 600, height: 36 }}
                  >
                    {t('register', 'Register')}
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    icon={<UserOutlined />}
                    onClick={() => {
                      navigate('/profile');
                      setDrawerVisible(false);
                    }}
                    style={{ flex: 1, borderRadius: 10, fontWeight: 600, height: 36 }}
                  >
                    {t('profile', 'Profile')}
                  </Button>
                  {canAccessOperationsPortal && (
                    <Button
                      type="primary"
                      icon={<ThunderboltOutlined />}
                      onClick={() => {
                        navigate('/admins/dashboard');
                        setDrawerVisible(false);
                      }}
                      style={{
                        flex: 1,
                        borderRadius: 10,
                        fontWeight: 700,
                        height: 36,
                        background: '#0f172a',
                      }}
                    >
                      {t('erp_portal', 'ERP Portal')}
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Primary Navigation Links */}
          <div>
            <div
              style={{
                fontSize: 11,
                fontWeight: 800,
                color: publicTheme.subtext,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                padding: '0 4px 6px',
              }}
            >
              {t('navigation', 'Explore Portal')}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {navItems.map((item) => {
                const active =
                  currentPage === item.key ||
                  (item.key !== '/' && currentPage.startsWith(item.key));
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      navigate(item.key);
                      setDrawerVisible(false);
                    }}
                    style={{
                      height: 42,
                      padding: '0 12px',
                      borderRadius: 12,
                      border: active
                        ? '1px solid rgba(47, 111, 237, 0.25)'
                        : '1px solid transparent',
                      background: active ? publicTheme.pill : 'transparent',
                      color: active ? publicTheme.primary : publicTheme.text,
                      fontWeight: active ? 700 : 600,
                      fontSize: 13.5,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                      {item.icon}
                      <span>{item.label}</span>
                    </span>
                    <ArrowRightOutlined style={{ fontSize: 11, opacity: active ? 0.9 : 0.35 }} />
                  </button>
                );
              })}

              {canShowWebsiteEmenu && (
                <button
                  type="button"
                  onClick={() => {
                    navigate('/menu');
                    setDrawerVisible(false);
                  }}
                  style={{
                    height: 42,
                    padding: '0 12px',
                    borderRadius: 12,
                    border: '1px solid rgba(249, 115, 22, 0.22)',
                    background: 'rgba(249, 115, 22, 0.07)',
                    color: '#c2410c',
                    fontWeight: 700,
                    fontSize: 13.5,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                    <CoffeeOutlined />
                    <span>{t('live_digital_emenu', 'Live Digital E-Menu')}</span>
                  </span>
                  <ArrowRightOutlined style={{ fontSize: 11 }} />
                </button>
              )}
            </div>
          </div>

          {/* Quick Shortcuts */}
          <div>
            <div
              style={{
                fontSize: 11,
                fontWeight: 800,
                color: publicTheme.subtext,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                padding: '0 4px 6px',
              }}
            >
              {t('quick_shortcuts', 'Quick Access')}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <Button
                icon={<HeartOutlined />}
                onClick={() => {
                  navigate('/wishlist');
                  setDrawerVisible(false);
                }}
                style={{
                  height: 40,
                  borderRadius: 11,
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {t('wishlist', 'Wishlist')} {wishlistItemCount > 0 ? `(${wishlistItemCount})` : ''}
              </Button>
              <Button
                icon={<ShoppingCartOutlined />}
                onClick={() => {
                  navigate('/cart');
                  setDrawerVisible(false);
                }}
                style={{
                  height: 40,
                  borderRadius: 11,
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {t('cart', 'Cart')} {cartItemCount > 0 ? `(${cartItemCount})` : ''}
              </Button>
            </div>
          </div>

          {/* Language Switcher Grid */}
          <div
            style={{
              padding: '12px',
              borderRadius: 14,
              background: '#f8fafc',
              border: `1px solid ${publicTheme.softBorder}`,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 8,
              }}
            >
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  color: publicTheme.subtext,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                }}
              >
                🌐 {t('language', 'Language / ភាសា')}
              </span>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: publicTheme.primary }}>
                {activeLanguage?.native}
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
              {supportedLanguages.map((l) => {
                const isSelected = currentLanguage === l.code;
                return (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => setLanguage(l.code)}
                    style={{
                      padding: '6px 2px',
                      borderRadius: 9,
                      border: isSelected
                        ? `2px solid ${publicTheme.primary}`
                        : `1px solid ${publicTheme.softBorder}`,
                      background: isSelected ? 'rgba(47, 111, 237, 0.1)' : '#ffffff',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 2,
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ fontSize: 17 }}>{l.flag}</span>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: isSelected ? 800 : 600,
                        color: isSelected ? publicTheme.primary : publicTheme.text,
                      }}
                    >
                      {(l.iso || l.code).toUpperCase()}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Support & Sign Out Footer */}
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 12,
              background: '#0f172a',
              color: '#e2e8f0',
              fontSize: 12,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span>📞 Hotline: +855 12 345 678</span>
            {canShowWebsiteTelegram && (
              <a
                href="https://t.me/aura_emenu_order_bot"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: '#38bdf8', fontWeight: 700, textDecoration: 'none' }}
              >
                Telegram →
              </a>
            )}
          </div>

          {user && (
            <Button
              block
              danger
              icon={<LogoutOutlined />}
              onClick={() => {
                logout();
                navigate('/');
                setDrawerVisible(false);
              }}
              style={{ height: 40, borderRadius: 11, fontWeight: 600 }}
            >
              {t('logout', 'Sign Out')}
            </Button>
          )}
        </div>
      </Drawer>
    </div>
  );
};

export default Header;
