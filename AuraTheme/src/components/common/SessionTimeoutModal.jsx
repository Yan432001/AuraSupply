import React, { useMemo } from 'react';
import { Modal, Button, Progress, ConfigProvider, theme as antdTheme } from 'antd';
import {
  ClockCircleOutlined,
  LogoutOutlined,
  SafetyCertificateOutlined
} from '@ant-design/icons';
import { useAuth } from '../../contexts/AuthContext';

function detectDarkMode() {
  if (typeof window === 'undefined') return false;
  try {
    const html = document.documentElement;
    if (html.classList.contains('dark') || html.getAttribute('data-theme') === 'dark') {
      return true;
    }
    const stored = localStorage.getItem('aura_theme_mode') || localStorage.getItem('themeMode');
    if (stored === 'dark') return true;
    const bodyBg = window.getComputedStyle(document.body).backgroundColor || '';
    const match = bodyBg.match(/\d+/g);
    if (match && match.length >= 3) {
      const [r, g, b] = match.map(Number);
      if ((r * 299 + g * 587 + b * 114) / 1000 < 90) return true;
    }
  } catch {
    // Fallback light
  }
  return false;
}

function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function SessionTimeoutModal() {
  const {
    inactivityWarningOpen,
    remainingSeconds,
    sessionPolicy,
    extendSession,
    logout
  } = useAuth();

  const isDark = inactivityWarningOpen ? detectDarkMode() : false;
  const totalWarn = Math.max(10, Number(sessionPolicy?.effectiveWarningSeconds) || 60);
  const percent = Math.min(100, Math.max(0, Math.round((remainingSeconds / totalWarn) * 100)));
  const isUrgent = remainingSeconds <= 15;

  const modalTheme = useMemo(() => ({
    algorithm: isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
    token: {
      colorPrimary: '#2563eb',
      colorBgElevated: isDark ? '#0f172a' : '#ffffff',
      borderRadiusLG: 18
    }
  }), [isDark]);

  if (!inactivityWarningOpen) return null;

  return (
    <ConfigProvider theme={modalTheme}>
      <Modal
        open={inactivityWarningOpen}
        centered
        footer={null}
        closable={false}
        maskClosable={false}
        keyboard={false}
        width={450}
        zIndex={3000}
        styles={{
          mask: {
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            background: isDark ? 'rgba(2, 6, 23, 0.78)' : 'rgba(15, 23, 42, 0.56)'
          },
          content: {
            background: isDark
              ? 'linear-gradient(160deg, #0f172a 0%, #111c36 100%)'
              : '#ffffff',
            border: isDark
              ? `1px solid ${isUrgent ? 'rgba(239,68,68,0.45)' : 'rgba(148,163,184,0.22)'}`
              : `1px solid ${isUrgent ? 'rgba(239,68,68,0.35)' : '#e2e8f0'}`,
            borderRadius: 20,
            padding: '28px 26px 24px',
            boxShadow: isDark
              ? '0 28px 70px rgba(2, 6, 23, 0.85)'
              : '0 24px 60px rgba(15, 23, 42, 0.24)'
          }
        }}
      >
        <div style={{ textAlign: 'center' }}>
          {/* Status Icon Halo */}
          <div
            style={{
              width: 64,
              height: 64,
              margin: '0 auto 16px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: isUrgent
                ? 'rgba(239, 68, 68, 0.16)'
                : 'rgba(245, 158, 11, 0.16)',
              border: `1.5px solid ${isUrgent ? 'rgba(239, 68, 68, 0.45)' : 'rgba(245, 158, 11, 0.45)'}`,
              color: isUrgent ? '#ef4444' : '#f59e0b',
              fontSize: 30
            }}
          >
            <ClockCircleOutlined />
          </div>

          <div
            style={{
              fontSize: 18,
              fontWeight: 800,
              color: isDark ? '#f8fafc' : '#0f172a',
              marginBottom: 6,
              lineHeight: 1.35
            }}
          >
            ការព្រមានអំពីការផុតកំណត់ Session
          </div>
          <div
            style={{
              fontSize: 12.5,
              fontWeight: 600,
              color: isUrgent ? '#ef4444' : (isDark ? '#fbbf24' : '#d97706'),
              letterSpacing: '0.02em',
              marginBottom: 14
            }}
          >
            Session Inactivity Auto-Logout Warning
          </div>

          <p
            style={{
              fontSize: 13.5,
              lineHeight: 1.6,
              color: isDark ? '#cbd5e1' : '#475569',
              margin: '0 0 18px'
            }}
          >
            អ្នកមិនមានសកម្មភាពនៅក្នុងប្រព័ន្ធមួយរយៈពេលហើយ។ ដើម្បីសុវត្ថិភាពគណនី ប្រព័ន្ធនឹងផ្ដាច់ Session ដោយស្វ័យប្រវត្តិក្នុងរយៈពេល៖
          </p>

          {/* Countdown Display Box */}
          <div
            style={{
              padding: '14px 18px',
              borderRadius: 14,
              background: isDark ? 'rgba(15, 23, 42, 0.72)' : '#f8fafc',
              border: `1px solid ${isUrgent ? 'rgba(239,68,68,0.4)' : (isDark ? 'rgba(148,163,184,0.18)' : '#e2e8f0')}`,
              marginBottom: 20
            }}
          >
            <div
              style={{
                fontSize: 38,
                fontWeight: 900,
                fontVariantNumeric: 'tabular-nums',
                letterSpacing: '0.04em',
                color: isUrgent ? '#ef4444' : (isDark ? '#f8fafc' : '#0f172a'),
                lineHeight: 1.15,
                marginBottom: 10
              }}
            >
              {formatCountdown(remainingSeconds)}
            </div>
            <Progress
              percent={percent}
              showInfo={false}
              strokeColor={isUrgent ? '#ef4444' : '#f59e0b'}
              trailColor={isDark ? 'rgba(148,163,184,0.18)' : '#e2e8f0'}
              size="small"
            />
            <div
              style={{
                marginTop: 6,
                fontSize: 11.5,
                color: isDark ? '#94a3b8' : '#64748b'
              }}
            >
              Auto-logout after {sessionPolicy?.timeoutMinutes || 20} minute(s) of inactivity
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <Button
              type="primary"
              size="large"
              block
              icon={<SafetyCertificateOutlined />}
              onClick={extendSession}
              style={{
                height: 44,
                borderRadius: 12,
                fontWeight: 700,
                background: 'linear-gradient(135deg, #2563eb 0%, #4f46e5 100%)',
                border: 'none',
                boxShadow: '0 8px 20px rgba(37, 99, 235, 0.35)'
              }}
            >
              បន្តប្រើប្រាស់ (Stay Signed In)
            </Button>

            <Button
              danger
              size="large"
              block
              icon={<LogoutOutlined />}
              onClick={() => logout('manual')}
              style={{
                height: 42,
                borderRadius: 12,
                fontWeight: 600,
                background: isDark ? 'rgba(239, 68, 68, 0.1)' : undefined
              }}
            >
              ចាកចេញឥឡូវ (Logout Now)
            </Button>
          </div>
        </div>
      </Modal>
    </ConfigProvider>
  );
}
