import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Modal,
  Button,
  Tag,
  Input,
  Badge,
  Tooltip,
  Select,
  Form,
  InputNumber,
  Radio,
  Checkbox,
  Dropdown,
  message,
  Empty,
  Spin,
} from 'antd';
import {
  CoffeeOutlined,
  PlusOutlined,
  SwapOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  UserOutlined,
  SearchOutlined,
  ReloadOutlined,
  CloseCircleOutlined,
  ClearOutlined,
  AppstoreOutlined,
  TeamOutlined,
  ShoppingCartOutlined,
  CreditCardOutlined,
  MoreOutlined,
  CalendarOutlined,
  QrcodeOutlined,
  ExportOutlined,
  ShoppingOutlined,
} from '@ant-design/icons';
import axios from 'axios';
import { PosTableQrModal, PosAllTablesQrModal } from './PosTableQrModal';
import { buildTableEmenuUrl } from '../utils/tableQrUtils';

const { Option } = Select;

const formatUSD = (val) =>
  Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatElapsedTime = (startDate) => {
  if (!startDate) return '';
  const diffMs = Date.now() - new Date(startDate).getTime();
  if (diffMs < 0 || Number.isNaN(diffMs)) return 'Just now';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours < 24) return `${hours}h ${remMins}m`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return `${days}d ${remHours}h`;
};

export default function PosFloorPlanBoard({
  embedded = false,
  visible = true,
  onClose = null,
  tables: propTables = null,
  floors: propFloors = null,
  loading: propLoading = false,
  onTablesChanged = null,
  currentTable,
  currentTableId,
  activeSubBillId,
  onSelectTable,
  onLoadTableOrder,
  onCheckoutTable,
  onStartNewSubBill,
  onSwitchToMenu = null,
  activeBillerColor = '#2F6FED',
  khrExchangeRate = 4100,
  posProfile = null,
  activeBillerSlug = '',
  activeBillerName = '',
  onStoreEmenuEnabled = null,
  t = (k, d) => d,
  isPhone = false,
  isTablet = false,
  bottomClearancePx = 0,
}) {
  const primaryColor = activeBillerColor || '#2F6FED';

  const [internalLoading, setInternalLoading] = useState(false);
  const [internalTables, setInternalTables] = useState([]);
  const [internalFloors, setInternalFloors] = useState([]);
  const [activeFloor, setActiveFloor] = useState('all');
  const [activeSpaceType, setActiveSpaceType] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'available' | 'occupied' | 'booked' | 'shared'
  const [searchTerm, setSearchTerm] = useState('');

  // Sub-Modals State
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [addForm] = Form.useForm();
  const [submittingAdd, setSubmittingAdd] = useState(false);

  const [transferModalVisible, setTransferModalVisible] = useState(false);
  const [sourceTable, setSourceTable] = useState(null);
  const [selectedSubBillId, setSelectedSubBillId] = useState('all');
  const [targetTableId, setTargetTableId] = useState(null);
  const [mergeMode, setMergeMode] = useState('separate');
  const [moveChairs, setMoveChairs] = useState(false);
  const [moveChairsCount, setMoveChairsCount] = useState(1);
  const [transferring, setTransferring] = useState(false);

  const [chairModalVisible, setChairModalVisible] = useState(false);
  const [selectedChairTable, setSelectedChairTable] = useState(null);
  const [chairAction, setChairAction] = useState('borrow');
  const [chairCount, setChairCount] = useState(1);
  const [donorTableId, setDonorTableId] = useState(null);
  const [chairNote, setChairNote] = useState('');
  const [submittingChairs, setSubmittingChairs] = useState(false);

  const [sharedModalVisible, setSharedModalVisible] = useState(false);
  const [selectedSharedTableId, setSelectedSharedTableId] = useState(null);
  const [newGroupNameInput, setNewGroupNameInput] = useState('');
  const [isAddingNewGroup, setIsAddingNewGroup] = useState(false);

  const [qrModalTable, setQrModalTable] = useState(null);
  const [allQrsModalVisible, setAllQrsModalVisible] = useState(false);
  const [enablingStoreEmenu, setEnablingStoreEmenu] = useState(false);

  const allowTable = posProfile ? Boolean(posProfile.hasTable) : true;
  const allowRoom = posProfile ? Boolean(posProfile.hasRoom) : true;
  const showTypeTabs = allowTable && allowRoom;
  const effectiveSpaceType = allowRoom && !allowTable ? 'room' : allowTable && !allowRoom ? 'table' : activeSpaceType;
  const effectiveSlug = activeBillerSlug || posProfile?.billerSlug || '';
  const effectiveStoreName = activeBillerName || posProfile?.billerName || 'Aura eMenu';
  const effectiveBillerId = posProfile?.billerId || null;
  const isBranchEmenuOn = posProfile ? Boolean(posProfile.branchEmenuAllowed !== false) : true;
  const allowEmenu = Boolean(effectiveSlug) && (posProfile ? posProfile.globalFlags?.globalHasEmenu !== false : true);

  const handleEnableCurrentStoreEmenu = async () => {
    if (!effectiveBillerId) return;
    setEnablingStoreEmenu(true);
    try {
      const res = await axios.patch(`/api/shops/${effectiveBillerId}/emenu`, { emenu_enabled: true });
      if (res.data?.success !== false) {
        message.success(`eMenu enabled for ${effectiveStoreName}!`);
        if (onStoreEmenuEnabled) onStoreEmenuEnabled(effectiveBillerId);
      } else {
        message.error(res.data?.message || 'Unable to enable eMenu for this store');
      }
    } catch (err) {
      message.error(err?.response?.data?.message || 'Admin/Owner permission required to enable eMenu');
    } finally {
      setEnablingStoreEmenu(false);
    }
  };

  const fetchBoardData = useCallback(async () => {
    setInternalLoading(true);
    try {
      const res = await axios.get('/api/admin/pos/tables');
      if (res.data?.success) {
        setInternalTables(res.data.tables || []);
        setInternalFloors(res.data.floors || []);
      }
      if (onTablesChanged) {
        onTablesChanged();
      }
    } catch (err) {
      console.error('[POS] Failed to fetch tables:', err);
      message.error(t('failed_fetch_tables', 'Failed to load restaurant floor plan'));
    } finally {
      setInternalLoading(false);
    }
  }, [onTablesChanged, t]);

  useEffect(() => {
    if (!visible) return undefined;
    let active = true;
    axios
      .get('/api/admin/pos/tables')
      .then((res) => {
        if (!active || !res.data?.success) return;
        setInternalTables(res.data.tables || []);
        setInternalFloors(res.data.floors || []);
      })
      .catch((err) => {
        if (active) console.error('[POS] Failed to fetch tables:', err);
      });
    return () => {
      active = false;
    };
  }, [visible]);

  const tables = internalTables.length > 0 || !propTables ? internalTables : propTables;
  const floors = internalFloors.length > 0 || !propFloors ? internalFloors : propFloors;
  const loading = internalLoading || propLoading;

  const selectedSharedTable = useMemo(
    () => (selectedSharedTableId ? tables.find((x) => x.id === selectedSharedTableId) || null : null),
    [tables, selectedSharedTableId]
  );

  // Scope tables by branch POS capability (Dining Tables vs Rooms)
  const capabilityTables = useMemo(() => {
    return (tables || []).filter((tItem) => {
      const isRoomItem = tItem.type === 'room' || tItem.type === 'bungalow' || tItem.type === 'vip';
      if (!allowRoom && isRoomItem) return false;
      if (!allowTable && !isRoomItem) return false;
      return true;
    });
  }, [tables, allowRoom, allowTable]);

  // Scoped type tables (for consistent summary chip counts)
  const typeScopedTables = useMemo(() => {
    return capabilityTables.filter((tItem) => {
      const isRoomItem = tItem.type === 'room' || tItem.type === 'bungalow' || tItem.type === 'vip';
      return (
        effectiveSpaceType === 'all' ||
        (effectiveSpaceType === 'room' && isRoomItem) ||
        (effectiveSpaceType === 'table' && !isRoomItem)
      );
    });
  }, [capabilityTables, effectiveSpaceType]);

  // Accurate counts matching the visible floor & capability tabs
  const counts = useMemo(() => {
    const base = typeScopedTables;
    return {
      total: base.length,
      available: base.filter((tItem) => !tItem.is_occupied && !tItem.is_booked).length,
      occupied: base.filter((tItem) => tItem.is_occupied).length,
      booked: base.filter((tItem) => Boolean(tItem.is_booked) && !tItem.is_occupied).length,
      shared: base.filter((tItem) => tItem.is_shared).length,
    };
  }, [typeScopedTables]);

  // Filtered table grid
  const filteredTables = useMemo(() => {
    return typeScopedTables.filter((tItem) => {
      const isBookedOnly = Boolean(tItem.is_booked) && !tItem.is_occupied;
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'available' && !tItem.is_occupied && !tItem.is_booked) ||
        (statusFilter === 'occupied' && tItem.is_occupied) ||
        (statusFilter === 'booked' && isBookedOnly) ||
        (statusFilter === 'shared' && tItem.is_shared);

      const matchesFloor =
        activeFloor === 'all' ||
        String(tItem.floor) === String(activeFloor) ||
        String(tItem.floor_name).toLowerCase() === String(activeFloor).toLowerCase();

      const q = searchTerm.trim().toLowerCase();
      const matchesSearch =
        !q ||
        tItem.name.toLowerCase().includes(q) ||
        (tItem.floor_name && tItem.floor_name.toLowerCase().includes(q)) ||
        (tItem.bill_customer && tItem.bill_customer.toLowerCase().includes(q)) ||
        (tItem.bills &&
          tItem.bills.some(
            (b) =>
              b.sub_bill_name?.toLowerCase().includes(q) ||
              b.customer?.toLowerCase().includes(q) ||
              b.items?.some((it) => it.product_name?.toLowerCase().includes(q))
          ));

      return matchesStatus && matchesFloor && matchesSearch;
    });
  }, [typeScopedTables, statusFilter, activeFloor, searchTerm]);

  const finishInteraction = () => {
    if (onClose) onClose();
    else if (onSwitchToMenu) onSwitchToMenu();
  };

  // Single-click table handler:
  // - Available/Booked -> Bind table to cart & jump straight to Menu
  // - Occupied with 1 bill -> Load order directly into Cart (NO extra stacked popup!)
  // - Occupied with 2+ bills -> Show clean Shared Groups Picker
  const handleCardPrimaryAction = (tbl) => {
    if (tbl.is_occupied && tbl.bills && tbl.bills.length > 1) {
      setSelectedSharedTableId(tbl.id);
      setIsAddingNewGroup(false);
      setSharedModalVisible(true);
      return;
    }

    if (tbl.is_occupied && tbl.bills && tbl.bills.length === 1) {
      if (onLoadTableOrder) {
        onLoadTableOrder(tbl, tbl.bills[0]);
      } else {
        onSelectTable(tbl, tbl.bills[0]);
      }
      finishInteraction();
      return;
    }

    onSelectTable(tbl);
    finishInteraction();
  };

  const handleQuickPayCard = (e, tbl) => {
    e.stopPropagation();
    if (tbl.is_occupied && tbl.bills && tbl.bills.length > 1) {
      setSelectedSharedTableId(tbl.id);
      setIsAddingNewGroup(false);
      setSharedModalVisible(true);
      return;
    }
    const targetBill = tbl.bills?.[0] || null;
    if (onCheckoutTable) {
      onCheckoutTable(tbl, targetBill);
      if (onClose) onClose();
    } else if (onLoadTableOrder) {
      onLoadTableOrder(tbl, targetBill);
      finishInteraction();
    }
  };

  const openSharedGroupsModal = (tbl, startAdding = false) => {
    setSelectedSharedTableId(tbl.id);
    setIsAddingNewGroup(startAdding);
    setNewGroupNameInput('');
    setSharedModalVisible(true);
  };

  const handleOpenSubBillInCart = (tbl, subBill) => {
    if (onLoadTableOrder) {
      onLoadTableOrder(tbl, subBill);
    } else {
      onSelectTable(tbl, subBill);
    }
    setSharedModalVisible(false);
    finishInteraction();
  };

  const handlePaySubBill = (tbl, subBill) => {
    setSharedModalVisible(false);
    if (onCheckoutTable) {
      onCheckoutTable(tbl, subBill);
      if (onClose) onClose();
    } else if (onLoadTableOrder) {
      onLoadTableOrder(tbl, subBill);
      finishInteraction();
    }
  };

  const handleAddNewGroupToTable = (tbl) => {
    const existingCount = tbl.bills?.length || 1;
    const nextGroupLetter = String.fromCharCode(65 + existingCount);
    const groupName = newGroupNameInput.trim() || `Group ${nextGroupLetter}`;

    if (onStartNewSubBill) {
      onStartNewSubBill(tbl, groupName);
    } else {
      onSelectTable(tbl, { sub_bill_name: groupName, id: null });
    }
    setNewGroupNameInput('');
    setIsAddingNewGroup(false);
    setSharedModalVisible(false);
    finishInteraction();
  };

  // Chair Modal
  const openChairModal = (tbl) => {
    setSelectedChairTable(tbl);
    setChairAction('borrow');
    setChairCount(1);
    setDonorTableId(null);
    setChairNote('');
    setChairModalVisible(true);
  };

  const handleConfirmChairAdjust = async () => {
    if (!selectedChairTable) return;
    setSubmittingChairs(true);
    try {
      const res = await axios.post(`/api/admin/pos/tables/${selectedChairTable.id}/adjust-chairs`, {
        action: chairAction,
        count: chairCount,
        donor_table_id: donorTableId,
        note: chairNote,
      });
      if (res.data?.success) {
        message.success(res.data.message || 'Seats updated successfully');
        setChairModalVisible(false);
        fetchBoardData();
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to adjust chairs');
    } finally {
      setSubmittingChairs(false);
    }
  };

  // Transfer Modal
  const openTransferModal = (tbl, specificBillId = 'all') => {
    setSourceTable(tbl);
    setSelectedSubBillId(specificBillId);
    setTargetTableId(null);
    setMergeMode('separate');
    setMoveChairs(false);
    setMoveChairsCount(tbl.borrowed_chairs > 0 ? tbl.borrowed_chairs : 1);
    setTransferModalVisible(true);
  };

  const selectedTargetTable = tables.find((item) => item.id === targetTableId);

  const handleConfirmTransfer = async () => {
    if (!sourceTable || !targetTableId) {
      message.warning('Please select destination table');
      return;
    }
    setTransferring(true);
    try {
      const payload = {
        from_table_id: sourceTable.id,
        to_table_id: targetTableId,
        bill_id: selectedSubBillId !== 'all' ? selectedSubBillId : null,
        merge_mode: selectedTargetTable?.is_occupied ? mergeMode : 'move',
        move_chairs: moveChairs,
        chairs_count: moveChairs ? moveChairsCount : 0,
      };
      const res = await axios.post('/api/admin/pos/tables/transfer', payload);
      if (res.data?.success) {
        message.success(res.data.message || 'Table transferred successfully');
        setTransferModalVisible(false);
        if (sharedModalVisible) setSharedModalVisible(false);
        fetchBoardData();
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to transfer table');
    } finally {
      setTransferring(false);
    }
  };

  const handleReleaseTable = async (tbl) => {
    Modal.confirm({
      title: `Release "${tbl.name}"?`,
      content: tbl.bill_items_count > 0
        ? `This will clear the open bill ($${formatUSD(tbl.bill_total)}) on ${tbl.name} and mark it Available.`
        : `Mark ${tbl.name} as Available?`,
      okText: 'Yes, Release Table',
      okType: 'danger',
      cancelText: 'Cancel',
      onOk: async () => {
        try {
          const res = await axios.post(`/api/admin/pos/tables/${tbl.id}/release`);
          if (res.data?.success) {
            message.success(`Table "${tbl.name}" released`);
            if (sharedModalVisible) setSharedModalVisible(false);
            if (currentTableId === tbl.id && onSelectTable) {
              onSelectTable({ id: null, name: 'Takeaway / Walk-in' });
            }
            fetchBoardData();
          }
        } catch (err) {
          message.error(err.response?.data?.message || 'Failed to release table');
        }
      },
    });
  };

  const handleBookSpace = async (tbl) => {
    try {
      const res = await axios.post(`/api/admin/pos/tables/${tbl.id}/booking`, { booking_note: 'booked' });
      if (res.data?.success) {
        message.success(`"${tbl.name}" marked as Booked`);
        fetchBoardData();
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to reserve space');
    }
  };

  const handleCancelBooking = async (tbl) => {
    try {
      const res = await axios.post(`/api/admin/pos/tables/${tbl.id}/cancel-booking`);
      if (res.data?.success) {
        message.success(`Reservation cleared for "${tbl.name}"`);
        fetchBoardData();
      }
    } catch {
      message.error('Failed to cancel reservation');
    }
  };

  const handleCreateNewTable = async (values) => {
    setSubmittingAdd(true);
    try {
      const res = await axios.post('/api/admin/pos/tables', values);
      if (res.data?.success) {
        message.success(`"${values.name}" created successfully`);
        setAddModalVisible(false);
        addForm.resetFields();
        fetchBoardData();
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to add table');
    } finally {
      setSubmittingAdd(false);
    }
  };

  const filterChips = [
    { key: 'all', label: 'All', count: counts.total, color: primaryColor, bg: '#eff6ff', border: '#bfdbfe' },
    { key: 'available', label: 'Available', count: counts.available, color: '#059669', bg: '#ecfdf5', border: '#a7f3d0' },
    { key: 'occupied', label: 'Occupied', count: counts.occupied, color: '#dc2626', bg: '#fef2f2', border: '#fecaca' },
    ...(counts.shared > 0
      ? [{ key: 'shared', label: 'Shared', count: counts.shared, color: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe' }]
      : []),
    ...(counts.booked > 0
      ? [{ key: 'booked', label: 'Booked', count: counts.booked, color: '#b45309', bg: '#fffbeb', border: '#fde68a' }]
      : []),
  ];

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: embedded ? '100%' : 'auto',
        background: '#f8fafc',
        padding: embedded ? (isPhone ? '10px 10px' : isTablet ? '12px 14px' : '14px 16px') : 0,
        overflow: 'hidden',
      }}
    >
      {/* Top Action Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: isPhone ? 8 : 12,
          flexWrap: 'wrap',
          marginBottom: isPhone ? 8 : 12,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: isPhone ? 8 : 10, minWidth: 0 }}>
          <div
            style={{
              width: isPhone ? 32 : 38,
              height: isPhone ? 32 : 38,
              borderRadius: 10,
              background: `${primaryColor}15`,
              border: `1px solid ${primaryColor}30`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: primaryColor,
              fontSize: isPhone ? 15 : 18,
              flexShrink: 0,
            }}
          >
            <CoffeeOutlined />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 'clamp(14px, 1.3vw, 16px)', fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>
              {t('restaurant_floor_plan', 'Floor Plan & Table Service')}
            </div>
            {!isPhone && (
              <div style={{ fontSize: 'clamp(11px, 0.9vw, 12px)', color: '#64748b' }}>
                Tap an empty table to seat & order, or tap an occupied table to edit or pay
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: isPhone ? 6 : 8, flexWrap: 'wrap', width: isPhone ? '100%' : 'auto' }}>
          <Input
            placeholder="Search table, guest..."
            prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            allowClear
            size={isPhone ? 'middle' : 'middle'}
            style={{
              width: isPhone ? '100%' : 'clamp(160px, 18vw, 220px)',
              flex: isPhone ? '1 1 100%' : '0 0 auto',
              borderRadius: 8,
            }}
          />
          <Button
            icon={<ReloadOutlined />}
            onClick={fetchBoardData}
            loading={loading}
            size={isPhone ? 'small' : 'middle'}
            style={{ borderRadius: 8, fontWeight: 600 }}
          >
            Refresh
          </Button>
          <Button
            icon={<ClearOutlined />}
            onClick={() => {
              onSelectTable({ id: null, name: 'Takeaway / Walk-in' });
              finishInteraction();
            }}
            size={isPhone ? 'small' : 'middle'}
            style={{ borderRadius: 8, fontWeight: 600 }}
          >
            Walk-in
          </Button>
          {allowEmenu && (
            <>
              <Tooltip title="Show & Print Takeaway / Counter Pickup eMenu QR">
                <Button
                  icon={<ShoppingOutlined />}
                  onClick={() =>
                    setQrModalTable({
                      id: 'takeaway-counter',
                      name: 'Takeaway / Pickup',
                      floor_name: 'Counter Self-Order',
                      type: 'takeaway',
                      isTakeaway: true,
                    })
                  }
                  size={isPhone ? 'small' : 'middle'}
                  style={{
                    borderRadius: 8,
                    fontWeight: 700,
                    color: '#c2410c',
                    borderColor: '#fdba74',
                    background: '#fff7ed',
                  }}
                >
                  {isPhone ? 'Takeaway QR' : 'Takeaway QR'}
                </Button>
              </Tooltip>
              <Tooltip title="View & Print eMenu QR Codes for All Tables">
                <Button
                  icon={<QrcodeOutlined />}
                  onClick={() => setAllQrsModalVisible(true)}
                  size={isPhone ? 'small' : 'middle'}
                  style={{
                    borderRadius: 8,
                    fontWeight: 700,
                    color: '#047857',
                    borderColor: '#6ee7b7',
                    background: '#ecfdf5',
                  }}
                >
                  {isPhone ? 'All QRs' : 'All Table QRs'}
                </Button>
              </Tooltip>
            </>
          )}
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setAddModalVisible(true)}
            size={isPhone ? 'small' : 'middle'}
            style={{
              borderRadius: 8,
              background: primaryColor,
              borderColor: primaryColor,
              fontWeight: 700,
            }}
          >
            {isPhone ? 'Add' : 'Add Table'}
          </Button>
        </div>
      </div>

      {/* Filter Bar: Interactive Status Chips + Space Type + Floor Pills */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: 12,
          padding: isPhone ? '8px 10px' : '10px 14px',
          border: '1px solid #e2e8f0',
          marginBottom: isPhone ? 8 : 12,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          {/* Status Filter Chips */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {filterChips.map((chip) => {
              const active = statusFilter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setStatusFilter(chip.key)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 10px',
                    borderRadius: 20,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: `1.5px solid ${active ? chip.color : '#e2e8f0'}`,
                    background: active ? chip.bg : '#ffffff',
                    color: active ? chip.color : '#475569',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <span>{chip.label}</span>
                  <span
                    style={{
                      padding: '0 6px',
                      borderRadius: 10,
                      fontSize: 11,
                      fontWeight: 800,
                      background: active ? chip.color : '#f1f5f9',
                      color: active ? '#ffffff' : '#475569',
                    }}
                  >
                    {chip.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Space Type Switcher if Both Tables & Rooms Enabled */}
          {showTypeTabs && (
            <Radio.Group
              value={activeSpaceType}
              onChange={(e) => setActiveSpaceType(e.target.value)}
              optionType="button"
              buttonStyle="solid"
              size="small"
            >
              <Radio.Button value="all">All ({capabilityTables.length})</Radio.Button>
              <Radio.Button value="table">
                Tables ({capabilityTables.filter((x) => x.type !== 'room' && x.type !== 'bungalow' && x.type !== 'vip').length})
              </Radio.Button>
              <Radio.Button value="room">
                Rooms ({capabilityTables.filter((x) => x.type === 'room' || x.type === 'bungalow' || x.type === 'vip').length})
              </Radio.Button>
            </Radio.Group>
          )}
        </div>

        {/* Floor Zone Chips */}
        {floors.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', paddingTop: 6, borderTop: '1px solid #f1f5f9' }}>
            <button
              type="button"
              onClick={() => setActiveFloor('all')}
              style={{
                padding: '4px 12px',
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                border: `1px solid ${activeFloor === 'all' ? primaryColor : '#e2e8f0'}`,
                background: activeFloor === 'all' ? primaryColor : '#f8fafc',
                color: activeFloor === 'all' ? '#ffffff' : '#334155',
              }}
            >
              All Floors ({typeScopedTables.length})
            </button>
            {floors.map((f) => {
              const cnt = typeScopedTables.filter(
                (tbl) => String(tbl.floor) === String(f.id) || tbl.floor_name === f.name
              ).length;
              const isAct = String(activeFloor) === String(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setActiveFloor(String(f.id))}
                  style={{
                    padding: '4px 12px',
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: `1px solid ${isAct ? primaryColor : '#e2e8f0'}`,
                    background: isAct ? primaryColor : '#f8fafc',
                    color: isAct ? '#ffffff' : '#334155',
                  }}
                >
                  {f.name} ({cnt})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Store eMenu OFF notice (keeps table QRs visible while allowing 1-click enable) */}
      {allowEmenu && !isBranchEmenuOn && (
        <div
          style={{
            marginBottom: isPhone ? 8 : 10,
            padding: '8px 12px',
            borderRadius: 10,
            background: '#fffbeb',
            border: '1px solid #fde68a',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexWrap: 'wrap',
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: 12, color: '#92400e', fontWeight: 600 }}>
            ⚠️ eMenu is currently <b>OFF</b> for <b>{effectiveStoreName}</b>. Enable it (or switch store in top bar) so scanned QRs open the live menu.
          </span>
          {effectiveBillerId && (
            <Button
              size="small"
              type="primary"
              loading={enablingStoreEmenu}
              onClick={handleEnableCurrentStoreEmenu}
              style={{ borderRadius: 7, background: '#059669', borderColor: '#059669', fontWeight: 700 }}
            >
              Enable eMenu Now
            </Button>
          )}
        </div>
      )}

      {/* Single Clean Scrollable Table Cards Grid */}
      <div
        style={{
          flex: embedded ? 1 : undefined,
          minHeight: 0,
          maxHeight: embedded ? undefined : 'min(62dvh, 620px)',
          overflowY: 'auto',
          paddingRight: isPhone ? 0 : 4,
          paddingBottom: embedded ? bottomClearancePx : 0,
        }}
      >
        {loading && tables.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 0' }}>
            <Spin size="large" />
            <div style={{ marginTop: 10, color: '#64748b', fontWeight: 600 }}>
              Loading floor plan...
            </div>
          </div>
        ) : filteredTables.length === 0 ? (
          <div style={{ background: '#ffffff', borderRadius: 14, padding: '48px 0', border: '1px dashed #cbd5e1' }}>
            <Empty description={t('no_tables_found', 'No matching tables found')} />
          </div>
        ) : (
          <div className="pos-tables-grid" style={{ paddingBottom: 8 }}>
            {filteredTables.map((tbl) => {
              const isSelected = currentTableId === tbl.id || currentTable === tbl.name;
              const isOccupied = tbl.is_occupied;
              const isShared = tbl.is_shared;
              const isRoom = tbl.type === 'room' || tbl.type === 'bungalow' || tbl.type === 'vip';
              const isBooked = Boolean(tbl.is_booked) && !isOccupied;
              const effectiveSeats = tbl.seats || tbl.effective_seats || 4;
              const borrowedChairs = tbl.borrowed_chairs || 0;
              const roomHourlyPrice = Number(tbl.price || 0);
              const primaryBill = tbl.bills?.[0] || null;
              const firstItems = (primaryBill?.items || tbl.items || [])
                .slice(0, 2)
                .map((it) => `${parseFloat(it.quantity) || 1}x ${it.product_name}`)
                .join(', ');

              const statusColor = isShared
                ? '#7c3aed'
                : isOccupied
                ? '#ef4444'
                : isBooked
                ? '#d97706'
                : '#10b981';

              const moreMenuItems = [
                ...(isOccupied
                  ? [
                      {
                        key: 'groups',
                        icon: <TeamOutlined style={{ color: '#7c3aed' }} />,
                        label: isShared ? `Manage Groups (${tbl.bills?.length})` : 'Add Group (Share Table)',
                        onClick: () => openSharedGroupsModal(tbl, !isShared),
                      },
                      {
                        key: 'transfer',
                        icon: <SwapOutlined style={{ color: '#0284c7' }} />,
                        label: 'Transfer / Merge Table',
                        onClick: () => openTransferModal(tbl),
                      },
                    ]
                  : [
                      isBooked
                        ? {
                            key: 'unbook',
                            icon: <CalendarOutlined style={{ color: '#b45309' }} />,
                            label: 'Cancel Reservation',
                            onClick: () => handleCancelBooking(tbl),
                          }
                        : {
                            key: 'book',
                            icon: <CalendarOutlined style={{ color: '#0284c7' }} />,
                            label: 'Reserve / Book',
                            onClick: () => handleBookSpace(tbl),
                          },
                    ]),
                {
                  key: 'chairs',
                  icon: <UserOutlined style={{ color: '#d97706' }} />,
                  label: `Adjust Chairs (${effectiveSeats} seats)`,
                  onClick: () => openChairModal(tbl),
                },
                ...(allowEmenu
                  ? [
                      {
                        key: 'qr-code',
                        icon: <QrcodeOutlined style={{ color: '#059669' }} />,
                        label: 'Table QR Code (Scan / Print)',
                        onClick: () => setQrModalTable(tbl),
                      },
                      {
                        key: 'emenu',
                        icon: <ExportOutlined style={{ color: '#2563eb' }} />,
                        label: 'Open Table eMenu',
                        onClick: () =>
                          window.open(
                            buildTableEmenuUrl({
                              storeSlug: effectiveSlug,
                              table: tbl,
                              includePos: true,
                            }),
                            '_blank'
                          ),
                      },
                    ]
                  : []),
                ...(isOccupied
                  ? [
                      { type: 'divider' },
                      {
                        key: 'release',
                        icon: <CloseCircleOutlined />,
                        danger: true,
                        label: 'Release / Clear Table',
                        onClick: () => handleReleaseTable(tbl),
                      },
                    ]
                  : []),
              ];

              return (
                <div
                  key={tbl.id}
                  onClick={() => handleCardPrimaryAction(tbl)}
                  style={{
                    background: isSelected ? `${primaryColor}0d` : '#ffffff',
                    borderRadius: 14,
                    padding: '12px 13px',
                    border: isSelected
                      ? `2px solid ${primaryColor}`
                      : `1.5px solid ${isOccupied ? '#fecaca' : isBooked ? '#fde68a' : '#e2e8f0'}`,
                    borderTop: `4px solid ${isSelected ? primaryColor : statusColor}`,
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 10,
                    boxShadow: isSelected
                      ? `0 6px 18px ${primaryColor}25`
                      : '0 2px 6px rgba(15, 23, 42, 0.04)',
                    transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                  }}
                >
                  {/* Card Top: Name + Floor + Status */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 15,
                            fontWeight: 900,
                            color: isSelected ? primaryColor : '#0f172a',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 5,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          <span>{isRoom ? '🛏️' : '🍽️'}</span>
                          <span>{tbl.name}</span>
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, marginTop: 2, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span>{tbl.floor_name || 'Main Floor'}</span>
                          <span>•</span>
                          <span>{effectiveSeats} seats{borrowedChairs !== 0 ? ` (${borrowedChairs > 0 ? '+' : ''}${borrowedChairs})` : ''}</span>
                          {isRoom && roomHourlyPrice > 0 && (
                            <Tag color="cyan" style={{ fontSize: 10, padding: '0 4px', margin: 0 }}>
                              ${formatUSD(roomHourlyPrice)}/hr
                            </Tag>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
                        <Tag
                          color={isShared ? 'purple' : isOccupied ? 'error' : isBooked ? 'gold' : 'success'}
                          style={{ borderRadius: 6, fontWeight: 800, fontSize: 11, margin: 0, padding: '1px 7px' }}
                        >
                          {isShared
                            ? `${tbl.total_bills || tbl.bills?.length} Groups`
                            : isOccupied
                            ? 'Occupied'
                            : isBooked
                            ? 'Booked'
                            : 'Available'}
                        </Tag>
                        {isSelected && (
                          <Tag color="blue" style={{ borderRadius: 6, fontWeight: 800, fontSize: 10, margin: 0 }}>
                            In Cart
                          </Tag>
                        )}
                      </div>
                    </div>

                    {/* Card Middle: Order Details or Available Prompt */}
                    {isOccupied ? (
                      <div
                        style={{
                          marginTop: 10,
                          background: isShared ? '#faf5ff' : '#fef2f2',
                          border: `1px solid ${isShared ? '#e9d5ff' : '#fee2e2'}`,
                          borderRadius: 10,
                          padding: '8px 10px',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                          <span style={{ fontSize: 11.5, fontWeight: 700, color: isShared ? '#6b21a8' : '#991b1b' }}>
                            {tbl.bill_items_count || 0} items
                            {tbl.bill_start_date ? ` • ${formatElapsedTime(tbl.bill_start_date)}` : ''}
                          </span>
                          <span style={{ fontSize: 16, fontWeight: 900, color: isShared ? '#7e22ce' : '#dc2626' }}>
                            ${formatUSD(tbl.bill_total)}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10.5, color: '#64748b', marginTop: 2 }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 130 }}>
                            {tbl.bill_customer || 'General Guest'}
                          </span>
                          <span>៛{Math.round((tbl.bill_total || 0) * khrExchangeRate).toLocaleString()}</span>
                        </div>
                        {firstItems && (
                          <div
                            style={{
                              fontSize: 10.5,
                              color: '#475569',
                              marginTop: 5,
                              paddingTop: 5,
                              borderTop: '1px dashed rgba(148,163,184,0.35)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {firstItems}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div
                        style={{
                          marginTop: 10,
                          background: isBooked ? '#fffbeb' : '#f0fdf4',
                          border: `1px solid ${isBooked ? '#fde68a' : '#dcfce7'}`,
                          borderRadius: 10,
                          padding: '10px 8px',
                          textAlign: 'center',
                          fontSize: 12,
                          fontWeight: 700,
                          color: isBooked ? '#b45309' : '#15803d',
                        }}
                      >
                        {isBooked ? 'Reserved • Tap to Check-In' : isRoom ? 'Ready • Tap to Check-In' : 'Ready • Tap to Order'}
                      </div>
                    )}
                  </div>

                  {/* Card Footer: 1-Click Direct Actions + Clean Overflow Menu */}
                  <div
                    style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {isOccupied ? (
                      <>
                        <Button
                          size="small"
                          type="default"
                          icon={<ShoppingCartOutlined />}
                          onClick={() => handleCardPrimaryAction(tbl)}
                          style={{
                            flex: 1,
                            borderRadius: 8,
                            fontWeight: 700,
                            fontSize: 11.5,
                            height: 30,
                          }}
                        >
                          {isShared ? `Groups (${tbl.bills?.length})` : 'Open Cart'}
                        </Button>
                        <Button
                          size="small"
                          type="primary"
                          icon={<CreditCardOutlined />}
                          onClick={(e) => handleQuickPayCard(e, tbl)}
                          style={{
                            flex: 1,
                            borderRadius: 8,
                            fontWeight: 800,
                            fontSize: 11.5,
                            height: 30,
                            background: '#059669',
                            borderColor: '#059669',
                          }}
                        >
                          {isShared ? 'Pay Split' : 'Pay'}
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="small"
                        type="primary"
                        onClick={() => handleCardPrimaryAction(tbl)}
                        style={{
                          flex: 1,
                          borderRadius: 8,
                          fontWeight: 700,
                          fontSize: 12,
                          height: 30,
                          background: primaryColor,
                          borderColor: primaryColor,
                        }}
                      >
                        {isBooked || isRoom ? 'Check-In & Order' : 'Select Table'}
                      </Button>
                    )}

                    {allowEmenu && (
                      <Tooltip title={`Show / Print eMenu QR for ${tbl.name}`}>
                        <Button
                          size="small"
                          icon={<QrcodeOutlined />}
                          onClick={() => setQrModalTable(tbl)}
                          style={{
                            borderRadius: 8,
                            height: 30,
                            width: 30,
                            padding: 0,
                            color: '#047857',
                            borderColor: '#a7f3d0',
                            background: '#ecfdf5',
                          }}
                        />
                      </Tooltip>
                    )}

                    <Dropdown menu={{ items: moreMenuItems }} trigger={['click']} placement="bottomRight">
                      <Button
                        size="small"
                        icon={<MoreOutlined />}
                        style={{ borderRadius: 8, height: 30, width: 30, padding: 0 }}
                      />
                    </Dropdown>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* SHARED TABLE & MULTI-GROUP SUB-BILLS DIALOG */}
      {/* ========================================================================= */}
      <Modal
        open={sharedModalVisible}
        onCancel={() => {
          setSharedModalVisible(false);
          setIsAddingNewGroup(false);
        }}
        footer={null}
        width={680}
        destroyOnClose
        centered
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: '#faf5ff',
                color: '#7e22ce',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 17,
              }}
            >
              <TeamOutlined />
            </div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 900, color: '#0f172a' }}>
                {selectedSharedTable?.name} • Dine-In Orders & Groups
              </div>
              <div style={{ fontSize: 12, color: '#64748b' }}>
                {selectedSharedTable?.floor_name || 'Main Area'} • {selectedSharedTable?.seats} Seats ({selectedSharedTable?.bills?.length || 1} Active Groups)
              </div>
            </div>
          </div>
        }
      >
        <div style={{ paddingTop: 6 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              background: '#f8fafc',
              padding: '10px 14px',
              borderRadius: 12,
              border: '1px solid #e2e8f0',
              marginBottom: 14,
            }}
          >
            <div>
              <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>Combined Total: </span>
              <span style={{ fontSize: 16, fontWeight: 900, color: '#0f172a', marginLeft: 4 }}>
                ${formatUSD(selectedSharedTable?.bill_total)}
              </span>
              <span style={{ fontSize: 12, color: '#64748b', marginLeft: 6 }}>
                (៛{Math.round((selectedSharedTable?.bill_total || 0) * khrExchangeRate).toLocaleString()})
              </span>
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <Button
                size="small"
                icon={<SwapOutlined />}
                onClick={() => openTransferModal(selectedSharedTable)}
                style={{ borderRadius: 8, fontWeight: 700, color: '#0284c7' }}
              >
                Transfer Table
              </Button>
              <Button
                size="small"
                icon={<PlusOutlined />}
                type="primary"
                onClick={() => setIsAddingNewGroup(true)}
                style={{ borderRadius: 8, fontWeight: 800, background: '#7e22ce', borderColor: '#7e22ce' }}
              >
                Add New Group
              </Button>
            </div>
          </div>

          {isAddingNewGroup && (
            <div
              style={{
                background: '#faf5ff',
                padding: '12px 14px',
                borderRadius: 12,
                border: '1.5px dashed #c084fc',
                marginBottom: 14,
              }}
            >
              <div style={{ fontSize: 12.5, fontWeight: 800, color: '#6b21a8', marginBottom: 6 }}>
                Seat Another Group on {selectedSharedTable?.name}:
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <Input
                  placeholder={`e.g. Group ${String.fromCharCode(65 + (selectedSharedTable?.bills?.length || 1))}`}
                  value={newGroupNameInput}
                  onChange={(e) => setNewGroupNameInput(e.target.value)}
                  style={{ borderRadius: 8 }}
                  autoFocus
                  onPressEnter={() => handleAddNewGroupToTable(selectedSharedTable)}
                />
                <Button
                  type="primary"
                  onClick={() => handleAddNewGroupToTable(selectedSharedTable)}
                  style={{ borderRadius: 8, fontWeight: 800, background: '#7e22ce', borderColor: '#7e22ce' }}
                >
                  Create & Order
                </Button>
                <Button onClick={() => setIsAddingNewGroup(false)} style={{ borderRadius: 8 }}>
                  Cancel
                </Button>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 360, overflowY: 'auto' }}>
            {selectedSharedTable?.bills && selectedSharedTable.bills.length > 0 ? (
              selectedSharedTable.bills.map((b, idx) => (
                <div
                  key={b.id || idx}
                  style={{
                    background: activeSubBillId === b.id ? '#f0fdf4' : '#ffffff',
                    border: activeSubBillId === b.id ? '2px solid #16a34a' : '1px solid #e2e8f0',
                    borderRadius: 12,
                    padding: '12px 14px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                      <Tag color="purple" style={{ borderRadius: 6, fontWeight: 800, fontSize: 11.5, margin: 0 }}>
                        {b.sub_bill_name || `Group ${String.fromCharCode(65 + idx)}`}
                      </Tag>
                      <span style={{ fontSize: 13, fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap' }}>
                        {b.customer || 'General Guest'}
                      </span>
                      {b.start_date && (
                        <span style={{ fontSize: 11, color: '#64748b', whiteSpace: 'nowrap' }}>
                          {formatElapsedTime(b.start_date)} ago
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <strong style={{ color: '#334155' }}>{b.items?.length || b.count || 0} items:</strong>{' '}
                      {b.items && b.items.length > 0
                        ? b.items.map((it) => `${it.quantity}x ${it.product_name}`).slice(0, 3).join(', ')
                        : 'No items yet'}
                    </div>
                  </div>

                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontSize: 16, fontWeight: 900, color: '#0f172a' }}>
                      ${formatUSD(b.total)}
                    </div>
                    <div style={{ fontSize: 11, color: '#64748b' }}>
                      ៛{Math.round((b.total || 0) * khrExchangeRate).toLocaleString()}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <Tooltip title="Transfer this sub-bill">
                      <Button
                        size="middle"
                        icon={<SwapOutlined />}
                        onClick={() => openTransferModal(selectedSharedTable, b.id)}
                        style={{ borderRadius: 8, color: '#0284c7' }}
                      />
                    </Tooltip>
                    <Button
                      icon={<ShoppingCartOutlined />}
                      onClick={() => handleOpenSubBillInCart(selectedSharedTable, b)}
                      style={{ borderRadius: 8, fontWeight: 700 }}
                    >
                      Cart
                    </Button>
                    <Button
                      type="primary"
                      icon={<CreditCardOutlined />}
                      onClick={() => handlePaySubBill(selectedSharedTable, b)}
                      style={{ borderRadius: 8, fontWeight: 800, background: '#059669', borderColor: '#059669' }}
                    >
                      Pay
                    </Button>
                  </div>
                </div>
              ))
            ) : (
              <div style={{ textAlign: 'center', padding: '18px 0', color: '#64748b' }}>
                No active bills on this table. Click Add New Group or select this table to start ordering.
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* ========================================================================= */}
      {/* DYNAMIC CHAIR ALLOCATION & SEAT MANAGEMENT MODAL */}
      {/* ========================================================================= */}
      <Modal
        open={chairModalVisible}
        onCancel={() => setChairModalVisible(false)}
        footer={null}
        width={520}
        destroyOnClose
        centered
        title={`Move Chairs & Seats • ${selectedChairTable?.name || ''}`}
      >
        <div style={{ paddingTop: 4 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr 1fr',
              gap: 10,
              background: '#f8fafc',
              padding: 12,
              borderRadius: 12,
              border: '1px solid #e2e8f0',
              marginBottom: 14,
              textAlign: 'center',
            }}
          >
            <div>
              <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Base Capacity</div>
              <div style={{ fontSize: 18, fontWeight: 900, color: '#0f172a' }}>{selectedChairTable?.customer_qty || 4}</div>
            </div>
            <div>
              <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Extra / Borrowed</div>
              <div style={{ fontSize: 18, fontWeight: 900, color: '#d97706' }}>
                {(selectedChairTable?.borrowed_chairs || 0) > 0
                  ? `+${selectedChairTable?.borrowed_chairs}`
                  : selectedChairTable?.borrowed_chairs || 0}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11, color: '#16a34a', fontWeight: 700 }}>Effective Seats</div>
              <div style={{ fontSize: 20, fontWeight: 900, color: '#16a34a' }}>{selectedChairTable?.seats || 4}</div>
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <Radio.Group
              value={chairAction}
              onChange={(e) => setChairAction(e.target.value)}
              style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}
            >
              <Radio.Button value="borrow" style={{ textAlign: 'center' }}>Borrow from Table</Radio.Button>
              <Radio.Button value="add" style={{ textAlign: 'center' }}>Add from Storage</Radio.Button>
              <Radio.Button value="return" disabled={!(selectedChairTable?.borrowed_chairs > 0)} style={{ textAlign: 'center' }}>
                Return Chairs
              </Radio.Button>
              <Radio.Button value="reset" style={{ textAlign: 'center' }}>Reset Default</Radio.Button>
            </Radio.Group>
          </div>

          {chairAction === 'borrow' && (
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                Borrow from which table?
              </label>
              <Select
                placeholder="Select donor table..."
                style={{ width: '100%' }}
                size="large"
                value={donorTableId}
                onChange={setDonorTableId}
              >
                {tables
                  .filter((item) => item.id !== selectedChairTable?.id)
                  .map((item) => (
                    <Option key={item.id} value={item.id}>
                      {item.is_occupied ? '🔴' : '🟢'} {item.name} ({item.floor_name}) • {item.seats} seats
                    </Option>
                  ))}
              </Select>
            </div>
          )}

          {chairAction !== 'reset' && (
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Number of Chairs:</label>
              <InputNumber min={1} max={20} value={chairCount} onChange={setChairCount} size="large" style={{ width: '100%' }} />
            </div>
          )}

          <div style={{ marginBottom: 16 }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Notes (Optional):</label>
            <Input placeholder="e.g. Birthday party, baby chair..." value={chairNote} onChange={(e) => setChairNote(e.target.value)} />
          </div>

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <Button onClick={() => setChairModalVisible(false)} size="large">Cancel</Button>
            <Button type="primary" loading={submittingChairs} onClick={handleConfirmChairAdjust} size="large">
              Update Seating
            </Button>
          </div>
        </div>
      </Modal>

      {/* ========================================================================= */}
      {/* TRANSFER / MERGE TABLE MODAL */}
      {/* ========================================================================= */}
      <Modal
        open={transferModalVisible}
        onCancel={() => setTransferModalVisible(false)}
        title={t('transfer_table_order', 'Transfer / Merge Table Order')}
        footer={null}
        destroyOnClose
        centered
        width={540}
      >
        <div style={{ paddingTop: 4 }}>
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 10,
              background: '#fef2f2',
              border: '1px solid #fee2e2',
              fontWeight: 800,
              color: '#991b1b',
              display: 'flex',
              justifyContent: 'space-between',
              marginBottom: 14,
            }}
          >
            <span>From: {sourceTable?.name}</span>
            <span>${formatUSD(sourceTable?.bill_total)} ({sourceTable?.bill_items_count || 0} items)</span>
          </div>

          {sourceTable?.bills && sourceTable.bills.length > 1 && (
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                Group to transfer:
              </label>
              <Select value={selectedSubBillId} onChange={setSelectedSubBillId} size="large" style={{ width: '100%' }}>
                <Option value="all">Transfer Entire Table ({sourceTable.bills.length} Groups)</Option>
                {sourceTable.bills.map((b) => (
                  <Option key={b.id} value={b.id}>
                    {b.sub_bill_name} ({b.customer}) - ${formatUSD(b.total)}
                  </Option>
                ))}
              </Select>
            </div>
          )}

          <div style={{ marginBottom: 14 }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
              Destination Table:
            </label>
            <Select
              placeholder="Choose target table..."
              size="large"
              style={{ width: '100%' }}
              value={targetTableId}
              onChange={setTargetTableId}
            >
              {tables
                .filter((tbl) => tbl.id !== sourceTable?.id)
                .map((tbl) => (
                  <Option key={tbl.id} value={tbl.id}>
                    {tbl.is_occupied ? '🔴' : '🟢'} {tbl.name} ({tbl.floor_name}) • {tbl.seats} Seats (
                    {tbl.is_occupied ? `Occupied: $${formatUSD(tbl.bill_total)}` : 'Available'})
                  </Option>
                ))}
            </Select>
          </div>

          {selectedTargetTable && selectedTargetTable.is_occupied && (
            <div
              style={{
                background: '#faf5ff',
                borderRadius: 12,
                padding: '12px 14px',
                border: '1px solid #d8b4fe',
                marginBottom: 14,
              }}
            >
              <div style={{ fontSize: 12.5, fontWeight: 800, color: '#6b21a8', marginBottom: 8 }}>
                "{selectedTargetTable.name}" is already occupied. How should bills be handled?
              </div>
              <Radio.Group value={mergeMode} onChange={(e) => setMergeMode(e.target.value)}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <Radio value="merge">
                    <strong>Merge into One Invoice</strong>
                  </Radio>
                  <Radio value="separate">
                    <strong>Keep as Separate Group (Shared Table)</strong>
                  </Radio>
                </div>
              </Radio.Group>
            </div>
          )}

          <div
            style={{
              background: '#f8fafc',
              padding: '10px 14px',
              borderRadius: 10,
              border: '1px solid #e2e8f0',
              marginBottom: 16,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Checkbox checked={moveChairs} onChange={(e) => setMoveChairs(e.target.checked)}>
              <span style={{ fontWeight: 600, fontSize: 12 }}>Move chairs with guests?</span>
            </Checkbox>
            {moveChairs && (
              <InputNumber min={1} max={10} value={moveChairsCount} onChange={setMoveChairsCount} size="small" style={{ width: 65 }} />
            )}
          </div>

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <Button onClick={() => setTransferModalVisible(false)} size="large">Cancel</Button>
            <Button type="primary" icon={<SwapOutlined />} loading={transferring} onClick={handleConfirmTransfer} size="large">
              Confirm Transfer
            </Button>
          </div>
        </div>
      </Modal>

      {/* ========================================================================= */}
      {/* ADD NEW TABLE MODAL */}
      {/* ========================================================================= */}
      <Modal
        open={addModalVisible}
        onCancel={() => setAddModalVisible(false)}
        title={t('add_restaurant_table', 'Add New Table / Room')}
        footer={null}
        destroyOnClose
        centered
      >
        <Form
          form={addForm}
          layout="vertical"
          onFinish={handleCreateNewTable}
          initialValues={{ floor: floors[0]?.id ? String(floors[0].id) : '1', customer_qty: 4, type: allowRoom && !allowTable ? 'room' : 'table', price: 0 }}
        >
          <Form.Item
            name="name"
            label="Table / Room Name"
            rules={[{ required: true, message: 'Please enter table or room name' }]}
          >
            <Input placeholder="e.g. Table 10, VIP Room 02" size="large" />
          </Form.Item>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item name="type" label="Space Type" rules={[{ required: true }]}>
              <Select size="large">
                {allowTable && <Option value="table">Dining Table</Option>}
                {allowRoom && <Option value="room">Private Room / VIP</Option>}
                {allowRoom && <Option value="bungalow">Bungalow / Gazebo</Option>}
              </Select>
            </Form.Item>

            <Form.Item name="price" label="Hourly Rate ($/hr)">
              <InputNumber min={0} step={1} prefix="$" style={{ width: '100%' }} size="large" />
            </Form.Item>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item name="floor" label="Floor / Zone" rules={[{ required: true }]}>
              <Select size="large">
                {floors.map((f) => (
                  <Option key={f.id} value={String(f.id)}>
                    {f.name}
                  </Option>
                ))}
              </Select>
            </Form.Item>

            <Form.Item name="customer_qty" label="Seats Capacity" rules={[{ required: true }]}>
              <InputNumber min={1} max={50} style={{ width: '100%' }} size="large" />
            </Form.Item>
          </div>

          <Form.Item name="description" label="Notes (Optional)">
            <Input.TextArea placeholder="Window seat, outdoor area..." rows={2} />
          </Form.Item>

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <Button onClick={() => setAddModalVisible(false)} size="large">Cancel</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={submittingAdd}
              size="large"
              style={{ background: primaryColor, borderColor: primaryColor, fontWeight: 700 }}
            >
              Save Table
            </Button>
          </div>
        </Form>
      </Modal>

      {/* ========================================================================= */}
      {/* SINGLE TABLE / TAKEAWAY eMENU QR CODE MODAL */}
      {/* ========================================================================= */}
      <PosTableQrModal
        visible={Boolean(qrModalTable)}
        onClose={() => setQrModalTable(null)}
        table={qrModalTable}
        storeSlug={effectiveSlug}
        storeName={effectiveStoreName}
        billerId={effectiveBillerId}
        isBranchEmenuOn={isBranchEmenuOn}
        onStoreEmenuEnabled={onStoreEmenuEnabled}
        primaryColor={primaryColor}
        isPhone={isPhone}
      />

      {/* ========================================================================= */}
      {/* BATCH ALL TABLES + TAKEAWAY eMENU QR CODES MODAL */}
      {/* ========================================================================= */}
      <PosAllTablesQrModal
        visible={allQrsModalVisible}
        onClose={() => setAllQrsModalVisible(false)}
        tables={capabilityTables}
        floors={floors}
        storeSlug={effectiveSlug}
        storeName={effectiveStoreName}
        billerId={effectiveBillerId}
        isBranchEmenuOn={isBranchEmenuOn}
        onStoreEmenuEnabled={onStoreEmenuEnabled}
        primaryColor={primaryColor}
        onSelectSingleQr={(tbl) => {
          setAllQrsModalVisible(false);
          setQrModalTable(tbl);
        }}
        isPhone={isPhone}
      />
    </div>
  );
}
