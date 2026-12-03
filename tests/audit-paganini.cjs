'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { controls } = require('./audit-d9.cjs');

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const sourceHash = 'a37756b8880998f727a126d024ab42fc0bc9b68b0437f7fbc5834e24deb3bcce';
const pages = Array.from({ length: 12 }, (_, index) => index + 5);

async function waitFor(c, expression, label, seconds = 30) {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    const result = await c.read(expression);
    if (result) return result;
    await delay(175);
  }
  throw Error(`${label}. ${await c.read('document.querySelector("#notice,#busy-status")?.textContent??""')}`);
}

async function runAuditPaganini({ app, win, dialog, output }) {
  const input = process.argv.find(item => item.startsWith('--paganini-pdf='))?.slice(15);
  const c = controls(win, output);
  const originalOpen = dialog.showOpenDialog, originalSave = dialog.showSaveDialog;
  const report = { status: 'running', version: app.getVersion(), packaged: app.isPackaged, visible: win.isVisible() };
  try {
    assert.ok(input && path.isAbsolute(input));
    assert.equal(sha(await fs.readFile(input)), sourceHash);
    const savedPath = path.join(output, 'Paganini – Viool.guitarist'), pdfPath = path.join(output, 'Paganini – Viool.pdf');
    win.setContentSize(1424, 921);
    if (process.argv.includes('--visible-tool-windows')) win.show();
    report.visible = win.isVisible();
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [input] });
    dialog.showSaveDialog = async (_window, options) => ({
      canceled: false, filePath: options.filters[0].extensions.includes('pdf') ? pdfPath : savedPath,
    });
    await c.read('window.paganiniEvents=[];window.unsubscribePaganini=guitarist.onRecognitionProgress(event=>window.paganiniEvents.push(event));true');
    await c.click(c.actions('d5-project-menu'));
    await c.click('dialog[open] [value=open-project]');
    const field = c.get('.scan-preview [name=pages]');
    await waitFor(c, `${field}?.value==='5-16' && !${field}.disabled`, 'De hoofdpartij staat voor', 75);
    const editionButtons = await c.read(`[...document.querySelectorAll('.scan-preview [data-scan-part]')].map(button=>({id:button.dataset.scanPart,label:button.textContent.trim()}))`);
    assert.deepEqual(editionButtons.map(row=>row.id), ['violin','piano-2','piano-3']);
    await c.click('.scan-preview [data-scan-part="piano-2"]');
    assert.equal(await c.read(`${field}.value`), '2');
    await c.click('.scan-preview [data-scan-part="piano-3"]');
    assert.equal(await c.read(`${field}.value`), '3');
    await c.click('.scan-preview [data-scan-part="violin"]');
    assert.equal(await c.read(`${field}.value`), '5-16');
    await c.screenshot('origineel-en-partijkeuze');
    await c.click('.scan-preview [value=scan]');
    const completed = await waitFor(c, 'window.paganiniEvents.find(event=>["completed","failed"].includes(event.state))', 'Paganini-herkenning afgerond', 900);
    assert.equal(completed.state, 'completed');
    await waitFor(c, `${c.get('#workspace')}?.dataset.station==='sources' && !${c.get('#busy-strip')} && Boolean(${c.get('#sheet [data-entry-note-id]')})`,
      'De viool opent direct bij de broncontrole', 90);
    await c.screenshot('viool-broncontrole');
    await c.click(c.actions('save-project'));
    await waitFor(c, `${c.get('#project-state')}?.textContent.trim()==='Opgeslagen'`, 'Het vioolproject is opgeslagen');
    const project = JSON.parse(await fs.readFile(savedPath, 'utf8')), { score } = project;
    assert.equal(score.origin.sourceSha256, sourceHash);
    assert.equal(score.title, 'Il carnevale di Venezia');
    assert.deepEqual(score.recognition.sourcePages, pages);
    assert.equal(score.parts.length, 1);
    const [violin] = score.parts, measures = violin.measures ?? score.measures;
    const counts = [...Map.groupBy(measures, bar => bar.sourcePage)].map(([page, list]) => [page, list.length]);
    assert.equal(violin.name, 'Viool');
    assert.equal(violin.program, 40);
    assert.deepEqual(counts.map(([page]) => page), pages);
    assert.ok(measures.length >= 350 && measures.length <= 385);
    assert.ok(violin.notes.length > 2300);
    assert.ok(score.recognition.partial && score.warnings[0].includes('367'));
    await c.click(c.actions('station:output'));
    await c.click('#tool-panel [data-action="export-dialog:pdf"]');
    await c.click('#output-dialog[open] [data-output-save]:not(:disabled)');
    await waitFor(c, `!${c.get('#busy-strip')}`, 'PDF-export afgerond', 90);
    const pdf = await fs.readFile(pdfPath);
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    assert.equal(sha(await fs.readFile(input)), sourceHash);
    Object.assign(report, { status: 'passed', sourceHash, editionButtons, measures: measures.length, writtenMeasures: 367,
      sourcePageCounts: counts, notes: violin.notes.length, seconds: completed.elapsedMs / 1000, pdfBytes: pdf.length, pdfSha256: sha(pdf) });
  } catch (error) {
    Object.assign(report, { status: 'failed', error: error.stack || String(error) });
    await c.screenshot('fout').catch(() => {});
  } finally {
    dialog.showOpenDialog = originalOpen;
    dialog.showSaveDialog = originalSave;
    await c.read('window.unsubscribePaganini?.();true').catch(() => {});
    await fs.writeFile(path.join(output, 'audit-paganini.json'), JSON.stringify(report, null, 2) + '\n');
  }
  return report.status === 'passed' ? 0 : 1;
}

module.exports = { runAuditPaganini };
