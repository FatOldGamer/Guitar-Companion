import { renderEditorPreview } from '../editor-preview.mjs';
import { sheetSizes } from '../sheet-sizes.mjs';

const $ = (selector) => document.querySelector(selector);

function updatePreviewNavigation(dialog, kind, page, pages, zoom) {
  $(`#${kind}-previous-page`).disabled = page <= 1;
  $(`#${kind}-next-page`).disabled = page >= pages;
  for (const button of dialog.querySelectorAll(`[data-action^="${kind}-preview:"]`)) {
    button.setAttribute('aria-pressed', String(button.dataset.action.endsWith(`:${zoom}`)));
  }
}

function updateDimensionPageSelect(page, pages) {
  const select = $('#dimensions-page-select');
  if (select.options.length !== pages) {
    select.replaceChildren(...Array.from({ length: pages }, (_, i) => new Option(`Pagina ${i + 1}`, String(i + 1))));
  }
  select.value = String(page);
}

function layoutPreviewOptions(layout, selection, measureRangeLabel) {
  return {
    first: selection.scope === 'line' ? layout.first : null,
    picked: selection.split ?? selection.measure ?? layout.first,
    mode: selection.zoom,
    scope: selection.scope,
    guide: selection.guide,
    label: measureRangeLabel,
  };
}

export function createSheetEditorPreview({
  readPage,
  readMeasureRange,
  readLayout,
  readSizes,
  readReport,
  measureRangeLabel,
}) {
  return function refreshEditorPreview() {
    const dialog = $('#sheet-dialog[open]');
    if (!dialog) return;
    const kind = dialog.dataset.sheetWindow;
    const sheet = $('#sheet');
    let page = Math.max(1, readPage());
    let range = null,
      layout = null,
      sizes = null;
    if (kind === 'layout') {
      const { context, selection } = readLayout();
      page = context.page;
      layout = layoutPreviewOptions(context, selection, measureRangeLabel);
      updatePreviewNavigation(dialog, kind, page, context.pages, selection.zoom);
    } else if (kind === 'dimensions') {
      sizes = readSizes();
      const pages = Number(sheet.dataset.pages) || 1;
      page = sizes.page = Math.min(pages, sizes.page);
      updatePreviewNavigation(dialog, kind, page, pages, sizes.zoom);
      updateDimensionPageSelect(page, pages);
    } else if (kind === 'style') page = 1;
    else if (kind === 'measures') range = readMeasureRange();

    renderEditorPreview($('#editor-preview'), sheet, { page, range, layout, sizes, fitPage: kind === 'style' });
    $('#editor-preview-label').textContent = range
      ? measureRangeLabel(...range)
      : `Pagina ${page} van ${readReport()?.pages ?? page}`;
    if (sizes?.selected) {
      const size = sheetSizes.find((item) => item.name === sizes.selected);
      $('#size-selection-status').textContent = $('#editor-preview [data-size-active]')
        ? size.label
        : `${size.label} · Dit onderdeel staat niet op deze pagina.`;
    }
  };
}
