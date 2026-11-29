/**
 * Shared Bulk Table Selection, CSV/Excel Export & Bulk Delete Helpers
 * Mirrors the checkbox + bulk delete + bulk export workflow of Inventory Products List.
 */

export function resolveRecordKey(record, rowKey = 'id', index = 0) {
  if (!record) return index;
  if (typeof rowKey === 'function') return rowKey(record, index);
  return record[rowKey] ?? record.id ?? record._id ?? record.key ?? index;
}

export function resolveRecordId(record, fallbackKey) {
  if (record && typeof record === 'object') {
    const candidate = record.id ?? record._id ?? record.user_id ?? record.product_id ?? record.biller_id ?? record.key;
    if (candidate !== undefined && candidate !== null && candidate !== '') {
      return candidate;
    }
  }
  if (typeof fallbackKey === 'string' && /^\d+-\d+$/.test(fallbackKey)) {
    return fallbackKey.split('-')[0];
  }
  return fallbackKey;
}

function flattenReactText(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flattenReactText).filter(Boolean).join(' ');
  if (typeof node === 'object' && node.props) {
    return flattenReactText(node.props.children);
  }
  return '';
}

export function extractColumnTitle(col) {
  if (!col) return '';
  if (typeof col.exportTitle === 'string' && col.exportTitle.trim()) return col.exportTitle.trim();
  if (typeof col.title === 'string' && col.title.trim()) return col.title.trim();
  const jsxText = flattenReactText(col.title).trim();
  if (jsxText) return jsxText;
  const fallbackKey = Array.isArray(col.dataIndex) ? col.dataIndex.join('.') : col.dataIndex || col.key || '';
  return String(fallbackKey)
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getNestedValue(obj, pathKey) {
  if (!obj || pathKey === null || pathKey === undefined) return undefined;
  if (Array.isArray(pathKey)) {
    return pathKey.reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
  }
  if (typeof pathKey === 'string' && pathKey.includes('.') && obj[pathKey] === undefined) {
    return pathKey.split('.').reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
  }
  return obj[pathKey];
}

function formatCellValue(val) {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return val.toISOString();
  if (Array.isArray(val)) {
    return val
      .map((item) => (typeof item === 'object' && item !== null ? item.name || item.label || item.title || JSON.stringify(item) : String(item)))
      .join('; ');
  }
  if (typeof val === 'object') {
    return val.name || val.label || val.title || val.code || JSON.stringify(val);
  }
  return String(val);
}

function escapeCsvCell(val) {
  const str = formatCellValue(val);
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function convertRowsToCsv({ rows = [], columns = [] }) {
  if (!rows || !rows.length) return '';

  const exportableCols = (columns || []).filter((c) => {
    if (!c || c.exportable === false) return false;
    const key = String(c.key || c.dataIndex || '').toLowerCase();
    if (['actions', 'action', 'operation', 'operations'].includes(key)) return false;
    return Boolean(c.dataIndex || c.exportValue || (c.key && rows[0]?.[c.key] !== undefined));
  });

  if (exportableCols.length > 0) {
    const headerLine = exportableCols.map((c) => escapeCsvCell(extractColumnTitle(c))).join(',');
    const bodyLines = rows.map((row) =>
      exportableCols
        .map((c) => {
          let val;
          if (typeof c.exportValue === 'function') {
            val = c.exportValue(row);
          } else if (c.dataIndex !== undefined) {
            val = getNestedValue(row, c.dataIndex);
          } else if (c.key !== undefined) {
            val = row[c.key];
          }
          return escapeCsvCell(val);
        })
        .join(',')
    );
    return [headerLine, ...bodyLines].join('\n');
  }

  // Fallback: primitive keys from first row
  const primitiveKeys = Object.keys(rows[0]).filter((k) => {
    if (['key', 'children', 'variants', 'items'].includes(k)) return false;
    const v = rows[0][k];
    return v === null || v === undefined || typeof v !== 'object';
  });

  if (!primitiveKeys.length) return '';
  const headerLine = primitiveKeys.map((k) => escapeCsvCell(k)).join(',');
  const bodyLines = rows.map((row) => primitiveKeys.map((k) => escapeCsvCell(row[k])).join(','));
  return [headerLine, ...bodyLines].join('\n');
}

export function downloadCsvContent(csvContent, fileName = 'export') {
  if (!csvContent) return;
  const safeBase = String(fileName || 'export').replace(/[^a-zA-Z0-9_-]/g, '_');
  const stamp = new Date().toISOString().slice(0, 10);
  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeBase}_${stamp}.csv`;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportRowsToCsv({ rows = [], columns = [], fileName = 'export' }) {
  if (!rows || !rows.length) return 0;
  const csv = convertRowsToCsv({ rows, columns });
  if (!csv) return 0;
  downloadCsvContent(csv, fileName);
  return rows.length;
}
