import React, { useState, useEffect, useMemo } from 'react';
import {
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  DatePicker,
  Button,
  Row,
  Col,
  Typography,
  Tooltip,
  Spin,
  message
} from 'antd';
import {
  CalculatorOutlined,
  CloseOutlined
} from '@ant-design/icons';
import axios from 'axios';
import dayjs from 'dayjs';
import { useAdminTheme } from '../../hooks/useAdminTheme';

const { Text } = Typography;
const { Option } = Select;

// Lightweight in-memory caches so opening the Edit Item modal is instant across pages
let cachedGlobalUnits = null;
const cachedProductUnits = new Map();

/**
 * AURA_v1 unitToBaseQty helper (matches sales.js / quotes.js / purchases.js)
 */
function unitToBaseQty(qty, unitObj) {
  const num = parseFloat(qty) || 0;
  if (!unitObj || !unitObj.operator || !unitObj.operation_value) return num;
  const opVal = parseFloat(unitObj.operation_value);
  if (!opVal || Number.isNaN(opVal)) return num;
  switch (unitObj.operator) {
    case '*':
      return num * opVal;
    case '/':
      return opVal !== 0 ? num / opVal : num;
    case '+':
      return num + opVal;
    case '-':
      return num - opVal;
    default:
      return num;
  }
}

/**
 * Multiplier of 1 unit in terms of base unit (e.g., Case [* 24] -> 24, Can [base] -> 1)
 */
function unitRateFactor(unitObj) {
  if (!unitObj || !unitObj.operator || !unitObj.operation_value) return 1;
  const opVal = parseFloat(unitObj.operation_value);
  if (!opVal || Number.isNaN(opVal)) return 1;
  if (unitObj.operator === '*') return opVal;
  if (unitObj.operator === '/') return opVal !== 0 ? 1 / opVal : 1;
  return 1;
}

/**
 * Clean human-readable unit name + code + conversion label (NEVER raw numeric ID)
 * e.g. "Case — × 24 Can", "Kilogram (Kg) — × 1000 g", "Can", "pcs"
 */
function formatUnitOptionLabel(u, baseUnitName = '') {
  if (!u) return 'Unit';
  const rawName = String(u.name || '').trim();
  const rawCode = String(u.code || '').trim();
  const primary = rawName || rawCode || 'Unit';

  // Show code in brackets only when it is meaningful (non-numeric) and differs from name
  const isNumericCode = /^\d+$/.test(rawCode);
  const showCode =
    rawCode &&
    !isNumericCode &&
    rawName &&
    rawCode.toLowerCase() !== rawName.toLowerCase();

  let label = showCode ? `${primary} (${rawCode})` : primary;

  if (u.operator && u.operation_value) {
    const opSymbol = u.operator === '*' ? '×' : u.operator;
    const opVal = Number(u.operation_value);
    const valStr = Number.isNaN(opVal) ? u.operation_value : opVal;
    const refBase = u.base_unit_name || baseUnitName;
    label += refBase ? ` — ${opSymbol} ${valStr} ${refBase}` : ` (${opSymbol} ${valStr})`;
  }
  return label;
}

/**
 * Resolve clean short display label for table badges (prefers name if code is numeric like '1')
 */
function resolveCleanUnitCode(u, fallback = 'Unit') {
  if (!u) return fallback;
  const name = String(u.name || '').trim();
  const code = String(u.code || '').trim();
  if (name && (!code || /^\d+$/.test(code))) return name;
  return name || code || fallback;
}

/**
 * BpasItemEditModal
 * Replicates AURA_v1 Edit Item Popup Modal (#prModal in sales.js / quotes.js / purchases.js)
 *
 * Works across Quotes, Sale Orders, Commercial Sales, Purchases, Purchase Orders,
 * Purchase Requests, and Quantity Adjustments.
 *
 * Features:
 * - Self-loading Product Unit family (Base unit + Sub-units e.g. Can / Case / Carton / Bottle)
 * - Displays human-readable unit names & codes (never raw IDs or "No data")
 * - Automatic AURA_v1 Unit Price / Unit Cost conversion on unit switch (checks per-unit price overrides first)
 * - Live Net Unit Price/Cost, Product Tax, Base-Quantity conversion preview, and Subtotal calculator
 */
export default function BpasItemEditModal({
  open,
  visible,
  onClose,
  onCancel,
  item,
  units = [],
  taxRates = [],
  onSave,
  mode = 'full' // 'quantity-adjustment' | 'procurement' | 'sales' | 'full'
}) {
  const isModalOpen = Boolean(open ?? visible);
  const handleCloseModal = onClose || onCancel;
  const isSales = mode === 'sales';
  const isQtyAdjustment = mode === 'quantity-adjustment';

  const adminTheme = useAdminTheme();
  const isDark = adminTheme?.isDark;
  const [form] = Form.useForm();

  // Remote unit loading state (self-healing when callers don't pass full units)
  const [globalUnits, setGlobalUnits] = useState(() => cachedGlobalUnits || []);
  const [productUnitsInfo, setProductUnitsInfo] = useState(null);
  const [loadingUnits, setLoadingUnits] = useState(false);

  // Local calculation states
  const [quantity, setQuantity] = useState(1);
  const [unitCost, setUnitCost] = useState(0); // Holds Unit Price (sales) or Unit Cost (procurement)
  const [discount, setDiscount] = useState('0');
  const [selectedTaxRateId, setSelectedTaxRateId] = useState(null);
  const [selectedUnitId, setSelectedUnitId] = useState(null);
  const [subtotalInput, setSubtotalInput] = useState('');

  // 1. Self-load global aura_units & product-specific unit family when modal opens
  useEffect(() => {
    if (!isModalOpen || !item) return;
    let cancelled = false;

    const loadUnitsForItem = async () => {
      const prodId = Number(item.product_id || item.id || 0);
      const needsGlobal = (!Array.isArray(units) || units.length === 0) && !cachedGlobalUnits;
      const cachedProd = prodId > 0 ? cachedProductUnits.get(prodId) : null;

      if (cachedProd) {
        setProductUnitsInfo(cachedProd);
      } else {
        setProductUnitsInfo(null);
      }

      if (!needsGlobal && (cachedProd || prodId <= 0)) return;

      setLoadingUnits(true);
      try {
        const tasks = [];
        if (needsGlobal) {
          tasks.push(
            axios
              .get('/api/admin/units')
              .then((res) => {
                const list = Array.isArray(res.data?.data) ? res.data.data : [];
                if (list.length > 0) {
                  cachedGlobalUnits = list;
                  if (!cancelled) setGlobalUnits(list);
                }
              })
              .catch(() => {})
          );
        } else if (cachedGlobalUnits && globalUnits.length === 0) {
          setGlobalUnits(cachedGlobalUnits);
        }

        if (prodId > 0 && !cachedProd) {
          tasks.push(
            axios
              .get(`/api/admin/products/${prodId}/units`)
              .then((res) => {
                if ((res.data?.status || res.data?.success) && res.data?.data) {
                  cachedProductUnits.set(prodId, res.data.data);
                  if (!cancelled) setProductUnitsInfo(res.data.data);
                }
              })
              .catch(() => {})
          );
        }

        if (tasks.length > 0) {
          await Promise.all(tasks);
        }
      } finally {
        if (!cancelled) setLoadingUnits(false);
      }
    };

    loadUnitsForItem();
    return () => {
      cancelled = true;
    };
  }, [isModalOpen, item?.product_id, item?.id, units]);

  // 2. Unified catalog of all known units (normalized to numeric IDs)
  const masterUnits = useMemo(() => {
    const map = new Map();
    const ingest = (arr) => {
      if (!Array.isArray(arr)) return;
      arr.forEach((raw) => {
        if (!raw || raw.id == null) return;
        const id = Number(raw.id);
        if (!id || Number.isNaN(id)) return;
        const prev = map.get(id) || {};
        map.set(id, {
          ...prev,
          ...raw,
          id,
          base_unit: raw.base_unit != null ? Number(raw.base_unit) : (raw.baseUnit != null ? Number(raw.baseUnit) : prev.base_unit || null),
          code: raw.code ?? prev.code ?? '',
          name: raw.name ?? prev.name ?? '',
          operator: raw.operator ?? prev.operator ?? null,
          operation_value: raw.operation_value ?? raw.operationValue ?? prev.operation_value ?? null,
          base_unit_name: raw.base_unit_name ?? prev.base_unit_name ?? '',
          unit_price: raw.unit_price != null ? Number(raw.unit_price) : (prev.unit_price ?? 0),
          unit_cost: raw.unit_cost != null ? Number(raw.unit_cost) : (prev.unit_cost ?? 0)
        });
      });
    };

    // Ingest in increasing specificity order so product-specific unit_price/unit_cost wins
    ingest(globalUnits);
    ingest(units);
    ingest(item?.units);
    ingest(productUnitsInfo?.units);

    return Array.from(map.values());
  }, [globalUnits, units, item?.units, productUnitsInfo]);

  // 3. Available Units for this specific product (AURA_v1 getUnitsByBUID + product overrides)
  const { availableUnits, rootBaseUnitName } = useMemo(() => {
    if (!item) return { availableUnits: masterUnits, rootBaseUnitName: '' };

    const byId = new Map(masterUnits.map((u) => [Number(u.id), u]));

    // Determine true root base unit ID (follow base_unit upward if product's unit is a sub-unit like Case -> Can)
    const candidateId = Number(
      productUnitsInfo?.baseUnitId ||
      item.base_unit_id ||
      item.product_base_unit_id ||
      item.product_unit_id ||
      item.unit_id ||
      item.unit ||
      0
    );
    const candidateUnit = candidateId ? byId.get(candidateId) : null;
    const rootBaseId = candidateUnit?.base_unit && Number(candidateUnit.base_unit) > 0
      ? Number(candidateUnit.base_unit)
      : candidateId;

    const rootUnitObj = rootBaseId ? byId.get(rootBaseId) : null;
    const resolvedBaseName =
      productUnitsInfo?.baseUnitName ||
      rootUnitObj?.name ||
      rootUnitObj?.code ||
      '';

    // Build set of unit IDs belonging to this product:
    // (a) product-specific units from API/suggestion, (b) entire base_unit family, (c) currently selected unit
    const selectedId = Number(item.product_unit_id || item.unit_id || item.unit || 0);
    const productUnitIds = new Set();

    if (Array.isArray(productUnitsInfo?.units)) {
      productUnitsInfo.units.forEach((u) => u?.id && productUnitIds.add(Number(u.id)));
    }
    if (Array.isArray(item.units)) {
      item.units.forEach((u) => u?.id && productUnitIds.add(Number(u.id)));
    }

    const family = masterUnits.filter((u) => {
      const uid = Number(u.id);
      if (productUnitIds.has(uid)) return true;
      if (rootBaseId && (uid === rootBaseId || Number(u.base_unit) === rootBaseId)) return true;
      if (selectedId && uid === selectedId) return true;
      return false;
    });

    // Sort: base unit first, then sub-units by operation_value / id
    const sortedFamily = [...family].sort((a, b) => {
      if (Number(a.id) === rootBaseId) return -1;
      if (Number(b.id) === rootBaseId) return 1;
      return Number(a.id) - Number(b.id);
    });

    if (sortedFamily.length > 0) {
      return { availableUnits: sortedFamily, rootBaseUnitName: resolvedBaseName };
    }

    // Fallback: if masterUnits exist, show all named units; otherwise synthesize a named entry from item (never raw ID)
    if (masterUnits.length > 0) {
      return { availableUnits: masterUnits, rootBaseUnitName: resolvedBaseName };
    }

    if (selectedId > 0) {
      const fallbackLabel =
        item.unit_name ||
        (item.product_unit_code && !/^\d+$/.test(String(item.product_unit_code)) ? item.product_unit_code : null) ||
        'Unit';
      return {
        availableUnits: [{ id: selectedId, code: fallbackLabel, name: fallbackLabel }],
        rootBaseUnitName: fallbackLabel
      };
    }

    return { availableUnits: [], rootBaseUnitName: '' };
  }, [item, masterUnits, productUnitsInfo]);

  // 4. Available Variants for this product
  const variants = useMemo(() => item?.variants || [], [item]);

  // 5. Initialize form values when modal opens or item changes
  useEffect(() => {
    if (isModalOpen && item) {
      const initQty = Number(
        item.unit_quantity != null ? item.unit_quantity : item.quantity
      ) || 1;

      const initPrice = isSales
        ? Number(
            item.real_unit_price ??
            item.unit_price ??
            item.net_unit_price ??
            item.price ??
            0
          ) || 0
        : Number(
            item.real_unit_cost ??
            item.unit_cost ??
            item.net_unit_cost ??
            item.cost ??
            item.price ??
            0
          ) || 0;

      const initDiscount = String(
        item.discount != null && item.discount !== ''
          ? item.discount
          : item.item_discount != null && item.item_discount !== ''
          ? item.item_discount
          : '0'
      );

      const rawTaxId = item.tax_rate_id ?? item.tax_rate ?? null;
      const initTaxId = rawTaxId ? Number(rawTaxId) : (taxRates[0]?.id ? Number(taxRates[0].id) : null);

      const rawUnitId = Number(
        item.product_unit_id || item.unit_id || item.unit || (availableUnits[0]?.id || 1)
      );

      setQuantity(initQty);
      setUnitCost(initPrice);
      setDiscount(initDiscount);
      setSelectedTaxRateId(initTaxId);
      setSelectedUnitId(rawUnitId);
      setSubtotalInput((initQty * initPrice).toFixed(2));

      form.setFieldsValue({
        product_tax: initTaxId,
        quantity: initQty,
        expiry: item.expiry && dayjs(item.expiry).isValid() ? dayjs(item.expiry) : null,
        product_unit: rawUnitId,
        option_id: item.option_id ? Number(item.option_id) : undefined,
        discount: initDiscount,
        unit_cost: initPrice,
        description: item.description || item.comment || item.note || item.serial_no || '',
        subtotal: (initQty * initPrice).toFixed(2)
      });
    }
  }, [isModalOpen, item, form, taxRates, isSales]);

  // Keep selectedUnitId synced cleanly when availableUnits resolves asynchronously
  useEffect(() => {
    if (!isModalOpen || !availableUnits.length) return;
    const curId = Number(selectedUnitId || 0);
    if (!curId || !availableUnits.some((u) => Number(u.id) === curId)) {
      const fallbackId = Number(availableUnits[0].id);
      setSelectedUnitId(fallbackId);
      form.setFieldsValue({ product_unit: fallbackId });
    } else {
      // Ensure Form field holds exact numeric type matching <Option value={Number(u.id)}>
      form.setFieldsValue({ product_unit: curId });
    }
  }, [isModalOpen, availableUnits]);

  // 6. Live Calculations: Net Unit Price/Cost & Product Tax
  const calculations = useMemo(() => {
    const rate = Number(unitCost) || 0;
    let discPerUnit = 0;
    const discStr = String(discount || '0').trim();

    if (discStr.endsWith('%')) {
      const pct = parseFloat(discStr.replace('%', '')) || 0;
      discPerUnit = (rate * pct) / 100;
    } else {
      discPerUnit = parseFloat(discStr) || 0;
    }

    const netUnitRate = Math.max(0, rate - discPerUnit);

    const taxObj = taxRates.find((t) => Number(t.id) === Number(selectedTaxRateId));
    let taxPerUnit = 0;
    if (taxObj && Number(taxObj.rate) > 0) {
      taxPerUnit = Number(taxObj.type) === 2
        ? Number(taxObj.rate)
        : (netUnitRate * Number(taxObj.rate)) / 100;
    }

    return {
      discPerUnit,
      taxPerUnit,
      taxObj,
      netUnitCost: netUnitRate.toFixed(2),
      productTax: taxPerUnit.toFixed(2),
      itemSubtotal: ((netUnitRate + taxPerUnit) * (Number(quantity) || 0)).toFixed(2)
    };
  }, [unitCost, discount, selectedTaxRateId, quantity, taxRates]);

  // Active unit object & base-quantity conversion preview
  const activeUnitObj = useMemo(
    () => availableUnits.find((u) => Number(u.id) === Number(selectedUnitId)) || null,
    [availableUnits, selectedUnitId]
  );
  const convertedBaseQty = useMemo(
    () => unitToBaseQty(quantity, activeUnitObj),
    [quantity, activeUnitObj]
  );

  // 7. Handle Subtotal Calculator (Subtotal / Quantity = Unit Price/Cost)
  const handleCalculateCost = () => {
    const sub = parseFloat(subtotalInput);
    const qty = parseFloat(quantity);
    if (!sub || sub <= 0) {
      message.warning('Please enter a valid subtotal amount.');
      return;
    }
    if (!qty || qty <= 0) {
      message.warning('Quantity must be greater than 0 to calculate unit rate.');
      return;
    }

    const calculatedRate = Number((sub / qty).toFixed(4));
    setUnitCost(calculatedRate);
    form.setFieldsValue({ unit_cost: calculatedRate });
    message.success(`${isSales ? 'Unit Price' : 'Unit Cost'} calculated: $${calculatedRate.toFixed(2)}`);
  };

  // 8. Handle Unit Switch replicating AURA_v1 sales.js / quotes.js / purchases.js (#punit change)
  const handleUnitChange = (rawNextId) => {
    const newUnitId = Number(rawNextId);
    const prevUnit = availableUnits.find((u) => Number(u.id) === Number(selectedUnitId));
    const nextUnit = availableUnits.find((u) => Number(u.id) === newUnitId);

    setSelectedUnitId(newUnitId);
    form.setFieldsValue({ product_unit: newUnitId });

    if (!nextUnit) return;

    // (A) AURA_v1 set_price check: explicit per-product price/cost in aura_cost_price_by_units / aura_product_units
    const explicitUnitRate = isSales
      ? Number(nextUnit.unit_price || 0)
      : Number(nextUnit.unit_cost || 0);

    let newRate = null;
    if (explicitUnitRate > 0) {
      newRate = explicitUnitRate;
    } else {
      // (B) Derive true base-unit rate (preferring product base price/cost, or reverse-converting current rate)
      const prevFactor = unitRateFactor(prevUnit);
      const nextFactor = unitRateFactor(nextUnit);

      const prodBaseRate = isSales
        ? Number(productUnitsInfo?.product?.price ?? item?.base_unit_price ?? 0)
        : Number(productUnitsInfo?.product?.cost ?? item?.base_unit_cost ?? 0);

      const derivedBaseRate =
        Number(unitCost) > 0 && prevFactor > 0
          ? Number(unitCost) / prevFactor
          : prodBaseRate;

      if (derivedBaseRate > 0) {
        newRate = Number((derivedBaseRate * nextFactor).toFixed(4));
      }
    }

    if (newRate !== null && !Number.isNaN(newRate)) {
      setUnitCost(newRate);
      form.setFieldsValue({ unit_cost: newRate });
      setSubtotalInput(((Number(quantity) || 1) * newRate).toFixed(2));
    }
  };

  // 9. Handle Form Submission
  const handleSubmit = (values) => {
    const qty = Number(values.quantity);
    if (!qty || qty <= 0) {
      message.error('Quantity must be greater than 0.');
      return;
    }

    const chosenUnitId = Number(values.product_unit);
    const chosenUnit =
      availableUnits.find((u) => Number(u.id) === chosenUnitId) ||
      masterUnits.find((u) => Number(u.id) === chosenUnitId);

    const baseQuantity = unitToBaseQty(qty, chosenUnit);
    const unitName = chosenUnit?.name || chosenUnit?.code || item.unit_name || 'Unit';
    const cleanUnitCode = resolveCleanUnitCode(chosenUnit, unitName);

    const priceRate = Number(values.unit_cost) || 0;
    const netRate = Number(calculations.netUnitCost);
    const totalLineDiscount = Number((calculations.discPerUnit * qty).toFixed(4));
    const totalLineTax = Number((calculations.taxPerUnit * qty).toFixed(4));
    const subtotalRate = Number(calculations.itemSubtotal);
    const descText = values.description || '';

    const updatedItem = {
      ...item,
      // Quantity Adjustments expect base qty in `quantity`; Sales/Quotes/SO/Purchases expect entered unit qty
      quantity: isQtyAdjustment ? baseQuantity : qty,
      unit_quantity: qty,
      base_quantity: baseQuantity,
      unit_id: chosenUnitId,
      product_unit_id: chosenUnitId,
      unit_name: unitName,
      unit_code: chosenUnit?.code || cleanUnitCode,
      product_unit_code: cleanUnitCode,
      unit_operator: chosenUnit?.operator || null,
      unit_operation_value: chosenUnit?.operation_value || null,
      units: availableUnits,
      option_id: values.option_id || null,
      expiry: values.expiry ? values.expiry.format('YYYY-MM-DD') : null,
      discount: values.discount || '0',
      item_discount: totalLineDiscount,
      unit_price: isSales ? priceRate : Number(item.unit_price ?? item.price ?? 0),
      real_unit_price: isSales ? priceRate : Number(item.real_unit_price ?? item.unit_price ?? 0),
      net_unit_price: isSales ? netRate : Number(item.net_unit_price ?? item.unit_price ?? 0),
      unit_cost: isSales ? Number(item.unit_cost ?? item.cost ?? 0) : priceRate,
      real_unit_cost: isSales ? Number(item.real_unit_cost ?? item.cost ?? 0) : priceRate,
      net_unit_cost: isSales ? Number(item.net_unit_cost ?? item.cost ?? 0) : netRate,
      tax_rate_id: values.product_tax || null,
      tax: calculations.taxObj?.name || calculations.taxObj?.code || '',
      item_tax: totalLineTax,
      subtotal: subtotalRate,
      description: descText,
      comment: descText,
      note: descText,
      serial_no: descText || item.serial_no || ''
    };

    if (onSave) onSave(updatedItem);
    if (handleCloseModal) handleCloseModal();
  };

  if (!item) return null;

  const productName = item.product_name || item.name || 'Product';
  const productCode = item.product_code || item.code || '';

  return (
    <Modal
      open={isModalOpen}
      onCancel={handleCloseModal}
      footer={null}
      width={540}
      centered
      closable={false}
      styles={{
        content: {
          padding: 0,
          borderRadius: 8,
          overflow: 'hidden',
          background: isDark ? '#1e293b' : '#ffffff',
          boxShadow: isDark
            ? '0 20px 25px -5px rgba(0, 0, 0, 0.5), 0 10px 10px -5px rgba(0, 0, 0, 0.4)'
            : '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)'
        }
      }}
    >
      {/* Modal Header: Title + Close Icon */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '14px 20px',
          borderBottom: isDark ? '1px solid rgba(255, 255, 255, 0.1)' : '1px solid #e2e8f0',
          background: isDark ? '#0f172a' : '#ffffff'
        }}
      >
        <span
          style={{
            fontSize: 15,
            fontWeight: 700,
            color: isDark ? '#f8fafc' : '#1e293b',
            letterSpacing: '0.01em'
          }}
        >
          {productName.toUpperCase()} {productCode ? `(${productCode})` : ''}
        </span>
        <button
          type="button"
          onClick={handleCloseModal}
          style={{
            background: 'none',
            border: 'none',
            fontSize: 18,
            cursor: 'pointer',
            color: '#94a3b8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 4,
            transition: 'color 0.2s'
          }}
          onMouseEnter={(e) => (e.currentTarget.style.color = isDark ? '#f8fafc' : '#334155')}
          onMouseLeave={(e) => (e.currentTarget.style.color = '#94a3b8')}
        >
          <CloseOutlined />
        </button>
      </div>

      {/* Modal Form Body */}
      <Form
        form={form}
        layout="horizontal"
        labelCol={{ span: 8 }}
        wrapperCol={{ span: 16 }}
        labelAlign="right"
        style={{ padding: '16px 20px 20px', background: isDark ? '#1e293b' : '#ffffff' }}
        onFinish={handleSubmit}
      >
        {/* 1. Product Tax */}
        <Form.Item
          label={<span style={{ fontWeight: 600, color: isDark ? '#cbd5e1' : '#334155' }}>Product Tax</span>}
          name="product_tax"
          style={{ marginBottom: 10 }}
        >
          <Select
            placeholder="Select Tax"
            allowClear
            value={selectedTaxRateId}
            onChange={(val) => setSelectedTaxRateId(val ?? null)}
            style={{ width: '100%' }}
          >
            <Option value={null}>No Tax (0%)</Option>
            {taxRates.map((tr) => (
              <Option key={tr.id} value={Number(tr.id)}>
                {tr.name} ({Number(tr.rate)}%)
              </Option>
            ))}
          </Select>
        </Form.Item>

        {/* 2. Quantity */}
        <Form.Item
          label={<span style={{ fontWeight: 600, color: isDark ? '#cbd5e1' : '#334155' }}>Quantity</span>}
          name="quantity"
          rules={[{ required: true, message: 'Please enter quantity' }]}
          style={{ marginBottom: 10 }}
        >
          <InputNumber
            min={0.01}
            step={1}
            style={{ width: '100%' }}
            value={quantity}
            onChange={(val) => {
              const q = val || 1;
              setQuantity(q);
              if (Number(unitCost) > 0) {
                setSubtotalInput((q * Number(unitCost)).toFixed(2));
              }
            }}
          />
        </Form.Item>

        {/* 3. Product Expiry */}
        <Form.Item
          label={<span style={{ fontWeight: 600, color: isDark ? '#cbd5e1' : '#334155' }}>Product Expiry</span>}
          name="expiry"
          style={{ marginBottom: 10 }}
        >
          <DatePicker
            placeholder="YYYY-MM-DD"
            style={{ width: '100%' }}
            format="YYYY-MM-DD"
          />
        </Form.Item>

        {/* 4. Product Unit (AURA_v1 #punit: Base Unit + Sub-Units with human-readable names/codes) */}
        <Form.Item
          label={<span style={{ fontWeight: 600, color: isDark ? '#cbd5e1' : '#334155' }}>Product Unit</span>}
          name="product_unit"
          rules={[{ required: true, message: 'Please select unit' }]}
          extra={
            activeUnitObj?.operator && activeUnitObj?.operation_value ? (
              <Text type="secondary" style={{ fontSize: 11 }}>
                1 {activeUnitObj.name || activeUnitObj.code} = {activeUnitObj.operation_value}{' '}
                {activeUnitObj.base_unit_name || rootBaseUnitName || 'Base Unit'}
                {' • '}
                {quantity} {activeUnitObj.name || activeUnitObj.code} ={' '}
                <strong>{Number(convertedBaseQty.toFixed(4))}</strong>{' '}
                {activeUnitObj.base_unit_name || rootBaseUnitName || 'Base Unit'}
              </Text>
            ) : null
          }
          style={{ marginBottom: 10 }}
        >
          <Select
            placeholder="Select Product Unit"
            loading={loadingUnits}
            showSearch
            optionFilterProp="label"
            value={selectedUnitId != null ? Number(selectedUnitId) : undefined}
            onChange={(val) => handleUnitChange(val)}
            style={{ width: '100%' }}
            notFoundContent={loadingUnits ? <Spin size="small" /> : 'No units configured'}
            options={availableUnits.map((u) => {
              const labelText = formatUnitOptionLabel(u, rootBaseUnitName);
              return {
                value: Number(u.id),
                label: labelText
              };
            })}
          />
        </Form.Item>

        {/* 5. Product Option */}
        <Form.Item
          label={<span style={{ fontWeight: 600, color: isDark ? '#cbd5e1' : '#334155' }}>Product Option</span>}
          name="option_id"
          style={{ marginBottom: 10 }}
        >
          {variants.length > 0 ? (
            <Select placeholder="Select Variant" allowClear style={{ width: '100%' }}>
              {variants.map((v) => (
                <Option key={v.id} value={Number(v.id)}>
                  {v.name} {v.sku ? `(${v.sku})` : ''}
                </Option>
              ))}
            </Select>
          ) : (
            <div style={{ paddingTop: 5, color: isDark ? '#94a3b8' : '#64748b', fontSize: 13 }}>n/a</div>
          )}
        </Form.Item>

        {/* 6. Product Discount */}
        <Form.Item
          label={<span style={{ fontWeight: 600, color: isDark ? '#cbd5e1' : '#334155' }}>Product Discount</span>}
          name="discount"
          style={{ marginBottom: 10 }}
        >
          <Input
            placeholder="0 or 5%"
            value={discount}
            onChange={(e) => setDiscount(e.target.value)}
          />
        </Form.Item>

        {/* 7. Unit Cost / Unit Price */}
        <Form.Item
          label={<span style={{ fontWeight: 600, color: isDark ? '#cbd5e1' : '#334155' }}>{isSales ? 'Unit Price' : 'Unit Cost'}</span>}
          name="unit_cost"
          style={{ marginBottom: 10 }}
        >
          <InputNumber
            min={0}
            step={0.01}
            precision={2}
            style={{ width: '100%' }}
            value={unitCost}
            onChange={(val) => {
              const nextVal = val || 0;
              setUnitCost(nextVal);
              setSubtotalInput((nextVal * (Number(quantity) || 1)).toFixed(2));
            }}
          />
        </Form.Item>

        {/* 8. Description */}
        <Form.Item
          label={<span style={{ fontWeight: 600, color: isDark ? '#cbd5e1' : '#334155' }}>Description</span>}
          name="description"
          style={{ marginBottom: 14 }}
        >
          <Input placeholder="Item remarks or serial number..." />
        </Form.Item>

        {/* 9. Summary Row: Net Unit Cost/Price | Product Tax */}
        <div
          style={{
            background: isDark ? 'rgba(15, 23, 42, 0.75)' : '#eceff1',
            border: isDark ? '1px solid rgba(255, 255, 255, 0.08)' : 'none',
            borderRadius: 4,
            padding: '10px 16px',
            marginBottom: 14,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 13,
            color: isDark ? '#f1f5f9' : '#1e293b'
          }}
        >
          <div>
            <strong style={{ marginRight: 8, color: isDark ? '#94a3b8' : '#334155' }}>
              {isSales ? 'Net Unit Price' : 'Net Unit Cost'}
            </strong>
            <span style={{ fontWeight: 700, color: isDark ? '#38bdf8' : '#0f172a' }}>
              {calculations.netUnitCost}
            </span>
          </div>
          <div>
            <strong style={{ marginRight: 8, color: isDark ? '#94a3b8' : '#334155' }}>Product Tax</strong>
            <span style={{ fontWeight: 700, color: isDark ? '#38bdf8' : '#0f172a' }}>
              {calculations.productTax}
            </span>
          </div>
        </div>

        {/* 10. Calculate Unit Cost / Unit Price Box */}
        <div
          style={{
            border: isDark ? '1px solid rgba(255, 255, 255, 0.12)' : '1px solid #e2e8f0',
            borderRadius: 4,
            overflow: 'hidden',
            marginBottom: 16
          }}
        >
          <div
            style={{
              background: isDark ? 'rgba(15, 23, 42, 0.85)' : '#f8fafc',
              padding: '8px 14px',
              borderBottom: isDark ? '1px solid rgba(255, 255, 255, 0.1)' : '1px solid #e2e8f0',
              fontWeight: 700,
              fontSize: 13,
              color: isDark ? '#f1f5f9' : '#334155'
            }}
          >
            {isSales ? 'Calculate Unit Price' : 'Calculate Unit Cost'}
          </div>
          <div style={{ padding: '12px 14px', background: isDark ? 'rgba(30, 41, 59, 0.4)' : '#ffffff' }}>
            <Row align="middle" gutter={8}>
              <Col span={8} style={{ textAlign: 'right' }}>
                <span style={{ fontWeight: 600, color: isDark ? '#cbd5e1' : '#334155', fontSize: 13 }}>Subtotal</span>
              </Col>
              <Col span={16}>
                <Input
                  value={subtotalInput}
                  onChange={(e) => setSubtotalInput(e.target.value)}
                  onPressEnter={handleCalculateCost}
                  placeholder="Total amount"
                  suffix={
                    <Tooltip title={`Calculate ${isSales ? 'Unit Price' : 'Unit Cost'} = Subtotal / Quantity`}>
                      <Button
                        type="text"
                        size="small"
                        icon={<CalculatorOutlined style={{ color: isDark ? '#60a5fa' : '#2563eb' }} />}
                        onClick={handleCalculateCost}
                        style={{ padding: 0 }}
                      />
                    </Tooltip>
                  }
                />
              </Col>
            </Row>
          </div>
        </div>

        {/* 11. Modal Footer: Submit Button */}
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button
            type="primary"
            htmlType="submit"
            style={{
              background: '#337ab7',
              borderColor: '#2e6da4',
              borderRadius: 4,
              fontWeight: 600,
              padding: '4px 22px',
              height: 34
            }}
          >
            Submit
          </Button>
        </div>
      </Form>
    </Modal>
  );
}
