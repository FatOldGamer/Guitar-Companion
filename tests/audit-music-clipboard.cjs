'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { controls } = require('./audit-d9.cjs');
const { clickAt, saveEditorProject } = require('./audit-note-insertion.cjs');

const title = 'Proef · Plakken tussen noten en maten';
const control = 2;
const shift = 8;
const bar = (index) => `#sheet .music-bar[data-measure-index="${index}"]`;
const head = (index, beat) =>
  `${bar(index)} svg[data-entry-surface="staff"] [data-entry-note-id][data-entry-beat="${beat}"]`;
const measureButton = (index) => `${bar(index)} [data-select-measure="${index}"]`;
const menu = '#note-insert-menu';
const pivot = 2;
const laterBarStart = 4;
const copiedDuration = 2;
const copiedNotes = [
  [2, 67, 0.5],
  [2.5, 69, 1.5],
];

function fixture() {
  const chords = (symbols) => symbols.map((symbol, index) => ({ beat: [0, 4, 8, 11][index], symbol }));
  const notes = (events) => events.map(([beat, midi, duration]) => ({ beat, duration, midi }));
  return {
    kind: 'guitarist-companion',
    version: 1,
    partId: 'guitar',
    settings: { notation: 'staff' },
    practice: {},
    score: {
      title,
      key: 'C',
      mode: 'major',
      tempo: 100,
      measures: [
        { start: 0, length: 4, numerator: 4, denominator: 4, label: '1' },
        { start: 4, length: 4, numerator: 4, denominator: 4, label: '2', sectionName: 'Brug' },
        { start: 8, length: 3, numerator: 3, denominator: 4, label: '3', text: 'Zacht inzetten' },
        { start: 11, length: 4, numerator: 4, denominator: 4, label: '4' },
      ],
      parts: [
        {
          id: 'guitar',
          name: 'Gitaar',
          instrument: 'guitar',
          tuning: [40, 45, 50, 55, 59, 64],
          notes: notes([
            [0, 60, 1],
            [1, 62, 1],
            [2, 64, 0.5],
            [2.5, 65, 1.5],
            [4, 67, 0.5],
            [4.5, 69, 1.5],
            [6, 71, 1],
            [7, 72, 1],
            [8, 74, 1],
            [9, 76, 1],
            [10, 77, 1],
            [11, 76, 1],
            [12, 77, 1],
            [13, 79, 2],
          ]),
          chords: chords(['C', 'Dm7', 'Em7', 'G7']),
        },
        {
          id: 'piano',
          name: 'Piano',
          instrument: 'other',
          program: 0,
          notes: notes([
            [0, 48, 2],
            [2, 55, 2],
            [4, 50, 1],
            [5, 57, 3],
            [8, 52, 3],
            [11, 55, 4],
          ]),
          chords: chords(['C', 'Dm', 'Em', 'G']),
        },
      ],
    },
  };
}

function summarize({ score }) {
  return {
    measures: score.measures.map(({ start, length, numerator, denominator, sectionName, text }) => ({
      start,
      length,
      numerator,
      denominator,
      sectionName,
      text,
    })),
    parts: Object.fromEntries(
      score.parts.map(({ id, notes, chords }) => [
        id,
        {
          notes: notes.map(({ beat, midi, duration }) => [beat, midi, duration]),
          chords: chords.map(({ beat, symbol }) => [beat, symbol]),
        },
      ]),
    ),
  };
}

const sortedEvents = (rows) => rows.sort((a, b) => a[0] - b[0] || String(a[1]).localeCompare(String(b[1])));
const offsetAfter =
  (point, distance) =>
  ([beat, ...values]) => [beat >= point ? beat + distance : beat, ...values];
const snapshot = async (c, file) => summarize(await saveEditorProject(c, file));

async function selectNotesToCopy(c) {
  await clickAt(c, head(1, 4));
  await clickAt(c, head(1, 4.5), undefined, shift);
  const selected =
    await c.read(`[...document.querySelectorAll('#sheet svg[data-entry-surface="staff"] [data-entry-note-id][aria-pressed=true]')]
      .map(node=>Number(node.dataset.entryBeat)).sort((a,b)=>a-b)`);
  assert.deepEqual(selected, [4, 4.5]);
  await c.key('c', 'KeyC', control);
}

async function undo(c, file, baseline) {
  await c.key('z', 'KeyZ', control);
  assert.deepEqual(
    await snapshot(c, file),
    baseline,
    'Een Ctrl+Z herstelt beide partijen, het ritme en alle maatgrenzen.',
  );
}

function expectedNotePaste(baseline) {
  const active = offsetAfter(pivot, copiedDuration),
    sibling = offsetAfter(laterBarStart, copiedDuration);
  return {
    measures: baseline.measures.map((measure, index) =>
      index
        ? { ...measure, start: measure.start + copiedDuration }
        : { ...measure, length: measure.length + copiedDuration },
    ),
    parts: {
      guitar: {
        notes: sortedEvents([...baseline.parts.guitar.notes.map(active), ...copiedNotes]),
        chords: baseline.parts.guitar.chords.map(active),
      },
      piano: { notes: baseline.parts.piano.notes.map(sibling), chords: baseline.parts.piano.chords.map(sibling) },
    },
  };
}

async function checkNotePastePreview(c, file, baseline) {
  const gap = `${bar(0)} [data-note-insert-before="${pivot}"][data-note-insert-kind="staff"]`;
  const paste = `${menu} ${c.actions('note-insert-paste')}`,
    confirm = `${menu} ${c.actions('note-insert-confirm')}`;
  await clickAt(c, gap);
  await c.until(
    `Boolean(${c.get(paste)}?.checkVisibility() && !${c.get(paste)}.disabled)`,
    'Plak ertussen is zichtbaar in de noteninvoerkeuze',
  );
  assert.match(await c.read(`${c.get(paste)}.textContent`), /Plak ertussen · Ctrl\+Shift\+V/iu);
  await clickAt(c, paste);
  const preview = c.get('[data-note-insert-preview]');
  await c.until(
    `Boolean(${preview}?.checkVisibility() && ${c.get(confirm)}?.checkVisibility())`,
    'Het plakvoorbeeld vraagt bevestiging',
  );
  const text = await c.read(`${preview}.textContent`);
  assert.match(text, /2 kwartnoten/u);
  const moving = await c.read(`[...document.querySelectorAll('${bar(0)} [data-note-insert-moving][data-entry-beat]')]
    .map(node=>Number(node.dataset.entryBeat)).sort((a,b)=>a-b)`);
  assert.deepEqual(moving, [2, 2.5]);
  assert.equal(
    await c.read(`document.querySelectorAll('${bar(0)} svg[data-entry-surface="staff"] [data-entry-note-id]').length`),
    4,
  );
  await c.screenshot('noten-plakken-voorbeeld');
  await clickAt(c, confirm);
  assert.deepEqual(await snapshot(c, file), expectedNotePaste(baseline));
  await c.key('Escape');
  await c.screenshot('noten-tussen-tel-twee-en-drie');
  await undo(c, file, baseline);
  return { preview: text, previewMovingBeats: moving, inserted: copiedNotes, keptSourceNotes: true, undo: true };
}

async function checkKeyboardNotePaste(c, file, baseline) {
  await clickAt(c, head(0, pivot));
  await c.key('V', 'KeyV', control | shift);
  assert.deepEqual(await snapshot(c, file), expectedNotePaste(baseline));
  await c.screenshot('noten-ertussen-met-sneltoets');
  await undo(c, file, baseline);
  return { shortcut: 'Ctrl+Shift+V', attack: pivot, inserted: copiedNotes, undo: true };
}

async function checkCoincidentNotePaste(c, file, baseline) {
  await clickAt(c, head(0, pivot));
  const place = panelAction(c, 'keyboard-paste');
  await c.until(
    `Boolean(${c.get(place)}?.checkVisibility() && !${c.get(place)}.disabled)`,
    'Plak op deze tel is zichtbaar naast Plak ertussen',
  );
  const label = await c.read(`${c.get(place)}.textContent`);
  assert.match(label, /Plak op deze tel · Ctrl\+V/iu);
  assert.ok(await c.read(`Boolean(${c.get(panelAction(c, 'keyboard-paste-between'))}?.checkVisibility())`));
  await c.key('v', 'KeyV', control);
  const expected = {
    ...baseline,
    parts: {
      ...baseline.parts,
      guitar: { ...baseline.parts.guitar, notes: sortedEvents([...baseline.parts.guitar.notes, ...copiedNotes]) },
    },
  };
  assert.deepEqual(
    await snapshot(c, file),
    expected,
    'Plak op deze tel behoudt de oorspronkelijke noten en inzetpunten.',
  );
  await c.key('Escape');
  await c.screenshot('noten-op-dezelfde-tel');
  await undo(c, file, baseline);
  return { shortcut: 'Ctrl+V', label, inserted: copiedNotes, movedExistingNotes: false, undo: true };
}

const measuresSelected = (c) =>
  c.read(
    '[...document.querySelectorAll("#sheet .music-bar[data-selected]")].map(node=>Number(node.dataset.measureIndex))',
  );
const panelAction = (c, id) => `#tool-panel ${c.actions(id)}`;

async function selectMeasureCopy(c, method, partId) {
  await clickAt(c, measureButton(1));
  await clickAt(c, measureButton(2), undefined, shift);
  assert.deepEqual(await measuresSelected(c), [1, 2]);
  if (method === 'toolbar') await clickAt(c, panelAction(c, 'keyboard-copy'));
  else await c.key('c', 'KeyC', control);
  if (partId !== 'guitar') {
    const tab = `#part-tabs ${c.actions(`part-switch:${partId}`)}`;
    await clickAt(c, tab);
    await c.until(`${c.get(tab)}?.getAttribute('aria-selected')==='true'`, 'De bestemmingspartij staat in beeld');
  }
  await clickAt(c, measureButton(2));
  assert.deepEqual(await measuresSelected(c), [2]);
}

function expectedMeasurePaste(baseline, index) {
  const source = baseline.measures.slice(1, 3);
  const from = 4,
    end = 11,
    span = end - from,
    target = baseline.measures[index].start;
  const shifted = baseline.measures.slice(index).map((measure) => ({ ...measure, start: measure.start + span }));
  const copies = source.map((measure) => ({ ...measure, start: measure.start - from + target }));
  const newEvents = (rows) =>
    sortedEvents([
      ...rows.map(offsetAfter(target, span)),
      ...rows
        .filter(([beat]) => from <= beat && beat < end)
        .map(([beat, ...values]) => [beat - from + target, ...values]),
    ]);
  return {
    measures: [...baseline.measures.slice(0, index), ...copies, ...shifted],
    parts: Object.fromEntries(
      Object.entries(baseline.parts).map(([id, { notes, chords }]) => [
        id,
        { notes: newEvents(notes), chords: newEvents(chords) },
      ]),
    ),
  };
}

async function checkMeasurePaste(c, file, baseline, { method, before, partId = 'guitar' }) {
  await selectMeasureCopy(c, method, partId);
  const index = before ? 2 : 3;
  const action = before ? 'keyboard-paste-between' : 'keyboard-paste';
  const button = panelAction(c, action);
  await c.until(
    `Boolean(${c.get(button)}?.checkVisibility() && !${c.get(button)}.disabled)`,
    'Klembordactie voor de geselecteerde maat is zichtbaar en beschikbaar',
  );
  const label = await c.read(
    `${c.get(button)}.getAttribute('aria-label')||${c.get(button)}.title||${c.get(button)}.textContent`,
  );
  assert.match(label, before ? /vóór|ervoor|ertussen/iu : /na|erna/iu);
  assert.match(await c.read(`${c.get(button)}.textContent`),before?/Ctrl\+Shift\+V/u:/Ctrl\+V/u);
  if (method === 'toolbar') await clickAt(c, button);
  else await c.key(before ? 'V' : 'v', 'KeyV', control | (before ? shift : 0));
  const result = await snapshot(c, file);
  assert.deepEqual(result, expectedMeasurePaste(baseline, index));
  assert.equal(await c.read('document.querySelectorAll("#sheet .music-bar").length'), 6);
  await c.screenshot(`twee-maten-${before ? 'voor' : 'na'}-${method}`);
  await undo(c, file, baseline);
  return {
    method,
    partId,
    before,
    label,
    measureLengths: result.measures.map(({ length }) => length),
    alignedParts: 2,
    undo: true,
  };
}

async function runAuditMusicClipboard({ app, win, dialog, output }) {
  const c = controls(win, output),
    originalOpen = dialog.showOpenDialog;
  const report = { status: 'running', version: app.getVersion(), packaged: app.isPackaged, visible: win.isVisible() };
  try {
    win.setContentSize(1424, 921);
    if (process.argv.includes('--visible-tool-windows')) win.show();
    report.visible = win.isVisible();
    c.wc.debugger.attach('1.3');
    const file = path.join(output, 'proef-plakken.guitarist'),
      original = fixture();
    await fs.writeFile(file, JSON.stringify(original));
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    await c.click(c.actions('d5-project-menu'));
    await c.click('dialog[open] [value=open-project]');
    await c.until(
      `${c.get('.workspace-title h1')}?.textContent===${JSON.stringify(title)}`,
      'Het proefstuk is geopend',
    );
    await c.click(c.actions('station:write'));
    const baseline = summarize(original);
    await selectNotesToCopy(c);
    report.previewNotes = await checkNotePastePreview(c, file, baseline);
    report.keyboardNotes = await checkKeyboardNotePaste(c, file, baseline);
    report.keyboardCoincidentNotes = await checkCoincidentNotePaste(c, file, baseline);
    report.keyboardMeasuresAfter = await checkMeasurePaste(c, file, baseline, { method: 'keyboard', before: false });
    report.keyboardMeasuresBefore = await checkMeasurePaste(c, file, baseline, { method: 'keyboard', before: true });
    report.toolbarMeasures = await checkMeasurePaste(c, file, baseline, {
      method: 'toolbar',
      before: true,
      partId: 'piano',
    });
    await clickAt(c, `#part-tabs ${c.actions('part-switch:guitar')}`);
    await clickAt(c,head(0,0));
    await c.screenshot('maatnummer-bereikbaar-met-geselecteerde-noot');
    await clickAt(c,measureButton(0));
    assert.deepEqual(await measuresSelected(c),[0]);
    assert.deepEqual(await snapshot(c,file),baseline,'Een aanwijsklik op het maatnummer verschuift geen noot.');
    await c.key('Escape');
    await c.read('document.querySelector("#music-sheet").focus()');
    await c.key('c','KeyC',control);
    await c.until(`${c.get('#notice')}?.textContent.includes('Selecteer eerst noten of een maat')`,'Zonder selectie geeft Ctrl+C een hint');
    report.measureNumberSafe=true;
    report.copyWithoutSelectionHint=true;
    report.status = 'passed';
  } catch (error) {
    report.status = 'failed';
    report.error = error.stack;
    await c.screenshot('fout').catch(() => {});
  } finally {
    dialog.showOpenDialog = originalOpen;
    if (c.wc.debugger.isAttached()) c.wc.debugger.detach();
    await fs.writeFile(path.join(output, 'audit-music-clipboard.json'), JSON.stringify(report, null, 2) + '\n');
  }
  return report.status === 'passed' ? 0 : 1;
}

module.exports = { runAuditMusicClipboard };
