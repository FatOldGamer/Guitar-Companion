'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createRequire } = require('node:module');
const { setTimeout: delay } = require('node:timers/promises');
const { pathToFileURL } = require('node:url');
const { controls, fixture } = require('./audit-d9.cjs');
const { auditChordReminders } = require('./audit-d34-chord-labels.cjs');

const title = 'Proef · Twaalf akkoorden en één herhaling';
const chordNames = ['C7', 'Am', 'F', 'G7', 'Dm', 'Em', 'A7', 'D7', 'E7', 'F7', 'Bb', 'Gm'];
const preference = '[data-action="chord-changes-only"]';
const stylePreference = '#sheet-dialog[open] [name="chordsOnChangeOnly"]';
const gripChoice = (index) => `[data-p-action="arrangement-grip:${index}:0"]`;

function probeMusic() {
  const music = fixture();
  music.score.title = title;
  music.settings.chordGripDisplay = 'inline';
  const guitar = music.score.parts[0];
  guitar.chords = chordNames.map((symbol, index) => ({ symbol, beat: index * 4 }));
  guitar.chords.splice(1, 0, { symbol: 'C7', beat: 2 });
  return music;
}

async function openProject(c, projectTitle = title) {
  await c.read('document.activeElement?.blur()');
  await c.key('o', 'KeyO', 2);
  const header = `document.querySelector('.workspace-title h1')?.textContent === ${JSON.stringify(projectTitle)}`;
  const confirm = '[value="open"]';
  await c.until(`(${header}) || Boolean(${c.get('dialog[open] ' + confirm)})`, 'Testproject kan worden geopend');
  if (await c.read(`Boolean(${c.get('dialog[open] ' + confirm)})`)) await c.click('dialog[open] ' + confirm);
  await c.until(header, 'Testproject is open');
}

async function choiceState(c) {
  return c.read(`({
    heading:document.querySelector('[data-p-grip-position]')?.textContent,
    open:[...document.querySelectorAll('[data-p-arrangement-group][open]')].map(node=>+node.dataset.pArrangementGroup),
    focus:document.activeElement?.dataset.pAction,
    pane:document.querySelector('[data-p-sheet]')?'compare':'gallery',
    chosen:[...document.querySelectorAll('[data-p-grip-state="chosen"]')].map(node=>+node.dataset.pGrip)
  })`);
}

async function checkGallery(c) {
  await c.click(c.actions('station:chords'));
  await c.click('#sheet [data-entry-kind="staff"][data-entry-note-id]');
  await c.key('G', 'KeyG', 10);
  await c.until(`Boolean(${c.get(gripChoice(0))})`, 'Grepen voor alle twaalf akkoordnamen worden getoond');
  const choices = [];
  for (let index = 0; index < chordNames.length; index += 1) {
    await c.click(gripChoice(index));
    const active = Math.min(index + 1, chordNames.length - 1);
    const state = await choiceState(c);
    assert.equal(state.heading, `Akkoord ${active + 1} van 12`);
    assert.deepEqual(state.open, [active]);
    assert.equal(state.focus, `arrangement-grip:${active}:0`);
    assert.equal(state.pane, 'gallery');
    assert.deepEqual(state.chosen, Array.from({length:index+1}, (_unused, i) => i));
    choices.push(state);
    if (index === 4) {
      await c.key('z', 'KeyZ', 2);
      const restored = await choiceState(c);
      assert.deepEqual(restored.open, [4]);
      assert.equal(restored.focus, 'arrangement-grip:4:0');
      assert.equal(await c.read(`${c.get(gripChoice(4))}.getAttribute('aria-pressed')`), 'false');
      await c.screenshot('e1-greep-vijf-ongedaan');
      await c.click(gripChoice(4));
    }
  }
  await c.key('ArrowRight');
  assert.deepEqual((await choiceState(c)).open, [11]);
  await c.screenshot('e1-laatste-akkoord-blijft-open');
  await c.click('[data-p-action="gallery:group:2"]');
  await c.key('Enter');
  assert.deepEqual((await choiceState(c)).open, [3]);
  assert.equal((await choiceState(c)).focus, 'arrangement-grip:3:0');
  await c.click('[data-p-action="step:compare"]');
  await c.until(`Boolean(${c.get('dialog[open] [data-p-sheet]')})`, 'Vergelijken blijft beschikbaar op verzoek');
  await c.click('dialog[open] [data-p-action="close"]');
  return { chords:chordNames, choices, undoReturnsTo:5, manualJumpContinuesAt:4, compareOnDemand:true };
}

function marks(c) {
  const first = '#sheet [data-measure-index="0"]';
  return c.read(`({
    names:[...document.querySelectorAll('${first} .chord-symbol')].map(node=>node.dataset.chordSymbol),
    grips:[...document.querySelectorAll('${first} .inline-chord-grip')].map(node=>Number(node.dataset.gripBeat))
  })`);
}

async function exportPdf(c, app, dialog, output, slug, expected) {
  const filename = path.join(output, slug + '.pdf');
  dialog.showSaveDialog = async () => ({ canceled:false, filePath:filename });
  const save = '#output-dialog[open] [data-output-save]:not(:disabled)';
  await c.click('#tool-panel [data-action="export-dialog:pdf"]');
  await c.until(`Boolean(${c.get(save)})`, 'PDF-voorvertoning gereed');
  await c.screenshot(slug);
  await c.click(save);
  let bytes;
  for (let attempt = 0; attempt < 160 && !bytes; attempt += 1) {
    bytes = await fs.readFile(filename).catch(() => undefined);
    if (!bytes) await delay(50);
  }
  assert.equal(bytes?.subarray(0, 4).toString(), '%PDF');
  const loader = app.isPackaged ? createRequire(path.join(process.resourcesPath,'pdf-runtime','package.json')) : require;
  const { getDocument, OPS } = await import(pathToFileURL(loader.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href);
  const task = getDocument({ data:new Uint8Array(bytes), disableFontFace:true, useSystemFonts:false, verbosity:0 });
  try {
    const pdf = await task.promise;
    const printed = [], shapeCounts = [];
    for (let index = 1; index <= pdf.numPages; index++) {
      const page = await pdf.getPage(index);
      const [content, operators] = await Promise.all([page.getTextContent(),page.getOperatorList()]);
      printed.push(content.items.flatMap(({str})=>str?.trim().split(/\s+/).filter(symbol=>/^[CFG]7$/u.test(symbol))??[]));
      shapeCounts.push(operators.fnArray.filter(operation=>operation===OPS.constructPath).length);
    }
    const repetitions = printed[0].filter(symbol=>symbol==='C7').length;
    if (expected !== undefined) assert.equal(repetitions, expected, 'De eerste PDF-pagina bevat het verwachte aantal C7-symbolen.');
    return { file:path.basename(filename), pages:pdf.numPages, repetitions,
      drawingPaths:shapeCounts[0],printed,shapeCounts };
  } finally { await task.destroy(); }
}

async function checkPreference(c, app, dialog, output, filename) {
  const pressed = () => c.read(`${c.get(preference)}.getAttribute('aria-pressed')`);
  const checked = () => c.read(`${c.get(stylePreference)}.checked`);
  await c.click(c.actions('station:chords'));
  assert.equal(await pressed(), 'true');
  assert.equal(await c.read(`${c.get(preference)}.getAttribute('aria-label')`), 'Akkoordnamen en grepen alleen bij wisselingen');
  const one = { names:['C7'], grips:[0] }, two = { names:['C7','C7'], grips:[0,2] };
  assert.deepEqual(await marks(c), one);
  await c.screenshot('e2-akkoorden-standaard');
  await c.click(preference);
  assert.equal(await pressed(), 'false');
  assert.deepEqual(await marks(c), two);
  const save = '.workspace-top-actions [data-action="save-project"]';
  await c.click(save);
  await c.until('document.querySelector("#notice")?.textContent.includes("Bewaard")', 'Expliciet uit is opgeslagen');
  const saved = JSON.parse(await fs.readFile(filename, 'utf8'));
  assert.equal(saved.settings.chordsOnChangeOnly, false);
  await openProject(c);
  await c.click(c.actions('station:chords'));
  assert.equal(await pressed(), 'false');
  assert.deepEqual(await marks(c), two);
  await c.click(c.actions('station:output'));
  const allPdf = await exportPdf(c, app, dialog, output, 'e2-pdf-alle-akkoorden', 2);
  await c.click('#tool-panel [data-action="sheet-dialog:style"]');
  assert.equal(await checked(), false);
  const label = await c.read(`${c.get(stylePreference)}.closest('label').textContent.trim()`);
  assert.equal(label, 'Akkoordnamen en grepen alleen bij wisselingen');
  await c.click(stylePreference);
  assert.equal(await checked(), true);
  await c.screenshot('e2-bladstijl-wisselingen');
  await c.click('#sheet-dialog[open] [data-action="sheet-dialog-close"]');
  await c.until(`!document.querySelector('#sheet-dialog[open]')`, 'Bladstijl is gesloten');
  const changesPdf = await exportPdf(c, app, dialog, output, 'e2-pdf-alleen-wisselingen', 1);
  assert.ok(allPdf.drawingPaths > changesPdf.drawingPaths, 'De PDF met beide akkoordgrepen bevat extra diagrampaden.');
  await c.click(c.actions('station:chords'));
  assert.equal(await pressed(), 'true');
  assert.deepEqual(await marks(c), one);
  return { default:one, explicitFalse:two, reopenedFalse:true, bothControlsShareSetting:true, allPdf, changesPdf };
}

async function runAuditD32Chords({ win, app, dialog, output }) {
  const c = controls(win, output);
  const originalOpen = dialog.showOpenDialog, originalSave = dialog.showSaveDialog;
  win.setContentSize(1424,921);
  if (process.argv.includes('--visible-tool-windows')) win.show();
  const report = { version:app.getVersion(), packaged:app.isPackaged, visible:win.isVisible(), status:'running' };
  try {
    c.wc.debugger.attach('1.3');
    await c.wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled:true });
    await c.until('Boolean(document.querySelector("#workspace"))', 'Werkruimte opent');
    const filename = path.join(output, 'proef-twaalf-akkoorden.guitarist');
    await fs.writeFile(filename, JSON.stringify(probeMusic()));
    dialog.showOpenDialog = async () => ({ canceled:false, filePaths:[filename] });
    await openProject(c);
    report.e1 = await checkGallery(c);
    report.e2 = await checkPreference(c, app, dialog, output, filename);
    report.d34 = await auditChordReminders({c,dialog,output,openProject,exportPdf:(slug)=>exportPdf(c,app,dialog,output,slug)});
    report.status = 'passed';
  } catch (error) {
    report.status = 'failed';
    report.error = error.stack;
    await c.screenshot('d32-akkoorden-fout').catch(() => {});
    throw error;
  } finally {
    dialog.showOpenDialog = originalOpen;
    dialog.showSaveDialog = originalSave;
    if (c.wc.debugger.isAttached()) c.wc.debugger.detach();
    await fs.writeFile(path.join(output, 'audit-d32-chords.json'), JSON.stringify(report,null,2));
  }
}

module.exports = {runAuditD32Chords};
