'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const {createRequire} = require('node:module');

async function prepare(context) {
  const {win, app, dialog} = context;
  const requireFrozen = createRequire(path.join(app.getAppPath(), 'package.json'));
  const {controls, fixture, probeTitle} = requireFrozen('./tests/audit-d9.cjs');
  const output = process.argv.find(arg => arg.startsWith('--smoke-out=')).slice(12);
  const c = controls(win, output);
  const filename = path.join(output, 'vensterproef.guitarist');
  await fs.writeFile(filename, JSON.stringify(fixture()));
  const originalOpen = dialog.showOpenDialog;
  dialog.showOpenDialog = async () => ({canceled: false, filePaths: [filename]});
  await c.key('o', 'KeyO', 2);
  dialog.showOpenDialog = originalOpen;
  await c.until(`document.querySelector(".workspace-title h1")?.textContent===${JSON.stringify(probeTitle)}`, 'Testproject');
  return {c, output};
}

async function inspect(c, report, id, label, selector) {
  await c.until(`Boolean(document.querySelector(${JSON.stringify(selector)})?.getClientRects().length)`, label);
  await globalThis.gcD31Surface(label);
  await c.screenshot(id);
  report.views.push({id, label, selector});
}

async function close(c, selector = 'dialog[open]') {
  await c.key('Escape', 'Escape');
  await c.until(`!document.querySelector(${JSON.stringify(selector)})`, 'Venster gesloten');
}

async function inspectTheory(c, report) {
  await c.click('#sheet [data-entry-kind="staff"][data-entry-note-id]');
  await c.click(c.actions('score-theory'));
  const theory = 'dialog.score-theory-dialog[open]';
  await inspect(c, report, 'theorie', 'Theorie bij de selectie', theory);
  await close(c, theory);
}

async function inspectLibrary(c, report) {
  await c.click(c.actions('station:sources'));
  await c.click(c.actions('library-search'));
  const library = 'dialog#workspace-library[open]';
  await inspect(c, report, 'muziekbibliotheek', 'Muziekbibliotheek · Zoeken', library);
  await c.click(c.actions('library-close'));
  await c.click(c.actions('station:practice'));
  await c.click('#tool-panel [data-action^="mix-properties:"]');
  const instrument = 'dialog.mixer-properties-modal[open]';
  await inspect(c, report, 'opnamebibliotheek', 'Opnamebibliotheek · instrumenteigenschappen', instrument);
  await c.click(instrument + ' [data-eq-disclosure] summary');
  await inspect(c, report, 'equalizer', 'Instrumenteigenschappen · Equalizer', instrument + ' [data-eq-disclosure][open]');
  await close(c, instrument);
}

async function inspectEditing(c, report) {
  await c.click(c.actions('station:write'));
  await c.key('k', 'KeyK', 2);
  const query = 'dialog[open] [data-c-global-query]';
  await inspect(c, report, 'opdrachtenzoeker', 'Opdrachtenzoeker', query);
  await c.wc.debugger.sendCommand('Input.insertText', {text: 'onbekende-opdracht-d31'});
  await inspect(c, report, 'opdrachten-niets-gevonden', 'Opdrachtenzoeker · Niets gevonden', query);
  await close(c);
  await c.click(c.actions('toggle-outline'));
  await inspect(c, report, 'structuur', 'Structuur van het muziekstuk', '[data-action="toggle-outline"][aria-expanded="true"]');
  await c.click(c.actions('toggle-outline'));
}

async function inspectNewScore(c, report) {
  await c.click(c.actions('d5-project-menu'));
  await inspect(c, report, 'stukmenu', 'Menu Stuk', 'dialog[open] .d5-menu');
  await c.click('dialog[open] [value="new-score"]');
  const form = 'dialog[open] [data-new-score-listen]';
  await inspect(c, report, 'nieuw-blad', 'Nieuw blad · Instrument en sleutel', form);
  await close(c);
}

async function inspectLayout(c, report) {
  await c.click(c.actions('station:output'));
  await c.click(c.actions('sheet-dialog:style'));
  const explanation = '#sheet-dialog[open] .editor-preview-side details';
  await c.click(explanation + ' summary');
  await inspect(c, report, 'bladstijl-uitleg', 'Bladstijl en akkoordnotatie · Uitleg', explanation + '[open]');
  await c.click('#sheet-dialog [data-action="sheet-dialog-close"]');
}

async function inspectChordTools(c, report) {
  await c.click(c.actions('station:chords'));
  await c.click(c.actions('d5-chord:more'));
  const tools = '#d5-chord-more';
  await inspect(c, report, 'meer-akkoordgereedschap', 'Akkoorden · Meer gereedschap', tools);
  const disclosures = await c.read(`document.querySelectorAll(${JSON.stringify(tools + ' details')}).length`);
  for (let index = 1; index <= disclosures; index++) {
    const detail = `${tools} details:nth-of-type(${index}):not([open])`;
    if (await c.read(`Boolean(document.querySelector(${JSON.stringify(detail)}))`)) await c.click(detail + ' summary');
  }
  await inspect(c, report, 'meer-akkoordgereedschap-open', 'Akkoorden · Meer gereedschap uitgeklapt', tools);
}

async function runExtraWindows(context) {
  const {c, output} = await prepare(context);
  const report = {views: [], errors: [], visible: context.win.isVisible()};
  for (const work of [inspectTheory, inspectLibrary, inspectEditing, inspectNewScore, inspectLayout, inspectChordTools]) {
    try { await work(c, report); }
    catch (error) {
      report.errors.push(String(error));
      await c.screenshot('mislukte-vensterstap-' + report.errors.length);
      await close(c).catch(() => {});
    }
  }
  await fs.writeFile(path.join(output, 'extra-vensters.json'), JSON.stringify(report, null, 2));
  return report.errors.length ? 1 : 0;
}

module.exports = {runExtraWindows};
