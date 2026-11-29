import React from 'react';
import { Card, Button, Typography, Space, Row, Col, Tag, Divider, Tooltip } from 'antd';
import {
  FileSearchOutlined,
  HomeOutlined,
  ArrowLeftOutlined,
  AppstoreOutlined,
  ShoppingCartOutlined,
  ShopOutlined,
  BuildOutlined,
  BankOutlined,
  SettingOutlined,
  CopyOutlined,
  CompassOutlined
} from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAdminTheme } from '../../hooks/useAdminTheme';
import { useTranslation } from '../../contexts/LanguageContext';
import { useAdminModules } from '../../contexts/AdminModulesContext';

const { Title, Text } = Typography;

const AdminNotFoundPage = ({ requestedModule, requestedMenu }) => {
  const adminTheme = useAdminTheme();
  const { t } = useTranslation();
  const { isModuleOpen } = useAdminModules();
  const location = useLocation();
  const navigate = useNavigate();

  const searchParams = new URLSearchParams(location.search);
  const activeModule = requestedModule || searchParams.get('module');
  const activeMenu = requestedMenu || searchParams.get('menu');
  const fullAttemptedUrl = `${location.pathname}${location.search}`;

  const copyUrl = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
    }
  };

  const quickShortcuts = [
    {
      moduleKey: 'inventory',
      title: t('inventory_and_stock', 'Inventory & Products'),
      desc: t('inventory_desc', 'Stock balances, catalog items, categories, and warehouses.'),
      route: '/admins/products',
      icon: <AppstoreOutlined style={{ fontSize: 20, color: '#2563eb' }} />,
      accent: '#2563eb'
    },
    {
      moduleKey: 'sales',
      title: t('sales_invoicing', 'Sales & Invoices'),
      desc: t('sales_desc', 'Customer orders, invoices, deliveries, and payment tracking.'),
      route: '/admins/sales',
      icon: <ShoppingCartOutlined style={{ fontSize: 20, color: '#059669' }} />,
      accent: '#059669'
    },
    {
      moduleKey: 'pos',
      title: t('pos_terminal', 'POS Terminal & Register'),
      desc: t('pos_desc', 'High-speed retail cashier terminal, orders, and table checks.'),
      route: '/admins/pos',
      icon: <ShopOutlined style={{ fontSize: 20, color: '#7c3aed' }} />,
      accent: '#7c3aed'
    },
    {
      moduleKey: 'asset',
      title: t('fixed_assets', 'Fixed Assets & Equipment'),
      desc: t('assets_desc', 'Asset registry, capital equipment, categories, and depreciation.'),
      route: '/admins?module=asset',
      icon: <BuildOutlined style={{ fontSize: 20, color: '#d97706' }} />,
      accent: '#d97706'
    },
    {
      moduleKey: 'accounting',
      title: t('accounting_financial', 'Accounting & Ledgers'),
      desc: t('accounting_desc', 'General ledger, charts of accounts, journals, AP, and AR.'),
      route: '/admins/accounting',
      icon: <BankOutlined style={{ fontSize: 20, color: '#0284c7' }} />,
      accent: '#0284c7'
    },
    {
      moduleKey: 'settings',
      title: t('system_settings', 'System Settings & Config'),
      desc: t('settings_desc', 'Platform settings, branches, permissions, currencies, and backups.'),
      route: '/admins/settings',
      icon: <SettingOutlined style={{ fontSize: 20, color: '#64748b' }} />,
      accent: '#64748b'
    }
  ].filter((item) => !item.moduleKey || isModuleOpen(item.moduleKey));

  return (
    <div style={{ maxWidth: 960, margin: '20px auto 40px', padding: '0 12px' }}>
      <Card
        style={{
          borderRadius: 16,
          background: adminTheme.card || '#ffffff',
          borderColor: adminTheme.border || '#e2e8f0',
          boxShadow: '0 8px 30px rgba(0,0,0,0.04)',
          textAlign: 'center',
          padding: '32px 20px 24px'
        }}
      >
        {/* Visual Badge */}
        <div
          style={{
            width: 76,
            height: 76,
            borderRadius: '50%',
            background: adminTheme.isDark ? 'rgba(239, 68, 68, 0.18)' : '#fee2e2',
            color: '#ef4444',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 34,
            margin: '0 auto 16px',
            boxShadow: '0 4px 14px rgba(239, 68, 68, 0.2)'
          }}
        >
          <CompassOutlined />
        </div>

        <div>
          <Tag color="error" style={{ borderRadius: 999, fontWeight: 700, padding: '3px 14px', fontSize: 12, marginBottom: 10 }}>
            404 NOT FOUND &bull; កំហុស ៤០៤
          </Tag>
        </div>

        <Title level={3} style={{ margin: '6px 0 8px', fontWeight: 800, color: adminTheme.text }}>
          {t('admin_page_not_found', 'រកមិនឃើញទំព័ររដ្ឋបាលនេះឡើយ (Page Not Found)')}
        </Title>

        <Text type="secondary" style={{ fontSize: 14, maxWidth: 640, display: 'inline-block', lineHeight: 1.6 }}>
          {t(
            'admin_page_not_found_desc',
            'តំណភ្ជាប់ ឬម៉ូឌុលរដ្ឋបាលដែលលោកអ្នកបានចូលមើល មិនមាននៅក្នុងប្រព័ន្ធ ឬត្រូវបានផ្លាស់ប្តូរទីតាំង។ សូមពិនិត្យមើល URL ឡើងវិញ ឬប្រើផ្លូវកាត់ខាងក្រោម។'
          )}
        </Text>

        {/* Diagnostic Route Details */}
        <div
          style={{
            maxWidth: 620,
            margin: '22px auto 0',
            padding: '12px 16px',
            borderRadius: 10,
            background: adminTheme.isDark ? '#1e293b' : '#f8fafc',
            border: `1px solid ${adminTheme.isDark ? '#334155' : '#e2e8f0'}`,
            textAlign: 'left',
            fontSize: 12.5
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <Text type="secondary" style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              {t('requested_route_diagnostics', 'ព័ត៌មានលម្អិតនៃ URL (Route Diagnostics)')}
            </Text>
            <Tooltip title={t('copy_url', 'Copy full URL')}>
              <Button type="text" size="small" icon={<CopyOutlined />} onClick={copyUrl} style={{ fontSize: 12 }}>
                Copy
              </Button>
            </Tooltip>
          </div>

          <div style={{ fontFamily: 'Consolas, monospace', wordBreak: 'break-all', color: '#ef4444' }}>
            <span style={{ color: adminTheme.subtext }}>URL: </span>
            {fullAttemptedUrl || '/admins'}
          </div>

          {(activeModule || activeMenu) && (
            <div style={{ marginTop: 6, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {activeModule && (
                <Tag color="orange" style={{ margin: 0 }}>
                  module: <strong>{activeModule}</strong>
                </Tag>
              )}
              {activeMenu && (
                <Tag color="blue" style={{ margin: 0 }}>
                  menu: <strong>{activeMenu}</strong>
                </Tag>
              )}
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div style={{ marginTop: 26, display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Button
            type="primary"
            size="large"
            icon={<HomeOutlined />}
            onClick={() => navigate('/admins')}
            style={{
              borderRadius: 8,
              height: 42,
              paddingLeft: 22,
              paddingRight: 22,
              fontWeight: 600,
              backgroundColor: '#2563eb',
              borderColor: '#2563eb'
            }}
          >
            {t('back_to_dashboard', 'ត្រឡប់ទៅផ្ទាំងគ្រប់គ្រង (Dashboard)')}
          </Button>

          <Button
            size="large"
            icon={<AppstoreOutlined />}
            onClick={() => navigate('/admins?module=modules')}
            style={{ borderRadius: 8, height: 42, paddingLeft: 18, paddingRight: 18, fontWeight: 600 }}
          >
            {t('browse_all_modules', 'បញ្ជីម៉ូឌុលទាំងអស់ (Browse Modules)')}
          </Button>

          <Button
            size="large"
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate(-1)}
            style={{ borderRadius: 8, height: 42, paddingLeft: 16, paddingRight: 16 }}
          >
            {t('go_back', 'ត្រឡប់ក្រោយ (Go Back)')}
          </Button>
        </div>

        {/* Quick Hubs Grid */}
        <Divider style={{ margin: '36px 0 20px', borderColor: adminTheme.border || '#e2e8f0' }}>
          <Text type="secondary" style={{ fontSize: 11.5, textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: 700 }}>
            {t('quick_admin_shortcuts', 'ផ្លូវកាត់ទៅកាន់ផ្នែកពេញនិយម (Quick Shortcuts)')}
          </Text>
        </Divider>

        <Row gutter={[14, 14]} style={{ textAlign: 'left' }}>
          {quickShortcuts.map((item, idx) => (
            <Col xs={24} sm={12} md={8} key={idx}>
              <Card
                hoverable
                size="small"
                onClick={() => navigate(item.route)}
                style={{
                  borderRadius: 10,
                  height: '100%',
                  background: adminTheme.isDark ? '#1e293b' : '#ffffff',
                  borderColor: adminTheme.isDark ? '#334155' : '#e2e8f0',
                  transition: 'all 0.2s ease',
                  cursor: 'pointer'
                }}
                styles={{ body: { padding: 14 } }}
              >
                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 8,
                      background: `${item.accent}14`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    {item.icon}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Text strong style={{ fontSize: 13, color: adminTheme.text, display: 'block' }}>
                      {item.title}
                    </Text>
                    <Text
                      type="secondary"
                      style={{ fontSize: 11.5, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: 1.4 }}
                    >
                      {item.desc}
                    </Text>
                  </div>
                </div>
              </Card>
            </Col>
          ))}
        </Row>
      </Card>
    </div>
  );
};

export default AdminNotFoundPage;
