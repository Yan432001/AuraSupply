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
  Statistic,
  Typography,
  Modal,
  Form,
  InputNumber,
  message,
  Popconfirm,
  Tooltip,
  Badge,
  Divider,
  Dropdown,
  Tabs,
  DatePicker,
  Alert,
  Spin,
  Descriptions,
  Empty
} from 'antd';
import {
  PlusOutlined,
  SearchOutlined,
  ReloadOutlined,
  DeleteOutlined,
  EditOutlined,
  PrinterOutlined,
  EyeOutlined,
  FilterOutlined,
  CheckCircleOutlined,
  WarningOutlined,
  InboxOutlined,
  DollarOutlined,
  SwapOutlined,
  DownOutlined,
  FileTextOutlined,
  ShoppingOutlined,
  CloseCircleOutlined,
  CreditCardOutlined,
  FieldTimeOutlined,
  SendOutlined,
  UndoOutlined
} from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import TableActionDropdown from '../../components/common/TableActionDropdown';
import { buildDetailRowProps } from '../../utils/tableRowClick';
import { formatCurrency } from '../../utils/uiTheme';
import { useAdminTheme } from '../../hooks/useAdminTheme';
import { useAdminModules } from '../../hooks/useAdminModules';
import { useTranslation } from '../../contexts/LanguageContext';
import useTableBulkSelection from '../../hooks/useTableBulkSelection';
import ListBulkActionsBar from '../../components/common/ListBulkActionsBar';
import BpasItemEditModal from '../../components/common/BpasItemEditModal';

const { Title, Text, Paragraph } = Typography;
const { Option } = Select;

const API_BASE = '/api/admin/purchases';

const BpasPurchasesWorkspace = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const adminTheme = useAdminTheme();
  const { isSubmoduleOpen, moduleState } = useAdminModules() || {};
  const themeTokens = adminTheme?.themeTokens || adminTheme || {};

  // Navigation search params
  const searchParams = new URLSearchParams(location.search);
  const initialTab = searchParams.get('tab') || (location.pathname.endsWith('/add') ? 'form' : 'list');

  // State management
  const [activeTab, setActiveTab] = useState(initialTab);
  const [loading, setLoading] = useState(false);
  const [purchases, setPurchases] = useState([]);
  const [metrics, setMetrics] = useState({
    totalPurchases: 0,
    totalSpend: 0,
    totalPaid: 0,
    totalBalance: 0,
    received: 0,
    partial: 0,
    ordered: 0,
    pending: 0,
    draft: 0,
    cancelled: 0,
    paidCount: 0,
    partialPaidCount: 0,
    unpaidCount: 0
  });

  // Filters
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [warehouseFilter, setWarehouseFilter] = useState('all');
  const [pagination, setPagination] = useState({ page: 1, limit: 20, totalRecords: 0 });
  const purchaseSelection = useTableBulkSelection({ dataSource: purchases, rowKey: 'id' });

  // Metadata (Suppliers, Warehouses, Units, Next Ref, Live Procurement Submodule Flags)
  const [metadata, setMetadata] = useState({
    suppliers: [],
    warehouses: [],
    units: [],
    nextReference: '',
    stockReceivedEnabled: undefined,
    purchaseRequestEnabled: undefined,
    purchaseOrderEnabled: undefined,
  });

  // Authoritative live procurement workflow flags (AURA_v1 concept):
  // - stockReceivedEnabled = true  -> GRN required (Purchase starts Pending/Ordered; stock added via Stock Received)
  // - stockReceivedEnabled = false -> Direct Receive (Setting Purchase status = Received adds stock immediately!)
  const stockReceivedEnabled = useMemo(() => {
    if (metadata.stockReceivedEnabled !== undefined) return Boolean(metadata.stockReceivedEnabled);
    return isSubmoduleOpen ? Boolean(isSubmoduleOpen('stock_received')) : true;
  }, [metadata.stockReceivedEnabled, isSubmoduleOpen, moduleState]);

  const purchaseRequestEnabled = useMemo(() => {
    if (metadata.purchaseRequestEnabled !== undefined) return Boolean(metadata.purchaseRequestEnabled);
    return isSubmoduleOpen ? Boolean(isSubmoduleOpen('purchase_request')) : true;
  }, [metadata.purchaseRequestEnabled, isSubmoduleOpen, moduleState]);

  const purchaseOrderEnabled = useMemo(() => {
    if (metadata.purchaseOrderEnabled !== undefined) return Boolean(metadata.purchaseOrderEnabled);
    return isSubmoduleOpen ? Boolean(isSubmoduleOpen('purchase_order')) : true;
  }, [metadata.purchaseOrderEnabled, isSubmoduleOpen, moduleState]);

  // Modals state
  const [viewModalVisible, setViewModalVisible] = useState(false);
  const [selectedPurchase, setSelectedPurchase] = useState(null);
  const [viewLoading, setViewLoading] = useState(false);
  const [editItemModalOpen, setEditItemModalOpen] = useState(false);
  const [editingFormItem, setEditingFormItem] = useState(null);

  // Receiving Modal state
  const [receiveModalVisible, setReceiveModalVisible] = useState(false);
  const [receiveItems, setReceiveItems] = useState([]);
  const [submittingReceive, setSubmittingReceive] = useState(false);
  const [receiveMeta, setReceiveMeta] = useState({
    re_reference_no: '',
    si_reference_no: '',
    dn_reference: '',
    received_by: '',
    warehouse_id: null,
    note: '',
  });
  const [sourcePoMeta, setSourcePoMeta] = useState(null);

  // Payment Modal state
  const [paymentModalVisible, setPaymentModalVisible] = useState(false);
  const [paymentForm] = Form.useForm();
  const [submittingPayment, setSubmittingPayment] = useState(false);

  // Add/Edit Purchase Form state
  const [editingPurchaseId, setEditingPurchaseId] = useState(null);
  const [purchaseForm] = Form.useForm();
  const [formItems, setFormItems] = useState([]);
  const [submittingPurchase, setSubmittingPurchase] = useState(false);

  // Live products for item picker
  const [availableProducts, setAvailableProducts] = useState([]);
  const [productSearchLoading, setProductSearchLoading] = useState(false);

  // Fetch Metadata
  const fetchMetadata = async () => {
    try {
      const res = await axios.get(`${API_BASE}/meta/options`);
      if (res.data && res.data.status) {
        setMetadata(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load purchase metadata:', err);
    }
  };

  // Fetch Available Products with variants for Item Selector
  const fetchProductsForPicker = async (query = '') => {
    try {
      setProductSearchLoading(true);
      const res = await axios.get('/api/admin/products', {
        params: { search: query, limit: 30 }
      });
      if (res.data && res.data.data) {
        const seen = new Set();
        const unique = res.data.data.filter(p => {
          if (!p || !p.id || seen.has(p.id)) return false;
          seen.add(p.id);
          return true;
        });
        setAvailableProducts(unique);
      }
    } catch (err) {
      console.error('Failed to search products:', err);
    } finally {
      setProductSearchLoading(false);
    }
  };

  // Fetch Purchases List
  const fetchPurchases = async () => {
    setLoading(true);
    try {
      const res = await axios.get(API_BASE, {
        params: {
          search: searchText,
          status: statusFilter,
          payment_status: paymentStatusFilter,
          supplier_id: supplierFilter,
          warehouse_id: warehouseFilter,
          page: pagination.page,
          limit: pagination.limit
        }
      });

      if (res.data && res.data.status) {
        setPurchases(res.data.data || []);
        if (res.data.metrics) {
          setMetrics(res.data.metrics);
        }
        if (res.data.pagination) {
          setPagination(prev => ({
            ...prev,
            totalRecords: res.data.pagination.totalRecords,
            page: res.data.pagination.page
          }));
        }
      }
    } catch (err) {
      message.error(t('failed_to_load_purchases', 'Failed to load purchases'));
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMetadata();
    fetchProductsForPicker('');
  }, []);

  // React to URL query / route changes (?tab=form, ?po_id=, ?pr_id=)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const queryTab = params.get('tab');
    const queryPoId = params.get('po_id') || params.get('purchase_order_id');
    const queryPrId = params.get('pr_id') || params.get('purchase_request_id');
    const defaultStatus = stockReceivedEnabled ? 'pending' : 'received';

    if (queryPoId) {
      setActiveTab('form');
      axios.get(`/api/admin/purchase_orders/${queryPoId}`).then((res) => {
        const po = res.data?.data;
        if (po) {
          setEditingPurchaseId(null);
          setSourcePoMeta({
            purchase_order_id: po.id,
            order_ref: po.reference_no || '',
            request_ref: po.purchase_ref || '',
          });
          purchaseForm.setFieldsValue({
            supplier_id: po.supplier_id,
            warehouse_id: po.warehouse_id,
            date: new Date().toISOString().slice(0, 10),
            status: defaultStatus,
            order_discount: parseFloat(po.order_discount || 0),
            order_tax: parseFloat(po.order_tax || 0),
            shipping: parseFloat(po.shipping || 0),
            paid: 0,
            paid_by: 'cash',
            note: `Purchase created from PO ${po.reference_no}${po.note ? ` - ${po.note}` : ''}`,
          });
          setFormItems((po.items || []).map((it, idx) => ({
            key: `po_${it.id || idx}_${Date.now()}`,
            product_id: it.product_id,
            product_code: it.product_code || it.current_product_code || '',
            product_name: it.product_name || it.current_product_name || 'Product',
            option_id: it.option_id || null,
            variant_name: it.variant_name || null,
            product_unit_id: it.product_unit_id || 1,
            product_unit_code: it.product_unit_code || 'Unit',
            quantity: parseFloat(it.quantity || 1),
            unit_cost: parseFloat(it.unit_cost || 0),
            item_discount: parseFloat(it.item_discount || 0),
            item_tax: parseFloat(it.item_tax || 0),
            subtotal: parseFloat(it.subtotal || ((parseFloat(it.quantity || 1) * parseFloat(it.unit_cost || 0)) || 0)),
          })));
          message.success(`Loaded Purchase Order ${po.reference_no} into purchase form.`);
        }
      }).catch((err) => {
        console.warn('Failed to preload PO into purchase form:', err?.message || err);
      });
    } else if (queryPrId) {
      setActiveTab('form');
      axios.get(`/api/admin/purchase_requests/${queryPrId}`).then((res) => {
        const pr = res.data?.data;
        if (pr) {
          setEditingPurchaseId(null);
          setSourcePoMeta({
            purchase_request_id: pr.id,
            request_ref: pr.reference_no || '',
          });
          purchaseForm.setFieldsValue({
            supplier_id: pr.supplier_id || metadata.suppliers[0]?.id || 1,
            warehouse_id: pr.warehouse_id || metadata.warehouses[0]?.id || 1,
            date: new Date().toISOString().slice(0, 10),
            status: defaultStatus,
            order_discount: parseFloat(pr.order_discount || 0),
            order_tax: parseFloat(pr.order_tax || 0),
            shipping: parseFloat(pr.shipping || 0),
            paid: 0,
            paid_by: 'cash',
            note: `Purchase created from PR ${pr.reference_no}${pr.note ? ` - ${pr.note}` : ''}`,
          });
          setFormItems((pr.items || []).map((it, idx) => ({
            key: `pr_${it.id || idx}_${Date.now()}`,
            product_id: it.product_id,
            product_code: it.product_code || it.current_product_code || '',
            product_name: it.product_name || it.current_product_name || 'Product',
            option_id: it.option_id || null,
            variant_name: it.variant_name || null,
            product_unit_id: it.product_unit_id || 1,
            product_unit_code: it.product_unit_code || 'Unit',
            quantity: parseFloat(it.quantity || 1),
            unit_cost: parseFloat(it.unit_cost || 0),
            item_discount: parseFloat(it.item_discount || 0),
            item_tax: parseFloat(it.item_tax || 0),
            subtotal: parseFloat(it.subtotal || ((parseFloat(it.quantity || 1) * parseFloat(it.unit_cost || 0)) || 0)),
          })));
          message.success(`Loaded Purchase Request ${pr.reference_no} into purchase form.`);
        }
      }).catch((err) => {
        console.warn('Failed to preload PR into purchase form:', err?.message || err);
      });
    } else if (queryTab === 'form' || location.pathname.endsWith('/add')) {
      setEditingPurchaseId(null);
      setSourcePoMeta(null);
      purchaseForm.setFieldsValue({
        reference_no: metadata.nextReference || purchaseForm.getFieldValue('reference_no'),
        supplier_id: purchaseForm.getFieldValue('supplier_id') || metadata.suppliers[0]?.id || 1,
        warehouse_id: purchaseForm.getFieldValue('warehouse_id') || metadata.warehouses[0]?.id || 1,
        date: new Date().toISOString().slice(0, 10),
        status: defaultStatus,
      });
      setActiveTab('form');
    } else if (queryTab === 'list') {
      setActiveTab('list');
    }
  }, [location.search, location.pathname, stockReceivedEnabled]);

  useEffect(() => {
    fetchPurchases();
  }, [statusFilter, paymentStatusFilter, supplierFilter, warehouseFilter, pagination.page, pagination.limit]);

  // Handle Search submit
  const handleSearch = () => {
    setPagination(prev => ({ ...prev, page: 1 }));
    fetchPurchases();
  };

  // Open Details Modal
  const handleViewPurchase = async (id) => {
    setViewLoading(true);
    setViewModalVisible(true);
    try {
      const res = await axios.get(`${API_BASE}/${id}`);
      if (res.data && res.data.status) {
        setSelectedPurchase(res.data.data);
      }
    } catch (err) {
      message.error(t('failed_to_load_purchase_details', 'Failed to load purchase details'));
    } finally {
      setViewLoading(false);
    }
  };

  // Open Goods Receiving Modal
  const handleOpenReceiveModal = async (purchase) => {
    try {
      setViewLoading(true);
      const res = await axios.get(`${API_BASE}/${purchase.id}`);
      if (res.data && res.data.status) {
        const fullPurchase = res.data.data;
        setSelectedPurchase(fullPurchase);
        // Initialize receive items with remaining balance
        const initialReceive = fullPurchase.items.map(it => ({
          item_id: it.id,
          productId: it.productId,
          productCode: it.productCode,
          productName: it.productName,
          variantName: it.variantName,
          unitCode: it.unitCode,
          quantity: it.quantity,
          quantityReceived: it.quantityReceived,
          quantityBalance: it.quantityBalance,
          quantity_to_receive: it.quantityBalance // Default to receive remaining
        }));
        setReceiveItems(initialReceive);
        setReceiveModalVisible(true);
      }
    } catch (err) {
      message.error(t('failed_to_open_receive', 'Failed to open goods receipt'));
    } finally {
      setViewLoading(false);
    }
  };

  // Submit Goods Receipt
  const handleSubmitReceive = async () => {
    if (!selectedPurchase) return;
    const itemsToSubmit = receiveItems
      .filter(it => parseFloat(it.quantity_to_receive) > 0)
      .map(it => ({
        item_id: it.item_id,
        quantity_to_receive: parseFloat(it.quantity_to_receive)
      }));

    if (itemsToSubmit.length === 0) {
      message.warning(t('no_items_to_receive', 'Please enter a quantity greater than 0 to receive.'));
      return;
    }

    setSubmittingReceive(true);
    try {
      const res = await axios.post(`${API_BASE}/${selectedPurchase.id}/receive`, {
        items: itemsToSubmit,
        warehouse_id: receiveMeta.warehouse_id || selectedPurchase.warehouseId,
        re_reference_no: receiveMeta.re_reference_no || undefined,
        si_reference_no: receiveMeta.si_reference_no || undefined,
        dn_reference: receiveMeta.dn_reference || undefined,
        received_by: receiveMeta.received_by || undefined,
        note: receiveMeta.note || undefined,
      });

      if (res.data && res.data.status) {
        const grnRef = res.data?.data?.latestStockReceived?.referenceNo;
        window.dispatchEvent(new Event('aura_live_products_updated'));
        message.success(
          grnRef
            ? `${t('goods_received_successfully', 'Goods received!')} (GRN: ${grnRef})`
            : t('goods_received_successfully', 'Goods received and inventory updated successfully!')
        );
        setReceiveModalVisible(false);
        setReceiveMeta({ re_reference_no: '', si_reference_no: '', dn_reference: '', received_by: '', warehouse_id: null, note: '' });
        fetchPurchases();
        if (viewModalVisible && selectedPurchase?.id) {
          handleViewPurchase(selectedPurchase.id);
        }
      }
    } catch (err) {
      const errorMsg = err.response?.data?.message || err.message;
      message.error(errorMsg);
    } finally {
      setSubmittingReceive(false);
    }
  };

  // Open Payment Modal
  const handleOpenPaymentModal = (purchase) => {
    setSelectedPurchase(purchase);
    paymentForm.resetFields();
    paymentForm.setFieldsValue({
      amount: purchase.balance > 0 ? purchase.balance : 0,
      paid_by: 'cash',
      date: new Date().toISOString().slice(0, 10),
      reference_no: `PAY-${purchase.referenceNo}-${Date.now().toString().slice(-4)}`
    });
    setPaymentModalVisible(true);
  };

  // Submit Payment
  const handleSubmitPayment = async (values) => {
    if (!selectedPurchase) return;
    setSubmittingPayment(true);
    try {
      const res = await axios.post(`${API_BASE}/${selectedPurchase.id}/payments`, values);
      if (res.data && res.data.status) {
        message.success(t('payment_recorded_success', 'Supplier payment recorded successfully!'));
        setPaymentModalVisible(false);
        fetchPurchases();
        if (viewModalVisible && selectedPurchase?.id) {
          handleViewPurchase(selectedPurchase.id);
        }
      }
    } catch (err) {
      const errorMsg = err.response?.data?.message || err.message;
      message.error(errorMsg);
    } finally {
      setSubmittingPayment(false);
    }
  };

  // Delete Payment
  const handleDeletePayment = async (purchaseId, paymentId) => {
    try {
      const res = await axios.delete(`${API_BASE}/${purchaseId}/payments/${paymentId}`);
      if (res.data && res.data.status) {
        message.success(t('payment_deleted', 'Payment removed and balance recalculated'));
        handleViewPurchase(purchaseId);
        fetchPurchases();
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to remove payment');
    }
  };

  // Transition Workflow Status (including Direct Receive -> Stock-In when Stock Received GRN is OFF)
  const handleStatusChange = async (purchaseId, newStatus) => {
    try {
      const res = await axios.put(`${API_BASE}/${purchaseId}/status`, { status: newStatus });
      if (res.data && res.data.status) {
        message.success(
          newStatus === 'received'
            ? t('direct_receive_success', 'ទទួលចូលស្តុកផ្ទាល់បានជោគជ័យ! (Purchase marked Received & Stock updated)')
            : t('status_updated', `Purchase status transitioned to ${newStatus}`)
        );
        if (newStatus === 'received' || newStatus === 'cancelled') {
          window.dispatchEvent(new Event('aura_live_products_updated'));
        }
        fetchPurchases();
        if (viewModalVisible) {
          handleViewPurchase(purchaseId);
        }
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to update status');
    }
  };

  // Safe Delete Purchase
  const handleDeletePurchase = async (purchaseId) => {
    try {
      const res = await axios.delete(`${API_BASE}/${purchaseId}`);
      if (res.data && res.data.status) {
        message.success(res.data.message || t('purchase_deleted', 'Purchase deleted successfully'));
        fetchPurchases();
      }
    } catch (err) {
      const errorMsg = err.response?.data?.message || err.message;
      Modal.error({
        title: t('cannot_delete_purchase', 'Cannot Delete Purchase Order'),
        content: errorMsg,
        okText: t('close', 'Close')
      });
    }
  };

  // Open Add/Edit Tab
  const handleOpenAddForm = (purchaseToEdit = null) => {
    if (purchaseToEdit) {
      setEditingPurchaseId(purchaseToEdit.id);
      purchaseForm.setFieldsValue({
        reference_no: purchaseToEdit.referenceNo,
        supplier_id: purchaseToEdit.supplierId,
        warehouse_id: purchaseToEdit.warehouseId,
        date: purchaseToEdit.date ? purchaseToEdit.date.slice(0, 10) : new Date().toISOString().slice(0, 10),
        due_date: purchaseToEdit.dueDate ? purchaseToEdit.dueDate.slice(0, 10) : null,
        status: purchaseToEdit.status,
        note: purchaseToEdit.note,
        order_discount: purchaseToEdit.orderDiscount || 0,
        order_tax: purchaseToEdit.orderTax || 0,
        shipping: purchaseToEdit.shipping || 0,
        paid: purchaseToEdit.paid || 0,
        paid_by: 'cash'
      });
      // Load detailed items
      axios.get(`${API_BASE}/${purchaseToEdit.id}`).then(res => {
        if (res.data?.data?.items) {
          setFormItems(res.data.data.items.map(it => ({
            key: it.id || Math.random(),
            product_id: it.productId,
            product_code: it.productCode,
            product_name: it.productName,
            option_id: it.optionId,
            variant_name: it.variantName,
            product_unit_id: it.unitId,
            product_unit_code: it.unitCode,
            quantity: it.quantity,
            unit_cost: it.unitCost,
            item_discount: it.itemDiscount || 0,
            item_tax: it.itemTax || 0,
            subtotal: it.subtotal
          })));
        }
      });
    } else {
      setEditingPurchaseId(null);
      purchaseForm.resetFields();
      purchaseForm.setFieldsValue({
        reference_no: metadata.nextReference,
        supplier_id: metadata.suppliers[0]?.id || 1,
        warehouse_id: metadata.warehouses[0]?.id || 1,
        date: new Date().toISOString().slice(0, 10),
        status: stockReceivedEnabled ? 'pending' : 'received',
        order_discount: 0,
        order_tax: 0,
        shipping: 0,
        paid: 0,
        paid_by: 'cash'
      });
      setFormItems([]);
    }
    setActiveTab('form');
  };

  // Add Item to Form
  const handleAddItemToForm = (product, variant = null) => {
    const existingIndex = formItems.findIndex(
      it => it.product_id === product.id && (variant ? it.option_id === variant.id : !it.option_id)
    );

    if (existingIndex >= 0) {
      // Increment quantity
      const updated = [...formItems];
      updated[existingIndex].quantity = (parseFloat(updated[existingIndex].quantity) || 1) + 1;
      const unitCost = parseFloat(updated[existingIndex].unit_cost) || 0;
      updated[existingIndex].subtotal = updated[existingIndex].quantity * unitCost;
      setFormItems(updated);
    } else {
      const cost = variant ? parseFloat(variant.cost || product.cost || 0) : parseFloat(product.cost || 0);
      const newItem = {
        key: Date.now() + Math.random(),
        product_id: product.id,
        product_code: product.code || '',
        product_name: product.name,
        option_id: variant ? variant.id : null,
        variant_name: variant ? variant.name : null,
        product_unit_id: product.purchase_unit || product.unit || 1,
        product_unit_code: product.unit_name || 'Unit',
        quantity: 1,
        unit_cost: cost,
        item_discount: 0,
        item_tax: 0,
        subtotal: cost
      };
      setFormItems([...formItems, newItem]);
    }
  };

  // Remove Item from Form
  const handleRemoveFormItem = (key) => {
    setFormItems(formItems.filter(it => it.key !== key));
  };

  // Update item field in Form
  const handleUpdateFormItem = (key, field, value) => {
    const updated = formItems.map(it => {
      if (it.key === key) {
        const item = { ...it, [field]: value };
        const qty = parseFloat(field === 'quantity' ? value : item.quantity) || 0;
        const cost = parseFloat(field === 'unit_cost' ? value : item.unit_cost) || 0;
        const disc = parseFloat(field === 'item_discount' ? value : item.item_discount) || 0;
        const tax = parseFloat(field === 'item_tax' ? value : item.item_tax) || 0;
        item.subtotal = Math.max(0, (qty * cost) - disc + tax);
        return item;
      }
      return it;
    });
    setFormItems(updated);
  };

  // Save changes from BpasItemEditModal (Product Unit, Expiry, Tax, Discount, Unit Cost, Description)
  const handleSavePurchaseModalItem = (updatedItem) => {
    setFormItems((prev) =>
      prev.map((it) => {
        if (it.key !== updatedItem.key) return it;
        const qty = Number(updatedItem.unit_quantity ?? updatedItem.quantity ?? it.quantity) || 1;
        const cost = Number(updatedItem.unit_cost ?? updatedItem.real_unit_cost ?? it.unit_cost) || 0;
        const disc = Number(updatedItem.item_discount || 0);
        const tax = Number(updatedItem.item_tax || 0);
        const sub = Number(updatedItem.subtotal) || Math.max(0, qty * cost - disc + tax);
        return {
          ...it,
          ...updatedItem,
          quantity: qty,
          unit_quantity: qty,
          unit_cost: cost,
          product_unit_id: updatedItem.product_unit_id || updatedItem.unit_id || it.product_unit_id,
          product_unit_code: updatedItem.product_unit_code || updatedItem.unit_name || it.product_unit_code,
          item_discount: disc,
          item_tax: tax,
          expiry: updatedItem.expiry || null,
          subtotal: sub,
        };
      })
    );
    setEditItemModalOpen(false);
  };

  // Calculate Form Totals
  const formCalculations = useMemo(() => {
    const itemsSubtotal = formItems.reduce((acc, it) => acc + (parseFloat(it.subtotal) || 0), 0);
    const orderDiscount = parseFloat(purchaseForm.getFieldValue('order_discount') || 0);
    const orderTax = parseFloat(purchaseForm.getFieldValue('order_tax') || 0);
    const shipping = parseFloat(purchaseForm.getFieldValue('shipping') || 0);
    const grandTotal = Math.max(0, (itemsSubtotal - orderDiscount) + orderTax + shipping);
    const paid = parseFloat(purchaseForm.getFieldValue('paid') || 0);
    const balance = Math.max(0, grandTotal - paid);

    return {
      itemsSubtotal,
      orderDiscount,
      orderTax,
      shipping,
      grandTotal,
      paid,
      balance
    };
  }, [formItems, Form.useWatch('order_discount', purchaseForm), Form.useWatch('order_tax', purchaseForm), Form.useWatch('shipping', purchaseForm), Form.useWatch('paid', purchaseForm)]);

  // Submit Purchase Form (Create or Update)
  const handleSubmitPurchaseForm = async (values) => {
    if (formItems.length === 0) {
      message.error(t('please_add_at_least_one_item', 'Please add at least one product item to the purchase order.'));
      return;
    }

    setSubmittingPurchase(true);
    try {
      const payload = {
        ...values,
        ...(sourcePoMeta || {}),
        items: formItems.map(it => ({
          product_id: it.product_id,
          product_code: it.product_code,
          product_name: it.product_name,
          option_id: it.option_id,
          product_unit_id: it.product_unit_id,
          product_unit_code: it.product_unit_code,
          quantity: it.quantity,
          unit_cost: it.unit_cost,
          item_discount: it.item_discount,
          item_tax: it.item_tax,
          expiry: it.expiry || null,
          description: it.description || '',
          subtotal: it.subtotal
        }))
      };

      if (editingPurchaseId) {
        await axios.put(`${API_BASE}/${editingPurchaseId}`, payload);
        message.success(t('purchase_updated_successfully', 'Purchase updated successfully!'));
      } else {
        await axios.post(API_BASE, payload);
        message.success(t('purchase_created_successfully', 'Purchase order created successfully!'));
      }

      if (values.status === 'received') {
        window.dispatchEvent(new Event('aura_live_products_updated'));
      }
      setSourcePoMeta(null);
      setActiveTab('list');
      fetchPurchases();
      fetchMetadata();
    } catch (err) {
      const errorMsg = err.response?.data?.message || err.message;
      message.error(errorMsg);
    } finally {
      setSubmittingPurchase(false);
    }
  };

  // Status Badge Helper
  const getStatusTag = (status) => {
    switch (status) {
      case 'received':
        return <Tag color="green" icon={<CheckCircleOutlined />}>{t('received', 'Received')}</Tag>;
      case 'partial':
        return <Tag color="orange" icon={<FieldTimeOutlined />}>{t('partial', 'Partial')}</Tag>;
      case 'ordered':
        return <Tag color="blue" icon={<ShoppingOutlined />}>{t('ordered', 'Ordered')}</Tag>;
      case 'pending':
        return <Tag color="gold" icon={<WarningOutlined />}>{t('pending', 'Pending Approval')}</Tag>;
      case 'draft':
        return <Tag color="default">{t('draft', 'Draft')}</Tag>;
      case 'cancelled':
        return <Tag color="error" icon={<CloseCircleOutlined />}>{t('cancelled', 'Cancelled')}</Tag>;
      default:
        return <Tag color="blue">{status}</Tag>;
    }
  };

  // Payment Status Badge Helper
  const getPaymentStatusTag = (paymentStatus) => {
    switch (paymentStatus) {
      case 'paid':
        return <Tag color="green" icon={<CheckCircleOutlined />}>{t('paid', 'Paid')}</Tag>;
      case 'partial':
        return <Tag color="orange">{t('partial', 'Partial')}</Tag>;
      case 'due':
      case 'unpaid':
        return <Tag color="red">{t('due', 'Due')}</Tag>;
      default:
        return <Tag color="default">{paymentStatus || 'Due'}</Tag>;
    }
  };

  // Table Columns Definition
  const columns = [
    {
      title: t('date', 'Date'),
      dataIndex: 'date',
      key: 'date',
      width: 120,
      render: (val) => val ? new Date(val).toLocaleDateString() : '-'
    },
    {
      title: t('reference_no', 'Reference No'),
      dataIndex: 'referenceNo',
      key: 'referenceNo',
      width: 160,
      render: (text, record) => (
        <a onClick={() => handleViewPurchase(record.id)} style={{ fontWeight: 600, color: themeTokens.colorPrimary }}>
          {text}
        </a>
      )
    },
    {
      title: t('supplier', 'Supplier'),
      dataIndex: 'supplier',
      key: 'supplier',
      render: (text, record) => (
        <div>
          <Text strong>{text}</Text>
          {record.supplierPhone && (
            <div><Text type="secondary" style={{ fontSize: 12 }}>{record.supplierPhone}</Text></div>
          )}
        </div>
      )
    },
    {
      title: t('warehouse', 'Warehouse'),
      dataIndex: 'warehouseName',
      key: 'warehouseName',
      width: 150,
      render: (text) => <Tag color="purple">{text}</Tag>
    },
    {
      title: t('purchase_status', 'Status'),
      dataIndex: 'status',
      key: 'status',
      width: 175,
      render: (val, record) => (
        <div>
          <div>{getStatusTag(val)}</div>
          {(record.totalQuantity > 0 || record.stockReceivedCount > 0) && (
            <div style={{ marginTop: 4, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              <Tag color="cyan" style={{ fontSize: 11, margin: 0 }}>
                {parseFloat(record.totalReceivedQuantity || 0)}/{parseFloat(record.totalQuantity || 0)} Rcvd
              </Tag>
              {record.stockReceivedCount > 0 && (
                <Tag
                  color="blue"
                  style={{ fontSize: 11, margin: 0, cursor: 'pointer' }}
                  onClick={() => navigate('/admins/stock-received')}
                >
                  {record.stockReceivedCount} GRN
                </Tag>
              )}
            </div>
          )}
        </div>
      )
    },
    {
      title: t('grand_total', 'Grand Total'),
      dataIndex: 'grandTotal',
      key: 'grandTotal',
      align: 'right',
      width: 130,
      render: (val) => <Text strong style={{ fontSize: 14 }}>{formatCurrency(val)}</Text>
    },
    {
      title: t('paid', 'Paid'),
      dataIndex: 'paid',
      key: 'paid',
      align: 'right',
      width: 120,
      render: (val) => <Text style={{ color: '#16a34a' }}>{formatCurrency(val)}</Text>
    },
    {
      title: t('balance', 'Balance Due'),
      dataIndex: 'balance',
      key: 'balance',
      align: 'right',
      width: 120,
      render: (val) => (
        <Text style={{ color: val > 0 ? '#dc2626' : '#16a34a', fontWeight: val > 0 ? 600 : 400 }}>
          {formatCurrency(val)}
        </Text>
      )
    },
    {
      title: t('payment_status', 'Payment'),
      dataIndex: 'paymentStatus',
      key: 'paymentStatus',
      width: 110,
      render: (val) => getPaymentStatusTag(val)
    },
    {
      title: t('actions', 'Actions'),
      key: 'actions',
      align: 'center',
      width: 100,
      render: (_, record) => {
        const isReceived = record.status === 'received';
        const isCancelled = record.status === 'cancelled';
        const isFullyPaid = record.paymentStatus === 'paid';

        const actionMenuItems = [
          {
            key: 'view',
            icon: <EyeOutlined />,
            label: t('view_details', 'View Details'),
            onClick: () => handleViewPurchase(record.id)
          },
          ...(!(isReceived || isCancelled || record.status === 'returned')
            ? (stockReceivedEnabled
                ? [
                    {
                      key: 'add_stock_received',
                      icon: <InboxOutlined style={{ color: '#2563eb' }} />,
                      label: t('add_stock_received', 'Add Stock Received (GRN)'),
                      onClick: () => navigate(`/admins/stock-received/add?purchase_id=${record.id}`)
                    },
                    {
                      key: 'receive',
                      icon: <CheckCircleOutlined style={{ color: '#16a34a' }} />,
                      label: t('receive_goods_quick', 'Receive Goods (Quick GRN)'),
                      onClick: () => handleOpenReceiveModal(record)
                    }
                  ]
                : [
                    {
                      key: 'direct_receive',
                      icon: <CheckCircleOutlined style={{ color: '#16a34a' }} />,
                      label: t('direct_receive_stock', 'Receive Into Stock (Direct / ចូលស្តុកផ្ទាល់)'),
                      onClick: () => {
                        Modal.confirm({
                          title: t('confirm_direct_receive', 'ទទួលទំនិញចូលស្តុកផ្ទាល់? (Direct Stock-In)'),
                          content: t('confirm_direct_receive_desc', `Mark purchase ${record.referenceNo} as Received and immediately add all remaining items into warehouse stock without a separate GRN?`),
                          okText: t('yes_receive_now', 'Yes, Receive Into Stock'),
                          onOk: () => handleStatusChange(record.id, 'received')
                        });
                      }
                    }
                  ])
            : []),
          {
            key: 'payment',
            icon: <DollarOutlined style={{ color: '#d97706' }} />,
            label: t('add_payment', 'Add Payment'),
            disabled: isFullyPaid || isCancelled,
            onClick: () => handleOpenPaymentModal(record)
          },
          {
            key: 'edit',
            icon: <EditOutlined style={{ color: '#2563eb' }} />,
            label: t('edit_purchase', 'Edit Purchase'),
            disabled: isReceived || record.status === 'partial',
            onClick: () => handleOpenAddForm(record)
          },
          {
            type: 'divider'
          },
          {
            key: 'status_order',
            icon: <ShoppingOutlined />,
            label: t('mark_as_ordered', 'Mark as Ordered'),
            disabled: record.status !== 'draft' && record.status !== 'pending',
            onClick: () => handleStatusChange(record.id, 'ordered')
          },
          {
            key: 'status_cancel',
            icon: <CloseCircleOutlined />,
            label: t('cancel_purchase', 'Cancel Purchase Order'),
            danger: true,
            disabled: isCancelled,
            onClick: () => {
              Modal.confirm({
                title: t('confirm_cancel_po', 'Cancel Purchase Order?'),
                content: t('cancel_po_warning', 'Cancelling will mark the order as cancelled and reverse any warehouse stock previously received.'),
                okText: t('yes_cancel', 'Yes, Cancel Order'),
                okType: 'danger',
                onOk: () => handleStatusChange(record.id, 'cancelled')
              });
            }
          },
          {
            key: 'delete',
            icon: <DeleteOutlined />,
            label: t('delete', 'Delete'),
            danger: true,
            disabled: isReceived || record.status === 'partial' || record.paid > 0,
            onClick: () => {
              Modal.confirm({
                title: t('confirm_delete', 'Delete Purchase Order?'),
                content: t('delete_po_desc', 'This will permanently remove the purchase order. Only draft or unpaid/unreceived orders can be deleted.'),
                okText: t('delete', 'Delete'),
                okType: 'danger',
                onOk: () => handleDeletePurchase(record.id)
              });
            }
          }
        ];

        return <TableActionDropdown items={actionMenuItems} />;
      }
    }
  ];

  return (
    <div style={{ padding: '24px', minHeight: '100vh', background: themeTokens.colorBgLayout || (adminTheme?.isDark ? '#0b1120' : '#f8fafc') }}>
      {/* Header and Action Banner */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <Title level={3} style={{ margin: 0, color: themeTokens.colorTextHeading }}>
            {t('procurement_workspace', 'Purchases & Procurement Management')}
          </Title>
          <Text type="secondary">
            {t('procurement_desc', 'Manage supplier purchase orders, vendor invoices, multi-unit receiving, and supplier payments.')}
          </Text>
        </div>
        <Space>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => { fetchPurchases(); fetchMetadata(); }}
            loading={loading}
          >
            {t('refresh', 'Refresh')}
          </Button>
          {activeTab === 'list' ? (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => handleOpenAddForm(null)}
              style={{ background: themeTokens.colorPrimary }}
            >
              {t('add_purchase', 'Add Purchase')}
            </Button>
          ) : (
            <Button onClick={() => setActiveTab('list')}>
              {t('back_to_list', 'Back to Purchases List')}
            </Button>
          )}
        </Space>
      </div>

      {/* Active Procurement Workflow Pipeline Banner (Synced with Module Settings & AURA_v1) */}
      <Alert
        type={stockReceivedEnabled ? 'info' : 'success'}
        showIcon
        style={{ marginBottom: 16, borderRadius: 10 }}
        message={
          <Space wrap size={6}>
            <Text strong>Procurement Workflow:</Text>
            {purchaseRequestEnabled && (
              <>
                <Button size="small" type="link" style={{ padding: 0, height: 'auto' }} onClick={() => navigate('/admins/purchase_requests')}>
                  1. Purchase Request (PR)
                </Button>
                <Text type="secondary">→</Text>
              </>
            )}
            {purchaseOrderEnabled && (
              <>
                <Button size="small" type="link" style={{ padding: 0, height: 'auto' }} onClick={() => navigate('/admins/purchases_orders')}>
                  {purchaseRequestEnabled ? '2.' : '1.'} Purchase Order (PO)
                </Button>
                <Text type="secondary">→</Text>
              </>
            )}
            <Tag color="blue" style={{ margin: 0, fontWeight: 700 }}>
              Purchase Final (Invoice)
            </Tag>
            <Text type="secondary">→</Text>
            {stockReceivedEnabled ? (
              <Button size="small" type="link" style={{ padding: 0, height: 'auto', fontWeight: 700 }} onClick={() => navigate('/admins/stock-received')}>
                Stock Received (GRN → +Stock)
              </Button>
            ) : (
              <Tag color="green" style={{ margin: 0, fontWeight: 700 }}>
                Direct Receive Mode (Status = Received → ចូលស្តុកផ្ទាល់ភ្លាមៗ)
              </Tag>
            )}
          </Space>
        }
        description={
          stockReceivedEnabled
            ? 'Stock Received (GRN) sub-module is ON — new Purchases start as Pending/Ordered, and inventory is added when you click "Add Stock Received". Turn OFF "Stock Received" in Module Settings to receive stock directly on Purchase Final.'
            : 'Stock Received (GRN) sub-module is OFF — setting a Purchase status to "Received" immediately adds stock directly into the selected warehouse without requiring a separate Stock Received voucher.'
        }
      />

      {/* Top Metrics Cards (5 evenly spaced cards in one row) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 16,
          marginBottom: 20
        }}
      >
        <Card bordered={false} style={{ borderRadius: 12, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <Statistic
            title={t('total_purchases', 'Total Purchases')}
            value={metrics.totalPurchases}
            prefix={<ShoppingOutlined style={{ color: themeTokens.colorPrimary }} />}
          />
        </Card>
        <Card bordered={false} style={{ borderRadius: 12, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <Statistic
            title={t('total_spend', 'Total Spend')}
            value={metrics.totalSpend}
            precision={2}
            prefix={<DollarOutlined style={{ color: '#2563eb' }} />}
            formatter={(val) => formatCurrency(val)}
          />
        </Card>
        <Card bordered={false} style={{ borderRadius: 12, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <Statistic
            title={t('total_paid', 'Total Paid')}
            value={metrics.totalPaid}
            precision={2}
            prefix={<CheckCircleOutlined style={{ color: '#16a34a' }} />}
            formatter={(val) => formatCurrency(val)}
          />
        </Card>
        <Card bordered={false} style={{ borderRadius: 12, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <Statistic
            title={t('outstanding_due', 'Outstanding Due')}
            value={metrics.totalBalance}
            precision={2}
            prefix={<WarningOutlined style={{ color: '#dc2626' }} />}
            formatter={(val) => formatCurrency(val)}
          />
        </Card>
        <Card bordered={false} style={{ borderRadius: 12, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <Statistic
            title={t('received_orders', 'Fully Received')}
            value={metrics.received}
            suffix={`/ ${metrics.totalPurchases}`}
            prefix={<InboxOutlined style={{ color: '#16a34a' }} />}
          />
        </Card>
      </div>

      {/* Main Content Area */}
      {activeTab === 'list' ? (
        <Card bordered={false} style={{ borderRadius: 8, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          {/* Filters Bar */}
          <div style={{ marginBottom: 16 }}>
            <Row gutter={[12, 12]} align="middle">
              <Col xs={24} sm={12} md={6}>
                <Input
                  placeholder={t('search_po_placeholder', 'Search by PO #, supplier, notes...')}
                  prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  onPressEnter={handleSearch}
                  allowClear
                />
              </Col>
              <Col xs={12} sm={6} md={4}>
                <Select
                  value={statusFilter}
                  onChange={(val) => { setStatusFilter(val); setPagination(p => ({ ...p, page: 1 })); }}
                  style={{ width: '100%' }}
                >
                  <Option value="all">{t('all_statuses', 'All Statuses')}</Option>
                  <Option value="received">{t('received', 'Received')}</Option>
                  <Option value="partial">{t('partial', 'Partial')}</Option>
                  <Option value="ordered">{t('ordered', 'Ordered')}</Option>
                  <Option value="pending">{t('pending', 'Pending Approval')}</Option>
                  <Option value="draft">{t('draft', 'Draft')}</Option>
                  <Option value="cancelled">{t('cancelled', 'Cancelled')}</Option>
                </Select>
              </Col>
              <Col xs={12} sm={6} md={4}>
                <Select
                  value={paymentStatusFilter}
                  onChange={(val) => { setPaymentStatusFilter(val); setPagination(p => ({ ...p, page: 1 })); }}
                  style={{ width: '100%' }}
                >
                  <Option value="all">{t('all_payments', 'All Payments')}</Option>
                  <Option value="paid">{t('paid', 'Paid')}</Option>
                  <Option value="partial">{t('partial', 'Partial Paid')}</Option>
                  <Option value="due">{t('due', 'Due / Unpaid')}</Option>
                </Select>
              </Col>
              <Col xs={12} sm={6} md={4}>
                <Select
                  value={supplierFilter}
                  onChange={(val) => { setSupplierFilter(val); setPagination(p => ({ ...p, page: 1 })); }}
                  style={{ width: '100%' }}
                  showSearch
                  optionFilterProp="children"
                >
                  <Option value="all">{t('all_suppliers', 'All Suppliers')}</Option>
                  {metadata.suppliers.map(s => (
                    <Option key={s.id} value={s.id}>{s.name}</Option>
                  ))}
                </Select>
              </Col>
              <Col xs={12} sm={6} md={4}>
                <Select
                  value={warehouseFilter}
                  onChange={(val) => { setWarehouseFilter(val); setPagination(p => ({ ...p, page: 1 })); }}
                  style={{ width: '100%' }}
                >
                  <Option value="all">{t('all_warehouses', 'All Warehouses')}</Option>
                  {metadata.warehouses.map(w => (
                    <Option key={w.id} value={w.id}>{w.name}</Option>
                  ))}
                </Select>
              </Col>
              <Col xs={24} sm={6} md={2}>
                <Button type="primary" onClick={handleSearch} icon={<FilterOutlined />}>
                  {t('filter', 'Filter')}
                </Button>
              </Col>
            </Row>
          </div>

          <ListBulkActionsBar
            selectedCount={purchaseSelection.selectedCount}
            totalCount={pagination.totalRecords || purchases.length}
            itemLabel={t('purchases', 'purchases')}
            onExportSelected={() => purchaseSelection.exportSelected({ columns, fileName: 'aura_purchases' })}
            onBulkDelete={() =>
              purchaseSelection.runBulkDelete(
                (id) => axios.delete(`${API_BASE}/${id}`),
                { onRefresh: fetchPurchases, entityLabel: 'purchase order' }
              )
            }
            bulkDeleting={purchaseSelection.bulkDeleting}
            onClear={purchaseSelection.clearSelection}
          />

          {/* Purchases Table */}
          <Table
            columns={columns}
            dataSource={purchases}
            rowKey="id"
            rowSelection={purchaseSelection.rowSelection}
            onRow={buildDetailRowProps((record) => handleViewPurchase(record.id))}
            loading={loading}
            pagination={{
              current: pagination.page,
              pageSize: pagination.limit,
              total: pagination.totalRecords,
              showSizeChanger: true,
              pageSizeOptions: ['10', '20', '50', '100'],
              onChange: (page, limit) => setPagination({ ...pagination, page, limit })
            }}
            scroll={{ x: 1200 }}
          />
        </Card>
      ) : (
        /* Add / Edit Purchase Form */
        <Card
          bordered={false}
          style={{
            borderRadius: 8,
            background: adminTheme?.isDark ? (adminTheme.card || '#111827') : '#ffffff',
            borderColor: adminTheme?.isDark ? (adminTheme.border || 'rgba(255,255,255,0.1)') : '#e2e8f0',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
          }}
        >
          <div style={{ marginBottom: 20 }}>
            <Title level={4} style={{ margin: 0 }}>
              {editingPurchaseId ? t('edit_purchase', 'Edit Purchase Order') : t('new_purchase_order', 'Create New Purchase Order')}
            </Title>
            <Text type="secondary">
              {t('purchase_form_help', 'Select supplier, receiving warehouse, and pick products with specific variant attributes.')}
            </Text>
          </div>

          <Form
            form={purchaseForm}
            layout="vertical"
            onFinish={handleSubmitPurchaseForm}
            onFinishFailed={(errInfo) => {
              const missing = errInfo.errorFields.map(f => f.errors?.[0]).filter(Boolean);
              message.warning({
                content: `សូមបំពេញព័ត៌មានដែលចាំបាច់ (Required Fields)៖ ${missing.join(', ')}`,
                duration: 4
              });
            }}
          >
            <Row gutter={16}>
              <Col xs={24} md={6}>
                <Form.Item
                  name="reference_no"
                  label={t('reference_no', 'Reference No')}
                  rules={[{ required: true, message: 'Please provide reference no' }]}
                >
                  <Input placeholder="PO-YYYYMM-XXXX" />
                </Form.Item>
              </Col>
              <Col xs={24} md={6}>
                <Form.Item
                  name="supplier_id"
                  label={t('supplier', 'Supplier')}
                  rules={[{ required: true, message: 'Please select a supplier' }]}
                >
                  <Select placeholder="Select supplier" showSearch optionFilterProp="children">
                    {metadata.suppliers.map(s => (
                      <Option key={s.id} value={s.id}>{s.name} ({s.company || '-'})</Option>
                    ))}
                  </Select>
                </Form.Item>
              </Col>
              <Col xs={24} md={6}>
                <Form.Item
                  name="warehouse_id"
                  label={t('receiving_warehouse', 'Receiving Warehouse')}
                  rules={[{ required: true, message: 'Please select a warehouse' }]}
                >
                  <Select placeholder="Select warehouse">
                    {metadata.warehouses.map(w => (
                      <Option key={w.id} value={w.id}>{w.name} ({w.code})</Option>
                    ))}
                  </Select>
                </Form.Item>
              </Col>
              <Col xs={24} md={6}>
                <Form.Item
                  name="status"
                  label={t('purchase_status', 'Purchase Status')}
                  rules={[{ required: true }]}
                  extra={
                    stockReceivedEnabled
                      ? 'Stock Received (GRN) is ON — create as Pending/Ordered then receive via Stock Received.'
                      : 'Stock Received (GRN) is OFF — choose Received to post stock directly into warehouse.'
                  }
                >
                  <Select>
                    {!stockReceivedEnabled && (
                      <Option value="received">{t('status_received_desc', 'Received (Direct Stock-In / ចូលស្តុកផ្ទាល់)')}</Option>
                    )}
                    <Option value="pending">{t('status_pending_desc', 'Pending (Awaiting Stock Receive / Approval)')}</Option>
                    <Option value="ordered">{t('status_ordered_desc', 'Ordered (Awaiting shipment)')}</Option>
                    <Option value="draft">{t('status_draft_desc', 'Draft')}</Option>
                  </Select>
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col xs={24} md={6}>
                <Form.Item name="date" label={t('date', 'Date')} rules={[{ required: true }]}>
                  <Input type="date" />
                </Form.Item>
              </Col>
              <Col xs={24} md={6}>
                <Form.Item name="due_date" label={t('due_date', 'Due Date')}>
                  <Input type="date" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="note" label={t('note', 'Note / Instructions')}>
                  <Input placeholder="Supplier notes, purchase order instructions..." />
                </Form.Item>
              </Col>
            </Row>

            <Divider orientation="left" style={{ margin: '16px 0' }}>
              <Space>
                <ShoppingOutlined style={{ color: themeTokens.colorPrimary }} />
                <Text strong>{t('purchase_items', 'Purchase Items & Product Variants')}</Text>
              </Space>
            </Divider>

            {/* Product Quick-Add Search Bar */}
            <div
              style={{
                marginBottom: 16,
                background: adminTheme?.isDark ? (adminTheme.cardMuted || 'rgba(255,255,255,0.04)') : '#f1f5f9',
                padding: 12,
                borderRadius: 8,
                border: `1px solid ${adminTheme?.isDark ? (adminTheme.border || 'rgba(255,255,255,0.1)') : '#e2e8f0'}`,
              }}
            >
              <Row gutter={12} align="middle">
                <Col xs={24} md={18}>
                  <Select
                    showSearch
                    placeholder={t('search_products_to_add', 'Type product name or SKU to search and add to order...')}
                    style={{ width: '100%' }}
                    loading={productSearchLoading}
                    filterOption={false}
                    onSearch={(val) => fetchProductsForPicker(val)}
                    onChange={(val) => {
                      const prod = availableProducts.find(p => p.id === val);
                      if (prod) {
                        handleAddItemToForm(prod, null);
                      }
                    }}
                  >
                    {availableProducts.map((p, idx) => (
                      <Option key={`${p.id}-${idx}`} value={p.id}>
                        {p.code} - {p.name} (Cost: {formatCurrency(p.cost || 0)})
                      </Option>
                    ))}
                  </Select>
                </Col>
                <Col xs={24} md={6}>
                  <Text type="secondary" style={{ fontSize: 13, color: adminTheme?.isDark ? adminTheme.subtext : undefined }}>
                    {availableProducts.length} {t('products_available', 'products available in catalog')}
                  </Text>
                </Col>
              </Row>
            </div>

            {/* Items Table */}
            <Table
              dataSource={formItems}
              rowKey="key"
              pagination={false}
              bordered
              size="middle"
              locale={{
                emptyText: <Empty description={t('no_items_in_po', 'No items added. Use the product selector above to add products to this purchase order.')} />
              }}
              columns={[
                {
                  title: t('product', 'Product'),
                  key: 'product',
                  render: (_, item) => (
                    <div>
                      <Text strong>{item.product_name}</Text>
                      {item.variant_name && (
                        <div><Tag color="cyan">{item.variant_name}</Tag></div>
                      )}
                      <div><Text type="secondary" style={{ fontSize: 11 }}>SKU: {item.product_code}</Text></div>
                    </div>
                  )
                },
                {
                  title: t('unit', 'Unit'),
                  dataIndex: 'product_unit_code',
                  key: 'unit',
                  width: 100,
                  render: (val) => <Tag color="blue">{val || 'Unit'}</Tag>
                },
                {
                  title: t('quantity', 'Quantity'),
                  dataIndex: 'quantity',
                  key: 'quantity',
                  width: 130,
                  render: (val, item) => (
                    <InputNumber
                      min={0.01}
                      step={1}
                      value={val}
                      onChange={(newVal) => handleUpdateFormItem(item.key, 'quantity', newVal)}
                      style={{ width: '100%' }}
                    />
                  )
                },
                {
                  title: t('unit_cost', 'Unit Cost ($)'),
                  dataIndex: 'unit_cost',
                  key: 'unit_cost',
                  width: 140,
                  render: (val, item) => (
                    <InputNumber
                      min={0}
                      step={0.01}
                      precision={2}
                      value={val}
                      onChange={(newVal) => handleUpdateFormItem(item.key, 'unit_cost', newVal)}
                      style={{ width: '100%' }}
                    />
                  )
                },
                {
                  title: t('discount', 'Discount ($)'),
                  dataIndex: 'item_discount',
                  key: 'item_discount',
                  width: 120,
                  render: (val, item) => (
                    <InputNumber
                      min={0}
                      step={0.5}
                      value={val}
                      onChange={(newVal) => handleUpdateFormItem(item.key, 'item_discount', newVal)}
                      style={{ width: '100%' }}
                    />
                  )
                },
                {
                  title: t('subtotal', 'Subtotal ($)'),
                  dataIndex: 'subtotal',
                  key: 'subtotal',
                  align: 'right',
                  width: 140,
                  render: (val) => <Text strong>{formatCurrency(val)}</Text>
                },
                {
                  title: '',
                  key: 'remove',
                  width: 90,
                  align: 'center',
                  render: (_, item) => (
                    <Space size={4}>
                      <Tooltip title={t('edit_item_detail', 'Edit Item Details & Unit')}>
                        <Button
                          type="text"
                          icon={<EditOutlined style={{ color: '#2563eb' }} />}
                          onClick={() => {
                            setEditingFormItem(item);
                            setEditItemModalOpen(true);
                          }}
                        />
                      </Tooltip>
                      <Button
                        type="text"
                        danger
                        icon={<DeleteOutlined />}
                        onClick={() => handleRemoveFormItem(item.key)}
                      />
                    </Space>
                  )
                }
              ]}
            />

            {/* Calculations Summary Section */}
            <div
              style={{
                marginTop: 24,
                padding: 16,
                background: adminTheme?.isDark ? (adminTheme.cardMuted || 'rgba(255,255,255,0.04)') : '#f8fafc',
                borderRadius: 8,
                border: `1px solid ${adminTheme?.isDark ? (adminTheme.border || 'rgba(255,255,255,0.1)') : '#e2e8f0'}`,
              }}
            >
              <Row gutter={24}>
                <Col xs={24} md={12}>
                  <Row gutter={16}>
                    <Col span={8}>
                      <Form.Item name="order_discount" label={t('order_discount', 'Order Discount ($)')}>
                        <InputNumber min={0} step={1} precision={2} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item name="order_tax" label={t('order_tax', 'Order Tax ($)')}>
                        <InputNumber min={0} step={1} precision={2} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item name="shipping" label={t('shipping', 'Shipping ($)')}>
                        <InputNumber min={0} step={1} precision={2} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Row gutter={16}>
                    <Col span={12}>
                      <Form.Item name="paid" label={t('initial_payment', 'Initial Payment ($)')}>
                        <InputNumber min={0} step={1} precision={2} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item name="paid_by" label={t('payment_method', 'Payment Method')}>
                        <Select>
                          <Option value="cash">{t('cash', 'Cash')}</Option>
                          <Option value="bank_transfer">{t('bank_transfer', 'Bank Transfer')}</Option>
                          <Option value="khqr">{t('khqr', 'ABA KHQR')}</Option>
                          <Option value="cheque">{t('cheque', 'Cheque')}</Option>
                        </Select>
                      </Form.Item>
                    </Col>
                  </Row>
                </Col>

                <Col xs={24} md={12}>
                  <Card
                    size="small"
                    style={{
                      background: adminTheme?.isDark ? (adminTheme.card || '#111827') : '#ffffff',
                      borderRadius: 6,
                      borderColor: adminTheme?.isDark ? (adminTheme.border || 'rgba(255,255,255,0.1)') : '#e2e8f0',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                      <Text type="secondary">{t('items_subtotal', 'Items Subtotal')}:</Text>
                      <Text strong>{formatCurrency(formCalculations.itemsSubtotal)}</Text>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                      <Text type="secondary">{t('order_discount', 'Order Discount')}:</Text>
                      <Text style={{ color: '#dc2626' }}>- {formatCurrency(formCalculations.orderDiscount)}</Text>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                      <Text type="secondary">{t('order_tax', 'Order Tax')}:</Text>
                      <Text>+ {formatCurrency(formCalculations.orderTax)}</Text>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                      <Text type="secondary">{t('shipping', 'Shipping')}:</Text>
                      <Text>+ {formatCurrency(formCalculations.shipping)}</Text>
                    </div>
                    <Divider style={{ margin: '8px 0', borderColor: adminTheme?.isDark ? (adminTheme.border || 'rgba(255,255,255,0.1)') : undefined }} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                      <Title level={4} style={{ margin: 0 }}>{t('grand_total', 'Grand Total')}:</Title>
                      <Title level={4} style={{ margin: 0, color: themeTokens.colorPrimary }}>
                        {formatCurrency(formCalculations.grandTotal)}
                      </Title>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                      <Text type="secondary">{t('paid', 'Paid')}:</Text>
                      <Text style={{ color: '#16a34a' }}>{formatCurrency(formCalculations.paid)}</Text>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <Text strong>{t('balance_due', 'Balance Due')}:</Text>
                      <Text strong style={{ color: formCalculations.balance > 0 ? '#dc2626' : '#16a34a' }}>
                        {formatCurrency(formCalculations.balance)}
                      </Text>
                    </div>
                  </Card>
                </Col>
              </Row>
            </div>

            <div style={{ marginTop: 24, display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
              <Button onClick={() => setActiveTab('list')}>
                {t('cancel', 'Cancel')}
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={submittingPurchase}
                style={{ background: themeTokens.colorPrimary }}
              >
                {editingPurchaseId ? t('update_purchase', 'Update Purchase') : t('create_purchase', 'Create Purchase Order')}
              </Button>
            </div>
          </Form>
        </Card>
      )}

      {/* View Purchase Details Modal / Printable Invoice */}
      <Modal
        title={null}
        open={viewModalVisible}
        onCancel={() => setViewModalVisible(false)}
        width={900}
        footer={[
          <Button key="print" icon={<PrinterOutlined />} onClick={() => window.print()}>
            {t('print', 'Print Purchase Voucher')}
          </Button>,
          selectedPurchase?.status !== 'received' && selectedPurchase?.status !== 'cancelled' && selectedPurchase?.status !== 'returned' && stockReceivedEnabled && (
            <Button
              key="add_sr"
              type="primary"
              icon={<InboxOutlined />}
              onClick={() => {
                setViewModalVisible(false);
                navigate(`/admins/stock-received/add?purchase_id=${selectedPurchase.id}`);
              }}
              style={{ background: '#2563eb' }}
            >
              {t('add_stock_received', 'Add Stock Received (GRN)')}
            </Button>
          ),
          selectedPurchase?.status !== 'received' && selectedPurchase?.status !== 'cancelled' && selectedPurchase?.status !== 'returned' && stockReceivedEnabled && (
            <Button
              key="rcv"
              type="primary"
              icon={<CheckCircleOutlined />}
              onClick={() => {
                setViewModalVisible(false);
                handleOpenReceiveModal(selectedPurchase);
              }}
              style={{ background: '#16a34a' }}
            >
              {t('receive_goods_quick', 'Quick Receive GRN')}
            </Button>
          ),
          selectedPurchase?.status !== 'received' && selectedPurchase?.status !== 'cancelled' && selectedPurchase?.status !== 'returned' && !stockReceivedEnabled && (
            <Button
              key="direct_rcv"
              type="primary"
              icon={<CheckCircleOutlined />}
              onClick={() => {
                Modal.confirm({
                  title: t('confirm_direct_receive', 'ទទួលទំនិញចូលស្តុកផ្ទាល់? (Direct Stock-In)'),
                  content: `Mark ${selectedPurchase.referenceNo} as Received and immediately add all items into warehouse stock?`,
                  okText: 'Yes, Receive Now',
                  onOk: () => handleStatusChange(selectedPurchase.id, 'received'),
                });
              }}
              style={{ background: '#16a34a' }}
            >
              {t('direct_receive_stock', 'Receive Into Stock (Direct)')}
            </Button>
          ),
          selectedPurchase?.paymentStatus !== 'paid' && selectedPurchase?.status !== 'cancelled' && (
            <Button
              key="pay"
              type="primary"
              icon={<DollarOutlined />}
              onClick={() => {
                setViewModalVisible(false);
                handleOpenPaymentModal(selectedPurchase);
              }}
              style={{ background: '#d97706' }}
            >
              {t('add_payment', 'Add Payment')}
            </Button>
          ),
          <Button key="close" onClick={() => setViewModalVisible(false)}>
            {t('close', 'Close')}
          </Button>
        ]}
      >
        {viewLoading ? (
          <div style={{ textAlign: 'center', padding: 40 }}><Spin size="large" /></div>
        ) : selectedPurchase ? (
          <div className="printable-purchase-voucher" style={{ padding: '10px 0' }}>
            {/* Voucher Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #e2e8f0', paddingBottom: 16, marginBottom: 16 }}>
              <div>
                <Title level={4} style={{ margin: 0, color: themeTokens.colorPrimary }}>AURA SUPPLY ERP</Title>
                <Text type="secondary">Procurement & Inventory Intake Voucher</Text>
                <div style={{ marginTop: 8 }}>
                  <Text strong>{t('warehouse', 'Warehouse')}: </Text>
                  <Text>{selectedPurchase.warehouseName} ({selectedPurchase.warehouseCode})</Text>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <Title level={3} style={{ margin: 0 }}>{selectedPurchase.referenceNo}</Title>
                <div><Text type="secondary">{t('date', 'Date')}: {new Date(selectedPurchase.date).toLocaleDateString()}</Text></div>
                <div style={{ marginTop: 4 }}>
                  {getStatusTag(selectedPurchase.status)} {getPaymentStatusTag(selectedPurchase.paymentStatus)}
                </div>
              </div>
            </div>

            {/* Supplier and Order Meta */}
            <Row gutter={16} style={{ marginBottom: 16 }}>
              <Col span={12}>
                <Card size="small" title={t('supplier_info', 'Supplier Information')} bordered>
                  <Text strong>{selectedPurchase.supplierDetails?.name}</Text>
                  {selectedPurchase.supplierDetails?.company && <div><Text>{selectedPurchase.supplierDetails.company}</Text></div>}
                  {selectedPurchase.supplierDetails?.phone && <div><Text type="secondary">{t('phone', 'Phone')}: {selectedPurchase.supplierDetails.phone}</Text></div>}
                  {selectedPurchase.supplierDetails?.email && <div><Text type="secondary">{t('email', 'Email')}: {selectedPurchase.supplierDetails.email}</Text></div>}
                </Card>
              </Col>
              <Col span={12}>
                <Card size="small" title={t('order_meta', 'Order Details')} bordered>
                  <div><Text type="secondary">{t('order_ref', 'Order Ref')}: </Text><Text>{selectedPurchase.orderRef || '-'}</Text></div>
                  <div><Text type="secondary">{t('due_date', 'Due Date')}: </Text><Text>{selectedPurchase.dueDate ? new Date(selectedPurchase.dueDate).toLocaleDateString() : '-'}</Text></div>
                  <div><Text type="secondary">{t('note', 'Note')}: </Text><Text>{selectedPurchase.note || '-'}</Text></div>
                </Card>
              </Col>
            </Row>

            {/* Items Table */}
            <Table
              dataSource={selectedPurchase.items || []}
              rowKey="id"
              pagination={false}
              size="small"
              bordered
              columns={[
                {
                  title: t('product', 'Product / Variant'),
                  render: (_, it) => (
                    <div>
                      <Text strong>{it.productName}</Text>
                      {it.variantName && <div><Tag color="cyan">{it.variantName}</Tag></div>}
                      <div><Text type="secondary" style={{ fontSize: 11 }}>SKU: {it.productCode}</Text></div>
                    </div>
                  )
                },
                {
                  title: t('ordered_qty', 'Ordered Qty'),
                  dataIndex: 'quantity',
                  align: 'right',
                  render: (val, it) => `${val} ${it.unitCode || 'Unit'}`
                },
                {
                  title: t('received_qty', 'Received'),
                  dataIndex: 'quantityReceived',
                  align: 'right',
                  render: (val) => <Text style={{ color: '#16a34a' }}>{val}</Text>
                },
                {
                  title: t('balance_qty', 'Remaining'),
                  dataIndex: 'quantityBalance',
                  align: 'right',
                  render: (val) => <Text style={{ color: val > 0 ? '#dc2626' : '#64748b' }}>{val}</Text>
                },
                {
                  title: t('unit_cost', 'Unit Cost'),
                  dataIndex: 'unitCost',
                  align: 'right',
                  render: (val) => formatCurrency(val)
                },
                {
                  title: t('subtotal', 'Subtotal'),
                  dataIndex: 'subtotal',
                  align: 'right',
                  render: (val) => <Text strong>{formatCurrency(val)}</Text>
                }
              ]}
            />

            {/* Financial Summary */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
              <div style={{ width: 320 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Text>{t('subtotal', 'Subtotal')}:</Text>
                  <Text>{formatCurrency(selectedPurchase.total)}</Text>
                </div>
                {selectedPurchase.orderDiscount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <Text>{t('order_discount', 'Order Discount')}:</Text>
                    <Text style={{ color: '#dc2626' }}>- {formatCurrency(selectedPurchase.orderDiscount)}</Text>
                  </div>
                )}
                {selectedPurchase.orderTax > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <Text>{t('tax', 'Order Tax')}:</Text>
                    <Text>+ {formatCurrency(selectedPurchase.orderTax)}</Text>
                  </div>
                )}
                {selectedPurchase.shipping > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <Text>{t('shipping', 'Shipping')}:</Text>
                    <Text>+ {formatCurrency(selectedPurchase.shipping)}</Text>
                  </div>
                )}
                <Divider style={{ margin: '8px 0' }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Text strong style={{ fontSize: 16 }}>{t('grand_total', 'Grand Total')}:</Text>
                  <Text strong style={{ fontSize: 16, color: themeTokens.colorPrimary }}>{formatCurrency(selectedPurchase.grandTotal)}</Text>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Text style={{ color: '#16a34a' }}>{t('paid', 'Paid')}:</Text>
                  <Text style={{ color: '#16a34a', fontWeight: 600 }}>{formatCurrency(selectedPurchase.paid)}</Text>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Text strong>{t('balance_due', 'Balance Due')}:</Text>
                  <Text strong style={{ color: selectedPurchase.balance > 0 ? '#dc2626' : '#16a34a' }}>
                    {formatCurrency(selectedPurchase.balance)}
                  </Text>
                </div>
              </div>
            </div>

            {/* Payment Records Section */}
            {selectedPurchase.payments && selectedPurchase.payments.length > 0 && (
              <div style={{ marginTop: 24 }}>
                <Divider orientation="left"><CreditCardOutlined /> {t('payment_history', 'Payment History')}</Divider>
                <Table
                  dataSource={selectedPurchase.payments}
                  rowKey="id"
                  pagination={false}
                  size="small"
                  columns={[
                    { title: t('date', 'Date'), dataIndex: 'date', render: (val) => new Date(val).toLocaleDateString() },
                    { title: t('reference', 'Reference'), dataIndex: 'referenceNo' },
                    { title: t('paid_by', 'Paid By'), dataIndex: 'paidBy', render: (val) => <Tag>{val}</Tag> },
                    { title: t('amount', 'Amount'), dataIndex: 'amount', align: 'right', render: (val) => <Text strong style={{ color: '#16a34a' }}>{formatCurrency(val)}</Text> },
                    { title: t('note', 'Note'), dataIndex: 'note' },
                    {
                      title: '',
                      key: 'del',
                      align: 'center',
                      render: (_, pay) => (
                        <Popconfirm
                          title={t('delete_payment_confirm', 'Delete this payment record?')}
                          onConfirm={() => handleDeletePayment(selectedPurchase.id, pay.id)}
                        >
                          <Button type="text" danger icon={<DeleteOutlined />} size="small" />
                        </Popconfirm>
                      )
                    }
                  ]}
                />
              </div>
            )}

            {/* Linked Stock Received Vouchers (GRN) */}
            {selectedPurchase.stockReceipts && selectedPurchase.stockReceipts.length > 0 && (
              <div style={{ marginTop: 24 }}>
                <Divider orientation="left">
                  <Space>
                    <InboxOutlined style={{ color: '#2563eb' }} />
                    <span>{t('stock_received_vouchers', 'Stock Received Vouchers (GRN)')}</span>
                    <Button size="small" type="link" onClick={() => { setViewModalVisible(false); navigate('/admins/stock-received'); }}>
                      Open Stock Received List →
                    </Button>
                  </Space>
                </Divider>
                <Table
                  dataSource={selectedPurchase.stockReceipts}
                  rowKey="id"
                  pagination={false}
                  size="small"
                  columns={[
                    { title: t('date', 'Date'), dataIndex: 'date', render: (val) => new Date(val).toLocaleString() },
                    { title: 'GRN Ref', dataIndex: 'referenceNo', render: (val, sr) => <Tag color="blue">{val || `STR-${sr.id}`}</Tag> },
                    { title: t('warehouse', 'Warehouse'), dataIndex: 'warehouseName' },
                    { title: 'SI / DN Ref', render: (_, sr) => [sr.siReferenceNo && `SI: ${sr.siReferenceNo}`, sr.dnReference && `DN: ${sr.dnReference}`].filter(Boolean).join(' | ') || '-' },
                    { title: 'Received By', dataIndex: 'receivedBy', render: (val) => val || '-' },
                    { title: t('status', 'Status'), dataIndex: 'status', render: (val) => <Tag color={val === 'cancelled' ? 'red' : 'green'}>{val?.toUpperCase()}</Tag> },
                    { title: t('quantity', 'Total Qty'), dataIndex: 'totalQty', align: 'right', render: (val) => <Text strong>{val}</Text> },
                  ]}
                />
              </div>
            )}

            {/* Stock Movement Goods Receipt History */}
            {selectedPurchase.stockMovements && selectedPurchase.stockMovements.length > 0 && (
              <div style={{ marginTop: 24 }}>
                <Divider orientation="left"><InboxOutlined /> {t('goods_receipt_history', 'Goods Receipt History (Stock Movement Ledger)')}</Divider>
                <Table
                  dataSource={selectedPurchase.stockMovements}
                  rowKey="id"
                  pagination={false}
                  size="small"
                  columns={[
                    { title: t('date', 'Date'), dataIndex: 'date', render: (val) => new Date(val).toLocaleString() },
                    {
                      title: 'Type / GRN',
                      render: (_, sm) => (
                        <Space size={4}>
                          <Tag color={sm.transaction === 'Purchase Reversal' ? 'red' : 'cyan'}>{sm.transaction}</Tag>
                          {sm.grnReferenceNo && <Text type="secondary" style={{ fontSize: 12 }}>({sm.grnReferenceNo})</Text>}
                        </Space>
                      )
                    },
                    { title: t('reference', 'Ref'), dataIndex: 'referenceNo' },
                    { title: t('warehouse', 'Warehouse'), dataIndex: 'warehouseName', render: (v) => v || '-' },
                    { title: t('product', 'Product'), dataIndex: 'productName', render: (v, sm) => sm.variantName ? `${v} (${sm.variantName})` : v },
                    {
                      title: t('quantity_received', 'Qty Change'),
                      dataIndex: 'quantity',
                      align: 'right',
                      render: (val, sm) => (
                        <Tag color={val >= 0 ? 'green' : 'red'}>
                          {val >= 0 ? `+${val}` : val} {sm.unitCode || 'Unit'}
                        </Tag>
                      )
                    },
                    { title: t('unit_cost', 'Cost'), dataIndex: 'realUnitCost', align: 'right', render: (val) => formatCurrency(val) }
                  ]}
                />
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      {/* Goods Receiving Modal */}
      <Modal
        title={
          <Space>
            <InboxOutlined style={{ color: '#16a34a' }} />
            <span>{t('receive_goods_title', 'Receive Goods Into Warehouse')} - {selectedPurchase?.referenceNo}</span>
          </Space>
        }
        open={receiveModalVisible}
        onCancel={() => setReceiveModalVisible(false)}
        width={800}
        footer={[
          <Button key="cancel" onClick={() => setReceiveModalVisible(false)}>
            {t('cancel', 'Cancel')}
          </Button>,
          <Button
            key="fill_all"
            onClick={() => {
              setReceiveItems(receiveItems.map(it => ({ ...it, quantity_to_receive: it.quantityBalance })));
            }}
          >
            {t('receive_all_remaining', 'Receive All Remaining')}
          </Button>,
          <Button
            key="submit"
            type="primary"
            loading={submittingReceive}
            onClick={handleSubmitReceive}
            style={{ background: '#16a34a' }}
          >
            {t('confirm_receipt', 'Confirm & Update Stock')}
          </Button>
        ]}
      >
        <Alert
          message={t('receiving_alert_title', 'Inventory Stock Intake')}
          description={t('receiving_alert_desc', 'Entering quantities here will immediately update warehouse stock and variant inventory levels via the stock movement ledger.')}
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
        />

        <Table
          dataSource={receiveItems}
          rowKey="item_id"
          pagination={false}
          size="middle"
          bordered
          columns={[
            {
              title: t('product', 'Product / Variant'),
              render: (_, it) => (
                <div>
                  <Text strong>{it.productName}</Text>
                  {it.variantName && <div><Tag color="cyan">{it.variantName}</Tag></div>}
                  <div><Text type="secondary" style={{ fontSize: 11 }}>SKU: {it.productCode}</Text></div>
                </div>
              )
            },
            {
              title: t('ordered', 'Ordered'),
              dataIndex: 'quantity',
              align: 'right',
              width: 90
            },
            {
              title: t('already_received', 'Already Rcvd'),
              dataIndex: 'quantityReceived',
              align: 'right',
              width: 110,
              render: (val) => <Text style={{ color: '#16a34a' }}>{val}</Text>
            },
            {
              title: t('remaining_balance', 'Remaining'),
              dataIndex: 'quantityBalance',
              align: 'right',
              width: 110,
              render: (val) => <Text strong style={{ color: val > 0 ? '#dc2626' : '#64748b' }}>{val}</Text>
            },
            {
              title: t('quantity_to_receive', 'Quantity to Receive'),
              dataIndex: 'quantity_to_receive',
              width: 170,
              render: (val, it) => (
                <InputNumber
                  min={0}
                  max={it.quantityBalance}
                  step={1}
                  value={val}
                  onChange={(newVal) => {
                    const updated = receiveItems.map(item =>
                      item.item_id === it.item_id ? { ...item, quantity_to_receive: newVal } : item
                    );
                    setReceiveItems(updated);
                  }}
                  style={{ width: '100%' }}
                />
              )
            }
          ]}
        />

        {/* Stock Received (GRN) Metadata */}
        <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid rgba(148,163,184,0.25)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <Text strong>Stock Received (GRN) Details</Text>
            {selectedPurchase?.id && (
              <Button
                type="link"
                size="small"
                icon={<FileTextOutlined />}
                onClick={() => {
                  setReceiveModalVisible(false);
                  navigate(`/admins/stock-received/add?purchase_id=${selectedPurchase.id}`);
                }}
              >
                Open Full Stock Received Form →
              </Button>
            )}
          </div>
          <Row gutter={[12, 12]}>
            <Col xs={24} sm={8}>
              <Text type="secondary" style={{ fontSize: 12 }}>Destination Warehouse</Text>
              <Select
                style={{ width: '100%', marginTop: 4 }}
                value={receiveMeta.warehouse_id || selectedPurchase?.warehouseId}
                onChange={(val) => setReceiveMeta(prev => ({ ...prev, warehouse_id: val }))}
              >
                {(metadata.warehouses || []).map(wh => (
                  <Option key={wh.id} value={wh.id}>{wh.name} ({wh.code})</Option>
                ))}
              </Select>
            </Col>
            <Col xs={24} sm={8}>
              <Text type="secondary" style={{ fontSize: 12 }}>GRN Reference (blank = auto)</Text>
              <Input
                style={{ marginTop: 4 }}
                placeholder="Auto STR-YYYYMM-XXXX"
                value={receiveMeta.re_reference_no}
                onChange={(e) => setReceiveMeta(prev => ({ ...prev, re_reference_no: e.target.value }))}
              />
            </Col>
            <Col xs={24} sm={8}>
              <Text type="secondary" style={{ fontSize: 12 }}>Received By</Text>
              <Input
                style={{ marginTop: 4 }}
                placeholder="Warehouse Staff"
                value={receiveMeta.received_by}
                onChange={(e) => setReceiveMeta(prev => ({ ...prev, received_by: e.target.value }))}
              />
            </Col>
            <Col xs={24} sm={8}>
              <Text type="secondary" style={{ fontSize: 12 }}>Supplier Invoice Ref (SI)</Text>
              <Input
                style={{ marginTop: 4 }}
                placeholder="SI Reference"
                value={receiveMeta.si_reference_no}
                onChange={(e) => setReceiveMeta(prev => ({ ...prev, si_reference_no: e.target.value }))}
              />
            </Col>
            <Col xs={24} sm={8}>
              <Text type="secondary" style={{ fontSize: 12 }}>Delivery Note Ref (DN)</Text>
              <Input
                style={{ marginTop: 4 }}
                placeholder="DN Reference"
                value={receiveMeta.dn_reference}
                onChange={(e) => setReceiveMeta(prev => ({ ...prev, dn_reference: e.target.value }))}
              />
            </Col>
            <Col xs={24} sm={8}>
              <Text type="secondary" style={{ fontSize: 12 }}>Receipt Note</Text>
              <Input
                style={{ marginTop: 4 }}
                placeholder="Receiving remarks..."
                value={receiveMeta.note}
                onChange={(e) => setReceiveMeta(prev => ({ ...prev, note: e.target.value }))}
              />
            </Col>
          </Row>
        </div>
      </Modal>

      {/* Add Payment Modal */}
      <Modal
        title={
          <Space>
            <DollarOutlined style={{ color: '#d97706' }} />
            <span>{t('add_supplier_payment', 'Record Supplier Payment')} - {selectedPurchase?.referenceNo}</span>
          </Space>
        }
        open={paymentModalVisible}
        onCancel={() => setPaymentModalVisible(false)}
        footer={null}
      >
        <div style={{ marginBottom: 16 }}>
          <Text type="secondary">{t('total_amount', 'Total Amount')}: </Text>
          <Text strong>{formatCurrency(selectedPurchase?.grandTotal || 0)}</Text>
          <span style={{ margin: '0 8px' }}>|</span>
          <Text type="secondary">{t('already_paid', 'Already Paid')}: </Text>
          <Text style={{ color: '#16a34a' }}>{formatCurrency(selectedPurchase?.paid || 0)}</Text>
          <span style={{ margin: '0 8px' }}>|</span>
          <Text type="secondary">{t('balance_due', 'Balance Due')}: </Text>
          <Text strong style={{ color: '#dc2626' }}>{formatCurrency(selectedPurchase?.balance || 0)}</Text>
        </div>

        <Form
          form={paymentForm}
          layout="vertical"
          onFinish={handleSubmitPayment}
        >
          <Form.Item
            name="amount"
            label={t('payment_amount', 'Payment Amount ($)')}
            rules={[{ required: true, message: 'Please enter payment amount' }]}
          >
            <InputNumber min={0.01} step={1} precision={2} style={{ width: '100%' }} />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="paid_by"
                label={t('paid_by', 'Payment Method')}
                rules={[{ required: true }]}
              >
                <Select>
                  <Option value="cash">{t('cash', 'Cash')}</Option>
                  <Option value="bank_transfer">{t('bank_transfer', 'Bank Transfer')}</Option>
                  <Option value="khqr">{t('khqr', 'ABA KHQR')}</Option>
                  <Option value="cheque">{t('cheque', 'Cheque')}</Option>
                  <Option value="credit_card">{t('credit_card', 'Credit Card')}</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="date" label={t('payment_date', 'Payment Date')} rules={[{ required: true }]}>
                <Input type="date" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="reference_no" label={t('payment_reference', 'Payment Reference')}>
            <Input placeholder="PAY-PO-XXXX" />
          </Form.Item>

          <Form.Item name="cheque_no" label={t('cheque_or_bank_ref', 'Cheque / Bank Reference No')}>
            <Input placeholder="e.g. TR-92849184" />
          </Form.Item>

          <Form.Item name="note" label={t('note', 'Note')}>
            <Input.TextArea rows={2} placeholder="Optional payment remarks..." />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setPaymentModalVisible(false)}>
              {t('cancel', 'Cancel')}
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={submittingPayment}
              style={{ background: '#d97706' }}
            >
              {t('save_payment', 'Save Payment')}
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Edit Item Detail & Multi-Unit Modal (AURA_v1 Concept) */}
      <BpasItemEditModal
        open={editItemModalOpen}
        onClose={() => setEditItemModalOpen(false)}
        item={editingFormItem}
        units={metadata.units || []}
        taxRates={metadata.taxRates || []}
        onSave={handleSavePurchaseModalItem}
        mode="procurement"
      />
    </div>
  );
};

export default BpasPurchasesWorkspace;
