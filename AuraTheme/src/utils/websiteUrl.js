/**
 * Website Base URL & Smart Search/Paste Utilities
 * Ensures pasted URLs (Ctrl+V) and internal links always normalize cleanly
 * to the active website's Base URL without runtime errors.
 */

const KNOWN_PUBLIC_PREFIXES = [
  '/products',
  '/shops',
  '/shop',
  '/menu',
  '/service',
  '/learn',
  '/cart',
  '/wishlist',
  '/profile',
  '/login',
  '/register',
  '/admins',
  '/assets',
];

/**
 * Returns the active Website Base URL (without trailing slash),
 * e.g. "http://localhost:5173" or "https://yourdomain.com".
 */
export function getWebsiteBaseUrl() {
  const envSiteUrl =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env.VITE_WEBSITE_BASE_URL || import.meta.env.VITE_SITE_URL || ''
      : '';

  if (envSiteUrl && typeof envSiteUrl === 'string' && envSiteUrl.trim()) {
    return envSiteUrl.trim().replace(/\/+$/, '');
  }

  if (typeof window !== 'undefined' && window.location?.origin) {
    const viteBase =
      typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
        ? String(import.meta.env.BASE_URL).replace(/\/+$/, '')
        : '';
    return `${window.location.origin}${viteBase === '/' ? '' : viteBase}`;
  }

  return '';
}

/**
 * Resolves any relative path or full URL into a canonical Website Base URL string.
 */
export function toWebsiteBaseUrl(pathOrUrl = '') {
  const base = getWebsiteBaseUrl();
  const raw = String(pathOrUrl || '').trim();
  if (!raw) return base || '/';

  try {
    if (/^https?:\/\//i.test(raw)) {
      const parsed = new URL(raw);
      const relative = `${parsed.pathname || '/'}${parsed.search || ''}${parsed.hash || ''}`;
      return `${base}${relative}`;
    }
  } catch (_) {
    // Fall through to relative handling
  }

  const normalizedPath = raw.startsWith('/') ? raw : `/${raw}`;
  return `${base}${normalizedPath}`;
}

/**
 * Sanitizes clipboard text on Ctrl+V paste inside the website header search box.
 * - Removes invisible zero-width characters & collapses newlines/tabs.
 * - If the pasted text is any URL (http://, https://, localhost, 127.0.0.1, or internal /path),
 *   rewrites its origin to the current Website Base URL.
 */
export function normalizePastedSearchText(clipboardText = '') {
  const cleaned = String(clipboardText || '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!cleaned) {
    return {
      displayValue: '',
      isUrl: false,
      internalPath: '',
      canonicalUrl: '',
    };
  }

  // Case 1: Full http/https URL or localhost/IP URL without protocol
  const looksLikeHostUrl =
    /^https?:\/\/\S+$/i.test(cleaned) ||
    /^(?:localhost|127\.0\.0\.1)(?::\d+)?\/\S*$/i.test(cleaned) ||
    /^www\.[a-z0-9.-]+\.[a-z]{2,}\/\S*$/i.test(cleaned);

  if (looksLikeHostUrl) {
    const withProtocol = /^https?:\/\//i.test(cleaned) ? cleaned : `http://${cleaned}`;
    try {
      const parsed = new URL(withProtocol);
      const internalPath = `${parsed.pathname || '/'}${parsed.search || ''}${parsed.hash || ''}`;
      const canonicalUrl = `${getWebsiteBaseUrl()}${internalPath}`;
      return {
        displayValue: canonicalUrl,
        isUrl: true,
        internalPath,
        canonicalUrl,
      };
    } catch (_) {
      // If malformed URL, treat safely as plain search text
    }
  }

  // Case 2: Pasted relative website route (e.g. "/products/15" or "/shops?q=coffee")
  if (
    cleaned.startsWith('/') &&
    !/\s/.test(cleaned) &&
    (cleaned === '/' || KNOWN_PUBLIC_PREFIXES.some((prefix) => cleaned.startsWith(prefix)))
  ) {
    const canonicalUrl = `${getWebsiteBaseUrl()}${cleaned}`;
    return {
      displayValue: canonicalUrl,
      isUrl: true,
      internalPath: cleaned,
      canonicalUrl,
    };
  }

  // Case 3: Plain text (Khmer, English, SKU, phone, multi-word phrase, etc.)
  return {
    displayValue: cleaned,
    isUrl: false,
    internalPath: '',
    canonicalUrl: '',
  };
}

/**
 * Analyzes the current search input value (whether typed or pasted) so that:
 * 1. Pasted Website Base URLs expose a direct internal route (`internalPath`) AND
 *    still extract useful search keywords (`keyword`) to match products/shops/pages.
 * 2. Plain text queries are safely normalized for case-insensitive matching.
 */
export function analyzeHeaderSearchInput(rawInput = '') {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) {
    return {
      raw: '',
      keyword: '',
      isUrl: false,
      internalPath: '',
      canonicalUrl: '',
    };
  }

  const pastedCheck = normalizePastedSearchText(trimmed);
  if (pastedCheck.isUrl && pastedCheck.internalPath) {
    let extractedKeyword = '';
    try {
      const dummyOrigin = getWebsiteBaseUrl() || 'http://localhost:5173';
      const parsed = new URL(pastedCheck.internalPath, dummyOrigin);
      const queryParam =
        parsed.searchParams.get('q') ||
        parsed.searchParams.get('search') ||
        parsed.searchParams.get('keyword') ||
        '';

      if (queryParam.trim()) {
        extractedKeyword = queryParam.trim();
      } else {
        const segments = (parsed.pathname || '')
          .split('/')
          .map((seg) => decodeURIComponent(seg).trim())
          .filter(Boolean);
        const lastSeg = segments[segments.length - 1] || '';
        extractedKeyword = lastSeg.replace(/[-_]+/g, ' ').trim();
      }
    } catch (_) {
      extractedKeyword = '';
    }

    return {
      raw: trimmed,
      keyword: extractedKeyword.toLowerCase(),
      isUrl: true,
      internalPath: pastedCheck.internalPath,
      canonicalUrl: pastedCheck.canonicalUrl,
    };
  }

  return {
    raw: trimmed,
    keyword: trimmed.toLowerCase(),
    isUrl: false,
    internalPath: '',
    canonicalUrl: '',
  };
}
