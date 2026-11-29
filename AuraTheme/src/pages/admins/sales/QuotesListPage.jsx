import React, { useState, useEffect, useCallback } from 'react';
import {
  Card,
  Table,
  Button,
  Input,
  Select,
  Tag,
  Space,
  Row,
  Col,
  Statistic,
  Modal,
  Form,
  DatePicker,
  message,
  Popconfirm,
  Tooltip,
  Typography,
} from 'antd';
import {
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  EyeOutlined,
  EditOutlined,
  DeleteOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  SendOutlined,
  ShoppingCartOutlined,
  FileDoneOutlined,
  CopyOutlined,
  SwapOutlined,
  FileTextOutlined,
  ArrowRightOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import dayjs from 'dayjs';
import { formatCurrency } from '../../../utils/uiTheme';
import { useAdminTheme } from '../../../hooks/useAdminTheme';
import { useTranslation } from '../../../contexts/LanguageContext';
import { useAdminModules } from '../../../contexts/AdminModulesContext';
import TableActionDropdown from '../../../components/common/TableActionDropdown';
import useTableBulkSelection from '../../../hooks/useTableBulkSelection';
import ListBulkActionsBar from '../../../components/common/ListBulkActionsBar';
import { buildDetailRowProps } from '../../../utils/tableRowClick';
import QuoteDetailModal from './QuoteDetailModal';

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;
const { Option } = Select;

export default function QuotesListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const adminTheme = useAdminTheme();
  const isDark = adminTheme?.isDark;
  const { isSubmoduleOpen } = useAdminModules();
  const saleOrderEnabled = isSubmoduleOpen ? isSubmoduleOpen('sale_order') !== false : true;

  // Data states
  const [loading, setLoading] = useState(false);
  const [quotes, setQuotes] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });
  const quoteSelection = useTableBulkSelection({ dataSource: quotes, rowKey: 'id' });
  const [metrics, setMetrics] = useState({
    totalQuotes: 0,
    totalValue: 0,
    pendingCount: 0,
    sentCount: 0,
    completedCount: 0,
  });

  // Metadata dropdowns
  const [metadata, setMetadata] = useState({
    warehouses: [],
    billers: [],
    customers: [],
    salemans: [],
  });

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [warehouseId, setWarehouseId] = useState('all');
  const [billerId, setBillerId] = useState('all');
  const [dateRange, setDateRange] = useState(null);

  // Modals
  const [viewQuoteId, setViewQuoteId] = useState(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);

  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [targetQuoteForStatus, setTargetQuoteForStatus] = useState(null);
  const [statusForm] = Form.useForm();
  const [submittingStatus, setSubmittingStatus] = useState(false);

  const [busyId, setBusyId] = useState(null);

  const fetchMetadata = async () => {
    try {
      const res = await axios.get('/api/admin/quotes/meta/options');
      if ((res.data?.status || res.data?.success) && res.data?.data) {
        setMetadata({
          warehouses: res.data.data.warehouses || [],
          billers: res.data.data.billers || [],
          customers: res.data.data.customers || [],
          salemans: res.data.data.salemans || [],
        });
      }
    } catch (err) {
      console.warn('Failed to load quotation metadata:', err.message);
    }
  };

  const fetchQuotes = useCallback(
    async (p = 1) => {
      setLoading(true);
      try {
        const params = {
          page: p,
          limit: pagination.limit,
          search: search.trim(),
          status: statusFilter,
          warehouse_id: warehouseId,
          biller_id: billerId,
        };
        if (dateRange && dateRange[0] && dateRange[1]) {
          params.start_date = dateRange[0].format('YYYY-MM-DD');
          params.end_date = dateRange[1].format('YYYY-MM-DD');
        }

        const res = await axios.get('/api/admin/quotes', { params });
        if (res.data?.status || res.data?.success) {
          setQuotes(res.data.data || []);
          if (res.data.pagination) setPagination(res.data.pagination);
          if (res.data.metrics) setMetrics(res.data.metrics);
        }
      } catch (err) {
        message.error(err.response?.data?.message || 'Failed to load quotations');
      } finally {
        setLoading(false);
      }
    },
    [search, statusFilter, warehouseId, billerId, dateRange, pagination.limit]
  );

  useEffect(() => {
    fetchMetadata();
  }, []);

  useEffect(() => {
    fetchQuotes(1);
  }, [fetchQuotes]);

  const handleOpenStatusModal = (quote) => {
    setTargetQuoteForStatus(quote);
    statusForm.setFieldsValue({
      status: quote.status || 'pending',
      note: quote.note || '',
    });
    setStatusModalOpen(true);
  };

  const handleUpdateStatus = async () => {
    try {
      const values = await statusForm.validateFields();
      setSubmittingStatus(true);
      const res = await axios.put(`/api/admin/quotes/${targetQuoteForStatus.id}/status`, values);
      if (res.data?.status || res.data?.success) {
        message.success('Quotation status updated');
        setStatusModalOpen(false);
        fetchQuotes(pagination.page);
      }
    } catch (err) {
      if (err?.errorFields) return;
      message.error(err.response?.data?.message || 'Failed to update quotation status');
    } finally {
      setSubmittingStatus(false);
    }
  };

  const handleDuplicate = async (quote) => {
    setBusyId(quote.id);
    try {
      const res = await axios.post(`/api/admin/quotes/${quote.id}/duplicate`);
      if (res.data?.status || res.data?.success) {
        message.success(res.data.message || 'Quotation duplicated');
        fetchQuotes(1);
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to duplicate quotation');
    } finally {
      setBusyId(null);
    }
  };

  const handleConvertToSaleOrder = async (quote) => {
    setBusyId(quote.id);
    try {
      const res = await axios.post(`/api/admin/quotes/${quote.id}/convert-to-sale-order`);
      if (res.data?.status || res.data?.success) {
        message.success(res.data.message || 'Quotation converted to Sale Order!');
        fetchQuotes(pagination.page);
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to convert to Sale Order');
    } finally {
      setBusyId(null);
    }
  };

  const handleConvertToSale = async (quote) => {
    setBusyId(quote.id);
    try {
      const res = await axios.post(`/api/admin/quotes/${quote.id}/convert-to-sale`);
      if (res.data?.status || res.data?.success) {
        message.success(res.data.message || 'Quotation converted to Sale Invoice and stock deducted!');
        fetchQuotes(pagination.page);
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to convert to Sale Invoice');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id) => {
    try {
      const res = await axios.delete(`/api/admin/quotes/${id}`);
      if (res.data?.status || res.data?.success) {
        message.success('Quotation deleted');
        fetchQuotes(pagination.page);
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to delete quotation');
    }
  };

  const renderStatusTag = (status) => {
    if (status === 'completed') {
      return (
        <Tag color="green" icon={<CheckCircleOutlined />}>
          Completed
        </Tag>
      );
    }
    if (status === 'sent') {
      return (
        <Tag color="blue" icon={<SendOutlined />}>
          Sent
        </Tag>
      );
    }
    return (
      <Tag color="orange" icon={<ClockCircleOutlined />}>
        Pending
      </Tag>
    );
  };

  const columns = [
    {
      title: t('date', 'Date'),
      dataIndex: 'date',
      key: 'date',
      width: 145,
      render: (val) => (
        <span style={{ fontSize: 13 }}>
          {val ? dayjs(val).format('YYYY-MM-DD HH:mm') : '—'}
        </span>
      ),
    },
    {
      title: t('reference_no', 'Reference No'),
      dataIndex: 'reference_no',
      key: 'reference_no',
      width: 175,
      render: (ref, record) => (
        <div>
          <Button
            type="link"
            style={{ padding: 0, height: 'auto', fontWeight: 700 }}
            onClick={(e) => {
              e.stopPropagation();
              setViewQuoteId(record.id);
              setIsViewModalOpen(true);
            }}
          >
            {ref}
          </Button>
          {record.total_items > 0 && (
            <div style={{ fontSize: 11, color: '#64748b' }}>
              {record.total_items} item{record.total_items > 1 ? 's' : ''}
            </div>
          )}
        </div>
      ),
    },
    {
      title: t('biller', 'Biller / Store'),
      dataIndex: 'biller',
      key: 'biller',
      width: 165,
      ellipsis: true,
    },
    {
      title: t('customer', 'Customer'),
      dataIndex: 'customer',
      key: 'customer',
      width: 185,
      render: (val, r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{val || 'General Customer'}</div>
          {r.customer_phone && (
            <div style={{ fontSize: 11, color: '#64748b' }}>{r.customer_phone}</div>
          )}
        </div>
      ),
    },
    {
      title: t('saleman', 'Saleman'),
      dataIndex: 'saleman_name',
      key: 'saleman_name',
      width: 130,
      ellipsis: true,
      render: (val) => val || <Text type="secondary">—</Text>,
    },
    {
      title: t('valid_until', 'Valid Until'),
      dataIndex: 'valid_day',
      key: 'valid_day',
      width: 120,
      render: (val, r) => {
        if (!val) return <Text type="secondary">—</Text>;
        const isExpired = r.status !== 'completed' && dayjs(val).isBefore(dayjs(), 'day');
        return (
          <Tag color={isExpired ? 'red' : 'default'}>
            {val}
            {isExpired ? ' (Exp)' : ''}
          </Tag>
        );
      },
    },
    {
      title: t('grand_total', 'Grand Total'),
      dataIndex: 'grand_total',
      key: 'grand_total',
      width: 125,
      align: 'right',
      render: (val) => <Text strong>{formatCurrency(val || 0)}</Text>,
    },
    {
      title: t('status', 'Status'),
      dataIndex: 'status',
      key: 'status',
      width: 120,
      align: 'center',
      render: (val) => renderStatusTag(val),
    },
    {
      title: t('actions', 'Actions'),
      key: 'actions',
      width: 110,
      align: 'center',
      fixed: 'right',
      render: (_, record) => {
        const items = [
          {
            key: 'view',
            icon: <EyeOutlined />,
            label: t('quote_details', 'View / Print Quote'),
            onClick: () => {
              setViewQuoteId(record.id);
              setIsViewModalOpen(true);
            },
          },
          {
            key: 'edit',
            icon: <EditOutlined style={{ color: '#2563eb' }} />,
            label: t('edit_quote', 'Edit Quote'),
            onClick: () => navigate(`/admins/quotes/edit/${record.id}`),
          },
          {
            key: 'duplicate',
            icon: <CopyOutlined style={{ color: '#7c3aed' }} />,
            label: t('duplicate_quote', 'Duplicate Quote'),
            onClick: () => handleDuplicate(record),
          },
          {
            key: 'status',
            icon: <SwapOutlined style={{ color: '#d97706' }} />,
            label: t('update_status', 'Update Status'),
            onClick: () => handleOpenStatusModal(record),
          },
          { type: 'divider' },
        ];

        if (saleOrderEnabled) {
          items.push(
            {
              key: 'convert-so-instant',
              icon: <ShoppingCartOutlined style={{ color: '#0284c7' }} />,
              label: t('convert_to_sale_order', 'Convert → Sale Order (1-Click)'),
              onClick: () => {
                Modal.confirm({
                  title: `Convert ${record.reference_no} to Sale Order?`,
                  content: 'Creates a Sale Order with all items from this quote (no stock cut yet) and marks the quote as Completed.',
                  okText: 'Create Sale Order',
                  onOk: () => handleConvertToSaleOrder(record),
                });
              },
            },
            {
              key: 'convert-so-form',
              icon: <ArrowRightOutlined style={{ color: '#0284c7' }} />,
              label: t('create_sale_order_form', 'Create Sale Order (Edit Form)'),
              onClick: () => navigate(`/admins/sales/orders/add?quote_id=${record.id}`),
            }
          );
        }

        items.push(
          {
            key: 'convert-sale-instant',
            icon: <FileDoneOutlined style={{ color: '#10b981' }} />,
            label: t('convert_to_sale_invoice', 'Convert → Sale Invoice (Deduct Stock)'),
            onClick: () => {
              Modal.confirm({
                title: `Convert ${record.reference_no} directly to Final Sale Invoice?`,
                content: 'Creates a Completed Sale Invoice, immediately deducts stock from the warehouse, and marks this quote as Completed.',
                okText: 'Create Sale & Deduct Stock',
                onOk: () => handleConvertToSale(record),
              });
            },
          },
          {
            key: 'convert-sale-form',
            icon: <ArrowRightOutlined style={{ color: '#10b981' }} />,
            label: t('create_sale_form', 'Create Sale Invoice (Edit Form)'),
            onClick: () => navigate(`/admins/sales/add?quote_id=${record.id}`),
          },
          { type: 'divider' },
          {
            key: 'delete',
            icon: <DeleteOutlined style={{ color: '#dc2626' }} />,
            danger: true,
            label: t('delete_quote', 'Delete Quote'),
            onClick: () => {
              Modal.confirm({
                title: `Delete Quotation ${record.reference_no}?`,
                content: 'This action cannot be undone.',
                okText: 'Delete',
                okType: 'danger',
                onOk: () => handleDelete(record.id),
              });
            },
          }
        );

        return (
          <div onClick={(e) => e.stopPropagation()}>
            <TableActionDropdown items={items} loading={busyId === record.id} />
          </div>
        );
      },
    },
  ];

  return (
    <div style={{ padding: 20 }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div>
          <Title level={3} style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
            <FileTextOutlined style={{ color: '#2563eb' }} />
            {t('quotes', 'Quotations')}
          </Title>
          <Text type="secondary">
            {t(
              'quotes_subtitle',
              'Create presales customer quotations, track valid dates, and convert to Sale Orders or Final Sale Invoices.'
            )}
          </Text>
        </div>
        <Space wrap>
          <Button icon={<ReloadOutlined />} onClick={() => fetchQuotes(pagination.page)}>
            {t('refresh', 'Refresh')}
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => navigate('/admins/quotes/add')}
            style={{ fontWeight: 600 }}
          >
            {t('add_quote', 'Add Quote')}
          </Button>
        </Space>
      </div>

      {/* Sales Workflow Pipeline Banner (Quote -> Sale Order -> Sale Final) */}
      <Card
        size="small"
        style={{
          marginBottom: 16,
          borderRadius: 10,
          background: isDark
            ? 'linear-gradient(90deg, rgba(37,99,235,0.16), rgba(16,185,129,0.12))'
            : 'linear-gradient(90deg, #eff6ff, #ecfdf5)',
          borderColor: isDark ? '#1e3a8a' : '#bfdbfe',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <Space wrap size={8}>
            <Tag color="blue" style={{ fontWeight: 700, padding: '3px 10px', margin: 0 }}>
              1. Quotation (No Stock Cut)
            </Tag>
            <ArrowRightOutlined style={{ color: '#64748b' }} />
            {saleOrderEnabled && (
              <>
                <Tag
                  color="cyan"
                  style={{ cursor: 'pointer', padding: '3px 10px', margin: 0 }}
                  onClick={() => navigate('/admins/sales/orders')}
                >
                  2. Sale Order (Confirm & Deposit)
                </Tag>
                <ArrowRightOutlined style={{ color: '#64748b' }} />
              </>
            )}
            <Tag
              color="green"
              style={{ cursor: 'pointer', padding: '3px 10px', margin: 0 }}
              onClick={() => navigate('/admins/sales')}
            >
              {saleOrderEnabled ? '3.' : '2.'} Sale Final / Invoice (Deducts Stock)
            </Tag>
          </Space>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Convert any quote to a Sale Order or directly to a Sale Invoice from the Actions menu.
          </Text>
        </div>
      </Card>

      {/* KPI Metrics */}
      <Row gutter={[14, 14]} style={{ marginBottom: 16 }}>
        <Col xs={12} md={6}>
          <Card size="small" style={{ borderRadius: 10 }}>
            <Statistic title="Total Quotations" value={metrics.totalQuotes} prefix={<FileTextOutlined style={{ color: '#2563eb' }} />} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small" style={{ borderRadius: 10 }}>
            <Statistic
              title="Total Quoted Value"
              value={metrics.totalValue}
              precision={2}
              prefix="$"
              valueStyle={{ color: '#2563eb', fontWeight: 700 }}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small" style={{ borderRadius: 10 }}>
            <Statistic
              title="Pending / Sent"
              value={`${metrics.pendingCount} / ${metrics.sentCount}`}
              prefix={<ClockCircleOutlined style={{ color: '#d97706' }} />}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small" style={{ borderRadius: 10 }}>
            <Statistic
              title="Converted (Completed)"
              value={metrics.completedCount}
              prefix={<CheckCircleOutlined style={{ color: '#10b981' }} />}
              valueStyle={{ color: '#10b981' }}
            />
          </Card>
        </Col>
      </Row>

      {/* Filters */}
      <Card size="small" style={{ marginBottom: 16, borderRadius: 10 }}>
        <Row gutter={[10, 10]} align="middle">
          <Col xs={24} md={7}>
            <Input
              allowClear
              prefix={<SearchOutlined />}
              placeholder="Search reference, customer, phone, note..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </Col>
          <Col xs={12} md={4}>
            <Select style={{ width: '100%' }} value={statusFilter} onChange={setStatusFilter}>
              <Option value="all">All Statuses</Option>
              <Option value="pending">Pending</Option>
              <Option value="sent">Sent</Option>
              <Option value="completed">Completed</Option>
            </Select>
          </Col>
          <Col xs={12} md={4}>
            <Select style={{ width: '100%' }} value={billerId} onChange={setBillerId}>
              <Option value="all">All Billers</Option>
              {metadata.billers.map((b) => (
                <Option key={b.id} value={b.id}>
                  {b.company && b.company !== '-' ? b.company : b.name}
                </Option>
              ))}
            </Select>
          </Col>
          <Col xs={12} md={4}>
            <Select style={{ width: '100%' }} value={warehouseId} onChange={setWarehouseId}>
              <Option value="all">All Warehouses</Option>
              {metadata.warehouses.map((w) => (
                <Option key={w.id} value={w.id}>
                  {w.name}
                </Option>
              ))}
            </Select>
          </Col>
          <Col xs={24} md={5}>
            <RangePicker
              style={{ width: '100%' }}
              value={dateRange}
              onChange={setDateRange}
            />
          </Col>
        </Row>
      </Card>

      {/* Bulk Bar + Table */}
      <Card style={{ borderRadius: 10 }}>
        <ListBulkActionsBar
          selectedCount={quoteSelection.selectedCount}
          onClearSelection={quoteSelection.clearSelection}
          onExportSelected={() =>
            quoteSelection.exportSelectedToCsv(
              'quotations',
              ['date', 'reference_no', 'biller', 'customer', 'grand_total', 'status', 'valid_day']
            )
          }
          onDeleteSelected={() =>
            quoteSelection.bulkDeleteSelected(
              (id) => axios.delete(`/api/admin/quotes/${id}`),
              () => fetchQuotes(pagination.page)
            )
          }
        />

        <Table
          rowSelection={quoteSelection.rowSelection}
          columns={columns}
          dataSource={quotes}
          rowKey="id"
          loading={loading}
          scroll={{ x: 1120 }}
          onRow={(record) =>
            buildDetailRowProps(record, () => {
              setViewQuoteId(record.id);
              setIsViewModalOpen(true);
            })
          }
          pagination={{
            current: pagination.page,
            pageSize: pagination.limit,
            total: pagination.total,
            showSizeChanger: true,
            showTotal: (tot) => `Total ${tot} quotations`,
            onChange: (p, pageSize) => {
              setPagination((prev) => ({ ...prev, page: p, limit: pageSize }));
              fetchQuotes(p);
            },
          }}
        />
      </Card>

      {/* Quote Detail & Print Modal */}
      <QuoteDetailModal
        quoteId={viewQuoteId}
        isOpen={isViewModalOpen}
        onClose={() => setIsViewModalOpen(false)}
        onConverted={(targetType, data) => {
          setIsViewModalOpen(false);
          fetchQuotes(pagination.page);
          if (targetType === 'sale_order') {
            navigate('/admins/sales/orders');
          } else if (targetType === 'sale' && data?.saleId) {
            navigate(`/admins/sales/view/${data.saleId}`);
          }
        }}
      />

      {/* Update Status Modal (AURA_v1 quotes/update_status) */}
      <Modal
        open={statusModalOpen}
        title={`Update Quotation Status — ${targetQuoteForStatus?.reference_no || ''}`}
        onCancel={() => setStatusModalOpen(false)}
        onOk={handleUpdateStatus}
        confirmLoading={submittingStatus}
        okText="Update Status"
      >
        <Form form={statusForm} layout="vertical">
          <Form.Item name="status" label="Status" rules={[{ required: true }]}>
            <Select>
              <Option value="pending">Pending (Draft)</Option>
              <Option value="sent">Sent to Customer</Option>
              <Option value="completed">Completed / Converted</Option>
            </Select>
          </Form.Item>
          <Form.Item name="note" label="Note">
            <Input.TextArea rows={3} placeholder="Optional quotation note..." />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
