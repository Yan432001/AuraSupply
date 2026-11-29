import { useState, useCallback, useMemo } from 'react';
import { message } from 'antd';
import { exportRowsToCsv, resolveRecordId, resolveRecordKey } from '../utils/tableBulkUtils';

/**
 * Reusable React hook providing row checkboxes (rowSelection),
 * bulk CSV export of selected rows, and resilient batch delete.
 */
export default function useTableBulkSelection({
  dataSource = [],
  rowKey = 'id',
  preserveSelectedRowKeys = false,
} = {}) {
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [selectedRows, setSelectedRows] = useState([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const clearSelection = useCallback(() => {
    setSelectedRowKeys([]);
    setSelectedRows([]);
  }, []);

  const rowSelection = useMemo(
    () => ({
      selectedRowKeys,
      preserveSelectedRowKeys,
      onChange: (keys, rows) => {
        setSelectedRowKeys(keys || []);
        const validRows = (rows || []).filter(Boolean);
        if (validRows.length === (keys || []).length) {
          setSelectedRows(validRows);
        } else {
          // Resolve any missing rows from dataSource or previous selection
          const lookup = new Map();
          (selectedRows || []).forEach((r, idx) => {
            if (r) lookup.set(resolveRecordKey(r, rowKey, idx), r);
          });
          (dataSource || []).forEach((r, idx) => {
            if (r) lookup.set(resolveRecordKey(r, rowKey, idx), r);
          });
          setSelectedRows((keys || []).map((k) => lookup.get(k)).filter(Boolean));
        }
      },
    }),
    [selectedRowKeys, selectedRows, dataSource, rowKey, preserveSelectedRowKeys]
  );

  const resolveSelectedTargets = useCallback(() => {
    if (selectedRows.length > 0) {
      return selectedRows.map((row, idx) => ({
        row,
        key: selectedRowKeys[idx],
        id: resolveRecordId(row, selectedRowKeys[idx]),
      }));
    }
    return selectedRowKeys.map((k) => {
      const matched = (dataSource || []).find((r, idx) => resolveRecordKey(r, rowKey, idx) === k);
      return {
        row: matched || { id: k },
        key: k,
        id: resolveRecordId(matched, k),
      };
    });
  }, [selectedRows, selectedRowKeys, dataSource, rowKey]);

  const exportSelected = useCallback(
    ({ columns = [], fileName = 'export', fallbackRows = null } = {}) => {
      const targetRows = selectedRowKeys.length > 0
        ? resolveSelectedTargets().map((t) => t.row).filter(Boolean)
        : Array.isArray(fallbackRows)
        ? fallbackRows
        : [];

      if (!targetRows.length) {
        message.warning('Please select at least one row to export.');
        return 0;
      }
      const count = exportRowsToCsv({
        rows: targetRows,
        columns,
        fileName: selectedRowKeys.length > 0 ? `${fileName}_selected_${targetRows.length}` : fileName,
      });
      if (count > 0) {
        message.success(`Exported ${count} selected record(s) to CSV.`);
      } else {
        message.warning('No exportable columns found.');
      }
      return count;
    },
    [selectedRowKeys.length, resolveSelectedTargets]
  );

  const runBulkDelete = useCallback(
    async (deleteFn, { onRefresh, entityLabel = 'record' } = {}) => {
      if (!selectedRowKeys.length) {
        message.warning(`Please select at least one ${entityLabel} first.`);
        return { deleted: 0, archived: 0, failed: 0 };
      }
      if (typeof deleteFn !== 'function') return { deleted: 0, archived: 0, failed: 0 };

      setBulkDeleting(true);
      const targets = resolveSelectedTargets();
      let deleted = 0;
      let archived = 0;
      let failed = 0;
      let lastError = '';

      try {
        for (const target of targets) {
          try {
            const res = await deleteFn(target.id, target.row);
            if (res?.data?.archived || res?.archived) {
              archived += 1;
            } else {
              deleted += 1;
            }
          } catch (err) {
            failed += 1;
            lastError = err?.response?.data?.message || err?.response?.data?.error || err?.message || lastError;
          }
        }

        if (deleted > 0 || archived > 0) {
          const parts = [];
          if (deleted > 0) parts.push(`${deleted} deleted`);
          if (archived > 0) parts.push(`${archived} archived`);
          if (failed > 0) parts.push(`${failed} skipped`);
          message[failed > 0 ? 'warning' : 'success'](
            `Bulk action completed: ${parts.join(', ')}.${failed > 0 && lastError ? ` (${lastError})` : ''}`
          );
        } else if (failed > 0) {
          message.error(lastError || `Failed to delete selected ${entityLabel}(s).`);
        }

        clearSelection();
        if (typeof onRefresh === 'function') {
          await onRefresh();
        }
      } finally {
        setBulkDeleting(false);
      }
      return { deleted, archived, failed };
    },
    [selectedRowKeys.length, resolveSelectedTargets, clearSelection]
  );

  return {
    selectedRowKeys,
    selectedRows,
    selectedCount: selectedRowKeys.length,
    setSelectedRowKeys,
    clearSelection,
    rowSelection,
    bulkDeleting,
    exportSelected,
    runBulkDelete,
  };
}
