'use strict';
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {pathToFileURL}=require('node:url');
const {createHash,webcrypto}=require('node:crypto');
const {build}=require('esbuild');
globalThis.crypto??=webcrypto;
const root=path.resolve(__dirname,'..');
const option=(name,fallback)=>process.argv.find(value=>value.startsWith(`--${name}=`))?.slice(name.length+3)??fallback;
const recognitionRoot=path.resolve(option('recognition',path.join(root,'test-results/a4-batch/recognition')));
const output=path.resolve(option('output',path.join(root,'test-results/a4-batch/exports')));
const scoresRoot=option('scores','');
const watch=process.argv.includes('--watch');
const selection=option('select','').toLowerCase();
const selectedIds=new Set(option('ids','').split(',').filter(Boolean));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const safe=value=>String(value).replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').replace(/[. ]+$/,'').slice(0,110)||'Partij';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
// A background Electron run must not retain the short-lived caller's pipes.
// Log directly to disk, including errors, so a closed pipe cannot open dialogs.
require('node:fs').mkdirSync(output,{recursive:true});
const logFile=path.join(output,'batch-export.log');
const log=(...values)=>require('node:fs').appendFileSync(logFile,`${new Date().toISOString()} ${values.map(value=>value instanceof Error?value.stack:typeof value==='string'?value:JSON.stringify(value)).join(' ')}\n`);
console.log=log;console.error=(...values)=>log('ERROR',...values);console.warn=(...values)=>log('WARN',...values);
for(const stream of [process.stdout,process.stderr])stream.on('error',error=>{if(error.code!=='EPIPE')log('STREAM ERROR',error);});
process.on('uncaughtException',error=>{log('UNCAUGHT EXCEPTION',error);app.exit(1);});
process.on('unhandledRejection',error=>{log('UNHANDLED REJECTION',error);app.exit(1);});
let win;
app.setPath('userData',require('node:fs').mkdtempSync(path.join(os.tmpdir(),'gc-a4-export-')));
app.disableHardwareAcceleration();
app.whenReady().then(async()=>{
  if(process.argv.includes('--probe-closed-pipe')){
    console.log('CLOSED_PIPE_PROBE: disk logging remains available after the parent closes both pipes.');
    console.error('CLOSED_PIPE_PROBE: errors are written to the same durable log.');
    await fs.writeFile(path.join(output,'closed-pipe-probe.json'),JSON.stringify({status:'passed',pid:process.pid,logFile}));
    app.exit(0);return;
  }
  const {importMusic}=await import(pathToFileURL(path.join(root,'src/sources.mjs')).href);
  const {arrangeScore,GUITAR_TUNINGS}=await import(pathToFileURL(path.join(root,'src/arrangement.mjs')).href);
  const {projectBytes,parseProject,verifyScore}=await import(pathToFileURL(path.join(root,'src/project.mjs')).href);
  const {scoreToXml,scoreToMidi}=await import(pathToFileURL(path.join(root,'src/export.mjs')).href);
  const {performedScoreTiming}=await import(pathToFileURL(path.join(root,'src/practice.mjs')).href);
  const {guitarizeRecognizedScore}=await import(pathToFileURL(path.join(root,'scripts/a4-batch-pitch.mjs')).href);
  const {verifiedPdfTranscription}=await import(pathToFileURL(path.join(root,'src/verified-pdf.mjs')).href);
  await fs.mkdir(output,{recursive:true});
  const runtime=path.join(output,'.runtime');await fs.mkdir(runtime,{recursive:true});
  await build({stdin:{contents:"import {renderSheet} from './src/notation.mjs'; window.renderSheet=renderSheet;",resolveDir:root},bundle:true,platform:'browser',outfile:path.join(runtime,'render.js')});
  const asset=(await fs.readdir(path.join(root,'dist/assets'))).find(name=>/^index-.*\.css$/.test(name));
  if(!asset)throw Error('Bouw eerst de appstijlen.');
  const html=path.join(runtime,'index.html');
  await fs.writeFile(html,`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="${pathToFileURL(path.join(root,'dist/assets',asset)).href}"><div id="sheet" class="sheet-root"></div><script src="render.js"></script>`);
  win=new BrowserWindow({show:false,width:1440,height:1000,webPreferences:{sandbox:true,contextIsolation:true,offscreen:true}});
  const consoleErrors=[];win.webContents.on('console-message',event=>{if(event.level==='error'||event.level===3)consoleErrors.push(event.message);});
  await win.loadFile(html);await win.webContents.executeJavaScript('document.fonts.ready.then(()=>true)');
  const softwareVersion=JSON.parse(await fs.readFile(path.join(root,'package.json'),'utf8')).version;
  const moduleHashes={};
  for(const file of ['src/sources.mjs','src/arrangement.mjs','src/notation.mjs','src/project.mjs','src/export.mjs','src/practice.mjs','scripts/a4-batch-pitch.mjs','scripts/a4-batch-export.cjs'])moduleHashes[file]=sha(await fs.readFile(path.join(root,file)));
  moduleHashes['rendererBundle']=sha(await fs.readFile(path.join(runtime,'render.js')));
  const manifest={kind:'guitarist-companion-a4-export',version:1,softwareVersion,moduleHashes,started:new Date().toISOString(),status:'running',recognitionRoot,output,scoresRoot:scoresRoot||null,sources:[]};
  let existing;try{existing=JSON.parse(await fs.readFile(path.join(output,'manifest.json'),'utf8'));}catch{}
  if(existing?.sources)manifest.sources=existing.sources;
  const record=()=>fs.writeFile(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
  async function exportSource(source,report){
    const directory=path.join(output,source.id);await fs.mkdir(directory,{recursive:true});
    const item={source:{name:source.name,path:source.path,sha256:source.sha256,id:source.id},status:'running',started:new Date().toISOString(),parts:[],warnings:[]};
    const prior=manifest.sources.findIndex(row=>row.source.id===source.id);
    if(prior>=0)manifest.sources[prior]=item;else manifest.sources.push(item);
    await record();
    try{
      const sourceBytes=new Uint8Array(await fs.readFile(source.path));
      if(sha(sourceBytes)!==source.sha256)throw Error('De bron-PDF is gewijzigd na inventarisatie.');
      const scoreCandidates=[];
      let repaired;
      if(scoresRoot){
        for(const candidate of [path.join(scoresRoot,source.id,'score.json'),path.join(scoresRoot,`${source.id}.json`)]){
          try{repaired=JSON.parse(await fs.readFile(candidate,'utf8'));break;}catch(error){if(error.code!=='ENOENT')throw error;}
        }
      }
      const checked=repaired&&verifiedPdfTranscription({recognition:{sourceSha256:source.sha256},origin:{filename:source.name,format:'PDF',sourceSha256:source.sha256}},source.sha256,[]);
      if(checked?.recognition?.sourceVerified&&!repaired.batchSourceCheck){
        // Approved Big Butter/Baby Brown corrections take precedence over a
        // fresh unreviewed vector extraction, including user-confirmed repeats.
        scoreCandidates.push({score:checked,number:1,method:'exact-source-checked-transcription'});
      }
      else if(repaired){
        repaired.origin={...repaired.origin,filename:source.name,format:'PDF',sourceSha256:source.sha256};
        repaired.recognition={...repaired.recognition,sourceSha256:source.sha256,reviewRequired:!repaired.recognition?.sourceVerified};
        verifyScore(repaired);scoreCandidates.push({score:repaired,number:1,method:'source-repaired-model'});
      }
      else for(const [resultIndex,result] of report.results.entries()){
        const resultPath=path.join(recognitionRoot,source.id,result.relativePath),bytes=new Uint8Array(await fs.readFile(resultPath));
        const response={...result,bytes};
        let score;
        if(resultIndex===0)score=await importMusic({name:source.name,bytes:sourceBytes},{recognize:async()=>response,pages:[]});
        else{
          score=await importMusic({name:result.name,bytes});
          score.origin={filename:source.name,format:'PDF',sourceSha256:source.sha256,recognizedPart:result.name};
          score.recognition={engine:'lokale notenherkenning',reviewRequired:true,sourceSha256:source.sha256,partial:result.recognition.partial};
          score.warnings.push(...result.warnings,'Aanvullende herkende deelpartituur; vergelijk met de bron-PDF.');
        }
        if(!score)throw Error('De PDF-import leverde geen score.');
        if(report.results.length>1)score.warnings.push(`Alle ${report.results.length} herkende deelpartituren zijn afzonderlijk bewaard.`);
        await fs.writeFile(path.join(directory,`recognized-score-${resultIndex+1}.json`),JSON.stringify(score,null,2));
        guitarizeRecognizedScore(score,bytes);
        scoreCandidates.push({score,number:resultIndex+1,method:score.recognition?.sourceVerified?'exact-source-checked-transcription':'audiveris-candidate'});
      }
      const exportCandidates=[];
      for(const candidate of scoreCandidates){
        const variants=candidate.score.batchExportVariants;
        if(variants==null){exportCandidates.push({...candidate,number:exportCandidates.length+1});continue;}
        if(!Array.isArray(variants)||!variants.length||variants.length>8)throw Error('Ongeldige uitvoeringsvarianten.');
        for(const variant of variants){
          if(typeof variant?.name!=='string'||!variant.name.trim()||variant.name.length>120||!['staff','tab','both'].includes(variant.notation)||!Object.hasOwn(GUITAR_TUNINGS,variant.tuning))throw Error('Ongeldige stemming of notatie in uitvoeringsvariant.');
          const score=structuredClone(candidate.score);
          score.batchExportVariant={name:variant.name,notation:variant.notation,tuning:variant.tuning};
          for(const part of score.parts)part.name=`${part.name} · ${variant.name}`;
          const tuningLabel=variant.tuning==='dadgad'?'DADGAD (D2 A2 D3 G3 A3 D4)':variant.tuning==='standard'?'standaard (E2 A2 D3 G3 B3 E4)':variant.tuning;
          score.warnings=[...(score.warnings??[]),`Uitvoeringsvariant: ${variant.name}. Stemming: ${tuningLabel}. Alle bronnoten blijven behouden.`];
          exportCandidates.push({...candidate,score,number:exportCandidates.length+1,variant:score.batchExportVariant,settings:{notation:variant.notation,tuning:variant.tuning}});
        }
      }
      for(const {score,number,method,settings:variantSettings,variant} of exportCandidates){
        verifyScore(score);
        await fs.writeFile(path.join(directory,exportCandidates.length===1?'score.json':`score-${number}.json`),JSON.stringify(score,null,2));
        for(const [partIndex,part] of score.parts.entries()){
          const row={scoreNumber:number,partId:part.id,partName:part.name,method,status:'pending',reviewRequired:!score.recognition?.sourceVerified,sourceNotes:part.notes.length,sourceChords:part.chords.length};
          if(variant)row.variant=variant;
          item.parts.push(row);
          if(part.instrument==='drums'||!(part.notes.length||part.chords.length)){row.status='preserved-not-guitar-exported';continue;}
          try{
            const settings={mode:'original',notation:'both',neckPosition:1,maxFret:24,measuresPerLine:4,noteSize:85,staffHeight:90,tabHeight:85,textSize:90,margin:35,systemGap:10,showChords:true,chordGripDisplay:'none',sheetStyle:'jazz',...variantSettings};
            const arranged=arrangeScore(score,part.id,settings);
            if(arranged.part.notes.length!==part.notes.length)throw Error('Een gitaarbewerking verliest bronnoten; kandidaat niet geëxporteerd.');
            const basename=safe(`${String(number).padStart(2,'0')}-${String(partIndex+1).padStart(2,'0')} ${path.basename(source.name,'.pdf')} - ${part.name}`);
            const files={project:`${basename}.guitarist`,pdf:`${basename}.pdf`,musicxml:`${basename}.musicxml`,midi:`${basename}.mid`};
            const project=projectBytes(score,part.id,settings,{bpm:score.tempo,firstMeasure:1,lastMeasure:Math.min(4,(part.measures??score.measures).length),loops:1});
            parseProject(project);await fs.writeFile(path.join(directory,files.project),project);
            await fs.writeFile(path.join(directory,files.musicxml),scoreToXml(arranged.score));
            if(score.sourceFormReview?.performanceUnsupported===true){
              await fs.rm(path.join(directory,files.midi),{force:true});
              delete files.midi;row.performanceUnsupported=true;
              row.midiError='De volledige afspeelvolgorde is niet brongetrouw vastgelegd; gebruik dit project voor bladbewerking.';
            }else{
              try{const timing=performedScoreTiming(arranged.score);row.performedMeasures=timing.bars.length;row.performedBeats=timing.beatLength;await fs.writeFile(path.join(directory,files.midi),scoreToMidi(arranged.score));}catch(error){await fs.rm(path.join(directory,files.midi),{force:true});delete files.midi;row.midiError=error.message;}
            }
            const priorErrors=consoleErrors.length;
            row.render=await win.webContents.executeJavaScript(`(async()=>{const score=${JSON.stringify(arranged.score)},settings=${JSON.stringify({...settings,editable:false})};window.renderSheet(document.querySelector('#sheet'),score,settings);await document.fonts.ready;const result=window.renderSheet(document.querySelector('#sheet'),score,settings);await document.fonts.ready;return {result,fontsReady:document.fonts.status==='loaded',bars:document.querySelectorAll('#sheet .music-bar').length,printedChords:document.querySelectorAll('#sheet .chord-symbol').length,rowsFit:[...document.querySelectorAll('#sheet .paper')].every(page=>[...page.querySelectorAll('.music-line')].every(line=>line.getBoundingClientRect().bottom<=page.querySelector('.paper-foot').getBoundingClientRect().top+1))};})()`);
            if(row.render.bars!==(arranged.score.parts[0].measures??arranged.score.measures).length)throw Error('De PDFvoorvertoning mist maten.');
            await fs.writeFile(path.join(directory,files.pdf),await win.webContents.printToPDF({preferCSSPageSize:true,printBackground:true}));
            row.consoleErrors=consoleErrors.slice(priorErrors);row.files=files;row.status='exported-candidate';
            row.unplayable=arranged.part.notes.filter(note=>note.unplayable).length;
            row.warnings=arranged.warnings??[];
            if(row.performanceUnsupported&&!row.warnings.includes(row.midiError))row.warnings.push(row.midiError);
            row.hashes={};for(const [kind,file] of Object.entries(files))row.hashes[kind]=sha(await fs.readFile(path.join(directory,file)));
          }catch(error){row.status='failed';row.error=error.stack??String(error);}
          await record();
        }
      }
      item.status=item.parts.some(part=>part.status==='failed')?'exported-with-errors':'exported';
      if(!item.parts.some(part=>part.status==='exported-candidate'))throw Error('Geen leesbare gitaarpartij kon worden geëxporteerd.');
      console.log(`EXPORT ${source.name}: ${item.parts.filter(row=>row.status==='exported-candidate').length} kandidaten`);
    }catch(error){item.status='failed';item.error=error.stack??String(error);console.log(`EXPORT FAIL ${source.name}: ${error.message}`);}
    item.finished=new Date().toISOString();await fs.writeFile(path.join(directory,'export-report.json'),JSON.stringify(item,null,2));await record();
  }
  const attempted=new Set();
  while(true){
    let recognized;
    try{recognized=JSON.parse(await fs.readFile(path.join(recognitionRoot,'manifest.json'),'utf8'));}catch(error){if(!watch)throw error;await wait(5000);continue;}
    for(const source of recognized.sources.filter(source=>source.status==='recognized'&&(!selection||source.name.toLowerCase().includes(selection))&&(!selectedIds.size||selectedIds.has(source.id)))){
      if(attempted.has(source.id))continue;
      const prior=manifest.sources.find(row=>row.source.id===source.id);
      if(prior?.status==='exported'&&!process.argv.includes('--force'))continue;
      if(prior&&!process.argv.includes('--retry')&&!process.argv.includes('--force'))continue;
      attempted.add(source.id);
      const report=JSON.parse(await fs.readFile(source.report,'utf8'));
      await exportSource(source,report);
    }
    await record();
    if(!watch||recognized.status!=='running')break;
    await wait(5000);
  }
  manifest.status=manifest.sources.some(source=>source.status!=='exported')?'completed-with-errors':'completed';manifest.finished=new Date().toISOString();manifest.consoleErrors=consoleErrors;
  await record();console.log(JSON.stringify({status:manifest.status,sources:manifest.sources.length,parts:manifest.sources.flatMap(row=>row.parts).filter(row=>row.status==='exported-candidate').length,output}));
  win.destroy();app.exit(manifest.status==='completed'?0:1);
}).catch(error=>{console.error(error);app.exit(1);});
