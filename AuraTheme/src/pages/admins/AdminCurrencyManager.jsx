import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Card,
  Table,
  Button,
  Modal,
  Form,
  Input,
  InputNumber,
  Tag,
  Space,
  Typography,
  message,
  Popconfirm,
  Row,
  Col,
  Statistic,
  Divider,
  Alert,
  Tooltip,
  Select,
  Switch,
} from 'antd';
import {
  DollarOutlined,
  PlusOutlined,
  ReloadOutlined,
  EditOutlined,
  DeleteOutlined,
  SwapOutlined,
  CheckCircleOutlined,
  CalculatorOutlined,
  InfoCircleOutlined,
  GlobalOutlined,
  StarFilled,
  SafetyCertificateOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import axios from 'axios';
import { useTranslation } from '../../contexts/LanguageContext';
import useTableBulkSelection from '../../hooks/useTableBulkSelection';
import ListBulkActionsBar from '../../components/common/ListBulkActionsBar';
import { useAdminTheme } from '../../hooks/useAdminTheme';
import {
  formatCurrency,
  convertCurrency,
  roundKhrCash,
  getCurrencySymbol,
  FALLBACK_CURRENCIES,
} from '../../utils/currencyUtils';

const { Title, Text, Paragraph } = Typography;
const { Option } = Select;

// Flag and Icon mapping for currencies
const CURRENCY_FLAGS = {
  USD: '🇺🇸',
  KHR: '🇰🇭',
  THB: '🇹🇭',
  BAHT: '🇹🇭',
  EUR: '🇪🇺',
  CNY: '🇨🇳',
  VND: '🇻🇳',
  SGD: '🇸🇬',
  AUD: '🇦🇺',
  GBP: '🇬🇧',
  JPY: '🇯🇵',
};

export default function AdminCurrencyManager() {
  const { t } = useTranslation();
  const adminTheme = useAdminTheme();

  const [loading, setLoading] = useState(false);
  const [currencies, setCurrencies] = useState(FALLBACK_CURRENCIES);
  const currencySelection = useTableBulkSelection({ dataSource: currencies, rowKey: 'id' });
  const [defaultCurrency, setDefaultCurrency] = useState('USD');

  // Modals state
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [currentEditing, setCurrentEditing] = useState(null);
  const [rebaseModalVisible, setRebaseModalVisible] = useState(false);
  const [targetRebaseCode, setTargetRebaseCode] = useState(null);

  const [addForm] = Form.useForm();
  const [editForm] = Form.useForm();

  // Converter tool state
  const [calcAmount, setCalcAmount] = useState(100);
  const [calcFrom, setCalcFrom] = useState('USD');
  const [calcTo, setCalcTo] = useState('KHR');

  // Fetch Currencies from Backend API
  const fetchCurrencies = useCallback(async () => {
    try {
      setLoading(true);
      const res = await axios.get('/api/admin/currencies');
      if (res.data?.status && Array.isArray(res.data.data)) {
        setCurrencies(res.data.data);
        if (res.data.default_currency) {
          setDefaultCurrency(res.data.default_currency);
        }
      }
    } catch (err) {
      console.warn('Fallback to local currencies data:', err);
      // Try public endpoint if admin route fails
      try {
        const pub = await axios.get('/api/currencies');
        if (pub.data?.data && Array.isArray(pub.data.data)) {
          setCurrencies(pub.data.data);
          if (pub.data.default_currency) setDefaultCurrency(pub.data.default_currency);
        }
      } catch (_) {}
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCurrencies();
  }, [fetchCurrencies]);

  // Handle Add Currency
  const handleAddCurrency = async () => {
    try {
      const vals = await addForm.validateFields();
      setLoading(true);
      const res = await axios.post('/api/admin/currencies', vals);
      if (res.data?.status) {
        message.success(t('currency_added_success', 'Currency added successfully!'));
        setAddModalVisible(false);
        addForm.resetFields();
        fetchCurrencies();
      } else {
        message.error(res.data?.message || 'Failed to add currency');
      }
    } catch (err) {
      if (err.errorFields && err.errorFields.length > 0) {
        const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
        message.warning(`សូមបំពេញព័ត៌មានដែលចាំបាច់ (Required Fields)៖ ${missing.join(', ')}`);
        return;
      }
      if (err.response?.data?.message) {
        message.error(err.response.data.message);
      }
    } finally {
      setLoading(false);
    }
  };

  // Open Edit Modal
  const openEditModal = (record) => {
    setCurrentEditing(record);
    editForm.setFieldsValue({
      code: record.code,
      name: record.name,
      symbol: record.symbol,
      rate: record.rate,
      auto_update: Boolean(record.auto_update),
    });
    setEditModalVisible(true);
  };

  // Handle Save Edit Currency
  const handleEditCurrency = async () => {
    try {
      const vals = await editForm.validateFields();
      if (!currentEditing) return;

      setLoading(true);
      const res = await axios.put(`/api/admin/currencies/${currentEditing.id}`, vals);
      if (res.data?.status) {
        message.success(t('currency_updated_success', 'Currency updated successfully!'));
        setEditModalVisible(false);
        fetchCurrencies();
      } else {
        message.error(res.data?.message || 'Failed to update currency');
      }
    } catch (err) {
      if (err.errorFields && err.errorFields.length > 0) {
        const missing = err.errorFields.map(f => f.errors?.[0]).filter(Boolean);
        message.warning(`សូមបំពេញព័ត៌មានដែលចាំបាច់ (Required Fields)៖ ${missing.join(', ')}`);
        return;
      }
      if (err.response?.data?.message) {
        message.error(err.response.data.message);
      }
    } finally {
      setLoading(false);
    }
  };

  // Handle Delete Currency
  const handleDeleteCurrency = async (id, code) => {
    try {
      setLoading(true);
      const res = await axios.delete(`/api/admin/currencies/${id}`);
      if (res.data?.status) {
        message.success(`Currency '${code}' deleted successfully!`);
        fetchCurrencies();
      } else {
        message.error(res.data?.message || 'Failed to delete currency');
      }
    } catch (err) {
      message.error(err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  };

  // Handle Toggle Auto-Update with MEF API
  const handleToggleAutoUpdate = async (record, checked) => {
    try {
      setLoading(true);
      const res = await axios.patch(`/api/admin/currencies/${record.id}/auto-update`, {
        auto_update: checked ? 1 : 0,
      });
      if (res.data?.status) {
        message.success(res.data.message || 'Auto-update setting updated!');
        fetchCurrencies();
      } else {
        message.error(res.data?.message || 'Failed to toggle auto update');
      }
    } catch (err) {
      message.error(err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  };

  // Sync single currency via MEF API
  const handleSyncSingleMef = async (record) => {
    try {
      setLoading(true);
      const res = await axios.post(`/api/admin/currencies/${record.id}/sync-mef`);
      if (res.data?.status) {
        message.success(res.data.message || `Successfully synced ${record.code} with MEF!`);
        fetchCurrencies();
      } else {
        message.error(res.data?.message || 'Failed to sync with MEF');
      }
    } catch (err) {
      message.error(err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  };

  // Sync all auto-updating currencies via MEF API
  const handleSyncAllMef = async () => {
    try {
      setLoading(true);
      const res = await axios.post('/api/admin/currencies/sync-mef');
      if (res.data?.status) {
        message.success(res.data.message || 'Successfully synced all MEF currencies!');
        fetchCurrencies();
      } else {
        message.error(res.data?.message || 'Failed to sync MEF currencies');
      }
    } catch (err) {
      message.error(err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  };

  // Confirm Set as Default Currency
  const handleConfirmSetDefault = async () => {
    if (!targetRebaseCode) return;
    try {
      setLoading(true);
      const res = await axios.post('/api/admin/currencies/set-default', { code: targetRebaseCode });
      if (res.data?.status) {
        message.success(res.data.message);
        setRebaseModalVisible(false);
        setTargetRebaseCode(null);
        fetchCurrencies();
      } else {
        message.error(res.data?.message || 'Failed to switch default currency');
      }
    } catch (err) {
      message.error(err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  };

  // Conversion calculator live calculation
  const calculatedResult = useMemo(() => {
    const raw = convertCurrency(calcAmount, calcFrom, calcTo, currencies, false);
    const roundedKhr = calcTo === 'KHR' ? roundKhrCash(raw) : raw;
    const rate = convertCurrency(1, calcFrom, calcTo, currencies, false);

    return {
      raw,
      roundedKhr,
      rate,
      fromSymbol: getCurrencySymbol(calcFrom, currencies),
      toSymbol: getCurrencySymbol(calcTo, currencies),
    };
  }, [calcAmount, calcFrom, calcTo, currencies]);

  // Current Base Currency Object
  const baseCurrencyObj = useMemo(() => {
    return currencies.find((c) => c.code === defaultCurrency) || currencies[0] || { code: 'USD', symbol: '$', rate: 1 };
  }, [currencies, defaultCurrency]);

  // KHR Currency Object
  const khrCurrencyObj = useMemo(() => {
    return currencies.find((c) => c.code === 'KHR');
  }, [currencies]);

  // Table Columns
  const columns = [
    {
      title: 'កូដ (Code)',
      dataIndex: 'code',
      key: 'code',
      width: 130,
      render: (code, record) => {
        const flag = CURRENCY_FLAGS[code] || '🌐';
        const isDef = record.is_default || code === defaultCurrency;
        return (
          <Space>
            <span style={{ fontSize: 18 }}>{flag}</span>
            <strong style={{ fontSize: 14, color: isDef ? '#0284c7' : adminTheme.text }}>{code}</strong>
            {isDef && (
              <Tooltip title="Base Currency (Default rate = 1.000000)">
                <StarFilled style={{ color: '#f59e0b', fontSize: 14 }} />
              </Tooltip>
            )}
          </Space>
        );
      },
    },
    {
      title: 'ឈ្មោះរូបិយប័ណ្ណ (Name)',
      dataIndex: 'name',
      key: 'name',
      render: (name, record) => (
        <div>
          <div style={{ fontWeight: 600, color: adminTheme.text }}>{name}</div>
          <div style={{ fontSize: 11, color: adminTheme.subtext }}>
            គំរូ៖ {formatCurrency(100, record.code, { currencies })}
          </div>
        </div>
      ),
    },
    {
      title: 'និមិត្តសញ្ញា (Symbol)',
      dataIndex: 'symbol',
      key: 'symbol',
      width: 120,
      align: 'center',
      render: (sym) => (
        <span
          style={{
            display: 'inline-block',
            padding: '3px 12px',
            borderRadius: 8,
            background: 'rgba(2, 132, 199, 0.08)',
            color: '#0284c7',
            fontWeight: 800,
            fontSize: 16,
            border: '1px solid rgba(2, 132, 199, 0.2)',
          }}
        >
          {sym || '$'}
        </span>
      ),
    },
    {
      title: 'អត្រាប្តូរប្រាក់ (Rate to Base)',
      dataIndex: 'rate',
      key: 'rate',
      width: 200,
      render: (rate, record) => {
        const num = parseFloat(rate) || 1;
        const isDef = record.is_default || record.code === defaultCurrency;
        return (
          <div>
            <div style={{ fontWeight: 700, fontSize: 14, color: isDef ? '#16a34a' : adminTheme.text }}>
              {isDef ? (
                <Tag color="success" style={{ fontWeight: 700, borderRadius: 6 }}>
                  1.000000 (BASE UNIT)
                </Tag>
              ) : (
                num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 6 })
              )}
            </div>
            {!isDef && (
              <div style={{ fontSize: 11, color: adminTheme.subtext, marginTop: 2 }}>
                1 {defaultCurrency} = {num.toLocaleString()} {record.code}
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: 'អត្រាបញ្ច្រាស (Inverse Rate)',
      key: 'inverse',
      width: 190,
      render: (_, record) => {
        const num = parseFloat(record.rate) || 1;
        const isDef = record.is_default || record.code === defaultCurrency;
        if (isDef) {
          return <span style={{ color: adminTheme.subtext, fontSize: 12 }}>-</span>;
        }
        const inv = num > 0 ? (1 / num) : 0;
        return (
          <div style={{ fontSize: 12 }}>
            <span style={{ color: adminTheme.subtext }}>1 {record.code} = </span>
            <strong style={{ color: '#0284c7' }}>
              {inv < 0.01 ? inv.toFixed(6) : inv.toFixed(4)} {defaultCurrency}
            </strong>
          </div>
        );
      },
    },
    {
      title: 'Auto Rate (MEF API)',
      dataIndex: 'auto_update',
      key: 'auto_update',
      width: 210,
      align: 'center',
      render: (autoUpdate, record) => {
        const isAuto = Boolean(Number(autoUpdate));
        const isDef = record.is_default || record.code === defaultCurrency;
        return (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Switch
                checked={isAuto}
                disabled={isDef || loading}
                onChange={(checked) => handleToggleAutoUpdate(record, checked)}
                checkedChildren="Auto"
                unCheckedChildren="Manual"
              />
              {isAuto && (
                <Tooltip title="ធ្វើបច្ចុប្បន្នភាពអត្រាភ្លាមៗពី MEF Realtime API">
                  <Button
                    size="small"
                    type="text"
                    icon={<SyncOutlined spin={loading} style={{ color: '#0284c7' }} />}
                    onClick={() => handleSyncSingleMef(record)}
                  />
                </Tooltip>
              )}
            </div>
            {isAuto ? (
              <Tag color="cyan" style={{ fontSize: 11, borderRadius: 6, margin: 0, fontWeight: 700 }}>
                🟢 Auto MEF {record.day ? `(${record.day})` : ''}
              </Tag>
            ) : (
              <Tag color="default" style={{ fontSize: 11, borderRadius: 6, margin: 0 }}>
                ⚪ Manual Input
              </Tag>
            )}
          </div>
        );
      },
    },
    {
      title: 'ស្ថានភាព Base',
      key: 'status',
      width: 160,
      align: 'center',
      render: (_, record) => {
        const isDef = record.is_default || record.code === defaultCurrency;
        if (isDef) {
          return (
            <Tag color="gold" style={{ fontWeight: 700, padding: '4px 10px', borderRadius: 8 }}>
              👑 DEFAULT BASE
            </Tag>
          );
        }
        return (
          <Button
            size="small"
            type="dashed"
            icon={<SwapOutlined />}
            onClick={() => {
              setTargetRebaseCode(record.code);
              setRebaseModalVisible(true);
            }}
            style={{ fontSize: 11, borderRadius: 6, borderColor: '#f59e0b', color: '#d97706' }}
          >
            កំណត់ជា Base
          </Button>
        );
      },
    },
    {
      title: 'សកម្មភាព (Actions)',
      key: 'actions',
      width: 140,
      align: 'right',
      render: (_, record) => {
        const isDef = record.is_default || record.code === defaultCurrency;
        return (
          <Space orientation="horizontal" size={6}>
            <Tooltip title="កែប្រែអត្រាប្តូរប្រាក់ & ព័ត៌មាន">
              <Button
                type="text"
                size="small"
                icon={<EditOutlined style={{ color: '#0284c7' }} />}
                onClick={() => openEditModal(record)}
              />
            </Tooltip>

            {!isDef && (
              <Popconfirm
                title="លុបរូបិយប័ណ្ណនេះ?"
                description={`តើលោកអ្នកពិតជាចង់លុប '${record.code}' ពីប្រព័ន្ធមែនទេ?`}
                onConfirm={() => handleDeleteCurrency(record.id, record.code)}
                okText="លុបចេញ"
                cancelText="ទេ"
                okButtonProps={{ danger: true }}
              >
                <Tooltip title="លុបរូបិយប័ណ្ណ">
                  <Button type="text" danger size="small" icon={<DeleteOutlined />} />
                </Tooltip>
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* 1. TOP HEADER & KPI CARDS */}
      <Card
        style={{
          borderRadius: 16,
          borderTop: `1px solid ${adminTheme.border}`,
          borderRight: `1px solid ${adminTheme.border}`,
          borderBottom: `1px solid ${adminTheme.border}`,
          borderLeft: '5px solid #0284c7',
          background: adminTheme.surface,
          boxShadow: adminTheme.shadow,
        }}
        styles={{ body: { padding: '20px 24px' } }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <Space align="center" size={12}>
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  background: 'linear-gradient(135deg, #0284c7 0%, #2563eb 100%)',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 22,
                }}
              >
                <DollarOutlined />
              </div>
              <div>
                <Title level={4} style={{ margin: 0, color: adminTheme.text }}>
                  ការគ្រប់គ្រងរូបិយប័ណ្ណ & អត្រាប្តូរប្រាក់ (Universal Currency & Exchange Rate Hub)
                </Title>
                <Text style={{ fontSize: 13, color: adminTheme.subtext }}>
                  រចនាសម្ព័ន្ធស្របតាម cdp architecture • Base Currency (Rate = 1.0) • ការគណនាលុយត្រឹមត្រូវ 100% លើ POS, Sales, និង Website
                </Text>
              </div>
            </Space>
          </div>

          <Space wrap>
            <Button icon={<ReloadOutlined />} loading={loading} onClick={fetchCurrencies}>
              Refresh
            </Button>
            <Button
              type="default"
              icon={<SyncOutlined spin={loading} style={{ color: '#0284c7' }} />}
              onClick={handleSyncAllMef}
              style={{ borderColor: '#0284c7', color: '#0284c7', fontWeight: 700 }}
            >
              🔄 Sync MEF ស្វ័យប្រវត្តិទាំងអស់
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                addForm.resetFields();
                setAddModalVisible(true);
              }}
              style={{ background: '#0284c7', borderColor: '#0284c7', fontWeight: 700 }}
            >
              បន្ថែមរូបិយប័ណ្ណថ្មី (Add Currency)
            </Button>
          </Space>
        </div>

        <Divider style={{ margin: '16px 0' }} />

        {/* STATS OVERVIEW */}
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={8}>
            <div
              style={{
                background: 'rgba(2, 132, 199, 0.05)',
                border: '1px solid rgba(2, 132, 199, 0.2)',
                borderRadius: 12,
                padding: '12px 18px',
              }}
            >
              <div style={{ fontSize: 12, color: adminTheme.subtext, fontWeight: 600 }}>
                👑 BASE / DEFAULT CURRENCY
              </div>
              <div style={{ fontSize: 20, fontWeight: 800, color: '#0284c7', marginTop: 4 }}>
                {CURRENCY_FLAGS[defaultCurrency] || ''} {defaultCurrency} ({baseCurrencyObj.symbol})
              </div>
              <div style={{ fontSize: 11, color: adminTheme.subtext, marginTop: 2 }}>
                អត្រាមូលដ្ឋានប្រព័ន្ធ៖ 1.000000
              </div>
            </div>
          </Col>

          <Col xs={24} sm={8}>
            <div
              style={{
                background: 'rgba(16, 185, 129, 0.05)',
                border: '1px solid rgba(16, 185, 129, 0.2)',
                borderRadius: 12,
                padding: '12px 18px',
              }}
            >
              <div style={{ fontSize: 12, color: adminTheme.subtext, fontWeight: 600 }}>
                🇰🇭 អត្រាប្តូរប្រាក់រៀល (KHR EXCHANGE RATE)
              </div>
              <div style={{ fontSize: 20, fontWeight: 800, color: '#059669', marginTop: 4 }}>
                1 {defaultCurrency} = {khrCurrencyObj ? parseFloat(khrCurrencyObj.rate).toLocaleString() : '4,100'} ៛
              </div>
              <div style={{ fontSize: 11, color: adminTheme.subtext, marginTop: 2 }}>
                ប្រើប្រាស់លើ POS Terminal, Invoicing & Storefront
              </div>
            </div>
          </Col>

          <Col xs={24} sm={8}>
            <div
              style={{
                background: 'rgba(245, 158, 11, 0.05)',
                border: '1px solid rgba(245, 158, 11, 0.2)',
                borderRadius: 12,
                padding: '12px 18px',
              }}
            >
              <div style={{ fontSize: 12, color: adminTheme.subtext, fontWeight: 600 }}>
                🌐 ចំនួនរូបិយប័ណ្ណសរុប (ACTIVE CURRENCIES)
              </div>
              <div style={{ fontSize: 20, fontWeight: 800, color: '#d97706', marginTop: 4 }}>
                {currencies.length} ប្រភេទរូបិយប័ណ្ណ
              </div>
              <div style={{ fontSize: 11, color: adminTheme.subtext, marginTop: 2 }}>
                គាំទ្រពហុរូបិយប័ណ្ណ (Multi-Currency Support)
              </div>
            </div>
          </Col>
        </Row>
      </Card>

      {/* 2. MAIN CURRENCY TABLE & SIMULATOR ROW */}
      <Row gutter={[20, 20]}>
        {/* LEFT: CURRENCIES LIST TABLE */}
        <Col xs={24} xl={16}>
          <Card
            title={
              <Space>
                <GlobalOutlined style={{ color: '#0284c7' }} />
                <span>បញ្ជីរូបិយប័ណ្ណផ្លូវការក្នុងប្រព័ន្ធ (Configured Currencies)</span>
              </Space>
            }
            style={{
              borderRadius: 16,
              border: `1px solid ${adminTheme.border}`,
              background: adminTheme.surface,
              boxShadow: adminTheme.shadow,
            }}
            styles={{ body: { padding: '16px 20px' } }}
          >
            <ListBulkActionsBar
              selectedCount={currencySelection.selectedCount}
              totalCount={currencies.length}
              itemLabel="currencies"
              onExportSelected={() => currencySelection.exportSelected({ columns, fileName: 'aura_currencies' })}
              onBulkDelete={() =>
                currencySelection.runBulkDelete(
                  (id) => axios.delete(`/api/admin/currencies/${id}`),
                  { onRefresh: fetchCurrencies, entityLabel: 'currency' }
                )
              }
              bulkDeleting={currencySelection.bulkDeleting}
              onClear={currencySelection.clearSelection}
            />
            <Table
              dataSource={currencies}
              columns={columns}
              rowKey="id"
              rowSelection={currencySelection.rowSelection}
              loading={loading}
              pagination={false}
              size="middle"
              bordered
            />
          </Card>
        </Col>

        {/* RIGHT: LIVE CURRENCY CONVERTER & KHR ROUNDING SIMULATOR */}
        <Col xs={24} xl={8}>
          <Card
            title={
              <Space>
                <CalculatorOutlined style={{ color: '#0284c7' }} />
                <span>ឧបករណ៍គណនាប្តូរប្រាក់ផ្ទាល់ (Live Currency Simulator)</span>
              </Space>
            }
            style={{
              borderRadius: 16,
              border: `1px solid ${adminTheme.border}`,
              background: adminTheme.surface,
              boxShadow: adminTheme.shadow,
            }}
            styles={{ body: { padding: '18px 20px' } }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: adminTheme.text, marginBottom: 4 }}>
                  ចំនួនទឹកប្រាក់គំរូ (Sample Amount)
                </label>
                <InputNumber
                  min={0.01}
                  step={10}
                  value={calcAmount}
                  onChange={(v) => setCalcAmount(v || 0)}
                  style={{ width: '100%' }}
                  size="large"
                />
              </div>

              <Row gutter={10}>
                <Col span={11}>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: adminTheme.subtext, marginBottom: 4 }}>
                    ពីរូបិយប័ណ្ណ (From)
                  </label>
                  <Select value={calcFrom} onChange={setCalcFrom} style={{ width: '100%' }}>
                    {currencies.map((c) => (
                      <Option key={c.code} value={c.code}>
                        {CURRENCY_FLAGS[c.code] || ''} {c.code} ({c.symbol})
                      </Option>
                    ))}
                  </Select>
                </Col>

                <Col span={2} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', paddingTop: 18 }}>
                  <SwapOutlined style={{ color: '#0284c7', fontSize: 16 }} />
                </Col>

                <Col span={11}>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: adminTheme.subtext, marginBottom: 4 }}>
                    ទៅរូបិយប័ណ្ណ (To)
                  </label>
                  <Select value={calcTo} onChange={setCalcTo} style={{ width: '100%' }}>
                    {currencies.map((c) => (
                      <Option key={c.code} value={c.code}>
                        {CURRENCY_FLAGS[c.code] || ''} {c.code} ({c.symbol})
                      </Option>
                    ))}
                  </Select>
                </Col>
              </Row>

              {/* CONVERSION RESULT BOX */}
              <div
                style={{
                  background: 'linear-gradient(135deg, rgba(2, 132, 199, 0.08) 0%, rgba(37, 99, 235, 0.04) 100%)',
                  border: '1px solid rgba(2, 132, 199, 0.2)',
                  borderRadius: 14,
                  padding: 16,
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: 12, color: adminTheme.subtext }}>
                  {formatCurrency(calcAmount, calcFrom, { currencies })} ស្មើនឹង៖
                </div>
                <div style={{ fontSize: 24, fontWeight: 900, color: '#0284c7', margin: '4px 0' }}>
                  {formatCurrency(calculatedResult.raw, calcTo, { currencies })}
                </div>
                {calcTo === 'KHR' && (
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#059669',
                      background: 'rgba(16, 185, 129, 0.1)',
                      borderRadius: 6,
                      padding: '4px 8px',
                      display: 'inline-block',
                      marginTop: 4,
                    }}
                  >
                    កាត់កន្ទុយលុយរៀល (POS Cash): {calculatedResult.roundedKhr.toLocaleString()} ៛
                  </div>
                )}
                <div style={{ fontSize: 11, color: adminTheme.subtext, marginTop: 6 }}>
                  អត្រាអនុវត្ត៖ 1 {calcFrom} = {calculatedResult.rate.toLocaleString(undefined, { maximumFractionDigits: 6 })} {calcTo}
                </div>
              </div>

              {/* CAMBODIAN CASH ROUNDING EXPLANATION */}
              <Alert
                message="គោលការណ៍គណនាលុយ POS & សាច់ប្រាក់ជាក់ស្តែង"
                description={
                  <div style={{ fontSize: 12 }}>
                    <div>• <strong>USD / THB / EUR</strong>៖ គណនាក្បៀស 2 ខ្ទង់ច្បាស់លាស់ (Decimals = 2)។</div>
                    <div>• <strong>KHR (លុយរៀល)</strong>៖ គណនាគត់ត្រឹម 100 រៀលសម្រាប់សាច់ប្រាក់អាប់ POS ដើម្បីចៀសវាងបញ្ហាខ្វះលុយរាយ។</div>
                    <div>• <strong>Dual-Currency POS</strong>៖ បង្ហាញតម្លៃសរុបជា $ ផង និង ៛ ផងដោយស្វ័យប្រវត្តិ។</div>
                  </div>
                }
                type="info"
                showIcon
                style={{ borderRadius: 10 }}
              />
            </div>
          </Card>
        </Col>
      </Row>

      {/* =====================================================================
          MODAL: ADD NEW CURRENCY
      ===================================================================== */}
      <Modal
        title={
          <Space>
            <PlusOutlined style={{ color: '#0284c7' }} />
            <span>បន្ថែមរូបិយប័ណ្ណថ្មី (Add New Currency)</span>
          </Space>
        }
        open={addModalVisible}
        onCancel={() => setAddModalVisible(false)}
        onOk={handleAddCurrency}
        okText="បង្កើតរូបិយប័ណ្ណ"
        cancelText="បោះបង់"
        confirmLoading={loading}
      >
        <Form form={addForm} layout="vertical" initialValues={{ auto_update: 0, rate: 1.0 }}>
          <Form.Item
            name="code"
            label="កូដរូបិយប័ណ្ណ (Currency Code)"
            rules={[
              { required: true, message: 'សូមបញ្ចូលកូដរូបិយប័ណ្ណ (ឧ. SGD, VND, AUD)' },
              { max: 5, message: 'កូដរូបិយប័ណ្ណមិនអាចលើសពី 5 តួអក្សរឡើយ' },
            ]}
          >
            <Input placeholder="ឧ. SGD" style={{ textTransform: 'uppercase' }} />
          </Form.Item>

          <Form.Item
            name="name"
            label="ឈ្មោះរូបិយប័ណ្ណ (Currency Name)"
            rules={[{ required: true, message: 'សូមបញ្ចូលឈ្មោះរូបិយប័ណ្ណ' }]}
          >
            <Input placeholder="ឧ. Singapore Dollar" />
          </Form.Item>

          <Form.Item
            name="symbol"
            label="និមិត្តសញ្ញា (Symbol)"
            rules={[{ required: true, message: 'សូមបញ្ចូលនិមិត្តសញ្ញា' }]}
          >
            <Input placeholder="ឧ. S$, ₫, ₩" />
          </Form.Item>

          <Form.Item
            name="rate"
            label={`អត្រាប្តូរប្រាក់ធៀបនឹង ${defaultCurrency} (Exchange Rate relative to 1 ${defaultCurrency})`}
            rules={[{ required: true, message: 'សូមបញ្ចូលអត្រាប្តូរប្រាក់' }]}
          >
            <InputNumber min={0.000001} step={0.01} style={{ width: '100%' }} placeholder="1.000000" />
          </Form.Item>
        </Form>
      </Modal>

      {/* =====================================================================
          MODAL: EDIT CURRENCY
      ===================================================================== */}
      <Modal
        title={
          <Space>
            <EditOutlined style={{ color: '#0284c7' }} />
            <span>កែប្រែរូបិយប័ណ្ណ (Edit Currency: {currentEditing?.code})</span>
          </Space>
        }
        open={editModalVisible}
        onCancel={() => setEditModalVisible(false)}
        onOk={handleEditCurrency}
        okText="រក្សាទុកការកែប្រែ"
        cancelText="បោះបង់"
        confirmLoading={loading}
      >
        <Form form={editForm} layout="vertical">
          <Form.Item name="code" label="កូដរូបិយប័ណ្ណ (Currency Code)" rules={[{ required: true }]}>
            <Input disabled={currentEditing?.code === defaultCurrency} style={{ textTransform: 'uppercase' }} />
          </Form.Item>

          <Form.Item name="name" label="ឈ្មោះរូបិយប័ណ្ណ (Currency Name)" rules={[{ required: true }]}>
            <Input />
          </Form.Item>

          <Form.Item name="symbol" label="និមិត្តសញ្ញា (Symbol)" rules={[{ required: true }]}>
            <Input />
          </Form.Item>

          <Form.Item
            name="rate"
            label={`អត្រាប្តូរប្រាក់ធៀបនឹង ${defaultCurrency} (Exchange Rate)`}
            rules={[{ required: true }]}
            help={
              currentEditing?.code === defaultCurrency
                ? 'រូបិយប័ណ្ណគោល (Base Currency) ត្រូវតែមានអត្រាស្មើ 1.000000 ជានិច្ច'
                : undefined
            }
          >
            <InputNumber
              disabled={currentEditing?.code === defaultCurrency}
              min={0.000001}
              step={0.01}
              style={{ width: '100%' }}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* =====================================================================
          MODAL: REBASE / SET AS DEFAULT CURRENCY CONFIRMATION
      ===================================================================== */}
      <Modal
        title={
          <Space>
            <SafetyCertificateOutlined style={{ color: '#f59e0b', fontSize: 20 }} />
            <span>បញ្ជាក់ការប្តូរ Base Currency (Rebase Exchange Rates)</span>
          </Space>
        }
        open={rebaseModalVisible}
        onCancel={() => {
          setRebaseModalVisible(false);
          setTargetRebaseCode(null);
        }}
        onOk={handleConfirmSetDefault}
        okText={`យល់ព្រមប្តូរទៅ ${targetRebaseCode}`}
        cancelText="បោះបង់"
        okButtonProps={{ style: { background: '#f59e0b', borderColor: '#f59e0b' } }}
        confirmLoading={loading}
      >
        <Alert
          message="ការព្រមានអំពីការ Rebase អត្រាប្តូរប្រាក់"
          description={
            <div>
              <p>
                នៅពេលលោកអ្នកកំណត់ <strong>{targetRebaseCode}</strong> ជារូបិយប័ណ្ណគោល (Base Currency) ថ្មី៖
              </p>
              <ul>
                <li>អត្រារបស់ <strong>{targetRebaseCode}</strong> នឹងក្លាយជា <code>1.000000</code>។</li>
                <li>អត្រានៃរូបិយប័ណ្ណផ្សេងៗទាំងអស់នឹងត្រូវបានគណនា Rebase ឡើងវិញដោយស្វ័យប្រវត្តិតាមរូបមន្តគណិតវិទ្យា <code>new_rate = old_rate / R_new</code>។</li>
                <li>ការកំណត់នេះនឹងប៉ះពាល់ដល់ប្រព័ន្ធទាំងមូល រួមទាំង POS, Pricing, និង Invoicing។</li>
              </ul>
              <p style={{ margin: 0 }}>តើលោកអ្នកពិតជាចង់បន្តមែនទេ?</p>
            </div>
          }
          type="warning"
          showIcon
        />
      </Modal>
    </div>
  );
}
