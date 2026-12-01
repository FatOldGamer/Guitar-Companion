'use strict';
// Native input acceptance for the independent music-sheet workspace. Only the
// operating-system file choosers are replaced; renderer state is never patched.
require('../desktop/log-stream-errors.cjs').installEpipeGuards([process.stdout,process.stderr]);
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),{createRequire}=require('node:module'),{createHash}=require('node:crypto'),{spawn}=require('node:child_process');
const {midiContent}=require('./feedback-024.cjs');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),q=s=>`document.querySelector(${JSON.stringify(s)})`,sel=action=>`[data-action=${JSON.stringify(action)}]`;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const musicalNotes=notes=>notes.map(n=>[n.beat,n.duration,n.midi,n.string??null,n.fret??null]).sort((a,b)=>a[0]-b[0]||a[2]-b[2]);

// A standards-compliant, uncompressed ZIP keeps the MXL fixture self-contained
// in the packaged test runtime. It does not bypass the application's importer.
function storedZip(files){
 const crc=bytes=>{let value=0xffffffff;for(const byte of bytes){value^=byte;for(let bit=0;bit<8;bit++)value=(value>>>1)^((value&1)?0xedb88320:0);}return(value^0xffffffff)>>>0;};
 const local=[],central=[];let offset=0;
 for(const [filename,text]of Object.entries(files)){
  const name=Buffer.from(filename),bytes=Buffer.from(text),sum=crc(bytes),header=Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50);header.writeUInt16LE(20,4);header.writeUInt32LE(sum,14);header.writeUInt32LE(bytes.length,18);header.writeUInt32LE(bytes.length,22);header.writeUInt16LE(name.length,26);
  const directory=Buffer.alloc(46);directory.writeUInt32LE(0x02014b50);directory.writeUInt16LE(20,4);directory.writeUInt16LE(20,6);directory.writeUInt32LE(sum,16);directory.writeUInt32LE(bytes.length,20);directory.writeUInt32LE(bytes.length,24);directory.writeUInt16LE(name.length,28);directory.writeUInt32LE(offset,42);
  local.push(header,name,bytes);central.push(directory,name);offset+=header.length+name.length+bytes.length;
 }
 const directory=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(Object.keys(files).length,8);end.writeUInt16LE(Object.keys(files).length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...local,directory,end]);
}
async function pdfContent(app,file,{drawing=false}={}){
 const load=app.isPackaged?createRequire(path.join(process.resourcesPath,'pdf-runtime','package.json')):require;
 const {getDocument,OPS}=await import(pathToFileURL(load.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href);
 const task=getDocument({data:new Uint8Array(await fs.readFile(file)),disableFontFace:true,useSystemFonts:false,verbosity:0});
 try{
  const pdf=await task.promise,pages=[];
  for(let n=1;n<=pdf.numPages;n++){
   const page=await pdf.getPage(n),content={size:page.view,text:(await page.getTextContent()).items.map(item=>item.str??'').join(' ')};
   if(drawing){
    const {fnArray,argsArray}=await page.getOperatorList();
    const paths=fnArray.flatMap((id,index)=>id===OPS.constructPath?[argsArray[index]]:[]);
    content.paths=paths.length;content.pathHash=hash(JSON.stringify(paths));
   }
   pages.push(content);
  }
  return{pages};
 }finally{await task.destroy();}
}

async function runWorkspace040({win,app,dialog}){
 const inputSubset=process.argv.includes('--workspace-input-pdfs');
 const manualAntibes=process.argv.includes('--antibes-manual');
 const playbackAntibes=process.argv.includes('--antibes-playback');
 const playheadAntibes=process.argv.includes('--antibes-playhead');
 const quarterPlayback=process.argv.includes('--quarter-playback');
 const audioAudit=process.argv.includes('--antibes-audio-audit');
 const recordingAudit=process.argv.includes('--recording-library-audit');
 const effectsAudit=process.argv.includes('--practice-effects-audio');
 const mixerAudit=process.argv.includes('--practice-mixer-audio');
 const pianoClefAudit=process.argv.includes('--piano-clef-audit');
 const newScoreAudit=process.argv.includes('--new-score-instrument');
 const noteDeleteSource=process.argv.find(value=>value.startsWith('--verify-note-delete='))?.slice('--verify-note-delete='.length);
 const configured=process.argv.find(value=>value.startsWith('--smoke-out='))?.slice(12),output=configured?path.resolve(configured):await fs.mkdtemp(path.join(os.tmpdir(),'guitarist-workspace-040-'));
 await fs.mkdir(output,{recursive:true});
 const report={status:'running',mode:pianoClefAudit?'piano-clefs':noteDeleteSource?'note-delete':newScoreAudit?'new-score-instrument':mixerAudit?'practice-mixer-audio':recordingAudit?'recording-library-audit':audioAudit?'antibes-audio-audit':quarterPlayback?'quarter-playback':playheadAntibes?'antibes-playhead':playbackAntibes?'antibes-playback':inputSubset?'input-pdf-subset':'original-workspace-route',version:app.getVersion(),packaged:app.isPackaged,executable:process.execPath,profile:app.getPath('userData'),started:new Date().toISOString(),cases:[],clicks:[],drags:[],keys:[],exports:[],screenshots:[],errors:[],requests:[],permissions:[],limits:[
  'Werkelijke CDP-muis- en toetsinvoer in een eigen Electron-profiel. Alleen native bestandskeuzers ontvangen vaste testpaden; geen renderer-statepatches of programmatische bediening van knoppen.',
  ...(pianoClefAudit?['Een geconstrueerde MusicXML-bron met twee pianobalken en een zelfstandige altvioolpartij.']:noteDeleteSource?['Maten 14 en 44 van Struttin’ worden getest met een eigen kopie van het bestaande project.']:newScoreAudit?['Instrumentkeuze en sleutelvoorstel worden via de bediening getest en in opgeslagen muziek gecontroleerd.']:recordingAudit||mixerAudit||effectsAudit||audioAudit||quarterPlayback||playheadAntibes||playbackAntibes?['De audio en afspeelbediening worden binnen Electron gecontroleerd. De uitvoer naar de luidsprekers is gedempt.']:[
   inputSubset?'Deze afzonderlijke inputsteekproef gebruikt de ongewijzigde bestanden uit de expliciete inputmap en de geleverde herkenningsroute; er is geen OMR-mock.':'De MXL is een kleine echte ZIP/MusicXML-bron. Baby Brown gebruikt het ongewijzigde oorspronkelijke A4-bestand en de geleverde herkenningsroute; er is geen OMR-mock.',
   'Controle van de PDF omvat parser, paginaformaat en inhoud. Toonhoogte, timing en zelfstandige partijuitvoer worden daarnaast aan MusicXML, MIDI en opgeslagen projecten getoetst.',
  ]),
  'Deze proef gebruikt geen microfoon en bewijst geen akoestische klankkwaliteit of universele herkenningsnauwkeurigheid voor onbekende PDF’s.',
 ]};
 const record=()=>fs.writeFile(path.join(output,pianoClefAudit?'piano-clefs-report.json':noteDeleteSource?'note-delete-report.json':newScoreAudit?'nieuw-muziekblad-rapport.json':mixerAudit?'mixer-audiorapport.json':effectsAudit?'oefeneffecten-rapport.json':recordingAudit?'recording-library-rapport.json':audioAudit?'antibes-audio-audit.json':quarterPlayback?'kwartnoten-rapport.json':playheadAntibes?'antibes-playhead-report.json':playbackAntibes?'antibes-playback-report.json':manualAntibes?'antibes-editor-report.json':inputSubset?'workspace-input-040-report.json':'workspace-040-report.json'),JSON.stringify(report,null,2)+'\n');
 const original={open:dialog.showOpenDialog,save:dialog.showSaveDialog,fetch:globalThis.fetch},opening=[],saving=[];
 dialog.showOpenDialog=async()=>{assert(opening.length,'De bestandskiezer opent alleen een expliciete testbron.');return{canceled:false,filePaths:[opening.shift()]};};
 dialog.showSaveDialog=async(_window,options)=>{assert(saving.length,'Bewaren blijft in de eigen testmap.');const file=saving.shift();assert.equal(path.extname(file).slice(1),options.filters[0].extensions[0]);return{canceled:false,filePath:file};};
 globalThis.fetch=async url=>{report.requests.push(String(url));throw Error('Deze lokale werkruimteproef gebruikt geen netwerk.');};
 const session=win.webContents.session;
 session.webRequest.onBeforeRequest((details,callback)=>{const external=/^(https?|wss?):/i.test(details.url);if(external)report.requests.push(details.url);callback({cancel:external});});
 session.setPermissionRequestHandler((_contents,permission,callback)=>{report.permissions.push(permission);callback(false);});
 const onConsole=event=>{if(event.level==='error'||event.level===3)report.errors.push(event.message);};win.webContents.on('console-message',onConsole);
 const evaluate=source=>win.webContents.executeJavaScript(source,true),checkpoint=()=>evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
 const runtime=name=>app.isPackaged?Promise.resolve(require('./feedback-024-runtime.cjs')):import(pathToFileURL(path.resolve(__dirname,`../src/${name}.mjs`)).href);
 async function until(expression,label,timeout=25000){const end=Date.now()+timeout;do{const value=await evaluate(expression);if(value)return value;await wait(45);}while(Date.now()<end);throw Error(label+' niet bereikt: '+await evaluate(`${q('#notice')}?.textContent||document.body.innerText.slice(-1500)`));}
 function pointOn(s){
  return until(`(()=>{const n=${q(s)};if(!n||n.disabled||n.closest('[hidden],fieldset[disabled]'))return null;n.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});const r=n.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2),hit=document.elementFromPoint(x,y),reachable=n.contains(hit)||n.hasAttribute('data-entry-kind')&&!n.hasAttribute('data-entry-note-id')&&n.closest('svg')?.contains(hit);return r.width>0&&r.height>0&&reachable?{x,y}:null;})()`,s+' bereikbaar');
 }
 async function click(s,modifiers=0){
  const task=await evaluate(`${q(s)}?.closest('.ribbon-task-groups')?.closest('details[data-ribbon-task]:not([open])')?.dataset.ribbonTask`);
  if(task)await click(`details[data-ribbon-task=${JSON.stringify(task)}] > summary`);
  const point=await pointOn(s);
  for(const [type,buttons]of[['mouseMoved',0],['mousePressed',1],['mouseReleased',0]])await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type,...point,button:type==='mouseMoved'?'none':'left',buttons,clickCount:1,modifiers});
  report.clicks.push({selector:s,modifiers});await checkpoint();
 }
 async function dragPoints({x,y},{x:toX,y:toY},held){
  const dx=toX-x,dy=toY-y,send=(type,position,buttons)=>win.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{
   type,x:x+Math.round(dx*position),y:y+Math.round(dy*position),buttons,button:type==='mouseMoved'?'none':'left',clickCount:1,
  });
  await send('mouseMoved',0,0);await send('mousePressed',0,1);
  try{
   for(const position of [.35,.7,1])await send('mouseMoved',position,1);
   if(held){await checkpoint();await held();}
  }finally{await send('mouseReleased',1,0);}
  await checkpoint();
 }
 async function drag(s,dx,dy){
  const point=await pointOn(s);
  await dragPoints(point,{x:point.x+dx,y:point.y+dy});
  report.drags.push({selector:s,dx,dy});
 }
 const action=name=>click(sel(name));
 async function staffPosition(beat,steps){
  const s=entry('staff',beat),point=await until(`(()=>{const n=${q(s)};if(!n)return null;n.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});const svg=n.closest('svg'),r=n.getBoundingClientRect(),b=svg.getBoundingClientRect(),v=svg.viewBox.baseVal,y=b.top+(Number(n.dataset.entryMidY)-${steps}*Number(n.dataset.entryStepY)-v.y)*b.height/v.height,x=r.left+r.width/2;return svg.contains(document.elementFromPoint(x,y))?{x,y}:null;})()`,'zichtbare notenbalkpositie');
  for(const[type,buttons]of[['mouseMoved',0],['mousePressed',1],['mouseReleased',0]])await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type,...point,button:type==='mouseMoved'?'none':'left',buttons,clickCount:1});
  report.clicks.push({selector:s,staffSteps:steps});await checkpoint();
 }
 async function key(value,modifiers=0){
  const codes={Tab:9,Enter:13,Escape:27,Home:36,End:35,ArrowLeft:37,ArrowRight:39,ArrowUp:38,ArrowDown:40,Delete:46,Backspace:8},code=/^\d$/.test(value)?'Digit'+value:value.length===1?'Key'+value.toUpperCase():value,windowsVirtualKeyCode=codes[value]??value.toUpperCase().charCodeAt(0);
  for(const type of[value==='Enter'?'keyDown':'rawKeyDown','keyUp'])await win.webContents.debugger.sendCommand('Input.dispatchKeyEvent',{type,key:value,code,windowsVirtualKeyCode,modifiers,...(type==='keyDown'&&value==='Enter'?{text:'\r',unmodifiedText:'\r'}:{})});
  report.keys.push({key:value,modifiers});await checkpoint();
 }
 async function fill(s,value,commit='Tab'){
  await until(`Boolean(${q(s)})`,s);
  if(await evaluate(`${q(s)}.tagName==='SELECT'`)){const index=await evaluate(`Array.from(${q(s)}.options).findIndex(o=>o.value===${JSON.stringify(String(value))})`);assert(index>=0,s+' biedt '+value);await click(s);await key('Home');for(let n=0;n<index;n++)await key('ArrowDown');await key('Enter');}
  else{await click(s);await key('a',2);await win.webContents.debugger.sendCommand('Input.insertText',{text:String(value)});if(commit)await key(commit);}
  await checkpoint();
 }
 async function screenshot(name){await evaluate('document.fonts.ready.then(()=>true)');await checkpoint();const capture=await win.webContents.capturePage({stayHidden:true,stayAwake:true});assert(!capture.isEmpty());const bytes=capture.toPNG();await fs.writeFile(path.join(output,name),bytes);report.screenshots.push({name,...capture.getSize(),sha256:hash(bytes)});}
 async function step(name,work){const began=Date.now();try{await work();report.cases.push({name,status:'passed',ms:Date.now()-began});}catch(error){report.cases.push({name,status:'failed',ms:Date.now()-began,error:error.stack||String(error)});await screenshot('failure-'+(report.cases.length)+'.png').catch(()=>{});throw error;}finally{await record();}}
 async function save(actionName,basename){
  const file=path.join(output,basename);saving.push(file);
  if(actionName.startsWith('export-')&&!await evaluate(`Boolean(${q(sel(actionName))})`))await action('inspector:export');
  if(['part-export'].includes(actionName))await action('ribbon:files');
  if(actionName==='save-project')await key('S',10);else await action(actionName);await until(`${q('#notice')}?.textContent.includes(${JSON.stringify(basename)})`,basename+' bewaard',65000);assert.equal(saving.length,0);
  const bytes=await fs.readFile(file);assert(bytes.length>30);report.exports.push({name:basename,bytes:bytes.length,sha256:hash(bytes)});return file;
 }
 const project=async basename=>JSON.parse(await fs.readFile(await save('save-project',basename),'utf8'));
 let arrange,parseXml,parseProject,definition;
 const active=project=>project.score.parts.find(part=>part.id===project.partId),actual=project=>arrange(project.score,project.partId,project.settings).part;
 const tabCount=()=>evaluate('document.querySelectorAll(".workspace-part-tabs [role=tab]").length');
 const entry=(kind,beat=0,string)=>`#sheet [data-entry-grid="${kind}"] [data-entry-kind="${kind}"][data-entry-beat="${beat}"]${string?`[data-entry-string="${string}"]`:''}`;
 async function closeDialog(){await key('Escape');await until(`!${q('dialog[open]')}`,'venster gesloten');}
 async function exerciseNewScoreChooser(){
  const dialog='dialog[open]',search=dialog+' [name="partInstrumentSearch"]',program=q(dialog+' [name="partProgram"]'),clef=q(dialog+' [name="partClef"]');
  const selected=q('.workspace-part-tabs [aria-selected="true"]');
  async function choose(name){await action('ribbon:files');await action('new-score');await fill(search,name);}
  async function create(name){await click(dialog+' button[value="apply"]');await until(`!${q(dialog)}&&${selected}?.textContent.includes(${JSON.stringify(name)})`,'nieuw blad voor '+name);}
  await choose('Altviool');assert.equal(await evaluate(`${program}.value`),'41');
  assert.match(await evaluate(`${clef}.selectedOptions[0].textContent`),/C-sleutel · alt/);
  await screenshot('nieuw-blad-sleutelvoorstel.png');
  await create('Altviool');
  const viola=await project('01-nieuw-altvioolblad.guitarist');assert.equal(active(viola).program,41);assert.equal(definition(active(viola)).clef,'alto');assert.equal(viola.settings.notation,'staff');
  await choose('Trombone');assert.match(await evaluate(`${clef}.selectedOptions[0].textContent`),/F-sleutel/);
  await fill(dialog+' [name="partClef"]','tenor');await fill(search,'Fagot');assert.equal(await evaluate(`${clef}.value`),'tenor');
  await create('Fagot');
  const bassoon=await project('01-nieuw-fagotblad.guitarist');assert.equal(active(bassoon).program,70);assert.equal(definition(active(bassoon)).clef,'tenor');
  await choose('Drumstel');assert.match(await evaluate(`${clef}.selectedOptions[0].textContent`),/Slagwerksleutel/);
  await create('Drums');
  const drums=await project('01-nieuw-drumsblad.guitarist');assert.equal(definition(active(drums)).clef,'percussion');assert.equal(definition(active(drums)).channel,9);
  await choose('Altviool');await closeDialog();assert.match(await evaluate(`${selected}.textContent`),/Drums/);
  await action('new-score');await create('Gitaar');await until(`Boolean(${q(entry('staff'))})`,'nieuw leeg gitaarblad');
 }
 async function exerciseNewScoreMetadata(){
  const modal='dialog[open]',field=name=>modal+' [name="'+name+'"]',program=q(field('partProgram'));
  await action('ribbon:files');await action('new-score');
  await fill(field('partInstrumentSearch'),'Altviool');assert.equal(await evaluate(program+'.value'),'41');
  await click(modal+' [data-instrument-favorite]');
  assert.equal(await evaluate(q(modal+' [data-instrument-favorite]')+'.getAttribute("aria-pressed")'),'true');
  await closeDialog();await action('new-score');
  await fill(field('partInstrumentFamily'),'favorites');
  assert.equal(await evaluate(program+'.value'),'41','Instrumentfavoriet onthouden na sluiten');
  await fill(field('partInstrumentFamily'),'Gitaar');
  await fill(field('partInstrumentSearch'),'Klassieke gitaar');
  await fill(field('newScoreTitle'),'Eerste oefenblad');
  await fill(field('newScoreTempo'),'72');
  await fill(field('newScoreNumerator'),'5');
  await fill(field('newScoreDenominator'),'8');
  await fill(field('newScoreBars'),'3');
  await fill(field('newScoreTuning'),'drop-d');
  await fill(field('newScoreKey'),'Dm');
  await screenshot('nieuw-muziekblad-instellingen.png');
  await click(modal+' [data-new-score-listen]');
  await until(q(modal+' [data-new-score-listen-status]')+'?.textContent.includes("Voorbeeld afspelen")','Hoorbaar voorbeeld gestart');
  await click(modal+' [data-new-score-listen]');
  assert.equal(await evaluate(q(modal+' [data-new-score-listen-status]')+'.hidden'),true,'Luistervoorbeeld gestopt');
  await click(modal+' button[value="apply"]');
  await until(`Boolean(${q(sel('first-note'))})`,'eerste-nootbegeleiding');
  await click(sel('first-note'));
  await until(`Boolean(${q('#sheet [data-entry-note-id]')})`,'eerste noot getekend');
  const specimen=await project('02-eerste-noot-5-8.guitarist'),part=active(specimen);
  assert.equal(specimen.score.title,'Eerste oefenblad');assert.equal(specimen.score.key,'D');
  assert.equal(specimen.score.mode,'minor');assert.equal(specimen.score.tempo,72);
  assert.equal(specimen.score.measures.length,3);assert.equal(specimen.score.measures[0].length,2.5);
  assert.deepEqual(part.tuning,[38,45,50,55,59,64]);assert.equal(actual(specimen).notes[0].beat,0);
 }
 async function exerciseBeginnerExampleAndComposer(){
  await action('ribbon:files');await action('example');
  await until(q('#example-preview')+'?.textContent.includes("Eerste akkoorden")','C-majeurvoorbeeld in voorvertoning');
  await fill('dialog[open] [name="exampleChoice"]','jazz');
  await until(q('#example-preview')+'?.textContent.includes("Eerste omloop")','Jazz-voorbeeld zichtbaar');
  await closeDialog();await action('own');
  const degrees=()=>evaluate('[...document.querySelectorAll("[data-builder-degree]")].map(node=>node.textContent)');
  await until(`Boolean(${q('[name="builderKey"]')})`,'toonsoort in akkoordschema');
  assert.deepEqual(await degrees(),['I','vi','IV','V7']);
  await fill('[name="builderKey"]','F');
  assert.deepEqual(await degrees(),['V','iii','I','II7']);
  await action('builder-mode:text');
  assert.match(await evaluate(q('[data-builder-text]')+'.value'),/\{key: F\}/);
  await action('builder-mode:cards');
  assert.deepEqual(await degrees(),['V','iii','I','II7']);
  await click('.builder-live-preview > summary');
  await until(`Boolean(${q('.builder-preview .inline-chord-grip')})`,'greepdiagrammen in het schema');
  await screenshot('akkoordschema-toonsoort-en-grepen.png');
 }
 async function switchPart(id){await click(`.workspace-part-tabs ${sel('part-switch:'+encodeURIComponent(id))}`);await until(`${q('.workspace-part-tabs [aria-selected="true"]')}?.dataset.action===${JSON.stringify('part-switch:'+encodeURIComponent(id))}`,'instrumentpartij geselecteerd');}
 async function addPart(name,program,clef){await click(`.workspace-part-tabs ${sel('part-add')}`);await until(`Boolean(${q('dialog[open] [name="partName"]')})`,'instrumentvenster');await fill('dialog[open] [name="partName"]',name);await fill('dialog[open] [name="partProgram"]',program);await fill('dialog[open] [name="partClef"]',clef);await click('dialog[open] button[value="apply"]');await until(`${q('.workspace-part-tabs [aria-selected="true"]')}?.textContent.includes(${JSON.stringify(name)})`,'nieuwe partij actief');}
 async function noteSize(value){await action('ribbon:layout');await action('sheet-dialog:dimensions');await until(`Boolean(${q('#sheet-layout [data-size-number="noteSize"]')})`,'afmetingenvenster');await fill('#sheet-layout [data-size-number="noteSize"]',String(value));await closeDialog();}
 async function openProject(file){opening.push(file);await action('open-project');await until(`${q('#notice')}?.textContent.includes('Muziekstuk geopend.')&&!${q('dialog[open]')}`,'werkmap heropend');assert.equal(opening.length,0);await checkpoint();}
 async function append(file,{pdf=false,previewName='07-originele-Baby-Brown-PDF.png'}={}){const before=await tabCount();await action('ribbon:files');opening.push(file);await action('part-import');if(pdf){await until(`${q('.scan-preview [value="scan"]')}?.disabled===false&&${q('.scan-preview canvas')}?.width>100`,'originele PDF zichtbaar',60000);await screenshot(previewName);await click('.scan-preview [value="scan"]');}await until(`document.querySelectorAll('.workspace-part-tabs [role=tab]').length>${before}&&!${q('#busy-strip')}`,'bron als extra partij toegevoegd',390000);assert.equal(opening.length,0);await checkpoint();}
 let firstId,guitarId,violaId,drumsId,workspaceFile,beforeImport,afterMxl,afterPdf,passageFile;
 try{
  if(process.argv.includes('--expect-packaged'))assert.equal(app.isPackaged,true,'Deze acceptatie draait rechtstreeks uit de portable.');
  win.setContentSize(1440,970);win.webContents.setBackgroundThrottling(false);win.webContents.setAudioMuted(true);if(!win.webContents.debugger.isAttached())win.webContents.debugger.attach('1.3');await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
  const projectModule=await runtime('project'),sources=await runtime('sources'),arrangement=await runtime('arrangement'),instruments=await runtime('instruments');
  arrange=arrangement.arrangeScore;parseXml=sources.parseMusicXml;parseProject=projectModule.parseProject;definition=instruments.instrumentDefinition;
  for(const[name,fn]of Object.entries({arrangeScore:arrange,parseMusicXml:parseXml,parseProject,instrumentDefinition:definition,projectBytes:projectModule.projectBytes}))assert.equal(typeof fn,'function',name+' in test-runtime');
  if(pianoClefAudit){
   const note=(step,octave,duration,voice,staff)=>`<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${duration}</duration><voice>${voice}</voice><staff>${staff}</staff></note>`;
   const clef=(number,sign,line)=>`<clef number="${number}"><sign>${sign}</sign><line>${line}</line></clef>`;
   const backup='<backup><duration>8</duration></backup>';
   const xml=`<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Twee pianobalken</work-title></work><part-list>
     <score-part id="piano"><part-name>Piano</part-name><midi-instrument id="piano-1"><midi-program>1</midi-program></midi-instrument></score-part>
     <score-part id="alto"><part-name>Altviool</part-name><midi-instrument id="alto-1"><midi-program>42</midi-program></midi-instrument></score-part></part-list>
     <part id="piano"><measure number="1"><attributes><divisions>2</divisions><staves>2</staves>${clef(2,'F',4)}${clef(1,'G',2)}</attributes>
       ${note('E',4,8,1,1)}${backup}${note('C',3,4,2,2)}<attributes>${clef(2,'G',2)}</attributes>${note('G',4,4,2,2)}</measure>
       <measure number="2"><attributes>${clef(1,'F',4)}</attributes>${note('A',3,8,1,1)}${backup}${note('D',5,8,2,2)}</measure></part>
     <part id="alto"><measure number="1"><attributes><divisions>2</divisions>${clef(1,'C',3)}</attributes>${note('A',4,8,1,1)}</measure>
       <measure number="2">${note('C',5,8,1,1)}</measure></part></score-partwise>`;
   const timeline=part=>part.notes.map(({beat,duration,midi,staff,voice})=>[beat,duration,midi,staff,voice]);
   const lanes='#sheet .engraving[data-staff-number]',lower='#sheet [data-entry-kind="staff"][data-entry-staff="2"][data-entry-note-id]';
   const baselineLayout=[['1','1','treble',[]],['1','2','bass',[['2','treble']]],['2','1','bass',[]],['2','2','treble',[]]];
   const afterStart=[['1','1','treble',[]],['1','2','tenor',[['2','treble']]],['2','1','bass',[]],['2','2','treble',[]]];
   const afterTimed=[['1','1','treble',[]],['1','2','tenor',[['2','alto']]],['2','1','bass',[]],['2','2','alto',[]]];
   const afterRemoval=[['1','1','treble',[]],['1','2','tenor',[]],['2','1','bass',[]],['2','2','tenor',[]]];
   async function verifyLanes(expectedLayout=baselineLayout){
    await until(`document.querySelectorAll(${JSON.stringify(lanes)}).length===4`,'vier pianobalken');
    const layout=await evaluate(`[...document.querySelectorAll(${JSON.stringify(lanes)})].map(lane=>[lane.closest('[data-measure]').dataset.measure,lane.dataset.staffNumber,lane.dataset.staffClef,[...lane.querySelectorAll('[data-clef-change]')].map(change=>[change.dataset.beat,change.dataset.clefChange])])`);
    assert.deepEqual(layout,expectedLayout);
    assert.equal(await evaluate(`(()=>{const braces=document.querySelectorAll('#sheet .grand-staff-brace'), shape=braces[0]?.querySelector('path'),note=${q('#sheet .vf-stavenote')};return braces.length===1&&shape?.getBoundingClientRect().right<note.getBoundingClientRect().left;})()`),true);
    return layout;
   }
   let imported,pianoId,altoId,changedFile,expected,baselineDrawing;
   await step('MusicXML opent piano met eigen G/F-balken en altviool als aparte partij',async()=>{
    const file=path.join(output,'bron-piano-en-altviool.musicxml');await fs.writeFile(file,xml);
    await until(`Boolean(${q('#sheet .music-bar')})`,'lege werkruimte');
    const before=await tabCount();await append(file);assert.equal(await tabCount(),before+2);
    imported=await project('01-piano-en-altviool.guitarist');
    pianoId=imported.score.parts.find(part=>part.name==='Piano')?.id;altoId=imported.score.parts.find(part=>part.name==='Altviool')?.id;assert(pianoId&&altoId);
    await switchPart(pianoId);report.pianoClefs=await verifyLanes();
    await screenshot('01-G-en-F-sleutels.png');
   });
   await step('Pijl omhoog wijzigt alleen de geselecteerde noot in de onderste balk',async()=>{
    const first=lower+'[data-entry-beat="0"]';
    await action('ribbon:compose');await click(first);await key('ArrowUp');
    await until(`${q(first)}?.dataset.entryMidi==='50'`,'C3 omhoog naar D3 in de F-sleutel');
    changedFile=await save('save-project','02-piano-bewerkt.guitarist');
    const changed=parseProject(new Uint8Array(await fs.readFile(changedFile))),before=imported.score.parts.find(part=>part.id===pianoId);
    expected=timeline(before).map(([beat,duration,midi,staff,voice])=>[beat,duration,beat===0&&staff===2?50:midi,staff,voice]);
    assert.deepEqual(timeline(active(changed)),expected);
    assert.deepEqual(changed.score.parts.filter(part=>part.id!==pianoId),imported.score.parts.filter(part=>part.id!==pianoId));
    assert.deepEqual(active(changed).measures,before.measures);
   });
   await step('Heropenen en zelfstandige MusicXML- en PDF-export behouden beide balken',async()=>{
    await openProject(changedFile);await verifyLanes();
    const reimported=await parseXml(await fs.readFile(await save('export-xml','03-piano.musicxml'),'utf8'));
    assert.equal(reimported.parts.length,1);assert.equal(reimported.parts[0].staves,2);assert.deepEqual(timeline(reimported.parts[0]),expected);
    assert.deepEqual(reimported.parts[0].measures.map(bar=>bar.staffClefs),imported.score.parts.find(part=>part.id===pianoId).measures.map(bar=>bar.staffClefs));
    const print=await pdfContent(app,await save('export-pdf','03-piano.pdf'),{drawing:true});assert.equal(print.pages.length,1);assert.match(print.pages[0].text,/Twee\s+pianobalken/i);
    baselineDrawing=print.pages[0];
    await switchPart(altoId);assert.equal(await evaluate(`${q(lanes)}?.dataset.staffClef`),'alto');
   });
   const form='[data-inline-kind="staff-clef"]',field=name=>`${form} [name="${name}"]`;
   const remove=form+' button[value="remove"]';
   const tool='composition-tool:staff-clef';
   async function targetLowerStaff(){
    await action('ribbon:compose');
    await click(lower+'[data-entry-beat="2"]');
    await action(tool);
    await until(`Boolean(${q(form)})`,'Sleutel in het Arrangement-lint');
    assert.equal(await evaluate(`Boolean(${q('dialog[open]')})`),false);
    for(const [name,value]of [['clefStaff','2'],['clefPlacement','beat'],['clefMeasure','1'],['clefBeat','3']])
     assert.equal(await evaluate(`${q(field(name))}?.value`),value,name+' neemt de geselecteerde onderste noot over');
   }
   async function applyClef(type){
    await fill(field('staffClef'),type);
    await click(form+' button[value="apply"]');
    await until(`!${q(form)}`,'sleutelwijziging verwerkt');
   }
   await step('Arrangement wijzigt de beginsleutel van uitsluitend de onderste balk',async()=>{
    await switchPart(pianoId);
    await targetLowerStaff();
    await fill(field('clefPlacement'),'start');
    await applyClef('tenor');
    await verifyLanes(afterStart);
   });
   await step('De onderste balk wisselt op tel 3 naar alt; Ongedaan maken en Opnieuw uitvoeren respecteren het inzetpunt',async()=>{
    await targetLowerStaff();
    await fill(field('clefBeat'),'2');
    assert.equal(await evaluate(`${q(field('clefBeat'))}?.value`),'2');
    await action('composition-inline-close');
    await verifyLanes(afterStart);
    await targetLowerStaff();
    await fill(field('staffClef'),'alto');
    await screenshot('04-Arrangement-sleutelkeuze-onderste-balk-tel-3.png');
    await click(form+' button[value="apply"]');
    await until(`!${q(form)}`,'sleutelinvoer gesloten');
    await verifyLanes(afterTimed);
    await action('undo');await verifyLanes(afterStart);
    await action('redo');await verifyLanes(afterTimed);
    await screenshot('05-Piano-tenor-naar-alt-op-tel-3.png');
   });
   await step('De nieuwe pianobalksleutels blijven staan na heropenen en in PDF en MusicXML',async()=>{
    const file=await save('save-project','05-piano-sleutels-aangepast.guitarist');
    const saved=JSON.parse(await fs.readFile(file,'utf8'));
    const expectedClefs=[
     [{staff:1,offset:0,sign:'G',line:2},{staff:2,offset:0,sign:'C',line:4},{staff:2,offset:2,sign:'C',line:3}],
     [{staff:1,offset:0,sign:'F',line:4}],
    ];
    assert.deepEqual(active(saved).staffClefEdits,[{staff:2,beat:0,clef:'tenor'},{staff:2,beat:2,clef:'alto'}]);
    assert.deepEqual(active(saved).measures.map(bar=>bar.staffClefs),imported.score.parts.find(part=>part.id===pianoId).measures.map(bar=>bar.staffClefs));
    assert.deepEqual(timeline(active(saved)),expected);
    assert.deepEqual(saved.score.parts.filter(part=>part.id!==pianoId),imported.score.parts.filter(part=>part.id!==pianoId));
    await openProject(file);await verifyLanes(afterTimed);
    const pdf=await pdfContent(app,await save('export-pdf','05-piano-sleutels-aangepast.pdf'),{drawing:true});
    assert.equal(pdf.pages.length,1);assert.equal(pdf.pages[0].text,baselineDrawing.text);assert.deepEqual(pdf.pages[0].size,baselineDrawing.size);
    assert.ok(pdf.pages[0].paths>30,'De PDF bevat getekende notenbalken en muzieksymbolen.');
    assert.notEqual(pdf.pages[0].pathHash,baselineDrawing.pathHash,'De grafische weergave in de PDF volgt de gewijzigde sleutels.');
    const xml=await parseXml(await fs.readFile(await save('export-xml','05-piano-sleutels-aangepast.musicxml'),'utf8'));
    assert.equal(xml.parts.length,1);assert.equal(xml.parts[0].staves,2);
    assert.deepEqual(xml.parts[0].measures.map(bar=>bar.staffClefs),expectedClefs);
    assert.deepEqual(timeline(xml.parts[0]),expected);
    await switchPart(altoId);assert.equal(await evaluate(`${q(lanes)}?.dataset.staffClef`),'alto');
    report.editedPiano={staffClefs:expectedClefs,unchangedNotes:expected.length,pdfPaths:pdf.pages[0].paths,pdfDrawing:pdf.pages[0].pathHash};
   });
   await step('Arrangement verwijdert uitsluitend de sleutelwissel op tel 3 van de onderste balk',async()=>{
    const visible=`Boolean(${q(remove)}?.getClientRects().length)`;
    await switchPart(pianoId);
    await targetLowerStaff();
    assert.equal(await evaluate(visible),true,'Op de gekozen sleutelwissel is verwijderen beschikbaar.');
    await fill(field('clefPlacement'),'start');
    assert.equal(await evaluate(visible),false,'De beginsleutel heeft geen eerdere sleutel om te laten doorlopen.');
    await fill(field('clefPlacement'),'beat');
    await fill(field('clefBeat'),'2');
    assert.equal(await evaluate(visible),false,'Op een tel zonder sleutelwissel is verwijderen niet beschikbaar.');
    await fill(field('clefBeat'),'3');
    assert.equal(await evaluate(visible),true);
    await screenshot('06-Arrangement-sleutelwissel-verwijderen.png');
    await click(remove);
    await until(`!${q(form)}`,'sleutelwissel verwijderd');
    await verifyLanes(afterRemoval);
    await action('undo');await verifyLanes(afterTimed);
    await action('redo');await verifyLanes(afterRemoval);
    await targetLowerStaff();
    assert.equal(await evaluate(visible),false,'De verwijderde sleutelwissel kan niet opnieuw worden verwijderd.');
    assert.equal(await evaluate(`${q(field('staffClef'))}.value`),'tenor');
    await action('composition-inline-close');
    await screenshot('07-Piano-tenorsleutel-loopt-door.png');
   });
   await step('De tenorsleutel loopt door na heropenen en in MusicXML en PDF',async()=>{
    const file=await save('save-project','07-piano-zonder-sleutelwissel.guitarist');
    const saved=JSON.parse(await fs.readFile(file,'utf8'));
    const expectedClefs=[
     [{staff:1,offset:0,sign:'G',line:2},{staff:2,offset:0,sign:'C',line:4}],
     [{staff:1,offset:0,sign:'F',line:4}],
    ];
    assert.deepEqual(timeline(active(saved)),expected);
    assert.deepEqual(saved.score.parts.filter(part=>part.id!==pianoId),imported.score.parts.filter(part=>part.id!==pianoId));
    await openProject(file);await verifyLanes(afterRemoval);
    const xml=await parseXml(await fs.readFile(await save('export-xml','07-piano-zonder-sleutelwissel.musicxml'),'utf8'));
    assert.equal(xml.parts.length,1);assert.equal(xml.parts[0].staves,2);
    assert.deepEqual(xml.parts[0].measures.map(bar=>bar.staffClefs),expectedClefs);
    assert.deepEqual(timeline(xml.parts[0]),expected);
    const pdf=await pdfContent(app,await save('export-pdf','07-piano-zonder-sleutelwissel.pdf'),{drawing:true});
    assert.equal(pdf.pages.length,1);
    assert.equal(pdf.pages[0].text,baselineDrawing.text);
    assert.deepEqual(pdf.pages[0].size,baselineDrawing.size);
    assert.ok(pdf.pages[0].paths>30,'De PDF bevat beide getekende balken en muzieksymbolen.');
    assert.notEqual(pdf.pages[0].pathHash,report.editedPiano.pdfDrawing,'De PDF gebruikt de nieuwe grafische weergave.');
    report.removedPianoClef={staffClefs:expectedClefs,layout:afterRemoval,unchangedNotes:expected.length,pdfPaths:pdf.pages[0].paths,pdfDrawing:pdf.pages[0].pathHash};
   });
   await step('Klik op de altsleutel op balk 2, maat 1, tel 3 en verwijder de wissel met Delete',async()=>{
    await openProject(path.join(output,'05-piano-sleutels-aangepast.guitarist'));
    await action('ribbon:compose');
    await verifyLanes(afterTimed);
    const opener='#sheet [data-measure="1"] .engraving[data-staff-number="1"] .vf-clef';
    const atBarline='#sheet [data-measure="2"] .engraving[data-staff-number="1"] [data-select-clef][data-clef-beat="4"]';
    const change='#sheet [data-measure="1"] .engraving[data-staff-number="2"] [data-clef-change][data-beat="2"]';
    const selectedNotes='#sheet [data-note-id][aria-pressed="true"]';
    assert.equal(await evaluate(`${q(opener)}?.hasAttribute('data-select-clef')`),false,'De beginsleutel is geen sleutelwissel.');
    await click(atBarline);
    await until(`${q(atBarline)}?.getAttribute('aria-pressed')==='true'`,'F-sleutelwissel aan het begin van maat 2 geselecteerd');
    await key('Escape');
    assert.equal(await evaluate(`${q(atBarline)}?.getAttribute('aria-pressed')`),'false','Escape wist de sleutelkeuze.');
    await click(lower+'[data-entry-beat="2"]');
    assert.equal(await evaluate(`Boolean(${q(selectedNotes)})`),true);
    await click(change);
    await until(`${q(change)}?.getAttribute('aria-pressed')==='true'`,'de sleutelwissel is apart geselecteerd');
    assert.equal(await evaluate(`Boolean(${q(selectedNotes)})`),false,'De eerdere nootselectie is gewist.');
    assert.equal(await evaluate(`Boolean(${q(form)})`),false,'De wissel is direct op het blad geselecteerd.');
    await screenshot('08-Piano-sleutelwissel-op-blad-geselecteerd.png');
    await key('Delete');
    await until(`!${q(change)}`,'de aangeklikte wissel is verdwenen');
    await verifyLanes(afterRemoval);
    await key('z',2);await verifyLanes(afterTimed);
    await key('y',2);await verifyLanes(afterRemoval);
    await screenshot('09-Piano-sleutelwissel-met-Delete-verwijderd.png');

    const file=await save('save-project','09-piano-sleutelwissel-met-Delete-verwijderd.guitarist');
    const saved=JSON.parse(await fs.readFile(file,'utf8'));
    const removedViaArrangement=JSON.parse(await fs.readFile(path.join(output,'07-piano-zonder-sleutelwissel.guitarist'),'utf8'));
    assert.deepEqual(timeline(active(saved)),expected,'Alle vijf noten houden hun toonhoogte, ritme en balk.');
    assert.deepEqual(saved.score,removedViaArrangement.score,'Delete geeft hetzelfde muziekresultaat als de prullenbak in Arrangement.');
    await openProject(file);await verifyLanes(afterRemoval);
    report.directClefDelete={staff:2,measure:1,beat:3,key:'Delete',layout:afterRemoval,unchangedNotes:expected.length};
   });
  }else if(noteDeleteSource){
   const sourceFile=path.resolve(noteDeleteSource),copy=path.join(output,'Struttin-notenproef.guitarist');
   assert.notEqual(sourceFile,copy);
   const bytes=await fs.readFile(sourceFile),before=parseProject(new Uint8Array(bytes));
   await fs.writeFile(copy,bytes);
   const measure='#sheet .music-bar[data-measure="14"]';
   const originalPart=actual(before),baseline=musicalNotes(originalPart.notes);
   const siblingParts=score=>score.parts.filter(part=>part.id!==before.partId);
   assert.equal(before.score.measures[13].start,52,'De proef gebruikt maat 14 uit Struttin’.');
   assert.equal(before.settings.notation,'both');
   assert.equal(baseline.filter(([beat])=>beat===52).length,3);
   assert.equal(baseline.filter(([beat])=>beat===53).length,3);
   async function saveCopy(destination=copy){
    await action('save-project');
    await until(`${q('#project-state')}?.textContent.includes('Opgeslagen') && ${q('#notice')}?.textContent.includes(${JSON.stringify(path.basename(destination))})`,'wijziging naar de proefkopie geschreven');
    return parseProject(new Uint8Array(await fs.readFile(destination)));
   }
   const notice=message=>until(`${q('#notice.show')}?.textContent.trim()===${JSON.stringify(message)} && !${q('#notice.error')}`,message);
   await openProject(copy);
   await action('ribbon:compose');
   for(const test of [
    {name:'Notenbalk',kind:'staff',beat:52,midi:57,string:4,file:'staff'},
    {name:'TAB',kind:'tab',beat:53,midi:62,string:3,file:'tab'},
    {name:'Notenbalk na focus op het Arrangement-lint',kind:'staff',beat:52,midi:57,string:4,file:'focus'},
   ])await step(test.name+' · Delete verwijdert precies één akkoordtoon en Ctrl+Z herstelt die',async()=>{
    const note=`${measure} [data-entry-kind="${test.kind}"][data-entry-note-id][data-entry-beat="${test.beat}"][data-entry-midi="${test.midi}"]${test.kind==='tab'?`[data-entry-string="${test.string}"]`:''}`;
    await click(note);
    await until(`${q(note)}?.getAttribute('aria-pressed')==='true'`,'de zichtbare akkoordtoon is geselecteerd');
    if(test.file==='focus'){
     await click('#ribbon-tools [data-ribbon-task="compose:notes"] > summary');
     await until(`document.activeElement?.matches('#ribbon-tools summary') && ${q(note)}?.getAttribute('aria-pressed')==='true'`,'lint heeft focus terwijl de akkoordtoon geselecteerd blijft');
    }
    await screenshot('note-delete-'+test.file+'-selectie.png');
    await key('Delete');
    await until(`!${q(note)} && ${q('#project-state')}?.textContent.includes('Niet opgeslagen')`,'exact de geselecteerde noot verdween');
    await notice('Noot verwijderd.');
    if(test.kind==='tab') {
      const slot=`${measure} [data-entry-grid="tab"] [data-entry-beat="${test.beat}"][data-entry-string="${test.string}"]`;
      await until(`${q(slot)}?.hasAttribute('data-entry-selected')&&!${q('#sheet [data-entry-note-id][aria-pressed="true"]')}`,'lege TAB-positie blijft in focus zonder selectie van een andere toon');
    }
    const deleted=await saveCopy();
    const remaining=baseline.filter(([beat,,midi,string])=>beat!==test.beat||midi!==test.midi||string!==test.string);
    assert.equal(remaining.length,baseline.length-1);
    assert.deepEqual(musicalNotes(actual(deleted).notes),remaining);
    assert.deepEqual(siblingParts(deleted.score),siblingParts(before.score));
    assert.deepEqual(deleted.score.measures,before.score.measures);
    await screenshot('note-delete-'+test.file+'-resultaat.png');
    await key('z',2);
    await until(`Boolean(${q(note)}) && ${q('#project-state')}?.textContent.includes('Niet opgeslagen')`,'Ctrl+Z bracht de verwijderde akkoordtoon terug');
    const restored=await saveCopy();
    assert.deepEqual(restored.score,before.score);
   });
   await step('Een lege tijd op de notenbalk blijft een rust en geeft duidelijke feedback',async()=>{
    const rest=`${measure} [data-entry-grid="staff"] [data-entry-beat="55"]:not([data-entry-note-id])`;
    const positions=await evaluate(`JSON.parse(${q(measure+' .engraving.staff svg')}?.dataset.rhythmicPositions||'[]')`);
    assert.ok(positions.some(position=>position.beat===55&&position.duration===.5&&!position.notes.length),'De notatie toont op beat 55 een achtste rust.');
    await click(rest);
    await until(`${q(rest)}?.hasAttribute('data-entry-selected') && !${q(measure+' [data-entry-note-id][aria-pressed="true"]')}`,'lege positie is gefocust zonder geselecteerde noot');
    await key('Delete');
    await notice('Hier staat een rust. Selecteer een noot om die te verwijderen.');
    assert.match(await evaluate(`${q('#project-state')}.textContent`),/Opgeslagen/);
    assert.deepEqual(parseProject(new Uint8Array(await fs.readFile(copy))).score,before.score);
    await screenshot('note-delete-rust-feedback.png');
   });
   const tabTargets=attribute=>`Array.from(document.querySelectorAll('#sheet [data-entry-kind="tab"][data-entry-note-id]${attribute}'),node=>[Number(node.dataset.entryBeat),Number(node.dataset.entryString),Number(node.dataset.entryMidi)])`;
   const byPosition=(a,b)=>a[0]-b[0]||a[1]-b[1];
   const gestures=[
    ['tab-horizontaal','Een horizontale sleepselectie in maat 44 verwijdert precies twee TAB-getallen na een akkoordkeuze'],
    ['tab-rand','Een selectie vanaf de TAB-rand in maat 44 verwijdert exact vier fretgetallen'],
    ['tab-marge','Een selectie vanuit de grijze paginamarge pakt alleen de geraakte TAB-rij'],
   ];
   for(const [label,title]of gestures)await step(title,async()=>{
    const tabMeasure='#sheet .music-bar[data-measure="44"]',beat=before.score.measures[43].start;
    assert.equal(beat,172);
    assert.equal(baseline.filter(([onset])=>onset>=beat&&onset<beat+4).length,12);
    await action('ribbon:chords');
    const chord='#sheet .music-bar[data-measure="46"] [data-chord-beat="180"]';
    await click(chord);
    await until(`${q(chord)}?.getAttribute('aria-pressed')==='true' && ${q('#tab-chords')}?.getAttribute('aria-selected')==='true'`,'Gitaar is actief en het akkoord in maat 46 geselecteerd');
    const digit=(offset,string=4)=>`${tabMeasure} [data-entry-kind="tab"][data-entry-note-id][data-entry-beat="${beat+offset}"][data-entry-string="${string}"]`;
    const first=await pointOn(digit(0)),second=await pointOn(digit(1));
    assert.equal(await evaluate(`${q(digit(0))}.textContent.trim()+' '+${q(digit(1))}.textContent.trim()`),'7 7');
    assert.equal(first.y,second.y,'De twee fretten liggen op dezelfde snaar.');
    const broad=label==='tab-rand',gutter=label==='tab-marge';
    const intended=(gutter?Array.from({length:6},(_,i)=>[beat-4+i,4,57]):broad?[[beat,3,65],[beat,4,57],[beat+1,3,65],[beat+1,4,57]]:[[beat,4,57],[beat+1,4,57]]).sort(byPosition);
    const held=async()=>{
     assert.deepEqual((await evaluate(tabTargets('[data-tab-box-hit]'))).sort(byPosition),intended,'De juiste TAB-getallen zijn gemarkeerd tijdens het slepen.');
     if(gutter)await screenshot('note-delete-tab-marge-tijdens-slepen.png');
    };
    if(broad||gutter){
     const points=await evaluate(`(() => {
       const svg=${q(digit(0))}.closest('svg'), first=${q(digit(0))}.getBoundingClientRect(),second=${q(digit(1))}.getBoundingClientRect(),paper=svg.closest('.paper').getBoundingClientRect();
       const start=${gutter}?{x:Math.floor(paper.left)-3,y:Math.round(first.top+first.height/2)-1}:{x:Math.round(first.left+first.width/2),y:Math.floor(svg.getBoundingClientRect().top)-1};
       const stop={x:Math.round(second.left+second.width/2),y:Math.round(second.top+second.height/2)};
       const hit=document.elementFromPoint(start.x,start.y);
       return {start,stop,outsideTab:!hit?.closest('svg[data-entry-surface="tab"]'),onPaper:Boolean(hit?.closest('#sheet .paper')),inViewer:Boolean(hit?.closest('#paper-view'))};
     })()`);
     assert.equal(points.outsideTab,true);
     assert.equal(points.onPaper,!gutter);
     assert.equal(points.inViewer,true);
     await dragPoints(points.start,points.stop,held);
     report.drags.push({selector:tabMeasure,...points});
    }else{
     await dragPoints(first,second,held);
     report.drags.push({selector:digit(0),dx:second.x-first.x,dy:0});
    }
    assert.deepEqual(await evaluate(tabTargets('[data-tab-box-hit]')),[],'Tijdelijke selectie verdwijnt na loslaten.');
    assert.deepEqual((await evaluate(tabTargets('[aria-pressed="true"]'))).sort(byPosition),intended,'De selectie bevat alleen de werkelijk geraakte fretgetallen.');
    assert.equal(await evaluate(`${q(chord)}?.getAttribute('aria-pressed')`),'false','De notenselectie vervangt de voorafgaande akkoordselectie.');
    const ink=await evaluate(`(() => {
      const selected=Array.from(document.querySelectorAll('#sheet [data-entry-kind="tab"][data-entry-note-id][aria-pressed="true"]'));
      const neighbor=${q(digit(0,6))};
      return {active:selected.map(node=>getComputedStyle(node).fill),outlines:selected.map(node=>getComputedStyle(node).outlineStyle),neighbor:getComputedStyle(neighbor).fill};
    })()`);
    assert.ok(ink.active.every(fill=>fill!==ink.neighbor)&&ink.outlines.every(style=>style!=='none'),'Geselecteerde TAB-getallen zelf worden zichtbaar gemarkeerd.');
    await screenshot('note-delete-'+label+'-selectie.png');
    await key('Delete');
    await until(`!${q(digit(0))}&&!${q(digit(1))}&&${q('#project-state')}?.textContent.includes('Niet opgeslagen')`,'beide geselecteerde TAB-noten verdwenen');
    const deleted=await saveCopy();
    const remaining=baseline.filter(([onset,,midi,string])=>!intended.some(([selectedBeat,selectedString,selectedMidi])=>onset===selectedBeat&&string===selectedString&&midi===selectedMidi));
    assert.equal(remaining.length,baseline.length-intended.length);
    assert.deepEqual(musicalNotes(actual(deleted).notes),remaining);
    assert.deepEqual(actual(deleted).chords.map(({beat,duration,symbol})=>[beat,duration,symbol]),originalPart.chords.map(({beat,duration,symbol})=>[beat,duration,symbol]));
    assert.deepEqual(siblingParts(deleted.score),siblingParts(before.score));
    assert.deepEqual(deleted.score.measures,before.score.measures);
    await screenshot('note-delete-'+label+'-resultaat.png');
    await key('z',2);
    await until(`Boolean(${q(digit(0))})&&Boolean(${q(digit(1))})&&${q('#project-state')}?.textContent.includes('Niet opgeslagen')`,'Ctrl+Z bracht beide TAB-noten terug');
    assert.deepEqual((await saveCopy()).score,before.score);
    (report.tabDrag??=[]).push({measure:44,label,selected:intended});
   });
   await step('Een gedempte X behoudt zijn identiteit bij slepen over TAB-getallen, Delete en Ctrl+Z',async()=>{
    const filename=path.join(output,'Gemengde-tab-proef.guitarist');
    const notes=[0,1].flatMap(beat=>[
     {eventId:'x-'+beat,beat,duration:1,midi:48,string:6,fret:8,expression:{techniques:['dead-note']}},
     {eventId:'a-'+beat,beat,duration:1,midi:57,string:4,fret:7},
     {eventId:'f-'+beat,beat,duration:1,midi:65,string:3,fret:10},
    ]);
    const seed={title:'Gemengde TAB-proef',key:'F',tempo:100,measures:[{start:0,length:4,numerator:4,denominator:4}],
     parts:[{id:'mixed',name:'Gitaar',instrument:'guitar',tuning:[40,45,50,55,59,64],notes,chords:[{beat:0,symbol:'F',duration:4}]}]};
    await fs.writeFile(filename,projectModule.projectBytes(seed,'mixed',{mode:'original',notation:'both'},{}));
    await openProject(filename);
    await action('ribbon:chords');
    const target=(beat,string)=>`#sheet [data-entry-kind="tab"][data-entry-note-id][data-entry-beat="${beat}"][data-entry-string="${string}"]`;
    const glyphs=await evaluate(`[${[6,4,3].map(string=>q(target(0,string))).join(',')}].map(node=>({kind:node?.localName,text:node?.textContent.trim(),midi:Number(node?.dataset.entryMidi)}))`);
    assert.deepEqual(glyphs,[{kind:'path',text:'',midi:48},{kind:'text',text:'7',midi:57},{kind:'text',text:'10',midi:65}]);
    const first=await pointOn(target(0,4)),second=await pointOn(target(1,4));
    await drag(target(0,4),second.x-first.x,0);
    assert.deepEqual((await evaluate(tabTargets('[aria-pressed="true"]'))).sort(byPosition),[[0,4,57],[1,4,57]]);
    await screenshot('note-delete-tab-met-gedempte-snaar.png');
    await key('Delete');
    await until(`!${q(target(0,4))} && !${q(target(1,4))} && ${q('#project-state')}?.textContent.includes('Niet opgeslagen')`,'alleen de twee geselecteerde 7-cijfers verdwenen');
    const saved=await saveCopy(filename);
    assert.deepEqual(musicalNotes(actual(saved).notes),musicalNotes(notes.filter(note=>note.string!==4)));
    assert.equal(active(saved).notes.filter(note=>note.expression?.techniques?.includes('dead-note')).length,2);
    await key('z',2);
    await until(`Boolean(${q(target(0,4))}) && Boolean(${q(target(1,4))}) && ${q('#project-state')}?.textContent.includes('Niet opgeslagen')`,'Ctrl+Z herstelt beide fretten');
    assert.deepEqual((await saveCopy(filename)).score,seed);
   });
   report.noteDelete={measure:14,originalSha256:hash(bytes),copiedFromUnchangedSource:hash(await fs.readFile(sourceFile))===hash(bytes),restBeat:55};
   assert.equal(report.noteDelete.copiedFromUnchangedSource,true);
  }else if(newScoreAudit){
   await step('Nieuw muziekblad kiest een instrument en stelt een aanpasbare sleutel voor',exerciseNewScoreChooser);
   await step('Titel, toonsoort, maatsoort, tempo, stemming en favorieten sturen nieuw blad en eerste noot',exerciseNewScoreMetadata);
   await step('Beginnersvoorbeeld en akkoordschema tonen functies en grepen',exerciseBeginnerExampleAndComposer);
  }else if(mixerAudit){
   await require('./practice-mixer-audio.cjs').runPracticeMixer({output,report,step,evaluate,until,action,click,drag,fill,key,project,openProject,screenshot,projectBytes:projectModule.projectBytes});
  }else if(effectsAudit){
   report.mode='practice-effects-audio';
   await require('./practice-effects-audio.cjs').runPracticeEffectsAudio({output,report,step,evaluate,until,action,click,fill,openProject,screenshot,projectBytes:projectModule.projectBytes});
  }else if(recordingAudit){
   await require('./multitrack-playback.cjs').runRecordingLibraryAudit({output,report,step,evaluate,until,action,click,fill,openProject,screenshot,projectBytes:projectModule.projectBytes});
  }else if(audioAudit){
   await require('./multitrack-playback.cjs').runAntibesAudioAudit({output,report,step,evaluate,until,action,click,fill,openProject,screenshot,parseProject});
  }else if(quarterPlayback){
   await require('./multitrack-playback.cjs').runQuarterPlayback({output,report,step,evaluate,until,action,fill,openProject,projectBytes:projectModule.projectBytes});
  }else if(playheadAntibes||playbackAntibes){
   if(playbackAntibes)await require('./multitrack-playback.cjs').runMultitrackPlayback({
    report,step,evaluate,until,action,click,fill,openProject,switchPart,screenshot,tabCount,parseProject,
   });
   if(playheadAntibes)await require('./playhead-044.cjs').runPlayhead({report,step,evaluate,until,action,click,fill,openProject,switchPart,screenshot,parseProject,resize:async(width,height)=>{
    win.setContentSize(width,height);
    await until(`Math.abs(innerWidth-${width})<3&&Math.abs(innerHeight-${height})<3`,'nieuwe venstermaat');
   }});
  }else if(manualAntibes){
   await require('./antibes-manual.cjs').runAntibesManual({
    app,output,report,step,evaluate,until,action,click,fill,key,entry,openProject,addPart,switchPart,
    project,save,screenshot,opening,tabCount,arrange,actual,parseXml,parseProject,definition,pdfContent,runtime,
   });
  }else if(!inputSubset){
  await step('Direct een leeg muziekblad; herkenbare linten en bestandsacties',async()=>{
   await until(`Boolean(${q('#workspace')})&&Boolean(${q('#sheet .music-bar')})`,'lege muziekwerkruimte');assert.equal(await tabCount(),1);assert.equal(await evaluate('document.querySelectorAll(".home-choices,.builder-steps").length'),0);
   for(const[id,label]of[['compose','Arrangement'],['chords','Gitaar'],['files','Werkmap']])assert.equal((await evaluate(`${q('#tab-'+id)}?.textContent`)).trim(),label);
   const blank=await project('01-leeg-blad.guitarist');firstId=blank.partId;assert.equal(active(blank).notes.length,0);assert.equal(blank.score.measures.length,4);assert.equal(active(blank).name,'Gitaar 1');
   await action('ribbon:files');for(const name of['new-score','own','open','library-search','library-recent','part-add','part-import','part-source','part-export'])assert(await evaluate(`Boolean(${q('#ribbon-tools '+sel(name))})`),'Bestandsactie '+name);
   for(const name of['open-project','save-project','inspector:export'])assert(await evaluate(`Boolean(${q('.workspace-header '+sel(name))})`),'Vaste werkmapactie '+name);
   for(const name of['library-recent','library-search']){await action(name);await until(`Boolean(${q('dialog.workspace-library-dialog[open]')})`,'muziekbibliotheek');await closeDialog();}
   await exerciseNewScoreChooser();await action('ribbon:compose');
   let keyboardEntry=false;for(let n=0;n<160;n++){keyboardEntry=await evaluate(`document.activeElement?.matches(${JSON.stringify(entry('staff'))})===true`);if(keyboardEntry)break;await key('Tab');}assert(keyboardEntry,'De eerste staffinvoer is via Tab bereikbaar.');await key('1');const keyboardState=await project('01-toetsenbord-invoer.guitarist');assert.equal(actual(keyboardState).notes[0].midi,59,'Een via Tab gekozen lege plek ondersteunt noteninvoer.');await click('#sheet [data-entry-kind="staff"][data-entry-note-id]');await key('Delete');const emptied=await project('01-toetsenbord-proefnoot-weg.guitarist');assert.equal(actual(emptied).notes.length,0);await screenshot('01-direct-muziekblad.png');
  });
  await step('Notenbalk: klikken, invoegen, diatonisch omhoog/omlaag, verwijderen en undo',async()=>{
   await action('ribbon:compose');await click(entry('staff'));await key('1');let state=await project('02-noot-ingevoegd.guitarist');assert.equal(actual(state).notes.length,1);const original=actual(state).notes[0];assert.equal(original.midi,59,'Midden van de gitaarnotenbalk klinkt als B3.');
   await click('#sheet [data-entry-kind="staff"][data-entry-note-id]');await key('ArrowUp');state=await project('02-noot-hoger.guitarist');assert.equal(actual(state).notes[0].midi,60,'B naar C is een diatonische halve toon.');assert.equal(actual(state).notes[0].spelling.step,'C');
   await click('#sheet [data-entry-kind="staff"][data-entry-note-id]');await key('ArrowDown');state=await project('02-noot-terug.guitarist');assert.equal(actual(state).notes[0].midi,59);
   await click('#sheet [data-entry-kind="staff"][data-entry-note-id]');await key('Delete');state=await project('02-noot-verwijderd.guitarist');assert.equal(actual(state).notes.length,0);await action('undo');state=await project('02-delete-undo.guitarist');assert.equal(actual(state).notes[0].midi,59);
   await click('#sheet [data-entry-kind="staff"][data-entry-note-id]');await key('0');state=await project('02-rust-met-nul.guitarist');assert.equal(actual(state).notes.length,0);await action('undo');
   await staffPosition(2,2);await key('1');state=await project('02-hogere-klikpositie.guitarist');assert.equal(actual(state).notes.find(n=>n.beat===2)?.midi,62,'Een klik twee letterstappen boven het midden voegt D4 in, niet de middelste B3.');await click('#sheet [data-entry-kind="staff"][data-entry-beat="2"][data-entry-note-id]');await key('Delete');state=await project('02-hogere-proefnoot-weg.guitarist');assert.equal(actual(state).notes.length,1);await screenshot('02-noteninvoer.png');
  });
  await step('TAB: snaar 1, fret 12 met twee cijfers, nul is open snaar, Delete en Ctrl+Z',async()=>{
   await click(entry('tab',1,1));await key('1');await key('2');let state=await project('03-tab-fret12.guitarist'),note=actual(state).notes.find(n=>n.beat===1);assert(note);assert.equal(note.string,1);assert.equal(note.fret,12);assert.equal(note.midi,76);
   await click('#sheet [data-entry-kind="tab"][data-entry-beat="1"][data-entry-note-id]');await key('0');state=await project('03-tab-open.guitarist');note=actual(state).notes.find(n=>n.beat===1);assert.equal(note.fret,0);assert.equal(note.midi,64);
   await click('#sheet [data-entry-kind="tab"][data-entry-beat="1"][data-entry-note-id]');await key('Delete');state=await project('03-tab-delete.guitarist');assert(!actual(state).notes.some(n=>n.beat===1));await key('z',2);state=await project('03-tab-undo.guitarist');note=actual(state).notes.find(n=>n.beat===1);assert.equal(note.fret,0);assert.equal(note.midi,64);await screenshot('03-tab-invoer.png');
  });
  await step('Echte instrumentdialoog voegt Gitaar 2, altviool en drums onafhankelijk toe',async()=>{
   await addPart('Gitaar 2','25','treble');let state=await project('04-gitaar2-leeg.guitarist');guitarId=state.partId;assert.equal(actual(state).notes.length,0);await action('ribbon:compose');await click(entry('tab',0,1));await key('3');await noteSize(120);state=await project('04-gitaar2.guitarist');assert.equal(actual(state).notes[0].midi,67);assert.equal(state.settings.noteSize,120);
   await addPart('Altviool','41','alto');state=await project('04-altviool-leeg.guitarist');violaId=state.partId;assert.equal(definition(active(state)).clef,'alto');assert.equal(await evaluate('document.querySelectorAll("#sheet .engraving.tab").length'),0);await action('ribbon:compose');await click(entry('staff'));await key('1');await noteSize(85);state=await project('04-altviool.guitarist');assert.equal(actual(state).notes[0].midi,60,'C-sleutel midden-C blijft concert-C4.');assert.equal(state.settings.noteSize,85);
   await addPart('Drums','-1','percussion');state=await project('04-drums-leeg.guitarist');drumsId=state.partId;assert.equal(definition(active(state)).channel,9);await action('ribbon:compose');await click(entry('staff'));await key('1');await noteSize(105);state=await project('04-drums.guitarist');assert.equal(actual(state).notes[0].midi,38);assert.equal(actual(state).notes[0].unpitched,true);assert.equal(state.settings.noteSize,105);assert.equal(await tabCount(),4);await screenshot('04-onafhankelijke-instrumentpartijen.png');
  });
  await step('Tabwisseling bewaart eigen noten en opmaak; zelfstandige partij en volledige werkmap heropenen',async()=>{
   const expected=new Map([[firstId,{notes:2,size:100,midi:59}],[guitarId,{notes:1,size:120,midi:67}],[violaId,{notes:1,size:85,midi:60}],[drumsId,{notes:1,size:105,midi:38}]]);
   for(const[id,row]of expected){await switchPart(id);assert.equal(await evaluate(`${q('#project-state')}?.textContent.includes('Niet opgeslagen')`),false,'Alleen een andere partij bekijken maakt de werkmap niet vuil.');const state=await project('05-partij-'+id+'.guitarist');assert.equal(actual(state).notes.length,row.notes);assert.equal(actual(state).notes[0].midi,row.midi);assert.equal(state.settings.noteSize,row.size);}
   await switchPart(violaId);workspaceFile=await save('save-project','05-volledige-werkmap.guitarist');const standalone=await save('part-export','05-zelfstandige-altviool.guitarist'),single=parseProject(new Uint8Array(await fs.readFile(standalone)));assert.equal(single.score.parts.length,1);assert.equal(single.partId,violaId);assert.equal(single.settings.noteSize,85);assert.equal(actual(single).notes[0].midi,60);
   await openProject(standalone);assert.equal(await tabCount(),1);const reopened=await project('05-altviool-heropend.guitarist');assert.equal(definition(active(reopened)).clef,'alto');assert.equal(actual(reopened).notes[0].midi,60);
   await openProject(workspaceFile);assert.equal(await tabCount(),4);beforeImport=await project('05-werkmap-heropend.guitarist');assert.equal(beforeImport.score.parts.length,4);await screenshot('05-heropende-werkmap.png');
  });
  await step('Echte MXL-import voegt eigen vijf maten en tenor-C-sleutel toe zonder bestaande muziek te vervangen',async()=>{
   const pitches=['C','D','E','F','G'],xml=`<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Extra tenorpartij</work-title></work><part-list><score-part id="P1"><part-name>Tenor C import</part-name><score-instrument id="I1"><instrument-name>Viola</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>42</midi-program></midi-instrument></score-part></part-list><part id="P1">${pitches.map((step,i)=>`<measure number="${i+1}">${!i?'<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>3</beats><beat-type>4</beat-type></time><clef><sign>C</sign><line>4</line></clef></attributes><direction><sound tempo="72"/></direction>':''}<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>3</duration><type>half</type><dot/></note></measure>`).join('')}</part></score-partwise>`;
   const mxl=path.join(output,'bron-extra-tenor.mxl');await fs.writeFile(mxl,storedZip({'META-INF/container.xml':'<?xml version="1.0"?><container><rootfiles><rootfile full-path="score.musicxml" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>','score.musicxml':xml}));
   await append(mxl);afterMxl=await project('06-met-MXL.guitarist');assert.equal(afterMxl.score.parts.length,5);assert.deepEqual(afterMxl.score.parts.slice(0,4),beforeImport.score.parts);for(const part of beforeImport.score.parts)assert.deepEqual(afterMxl.partStates[part.id],beforeImport.partStates[part.id]);assert.equal(actual(afterMxl).measures?.length??afterMxl.score.measures.length,5);assert.equal(definition(active(afterMxl)).clef,'tenor');assert.deepEqual(actual(afterMxl).notes.map(n=>n.midi),[60,62,64,65,67]);report.mxl={bytes:(await fs.stat(mxl)).size,partId:afterMxl.partId,measures:active(afterMxl).measures.length,clef:definition(active(afterMxl)).clef};
   const importedId=afterMxl.partId;await action('ribbon:compose');await click('#sheet [data-entry-kind="staff"][data-entry-note-id]');await key('ArrowUp');afterMxl=await project('06-met-MXL-na-nootbewerking.guitarist');assert.equal(actual(afterMxl).notes[0].midi,62,'De ingevoegde importpartij blijft zelfstandig bewerkbaar.');
   for(const old of beforeImport.score.parts){const before=arrange(beforeImport.score,old.id,beforeImport.partStates[old.id].settings),after=arrange(afterMxl.score,old.id,afterMxl.partStates[old.id].settings);assert.deepEqual(musicalNotes(after.part.notes),musicalNotes(before.part.notes),old.name+' behoudt de eigen noten na bewerken van de importpartij.');assert.deepEqual(after.score.measures,before.score.measures,old.name+' behoudt de eigen maatindeling.');assert.equal(after.score.tempo,before.score.tempo,old.name+' behoudt het eigen tempo.');assert.deepEqual(after.score.tempoMap??[],before.score.tempoMap??[],old.name+' erft geen importtempocurve.');assert.deepEqual(afterMxl.partStates[old.id],beforeImport.partStates[old.id]);}
   await switchPart(firstId);const sibling=await project('06-oorspronkelijke-gitaar-na-importbewerking.guitarist');assert.equal(arrange(sibling.score,sibling.partId,sibling.settings).score.measures.length,4);await switchPart(importedId);afterMxl=await project('06-MXL-bewerking-na-tabwisseling.guitarist');assert.equal(actual(afterMxl).notes[0].midi,62);assert.equal(arrange(afterMxl.score,afterMxl.partId,afterMxl.settings).score.measures.length,5);assert.equal(arrange(afterMxl.score,afterMxl.partId,afterMxl.settings).score.tempo,72);report.mxl.editedFirstMidi=62;await screenshot('06-extra-MXL-partij.png');
  });
  await step('Originele A4-PDF Baby Brown wordt als extra partij met eigen bron opgeslagen',async()=>{
   const pdf=process.argv.find(value=>value.startsWith('--workspace-pdf='))?.slice('--workspace-pdf='.length)||'C:\\Users\\willi\\Music\\Gumbo Jazzband\\A4\\Baby brown C met modulaties.pdf',bytes=await fs.readFile(pdf);assert.equal(hash(bytes),'8c2a527cb51ebc1a031c3bb738beddf71eaeecc496eb02996b10acd7e595472a','Gebruik de ongewijzigde oorspronkelijke Baby Brown-PDF.');report.realPdf={path:pdf,bytes:bytes.length,sha256:hash(bytes),recognitionMock:false};
   await append(pdf,{pdf:true});afterPdf=await project('07-met-originele-Baby-Brown.guitarist');assert.equal(afterPdf.score.parts.length,6);assert.deepEqual(afterPdf.score.parts.slice(0,5),afterMxl.score.parts);for(const part of afterMxl.score.parts)assert.deepEqual(afterPdf.partStates[part.id],afterMxl.partStates[part.id]);assert.equal(actual(afterPdf).notes.length,348);assert.equal(active(afterPdf).measures.length,81);assert.equal(active(afterPdf).chords.length,110);assert(active(afterPdf).sourceId);const document=afterPdf.documents[active(afterPdf).sourceId];assert(document);assert.equal(hash(Buffer.from(document.base64,'base64')),hash(bytes));report.realPdf.partId=afterPdf.partId;report.realPdf.sourceId=active(afterPdf).sourceId;report.realPdf.notes=actual(afterPdf).notes.length;
   const standalone=await save('part-export','07-zelfstandige-Baby-Brown.guitarist'),saved=parseProject(new Uint8Array(await fs.readFile(standalone)));assert.equal(saved.score.parts.length,1);assert.equal(Object.keys(saved.documents).length,1);assert.equal(hash(Buffer.from(Object.values(saved.documents)[0].base64,'base64')),hash(bytes));
   await action('ribbon:files');await action('part-source');await until(`Boolean(${q('dialog[open]')})`,'eigen PDF-bron geopend');await screenshot('07-eigen-PDF-bron.png');await closeDialog();
   const xmlFile=await save('export-xml','07-Baby-Brown.musicxml'),parsed=await parseXml(await fs.readFile(xmlFile,'utf8'));assert.equal(parsed.title,arrange(afterPdf.score,afterPdf.partId,afterPdf.settings).score.title,'De zelfstandige export behoudt de eigen titel van de importpartij.');assert.equal(parsed.parts[0].notes.length,348);assert.equal(parsed.measures.length,81);assert.deepEqual(parsed.parts[0].notes.map(n=>[n.beat,n.duration,n.midi]),actual(afterPdf).notes.map(n=>[n.beat,n.duration,n.midi]));
   const midi=midiContent(await fs.readFile(await save('export-midi','07-Baby-Brown.mid'))),performanceModule=await runtime('practice'),performed=performanceModule.performedScoreTiming(arrange(afterPdf.score,afterPdf.partId,afterPdf.settings).score,afterPdf.partId);assert.deepEqual(midi.notes,musicalNotes(performed.notes).map(([beat,duration,midi])=>({beat,duration,midi})));const pdfResult=await pdfContent(app,await save('export-pdf','07-Baby-Brown.pdf'));assert(pdfResult.pages.length>0);assert(pdfResult.pages.some(page=>/Baby\s*Brown/i.test(page.text)));report.realPdf.export={pages:pdfResult.pages.length,xmlMeasures:parsed.measures.length,midiNotes:midi.notes.length};
  });
  await step('Geselecteerde passage opent akkoordkaarten; toepassen verandert alleen de passage en Undo herstelt',async()=>{
   const fixture={title:'Kaarten binnen een passage',key:'C',tempo:90,measures:Array.from({length:4},(_,i)=>({start:i*4,length:4,numerator:4,denominator:4})),parts:[{id:'cards-guitar',name:'Gitaar passage',instrument:'guitar',program:24,tuning:[40,45,50,55,59,64],notes:[0,4,8,12].map((beat,i)=>({beat,duration:1,midi:[64,69,65,67][i],string:1,fret:[0,5,1,3][i],voice:'1',harmonyRole:'melody'})),chords:['C','Am','F','G7'].map((symbol,i)=>({beat:i*4,symbol}))}]};
   const cards='dialog.progression-dialog[open]:modal';
   passageFile=path.join(output,'bron-akkoordpassage.guitarist');await fs.writeFile(passageFile,projectModule.projectBytes(fixture,'cards-guitar',{mode:'original',notation:'both',showChords:true,maxFret:24,family:'open'},{}));await openProject(passageFile);const original=await project('08-kaarten-voor.guitarist');await action('ribbon:chords');await click('#sheet .music-bar[data-measure="2"] [data-select-measure]');await click('#sheet .music-bar[data-measure="3"] [data-select-measure]',8);await action('progression:cards');await until(`Boolean(${q(cards+' [data-p-field="symbol:0:0"]')})`,'akkoordkaarten voor geselecteerde passage');assert.equal(await evaluate(`document.querySelectorAll('${cards} .progression-bar').length`),2);
   const proposal=cards+' [data-p-choice]:not([data-p-choice="original"])';
   await fill(cards+' [data-p-field="symbol:0:0"]','Dm');await until(`Boolean(${q(proposal)})&&!${q(cards+' .progression-calculating')}`,'speelbaar kaartenvoorstel',60000);await screenshot('08-akkoordkaarten-geselecteerde-passage.png');await click(proposal);await click(cards+' [data-p-action="apply"]');await until(`!${q(cards)}`,'passage toegepast');
   const changed=await project('08-kaarten-na.guitarist'),before=actual(original),after=actual(changed);
   assert.equal(after.chords.find(c=>c.beat===4).symbol,'Dm');assert.equal(after.chords.find(c=>c.beat===0).symbol,'C');assert.equal(after.chords.find(c=>c.beat===12).symbol,'G7');
   const outside=note=>note.beat<4||note.beat>=12,inside=after.notes.filter(note=>!outside(note));
   assert.deepEqual(musicalNotes(after.notes.filter(outside)),musicalNotes(before.notes.filter(outside)));
   assert.ok(inside.some(note=>note.beat===4)&&inside.some(note=>note.beat===8)&&inside.every(note=>note.harmonyRole==='accompaniment'));
   await action('undo');const restored=await project('08-kaarten-undo.guitarist');assert.deepEqual(musicalNotes(actual(restored).notes),musicalNotes(before.notes));assert.deepEqual(actual(restored).chords.map(c=>[c.beat,c.symbol]),before.chords.map(c=>[c.beat,c.symbol]));await screenshot('08-kaarten-undo.png');
  });
  await step('Altviool en drums exporteren zelfstandig naar PDF, MusicXML en MIDI; werkmap bewaart alle bronnen',async()=>{
   await openProject(path.join(output,'07-met-originele-Baby-Brown.guitarist'));
   for(const[id,name,pitch]of[[violaId,'altviool',60],[drumsId,'drums',38]]){await switchPart(id);const state=await project('09-'+name+'.guitarist'),xml=await fs.readFile(await save('export-xml','09-'+name+'.musicxml'),'utf8'),parsed=await parseXml(xml);assert.equal(parsed.parts.length,1);assert.equal(parsed.parts[0].notes[0].midi,pitch);assert.equal(parsed.parts[0].notes.length,1);if(name==='altviool')assert.match(xml,/<clef>\s*<sign>C<\/sign>\s*<line>3<\/line>/);else{assert.match(xml,/<unpitched>/);assert.match(xml,/<midi-channel>10<\/midi-channel>/);assert.match(xml,/<midi-unpitched>39<\/midi-unpitched>/);}const midi=midiContent(await fs.readFile(await save('export-midi','09-'+name+'.mid')));assert.equal(midi.notes.length,1);assert.equal(midi.notes[0].midi,pitch);const pdf=await pdfContent(app,await save('export-pdf','09-'+name+'.pdf'));assert(pdf.pages.length>0);assert(pdf.pages.every(p=>p.size[2]>500&&p.size[3]>700));assert.deepEqual(musicalNotes(actual(state).notes),[[0,1,pitch,null,null]]);report[name+'Export']={midiNotes:midi.notes.length,pages:pdf.pages.length};}
   const file=await save('save-project','09-alles-bewaard.guitarist');await openProject(file);const state=await project('09-alles-heropend.guitarist');assert.equal(state.score.parts.length,6);assert.equal(Object.keys(state.documents).length,1);assert.equal(state.score.parts.find(p=>p.id===report.realPdf.partId).sourceId,report.realPdf.sourceId);await screenshot('09-volledige-werkmap-heropend.png');
  });
  }
  if(inputSubset){
   const expected041=process.argv.includes('--workspace-expect-041-input')?new Map([
    ['Baby brown C met modulaties.pdf',{sha256:'3328cdb8d2e6d9dba59ee158d47271e18a56d8902c58d06cc40904cfaa4fda4b',notes:348,measures:81,chords:110,clef:'treble',sourceVerified:true}],
    ['Baby brown Ctrb met modulaties.pdf',{sha256:'be0a5c8b5f7af53370d92e191aec6b6bdc3c7a214feaccbf5e017ded4fb79e6a',notes:362,measures:87,chords:27,clef:'bass',sourceVerified:false}],
    ['Big butter and egg man C.pdf',{sha256:'61766c909d5e850faa05ce58bb3d715ba1bed9195754eee88349709401292ed2',notes:133,measures:36,clef:'treble',sourceVerified:true}],
   ]):null;
   const inputRoot=process.argv.find(value=>value.startsWith('--workspace-input-root='))?.slice('--workspace-input-root='.length)||'C:\\Users\\willi\\Music\\Gumbo Jazzband\\input\\Gumbo-Website-Muziekstukken';
   const requested=process.argv.filter(value=>value.startsWith('--workspace-input-file=')).map(value=>value.slice('--workspace-input-file='.length)),files=requested.length?requested:['Baby brown C met modulaties.pdf','Baby brown Ctrb met modulaties.pdf','Big butter and egg man C.pdf'];
   assert(files.length>=2&&files.length<=8,'Deze proef is een expliciete steekproef van twee tot acht bestanden.');report.inputRoot=inputRoot;report.inputPdfs=[];report.limits.push('Alleen de expliciet genoemde input-PDF’s worden getest. Er is geen bewijs voor volledige controle van alle494bestanden of voor onafhankelijke noot-voor-noot-OMR-nauwkeurigheid. Iedere bron gebruikt haar eigen werkelijke hash; er zijn geen checksumaliassen naar oudere A4-bestanden.');
   await until(`Boolean(${q('#workspace')})&&Boolean(${q('#sheet .music-bar')})`,'leeg muziekblad voor inputsteekproef');
   for(const[index,filename]of files.entries())await step('Input-PDF '+(index+1)+' · '+filename,async()=>{
    assert(path.basename(filename)===filename&&/\.pdf$/i.test(filename),'De gekozen bron is een PDF binnen de inputmap.');const file=path.join(inputRoot,filename),bytes=await fs.readFile(file),before=await project('input-'+(index+1)+'-voor.guitarist'),known=new Set(before.score.parts.map(part=>part.id)),recordSource={filename,path:file,sha256:hash(bytes),bytes:bytes.length,recognitionMock:false,parts:[],started:new Date().toISOString()};report.inputPdfs.push(recordSource);await record();
    await append(file,{pdf:true,previewName:'input-'+(index+1)+'-originele-PDF.png'});let after=await project('input-'+(index+1)+'-na-import.guitarist');const added=after.score.parts.filter(part=>!known.has(part.id));assert(added.length>0,'De PDF levert nieuwe partijen op.');assert.deepEqual(after.score.parts.filter(part=>known.has(part.id)),before.score.parts,'Een volgende PDF vervangt geen eerdere partij.');for(const old of before.score.parts)assert.deepEqual(after.partStates[old.id],before.partStates[old.id],'Eigen instellingen blijven geïsoleerd.');
    if(expected041){const expected=expected041.get(filename);assert(expected,'De expliciete 0.4.1-verwachting hoort bij deze drie gecontroleerde inputbestanden.');assert.equal(recordSource.sha256,expected.sha256);assert.equal(added.length,1,'Sectieteksten worden geen afzonderlijke instrumentpartijen.');const material=arrange(after.score,after.partId,after.settings),recognition=added[0].recognition;assert.equal(material.part.notes.length,expected.notes);assert.equal(material.score.measures.length,expected.measures);assert.equal(definition(material.part).clef,expected.clef);if(expected.chords!==undefined)assert.equal(material.part.chords.length,expected.chords);assert.equal(recognition?.sourceVerified===true,expected.sourceVerified);assert.equal(recognition?.reviewRequired,!expected.sourceVerified);if(!expected.sourceVerified)assert.equal(recognition.partial,true,'De onzekere F-partij blijft uitdrukkelijk een OMR-concept met 87 ongewijzigde herkende maten.');recordSource.expectationChecked=true;}
    for(const[partIndex,part]of added.entries()){
     await switchPart(part.id);const own=await project(`input-${index+1}-partij-${partIndex+1}.guitarist`),model=arrange(own.score,own.partId,own.settings),source=own.documents[part.sourceId];assert(source,'Elke PDF-partij verwijst naar haar eigen ingebedde bron.');assert.equal(hash(Buffer.from(source.base64,'base64')),recordSource.sha256);assert(model.part.notes.length>0,'De partij bevat werkelijk herkende noten.');
     const prefix=`input-${index+1}-partij-${partIndex+1}`,xml=await parseXml(await fs.readFile(await save('export-xml',prefix+'.musicxml'),'utf8')),quantized=notes=>notes.map(n=>[Math.round(n.beat*9600),Math.round(n.duration*9600),n.midi]).sort((a,b)=>a[0]-b[0]||a[2]-b[2]||a[1]-b[1]);assert.equal(xml.parts[0].notes.length,model.part.notes.length);assert.deepEqual(quantized(xml.parts[0].notes),quantized(model.part.notes),'MusicXML behoudt alle canonieke herkende toonhoogten en tijden.');assert.equal(definition(xml.parts[0]).clef,definition(model.part).clef,'De eigen sleutel blijft bij de geëxporteerde partij.');
     const midi=midiContent(await fs.readFile(await save('export-midi',prefix+'.mid'))),performed=(await runtime('practice')).performedScoreTiming(model.score,model.part.id);assert.deepEqual(quantized(midi.notes),quantized(performed.notes),'MIDI volgt de eigen uitgevoerde route.');const pdf=await pdfContent(app,await save('export-pdf',prefix+'.pdf'));assert(pdf.pages.length>0);await screenshot(prefix+'-blad.png');
     const standalone=await save('part-export',prefix+'-zelfstandig.guitarist'),saved=parseProject(new Uint8Array(await fs.readFile(standalone)));assert.equal(saved.score.parts.length,1);assert.equal(hash(Buffer.from(saved.documents[saved.score.parts[0].sourceId].base64,'base64')),recordSource.sha256);
     recordSource.parts.push({id:part.id,name:part.name,notes:model.part.notes.length,chords:model.part.chords.length,measures:model.score.measures.length,clef:definition(model.part).clef,sourceId:part.sourceId,sourceSha256:recordSource.sha256,midiNotes:midi.notes.length,pdfPages:pdf.pages.length,musicalStatus:part.recognition?.sourceVerified?'source-verified':'review-required',recognition:part.recognition??null,warnings:model.warnings??[]});
    }
    const savedFile=await save('save-project','input-'+(index+1)+'-werkmap.guitarist');await openProject(savedFile);after=await project('input-'+(index+1)+'-werkmap-heropend.guitarist');for(const checked of report.inputPdfs)for(const row of checked.parts){const preserved=after.score.parts.find(part=>part.id===row.id);assert(preserved,'Alle eerder toegevoegde partijen blijven heropenbaar.');assert.equal(preserved.notes.length,row.notes);assert.equal(hash(Buffer.from(after.documents[preserved.sourceId].base64,'base64')),row.sourceSha256);assert.equal(definition(preserved,after.partStates[row.id].settings).clef,row.clef);}recordSource.finished=new Date().toISOString();
   });
  }
  assert.deepEqual(report.errors,[],'Geen rendererfouten.');assert.deepEqual(report.requests,[],'Geen netwerkverzoeken.');assert.deepEqual(report.permissions,[],'Geen ongevraagde apparaatmachtigingen.');assert.equal(opening.length,0);assert.equal(saving.length,0);report.status='passed';
 }catch(error){report.status='failed';report.failure=error.stack||String(error);report.markup=await evaluate('document.body.innerText.slice(0,18000)').catch(()=>null);}
 finally{if(!win.isDestroyed()){win.webContents.removeListener('console-message',onConsole);if(win.webContents.debugger.isAttached())win.webContents.debugger.detach();}session.webRequest.onBeforeRequest(null);session.setPermissionRequestHandler(null);dialog.showOpenDialog=original.open;dialog.showSaveDialog=original.save;globalThis.fetch=original.fetch;report.finished=new Date().toISOString();await record();console.log(report.status+' workspace-040 '+output);}
 return report.status==='passed'?0:1;
}
module.exports={runWorkspace040,storedZip};
if(require.main===module&&!process.versions.electron){const child=spawn(require('electron'),[path.resolve(__dirname,'..'),'--self-test','--accept-workspace-040',...process.argv.slice(2)],{stdio:'inherit',windowsHide:true});const timer=setTimeout(()=>child.kill(),process.argv.includes('--workspace-input-pdfs')?3600000:900000);child.once('error',error=>{clearTimeout(timer);console.error(error);process.exitCode=1;});child.once('exit',code=>{clearTimeout(timer);process.exitCode=code??1;});}
