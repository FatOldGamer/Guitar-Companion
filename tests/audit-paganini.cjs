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

async function openLibraryEdition(c, dialog, input, title, range) {
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [input] });
  await c.click(c.actions('d5-project-menu'));
  await c.click('dialog[open] [value=open-project]');
  await waitFor(c, `!${c.get('.scan-preview [value=library]')}?.hidden && !${c.get('.scan-preview [value=library]')}?.disabled`,
    'De bibliotheektranscriptie is beschikbaar', 90);
  const field = c.get('.scan-preview [name=pages]');
  if(range)assert.equal(await c.read(`${field}.value`),range);
  await c.screenshot(`${title}-bibliotheekkeuze`);
  await c.click('.scan-preview [value=library]');
  const heading = c.get('.workspace-title h1');
  const discardButton='dialog[open]:not(.scan-preview) button[value=open]';
  const discard=c.get(discardButton);
  const opened=`${heading}?.textContent?.toLowerCase().includes(${JSON.stringify(title.toLowerCase())}) && Boolean(${c.get('#sheet [data-entry-note-id]')})`;
  await waitFor(c, `Boolean(${discard})||(${opened})`,'De bibliotheekkeuze is bevestigd',90);
  if(await c.read(`Boolean(${discard})`))await c.click(discardButton);
  await waitFor(c, opened,
    'De bewerkbare bibliotheekpartij is geopend', 90);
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
    assert.ok(await c.read(`!${c.get('.scan-preview [value=scan]')}.disabled`));
    await c.click('.scan-preview [value=library]');
    const started = Date.now();
    await waitFor(c, `${c.get('#workspace')}?.dataset.station==='sources' && !${c.get('#busy-strip')} && Boolean(${c.get('#sheet [data-entry-note-id]')})`,
      'De viool opent direct bij de broncontrole', 90);
    await waitFor(c, `Boolean(${c.get('[data-d5-original-rendered]')}) && ${c.get('[data-d5-source-page]')}?.textContent.includes('Pagina ')`,
      'Originele bronpagina staat naast de transcriptie', 60);
    assert.ok(!await c.read('window.paganiniEvents.some(event=>event.phase==="recognize")'));
    assert.match(await c.read(`${c.get('[data-source-library]')}.textContent`), /bibliotheektranscriptie · Steekproef gecontroleerd/);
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
    assert.deepEqual(counts.map(([, count]) => count), [51,37,31,21,30,23,28,34,34,26,25,27]);
    assert.equal(measures.length, 367);
    const [opening, firstFull] = measures;
    assert.deepEqual([opening.length,opening.numerator,opening.denominator,firstFull.length],[.5,6,8,3]);
    assert.deepEqual(violin.notes.filter(note=>note.beat<opening.length+firstFull.length).map(note=>[note.beat,note.duration,note.midi]),
      [[0,.5,76],[.5,1,78],[1.5,.5,76],[2,1,74],[3,.5,73]]);
    assert.ok(violin.notes.some(note => note.sourceOctaveUp));
    assert.ok(violin.notes.some(note => note.sourceGraces?.length > 1));
    assert.equal(score.recognition.method,'library');
    assert.notEqual(score.recognition.sourceVerified,true);
    const soundingStops=Object.fromEntries([[347,2.75],[357,1.5]].map(([label,offset])=>{
      const bar=measures[label-1];
      return [label,violin.notes.filter(note=>note.beat===bar.start+offset).map(note=>[note.midi,note.sourceOctaveUp===true])];
    }));
    assert.deepEqual(soundingStops,{347:[[81,false],[85,false]],357:[[93,true],[97,true]]});
    await c.click(c.actions('station:output'));
    await c.click('#tool-panel [data-action="export-dialog:pdf"]');
    await c.click('#output-dialog[open] [data-output-save]:not(:disabled)');
    const deadline = Date.now() + 90_000;
    let pdf;
    do {
      try {
        pdf = await fs.readFile(pdfPath);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      if (pdf?.subarray(-32).includes('%%EOF')) break;
      await delay(175);
    } while (Date.now() < deadline);
    assert.equal(pdf?.subarray(0, 5).toString(), '%PDF-');
    assert.ok(pdf.subarray(-32).includes('%%EOF'), 'De PDF is volledig geschreven');
    assert.equal(sha(await fs.readFile(input)), sourceHash);
    const babyPath=process.env.GC_D38_BABY_PDF;
    if(babyPath){
      await openLibraryEdition(c,dialog,babyPath,'Baby Brown');
      await c.click(c.actions('station:sources'));
      await waitFor(c,`Boolean(${c.get('[data-source-library]')})`,'Baby Brown toont zijn bibliotheekherkomst');
      assert.match(await c.read(`${c.get('#tool-panel')}.textContent`),/bibliotheektranscriptie/);
      report.babyBrownLibrary=true;
    }
    const copyPath=process.env.GC_D38_PAGANINI_COPY;
    if(copyPath){
      const copy=await fs.readFile(copyPath);
      assert.notEqual(sha(copy),sourceHash);
      assert.equal(sha(copy.subarray(0,3_355_616)),sourceHash);
      await openLibraryEdition(c,dialog,copyPath,'Il carnevale di Venezia','5-16');
      await waitFor(c,`Boolean(${c.get('[data-source-library]')})`,'De controlekopie toont de bibliotheekherkomst');
      report.commentCopySha256=sha(copy);
    }
    assert.ok(!await c.read('window.paganiniEvents.some(event=>event.phase==="recognize")'));
    Object.assign(report, { status: 'passed', sourceHash, editionButtons, measures: measures.length, writtenMeasures: 367,
      sourcePageCounts: counts, notes: violin.notes.length, review: measures.filter(bar=>bar.reviewRequired).length,
      reviewScope:score.recognition.reviewScope,soundingStops,
      seconds: (Date.now() - started)/1000, pdfBytes: pdf.length, pdfSha256: sha(pdf) });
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
