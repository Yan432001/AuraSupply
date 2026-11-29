import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Card,
  Tabs,
  Table,
  Button,
  Input,
  Select,
  Switch,
  Tag,
  Space,
  Row,
  Col,
  Statistic,
  Modal,
  Drawer,
  Form,
  InputNumber,
  Divider,
  Badge,
  Tooltip,
  Popconfirm,
  Alert,
  Typography,
  Empty,
  message,
} from 'antd';
import {
  ShopOutlined,
  AppstoreOutlined,
  PictureOutlined,
  FileTextOutlined,
  SettingOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  EyeOutlined,
  ReloadOutlined,
  GlobalOutlined,
  CheckCircleOutlined,
  RocketOutlined,
  SearchOutlined,
  LinkOutlined,
  SaveOutlined,
  QrcodeOutlined,
  BarcodeOutlined,
  BookOutlined,
  BankOutlined,
  CalendarOutlined,
  ShoppingOutlined,
  StarFilled,
  StarOutlined,
  ArrowRightOutlined,
  MenuOutlined,
  QuestionCircleOutlined,
  LayoutOutlined,
  BgColorsOutlined,
  DesktopOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAdminTheme } from '../../hooks/useAdminTheme';
import { useAdminModules } from '../../contexts/AdminModulesContext';
import { useTranslation } from '../../contexts/LanguageContext';
import AuraAssetUploader from '../../components/common/AuraAssetUploader';
import useTableBulkSelection from '../../hooks/useTableBulkSelection';
import ListBulkActionsBar from '../../components/common/ListBulkActionsBar';
import ModernAuraLogin, {
  DEFAULT_ADMIN_LOGIN_UI,
  ADMIN_LOGIN_UI_PRESETS,
  ADMIN_LOGIN_UI_STORAGE_KEY,
} from './auth/ModernAuraLogin';

const { Title, Text, Paragraph } = Typography;
const { Option } = Select;
const { TextArea } = Input;

// ============================================================================
// STORAGE KEYS & SHARED HELPERS (Preserved for backward compatibility)
// ============================================================================
export const STOREFRONT_KEYS = {
  SHOPS: 'aura_storefront_shops_v1',
  BANNERS: 'aura_storefront_banners_v1',
  PAGES: 'aura_storefront_pages_v1',
  SETTINGS: 'aura_storefront_settings_v1',
  LIVE_PRODUCTS: 'aura_admin_live_products_v2',
};

const DEFAULT_SHOPS = [
  {
    id: 3,
    name: 'Aura Specialty Coffee',
    company: 'Aura Specialty Coffee',
    slug: 'aura-coffee',
    category: 'Coffee & Roastery',
    address: '#128 Norodom Blvd, Sangkat Tonle Bassac',
    city: 'Phnom Penh',
    phone: '+855 12 888 101',
    email: 'coffee@aurasupply.com',
    telegram_handle: '@aura_coffee_kh',
    open_hours: '06:30 AM - 09:00 PM',
    delivery_enabled: true,
    pickup_enabled: true,
    status: 'active',
    featured: true,
    banner: '/assets/banners/coffee-hero.svg',
    logo: '/assets/logos/logo-main.svg',
  },
];

const DEFAULT_BANNERS = [
  {
    id: 1,
    title: 'Direct B2B Wholesale & Multi-Store Supply',
    subtitle: 'Order directly from verified stores with real-time warehouse stock.',
    badge: 'LIVE INVENTORY',
    cta_text: 'Explore Catalog',
    cta_link: '/products',
    store_id: 'all',
    image: '/assets/banners/coffee-hero.svg',
    sort_order: 1,
    status: 'active',
  },
];

const DEFAULT_PAGES = [
  {
    id: 1,
    title: 'About Aura Supply',
    slug: 'about-us',
    category: 'Company',
    status: 'published',
    show_in_footer: true,
    updated_at: '2026-04-01',
    content: 'Aura Supply connects retail branches, specialty stores, and wholesale distribution under one unified inventory platform.',
  },
];

const DEFAULT_SHOP_SETTINGS = {
  storefront_title: 'AURA B2B & Multi-Store Supply',
  tagline: 'Unified Multi-Branch Storefront & Wholesale Supply Network',
  online_ordering_enabled: true,
  guest_checkout_enabled: true,
  min_order_amount: 10.0,
  free_delivery_threshold: 50.0,
  default_delivery_fee: 2.0,
  support_phone: '+855 12 345 678',
  support_email: 'support@aurasupply.com',
  address: 'Phnom Penh, Cambodia',
  owner_telegram_phone: '+855 12 345 678',
  owner_telegram_username: '@AuraOwner',
  telegram_bot_username: '@AuraSupplyOrderBot',
  facebook_url: 'https://facebook.com/aurasupply',
  site_logo: '/assets/logos/logo-main.svg',
  currency_display: 'USD_KHR',
  exchange_rate_khr: 4100,
  announcement_bar: '🚚 Free delivery on orders over $50 • All products synced live with Admin Inventory!',
};

export const LOAD_STOREFRONT_SHOPS = () => {
  try {
    const raw = localStorage.getItem(STOREFRONT_KEYS.SHOPS);
    return raw ? JSON.parse(raw) : DEFAULT_SHOPS;
  } catch {
    return DEFAULT_SHOPS;
  }
};

export const LOAD_STOREFRONT_BANNERS = () => {
  try {
    const raw = localStorage.getItem(STOREFRONT_KEYS.BANNERS);
    return raw ? JSON.parse(raw) : DEFAULT_BANNERS;
  } catch {
    return DEFAULT_BANNERS;
  }
};

export const LOAD_CUSTOM_PAGES = () => {
  try {
    const raw = localStorage.getItem(STOREFRONT_KEYS.PAGES);
    return raw ? JSON.parse(raw) : DEFAULT_PAGES;
  } catch {
    return DEFAULT_PAGES;
  }
};

export const LOAD_SHOP_SETTINGS = () => {
  try {
    const raw = localStorage.getItem(STOREFRONT_KEYS.SETTINGS);
    return raw ? { ...DEFAULT_SHOP_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SHOP_SETTINGS;
  } catch {
    return DEFAULT_SHOP_SETTINGS;
  }
};

export const LOAD_LIVE_PRODUCTS = () => {
  try {
    const raw = localStorage.getItem(STOREFRONT_KEYS.LIVE_PRODUCTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.products) ? parsed.products : [];
      if (arr.length > 0) return arr;
    }
  } catch (_) {}
  return [];
};

const getAuthHeaders = () => {
  const token =
    localStorage.getItem('aura_admin_token') ||
    localStorage.getItem('admin_token') ||
    localStorage.getItem('token') ||
    localStorage.getItem('auth_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const mapMenuToTab = (menuKey) => {
  if (!menuKey) return 'website-overview';
  if (menuKey === 'shop-control' || menuKey === 'store-products') return 'shop-control';
  if (menuKey === 'slider-settings') return 'slider-settings';
  if (
    menuKey === 'list-pages' ||
    menuKey === 'cms-posts' ||
    menuKey === 'cms-categories' ||
    menuKey === 'cms-dashboard'
  ) {
    return 'list-pages';
  }
  if (
    menuKey === 'shop-settings' ||
    menuKey === 'cms-settings' ||
    menuKey === 'cms-qrcode' ||
    menuKey === 'telegram' ||
    menuKey === 'telegram-groups'
  ) {
    return 'shop-settings';
  }
  if (menuKey === 'login-ui-settings' || menuKey === 'admin-login-ui') {
    return 'login-ui-settings';
  }
  return 'website-overview';
};

// ============================================================================
// MAIN COMPONENT: UNIFIED WEBSITE & STOREFRONT CONTROL CENTER
// ============================================================================
export default function AdminFrontEndManager({ initialTab }) {
  const adminTheme = useAdminTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const { isModuleOpen, toggleModule, isWebsiteOnline } = useAdminModules();
  const { t, currentLanguage } = useTranslation();
  const isKh = currentLanguage === 'khmer' || currentLanguage === 'kh';

  const searchParams = new URLSearchParams(location.search);
  const menuFromUrl = searchParams.get('menu') || searchParams.get('tab') || initialTab;

  const [activeTab, setActiveTab] = useState(() => mapMenuToTab(menuFromUrl));
  const [cmsSubTab, setCmsSubTab] = useState('pages');
  const [loading, setLoading] = useState(false);

  // Live Data States (Single Source of Truth from MySQL API)
  const [shops, setShops] = useState(() => LOAD_STOREFRONT_SHOPS());
  const [products, setProducts] = useState(() => LOAD_LIVE_PRODUCTS());
  const [banners, setBanners] = useState(() => LOAD_STOREFRONT_BANNERS());
  const [pages, setPages] = useState(() => LOAD_CUSTOM_PAGES());
  const [menus, setMenus] = useState([]);
  const [posts, setPosts] = useState([]);
  const [faqs, setFaqs] = useState([]);

  const shopSelection = useTableBulkSelection({ dataSource: shops, rowKey: 'id' });
  const bannerSelection = useTableBulkSelection({ dataSource: banners, rowKey: 'id' });
  const pageSelection = useTableBulkSelection({ dataSource: pages, rowKey: 'id' });
  const menuSelection = useTableBulkSelection({ dataSource: menus, rowKey: 'id' });
  const postSelection = useTableBulkSelection({ dataSource: posts, rowKey: 'id' });
  const faqSelection = useTableBulkSelection({ dataSource: faqs, rowKey: 'id' });
  const storeProdSelection = useTableBulkSelection({ dataSource: products, rowKey: 'id' });
  const [shopSettings, setShopSettings] = useState(() => LOAD_SHOP_SETTINGS());
  const [loginUi, setLoginUi] = useState(() => {
    try {
      const raw = localStorage.getItem(ADMIN_LOGIN_UI_STORAGE_KEY);
      return raw ? { ...DEFAULT_ADMIN_LOGIN_UI, ...JSON.parse(raw) } : DEFAULT_ADMIN_LOGIN_UI;
    } catch {
      return DEFAULT_ADMIN_LOGIN_UI;
    }
  });
  const [savingLoginUi, setSavingLoginUi] = useState(false);

  // Store Catalog Drawer State (Read-only view of Inventory products for a specific store)
  const [catalogDrawerStore, setCatalogDrawerStore] = useState(null);
  const [catalogSearch, setCatalogSearch] = useState('');

  // Modals for Store, Banner, Page, Menu, Post, FAQ
  const [shopModalOpen, setShopModalOpen] = useState(false);
  const [editingShop, setEditingShop] = useState(null);
  const [shopForm] = Form.useForm();

  const [bannerModalOpen, setBannerModalOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState(null);
  const [bannerForm] = Form.useForm();

  const [pageModalOpen, setPageModalOpen] = useState(false);
  const [editingPage, setEditingPage] = useState(null);
  const [pageForm] = Form.useForm();

  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [editingMenu, setEditingMenu] = useState(null);
  const [menuForm] = Form.useForm();

  const [postModalOpen, setPostModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState(null);
  const [postForm] = Form.useForm();

  const [faqModalOpen, setFaqModalOpen] = useState(false);
  const [editingFaq, setEditingFaq] = useState(null);
  const [faqForm] = Form.useForm();

  const [settingsForm] = Form.useForm();

  useEffect(() => {
    setActiveTab(mapMenuToTab(menuFromUrl));
  }, [menuFromUrl]);

  // Fetch all live data from backend APIs
  const fetchAllWebsiteData = useCallback(async () => {
    setLoading(true);
    try {
      const [shopsRes, prodsRes, bannersRes, settingsRes, cmsBootRes] = await Promise.allSettled([
        axios.get('/api/shops'),
        axios.get('/api/products?limit=500'),
        axios.get('/api/banners'),
        axios.get('/api/shop-settings'),
        axios.get('/api/cms/bootstrap'),
      ]);

      // 1. Stores (aura_companies where group_name = 'biller')
      if (shopsRes.status === 'fulfilled') {
        const list = shopsRes.value.data?.data || shopsRes.value.data;
        if (Array.isArray(list) && list.length > 0) {
          setShops(list);
          localStorage.setItem(STOREFRONT_KEYS.SHOPS, JSON.stringify(list));
        }
      }

      // 2. Products (Strictly from InventoryModel / aura_products)
      if (prodsRes.status === 'fulfilled') {
        const list = Array.isArray(prodsRes.value.data?.data)
          ? prodsRes.value.data.data
          : Array.isArray(prodsRes.value.data?.data?.products)
          ? prodsRes.value.data.data.products
          : [];
        setProducts(list);
        localStorage.setItem(STOREFRONT_KEYS.LIVE_PRODUCTS, JSON.stringify(list));
      }

      // 3. Hero Banners
      if (bannersRes.status === 'fulfilled') {
        const list = bannersRes.value.data?.data || bannersRes.value.data;
        if (Array.isArray(list)) {
          setBanners(list);
          localStorage.setItem(STOREFRONT_KEYS.BANNERS, JSON.stringify(list));
        }
      }

      // 4. CMS Bootstrap (Pages, Menus, Posts, FAQs, Settings)
      let mergedSettings = { ...LOAD_SHOP_SETTINGS() };
      if (settingsRes.status === 'fulfilled' && settingsRes.value.data?.data) {
        mergedSettings = { ...mergedSettings, ...settingsRes.value.data.data };
      }
      if (cmsBootRes.status === 'fulfilled' && cmsBootRes.value.data?.data) {
        const cms = cmsBootRes.value.data.data;
        if (Array.isArray(cms.pages) && cms.pages.length > 0) {
          setPages(cms.pages);
          localStorage.setItem(STOREFRONT_KEYS.PAGES, JSON.stringify(cms.pages));
        }
        if (Array.isArray(cms.menus)) setMenus(cms.menus);
        if (Array.isArray(cms.posts)) setPosts(cms.posts);
        if (Array.isArray(cms.faqs)) setFaqs(cms.faqs);
        if (cms.settings) {
          mergedSettings = {
            ...mergedSettings,
            storefront_title: cms.settings.site_name || mergedSettings.storefront_title,
            tagline: cms.settings.tagline || mergedSettings.tagline,
            support_phone: cms.settings.phone || mergedSettings.support_phone,
            support_email: cms.settings.email || mergedSettings.support_email,
            address: cms.settings.address || mergedSettings.address,
            site_logo: cms.settings.site_logo || mergedSettings.site_logo,
            facebook_url: cms.settings.facebook_url || mergedSettings.facebook_url,
          };
        }
      }
      setShopSettings(mergedSettings);
      settingsForm.setFieldsValue(mergedSettings);
      if (mergedSettings.admin_login_ui && typeof mergedSettings.admin_login_ui === 'object') {
        const syncedUi = { ...DEFAULT_ADMIN_LOGIN_UI, ...mergedSettings.admin_login_ui };
        setLoginUi(syncedUi);
        try {
          localStorage.setItem(ADMIN_LOGIN_UI_STORAGE_KEY, JSON.stringify(syncedUi));
        } catch (_) {}
      }
    } catch (err) {
      console.warn('Website data sync note:', err.message);
    } finally {
      setLoading(false);
    }
  }, [settingsForm]);

  useEffect(() => {
    fetchAllWebsiteData();
    const onProductsUpdated = () => fetchAllWebsiteData();
    window.addEventListener('aura_live_products_updated', onProductsUpdated);
    return () => window.removeEventListener('aura_live_products_updated', onProductsUpdated);
  }, [fetchAllWebsiteData]);

  // Compute product count and stock count per store from Inventory products
  const storeStatsMap = useMemo(() => {
    const map = {};
    shops.forEach((s) => {
      map[Number(s.id)] = { totalProducts: 0, activeProducts: 0, featuredProducts: 0, totalStock: 0 };
    });
    products.forEach((p) => {
      const bid = Number(p.biller_id || p.storeId || p.shop_id || 3);
      if (!map[bid]) {
        map[bid] = { totalProducts: 0, activeProducts: 0, featuredProducts: 0, totalStock: 0 };
      }
      map[bid].totalProducts += 1;
      if (p.status !== 0 && p.status !== 'inactive') map[bid].activeProducts += 1;
      if (p.featured) map[bid].featuredProducts += 1;
      map[bid].totalStock += Number(p.quantity ?? p.stockCount ?? 0);
    });
    return map;
  }, [shops, products]);

  const handleToggleWebsiteOnline = async (checked) => {
    toggleModule('ecommerce', checked);
    toggleModule('shop', checked);
    try {
      await axios.post(
        '/api/admin/modules/toggle-master',
        { module_key: 'ecommerce', is_enabled: checked ? 1 : 0 },
        { headers: getAuthHeaders() }
      );
    } catch (_) {}
    message.success(
      checked
        ? 'Website ត្រូវបានបើកដំណើរការជាសាធារណៈ (Public Website is now ONLINE)'
        : 'Website ត្រូវបានដាក់ក្នុងទម្រង់ជួសជុល (Maintenance Mode enabled)'
    );
  };

  // Quick toggle product featured / status directly in Inventory
  const handleQuickUpdateInventoryProduct = async (product, updates) => {
    try {
      await axios.put(
        `/api/products/${product.id}`,
        {
          ...product,
          ...updates,
          biller_id: Number(product.biller_id || product.storeId || product.shop_id || 3),
        },
        { headers: getAuthHeaders() }
      );
      message.success(`បានកែប្រែស្ថានភាពទំនិញ "${product.name}" ក្នុង Inventory!`);
      fetchAllWebsiteData();
      window.dispatchEvent(new CustomEvent('aura_live_products_updated'));
    } catch (err) {
      message.error('បរាជ័យក្នុងការកែប្រែទំនិញ: ' + (err.response?.data?.message || err.message));
    }
  };

  // ============================================================================
  // STORE CRUD (aura_companies where group_name = 'biller')
  // ============================================================================
  const handleToggleShopEmenu = async (shop, checked) => {
    try {
      const res = await axios.patch(
        `/api/shops/${shop.id}/emenu`,
        { emenu_enabled: checked },
        { headers: getAuthHeaders() }
      );
      if (res.data?.success !== false) {
        setShops((prev) =>
          prev.map((item) => (Number(item.id) === Number(shop.id) ? { ...item, emenu_enabled: checked } : item))
        );
        message.success(
          checked
            ? `${shop.company || shop.name}: Web eMenu (/menu) enabled`
            : `${shop.company || shop.name}: Web eMenu (/menu) disabled`
        );
        window.dispatchEvent(new CustomEvent('aura_storefront_updated'));
      }
    } catch (err) {
      message.error('Failed to update eMenu setting: ' + (err.response?.data?.message || err.message));
    }
  };

  const handleToggleShopTelegram = async (shop, checked) => {
    try {
      const res = await axios.patch(
        `/api/shops/${shop.id}/telegram`,
        { telegram_enabled: checked },
        { headers: getAuthHeaders() }
      );
      if (res.data?.success !== false) {
        setShops((prev) =>
          prev.map((item) => (Number(item.id) === Number(shop.id) ? { ...item, telegram_enabled: checked } : item))
        );
        message.success(
          checked
            ? `${shop.company || shop.name}: Telegram Mini App (/tma & Bot) enabled`
            : `${shop.company || shop.name}: Telegram Mini App (/tma & Bot) disabled`
        );
        window.dispatchEvent(new CustomEvent('aura_storefront_updated'));
      }
    } catch (err) {
      message.error('Failed to update Telegram setting: ' + (err.response?.data?.message || err.message));
    }
  };

  const handleOpenShopModal = (shop = null) => {
    setEditingShop(shop);
    if (shop) {
      shopForm.setFieldsValue({
        name: shop.company || shop.name,
        slug: shop.slug || shop.store_slug || '',
        category: shop.category || 'Retail & Wholesale Store',
        city: shop.city || 'Phnom Penh',
        address: shop.address || '',
        phone: shop.phone || '',
        email: shop.email || '',
        open_hours: shop.open_hours || '08:00 AM - 08:00 PM',
        logo: shop.logo || '',
        banner: shop.banner || '',
        status: shop.status || 'active',
        emenu_enabled: Boolean(Number(shop.emenu_enabled)),
        telegram_enabled: shop.telegram_enabled === undefined ? true : Boolean(Number(shop.telegram_enabled)),
      });
    } else {
      shopForm.resetFields();
      shopForm.setFieldsValue({
        category: 'Retail & Wholesale Store',
        city: 'Phnom Penh',
        open_hours: '08:00 AM - 08:00 PM',
        status: 'active',
        emenu_enabled: false,
        telegram_enabled: true,
      });
    }
    setShopModalOpen(true);
  };

  const handleSaveShop = async () => {
    try {
      const vals = await shopForm.validateFields();
      const payload = {
        ...vals,
        company: vals.name,
        emenu_enabled: Boolean(vals.emenu_enabled),
        telegram_enabled: vals.telegram_enabled !== false,
        id: editingShop?.id,
      };
      if (editingShop?.id) {
        await axios.put(`/api/shops/${editingShop.id}`, payload, { headers: getAuthHeaders() });
        message.success(`បានរក្សាទុកព័ត៌មានហាង "${vals.name}" ដោយជោគជ័យ!`);
      } else {
        await axios.post('/api/shops', payload, { headers: getAuthHeaders() });
        message.success(`បានបង្កើតហាងថ្មី "${vals.name}" ដោយជោគជ័យ!`);
      }
      setShopModalOpen(false);
      fetchAllWebsiteData();
      window.dispatchEvent(new CustomEvent('aura_storefront_updated'));
    } catch (err) {
      if (err.errorFields && err.errorFields.length > 0) {
        const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
        message.warning(`សូមបំពេញគ្រប់ព័ត៌មានដែលចាំបាច់ (Required): ${missing.join(', ')}`);
        return;
      }
      message.error(err.response?.data?.message || 'សូមពិនិត្យព័ត៌មានហាងឡើងវិញ');
    }
  };

  // ============================================================================
  // HERO BANNER CRUD (/api/banners)
  // ============================================================================
  const handleOpenBannerModal = (banner = null) => {
    setEditingBanner(banner);
    if (banner) {
      bannerForm.setFieldsValue({
        title: banner.title,
        subtitle: banner.subtitle,
        badge: banner.badge || 'FEATURED',
        cta_text: banner.cta_text || 'Shop Now',
        cta_link: banner.cta_link || '/products',
        image: banner.image || banner.image_url || '',
        sort_order: banner.sort_order || 1,
        status: banner.status || 'active',
      });
    } else {
      bannerForm.resetFields();
      bannerForm.setFieldsValue({
        badge: 'SPECIAL OFFER',
        cta_text: 'Explore Products',
        cta_link: '/products',
        sort_order: banners.length + 1,
        status: 'active',
      });
    }
    setBannerModalOpen(true);
  };

  const handleSaveBanner = async () => {
    try {
      const vals = await bannerForm.validateFields();
      if (editingBanner?.id) {
        await axios.put(`/api/banners/${editingBanner.id}`, vals, { headers: getAuthHeaders() });
        message.success('បានកែប្រែផ្ទាំងបដា (Hero Banner) ដោយជោគជ័យ!');
      } else {
        await axios.post('/api/banners', vals, { headers: getAuthHeaders() });
        message.success('បានបន្ថែមផ្ទាំងបដាថ្មីដោយជោគជ័យ!');
      }
      setBannerModalOpen(false);
      fetchAllWebsiteData();
      window.dispatchEvent(new CustomEvent('aura_storefront_updated'));
    } catch (err) {
      if (err.errorFields && err.errorFields.length > 0) {
        const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
        message.warning(`សូមបំពេញគ្រប់ព័ត៌មានផ្ទាំងបដាដែលចាំបាច់ (Required): ${missing.join(', ')}`);
        return;
      }
      message.error(err.response?.data?.message || 'បរាជ័យក្នុងការរក្សាទុកផ្ទាំងបដា');
    }
  };

  const handleDeleteBanner = async (id) => {
    try {
      await axios.delete(`/api/banners/${id}`, { headers: getAuthHeaders() });
      message.success('បានលុបផ្ទាំងបដាដោយជោគជ័យ');
      fetchAllWebsiteData();
      window.dispatchEvent(new CustomEvent('aura_storefront_updated'));
    } catch (err) {
      message.error('បរាជ័យក្នុងការលុបផ្ទាំងបដា');
    }
  };

  // ============================================================================
  // CMS PAGES, MENUS, POSTS & FAQS CRUD (/api/cms/*)
  // ============================================================================
  const handleSavePage = async () => {
    try {
      const vals = await pageForm.validateFields();
      const slug =
        vals.slug ||
        String(vals.title || '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
      const payload = { ...vals, slug, id: editingPage?.id };
      if (editingPage?.id) {
        await axios.put(`/api/cms/pages/${editingPage.id}`, payload, { headers: getAuthHeaders() });
      } else {
        await axios.post('/api/cms/pages', payload, { headers: getAuthHeaders() });
      }
      message.success('បានរក្សាទុកទំព័រ (Page) ដោយជោគជ័យ!');
      setPageModalOpen(false);
      fetchAllWebsiteData();
    } catch (err) {
      if (err.errorFields && err.errorFields.length > 0) {
        const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
        message.warning(`សូមបំពេញគ្រប់ព័ត៌មានទំព័រដែលចាំបាច់ (Required): ${missing.join(', ')}`);
        return;
      }
      message.error('បរាជ័យក្នុងការរក្សាទុកទំព័រ');
    }
  };

  const handleDeletePage = async (id) => {
    try {
      await axios.delete(`/api/cms/pages/${id}`, { headers: getAuthHeaders() });
      message.success('បានលុបទំព័រដោយជោគជ័យ');
      fetchAllWebsiteData();
    } catch (_) {
      setPages((prev) => prev.filter((p) => p.id !== id));
    }
  };

  const handleSaveMenu = async () => {
    try {
      const vals = await menuForm.validateFields();
      if (editingMenu?.id) {
        await axios.put(`/api/cms/menus/${editingMenu.id}`, vals, { headers: getAuthHeaders() });
      } else {
        await axios.post('/api/cms/menus', vals, { headers: getAuthHeaders() });
      }
      message.success('បានរក្សាទុកម៉ឺនុយ (Navigation Menu) ដោយជោគជ័យ!');
      setMenuModalOpen(false);
      fetchAllWebsiteData();
    } catch (err) {
      if (err.errorFields && err.errorFields.length > 0) {
        const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
        message.warning(`សូមបំពេញគ្រប់ព័ត៌មានម៉ឺនុយដែលចាំបាច់ (Required): ${missing.join(', ')}`);
        return;
      }
      message.error('បរាជ័យក្នុងការរក្សាទុកម៉ឺនុយ');
    }
  };

  const handleDeleteMenu = async (id) => {
    try {
      await axios.delete(`/api/cms/menus/${id}`, { headers: getAuthHeaders() });
      message.success('បានលុបម៉ឺនុយដោយជោគជ័យ');
      fetchAllWebsiteData();
    } catch (_) {}
  };

  const handleSavePost = async () => {
    try {
      const vals = await postForm.validateFields();
      const slug =
        vals.slug ||
        String(vals.title || '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
      const payload = { ...vals, slug };
      if (editingPost?.id) {
        await axios.put(`/api/cms/posts/${editingPost.id}`, payload, { headers: getAuthHeaders() });
      } else {
        await axios.post('/api/cms/posts', payload, { headers: getAuthHeaders() });
      }
      message.success('បានរក្សាទុកអត្ថបទ (Article) ដោយជោគជ័យ!');
      setPostModalOpen(false);
      fetchAllWebsiteData();
    } catch (err) {
      if (err.errorFields && err.errorFields.length > 0) {
        const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
        message.warning(`សូមបំពេញគ្រប់ព័ត៌មានអត្ថបទដែលចាំបាច់ (Required): ${missing.join(', ')}`);
        return;
      }
      message.error('បរាជ័យក្នុងការរក្សាទុកអត្ថបទ');
    }
  };

  const handleDeletePost = async (id) => {
    try {
      await axios.delete(`/api/cms/posts/${id}`, { headers: getAuthHeaders() });
      message.success('បានលុបអត្ថបទដោយជោគជ័យ');
      fetchAllWebsiteData();
    } catch (_) {}
  };

  const handleSaveFaq = async () => {
    try {
      const vals = await faqForm.validateFields();
      if (editingFaq?.id) {
        await axios.put(`/api/cms/faqs/${editingFaq.id}`, vals, { headers: getAuthHeaders() });
      } else {
        await axios.post('/api/cms/faqs', vals, { headers: getAuthHeaders() });
      }
      message.success('បានរក្សាទុកសំណួរចម្លើយ (FAQ) ដោយជោគជ័យ!');
      setFaqModalOpen(false);
      fetchAllWebsiteData();
    } catch (err) {
      if (err.errorFields && err.errorFields.length > 0) {
        const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
        message.warning(`សូមបំពេញសំណួរនិងចម្លើយដែលចាំបាច់ (Required): ${missing.join(', ')}`);
        return;
      }
      message.error('បរាជ័យក្នុងការរក្សាទុក FAQ');
    }
  };

  const handleDeleteFaq = async (id) => {
    try {
      await axios.delete(`/api/cms/faqs/${id}`, { headers: getAuthHeaders() });
      message.success('បានលុប FAQ ដោយជោគជ័យ');
      fetchAllWebsiteData();
    } catch (_) {}
  };

  // ============================================================================
  // BRANDING & WEBSITE SETTINGS SAVE (/api/shop-settings & /api/cms/settings)
  // ============================================================================
  const handleSaveWebsiteSettings = async () => {
    try {
      const vals = await settingsForm.validateFields();
      const nextSettings = { ...shopSettings, ...vals };
      setShopSettings(nextSettings);
      localStorage.setItem(STOREFRONT_KEYS.SETTINGS, JSON.stringify(nextSettings));

      await Promise.allSettled([
        axios.post('/api/shop-settings', nextSettings, { headers: getAuthHeaders() }),
        axios.put(
          '/api/cms/settings',
          {
            site_name: nextSettings.storefront_title,
            tagline: nextSettings.tagline,
            phone: nextSettings.support_phone,
            email: nextSettings.support_email,
            address: nextSettings.address,
            site_logo: nextSettings.site_logo,
            facebook_url: nextSettings.facebook_url,
          },
          { headers: getAuthHeaders() }
        ),
      ]);

      window.dispatchEvent(new CustomEvent('aura_storefront_updated'));
      window.dispatchEvent(
        new CustomEvent('aura_cms_settings_updated', {
          detail: {
            site_name: nextSettings.storefront_title,
            site_logo: nextSettings.site_logo,
            phone: nextSettings.support_phone,
          },
        })
      );
      message.success('បានរក្សាទុកការកំណត់ Website & Branding ដោយជោគជ័យ!');
    } catch (err) {
      message.error('បរាជ័យក្នុងការរក្សាទុកការកំណត់');
    }
  };

  // ============================================================================
  // ADMIN LOGIN UI SETTINGS SAVE & RESET (/api/shop-settings -> admin_login_ui)
  // ============================================================================
  const handleSelectLoginPreset = (presetKey) => {
    const p = ADMIN_LOGIN_UI_PRESETS[presetKey];
    if (!p) return;
    setLoginUi((prev) => ({
      ...prev,
      preset: p.key,
      card_theme: p.defaultCardTheme,
      accent_color: p.defaultAccent,
      bg_mode: 'preset',
      bg_gradient: p.bg,
    }));
  };

  const handleSaveLoginUi = async (overrideUi = null) => {
    const nextUi = { ...DEFAULT_ADMIN_LOGIN_UI, ...(overrideUi || loginUi) };
    setSavingLoginUi(true);
    try {
      setLoginUi(nextUi);
      setShopSettings((prev) => ({ ...prev, admin_login_ui: nextUi }));
      localStorage.setItem(ADMIN_LOGIN_UI_STORAGE_KEY, JSON.stringify(nextUi));
      await axios.post(
        '/api/shop-settings',
        { admin_login_ui: nextUi },
        { headers: getAuthHeaders() }
      );
      window.dispatchEvent(new CustomEvent('aura_admin_login_ui_updated', { detail: nextUi }));
      message.success(
        isKh
          ? 'បានរក្សាទុកការកំណត់ UI ផ្ទាំង Login Admin ដោយជោគជ័យ!'
          : 'Admin Login UI settings saved and applied live!'
      );
    } catch (err) {
      message.error(
        isKh
          ? 'បរាជ័យក្នុងការរក្សាទុកការកំណត់ UI ផ្ទាំង Login Admin'
          : 'Failed to save Admin Login UI settings'
      );
    } finally {
      setSavingLoginUi(false);
    }
  };

  const handleResetLoginUi = async () => {
    await handleSaveLoginUi({ ...DEFAULT_ADMIN_LOGIN_UI });
  };

  // Filtered products for Store Catalog Drawer
  const storeDrawerProducts = useMemo(() => {
    if (!catalogDrawerStore) return [];
    const targetId = Number(catalogDrawerStore.id);
    return products.filter((p) => {
      const pBiller = Number(p.biller_id || p.storeId || p.shop_id || 3);
      const matchStore = pBiller === targetId;
      const matchQuery =
        !catalogSearch ||
        (p.name && p.name.toLowerCase().includes(catalogSearch.toLowerCase())) ||
        (p.code && p.code.toLowerCase().includes(catalogSearch.toLowerCase()));
      return matchStore && matchQuery;
    });
  }, [catalogDrawerStore, products, catalogSearch]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* TOP UNIFIED HEADER */}
      <Card
        style={{
          borderRadius: 14,
          borderTop: `1px solid ${adminTheme.border}`,
          borderRight: `1px solid ${adminTheme.border}`,
          borderBottom: `1px solid ${adminTheme.border}`,
          borderLeft: '5px solid #2563eb',
          background: adminTheme.surface,
        }}
        styles={{ body: { padding: '16px 22px' } }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <Space align="center" size={10}>
              <GlobalOutlined style={{ fontSize: 22, color: '#2563eb' }} />
              <Title level={4} style={{ margin: 0, color: adminTheme.text }}>
                {isKh ? 'ប្រព័ន្ធគ្រប់គ្រង Website & ហាងរួមតែមួយគត់' : 'Unified Website & Storefront Control Center'}
              </Title>
              <Tag color={isWebsiteOnline ? 'success' : 'error'} style={{ fontWeight: 700, borderRadius: 6 }}>
                {isWebsiteOnline
                  ? (isKh ? '🟢 WEBSITE ONLINE' : '🟢 WEBSITE ONLINE')
                  : (isKh ? '🔴 ផ្អាកដំណើរការ (MAINTENANCE)' : '🔴 MAINTENANCE MODE')}
              </Tag>
            </Space>
            <div style={{ fontSize: 13, color: adminTheme.subtext, marginTop: 4 }}>
              {isKh ? (
                <>
                  រួមបញ្ចូលមុខងារ <strong>Front-End, Store-Front, E-commerce & Website, និង Website CMS</strong> មកក្នុងកន្លែងតែមួយ • ទំនិញទាំងអស់ត្រូវបានគ្រប់គ្រងផ្តាច់មុខនៅក្នុង{' '}
                  <a onClick={() => navigate('/admins/products')} style={{ fontWeight: 700, color: '#2563eb' }}>
                    Inventory → បញ្ជីទំនិញ
                  </a>
                </>
              ) : (
                <>
                  Unified management of <strong>Front-End, Store-Front, E-commerce & Website, and Website CMS</strong> • All products are managed exclusively in{' '}
                  <a onClick={() => navigate('/admins/products')} style={{ fontWeight: 700, color: '#2563eb' }}>
                    Inventory → List Products
                  </a>
                </>
              )}
            </div>
          </div>

          <Space wrap>
            <Button icon={<ReloadOutlined />} loading={loading} onClick={fetchAllWebsiteData}>
              {isKh ? 'ធ្វើសមកាលកម្មទិន្នន័យ' : 'Sync Data'}
            </Button>
            <Button
              icon={<BarcodeOutlined />}
              onClick={() => navigate('/admins/products')}
              style={{ fontWeight: 700, borderColor: '#2563eb', color: '#2563eb' }}
            >
              {isKh ? 'ទៅកាន់ Inventory' : 'Go to Inventory'}
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => navigate('/admins/products?action=add')}
              style={{ fontWeight: 700, background: '#16a34a', borderColor: '#16a34a' }}
            >
              {isKh ? 'បង្កើតទំនិញថ្មី' : 'Add Product'}
            </Button>
            <Button
              type="primary"
              icon={<RocketOutlined />}
              onClick={() => window.open('/', '_blank')}
              style={{ fontWeight: 700, background: '#2563eb' }}
            >
              {isKh ? 'មើល Website ផ្ទាល់' : 'Preview Live Website'}
            </Button>
          </Space>
        </div>
      </Card>

      {/* MAIN 5-TAB WORKSPACE */}
      <Card
        style={{ borderRadius: 14, border: `1px solid ${adminTheme.border}`, background: adminTheme.surface }}
        styles={{ body: { padding: '16px 22px' } }}
      >
        <Tabs
          activeKey={activeTab}
          onChange={(key) => {
            setActiveTab(key);
            navigate(`/admins?module=front-end&menu=${key}`, { replace: true });
          }}
          type="card"
          items={[
            // =================================================================
            // TAB 1: WEBSITE OVERVIEW, TEMPLATE & INVENTORY SYNC
            // =================================================================
            {
              key: 'website-overview',
              label: (
                <span style={{ fontWeight: 700 }}>
                  <AppstoreOutlined style={{ marginRight: 6 }} />
                  {isKh ? '១. ផ្ទាំងគ្រប់គ្រងរួម' : '1. Overview'}
                </span>
              ),
              children: (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 18, paddingTop: 8 }}>
                  <Alert
                    type="info"
                    showIcon
                    icon={<CheckCircleOutlined />}
                    message={
                      <strong>
                        {isKh
                          ? 'គោលការណ៍គ្រប់គ្រងទំនិញតែមួយគត់ (Single Source of Truth: Inventory → បញ្ជីទំនិញ)'
                          : 'Single Source of Truth Catalog Policy: Inventory → Products'}
                      </strong>
                    }
                    description={
                      <span>
                        {isKh
                          ? <>ទំនិញដែលបង្ហាញនៅលើទំព័រដើម Website (<code>/</code>), ទំព័រទំនិញ (<code>/products</code>), និងតាមហាងនីមួយៗ (<code>/shops/:id</code>) គឺទាញចេញដោយផ្ទាល់ពីតារាង <strong>Inventory → List Products</strong> ១០០%។ នៅពេលអ្នកបង្កើត ឬកែប្រែទំនិញក្នុង Inventory ដោយជ្រើសរើសហាង (Store) វានឹងបង្ហាញនៅលើ Website ភ្លាមៗដោយស្វ័យប្រវត្តិ។</>
                          : <>All products displayed on the homepage (<code>/</code>), product catalog (<code>/products</code>), and each store page (<code>/shops/:id</code>) are sourced 100% from <strong>Inventory → List Products</strong>. When you create or edit items in Inventory with a selected store, they appear live on the website automatically.</>}
                      </span>
                    }
                  />

                  {/* KPI Summary Row */}
                  <Row gutter={[16, 16]}>
                    <Col xs={24} sm={12} md={6}>
                      <Card size="small" style={{ borderRadius: 10, borderColor: adminTheme.border }}>
                        <Statistic
                          title={isKh ? 'ទំនិញសរុបក្នុង Inventory' : 'Total Inventory Products'}
                          value={products.length}
                          prefix={<BarcodeOutlined style={{ color: '#2563eb' }} />}
                          suffix={
                            <Button type="link" size="small" onClick={() => navigate('/admins/products')}>
                              {isKh ? 'គ្រប់គ្រង' : 'Manage'} <ArrowRightOutlined />
                            </Button>
                          }
                        />
                      </Card>
                    </Col>
                    <Col xs={24} sm={12} md={6}>
                      <Card size="small" style={{ borderRadius: 10, borderColor: adminTheme.border }}>
                        <Statistic
                          title={isKh ? 'ហាង & សាខាសរុបលើ Website' : 'Total Stores & Branches'}
                          value={shops.length}
                          prefix={<ShopOutlined style={{ color: '#16a34a' }} />}
                          suffix={
                            <Button type="link" size="small" onClick={() => setActiveTab('shop-control')}>
                              {isKh ? 'មើលហាង' : 'View Stores'} <ArrowRightOutlined />
                            </Button>
                          }
                        />
                      </Card>
                    </Col>
                    <Col xs={24} sm={12} md={6}>
                      <Card size="small" style={{ borderRadius: 10, borderColor: adminTheme.border }}>
                        <Statistic
                          title={isKh ? 'ផ្ទាំងបដា & ស្លាយ' : 'Hero Banners & Sliders'}
                          value={banners.length}
                          prefix={<PictureOutlined style={{ color: '#d97706' }} />}
                          suffix={
                            <Button type="link" size="small" onClick={() => setActiveTab('slider-settings')}>
                              {isKh ? 'កែប្រែ' : 'Edit'} <ArrowRightOutlined />
                            </Button>
                          }
                        />
                      </Card>
                    </Col>
                    <Col xs={24} sm={12} md={6}>
                      <Card size="small" style={{ borderRadius: 10, borderColor: adminTheme.border }}>
                        <Statistic
                          title={isKh ? 'ទំព័រ CMS & អត្ថបទ' : 'CMS Pages & Posts'}
                          value={pages.length + posts.length}
                          prefix={<FileTextOutlined style={{ color: '#7c3aed' }} />}
                          suffix={
                            <Button type="link" size="small" onClick={() => setActiveTab('list-pages')}>
                              {isKh ? 'គ្រប់គ្រង' : 'Manage'} <ArrowRightOutlined />
                            </Button>
                          }
                        />
                      </Card>
                    </Col>
                  </Row>

                  {/* Master Website Online / Maintenance Status */}
                  <Card
                    size="small"
                    style={{ borderRadius: 12, borderColor: adminTheme.border, background: adminTheme.cardMuted }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, padding: '6px 10px' }}>
                      <Space size="middle">
                        <GlobalOutlined style={{ color: isWebsiteOnline ? '#16a34a' : '#d97706', fontSize: 22 }} />
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 14, color: adminTheme.text }}>
                            {isKh ? 'ស្ថានភាពដំណើរការ Website សាធារណៈ' : 'Public Website Online Status'}
                          </div>
                          <div style={{ fontSize: 12, color: adminTheme.subtext }}>
                            {isWebsiteOnline
                              ? (isKh ? 'Website កំពុងដំណើរការជាធម្មតា (Online Mode - អតិថិជនអាចចូលទស្សនា និងកម្ម៉ង់ទំនិញបាន)' : 'Website is operating normally (Online Mode - Visitors can browse and order)')
                              : (isKh ? 'Website កំពុងផ្អាកបណ្តោះអាសន្ន (Maintenance Mode - ស្ថិតក្នុងការថែទាំប្រព័ន្ធ)' : 'Website is temporarily suspended (Maintenance Mode)')}
                          </div>
                        </div>
                      </Space>
                      <Space>
                        <Text strong style={{ fontSize: 13, color: adminTheme.text }}>
                          {isKh ? 'ដំណើរការ Website (Online Mode):' : 'Website Status (Online Mode):'}
                        </Text>
                        <Switch
                          checked={isWebsiteOnline}
                          onChange={handleToggleWebsiteOnline}
                          checkedChildren="ONLINE"
                          unCheckedChildren="MAINTENANCE"
                        />
                      </Space>
                    </div>
                  </Card>

                  {/* Store-by-Store Inventory Summary */}
                  <Card
                    title={
                      <Space>
                        <ShopOutlined style={{ color: '#16a34a' }} />
                        <strong>
                          {isKh
                            ? 'សង្ខេបចំនួនទំនិញតាមហាងនីមួយៗ (ភ្ជាប់ផ្ទាល់ជាមួយ Inventory → បញ្ជីទំនិញ)'
                            : 'Store Inventory Summary (Directly linked with Inventory → List Products)'}
                        </strong>
                      </Space>
                    }
                    extra={
                      <Button
                        type="primary"
                        size="small"
                        icon={<PlusOutlined />}
                        onClick={() => handleOpenShopModal(null)}
                      >
                        {isKh ? 'បន្ថែមហាងថ្មី' : 'Add Store'}
                      </Button>
                    }
                    style={{ borderRadius: 12, borderColor: adminTheme.border }}
                  >
                    <ListBulkActionsBar
                      selectedCount={shopSelection.selectedCount}
                      totalCount={shops.length}
                      itemLabel="stores"
                      onExportSelected={() => shopSelection.exportSelected({ fileName: 'aura_storefront_stores' })}
                      onClear={shopSelection.clearSelection}
                    />
                    <Table
                      rowKey="id"
                      rowSelection={shopSelection.rowSelection}
                      dataSource={shops}
                      pagination={false}
                      size="middle"
                      columns={[
                        {
                          title: isKh ? 'ហាង / សាខា' : 'Store / Branch',
                          key: 'name',
                          render: (_, r) => (
                            <Space>
                              <img
                                src={r.logo || '/assets/logos/logo-main.svg'}
                                alt={r.name}
                                style={{ width: 36, height: 36, borderRadius: 8, objectFit: 'cover', border: '1px solid #e2e8f0' }}
                                onError={(e) => {
                                  e.currentTarget.onerror = null;
                                  e.currentTarget.src = '/assets/logos/logo-main.svg';
                                }}
                              />
                              <div>
                                <div style={{ fontWeight: 700, color: adminTheme.text }}>{r.company || r.name}</div>
                                <div style={{ fontSize: 11, color: adminTheme.subtext }}>
                                  ID: #{r.id} • {r.city || 'Phnom Penh'}
                                </div>
                              </div>
                            </Space>
                          ),
                        },
                        {
                          title: isKh ? 'ទំនិញសរុបក្នុងហាងនេះ' : 'Store Products Count',
                          key: 'totalProducts',
                          align: 'center',
                          render: (_, r) => {
                            const st = storeStatsMap[Number(r.id)] || { totalProducts: 0 };
                            return (
                              <Tag color="geekblue" style={{ fontWeight: 700, fontSize: 13, padding: '2px 10px' }}>
                                {st.totalProducts} {isKh ? 'មុខទំនិញ' : 'Items'}
                              </Tag>
                            );
                          },
                        },
                        {
                          title: isKh ? 'ស្តុកសរុប' : 'Total Stock',
                          key: 'totalStock',
                          align: 'center',
                          render: (_, r) => {
                            const st = storeStatsMap[Number(r.id)] || { totalStock: 0 };
                            return <strong style={{ color: '#16a34a' }}>{Number(st.totalStock || 0).toLocaleString()} {isKh ? 'ឯកតា' : 'Units'}</strong>;
                          },
                        },
                        {
                          title: 'eMenu (/menu)',
                          key: 'emenu_enabled',
                          align: 'center',
                          width: 115,
                          render: (_, r) => (
                            <Space direction="vertical" size={2} style={{ alignItems: 'center' }}>
                              <Switch
                                size="small"
                                checked={Boolean(Number(r.emenu_enabled))}
                                onChange={(checked) => handleToggleShopEmenu(r, checked)}
                                checkedChildren="ON"
                                unCheckedChildren="OFF"
                                style={{ background: Number(r.emenu_enabled) === 1 ? '#ea580c' : undefined }}
                              />
                              <span style={{ fontSize: 10.5, color: adminTheme.subtext }}>
                                {Number(r.emenu_enabled) === 1 ? 'Enabled' : 'Disabled'}
                              </span>
                            </Space>
                          ),
                        },
                        {
                          title: 'Telegram Bot',
                          key: 'telegram_enabled',
                          align: 'center',
                          width: 115,
                          render: (_, r) => (
                            <Space direction="vertical" size={2} style={{ alignItems: 'center' }}>
                              <Switch
                                size="small"
                                checked={r.telegram_enabled === undefined ? true : Boolean(Number(r.telegram_enabled))}
                                onChange={(checked) => handleToggleShopTelegram(r, checked)}
                                checkedChildren="ON"
                                unCheckedChildren="OFF"
                                style={{ background: (r.telegram_enabled === undefined || Number(r.telegram_enabled) === 1) ? '#0284c7' : undefined }}
                              />
                              <span style={{ fontSize: 10.5, color: adminTheme.subtext }}>
                                {(r.telegram_enabled === undefined || Number(r.telegram_enabled) === 1) ? 'Enabled' : 'Disabled'}
                              </span>
                            </Space>
                          ),
                        },
                        {
                          title: isKh ? 'សកម្មភាពគ្រប់គ្រងទំនិញ' : 'Inventory Actions',
                          key: 'actions',
                          align: 'right',
                          render: (_, r) => (
                            <Space wrap>
                              <Button
                                size="small"
                                icon={<EyeOutlined />}
                                onClick={() => setCatalogDrawerStore(r)}
                              >
                                {isKh ? `មើលទំនិញក្នុងហាង (${storeStatsMap[Number(r.id)]?.totalProducts || 0})` : `View Store Products (${storeStatsMap[Number(r.id)]?.totalProducts || 0})`}
                              </Button>
                              <Button
                                size="small"
                                type="primary"
                                icon={<BarcodeOutlined />}
                                style={{ background: '#2563eb', borderColor: '#2563eb', color: '#ffffff', fontWeight: 600 }}
                                onClick={() => navigate(`/admins/products?biller_id=${r.id}`)}
                              >
                                {isKh ? 'បើកទៅកាន់ Inventory' : 'Go to Inventory'}
                              </Button>
                              <Button
                                size="small"
                                type="primary"
                                icon={<PlusOutlined />}
                                style={{ background: '#16a34a', borderColor: '#16a34a', color: '#ffffff', fontWeight: 600 }}
                                onClick={() => navigate(`/admins/products?action=add&biller_id=${r.id}`)}
                              >
                                {isKh ? 'បញ្ចូលទំនិញចូលហាងនេះ' : 'Add Product to Store'}
                              </Button>
                            </Space>
                          ),
                        },
                      ]}
                    />
                  </Card>
                </div>
              ),
            },

            // =================================================================
            // TAB 2: STORES & BRANCHES DIRECTORY
            // =================================================================
            {
              key: 'shop-control',
              label: (
                <span style={{ fontWeight: 700 }}>
                  <ShopOutlined style={{ marginRight: 6 }} />
                  {isKh ? `២. គ្រប់គ្រងហាង & សាខា (${shops.length})` : `2. Stores & Branches (${shops.length})`}
                </span>
              ),
              children: (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingTop: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <Title level={5} style={{ margin: 0, color: adminTheme.text }}>
                        {isKh ? 'បញ្ជីហាង និងសាខាទាំងអស់នៅលើ Website' : 'Stores & Branches Directory'}
                      </Title>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {isKh
                          ? <>ហាងនីមួយៗត្រូវបានភ្ជាប់ជាមួយ <code>biller_id</code> ក្នុងប្រព័ន្ធ Inventory។ អ្នកអាចបង្កើតទំនិញចូលហាងនីមួយៗតាមរយៈប៊ូតុងខាងក្រោម។</>
                          : <>Each store is linked to a <code>biller_id</code> in the Inventory system. You can add products to each store using the buttons below.</>}
                      </Text>
                    </div>
                    <Button type="primary" icon={<PlusOutlined />} onClick={() => handleOpenShopModal(null)}>
                      {isKh ? 'បង្កើតហាងថ្មី' : 'Add Store'}
                    </Button>
                  </div>

                  <Row gutter={[16, 16]}>
                    {shops.map((shop) => {
                      const stats = storeStatsMap[Number(shop.id)] || {
                        totalProducts: 0,
                        activeProducts: 0,
                        featuredProducts: 0,
                        totalStock: 0,
                      };
                      return (
                        <Col xs={24} md={12} xl={8} key={shop.id}>
                          <Card
                            hoverable
                            style={{ borderRadius: 12, border: `1px solid ${adminTheme.border}`, overflow: 'hidden', background: adminTheme.surface }}
                            styles={{ body: { padding: 16 } }}
                          >
                            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12 }}>
                              <img
                                src={shop.logo || '/assets/logos/logo-main.svg'}
                                alt={shop.name}
                                style={{
                                  width: 52,
                                  height: 52,
                                  borderRadius: 10,
                                  objectFit: 'cover',
                                  border: `1px solid ${adminTheme.border}`,
                                }}
                                onError={(e) => {
                                  e.currentTarget.onerror = null;
                                  e.currentTarget.src = '/assets/logos/logo-main.svg';
                                }}
                              />
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <Text strong style={{ fontSize: 15, color: adminTheme.text }}>
                                    {shop.company || shop.name}
                                  </Text>
                                  <Tag color="green">{isKh ? `ហាងលេខ #${shop.id}` : `Store #${shop.id}`}</Tag>
                                </div>
                                <div style={{ fontSize: 12, color: adminTheme.subtext }}>
                                  📍 {shop.city || 'Phnom Penh'} • 📞 {shop.phone || 'N/A'}
                                </div>
                              </div>
                            </div>

                            <div
                              style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(3, 1fr)',
                                gap: 8,
                                padding: 10,
                                borderRadius: 8,
                                background: adminTheme.cardMuted,
                                marginBottom: 12,
                                textAlign: 'center',
                              }}
                            >
                              <div>
                                <div style={{ fontSize: 11, color: adminTheme.subtext }}>
                                  {isKh ? 'ទំនិញក្នុងហាង' : 'Store Products'}
                                </div>
                                <div style={{ fontWeight: 800, fontSize: 15, color: '#2563eb' }}>{stats.totalProducts}</div>
                              </div>
                              <div>
                                <div style={{ fontSize: 11, color: adminTheme.subtext }}>
                                  {isKh ? 'ទំនិញពេញនិយម' : 'Featured Items'}
                                </div>
                                <div style={{ fontWeight: 800, fontSize: 15, color: '#d97706' }}>{stats.featuredProducts}</div>
                              </div>
                              <div>
                                <div style={{ fontSize: 11, color: adminTheme.subtext }}>
                                  {isKh ? 'ស្តុកសរុប' : 'Total Stock'}
                                </div>
                                <div style={{ fontWeight: 800, fontSize: 15, color: '#16a34a' }}>
                                  {Number(stats.totalStock || 0).toLocaleString()}
                                </div>
                              </div>
                            </div>

                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '6px 10px',
                                borderRadius: 8,
                                background: Number(shop.emenu_enabled) === 1 ? 'rgba(234, 88, 12, 0.08)' : adminTheme.cardMuted,
                                border: Number(shop.emenu_enabled) === 1 ? '1px solid rgba(234, 88, 12, 0.25)' : `1px solid ${adminTheme.border}`,
                                marginBottom: 6,
                              }}
                            >
                              <span style={{ fontSize: 12, fontWeight: 600, color: adminTheme.text }}>
                                🍽️ {isKh ? 'ម៉ឺនុយឌីជីថល eMenu (/menu)' : 'Digital eMenu (/menu)'}
                              </span>
                              <Switch
                                size="small"
                                checked={Boolean(Number(shop.emenu_enabled))}
                                onChange={(checked) => handleToggleShopEmenu(shop, checked)}
                                checkedChildren="ON"
                                unCheckedChildren="OFF"
                                style={{ background: Number(shop.emenu_enabled) === 1 ? '#ea580c' : undefined }}
                              />
                            </div>

                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '6px 10px',
                                borderRadius: 8,
                                background: (shop.telegram_enabled === undefined || Number(shop.telegram_enabled) === 1) ? 'rgba(2, 132, 199, 0.08)' : adminTheme.cardMuted,
                                border: (shop.telegram_enabled === undefined || Number(shop.telegram_enabled) === 1) ? '1px solid rgba(2, 132, 199, 0.25)' : `1px solid ${adminTheme.border}`,
                                marginBottom: 10,
                              }}
                            >
                              <span style={{ fontSize: 12, fontWeight: 600, color: adminTheme.text }}>
                                ✈️ {isKh ? 'តេឡេក្រាមមីនីអាប់ (/tma)' : 'Telegram Mini App (/tma)'}
                              </span>
                              <Switch
                                size="small"
                                checked={shop.telegram_enabled === undefined ? true : Boolean(Number(shop.telegram_enabled))}
                                onChange={(checked) => handleToggleShopTelegram(shop, checked)}
                                checkedChildren="ON"
                                unCheckedChildren="OFF"
                                style={{ background: (shop.telegram_enabled === undefined || Number(shop.telegram_enabled) === 1) ? '#0284c7' : undefined }}
                              />
                            </div>

                            <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
                              <Space size={6}>
                                <Button
                                  size="small"
                                  icon={<EyeOutlined />}
                                  onClick={() => setCatalogDrawerStore(shop)}
                                >
                                  {isKh ? 'មើលទំនិញ' : 'View Products'}
                                </Button>
                                <Button
                                  size="small"
                                  icon={<EditOutlined />}
                                  onClick={() => handleOpenShopModal(shop)}
                                >
                                  {isKh ? 'កែប្រែហាង' : 'Edit Store'}
                                </Button>
                                <Tooltip title={isKh ? 'មើលទំព័រហាងលើ Website' : 'View Store on Website'}>
                                  <Button
                                    size="small"
                                    icon={<LinkOutlined />}
                                    onClick={() => window.open(`/shops/${shop.id}`, '_blank')}
                                  />
                                </Tooltip>
                              </Space>

                              <Button
                                size="small"
                                type="primary"
                                icon={<PlusOutlined />}
                                style={{ background: '#16a34a', borderColor: '#16a34a', fontWeight: 600 }}
                                onClick={() => navigate(`/admins/products?action=add&biller_id=${shop.id}`)}
                              >
                                {isKh ? 'បង្កើតទំនិញចូលហាងនេះ' : 'Add Product to Store'}
                              </Button>
                            </Space>
                          </Card>
                        </Col>
                      );
                    })}
                  </Row>
                </div>
              ),
            },

            // =================================================================
            // TAB 3: HERO BANNERS & SLIDERS
            // =================================================================
            {
              key: 'slider-settings',
              label: (
                <span style={{ fontWeight: 700 }}>
                  <PictureOutlined style={{ marginRight: 6 }} />
                  {isKh ? `៣. ផ្ទាំងបដា & ស្លាយ (${banners.length})` : `3. Banners & Sliders (${banners.length})`}
                </span>
              ),
              children: (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingTop: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <Title level={5} style={{ margin: 0 }}>
                        គ្រប់គ្រងផ្ទាំងបដា និងស្លាយលើទំព័រដើម (Homepage Hero Banners & Sliders)
                      </Title>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        រូបភាពបដាទាំងអស់ត្រូវបានរក្សាទុកក្នុង <code>assets/banners</code> ជាមួយមុខងារកាត់រូបភាព (Image Cropper)។
                      </Text>
                    </div>
                    <Button type="primary" icon={<PlusOutlined />} onClick={() => handleOpenBannerModal(null)}>
                      បន្ថែមផ្ទាំងបដាថ្មី (Add Banner)
                    </Button>
                  </div>

                  <ListBulkActionsBar
                    selectedCount={bannerSelection.selectedCount}
                    totalCount={banners.length}
                    itemLabel="banners"
                    onExportSelected={() => bannerSelection.exportSelected({ fileName: 'aura_banners' })}
                    onBulkDelete={() =>
                      bannerSelection.runBulkDelete(
                        (id) => axios.delete(`/api/banners/${id}`, { headers: getAuthHeaders() }),
                        {
                          onRefresh: () => {
                            fetchAllWebsiteData();
                            window.dispatchEvent(new CustomEvent('aura_storefront_updated'));
                          },
                          entityLabel: 'banner',
                        }
                      )
                    }
                    bulkDeleting={bannerSelection.bulkDeleting}
                    onClear={bannerSelection.clearSelection}
                  />

                  <Table
                    rowKey="id"
                    rowSelection={bannerSelection.rowSelection}
                    dataSource={banners}
                    pagination={false}
                    columns={[
                      {
                        title: 'រូបភាពបដា (Banner)',
                        key: 'image',
                        width: 150,
                        render: (_, r) => (
                          <img
                            src={r.image || r.image_url || '/assets/banners/coffee-hero.svg'}
                            alt={r.title}
                            style={{ width: 120, height: 56, objectFit: 'cover', borderRadius: 8, border: '1px solid #e2e8f0' }}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = '/assets/banners/coffee-hero.svg';
                            }}
                          />
                        ),
                      },
                      {
                        title: 'ចំណងជើង & អត្ថបទពិពណ៌នា',
                        key: 'title',
                        render: (_, r) => (
                          <div>
                            <Space size={6}>
                              <Tag color="blue">{r.badge || 'PROMO'}</Tag>
                              <Text strong>{r.title}</Text>
                            </Space>
                            <div style={{ fontSize: 12, color: adminTheme.subtext, marginTop: 2 }}>{r.subtitle}</div>
                          </div>
                        ),
                      },
                      {
                        title: 'ប៊ូតុងតំណភ្ជាប់ (CTA)',
                        key: 'cta',
                        width: 180,
                        render: (_, r) => (
                          <Tag color="geekblue">
                            {r.cta_text || 'Shop Now'} → {r.cta_link || '/products'}
                          </Tag>
                        ),
                      },
                      {
                        title: 'សកម្មភាព',
                        key: 'actions',
                        width: 140,
                        align: 'right',
                        render: (_, r) => (
                          <Space>
                            <Button size="small" icon={<EditOutlined />} onClick={() => handleOpenBannerModal(r)} />
                            <Popconfirm title="លុបផ្ទាំងបដានេះមែនទេ?" onConfirm={() => handleDeleteBanner(r.id)}>
                              <Button size="small" danger icon={<DeleteOutlined />} />
                            </Popconfirm>
                          </Space>
                        ),
                      },
                    ]}
                  />
                </div>
              ),
            },

            // =================================================================
            // TAB 4: PAGES, MENUS, ARTICLES & FAQS (Unified CMS)
            // =================================================================
            {
              key: 'list-pages',
              label: (
                <span style={{ fontWeight: 700 }}>
                  <FileTextOutlined style={{ marginRight: 6 }} />
                  {isKh ? '៤. ទំព័រ, ម៉ឺនុយ & អត្ថបទ (CMS)' : '4. Pages, Menus & CMS'}
                </span>
              ),
              children: (
                <div style={{ paddingTop: 8 }}>
                  <Tabs
                    activeKey={cmsSubTab}
                    onChange={setCmsSubTab}
                    items={[
                      {
                        key: 'pages',
                        label: (
                          <span>
                            <FileTextOutlined /> ទំព័រវេបសាយ (Custom Pages: {pages.length})
                          </span>
                        ),
                        children: (
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                              <Text type="secondary">គ្រប់គ្រងទំព័រព័ត៌មានដូចជា About Us, Terms, Privacy Policy, Shipping</Text>
                              <Button
                                type="primary"
                                size="small"
                                icon={<PlusOutlined />}
                                onClick={() => {
                                  setEditingPage(null);
                                  pageForm.resetFields();
                                  pageForm.setFieldsValue({ status: 'published' });
                                  setPageModalOpen(true);
                                }}
                              >
                                បង្កើតទំព័រថ្មី
                              </Button>
                            </div>
                            <ListBulkActionsBar
                              selectedCount={pageSelection.selectedCount}
                              totalCount={pages.length}
                              itemLabel="CMS pages"
                              onExportSelected={() => pageSelection.exportSelected({ fileName: 'aura_cms_pages' })}
                              onBulkDelete={() =>
                                pageSelection.runBulkDelete(
                                  (id) => axios.delete(`/api/cms/pages/${id}`, { headers: getAuthHeaders() }),
                                  { onRefresh: fetchAllWebsiteData, entityLabel: 'page' }
                                )
                              }
                              bulkDeleting={pageSelection.bulkDeleting}
                              onClear={pageSelection.clearSelection}
                            />
                            <Table
                              rowKey="id"
                              rowSelection={pageSelection.rowSelection}
                              dataSource={pages}
                              size="small"
                              pagination={false}
                              columns={[
                                { title: 'ចំណងជើងទំព័រ (Title)', dataIndex: 'title', render: (t) => <strong>{t}</strong> },
                                { title: 'Slug', dataIndex: 'slug', render: (s) => <code>/{s}</code> },
                                {
                                  title: 'ស្ថានភាព',
                                  dataIndex: 'status',
                                  render: (st) => <Tag color={st === 'published' ? 'success' : 'default'}>{st || 'published'}</Tag>,
                                },
                                {
                                  title: 'សកម្មភាព',
                                  align: 'right',
                                  render: (_, r) => (
                                    <Space>
                                      <Button
                                        size="small"
                                        icon={<EditOutlined />}
                                        onClick={() => {
                                          setEditingPage(r);
                                          pageForm.setFieldsValue(r);
                                          setPageModalOpen(true);
                                        }}
                                      />
                                      <Popconfirm title="លុបទំព័រនេះ?" onConfirm={() => handleDeletePage(r.id)}>
                                        <Button size="small" danger icon={<DeleteOutlined />} />
                                      </Popconfirm>
                                    </Space>
                                  ),
                                },
                              ]}
                            />
                          </div>
                        ),
                      },
                      {
                        key: 'menus',
                        label: (
                          <span>
                            <MenuOutlined /> ម៉ឺនុយវេបសាយ (Navigation Menus: {menus.length})
                          </span>
                        ),
                        children: (
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                              <Text type="secondary">គ្រប់គ្រងតំណភ្ជាប់ម៉ឺនុយនៅផ្នែក Header និង Footer របស់ Website</Text>
                              <Button
                                type="primary"
                                size="small"
                                icon={<PlusOutlined />}
                                onClick={() => {
                                  setEditingMenu(null);
                                  menuForm.resetFields();
                                  menuForm.setFieldsValue({ menu_location: 'header', sort_order: menus.length + 1, is_active: 1 });
                                  setMenuModalOpen(true);
                                }}
                              >
                                បន្ថែមម៉ឺនុយថ្មី
                              </Button>
                            </div>
                            <ListBulkActionsBar
                              selectedCount={menuSelection.selectedCount}
                              totalCount={menus.length}
                              itemLabel="menus"
                              onExportSelected={() => menuSelection.exportSelected({ fileName: 'aura_cms_menus' })}
                              onBulkDelete={() =>
                                menuSelection.runBulkDelete(
                                  (id) => axios.delete(`/api/cms/menus/${id}`, { headers: getAuthHeaders() }),
                                  { onRefresh: fetchAllWebsiteData, entityLabel: 'menu' }
                                )
                              }
                              bulkDeleting={menuSelection.bulkDeleting}
                              onClear={menuSelection.clearSelection}
                            />
                            <Table
                              rowKey="id"
                              rowSelection={menuSelection.rowSelection}
                              dataSource={menus}
                              size="small"
                              pagination={false}
                              columns={[
                                { title: 'ឈ្មោះម៉ឺនុយ (Label)', dataIndex: 'label', render: (t) => <strong>{t}</strong> },
                                { title: 'URL Path', dataIndex: 'url', render: (u) => <code>{u}</code> },
                                { title: 'ទីតាំង', dataIndex: 'menu_location', render: (loc) => <Tag color="blue">{loc || 'header'}</Tag> },
                                {
                                  title: 'សកម្មភាព',
                                  align: 'right',
                                  render: (_, r) => (
                                    <Space>
                                      <Button
                                        size="small"
                                        icon={<EditOutlined />}
                                        onClick={() => {
                                          setEditingMenu(r);
                                          menuForm.setFieldsValue(r);
                                          setMenuModalOpen(true);
                                        }}
                                      />
                                      <Popconfirm title="លុបម៉ឺនុយនេះ?" onConfirm={() => handleDeleteMenu(r.id)}>
                                        <Button size="small" danger icon={<DeleteOutlined />} />
                                      </Popconfirm>
                                    </Space>
                                  ),
                                },
                              ]}
                            />
                          </div>
                        ),
                      },
                      {
                        key: 'posts',
                        label: (
                          <span>
                            <BookOutlined /> អត្ថបទ & ព័ត៌មាន (Articles: {posts.length})
                          </span>
                        ),
                        children: (
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                              <Text type="secondary">គ្រប់គ្រងអត្ថបទចំណេះដឹង ព័ត៌មានថ្មីៗ និងការណែនាំលើ Website</Text>
                              <Button
                                type="primary"
                                size="small"
                                icon={<PlusOutlined />}
                                onClick={() => {
                                  setEditingPost(null);
                                  postForm.resetFields();
                                  postForm.setFieldsValue({ category: 'News', status: 'published' });
                                  setPostModalOpen(true);
                                }}
                              >
                                បង្កើតអត្ថបទថ្មី
                              </Button>
                            </div>
                            <ListBulkActionsBar
                              selectedCount={postSelection.selectedCount}
                              totalCount={posts.length}
                              itemLabel="articles"
                              onExportSelected={() => postSelection.exportSelected({ fileName: 'aura_cms_posts' })}
                              onBulkDelete={() =>
                                postSelection.runBulkDelete(
                                  (id) => axios.delete(`/api/cms/posts/${id}`, { headers: getAuthHeaders() }),
                                  { onRefresh: fetchAllWebsiteData, entityLabel: 'article' }
                                )
                              }
                              bulkDeleting={postSelection.bulkDeleting}
                              onClear={postSelection.clearSelection}
                            />
                            <Table
                              rowKey="id"
                              rowSelection={postSelection.rowSelection}
                              dataSource={posts}
                              size="small"
                              pagination={false}
                              columns={[
                                { title: 'ចំណងជើងអត្ថបទ', dataIndex: 'title', render: (t) => <strong>{t}</strong> },
                                { title: 'ផ្នែក (Category)', dataIndex: 'category', render: (c) => <Tag color="cyan">{c || 'General'}</Tag> },
                                { title: 'ស្ថានភាព', dataIndex: 'status', render: (s) => <Tag color="success">{s || 'published'}</Tag> },
                                {
                                  title: 'សកម្មភាព',
                                  align: 'right',
                                  render: (_, r) => (
                                    <Space>
                                      <Button
                                        size="small"
                                        icon={<EditOutlined />}
                                        onClick={() => {
                                          setEditingPost(r);
                                          postForm.setFieldsValue(r);
                                          setPostModalOpen(true);
                                        }}
                                      />
                                      <Popconfirm title="លុបអត្ថបទនេះ?" onConfirm={() => handleDeletePost(r.id)}>
                                        <Button size="small" danger icon={<DeleteOutlined />} />
                                      </Popconfirm>
                                    </Space>
                                  ),
                                },
                              ]}
                            />
                          </div>
                        ),
                      },
                      {
                        key: 'faqs',
                        label: (
                          <span>
                            <QuestionCircleOutlined /> សំណួរចម្លើយ (FAQs: {faqs.length})
                          </span>
                        ),
                        children: (
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                              <Text type="secondary">គ្រប់គ្រងសំណួរដែលសួរញឹកញាប់ (Frequently Asked Questions)</Text>
                              <Button
                                type="primary"
                                size="small"
                                icon={<PlusOutlined />}
                                onClick={() => {
                                  setEditingFaq(null);
                                  faqForm.resetFields();
                                  faqForm.setFieldsValue({ category: 'General', sort_order: faqs.length + 1 });
                                  setFaqModalOpen(true);
                                }}
                              >
                                បន្ថែមសំណួរថ្មី
                              </Button>
                            </div>
                            <ListBulkActionsBar
                              selectedCount={faqSelection.selectedCount}
                              totalCount={faqs.length}
                              itemLabel="FAQs"
                              onExportSelected={() => faqSelection.exportSelected({ fileName: 'aura_cms_faqs' })}
                              onBulkDelete={() =>
                                faqSelection.runBulkDelete(
                                  (id) => axios.delete(`/api/cms/faqs/${id}`, { headers: getAuthHeaders() }),
                                  { onRefresh: fetchAllWebsiteData, entityLabel: 'FAQ' }
                                )
                              }
                              bulkDeleting={faqSelection.bulkDeleting}
                              onClear={faqSelection.clearSelection}
                            />
                            <Table
                              rowKey="id"
                              rowSelection={faqSelection.rowSelection}
                              dataSource={faqs}
                              size="small"
                              pagination={false}
                              columns={[
                                { title: 'សំណួរ (Question)', dataIndex: 'question', render: (q) => <strong>{q}</strong> },
                                { title: 'ចម្លើយ (Answer)', dataIndex: 'answer' },
                                {
                                  title: 'សកម្មភាព',
                                  align: 'right',
                                  render: (_, r) => (
                                    <Space>
                                      <Button
                                        size="small"
                                        icon={<EditOutlined />}
                                        onClick={() => {
                                          setEditingFaq(r);
                                          faqForm.setFieldsValue(r);
                                          setFaqModalOpen(true);
                                        }}
                                      />
                                      <Popconfirm title="លុប FAQ នេះ?" onConfirm={() => handleDeleteFaq(r.id)}>
                                        <Button size="small" danger icon={<DeleteOutlined />} />
                                      </Popconfirm>
                                    </Space>
                                  ),
                                },
                              ]}
                            />
                          </div>
                        ),
                      },
                    ]}
                  />
                </div>
              ),
            },

            // =================================================================
            // TAB 5: BRANDING, CONTACT, ORDERING POLICIES & QR CODE
            // =================================================================
            {
              key: 'shop-settings',
              label: (
                <span style={{ fontWeight: 700 }}>
                  <SettingOutlined style={{ marginRight: 6 }} />
                  {isKh ? '៥. អត្តសញ្ញាណវេបសាយ, ទំនាក់ទំនង & QR' : '5. Branding, Contact & QR'}
                </span>
              ),
              children: (
                <div style={{ paddingTop: 8 }}>
                  <Form form={settingsForm} layout="vertical" initialValues={shopSettings}>
                    <Row gutter={[20, 16]}>
                      <Col xs={24} lg={16}>
                        <Card
                          title="ព័ត៌មានអត្តសញ្ញាណវេបសាយ, ទំនាក់ទំនង & គោលការណ៍បញ្ជាទិញ"
                          size="small"
                          style={{ borderRadius: 10, borderColor: adminTheme.border }}
                        >
                          <Row gutter={[16, 12]}>
                            <Col xs={24} sm={12}>
                              <Form.Item label="ឈ្មោះវេបសាយផ្លូវការ (Website Title)" name="storefront_title">
                                <Input />
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={12}>
                              <Form.Item label="ពាក្យស្លោក (Tagline)" name="tagline">
                                <Input />
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={12}>
                              <Form.Item label="លេខទូរស័ព្ទទំនាក់ទំនង (Support Phone)" name="support_phone">
                                <Input />
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={12}>
                              <Form.Item label="អ៊ីមែលផ្លូវការ (Support Email)" name="support_email">
                                <Input />
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={12}>
                              <Form.Item
                                label={
                                  <Space>
                                    <span style={{ fontWeight: 700, color: '#0284c7' }}>📱 លេខទូរស័ព្ទ Telegram ផ្ទាល់របស់ Owner</span>
                                    <Tag color="cyan">Owner Telegram Phone</Tag>
                                  </Space>
                                }
                                name="owner_telegram_phone"
                                tooltip="លេខទូរស័ព្ទ Telegram របស់ម្ចាស់អាជីវកម្ម សម្រាប់ទទួលការស្នើសុំសេវាកម្ម (Request Consultation) ពីអតិថិជនលើ Website"
                              >
                                <Input placeholder="+855 12 345 678" />
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={12}>
                              <Form.Item
                                label={
                                  <Space>
                                    <span style={{ fontWeight: 700, color: '#0284c7' }}>💬 ឈ្មោះ Telegram Handle របស់ Owner</span>
                                    <Tag color="blue">@username</Tag>
                                  </Space>
                                }
                                name="owner_telegram_username"
                                tooltip="Telegram Username របស់ Owner (ឧ. @AuraOwner) សម្រាប់បើក link https://t.me/<username> ទៅកាន់ Telegram ដោយស្វ័យប្រវត្តិ"
                              >
                                <Input placeholder="@AuraOwner" />
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={12}>
                              <Form.Item label="Telegram Order Bot / Group Handle" name="telegram_bot_username">
                                <Input placeholder="@AuraSupplyOrderBot" />
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={12}>
                              <Form.Item label="Facebook Page URL" name="facebook_url">
                                <Input />
                              </Form.Item>
                            </Col>
                            <Col span={24}>
                              <Form.Item label="អាសយដ្ឋានក្រុមហ៊ុន (Address)" name="address">
                                <Input />
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={8}>
                              <Form.Item label="ការបញ្ជាទិញអប្បបរមា ($)" name="min_order_amount">
                                <InputNumber min={0} step={1} style={{ width: '100%' }} />
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={8}>
                              <Form.Item label="ដឹកជញ្ជូនឥតគិតថ្លៃចាប់ពី ($)" name="free_delivery_threshold">
                                <InputNumber min={0} step={5} style={{ width: '100%' }} />
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={8}>
                              <Form.Item label="អត្រាប្តូរប្រាក់ (1 USD = KHR)" name="exchange_rate_khr">
                                <InputNumber min={3800} step={50} style={{ width: '100%' }} />
                              </Form.Item>
                            </Col>
                            <Col span={24}>
                              <Form.Item label="អត្ថបទជូនដំណឹងលើក្បាលវេបសាយ (Announcement Bar)" name="announcement_bar">
                                <Input />
                              </Form.Item>
                            </Col>
                          </Row>

                          <Button
                            type="primary"
                            icon={<SaveOutlined />}
                            size="large"
                            onClick={handleSaveWebsiteSettings}
                            style={{ background: '#16a34a', borderColor: '#16a34a', fontWeight: 700 }}
                          >
                            រក្សាទុកការកំណត់ Website ទាំងអស់
                          </Button>
                        </Card>
                      </Col>

                      <Col xs={24} lg={8}>
                        <Card
                          title="ឡូហ្គោវេបសាយ (assets/logos)"
                          size="small"
                          style={{ borderRadius: 10, borderColor: adminTheme.border, marginBottom: 16 }}
                        >
                          <Form.Item name="site_logo" style={{ marginBottom: 0 }}>
                            <AuraAssetUploader
                              section="logo"
                              folder="logos"
                              previewHeight={130}
                              helperText="រក្សាទុកក្នុង assets/logos ជាមួយ Owner Crop"
                            />
                          </Form.Item>
                        </Card>

                        <Card
                          title={
                            <Space>
                              <QrcodeOutlined style={{ color: '#2563eb' }} />
                              <span>QR Code សម្រាប់ហាង & E-Menu</span>
                            </Space>
                          }
                          size="small"
                          style={{ borderRadius: 10, borderColor: adminTheme.border }}
                        >
                          <Paragraph style={{ fontSize: 12, color: adminTheme.subtext }}>
                            បង្កើត និងបោះពុម្ព QR Code សម្រាប់ដាក់តាមតុ ឬបញ្ជរគិតប្រាក់ ដើម្បីឱ្យអតិថិជនស្កេនមើលម៉ឺនុយ និងទំនិញតាមហាងនីមួយៗ។
                          </Paragraph>
                          <Button
                            type="primary"
                            block
                            icon={<QrcodeOutlined />}
                            onClick={() => navigate('/admins/qrcode')}
                          >
                            បើកកម្មវិធីបង្កើត QR Code តាមហាង
                          </Button>
                        </Card>
                      </Col>
                    </Row>
                  </Form>
                </div>
              ),
            },
            // =================================================================
            // TAB 6: ADMIN LOGIN UI CUSTOMIZER & ALL-MODULES SHOWCASE SETTINGS
            // =================================================================
            {
              key: 'login-ui-settings',
              label: (
                <span style={{ fontWeight: 700 }}>
                  <LayoutOutlined style={{ marginRight: 6 }} />
                  {isKh ? '៦. រចនាផ្ទាំង Login Admin' : '6. Admin Login UI'}
                </span>
              ),
              children: (
                <div style={{ paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 18 }}>
                  <Alert
                    type="info"
                    showIcon
                    icon={<BgColorsOutlined />}
                    message={
                      <strong>
                        {isKh
                          ? 'កែសម្រួលរូបរាង ពណ៌ ផ្ទៃខាងក្រោយ និងការបង្ហាញ Modules នៅលើផ្ទាំង Login Admin (/admins/login)'
                          : 'Customize Admin Login UI, Theme Preset, Background & System Modules Showcase (/admins/login)'}
                      </strong>
                    }
                    description={
                      <span>
                        {isKh
                          ? 'ផ្លាស់ប្តូរ Preset, ពណ៌ Accent, រូបភាព/ពណ៌ផ្ទៃខាងក្រោយ, ចំណងជើង និងបិទ/បើកការបង្ហាញ Modules ទាំងអស់ រួចមើលលទ្ធផល Preview ភ្លាមៗ មុនពេលរក្សាទុកទៅ Database។'
                          : 'Select a layout preset, card contrast theme, custom background image or gradient, accent color, branding copy, and module display toggles with instant live preview.'}
                      </span>
                    }
                    action={
                      <Button
                        size="small"
                        icon={<EyeOutlined />}
                        onClick={() => window.open('/admins/login', '_blank')}
                      >
                        {isKh ? 'បើកផ្ទាំង Login ផ្ទាល់' : 'Open /admins/login'}
                      </Button>
                    }
                  />

                  <Row gutter={[20, 16]}>
                    {/* LEFT: DESIGN & DISPLAY CONTROLS */}
                    <Col xs={24} xl={11}>
                      <Card
                        title={
                          <Space>
                            <LayoutOutlined style={{ color: '#2563eb' }} />
                            <span>{isKh ? 'ជ្រើសរើស UI Preset & Layout' : '1. Layout & Theme Preset'}</span>
                          </Space>
                        }
                        size="small"
                        style={{ borderRadius: 12, borderColor: adminTheme.border, marginBottom: 16 }}
                      >
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 10 }}>
                          {Object.values(ADMIN_LOGIN_UI_PRESETS).map((preset) => {
                            const selected = loginUi.preset === preset.key;
                            return (
                              <div
                                key={preset.key}
                                onClick={() => handleSelectLoginPreset(preset.key)}
                                style={{
                                  cursor: 'pointer',
                                  borderRadius: 10,
                                  padding: 10,
                                  border: selected ? `2px solid ${loginUi.accent_color || '#2563eb'}` : `1px solid ${adminTheme.border}`,
                                  background: selected ? (adminTheme.isDark ? 'rgba(37,99,235,0.16)' : '#eff6ff') : adminTheme.cardBg,
                                  transition: 'all 0.15s ease',
                                }}
                              >
                                <div
                                  style={{
                                    height: 36,
                                    borderRadius: 6,
                                    background: preset.bg,
                                    marginBottom: 8,
                                    border: '1px solid rgba(148,163,184,0.35)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '0 8px',
                                  }}
                                >
                                  <span style={{ width: 18, height: 10, borderRadius: 3, background: 'rgba(255,255,255,0.35)' }} />
                                  <span style={{ width: 14, height: 18, borderRadius: 3, background: '#ffffff', boxShadow: '0 1px 4px rgba(0,0,0,0.2)' }} />
                                </div>
                                <div style={{ fontWeight: 700, fontSize: 12.5, color: adminTheme.colorTextHeading }}>{preset.label}</div>
                                <div style={{ fontSize: 11, color: adminTheme.subtext, marginTop: 2, lineHeight: 1.35 }}>{preset.description}</div>
                              </div>
                            );
                          })}
                        </div>
                      </Card>

                      <Card
                        title={
                          <Space>
                            <BgColorsOutlined style={{ color: '#2563eb' }} />
                            <span>{isKh ? 'ពណ៌ Card, ផ្ទៃខាងក្រោយ & Logo' : '2. Card Contrast, Colors & Background'}</span>
                          </Space>
                        }
                        size="small"
                        style={{ borderRadius: 12, borderColor: adminTheme.border, marginBottom: 16 }}
                      >
                        <Row gutter={[12, 12]}>
                          <Col xs={24} sm={12}>
                            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                              {isKh ? 'ពណ៌ប្រអប់ Login (Card Theme)' : 'Login Card Surface'}
                            </div>
                            <Select
                              value={loginUi.card_theme || 'light'}
                              onChange={(val) => setLoginUi((prev) => ({ ...prev, card_theme: val }))}
                              style={{ width: '100%' }}
                            >
                              <Option value="light">Light Crisp White (#ffffff)</Option>
                              <Option value="dark">Dark Slate (#0f172a)</Option>
                              <Option value="glass">Frosted Translucent Glass</Option>
                            </Select>
                          </Col>

                          <Col xs={24} sm={12}>
                            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                              {isKh ? 'ពណ៌សំខាន់ (Accent Color)' : 'Primary Accent Color'}
                            </div>
                            <Space.Compact style={{ width: '100%' }}>
                              <input
                                type="color"
                                value={loginUi.accent_color || '#2563eb'}
                                onChange={(e) => setLoginUi((prev) => ({ ...prev, accent_color: e.target.value }))}
                                style={{ width: 42, height: 32, padding: 2, border: `1px solid ${adminTheme.border}`, borderRadius: '6px 0 0 6px', cursor: 'pointer', background: 'transparent' }}
                              />
                              <Input
                                value={loginUi.accent_color || '#2563eb'}
                                onChange={(e) => setLoginUi((prev) => ({ ...prev, accent_color: e.target.value }))}
                                placeholder="#2563eb"
                              />
                            </Space.Compact>
                            <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                              {['#2563eb', '#059669', '#4f46e5', '#0284c7', '#d97706', '#dc2626', '#0f172a'].map((hex) => (
                                <button
                                  key={hex}
                                  type="button"
                                  onClick={() => setLoginUi((prev) => ({ ...prev, accent_color: hex }))}
                                  style={{
                                    width: 20,
                                    height: 20,
                                    borderRadius: '50%',
                                    background: hex,
                                    border: loginUi.accent_color === hex ? '2px solid #ffffff' : '1px solid rgba(148,163,184,0.5)',
                                    boxShadow: loginUi.accent_color === hex ? `0 0 0 2px ${hex}` : 'none',
                                    cursor: 'pointer',
                                  }}
                                />
                              ))}
                            </div>
                          </Col>

                          <Col xs={24} sm={12}>
                            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                              {isKh ? 'ប្រភេទផ្ទៃខាងក្រោយ (Background Mode)' : 'Background Mode'}
                            </div>
                            <Select
                              value={loginUi.bg_mode || 'preset'}
                              onChange={(val) => setLoginUi((prev) => ({ ...prev, bg_mode: val }))}
                              style={{ width: '100%' }}
                            >
                              <Option value="preset">Preset Default Background</Option>
                              <Option value="gradient">Custom CSS Gradient</Option>
                              <Option value="solid">Solid Color</Option>
                              <Option value="image">Custom Background Image</Option>
                            </Select>
                          </Col>

                          {loginUi.bg_mode === 'solid' && (
                            <Col xs={24} sm={12}>
                              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Solid Background Color</div>
                              <Space.Compact style={{ width: '100%' }}>
                                <input
                                  type="color"
                                  value={loginUi.bg_color || '#0b1120'}
                                  onChange={(e) => setLoginUi((prev) => ({ ...prev, bg_color: e.target.value }))}
                                  style={{ width: 42, height: 32, padding: 2, border: `1px solid ${adminTheme.border}`, borderRadius: '6px 0 0 6px', cursor: 'pointer', background: 'transparent' }}
                                />
                                <Input
                                  value={loginUi.bg_color || '#0b1120'}
                                  onChange={(e) => setLoginUi((prev) => ({ ...prev, bg_color: e.target.value }))}
                                />
                              </Space.Compact>
                            </Col>
                          )}

                          {loginUi.bg_mode === 'gradient' && (
                            <Col span={24}>
                              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Custom Gradient CSS</div>
                              <Input
                                value={loginUi.bg_gradient || ''}
                                onChange={(e) => setLoginUi((prev) => ({ ...prev, bg_gradient: e.target.value }))}
                                placeholder="linear-gradient(135deg, #0b1120 0%, #172554 50%, #0f172a 100%)"
                              />
                              <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                                {[
                                  'linear-gradient(135deg, #0b1120 0%, #172554 52%, #0f172a 100%)',
                                  'linear-gradient(135deg, #0f172a 0%, #065f46 50%, #047857 100%)',
                                  'linear-gradient(135deg, #1e1b4b 0%, #4338ca 50%, #0284c7 100%)',
                                  'linear-gradient(135deg, #111827 0%, #7c2d12 55%, #b45309 100%)',
                                ].map((g, idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() => setLoginUi((prev) => ({ ...prev, bg_gradient: g }))}
                                    style={{
                                      width: 44,
                                      height: 20,
                                      borderRadius: 6,
                                      background: g,
                                      border: loginUi.bg_gradient === g ? '2px solid #2563eb' : '1px solid #cbd5e1',
                                      cursor: 'pointer',
                                    }}
                                  />
                                ))}
                              </div>
                            </Col>
                          )}

                          {loginUi.bg_mode === 'image' && (
                            <Col span={24}>
                              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Background Image URL / Upload</div>
                              <Input
                                value={loginUi.bg_image || ''}
                                onChange={(e) => setLoginUi((prev) => ({ ...prev, bg_image: e.target.value }))}
                                placeholder="https://... or /assets/uploads/..."
                                style={{ marginBottom: 8 }}
                              />
                              <AuraAssetUploader
                                section="banner"
                                folder="banners"
                                value={loginUi.bg_image}
                                onChange={(url) => setLoginUi((prev) => ({ ...prev, bg_image: url }))}
                                previewHeight={90}
                                helperText="Upload or crop background photo for /admins/login"
                              />
                            </Col>
                          )}

                          <Col span={24}>
                            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                              {isKh ? 'Logo URL លើផ្ទាំង Login' : 'Admin Login Logo URL'}
                            </div>
                            <Input
                              value={loginUi.logo_url || ''}
                              onChange={(e) => setLoginUi((prev) => ({ ...prev, logo_url: e.target.value }))}
                              placeholder="/logos/aura-logo-white.svg"
                            />
                          </Col>
                        </Row>
                      </Card>

                      <Card
                        title={
                          <Space>
                            <SettingOutlined style={{ color: '#2563eb' }} />
                            <span>{isKh ? 'អត្ថបទ & ការបង្ហាញ Modules ទាំងអស់' : '3. Copy, System Modules & Element Toggles'}</span>
                          </Space>
                        }
                        size="small"
                        style={{ borderRadius: 12, borderColor: adminTheme.border }}
                      >
                        <Row gutter={[12, 10]}>
                          <Col xs={24} sm={12}>
                            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Top Badge Text</div>
                            <Input
                              value={loginUi.badge_text || ''}
                              onChange={(e) => setLoginUi((prev) => ({ ...prev, badge_text: e.target.value }))}
                            />
                          </Col>
                          <Col xs={24} sm={12}>
                            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Submit Button Text</div>
                            <Input
                              value={loginUi.button_text || ''}
                              onChange={(e) => setLoginUi((prev) => ({ ...prev, button_text: e.target.value }))}
                            />
                          </Col>
                          <Col span={24}>
                            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Showcase Headline</div>
                            <Input
                              value={loginUi.hero_title || ''}
                              onChange={(e) => setLoginUi((prev) => ({ ...prev, hero_title: e.target.value }))}
                            />
                          </Col>
                          <Col span={24}>
                            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Showcase Subtitle</div>
                            <Input
                              value={loginUi.hero_subtitle || ''}
                              onChange={(e) => setLoginUi((prev) => ({ ...prev, hero_subtitle: e.target.value }))}
                            />
                          </Col>
                          <Col xs={24} sm={12}>
                            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Sign-In Card Title</div>
                            <Input
                              value={loginUi.login_title || ''}
                              onChange={(e) => setLoginUi((prev) => ({ ...prev, login_title: e.target.value }))}
                            />
                          </Col>
                          <Col xs={24} sm={12}>
                            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Sign-In Card Subtitle</div>
                            <Input
                              value={loginUi.login_subtitle || ''}
                              onChange={(e) => setLoginUi((prev) => ({ ...prev, login_subtitle: e.target.value }))}
                            />
                          </Col>

                          <Col span={24}>
                            <Divider style={{ margin: '8px 0' }} />
                            <Row gutter={[12, 10]}>
                              <Col xs={12}>
                                <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                                  <span style={{ fontSize: 12.5, fontWeight: 600 }}>Show System Modules</span>
                                  <Switch
                                    checked={loginUi.show_modules !== false}
                                    onChange={(c) => setLoginUi((prev) => ({ ...prev, show_modules: c }))}
                                  />
                                </Space>
                              </Col>
                              <Col xs={12}>
                                <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                                  <span style={{ fontSize: 12.5, fontWeight: 600 }}>Demo Credentials</span>
                                  <Switch
                                    checked={loginUi.show_demo_credentials !== false}
                                    onChange={(c) => setLoginUi((prev) => ({ ...prev, show_demo_credentials: c }))}
                                  />
                                </Space>
                              </Col>
                              <Col xs={12}>
                                <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                                  <span style={{ fontSize: 12.5, fontWeight: 600 }}>Remember Device</span>
                                  <Switch
                                    checked={loginUi.show_remember_me !== false}
                                    onChange={(c) => setLoginUi((prev) => ({ ...prev, show_remember_me: c }))}
                                  />
                                </Space>
                              </Col>
                              <Col xs={12}>
                                <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                                  <span style={{ fontSize: 12.5, fontWeight: 600 }}>Forgot Password</span>
                                  <Switch
                                    checked={loginUi.show_forgot_password !== false}
                                    onChange={(c) => setLoginUi((prev) => ({ ...prev, show_forgot_password: c }))}
                                  />
                                </Space>
                              </Col>
                              <Col xs={12}>
                                <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                                  <span style={{ fontSize: 12.5, fontWeight: 600 }}>Language Switcher</span>
                                  <Switch
                                    checked={loginUi.show_language_switcher !== false}
                                    onChange={(c) => setLoginUi((prev) => ({ ...prev, show_language_switcher: c }))}
                                  />
                                </Space>
                              </Col>
                              <Col xs={12}>
                                <Select
                                  size="small"
                                  value={loginUi.modules_filter || 'all'}
                                  onChange={(val) => setLoginUi((prev) => ({ ...prev, modules_filter: val }))}
                                  style={{ width: '100%' }}
                                >
                                  <Option value="all">Default: Show ALL System Modules</Option>
                                  <Option value="active">Default: Show Active Modules Only</Option>
                                </Select>
                              </Col>
                            </Row>
                          </Col>
                        </Row>

                        <Divider style={{ margin: '14px 0' }} />
                        <Space wrap>
                          <Button
                            type="primary"
                            size="large"
                            icon={<SaveOutlined />}
                            loading={savingLoginUi}
                            onClick={() => handleSaveLoginUi()}
                            style={{ background: '#16a34a', borderColor: '#16a34a', fontWeight: 700 }}
                          >
                            {isKh ? 'រក្សាទុក & អនុវត្ត UI លើផ្ទាំង Login' : 'Save & Apply Login UI'}
                          </Button>
                          <Button
                            size="large"
                            icon={<UndoOutlined />}
                            loading={savingLoginUi}
                            onClick={handleResetLoginUi}
                          >
                            {isKh ? 'កំណត់ទៅលំនាំដើម' : 'Reset Default'}
                          </Button>
                        </Space>
                      </Card>
                    </Col>

                    {/* RIGHT: LIVE WYSIWYG ADMIN LOGIN PREVIEW */}
                    <Col xs={24} xl={13}>
                      <Card
                        title={
                          <Space>
                            <DesktopOutlined style={{ color: '#2563eb' }} />
                            <span>{isKh ? 'មើលលទ្ធផលផ្ទាល់ (Live Preview — /admins/login)' : 'Live Preview (/admins/login)'}</span>
                            <Tag color="blue">{ADMIN_LOGIN_UI_PRESETS[loginUi.preset]?.label || 'Custom'}</Tag>
                          </Space>
                        }
                        extra={
                          <Button
                            size="small"
                            type="link"
                            icon={<ArrowRightOutlined />}
                            onClick={() => window.open('/admins/login', '_blank')}
                          >
                            {isKh ? 'បើកពេញអេក្រង់' : 'Full Screen'}
                          </Button>
                        }
                        size="small"
                        style={{ borderRadius: 12, borderColor: adminTheme.border, overflow: 'hidden' }}
                        styles={{ body: { padding: 0 } }}
                      >
                        <div style={{ maxHeight: 740, overflow: 'auto' }}>
                          <ModernAuraLogin isPreview previewConfig={loginUi} />
                        </div>
                      </Card>
                    </Col>
                  </Row>
                </div>
              ),
            },
          ]}
        />
      </Card>

      {/* =====================================================================
          DRAWER: VIEW STORE PRODUCTS FROM INVENTORY (Single Source of Truth)
      ===================================================================== */}
      <Drawer
        title={
          catalogDrawerStore ? (
            <Space>
              <ShopOutlined style={{ color: '#2563eb' }} />
              <span>
                {isKh ? (
                  <>ទំនិញក្នុងហាង <strong>{catalogDrawerStore.company || catalogDrawerStore.name}</strong> (ទាញពី Inventory)</>
                ) : (
                  <>Products for <strong>{catalogDrawerStore.company || catalogDrawerStore.name}</strong> (from Inventory)</>
                )}
              </span>
              <Tag color="blue">{storeDrawerProducts.length} {isKh ? 'មុខទំនិញ' : 'Items'}</Tag>
            </Space>
          ) : (
            isKh ? 'បញ្ជីទំនិញក្នុងហាង' : 'Store Catalog'
          )
        }
        width={820}
        open={Boolean(catalogDrawerStore)}
        onClose={() => {
          setCatalogDrawerStore(null);
          setCatalogSearch('');
        }}
        extra={
          catalogDrawerStore && (
            <Space>
              <Button
                icon={<BarcodeOutlined />}
                onClick={() => navigate(`/admins/products?biller_id=${catalogDrawerStore.id}`)}
              >
                {isKh ? 'បើកក្នុង Inventory' : 'Open in Inventory'}
              </Button>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ background: '#16a34a', borderColor: '#16a34a' }}
                onClick={() => navigate(`/admins/products?action=add&biller_id=${catalogDrawerStore.id}`)}
              >
                {isKh ? 'បង្កើតទំនិញថ្មីចូលហាងនេះ' : 'Add Product to Store'}
              </Button>
            </Space>
          )
        }
      >
        <div style={{ marginBottom: 14 }}>
          <Input
            prefix={<SearchOutlined />}
            placeholder={isKh ? 'ស្វែងរកឈ្មោះទំនិញ ឬកូដ (SKU) ក្នុងហាងនេះ...' : 'Search product name or code (SKU) in this store...'}
            value={catalogSearch}
            onChange={(e) => setCatalogSearch(e.target.value)}
            allowClear
          />
        </div>

        <ListBulkActionsBar
          selectedCount={storeProdSelection.selectedCount}
          totalCount={storeDrawerProducts.length}
          itemLabel="store products"
          onExportSelected={() => storeProdSelection.exportSelected({ fileName: 'aura_store_products' })}
          onClear={storeProdSelection.clearSelection}
        />

        <Table
          rowKey="id"
          rowSelection={storeProdSelection.rowSelection}
          dataSource={storeDrawerProducts}
          size="small"
          pagination={{ pageSize: 12 }}
          columns={[
            {
              title: isKh ? 'រូបភាព' : 'Image',
              dataIndex: 'image',
              width: 58,
              render: (img, r) => (
                <img
                  src={img || '/assets/uploads/no_image.png'}
                  alt={r.name}
                  style={{ width: 40, height: 40, borderRadius: 6, objectFit: 'cover', border: '1px solid #e2e8f0' }}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = '/assets/uploads/no_image.png';
                  }}
                />
              ),
            },
            {
              title: isKh ? 'កូដ / ឈ្មោះទំនិញ' : 'Code / Product Name',
              key: 'name',
              render: (_, r) => (
                <div>
                  <div style={{ fontWeight: 700 }}>{r.name}</div>
                  <div style={{ fontSize: 11, color: '#64748b', fontFamily: 'monospace' }}>
                    {r.code} • {r.category_name || r.category || 'General'}
                  </div>
                </div>
              ),
            },
            {
              title: isKh ? 'តម្លៃលក់' : 'Price',
              dataIndex: 'price',
              align: 'right',
              render: (p) => <strong style={{ color: '#16a34a' }}>${Number(p || 0).toFixed(2)}</strong>,
            },
            {
              title: isKh ? 'ស្តុក' : 'Stock',
              key: 'stock',
              align: 'right',
              render: (_, r) => <Tag color="geekblue">{Number(r.quantity ?? r.stockCount ?? 0)}</Tag>,
            },
            {
              title: isKh ? 'ពេញនិយម' : 'Featured',
              key: 'featured',
              align: 'center',
              render: (_, r) => (
                <Switch
                  size="small"
                  checked={Boolean(r.featured)}
                  onChange={(checked) => handleQuickUpdateInventoryProduct(r, { featured: checked ? 1 : 0 })}
                />
              ),
            },
            {
              title: isKh ? 'បង្ហាញលើ Website' : 'Show on Website',
              key: 'status',
              align: 'center',
              render: (_, r) => (
                <Switch
                  size="small"
                  checked={r.status !== 0 && r.status !== 'inactive'}
                  onChange={(checked) => handleQuickUpdateInventoryProduct(r, { status: checked ? 1 : 0 })}
                />
              ),
            },
          ]}
        />
      </Drawer>

      {/* =====================================================================
          MODAL: ADD / EDIT STORE (/api/shops)
      ===================================================================== */}
      <Modal
        title={
          editingShop
            ? (isKh ? `កែប្រែព័ត៌មានហាង: ${editingShop.company || editingShop.name}` : `Edit Store: ${editingShop.company || editingShop.name}`)
            : (isKh ? 'បង្កើតហាងថ្មីនៅលើ Website' : 'Add New Store on Website')
        }
        open={shopModalOpen}
        onCancel={() => setShopModalOpen(false)}
        onOk={handleSaveShop}
        okText={isKh ? 'រក្សាទុកហាង' : 'Save Store'}
        cancelText={isKh ? 'បោះបង់' : 'Cancel'}
        width={680}
      >
        <Form form={shopForm} layout="vertical">
          <Row gutter={[14, 8]}>
            <Col xs={24} sm={14}>
              <Form.Item label={isKh ? 'ឈ្មោះហាង / សាខា' : 'Store Name'} name="name" rules={[{ required: true }]}>
                <Input placeholder="e.g. Aura Specialty Coffee" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={10}>
              <Form.Item label="Store Slug (URL)" name="slug">
                <Input placeholder="e.g. aura-coffee" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item label={isKh ? 'ប្រភេទអាជីវកម្ម' : 'Category'} name="category">
                <Input placeholder="e.g. Coffee & Roastery" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item label={isKh ? 'ទីក្រុង / ខេត្ត' : 'City / Province'} name="city">
                <Input placeholder="Phnom Penh" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item label={isKh ? 'លេខទូរស័ព្ទហាង' : 'Phone Number'} name="phone">
                <Input placeholder="+855 12 ..." />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item label={isKh ? 'អ៊ីមែលហាង' : 'Email Address'} name="email">
                <Input placeholder="store@aurasupply.com" />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label={isKh ? 'អាសយដ្ឋានហាង' : 'Store Address'} name="address">
                <Input placeholder="#128 Norodom Blvd, Phnom Penh" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item label={isKh ? 'ឡូហ្គោហាង (assets/logos)' : 'Store Logo (assets/logos)'} name="logo">
                <AuraAssetUploader section="logo" folder="logos" previewHeight={110} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item label={isKh ? 'បដាហាង (assets/banners)' : 'Store Banner (assets/banners)'} name="banner">
                <AuraAssetUploader section="banner" folder="banners" previewHeight={110} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                label={isKh ? 'បើកដំណើរការ eMenu សម្រាប់ហាងនេះ (/menu)' : 'Enable eMenu for this Store (/menu)'}
                name="emenu_enabled"
                valuePropName="checked"
              >
                <Switch checkedChildren="eMenu ON" unCheckedChildren="eMenu OFF" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                label={isKh ? 'បើកដំណើរការ Telegram Mini App សម្រាប់ហាងនេះ (/tma)' : 'Enable Telegram Mini App for this Store (/tma)'}
                name="telegram_enabled"
                valuePropName="checked"
              >
                <Switch checkedChildren="Telegram ON" unCheckedChildren="Telegram OFF" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      {/* =====================================================================
          MODAL: ADD / EDIT HERO BANNER (/api/banners)
      ===================================================================== */}
      <Modal
        title={editingBanner ? 'កែប្រែផ្ទាំងបដា (Edit Hero Banner)' : 'បន្ថែមផ្ទាំងបដាថ្មី (Add Hero Banner)'}
        open={bannerModalOpen}
        onCancel={() => setBannerModalOpen(false)}
        onOk={handleSaveBanner}
        okText="រក្សាទុកផ្ទាំងបដា"
        width={640}
      >
        <Form form={bannerForm} layout="vertical">
          <Row gutter={[14, 8]}>
            <Col xs={24} sm={16}>
              <Form.Item label="ចំណងជើងធំ (Headline Title)" name="title" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item label="ផ្លាកសម្គាល់ (Badge)" name="badge">
                <Input placeholder="SPECIAL OFFER" />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label="អត្ថបទពិពណ៌នា (Subtitle)" name="subtitle">
                <TextArea rows={2} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item label="អត្ថបទប៊ូតុង (CTA Button Text)" name="cta_text">
                <Input placeholder="Explore Products" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item label="តំណភ្ជាប់ប៊ូតុង (CTA Link)" name="cta_link">
                <Input placeholder="/products" />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label="រូបភាពបដា (assets/banners)" name="image">
                <AuraAssetUploader section="banner" folder="banners" previewHeight={150} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      {/* =====================================================================
          MODAL: ADD / EDIT CMS PAGE (/api/cms/pages)
      ===================================================================== */}
      <Modal
        title={editingPage ? 'កែប្រែទំព័រ (Edit Page)' : 'បង្កើតទំព័រថ្មី (New Page)'}
        open={pageModalOpen}
        onCancel={() => setPageModalOpen(false)}
        onOk={handleSavePage}
        okText="រក្សាទុកទំព័រ"
      >
        <Form form={pageForm} layout="vertical">
          <Form.Item label="ចំណងជើងទំព័រ (Title)" name="title" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item label="Slug (URL Path)" name="slug">
            <Input placeholder="about-us" />
          </Form.Item>
          <Form.Item label="ខ្លឹមសារទំព័រ (Content)" name="content">
            <TextArea rows={5} />
          </Form.Item>
        </Form>
      </Modal>

      {/* =====================================================================
          MODAL: ADD / EDIT MENU (/api/cms/menus)
      ===================================================================== */}
      <Modal
        title={editingMenu ? 'កែប្រែម៉ឺនុយ (Edit Menu)' : 'បន្ថែមម៉ឺនុយថ្មី (Add Menu)'}
        open={menuModalOpen}
        onCancel={() => setMenuModalOpen(false)}
        onOk={handleSaveMenu}
        okText="រក្សាទុកម៉ឺនុយ"
      >
        <Form form={menuForm} layout="vertical">
          <Form.Item label="ឈ្មោះម៉ឺនុយ (Label)" name="label" rules={[{ required: true }]}>
            <Input placeholder="e.g. Products" />
          </Form.Item>
          <Form.Item label="តំណភ្ជាប់ (URL Path)" name="url" rules={[{ required: true }]}>
            <Input placeholder="/products" />
          </Form.Item>
          <Form.Item label="ទីតាំងបង្ហាញ (Location)" name="menu_location">
            <Select>
              <Option value="header">Header Navigation</Option>
              <Option value="footer">Footer Navigation</Option>
            </Select>
          </Form.Item>
        </Form>
      </Modal>

      {/* =====================================================================
          MODAL: ADD / EDIT ARTICLE POST (/api/cms/posts)
      ===================================================================== */}
      <Modal
        title={editingPost ? 'កែប្រែអត្ថបទ (Edit Article)' : 'បង្កើតអត្ថបទថ្មី (New Article)'}
        open={postModalOpen}
        onCancel={() => setPostModalOpen(false)}
        onOk={handleSavePost}
        okText="រក្សាទុកអត្ថបទ"
      >
        <Form form={postForm} layout="vertical">
          <Form.Item label="ចំណងជើងអត្ថបទ (Title)" name="title" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item label="ផ្នែក (Category)" name="category">
            <Input placeholder="News / Guide" />
          </Form.Item>
          <Form.Item label="ខ្លឹមសារសង្ខេប (Excerpt / Content)" name="content">
            <TextArea rows={4} />
          </Form.Item>
          <Form.Item label="រូបភាពអត្ថបទ (assets/banners)" name="featured_image">
            <AuraAssetUploader section="banner" folder="banners" previewHeight={120} />
          </Form.Item>
        </Form>
      </Modal>

      {/* =====================================================================
          MODAL: ADD / EDIT FAQ (/api/cms/faqs)
      ===================================================================== */}
      <Modal
        title={editingFaq ? 'កែប្រែសំណួរចម្លើយ (Edit FAQ)' : 'បន្ថែមសំណួរចម្លើយថ្មី (Add FAQ)'}
        open={faqModalOpen}
        onCancel={() => setFaqModalOpen(false)}
        onOk={handleSaveFaq}
        okText="រក្សាទុក FAQ"
      >
        <Form form={faqForm} layout="vertical">
          <Form.Item label="សំណួរ (Question)" name="question" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item label="ចម្លើយ (Answer)" name="answer" rules={[{ required: true }]}>
            <TextArea rows={4} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
