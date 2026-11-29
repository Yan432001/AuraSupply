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
  Form,
  InputNumber,
  message,
  Divider,
  Empty,
  AutoComplete,
  Spin,
} from 'antd';
import {
  DeleteOutlined,
  ArrowLeftOutlined,
  CheckOutlined,
  BarcodeOutlined,
  EditOutlined,
  FileTextOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import dayjs from 'dayjs';
import { formatCurrency } from '../../../utils/uiTheme';
import { useAdminTheme } from '../../../hooks/useAdminTheme';
import { useTranslation } from '../../../contexts/LanguageContext';
import BpasItemEditModal from '../../../components/common/BpasItemEditModal';

const { Title, Text } = Typography;
const { Option } = Select;
const { TextArea } = Input;

const API_BASE = '/api/admin/quotes';

export default function QuoteFormEditor({ mode = 'add', quoteId = null, duplicateId = null }) {
  const isEdit = mode === 'edit' && Boolean(quoteId);
  const { t } = useTranslation();
  const navigate = useNavigate();
  const adminTheme = useAdminTheme();
  const themeTokens = adminTheme?.themeTokens || adminTheme || {};
  const isDark = adminTheme?.isDark;
  const [form] = Form.useForm();
  const searchInputRef = useRef(null);

  const [loadingPage, setLoadingPage] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [customers, setCustomers] = useState([]);
  const [billers, setBillers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [units, setUnits] = useState([]);
  const [taxRates, setTaxRates] = useState([]);
  const [salemans, setSalemans] = useState([]);

  const [selectedWarehouseId, setSelectedWarehouseId] = useState(1);
  const [formItems, setFormItems] = useState([]);

  // Product Autocomplete
  const [searchValue, setSearchValue] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);

  // Item Edit Modal
  const [editingItem, setEditingItem] = useState(null);
  const [editingIndex, setEditingIndex] = useState(-1);
  const [editModalVisible, setEditModalVisible] = useState(false);

  // Order-level adjustments
  const [orderDiscount, setOrderDiscount] = useState('0');
  const [orderTaxId, setOrderTaxId] = useState(null);
  const [shipping, setShipping] = useState(0);

  useEffect(() => {
    loadInitialData();
  }, [quoteId, duplicateId]);

  const mapBackendItems = (items = []) =>
    items.map((it) => ({
      product_id: it.product_id,
      product_code: it.product_code,
      product_name: it.product_name,
      product_type: it.product_type || 'standard',
      option_id: it.option_id || null,
      description: it.comment || '',
      net_unit_price: Number(it.real_unit_price || it.unit_price || it.net_unit_price || 0),
      unit_price: Number(it.unit_price || it.net_unit_price || 0),
      real_unit_price: Number(it.real_unit_price || it.unit_price || 0),
      quantity: Number(it.quantity || 1),
      unit_quantity: Number(it.unit_quantity || it.quantity || 1),
      product_unit_id: it.product_unit_id || 1,
      product_unit_code: it.product_unit_code || it.unit_code || 'Unit',
      qoh: Number(it.qoh || 0),
      item_discount: String(it.discount || it.item_discount || '0'),
      item_tax: Number(it.item_tax || 0),
      tax_rate_id: it.tax_rate_id || null,
      tax: it.tax || '',
    }));

  const loadInitialData = async () => {
    try {
      setLoadingPage(true);
      const metaRes = await axios.get(`${API_BASE}/meta/options`);
      let nextRef = `QU-${dayjs().format('YYYYMM')}-0001`;
      let defaultWh = 1;
      let defaultBiller = 1;
      let defaultCustomer = 1;

      if ((metaRes.data?.status || metaRes.data?.success) && metaRes.data?.data) {
        const d = metaRes.data.data;
        setCustomers(d.customers || []);
        setBillers(d.billers || []);
        setWarehouses(d.warehouses || []);
        setUnits(d.units || []);
        setTaxRates(d.taxRates || []);
        setSalemans(d.salemans || []);

        defaultWh = d.warehouses?.[0]?.id || 1;
        defaultBiller = d.billers?.[0]?.id || 1;
        defaultCustomer = d.customers?.[0]?.id || 1;
        nextRef = d.nextReference || d.nextReferenceNo || nextRef;
      }

      const sourceId = isEdit ? quoteId : duplicateId;
      if (sourceId) {
        const qRes = await axios.get(`${API_BASE}/${sourceId}`);
        if ((qRes.data?.status || qRes.data?.success) && qRes.data?.data) {
          const q = qRes.data.data;
          setSelectedWarehouseId(q.warehouse_id || defaultWh);
          setOrderDiscount(String(q.order_discount_id || q.order_discount || '0'));
          setOrderTaxId(q.order_tax_id ? Number(q.order_tax_id) : null);
          setShipping(Number(q.shipping || 0));

          form.setFieldsValue({
            date: isEdit && q.date ? dayjs(q.date).format('YYYY-MM-DD') : dayjs().format('YYYY-MM-DD'),
            reference_no: isEdit ? q.reference_no : nextRef,
            valid_day: q.valid_day || dayjs().add(15, 'day').format('YYYY-MM-DD'),
            warehouse_id: q.warehouse_id || defaultWh,
            biller_id: q.biller_id || defaultBiller,
            customer_id: q.customer_id || defaultCustomer,
            saleman_by: q.saleman_by ? Number(q.saleman_by) : null,
            status: isEdit ? q.status || 'pending' : 'pending',
            note: q.note || '',
            internal_note: q.internal_note || '',
            payment_note: q.payment_note || '',
          });

          setFormItems(mapBackendItems(q.items || []));
          return;
        }
      }

      setSelectedWarehouseId(defaultWh);
      form.setFieldsValue({
        date: dayjs().format('YYYY-MM-DD'),
        reference_no: nextRef,
        valid_day: dayjs().add(15, 'day').format('YYYY-MM-DD'),
        warehouse_id: defaultWh,
        biller_id: defaultBiller,
        customer_id: defaultCustomer,
        saleman_by: null,
        status: 'pending',
        note: '',
        internal_note: '',
        payment_note: '',
      });
    } catch (err) {
      console.error('Error loading quote form data:', err);
      message.error(err.response?.data?.message || 'Failed to load quotation form data');
    } finally {
      setLoadingPage(false);
    }
  };

  const fetchSuggestions = async (term) => {
    if (!term || term.trim().length === 0) {
      setSuggestions([]);
      return;
    }
    try {
      setSearching(true);
      const res = await axios.get('/api/admin/sales/suggestions', {
        params: {
          term: term.trim(),
          warehouse_id: selectedWarehouseId || 1,
        },
      });
      if ((res.data?.status || res.data?.success) && Array.isArray(res.data?.data)) {
        setSuggestions(res.data.data);
      } else {
        setSuggestions([]);
      }
    } catch (_) {
      setSuggestions([]);
    } finally {
      setSearching(false);
    }
  };

  const handleSelectProduct = (productCode) => {
    const found = suggestions.find((p) => p.code === productCode);
    if (!found) return;

    const existingIndex = formItems.findIndex((i) => i.product_id === found.id);
    if (existingIndex >= 0) {
      const updated = [...formItems];
      updated[existingIndex].quantity = (Number(updated[existingIndex].quantity) || 1) + 1;
      updated[existingIndex].unit_quantity = updated[existingIndex].quantity;
      setFormItems(updated);
    } else {
      setFormItems([
        ...formItems,
        {
          product_id: found.id,
          product_code: found.code,
          product_name: found.name,
          product_type: found.type || 'standard',
          option_id: null,
          description: '',
          net_unit_price: Number(found.price) || 0,
          unit_price: Number(found.price) || 0,
          real_unit_price: Number(found.price) || 0,
          base_unit_id: found.base_unit_id || found.unit_id || 1,
          base_unit_price: Number(found.base_unit_price || found.price) || 0,
          quantity: 1,
          unit_quantity: 1,
          product_unit_id: found.unit_id || 1,
          unit_id: found.unit_id || 1,
          product_unit_code: found.unit_name || found.unit_code || 'Unit',
          unit_name: found.unit_name || found.unit_code || 'Unit',
          units: found.units || [],
          variants: found.variants || [],
          qoh: Number(found.qoh) || 0,
          item_discount: '0',
          item_tax: 0,
          tax_rate_id: null,
          tax: '',
        },
      ]);
    }
    setSearchValue('');
    setSuggestions([]);
    if (searchInputRef.current) searchInputRef.current.focus();
  };

  const handleUpdateItemField = (index, field, value) => {
    const updated = [...formItems];
    updated[index][field] = value;
    if (field === 'quantity') updated[index].unit_quantity = value;
    if (field === 'net_unit_price') {
      updated[index].unit_price = value;
      updated[index].real_unit_price = value;
    }
    setFormItems(updated);
  };

  const handleRemoveItem = (index) => {
    setFormItems(formItems.filter((_, idx) => idx !== index));
  };

  const handleOpenEditItem = (item, index) => {
    setEditingItem(item);
    setEditingIndex(index);
    setEditModalVisible(true);
  };

  const handleSaveEditedItem = (savedData) => {
    if (editingIndex < 0) return;
    const updated = [...formItems];
    const nextPrice = Number(savedData.unit_price ?? savedData.real_unit_price ?? savedData.net_unit_price ?? updated[editingIndex].net_unit_price);
    const nextQty = Number(savedData.unit_quantity ?? savedData.quantity ?? updated[editingIndex].quantity);
    updated[editingIndex] = {
      ...updated[editingIndex],
      ...savedData,
      quantity: nextQty,
      unit_quantity: nextQty,
      net_unit_price: nextPrice,
      unit_price: nextPrice,
      real_unit_price: nextPrice,
      item_discount: savedData.discount !== undefined ? String(savedData.discount) : updated[editingIndex].item_discount,
      product_unit_id: savedData.product_unit_id || updated[editingIndex].product_unit_id,
      unit_id: savedData.product_unit_id || updated[editingIndex].unit_id,
      product_unit_code: savedData.product_unit_code || savedData.unit_name || updated[editingIndex].product_unit_code,
      unit_name: savedData.unit_name || savedData.product_unit_code || updated[editingIndex].unit_name,
      description: savedData.description !== undefined ? savedData.description : updated[editingIndex].description,
    };
    setFormItems(updated);
    setEditModalVisible(false);
  };

  const calculations = useMemo(() => {
    let itemsTotal = 0;
    let totalLineDiscount = 0;
    let totalLineTax = 0;
    let totalQty = 0;

    formItems.forEach((item) => {
      const qty = Number(item.quantity) || 0;
      const unitPrice = Number(item.net_unit_price) || 0;
      const gross = qty * unitPrice;

      let lineDiscVal = 0;
      if (typeof item.item_discount === 'string' && item.item_discount.trim().endsWith('%')) {
        const pct = parseFloat(item.item_discount) || 0;
        lineDiscVal = (gross * pct) / 100;
      } else {
        lineDiscVal = Number(item.item_discount) || 0;
      }

      const lineTaxVal = Number(item.item_tax) || 0;
      itemsTotal += gross;
      totalLineDiscount += lineDiscVal;
      totalLineTax += lineTaxVal;
      totalQty += qty;
    });

    const netItems = Math.max(0, itemsTotal - totalLineDiscount + totalLineTax);

    let orderDiscountVal = 0;
    if (typeof orderDiscount === 'string' && orderDiscount.trim().endsWith('%')) {
      const pct = parseFloat(orderDiscount) || 0;
      orderDiscountVal = (netItems * pct) / 100;
    } else {
      orderDiscountVal = Number(orderDiscount) || 0;
    }

    const netAfterOrderDisc = Math.max(0, netItems - orderDiscountVal);

    let orderTaxVal = 0;
    if (orderTaxId) {
      const taxObj = taxRates.find((tr) => Number(tr.id) === Number(orderTaxId));
      if (taxObj) {
        const rate = Number(taxObj.rate) || 0;
        orderTaxVal = Number(taxObj.type) === 2 ? rate : (netAfterOrderDisc * rate) / 100;
      }
    }

    const shippingVal = Number(shipping) || 0;
    const grandTotal = Math.max(0, netAfterOrderDisc + orderTaxVal + shippingVal);

    return {
      itemsTotal,
      totalLineDiscount,
      totalLineTax,
      totalQty,
      orderDiscountVal,
      orderTaxVal,
      shippingVal,
      grandTotal,
    };
  }, [formItems, orderDiscount, orderTaxId, shipping, taxRates]);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      if (formItems.length === 0) {
        message.warning(t('please_add_products', 'Please add at least one product item to the quotation.'));
        return;
      }

      setSubmitting(true);
      const payload = {
        date: values.date,
        reference_no: values.reference_no,
        valid_day: values.valid_day || null,
        customer_id: values.customer_id,
        biller_id: values.biller_id,
        warehouse_id: values.warehouse_id,
        saleman_by: values.saleman_by || null,
        status: values.status || 'pending',
        note: values.note || '',
        internal_note: values.internal_note || '',
        payment_note: values.payment_note || '',
        order_discount_id: String(orderDiscount || '0'),
        order_discount: calculations.orderDiscountVal,
        order_tax_id: orderTaxId || null,
        order_tax: calculations.orderTaxVal,
        shipping: Number(shipping) || 0,
        items: formItems.map((it) => ({
          product_id: it.product_id,
          product_code: it.product_code,
          product_name: it.product_name,
          product_type: it.product_type || 'standard',
          option_id: it.option_id || null,
          real_unit_price: Number(it.net_unit_price) || 0,
          net_unit_price: Number(it.net_unit_price) || 0,
          unit_price: Number(it.net_unit_price) || 0,
          quantity: Number(it.quantity) || 1,
          unit_quantity: Number(it.quantity) || 1,
          product_unit_id: it.product_unit_id || 1,
          product_unit_code: it.product_unit_code || 'Unit',
          discount: String(it.item_discount || '0'),
          item_discount: it.item_discount || '0',
          item_tax: Number(it.item_tax) || 0,
          tax_rate_id: it.tax_rate_id || null,
          tax: it.tax || '',
          comment: it.description || '',
        })),
      };

      const res = isEdit
        ? await axios.put(`${API_BASE}/${quoteId}`, payload)
        : await axios.post(API_BASE, payload);

      if (res.data?.status || res.data?.success) {
        message.success(
          isEdit
            ? t('quote_updated_success', 'Quotation updated successfully!')
            : t('quote_created_success', 'Quotation created successfully!')
        );
        navigate('/admins/quotes');
      } else {
        message.error(res.data?.message || 'Failed to save quotation');
      }
    } catch (err) {
      if (err?.errorFields?.length > 0) {
        message.warning('Please complete all required fields.');
        return;
      }
      message.error(err.response?.data?.message || 'Error saving quotation');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingPage) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '55vh' }}>
        <Spin size="large" tip="Loading quotation form..." />
      </div>
    );
  }

  const columns = [
    {
      title: '#',
      width: 45,
      align: 'center',
      render: (_, __, idx) => idx + 1,
    },
    {
      title: 'Product (Code - Name)',
      key: 'product',
      render: (_, item, idx) => (
        <div>
          <div style={{ fontWeight: 600 }}>{item.product_name}</div>
          <Space size={6} style={{ fontSize: 12 }}>
            <Text type="secondary">{item.product_code}</Text>
            <Tag color="blue" style={{ margin: 0 }}>{item.product_unit_code || 'Unit'}</Tag>
            <Tag color={Number(item.qoh) > 0 ? 'green' : 'default'} style={{ margin: 0 }}>
              QOH: {Number(item.qoh || 0)}
            </Tag>
            <Button
              type="link"
              size="small"
              icon={<EditOutlined />}
              style={{ padding: 0, height: 'auto' }}
              onClick={() => handleOpenEditItem(item, idx)}
            >
              Details
            </Button>
          </Space>
          {item.description && (
            <div style={{ fontSize: 11, color: '#64748b', fontStyle: 'italic' }}>{item.description}</div>
          )}
        </div>
      ),
    },
    {
      title: 'Unit Price ($)',
      width: 135,
      render: (_, item, idx) => (
        <InputNumber
          min={0}
          step={0.5}
          precision={2}
          style={{ width: '100%' }}
          value={Number(item.net_unit_price)}
          onChange={(val) => handleUpdateItemField(idx, 'net_unit_price', val || 0)}
        />
      ),
    },
    {
      title: 'Quantity',
      width: 110,
      render: (_, item, idx) => (
        <InputNumber
          min={0.01}
          step={1}
          style={{ width: '100%' }}
          value={Number(item.quantity)}
          onChange={(val) => handleUpdateItemField(idx, 'quantity', val || 1)}
        />
      ),
    },
    {
      title: 'Discount ($ or %)',
      width: 120,
      render: (_, item, idx) => (
        <Input
          value={item.item_discount}
          placeholder="0 or 5%"
          onChange={(e) => handleUpdateItemField(idx, 'item_discount', e.target.value)}
        />
      ),
    },
    {
      title: 'Subtotal',
      width: 125,
      align: 'right',
      render: (_, item) => {
        const qty = Number(item.quantity) || 0;
        const price = Number(item.net_unit_price) || 0;
        const gross = qty * price;
        const disc =
          typeof item.item_discount === 'string' && item.item_discount.trim().endsWith('%')
            ? (gross * (parseFloat(item.item_discount) || 0)) / 100
            : Number(item.item_discount) || 0;
        const sub = Math.max(0, gross - disc + (Number(item.item_tax) || 0));
        return <Text strong>{formatCurrency(sub)}</Text>;
      },
    },
    {
      title: '',
      width: 48,
      align: 'center',
      render: (_, __, idx) => (
        <Button
          danger
          type="text"
          icon={<DeleteOutlined />}
          onClick={() => handleRemoveItem(idx)}
        />
      ),
    },
  ];

  return (
    <div style={{ padding: 24, minHeight: '100vh', background: themeTokens.colorBgLayout || (isDark ? '#0b1120' : '#f8fafc') }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
        <Space align="center">
          <Button icon={<ArrowLeftOutlined />} shape="circle" onClick={() => navigate('/admins/quotes')} />
          <div>
            <Title level={3} style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <FileTextOutlined style={{ color: '#2563eb' }} />
              {isEdit ? t('edit_quote', 'Edit Quotation') : t('add_quote', 'Add Quotation')}
            </Title>
            <Text type="secondary" style={{ fontSize: 13 }}>
              Presales customer quotation — does not deduct warehouse stock until converted to a Sale Invoice.
            </Text>
          </div>
        </Space>
        <Space>
          <Button onClick={() => navigate('/admins/quotes')}>{t('cancel', 'Cancel')}</Button>
          <Button
            type="primary"
            icon={<CheckOutlined />}
            loading={submitting}
            onClick={handleSubmit}
            style={{ fontWeight: 600 }}
          >
            {isEdit ? t('update_quote', 'Update Quotation') : t('submit_quote', 'Save Quotation')}
          </Button>
        </Space>
      </div>

      <Form form={form} layout="vertical">
        {/* Document Header Details */}
        <Card title="Quotation Details" style={{ marginBottom: 16, borderRadius: 10 }}>
          <Row gutter={16}>
            <Col xs={24} md={6}>
              <Form.Item name="date" label="Quote Date" rules={[{ required: true }]}>
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col xs={24} md={6}>
              <Form.Item name="reference_no" label="Reference No" rules={[{ required: true }]}>
                <Input placeholder="QU-202611-0001" />
              </Form.Item>
            </Col>
            <Col xs={24} md={6}>
              <Form.Item name="valid_day" label="Valid Until">
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col xs={24} md={6}>
              <Form.Item name="status" label="Status" rules={[{ required: true }]}>
                <Select>
                  <Option value="pending">Pending (Draft)</Option>
                  <Option value="sent">Sent to Customer</Option>
                  <Option value="completed">Completed</Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} md={6}>
              <Form.Item name="biller_id" label="Biller / Store" rules={[{ required: true }]}>
                <Select showSearch optionFilterProp="children">
                  {billers.map((b) => (
                    <Option key={b.id} value={b.id}>
                      {b.company && b.company !== '-' ? b.company : b.name}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col xs={24} md={6}>
              <Form.Item name="warehouse_id" label="Warehouse" rules={[{ required: true }]}>
                <Select
                  showSearch
                  optionFilterProp="children"
                  onChange={(val) => setSelectedWarehouseId(val)}
                >
                  {warehouses.map((w) => (
                    <Option key={w.id} value={w.id}>
                      {w.name}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col xs={24} md={6}>
              <Form.Item name="customer_id" label="Customer" rules={[{ required: true }]}>
                <Select showSearch optionFilterProp="children">
                  {customers.map((c) => (
                    <Option key={c.id} value={c.id}>
                      {c.company && c.company !== '-' ? `${c.company} (${c.name})` : c.name}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col xs={24} md={6}>
              <Form.Item name="saleman_by" label="Saleman">
                <Select allowClear showSearch optionFilterProp="children" placeholder="Optional saleman">
                  {salemans.map((u) => (
                    <Option key={u.id} value={u.id}>
                      {u.name}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
          </Row>
        </Card>

        {/* Product Search & Line Items */}
        <Card title="Quoted Items" style={{ marginBottom: 16, borderRadius: 10 }}>
          <div style={{ marginBottom: 16 }}>
            <AutoComplete
              style={{ width: '100%' }}
              value={searchValue}
              onSearch={(val) => {
                setSearchValue(val);
                fetchSuggestions(val);
              }}
              onSelect={handleSelectProduct}
              options={suggestions.map((p) => ({
                value: p.code,
                label: (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>
                      <strong>{p.name}</strong> <Text type="secondary">({p.code})</Text>
                    </span>
                    <Space size={8}>
                      <Tag color={Number(p.qoh) > 0 ? 'green' : 'default'}>QOH: {Number(p.qoh || 0)}</Tag>
                      <Text strong>{formatCurrency(p.price || 0)}</Text>
                    </Space>
                  </div>
                ),
              }))}
            >
              <Input
                ref={searchInputRef}
                size="large"
                prefix={<BarcodeOutlined style={{ color: '#2563eb' }} />}
                placeholder="Scan barcode or search product name / SKU to add to quotation..."
                suffix={searching ? <Spin size="small" /> : null}
              />
            </AutoComplete>
          </div>

          <Table
            columns={columns}
            dataSource={formItems}
            rowKey={(r, idx) => `${r.product_id}_${idx}`}
            pagination={false}
            bordered
            size="small"
            locale={{
              emptyText: <Empty description="Search and select products above to build your quotation" />,
            }}
          />
        </Card>

        {/* Order Totals & Notes */}
        <Row gutter={16}>
          <Col xs={24} md={14}>
            <Card title="Notes & Terms" style={{ borderRadius: 10 }}>
              <Form.Item name="payment_note" label="Payment Terms / Bank Details">
                <TextArea rows={2} placeholder="e.g. 50% deposit upon order confirmation, balance on delivery..." />
              </Form.Item>
              <Form.Item name="note" label="Customer Quotation Note">
                <TextArea rows={2} placeholder="Visible on the printed quotation..." />
              </Form.Item>
              <Form.Item name="internal_note" label="Internal Staff Note">
                <TextArea rows={2} placeholder="Internal sales note (hidden from customer print)..." />
              </Form.Item>
            </Card>
          </Col>

          <Col xs={24} md={10}>
            <Card title="Financial Summary" style={{ borderRadius: 10 }}>
              <Row gutter={12} style={{ marginBottom: 12 }}>
                <Col span={8}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Order Discount</Text>
                  <Input
                    style={{ marginTop: 4 }}
                    value={orderDiscount}
                    placeholder="0 or 5%"
                    onChange={(e) => setOrderDiscount(e.target.value)}
                  />
                </Col>
                <Col span={8}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Order Tax</Text>
                  <Select
                    allowClear
                    style={{ width: '100%', marginTop: 4 }}
                    placeholder="No Tax"
                    value={orderTaxId}
                    onChange={(val) => setOrderTaxId(val || null)}
                  >
                    {taxRates.map((tr) => (
                      <Option key={tr.id} value={tr.id}>
                        {tr.name} ({tr.rate}%)
                      </Option>
                    ))}
                  </Select>
                </Col>
                <Col span={8}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Shipping ($)</Text>
                  <InputNumber
                    min={0}
                    precision={2}
                    style={{ width: '100%', marginTop: 4 }}
                    value={shipping}
                    onChange={(val) => setShipping(val || 0)}
                  />
                </Col>
              </Row>

              <Divider style={{ margin: '12px 0' }} />

              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <Text type="secondary">Items ({formItems.length}, Qty {calculations.totalQty}):</Text>
                <Text>{formatCurrency(calculations.itemsTotal)}</Text>
              </div>
              {calculations.totalLineDiscount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <Text type="secondary">Item Discounts:</Text>
                  <Text type="danger">-{formatCurrency(calculations.totalLineDiscount)}</Text>
                </div>
              )}
              {calculations.orderDiscountVal > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <Text type="secondary">Order Discount:</Text>
                  <Text type="danger">-{formatCurrency(calculations.orderDiscountVal)}</Text>
                </div>
              )}
              {(calculations.totalLineTax + calculations.orderTaxVal) > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <Text type="secondary">Total Tax:</Text>
                  <Text>+{formatCurrency(calculations.totalLineTax + calculations.orderTaxVal)}</Text>
                </div>
              )}
              {calculations.shippingVal > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <Text type="secondary">Shipping:</Text>
                  <Text>+{formatCurrency(calculations.shippingVal)}</Text>
                </div>
              )}

              <Divider style={{ margin: '12px 0' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 18 }}>
                <Text strong>Grand Total:</Text>
                <Text strong style={{ color: '#2563eb' }}>
                  {formatCurrency(calculations.grandTotal)}
                </Text>
              </div>

              <Button
                type="primary"
                size="large"
                block
                icon={<CheckOutlined />}
                loading={submitting}
                onClick={handleSubmit}
                style={{ marginTop: 16, fontWeight: 700 }}
              >
                {isEdit ? 'Update Quotation' : 'Save Quotation'}
              </Button>
            </Card>
          </Col>
        </Row>
      </Form>

      {editModalVisible && editingItem && (
        <BpasItemEditModal
          open={editModalVisible}
          item={editingItem}
          onClose={() => setEditModalVisible(false)}
          onSave={handleSaveEditedItem}
          units={units}
          taxRates={taxRates}
          mode="sales"
        />
      )}
    </div>
  );
}
