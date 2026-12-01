import { setLayoutOverride } from '../arrangement.mjs';
import { layoutScopeTabs, millimetres, pixels } from '../editor-preview.mjs';

export const layoutUnits = Object.freeze({ margin: [24, 100], systemGap: [7, 34] });

export function readPageLayout(sheet, selection, currentPage) {
  const papers = [...(sheet?.querySelectorAll('.paper') ?? [])];
  const selected = selection?.measure;
  let row =
    selected == null
      ? null
      : sheet?.querySelector(`.music-bar[data-measure-index="${selected}"]`)?.closest('.music-line');
  const page = row
    ? papers.indexOf(row.closest('.paper')) + 1
    : Math.min(selection?.page ?? currentPage, papers.length) || 1;
  const paper = papers[page - 1];
  row ??= paper?.querySelector('.music-line');
  return {
    page,
    pages: papers.length,
    row,
    first: row ? Number(row.dataset.rowStart) : null,
    measures: row?.children.length ?? 0,
    rows: paper?.querySelectorAll('.music-line').length ?? 0,
  };
}

function layoutDistance(label, name, value) {
  const [min, max] = layoutUnits[name].map(millimetres);
  return `<label class="field"><span>${label}</span><span class="layout-distance"><input name="${name}" type="number" value="${millimetres(value).toFixed(1)}" min="${min}" max="${max}" step="0.1" required aria-describedby="layout-units"><span aria-hidden="true">mm</span></span></label>`;
}

function layoutState(id, custom, text) {
  return `<p id="${id}" class="layout-origin"${custom ? ' data-custom' : ''}>${text || (custom ? 'Eigen instelling' : 'Volgt de standaardindeling')}</p>`;
}

function resetButton(escape, name, label, enabled) {
  return `<button type="button" class="button text-button" data-action="${name}" ${enabled ? '' : 'disabled'}>${escape(label)}</button>`;
}

function sheetFields(settings, { input, select }) {
  const rows = [['auto', 'Automatisch'], ...Array.from({ length: 32 }, (_, i) => String(i + 1))];
  return `<div class="fields">${input('Maten per regel', 'measuresPerLine', settings.measuresPerLine, 1, 32)}${select('Max. regels per pagina', 'rowsPerPage', settings.rowsPerPage, rows)}</div>
    <div class="fields">${layoutDistance('Paginamarge', 'margin', settings.margin)}${layoutDistance('Ruimte tussen muzieksystemen', 'systemGap', settings.systemGap)}</div>
    <span id="layout-units" hidden>Millimeters</span>`;
}

function lineFields(
  settings,
  selection,
  { row, first, measures },
  { input, select, action, escape },
  { measureLabel, measureRangeLabel },
) {
  if (first == null)
    return '<p id="layout-selected-line" class="layout-target" aria-live="polite">Kies een muziekregel in het voorbeeld</p>';
  const line = settings.lineOverrides.find((item) => item.startMeasure === first);
  const ownBreak = settings.lineBreaks?.includes(first);
  const custom = Boolean(line || ownBreak);
  const breakOptions = Array.from({ length: Math.max(0, measures - 1) }, (_, i) => [
    first + i + 1,
    `Maat ${measureLabel(first + i + 1)}`,
  ]);
  const split = breakOptions.some(([index]) => index === selection.split) ? selection.split : breakOptions[0]?.[0];
  const lineFit =
    line?.count > measures
      ? `Gevraagd: ${line.count}. Er passen ${measures} maten op deze regel met deze indeling.`
      : row?.dataset.rowScale
        ? `Deze regel staat op ${Math.round(Number(row.dataset.rowScale) * 100)}% om binnen de marge te passen.`
        : '';
  return `<p id="layout-selected-line" class="layout-target" aria-live="polite">Geselecteerde regel · ${escape(measureRangeLabel(first, first + measures - 1).replace(/^Maten /, 'Maat '))}</p>
    ${layoutState('layout-line-state', custom)}
    ${input('Maten op deze regel', 'count', line?.count ?? measures, 1, 32)}
    <p id="layout-line-result" class="hint" role="status">${lineFit}</p>
    ${resetButton(escape, 'reset-line', `Herstel standaard voor regel vanaf maat ${measureLabel(first)}`, custom)}
    ${breakOptions.length ? `<div class="layout-break">${select('Regel afbreken vóór', 'breakMeasure', split, breakOptions)}${action('layout-break', `Nieuwe regel vanaf maat ${measureLabel(split)}`)}</div>` : ''}
    ${ownBreak && !line ? resetButton(escape, 'remove-layout-break', `Verwijder regelafbreking vóór maat ${measureLabel(first)}`, true) : ''}`;
}

function pageFields(settings, { page, pages, rows }, { input, select, escape }) {
  const customPage = !settings.fitPages && settings.pageOverrides.find((item) => item.page === page);
  return `<p class="layout-target">Geselecteerde pagina · ${page}</p>
    ${layoutState('layout-page-state', Boolean(customPage), settings.fitPages ? 'Volgt het vaste aantal pagina’s' : '')}
    ${select(
      'Kies een pagina',
      'page',
      page,
      Array.from({ length: pages }, (_, i) => [i + 1, `Pagina ${i + 1}`]),
    )}
    <fieldset ${settings.fitPages || !rows ? 'disabled' : ''}>${input('Aantal regels op deze pagina', 'count', customPage?.count ?? (rows || 1), 1, 32)}
    <p id="layout-page-result" class="hint" role="status">${customPage?.count > rows ? `Gevraagd: ${customPage.count}. Er staan ${rows} regels op deze pagina.` : ''}</p>
    ${resetButton(escape, 'reset-page', `Herstel standaard voor pagina ${page}`, Boolean(customPage))}</fieldset>
    ${settings.fitPages ? '<p class="hint">Kies Automatisch bij paginavulling in Weergave en afmetingen om afzonderlijke pagina’s aan te passen.</p>' : !rows ? '<p class="hint">Op deze pagina staan alleen akkoordgrepen.</p>' : ''}`;
}

export function renderPageLayout(settings, selection, context, widgets, labels) {
  const { page, pages, first, measures } = context;
  const { scope } = selection;
  const { escape } = widgets;
  const { measureLabel } = labels;
  const panel = (id) =>
    `id="layout-panel-${id}" class="editor-layout-panel" role="tabpanel" aria-labelledby="layout-scope-${id}" ${scope !== id ? 'hidden' : ''}`;
  const captions = {
    sheet: String(pages),
    page: `${page}/${pages}`,
    line:
      first == null
        ? '–'
        : escape(measures === 1 ? measureLabel(first) : `${measureLabel(first)}–${measureLabel(first + measures - 1)}`),
  };
  return `${layoutScopeTabs(scope, captions)}
    <form data-form="layout" ${panel('sheet')}>${sheetFields(settings, widgets)}</form>
    <form data-form="layout-line" ${panel('line')}>${lineFields(settings, selection, context, widgets, labels)}</form>
    <form data-form="layout-page" ${panel('page')}>${pageFields(settings, context, widgets)}</form>`;
}

export function globalLayoutChanges(settings, read) {
  const changes = {};
  for (const name of ['measuresPerLine', 'rowsPerPage']) {
    const value = read(name);
    changes[name] = value === 'auto' ? 'auto' : Number(value);
  }
  for (const [name, [min, max]] of Object.entries(layoutUnits)) {
    const value = Number(read(name));
    if (value !== millimetres(settings[name])) changes[name] = Math.max(min, Math.min(max, pixels(value)));
  }
  return changes;
}

function updateOverride(line, control, context, settings, selection, { setMeasure, setOptions }) {
  const { first, page, measures, rows } = context;
  const index = line ? first : page;
  const key = line ? 'lineOverrides' : 'pageOverrides';
  const anchor = line ? 'startMeasure' : 'page';
  const count = Number(control.value);
  const oldCount = settings[key].find((row) => row[anchor] === index)?.count;
  if (index == null || count === (oldCount ?? (line ? measures : rows))) return;
  if (line) {
    selection.measure = index;
    setMeasure(index);
  } else Object.assign(selection, { page, measure: null, split: null });
  setOptions(
    { [key]: setLayoutOverride(settings[key], anchor, index, count) },
    {
      layoutOnly: true,
      ...(line ? { focusMeasure: index } : { focusPage: index }),
    },
  );
}

export function createPageLayout({ readSheet, readSettings, readSelection, readPage, widgets, labels, edits }) {
  const layoutContext = () => readPageLayout(readSheet(), readSelection(), readPage());
  const layoutControls = () => renderPageLayout(readSettings(), readSelection(), layoutContext(), widgets, labels);

  function updateLayout(form, name) {
    const type = form.dataset.form;
    const control = form.elements[name];
    if (!control.validity.valid) {
      control.reportValidity();
      return;
    }
    const settings = readSettings();
    if (type === 'layout') {
      if (!form.checkValidity()) return;
      const values = globalLayoutChanges(settings, (field) => widgets.get(form, field));
      if (Object.entries(values).some(([key, value]) => settings[key] !== value)) {
        edits.setOptions(values, { layoutOnly: true, draftForm: form });
      }
      return;
    }
    const line = type === 'layout-line';
    if (line && name === 'breakMeasure') return edits.selectBreak(Number(control.value));
    if (!line && name === 'page') return edits.selectPage(Number(control.value));
    updateOverride(line, control, layoutContext(), settings, readSelection(), edits);
  }
  return { layoutContext, layoutControls, updateLayout };
}
