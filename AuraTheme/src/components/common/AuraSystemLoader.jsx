import React from 'react';

function detectIsDark(overrideDark) {
  if (typeof overrideDark === 'boolean') return overrideDark;
  if (typeof window === 'undefined') return false;
  try {
    const html = document.documentElement;
    if (
      html.classList.contains('dark') ||
      html.classList.contains('theme-dark') ||
      html.getAttribute('data-mode') === 'dark' ||
      html.getAttribute('data-theme') === 'dark'
    ) {
      return true;
    }
    if (window.location.pathname.startsWith('/admins')) {
      const saved =
        localStorage.getItem('admin-theme') ||
        localStorage.getItem('admin-theme-mode') ||
        localStorage.getItem('aura_theme_mode');
      if (saved === 'dark') return true;
    }
  } catch {
    // Ignore storage read error
  }
  return false;
}

/**
 * Pure geometric Aura "AS" System Brand Mark SVG (unique gradient IDs via prefix to prevent SVG ID collisions)
 */
export function AuraBrandMarkSvg({ size = 56, idPrefix = 'auraLoader' }) {
  const orangeId = `${idPrefix}Orange`;
  const blueId = `${idPrefix}Blue`;
  const blendId = `${idPrefix}Blend`;
  const glowId = `${idPrefix}Glow`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{
        display: 'block',
        flexShrink: 0,
        filter: 'drop-shadow(0 4px 14px rgba(249, 115, 22, 0.34))',
      }}
    >
      <defs>
        <linearGradient id={orangeId} x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="#ff7a00" />
          <stop offset="45%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#ea580c" />
        </linearGradient>
        <linearGradient id={blueId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="50%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </linearGradient>
        <linearGradient id={blendId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#1e40af" />
          <stop offset="55%" stopColor="#c2410c" />
          <stop offset="100%" stopColor="#fb923c" />
        </linearGradient>
        <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#f97316" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="60" cy="60" r="54" fill={`url(#${glowId})`} />
      <path
        d="M22 96 L48 28 C51 20 57 16 64 16 L70 16 L56 46 L44 72 L70 72 L64 85 L32 85 L22 96 Z"
        fill={`url(#${blueId})`}
      />
      <path
        d="M58 20 C61 15 67 15 70 20 L96 74 C98 78 96 84 91 86 L80 90 L60 42 L58 20 Z"
        fill={`url(#${orangeId})`}
      />
      <path
        d="M62 36 C74 26 90 28 98 38 C105 47 104 58 95 65 C88 70 78 72 68 74 C75 68 85 66 90 60 C94 54 93 46 87 41 C80 35 70 35 64 42 L62 36 Z"
        fill={`url(#${orangeId})`}
      />
      <path
        d="M68 74 C56 76 46 83 47 94 C48 104 59 110 74 110 C88 110 99 103 102 91 L90 85 C87 93 80 97 73 97 C66 97 61 94 61 88 C61 83 67 79 76 76 L68 74 Z"
        fill={`url(#${blendId})`}
      />
      <circle cx="98" cy="94" r="3.5" fill="#f97316" />
      <circle cx="98" cy="94" r="1.5" fill="#ffffff" />
    </svg>
  );
}

/**
 * Global Ant Design <Spin /> replacement indicator:
 * Replaces generic 4-dot blue spinner with animated Aura System Logo Loader across the entire app.
 */
export function AuraLogoSpinIndicator({ className = '', style = {} }) {
  return (
    <span className={`aura-spin-indicator ${className}`} style={style} role="status" aria-label="Loading Aura System">
      <span className="aura-spin-ring-outer" />
      <span className="aura-spin-ring-inner" />
      <span className="aura-spin-logo-core">
        <AuraBrandMarkSvg size="62%" idPrefix="auraSpinDot" />
      </span>
    </span>
  );
}

/**
 * Large Full-Page / Section Branded Aura System Logo Reload Screen
 */
export default function AuraSystemLoader({
  fullScreen = false,
  minHeight = '60vh',
  message = 'Loading Aura System...',
  subtitle = 'ERP COMMAND CENTER',
  darkMode = null,
}) {
  const isDark = detectIsDark(darkMode);

  return (
    <div
      className={`aura-system-loader-screen ${isDark ? 'aura-loader-dark' : 'aura-loader-light'}`}
      style={{
        minHeight: fullScreen ? '100vh' : minHeight,
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        position: fullScreen ? 'fixed' : 'relative',
        inset: fullScreen ? 0 : undefined,
        zIndex: fullScreen ? 2500 : undefined,
        background: isDark
          ? 'radial-gradient(circle at 50% 42%, #172554 0%, #0b1120 55%, #050814 100%)'
          : 'radial-gradient(circle at 50% 42%, #eff6ff 0%, #f8fafc 60%, #f1f5f9 100%)',
        padding: 24,
        boxSizing: 'border-box',
      }}
      role="status"
      aria-live="polite"
    >
      {/* Large Animated Logo Medallion + Dual Orbital Rings */}
      <div className="aura-loader-orbit-wrap">
        <div className="aura-loader-ambient-glow" />
        <div className="aura-loader-ring-primary" />
        <div className="aura-loader-ring-secondary" />
        <div
          className="aura-loader-medallion"
          style={{
            background: isDark
              ? 'linear-gradient(155deg, rgba(15, 23, 42, 0.94), rgba(30, 41, 59, 0.88))'
              : 'linear-gradient(155deg, #ffffff, #f8fafc)',
            border: isDark
              ? '1px solid rgba(148, 163, 184, 0.24)'
              : '1px solid rgba(226, 232, 240, 0.95)',
            boxShadow: isDark
              ? '0 20px 50px rgba(2, 6, 23, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.1)'
              : '0 20px 44px rgba(15, 23, 42, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.9)',
          }}
        >
          <div className="aura-loader-logo-breathe">
            <AuraBrandMarkSvg size={64} idPrefix="auraFullLoader" />
          </div>
        </div>
      </div>

      {/* Brand Wordmark */}
      <div style={{ textAlign: 'center', marginTop: 22 }}>
        <div
          style={{
            fontSize: 24,
            fontWeight: 900,
            letterSpacing: '-0.03em',
            color: isDark ? '#f8fafc' : '#0f172a',
            lineHeight: 1.15,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 2,
          }}
        >
          <span>AURA</span>
          <span style={{ color: '#f97316' }}>.</span>
        </div>
        {subtitle && (
          <div
            style={{
              marginTop: 4,
              fontSize: 10.5,
              fontWeight: 800,
              letterSpacing: '0.24em',
              color: '#f97316',
              textTransform: 'uppercase',
            }}
          >
            {subtitle}
          </div>
        )}
      </div>

      {/* Sleek Animated Shimmer Progress Track */}
      <div
        className="aura-loader-track"
        style={{
          background: isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(148, 163, 184, 0.24)',
        }}
      >
        <div className="aura-loader-bar" />
      </div>

      {message && (
        <div
          style={{
            marginTop: 12,
            fontSize: 12.5,
            fontWeight: 500,
            color: isDark ? '#94a3b8' : '#64748b',
            letterSpacing: '0.01em',
          }}
        >
          {message}
        </div>
      )}
    </div>
  );
}
