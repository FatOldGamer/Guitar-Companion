'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const {createHash} = require('node:crypto');
const {performance} = require('node:perf_hooks');
const {setTimeout:delay} = require('node:timers/promises');

function statistics(samples) {
  const sorted = samples.toSorted((a,b)=>a-b);
  const at = percentile => Math.round(sorted[Math.ceil(sorted.length*percentile)-1]*100)/100;
  return {count:samples.length, medianMs:at(.5), p95Ms:at(.95), maxMs:at(1)};
}

function study(measureCount, documents = {}) {
  const measures = Array.from({length:measureCount},(_,index)=>({start:index*4,length:4,numerator:4,denominator:4}));
  const sourceIds = Object.keys(documents);
  const parts = Array.from({length:Math.max(2,sourceIds.length)},(_,index)=>({
    id:`g-${index}`, name:`Gitaar ${index+1}`, instrument:'guitar', program:24, tuning:[40,45,50,55,59,64],
    independent:true, measures, chords:[], ...(sourceIds[index] ? {sourceId:sourceIds[index]} : {}),
    notes:measures.flatMap(bar=>[0,1,2,3].map(offset=>({beat:bar.start+offset,duration:1,midi:64+(offset%3),string:1,fret:offset%3}))),
  }));
  return {title:`Snelheidsproef ${measureCount} maten, ${sourceIds.length} bronnen`,key:'C',tempo:100,measures,parts};
}

async function originalDocuments(directory) {
  const files = (await fs.readdir(directory,{withFileTypes:true})).filter(file=>file.isFile()&&/\.pdf$/i.test(file.name));
  const documents = {};
  for (const file of files) {
    const bytes = await fs.readFile(path.join(directory,file.name));
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    documents[sha256] = {name:file.name, sha256, mime:'application/pdf', base64:bytes.toString('base64')};
    if (Object.keys(documents).length===25) return documents;
  }
  throw Error('Er zijn minimaal 25 afzonderlijke originele PDF’s nodig voor de snelheidsproef.');
}

async function runWorkspacePerformance({win,app,dialog,output}) {
  const runtime = app.isPackaged ? require('./feedback-024-runtime.cjs') : await import('../src/project.mjs');
  const root = process.argv.find(value=>value.startsWith('--perf-pdf-root='))?.slice('--perf-pdf-root='.length);
  const report = {status:'running',version:app.getVersion(),packaged:app.isPackaged,notation:[],documents:[],errors:[]};
  const open = dialog.showOpenDialog;
  const record = ()=>fs.writeFile(path.join(output,'workspace-performance-report.json'),JSON.stringify(report,null,2));
  const evaluate = source=>win.webContents.executeJavaScript(source,true);
  const send = (method,values)=>win.webContents.debugger.sendCommand(method,values);
  const frames = 'new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))';
  async function until(expression,label) {
    const end = Date.now()+30000;
    do { const result=await evaluate(expression); if (result) return result; await delay(25); } while (Date.now()<end);
    throw Error(`${label} niet bereikt.`);
  }
  async function click(selector) {
    const point = await until(`(()=>{const node=document.querySelector(${JSON.stringify(selector)});if(!node||node.disabled)return null;node.scrollIntoView({block:'nearest',inline:'nearest'});const r=node.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);return node.contains(document.elementFromPoint(x,y))?{x,y}:null;})()`,selector);
    await send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',buttons:1,clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',buttons:0,clickCount:1});
  }
  async function key(value, modifiers=0) {
    const code = value.length===1?'Key'+value.toUpperCase():value;
    const windowsVirtualKeyCode = {ArrowUp:38,ArrowDown:40}[value]??value.toUpperCase().charCodeAt(0);
    for (const type of ['rawKeyDown','keyUp']) await send('Input.dispatchKeyEvent',{type,key:value,code,windowsVirtualKeyCode,modifiers});
  }
  let incoming;
  dialog.showOpenDialog=async()=>({canceled:false,filePaths:[incoming]});
  try {
    win.webContents.debugger.attach('1.3');
    const startupAt=performance.now();
    await until('Boolean(document.querySelector("#sheet .music-bar"))','bewerkbaar startblad');
    await evaluate(frames);
    report.readyAfterHarnessStartMs=performance.now()-startupAt;
    report.electronProcessToReadyMs=process.uptime()*1000;
    const viewTitle=title=>`document.querySelector('#workspace .workspace-title h1')?.textContent===${JSON.stringify(title)}`;
    for (const measureCount of [20,81,200]) {
      const score=study(measureCount), file=path.join(output,`blad-${measureCount}.guitarist`);
      await fs.writeFile(file,runtime.projectBytes(score,'g-0',{mode:'original',notation:'both'},{},{}));
      incoming=file;
      const start=performance.now();
      await click('[data-action="open-project"]');
      await until(`(${viewTitle(score.title)})&&document.querySelectorAll('#sheet .music-bar').length===${measureCount}`,'werkmap en muziekblad');
      await evaluate(frames);
      const openMs=performance.now()-start;
      const selector='#sheet [data-entry-kind="staff"][data-entry-beat="4"][data-entry-note-id]';
      await click(selector);
      await until(`Boolean(document.querySelector(${JSON.stringify(selector+'[data-entry-selected]')}))`,'notenbalkcursor');
      const samples=[];
      let reusedUntouchedRow=0;
      for (let index=0; index<12; index++) {
        const value=index%2?'ArrowDown':'ArrowUp';
        await evaluate(`(()=>{window.__gcPerfLastRow=[...document.querySelectorAll('#sheet .music-line')].at(-1);window.__gcPerfEdit=new Promise(resolve=>document.addEventListener('keydown',()=>{const start=performance.now();requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(performance.now()-start)));},{once:true,capture:true}));return true;})()`);
        await key(value);
        const elapsed=await evaluate('window.__gcPerfEdit');
        const expected=index%2?64:65;
        await until(`Number(document.querySelector(${JSON.stringify(selector+'[data-entry-selected]')})?.dataset.entryMidi)===${expected}`,'gewijzigde toon op het blad');
        if(index>=2) {
          samples.push(elapsed);
          if(await evaluate('window.__gcPerfLastRow === [...document.querySelectorAll("#sheet .music-line")].at(-1)'))reusedUntouchedRow++;
        }
      }
      for (let index=0;index<12;index++) await key('z',2);
      await until('document.querySelector("#project-state")?.textContent.includes("Opgeslagen")','schone proefwerkmap na ongedaan maken');
      const switches=[];
      for (let index=0;index<7;index++) {
        const id='g-'+(index%2===0?1:0),button=`.workspace-part-tabs [role="tab"][data-action="part-switch:${id}"]`;
        const started=performance.now();
        await click(button);
        await until(`document.querySelector(${JSON.stringify(button)})?.getAttribute('aria-selected')==='true'`,'andere actieve partij');
        await evaluate(frames);
        if(index)switches.push(performance.now()-started);
      }
      report.notation.push({measures:measureCount, openMs, noteToVisibleFrame:statistics(samples), partSwitch:statistics(switches),reusedUntouchedRow});
      await record();
    }
    if(root) {
      const all=Object.entries(await originalDocuments(root));
      for(const count of [3,10,25]) {
        const documents=Object.fromEntries(all.slice(0,count)), score=study(20,documents);
        const write=[], read=[];
        let bytes;
        for(let index=0;index<8;index++) {
          let began=performance.now();
          bytes=runtime.projectBytes(score,'g-0',{mode:'original',notation:'both'},{},{},documents);
          const writeMs=performance.now()-began;
          began=performance.now();
          const opened=runtime.parseProject(bytes);
          const readMs=performance.now()-began;
          assert.equal(Object.keys(opened.documents).length,count);
          for(const [id,doc] of Object.entries(opened.documents))assert.equal(doc.base64,documents[id].base64);
          if(index){write.push(writeMs);read.push(readMs);}
        }
        incoming=path.join(output,`bronnen-${count}.guitarist`);
        await fs.writeFile(incoming,bytes);
        const launches=[];
        for(let index=0;index<6;index++) {
          await evaluate('window.__gcPerfBeforeOpen = document.querySelector("#sheet .paper"); true');
          const began=performance.now();
          await click('.workspace-top-actions [data-action="open-project"]');
          await until(`(${viewTitle(score.title)})&&document.querySelectorAll('.workspace-part-tabs [role="tab"]').length===${count}&&document.querySelector('#sheet .paper')!==window.__gcPerfBeforeOpen&&document.querySelector('#notice')?.textContent.includes('Muziekstuk geopend.')&&!document.querySelector('#busy-strip')`,'werkmap met PDF-bronnen');
          await evaluate(frames);
          if(index)launches.push(performance.now()-began);
        }
        await click('#tab-files');
        const partGroup='details[data-ribbon-task="files:parts-sources"]';
        if(await evaluate(`!document.querySelector(${JSON.stringify(partGroup)})?.open`))await click(`${partGroup} > summary`);
        const sourceTimes=[];
        for(let index=0;index<6;index++) {
          const began=performance.now();
          await click('#ribbon-tools [data-action="part-source"]');
          await until('Boolean(document.querySelector(".source-comparison canvas:not([hidden])")?.width>10)','getekende bronpagina');
          await evaluate(frames);
          if(index)sourceTimes.push(performance.now()-began);
          await click('.source-comparison [data-review-close]');
        }
        report.documents.push({pdfs:count,projectBytes:bytes.length,serialize:statistics(write),validateAndRead:statistics(read),openWindow:statistics(launches),sourceView:statistics(sourceTimes),sourceHashes:Object.keys(documents)});
        await record();
      }
    }
    report.status='passed';
    return 0;
  }catch(error){report.status='failed';report.errors.push(error.stack??String(error));return 1;}
  finally{
    dialog.showOpenDialog=open;
    if(win.webContents.debugger.isAttached())win.webContents.debugger.detach();
    await record();
  }
}

module.exports = {runWorkspacePerformance};
