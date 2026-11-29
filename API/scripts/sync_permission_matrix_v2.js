/**
 * AuraSupply ERP — Permission Matrix v2 Sync & Migration
 * -----------------------------------------------------------------------------
 * 1. Upserts all granular POS & Cashier operational permissions (from AURA_v1 + AuraSupply POS)
 * 2. Upserts permission keys for ALL 40+ active ERP modules in aura_module_settings
 * 3. Re-categorizes fragmented legacy keys (remove_item, edit_price, close_table, etc.) cleanly
 * 4. Ensures baseline rows in aura_group_permissions (preserving existing customizations)
 * 5. Upgrades MySQL function aura_user_can(user_id, permission_key) to check aura_groups.level
 *
 * Safe & idempotent: can be executed repeatedly without data loss.
 */

const { db } = require('../app/config/utill/helper');

const PERMISSION_SEEDS = [
  // =========================================================================
  // 1. POS & CASHIER GRANULAR OPERATIONAL CONTROLS (AURA_v1 + AuraSupply POS)
  // =========================================================================
  { key: 'pos-index', module: 'pos', action: 'index', label: 'Access POS Terminal' },
  { key: 'pos-checkout', module: 'pos', action: 'checkout', label: 'Complete Sale & Checkout' },
  { key: 'pos-cancel_item', module: 'pos', action: 'cancel_item', label: 'Cancel / Remove Product from Cart' },
  { key: 'pos-void', module: 'pos', action: 'void', label: 'Void / Clear Entire Cart or Bill' },
  { key: 'pos-product_discount', module: 'pos', action: 'product_discount', label: 'Apply Discount on Product Item' },
  { key: 'pos-order_discount', module: 'pos', action: 'order_discount', label: 'Apply Discount on Order Total' },
  { key: 'pos-change_price', module: 'pos', action: 'change_price', label: 'Edit / Override Product Unit Price' },
  { key: 'pos-order_tax', module: 'pos', action: 'order_tax', label: 'Apply / Edit Order Tax' },
  { key: 'pos-shipping', module: 'pos', action: 'shipping', label: 'Apply / Edit Shipping / Delivery Fee' },
  { key: 'pos-hold', module: 'pos', action: 'hold', label: 'Hold / Suspend Bill & Save Table' },
  { key: 'pos-delete_suspended', module: 'pos', action: 'delete_suspended', label: 'Delete Suspended / Held Bill' },
  { key: 'pos-close_table', module: 'pos', action: 'close_table', label: 'Close / Release Table or Room' },
  { key: 'pos-print_bill', module: 'pos', action: 'print_bill', label: 'Print Pre-Check Bill / Reprint Receipt' },
  { key: 'pos-close_register', module: 'pos', action: 'close_register', label: 'Close Cash Register / End Shift' },
  { key: 'pos-view_today_sales', module: 'pos', action: 'view_today_sales', label: 'View Today Sales & Register Summary' },
  { key: 'pos-view_profit', module: 'pos', action: 'view_profit', label: 'View Today Profit & Margin in POS' },
  { key: 'pos-add_expense', module: 'pos', action: 'add_expense', label: 'Add POS Cash Drawer Expense' },
  { key: 'pos-return_sales', module: 'pos', action: 'return_sales', label: 'Process POS Sale Return / Refund' },
  { key: 'pos-customer_stock', module: 'pos', action: 'customer_stock', label: 'Manage Customer Stock / Bottle Keep' },
  { key: 'pos-coupons', module: 'pos', action: 'coupons', label: 'Manage Coupons & Member Cards' },
  { key: 'pos-printers', module: 'pos', action: 'printers', label: 'Manage POS Printers' },
  { key: 'pos-settings', module: 'pos', action: 'settings', label: 'Configure POS Settings' },
  { key: 'remove_item', module: 'pos', action: 'remove_item', label: 'Cancel / Remove Cart Item (AURA_v1 Alias)' },
  { key: 'edit_price', module: 'pos', action: 'edit_price', label: 'Edit / Override Unit Price (AURA_v1 Alias)' },
  { key: 'close_table', module: 'pos', action: 'close_table', label: 'Close / Release Table (AURA_v1 Alias)' },
  { key: 'unlimited-print', module: 'pos', action: 'unlimited_print', label: 'Unlimited Receipt Re-Printing' },

  // =========================================================================
  // 2. INVENTORY & PRODUCTS (AURA_v1 Cost/Price + Modern Inventory)
  // =========================================================================
  { key: 'inventory-index', module: 'inventory', action: 'index', label: 'Access Inventory Module' },
  { key: 'inventory-stock_movement', module: 'inventory', action: 'stock_movement', label: 'View Stock Movement Ledger' },
  { key: 'inventory-warehouses', module: 'inventory', action: 'warehouses', label: 'Manage Warehouses & Stock Distribution' },
  { key: 'inventory-adjustments', module: 'inventory', action: 'adjustments', label: 'Manage Quantity Adjustments' },
  { key: 'inventory-stock_counts', module: 'inventory', action: 'stock_counts', label: 'Manage Stock Counts' },
  { key: 'inventory-cost_adjustments', module: 'inventory', action: 'cost_adjustments', label: 'Manage Cost Adjustments' },
  { key: 'inventory-racks', module: 'inventory', action: 'racks', label: 'Manage Warehouse Racks & Bins' },
  { key: 'products-index', module: 'products', action: 'index', label: 'View Products Catalog' },
  { key: 'products-add', module: 'products', action: 'add', label: 'Add New Product' },
  { key: 'products-edit', module: 'products', action: 'edit', label: 'Edit Product Details' },
  { key: 'products-delete', module: 'products', action: 'delete', label: 'Delete Product' },
  { key: 'products-export', module: 'products', action: 'export', label: 'Export Products CSV/Excel' },
  { key: 'products-cost', module: 'products', action: 'cost', label: 'View Product Cost Price' },
  { key: 'products-price', module: 'products', action: 'price', label: 'View Product Selling Price' },
  { key: 'products-update_cost_and_price', module: 'products', action: 'update_cost_and_price', label: 'Bulk Update Product Cost & Price' },

  // =========================================================================
  // 3. SALES & QUOTATIONS (AURA_v1 Discount/Cancel/Date Parity)
  // =========================================================================
  { key: 'sales-index', module: 'sales', action: 'index', label: 'View Sales Invoices' },
  { key: 'sales-add', module: 'sales', action: 'add', label: 'Create Sales Invoice' },
  { key: 'sales-edit', module: 'sales', action: 'edit', label: 'Edit Sales Invoice' },
  { key: 'sales-delete', module: 'sales', action: 'delete', label: 'Delete Sales Invoice' },
  { key: 'sales-return_sales', module: 'sales', action: 'return_sales', label: 'Process Sales Return / Credit Note' },
  { key: 'sales-product_discount', module: 'sales', action: 'product_discount', label: 'Apply Product Item Discount on Sales' },
  { key: 'sales-order_discount', module: 'sales', action: 'order_discount', label: 'Apply Order Discount on Sales' },
  { key: 'sales-edit_price', module: 'sales', action: 'edit_price', label: 'Edit Product Price on Sales' },
  { key: 'sales-cancel_item', module: 'sales', action: 'cancel_item', label: 'Cancel / Remove Item on Sales' },
  { key: 'sales-void', module: 'sales', action: 'void', label: 'Void / Cancel Sales Invoice' },
  { key: 'change_date', module: 'sales', action: 'change_date', label: 'Change Transaction / Invoice Date' },
  { key: 'change_invoiceNo', module: 'sales', action: 'change_invoiceNo', label: 'Override Invoice Reference No' },

  // =========================================================================
  // 4. ALL ACTIVE ERP MODULES (Synced with AuraSupply erpModules.js)
  // =========================================================================
  // Procurement
  { key: 'procurement-index', module: 'procurement', action: 'index', label: 'Access Procurement Module' },
  { key: 'procurement-add', module: 'procurement', action: 'add', label: 'Create Purchase / PO / PR' },
  { key: 'procurement-edit', module: 'procurement', action: 'edit', label: 'Edit Purchase / PO / PR' },
  { key: 'procurement-delete', module: 'procurement', action: 'delete', label: 'Delete Purchase / PO / PR' },
  { key: 'procurement-approve', module: 'procurement', action: 'approve', label: 'Approve Purchase Orders & Requests' },
  { key: 'procurement-export', module: 'procurement', action: 'export', label: 'Export Procurement Data' },

  // Store Sales
  { key: 'store_sales-index', module: 'store_sales', action: 'index', label: 'Access Store Sales' },
  { key: 'store_sales-add', module: 'store_sales', action: 'add', label: 'Create Store Sale' },
  { key: 'store_sales-edit', module: 'store_sales', action: 'edit', label: 'Edit Store Sale' },
  { key: 'store_sales-delete', module: 'store_sales', action: 'delete', label: 'Delete Store Sale' },
  { key: 'store_sales-reports', module: 'store_sales', action: 'reports', label: 'View Store Sales Reports' },

  // Asset Management
  { key: 'assets-index', module: 'assets', action: 'index', label: 'Access Asset Management' },
  { key: 'assets-add', module: 'assets', action: 'add', label: 'Add Asset' },
  { key: 'assets-edit', module: 'assets', action: 'edit', label: 'Edit Asset' },
  { key: 'assets-delete', module: 'assets', action: 'delete', label: 'Delete Asset' },
  { key: 'assets-depreciation', module: 'assets', action: 'depreciation', label: 'Manage Asset Depreciation' },
  { key: 'assets-maintenance', module: 'assets', action: 'maintenance', label: 'Manage Asset Maintenance' },

  // Leasing / Vehicles
  { key: 'leasing-index', module: 'leasing', action: 'index', label: 'Access Leasing & Vehicles' },
  { key: 'leasing-add', module: 'leasing', action: 'add', label: 'Create Lease Contract / Vehicle' },
  { key: 'leasing-edit', module: 'leasing', action: 'edit', label: 'Edit Lease Contract / Vehicle' },
  { key: 'leasing-delete', module: 'leasing', action: 'delete', label: 'Delete Lease Contract / Vehicle' },
  { key: 'leasing-payments', module: 'leasing', action: 'payments', label: 'Record Lease Payments' },
  { key: 'leasing-blacklists', module: 'leasing', action: 'blacklists', label: 'Manage Leasing Blacklists' },
  { key: 'leasing-reports', module: 'leasing', action: 'reports', label: 'View Leasing Reports' },

  // Repairs & Maintenance
  { key: 'repairs-index', module: 'repairs', action: 'index', label: 'Access Repairs & Service' },
  { key: 'repairs-add', module: 'repairs', action: 'add', label: 'Create Repair Ticket' },
  { key: 'repairs-edit', module: 'repairs', action: 'edit', label: 'Edit Repair Ticket' },
  { key: 'repairs-delete', module: 'repairs', action: 'delete', label: 'Delete Repair Ticket' },
  { key: 'repairs-diagnostics', module: 'repairs', action: 'diagnostics', label: 'Manage Repair Diagnostics' },
  { key: 'repairs-maintenance', module: 'repairs', action: 'maintenance', label: 'Manage Repair Maintenance' },
  { key: 'repairs-settings', module: 'repairs', action: 'settings', label: 'Configure Repair Settings' },

  // Truckings
  { key: 'truckings-index', module: 'truckings', action: 'index', label: 'Access Truckings & Fleet' },
  { key: 'truckings-add', module: 'truckings', action: 'add', label: 'Create Trucking Dispatch / Vehicle' },
  { key: 'truckings-edit', module: 'truckings', action: 'edit', label: 'Edit Trucking Records' },
  { key: 'truckings-delete', module: 'truckings', action: 'delete', label: 'Delete Trucking Records' },
  { key: 'truckings-fuel', module: 'truckings', action: 'fuel', label: 'Manage Fleet Fuel Logs' },
  { key: 'truckings-dispatch', module: 'truckings', action: 'dispatch', label: 'Manage Fleet Dispatch' },

  // Clearances
  { key: 'clearances-index', module: 'clearances', action: 'index', label: 'Access Customs Clearances' },
  { key: 'clearances-add', module: 'clearances', action: 'add', label: 'Create Clearance File' },
  { key: 'clearances-edit', module: 'clearances', action: 'edit', label: 'Edit Clearance File' },
  { key: 'clearances-delete', module: 'clearances', action: 'delete', label: 'Delete Clearance File' },
  { key: 'clearances-tariffs', module: 'clearances', action: 'tariffs', label: 'Manage Customs Tariffs' },

  // Work Orders / Manufacturing
  { key: 'workorder-index', module: 'workorder', action: 'index', label: 'Access Work Orders & Manufacturing' },
  { key: 'workorder-add', module: 'workorder', action: 'add', label: 'Create Work Order' },
  { key: 'workorder-edit', module: 'workorder', action: 'edit', label: 'Edit Work Order' },
  { key: 'workorder-delete', module: 'workorder', action: 'delete', label: 'Delete Work Order' },
  { key: 'workorder-bom', module: 'workorder', action: 'bom', label: 'Manage Bill of Materials (BOM)' },
  { key: 'workorder-complete', module: 'workorder', action: 'complete', label: 'Complete Production / Output' },

  // Clinic / Healthcare
  { key: 'clinic-index', module: 'clinic', action: 'index', label: 'Access Clinic & Healthcare' },
  { key: 'clinic-patients', module: 'clinic', action: 'patients', label: 'Manage Patients' },
  { key: 'clinic-appointments', module: 'clinic', action: 'appointments', label: 'Manage Appointments' },
  { key: 'clinic-consultations', module: 'clinic', action: 'consultations', label: 'Manage Consultations & EMR' },
  { key: 'clinic-prescriptions', module: 'clinic', action: 'prescriptions', label: 'Manage Prescriptions' },
  { key: 'clinic-billing', module: 'clinic', action: 'billing', label: 'Manage Clinic Billing' },

  // Hotel & Rooms
  { key: 'rooms-index', module: 'rooms', action: 'index', label: 'Access Hotel & Rooms' },
  { key: 'rooms-add', module: 'rooms', action: 'add', label: 'Add Room / Rate' },
  { key: 'rooms-edit', module: 'rooms', action: 'edit', label: 'Edit Room / Rate' },
  { key: 'rooms-delete', module: 'rooms', action: 'delete', label: 'Delete Room' },
  { key: 'rooms-bookings', module: 'rooms', action: 'bookings', label: 'Manage Room Bookings & Check-In' },
  { key: 'rooms-housekeeping', module: 'rooms', action: 'housekeeping', label: 'Manage Housekeeping' },

  // Express Tickets
  { key: 'tickets-index', module: 'tickets', action: 'index', label: 'Access Express Tickets' },
  { key: 'tickets-add', module: 'tickets', action: 'add', label: 'Issue Ticket / Booking' },
  { key: 'tickets-edit', module: 'tickets', action: 'edit', label: 'Edit Ticket / Schedule' },
  { key: 'tickets-delete', module: 'tickets', action: 'delete', label: 'Cancel / Delete Ticket' },
  { key: 'tickets-checkin', module: 'tickets', action: 'checkin', label: 'Check-In Passengers' },

  // Gym & Fitness
  { key: 'gym-index', module: 'gym', action: 'index', label: 'Access Gym & Fitness' },
  { key: 'gym-add', module: 'gym', action: 'add', label: 'Add Gym Member / Plan' },
  { key: 'gym-edit', module: 'gym', action: 'edit', label: 'Edit Gym Member / Plan' },
  { key: 'gym-delete', module: 'gym', action: 'delete', label: 'Delete Gym Record' },
  { key: 'gym-memberships', module: 'gym', action: 'memberships', label: 'Manage Gym Memberships' },
  { key: 'gym-checkins', module: 'gym', action: 'checkins', label: 'Manage Gym Check-Ins' },

  // CRM & Leads
  { key: 'crm-index', module: 'crm', action: 'index', label: 'Access CRM & Leads' },
  { key: 'crm-add', module: 'crm', action: 'add', label: 'Add Lead / Inquiry' },
  { key: 'crm-edit', module: 'crm', action: 'edit', label: 'Edit Lead / Deal' },
  { key: 'crm-delete', module: 'crm', action: 'delete', label: 'Delete Lead / Deal' },
  { key: 'crm-pipeline', module: 'crm', action: 'pipeline', label: 'Manage CRM Sales Pipeline' },
  { key: 'crm-inquiries', module: 'crm', action: 'inquiries', label: 'Manage Customer Inquiries' },

  // People Directory
  { key: 'people-index', module: 'people', action: 'index', label: 'Access Unified People Directory' },
  { key: 'people-add', module: 'people', action: 'add', label: 'Add Person / User Account' },
  { key: 'people-edit', module: 'people', action: 'edit', label: 'Edit Person / User Account' },
  { key: 'people-delete', module: 'people', action: 'delete', label: 'Delete Person / User Account' },
  { key: 'people-permissions', module: 'people', action: 'permissions', label: 'Configure Per-User Permission Matrix' },

  // Attendance
  { key: 'attendance-index', module: 'attendance', action: 'index', label: 'Access Attendance Module' },
  { key: 'attendance-add', module: 'attendance', action: 'add', label: 'Add Attendance / Shift Log' },
  { key: 'attendance-edit', module: 'attendance', action: 'edit', label: 'Edit Attendance Record' },
  { key: 'attendance-delete', module: 'attendance', action: 'delete', label: 'Delete Attendance Record' },
  { key: 'attendance-reports', module: 'attendance', action: 'reports', label: 'View Attendance Reports' },

  // Accounting
  { key: 'accounting-index', module: 'accounting', action: 'index', label: 'Access Accounting & Ledgers' },

  // Commission
  { key: 'commission-index', module: 'commission', action: 'index', label: 'Access Commissions' },
  { key: 'commission-add', module: 'commission', action: 'add', label: 'Add Commission Rule / Record' },
  { key: 'commission-edit', module: 'commission', action: 'edit', label: 'Edit Commission Record' },
  { key: 'commission-delete', module: 'commission', action: 'delete', label: 'Delete Commission Record' },
  { key: 'commission-payout', module: 'commission', action: 'payout', label: 'Approve & Pay Commissions' },

  // Money Exchange
  { key: 'money_change-index', module: 'money_change', action: 'index', label: 'Access Money Exchange' },
  { key: 'money_change-add', module: 'money_change', action: 'add', label: 'Create Exchange Transaction' },
  { key: 'money_change-edit', module: 'money_change', action: 'edit', label: 'Edit Exchange Transaction' },
  { key: 'money_change-delete', module: 'money_change', action: 'delete', label: 'Delete Exchange Transaction' },
  { key: 'money_change-rates', module: 'money_change', action: 'rates', label: 'Manage Currency Exchange Rates' },
  { key: 'money_change-reports', module: 'money_change', action: 'reports', label: 'View Money Exchange Reports' },

  // Tax
  { key: 'tax-index', module: 'tax', action: 'index', label: 'Access Tax & VAT Management' },
  { key: 'tax-add', module: 'tax', action: 'add', label: 'Create Tax Declaration' },
  { key: 'tax-edit', module: 'tax', action: 'edit', label: 'Edit Tax Declaration' },
  { key: 'tax-delete', module: 'tax', action: 'delete', label: 'Delete Tax Declaration' },
  { key: 'tax-filing', module: 'tax', action: 'filing', label: 'Submit / Export Tax Filings' },

  // Companies / Branches / Billers
  { key: 'companies-index', module: 'companies', action: 'index', label: 'Access Companies & Stores' },
  { key: 'companies-add', module: 'companies', action: 'add', label: 'Create Company / Branch / Store' },
  { key: 'companies-edit', module: 'companies', action: 'edit', label: 'Edit Company / Branch / Store' },
  { key: 'companies-delete', module: 'companies', action: 'delete', label: 'Delete Company / Branch / Store' },
  { key: 'companies-settings', module: 'companies', action: 'settings', label: 'Configure Store Settings' },

  // Website & Storefront (Front-End)
  { key: 'front-end-index', module: 'front-end', action: 'index', label: 'Access Website & Storefront' },
  { key: 'front-end-cms', module: 'front-end', action: 'cms', label: 'Manage CMS Pages & Content' },
  { key: 'front-end-banners', module: 'front-end', action: 'banners', label: 'Manage Storefront Banners & Sliders' },
  { key: 'front-end-orders', module: 'front-end', action: 'orders', label: 'Manage Online Website Orders' },
  { key: 'front-end-settings', module: 'front-end', action: 'settings', label: 'Configure Storefront Theme & SEO' },

  // eMenu (Digital QR Menu)
  { key: 'emenu-index', module: 'emenu', action: 'index', label: 'Access eMenu Digital QR Hub' },
  { key: 'emenu-manage', module: 'emenu', action: 'manage', label: 'Manage eMenu Items & Categories' },
  { key: 'emenu-qr', module: 'emenu', action: 'qr', label: 'Generate & Print Table QR Codes' },
  { key: 'emenu-orders', module: 'emenu', action: 'orders', label: 'Manage Live eMenu Orders' },
  { key: 'emenu-settings', module: 'emenu', action: 'settings', label: 'Configure eMenu Store Settings' },

  // Telegram Mini App
  { key: 'telegram-index', module: 'telegram', action: 'index', label: 'Access Telegram Mini App Hub' },
  { key: 'telegram-orders', module: 'telegram', action: 'orders', label: 'Manage Telegram Orders' },
  { key: 'telegram-bot_settings', module: 'telegram', action: 'bot_settings', label: 'Configure Telegram Bot & Webhook' },
  { key: 'telegram-broadcast', module: 'telegram', action: 'broadcast', label: 'Send Telegram Broadcast Alerts' },

  // Reports
  { key: 'reports-index', module: 'reports', action: 'index', label: 'Access Reports & Analytics' },
  { key: 'reports-stock_movement', module: 'reports', action: 'stock_movement', label: 'Stock Movement & Valuation Report' },
  { key: 'reports-profit_loss', module: 'reports', action: 'profit_loss', label: 'Profit & Loss Report' },
  { key: 'reports-cash_register', module: 'reports', action: 'cash_register', label: 'POS Cash Register Report' },
  { key: 'reports-oversold', module: 'reports', action: 'oversold', label: 'Oversold / Negative Stock Report' },

  // Settings & Security
  { key: 'settings-index', module: 'settings', action: 'index', label: 'Access System Settings' },
  { key: 'system_settings', module: 'settings', action: 'system_settings', label: 'Manage Global System Settings' },
  { key: 'bulk_actions', module: 'settings', action: 'bulk_actions', label: 'Perform Bulk Actions / Mass Operations' },
];

// Clean default baseline permissions for standard non-owner roles (only seeded if role lacks key)
const CASHIER_BASE_ALLOW = [
  'pos-index',
  'pos-checkout',
  'pos-hold',
  'pos-print_bill',
  'pos-view_today_sales',
  'customers-index',
  'customers-add',
  'products-index',
  'products-price',
  'sales-index',
];

const SALESMAN_BASE_ALLOW = [
  'pos-index',
  'pos-checkout',
  'pos-hold',
  'pos-print_bill',
  'pos-view_today_sales',
  'pos-product_discount',
  'sales-index',
  'sales-add',
  'sales-edit',
  'quotes-index',
  'quotes-add',
  'customers-index',
  'customers-add',
  'crm-index',
  'crm-add',
  'products-index',
  'products-price',
  'inventory-index',
  'calendar-index',
];

const STOCK_BASE_ALLOW = [
  'inventory-index',
  'inventory-stock_movement',
  'inventory-warehouses',
  'inventory-adjustments',
  'inventory-stock_counts',
  'inventory-racks',
  'products-index',
  'products-add',
  'products-edit',
  'products-export',
  'products-price',
  'transfers-index',
  'transfers-add',
  'transfers-edit',
  'purchases-index',
  'procurement-index',
  'reports-index',
  'reports-stock_movement',
  'reports-oversold',
];

const ACCOUNT_BASE_ALLOW = [
  'accounting-index',
  'accounts-index',
  'accounts-add',
  'accounts-edit',
  'expenses-index',
  'expenses-add',
  'expenses-edit',
  'payroll-index',
  'payrolls-index',
  'tax-index',
  'reports-index',
  'reports-profit_loss',
  'reports-cash_register',
  'sales-index',
  'purchases-index',
  'products-index',
  'products-cost',
  'products-price',
];

const BRANCH_BASE_ALLOW = [
  'pos-index',
  'pos-checkout',
  'pos-cancel_item',
  'pos-void',
  'pos-product_discount',
  'pos-order_discount',
  'pos-change_price',
  'pos-order_tax',
  'pos-shipping',
  'pos-hold',
  'pos-delete_suspended',
  'pos-close_table',
  'pos-print_bill',
  'pos-close_register',
  'pos-view_today_sales',
  'pos-view_profit',
  'pos-add_expense',
  'pos-return_sales',
  'pos-customer_stock',
  'pos-coupons',
  'remove_item',
  'edit_price',
  'close_table',
  'inventory-index',
  'inventory-stock_movement',
  'inventory-adjustments',
  'inventory-stock_counts',
  'products-index',
  'products-add',
  'products-edit',
  'products-cost',
  'products-price',
  'sales-index',
  'sales-add',
  'sales-edit',
  'sales-return_sales',
  'sales-product_discount',
  'sales-order_discount',
  'procurement-index',
  'purchases-index',
  'purchases-add',
  'customers-index',
  'customers-add',
  'customers-edit',
  'suppliers-index',
  'expenses-index',
  'expenses-add',
  'reports-index',
  'reports-stock_movement',
  'reports-cash_register',
  'reports-oversold',
  'emenu-index',
  'emenu-orders',
  'telegram-index',
  'telegram-orders',
];

async function run() {
  console.log('[PermSync v2] Starting permission matrix sync...');

  // 1. Upsert all canonical keys into aura_permission_keys
  let upsertedKeys = 0;
  for (const item of PERMISSION_SEEDS) {
    await db.query(
      `INSERT INTO aura_permission_keys (permission_key, module, action, area, label, is_active)
       VALUES (?, ?, ?, 'admin', ?, 1)
       ON DUPLICATE KEY UPDATE
         module = VALUES(module),
         action = VALUES(action),
         label = VALUES(label),
         is_active = 1`,
      [item.key, item.module, item.action, item.label]
    );
    upsertedKeys++;
  }
  console.log(`[PermSync v2] Upserted ${upsertedKeys} canonical permission keys.`);

  // 2. Fix typo module 'eports' -> 'reports' if present
  await db.query("UPDATE aura_permission_keys SET module = 'reports' WHERE module = 'eports'").catch(() => {});
  await db.query("UPDATE aura_permission_keys SET module = 'pos' WHERE permission_key IN ('pos_settings','list_printers','tables-index')").catch(() => {});

  // 3. Ensure aura_group_permissions has rows for all active keys across all groups
  const [groups] = await db.query('SELECT id, name, level FROM aura_groups ORDER BY level, id');
  const [allActiveKeys] = await db.query('SELECT permission_key FROM aura_permission_keys WHERE is_active = 1');
  const allKeyList = allActiveKeys.map((r) => r.permission_key);

  const roleDefaultMap = {
    cashier: new Set(CASHIER_BASE_ALLOW),
    salesman: new Set(SALESMAN_BASE_ALLOW),
    stock: new Set(STOCK_BASE_ALLOW),
    account: new Set(ACCOUNT_BASE_ALLOW),
    branch: new Set(BRANCH_BASE_ALLOW),
    shop: new Set(BRANCH_BASE_ALLOW),
    store: new Set(BRANCH_BASE_ALLOW),
    staff: new Set(CASHIER_BASE_ALLOW),
  };

  for (const g of groups) {
    const roleLower = String(g.name || '').toLowerCase();
    const isFullRole = Number(g.id) === 1 || Number(g.id) === 2 || Number(g.level) <= 2 || roleLower === 'owner' || roleLower === 'admin';
    const allowSet = roleDefaultMap[roleLower] || null;

    // Fetch existing keys for this group so we never clobber admin customizations
    const [existingRows] = await db.query(
      'SELECT permission_key, allowed FROM aura_group_permissions WHERE group_id = ?',
      [g.id]
    );
    const existingMap = new Map(existingRows.map((r) => [r.permission_key, Number(r.allowed)]));

    const toInsert = [];
    for (const key of allKeyList) {
      if (!existingMap.has(key)) {
        const defaultVal = isFullRole ? 1 : (allowSet && allowSet.has(key) ? 1 : 0);
        toInsert.push([g.id, key, defaultVal]);
      }
    }

    if (toInsert.length > 0) {
      const chunkSize = 200;
      for (let i = 0; i < toInsert.length; i += chunkSize) {
        const chunk = toInsert.slice(i, i + chunkSize);
        await db.query(
          'INSERT IGNORE INTO aura_group_permissions (group_id, permission_key, allowed) VALUES ?',
          [chunk]
        );
      }
      console.log(`[PermSync v2] Seeded ${toInsert.length} missing permission rows for group #${g.id} (${g.name}).`);
    }

    // For admin (group 2), ensure all newly added keys are enabled (allowed = 1)
    if (Number(g.id) === 2) {
      await db.query(
        'UPDATE aura_group_permissions SET allowed = 1 WHERE group_id = 2 AND permission_key IN (?)',
        [PERMISSION_SEEDS.map((p) => p.key)]
      );
    }

    // For cashier (group 15), ensure core POS checkout permissions are on if cashier had 0 POS permissions previously
    if (roleLower === 'cashier') {
      const hasPosCheckout = existingMap.get('pos-checkout');
      if (hasPosCheckout === undefined) {
        await db.query(
          'UPDATE aura_group_permissions SET allowed = 1 WHERE group_id = ? AND permission_key IN (?)',
          [g.id, CASHIER_BASE_ALLOW]
        );
        console.log(`[PermSync v2] Applied safe default POS permissions for Cashier role (#${g.id}).`);
      }
    }
  }

  // 4. Upgrade SQL function aura_user_can() to check aura_groups.level as well as aura_users.level
  try {
    await db.query('DROP FUNCTION IF EXISTS aura_user_can');
    await db.query(`
      CREATE FUNCTION aura_user_can(
        p_user_id INT UNSIGNED,
        p_key VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
      ) RETURNS TINYINT(1)
      READS SQL DATA
      BEGIN
        DECLARE v_group INT DEFAULT NULL;
        DECLARE v_status VARCHAR(20) DEFAULT NULL;
        DECLARE v_role VARCHAR(50) DEFAULT NULL;
        DECLARE v_level INT DEFAULT NULL;
        DECLARE v_gname VARCHAR(50) DEFAULT NULL;
        DECLARE v_glevel INT DEFAULT NULL;
        DECLARE v_effect VARCHAR(10) DEFAULT NULL;
        DECLARE v_allowed TINYINT DEFAULT NULL;

        SELECT u.group_id, u.status, u.role, u.level, g.name, g.level
          INTO v_group, v_status, v_role, v_level, v_gname, v_glevel
          FROM aura_users u
          LEFT JOIN aura_groups g ON g.id = u.group_id
         WHERE u.id = p_user_id AND u.deleted_at IS NULL
         LIMIT 1;

        IF v_status IS NULL OR v_status <> 'active' THEN
          RETURN 0;
        END IF;

        IF v_group = 1 OR v_role = 'super_admin' OR v_role = 'owner' OR v_gname = 'owner' OR COALESCE(v_glevel, v_level) = 1 THEN
          RETURN 1;
        END IF;

        SELECT effect INTO v_effect
          FROM aura_user_permissions
         WHERE user_id = p_user_id AND permission_key = p_key
         LIMIT 1;

        IF v_effect = 'deny' THEN RETURN 0; END IF;
        IF v_effect = 'allow' THEN RETURN 1; END IF;

        SELECT allowed INTO v_allowed
          FROM aura_group_permissions
         WHERE group_id = v_group AND permission_key = p_key
         LIMIT 1;

        RETURN COALESCE(v_allowed, 0);
      END
    `);
    console.log('[PermSync v2] Upgraded SQL function aura_user_can().');
  } catch (fnErr) {
    console.warn('[PermSync v2] Warning updating aura_user_can():', fnErr.message);
  }

  const [[totalKeys]] = await db.query('SELECT COUNT(*) AS cnt FROM aura_permission_keys WHERE is_active = 1');
  console.log(`[PermSync v2] COMPLETE! Total active permission keys: ${totalKeys.cnt}`);
  process.exit(0);
}

run().catch((err) => {
  console.error('[PermSync v2] Fatal error:', err);
  process.exit(1);
});
