import React from 'react';
import { useLocation } from 'react-router-dom';
import AdminDashboard from './AdminDashboard';
import ModuleWorkspace from './ModuleWorkspace';
import SystemSettings from './SystemSettings';
import Patients from './Patients';
import AdminCmsManager from './cms/AdminCmsManager';
import AdminSimpleDataManager from './AdminSimpleDataManager';
import AdminProductsManager from './AdminProductsManager';
import BpasInventoryWorkspace from './BpasInventoryWorkspace';
import BpasPurchasesWorkspace from './BpasPurchasesWorkspace';
import BpasPurchaseRequestsWorkspace from './BpasPurchaseRequestsWorkspace';
import BpasAddPurchaseRequestPage from './BpasAddPurchaseRequestPage';
import BpasPurchaseOrdersWorkspace from './BpasPurchaseOrdersWorkspace';
import BpasAddPurchaseOrderPage from './BpasAddPurchaseOrderPage';
import AdminModulesManager from './AdminModulesManager';
import AdminBranchesManager from './AdminBranchesManager';
import AdminWarehousesManager from './AdminWarehousesManager';
import AdminFrontEndManager from './AdminFrontEndManager';
import { useAdminModules } from '../../hooks/useAdminModules';
import { useTranslation } from '../../contexts/LanguageContext';
import { Result, Button } from 'antd';
import { LockOutlined, ControlOutlined } from '@ant-design/icons';
import { erpModules, getModuleByKey, getMenuByKey } from '../../data/erpModules';
import AdminNotFoundPage from './AdminNotFoundPage';

import OrdersManagement from './OrdersManagement';
import SalesListPage from './sales/SalesListPage';
import AddSalePage from './sales/AddSalePage';
import QuotesListPage from './sales/QuotesListPage';
import AddQuotePage from './sales/AddQuotePage';
import SalesOrdersListPage from './sales/SalesOrdersListPage';
import AddSaleOrderPage from './sales/AddSaleOrderPage';
import CustomersManagement from './CustomersManagement';
import UserManagement from './UserManagement';
import AdminAccessControlManager from './AdminAccessControlManager';
import CategoriesPage from './CategoriesPage';
import UnitsManagement from './UnitsManagement';
import InventoryReport from './InventoryReport';
import SalesReport from './SalesReport';
import PosSettingsPage from './pos/PosSettingsPage';
import AccountingWorkspace from './accounting/AccountingWorkspace';
import AssetWorkspace from './assets/AssetWorkspace';
import MoneyExchangeListPage from './money/MoneyExchangeListPage';
import AddMoneyExchangePage from './money/AddMoneyExchangePage';
import MoneyExchangeRatePage from './money/MoneyExchangeRatePage';
import TransferCompaniesPage from './money/TransferCompaniesPage';
import MediaAssetsManagerPage from './MediaAssetsManagerPage';
import AdminCurrencyManager from './AdminCurrencyManager';
import AdminTaxRatesManager from './settings/AdminTaxRatesManager';
import AdminBrandsManager from './settings/AdminBrandsManager';
import AdminVariantsManager from './settings/AdminVariantsManager';
import AdminBackupsManager from './settings/AdminBackupsManager';
import AdminApiKeysManager from './settings/AdminApiKeysManager';
import AdminTelegramsManager from './settings/AdminTelegramsManager';
import RepairWorkspace from './repairs/RepairWorkspace';
import ConcretesWorkspace from './concretes/ConcretesWorkspace';
import LeasingWorkspace from './leasing/LeasingWorkspace';
import AdminErrorBoundary from '../../components/common/AdminErrorBoundary';

const AdminDashboardRouter = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const hasModule = searchParams.has('module');
  const moduleKey = searchParams.get('module');
  const menuKey = searchParams.get('menu');
  const hasSection = searchParams.has('section');
  const { isModuleOpen, toggleModule } = useAdminModules();

  const renderContent = () => {
    // If module is 'modules' or menu is 'module-settings', render AdminModulesManager
    if (moduleKey === 'modules' || menuKey === 'module-settings' || menuKey === 'modules') {
      return <AdminModulesManager />;
    }

  // Unified Companies List (Company / Branch / Biller / Store)
  if (
    moduleKey === 'companies' ||
    moduleKey === 'branches' ||
    moduleKey === 'billers' ||
    menuKey === 'companies-list' ||
    menuKey === 'branches-list' ||
    menuKey === 'branches' ||
    menuKey === 'billers' ||
    menuKey === 'shops' ||
    (moduleKey === 'settings' && (menuKey === 'companies' || menuKey === 'branches' || menuKey === 'billers'))
  ) {
    if (menuKey === 'warehouses-list' || menuKey === 'warehouses') {
      return <AdminWarehousesManager />;
    }
    return <AdminBranchesManager />;
  }

  // Warehouse Groups, Sub-Warehouses, Per-Warehouse Stock & User Permissions
  if (
    moduleKey === 'warehouses' ||
    menuKey === 'warehouses' ||
    menuKey === 'warehouses-list' ||
    menuKey === 'warehouses-manage' ||
    (moduleKey === 'settings' && (menuKey === 'warehouses' || menuKey === 'warehouses-list'))
  ) {
    return <AdminWarehousesManager />;
  }

  // Access Control & Role Governance (aura_groups, aura_permission_keys, aura_user_billers, aura_user_permissions)
  if (
    moduleKey === 'access' ||
    moduleKey === 'access-control' ||
    moduleKey === 'roles' ||
    moduleKey === 'permissions' ||
    menuKey === 'access-control' ||
    menuKey === 'permissions' ||
    menuKey === 'user-permissions' ||
    menuKey === 'group-permissions' ||
    menuKey === 'user-groups' ||
    menuKey === 'roles' ||
    menuKey === 'supplier-approvals' ||
    menuKey === 'audit-trail' ||
    menuKey === 'audit-trails' ||
    (moduleKey === 'settings' && (
      menuKey === 'access-control' ||
      menuKey === 'permissions' ||
      menuKey === 'user-permissions' ||
      menuKey === 'roles' ||
      menuKey === 'user-groups' ||
      menuKey === 'audit-trail' ||
      menuKey === 'audit-trails'
    ))
  ) {
    const tab = menuKey === 'supplier-approvals'
      ? 'pending-suppliers'
      : (menuKey === 'permissions' || menuKey === 'user-permissions' || menuKey === 'group-permissions')
      ? 'matrix'
      : (menuKey === 'audit-trails' || menuKey === 'audit-trail')
      ? 'telemetry'
      : 'groups';
    return <AdminAccessControlManager initialTab={tab} />;
  }

  // Unified Website & Storefront Manager (Front-End, Storefront, E-commerce & Website, Website CMS/SME)
  if (
    moduleKey === 'front-end' ||
    moduleKey === 'frontend' ||
    moduleKey === 'ecommerce' ||
    moduleKey === 'cms' ||
    moduleKey === 'storefront' ||
    menuKey === 'website-overview' ||
    menuKey === 'shop-control' ||
    menuKey === 'store-products' ||
    menuKey === 'website-display' ||
    menuKey === 'slider-settings' ||
    menuKey === 'list-pages' ||
    menuKey === 'shop-settings' ||
    menuKey === 'frontend-overview' ||
    menuKey === 'storefront-controls' ||
    menuKey === 'telegram-groups' ||
    menuKey === 'telegram' ||
    (menuKey && menuKey.startsWith('cms'))
  ) {
    return <AdminFrontEndManager initialTab={menuKey} />;
  }

  // Guard for closed modules
  if (moduleKey && !isModuleOpen(moduleKey)) {
    const modConfig = getModuleByKey(moduleKey);
    return (
      <div style={{ padding: '40px 24px' }}>
        <Result
          status="warning"
          icon={<LockOutlined style={{ color: '#ea580c' }} />}
          title={t('module_closed_title', `Module "${t(moduleKey, modConfig?.label || moduleKey)}" is Currently Closed`)}
          subTitle={t('module_closed_desc', 'This module has been deactivated in the ERP Modules Switchboard. Its sidebar menu and dashboard widgets are hidden.')}
          extra={[
            <Button
              type="primary"
              key="enable"
              style={{ background: '#16a34a', borderColor: '#16a34a' }}
              onClick={() => toggleModule(moduleKey, true)}
            >
              {t('reopen_module', `Re-open ${t(moduleKey, modConfig?.label || moduleKey)} Module`)}
            </Button>,
            <Button
              key="manage"
              icon={<ControlOutlined />}
              onClick={() => {
                const params = new URLSearchParams(location.search);
                params.set('module', 'modules');
                window.location.search = params.toString();
              }}
            >
              {t('open_module_switchboard', 'Open Module Switchboard')}
            </Button>,
          ]}
        />
      </div>
    );
  }

  // Inventory & Products (BPAS Inventory Concept UI)
  if (
    moduleKey === 'inventory' ||
    menuKey === 'products' ||
    menuKey === 'add-product' ||
    menuKey === 'import-products' ||
    menuKey === 'print-barcodes' ||
    menuKey === 'stock-counts' ||
    menuKey === 'stock_counts' ||
    moduleKey === 'stock-counts' ||
    moduleKey === 'stock_counts' ||
    menuKey === 'count_stock' ||
    moduleKey === 'quantity-adjustments' ||
    moduleKey === 'quantity_adjustments' ||
    menuKey === 'quantity-adjustments' ||
    menuKey === 'quantity_adjustments' ||
    menuKey === 'add_adjustment' ||
    menuKey === 'add-adjustment' ||
    menuKey === 'cost-adjustments' ||
    moduleKey === 'using-stock' ||
    moduleKey === 'using_stock' ||
    menuKey === 'using-stock' ||
    menuKey === 'using_stock' ||
    menuKey === 'stock-received' ||
    menuKey === 'transfers' ||
    menuKey === 'consignments' ||
    menuKey === 'rewards-exchange'
  ) {
    return <BpasInventoryWorkspace />;
  }

  // Purchase Requests Requisitions
  if (
    menuKey === 'purchase-requests' ||
    menuKey === 'purchase_requests'
  ) {
    return <BpasPurchaseRequestsWorkspace />;
  }
  if (
    menuKey === 'add-purchase-request' ||
    menuKey === 'add_purchase_request'
  ) {
    return <BpasAddPurchaseRequestPage />;
  }

  // Purchase Orders
  if (
    menuKey === 'purchase-orders' ||
    menuKey === 'purchase_orders' ||
    menuKey === 'purchases-orders' ||
    menuKey === 'purchases_orders'
  ) {
    return <BpasPurchaseOrdersWorkspace />;
  }
  if (
    menuKey === 'add-purchase-order' ||
    menuKey === 'add_purchase_order'
  ) {
    return <BpasAddPurchaseOrderPage />;
  }

  // Purchases & Procurement (AURA_v1 BPAS Procurement UI)
  if (
    moduleKey === 'procurement' ||
    moduleKey === 'purchases' ||
    menuKey === 'purchases' ||
    menuKey === 'purchases-list' ||
    menuKey === 'add-purchase' ||
    menuKey === 'report-purchases' ||
    menuKey === 'report-daily-purchases'
  ) {
    return <BpasPurchasesWorkspace />;
  }

  // Accounting & General Ledger (AURA_v1 BPAS Accounting Architecture)
  if (
    moduleKey === 'accounting' ||
    moduleKey === 'accounts' ||
    menuKey === 'accounting' ||
    menuKey === 'chart-of-accounts' ||
    menuKey === 'journal-entries' ||
    menuKey === 'general-ledger' ||
    menuKey === 'ledger' ||
    menuKey === 'cash-book' ||
    menuKey === 'bank-reconcile' ||
    menuKey === 'balance-sheet' ||
    menuKey === 'profit-loss' ||
    menuKey === 'trial-balance' ||
    menuKey === 'ar-ap-aging' ||
    menuKey === 'accounts-receivable' ||
    menuKey === 'accounts-payable' ||
    menuKey === 'financial-reports'
  ) {
    return <AccountingWorkspace />;
  }

  // Fixed Assets & Equipment Management (AURA_v1)
  if (
    moduleKey === 'asset' ||
    moduleKey === 'assets' ||
    menuKey === 'assets' ||
    menuKey === 'assets-list' ||
    menuKey === 'list-assets' ||
    menuKey === 'add-asset' ||
    menuKey === 'asset-depreciation' ||
    menuKey === 'asset-evaluation' ||
    menuKey === 'asset-expenses' ||
    menuKey === 'asset-stock-using' ||
    menuKey === 'asset-categories' ||
    menuKey === 'asset-assignments' ||
    menuKey === 'asset-transfers' ||
    menuKey === 'asset-maintenance' ||
    menuKey === 'asset-disposals' ||
    menuKey === 'asset-reports'
  ) {
    return <AssetWorkspace />;
  }

  // Money Exchange Management (AURA_v1 Money module)
  if (
    moduleKey === 'money_change' ||
    moduleKey === 'money' ||
    moduleKey === 'module_exchange' ||
    menuKey === 'list-exchange-money' ||
    menuKey === 'add-exchange' ||
    menuKey === 'money-exchange-rate' ||
    menuKey === 'transfer-companies' ||
    menuKey === 'money-change-counter' ||
    menuKey === 'exchange-transactions' ||
    menuKey === 'exchange-rates'
  ) {
    if (menuKey === 'add-exchange' || menuKey === 'money-change-counter') {
      return <AddMoneyExchangePage />;
    }
    if (menuKey === 'money-exchange-rate' || menuKey === 'exchange-rates') {
      return <MoneyExchangeRatePage />;
    }
    if (menuKey === 'transfer-companies') {
      return <TransferCompaniesPage />;
    }
    return <MoneyExchangeListPage />;
  }

  // Categories
  if (menuKey === 'categories' || (moduleKey === 'settings' && menuKey === 'categories')) {
    return <CategoriesPage />;
  }

  // Units of Measurement Management (AURA_v1)
  if (menuKey === 'units' || (moduleKey === 'settings' && menuKey === 'units')) {
    return <UnitsManagement />;
  }

  // Quotations (AURA_v1 quotes)
  if (menuKey === 'add-quote' || menuKey === 'create-quote') {
    return <AddQuotePage />;
  }
  if (menuKey === 'quotes' || menuKey === 'quotes-list' || menuKey === 'list-quotes' || menuKey === 'quotes-comparison') {
    return <QuotesListPage />;
  }

  // Add Sale Page
  if (menuKey === 'add-sale' || menuKey === 'create-sale') {
    return <AddSalePage />;
  }

  // Sales Orders (AURA_v1 sales_order)
  if (menuKey === 'add-sale-order' || menuKey === 'create-sale-order') {
    return <AddSaleOrderPage />;
  }
  if (menuKey === 'sale-orders-list' || menuKey === 'sales-orders' || menuKey === 'sales_orders' || menuKey === 'list-sales-order' || menuKey === 'list_sales_order') {
    return <SalesOrdersListPage />;
  }

  // Sales Orders, Commercial Invoices & POS Sales
  if (
    moduleKey === 'sales' ||
    menuKey === 'sales' ||
    menuKey === 'sales-list' ||
    menuKey === 'list-sales' ||
    menuKey === 'sales-invoices' ||
    menuKey === 'pos-sales' ||
    menuKey === 'list_pos' ||
    menuKey === 'list-pos' ||
    menuKey === 'list_POS' ||
    (moduleKey === 'pos' && (menuKey === 'list_pos' || menuKey === 'list-pos' || menuKey === 'list_POS' || menuKey === 'pos-sales'))
  ) {
    return <SalesListPage />;
  }

  // Loans & Microfinance Management System (amy_moto upgraded architecture)
  if (
    moduleKey === 'loans' ||
    moduleKey === 'loan' ||
    [
      'loan-applications',
      'loans-list',
      'missed-repayments',
      'loan-borrowers',
      'loan-products',
      'loan-admin-fees',
      'loan-charges',
      'loan-calculator',
      'loan-settings',
    ].includes(menuKey)
  ) {
    return <ModuleWorkspace />;
  }

  // Leasing & Vehicle Fleet Workspace (AURA_v1 Leasing Architecture)
  if (
    moduleKey === 'leasing' ||
    moduleKey === 'rental' ||
    menuKey === 'leasing-assets' ||
    menuKey === 'leases-list' ||
    menuKey === 'leasing-invoices' ||
    menuKey === 'leasing-blacklists' ||
    menuKey === 'leasing-end'
  ) {
    return <LeasingWorkspace />;
  }

  // Concretes & Command Fleet Workspace (AURA_v1 Concretes Architecture)
  if (
    moduleKey === 'concrete' ||
    moduleKey === 'concretes' ||
    moduleKey === 'truckings' ||
    menuKey === 'concrete' ||
    menuKey === 'concretes' ||
    menuKey === 'concrete-deliveries' ||
    menuKey === 'concrete-trucks' ||
    menuKey === 'concrete-drivers' ||
    menuKey === 'concrete-slumps'
  ) {
    return <ConcretesWorkspace />;
  }

  // Store Sales & Wholesale B2B Workspace
  if (
    moduleKey === 'store_sales' ||
    moduleKey === 'store-sales' ||
    menuKey === 'store-sales-list' ||
    menuKey === 'store-deliveries' ||
    menuKey === 'sales-declarations' ||
    menuKey === 'wholesale-tiering'
  ) {
    return <ModuleWorkspace />;
  }

  // Repairs & Workshop Maintenance Workspace (AURA_v1 Repairs Architecture)
  if (
    moduleKey === 'repairs' ||
    moduleKey === 'repair' ||
    moduleKey === 'maintenance' ||
    menuKey === 'repairs' ||
    menuKey === 'repairs-list' ||
    menuKey === 'add-repair' ||
    menuKey === 'repair-items' ||
    menuKey === 'repair-checks' ||
    menuKey === 'maintenance-schedules' ||
    menuKey === 'repair-diagnostics' ||
    menuKey === 'machine-types' ||
    menuKey === 'repair-technicians' ||
    menuKey === 'repair-warranty'
  ) {
    return <RepairWorkspace />;
  }

  // Legacy Orders Management Fallback
  if (menuKey === 'orders') {
    return <OrdersManagement />;
  }

  // Customers & Clients
  if (
    menuKey === 'report-customers' ||
    (moduleKey !== 'people' && menuKey === 'customers')
  ) {
    return <CustomersManagement />;
  }

  // Unified People Directory & Users (aura_users: Staff, Employee, Officer, Borrower, Customer, Supplier, Student, Parent)
  if (
    moduleKey === 'people' ||
    menuKey === 'people' ||
    menuKey === 'users' ||
    menuKey === 'users-list' ||
    menuKey === 'staff-list' ||
    menuKey === 'user-groups' ||
    menuKey === 'employees' ||
    menuKey === 'officers-list' ||
    menuKey === 'borrowers-list' ||
    menuKey === 'customers-list' ||
    menuKey === 'suppliers-list' ||
    menuKey === 'students-list' ||
    menuKey === 'parents-list' ||
    (moduleKey === 'settings' && menuKey === 'users') ||
    (moduleKey === 'hr' && menuKey === 'employees')
  ) {
    if (menuKey === 'billers-list') {
      return <AdminBranchesManager />;
    }
    if (menuKey === 'customer-groups') {
      return <AdminSimpleDataManager moduleKey="people" menuKey="customer-groups" />;
    }
    return <UserManagement />;
  }

  // Inventory & Stock Reports
  if (
    menuKey === 'report-stock-value' ||
    menuKey === 'report-product-quantity' ||
    menuKey === 'inventory-report'
  ) {
    return <InventoryReport />;
  }

  // Sales Reports
  if (
    menuKey === 'report-sales' ||
    menuKey === 'report-sale-items' ||
    menuKey === 'sales-report'
  ) {
    return <SalesReport />;
  }

  // If module is 'data' or has 'section', render the Simple Data Management UI
  if (moduleKey === 'data' || hasSection || menuKey === 'simple-data' || menuKey === 'data-manager') {
    return <AdminSimpleDataManager />;
  }

  // If no module is specified, show the dashboard
  if (!hasModule) {
    return <AdminDashboard />;
  }
  
  // Currencies & Exchange Rate Management (cdp standard architecture)
  if (
    menuKey === 'currencies' ||
    menuKey === 'currency' ||
    menuKey === 'currency-settings' ||
    (moduleKey === 'settings' && menuKey === 'currencies')
  ) {
    return <AdminCurrencyManager />;
  }

  // Tax Rates Management
  if (
    menuKey === 'tax-rates' ||
    menuKey === 'tax_rates' ||
    menuKey === 'taxes' ||
    (moduleKey === 'settings' && (menuKey === 'tax-rates' || menuKey === 'taxes'))
  ) {
    return <AdminTaxRatesManager />;
  }

  // Brand Master Data
  if (
    menuKey === 'brands' ||
    menuKey === 'brand' ||
    (moduleKey === 'settings' && (menuKey === 'brands' || menuKey === 'brand'))
  ) {
    return <AdminBrandsManager />;
  }

  // Variants & Attributes Matrix
  if (
    menuKey === 'variants' ||
    menuKey === 'attributes' ||
    (moduleKey === 'settings' && (menuKey === 'variants' || menuKey === 'attributes'))
  ) {
    return <AdminVariantsManager />;
  }

  // Database Backups & Data Archives
  if (
    menuKey === 'backups' ||
    menuKey === 'backup' ||
    (moduleKey === 'settings' && (menuKey === 'backups' || menuKey === 'backup'))
  ) {
    return <AdminBackupsManager />;
  }

  // API Keys & Webhooks
  if (
    menuKey === 'api-keys' ||
    menuKey === 'api_keys' ||
    (moduleKey === 'settings' && (menuKey === 'api-keys' || menuKey === 'api_keys'))
  ) {
    return <AdminApiKeysManager />;
  }

  // Telegram Bots & Controls
  if (
    menuKey === 'telegrams' ||
    menuKey === 'telegram' ||
    (moduleKey === 'settings' && (menuKey === 'telegrams' || menuKey === 'telegram'))
  ) {
    return <AdminTelegramsManager />;
  }

  // If the menu is 'pos-settings', render dedicated PosSettingsPage matching AURA_v1
  if (menuKey === 'pos-settings') {
    return <PosSettingsPage />;
  }

  // Media & Assets Folder Manager + Owner Image Crop Settings
  if (
    moduleKey === 'media-assets' ||
    menuKey === 'media-assets' ||
    menuKey === 'assets-folder' ||
    menuKey === 'change-logo'
  ) {
    return <MediaAssetsManagerPage />;
  }

  // If the menu is 'system-settings' or 'settings', or module is settings, render SystemSettings
  if (
    menuKey === 'system-settings' ||
    menuKey === 'settings' ||
    (moduleKey === 'settings' && (!menuKey || menuKey === 'system-settings' || menuKey === 'general'))
  ) {
    return <SystemSettings />;
  }
  
  // If the menu is 'patients', render the Patients component
  if (menuKey === 'patients') {
    return <Patients />;
  }
  
  // Verify if the requested module exists in ERP system modules
  const isKnownModule = Boolean(
    !hasModule ||
    getModuleByKey(moduleKey) ||
    erpModules.some(m => m.key === moduleKey)
  );

  const isKnownMenu = Boolean(
    !menuKey ||
    getMenuByKey(moduleKey, menuKey) ||
    erpModules.some(m => (m.menus || []).some(item => item.key === menuKey || (item.children || []).some(c => c.key === menuKey)))
  );

  // If unknown module or unrecognized link requested in admin, display AdminNotFoundPage inside the system body
  if (hasModule && !isKnownModule) {
    return <AdminNotFoundPage requestedModule={moduleKey} requestedMenu={menuKey} />;
  }

  if (menuKey && !isKnownModule && !isKnownMenu) {
    return <AdminNotFoundPage requestedModule={moduleKey} requestedMenu={menuKey} />;
  }

  // Default: render ModuleWorkspace for recognized ERP modules
  return <ModuleWorkspace />;
  };

  return (
    <AdminErrorBoundary>
      {renderContent()}
    </AdminErrorBoundary>
  );
};

export default AdminDashboardRouter;