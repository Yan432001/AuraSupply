import { useContext } from 'react';
import { ThemeContext } from '../contexts/ThemeContext';
import { useAdminThemeTokens, adminTheme } from '../utils/uiTheme';

const POS_DEFAULT_THEME = {
  isDark: false,
  themeMode: 'light',
  primary: '#2F6FED',
  colorPrimary: '#2F6FED',
  colorBgLayout: '#f8fafc',
  pageBackground: '#f8fafc',
  colorTextHeading: '#0f172a',
  colorText: '#0f172a',
  text: '#0f172a',
  colorTextSecondary: '#64748b',
  subtext: '#64748b',
  colorBorder: 'rgba(226, 232, 240, 0.85)',
  border: 'rgba(226, 232, 240, 0.85)',
  colorBgContainer: '#ffffff',
  card: '#ffffff',
  cardBg: '#ffffff',
  cardMuted: '#f8fafc',
  headerBg: '#ffffff',
  headerButtonBg: '#ffffff',
  isTransparent: false,
  fontFamily: '"Plus Jakarta Sans", "Inter", "Segoe UI", sans-serif',
  borderRadius: 8,
};

// Custom-styled admin pages call this instead of importing the static
// `adminTheme` object, so their colors follow both the light/dark toggle
// and the color preset chosen in the Theme Customizer.
// NOTE: /admins/pos is strictly isolated and always uses the website default light theme.
export const useAdminTheme = () => {
  // Always call useContext unconditionally at the top of the hook (Rule of Hooks)
  const themeContext = useContext(ThemeContext);

  // If inside POS (/admins/pos), strictly return website default light theme tokens
  // POS is completely isolated from admin Night/Light mode and "Theme & Visual Appearance"
  const isPos = typeof window !== 'undefined' && window.location.pathname.startsWith('/admins/pos');
  if (isPos) {
    const tokens = { ...POS_DEFAULT_THEME };
    tokens.themeTokens = tokens;
    return tokens;
  }

  if (themeContext) {
    const { themeMode, currentTheme, customSettings } = themeContext;
    const baseTheme = useAdminThemeTokens(themeMode, currentTheme?.token?.colorPrimary, customSettings) || adminTheme;
    const isDark = themeMode === 'dark';

    const tokens = {
      ...baseTheme,
      isDark,
      themeMode: themeMode || 'light',
      colorPrimary: baseTheme?.primary || '#2563eb',
      colorBgLayout: baseTheme?.pageBackground || baseTheme?.cardMuted || (isDark ? '#0b1120' : '#f8fafc'),
      colorTextHeading: baseTheme?.text || (isDark ? '#f8fafc' : '#0f172a'),
      colorText: baseTheme?.text || (isDark ? '#f1f5f9' : '#0f172a'),
      colorTextSecondary: baseTheme?.subtext || (isDark ? '#94a3b8' : '#64748b'),
      colorBorder: baseTheme?.border || (isDark ? 'rgba(255, 255, 255, 0.12)' : '#e2e8f0'),
      colorBgContainer: baseTheme?.cardBg || baseTheme?.card || (isDark ? '#1e293b' : '#ffffff'),
    };
    tokens.themeTokens = tokens;
    return tokens;
  }

  // Fallback if rendered outside ThemeProvider
  const tokens = {
    ...adminTheme,
    isDark: false,
    themeMode: 'light',
    colorPrimary: adminTheme?.primary || '#2563eb',
    colorBgLayout: adminTheme?.pageBackground || adminTheme?.cardMuted || '#f8fafc',
    colorTextHeading: adminTheme?.text || '#0f172a',
    colorText: adminTheme?.text || '#0f172a',
    colorTextSecondary: adminTheme?.subtext || '#64748b',
    colorBorder: adminTheme?.border || '#e2e8f0',
    colorBgContainer: adminTheme?.cardBg || adminTheme?.card || '#ffffff',
  };
  tokens.themeTokens = tokens;
  return tokens;
};

