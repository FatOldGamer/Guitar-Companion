'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { controls } = require('./audit-d9.cjs');

const title = 'Proef · Een vijfde kwartnoot';
const control = 2;
const menu = '#note-insert-menu';
const pivot = 2;
const bar = (index) => `#sheet .music-bar[data-measure-index="${index}"]`;
const head = (index) => `${bar(index)} svg[data-entry-surface="staff"] [data-entry-note-id]`;
const gap = `${bar(0)} [data-note-insert-before="${pivot}"][data-note-insert-kind="staff"]`;

function fixture() {
  const measures = Array.from({ length: 3 }, (_, index) => ({
    start: 4 * index,
    length: 4,
    numerator: 4,
    denominator: 4,
    label: String(index + 1),
  }));
  const notes = (groups) => groups.flat().map((midi, beat) => ({ beat, duration: 1, midi }));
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
      measures,
      parts: [
        {
          id: 'guitar',
          name: 'Gitaar',
          instrument: 'guitar',
          tuning: [40, 45, 50, 55, 59, 64],
          notes: notes([
            [60, 62, 64, 65],
            [67, 69, 71, 72],
            [74, 76, 77, 79],
          ]),
          chords: [
            { beat: 0, symbol: 'C' },
            { beat: 4, symbol: 'G' },
            { beat: 8, symbol: 'C' },
          ],
        },
        {
          id: 'piano',
          name: 'Piano',
          instrument: 'other',
          program: 0,
          notes: notes([
            [48, 50, 52, 53],
            [55, 57, 59, 60],
            [62, 64, 65, 67],
          ]),
          chords: [],
        },
      ],
    },
  };
}

function summarize({ score }) {
  return {
    measures: score.measures.map(({ start, length, numerator, denominator }) => [
      start,
      length,
      numerator,
      denominator,
    ]),
    parts: Object.fromEntries(
      score.parts.map(({ id, notes, chords }) => [
        id,
        {
          notes: notes
            .map(({ beat, midi, duration }) => [beat, midi, duration])
            .sort((a, b) => a[0] - b[0] || a[1] - b[1]),
          chords: chords.map(({ beat, symbol }) => [beat, symbol]),
        },
      ]),
    ),
  };
}

async function clickAt(c, selector, fractions = [0.5, 0.35, 0.65], modifiers = 0) {
  const point = await c.read(`(() => {
    const node=${c.get(selector)};
    if (!node) return null;
    node.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    const rect=node.getBoundingClientRect();
    for (const fraction of ${JSON.stringify(fractions)}) {
      const current={x:rect.left+rect.width/2,y:rect.top+rect.height*fraction};
      if(node.contains(document.elementFromPoint(current.x,current.y)))return current;
    }
    return null;
  })()`);
  assert.ok(point, `Geen aanwijsklik mogelijk voor ${selector}`);
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await c.wc.debugger.sendCommand('Input.dispatchMouseEvent', {
      type,
      ...point,
      button: type === 'mouseMoved' ? 'none' : 'left',
      clickCount: 1,
      modifiers,
    });
  }
  await c.frame();
  return point;
}

const projectedNotes = (index) =>
  `[...new Set([...document.querySelectorAll(${JSON.stringify(head(index))})].map(node=>node.dataset.entryNoteId))].length`;

async function saveEditorProject(c, file) {
  await c.key('s', 'KeyS', control);
  await c.until(
    `!${c.get('#busy-strip')} && ${c.get('#project-state')}?.textContent.trim()==='Opgeslagen'`,
    'Het proefproject is opgeslagen en de werkruimte is weer actief',
  );
  return JSON.parse(await fs.readFile(file, 'utf8'));
}

async function saveSnapshot(c, file) {
  return summarize(await saveEditorProject(c, file));
}

async function activateGap(c) {
  assert.equal(
    await c.read(`getComputedStyle(${c.get(gap)}).stroke`),
    'none',
    'Het klikgebied tekent geen extra kader op de notenbalk.',
  );
  const hit = await clickAt(c, gap);
  const coordinates = await c.read(`[...document.querySelectorAll(${JSON.stringify(head(0))})]
    .filter(node=>[1,2].includes(Number(node.dataset.entryBeat)))
    .map(node=>({beat:Number(node.dataset.entryBeat),x:node.getBoundingClientRect().left+node.getBoundingClientRect().width/2}))
    .sort((a,b)=>a.beat-b.beat)`);
  assert.deepEqual(
    coordinates.map((item) => item.beat),
    [1, 2],
  );
  assert.ok(coordinates[0].x < hit.x && hit.x < coordinates[1].x, 'De klik ligt tussen de tweede en derde kwartnoot.');
  await c.until(`Boolean(${c.get(menu)}?.checkVisibility())`, 'De noteninvoerkeuze verschijnt bij de aanwijsklik');
  const place = `${menu} ${c.actions('note-insert-here')}`;
  const time = `${menu} ${c.actions('note-insert-time')}`;
  assert.match(await c.read(`${c.get(place)}?.textContent.trim()`), /Plaats op deze tel/iu);
  assert.match(await c.read(`${c.get(time)}?.textContent.trim()`), /Voeg tijd in/iu);
  assert.match(await c.read(`${c.get(`${menu} [data-note-insert-position]`)}?.textContent`), /Maat 1 · tel 3/u);
  assert.equal(await c.read(`${c.get(`${menu} [name=duration]`)}.value`), '1');
  const pitch = Number(await c.read(`${c.get(`${menu} [name=pitch]`)}.value`));
  assert.equal(await c.read(projectedNotes(0)), 4, 'De keuze laat het aantal noten voor bevestiging gelijk.');
  return { place, time, pitch };
}

function oneAddedNote(actual, existing) {
  const noteKey = (row) => JSON.stringify(row);
  const remaining = actual.slice();
  for (const note of existing) {
    const match = remaining.findIndex((candidate) => noteKey(candidate) === noteKey(note));
    assert.ok(match >= 0, `Bestaande noot ontbreekt op start, toon of duur: ${noteKey(note)}`);
    remaining.splice(match, 1);
  }
  assert.equal(remaining.length, 1);
  const [entry] = remaining;
  assert.equal(entry[0], pivot);
  assert.equal(entry[2], 1, 'De ingevoegde noot is een volledige kwartnoot.');
  return entry;
}

async function undo(c, file, baseline) {
  await c.key('z', 'KeyZ', control);
  assert.deepEqual(await saveSnapshot(c, file), baseline, 'Een Ctrl+Z herstelt beide partijen en de maatindeling.');
  assert.equal(await c.read(projectedNotes(0)), 4);
  assert.equal(await c.read(`Boolean(${c.get(`${bar(0)}[data-measure-rhythm]`)})`), false);
}

async function checkCancelAndPlace(c, file, baseline) {
  await activateGap(c);
  await c.screenshot('keuze-bij-derde-tel');
  await c.key('Escape');
  await c.until(`!${c.get(menu)}?.checkVisibility()`, 'Escape sluit de noteninvoerkeuze');
  assert.deepEqual(await saveSnapshot(c, file), baseline);
  const { place, pitch } = await activateGap(c);
  await clickAt(c, place);
  const placed = await saveSnapshot(c, file);
  assert.deepEqual(placed.measures, baseline.measures);
  assert.deepEqual(placed.parts.piano, baseline.parts.piano);
  assert.deepEqual(placed.parts.guitar.chords, baseline.parts.guitar.chords);
  const inserted = oneAddedNote(placed.parts.guitar.notes, baseline.parts.guitar.notes);
  assert.equal(inserted[1], pitch, 'De ingevoegde toon komt overeen met de keuze in het venster.');
  assert.equal(await c.read(projectedNotes(0)), 5, 'Dezelfde tel behoudt de oorspronkelijke noot én de nieuwe noot.');
  assert.equal(
    await c.read(`Boolean(${c.get(`${bar(0)}[data-measure-rhythm]`)})`),
    false,
    'Samenklinkende kwartnoten rekken de maat niet op.',
  );
  await c.screenshot('kwartnoot-op-dezelfde-tel');
  await undo(c, file, baseline);
  return { escapeUnchanged: true, inserted, sameBeat: true, undo: true };
}

async function rhythmMarker(c, index, mode) {
  const target = `${bar(index)}[data-measure-rhythm="${mode}"]`;
  await c.until(`Boolean(${c.get(target)}?.checkVisibility())`, `Zichtbare ritmemarkering in maat ${index + 1}`);
  const marker = await c.read(`(() => {
    const node=${c.get(target)};
    const positive=color=>{const [r,g,b,a=1]=color.match(/[\\d.]+/g)?.map(Number)??[];return r>g+18&&r>b+18&&a>0.05;};
    const style=getComputedStyle(node,'::before');
    const outline=style.content!=='none'&&style.visibility==='visible'&&parseFloat(style.borderTopWidth)>=1&&positive(style.borderTopColor);
    return {amount:Number(node.dataset.measureRhythmAmount),outline,color:style.borderTopColor};
  })()`);
  assert.equal(marker.amount, 1, 'De visuele waarschuwing geeft één kwart tel aan.');
  assert.ok(marker.outline, `De maat heeft een zichtbare rode rand. Aangetroffen kleur: ${marker.color}`);
  return marker;
}

async function previewTime(c) {
  const { time } = await activateGap(c);
  await clickAt(c, time);
  const confirm = `${menu} ${c.actions('note-insert-confirm')}`;
  const preview = c.get('[data-note-insert-preview]');
  await c.until(`Boolean(${preview}?.checkVisibility())`, 'Het ritmevoorbeeld is zichtbaar');
  const text = await c.read(`${preview}.textContent`);
  assert.match(text, /Latere maten schuiven 1 kwarttel/u);
  assert.match(text, /Deze maat krijgt 1 kwarttel te veel/u);
  await c.until(`Boolean(${c.get(confirm)}?.checkVisibility())`, 'Tijd invoegen vraagt een aparte bevestiging');
  const moving = await c.read(`[...document.querySelectorAll(${JSON.stringify(head(0) + '[data-note-insert-moving]')})]
    .map(node=>Number(node.dataset.entryBeat)).sort((a,b)=>a-b)`);
  assert.deepEqual(moving, [2, 3], 'Voorbeeld markeert alleen de twee verschuivende noten in deze maat.');
  assert.equal(await c.read(projectedNotes(0)), 4, 'Het voorbeeld heeft de partituur nog niet gewijzigd.');
  return { confirm, text, moving };
}

async function checkInsertTime(c, file, baseline, placed) {
  await previewTime(c);
  await c.key('Escape');
  assert.equal(await c.read('document.querySelectorAll("#sheet [data-note-insert-moving]").length'), 0);
  assert.deepEqual(await saveSnapshot(c, file), baseline);
  const { confirm, text, moving } = await previewTime(c);
  await c.screenshot('invoegen-voorbeeld');
  await clickAt(c, confirm);
  const actual = await saveSnapshot(c, file);
  const shift =
    (from) =>
    ([beat, ...values]) => [beat >= from ? beat + 1 : beat, ...values];
  assert.deepEqual(actual.measures, [
    [0, 5, 4, 4],
    [5, 4, 4, 4],
    [9, 4, 4, 4],
  ]);
  const inserted = oneAddedNote(actual.parts.guitar.notes, baseline.parts.guitar.notes.map(shift(pivot)));
  assert.deepEqual(inserted, placed, 'De twee opties gebruiken dezelfde gekozen toonhoogte.');
  assert.deepEqual(actual.parts.guitar.chords, baseline.parts.guitar.chords.map(shift(pivot)));
  assert.deepEqual(actual.parts.piano.notes, baseline.parts.piano.notes.map(shift(4)));
  assert.equal(await c.read(projectedNotes(0)), 5, 'Alle vijf kwartnoten zijn in de oorspronkelijke maat te zien.');
  const marker = await rhythmMarker(c, 0, 'over');
  await c.key('Escape');
  await c.screenshot('vijf-kwartnoten-in-een-maat');
  await undo(c, file, baseline);
  return {
    inserted,
    preview: { text, moving, cancelUnchanged: true },
    changedMeasureLengths: actual.measures,
    marker,
    undo: true,
  };
}

async function checkUnderfill(c, file, baseline) {
  await clickAt(c, `${head(1)}[data-entry-beat="7"]`);
  await c.key('Delete');
  const actual = await saveSnapshot(c, file);
  assert.deepEqual(actual.measures, baseline.measures);
  assert.deepEqual(actual.parts.piano, baseline.parts.piano);
  assert.deepEqual(
    actual.parts.guitar.notes,
    baseline.parts.guitar.notes.filter(([beat]) => beat !== 7),
  );
  assert.equal(await c.read(projectedNotes(1)), 3);
  const marker = await rhythmMarker(c, 1, 'under');
  await c.screenshot('drie-kwartnoten-in-een-maat');
  await clickAt(c, `${bar(1)} [data-entry-kind="staff"][data-entry-beat="7"]:not([data-entry-note-id])`);
  await c.key('r', 'KeyR');
  assert.deepEqual(
    await saveSnapshot(c, file),
    actual,
    'Een rust vult het ritme zonder de gewiste noot terug te zetten.',
  );
  const project = JSON.parse(await fs.readFile(file, 'utf8'));
  const rests = (project.score.parts[0].measures ?? project.score.measures)[1].rhythmRests;
  assert.ok(rests?.some((rest) => rest.offset === 3 && rest.duration === 1 && rest.partId === 'guitar'));
  assert.equal(await c.read(`Boolean(${c.get(`${bar(1)}[data-measure-rhythm]`)})`), false);
  await c.screenshot('kwartnoot-vervangen-door-rust');
  await c.key('z', 'KeyZ', control);
  await rhythmMarker(c, 1, 'under');
  await undo(c, file, baseline);
  assert.equal(await c.read(`Boolean(${c.get(`${bar(1)}[data-measure-rhythm]`)})`), false);
  return { deletedOneQuarter: true, restoredWidthWithRest: true, marker, undo: true };
}

async function runAuditNoteInsertion({ app, win, dialog, output }) {
  const c = controls(win, output);
  const originalOpen = dialog.showOpenDialog;
  const report = { status: 'running', version: app.getVersion(), packaged: app.isPackaged, visible: win.isVisible() };
  try {
    win.setContentSize(1424, 921);
    if (process.argv.includes('--visible-tool-windows')) win.show();
    report.visible = win.isVisible();
    c.wc.debugger.attach('1.3');
    const file = path.join(output, 'proef-kwartnoten.guitarist'),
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
    assert.equal(await c.read(projectedNotes(0)), 4);
    report.place = await checkCancelAndPlace(c, file, baseline);
    report.insert = await checkInsertTime(c, file, baseline, report.place.inserted);
    report.underfill = await checkUnderfill(c, file, baseline);
    report.status = 'passed';
  } catch (error) {
    report.status = 'failed';
    report.error = error.stack;
    await c.screenshot('fout').catch(() => {});
  } finally {
    dialog.showOpenDialog = originalOpen;
    if (c.wc.debugger.isAttached()) c.wc.debugger.detach();
    await fs.writeFile(path.join(output, 'audit-note-insertion.json'), JSON.stringify(report, null, 2) + '\n');
  }
  return report.status === 'passed' ? 0 : 1;
}

module.exports = { clickAt, runAuditNoteInsertion, saveEditorProject };
