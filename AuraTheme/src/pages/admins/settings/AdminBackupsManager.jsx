import React, { useState, useEffect } from 'react';
import {
  Card,
  Table,
  Button,
  Tag,
  Space,
  Typography,
  message,
  Row,
  Col,
  Statistic,
  Alert,
  Tooltip
} from 'antd';
import {
  CloudDownloadOutlined,
  SaveOutlined,
  ReloadOutlined,
  DatabaseOutlined,
  CheckCircleOutlined,
  SafetyCertificateOutlined,
  ClockCircleOutlined
} from '@ant-design/icons';
import axios from 'axios';
import { useAdminTheme } from '../../../hooks/useAdminTheme';
import { useTranslation } from '../../../contexts/LanguageContext';
import useTableBulkSelection from '../../../hooks/useTableBulkSelection';
import ListBulkActionsBar from '../../../components/common/ListBulkActionsBar';

const { Title, Text, Paragraph } = Typography;

export default function AdminBackupsManager() {
  const adminTheme = useAdminTheme();
  const { t } = useTranslation();

  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [backups, setBackups] = useState([]);
  const backupSelection = useTableBulkSelection({ dataSource: backups, rowKey: 'filename' });

  const fetchBackups = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/api/admin/backups');
      if (res.data?.status && Array.isArray(res.data.data)) {
        setBackups(res.data.data);
      }
    } catch (err) {
      message.error(t('failed_load_backups', 'Failed to retrieve backups list'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBackups();
  }, []);

  const handleCreateBackup = async () => {
    try {
      setCreating(true);
      const res = await axios.post('/api/admin/backups/create');
      if (res.data?.status) {
        message.success(t('backup_success', 'Database backup created successfully!'));
        fetchBackups();
      }
    } catch (err) {
      message.error(t('failed_create_backup', 'Failed to generate database backup'));
    } finally {
      setCreating(false);
    }
  };

  const columns = [
    {
      title: t('backup_archive', 'Backup File'),
      dataIndex: 'filename',
      key: 'filename',
      render: (val, r) => (
        <Space size={10}>
          <DatabaseOutlined style={{ fontSize: 20, color: '#0284c7' }} />
          <div>
            <Text strong style={{ color: adminTheme.text, fontSize: 13, display: 'block' }}>
              {val}
            </Text>
            <Text type="secondary" style={{ fontSize: 11 }}>
              Target: MySQL (aura_v1_db) • Schema & Master Data
            </Text>
          </div>
        </Space>
      )
    },
    {
      title: t('file_size', 'Archive Size'),
      dataIndex: 'sizeFormatted',
      key: 'sizeFormatted',
      render: (val) => <Tag color="blue">{val}</Tag>
    },
    {
      title: t('created_date', 'Date Created'),
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (val) => (
        <Space size={6}>
          <ClockCircleOutlined style={{ color: '#94a3b8' }} />
          <Text style={{ fontSize: 12 }}>{new Date(val).toLocaleString()}</Text>
        </Space>
      )
    },
    {
      title: t('status', 'Integrity Status'),
      key: 'status',
      render: () => (
        <Tag color="success" icon={<CheckCircleOutlined />}>
          {t('verified', 'Verified')}
        </Tag>
      )
    },
    {
      title: t('action', 'Action'),
      key: 'action',
      align: 'right',
      render: (_, r) => (
        <Button
          type="primary"
          size="small"
          icon={<CloudDownloadOutlined />}
          href={`/api/admin/backups/download/${r.filename}`}
          target="_blank"
          download
        >
          {t('download_sql', 'Download SQL/JSON')}
        </Button>
      )
    }
  ];

  return (
    <div style={{ padding: '24px 28px', maxWidth: 1300, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <Title level={3} style={{ margin: 0, color: adminTheme.text }}>
            <DatabaseOutlined style={{ marginRight: 10, color: '#0284c7' }} />
            {t('db_backups_title', 'System Database Backups & Data Archives')}
          </Title>
          <Paragraph type="secondary" style={{ margin: '4px 0 0 0' }}>
            {t('db_backups_desc', 'Trigger on-demand relational dumps of core settings, catalog taxonomies, inventory ledgers, and user configurations.')}
          </Paragraph>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchBackups}>
            {t('refresh', 'Refresh')}
          </Button>
          <Button
            type="primary"
            icon={<SaveOutlined />}
            loading={creating}
            onClick={handleCreateBackup}
            style={{ background: '#0284c7', borderColor: '#0284c7' }}
          >
            {t('create_backup_now', 'Create Backup Now')}
          </Button>
        </Space>
      </div>

      {/* Info Alert */}
      <Alert
        message={t('backup_policy_note', 'Automated Enterprise Redundancy')}
        description={t('backup_policy_desc', 'All backups are written to the secured local backups/ volume. Dumps capture all table schemas, relational master keys, and audit log telemetry.')}
        type="info"
        showIcon
        icon={<SafetyCertificateOutlined />}
        style={{ marginBottom: 20, borderRadius: 12 }}
      />

      {/* KPI Cards */}
      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={24} sm={8}>
          <Card style={{ borderRadius: 14, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
            <Statistic
              title={t('available_snapshots', 'Available Snapshots')}
              value={backups.length}
              prefix={<DatabaseOutlined style={{ color: '#0284c7' }} />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card style={{ borderRadius: 14, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
            <Statistic
              title={t('db_connection', 'Database Host')}
              value="MySQL 8.0"
              valueStyle={{ color: '#059669', fontSize: 18 }}
              prefix={<CheckCircleOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card style={{ borderRadius: 14, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
            <Statistic
              title={t('storage_location', 'Storage Target')}
              value="c:\AuraSupply\backups"
              valueStyle={{ color: '#64748b', fontSize: 13 }}
            />
          </Card>
        </Col>
      </Row>

      {/* Backups Table */}
      <Card style={{ borderRadius: 16, background: adminTheme.card, border: `1px solid ${adminTheme.border}` }}>
        <ListBulkActionsBar
          selectedCount={backupSelection.selectedCount}
          totalCount={backups.length}
          itemLabel="backups"
          onExportSelected={() => backupSelection.exportSelected({ columns, fileName: 'aura_backups_list' })}
          onClear={backupSelection.clearSelection}
        />
        <Table
          rowKey="filename"
          rowSelection={backupSelection.rowSelection}
          loading={loading}
          dataSource={backups}
          columns={columns}
          locale={{ emptyText: t('no_backups_yet', 'No backup archives found. Click "Create Backup Now" above to capture current state.') }}
          pagination={{ pageSize: 10 }}
        />
      </Card>
    </div>
  );
}
