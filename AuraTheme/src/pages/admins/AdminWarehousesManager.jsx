import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Card,
  Row,
  Col,
  Table,
  Button,
  Input,
  InputNumber,
  Select,
  Tag,
  Space,
  Flex,
  Modal,
  Drawer,
  Form,
  Switch,
  Checkbox,
  Radio,
  Typography,
  Alert,
  Tooltip,
  Popconfirm,
  Badge,
  Divider,
  Empty,
  message
} from 'antd';
import {
  ApartmentOutlined,
  BankOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  EditOutlined,
  DeleteOutlined,
  AppstoreOutlined,
  TeamOutlined,
  ShopOutlined,
  InboxOutlined,
  SafetyCertificateOutlined,
  SaveOutlined,
  FolderOpenOutlined,
  DatabaseOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  UnorderedListOutlined,
  NodeIndexOutlined
} from '@ant-design/icons';
import axios from 'axios';
import { useAdminTheme } from '../../hooks/useAdminTheme';
import { useAuth } from '../../contexts/AuthContext';
import { useTranslation } from '../../contexts/LanguageContext';
import ProductDetailModal from '../../components/common/ProductDetailModal';
import { buildDetailRowProps } from '../../utils/tableRowClick';

const { Title, Text } = Typography;

const AdminWarehousesManager = () => {
  const adminTheme = useAdminTheme();
  const { t } = useTranslation();
  const { adminToken, token: authToken, user, isOwner, isAdmin } = useAuth();

  const effectiveUser = user?.user ? { ...user.user, ...user } : user;
  const effectiveRole = (effectiveUser?.group_name || effectiveUser?.role || '').toLowerCase();
  const effectiveGroupId = Number(effectiveUser?.group_id || 0);
  const effectiveLevel = Number(effectiveUser?.level || 0);
  const canManageWarehouses = Boolean(
    isOwner ||
    isAdmin ||
    effectiveUser?.Owner ||
    effectiveUser?.Admin ||
    effectiveGroupId === 1 ||
    effectiveGroupId === 2 ||
    effectiveLevel === 1 ||
    effectiveLevel === 2 ||
    effectiveRole === 'owner' ||
    effectiveRole === 'admin'
  );

  const getAuthHeaders = useCallback(() => {
    const tk =
      adminToken ||
      localStorage.getItem('aura_admin_token') ||
      authToken ||
      localStorage.getItem('token');
    return tk ? { Authorization: `Bearer ${tk}` } : {};
  }, [adminToken, authToken]);

  // Core data state
  const [loading, setLoading] = useState(false);
  const [warehouses, setWarehouses] = useState([]);
  const [treeData, setTreeData] = useState([]);
  const [groups, setGroups] = useState([]);
  const [billers, setBillers] = useState([]);
  const [priceGroups, setPriceGroups] = useState([]);
  const [currencies, setCurrencies] = useState([]);
  const [stats, setStats] = useState({ total: 0, groups: 0, sub_warehouses: 0, tracked_skus: 0, assigned_users: 0 });

  // Filters & view mode
  const [searchQuery, setSearchQuery] = useState('');
  const [billerFilter, setBillerFilter] = useState('all');
  const [groupFilter, setGroupFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [viewMode, setViewMode] = useState('tree'); // 'tree' | 'flat'
  const [productDetailTarget, setProductDetailTarget] = useState(null);

  // Create / Edit Warehouse Modal
  const [whModalOpen, setWhModalOpen] = useState(false);
  const [editingWh, setEditingWh] = useState(null);
  const [savingWh, setSavingWh] = useState(false);
  const [whForm] = Form.useForm();
  const isGroupWatch = Form.useWatch('is_group', whForm);

  // Drawer 1: Warehouse Products & Stock Management
  const [prodDrawerOpen, setProdDrawerOpen] = useState(false);
  const [activeWhForProds, setActiveWhForProds] = useState(null);
  const [whProducts, setWhProducts] = useState([]);
  const [loadingWhProds, setLoadingWhProds] = useState(false);
  const [prodSearch, setProdSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [availableProducts, setAvailableProducts] = useState([]);
  const [assigningProd, setAssigningProd] = useState(false);
  const [assignForm] = Form.useForm();
  const [editingStockItem, setEditingStockItem] = useState(null);
  const [editStockForm] = Form.useForm();
  const [savingStockEdit, setSavingStockEdit] = useState(false);

  // Drawer 2: Warehouse Users & Permissions Management
  const [userDrawerOpen, setUserDrawerOpen] = useState(false);
  const [activeWhForUsers, setActiveWhForUsers] = useState(null);
  const [whUsers, setWhUsers] = useState([]);
  const [loadingWhUsers, setLoadingWhUsers] = useState(false);
  const [savingWhUsers, setSavingWhUsers] = useState(false);
  const [userSearch, setUserSearch] = useState('');

  const fetchWarehouses = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (billerFilter !== 'all') params.biller_id = billerFilter;
      if (groupFilter !== 'all') params.parent_id = groupFilter;
      if (typeFilter === 'group') params.is_group = '1';
      if (typeFilter === 'sub') params.is_group = '0';
      if (searchQuery.trim()) params.search = searchQuery.trim();

      const res = await axios.get('/api/admin/warehouses', {
        headers: getAuthHeaders(),
        params,
      });
      if (res.data?.success && res.data?.data) {
        const d = res.data.data;
        setWarehouses(d.warehouses || []);
        setTreeData(d.tree || []);
        setGroups(d.groups || []);
        setBillers(d.billers || []);
        setPriceGroups(d.price_groups || []);
        setCurrencies(d.currencies || []);
        if (d.stats) setStats(d.stats);
      }
    } catch (err) {
      message.error(err.response?.data?.message || t('failed_load_warehouses', 'Failed to load warehouses'));
    } finally {
      setLoading(false);
    }
  }, [billerFilter, groupFilter, typeFilter, searchQuery, getAuthHeaders, t]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchWarehouses();
    }, searchQuery.trim() ? 220 : 0);
    return () => clearTimeout(timer);
  }, [fetchWarehouses, searchQuery]);

  // Open Create Modal (as Group or Sub-Warehouse)
  const openCreateModal = ({ asGroup = false, defaultParentId = null } = {}) => {
    setEditingWh(null);
    whForm.resetFields();
    whForm.setFieldsValue({
      is_group: asGroup,
      parent_id: asGroup ? null : defaultParentId,
      biller_id: billerFilter !== 'all' ? Number(billerFilter) : null,
      price_group_id: priceGroups[0]?.id || null,
      default_currency: currencies[0]?.id || 1,
      saleable: !asGroup,
      overselling: false,
      status: 'active',
    });
    setWhModalOpen(true);
  };

  const openEditModal = (record) => {
    setEditingWh(record);
    whForm.setFieldsValue({
      is_group: Boolean(record.is_group),
      parent_id: record.parent_id || null,
      biller_id: record.biller_id || null,
      code: record.code,
      name: record.name,
      atten_name: record.atten_name || '',
      price_group_id: record.price_group_id || null,
      default_currency: record.default_currency || 1,
      phone: record.phone || '',
      email: record.email || '',
      address: record.clean_address || record.address || '',
      saleable: Boolean(record.saleable),
      overselling: Boolean(record.overselling),
      status: record.status || 'active',
      description: record.description || '',
    });
    setWhModalOpen(true);
  };

  const handleSaveWarehouse = async () => {
    try {
      const values = await whForm.validateFields();
      setSavingWh(true);
      const payload = {
        ...values,
        is_group: Boolean(values.is_group),
        parent_id: values.is_group ? null : (values.parent_id || null),
      };

      if (editingWh) {
        const res = await axios.put(`/api/admin/warehouses/${editingWh.id}`, payload, {
          headers: getAuthHeaders(),
        });
        if (res.data?.success) {
          message.success(res.data.message || 'Warehouse updated successfully');
          setWhModalOpen(false);
          fetchWarehouses();
        }
      } else {
        const res = await axios.post('/api/admin/warehouses', payload, {
          headers: getAuthHeaders(),
        });
        if (res.data?.success) {
          message.success(res.data.message || 'Warehouse created successfully');
          setWhModalOpen(false);
          fetchWarehouses();
        }
      }
    } catch (err) {
      if (err?.errorFields?.length > 0) return;
      message.error(err.response?.data?.message || 'Failed to save warehouse');
    } finally {
      setSavingWh(false);
    }
  };

  const handleDeleteWarehouse = async (id) => {
    try {
      const res = await axios.delete(`/api/admin/warehouses/${id}`, {
        headers: getAuthHeaders(),
      });
      if (res.data?.success) {
        message.success(res.data.message || 'Warehouse deleted');
        fetchWarehouses();
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to delete warehouse');
    }
  };

  // =========================================================================
  // DRAWER 1: PER-WAREHOUSE PRODUCTS & STOCK MANAGEMENT
  // =========================================================================
  const loadWarehouseProducts = useCallback(async (wh, search = '', lowOnly = false) => {
    if (!wh?.id) return;
    setLoadingWhProds(true);
    try {
      const [prodRes, availRes] = await Promise.all([
        axios.get(`/api/admin/warehouses/${wh.id}/products`, {
          headers: getAuthHeaders(),
          params: {
            ...(search.trim() ? { search: search.trim() } : {}),
            ...(lowOnly ? { low_stock_only: '1' } : {}),
          },
        }),
        !wh.is_group
          ? axios.get(`/api/admin/warehouses/${wh.id}/available-products`, {
              headers: getAuthHeaders(),
              params: { limit: 150 },
            })
          : Promise.resolve({ data: { data: { products: [] } } }),
      ]);
      setWhProducts(prodRes.data?.data?.products || []);
      setAvailableProducts(availRes.data?.data?.products || []);
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to load warehouse products');
    } finally {
      setLoadingWhProds(false);
    }
  }, [getAuthHeaders]);

  const openProductsDrawer = (record) => {
    setActiveWhForProds(record);
    setProdSearch('');
    setLowStockOnly(false);
    assignForm.resetFields();
    assignForm.setFieldsValue({ quantity: 0, rack: '', qty_alert: 5 });
    setProdDrawerOpen(true);
    loadWarehouseProducts(record, '', false);
  };

  const handleAssignProduct = async () => {
    if (!activeWhForProds) return;
    try {
      const vals = await assignForm.validateFields();
      setAssigningProd(true);
      const res = await axios.post(
        `/api/admin/warehouses/${activeWhForProds.id}/products`,
        {
          product_id: vals.product_id,
          quantity: vals.quantity ?? 0,
          rack: vals.rack || '',
          qty_alert: vals.qty_alert ?? null,
        },
        { headers: getAuthHeaders() }
      );
      if (res.data?.success) {
        message.success(res.data.message || 'Product assigned to warehouse');
        assignForm.resetFields();
        assignForm.setFieldsValue({ quantity: 0, rack: '', qty_alert: 5 });
        loadWarehouseProducts(activeWhForProds, prodSearch, lowStockOnly);
        fetchWarehouses();
      }
    } catch (err) {
      if (err?.errorFields?.length > 0) return;
      message.error(err.response?.data?.message || 'Failed to assign product');
    } finally {
      setAssigningProd(false);
    }
  };

  const openEditStockModal = (item) => {
    setEditingStockItem(item);
    editStockForm.setFieldsValue({
      quantity: Number(item.quantity || 0),
      rack: item.rack || '',
      qty_alert: item.qty_alert !== null ? Number(item.qty_alert) : null,
      avg_cost: Number(item.avg_cost || item.cost || 0),
    });
  };

  const handleSaveStockEdit = async () => {
    if (!editingStockItem) return;
    try {
      const vals = await editStockForm.validateFields();
      setSavingStockEdit(true);
      const targetWhId = editingStockItem.warehouse_id || activeWhForProds?.id;
      const res = await axios.put(
        `/api/admin/warehouses/${targetWhId}/products/${editingStockItem.product_id}`,
        vals,
        { headers: getAuthHeaders() }
      );
      if (res.data?.success) {
        message.success('Warehouse stock updated & product total synced');
        setEditingStockItem(null);
        loadWarehouseProducts(activeWhForProds, prodSearch, lowStockOnly);
        fetchWarehouses();
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to update stock');
    } finally {
      setSavingStockEdit(false);
    }
  };

  const handleRemoveProductFromWarehouse = async (item) => {
    try {
      const targetWhId = item.warehouse_id || activeWhForProds?.id;
      const res = await axios.delete(
        `/api/admin/warehouses/${targetWhId}/products/${item.product_id}`,
        { headers: getAuthHeaders() }
      );
      if (res.data?.success) {
        message.success('Product removed from warehouse');
        loadWarehouseProducts(activeWhForProds, prodSearch, lowStockOnly);
        fetchWarehouses();
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to remove product');
    }
  };

  // =========================================================================
  // DRAWER 2: PER-USER WAREHOUSE PERMISSIONS
  // =========================================================================
  const openUsersDrawer = async (record) => {
    setActiveWhForUsers(record);
    setUserSearch('');
    setUserDrawerOpen(true);
    setLoadingWhUsers(true);
    try {
      const res = await axios.get(`/api/admin/warehouses/${record.id}/users`, {
        headers: getAuthHeaders(),
      });
      setWhUsers(res.data?.data?.users || []);
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to load warehouse users');
    } finally {
      setLoadingWhUsers(false);
    }
  };

  const toggleUserField = (userId, field, checked) => {
    setWhUsers((prev) =>
      prev.map((u) => {
        if (u.user_id !== userId) return u;
        if (field === 'assigned') {
          return {
            ...u,
            assigned: checked,
            can_manage: checked ? true : false,
            can_transfer: checked ? true : false,
            can_adjust: checked ? true : false,
          };
        }
        return { ...u, [field]: checked, assigned: true };
      })
    );
  };

  const handleSaveWarehouseUsers = async () => {
    if (!activeWhForUsers) return;
    setSavingWhUsers(true);
    try {
      const assignments = whUsers
        .filter((u) => !u.is_root && u.assigned)
        .map((u) => ({
          user_id: u.user_id,
          can_manage: u.can_manage,
          can_transfer: u.can_transfer,
          can_adjust: u.can_adjust,
          is_default: u.is_default,
        }));
      const res = await axios.put(
        `/api/admin/warehouses/${activeWhForUsers.id}/users`,
        { assignments },
        { headers: getAuthHeaders() }
      );
      if (res.data?.success) {
        message.success(res.data.message || 'User warehouse permissions saved');
        setUserDrawerOpen(false);
        fetchWarehouses();
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to save user warehouse permissions');
    } finally {
      setSavingWhUsers(false);
    }
  };

  const filteredWhUsers = useMemo(() => {
    if (!userSearch.trim()) return whUsers;
    const q = userSearch.toLowerCase().trim();
    return whUsers.filter(
      (u) =>
        (u.name || '').toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q)
    );
  }, [whUsers, userSearch]);

  // Tree rows must not have empty `children: []` so AntD doesn't show empty expand icons on leaf sub-warehouses
  const normalizedTreeData = useMemo(() => {
    const cleanNode = (node) => {
      const kids = Array.isArray(node.children) && node.children.length > 0
        ? node.children.map(cleanNode)
        : undefined;
      return { ...node, children: kids };
    };
    return treeData.map(cleanNode);
  }, [treeData]);

  const cardStyle = {
    borderRadius: 16,
    border: `1px solid ${adminTheme.border}`,
    background: adminTheme.card,
  };

  const columns = [
    {
      title: t('warehouse_and_group', 'Warehouse Group / Sub-Warehouse'),
      dataIndex: 'name',
      key: 'name',
      width: 280,
      render: (name, record) => (
        <Flex align="center" gap={10}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: record.is_group ? `${adminTheme.primary}18` : 'rgba(16, 185, 129, 0.14)',
              color: record.is_group ? adminTheme.primary : '#10b981',
              display: 'grid',
              placeItems: 'center',
              fontSize: 17,
              flexShrink: 0,
            }}
          >
            {record.is_group ? <FolderOpenOutlined /> : <DatabaseOutlined />}
          </div>
          <div style={{ minWidth: 0 }}>
            <Flex align="center" gap={6} wrap="wrap">
              <Text strong style={{ color: adminTheme.text, fontSize: 13.5 }}>
                {name}
              </Text>
              <Tag color={record.is_group ? 'purple' : 'blue'} style={{ borderRadius: 6, margin: 0, fontWeight: 700, fontSize: 10.5 }}>
                {record.code}
              </Tag>
              {record.is_group ? (
                <Tag color="geekblue" style={{ borderRadius: 6, margin: 0, fontSize: 10, fontWeight: 700 }}>
                  GROUP ({record.sub_warehouses_count || 0} Sub)
                </Tag>
              ) : record.parent_name ? (
                <Tag style={{ borderRadius: 6, margin: 0, fontSize: 10 }}>
                  ↳ {record.parent_name}
                </Tag>
              ) : (
                <Tag style={{ borderRadius: 6, margin: 0, fontSize: 10 }}>
                  Main Depot
                </Tag>
              )}
            </Flex>
            {(record.clean_address || record.atten_name) && (
              <Text style={{ color: adminTheme.subtext, fontSize: 11.5, display: 'block', marginTop: 2 }}>
                {[record.atten_name ? `Attn: ${record.atten_name}` : null, record.clean_address].filter(Boolean).join(' • ')}
              </Text>
            )}
          </div>
        </Flex>
      ),
    },
    {
      title: t('store_and_pricing', 'Store / Biller & Pricing'),
      key: 'biller_pricing',
      width: 210,
      render: (_, record) => (
        <Space direction="vertical" size={3}>
          {record.biller_name ? (
            <Tag icon={<ShopOutlined />} color="cyan" style={{ borderRadius: 6, margin: 0, fontWeight: 600 }}>
              {record.biller_name}
            </Tag>
          ) : (
            <Text style={{ color: adminTheme.subtext, fontSize: 11.5 }}>Shared / All Stores</Text>
          )}
          <Flex gap={5} wrap="wrap">
            {record.price_group_name && (
              <Tag style={{ borderRadius: 6, margin: 0, fontSize: 10.5 }}>{record.price_group_name}</Tag>
            )}
            {record.currency_code && (
              <Tag style={{ borderRadius: 6, margin: 0, fontSize: 10.5 }}>{record.currency_code}</Tag>
            )}
          </Flex>
        </Space>
      ),
    },
    {
      title: t('products_and_stock', 'Products & Stock'),
      key: 'products',
      width: 175,
      render: (_, record) => {
        const skuCount = record.is_group ? (record.group_products_count ?? record.products_count) : record.products_count;
        const lowCount = record.is_group ? (record.group_low_stock_count ?? record.low_stock_count) : record.low_stock_count;
        return (
          <Space direction="vertical" size={4}>
            <Button
              size="small"
              icon={<InboxOutlined />}
              onClick={() => openProductsDrawer(record)}
              style={{ borderRadius: 8, fontWeight: 600, fontSize: 11.5 }}
            >
              {skuCount} {t('products', 'Products')}
            </Button>
            {lowCount > 0 && (
              <Tag icon={<WarningOutlined />} color="warning" style={{ borderRadius: 6, margin: 0, fontSize: 10 }}>
                {lowCount} low stock
              </Tag>
            )}
          </Space>
        );
      },
    },
    {
      title: t('assigned_users', 'User Permissions'),
      key: 'users',
      width: 185,
      render: (_, record) => (
        <Space direction="vertical" size={4}>
          <Button
            size="small"
            icon={<TeamOutlined />}
            disabled={!canManageWarehouses}
            onClick={() => openUsersDrawer(record)}
            style={{ borderRadius: 8, fontWeight: 600, fontSize: 11.5 }}
          >
            {record.assigned_users_count || 0} {t('users', 'Users')}
          </Button>
          {record.assigned_users?.length > 0 ? (
            <Flex gap={4} wrap="wrap">
              {record.assigned_users.slice(0, 2).map((u) => (
                <Tag key={u.user_id} color="purple" style={{ borderRadius: 5, margin: 0, fontSize: 10 }}>
                  {u.name}
                </Tag>
              ))}
              {record.assigned_users.length > 2 && (
                <Tag style={{ borderRadius: 5, margin: 0, fontSize: 10 }}>
                  +{record.assigned_users.length - 2}
                </Tag>
              )}
            </Flex>
          ) : (
            <Text style={{ color: adminTheme.subtext, fontSize: 10.5 }}>Owner / Admin only</Text>
          )}
        </Space>
      ),
    },
    {
      title: t('rules_and_status', 'Rules & Status'),
      key: 'status',
      width: 150,
      render: (_, record) => (
        <Flex gap={4} wrap="wrap">
          <Tag color={record.status === 'active' ? 'success' : 'default'} style={{ borderRadius: 6, margin: 0, fontSize: 10.5, fontWeight: 700 }}>
            {record.status === 'active' ? 'ACTIVE' : 'INACTIVE'}
          </Tag>
          {!record.is_group && (
            <Tag color={record.saleable ? 'blue' : 'orange'} style={{ borderRadius: 6, margin: 0, fontSize: 10.5 }}>
              {record.saleable ? 'Saleable' : 'Non-Saleable'}
            </Tag>
          )}
          {record.overselling && (
            <Tag color="gold" style={{ borderRadius: 6, margin: 0, fontSize: 10 }}>
              Oversell
            </Tag>
          )}
        </Flex>
      ),
    },
    {
      title: t('actions', 'Actions'),
      key: 'actions',
      width: 170,
      fixed: 'right',
      render: (_, record) => (
        <Space size={4} wrap>
          {record.is_group && canManageWarehouses && (
            <Tooltip title={t('add_sub_warehouse', 'Add Sub-Warehouse under this Group')}>
              <Button
                size="small"
                type="primary"
                ghost
                icon={<PlusOutlined />}
                onClick={() => openCreateModal({ asGroup: false, defaultParentId: record.id })}
                style={{ borderRadius: 8, fontSize: 11 }}
              >
                Sub
              </Button>
            </Tooltip>
          )}
          <Tooltip title={t('edit', 'Edit Warehouse')}>
            <Button
              size="small"
              icon={<EditOutlined />}
              disabled={!canManageWarehouses}
              onClick={() => openEditModal(record)}
              style={{ borderRadius: 8 }}
            />
          </Tooltip>
          <Popconfirm
            title={t('confirm_delete_warehouse', `Delete '${record.name}'?`)}
            description={record.is_group ? 'Group must have no sub-warehouses before deleting.' : 'Removes stock records and user assignments for this warehouse.'}
            onConfirm={() => handleDeleteWarehouse(record.id)}
            okText={t('delete', 'Delete')}
            okButtonProps={{ danger: true }}
            disabled={!canManageWarehouses}
          >
            <Button
              size="small"
              danger
              icon={<DeleteOutlined />}
              disabled={!canManageWarehouses}
              style={{ borderRadius: 8 }}
            />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      {/* 1. Header */}
      <Flex justify="space-between" align="flex-start" wrap="wrap" gap={14}>
        <div>
          <Flex align="center" gap={10} wrap="wrap">
            <span style={{ fontSize: 22, color: adminTheme.primary }}>
              <ApartmentOutlined />
            </span>
            <Title level={3} style={{ margin: 0, color: adminTheme.text, fontWeight: 700 }}>
              {t('warehouses_management', 'Warehouses & Sub-Warehouses Management')}
            </Title>
            <Tag style={{ borderRadius: 8, fontWeight: 700, color: adminTheme.primary, background: `${adminTheme.primary}18`, borderColor: `${adminTheme.primary}33` }}>
              Settings • AURA_v1 Architecture
            </Tag>
          </Flex>
          <Text style={{ color: adminTheme.subtext, fontSize: 13, display: 'block', marginTop: 4 }}>
            {t(
              'warehouses_subtitle',
              'Organize Warehouse Groups and child Sub-Warehouses per Store, assign products & stock quantities per sub-warehouse, and control which Users can manage each warehouse.'
            )}
          </Text>
        </div>

        <Space size={8} wrap>
          <Button icon={<ReloadOutlined />} onClick={fetchWarehouses} loading={loading} style={{ borderRadius: 10, fontWeight: 600 }}>
            {t('refresh', 'Refresh')}
          </Button>
          {canManageWarehouses && (
            <>
              <Button
                icon={<FolderOpenOutlined />}
                onClick={() => openCreateModal({ asGroup: true })}
                style={{ borderRadius: 10, fontWeight: 600, borderColor: adminTheme.primary, color: adminTheme.primary }}
              >
                {t('add_warehouse_group', '+ Add Warehouse Group')}
              </Button>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => openCreateModal({ asGroup: false })}
                style={{ borderRadius: 10, fontWeight: 700 }}
              >
                {t('add_sub_warehouse', 'Add Sub-Warehouse')}
              </Button>
            </>
          )}
        </Space>
      </Flex>

      {/* 2. KPI Metrics */}
      <Row gutter={[14, 14]}>
        <Col xs={12} md={6}>
          <Card style={cardStyle} styles={{ body: { padding: 16 } }}>
            <Flex justify="space-between" align="center">
              <Text style={{ color: adminTheme.subtext, fontSize: 12 }}>Warehouse Groups</Text>
              <FolderOpenOutlined style={{ color: adminTheme.primary, fontSize: 17 }} />
            </Flex>
            <Title level={2} style={{ margin: '4px 0 0', color: adminTheme.text }}>{stats.groups}</Title>
            <Text style={{ color: adminTheme.subtext, fontSize: 11 }}>Parent container groups</Text>
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card style={cardStyle} styles={{ body: { padding: 16 } }}>
            <Flex justify="space-between" align="center">
              <Text style={{ color: adminTheme.subtext, fontSize: 12 }}>Sub-Warehouses / Depots</Text>
              <DatabaseOutlined style={{ color: '#10b981', fontSize: 17 }} />
            </Flex>
            <Title level={2} style={{ margin: '4px 0 0', color: '#10b981' }}>{stats.sub_warehouses}</Title>
            <Text style={{ color: adminTheme.subtext, fontSize: 11 }}>Stock-holding storage units</Text>
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card style={cardStyle} styles={{ body: { padding: 16 } }}>
            <Flex justify="space-between" align="center">
              <Text style={{ color: adminTheme.subtext, fontSize: 12 }}>Tracked Product SKUs</Text>
              <InboxOutlined style={{ color: '#3b82f6', fontSize: 17 }} />
            </Flex>
            <Title level={2} style={{ margin: '4px 0 0', color: '#3b82f6' }}>{stats.tracked_skus}</Title>
            <Text style={{ color: adminTheme.subtext, fontSize: 11 }}>Products assigned across depots</Text>
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card style={cardStyle} styles={{ body: { padding: 16 } }}>
            <Flex justify="space-between" align="center">
              <Text style={{ color: adminTheme.subtext, fontSize: 12 }}>Assigned Staff Users</Text>
              <TeamOutlined style={{ color: '#8b5cf6', fontSize: 17 }} />
            </Flex>
            <Title level={2} style={{ margin: '4px 0 0', color: '#8b5cf6' }}>{stats.assigned_users}</Title>
            <Text style={{ color: adminTheme.subtext, fontSize: 11 }}>Scoped warehouse controllers</Text>
          </Card>
        </Col>
      </Row>

      {/* 3. Filter & View Mode Toolbar */}
      <Card style={cardStyle} styles={{ body: { padding: '14px 18px' } }}>
        <Row gutter={[12, 12]} align="middle">
          <Col xs={24} sm={12} md={7}>
            <Input
              prefix={<SearchOutlined style={{ color: adminTheme.subtext }} />}
              placeholder={t('search_warehouses', 'Search code, name, manager, address...')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              allowClear
              style={{ borderRadius: 10 }}
            />
          </Col>
          <Col xs={12} sm={6} md={4}>
            <Select
              value={billerFilter}
              onChange={setBillerFilter}
              style={{ width: '100%' }}
              options={[
                { value: 'all', label: 'All Stores / Billers' },
                ...billers.map((b) => ({ value: String(b.id), label: b.name || b.company })),
              ]}
            />
          </Col>
          <Col xs={12} sm={6} md={4}>
            <Select
              value={groupFilter}
              onChange={setGroupFilter}
              style={{ width: '100%' }}
              options={[
                { value: 'all', label: 'All Groups' },
                { value: 'root', label: 'Top-Level Only' },
                ...groups.map((g) => ({ value: String(g.id), label: `📁 ${g.name}` })),
              ]}
            />
          </Col>
          <Col xs={12} sm={6} md={4}>
            <Select
              value={typeFilter}
              onChange={setTypeFilter}
              style={{ width: '100%' }}
              options={[
                { value: 'all', label: 'All Types' },
                { value: 'group', label: 'Groups Only' },
                { value: 'sub', label: 'Sub-Warehouses Only' },
              ]}
            />
          </Col>
          <Col xs={12} sm={6} md={5} style={{ textAlign: 'right' }}>
            <Radio.Group value={viewMode} onChange={(e) => setViewMode(e.target.value)} buttonStyle="solid" size="middle">
              <Radio.Button value="tree">
                <NodeIndexOutlined /> Tree
              </Radio.Button>
              <Radio.Button value="flat">
                <UnorderedListOutlined /> Flat
              </Radio.Button>
            </Radio.Group>
          </Col>
        </Row>
      </Card>

      {/* 4. Main Warehouses Table (Hierarchy Tree or Flat List) */}
      <Card style={cardStyle} styles={{ body: { padding: 0, overflow: 'hidden' } }}>
        <Table
          dataSource={viewMode === 'tree' ? normalizedTreeData : warehouses}
          columns={columns}
          rowKey="id"
          loading={loading}
          onRow={buildDetailRowProps((record) => openProductsDrawer(record))}
          expandable={viewMode === 'tree' ? { defaultExpandAllRows: true } : undefined}
          pagination={{ pageSize: 20, showSizeChanger: true }}
          scroll={{ x: 'max-content' }}
          size="middle"
          locale={{ emptyText: <Empty description="No warehouses found. Create a Warehouse Group or Sub-Warehouse to begin." /> }}
        />
      </Card>

      {/* ===================================================================== */}
      {/* MODAL: CREATE / EDIT WAREHOUSE GROUP OR SUB-WAREHOUSE                 */}
      {/* ===================================================================== */}
      <Modal
        title={
          <Flex align="center" gap={8}>
            {isGroupWatch ? <FolderOpenOutlined style={{ color: adminTheme.primary }} /> : <DatabaseOutlined style={{ color: '#10b981' }} />}
            <span>
              {editingWh
                ? `Edit ${editingWh.is_group ? 'Warehouse Group' : 'Warehouse'}: ${editingWh.name}`
                : isGroupWatch
                ? 'Create Warehouse Group (Parent Container)'
                : 'Create Sub-Warehouse / Storage Depot'}
            </span>
          </Flex>
        }
        open={whModalOpen}
        onOk={handleSaveWarehouse}
        onCancel={() => setWhModalOpen(false)}
        confirmLoading={savingWh}
        okText={editingWh ? 'Save Changes' : 'Create'}
        width="min(640px, 94vw)"
        destroyOnHidden
      >
        <Form form={whForm} layout="vertical" style={{ marginTop: 14 }}>
          <Form.Item name="is_group" label="Warehouse Hierarchy Role">
            <Radio.Group optionType="button" buttonStyle="solid" style={{ width: '100%' }}>
              <Radio.Button value={true} style={{ width: '50%', textAlign: 'center' }}>
                📁 Warehouse Group (Contains Sub-Warehouses)
              </Radio.Button>
              <Radio.Button value={false} style={{ width: '50%', textAlign: 'center' }}>
                📦 Sub-Warehouse / Depot (Stores Products)
              </Radio.Button>
            </Radio.Group>
          </Form.Item>

          <Row gutter={14}>
            <Col xs={24} sm={8}>
              <Form.Item
                name="code"
                label="Warehouse Code"
                rules={[{ required: true, message: 'Unique code required (e.g. GRP-HQ, WH-01)' }]}
              >
                <Input placeholder="e.g. GRP-PP or WH-01" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={16}>
              <Form.Item
                name="name"
                label={isGroupWatch ? 'Warehouse Group Name' : 'Sub-Warehouse / Depot Name'}
                rules={[{ required: true, message: 'Name is required' }]}
              >
                <Input placeholder={isGroupWatch ? 'e.g. Phnom Penh Central Warehouse Group' : 'e.g. Cold Storage Sub-Warehouse'} />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={14}>
            {!isGroupWatch && (
              <Col xs={24} sm={12}>
                <Form.Item name="parent_id" label="Parent Warehouse Group (Optional)">
                  <Select
                    allowClear
                    placeholder="Select parent Warehouse Group"
                    options={groups
                      .filter((g) => !editingWh || g.id !== editingWh.id)
                      .map((g) => ({ value: g.id, label: `📁 ${g.name} (${g.code})` }))}
                  />
                </Form.Item>
              </Col>
            )}
            <Col xs={24} sm={isGroupWatch ? 24 : 12}>
              <Form.Item name="biller_id" label="Assigned Store / Biller (Optional)">
                <Select
                  allowClear
                  placeholder="Shared across all stores (leave blank)"
                  options={billers.map((b) => ({ value: b.id, label: `🏪 ${b.name || b.company}` }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={14}>
            <Col xs={24} sm={8}>
              <Form.Item name="atten_name" label="Manager / Attn Name">
                <Input placeholder="Warehouse supervisor" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="price_group_id" label="Price Group">
                <Select
                  allowClear
                  placeholder="Select price group"
                  options={priceGroups.map((pg) => ({ value: pg.id, label: pg.name }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="default_currency" label="Default Currency">
                <Select
                  options={currencies.map((c) => ({ value: c.id, label: `${c.code} (${c.symbol || c.name})` }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={14}>
            <Col xs={24} sm={12}>
              <Form.Item name="phone" label="Phone">
                <Input placeholder="+855 ..." />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="email" label="Email">
                <Input placeholder="warehouse@company.com" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="address" label="Physical Address / Zone Location">
            <Input.TextArea rows={2} placeholder="Building, floor, street, city..." />
          </Form.Item>

          <Form.Item name="description" label="Notes / Description">
            <Input placeholder="Storage type, temperature zone, or operational notes..." />
          </Form.Item>

          <Row gutter={14}>
            {!isGroupWatch && (
              <>
                <Col xs={8}>
                  <Form.Item name="saleable" label="Saleable" valuePropName="checked">
                    <Switch checkedChildren="Yes" unCheckedChildren="No" />
                  </Form.Item>
                </Col>
                <Col xs={8}>
                  <Form.Item name="overselling" label="Overselling" valuePropName="checked">
                    <Switch checkedChildren="Yes" unCheckedChildren="No" />
                  </Form.Item>
                </Col>
              </>
            )}
            <Col xs={8}>
              <Form.Item name="status" label="Status">
                <Select
                  options={[
                    { value: 'active', label: 'Active' },
                    { value: 'inactive', label: 'Inactive' },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      {/* ===================================================================== */}
      {/* DRAWER 1: PER-WAREHOUSE PRODUCTS & STOCK MANAGER                      */}
      {/* ===================================================================== */}
      <Drawer
        title={
          <Flex align="center" gap={10}>
            <InboxOutlined style={{ color: '#3b82f6', fontSize: 19 }} />
            <div>
              <Text strong style={{ fontSize: 15, color: adminTheme.text }}>
                Products & Stock: {activeWhForProds?.name} ({activeWhForProds?.code})
              </Text>
              <Text style={{ fontSize: 11.5, color: adminTheme.subtext, display: 'block' }}>
                {activeWhForProds?.is_group
                  ? 'Aggregated inventory across all child Sub-Warehouses in this Group'
                  : 'Assign multiple products, set quantities, rack/bin locations, and low-stock alerts'}
              </Text>
            </div>
          </Flex>
        }
        open={prodDrawerOpen}
        onClose={() => setProdDrawerOpen(false)}
        width="min(960px, 96vw)"
        destroyOnHidden
      >
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          {activeWhForProds?.is_group ? (
            <Alert
              type="info"
              showIcon
              message="Warehouse Group Rollup View"
              description="This view aggregates stock across all child Sub-Warehouses under this group. To assign new products or adjust stock directly, open Products on a specific Sub-Warehouse."
              style={{ borderRadius: 12 }}
            />
          ) : (
            <Card size="small" style={{ borderRadius: 12, border: `1px solid ${adminTheme.border}` }}>
              <Text strong style={{ fontSize: 12.5, display: 'block', marginBottom: 10 }}>
                + Assign / Add Product into {activeWhForProds?.name}
              </Text>
              <Form form={assignForm} layout="vertical" onFinish={handleAssignProduct}>
                <Row gutter={[10, 8]} align="bottom">
                  <Col xs={24} md={10}>
                    <Form.Item
                      name="product_id"
                      label="Product"
                      rules={[{ required: true, message: 'Select a product' }]}
                      style={{ marginBottom: 0 }}
                    >
                      <Select
                        showSearch
                        optionFilterProp="label"
                        placeholder="Search product by code or name..."
                        options={availableProducts.map((p) => ({
                          value: p.id,
                          label: `${p.code || ''} — ${p.name}${p.is_assigned ? ` (In WH: ${Number(p.warehouse_qty || 0)})` : ''}`,
                        }))}
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={8} md={4}>
                    <Form.Item name="quantity" label="Quantity" style={{ marginBottom: 0 }}>
                      <InputNumber style={{ width: '100%' }} step={1} />
                    </Form.Item>
                  </Col>
                  <Col xs={8} md={3}>
                    <Form.Item name="rack" label="Rack / Bin" style={{ marginBottom: 0 }}>
                      <Input placeholder="A-01" />
                    </Form.Item>
                  </Col>
                  <Col xs={8} md={3}>
                    <Form.Item name="qty_alert" label="Alert Qty" style={{ marginBottom: 0 }}>
                      <InputNumber min={0} style={{ width: '100%' }} />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={4}>
                    <Button type="primary" htmlType="submit" loading={assigningProd} block icon={<PlusOutlined />} style={{ borderRadius: 8 }}>
                      Assign
                    </Button>
                  </Col>
                </Row>
              </Form>
            </Card>
          )}

          {/* Product Search & Low Stock Filter */}
          <Flex justify="space-between" align="center" gap={10} wrap="wrap">
            <Input
              prefix={<SearchOutlined />}
              placeholder="Search products in this warehouse by name, code, rack..."
              value={prodSearch}
              onChange={(e) => {
                setProdSearch(e.target.value);
                loadWarehouseProducts(activeWhForProds, e.target.value, lowStockOnly);
              }}
              allowClear
              style={{ maxWidth: 340, borderRadius: 8 }}
            />
            <Checkbox
              checked={lowStockOnly}
              onChange={(e) => {
                setLowStockOnly(e.target.checked);
                loadWarehouseProducts(activeWhForProds, prodSearch, e.target.checked);
              }}
            >
              Show Low Stock Only
            </Checkbox>
          </Flex>

          <Table
            dataSource={whProducts}
            rowKey={(r) => `${r.warehouse_id}-${r.product_id}`}
            loading={loadingWhProds}
            size="small"
            onRow={buildDetailRowProps((r) =>
              setProductDetailTarget({
                id: r.product_id,
                name: r.product_name,
                code: r.product_code,
                category_name: r.category_name,
                cost: r.avg_cost || 0,
                price: r.price || 0,
                quantity: r.quantity || 0,
              })
            )}
            pagination={{ pageSize: 15, showSizeChanger: true }}
            scroll={{ x: 'max-content' }}
            columns={[
              {
                title: 'Product',
                key: 'product',
                render: (_, r) => (
                  <div>
                    <Text strong style={{ fontSize: 12.5 }}>{r.product_name}</Text>
                    <div style={{ fontSize: 11, color: adminTheme.subtext }}>
                      <code>{r.product_code}</code> {r.category_name ? `• ${r.category_name}` : ''}
                    </div>
                  </div>
                ),
              },
              ...(activeWhForProds?.is_group
                ? [{
                    title: 'Sub-Warehouse',
                    key: 'sub_wh',
                    render: (_, r) => (
                      <Tag color="blue" style={{ borderRadius: 6, margin: 0 }}>
                        {r.warehouse_name} ({r.warehouse_code})
                      </Tag>
                    ),
                  }]
                : []),
              {
                title: 'Rack / Bin',
                dataIndex: 'rack',
                key: 'rack',
                render: (val) => val ? <Tag style={{ borderRadius: 5 }}>{val}</Tag> : <Text type="secondary">-</Text>,
              },
              {
                title: 'Quantity',
                dataIndex: 'quantity',
                key: 'quantity',
                align: 'right',
                render: (qty, r) => (
                  <Tag color={r.is_low_stock ? 'error' : Number(qty) > 0 ? 'success' : 'default'} style={{ fontWeight: 700, borderRadius: 6, margin: 0 }}>
                    {Number(qty || 0).toLocaleString()}
                  </Tag>
                ),
              },
              {
                title: 'Alert Qty',
                dataIndex: 'qty_alert',
                key: 'qty_alert',
                align: 'right',
                render: (v) => (v !== null && v !== undefined ? Number(v) : '-'),
              },
              {
                title: 'Avg Cost',
                dataIndex: 'avg_cost',
                key: 'avg_cost',
                align: 'right',
                render: (v) => `$${Number(v || 0).toFixed(2)}`,
              },
              {
                title: 'Actions',
                key: 'ops',
                width: 110,
                render: (_, r) => (
                  <Space size={4}>
                    <Button size="small" icon={<EditOutlined />} onClick={() => openEditStockModal(r)} />
                    <Popconfirm
                      title="Remove this product from warehouse?"
                      onConfirm={() => handleRemoveProductFromWarehouse(r)}
                      okButtonProps={{ danger: true }}
                    >
                      <Button size="small" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                  </Space>
                ),
              },
            ]}
          />
        </Space>
      </Drawer>

      {/* Edit Warehouse Product Stock Modal */}
      <Modal
        title={`Update Stock: ${editingStockItem?.product_name || ''}`}
        open={Boolean(editingStockItem)}
        onOk={handleSaveStockEdit}
        onCancel={() => setEditingStockItem(null)}
        confirmLoading={savingStockEdit}
        okText="Save Stock"
        width={420}
        destroyOnHidden
      >
        <Form form={editStockForm} layout="vertical" style={{ marginTop: 12 }}>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="quantity" label="Quantity in Warehouse" rules={[{ required: true }]}>
                <InputNumber style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="qty_alert" label="Low-Stock Alert Qty">
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="rack" label="Rack / Bin Location">
                <Input placeholder="e.g. Rack B-04" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="avg_cost" label="Average Cost ($)">
                <InputNumber min={0} step={0.1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      {/* ===================================================================== */}
      {/* DRAWER 2: PER-USER WAREHOUSE ACCESS & PERMISSIONS                     */}
      {/* ===================================================================== */}
      <Drawer
        title={
          <Flex align="center" justify="space-between" wrap="wrap" gap={10} style={{ width: '100%', paddingRight: 16 }}>
            <Flex align="center" gap={10}>
              <SafetyCertificateOutlined style={{ color: '#8b5cf6', fontSize: 19 }} />
              <div>
                <Text strong style={{ fontSize: 15, color: adminTheme.text }}>
                  User Warehouse Access: {activeWhForUsers?.name} ({activeWhForUsers?.code})
                </Text>
                <Text style={{ fontSize: 11.5, color: adminTheme.subtext, display: 'block' }}>
                  Select which staff users can manage stock, transfers, and adjustments for this {activeWhForUsers?.is_group ? 'Warehouse Group' : 'Sub-Warehouse'}
                </Text>
              </div>
            </Flex>
            <Button
              type="primary"
              icon={<SaveOutlined />}
              loading={savingWhUsers}
              onClick={handleSaveWarehouseUsers}
              style={{ borderRadius: 8, fontWeight: 700, background: '#16a34a', borderColor: '#16a34a' }}
            >
              Save User Access
            </Button>
          </Flex>
        }
        open={userDrawerOpen}
        onClose={() => setUserDrawerOpen(false)}
        width="min(860px, 96vw)"
        destroyOnHidden
      >
        <Space direction="vertical" size={14} style={{ width: '100%' }}>
          <Alert
            type="info"
            showIcon
            style={{ borderRadius: 12 }}
            message={
              activeWhForUsers?.is_group
                ? 'Warehouse Group Permission Inheritance'
                : 'Sub-Warehouse Scoped Permission'
            }
            description={
              activeWhForUsers?.is_group
                ? 'Users assigned to this Warehouse Group automatically receive access to ALL child Sub-Warehouses inside it. Owner & Super Admin always have full access.'
                : 'Assigning a user here grants access specifically to this Sub-Warehouse. Users assigned to its parent Warehouse Group automatically inherit access as well.'
            }
          />

          <Input
            prefix={<SearchOutlined />}
            placeholder="Search staff by name, username, or role..."
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            allowClear
            style={{ maxWidth: 340, borderRadius: 8 }}
          />

          <Table
            dataSource={filteredWhUsers}
            rowKey="user_id"
            loading={loadingWhUsers}
            size="small"
            pagination={{ pageSize: 15 }}
            scroll={{ x: 'max-content' }}
            columns={[
              {
                title: 'Access',
                key: 'assigned',
                width: 90,
                align: 'center',
                render: (_, u) =>
                  u.is_root ? (
                    <Tooltip title="Owner / Super Admin has permanent full access">
                      <Checkbox checked disabled />
                    </Tooltip>
                  ) : (
                    <Checkbox
                      checked={Boolean(u.assigned)}
                      onChange={(e) => toggleUserField(u.user_id, 'assigned', e.target.checked)}
                    />
                  ),
              },
              {
                title: 'User & Role',
                key: 'user',
                render: (_, u) => (
                  <div>
                    <Flex align="center" gap={6} wrap="wrap">
                      <Text strong style={{ fontSize: 12.5 }}>{u.name}</Text>
                      <Tag color={u.is_root ? 'gold' : 'blue'} style={{ borderRadius: 5, margin: 0, fontSize: 10 }}>
                        {(u.role || 'staff').toUpperCase()}
                      </Tag>
                      {u.inherited_from_group && !u.is_root && (
                        <Tag color="geekblue" style={{ borderRadius: 5, margin: 0, fontSize: 10 }}>
                          Inherited via Group
                        </Tag>
                      )}
                    </Flex>
                    <Text style={{ fontSize: 11, color: adminTheme.subtext }}>
                      @{u.username} {u.email ? `• ${u.email}` : ''}
                    </Text>
                  </div>
                ),
              },
              {
                title: 'Manage Stock',
                key: 'can_manage',
                align: 'center',
                render: (_, u) => (
                  <Checkbox
                    checked={Boolean(u.can_manage)}
                    disabled={u.is_root || !u.assigned}
                    onChange={(e) => toggleUserField(u.user_id, 'can_manage', e.target.checked)}
                  />
                ),
              },
              {
                title: 'Transfers',
                key: 'can_transfer',
                align: 'center',
                render: (_, u) => (
                  <Checkbox
                    checked={Boolean(u.can_transfer)}
                    disabled={u.is_root || !u.assigned}
                    onChange={(e) => toggleUserField(u.user_id, 'can_transfer', e.target.checked)}
                  />
                ),
              },
              {
                title: 'Adjustments',
                key: 'can_adjust',
                align: 'center',
                render: (_, u) => (
                  <Checkbox
                    checked={Boolean(u.can_adjust)}
                    disabled={u.is_root || !u.assigned}
                    onChange={(e) => toggleUserField(u.user_id, 'can_adjust', e.target.checked)}
                  />
                ),
              },
              {
                title: 'Default WH',
                key: 'is_default',
                align: 'center',
                render: (_, u) => (
                  <Checkbox
                    checked={Boolean(u.is_default)}
                    disabled={u.is_root || !u.assigned}
                    onChange={(e) => toggleUserField(u.user_id, 'is_default', e.target.checked)}
                  />
                ),
              },
            ]}
          />
        </Space>
      </Drawer>

      {/* Product View Detail Popup when clicking any product row in a warehouse */}
      <ProductDetailModal
        open={Boolean(productDetailTarget)}
        productId={productDetailTarget?.id}
        initialProduct={productDetailTarget}
        onClose={() => setProductDetailTarget(null)}
      />
    </Space>
  );
};

export default AdminWarehousesManager;
