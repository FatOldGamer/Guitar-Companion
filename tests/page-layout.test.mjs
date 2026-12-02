import assert from 'node:assert/strict';
import test from 'node:test';
import { millimetres, pixels } from '../src/editor-preview.mjs';
import {
  createPageLayout,
  globalLayoutChanges,
  readPageLayout,
  renderPageLayout,
} from '../src/renderer/page-layout.mjs';
import { sheetStyleChanges } from '../src/renderer/sheet-appearance.mjs';

function paper(runs) {
  const rows = runs.map(([first, count]) => ({
    dataset: { rowStart: String(first) },
    children: Array.from({ length: count }),
    closest: () => node,
  }));
  const node = { querySelector: () => rows[0], querySelectorAll: () => rows };
  return { node, rows };
}

function fixture() {
  const first = paper([
    [0, 3],
    [3, 3],
  ]);
  const second = paper([[6, 2]]);
  return {
    querySelectorAll: () => [first.node, second.node],
    querySelector: (selector) => (selector.includes('"6"') ? { closest: () => second.rows[0] } : null),
  };
}

const fields = {
  action: (name, label) => `<button data-action="${name}">${label}</button>`,
  input: (_label, name, value) => `<input name="${name}" value="${value}">`,
  select: (_label, name, value) => `<select name="${name}" data-current="${value}"></select>`,
  escape: (value) => String(value),
};
const labels = {
  measureLabel: (index) => `A${index + 1}`,
  measureRangeLabel: (first, last) => `Maten A${first + 1}–A${last + 1}`,
};
const settings = {
  margin: 45,
  systemGap: 18,
  measuresPerLine: 4,
  rowsPerPage: 'auto',
  lineOverrides: [],
  pageOverrides: [],
};

test('page layout tracks the page containing the chosen measure and renders its actual line', () => {
  const sheet = fixture();
  const selection = { page: 1, measure: 6, scope: 'line', split: null };
  const context = readPageLayout(sheet, selection, 1);
  assert.deepEqual(
    { ...context, row: Boolean(context.row) },
    { page: 2, pages: 2, row: true, first: 6, measures: 2, rows: 1 },
  );
  assert.equal(readPageLayout(sheet, { page: 10, measure: null }, 1).page, 2);
  assert.equal(readPageLayout(null, null, 1).first, null);
  const markup = renderPageLayout({ ...settings, fitPages: 2 }, selection, context, fields, labels);
  assert.match(markup, /Geselecteerde regel · Maat A7–A8/);
  assert.match(markup, /data-action="layout-break">Nieuwe regel vanaf maat A8/);
  assert.match(markup, /Volgt het vaste aantal pagina’s/);
  assert.match(markup, /<fieldset disabled>/);
});

test('changing a layout form preserves displayed rounding and commits the correct override anchor', () => {
  const edits = [];
  const selection = { page: 1, measure: 6, scope: 'line', split: 7 };
  const layout = createPageLayout({
    readSheet: fixture,
    readSettings: () => settings,
    readSelection: () => selection,
    readPage: () => 1,
    widgets: { ...fields, get: (form, name) => form.elements[name].value },
    labels,
    edits: { setMeasure: (index) => edits.push(index), setOptions: (...args) => edits.push(args) },
  });
  const shown = {
    measuresPerLine: '4',
    rowsPerPage: 'auto',
    margin: millimetres(settings.margin),
    systemGap: millimetres(settings.systemGap),
  };
  assert.deepEqual(
    globalLayoutChanges(settings, (name) => shown[name]),
    { measuresPerLine: 4, rowsPerPage: 'auto' },
  );
  shown.margin = '15';
  assert.equal(globalLayoutChanges(settings, (name) => shown[name]).margin, pixels(15));
  const control = { value: '2', validity: { valid: true } };
  const form = { dataset: { form: 'layout-line' }, elements: { count: control } };
  layout.updateLayout(form, 'count');
  assert.deepEqual(edits, []);
  control.value = '3';
  layout.updateLayout(form, 'count');
  assert.deepEqual(edits, [
    6,
    [{ lineOverrides: [{ startMeasure: 6, count: 3 }] }, { layoutOnly: true, focusMeasure: 6 }],
  ]);
});

test('sheet style keeps legacy grip defaults and only stores a changed chord-name preference', () => {
  const settings = {
    sheetStyle: 'jazz',
    orientation: 'portrait',
    title: 'Partij',
    subtitle: '',
    chordLegend: true,
    legendOrder: 'appearance',
  };
  const fields = {
    ...settings,
    chordGripDisplay: 'overview',
    chordGripPlacement: 'below',
    titleFont: '',
    textFont: '',
    chordFont: '',
  };
  const read = (name) => fields[name];
  assert.equal(sheetStyleChanges(settings, read, true), null);
  const changed = sheetStyleChanges(settings, read, false);
  assert.equal(changed.chordsOnChangeOnly, false);
  assert.equal(changed.chordGripDisplay, 'overview');
  assert.equal(changed.titleFont, undefined);
  assert.equal(sheetStyleChanges({ ...settings, chordsOnChangeOnly: false }, read, false), null);
});
