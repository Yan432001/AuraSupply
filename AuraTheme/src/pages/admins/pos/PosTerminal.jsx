import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  App,
  Drawer,
  Spin,
  message,
  ConfigProvider,
  theme as antdTheme,
} from 'antd';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { CoffeeOutlined, ShopOutlined } from '@ant-design/icons';

// Contexts & Hooks
import { useAuth } from '../../../contexts/AuthContext';
import { useTranslation } from '../../../contexts/LanguageContext';
import { useTheme } from '../../../contexts/ThemeContext';
import { useAdminModules } from '../../../contexts/AdminModulesContext';
import { resolvePosProfile } from '../../../data/erpModules';
import { useAdminTheme } from '../../../hooks/useAdminTheme';

// Modular Creative POS Components matching cyspharma & AURA_v1
import PosHeader from './components/PosHeader';
import PosCart from './components/PosCart';
import PosCatalog from './components/PosCatalog';
import PosOpenRegisterView from './components/PosOpenRegisterView';
import PosCheckoutModal from './components/PosCheckoutModal';
import PosReceiptModal from './components/PosReceiptModal';
import PosTableModal from './components/PosTableModal';
import PosFloorPlanBoard from './components/PosFloorPlanBoard';
import PosCloseRegisterModal from './components/PosCloseRegisterModal';
import PosRegisterDetailsModal from './components/PosRegisterDetailsModal';
import PosTodaySaleModal from './components/PosTodaySaleModal';
import PosRegistersListModal from './components/PosRegistersListModal';
import PosSalesHistoryModal from './components/PosSalesHistoryModal';
import PosMemberCardModal from './components/PosMemberCardModal';
import PosCouponModal from './components/PosCouponModal';
import PosCustomerStockModal from './components/PosCustomerStockModal';
import PosPrintersModal from './components/PosPrintersModal';
import PosAddExpenseModal from './components/PosAddExpenseModal';
import PosShortcutsModal from './components/PosShortcutsModal';
import PosCalculatorModal from './components/PosCalculatorModal';
import {
  EditItemModal,
  ItemCommentModal,
  OrderDiscountModal,
  OrderTaxModal,
  DeliveryFeeModal,
  QuickAddCustomerModal,
  CustomerDetailsModal,
  ManualAddProductModal,
} from './components/PosCartModals';

const KHR_EXCHANGE_RATE = 4100;
const THB_EXCHANGE_RATE = 36.0;

// Web Audio API Sound Feedback
const playPosAudio = (type = 'beep', soundEnabled = true) => {
  if (!soundEnabled) return;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();

    if (type === 'beep') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(1750, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      osc.start();
      osc.stop(ctx.currentTime + 0.12);
    } else if (type === 'success') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } else if (type === 'error') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      gain.gain.setValueAtTime(0.09, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    }
  } catch (_) {}
};

// Category fallback base
const INITIAL_CATEGORIES = [
  { id: 'all', name: 'All Items' },
];

export default function PosTerminal() {
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isPhone = viewportWidth < 640;
  const isTablet = viewportWidth >= 640 && viewportWidth < 960;
  const isDesktop = viewportWidth >= 960;
  const navigate = useNavigate();
  const location = useLocation();
  const { user, hasPermission, hasAnyPermission } = useAuth();
  const { t } = useTranslation();
  const { moduleState } = useAdminModules();

  // Granular Per-User POS & Cashier Permissions (Synced with Permission Matrix + AURA_v1 aliases)
  const posPerms = useMemo(() => ({
    canCheckout: hasAnyPermission('pos-checkout', 'pos-index'),
    canCancelItem: hasAnyPermission('pos-cancel_item', 'remove_item'),
    canVoidCart: hasAnyPermission('pos-void', 'pos-cancel_item', 'remove_item'),
    canProductDiscount: hasPermission('pos-product_discount'),
    canOrderDiscount: hasPermission('pos-order_discount'),
    canEditPrice: hasAnyPermission('pos-change_price', 'edit_price'),
    canOrderTax: hasPermission('pos-order_tax'),
    canShipping: hasPermission('pos-shipping'),
    canHold: hasPermission('pos-hold'),
    canDeleteSuspended: hasAnyPermission('pos-delete_suspended', 'pos-void'),
    canCloseTable: hasAnyPermission('pos-close_table', 'close_table'),
    canPrintBill: hasPermission('pos-print_bill'),
    canCloseRegister: hasPermission('pos-close_register'),
    canViewTodaySales: hasPermission('pos-view_today_sales'),
    canViewProfit: hasPermission('pos-view_profit'),
    canAddExpense: hasPermission('pos-add_expense'),
    canPosSettings: hasAnyPermission('pos-settings', 'pos_settings'),
    canPrinters: hasAnyPermission('pos-printers', 'list_printers'),
    canCustomerStock: hasPermission('pos-customer_stock'),
    canCoupons: hasPermission('pos-coupons'),
  }), [hasPermission, hasAnyPermission]);

  // POS is strictly isolated from Admin Theme & Visual Appearance and Night Mode
  // Always runs in clean default light theme (like website default theme)
  const isDark = false;
  const themeMode = 'light';
  const themePreset = 'default';
  const adminTheme = useAdminTheme();
  const toggleThemeMode = () => {};
  const customSettings = useMemo(() => ({
    borderRadius: 8,
    fontFamily: '"Plus Jakarta Sans", "Inter", "Segoe UI", sans-serif',
  }), []);

  // Ant Design light theme tokens strictly for POS (Force light mode, never inherit darkAlgorithm)
  const posAntdTheme = useMemo(() => ({
    algorithm: antdTheme.defaultAlgorithm,
    token: {
      colorPrimary: '#2F6FED',
      borderRadius: 8,
      fontFamily: '"Plus Jakarta Sans", "Inter", "Segoe UI", sans-serif',
      colorBgBase: '#ffffff',
      colorTextBase: '#0f172a',
      colorBgContainer: '#ffffff',
      colorBgElevated: '#ffffff',
      colorBgLayout: '#f8fafc',
      colorBorder: 'rgba(226, 232, 240, 0.85)',
      colorText: '#0f172a',
      colorTextHeading: '#0f172a',
      colorTextSecondary: '#64748b',
    },
    components: {
      Select: {
        colorBgElevated: '#ffffff',
        colorBgContainer: '#ffffff',
        colorText: '#0f172a',
        colorTextPlaceholder: '#94a3b8',
        optionSelectedBg: '#eff6ff',
        optionActiveBg: '#f1f5f9',
      },
      Dropdown: {
        colorBgElevated: '#ffffff',
        colorText: '#0f172a',
      },
      Button: {
        colorBgContainer: '#ffffff',
        colorText: '#0f172a',
        primaryColor: '#ffffff',
        borderColor: 'rgba(226, 232, 240, 0.85)',
        dangerColor: '#ef4444',
      },
      Card: {
        colorBgContainer: '#ffffff',
      },
      Modal: {
        contentBg: '#ffffff',
        headerBg: '#ffffff',
        titleColor: '#0f172a',
      },
    },
  }), []);

  // 1. Clock, Sound & Fullscreen
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // 2. Strict Register Gatekeeper Lifecycle State
  const [loadingRegister, setLoadingRegister] = useState(true);
  const [currentRegister, setCurrentRegister] = useState(null);
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [openRegisterCashInHand, setOpenRegisterCashInHand] = useState('');
  const [openRegisterNote, setOpenRegisterNote] = useState('');

  // 3. Close Register Modal & Shift Audit State
  const [closeRegisterModalVisible, setCloseRegisterModalVisible] = useState(false);
  const [shiftSummary, setShiftSummary] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [isClosingRegister, setIsClosingRegister] = useState(false);
  const [registerDetailsVisible, setRegisterDetailsVisible] = useState(false);
  const [todaySaleModalVisible, setTodaySaleModalVisible] = useState(false);
  const [listRegistersModalVisible, setListRegistersModalVisible] = useState(false);

  // 4. Products & Catalog State
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState(INITIAL_CATEGORIES);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchProductKeyword, setSearchProductKeyword] = useState('');
  const [catalogViewMode, setCatalogViewMode] = useState('grid');
  const [allowOverselling, setAllowOverselling] = useState(false);
  const searchInputRef = useRef(null);

  // 5. Cart, Customers, Table & Orders State (Persisted across in-app navigation)
  const [cart, setCart] = useState(() => {
    try {
      const saved = localStorage.getItem('aura_pos_cart');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
    return [];
  });

  // Keep cart in sync with localStorage for seamless navigation between POS, Kitchen, and Settings
  // Enforce clean website default light mode on body & documentElement while POS is open
  useEffect(() => {
    const doc = document.documentElement;
    const body = document.body;
    doc.classList.add('pos-active');
    doc.classList.remove('admin-active', 'dark', 'theme-dark', 'admin-dark');
    doc.classList.add('light', 'theme-light');
    doc.setAttribute('data-mode', 'light');
    doc.setAttribute('data-theme', 'default');
    doc.style.colorScheme = 'light';
    if (body) {
      body.classList.add('pos-active');
      body.classList.remove('admin-active', 'dark', 'theme-dark', 'admin-dark');
      body.classList.add('light', 'theme-light');
      body.setAttribute('data-mode', 'light');
      body.setAttribute('data-theme', 'default');
      body.style.colorScheme = 'light';
      body.style.background = '#f8fafc';
      body.style.color = '#0f172a';
    }
    return () => {
      doc.classList.remove('pos-active');
      if (body) body.classList.remove('pos-active');
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('aura_pos_cart', JSON.stringify(cart));
    } catch (_) {}
  }, [cart]);
  const [currentWarehouse, setCurrentWarehouse] = useState('HQ Warehouse');
  const [currentTable, setCurrentTable] = useState('Takeaway / Walk-in');
  const [selectedCustomerId, setSelectedCustomerId] = useState(1);
  const [selectedCustomerName, setSelectedCustomerName] = useState('General Customer');
  const [customers, setCustomers] = useState([
    { id: 1, name: 'General Customer', phone: '012 888 999', email: 'customer@aura.com', points: 250, deposit: 50.0 },
    { id: 2, name: 'Walk-in Customer', phone: '098 765 432', email: '', points: 0, deposit: 0.0 },
    { id: 3, name: 'VIP Diamond Member', phone: '010 333 444', email: 'vip@aura.com', points: 1540, deposit: 120.0 },
  ]);

  // Master Biller & Warehouse Scoping (Matching AURA_v1 permissions)
  const [billers, setBillers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [selectedBillerId, setSelectedBillerId] = useState(null);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState(null);

  const isSuperAdmin = useMemo(() => {
    return Boolean(
      user?.Owner ||
      user?.Admin ||
      user?.isOwner ||
      user?.isAdmin ||
      Number(user?.group_id) === 1 ||
      Number(user?.group_id) === 2 ||
      user?.role === 'owner' ||
      user?.role === 'admin' ||
      user?.role === 'developer'
    );
  }, [user]);

  // Order Adjustments
  const [orderDiscountValue, setOrderDiscountValue] = useState(0);
  const [orderDiscountType, setOrderDiscountType] = useState('fixed');
  const [orderTaxRate, setOrderTaxRate] = useState(0);
  const [shippingFee, setShippingFee] = useState(0);

  // Held Orders (Hold Bills)
  const [heldOrders, setHeldOrders] = useState([]);
  const [mobileCartDrawerOpen, setMobileCartDrawerOpen] = useState(false);

  // 6. Checkout & Receipt State (Matching cyspharma Finalize Sale)
  const [checkoutModalVisible, setCheckoutModalVisible] = useState(false);
  const [isSubmittingSale, setIsSubmittingSale] = useState(false);
  const [completedInvoice, setCompletedInvoice] = useState(null);
  const [receiptModalVisible, setReceiptModalVisible] = useState(false);

  // 7. Auxiliary Feature Modals
  const [memberCardModalVisible, setMemberCardModalVisible] = useState(false);
  const [couponModalVisible, setCouponModalVisible] = useState(false);
  const [customerStockModalVisible, setCustomerStockModalVisible] = useState(false);
  const [printersModalVisible, setPrintersModalVisible] = useState(false);
  const [salesHistoryModalVisible, setSalesHistoryModalVisible] = useState(false);
  const [addExpenseModalVisible, setAddExpenseModalVisible] = useState(false);
  const [shortcutsModalVisible, setShortcutsModalVisible] = useState(false);
  const [calculatorModalVisible, setCalculatorModalVisible] = useState(false);

  // Restaurant Tables & Floor Plan State (AURA_v1 Concept + Shared Groups & Multi-Bill)
  const [tableModalVisible, setTableModalVisible] = useState(false);
  const [leftWorkspaceMode, setLeftWorkspaceMode] = useState('catalog'); // 'catalog' | 'tables'
  const [selectedTableId, setSelectedTableId] = useState(null);
  const [tablesList, setTablesList] = useState([]);
  const [floorsList, setFloorsList] = useState([]);
  const [activeTableOrder, setActiveTableOrder] = useState(null);
  const [activeSubBillName, setActiveSubBillName] = useState(null);
  const [activeSubBillId, setActiveSubBillId] = useState(null);

  // 8. In-Cart Adjustments Dialogs
  const [editingItem, setEditingItem] = useState(null);
  const [editItemModalVisible, setEditItemModalVisible] = useState(false);
  const [commentingItem, setCommentingItem] = useState(null);
  const [itemCommentModalVisible, setItemCommentModalVisible] = useState(false);
  const [orderDiscountModalVisible, setOrderDiscountModalVisible] = useState(false);
  const [orderTaxModalVisible, setOrderTaxModalVisible] = useState(false);
  const [deliveryFeeModalVisible, setDeliveryFeeModalVisible] = useState(false);
  const [quickAddCustomerVisible, setQuickAddCustomerVisible] = useState(false);
  const [viewCustomerModalVisible, setViewCustomerModalVisible] = useState(false);
  const [manualAddProductModalVisible, setManualAddProductModalVisible] = useState(false);

  // Configuration defaults loaded from aura_pos_settings
  const [posSettingsData, setPosSettingsData] = useState({
    exchange_rate: KHR_EXCHANGE_RATE,
    default_warehouse: 1,
    default_customer: 1,
    default_biller: 1,
    receipt_width: '80mm',
    auto_print: true,
    sound_effects: true,
    pro_limit: 30,
    pos_type: 'pos',
  });
  const [posSubmodules, setPosSubmodules] = useState({});

  const selectedBillerObj = useMemo(
    () => billers.find((b) => Number(b.id) === Number(selectedBillerId)) || null,
    [billers, selectedBillerId]
  );

  const handleStoreEmenuEnabled = useCallback((billerId) => {
    setBillers((prev) =>
      prev.map((b) => (Number(b.id) === Number(billerId) ? { ...b, emenu_enabled: true } : b))
    );
  }, []);

  const posProfile = useMemo(
    () =>
      resolvePosProfile({
        biller: selectedBillerObj,
        globalPosSettings: posSettingsData,
        moduleState,
        posSubmodules,
      }),
    [selectedBillerObj, posSettingsData, moduleState, posSubmodules]
  );

  const scopedTablesList = useMemo(() => {
    if (!posProfile.hasSpaces) return [];
    return (tablesList || []).filter((tbl) => {
      const kind = String(tbl.type || 'table').toLowerCase();
      return kind === 'room' || kind === 'bungalow' || kind === 'vip'
        ? posProfile.hasRoom
        : posProfile.hasTable;
    });
  }, [tablesList, posProfile.hasSpaces, posProfile.hasRoom, posProfile.hasTable]);

  const occupiedTablesCount = useMemo(
    () => scopedTablesList.filter((tbl) => tbl.is_occupied).length,
    [scopedTablesList]
  );

  // Fetch POS Settings, Billers, Warehouses & Customer directory on mount
  useEffect(() => {
    axios
      .get('/api/admin/pos/settings')
      .then(async (res) => {
        if (res.data?.success) {
          const s = res.data.settings || {};
          const bList = res.data.billers || [];
          const wList = res.data.warehouses || [];
          setBillers(bList);
          setWarehouses(wList);
          
          // Fetch live exchange rates from central currency hub
          try {
            const curRes = await axios.get('/api/admin/currencies');
            if (curRes.data?.data && Array.isArray(curRes.data.data)) {
              const liveKhr = curRes.data.data.find((c) => c.code === 'KHR');
              if (liveKhr?.rate) {
                s.exchange_rate = parseFloat(liveKhr.rate);
              }
            }
          } catch (_) {}

          setPosSettingsData((prev) => ({ ...prev, ...s }));
          if (res.data?.pos_submodules) {
            setPosSubmodules(res.data.pos_submodules);
          }
          if (res.data?.overselling !== undefined) {
            setAllowOverselling(Number(res.data.overselling) === 1);
          }

          if (res.data.customers && res.data.customers.length > 0) {
            const cList = res.data.customers;
            setCustomers(cList);
            setSelectedCustomerId((prevId) => {
              if (cList.some((c) => Number(c.id) === Number(prevId))) return prevId;
              const defaultMatch = cList.find((c) => Number(c.id) === Number(s.default_customer));
              return defaultMatch ? defaultMatch.id : cList[0].id;
            });
          }

          // Initial Biller: Honor Admin Switch Store selection if valid; restricted for standard branch staff
          let savedAdminStoreId = null;
          try {
            const rawSaved = window.localStorage.getItem('aura_admin_active_branch_id');
            if (rawSaved && rawSaved !== 'all' && /^\d+$/.test(rawSaved.trim())) {
              savedAdminStoreId = Number(rawSaved.trim());
            }
          } catch (_) {}

          let initialBillerId = null;
          if (!isSuperAdmin && user?.biller_id) {
            initialBillerId = Number(user.biller_id);
          } else if (savedAdminStoreId && bList.some((b) => Number(b.id) === savedAdminStoreId)) {
            initialBillerId = savedAdminStoreId;
          } else if (s.default_biller && bList.some((b) => Number(b.id) === Number(s.default_biller))) {
            initialBillerId = Number(s.default_biller);
          } else if (bList.length > 0) {
            initialBillerId = bList[0].id;
          }
          setSelectedBillerId(initialBillerId);

          // Initial Warehouse: Linked store warehouse
          let initialWarehouseId = null;
          if (!isSuperAdmin && user?.warehouse_id) {
            initialWarehouseId = Number(user.warehouse_id);
          } else {
            const matchedBiller = bList.find((b) => b.id === initialBillerId);
            if (matchedBiller?.warehouse_id) {
              initialWarehouseId = Number(matchedBiller.warehouse_id);
            } else if (s.default_warehouse) {
              initialWarehouseId = Number(s.default_warehouse);
            } else if (wList.length > 0) {
              initialWarehouseId = wList[0].id;
            }
          }
          setSelectedWarehouseId(initialWarehouseId);
          const wObj = wList.find((w) => w.id === initialWarehouseId);
          if (wObj) setCurrentWarehouse(wObj.name);
        }
      })
      .catch((err) => console.warn('[POS] Failed to load POS settings:', err));
  }, [user, isSuperAdmin]);

  const handleSelectBiller = (billerId) => {
    setSelectedBillerId(billerId);
    const matched = billers.find((b) => b.id === billerId);
    if (matched && matched.warehouse_id) {
      const wid = Number(matched.warehouse_id);
      setSelectedWarehouseId(wid);
      const wObj = warehouses.find((w) => w.id === wid);
      if (wObj) setCurrentWarehouse(wObj.name);
    }
    const nextProf = resolvePosProfile({
      biller: matched || null,
      globalPosSettings: posSettingsData,
      moduleState,
      posSubmodules,
    });
    if (!nextProf.hasSpaces) {
      setCurrentTable('Takeaway / Walk-in');
      setSelectedTableId(null);
      setActiveTableOrder(null);
      setActiveSubBillName(null);
      setActiveSubBillId(null);
      setLeftWorkspaceMode('catalog');
    }
  };

  const handleSelectWarehouse = (warehouseId) => {
    setSelectedWarehouseId(warehouseId);
    const wObj = warehouses.find((w) => w.id === warehouseId);
    if (wObj) setCurrentWarehouse(wObj.name);
  };

  // Fetch Tables & Floor Plan (AURA_v1 Concept)
  const fetchPosTables = useCallback(async () => {
    try {
      const res = await axios.get('/api/admin/pos/tables');
      if (res.data?.success) {
        setTablesList(res.data.tables || []);
        setFloorsList(res.data.floors || []);
      }
    } catch (err) {
      console.warn('[POS] Failed to fetch tables:', err);
    }
  }, []);

  useEffect(() => {
    fetchPosTables();
  }, [fetchPosTables, selectedWarehouseId]);

  const resetTableSelectionState = useCallback(() => {
    setCurrentTable('Takeaway / Walk-in');
    setSelectedTableId(null);
    setActiveTableOrder(null);
    setActiveSubBillName(null);
    setActiveSubBillId(null);
  }, []);

  const handleClearActiveTable = () => {
    const hadLoadedTableBill = Boolean(activeSubBillId || activeTableOrder?.suspended_bill_id);
    resetTableSelectionState();
    if (hadLoadedTableBill) {
      clearCart();
    }
    message.info('Switched back to Takeaway / Walk-in');
  };

  const handleSelectTable = (tbl, subBill = null) => {
    if (!tbl || !tbl.id) {
      resetTableSelectionState();
      return;
    }

    // If cashier previously had another table's suspended bill loaded, clear it before seating empty table
    const switchingAwayFromOpenBill = Boolean(activeSubBillId && selectedTableId !== tbl.id);
    if (switchingAwayFromOpenBill) {
      clearCart();
    }

    setCurrentTable(tbl.name);
    setSelectedTableId(tbl.id);
    setActiveTableOrder(tbl);
    setActiveSubBillName(subBill?.sub_bill_name || null);
    setActiveSubBillId(subBill?.id || null);

    if (!switchingAwayFromOpenBill && cart.length > 0) {
      message.success(`Assigned current ${cart.length} cart items to "${tbl.name}"`);
    } else {
      message.info(`Table "${tbl.name}" selected`);
    }
  };

  const handleLoadTableOrder = (tbl, subBill = null) => {
    setCurrentTable(tbl.name);
    setSelectedTableId(tbl.id);

    const targetBill = subBill || (tbl.bills && tbl.bills.length > 0 ? tbl.bills[0] : null);
    const billItems = targetBill ? targetBill.items : (tbl.items || []);
    const billTotal = targetBill ? targetBill.total : (tbl.bill_total || 0);
    const subName = targetBill?.sub_bill_name || (tbl.bills?.length > 1 ? 'Group A' : null);
    const subId = targetBill?.id || tbl.suspended_bill_id || null;

    setActiveSubBillName(subName);
    setActiveSubBillId(subId);
    setActiveTableOrder({
      ...tbl,
      suspended_bill_id: subId,
      bill_total: billTotal,
      bill_customer: targetBill?.customer || tbl.bill_customer,
      sub_bill_name: subName,
    });

    if (billItems && billItems.length > 0) {
      const loadedCart = billItems.map((it) => ({
        id: it.product_id,
        product_id: it.product_id,
        code: it.product_code,
        name: it.product_name,
        price: parseFloat(it.unit_price) || 0,
        unit_price: parseFloat(it.unit_price) || 0,
        quantity: parseFloat(it.quantity) || 1,
        unit_code: it.product_unit_code || 'pcs',
        subtotal: parseFloat(it.subtotal) || 0,
        item_discount: parseFloat(it.item_discount) || 0,
        item_note: it.comment || '',
        suspended_item_id: it.id,
      }));

      setCart(loadedCart);
      if (targetBill?.customer_id || tbl.bill_customer_id) {
        const custId = targetBill?.customer_id || tbl.bill_customer_id;
        if (customers.some((c) => Number(c.id) === Number(custId))) {
          setSelectedCustomerId(custId);
        }
      }
      playPosAudio('success', soundEnabled);
      message.success(`Loaded ${tbl.name}${subName ? ` (${subName})` : ''} (${loadedCart.length} items, $${Number(billTotal).toFixed(2)})`);
    } else {
      clearCart();
      message.info(`Opened empty table "${tbl.name}" — tap menu items to add`);
    }
  };

  const handleCheckoutTable = (tbl, subBill = null) => {
    handleLoadTableOrder(tbl, subBill);
    setCheckoutModalVisible(true);
  };

  const handleSelectTableFromPicker = (tableName) => {
    if (!tableName || tableName === 'Takeaway / Walk-in') {
      handleClearActiveTable();
      return;
    }

    const tbl = scopedTablesList.find((item) => item.name === tableName) || tablesList.find((item) => item.name === tableName);
    if (!tbl) {
      setCurrentTable(tableName);
      setSelectedTableId(null);
      setActiveSubBillId(null);
      setActiveSubBillName(null);
      return;
    }

    if (tbl.is_occupied) {
      if (tbl.bills && tbl.bills.length > 1) {
        setLeftWorkspaceMode('tables');
        message.info(`"${tbl.name}" has ${tbl.bills.length} shared groups — pick a group to open`);
      } else {
        handleLoadTableOrder(tbl, tbl.bills?.[0] || null);
      }
    } else {
      handleSelectTable(tbl);
    }
  };

  const handleStartNewSubBill = (tbl, groupName = 'Group B') => {
    setCurrentTable(tbl.name);
    setSelectedTableId(tbl.id);
    setActiveSubBillName(groupName);
    setActiveSubBillId(null);
    setActiveTableOrder({
      ...tbl,
      suspended_bill_id: null,
      sub_bill_name: groupName,
    });
    clearCart();
    playPosAudio('success', soundEnabled);
    message.success(`Started new sub-bill "${groupName}" on ${tbl.name}`);
  };

  // Real-time Clock
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Update selected customer name when customer ID changes
  useEffect(() => {
    const found = customers.find((c) => c.id === selectedCustomerId);
    if (found) {
      setSelectedCustomerName(found.name);
    }
  }, [selectedCustomerId, customers]);

  // Load held orders from storage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('aura_pos_held_orders');
      if (saved) {
        setHeldOrders(JSON.parse(saved));
      }
    } catch (_) {}
  }, []);

  // Sync URL tab params
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tab = params.get('tab');
    if (tab === 'sales') setSalesHistoryModalVisible(true);
    else if (tab === 'registers') setListRegistersModalVisible(true);
    else if (tab === 'today-sale') setTodaySaleModalVisible(true);
  }, [location.search]);

  // =========================================================================
  // STRICT GATEKEEPER: Check Register Status on Load
  // =========================================================================
  const checkRegisterStatus = useCallback(async () => {
    setLoadingRegister(true);
    try {
      const currentUserId = user?.id || 1;
      const billerParam = selectedBillerId ? `&biller_id=${selectedBillerId}` : '';
      const res = await axios.get(`/api/admin/pos/register/current?user_id=${currentUserId}${billerParam}`);
      if (res.data?.success && res.data?.isOpen && res.data?.register) {
        setCurrentRegister(res.data.register);
        setIsRegisterOpen(true);
        localStorage.setItem('aura_pos_register_session', JSON.stringify(res.data.register));
      } else {
        setCurrentRegister(null);
        setIsRegisterOpen(false);
        localStorage.removeItem('aura_pos_register_session');
      }
    } catch (err) {
      console.warn('[POS] Backend register check fallback:', err);
      setCurrentRegister(null);
      setIsRegisterOpen(false);
      localStorage.removeItem('aura_pos_register_session');
    } finally {
      setLoadingRegister(false);
    }
  }, [user, selectedBillerId]);

  useEffect(() => {
    checkRegisterStatus();
  }, [checkRegisterStatus]);

  // Handle Opening Register
  const handleOpenRegisterSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const rawVal = openRegisterCashInHand === '' ? '0' : openRegisterCashInHand;
    const cashVal = parseFloat(rawVal);
    if (isNaN(cashVal) || cashVal < 0) {
      message.error(t('invalid_cash_amount', 'Please enter a valid Cash on Hand amount (>= 0).'));
      return;
    }

    try {
      const payload = {
        cash_in_hand: cashVal,
        user_id: user?.id || 1,
        biller_id: selectedBillerId || 1,
        warehouse_id: selectedWarehouseId || 1,
        note: openRegisterNote || 'Shift opened from Creative POS Terminal',
      };

      const res = await axios.post('/api/admin/pos/register/open', payload);
      if (res.data?.success) {
        message.success(t('register_opened', 'Cash register opened successfully! Welcome to POS Terminal.'));
        const reg = res.data.register || {
          id: res.data.register_id || Date.now(),
          date: new Date().toISOString(),
          user_id: user?.id || 1,
          biller_id: selectedBillerId || 1,
          warehouse_id: selectedWarehouseId || 1,
          cash_in_hand: cashVal,
          status: 'open',
          note: openRegisterNote || '',
        };
        setCurrentRegister(reg);
        setIsRegisterOpen(true);
        localStorage.setItem('aura_pos_register_session', JSON.stringify(reg));
        playPosAudio('success', soundEnabled);
        fetchCatalog();
      } else {
        message.error(res.data?.message || 'Failed to open register');
      }
    } catch (err) {
      message.error(err.response?.data?.message || err.message || 'Failed to open register');
    }
  };

  // Open Shift Close Modal & Fetch Live Summary
  const handleInitiateCloseRegister = async () => {
    if (!posPerms.canCloseRegister) {
      playPosAudio('error', soundEnabled);
      message.warning('អ្នកមិនមានសិទ្ធិបិទ Cash Register ទេ (No permission: Close Cash Register)');
      return;
    }
    setLoadingSummary(true);
    setCloseRegisterModalVisible(true);
    try {
      const regId = currentRegister?.id;
      const res = await axios.get(`/api/admin/pos/register/summary?register_id=${regId || ''}&user_id=${user?.id || 1}`);
      if (res.data?.success) {
        setShiftSummary(res.data.summary);
      }
    } catch (err) {
      const openCash = parseFloat(currentRegister?.cash_in_hand) || 0;
      setShiftSummary({
        register_id: currentRegister?.id || 1,
        opened_at: currentRegister?.date || new Date().toISOString(),
        cash_in_hand: openCash,
        total_bills: 0,
        total_sales: 0,
        cash_sales: 0,
        card_sales: 0,
        khqr_sales: 0,
        expected_cash: openCash,
      });
    } finally {
      setLoadingSummary(false);
    }
  };

  // Submit Shift Close
  const handleConfirmCloseRegister = async (values) => {
    setIsClosingRegister(true);
    try {
      const payload = {
        register_id: currentRegister?.id || null,
        total_cash_submitted: parseFloat(values.total_cash_submitted) || 0,
        total_cc_slips_submitted: 0,
        total_cheques_submitted: 0,
        note: values.note || '',
        closed_by: user?.id || 1,
      };

      const res = await axios.post('/api/admin/pos/register/close', payload);
      if (res.data?.success) {
        message.success(t('register_closed_successfully', 'Shift register successfully closed and reconciled!'));
      }
      localStorage.removeItem('aura_pos_register_session');
      setCurrentRegister(null);
      setIsRegisterOpen(false);
      setCloseRegisterModalVisible(false);
      navigate('/admins');
    } catch (err) {
      localStorage.removeItem('aura_pos_register_session');
      setCurrentRegister(null);
      setIsRegisterOpen(false);
      setCloseRegisterModalVisible(false);
      message.info('Register closed.');
      navigate('/admins');
    } finally {
      setIsClosingRegister(false);
    }
  };

  // Catalog Fetching (Warehouse & Biller scoped matching AURA_v1)
  const fetchCatalog = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const [prodRes, catRes] = await Promise.all([
        axios.get('/api/admin/pos/products', {
          params: {
            warehouse_id: selectedWarehouseId,
            biller_id: selectedBillerId,
            limit: posSettingsData?.pro_limit || 30,
          },
        }),
        axios.get('/api/admin/pos/categories'),
      ]);

      if (prodRes.data?.success && Array.isArray(prodRes.data.products)) {
        setProducts(prodRes.data.products);
      }
      if (prodRes.data?.overselling !== undefined) {
        setAllowOverselling(Number(prodRes.data.overselling) === 1);
      }
      if (catRes.data?.success && Array.isArray(catRes.data.categories)) {
        const cats = [...catRes.data.categories];
        if (!cats.some((c) => c.id === 'all')) {
          cats.unshift({ id: 'all', name: 'All Items' });
        }
        setCategories(cats);
      }
    } catch (err) {
      console.warn('[POS] Failed to fetch catalog from DB:', err);
    } finally {
      setLoadingProducts(false);
    }
  }, [selectedWarehouseId, selectedBillerId, posSettingsData?.pro_limit]);

  useEffect(() => {
    if (isRegisterOpen) {
      fetchCatalog();
    }
  }, [isRegisterOpen, fetchCatalog]);

  // Unified stock tracking rule matching StockLedgerService.shouldTrackQuantity
  const isProductTracked = useCallback((p) => {
    if (!p) return false;
    if (p.tracks_stock !== undefined) return Boolean(p.tracks_stock);
    const pType = String(p.type || p.product_type || 'standard').toLowerCase();
    if (pType === 'service' || pType === 'digital') {
      return Number(p.track_quantity) === 1;
    }
    return p.track_quantity === undefined || p.track_quantity === null
      ? true
      : Number(p.track_quantity) !== 0;
  }, []);

  // Add Item to Cart (with Multi-Unit support & strict Overselling Enforcement)
  const handleAddToCart = (product, targetUnit = null) => {
    const availableUnits = product.unit_prices || product.units || [];
    const selectedUnit = targetUnit || (availableUnits.length > 0 ? availableUnits[0] : null);
    const stepFactor = parseFloat(selectedUnit?.operation_value || 1) || 1;
    const tracksStock = isProductTracked(product);
    const canItemOversell = Boolean(!tracksStock || allowOverselling || product.can_oversell);

    if (tracksStock && !canItemOversell) {
      const availableQty = parseFloat(product.quantity ?? 0);
      if (availableQty <= 0) {
        playPosAudio('error', soundEnabled);
        message.warning(
          `"${product.name}" is out of stock (Qty: ${availableQty}). Overselling is disabled.`
        );
        return false;
      }
      const existingBaseInCart = cart
        .filter((item) => Number(item.product_id || item.id) === Number(product.id))
        .reduce(
          (sum, item) => sum + (parseFloat(item.quantity) || 0) * (parseFloat(item.operation_value) || 1),
          0
        );
      if (existingBaseInCart + stepFactor > availableQty + 0.0001) {
        playPosAudio('error', soundEnabled);
        message.warning(
          `Insufficient stock for "${product.name}". Available: ${availableQty}, In cart: ${existingBaseInCart}.`
        );
        return false;
      }
    }

    playPosAudio('beep', soundEnabled);
    const unitPrice = selectedUnit
      ? parseFloat(selectedUnit.unit_price !== undefined ? selectedUnit.unit_price : selectedUnit.price || product.price || 0)
      : parseFloat(product.price || product.unit_price || 0);
    const unitName = selectedUnit?.unit_name || selectedUnit?.name || product.unit_name || product.unit || 'Unit';
    const unitId = selectedUnit?.unit_id || selectedUnit?.id || product.unit_id || product.unit || 1;
    const unitCode = selectedUnit?.unit_code || selectedUnit?.code || product.unit_code || 'pcs';
    const unitCost = parseFloat(selectedUnit?.unit_cost !== undefined ? selectedUnit.unit_cost : (selectedUnit?.cost || product.cost || 0));
    const unitBarcode = selectedUnit?.product_code || product.code || `PRD-${product.id}`;
    const cartItemId = `${product.id}_u${unitId}`;

    setCart((prev) => {
      const existingIndex = prev.findIndex((item) => (item.cart_item_id || item.id) === cartItemId);
      if (existingIndex > -1) {
        const next = [...prev];
        next[existingIndex] = {
          ...next[existingIndex],
          quantity: next[existingIndex].quantity + 1,
        };
        return next;
      }
      return [
        ...prev,
        {
          id: cartItemId,
          cart_item_id: cartItemId,
          product_id: product.id,
          code: unitBarcode,
          name: product.name,
          unit_price: unitPrice,
          base_price: parseFloat(product.price || unitPrice),
          quantity: 1,
          unit_name: unitName,
          unit_id: unitId,
          unit_code: unitCode,
          units: availableUnits.length > 0 ? availableUnits : [
            {
              id: unitId,
              unit_id: unitId,
              name: unitName,
              unit_name: unitName,
              code: unitCode,
              unit_code: unitCode,
              unit_price: unitPrice,
              price: unitPrice,
              unit_cost: unitCost,
              cost: unitCost,
              product_code: unitBarcode,
            }
          ],
          operation_value: selectedUnit?.operation_value || 1,
          product_type: product.type || 'standard',
          track_quantity: tracksStock ? 1 : 0,
          tracks_stock: tracksStock,
          option_id: product.option_id || null,
          cost: unitCost,
          item_discount: 0,
          item_note: '',
          image_url: product.image_url,
        },
      ];
    });
    return true;
  };

  // Barcode Scan Handler (Supports both product barcodes & Multi-Unit barcodes)
  const handleBarcodeScanSubmit = (scannedCode) => {
    if (!scannedCode || !scannedCode.trim()) return;
    const cleanCode = scannedCode.trim().toLowerCase();

    let matchedProduct = null;
    let matchedUnit = null;

    for (const p of products) {
      // Direct product barcode/code match
      if (
        (p.barcode && p.barcode.toLowerCase() === cleanCode) ||
        (p.code && p.code.toLowerCase() === cleanCode) ||
        (p.name && p.name.toLowerCase() === cleanCode)
      ) {
        matchedProduct = p;
        break;
      }

      // Unit-level barcode match (AURA_v1 Multi-Unit Control)
      const uList = p.unit_prices || p.units || [];
      const foundU = uList.find(
        (u) =>
          (u.product_code && u.product_code.toLowerCase() === cleanCode) ||
          (u.code && u.code.toLowerCase() === cleanCode) ||
          (u.barcode && u.barcode.toLowerCase() === cleanCode)
      );
      if (foundU) {
        matchedProduct = p;
        matchedUnit = foundU;
        break;
      }
    }

    if (matchedProduct) {
      const added = handleAddToCart(matchedProduct, matchedUnit);
      setSearchProductKeyword('');
      if (added) {
        message.success(
          `Added: ${matchedProduct.name}${matchedUnit ? ` [${matchedUnit.unit_name || matchedUnit.name}]` : ''}`
        );
      }
    } else {
      playPosAudio('error', soundEnabled);
      message.warning(`No product found for barcode: "${scannedCode}"`);
    }
  };

  // Cart Operations (Enforces per-user POS permissions & available stock cap when overselling is disabled)
  const updateItemQuantity = (idOrIndex, newQtyOrDelta) => {
    let blockedRemove = false;
    setCart((prev) =>
      prev
        .map((item, idx) => {
          if (item.id === idOrIndex || idx === idOrIndex) {
            const nextQty = Math.max(0, typeof newQtyOrDelta === 'number' ? newQtyOrDelta : (item.quantity || 1) + 1);
            if (nextQty <= 0) {
              if (!posPerms.canCancelItem) {
                blockedRemove = true;
                return item;
              }
              return null;
            }

            // Enforce stock cap when increasing qty and overselling is disabled
            if (nextQty > (item.quantity || 0) && !allowOverselling) {
              const liveProd = products.find((p) => Number(p.id) === Number(item.product_id || item.id));
              const refProd = liveProd || item;
              const tracked = isProductTracked(refProd);
              const canItemOversell = Boolean(!tracked || liveProd?.can_oversell);
              if (tracked && !canItemOversell && liveProd) {
                const avail = parseFloat(liveProd.quantity ?? 0);
                const otherBaseInCart = prev
                  .filter((o, oIdx) => oIdx !== idx && Number(o.product_id || o.id) === Number(liveProd.id))
                  .reduce((s, o) => s + (parseFloat(o.quantity) || 0) * (parseFloat(o.operation_value) || 1), 0);
                const nextBase = nextQty * (parseFloat(item.operation_value) || 1);
                if (avail <= 0 || otherBaseInCart + nextBase > avail + 0.0001) {
                  playPosAudio('error', soundEnabled);
                  message.warning(
                    `Insufficient stock for "${liveProd.name}". Available: ${avail}. Overselling is disabled.`
                  );
                  return item;
                }
              }
            }
            return { ...item, quantity: nextQty };
          }
          return item;
        })
        .filter(Boolean)
    );
    if (blockedRemove) {
      playPosAudio('error', soundEnabled);
      message.warning('អ្នកមិនមានសិទ្ធិ Cancel / លុបផលិតផលចេញពីកន្ត្រកទេ (No permission: Cancel Product)');
    }
  };

  const handleUpdateCartItem = (idOrIndex, updatedFields) => {
    const safeFields = { ...updatedFields };
    const isUnitSwitch = Boolean(updatedFields?.unit_id !== undefined || updatedFields?.product_unit_id !== undefined || updatedFields?.option_id !== undefined);

    if (!posPerms.canProductDiscount && (
      safeFields.discount_val !== undefined ||
      safeFields.item_discount !== undefined ||
      safeFields.discount_type !== undefined
    )) {
      playPosAudio('error', soundEnabled);
      message.warning('អ្នកមិនមានសិទ្ធិបញ្ចុះតម្លៃលើផលិតផលទេ (No permission: Product Item Discount)');
      delete safeFields.discount_val;
      delete safeFields.item_discount;
      delete safeFields.discount_type;
    }

    if (!posPerms.canEditPrice && !isUnitSwitch && safeFields.unit_price !== undefined) {
      playPosAudio('error', soundEnabled);
      message.warning('អ្នកមិនមានសិទ្ធិកែប្រែតម្លៃផលិតផលទេ (No permission: Edit Product Price)');
      delete safeFields.unit_price;
    }

    if (Object.keys(safeFields).length === 0) return;

    setCart((prev) =>
      prev.map((item, idx) => {
        if (item.id === idOrIndex || idx === idOrIndex) {
          return { ...item, ...safeFields };
        }
        return item;
      })
    );
  };

  const removeItemFromCart = (idOrIndex) => {
    if (!posPerms.canCancelItem) {
      playPosAudio('error', soundEnabled);
      message.warning('អ្នកមិនមានសិទ្ធិ Cancel / លុបផលិតផលចេញពីកន្ត្រកទេ (No permission: Cancel Product)');
      return;
    }
    setCart((prev) => prev.filter((item, idx) => item.id !== idOrIndex && idx !== idOrIndex));
  };

  const clearCart = () => {
    setCart([]);
    try {
      localStorage.removeItem('aura_pos_cart');
    } catch (_) {}
    setOrderDiscountValue(0);
    setOrderTaxRate(0);
    setShippingFee(0);
  };

  // User-initiated Void / Clear Cart button & F8 shortcut (enforces pos-void permission)
  const handleUserVoidCart = () => {
    if (!posPerms.canVoidCart) {
      playPosAudio('error', soundEnabled);
      message.warning('អ្នកមិនមានសិទ្ធិ Void / លុបវិក្កយបត្រទាំងមូលទេ (No permission: Void Bill)');
      return;
    }
    clearCart();
  };

  // Totals Calculations: Gross Subtotal, Product Discounts, Order Discounts, Taxes, Grand Total
  const grossSubtotal = useMemo(() => {
    return cart.reduce((acc, item) => {
      const price = parseFloat(item.unit_price || 0);
      const qty = parseFloat(item.quantity || 1);
      return acc + (price * qty);
    }, 0);
  }, [cart]);

  const productDiscountTotal = useMemo(() => {
    return cart.reduce((acc, item) => {
      const price = parseFloat(item.unit_price || 0);
      const qty = parseFloat(item.quantity || 1);
      const isPercent = item.discount_type === 'percent';
      const val = parseFloat(item.discount_val !== undefined ? item.discount_val : (item.item_discount || 0)) || 0;
      const unitDiscount = isPercent
        ? (price * Math.min(100, Math.max(0, val))) / 100
        : Math.min(price, Math.max(0, val));
      return acc + (unitDiscount * qty);
    }, 0);
  }, [cart]);

  const cartSubtotal = useMemo(() => {
    return Math.max(0, grossSubtotal - productDiscountTotal);
  }, [grossSubtotal, productDiscountTotal]);

  const orderDiscountAmount = useMemo(() => {
    const isPercent = orderDiscountType === 'percent' || orderDiscountType === 'percentage';
    if (isPercent) {
      return (cartSubtotal * Math.min(100, Math.max(0, parseFloat(orderDiscountValue) || 0))) / 100;
    }
    return Math.min(cartSubtotal, Math.max(0, parseFloat(orderDiscountValue) || 0));
  }, [cartSubtotal, orderDiscountType, orderDiscountValue]);

  const totalDiscount = useMemo(() => {
    return productDiscountTotal + orderDiscountAmount;
  }, [productDiscountTotal, orderDiscountAmount]);

  const taxAmount = useMemo(() => {
    return ((cartSubtotal - orderDiscountAmount) * orderTaxRate) / 100;
  }, [cartSubtotal, orderDiscountAmount, orderTaxRate]);

  const grandTotalUSD = useMemo(() => {
    const total = cartSubtotal - orderDiscountAmount + taxAmount + (parseFloat(shippingFee) || 0);
    return Math.max(0, total);
  }, [cartSubtotal, orderDiscountAmount, taxAmount, shippingFee]);

  // Synchronize Live Cart state for Customer Pole Display (View Bill Screen)
  useEffect(() => {
    const displayPayload = {
      items: cart,
      customer_name: selectedCustomerName,
      table_name: currentTable,
      grossSubtotal,
      productDiscountTotal,
      orderDiscountAmount,
      totalDiscount,
      taxAmount,
      shippingFee,
      grandTotalUSD,
      grandTotalKHR: Math.round(grandTotalUSD * (posSettingsData?.exchange_rate || KHR_EXCHANGE_RATE)),
      timestamp: Date.now(),
    };
    try {
      localStorage.setItem('aura_pos_customer_display', JSON.stringify(displayPayload));
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        const bc = new BroadcastChannel('aura_pos_cart');
        bc.postMessage(displayPayload);
        bc.close();
      }
    } catch (_) {}
  }, [
    cart,
    selectedCustomerName,
    currentTable,
    grossSubtotal,
    productDiscountTotal,
    orderDiscountAmount,
    totalDiscount,
    taxAmount,
    shippingFee,
    grandTotalUSD,
    posSettingsData?.exchange_rate,
  ]);

  // Save Order to Table & Kitchen OR Hold Walk-in Order
  const handleHoldOrder = async () => {
    if (!posPerms.canHold) {
      playPosAudio('error', soundEnabled);
      message.warning('អ្នកមិនមានសិទ្ធិ Hold / រក្សាទុកវិក្កយបត្រទេ (No permission: Hold Bill)');
      return;
    }
    if (cart.length === 0) {
      message.warning('Cart is empty, nothing to save or hold.');
      return;
    }

    const isDineInTable = Boolean(selectedTableId || (currentTable && currentTable !== 'Takeaway / Walk-in'));

    // Persist to backend for Kitchen Display System (KDS) & Restaurant Table Status
    try {
      await axios.post('/api/admin/pos/suspend', {
        customer_id: selectedCustomerId,
        customer: selectedCustomerName,
        table_id: selectedTableId,
        table_name: currentTable,
        sub_bill_name: activeSubBillName,
        suspended_bill_id: activeSubBillId || activeTableOrder?.suspended_bill_id || null,
        suspend_note: activeSubBillName ? `${currentTable} (${activeSubBillName})` : currentTable,
        items: cart,
        total: grandTotalUSD,
        biller_id: selectedBillerId,
        warehouse_id: selectedWarehouseId,
        user_id: user?.id || 1,
      });
      await fetchPosTables();
    } catch (err) {
      if (isDineInTable) {
        message.error(err.response?.data?.message || 'Failed to save order to table');
        return;
      }
    }

    if (isDineInTable) {
      const savedTableName = currentTable;
      clearCart();
      resetTableSelectionState();
      playPosAudio('success', soundEnabled);
      message.success(`Saved to ${savedTableName} & dispatched to Kitchen`);
      return;
    }

    const newHold = {
      id: Date.now(),
      reference: `HOLD-${new Date().toLocaleTimeString('en-GB')}`,
      date: new Date().toISOString(),
      customer_id: selectedCustomerId,
      customer_name: selectedCustomerName,
      table: currentTable,
      table_name: currentTable,
      cart: [...cart],
      total: grandTotalUSD,
      orderDiscountValue,
      orderDiscountType,
      orderTaxRate,
      shippingFee,
    };

    const nextHolds = [newHold, ...heldOrders];
    setHeldOrders(nextHolds);
    localStorage.setItem('aura_pos_held_orders', JSON.stringify(nextHolds));

    clearCart();
    resetTableSelectionState();
    playPosAudio('success', soundEnabled);
    message.success(`Walk-in sale placed on hold (#${newHold.reference})`);
  };

  const resumeHeldOrder = (holdId) => {
    const found = heldOrders.find((h) => h.id === holdId);
    if (!found) return;

    if (cart.length > 0) {
      const confirmSwap = window.confirm('Current cart will be replaced with this held order. Proceed?');
      if (!confirmSwap) return;
    }

    setCart(found.cart || []);
    const fallbackCustId = customers[0]?.id || 2;
    const matchedHeldCust = customers.some((c) => Number(c.id) === Number(found.customer_id))
      ? found.customer_id
      : fallbackCustId;
    setSelectedCustomerId(matchedHeldCust);
    setSelectedCustomerName(found.customer_name || 'General Customer');
    setCurrentTable(found.table || 'Takeaway / Walk-in');
    setSelectedTableId(found.table_id || null);
    setActiveSubBillId(found.suspended_bill_id || null);
    setActiveSubBillName(null);
    setOrderDiscountValue(found.orderDiscountValue || 0);
    setOrderDiscountType(found.orderDiscountType || 'fixed');
    setOrderTaxRate(found.orderTaxRate || 0);
    setShippingFee(found.shippingFee || 0);

    const remaining = heldOrders.filter((h) => h.id !== holdId);
    setHeldOrders(remaining);
    localStorage.setItem('aura_pos_held_orders', JSON.stringify(remaining));
    message.success(`Held order resumed: ${found.reference}`);
  };

  // Print Bill (Pre-check table receipt)
  const handlePrintBill = () => {
    if (cart.length === 0) {
      message.warning('Cannot print bill: Cart is empty');
      return;
    }

    const currentBiller = billers.find((b) => b.id === selectedBillerId);
    const currentWh = warehouses.find((w) => w.id === selectedWarehouseId);

    const billInvoice = {
      isBillPreview: true,
      reference_no: `BILL-${Date.now().toString().slice(-6)}`,
      date: new Date().toISOString(),
      customer_name: selectedCustomerName,
      customer: selectedCustomerName,
      biller_id: selectedBillerId,
      biller_name: currentBiller?.name || currentBiller?.company || posSettingsData.default_biller || 'SBC Solutions',
      biller_company: currentBiller?.company || currentBiller?.name || 'AURA Supply Co., Ltd.',
      biller_name_kh: currentBiller?.name_kh || '',
      biller_company_kh: currentBiller?.company_kh || '',
      biller_address: currentBiller?.address || 'Phnom Penh, Cambodia',
      biller_address_kh: currentBiller?.address_kh || '',
      biller_phone: currentBiller?.phone || '012 345 678',
      biller_email: currentBiller?.email || '',
      biller_vat_no: currentBiller?.vat_no || '',
      biller_color: currentBiller?.theme_color || '#2F6FED',
      biller_logo: currentBiller?.logo_url || currentBiller?.logo || '',
      warehouse_name: currentWh?.name || currentWarehouse,
      items: cart,
      subtotal: cartSubtotal,
      discount_amount: totalDiscount,
      tax_amount: taxAmount,
      shipping_amount: shippingFee,
      grand_total: grandTotalUSD,
      paid: 0,
      tendered_usd: 0,
      tendered_khr: 0,
      change_usd: 0,
    };

    setCompletedInvoice(billInvoice);
    setReceiptModalVisible(true);
  };

  // Validate cart stock before opening checkout modal or finalizing payment when overselling is disabled
  const validateCartStockForCheckout = useCallback(() => {
    if (allowOverselling) return true;
    const requestedByProd = new Map();
    for (const line of cart) {
      const pid = Number(line.product_id || line.id);
      const liveProd = products.find((p) => Number(p.id) === pid);
      const refProd = liveProd || line;
      if (isProductTracked(refProd) && !liveProd?.can_oversell && liveProd) {
        const baseAdd = (parseFloat(line.quantity) || 1) * (parseFloat(line.operation_value) || 1);
        requestedByProd.set(pid, {
          prod: liveProd,
          qty: (requestedByProd.get(pid)?.qty || 0) + baseAdd,
        });
      }
    }
    for (const { prod, qty } of requestedByProd.values()) {
      const avail = parseFloat(prod.quantity ?? 0);
      if (avail <= 0 || qty > avail + 0.0001) {
        playPosAudio('error', soundEnabled);
        message.error(
          `Cannot checkout "${prod.name}": Available stock is ${avail}, requested ${qty}. Overselling is disabled.`
        );
        return false;
      }
    }
    return true;
  }, [allowOverselling, cart, products, isProductTracked, soundEnabled]);

  const handleOpenCheckout = useCallback(() => {
    if (cart.length === 0) return;
    if (!validateCartStockForCheckout()) return;
    setCheckoutModalVisible(true);
  }, [cart.length, validateCartStockForCheckout]);

  // Finalize Checkout & Create Sale (Matching cyspharma / AURA_v1 Finalize Sale)
  const handleFinalizePayment = async (checkoutData) => {
    if (!validateCartStockForCheckout()) return;

    setIsSubmittingSale(true);
    try {
      const totalPaidSum =
        checkoutData.payments && checkoutData.payments.length > 0
          ? checkoutData.payments.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0)
          : checkoutData.tenderedUSD || grandTotalUSD;

      const currentBiller = billers.find((b) => b.id === selectedBillerId);
      const currentWh = warehouses.find((w) => w.id === selectedWarehouseId);

      const payload = {
        customer_id: selectedCustomerId,
        customer_name: selectedCustomerName,
        biller_id: selectedBillerId || 1,
        warehouse_id: selectedWarehouseId || 1,
        items: cart,
        subtotal: grossSubtotal,
        product_discount: productDiscountTotal,
        order_discount: orderDiscountAmount,
        order_discount_id: orderDiscountType === 'percent' ? `${orderDiscountValue}%` : `$${orderDiscountValue}`,
        total_discount: totalDiscount,
        discount_amount: totalDiscount,
        tax_amount: taxAmount,
        shipping_amount: shippingFee,
        grand_total: grandTotalUSD,
        paid_amount: totalPaidSum,
        paid_by: checkoutData.paymentMethod || 'Cash',
        tendered_usd: checkoutData.tenderedUSD,
        tendered_khr: checkoutData.tenderedKHR,
        change_usd: checkoutData.changeUSD,
        change_khr: checkoutData.changeKHR,
        payments: checkoutData.payments,
        sale_note: checkoutData.sale_note || '',
        staff_note: checkoutData.staff_note || '',
        payment_note: checkoutData.paymentNote || '',
        member_card_no: checkoutData.memberCardNo || '',
        cheque_no: checkoutData.chequeNo || '',
        cc_no: checkoutData.ccNo || '',
        cc_holder: checkoutData.ccHolder || '',
        cc_type: checkoutData.ccType || '',
        table_name: currentTable,
        table_id: selectedTableId,
        sub_bill_name: activeSubBillName,
        suspend_note: activeSubBillName ? `${currentTable} (${activeSubBillName})` : currentTable,
        suspended_bill_id: activeSubBillId || activeTableOrder?.suspended_bill_id || null,
        user_id: user?.id || 1,
      };

      const res = await axios.post('/api/admin/pos/sales/checkout', payload);
      const baseInvoice = res.data?.invoice || {
        reference_no: res.data?.reference_no || `POS-${Date.now().toString().slice(-6)}`,
        date: new Date().toISOString(),
        customer_name: selectedCustomerName,
        customer: selectedCustomerName,
        table_name: currentTable,
        items: cart,
        subtotal: cartSubtotal,
        discount_amount: totalDiscount,
        tax_amount: taxAmount,
        shipping_amount: shippingFee,
        grand_total: grandTotalUSD,
        paid: totalPaidSum,
        paid_amount: totalPaidSum,
        tendered_usd: checkoutData.tenderedUSD,
        tendered_khr: checkoutData.tenderedKHR,
        change_usd: checkoutData.changeUSD,
        change_khr: checkoutData.changeKHR,
        paid_by: checkoutData.paymentMethod,
        payments: checkoutData.payments,
      };

      const invoiceData = {
        ...baseInvoice,
        biller_id: selectedBillerId,
        biller_name: currentBiller?.name || currentBiller?.company || baseInvoice.biller_name || 'AURA Supply',
        biller_company: currentBiller?.company || currentBiller?.name || baseInvoice.biller_company || 'AURA Supply Co., Ltd.',
        biller_name_kh: currentBiller?.name_kh || baseInvoice.biller_name_kh || '',
        biller_company_kh: currentBiller?.company_kh || baseInvoice.biller_company_kh || '',
        biller_address: currentBiller?.address || baseInvoice.biller_address || 'Phnom Penh, Cambodia',
        biller_address_kh: currentBiller?.address_kh || baseInvoice.biller_address_kh || '',
        biller_phone: currentBiller?.phone || baseInvoice.biller_phone || '012 345 678',
        biller_email: currentBiller?.email || baseInvoice.biller_email || '',
        biller_vat_no: currentBiller?.vat_no || baseInvoice.biller_vat_no || '',
        biller_color: currentBiller?.theme_color || baseInvoice.biller_color || '#2F6FED',
        biller_logo: currentBiller?.logo_url || currentBiller?.logo || baseInvoice.biller_logo || '',
        warehouse_name: currentWh?.name || currentWarehouse,
      };

      setCompletedInvoice(invoiceData);
      setCheckoutModalVisible(false);
      setReceiptModalVisible(true);
      
      // Capture items before clearing cart for optimistic stock decrement
      const completedCart = [...cart];
      clearCart();
      setSelectedTableId(null);
      setCurrentTable('Takeaway / Walk-in');
      setActiveTableOrder(null);
      setActiveSubBillName(null);
      setActiveSubBillId(null);
      fetchPosTables();
      playPosAudio('success', soundEnabled);
      message.success('Sale completed successfully!');

      // 1. Optimistically decrement stock quantities on screen for tracked products only
      //    (allow negative stock when overselling is enabled — NEVER clamp to 0; skip untracked pure services)
      if (completedCart.length > 0) {
        setProducts((prev) =>
          prev.map((p) => {
            if (!isProductTracked(p)) return p;
            const matchingLines = completedCart.filter(
              (c) => Number(c.id) === Number(p.id) || Number(c.product_id) === Number(p.id)
            );
            if (matchingLines.length > 0) {
              const totalDeducted = matchingLines.reduce(
                (acc, c) => acc + (parseFloat(c.quantity) || 1) * (parseFloat(c.operation_value) || 1),
                0
              );
              const nextQty = Number(((parseFloat(p.quantity) || 0) - totalDeducted).toFixed(4));
              return {
                ...p,
                quantity: nextQty,
              };
            }
            return p;
          })
        );
      }

      // 2. Re-fetch fresh catalog from server to ensure 100% sync with database triggers
      fetchCatalog();
    } catch (err) {
      message.error(err.response?.data?.message || err.message || 'Checkout failed');
    } finally {
      setIsSubmittingSale(false);
    }
  };

  // Fullscreen Toggle
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
        setIsFullscreen(false);
      }
    }
  };

  // Keyboard Shortcuts Listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      const target = e.target;
      const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;

      if (e.key === 'F1') {
        e.preventDefault();
        setShortcutsModalVisible((prev) => !prev);
      } else if (e.key === 'F2') {
        e.preventDefault();
        setQuickAddCustomerVisible(true);
      } else if (e.key === 'F3') {
        e.preventDefault();
        if (posProfile.hasSpaces) {
          setLeftWorkspaceMode((prev) => (prev === 'tables' ? 'catalog' : 'tables'));
        }
      } else if (e.key === 'F4' || (e.code === 'Space' && !isInput)) {
        e.preventDefault();
        if (cart.length > 0 && posPerms.canCheckout) handleOpenCheckout();
      } else if (e.key === 'F6') {
        e.preventDefault();
        if (posPerms.canPrintBill) handlePrintBill();
        else message.warning('អ្នកមិនមានសិទ្ធិព្រីនវិក្កយបត្រមុនគិតលុយទេ (No permission: Print Bill)');
      } else if (e.key === 'F7') {
        e.preventDefault();
        handleHoldOrder();
      } else if (e.key === 'F8') {
        e.preventDefault();
        if (!posPerms.canVoidCart) {
          playPosAudio('error', soundEnabled);
          message.warning('អ្នកមិនមានសិទ្ធិ Void / លុបវិក្កយបត្រទាំងមូលទេ (No permission: Void Bill)');
        } else if (cart.length > 0 && window.confirm('Clear all items in cart?')) {
          handleUserVoidCart();
        }
      } else if (e.key === 'F9') {
        e.preventDefault();
        if (posPerms.canPosSettings) navigate('/admins/pos/settings');
        else message.warning('អ្នកមិនមានសិទ្ធិចូល POS Settings ទេ');
      } else if (e.key === 'F10') {
        e.preventDefault();
        setCalculatorModalVisible((prev) => !prev);
      } else if (!isInput && e.key === 'Enter') {
        if (cart.length > 0 && !checkoutModalVisible) {
          e.preventDefault();
          handleOpenCheckout();
        }
      } else if (e.key === 'Escape') {
        setCheckoutModalVisible(false);
        setReceiptModalVisible(false);
        setCloseRegisterModalVisible(false);
        setRegisterDetailsVisible(false);
        setTodaySaleModalVisible(false);
        setListRegistersModalVisible(false);
        setSalesHistoryModalVisible(false);
        setMemberCardModalVisible(false);
        setCouponModalVisible(false);
        setCustomerStockModalVisible(false);
        setPrintersModalVisible(false);
        setAddExpenseModalVisible(false);
        setShortcutsModalVisible(false);
        setCalculatorModalVisible(false);
        setEditItemModalVisible(false);
        setItemCommentModalVisible(false);
        setOrderDiscountModalVisible(false);
        setOrderTaxModalVisible(false);
        setDeliveryFeeModalVisible(false);
        setQuickAddCustomerVisible(false);
        setViewCustomerModalVisible(false);
        setManualAddProductModalVisible(false);
      } else if (!isInput && e.key.length === 1 && searchInputRef.current) {
        searchInputRef.current.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cart, grandTotalUSD, posProfile.hasSpaces, handleOpenCheckout]);

  // Loading Screen for Initial Gatekeeper Check
  if (loadingRegister) {
    return (
      <ConfigProvider theme={posAntdTheme}>
        <div
          style={{
            width: '100vw',
            height: '100vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#f8fafc',
            color: '#0f172a',
            gap: 16,
          }}
        >
          <Spin size="large" />
          <span style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
            Loading POS Cash Register session...
          </span>
        </div>
      </ConfigProvider>
    );
  }

  // =========================================================================
  // STRICT GATEKEEPER VIEW: If no register is open, render Cash on Hand View
  // =========================================================================
  if (!isRegisterOpen) {
    return (
      <ConfigProvider theme={posAntdTheme}>
        <PosOpenRegisterView
          user={user}
          openRegisterCashInHand={openRegisterCashInHand}
          setOpenRegisterCashInHand={setOpenRegisterCashInHand}
          openRegisterNote={openRegisterNote}
          setOpenRegisterNote={setOpenRegisterNote}
          handleOpenRegisterSubmit={handleOpenRegisterSubmit}
          khrExchangeRate={posSettingsData.exchange_rate || KHR_EXCHANGE_RATE}
          billerName={billers.find((b) => b.id === selectedBillerId)?.name || user?.biller_name || 'Main Store'}
          warehouseName={warehouses.find((w) => w.id === selectedWarehouseId)?.name || currentWarehouse}
          onExit={() => navigate('/admins')}
          themeMode="light"
          isDark={false}
          adminTheme={adminTheme}
          t={t}
        />
      </ConfigProvider>
    );
  }

  // =========================================================================
  // CREATIVE POS TERMINAL MAIN VIEW (Strictly Clean Website Default Theme)
  // =========================================================================
  return (
    <ConfigProvider theme={posAntdTheme}>
      <div
        className="pos-terminal-root pos-standalone-viewport light theme-light"
        data-mode="light"
        data-theme="default"
        style={{
          width: '100%',
          height: '100dvh',
          maxWidth: '100vw',
          maxHeight: '100dvh',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)',
          color: '#0f172a',
          fontSize: 'clamp(12px, 1vw, 14px)',
          fontFamily: '"Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif',
        }}
      >
        {/* 1. PROFESSIONAL POS TOP HEADER (Controlled by Theme Settings) */}
        <PosHeader
          user={user}
          currentRegister={currentRegister}
          currentTime={currentTime}
          isFullscreen={isFullscreen}
          toggleFullscreen={toggleFullscreen}
          soundEnabled={soundEnabled}
          setSoundEnabled={setSoundEnabled}
          currentWarehouse={currentWarehouse}
          setCurrentWarehouse={setCurrentWarehouse}
          billers={billers}
          selectedBillerId={selectedBillerId}
          onSelectBiller={handleSelectBiller}
          warehouses={warehouses}
          selectedWarehouseId={selectedWarehouseId}
          onSelectWarehouse={handleSelectWarehouse}
          isSuperAdmin={isSuperAdmin}
          posPerms={posPerms}
          onOpenPosSettings={() => {
            if (!posPerms.canPosSettings) {
              message.warning('អ្នកមិនមានសិទ្ធិចូល POS Settings ទេ');
              return;
            }
            navigate('/admins/pos/settings');
          }}
          onOpenShortcuts={() => setShortcutsModalVisible(true)}
          onOpenCalculator={() => setCalculatorModalVisible(true)}
          onOpenExpense={() => {
            if (!posPerms.canAddExpense) {
              message.warning('អ្នកមិនមានសិទ្ធិបន្ថែមចំណាយក្នុង POS ទេ');
              return;
            }
            setAddExpenseModalVisible(true);
          }}
          onOpenTodaySale={() => {
            if (!posPerms.canViewTodaySales) {
              message.warning('អ្នកមិនមានសិទ្ធិមើលរបាយការណ៍លក់ប្រចាំថ្ងៃទេ');
              return;
            }
            setTodaySaleModalVisible(true);
          }}
          onOpenTodayProfit={() => {
            if (!posPerms.canViewProfit) {
              message.warning('អ្នកមិនមានសិទ្ធិមើលប្រាក់ចំណេញទេ');
              return;
            }
            setTodaySaleModalVisible(true);
          }}
          onOpenListRegisters={() => setListRegistersModalVisible(true)}
          onOpenRegisterDetails={() => setRegisterDetailsVisible(true)}
          onOpenSalesHistory={() => setSalesHistoryModalVisible(true)}
          onOpenMemberCards={() => setMemberCardModalVisible(true)}
          onOpenCoupons={() => setCouponModalVisible(true)}
          onOpenCustomerStocks={() => setCustomerStockModalVisible(true)}
          onOpenPrinters={() => setPrintersModalVisible(true)}
          onOpenKitchen={() => navigate('/admins/pos/kitchen')}
          onInitiateCloseRegister={handleInitiateCloseRegister}
          onExit={() => navigate('/admins')}
          onOpenTablePlan={() => {
            setLeftWorkspaceMode((prev) => (prev === 'tables' ? 'catalog' : 'tables'));
          }}
          leftWorkspaceMode={leftWorkspaceMode}
          occupiedTablesCount={occupiedTablesCount}
          posType={posProfile.effectiveMode}
          posProfile={posProfile}
          currentTable={currentTable}
          currentTableId={selectedTableId}
          viewportWidth={viewportWidth}
          isPhone={isPhone}
          isTablet={isTablet}
          themeMode={themeMode}
          isDark={isDark}
          adminTheme={adminTheme}
          toggleThemeMode={toggleThemeMode}
          customSettings={customSettings}
          t={t}
        />

        {/* 2. MAIN POS WORKSPACE: ITEM DISPLAY (LEFT) & ORDER DISPLAY (RIGHT) */}
        <div
          style={{
            flex: 1,
            display: 'flex',
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          {/* LEFT: MENU CATALOG / EMBEDDED FLOOR PLAN & ACTIVE TABLE BAR */}
          <div
            style={{
              flex: 1,
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              minWidth: 0,
            }}
          >
            {posProfile.hasSpaces && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: isPhone ? 6 : 8,
                  padding: isPhone ? '6px 10px' : '7px 14px',
                  background: '#ffffff',
                  borderBottom: '1px solid #e2e8f0',
                  flexShrink: 0,
                  minWidth: 0,
                }}
              >
                {/* Segmented Workspace Toggle: Menu <-> Tables Floor Plan */}
                <div
                  style={{
                    display: 'inline-flex',
                    padding: 3,
                    background: '#f1f5f9',
                    borderRadius: 10,
                    gap: 2,
                    flexShrink: 0,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setLeftWorkspaceMode('catalog')}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: isPhone ? '4px 8px' : '5px 11px',
                      borderRadius: 8,
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: isPhone ? 11.5 : 12,
                      fontWeight: 800,
                      background: leftWorkspaceMode === 'catalog' ? '#ffffff' : 'transparent',
                      color: leftWorkspaceMode === 'catalog' ? '#2F6FED' : '#64748b',
                      boxShadow: leftWorkspaceMode === 'catalog' ? '0 1px 3px rgba(15,23,42,0.08)' : 'none',
                    }}
                  >
                    <ShopOutlined />
                    <span>Menu</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLeftWorkspaceMode('tables')}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: isPhone ? '4px 8px' : '5px 11px',
                      borderRadius: 8,
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: isPhone ? 11.5 : 12,
                      fontWeight: 800,
                      background: leftWorkspaceMode === 'tables' ? '#ffffff' : 'transparent',
                      color: leftWorkspaceMode === 'tables' ? '#d97706' : '#475569',
                      boxShadow: leftWorkspaceMode === 'tables' ? '0 1px 3px rgba(15,23,42,0.08)' : 'none',
                    }}
                  >
                    <CoffeeOutlined />
                    <span>{isPhone ? `(${scopedTablesList.length})` : `Tables (${scopedTablesList.length})`}</span>
                    {occupiedTablesCount > 0 && (
                      <span
                        style={{
                          background: '#ef4444',
                          color: '#ffffff',
                          fontSize: 10,
                          fontWeight: 800,
                          padding: '0 5px',
                          borderRadius: 10,
                          lineHeight: '15px',
                        }}
                      >
                        {occupiedTablesCount}
                      </span>
                    )}
                  </button>
                </div>

                <div style={{ width: 1, height: 22, background: '#e2e8f0', flexShrink: 0 }} />

                {/* 1-Tap Quick-Table Switch Strip */}
                <div
                  className="pos-no-scrollbar"
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    overflowX: 'auto',
                    scrollbarWidth: 'none',
                    msOverflowStyle: 'none',
                    paddingBottom: 1,
                    minWidth: 0,
                  }}
                >
                  <button
                    type="button"
                    onClick={handleClearActiveTable}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 20,
                      fontSize: 11.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      border: `1.5px solid ${!selectedTableId && currentTable === 'Takeaway / Walk-in' ? '#2F6FED' : '#e2e8f0'}`,
                      background: !selectedTableId && currentTable === 'Takeaway / Walk-in' ? '#eff6ff' : '#ffffff',
                      color: !selectedTableId && currentTable === 'Takeaway / Walk-in' ? '#1d4ed8' : '#475569',
                    }}
                  >
                    🚶 Walk-in
                  </button>

                  {[
                    ...scopedTablesList.filter((item) => item.is_occupied || item.id === selectedTableId),
                    ...scopedTablesList.filter((item) => !item.is_occupied && item.id !== selectedTableId).slice(0, 4),
                  ].map((tbl) => {
                    const isAct = selectedTableId === tbl.id || currentTable === tbl.name;
                    const dot = tbl.is_occupied ? (tbl.is_shared ? '🟣' : '🔴') : tbl.is_booked ? '🟡' : '🟢';
                    return (
                      <button
                        key={tbl.id}
                        type="button"
                        onClick={() => handleSelectTableFromPicker(tbl.name)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: 20,
                          fontSize: 11.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          border: `1.5px solid ${
                            isAct
                              ? '#2F6FED'
                              : tbl.is_occupied
                              ? '#fecaca'
                              : '#e2e8f0'
                          }`,
                          background: isAct
                            ? '#eff6ff'
                            : tbl.is_occupied
                            ? '#fef2f2'
                            : '#f8fafc',
                          color: isAct
                            ? '#1d4ed8'
                            : tbl.is_occupied
                            ? '#b91c1c'
                            : '#334155',
                        }}
                      >
                        <span style={{ fontSize: 9 }}>{dot}</span>
                        <span>{tbl.name}</span>
                        {tbl.is_occupied && Number(tbl.bill_total) > 0 && (
                          <span style={{ fontWeight: 900 }}>
                            ${Number(tbl.bill_total).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
              {posProfile.hasSpaces && leftWorkspaceMode === 'tables' ? (
                <PosFloorPlanBoard
                  embedded={true}
                  visible={leftWorkspaceMode === 'tables'}
                  tables={tablesList}
                  floors={floorsList}
                  onTablesChanged={fetchPosTables}
                  currentTable={currentTable}
                  currentTableId={selectedTableId}
                  activeSubBillId={activeSubBillId}
                  onSelectTable={(tbl, sub) => {
                    handleSelectTable(tbl, sub);
                    setLeftWorkspaceMode('catalog');
                  }}
                  onLoadTableOrder={(tbl, sub) => {
                    handleLoadTableOrder(tbl, sub);
                    setLeftWorkspaceMode('catalog');
                  }}
                  onCheckoutTable={handleCheckoutTable}
                  onStartNewSubBill={(tbl, name) => {
                    handleStartNewSubBill(tbl, name);
                    setLeftWorkspaceMode('catalog');
                  }}
                  onSwitchToMenu={() => setLeftWorkspaceMode('catalog')}
                  activeBillerColor={billers.find((b) => b.id === selectedBillerId)?.theme_color || adminTheme?.colorPrimary || '#2F6FED'}
                  activeBillerSlug={posProfile.billerSlug}
                  activeBillerName={posProfile.billerName || billers.find((b) => b.id === selectedBillerId)?.name || ''}
                  onStoreEmenuEnabled={handleStoreEmenuEnabled}
                  posProfile={posProfile}
                  khrExchangeRate={posSettingsData.exchange_rate || KHR_EXCHANGE_RATE}
                  isPhone={isPhone}
                  isTablet={isTablet}
                  bottomClearancePx={!isDesktop ? 84 : 0}
                  t={t}
                />
              ) : (
                <PosCatalog
                  products={products}
                  categories={categories}
                  selectedCategory={selectedCategory}
                  setSelectedCategory={setSelectedCategory}
                  searchProductKeyword={searchProductKeyword}
                  setSearchProductKeyword={setSearchProductKeyword}
                  searchInputRef={searchInputRef}
                  onBarcodeScanSubmit={handleBarcodeScanSubmit}
                  onAddToCart={handleAddToCart}
                  loadingProducts={loadingProducts}
                  onOpenManualAddProduct={() => setManualAddProductModalVisible(true)}
                  catalogViewMode={catalogViewMode}
                  setCatalogViewMode={setCatalogViewMode}
                  khrExchangeRate={posSettingsData.exchange_rate || KHR_EXCHANGE_RATE}
                  allowOverselling={allowOverselling}
                  isPhone={isPhone}
                  isTablet={isTablet}
                  bottomClearancePx={!isDesktop ? 84 : 0}
                  themeMode={themeMode}
                  isDark={isDark}
                  adminTheme={adminTheme}
                  customSettings={customSettings}
                  t={t}
                />
              )}
            </div>
          </div>

          {/* RIGHT: ORDER DISPLAY AREA (CART, TOTALS, AND CHECKOUT) - FLUID SPLIT */}
          {isDesktop && (
            <div
              style={{
                width: viewportWidth < 1200 ? '40%' : '37%',
                minWidth: viewportWidth < 1200 ? 330 : 410,
                maxWidth: viewportWidth < 1200 ? 430 : 560,
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                borderLeft: '1px solid rgba(226, 232, 240, 0.85)',
                background: '#ffffff',
                boxShadow: '-4px 0 24px rgba(15, 23, 42, 0.03)',
                zIndex: 10,
              }}
            >
              <PosCart
              cart={cart}
              posPerms={posPerms}
              updateItemQuantity={updateItemQuantity}
              onUpdateCartItem={handleUpdateCartItem}
              removeItemFromCart={removeItemFromCart}
              clearCart={handleUserVoidCart}
              selectedCustomerId={selectedCustomerId}
              setSelectedCustomerId={setSelectedCustomerId}
              customers={customers}
              onOpenQuickAddCustomer={() => setQuickAddCustomerVisible(true)}
              onOpenViewCustomer={() => setViewCustomerModalVisible(true)}
              currentTable={currentTable}
              setCurrentTable={setCurrentTable}
              selectedTableId={selectedTableId}
              onSelectTableFromPicker={handleSelectTableFromPicker}
              onClearActiveTable={handleClearActiveTable}
              activeSubBillName={activeSubBillName}
              setActiveSubBillName={setActiveSubBillName}
              activeSubBillId={activeSubBillId}
              posProfile={posProfile}
              onStoreEmenuEnabled={handleStoreEmenuEnabled}
              onOpenTablePlan={
                posProfile.hasSpaces
                  ? () => setLeftWorkspaceMode((p) => (p === 'tables' ? 'catalog' : 'tables'))
                  : null
              }
              tablesList={scopedTablesList}
              heldOrders={heldOrders}
              resumeHeldOrder={resumeHeldOrder}
              onHoldOrder={handleHoldOrder}
              onPrintBill={() => {
                if (!posPerms.canPrintBill) {
                  playPosAudio('error', soundEnabled);
                  message.warning('អ្នកមិនមានសិទ្ធិព្រីនវិក្កយបត្រមុនគិតលុយទេ (No permission: Print Bill)');
                  return;
                }
                handlePrintBill();
              }}
              onOpenCheckout={() => {
                if (!posPerms.canCheckout) {
                  playPosAudio('error', soundEnabled);
                  message.warning('អ្នកមិនមានសិទ្ធិ Checkout លក់ក្នុង POS ទេ (No permission: Complete Checkout)');
                  return;
                }
                handleOpenCheckout();
              }}
              onEditItem={(item) => {
                setEditingItem(item);
                setEditItemModalVisible(true);
              }}
              onCommentItem={(item) => {
                setCommentingItem(item);
                setItemCommentModalVisible(true);
              }}
              onOpenOrderDiscount={() => {
                if (!posPerms.canOrderDiscount) {
                  playPosAudio('error', soundEnabled);
                  message.warning('អ្នកមិនមានសិទ្ធិបញ្ចុះតម្លៃលើវិក្កយបត្រសរុបទេ (No permission: Order Discount)');
                  return;
                }
                setOrderDiscountModalVisible(true);
              }}
              onOpenOrderTax={() => {
                if (!posPerms.canOrderTax) {
                  playPosAudio('error', soundEnabled);
                  message.warning('អ្នកមិនមានសិទ្ធិកែប្រែពន្ធលើវិក្កយបត្រទេ (No permission: Order Tax)');
                  return;
                }
                setOrderTaxModalVisible(true);
              }}
              onOpenDeliveryFee={() => {
                if (!posPerms.canShipping) {
                  playPosAudio('error', soundEnabled);
                  message.warning('អ្នកមិនមានសិទ្ធិកែប្រែថ្លៃដឹកជញ្ជូនទេ (No permission: Shipping Fee)');
                  return;
                }
                setDeliveryFeeModalVisible(true);
              }}
              orderDiscountValue={orderDiscountValue}
              orderDiscountType={orderDiscountType}
              orderDiscountAmount={orderDiscountAmount}
              productDiscountTotal={productDiscountTotal}
              orderTaxRate={orderTaxRate}
              shippingFee={shippingFee}
              grossSubtotal={grossSubtotal}
              subtotal={cartSubtotal}
              totalDiscount={totalDiscount}
              taxAmount={taxAmount}
              grandTotal={grandTotalUSD}
              khrExchangeRate={posSettingsData.exchange_rate || KHR_EXCHANGE_RATE}
              thbExchangeRate={THB_EXCHANGE_RATE}
              themeMode={themeMode}
              isDark={isDark}
              adminTheme={adminTheme}
              customSettings={customSettings}
              t={t}
            />
          </div>
        )}

        {/* MOBILE & TABLET BOTTOM CART FLOATING BAR */}
        {!isDesktop && (
          <div
            style={{
              position: 'fixed',
              bottom: 0,
              left: 0,
              right: 0,
              padding: isPhone ? '8px 12px calc(8px + env(safe-area-inset-bottom, 0px))' : '10px 20px',
              background: '#ffffff',
              borderTop: '1px solid #cbd5e1',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              zIndex: 100,
              boxShadow: '0 -4px 16px rgba(15, 23, 42, 0.08)',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 'clamp(11px, 2.5vw, 12.5px)', color: '#64748b', fontWeight: 600 }}>
                Cart ({cart.reduce((sum, item) => sum + item.quantity, 0)} items)
                {currentTable && currentTable !== 'Takeaway / Walk-in' ? ` • ${currentTable}` : ''}
              </div>
              <div style={{ fontSize: 'clamp(16px, 4vw, 20px)', fontWeight: 900, color: '#2F6FED', lineHeight: 1.2 }}>
                ${grandTotalUSD.toFixed(2)}{' '}
                <span style={{ fontSize: 'clamp(11px, 2.5vw, 12.5px)', fontWeight: 600, color: '#64748b' }}>
                  (៛{Math.round(grandTotalUSD * (posSettingsData.exchange_rate || KHR_EXCHANGE_RATE)).toLocaleString()})
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
              <button
                type="button"
                className="pos-press"
                onClick={() => setMobileCartDrawerOpen(true)}
                style={{
                  padding: isPhone ? '9px 14px' : '10px 18px',
                  borderRadius: 10,
                  background: 'linear-gradient(135deg, #2F6FED 0%, #1D4ED8 100%)',
                  color: '#fff',
                  border: 'none',
                  fontWeight: 800,
                  fontSize: 'clamp(12.5px, 3vw, 14px)',
                  cursor: 'pointer',
                  boxShadow: '0 4px 12px rgba(47, 111, 237, 0.32)',
                  whiteSpace: 'nowrap',
                }}
              >
                {isPhone ? `Cart (${cart.length})` : 'View Cart & Pay'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MOBILE / TABLET CART DRAWER (Side slide on Tablet, Bottom sheet on Phone) */}
      <Drawer
        title="Current Order & Checkout"
        placement={isTablet ? 'right' : 'bottom'}
        width={isTablet ? 'min(440px, 92vw)' : undefined}
        height={isTablet ? undefined : '92dvh'}
        onClose={() => setMobileCartDrawerOpen(false)}
        open={mobileCartDrawerOpen && !isDesktop}
        styles={{
          header: { padding: '12px 16px', background: '#ffffff', borderBottom: '1px solid #e2e8f0' },
          body: { padding: 0, background: '#ffffff' },
        }}
      >
        <PosCart
          cart={cart}
          posPerms={posPerms}
          updateItemQuantity={updateItemQuantity}
          onUpdateCartItem={handleUpdateCartItem}
          removeItemFromCart={removeItemFromCart}
          clearCart={handleUserVoidCart}
          selectedCustomerId={selectedCustomerId}
          setSelectedCustomerId={setSelectedCustomerId}
          customers={customers}
          onOpenQuickAddCustomer={() => setQuickAddCustomerVisible(true)}
          onOpenViewCustomer={() => setViewCustomerModalVisible(true)}
          currentTable={currentTable}
          setCurrentTable={setCurrentTable}
          selectedTableId={selectedTableId}
          onSelectTableFromPicker={handleSelectTableFromPicker}
          onClearActiveTable={handleClearActiveTable}
          activeSubBillName={activeSubBillName}
          setActiveSubBillName={setActiveSubBillName}
          activeSubBillId={activeSubBillId}
          posProfile={posProfile}
          onStoreEmenuEnabled={handleStoreEmenuEnabled}
          onOpenTablePlan={
            posProfile.hasSpaces
              ? () => {
                  setMobileCartDrawerOpen(false);
                  setLeftWorkspaceMode('tables');
                }
              : null
          }
          tablesList={scopedTablesList}
          heldOrders={heldOrders}
          resumeHeldOrder={resumeHeldOrder}
          onHoldOrder={handleHoldOrder}
          onPrintBill={() => {
            if (!posPerms.canPrintBill) {
              playPosAudio('error', soundEnabled);
              message.warning('អ្នកមិនមានសិទ្ធិព្រីនវិក្កយបត្រមុនគិតលុយទេ (No permission: Print Bill)');
              return;
            }
            handlePrintBill();
          }}
          onOpenCheckout={() => {
            if (!posPerms.canCheckout) {
              playPosAudio('error', soundEnabled);
              message.warning('អ្នកមិនមានសិទ្ធិ Checkout លក់ក្នុង POS ទេ (No permission: Complete Checkout)');
              return;
            }
            setMobileCartDrawerOpen(false);
            handleOpenCheckout();
          }}
          onEditItem={(item) => {
            setEditingItem(item);
            setEditItemModalVisible(true);
          }}
          onCommentItem={(item) => {
            setCommentingItem(item);
            setItemCommentModalVisible(true);
          }}
          onOpenOrderDiscount={() => {
            if (!posPerms.canOrderDiscount) {
              playPosAudio('error', soundEnabled);
              message.warning('អ្នកមិនមានសិទ្ធិបញ្ចុះតម្លៃលើវិក្កយបត្រសរុបទេ (No permission: Order Discount)');
              return;
            }
            setOrderDiscountModalVisible(true);
          }}
          onOpenOrderTax={() => {
            if (!posPerms.canOrderTax) {
              playPosAudio('error', soundEnabled);
              message.warning('អ្នកមិនមានសិទ្ធិកែប្រែពន្ធលើវិក្កយបត្រទេ (No permission: Order Tax)');
              return;
            }
            setOrderTaxModalVisible(true);
          }}
          onOpenDeliveryFee={() => {
            if (!posPerms.canShipping) {
              playPosAudio('error', soundEnabled);
              message.warning('អ្នកមិនមានសិទ្ធិកែប្រែថ្លៃដឹកជញ្ជូនទេ (No permission: Shipping Fee)');
              return;
            }
            setDeliveryFeeModalVisible(true);
          }}
          orderDiscountValue={orderDiscountValue}
          orderDiscountType={orderDiscountType}
          orderDiscountAmount={orderDiscountAmount}
          productDiscountTotal={productDiscountTotal}
          orderTaxRate={orderTaxRate}
          shippingFee={shippingFee}
          grossSubtotal={grossSubtotal}
          subtotal={cartSubtotal}
          totalDiscount={totalDiscount}
          taxAmount={taxAmount}
          grandTotal={grandTotalUSD}
          khrExchangeRate={posSettingsData.exchange_rate || KHR_EXCHANGE_RATE}
          thbExchangeRate={THB_EXCHANGE_RATE}
          themeMode={themeMode}
          isDark={isDark}
          adminTheme={adminTheme}
          customSettings={customSettings}
          t={t}
        />
      </Drawer>

      {/* ========================================================================= */}
      {/* ALL MODALS & DIALOGS FROM AURA_V1 POS VIEWS */}
      {/* ========================================================================= */}

      {/* 1. CHECKOUT PAYMENT MODAL (cyspharma / AURA_v1 Finalize Sale layout) */}
      <PosCheckoutModal
        visible={checkoutModalVisible}
        onClose={() => setCheckoutModalVisible(false)}
        grandTotal={grandTotalUSD}
        cartItems={cart}
        grossSubtotal={grossSubtotal}
        totalDiscount={totalDiscount}
        orderDiscountId={orderDiscountType === 'percent' ? `${orderDiscountValue}%` : (orderDiscountValue > 0 ? `$${parseFloat(orderDiscountValue).toFixed(2)}` : null)}
        khrExchangeRate={posSettingsData.exchange_rate || KHR_EXCHANGE_RATE}
        thbExchangeRate={THB_EXCHANGE_RATE}
        onFinalizePayment={handleFinalizePayment}
        isSubmittingSale={isSubmittingSale}
        selectedCustomerName={selectedCustomerName}
        billers={billers}
        selectedBillerId={selectedBillerId}
        currentTable={currentTable}
        themeMode={themeMode}
        adminTheme={adminTheme}
        customSettings={customSettings}
        t={t}
      />

      {/* 2. RESTAURANT FLOOR PLAN & TABLE MODAL (Mobile / Fallback Overlay) */}
      <PosTableModal
        visible={tableModalVisible}
        onClose={() => setTableModalVisible(false)}
        tables={tablesList}
        floors={floorsList}
        onTablesChanged={fetchPosTables}
        currentTable={currentTable}
        currentTableId={selectedTableId}
        activeSubBillId={activeSubBillId}
        onSelectTable={handleSelectTable}
        onLoadTableOrder={handleLoadTableOrder}
        onCheckoutTable={handleCheckoutTable}
        onStartNewSubBill={handleStartNewSubBill}
        activeBillerColor={billers.find((b) => b.id === selectedBillerId)?.theme_color || adminTheme?.colorPrimary || '#2F6FED'}
        activeBillerSlug={posProfile.billerSlug}
        activeBillerName={posProfile.billerName || billers.find((b) => b.id === selectedBillerId)?.name || ''}
        onStoreEmenuEnabled={handleStoreEmenuEnabled}
        posProfile={posProfile}
        khrExchangeRate={posSettingsData.exchange_rate || KHR_EXCHANGE_RATE}
        themeMode={themeMode}
        adminTheme={adminTheme}
        customSettings={customSettings}
        t={t}
      />

      {/* 3. RECEIPT & INVOICE MODAL (Default Invoice, Tax Invoice, Thermal Slip with Transfer Button) */}
      <PosReceiptModal
        visible={receiptModalVisible}
        onClose={() => setReceiptModalVisible(false)}
        invoice={completedInvoice}
        billerColor={billers.find((b) => b.id === selectedBillerId)?.theme_color || completedInvoice?.biller_color || '#2F6FED'}
        billerInfo={billers.find((b) => b.id === selectedBillerId)}
        onNextSale={() => {
          setReceiptModalVisible(false);
          setCompletedInvoice(null);
        }}
        khrExchangeRate={posSettingsData.exchange_rate || KHR_EXCHANGE_RATE}
        thbExchangeRate={THB_EXCHANGE_RATE}
        t={t}
      />

      {/* 3. CLOSE REGISTER RECONCILIATION MODAL (close_register.php) */}
      <PosCloseRegisterModal
        visible={closeRegisterModalVisible}
        onClose={() => setCloseRegisterModalVisible(false)}
        shiftSummary={shiftSummary}
        loadingSummary={loadingSummary}
        onConfirmClose={handleConfirmCloseRegister}
        isClosing={isClosingRegister}
        themeMode={themeMode}
        adminTheme={adminTheme}
        t={t}
      />

      {/* 4. REGISTER LIVE DETAILS AUDIT MODAL (register_details.php) */}
      <PosRegisterDetailsModal
        visible={registerDetailsVisible}
        onClose={() => setRegisterDetailsVisible(false)}
        shiftSummary={shiftSummary}
        currentRegister={currentRegister}
        themeMode={themeMode}
        t={t}
      />

      {/* 5. TODAY'S SALES & CASH BREAKDOWN MODAL (today_sale.php) */}
      <PosTodaySaleModal
        visible={todaySaleModalVisible}
        onClose={() => setTodaySaleModalVisible(false)}
        khrExchangeRate={posSettingsData.exchange_rate || KHR_EXCHANGE_RATE}
        themeMode={themeMode}
        t={t}
      />

      {/* 6. REGISTERS ARCHIVE & HISTORY MODAL (registers.php) */}
      <PosRegistersListModal
        visible={listRegistersModalVisible}
        onClose={() => setListRegistersModalVisible(false)}
        onViewShiftSummary={(reg) => {
          setCurrentRegister(reg);
          setRegisterDetailsVisible(true);
        }}
        themeMode={themeMode}
        t={t}
      />

      {/* 7. SALES HISTORY & INVOICE REPRINT MODAL (sales.php) */}
      <PosSalesHistoryModal
        visible={salesHistoryModalVisible}
        onClose={() => setSalesHistoryModalVisible(false)}
        onReprintReceipt={async (sale) => {
          try {
            const res = await axios.get(`/api/admin/pos/sales/${sale.id}/receipt`);
            if (res.data?.success) {
              const inv = res.data.invoice || (res.data.sale ? { ...res.data.sale, items: res.data.items, payments: res.data.payments } : sale);
              setCompletedInvoice(inv);
              setReceiptModalVisible(true);
            } else {
              setCompletedInvoice(sale);
              setReceiptModalVisible(true);
            }
          } catch (_) {
            setCompletedInvoice(sale);
            setReceiptModalVisible(true);
          }
        }}
        themeMode={themeMode}
        t={t}
      />

      {/* 8. MEMBER & VIP CARDS MODAL (member_cards.php) */}
      <PosMemberCardModal
        visible={memberCardModalVisible}
        onClose={() => setMemberCardModalVisible(false)}
        onSelectCardForSale={(card) => {
          message.success(`Card #${card.card_no} selected for sale!`);
        }}
        themeMode={themeMode}
        t={t}
      />

      {/* 9. PROMOTIONS & COUPONS MODAL (coupon.php) */}
      <PosCouponModal
        visible={couponModalVisible}
        onClose={() => setCouponModalVisible(false)}
        onApplyCouponToCart={(coupon) => {
          setOrderDiscountValue(parseFloat(coupon.value) || 0);
          setOrderDiscountType('fixed');
          message.success(`Coupon applied: $${coupon.value} off`);
        }}
        themeMode={themeMode}
        t={t}
      />

      {/* 10. CUSTOMER STOCKS DEPOSIT & REDEMPTION (customer_stocks.php) */}
      <PosCustomerStockModal
        visible={customerStockModalVisible}
        onClose={() => setCustomerStockModalVisible(false)}
        selectedCustomerId={selectedCustomerId}
        selectedCustomerName={selectedCustomerName}
        cart={cart}
        onRedeemStockToCart={(item) => {
          handleAddToCart({
            id: `redeem_${Date.now()}`,
            name: `[REDEEM] ${item.product_name || 'Stock Item'}`,
            price: 0,
            unit_price: 0,
            quantity: 1,
            unit_name: item.unit_name || 'Unit',
          });
          message.success('Stock deposit item added to cart for redemption ($0)!');
        }}
        themeMode={themeMode}
        t={t}
      />

      {/* 11. PRINTERS CONFIGURATION MODAL (printers.php) */}
      <PosPrintersModal
        visible={printersModalVisible}
        onClose={() => setPrintersModalVisible(false)}
        themeMode={themeMode}
        t={t}
      />

      {/* 12. DRAWER EXPENSE MODAL */}
      <PosAddExpenseModal
        visible={addExpenseModalVisible}
        onClose={() => setAddExpenseModalVisible(false)}
        onAddExpense={(expense) => {
          message.success(`Drawer cash expense of $${expense.amount} recorded!`);
        }}
        themeMode={themeMode}
        t={t}
      />

      {/* 13. SHORTCUTS CHEATSHEET MODAL */}
      <PosShortcutsModal
        visible={shortcutsModalVisible}
        onClose={() => setShortcutsModalVisible(false)}
        themeMode={themeMode}
        t={t}
      />

      {/* 14. CALCULATOR MODAL */}
      <PosCalculatorModal
        visible={calculatorModalVisible}
        onClose={() => setCalculatorModalVisible(false)}
        themeMode={themeMode}
        t={t}
      />

      {/* 15. IN-CART EDIT ITEM MODAL */}
      <EditItemModal
        visible={editItemModalVisible}
        onClose={() => {
          setEditItemModalVisible(false);
          setEditingItem(null);
        }}
        item={editingItem}
        posPerms={posPerms}
        themeMode={themeMode}
        onSave={(updated) => {
          setCart((prev) =>
            prev.map((item) => {
              if (item.id !== updated.id) return item;
              return {
                ...updated,
                unit_price: posPerms.canEditPrice ? updated.unit_price : item.unit_price,
                discount_type: posPerms.canProductDiscount ? updated.discount_type : item.discount_type,
                discount_val: posPerms.canProductDiscount ? updated.discount_val : item.discount_val,
                item_discount: posPerms.canProductDiscount ? updated.item_discount : item.item_discount,
              };
            })
          );
          message.success('Item details updated');
        }}
      />

      {/* 16. IN-CART ITEM COMMENT MODAL */}
      <ItemCommentModal
        visible={itemCommentModalVisible}
        onClose={() => {
          setItemCommentModalVisible(false);
          setCommentingItem(null);
        }}
        item={commentingItem}
        themeMode={themeMode}
        onSave={(itemId, note) => {
          setCart((prev) => prev.map((item) => (item.id === itemId ? { ...item, item_note: note } : item)));
          message.success('Item instruction saved');
        }}
      />

      {/* 17. ORDER DISCOUNT MODAL */}
      <OrderDiscountModal
        visible={orderDiscountModalVisible}
        onClose={() => setOrderDiscountModalVisible(false)}
        discountValue={orderDiscountValue}
        discountType={orderDiscountType}
        cartSubtotal={cartSubtotal}
        khrExchangeRate={posSettingsData.exchange_rate || KHR_EXCHANGE_RATE}
        themeMode={themeMode}
        onApply={(val, type) => {
          setOrderDiscountValue(val);
          setOrderDiscountType(type);
        }}
      />

      {/* 18. ORDER TAX MODAL */}
      <OrderTaxModal
        visible={orderTaxModalVisible}
        onClose={() => setOrderTaxModalVisible(false)}
        taxRate={orderTaxRate}
        themeMode={themeMode}
        onApply={(rate) => {
          setOrderTaxRate(rate);
        }}
      />

      {/* 19. DELIVERY FEE MODAL */}
      <DeliveryFeeModal
        visible={deliveryFeeModalVisible}
        onClose={() => setDeliveryFeeModalVisible(false)}
        shippingFee={shippingFee}
        themeMode={themeMode}
        onApply={(fee) => {
          setShippingFee(fee);
        }}
      />

      {/* 20. QUICK ADD CUSTOMER MODAL */}
      <QuickAddCustomerModal
        visible={quickAddCustomerVisible}
        onClose={() => setQuickAddCustomerVisible(false)}
        themeMode={themeMode}
        onAddCustomer={(newCust) => {
          setCustomers((prev) => [newCust, ...prev]);
          setSelectedCustomerId(newCust.id);
          setSelectedCustomerName(newCust.name);
          message.success(`Customer "${newCust.name}" added and selected`);
        }}
      />

      {/* 21. VIEW CUSTOMER DETAILS MODAL */}
      <CustomerDetailsModal
        visible={viewCustomerModalVisible}
        onClose={() => setViewCustomerModalVisible(false)}
        themeMode={themeMode}
        customer={customers.find((c) => c.id === selectedCustomerId)}
      />

      {/* 22. QUICK ADD NON-CATALOG PRODUCT */}
      <ManualAddProductModal
        visible={manualAddProductModalVisible}
        onClose={() => setManualAddProductModalVisible(false)}
        themeMode={themeMode}
        onAddProduct={(customItem) => {
          handleAddToCart(customItem);
          message.success(`Added custom item: ${customItem.name}`);
        }}
      />
    </div>
    </ConfigProvider>
  );
}
