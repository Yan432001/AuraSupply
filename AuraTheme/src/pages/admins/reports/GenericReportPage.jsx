import React from 'react';
import { Button, Card, Space, Table, Typography } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import { useAdminTheme } from '../../../hooks/useAdminTheme';
import { useTranslation } from '../../../contexts/LanguageContext';
import useTableBulkSelection from '../../../hooks/useTableBulkSelection';
import ListBulkActionsBar from '../../../components/common/ListBulkActionsBar';

const { Text, Title } = Typography;

const GenericReportPage = ({ title, subtitle, accent, columns, rows = [], loading = false, extra, exportFileName = 'aura_report' }) => {
  const adminTheme = useAdminTheme();
  const { t } = useTranslation();
  const reportSelection = useTableBulkSelection({
    dataSource: rows,
    rowKey: (r, idx) => r.key ?? r.id ?? idx,
  });

  return (
    <Space direction="vertical" size={18} style={{ width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <Title level={4} style={{ margin: 0, color: adminTheme.text }}>{title}</Title>
          <Text style={{ color: adminTheme.subtext, fontSize: 12.5 }}>{subtitle}</Text>
        </div>
        {extra}
      </div>

      <Card style={{ borderRadius: 18, border: `1px solid ${adminTheme.border}`, background: adminTheme.card }} styles={{ body: { padding: 20 } }}>
        <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 12 }}>
          <Text style={{ color: adminTheme.subtext, fontSize: 12.5 }}>
            {t('rows_in_report_period', '{count} rows in this report period').replace('{count}', rows.length)}
          </Text>
          <Button
            icon={<DownloadOutlined />}
            onClick={() => reportSelection.exportSelected({ columns, fileName: exportFileName, fallbackRows: rows })}
            style={{ borderRadius: 10, borderColor: adminTheme.border, color: accent }}
          >
            {reportSelection.selectedCount > 0
              ? `${t('export_selected', 'Export Selected')} (${reportSelection.selectedCount})`
              : t('export', 'Export')}
          </Button>
        </Space>
        <ListBulkActionsBar
          selectedCount={reportSelection.selectedCount}
          totalCount={rows.length}
          itemLabel="report rows"
          onExportSelected={() => reportSelection.exportSelected({ columns, fileName: exportFileName })}
          onClear={reportSelection.clearSelection}
        />
        <Table
          rowKey={(r, idx) => r.key ?? r.id ?? idx}
          rowSelection={reportSelection.rowSelection}
          columns={columns}
          dataSource={rows}
          loading={loading}
          pagination={{ pageSize: 10, size: 'small', showSizeChanger: true }}
          size="small"
          scroll={{ x: 640 }}
        />
      </Card>
    </Space>
  );
};

export default GenericReportPage;
