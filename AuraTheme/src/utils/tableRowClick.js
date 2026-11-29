/**
 * Universal row-click helper for Ant Design <Table /> lists.
 * Clicking any non-interactive cell opens the item's View Detail popup modal,
 * mirroring AURA_v1's clickable list-row concept while safely ignoring clicks
 * inside checkboxes, action dropdowns, buttons, switches, links, inputs,
 * row-expand icons, or active text selection.
 */

const INTERACTIVE_SELECTOR = [
  'button',
  'a',
  'input',
  'select',
  'textarea',
  'label',
  '[role="button"]',
  '[role="menuitem"]',
  '[role="checkbox"]',
  '[role="switch"]',
  '[data-row-click-ignore="true"]',
  '.ant-btn',
  '.ant-switch',
  '.ant-checkbox-wrapper',
  '.ant-radio-wrapper',
  '.ant-select',
  '.ant-dropdown-trigger',
  '.ant-popover',
  '.ant-popconfirm',
  '.ant-table-selection-column',
  '.ant-table-row-expand-icon',
  '.ant-table-row-expand-icon-cell',
  '.ant-pagination',
].join(', ');

export function isInteractiveTableEvent(event) {
  if (!event) return false;
  if (event.defaultPrevented) return true;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return true;

  const target = event.target;
  if (target && typeof target.closest === 'function') {
    if (target.closest(INTERACTIVE_SELECTOR)) {
      return true;
    }
  }

  // Do not hijack when the user highlighted text to copy
  if (typeof window !== 'undefined' && typeof window.getSelection === 'function') {
    const selectedText = window.getSelection()?.toString()?.trim();
    if (selectedText && selectedText.length > 0) {
      return true;
    }
  }

  return false;
}

/**
 * Build Ant Design <Table onRow={...} /> callback.
 *
 * @param {(record: any, rowIndex?: number, event?: MouseEvent) => void} onOpenDetail
 * @param {{ disabled?: (record: any) => boolean, style?: React.CSSProperties }} [options]
 */
export function buildDetailRowProps(onOpenDetail, options = {}) {
  return (record, rowIndex) => {
    const isDisabled = typeof options.disabled === 'function' ? options.disabled(record) : false;
    return {
      onClick: (event) => {
        if (isDisabled || typeof onOpenDetail !== 'function') return;
        if (isInteractiveTableEvent(event)) return;
        onOpenDetail(record, rowIndex, event);
      },
      className: isDisabled ? undefined : 'aura-clickable-row',
      style: {
        ...(isDisabled ? {} : { cursor: 'pointer' }),
        ...(options.style || {}),
      },
    };
  };
}
