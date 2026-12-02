'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');
const {controls,fixture,probeTitle}=require('./audit-d9.cjs');
const {pdfRecognitionBudgetMs}=require('../src/pdf-limits.mjs');

async function waitFor(c,expression,label,seconds){
  const end=Date.now()+seconds*1000;
  while(Date.now()<end){
    const result=await c.read(expression);
    if(result)return result;
    await delay(150);
  }
  throw Error(`${label}. ${await c.read('document.querySelector("#notice,#busy-status")?.textContent??""')}`);
}

async function openFile(c){
  await c.click(c.actions('d5-project-menu'));
  await c.click('dialog[open] [value=open-project]');
}

async function openPdf(c){
  await openFile(c);
  const selector='.scan-preview [value=scan]';
  await waitFor(c,`${c.get(selector)}?.disabled===false`,'PDF kan worden bekeken',60);
}

async function startRecognition(c,range){
  await c.read(`(() => {
    const field=${c.get('.scan-preview [name=pages]')};
    field.value=${JSON.stringify(range)};
    field.dispatchEvent(new Event('input',{bubbles:true}));
  })()`);
  await c.click('.scan-preview [value=scan]');
  const consent='dialog[open] [value=open]';
  if(await c.read(`Boolean(${c.get(consent)})`))await c.click(consent);
}

async function checkCancel(c,report,large){
  await openPdf(c);
  const live='.scan-preview [data-scan-page]';
  assert.equal(await c.read(`Number(${c.get(live)}.max)`),220);
  await waitFor(c,`${c.get('[data-scan-suggest]')}?.hidden===false`,'Voorstel voor het overslaan van voorwerk beschikbaar',50);
  assert.equal(await c.read(`${c.get('[data-scan-suggest]')}.dataset.start`),'2');
  await c.screenshot('220-paginas');
  await c.click('.scan-preview [value=cancel]');
  await c.until(`!${c.get('.scan-preview')}`,'Voorbeeld sluit na annuleren');
  assert.equal(await c.read('window.d37Events.length'),0);

  await openPdf(c);
  const range='2-122';
  await startRecognition(c,range);
  const started=await waitFor(c,'window.d37Events.find(row=>row.phase==="recognize"&&row.page>=2)',
    'Audiveris verwerkt de grote PDF',100);
  const cancel='#busy-strip [data-action=cancel]';
  assert.ok(await c.read(`${c.get(cancel)}?.checkVisibility()&&!${c.get(cancel)}.disabled`));
  await c.screenshot('annuleren-tijdens-herkenning');
  await c.click(cancel);
  const stopped=await waitFor(c,'window.d37Events.find(row=>row.state==="canceled")','Lokale herkenner is geannuleerd',30);
  await c.until(`!${c.get('#busy-strip')} && !${c.get('.part-card')}`,'Werkruimte is weer beschikbaar');
  assert.equal(await c.read(`${c.get('.workspace-title h1')}?.textContent`),probeTitle);
  assert.ok(!await c.read('window.d37Events.some(row=>row.state==="completed")'));
  report.canceled={file:path.basename(large),fileBytes:(await fs.stat(large)).size,pageCount:220,range,
    pagesInRange:121,budgetMs:pdfRecognitionBudgetMs(121),firstRecognizedPage:started.page,stopAfterMs:stopped.elapsedMs,
    projectPreserved:true,previewCanceledWithoutStarting:true};
  await c.screenshot('project-behouden');
}

async function checkExport(c,dialog,output,input,page){
  dialog.showOpenDialog=async()=>({canceled:false,filePaths:[input]});
  await c.read('window.d37Events.length=0');
  await openPdf(c);
  await startRecognition(c,String(page));
  const completed=await waitFor(c,'window.d37Events.find(row=>row.state==="completed"||row.state==="failed")',
    'Audiveris heeft de gekozen pagina afgerond',230);
  assert.equal(completed.state,'completed');
  const ready=await waitFor(c,`(!${c.get('#busy-strip')} && (${c.get('.part-card:not(:disabled)')} ? 'part' : 'score'))`,
    'Partituur is bewerkbaar',45);
  if(ready==='part')await c.click('.part-card:not(:disabled)');
  await waitFor(c,`Boolean(${c.get('#sheet [data-entry-note-id]')})`,'Gekozen partij bevat bewerkbare noten',28);
  await c.screenshot('late-pagina-bewerkbaar');
  const target=path.join(output,'gekozen-pagina.pdf');
  dialog.showSaveDialog=async()=>({canceled:false,filePath:target});
  const exported=await c.read('guitarist.printPdf({title:"Proef van grote PDF"})');
  assert.equal(exported.canceled,false);
  const pdf=await fs.readFile(target);
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
  return {file:path.basename(input),fileBytes:(await fs.stat(input)).size,page,seconds:completed.elapsedMs/1000,pdfBytes:pdf.length};
}

async function runAuditD37({app,win,dialog,output}){
  const {GC_D37_PDF_LARGE:large,GC_D37_PDF_EXPORT:exportSource,GC_D37_PDF_EXPORT_PAGE:exportPage}=process.env;
  const report={version:app.getVersion(),packaged:app.isPackaged,visible:win.isVisible(),status:'running'};
  const originalOpen=dialog.showOpenDialog,originalSave=dialog.showSaveDialog;
  const c=controls(win,output);
  try{
    assert.ok(large&&exportSource&&Number(exportPage));
    for(const input of [large,exportSource])assert.ok((await fs.stat(input)).size>20*1024*1024);
    win.setContentSize(1424,921);
    c.wc.debugger.attach('1.3');
    if(process.argv.includes('--visible-tool-windows'))win.show();
    report.visible=win.isVisible();
    const project=path.join(output,'bestaand-project.guitarist');
    await fs.writeFile(project,JSON.stringify(fixture()));
    dialog.showOpenDialog=async()=>({canceled:false,filePaths:[project]});
    await openFile(c);
    await c.until(`${c.get('.workspace-title h1')}?.textContent===${JSON.stringify(probeTitle)}`,'Bestaand project is open');
    await c.read('window.d37Events=[];window.d37Unsubscribe=guitarist.onRecognitionProgress(row=>window.d37Events.push(row));true');
    dialog.showOpenDialog=async()=>({canceled:false,filePaths:[large]});
    await checkCancel(c,report,large);
    report.export=await checkExport(c,dialog,output,exportSource,Number(exportPage));
    report.status='passed';
  }catch(error){
    report.status='failed';report.error=error.stack;
    await c.screenshot('fout').catch(()=>{});
  }finally{
    dialog.showOpenDialog=originalOpen;dialog.showSaveDialog=originalSave;
    await c.read('window.d37Unsubscribe?.();true').catch(()=>{});
    if(c.wc.debugger.isAttached())c.wc.debugger.detach();
    await fs.writeFile(path.join(output,'audit-d37-pdf.json'),JSON.stringify(report,null,2)+'\n');
  }
  return report.status==='passed'?0:1;
}

module.exports={runAuditD37};
