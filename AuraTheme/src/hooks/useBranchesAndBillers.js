import { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';

export const COMPANIES_STORAGE_KEY = 'aura_admin_companies_unified_v2';
export const BRANCHES_STORAGE_KEY = COMPANIES_STORAGE_KEY;
export const BILLERS_STORAGE_KEY = COMPANIES_STORAGE_KEY;
export const ACTIVE_BRANCH_STORAGE_KEY = 'aura_admin_active_branch_id';
export const BRANCH_STATE_EVENT = 'aura_branch_state_changed';
export const ALL_STORES_ID = 'all';

export const defaultBillers = [];
export const defaultBranches = [];

export const normalizeStoredStoreId = (raw) => {
  if (raw === null || raw === undefined || raw === '') return ALL_STORES_ID;
  const str = String(raw).trim().toLowerCase();
  if (str === ALL_STORES_ID || str === '0') return ALL_STORES_ID;
  const num = Number(str);
  return Number.isFinite(num) && num > 0 ? num : ALL_STORES_ID;
};

export const getStoredActiveStoreId = () => {
  if (typeof window === 'undefined') return ALL_STORES_ID;
  try {
    const saved = window.localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY);
    return normalizeStoredStoreId(saved);
  } catch {
    return ALL_STORES_ID;
  }
};

// Synchronize X-Active-Biller-Id across Axios AND native window.fetch for /api/admin/* calls
export const syncActiveStoreHttpHeader = (storeId) => {
  const normalized = normalizeStoredStoreId(storeId);
  const headerVal = normalized === ALL_STORES_ID ? ALL_STORES_ID : String(normalized);
  axios.defaults.headers.common['X-Active-Biller-Id'] = headerVal;

  if (typeof window !== 'undefined' && !window.__auraStoreFetchInstalled && typeof window.fetch === 'function') {
    const nativeFetch = window.fetch.bind(window);
    window.__auraStoreFetchInstalled = true;
    window.fetch = (input, init) => {
      try {
        const urlStr = typeof input === 'string' ? input : (input instanceof Request ? input.url : '');
        const isAdminApi =
          urlStr.startsWith('/api/admin') ||
          (window.location?.origin && urlStr.startsWith(`${window.location.origin}/api/admin`));
        if (isAdminApi) {
          const currentHeader = axios.defaults.headers.common['X-Active-Biller-Id'] || String(getStoredActiveStoreId());
          const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
          if (!headers.has('X-Active-Biller-Id')) {
            headers.set('X-Active-Biller-Id', currentHeader);
          }
          return nativeFetch(input, { ...(init || {}), headers });
        }
      } catch {
        // Fall through cleanly to native fetch
      }
      return nativeFetch(input, init);
    };
  }
};

if (typeof window !== 'undefined') {
  syncActiveStoreHttpHeader(getStoredActiveStoreId());
}

function normalizeCompanyRow(s, idx = 0) {
  const slug = s.store_slug || s.slug || `store-${s.id}`;
  const tradingName = s.name || s.company || `Company #${s.id}`;
  const legalName = s.company || s.name || `Company #${s.id}`;
  const currencyCode = s.currency_code || 'USD';
  const currencySymbol = s.currency_symbol || (currencyCode === 'KHR' ? '៛' : '$');
  const code = s.code || `CMP-${String(s.id).padStart(3, '0')}`;
  const isActive = s.status === 'active' || (s.status !== 'inactive' && s.is_active !== false && Number(s.is_active) !== 0);

  return {
    id: Number(s.id),
    biller_id: Number(s.id),
    code,
    name: tradingName,
    raw_name: tradingName,
    trading_name: tradingName,
    company: legalName,
    company_name: legalName,
    name_kh: s.name_kh || '',
    company_kh: s.company_kh || '',
    company_type: s.company_type || 'branch',
    slug,
    store_slug: slug,
    shop_type: s.tagline || s.store_type || s.shop_type || 'Company & Store',
    tagline: s.tagline || s.store_type || s.shop_type || '',
    manager_name: s.contact_person || s.manager_name || '',
    contact_person: s.contact_person || s.manager_name || '',
    manager_user_id: s.manager_user_id || null,
    phone: s.phone || '',
    email: s.email || '',
    city: s.city || 'Phnom Penh',
    address: s.address || '',
    operating_hours: s.operating_hours || '7:00 AM - 9:00 PM',
    registers_count: Number(s.registers_count) || 2,
    warehouse_id: s.warehouse_id || null,
    warehouse_name: s.warehouse_name || '',
    vat_no: s.vat_no || '',
    vat_tin: s.vat_no || '',
    invoice_prefix: s.invoice_prefix || `INV-${String(slug || code).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'AURA'}-`,
    next_invoice_no: Number(s.next_invoice_no) || (1000 + Number(s.id)),
    tax_rate: s.tax_rate !== null && s.tax_rate !== undefined && s.tax_rate !== '' ? Number(s.tax_rate) : 10,
    currency_code: currencyCode,
    currency_symbol: currencySymbol,
    exchange_rate_khr: Number(s.exchange_rate_khr) || 4100,
    bank_name: s.bank_name || '',
    bank_account_no: s.bank_account_no || '',
    bank_account_name: s.bank_account_name || '',
    bakong_id: s.bakong_id || '',
    is_active: isActive,
    status: isActive ? 'active' : 'inactive',
    is_default: s.is_default !== undefined ? Boolean(Number(s.is_default)) : idx === 0,
    emenu_enabled: Boolean(Number(s.emenu_enabled)),
    telegram_enabled: s.telegram_enabled === undefined ? true : Boolean(Number(s.telegram_enabled)),
    pos_mode: s.pos_mode || 'inherit',
    pos_has_table: s.pos_has_table ?? null,
    pos_has_room: s.pos_has_room ?? null,
    pos_has_emenu: s.pos_has_emenu ?? null,
    pos_has_kitchen: s.pos_has_kitchen ?? null,
    rating: s.rating || 4.9,
    logo: s.logo || '',
    theme_color: s.theme_color || '',
    updated_at: s.updated_at || null,
  };
}

export const getStoredCompanies = () => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(COMPANIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const getStoredBranches = getStoredCompanies;
export const getStoredBillers = getStoredCompanies;

export const useBranchesAndBillers = () => {
  const auth = useAuth?.() || {};
  const currentUser = auth?.user || null;
  const effectiveUser = currentUser?.user ? { ...currentUser.user, ...currentUser } : currentUser;
  const userRole = String(effectiveUser?.role || effectiveUser?.group_name || '').toLowerCase();
  const userGroupId = Number(effectiveUser?.group_id || 0);
  const userLevel = Number(effectiveUser?.level || 99);
  const username = String(effectiveUser?.username || '').toLowerCase();

  const clientCanViewAllStores = Boolean(
    auth?.isOwner ||
    auth?.isAdmin ||
    effectiveUser?.canViewAllStores ||
    userGroupId === 1 ||
    userGroupId === 2 ||
    userLevel <= 2 ||
    userRole === 'owner' ||
    userRole === 'admin' ||
    userRole === 'developer' ||
    username === 'admin' ||
    username === 'aurasupply' ||
    username === 'sbcsolutions'
  );

  const [serverCanViewAllStores, setServerCanViewAllStores] = useState(null);
  const canViewAllStores = serverCanViewAllStores !== null ? serverCanViewAllStores : clientCanViewAllStores;

  const [companies, setCompanies] = useState(() => getStoredCompanies());
  const [loadingCompanies, setLoadingCompanies] = useState(false);
  const [activeBranchId, setActiveBranchIdState] = useState(() => getStoredActiveStoreId());

  const persistCompanies = useCallback((nextList) => {
    setCompanies(nextList);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(COMPANIES_STORAGE_KEY, JSON.stringify(nextList));
        window.dispatchEvent(new CustomEvent(BRANCH_STATE_EVENT, { detail: { companies: nextList } }));
      } catch (err) {
        console.error('[Aura] Failed to cache companies:', err);
      }
    }
  }, []);

  const setActiveBranchId = useCallback(
    (id) => {
      const target = normalizeStoredStoreId(id);
      if (target === ALL_STORES_ID && !canViewAllStores) {
        const fallbackId = companies[0]?.id;
        if (!fallbackId) return;
        syncActiveStoreHttpHeader(fallbackId);
        setActiveBranchIdState(fallbackId);
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, String(fallbackId));
          window.dispatchEvent(new CustomEvent(BRANCH_STATE_EVENT, { detail: { activeBranchId: fallbackId } }));
        }
        return;
      }

      syncActiveStoreHttpHeader(target);
      setActiveBranchIdState(target);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, String(target));
          window.dispatchEvent(new CustomEvent(BRANCH_STATE_EVENT, { detail: { activeBranchId: target } }));
        } catch (err) {
          console.error('[Aura] Failed to save active company:', err);
        }
      }
    },
    [canViewAllStores, companies]
  );

  useEffect(() => {
    syncActiveStoreHttpHeader(activeBranchId);
  }, [activeBranchId]);

  useEffect(() => {
    const handleSync = (e) => {
      if (e.detail?.companies) setCompanies(e.detail.companies);
      if (e.detail?.activeBranchId !== undefined) {
        syncActiveStoreHttpHeader(e.detail.activeBranchId);
        setActiveBranchIdState(e.detail.activeBranchId);
      }
    };

    window.addEventListener(BRANCH_STATE_EVENT, handleSync);
    return () => window.removeEventListener(BRANCH_STATE_EVENT, handleSync);
  }, []);

  const authJsonHeaders = useCallback(() => {
    const token =
      typeof window !== 'undefined'
        ? window.localStorage.getItem('aura_admin_token') || window.localStorage.getItem('token')
        : '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }, []);

  const reloadCompanies = useCallback(async () => {
    const token =
      typeof window !== 'undefined'
        ? window.localStorage.getItem('aura_admin_token') || window.localStorage.getItem('token')
        : '';

    setLoadingCompanies(true);
    let liveRows = [];
    let serverAllFlag = clientCanViewAllStores;

    try {
      if (token) {
        try {
          const res = await fetch('/api/admin/companies', {
            headers: { Authorization: `Bearer ${token}` },
            credentials: 'include',
          });
          if (res.ok) {
            const json = await res.json();
            if (Array.isArray(json?.data)) {
              liveRows = json.data;
              if (typeof json.canViewAllStores === 'boolean') {
                serverAllFlag = json.canViewAllStores;
              }
            }
          }
        } catch {
          // Fall back below
        }
      }

      if (!liveRows.length && clientCanViewAllStores) {
        try {
          const res = await fetch('/api/shops');
          const json = await res.json();
          if (json?.success && Array.isArray(json.data)) {
            liveRows = json.data;
          }
        } catch {
          // Ignore network error
        }
      }

      setServerCanViewAllStores(serverAllFlag);

      if (!liveRows.length) {
        if (!serverAllFlag) {
          persistCompanies([]);
        }
        return [];
      }

      const normalized = liveRows.map((row, idx) => normalizeCompanyRow(row, idx));
      persistCompanies(normalized);

      const currentStored = getStoredActiveStoreId();
      const existsInLive = normalized.some((c) => Number(c.id) === Number(currentStored));
      let nextStoreId = currentStored;

      if (serverAllFlag) {
        if (currentStored !== ALL_STORES_ID && !existsInLive) {
          nextStoreId = ALL_STORES_ID;
        }
      } else if (currentStored === ALL_STORES_ID || !existsInLive) {
        nextStoreId = normalized[0].id;
      }

      if (String(nextStoreId) !== String(currentStored)) {
        syncActiveStoreHttpHeader(nextStoreId);
        setActiveBranchIdState(nextStoreId);
        try {
          window.localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, String(nextStoreId));
          window.dispatchEvent(new CustomEvent(BRANCH_STATE_EVENT, { detail: { activeBranchId: nextStoreId } }));
        } catch {
          // Ignore storage error
        }
      }

      return normalized;
    } finally {
      setLoadingCompanies(false);
    }
  }, [clientCanViewAllStores, persistCompanies]);

  useEffect(() => {
    let active = true;
    const token =
      typeof window !== 'undefined'
        ? window.localStorage.getItem('aura_admin_token') || window.localStorage.getItem('token')
        : '';

    const init = async () => {
      if (!active) return;
      if (token || clientCanViewAllStores) {
        await reloadCompanies();
      }
    };
    init();

    return () => {
      active = false;
    };
  }, [clientCanViewAllStores, effectiveUser?.id, reloadCompanies]);

  // Unified Company CRUD (persisted directly to MySQL aura_companies)
  const addCompany = useCallback(
    async (payload) => {
      const res = await fetch('/api/admin/companies', {
        method: 'POST',
        headers: authJsonHeaders(),
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(json.message || 'Failed to create company');
      }
      await reloadCompanies();
      window.dispatchEvent(new CustomEvent('aura_storefront_updated'));
      return json.data;
    },
    [authJsonHeaders, reloadCompanies]
  );

  const updateCompany = useCallback(
    async (id, payload) => {
      const res = await fetch(`/api/admin/companies/${id}`, {
        method: 'PUT',
        headers: authJsonHeaders(),
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(json.message || 'Failed to update company');
      }
      await reloadCompanies();
      window.dispatchEvent(new CustomEvent('aura_storefront_updated'));
      return json;
    },
    [authJsonHeaders, reloadCompanies]
  );

  const deleteCompany = useCallback(
    async (id) => {
      const res = await fetch(`/api/admin/companies/${id}`, {
        method: 'DELETE',
        headers: authJsonHeaders(),
        credentials: 'include',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(json.message || 'Failed to delete company');
      }
      const remaining = await reloadCompanies();
      if (Number(activeBranchId) === Number(id) && remaining.length) {
        setActiveBranchId(canViewAllStores ? ALL_STORES_ID : remaining[0].id);
      }
      window.dispatchEvent(new CustomEvent('aura_storefront_updated'));
      return json;
    },
    [authJsonHeaders, reloadCompanies, activeBranchId, setActiveBranchId, canViewAllStores]
  );

  const toggleCompanyStatus = useCallback(
    async (id) => {
      const current = companies.find((c) => Number(c.id) === Number(id));
      const nextActive = !(current?.is_active !== false);
      const prev = companies;
      persistCompanies(
        companies.map((c) =>
          Number(c.id) === Number(id)
            ? { ...c, is_active: nextActive, status: nextActive ? 'active' : 'inactive' }
            : c
        )
      );
      try {
        const res = await fetch(`/api/admin/companies/${id}`, {
          method: 'PUT',
          headers: authJsonHeaders(),
          credentials: 'include',
          body: JSON.stringify({ is_active: nextActive, status: nextActive ? 'active' : 'inactive' }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json.success === false) {
          persistCompanies(prev);
          return { success: false, message: json.message || 'Failed to update status' };
        }
        window.dispatchEvent(new CustomEvent('aura_storefront_updated'));
        return { success: true, is_active: nextActive };
      } catch (err) {
        persistCompanies(prev);
        return { success: false, message: err.message };
      }
    },
    [companies, persistCompanies, authJsonHeaders]
  );

  const toggleBranchEmenu = useCallback(
    async (id, enabled) => {
      const current = companies.find((c) => Number(c.id) === Number(id));
      const nextEnabled = typeof enabled === 'boolean' ? enabled : !current?.emenu_enabled;
      const prev = companies;
      persistCompanies(companies.map((c) => (Number(c.id) === Number(id) ? { ...c, emenu_enabled: nextEnabled } : c)));
      try {
        const res = await fetch(`/api/admin/companies/${id}/emenu`, {
          method: 'PATCH',
          headers: authJsonHeaders(),
          credentials: 'include',
          body: JSON.stringify({ emenu_enabled: nextEnabled }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json.success === false) {
          persistCompanies(prev);
          return { success: false, message: json.message || 'Failed to update eMenu status' };
        }
        window.dispatchEvent(new CustomEvent('aura_storefront_updated'));
        return { success: true, emenu_enabled: nextEnabled };
      } catch (err) {
        persistCompanies(prev);
        return { success: false, message: err.message };
      }
    },
    [companies, persistCompanies, authJsonHeaders]
  );

  const toggleBranchTelegram = useCallback(
    async (id, enabled) => {
      const current = companies.find((c) => Number(c.id) === Number(id));
      const nextEnabled = typeof enabled === 'boolean' ? enabled : !(current?.telegram_enabled !== false);
      const prev = companies;
      persistCompanies(companies.map((c) => (Number(c.id) === Number(id) ? { ...c, telegram_enabled: nextEnabled } : c)));
      try {
        const res = await fetch(`/api/admin/companies/${id}/telegram`, {
          method: 'PATCH',
          headers: authJsonHeaders(),
          credentials: 'include',
          body: JSON.stringify({ telegram_enabled: nextEnabled }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json.success === false) {
          persistCompanies(prev);
          return { success: false, message: json.message || 'Failed to update Telegram setting' };
        }
        window.dispatchEvent(new CustomEvent('aura_storefront_updated'));
        return { success: true, telegram_enabled: nextEnabled };
      } catch (err) {
        persistCompanies(prev);
        return { success: false, message: err.message };
      }
    },
    [companies, persistCompanies, authJsonHeaders]
  );

  const setDefaultCompany = useCallback(
    async (id) => {
      await updateCompany(id, { is_default: true });
      setActiveBranchId(id);
    },
    [updateCompany, setActiveBranchId]
  );

  const isAllStores = canViewAllStores && activeBranchId === ALL_STORES_ID;

  const activeCompany = useMemo(() => {
    if (isAllStores) return null;
    return companies.find((c) => Number(c.id) === Number(activeBranchId)) || companies[0] || null;
  }, [companies, activeBranchId, isAllStores]);

  return {
    // Unified single source of truth
    companies,
    loadingCompanies,
    activeCompany,
    reloadCompanies,
    addCompany,
    updateCompany,
    deleteCompany,
    toggleCompanyStatus,
    setDefaultCompany,

    // Backward-compatible aliases (branches === billers === companies)
    branches: companies,
    billers: companies,
    activeBranchId,
    activeBranch: activeCompany,
    activeBranchBiller: activeCompany,
    isAllStores,
    canViewAllStores,
    setActiveBranchId,
    addBranch: addCompany,
    updateBranch: updateCompany,
    deleteBranch: deleteCompany,
    toggleBranchStatus: toggleCompanyStatus,
    toggleBranchEmenu,
    toggleBranchTelegram,
    setDefaultBranch: setDefaultCompany,
    addBiller: addCompany,
    updateBiller: updateCompany,
    deleteBiller: deleteCompany,
    toggleBillerStatus: toggleCompanyStatus,
    setDefaultBiller: setDefaultCompany,
    syncFromStores: reloadCompanies,
  };
};

export default useBranchesAndBillers;
