import React, { useState, useEffect } from 'react';
import {
  Modal,
  Button,
  Spin,
  Row,
  Col,
  Typography,
  Table,
  Tag,
  Divider,
  Space,
  message,
  Popconfirm,
} from 'antd';
import {
  PrinterOutlined,
  CheckCircleOutlined,
  ArrowRightOutlined,
  ShoppingCartOutlined,
  EditOutlined,
  FileTextOutlined,
  FileDoneOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import dayjs from 'dayjs';
import { formatCurrency } from '../../../utils/uiTheme';
import { useAdminTheme } from '../../../hooks/useAdminTheme';
import { useAdminModules } from '../../../contexts/AdminModulesContext';
import { useTranslation } from '../../../contexts/LanguageContext';

const { Title, Text } = Typography;

export default function QuoteDetailModal({ quoteId, isOpen, onClose, onConverted }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const adminTheme = useAdminTheme();
  const isDark = adminTheme?.isDark;
  const { isSubmoduleOpen } = useAdminModules();
  const saleOrderEnabled = isSubmoduleOpen ? isSubmoduleOpen('sale_order') !== false : true;

  const [loading, setLoading] = useState(false);
  const [quote, setQuote] = useState(null);
  const [convertingSo, setConvertingSo] = useState(false);
  const [convertingSale, setConvertingSale] = useState(false);

  useEffect(() => {
    if (quoteId && isOpen) {
      fetchQuoteDetails(quoteId);
    }
  }, [quoteId, isOpen]);

  const fetchQuoteDetails = async (id) => {
    setLoading(true);
    try {
      const res = await axios.get(`/api/admin/quotes/${id}`);
      if ((res.data?.status || res.data?.success) && res.data?.data) {
        setQuote(res.data.data);
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to load quotation details');
    } finally {
      setLoading(false);
    }
  };

  const handleConvertToSaleOrder = async () => {
    if (!quote) return;
    setConvertingSo(true);
    try {
      const res = await axios.post(`/api/admin/quotes/${quote.id}/convert-to-sale-order`);
      if (res.data?.status || res.data?.success) {
        message.success(res.data.message || 'Quotation converted to Sale Order!');
        if (onConverted) onConverted('sale_order', res.data.data);
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to convert quotation to Sale Order');
    } finally {
      setConvertingSo(false);
    }
  };

  const handleConvertToSale = async () => {
    if (!quote) return;
    setConvertingSale(true);
    try {
      const res = await axios.post(`/api/admin/quotes/${quote.id}/convert-to-sale`);
      if (res.data?.status || res.data?.success) {
        message.success(res.data.message || 'Quotation converted to Sale Invoice and stock deducted!');
        if (onConverted) onConverted('sale', res.data.data);
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to convert quotation to Sale Invoice');
    } finally {
      setConvertingSale(false);
    }
  };

  if (!isOpen) return null;

  const statusColor =
    quote?.status === 'completed'
      ? 'green'
      : quote?.status === 'sent'
      ? 'blue'
      : 'orange';

  const itemColumns = [
    {
      title: '#',
      render: (_, __, idx) => idx + 1,
      width: 45,
      align: 'center',
    },
    {
      title: t('product_description', 'Product (Code - Name)'),
      key: 'product',
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 600, color: isDark ? '#f8fafc' : '#1e293b' }}>
            {r.product_name}
          </div>
          <div style={{ fontSize: 12, color: isDark ? '#94a3b8' : '#64748b' }}>
            <span>{r.product_code}</span>
            {r.product_unit_code && (
              <Tag color="blue" style={{ marginLeft: 6 }}>
                {r.product_unit_code}
              </Tag>
            )}
          </div>
          {r.comment && (
            <div style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic' }}>
              {r.comment}
            </div>
          )}
        </div>
      ),
    },
    {
      title: t('unit_price', 'Unit Price'),
      dataIndex: 'real_unit_price',
      key: 'real_unit_price',
      width: 110,
      align: 'right',
      render: (val, r) => formatCurrency(val || r.unit_price || r.net_unit_price),
    },
    {
      title: t('quantity', 'Qty'),
      dataIndex: 'quantity',
      key: 'quantity',
      width: 80,
      align: 'center',
      render: (val) => <Text strong>{parseFloat(val || 0).toLocaleString()}</Text>,
    },
    {
      title: t('discount', 'Discount'),
      dataIndex: 'item_discount',
      key: 'item_discount',
      width: 95,
      align: 'right',
      render: (val) =>
        parseFloat(val || 0) > 0 ? (
          <span style={{ color: '#ef4444' }}>-{formatCurrency(val)}</span>
        ) : (
          '—'
        ),
    },
    {
      title: t('tax', 'Tax'),
      dataIndex: 'item_tax',
      key: 'item_tax',
      width: 85,
      align: 'right',
      render: (val) =>
        parseFloat(val || 0) > 0 ? (
          <span style={{ color: '#3b82f6' }}>+{formatCurrency(val)}</span>
        ) : (
          '—'
        ),
    },
    {
      title: t('subtotal', 'Subtotal'),
      dataIndex: 'subtotal',
      key: 'subtotal',
      width: 120,
      align: 'right',
      render: (val) => <Text strong>{formatCurrency(val || 0)}</Text>,
    },
  ];

  const footerButtons = [
    <Button key="close" onClick={onClose}>
      {t('close', 'Close')}
    </Button>,
    <Button key="print" icon={<PrinterOutlined />} onClick={() => window.print()}>
      {t('print', 'Print')}
    </Button>,
  ];

  if (quote) {
    footerButtons.push(
      <Button
        key="edit"
        icon={<EditOutlined />}
        onClick={() => {
          onClose();
          navigate(`/admins/quotes/edit/${quote.id}`);
        }}
      >
        {t('edit_quote', 'Edit Quote')}
      </Button>
    );

    if (saleOrderEnabled) {
      footerButtons.push(
        <Popconfirm
          key="convert-so"
          title="Convert Quotation to Sale Order?"
          description="Creates a Sale Order from this quote (no stock deduction yet) and marks the quote as Completed."
          okText="Convert to Sale Order"
          cancelText="Cancel"
          onConfirm={handleConvertToSaleOrder}
        >
          <Button
            type="default"
            icon={<ShoppingCartOutlined />}
            loading={convertingSo}
            style={{ borderColor: '#0284c7', color: '#0284c7', fontWeight: 600 }}
          >
            {t('create_sale_order', 'Convert → Sale Order')}
          </Button>
        </Popconfirm>
      );
    }

    footerButtons.push(
      <Popconfirm
        key="convert-sale"
        title="Convert Quotation directly to Final Sale Invoice?"
        description="Creates a Completed Sale Invoice, immediately deducts stock from the warehouse, and marks this quote as Completed."
        okText="Create Sale & Deduct Stock"
        cancelText="Cancel"
        onConfirm={handleConvertToSale}
      >
        <Button
          type="primary"
          icon={<FileDoneOutlined />}
          loading={convertingSale}
          style={{ background: '#10b981', borderColor: '#10b981', fontWeight: 600 }}
        >
          {t('create_sale_invoice', 'Convert → Sale Invoice')}
        </Button>
      </Popconfirm>
    );
  }

  return (
    <Modal
      open={isOpen}
      onCancel={onClose}
      width={940}
      title={
        <Space>
          <FileTextOutlined style={{ color: '#2563eb' }} />
          <span>
            {t('quote_details', 'Quotation Details')} {quote?.reference_no ? `— ${quote.reference_no}` : ''}
          </span>
          {quote?.status && <Tag color={statusColor}>{String(quote.status).toUpperCase()}</Tag>}
        </Space>
      }
      footer={footerButtons}
      destroyOnClose
    >
      {loading ? (
        <div style={{ textAlign: 'center', padding: '56px 0' }}>
          <Spin size="large" tip="Loading quotation..." />
        </div>
      ) : quote ? (
        <div
          id="printable-quote-document"
          style={{
            background: isDark ? '#0f172a' : '#ffffff',
            padding: 16,
            borderRadius: 10,
            border: isDark ? '1px solid #334155' : '1px solid #e2e8f0',
          }}
        >
          {/* AURA_v1 Bilingual Header */}
          <div style={{ textAlign: 'center', marginBottom: 16 }}>
            <Title level={4} style={{ margin: 0, color: isDark ? '#f8fafc' : '#1e293b' }}>
              សម្រង់តម្លៃ / QUOTATION
            </Title>
            <Text type="secondary" style={{ fontSize: 12 }}>
              Presales Estimate — Stock is NOT deducted until converted to a Final Sale Invoice
            </Text>
          </div>

          <Row gutter={[16, 12]} style={{ marginBottom: 16 }}>
            <Col xs={24} md={8}>
              <div style={{ padding: 12, borderRadius: 8, background: isDark ? '#1e293b' : '#f8fafc', height: '100%' }}>
                <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase' }}>
                  Biller / Company
                </Text>
                <div style={{ fontWeight: 700, fontSize: 15, marginTop: 2 }}>
                  {quote.billerDetails?.company || quote.biller || 'Aura Supply HQ'}
                </div>
                {quote.billerDetails?.phone && <div style={{ fontSize: 12 }}>Tel: {quote.billerDetails.phone}</div>}
                {quote.billerDetails?.email && <div style={{ fontSize: 12 }}>Email: {quote.billerDetails.email}</div>}
                {quote.billerDetails?.address && (
                  <div style={{ fontSize: 12, color: '#64748b' }}>{quote.billerDetails.address}</div>
                )}
              </div>
            </Col>

            <Col xs={24} md={8}>
              <div style={{ padding: 12, borderRadius: 8, background: isDark ? '#1e293b' : '#f8fafc', height: '100%' }}>
                <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase' }}>
                  Customer / Client
                </Text>
                <div style={{ fontWeight: 700, fontSize: 15, marginTop: 2 }}>
                  {quote.customerDetails?.company && quote.customerDetails.company !== '-'
                    ? quote.customerDetails.company
                    : quote.customer || 'General Customer'}
                </div>
                {quote.customerDetails?.name && (
                  <div style={{ fontSize: 12 }}>Attn: {quote.customerDetails.name}</div>
                )}
                {quote.customerDetails?.phone && <div style={{ fontSize: 12 }}>Tel: {quote.customerDetails.phone}</div>}
                {quote.customerDetails?.address && (
                  <div style={{ fontSize: 12, color: '#64748b' }}>{quote.customerDetails.address}</div>
                )}
              </div>
            </Col>

            <Col xs={24} md={8}>
              <div style={{ padding: 12, borderRadius: 8, background: isDark ? '#1e293b' : '#f8fafc', height: '100%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Reference No:</Text>
                  <Text strong>{quote.reference_no}</Text>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Quote Date:</Text>
                  <Text>{quote.date ? dayjs(quote.date).format('YYYY-MM-DD HH:mm') : '—'}</Text>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Valid Until:</Text>
                  <Text>{quote.valid_day ? dayjs(quote.valid_day).format('YYYY-MM-DD') : '—'}</Text>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Warehouse:</Text>
                  <Text>{quote.warehouse_name || `WH #${quote.warehouse_id}`}</Text>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Saleman:</Text>
                  <Text>{quote.saleman_name || quote.created_by_name || '—'}</Text>
                </div>
              </div>
            </Col>
          </Row>

          {/* Items Table */}
          <Table
            dataSource={quote.items || []}
            columns={itemColumns}
            rowKey={(r, i) => r.id || i}
            pagination={false}
            size="small"
            bordered
          />

          {/* Totals & Notes */}
          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} md={14}>
              {quote.payment_note && (
                <div style={{ marginBottom: 10 }}>
                  <Text strong style={{ fontSize: 12 }}>Payment Terms / Note:</Text>
                  <div style={{ fontSize: 12, color: isDark ? '#cbd5e1' : '#475569', whiteSpace: 'pre-wrap' }}>
                    {quote.payment_note}
                  </div>
                </div>
              )}
              {quote.note && (
                <div style={{ marginBottom: 10 }}>
                  <Text strong style={{ fontSize: 12 }}>Quotation Note:</Text>
                  <div style={{ fontSize: 12, color: isDark ? '#cbd5e1' : '#475569', whiteSpace: 'pre-wrap' }}>
                    {quote.note}
                  </div>
                </div>
              )}
            </Col>
            <Col xs={24} md={10}>
              <div style={{ padding: 12, borderRadius: 8, background: isDark ? '#1e293b' : '#f8fafc' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <Text type="secondary">Items Subtotal:</Text>
                  <Text>{formatCurrency(quote.total || 0)}</Text>
                </div>
                {Number(quote.total_discount) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <Text type="secondary">Total Discount:</Text>
                    <Text type="danger">-{formatCurrency(quote.total_discount)}</Text>
                  </div>
                )}
                {Number(quote.total_tax) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <Text type="secondary">Total Tax:</Text>
                    <Text>+{formatCurrency(quote.total_tax)}</Text>
                  </div>
                )}
                {Number(quote.shipping) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <Text type="secondary">Shipping:</Text>
                    <Text>+{formatCurrency(quote.shipping)}</Text>
                  </div>
                )}
                <Divider style={{ margin: '8px 0' }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 16 }}>
                  <Text strong>Grand Total:</Text>
                  <Text strong style={{ color: '#2563eb' }}>
                    {formatCurrency(quote.grand_total || 0)}
                  </Text>
                </div>
              </div>
            </Col>
          </Row>

          {/* Signature Footer */}
          <Row gutter={24} style={{ marginTop: 28, textAlign: 'center' }}>
            <Col span={12}>
              <div style={{ borderTop: '1px dashed #94a3b8', paddingTop: 6, margin: '24px 24px 0' }}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Prepared By ({quote.created_by_name || 'Sales Team'})
                </Text>
              </div>
            </Col>
            <Col span={12}>
              <div style={{ borderTop: '1px dashed #94a3b8', paddingTop: 6, margin: '24px 24px 0' }}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Customer Approval & Signature
                </Text>
              </div>
            </Col>
          </Row>
        </div>
      ) : null}
    </Modal>
  );
}
