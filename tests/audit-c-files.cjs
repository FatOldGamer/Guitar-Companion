'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {createRequire}=require('node:module');
const {pathToFileURL}=require('node:url');
const {setTimeout:delay}=require('node:timers/promises');

const command=name=>`[data-action="${name}"]`;
const q=selector=>`document.querySelector(${JSON.stringify(selector)})`;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const catalogTitle='Etude uit de testcatalogus';
const catalogScore=`<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0"><work><work-title>${catalogTitle}</work-title></work>
<part-list><score-part id="P1"><part-name>Gitaar 1</part-name><score-instrument id="P1-I1"><instrument-name>Guitar</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-program>25</midi-program></midi-instrument></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>`;

function projectFixture(){
  const measures=Array.from({length:24},(_,index)=>({start:4*index,length:4,numerator:4,denominator:4,label:String(index+1)}));
  const parts=[
    {id:'gitaar',name:'Gitaar',instrument:'guitar',program:24,clef:'treble',midi:60},
    {id:'trompet',name:'Trompetproef',instrument:'other',program:56,clef:'treble',midi:72},
    {id:'sax',name:'Saxofoonproef',instrument:'other',program:65,clef:'treble',midi:68},
    {id:'trombone',name:'Tromboneproef',instrument:'other',program:57,clef:'bass',midi:48},
  ].map(({midi,...part})=>({...part,notes:measures.map(({start})=>({beat:start,duration:2,midi})),chords:[]}));
  const settings={mode:'original',notation:'staff',orientation:'landscape',fitPages:3,measuresPerLine:4};
  return {kind:'guitarist-companion',version:1,score:{title:'Exportproef C',key:'C',tempo:96,tempoMap:[],measures,parts},partId:parts[0].id,settings,partStates:Object.fromEntries(parts.map(({id})=>[id,{settings}]))};
}

async function runAuditCFiles({win,app,dialog,output,recognitions}){
  const wc=win.webContents,fixture=path.join(output,'exportproef.guitarist'),folder=path.join(output,'partijen');
  const report={status:'running',packaged:app.isPackaged,cases:[],errors:[],captured:[]};
  const record=()=>fs.writeFile(path.join(output,'audit-c-files.json'),JSON.stringify(report,null,2)+'\n');
  const open=dialog.showOpenDialog,save=dialog.showSaveDialog,print=wc.printToPDF,fetch=globalThis.fetch;
  const requested=[],queue=[];
  const args={};
  dialog.showOpenDialog=async(_parent,options)=>{
    if(options.properties.includes('openDirectory'))return {canceled:false,filePaths:[folder]};
    const file=queue.shift();
    return file?{canceled:false,filePaths:[file]}:{canceled:true,filePaths:[]};
  };
  dialog.showSaveDialog=async(_parent,options)=>{
    requested.push(options);
    const filePath=args.save;
    args.save=null;
    return filePath?{canceled:false,filePath}:{canceled:true};
  };
  wc.printToPDF=async options=>{const bytes=await print.call(wc,options);args.previewHash=digest(bytes);return bytes;};
  const onError=event=>{if(event.level===3||event.level==='error')report.errors.push(event.message);};
  wc.on('console-message',onError);
  const evaluate=code=>wc.executeJavaScript(code,true);
  async function until(code,label){
    const end=Date.now()+32000;
    while(Date.now()<end){const state=await evaluate(code);if(state)return state;await delay(40);}
    throw Error(`${label} niet bereikt · ${await evaluate('document.querySelector("[data-output-status]")?.textContent||document.body.innerText.slice(-250)')}`);
  }
  async function action(selector){
    const target=await until(`[...document.querySelectorAll(${JSON.stringify(selector)})].findIndex(item=>!item.disabled&&item.getAttribute('aria-disabled')!=='true'&&item.getClientRects().length&&(!document.querySelector('dialog[open]')||item.closest('dialog[open]')))+1`,selector)-1;
    await evaluate(`document.querySelectorAll(${JSON.stringify(selector)})[${target}].click()`);
  }
  async function choose(selector,value){
    await until(`Boolean(${q(selector)})`,selector);
    await evaluate(`{const field=${q(selector)};field.value=${JSON.stringify(value)};field.dispatchEvent(new Event('change',{bubbles:true}));}`);
  }
  const scoreTitle=()=>q('.workspace-title h1')+'?.textContent';
  const exportPanel='#output-dialog[open] ';
  const exportReady=()=>until(`!${q(exportPanel+'[data-output-save]')}?.disabled&&Boolean(${q(exportPanel+'[data-output-save]')})`,'Exporteerknop');
  async function pdfReady(){
    await until(q(exportPanel+'[data-output-image] canvas')+'?.width>200','Canvas gemaakt van de PDF');
    await exportReady();
  }
  async function pdfInfo(filename){
    const loader=app.isPackaged?createRequire(path.join(process.resourcesPath,'pdf-runtime/package.json')):require;
    const {getDocument}=await import(pathToFileURL(loader.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href);
    const bytes=await fs.readFile(filename);
    const job=getDocument({data:new Uint8Array(bytes),isEvalSupported:false,disableFontFace:true,useSystemFonts:false,verbosity:0});
    try{
      const pdf=await job.promise,first=await pdf.getPage(1),text=(await first.getTextContent()).items.map(item=>item.str||'').join(' ');
      return {pages:pdf.numPages,width:first.view[2],height:first.view[3],text,sha256:digest(bytes)};
    }finally{await job.destroy();}
  }
  async function step(label,operation){
    let value;
    try{value=await operation();}
    catch(error){throw Error(label+' · '+error.message,{cause:error});}
    report.cases.push({label,...value});await record();
  }
  try{
    await fs.writeFile(fixture,JSON.stringify(projectFixture()));
    await fs.mkdir(folder);
    win.webContents.setBackgroundThrottling(false);
    await until(scoreTitle(),'Hoofdvenster');
    await step('Partij kiezen, liggende PDF, uitsluitend bladpagina twee, annulering en hervatten',async()=>{
      queue.push(fixture);
      await action(command('open')+','+command('open-project'));
      await until(scoreTitle()+'==="Exportproef C"','Vierpartijenproject');
      await action(command('ensemble-view'));
      await action(command('export-dialog'));
      await pdfReady();
      await choose(exportPanel+'[name="part"]','1');
      await pdfReady();
      await action(exportPanel+'[name="range"][value="choose"]');
      await choose(exportPanel+'[name="pages"]','99');
      await until(q(exportPanel+'[data-output-status]')+'?.textContent.includes("van 1 tot en met")','Bereikvalidatie');
      assert.equal(await evaluate(q(exportPanel+'[data-output-save]')+'.disabled'),true);
      await choose(exportPanel+'[name="pages"]','2');
      await pdfReady();
      assert.match(await evaluate(q(exportPanel+'[data-output-page-info]')+'.textContent'),/1 van 1.*bladpagina 2/);
      const expected=args.previewHash;
      await action(exportPanel+'[data-output-save]');
      await until(q(exportPanel+'[data-output-status]')+'?.textContent.includes("Opslag geannuleerd")','Geannuleerde opslag');
      assert.equal(await evaluate(q(exportPanel+'[name="pages"]')+'.value'),'2');
      args.save=path.join(output,'bladpagina-2.pdf');
      await action(exportPanel+'[data-output-save]');
      await until('!document.querySelector("#output-dialog[open]")','Export voltooid');
      const actual=await pdfInfo(path.join(output,'bladpagina-2.pdf'));
      assert.equal(actual.pages,1);
      assert.equal(actual.sha256,expected,'Bewaarde PDF is exact de voorbereide voorvertoning.');
      assert(actual.width>actual.height,'De eigen papieroriëntatie wordt bewaard.');
      assert.match(actual.text,/Trompetproef/);
      assert.doesNotMatch(actual.text,/Saxofoonproef|Tromboneproef/);
      assert.equal(await evaluate(q(command('ensemble-view'))+'?.getAttribute("aria-pressed")'),'true');
      return {pages:actual.pages,sha256:expected,part:'Trompetproef'};
    });
    await step('Losse PDF’s voor vier partijen met behoud van een bestaand bestand',async()=>{
      const existing=path.join(folder,'Exportproef C – Gitaar.pdf');
      await fs.writeFile(existing,'Behoud dit bestand');
      await action(command('export-dialog'));
      await choose(exportPanel+'[name="part"]','all');
      await pdfReady();
      assert.match(await evaluate(q(exportPanel+'[data-output-batch-note]')+'.textContent'),/alle pagina’s/);
      await action(exportPanel+'[data-output-save]');
      await until('!document.querySelector("#output-dialog[open]")','Afzonderlijke exports');
      assert.equal(await fs.readFile(existing,'utf8'),'Behoud dit bestand');
      for(const [name,suffix] of [['Gitaar',' (2)'],['Trompetproef',''],['Saxofoonproef',''],['Tromboneproef','']]){
        const data=await pdfInfo(path.join(folder,`Exportproef C – ${name}${suffix}.pdf`));
        assert.equal(data.pages,3,name);
        assert.match(data.text,new RegExp(name));
      }
      return {files:4,withoutOverwrite:true};
    });
    await step('MusicXML en MIDI van de gekozen partij, met laatste PDF-map hergebruikt',async()=>{
      for(const [format,extension] of [['xml','musicxml'],['midi','mid']]){
        await action(command('export-dialog'));
        await choose(exportPanel+'[name="format"]',format);
        await choose(exportPanel+'[name="part"]','3');
        await exportReady();
        args.save=path.join(output,`trombone.${extension}`);
        await action(exportPanel+'[data-output-save]');
        await until('!document.querySelector("#output-dialog[open]")','Partij opgeslagen');
        const bytes=await fs.readFile(path.join(output,`trombone.${extension}`));
        if(format==='xml'){assert.match(bytes.toString(),/<part-name>Tromboneproef<\/part-name>/);assert.doesNotMatch(bytes.toString(),/Trompetproef/);}
        else assert.equal(bytes.subarray(0,4).toString(),'MThd');
      }
      await action(command('export-dialog'));
      await pdfReady();
      await action(exportPanel+'[data-output-save]');
      await until(q(exportPanel+'[data-output-status]')+'?.textContent.includes("Opslag geannuleerd")','PDF-locatie terug');
      assert.equal(path.dirname(requested.at(-1).defaultPath),folder);
      await action(exportPanel+'[data-output-cancel]');
      return {formats:['xml','midi']};
    });
    await step('Oorzaak en herstel zichtbaar bij PDF-fout, paginakeuze behouden en annuleren beschermt het open project',async()=>{
      queue.push(path.join(folder,'Exportproef C – Trompetproef.pdf'));
      await action(command('open-project'));
      await until(q('.scan-preview [name="pages"]')+'?.disabled===false','PDF-paginakeuze');
      await choose('.scan-preview [name="pages"]','2');
      await action('.scan-preview [value="scan"]');
      await until(q('#import-failure [data-import-cause]')+'?.textContent.includes("gesimuleerde herkenningsfout")','Leesbare importfout');
      assert.match(await evaluate(q('#import-failure')+'.innerText'),/Ander bestand kiezen|Opnieuw proberen/);
      assert.match(await evaluate(q('#import-failure')+'.innerText'),/ongewijzigd/);
      assert.equal(await evaluate(scoreTitle()),'Exportproef C');
      await action(command('import-retry'));
      await until(q('.scan-preview [name="pages"]')+'?.disabled===false','Dezelfde PDF opnieuw');
      assert.equal(await evaluate(q('.scan-preview [name="pages"]')+'.value'),'2');
      await action('.scan-preview [value="scan"]');
      await until(q('#busy-strip')+'?.getClientRects().length','Tweede notenherkenning');
      await action(command('cancel'));
      await until(q('#notice')+'?.textContent.includes("project is ongewijzigd")','Terugmelding over resultaat');
      assert.deepEqual(recognitions.map(item=>item.pages),[[2],[2]]);
      assert.equal(await evaluate(scoreTitle()),'Exportproef C');
      return {recognitionAttempts:recognitions};
    });
    await step('Vaste zoekcatalogus, bronpartij kiezen en duidelijke PDF-uitvoer',async()=>{
      globalThis.fetch=async url=>{
        const address=new URL(url);assert.equal(address.origin,'https://archive.org');
        if(address.pathname==='/advancedsearch.php')return Response.json({response:{numFound:1,docs:[{identifier:'audit-c-fixture'}]}});
        if(address.pathname==='/metadata/audit-c-fixture')return Response.json({metadata:{title:catalogTitle},files:[{name:'gitaar.musicxml',source:'original',size:Buffer.byteLength(catalogScore)}]});
        if(address.pathname==='/download/audit-c-fixture/gitaar.musicxml')return new Response(catalogScore);
        throw Error('Onverwachte zoekbron: '+address.pathname);
      };
      await action(command('ribbon:files'));
      await action(command('library-search'));
      await choose('#search-title',catalogTitle);
      await evaluate(q('#search-form')+'.requestSubmit()');
      await action(command('edition:0'));
      await action(command('part:0'));
      await until(scoreTitle()+'==='+JSON.stringify(catalogTitle),'Cataloguspartij verschijnt op het blad');
      await action(command('export-dialog'));
      await pdfReady();
      args.save=path.join(output,'gezochte-gitaar.pdf');
      await action(exportPanel+'[data-output-save]');
      await until('!document.querySelector("#output-dialog[open]")','Gezochte partij geëxporteerd');
      const data=await pdfInfo(path.join(output,'gezochte-gitaar.pdf'));
      assert.match(data.text,/Gitaar 1/);
      return {pages:data.pages,part:'Gitaar 1'};
    });
    assert.deepEqual(report.errors,[]);
    report.status='passed';
  }catch(error){report.status='failed';report.error=error.stack;}
  finally{
    dialog.showOpenDialog=open;dialog.showSaveDialog=save;wc.printToPDF=print;globalThis.fetch=fetch;
    wc.removeListener('console-message',onError);await record();
  }
  return report.status==='passed'?0:1;
}
module.exports={runAuditCFiles};
