'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const { setTimeout: delay } = require('node:timers/promises');
const { controls } = require('./audit-d9.cjs');

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const argument = name => process.argv.find(item => item.startsWith(name + '='))?.slice(name.length + 1);

function nativeRequest(name, encoded, pages, cancelAfter, notationOnly) {
  return `
    (async () => {
      const progress = [], started = performance.now();
      const remove = guitarist.onRecognitionProgress(event => progress.push({ ...event, measuredAt: performance.now() - started }));
      const bytes = Uint8Array.from(atob(${JSON.stringify(encoded)}), char => char.charCodeAt(0));
      const timer = ${JSON.stringify(cancelAfter ?? null)} === null ? null : setTimeout(() => guitarist.cancelRecognition(), ${JSON.stringify(cancelAfter ?? null)});
      try {
        const result = await guitarist.recognize({ name: ${JSON.stringify(name)}, bytes, pages: ${JSON.stringify(pages)}, notationOnly: ${notationOnly === true} });
        return { result, progress, durationMs: performance.now() - started };
      } catch (error) {
        return { error: error.message, progress, durationMs: performance.now() - started };
      } finally {
        clearTimeout(timer);
        remove();
      }
    })()
  `;
}

async function waitFor(read,expression,label,seconds){
  const end=Date.now()+seconds*1000;
  while(Date.now()<end){
    const result=await read(expression);
    if(result)return result;
    await delay(120);
  }
  throw Error(label+' · '+await read('document.querySelector("#notice")?.textContent||""'));
}

async function runTabPreview({app,win,dialog,output,input}){
  const report={version:app.getVersion(),packaged:app.isPackaged,status:'running'};
  const c=controls(win,output);
  const originalOpen=dialog.showOpenDialog,originalSave=dialog.showSaveDialog;
  try{
    assert.ok(path.isAbsolute(input));
    const sourceSha256=sha(await fs.readFile(input));
    const projectPath=path.join(output,'Amazing Grace.guitarist'),pdfPath=path.join(output,'Amazing Grace.pdf');
    win.setContentSize(1424,921);
    if(process.argv.includes('--visible-tool-windows'))win.show();
    report.visible=win.isVisible();
    dialog.showOpenDialog=async()=>({canceled:false,filePaths:[input]});
    dialog.showSaveDialog=async(_window,options)=>({canceled:false,filePath:options.filters[0].extensions.includes('pdf')?pdfPath:projectPath});
    await c.read('window.d35Events=[];window.d35Unsubscribe=guitarist.onRecognitionProgress(row=>window.d35Events.push(row));true');
    await c.click(c.actions('d5-project-menu'));
    await c.click('dialog[open] [value=open-project]');
    const tab='.scan-preview [name=notationOnly]';
    await waitFor(c.read,`Boolean(${c.get(tab)}?.checkVisibility()&&!${c.get(tab)}.disabled)`,'TAB-optie in origineel PDF-voorbeeld',60);
    assert.equal(await c.read(`${c.get(tab)}.checked`),false);
    await c.click(tab);
    assert.equal(await c.read(`${c.get(tab)}.checked`),true);
    assert.ok(await c.read(`${c.get('#scan-tab-help')}.checkVisibility()`));
    await c.screenshot('origineel-en-tab-keuze');
    await c.click('.scan-preview [value=scan]');
    const done=await waitFor(c.read,'window.d35Events.find(row=>["completed","failed"].includes(row.state))','Herkenning van Amazing Grace afgerond',180);
    assert.equal(done.state,'completed');
    const notes='#sheet [data-entry-note-id]';
    await waitFor(c.read,`(!${c.get('#busy-strip')} && (${c.get('.part-card:not(:disabled)')} || ${c.get(notes)}))&&true`,'Herkende partituur zichtbaar',30);
    const part='.part-card:not(:disabled)';
    if(await c.read(`Boolean(${c.get(part)})`))await c.click(part);
    await c.until(`Boolean(${c.get(notes)})`,'Leesbare noten op het blad');
    assert.equal(await c.read('document.querySelectorAll("#sheet .music-bar").length'),13);
    await c.screenshot('herkende-partij');
    await c.click(c.actions('save-project'));
    await waitFor(c.read,`${c.get('#project-state')}?.textContent.trim()==='Opgeslagen'`,'Herkende partij is opgeslagen',30);
    const saved=JSON.parse(await fs.readFile(projectPath,'utf8'));
    assert.equal(saved.score.parts.length,1);
    assert.equal(saved.score.measures.length,13);
    assert.equal(saved.score.origin.sourceSha256,sourceSha256);
    assert.ok(saved.score.warnings.some(warning=>/TAB.*apart gehouden/iu.test(warning)));
    await c.click(c.actions('station:sources'));
    await waitFor(c.read,`Boolean(${c.get('[data-d5-original-rendered]')})`,'Bronvenster toont de bewaarde originele PDF',30);
    await c.screenshot('origineel-naast-herkende-partij');
    await c.click(c.actions('station:output'));
    await c.click('#tool-panel [data-action="export-dialog:pdf"]');
    await c.click('#output-dialog[open] [data-output-save]:not(:disabled)');
    const deadline=Date.now()+30_000;
    let pdf;
    while(!pdf&&Date.now()<deadline){
      pdf=await fs.readFile(pdfPath).catch(()=>null);
      if(!pdf)await delay(100);
    }
    assert.equal(pdf?.subarray(0,5).toString(),'%PDF-');
    assert.equal(sha(await fs.readFile(input)),sourceSha256);
    Object.assign(report,{sourceSha256,parts:saved.score.parts.length,measures:saved.score.measures.length,
      sourcePages:saved.score.recognition.sourcePages,recognitionMs:done.elapsedMs,pdfBytes:pdf.length,pdfSha256:sha(pdf),status:'passed'});
  }catch(error){
    Object.assign(report,{status:'failed',error:error.stack||String(error)});
    await c.screenshot('fout').catch(()=>{});
  }finally{
    dialog.showOpenDialog=originalOpen;dialog.showSaveDialog=originalSave;
    await c.read('window.d35Unsubscribe?.();true').catch(()=>{});
    await fs.writeFile(path.join(output,'audit-tab-preview.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify(report));
  }
  return report.status==='passed'?0:1;
}

async function runAuditD35Pdf({win, app, dialog}) {
  const input = argument('--d35-pdf-cases');
  const output = argument('--smoke-out');
  const preview = argument('--d35-pdf-preview');
  if(preview&&path.isAbsolute(output??''))return runTabPreview({app,win,dialog,output,input:preview});
  assert.ok(path.isAbsolute(input ?? '') && path.isAbsolute(output ?? ''));
  const cases = JSON.parse(await fs.readFile(input, 'utf8'));
  if (process.argv.includes('--visible-tool-windows')) win.show();
  const report = { status:'running', version:app.getVersion(), packaged:app.isPackaged, visible:win.isVisible(), cases:[] };
  const write = () => fs.writeFile(path.join(output, 'herkenning.json'), JSON.stringify(report,null,2) + '\n');
  await write();
  let mismatches = 0;
  for (const test of cases) {
    assert.match(test.id,/^[a-z0-9-]+$/u);
    const bytes = await fs.readFile(test.file);
    const name = path.basename(test.file);
    const started = performance.now();
    const observed = await win.webContents.executeJavaScript(nativeRequest(name, bytes.toString('base64'), test.pages, test.cancelAfter, test.notationOnly));
    const { result, progress, error } = observed;
    const entry = {
      ...test, sha256:sha(bytes), durationMs:Math.round(observed.durationMs ?? performance.now() - started),
      firstProgressMs:progress.length ? Math.round(progress[0].measuredAt) : null, progress,
      status:error ? 'failed' : result.canceled ? 'canceled' : 'recognized', ...(error ? { error } : {}),
    };
    if (result?.bytes) {
      const rawFile = test.id + path.extname(result.name);
      assert.match(rawFile,/\.(mxl|musicxml)$/u);
      await fs.writeFile(path.join(output, rawFile), result.bytes);
      const { bytes:unused, ...details } = result;
      entry.music = { ...details, rawFile, rawSha256:sha(result.bytes) };
    }
    assert.equal(sha(await fs.readFile(test.file)),entry.sha256);
    if (test.expected && test.expected !== entry.status) mismatches++;
    report.cases.push(entry);
    await write();
    console.log(JSON.stringify({pdf:test.id,status:entry.status,durationMs:entry.durationMs}));
  }
  report.status = mismatches ? 'failed' : 'passed';
  await write();
  return mismatches ? 1 : 0;
}

module.exports = {runAuditD35Pdf};
