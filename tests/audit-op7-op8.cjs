'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { controls, fixture } = require('./audit-d9.cjs');

const title = 'Proef · Toonsoort en spelling';
const note = '#sheet [data-entry-kind="staff"][data-entry-note-id]';
const keyForm = '[data-inline-kind="key"]';
const keyField = `${keyForm} select[name="key"]`;
const theory = '.score-theory-dialog[open]';
const rockKeys = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

async function openKey(c, measure = 0) {
  await c.click(c.actions('station:write'));
  await c.click(`#sheet [data-select-measure="${measure}"]`);
  const command = c.actions('composition-tool:key');
  if (await c.read(`Boolean(${c.get(command)}?.getClientRects().length)`)) await c.click(command);
  else {
    await c.click('.d5-palette-trigger');
    const search = c.get('[data-c-global-query]');
    await c.until(`Boolean(${search})`, 'Opdrachtenpalet');
    await c.read(`(${search}.value='toonsoort',${search}.dispatchEvent(new Event('input',{bubbles:true})))`);
    await c.click('[data-command-action="composition-tool:key"]');
  }
  await c.until(`Boolean(${c.get(keyField)})`, `Toonsoort vanaf maat ${measure + 1}`);
  return c.read(`${c.get(keyField)}.value`);
}

async function applyKey(c, key, label, measure = 0) {
  const current = await openKey(c, measure);
  const fields = await c.read(`Array.from(${c.get(keyField)}.options, option => ({key:option.value,label:option.text}))`);
  const field = c.get(keyField);
  await c.read(`(${field}.value=${JSON.stringify(key)},${field}.dispatchEvent(new Event('change',{bubbles:true})))`);
  await c.click(`${keyForm} button[value="apply"]`);
  const message = await c.until(`document.querySelector('#notice')?.textContent.includes(${JSON.stringify(label)}) && document.querySelector('#notice').textContent`, label);
  return { current, fields, message };
}

async function laterModulation(c) {
  const measure = 4;
  const change = await applyKey(c, 'G', 'Vanaf maat 5 G groot.', measure);
  assert.equal(change.current, 'F');
  const selectedNote = `#sheet [data-measure-index="${measure}"] [data-entry-kind="staff"][data-entry-note-id]`;
  await c.click(selectedNote);
  const paper = await c.read(`({
    opening:document.querySelector('#sheet .paper-head')?.dataset.projectKey,
    notation:document.querySelector('#sheet [data-measure-index="4"]')?.innerText,
    summary:document.querySelector('.d5-theory-summary')?.innerText
  })`);
  assert.equal(paper.opening, 'A♯ groot');
  await c.screenshot('modulatie-maat-5-blad');
  await c.click('#c-score-tools [data-action="score-theory"]');
  const key = c.get(theory + ' [data-project-key]');
  const detail = await c.until(`${key}?.textContent?.trim()`, 'Toonsoort in maat 5 in Theorie');
  assert.equal(await c.read(`${key}.dataset.projectKey`), paper.opening);
  assert.match(detail, /A♯ groot.*hier G groot/);
  await c.screenshot('modulatie-maat-5-theorie');
  await c.click(`${theory} footer [data-theory-close]`);
  await c.click(c.actions('station:chords'));
  const schema = await c.read(`({
    opening:document.querySelector('.d5-key-chip')?.dataset.projectKey,
    chip:document.querySelector('.d5-key-chip')?.innerText
  })`);
  assert.deepEqual(schema, { opening: paper.opening, chip: paper.opening });
  await c.screenshot('modulatie-maat-5-akkoorden');
  return { measure: measure + 1, applied: 'G groot', change, paper, detail, schema };
}

async function assertSurfaces(c, label, name, rock = false) {
  await c.click(c.actions('station:write'));
  await c.click(note);
  const paper = await c.read(`({key:document.querySelector('#sheet .paper-head')?.dataset.projectKey,credit:document.querySelector('#sheet .paper-credit')?.textContent,beginner:document.querySelector('.d5-theory-summary')?.innerText})`);
  assert.equal(paper.key, label);
  assert.match(paper.credit, new RegExp(label));
  if (rock && label === 'A♯ groot') assert.match(paper.beginner, /Trap 7 in A♯\./);
  if (label === '—') assert.match(paper.beginner, /De toonsoort is niet ingesteld\./);
  await c.screenshot(`${name}-blad`);
  await c.click('#c-score-tools [data-action="score-theory"]');
  const dialog = await c.until(`document.querySelector(${JSON.stringify(theory+' [data-project-key]')})?.dataset.projectKey`, 'Openingssleutel in Theorie');
  assert.equal(dialog, label);
  const spelling = rock ? await flatScan(c, 'Theorie') : undefined;
  await c.click(`${theory} footer [data-theory-close]`);
  await c.click(c.actions('station:chords'));
  const schema = await c.read(`({key:document.querySelector('.d5-key-chip')?.dataset.projectKey,text:document.querySelector('.d5-key-chip')?.innerText})`);
  assert.deepEqual(schema, { key: label, text: label });
  await c.screenshot(`${name}-akkoorden`);
  return { paper, dialog, schema, spelling };
}

function flatViolations(scope) {
  const hits = [];
  const attributes = ['title', 'aria-label', 'aria-description', 'alt', 'placeholder'];
  for (const el of scope.querySelectorAll('*')) {
    if (el.closest('svg[data-icon="flat"], svg[data-icon="nt-flat"], script, style')) continue;
    const location = el.localName + (el.id ? '#' + el.id : '');
    for (const name of attributes) if (/[♭𝄫]/.test(el.getAttribute(name) || '')) hits.push([location, name, el.getAttribute(name)]);
    for (const child of el.childNodes) {
      if (child.nodeType === 3 && /[♭𝄫]/.test(child.nodeValue || '')) hits.push([location, 'tekst', child.nodeValue.trim()]);
    }
  }
  return hits;
}

async function flatScan(c, view) {
  const hits = await c.read(`(${flatViolations.toString()})(document.body)`);
  assert.deepEqual(hits, [], view);
  return { view, hits };
}

async function rockScan(c) {
  const result = [];
  for (const station of ['write', 'chords', 'practice', 'sources', 'output']) {
    await c.click(c.actions('station:' + station));
    result.push(await flatScan(c, station));
  }
  await c.click(c.actions('station:write'));
  await c.click(note);
  await c.click(c.actions('d5-note-pitch'));
  result.push(await flatScan(c, 'Exacte toonhoogte'));
  await c.key('Escape');
  await openKey(c);
  result.push(await flatScan(c, 'Toonsoort'));
  await c.click(`${keyForm} [data-action="composition-inline-close"]`);
  return result;
}

async function spellingCommand(c) {
  await c.click(c.actions('station:write'));
  await c.click(note);
  const command = 'composition-tool:cycle-spelling';
  const rendered = await c.read(`Array.from(document.querySelectorAll(${JSON.stringify(c.actions(command))})).some(button => button.getClientRects().length)`);
  await c.click('.d5-palette-trigger');
  const search = c.get('[data-c-global-query]');
  await c.read(`(${search}.value='Enharmonische schrijfwijze wisselen',${search}.dispatchEvent(new Event('input',{bubbles:true})))`);
  const available = await c.read(`Boolean(document.querySelector('[data-command-action="${command}"]:not([data-d5-unavailable])'))`);
  await c.key('Escape');
  assert.deepEqual({ rendered, available }, { rendered: false, available: true });
  return { rendered, available };
}

async function setRock(c) {
  await c.click(c.actions('d5-settings'));
  await c.click('[data-project-genre="rock"]');
  const spelling = await flatScan(c, 'Instellingen');
  await c.key('Escape');
  return spelling;
}

async function load(c, match) {
  await c.key('o', 'KeyO', 2);
  await c.until(`document.querySelector('.workspace-title h1')?.textContent===${JSON.stringify(match)}`, 'Opgeslagen werkmap openen');
}

async function runAuditOp7Op8({ win, app, dialog, output }) {
  const c = controls(win, output), oldOpen = dialog.showOpenDialog;
  const report = { version: app.getVersion(), visible: win.isVisible(), steps: {}, status: 'running' };
  const rendererErrors = [];
  c.wc.on('console-message', event => { if (event.level === 'error' || event.level === 3) rendererErrors.push(event.message); });
  const original = fixture();
  original.score.title = title;
  original.score.key = 'C';
  original.score.parts[1].name = 'Trompet in Bes';
  original.score.parts[0].notes[0] = { midi: 69, beat: 0, duration: 1, string: 1, fret: 5 };
  original.score.measures[2].key = 'F';
  const winFile = path.join(output, 'toonsoort-in-app.guitarist');
  const openFile = path.join(output, 'heropenen-toonsoort.guitarist');
  try {
    await fs.writeFile(winFile, JSON.stringify(original));
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [winFile] });
    c.wc.debugger.attach('1.3');
    await c.wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
    await c.until('Boolean(document.querySelector("#workspace"))', 'Werkruimte start');
    if (process.argv.includes('--visible-tool-windows')) {
      win.show();
      await c.frame();
      assert.equal(report.visible = win.isVisible(), true);
    }
    await load(c, title);
    report.steps.standard = await applyKey(c, 'Bb', 'Toonsoort is nu B♭ groot.');
    assert.equal(report.steps.standard.current, 'C');
    report.steps.standard.surfaces = await assertSurfaces(c, 'B♭ groot', 'standaard');
    await c.click(c.actions('undo'));
    report.steps.undo = await assertSurfaces(c, 'C groot', 'ongedaan');
    await c.click(c.actions('redo'));
    report.steps.redo = await assertSurfaces(c, 'B♭ groot', 'opnieuw');
    await c.click(c.actions('undo'));
    report.rockSettings = await setRock(c);
    report.steps.rock = await applyKey(c, 'A#', 'Toonsoort is nu A♯ groot.');
    assert.deepEqual(report.steps.rock.fields, rockKeys.map(key => ({ key, label: key.replace('#', '♯') })));
    report.steps.rock.surfaces = await assertSurfaces(c, 'A♯ groot', 'rock', true);
    report.rockInstrument = await c.read(`Array.from(document.querySelectorAll('.workspace-part-tabs button'), button => button.textContent.trim()).find(name => name === 'Trompet in Bes')`);
    assert.equal(report.rockInstrument, 'Trompet in Bes');
    report.rockText = await rockScan(c);
    report.rockSpellingCommand = await spellingCommand(c);
    await c.click('.workspace-top-actions [data-action="save-project"]');
    await c.until(`document.querySelector('#notice')?.textContent.includes('toonsoort-in-app.guitarist')`, 'Gewijzigde werkmap opgeslagen');
    const saved = JSON.parse(await fs.readFile(winFile, 'utf8'));
    assert.equal(saved.score.measures[0].key, 'A#');
    assert.equal(saved.score.measures[2].key, 'F');
    assert.equal(saved.score.parts[0].notes[0].midi, 69);
    saved.score.title += ' · heropend';
    await fs.writeFile(openFile, JSON.stringify(saved));
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [openFile] });
    await load(c, saved.score.title);
    report.steps.reopened = await assertSurfaces(c, 'A♯ groot', 'heropend', true);
    report.steps.laterModulation = await laterModulation(c);
    await c.click(c.actions('undo'));
    delete original.score.key;
    original.score.title += ' · zonder toonsoort';
    await fs.writeFile(openFile, JSON.stringify(original));
    await load(c, original.score.title);
    report.steps.unknown = await assertSurfaces(c, '—', 'zonder-toonsoort');
    assert.equal(await openKey(c), '');
    await c.click(`${keyForm} [data-action="composition-inline-close"]`);
    report.status = 'passed';
  } catch (error) {
    report.status = 'failed';
    report.error = error.stack;
    report.rendererErrors = rendererErrors;
    report.failedView = await c.read(`({sheet:document.querySelector('#sheet')?.innerText.slice(0,1000),station:document.querySelector('#workspace')?.dataset.station,panel:document.querySelector('#tool-panel')?.innerText.slice(0,800),body:document.body.innerText.slice(0,1800)})`);
    await c.screenshot('fout');
    throw error;
  } finally {
    dialog.showOpenDialog = oldOpen;
    if (c.wc.debugger.isAttached()) c.wc.debugger.detach();
    await fs.writeFile(path.join(output, 'opdracht-7-8-desktop.json'), JSON.stringify(report, null, 2));
  }
}

module.exports = { applyKey, runAuditOp7Op8, setRock };
