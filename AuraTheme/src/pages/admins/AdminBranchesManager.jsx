import React, { useState, useMemo, useEffect } from 'react';
import {
  Card,
  Row,
  Col,
  Table,
  Button,
  Input,
  Tag,
  Space,
  Flex,
  Modal,
  Form,
  Select,
  Switch,
  Typography,
  Tabs,
  Descriptions,
  Divider,
  Progress,
  message,
} from 'antd';
import {
  ShopOutlined,
  BankOutlined,
  PlusOutlined,
  SearchOutlined,
  EditOutlined,
  DeleteOutlined,
  EnvironmentOutlined,
  PhoneOutlined,
  QrcodeOutlined,
  SyncOutlined,
  CreditCardOutlined,
  CheckOutlined,
  EyeOutlined,
  ApartmentOutlined,
  SendOutlined,
  ReadOutlined,
  StarFilled,
  ExclamationCircleOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import TableActionDropdown from '../../components/common/TableActionDropdown';
import { useAdminTheme } from '../../hooks/useAdminTheme';
import { useBranchesAndBillers } from '../../hooks/useBranchesAndBillers';
import useTableBulkSelection from '../../hooks/useTableBulkSelection';
import ListBulkActionsBar from '../../components/common/ListBulkActionsBar';
import { useTranslation } from '../../contexts/LanguageContext';
import AuraAssetUploader from '../../components/common/AuraAssetUploader';
import { POS_MODE_OPTIONS } from '../../data/erpModules';
import { buildDetailRowProps } from '../../utils/tableRowClick';

const { Title, Text } = Typography;
const { Option } = Select;

const AdminBranchesManager = () => {
  const adminTheme = useAdminTheme();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const {
    companies,
    loadingCompanies,
    activeBranchId,
    activeCompany,
    setActiveBranchId,
    addCompany,
    updateCompany,
    deleteCompany,
    toggleCompanyStatus,
    toggleBranchEmenu,
    toggleBranchTelegram,
    setDefaultCompany,
    reloadCompanies,
  } = useBranchesAndBillers();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCityFilter, setSelectedCityFilter] = useState('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('all');
  const [warehouses, setWarehouses] = useState([]);

  // Unified Create / Edit Company Modal State
  const [modalVisible, setModalVisible] = useState(false);
  const [modalTab, setModalTab] = useState('general');
  const [editingCompany, setEditingCompany] = useState(null);
  const [saving, setSaving] = useState(false);
  const [companyForm] = Form.useForm();

  // Click-Row View Detail Modal State
  const [detailCompany, setDetailCompany] = useState(null);

  const cardStyle = {
    borderRadius: 16,
    border: `1px solid ${adminTheme.border}`,
    background: adminTheme.cardBg || adminTheme.card,
  };

  // Load warehouses list for optional company default warehouse dropdown
  useEffect(() => {
    let active = true;
    axios
      .get('/api/admin/warehouses')
      .then((res) => {
        if (!active) return;
        const rows = res.data?.data || res.data?.warehouses || [];
        if (Array.isArray(rows)) setWarehouses(rows);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Cities filter options
  const cities = useMemo(() => {
    const set = new Set();
    companies.forEach((c) => {
      if (c.city) set.add(c.city);
    });
    return ['all', ...Array.from(set)];
  }, [companies]);

  // Filtered unified companies list
  const filteredCompanies = useMemo(() => {
    return companies.filter((c) => {
      if (selectedCityFilter !== 'all' && c.city !== selectedCityFilter) return false;
      if (selectedStatusFilter === 'active' && !c.is_active) return false;
      if (selectedStatusFilter === 'inactive' && c.is_active) return false;
      if (selectedStatusFilter === 'emenu' && !c.emenu_enabled) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const fields = [
          c.company_name,
          c.name,
          c.code,
          c.vat_tin,
          c.city,
          c.address,
          c.manager_name,
          c.shop_type,
          c.phone,
          c.email,
          c.store_slug,
          c.bakong_id,
        ];
        if (!fields.some((f) => String(f || '').toLowerCase().includes(q))) {
          return false;
        }
      }
      return true;
    });
  }, [companies, selectedCityFilter, selectedStatusFilter, searchQuery]);

  const companySelection = useTableBulkSelection({ dataSource: filteredCompanies, rowKey: 'id' });

  // KPI metrics
  const activeCount = useMemo(() => companies.filter((c) => c.is_active).length, [companies]);
  const emenuActiveCount = useMemo(() => companies.filter((c) => c.emenu_enabled).length, [companies]);
  const telegramActiveCount = useMemo(() => companies.filter((c) => c.telegram_enabled !== false).length, [companies]);
  const totalRegisters = useMemo(
    () => companies.reduce((sum, c) => sum + (Number(c.registers_count) || 2), 0),
    [companies]
  );

  // Open Create / Edit unified modal
  const handleOpenCreate = () => {
    setEditingCompany(null);
    setModalTab('general');
    companyForm.resetFields();
    companyForm.setFieldsValue({
      company_type: 'branch',
      city: 'Phnom Penh',
      operating_hours: '7:00 AM - 9:00 PM',
      registers_count: 2,
      tax_rate: 10,
      currency_code: 'USD',
      exchange_rate_khr: 4100,
      next_invoice_no: 1001,
      is_active: true,
      emenu_enabled: false,
      telegram_enabled: true,
      pos_mode: 'inherit',
      pos_has_table: 'inherit',
      pos_has_room: 'inherit',
      pos_has_emenu: 'inherit',
      pos_has_kitchen: 'inherit',
      is_default: false,
    });
    setModalVisible(true);
  };

  const handleOpenEdit = (record, initialTab = 'general') => {
    setEditingCompany(record);
    setModalTab(initialTab);
    companyForm.setFieldsValue({
      company: record.company_name || record.company || record.name,
      name: record.name || record.trading_name || record.company_name,
      code: record.code,
      company_type: record.company_type || 'branch',
      shop_type: record.tagline || record.shop_type || '',
      store_slug: record.store_slug || record.slug || '',
      city: record.city || 'Phnom Penh',
      address: record.address || '',
      manager_name: record.manager_name || record.contact_person || '',
      phone: record.phone || '',
      email: record.email || '',
      operating_hours: record.operating_hours || '7:00 AM - 9:00 PM',
      logo: record.logo || '',
      vat_no: record.vat_no || record.vat_tin || '',
      invoice_prefix: record.invoice_prefix || '',
      next_invoice_no: record.next_invoice_no || 1001,
      tax_rate: record.tax_rate ?? 10,
      currency_code: record.currency_code || 'USD',
      exchange_rate_khr: record.exchange_rate_khr || 4100,
      bank_name: record.bank_name || '',
      bank_account_no: record.bank_account_no || '',
      bank_account_name: record.bank_account_name || '',
      bakong_id: record.bakong_id || '',
      warehouse_id: record.warehouse_id || undefined,
      registers_count: record.registers_count || 2,
      is_active: record.is_active !== false,
      emenu_enabled: Boolean(record.emenu_enabled),
      telegram_enabled: record.telegram_enabled !== false,
      pos_mode: record.pos_mode || 'inherit',
      pos_has_table: record.pos_has_table === null || record.pos_has_table === undefined ? 'inherit' : (record.pos_has_table ? '1' : '0'),
      pos_has_room: record.pos_has_room === null || record.pos_has_room === undefined ? 'inherit' : (record.pos_has_room ? '1' : '0'),
      pos_has_emenu: record.pos_has_emenu === null || record.pos_has_emenu === undefined ? 'inherit' : (record.pos_has_emenu ? '1' : '0'),
      pos_has_kitchen: record.pos_has_kitchen === null || record.pos_has_kitchen === undefined ? 'inherit' : (record.pos_has_kitchen ? '1' : '0'),
      is_default: Boolean(record.is_default),
    });
    setModalVisible(true);
  };

  const handleSaveCompany = async () => {
    try {
      const raw = await companyForm.validateFields();
      const parseTri = (v) => (v === '1' ? true : v === '0' ? false : null);
      const payload = {
        ...raw,
        company: raw.company || raw.name,
        name: raw.name || raw.company,
        tagline: raw.shop_type,
        contact_person: raw.manager_name,
        pos_has_table: parseTri(raw.pos_has_table),
        pos_has_room: parseTri(raw.pos_has_room),
        pos_has_emenu: parseTri(raw.pos_has_emenu),
        pos_has_kitchen: parseTri(raw.pos_has_kitchen),
      };

      setSaving(true);
      if (editingCompany) {
        await updateCompany(editingCompany.id, payload);
        message.success(`បានកែប្រែក្រុមហ៊ុន "${payload.company || payload.name}" ដោយជោគជ័យ`);
      } else {
        await addCompany(payload);
        message.success(`បានបង្កើតក្រុមហ៊ុនថ្មី "${payload.company || payload.name}" ដោយជោគជ័យ`);
      }
      setModalVisible(false);
    } catch (err) {
      if (err?.errorFields?.length > 0) {
        const missing = err.errorFields.map((f) => f.errors?.[0]).filter(Boolean);
        message.warning(`សូមបំពេញព័ត៌មានដែលចាំបាច់៖ ${missing.join(', ')}`);
        return;
      }
      message.error(err?.message || 'បរាជ័យក្នុងការរក្សាទុកព័ត៌មានក្រុមហ៊ុន');
    } finally {
      setSaving(false);
    }
  };

  // Unified Company / Branch / Biller / Store Columns
  const columns = [
    {
      title: t('company_branch_store', 'Company / Branch / Store'),
      key: 'company_info',
      width: 290,
      render: (_, record) => {
        const isCurrentActive = Number(activeBranchId) === Number(record.id);
        const showTradingSub =
          record.name &&
          record.company_name &&
          record.name.trim().toLowerCase() !== record.company_name.trim().toLowerCase();

        return (
          <Flex align="center" gap={12}>
            {record.logo ? (
              <img
                src={record.logo}
                alt={record.company_name}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  objectFit: 'cover',
                  border: `1px solid ${adminTheme.border}`,
                  flexShrink: 0,
                }}
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            ) : (
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  background: adminTheme.isDark ? 'rgba(59, 130, 246, 0.16)' : '#eff6ff',
                  color: '#2563eb',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 18,
                  flexShrink: 0,
                }}
              >
                <ApartmentOutlined />
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <Flex align="center" gap={6} wrap="wrap">
                <Text strong style={{ color: adminTheme.text, fontSize: 13.5 }}>
                  {record.company_name || record.name}
                </Text>
                {record.is_default && (
                  <Tag color="gold" style={{ fontSize: 10, borderRadius: 4, margin: 0, padding: '0 5px', fontWeight: 700 }}>
                    DEFAULT
                  </Tag>
                )}
                {isCurrentActive && (
                  <Tag color="green" style={{ fontSize: 10, borderRadius: 4, margin: 0, padding: '0 5px', fontWeight: 700 }}>
                    ACTIVE SESSION
                  </Tag>
                )}
              </Flex>
              {showTradingSub && (
                <Text style={{ fontSize: 11.5, color: adminTheme.subtext, display: 'block', marginTop: 1 }}>
                  Store / Branch: <strong style={{ color: adminTheme.text }}>{record.name}</strong>
                </Text>
              )}
              <Flex align="center" gap={6} wrap="wrap" style={{ marginTop: 4 }}>
                <Tag color="blue" style={{ fontSize: 11, borderRadius: 6, margin: 0, fontFamily: 'monospace' }}>
                  {record.code}
                </Tag>
                {record.shop_type && (
                  <Text style={{ fontSize: 11, color: adminTheme.subtext }}>
                    {record.shop_type}
                  </Text>
                )}
              </Flex>
            </div>
          </Flex>
        );
      },
    },
    {
      title: t('location_contact', 'Location & Contact'),
      key: 'location',
      width: 220,
      render: (_, record) => (
        <div>
          <Flex align="center" gap={4}>
            <EnvironmentOutlined style={{ color: '#2563eb', fontSize: 12 }} />
            <Text strong style={{ fontSize: 12, color: adminTheme.text }}>
              {record.city || 'Phnom Penh'}
            </Text>
          </Flex>
          {record.address && (
            <Text style={{ fontSize: 11.5, color: adminTheme.subtext, display: 'block', maxWidth: 205 }} ellipsis>
              {record.address}
            </Text>
          )}
          <Flex align="center" gap={4} style={{ marginTop: 2 }}>
            <PhoneOutlined style={{ color: adminTheme.subtext, fontSize: 11 }} />
            <Text style={{ fontSize: 11.5, color: adminTheme.subtext }}>{record.phone || '—'}</Text>
          </Flex>
          {record.manager_name && (
            <Text style={{ fontSize: 11, color: adminTheme.subtext, display: 'block' }}>
              Manager: {record.manager_name}
            </Text>
          )}
        </div>
      ),
    },
    {
      title: t('tax_biller_banking', 'Tax, Invoice & Banking'),
      key: 'biller_info',
      width: 245,
      render: (_, record) => (
        <div>
          <Flex align="center" gap={6} wrap="wrap">
            <Text style={{ fontSize: 11, color: adminTheme.subtext }}>VAT TIN:</Text>
            <Tag color={record.vat_tin ? 'green' : 'default'} style={{ fontFamily: 'monospace', fontWeight: 700, margin: 0, fontSize: 11 }}>
              {record.vat_tin || 'Not Set'}
            </Tag>
          </Flex>
          <div style={{ marginTop: 3 }}>
            <Text style={{ fontSize: 11, color: adminTheme.subtext }}>Invoice: </Text>
            <Text strong style={{ fontSize: 11.5, color: adminTheme.text, fontFamily: 'monospace' }}>
              {record.invoice_prefix || 'INV-'}
            </Text>
            <Text style={{ fontSize: 11, color: adminTheme.subtext }}> (#{record.next_invoice_no || 1001})</Text>
          </div>
          <Flex align="center" gap={6} style={{ marginTop: 3 }} wrap="wrap">
            <Tag color="gold" style={{ margin: 0, fontSize: 10.5, fontWeight: 700, borderRadius: 4 }}>
              {record.currency_code || 'USD'} ({record.currency_symbol || '$'})
            </Tag>
            <Text style={{ fontSize: 11, color: adminTheme.subtext }}>
              VAT {record.tax_rate ?? 10}% &bull; 1$={record.exchange_rate_khr || 4100}៛
            </Text>
          </Flex>
          {(record.bank_name || record.bakong_id) && (
            <div style={{ marginTop: 3 }}>
              <Text style={{ fontSize: 11, color: adminTheme.subtext }} ellipsis>
                <BankOutlined style={{ marginRight: 4, color: '#2563eb' }} />
                {record.bank_name || 'Bank'}{record.bakong_id ? ` • ${record.bakong_id}` : ''}
              </Text>
            </div>
          )}
        </div>
      ),
    },
    {
      title: t('pos_channels', 'POS, eMenu & Telegram'),
      key: 'channels',
      width: 225,
      render: (_, record) => {
        const mode = record.pos_mode || 'inherit';
        const modeMeta = POS_MODE_OPTIONS.find((m) => m.value === mode) || POS_MODE_OPTIONS[0];
        const colorMap = { pos: 'blue', table: 'orange', room: 'purple', hybrid: 'green', inherit: 'default' };
        return (
          <Flex vertical gap={6} align="flex-start">
            <Flex align="center" gap={6} wrap="wrap">
              <Tag color={colorMap[mode] || 'default'} style={{ margin: 0, borderRadius: 6, fontWeight: 600, fontSize: 11 }}>
                {modeMeta.icon} {mode === 'pos' ? 'Mart' : mode === 'table' ? 'Restaurant' : mode === 'room' ? 'Rooms / KTV' : mode === 'hybrid' ? 'Mart + Rooms' : 'Global POS'}
              </Tag>
              <Tag color="cyan" style={{ margin: 0, borderRadius: 6, fontSize: 10.5 }}>
                {record.registers_count || 2} POS
              </Tag>
            </Flex>
            <Flex align="center" gap={12}>
              <Flex align="center" gap={5}>
                <Text style={{ fontSize: 11, color: adminTheme.subtext }}>eMenu:</Text>
                <Switch
                  size="small"
                  checked={Boolean(record.emenu_enabled)}
                  onChange={async (checked) => {
                    const res = await toggleBranchEmenu(record.id, checked);
                    if (res?.success) {
                      message.success(`${record.company_name}: eMenu ${checked ? 'ON' : 'OFF'}`);
                    } else {
                      message.error(res?.message || 'Failed to update eMenu');
                    }
                  }}
                  style={{ background: record.emenu_enabled ? '#ea580c' : undefined }}
                />
              </Flex>
              <Flex align="center" gap={5}>
                <Text style={{ fontSize: 11, color: adminTheme.subtext }}>Bot:</Text>
                <Switch
                  size="small"
                  checked={record.telegram_enabled !== false}
                  onChange={async (checked) => {
                    const res = await toggleBranchTelegram(record.id, checked);
                    if (res?.success) {
                      message.success(`${record.company_name}: Telegram ${checked ? 'ON' : 'OFF'}`);
                    } else {
                      message.error(res?.message || 'Failed to update Telegram');
                    }
                  }}
                  style={{ background: record.telegram_enabled !== false ? '#0284c7' : undefined }}
                />
              </Flex>
            </Flex>
          </Flex>
        );
      },
    },
    {
      title: t('status', 'Status'),
      key: 'status',
      width: 110,
      render: (_, record) => (
        <Switch
          checked={record.is_active}
          onChange={async () => {
            const res = await toggleCompanyStatus(record.id);
            if (res?.success) {
              message.success(`${record.company_name}: ${res.is_active ? 'ACTIVE' : 'INACTIVE'}`);
            } else {
              message.error(res?.message || 'Failed to update status');
            }
          }}
          checkedChildren="ACTIVE"
          unCheckedChildren="OFF"
          style={{ background: record.is_active ? '#16a34a' : undefined }}
        />
      ),
    },
    {
      title: t('actions', 'Actions'),
      key: 'actions',
      width: 96,
      align: 'center',
      render: (_, record) => {
        const actionItems = [
          {
            key: 'view',
            icon: <EyeOutlined style={{ color: '#0284c7' }} />,
            label: 'View Company Details',
            onClick: () => setDetailCompany(record),
          },
          {
            key: 'select',
            icon: <CheckOutlined style={{ color: Number(activeBranchId) === Number(record.id) ? '#16a34a' : undefined }} />,
            label: Number(activeBranchId) === Number(record.id) ? 'Active Context (Selected)' : 'Switch Active Context',
            onClick: () => {
              setActiveBranchId(record.id);
              message.success(`Switched active company to: ${record.company_name}`);
            },
          },
          {
            key: 'edit',
            icon: <EditOutlined style={{ color: '#2563eb' }} />,
            label: 'Edit Company',
            onClick: () => handleOpenEdit(record),
          },
          ...(!record.is_default
            ? [
                {
                  key: 'default',
                  icon: <StarFilled style={{ color: '#d97706' }} />,
                  label: 'Set as Default Company',
                  onClick: async () => {
                    try {
                      await setDefaultCompany(record.id);
                      message.success(`${record.company_name} set as Default Company`);
                    } catch (err) {
                      message.error(err?.message || 'Failed to set default company');
                    }
                  },
                },
              ]
            : []),
          ...(record.store_slug
            ? [
                {
                  key: 'qrcode',
                  icon: <QrcodeOutlined style={{ color: '#059669' }} />,
                  label: 'View E-Menu / TMA QR',
                  onClick: () => navigate('/admins/qrcode'),
                },
              ]
            : []),
          ...(!record.is_default
            ? [
                { type: 'divider' },
                {
                  key: 'delete',
                  icon: <DeleteOutlined style={{ color: '#dc2626' }} />,
                  danger: true,
                  label: 'Delete Company',
                  onClick: () => {
                    Modal.confirm({
                      title: 'លុបក្រុមហ៊ុន / សាខានេះ (Delete Company)?',
                      content: `តើអ្នកពិតជាចង់លុប "${record.company_name}" មែនទេ? ទិន្នន័យប្រវត្តិលក់ និងស្តុកនឹងនៅរក្សាទុកដដែល។`,
                      okText: 'Yes, Delete',
                      okType: 'danger',
                      cancelText: 'Cancel',
                      onOk: async () => {
                        try {
                          await deleteCompany(record.id);
                          message.success(`Deleted "${record.company_name}"`);
                        } catch (err) {
                          message.error(err?.message || 'Failed to delete company');
                        }
                      },
                    });
                  },
                },
              ]
            : []),
        ];

        return <TableActionDropdown items={actionItems} />;
      },
    },
  ];

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      {/* 1. Unified Header Banner */}
      <Flex justify="space-between" align="flex-start" wrap="wrap" gap={16}>
        <div>
          <Flex align="center" gap={10} wrap="wrap">
            <Title level={3} style={{ margin: 0, color: adminTheme.text }}>
              {t('companies_list_title', 'Companies List')}
            </Title>
            <Tag color="blue" style={{ borderRadius: 8, fontWeight: 700, padding: '2px 10px', margin: 0 }}>
              Unified Company &bull; Branch &bull; Biller &bull; Store
            </Tag>
          </Flex>
          <Text style={{ color: adminTheme.subtext, fontSize: 13, marginTop: 4, display: 'block' }}>
            {t(
              'companies_list_desc',
              'គ្រប់គ្រងក្រុមហ៊ុន សាខា Biller និងហាង (Store) នៅក្នុងតារាងតែមួយ — រួមមានព័ត៌មានក្រុមហ៊ុន, VAT/Invoice, ធនាគារ/Bakong, POS Profile, eMenu និង Telegram Bot។'
            )}
          </Text>
        </div>

        <Space size={10} wrap>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={handleOpenCreate}
            style={{ borderRadius: 10, fontWeight: 700, height: 38 }}
          >
            {t('add_company', 'Add Company')}
          </Button>

          <Button
            icon={<SyncOutlined spin={loadingCompanies} />}
            onClick={async () => {
              await reloadCompanies();
              message.success('បានទាញទិន្នន័យ Companies List ថ្មីបំផុតពី Database');
            }}
            style={{ borderRadius: 10, height: 38 }}
          >
            {t('refresh', 'Refresh')}
          </Button>
        </Space>
      </Flex>

      {/* 2. Top Metric Cards */}
      <Row gutter={[16, 16]}>
        <Col xs={12} sm={6}>
          <Card style={cardStyle} styles={{ body: { padding: 18 } }}>
            <Flex justify="space-between" align="center">
              <Text style={{ color: adminTheme.subtext, fontSize: 12 }}>Total Companies</Text>
              <ApartmentOutlined style={{ color: '#2563eb', fontSize: 16 }} />
            </Flex>
            <Title level={2} style={{ margin: '4px 0 0', color: adminTheme.text }}>
              {companies.length}
            </Title>
            <Text style={{ color: '#16a34a', fontSize: 11.5 }}>
              {activeCount} Active &bull; {companies.length - activeCount} Inactive
            </Text>
          </Card>
        </Col>

        <Col xs={12} sm={6}>
          <Card style={cardStyle} styles={{ body: { padding: 18 } }}>
            <Flex justify="space-between" align="center">
              <Text style={{ color: adminTheme.subtext, fontSize: 12 }}>eMenu Enabled Stores</Text>
              <ReadOutlined style={{ color: '#ea580c', fontSize: 16 }} />
            </Flex>
            <Title level={2} style={{ margin: '4px 0 0', color: '#ea580c' }}>
              {emenuActiveCount}
            </Title>
            <Text style={{ color: adminTheme.subtext, fontSize: 11.5 }}>Live /menu Digital Catalogs</Text>
          </Card>
        </Col>

        <Col xs={12} sm={6}>
          <Card style={cardStyle} styles={{ body: { padding: 18 } }}>
            <Flex justify="space-between" align="center">
              <Text style={{ color: adminTheme.subtext, fontSize: 12 }}>Telegram Mini App</Text>
              <SendOutlined style={{ color: '#0284c7', fontSize: 16 }} />
            </Flex>
            <Title level={2} style={{ margin: '4px 0 0', color: '#0284c7' }}>
              {telegramActiveCount}
            </Title>
            <Text style={{ color: adminTheme.subtext, fontSize: 11.5 }}>Connected /tma Storefronts</Text>
          </Card>
        </Col>

        <Col xs={12} sm={6}>
          <Card style={cardStyle} styles={{ body: { padding: 18 } }}>
            <Flex justify="space-between" align="center">
              <Text style={{ color: adminTheme.subtext, fontSize: 12 }}>POS Cashier Registers</Text>
              <CreditCardOutlined style={{ color: '#7c3aed', fontSize: 16 }} />
            </Flex>
            <Title level={2} style={{ margin: '4px 0 0', color: '#7c3aed' }}>
              {totalRegisters}
            </Title>
            <Text style={{ color: adminTheme.subtext, fontSize: 11.5 }}>Configured Terminals</Text>
          </Card>
        </Col>
      </Row>

      {/* 3. Active Company Session Quick Bar */}
      {activeCompany && (
        <Card
          style={{
            ...cardStyle,
            borderColor: adminTheme.isDark ? 'rgba(59, 130, 246, 0.38)' : '#bfdbfe',
            background: adminTheme.isDark ? 'rgba(37, 99, 235, 0.14)' : '#eff6ff',
          }}
          styles={{ body: { padding: '14px 20px' } }}
        >
          <Flex justify="space-between" align="center" wrap="wrap" gap={12}>
            <Flex align="center" gap={12}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  background: '#2563eb',
                  color: '#fff',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 18,
                  flexShrink: 0,
                }}
              >
                <ShopOutlined />
              </div>
              <div>
                <Flex align="center" gap={8} wrap="wrap">
                  <Text strong style={{ fontSize: 14, color: adminTheme.isDark ? '#e0f2fe' : '#1e3a8a' }}>
                    Active Company Context: {activeCompany.company_name} ({activeCompany.code})
                  </Text>
                  {activeCompany.is_default && (
                    <Tag color="gold" style={{ fontSize: 10.5, margin: 0 }}>
                      Default Entity
                    </Tag>
                  )}
                </Flex>
                <Text style={{ fontSize: 12, color: adminTheme.isDark ? '#93c5fd' : '#2563eb' }}>
                  VAT TIN: <strong>{activeCompany.vat_tin || 'Not Set'}</strong> &bull; {activeCompany.city}
                  {activeCompany.address ? ` • ${activeCompany.address}` : ''}
                </Text>
              </div>
            </Flex>

            <Space size={10}>
              <Button
                type="primary"
                onClick={() => navigate('/admins/dashboard')}
                style={{ background: '#2563eb', borderRadius: 8, fontWeight: 600 }}
              >
                View Dashboard
              </Button>
            </Space>
          </Flex>
        </Card>
      )}

      {/* 4. Unified Companies List Table Card */}
      <Card style={cardStyle} styles={{ body: { padding: 20 } }}>
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          {/* Search & Filter Toolbar */}
          <Row gutter={[12, 12]} align="middle">
            <Col xs={24} md={11}>
              <Input
                prefix={<SearchOutlined style={{ color: adminTheme.subtext }} />}
                placeholder="Search company, branch, store name, code, VAT TIN, city, phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                allowClear
                style={{ borderRadius: 8 }}
              />
            </Col>

            <Col xs={12} md={6}>
              <Select
                style={{ width: '100%' }}
                value={selectedCityFilter}
                onChange={setSelectedCityFilter}
                placeholder="Filter by City"
              >
                <Option value="all">All Cities ({cities.length - 1})</Option>
                {cities
                  .filter((c) => c !== 'all')
                  .map((city) => (
                    <Option key={city} value={city}>
                      {city}
                    </Option>
                  ))}
              </Select>
            </Col>

            <Col xs={12} md={7}>
              <Select
                style={{ width: '100%' }}
                value={selectedStatusFilter}
                onChange={setSelectedStatusFilter}
                placeholder="Filter Status"
              >
                <Option value="all">All Companies ({companies.length})</Option>
                <Option value="active">Active Only ({activeCount})</Option>
                <Option value="inactive">Inactive Only ({companies.length - activeCount})</Option>
                <Option value="emenu">eMenu Enabled ({emenuActiveCount})</Option>
              </Select>
            </Col>
          </Row>

          <ListBulkActionsBar
            selectedCount={companySelection.selectedCount}
            totalCount={filteredCompanies.length}
            itemLabel="companies"
            onExportSelected={() => companySelection.exportSelected({ columns, fileName: 'aura_companies' })}
            onBulkDelete={() =>
              companySelection.runBulkDelete(
                async (id, row) => {
                  if (row?.is_default) throw new Error('Default company cannot be deleted');
                  return deleteCompany(id);
                },
                { entityLabel: 'company' }
              )
            }
            bulkDeleting={companySelection.bulkDeleting}
            onClear={companySelection.clearSelection}
          />

          <Table
            columns={columns}
            dataSource={filteredCompanies}
            loading={loadingCompanies}
            rowKey="id"
            rowSelection={companySelection.rowSelection}
            onRow={buildDetailRowProps((record) => setDetailCompany(record))}
            pagination={{ pageSize: 10, showSizeChanger: true, showTotal: (tot) => `Showing ${tot} companies` }}
            scroll={{ x: 1050 }}
          />
        </Space>
      </Card>

      {/* 5. CLICK-ROW COMPANY VIEW DETAIL MODAL (Wider Executive Overview + Setup Checklist) */}
      <Modal
        title={
          <Flex align="center" gap={12} wrap="wrap">
            {detailCompany?.logo ? (
              <img
                src={detailCompany.logo}
                alt={detailCompany.company_name}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  objectFit: 'cover',
                  border: `1px solid ${adminTheme.border}`,
                }}
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            ) : (
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  background: adminTheme.isDark ? 'rgba(59, 130, 246, 0.18)' : '#eff6ff',
                  color: '#2563eb',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 17,
                }}
              >
                <ApartmentOutlined />
              </div>
            )}
            <div>
              <Flex align="center" gap={8} wrap="wrap">
                <span style={{ fontSize: 16, fontWeight: 800 }}>
                  {detailCompany?.company_name || detailCompany?.name || 'Company Details'}
                </span>
                {detailCompany?.code && (
                  <Tag color="blue" style={{ margin: 0, fontFamily: 'monospace', fontSize: 11 }}>
                    {detailCompany.code}
                  </Tag>
                )}
                {detailCompany?.is_default && (
                  <Tag color="gold" style={{ margin: 0, fontSize: 10.5, fontWeight: 700 }}>
                    DEFAULT
                  </Tag>
                )}
                <Tag color={detailCompany?.is_active ? 'success' : 'default'} style={{ margin: 0, fontSize: 10.5 }}>
                  {detailCompany?.is_active ? 'ACTIVE' : 'INACTIVE'}
                </Tag>
              </Flex>
            </div>
          </Flex>
        }
        open={Boolean(detailCompany)}
        onCancel={() => setDetailCompany(null)}
        centered
        width={1060}
        style={{ maxWidth: '94vw' }}
        footer={[
          <Button key="close" onClick={() => setDetailCompany(null)}>
            Close
          </Button>,
          detailCompany && (
            <Button
              key="switch"
              icon={<CheckOutlined />}
              onClick={() => {
                setActiveBranchId(detailCompany.id);
                message.success(`Switched active context to ${detailCompany.company_name}`);
                setDetailCompany(null);
              }}
            >
              Switch Active Context
            </Button>
          ),
          detailCompany && (
            <Button
              key="edit"
              type="primary"
              icon={<EditOutlined />}
              onClick={() => {
                const target = detailCompany;
                setDetailCompany(null);
                handleOpenEdit(target, 'general');
              }}
            >
              Edit Company
            </Button>
          ),
        ]}
      >
        {detailCompany && (() => {
          const checklist = [
            { key: 'logo', label: 'Company Logo', done: Boolean(detailCompany.logo), tab: 'general' },
            { key: 'manager', label: 'Manager / Contact', done: Boolean(detailCompany.manager_name), tab: 'general' },
            { key: 'phone', label: 'Phone Number', done: Boolean(detailCompany.phone), tab: 'general' },
            { key: 'email', label: 'Email', done: Boolean(detailCompany.email), tab: 'general' },
            { key: 'address', label: 'Address', done: Boolean(detailCompany.address), tab: 'general' },
            { key: 'vat', label: 'VAT TIN', done: Boolean(detailCompany.vat_tin), tab: 'billing' },
            { key: 'bank', label: 'Bank Name', done: Boolean(detailCompany.bank_name), tab: 'billing' },
            { key: 'bank_no', label: 'Bank Account #', done: Boolean(detailCompany.bank_account_no), tab: 'billing' },
            { key: 'bakong', label: 'Bakong KHQR', done: Boolean(detailCompany.bakong_id), tab: 'billing' },
            { key: 'warehouse', label: 'Default Warehouse', done: Boolean(detailCompany.warehouse_id || detailCompany.warehouse_name), tab: 'pos_channels' },
          ];
          const completedCount = checklist.filter((item) => item.done).length;
          const missingItems = checklist.filter((item) => !item.done);
          const percent = Math.round((completedCount / checklist.length) * 100);

          const openSectionEdit = (tabKey) => {
            const target = detailCompany;
            setDetailCompany(null);
            handleOpenEdit(target, tabKey);
          };

          const renderMissingTag = (tabKey, label = 'Not Configured') => (
            <Tag
              color="warning"
              style={{ margin: 0, cursor: 'pointer', fontSize: 11 }}
              onClick={() => openSectionEdit(tabKey)}
            >
              {label} +
            </Tag>
          );

          const descLabelStyle = {
            width: 175,
            fontWeight: 600,
            whiteSpace: 'nowrap',
            color: adminTheme.subtext,
          };

          return (
            <Space direction="vertical" size={18} style={{ width: '100%', marginTop: 10 }}>
              {/* Setup Completeness & Missing Items Quick Action Bar */}
              <div
                style={{
                  padding: '14px 18px',
                  borderRadius: 12,
                  background: missingItems.length > 0
                    ? (adminTheme.isDark ? 'rgba(245, 158, 11, 0.10)' : '#fffbeb')
                    : (adminTheme.isDark ? 'rgba(16, 185, 129, 0.12)' : '#ecfdf5'),
                  border: `1px solid ${
                    missingItems.length > 0
                      ? (adminTheme.isDark ? 'rgba(245, 158, 11, 0.30)' : '#fde68a')
                      : (adminTheme.isDark ? 'rgba(16, 185, 129, 0.32)' : '#a7f3d0')
                  }`,
                }}
              >
                <Flex justify="space-between" align="center" wrap="wrap" gap={12}>
                  <Flex align="center" gap={10}>
                    {missingItems.length > 0 ? (
                      <ExclamationCircleOutlined style={{ color: '#d97706', fontSize: 18 }} />
                    ) : (
                      <CheckCircleOutlined style={{ color: '#16a34a', fontSize: 18 }} />
                    )}
                    <div>
                      <Text strong style={{ fontSize: 13.5, color: adminTheme.text }}>
                        {missingItems.length > 0
                          ? `Configuration Checklist: នៅខ្វះ ${missingItems.length} ចំណុចទៀត (${completedCount}/${checklist.length} រួចរាល់)`
                          : `Configuration Complete! ព័ត៌មានក្រុមហ៊ុនទាំងអស់ (${completedCount}/${checklist.length}) ត្រូវបានកំណត់ពេញលេញ`}
                      </Text>
                      {missingItems.length > 0 && (
                        <div style={{ fontSize: 11.5, color: adminTheme.subtext, marginTop: 2 }}>
                          ចុចលើចំណុចណាមួយខាងក្រោម ដើម្បីបើកកន្លែងកំណត់ភ្លាមៗ (Click any item below to configure immediately)
                        </div>
                      )}
                    </div>
                  </Flex>

                  <div style={{ minWidth: 160 }}>
                    <Progress
                      percent={percent}
                      size="small"
                      strokeColor={missingItems.length === 0 ? '#16a34a' : '#f59e0b'}
                      trailColor={adminTheme.isDark ? 'rgba(148,163,184,0.2)' : 'rgba(15,23,42,0.08)'}
                    />
                  </div>
                </Flex>

                {missingItems.length > 0 && (
                  <Flex wrap="wrap" gap={8} style={{ marginTop: 10 }}>
                    {missingItems.map((item) => (
                      <Tag
                        key={item.key}
                        color="orange"
                        style={{ cursor: 'pointer', margin: 0, borderRadius: 999, padding: '2px 10px', fontWeight: 600 }}
                        onClick={() => openSectionEdit(item.tab)}
                      >
                        + កំណត់ {item.label}
                      </Tag>
                    ))}
                  </Flex>
                )}
              </div>

              {/* Section 1: General & Storefront */}
              <Descriptions
                bordered
                size="middle"
                column={{ xs: 1, sm: 1, md: 2, lg: 2, xl: 2 }}
                styles={{ label: descLabelStyle }}
                title={
                  <Flex justify="space-between" align="center">
                    <span>
                      <ShopOutlined style={{ color: '#2563eb', marginRight: 8 }} />
                      General &amp; Storefront Info
                    </span>
                    <Button size="small" type="link" icon={<EditOutlined />} onClick={() => openSectionEdit('general')}>
                      Edit General
                    </Button>
                  </Flex>
                }
              >
                <Descriptions.Item label="Legal Company Name">
                  <Text strong style={{ color: adminTheme.text }}>{detailCompany.company_name || '—'}</Text>
                </Descriptions.Item>
                <Descriptions.Item label="Store / Branch Name">
                  <Text strong style={{ color: adminTheme.text }}>{detailCompany.name || '—'}</Text>
                </Descriptions.Item>
                <Descriptions.Item label="Company Code">
                  <Tag color="blue" style={{ fontFamily: 'monospace', margin: 0, fontWeight: 700 }}>{detailCompany.code}</Tag>
                </Descriptions.Item>
                <Descriptions.Item label="E-Menu / Store Slug">
                  {detailCompany.store_slug ? <Text code>{detailCompany.store_slug}</Text> : renderMissingTag('general')}
                </Descriptions.Item>
                <Descriptions.Item label="Business Type">{detailCompany.shop_type || renderMissingTag('general')}</Descriptions.Item>
                <Descriptions.Item label="Operating Hours">{detailCompany.operating_hours || renderMissingTag('general')}</Descriptions.Item>
                <Descriptions.Item label="City / Province">{detailCompany.city || renderMissingTag('general')}</Descriptions.Item>
                <Descriptions.Item label="Manager / Contact">
                  {detailCompany.manager_name || renderMissingTag('general', 'Set Manager')}
                </Descriptions.Item>
                <Descriptions.Item label="Phone Number">
                  {detailCompany.phone || renderMissingTag('general', 'Set Phone')}
                </Descriptions.Item>
                <Descriptions.Item label="Email Address">
                  {detailCompany.email || renderMissingTag('general', 'Set Email')}
                </Descriptions.Item>
                <Descriptions.Item label="Physical Address" span={2}>
                  {detailCompany.address || renderMissingTag('general', 'Set Address')}
                </Descriptions.Item>
              </Descriptions>

              {/* Section 2: Tax, Invoicing & Banking */}
              <Descriptions
                bordered
                size="middle"
                column={{ xs: 1, sm: 1, md: 2, lg: 2, xl: 2 }}
                styles={{ label: descLabelStyle }}
                title={
                  <Flex justify="space-between" align="center">
                    <span>
                      <BankOutlined style={{ color: '#7c3aed', marginRight: 8 }} />
                      Tax, Invoicing &amp; Banking (Biller)
                    </span>
                    <Button size="small" type="link" icon={<EditOutlined />} onClick={() => openSectionEdit('billing')}>
                      Edit Tax &amp; Banking
                    </Button>
                  </Flex>
                }
              >
                <Descriptions.Item label="VAT TIN">
                  {detailCompany.vat_tin ? (
                    <Tag color="green" style={{ fontFamily: 'monospace', fontWeight: 700, margin: 0 }}>
                      {detailCompany.vat_tin}
                    </Tag>
                  ) : (
                    renderMissingTag('billing', 'Set VAT TIN')
                  )}
                </Descriptions.Item>
                <Descriptions.Item label="Standard Tax Rate">
                  <Text strong>{detailCompany.tax_rate ?? 10}%</Text>
                </Descriptions.Item>
                <Descriptions.Item label="Invoice Prefix & #">
                  <Text code>{detailCompany.invoice_prefix || 'INV-'}</Text> (Next: #{detailCompany.next_invoice_no || 1001})
                </Descriptions.Item>
                <Descriptions.Item label="Currency & KHR Rate">
                  <Tag color="gold" style={{ margin: 0, fontWeight: 700 }}>
                    {detailCompany.currency_code || 'USD'} ({detailCompany.currency_symbol || '$'})
                  </Tag>{' '}
                  <Text style={{ fontSize: 12.5, color: adminTheme.subtext }}>
                    1 USD = {detailCompany.exchange_rate_khr || 4100} KHR
                  </Text>
                </Descriptions.Item>
                <Descriptions.Item label="Bank Name">
                  {detailCompany.bank_name || renderMissingTag('billing', 'Set Bank Name')}
                </Descriptions.Item>
                <Descriptions.Item label="Bank Account #">
                  {detailCompany.bank_account_no ? (
                    <Text code>{detailCompany.bank_account_no}</Text>
                  ) : (
                    renderMissingTag('billing', 'Set Account #')
                  )}
                </Descriptions.Item>
                <Descriptions.Item label="Account Holder">
                  {detailCompany.bank_account_name || renderMissingTag('billing', 'Set Account Name')}
                </Descriptions.Item>
                <Descriptions.Item label="Bakong KHQR">
                  {detailCompany.bakong_id ? (
                    <Tag color="geekblue" style={{ margin: 0 }}>{detailCompany.bakong_id}</Tag>
                  ) : (
                    renderMissingTag('billing', 'Set Bakong KHQR')
                  )}
                </Descriptions.Item>
              </Descriptions>

              {/* Section 3: POS, Warehouse & Digital Channels */}
              <Descriptions
                bordered
                size="middle"
                column={{ xs: 1, sm: 2, md: 3, lg: 3, xl: 3 }}
                styles={{ label: { width: 150, fontWeight: 600, whiteSpace: 'nowrap', color: adminTheme.subtext } }}
                title={
                  <Flex justify="space-between" align="center">
                    <span>
                      <CreditCardOutlined style={{ color: '#059669', marginRight: 8 }} />
                      POS, Warehouse &amp; Digital Channels
                    </span>
                    <Button size="small" type="link" icon={<EditOutlined />} onClick={() => openSectionEdit('pos_channels')}>
                      Edit POS &amp; Channels
                    </Button>
                  </Flex>
                }
              >
                <Descriptions.Item label="Status">
                  <Tag color={detailCompany.is_active ? 'success' : 'default'} style={{ margin: 0, fontWeight: 700 }}>
                    {detailCompany.is_active ? 'ACTIVE' : 'INACTIVE'}
                  </Tag>
                </Descriptions.Item>
                <Descriptions.Item label="eMenu (/menu)">
                  <Tag color={detailCompany.emenu_enabled ? 'volcano' : 'default'} style={{ margin: 0, fontWeight: 700 }}>
                    {detailCompany.emenu_enabled ? 'ENABLED' : 'DISABLED'}
                  </Tag>
                </Descriptions.Item>
                <Descriptions.Item label="Telegram Bot">
                  <Tag color={detailCompany.telegram_enabled !== false ? 'processing' : 'default'} style={{ margin: 0, fontWeight: 700 }}>
                    {detailCompany.telegram_enabled !== false ? 'ENABLED' : 'DISABLED'}
                  </Tag>
                </Descriptions.Item>
                <Descriptions.Item label="POS Profile">
                  <Tag color="blue" style={{ margin: 0 }}>
                    {detailCompany.pos_mode === 'pos'
                      ? 'Mart / Retail'
                      : detailCompany.pos_mode === 'table'
                        ? 'Restaurant / Tables'
                        : detailCompany.pos_mode === 'room'
                          ? 'Rooms / KTV'
                          : detailCompany.pos_mode === 'hybrid'
                            ? 'Hybrid (Mart + Rooms)'
                            : 'Global Default'}
                  </Tag>
                </Descriptions.Item>
                <Descriptions.Item label="POS Registers">
                  <Text strong>{detailCompany.registers_count || 2} Terminals</Text>
                </Descriptions.Item>
                <Descriptions.Item label="Default Warehouse">
                  {detailCompany.warehouse_name || renderMissingTag('pos_channels', 'Assign Warehouse')}
                </Descriptions.Item>
              </Descriptions>
            </Space>
          );
        })()}
      </Modal>

      {/* 6. UNIFIED CREATE / EDIT COMPANY MODAL */}
      <Modal
        title={
          <Flex align="center" gap={8}>
            <ApartmentOutlined style={{ color: '#2563eb' }} />
            <span>
              {editingCompany
                ? `Edit Company — ${editingCompany.company_name || editingCompany.name}`
                : 'Add New Company (Company / Branch / Biller / Store)'}
            </span>
          </Flex>
        }
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        onOk={handleSaveCompany}
        confirmLoading={saving}
        okText={editingCompany ? 'Save Changes' : 'Create Company'}
        centered
        width={880}
        style={{ maxWidth: '94vw' }}
        forceRender
        destroyOnHidden={false}
      >
        <Form form={companyForm} layout="vertical" style={{ marginTop: 8 }}>
          <Tabs
            activeKey={modalTab}
            onChange={setModalTab}
            items={[
              {
                key: 'general',
                label: (
                  <span>
                    <ShopOutlined /> General &amp; Storefront
                  </span>
                ),
                children: (
                  <div style={{ paddingTop: 6 }}>
                    <Row gutter={16}>
                      <Col xs={24} sm={16}>
                        <Form.Item
                          name="company"
                          label="Legal Company Name (ឈ្មោះក្រុមហ៊ុន)"
                          rules={[{ required: true, message: 'Please enter company name' }]}
                        >
                          <Input placeholder="e.g. Aura Specialty Coffee Co., Ltd." />
                        </Form.Item>
                      </Col>
                      <Col xs={24} sm={8}>
                        <Form.Item
                          name="code"
                          label="Company / Branch Code"
                          rules={[{ required: true, message: 'Please enter code' }]}
                        >
                          <Input placeholder="e.g. CMP-001" />
                        </Form.Item>
                      </Col>
                    </Row>

                    <Row gutter={16}>
                      <Col xs={24} sm={12}>
                        <Form.Item
                          name="name"
                          label="Branch / Store Display Name (ឈ្មោះសាខា ឬ ហាង)"
                          rules={[{ required: true, message: 'Please enter store/branch display name' }]}
                        >
                          <Input placeholder="e.g. Aura Coffee — Daun Penh" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} sm={12}>
                        <Form.Item name="shop_type" label="Business / Outlet Type">
                          <Input placeholder="e.g. Flagship Cafe, Retail Mart, Wholesale Depot" />
                        </Form.Item>
                      </Col>
                    </Row>

                    <Row gutter={16}>
                      <Col xs={24} sm={8}>
                        <Form.Item name="city" label="City / Province">
                          <Input placeholder="e.g. Phnom Penh" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} sm={16}>
                        <Form.Item name="address" label="Physical / Registered Address">
                          <Input placeholder="e.g. Street 302, BKK1, Phnom Penh" />
                        </Form.Item>
                      </Col>
                    </Row>

                    <Row gutter={16}>
                      <Col xs={24} sm={8}>
                        <Form.Item name="manager_name" label="Manager / Contact Person">
                          <Input placeholder="e.g. Sokha Chan" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} sm={8}>
                        <Form.Item name="phone" label="Phone Number">
                          <Input placeholder="+855 12 345 678" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} sm={8}>
                        <Form.Item name="email" label="Email">
                          <Input placeholder="billing@auraglobal.com" />
                        </Form.Item>
                      </Col>
                    </Row>

                    <Row gutter={16}>
                      <Col xs={24} sm={8}>
                        <Form.Item name="store_slug" label="E-Menu / Store Slug">
                          <Input placeholder="e.g. sbc-store" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} sm={8}>
                        <Form.Item name="operating_hours" label="Operating Hours">
                          <Input placeholder="7:00 AM - 9:00 PM" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} sm={8}>
                        <Form.Item name="company_type" label="Entity Role">
                          <Select>
                            <Option value="branch">Branch / Store / Biller</Option>
                            <Option value="biller">Corporate Headquarters</Option>
                            <Option value="store">Retail Storefront</Option>
                            <Option value="warehouse">Depot / Warehouse Entity</Option>
                          </Select>
                        </Form.Item>
                      </Col>
                    </Row>

                    <Row gutter={16}>
                      <Col xs={24} sm={12}>
                        <Form.Item name="logo" label="Company / Store Logo (assets/logos)">
                          <AuraAssetUploader section="logo" folder="logos" compact previewHeight={88} />
                        </Form.Item>
                      </Col>
                      <Col xs={12} sm={6}>
                        <Form.Item name="is_active" label="Status" valuePropName="checked">
                          <Switch checkedChildren="ACTIVE" unCheckedChildren="OFF" />
                        </Form.Item>
                      </Col>
                      <Col xs={12} sm={6}>
                        <Form.Item name="is_default" label="Default Company" valuePropName="checked">
                          <Switch checkedChildren="DEFAULT" unCheckedChildren="NORMAL" />
                        </Form.Item>
                      </Col>
                    </Row>
                  </div>
                ),
              },
              {
                key: 'billing',
                label: (
                  <span>
                    <BankOutlined /> Tax, Invoice &amp; Banking
                  </span>
                ),
                children: (
                  <div style={{ paddingTop: 6 }}>
                    <Row gutter={16}>
                      <Col xs={24} sm={12}>
                        <Form.Item name="vat_no" label="Tax Identification / VAT TIN">
                          <Input placeholder="e.g. K001-929394959" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} sm={12}>
                        <Form.Item name="tax_rate" label="Standard VAT / Tax Rate (%)">
                          <Input type="number" suffix="%" placeholder="10" />
                        </Form.Item>
                      </Col>
                    </Row>

                    <Row gutter={16}>
                      <Col xs={24} sm={8}>
                        <Form.Item name="invoice_prefix" label="Invoice Prefix">
                          <Input placeholder="e.g. INV-ASC-" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} sm={8}>
                        <Form.Item name="next_invoice_no" label="Next Invoice #">
                          <Input type="number" placeholder="1001" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} sm={8}>
                        <Form.Item name="currency_code" label="Base Currency">
                          <Select>
                            <Option value="USD">USD ($)</Option>
                            <Option value="KHR">KHR (៛)</Option>
                            <Option value="THB">THB (฿)</Option>
                          </Select>
                        </Form.Item>
                      </Col>
                    </Row>

                    <Row gutter={16}>
                      <Col xs={24} sm={12}>
                        <Form.Item name="exchange_rate_khr" label="Exchange Rate (1 USD to KHR)">
                          <Input type="number" placeholder="4100" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} sm={12}>
                        <Form.Item name="bakong_id" label="Bakong KHQR Identifier">
                          <Input placeholder="e.g. aura_coffee@ababank" />
                        </Form.Item>
                      </Col>
                    </Row>

                    <Row gutter={16}>
                      <Col xs={24} sm={8}>
                        <Form.Item name="bank_name" label="Bank Name">
                          <Input placeholder="e.g. ABA Bank" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} sm={8}>
                        <Form.Item name="bank_account_no" label="Bank Account Number">
                          <Input placeholder="e.g. 001 849 204" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} sm={8}>
                        <Form.Item name="bank_account_name" label="Bank Account Name">
                          <Input placeholder="e.g. AURA COFFEE CO LTD" />
                        </Form.Item>
                      </Col>
                    </Row>
                  </div>
                ),
              },
              {
                key: 'pos_channels',
                label: (
                  <span>
                    <CreditCardOutlined /> POS, eMenu &amp; Telegram
                  </span>
                ),
                children: (
                  <div style={{ paddingTop: 6 }}>
                    <Row gutter={16}>
                      <Col xs={24} sm={12}>
                        <Form.Item name="warehouse_id" label="Default Warehouse">
                          <Select allowClear placeholder="Select Default Warehouse">
                            {warehouses.map((w) => (
                              <Option key={w.id} value={w.id}>
                                {w.name} {w.code ? `(${w.code})` : ''}
                              </Option>
                            ))}
                          </Select>
                        </Form.Item>
                      </Col>
                      <Col xs={24} sm={12}>
                        <Form.Item name="registers_count" label="POS Cashier Registers">
                          <Select>
                            <Option value={1}>1 Register</Option>
                            <Option value={2}>2 Registers</Option>
                            <Option value={3}>3 Registers</Option>
                            <Option value={4}>4 Registers</Option>
                            <Option value={6}>6 Registers</Option>
                          </Select>
                        </Form.Item>
                      </Col>
                    </Row>

                    <Row gutter={16}>
                      <Col xs={12}>
                        <Form.Item name="emenu_enabled" label="Digital eMenu (/menu)" valuePropName="checked">
                          <Switch checkedChildren="eMenu ON" unCheckedChildren="eMenu OFF" />
                        </Form.Item>
                      </Col>
                      <Col xs={12}>
                        <Form.Item name="telegram_enabled" label="Telegram Mini App (/tma)" valuePropName="checked">
                          <Switch checkedChildren="Telegram ON" unCheckedChildren="Telegram OFF" />
                        </Form.Item>
                      </Col>
                    </Row>

                    <Divider orientation="left" style={{ margin: '8px 0 12px', fontSize: 12.5, fontWeight: 700, color: '#059669' }}>
                      POS Terminal &amp; Store Capability Profile
                    </Divider>

                    <Row gutter={12}>
                      <Col xs={24} sm={8}>
                        <Form.Item name="pos_mode" label="POS Operation Profile">
                          <Select
                            onChange={(val) => {
                              if (val === 'pos') {
                                companyForm.setFieldsValue({ pos_has_table: '0', pos_has_room: '0', pos_has_emenu: '0', pos_has_kitchen: '0' });
                              } else if (val === 'table') {
                                companyForm.setFieldsValue({ pos_has_table: '1', pos_has_room: '0', pos_has_emenu: '1', pos_has_kitchen: '1' });
                              } else if (val === 'room') {
                                companyForm.setFieldsValue({ pos_has_table: '0', pos_has_room: '1', pos_has_emenu: '1', pos_has_kitchen: '1' });
                              } else if (val === 'hybrid') {
                                companyForm.setFieldsValue({ pos_has_table: '1', pos_has_room: '1', pos_has_emenu: '1', pos_has_kitchen: '1' });
                              } else {
                                companyForm.setFieldsValue({ pos_has_table: 'inherit', pos_has_room: 'inherit', pos_has_emenu: 'inherit', pos_has_kitchen: 'inherit' });
                              }
                            }}
                          >
                            {POS_MODE_OPTIONS.map((m) => (
                              <Option key={m.value} value={m.value}>
                                {m.icon} {m.label}
                              </Option>
                            ))}
                          </Select>
                        </Form.Item>
                      </Col>
                      <Col xs={12} sm={4}>
                        <Form.Item name="pos_has_table" label="Tables">
                          <Select>
                            <Option value="inherit">Global</Option>
                            <Option value="1">ON</Option>
                            <Option value="0">OFF</Option>
                          </Select>
                        </Form.Item>
                      </Col>
                      <Col xs={12} sm={4}>
                        <Form.Item name="pos_has_room" label="Rooms">
                          <Select>
                            <Option value="inherit">Global</Option>
                            <Option value="1">ON</Option>
                            <Option value="0">OFF</Option>
                          </Select>
                        </Form.Item>
                      </Col>
                      <Col xs={12} sm={4}>
                        <Form.Item name="pos_has_emenu" label="POS QR">
                          <Select>
                            <Option value="inherit">Global</Option>
                            <Option value="1">ON</Option>
                            <Option value="0">OFF</Option>
                          </Select>
                        </Form.Item>
                      </Col>
                      <Col xs={12} sm={4}>
                        <Form.Item name="pos_has_kitchen" label="KDS">
                          <Select>
                            <Option value="inherit">Global</Option>
                            <Option value="1">ON</Option>
                            <Option value="0">OFF</Option>
                          </Select>
                        </Form.Item>
                      </Col>
                    </Row>
                  </div>
                ),
              },
            ]}
          />
        </Form>
      </Modal>
    </Space>
  );
};

export default AdminBranchesManager;
