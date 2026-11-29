import React, { useState, useEffect, useMemo } from 'react';
import {
  Form,
  Input,
  Button,
  Typography,
  Checkbox,
  Alert,
  Modal,
  Divider,
  Dropdown,
  ConfigProvider,
  Tooltip,
  theme as antdTheme,
  message
} from 'antd';
import {
  UserOutlined,
  LockOutlined,
  ArrowRightOutlined,
  GlobalOutlined,
  SafetyCertificateOutlined,
  AppstoreOutlined,
  ShoppingCartOutlined,
  ReconciliationOutlined,
  CreditCardOutlined,
  BankOutlined,
  BarChartOutlined,
  MedicineBoxOutlined,
  BuildOutlined,
  HomeOutlined,
  UsergroupAddOutlined,
  TeamOutlined,
  FileTextOutlined,
  SettingOutlined,
  CarOutlined,
  PercentageOutlined,
  MoneyCollectOutlined,
  GoldOutlined,
  WalletOutlined,
  CalendarOutlined,
  RestOutlined,
  RocketOutlined,
  AuditOutlined,
  ShopOutlined,
  ReadOutlined,
  ThunderboltOutlined,
  ProjectOutlined,
  ToolOutlined,
  SwapOutlined,
  FieldTimeOutlined,
  PayCircleOutlined,
  ApartmentOutlined,
  SearchOutlined,
  CompassOutlined
} from '@ant-design/icons';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../../../contexts/AuthContext';
import { useLanguage, useTranslation, SUPPORTED_LANGUAGES } from '../../../contexts/LanguageContext';
import { erpModules } from '../../../data/erpModules';

const { Paragraph } = Typography;

export const ADMIN_LOGIN_UI_STORAGE_KEY = 'aura_admin_login_ui_v1';

export const ADMIN_LOGIN_UI_PRESETS = {
  modern_dark: {
    key: 'modern_dark',
    label: 'Modern Dark Command',
    description: 'Deep navy-slate cosmos with concentric glowing module orbits & matching dark frosted-glass sign-in card.',
    bg: 'radial-gradient(circle at 50% 42%, #172554 0%, #0b1120 55%, #050814 100%)',
    isDarkBg: true,
    defaultCardTheme: 'glass',
    defaultAccent: '#2563eb'
  },
  light_corporate: {
    key: 'light_corporate',
    label: 'Light Enterprise Clean',
    description: 'Bright architectural canvas with soft orbital tracks & crisp executive card.',
    bg: 'radial-gradient(circle at 50% 42%, #eff6ff 0%, #e2e8f0 65%, #cbd5e1 100%)',
    isDarkBg: false,
    defaultCardTheme: 'light',
    defaultAccent: '#2563eb'
  },
  gradient_glass: {
    key: 'gradient_glass',
    label: 'Vibrant Gradient Glass',
    description: 'Rich aurora gradient backdrop with concentric module rings & frosted glass card.',
    bg: 'linear-gradient(135deg, #1e3a8a 0%, #0369a1 48%, #065f46 100%)',
    isDarkBg: true,
    defaultCardTheme: 'glass',
    defaultAccent: '#0ea5e9'
  },
  horizontal_glass: {
    key: 'horizontal_glass',
    label: 'Orbital Split Frame',
    description: 'Executive dual-column frame with live orbital ecosystem wheel on the left & credentials on the right.',
    bg: 'linear-gradient(135deg, #090d1f 0%, #1e1b4b 50%, #312e81 100%)',
    isDarkBg: true,
    defaultCardTheme: 'glass',
    defaultAccent: '#4f46e5'
  },
  minimal_floating: {
    key: 'minimal_floating',
    label: 'Minimalist Halo Centered',
    description: 'Focused centered card framed by a clean single-ring aura module halo.',
    bg: 'radial-gradient(circle at 50% 45%, #eef2ff 0%, #e2e8f0 100%)',
    isDarkBg: false,
    defaultCardTheme: 'light',
    defaultAccent: '#0f172a'
  }
};

export const DEFAULT_ADMIN_LOGIN_UI = {
  preset: 'modern_dark',
  card_theme: 'glass',
  accent_color: '#2563eb',
  bg_mode: 'preset',
  bg_color: '#0b1120',
  bg_gradient: 'radial-gradient(circle at 50% 42%, #172554 0%, #0b1120 55%, #050814 100%)',
  bg_image: '',
  logo_url: '/logos/aura-logo-white.svg',
  badge_text: 'AURA B2B ERP & SOURCING PLATFORM',
  hero_title: 'All-in-One Aura ERP Platform',
  hero_subtitle: 'Unified business management across every module in your enterprise ecosystem.',
  login_title: 'Sign In to Aura ERP',
  login_subtitle: 'Enter your credentials to access the administrative portal',
  button_text: 'Sign In to Command Center',
  show_modules: true,
  modules_filter: 'all',
  show_demo_credentials: true,
  show_remember_me: true,
  show_forgot_password: true,
  show_language_switcher: true
};

const MODULE_ICON_MAP = {
  dashboard: AppstoreOutlined,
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
  reports: BarChartOutlined,
  settings: SettingOutlined,
  frontEnd: GlobalOutlined,
  'front-end': GlobalOutlined,
  cms: GlobalOutlined,
  leasing: CarOutlined,
  commission: PercentageOutlined,
  pawns: GoldOutlined,
  savings: WalletOutlined,
  installments: CalendarOutlined,
  rooms: RestOutlined,
  tickets: RocketOutlined,
  concretes: BuildOutlined,
  truckings: CarOutlined,
  truck: CarOutlined,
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
  emenu: ReadOutlined,
  telegram: RocketOutlined
};

export const renderErpModuleIcon = (iconKey) => {
  const IconComp = MODULE_ICON_MAP[iconKey] || AppstoreOutlined;
  return <IconComp />;
};

const readCachedLoginUi = () => {
  try {
    const raw = localStorage.getItem(ADMIN_LOGIN_UI_STORAGE_KEY);
    return raw ? { ...DEFAULT_ADMIN_LOGIN_UI, ...JSON.parse(raw) } : DEFAULT_ADMIN_LOGIN_UI;
  } catch {
    return DEFAULT_ADMIN_LOGIN_UI;
  }
};

const distributeModulesToRings = (modulesList, isMinimal) => {
  if (!modulesList.length) return [];
  if (isMinimal) {
    return [{ radius: 392, speed: 120, reverse: false, offsetDeg: 0, items: modulesList.slice(0, 14) }];
  }
  const innerCount = Math.min(10, modulesList.length);
  const middleCount = Math.min(14, Math.max(0, modulesList.length - innerCount));
  const rings = [
    { radius: 392, speed: 120, reverse: false, offsetDeg: -10, items: modulesList.slice(0, innerCount) }
  ];
  if (middleCount > 0) {
    rings.push({
      radius: 454,
      speed: 155,
      reverse: true,
      offsetDeg: 14,
      items: modulesList.slice(innerCount, innerCount + middleCount)
    });
  }
  if (modulesList.length > innerCount + middleCount) {
    rings.push({
      radius: 516,
      speed: 195,
      reverse: false,
      offsetDeg: 4,
      items: modulesList.slice(innerCount + middleCount)
    });
  }
  return rings;
};

const ModernAuraLogin = ({ previewConfig = null, isPreview = false }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { loginAdmin, loginWeb, sessionPolicy } = useAuth();
  const { currentLanguage, setLanguage, activeLanguage, languages } = useLanguage();
  const { t } = useTranslation();
  const [form] = Form.useForm();

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [dismissedReason, setDismissedReason] = useState(false);
  const [forgotModalVisible, setForgotModalVisible] = useState(false);

  const sessionNotice = null; // Suppressed: never display auto-logout / session expiration notification popup
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState(null);
  const [remoteLoginUi, setRemoteLoginUi] = useState(() => readCachedLoginUi());
  const [modulesMap, setModulesMap] = useState({});
  const [moduleSearch, setModuleSearch] = useState('');
  const [userModuleFilter, setUserModuleFilter] = useState(null);
  const [explorerOpen, setExplorerOpen] = useState(false);
  const [viewportSize, setViewportSize] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1440,
    h: typeof window !== 'undefined' ? window.innerHeight : 900
  }));

  const loginUi = useMemo(
    () => (previewConfig ? { ...DEFAULT_ADMIN_LOGIN_UI, ...previewConfig } : remoteLoginUi),
    [previewConfig, remoteLoginUi]
  );

  const moduleViewFilter = userModuleFilter ?? (loginUi.modules_filter === 'active' ? 'active' : 'all');
  const from = location.state?.from?.pathname || '/admins/dashboard';

  useEffect(() => {
    const onResize = () => setViewportSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    let mounted = true;
    const loadLoginConfigAndModules = async () => {
      const [statusRes, settingsRes] = await Promise.allSettled([
        axios.get('/api/public/website-status'),
        axios.get('/api/shop-settings')
      ]);

      if (!mounted) return;

      let fetchedUi = null;
      if (statusRes.status === 'fulfilled' && statusRes.value?.data?.data) {
        const d = statusRes.value.data.data;
        if (d.modules_map && typeof d.modules_map === 'object') {
          setModulesMap(d.modules_map);
        }
        if (d.admin_login_ui && typeof d.admin_login_ui === 'object') {
          fetchedUi = d.admin_login_ui;
        }
      }
      if (!fetchedUi && settingsRes.status === 'fulfilled' && settingsRes.value?.data?.data?.admin_login_ui) {
        const sUi = settingsRes.value.data.data.admin_login_ui;
        if (typeof sUi === 'object') {
          fetchedUi = sUi;
        }
      }

      if (!previewConfig && fetchedUi) {
        const merged = { ...DEFAULT_ADMIN_LOGIN_UI, ...fetchedUi };
        setRemoteLoginUi(merged);
        try {
          localStorage.setItem(ADMIN_LOGIN_UI_STORAGE_KEY, JSON.stringify(merged));
        } catch {
          // Ignore storage quota errors
        }
      }
    };

    loadLoginConfigAndModules();

    const handleUiUpdated = (ev) => {
      if (previewConfig) return;
      const detail = ev?.detail;
      setRemoteLoginUi(detail && typeof detail === 'object' ? { ...DEFAULT_ADMIN_LOGIN_UI, ...detail } : readCachedLoginUi());
    };
    const handleStorage = (e) => {
      if (!previewConfig && e.key === ADMIN_LOGIN_UI_STORAGE_KEY) {
        setRemoteLoginUi(readCachedLoginUi());
      }
    };

    window.addEventListener('aura_admin_login_ui_updated', handleUiUpdated);
    window.addEventListener('storage', handleStorage);
    return () => {
      mounted = false;
      window.removeEventListener('aura_admin_login_ui_updated', handleUiUpdated);
      window.removeEventListener('storage', handleStorage);
    };
  }, [previewConfig]);

  const enrichedModules = useMemo(() => {
    const hasRemoteMap = modulesMap && Object.keys(modulesMap).length > 0;
    return erpModules.map((mod) => {
      let isActive = mod.enabled !== false;
      if (hasRemoteMap) {
        const keyLower = String(mod.key || '').toLowerCase();
        if (Object.prototype.hasOwnProperty.call(modulesMap, mod.key)) {
          isActive = Boolean(modulesMap[mod.key]);
        } else if (Object.prototype.hasOwnProperty.call(modulesMap, keyLower)) {
          isActive = Boolean(modulesMap[keyLower]);
        }
      }
      return { ...mod, isActive };
    });
  }, [modulesMap]);

  const visibleModules = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase();
    return enrichedModules.filter((m) => {
      if (moduleViewFilter === 'active' && !m.isActive) return false;
      if (!q) return true;
      return (
        m.label.toLowerCase().includes(q) ||
        m.key.toLowerCase().includes(q) ||
        (m.description && m.description.toLowerCase().includes(q))
      );
    });
  }, [enrichedModules, moduleViewFilter, moduleSearch]);

  const langList = Array.isArray(languages) && languages.length ? languages : SUPPORTED_LANGUAGES;
  const languageMenuItems = langList.map((lang) => {
    const isSelected = lang.code === currentLanguage;
    return {
      key: `login-lang-${lang.code}`,
      icon: <span style={{ fontSize: 16 }}>{lang.flag}</span>,
      label: (
        <span style={{ fontWeight: isSelected ? 700 : 500, color: isSelected ? '#2563eb' : undefined }}>
          {lang.native} ({lang.name})
        </span>
      ),
      onClick: () => setLanguage(lang.code)
    };
  });

  const onFinish = async (values) => {
    if (isPreview) {
      message.info('Preview mode: Sign-in disabled in preview');
      return;
    }
    setLoading(true);
    setErrorMessage(null);

    try {
      const res = await axios.post('/api/admin/auth/login', {
        username: values.username,
        password: values.password,
        remember_me: values.remember_me || false
      });

      if (res.data?.success || res.data?.status) {
        const payload = res.data.data || res.data;
        const token = payload.token || payload.access_token || res.data.token || res.data.access_token;
        const user = payload.user || payload.profile || res.data.user || res.data.profile || {};
        const group = payload.group || res.data.group;
        const GP = payload.GP || res.data.GP || {};
        const permissions = payload.permissions || res.data.permissions || [];
        const branches = payload.branches || res.data.branches || [];

        const enrichedUser = {
          ...user,
          group,
          role: group?.name || user?.role || 'admin',
          group_name: group?.name || user?.group_name || 'admin',
          level: group?.level ?? user?.level,
          GP,
          permissions,
          branches
        };

        const userRole = (group?.name || user?.role || user?.group_name || '').toLowerCase();
        const isCustomer = userRole === 'customer' || Number(user?.group_id) === 4 || Number(group?.allow_admin_login) === 0;

        if (isCustomer) {
          setErrorMessage('Access denied: Customer accounts are strictly prohibited from logging into the administrative portal.');
          return;
        }

        const latestPolicy = payload.sessionPolicy || res.data.sessionPolicy;
        if (loginAdmin) loginAdmin({ token, user: enrichedUser, sessionPolicy: latestPolicy });
        if (loginWeb) loginWeb({ token, user: enrichedUser, sessionPolicy: latestPolicy });
        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(enrichedUser));
        axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;

        message.success(`Welcome back, ${user.first_name || user.username || 'Admin'}!`);
        navigate(from, { replace: true });
      } else {
        setErrorMessage(res.data?.message || 'Login failed. Please verify credentials.');
      }
    } catch (err) {
      const apiMsg = err.response?.data?.message || err.message || 'Authentication failed. Please check network.';
      setErrorMessage(apiMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickFill = (user = 'admin', pass = 'admin') => {
    form.setFieldsValue({ username: user, password: pass, remember_me: true });
    onFinish({ username: user, password: pass, remember_me: true });
  };

  const handleForgotSubmit = async () => {
    if (!forgotEmail) {
      message.error('Please enter your registered email');
      return;
    }
    try {
      const res = await axios.post('/api/admin/auth/forgot-password', { email: forgotEmail });
      setForgotSuccess(res.data?.data?.resetCode ? `Reset code generated: ${res.data.data.resetCode}` : 'Instructions sent to your email.');
    } catch {
      message.error('Failed to submit reset request');
    }
  };

  const activePreset = ADMIN_LOGIN_UI_PRESETS[loginUi.preset] || ADMIN_LOGIN_UI_PRESETS.modern_dark;
  const accentColor = loginUi.accent_color || activePreset.defaultAccent || '#2563eb';
  const activeModuleCount = enrichedModules.filter((m) => m.isActive).length;

  const isHexLight = (hex) => {
    if (!hex || typeof hex !== 'string' || !hex.startsWith('#')) return false;
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return false;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 > 155;
  };

  let pageBackground = activePreset.bg;
  let isLightCanvas = !activePreset.isDarkBg;
  if (loginUi.bg_mode === 'solid') {
    pageBackground = loginUi.bg_color || '#0b1120';
    isLightCanvas = isHexLight(pageBackground);
  } else if (loginUi.bg_mode === 'gradient') {
    pageBackground = loginUi.bg_gradient || activePreset.bg;
    isLightCanvas = false;
  } else if (loginUi.bg_mode === 'image' && loginUi.bg_image) {
    pageBackground = `linear-gradient(135deg, rgba(11, 17, 32, 0.72), rgba(15, 23, 42, 0.84)), url("${loginUi.bg_image}") center / cover no-repeat`;
    isLightCanvas = false;
  }

  const cardThemeMode = loginUi.card_theme || activePreset.defaultCardTheme || 'glass';
  const isDarkCard = cardThemeMode === 'dark' || (cardThemeMode === 'glass' && !isLightCanvas);
  const isGlassCard = cardThemeMode === 'glass';
  const isMinimalLayout = loginUi.preset === 'minimal_floating';
  const isHorizontalFrame = loginUi.preset === 'horizontal_glass';
  const showModulesShowcase = loginUi.show_modules !== false;

  const showcaseHeadingColor = isLightCanvas ? '#0f172a' : '#f8fafc';
  const showcaseSubtextColor = isLightCanvas ? '#475569' : '#cbd5e1';

  const cardBgStyle = isGlassCard
    ? isDarkCard
      ? 'linear-gradient(155deg, rgba(15, 23, 42, 0.78) 0%, rgba(17, 29, 58, 0.84) 55%, rgba(8, 13, 28, 0.88) 100%)'
      : 'rgba(255, 255, 255, 0.90)'
    : isDarkCard
      ? '#0f172a'
      : '#ffffff';

  const cardBorderStyle = isDarkCard
    ? '1px solid rgba(148, 163, 184, 0.28)'
    : '1px solid rgba(226, 232, 240, 0.95)';

  const cardHeadingColor = isDarkCard ? '#f8fafc' : '#0f172a';
  const cardSubtextColor = isDarkCard ? '#94a3b8' : '#64748b';
  const cardLabelColor = isDarkCard ? '#e2e8f0' : '#1e293b';
  const inputBgColor = isDarkCard ? 'rgba(15, 23, 42, 0.78)' : '#f8fafc';
  const inputAutofillBg = isDarkCard ? '#0f172a' : '#f8fafc';
  const inputBorderColor = isDarkCard ? 'rgba(148, 163, 184, 0.28)' : '#cbd5e1';
  const inputIconColor = isDarkCard ? '#94a3b8' : '#64748b';
  const inputTextColor = isDarkCard ? '#f8fafc' : '#0f172a';
  const inputPlaceholderColor = isDarkCard ? '#94a3b8' : '#94a3b8';

  const isolatedCardTheme = {
    algorithm: isDarkCard ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
    token: {
      colorPrimary: accentColor,
      colorBgContainer: inputBgColor,
      colorText: inputTextColor,
      colorTextSecondary: cardSubtextColor,
      colorTextPlaceholder: inputPlaceholderColor,
      colorBorder: inputBorderColor,
      borderRadius: 11
    },
    components: {
      Input: {
        colorBgContainer: inputBgColor,
        activeBg: isDarkCard ? '#1e293b' : '#ffffff',
        hoverBg: isDarkCard ? 'rgba(30, 41, 59, 0.85)' : '#ffffff',
        colorBorder: inputBorderColor,
        activeBorderColor: accentColor,
        hoverBorderColor: accentColor,
        colorText: inputTextColor,
        colorTextPlaceholder: inputPlaceholderColor,
      },
      Button: {
        colorLink: isDarkCard ? '#60a5fa' : accentColor,
        colorLinkHover: isDarkCard ? '#93c5fd' : accentColor,
      },
    },
  };

  const orbitScale = isPreview
    ? 0.54
    : isHorizontalFrame
      ? 0.46
      : Math.min(1.04, Math.max(0.62, Math.min(viewportSize.w / 1200, viewportSize.h / 1000)));

  const orbitRings = useMemo(
    () => distributeModulesToRings(visibleModules, isMinimalLayout),
    [visibleModules, isMinimalLayout]
  );

  const renderOrbitalRingLayer = (compactCore = false) => (
    <div
      className="aura-orbit-stage"
      style={{
        position: compactCore ? 'relative' : 'absolute',
        left: compactCore ? undefined : '50%',
        top: compactCore ? undefined : '50%',
        width: compactCore ? 520 : 1080,
        height: compactCore ? 520 : 1080,
        transform: compactCore
          ? `scale(${isPreview ? 0.62 : 0.92})`
          : `translate(-50%, -50%) scale(${orbitScale})`,
        transformOrigin: 'center center',
        pointerEvents: 'none',
        zIndex: compactCore ? 1 : 2
      }}
    >
      {/* Central Core Halo */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          width: compactCore ? 118 : 260,
          height: compactCore ? 118 : 260,
          borderRadius: '50%',
          background: compactCore
            ? `radial-gradient(circle, ${accentColor} 0%, #1e40af 75%)`
            : `radial-gradient(circle, ${accentColor}40 0%, transparent 72%)`,
          boxShadow: compactCore ? `0 0 42px ${accentColor}88` : undefined,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          color: '#ffffff'
        }}
      >
        {compactCore && (
          <>
            <span style={{ fontWeight: 800, fontSize: 16, letterSpacing: '0.06em' }}>AURA</span>
            <span style={{ fontSize: 10, opacity: 0.85, fontWeight: 600 }}>CORE ERP ({activeModuleCount})</span>
          </>
        )}
      </div>

      {/* Concentric Circular Orbit Rings */}
      {orbitRings.map((ring, rIdx) => {
        const radius = compactCore ? Math.round(ring.radius * 0.48) : ring.radius;
        const size = radius * 2;
        const count = ring.items.length || 1;
        return (
          <div
            key={`orbit-ring-${rIdx}`}
            className={`aura-orbit-track ${ring.reverse ? 'aura-spin-ccw' : 'aura-spin-cw'}`}
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              width: size,
              height: size,
              marginLeft: -radius,
              marginTop: -radius,
              borderRadius: '50%',
              border: `1px ${rIdx === 1 ? 'dashed' : 'solid'} ${
                isLightCanvas ? 'rgba(37, 99, 235, 0.20)' : 'rgba(148, 163, 184, 0.18)'
              }`,
              boxShadow:
                rIdx === 0 && !isLightCanvas ? `0 0 36px ${accentColor}1a inset` : undefined,
              animationDuration: `${ring.speed}s`,
              pointerEvents: 'none'
            }}
          >
            {ring.items.map((mod, idx) => {
              const deg = (360 / count) * idx + ring.offsetDeg;
              const rad = (deg * Math.PI) / 180;
              const x = radius + Math.cos(rad) * radius;
              const y = radius + Math.sin(rad) * radius;
              const modAccent = mod.accent || accentColor;

              return (
                <div
                  key={mod.key}
                  style={{
                    position: 'absolute',
                    left: x,
                    top: y,
                    transform: 'translate(-50%, -50%)',
                    pointerEvents: 'auto'
                  }}
                >
                  <div
                    className={ring.reverse ? 'aura-spin-cw' : 'aura-spin-ccw'}
                    style={{ animationDuration: `${ring.speed}s` }}
                  >
                    <Tooltip
                      title={
                        <div>
                          <div style={{ fontWeight: 700 }}>{mod.label}</div>
                          <div style={{ fontSize: 11, opacity: 0.85 }}>{mod.description}</div>
                        </div>
                      }
                      placement="top"
                    >
                      <div
                        className="aura-orbit-pill"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 7,
                          padding: compactCore ? '5px 9px' : '6px 11px',
                          borderRadius: 999,
                          background: isLightCanvas
                            ? 'rgba(255, 255, 255, 0.88)'
                            : 'rgba(15, 23, 42, 0.80)',
                          border: `1px solid ${
                            mod.isActive
                              ? `${modAccent}66`
                              : isLightCanvas
                                ? 'rgba(148, 163, 184, 0.35)'
                                : 'rgba(148, 163, 184, 0.22)'
                          }`,
                          backdropFilter: 'blur(12px)',
                          WebkitBackdropFilter: 'blur(12px)',
                          boxShadow: isLightCanvas
                            ? '0 6px 18px rgba(15, 23, 42, 0.08)'
                            : '0 8px 22px rgba(2, 6, 23, 0.45)',
                          cursor: 'default',
                          opacity: mod.isActive ? 1 : 0.62,
                          whiteSpace: 'nowrap'
                        }}
                      >
                        <span
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: '50%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 12,
                            background: `${modAccent}24`,
                            color: modAccent,
                            border: `1px solid ${modAccent}55`,
                            flexShrink: 0
                          }}
                        >
                          {renderErpModuleIcon(mod.iconKey)}
                        </span>
                        <span
                          style={{
                            fontSize: compactCore ? 11 : 12,
                            fontWeight: 700,
                            color: isLightCanvas ? '#0f172a' : '#f1f5f9',
                            maxWidth: 116,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                        >
                          {mod.label}
                        </span>
                        {mod.isActive && (
                          <span
                            style={{
                              width: 6,
                              height: 6,
                              borderRadius: '50%',
                              background: '#10b981',
                              boxShadow: '0 0 6px #10b981',
                              flexShrink: 0
                            }}
                          />
                        )}
                      </div>
                    </Tooltip>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );

  const renderSignInSurface = () => (
    <ConfigProvider theme={isolatedCardTheme}>
      <div
        className="aura-login-card-root"
        style={{
          width: '100%',
          maxWidth: 412,
          borderRadius: 22,
          background: cardBgStyle,
          backdropFilter: isGlassCard ? 'blur(24px) saturate(150%)' : 'blur(14px)',
          WebkitBackdropFilter: isGlassCard ? 'blur(24px) saturate(150%)' : 'blur(14px)',
          border: cardBorderStyle,
          boxShadow: isDarkCard
            ? `0 32px 72px -12px rgba(2, 6, 23, 0.85), inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 0 60px ${accentColor}22`
            : '0 30px 68px -14px rgba(2, 6, 23, 0.48), 0 0 0 1px rgba(255,255,255,0.85) inset',
          padding: isPreview ? '20px 18px' : '26px 28px 24px',
          position: 'relative',
          overflow: 'hidden'
        }}
      >
        {/* Top Accent Strip */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 4,
            background: `linear-gradient(90deg, ${accentColor}, #6366f1, #06b6d4)`
          }}
        />

        {/* Card Header: Badge/Logo + Title + Language Switcher */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 18 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
              {loginUi.logo_url && (
                <img
                  src={loginUi.logo_url}
                  alt="Aura ERP"
                  style={{
                    height: 22,
                    maxWidth: 96,
                    objectFit: 'contain',
                    filter: isDarkCard ? 'none' : 'brightness(0.15) contrast(1.2)'
                  }}
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              )}
              {loginUi.badge_text && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: isDarkCard ? `${accentColor}28` : `${accentColor}12`,
                    border: `1px solid ${accentColor}35`,
                    fontSize: 9.5,
                    fontWeight: 700,
                    color: isDarkCard ? '#93c5fd' : accentColor,
                    letterSpacing: '0.05em',
                    textTransform: 'uppercase'
                  }}
                >
                  <SafetyCertificateOutlined /> {loginUi.badge_text}
                </span>
              )}
            </div>

            <h2
              style={{
                margin: '0 0 3px',
                color: cardHeadingColor,
                fontWeight: 800,
                fontSize: isPreview ? 19 : 22,
                lineHeight: 1.22,
                letterSpacing: '-0.02em'
              }}
            >
              {loginUi.login_title || t('sign_in_aura_erp', 'Sign In to Aura ERP')}
            </h2>
            <div style={{ fontSize: 12.5, color: cardSubtextColor, lineHeight: 1.4 }}>
              {loginUi.login_subtitle || t('sign_in_credentials_desc', 'Enter your credentials to access the administrative portal')}
            </div>
          </div>

          {loginUi.show_language_switcher !== false && (
            <Dropdown menu={{ items: languageMenuItems }} trigger={['click']} placement="bottomRight">
              <Button
                size="small"
                shape="round"
                icon={<span style={{ fontSize: 14 }}>{activeLanguage?.flag || '🌐'}</span>}
                className="aura-login-lang-btn"
                style={{
                  height: 30,
                  padding: '0 10px',
                  fontSize: 12,
                  fontWeight: 600,
                  borderRadius: 999,
                  border: `1px solid ${inputBorderColor}`,
                  color: cardLabelColor,
                  background: inputBgColor,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  flexShrink: 0
                }}
              >
                {activeLanguage?.native || activeLanguage?.name || 'EN'}
              </Button>
            </Dropdown>
          )}
        </div>

        {/* Session Auto-Logout / Revoked Notice */}
        {sessionNotice && (
          <Alert
            type={sessionNotice.type}
            showIcon
            message={<span style={{ fontWeight: 700, fontSize: 12.5 }}>{sessionNotice.title}</span>}
            description={<span style={{ fontSize: 12 }}>{sessionNotice.description}</span>}
            closable
            onClose={() => setDismissedReason(true)}
            style={{ marginBottom: 14, borderRadius: 10 }}
          />
        )}

        {/* Error Message Alert */}
        {errorMessage && (
          <Alert
            type="error"
            showIcon
            message={errorMessage}
            closable
            onClose={() => setErrorMessage(null)}
            style={{ marginBottom: 18, borderRadius: 10 }}
          />
        )}

        {/* Credentials Form */}
        <Form
          form={form}
          layout="vertical"
          onFinish={onFinish}
          initialValues={{ remember_me: true }}
          requiredMark={false}
        >
          <Form.Item
            label={<span style={{ fontWeight: 600, fontSize: 13, color: cardLabelColor }}>{t('username_or_email', 'Username or Email')}</span>}
            name="username"
            rules={[{ required: true, message: t('enter_username', 'Please enter your username') }]}
            style={{ marginBottom: 16 }}
          >
            <Input
              size="large"
              autoComplete="username"
              prefix={<UserOutlined style={{ color: inputIconColor, fontSize: 15 }} />}
              placeholder={t('username_or_email', 'Username or Email')}
              style={{
                height: 46,
                borderRadius: 12,
                backgroundColor: inputBgColor,
                borderColor: inputBorderColor,
                color: inputTextColor,
                fontSize: 14,
              }}
            />
          </Form.Item>

          <Form.Item
            label={<span style={{ fontWeight: 600, fontSize: 13, color: cardLabelColor }}>{t('password', 'Password')}</span>}
            name="password"
            rules={[{ required: true, message: t('enter_password', 'Please enter your password') }]}
            style={{ marginBottom: 14 }}
          >
            <Input.Password
              size="large"
              autoComplete="current-password"
              prefix={<LockOutlined style={{ color: inputIconColor, fontSize: 15 }} />}
              placeholder={t('password', 'Password')}
              style={{
                height: 46,
                borderRadius: 12,
                backgroundColor: inputBgColor,
                borderColor: inputBorderColor,
                color: inputTextColor,
                fontSize: 14,
              }}
            />
          </Form.Item>

          {(loginUi.show_remember_me !== false || loginUi.show_forgot_password !== false) && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              {loginUi.show_remember_me !== false ? (
                <Form.Item name="remember_me" valuePropName="checked" noStyle>
                  <Checkbox style={{ color: cardSubtextColor, fontSize: 13 }}>
                    {t('remember_device', 'Remember this device')}
                  </Checkbox>
                </Form.Item>
              ) : (
                <span />
              )}

              {loginUi.show_forgot_password !== false && (
                <Button
                  type="link"
                  onClick={() => !isPreview && setForgotModalVisible(true)}
                  style={{ padding: 0, fontSize: 13, color: isDarkCard ? '#60a5fa' : accentColor, fontWeight: 600, height: 'auto' }}
                >
                  {t('forgot_password', 'Forgot password?')}
                </Button>
              )}
            </div>
          )}

          <Form.Item style={{ marginBottom: loginUi.show_demo_credentials !== false ? 14 : 0 }}>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={loading}
              icon={<ArrowRightOutlined />}
              iconPosition="end"
              style={{
                height: 46,
                borderRadius: 12,
                background: `linear-gradient(135deg, ${accentColor}, #4f46e5)`,
                border: 'none',
                fontWeight: 700,
                fontSize: 15,
                color: '#ffffff',
                boxShadow: `0 10px 24px -6px ${accentColor}80`
              }}
            >
              {loginUi.button_text || t('sign_in_command_center', 'Sign In to Command Center')}
            </Button>
          </Form.Item>
        </Form>



        {/* Demo Quick-Access Pills */}
        {loginUi.show_demo_credentials !== false && (
          <>
            <Divider style={{ margin: '14px 0 12px', borderColor: isDarkCard ? 'rgba(148,163,184,0.18)' : '#e2e8f0' }}>
              <span style={{ fontSize: 10.5, fontWeight: 700, color: cardSubtextColor, letterSpacing: '0.07em' }}>
                {t('demo_credentials', 'DEMO CREDENTIALS')}
              </span>
            </Divider>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
              <Tooltip title="admin / admin">
                <button
                  type="button"
                  onClick={() => !isPreview && handleQuickFill('admin', 'admin')}
                  style={{
                    cursor: 'pointer',
                    padding: '6px 8px',
                    borderRadius: 10,
                    fontSize: 11,
                    fontWeight: 700,
                    border: `1px solid ${isDarkCard ? 'rgba(59,130,246,0.4)' : '#bfdbfe'}`,
                    background: isDarkCard ? 'rgba(37,99,235,0.16)' : '#eff6ff',
                    color: isDarkCard ? '#93c5fd' : '#1d4ed8',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  ⚡ admin
                </button>
              </Tooltip>
              <Tooltip title="heanyan1@gmail.com / Sbc@12345">
                <button
                  type="button"
                  onClick={() => !isPreview && handleQuickFill('heanyan1@gmail.com', 'Sbc@12345')}
                  style={{
                    cursor: 'pointer',
                    padding: '6px 8px',
                    borderRadius: 10,
                    fontSize: 11,
                    fontWeight: 700,
                    border: `1px solid ${isDarkCard ? 'rgba(16,185,129,0.4)' : '#a7f3d0'}`,
                    background: isDarkCard ? 'rgba(16,185,129,0.16)' : '#ecfdf5',
                    color: isDarkCard ? '#6ee7b7' : '#047857',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  ⚡ heanyan1
                </button>
              </Tooltip>
              <Tooltip title="aurasupply / Sbc@12345">
                <button
                  type="button"
                  onClick={() => !isPreview && handleQuickFill('aurasupply', 'Sbc@12345')}
                  style={{
                    cursor: 'pointer',
                    padding: '6px 8px',
                    borderRadius: 10,
                    fontSize: 11,
                    fontWeight: 700,
                    border: `1px solid ${isDarkCard ? 'rgba(139,92,246,0.4)' : '#ddd6fe'}`,
                    background: isDarkCard ? 'rgba(139,92,246,0.16)' : '#f5f3ff',
                    color: isDarkCard ? '#c4b5fd' : '#6d28d9',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  ⚡ aurasupply
                </button>
              </Tooltip>
            </div>
          </>
        )}
      </div>
    </ConfigProvider>
  );

  return (
    <div
      style={{
        minHeight: isPreview ? 620 : '100vh',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: pageBackground,
        color: showcaseHeadingColor,
        position: 'relative',
        overflow: 'hidden',
        padding: isPreview ? '16px 12px' : '24px 16px'
      }}
    >
      {/* Isolated Scoped CSS so global ThemeContext rules never wash out the login card contrast */}
      <style>{`
        @keyframes auraOrbitSpinCW {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes auraOrbitSpinCCW {
          from { transform: rotate(0deg); }
          to { transform: rotate(-360deg); }
        }
        .aura-spin-cw {
          animation-name: auraOrbitSpinCW;
          animation-timing-function: linear;
          animation-iteration-count: infinite;
        }
        .aura-spin-ccw {
          animation-name: auraOrbitSpinCCW;
          animation-timing-function: linear;
          animation-iteration-count: infinite;
        }
        .aura-orbit-stage:has(.aura-orbit-pill:hover) .aura-spin-cw,
        .aura-orbit-stage:has(.aura-orbit-pill:hover) .aura-spin-ccw {
          animation-play-state: paused !important;
        }
        .aura-orbit-pill {
          transition: transform 0.2s ease, box-shadow 0.2s ease, opacity 0.2s ease;
        }
        .aura-orbit-pill:hover {
          transform: scale(1.12);
          opacity: 1 !important;
        }
        html body .aura-login-card-root.aura-login-card-root .ant-form-item-label > label {
          color: ${cardLabelColor} !important;
        }
        html body .aura-login-card-root.aura-login-card-root .ant-input-affix-wrapper,
        html body .aura-login-card-root.aura-login-card-root .ant-input-outlined,
        html body .aura-login-card-root.aura-login-card-root .ant-input-affix-wrapper.ant-input-outlined {
          background-color: ${inputBgColor} !important;
          background: ${inputBgColor} !important;
          border: 1.5px solid ${inputBorderColor} !important;
          color: ${inputTextColor} !important;
          box-shadow: none !important;
          transition: border-color 0.2s ease, background-color 0.2s ease, box-shadow 0.2s ease !important;
        }
        html body .aura-login-card-root.aura-login-card-root .ant-input-affix-wrapper:hover {
          border-color: ${accentColor}99 !important;
          background-color: ${isDarkCard ? 'rgba(30, 41, 59, 0.86)' : '#ffffff'} !important;
        }
        html body .aura-login-card-root.aura-login-card-root .ant-input-affix-wrapper:focus-within,
        html body .aura-login-card-root.aura-login-card-root .ant-input-affix-wrapper-focused {
          border-color: ${accentColor} !important;
          background-color: ${isDarkCard ? '#1e293b' : '#ffffff'} !important;
          background: ${isDarkCard ? '#1e293b' : '#ffffff'} !important;
          box-shadow: 0 0 0 3px ${accentColor}2e !important;
        }
        html body .aura-login-card-root.aura-login-card-root .ant-input-affix-wrapper > input.ant-input,
        html body .aura-login-card-root.aura-login-card-root .ant-input-affix-wrapper input.ant-input {
          background: transparent !important;
          background-color: transparent !important;
          border: none !important;
          box-shadow: none !important;
          color: ${inputTextColor} !important;
          -webkit-text-fill-color: ${inputTextColor} !important;
        }
        html body .aura-login-card-root.aura-login-card-root .ant-input-affix-wrapper:has(input:-webkit-autofill) {
          background-color: ${inputAutofillBg} !important;
          background: ${inputAutofillBg} !important;
        }
        html body .aura-login-card-root.aura-login-card-root input:-webkit-autofill,
        html body .aura-login-card-root.aura-login-card-root input:-webkit-autofill:hover,
        html body .aura-login-card-root.aura-login-card-root input:-webkit-autofill:focus,
        html body .aura-login-card-root.aura-login-card-root input:-webkit-autofill:active {
          -webkit-text-fill-color: ${inputTextColor} !important;
          caret-color: ${inputTextColor} !important;
          -webkit-box-shadow: 0 0 0 1000px ${inputAutofillBg} inset !important;
          transition: background-color 5000s ease-in-out 0s;
        }
        html body .aura-login-card-root.aura-login-card-root .ant-input::placeholder {
          color: ${inputPlaceholderColor} !important;
          opacity: 0.72 !important;
        }
        html body .aura-login-card-root.aura-login-card-root .ant-input-prefix,
        html body .aura-login-card-root.aura-login-card-root .ant-input-password-icon {
          color: ${inputIconColor} !important;
        }
        html body .aura-login-card-root.aura-login-card-root .ant-input-password-icon:hover {
          color: ${inputTextColor} !important;
        }
        html body .aura-login-card-root.aura-login-card-root .ant-btn-link {
          color: ${isDarkCard ? '#60a5fa' : accentColor} !important;
        }
        html body .aura-login-card-root.aura-login-card-root .ant-btn-link:hover {
          color: ${isDarkCard ? '#93c5fd' : accentColor} !important;
        }
        html body .aura-login-card-root.aura-login-card-root .ant-checkbox-wrapper {
          color: ${cardSubtextColor} !important;
        }
        html body .aura-login-card-root.aura-login-card-root .aura-login-lang-btn {
          background: ${inputBgColor} !important;
          color: ${cardLabelColor} !important;
          border-color: ${inputBorderColor} !important;
        }
        html body .ant-modal-root .ant-modal.aura-explore-modal .ant-modal-content {
          background: linear-gradient(155deg, rgba(10, 16, 32, 0.98) 0%, rgba(15, 23, 42, 0.98) 55%, rgba(23, 37, 84, 0.97) 100%) !important;
          backdrop-filter: blur(28px) saturate(160%) !important;
          -webkit-backdrop-filter: blur(28px) saturate(160%) !important;
          border: 1px solid rgba(255, 255, 255, 0.16) !important;
          border-radius: 22px !important;
          box-shadow: 0 32px 80px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 255, 255, 0.08) !important;
          padding: 22px 24px !important;
          color: #ffffff !important;
        }
        html body .ant-modal-root .ant-modal.aura-explore-modal .ant-modal-header {
          background: transparent !important;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1) !important;
          padding: 0 0 14px 0 !important;
          margin-bottom: 16px !important;
        }
        html body .ant-modal-root .ant-modal.aura-explore-modal .ant-modal-body {
          background: transparent !important;
          color: #ffffff !important;
          padding: 0 !important;
        }
        html body .ant-modal-root .ant-modal.aura-explore-modal .ant-modal-title {
          color: #ffffff !important;
          font-weight: 800 !important;
        }
        html body .ant-modal-root .ant-modal.aura-explore-modal .ant-modal-close {
          color: rgba(255, 255, 255, 0.85) !important;
          background: rgba(255, 255, 255, 0.08) !important;
          border-radius: 999px !important;
          width: 32px !important;
          height: 32px !important;
          top: 18px !important;
          right: 20px !important;
        }
        html body .ant-modal-root .ant-modal.aura-explore-modal .ant-modal-close:hover {
          color: #ffffff !important;
          background: rgba(255, 255, 255, 0.18) !important;
        }
        html body .ant-modal-root .ant-modal.aura-explore-modal .ant-input-affix-wrapper {
          background: rgba(255, 255, 255, 0.08) !important;
          border: 1px solid rgba(255, 255, 255, 0.18) !important;
          border-radius: 12px !important;
          color: #ffffff !important;
          padding: 8px 12px !important;
        }
        html body .ant-modal-root .ant-modal.aura-explore-modal .ant-input-affix-wrapper:focus-within,
        html body .ant-modal-root .ant-modal.aura-explore-modal .ant-input-affix-wrapper-focused {
          border-color: ${accentColor} !important;
          background: rgba(255, 255, 255, 0.12) !important;
          box-shadow: 0 0 0 3px ${accentColor}30 !important;
        }
        html body .ant-modal-root .ant-modal.aura-explore-modal .ant-input-affix-wrapper > input.ant-input {
          background: transparent !important;
          color: #ffffff !important;
        }
        html body .ant-modal-root .ant-modal.aura-explore-modal .ant-input::placeholder {
          color: rgba(255, 255, 255, 0.55) !important;
        }
        html body .ant-modal-root .ant-modal.aura-explore-modal .ant-input-prefix,
        html body .ant-modal-root .ant-modal.aura-explore-modal .ant-input-clear-icon {
          color: rgba(255, 255, 255, 0.72) !important;
        }
        .aura-explore-grid::-webkit-scrollbar {
          width: 6px;
        }
        .aura-explore-grid::-webkit-scrollbar-track {
          background: rgba(255, 255, 255, 0.04);
          border-radius: 999px;
        }
        .aura-explore-grid::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.22);
          border-radius: 999px;
        }
        .aura-explore-grid::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.36);
        }
        .aura-explore-card {
          transition: transform 0.18s ease, background 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
        }
        .aura-explore-card:hover {
          transform: translateY(-2px);
          background: rgba(255, 255, 255, 0.12) !important;
          box-shadow: 0 12px 24px rgba(0, 0, 0, 0.35);
        }
      `}</style>

      {/* Ambient Atmospheric Glows */}
      {!loginUi.bg_image && (
        <>
          <div
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              width: 680,
              height: 680,
              borderRadius: '50%',
              background: `radial-gradient(circle, ${accentColor}30 0%, transparent 68%)`,
              filter: 'blur(72px)',
              pointerEvents: 'none'
            }}
          />
        </>
      )}

      {/* Fullscreen Concentric Circular Orbital Modules Ecosystem Behind Centered Form */}
      {showModulesShowcase && !isHorizontalFrame && renderOrbitalRingLayer(false)}

      {/* Main Content Layer Centered Dead-Center */}
      {isHorizontalFrame && showModulesShowcase ? (
        <div
          style={{
            position: 'relative',
            zIndex: 20,
            width: '100%',
            maxWidth: 1060,
            borderRadius: 26,
            background: isLightCanvas ? 'rgba(255,255,255,0.72)' : 'rgba(15, 23, 42, 0.62)',
            border: `1px solid ${isLightCanvas ? 'rgba(148,163,184,0.35)' : 'rgba(255,255,255,0.14)'}`,
            backdropFilter: 'blur(22px)',
            boxShadow: '0 28px 70px -15px rgba(0,0,0,0.45)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'center',
            padding: isPreview ? 16 : 28,
            gap: 24
          }}
        >
          <div style={{ flex: '1 1 420px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
            <h1 style={{ color: showcaseHeadingColor, fontSize: isPreview ? 20 : 26, fontWeight: 800, margin: '0 0 6px' }}>
              {loginUi.hero_title || DEFAULT_ADMIN_LOGIN_UI.hero_title}
            </h1>
            <p style={{ color: showcaseSubtextColor, fontSize: 13, maxWidth: 420, margin: '0 0 12px' }}>
              {loginUi.hero_subtitle || DEFAULT_ADMIN_LOGIN_UI.hero_subtitle}
            </p>
            <div style={{ height: isPreview ? 320 : 460, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'visible' }}>
              {renderOrbitalRingLayer(true)}
            </div>
          </div>
          <div style={{ flex: '0 1 428px', width: '100%', display: 'flex', justifyContent: 'center' }}>
            {renderSignInSurface()}
          </div>
        </div>
      ) : (
        <div
          style={{
            position: 'relative',
            zIndex: 20,
            width: '100%',
            maxWidth: 412,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center'
          }}
        >
          {/* Centered Sign-In Card */}
          {renderSignInSurface()}
        </div>
      )}

      {/* Corner Ecosystem Controls Pill (All / Active / Explore Drawer) */}
      {showModulesShowcase && !isHorizontalFrame && (
        <div
          style={{
            position: isPreview ? 'relative' : 'fixed',
            bottom: isPreview ? undefined : 18,
            right: isPreview ? undefined : 22,
            marginTop: isPreview ? 12 : 0,
            zIndex: 25,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 10px',
            borderRadius: 999,
            background: isLightCanvas ? 'rgba(255,255,255,0.88)' : 'rgba(15, 23, 42, 0.80)',
            border: `1px solid ${isLightCanvas ? 'rgba(148,163,184,0.35)' : 'rgba(148,163,184,0.24)'}`,
            backdropFilter: 'blur(14px)',
            boxShadow: '0 10px 28px rgba(0,0,0,0.28)'
          }}
        >
          <button
            type="button"
            onClick={() => setUserModuleFilter('all')}
            style={{
              cursor: 'pointer',
              borderRadius: 999,
              padding: '4px 10px',
              fontSize: 11.5,
              fontWeight: 700,
              border: 'none',
              background: moduleViewFilter === 'all' ? accentColor : 'transparent',
              color: moduleViewFilter === 'all' ? '#ffffff' : showcaseSubtextColor
            }}
          >
            All Aura ({enrichedModules.length})
          </button>
          <button
            type="button"
            onClick={() => setUserModuleFilter('active')}
            style={{
              cursor: 'pointer',
              borderRadius: 999,
              padding: '4px 10px',
              fontSize: 11.5,
              fontWeight: 700,
              border: 'none',
              background: moduleViewFilter === 'active' ? '#10b981' : 'transparent',
              color: moduleViewFilter === 'active' ? '#ffffff' : showcaseSubtextColor
            }}
          >
            Active ({activeModuleCount})
          </button>
          <button
            type="button"
            onClick={() => !isPreview && setExplorerOpen(true)}
            style={{
              cursor: 'pointer',
              borderRadius: 999,
              padding: '4px 11px',
              fontSize: 11.5,
              fontWeight: 700,
              border: `1px solid ${isLightCanvas ? '#cbd5e1' : 'rgba(148,163,184,0.32)'}`,
              background: 'transparent',
              color: showcaseHeadingColor,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5
            }}
          >
            <CompassOutlined /> Explore All
          </button>
        </div>
      )}

      {/* Searchable Modules Directory Modal */}
      <Modal
        className="aura-explore-modal"
        centered
        styles={{
          mask: {
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            background: 'rgba(2, 6, 23, 0.74)'
          },
          content: {
            background: 'linear-gradient(155deg, rgba(10, 16, 32, 0.98) 0%, rgba(15, 23, 42, 0.98) 55%, rgba(23, 37, 84, 0.97) 100%)',
            border: '1px solid rgba(255, 255, 255, 0.16)',
            borderRadius: 22,
            padding: '22px 24px',
            color: '#ffffff',
          },
          header: {
            background: 'transparent',
            borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
            padding: '0 0 14px 0',
            marginBottom: 16,
          },
          body: {
            background: 'transparent',
            color: '#ffffff',
            padding: 0,
          },
        }}
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, paddingRight: 32 }}>
            <span
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: `linear-gradient(135deg, ${accentColor}55, #6366f145)`,
                border: `1px solid ${accentColor}77`,
                color: '#ffffff',
                fontSize: 17,
                flexShrink: 0,
              }}
            >
              <CompassOutlined />
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ color: '#ffffff', fontSize: 16.5, fontWeight: 800, letterSpacing: '-0.01em' }}>
                  Aura ERP Ecosystem
                </span>
                <span
                  style={{
                    padding: '2px 10px',
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 700,
                    background: 'rgba(59, 130, 246, 0.22)',
                    border: '1px solid rgba(96, 165, 250, 0.35)',
                    color: '#bfdbfe',
                  }}
                >
                  {visibleModules.length} Modules
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'rgba(203, 213, 225, 0.78)', fontWeight: 500, marginTop: 1 }}>
                Unified multi-industry ERP directory &amp; active workspace availability
              </div>
            </div>
          </div>
        }
        open={explorerOpen}
        onCancel={() => setExplorerOpen(false)}
        footer={null}
        width={860}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <div style={{ flex: '1 1 260px' }}>
            <Input
              allowClear
              value={moduleSearch}
              onChange={(e) => setModuleSearch(e.target.value)}
              prefix={<SearchOutlined />}
              placeholder={t('search_modules', 'Search modules...')}
            />
          </div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: 4,
              borderRadius: 12,
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.14)'
            }}
          >
            <button
              type="button"
              onClick={() => setUserModuleFilter('all')}
              style={{
                cursor: 'pointer',
                border: 'none',
                borderRadius: 9,
                padding: '6px 13px',
                fontSize: 12,
                fontWeight: 700,
                color: moduleViewFilter === 'all' ? '#ffffff' : '#cbd5e1',
                background: moduleViewFilter === 'all' ? accentColor : 'transparent',
                transition: 'all 0.16s ease',
              }}
            >
              All ({enrichedModules.length})
            </button>
            <button
              type="button"
              onClick={() => setUserModuleFilter('active')}
              style={{
                cursor: 'pointer',
                border: 'none',
                borderRadius: 9,
                padding: '6px 13px',
                fontSize: 12,
                fontWeight: 700,
                color: moduleViewFilter === 'active' ? '#ffffff' : '#cbd5e1',
                background: moduleViewFilter === 'active' ? '#10b981' : 'transparent',
                transition: 'all 0.16s ease',
              }}
            >
              Active ({activeModuleCount})
            </button>
          </div>
        </div>
        {visibleModules.length === 0 ? (
          <div
            style={{
              padding: '44px 16px',
              textAlign: 'center',
              color: 'rgba(255, 255, 255, 0.72)',
              fontSize: 13.5,
              fontWeight: 600,
              borderRadius: 14,
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px dashed rgba(255, 255, 255, 0.16)'
            }}
          >
            No modules match "{moduleSearch}"
          </div>
        ) : (
          <div
            className="aura-explore-grid"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(186px, 1fr))',
              gap: 11,
              maxHeight: 440,
              overflowY: 'auto',
              paddingRight: 6
            }}
          >
            {visibleModules.map((mod) => {
              const cardAccent = mod.accent || accentColor || '#3b82f6';
              return (
                <div
                  key={mod.key}
                  className="aura-explore-card"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 11,
                    padding: '11px 13px',
                    borderRadius: 14,
                    background: mod.isActive
                      ? 'linear-gradient(145deg, rgba(255, 255, 255, 0.085), rgba(255, 255, 255, 0.04))'
                      : 'rgba(255, 255, 255, 0.03)',
                    border: `1px solid ${mod.isActive ? `${cardAccent}55` : 'rgba(255, 255, 255, 0.11)'}`,
                    boxShadow: mod.isActive ? 'inset 0 1px 0 rgba(255, 255, 255, 0.06)' : 'none',
                    opacity: mod.isActive ? 1 : 0.78
                  }}
                >
                  <span
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 10,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: `${cardAccent}28`,
                      border: `1px solid ${cardAccent}55`,
                      color: '#f8fafc',
                      fontSize: 16,
                      flexShrink: 0,
                      boxShadow: `0 4px 12px -2px ${cardAccent}40`,
                    }}
                  >
                    {renderErpModuleIcon(mod.iconKey)}
                  </span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: 13,
                        color: '#f8fafc',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {mod.label}
                    </div>
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        marginTop: 3,
                        padding: '1px 7px',
                        borderRadius: 999,
                        background: mod.isActive ? 'rgba(16, 185, 129, 0.14)' : 'rgba(148, 163, 184, 0.14)',
                        fontSize: 10.5,
                        fontWeight: 700,
                        color: mod.isActive ? '#34d399' : '#cbd5e1'
                      }}
                    >
                      <span
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: '50%',
                          background: mod.isActive ? '#34d399' : '#94a3b8',
                          boxShadow: mod.isActive ? '0 0 8px #34d399' : 'none'
                        }}
                      />
                      {mod.isActive ? 'Enabled' : 'Available'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      {/* Forgot Password Modal */}
      <Modal
        title={t('reset_password', 'Reset Password')}
        open={forgotModalVisible}
        onCancel={() => {
          setForgotModalVisible(false);
          setForgotSuccess(null);
        }}
        onOk={handleForgotSubmit}
        okText={t('send_reset_code', 'Send Reset Code')}
        okButtonProps={{ style: { background: accentColor, borderColor: accentColor } }}
      >
        <Paragraph type="secondary" style={{ fontSize: 13, marginTop: 12 }}>
          {t('reset_password_desc', 'Enter the registered email associated with your user account. We will issue a verification code.')}
        </Paragraph>
        {forgotSuccess ? (
          <Alert type="success" message={forgotSuccess} showIcon />
        ) : (
          <Input
            size="large"
            placeholder="admin@aurasupply.com"
            value={forgotEmail}
            onChange={(e) => setForgotEmail(e.target.value)}
            style={{ borderRadius: 8, marginTop: 8 }}
          />
        )}
      </Modal>
    </div>
  );
};

export default ModernAuraLogin;
