import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import axios from 'axios';

// Ensure all Axios HTTP requests carry secure cookies across origins
axios.defaults.withCredentials = true;

// Storage Keys
const ADMIN_KEYS = {
  token: 'aura_admin_token',
  user: 'aura_admin_user',
  activity: 'aura_admin_last_activity'
};

const WEB_KEYS = {
  token: 'aura_web_token',
  user: 'aura_web_user',
  activity: 'aura_web_last_activity'
};

const POLICY_STORAGE_KEY = 'aura_session_policy_v1';
const LOGOUT_EVENT_KEY = 'aura_session_logout_event_v1';

// Default Inactivity Idle Policy: Disabled by default (extended to 24 hours)
const DEFAULT_SESSION_POLICY = {
  autoLogoutEnabled: false,
  timeoutMinutes: 1440,
  timeoutSeconds: 86400,
  warningSeconds: 60,
  effectiveWarningSeconds: 60
};

function normalizePolicy(raw) {
  if (!raw || typeof raw !== 'object') return DEFAULT_SESSION_POLICY;
  const autoLogoutEnabled = raw.autoLogoutEnabled === undefined
    ? false
    : Boolean(raw.autoLogoutEnabled);
  let timeoutMinutes = Number(raw.timeoutMinutes);
  if (!Number.isFinite(timeoutMinutes) || timeoutMinutes < 1) {
    timeoutMinutes = DEFAULT_SESSION_POLICY.timeoutMinutes;
  }
  timeoutMinutes = Math.min(1440, Math.max(1, Math.round(timeoutMinutes)));

  let warningSeconds = Number(raw.warningSeconds);
  if (!Number.isFinite(warningSeconds) || warningSeconds < 10) {
    warningSeconds = DEFAULT_SESSION_POLICY.warningSeconds;
  }
  warningSeconds = Math.min(300, Math.max(10, Math.round(warningSeconds)));

  const timeoutSeconds = timeoutMinutes * 60;
  const effectiveWarningSeconds = Math.min(warningSeconds, Math.max(10, Math.floor(timeoutSeconds / 2)));

  return {
    autoLogoutEnabled,
    timeoutMinutes,
    timeoutSeconds,
    warningSeconds,
    effectiveWarningSeconds
  };
}

function readCachedPolicy() {
  try {
    const raw = localStorage.getItem(POLICY_STORAGE_KEY);
    return raw ? normalizePolicy(JSON.parse(raw)) : DEFAULT_SESSION_POLICY;
  } catch {
    return DEFAULT_SESSION_POLICY;
  }
}

function mapCodeToLogoutReason(code) {
  const normalized = String(code || '').toUpperCase();
  if (normalized === 'INACTIVITY_TIMEOUT' || normalized === 'SESSION_INACTIVE') return 'inactivity';
  if (normalized === 'REVOKED') return 'revoked';
  if (normalized === 'EXPIRED' || normalized === 'TOKEN_EXPIRED') return 'expired';
  return null;
}

// Helper to verify if JWT string is expired or malformed
const isTokenExpired = (rawToken) => {
  if (!rawToken || typeof rawToken !== 'string') return true;
  try {
    const parts = rawToken.split('.');
    if (parts.length !== 3) return false;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    const decoded = JSON.parse(jsonPayload);
    if (decoded && decoded.exp) {
      return Date.now() >= decoded.exp * 1000;
    }
    return false;
  } catch {
    return true;
  }
};

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const location = useLocation();
  const isAdminArea = location.pathname.startsWith('/admins') || location.pathname.startsWith('/pos');

  // --------------------------------------------------------------------------
  // 1. Admin Authentication State (aura_admin_*)
  // --------------------------------------------------------------------------
  const [adminToken, setAdminToken] = useState(() => {
    const saved = localStorage.getItem(ADMIN_KEYS.token) || (!localStorage.getItem(WEB_KEYS.token) ? localStorage.getItem('token') : null);
    if (!saved || isTokenExpired(saved)) {
      localStorage.removeItem(ADMIN_KEYS.token);
      localStorage.removeItem(ADMIN_KEYS.user);
      return null;
    }
    return saved;
  });

  const [adminUser, setAdminUser] = useState(() => {
    try {
      const savedToken = localStorage.getItem(ADMIN_KEYS.token) || (!localStorage.getItem(WEB_KEYS.token) ? localStorage.getItem('token') : null);
      if (!savedToken || isTokenExpired(savedToken)) return null;
      const savedUser = localStorage.getItem(ADMIN_KEYS.user) || (!localStorage.getItem(WEB_KEYS.user) ? localStorage.getItem('user') : null);
      return savedUser ? JSON.parse(savedUser) : null;
    } catch {
      return null;
    }
  });

  // --------------------------------------------------------------------------
  // 2. Website Customer Authentication State (aura_web_*)
  // --------------------------------------------------------------------------
  const [webToken, setWebToken] = useState(() => {
    const saved = localStorage.getItem(WEB_KEYS.token);
    if (!saved || isTokenExpired(saved)) {
      localStorage.removeItem(WEB_KEYS.token);
      localStorage.removeItem(WEB_KEYS.user);
      return null;
    }
    return saved;
  });

  const [webUser, setWebUser] = useState(() => {
    try {
      const savedToken = localStorage.getItem(WEB_KEYS.token);
      if (!savedToken || isTokenExpired(savedToken)) return null;
      const savedUser = localStorage.getItem(WEB_KEYS.user);
      return savedUser ? JSON.parse(savedUser) : null;
    } catch {
      return null;
    }
  });

  const [loadingSession, setLoadingSession] = useState(true);
  const [sessionPolicy, setSessionPolicy] = useState(() => readCachedPolicy());
  const [inactivityWarningOpen, setInactivityWarningOpen] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  const lastWriteRef = useRef(0);
  const lastHeartbeatRef = useRef(0);
  const warningOpenRef = useRef(false);
  const logoutInProgressRef = useRef(false);
  const pathnameRef = useRef(location.pathname);

  useEffect(() => {
    warningOpenRef.current = inactivityWarningOpen;
  }, [inactivityWarningOpen]);

  useEffect(() => {
    pathnameRef.current = location.pathname;
  }, [location.pathname]);

  const applySessionPolicy = useCallback((rawPolicy) => {
    if (!rawPolicy || typeof rawPolicy !== 'object') return;
    const normalized = normalizePolicy(rawPolicy);
    setSessionPolicy(normalized);
    try {
      localStorage.setItem(POLICY_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const refreshSessionPolicy = useCallback(async () => {
    try {
      const res = await axios.get('/api/auth/session-policy', {
        headers: { 'x-session-check': '1', 'x-no-activity-touch': '1' }
      });
      const fetched = res.data?.policy || res.data?.data;
      if (fetched) {
        const normalized = normalizePolicy(fetched);
        applySessionPolicy(normalized);
        return normalized;
      }
    } catch {
      // Keep cached policy on network failure
    }
    return null;
  }, [applySessionPolicy]);

  // Update Authorization header according to current section
  useEffect(() => {
    const activeToken = isAdminArea ? adminToken : (webToken || adminToken);
    if (activeToken) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${activeToken}`;
      localStorage.setItem('token', activeToken);
    } else {
      delete axios.defaults.headers.common['Authorization'];
      localStorage.removeItem('token');
    }
  }, [isAdminArea, adminToken, webToken]);

  // Active user depending on current section
  const user = isAdminArea ? adminUser : (webUser || adminUser);
  const token = isAdminArea ? adminToken : (webToken || adminToken);
  const effectiveUser = user?.user ? { ...user.user, ...user } : user;

  // Group Permissions ($this->GP in CodeIgniter 3)
  const GP = effectiveUser?.GP || effectiveUser?.permissionsMap || {};

  // Role flags matching CodeIgniter 3 MY_Controller
  const roleName = (effectiveUser?.group_name || effectiveUser?.role || effectiveUser?.group?.name || '').toLowerCase();
  const effectiveGroupId = Number(effectiveUser?.group_id || effectiveUser?.group?.id || 0);
  const effectiveLevel = Number(effectiveUser?.level || effectiveUser?.group?.level || 0);

  const isOwner = Boolean(
    effectiveGroupId === 1 ||
    effectiveLevel === 1 ||
    roleName === 'owner' ||
    effectiveUser?.Owner ||
    effectiveUser?.username === 'admin'
  );
  const isAdmin = Boolean(
    effectiveGroupId === 2 ||
    effectiveLevel === 2 ||
    roleName === 'admin' ||
    effectiveUser?.Admin
  );
  const isStore = Boolean(roleName === 'store' || effectiveUser?.Store);
  const isSupplier = Boolean(roleName === 'supplier' || effectiveUser?.Supplier);
  const isCustomer = Boolean(
    !isOwner && !isAdmin && (
      roleName === 'customer' ||
      effectiveUser?.Customer ||
      effectiveGroupId === 4
    )
  );
  const isSalesman = Boolean(
    roleName === 'salesman' ||
    roleName === 'sale-agents' ||
    roleName === 'saleman' ||
    effectiveUser?.Salesman
  );

  const isStaffOrAdmin = Boolean(
    effectiveUser &&
    !isCustomer &&
    roleName !== 'customer' &&
    effectiveGroupId !== 4 &&
    (
      isOwner ||
      isAdmin ||
      isStore ||
      isSalesman ||
      isSupplier ||
      Boolean(effectiveUser?.allow_admin_login) ||
      ['owner', 'admin', 'branch', 'salesman', 'employee', 'audit', 'account', 'cashier', 'stock', 'shop', 'store'].includes(roleName) ||
      (effectiveGroupId > 0 && effectiveGroupId !== 4)
    )
  );
  const canAccessOperationsPortal = isStaffOrAdmin;

  /**
   * Authoritative Per-User Permission Check (Owner -> Per-User Overrides -> Role Group)
   * Synced with backend accessControl.service.js (including AURA_v1 aliases & deny-wins rules)
   */
  const hasPermission = useCallback((permissionKey) => {
    if (!effectiveUser) return false;
    if (isOwner) return true;
    if (!permissionKey) return false;

    const ALIAS_MAP = {
      'pos-cancel_item': ['remove_item'],
      'remove_item': ['pos-cancel_item'],
      'pos-change_price': ['edit_price'],
      'edit_price': ['pos-change_price'],
      'pos-close_table': ['close_table'],
      'close_table': ['pos-close_table'],
      'pos-settings': ['pos_settings'],
      'pos_settings': ['pos-settings'],
      'pos-printers': ['list_printers'],
      'list_printers': ['pos-printers'],
    };

    const candidates = [permissionKey, ...(ALIAS_MAP[permissionKey] || [])];
    const overrides = effectiveUser?.userOverrides || {};

    // 1. Explicit per-user DENY always wins
    for (const k of candidates) {
      if (overrides[k] === 'deny' || GP?.[k] === 0 || GP?.[k] === false) {
        return false;
      }
    }

    // 2. Explicit per-user ALLOW
    for (const k of candidates) {
      if (overrides[k] === 'allow') {
        return true;
      }
    }

    // 3. Authoritative effective permissions array / GP map from server
    const permsArr = Array.isArray(effectiveUser?.permissions) ? effectiveUser.permissions : null;
    for (const k of candidates) {
      if (GP && (GP[k] === 1 || GP[k] === true || GP[k] === '1')) {
        return true;
      }
      if (permsArr && permsArr.includes(k)) {
        return true;
      }
    }
    return false;
  }, [effectiveUser, isOwner, GP]);

  const hasAnyPermission = useCallback((...keys) => {
    return keys.flat().some((k) => hasPermission(k));
  }, [hasPermission]);

  const hasAllPermissions = useCallback((...keys) => {
    return keys.flat().every((k) => hasPermission(k));
  }, [hasPermission]);

  const refreshUserPermissions = useCallback(async () => {
    const activeToken = adminToken || localStorage.getItem(ADMIN_KEYS.token);
    if (!activeToken) return null;
    try {
      const res = await axios.get('/api/admin/auth/session?silent=1', {
        headers: {
          Authorization: `Bearer ${activeToken}`,
          'x-session-check': '1',
          'x-no-activity-touch': '1'
        }
      });
      if (res.data?.data) {
        const payload = res.data.data;
        const userObj = payload.user || payload.profile || payload;
        const enrichedUser = {
          ...userObj,
          GP: res.data.GP || payload.GP || userObj.GP || {},
          permissions: res.data.permissions || payload.permissions || userObj.permissions || [],
          userOverrides: res.data.userOverrides || payload.userOverrides || userObj.userOverrides || {},
          branches: res.data.branches || payload.branches || userObj.branches || []
        };
        setAdminUser(enrichedUser);
        localStorage.setItem(ADMIN_KEYS.user, JSON.stringify(enrichedUser));
        localStorage.setItem('user', JSON.stringify(enrichedUser));
        return enrichedUser;
      }
    } catch {
      // Ignore refresh errors
    }
    return null;
  }, [adminToken]);

  // --------------------------------------------------------------------------
  // Admin Login & Logout Methods
  // --------------------------------------------------------------------------
  const loginAdmin = useCallback((authPayload) => {
    const rawToken = authPayload?.token || authPayload?.access_token || authPayload?.data?.token;
    const rawUser = authPayload?.user || authPayload?.profile || authPayload?.data?.user || authPayload;
    const rawPolicy = authPayload?.sessionPolicy || authPayload?.data?.sessionPolicy;
    const now = Date.now();

    logoutInProgressRef.current = false;
    setInactivityWarningOpen(false);
    setRemainingSeconds(0);

    if (rawPolicy) {
      applySessionPolicy(rawPolicy);
    }

    if (rawToken) {
      setAdminToken(rawToken);
      localStorage.setItem(ADMIN_KEYS.token, rawToken);
      localStorage.setItem(ADMIN_KEYS.activity, String(now));
      localStorage.setItem('token', rawToken);
      lastWriteRef.current = now;
      lastHeartbeatRef.current = now;
      axios.defaults.headers.common['Authorization'] = `Bearer ${rawToken}`;
    }

    if (rawUser) {
      setAdminUser(rawUser);
      localStorage.setItem(ADMIN_KEYS.user, JSON.stringify(rawUser));
      localStorage.setItem('user', JSON.stringify(rawUser));
    }
  }, [applySessionPolicy]);

  const logoutAdmin = useCallback(async (reason = null, options = {}) => {
    if (logoutInProgressRef.current) return;
    logoutInProgressRef.current = true;
    setInactivityWarningOpen(false);
    setRemainingSeconds(0);

    const effectiveReason = reason || 'manual';
    const { skipServerCall = false } = options;

    try {
      const activeToken = adminToken || localStorage.getItem(ADMIN_KEYS.token);
      if (activeToken && !skipServerCall) {
        await axios.post('/api/admin/auth/logout', { reason: effectiveReason }, {
          headers: {
            Authorization: `Bearer ${activeToken}`,
            'x-session-check': '1'
          }
        }).catch(() => {});
      }
    } catch {
      // Ignore network errors
    } finally {
      setAdminUser(null);
      setAdminToken(null);
      localStorage.removeItem(ADMIN_KEYS.token);
      localStorage.removeItem(ADMIN_KEYS.user);
      localStorage.removeItem(ADMIN_KEYS.activity);
      localStorage.removeItem('aura_emenu_cart_v2');

      // Broadcast logout across other open browser tabs
      try {
        localStorage.setItem(LOGOUT_EVENT_KEY, JSON.stringify({
          area: 'admin',
          reason: effectiveReason,
          ts: Date.now()
        }));
      } catch {
        // Ignore storage errors
      }

      const reasonQuery = reason ? `?reason=${encodeURIComponent(reason)}` : '';
      const currentPath = window.location.pathname;
      if ((currentPath.startsWith('/admins') || currentPath.startsWith('/pos')) && !currentPath.startsWith('/admins/login')) {
        window.location.href = `/admins/login${reasonQuery}`;
      } else {
        logoutInProgressRef.current = false;
      }
    }
  }, [adminToken]);

  // --------------------------------------------------------------------------
  // Website Login & Logout Methods
  // --------------------------------------------------------------------------
  const loginWeb = useCallback((authPayload) => {
    const rawToken = authPayload?.token || authPayload?.access_token || authPayload?.data?.token;
    const rawUser = authPayload?.user || authPayload?.profile || authPayload?.data?.user || authPayload;
    const rawPolicy = authPayload?.sessionPolicy || authPayload?.data?.sessionPolicy;
    const now = Date.now();

    logoutInProgressRef.current = false;
    setInactivityWarningOpen(false);
    setRemainingSeconds(0);

    if (rawPolicy) {
      applySessionPolicy(rawPolicy);
    }

    if (rawToken) {
      setWebToken(rawToken);
      localStorage.setItem(WEB_KEYS.token, rawToken);
      localStorage.setItem(WEB_KEYS.activity, String(now));
      lastWriteRef.current = now;
      lastHeartbeatRef.current = now;
      if (!window.location.pathname.startsWith('/admins')) {
        localStorage.setItem('token', rawToken);
        axios.defaults.headers.common['Authorization'] = `Bearer ${rawToken}`;
      }
    }

    if (rawUser) {
      setWebUser(rawUser);
      localStorage.setItem(WEB_KEYS.user, JSON.stringify(rawUser));
      if (!window.location.pathname.startsWith('/admins')) {
        localStorage.setItem('user', JSON.stringify(rawUser));
      }
    }
  }, [applySessionPolicy]);

  const logoutWeb = useCallback(async (reason = null, options = {}) => {
    if (logoutInProgressRef.current) return;
    logoutInProgressRef.current = true;
    setInactivityWarningOpen(false);
    setRemainingSeconds(0);

    const effectiveReason = reason || 'manual';
    const { skipServerCall = false } = options;

    try {
      const activeToken = webToken || localStorage.getItem(WEB_KEYS.token);
      if (activeToken && !skipServerCall) {
        await axios.post('/api/web/auth/logout', { reason: effectiveReason }, {
          headers: {
            Authorization: `Bearer ${activeToken}`,
            'x-session-check': '1'
          }
        }).catch(() => {});
      }
    } catch {
      // Ignore network errors
    } finally {
      setWebUser(null);
      setWebToken(null);
      localStorage.removeItem(WEB_KEYS.token);
      localStorage.removeItem(WEB_KEYS.user);
      localStorage.removeItem(WEB_KEYS.activity);

      try {
        localStorage.setItem(LOGOUT_EVENT_KEY, JSON.stringify({
          area: 'web',
          reason: effectiveReason,
          ts: Date.now()
        }));
      } catch {
        // Ignore storage errors
      }

      const reasonQuery = reason ? `?reason=${encodeURIComponent(reason)}` : '';
      const currentPath = window.location.pathname;
      if (!currentPath.startsWith('/admins') && currentPath !== '/login') {
        window.location.href = `/login${reasonQuery}`;
      } else {
        logoutInProgressRef.current = false;
      }
    }
  }, [webToken]);

  // Unified login & logout for backward compatibility
  const login = useCallback((authPayload) => {
    const isCustomerAccount = authPayload?.role === 'customer' || authPayload?.group_id === 4 || authPayload?.user?.role === 'customer';
    if (isCustomerAccount) {
      loginWeb(authPayload);
    } else {
      loginAdmin(authPayload);
    }
  }, [loginWeb, loginAdmin]);

  const logout = useCallback(async (reason = null) => {
    if (window.location.pathname.startsWith('/admins') || window.location.pathname.startsWith('/pos')) {
      await logoutAdmin(reason);
    } else {
      await logoutWeb(reason);
    }
  }, [logoutAdmin, logoutWeb]);

  /**
   * Explicitly extend active session (called from SessionTimeoutModal "Stay Signed In")
   */
  const extendSession = useCallback(async () => {
    const now = Date.now();
    const storageKey = isAdminArea ? ADMIN_KEYS.activity : WEB_KEYS.activity;
    localStorage.setItem(storageKey, String(now));
    lastWriteRef.current = now;
    lastHeartbeatRef.current = now;
    setInactivityWarningOpen(false);
    setRemainingSeconds(sessionPolicy.timeoutSeconds);

    const activeToken = isAdminArea ? adminToken : (webToken || adminToken);
    if (!activeToken) return;

    const heartbeatUrl = isAdminArea ? '/api/admin/auth/activity' : '/api/web/auth/activity';
    try {
      const res = await axios.post(heartbeatUrl, {}, {
        headers: { Authorization: `Bearer ${activeToken}` }
      });
      const latestPolicy = res.data?.sessionPolicy || res.data?.data?.sessionPolicy;
      if (latestPolicy) {
        applySessionPolicy(latestPolicy);
      }
    } catch (err) {
      const code = err?.response?.data?.code;
      const reason = mapCodeToLogoutReason(code);
      if (err?.response?.status === 401 && reason) {
        if (isAdminArea) {
          logoutAdmin(reason, { skipServerCall: true });
        } else {
          logoutWeb(reason, { skipServerCall: true });
        }
      }
    }
  }, [isAdminArea, adminToken, webToken, sessionPolicy.timeoutSeconds, applySessionPolicy, logoutAdmin, logoutWeb]);

  // --------------------------------------------------------------------------
  // 3. Global Axios 401 Interceptor (Handles Server-Side Inactivity / Remote Revoke)
  // --------------------------------------------------------------------------
  useEffect(() => {
    const interceptorId = axios.interceptors.response.use(
      (response) => response,
      (error) => {
        const status = error?.response?.status;
        const code = error?.response?.data?.code;
        const reqUrl = String(error?.config?.url || '');
        const isSilentCheck = error?.config?.headers?.['x-session-check'] === '1';

        if (
          status === 401 &&
          !isSilentCheck &&
          !reqUrl.includes('/auth/login') &&
          !reqUrl.includes('/auth/logout') &&
          !reqUrl.includes('/admin/login')
        ) {
          const reason = mapCodeToLogoutReason(code);
          if (reason) {
            const path = pathnameRef.current || window.location.pathname;
            const onLoginRoute = path.startsWith('/admins/login') || path === '/login';
            if (!onLoginRoute) {
              if (path.startsWith('/admins') || path.startsWith('/pos')) {
                logoutAdmin(reason, { skipServerCall: true });
              } else if (webToken) {
                logoutWeb(reason, { skipServerCall: true });
              }
            }
          }
        }
        return Promise.reject(error);
      }
    );

    return () => {
      axios.interceptors.response.eject(interceptorId);
    };
  }, [logoutAdmin, logoutWeb, webToken]);

  // --------------------------------------------------------------------------
  // 4. Cross-Tab Synchronization (Activity, Policy Updates & Instant Logout)
  // --------------------------------------------------------------------------
  useEffect(() => {
    const handleStorageChange = (e) => {
      if (!e.key) return;

      if (e.key === POLICY_STORAGE_KEY && e.newValue) {
        try {
          setSessionPolicy(normalizePolicy(JSON.parse(e.newValue)));
        } catch {
          // Ignore malformed policy
        }
        return;
      }

      if (e.key === ADMIN_KEYS.activity && isAdminArea && e.newValue) {
        // Another tab recorded user activity -> dismiss countdown warning
        setInactivityWarningOpen(false);
        return;
      }

      if (e.key === WEB_KEYS.activity && !isAdminArea && e.newValue) {
        setInactivityWarningOpen(false);
        return;
      }

      if (e.key === LOGOUT_EVENT_KEY && e.newValue) {
        try {
          const payload = JSON.parse(e.newValue);
          const reasonQuery = payload.reason ? `?reason=${encodeURIComponent(payload.reason)}` : '';
          if (payload.area === 'admin') {
            setAdminUser(null);
            setAdminToken(null);
            setInactivityWarningOpen(false);
            if ((window.location.pathname.startsWith('/admins') || window.location.pathname.startsWith('/pos')) && !window.location.pathname.startsWith('/admins/login')) {
              window.location.href = `/admins/login${reasonQuery}`;
            }
          } else if (payload.area === 'web') {
            setWebUser(null);
            setWebToken(null);
            setInactivityWarningOpen(false);
            if (!window.location.pathname.startsWith('/admins') && window.location.pathname !== '/login') {
              window.location.href = `/login${reasonQuery}`;
            }
          }
        } catch {
          // Ignore parse errors
        }
        return;
      }

      if (e.key === ADMIN_KEYS.token && e.newValue === null) {
        setAdminUser(null);
        setAdminToken(null);
        setInactivityWarningOpen(false);
      } else if (e.key === WEB_KEYS.token && e.newValue === null) {
        setWebUser(null);
        setWebToken(null);
        setInactivityWarningOpen(false);
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [isAdminArea]);

  // --------------------------------------------------------------------------
  // 5. Automatic Logout After Inactivity Tracker + Live Warning Countdown
  // --------------------------------------------------------------------------
  const isLoginRoute = location.pathname.startsWith('/admins/login') || location.pathname === '/login';
  const activeTrackedToken = isAdminArea ? adminToken : webToken;
  const effectiveWarningOpen = Boolean(
    inactivityWarningOpen && activeTrackedToken && !isLoginRoute && sessionPolicy.autoLogoutEnabled
  );

  useEffect(() => {
    warningOpenRef.current = effectiveWarningOpen;
  }, [effectiveWarningOpen]);

  useEffect(() => {
    if (!activeTrackedToken || isLoginRoute || !sessionPolicy.autoLogoutEnabled) {
      return;
    }

    const storageKey = isAdminArea ? ADMIN_KEYS.activity : WEB_KEYS.activity;
    const timeoutMs = sessionPolicy.timeoutSeconds * 1000;
    const warningSec = sessionPolicy.effectiveWarningSeconds;
    const heartbeatIntervalMs = Math.min(60000, Math.max(15000, Math.floor(timeoutMs / 3)));

    // Ensure timestamp exists without wiping an existing idle timestamp
    if (!localStorage.getItem(storageKey)) {
      localStorage.setItem(storageKey, String(Date.now()));
    }

    const handleUserInteraction = () => {
      // While the warning modal is visible, require an explicit click on "Stay Signed In"
      if (warningOpenRef.current) return;

      const now = Date.now();
      if (now - lastWriteRef.current >= 1000) {
        lastWriteRef.current = now;
        localStorage.setItem(storageKey, String(now));
      }

      if (now - lastHeartbeatRef.current >= heartbeatIntervalMs) {
        lastHeartbeatRef.current = now;
        const heartbeatUrl = isAdminArea ? '/api/admin/auth/activity' : '/api/web/auth/activity';
        axios.post(heartbeatUrl, {}, {
          headers: { Authorization: `Bearer ${activeTrackedToken}` }
        }).then((res) => {
          const latestPolicy = res.data?.sessionPolicy || res.data?.data?.sessionPolicy;
          if (latestPolicy) {
            applySessionPolicy(latestPolicy);
          }
        }).catch(() => {});
      }
    };

    const activityEvents = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'pointerdown'];
    activityEvents.forEach((ev) => window.addEventListener(ev, handleUserInteraction, { passive: true }));

    // 1-second ticker for exact warning countdown & automatic disconnect
    const intervalId = setInterval(() => {
      const now = Date.now();
      const rawLast = Number(localStorage.getItem(storageKey));
      const lastActivity = Number.isFinite(rawLast) && rawLast > 0 ? rawLast : now;
      const idleMs = Math.max(0, now - lastActivity);
      const remainMs = timeoutMs - idleMs;
      const remainSec = Math.max(0, Math.ceil(remainMs / 1000));

      if (remainMs <= 0) {
        setInactivityWarningOpen(false);
        setRemainingSeconds(0);
        if (isAdminArea && adminToken) {
          logoutAdmin('inactivity');
        } else if (!isAdminArea && webToken) {
          logoutWeb('inactivity');
        }
        return;
      }

      if (remainSec <= warningSec) {
        setRemainingSeconds(remainSec);
        if (!warningOpenRef.current) {
          setInactivityWarningOpen(true);
        }
      } else if (warningOpenRef.current) {
        setInactivityWarningOpen(false);
      }
    }, 1000);

    return () => {
      activityEvents.forEach((ev) => window.removeEventListener(ev, handleUserInteraction));
      clearInterval(intervalId);
    };
  }, [
    activeTrackedToken,
    adminToken,
    webToken,
    isAdminArea,
    isLoginRoute,
    sessionPolicy.autoLogoutEnabled,
    sessionPolicy.timeoutSeconds,
    sessionPolicy.effectiveWarningSeconds,
    applySessionPolicy,
    logoutAdmin,
    logoutWeb
  ]);

  // --------------------------------------------------------------------------
  // 6. Session Revalidation & Policy Sync on Mount (Handles Refreshes & Reopens)
  // --------------------------------------------------------------------------
  useEffect(() => {
    let isMounted = true;

    const initSessions = async () => {
      // Load live inactivity policy first
      const livePolicy = (await refreshSessionPolicy()) || readCachedPolicy();
      const timeoutMs = livePolicy.timeoutSeconds * 1000;
      const now = Date.now();

      // 1. Validate Admin Session
      const savedAdminToken = localStorage.getItem(ADMIN_KEYS.token);
      if (savedAdminToken && !isTokenExpired(savedAdminToken)) {
        const savedAdminActivity = Number(localStorage.getItem(ADMIN_KEYS.activity));
        if (livePolicy.autoLogoutEnabled && savedAdminActivity > 0 && now - savedAdminActivity >= timeoutMs) {
          if (isMounted) {
            setLoadingSession(false);
            await logoutAdmin('inactivity');
          }
          return;
        }
        if (!savedAdminActivity) {
          localStorage.setItem(ADMIN_KEYS.activity, String(now));
        }

        try {
          const res = await axios.get('/api/admin/auth/session?silent=1', {
            headers: {
              Authorization: `Bearer ${savedAdminToken}`,
              'x-session-check': '1',
              'x-no-activity-touch': '1'
            }
          });

          if (res.data?.sessionPolicy) {
            applySessionPolicy(res.data.sessionPolicy);
          }

          if (res.data?.authenticated === false || (!res.data?.success && !res.data?.status)) {
            if (isMounted) {
              const reason = mapCodeToLogoutReason(res.data?.code);
              setAdminUser(null);
              setAdminToken(null);
              localStorage.removeItem(ADMIN_KEYS.token);
              localStorage.removeItem(ADMIN_KEYS.user);
              localStorage.removeItem(ADMIN_KEYS.activity);

              const currentPath = window.location.pathname;
              if (reason && (currentPath.startsWith('/admins') || currentPath.startsWith('/pos')) && !currentPath.startsWith('/admins/login')) {
                window.location.href = `/admins/login?reason=${encodeURIComponent(reason)}`;
                return;
              }
            }
          } else if (res.data?.data) {
            const payload = res.data.data;
            const userObj = payload.user || payload.profile || payload;
            const enrichedUser = {
              ...userObj,
              GP: res.data.GP || payload.GP || userObj.GP || {},
              permissions: res.data.permissions || payload.permissions || userObj.permissions || [],
              userOverrides: res.data.userOverrides || payload.userOverrides || userObj.userOverrides || {},
              branches: res.data.branches || payload.branches || userObj.branches || []
            };
            if (isMounted) {
              setAdminUser(enrichedUser);
              localStorage.setItem(ADMIN_KEYS.user, JSON.stringify(enrichedUser));
            }
          }
        } catch (err) {
          const isExplicitUnauthorized = err?.response?.status === 401 || err?.response?.status === 403;
          if (isExplicitUnauthorized && isMounted) {
            const reason = mapCodeToLogoutReason(err?.response?.data?.code);
            setAdminUser(null);
            setAdminToken(null);
            localStorage.removeItem(ADMIN_KEYS.token);
            localStorage.removeItem(ADMIN_KEYS.user);
            localStorage.removeItem(ADMIN_KEYS.activity);
            const currentPath = window.location.pathname;
            if (reason && (currentPath.startsWith('/admins') || currentPath.startsWith('/pos')) && !currentPath.startsWith('/admins/login')) {
              window.location.href = `/admins/login?reason=${encodeURIComponent(reason)}`;
              return;
            }
          }
        }
      }

      // 2. Validate Website Customer Session
      const savedWebToken = localStorage.getItem(WEB_KEYS.token);
      if (savedWebToken && !isTokenExpired(savedWebToken)) {
        const savedWebActivity = Number(localStorage.getItem(WEB_KEYS.activity));
        if (livePolicy.autoLogoutEnabled && savedWebActivity > 0 && now - savedWebActivity >= timeoutMs) {
          if (isMounted) {
            setLoadingSession(false);
            await logoutWeb('inactivity');
          }
          return;
        }
        if (!savedWebActivity) {
          localStorage.setItem(WEB_KEYS.activity, String(now));
        }

        try {
          const res = await axios.get('/api/web/auth/session?silent=1', {
            headers: {
              Authorization: `Bearer ${savedWebToken}`,
              'x-session-check': '1',
              'x-no-activity-touch': '1'
            }
          });

          const webPolicy = res.data?.sessionPolicy || res.data?.data?.sessionPolicy;
          if (webPolicy) {
            applySessionPolicy(webPolicy);
          }

          if (res.data?.authenticated === false || (!res.data?.success && !res.data?.status)) {
            if (isMounted) {
              const reason = mapCodeToLogoutReason(res.data?.code);
              setWebUser(null);
              setWebToken(null);
              localStorage.removeItem(WEB_KEYS.token);
              localStorage.removeItem(WEB_KEYS.user);
              localStorage.removeItem(WEB_KEYS.activity);
              const currentPath = window.location.pathname;
              if (reason && !currentPath.startsWith('/admins') && currentPath !== '/login') {
                window.location.href = `/login?reason=${encodeURIComponent(reason)}`;
                return;
              }
            }
          } else if (res.data?.data) {
            const payload = res.data.data;
            const userObj = payload.user || payload.profile || payload;
            if (isMounted) {
              setWebUser(userObj);
              localStorage.setItem(WEB_KEYS.user, JSON.stringify(userObj));
            }
          }
        } catch (err) {
          const isExplicitUnauthorized = err?.response?.status === 401 || err?.response?.status === 403;
          if (isExplicitUnauthorized && isMounted) {
            setWebUser(null);
            setWebToken(null);
            localStorage.removeItem(WEB_KEYS.token);
            localStorage.removeItem(WEB_KEYS.user);
            localStorage.removeItem(WEB_KEYS.activity);
          }
        }
      }

      if (isMounted) {
        setLoadingSession(false);
      }
    };

    initSessions();
    return () => { isMounted = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AuthContext.Provider
      value={{
        // Active contextual session
        user,
        token,
        isAuthenticated: Boolean(user && token),

        // Isolated Admin Session
        adminUser,
        adminToken,
        isAdminAuthenticated: Boolean(adminUser && adminToken),
        loginAdmin,
        logoutAdmin,

        // Isolated Website Customer Session
        webUser,
        webToken,
        isWebAuthenticated: Boolean(webUser && webToken),
        loginWeb,
        logoutWeb,

        // Session Inactivity Policy & Live Countdown Warning State
        sessionPolicy,
        refreshSessionPolicy,
        inactivityWarningOpen: effectiveWarningOpen,
        remainingSeconds,
        extendSession,

        // Role & Permission Checks
        GP,
        isOwner,
        isAdmin,
        isStore,
        isSupplier,
        isCustomer,
        isSalesman,
        isStaffOrAdmin,
        canAccessOperationsPortal,
        hasPermission,
        hasAnyPermission,
        hasAllPermissions,
        refreshUserPermissions,

        // Universal Methods
        login,
        logout,
        loadingSession
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
