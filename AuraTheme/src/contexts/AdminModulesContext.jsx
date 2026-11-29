import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import { erpModules } from '../data/erpModules';
import { DEFAULT_WEBSITE_TEMPLATE, getWebsiteTemplate } from '../data/websiteTemplates';

export const MODULE_STATE_STORAGE_KEY = 'aura-admin-module-state';
export const ACTIVE_TEMPLATE_STORAGE_KEY = 'aura_active_website_template';

// Unified bidirectional alias groups connecting database columns (aura_settings),
// canonical backend keys (aura_modules / aura_module_settings), and sidebar keys (erpModules.js).
export const MODULE_ALIAS_GROUPS = [
  ['inventory', 'module_inventory', 'products'],
  ['asset', 'assets', 'module_asset'],
  ['procurement', 'purchases', 'module_purchase'],
  ['sales', 'sale', 'module_sale'],
  ['pos'],
  ['projects', 'project'],
  ['workorder', 'manufaturing', 'manufacturing', 'module_manufacturing'],
  ['accounting', 'account', 'module_account'],
  ['hr', 'module_hr'],
  ['payroll'],
  ['attendance'],
  ['crm', 'module_crm'],
  ['property', 'module_property'],
  ['clinic', 'module_clinic'],
  ['tax', 'module_tax'],
  ['schools', 'school', 'module_school'],
  ['rooms', 'hotel_apartment', 'module_hotel_apartment'],
  ['front-end', 'ecommerce', 'shop', 'cms', 'frontend', 'storefront'],
  ['emenu', 'e_menu', 'module_emenu'],
  ['telegram', 'telegram_mini_app', 'tma', 'enable_telegram', 'module_telegram'],
  ['email_marketing', 'module_email'],
  ['express', 'module_express'],
  ['loans', 'loan', 'module_loan'],
  ['pawns', 'pawn', 'module_pawn'],
  ['savings', 'saving', 'module_save'],
  ['installments', 'installment', 'module_installment'],
  ['gym', 'module_gym'],
  ['repairs', 'repair', 'module_repair'],
  ['maintenance', 'maintenance-toggle'],
  ['leasing', 'rental', 'module_rental'],
  ['concretes', 'concrete', 'module_concrete'],
  ['truckings', 'module_truckings'],
  ['clearances', 'clearance', 'module_clearance'],
  ['reward_exchange', 'reward-exchange'],
  ['money_change', 'exchange', 'module_exchange'],
  ['fuel', 'module_fuel'],
  ['tickets', 'e_ticket', 'module_e_ticket'],
  ['expenses', 'expense', 'module_expense'],
  ['store_sales'],
  ['commission', 'sale_man'],
  ['multi_level', 'multi-level'],
  ['multi_biller', 'multi-biller', 'multi-biller-toggle', 'companies'],
  ['multi_warehouse', 'multi-warehouse'],
  ['stock_using', 'stock-using-toggle'],
  ['stock_received', 'stock-received-toggle'],
  ['purchase_request', 'purchase-request-toggle'],
  ['purchase_order', 'purchase-order-toggle'],
  ['quotation'],
  ['sale_order'],
  ['sale_consignment'],
  ['monthly_auto_invoice'],
  ['delivery', 'delivery-toggle'],
  ['member_card', 'member-card-toggle'],
  ['coupon', 'coupon-toggle'],
  ['pos_has_customer_stock', 'customer-stock-toggle'],
  ['api_keys', 'api-keys-toggle'],
  ['reports'],
  ['settings', 'system_settings'],
];

export const getAliasesForModuleKey = (rawKey) => {
  if (!rawKey) return [];
  const k = String(rawKey).trim();
  for (const group of MODULE_ALIAS_GROUPS) {
    if (group.includes(k)) {
      return group;
    }
  }
  return [k];
};

export const expandModuleAliases = (rawMap = {}) => {
  if (!rawMap || typeof rawMap !== 'object') return {};
  const expanded = { ...rawMap };
  for (const [k, v] of Object.entries(rawMap)) {
    if (v === undefined || k === 'school_level') continue;
    const boolVal = v === true || v === 1 || v === '1';
    const aliases = getAliasesForModuleKey(k);
    aliases.forEach((alias) => {
      expanded[alias] = boolVal;
    });
  }
  expanded.settings = true;
  expanded.system_settings = true;
  return expanded;
};

export const getDefaultModuleState = () => {
  const state = {};
  erpModules.forEach((m) => {
    state[m.key] = m.enabled !== false;
    if (m.submodules) {
      m.submodules.forEach((sub) => {
        state[sub.key] = sub.enabled !== false;
      });
    }
  });
  return expandModuleAliases(state);
};

export const getStoredModuleState = () => {
  const defaults = getDefaultModuleState();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(MODULE_STATE_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return expandModuleAliases({ ...defaults, ...parsed });
  } catch (err) {
    console.warn('[Aura] Failed to parse module state:', err);
    return defaults;
  }
};

export const getStoredWebsiteTemplate = () => {
  if (typeof window === 'undefined') return DEFAULT_WEBSITE_TEMPLATE;
  try {
    return window.localStorage.getItem(ACTIVE_TEMPLATE_STORAGE_KEY) || DEFAULT_WEBSITE_TEMPLATE;
  } catch {
    return DEFAULT_WEBSITE_TEMPLATE;
  }
};

const AdminModulesContext = createContext(null);

export const AdminModulesProvider = ({ children }) => {
  const [moduleState, setModuleState] = useState(() => getStoredModuleState());
  const [activeWebsiteTemplate, setActiveWebsiteTemplate] = useState(() => getStoredWebsiteTemplate());
  const [websiteStatus, setWebsiteStatus] = useState(null);
  const [websiteStatusLoaded, setWebsiteStatusLoaded] = useState(false);

  // Fetch real-time public website & template status from database with auto-retry
  useEffect(() => {
    let isMounted = true;
    let retryTimer = null;

    const fetchStatus = (retries = 0) => {
      axios.get('/api/public/website-status')
        .then((res) => {
          if (!isMounted) return;
          if (res.data?.success && res.data?.data) {
            const {
              is_ecommerce_active,
              is_emenu_active,
              is_telegram_active,
              is_pos_active,
              active_template,
              submodules,
              modules_map,
              classic_submodules,
            } = res.data.data;
            setWebsiteStatus(res.data.data);
            setModuleState((prev) => {
              const next = {
                ...prev,
                ...(modules_map && typeof modules_map === 'object' ? modules_map : {}),
                ...(classic_submodules && typeof classic_submodules === 'object' ? classic_submodules : {}),
              };
              if (typeof is_ecommerce_active === 'boolean') {
                next.ecommerce = is_ecommerce_active;
                next.shop = is_ecommerce_active;
                next['front-end'] = is_ecommerce_active;
                next.cms = is_ecommerce_active;
              }
              if (typeof is_emenu_active === 'boolean') {
                next.emenu = is_emenu_active;
                next.e_menu = is_emenu_active;
                next.module_emenu = is_emenu_active;
              }
              if (typeof is_telegram_active === 'boolean') {
                next.telegram = is_telegram_active;
                next.telegram_mini_app = is_telegram_active;
                next.tma = is_telegram_active;
                next.enable_telegram = is_telegram_active;
                next.module_telegram = is_telegram_active;
              }
              if (typeof is_pos_active === 'boolean') {
                next.pos = is_pos_active;
              }
              if (Array.isArray(submodules)) {
                submodules.forEach((sub) => {
                  next[sub.sub_module_key] = sub.is_enabled === 1;
                });
              }
              return expandModuleAliases(next);
            });
            if (active_template) {
              setActiveWebsiteTemplate(active_template);
              try {
                window.localStorage.setItem(ACTIVE_TEMPLATE_STORAGE_KEY, active_template);
              } catch (_) {}
            }
          }
          setWebsiteStatusLoaded(true);
        })
        .catch((err) => {
          // If server is restarting (502 or network error), retry up to 3 times
          if (isMounted && retries < 3 && (err?.response?.status === 502 || !err?.response)) {
            retryTimer = setTimeout(() => fetchStatus(retries + 1), 1500);
          } else if (isMounted) {
            setWebsiteStatusLoaded(true);
          }
        });
    };

    fetchStatus();

    return () => {
      isMounted = false;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, []);

  // Persist moduleState to localStorage safely on state change
  useEffect(() => {
    try {
      window.localStorage.setItem(MODULE_STATE_STORAGE_KEY, JSON.stringify(moduleState));
    } catch (err) {
      console.error('[Aura] Failed to save module state:', err);
    }
  }, [moduleState]);

  // Persist activeWebsiteTemplate
  const setWebsiteTemplate = useCallback((templateId) => {
    setActiveWebsiteTemplate(templateId);
    try {
      window.localStorage.setItem(ACTIVE_TEMPLATE_STORAGE_KEY, templateId);
    } catch (_) {}
  }, []);

  const isModuleOpen = useCallback(
    (moduleKey) => {
      if (!moduleKey) return true;
      if (moduleKey === 'settings' || moduleKey === 'system_settings') return true;

      if (moduleKey === 'emenu' || moduleKey === 'e_menu' || moduleKey === 'module_emenu') {
        return Boolean(moduleState['emenu'] || moduleState['module_emenu'] || moduleState['e_menu']);
      }
      if (
        moduleKey === 'telegram' ||
        moduleKey === 'telegram_mini_app' ||
        moduleKey === 'tma' ||
        moduleKey === 'enable_telegram' ||
        moduleKey === 'module_telegram'
      ) {
        const raw =
          moduleState['telegram'] ??
          moduleState['telegram_mini_app'] ??
          moduleState['tma'] ??
          moduleState['enable_telegram'] ??
          moduleState['module_telegram'];
        return raw === undefined ? true : Boolean(raw);
      }

      if (
        moduleKey === 'front-end' ||
        moduleKey === 'ecommerce' ||
        moduleKey === 'shop' ||
        moduleKey === 'cms' ||
        moduleKey === 'frontend' ||
        moduleKey === 'storefront'
      ) {
        return (
          moduleState['ecommerce'] !== false &&
          moduleState['shop'] !== false &&
          moduleState['front-end'] !== false
        );
      }

      const checkAliasGroupOpen = (targetKey) => {
        const aliases = getAliasesForModuleKey(targetKey);
        for (const alias of aliases) {
          if (moduleState[alias] === false) return false;
        }
        for (const alias of aliases) {
          if (moduleState[alias] === true) return true;
        }
        return moduleState[targetKey] !== false;
      };

      // Commission & Agent requires the commission toggle AND at least one commercial/people parent module open
      if (moduleKey === 'commission') {
        const commEnabled = checkAliasGroupOpen('commission');
        const hasParentOpen =
          checkAliasGroupOpen('sales') ||
          checkAliasGroupOpen('crm') ||
          checkAliasGroupOpen('accounting') ||
          checkAliasGroupOpen('hr');
        return commEnabled && hasParentOpen;
      }

      // Unified People Directory (aura_users) is automatically available whenever any ERP business module is open
      if (moduleKey === 'people') {
        const anyBusinessOpen = Object.keys(moduleState || {}).some(
          (k) =>
            moduleState[k] === true &&
            !['settings', 'system_settings', 'dashboard', 'reports', 'people'].includes(k)
        );
        if (anyBusinessOpen) return true;
        return moduleState['people'] !== false;
      }

      // Calendar & Schedules requires at least one scheduling/workforce/operations parent module open
      if (moduleKey === 'calendar') {
        if (moduleState['calendar'] === false) return false;
        return (
          checkAliasGroupOpen('hr') ||
          checkAliasGroupOpen('attendance') ||
          checkAliasGroupOpen('projects') ||
          checkAliasGroupOpen('crm') ||
          checkAliasGroupOpen('schools') ||
          checkAliasGroupOpen('clinic') ||
          checkAliasGroupOpen('gym')
        );
      }

      // Companies & Billers follows Multi-Biller submodule toggle
      if (moduleKey === 'companies') {
        return checkAliasGroupOpen('multi_biller');
      }

      return checkAliasGroupOpen(moduleKey);
    },
    [moduleState]
  );

  // E-commerce & Public Website Online Status:
  // If either 'ecommerce' or 'shop' module is toggled OFF, website is offline
  const isWebsiteOnline = useMemo(() => {
    return moduleState['ecommerce'] !== false && moduleState['shop'] !== false;
  }, [moduleState]);

  // Independent eMenu module status (defaults to OFF unless explicitly enabled)
  const isEmenuEnabled = useMemo(() => {
    return Boolean(moduleState['emenu'] || moduleState['module_emenu'] || moduleState['e_menu']);
  }, [moduleState]);

  // Independent eMenu visibility — controlled strictly by the eMenu module (NOT gated by eCommerce)
  const canShowWebsiteEmenu = useMemo(() => {
    return isEmenuEnabled;
  }, [isEmenuEnabled]);

  // Independent Telegram Mini App module status (separate from eMenu!)
  const isTelegramEnabled = useMemo(() => {
    const raw =
      moduleState['telegram'] ??
      moduleState['telegram_mini_app'] ??
      moduleState['tma'] ??
      moduleState['enable_telegram'] ??
      moduleState['module_telegram'];
    if (raw === undefined) {
      return websiteStatus?.is_telegram_active !== undefined ? Boolean(websiteStatus.is_telegram_active) : true;
    }
    return Boolean(raw);
  }, [moduleState, websiteStatus]);

  // Website surfaces Telegram Mini App buttons/links when Website AND Telegram Mini App modules are enabled
  const canShowWebsiteTelegram = useMemo(() => {
    return isWebsiteOnline && isTelegramEnabled;
  }, [isWebsiteOnline, isTelegramEnabled]);

  const toggleModule = useCallback((moduleKey, enabled) => {
    setModuleState((prev) => {
      const nextVal = typeof enabled === 'boolean' ? enabled : !prev[moduleKey];
      const patch = {};
      getAliasesForModuleKey(moduleKey).forEach((alias) => {
        patch[alias] = nextVal;
      });
      return expandModuleAliases({ ...prev, ...patch });
    });
  }, []);

  const enableAllModules = useCallback(() => {
    const next = {};
    erpModules.forEach((m) => {
      next[m.key] = true;
      if (m.submodules) {
        m.submodules.forEach((sub) => {
          next[sub.key] = true;
        });
      }
    });
    MODULE_ALIAS_GROUPS.forEach((group) => {
      group.forEach((alias) => {
        next[alias] = true;
      });
    });
    setModuleState(expandModuleAliases(next));
  }, []);

  const disableAllModules = useCallback(() => {
    const next = {};
    erpModules.forEach((m) => {
      next[m.key] = m.key === 'settings';
    });
    MODULE_ALIAS_GROUPS.forEach((group) => {
      const isSettings = group.includes('settings');
      group.forEach((alias) => {
        next[alias] = isSettings;
      });
    });
    setModuleState(expandModuleAliases(next));
  }, []);

  const setAllModuleStates = useCallback((nextStates) => {
    setModuleState((prev) => {
      const expandedPatch = expandModuleAliases(nextStates || {});
      return { ...prev, ...expandedPatch };
    });
  }, []);

  const resetModules = useCallback(() => {
    setModuleState(getDefaultModuleState());
  }, []);

  const isSubmoduleOpen = useCallback(
    (subKey, defaultEnabled = true) => {
      if (!subKey) return defaultEnabled;
      const aliases = getAliasesForModuleKey(subKey);
      for (const alias of aliases) {
        if (moduleState[alias] === false) return false;
      }
      for (const alias of aliases) {
        if (moduleState[alias] === true) return true;
      }
      if (moduleState[subKey] !== undefined) return Boolean(moduleState[subKey]);
      return defaultEnabled;
    },
    [moduleState]
  );

  const activeModulesCount = useMemo(() => {
    return erpModules.filter((m) => isModuleOpen(m.key)).length;
  }, [isModuleOpen]);

  const totalModulesCount = erpModules.length;

  const currentTemplate = useMemo(() => {
    return getWebsiteTemplate(activeWebsiteTemplate);
  }, [activeWebsiteTemplate]);

  const contextValue = useMemo(
    () => ({
      moduleState,
      isModuleOpen,
      isSubmoduleOpen,
      isWebsiteOnline,
      websiteStatusLoaded,
      isEmenuEnabled,
      canShowWebsiteEmenu,
      isTelegramEnabled,
      canShowWebsiteTelegram,
      activeWebsiteTemplate,
      setWebsiteTemplate,
      currentTemplate,
      toggleModule,
      setAllModuleStates,
      enableAllModules,
      disableAllModules,
      resetModules,
      activeModulesCount,
      totalModulesCount,
    }),
    [
      moduleState,
      isModuleOpen,
      isSubmoduleOpen,
      isWebsiteOnline,
      websiteStatusLoaded,
      isEmenuEnabled,
      canShowWebsiteEmenu,
      isTelegramEnabled,
      canShowWebsiteTelegram,
      activeWebsiteTemplate,
      setWebsiteTemplate,
      currentTemplate,
      toggleModule,
      setAllModuleStates,
      enableAllModules,
      disableAllModules,
      resetModules,
      activeModulesCount,
      totalModulesCount,
    ]
  );

  return (
    <AdminModulesContext.Provider value={contextValue}>
      {children}
    </AdminModulesContext.Provider>
  );
};

export const useAdminModules = () => {
  const context = useContext(AdminModulesContext);
  if (!context) {
    const defaults = getDefaultModuleState();
    return {
      moduleState: defaults,
      isModuleOpen: (k) => (k === 'emenu' || k === 'e_menu' || k === 'module_emenu' ? false : true),
      isSubmoduleOpen: (_, defaultEnabled = true) => defaultEnabled,
      isWebsiteOnline: true,
      websiteStatusLoaded: true,
      isEmenuEnabled: false,
      canShowWebsiteEmenu: false,
      isTelegramEnabled: true,
      canShowWebsiteTelegram: true,
      activeWebsiteTemplate: DEFAULT_WEBSITE_TEMPLATE,
      setWebsiteTemplate: () => {},
      currentTemplate: getWebsiteTemplate(DEFAULT_WEBSITE_TEMPLATE),
      toggleModule: () => {},
      enableAllModules: () => {},
      disableAllModules: () => {},
      resetModules: () => {},
      activeModulesCount: erpModules.length,
      totalModulesCount: erpModules.length,
    };
  }
  return context;
};

export default AdminModulesContext;
