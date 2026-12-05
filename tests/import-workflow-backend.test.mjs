import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {zipSync} from 'fflate';
import {previewMusicPart,resolveMusicPart,searchMusic,inspectEdition,importMusic} from '../src/sources.mjs';
import {MAX_PDF_BYTES,pdfRecognitionBudgetMs} from '../src/pdf-limits.mjs';
const require=createRequire(import.meta.url);
const {createRecognitionProgress}=require('../desktop/recognition-progress.cjs');
const {createPdfInspector}=require('../desktop/pdf-info.cjs');
const {createPublicRequests,musicSearchUrl}=require('../desktop/public-requests.cjs');
const {mainRequest}=require('../desktop/ipc-contracts.cjs');
const bytes=text=>new TextEncoder().encode(text);
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('scan preparation accepts only supported modes and PDF pages within the recognition scope',()=>{
  const recognitionRequest=payload=>mainRequest('recognize',payload);
  const request={name:'viool.pdf',bytes:bytes('%PDF-test'),pages:[3,4,5]};
  assert.deepEqual(recognitionRequest({...request,notationOnly:true,scanPreparation:{mode:'paper',pages:[5,3]}}).scanPreparation,{mode:'paper',pages:[3,5]});
  assert.equal(recognitionRequest(request).scanPreparation,undefined);
  for(const scanPreparation of [{mode:'unknown',pages:[3]},{mode:'paper',pages:[]},{mode:'paper',pages:[3,3]},{mode:'paper',pages:[2]},{mode:'grayscale',pages:[3,,5]}]){
    assert.throws(()=>recognitionRequest({...request,scanPreparation}),/bestaande PDF-pagina’s/);
  }
  assert.throws(()=>recognitionRequest({...request,name:'viool.png',scanPreparation:{mode:'paper',pages:[3]}}),/bestaande PDF-pagina’s/);
});

test('long PDF ranges get proportionate recognition time and remain cancelable',async()=>{
  assert.equal(pdfRecognitionBudgetMs(1),360_000);
  assert.equal(pdfRecognitionBudgetMs(220)-pdfRecognitionBudgetMs(120),100*75_000);
  assert.throws(()=>pdfRecognitionBudgetMs(501),/aantal gekozen/);
  let selected;
  const score=await importMusic({name:'lang.pdf',bytes:bytes('%PDF-test')},{
    pages:'2-220, 100-150',recognize:async({pages})=>{selected=pages;return {canceled:true};},
  });
  assert.deepEqual(selected,Array.from({length:219},(_,index)=>index+2));
  assert.equal(score,null);
});

test('recognition events reflect real log steps and pages, sanitize detail, and stop heartbeat after cancellation/completion',()=>{
 const events=[];let clock=1000,pulse,clears=0;
 const progress=createRecognitionProgress({jobId:'own-job',send:row=>events.push(row),now:()=>clock,every:fn=>{pulse=fn;return {unref(){}};},clear:()=>{clears++;}});
 progress.update('prepare','Bron\u0000 voorbereiden');
 clock=2500;pulse();assert.equal(events.at(-1).elapsedMs,1500);
 progress.update('recognize','Leest lokaal');
 progress.readLog('INFO [Book] Book 560 | 6 sheets in C:\\private\\source.pdf\nINFO [source#3] StepMon');
 progress.readLog('itoring 98 | GRID\nINFO [source#3] StepMonitoring.java:98 | RHYTHMS\n');
 assert.equal(events.at(-1).page,3);assert.equal(events.at(-1).pageCount,6);assert.match(events.at(-1).detail,/Ritme/);
 assert.ok(events.every(row=>!Object.hasOwn(row,'percent')&&!row.detail.includes('private')&&!row.detail.includes('\u0000')));
 progress.update('recover','Akkoordtekens controleren');progress.cancel();assert.equal(events.at(-1).phase,'recover');assert.equal(events.at(-1).cancelRequested,true);
 progress.finish('canceled','Geannuleerd');const count=events.length;
 pulse();progress.readLog('INFO [source#4] StepMonitoring 98 | PAGE\n');progress.finish();
 assert.equal(events.length,count);assert.equal(clears,1);assert.equal(events.at(-1).state,'canceled');assert.equal(events.at(-1).phase,'done');
});

test('preload progress subscriptions hide Electron events and unsubscribe idempotently',async()=>{
 const source=await fs.readFile(new URL('../desktop/preload.cjs',import.meta.url),'utf8');let api;
 const listeners=new Set(),calls=[];
 vm.runInNewContext(source,{require:()=>({contextBridge:{exposeInMainWorld:(_name,value)=>{api=value;}},ipcRenderer:{
  invoke:(...args)=>{calls.push(args);return Promise.resolve();},on:(channel,fn)=>{assert.equal(channel,'guitarist:recognition-progress');listeners.add(fn);},
  removeListener:(_channel,fn)=>listeners.delete(fn),
 }})});
 const received=[],unsubscribe=api.onRecognitionProgress(value=>received.push(value));
 const payload={phase:'recognize',jobId:'j'};for(const fn of listeners)fn({sender:'hidden'},payload);
 assert.deepEqual(received,[payload]);unsubscribe();unsubscribe();assert.equal(listeners.size,0);
 assert.throws(()=>api.onRecognitionProgress('bad'));
 await api.inspectPdf({name:'x.pdf'});await api.cancelRequest({requestId:'id'});await api.openMusicSearch({provider:'songsterr',query:'test'});
 assert.deepEqual(calls.map(row=>row[0]),['guitarist:inspect-pdf','guitarist:cancel-request','guitarist:open-music-search']);
});

test('PDF metadata inspection is byte-bounded, content-cached, sanitized, disposed and source-name independent',async()=>{
 let loaded=0,destroyed=0;
 const inspect=createPdfInspector({loadDocument:async binary=>{assert.equal(Buffer.isBuffer(binary),false);loaded++;return {numPages:3,async getMetadata(){return {info:{Title:'Titel\u0000',Author:'Auteur\nnaam'}};},async getPage(number){assert.equal(number,1);return {rotate:90,getViewport:()=>({width:842,height:595})};},async destroy(){destroyed++;}};}});
 const original=bytes('%PDF-local-test'),info=await inspect({name:'first.pdf',bytes:Buffer.from(original)});
 assert.equal(info.pageCount,3);assert.equal(info.title,'Titel');assert.equal(info.author,'Auteur naam');assert.equal(info.firstPage.rotation,90);
 info.firstPage.width=1;const same=await inspect({name:'renamed.pdf',bytes:original});assert.equal(same.name,'renamed.pdf');assert.equal(same.firstPage.width,842);
 assert.equal(loaded,1);assert.equal(destroyed,1);assert.equal(original[0],37);
 await assert.rejects(()=>inspect({bytes:new Uint8Array(MAX_PDF_BYTES+1)}),/96 MB/);
 await assert.rejects(()=>inspect({bytes:bytes('not pdf')}),/geldige PDF/);assert.equal(loaded,1);
 const bad=createPdfInspector({loadDocument:async()=>({numPages:501,async destroy(){destroyed++;}})});
 await assert.rejects(()=>bad({name:'big.pdf',bytes:original}),/500 pagina/);assert.equal(destroyed,2);
 const pending=deferred(),controller=new AbortController();let disposed=0;
 const slow=createPdfInspector({loadDocument:async()=>pending.promise}),result=slow({bytes:original,signal:controller.signal});
 controller.abort(Error('gestopt'));pending.resolve({numPages:1,async destroy(){disposed++;}});
 await assert.rejects(()=>result,/gestopt/);assert.equal(disposed,1);
});

test('public requests cancel the actual fetch, enforce UUID and pending limits, and release every slot on abort or failure',async()=>{
 const signals=[],client=createPublicRequests({maxPending:2,fetcher:async(_url,{signal})=>new Promise((_resolve,reject)=>{
  signals.push(signal);signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
 })});
 const a=randomUUID(),b=randomUUID(),url='https://archive.org/metadata/test';
 const first=client.request({url,type:'json',requestId:a});const firstRejected=assert.rejects(first,/geannuleerd/);
 const second=client.request({url,type:'bytes',requestId:b});const secondRejected=assert.rejects(second,/geannuleerd/);
 await assert.rejects(()=>client.request({url,type:'json',requestId:a.toUpperCase()}),/loopt al/);
 await assert.rejects(()=>client.request({url,type:'json',requestId:randomUUID()}),/te veel/);
 for(const id of ['not-a-uuid',42,{},null])await assert.rejects(()=>client.request({url,type:'json',requestId:id}),/aanvraagcode/);
 for(const request of [null,{requestId:'path/to/file'},{requestId:42}])assert.throws(()=>client.cancel(request),/aanvraagcode/);
 assert.equal(client.cancel({requestId:a.toUpperCase()}),true);assert.equal(signals[0].aborted,true);assert.equal(client.cancel({requestId:a}),false);
 client.cancelAll();await Promise.all([firstRejected,secondRejected]);assert.equal(client.cancel({requestId:b}),false);
 const again=client.request({url,type:'bytes',requestId:a});const rejectedAgain=assert.rejects(again,/geannuleerd/);
 client.cancel({requestId:a});await rejectedAgain;
 const broken=createPublicRequests({maxPending:1,fetcher:async()=>{throw Error('offline');}});
 for(let i=0;i<3;i++)await assert.rejects(()=>broken.request({url,type:'json',requestId:a}),/offline/);
});

test('fixed website search URLs encode the query as data and never accept a supplied external destination',()=>{
 const query='Du Hast & https://evil.invalid/#<script>';
 const song=new URL(musicSearchUrl({provider:'songsterr',query}));
 assert.equal(song.origin,'https://www.songsterr.com');assert.equal(song.searchParams.get('pattern'),query);assert.equal(song.hash,'');
 const imslp=new URL(musicSearchUrl({provider:'imslp',query:'Debussy L.113'}));
 assert.equal(imslp.origin,'https://imslp.org');assert.equal(imslp.pathname,'/wiki/Special:Search');assert.equal(imslp.searchParams.get('search'),'Debussy L.113');
 for(const data of [{provider:'evil',query:'x'},{provider:'https://evil.invalid',query:'x'},{provider:'songsterr',query:''},{provider:'imslp',query:'x'.repeat(241)}])assert.throws(()=>musicSearchUrl(data));
});

test('the official Vic Firth PDF is an explicit, limited duration alternative source for Tool’s Pneuma',async()=>{
 const url='https://ae.vicfirth.com/wp-content/uploads/Danny_Carey-Pneuma_LTM_Music.pdf',fetchCalls=[];
 const client=createPublicRequests({fetcher:async address=>{fetchCalls.push(address.href);return new Response('%PDF-excerpt');}});
 await assert.rejects(()=>client.request({url,type:'json'}),/als PDF/);
 for(const invalid of [url+'?alternate=1',url+'#page=1',url.replace('Pneuma','Andere'),url.replace('https:','http:')])
  await assert.rejects(()=>client.request({url:invalid,type:'bytes'}),/niet ondersteund/);
 const redirected=createPublicRequests({fetcher:async()=>new Response('',{status:302,headers:{location:'https://archive.org/metadata/other'}})});
 await assert.rejects(()=>redirected.request({url,type:'bytes'}),/officiële PDF is verplaatst/);
 const request=(address,{type})=>address===url?client.request({url:address,type}):{response:{numFound:0,docs:[]}};
 const result=await searchMusic({title:'Pneuma',artist:'Tool'},{request});
 assert.equal(result.status,'incomplete');assert.equal(result.alternatives.length,0);assert.equal(result.rows.length,1);
 assert.equal(result.rows[0].match,'candidate');assert.equal(result.rows[0].version,'Drums · fragment 5:40–7:40');
 const {choices}=await inspectEdition(result.rows[0]);assert.equal(choices.length,1);assert.equal(choices[0].needsRecognition,true);
 assert.deepEqual(fetchCalls,[],'Zoeken en een bron kiezen downloaden of herkennen het fragment nog niet.');
 assert.equal((await previewMusicPart(choices[0])).scan,true);assert.deepEqual(fetchCalls,[url]);
 for(const fields of [{title:'Pneuma Collective',artist:'Tool'},{title:'Pneuma',artist:'Another Artist'},{title:'Pneuma',artist:'Tool',terms:'Studio album'}])
  assert.equal((await searchMusic(fields,{request})).rows.length,0);
});

function catalog({different=false,files=['score.pdf'],payload=bytes('%PDF-preview')}={}){
 const calls=[];return {calls,request:async(url,{type})=>{
  const value=new URL(url);
  if(value.pathname==='/advancedsearch.php')return {response:{numFound:1,docs:[{identifier:'preview-source'}]}};
  if(value.pathname==='/metadata/preview-source')return {metadata:{title:'Test Piece',artist:different?'Other Artist':'Wanted Artist'},files:files.map(name=>({name,size:payload.length,source:'original'}))};
  if(value.pathname.startsWith('/download/')){calls.push(value.pathname);assert.equal(type,'bytes');return payload;}
  throw Error('unexpected route');
 }};
}

test('source preview uses bound choices and exact alternative consent, then reuses private bytes for real import',async()=>{
 const service=catalog(),search=await searchMusic({title:'Test Piece',artist:'Wanted Artist'},service),choices=await inspectEdition(search.rows[0],service);
 const choice=choices.choices[0];let recognized;
 const preview=await previewMusicPart(choice,service);assert.equal(preview.scan,true);assert.equal(service.calls.length,1);
 const original=preview.bytes.slice();preview.bytes[0]=0;
 const xml=bytes('<score-partwise><part-list><score-part id="G"><part-name>Guitar</part-name></score-part></part-list><part id="G"><measure number="1"><attributes><divisions>1</divisions></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note></measure></part></score-partwise>');
 const resolved=await resolveMusicPart(choice,{...service,recognize:async request=>{recognized=request.bytes.slice();return {name:'score.musicxml',bytes:xml};}});
 assert.deepEqual(recognized,original);assert.equal(resolved.partId,'G');assert.equal(service.calls.length,1,'Preview and import share the same private download.');
 await assert.rejects(()=>previewMusicPart({...choice},service),/Kies eerst/);
 const other=catalog({different:true}),alternative=await searchMusic({title:'Test Piece',artist:'Wanted Artist'},other),offered=await inspectEdition(alternative.alternatives[0],other);
 await assert.rejects(()=>previewMusicPart(offered.choices[0],other),/Bevestig eerst/);assert.equal(other.calls.length,0);
 await previewMusicPart(offered.choices[0],{...other,acceptedAlternative:true});assert.equal(other.calls.length,1);
 const stop=new AbortController();stop.abort();await assert.rejects(()=>previewMusicPart(choice,{...service,signal:stop.signal}));assert.equal(service.calls.length,1);
});

test('preview cache evicts older entries instead of retaining unlimited source files',async()=>{
 const service=catalog({files:Array.from({length:7},(_,i)=>'part-'+i+'.pdf')});
 const search=await searchMusic({title:'Test Piece',artist:'Wanted Artist'},service),found=await inspectEdition(search.rows[0],service);
 for(const choice of found.choices)await previewMusicPart(choice,service);
 assert.equal(service.calls.length,7);
 await previewMusicPart(found.choices[0],service);assert.equal(service.calls.length,8);
});

test('actual main recognition handlers emit prepare/recognize/recover/done only for the current job and clean up after cancel',async()=>{
 const {EventEmitter}=await import('node:events'),{pathToFileURL}=await import('node:url');
 const source=await fs.readFile(new URL('../desktop/main.cjs',import.meta.url),'utf8');
 const audiverisSource=await fs.readFile(new URL('../desktop/audiveris-process.cjs',import.meta.url),'utf8');
 const desktop=path.resolve('desktop'),events=[],removed=[],children=[],handlers=new Map(),xml=Buffer.from('<score-partwise><part-list><score-part id="G"><part-name>Guitar</part-name></score-part></part-list><part id="G"><measure number="1"><attributes><divisions>1</divisions></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note></measure></part></score-partwise>'),timerBudgets=[],chordPages=[],rasterCalls=[];
 const titledMxl=Buffer.from(zipSync({'META-INF/container.xml':bytes('<container><rootfiles><rootfile full-path="score.musicxml"/></rootfiles></container>'),'score.musicxml':bytes(xml.toString().replace('<score-partwise>','<score-partwise><work><work-title>Actual OCR work title</work-title></work>'))}));
 const nativeBook=complete=>zipSync({'book.xml':bytes('<book><sheet number="1" invalid="true"><steps>LOAD BINARY</steps></sheet><sheet number="2"><steps>LOAD BINARY '+(complete?'PAGE':'LINKS')+'</steps>'+(complete?'<page id="1"/>':'')+'</sheet></book>')});
 let mode='success',window,resumed=false,rastered=false;
 const rasterMode=()=>mode.startsWith('raster');
 const disk={access:async()=>{},mkdtemp:async prefix=>prefix+'unit-'+children.length,mkdir:async()=>{},writeFile:async()=>{},
  rm:async target=>{removed.push(target);},readdir:async folder=>path.basename(folder)==='recovered'?[]:[{name:mode==='incomplete'||mode.startsWith('recover')&&!resumed||rasterMode()&&!resumed?'score.omr':rasterMode()?'retry.mxl':'score.musicxml',isFile:()=>true,isDirectory:()=>false}],
  open:async filename=>{const complete=mode!=='incomplete'&&(!rasterMode()||rastered&&mode!=='raster-fail');const payload=filename.endsWith('.omr')?Buffer.from(nativeBook(complete)):filename.endsWith('.mxl')?titledMxl:xml;return {stat:async()=>({size:payload.length,isFile:()=>true}),read:async(buffer,offset,length,position)=>({bytesRead:payload.subarray(position,position+length).copy(buffer,offset)}),close:async()=>{}};},
 };
 const spawn=(_executable,args,{signal})=>{
  const child=new EventEmitter();child.stdout=new EventEmitter();child.stderr=new EventEmitter();child.args=args;child.signal=signal;children.push(child);
  if(args.at(-1).endsWith('.omr'))resumed=true;
  if(args.at(-1).endsWith('retry.pdf'))rastered=true;
  if(mode!=='wait'&&!(mode==='recover-wait'&&resumed))queueMicrotask(()=>{
   child.stdout.emit('data',Buffer.from('INFO [score] Book 560 | 2 sheets in C:\\private.pdf\nINFO [score#2] StepMonitoring 98 | RHYTHMS\n'));
   if(mode==='raster-metronome'){
    child.stderr.emit('data',Buffer.from('at org.audiveris.omr.sig.inter.MetronomeInter.'));
    child.stderr.emit('data',Buffer.from('getNoteGlyph(MetronomeInter.java:1296)\n'));
   }else if(rasterMode())child.stderr.emit('data',Buffer.from('Error processing stub java.lang.NullPointerException Measure.purgeVoices\n'));
   child.emit('close',0);
  });
  else signal.addEventListener('abort',()=>queueMicrotask(()=>{child.emit('error',Error('aborted'));child.emit('close',1);}),{once:true});
  return child;
 };
 const chain={then(){return this;},catch(){return this;}};
 const app={getPath:()=>path.resolve('test-results','backend-unit-profile'),setPath(){},enableSandbox(){},setAppUserModelId(){},whenReady:()=>chain,on(){},quit(){}};
 class BrowserWindow{constructor(){window=this;this.webContents={mainFrame:{url:pathToFileURL(path.resolve('dist/index.html')).href},isDestroyed:()=>false,send:(channel,value)=>events.push({channel,...value}),setWindowOpenHandler(){},on(){}};}on(){}once(){}loadFile(){return Promise.resolve();}}
 const electron={app,BrowserWindow,dialog:{},ipcMain:{handle:(name,fn)=>handlers.set(name,fn)},session:{defaultSession:{setPermissionRequestHandler(){},setPermissionCheckHandler(){},webRequest:{onBeforeRequest(){}},on(){}}},Menu:{setApplicationMenu(){}},shell:{}};
 const audiveris={exports:{}};
 vm.runInNewContext(audiverisSource,{module:audiveris,process:{env:{}},require:name=>name==='node:child_process'?{spawn}:require(name)});
 const omrExports={exports:{}};
 const omrExportSource=await fs.readFile(path.join(desktop,'omr-exports.cjs'),'utf8');
 vm.runInNewContext(omrExportSource,{module:omrExports,AbortSignal,console,require:name=>{
  if(name==='./pdf-chords.cjs')return {recoverPdfChords:async data=>{chordPages.push(data.selectedPages);return {parts:[],warnings:[]};}};
  return name.startsWith('.')?require(path.resolve(desktop,name)):require(name);
 }});
 const context={__dirname:desktop,Buffer,Uint8Array,URL,AbortSignal,AbortController,setTimeout:(fn,ms)=>{timerBudgets.push(ms);return setTimeout(fn,ms);},clearTimeout,console,process:{argv:[],env:{},platform:process.platform},require:name=>{
  if(name==='electron')return electron;if(name==='node:fs/promises')return disk;if(name==='node:child_process')return {spawn};
  if(name==='./audiveris-process.cjs')return audiveris.exports;
  if(name==='./pdf-info.cjs')return {createPdfInspector:()=>async()=>({pageCount:2})};
  if(name==='./omr-exports.cjs')return omrExports.exports;
 if(name==='./pdf-raster.cjs')return {
  rasterizePdf:async data=>{rasterCalls.push(data);if(mode==='raster-wait')await new Promise((_,reject)=>data.signal.addEventListener('abort',()=>reject(data.signal.reason),{once:true}));return {bytes:bytes('%PDF-hybrid'),sourcePages:[1,2],rasterizedPages:[2]};},
  prepareRecognitionPdf:async data=>{rasterCalls.push(data);data.onPrepare();if(mode==='prepare-wait')await new Promise((_,reject)=>data.signal.addEventListener('abort',()=>reject(data.signal.reason),{once:true}));return {input:data.target,tabPages:[],preprocessedPages:data.scanPreparation.pages,notice:''};},
 };
  return name.startsWith('./')?require(path.join(desktop,name)):require(name);
 }};
 vm.runInNewContext('(function(){\n'+source+'\n;globalThis.audit={start};\n})()',context);await context.audit.start();
 const sender=window.webContents,event={sender,senderFrame:sender.mainFrame},recognize=handlers.get('guitarist:recognize');
 const result=await recognize(event,{name:'piece.pdf',bytes:bytes('%PDF-valid')});
 assert.equal(result.name,'piece.musicxml');assert.deepEqual([...new Set(events.map(row=>row.phase))],['prepare','recognize','recover','done']);
 const fallbackTitle=await importMusic({name:'piece.pdf',bytes:bytes('%PDF-valid')},{recognize:async()=>result});assert.equal(fallbackTitle.title,'piece');
 assert.equal(events.at(-1).state,'completed');assert.equal(result.recognition.jobId,events[0].jobId);assert.equal(events.find(row=>row.detail.includes('Ritme')).page,2);
 assert.equal(new Set(events.map(row=>row.jobId)).size,1);assert.ok(events.every(row=>!row.detail.includes('private')&&!('percent' in row)));
 const previous=events[0].jobId;events.length=0;mode='wait';
 const running=recognize(event,{name:'piece.pdf',bytes:bytes('%PDF-valid')});for(let i=0;i<50&&children.length<2;i++)await tick();
 assert.equal(await handlers.get('guitarist:cancel-recognition')(event),true);
 const canceled=await running;assert.equal(canceled.canceled,true);assert.equal(events.at(-1).state,'canceled');assert.notEqual(events[0].jobId,previous);
 assert.equal(await handlers.get('guitarist:cancel-recognition')(event),false);
 assert.equal(removed.length,2);assert.ok(removed.every(name=>path.basename(name).startsWith('gc-omr-')));
 events.length=0;
 await assert.rejects(()=>recognize(event,{name:'piece.pdf',bytes:bytes('%PDF-valid'),pages:[3]}),/2 pagina’s/);
 assert.equal(children.length,2);assert.equal(events.at(-1).state,'failed');
 mode='incomplete';events.length=0;
 await assert.rejects(()=>recognize(event,{name:'piece.pdf',bytes:bytes('%PDF-valid')}),/bronpagina’s 2 niet afronden/);
 assert.equal(children.length,3,'An incomplete music page is never silently skipped.');
 mode='recover';resumed=false;const budgets=timerBudgets.length;
 const recovered=await recognize(event,{name:'piece.pdf',bytes:bytes('%PDF-valid')});
 assert.equal(children.length,5);
 assert.deepEqual(timerBudgets.slice(budgets),[pdfRecognitionBudgetMs(500),pdfRecognitionBudgetMs(2)],
  'The budget is refined once from the PDF page count and shared by recognition and recovery.');
 assert.equal(children[3].signal,children[4].signal);
 assert.equal(children[4].args.at(-1).endsWith('.omr'),true);
 assert.ok(!children[4].args.includes('-sheets'),'Whole-book recovery keeps Audiveris movement indices and lets it skip invalid sheets.');
 assert.deepEqual(Array.from(recovered.recognition.sourcePages),[2]);assert.deepEqual(Array.from(recovered.recognition.skippedPages),[1]);
 assert.equal(recovered.recognition.partial,true);assert.deepEqual(Array.from(chordPages.at(-1)),[2]);
 mode='recover-wait';resumed=false;
 const retrying=recognize(event,{name:'piece.pdf',bytes:bytes('%PDF-valid')});for(let i=0;i<50&&children.length<7;i++)await tick();
 assert.equal(children.length,7);assert.equal(await handlers.get('guitarist:cancel-recognition')(event),true);
 assert.equal((await retrying).canceled,true);assert.equal(events.at(-1).state,'canceled');
 mode='raster';resumed=false;rastered=false;const beforeRaster=children.length,beforeTimer=timerBudgets.length;
 const rasterResult=await recognize(event,{name:'chosen-original.PDF',bytes:bytes('%PDF-valid')});
 assert.equal(rasterResult.name,'chosen-original.mxl','The temporary retry.mxl filename is never used as the user-visible fallback title.');
 const writtenTitle=await importMusic({name:'chosen-original.PDF',bytes:bytes('%PDF-valid')},{recognize:async()=>rasterResult});assert.equal(writtenTitle.title,'Actual OCR work title','An actual encoded work/OCR title keeps precedence over the filename.');
 assert.equal(children.length-beforeRaster,3,'One native retry and one export of the same completed book.');
 assert.equal(rasterCalls.length,1);assert.deepEqual(Array.from(rasterCalls[0].pages),[2]);assert.equal(Buffer.from(rasterCalls[0].bytes).toString(),'%PDF-valid');
 assert.deepEqual(timerBudgets.slice(beforeTimer),[pdfRecognitionBudgetMs(500),pdfRecognitionBudgetMs(2)]);
 assert.ok(children.slice(beforeRaster).every(child=>child.signal===rasterCalls[0].signal));
 assert.deepEqual(Array.from(rasterResult.recognition.sourcePages),[2]);assert.deepEqual(Array.from(rasterResult.recognition.skippedPages),[1]);assert.deepEqual(Array.from(rasterResult.recognition.rasterizedPages),[2]);
 assert.equal(rasterResult.recognition.partial,true);assert.match(rasterResult.warnings.join(' '),/verliesloze lokale scan/);
 mode='raster-fail';resumed=false;rastered=false;const beforeFailure=children.length;
 await assert.rejects(()=>recognize(event,{name:'piece.pdf',bytes:bytes('%PDF-valid')}),/bronpagina’s 2 niet afronden/);
 assert.equal(children.length-beforeFailure,2);assert.equal(rasterCalls.length,2,'A failed retry never recursively rasterizes again.');
 mode='raster-wait';resumed=false;rastered=false;
 const rastering=recognize(event,{name:'piece.pdf',bytes:bytes('%PDF-valid')});for(let i=0;i<50&&rasterCalls.length<3;i++)await tick();
 assert.equal(rasterCalls.length,3);assert.equal(await handlers.get('guitarist:cancel-recognition')(event),true);
 assert.equal((await rastering).canceled,true);assert.equal(rasterCalls.at(-1).signal.aborted,true);
 mode='raster-metronome';resumed=false;rastered=false;
 const metronomeResult=await recognize(event,{name:'greensleeves.pdf',bytes:bytes('%PDF-valid')});
 assert.deepEqual(Array.from(metronomeResult.recognition.rasterizedPages),[2]);
 assert.equal(metronomeResult.recognition.partial,true);
 assert.equal(rasterCalls.length,4,'The same bounded recovery handles the observed metronome OCR exception.');
 mode='success';events.length=0;const scanPreparation={mode:'paper',pages:[2]};
 const prepared=await recognize(event,{name:'piece.pdf',bytes:bytes('%PDF-valid'),pages:[2],scanPreparation});
 assert.deepEqual(JSON.parse(JSON.stringify(prepared.recognition.scanPreparation)),scanPreparation);
 assert.equal(path.basename(children.at(-1).args.at(-1)),'score-notation.pdf');
 assert.equal(prepared.recognition.partial,false);
 assert.match(prepared.warnings.join(' '),/bronpagina’s 2.*papierachtergrond/u);
 assert.ok(events.some(row=>row.phase==='prepare'&&row.detail.includes('voorbewerkt')));
 mode='prepare-wait';const beforePrepare=children.length;
 const preparing=recognize(event,{name:'piece.pdf',bytes:bytes('%PDF-valid'),pages:[2],scanPreparation});
 for(let i=0;i<50&&rasterCalls.length<6;i++)await tick();
 assert.equal(await handlers.get('guitarist:cancel-recognition')(event),true);
 assert.equal((await preparing).canceled,true);
 assert.equal(children.length,beforePrepare,'Canceling the raster preparation never launches Audiveris.');
});

test('a lone exact artist name finds actual work titles as candidates without claiming an exact requested edition',async()=>{
 const queries=[],metadata={
  dragon:{title:'Fury of the Storm',artist:'Dragonforce'},
  creator:{title:'Through the Fire and Flames',creator:'Dragonforce'},
  similar:{title:'Wrong Work',artist:'Dragonforce Tribute Band'},
  unrelated:{title:'Another Work',artist:'Other Artist'},
 };
 const service={request:async url=>{
  const value=new URL(url);
  if(value.pathname==='/advancedsearch.php'){queries.push(value.searchParams.get('q'));return {response:{numFound:4,docs:Object.keys(metadata).map(identifier=>({identifier}))}};}
  const id=value.pathname.split('/').at(-1);return {metadata:metadata[id],files:[{name:id+'.musicxml',size:1,source:'original'}]};
 }};
 const found=await searchMusic({title:'Dragonforce'},service);
 assert.deepEqual(found.rows.map(row=>row.title),['Fury of the Storm','Through the Fire and Flames']);
 assert.ok(found.rows.every(row=>row.match==='candidate'&&row.matchReason==='artist-query'));
 assert.deepEqual(found.alternatives,[]);assert.equal(found.status,'incomplete');
 assert.match(queries[0],/creator:"dragonforce"/);assert.match(queries[0],/artist:"dragonforce"/);assert.match(queries[0],/performer:"dragonforce"/);
 const strict=await searchMusic({title:'Dragonforce',artist:'Dragonforce',terms:'Studio 2004'},service);
 assert.deepEqual(strict.rows,[]);assert.doesNotMatch(queries[1],/\bOR (?:artist|creator|performer):/);
 const composer=await searchMusic({title:'Dragonforce',composer:'Composer'},service);
 assert.deepEqual(composer.rows,[]);assert.doesNotMatch(queries[2],/\bOR (?:artist|creator|performer):/);
});

test('actual PDF.js accepts native file Buffer bytes as well as Uint8Array at the metadata boundary',async()=>{
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << >> >>'];
 let text='%PDF-1.4\n',offsets=[0];
 for(const [i,object]of objects.entries()){offsets.push(Buffer.byteLength(text));text+=(i+1)+' 0 obj\n'+object+'\nendobj\n';}
 const xref=Buffer.byteLength(text);text+='xref\n0 4\n0000000000 65535 f \n'+offsets.slice(1).map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 const buffer=Buffer.from(text);
 for(const input of [buffer,new Uint8Array(buffer)]){
  const info=await createPdfInspector()({name:'native-boundary.pdf',bytes:input});
  assert.equal(info.pageCount,1);assert.deepEqual(info.firstPage,{width:595,height:842,rotation:0});
 }
});

