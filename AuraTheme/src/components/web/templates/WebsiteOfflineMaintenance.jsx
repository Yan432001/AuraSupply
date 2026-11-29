import React, { useState } from 'react';
import { Button, Typography } from 'antd';
import {
  ToolOutlined,
  DashboardOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  GlobalOutlined,
  ArrowRightOutlined,
  CoffeeOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../../contexts/LanguageContext';
import { useAdminModules } from '../../../contexts/AdminModulesContext';
import AuraLogo from '../../common/AuraLogo';

const { Title, Text, Paragraph } = Typography;

const StatusPill = ({ label, tone = 'success', pulse = false }) => {
  const palette = {
    error: {
      bg: 'rgba(239, 68, 68, 0.14)',
      border: 'rgba(239, 68, 68, 0.30)',
      text: '#fca5a5',
      dot: '#ef4444',
    },
    success: {
      bg: 'rgba(16, 185, 129, 0.14)',
      border: 'rgba(16, 185, 129, 0.30)',
      text: '#6ee7b7',
      dot: '#10b981',
    },
    muted: {
      bg: 'rgba(148, 163, 184, 0.12)',
      border: 'rgba(148, 163, 184, 0.25)',
      text: '#cbd5e1',
      dot: '#94a3b8',
    },
  };

  const c = palette[tone] || palette.muted;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '4px 10px',
        borderRadius: 999,
        background: c.bg,
        border: `1px solid ${c.border}`,
        color: c.text,
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: '0.05em',
        lineHeight: 1,
        whiteSpace: 'nowrap',
        flexShrink: 0,
      }}
    >
      <span
        style={{
          width: 6,
          height: 6,
          borderRadius: '50%',
          background: c.dot,
          boxShadow: pulse ? `0 0 8px ${c.dot}` : 'none',
        }}
      />
      {label}
    </span>
  );
};

export default function WebsiteOfflineMaintenance() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isEmenuEnabled } = useAdminModules();
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = () => {
    setRefreshing(true);
    window.location.reload();
  };

  const statusRows = [
    {
      key: 'web',
      icon: <GlobalOutlined style={{ color: '#f87171', fontSize: 15 }} />,
      label: t('public_web_catalog', 'Public Web Catalog & E-Commerce'),
      pillLabel: t('offline', 'OFFLINE'),
      tone: 'error',
      pulse: false,
      onClick: null,
    },
    {
      key: 'emenu',
      icon: <CoffeeOutlined style={{ color: isEmenuEnabled ? '#fb923c' : '#64748b', fontSize: 15 }} />,
      label: t('digital_emenu_channel', 'Digital eMenu (/menu)'),
      pillLabel: isEmenuEnabled ? t('online', 'ONLINE') : t('offline', 'OFFLINE'),
      tone: isEmenuEnabled ? 'success' : 'muted',
      pulse: isEmenuEnabled,
      onClick: isEmenuEnabled ? () => navigate('/menu') : null,
    },
    {
      key: 'erp',
      icon: <DashboardOutlined style={{ color: '#34d399', fontSize: 15 }} />,
      label: t('admin_erp_portal', 'Aura ERP Operations Portal'),
      pillLabel: t('active_online', 'OPERATIONAL'),
      tone: 'success',
      pulse: true,
      onClick: () => navigate('/admins/login'),
    },
  ];

  return (
    <div
      style={{
        minHeight: '100dvh',
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background:
          'radial-gradient(1200px 600px at 15% -10%, rgba(37, 99, 235, 0.16), transparent 60%), radial-gradient(900px 500px at 88% 110%, rgba(234, 88, 12, 0.14), transparent 60%), linear-gradient(180deg, #070b14 0%, #0d1424 52%, #080d18 100%)',
        padding: 'clamp(16px, 4vw, 36px)',
        position: 'relative',
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      {/* Subtle architectural dot-grid backdrop */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.11) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          maskImage: 'radial-gradient(ellipse 75% 70% at 50% 50%, #000 30%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 75% 70% at 50% 50%, #000 30%, transparent 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* Main Glass Card */}
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          width: '100%',
          maxWidth: 540,
          borderRadius: 24,
          background: 'linear-gradient(180deg, rgba(17, 25, 44, 0.90) 0%, rgba(12, 18, 34, 0.94) 100%)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          border: '1px solid rgba(255, 255, 255, 0.09)',
          boxShadow: '0 28px 70px rgba(0, 0, 0, 0.62), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
          padding: 'clamp(24px, 5vw, 40px) clamp(20px, 5vw, 36px)',
          boxSizing: 'border-box',
          textAlign: 'center',
        }}
      >
        {/* Top subtle accent line */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 0,
            left: '18%',
            right: '18%',
            height: 2,
            borderRadius: 999,
            background: 'linear-gradient(90deg, transparent, rgba(249, 115, 22, 0.7), rgba(59, 130, 246, 0.7), transparent)',
          }}
        />

        {/* Brand Logo (high-contrast white text on dark surface) */}
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 20 }}>
          <AuraLogo size={42} textColor="#f8fafc" subtitle="SUPPLY" />
        </div>

        {/* Maintenance Mode Status Pill */}
        <div style={{ marginBottom: 18 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '6px 14px',
              borderRadius: 999,
              background: 'rgba(245, 158, 11, 0.12)',
              border: '1px solid rgba(245, 158, 11, 0.28)',
              color: '#fbbf24',
              fontSize: 11.5,
              fontWeight: 700,
              letterSpacing: '0.06em',
            }}
          >
            <ToolOutlined style={{ fontSize: 12 }} />
            {t('website_offline_maintenance_mode', 'WEBSITE OFFLINE • MAINTENANCE MODE')}
          </span>
        </div>

        {/* Heading & Description */}
        <Title
          level={2}
          style={{
            color: '#f8fafc',
            fontWeight: 800,
            fontSize: 'clamp(22px, 4.2vw, 28px)',
            letterSpacing: '-0.025em',
            lineHeight: 1.22,
            margin: '0 0 10px',
          }}
        >
          {t('storefront_currently_offline', 'Storefront is Currently Offline')}
        </Title>

        <Paragraph
          style={{
            color: '#94a3b8',
            fontSize: 13.5,
            lineHeight: 1.65,
            maxWidth: 440,
            margin: '0 auto 24px',
          }}
        >
          {t(
            'storefront_offline_desc',
            'The public customer storefront and E-commerce catalog have been temporarily disabled in the Admin Modules Switchboard. Backend operations, warehouse fulfillment, and administrative systems remain operational.'
          )}
        </Paragraph>

        {/* System Channel Status Panel */}
        <div
          style={{
            background: 'rgba(4, 9, 20, 0.58)',
            borderRadius: 16,
            border: '1px solid rgba(255, 255, 255, 0.07)',
            marginBottom: 24,
            textAlign: 'left',
            overflow: 'hidden',
          }}
        >
          {statusRows.map((row, idx) => (
            <div
              key={row.key}
              onClick={row.onClick || undefined}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '12px 16px',
                borderBottom: idx < statusRows.length - 1 ? '1px solid rgba(255, 255, 255, 0.06)' : 'none',
                cursor: row.onClick ? 'pointer' : 'default',
                transition: 'background-color 0.16s ease',
              }}
              onMouseEnter={(e) => {
                if (row.onClick) e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.03)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <span
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 9,
                    background: 'rgba(255, 255, 255, 0.04)',
                    border: '1px solid rgba(255, 255, 255, 0.07)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {row.icon}
                </span>
                <Text
                  style={{
                    color: '#e2e8f0',
                    fontSize: 13,
                    fontWeight: 500,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {row.label}
                </Text>
              </div>
              <StatusPill label={row.pillLabel} tone={row.tone} pulse={row.pulse} />
            </div>
          ))}
        </div>

        {/* Clean Stacked Call-to-Actions (100% contained, responsive, zero overflow) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
          {isEmenuEnabled && (
            <Button
              type="primary"
              size="large"
              onClick={() => navigate('/menu')}
              style={{
                width: '100%',
                height: 46,
                borderRadius: 12,
                fontWeight: 700,
                fontSize: 14,
                background: 'linear-gradient(135deg, #ea580c 0%, #f97316 100%)',
                border: '1px solid rgba(251, 146, 60, 0.45)',
                boxShadow: '0 8px 22px rgba(234, 88, 12, 0.28)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              <CoffeeOutlined />
              <span>{t('open_live_digital_emenu', 'Open Live Digital eMenu (/menu)')}</span>
              <ArrowRightOutlined style={{ fontSize: 12, opacity: 0.9 }} />
            </Button>
          )}

          <Button
            type="primary"
            size="large"
            onClick={() => navigate('/admins/login')}
            style={{
              width: '100%',
              height: 46,
              borderRadius: 12,
              fontWeight: 700,
              fontSize: 14,
              background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
              border: '1px solid rgba(96, 165, 250, 0.35)',
              boxShadow: '0 8px 22px rgba(37, 99, 235, 0.26)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            }}
          >
            <DashboardOutlined />
            <span>{t('access_operations_portal', 'Sign in to Operations Portal (Staff & Admin)')}</span>
            <ArrowRightOutlined style={{ fontSize: 12, opacity: 0.9 }} />
          </Button>

          {/* Secondary Utility Actions Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: 10,
              width: '100%',
              marginTop: 2,
            }}
          >
            <Button
              size="middle"
              loading={refreshing}
              icon={<ReloadOutlined />}
              onClick={handleRefresh}
              style={{
                width: '100%',
                height: 40,
                borderRadius: 10,
                color: '#cbd5e1',
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.10)',
                fontWeight: 600,
                fontSize: 13,
              }}
            >
              {t('check_status', 'Check Status')}
            </Button>
            <Button
              size="middle"
              icon={<SafetyCertificateOutlined />}
              onClick={() => navigate('/admins/modules')}
              style={{
                width: '100%',
                height: 40,
                borderRadius: 10,
                color: '#cbd5e1',
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.10)',
                fontWeight: 600,
                fontSize: 13,
              }}
            >
              {t('admin_modules', 'Manage Modules')}
            </Button>
          </div>
        </div>

        {/* Clean Footer */}
        <div
          style={{
            marginTop: 24,
            paddingTop: 16,
            borderTop: '1px solid rgba(255, 255, 255, 0.06)',
          }}
        >
          <Text style={{ color: '#64748b', fontSize: 11.5, lineHeight: 1.5, display: 'block' }}>
            {t('system_id', 'Aura Enterprise B2B Engine')} &bull;{' '}
            {t('contact_admin_notice', 'To restore public access, enable E-commerce in /admins/modules.')}
          </Text>
        </div>
      </div>
    </div>
  );
}
