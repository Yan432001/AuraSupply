import React, { useState, useEffect } from 'react';
import { Card, Tabs, Typography, Badge } from 'antd';
import {
  DashboardOutlined,
  AppstoreOutlined,
  PlusCircleOutlined,
  TagsOutlined,
  UserSwitchOutlined,
  SwapOutlined,
  ToolOutlined,
  CalculatorOutlined,
  StopOutlined,
  BarChartOutlined
} from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from '../../../contexts/LanguageContext';

// Sub-components
import AssetDashboard from './AssetDashboard';
import AssetRegisterPage from './AssetRegisterPage';
import AddAssetPage from './AddAssetPage';
import AssetCategoriesPage from './AssetCategoriesPage';
import AssetAssignmentsPage from './AssetAssignmentsPage';
import AssetTransfersPage from './AssetTransfersPage';
import AssetMaintenancePage from './AssetMaintenancePage';
import AssetDepreciationPage from './AssetDepreciationPage';
import AssetDisposalPage from './AssetDisposalPage';
import AssetReportsPage from './AssetReportsPage';

const { Title, Text } = Typography;

const AssetWorkspace = ({ initialTab = 'dashboard' }) => {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();

  const searchParams = new URLSearchParams(location.search);
  const menuKey = searchParams.get('menu');
  const tabParam = searchParams.get('tab');

  // Map sidebar menuKey / tabParam to activeTab (AURA_v1 asset concept support)
  const resolveTab = () => {
    if (tabParam) {
      if (tabParam === 'list-assets' || tabParam === 'assets-list') return 'register';
      return tabParam;
    }
    const menuToTabMap = {
      'assets-dashboard': 'dashboard',
      dashboard: 'dashboard',
      assets: 'register',
      'assets-list': 'register',
      'list-assets': 'register',
      'add-asset': 'add-asset',
      'create-asset': 'add-asset',
      'asset-categories': 'categories',
      categories: 'categories',
      'asset-assignments': 'assignments',
      assignments: 'assignments',
      'asset-transfers': 'transfers',
      transfers: 'transfers',
      'asset-maintenance': 'maintenance',
      'asset-expenses': 'maintenance',
      expenses: 'maintenance',
      'asset-depreciation': 'depreciation',
      depreciation: 'depreciation',
      'asset-evaluation': 'reports',
      evaluation: 'reports',
      'asset-stock-using': 'maintenance',
      'using-stock': 'maintenance',
      'asset-disposals': 'disposals',
      disposals: 'disposals',
      'asset-reports': 'reports',
      reports: 'reports'
    };
    if (menuKey && menuToTabMap[menuKey]) {
      return menuToTabMap[menuKey];
    }
    return initialTab || 'dashboard';
  };

  const [activeTab, setActiveTab] = useState(resolveTab());

  useEffect(() => {
    setActiveTab(resolveTab());
  }, [location.search]);

  const handleTabChange = (key) => {
    setActiveTab(key);
    const params = new URLSearchParams(location.search);
    const tabToMenuMap = {
      dashboard: 'assets-dashboard',
      register: 'assets-list',
      'add-asset': 'add-asset',
      categories: 'asset-categories',
      assignments: 'asset-assignments',
      transfers: 'asset-transfers',
      maintenance: 'asset-maintenance',
      expenses: 'asset-expenses',
      depreciation: 'asset-depreciation',
      disposals: 'asset-disposals',
      reports: 'asset-reports'
    };
    params.set('module', 'asset');
    params.set('tab', key);
    params.set('menu', tabToMenuMap[key] || key);
    navigate({ search: params.toString() }, { replace: true });
  };

  const tabItems = [
    {
      key: 'dashboard',
      label: (
        <span>
          <DashboardOutlined /> {t('asset_dashboard', 'Dashboard')}
        </span>
      ),
      children: <AssetDashboard onNavigateTab={handleTabChange} />
    },
    {
      key: 'register',
      label: (
        <span>
          <AppstoreOutlined /> {t('asset_register', 'Asset Register')}
        </span>
      ),
      children: (
        <AssetRegisterPage
          onAddNewAsset={() => handleTabChange('add-asset')}
          onNavigateTab={handleTabChange}
        />
      )
    },
    {
      key: 'add-asset',
      label: (
        <span>
          <PlusCircleOutlined style={{ color: '#16a34a' }} /> {t('add_asset', 'Register Asset')}
        </span>
      ),
      children: (
        <AddAssetPage
          onSuccess={() => handleTabChange('register')}
          onCancel={() => handleTabChange('register')}
          onNavigateTab={handleTabChange}
        />
      )
    },
    {
      key: 'categories',
      label: (
        <span>
          <TagsOutlined /> {t('categories', 'Categories')}
        </span>
      ),
      children: (
        <AssetCategoriesPage
          onNavigateTab={handleTabChange}
        />
      )
    },
    {
      key: 'assignments',
      label: (
        <span>
          <UserSwitchOutlined /> {t('custody_assignments', 'Assignments & Returns')}
        </span>
      ),
      children: <AssetAssignmentsPage />
    },
    {
      key: 'transfers',
      label: (
        <span>
          <SwapOutlined /> {t('transfers', 'Transfers')}
        </span>
      ),
      children: <AssetTransfersPage />
    },
    {
      key: 'maintenance',
      label: (
        <span>
          <ToolOutlined /> {t('maintenance', 'Maintenance')}
        </span>
      ),
      children: <AssetMaintenancePage />
    },
    {
      key: 'depreciation',
      label: (
        <span>
          <CalculatorOutlined style={{ color: '#d97706' }} /> {t('depreciation_amortization', 'Depreciation Engine')}
        </span>
      ),
      children: <AssetDepreciationPage />
    },
    {
      key: 'disposals',
      label: (
        <span>
          <StopOutlined style={{ color: '#dc2626' }} /> {t('disposals_scrap', 'Disposals & Scrap')}
        </span>
      ),
      children: <AssetDisposalPage />
    },
    {
      key: 'reports',
      label: (
        <span>
          <BarChartOutlined /> {t('asset_reports', 'Financial Reports')}
        </span>
      ),
      children: <AssetReportsPage />
    }
  ];

  return (
    <div style={{ padding: '20px 24px' }}>
      {/* Workspace Header */}
      <div style={{ marginBottom: 16 }}>
        <Title level={3} style={{ margin: 0, fontWeight: 700, color: '#0f172a' }}>
          {t('asset_management_system', 'Fixed Asset & Equipment Management System')}
        </Title>
        <Text type="secondary" style={{ fontSize: 13 }}>
          {t('asset_workspace_desc', 'Enterprise fixed capital register, straight-line depreciation amortization, equipment custody tracking, maintenance servicing, and scrap write-offs.')}
        </Text>
      </div>

      <Card
        bodyStyle={{ padding: '16px 20px' }}
        style={{ borderRadius: 8, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}
      >
        <Tabs
          activeKey={activeTab}
          onChange={handleTabChange}
          items={tabItems}
          type="line"
          size="large"
          tabBarStyle={{ marginBottom: 20 }}
        />
      </Card>
    </div>
  );
};

export default AssetWorkspace;
