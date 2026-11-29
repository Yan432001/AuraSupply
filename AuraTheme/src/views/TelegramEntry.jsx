import React, { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTelegram } from '../hooks/useTelegram';
import { useAdminModules } from '../contexts/AdminModulesContext';
import AuraLogo from '../components/common/AuraLogo';

const resolveStoreSlug = (raw) => {
  if (!raw) return 'sbc-store';
  return raw;
};

export default function TelegramEntry() {
  const { startParam } = useTelegram();
  const { isTelegramEnabled } = useAdminModules();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!isTelegramEnabled) return;
    // Robust param extraction: check startParam hook, then URL search & hash directly
    let param = startParam;
    if (!param && typeof window !== 'undefined') {
      const search = new URLSearchParams(window.location.search);
      const hashString = (window.location.hash || '').replace(/^#/, '');
      const hash = new URLSearchParams(hashString);

      param =
        search.get('startapp') ||
        search.get('tgWebAppStartParam') ||
        search.get('start_param') ||
        hash.get('tgWebAppStartParam') ||
        hash.get('startapp') ||
        hash.get('start_param') ||
        search.get('store') ||
        search.get('store_slug') ||
        search.get('biller_id') ||
        search.get('item');
    }

    if (!param) {
      navigate('/shop/sbc-store', { replace: true });
      return;
    }

    // 1. Direct item link: item_<id>
    if (param.startsWith('item_')) {
      const productId = param.replace('item_', '');
      fetch(`/api/products/${productId}`)
        .then((res) => res.json())
        .then((res) => {
          const prod = res.data;
          const slug = prod?.store_slug || prod?.store?.slug || (prod?.biller_id ? `store-${prod.biller_id}` : 'sbc-store');
          navigate(`/shop/${slug}?item=${productId}`, { replace: true });
        })
        .catch(() => {
          navigate(`/shop/sbc-store?item=${productId}`, { replace: true });
        });
      return;
    }

    // 2. Combined shop & item: shop_<shopId>_item_<productId>
    if (param.startsWith('shop_') && param.includes('_item_')) {
      const withoutPrefix = param.replace('shop_', '');
      const [shopSlug, productId] = withoutPrefix.split('_item_');
      const resolvedSlug = resolveStoreSlug(shopSlug);
      navigate(`/shop/${resolvedSlug}?item=${productId}`, { replace: true });
      return;
    }

    // 3. Shop deep link: shop_<shopId>
    if (param.startsWith('shop_')) {
      const shopSlug = param.replace('shop_', '');
      const resolvedSlug = resolveStoreSlug(shopSlug);
      navigate(`/shop/${resolvedSlug}`, { replace: true });
      return;
    }

    // 4. Biller deep links: biller_<id>
    if (param.startsWith('biller_')) {
      const billerId = param.replace('biller_', '');
      fetch(`/api/tma/store/${billerId}`)
        .then((res) => res.json())
        .then((res) => {
          const slug = res.store?.slug || (res.store?.id ? `store-${res.store.id}` : 'sbc-store');
          navigate(`/shop/${slug}`, { replace: true });
        })
        .catch(() => {
          navigate(`/shop/sbc-store`, { replace: true });
        });
      return;
    }

    // 5. Store slug prefix: store_<slug>
    if (param.startsWith('store_')) {
      const storeSlug = param.replace('store_', '');
      const resolvedSlug = resolveStoreSlug(storeSlug);
      navigate(`/shop/${resolvedSlug}`, { replace: true });
      return;
    }

    // 6. Direct slug or fallback
    const resolvedSlug = resolveStoreSlug(param);
    navigate(`/shop/${resolvedSlug}`, { replace: true });
  }, [startParam, isTelegramEnabled, navigate, location.pathname, location.search]);

  if (!isTelegramEnabled) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] flex-1 p-6 text-center">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8 max-w-md w-full">
          <div className="w-12 h-12 rounded-full bg-sky-100 text-sky-600 flex items-center justify-center text-xl mx-auto mb-3 font-bold">
            ✈
          </div>
          <h2 className="text-lg font-extrabold text-slate-900 mb-1.5">Telegram Mini App Disabled</h2>
          <p className="text-xs text-slate-500 mb-5">
            The Telegram Mini App module is currently turned off in Module Settings. Enable the Telegram Mini App module to use /tg and Bot links.
          </p>
          <a
            href="/"
            className="inline-block px-4 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            Back to Website
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] flex-1">
      <div className="w-14 h-14 rounded-2xl bg-white p-2.5 flex items-center justify-center shadow-lg shadow-blue-500/15 mb-3 animate-pulse border border-blue-100">
        <AuraLogo size={36} showText={false} />
      </div>
      <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-blue-500 mb-3" />
      <p className="text-xs font-bold text-slate-700 tracking-wide">
        Connecting to Aura Supply...
      </p>
    </div>
  );
}
