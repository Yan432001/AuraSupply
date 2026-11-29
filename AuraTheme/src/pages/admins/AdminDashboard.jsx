import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Empty,
  Input,
  Row,
  Segmented,
  Select,
  Skeleton,
  Space,
  Spin,
  Switch,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import {
  AccountBookOutlined,
  AlignLeftOutlined,
  ApartmentOutlined,
  AppstoreOutlined,
  AreaChartOutlined,
  ArrowRightOutlined,
  AuditOutlined,
  BankOutlined,
  BarChartOutlined,
  BookOutlined,
  BuildOutlined,
  CalculatorOutlined,
  CalendarOutlined,
  CarOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ContainerOutlined,
  ControlOutlined,
  CustomerServiceOutlined,
  DollarOutlined,
  DownOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  FileTextOutlined,
  GlobalOutlined,
  HeartOutlined,
  HomeOutlined,
  InboxOutlined,
  LockOutlined,
  MedicineBoxOutlined,
  PercentageOutlined,
  PieChartOutlined,
  ProjectOutlined,
  QrcodeOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  ScheduleOutlined,
  SearchOutlined,
  SecurityScanOutlined,
  SendOutlined,
  SettingOutlined,
  ShopOutlined,
  ShoppingCartOutlined,
  SwapOutlined,
  TableOutlined,
  TagOutlined,
  TeamOutlined,
  ToolOutlined,
  UnlockOutlined,
  UpOutlined,
  UserOutlined,
  WalletOutlined,
} from '@ant-design/icons';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../../contexts/AuthContext';
import { useTranslation } from '../../contexts/LanguageContext';
import { buildModulePath, erpModules, flattenMenuItems, getModuleByKey } from '../../data/erpModules';
import { useAdminModules } from '../../hooks/useAdminModules';
import { useAdminTheme } from '../../hooks/useAdminTheme';
import { useBranchesAndBillers, ALL_STORES_ID } from '../../hooks/useBranchesAndBillers';
import { formatCurrency } from '../../utils/uiTheme';

const { Title, Text } = Typography;

const CHART_COLORS = ['#2F6FED', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4', '#EF4444', '#6366F1'];

const SECTION_GROUPS = [
  {
    key: 'operations',
    label: 'Operations',
    color: '#2F6FED',
    keys: ['inventory', 'procurement', 'sales', 'pos', 'asset', 'leasing', 'store_sales'],
  },
  {
    key: 'logistics',
    label: 'Logistics & Projects',
    color: '#0EA5E9',
    keys: ['repairs', 'concretes', 'truckings', 'clearances', 'projects', 'workorder'],
  },
  {
    key: 'specialty',
    label: 'Specialty & Industry',
    color: '#8B5CF6',
    keys: ['clinic', 'schools', 'rooms', 'tickets', 'gym'],
  },
  {
    key: 'people',
    label: 'People & HR',
    color: '#10B981',
    keys: ['crm', 'people', 'hr', 'attendance', 'payroll'],
  },
  {
    key: 'finance',
    label: 'Finance & Banking',
    color: '#F59E0B',
    keys: ['accounting', 'loans', 'pawns', 'savings', 'installments', 'property', 'commission', 'money_change', 'tax', 'expenses'],
  },
  {
    key: 'admin',
    label: 'Administration & Web',
    color: '#64748B',
    keys: ['companies', 'calendar', 'front-end', 'emenu', 'telegram', 'reports', 'settings'],
  },
];

const MODULE_ICONS = {
  inventory: <InboxOutlined />,
  procurement: <ShoppingCartOutlined />,
  sales: <ShopOutlined />,
  pos: <CalculatorOutlined />,
  asset: <ContainerOutlined />,
  leasing: <CarOutlined />,
  store_sales: <GlobalOutlined />,
  repairs: <ToolOutlined />,
  concretes: <BuildOutlined />,
  truckings: <CarOutlined />,
  clearances: <AuditOutlined />,
  projects: <ProjectOutlined />,
  workorder: <BuildOutlined />,
  clinic: <MedicineBoxOutlined />,
  schools: <BookOutlined />,
  rooms: <HomeOutlined />,
  tickets: <TagOutlined />,
  gym: <HeartOutlined />,
  crm: <CustomerServiceOutlined />,
  people: <TeamOutlined />,
  hr: <UserOutlined />,
  attendance: <ScheduleOutlined />,
  payroll: <WalletOutlined />,
  accounting: <AccountBookOutlined />,
  loans: <BankOutlined />,
  pawns: <SafetyCertificateOutlined />,
  savings: <DollarOutlined />,
  installments: <FileTextOutlined />,
  property: <ApartmentOutlined />,
  commission: <PercentageOutlined />,
  money_change: <SwapOutlined />,
  tax: <FileTextOutlined />,
  expenses: <WalletOutlined />,
  companies: <ApartmentOutlined />,
  calendar: <CalendarOutlined />,
  'front-end': <GlobalOutlined />,
  emenu: <QrcodeOutlined />,
  telegram: <SendOutlined />,
  reports: <BarChartOutlined />,
  settings: <SettingOutlined />,
};

// Declarative metric catalog matching `adminDashboard.controller.js` per canonical module
const MODULE_METRIC_DEFS = {
  inventory: {
    primaryCount: ['totalProducts', 'Products'],
    primaryValue: ['positiveStockValuation', 'Stock Value', 'price'],
    alertKey: ['lowStockCount', 'Low Stock'],
    items: [
      { key: 'totalProducts', label: 'SKU Products', type: 'int' },
      { key: 'positiveStockUnits', label: 'Positive Units', type: 'decimal' },
      { key: 'positiveStockValuation', label: 'Retail Valuation', type: 'money', clearance: 'price' },
      { key: 'positiveCostValuation', label: 'Cost Valuation', type: 'money', clearance: 'cost' },
      { key: 'lowStockCount', label: 'Low Stock SKUs', type: 'int', tone: 'warn' },
      { key: 'warehousesCount', label: 'Warehouses', type: 'int' },
    ],
  },
  procurement: {
    primaryCount: ['totalPurchases', 'Purchases'],
    primaryValue: ['totalSpend', 'Total Spend', 'cost'],
    alertKey: ['pendingPRs', 'Pending PR'],
    items: [
      { key: 'totalPurchases', label: 'Purchase Bills', type: 'int' },
      { key: 'receivedCount', label: 'Received Bills', type: 'int' },
      { key: 'totalSpend', label: 'Total Spend', type: 'money', clearance: 'cost' },
      { key: 'totalPaid', label: 'Paid Amount', type: 'money', clearance: 'cost' },
      { key: 'totalPayable', label: 'Open Payable', type: 'money', clearance: 'cost' },
      { key: 'purchaseOrdersCount', label: 'Purchase Orders', type: 'int' },
      { key: 'poValue', label: 'PO Value', type: 'money', clearance: 'cost' },
      { key: 'suppliersCount', label: 'Suppliers', type: 'int' },
    ],
  },
  sales: {
    primaryCount: ['totalSales', 'Invoices'],
    primaryValue: ['wholesaleRevenue', 'Wholesale Rev.', 'price'],
    alertKey: ['pendingOrders', 'Pending'],
    items: [
      { key: 'totalSales', label: 'All Invoices', type: 'int' },
      { key: 'wholesaleRevenue', label: 'Wholesale Rev.', type: 'money', clearance: 'price' },
      { key: 'totalPaid', label: 'Total Paid', type: 'money', clearance: 'price' },
      { key: 'totalReceivable', label: 'Open Receivable', type: 'money', clearance: 'price' },
      { key: 'posRevenue', label: 'POS Revenue', type: 'money', clearance: 'price' },
      { key: 'quotesCount', label: 'Quotations', type: 'int' },
      { key: 'quotesValue', label: 'Quotes Value', type: 'money', clearance: 'price' },
      { key: 'deliveriesCount', label: 'Deliveries', type: 'int' },
    ],
  },
  pos: {
    primaryCount: ['posOrdersCount', 'POS Orders'],
    primaryValue: ['posRevenue', 'POS Sales', 'price'],
    alertKey: ['openRegisters', 'Open Shifts'],
    items: [
      { key: 'posOrdersCount', label: 'POS Receipts', type: 'int' },
      { key: 'posRevenue', label: 'POS Revenue', type: 'money', clearance: 'price' },
      { key: 'posPaid', label: 'POS Paid', type: 'money', clearance: 'price' },
      { key: 'activeCashInHand', label: 'Drawer Cash', type: 'money', clearance: 'price' },
      { key: 'suspendedAmount', label: 'Held Amount', type: 'money', clearance: 'price' },
      { key: 'totalShifts', label: 'Total Shifts', type: 'int' },
      { key: 'openRegisters', label: 'Open Registers', type: 'int' },
      { key: 'suspendedBillsCount', label: 'Held Bills', type: 'int' },
    ],
  },
  asset: {
    primaryCount: ['totalAssets', 'Assets'],
    primaryValue: ['currentValue', 'Book Value', 'cost'],
    alertKey: ['maintenanceDue', 'Maint. Due'],
    items: [
      { key: 'totalAssets', label: 'Fixed Assets', type: 'int' },
      { key: 'activeAssets', label: 'Active Assets', type: 'int' },
      { key: 'currentValue', label: 'Book Value', type: 'money', clearance: 'cost' },
      { key: 'purchaseCost', label: 'Purchase Cost', type: 'money', clearance: 'cost' },
      { key: 'maintenancesCount', label: 'Maint. Logs', type: 'int' },
      { key: 'activeAssignments', label: 'Assigned', type: 'int' },
    ],
  },
  leasing: {
    primaryCount: ['leaseContractsCount', 'Contracts'],
    primaryValue: ['leaseRevenue', 'Lease Revenue', 'price'],
    items: [
      { key: 'vehiclesCount', label: 'Fleet Vehicles', type: 'int' },
      { key: 'reservationsCount', label: 'Reservations', type: 'int' },
      { key: 'leaseContractsCount', label: 'Contracts', type: 'int' },
      { key: 'leaseRevenue', label: 'Lease Revenue', type: 'money', clearance: 'price' },
    ],
  },
  store_sales: {
    primaryCount: ['storeOrdersCount', 'Online Orders'],
    primaryValue: ['storeRevenue', 'Online Rev.', 'price'],
    items: [
      { key: 'storeOrdersCount', label: 'Store Orders', type: 'int' },
      { key: 'storeRevenue', label: 'Store Revenue', type: 'money', clearance: 'price' },
      { key: 'totalSalesOrders', label: 'Sales Orders', type: 'int' },
      { key: 'deliveriesCount', label: 'Deliveries', type: 'int' },
    ],
  },
  repairs: {
    primaryCount: ['totalRepairs', 'Tickets'],
    primaryValue: ['repairsRevenue', 'Repair Rev.', 'price'],
    alertKey: ['openRepairs', 'Open Jobs'],
    items: [
      { key: 'totalRepairs', label: 'Repair Jobs', type: 'int' },
      { key: 'openRepairs', label: 'Open Jobs', type: 'int', tone: 'warn' },
      { key: 'repairsRevenue', label: 'Repair Revenue', type: 'money', clearance: 'price' },
      { key: 'repairChecksCount', label: 'Inspections', type: 'int' },
      { key: 'maintenancesCount', label: 'Maintenance', type: 'int' },
      { key: 'machineTypesCount', label: 'Machine Types', type: 'int' },
    ],
  },
  concretes: {
    primaryCount: ['concreteSalesCount', 'Dispatches'],
    primaryValue: ['concreteRevenue', 'Concrete Rev.', 'price'],
    items: [
      { key: 'concreteSalesCount', label: 'Dispatches', type: 'int' },
      { key: 'totalVolumeM3', label: 'Volume (m3)', type: 'decimal' },
      { key: 'concreteRevenue', label: 'Revenue', type: 'money', clearance: 'price' },
      { key: 'mixerTrucksCount', label: 'Mixer Trucks', type: 'int' },
      { key: 'fuelLogsCount', label: 'Fuel Logs', type: 'int' },
    ],
  },
  truckings: {
    primaryCount: ['deliveriesCount', 'Haul Trips'],
    items: [
      { key: 'fleetTrucks', label: 'Fleet Trucks', type: 'int' },
      { key: 'customerTrucks', label: 'Client Trucks', type: 'int' },
      { key: 'deliveriesCount', label: 'Deliveries', type: 'int' },
    ],
  },
  clearances: {
    primaryCount: ['totalDeliveries', 'Clearances'],
    primaryValue: ['clearedAmount', 'Cleared Val.', 'price'],
    alertKey: ['pendingClearance', 'Pending'],
    items: [
      { key: 'totalDeliveries', label: 'Total Shipments', type: 'int' },
      { key: 'clearedCount', label: 'Cleared', type: 'int' },
      { key: 'pendingClearance', label: 'Pending', type: 'int', tone: 'warn' },
      { key: 'clearedAmount', label: 'Cleared Amount', type: 'money', clearance: 'price' },
    ],
  },
  projects: {
    primaryCount: ['totalProjects', 'Projects'],
    alertKey: ['activeProjects', 'Active'],
    items: [
      { key: 'totalProjects', label: 'Projects', type: 'int' },
      { key: 'activeProjects', label: 'Active', type: 'int' },
      { key: 'tasksCount', label: 'Tasks', type: 'int' },
      { key: 'avgTaskProgress', label: 'Avg Progress', type: 'percent' },
      { key: 'milestonesCount', label: 'Milestones', type: 'int' },
      { key: 'membersCount', label: 'Members', type: 'int' },
    ],
  },
  workorder: {
    primaryCount: ['bomsCount', 'BOMs'],
    items: [
      { key: 'bomsCount', label: 'BOM Formulas', type: 'int' },
      { key: 'activeBoms', label: 'Active BOMs', type: 'int' },
      { key: 'conversionsCount', label: 'Runs', type: 'int' },
      { key: 'producedQuantity', label: 'Produced Qty', type: 'decimal' },
      { key: 'costingsCount', label: 'Costings', type: 'int' },
    ],
  },
  clinic: {
    primaryCount: ['totalVisits', 'Patient Visits'],
    items: [
      { key: 'totalVisits', label: 'Total Visits', type: 'int' },
      { key: 'opdVisits', label: 'OPD Visits', type: 'int' },
      { key: 'ipdAdmissions', label: 'IPD Admissions', type: 'int' },
      { key: 'operationsCount', label: 'Procedures', type: 'int' },
      { key: 'pathologyCount', label: 'Pathology', type: 'int' },
    ],
  },
  schools: {
    primaryCount: ['enrollmentsCount', 'Enrollments'],
    primaryValue: ['totalTuitionFees', 'Tuition Fees', 'price'],
    items: [
      { key: 'enrollmentsCount', label: 'Enrollments', type: 'int' },
      { key: 'classesCount', label: 'Classes', type: 'int' },
      { key: 'teachersCount', label: 'Teachers', type: 'int' },
      { key: 'scholarshipsCount', label: 'Scholarships', type: 'int' },
      { key: 'feeRecordsCount', label: 'Fee Bills', type: 'int' },
      { key: 'totalTuitionFees', label: 'Tuition Total', type: 'money', clearance: 'price' },
    ],
  },
  rooms: {
    primaryCount: ['roomsCount', 'Rooms'],
    alertKey: ['activeOccupied', 'Occupied'],
    items: [
      { key: 'floorsCount', label: 'Floors', type: 'int' },
      { key: 'roomsCount', label: 'Rooms', type: 'int' },
      { key: 'reservationsCount', label: 'Reservations', type: 'int' },
      { key: 'activeOccupied', label: 'Occupied Now', type: 'int' },
    ],
  },
  tickets: {
    primaryCount: ['ticketsCount', 'Tickets'],
    items: [
      { key: 'ticketsCount', label: 'Ticket Types', type: 'int' },
      { key: 'activeTickets', label: 'Active Tiers', type: 'int' },
      { key: 'schedulesCount', label: 'Schedules', type: 'int' },
    ],
  },
  gym: {
    primaryCount: ['bookingsCount', 'Bookings'],
    items: [
      { key: 'workoutsCount', label: 'Workouts', type: 'int' },
      { key: 'workoutSlotsCount', label: 'Time Slots', type: 'int' },
      { key: 'bookingsCount', label: 'Bookings', type: 'int' },
    ],
  },
  crm: {
    primaryCount: ['customersCount', 'Customers'],
    alertKey: ['unreadInquiries', 'Unread'],
    items: [
      { key: 'customersCount', label: 'Customers', type: 'int' },
      { key: 'leadsCount', label: 'Leads', type: 'int' },
      { key: 'customerGroupsCount', label: 'Price Groups', type: 'int' },
      { key: 'inquiriesCount', label: 'Inquiries', type: 'int' },
      { key: 'unreadInquiries', label: 'Unread', type: 'int', tone: 'warn' },
    ],
  },
  people: {
    primaryCount: ['totalUsers', 'All People'],
    items: [
      { key: 'totalUsers', label: 'Directory Total', type: 'int' },
      { key: 'activeUsers', label: 'Active Users', type: 'int' },
      { key: 'staffCount', label: 'Staff / Admin', type: 'int' },
      { key: 'borrowersCount', label: 'Borrowers', type: 'int' },
      { key: 'customersCount', label: 'Customers', type: 'int' },
      { key: 'suppliersCount', label: 'Suppliers', type: 'int' },
    ],
  },
  hr: {
    primaryCount: ['employeesCount', 'Employees'],
    items: [
      { key: 'employeesCount', label: 'Employees', type: 'int' },
      { key: 'departmentsCount', label: 'Departments', type: 'int' },
      { key: 'positionsCount', label: 'Positions', type: 'int' },
      { key: 'contractsCount', label: 'Contracts', type: 'int' },
      { key: 'kpiEvaluationsCount', label: 'KPI Reviews', type: 'int' },
    ],
  },
  attendance: {
    primaryCount: ['attendanceRecords', 'Logs'],
    alertKey: ['pendingLeavesCount', 'Pending Leave'],
    items: [
      { key: 'attendanceRecords', label: 'Check-In Logs', type: 'int' },
      { key: 'todayCheckins', label: 'Today Check-In', type: 'int' },
      { key: 'presentsTotal', label: 'Present Total', type: 'int' },
      { key: 'absentsTotal', label: 'Absent Total', type: 'int' },
      { key: 'overtimeHours', label: 'Overtime Hrs', type: 'decimal' },
      { key: 'pendingLeavesCount', label: 'Pending Leaves', type: 'int', tone: 'warn' },
    ],
  },
  payroll: {
    primaryCount: ['payrollRuns', 'Payslips'],
    primaryValue: ['totalNetPay', 'Net Payroll', 'cost'],
    items: [
      { key: 'payrollRuns', label: 'Payroll Runs', type: 'int' },
      { key: 'totalGrossSalary', label: 'Gross Salary', type: 'money', clearance: 'cost' },
      { key: 'totalNetPay', label: 'Net Paid Pool', type: 'money', clearance: 'cost' },
      { key: 'totalPaidSalary', label: 'Disbursed', type: 'money', clearance: 'cost' },
      { key: 'cashAdvancesCount', label: 'Cash Advances', type: 'int' },
    ],
  },
  accounting: {
    primaryCount: ['glTransactionsCount', 'GL Entries'],
    primaryValue: ['debitTotal', 'Ledger Debit', 'cost'],
    items: [
      { key: 'accountsCount', label: 'Chart Accounts', type: 'int' },
      { key: 'cashAccountsCount', label: 'Cash Accounts', type: 'int' },
      { key: 'glTransactionsCount', label: 'GL Postings', type: 'int' },
      { key: 'debitTotal', label: 'Total Debit', type: 'money', clearance: 'cost' },
      { key: 'creditTotal', label: 'Total Credit', type: 'money', clearance: 'cost' },
      { key: 'openReceivable', label: 'Open AR', type: 'money', clearance: 'price' },
      { key: 'openPayable', label: 'Open AP', type: 'money', clearance: 'cost' },
    ],
  },
  loans: {
    primaryCount: ['applicationsCount', 'Applications'],
    primaryValue: ['disbursedPortfolio', 'Loan Portfolio', 'price'],
    alertKey: ['overdueRepayments', 'Overdue'],
    items: [
      { key: 'applicationsCount', label: 'Applications', type: 'int' },
      { key: 'approvedApplications', label: 'Approved Apps', type: 'int' },
      { key: 'completedApplications', label: 'Completed Apps', type: 'int' },
      { key: 'loansCount', label: 'Loans Count', type: 'int' },
      { key: 'activeLoans', label: 'Active Loans', type: 'int' },
      { key: 'loanProductsCount', label: 'Loan Products', type: 'int' },
      { key: 'disbursedPortfolio', label: 'Portfolio', type: 'money', clearance: 'price' },
      { key: 'outstandingBalance', label: 'Outstanding', type: 'money', clearance: 'price' },
      { key: 'overdueRepayments', label: 'Overdue Dues', type: 'int', tone: 'warn' },
    ],
  },
  pawns: {
    primaryCount: ['pawnsCount', 'Tickets'],
    primaryValue: ['principalTotal', 'Principal', 'price'],
    items: [
      { key: 'pawnsCount', label: 'Pawn Contracts', type: 'int' },
      { key: 'pawnItemsCount', label: 'Collateral Items', type: 'int' },
      { key: 'principalTotal', label: 'Principal Total', type: 'money', clearance: 'price' },
      { key: 'paidTotal', label: 'Collected', type: 'money', clearance: 'price' },
    ],
  },
  savings: {
    primaryCount: ['accountsCount', 'Accounts'],
    primaryValue: ['totalDeposits', 'Deposits', 'price'],
    items: [
      { key: 'accountsCount', label: 'Saving Accounts', type: 'int' },
      { key: 'totalDeposits', label: 'Total Deposits', type: 'money', clearance: 'price' },
      { key: 'savingProductsCount', label: 'Products', type: 'int' },
    ],
  },
  installments: {
    primaryCount: ['contractsCount', 'Contracts'],
    primaryValue: ['outstandingBalance', 'Outstanding', 'price'],
    items: [
      { key: 'contractsCount', label: 'Contracts', type: 'int' },
      { key: 'activeContracts', label: 'Active', type: 'int' },
      { key: 'principalTotal', label: 'Principal', type: 'money', clearance: 'price' },
      { key: 'paidTotal', label: 'Collected', type: 'money', clearance: 'price' },
      { key: 'outstandingBalance', label: 'Outstanding', type: 'money', clearance: 'price' },
    ],
  },
  property: {
    primaryCount: ['projectsCount', 'Developments'],
    primaryValue: ['packagesValue', 'Inventory Val.', 'price'],
    items: [
      { key: 'projectsCount', label: 'Projects', type: 'int' },
      { key: 'packagesCount', label: 'Units / Lots', type: 'int' },
      { key: 'packagesValue', label: 'Packages Value', type: 'money', clearance: 'price' },
    ],
  },
  commission: {
    primaryCount: ['commissionsCount', 'Payouts'],
    primaryValue: ['commissionsAmount', 'Commissions', 'cost'],
    items: [
      { key: 'commissionsCount', label: 'Commission Logs', type: 'int' },
      { key: 'commissionsAmount', label: 'Payout Amount', type: 'money', clearance: 'cost' },
      { key: 'rankRulesCount', label: 'Rank Rules', type: 'int' },
      { key: 'targetsCount', label: 'Sales Targets', type: 'int' },
    ],
  },
  money_change: {
    primaryCount: ['transactionsCount', 'Exchanges'],
    primaryValue: ['totalTurnover', 'Turnover', 'price'],
    items: [
      { key: 'transactionsCount', label: 'Exchange Tx', type: 'int' },
      { key: 'totalTurnover', label: 'Turnover', type: 'money', clearance: 'price' },
      { key: 'commissionTotal', label: 'Fee Earned', type: 'money', clearance: 'price' },
      { key: 'exchangeRatesCount', label: 'Active Rates', type: 'int' },
    ],
  },
  tax: {
    primaryCount: ['taxItemsCount', 'Tax Lines'],
    primaryValue: ['totalOrderTax', 'Tax Total', 'price'],
    items: [
      { key: 'taxItemsCount', label: 'Taxable Items', type: 'int' },
      { key: 'totalOrderTax', label: 'Tax Collected', type: 'money', clearance: 'price' },
      { key: 'taxRatesCount', label: 'Tax Rules', type: 'int' },
      { key: 'declarationsCount', label: 'Declarations', type: 'int' },
    ],
  },
  expenses: {
    primaryCount: ['expensesCount', 'Vouchers'],
    primaryValue: ['totalAmount', 'Expenses', 'cost'],
    items: [
      { key: 'expensesCount', label: 'Expense Bills', type: 'int' },
      { key: 'totalAmount', label: 'Total Expense', type: 'money', clearance: 'cost' },
      { key: 'totalPaid', label: 'Paid Amount', type: 'money', clearance: 'cost' },
      { key: 'categoriesCount', label: 'Categories', type: 'int' },
      { key: 'budgetsCount', label: 'Budgets', type: 'int' },
    ],
  },
  companies: {
    primaryCount: ['billersCount', 'Billers'],
    items: [
      { key: 'billersCount', label: 'Branches / Billers', type: 'int' },
      { key: 'activeBillers', label: 'Active Stores', type: 'int' },
      { key: 'warehousesCount', label: 'Warehouses', type: 'int' },
      { key: 'zonesCount', label: 'Zones', type: 'int' },
      { key: 'totalDirectoryCompanies', label: 'Directory Cos.', type: 'int' },
    ],
  },
  calendar: {
    primaryCount: ['eventsCount', 'Events'],
    items: [
      { key: 'eventsCount', label: 'Events', type: 'int' },
      { key: 'holidaysCount', label: 'Holidays', type: 'int' },
      { key: 'schedulesCount', label: 'Schedules', type: 'int' },
    ],
  },
  'front-end': {
    primaryCount: ['postsCount', 'Articles'],
    alertKey: ['unreadMessages', 'Unread Msg'],
    items: [
      { key: 'postsCount', label: 'CMS Posts', type: 'int' },
      { key: 'totalViews', label: 'Total Views', type: 'int' },
      { key: 'bannersCount', label: 'Banners', type: 'int' },
      { key: 'contactMessagesCount', label: 'Inbox Messages', type: 'int' },
      { key: 'unreadMessages', label: 'Unread Msgs', type: 'int', tone: 'warn' },
      { key: 'newsletterSubscribers', label: 'Subscribers', type: 'int' },
    ],
  },
  emenu: {
    primaryCount: ['menuItemsCount', 'QR Dishes'],
    items: [
      { key: 'enabledStoresCount', label: 'eMenu Stores', type: 'int' },
      { key: 'floorsCount', label: 'Table Zones', type: 'int' },
      { key: 'menuItemsCount', label: 'Menu Items', type: 'int' },
    ],
  },
  telegram: {
    primaryCount: ['botsCount', 'Bots'],
    items: [
      { key: 'botsCount', label: 'Configured Bots', type: 'int' },
      { key: 'activeBots', label: 'Online Bots', type: 'int' },
      { key: 'telegramCustomersCount', label: 'Linked Users', type: 'int' },
    ],
  },
  reports: {
    primaryCount: ['salesRecords', 'Sales Rows'],
    items: [
      { key: 'salesRecords', label: 'Sales Ledger', type: 'int' },
      { key: 'purchaseRecords', label: 'Purchase Ledger', type: 'int' },
      { key: 'glTransactions', label: 'GL Transactions', type: 'int' },
      { key: 'auditEntries', label: 'Audit Records', type: 'int' },
    ],
  },
  settings: {
    primaryCount: ['auditTrailsCount', 'Audit Logs'],
    items: [
      { key: 'groupsCount', label: 'RBAC Roles', type: 'int' },
      { key: 'permissionKeysCount', label: 'Permission Keys', type: 'int' },
      { key: 'loginHistoryCount', label: 'Login Events', type: 'int' },
      { key: 'auditTrailsCount', label: 'Audit Trail', type: 'int' },
      { key: 'apiKeysCount', label: 'API Keys', type: 'int' },
      { key: 'currenciesCount', label: 'Currencies', type: 'int' },
      { key: 'licenseStatus', label: 'License Status', type: 'text' },
      { key: 'licenseExpiresAt', label: 'License Expiry', type: 'text' },
    ],
  },
};

const formatAxisTick = (v, isMoney = false) => {
  const n = Number(v || 0);
  if (!Number.isFinite(n)) return '0';
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  const prefix = isMoney ? '$' : '';
  if (abs >= 1_000_000_000) return `${sign}${prefix}${(abs / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${sign}${prefix}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${prefix}${abs >= 10_000 ? Math.round(abs / 1_000) : (abs / 1_000).toFixed(1)}k`;
  return `${sign}${prefix}${abs}`;
};

const formatCompactNumber = (value) => {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('en-US', { maximumFractionDigits: 2 });
};

const formatSmartMoney = (value, { secretMode = false, cleared = true, compact = true, ultraCompact = false } = {}) => {
  if (!cleared) return 'Locked (RBAC)';
  if (secretMode) return '••••••••';
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return formatCurrency(0);
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  if (compact && abs >= 1_000_000_000) {
    return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
  }
  if (compact && abs >= 1_000_000) {
    return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (ultraCompact && abs >= 10_000) {
    return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  }
  return formatCurrency(num);
};

const DASHBOARD_CACHE_PREFIX = 'aura_dashboard_telemetry_cache_v2_';

const getCachedTelemetry = (range = 'all', storeId = 'all') => {
  if (typeof window === 'undefined') return null;
  try {
    const key = `${DASHBOARD_CACHE_PREFIX}${range}_${storeId}`;
    const raw = sessionStorage.getItem(key) || localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.data || parsed;
  } catch {
    return null;
  }
};

const saveCachedTelemetry = (range = 'all', storeId = 'all', data) => {
  if (typeof window === 'undefined' || !data) return;
  try {
    const key = `${DASHBOARD_CACHE_PREFIX}${range}_${storeId}`;
    sessionStorage.setItem(key, JSON.stringify({ data, savedAt: Date.now() }));
  } catch {}
};

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const themeTokens = useAdminTheme();
  const { adminToken, token, isOwner, isAdmin, user } = useAuth();
  const { isModuleOpen } = useAdminModules();
  const { branches, activeBranch, activeBranchId, isAllStores, canViewAllStores, setActiveBranchId } = useBranchesAndBillers();

  const [dateRange, setDateRange] = useState('all');
  const storeScopeKey = isAllStores ? ALL_STORES_ID : String(activeBranchId || ALL_STORES_ID);
  const initialCached = useMemo(
    () => getCachedTelemetry('all', storeScopeKey) || getCachedTelemetry('all', 'all'),
    []
  );

  const [refreshTick, setRefreshTick] = useState(0);
  const [loading, setLoading] = useState(() => !initialCached);
  const [isSlowLoading, setIsSlowLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [payload, setPayload] = useState(() => initialCached);
  const [secretMode, setSecretMode] = useState(false);
  const [activeDomain, setActiveDomain] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('charts');
  const [chartStyle, setChartStyle] = useState('hbar');
  const [flowChartTab, setFlowChartTab] = useState('flow');
  const [expandedMetricCards, setExpandedMetricCards] = useState({});

  // Detect genuine slow network or lag (only if takes longer than 3.5s)
  useEffect(() => {
    let timer;
    if (loading && !payload) {
      timer = setTimeout(() => setIsSlowLoading(true), 3500);
    } else {
      setIsSlowLoading(false);
    }
    return () => clearTimeout(timer);
  }, [loading, payload]);

  const toggleExpandMetrics = useCallback((moduleKey) => {
    setExpandedMetricCards((prev) => ({ ...prev, [moduleKey]: !prev[moduleKey] }));
  }, []);

  const handleRangeChange = useCallback((nextRange) => {
    const currentScope = isAllStores ? ALL_STORES_ID : String(activeBranchId || ALL_STORES_ID);
    const cached = getCachedTelemetry(nextRange, currentScope);
    if (cached) {
      setPayload(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setErrorMsg('');
    setDateRange(nextRange);
  }, [isAllStores, activeBranchId]);

  const handleRefresh = useCallback(() => {
    setLoading(true);
    setErrorMsg('');
    setRefreshTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const loadTelemetry = async () => {
      try {
        const authToken =
          adminToken ||
          token ||
          (typeof window !== 'undefined' ? window.localStorage.getItem('aura_admin_token') || window.localStorage.getItem('token') : '');

        const currentStoreId = isAllStores ? ALL_STORES_ID : String(activeBranchId || ALL_STORES_ID);
        const isForceRefresh = refreshTick > 0;

        const res = await axios.get('/api/admin/dashboard', {
          params: {
            range: dateRange,
            biller_id: isAllStores ? ALL_STORES_ID : activeBranchId,
            ...(isForceRefresh ? { refresh: 1 } : {}),
          },
          headers: {
            ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
            'X-Active-Biller-Id': isAllStores ? ALL_STORES_ID : String(activeBranchId),
            ...(isForceRefresh ? { 'X-Force-Refresh': '1' } : {}),
          },
          withCredentials: true,
        });

        if (!active) return;
        if (res.data?.success && res.data?.data) {
          setPayload(res.data.data);
          saveCachedTelemetry(dateRange, currentStoreId, res.data.data);
          setErrorMsg('');
        } else {
          setErrorMsg(res.data?.message || 'Unable to load dashboard telemetry.');
        }
      } catch (err) {
        if (!active) return;
        setErrorMsg(err?.response?.data?.message || err?.message || 'Failed to fetch live ERP telemetry.');
      } finally {
        if (active) setLoading(false);
      }
    };

    loadTelemetry();
    return () => {
      active = false;
    };
  }, [adminToken, token, dateRange, refreshTick, activeBranchId, isAllStores]);

  const security = useMemo(() => payload?.security || {}, [payload]);
  const showCost = Boolean(security.showCost ?? (isOwner || Number(user?.show_cost) === 1));
  const showPrice = Boolean(security.showPrice ?? (isOwner || Number(user?.show_price ?? 1) === 1));
  const moduleDetails = useMemo(() => payload?.moduleDetails || {}, [payload]);
  const kpis = useMemo(() => payload?.kpis || {}, [payload]);
  const charts = useMemo(() => payload?.charts || {}, [payload]);
  const alerts = useMemo(() => payload?.alerts || {}, [payload]);

  const hasClearance = useCallback(
    (clearanceType) => {
      if (clearanceType === 'cost') return showCost;
      if (clearanceType === 'price') return showPrice;
      return true;
    },
    [showCost, showPrice]
  );

  const renderMetricValue = useCallback(
    (item, metricsObj) => {
      const raw = metricsObj?.[item.key];
      if (raw === null || raw === undefined || raw === '') return item.type === 'text' ? '—' : '••••';
      if (item.type === 'text') return String(raw);
      if (typeof raw === 'string' && Number.isNaN(Number(raw))) return raw;
      if (item.type === 'money') {
        const cleared = hasClearance(item.clearance);
        const display = formatSmartMoney(raw, { secretMode, cleared, compact: true });
        if (!secretMode && cleared && Math.abs(Number(raw)) >= 1_000_000) {
          return (
            <Tooltip title={formatCurrency(Number(raw))}>
              <span>{display}</span>
            </Tooltip>
          );
        }
        return display;
      }
      if (item.type === 'percent') return `${Number(raw || 0).toFixed(1)}%`;
      if (item.type === 'decimal') return formatCompactNumber(raw);
      return Number(raw || 0).toLocaleString('en-US');
    },
    [hasClearance, secretMode]
  );

  const formatMetricText = useCallback(
    (item, metricsObj) => {
      const raw = metricsObj?.[item.key];
      if (raw === null || raw === undefined || raw === '') return item.type === 'text' ? '—' : '••••';
      if (item.type === 'text') return String(raw);
      if (typeof raw === 'string' && Number.isNaN(Number(raw))) return raw;
      if (item.type === 'money') {
        const cleared = hasClearance(item.clearance);
        return formatSmartMoney(raw, { secretMode, cleared, compact: false });
      }
      if (item.type === 'percent') return `${Number(raw || 0).toFixed(1)}%`;
      if (item.type === 'decimal') return formatCompactNumber(raw);
      return Number(raw || 0).toLocaleString('en-US');
    },
    [hasClearance, secretMode]
  );

  // Merge catalog metadata with live backend RBAC + Switchboard status
  const catalogEntries = useMemo(() => {
    const modMap = new Map(erpModules.map((m) => [m.key, m]));
    const rows = [];

    SECTION_GROUPS.forEach((group) => {
      group.keys.forEach((key) => {
        const meta = modMap.get(key) || getModuleByKey(key) || { key, name: key, category: group.label };
        const backendDetail = moduleDetails[key];
        const enabledLocally = isModuleOpen(key);
        const backendStatus = backendDetail?.status || (enabledLocally ? 'active' : 'disabled');
        const effectiveStatus = !enabledLocally ? 'disabled' : backendStatus;
        const menus = flattenMenuItems(meta.menus || []);
        const submodules = Array.isArray(meta.submodules) ? meta.submodules : [];

        rows.push({
          key,
          name: meta.label || meta.name || key,
          description: meta.description || '',
          domainKey: group.key,
          domainLabel: group.label,
          domainColor: group.color,
          status: effectiveStatus, // 'active' | 'restricted' | 'disabled'
          metrics: effectiveStatus === 'active' ? backendDetail?.metrics || {} : null,
          maskedFields: backendDetail?.maskedFields || [],
          def: MODULE_METRIC_DEFS[key] || { items: [] },
          menus,
          submodules,
        });
      });
    });

    return rows;
  }, [moduleDetails, isModuleOpen]);

  const activeCatalogEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalogEntries.filter((entry) => {
      if (entry.status !== 'active') return false;
      if (activeDomain !== 'all' && entry.domainKey !== activeDomain) return false;
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.key.toLowerCase().includes(q) ||
        entry.domainLabel.toLowerCase().includes(q) ||
        entry.menus.some((m) => (m.label || '').toLowerCase().includes(q)) ||
        entry.submodules.some((s) => (s.label || '').toLowerCase().includes(q))
      );
    });
  }, [catalogEntries, activeDomain, searchQuery]);

  const statusCounts = useMemo(() => {
    let active = 0;
    let restricted = 0;
    let disabled = 0;
    catalogEntries.forEach((e) => {
      if (e.status === 'active') active += 1;
      else if (e.status === 'restricted') restricted += 1;
      else disabled += 1;
    });
    return { active, restricted, disabled, total: catalogEntries.length };
  }, [catalogEntries]);

  const canSeeModule = useCallback(
    (key) => {
      const entry = catalogEntries.find((e) => e.key === key);
      return Boolean(entry && entry.status === 'active');
    },
    [catalogEntries]
  );

  // Build top Executive KPI Cards dynamically from only active/authorized modules
  const executiveCards = useMemo(() => {
    const cards = [];

    if (canSeeModule('sales')) {
      const m = moduleDetails.sales?.metrics || {};
      cards.push({
        key: 'wholesale-rev',
        title: 'Wholesale Sales Revenue',
        value: formatSmartMoney(kpis.wholesaleRevenue?.value ?? m.wholesaleRevenue ?? 0, { secretMode, cleared: showPrice }),
        exact: !secretMode && showPrice ? formatCurrency(kpis.wholesaleRevenue?.value ?? m.wholesaleRevenue ?? 0) : null,
        sub: `${Number(m.wholesaleCount || 0).toLocaleString()} wholesale invoices • AR: ${formatSmartMoney(m.totalReceivable || 0, { secretMode, cleared: showPrice })}`,
        icon: <ShopOutlined />,
        accent: '#2F6FED',
        onClick: () => navigate(buildModulePath('sales')),
      });
    }

    if (canSeeModule('pos')) {
      const m = moduleDetails.pos?.metrics || {};
      cards.push({
        key: 'pos-rev',
        title: 'POS Terminal Sales',
        value: formatSmartMoney(kpis.posRevenue?.value ?? m.posRevenue ?? 0, { secretMode, cleared: showPrice }),
        exact: !secretMode && showPrice ? formatCurrency(kpis.posRevenue?.value ?? m.posRevenue ?? 0) : null,
        sub: `${Number(m.posOrdersCount || 0).toLocaleString()} receipts • ${m.openRegisters || 0} open registers`,
        icon: <CalculatorOutlined />,
        accent: '#06B6D4',
        onClick: () => navigate(buildModulePath('pos')),
      });
    }

    if (canSeeModule('procurement')) {
      const m = moduleDetails.procurement?.metrics || {};
      cards.push({
        key: 'procurement',
        title: 'Procurement Spend',
        value: formatSmartMoney(kpis.purchases?.value ?? m.totalSpend ?? 0, { secretMode, cleared: showCost }),
        exact: !secretMode && showCost ? formatCurrency(kpis.purchases?.value ?? m.totalSpend ?? 0) : null,
        sub: `${Number(m.totalPurchases || 0).toLocaleString()} purchase bills • AP: ${formatSmartMoney(m.totalPayable || 0, { secretMode, cleared: showCost })}`,
        icon: <ShoppingCartOutlined />,
        accent: '#8B5CF6',
        onClick: () => navigate(buildModulePath('procurement')),
      });
    }

    if (canSeeModule('inventory')) {
      const m = moduleDetails.inventory?.metrics || {};
      const positiveStockVal = m.positiveStockValuation ?? kpis.stockValuation?.value ?? 0;
      const netStockVal = m.stockValuation ?? positiveStockVal;
      cards.push({
        key: 'inventory',
        title: 'Inventory Retail Value',
        value: formatSmartMoney(positiveStockVal, { secretMode, cleared: showPrice }),
        exact: !secretMode && showPrice
          ? `Positive stock: ${formatCurrency(positiveStockVal)} • Net (incl. negative SKUs): ${formatCurrency(netStockVal)}`
          : null,
        sub: `${Number(m.totalProducts || 0).toLocaleString()} SKUs • ${Number(m.lowStockCount || 0)} low-stock alerts`,
        icon: <InboxOutlined />,
        accent: '#10B981',
        onClick: () => navigate(buildModulePath('inventory')),
      });
    }

    if (canSeeModule('loans')) {
      const m = moduleDetails.loans?.metrics || {};
      cards.push({
        key: 'loans',
        title: 'Loan Portfolio Disbursed',
        value: formatSmartMoney(m.disbursedPortfolio ?? kpis.loanPortfolio?.value ?? 0, { secretMode, cleared: showPrice }),
        exact: !secretMode && showPrice ? formatCurrency(m.disbursedPortfolio ?? kpis.loanPortfolio?.value ?? 0) : null,
        sub: `${m.applicationsCount || 0} applications • ${m.overdueRepayments || 0} overdue schedules`,
        icon: <BankOutlined />,
        accent: '#F59E0B',
        onClick: () => navigate(buildModulePath('loans')),
      });
    }

    if (canSeeModule('people') || canSeeModule('hr')) {
      const p = moduleDetails.people?.metrics || {};
      const h = moduleDetails.hr?.metrics || {};
      cards.push({
        key: 'people-hr',
        title: 'Unified People & Workforce',
        value: `${Number(p.totalUsers ?? kpis.totalUsers?.value ?? 0).toLocaleString()} Users`,
        sub: `${Number(h.employeesCount ?? kpis.employees?.value ?? 0)} HR employees • ${Number(p.borrowersCount || 0)} borrowers`,
        icon: <TeamOutlined />,
        accent: '#EC4899',
        onClick: () => navigate(buildModulePath(canSeeModule('people') ? 'people' : 'hr')),
      });
    }

    return cards;
  }, [canSeeModule, moduleDetails, kpis, secretMode, showPrice, showCost, navigate]);

  const isDark = Boolean(themeTokens.isDark);
  const axisTickColor = isDark ? '#cbd5e1' : '#64748b';
  const gridStrokeColor = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(148, 163, 184, 0.22)';
  const innerPanelBg = isDark ? 'rgba(15, 23, 42, 0.45)' : '#f8fafc';
  const tileBorderColor = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(226, 232, 240, 0.85)';

  const cardSurfaceStyle = {
    background: themeTokens.card || themeTokens.colorBgContainer,
    border: `1px solid ${tileBorderColor}`,
    borderRadius: 16,
    boxShadow: isDark
      ? '0 8px 24px -4px rgba(0, 0, 0, 0.35)'
      : '0 4px 18px -4px rgba(15, 23, 42, 0.05)',
  };

  const getModuleFullItems = useCallback((entry) => {
    const def = entry.def || { items: [] };
    const m = entry.metrics || {};
    const baseItems = Array.isArray(def.items) ? [...def.items] : [];
    const seenKeys = new Set(baseItems.map((it) => it.key));

    Object.entries(m).forEach(([k, val]) => {
      if (seenKeys.has(k)) return;
      if (val !== null && val !== undefined && (typeof val === 'object' || typeof val === 'boolean')) return;

      const isText = typeof val === 'string' && val.trim() !== '' && Number.isNaN(Number(val));
      const isCountKey =
        /(count|qty|quantity|units|num|shifts|registers|bots|logs|events|keys|currencies|rules|targets|products|loans|contracts|accounts|applications|tickets|rooms|floors|vehicles|trucks|schedules|visitors|employees|departments|positions|students|classes|teachers)$/i.test(
          k
        ) &&
        !/(amount|balance|paid|spend|value|valuation|revenue|cost|price|fee|salary|tax|deposit|disbursed|turnover|payable|receivable)$/i.test(
          k
        );

      const isMoney =
        !isText &&
        !isCountKey &&
        /(cost|price|valuation|revenue|spend|payable|receivable|cashInHand|amount|balance|fee|salary|tax|deposit|disbursed|turnover|profit|income|margin|totalPaid|posPaid|poValue|quotesValue|returnsValue|salesOrdersValue)$/i.test(
          k
        );

      const label = k
        .replace(/_/g, ' ')
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .replace(/\b\w/g, (c) => c.toUpperCase());

      baseItems.push({
        key: k,
        label,
        type: isText ? 'text' : isMoney ? 'money' : 'int',
        ...(isMoney ? { clearance: /cost|spend|payable|salary/i.test(k) ? 'cost' : 'price' } : {}),
      });
    });

    return baseItems;
  }, []);

  const crossModuleChartData = useMemo(
    () =>
      activeCatalogEntries.map((entry) => {
        const m = entry.metrics || {};
        const def = entry.def || { items: [] };
        const allItems = getModuleFullItems(entry);
        const primaryCountKey =
          def.primaryCount?.[0] || allItems.find((i) => i.type !== 'money' && i.type !== 'percent')?.key;
        const primaryRecords =
          primaryCountKey && m[primaryCountKey] !== null && m[primaryCountKey] !== undefined
            ? Number(m[primaryCountKey]) || 0
            : 0;
        const alertCount =
          def.alertKey && m[def.alertKey[0]] !== null && m[def.alertKey[0]] !== undefined
            ? Number(m[def.alertKey[0]]) || 0
            : 0;
        const valKey = def.primaryValue?.[0];
        const valClearance = def.primaryValue?.[2] || 'price';
        const valCleared = !secretMode && hasClearance(valClearance);
        const rawFin = valKey ? m[valKey] : null;
        const financialValue =
          valCleared && rawFin !== null && rawFin !== undefined ? Math.max(0, Number(rawFin) || 0) : 0;
        const financialLabel =
          secretMode || !hasClearance(valClearance) ? '••••' : formatCurrency(financialValue);

        return {
          key: entry.key,
          name: entry.name.length > 14 ? `${entry.name.slice(0, 12)}…` : entry.name,
          fullName: entry.name,
          domainLabel: entry.domainLabel,
          primaryRecords,
          optionsCount: (entry.menus || []).length,
          metricsCount: allItems.length,
          alertCount,
          financialValue,
          financialLabel,
          color: entry.domainColor,
        };
      }),
    [activeCatalogEntries, getModuleFullItems, hasClearance, secretMode]
  );

  const topComparisonModules = useMemo(() => {
    const ranked = [...crossModuleChartData].sort(
      (a, b) => (b.primaryRecords + b.optionsCount * 15) - (a.primaryRecords + a.optionsCount * 15)
    );
    return ranked.slice(0, 8);
  }, [crossModuleChartData]);

  const financialPortfolioBreakdown = useMemo(() => {
    if (!secretMode) {
      const positiveFin = crossModuleChartData
        .filter((d) => d.financialValue > 0)
        .sort((a, b) => b.financialValue - a.financialValue);

      if (positiveFin.length > 0) {
        const totalSum = positiveFin.reduce((sum, item) => sum + item.financialValue, 0);
        const topVal = positiveFin[0]?.financialValue || 1;
        const secondVal = positiveFin[1]?.financialValue || topVal;
        const useLogScale = secondVal > 0 && topVal / secondVal > 40;
        const maxLog = Math.log10(topVal + 1) || 1;

        const items = positiveFin.slice(0, 8).map((d, idx) => {
          const rawPct = totalSum > 0 ? (d.financialValue / totalSum) * 100 : 0;
          const barPct = useLogScale
            ? Math.max(12, Math.round((Math.log10(d.financialValue + 1) / maxLog) * 100))
            : Math.max(6, Math.round((d.financialValue / topVal) * 100));

          return {
            key: d.key,
            name: d.fullName,
            domainLabel: d.domainLabel,
            value: d.financialValue,
            displayValue: formatSmartMoney(d.financialValue, { secretMode: false, cleared: true, compact: true }),
            exactValue: formatCurrency(d.financialValue),
            shareLabel: rawPct >= 0.1 ? `${rawPct.toFixed(1)}%` : '<0.1%',
            barPct,
            isOutlier: useLogScale && idx === 0 && rawPct > 90,
            color: CHART_COLORS[idx % CHART_COLORS.length],
          };
        });

        return { mode: 'financial', useLogScale, items };
      }
    }

    const domainBuckets = new Map();
    activeCatalogEntries.forEach((entry) => {
      const existing = domainBuckets.get(entry.domainKey) || {
        key: entry.domainKey,
        name: entry.domainLabel,
        modules: 0,
        options: 0,
        color: entry.domainColor,
      };
      existing.modules += 1;
      existing.options += (entry.menus || []).length;
      domainBuckets.set(entry.domainKey, existing);
    });

    const buckets = Array.from(domainBuckets.values()).sort((a, b) => b.options - a.options);
    const maxOpt = Math.max(1, buckets[0]?.options || 1);
    const totalOpts = buckets.reduce((s, b) => s + b.options, 0) || 1;

    return {
      mode: 'domain',
      useLogScale: false,
      items: buckets.map((d) => ({
        key: d.key,
        name: d.name,
        domainLabel: `${d.modules} active modules`,
        value: d.options,
        displayValue: `${d.options} options`,
        exactValue: `${d.modules} modules • ${d.options} full options`,
        shareLabel: `${((d.options / totalOpts) * 100).toFixed(0)}%`,
        barPct: Math.max(10, Math.round((d.options / maxOpt) * 100)),
        isOutlier: false,
        color: d.color,
      })),
    };
  }, [crossModuleChartData, activeCatalogEntries, secretMode]);

  const rolePieSummary = useMemo(() => {
    const raw = Array.isArray(charts.usersByRole) ? charts.usersByRole : [];
    const cleaned = raw
      .map((r, idx) => ({
        role: String(r.role || 'Other'),
        count: Number(r.count || 0),
        color: CHART_COLORS[idx % CHART_COLORS.length],
      }))
      .filter((r) => r.count > 0)
      .sort((a, b) => b.count - a.count);

    const total = cleaned.reduce((s, r) => s + r.count, 0);
    return {
      total,
      slices: cleaned.map((r) => ({
        ...r,
        pct: total > 0 ? ((r.count / total) * 100).toFixed(1) : '0.0',
      })),
    };
  }, [charts.usersByRole]);

  const renderGraphTooltip = useCallback(
    ({ active, payload, label }) => {
      if (!active || !payload?.length) return null;
      const row = payload[0]?.payload || {};
      const title = row.fullName || row.label || row.role || label;

      return (
        <div
          style={{
            background: isDark ? '#0f172a' : '#ffffff',
            border: `1px solid ${tileBorderColor}`,
            borderRadius: 10,
            padding: '9px 12px',
            boxShadow: '0 10px 28px rgba(15, 23, 42, 0.18)',
            maxWidth: 270,
          }}
        >
          <Text strong style={{ fontSize: 12, color: themeTokens.colorTextHeading, display: 'block' }}>
            {title}
          </Text>
          {row.domainLabel && (
            <Text type="secondary" style={{ fontSize: 11, display: 'block', marginBottom: 4 }}>
              {row.domainLabel}
            </Text>
          )}
          {row.displayValue ? (
            <Text strong style={{ fontSize: 13, color: row.isMasked ? '#D97706' : row.color || '#2F6FED', display: 'block', marginTop: 3 }}>
              {row.displayValue}
            </Text>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 4 }}>
              {payload.map((p, idx) => (
                <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, fontSize: 11.5 }}>
                  <span style={{ color: p.color || axisTickColor }}>{p.name}</span>
                  <strong style={{ color: themeTokens.colorTextHeading }}>
                    {typeof p.value === 'number' ? p.value.toLocaleString('en-US') : p.value}
                  </strong>
                </div>
              ))}
              {row.financialValue > 0 && row.financialLabel !== '••••' && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontSize: 11.5, borderTop: `1px dashed ${tileBorderColor}`, paddingTop: 4, marginTop: 2 }}>
                  <span style={{ color: '#10B981' }}>Financial Volume</span>
                  <strong style={{ color: themeTokens.colorTextHeading }}>{row.financialLabel}</strong>
                </div>
              )}
            </div>
          )}
        </div>
      );
    },
    [isDark, tileBorderColor, themeTokens.colorTextHeading, axisTickColor]
  );

  const renderModuleGraphCard = (entry, cardIndex = 0) => {
    const m = entry.metrics || {};
    const def = entry.def || { items: [] };
    const allItems = getModuleFullItems(entry);
    const menus = entry.menus || [];
    const submodules = entry.submodules || [];
    const isLastOdd = activeCatalogEntries.length % 2 === 1 && cardIndex === activeCatalogEntries.length - 1;
    const isMetricsExpanded = Boolean(expandedMetricCards[entry.key]) || isLastOdd;
    const alertBadge =
      def.alertKey && Number(m[def.alertKey[0]] || 0) > 0
        ? { label: `${m[def.alertKey[0]]} ${def.alertKey[1]}`, count: m[def.alertKey[0]] }
        : null;

    const numericItems = allItems.filter((item) => {
      if (item.type === 'text') return false;
      const raw = m[item.key];
      if (typeof raw === 'string' && raw.trim() !== '' && Number.isNaN(Number(raw))) return false;
      return true;
    });

    const fullChartSeries = numericItems.map((item, idx) => {
      const raw = m[item.key];
      const cleared = item.type === 'money' ? !secretMode && hasClearance(item.clearance) : true;
      const isMasked = raw === null || raw === undefined || (item.type === 'money' && !cleared);
      const numeric = !isMasked ? Math.max(0, Number(raw) || 0) : 0;
      const isMoneyItem = item.type === 'money';
      const compactVal = isMasked
        ? '••••'
        : isMoneyItem
          ? formatSmartMoney(numeric, { secretMode: false, cleared: true, compact: true, ultraCompact: true })
          : item.type === 'percent'
            ? `${numeric.toFixed(1)}%`
            : formatAxisTick(numeric, false);

      return {
        key: item.key,
        label: item.label,
        shortLabel: item.label.length > 14 ? `${item.label.slice(0, 12)}…` : item.label,
        isMoney: isMoneyItem,
        countVal: !isMoneyItem ? numeric : 0,
        moneyVal: isMoneyItem ? numeric : 0,
        pieVal: numeric,
        compactValue: compactVal,
        displayValue: formatMetricText(item, m),
        isMasked,
        color: isMoneyItem ? '#10B981' : CHART_COLORS[idx % CHART_COLORS.length],
      };
    });

    // Prioritize primary + non-zero metrics so horizontal/vertical charts remain crisp and legible
    const topNumericSeries = [
      ...fullChartSeries.filter((s) => s.pieVal > 0).slice(0, 6),
      ...fullChartSeries.filter((s) => s.pieVal === 0),
    ].slice(0, 6);

    const maxCountVal = Math.max(1, ...topNumericSeries.filter((d) => !d.isMoney).map((d) => d.countVal), 1);
    const maxMoneyVal = Math.max(1, ...topNumericSeries.filter((d) => d.isMoney).map((d) => d.moneyVal), 1);

    const hbarSeries = topNumericSeries.map((d) => {
      const val = d.isMoney ? d.moneyVal : d.countVal;
      const maxRef = d.isMoney ? maxMoneyVal : maxCountVal;
      const normPct = d.isMasked || val <= 0 ? 4 : Math.max(12, Math.round((val / maxRef) * 100));
      return { ...d, normPct };
    });

    const hasVisibleMoney = topNumericSeries.some((d) => d.moneyVal > 0);
    const pieSeries = fullChartSeries.filter((d) => d.pieVal > 0).slice(0, 6);
    const visibleMetrics = isMetricsExpanded ? allItems : allItems.slice(0, 6);

    return (
      <Col xs={24} lg={isLastOdd ? 24 : 12} key={entry.key}>
        <Card
          size="small"
          hoverable
          style={{
            ...cardSurfaceStyle,
            height: '100%',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
          }}
          styles={{ body: { padding: 0, display: 'flex', flexDirection: 'column', height: '100%' } }}
        >
          {/* Top Domain Color Accent Bar */}
          <div style={{ height: 3, width: '100%', background: `linear-gradient(90deg, ${entry.domainColor}, ${entry.domainColor}55)` }} />

          <div style={{ padding: '15px 18px 16px', display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'space-between', gap: 12 }}>
            {/* Module Header */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
              <Space size={11} align="center" style={{ minWidth: 0 }}>
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 11,
                    background: isDark ? `${entry.domainColor}24` : `${entry.domainColor}14`,
                    border: `1px solid ${entry.domainColor}30`,
                    color: entry.domainColor,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 18,
                    flexShrink: 0,
                  }}
                >
                  {MODULE_ICONS[entry.key] || <AppstoreOutlined />}
                </div>
                <div style={{ minWidth: 0 }}>
                  <Space size={6} wrap>
                    <Text strong style={{ fontSize: 15, color: themeTokens.colorTextHeading, lineHeight: 1.25 }}>
                      {entry.name}
                    </Text>
                    <Tag
                      style={{
                        margin: 0,
                        fontSize: 10.5,
                        fontWeight: 600,
                        borderRadius: 6,
                        border: 'none',
                        background: `${entry.domainColor}18`,
                        color: entry.domainColor,
                      }}
                    >
                      {entry.domainLabel}
                    </Tag>
                  </Space>
                  <Text type="secondary" style={{ fontSize: 11.5, display: 'block', marginTop: 2 }}>
                    {allItems.length} live metrics • {menus.length} full options
                    {submodules.length > 0 ? ` • ${submodules.length} features` : ''}
                  </Text>
                </div>
              </Space>

              <Space size={6} style={{ flexShrink: 0 }}>
                {alertBadge ? (
                  <Tag color="warning" style={{ margin: 0, fontSize: 11, borderRadius: 999, fontWeight: 600 }}>
                    {alertBadge.label}
                  </Tag>
                ) : (
                  <Tag color="success" style={{ margin: 0, fontSize: 11, borderRadius: 999, fontWeight: 600 }}>
                    Live
                  </Tag>
                )}
                <Button
                  type="primary"
                  ghost
                  size="small"
                  icon={<ArrowRightOutlined />}
                  iconPosition="end"
                  style={{ borderRadius: 8, fontWeight: 600 }}
                  onClick={() => navigate(buildModulePath(entry.key))}
                >
                  Open
                </Button>
              </Space>
            </div>

            {/* Interactive Module Chart / Graph */}
            <div
              style={{
                width: '100%',
                height: 178,
                padding: '8px 10px 4px',
                borderRadius: 12,
                background: innerPanelBg,
                border: `1px solid ${tileBorderColor}`,
              }}
            >
              {topNumericSeries.length === 0 ? (
                <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No numeric telemetry metrics" />
                </div>
              ) : chartStyle === 'area' ? (
                <ResponsiveContainer>
                  <AreaChart data={topNumericSeries} margin={{ top: 8, right: hasVisibleMoney ? 8 : 10, left: 2, bottom: 18 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStrokeColor} />
                    <XAxis
                      dataKey="shortLabel"
                      tick={{ fontSize: 10.5, fill: axisTickColor }}
                      interval={0}
                      angle={-14}
                      textAnchor="end"
                      height={38}
                    />
                    <YAxis
                      yAxisId="count"
                      tick={{ fontSize: 10.5, fill: axisTickColor }}
                      width={46}
                      allowDecimals={false}
                      tickFormatter={(v) => formatAxisTick(v, false)}
                    />
                    {hasVisibleMoney && (
                      <YAxis
                        yAxisId="money"
                        orientation="right"
                        tick={{ fontSize: 10.5, fill: '#10B981' }}
                        width={54}
                        tickFormatter={(v) => formatAxisTick(v, true)}
                      />
                    )}
                    <RechartsTooltip content={renderGraphTooltip} />
                    <Area
                      yAxisId="count"
                      type="monotone"
                      dataKey="countVal"
                      name="Count / Qty"
                      stroke={entry.domainColor}
                      fill={entry.domainColor}
                      fillOpacity={0.22}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                    {hasVisibleMoney && (
                      <Area
                        yAxisId="money"
                        type="monotone"
                        dataKey="moneyVal"
                        name="Amount ($)"
                        stroke="#10B981"
                        fill="#10B981"
                        fillOpacity={0.18}
                        strokeWidth={2}
                        isAnimationActive={false}
                      />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              ) : chartStyle === 'pie' ? (
                pieSeries.length > 0 ? (
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie
                        data={pieSeries}
                        dataKey="pieVal"
                        nameKey="label"
                        cx="50%"
                        cy="50%"
                        innerRadius={38}
                        outerRadius={62}
                        paddingAngle={3}
                        isAnimationActive={false}
                      >
                        {pieSeries.map((s, idx) => (
                          <Cell key={s.key || idx} fill={s.color} />
                        ))}
                      </Pie>
                      <RechartsTooltip content={renderGraphTooltip} />
                      <Legend wrapperStyle={{ fontSize: 11, color: axisTickColor }} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description={
                        secretMode || entry.maskedFields?.length > 0
                          ? 'Values protected by Secret / Policy Mode'
                          : 'No non-zero metrics for Pie view'
                      }
                    />
                  </div>
                )
              ) : chartStyle === 'bar' ? (
                <ResponsiveContainer>
                  <BarChart data={topNumericSeries} margin={{ top: 8, right: hasVisibleMoney ? 8 : 10, left: 2, bottom: 18 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStrokeColor} />
                    <XAxis
                      dataKey="shortLabel"
                      tick={{ fontSize: 10.5, fill: axisTickColor }}
                      interval={0}
                      angle={-14}
                      textAnchor="end"
                      height={38}
                    />
                    <YAxis
                      yAxisId="count"
                      tick={{ fontSize: 10.5, fill: axisTickColor }}
                      width={46}
                      allowDecimals={false}
                      tickFormatter={(v) => formatAxisTick(v, false)}
                    />
                    {hasVisibleMoney && (
                      <YAxis
                        yAxisId="money"
                        orientation="right"
                        tick={{ fontSize: 10.5, fill: '#10B981' }}
                        width={54}
                        tickFormatter={(v) => formatAxisTick(v, true)}
                      />
                    )}
                    <RechartsTooltip content={renderGraphTooltip} />
                    <Bar
                      yAxisId="count"
                      dataKey="countVal"
                      name="Count / Qty"
                      fill={entry.domainColor}
                      radius={[5, 5, 0, 0]}
                      maxBarSize={24}
                      isAnimationActive={false}
                    />
                    {hasVisibleMoney && (
                      <Bar
                        yAxisId="money"
                        dataKey="moneyVal"
                        name="Amount ($)"
                        fill="#10B981"
                        radius={[5, 5, 0, 0]}
                        maxBarSize={24}
                        isAnimationActive={false}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                /* Default Clean Horizontal Metric Bars: Zero label clipping, crisp exact readouts */
                <ResponsiveContainer>
                  <BarChart layout="vertical" data={hbarSeries} margin={{ top: 2, right: 66, left: 2, bottom: 2 }}>
                    <CartesianGrid horizontal={false} strokeDasharray="3 3" stroke={gridStrokeColor} />
                    <XAxis type="number" domain={[0, 108]} hide />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={116}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: axisTickColor }}
                      tickFormatter={(v) => (String(v).length > 16 ? `${String(v).slice(0, 15)}…` : v)}
                    />
                    <RechartsTooltip
                      content={renderGraphTooltip}
                      cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.035)' }}
                    />
                    <Bar dataKey="normPct" radius={[0, 6, 6, 0]} barSize={14} isAnimationActive={false}>
                      {hbarSeries.map((item, idx) => (
                        <Cell
                          key={item.key || idx}
                          fill={item.isMasked ? '#94A3B8' : item.isMoney ? '#10B981' : entry.domainColor}
                        />
                      ))}
                      <LabelList
                        dataKey="compactValue"
                        position="right"
                        style={{ fontSize: 11, fontWeight: 700, fill: themeTokens.colorTextHeading }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* Clean Key Metrics Bento Stat Grid */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 }}>
                <Text type="secondary" style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Key Metrics ({visibleMetrics.length}/{allItems.length})
                </Text>
                {allItems.length > 6 && !isLastOdd && (
                  <Button
                    type="link"
                    size="small"
                    style={{ padding: 0, height: 'auto', fontSize: 11.5, fontWeight: 600 }}
                    icon={isMetricsExpanded ? <UpOutlined style={{ fontSize: 10 }} /> : <DownOutlined style={{ fontSize: 10 }} />}
                    iconPosition="end"
                    onClick={() => toggleExpandMetrics(entry.key)}
                  >
                    {isMetricsExpanded ? 'Show fewer' : `+${allItems.length - 6} more metrics`}
                  </Button>
                )}
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: isLastOdd ? 'repeat(auto-fill, minmax(155px, 1fr))' : 'repeat(auto-fit, minmax(145px, 1fr))',
                  gap: 7,
                }}
              >
                {visibleMetrics.map((item) => {
                  const isWarn = item.tone === 'warn' && Number(m[item.key] || 0) > 0;
                  return (
                    <div
                      key={item.key}
                      style={{
                        padding: '7px 10px',
                        borderRadius: 9,
                        background: innerPanelBg,
                        border: `1px solid ${isWarn ? 'rgba(245, 158, 11, 0.45)' : tileBorderColor}`,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 2,
                        minWidth: 0,
                      }}
                    >
                      <Text
                        type="secondary"
                        style={{
                          fontSize: 10.5,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                        title={item.label}
                      >
                        {item.label}
                      </Text>
                      <strong
                        style={{
                          fontSize: 13,
                          fontVariantNumeric: 'tabular-nums',
                          color: isWarn ? '#D97706' : themeTokens.colorTextHeading,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {renderMetricValue(item, m)}
                      </strong>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Full Module Menu Options & Sub-features */}
            <div
              style={{
                paddingTop: 10,
                borderTop: `1px dashed ${tileBorderColor}`,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text strong style={{ fontSize: 11.5, color: themeTokens.colorTextHeading }}>
                  Full Options ({menus.length})
                </Text>
                <Text type="secondary" style={{ fontSize: 10.5 }}>
                  {entry.maskedFields?.length > 0 ? 'Cost Masked by Policy' : 'Real-time SQL Sync'}
                </Text>
              </div>

              {menus.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {menus.map((opt) => (
                    <Tooltip
                      key={opt.key}
                      title={
                        opt.groupPath?.length
                          ? `${opt.groupPath.join(' › ')} — ${opt.description || opt.label}`
                          : opt.description || opt.label
                      }
                    >
                      <Button
                        size="small"
                        onClick={() => navigate(opt.route || buildModulePath(entry.key, opt.key))}
                        style={{
                          fontSize: 11.5,
                          height: 27,
                          paddingInline: 10,
                          borderRadius: 7,
                          background: isDark ? 'rgba(255,255,255,0.035)' : '#ffffff',
                          borderColor: `${entry.domainColor}38`,
                          color: themeTokens.colorTextHeading,
                        }}
                      >
                        {opt.label}
                      </Button>
                    </Tooltip>
                  ))}
                </div>
              ) : (
                <Text type="secondary" style={{ fontSize: 11 }}>
                  Default workspace ({buildModulePath(entry.key)})
                </Text>
              )}

              {submodules.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 5, marginTop: 2 }}>
                  <Text type="secondary" style={{ fontSize: 10.5, marginRight: 2 }}>
                    Features ({submodules.length}):
                  </Text>
                  {submodules.map((sub, idx) => {
                    const subLabel = typeof sub === 'string' ? sub : sub.label || sub.name || sub.key;
                    const subDesc = typeof sub === 'object' ? sub.description : '';
                    const subEnabled = typeof sub === 'object' ? sub.enabled !== false : true;
                    return (
                      <Tooltip key={sub?.key || idx} title={subDesc || subLabel}>
                        <Tag
                          color={subEnabled ? 'blue' : 'default'}
                          style={{ margin: 0, fontSize: 10.5, borderRadius: 6 }}
                        >
                          {subLabel}
                        </Tag>
                      </Tooltip>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </Card>
      </Col>
    );
  };

  const moduleTableColumns = [
    {
      title: 'Module',
      dataIndex: 'name',
      key: 'name',
      width: 220,
      render: (_, r) => (
        <Space size={10}>
          <span style={{ color: r.domainColor, fontSize: 16 }}>{MODULE_ICONS[r.key] || <AppstoreOutlined />}</span>
          <div>
            <Text strong style={{ display: 'block' }}>{r.name}</Text>
            <Text type="secondary" style={{ fontSize: 11 }}>{r.key}</Text>
          </div>
        </Space>
      ),
    },
    {
      title: 'Domain',
      dataIndex: 'domainLabel',
      key: 'domainLabel',
      width: 170,
      render: (val, r) => <Tag style={{ color: r.domainColor, background: `${r.domainColor}16`, border: 'none' }}>{val}</Tag>,
    },
    {
      title: 'Primary Metric',
      key: 'primaryCount',
      width: 170,
      render: (_, r) => {
        const pc = r.def?.primaryCount;
        if (!pc) return '-';
        return (
          <div>
            <Text strong>{Number(r.metrics?.[pc[0]] || 0).toLocaleString()}</Text>
            <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>{pc[1]}</Text>
          </div>
        );
      },
    },
    {
      title: 'Financial / Volume',
      key: 'primaryValue',
      width: 190,
      render: (_, r) => {
        const pv = r.def?.primaryValue;
        if (!pv) return <Text type="secondary">Operational</Text>;
        const cleared = hasClearance(pv[2]);
        const val = r.metrics?.[pv[0]] || 0;
        return (
          <div>
            <Text strong>{formatSmartMoney(val, { secretMode, cleared, compact: false })}</Text>
            <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>{pv[1]}</Text>
          </div>
        );
      },
    },
    {
      title: 'Alerts / Attention',
      key: 'alerts',
      width: 150,
      render: (_, r) => {
        const ak = r.def?.alertKey;
        const count = ak ? Number(r.metrics?.[ak[0]] || 0) : 0;
        if (ak && count > 0) return <Tag color="warning">{count} {ak[1]}</Tag>;
        return <Tag color="success">Nominal</Tag>;
      },
    },
    {
      title: 'Action',
      key: 'action',
      width: 110,
      fixed: 'right',
      render: (_, r) => (
        <Button type="primary" ghost size="small" onClick={() => navigate(buildModulePath(r.key))}>
          Open
        </Button>
      ),
    },
  ];

  const renderSwitchboardStatus = () => (
    <Row gutter={[12, 12]}>
      {catalogEntries.map((entry) => {
        const isActive = entry.status === 'active';
        const isRestricted = entry.status === 'restricted';
        return (
          <Col xs={24} sm={12} md={8} lg={6} key={entry.key}>
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                border: `1px solid ${themeTokens.border || themeTokens.colorBorder}`,
                background: isActive
                  ? themeTokens.isDark
                    ? 'rgba(16, 185, 129, 0.08)'
                    : '#f0fdf4'
                  : isRestricted
                    ? themeTokens.isDark
                      ? 'rgba(245, 158, 11, 0.08)'
                      : '#fffbeb'
                    : themeTokens.isDark
                      ? 'rgba(255,255,255,0.02)'
                      : '#f8fafc',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <Space size={8}>
                <span style={{ color: entry.domainColor }}>{MODULE_ICONS[entry.key] || <AppstoreOutlined />}</span>
                <div>
                  <Text strong style={{ fontSize: 13, display: 'block' }}>{entry.name}</Text>
                  <Text type="secondary" style={{ fontSize: 11 }}>{entry.domainLabel}</Text>
                </div>
              </Space>
              {isActive ? (
                <Tag icon={<CheckCircleOutlined />} color="success" style={{ margin: 0 }}>Open</Tag>
              ) : isRestricted ? (
                <Tag icon={<LockOutlined />} color="warning" style={{ margin: 0 }}>RBAC Locked</Tag>
              ) : (
                <Tag icon={<CloseCircleOutlined />} color="default" style={{ margin: 0 }}>Disabled</Tag>
              )}
            </div>
          </Col>
        );
      })}
    </Row>
  );

  const feedTabItems = useMemo(() => {
    const items = [];

    if (canSeeModule('sales') || canSeeModule('pos')) {
      items.push({
        key: 'transactions',
        label: `Recent Sales & POS (${(payload?.recentTransactions || []).length})`,
        children: (
          <Table
            size="small"
            rowKey="id"
            scroll={{ x: 'max-content' }}
            pagination={{ pageSize: 6, hideOnSinglePage: true }}
            dataSource={payload?.recentTransactions || []}
            columns={[
              { title: 'Ref #', dataIndex: 'reference_no', key: 'ref', render: (v) => <Text strong>{v}</Text> },
              { title: 'Customer', dataIndex: 'customer', key: 'customer' },
              { title: 'Channel', dataIndex: 'pos', key: 'pos', render: (v) => (Number(v) === 1 ? <Tag color="cyan">POS</Tag> : <Tag color="blue">Wholesale</Tag>) },
              {
                title: 'Total',
                dataIndex: 'grand_total',
                key: 'grand_total',
                render: (v) => formatSmartMoney(v, { secretMode, cleared: showPrice, compact: false }),
              },
              {
                title: 'Paid',
                dataIndex: 'paid',
                key: 'paid',
                render: (v) => formatSmartMoney(v, { secretMode, cleared: showPrice, compact: false }),
              },
              {
                title: 'Status',
                dataIndex: 'payment_status',
                key: 'payment_status',
                render: (v) => <Tag color={String(v).toLowerCase() === 'paid' ? 'success' : 'processing'}>{v || 'pending'}</Tag>,
              },
            ]}
          />
        ),
      });
    }

    if (canSeeModule('inventory')) {
      items.push({
        key: 'low-stock',
        label: `Low Stock Alerts (${(alerts.lowStock || []).length})`,
        children: (
          <Table
            size="small"
            rowKey="id"
            scroll={{ x: 'max-content' }}
            pagination={{ pageSize: 6, hideOnSinglePage: true }}
            dataSource={alerts.lowStock || []}
            columns={[
              { title: 'Code', dataIndex: 'code', key: 'code', render: (v) => <Tag>{v}</Tag> },
              { title: 'Product Name', dataIndex: 'name', key: 'name' },
              {
                title: 'On Hand',
                dataIndex: 'quantity',
                key: 'quantity',
                render: (v) => <Tag color={Number(v) <= 0 ? 'error' : 'warning'}>{formatCompactNumber(v)}</Tag>,
              },
              { title: 'Alert Level', dataIndex: 'alert_quantity', key: 'alert_quantity', render: (v) => formatCompactNumber(v) },
            ]}
          />
        ),
      });
    }

    if (canSeeModule('loans')) {
      items.push({
        key: 'loans',
        label: `Loan Applications (${(payload?.recentLoanApplications || []).length})`,
        children: (
          <Table
            size="small"
            rowKey="id"
            scroll={{ x: 'max-content' }}
            pagination={{ pageSize: 6, hideOnSinglePage: true }}
            dataSource={payload?.recentLoanApplications || []}
            columns={[
              { title: 'Ref #', dataIndex: 'reference_no', key: 'ref', render: (v) => <Text strong>{v}</Text> },
              { title: 'Borrower', dataIndex: 'borrower', key: 'borrower' },
              {
                title: 'Principal',
                dataIndex: 'principal_amount',
                key: 'principal',
                render: (v) => formatSmartMoney(v, { secretMode, cleared: showPrice, compact: false }),
              },
              { title: 'Rate / Term', key: 'rate', render: (_, r) => `${r.interest_rate || 0}% / ${r.term || 0}m` },
              {
                title: 'Status',
                dataIndex: 'status',
                key: 'status',
                render: (v) => {
                  const s = String(v || '').toLowerCase();
                  const c = s === 'approved' || s === 'completed' ? 'success' : s === 'rejected' ? 'error' : 'warning';
                  return <Tag color={c}>{v}</Tag>;
                },
              },
            ]}
          />
        ),
      });
    }

    if (canSeeModule('settings') && (isOwner || isAdmin)) {
      items.push({
        key: 'audit',
        label: `Security Audit Trail (${(payload?.recentAuditTrails || []).length})`,
        children: (
          <Table
            size="small"
            rowKey="id"
            scroll={{ x: 'max-content' }}
            pagination={{ pageSize: 6, hideOnSinglePage: true }}
            dataSource={payload?.recentAuditTrails || []}
            columns={[
              { title: 'Actor', dataIndex: 'name', key: 'name', render: (v, r) => v || `User #${r.user_id || '-'}` },
              { title: 'Event', dataIndex: 'event', key: 'event', render: (v) => <Tag color="purple">{v}</Tag> },
              { title: 'Table', dataIndex: 'table_name', key: 'table_name' },
              { title: 'IP', dataIndex: 'ip_address', key: 'ip_address' },
              {
                title: 'Timestamp',
                dataIndex: 'created_at',
                key: 'created_at',
                render: (v) => (v ? new Date(v).toLocaleString() : '-'),
              },
            ]}
          />
        ),
      });
    }

    return items;
  }, [canSeeModule, payload, alerts.lowStock, secretMode, showPrice, isOwner, isAdmin]);

  return (
    <div style={{ width: '100%', minHeight: '100%' }}>
      {/* 1. HERO COMMAND BAR */}
      <Card
        style={{
          ...cardSurfaceStyle,
          marginBottom: 18,
          background: isDark
            ? 'linear-gradient(135deg, rgba(15, 23, 42, 0.92), rgba(30, 41, 59, 0.88))'
            : 'linear-gradient(135deg, rgba(255, 255, 255, 0.96), rgba(248, 250, 252, 0.94))',
        }}
        styles={{ body: { padding: '18px 22px' } }}
      >
        <Row gutter={[16, 14]} align="middle" justify="space-between">
          <Col xs={24} lg={11}>
            <Space align="center" size={14}>
              <div
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: 14,
                  background: 'linear-gradient(135deg, #2F6FED, #6366F1)',
                  boxShadow: '0 8px 20px -4px rgba(47, 111, 237, 0.4)',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 21,
                  flexShrink: 0,
                }}
              >
                <SecurityScanOutlined />
              </div>
              <div>
                <Title level={4} style={{ margin: 0, fontWeight: 800, letterSpacing: '-0.02em', color: themeTokens.colorTextHeading }}>
                  {t('Enterprise Command Dashboard', 'Enterprise Command Dashboard')}
                </Title>
                <Text type="secondary" style={{ fontSize: 13 }}>
                  Real-time SQL telemetry across {statusCounts.active} active modules • Role &amp; cost security enforced
                </Text>
              </div>
            </Space>
          </Col>

          <Col xs={24} lg={13} style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <Select
              value={dateRange}
              onChange={handleRangeChange}
              style={{ width: 145 }}
              options={[
                { value: 'all', label: 'All Time' },
                { value: 'today', label: 'Today' },
                { value: '7d', label: 'Last 7 Days' },
                { value: 'month', label: 'Last 30 Days' },
                { value: 'year', label: 'This Year' },
              ]}
            />

            <Tooltip title="Mask sensitive financial & salary figures on screen">
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  height: 32,
                  padding: '0 12px',
                  borderRadius: 8,
                  border: `1px solid ${secretMode ? '#F59E0B' : tileBorderColor}`,
                  background: secretMode ? 'rgba(245, 158, 11, 0.12)' : innerPanelBg,
                }}
              >
                {secretMode ? <EyeInvisibleOutlined style={{ color: '#D97706' }} /> : <EyeOutlined style={{ color: axisTickColor }} />}
                <Text strong style={{ fontSize: 12 }}>Secret Mode</Text>
                <Switch size="small" checked={secretMode} onChange={setSecretMode} />
              </div>
            </Tooltip>

            <Button icon={<ReloadOutlined spin={loading} />} onClick={handleRefresh} style={{ borderRadius: 8 }}>
              Refresh
            </Button>

            {(isOwner || isAdmin) && (
              <Button
                type="primary"
                icon={<ControlOutlined />}
                onClick={() => navigate('/admins/modules')}
                style={{ borderRadius: 8, fontWeight: 600 }}
              >
                Modules Control
              </Button>
            )}
          </Col>
        </Row>

        {/* Compact Security & RBAC Clearance Strip */}
        <div
          style={{
            marginTop: 14,
            paddingTop: 12,
            borderTop: `1px solid ${tileBorderColor}`,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <Space wrap size={6}>
            <Tag icon={<SafetyCertificateOutlined />} color="blue" style={{ borderRadius: 999, margin: 0, paddingInline: 10 }}>
              {String(security.groupName || security.role || user?.group_name || 'Authenticated').toUpperCase()}
            </Tag>
            <Tag
              icon={isAllStores || security.branchScope === 'all_branches' ? <GlobalOutlined /> : <ShopOutlined />}
              color={isAllStores || security.branchScope === 'all_branches' ? 'geekblue' : 'magenta'}
              style={{ borderRadius: 999, margin: 0, paddingInline: 10, fontWeight: 700 }}
            >
              {isAllStores || security.branchScope === 'all_branches'
                ? `Scope: All Stores (${security.allowedBranchCount || branches.length || 0} Stores)`
                : `Store: ${security.activeStoreName || activeBranch?.name || `#${activeBranchId}`}`}
            </Tag>
            {canViewAllStores && !isAllStores && (
              <Button
                size="small"
                type="link"
                onClick={() => setActiveBranchId(ALL_STORES_ID)}
                style={{ padding: '0 6px', height: 22, fontSize: 11.5, fontWeight: 700 }}
              >
                View All Stores
              </Button>
            )}
            <Tag
              icon={showCost && showPrice ? <UnlockOutlined /> : <LockOutlined />}
              color={showCost && showPrice ? 'success' : 'warning'}
              style={{ borderRadius: 999, margin: 0, paddingInline: 10 }}
            >
              Financials: {showCost && showPrice ? 'Cleared' : showPrice ? 'Cost Masked' : 'RBAC Masked'}
            </Tag>
            <Tag color="green" style={{ borderRadius: 999, margin: 0, paddingInline: 10 }}>
              Active: {statusCounts.active}/{statusCounts.total} Modules
            </Tag>
            {statusCounts.restricted > 0 && (
              <Tag color="orange" style={{ borderRadius: 999, margin: 0, paddingInline: 10 }}>
                Restricted: {statusCounts.restricted}
              </Tag>
            )}
          </Space>

          <Space size={10}>
            <Tag color={alerts.licenseStatus === 'active' ? 'success' : 'processing'} style={{ borderRadius: 999, margin: 0 }}>
              License {String(alerts.licenseStatus || 'active').toUpperCase()}
            </Tag>
            {payload?.generatedAt && (
              <Text type="secondary" style={{ fontSize: 11.5 }}>
                Synced {new Date(payload.generatedAt).toLocaleTimeString()}
              </Text>
            )}
          </Space>
        </div>
      </Card>

      {errorMsg && (
        <Alert
          type="error"
          showIcon
          message="Dashboard Telemetry Error"
          description={errorMsg}
          style={{ marginBottom: 18, borderRadius: 12 }}
          action={
            <Button size="small" onClick={handleRefresh}>
              Retry
            </Button>
          }
        />
      )}

      {loading && !payload ? (
        <div style={{ width: '100%', marginBottom: 20 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(265px, 1fr))',
              gap: 16,
              marginBottom: 20,
              width: '100%',
            }}
          >
            {[1, 2, 3, 4].map((i) => (
              <Card key={i} style={{ ...cardSurfaceStyle, minHeight: 100 }}>
                <Skeleton active paragraph={{ rows: 1 }} title={{ width: '50%' }} />
              </Card>
            ))}
          </div>
          <Card style={cardSurfaceStyle}>
            <div style={{ padding: '36px 0', textAlign: 'center' }}>
              <Spin size="default" />
              <div style={{ marginTop: 12 }}>
                <Text type="secondary" style={{ fontSize: 13 }}>
                  {isSlowLoading
                    ? 'Aggregating telemetry across enabled ERP modules (network is slower than usual)...'
                    : 'Loading real-time ERP telemetry...'}
                </Text>
              </div>
              {isSlowLoading && (
                <div style={{ marginTop: 12 }}>
                  <Button size="small" type="primary" ghost onClick={handleRefresh}>
                    Retry / Refresh
                  </Button>
                </div>
              )}
            </div>
          </Card>
        </div>
      ) : (
        <>
          {/* 2. EXECUTIVE KPI BENTO CARDS (Full-width responsive grid, zero orphan gap) */}
          {executiveCards.length > 0 && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(265px, 1fr))',
                gap: 16,
                marginBottom: 20,
                width: '100%',
              }}
            >
              {executiveCards.map((card) => (
                <Card
                  key={card.key}
                  hoverable
                  onClick={card.onClick}
                  style={{
                    ...cardSurfaceStyle,
                    overflow: 'hidden',
                    height: '100%',
                  }}
                  styles={{ body: { padding: 0 } }}
                >
                  <div style={{ height: 3.5, width: '100%', background: `linear-gradient(90deg, ${card.accent}, ${card.accent}55)` }} />
                  <div style={{ padding: '15px 18px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                    <div style={{ minWidth: 0 }}>
                      <Text
                        type="secondary"
                        style={{
                          fontSize: 11.5,
                          fontWeight: 600,
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                          display: 'block',
                        }}
                      >
                        {card.title}
                      </Text>
                      <Tooltip title={card.exact || undefined}>
                        <div
                          style={{
                            fontSize: 26,
                            fontWeight: 800,
                            letterSpacing: '-0.02em',
                            fontVariantNumeric: 'tabular-nums',
                            color: themeTokens.colorTextHeading,
                            marginTop: 4,
                            lineHeight: 1.2,
                          }}
                        >
                          {card.value}
                        </div>
                      </Tooltip>
                      <Text type="secondary" style={{ fontSize: 12, marginTop: 5, display: 'block' }}>
                        {card.sub}
                      </Text>
                    </div>
                    <div
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 14,
                        background: isDark ? `${card.accent}24` : `${card.accent}14`,
                        border: `1px solid ${card.accent}2e`,
                        color: card.accent,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 21,
                        flexShrink: 0,
                      }}
                    >
                      {card.icon}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {/* 3. PRIMARY EXECUTIVE CHARTS ROW */}
          {(canSeeModule('sales') || canSeeModule('procurement') || canSeeModule('pos') || canSeeModule('people')) && (
            <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
              {(canSeeModule('sales') || canSeeModule('procurement') || canSeeModule('pos')) && (
                <Col xs={24} lg={14}>
                  <Card
                    style={{ ...cardSurfaceStyle, height: '100%' }}
                    styles={{ body: { padding: '16px 20px' } }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                      <div>
                        <Title level={5} style={{ margin: 0, color: themeTokens.colorTextHeading }}>
                          {flowChartTab === 'payments' ? 'POS Payment Channels Mix' : 'Wholesale Sales vs Procurement Flow'}
                        </Title>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {flowChartTab === 'payments'
                            ? 'Settlement distribution across payment methods'
                            : 'Chronological monthly cash flow & order volume'}
                        </Text>
                      </div>
                      <Segmented
                        size="small"
                        value={flowChartTab}
                        onChange={setFlowChartTab}
                        options={[
                          { label: 'Cash Flow', value: 'flow' },
                          { label: 'Payment Mix', value: 'payments' },
                        ]}
                      />
                    </div>

                    {flowChartTab === 'payments' ? (
                      (charts.posPaymentMix || []).length === 0 ? (
                        <div style={{ height: 270, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <Empty description="No payment transactions recorded yet" />
                        </div>
                      ) : (
                        <div style={{ width: '100%', height: 270 }}>
                          <ResponsiveContainer>
                            <BarChart
                              layout="vertical"
                              data={(charts.posPaymentMix || []).map((p) => ({
                                ...p,
                                methodLabel: String(p.method || 'cash').toUpperCase(),
                              }))}
                              margin={{ top: 6, right: 56, left: 6, bottom: 6 }}
                            >
                              <CartesianGrid horizontal={false} strokeDasharray="3 3" stroke={gridStrokeColor} />
                              <XAxis type="number" tick={{ fontSize: 11, fill: axisTickColor }} allowDecimals={false} />
                              <YAxis
                                type="category"
                                dataKey="methodLabel"
                                width={88}
                                tick={{ fontSize: 11.5, fill: axisTickColor }}
                                axisLine={false}
                                tickLine={false}
                              />
                              <RechartsTooltip content={renderGraphTooltip} />
                              <Bar dataKey="txCount" name="Transactions" fill="#06B6D4" radius={[0, 6, 6, 0]} barSize={20}>
                                <LabelList
                                  dataKey="txCount"
                                  position="right"
                                  style={{ fontSize: 11.5, fontWeight: 700, fill: themeTokens.colorTextHeading }}
                                />
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      )
                    ) : secretMode ? (
                      <div style={{ height: 270, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Space direction="vertical" align="center">
                          <EyeInvisibleOutlined style={{ fontSize: 28, color: '#D97706' }} />
                          <Text type="secondary">Financial chart values hidden while Secret Mode is active</Text>
                        </Space>
                      </div>
                    ) : (charts.salesVsPurchases || []).length === 0 ? (
                      <div style={{ height: 270, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Empty description="No monthly sales or procurement records yet" />
                      </div>
                    ) : (
                      <div style={{ width: '100%', height: 270 }}>
                        <ResponsiveContainer>
                          <ComposedChart data={charts.salesVsPurchases || []} margin={{ top: 8, right: 8, left: 4, bottom: 4 }}>
                            <defs>
                              <linearGradient id="auraSalesGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#2F6FED" stopOpacity={0.95} />
                                <stop offset="100%" stopColor="#2F6FED" stopOpacity={0.55} />
                              </linearGradient>
                              <linearGradient id="auraPurchGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#8B5CF6" stopOpacity={0.95} />
                                <stop offset="100%" stopColor="#8B5CF6" stopOpacity={0.55} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke={gridStrokeColor} vertical={false} />
                            <XAxis dataKey="month" tick={{ fontSize: 11, fill: axisTickColor }} />
                            <YAxis
                              yAxisId="money"
                              tick={{ fontSize: 11, fill: axisTickColor }}
                              width={56}
                              tickFormatter={(v) => formatAxisTick(v, true)}
                            />
                            <YAxis
                              yAxisId="orders"
                              orientation="right"
                              tick={{ fontSize: 11, fill: '#10B981' }}
                              width={38}
                              allowDecimals={false}
                            />
                            <RechartsTooltip content={renderGraphTooltip} />
                            <Legend wrapperStyle={{ fontSize: 11.5, color: axisTickColor }} />
                            {showPrice && canSeeModule('sales') && (
                              <Bar
                                yAxisId="money"
                                dataKey="wholesaleSales"
                                name="Wholesale Sales ($)"
                                fill="url(#auraSalesGrad)"
                                radius={[5, 5, 0, 0]}
                                maxBarSize={28}
                              />
                            )}
                            {showCost && canSeeModule('procurement') && (
                              <Bar
                                yAxisId="money"
                                dataKey="purchases"
                                name="Purchases ($)"
                                fill="url(#auraPurchGrad)"
                                radius={[5, 5, 0, 0]}
                                maxBarSize={28}
                              />
                            )}
                            <Line
                              yAxisId="orders"
                              type="monotone"
                              dataKey="ordersCount"
                              name="Order Count"
                              stroke="#10B981"
                              strokeWidth={2.5}
                              dot={{ r: 3.5, fill: '#10B981', strokeWidth: 0 }}
                              activeDot={{ r: 5 }}
                            />
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </Card>
                </Col>
              )}

              {canSeeModule('people') && (
                <Col xs={24} lg={10}>
                  <Card style={{ ...cardSurfaceStyle, height: '100%' }} styles={{ body: { padding: '16px 20px' } }}>
                    <div style={{ marginBottom: 12 }}>
                      <Title level={5} style={{ margin: 0, color: themeTokens.colorTextHeading }}>
                        Directory Users by Role
                      </Title>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        Account segmentation across {rolePieSummary.total.toLocaleString()} directory profiles
                      </Text>
                    </div>

                    {rolePieSummary.slices.length === 0 ? (
                      <div style={{ height: 270, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Empty description="No user role records found" />
                      </div>
                    ) : (
                      <Row gutter={[12, 12]} align="middle" style={{ minHeight: 270 }}>
                        <Col xs={24} sm={11} style={{ position: 'relative', height: 220 }}>
                          <ResponsiveContainer>
                            <PieChart>
                              <Pie
                                data={rolePieSummary.slices}
                                dataKey="count"
                                nameKey="role"
                                cx="50%"
                                cy="50%"
                                innerRadius={54}
                                outerRadius={78}
                                paddingAngle={2}
                                label={false}
                              >
                                {rolePieSummary.slices.map((s) => (
                                  <Cell key={s.role} fill={s.color} stroke="none" />
                                ))}
                              </Pie>
                              <RechartsTooltip
                                formatter={(val, name) => [`${Number(val || 0).toLocaleString()} users`, String(name).toUpperCase()]}
                              />
                            </PieChart>
                          </ResponsiveContainer>
                          <div
                            style={{
                              position: 'absolute',
                              inset: 0,
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              pointerEvents: 'none',
                            }}
                          >
                            <Text strong style={{ fontSize: 22, lineHeight: 1.1, color: themeTokens.colorTextHeading }}>
                              {rolePieSummary.total}
                            </Text>
                            <Text type="secondary" style={{ fontSize: 10.5 }}>
                              Users
                            </Text>
                          </div>
                        </Col>

                        <Col xs={24} sm={13}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 245, overflowY: 'auto', paddingRight: 4 }}>
                            {rolePieSummary.slices.map((s) => (
                              <div
                                key={s.role}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 8,
                                  padding: '5px 9px',
                                  borderRadius: 8,
                                  background: innerPanelBg,
                                  border: `1px solid ${tileBorderColor}`,
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: s.color, flexShrink: 0 }} />
                                  <Text
                                    style={{
                                      fontSize: 12,
                                      textTransform: 'capitalize',
                                      whiteSpace: 'nowrap',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                    }}
                                  >
                                    {s.role}
                                  </Text>
                                </div>
                                <Space size={6} style={{ flexShrink: 0 }}>
                                  <strong style={{ fontSize: 12, color: themeTokens.colorTextHeading, fontVariantNumeric: 'tabular-nums' }}>
                                    {s.count}
                                  </strong>
                                  <Text type="secondary" style={{ fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>
                                    {s.pct}%
                                  </Text>
                                </Space>
                              </div>
                            ))}
                          </div>
                        </Col>
                      </Row>
                    )}
                  </Card>
                </Col>
              )}
            </Row>
          )}

          {/* 4. ALL MODULES ANALYTICS & WORKSPACE EXPLORER */}
          <Card style={{ ...cardSurfaceStyle, marginBottom: 20 }} styles={{ body: { padding: '18px 20px' } }}>
            <Row gutter={[12, 12]} align="middle" justify="space-between" style={{ marginBottom: 14 }}>
              <Col xs={24} lg={9}>
                <Space align="center" size={10}>
                  <Title level={5} style={{ margin: 0, color: themeTokens.colorTextHeading }}>
                    All Modules Live Charts &amp; Workspace
                  </Title>
                  <Badge count={activeCatalogEntries.length} showZero color="#2F6FED" />
                </Space>
                <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 2 }}>
                  Readable performance charts, live SQL metrics &amp; full module options across your ERP
                </Text>
              </Col>

              <Col xs={24} lg={15} style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 10 }}>
                <Input
                  allowClear
                  prefix={<SearchOutlined />}
                  placeholder="Search module or option..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ width: 210, borderRadius: 8 }}
                />

                {viewMode === 'charts' && (
                  <Segmented
                    value={chartStyle}
                    onChange={setChartStyle}
                    options={[
                      { label: 'Clean Bars', value: 'hbar', icon: <AlignLeftOutlined /> },
                      { label: 'Column', value: 'bar', icon: <BarChartOutlined /> },
                      { label: 'Area', value: 'area', icon: <AreaChartOutlined /> },
                      { label: 'Donut', value: 'pie', icon: <PieChartOutlined /> },
                    ]}
                  />
                )}

                <Segmented
                  value={viewMode}
                  onChange={setViewMode}
                  options={[
                    { label: 'Cards & Graphs', value: 'charts', icon: <BarChartOutlined /> },
                    { label: 'Data Table', value: 'table', icon: <TableOutlined /> },
                    { label: 'Switchboard', value: 'switchboard', icon: <ControlOutlined /> },
                  ]}
                />
              </Col>
            </Row>

            {viewMode !== 'switchboard' && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 18 }}>
                <Button
                  size="small"
                  type={activeDomain === 'all' ? 'primary' : 'default'}
                  style={{ borderRadius: 999 }}
                  onClick={() => setActiveDomain('all')}
                >
                  All Open ({statusCounts.active})
                </Button>
                {SECTION_GROUPS.map((g) => {
                  const count = catalogEntries.filter((e) => e.domainKey === g.key && e.status === 'active').length;
                  const selected = activeDomain === g.key;
                  return (
                    <Button
                      key={g.key}
                      size="small"
                      type={selected ? 'primary' : 'default'}
                      style={{
                        borderRadius: 999,
                        ...(selected ? { background: g.color, borderColor: g.color } : {}),
                      }}
                      onClick={() => setActiveDomain(g.key)}
                    >
                      <span
                        style={{
                          display: 'inline-block',
                          width: 7,
                          height: 7,
                          borderRadius: '50%',
                          background: selected ? '#fff' : g.color,
                          marginRight: 6,
                        }}
                      />
                      {g.label} ({count})
                    </Button>
                  );
                })}
              </div>
            )}

            {viewMode === 'switchboard' ? (
              renderSwitchboardStatus()
            ) : activeCatalogEntries.length === 0 ? (
              <Empty description="No open or authorized modules match this filter." />
            ) : viewMode === 'charts' ? (
              <>
                {/* Cross-Module Comparison Band (Clean Horizontal Bar + Ranked Portfolio Bars) */}
                <Row gutter={[16, 16]} style={{ marginBottom: 18 }}>
                  <Col xs={24} lg={13}>
                    <Card
                      size="small"
                      style={{ ...cardSurfaceStyle, background: innerPanelBg, boxShadow: 'none', height: '100%' }}
                      styles={{ body: { padding: '14px 16px' } }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                        <div>
                          <Text strong style={{ fontSize: 13.5, color: themeTokens.colorTextHeading }}>
                            Top Active Modules Activity &amp; Options
                          </Text>
                          <Text type="secondary" style={{ fontSize: 11.5, display: 'block' }}>
                            Top {topComparisonModules.length} modules by SQL records &amp; available workspace actions
                          </Text>
                        </div>
                        <Tag color="blue" style={{ margin: 0, borderRadius: 999 }}>
                          Top {topComparisonModules.length}
                        </Tag>
                      </div>

                      <div style={{ width: '100%', height: 270 }}>
                        <ResponsiveContainer>
                          <BarChart layout="vertical" data={topComparisonModules} margin={{ top: 4, right: 20, left: 4, bottom: 4 }}>
                            <CartesianGrid horizontal={false} strokeDasharray="3 3" stroke={gridStrokeColor} />
                            <XAxis
                              type="number"
                              tick={{ fontSize: 10.5, fill: axisTickColor }}
                              tickFormatter={(v) => formatAxisTick(v, false)}
                            />
                            <YAxis
                              type="category"
                              dataKey="fullName"
                              width={126}
                              tick={{ fontSize: 11, fill: axisTickColor }}
                              axisLine={false}
                              tickLine={false}
                              tickFormatter={(v) => (String(v).length > 17 ? `${String(v).slice(0, 16)}…` : v)}
                            />
                            <RechartsTooltip content={renderGraphTooltip} />
                            <Legend wrapperStyle={{ fontSize: 11.5, color: axisTickColor }} />
                            <Bar dataKey="primaryRecords" name="Primary Records" fill="#2F6FED" radius={[0, 4, 4, 0]} barSize={10} />
                            <Bar dataKey="optionsCount" name="Module Options" fill="#10B981" radius={[0, 4, 4, 0]} barSize={10} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </Card>
                  </Col>

                  <Col xs={24} lg={11}>
                    <Card
                      size="small"
                      style={{ ...cardSurfaceStyle, background: innerPanelBg, boxShadow: 'none', height: '100%' }}
                      styles={{ body: { padding: '14px 16px' } }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                        <div>
                          <Text strong style={{ fontSize: 13.5, color: themeTokens.colorTextHeading }}>
                            {financialPortfolioBreakdown.mode === 'financial'
                              ? 'Financial Portfolio Volume Breakdown'
                              : 'Active Domain & Options Capacity'}
                          </Text>
                          <Text type="secondary" style={{ fontSize: 11.5, display: 'block' }}>
                            {financialPortfolioBreakdown.useLogScale
                              ? 'Relative visual scale adjusted so smaller ledgers remain readable'
                              : 'Live monetary volume & option density across modules'}
                          </Text>
                        </div>
                        {financialPortfolioBreakdown.useLogScale && (
                          <Tag color="purple" style={{ margin: 0, borderRadius: 999 }}>
                            Log Scale
                          </Tag>
                        )}
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 9, maxHeight: 270, overflowY: 'auto', paddingRight: 4 }}>
                        {financialPortfolioBreakdown.items.map((item) => (
                          <Tooltip key={item.key} title={item.exactValue}>
                            <div
                              style={{
                                padding: '7px 10px',
                                borderRadius: 10,
                                background: themeTokens.card || themeTokens.colorBgContainer,
                                border: `1px solid ${tileBorderColor}`,
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 5 }}>
                                <Space size={6} style={{ minWidth: 0 }}>
                                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: item.color, flexShrink: 0 }} />
                                  <Text strong style={{ fontSize: 12, color: themeTokens.colorTextHeading }} className="truncate">
                                    {item.name}
                                  </Text>
                                  <Text type="secondary" style={{ fontSize: 10.5 }}>
                                    • {item.domainLabel}
                                  </Text>
                                </Space>
                                <Space size={6} style={{ flexShrink: 0 }}>
                                  <strong style={{ fontSize: 12.5, color: item.color, fontVariantNumeric: 'tabular-nums' }}>
                                    {item.displayValue}
                                  </strong>
                                  <Tag style={{ margin: 0, fontSize: 10, borderRadius: 6 }}>{item.shareLabel}</Tag>
                                </Space>
                              </div>
                              <div style={{ height: 6, width: '100%', borderRadius: 999, background: isDark ? 'rgba(255,255,255,0.08)' : '#e2e8f0', overflow: 'hidden' }}>
                                <div
                                  style={{
                                    height: '100%',
                                    width: `${item.barPct}%`,
                                    borderRadius: 999,
                                    background: `linear-gradient(90deg, ${item.color}, ${item.color}bb)`,
                                    transition: 'width 0.35s ease',
                                  }}
                                />
                              </div>
                            </div>
                          </Tooltip>
                        ))}
                      </div>
                    </Card>
                  </Col>
                </Row>

                {/* Per-Module Full-Option Chart & Graph Grid */}
                <Row gutter={[16, 16]}>
                  {activeCatalogEntries.map((entry, idx) => renderModuleGraphCard(entry, idx))}
                </Row>
              </>
            ) : (
              <Table
                size="small"
                rowKey="key"
                columns={moduleTableColumns}
                dataSource={activeCatalogEntries}
                scroll={{ x: 'max-content' }}
                pagination={{ pageSize: 10, showSizeChanger: true, pageSizeOptions: ['10', '20', '40'] }}
              />
            )}
          </Card>

          {/* 5. OPERATIONAL ALERTS & LIVE FEEDS */}
          {feedTabItems.length > 0 && (
            <Card title="Live Operational Feeds & Security Audit" style={cardSurfaceStyle} styles={{ body: { padding: '8px 20px 18px' } }}>
              <Tabs items={feedTabItems} />
            </Card>
          )}
        </>
      )}
    </div>
  );
}
