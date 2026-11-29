import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Card,
  Table,
  Button,
  Input,
  Select,
  Tag,
  Space,
  Row,
  Col,
  Typography,
  Modal,
  Form,
  InputNumber,
  Switch,
  message,
  Popconfirm,
  Tooltip,
  Badge,
  Divider,
  Dropdown,
  Tabs,
  Radio,
  DatePicker,
  Flex,
  Alert,
} from 'antd';
import {
  PlusOutlined,
  SearchOutlined,
  ReloadOutlined,
  DeleteOutlined,
  EditOutlined,
  BarcodeOutlined,
  PrinterOutlined,
  FileExcelOutlined,
  DollarOutlined,
  EyeOutlined,
  FilterOutlined,
  DownOutlined,
  UpOutlined,
  CheckCircleOutlined,
  WarningOutlined,
  SwapOutlined,
  ApartmentOutlined,
  InboxOutlined,
  FolderOutlined,
  ShopOutlined,
  SyncOutlined,
  CopyOutlined,
  CheckSquareOutlined,
  SettingOutlined,
  UploadOutlined,
  GiftOutlined,
  FieldTimeOutlined,
  FileTextOutlined,
  ToolOutlined,
  MoreOutlined,
  ArrowRightOutlined,
  TagsOutlined,
  HistoryOutlined,
  ArrowDownOutlined,
  ArrowUpOutlined,
  ShoppingCartOutlined,
} from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { formatCurrency } from '../../utils/uiTheme';
import { useAdminTheme } from '../../hooks/useAdminTheme';
import { useTranslation } from '../../contexts/LanguageContext';
import BpasAddProductPage from './BpasAddProductPage';
import BpasImportExcelPage from './BpasImportExcelPage';
import BpasPrintBarcodesPage from './BpasPrintBarcodesPage';
import BpasUsingStockWorkspace from './BpasUsingStockWorkspace';
import BpasQuantityAdjustmentsWorkspace from './BpasQuantityAdjustmentsWorkspace';
import BpasStockCountsWorkspace from './BpasStockCountsWorkspace';
import BpasTransfersWorkspace from './BpasTransfersWorkspace';
import BpasCostAdjustmentsWorkspace from './BpasCostAdjustmentsWorkspace';
import BpasStockReceivedWorkspace from './BpasStockReceivedWorkspace';
import BpasConsignmentsWorkspace from './BpasConsignmentsWorkspace';
import BpasRewardsExchangeWorkspace from './BpasRewardsExchangeWorkspace';
import BpasPurchaseRequestsWorkspace from './BpasPurchaseRequestsWorkspace';
import BpasPurchaseOrdersWorkspace from './BpasPurchaseOrdersWorkspace';
import TableActionDropdown from '../../components/common/TableActionDropdown';
import ProductDetailModal from '../../components/common/ProductDetailModal';
import useTableBulkSelection from '../../hooks/useTableBulkSelection';
import ListBulkActionsBar from '../../components/common/ListBulkActionsBar';
import { resolveRecordId } from '../../utils/tableBulkUtils';
import { buildDetailRowProps } from '../../utils/tableRowClick';

const { Title, Text, Paragraph } = Typography;
const { Option } = Select;

const LIVE_PRODUCTS_KEY = 'aura_admin_live_products_v2';
const getLiveProducts = () => {
  try {
    const raw = localStorage.getItem(LIVE_PRODUCTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.products) ? parsed.products : [];
    const seen = new Set();
    return list.filter(p => {
      if (!p || !p.id || seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  } catch {
    return [];
  }
};

const saveLiveProducts = (prods) => {
  try {
    const list = Array.isArray(prods) ? prods : Array.isArray(prods?.products) ? prods.products : [];
    const seen = new Set();
    const unique = list.filter(p => {
      if (!p || !p.id || seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
    // Store concise payload to prevent exceeding browser localStorage quota
    const trimmed = unique.slice(0, 200).map(p => ({
      id: p.id,
      code: p.code,
      name: p.name,
      price: p.price,
      cost: p.cost,
      quantity: p.quantity,
      type: p.type,
      track_quantity: p.track_quantity,
      status: p.status,
      unit_name: p.unit_name,
      category_name: p.category_name,
      warehouse_stock: p.warehouse_stock,
      image: p.image,
    }));
    localStorage.setItem(LIVE_PRODUCTS_KEY, JSON.stringify(trimmed));
  } catch (_) {}
};

/**
 * Robust URL-to-Tab Resolver:
 * Ensures URL query params (?tab=...) and sub-paths always map deterministically to activeTab,
 * and defaults cleanly to 'products' when navigating back to /admins/products from sub-workspaces!
 */
export const resolveInventoryTabFromUrl = (loc) => {
  if (!loc) return 'products';
  const params = new URLSearchParams(loc.search || '');
  const rawTab = params.get('tab') || params.get('menu');
  if (rawTab) {
    const t = String(rawTab).toLowerCase().replace(/_/g, '-');
    if (t !== 'inventory') {
      return t;
    }
  }

  const cleanPath = (loc.pathname || '').toLowerCase();
  if (cleanPath.includes('purchase_order') || cleanPath.includes('purchase-order') || cleanPath.includes('purchases_order') || cleanPath.includes('purchases-order')) {
    return 'purchase-orders';
  }
  if (cleanPath.includes('purchase_request') || cleanPath.includes('purchase-request')) {
    return 'purchase-requests';
  }
  if (cleanPath.includes('stock_received') || cleanPath.includes('stock-received')) {
    return 'stock-received';
  }
  if (cleanPath.includes('consignments')) {
    return 'consignments';
  }
  if (cleanPath.includes('rewards_exchange') || cleanPath.includes('rewards-exchange')) {
    return 'rewards-exchange';
  }
  if (cleanPath.includes('cost_adjustment') || cleanPath.includes('cost-adjustment')) {
    return 'cost-adjustments';
  }
  if (cleanPath.includes('using_stock') || cleanPath.includes('using-stock')) {
    return 'using-stock';
  }
  if (cleanPath.includes('quantity_adjustment') || cleanPath.includes('quantity-adjustment') || cleanPath.includes('add_adjustment')) {
    return 'quantity-adjustments';
  }
  if (cleanPath.includes('stock_count') || cleanPath.includes('stock-count')) {
    return 'stock-counts';
  }
  if (cleanPath.includes('transfers')) {
    return 'transfers';
  }
  if (cleanPath.includes('movements') || cleanPath.includes('stock_movement')) {
    return 'movements';
  }
  if (cleanPath.includes('warehouse_stock') || cleanPath.includes('warehouse-stock')) {
    return 'warehouse-stock';
  }
  if (cleanPath.includes('attributes')) {
    return 'attributes';
  }

  return 'products';
};

const getAuthHeaders = () => {
  const token =
    localStorage.getItem('aura_admin_token') ||
    localStorage.getItem('admin_token') ||
    localStorage.getItem('token') ||
    localStorage.getItem('auth_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export default function BpasInventoryWorkspace() {
  const adminTheme = useAdminTheme();
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(location.search);

  // Determine initial page mode: 'list' | 'add' | 'import' | 'barcode'
  const isAddRoute =
    location.pathname.endsWith('/add') ||
    searchParams.get('action') === 'add' ||
    searchParams.get('tab') === 'add-product' ||
    searchParams.get('menu') === 'add-product';

  const isImportRoute =
    location.pathname.endsWith('/import') ||
    searchParams.get('action') === 'import' ||
    searchParams.get('tab') === 'import-products' ||
    searchParams.get('menu') === 'import-products';

  const isBarcodeRoute =
    location.pathname.endsWith('/print_barcodes') ||
    searchParams.get('action') === 'barcode' ||
    searchParams.get('tab') === 'print-barcodes' ||
    searchParams.get('menu') === 'print-barcodes';

  const initialMode = isAddRoute ? 'add' : isImportRoute ? 'import' : isBarcodeRoute ? 'barcode' : 'list';
  const [pageMode, setPageMode] = useState(initialMode);
  const [editingRecord, setEditingRecord] = useState(null);
  const [barcodeSelectedItems, setBarcodeSelectedItems] = useState([]);

  // Active Tab: dynamically resolved from URL query params or path, defaults to 'products'
  const [activeTab, setActiveTab] = useState(() => resolveInventoryTabFromUrl(location));

  // Sync tab with URL if changed externally (e.g. clicking sidebar menu items or browser back/forward)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const currentTab = params.get('tab') || params.get('menu');
    const currentAction = params.get('action');
    const paramBiller = params.get('biller_id') || params.get('store_id') || params.get('shop_id');
    if (paramBiller) {
      setFilterBiller(String(paramBiller));
    }

    if (location.pathname.endsWith('/add') || currentAction === 'add' || currentTab === 'add-product') {
      setPageMode('add');
    } else if (location.pathname.endsWith('/import') || currentAction === 'import' || currentTab === 'import-products') {
      setPageMode('import');
    } else if (location.pathname.endsWith('/print_barcodes') || currentAction === 'barcode' || currentTab === 'print-barcodes') {
      setPageMode('barcode');
    } else {
      setPageMode('list');
      const targetTab = resolveInventoryTabFromUrl(location);
      setActiveTab(targetTab);
    }
  }, [location.pathname, location.search]);

  // Main Data States
  const [productsList, setProductsList] = useState(() => getLiveProducts());
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [selectedRows, setSelectedRows] = useState([]);
  const [isSyncing, setIsSyncing] = useState(false);

  // Filters
  const [showFilterDrawer, setShowFilterDrawer] = useState(false);
  const [filterSearch, setFilterSearch] = useState('');
  const [filterBiller, setFilterBiller] = useState(
    () => searchParams.get('biller_id') || searchParams.get('store_id') || searchParams.get('shop_id') || 'all'
  );
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterBrand, setFilterBrand] = useState('all');
  const [filterType, setFilterType] = useState('all');
  const [filterWarehouse, setFilterWarehouse] = useState('all');
  const [filterStockStatus, setFilterStockStatus] = useState('all');

  // Metadata
  const [warehousesList, setWarehousesList] = useState([
    { id: 1, name: 'Warehouse 1 (Main Storage)', code: 'WH01' },
    { id: 8, name: 'Warehouse 2 (Printing / Transit)', code: 'WH08' },
  ]);
  const [categoriesList, setCategoriesList] = useState([]);
  const [unitsList, setUnitsList] = useState([]);
  const [brandsList, setBrandsList] = useState([]);
  const [billersList, setBillersList] = useState([]);

  // Modals & Forms
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [detailProduct, setDetailProduct] = useState(null);

  const [isBarcodeModalOpen, setIsBarcodeModalOpen] = useState(false);
  const [barcodePaperSize, setBarcodePaperSize] = useState('40_per_sheet');
  const [barcodeItemsToPrint, setBarcodeItemsToPrint] = useState([]);

  const [isReceiveModalOpen, setIsReceiveModalOpen] = useState(false);
  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);
  const [isAdjustmentModalOpen, setIsAdjustmentModalOpen] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [isBulkPriceModalOpen, setIsBulkPriceModalOpen] = useState(false);
  const [bulkPriceAction, setBulkPriceAction] = useState('percent_discount');
  const [bulkPriceValue, setBulkPriceValue] = useState(10);

  // Operational targets
  const [operationTargetProduct, setOperationTargetProduct] = useState(null);
  const [operationTargetVariant, setOperationTargetVariant] = useState(null);

  // Forms
  const [receiveForm] = Form.useForm();
  const [issueForm] = Form.useForm();
  const [adjustmentForm] = Form.useForm();
  const [transferForm] = Form.useForm();

  // Tab: Attributes & Values Data
  const [attributesList, setAttributesList] = useState([]);
  const [selectedAttribute, setSelectedAttribute] = useState(null);
  const [attributeValuesList, setAttributeValuesList] = useState([]);
  const [isAddAttrModalOpen, setIsAddAttrModalOpen] = useState(false);
  const [isAddAttrValModalOpen, setIsAddAttrValModalOpen] = useState(false);
  const [attrForm] = Form.useForm();
  const [attrValForm] = Form.useForm();

  // Tab: Warehouse Stock Overview Data
  const [warehouseStockData, setWarehouseStockData] = useState([]);
  const [isWarehouseStockLoading, setIsWarehouseStockLoading] = useState(false);

  // Tab: Stock Movements Data
  const [movementsData, setMovementsData] = useState([]);
  const [isMovementsLoading, setIsMovementsLoading] = useState(false);
  const [movementSearch, setMovementSearch] = useState('');
  const [movementTransactionFilter, setMovementTransactionFilter] = useState('all');
  const [movementBatchFilter, setMovementBatchFilter] = useState('');
  const [movementExpiryFilter, setMovementExpiryFilter] = useState('all');
  const [stockHealthStatus, setStockHealthStatus] = useState(null);
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);

  const attrValSelection = useTableBulkSelection({ dataSource: attributeValuesList, rowKey: 'id' });
  const warehouseStockSelection = useTableBulkSelection({
    dataSource: warehouseStockData,
    rowKey: (r) => r.unique_row_key || `${r.warehouse_id}_${r.product_id}_${r.variant_id || r.option_id || 0}_${r.wp_id || r.id || 'wh_p'}`,
  });
  const movementsSelection = useTableBulkSelection({ dataSource: movementsData, rowKey: 'id' });

  // Fetch Metadata
  const fetchMetadata = async () => {
    try {
      const [whRes, catRes, unitsRes, brandsRes, billersRes, shopsRes] = await Promise.allSettled([
        axios.get('/api/warehouses', { headers: getAuthHeaders() }),
        axios.get('/api/categories', { headers: getAuthHeaders() }),
        axios.get('/api/units', { headers: getAuthHeaders() }),
        axios.get('/api/brands', { headers: getAuthHeaders() }),
        axios.get('/api/billers', { headers: getAuthHeaders() }),
        axios.get('/api/shops', { headers: getAuthHeaders() }),
      ]);

      if (whRes.status === 'fulfilled' && Array.isArray(whRes.value.data?.data)) {
        if (whRes.value.data.data.length > 0) setWarehousesList(whRes.value.data.data);
      }
      if (catRes.status === 'fulfilled') {
        const raw = catRes.value.data?.data || catRes.value.data;
        if (Array.isArray(raw)) setCategoriesList(raw);
      }
      if (unitsRes.status === 'fulfilled' && Array.isArray(unitsRes.value.data?.data)) {
        setUnitsList(unitsRes.value.data.data);
      }
      if (brandsRes.status === 'fulfilled') {
        const raw = brandsRes.value.data?.data || brandsRes.value.data;
        if (Array.isArray(raw)) setBrandsList(raw);
      }
      const shopsData =
        shopsRes.status === 'fulfilled'
          ? shopsRes.value.data?.data || shopsRes.value.data
          : null;
      const billersData =
        billersRes.status === 'fulfilled'
          ? billersRes.value.data?.data || billersRes.value.data
          : null;
      if (Array.isArray(shopsData) && shopsData.length > 0) {
        setBillersList(shopsData);
      } else if (Array.isArray(billersData) && billersData.length > 0) {
        setBillersList(billersData);
      }
    } catch (err) {
      console.warn('Metadata fetch note:', err.message);
    }
  };

  // Fetch Live Products from backend
  const fetchLiveProducts = async () => {
    setIsSyncing(true);
    try {
      const params = new URLSearchParams();
      if (filterSearch) params.append('search', filterSearch);
      if (filterBiller && filterBiller !== 'all') params.append('biller_id', filterBiller);
      if (filterCategory && filterCategory !== 'all') params.append('category_id', filterCategory);
      if (filterWarehouse && filterWarehouse !== 'all') params.append('warehouse_id', filterWarehouse);
      if (filterStockStatus && filterStockStatus !== 'all') params.append('stock_status', filterStockStatus);
      params.append('limit', '500');

      let prods = [];
      let loadedFromApi = false;
      try {
        const res = await axios.get(`/api/admin/products?${params.toString()}`, { headers: getAuthHeaders() });
        if ((res.data?.status || res.data?.success) && Array.isArray(res.data?.data)) {
          prods = res.data.data;
          loadedFromApi = true;
        }
      } catch (_) {}

      if (!loadedFromApi) {
        const pubRes = await axios.get(`/api/products?${params.toString()}`, { headers: getAuthHeaders() });
        const pubData = Array.isArray(pubRes.data?.data)
          ? pubRes.data.data
          : Array.isArray(pubRes.data?.data?.products)
          ? pubRes.data.data.products
          : [];
        if (pubRes.data?.success || pubData.length > 0) {
          prods = pubData;
          loadedFromApi = true;
        }
      }

      if (loadedFromApi) {
        const seen = new Set();
        const unique = prods.filter(p => {
          if (!p || !p.id || seen.has(p.id)) return false;
          seen.add(p.id);
          return true;
        });
        setProductsList(unique);
        if (!filterSearch && filterBiller === 'all' && filterCategory === 'all') {
          saveLiveProducts(unique);
        }
      }
    } catch (err) {
      console.warn('Live products fetch note:', err.message);
    } finally {
      setIsSyncing(false);
    }
  };

  // Fetch Attributes & Values
  const fetchAttributes = async () => {
    try {
      const res = await axios.get('/api/admin/attributes', { headers: getAuthHeaders() });
      if (res.data?.success && Array.isArray(res.data?.data)) {
        setAttributesList(res.data.data);
        if (!selectedAttribute && res.data.data.length > 0) {
          setSelectedAttribute(res.data.data[0]);
          fetchAttributeValues(res.data.data[0].id);
        }
      }
    } catch (err) {
      console.warn('Fetch attributes note:', err.message);
    }
  };

  const fetchAttributeValues = async (attributeId) => {
    if (!attributeId) return;
    try {
      const res = await axios.get(`/api/admin/attributes/${attributeId}/values`, { headers: getAuthHeaders() });
      if (res.data?.success && Array.isArray(res.data?.data)) {
        setAttributeValuesList(res.data.data);
      }
    } catch (err) {
      console.warn('Fetch attribute values note:', err.message);
    }
  };

  // Fetch Warehouse Stock Overview
  const fetchWarehouseStock = async () => {
    setIsWarehouseStockLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterWarehouse && filterWarehouse !== 'all') params.append('warehouse_id', filterWarehouse);
      const res = await axios.get(`/api/admin/inventory/warehouse-stock?${params.toString()}`, { headers: getAuthHeaders() });
      if (res.data?.success && Array.isArray(res.data?.data)) {
        setWarehouseStockData(res.data.data);
      }
    } catch (err) {
      console.warn('Warehouse stock fetch note:', err.message);
    } finally {
      setIsWarehouseStockLoading(false);
    }
  };

  // Fetch Movements Ledger
  const fetchMovements = async (
    overrideSearch = movementSearch,
    overrideTx = movementTransactionFilter,
    overrideBatch = movementBatchFilter,
    overrideExpiry = movementExpiryFilter
  ) => {
    setIsMovementsLoading(true);
    try {
      const res = await axios.get('/api/admin/inventory/movements', {
        headers: getAuthHeaders(),
        params: {
          limit: 150,
          warehouse_id: filterWarehouse && filterWarehouse !== 'all' ? filterWarehouse : undefined,
          search: overrideSearch || undefined,
          transaction: overrideTx && overrideTx !== 'all' ? overrideTx : undefined,
          batch_no: overrideBatch || undefined,
          expiry_status: overrideExpiry && overrideExpiry !== 'all' ? overrideExpiry : undefined,
        },
      });
      if (res.data?.success && Array.isArray(res.data?.data)) {
        setMovementsData(res.data.data);
      }
    } catch (err) {
      console.warn('Movements fetch note:', err.message);
    } finally {
      setIsMovementsLoading(false);
    }
  };

  // Run Stock Ledger Health Audit (compares aura_stock_movement sums against all summary tables)
  const checkStockHealth = async () => {
    setIsCheckingHealth(true);
    try {
      const res = await axios.get('/api/admin/inventory/health', { headers: getAuthHeaders() });
      const data = res.data?.data;
      setStockHealthStatus(data || null);
      if (data?.healthy) {
        message.success('Stock Ledger 100% synced — 0 drifted products or warehouses!');
      } else {
        const dp = data?.products?.drifted_products ?? data?.drifted_products ?? 0;
        const dw = data?.warehouses_products?.drifted_warehouse_rows ?? data?.drifted_warehouse_rows ?? 0;
        const dv = data?.variants?.drifted_variants ?? data?.drifted_variants ?? 0;
        message.warning(
          `Detected drift: ${dp} products, ${dw} warehouse rows, ${dv} variants`
        );
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to check stock health');
    } finally {
      setIsCheckingHealth(false);
    }
  };

  const rebuildStockBalances = async () => {
    setIsCheckingHealth(true);
    try {
      const res = await axios.post('/api/admin/inventory/rebuild-balances', {}, { headers: getAuthHeaders() });
      message.success(res.data?.message || 'Rebuilt all stock balances from ledger!');
      await checkStockHealth();
      fetchLiveProducts();
      fetchMovements();
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to rebuild stock balances');
    } finally {
      setIsCheckingHealth(false);
    }
  };

  useEffect(() => {
    fetchMetadata();
    fetchLiveProducts();
    const onLiveProductsUpdated = () => fetchLiveProducts();
    window.addEventListener('aura_live_products_updated', onLiveProductsUpdated);
    return () => window.removeEventListener('aura_live_products_updated', onLiveProductsUpdated);
  }, []);

  const prevTabRef = useRef(activeTab);
  useEffect(() => {
    if (activeTab === 'attributes') {
      fetchAttributes();
    } else if (activeTab === 'warehouse-stock') {
      fetchWarehouseStock();
    } else if (activeTab === 'movements') {
      fetchMovements();
    } else if (activeTab === 'products') {
      fetchLiveProducts();
    }
    prevTabRef.current = activeTab;
  }, [activeTab, filterWarehouse, filterBiller]);

  // Client-side Filtered Products fallback
  const filteredProducts = useMemo(() => {
    const list = Array.isArray(productsList) ? productsList : [];
    const seen = new Set();
    const deduplicated = list.filter((p) => {
      if (!p || !p.id || seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });

    return deduplicated.filter((item) => {
      const matchSearch =
        !filterSearch ||
        (item.name && item.name.toLowerCase().includes(filterSearch.toLowerCase())) ||
        (item.second_name && item.second_name.toLowerCase().includes(filterSearch.toLowerCase())) ||
        (item.code && item.code.toLowerCase().includes(filterSearch.toLowerCase())) ||
        (item.barcode && item.barcode.toLowerCase().includes(filterSearch.toLowerCase())) ||
        (item.sku && item.sku.toLowerCase().includes(filterSearch.toLowerCase())) ||
        (item.brand_name && item.brand_name.toLowerCase().includes(filterSearch.toLowerCase())) ||
        (item.brand && String(item.brand).toLowerCase().includes(filterSearch.toLowerCase()));

      const itemBillerId = item.biller_id || item.storeId || item.shop_id || 3;
      const matchBiller =
        filterBiller === 'all' ||
        String(itemBillerId) === String(filterBiller) ||
        (item.billerName && item.billerName.toLowerCase() === String(filterBiller).toLowerCase());

      const matchCategory =
        filterCategory === 'all' ||
        item.category === filterCategory ||
        item.category_name === filterCategory ||
        String(item.category_id) === String(filterCategory);

      const matchBrand =
        filterBrand === 'all' ||
        String(item.brand_id) === String(filterBrand) ||
        String(item.brand) === String(filterBrand) ||
        (item.brand_name && item.brand_name.toLowerCase() === String(filterBrand).toLowerCase());

      const matchType =
        filterType === 'all' ||
        (item.type && item.type.toLowerCase() === filterType.toLowerCase()) ||
        (filterType === 'active' && item.status !== 0) ||
        (filterType === 'inactive' && item.status === 0);

      const qty = item.quantity ?? item.stockCount ?? 0;
      const alertQty = item.alert_quantity ?? item.alertQuantity ?? 10;
      const matchStockStatus =
        filterStockStatus === 'all' ||
        (filterStockStatus === 'in_stock' && qty > alertQty) ||
        (filterStockStatus === 'low_stock' && qty > 0 && qty <= alertQty) ||
        (filterStockStatus === 'out_of_stock' && qty <= 0);

      const matchWarehouse =
        filterWarehouse === 'all' ||
        (Array.isArray(item.warehouse_stock) && item.warehouse_stock.some((w) => String(w.warehouse_id) === String(filterWarehouse)));

      return matchSearch && matchBiller && matchCategory && matchBrand && matchType && matchStockStatus && matchWarehouse;
    });
  }, [productsList, filterSearch, filterBiller, filterCategory, filterBrand, filterType, filterStockStatus, filterWarehouse]);

  // Navigation handlers
  const handleOpenAddProduct = () => {
    setEditingRecord(null);
    setPageMode('add');
    const qs = filterBiller && filterBiller !== 'all' ? `?action=add&biller_id=${filterBiller}` : '?action=add';
    navigate(`/admins/products${qs}`, { replace: true });
  };

  const handleEditProduct = (record) => {
    setEditingRecord(record);
    setPageMode('add');
    navigate('/admins/products?action=add', { replace: true });
  };

  const handleDuplicateProduct = async (id) => {
    try {
      const res = await axios.post(`/api/admin/products/${id}/duplicate`, {}, { headers: getAuthHeaders() });
      if (res.data?.success || res.data?.status) {
        message.success(res.data.message || 'Product duplicated successfully');
        fetchLiveProducts();
      }
    } catch (err) {
      message.error('Failed to duplicate product: ' + (err.response?.data?.message || err.message));
    }
  };

  // Safe Deletion Handler (checks backend reference & archival protection)
  const handleDeleteProduct = async (id) => {
    try {
      const res = await axios.delete(`/api/admin/products/${id}`, { headers: getAuthHeaders() });
      if (res.data?.archived) {
        message.info(res.data.message || 'Product referenced by transactions has been safely archived (marked inactive).');
      } else {
        message.success(res.data?.message || 'Product deleted successfully');
      }
      fetchLiveProducts();
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to delete product');
    }
  };

  const handleBulkDelete = async () => {
    if (!selectedRowKeys.length) {
      message.warning('Please select at least one product.');
      return;
    }
    let successCount = 0;
    let archivedCount = 0;
    const ids = Array.from(
      new Set(
        selectedRowKeys.map((k, idx) => resolveRecordId(selectedRows[idx], k)).filter((v) => v !== undefined && v !== null)
      )
    );
    for (const id of ids) {
      try {
        const res = await axios.delete(`/api/admin/products/${id}`, { headers: getAuthHeaders() });
        if (res.data?.archived) archivedCount++;
        else successCount++;
      } catch (_) {}
    }
    setSelectedRowKeys([]);
    setSelectedRows([]);
    message.success(`Processed deletion: ${successCount} deleted, ${archivedCount} safely archived.`);
    fetchLiveProducts();
  };

  const handleOpenBarcodePrint = (items = []) => {
    const selectedIds = new Set(
      selectedRowKeys.map((k, idx) => resolveRecordId(selectedRows[idx], k))
    );
    const targets = items.length
      ? items
      : selectedRows.length
      ? selectedRows
      : selectedRowKeys.length
      ? productsList.filter((p) => selectedIds.has(p.id))
      : productsList.slice(0, 10);
    setBarcodeSelectedItems(targets);
    setPageMode('barcode');
    navigate('/admins/products?action=barcode', { replace: true });
  };

  // Stock Operation Modal Openers
  const handleOpenReceive = (product = null, variant = null) => {
    setOperationTargetProduct(product);
    setOperationTargetVariant(variant);
    receiveForm.resetFields();
    receiveForm.setFieldsValue({
      warehouse_id: warehousesList[0]?.id || 1,
      product_id: product?.id,
      option_id: variant?.id || null,
      quantity: 10,
      unit_cost: variant?.cost ?? product?.cost ?? 1.5,
      reference_no: `RCV-${Date.now().toString().slice(-6)}`,
      note: 'Stock batch receipt into warehouse',
    });
    setIsReceiveModalOpen(true);
  };

  const handleOpenIssue = (product = null, variant = null) => {
    setOperationTargetProduct(product);
    setOperationTargetVariant(variant);
    issueForm.resetFields();
    issueForm.setFieldsValue({
      warehouse_id: warehousesList[0]?.id || 1,
      product_id: product?.id,
      option_id: variant?.id || null,
      quantity: 5,
      reference_no: `ISS-${Date.now().toString().slice(-6)}`,
      note: 'Dispatched for operational delivery',
    });
    setIsIssueModalOpen(true);
  };

  const handleOpenAdjustment = (product = null, variant = null) => {
    setOperationTargetProduct(product);
    setOperationTargetVariant(variant);
    adjustmentForm.resetFields();
    adjustmentForm.setFieldsValue({
      date: new Date().toISOString().slice(0, 10),
      reference_no: `ADJ-${Date.now().toString().slice(-6)}`,
      warehouse_id: warehousesList[0]?.id || 1,
      type: 'addition',
      reason: 'inventory_count',
      product_id: product?.id,
      option_id: variant?.id || null,
      quantity: 5,
      note: 'Cycle count physical adjustment',
    });
    setIsAdjustmentModalOpen(true);
  };

  const handleOpenTransfer = (product = null, variant = null) => {
    setOperationTargetProduct(product);
    setOperationTargetVariant(variant);
    transferForm.resetFields();
    transferForm.setFieldsValue({
      date: new Date().toISOString().slice(0, 10),
      reference_no: `TR-${Date.now().toString().slice(-6)}`,
      from_warehouse_id: warehousesList[0]?.id || 1,
      to_warehouse_id: warehousesList[1]?.id || warehousesList[0]?.id || 1,
      product_id: product?.id,
      option_id: variant?.id || null,
      quantity: 10,
      shipping: 5.0,
      status: 'completed',
      note: 'Inter-warehouse inventory relocation',
    });
    setIsTransferModalOpen(true);
  };

  // Stock Operation Submissions
  const handleSubmitReceive = async () => {
    try {
      const vals = await receiveForm.validateFields();
      const res = await axios.post('/api/admin/inventory/receive', vals, { headers: getAuthHeaders() });
      if (res.data?.success) {
        message.success(res.data.message || 'Stock successfully received into warehouse');
        setIsReceiveModalOpen(false);
        fetchLiveProducts();
        if (activeTab === 'warehouse-stock') fetchWarehouseStock();
        if (activeTab === 'movements') fetchMovements();
      } else {
        message.error(res.data?.message || 'Failed to receive stock');
      }
    } catch (err) {
      if (err.errorFields && err.errorFields.length > 0) {
        const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
        message.warning(`សូមបំពេញព័ត៌មានដែលចាំបាច់ (Required Fields)៖ ${missing.join(', ')}`);
        return;
      }
      message.error(err.response?.data?.message || 'បរាជ័យក្នុងការទទួលទំនិញចូលស្តុក');
    }
  };

  const handleSubmitIssue = async () => {
    try {
      const vals = await issueForm.validateFields();
      const res = await axios.post('/api/admin/inventory/issue', vals, { headers: getAuthHeaders() });
      if (res.data?.success) {
        message.success(res.data.message || 'Stock successfully issued');
        setIsIssueModalOpen(false);
        fetchLiveProducts();
        if (activeTab === 'warehouse-stock') fetchWarehouseStock();
        if (activeTab === 'movements') fetchMovements();
      } else {
        message.error(res.data?.message || 'Failed to issue stock');
      }
    } catch (err) {
      if (err.errorFields && err.errorFields.length > 0) {
        const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
        message.warning(`សូមបំពេញព័ត៌មានដែលចាំបាច់ (Required Fields)៖ ${missing.join(', ')}`);
        return;
      }
      message.error(err.response?.data?.message || 'ចំនួនស្តុកមិនគ្រប់គ្រាន់ ឬសំណើមិនត្រឹមត្រូវ');
    }
  };

  const handleSubmitAdjustment = async () => {
    try {
      const vals = await adjustmentForm.validateFields();
      const payload = {
        warehouse_id: vals.warehouse_id,
        type: vals.type,
        reason: vals.reason,
        reference_no: vals.reference_no,
        note: vals.note,
        items: [
          {
            product_id: vals.product_id,
            option_id: vals.option_id || null,
            quantity: vals.quantity,
          },
        ],
      };
      const res = await axios.post('/api/admin/inventory/adjust', payload, { headers: getAuthHeaders() });
      if (res.data?.success) {
        message.success(res.data.message || 'Stock quantity adjustment recorded successfully');
        setIsAdjustmentModalOpen(false);
        fetchLiveProducts();
        if (activeTab === 'warehouse-stock') fetchWarehouseStock();
        if (activeTab === 'movements') fetchMovements();
      } else {
        message.error(res.data?.message || 'Failed to record adjustment');
      }
    } catch (err) {
      if (err.errorFields && err.errorFields.length > 0) {
        const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
        message.warning(`សូមបំពេញព័ត៌មានដែលចាំបាច់ (Required Fields)៖ ${missing.join(', ')}`);
        return;
      }
      message.error(err.response?.data?.message || 'បរាជ័យក្នុងការទទួលទំនិញចូលស្តុក');
    }
  };

  const handleSubmitTransfer = async () => {
    try {
      const vals = await transferForm.validateFields();
      const payload = {
        from_warehouse_id: vals.from_warehouse_id,
        to_warehouse_id: vals.to_warehouse_id,
        shipping_charge: vals.shipping || 0,
        status: vals.status || 'completed',
        reference_no: vals.reference_no,
        note: vals.note,
        items: [
          {
            product_id: vals.product_id,
            option_id: vals.option_id || null,
            quantity: vals.quantity,
          },
        ],
      };
      const res = await axios.post('/api/admin/inventory/transfer', payload, { headers: getAuthHeaders() });
      if (res.data?.success) {
        message.success(res.data.message || 'Warehouse stock transfer executed successfully');
        setIsTransferModalOpen(false);
        fetchLiveProducts();
        if (activeTab === 'warehouse-stock') fetchWarehouseStock();
        if (activeTab === 'movements') fetchMovements();
      } else {
        message.error(res.data?.message || 'Failed to transfer stock');
      }
    } catch (err) {
      if (err.errorFields && err.errorFields.length > 0) {
        const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
        message.warning(`សូមបំពេញព័ត៌មានដែលចាំបាច់ (Required Fields)៖ ${missing.join(', ')}`);
        return;
      }
      message.error(err.response?.data?.message || 'ឃ្លាំងប្រភពមិនមានស្តុកគ្រប់គ្រាន់ ឬសំណើផ្ទេរមិនត្រឹមត្រូវ');
    }
  };

  // Export to CSV
  const handleExportExcel = () => {
    const selectedIds = new Set(
      selectedRowKeys.map((k, idx) => resolveRecordId(selectedRows[idx], k))
    );
    const targetItems = selectedRows.length
      ? selectedRows
      : selectedRowKeys.length
      ? productsList.filter((p) => selectedIds.has(p.id))
      : filteredProducts;

    const headers = ['ID', 'Code', 'Name', 'Type', 'Category', 'Unit', 'Cost', 'Price', 'Stock Quantity', 'Variants Count', 'Alert Qty'];
    const rows = targetItems.map((p) => [
      p.id,
      `"${p.code || ''}"`,
      `"${(p.name || '').replace(/"/g, '""')}"`,
      p.type || 'standard',
      `"${p.category_name || p.category || 'General'}"`,
      p.unit_name || p.unit || 'Pcs',
      p.cost || 0,
      p.price || 0,
      p.quantity ?? p.stockCount ?? 0,
      p.variant_count ?? (p.variants ? p.variants.length : 0),
      p.alert_quantity ?? p.alertQuantity ?? 10,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `aura_products_export_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    message.success(`Exported ${targetItems.length} products to Excel (CSV)`);
  };

  // Expandable Row: Displays Child Product Variants
  const expandedRowRender = (parentProduct) => {
    const variants = parentProduct.variants || [];
    if (!variants.length) {
      return (
        <div style={{ padding: '8px 16px', color: adminTheme.subtext, fontSize: 12 }}>
          <em>No product variants configured. This is a single SKU product.</em>
        </div>
      );
    }

    const variantColumns = [
      {
        title: 'Variant Name',
        dataIndex: 'name',
        key: 'name',
        render: (name) => <strong style={{ color: '#1e293b' }}>{name}</strong>,
      },
      {
        title: 'SKU',
        dataIndex: 'sku',
        key: 'sku',
        render: (sku) => (
          <Tag color="geekblue" style={{ fontFamily: 'monospace', fontWeight: 700 }}>
            {sku || 'N/A'}
          </Tag>
        ),
      },
      {
        title: 'Barcode',
        dataIndex: 'barcode',
        key: 'barcode',
        render: (barcode) => <span style={{ fontFamily: 'monospace', fontSize: 11 }}>{barcode || '—'}</span>,
      },
      {
        title: 'Attributes',
        key: 'attributes',
        render: (_, record) => {
          let attrs = record.attributes;
          if (typeof attrs === 'string') {
            try {
              attrs = JSON.parse(attrs);
            } catch (_) {
              attrs = {};
            }
          }
          if (!attrs || typeof attrs !== 'object' || Object.keys(attrs).length === 0) {
            return <span style={{ color: '#94a3b8' }}>—</span>;
          }
          return (
            <Space size={4} wrap>
              {Object.entries(attrs).map(([k, val]) => (
                <Tag key={k} color="cyan" style={{ fontSize: 11, borderRadius: 4 }}>
                  <strong>{k}:</strong> {String(val)}
                </Tag>
              ))}
            </Space>
          );
        },
      },
      {
        title: 'Cost',
        dataIndex: 'cost',
        key: 'cost',
        align: 'right',
        render: (c) => <span style={{ color: adminTheme.subtext, fontSize: 12 }}>{formatCurrency(c || 0)}</span>,
      },
      {
        title: 'Selling Price',
        dataIndex: 'price',
        key: 'price',
        align: 'right',
        render: (p) => <strong style={{ color: '#16a34a', fontSize: 13 }}>{formatCurrency(p || 0)}</strong>,
      },
      {
        title: 'Variant Stock',
        dataIndex: 'quantity',
        key: 'quantity',
        align: 'right',
        render: (qty) => {
          const count = Number(qty) || 0;
          const isOut = count <= 0;
          return (
            <Tag color={isOut ? 'red' : count <= 5 ? 'orange' : 'green'} style={{ fontWeight: 800, borderRadius: 4 }}>
              {count} {parentProduct.unit_name || parentProduct.unit || 'Pcs'}
            </Tag>
          );
        },
      },
      {
        title: 'Status',
        dataIndex: 'status',
        key: 'status',
        align: 'center',
        render: (status) => (
          <Tag color={status !== 0 ? 'success' : 'default'} style={{ borderRadius: 4 }}>
            {status !== 0 ? 'Active' : 'Inactive'}
          </Tag>
        ),
      },
      {
        title: 'Stock Operations',
        key: 'quick_actions',
        align: 'center',
        render: (_, variant) => (
          <Space size={4}>
            <Tooltip title="Receive stock for this variant">
              <Button
                size="small"
                type="link"
                icon={<ArrowDownOutlined style={{ color: '#16a34a' }} />}
                onClick={() => handleOpenReceive(parentProduct, variant)}
              >
                Receive
              </Button>
            </Tooltip>
            <Tooltip title="Adjust stock for this variant">
              <Button
                size="small"
                type="link"
                icon={<ToolOutlined style={{ color: '#ea580c' }} />}
                onClick={() => handleOpenAdjustment(parentProduct, variant)}
              >
                Adjust
              </Button>
            </Tooltip>
          </Space>
        ),
      },
    ];

    return (
      <div style={{ padding: '12px 16px', background: adminTheme.isDark ? 'rgba(15, 23, 42, 0.55)' : '#f8fafc', borderRadius: 8, border: `1px solid ${adminTheme.border}`, margin: '6px 0' }}>
        <Flex justify="space-between" align="center" style={{ marginBottom: 8 }}>
          <Text strong style={{ color: adminTheme.text, fontSize: 12 }}>
            <TagsOutlined style={{ color: adminTheme.isDark ? '#60a5fa' : '#2563eb', marginRight: 6 }} />
            Configured Product Variants ({variants.length})
          </Text>
          <Space size={6}>
            <Button size="small" type="dashed" icon={<PlusOutlined />} onClick={() => handleEditProduct(parentProduct)}>
              Manage Variants in Editor
            </Button>
          </Space>
        </Flex>
        <Table
          rowKey="id"
          columns={variantColumns}
          dataSource={variants}
          pagination={false}
          size="small"
          bordered
        />
      </div>
    );
  };

  // Main Products Table Columns
  const columns = [
    {
      title: 'Image',
      dataIndex: 'image',
      key: 'image',
      width: 65,
      align: 'center',
      render: (img, record) => (
        <div
          onClick={() => {
            setDetailProduct(record);
            setIsDetailModalOpen(true);
          }}
          style={{
            width: 44,
            height: 44,
            borderRadius: 6,
            overflow: 'hidden',
            cursor: 'pointer',
            border: `1px solid ${adminTheme.border}`,
            margin: '0 auto',
            background: adminTheme.cardMuted,
          }}
        >
          <img
            src={img || '/assets/uploads/no_image.png'}
            alt={record.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = '/assets/uploads/no_image.png';
            }}
          />
        </div>
      ),
    },
    {
      title: t('code', 'Code / SKU'),
      dataIndex: 'code',
      key: 'code',
      width: 130,
      sorter: (a, b) => (a.code || '').localeCompare(b.code || ''),
      render: (code, record) => (
        <div>
          <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#2563eb' }}>
            {code || 'N/A'}
          </span>
          {record.barcode && record.barcode !== code && (
            <div style={{ fontSize: 10, color: '#64748b', fontFamily: 'monospace' }}>
              BC: {record.barcode}
            </div>
          )}
        </div>
      ),
    },
    {
      title: t('name', 'Product Name'),
      dataIndex: 'name',
      key: 'name',
      width: 250,
      sorter: (a, b) => (a.name || '').localeCompare(b.name || ''),
      render: (name, record) => {
        const variantCount = record.variant_count ?? (record.variants ? record.variants.length : 0);
        return (
          <div>
            <a
              onClick={() => {
                setDetailProduct(record);
                setIsDetailModalOpen(true);
              }}
              style={{ fontWeight: 700, color: adminTheme.text, fontSize: 13 }}
            >
              {name}
            </a>
            {record.second_name && (
              <div style={{ fontSize: 11, color: '#64748b' }}>{record.second_name}</div>
            )}
            <div style={{ marginTop: 2, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              <Tag color="blue" style={{ fontSize: 10, borderRadius: 4, padding: '0 4px', textTransform: 'capitalize' }}>
                {record.type || 'Standard'}
              </Tag>
              {variantCount > 0 ? (
                <Tag color="purple" style={{ fontSize: 10, borderRadius: 4, padding: '0 4px' }}>
                  {variantCount} Variants
                </Tag>
              ) : (
                <Tag color="default" style={{ fontSize: 10, borderRadius: 4, padding: '0 4px' }}>
                  Single SKU
                </Tag>
              )}
              {record.badge && (
                <Tag color="volcano" style={{ fontSize: 10, borderRadius: 4, padding: '0 4px' }}>
                  {record.badge}
                </Tag>
              )}
            </div>
          </div>
        );
      },
    },
    {
      title: 'Store (ហាង)',
      dataIndex: 'billerName',
      key: 'billerName',
      width: 170,
      render: (billerName, record) => {
        const storeLabel =
          billerName ||
          record.biller_name ||
          record.storeName ||
          record.shopName ||
          'Aura Specialty Coffee';
        return (
          <Tag
            color="geekblue"
            icon={<ShopOutlined />}
            style={{ borderRadius: 6, fontWeight: 600, fontSize: 11.5 }}
          >
            {storeLabel}
          </Tag>
        );
      },
    },
    {
      title: t('category', 'Category'),
      dataIndex: 'category_name',
      key: 'category_name',
      width: 130,
      render: (cat, record) => <span style={{ fontWeight: 600 }}>{cat || record.category || 'General'}</span>,
    },
    {
      title: 'Brand',
      dataIndex: 'brand_name',
      key: 'brand_name',
      width: 110,
      render: (brand, record) => <span style={{ color: adminTheme.subtext, fontWeight: 600 }}>{brand || record.brand || '—'}</span>,
    },
    {
      title: t('unit', 'Unit'),
      dataIndex: 'unit_name',
      key: 'unit_name',
      width: 80,
      align: 'center',
      render: (unit, record) => <Tag style={{ borderRadius: 4 }}>{unit || record.unit || 'Pcs'}</Tag>,
    },
    {
      title: t('cost', 'Cost'),
      dataIndex: 'cost',
      key: 'cost',
      width: 100,
      align: 'right',
      sorter: (a, b) => (Number(a.cost) || 0) - (Number(b.cost) || 0),
      render: (cost) => (
        <span style={{ color: '#0f172a', fontWeight: 700, fontSize: 12 }}>
          {formatCurrency(Number(cost) || 0)}
        </span>
      ),
    },
    {
      title: t('price', 'Price'),
      dataIndex: 'price',
      key: 'price',
      width: 120,
      align: 'right',
      sorter: (a, b) => (Number(a.price) || 0) - (Number(b.price) || 0),
      render: (price, record) => {
        const isPromo = Boolean(record.promotion && record.promo_price);
        return (
          <div style={{ textAlign: 'right' }}>
            {isPromo ? (
              <div>
                <span style={{ fontWeight: 800, color: '#d97706', fontSize: 13.5 }}>
                  {formatCurrency(record.promo_price)}
                </span>
                <div style={{ fontSize: 10, color: '#94a3b8', textDecoration: 'line-through' }}>
                  {formatCurrency(price || 0)}
                </div>
              </div>
            ) : (
              <span style={{ fontWeight: 800, color: '#16a34a', fontSize: 13.5 }}>
                {formatCurrency(price || 0)}
              </span>
            )}
          </div>
        );
      },
    },
    {
      title: t('quantity', 'Total Stock'),
      dataIndex: 'quantity',
      key: 'quantity',
      width: 120,
      align: 'right',
      sorter: (a, b) => (a.quantity ?? a.stockCount ?? 0) - (b.quantity ?? b.stockCount ?? 0),
      render: (qty, record) => {
        const isServiceOrDigital = record.type === 'service' || record.type === 'digital';
        const isUntrackedService = isServiceOrDigital && Number(record.track_quantity) === 0;
        if (isUntrackedService) {
          return (
            <div style={{ textAlign: 'right' }}>
              <Tag color="purple" style={{ margin: 0, fontWeight: 700, borderRadius: 4 }}>
                Service
              </Tag>
              <div style={{ fontSize: 10, color: '#6366f1', fontWeight: 600, marginTop: 2 }}>
                No Qty Check
              </div>
            </div>
          );
        }
        const count = Number(qty ?? record.stockCount ?? 0);
        const alertQty = Number(record.alert_quantity ?? record.alertQuantity ?? 10);
        const isOversold = count < 0;
        const isOut = count === 0;
        const isLow = count > 0 && count <= alertQty;

        return (
          <div style={{ textAlign: 'right' }}>
            <span
              style={{
                fontWeight: 800,
                fontSize: 13,
                color: isOversold || isOut ? '#dc2626' : isLow ? '#ea580c' : '#16a34a',
                padding: '2px 7px',
                borderRadius: 4,
                background: isOversold ? '#fecaca' : isOut ? '#fee2e2' : isLow ? '#ffedd5' : 'transparent',
                border: isOversold ? '1px solid #f87171' : 'none',
              }}
            >
              {count}
            </span>
            {isOversold ? (
              <div style={{ fontSize: 10, color: '#b91c1c', fontWeight: 700, marginTop: 2 }}>
                Oversold
              </div>
            ) : isOut ? (
              <div style={{ fontSize: 10, color: '#dc2626', fontWeight: 700, marginTop: 2 }}>
                Out of Stock
              </div>
            ) : isLow ? (
              <div style={{ fontSize: 10, color: '#ea580c', fontWeight: 700, marginTop: 2 }}>
                ⚠️ Low Stock
              </div>
            ) : null}
          </div>
        );
      },
    },
    {
      title: 'Warehouse Distribution',
      key: 'warehouse_breakdown',
      width: 215,
      render: (_, record) => {
        const breakdown = record.warehouse_stock;
        if (Array.isArray(breakdown) && breakdown.length > 0) {
          return (
            <div style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3, minWidth: 165 }}>
              {breakdown.map((w) => {
                const wQty = Number(w.quantity) || 0;
                return (
                  <div
                    key={w.warehouse_id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <span
                      style={{
                        color: '#64748b',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {w.warehouse_name || `WH ${w.warehouse_id}`}:
                    </span>
                    <strong
                      style={{
                        color: wQty < 0 ? '#dc2626' : wQty === 0 ? '#64748b' : '#0284c7',
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                      }}
                    >
                      {wQty}
                    </strong>
                  </div>
                );
              })}
            </div>
          );
        }
        return <span style={{ color: '#94a3b8', fontSize: 11 }}>Aggregated Stock</span>;
      },
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      align: 'center',
      render: (status) => (
        <Tag color={status !== 0 ? 'success' : 'error'} style={{ borderRadius: 4 }}>
          {status !== 0 ? 'Active' : 'Archived'}
        </Tag>
      ),
    },
    {
      title: t('actions', 'Actions'),
      key: 'actions',
      width: 100,
      align: 'center',
      render: (_, record) => {
        const actionItems = [
          {
            key: 'view',
            icon: <EyeOutlined />,
            label: 'Product Details',
            onClick: () => {
              setDetailProduct(record);
              setIsDetailModalOpen(true);
            },
          },
          {
            key: 'edit',
            icon: <EditOutlined style={{ color: '#2563eb' }} />,
            label: 'Edit Product & Variants',
            onClick: () => handleEditProduct(record),
          },
          {
            key: 'duplicate',
            icon: <CopyOutlined style={{ color: '#d97706' }} />,
            label: 'Duplicate Product',
            onClick: () => handleDuplicateProduct(record.id),
          },
          {
            key: 'receive',
            icon: <ArrowDownOutlined style={{ color: '#16a34a' }} />,
            label: 'Receive Stock',
            onClick: () => handleOpenReceive(record),
          },
          {
            key: 'issue',
            icon: <ArrowUpOutlined style={{ color: '#dc2626' }} />,
            label: 'Issue Stock',
            onClick: () => handleOpenIssue(record),
          },
          {
            key: 'adjust',
            icon: <SettingOutlined style={{ color: '#f59e0b' }} />,
            label: 'Stock Adjustment',
            onClick: () => handleOpenAdjustment(record),
          },
          {
            key: 'transfer',
            icon: <SwapOutlined style={{ color: '#7c3aed' }} />,
            label: 'Transfer Stock',
            onClick: () => handleOpenTransfer(record),
          },
          {
            key: 'barcode',
            icon: <BarcodeOutlined style={{ color: '#059669' }} />,
            label: 'Print Barcode Label',
            onClick: () => handleOpenBarcodePrint([record]),
          },
          {
            type: 'divider',
          },
          {
            key: 'delete',
            icon: <DeleteOutlined style={{ color: '#dc2626' }} />,
            danger: true,
            label: 'Delete / Archive Product',
            onClick: () => handleDeleteProduct(record.id),
          },
        ];

        return <TableActionDropdown items={actionItems} />;
      },
    },
  ];

  // Actions menu for the top-right Tasks icon
  const taskMenuItems = [
    {
      key: 'add',
      icon: <PlusOutlined style={{ color: '#16a34a' }} />,
      label: t('add_product', 'Add Product with Variants'),
      onClick: handleOpenAddProduct,
    },
    {
      key: 'import_excel',
      icon: <UploadOutlined style={{ color: '#059669' }} />,
      label: t('import_products', 'Import Products (Excel/CSV)'),
      onClick: () => setPageMode('import'),
    },
    {
      key: 'receive_stock',
      icon: <ArrowDownOutlined style={{ color: '#16a34a' }} />,
      label: 'Receive Stock Voucher',
      onClick: () => handleOpenReceive(),
    },
    {
      key: 'transfer_stock',
      icon: <SwapOutlined style={{ color: '#7c3aed' }} />,
      label: 'Transfer Between Warehouses',
      onClick: () => handleOpenTransfer(),
    },
    {
      key: 'adjust_stock',
      icon: <ToolOutlined style={{ color: '#f59e0b' }} />,
      label: 'Stock Quantity Adjustment',
      onClick: () => handleOpenAdjustment(),
    },
    {
      key: 'update_price',
      icon: <FileExcelOutlined style={{ color: '#2563eb' }} />,
      label: t('update_price_bulk', 'Update Price (Bulk)'),
      onClick: () => setIsBulkPriceModalOpen(true),
    },
    {
      key: 'print_barcodes',
      icon: <PrinterOutlined style={{ color: '#0284c7' }} />,
      label: t('print_barcodes', 'Print Barcode Labels'),
      onClick: () => handleOpenBarcodePrint(),
    },
    {
      key: 'export_excel',
      icon: <FileExcelOutlined style={{ color: '#16a34a' }} />,
      label: t('export_excel', 'Export to Excel (CSV)'),
      onClick: handleExportExcel,
    },
    {
      type: 'divider',
    },
    {
      key: 'delete_bulk',
      icon: <DeleteOutlined style={{ color: '#dc2626' }} />,
      danger: true,
      label: t('delete_selected_products', 'Delete Selected Products'),
      onClick: handleBulkDelete,
    },
  ];

  // Stores (ហាង / Billers) dropdown menu
  const storeMenuItems = [
    {
      key: 'all',
      icon: <ShopOutlined />,
      label: 'All Stores (គ្រប់ហាងទាំងអស់)',
      onClick: () => setFilterBiller('all'),
    },
    { type: 'divider' },
    ...billersList.map((b) => ({
      key: String(b.id),
      icon: <ShopOutlined style={{ color: '#2563eb' }} />,
      label: b.company || b.name,
      onClick: () => setFilterBiller(String(b.id)),
    })),
  ];

  // Warehouses dropdown menu
  const warehouseMenuItems = [
    {
      key: 'all',
      icon: <ApartmentOutlined />,
      label: t('all_warehouses', 'All Warehouses'),
      onClick: () => setFilterWarehouse('all'),
    },
    { type: 'divider' },
    ...warehousesList.map((wh) => ({
      key: String(wh.id),
      icon: <ShopOutlined />,
      label: wh.name,
      onClick: () => setFilterWarehouse(String(wh.id)),
    })),
  ];

  if (pageMode === 'add') {
    return (
      <BpasAddProductPage
        onBack={() => {
          setPageMode('list');
          setEditingRecord(null);
          navigate('/admins/products', { replace: true });
          fetchLiveProducts();
        }}
        editProduct={editingRecord}
      />
    );
  }

  if (pageMode === 'import') {
    return (
      <BpasImportExcelPage
        onBack={() => {
          setPageMode('list');
          navigate('/admins/products', { replace: true });
          fetchLiveProducts();
        }}
      />
    );
  }

  if (pageMode === 'barcode') {
    return (
      <BpasPrintBarcodesPage
        onBack={() => {
          setPageMode('list');
          navigate('/admins/products', { replace: true });
        }}
        preselectedItems={barcodeSelectedItems}
      />
    );
  }

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Main Workspace Container */}
      <Card
        style={{
          borderRadius: 14,
          border: `1px solid ${adminTheme.border}`,
          boxShadow: '0 4px 18px rgba(0,0,0,0.03)',
        }}
        styles={{
          header: {
            background: adminTheme.cardMuted,
            borderBottom: `1px solid ${adminTheme.border}`,
            padding: '14px 20px',
          },
          body: {
            padding: '20px',
          },
        }}
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {activeTab === 'products' && <BarcodeOutlined style={{ color: '#2563eb', fontSize: 20 }} />}
            {activeTab === 'attributes' && <TagsOutlined style={{ color: '#2563eb', fontSize: 20 }} />}
            {activeTab === 'warehouse-stock' && <ApartmentOutlined style={{ color: '#2563eb', fontSize: 20 }} />}
            {activeTab === 'movements' && <HistoryOutlined style={{ color: '#2563eb', fontSize: 20 }} />}
            {activeTab === 'quantity-adjustments' && <ToolOutlined style={{ color: '#2563eb', fontSize: 20 }} />}
            {(activeTab === 'stock-counts' || activeTab === 'stock_counts') && <CheckSquareOutlined style={{ color: '#2563eb', fontSize: 20 }} />}
            {activeTab === 'transfers' && <SwapOutlined style={{ color: '#2563eb', fontSize: 20 }} />}
            {(activeTab === 'stock-received' || activeTab === 'stock_received') && <InboxOutlined style={{ color: '#2563eb', fontSize: 20 }} />}
            {activeTab === 'consignments' && <ShopOutlined style={{ color: '#2563eb', fontSize: 20 }} />}
            {(activeTab === 'rewards-exchange' || activeTab === 'rewards_exchange') && <GiftOutlined style={{ color: '#d97706', fontSize: 20 }} />}
            {(activeTab === 'purchase-requests' || activeTab === 'purchase_requests') && <ShoppingCartOutlined style={{ color: '#2563eb', fontSize: 20 }} />}
            {(activeTab === 'purchase-orders' || activeTab === 'purchase_orders') && <FileTextOutlined style={{ color: '#059669', fontSize: 20 }} />}
            {(activeTab === 'cost-adjustments' || activeTab === 'cost_adjustments') && <DollarOutlined style={{ color: '#2563eb', fontSize: 20 }} />}
            {(activeTab === 'using-stock' || activeTab === 'using_stock') && <FileTextOutlined style={{ color: '#2563eb', fontSize: 20 }} />}

            <span style={{ fontSize: 17, fontWeight: 800, color: '#2563eb' }}>
              {activeTab === 'products' && `Products Inventory (${filterWarehouse === 'all' ? 'All Warehouses' : warehousesList.find((w) => String(w.id) === filterWarehouse)?.name || 'Selected Warehouse'})`}
              {activeTab === 'attributes' && 'Reusable Product Attributes & Values Manager'}
              {activeTab === 'warehouse-stock' && 'Live Warehouse Stock Balance by Variant'}
              {activeTab === 'movements' && 'Stock Movement Audit Ledger'}
              {activeTab === 'quantity-adjustments' && 'Inventory Quantity Adjustments'}
              {(activeTab === 'stock-counts' || activeTab === 'stock_counts') && 'Stock Counts & Physical Inventory Audits'}
              {activeTab === 'transfers' && 'Warehouse Stock Transfers'}
              {(activeTab === 'stock-received' || activeTab === 'stock_received') && 'Stock Received Management (Goods Received Note / GRN)'}
              {activeTab === 'consignments' && 'Customer Consignments Management & Sales Reconciliation'}
              {(activeTab === 'rewards-exchange' || activeTab === 'rewards_exchange') && 'Rewards Exchange & Customer Point Redemptions'}
              {(activeTab === 'purchase-requests' || activeTab === 'purchase_requests') && 'Purchase Requests Management (Department Requisition)'}
              {(activeTab === 'purchase-orders' || activeTab === 'purchase_orders') && 'Purchase Orders Management (Vendor Procurement)'}
              {(activeTab === 'cost-adjustments' || activeTab === 'cost_adjustments') && 'Inventory Cost Adjustments & Valuation'}
              {(activeTab === 'using-stock' || activeTab === 'using_stock') && 'Using Stock Management (Material & Internal Consumption)'}
            </span>
          </div>
        }
        extra={
          <Space size={10}>
            {activeTab === 'products' && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={handleOpenAddProduct}
                style={{ fontWeight: 700, background: '#16a34a', borderColor: '#16a34a' }}
              >
                {t('add_product', 'Add Product')}
              </Button>
            )}

            {activeTab === 'products' && (
              <Button
                icon={<SyncOutlined spin={isSyncing} />}
                onClick={() => fetchLiveProducts()}
                loading={isSyncing}
                style={{
                  fontWeight: 700,
                  borderRadius: 8,
                }}
              >
                {isSyncing ? 'Syncing...' : 'Sync Catalog'}
              </Button>
            )}

            {activeTab === 'products' && (
              <Tooltip title={showFilterDrawer ? t('hide_filters', 'Hide Filters') : t('show_advanced_filters', 'Show Advanced Filters')}>
                <Button
                  type="text"
                  icon={showFilterDrawer ? <UpOutlined /> : <DownOutlined />}
                  onClick={() => setShowFilterDrawer(!showFilterDrawer)}
                  style={{
                    fontWeight: 700,
                    color: showFilterDrawer ? '#2563eb' : adminTheme.subtext,
                    border: `1px solid ${adminTheme.border}`,
                    borderRadius: 8,
                  }}
                >
                  {showFilterDrawer ? t('collapse_filters', 'Collapse Filters') : t('filter_products', 'Filter Products')}
                </Button>
              </Tooltip>
            )}

            {activeTab === 'products' && (
              <Dropdown menu={{ items: storeMenuItems }} trigger={['click']}>
                <Button
                  style={{
                    fontWeight: 700,
                    borderRadius: 8,
                    borderColor: filterBiller !== 'all' ? '#2563eb' : undefined,
                    color: filterBiller !== 'all' ? '#2563eb' : undefined,
                  }}
                  icon={<ShopOutlined />}
                >
                  {filterBiller === 'all'
                    ? 'All Stores (ហាង)'
                    : billersList.find((b) => String(b.id) === String(filterBiller))?.company ||
                      billersList.find((b) => String(b.id) === String(filterBiller))?.name ||
                      'Selected Store'}{' '}
                  <DownOutlined style={{ fontSize: 10 }} />
                </Button>
              </Dropdown>
            )}

            <Dropdown menu={{ items: warehouseMenuItems }} trigger={['click']}>
              <Button style={{ fontWeight: 700, borderRadius: 8 }} icon={<ApartmentOutlined />}>
                {t('warehouses', 'Warehouses')} <DownOutlined style={{ fontSize: 10 }} />
              </Button>
            </Dropdown>

            <Dropdown menu={{ items: taskMenuItems }} trigger={['click']} placement="bottomRight">
              <Button
                type="primary"
                style={{
                  fontWeight: 800,
                  borderRadius: 8,
                  background: '#2563eb',
                }}
                icon={<SettingOutlined />}
              >
                {t('actions', 'Actions')} <DownOutlined style={{ fontSize: 10 }} />
              </Button>
            </Dropdown>
          </Space>
        }
      >
        {/* Collapsible Filter Bar */}
        {showFilterDrawer && activeTab === 'products' && (
          <div
            style={{
              padding: '16px 20px',
              borderRadius: 12,
              background: adminTheme.cardMuted,
              border: `1px solid ${adminTheme.border}`,
              marginBottom: 20,
            }}
          >
            <Row gutter={[16, 16]} align="bottom">
              <Col xs={24} sm={12} md={6}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: adminTheme.text, display: 'block', marginBottom: 6 }}>
                    Product Name / SKU / Barcode:
                  </label>
                  <Input
                    placeholder="Search name, code, sku..."
                    prefix={<SearchOutlined />}
                    value={filterSearch}
                    onChange={(e) => setFilterSearch(e.target.value)}
                    allowClear
                  />
                </div>
              </Col>
              <Col xs={12} sm={6} md={4}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: adminTheme.text, display: 'block', marginBottom: 6 }}>
                    Store / Shop (ហាង):
                  </label>
                  <Select
                    value={filterBiller}
                    onChange={setFilterBiller}
                    style={{ width: '100%' }}
                  >
                    <Option value="all">All Stores (គ្រប់ហាង)</Option>
                    {billersList.map((b) => (
                      <Option key={b.id} value={String(b.id)}>
                        {b.company || b.name}
                      </Option>
                    ))}
                  </Select>
                </div>
              </Col>
              <Col xs={12} sm={6} md={4}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: adminTheme.text, display: 'block', marginBottom: 6 }}>
                    Category:
                  </label>
                  <Select
                    value={filterCategory}
                    onChange={setFilterCategory}
                    style={{ width: '100%' }}
                  >
                    <Option value="all">All Categories</Option>
                    {categoriesList.map((cat) => (
                      <Option key={cat.id || cat.name} value={cat.id || cat.name}>
                        {cat.name}
                      </Option>
                    ))}
                  </Select>
                </div>
              </Col>
              <Col xs={12} sm={6} md={4}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: adminTheme.text, display: 'block', marginBottom: 6 }}>
                    Brand:
                  </label>
                  <Select
                    value={filterBrand}
                    onChange={setFilterBrand}
                    style={{ width: '100%' }}
                  >
                    <Option value="all">All Brands</Option>
                    {brandsList.map((b) => (
                      <Option key={b.id || b.name} value={b.id || b.name}>
                        {b.name}
                      </Option>
                    ))}
                  </Select>
                </div>
              </Col>
              <Col xs={12} sm={6} md={3}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: adminTheme.text, display: 'block', marginBottom: 6 }}>
                    Type:
                  </label>
                  <Select
                    value={filterType}
                    onChange={setFilterType}
                    style={{ width: '100%' }}
                  >
                    <Option value="all">All Types</Option>
                    <Option value="standard">Standard</Option>
                    <Option value="combo">Combo</Option>
                    <Option value="digital">Digital</Option>
                    <Option value="service">Service</Option>
                  </Select>
                </div>
              </Col>
              <Col xs={12} sm={6} md={4}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: adminTheme.text, display: 'block', marginBottom: 6 }}>
                    Stock Status:
                  </label>
                  <Select
                    value={filterStockStatus}
                    onChange={setFilterStockStatus}
                    style={{ width: '100%' }}
                  >
                    <Option value="all">All Inventory</Option>
                    <Option value="in_stock">Healthy Stock</Option>
                    <Option value="low_stock">Low Stock (Under Alert)</Option>
                    <Option value="out_of_stock">Out of Stock</Option>
                  </Select>
                </div>
              </Col>
              <Col xs={12} sm={6} md={3}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: adminTheme.text, display: 'block', marginBottom: 6 }}>
                    Warehouse:
                  </label>
                  <Select
                    value={filterWarehouse}
                    onChange={setFilterWarehouse}
                    style={{ width: '100%' }}
                  >
                    <Option value="all">All Warehouses</Option>
                    {warehousesList.map((wh) => (
                      <Option key={wh.id} value={String(wh.id)}>
                        {wh.name}
                      </Option>
                    ))}
                  </Select>
                </div>
              </Col>
            </Row>

            <Flex justify="flex-end" style={{ marginTop: 14 }} gap={10}>
              <Button
                onClick={() => {
                  setFilterSearch('');
                  setFilterCategory('all');
                  setFilterBrand('all');
                  setFilterType('all');
                  setFilterWarehouse('all');
                  setFilterStockStatus('all');
                }}
              >
                Reset Filters
              </Button>
              <Button
                type="primary"
                icon={<FilterOutlined />}
                onClick={() => {
                  setShowFilterDrawer(false);
                  fetchLiveProducts();
                }}
                style={{ fontWeight: 700 }}
              >
                Apply Filters ({filteredProducts.length} Results)
              </Button>
            </Flex>
          </div>
        )}

        {/* TAB 1: Products Table with Expandable Variants */}
        {activeTab === 'products' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span style={{ fontSize: 13, color: adminTheme.subtext }}>
                Showing <strong>{filteredProducts.length}</strong> products in catalog
                {selectedRowKeys.length > 0 && ` (${selectedRowKeys.length} selected)`}
              </span>

              {selectedRowKeys.length > 0 && (
                <Space size={8}>
                  <Button
                    size="small"
                    icon={<PrinterOutlined />}
                    onClick={() => handleOpenBarcodePrint()}
                  >
                    Print Labels ({selectedRowKeys.length})
                  </Button>
                  <Button
                    size="small"
                    icon={<FileExcelOutlined />}
                    onClick={handleExportExcel}
                  >
                    Export Selected
                  </Button>
                  <Popconfirm
                    title="Delete selected products?"
                    description="Products referenced by transactions will be safely archived instead of deleted."
                    onConfirm={handleBulkDelete}
                    okText="Yes, delete / archive"
                    cancelText="Cancel"
                    okButtonProps={{ danger: true }}
                  >
                    <Button size="small" danger icon={<DeleteOutlined />}>
                      Delete / Archive ({selectedRowKeys.length})
                    </Button>
                  </Popconfirm>
                </Space>
              )}
            </div>

            <Table
              rowKey="id"
              loading={isSyncing}
              columns={columns}
              dataSource={filteredProducts}
              onRow={buildDetailRowProps((record) => {
                setDetailProduct(record);
                setIsDetailModalOpen(true);
              })}
              expandable={{
                expandedRowRender,
                rowExpandable: (record) => (record.variants && record.variants.length > 0) || (record.variant_count && record.variant_count > 0),
              }}
              rowSelection={{
                selectedRowKeys,
                onChange: (keys, rows) => {
                  setSelectedRowKeys(keys);
                  setSelectedRows((rows || []).filter(Boolean));
                },
              }}
              pagination={{
                pageSize: 15,
                showSizeChanger: true,
                pageSizeOptions: ['10', '15', '25', '50', '100'],
                showTotal: (total, range) => `${range[0]}-${range[1]} of ${total} items`,
              }}
              scroll={{ x: 1350 }}
              size="middle"
            />
          </div>
        )}

        {/* TAB 2: Reusable Attributes & Values Manager */}
        {activeTab === 'attributes' && (
          <div>
            <Alert
              type="info"
              showIcon
              message="Manage reusable product attributes (e.g. Color, Size, Material, Style) and their valid options. These attributes are used by the Cartesian Variant Combination Generator when creating or editing products."
              style={{ marginBottom: 16 }}
            />
            <Row gutter={[20, 20]}>
              <Col xs={24} md={8}>
                <Card
                  title={<span style={{ fontWeight: 800 }}>Product Attributes</span>}
                  extra={
                    <Button
                      type="primary"
                      size="small"
                      icon={<PlusOutlined />}
                      onClick={() => {
                        attrForm.resetFields();
                        setIsAddAttrModalOpen(true);
                      }}
                    >
                      Add Attribute
                    </Button>
                  }
                  style={{ borderRadius: 10, border: `1px solid ${adminTheme.border}` }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {attributesList.map((attr) => {
                      const isSelected = selectedAttribute?.id === attr.id;
                      return (
                        <div
                          key={attr.id}
                          onClick={() => {
                            setSelectedAttribute(attr);
                            fetchAttributeValues(attr.id);
                          }}
                          style={{
                            padding: '10px 14px',
                            borderRadius: 8,
                            cursor: 'pointer',
                            background: isSelected ? '#eff6ff' : '#f8fafc',
                            border: `1px solid ${isSelected ? '#3b82f6' : '#e2e8f0'}`,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <div>
                            <strong style={{ color: isSelected ? '#1d4ed8' : '#1e293b' }}>{attr.name}</strong>
                            <div style={{ fontSize: 11, color: '#64748b' }}>Code: {attr.code || attr.name.toLowerCase()}</div>
                          </div>
                          <Tag color={isSelected ? 'blue' : 'default'}>
                            {attr.values_count ?? 'Options'}
                          </Tag>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              </Col>

              <Col xs={24} md={16}>
                <Card
                  title={
                    <span style={{ fontWeight: 800 }}>
                      Attribute Values for: <span style={{ color: '#2563eb' }}>{selectedAttribute?.name || 'Select an Attribute'}</span>
                    </span>
                  }
                  extra={
                    <Button
                      type="primary"
                      size="small"
                      icon={<PlusOutlined />}
                      disabled={!selectedAttribute}
                      onClick={() => {
                        attrValForm.resetFields();
                        setIsAddAttrValModalOpen(true);
                      }}
                    >
                      Add Value Option
                    </Button>
                  }
                  style={{ borderRadius: 10, border: `1px solid ${adminTheme.border}` }}
                >
                  <ListBulkActionsBar
                    selectedCount={attrValSelection.selectedCount}
                    totalCount={attributeValuesList.length}
                    itemLabel="attribute values"
                    onExportSelected={() =>
                      attrValSelection.exportSelected({
                        columns: [
                          { title: 'Value Name', dataIndex: 'value' },
                          { title: 'Color / Hex Code', dataIndex: 'color_code' },
                          { title: 'Sort Order', dataIndex: 'sort_order' },
                        ],
                        fileName: 'aura_attribute_values',
                      })
                    }
                    onBulkDelete={
                      selectedAttribute
                        ? () =>
                            attrValSelection.runBulkDelete(
                              (id) => axios.delete(`/api/admin/attributes/${selectedAttribute.id}/values/${id}`, { headers: getAuthHeaders() }),
                              { onRefresh: () => fetchAttributeValues(selectedAttribute.id), entityLabel: 'attribute value' }
                            )
                        : undefined
                    }
                    bulkDeleting={attrValSelection.bulkDeleting}
                    onClear={attrValSelection.clearSelection}
                  />
                  <Table
                    rowKey="id"
                    rowSelection={attrValSelection.rowSelection}
                    dataSource={attributeValuesList}
                    pagination={false}
                    size="small"
                    columns={[
                      {
                        title: 'Value Name',
                        dataIndex: 'value',
                        key: 'value',
                        render: (val, r) => (
                          <Space>
                            {r.color_code && (
                              <span
                                style={{
                                  display: 'inline-block',
                                  width: 14,
                                  height: 14,
                                  borderRadius: '50%',
                                  background: r.color_code,
                                  border: '1px solid #cbd5e1',
                                }}
                              />
                            )}
                            <strong>{val || r.name}</strong>
                          </Space>
                        ),
                      },
                      {
                        title: 'Color / Hex Code',
                        dataIndex: 'color_code',
                        key: 'color_code',
                        render: (c) => (c ? <Tag color="default">{c}</Tag> : '—'),
                      },
                      {
                        title: 'Sort Order',
                        dataIndex: 'sort_order',
                        key: 'sort_order',
                        align: 'center',
                        render: (s) => s ?? 0,
                      },
                      {
                        title: 'Action',
                        key: 'action',
                        align: 'center',
                        width: 90,
                        render: (_, r) => (
                          <Popconfirm
                            title="Delete this attribute value?"
                            onConfirm={async () => {
                              try {
                                await axios.delete(`/api/admin/attributes/${selectedAttribute.id}/values/${r.id}`, { headers: getAuthHeaders() });
                                message.success('Attribute value deleted');
                                fetchAttributeValues(selectedAttribute.id);
                              } catch (err) {
                                message.error('Failed to delete value');
                              }
                            }}
                          >
                            <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                          </Popconfirm>
                        ),
                      },
                    ]}
                  />
                </Card>
              </Col>
            </Row>
          </div>
        )}

        {/* TAB 3: Warehouse Stock Breakdown */}
        {activeTab === 'warehouse-stock' && (
          <div>
            <Flex justify="space-between" align="center" style={{ marginBottom: 14 }}>
              <span style={{ fontSize: 13, color: adminTheme.subtext }}>
                Real-time stock balances across warehouses and product variants
              </span>
              <Button icon={<SyncOutlined spin={isWarehouseStockLoading} />} onClick={fetchWarehouseStock}>
                Refresh Balances
              </Button>
            </Flex>
            <ListBulkActionsBar
              selectedCount={warehouseStockSelection.selectedCount}
              totalCount={warehouseStockData.length}
              itemLabel="warehouse stock rows"
              onExportSelected={() =>
                warehouseStockSelection.exportSelected({
                  columns: [
                    { title: 'Warehouse', dataIndex: 'warehouse_name' },
                    { title: 'Product', dataIndex: 'product_name' },
                    { title: 'Variant Name', dataIndex: 'variant_name' },
                    { title: 'SKU / Barcode', exportValue: (r) => r.variant_sku || r.product_code || '' },
                    { title: 'Available Quantity', dataIndex: 'quantity' },
                    { title: 'Unit', exportValue: (r) => r.unit_name || 'Pcs' },
                    { title: 'Avg Unit Cost', exportValue: (r) => r.avg_cost || r.product_cost || 0 },
                    {
                      title: 'Stock Valuation',
                      exportValue: (r) =>
                        (Number(r.quantity || r.product_warehouse_quantity) || 0) *
                        (Number(r.avg_cost || r.product_cost) || 0),
                    },
                    { title: 'Alert Qty', dataIndex: 'alert_quantity' },
                  ],
                  fileName: 'aura_warehouse_stock',
                })
              }
              onClear={warehouseStockSelection.clearSelection}
            />
            <Table
              rowKey={(r) => r.unique_row_key || `${r.warehouse_id}_${r.product_id}_${r.variant_id || r.option_id || 0}_${r.wp_id || r.id || 'wh_p'}`}
              rowSelection={warehouseStockSelection.rowSelection}
              loading={isWarehouseStockLoading}
              dataSource={warehouseStockData}
              onRow={buildDetailRowProps((record) => {
                const pid = record.product_id || record.id;
                if (!pid) return;
                setDetailProduct({
                  id: pid,
                  name: record.product_name,
                  code: record.product_code || record.variant_sku,
                  cost: record.avg_cost || record.product_cost || 0,
                  price: record.price || 0,
                  quantity: record.quantity || 0,
                });
                setIsDetailModalOpen(true);
              })}
              columns={[
                {
                  title: 'Warehouse',
                  dataIndex: 'warehouse_name',
                  key: 'warehouse_name',
                  render: (w) => <strong style={{ color: '#0284c7' }}>{w}</strong>,
                },
                {
                  title: 'Product',
                  dataIndex: 'product_name',
                  key: 'product_name',
                  render: (p) => <span style={{ fontWeight: 700 }}>{p}</span>,
                },
                {
                  title: 'Variant Name',
                  dataIndex: 'variant_name',
                  key: 'variant_name',
                  render: (v) => (v ? <Tag color="purple">{v}</Tag> : <span style={{ color: '#94a3b8' }}>Parent SKU</span>),
                },
                {
                  title: 'SKU / Barcode',
                  key: 'sku',
                  render: (_, r) => (
                    <span style={{ fontFamily: 'monospace', fontSize: 11 }}>
                      {r.variant_sku || r.product_code || '—'}
                    </span>
                  ),
                },
                {
                  title: 'Available Quantity',
                  dataIndex: 'quantity',
                  key: 'quantity',
                  align: 'right',
                  sorter: (a, b) => (a.quantity || 0) - (b.quantity || 0),
                  render: (qty, r) => {
                    const count = Number(qty) || 0;
                    const alertQty = Number(r.alert_quantity || 10);
                    const isLow = count <= alertQty;
                    return (
                      <strong style={{ color: isLow ? '#dc2626' : '#16a34a', fontSize: 13 }}>
                        {count} {r.unit_name || 'Pcs'}
                      </strong>
                    );
                  },
                },
                {
                  title: 'Avg Unit Cost',
                  key: 'avg_cost',
                  align: 'right',
                  render: (_, r) => (
                    <span style={{ fontWeight: 600, color: '#0284c7' }}>
                      {formatCurrency(r.avg_cost || r.product_cost || 0)}
                    </span>
                  ),
                },
                {
                  title: 'Stock Valuation',
                  key: 'valuation',
                  align: 'right',
                  render: (_, r) => (
                    <strong style={{ color: '#059669' }}>
                      {formatCurrency((Number(r.quantity || r.product_warehouse_quantity) || 0) * (Number(r.avg_cost || r.product_cost) || 0))}
                    </strong>
                  ),
                },
                {
                  title: 'Alert Qty',
                  dataIndex: 'alert_quantity',
                  key: 'alert_quantity',
                  align: 'center',
                  render: (a) => <Tag color="warning">{a ?? 10}</Tag>,
                },
                {
                  title: 'Stock Health',
                  key: 'health',
                  align: 'center',
                  render: (_, r) => {
                    const count = Number(r.quantity) || 0;
                    const alertQty = Number(r.alert_quantity || 10);
                    if (count <= 0) return <Tag color="error">Out of Stock</Tag>;
                    if (count <= alertQty) return <Tag color="warning">Low Stock</Tag>;
                    return <Tag color="success">Healthy</Tag>;
                  },
                },
                {
                  title: 'Quick Operations',
                  key: 'ops',
                  align: 'center',
                  render: (_, r) => (
                    <Space size={4}>
                      <Button
                        size="small"
                        type="link"
                        onClick={() => handleOpenReceive({ id: r.product_id, name: r.product_name }, r.option_id ? { id: r.option_id, name: r.variant_name } : null)}
                      >
                        Receive
                      </Button>
                      <Button
                        size="small"
                        type="link"
                        onClick={() => handleOpenTransfer({ id: r.product_id, name: r.product_name }, r.option_id ? { id: r.option_id, name: r.variant_name } : null)}
                      >
                        Transfer
                      </Button>
                    </Space>
                  ),
                },
              ]}
              pagination={{ pageSize: 20 }}
            />
          </div>
        )}

        {/* TAB 4: Stock Movement Audit Ledger */}
        {activeTab === 'movements' && (
          <div>
            <Flex justify="space-between" align="center" wrap="wrap" gap={12} style={{ marginBottom: 14 }}>
              <span style={{ fontSize: 13, color: adminTheme.subtext }}>
                Complete immutable ledger trail of stock changes (Purchase Receives, GRN Stock Control, Issues, Adjustments, Transfers, Sales)
              </span>
              <Space wrap>
                <Input.Search
                  allowClear
                  placeholder="Search ref, PO, product, batch, rack..."
                  style={{ width: 230 }}
                  value={movementSearch}
                  onChange={(e) => setMovementSearch(e.target.value)}
                  onSearch={(val) => fetchMovements(val, movementTransactionFilter, movementBatchFilter, movementExpiryFilter)}
                />
                <Input
                  allowClear
                  placeholder="Batch / Lot No"
                  style={{ width: 135 }}
                  value={movementBatchFilter}
                  onChange={(e) => {
                    const v = e.target.value;
                    setMovementBatchFilter(v);
                    if (!v) fetchMovements(movementSearch, movementTransactionFilter, '', movementExpiryFilter);
                  }}
                  onPressEnter={() => fetchMovements(movementSearch, movementTransactionFilter, movementBatchFilter, movementExpiryFilter)}
                />
                <Select
                  style={{ width: 145 }}
                  value={movementExpiryFilter}
                  onChange={(val) => {
                    setMovementExpiryFilter(val);
                    fetchMovements(movementSearch, movementTransactionFilter, movementBatchFilter, val);
                  }}
                >
                  <Select.Option value="all">All Expiry</Select.Option>
                  <Select.Option value="has_expiry">Has Expiry Date</Select.Option>
                  <Select.Option value="expiring_soon">Expiring (30d)</Select.Option>
                  <Select.Option value="expired">Expired</Select.Option>
                </Select>
                <Select
                  style={{ width: 190 }}
                  value={movementTransactionFilter}
                  onChange={(val) => {
                    setMovementTransactionFilter(val);
                    fetchMovements(movementSearch, val, movementBatchFilter, movementExpiryFilter);
                  }}
                >
                  <Select.Option value="all">All Transactions</Select.Option>
                  <Select.Option value="Opening">Opening Stock</Select.Option>
                  <Select.Option value="Receives">Receives (From Purchase GRN)</Select.Option>
                  <Select.Option value="Purchases">Purchases (Direct)</Select.Option>
                  <Select.Option value="stock_received">Stock Received (Direct)</Select.Option>
                  <Select.Option value="Purchase Reversal">Purchase Reversal</Select.Option>
                  <Select.Option value="Sale">Sale</Select.Option>
                  <Select.Option value="POS">POS</Select.Option>
                  <Select.Option value="Sale Reversal">Sale Reversal</Select.Option>
                  <Select.Option value="transfer_in">Transfer In</Select.Option>
                  <Select.Option value="transfer_out">Transfer Out</Select.Option>
                  <Select.Option value="QuantityAdjustment">Quantity Adjustment</Select.Option>
                  <Select.Option value="using_stock">Using Stock</Select.Option>
                  <Select.Option value="Consignment">Consignment</Select.Option>
                  <Select.Option value="Reward">Reward Exchange</Select.Option>
                </Select>
                <Button
                  icon={stockHealthStatus?.healthy ? <CheckCircleOutlined style={{ color: '#16a34a' }} /> : <WarningOutlined />}
                  loading={isCheckingHealth}
                  onClick={checkStockHealth}
                >
                  Ledger Audit
                </Button>
                {stockHealthStatus && !stockHealthStatus.healthy && (
                  <Popconfirm
                    title="Rebuild all summary stock tables from aura_stock_movement?"
                    onConfirm={rebuildStockBalances}
                    okText="Rebuild Now"
                  >
                    <Button danger loading={isCheckingHealth}>
                      Fix Drift ({(stockHealthStatus.products?.drifted_products || 0) + (stockHealthStatus.warehouses_products?.drifted_warehouse_rows || 0) + (stockHealthStatus.variants?.drifted_variants || 0)})
                    </Button>
                  </Popconfirm>
                )}
                <Button onClick={() => setActiveTab('stock-received')}>
                  Stock Received (GRN)
                </Button>
                <Button icon={<SyncOutlined spin={isMovementsLoading} />} onClick={() => fetchMovements()}>
                  Refresh Ledger
                </Button>
              </Space>
            </Flex>
            <ListBulkActionsBar
              selectedCount={movementsSelection.selectedCount}
              totalCount={movementsData.length}
              itemLabel="stock movements"
              onExportSelected={() =>
                movementsSelection.exportSelected({
                  columns: [
                    { title: 'Date & Time', dataIndex: 'date' },
                    { title: 'Reference No', dataIndex: 'reference_no' },
                    { title: 'Movement Type', dataIndex: 'transaction' },
                    { title: 'Source Purchase', dataIndex: 'purchase_reference_no' },
                    { title: 'Warehouse', dataIndex: 'warehouse_name' },
                    { title: 'Rack', dataIndex: 'rack_code' },
                    { title: 'Product', dataIndex: 'product_name' },
                    { title: 'Variant', dataIndex: 'variant_name' },
                    { title: 'Batch No', dataIndex: 'batch_no' },
                    { title: 'Expiry', dataIndex: 'expiry' },
                    { title: 'Serial No', dataIndex: 'serial_no' },
                    { title: 'Quantity Change', dataIndex: 'quantity' },
                    { title: 'Balance After', dataIndex: 'balance_after' },
                    { title: 'Unit Cost', dataIndex: 'real_unit_cost' },
                  ],
                  fileName: 'aura_stock_movements',
                })
              }
              onClear={movementsSelection.clearSelection}
            />
            <Table
              rowKey="id"
              rowSelection={movementsSelection.rowSelection}
              loading={isMovementsLoading}
              dataSource={movementsData}
              scroll={{ x: 1380 }}
              columns={[
                {
                  title: 'Date & Time',
                  dataIndex: 'date',
                  key: 'date',
                  width: 155,
                  render: (dt, r) => {
                    const rawDate = dt || r.created_at || r.actual_date;
                    return <span style={{ fontSize: 12 }}>{rawDate ? new Date(rawDate).toLocaleString() : '—'}</span>;
                  },
                },
                {
                  title: 'Reference No',
                  dataIndex: 'reference_no',
                  key: 'reference_no',
                  width: 145,
                  render: (ref) => <strong style={{ color: '#2563eb', fontFamily: 'monospace' }}>{ref || '—'}</strong>,
                },
                {
                  title: 'Movement Type',
                  dataIndex: 'transaction',
                  key: 'transaction',
                  width: 145,
                  render: (tx, r) => {
                    const label = tx || r.type || 'Unknown';
                    const tStr = label.toLowerCase();
                    if (tStr.includes('reversal')) {
                      return <Tag color="red" icon={<ArrowUpOutlined />}>{label}</Tag>;
                    }
                    if (tStr.includes('receive') || tStr.includes('purchase') || tStr === 'transfer_in' || tStr === 'opening' || tStr === 'initial_stock' || tStr.includes('return')) {
                      return <Tag color="green" icon={<ArrowDownOutlined />}>{label}</Tag>;
                    }
                    if (tStr.includes('issue') || tStr.includes('sale') || tStr === 'pos' || tStr === 'transfer_out' || tStr === 'adjustment_sub' || tStr === 'using_stock' || tStr === 'consignment' || tStr === 'reward') {
                      return <Tag color="red" icon={<ArrowUpOutlined />}>{label}</Tag>;
                    }
                    if (tStr.includes('transfer')) {
                      return <Tag color="purple" icon={<SwapOutlined />}>{label}</Tag>;
                    }
                    return <Tag color="orange" icon={<ToolOutlined />}>{label}</Tag>;
                  },
                },
                {
                  title: 'Source / Lineage',
                  key: 'source',
                  width: 150,
                  render: (_, r) => {
                    if (r.purchase_reference_no) {
                      return (
                        <Tag
                          color="cyan"
                          style={{ cursor: 'pointer', fontSize: 11 }}
                          onClick={() => navigate(r.stock_received_id ? '/admins/stock-received' : '/admins/purchases')}
                        >
                          From Purchase: {r.purchase_reference_no}
                        </Tag>
                      );
                    }
                    if (r.stock_received_id) {
                      return (
                        <Tag
                          color="blue"
                          style={{ cursor: 'pointer', fontSize: 11 }}
                          onClick={() => navigate('/admins/stock-received')}
                        >
                          GRN #{r.stock_received_id}
                        </Tag>
                      );
                    }
                    return <span style={{ color: '#94a3b8', fontSize: 12 }}>—</span>;
                  },
                },
                {
                  title: 'Warehouse / Rack',
                  dataIndex: 'warehouse_name',
                  key: 'warehouse_name',
                  width: 165,
                  render: (w, r) => (
                    <div>
                      <div style={{ fontWeight: 500 }}>{w || 'Default Storage'}</div>
                      {(r.rack_code || r.rack_name) && (
                        <Tag color="geekblue" style={{ fontSize: 10.5, marginTop: 2 }}>
                          Rack: {r.rack_code || r.rack_name}
                        </Tag>
                      )}
                    </div>
                  ),
                },
                {
                  title: 'Product',
                  dataIndex: 'product_name',
                  key: 'product_name',
                  width: 210,
                  render: (p, r) => (
                    <div>
                      <span style={{ fontWeight: 600 }}>{p}</span>
                      {r.product_code && <div style={{ fontSize: 11, color: '#94a3b8' }}>SKU: {r.product_code}</div>}
                    </div>
                  ),
                },
                {
                  title: 'Variant',
                  dataIndex: 'variant_name',
                  key: 'variant_name',
                  width: 110,
                  render: (v) => (v ? <Tag color="purple">{v}</Tag> : <span style={{ color: '#94a3b8' }}>—</span>),
                },
                {
                  title: 'Batch / Expiry / Serial',
                  key: 'dimensions',
                  width: 165,
                  render: (_, r) => {
                    const hasAny = r.batch_no || r.expiry || r.serial_no;
                    if (!hasAny) return <span style={{ color: '#94a3b8', fontSize: 12 }}>—</span>;
                    let expColor = 'blue';
                    if (r.expiry) {
                      const days = Math.ceil((new Date(`${r.expiry}T00:00:00`).getTime() - Date.now()) / 86400000);
                      if (days < 0) expColor = 'red';
                      else if (days <= 30) expColor = 'orange';
                      else expColor = 'green';
                    }
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {r.batch_no && (
                          <Tag color="cyan" style={{ fontSize: 10.5, margin: 0, width: 'fit-content' }}>
                            Batch: {r.batch_no}
                          </Tag>
                        )}
                        {r.expiry && (
                          <Tag color={expColor} style={{ fontSize: 10.5, margin: 0, width: 'fit-content' }}>
                            Exp: {r.expiry}
                          </Tag>
                        )}
                        {r.serial_no && (
                          <Tag color="default" style={{ fontSize: 10.5, margin: 0, width: 'fit-content', fontFamily: 'monospace' }}>
                            SN: {r.serial_no}
                          </Tag>
                        )}
                      </div>
                    );
                  },
                },
                {
                  title: 'Quantity Change',
                  dataIndex: 'quantity',
                  key: 'quantity',
                  align: 'right',
                  width: 130,
                  render: (qty, r) => {
                    const q = Number(qty) || 0;
                    const uQty = Number(r.unit_quantity) || 0;
                    const tStr = String(r.transaction || r.type || '').toLowerCase();
                    const isNeg = q < 0 || (q > 0 && (tStr === 'stock_issued' || tStr === 'transfer_out' || tStr === 'adjustment_sub'));
                    const absQ = Math.abs(q);
                    return (
                      <div>
                        <strong style={{ color: isNeg ? '#dc2626' : '#16a34a', fontSize: 13 }}>
                          {isNeg ? `-${absQ}` : `+${absQ}`}
                        </strong>
                        {r.unit_code && Math.abs(uQty) > 0 && Math.abs(uQty) !== absQ && (
                          <div style={{ fontSize: 11, color: '#64748b' }}>
                            ({Math.abs(uQty)} {r.unit_code})
                          </div>
                        )}
                      </div>
                    );
                  },
                },
                {
                  title: 'Balance After',
                  dataIndex: 'balance_after',
                  key: 'balance_after',
                  align: 'right',
                  width: 115,
                  render: (bal) => {
                    if (bal === null || bal === undefined) {
                      return <span style={{ color: '#94a3b8', fontSize: 12 }}>—</span>;
                    }
                    const b = Number(bal);
                    return (
                      <strong
                        style={{
                          color: b < 0 ? '#dc2626' : b === 0 ? '#64748b' : '#0f172a',
                          background: b < 0 ? '#fee2e2' : 'transparent',
                          padding: b < 0 ? '1px 6px' : 0,
                          borderRadius: 4,
                          fontSize: 12.5,
                        }}
                      >
                        {b}
                      </strong>
                    );
                  },
                },
                {
                  title: 'Unit Cost',
                  dataIndex: 'real_unit_cost',
                  key: 'real_unit_cost',
                  align: 'right',
                  width: 105,
                  render: (c, r) => {
                    const val = c ?? r.unit_cost;
                    return val !== undefined && val !== null && Number(val) > 0 ? formatCurrency(val) : '—';
                  },
                },
              ]}
              pagination={{ pageSize: 25 }}
            />
          </div>
        )}

        {/* TAB 5: Stock Quantity Adjustments */}
        {(activeTab === 'quantity-adjustments' || activeTab === 'quantity_adjustments') && (
          <BpasQuantityAdjustmentsWorkspace embedded={true} />
        )}

        {/* TAB 6: Warehouse Transfers */}
        {activeTab === 'transfers' && (
          <BpasTransfersWorkspace embedded={true} />
        )}

        {/* TAB 7: Stock Usage / Using Stock */}
        {(activeTab === 'using-stock' || activeTab === 'using_stock') && (
          <BpasUsingStockWorkspace embedded={true} />
        )}

        {/* TAB 8: Stock Counts & Audits */}
        {(activeTab === 'stock-counts' || activeTab === 'stock_counts') && (
          <BpasStockCountsWorkspace
            embedded={true}
            onNavigateAdjustment={() => {
              setActiveTab('quantity-adjustments');
              navigate('/admins/products?tab=quantity-adjustments');
            }}
          />
        )}

        {/* TAB 9: Cost Adjustments & Valuation */}
        {(activeTab === 'cost-adjustments' || activeTab === 'cost_adjustments') && (
          <BpasCostAdjustmentsWorkspace embedded={true} />
        )}

        {/* TAB 10: Stock Received (GRN) */}
        {(activeTab === 'stock-received' || activeTab === 'stock_received') && (
          <BpasStockReceivedWorkspace embedded={true} />
        )}

        {/* TAB 11: Consignments Management */}
        {activeTab === 'consignments' && (
          <BpasConsignmentsWorkspace embedded={true} />
        )}

        {/* TAB 12: Rewards Exchange & Point Redemption */}
        {(activeTab === 'rewards-exchange' || activeTab === 'rewards_exchange') && (
          <BpasRewardsExchangeWorkspace embedded={true} />
        )}

        {/* TAB 13: Purchase Requests Management */}
        {(activeTab === 'purchase-requests' || activeTab === 'purchase_requests') && (
          <BpasPurchaseRequestsWorkspace embedded={true} />
        )}

        {/* TAB 14: Purchase Orders Management */}
        {(activeTab === 'purchase-orders' || activeTab === 'purchase_orders') && (
          <BpasPurchaseOrdersWorkspace embedded={true} />
        )}
      </Card>

      {/* MODAL: Receive Stock */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ArrowDownOutlined style={{ color: '#16a34a', fontSize: 20 }} />
            <span style={{ fontSize: 17, fontWeight: 800 }}>Receive Stock into Warehouse</span>
          </div>
        }
        open={isReceiveModalOpen}
        onCancel={() => setIsReceiveModalOpen(false)}
        onOk={handleSubmitReceive}
        width={560}
      >
        <Form form={receiveForm} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="warehouse_id" label="Warehouse" rules={[{ required: true }]}>
                <Select placeholder="Select warehouse">
                  {warehousesList.map((wh) => (
                    <Option key={wh.id} value={wh.id}>{wh.name}</Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="reference_no" label="Reference No" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="product_id" label="Product" rules={[{ required: true }]}>
            <Select
              showSearch
              placeholder="Select product"
              optionFilterProp="children"
              onChange={(pid) => {
                const prod = productsList.find((p) => p.id === pid);
                setOperationTargetProduct(prod);
                receiveForm.setFieldsValue({ option_id: null });
              }}
            >
              {productsList.map((p, idx) => (
                <Option key={`${p.id}-${idx}`} value={p.id}>{p.name} ({p.code})</Option>
              ))}
            </Select>
          </Form.Item>

          {operationTargetProduct?.variants && operationTargetProduct.variants.length > 0 && (
            <Form.Item name="option_id" label="Target Variant">
              <Select placeholder="Select variant (or leave blank for all)">
                {operationTargetProduct.variants.map((v) => (
                  <Option key={v.id} value={v.id}>{v.name} ({v.sku})</Option>
                ))}
              </Select>
            </Form.Item>
          )}

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="quantity" label="Quantity to Receive" rules={[{ required: true }]}>
                <InputNumber min={1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="unit_cost" label="Unit Cost ($)">
                <InputNumber min={0} step={0.1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="note" label="Receipt Note">
            <Input.TextArea rows={2} placeholder="Supplier invoice, shipping details..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* MODAL: Issue Stock */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ArrowUpOutlined style={{ color: '#dc2626', fontSize: 20 }} />
            <span style={{ fontSize: 17, fontWeight: 800 }}>Issue Stock from Warehouse</span>
          </div>
        }
        open={isIssueModalOpen}
        onCancel={() => setIsIssueModalOpen(false)}
        onOk={handleSubmitIssue}
        width={560}
      >
        <Form form={issueForm} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="warehouse_id" label="Warehouse" rules={[{ required: true }]}>
                <Select placeholder="Select warehouse">
                  {warehousesList.map((wh) => (
                    <Option key={wh.id} value={wh.id}>{wh.name}</Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="reference_no" label="Reference No" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="product_id" label="Product" rules={[{ required: true }]}>
            <Select
              showSearch
              placeholder="Select product"
              optionFilterProp="children"
              onChange={(pid) => {
                const prod = productsList.find((p) => p.id === pid);
                setOperationTargetProduct(prod);
                issueForm.setFieldsValue({ option_id: null });
              }}
            >
              {productsList.map((p, idx) => (
                <Option key={`${p.id}-${idx}`} value={p.id}>{p.name} ({p.code})</Option>
              ))}
            </Select>
          </Form.Item>

          {operationTargetProduct?.variants && operationTargetProduct.variants.length > 0 && (
            <Form.Item name="option_id" label="Target Variant">
              <Select placeholder="Select variant (or leave blank for all)">
                {operationTargetProduct.variants.map((v) => (
                  <Option key={v.id} value={v.id}>{v.name} ({v.sku})</Option>
                ))}
              </Select>
            </Form.Item>
          )}

          <Form.Item name="quantity" label="Quantity to Issue" rules={[{ required: true }]}>
            <InputNumber min={1} style={{ width: '100%' }} />
          </Form.Item>

          <Form.Item name="note" label="Discharge Note">
            <Input.TextArea rows={2} placeholder="Reason for issue, destination, authorization..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* MODAL: Stock Quantity Adjustment */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ToolOutlined style={{ color: '#ea580c', fontSize: 20 }} />
            <span style={{ fontSize: 17, fontWeight: 800 }}>Record Stock Quantity Adjustment</span>
          </div>
        }
        open={isAdjustmentModalOpen}
        onCancel={() => setIsAdjustmentModalOpen(false)}
        onOk={handleSubmitAdjustment}
        width={560}
      >
        <Form form={adjustmentForm} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="warehouse_id" label="Warehouse" rules={[{ required: true }]}>
                <Select placeholder="Select warehouse">
                  {warehousesList.map((wh) => (
                    <Option key={wh.id} value={wh.id}>{wh.name}</Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="reference_no" label="Reference No" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="type" label="Adjustment Type" rules={[{ required: true }]}>
                <Select>
                  <Option value="addition">Addition (+ Increase Stock)</Option>
                  <Option value="subtraction">Subtraction (- Decrease Stock)</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="reason" label="Audit Reason" rules={[{ required: true }]}>
                <Select>
                  <Option value="inventory_count">Inventory Cycle Count</Option>
                  <Option value="damaged">Damaged in Handling</Option>
                  <Option value="expired">Expired Goods</Option>
                  <Option value="loss">Loss / Missing</Option>
                  <Option value="found">Found Surplus</Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="product_id" label="Product" rules={[{ required: true }]}>
            <Select
              showSearch
              placeholder="Select product"
              optionFilterProp="children"
              onChange={(pid) => {
                const prod = productsList.find((p) => p.id === pid);
                setOperationTargetProduct(prod);
                adjustmentForm.setFieldsValue({ option_id: null });
              }}
            >
              {productsList.map((p, idx) => (
                <Option key={`${p.id}-${idx}`} value={p.id}>{p.name} ({p.code})</Option>
              ))}
            </Select>
          </Form.Item>

          {operationTargetProduct?.variants && operationTargetProduct.variants.length > 0 && (
            <Form.Item name="option_id" label="Target Variant">
              <Select placeholder="Select variant (or leave blank for all)">
                {operationTargetProduct.variants.map((v) => (
                  <Option key={v.id} value={v.id}>{v.name} ({v.sku})</Option>
                ))}
              </Select>
            </Form.Item>
          )}

          <Form.Item name="quantity" label="Quantity to Adjust" rules={[{ required: true }]}>
            <InputNumber min={1} style={{ width: '100%' }} />
          </Form.Item>

          <Form.Item name="note" label="Adjustment Note">
            <Input.TextArea rows={2} placeholder="Explain reason for discrepancy..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* MODAL: Warehouse Transfer */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <SwapOutlined style={{ color: '#7c3aed', fontSize: 20 }} />
            <span style={{ fontSize: 17, fontWeight: 800 }}>Create Inter-Warehouse Transfer</span>
          </div>
        }
        open={isTransferModalOpen}
        onCancel={() => setIsTransferModalOpen(false)}
        onOk={handleSubmitTransfer}
        width={580}
      >
        <Form form={transferForm} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="from_warehouse_id" label="Source Warehouse (From)" rules={[{ required: true }]}>
                <Select placeholder="Source">
                  {warehousesList.map((wh) => (
                    <Option key={wh.id} value={wh.id}>{wh.name}</Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="to_warehouse_id" label="Destination Warehouse (To)" rules={[{ required: true }]}>
                <Select placeholder="Destination">
                  {warehousesList.map((wh) => (
                    <Option key={wh.id} value={wh.id}>{wh.name}</Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="reference_no" label="Transfer Reference No" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="shipping" label="Shipping Charge ($)">
                <InputNumber min={0} step={1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="product_id" label="Product" rules={[{ required: true }]}>
            <Select
              showSearch
              placeholder="Select product"
              optionFilterProp="children"
              onChange={(pid) => {
                const prod = productsList.find((p) => p.id === pid);
                setOperationTargetProduct(prod);
                transferForm.setFieldsValue({ option_id: null });
              }}
            >
              {productsList.map((p, idx) => (
                <Option key={`${p.id}-${idx}`} value={p.id}>{p.name} ({p.code})</Option>
              ))}
            </Select>
          </Form.Item>

          {operationTargetProduct?.variants && operationTargetProduct.variants.length > 0 && (
            <Form.Item name="option_id" label="Target Variant">
              <Select placeholder="Select variant (or leave blank for all)">
                {operationTargetProduct.variants.map((v) => (
                  <Option key={v.id} value={v.id}>{v.name} ({v.sku})</Option>
                ))}
              </Select>
            </Form.Item>
          )}

          <Form.Item name="quantity" label="Quantity to Transfer" rules={[{ required: true }]}>
            <InputNumber min={1} style={{ width: '100%' }} />
          </Form.Item>

          <Form.Item name="note" label="Transfer Note">
            <Input.TextArea rows={2} placeholder="Vehicle plate, driver name, transit details..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* MODAL: Add Attribute */}
      <Modal
        title="Add Reusable Attribute"
        open={isAddAttrModalOpen}
        onCancel={() => setIsAddAttrModalOpen(false)}
        onOk={async () => {
          try {
            const vals = await attrForm.validateFields();
            const res = await axios.post('/api/admin/attributes', vals, { headers: getAuthHeaders() });
            if (res.data?.success) {
              message.success('Attribute created successfully');
              setIsAddAttrModalOpen(false);
              fetchAttributes();
            }
          } catch (err) {
            if (err.errorFields && err.errorFields.length > 0) {
              const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
              message.warning(`សូមបំពេញព័ត៌មានដែលចាំបាច់៖ ${missing.join(', ')}`);
              return;
            }
            message.error('Failed to create attribute');
          }
        }}
      >
        <Form form={attrForm} layout="vertical">
          <Form.Item name="name" label="Attribute Name" rules={[{ required: true, message: 'Please enter attribute name' }]}>
            <Input placeholder="e.g. Color, Size, Material, Capacity" />
          </Form.Item>
          <Form.Item name="code" label="Code (Optional)">
            <Input placeholder="e.g. color, size, material" />
          </Form.Item>
        </Form>
      </Modal>

      {/* MODAL: Add Attribute Value */}
      <Modal
        title={`Add Value for "${selectedAttribute?.name}"`}
        open={isAddAttrValModalOpen}
        onCancel={() => setIsAddAttrValModalOpen(false)}
        onOk={async () => {
          try {
            const vals = await attrValForm.validateFields();
            const res = await axios.post(`/api/admin/attributes/${selectedAttribute.id}/values`, vals, { headers: getAuthHeaders() });
            if (res.data?.success) {
              message.success('Attribute value option added');
              setIsAddAttrValModalOpen(false);
              fetchAttributeValues(selectedAttribute.id);
            }
          } catch (err) {
            if (err.errorFields && err.errorFields.length > 0) {
              const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
              message.warning(`សូមបំពេញព័ត៌មានដែលចាំបាច់៖ ${missing.join(', ')}`);
              return;
            }
            message.error('Failed to add attribute value');
          }
        }}
      >
        <Form form={attrValForm} layout="vertical" initialValues={{ sort_order: 0 }}>
          <Form.Item name="value" label="Value / Option Name" rules={[{ required: true, message: 'Please enter value' }]}>
            <Input placeholder="e.g. Red, XL, 100% Cotton, 256GB" />
          </Form.Item>
          <Form.Item name="color_code" label="Color Hex Code (Optional)">
            <Input placeholder="e.g. #ef4444 or #3b82f6" />
          </Form.Item>
          <Form.Item name="sort_order" label="Sort Order" initialValue={0}>
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      {/* MODAL: Full AURA_v1-Parity Product Details Popup */}
      <ProductDetailModal
        open={isDetailModalOpen}
        productId={detailProduct?.id}
        initialProduct={detailProduct}
        onClose={() => setIsDetailModalOpen(false)}
        onEdit={(prod) => handleEditProduct(prod)}
        onPrintBarcode={(prod) => handleOpenBarcodePrint([prod])}
      />

      {/* MODAL: Bulk Price Update */}
      <Modal
        title="Update Prices & Badges in Bulk"
        open={isBulkPriceModalOpen}
        onCancel={() => setIsBulkPriceModalOpen(false)}
        onOk={() => {
          const factor = bulkPriceAction === 'percent_discount' ? (100 - bulkPriceValue) / 100 : (100 + bulkPriceValue) / 100;
          const updated = productsList.map((p) => ({
            ...p,
            price: Math.round(p.price * factor * 100) / 100,
            badge: bulkPriceAction === 'percent_discount' ? '⚡ Sale' : p.badge,
          }));
          setProductsList(updated);
          saveLiveProducts(updated);
          message.success(`Updated pricing for all products by ${bulkPriceValue}%`);
          setIsBulkPriceModalOpen(false);
        }}
        width={480}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Paragraph type="secondary">
            Apply bulk percentage adjustments to retail prices across all or selected items.
          </Paragraph>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 6 }}>Adjustment Mode:</label>
            <Radio.Group value={bulkPriceAction} onChange={(e) => setBulkPriceAction(e.target.value)}>
              <Radio value="percent_discount">Apply Discount (%)</Radio>
              <Radio value="percent_increase">Increase Price (%)</Radio>
            </Radio.Group>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 6 }}>Percentage Value (%):</label>
            <InputNumber min={1} max={90} value={bulkPriceValue} onChange={setBulkPriceValue} style={{ width: '100%' }} />
          </div>
        </div>
      </Modal>
    </div>
  );
}
