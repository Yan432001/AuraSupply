import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Space,
  Button,
  Tag,
  Tooltip,
  Dropdown,
  Avatar,
  Badge,
  Select,
} from 'antd';
import {
  ShopOutlined,
  FullscreenOutlined,
  FullscreenExitOutlined,
  SoundOutlined,
  ClockCircleOutlined,
  UnorderedListOutlined,
  DollarCircleOutlined,
  BarChartOutlined,
  PlusCircleOutlined,
  LockOutlined,
  LogoutOutlined,
  GiftOutlined,
  TagOutlined,
  InboxOutlined,
  PrinterOutlined,
  QuestionCircleOutlined,
  CalculatorOutlined,
  HistoryOutlined,
  SwapOutlined,
  SettingOutlined,
  DesktopOutlined,
  FireOutlined,
  CoffeeOutlined,
} from '@ant-design/icons';

const PosHeader = ({
  user,
  currentRegister,
  currentTime,
  isFullscreen,
  toggleFullscreen,
  soundEnabled,
  setSoundEnabled,
  currentWarehouse,
  setCurrentWarehouse,
  warehouses = [],
  selectedWarehouseId,
  onSelectWarehouse,
  billers = [],
  selectedBillerId,
  onSelectBiller,
  isSuperAdmin = false,
  posPerms = {},
  onOpenShortcuts,
  onOpenCalculator,
  onOpenExpense,
  onOpenTodaySale,
  onOpenTodayProfit,
  onOpenListRegisters,
  onOpenRegisterDetails,
  onOpenSalesHistory,
  onOpenMemberCards,
  onOpenCoupons,
  onOpenCustomerStocks,
  onOpenPrinters,
  onOpenPosSettings,
  onOpenKitchen,
  onOpenTablePlan,
  leftWorkspaceMode = 'catalog',
  occupiedTablesCount = 0,
  posType = 'pos',
  posProfile = null,
  currentTable = 'Takeaway / Walk-in',
  currentTableId = null,
  onInitiateCloseRegister,
  onExit,
  themeMode,
  isDark: isDarkProp,
  adminTheme,
  customSettings,
  toggleThemeMode,
  viewportWidth = 1280,
  isPhone = false,
  isTablet = false,
  t,
}) => {
  const navigate = useNavigate();
  const handleKitchenClick = onOpenKitchen || (() => navigate('/admins/pos/kitchen'));

  const effectiveMode = posProfile?.effectiveMode || posType || 'pos';
  const showSpaces = posProfile ? Boolean(posProfile.hasSpaces) : true;
  const showRoomsOnly = posProfile ? (posProfile.hasRoom && !posProfile.hasTable) : false;
  const showMixedSpaces = posProfile ? (posProfile.hasRoom && posProfile.hasTable) : false;
  const showEmenu = posProfile ? (Boolean(posProfile.hasEmenu) && Boolean(posProfile.billerSlug)) : true;
  const showKitchen = posProfile ? Boolean(posProfile.hasKitchen) : true;
  const activeSlug = posProfile?.billerSlug || '';

  const showFullClock = viewportWidth >= 1180;
  const showEmenuBtn = showEmenu && viewportWidth >= 860;
  const showKdsBtn = showKitchen && viewportWidth >= 760;
  const showDesktopIcons = viewportWidth >= 960;
  const showWarehouseBar = viewportWidth >= 640;
  const showModeBadge = viewportWidth >= 640;
  const showBrandText = viewportWidth >= 500;
  const showTablesLabel = viewportWidth >= 720;
  const showActionsLabel = viewportWidth >= 700;
  const showCloseShiftText = viewportWidth >= 900;

  const modeBadgeMeta = {
    pos: { icon: '🏪', label: t('pos_mode_mart', 'Mart'), bg: '#f1f5f9', border: '#cbd5e1', color: '#475569' },
    table: { icon: '🍽️', label: t('pos_mode_restaurant', 'Restaurant'), bg: '#fff7ed', border: '#fed7aa', color: '#c2410c' },
    room: { icon: '🛏️', label: t('pos_mode_room', 'Room / KTV'), bg: '#f5f3ff', border: '#ddd6fe', color: '#6d28d9' },
    hybrid: { icon: '🏬', label: t('pos_mode_hybrid', 'Mart + Rooms'), bg: '#ecfeff', border: '#a5f3fc', color: '#0e7490' },
  }[effectiveMode] || { icon: '🏪', label: 'POS', bg: '#f1f5f9', border: '#cbd5e1', color: '#475569' };

  // POS is strictly isolated in clean website default light theme
  const isDark = false;
  const primaryColor = '#2F6FED';
  const headerBg = '#ffffff';
  const borderColor = 'rgba(226, 232, 240, 0.85)';
  const textColor = '#0f172a';
  const subtextColor = '#64748b';

  const topBtnStyle = {
    height: 36,
    borderRadius: 8,
    background: '#ffffff',
    color: textColor,
    border: `1px solid ${borderColor}`,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    padding: '0 10px',
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
    transition: 'all 0.15s ease',
  };

  // Dropdown menu items for all AURA_v1 POS views
  const canSwitchStore = (isSuperAdmin || billers.length > 1) && billers.length > 0;
  const canSwitchWarehouse = (isSuperAdmin || warehouses.length > 1) && warehouses.length > 0;

  const moreMenuItems = [
    ...(canSwitchStore
      ? [
          {
            key: 'switch-store-menu',
            icon: <ShopOutlined style={{ color: '#2F6FED' }} />,
            label: `${t('switch_store', 'Switch Store')}: ${billers.find((b) => b.id === selectedBillerId)?.name || 'Select Store'}`,
            children: billers.map((b) => ({
              key: `pos-biller-${b.id}`,
              label: `${b.id === selectedBillerId ? '✓ ' : ''}🏬 ${b.name || b.company}`,
              onClick: () => onSelectBiller && onSelectBiller(b.id),
            })),
          },
        ]
      : []),
    ...(!showWarehouseBar && canSwitchWarehouse
      ? [
          {
            key: 'switch-warehouse-menu',
            icon: <InboxOutlined style={{ color: '#EA580C' }} />,
            label: `${t('switch_warehouse', 'Warehouse')}: ${warehouses.find((w) => w.id === selectedWarehouseId)?.name || currentWarehouse || 'Select'}`,
            children: warehouses.map((w) => ({
              key: `pos-wh-${w.id}`,
              label: `${w.id === selectedWarehouseId ? '✓ ' : ''}📦 ${w.name || w.code}`,
              onClick: () => onSelectWarehouse && onSelectWarehouse(w.id),
            })),
          },
        ]
      : []),
    ...(canSwitchStore || (!showWarehouseBar && canSwitchWarehouse) ? [{ type: 'divider' }] : []),
    {
      key: 'register-details',
      icon: <DollarCircleOutlined style={{ color: '#10b981' }} />,
      label: t('register_details', 'Register Details (Audit Current Shift)'),
      onClick: onOpenRegisterDetails,
    },
    {
      key: 'today-sale',
      icon: <BarChartOutlined style={{ color: '#0ea5e9' }} />,
      label: t('today_sale', "Today's Sales Performance"),
      onClick: onOpenTodaySale,
    },
    {
      key: 'registers-list',
      icon: <UnorderedListOutlined style={{ color: '#8b5cf6' }} />,
      label: t('registers', 'Registers History & Archive'),
      onClick: onOpenListRegisters,
    },
    { type: 'divider' },
    {
      key: 'member-cards',
      icon: <GiftOutlined style={{ color: '#f59e0b' }} />,
      label: t('member_cards', 'Member & VIP Cards (Loyalty)'),
      onClick: onOpenMemberCards,
    },
    {
      key: 'coupons',
      icon: <TagOutlined style={{ color: '#ec4899' }} />,
      label: t('coupons', 'Promotional Coupons & Vouchers'),
      onClick: onOpenCoupons,
    },
    {
      key: 'customer-stocks',
      icon: <InboxOutlined style={{ color: '#14b8a6' }} />,
      label: t('customer_stocks', 'Customer Held Goods & Deposits'),
      onClick: onOpenCustomerStocks,
    },
    {
      key: 'table-plan',
      icon: <CoffeeOutlined style={{ color: '#f59e0b' }} />,
      label: t('restaurant_table_plan', 'Restaurant Floor & Table Plan (ផែនការតុ)'),
      onClick: onOpenTablePlan,
    },
    {
      key: 'printers',
      icon: <PrinterOutlined style={{ color: '#6366f1' }} />,
      label: t('printers_config', 'Receipt & Kitchen Printers'),
      onClick: onOpenPrinters,
    },
    {
      key: 'pos-settings',
      icon: <SettingOutlined style={{ color: '#2F6FED' }} />,
      label: t('pos_settings', 'POS Settings & Hardware Config'),
      onClick: onOpenPosSettings,
    },
    { type: 'divider' },
    {
      key: 'view-bill',
      icon: <DesktopOutlined style={{ color: '#0284c7' }} />,
      label: 'Customer Display / View Bill (Pole Screen)',
      onClick: () => window.open('/pos/view-bill', '_blank', 'width=1280,height=800'),
    },
    {
      key: 'kitchen-display',
      icon: <FireOutlined style={{ color: '#ea580c' }} />,
      label: 'Kitchen Display System (KDS)',
      onClick: handleKitchenClick,
    },
    { type: 'divider' },
    {
      key: 'sales-history',
      icon: <HistoryOutlined style={{ color: '#3b82f6' }} />,
      label: t('sales_history', 'POS Invoices Archive & Reprint'),
      onClick: onOpenSalesHistory,
    },
    {
      key: 'add-expense',
      icon: <PlusCircleOutlined style={{ color: '#ef4444' }} />,
      label: t('add_expense', 'Quick Cash Expense (Drawer Out)'),
      onClick: onOpenExpense,
    },
    {
      key: 'calculator',
      icon: <CalculatorOutlined style={{ color: '#f59e0b' }} />,
      label: t('calculator', 'Financial Scratchpad Calculator (F10)'),
      onClick: onOpenCalculator,
    },
    {
      key: 'shortcuts',
      icon: <QuestionCircleOutlined style={{ color: '#64748b' }} />,
      label: t('keyboard_shortcuts', 'Keyboard Shortcuts (F1)'),
      onClick: onOpenShortcuts,
    },
    {
      key: 'sound-toggle',
      icon: <SoundOutlined style={{ color: soundEnabled ? '#16a34a' : '#94a3b8' }} />,
      label: soundEnabled ? 'Audio Feedback: ON (Mute)' : 'Audio Feedback: OFF (Unmute)',
      onClick: () => setSoundEnabled(!soundEnabled),
    },
    { type: 'divider' },
    {
      key: 'close-register',
      icon: <LockOutlined style={{ color: '#ef4444' }} />,
      label: <span style={{ color: '#ef4444', fontWeight: 700 }}>{t('close_register', 'Close Cash Register')}</span>,
      onClick: onInitiateCloseRegister,
    },
    ...(showEmenu && !showEmenuBtn
      ? [
          {
            key: 'emenu-link',
            icon: <ShopOutlined style={{ color: '#10b981' }} />,
            label: t('open_store_emenu', 'Open Store Digital E-Menu'),
            onClick: () => {
              const url =
                currentTable && currentTable !== 'Takeaway / Walk-in'
                  ? `/menu/${activeSlug}?table=${encodeURIComponent(currentTable)}&tableId=${currentTableId || ''}&pos=1`
                  : `/menu/${activeSlug}?pos=1`;
              window.open(url, '_blank');
            },
          },
        ]
      : []),
    {
      key: 'exit-pos',
      icon: <LogoutOutlined style={{ color: '#475569' }} />,
      label: t('exit_pos', 'Exit to Admin Dashboard'),
      onClick: onExit,
    },
  ];

  return (
    <header
      style={{
        height: isPhone ? 52 : 58,
        padding: isPhone ? '0 8px' : '0 12px',
        background: adminTheme?.isTransparent
          ? (adminTheme?.headerBg || (isDark ? 'rgba(15, 23, 42, 0.82)' : 'rgba(255, 255, 255, 0.82)'))
          : headerBg,
        backdropFilter: adminTheme?.isTransparent
          ? `blur(${adminTheme?.glassBlur || 20}px) saturate(${adminTheme?.glassSaturation || 140}%)`
          : 'none',
        borderBottom: `1px solid ${borderColor}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: isPhone ? 5 : 8,
        position: 'sticky',
        top: 0,
        zIndex: 50,
        overflow: 'hidden',
        boxShadow: isDark ? '0 2px 10px rgba(0, 0, 0, 0.4)' : '0 2px 10px rgba(15, 23, 42, 0.03)',
      }}
    >
      {/* LEFT: Branding + Biller + Warehouse + Shift + Mode */}
      <div style={{ display: 'flex', alignItems: 'center', gap: isPhone ? 5 : 8, minWidth: 0, flexShrink: 1 }}>
        {/* Brand Logo & Name */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexShrink: 0 }}>
          <div
            style={{
              width: isPhone ? 30 : 34,
              height: isPhone ? 30 : 34,
              borderRadius: isPhone ? 8 : 9,
              background: `linear-gradient(135deg, ${primaryColor} 0%, #5B8DEF 100%)`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: `0 4px 10px ${primaryColor}35`,
              color: '#ffffff',
              fontSize: isPhone ? 14 : 16,
            }}
          >
            <ShopOutlined />
          </div>
          {showBrandText && (
            <div style={{ whiteSpace: 'nowrap' }}>
              <div style={{ fontSize: 'clamp(13px, 1.2vw, 15px)', fontWeight: 900, letterSpacing: '-0.3px', color: textColor, lineHeight: 1.1 }}>
                AURA <span style={{ color: primaryColor }}>POS</span><span style={{ color: '#FF7A3D' }}>.</span>
              </div>
              <div style={{ fontSize: 9.5, fontWeight: 700, color: subtextColor, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Terminal
              </div>
            </div>
          )}
        </div>

        {/* Biller / Store Switcher Dropdown (Super Admin or Multi-Store User) or Store Tag */}
        {canSwitchStore ? (
          <Select
            size={isPhone ? 'small' : 'middle'}
            value={selectedBillerId}
            onChange={onSelectBiller}
            style={{ minWidth: isPhone ? 100 : 120, maxWidth: isPhone ? 132 : 170 }}
            className="pos-header-select"
            classNames={{ popup: { root: 'pos-light-select-dropdown' } }}
            popupMatchSelectWidth={false}
            options={billers.map((b) => ({
              label: `🏬 ${b.name || b.company}`,
              value: b.id,
            }))}
          />
        ) : (
          <Tag
            style={{
              borderRadius: 6,
              fontWeight: 700,
              padding: isPhone ? '2px 6px' : '3px 8px',
              margin: 0,
              fontSize: isPhone ? 11 : 12,
              whiteSpace: 'nowrap',
              maxWidth: isPhone ? 105 : 160,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              border: '1px solid rgba(47, 111, 237, 0.25)',
              background: 'rgba(47, 111, 237, 0.08)',
              color: '#2F6FED',
            }}
          >
            🏬 {billers.find((b) => b.id === selectedBillerId)?.name || user?.biller_name || 'My Store'}
          </Tag>
        )}

        {/* Warehouse Selector (Desktop & Tablet) */}
        {showWarehouseBar && (
          canSwitchWarehouse ? (
            <Select
              size="middle"
              value={selectedWarehouseId}
              onChange={onSelectWarehouse}
              style={{ minWidth: isTablet ? 96 : 105, maxWidth: isTablet ? 128 : 145 }}
              className="pos-header-select"
              classNames={{ popup: { root: 'pos-light-select-dropdown' } }}
              popupMatchSelectWidth={false}
              options={warehouses.map((w) => ({
                label: `📦 ${w.name || w.code}`,
                value: w.id,
              }))}
            />
          ) : (
            <Tag
              style={{
                borderRadius: 6,
                fontWeight: 700,
                padding: '3px 8px',
                margin: 0,
                fontSize: 12,
                whiteSpace: 'nowrap',
                border: '1px solid rgba(255, 122, 61, 0.25)',
                background: 'rgba(255, 122, 61, 0.08)',
                color: '#EA580C',
              }}
            >
              📦 {warehouses.find((w) => w.id === selectedWarehouseId)?.name || currentWarehouse || 'Store Warehouse'}
            </Tag>
          )
        )}

        {/* Register Active Badge */}
        {currentRegister && (
          <Tooltip title={`Shift opened with Cash in Hand: $${parseFloat(currentRegister.cash_in_hand || 0).toFixed(2)}`}>
            <Tag
              color="success"
              style={{
                borderRadius: 20,
                padding: isPhone ? '1px 6px' : '2px 8px',
                fontSize: isPhone ? 10.5 : 11.5,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                margin: 0,
                whiteSpace: 'nowrap',
                flexShrink: 0,
                border: '1px solid #86efac',
                background: '#f0fdf4',
                color: '#15803d',
              }}
            >
              <Badge status="processing" color="#16a34a" />
              <span>#{currentRegister.id}</span>
            </Tag>
          </Tooltip>
        )}

        {/* Active POS Mode Badge */}
        {showModeBadge && (
          <Tooltip title={posProfile?.isMartMode ? 'Quick Retail / Mart Counter (No Tables/Rooms)' : `Active POS Profile: ${modeBadgeMeta.label}`}>
            <Tag
              style={{
                borderRadius: 20,
                padding: '2px 8px',
                fontSize: 11,
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                margin: 0,
                whiteSpace: 'nowrap',
                flexShrink: 0,
                border: `1px solid ${modeBadgeMeta.border}`,
                background: modeBadgeMeta.bg,
                color: modeBadgeMeta.color,
              }}
            >
              <span>{modeBadgeMeta.icon}</span>
              {viewportWidth >= 860 && <span>{modeBadgeMeta.label}</span>}
            </Tag>
          </Tooltip>
        )}
      </div>

      {/* CENTER: Single-Line Live Clock & Cashier Indicator (Wide Desktop) */}
      {showFullClock && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '4px 10px',
            borderRadius: 20,
            background: '#f8fafc',
            border: '1px solid #cbd5e1',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, color: '#334155' }}>
            <ClockCircleOutlined style={{ color: primaryColor }} />
            <span>{currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
          <div style={{ width: 1, height: 14, background: '#cbd5e1' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <Avatar
              size={20}
              style={{
                backgroundColor: primaryColor,
                fontSize: 10.5,
                fontWeight: 700,
              }}
            >
              {user?.username ? user.username.charAt(0).toUpperCase() : 'C'}
            </Avatar>
            <span
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: textColor,
                maxWidth: 110,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {user?.name || user?.username || 'Cashier'}
            </span>
          </div>
        </div>
      )}

      {/* RIGHT: Tables, E-Menu, KDS, Actions, Close Register, Exit */}
      <div style={{ display: 'flex', alignItems: 'center', gap: isPhone ? 4 : 6, flexShrink: 0 }}>
        {/* Restaurant Tables / Rooms & Floor Plan Toggle */}
        {showSpaces && onOpenTablePlan && (
          <Tooltip title={t('table_floor_plan', 'Floor Plan: Tables & Rooms (F3)')}>
            <button
              type="button"
              className="pos-press"
              onClick={onOpenTablePlan}
              style={{
                ...topBtnStyle,
                height: isPhone ? 32 : 36,
                background:
                  leftWorkspaceMode === 'tables'
                    ? '#fef3c7'
                    : currentTable && currentTable !== 'Takeaway / Walk-in'
                    ? '#eff6ff'
                    : '#fffaf5',
                borderColor:
                  leftWorkspaceMode === 'tables'
                    ? '#d97706'
                    : currentTable && currentTable !== 'Takeaway / Walk-in'
                    ? primaryColor
                    : '#f59e0b',
                color:
                  leftWorkspaceMode === 'tables'
                    ? '#92400e'
                    : currentTable && currentTable !== 'Takeaway / Walk-in'
                    ? primaryColor
                    : '#b45309',
                fontWeight: 800,
                fontSize: isPhone ? 11.5 : 13,
                padding: isPhone ? '0 7px' : '0 10px',
                whiteSpace: 'nowrap',
              }}
            >
              <CoffeeOutlined style={{ fontSize: 14 }} />
              {showTablesLabel && (
                <span style={{ maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {currentTable && currentTable !== 'Takeaway / Walk-in'
                    ? currentTable
                    : showRoomsOnly
                    ? 'Rooms'
                    : 'Tables'}
                </span>
              )}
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
          </Tooltip>
        )}

        {/* Store / Table E-Menu Trigger Button */}
        {showEmenuBtn && (
          <Tooltip
            title={
              currentTable && currentTable !== 'Takeaway / Walk-in'
                ? t('open_table_emenu', `Open Customer E-Menu for ${currentTable}`)
                : t('open_store_emenu', 'Open Store Digital E-Menu')
            }
          >
            <button
              type="button"
              className="pos-press"
              onClick={() => {
                const url =
                  currentTable && currentTable !== 'Takeaway / Walk-in'
                    ? `/menu/${activeSlug}?table=${encodeURIComponent(currentTable)}&tableId=${currentTableId || ''}&pos=1`
                    : `/menu/${activeSlug}?pos=1`;
                window.open(url, '_blank');
              }}
              style={{
                ...topBtnStyle,
                background: '#ecfdf5',
                borderColor: '#10b981',
                color: '#059669',
                fontWeight: 700,
                padding: '0 9px',
                whiteSpace: 'nowrap',
              }}
            >
              <span>E-Menu</span>
            </button>
          </Tooltip>
        )}

        {/* Kitchen Display System (KDS) */}
        {showKdsBtn && (
          <Tooltip title="Kitchen Display System (KDS)">
            <button
              type="button"
              className="pos-press"
              onClick={handleKitchenClick}
              style={{ ...topBtnStyle, width: 34, padding: 0 }}
            >
              <FireOutlined style={{ color: '#FF7A3D' }} />
            </button>
          </Tooltip>
        )}

        {/* Fullscreen & Settings Shortcuts on Desktop */}
        {showDesktopIcons && (
          <>
            <Tooltip title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}>
              <button
                type="button"
                className="pos-press"
                onClick={toggleFullscreen}
                style={{ ...topBtnStyle, width: 34, padding: 0 }}
              >
                {isFullscreen ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
              </button>
            </Tooltip>

            <Tooltip title={t('pos_settings', 'POS Settings (F9)')}>
              <button
                type="button"
                className="pos-press"
                onClick={onOpenPosSettings}
                style={{ ...topBtnStyle, width: 34, padding: 0 }}
              >
                <SettingOutlined style={{ color: primaryColor }} />
              </button>
            </Tooltip>
          </>
        )}

        {/* More Actions Dropdown */}
        <Dropdown
          menu={{
            items: moreMenuItems
              .filter((item) => {
                if (!item || item.type === 'divider') return true;
                if (item.key === 'table-plan') return showSpaces;
                if (item.key === 'kitchen-display') return showKitchen;
                if (item.key === 'member-cards') return (!posProfile || posProfile.hasMemberCard !== false) && posPerms.canCoupons !== false;
                if (item.key === 'coupons') return (!posProfile || posProfile.hasCoupon !== false) && posPerms.canCoupons !== false;
                if (item.key === 'customer-stocks') return (!posProfile || posProfile.hasCustomerStock !== false) && posPerms.canCustomerStock !== false;
                if (item.key === 'today-sale') return posPerms.canViewTodaySales !== false;
                if (item.key === 'add-expense') return posPerms.canAddExpense !== false;
                if (item.key === 'pos-settings') return posPerms.canPosSettings !== false;
                if (item.key === 'printers') return posPerms.canPrinters !== false;
                if (item.key === 'close-register') return posPerms.canCloseRegister !== false;
                return true;
              })
              .filter((item, idx, arr) => {
                if (item?.type !== 'divider') return true;
                return idx > 0 && idx < arr.length - 1 && arr[idx - 1]?.type !== 'divider';
              }),
          }}
          overlayClassName="pos-light-select-dropdown"
          trigger={['click']}
          placement="bottomRight"
        >
          <Button
            type="default"
            className="pos-press"
            style={{
              ...topBtnStyle,
              height: isPhone ? 32 : 36,
              width: showActionsLabel ? undefined : 32,
              padding: showActionsLabel ? '0 10px' : 0,
              whiteSpace: 'nowrap',
            }}
          >
            <SwapOutlined />
            {showActionsLabel && <span>Actions</span>}
          </Button>
        </Dropdown>

        {/* Close Register Shift Button */}
        {posPerms.canCloseRegister !== false && (
        <Tooltip title={showCloseShiftText ? undefined : 'Close Register Shift'}>
          <Button
            danger
            type="primary"
            icon={<LockOutlined />}
            className="pos-press"
            onClick={onInitiateCloseRegister}
            style={{
              height: isPhone ? 32 : 36,
              width: showCloseShiftText ? undefined : isPhone ? 32 : undefined,
              borderRadius: 8,
              fontWeight: 700,
              fontSize: isPhone ? 11.5 : 12.5,
              padding: showCloseShiftText ? '0 10px' : isPhone ? 0 : '0 9px',
              whiteSpace: 'nowrap',
              background: '#ef4444',
              borderColor: '#ef4444',
              color: '#ffffff',
              boxShadow: '0 2px 8px rgba(239, 68, 68, 0.25)',
            }}
          >
            {showCloseShiftText ? 'Close Shift' : viewportWidth >= 640 ? 'Close' : null}
          </Button>
        </Tooltip>
        )}

        {/* Exit to Admin Dashboard */}
        {viewportWidth >= 420 && (
          <Tooltip title="Exit POS to Admin Dashboard">
            <Button
              type="default"
              icon={<LogoutOutlined />}
              className="pos-press"
              onClick={onExit}
              style={{
                ...topBtnStyle,
                height: isPhone ? 32 : 36,
                width: isPhone ? 32 : 34,
                padding: 0,
              }}
            />
          </Tooltip>
        )}
      </div>
    </header>
  );
};

export default PosHeader;
