'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {createHash}=require('node:crypto'),{createRequire}=require('node:module'),{pathToFileURL}=require('node:url');
const hash=data=>createHash('sha256').update(data).digest('hex');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const argument=name=>process.argv.find(value=>value.startsWith(name+'='))?.slice(name.length+1);
const query=selector=>'document.querySelector('+JSON.stringify(selector)+')';

function midiAttacks(bytes){
 assert.equal(bytes.subarray(0,4).toString(),'MThd');let at=8+bytes.readUInt32BE(4),notes=0,tracks=0;
 while(at<bytes.length){assert.equal(bytes.subarray(at,at+4).toString(),'MTrk');const end=at+8+bytes.readUInt32BE(at+4);at+=8;assert.ok(end<=bytes.length);tracks++;let running;
  const variable=()=>{let value=0;for(let i=0;i<4;i++){assert.ok(at<end);const byte=bytes[at++];value=(value<<7)|(byte&127);if(!(byte&128))return value;}throw Error('Ongeldige MIDI-tijd.');};
  while(at<end){variable();let status=bytes[at];if(status&128){at++;if(status<240)running=status;}else{status=running;assert.ok(status>=128&&status<240);}
   if(status===255){at++;const length=variable();at+=length;running=undefined;}else if(status===240||status===247){const length=variable();at+=length;running=undefined;}else{const kind=status>>4,count=kind===12||kind===13?1:2;assert.ok(at+count<=end);if(kind===9&&bytes[at+1]>0)notes++;at+=count;}
  }
  assert.equal(at,end);
 }
 return {notes,tracks};
}

async function runLivePdfImport({win,app,dialog}){
 const filename=argument('--live-pdf'),output=argument('--smoke-out');
 assert.equal(app.isPackaged,true,'Deze acceptatie bewijst de echte portable, geen ontwikkelapp.');
 assert.ok(filename&&path.isAbsolute(filename),'Gebruik --live-pdf=<absoluut origineel PDFpad>.');
 assert.ok(output&&path.isAbsolute(output),'Gebruik --smoke-out=<nieuwe absolute testmap>.');
 await fs.mkdir(output,{recursive:true});
 const bytes=await fs.readFile(filename),expected=argument('--live-pdf-expected-sha')||'1e51a7c97e3340e8d9ea90b55f18dfbce05d305effe83983b3acdfef4cfa4fa3';
 assert.equal(hash(bytes),expected,'Deze acceptatie gebruikt exact de oorspronkelijke gekozen BirdSong-PDF.');
 const report={status:'running',version:app.getVersion(),packaged:app.isPackaged,executable:process.execPath,resources:process.resourcesPath,profile:app.getPath('userData'),started:new Date().toISOString(),source:{path:filename,bytes:bytes.length,sha256:hash(bytes)},cases:[],progress:[],errors:[]};
 const record=()=>fs.writeFile(path.join(output,'live-pdf-report.json'),JSON.stringify(report,null,2));
 const evaluate=source=>win.webContents.executeJavaScript(source,true),originalOpen=dialog.showOpenDialog,originalSave=dialog.showSaveDialog;
 let saving,previousPhase;
 dialog.showOpenDialog=async()=>({canceled:false,filePaths:[filename]});
 dialog.showSaveDialog=async(_window,options)=>{assert.ok(saving);assert.equal(path.extname(saving).slice(1),options.filters[0].extensions[0]);return {canceled:false,filePath:saving};};
 const receive=event=>{
  if(event.message?.startsWith('__LIVE_PDF_PROGRESS__')){const value=JSON.parse(event.message.slice('__LIVE_PDF_PROGRESS__'.length));report.progress.push(value);if(previousPhase!==value.phase){previousPhase=value.phase;console.log(JSON.stringify({phase:value.phase,elapsedMs:value.elapsedMs,detail:value.detail}));}return;}
  if(event.level==='error'||event.level===3)report.errors.push(event.message);
 };
 win.webContents.on('console-message',receive);win.setTitle('Guitarist Companion '+app.getVersion()+' · Echte PDF-acceptatie');
 async function until(expression,label,timeout=30000){const end=Date.now()+timeout;do{if(await evaluate(expression))return;const failed=await evaluate(query('[data-action="import-retry"]')+'?.closest(".import-error-section,.import-error,dialog")?.innerText||""');if(failed)throw Error(failed);await wait(100);}while(Date.now()<end);throw Error(label+' '+await evaluate(query('#notice')+'?.textContent||document.body.innerText.slice(-1200)'));}
 const action=async name=>{const selector='[data-action="'+name+'"]';await until(query(selector)+'&&!'+query(selector)+'.disabled','Knop ontbreekt of blijft niet beschikbaar: '+name);await evaluate(query(selector)+'.click();true');};
 async function exported(actionName,name){saving=path.join(output,name);await action(actionName);const end=Date.now()+60000;while(Date.now()<end){try{const data=await fs.readFile(saving);if(data.length)return {path:saving,bytes:data.length,sha256:hash(data),data};}catch{}await wait(100);}throw Error('Export ontbreekt: '+name);}
 try{
  const load=app.isPackaged?createRequire(path.join(process.resourcesPath,'pdf-runtime/package.json')):require;
  const {getDocument}=await import(pathToFileURL(load.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href);
  await evaluate("window.__livePdfUnsubscribe=guitarist.onRecognitionProgress(value=>console.log('__LIVE_PDF_PROGRESS__'+JSON.stringify(value)));true");
  await record();await action('open');
  await until(query('.scan-preview [value="scan"]')+'?.disabled===false&&'+query('.scan-preview canvas')+'?.width>100','Origineel PDF-voorbeeld zichtbaar');
  report.preview=await evaluate('({pages:'+query('[data-scan-count]')+'.textContent,title:'+query('[data-scan-title]')+'.textContent,author:'+query('[data-scan-author]')+'.textContent})');assert.equal(report.preview.pages,'8');
  await evaluate(query('[data-scan-page]')+'.value="6";'+query('[data-scan-page]')+'.dispatchEvent(new Event("change",{bubbles:true}));true');
  await until(query('[data-scan-status]')+'?.textContent.includes("Pagina 6 van 8")','Werkelijke probleembronpagina bekeken');
  await fs.writeFile(path.join(output,'original-page6.png'),(await win.webContents.capturePage({stayHidden:true,stayAwake:true})).toPNG());
  const pages=argument('--live-pdf-pages')||'all';await evaluate(query('.scan-preview [name="pages"]')+'.value='+JSON.stringify(pages==='all'?'':pages)+';'+query('.scan-preview [value="scan"]')+'.click();true');
  await until('document.querySelectorAll(".part-card").length>=3','Echte afzonderlijke herkende partijen',390000);
  report.partChoices=await evaluate('Array.from(document.querySelectorAll(".part-card"),node=>node.innerText)');assert.equal(report.partChoices.length,3);
  const done=report.progress.at(-1);assert.equal(done?.state,'completed');assert.ok(report.progress.some(row=>row.phase==='recover'&&row.detail.includes('verliesloze scan')));assert.equal(new Set(report.progress.map(row=>row.jobId)).size,1);
  assert.ok(report.progress.every((row,index)=>index===0||row.elapsedMs>=report.progress[index-1].elapsedMs));assert.ok(done.elapsedMs<360000);
  for(let index=0;index<report.partChoices.length;index++){
   if(index)await action('view:parts');await action('part:'+index);
   await until('Boolean('+query('#sheet .paper')+')&&document.querySelectorAll("#sheet [data-note-id]").length>0','Afzonderlijk gitaarblad geopend');
   const item={index,status:'running',choice:report.partChoices[index]};report.cases.push(item);await record();
   await action('inspector:export');const prefix='bird-part-'+(index+1);
   const project=await exported('save-project',prefix+'.guitarist'),saved=JSON.parse(project.data.toString('utf8'));delete project.data;item.project=project;
   const recognition=saved.score.recognition;assert.equal(recognition.sourceSha256,expected);assert.equal(recognition.partial,true);assert.equal(recognition.reviewRequired,true);assert.equal(recognition.rasterized,true);assert.deepEqual(recognition.rasterizedPages,[6]);assert.deepEqual(recognition.sourcePages,[3,4,5,6,7]);assert.deepEqual(recognition.skippedPages,[1,2,8]);
   assert.equal(saved.score.parts.length,3);assert.equal(saved.score.measures.length,41);assert.deepEqual(saved.score.parts.map(part=>part.notes.length),[133,355,343]);
   item.partId=saved.partId;item.recognition=recognition;item.sourceMeasures=saved.score.measures.length;item.sourceNotes=saved.score.parts.find(part=>part.id===saved.partId).notes.length;
   const expectedTitle=path.parse(path.basename(filename)).name,heading=await evaluate(query('.workspace-title h1')+'.textContent');
   assert.equal(saved.score.title,expectedTitle,'De ontbrekende werktitel valt terug op het oorspronkelijke gekozen bestand.');assert.equal(heading,expectedTitle);assert.doesNotMatch(heading,/^retry$/i);item.title={expected:expectedTitle,actual:heading};
   const pdf=await exported('export-pdf',prefix+'.pdf'),task=getDocument({data:new Uint8Array(pdf.data),isEvalSupported:false,disableFontFace:true,useSystemFonts:false,verbosity:0});
   try{const document=await task.promise;item.pdf={path:pdf.path,bytes:pdf.bytes,sha256:pdf.sha256,pages:document.numPages};assert.ok(document.numPages>0);const first=await document.getPage(1),text=(await first.getTextContent()).items.map(row=>row.str||'').join(' ');assert.match(text,/Herkenningsconcept/i);assert.ok(text.trim().startsWith(expectedTitle),'Ook de echte PDFkop gebruikt de oorspronkelijke bestandsnaam.');item.pdf.titleVerified=true;}finally{await task.destroy();}
   const midi=await exported('export-midi',prefix+'.mid');item.midi={path:midi.path,bytes:midi.bytes,sha256:midi.sha256,...midiAttacks(midi.data)};assert.ok(item.midi.notes>20);
   const xml=await exported('export-xml',prefix+'.musicxml');item.xml={path:xml.path,bytes:xml.bytes,sha256:xml.sha256,measures:(xml.data.toString('utf8').match(/<measure /g)||[]).length};assert.equal(item.xml.measures,41);
   item.sheet=await evaluate('({measures:document.querySelectorAll("#sheet .music-bar").length,tabs:document.querySelectorAll("#sheet .engraving.tab").length,notes:document.querySelectorAll("#sheet [data-note-id]").length})');assert.equal(item.sheet.measures,41);assert.ok(item.sheet.tabs>0);
   await fs.writeFile(path.join(output,prefix+'.png'),(await win.webContents.capturePage({stayHidden:true,stayAwake:true})).toPNG());item.status='passed';await record();
  }
  assert.equal(hash(await fs.readFile(filename)),expected);assert.equal(new Set(report.cases.map(row=>row.partId)).size,3);
  for(const kind of ['pdf','midi','xml'])assert.equal(new Set(report.cases.map(row=>row[kind].sha256)).size,3,'Alle drie partijen hebben afzonderlijke muziek in '+kind+'.');
  report.status='passed';
 }catch(error){report.status='failed';report.error=error.stack||String(error);await fs.writeFile(path.join(output,'failure.png'),(await win.webContents.capturePage({stayHidden:true,stayAwake:true})).toPNG()).catch(()=>{});}
 finally{dialog.showOpenDialog=originalOpen;dialog.showSaveDialog=originalSave;await evaluate('window.__livePdfUnsubscribe?.();delete window.__livePdfUnsubscribe;true').catch(()=>{});win.webContents.removeListener('console-message',receive);report.finished=new Date().toISOString();await record();console.log(JSON.stringify({status:report.status,report:path.join(output,'live-pdf-report.json')}));}
 return report.status==='passed'?0:1;
}
module.exports={runLivePdfImport,midiAttacks};
