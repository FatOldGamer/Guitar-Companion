'use strict';

// Focused acceptance cases for the user's 0.2.4 feedback. The suite drives a
// separate hidden Electron window; it never attaches to the user's live app.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {spawn} = require('node:child_process');
const {createHash} = require('node:crypto');
const {createRequire} = require('node:module');
const {pathToFileURL} = require('node:url');
require('../desktop/log-stream-errors.cjs').installEpipeGuards([process.stdout,process.stderr]);

const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const query = selector => `document.querySelector(${JSON.stringify(selector)})`;
const actionSelector = name => `[data-action=${JSON.stringify(name)}]`;
const field = (form,name) => `[data-form=${JSON.stringify(form)}] [name=${JSON.stringify(name)}]`;
const UI = {
  cards:actionSelector('builder-mode:cards'), text:actionSelector('builder-mode:text'),
  global:actionSelector('guitar-scope:global'), selection:actionSelector('guitar-scope:selection'),
  measure:index=>`[data-builder-measure="${index}"]`,
  barHandle:index=>`[data-builder-measure="${index}"] [data-builder-bar-handle]`,
  chordHandle:(bar,chord)=>`[data-builder-measure="${bar}"] [data-builder-chord-handle="${chord}"]`,
  chord:(bar,chord=0)=>`[data-builder-measure="${bar}"] [data-builder-chord="${chord}"]`,
  duration:(bar,chord=0)=>`[data-builder-measure="${bar}"] [data-builder-duration="${chord}"]`,
};

function midiContent(bytes) {
  assert.equal(bytes.subarray(0,4).toString(),'MThd');const ppq=bytes.readUInt16BE(12);assert.ok(ppq>0&&ppq<32768,'MIDI gebruikt gewone kwartnoottikken.');
  const notes=[],noteOns=[],tempos=[];let offset=8+bytes.readUInt32BE(4),finish=0;
  while(offset<bytes.length) {
    assert.equal(bytes.subarray(offset,offset+4).toString(),'MTrk');let cursor=offset+8,tick=0,status=0;const end=cursor+bytes.readUInt32BE(offset+4),active=new Map();assert.ok(end<=bytes.length);
    const vlq=()=>{let value=0,byte,count=0;do{assert.ok(cursor<end&&count++<4,'Geldige MIDI-deltatijd');byte=bytes[cursor++];value=(value<<7)|(byte&127);}while(byte&128);return value;};
    while(cursor<end) {
      tick+=vlq();if(bytes[cursor]&128)status=bytes[cursor++];assert.ok(status>=128);
      if(status===255){const type=bytes[cursor++],length=vlq();if(type===81&&length===3)tempos.push({beat:tick/ppq,bpm:60000000/bytes.readUIntBE(cursor,3)});cursor+=length;assert.ok(cursor<=end);continue;}
      if(status===240||status===247){const length=vlq();cursor+=length;assert.ok(cursor<=end);continue;}
      const kind=status&240,channel=status&15,pitch=bytes[cursor++],velocity=[192,208].includes(kind)?0:bytes[cursor++],id=`${channel}:${pitch}`;
      if(kind===144&&velocity>0){assert.equal(active.has(id),false);const note={beat:tick/ppq,duration:0,midi:pitch};notes.push(note);noteOns.push({beat:tick/ppq,midi:pitch,velocity});active.set(id,note);}
      if(kind===128||kind===144&&velocity===0){const note=active.get(id);assert.ok(note,'Iedere MIDI-noot heeft een noot-aan.');note.duration=tick/ppq-note.beat;active.delete(id);}
    }
    assert.equal(active.size,0,'Iedere MIDI-noot wordt beëindigd.');finish=Math.max(finish,tick/ppq);offset=end;
  }
  return {notes:notes.sort((a,b)=>a.beat-b.beat||a.midi-b.midi||a.duration-b.duration),noteOns:noteOns.sort((a,b)=>a.beat-b.beat||a.midi-b.midi),beats:finish,tempos:tempos.sort((a,b)=>a.beat-b.beat)};
}

async function pdfContent(app,filename) {
  const load=app.isPackaged?createRequire(path.join(process.resourcesPath,'pdf-runtime','package.json')):require;
  const {getDocument}=await import(pathToFileURL(load.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href);
  const bytes=new Uint8Array(await fs.readFile(filename));
  const task=getDocument({data:bytes,disableFontFace:true,useSystemFonts:false,verbosity:0});
  try {
    const pdf=await task.promise,pages=[];
    for(let page=1;page<=pdf.numPages;page++)pages.push((await (await pdf.getPage(page)).getTextContent()).items.map(item=>item.str??'').join(' '));
    return {pages,bytes:bytes.length,sha256:hash(bytes)};
  } finally {await task.destroy();}
}

async function runFeedback024({win,app,dialog}) {
  const configured=process.argv.find(value=>value.startsWith('--smoke-out='))?.slice('--smoke-out='.length);
  const output=configured?path.resolve(configured):await fs.mkdtemp(path.join(os.tmpdir(),'guitarist-feedback-024-'));
  await fs.mkdir(output,{recursive:true});
  const report={status:'running',contract:'feedback-024',version:app.getVersion(),packaged:app.isPackaged,executable:process.execPath,profile:app.getPath('userData'),started:new Date().toISOString(),cases:[],errors:[],screenshots:[],exports:[],clicks:[],drags:[],requests:[],limits:['Automatische lokale bedieningsproef in een eigen profiel; geen test met een fysieke gitaar of echte gebruiker.','Catalogusdekking en notenherkenning worden in deze gerichte regressie niet getest.','Select- en duurvelden ontvangen normale input/change-events; klikken, toetsen en slepen gebruiken Chrome DevTools-invoer.']};
  const record=()=>fs.writeFile(path.join(output,'feedback-024-report.json'),JSON.stringify(report,null,2));
  const evaluate=source=>win.webContents.executeJavaScript(source,true);
  const original={open:dialog.showOpenDialog,save:dialog.showSaveDialog,fetch:globalThis.fetch};
  const opening=[],saving=[];
  const errorListener=event=>{if(event.level==='error'||event.level===3)report.errors.push(event.message);};
  const checkpoint=()=>evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  win.webContents.on('console-message',errorListener);
  dialog.showOpenDialog=async()=>{const file=opening.shift();return file?{canceled:false,filePaths:[file]}:{canceled:true,filePaths:[]};};
  dialog.showSaveDialog=async(_window,options)=>{
    const filename=saving.shift();if(!filename)return {canceled:true};
    assert.equal(path.extname(filename).slice(1),options.filters[0].extensions[0]);
    return {canceled:false,filePath:filename};
  };
  globalThis.fetch=async url=>{report.requests.push(String(url));throw Error('Deze gerichte lokale regressie gebruikt geen internet.');};

  async function until(expression,description,timeout=12000) {
    const end=Date.now()+timeout;
    do {const result=await evaluate(expression);if(result)return result;await wait(60);}while(Date.now()<end);
    throw Error(`${description} niet bereikt. ${await evaluate(`${query('#notice')}?.textContent||''`)}`);
  }
  async function point(selector,edge='center') {
    return evaluate(`(()=>{const n=${query(selector)};if(!n||n.disabled||n.closest('[hidden],fieldset[disabled]'))return null;n.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});const r=n.getBoundingClientRect(),x=Math.round(r.left+r.width*${edge==='before'?.15:edge==='after'?.85:.5}),y=Math.round(r.top+r.height/2),hit=document.elementFromPoint(x,y);return r.width>0&&r.height>0&&n.contains(hit)?{x,y}:null;})()`);
  }
  async function click(selector,modifiers=0) {
    const coordinates=await until(`(()=>{const n=${query(selector)};if(!n||n.disabled||n.closest('[hidden],fieldset[disabled]'))return null;n.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});const r=n.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);return r.width&&r.height&&n.contains(document.elementFromPoint(x,y))?{x,y}:null;})()`,`${selector} bereikbaar`);
    for(const [type,buttons]of [['mouseMoved',0],['mousePressed',1],['mouseReleased',0]])await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type,...coordinates,button:type==='mouseMoved'?'none':'left',buttons,clickCount:1,modifiers});
    report.clicks.push({selector,modifiers});await checkpoint();
  }
  const action=name=>click(actionSelector(name));
  async function key(value,modifiers=0) {
    const code=value.length===1?`Key${value.toUpperCase()}`:value,windowsVirtualKeyCode={Tab:9,Enter:13,Escape:27,Home:36,End:35,ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40}[value]??value.toUpperCase().charCodeAt(0);
    for(const type of [value==='Enter'?'keyDown':'rawKeyDown','keyUp'])await win.webContents.debugger.sendCommand('Input.dispatchKeyEvent',{type,key:value,code,windowsVirtualKeyCode,modifiers,...(type==='keyDown'&&value==='Enter'?{text:'\r',unmodifiedText:'\r'}:{})});
    await checkpoint();
  }
  async function fill(selector,value,commit='Tab') {
    await until(`Boolean(${query(selector)})`,selector);
    if(await evaluate(`${query(selector)}.tagName==='SELECT'`)) {
      assert.equal(await evaluate(`(()=>{const n=${query(selector)};n.value=${JSON.stringify(String(value))};if(n.value!==${JSON.stringify(String(value))})return false;n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`),true,`${selector} accepteert ${value}`);
    } else {await click(selector);await key('a',2);await win.webContents.debugger.sendCommand('Input.insertText',{text:String(value)});if(commit)await key(commit);}
    await checkpoint();
  }
  async function screenshot(name) {
    await evaluate('document.fonts.ready.then(()=>true)');await checkpoint();let capture;
    for(let attempt=0;attempt<3;attempt++)try{capture=await win.webContents.capturePage({stayHidden:true,stayAwake:true});break;}catch(error){if(!String(error.message??error).includes('UnknownVizError')||attempt===2)throw error;(report.captureRetries??=[]).push({name,attempt:attempt+1,error:error.message});await wait(100);await checkpoint();}
    assert.equal(capture.isEmpty(),false);const bytes=capture.toPNG();await fs.writeFile(path.join(output,name),bytes);report.screenshots.push({name,...capture.getSize(),sha256:hash(bytes)});
  }
  async function step(name,work) {
    const started=Date.now();
    try {await work();report.cases.push({name,status:'passed',ms:Date.now()-started});}
    catch(error){report.cases.push({name,status:'failed',ms:Date.now()-started,error:error.stack||String(error)});await screenshot(`failure-${report.cases.length}.png`).catch(()=>{});throw error;}
    finally {await record();}
  }
  async function save(name,basename) {
    const filename=path.join(output,basename);saving.push(filename);
    if(name.startsWith('export-')&&!await evaluate(`Boolean(${query(actionSelector(name))})`))await action('inspector:export');
    if(name==='save-project')await key('S',10);else await action(name);await until(`${query('#notice')}?.textContent.includes(${JSON.stringify(basename)})`,`${basename} bewaard`);assert.equal(saving.length,0);
    const bytes=await fs.readFile(filename);assert.ok(bytes.length>30);report.exports.push({name:basename,bytes:bytes.length,sha256:hash(bytes)});return filename;
  }
  async function saveBuilder(basename,trigger=()=>key('s',2)) {
    const filename=path.join(output,basename);saving.push(filename);await trigger();await until(`${query('#notice')}?.textContent==='Akkoordschema bewaard.'`,`${basename} zichtbaar bevestigd`);assert.equal(saving.length,0);
    const bytes=await fs.readFile(filename);assert.ok(bytes.length>30);report.exports.push({name:basename,bytes:bytes.length,sha256:hash(bytes),route:'builder'});return filename;
  }
  async function nativeDrag(source,target,{edge='before',kind}={}) {
    // The browser creates drag data through the real dragstart handler. We
    // inspect and replay that same native data, rather than inventing a payload.
    const debuggerApi=win.webContents.debugger,from=await point(source);assert.ok(from,`${source} heeft een zichtbare sleephandgreep`);
    let dragData;
    const onMessage=(_event,method,params)=>{if(method==='Input.dragIntercepted')dragData=params.data;};
    debuggerApi.on('message',onMessage);await debuggerApi.sendCommand('Input.setInterceptDrags',{enabled:true});
    try {
      await debuggerApi.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',...from});
      await debuggerApi.sendCommand('Input.dispatchMouseEvent',{type:'mousePressed',...from,button:'left',buttons:1,clickCount:1});
      for(const offset of [5,12,24])await debuggerApi.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',x:from.x+offset,y:from.y+4,button:'left',buttons:1});
      const deadline=Date.now()+5000;while(!dragData&&Date.now()<deadline)await wait(30);
      assert.ok(dragData,'De browser start daadwerkelijk een native sleepactie.');
      const privateItems=dragData.items.filter(item=>/^application\/x-/.test(item.mimeType));
      assert.ok(privateItems.length,'De interne sleepactie gebruikt een eigen MIME-type.');
      assert.equal(dragData.files?.length??0,0,'Intern slepen wordt niet als bestandsimport aangeboden.');
      const to=await point(target,edge);assert.ok(to,`${target} is bereikbaar als invoegpositie`);
      for(const type of ['dragEnter','dragOver','drop'])await debuggerApi.sendCommand('Input.dispatchDragEvent',{type,...to,data:dragData});
      await checkpoint();report.drags.push({source,target,edge,kind,items:privateItems,provenance:'Native browser dragstart + CDP dragEnter/dragOver/drop'});
    } finally {debuggerApi.removeListener('message',onMessage);await debuggerApi.sendCommand('Input.setInterceptDrags',{enabled:false});await debuggerApi.sendCommand('Input.dispatchMouseEvent',{type:'mouseReleased',...from,button:'left',buttons:0,clickCount:1}).catch(()=>{});await checkpoint();}
  }
  const cards=()=>evaluate(`Array.from(document.querySelectorAll('[data-builder-measure]')).map(bar=>Array.from(bar.querySelectorAll('[data-builder-chord]')).map(input=>input.value))`);
  const renderedChords=()=>evaluate(`Array.from(document.querySelectorAll('#sheet [data-chord-beat]')).map(node=>({beat:Number(node.dataset.chordBeat),symbol:node.textContent.trim()}))`);
  const notes=()=>evaluate(`Array.from(document.querySelectorAll('#sheet .engraving.tab svg')).flatMap(svg=>JSON.parse(svg.dataset.rhythmicPositions).flatMap(event=>event.notes.map(([string,fret])=>({beat:event.beat,duration:event.duration,string,fret}))))`);
  const modalCount=()=>evaluate('window.__feedback024Modals.length');
  const selectedBeats=()=>evaluate(`Array.from(document.querySelectorAll('#sheet [data-chord-beat][aria-pressed="true"]')).map(node=>Number(node.dataset.chordBeat))`);
  const tools={win,app,output,report,evaluate,until,click,action,key,fill,screenshot,step,save,saveBuilder,nativeDrag,cards,renderedChords,notes,modalCount,selectedBeats,opening,saving};
  try {
    win.setTitle('Guitarist Companion · Feedbackregressie 0.2.4');win.setContentSize(1366,768);win.webContents.setBackgroundThrottling(false);win.webContents.debugger.attach('1.3');await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    await until(`Boolean(${query('#app')})&&Boolean(${query(actionSelector('own'))})`,'startscherm');
    await evaluate(`(()=>{window.__feedback024Modals=[];const record=n=>{if(n.matches?.('dialog')&&!n.dataset.feedbackSeen){n.dataset.feedbackSeen='true';window.__feedback024Modals.push({text:n.textContent,at:Date.now()});}for(const child of n.querySelectorAll?.('dialog')??[])record(child);};window.__feedback024ModalObserver=new MutationObserver(rows=>{for(const row of rows)for(const n of row.addedNodes)record(n);});window.__feedback024ModalObserver.observe(document.body,{childList:true,subtree:true});})()`);
    await exerciseFeedback(tools);
    assert.deepEqual(report.errors,[],'Geen JavaScriptfouten tijdens deze regressie.');assert.deepEqual(report.requests,[],'De lokale workflow doet geen netwerkverzoeken.');report.status='passed';
  } catch(error) {report.status='failed';report.failure=error.stack||String(error);report.markup=await evaluate(`${query('#app')}?.innerText.slice(0,14000)`).catch(()=>null);}
  finally {
    report.modals=await evaluate('window.__feedback024Modals').catch(()=>null);await evaluate('window.__feedback024ModalObserver?.disconnect();if(window.__feedback024RibbonMouse)document.removeEventListener("mousemove",window.__feedback024RibbonMouse,true)').catch(()=>{});
    if(win.webContents.debugger.isAttached())win.webContents.debugger.detach();win.webContents.removeListener('console-message',errorListener);dialog.showOpenDialog=original.open;dialog.showSaveDialog=original.save;globalThis.fetch=original.fetch;report.finished=new Date().toISOString();await record();console.log(`${report.status} feedback-024 ${output}`);
  }
  return report.status==='passed'?0:1;
}

async function exerciseFeedback(tools) {
  const {win,app,output,report,evaluate,until,click,action,key,fill,screenshot,step,save,cards,renderedChords,notes,modalCount,opening}=tools;
  const testRuntime=moduleName=>app.isPackaged?Promise.resolve(require('./feedback-024-runtime.cjs')):import(pathToFileURL(path.resolve(__dirname,`../src/${moduleName}.mjs`)).href);
  const builder=field.bind(null,'chord-builder');
  const readProject=async filename=>JSON.parse(await fs.readFile(filename,'utf8'));
  const currentPart=project=>project.score.parts.find(part=>part.id===project.partId);
  const currentScore=async basename=>readProject(await save('save-project',basename));
  const visible=selector=>evaluate(`(()=>{const n=${query(selector)},r=n?.getBoundingClientRect();return Boolean(r&&r.width&&r.height);})()`);
  const closeTo=(actual,expected,tolerance=1e-7)=>assert.ok(Math.abs(actual-expected)<=tolerance,`${actual} ≠ ${expected}`);
  async function graphBpm(measure){const label=await evaluate(`${query(`#tempo-line-view [data-tempo-measure="${measure}"]`)}?.getAttribute('aria-label')??''`),match=/:\s*([\d.]+)\s*BPM/.exec(label);assert.ok(match,`Maat ${measure} heeft een leesbare grafiekwaarde (${label}).`);return Number(match[1]);}
  let targetNumber=0;
  async function clickText(container,pattern) {
    const id=`feedback-024-${++targetNumber}`;
    await until(`(()=>{const root=${query(container)};const n=Array.from(root?.querySelectorAll('button')??[]).find(n=>new RegExp(${JSON.stringify(pattern)},'i').test(n.textContent.trim()));if(!n)return false;n.dataset.feedbackTarget=${JSON.stringify(id)};return true;})()`,`Knop /${pattern}/ in ${container}`);
    await click(`[data-feedback-target="${id}"]`);
  }
  async function nativeSelect(selector,value){const index=await evaluate(`Array.from(${query(selector)}.options).findIndex(option=>option.value===${JSON.stringify(value)})`);assert.ok(index>=0,`${selector} biedt ${value||'Stijlstandaard'}.`);await click(selector);await key('Home');for(let step=0;step<index;step++)await key('ArrowDown');await key('Enter');assert.equal(await evaluate(`${query(selector)}.value`),value);}
  async function acceptDuration(id) {
    await until(`Boolean(${query(`dialog[open] .duration-choice[data-duration-id="${id}"]`)})`,'zichtbare nootwaardekeuze');
    await click(`dialog[open] .duration-choice[data-duration-id="${id}"]`);
    if(await evaluate(`Boolean(${query('dialog[open] .duration-choice')})`))await clickText('dialog[open]','Toepassen|Indelen|Kiezen|Bevestigen');
    await until(`!${query('dialog[open] .duration-choice')}`,'nootwaardekeuze toegepast');
  }
  async function setText(text) {
    if(!await evaluate(`Boolean(${query('[data-builder-text]')})`))await action('builder-mode:text');
    await fill('[data-builder-text]',text);
    await action('builder-mode:cards');
  }
  async function workspace() {await until(`Boolean(${query('#workspace')})&&!${query('[data-form="chord-builder"]')}`,'bladmuziek zichtbaar');}
  async function openProject(filename) {opening.push(filename);await action('open-project');await workspace();assert.equal(opening.length,0);}
  async function inspectCardCorners(index) {
    const geometry=await evaluate(`(()=>{const bar=${query(UI.measure(index))},remove=bar.querySelector('[data-action="builder-remove:${index}"]'),handle=bar.querySelector('[data-builder-bar-handle]');const rect=n=>{const r=n.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};bar.scrollIntoView({block:'center'});return {bar:rect(bar),remove:rect(remove),handle:rect(handle),deleteVisible:!remove.closest('details:not([open])')};})()`);
    assert.ok(geometry.deleteVisible,'Maat verwijderen zit direct op de kaart.');
    assert.ok(geometry.remove.right>=geometry.bar.right-35&&geometry.remove.top<=geometry.bar.top+25,'Verwijderen staat rechtsboven.');
    assert.ok(geometry.handle.left<=geometry.bar.left+30&&geometry.handle.bottom>=geometry.bar.bottom-25,'De maatgreep staat linksonder.');
    report.cardCorners=geometry;
  }
  async function verifyArtifacts(project,prefix,{symbols}={}) {
    const fragments=await evaluate(`Array.from(document.querySelectorAll('#sheet .engraving.tab svg')).flatMap(svg=>{const ids=Array.from(svg.querySelectorAll('[data-note-id]')).map(n=>n.dataset.noteId);let cursor=0;return JSON.parse(svg.dataset.rhythmicPositions).flatMap(event=>event.notes.map(([string,fret])=>({id:ids[cursor++],beat:event.beat,duration:event.duration,string,fret})));})`);
    assert.ok(fragments.length&&fragments.every(note=>typeof note.id==='string'),'Elke getoonde TAB-fragment heeft zijn werkelijke nootidentiteit.');
    // Engraving may split one sounding 2½-beat note into a half and eighth
    // tied together. Rejoin only fragments bearing the same public note ID;
    // adjacent new attacks keep separate IDs and remain separate MIDI notes.
    const expected=[],tails=new Map();
    for(const fragment of fragments.sort((a,b)=>a.beat-b.beat||a.string-b.string)) {
      const key=JSON.stringify([fragment.id,fragment.string,fragment.fret]),previous=tails.get(key);
      if(previous&&Math.abs(previous.beat+previous.duration-fragment.beat)<1e-7)previous.duration+=fragment.duration;
      else {const note={...fragment};expected.push(note);tails.set(key,note);}
    }
    const xmlFile=await save('export-xml',`${prefix}.musicxml`),xml=await fs.readFile(xmlFile,'utf8');
    const {parseMusicXml}=await testRuntime('sources');
    const parsed=await parseMusicXml(xml);
    assert.deepEqual(parsed.measures.map(bar=>[bar.start,bar.length,bar.numerator,bar.denominator]),project.score.measures.map(bar=>[bar.start,bar.length,bar.numerator,bar.denominator]),'MusicXML bewaart de werkelijke maatgrenzen en maatsoort.');
    for(const point of project.score.tempoMap??[])if(point.transition==='linear')assert.ok(parsed.tempoMap.some(row=>Math.abs(row.beat-point.beat)<1e-7&&Math.abs(row.bpm-point.bpm)<1e-7&&row.transition==='linear'),'De opnieuw ingelezen MusicXML bewaart het authored lineaire tempopunt.');
    const midiFile=await save('export-midi',`${prefix}.mid`),midi=midiContent(await fs.readFile(midiFile)),open=[64,59,55,50,45,40];
    const expectedNotes=expected.map(note=>({beat:note.beat,duration:note.duration,midi:open[note.string-1]+note.fret})).sort((a,b)=>a.beat-b.beat||a.midi-b.midi||a.duration-b.duration);
    assert.deepEqual(midi.notes,expectedNotes,'Een onafhankelijke MIDI-uitlezing bevat de werkelijk getoonde TAB-noten.');
    if(prefix==='feedback-024-tempocurve') {
      closeTo(midi.tempos[0].bpm,60,.001);closeTo(midi.tempos.find(point=>Math.abs(point.beat-2)<1e-7).bpm,90,.001);closeTo(midi.tempos.find(point=>Math.abs(point.beat-4)<1e-7).bpm,120,.001);
      assert.ok(midi.tempos.length>8,'De MIDI-ramp bevat werkelijk oplopende tempoberichten.');
    }
    const pdfFile=await save('export-pdf',`${prefix}.pdf`),pdf=await pdfContent(app,pdfFile);
    assert.ok(pdf.pages.length>0,'De PDF heeft minstens één pagina.');
    const printed=pdf.pages.join(' ').replace(/\s+/g,'');
    for(const symbol of symbols??[])assert.ok(printed.includes(symbol),`${symbol} is in de PDF gedrukt.`);
    report.artifacts??=[];report.artifacts.push({prefix,tabFragments:fragments,soundingTab:expected,xml:{filename:xmlFile,measures:parsed.measures.length},midi,pdf});
  }

  await step('Voorbeeld is alleen-lezen en sluiten verandert geen muziek',async()=>{
    for(const name of ['home:search','open','own'])assert.equal(await visible(actionSelector(name)),true,`${name} is bereikbaar`);
    assert.equal(await evaluate('document.querySelectorAll("[data-action=resume-current]").length'),0,'Zonder muziek is er nog geen hervatknop.');
    const before=await modalCount();await action('example');
    await until(`Boolean(${query('dialog[open] #example-preview,dialog#example-preview[open]')})`,'alleen-lezen voorbeeld');
    assert.equal(await evaluate(`Boolean(${query('#workspace')})`),false);
    assert.equal(await evaluate(`Boolean(${query('#example-preview input:not([type="hidden"]),#example-preview select,#example-preview textarea')})`),false,'Het voorbeeld biedt geen bewerkvelden.');
    await screenshot('01-alleen-lezen-voorbeeld.png');await clickText('dialog[open]','^Sluiten$');
    assert.equal(await evaluate(`Boolean(${query('#workspace')})`),false);assert.equal(await evaluate(`Boolean(${query('[data-form="chord-builder"]')})`),false);
    assert.equal(await modalCount(),before+1,'Sluiten opent geen extra bewaarvraag.');
    await action('example');await until(`Boolean(${query('dialog[open] #example-preview,dialog#example-preview[open]')})`,'voorbeeld opnieuw');await click('dialog[open] [value="try"]');await workspace();
    const beforeNew=await modalCount();await action('view:music');await action('own');
    await until(`Boolean(${query('[data-form="chord-builder"]')})`,'nieuwe eigen muziek');
    assert.equal(await modalCount(),beforeNew,'Een onaangeroerd voorbeeld vraagt geen onterechte bewaring.');
    await action('builder-cancel');await until(`!${query('[data-form="chord-builder"]')}`,'onaangeroerde bouwer verlaten');
    assert.equal(await modalCount(),beforeNew,'Ook de onaangeroerde nieuwe bouwer kan direct terug.');
    await action('view:music');assert.equal(await evaluate('document.querySelectorAll("[data-action=resume-current]").length'),1,'Er is precies één hervatknop voor het huidige muziekstuk.');
    const header=await evaluate(`${query('.app-header') }?.innerText??${query('header')}?.innerText??''`);assert.doesNotMatch(header,/Verder spelen|Terug naar/,'De algemene kop herhaalt de hervatroute niet.');
    assert.match(await evaluate(`${query(actionSelector('open-project'))}?.textContent??''`),/muziekstuk/i);
  });

  let canonicalFile,canonical,adaptedFile,adapted;
  await step('Bouwhistorie, kaartselectie, handgrepen en nootwaarden werken met gewone bediening',async()=>{
    await action('own');await until(`Boolean(${query('[data-form="chord-builder"]')})`,'bouwer');
    assert.match(await evaluate(`${query('[data-builder-continue]')}.textContent`),/Bekijk bladmuziek/);
    assert.deepEqual(await evaluate(`(() => {const button=${query(actionSelector('builder-rhythm'))};return [button.disabled,button.textContent.trim()];})()`),[false,'Alle maten verdelen']);
    await setText('{title: Feedback 024 eigen muziek}\n{tempo: 60}\n{time: 4/4}\n| C | Am | F | G7 |');
    await inspectCardCorners(0);
    await fill(UI.chord(0),'Dm','Enter');assert.deepEqual(await cards(),[['Dm'],['Am'],['F'],['G7']]);
    await action('builder-undo');assert.deepEqual(await cards(),[['C'],['Am'],['F'],['G7']]);
    await action('builder-redo');assert.deepEqual(await cards(),[['Dm'],['Am'],['F'],['G7']]);
    await key('Escape');await click('.builder-heading h1');await key('z',2);assert.deepEqual(await cards(),[['C'],['Am'],['F'],['G7']]);
    await key('y',2);assert.deepEqual(await cards(),[['Dm'],['Am'],['F'],['G7']]);
    await click('[data-builder-select="0"]');assert.equal(await evaluate(`${query(actionSelector('builder-rhythm'))}.disabled`),false);
    await action('builder-rhythm');await acceptDuration('quarter');
    assert.deepEqual(await cards(),[['Dm','Dm','Dm','Dm'],['Am'],['F'],['G7']],'Alleen de geselecteerde maat wordt in kwartnoten verdeeld.');
    await action('builder-duration:0:0');assert.equal(await evaluate(`Boolean(${query('dialog[open] select')})`),false,'De nootwaarde gebruikt zichtbare nootknoppen.');await acceptDuration('half');
    assert.equal(await evaluate(`${query('[data-builder-continue]')}.disabled`),true,'Een overvolle maat wordt geblokkeerd.');
    await action('builder-duration:0:0');await acceptDuration('quarter');assert.equal(await evaluate(`${query('[data-builder-continue]')}.disabled`),false);
    await action('builder-mode:text');const text=await evaluate(`${query('[data-builder-text]')}.value`);assert.match(text,/Dm@1\s+Dm@1\s+Dm@1\s+Dm@1/);await action('builder-mode:cards');
    assert.deepEqual(await cards(),[['Dm','Dm','Dm','Dm'],['Am'],['F'],['G7']]);
    const before=await modalCount();await click('[data-builder-continue]');await workspace();assert.equal(await modalCount(),before,'Naar bladmuziek vraagt geen bewaring van de eigen draft.');
    canonicalFile=await save('save-project','feedback-024-canoniek.guitarist');canonical=await readProject(canonicalFile);
    assert.deepEqual(currentPart(canonical).chords.map(chord=>[chord.beat,chord.duration,chord.symbol]),[[0,1,'Dm'],[1,1,'Dm'],[2,1,'Dm'],[3,1,'Dm'],[4,4,'Am'],[8,4,'F'],[12,4,'G7']]);
    await screenshot('02-kaarten-naar-werkelijke-partij.png');
  });

  await step('Vijf functionele tabs en paneelkoppen delen dezelfde bovenlijn',async()=>{
    assert.deepEqual(await evaluate('Array.from(document.querySelectorAll(".ribbon-tab")).map(n=>n.id)'),['tab-compose','tab-chords','tab-tempo','tab-layout','tab-practice']);
    report.ribbon=[];
    for(const tab of ['compose','chords','tempo','layout','practice']) {
      await action(`ribbon:${tab}`);
      assert.equal(await evaluate(`${query(`#tab-${tab}`)}.getAttribute('aria-selected')`),'true');
      assert.equal(await evaluate('document.querySelectorAll(".ribbon-tab[aria-selected=true]").length'),1);
      const geometry=await evaluate(`(()=>{const tab=${query('.ribbon-tabs')},label=${query('.ribbon-tab[aria-selected="true"] > span')},heading=${query('#tool-panel > .inspector-heading h2')};if(!heading||!label)return null;const r=tab.getBoundingClientRect(),h=heading.getBoundingClientRect(),l=label.getBoundingClientRect(),hf=parseFloat(getComputedStyle(heading).fontSize),lf=parseFloat(getComputedStyle(label).fontSize);return {tabTop:r.top,headingTop:h.top,tabBottom:r.bottom,headingBottom:h.bottom,labelBaseline:l.bottom-(l.height-lf)/2-lf*.2,headingBaseline:h.bottom-(h.height-hf)/2-hf*.2,text:heading.textContent};})()`);
      assert.ok(geometry,'Het actieve paneel heeft een zichtbare kop.');assert.ok(Math.abs(geometry.labelBaseline-geometry.headingBaseline)<=7,`Tabtekst en paneelkop delen de bovenste basislijn (${JSON.stringify(geometry)}).`);report.ribbon.push({tab,...geometry});
    }
    await action('ribbon:compose');await key('ArrowRight');assert.equal(await evaluate(`${query('#tab-chords')}.getAttribute('aria-selected')`),'true');await key('End');assert.equal(await evaluate(`${query('#tab-practice')}.getAttribute('aria-selected')`),'true');await key('Home');assert.equal(await evaluate(`${query('#tab-compose')}.getAttribute('aria-selected')`),'true');
    await screenshot('03-vijf-tabs-en-uitlijning.png');
  });

  await step('Nootgereedschap volgt enkele en meervoudige notenselectie; maatgereedschap volgt maten',async()=>{
    await action('ribbon:compose');
    if(await evaluate(`Boolean(${query(actionSelector('clear-selection'))})`))await action('clear-selection');
    const noteTools=['notes-step:-1','notes-step:1','notes-duration','notes-dynamic','notes-articulation','notes-technique','notes-fingering','notes-text'];
    for(const name of noteTools)assert.equal(await evaluate(`${query(`.ribbon-tools ${actionSelector(name)}`)}.disabled`),true,`${name} vraagt geselecteerde noten.`);
    const ids=await evaluate('Array.from(new Set(Array.from(document.querySelectorAll("#sheet [data-note-id][role=button]")).map(n=>n.dataset.noteId)))');
    assert.ok(ids.length>=2,'Het echte blad bevat meerdere selecteerbare noten.');
    await click(`#sheet [data-note-id=${JSON.stringify(ids[0])}][role="button"]`);
    for(const name of noteTools)assert.equal(await evaluate(`${query(`.ribbon-tools ${actionSelector(name)}`)}.disabled`),false,`${name} werkt voor één noot.`);
    await click(`#sheet [data-note-id=${JSON.stringify(ids[1])}][role="button"]`,8);
    const selected=await evaluate('Array.from(new Set(Array.from(document.querySelectorAll("#sheet [data-note-id][aria-pressed=true]")).map(n=>n.dataset.noteId)))');
    assert.deepEqual(selected.sort(),ids.slice(0,2).sort(),'Shift-klik houdt precies de gekozen twee noten vast.');
    for(const name of noteTools)assert.equal(await evaluate(`${query(`.ribbon-tools ${actionSelector(name)}`)}.disabled`),false,`${name} werkt voor meerdere noten.`);
    await screenshot('03b-twee-noten-met-actief-gereedschap.png');
    await click('#sheet .music-bar[data-measure="1"] [data-select-measure]');
    assert.equal(await evaluate(`${query(`.ribbon-tools ${actionSelector('notes-duration')}`)}.disabled`),true,'Een maatselectie doet zich niet voor als notenselectie.');
    assert.equal(await evaluate(`${query(`.ribbon-tools ${actionSelector('compose-delete-measures')}`)}.disabled`),false,'Maatgereedschap werkt voor een maatselectie.');
    await action('clear-selection');
  });

  await step('Terug naar kaarten bewaart de bestaande score en bevestigt alleen echte wijzigingen',async()=>{
    const original=structuredClone(canonical.score),before=await modalCount();await action('composer-open');await until(`Boolean(${query('[data-form="chord-builder"]')})`,'bestaande compositie in kaarten');
    assert.deepEqual(await cards(),[['Dm','Dm','Dm','Dm'],['Am'],['F'],['G7']]);await action('builder-cancel');await workspace();assert.equal(await modalCount(),before,'Een onaangeroerde bestaande compositie kan direct terug.');
    const untouched=await currentScore('feedback-024-ongewijzigd-terug.guitarist');assert.deepEqual(untouched.score,original);
    await action('composer-open');await fill(UI.chord(1),'A7','Enter');await action('builder-cancel');await until(`Boolean(${query('dialog[open] [value="cancel"]')})`,'gewijzigde compositie beschermen');await click('dialog[open] [value="cancel"]');
    assert.deepEqual(await cards(),[['Dm','Dm','Dm','Dm'],['A7'],['F'],['G7']]);
    await action('builder-undo');await action('builder-cancel');await workspace();
    const restored=await currentScore('feedback-024-beschermd-terug.guitarist');assert.deepEqual(restored.score,original,'Annuleren en de bewerking terugnemen wijzigen de score niet.');
  });

  await step('Een maat kan direct worden verwijderd en builder-undo en redo herstellen de echte kaarten',async()=>{
    await action('ribbon:compose');await action('composer-open');const original=await cards();assert.equal(original.length,4);
    await action('builder-remove:3');assert.deepEqual(await cards(),original.slice(0,3),'De zichtbare verwijderknop verwijdert precies de vierde maat.');
    await action('builder-undo');assert.deepEqual(await cards(),original);await action('builder-redo');assert.deepEqual(await cards(),original.slice(0,3));await action('builder-undo');assert.deepEqual(await cards(),original);
    const before=await modalCount();await action('builder-cancel');await workspace();assert.equal(await modalCount(),before,'Volledig ongedaan gemaakte kaartbewerkingen vragen geen bewaring.');
    const restored=await currentScore('feedback-024-maat-verwijderen-ongedaan.guitarist');assert.deepEqual(restored.score,canonical.score,'De onderliggende vier maten blijven exact dezelfde bron.');
  });

  await step('Alleen maatsoort wijzigen behoudt geschreven duren en meldt een overvolle maat tot herstel',async()=>{
    await action('ribbon:compose');await action('composer-open');await click('[data-builder-select="1"]');
    await fill(builder('meterNumerator'),'5','Tab');await fill(builder('meterDenominator'),'8','Enter');await until(`Boolean(${query('dialog[open] [value="keep"]')})`,'geschreven nootduren behouden');await click('dialog[open] [value="keep"]');
    assert.equal(await evaluate(`${query(`${UI.measure(1)} [data-duration-value]`)}.dataset.durationValue`),'4','Alleen maatsoort behoudt de volledige geschreven akkoordduur.');
    assert.equal(await evaluate(`${query('[data-builder-continue]')}.disabled`),true,'Vier geschreven kwarttellen passen niet ongemerkt in 5/8.');
    await action('builder-undo');assert.equal(await evaluate(`${query('[data-builder-continue]')}.disabled`),false);assert.equal(await evaluate(`${query(`${UI.measure(1)} .builder-meter`)}.textContent`),'4/4');
    await action('builder-cancel');await workspace();const restored=await currentScore('feedback-024-maatsoort-behouden-ongedaan.guitarist');assert.deepEqual(restored.score,canonical.score);
  });

  await step('Maatsoort 5/8 vraagt bevestiging en deelt alleen gekozen maten exact in 1 + 1 + ½',async()=>{
    await action('ribbon:compose');await action('composer-open');
    assert.deepEqual(await evaluate('Array.from(document.querySelectorAll("[data-builder-select]:checked")).map(n=>Number(n.dataset.builderSelect))'),[],'Zonder actieve werkruimteselectie wordt geen maat stilzwijgend voorgeselecteerd.');
    await click('[data-builder-select="1"]');await click('[data-builder-select="2"]');
    assert.deepEqual(await evaluate('Array.from(document.querySelectorAll("[data-builder-select]:checked")).map(n=>Number(n.dataset.builderSelect))'),[1,2],'De bewerking geldt precies voor maat 2 en 3.');
    const before=await cards();await fill(builder('meterNumerator'),'7','Enter');
    await until(`Boolean(${query('dialog[open] [value="adapt"]')})`,'maatsoortkeuze bij Enter');await click('dialog[open] [value="cancel"]');assert.deepEqual(await cards(),before,'Annuleren behoudt de kaarten.');
    assert.equal(await evaluate(`${query(builder('meterNumerator'))}.value`),'4','Annuleren herstelt de zichtbare maatsoort.');
    await fill(builder('meterDenominator'),'8','Tab');await until(`Boolean(${query('dialog[open] [value="adapt"]')})`,'maatsoortkeuze bij blur');
    await click('dialog[open] [value="cancel"]');
    const pairedBefore=await modalCount();await fill(builder('meterNumerator'),'5','Tab');
    assert.equal(await modalCount(),pairedBefore,'Tab tussen teller en noemer opent nog geen vraag.');
    await fill(builder('meterDenominator'),'8','Enter');
    await until(`Boolean(${query('dialog[open] [value="adapt"]')})`,'aangepaste maatsoort 5/8 bevestigen');await click('dialog[open] [value="adapt"]');
    assert.equal(await modalCount(),pairedBefore+1,'De complete 5/8-maatsoort vraagt één bevestiging.');
    const durations=await evaluate('Array.from(document.querySelectorAll("[data-builder-measure]")).map(bar=>Array.from(bar.querySelectorAll("[data-duration-value]")).map(n=>n.dataset.durationValue))');
    assert.deepEqual(durations[1],['1','1','1/2']);assert.deepEqual(durations[2],['1','1','1/2']);assert.deepEqual(durations[0],['1','1','1','1']);assert.deepEqual(durations[3],['4']);
    assert.equal(await evaluate(`${query('[data-builder-continue]')}.disabled`),false,'De exacte halve tel maakt de geselecteerde 5/8-maten geldig.');
    await screenshot('04-exacte-vijf-achtste-kaarten.png');await click('[data-builder-continue]');await workspace();
    adaptedFile=await save('save-project','feedback-024-vijf-achtste.guitarist');adapted=await readProject(adaptedFile);
    assert.deepEqual(adapted.score.measures.map(bar=>[bar.length,bar.numerator,bar.denominator]),[[4,4,4],[2.5,5,8],[2.5,5,8],[4,4,4]]);
    const first=currentPart(adapted).chords.filter(chord=>chord.beat<4),fourth=currentPart(adapted).chords.filter(chord=>chord.beat>=9);
    assert.deepEqual(first.map(chord=>[chord.symbol,chord.duration]),[['Dm',1],['Dm',1],['Dm',1],['Dm',1]]);assert.deepEqual(fourth.map(chord=>[chord.symbol,chord.duration]),[['G7',4]],'De andere maten houden hun symbolen en geschreven duur.');
    await verifyArtifacts(adapted,'feedback-024-vijf-achtste',{symbols:['Dm','Am','F','G7']});
    await action('view:music');await openProject(adaptedFile);const reopened=await currentScore('feedback-024-vijf-achtste-heropend.guitarist');assert.deepEqual(reopened.score,adapted.score,'Opnieuw openen bewaart de afgeleide score exact.');
  });

  await step('Slimme grepen tonen echte varianten, passen lokaal of op de selectie toe en kunnen terug',async()=>{
    await action('ribbon:chords');
    if(await evaluate(`Boolean(${query(actionSelector('clear-selection'))})`))await action('clear-selection');
    await click('#sheet [data-chord-beat="4"]');await click('#sheet [data-chord-beat="6.5"]',8);
    const before=await notes(),outside=before.filter(note=>note.beat<4||note.beat>=9),firstGrip=before.filter(note=>note.beat===4).map(({string,fret})=>({string,fret})).sort((a,b)=>a.string-b.string||a.fret-b.fret);
    await action('smart-chords');await until('document.querySelectorAll("dialog[open] [data-smart-voicing]").length>1','meerdere berekende speelbare grepen');
    await fill('dialog[open] [name="smartBass"]','any');
    const variants=await evaluate(`Array.from(document.querySelectorAll('dialog[open] [data-smart-voicing]')).map(n=>({index:Number(n.dataset.smartVoicing),label:n.getAttribute('aria-label'),frets:[...Array.from(n.querySelectorAll('[data-fret-string]')).map(dot=>({string:Number(dot.dataset.fretString),fret:Number(dot.dataset.fret)})),...Array.from(n.querySelectorAll('[data-open-string]')).map(dot=>({string:Number(dot.dataset.openString),fret:0}))].sort((a,b)=>a.string-b.string||a.fret-b.fret)}))`);
    const choice=variants.find(option=>option.frets.length&&JSON.stringify(option.frets)!==JSON.stringify(firstGrip));assert.ok(choice,'De vergelijker bevat een werkelijk andere greep.');
    await screenshot('04b-slimme-grepen-vergelijken.png');await click(`dialog[open] [data-smart-voicing="${choice.index}"]`);await until(`!${query('dialog[open]')}`,'gekozen greep toegepast');
    const local=await notes();assert.notDeepEqual(local,before);assert.deepEqual(local.filter(note=>note.beat<4||note.beat>=6.5),before.filter(note=>note.beat<4||note.beat>=6.5),'Eén keuze verandert alleen het actieve akkoord.');
    assert.deepEqual(local.filter(note=>note.beat===4).map(({string,fret})=>({string,fret})).sort((a,b)=>a.string-b.string||a.fret-b.fret),choice.frets,'Het gekozen halsdiagram is exact de nieuwe TAB.');
    const localProject=await currentScore('feedback-024-slimme-greep-lokaal.guitarist');assert.equal(localProject.settings.voicingOverrides.length,1);assert.equal(localProject.settings.voicingOverrides[0].beat,4);
    await action('undo');assert.deepEqual(await notes(),before,'Ongedaan herstelt de werkelijke muziek.');await action('redo');assert.deepEqual(await notes(),local);await action('undo');
    await action('smart-chords');await until('document.querySelectorAll("dialog[open] [data-smart-voicing]").length>0','berekende selectiegrepen');
    await fill('dialog[open] [name="smartFamily"]','barre');await fill('dialog[open] [name="smartBass"]','any');await click('dialog[open] [value="all"]');await until(`!${query('dialog[open]')}`,'beste grepen op beide geselecteerde akkoorden');
    const combined=await notes();assert.deepEqual(combined.filter(note=>note.beat<4||note.beat>=9),outside,'Een selectieaanpassing houdt alle andere maten gelijk.');
    const allProject=await currentScore('feedback-024-slimme-grepen-selectie.guitarist');assert.deepEqual(allProject.settings.voicingOverrides.map(row=>row.beat).sort((a,b)=>a-b),[4,6.5]);
    assert.deepEqual(currentPart(allProject).chords.map(chord=>chord.symbol),currentPart(adapted).chords.map(chord=>chord.symbol),'Greepkeuzes veranderen de geschreven akkoordnamen niet.');
    await action('undo');assert.deepEqual(await notes(),before);await currentScore('feedback-024-slimme-grepen-ongedaan.guitarist');
    report.smartVoicings={selectedBeats:[4,6.5],variants,chosen:choice,before,local,combined};
  });

  await step('Bestaande muziek blijft intact wanneer een voorbeeld alleen wordt bekeken',async()=>{
    await action('view:music');const before=await modalCount();await action('example');await until(`Boolean(${query('dialog[open] #example-preview,dialog#example-preview[open]')})`,'voorbeeld naast bewaard muziekstuk');await clickText('dialog[open]','^Sluiten$');assert.equal(await modalCount(),before+1);
    await action('resume-current');await workspace();const after=await currentScore('feedback-024-na-voorbeeld.guitarist');assert.deepEqual(after.score,adapted.score,'Bekijken en sluiten vervangt geen lopende muziek.');
  });

  await step('Tempo, procent en vooraf tellen gebruiken de broncurve en echte afspeelcallbacks',async()=>{
    const {planPractice,practicePosition}=await testRuntime('practice');
    const fixture={title:'Feedback 024 tempo 60 naar 120',tempo:60,measures:[0,4].map(start=>({start,length:4,numerator:4,denominator:4})),tempoMap:[{beat:4,bpm:120,transition:'linear'}],parts:[{id:'guitar',name:'Gitaar',instrument:'guitar',notes:[{beat:0,duration:1,midi:64},{beat:4,duration:1,midi:67}],chords:[]}]};
    const options={firstMeasure:1,lastMeasure:2,tempoPercent:80,countInBars:1};
    const plan=planPractice(fixture,options);closeTo(plan.bpm,48);closeTo(plan.duration,(4*Math.log(2)+2)/.8);closeTo(plan.countInDuration,5);
    assert.equal(practicePosition(plan,-5).countIn,true);closeTo(plan.bars[0].changes.at(-1).bpm,96);
    const overridden=structuredClone(fixture);overridden.tempo=84;overridden.tempoMap.unshift({beat:0,bpm:60});closeTo(planPractice(overridden,options).duration,plan.duration);
    const fractional=structuredClone(fixture);fractional.tempo=91.5;fractional.tempoMap=[];closeTo(planPractice(fractional,{...options,lastMeasure:1}).bpm,73.2);
    const projectModule=await testRuntime('project'),filename=path.join(output,'tempo-bron.guitarist');
    await fs.writeFile(filename,projectModule.projectBytes(fixture,'guitar',{notation:'both',mode:'original',tempo:60},{...options,bpm:60,followTempo:true,loops:1,mode:'score',click:true,backing:true,listen:false,tempoEdits:[]}));
    await action('view:music');await openProject(filename);await action('ribbon:tempo');
    assert.equal(await evaluate(`${query('[name="tempoPercent"]')}.value`),'80');assert.equal(await evaluate(`${query('[name="countInBars"]')}.value`),'1');
    await evaluate(`(()=>{window.__feedback024Playback={frames:[],mediaRequests:0};const read=()=>{const text=document.querySelector('#transport-position')?.textContent??'';if(text&&window.__feedback024Playback.frames.at(-1)?.text!==text)window.__feedback024Playback.frames.push({text,at:performance.now(),highlight:Array.from(document.querySelectorAll('#sheet .music-bar[data-playing]')).map(n=>Number(n.dataset.measure))});};window.__feedback024PlaybackObserver=new MutationObserver(read);window.__feedback024PlaybackObserver.observe(document.body,{childList:true,subtree:true,characterData:true});window.__feedback024OriginalMedia=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=(...args)=>{window.__feedback024Playback.mediaRequests++;return window.__feedback024OriginalMedia(...args);};})()`);
    try {
      await click('#transport-play');await until(`${query('#transport-stop')}?.disabled===false`,'echte tempo-oefening gestart');
      await until('window.__feedback024Playback.frames.some(frame=>/vooraf|aftellen|count.?in/i.test(frame.text))','zichtbare count-in vóór de eerste maat');await screenshot('05-vooraf-tellen-op-brontempo.png');
      await until('window.__feedback024Playback.frames.some(frame=>frame.text.startsWith("Maat 2 ·"))','tweede maat op de versnelde curve',18000);
      await until(`${query('#notice')}?.textContent==='Oefening afgerond.'`,'echte tempocurve afgerond',18000);
      const playback=await evaluate('({...window.__feedback024Playback,completedAt:performance.now()})'),countIn=playback.frames.find(frame=>/vooraf|aftellen|count.?in/i.test(frame.text)),first=playback.frames.find(frame=>/^Maat 1\b/.test(frame.text)),second=playback.frames.find(frame=>/^Maat 2\b/.test(frame.text));
      assert.ok(countIn&&first&&second);assert.ok(countIn.at<first.at,'De eerste echte callback telt vooraf.');closeTo((first.at-countIn.at)/1000,5,.7);closeTo((second.at-first.at)/1000,plan.bars[0].duration,.5);closeTo((playback.completedAt-first.at)/1000,plan.duration,.7);assert.equal(playback.mediaRequests,0);
      report.playback={...playback,expected:{countInDuration:plan.countInDuration,duration:plan.duration,firstBarDuration:plan.bars[0].duration},interpretation:'Echte AudioContext/PracticeSession en openbare transporttekst in een eigen verborgen testvenster; geen fysieke microfoontest.'};
    } finally {report.playbackSnapshot=await evaluate('({...window.__feedback024Playback,capturedAt:performance.now()})').catch(()=>null);await evaluate('window.__feedback024PlaybackObserver?.disconnect();if(window.__feedback024OriginalMedia)navigator.mediaDevices.getUserMedia=window.__feedback024OriginalMedia').catch(()=>{});if(await evaluate(`${query('#transport-stop')}?.disabled===false`))await click('#transport-stop');}
    const persisted=await currentScore('feedback-024-tempo-instellingen.guitarist');assert.equal(persisted.practice.tempoPercent,80);assert.equal(persisted.practice.countInBars,1);assert.equal(persisted.score.tempoMap.at(-1).transition,'linear');
    await verifyArtifacts(persisted,'feedback-024-tempocurve');
  });
  await step('Nootwaarden, dynamiek, articulatie en tekst gelden voor alle gekozen noten en blijven bewaard',async()=>{
    await action('ribbon:compose');if(await evaluate(`Boolean(${query(actionSelector('clear-selection'))})`))await action('clear-selection');
    const ids=await evaluate('Array.from(new Set(Array.from(document.querySelectorAll("#sheet [data-note-id][role=button]")).map(n=>n.dataset.noteId)))');assert.equal(ids.length,2);
    await click(`#sheet [data-note-id=${JSON.stringify(ids[0])}][role="button"]`);await click(`#sheet [data-note-id=${JSON.stringify(ids[1])}][role="button"]`,8);
    await action('notes-duration');await acceptDuration('eighth');
    await action('notes-dynamic');await click('dialog[open] [data-expression-value="pp"]');await until(`!${query('dialog[open]')}`,'dynamiek toegepast');
    await action('notes-articulation');await click('dialog[open] [data-expression-value="accent"]');await click('dialog[open] [data-expression-value="staccato"]');await click('dialog[open] [value="cancel"]');
    await action('notes-technique');await click('dialog[open] [data-expression-value="vibrato"]');await click('dialog[open] [data-expression-value="hammer-on"]');await click('dialog[open] [value="cancel"]');
    await action('notes-fingering');await fill('dialog[open] [name="fingering"]','3');await click('dialog[open] [value="apply"]');
    await action('notes-text');await fill('dialog[open] [name="text"]','dolce','Tab');await click('dialog[open] [value="apply"]');
    const filename=await save('save-project','feedback-024-nootexpressie.guitarist'),project=await readProject(filename),overrides=project.settings.expressionOverrides;
    assert.equal(overrides.length,2);assert.deepEqual(overrides.map(row=>row.id).sort(),ids.sort());
    for(const {expression}of overrides){assert.equal(expression.duration,.5);assert.equal(expression.dynamic,'pp');assert.deepEqual([...expression.articulations].sort(),['accent','staccato']);assert.deepEqual([...expression.techniques].sort(),['hammer-on','vibrato']);assert.equal(expression.fingering,'3');assert.equal(expression.text,'dolce');}
    assert.ok((await notes()).every(note=>note.duration===.5),'De geschreven noten worden echte achtsten.');await screenshot('06-nootexpressie-op-twee-noten.png');
    const midiFile=await save('export-midi','feedback-024-nootexpressie.mid'),midi=midiContent(await fs.readFile(midiFile));
    assert.deepEqual(midi.notes.map(note=>[note.beat,note.midi]),[[0,64],[4,67]],'De bewerkte noten behouden hun echte toonhoogte en aanslagpositie.');
    for(const note of midi.notes)closeTo(note.duration,.225,1e-7);
    assert.deepEqual(midi.noteOns.map(note=>note.velocity),[50,50],'pp plus accent geeft de verwachte hoorbare aanslagsterkte.');
    const xmlFile=await save('export-xml','feedback-024-nootexpressie.musicxml'),xml=await fs.readFile(xmlFile,'utf8');assert.match(xml,/<pp\/>/);assert.match(xml,/<accent\/>/);assert.match(xml,/<staccato\/>/);assert.match(xml,/dolce/);
    const pdfFile=await save('export-pdf','feedback-024-nootexpressie.pdf'),pdf=await pdfContent(app,pdfFile);assert.ok(pdf.pages.join(' ').includes('dolce'),'De noottekst staat ook in de gedrukte PDF.');
    await action('view:music');await openProject(filename);const reopened=await currentScore('feedback-024-nootexpressie-heropend.guitarist');assert.deepEqual(reopened.settings.expressionOverrides,overrides,'Opnieuw openen bewaart de geselecteerde nootexpressie exact.');
    report.noteExpression={project:filename,overrides,midi,pdf};
  });
  await step('Nieuwe tempopunten uit de bediening veranderen export en hebben afzonderlijke undo-acties',async()=>{
    const fixture={title:'Feedback 024 zelfgemaakt tempo',tempo:60,tempoMap:[{beat:0,bpm:60}],
      measures:[0,4,8].map(start=>({start,length:4,numerator:4,denominator:4})),
      parts:[{id:'guitar',name:'Gitaar',instrument:'guitar',notes:[{beat:0,duration:1,midi:64},{beat:4,duration:1,midi:67},{beat:8,duration:1,midi:69}],chords:[]}]};
    const projectModule=await testRuntime('project'),sourceFile=path.join(output,'tempo-auteursbron.guitarist');
    await fs.writeFile(sourceFile,projectModule.projectBytes(fixture,'guitar',{mode:'original',notation:'both',tempo:60},{firstMeasure:1,lastMeasure:3,bpm:60,followTempo:true,tempoPercent:100,countInBars:0,loops:1,mode:'score',click:true,backing:true,tempoEdits:[]}));
    await action('view:music');await openProject(sourceFile);
    assert.equal(await evaluate(`${query('.ribbon-tab[aria-selected="true"]')}.id`),'tab-compose','Een nieuw stuk met bronnoten opent bij Componeren.');
    assert.equal(await evaluate(`${query('#tool-panel > .inspector-heading h2')}.textContent.trim()`),'Componeren','De beginkop hoort bij de actieve ribbon.');
    await action('ribbon:compose');assert.equal(await evaluate(`${query('.ribbon-tools [data-action="notes-step:1"]')}.disabled`),true,'De notenselectie uit het vorige muziekstuk wordt niet meegenomen.');
    await action('ribbon:tempo');
    assert.equal(await evaluate('document.querySelectorAll("[data-tempo-row]").length'),0);
    await click('#sheet .music-bar[data-measure="2"] [data-select-measure]');await action('tempo-add');
    await until('document.querySelectorAll("[data-tempo-row]").length===1','nieuw auteurstempopunt');
    assert.equal(await evaluate(`${query('[data-tempo-row="0"] [data-tempo-field="measure"]')}.value`),'2');
    await fill('[data-tempo-row="0"] [data-tempo-field="bpm"]','90','Enter');await action('tempo-transition:0:linear');
    await until(`Boolean(${query('#sheet [data-tempo-ramp="accel"]')})`,'zichtbare accelerando op het blad');
    const rampMark=await evaluate(`(()=>{const n=${query('#sheet [data-tempo-ramp="accel"]')};return {beat:Number(n.dataset.rampBeat),text:n.textContent};})()`);closeTo(rampMark.beat,0);assert.match(rampMark.text,/accel\./i,'De geschreven versnelling begint bij het eerste punt.');
    const authoredFile=await save('save-project','feedback-024-tempopunt-uit-bediening.guitarist'),authored=await readProject(authoredFile);
    assert.deepEqual(authored.settings.tempoOverrides,[{measure:2,bpm:90,transition:'linear'}],'Het nieuwe tempopunt is een bewerking van de muziek.');
    assert.deepEqual(authored.score.tempoMap,fixture.tempoMap,'De oorspronkelijke bronmap wordt bewaard.');assert.equal(authored.score.tempo,60);assert.deepEqual(authored.practice.tempoEdits??[],[],'Oefenpunten worden niet gebruikt voor de nieuwe auteursbewerking.');
    closeTo(await graphBpm(1),60,.001);closeTo(await graphBpm(2),90,.001);
    await action('clear-selection');await action('ribbon:practice');await fill(field('practice','firstMeasure'),'1','Enter');await fill(field('practice','lastMeasure'),'3','Enter');await action('ribbon:tempo');
    await fill('[data-form="tempo-settings"] [name="tempoPercent"]','80','Enter');closeTo(await graphBpm(1),48,.001);closeTo(await graphBpm(2),72,.001);
    await fill('[name="transportBpm"]','75','Enter');closeTo(await graphBpm(1),60,.001);closeTo(await graphBpm(2),90,.001);
    assert.equal(await evaluate(`${query('[data-form="tempo-settings"] [name="followTempo"]')}.checked`),false,'Een eigen basis van 75 BPM blijft onafhankelijk van oefenen op 80%.');
    await verifyArtifacts(authored,'feedback-024-tempopunt-uit-bediening');
    const {parseMusicXml}=await testRuntime('sources'),parsed=await parseMusicXml(await fs.readFile(path.join(output,'feedback-024-tempopunt-uit-bediening.musicxml'),'utf8'));
    assert.ok(parsed.tempoMap.some(point=>Math.abs(point.beat-4)<1e-7&&Math.abs(point.bpm-90)<1e-7&&point.transition==='linear'),'Een opnieuw ingelezen MusicXML bevat het nieuwe lineaire punt op 90 BPM.');
    const artifact=report.artifacts.find(item=>item.prefix==='feedback-024-tempopunt-uit-bediening');
    assert.match(artifact.pdf.pages.join(' '),/accel\./i,'De geëxporteerde PDF drukt de accelerando-aanwijzing werkelijk af.');
    for(const [beat,bpm]of [[0,60],[2,75],[4,90]]){const point=artifact.midi.tempos.find(point=>Math.abs(point.beat-beat)<1e-7);assert.ok(point,`De geëxporteerde ramp heeft een echt MIDI-tempobericht op tel ${beat}.`);closeTo(point.bpm,bpm,.001);}
    await action('ribbon:tempo');await action('tempo-remove:0');assert.equal(await evaluate('document.querySelectorAll("[data-tempo-row]").length'),0);
    await action('undo');assert.equal(await evaluate(`${query('[data-tempo-row="0"] [data-tempo-field="bpm"]')}.value`),'90');assert.equal(await evaluate(`${query('[data-tempo-row="0"] [data-tempo-field="transition"]')}.value`),'linear');
    await action('redo');assert.equal(await evaluate('document.querySelectorAll("[data-tempo-row]").length'),0);await action('undo');
    assert.equal(await evaluate(`${query('[data-form="tempo-settings"] [name="countInBars"]')}.value`),'0');
    await fill('[data-form="tempo-settings"] [name="countInBars"]','1','Enter');await action('undo');
    assert.equal(await evaluate(`${query('[data-form="tempo-settings"] [name="countInBars"]')}.value`),'0','Eén undo neemt alleen de nieuwe count-in weg.');assert.equal(await evaluate(`${query('[data-tempo-row="0"] [data-tempo-field="bpm"]')}.value`),'90','Het herstelde tempopunt blijft staan.');
    await action('redo');assert.equal(await evaluate(`${query('[data-form="tempo-settings"] [name="countInBars"]')}.value`),'1');
    const finalFile=await save('save-project','feedback-024-tempopunt-en-countin.guitarist'),finalProject=await readProject(finalFile);
    assert.deepEqual(finalProject.settings.tempoOverrides,authored.settings.tempoOverrides);assert.deepEqual(finalProject.score.tempoMap,fixture.tempoMap);assert.equal(finalProject.practice.countInBars,1);assert.equal(finalProject.practice.bpm,75);assert.equal(finalProject.practice.tempoPercent,80);
    await screenshot('07-zelfgemaakt-tempo-met-eigen-undo.png');await action('view:music');await openProject(finalFile);await action('ribbon:tempo');assert.equal(await evaluate(`${query('[data-tempo-row="0"] [data-tempo-field="bpm"]')}.value`),'90');assert.equal(await evaluate(`${query('[name="countInBars"]')}.value`),'1');
    closeTo(await graphBpm(1),60,.001);closeTo(await graphBpm(2),90,.001);
    report.authoredTempo={sourceFile,authoredFile,finalFile,sourceTempoMap:fixture.tempoMap,tempoOverrides:finalProject.settings.tempoOverrides,practice:{bpm:finalProject.practice.bpm,tempoPercent:finalProject.practice.tempoPercent,countInBars:finalProject.practice.countInBars},exportedXmlTempoMap:parsed.tempoMap,exportedMidiTempos:artifact.midi.tempos};
  });
  await step('Eigen lettertypen worden gedrukt en bewaard; Stijlstandaard herstelt de typografie van het thema',async()=>{
    await action('view:music');await openProject(adaptedFile);await action('ribbon:layout');
    const fonts=()=>evaluate(`(()=>{const title=${query('#sheet .paper-title')},paper=${query('#sheet .paper')},chord=${query('#sheet [data-chord-beat]')};return {title:getComputedStyle(title).fontFamily,text:getComputedStyle(paper).fontFamily,chord:getComputedStyle(chord).fontFamily};})()`),baseline=await fonts();
    const openStyle=async()=>{await action('sheet-dialog:style');await until(`${query('#sheet-dialog[open]')}?.dataset.sheetWindow==='style'`,'lettertype-instellingen');};
    await openStyle();for(const [name,value]of [['titleFont','Georgia'],['textFont','Arial'],['chordFont','Consolas']])await nativeSelect(`#sheet-dialog [data-form="sheet"] [name="${name}"]`,value);
    await click('#sheet-dialog [data-action="sheet-dialog-close"]');const chosen=await fonts();assert.match(chosen.title,/Georgia/i);assert.match(chosen.text,/Arial/i);assert.match(chosen.chord,/Consolas/i);
    const customFile=await save('save-project','feedback-024-eigen-lettertypen.guitarist'),custom=await readProject(customFile);assert.equal(custom.settings.titleFont,'Georgia');assert.equal(custom.settings.textFont,'Arial');assert.equal(custom.settings.chordFont,'Consolas');
    const pdfFile=await save('export-pdf','feedback-024-eigen-lettertypen.pdf'),pdf=await pdfContent(app,pdfFile),expectedTitle=(custom.settings.title||custom.score.title).replace(/\s+/g,' ');assert.ok(pdf.pages.join(' ').replace(/\s+/g,' ').includes(expectedTitle),'De met eigen lettertypen geëxporteerde PDF bevat de juiste titel.');
    await action('view:music');await openProject(customFile);const reopened=await fonts();assert.deepEqual(reopened,chosen,'Opnieuw openen toont exact dezelfde gekozen lettertypen.');await action('ribbon:layout');await openStyle();for(const name of ['titleFont','textFont','chordFont'])await nativeSelect(`#sheet-dialog [data-form="sheet"] [name="${name}"]`,'');
    await click('#sheet-dialog [data-action="sheet-dialog-close"]');const restored=await fonts();assert.deepEqual(restored,baseline,'Stijlstandaard herstelt de eigen lettertypen van hetzelfde thema.');
    const defaultFile=await save('save-project','feedback-024-stijlstandaard-lettertypen.guitarist'),defaults=await readProject(defaultFile);for(const name of ['titleFont','textFont','chordFont'])assert.equal(Object.hasOwn(defaults.settings,name),false,`${name} is verwijderd uit de optionele voorkeuren.`);assert.equal(defaults.settings.sheetStyle,custom.settings.sheetStyle);await screenshot('08-lettertypen-terug-naar-stijlstandaard.png');
    report.fonts={customFile,defaultFile,sheetStyle:custom.settings.sheetStyle,baseline,chosen,reopened,restored,pdf};
  });
  report.fixtures={canonicalFile,adaptedFile};
}

module.exports={runFeedback024,UI,midiContent};
if(require.main===module&&!process.versions.electron) {
  const child=spawn(require('electron'),[path.resolve(__dirname,'..'),'--self-test','--accept-feedback-024',...process.argv.slice(2)],{stdio:'inherit',windowsHide:true});
  const timer=setTimeout(()=>{console.error('De gerichte feedbackregressie nam te veel tijd in beslag.');child.kill();},300000);
  child.once('error',error=>{clearTimeout(timer);console.error(error);process.exitCode=1;});
  child.once('exit',async(code,signal)=>{clearTimeout(timer);process.exitCode=code??1;const output=process.argv.find(value=>value.startsWith('--smoke-out='))?.slice('--smoke-out='.length);if(output)try{await fs.writeFile(path.join(path.resolve(output),'process-exit.json'),JSON.stringify({exitCode:code,signal,finished:new Date().toISOString(),runner:process.execPath,child:require('electron')},null,2));}catch(error){console.error(error);process.exitCode=1;}});
}


