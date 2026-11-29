import React, { useState, useMemo, useEffect } from 'react';
import {
  Typography,
  Row,
  Col,
  Button,
  Grid,
  Collapse,
  Tag,
  Space,
  Input,
  Select,
  Alert,
  Tooltip,
  Badge,
  Divider,
  Card,
  message,
} from 'antd';
import {
  SendOutlined,
  CoffeeOutlined,
  ShopOutlined,
  ThunderboltOutlined,
  CheckCircleFilled,
  SafetyCertificateFilled,
  PhoneOutlined,
  FireOutlined,
  TeamOutlined,
  CustomerServiceOutlined,
  ClockCircleOutlined,
  AuditOutlined,
  ArrowRightOutlined,
  AppstoreOutlined,
  GlobalOutlined,
  QrcodeOutlined,
  ShoppingOutlined,
  BookOutlined,
  BankOutlined,
  CalendarOutlined,
  DollarOutlined,
  BarcodeOutlined,
  RocketOutlined,
  CheckOutlined,
  SearchOutlined,
  MedicineBoxOutlined,
  BuildOutlined,
  ReconciliationOutlined,
  ShoppingCartOutlined,
  CreditCardOutlined,
  MoneyCollectOutlined,
  HomeOutlined,
  UsergroupAddOutlined,
  FileTextOutlined,
  SettingOutlined,
  CarOutlined,
  PercentageOutlined,
  GoldOutlined,
  WalletOutlined,
  RestOutlined,
  ReadOutlined,
  ProjectOutlined,
  ToolOutlined,
  SwapOutlined,
  FieldTimeOutlined,
  PayCircleOutlined,
  ApartmentOutlined,
  DashboardOutlined,
  BranchesOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../contexts/LanguageContext';
import { submitContact, fetchShopSettings } from '../../utils/apiconfig';
import { publicTheme } from '../../utils/webTheme';
import { erpModules, flattenMenuItems } from '../../data/erpModules';

const { Title, Text, Paragraph } = Typography;
const { useBreakpoint } = Grid;

// Icon mapping for all Admin ERP & Website modules
const erpIconMap = {
  'front-end': <GlobalOutlined style={{ fontSize: 22, color: '#2563eb' }} />,
  'website-cms': <GlobalOutlined style={{ fontSize: 22, color: '#2563eb' }} />,
  'emenu-qr': <QrcodeOutlined style={{ fontSize: 22, color: '#0ea5e9' }} />,
  'tma-telegram': <RocketOutlined style={{ fontSize: 22, color: '#0284c7' }} />,
  'khqr-gateway': <CreditCardOutlined style={{ fontSize: 22, color: '#10b981' }} />,
  'b2b-supply': <ShopOutlined style={{ fontSize: 22, color: '#d97706' }} />,
  inventory: <AppstoreOutlined style={{ fontSize: 22, color: '#0a84ff' }} />,
  procurement: <ReconciliationOutlined style={{ fontSize: 22, color: '#10b981' }} />,
  sales: <ShoppingCartOutlined style={{ fontSize: 22, color: '#3b82f6' }} />,
  pos: <CreditCardOutlined style={{ fontSize: 22, color: '#f59e0b' }} />,
  asset: <BuildOutlined style={{ fontSize: 22, color: '#8b5cf6' }} />,
  leasing: <CarOutlined style={{ fontSize: 22, color: '#0284c7' }} />,
  crm: <UsergroupAddOutlined style={{ fontSize: 22, color: '#ec4899' }} />,
  property: <HomeOutlined style={{ fontSize: 22, color: '#14b8a6' }} />,
  commission: <PercentageOutlined style={{ fontSize: 22, color: '#d97706' }} />,
  loans: <MoneyCollectOutlined style={{ fontSize: 22, color: '#059669' }} />,
  pawns: <GoldOutlined style={{ fontSize: 22, color: '#ca8a04' }} />,
  savings: <WalletOutlined style={{ fontSize: 22, color: '#0d9488' }} />,
  installments: <CalendarOutlined style={{ fontSize: 22, color: '#4f46e5' }} />,
  rooms: <RestOutlined style={{ fontSize: 22, color: '#7c3aed' }} />,
  tickets: <RocketOutlined style={{ fontSize: 22, color: '#ea580c' }} />,
  concretes: <BuildOutlined style={{ fontSize: 22, color: '#64748b' }} />,
  truckings: <CarOutlined style={{ fontSize: 22, color: '#475569' }} />,
  clearances: <AuditOutlined style={{ fontSize: 22, color: '#0891b2' }} />,
  store_sales: <ShopOutlined style={{ fontSize: 22, color: '#0284c7' }} />,
  gym: <ThunderboltOutlined style={{ fontSize: 22, color: '#f97316' }} />,
  schools: <ReadOutlined style={{ fontSize: 22, color: '#2563eb' }} />,
  projects: <ProjectOutlined style={{ fontSize: 22, color: '#38bdf8' }} />,
  workorder: <ToolOutlined style={{ fontSize: 22, color: '#6366f1' }} />,
  money_change: <SwapOutlined style={{ fontSize: 22, color: '#10b981' }} />,
  accounting: <BankOutlined style={{ fontSize: 22, color: '#0ea5e9' }} />,
  tax: <PercentageOutlined style={{ fontSize: 22, color: '#f43f5e' }} />,
  hr: <TeamOutlined style={{ fontSize: 22, color: '#6366f1' }} />,
  people: <UsergroupAddOutlined style={{ fontSize: 22, color: '#8b5cf6' }} />,
  attendance: <FieldTimeOutlined style={{ fontSize: 22, color: '#14b8a6' }} />,
  payroll: <DollarOutlined style={{ fontSize: 22, color: '#059669' }} />,
  repairs: <ToolOutlined style={{ fontSize: 22, color: '#f59e0b' }} />,
  expenses: <PayCircleOutlined style={{ fontSize: 22, color: '#ef4444' }} />,
  companies: <ApartmentOutlined style={{ fontSize: 22, color: '#3b82f6' }} />,
  calendar: <CalendarOutlined style={{ fontSize: 22, color: '#8b5cf6' }} />,
  reports: <FileTextOutlined style={{ fontSize: 22, color: '#64748b' }} />,
  settings: <SettingOutlined style={{ fontSize: 22, color: '#475569' }} />,
  clinic: <MedicineBoxOutlined style={{ fontSize: 22, color: '#ef5b5b' }} />,
};

// Section groups categorization for easy navigation
const sectionCategoryMap = {
  'front-end': 'Website & Multi-Store Commerce',
  'website-cms': 'Website & Multi-Store Commerce',
  'emenu-qr': 'Website & Digital Dining',
  'tma-telegram': 'Website & Telegram Automation',
  'khqr-gateway': 'Website & Digital Payments',
  'b2b-supply': 'Website & B2B Wholesale',

  inventory: 'Operations & Inventory',
  procurement: 'Operations & Procurement',
  sales: 'Operations & Commerce',
  pos: 'Operations & Point of Sale',
  asset: 'Operations & Assets',
  leasing: 'Operations & Fleet Leasing',
  store_sales: 'Operations & Wholesale Distribution',
  repairs: 'Operations & Maintenance',

  concretes: 'Logistics & Infrastructure',
  truckings: 'Logistics & Haulage',
  clearances: 'Logistics & Customs Brokerage',
  projects: 'Projects & Engineering',
  workorder: 'Manufacturing & Work Orders',

  clinic: 'Specialized Industry & Health',
  schools: 'Specialized Industry & Education',
  rooms: 'Specialized Industry & Hospitality',
  tickets: 'Specialized Industry & Transport',
  gym: 'Specialized Industry & Fitness',

  crm: 'Human Capital & CRM',
  people: 'Human Capital & Directory',
  hr: 'Human Capital & Personnel',
  attendance: 'Human Capital & Time Attendance',
  payroll: 'Human Capital & Payroll',

  accounting: 'Finance, Banking & Audit',
  loans: 'Finance & Microfinance',
  pawns: 'Finance & Collateral Vault',
  savings: 'Finance & Deposits',
  installments: 'Finance & Consumer Credit',
  property: 'Real Estate & Properties',
  commission: 'Finance & Commissions',
  money_change: 'Finance & MEF Currency Exchange',
  tax: 'Finance & Tax Declarations',
  expenses: 'Finance & Operating Expenses',

  companies: 'Enterprise Administration',
  calendar: 'Enterprise Administration',
  reports: 'Enterprise Analytics & BI',
  settings: 'System Architecture',
};

// ============================================================================
// DEDICATED WEBSITE & STOREFRONT DIGITAL SERVICES
// ============================================================================
export const getWebsiteDigitalServices = (t) => [
  {
    id: 'front-end',
    key: 'front-end',
    category: t('service_cat_website', 'Website & Multi-Store Commerce'),
    icon: <GlobalOutlined style={{ fontSize: 22, color: '#2563eb' }} />,
    badge: 'UNIFIED STOREFRONT',
    title: t('service_front_end_title', 'Unified Website & Storefront CMS'),
    tagline: t('service_front_end_tagline', 'Centralized multi-store architecture, dynamic hero banners, custom pages, and single catalog sync with Inventory'),
    description: t(
      'service_front_end_desc',
      'The single control center for your entire web presence. Manage store directories, promotional sliders, custom content pages, navigation menus, and branding policies—all linked directly to Inventory -> List Products for real-time stock and pricing accuracy.'
    ),
    capabilities: [
      t('service_front_end_cap1', 'Stores & Branches Directory (/shops) mapped by branch biller ID with live catalog sync'),
      t('service_front_end_cap2', 'Hero Banners & Slider Manager with CTA links, countdowns, and campaign targets'),
      t('service_front_end_cap3', 'Custom CMS Pages Builder (/products, /shops, /service, /learn, /cart, /profile, /contact)'),
      t('service_front_end_cap4', 'Multi-Template Selector: E-commerce Wholesale, Education Academy LMS, Corporate Showcase, and Booking Portal'),
    ],
    highlight: t('service_front_end_highlight', 'Zero catalog duplication: All public products are managed strictly inside Admin Inventory -> List Products.'),
    cta: t('service_front_end_cta', 'Request Website Setup'),
    accent: '#2563eb',
    isWebsiteCore: true,
    menus: [
      {
        key: 'website-overview',
        label: 'Website Overview & Template',
        description: 'Control public website online/offline status, active template archetype, and catalog sync defaults.',
      },
      {
        key: 'shop-control',
        label: 'Stores & Branches Directory',
        description: 'Manage public retail stores, branch profiles, locations, and inventory mapping.',
      },
      {
        key: 'slider-settings',
        label: 'Hero Banners & Sliders',
        description: 'Manage homepage hero sliders, promotional marketing banners, and call-to-action buttons.',
      },
      {
        key: 'list-pages',
        label: 'Pages, Menus & Articles',
        description: 'Manage navigation menus, custom CMS content pages, knowledge base articles, and FAQs.',
      },
      {
        key: 'shop-settings',
        label: 'Branding, Contact & QR',
        description: 'Configure store logo, favicon, owner Telegram, support phone, and Bakong KHQR credentials.',
      },
    ],
    submodules: [
      { key: 'ecommerce-default', label: 'Default B2B/B2C E-commerce', enabled: true, description: 'Product catalog, shopping cart, tier pricing, and instant checkout.' },
      { key: 'ecommerce-education', label: 'Education & Academy Portal', enabled: true, description: 'Course listings, academy curriculum, and student inquiry registration.' },
      { key: 'ecommerce-company', label: 'Enterprise Company Showcase', enabled: true, description: 'Corporate profile, software portfolio, and partner onboarding.' },
      { key: 'ecommerce-booking', label: 'Booking & Consultation Engine', enabled: true, description: 'Service consultation menu, appointments, and direct Telegram requests.' },
    ],
  },
  {
    id: 'emenu-qr',
    key: 'emenu-qr',
    category: t('service_cat_emenu', 'Website & Digital Dining'),
    icon: <QrcodeOutlined style={{ fontSize: 22, color: '#0ea5e9' }} />,
    badge: 'ZERO-INSTALL E-MENU',
    title: t('service_emenu_title', 'Digital E-Menu & Table QR Ordering'),
    tagline: t('service_emenu_tagline', 'Contactless table-side dining experience without app installation, instant QR scanning, and live cart checkout'),
    description: t(
      'service_emenu_desc',
      'Provide your restaurant, cafe, or lounge patrons with a lightning-fast digital menu. Customers scan a table QR code with their mobile camera to browse high-res dish photos, select options, and submit food orders directly to kitchen staff.'
    ),
    capabilities: [
      t('service_emenu_cap1', 'Universal table QR codes generated per branch and individual table number (/shop/:shopSlug)'),
      t('service_emenu_cap2', 'Real-time cart with multi-currency pricing (USD $ & Khmer Riel ៛) and dish customization notes'),
      t('service_emenu_cap3', 'Interactive visual category pills, live dish search, and dietary tags (Vegetarian, Chef Special)'),
      t('service_emenu_cap4', 'Direct print standee PDF export with customized store branding and table numbers'),
    ],
    highlight: t('service_emenu_highlight', 'Zero customer friction: Works on any mobile browser (Safari, Chrome) without downloading an app.'),
    cta: t('service_emenu_cta', 'Deploy Digital E-Menu'),
    accent: '#0ea5e9',
    isWebsiteCore: true,
    menus: [
      {
        key: 'table-qr-generator',
        label: 'Table QR Code Generator',
        description: 'Create and batch export printable QR standees for every dining table and VIP room.',
      },
      {
        key: 'live-emenu-catalog',
        label: 'Live E-Menu Catalog',
        description: 'Real-time mobile web interface featuring high-res photos, pricing, and category filters.',
      },
      {
        key: 'digital-bill-checkout',
        label: 'Digital Bill Checkout',
        description: 'Customer cart summary, dish notes, table number verification, and KHQR payment prompt.',
      },
    ],
    submodules: [
      { key: 'table-side-ordering', label: 'Table-Side Ordering', enabled: true, description: 'Permits customers to submit order tickets directly from table QR.' },
      { key: 'counter-pickup-mode', label: 'Counter Pickup Mode', enabled: true, description: 'Generates pickup tokens for quick-service counters and drive-thrus.' },
    ],
  },
  {
    id: 'tma-telegram',
    key: 'tma-telegram',
    category: t('service_cat_tma', 'Website & Telegram Automation'),
    icon: <RocketOutlined style={{ fontSize: 22, color: '#0284c7' }} />,
    badge: 'SUB-SECOND DISPATCH',
    title: t('service_tma_title', 'Telegram Mini App (TMA) & Kitchen Dispatch Bot'),
    tagline: t('service_tma_tagline', 'Native Telegram ordering with sub-second order dispatch directly to staff Telegram kitchen channels'),
    description: t(
      'service_tma_desc',
      'Leverage the immense reach of Telegram. Customers order directly inside Telegram via TMA WebApp, while kitchen and barista staff receive formatted order tickets in private Telegram group chats in less than 0.8 seconds with interactive status buttons.'
    ),
    capabilities: [
      t('service_tma_cap1', 'Telegram Mini App (TMA) embedded experience launched via bot menu button or direct tg:// link'),
      t('service_tma_cap2', 'Automated Telegram kitchen group dispatch with customer name, table number, items, and notes'),
      t('service_tma_cap3', 'Interactive Telegram inline buttons (Accept Order, In Preparation, Ready for Pickup, Delivered)'),
      t('service_tma_cap4', 'Live customer status updates pushed directly back to the customer Telegram conversation'),
    ],
    highlight: t('service_tma_highlight', 'Ultra-fast order routing: Orders arrive in staff Telegram channels within 800 milliseconds.'),
    cta: t('service_tma_cta', 'Activate Telegram TMA Bot'),
    accent: '#0284c7',
    isWebsiteCore: true,
    menus: [
      {
        key: 'tma-bot-config',
        label: 'Telegram Bot Configuration',
        description: 'Connect BotFather token, store bot username, and configure WebApp launch URL.',
      },
      {
        key: 'kitchen-group-routing',
        label: 'Kitchen Group Channel Routing',
        description: 'Assign private staff Telegram chat IDs for instant ticket dispatch by branch or station.',
      },
      {
        key: 'inline-status-stepper',
        label: 'Interactive Kitchen Status Stepper',
        description: 'Staff tap inline Telegram buttons to advance orders through Accept -> Prep -> Ready -> Done.',
      },
    ],
    submodules: [
      { key: 'sound-alert-dispatch', label: 'Telegram Loud Audio Chime', enabled: true, description: 'Triggers priority audio alerts in staff group on new orders.' },
      { key: 'customer-status-push', label: 'Customer Live Notification', enabled: true, description: 'Sends automated Telegram receipts and status notifications to clients.' },
    ],
  },
  {
    id: 'khqr-gateway',
    key: 'khqr-gateway',
    category: t('service_cat_payments', 'Website & Digital Payments'),
    icon: <CreditCardOutlined style={{ fontSize: 22, color: '#10b981' }} />,
    badge: 'NBC BAKONG KHQR',
    title: t('service_khqr_title', 'Bakong KHQR Multi-Currency Payment Gateway'),
    tagline: t('service_khqr_tagline', 'Universal National Bank of Cambodia (NBC) KHQR payments for automated settlement in USD & KHR'),
    description: t(
      'service_khqr_desc',
      'Integrate the national Bakong KHQR standard into your website checkout, table QR, and POS terminals. Customers can pay instantly using any Cambodian banking app (ABA, Wing, ACLEDA, Sathapana, etc.) with automated dual-currency conversion.'
    ),
    capabilities: [
      t('service_khqr_cap1', 'Dynamic KHQR payload generation supporting both USD ($) and Khmer Riel (៛)'),
      t('service_khqr_cap2', 'Live conversion using Ministry of Economy and Finance (MEF) realtime exchange rates'),
      t('service_khqr_cap3', 'Universal bank compatibility: ABA PAY, Wing, ACLEDA Mobile, Canadia, and 50+ Bakong members'),
      t('service_khqr_cap4', 'Zero merchant transaction surcharges and instant funds settlement into merchant accounts'),
    ],
    highlight: t('service_khqr_highlight', 'Official Bakong specification with automatic invoice reconciliation and receipt emission.'),
    cta: t('service_khqr_cta', 'Enable KHQR Gateway'),
    accent: '#10b981',
    isWebsiteCore: true,
    menus: [
      {
        key: 'bakong-merchant-setup',
        label: 'Bakong Merchant Credentials',
        description: 'Configure Merchant ID, Acquiring Bank, Account Number, and Merchant Name.',
      },
      {
        key: 'dynamic-qr-checkout',
        label: 'Dynamic KHQR Checkout Screen',
        description: 'Generates secure, one-time payment QR codes embedded with exact transaction amounts.',
      },
      {
        key: 'payment-audit-reconciliation',
        label: 'Payment Audit & Reconciliation',
        description: 'Track settled transactions, cashier tips, and dual-currency payment logs.',
      },
    ],
    submodules: [
      { key: 'auto-mef-exchange', label: 'MEF Realtime Currency Sync', enabled: true, description: 'Dynamically fetches official MEF exchange rates for accurate KHR conversion.' },
      { key: 'khqr-pos-display', label: 'Dual-Screen POS KHQR Display', enabled: true, description: 'Presents dynamic QR code on customer-facing secondary displays.' },
    ],
  },
];

// ============================================================================
// PHYSICAL HOSPITALITY & INGREDIENT SUPPLY SERVICES (Multi-Language)
// ============================================================================
export const getHospitalitySupplyServices = (t) => [
  {
    id: 'coffee-wholesale',
    key: 'coffee-wholesale',
    category: t('service_cat_roastery', 'Roastery & Sourcing'),
    icon: <CoffeeOutlined style={{ fontSize: 22, color: '#d97706' }} />,
    badge: t('service_badge_direct_trade', 'Direct-Trade Certified'),
    title: t('service_coffee_title', 'Specialty Coffee Wholesale & Custom Roasting'),
    tagline: t('service_coffee_tagline', 'Highland beans sourced directly from Mondulkiri & Da Lat with bespoke roast curves'),
    description: t(
      'service_coffee_desc',
      'Supply your business with single-origin Arabica and highland Robusta sourced from ethical smallholder farms. We calibrate bespoke roast profiles tailored to your signature espresso recipes and milk pairings.'
    ),
    capabilities: [
      t('service_coffee_cap1', 'Weekly freshly roasted coffee bean shipments packed with one-way degassing valves'),
      t('service_coffee_cap2', 'Customized roast profiling (Filter, Medium Balanced, Dark Traditional French)'),
      t('service_coffee_cap3', 'Commercial espresso machine calibration, grinder burr servicing & water filtration testing'),
      t('service_coffee_cap4', 'Staff cupping sessions, extraction yield optimization & certified barista training'),
    ],
    highlight: t('service_coffee_highlight', 'Cupping score 84+ SCA specialty grade with full farm-gate transparency and lot traceability.'),
    cta: t('service_coffee_cta', 'Request Cupping Samples'),
    accent: '#d97706',
    menus: [
      { key: 'roast-profiles', label: 'Custom Roast Profiling', description: 'Bespoke roast curves developed specifically for your cafe brand.' },
      { key: 'green-bean-sourcing', label: 'Direct-Trade Green Beans', description: 'Single-origin Arabica & Robusta from Mondulkiri, Da Lat, and Ethiopia.' },
      { key: 'barista-training', label: 'Barista Academy & Quality Audit', description: 'Hands-on training, dial-in techniques, milk steaming, and maintenance.' },
    ],
    submodules: [
      { key: 'weekly-standing-dispatch', label: 'Standing Weekly Delivery', enabled: true, description: 'Automated scheduled delivery of freshly roasted beans every Monday.' },
    ],
  },
  {
    id: 'bakery-supply',
    key: 'bakery-supply',
    category: t('service_cat_bakery', 'Artisan Baking'),
    icon: <FireOutlined style={{ fontSize: 22, color: '#ea580c' }} />,
    badge: t('service_badge_pre_dawn', 'Fresh Daily Pre-Dawn'),
    title: t('service_bakery_title', 'Wholesale Artisan Bakery & Viennoiserie'),
    tagline: t('service_bakery_tagline', '72-hour cold-fermented sourdough & 100% French butter viennoiserie delivered fresh daily'),
    description: t(
      'service_bakery_desc',
      'Elevate your brunch or café menu with fresh artisan bakery goods handcrafted pre-dawn every morning. Made with 84% pure butter and natural levain for airy honeycomb crumb and golden crispness.'
    ),
    capabilities: [
      t('service_bakery_cap1', 'Daily morning deliveries in temperature-controlled transport crates before 6:30 AM'),
      t('service_bakery_cap2', 'French butter croissants, pain au chocolat, almond twists, and fruit danishes'),
      t('service_bakery_cap3', 'Rustic country sourdough boules, seeded sourdough batards, and French baguettes'),
      t('service_bakery_cap4', 'Wholesale tiered volume pricing with standing delivery routes'),
    ],
    highlight: t('service_bakery_highlight', 'Zero artificial preservatives or chemical dough conditioners. 100% real dairy butter.'),
    cta: t('service_bakery_cta', 'View Bakery Wholesale Menu'),
    accent: '#ea580c',
    menus: [
      { key: 'viennoiserie-catalog', label: 'Artisan Viennoiserie', description: 'Flaky croissants, chocolate bread, and seasonal fruit pastries.' },
      { key: 'sourdough-breads', label: 'Natural Levain Sourdough', description: '72-hour fermented sourdough loaves and rustic baguettes.' },
    ],
    submodules: [
      { key: 'pre-dawn-dispatch', label: 'Pre-Dawn Temperature Controlled Dispatch', enabled: true, description: 'Guaranteed delivery before cafe opening doors at 6:30 AM.' },
    ],
  },
  {
    id: 'catering-events',
    key: 'catering-events',
    category: t('service_cat_events', 'Events & Concierge'),
    icon: <TeamOutlined style={{ fontSize: 22, color: '#7c3aed' }} />,
    badge: t('service_badge_catering', 'Turnkey Experience'),
    title: t('service_events_title', 'Private Catering & Mobile Pop-Up Espresso Bars'),
    tagline: t('service_events_tagline', 'Full-service pop-up craft coffee carts and artisan pastry grazing tables for corporate summits'),
    description: t(
      'service_events_desc',
      'Bring the full specialty coffee and bakery experience to corporate summits, exhibitions, weddings, and VIP celebrations. Our certified baristas deliver espresso service and grazing table displays on-site.'
    ),
    capabilities: [
      t('service_events_cap1', 'Sleek mobile espresso carts equipped with commercial dual-boiler machines & grinders'),
      t('service_events_cap2', 'Artisan pastry grazing tables with customized wooden risers, florals, and rustic signage'),
      t('service_events_cap3', 'Custom branded cup sleeves, menu boards, and attendee Telegram order links'),
      t('service_events_cap4', 'Professional certified barista team and friendly hospitality service crew'),
    ],
    highlight: t('service_events_highlight', 'Scalable service for VIP gatherings from 30 guests to large conferences of 1,500+.'),
    cta: t('service_events_cta', 'Book Event Catering'),
    accent: '#7c3aed',
    menus: [
      { key: 'mobile-cart-rental', label: 'Mobile Espresso Bar Cart', description: 'Turnkey coffee bar station with commercial dual-boiler gear and certified baristas.' },
      { key: 'grazing-table-catering', label: 'Artisan Pastry Grazing Tables', description: 'Bespoke grazing displays with artisanal bread, pastries, and condiments.' },
    ],
    submodules: [
      { key: 'custom-brand-sleeves', label: 'Custom Corporate Branding', enabled: true, description: 'Print custom corporate logos on cup sleeves and menu displays.' },
    ],
  },
];

// ============================================================================
// FAQS (Multi-Language)
// ============================================================================
export const getFaqItems = (t) => [
  {
    key: '1',
    label: (
      <span style={{ fontSize: 15, fontWeight: 700, color: publicTheme.text }}>
        {t('faq_q1', 'How quickly can our store launch with the Telegram Mini App & E-Menu?')}
      </span>
    ),
    children: (
      <Paragraph style={{ color: publicTheme.subtext, margin: 0, lineHeight: 1.6 }}>
        {t(
          'faq_a1',
          'Most business partners are fully operational within 24 to 48 hours. Our technical team digitizes your menu, configures your Telegram bot credentials with @BotFather, links your staff kitchen group, and provides table QR standees.'
        )}
      </Paragraph>
    ),
  },
  {
    key: '2',
    label: (
      <span style={{ fontSize: 15, fontWeight: 700, color: publicTheme.text }}>
        {t('faq_q2', 'How does catalog management synchronize between Website, TMA, and Inventory?')}
      </span>
    ),
    children: (
      <Paragraph style={{ color: publicTheme.subtext, margin: 0, lineHeight: 1.6 }}>
        {t(
          'faq_a2',
          'Our platform operates strictly on a Single Source of Truth. Products created or edited in Admin Inventory → List Products automatically appear across the Website, Telegram Mini App, and POS for that assigned store branch.'
        )}
      </Paragraph>
    ),
  },
  {
    key: '3',
    label: (
      <span style={{ fontSize: 15, fontWeight: 700, color: publicTheme.text }}>
        {t('faq_q3', 'How do kitchen teams receive real-time order tickets from Telegram groups?')}
      </span>
    ),
    children: (
      <Paragraph style={{ color: publicTheme.subtext, margin: 0, lineHeight: 1.6 }}>
        {t(
          'faq_a3',
          'Orders trigger formatted notifications directly into your store private staff Telegram channel (< 0.8s latency) with customer name, table number, order items, and notes. Staff tap inline buttons (Accept, Ready) to update order status.'
        )}
      </Paragraph>
    ),
  },
  {
    key: '4',
    label: (
      <span style={{ fontSize: 15, fontWeight: 700, color: publicTheme.text }}>
        {t('faq_q4', 'Can our business subscribe only to specific software modules?')}
      </span>
    ),
    children: (
      <Paragraph style={{ color: publicTheme.subtext, margin: 0, lineHeight: 1.6 }}>
        {t(
          'faq_a4',
          'Yes! Every ERP and business module is designed to be fully modular. You can start with just POS and Telegram Mini App, and progressively expand into Inventory, Accounting, School, Clinic, or Logistics as your enterprise grows.'
        )}
      </Paragraph>
    ),
  },
  {
    key: '5',
    label: (
      <span style={{ fontSize: 15, fontWeight: 700, color: publicTheme.text }}>
        {t('faq_q5', 'Does the system support official MEF realtime exchange rates for Bakong KHQR?')}
      </span>
    ),
    children: (
      <Paragraph style={{ color: publicTheme.subtext, margin: 0, lineHeight: 1.6 }}>
        {t(
          'faq_a5',
          'Yes. Our platform connects directly with the Cambodia Ministry of Economy and Finance (MEF) Realtime Exchange Rate API. You can toggle Auto Exchange Rate per currency to guarantee accurate USD/KHR settlement.'
        )}
      </Paragraph>
    ),
  },
];

export default function Service() {
  const { t } = useTranslation();
  const screens = useBreakpoint();
  const navigate = useNavigate();

  const [activeTabSection, setActiveTabSection] = useState('all-modules');
  const [selectedModuleKey, setSelectedModuleKey] = useState('front-end');
  const [moduleSearchQuery, setModuleSearchQuery] = useState('');
  const [selectedGroupFilter, setSelectedGroupFilter] = useState('all');

  // Dedicated Website Digital Services
  const websiteDigitalServices = useMemo(() => getWebsiteDigitalServices(t), [t]);

  // Convert all erpModules into rich Service Objects
  const allErpServices = useMemo(() => {
    return erpModules.map((m) => {
      const category = sectionCategoryMap[m.key] || 'Enterprise Operations';
      const icon = erpIconMap[m.key] || <AppstoreOutlined style={{ fontSize: 22, color: m.accent || '#2563eb' }} />;
      const title = t(m.key, m.label);
      const tagline = m.statusNote || m.description;
      const description = m.description;
      const capabilities = Array.isArray(m.detailBullets) && m.detailBullets.length > 0
        ? m.detailBullets.map((b) => t(`${m.key}_bullet`, b))
        : (m.menus || []).slice(0, 4).map((menu) => `${menu.label}: ${menu.description || ''}`);

      return {
        id: m.key,
        key: m.key,
        category,
        icon,
        badge: m.kpiLabel ? `${m.kpiLabel}: ${m.kpiValue}` : (m.health ? m.health.toUpperCase() : 'ENTERPRISE'),
        title: `${title} System`,
        tagline,
        description,
        capabilities,
        highlight: m.statusNote || `Production-ready ${title} module with enterprise SLA.`,
        cta: `${t('service_request_solution_btn', 'Request')} ${title}`,
        accent: m.accent || '#2563eb',
        isWebsiteCore: m.key === 'front-end' || m.key === 'pos' || m.key === 'inventory',
        menus: m.menus || [],
        submodules: m.submodules || [],
        rawModule: m,
      };
    });
  }, [t]);

  const hospitalityServices = useMemo(() => getHospitalitySupplyServices(t), [t]);
  const faqList = useMemo(() => getFaqItems(t), [t]);

  // Master Pool of All Available Services
  const masterServiceCatalog = useMemo(() => {
    // Avoid duplicate front-end by using the rich websiteDigitalServices definition
    const filteredErp = allErpServices.filter((e) => e.id !== 'front-end');
    return [...websiteDigitalServices, ...filteredErp, ...hospitalityServices];
  }, [websiteDigitalServices, allErpServices, hospitalityServices]);

  // Combined Active Services list based on tab
  const currentServicePool = useMemo(() => {
    if (activeTabSection === 'website-solutions') return websiteDigitalServices;
    if (activeTabSection === 'hospitality-supply') return hospitalityServices;
    return masterServiceCatalog;
  }, [activeTabSection, websiteDigitalServices, hospitalityServices, masterServiceCatalog]);

  // Filtered Services based on search and category
  const filteredServices = useMemo(() => {
    return currentServicePool.filter((srv) => {
      const matchSearch =
        !moduleSearchQuery ||
        srv.title.toLowerCase().includes(moduleSearchQuery.toLowerCase()) ||
        srv.category.toLowerCase().includes(moduleSearchQuery.toLowerCase()) ||
        srv.description.toLowerCase().includes(moduleSearchQuery.toLowerCase()) ||
        (srv.capabilities || []).some((c) => c.toLowerCase().includes(moduleSearchQuery.toLowerCase()));

      const matchGroup =
        selectedGroupFilter === 'all' ||
        (selectedGroupFilter === 'website' && (srv.category.includes('Website') || srv.isWebsiteCore || srv.id === 'front-end' || srv.id === 'emenu-qr' || srv.id === 'tma-telegram' || srv.id === 'khqr-gateway')) ||
        (selectedGroupFilter === 'pos' && (srv.id === 'pos' || srv.category.includes('Point of Sale') || srv.id === 'store_sales')) ||
        (selectedGroupFilter === 'operations' && srv.category.includes('Operations')) ||
        (selectedGroupFilter === 'logistics' && (srv.category.includes('Logistics') || srv.category.includes('Manufacturing') || srv.category.includes('Projects'))) ||
        (selectedGroupFilter === 'industry' && srv.category.includes('Specialized Industry')) ||
        (selectedGroupFilter === 'finance' && (srv.category.includes('Finance') || srv.category.includes('Real Estate'))) ||
        (selectedGroupFilter === 'hr' && srv.category.includes('Human Capital')) ||
        (selectedGroupFilter === 'hospitality' && (srv.category.includes('Roastery') || srv.category.includes('Baking') || srv.category.includes('Events')));

      return matchSearch && matchGroup;
    });
  }, [currentServicePool, moduleSearchQuery, selectedGroupFilter]);

  // Active selected service object
  const activeServiceObj = useMemo(() => {
    const found = masterServiceCatalog.find((s) => s.id === selectedModuleKey);
    return found || masterServiceCatalog[0];
  }, [masterServiceCatalog, selectedModuleKey]);

  // Owner Telegram & Phone Settings (synced from API / localStorage)
  const [ownerTelegram, setOwnerTelegram] = useState('@AuraOwner');
  const [ownerPhone, setOwnerPhone] = useState('+855 12 345 678');
  const [lastTelegramLink, setLastTelegramLink] = useState('');

  useEffect(() => {
    let isMounted = true;
    const loadOwnerSettings = async () => {
      try {
        const res = await fetchShopSettings();
        const settings = res?.data || res?.settings || res || {};
        if (isMounted) {
          if (settings.owner_telegram_username) setOwnerTelegram(settings.owner_telegram_username);
          if (settings.owner_telegram_phone) setOwnerPhone(settings.owner_telegram_phone);
          else if (settings.support_phone) setOwnerPhone(settings.support_phone);
        }
      } catch (_) {
        try {
          const local = JSON.parse(localStorage.getItem('aura_storefront_settings_v1') || '{}');
          if (local.owner_telegram_username) setOwnerTelegram(local.owner_telegram_username);
          if (local.owner_telegram_phone) setOwnerPhone(local.owner_telegram_phone);
        } catch (_) {}
      }
    };
    loadOwnerSettings();
    return () => {
      isMounted = false;
    };
  }, []);

  // Multi-Select Form State
  const [selectedServices, setSelectedServices] = useState(() => [
    'Unified Website & Storefront CMS',
    'Point of Sale (POS) System',
  ]);
  const [businessName, setBusinessName] = useState('');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [branchCount, setBranchCount] = useState('1 Branch');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSelectServiceForForm = (serviceTitle) => {
    setSelectedServices((prev) => {
      if (prev.includes(serviceTitle)) return prev;
      return [...prev, serviceTitle];
    });
    const formEl = document.getElementById('inquiry-form-section');
    if (formEl) {
      formEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleSelectAllCore = () => {
    const coreServices = [
      'Unified Website & Storefront CMS',
      'Point of Sale (POS) System',
      'Inventory System',
      'Purchases System',
    ];
    setSelectedServices(coreServices);
  };

  const handleSelectFnBSuite = () => {
    const fnbServices = [
      'Unified Website & Storefront CMS',
      'Digital E-Menu & Table QR Ordering',
      'Telegram Mini App (TMA) & Kitchen Dispatch Bot',
      'Point of Sale (POS) System',
      'Specialty Coffee Wholesale & Custom Roasting',
      'Wholesale Artisan Bakery & Viennoiserie',
    ];
    setSelectedServices(fnbServices);
  };

  const handleSelectEnterpriseFull = () => {
    const fullSuite = [
      'Unified Website & Storefront CMS',
      'Point of Sale (POS) System',
      'Inventory System',
      'Purchases System',
      'Sales System',
      'Accounting System',
      'MEF Currency Exchange System',
      'Human Resources System',
      'Time Attendance System',
      'Payroll System',
      'Logistics & Trucking System',
    ];
    setSelectedServices(fullSuite);
  };

  const handleClearAllServices = () => {
    setSelectedServices([]);
  };

  const buildTelegramUrl = (customMsg) => {
    const cleanHandle = (ownerTelegram || '').replace(/^@/, '').trim();
    const cleanPhone = (ownerPhone || '').replace(/[^0-9]/g, '');
    const encoded = encodeURIComponent(customMsg);
    if (cleanHandle) {
      return `https://t.me/${cleanHandle}?text=${encoded}`;
    }
    if (cleanPhone) {
      return `https://t.me/+${cleanPhone}?text=${encoded}`;
    }
    return `https://t.me/AuraOwner?text=${encoded}`;
  };

  const handleSubmitInquiry = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!selectedServices || selectedServices.length === 0) {
      message.warning(t('service_select_at_least_one', 'Please select at least one service or module.'));
      return;
    }
    if (!contactName.trim() || !phone.trim()) {
      message.warning(t('service_fill_required', 'Please fill in your contact name and phone/Telegram handle.'));
      return;
    }

    setSubmitting(true);
    try {
      const servicesListText = selectedServices.map((s, idx) => `  ${idx + 1}. ${s}`).join('\n');
      const messageContent = `[AURA ENTERPRISE SERVICE CONSULTATION REQUEST]
Business Name: ${businessName || 'N/A'}
Contact Person: ${contactName}
Phone / Telegram: ${phone}
Email Address: ${email || 'N/A'}
Branch Scale: ${branchCount}

Selected Services & Modules (${selectedServices.length}):
${servicesListText}

Specific Requirements & Objectives:
${details || 'No additional notes provided.'}
------------------------------------------------
Forwarded directly to Owner Telegram: ${ownerTelegram} (${ownerPhone})`;

      // 1. Submit contact record to backend database
      await submitContact({
        name: `${contactName} (${businessName || 'Client'})`,
        email: email || 'inquiry@aurasupply.com',
        phone,
        subject: `Service Request (${selectedServices.length} modules): ${selectedServices.slice(0, 2).join(', ')}${selectedServices.length > 2 ? '...' : ''}`,
        message: messageContent,
      });

      // 2. Prepare structured message for direct Owner Telegram chat
      const tgMessage = `🚀 *【AURA B2B SERVICE & SOLUTION INQUIRY】*
━━━━━━━━━━━━━━━━━━━━
🏢 *Business:* ${businessName || 'N/A'}
👤 *Contact:* ${contactName}
📞 *Phone / Telegram:* ${phone}
✉️ *Email:* ${email || 'N/A'}
🏬 *Scale:* ${branchCount}

📦 *Selected Services & Modules (${selectedServices.length}):*
${selectedServices.map((s, i) => `  ${i + 1}. ${s}`).join('\n')}

📝 *Objectives & Notes:*
${details || 'N/A'}
━━━━━━━━━━━━━━━━━━━━
🌐 *Source:* Aura B2B Platform (http://localhost:5173/service)`;

      const tgUrl = buildTelegramUrl(tgMessage);
      setLastTelegramLink(tgUrl);

      // Open Owner's Telegram chat directly in a new tab
      try {
        window.open(tgUrl, '_blank');
      } catch (_) {}

      setSubmitted(true);
      message.success(t('service_inquiry_success', 'Thank you! Your request was received and Owner Telegram has opened.'));
    } catch (err) {
      message.error(err.message || t('service_inquiry_error', 'Error sending inquiry'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ width: '100%', paddingBottom: 48 }}>
      
      {/* ======================================================== */}
      {/* 1. HERO BANNER: COMPLETE ENTERPRISE SERVICES & ECOSYSTEM */}
      {/* ======================================================== */}
      <div
        className="stagger-rise"
        style={{
          width: '100%',
          borderRadius: 28,
          background: publicTheme.heroBackground,
          border: `1px solid ${publicTheme.border}`,
          boxShadow: publicTheme.shadow,
          position: 'relative',
          overflow: 'hidden',
          padding: screens.xs ? '32px 18px' : screens.md ? '48px 36px' : '56px 44px',
          marginBottom: 36,
        }}
      >
        <div
          aria-hidden
          style={{
            position: 'absolute',
            width: 480,
            height: 480,
            top: -120,
            right: -100,
            background: publicTheme.primary,
            borderRadius: '50%',
            filter: 'blur(90px)',
            opacity: 0.12,
            pointerEvents: 'none',
          }}
        />
        <div
          aria-hidden
          style={{
            position: 'absolute',
            width: 420,
            height: 420,
            bottom: -100,
            left: '20%',
            background: publicTheme.accent,
            borderRadius: '50%',
            filter: 'blur(90px)',
            opacity: 0.1,
            pointerEvents: 'none',
          }}
        />

        <Row gutter={[40, 36]} align="middle" style={{ position: 'relative', zIndex: 1 }}>
          <Col xs={24} lg={14}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: publicTheme.primary,
                  boxShadow: `0 0 10px ${publicTheme.primary}`,
                }}
              />
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  color: publicTheme.primary,
                  textTransform: 'uppercase',
                }}
              >
                {t('service_hero_badge', 'Aura Complete Enterprise Software & Supply Ecosystem')}
              </span>
            </div>

            <Title
              level={1}
              style={{
                color: publicTheme.text,
                fontSize: screens.xs ? 28 : screens.md ? 40 : 48,
                fontWeight: 800,
                lineHeight: 1.2,
                letterSpacing: '-0.02em',
                marginBottom: 16,
              }}
            >
              {t('service_hero_title_prefix', 'Enterprise')}{' '}
              <span style={{ color: publicTheme.primary }}>{t('service_hero_title_software', 'Software Modules')}</span> &amp;{' '}
              <span style={{ color: publicTheme.accent }}>{t('service_hero_title_supply', 'Supply Solutions')}</span>
            </Title>

            <Paragraph
              style={{
                color: publicTheme.subtext,
                fontSize: screens.xs ? 14 : 16,
                lineHeight: 1.65,
                maxWidth: 680,
                marginBottom: 24,
              }}
            >
              {t(
                'service_hero_description_all',
                'Explore all 40+ modular enterprise systems built to scale your business: Unified Website & Storefront CMS, Table QR Digital E-Menu, Telegram Mini App (TMA), Instant Kitchen Dispatch Bot, Cloud POS, Multi-Warehouse Inventory, Logistics, Banking & MEF Exchange, School, Clinic, and Wholesale Sourcing.'
              )}
            </Paragraph>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 32 }}>
              <Button
                type="primary"
                size="large"
                icon={<SendOutlined />}
                onClick={() => handleSelectServiceForForm(activeServiceObj.title)}
                style={{
                  height: 46,
                  borderRadius: 14,
                  background: publicTheme.primary,
                  borderColor: publicTheme.primary,
                  fontWeight: 700,
                  fontSize: 14,
                  paddingInline: 24,
                  boxShadow: '0 10px 24px rgba(47, 111, 237, 0.28)',
                }}
              >
                {t('service_request_solution_btn', 'Request Enterprise Proposal')}
              </Button>
              <Button
                size="large"
                icon={<ShopOutlined />}
                onClick={() => navigate('/shops')}
                style={{
                  height: 46,
                  borderRadius: 14,
                  background: '#ffffff',
                  borderColor: publicTheme.border,
                  color: publicTheme.text,
                  fontWeight: 700,
                  fontSize: 14,
                  paddingInline: 24,
                }}
              >
                {t('service_view_stores_btn', 'Explore Live Stores')}
              </Button>
            </div>

            {/* Quick Metrics Bar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: screens.xs ? 12 : 24,
                paddingTop: 22,
                borderTop: `1px solid ${publicTheme.softBorder}`,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div style={{ fontSize: 20, fontWeight: 800, color: publicTheme.primary }}>
                  40+ Systems
                </div>
                <div style={{ fontSize: 11, color: publicTheme.subtext }}>{t('service_total_erp_modules', 'Complete System Modules')}</div>
              </div>
              <div style={{ width: 1, height: 28, background: publicTheme.softBorder }} />
              <div>
                <div style={{ fontSize: 20, fontWeight: 800, color: publicTheme.accent }}>
                  Telegram TMA
                </div>
                <div style={{ fontSize: 11, color: publicTheme.subtext }}>{t('service_metric_tma', 'Zero-Install Ordering')}</div>
              </div>
              <div style={{ width: 1, height: 28, background: publicTheme.softBorder }} />
              <div>
                <div style={{ fontSize: 20, fontWeight: 800, color: publicTheme.success }}>
                  &lt; 0.8s Push
                </div>
                <div style={{ fontSize: 11, color: publicTheme.subtext }}>{t('service_metric_dispatch', 'Store Group Dispatch')}</div>
              </div>
              <div style={{ width: 1, height: 28, background: publicTheme.softBorder }} />
              <div>
                <div style={{ fontSize: 20, fontWeight: 800, color: '#7c3aed' }}>
                  100% Sync
                </div>
                <div style={{ fontSize: 11, color: publicTheme.subtext }}>{t('service_metric_sync', 'Inventory & Website Sync')}</div>
              </div>
            </div>
          </Col>

          {/* Right Hero Interactive Active Card */}
          <Col xs={24} lg={10}>
            <div
              style={{
                borderRadius: 24,
                background: 'rgba(255, 255, 255, 0.95)',
                border: `1px solid ${publicTheme.border}`,
                padding: screens.xs ? 20 : 26,
                backdropFilter: 'blur(20px)',
                boxShadow: publicTheme.lightShadow,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingBottom: 14,
                  borderBottom: `1px solid ${publicTheme.softBorder}`,
                  marginBottom: 16,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 12,
                      background: 'rgba(37, 99, 235, 0.1)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      border: `1px solid ${publicTheme.softBorder}`,
                    }}
                  >
                    {activeServiceObj.icon}
                  </div>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: publicTheme.text }}>
                      {activeServiceObj.title}
                    </div>
                    <div style={{ fontSize: 11, color: publicTheme.success, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: publicTheme.success }} />
                      {activeServiceObj.badge}
                    </div>
                  </div>
                </div>

                <Tag color="blue" style={{ borderRadius: 999, fontWeight: 700 }}>
                  {t('service_active_module', 'Featured Solution')}
                </Tag>
              </div>

              {/* Terminal Body */}
              <div
                style={{
                  background: 'rgba(240, 244, 255, 0.85)',
                  borderRadius: 16,
                  padding: 16,
                  border: `1px solid ${publicTheme.softBorder}`,
                  fontSize: 12.5,
                  lineHeight: 1.6,
                }}
              >
                <div style={{ fontWeight: 800, color: publicTheme.primary, marginBottom: 6 }}>
                  ⚡ {t('service_solution_pillar', 'Solution Pillar')}: {activeServiceObj.category}
                </div>
                <div style={{ color: publicTheme.text, marginBottom: 8 }}>
                  {activeServiceObj.tagline}
                </div>
                <div style={{ borderTop: `1px dashed ${publicTheme.softBorder}`, margin: '8px 0' }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
                  <span style={{ color: publicTheme.subtext }}>{t('service_key_deliverable', 'Key Feature')}:</span>
                  <strong style={{ color: publicTheme.text }}>{activeServiceObj.capabilities?.[0] || 'Integrated'}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
                  <span style={{ color: publicTheme.subtext }}>{t('service_data_management', 'Data Flow')}:</span>
                  <strong style={{ color: publicTheme.success }}>Realtime Cloud + Offline Sync</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
                  <span style={{ color: publicTheme.subtext }}>{t('status', 'Status')}:</span>
                  <strong style={{ color: publicTheme.primary }}>{t('service_ready_to_deploy', 'Ready to Deploy')}</strong>
                </div>
              </div>

              <div style={{ marginTop: 16 }}>
                <Button
                  block
                  type="primary"
                  onClick={() => handleSelectServiceForForm(activeServiceObj.title)}
                  style={{
                    height: 42,
                    borderRadius: 12,
                    background: publicTheme.primary,
                    fontWeight: 700,
                  }}
                >
                  {t('service_select_and_inquire', 'Select Service & Request Consultation')}
                </Button>
              </div>
            </div>
          </Col>
        </Row>
      </div>

      {/* ======================================================== */}
      {/* 2. ALL MODULES SHOWCASE & FILTER BAR                     */}
      {/* ======================================================== */}
      <div style={{ width: '100%', marginBottom: 36 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: publicTheme.primary }} />
              <span style={{ fontSize: 11, fontWeight: 700, color: publicTheme.primary, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                {t('service_portfolio_label', 'Comprehensive Enterprise Architecture')}
              </span>
            </div>
            <Title level={2} style={{ fontSize: screens.xs ? 22 : 28, fontWeight: 800, color: publicTheme.text, margin: 0 }}>
              {t('service_all_modules_heading', 'All Available Business Software & Supply Modules')}
            </Title>
          </div>

          {/* High-Level Scope Selector */}
          <div style={{ background: '#f1f5f9', padding: 4, borderRadius: 12, display: 'inline-flex', gap: 4, flexWrap: 'wrap' }}>
            <Button
              type={activeTabSection === 'all-modules' ? 'primary' : 'text'}
              onClick={() => {
                setActiveTabSection('all-modules');
                setSelectedGroupFilter('all');
              }}
              style={{ fontWeight: 700, borderRadius: 10 }}
            >
              💻 {t('service_all_modules_tab', 'All System Modules')} ({masterServiceCatalog.length})
            </Button>
            <Button
              type={activeTabSection === 'website-solutions' ? 'primary' : 'text'}
              onClick={() => {
                setActiveTabSection('website-solutions');
                setSelectedGroupFilter('all');
                setSelectedModuleKey('front-end');
              }}
              style={{ fontWeight: 700, borderRadius: 10 }}
            >
              🌐 {t('service_website_solutions_tab', 'Website & E-Menu Solutions')} ({websiteDigitalServices.length})
            </Button>
            <Button
              type={activeTabSection === 'hospitality-supply' ? 'primary' : 'text'}
              onClick={() => {
                setActiveTabSection('hospitality-supply');
                setSelectedGroupFilter('all');
                setSelectedModuleKey(hospitalityServices[0]?.id || 'coffee-wholesale');
              }}
              style={{ fontWeight: 700, borderRadius: 10 }}
            >
              ☕ {t('service_tab_supply', 'Coffee & Bakery Supplies')} ({hospitalityServices.length})
            </Button>
          </div>
        </div>

        {/* Sub-Filters & Search Bar for ERP Modules */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 10,
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 20,
            padding: '12px 16px',
            borderRadius: 16,
            background: '#f8fafc',
            border: `1px solid ${publicTheme.border}`,
          }}
        >
          <Space wrap size={6}>
            {[
              { key: 'all', label: t('all', 'All Modules') },
              { key: 'website', label: `🌐 ${t('service_filter_website', 'Website & TMA')}` },
              { key: 'pos', label: `💳 ${t('service_filter_pos', 'Retail POS')}` },
              { key: 'operations', label: `📦 ${t('service_filter_operations', 'Operations & Inventory')}` },
              { key: 'logistics', label: `🚚 ${t('service_filter_logistics', 'Logistics & Supply Chain')}` },
              { key: 'finance', label: `💰 ${t('service_filter_finance', 'Finance & MEF Rates')}` },
              { key: 'industry', label: `🏥 ${t('service_filter_industry', 'Specialized Industries')}` },
              { key: 'hr', label: `👥 ${t('service_filter_hr', 'HR & Payroll')}` },
              { key: 'hospitality', label: `☕ ${t('service_filter_hospitality', 'Supplies & Roastery')}` },
            ].map((grp) => (
              <Button
                key={grp.key}
                size="small"
                type={selectedGroupFilter === grp.key ? 'primary' : 'default'}
                onClick={() => setSelectedGroupFilter(grp.key)}
                style={{ borderRadius: 8, fontWeight: 600, fontSize: 12 }}
              >
                {grp.label}
              </Button>
            ))}
          </Space>

          <div style={{ minWidth: 260 }}>
            <Input
              placeholder={t('service_search_module_placeholder', 'Search module or service...')}
              prefix={<SearchOutlined style={{ color: publicTheme.subtext }} />}
              value={moduleSearchQuery}
              onChange={(e) => setModuleSearchQuery(e.target.value)}
              allowClear
              size="small"
              style={{ borderRadius: 8 }}
            />
          </div>
        </div>

        {/* Dynamic Service Selector Grid */}
        <Row gutter={[12, 12]} style={{ marginBottom: 24 }}>
          {filteredServices.map((srv) => {
            const isSelected = selectedModuleKey === srv.id;
            return (
              <Col xs={24} sm={12} lg={8} key={srv.id}>
                <div
                  onClick={() => setSelectedModuleKey(srv.id)}
                  style={{
                    background: isSelected ? 'rgba(37, 99, 235, 0.05)' : '#ffffff',
                    border: `2px solid ${isSelected ? publicTheme.primary : publicTheme.border}`,
                    borderRadius: 18,
                    padding: '18px 16px',
                    height: '100%',
                    cursor: 'pointer',
                    boxShadow: isSelected
                      ? '0 10px 24px rgba(47, 111, 237, 0.15)'
                      : '0 4px 12px rgba(0, 0, 0, 0.03)',
                    transition: 'all 0.2s ease',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                      <div
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 12,
                          background: isSelected ? publicTheme.primary : 'rgba(37, 99, 235, 0.08)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {React.cloneElement(srv.icon, {
                          style: {
                            fontSize: 22,
                            color: isSelected ? '#ffffff' : publicTheme.primary,
                          },
                        })}
                      </div>
                      <Tag color={isSelected ? 'blue' : 'default'} style={{ borderRadius: 6, fontWeight: 700 }}>
                        {srv.badge}
                      </Tag>
                    </div>

                    <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: publicTheme.primary, marginBottom: 4 }}>
                      {srv.category}
                    </div>

                    <div style={{ fontSize: 15, fontWeight: 800, color: publicTheme.text, lineHeight: 1.35, marginBottom: 6 }}>
                      {srv.title}
                    </div>

                    <div style={{ fontSize: 12, color: publicTheme.subtext, lineHeight: 1.5 }}>
                      {srv.tagline}
                    </div>
                  </div>

                  <div style={{ marginTop: 14, paddingTop: 10, borderTop: `1px solid ${publicTheme.softBorder}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: isSelected ? publicTheme.primary : publicTheme.subtext }}>
                      {isSelected ? t('service_currently_selected', 'Currently Selected ✓') : t('service_click_details', 'Click for details')}
                    </span>
                    <ArrowRightOutlined style={{ fontSize: 12, color: isSelected ? publicTheme.primary : publicTheme.subtext }} />
                  </div>
                </div>
              </Col>
            );
          })}
        </Row>

        {/* Selected Service Detail Showcase */}
        <div
          style={{
            width: '100%',
            background: publicTheme.cardBackground,
            borderRadius: 24,
            border: `1px solid ${publicTheme.border}`,
            padding: screens.xs ? 20 : screens.md ? 32 : 36,
            backdropFilter: 'blur(20px)',
            boxShadow: publicTheme.shadow,
          }}
        >
          {/* Header of Detail Card */}
          <div
            style={{
              display: 'flex',
              flexDirection: screens.xs ? 'column' : 'row',
              justifyContent: 'space-between',
              alignItems: screens.xs ? 'flex-start' : 'center',
              gap: 16,
              paddingBottom: 20,
              borderBottom: `1px solid ${publicTheme.softBorder}`,
              marginBottom: 24,
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                <Tag color="blue" style={{ borderRadius: 999, fontWeight: 700 }}>
                  {activeServiceObj.category}
                </Tag>
                <span style={{ fontSize: 12, color: publicTheme.subtext, fontWeight: 600 }}>
                  • {activeServiceObj.badge}
                </span>
                {activeServiceObj.isWebsiteCore && (
                  <Tag color="green" style={{ borderRadius: 999, fontWeight: 700 }}>
                    ⚡ Single Source Sync
                  </Tag>
                )}
              </div>
              <Title level={3} style={{ color: publicTheme.text, margin: 0, fontWeight: 800 }}>
                {activeServiceObj.title}
              </Title>
              <Text style={{ color: publicTheme.subtext, fontSize: 14 }}>
                {activeServiceObj.tagline}
              </Text>
            </div>

            <Button
              type="primary"
              size="large"
              icon={<SendOutlined />}
              onClick={() => handleSelectServiceForForm(activeServiceObj.title)}
              style={{
                borderRadius: 14,
                background: publicTheme.primary,
                borderColor: publicTheme.primary,
                fontWeight: 700,
                boxShadow: '0 8px 20px rgba(47, 111, 237, 0.24)',
              }}
            >
              {activeServiceObj.cta} →
            </Button>
          </div>

          <Row gutter={[36, 24]}>
            {/* Left Column: Description, Capabilities, and Included Menus & Submodules */}
            <Col xs={24} lg={15}>
              <Paragraph style={{ color: publicTheme.text, fontSize: 14.5, lineHeight: 1.7, marginBottom: 20 }}>
                {activeServiceObj.description}
              </Paragraph>

              {/* Key Capabilities & Deliverables */}
              <div style={{ marginBottom: 24 }}>
                <Text
                  strong
                  style={{
                    display: 'block',
                    fontSize: 12,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: publicTheme.primary,
                    marginBottom: 12,
                  }}
                >
                  {t('service_scope_deliverables_label', 'Key Capabilities & Business Deliverables:')}
                </Text>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {(activeServiceObj.capabilities || []).map((item, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 10,
                        fontSize: 13.5,
                        color: publicTheme.text,
                      }}
                    >
                      <CheckCircleFilled style={{ color: publicTheme.primary, marginTop: 3, flexShrink: 0 }} />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* SYSTEM MENUS & NAVIGATION FEATURE BREAKDOWN */}
              {activeServiceObj.menus && activeServiceObj.menus.length > 0 && (
                <div style={{ marginTop: 24, paddingTop: 20, borderTop: `1px solid ${publicTheme.softBorder}` }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                    <Text
                      strong
                      style={{
                        fontSize: 12,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: publicTheme.primary,
                      }}
                    >
                      📋 {t('service_menus_included_heading', 'Included System Menus & Feature Screens:')}
                    </Text>
                    <Tag color="cyan" style={{ borderRadius: 6, fontWeight: 700 }}>
                      {activeServiceObj.menus.length} Menus
                    </Tag>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {activeServiceObj.menus.map((item, idx) => {
                      const hasChildren = Array.isArray(item.children) && item.children.length > 0;
                      return (
                        <div
                          key={item.key || idx}
                          style={{
                            background: '#f8fafc',
                            border: `1px solid ${publicTheme.softBorder}`,
                            borderRadius: 14,
                            padding: '12px 16px',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: hasChildren ? 8 : 4 }}>
                            <strong style={{ fontSize: 13.5, color: publicTheme.text }}>
                              {item.label}
                            </strong>
                            <Tag color="default" style={{ fontSize: 11, borderRadius: 4, margin: 0 }}>
                              {item.key}
                            </Tag>
                          </div>
                          {item.description && (
                            <div style={{ fontSize: 12, color: publicTheme.subtext, marginBottom: hasChildren ? 8 : 0 }}>
                              {item.description}
                            </div>
                          )}

                          {hasChildren && (
                            <div style={{ display: 'grid', gridTemplateColumns: screens.xs ? '1fr' : 'repeat(2, 1fr)', gap: 8, marginTop: 8 }}>
                              {item.children.map((child) => (
                                <div
                                  key={child.key}
                                  style={{
                                    background: '#ffffff',
                                    border: `1px solid ${publicTheme.softBorder}`,
                                    borderRadius: 10,
                                    padding: '8px 12px',
                                  }}
                                >
                                  <div style={{ fontSize: 12.5, fontWeight: 700, color: publicTheme.primary }}>
                                    • {child.label}
                                  </div>
                                  <div style={{ fontSize: 11, color: publicTheme.subtext, marginTop: 2 }}>
                                    {child.description}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* OPERATIONAL SUBMODULES & FEATURE EXTENSIONS */}
              {activeServiceObj.submodules && activeServiceObj.submodules.length > 0 && (
                <div style={{ marginTop: 24, paddingTop: 20, borderTop: `1px solid ${publicTheme.softBorder}` }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                    <Text
                      strong
                      style={{
                        fontSize: 12,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: publicTheme.accent,
                      }}
                    >
                      ⚙️ {t('service_submodules_heading', 'Configurable Submodules & Enterprise Extensions:')}
                    </Text>
                    <Tag color="orange" style={{ borderRadius: 6, fontWeight: 700 }}>
                      {activeServiceObj.submodules.length} Extensions
                    </Tag>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: screens.xs ? '1fr' : 'repeat(2, 1fr)', gap: 10 }}>
                    {activeServiceObj.submodules.map((sub) => (
                      <div
                        key={sub.key}
                        style={{
                          background: 'rgba(255, 122, 61, 0.04)',
                          border: '1px solid rgba(255, 122, 61, 0.2)',
                          borderRadius: 12,
                          padding: '10px 14px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                          <span style={{ fontSize: 12.5, fontWeight: 700, color: publicTheme.text }}>
                            {sub.label}
                          </span>
                          <Tag color="green" style={{ borderRadius: 4, fontSize: 10, margin: 0 }}>
                            ACTIVE
                          </Tag>
                        </div>
                        <div style={{ fontSize: 11.5, color: publicTheme.subtext }}>
                          {sub.description}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Col>

            {/* Right Column: Key Highlights & Quick Consultation Action Card */}
            <Col xs={24} lg={9}>
              <div
                style={{
                  background: publicTheme.cardMuted,
                  borderRadius: 20,
                  border: `1px solid ${publicTheme.softBorder}`,
                  padding: 22,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 20,
                }}
              >
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, textTransform: 'uppercase', color: publicTheme.primary, marginBottom: 8 }}>
                    {t('service_key_highlight_label', 'Architecture & SLA Guarantee')}
                  </div>
                  <div style={{ fontSize: 13.5, color: publicTheme.text, lineHeight: 1.6, fontWeight: 600 }}>
                    "{activeServiceObj.highlight}"
                  </div>
                </div>

                {/* Single Source Sync Guarantee */}
                <div
                  style={{
                    background: '#ffffff',
                    borderRadius: 14,
                    padding: 14,
                    border: `1px solid ${publicTheme.softBorder}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <SyncOutlined spin style={{ color: publicTheme.success }} />
                    <span style={{ fontSize: 12, fontWeight: 800, color: publicTheme.text }}>
                      {t('service_sync_badge_title', 'Single Source of Truth')}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: publicTheme.subtext, lineHeight: 1.5 }}>
                    {t(
                      'service_sync_badge_desc',
                      'Strict data synchronization across all channels: Admin ERP, Website Storefront, Telegram Mini App (TMA), and POS terminals remain 100% unified.'
                    )}
                  </div>
                </div>

                {/* Consultation Card */}
                <div
                  style={{
                    background: '#ffffff',
                    borderRadius: 14,
                    padding: 16,
                    border: `1px solid ${publicTheme.softBorder}`,
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 700, color: publicTheme.text, marginBottom: 4 }}>
                    {t('service_need_consultation_box', 'Ready to deploy this module?')}
                  </div>
                  <div style={{ fontSize: 12, color: publicTheme.subtext, marginBottom: 14 }}>
                    {t('service_consultation_box_desc', 'Our technical specialists will architect your database schema, branch permissions, and staff training.')}
                  </div>
                  <Space direction="vertical" style={{ width: '100%' }}>
                    <Button
                      block
                      type="primary"
                      icon={<SendOutlined />}
                      onClick={() => handleSelectServiceForForm(activeServiceObj.title)}
                      style={{ fontWeight: 700, borderRadius: 10 }}
                    >
                      {t('service_add_to_proposal_btn', '+ Add to Consultation Package')}
                    </Button>
                    <Button
                      block
                      type="default"
                      icon={<PhoneOutlined />}
                      onClick={() => {
                        const msg = `Hello! I would like to consult on the *${activeServiceObj.title}* module for our business.`;
                        window.open(buildTelegramUrl(msg), '_blank');
                      }}
                      style={{ fontWeight: 700, borderRadius: 10, borderColor: '#0284c7', color: '#0284c7' }}
                    >
                      {t('service_direct_tg_btn', 'Direct Telegram to Owner')}
                    </Button>
                  </Space>
                </div>
              </div>
            </Col>
          </Row>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 3. INQUIRY PROPOSAL FORM SECTION (Multi-Select)          */}
      {/* ======================================================== */}
      <div
        id="inquiry-form-section"
        style={{
          width: '100%',
          background: publicTheme.cardBackground,
          borderRadius: 24,
          border: `1px solid ${publicTheme.border}`,
          padding: screens.xs ? 20 : screens.md ? 32 : 40,
          backdropFilter: 'blur(20px)',
          boxShadow: publicTheme.shadow,
          marginBottom: 36,
        }}
      >
        <div style={{ marginBottom: 24 }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '5px 14px',
              borderRadius: 999,
              background: 'rgba(255, 122, 61, 0.1)',
              marginBottom: 10,
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: publicTheme.accent }} />
            <span style={{ fontSize: 11, fontWeight: 700, color: publicTheme.accent, textTransform: 'uppercase' }}>
              {t('service_partnership_badge', 'Start Partnership')}
            </span>
          </div>
          <Title level={2} style={{ fontSize: screens.xs ? 22 : 30, fontWeight: 800, color: publicTheme.text, margin: 0 }}>
            {t('service_proposal_heading', 'Request a Consultation & Service Proposal')}
          </Title>
          <Paragraph style={{ color: publicTheme.subtext, fontSize: 14, marginTop: 6, margin: 0 }}>
            {t('service_proposal_subheading', 'Tell us about your brand, store branches, or software requirements. Our team will follow up promptly.')}
          </Paragraph>
        </div>

        {submitted ? (
          <div
            style={{
              background: 'linear-gradient(135deg, rgba(34, 197, 94, 0.08) 0%, rgba(2, 132, 199, 0.06) 100%)',
              border: '1px solid rgba(34, 197, 94, 0.3)',
              borderRadius: 20,
              padding: screens.xs ? 24 : 36,
              textAlign: 'center',
            }}
          >
            <CheckCircleFilled style={{ color: publicTheme.success, fontSize: 48, marginBottom: 14 }} />
            <Title level={3} style={{ color: publicTheme.text, margin: 0, fontWeight: 800 }}>
              {t('service_inquiry_received_title', 'Inquiry Successfully Submitted!')}
            </Title>
            <Paragraph style={{ color: publicTheme.subtext, fontSize: 14, margin: '10px auto 20px', maxWidth: 600 }}>
              {t(
                'service_inquiry_received_desc',
                'Your service consultation has been safely stored in our system and forwarded directly to the business owner on Telegram.'
              )}
            </Paragraph>

            {/* Summary of Selected Services */}
            <div
              style={{
                background: '#ffffff',
                border: `1px solid ${publicTheme.softBorder}`,
                borderRadius: 14,
                padding: '14px 18px',
                maxWidth: 600,
                margin: '0 auto 24px',
                textAlign: 'left',
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 700, color: publicTheme.text, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>📋 {t('service_selected_modules_summary', 'Requested Modules & Services:')}</span>
                <Tag color="blue" style={{ borderRadius: 6, fontWeight: 700 }}>{selectedServices.length} {t('items', 'Items')}</Tag>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                {selectedServices.map((srv) => (
                  <Tag key={srv} color="blue" style={{ borderRadius: 6, fontWeight: 600, padding: '2px 8px' }}>
                    ✓ {srv}
                  </Tag>
                ))}
              </div>
              <Divider style={{ margin: '10px 0' }} />
              <div style={{ fontSize: 12, color: publicTheme.subtext, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                <span>Owner Telegram: <strong style={{ color: '#0284c7' }}>{ownerTelegram}</strong></span>
                <span>Owner Phone: <strong style={{ color: publicTheme.text }}>{ownerPhone}</strong></span>
              </div>
            </div>

            <Space wrap size={12} style={{ justifyContent: 'center' }}>
              {lastTelegramLink && (
                <Button
                  type="primary"
                  icon={<SendOutlined />}
                  size="large"
                  onClick={() => window.open(lastTelegramLink, '_blank')}
                  style={{
                    borderRadius: 12,
                    background: '#0284c7',
                    borderColor: '#0284c7',
                    fontWeight: 700,
                    boxShadow: '0 6px 18px rgba(2, 132, 199, 0.3)',
                  }}
                >
                  {t('open_tg_now_btn', 'Open Telegram Chat with Owner')}
                </Button>
              )}

              <Button
                type="default"
                icon={<PhoneOutlined />}
                size="large"
                onClick={() => {
                  window.location.href = `tel:${ownerPhone.replace(/[^0-9+]/g, '')}`;
                }}
                style={{
                  borderRadius: 12,
                  fontWeight: 700,
                }}
              >
                {t('call_owner_btn', 'Call Owner')} ({ownerPhone})
              </Button>

              <Button
                type="text"
                onClick={() => setSubmitted(false)}
                style={{
                  borderRadius: 12,
                  fontWeight: 600,
                  color: publicTheme.subtext,
                }}
              >
                {t('service_submit_another_btn', 'Submit Another Request')}
              </Button>
            </Space>
          </div>
        ) : (
          <Row gutter={[36, 28]}>
            <Col xs={24} lg={15}>
              {/* OWNER TELEGRAM NOTIFICATION NOTICE BAR */}
              <div
                style={{
                  background: 'linear-gradient(135deg, rgba(2, 132, 199, 0.08) 0%, rgba(37, 99, 235, 0.04) 100%)',
                  border: '1px solid rgba(2, 132, 199, 0.22)',
                  borderRadius: 16,
                  padding: '14px 18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                  marginBottom: 16,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 10,
                      background: '#0284c7',
                      color: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 16,
                      flexShrink: 0,
                    }}
                  >
                    <SendOutlined />
                  </div>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: publicTheme.text }}>
                      {t('service_owner_telegram_headline', 'Telegram Owner Direct Channel')}
                    </div>
                    <div style={{ fontSize: 12, color: publicTheme.subtext }}>
                      Telegram: <strong style={{ color: '#0284c7' }}>{ownerTelegram}</strong> • Phone: <strong>{ownerPhone}</strong>
                    </div>
                  </div>
                </div>

                <Button
                  type="default"
                  size="small"
                  icon={<SendOutlined style={{ color: '#0284c7' }} />}
                  onClick={() => {
                    const msg = `Hello! I would like to consult with the Owner on Aura B2B Services (${selectedServices.length} modules selected):\n${selectedServices.map(s => `• ${s}`).join('\n')}`;
                    window.open(buildTelegramUrl(msg), '_blank');
                  }}
                  style={{
                    borderRadius: 8,
                    borderColor: '#0284c7',
                    color: '#0284c7',
                    fontWeight: 700,
                    fontSize: 12,
                  }}
                >
                  {t('service_direct_tg_btn', 'Direct Message')}
                </Button>
              </div>

              <form onSubmit={handleSubmitInquiry} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* MULTI-SELECT SERVICES & SYSTEM MODULES */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
                    <label style={{ fontSize: 12, fontWeight: 700, color: publicTheme.text }}>
                      {t('service_form_service_label_multi', 'Select Required Services & System Modules (Multi-Select) *')}
                      <Tag color="blue" style={{ marginLeft: 8, borderRadius: 6, fontWeight: 700 }}>
                        {selectedServices.length} {t('selected', 'Selected')}
                      </Tag>
                    </label>

                    <Space wrap size={6}>
                      <Button
                        size="small"
                        type="dashed"
                        onClick={handleSelectAllCore}
                        style={{ fontSize: 11, borderRadius: 6 }}
                      >
                        {t('service_select_all_core', '+ Website & Core ERP')}
                      </Button>
                      <Button
                        size="small"
                        type="dashed"
                        onClick={handleSelectFnBSuite}
                        style={{ fontSize: 11, borderRadius: 6 }}
                      >
                        + F&B / Cafe Suite
                      </Button>
                      <Button
                        size="small"
                        type="dashed"
                        onClick={handleSelectEnterpriseFull}
                        style={{ fontSize: 11, borderRadius: 6 }}
                      >
                        + Enterprise Full Pack
                      </Button>
                      {selectedServices.length > 0 && (
                        <Button
                          size="small"
                          type="text"
                          danger
                          onClick={handleClearAllServices}
                          style={{ fontSize: 11 }}
                        >
                          {t('service_clear_all', 'Clear All')}
                        </Button>
                      )}
                    </Space>
                  </div>

                  <Select
                    mode="multiple"
                    allowClear
                    style={{ width: '100%' }}
                    placeholder={t('service_select_placeholder', 'Search and select multiple modules or services...')}
                    value={selectedServices}
                    onChange={setSelectedServices}
                    maxTagCount="responsive"
                    size="large"
                  >
                    <Select.OptGroup label="🌐 Website, E-commerce & Storefront Systems">
                      {websiteDigitalServices.map((w) => (
                        <Select.Option key={w.title} value={w.title}>
                          {w.title} ({w.category})
                        </Select.Option>
                      ))}
                    </Select.OptGroup>

                    <Select.OptGroup label="⚡ Retail POS, Commerce & Operations">
                      <Select.Option value="Point of Sale (POS) System">Point of Sale (POS) System</Select.Option>
                      <Select.Option value="Inventory System">Inventory System (Multi-Warehouse)</Select.Option>
                      <Select.Option value="Purchases System">Purchases System (Procurement)</Select.Option>
                      <Select.Option value="Sales System">Sales System (Orders & Invoicing)</Select.Option>
                      <Select.Option value="Store Sales System">Store Sales & Wholesale Distribution</Select.Option>
                      <Select.Option value="Asset Management System">Asset Management System</Select.Option>
                      <Select.Option value="Repairs & RMA System">Repairs & Workshop RMA System</Select.Option>
                    </Select.OptGroup>

                    <Select.OptGroup label="🚚 Logistics, Freight & Manufacturing">
                      <Select.Option value="Concretes System">Ready-Mix Concrete Dispatch System</Select.Option>
                      <Select.Option value="Truckings System">Truckings & Fleet Haulage System</Select.Option>
                      <Select.Option value="Clearances System">Customs Clearance & Brokerage System</Select.Option>
                      <Select.Option value="Projects System">Engineering Projects & Timesheets</Select.Option>
                      <Select.Option value="Work Order System">Manufacturing Work Orders & BOM</Select.Option>
                    </Select.OptGroup>

                    <Select.OptGroup label="💰 Finance, Banking & MEF Exchange">
                      <Select.Option value="Accounting System">Accounting System (General Ledger & P&L)</Select.Option>
                      <Select.Option value="MEF Currency Exchange System">MEF Realtime Currency Exchange System</Select.Option>
                      <Select.Option value="Loans System">Microfinance Loans & Amortization</Select.Option>
                      <Select.Option value="Pawns System">Collateral Pawn Vault System</Select.Option>
                      <Select.Option value="Savings System">Savings & Deposit Accounts</Select.Option>
                      <Select.Option value="Installments System">Installments & Consumer Credit</Select.Option>
                      <Select.Option value="Tax Declarations System">Tax Declarations & VAT Compliance</Select.Option>
                    </Select.OptGroup>

                    <Select.OptGroup label="🏥 Specialized Industry Solutions">
                      <Select.Option value="Clinic System">Clinic & Healthcare Hospital System</Select.Option>
                      <Select.Option value="Schools System">Schools & Academy LMS System</Select.Option>
                      <Select.Option value="Rooms System">Hotel & Room Reservation System</Select.Option>
                      <Select.Option value="Gym System">Fitness Club & Gym Membership System</Select.Option>
                      <Select.Option value="Tickets System">Transport Ticketing & Seat Booking</Select.Option>
                    </Select.OptGroup>

                    <Select.OptGroup label="👥 Human Capital & Workforce">
                      <Select.Option value="Human Resources System">Human Resources System</Select.Option>
                      <Select.Option value="Time Attendance System">Biometric Time & Attendance System</Select.Option>
                      <Select.Option value="Payroll System">Multi-Tier Payroll & Payslips</Select.Option>
                      <Select.Option value="Commission System">Sales Commission & Agent Tiers</Select.Option>
                    </Select.OptGroup>

                    <Select.OptGroup label="☕ Coffee Roasting & Artisan Bakery Supply">
                      {hospitalityServices.map((h) => (
                        <Select.Option key={h.title} value={h.title}>
                          {h.title}
                        </Select.Option>
                      ))}
                    </Select.OptGroup>
                  </Select>
                </div>

                <Row gutter={12}>
                  <Col xs={24} sm={12}>
                    <label style={{ fontSize: 12, fontWeight: 700, color: publicTheme.text, display: 'block', marginBottom: 4 }}>
                      {t('service_form_business_name', 'Business or Brand Name')}
                    </label>
                    <Input
                      placeholder="e.g. Aura Roastery, Bayon Logistics"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      size="large"
                      style={{ borderRadius: 10 }}
                    />
                  </Col>
                  <Col xs={24} sm={12}>
                    <label style={{ fontSize: 12, fontWeight: 700, color: publicTheme.text, display: 'block', marginBottom: 4 }}>
                      {t('service_form_contact_name', 'Contact Person Name *')}
                    </label>
                    <Input
                      placeholder="Your full name"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      size="large"
                      required
                      style={{ borderRadius: 10 }}
                    />
                  </Col>
                </Row>

                <Row gutter={12}>
                  <Col xs={24} sm={12}>
                    <label style={{ fontSize: 12, fontWeight: 700, color: publicTheme.text, display: 'block', marginBottom: 4 }}>
                      {t('service_form_phone', 'Phone Number / Telegram *')}
                    </label>
                    <Input
                      placeholder="+855 12 345 678 or @username"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      size="large"
                      required
                      style={{ borderRadius: 10 }}
                    />
                  </Col>
                  <Col xs={24} sm={12}>
                    <label style={{ fontSize: 12, fontWeight: 700, color: publicTheme.text, display: 'block', marginBottom: 4 }}>
                      {t('service_form_email', 'Email Address (Optional)')}
                    </label>
                    <Input
                      type="email"
                      placeholder="you@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      size="large"
                      style={{ borderRadius: 10 }}
                    />
                  </Col>
                </Row>

                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: publicTheme.text, display: 'block', marginBottom: 4 }}>
                    {t('service_form_branches', 'Current or Projected Outlets / Branches')}
                  </label>
                  <Select
                    value={branchCount}
                    onChange={setBranchCount}
                    size="large"
                    style={{ width: '100%', borderRadius: 10 }}
                    options={[
                      { value: '1 Branch', label: '1 Branch / Single Location' },
                      { value: '2 - 5 Branches', label: '2 - 5 Branches (Growing Chain)' },
                      { value: '6 - 15 Branches', label: '6 - 15 Branches (Multi-Branch Network)' },
                      { value: '15+ Branches', label: '15+ Branches (Large Enterprise)' },
                    ]}
                  />
                </div>

                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: publicTheme.text, display: 'block', marginBottom: 4 }}>
                    {t('service_form_notes', 'Specific Objectives & Timeline (Optional)')}
                  </label>
                  <Input.TextArea
                    rows={3}
                    placeholder="Describe your current software setup, daily transaction volume, target go-live date, or specific integration requirements..."
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    style={{ borderRadius: 10 }}
                  />
                </div>

                <Button
                  type="primary"
                  htmlType="submit"
                  size="large"
                  loading={submitting}
                  icon={<SendOutlined />}
                  style={{
                    height: 48,
                    borderRadius: 14,
                    background: publicTheme.primary,
                    borderColor: publicTheme.primary,
                    fontWeight: 700,
                    fontSize: 15,
                    boxShadow: '0 8px 24px rgba(47, 111, 237, 0.3)',
                    marginTop: 6,
                  }}
                >
                  {t('service_form_submit_btn', 'Submit & Send to Owner Telegram')} ({selectedServices.length} {t('selected', 'Modules')})
                </Button>
              </form>
            </Col>

            {/* Right Column: Why Partner With Aura */}
            <Col xs={24} lg={9}>
              <div
                style={{
                  background: '#f8fafc',
                  border: `1px solid ${publicTheme.softBorder}`,
                  borderRadius: 20,
                  padding: screens.xs ? 20 : 24,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 16,
                }}
              >
                <div style={{ fontSize: 14, fontWeight: 800, color: publicTheme.text }}>
                  💎 {t('service_why_aura_title', 'Why Enterprise Leaders Partner with Aura')}
                </div>

                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <SafetyCertificateFilled style={{ fontSize: 18, color: publicTheme.primary, marginTop: 2 }} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: publicTheme.text }}>
                      Single Source of Truth
                    </div>
                    <div style={{ fontSize: 12, color: publicTheme.subtext, lineHeight: 1.5 }}>
                      Products and prices configured in Admin Inventory sync seamlessly with Website, E-Menu, TMA, and POS.
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <RocketOutlined style={{ fontSize: 18, color: '#0284c7', marginTop: 2 }} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: publicTheme.text }}>
                      Sub-Second Telegram Push
                    </div>
                    <div style={{ fontSize: 12, color: publicTheme.subtext, lineHeight: 1.5 }}>
                      Orders placed via E-Menu or TMA are dispatched to your kitchen channel in less than 800 milliseconds.
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <CreditCardOutlined style={{ fontSize: 18, color: publicTheme.success, marginTop: 2 }} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: publicTheme.text }}>
                      Bakong KHQR & MEF Realtime
                    </div>
                    <div style={{ fontSize: 12, color: publicTheme.subtext, lineHeight: 1.5 }}>
                      Seamless online and in-store mobile banking payments using Cambodia official MEF exchange rates.
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <ClockCircleOutlined style={{ fontSize: 18, color: publicTheme.accent, marginTop: 2 }} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: publicTheme.text }}>
                      24/7 Priority Support SLA
                    </div>
                    <div style={{ fontSize: 12, color: publicTheme.subtext, lineHeight: 1.5 }}>
                      Dedicated account managers and on-call engineers ensuring 99.98% business continuity.
                    </div>
                  </div>
                </div>
              </div>
            </Col>
          </Row>
        )}
      </div>

      {/* ======================================================== */}
      {/* 4. FAQS SECTION                                          */}
      {/* ======================================================== */}
      <div
        style={{
          width: '100%',
          background: publicTheme.cardBackground,
          borderRadius: 24,
          border: `1px solid ${publicTheme.border}`,
          padding: screens.xs ? 20 : screens.md ? 32 : 40,
          backdropFilter: 'blur(20px)',
          boxShadow: publicTheme.shadow,
        }}
      >
        <div style={{ marginBottom: 24, textAlign: 'center' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '4px 12px',
              borderRadius: 999,
              background: 'rgba(37, 99, 235, 0.08)',
              marginBottom: 8,
            }}
          >
            <span style={{ fontSize: 11, fontWeight: 700, color: publicTheme.primary, textTransform: 'uppercase' }}>
              {t('service_faq_badge', 'Clear Answers')}
            </span>
          </div>
          <Title level={2} style={{ fontSize: screens.xs ? 22 : 28, fontWeight: 800, color: publicTheme.text, margin: 0 }}>
            {t('service_faq_heading', 'Frequently Asked Questions')}
          </Title>
        </div>

        <Collapse
          bordered={false}
          defaultActiveKey={['1', '2', '5']}
          items={faqList}
          style={{ background: 'transparent' }}
        />
      </div>

    </div>
  );
}
