import React from 'react';
import { Button, Popconfirm, Space, Typography } from 'antd';
import {
  CheckSquareOutlined,
  CloseOutlined,
  DeleteOutlined,
  FileExcelOutlined,
} from '@ant-design/icons';
import { useAdminTheme } from '../../hooks/useAdminTheme';
import { useTranslation } from '../../contexts/LanguageContext';

const { Text } = Typography;

/**
 * Shared selection toolbar shown above list tables when checkboxes are selected.
 * Matches the Inventory Products bulk selection bar design.
 */
export default function ListBulkActionsBar({
  selectedCount = 0,
  totalCount,
  itemLabel = 'records',
  onExportSelected,
  onBulkDelete,
  bulkDeleting = false,
  onClear,
  extraActions = null,
  deleteConfirmTitle,
  deleteConfirmDescription,
  style = {},
}) {
  const adminTheme = useAdminTheme();
  const { t } = useTranslation();

  if (selectedCount <= 0 && (totalCount === undefined || totalCount === null)) {
    return null;
  }

  const isDark = Boolean(adminTheme?.isDark);
  const primary = adminTheme?.primary || '#2563eb';

  if (selectedCount <= 0) {
    return (
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 10,
          flexWrap: 'wrap',
          gap: 8,
          ...style,
        }}
      >
        <Text type="secondary" style={{ fontSize: 12.5 }}>
          {t('showing', 'Showing')} <strong>{totalCount}</strong> {itemLabel}
        </Text>
        {extraActions}
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
        marginBottom: 12,
        padding: '8px 14px',
        borderRadius: 10,
        background: isDark ? 'rgba(37, 99, 235, 0.16)' : '#eff6ff',
        border: `1px solid ${isDark ? 'rgba(59, 130, 246, 0.35)' : '#bfdbfe'}`,
        ...style,
      }}
    >
      <Space size={8}>
        <CheckSquareOutlined style={{ color: primary, fontSize: 15 }} />
        <Text strong style={{ fontSize: 13, color: isDark ? '#93c5fd' : '#1e40af' }}>
          {selectedCount} {t('selected', 'selected')}
        </Text>
        {typeof totalCount === 'number' && (
          <Text type="secondary" style={{ fontSize: 12 }}>
            / {totalCount} {itemLabel}
          </Text>
        )}
      </Space>

      <Space size={8} wrap>
        {extraActions}

        {typeof onExportSelected === 'function' && (
          <Button
            size="small"
            type="primary"
            icon={<FileExcelOutlined />}
            onClick={onExportSelected}
            style={{ background: '#16a34a', borderColor: '#16a34a', fontWeight: 600 }}
          >
            {t('export_selected', 'Export Selected')} ({selectedCount})
          </Button>
        )}

        {typeof onBulkDelete === 'function' && (
          <Popconfirm
            title={deleteConfirmTitle || t('confirm_bulk_delete_title', `Delete ${selectedCount} selected item(s)?`)}
            description={
              deleteConfirmDescription ||
              t('confirm_bulk_delete_desc', 'Selected records will be permanently removed or archived where referenced.')
            }
            onConfirm={onBulkDelete}
            okText={t('yes_delete_all', 'Yes, Delete Selected')}
            cancelText={t('cancel', 'Cancel')}
            okButtonProps={{ danger: true, loading: bulkDeleting }}
          >
            <Button
              size="small"
              danger
              type="primary"
              loading={bulkDeleting}
              icon={<DeleteOutlined />}
              style={{ fontWeight: 600 }}
            >
              {t('delete_selected', 'Delete Selected')} ({selectedCount})
            </Button>
          </Popconfirm>
        )}

        {typeof onClear === 'function' && (
          <Button
            size="small"
            icon={<CloseOutlined />}
            onClick={onClear}
          >
            {t('clear', 'Clear')}
          </Button>
        )}
      </Space>
    </div>
  );
}
