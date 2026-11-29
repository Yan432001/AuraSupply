import React, { useRef, useState, useEffect, useMemo } from 'react';
import { Button, Tooltip, Typography, Space, Badge, Grid } from 'antd';
import {
  LeftOutlined,
  RightOutlined,
  AppstoreOutlined,
  ShoppingCartOutlined,
  ReconciliationOutlined,
  CreditCardOutlined,
  BankOutlined,
  TeamOutlined,
  FileTextOutlined,
  SettingOutlined,
  GlobalOutlined,
  MedicineBoxOutlined,
  BuildOutlined,
  MoneyCollectOutlined,
  HomeOutlined,
  UsergroupAddOutlined,
  SafetyCertificateOutlined,
  DashboardOutlined,
  CheckCircleFilled,
  LockOutlined,
  ControlOutlined,
  CarOutlined,
  WalletOutlined,
  CalendarOutlined,
  RocketOutlined,
  ShopOutlined,
  ThunderboltOutlined,
  ReadOutlined,
  ProjectOutlined,
  ToolOutlined,
  SwapOutlined,
  FieldTimeOutlined,
  PercentageOutlined,
  ApartmentOutlined,
  DollarOutlined,
  PayCircleOutlined,
  GoldOutlined,
  RestOutlined,
  AuditOutlined,
  CloseOutlined,
} from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import { erpModules, buildModulePath, resolveActiveModuleAndMenu } from '../../../data/erpModules';
import { useAdminModules } from '../../../hooks/useAdminModules';
import { useAdminTheme } from '../../../hooks/useAdminTheme';
import { useAuth } from '../../../contexts/AuthContext';
import { useTranslation } from '../../../contexts/LanguageContext';

const { Text } = Typography;
const { useBreakpoint } = Grid;

const moduleIconMap = {
  dashboard: DashboardOutlined,
  clinic: MedicineBoxOutlined,
  inventory: AppstoreOutlined,
  asset: BuildOutlined,
  procurement: ReconciliationOutlined,
  sales: ShoppingCartOutlined,
  pos: CreditCardOutlined,
  loans: MoneyCollectOutlined,
  property: HomeOutlined,
  accounting: BankOutlined,
  crm: UsergroupAddOutlined,
  hr: TeamOutlined,
  payroll: FileTextOutlined,
  reports: FileTextOutlined,
  settings: SettingOutlined,
  cms: GlobalOutlined,
  'front-end': GlobalOutlined,
  'access-control': SafetyCertificateOutlined,
  leasing: CarOutlined,
  commission: PercentageOutlined,
  pawns: GoldOutlined,
  savings: WalletOutlined,
  installments: CalendarOutlined,
  rooms: RestOutlined,
  tickets: RocketOutlined,
  concretes: BuildOutlined,
  truckings: CarOutlined,
  clearances: AuditOutlined,
  store_sales: ShopOutlined,
  gym: ThunderboltOutlined,
  schools: ReadOutlined,
  projects: ProjectOutlined,
  workorder: ToolOutlined,
  money_change: SwapOutlined,
  tax: PercentageOutlined,
  attendance: FieldTimeOutlined,
  repairs: ToolOutlined,
  expenses: PayCircleOutlined,
  calendar: CalendarOutlined,
  people: TeamOutlined,
  companies: ApartmentOutlined,
};

const moduleIndexPermissionMap = {
  inventory: ['products-index', 'inventory-index', 'products'],
  procurement: ['purchases-index', 'procurement-index', 'purchases'],
  sales: ['sales-index', 'sales', 'quotes-index'],
  pos: ['pos-index', 'pos', 'pos-checkout'],
  asset: ['assets-index', 'assets'],
  crm: ['crm-index', 'customers-index', 'leads-index', 'crm'],
  hr: ['hr-index', 'employees-index', 'hr'],
  payroll: ['payrolls-index', 'payroll-index', 'payroll'],
  clinic: ['clinic', 'clinic-index', 'patients-index'],
  accounting: ['accounting-index', 'accounts-index', 'account-index', 'accounts'],
  loans: ['loans-index', 'loan-index', 'loans'],
  property: ['property-index', 'property'],
  reports: ['reports-index', 'reports', 'account_report-index'],
  settings: ['settings-index', 'system_settings-index', 'system_settings', 'users-index', 'group_permissions-index'],
  cms: ['cms', 'cms-index', 'front-end-cms'],
  'front-end': ['front-end-index', 'front-end', 'web-index'],
  emenu: ['emenu-index', 'emenu', 'emenu-orders'],
  telegram: ['telegram-index', 'telegram', 'telegram-orders'],
  'access-control': ['system_settings', 'group_permissions-index', 'people-permissions'],
  leasing: ['leasing-index', 'leasing-assets'],
  pawns: ['pawns-index', 'pawn-index'],
  savings: ['savings-index'],
  installments: ['installments-index'],
  rooms: ['rooms-index', 'room-index'],
  tickets: ['tickets-index', 'e_ticket-index'],
  concretes: ['concretes-index'],
  truckings: ['truckings-index', 'drivers-index'],
  clearances: ['clearances-index'],
  store_sales: ['store_sales-index'],
  gym: ['gym-index', 'memberships-index'],
  schools: ['schools-index', 'students-index'],
  projects: ['projects-index'],
  workorder: ['workorder-index'],
  money_change: ['money_change-index', 'currencies-index'],
  tax: ['tax-index', 'taxs-index'],
  attendance: ['attendance-index', 'attendances-index'],
  repairs: ['repairs-index'],
  expenses: ['expenses-index'],
  calendar: ['calendar-index'],
  people: ['people-index', 'users-index', 'customers-index', 'suppliers-index'],
  companies: ['companies-index', 'billers-index'],
  commission: ['commission-index'],
};

export default function AdminModuleScrollSlidebar() {
  const screens = useBreakpoint();
  const isMobile = !screens.md;
  const adminTheme = useAdminTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const { isModuleOpen, toggleModule } = useAdminModules();
  const { user } = useAuth();
  const { t } = useTranslation();
  const scrollContainerRef = useRef(null);

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  // Parse active module from URL
  const resolved = resolveActiveModuleAndMenu(location.pathname, location.search);
  const activeKey = resolved.moduleKey || 'dashboard';

  // Permission check
  const hasPermission = (modKey) => {
    if (!user) return true;
    if (Number(user.level) === 1 || Number(user.group?.level) === 1 || Number(user.group_id) === 1 || user.role === 'owner' || user.isOwner || user.Owner) return true;
    if (!Array.isArray(user.permissions)) return true;
    const overrides = user.userOverrides || {};
    const expected = moduleIndexPermissionMap[modKey] || [`${modKey}-index`, modKey];
    return expected.some((k) => overrides[k] !== 'deny' && user.permissions.includes(k));
  };

  // Compile module list for the slidebar
  const slidebarItems = useMemo(() => {
    const list = [
      {
        key: 'dashboard',
        label: 'Dashboard',
        iconKey: 'dashboard',
        accent: '#f97316',
        badge: 'Hub',
        route: '/admins',
        enabled: true
      },
      ...erpModules.map(m => ({
        key: m.key,
        label: m.label,
        iconKey: m.iconKey,
        accent: m.accent || '#3b82f6',
        badge: m.kpiValue || null,
        route: buildModulePath(m.key),
        enabled: isModuleOpen(m.key)
      })),
      {
        key: 'access-control',
        label: 'Access Control',
        iconKey: 'access-control',
        accent: '#7c3aed',
        badge: '777 Keys',
        route: '/admins/access-control',
        enabled: true
      }
    ];

    return list.filter(item => {
      if (item.key === 'dashboard') return true;
      if (item.key === 'access-control') return hasPermission('access-control');
      if (!isModuleOpen(item.key)) return false;
      if (!hasPermission(item.key)) return false;
      if (user?.role === 'buyer' && !['sales', 'inventory', 'reports'].includes(item.key)) return false;
      if (user?.role === 'supplier' && !['purchases', 'inventory', 'reports'].includes(item.key)) return false;
      return true;
    });
  }, [isModuleOpen, user]);

  // Check scroll boundary state
  const checkScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 2);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 2);
  };

  useEffect(() => {
    checkScroll();
    window.addEventListener('resize', checkScroll);
    return () => window.removeEventListener('resize', checkScroll);
  }, [slidebarItems]);

  // Center active element on load or route change
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const activeBtn = el.querySelector(`[data-slidebar-key="${activeKey}"]`);
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
    checkScroll();
  }, [activeKey]);

  // Slide left / right handlers
  const handleSlide = (direction) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const scrollAmount = 280;
    el.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth'
    });
    setTimeout(checkScroll, 320);
  };

  // Wheel horizontal scroll handler
  const handleWheel = (e) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (e.deltaY !== 0) {
      el.scrollLeft += e.deltaY;
      checkScroll();
    }
  };

  return (
    <div
      style={{
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        padding: isMobile ? '6px 8px' : '6px 14px',
        background: adminTheme.isDark ? 'rgba(15, 23, 42, 0.75)' : 'rgba(255, 255, 255, 0.85)',
        backdropFilter: 'blur(12px)',
        borderBottom: `1px solid ${adminTheme.border || 'rgba(0, 0, 0, 0.06)'}`,
        boxShadow: '0 2px 10px rgba(0, 0, 0, 0.03)',
        zIndex: 900,
        gap: 6,
        maxWidth: '100%',
        overflowX: 'hidden',
        boxSizing: 'border-box'
      }}
    >
      {/* Left Slide Arrow (Desktop Only) */}
      {canScrollLeft && !isMobile && (
        <Button
          type="text"
          size="small"
          icon={<LeftOutlined style={{ fontSize: 11 }} />}
          onClick={() => handleSlide('left')}
          style={{
            width: 26,
            height: 26,
            borderRadius: 7,
            background: adminTheme.isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.05)',
            border: `1px solid ${adminTheme.border}`,
            color: adminTheme.text,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 2px 6px rgba(0,0,0,0.08)',
            flexShrink: 0
          }}
          title={t('slide_modules_left', 'Slide modules left')}
        />
      )}

      {/* Scrollable Container with Smooth Touch Scrolling */}
      <div
        ref={scrollContainerRef}
        onScroll={checkScroll}
        onWheel={handleWheel}
        className="erp-horizontal-slidebar"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: isMobile ? 8 : 6,
          overflowX: 'auto',
          overflowY: 'hidden',
          padding: '3px 4px',
          flex: 1,
          scrollBehavior: 'smooth',
          whiteSpace: 'nowrap',
          WebkitOverflowScrolling: 'touch',
          scrollbarWidth: 'none',
          msOverflowStyle: 'none'
        }}
      >
        {slidebarItems.map((item) => {
          const isActive = activeKey === item.key;
          const IconComponent = moduleIconMap[item.iconKey] || AppstoreOutlined;

          return (
            <button
              key={item.key}
              data-slidebar-key={item.key}
              type="button"
              onClick={() => navigate(item.route)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: isMobile ? '6px 14px' : '5px 12px',
                height: isMobile ? 36 : 33,
                borderRadius: 999,
                border: isActive
                  ? `1px solid ${adminTheme.primary}`
                  : `1px solid ${adminTheme.sidebarBorder || 'rgba(0, 0, 0, 0.06)'}`,
                background: isActive
                  ? adminTheme.sidebarActiveBg
                  : (adminTheme.isDark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.02)'),
                color: isActive
                  ? adminTheme.sidebarActiveText
                  : adminTheme.text,
                fontSize: isMobile ? 13 : 12.5,
                fontWeight: isActive ? 700 : 500,
                cursor: 'pointer',
                transition: 'all 0.18s cubic-bezier(0.16, 1, 0.3, 1)',
                outline: 'none',
                boxShadow: isActive ? `0 2px 10px ${adminTheme.primary}44` : 'none',
                flexShrink: 0
              }}
              onMouseEnter={(e) => {
                if (!isActive) {
                  e.currentTarget.style.background = adminTheme.isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)';
                  e.currentTarget.style.transform = 'translateY(-1px)';
                }
              }}
              onMouseLeave={(e) => {
                if (!isActive) {
                  e.currentTarget.style.background = adminTheme.isDark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.02)';
                  e.currentTarget.style.transform = 'none';
                }
              }}
            >
              {/* Icon Container */}
              <span
                style={{
                  fontSize: isMobile ? 14 : 13,
                  color: isActive ? item.accent : (adminTheme.subtext || '#64748b'),
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <IconComponent />
              </span>

              {/* Title */}
              <span>{t(item.key, item.label)}</span>

              {/* Active Indicator or KPI Pill */}
              {isActive ? (
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    background: item.accent || '#3b82f6',
                    boxShadow: `0 0 6px ${item.accent || '#3b82f6'}`
                  }}
                />
              ) : item.badge && !item.badge.includes(' ') && (
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    padding: '1px 6px',
                    borderRadius: 999,
                    background: adminTheme.isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)',
                    color: adminTheme.subtext
                  }}
                >
                  {item.badge}
                </span>
              )}

              {/* Remove module from available set button */}
              {item.key !== 'dashboard' && item.key !== 'access-control' && (
                <Tooltip title={t('remove_module_from_set', `Remove ${item.label} from available modules`)}>
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleModule(item.key, false);
                      if (isActive) {
                        navigate('/admins');
                      }
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: 16,
                      height: 16,
                      borderRadius: '50%',
                      marginLeft: 2,
                      color: adminTheme.subtext,
                      opacity: 0.65,
                      fontSize: 9,
                      transition: 'all 0.15s ease',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.opacity = '1';
                      e.currentTarget.style.color = '#dc2626';
                      e.currentTarget.style.background = 'rgba(220, 38, 38, 0.12)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.opacity = '0.65';
                      e.currentTarget.style.color = adminTheme.subtext;
                      e.currentTarget.style.background = 'transparent';
                    }}
                  >
                    <CloseOutlined />
                  </span>
                </Tooltip>
              )}
            </button>
          );
        })}
      </div>

      {/* Right Slide Arrow (Desktop Only) */}
      {canScrollRight && !isMobile && (
        <Button
          type="text"
          size="small"
          icon={<RightOutlined style={{ fontSize: 11 }} />}
          onClick={() => handleSlide('right')}
          style={{
            width: 26,
            height: 26,
            borderRadius: 7,
            background: adminTheme.isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.05)',
            border: `1px solid ${adminTheme.border}`,
            color: adminTheme.text,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 2px 6px rgba(0,0,0,0.08)',
            flexShrink: 0
          }}
          title={t('slide_modules_right', 'Slide modules right')}
        />
      )}
    </div>
  );
}
