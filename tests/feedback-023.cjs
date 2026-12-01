'use strict';

// Focused acceptance cases for the user's 0.2.2 feedback. The suite drives a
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
  const notes=[];let offset=8+bytes.readUInt32BE(4),finish=0;
  while(offset<bytes.length) {
    assert.equal(bytes.subarray(offset,offset+4).toString(),'MTrk');let cursor=offset+8,tick=0,status=0;const end=cursor+bytes.readUInt32BE(offset+4),active=new Map();assert.ok(end<=bytes.length);
    const vlq=()=>{let value=0,byte,count=0;do{assert.ok(cursor<end&&count++<4,'Geldige MIDI-deltatijd');byte=bytes[cursor++];value=(value<<7)|(byte&127);}while(byte&128);return value;};
    while(cursor<end) {
      tick+=vlq();if(bytes[cursor]&128)status=bytes[cursor++];assert.ok(status>=128);
      if(status===255){cursor++;const length=vlq();cursor+=length;assert.ok(cursor<=end);continue;}
      if(status===240||status===247){const length=vlq();cursor+=length;assert.ok(cursor<=end);continue;}
      const kind=status&240,channel=status&15,pitch=bytes[cursor++],velocity=[192,208].includes(kind)?0:bytes[cursor++],id=`${channel}:${pitch}`;
      if(kind===144&&velocity>0){assert.equal(active.has(id),false);const note={beat:tick/ppq,duration:0,midi:pitch};notes.push(note);active.set(id,note);}
      if(kind===128||kind===144&&velocity===0){const note=active.get(id);assert.ok(note,'Iedere MIDI-noot heeft een noot-aan.');note.duration=tick/ppq-note.beat;active.delete(id);}
    }
    assert.equal(active.size,0,'Iedere MIDI-noot wordt beëindigd.');finish=Math.max(finish,tick/ppq);offset=end;
  }
  return {notes:notes.sort((a,b)=>a.beat-b.beat||a.midi-b.midi||a.duration-b.duration),beats:finish};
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

async function runFeedback023({win,app,dialog}) {
  const configured=process.argv.find(value=>value.startsWith('--smoke-out='))?.slice('--smoke-out='.length);
  const output=configured?path.resolve(configured):await fs.mkdtemp(path.join(os.tmpdir(),'guitarist-feedback-023-'));
  await fs.mkdir(output,{recursive:true});
  const report={status:'running',contract:'feedback-023',version:app.getVersion(),packaged:app.isPackaged,executable:process.execPath,profile:app.getPath('userData'),started:new Date().toISOString(),cases:[],errors:[],screenshots:[],exports:[],clicks:[],drags:[],requests:[],limits:['Automatische lokale bedieningsproef in een eigen profiel; geen test met een fysieke gitaar of echte gebruiker.','Catalogusdekking en notenherkenning worden in deze gerichte regressie niet getest.','Select- en duurvelden ontvangen normale input/change-events; klikken, toetsen en slepen gebruiken Chrome DevTools-invoer.']};
  const record=()=>fs.writeFile(path.join(output,'feedback-023-report.json'),JSON.stringify(report,null,2));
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
  const modalCount=()=>evaluate('window.__feedback023Modals.length');
  const selectedBeats=()=>evaluate(`Array.from(document.querySelectorAll('#sheet [data-chord-beat][aria-pressed="true"]')).map(node=>Number(node.dataset.chordBeat))`);
  const tools={win,app,output,report,evaluate,until,click,action,key,fill,screenshot,step,save,saveBuilder,nativeDrag,cards,renderedChords,notes,modalCount,selectedBeats,opening,saving};
  try {
    win.setTitle('Guitarist Companion · Feedbackregressie 0.2.3');win.setContentSize(1366,768);win.webContents.setBackgroundThrottling(false);win.webContents.debugger.attach('1.3');await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    await until(`Boolean(${query('#app')})&&Boolean(${query(actionSelector('own'))})`,'startscherm');
    await evaluate(`(()=>{window.__feedback023Modals=[];const record=n=>{if(n.matches?.('dialog')&&!n.dataset.feedbackSeen){n.dataset.feedbackSeen='true';window.__feedback023Modals.push({text:n.textContent,at:Date.now()});}for(const child of n.querySelectorAll?.('dialog')??[])record(child);};window.__feedback023ModalObserver=new MutationObserver(rows=>{for(const row of rows)for(const n of row.addedNodes)record(n);});window.__feedback023ModalObserver.observe(document.body,{childList:true,subtree:true});})()`);
    await exerciseFeedback(tools);
    assert.deepEqual(report.errors,[],'Geen JavaScriptfouten tijdens deze regressie.');assert.deepEqual(report.requests,[],'De lokale workflow doet geen netwerkverzoeken.');report.status='passed';
  } catch(error) {report.status='failed';report.failure=error.stack||String(error);report.markup=await evaluate(`${query('#app')}?.innerText.slice(0,14000)`).catch(()=>null);}
  finally {
    report.modals=await evaluate('window.__feedback023Modals').catch(()=>null);await evaluate('window.__feedback023ModalObserver?.disconnect();if(window.__feedback023RibbonMouse)document.removeEventListener("mousemove",window.__feedback023RibbonMouse,true)').catch(()=>{});
    if(win.webContents.debugger.isAttached())win.webContents.debugger.detach();win.webContents.removeListener('console-message',errorListener);dialog.showOpenDialog=original.open;dialog.showSaveDialog=original.save;globalThis.fetch=original.fetch;report.finished=new Date().toISOString();await record();console.log(`${report.status} feedback-023 ${output}`);
  }
  return report.status==='passed'?0:1;
}

async function exerciseFeedback(tools) {
  // This contract is intentionally based on visible controls and saved music,
  // not private renderer state or a second copy of the arrangement algorithm.
  const {win,app,output,report,evaluate,until,click,action,key,fill,screenshot,step,save,saveBuilder,nativeDrag,cards,renderedChords,notes,modalCount,selectedBeats}=tools;
  let canonicalProject,preferenceProject;
  await step('Startscherm blijft rustig en de drie beginroutes zijn zichtbaar op 1366 × 768',async()=>{
    const routes=['home:search','open','own'];for(const name of routes)assert.ok(await evaluate(`(()=>{const n=${query(actionSelector(name))},r=n?.getBoundingClientRect();return r&&r.width>0&&r.height>0&&r.top>=0&&r.bottom<=innerHeight;})()`),`${name} zonder scrollen bereikbaar`);
    report.home={words:await evaluate(`${query('#app')}.innerText.trim().split(/\\s+/).length`),text:await evaluate(`${query('#app')}.innerText`)};assert.ok(report.home.words<=100,'De lege startpagina bevat hoogstens 100 woorden.');await screenshot('01-rustig-begin.png');
  });
  await step('Kaarten en tekst beschrijven dezelfde vier maten en verouderde tekst wint nooit',async()=>{
    await action('own');await until(`Boolean(${query('[data-form="chord-builder"]')})`,'akkoordbouwer');assert.equal(await evaluate(`Boolean(${query('.builder-live-preview')}.open)`),false);assert.equal(await evaluate("document.querySelectorAll('.builder-preview .paper,.builder-preview svg').length"),0,'Het gesloten voorbeeld graveert nog geen pagina of SVG.');await fill(field('chord-builder','title'),'Feedback 023 canoniek');
    assert.deepEqual(await cards(),[['C'],['Am'],['F'],['G7']]);
    await click(UI.text);await until(`Boolean(${query('[data-builder-text]')})`,'tekstmodus');
    assert.match(await evaluate(`${query('[data-builder-text]')}.value`),/C.*Am.*F.*G7/s);
    await fill('[data-builder-text]','{title: Feedback 023 canoniek}\n{tempo: 96}\n{time: 4/4}\n| Dm | G7 | C | A7 |');
    await click(UI.cards);assert.deepEqual(await cards(),[['Dm'],['G7'],['C'],['A7']]);
    await fill(UI.chord(1),'F7','Enter');await click(UI.text);assert.match(await evaluate(`${query('[data-builder-text]')}.value`),/F7/);assert.doesNotMatch(await evaluate(`${query('[data-builder-text]')}.value`),/\|\s*G7\s*\|/);
    await click(UI.cards);await nativeDrag(UI.barHandle(3),UI.measure(1),{kind:'measure',edge:'before'});assert.deepEqual(await cards(),[['Dm'],['A7'],['F7'],['C']]);
    await nativeDrag(UI.barHandle(0),UI.measure(3),{kind:'measure',edge:'after'});assert.deepEqual(await cards(),[['A7'],['F7'],['C'],['Dm']]);await nativeDrag(UI.barHandle(3),UI.measure(0),{kind:'measure',edge:'before'});assert.deepEqual(await cards(),[['Dm'],['A7'],['F7'],['C']]);
    await click(`${UI.measure(1)} > header .builder-card-menu > summary`);await key('Tab');assert.equal(await evaluate('document.activeElement.dataset.action'),'builder-left:1');await key('Enter');assert.deepEqual(await cards(),[['A7'],['Dm'],['F7'],['C']],'Dezelfde maat is ook met toetsen te verplaatsen.');await nativeDrag(UI.barHandle(0),UI.measure(1),{kind:'measure',edge:'after'});assert.deepEqual(await cards(),[['Dm'],['A7'],['F7'],['C']]);
    await click(UI.text);const text=await evaluate(`${query('[data-builder-text]')}.value`);assert.match(text,/Dm.*A7.*F7.*C/s);await click(UI.cards);await screenshot('02-synchrone-versleepbare-kaarten.png');
    await click(UI.text);await fill('[data-builder-text]','| C@onleesbaar |');
    assert.equal(await evaluate(`${query('[data-builder-continue]')}.disabled`),true,'Een tekstfout opent geen oude geldige partij.');
    await fill(field('chord-builder','bpm'),'108','Enter');assert.equal(await evaluate(`${query('[data-builder-continue]')}.disabled`),true,'Een metadatawijziging mag een nog zichtbare tekstfout niet stilzwijgend goedkeuren.');assert.equal(await evaluate(`${query('[data-builder-text]')}.value`),'| C@onleesbaar |','De ongeldige geschreven tekst blijft bewaard.');
    await fill('[data-builder-text]',text);await fill(field('chord-builder','title'),'Feedback 023 canoniek bijgewerkt','Enter');await fill(field('chord-builder','bpm'),'108','Enter');const updatedText=await evaluate(`${query('[data-builder-text]')}.value`);assert.match(updatedText,/\{title: Feedback 023 canoniek bijgewerkt\}/);assert.match(updatedText,/\{tempo: 108\}/,'Tekstmodus volgt de gewijzigde metadata.');await fill('[data-builder-text]',updatedText+'\n# Een nieuwe tekstbewerking behoudt de metadata.');await click(UI.cards);assert.deepEqual(await cards(),[['Dm'],['A7'],['F7'],['C']],'Een herstelde tekstfout verliest geen gemaakte maatvolgorde.');assert.equal(await evaluate(`${query(field('chord-builder','bpm'))}.value`),'108');
    assert.equal(await evaluate("document.querySelectorAll('.builder-preview .paper,.builder-preview svg').length"),0,'Tekst- en kaartwijzigingen graveren geen verborgen preview.');await click('.builder-live-preview > summary');await until("document.querySelectorAll('.builder-preview .music-bar').length===4",'zichtbaar voorbeeld van vier maten');
    const readPreviewFit=()=>evaluate(`(()=>{const n=document.querySelector('.builder-preview'),paper=n.querySelector('.paper'),r=n.getBoundingClientRect(),p=paper.getBoundingClientRect();return {window:innerWidth,client:n.clientWidth,scroll:n.scrollWidth,scale:Number(paper.style.zoom||1),left:p.left-r.left,right:p.right-r.left,width:p.width};})()`);
    report.previewFits=[];
    for(const width of [1366,800,1366]){
      win.setContentSize(width,768);await until(`innerWidth===${width}`,'native vensterbreedte verwerkt');await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
      const initial=await readPreviewFit();let geometry=initial;
      // Native Windows resizing and newly appearing scrollbars can be one
      // compositor frame apart. Judge the settled result, preserving both.
      if(initial.scroll>initial.client+2){await wait(200);await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');geometry={...await readPreviewFit(),initial};}
      report.previewFits.push(geometry);
      assert.ok(geometry.client>0&&geometry.scale>0&&geometry.scale<=1,'Een zichtbaar voorbeeld heeft een bruikbare positieve schaal.');assert.ok(geometry.scroll<=geometry.client+2,'Het geopende voorbeeld heeft geen horizontale overflow.');assert.ok(geometry.right<=geometry.client+2&&geometry.left>=-2,'De hele papierbreedte past zichtbaar in het voorbeeld.');
    }
    assert.ok(report.previewFits.some(row=>row.scale<1),'Een smal venster schaalt het papier werkelijk terug.');
    await screenshot('02b-zichtbaar-passend-bouwvoorbeeld.png');await click('.builder-live-preview > summary');
    const before=await modalCount();await click('[data-builder-continue]');await until(`Boolean(${query('#workspace')})`,'canonieke muziekwerkruimte');assert.equal(await modalCount(),before,'De gemaakte draft wordt zonder save-vraag geopend.');assert.deepEqual((await renderedChords()).map(row=>row.symbol),['Dm','A7','F7','C']);
    canonicalProject=await save('save-project','canonieke-kaarten.guitarist');const saved=JSON.parse(await fs.readFile(canonicalProject,'utf8'));assert.equal(saved.score.measures.length,4);assert.deepEqual(saved.score.parts.find(part=>part.id===saved.partId).chords.map(row=>[row.beat,row.symbol]),[[0,'Dm'],[4,'A7'],[8,'F7'],[12,'C']]);assert.equal(saved.score.tempo,108);assert.equal(saved.score.title,'Feedback 023 canoniek bijgewerkt');
  });
  await step('De bouwer bewaart zijn eigen muziek en beschermt wijzigingen bij verlaten',async()=>{
    const previousHash=hash(await fs.readFile(canonicalProject));await action('view:music');await action('own');await fill(field('chord-builder','title'),'Bewaarde bouwdraft');
    const first=await saveBuilder('bewaarde-bouwdraft.guitarist'),firstBytes=await fs.readFile(first),saved=JSON.parse(firstBytes);assert.equal(saved.score.title,'Bewaarde bouwdraft');assert.deepEqual(saved.score.parts.find(part=>part.id===saved.partId).chords.map(row=>row.symbol),['C','Am','F','G7']);assert.equal(hash(await fs.readFile(canonicalProject)),previousHash,'Ctrl+S in de bouwer schrijft niet de vorige werkruimte over.');
    await fill(UI.chord(0),'Dm');await action('builder-cancel');await until(`Boolean(${query('dialog[open] button[value="cancel"]')})`,'gewijzigde bouwdraft beschermen');await click('dialog[open] button[value="cancel"]');assert.deepEqual(await cards(),[['Dm'],['Am'],['F'],['G7']],'Verder werken behoudt de gemaakte invoer.');
    await action('builder-cancel');await until(`Boolean(${query('dialog[open] button[value="save"]')})`,'bewaaractie bij verlaten');await click('dialog[open] button[value="save"]');await until(`!${query('[data-form="chord-builder"]')}`,'bouwer na bewaren verlaten');const updatedBytes=await fs.readFile(first),updated=JSON.parse(updatedBytes.toString('utf8'));assert.equal(updated.score.parts.find(part=>part.id===updated.partId).chords[0].symbol,'Dm');assert.notEqual(hash(updatedBytes),hash(firstBytes),'De tweede opslag werkt de bewaarde bouwdraft bij.');assert.equal(hash(await fs.readFile(canonicalProject)),previousHash,'Het eerdere muziekstuk heeft een eigen opslagpad.');
    await action('own');await click(UI.text);await fill('[data-builder-text]','| C@kapot |');const forbidden=path.join(output,'ongeldig-schema-mag-niet.guitarist');tools.saving.push(forbidden);await key('s',2);assert.equal(tools.saving.length,1,'Een ongeldige draft opent geen bewaardialoog voor de oude score.');tools.saving.pop();assert.equal(await fs.access(forbidden).then(()=>true,()=>false),false);await action('builder-cancel');await until(`Boolean(${query('dialog[open] button[value="open"]')})`,'ongeldige tekst bewust verlaten');assert.equal(await evaluate(`Boolean(${query('dialog[open] button[value="save"]')})`),false,'Een ongeldige draft wordt niet als bewaarbare muziek aangeboden.');await click('dialog[open] button[value="open"]');await until(`!${query('[data-form="chord-builder"]')}`,'ongeldige draft verlaten');assert.equal(hash(await fs.readFile(canonicalProject)),previousHash);
    report.builderSave={first,second,protectedWorkspaceSha256:previousHash};
  });
  await step('Akkoordkaarten behouden kwart- en gepuntueerde duren bij slepen tussen maten',async()=>{
    await action('view:music');await action('own');await until(`Boolean(${query('[data-form="chord-builder"]')})`,'schone bouwer');await click(UI.text);
    await fill('[data-builder-text]','{title: Exacte duurkaarten}\n{time: 4/4}\n| G7@1 Ab#5@3/2 Ab#5@3/2 |\n| C@4 |');await click(UI.cards);assert.deepEqual(await cards(),[['G7','Ab#5','Ab#5'],['C']]);
    const control=UI.duration(0,0);await fill(control,'half');assert.equal(await evaluate(`${query('[data-builder-continue]')}.disabled`),true,'Te lange maat wordt zichtbaar ongeldig.');await fill(control,'quarter');assert.equal(await evaluate(`${query('[data-builder-continue]')}.disabled`),false,'De oorspronkelijke exacte duur herstelt de maat.');
    await nativeDrag(UI.chordHandle(0,2),UI.chord(1,0),{kind:'chord',edge:'before'});assert.deepEqual(await cards(),[['G7','Ab#5'],['Ab#5','C']]);assert.equal(await evaluate(`${query('[data-builder-continue]')}.disabled`),true,'Slepen tussen maten wijzigt geen geschreven duren om de maat stiekem te vullen.');
    await click(UI.text);const moved=await evaluate(`${query('[data-builder-text]')}.value`);assert.match(moved,/G7@1\s+Ab#5@3\/2/);assert.match(moved,/Ab#5@3\/2\s+C@4/);await click(UI.cards);
    await nativeDrag(UI.chordHandle(1,0),UI.chord(0,1),{kind:'chord',edge:'after'});assert.deepEqual(await cards(),[['G7','Ab#5','Ab#5'],['C']]);assert.equal(await evaluate(`${query('[data-builder-continue]')}.disabled`),false);await screenshot('03-getimede-akkoordkaarten.png');
    const before=await modalCount();await click('[data-builder-continue]');await until(`Boolean(${query('#workspace')})`,'getimede partij');assert.equal(await modalCount(),before);const filename=await save('save-project','exacte-duurkaarten.guitarist'),saved=JSON.parse(await fs.readFile(filename,'utf8')),part=saved.score.parts.find(row=>row.id===saved.partId);
    assert.deepEqual(part.chords.map(row=>[row.beat,row.duration,row.symbol]),[[0,1,'G7'],[1,1.5,'Ab#5'],[2.5,1.5,'Ab#5'],[4,4,'C']],'Werkelijke score bewaart alle geschreven akkoordduren.');
    // Open the previously saved four-bar schema, keeping the next selection
    // case independent of this duration fixture.
    await action('view:music');tools.opening.push(canonicalProject);await action('open-project');await until(`Boolean(${query('#workspace')})`,'canonieke partij opnieuw geopend');
  });
  await step('Een bestaande onbewaarde partij blijft beschermd zonder dubbele bewaarvraag',async()=>{
    await fill(field('edit-settings','family'),'power');await action('view:music');const before=await modalCount();await action('own');
    await until(`Boolean(${query('dialog[open] button[value="cancel"]')})`,'bestaande onbewaarde muziek beschermen');await click('dialog[open] button[value="cancel"]');assert.equal(await modalCount(),before+1);assert.equal(await evaluate(`Boolean(${query('[data-form="chord-builder"]')})`),false,'Annuleren opent geen vervangende draft.');
    await action('own');await until(`Boolean(${query('dialog[open] button[value="open"]')})`,'vervangen expliciet aanbieden');await click('dialog[open] button[value="open"]');await until(`Boolean(${query('[data-form="chord-builder"]')})`,'nieuwe draft');const beforeCommit=await modalCount();await click('[data-builder-continue]');await until(`Boolean(${query('#workspace')})`,'nieuwe C–Am–F–G7 partij');assert.equal(await modalCount(),beforeCommit,'De bevestigde vervanging vraagt niet nogmaals om de eigen draft te bewaren.');assert.deepEqual((await renderedChords()).map(row=>row.symbol),['C','Am','F','G7']);
  });
  await step('Lokale omkeringen behouden selectie en veranderen geen niet-geselecteerde akkoorden',async()=>{
    await fill(field('edit-settings','family'),'power');await action('ribbon:chords');await click('#sheet [data-chord-beat="0"]');await click('#sheet [data-chord-beat="4"]',8);assert.deepEqual(await selectedBeats(),[0,4]);
    const before=await notes(),untouched=before.filter(row=>row.beat>=8);await click(field('chord-settings','inversions'));assert.deepEqual((await notes()).filter(row=>row.beat>=8),untouched,'F en G7 blijven exact hetzelfde in de TAB.');
    await click(UI.global);assert.deepEqual(await selectedBeats(),[0,4],'Algemene voorkeur tonen wist geen akkoorden.');await click(UI.selection);assert.deepEqual(await selectedBeats(),[0,4]);assert.equal(await evaluate(`${query(field('chord-settings','inversions'))}.checked`),true);assert.equal(await evaluate(`${query(field('chord-settings','family'))}.value`),'inherit');
    preferenceProject=await save('save-project','lokale-power-omkeringen.guitarist');const saved=JSON.parse(await fs.readFile(preferenceProject,'utf8'));assert.equal(saved.settings.family,'power');for(const beat of [0,4])assert.ok(saved.settings.harmonyOverrides.some(row=>row.startBeat===beat&&row.inversions===true&&!Object.hasOwn(row,'family')),'Lokale omkering behoudt de algemene powerfamilie.');await screenshot('03-rustige-selectie-en-omkeringen.png');
    report.selection={selectedBeats:await selectedBeats(),before,after:await notes(),settings:saved.settings};
    await action('undo');assert.deepEqual(await notes(),before,'Ongedaan herstelt de werkelijke grepen.');await action('redo');assert.deepEqual((await notes()).filter(row=>row.beat>=8),untouched);
  });
  await step('Shell en halspositie tonen de werkelijk gespeelde compacte grepen',async()=>{
    await click(UI.global);const before=await notes();await fill(field('edit-settings','family'),'shell');await fill(field('edit-settings','neckPosition'),'8');const after=await notes(),open=[64,59,55,50,45,40],expected=[[0,4],[0,9],[5,9],[5,7,11]];
    assert.notDeepEqual(after,before,'Shellvoorkeur verandert het werkelijk gespeelde resultaat.');
    for(let index=0;index<4;index++){const grip=after.filter(row=>row.beat===index*4),classes=[...new Set(grip.map(row=>(open[row.string-1]+row.fret)%12))].sort((a,b)=>a-b);assert.deepEqual(classes,expected[index],`Akkoord ${index+1} bevat de gevraagde shelltonen.`);assert.ok(grip.length>=2&&grip.length<=3);}
    const fretted=after.map(row=>row.fret).filter(fret=>fret>0);assert.ok(fretted.some(fret=>fret>=7),'Het halsgebied rond fret 8 is zichtbaar in de TAB.');
    const diagrams=await evaluate(`Array.from(document.querySelectorAll('#selected-grip [data-grip-beat]')).map(row=>({beat:Number(row.dataset.gripBeat),frets:Array.from(row.querySelectorAll('[data-fret-string]')).map(dot=>({string:Number(dot.dataset.fretString),fret:Number(dot.dataset.fret)})),open:Array.from(row.querySelectorAll('[data-open-string]')).map(dot=>Number(dot.dataset.openString))}))`);
    assert.equal(diagrams.length,4,'De vier gekozen grepen staan direct in beeld.');
    for(const diagram of diagrams){const visible=[...diagram.frets,...diagram.open.map(string=>({string,fret:0}))].sort((a,b)=>a.string-b.string||a.fret-b.fret),actual=after.filter(row=>row.beat===diagram.beat).map(row=>({string:row.string,fret:row.fret})).sort((a,b)=>a.string-b.string||a.fret-b.fret);assert.deepEqual(visible,actual,'Elk halsdiagram toont exact de klinkende TAB.');}
    report.shell={before,after,diagrams,projectState:await evaluate(`${query('#project-state')}.textContent`),controls:await evaluate(`Array.from(document.querySelectorAll('[data-form="edit-settings"] [name]')).map(n=>({name:n.name,value:n.type==='checkbox'?n.checked:n.value,initial:n.type==='checkbox'?n.defaultChecked:n.options?(Array.from(n.options).find(o=>o.defaultSelected)?.value??n.options[0]?.value):n.defaultValue}))`)};
    assert.doesNotMatch(report.shell.projectState,/onvoltooide invoer/i,'Geldige greepkeuzes laten geen spookconcept achter.');
    await screenshot('04-werkelijke-shellgrepen.png');
  });
  await step('De vaste werkruimte en export behouden de werkelijk getoonde muziek',async()=>{
    const geometry=await evaluate(`(()=>{const rect=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};};return {width:innerWidth,height:innerHeight,scrollHeight:document.documentElement.scrollHeight,sheet:rect(document.querySelector('#paper-view')),controls:['.workspace-header','#transport-play','#transport-stop'].map(selector=>({selector,...rect(document.querySelector(selector))}))};})()`);
    assert.ok(geometry.scrollHeight<=geometry.height+2,'Geen buitenste scrolbalk in de werkruimte.');assert.ok(geometry.sheet.height>=geometry.height*.50,'De muziek houdt de meeste verticale werkruimte.');for(const item of geometry.controls)assert.ok(item.width>0&&item.height>0&&item.x>=0&&item.y>=0&&item.right<=geometry.width+1&&item.bottom<=geometry.height+1,`${item.selector} blijft volledig bereikbaar.`);report.workspaceGeometry=geometry;
    await action('inspector:export');const pdf=await save('export-pdf','feedback-023.pdf');report.pdf=await pdfContent(app,pdf);assert.ok(report.pdf.pages.length>0);const printed=report.pdf.pages.join(' ').replace(/\s+/g,'');for(const symbol of ['C','Am','F','G7'])assert.ok(printed.includes(symbol),`${symbol} staat in de PDF.`);
    const midi=await save('export-midi','feedback-023.mid'),bytes=await fs.readFile(midi);report.midi=midiContent(bytes);const open=[64,59,55,50,45,40],expected=(await notes()).map(row=>({beat:row.beat,duration:row.duration,midi:open[row.string-1]+row.fret})).sort((a,b)=>a.beat-b.beat||a.midi-b.midi||a.duration-b.duration);assert.deepEqual(report.midi.notes,expected,'De onafhankelijke MIDI-uitlezing klinkt exact als de getoonde TAB.');assert.equal(report.midi.beats,16);await screenshot('04-export-en-vaste-werkruimte.png');
  });
  await step('Ribbontabs behouden selectie en één maat speelt op 60 BPM werkelijk twee rondes',async()=>{
    assert.deepEqual(await selectedBeats(),[0,4]);await evaluate(`(()=>{window.__feedback023Workspace=document.querySelector('#workspace');window.__feedback023RibbonMoves=[];window.__feedback023RibbonMouse=event=>{const button=event.target.closest?.('.ribbon-tools button');window.__feedback023RibbonMoves.push({action:button?.dataset.action??null,trusted:event.isTrusted,x:event.clientX,y:event.clientY});};document.addEventListener('mousemove',window.__feedback023RibbonMouse,true);})()`);await action('ribbon:chords');
    report.ribbonHits=[];
    const checkIcons=async tab=>{
      const icons=await evaluate(`Array.from(document.querySelectorAll('.ribbon-tools button.icon-button')).map(n=>{const r=n.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2),hit=document.elementFromPoint(x,y);return {action:n.dataset.action,disabled:n.disabled,svg:n.querySelectorAll('svg.ui-icon').length,shapes:n.querySelectorAll('svg.ui-icon > *').length,text:n.textContent.trim(),name:n.getAttribute('aria-label'),title:n.title,client:n.clientWidth,scroll:n.scrollWidth,left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,x,y,hit:hit?.closest('button')?.dataset.action??null};})`);
      assert.ok(icons.length>=8,'De actieve gereedschapsbalk bevat zijn pictogrammen.');
      for(const [index,icon]of icons.entries()){
        assert.equal(icon.svg,1,`${tab}/${icon.action} behoudt zijn SVG na selectie en render.`);assert.ok(icon.shapes>0);assert.equal(icon.text,'',`${tab}/${icon.action} krijgt geen overlappende tekst in zijn pictogramvak.`);assert.ok(icon.name&&icon.title,'Pictogrammen behouden een toegankelijke naam en tooltip.');assert.ok(icon.scroll<=icon.client+2,`${icon.action} heeft geen uitlopende inhoud.`);assert.equal(icon.hit,icon.action,`${icon.action} bezit zijn eigen middelpunt.`);assert.ok(icon.width>=30&&icon.width<=40&&icon.height>=30&&icon.height<=40,'Pictogramknoppen blijven compacte afzonderlijke vakken.');
        if(index){const previous=icons[index-1];if(Math.abs(previous.top-icon.top)<2)assert.ok(previous.right<=icon.left+1,`${previous.action} en ${icon.action} overlappen elkaar niet.`);}
        if(!icon.disabled){const count=await evaluate('window.__feedback023RibbonMoves.length');await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',x:icon.x,y:icon.y});await until(`window.__feedback023RibbonMoves.length>${count}`,'native muisbeweging door Chromium ontvangen');const actual=await evaluate('window.__feedback023RibbonMoves.at(-1)');assert.equal(actual.trusted,true,'De hitcontrole gebruikt een echte invoergebeurtenis.');assert.equal(actual.action,icon.action,`Native middelpunt hoort bij ${icon.action}.`);icon.native=actual;}
      }
      report.ribbonHits.push({tab,icons});
    };
    const checkTab=async expected=>{
      const tabs=await evaluate(`Array.from(document.querySelectorAll('.ribbon-tab')).map(n=>({id:n.id,selected:n.getAttribute('aria-selected'),tabIndex:n.tabIndex,focused:n===document.activeElement}))`);assert.equal(tabs.filter(n=>n.selected==='true').length,1);assert.equal(tabs.find(n=>n.selected==='true').id,`tab-${expected}`);assert.deepEqual(tabs.filter(n=>n.tabIndex===0).map(n=>n.id),[`tab-${expected}`],'De ribbon is één tabstop met de actieve tab bereikbaar.');assert.ok(tabs.filter(n=>n.id!==`tab-${expected}`).every(n=>n.tabIndex===-1));assert.equal(tabs.find(n=>n.id===`tab-${expected}`).focused,true);assert.deepEqual(await selectedBeats(),[0,4],'Een ander gereedschap wist de gekozen akkoorden niet.');assert.equal(await evaluate('document.querySelector("#workspace")===window.__feedback023Workspace'),true,'De vaste muziekwerkruimte blijft hetzelfde element.');
      await checkIcons(expected);
    };
    await checkTab('chords');for(const [pressed,tab]of [['ArrowRight','practice'],['ArrowRight','layout'],['ArrowRight','notes'],['ArrowLeft','layout'],['Home','notes'],['End','layout'],['ArrowLeft','practice'],['ArrowLeft','chords']]){await key(pressed);await checkTab(tab);}
    await action('ribbon:notes');await action('selection-mode:auto');assert.equal(await evaluate(`${query('#tool-panel')}.dataset.context`),'measure','Het eerste Noten-icoon blijft bij noten en maatinhoud.');assert.equal(await evaluate(`Boolean(${query('.guitar-properties')})`),false);assert.equal(await evaluate(`${query('#tab-notes')}.getAttribute('aria-selected')`),'true');assert.deepEqual(await selectedBeats(),[0,4]);
    await click('#sheet .music-bar[data-measure="1"] [data-select-measure]');await click('#sheet .music-bar[data-measure="2"] [data-select-measure]',8);assert.deepEqual(await selectedBeats(),[0,4]);await checkIcons('notes-after-two-measures');
    const editMeasures='.ribbon-tools [data-action="sheet-dialog:measures"]';assert.match(await evaluate(`${query(editMeasures)}.getAttribute('aria-label')`),/1[–-]2/);await click(editMeasures);await until(`${query('#sheet-dialog[open]')}?.dataset.sheetWindow==='measures'`,'geselecteerde maten via het Noten-pictogram geopend');assert.equal(await evaluate(`${query('#sheet-dialog [data-form="measure-markup"] [name="first"]')}.value`),'1');assert.equal(await evaluate(`${query('#sheet-dialog [data-form="measure-markup"] [name="last"]')}.value`),'2');await screenshot('05b-noten-pictogram-opent-maten-1-2.png');await click('#sheet-dialog [data-action="sheet-dialog-close"]');await until(`!${query('#sheet-dialog[open]')}`,'maateditor gesloten');await checkIcons('notes-after-dialog');
    await action('ribbon:practice');await click('#sheet .music-bar[data-measure="2"] [data-select-measure]');assert.equal(await evaluate(`${query(field('practice','firstMeasure'))}.value`),'2');assert.equal(await evaluate(`${query(field('practice','lastMeasure'))}.value`),'2');await fill('[name="transportBpm"]','60','Enter');await fill('.transport-bar [name="selectionLoops"]','2','Enter');assert.equal(await evaluate(`${query(field('practice','bpm'))}.value`),'60');assert.equal(await evaluate(`${query(field('practice','loops'))}.value`),'2');assert.equal(await evaluate(`${query(field('practice','listen'))}.checked`),false,'Deze proef schakelt geen microfoon in.');
    // The real PracticeSession calls onTick; this observer records only its
    // public DOM output. No mock clock or invented playback frame is injected.
    await evaluate(`(()=>{window.__feedback023Playback={frames:[],mediaRequests:0};const read=()=>{const text=document.querySelector('#transport-position')?.textContent??'',match=/^Maat (\\d+) · tel ([\\d.]+) · ronde (\\d+)$/.exec(text);if(match&&window.__feedback023Playback.frames.at(-1)?.text!==text)window.__feedback023Playback.frames.push({text,measure:Number(match[1]),pulse:Number(match[2]),loop:Number(match[3]),at:performance.now(),highlight:Array.from(document.querySelectorAll('#sheet .music-bar[data-playing]')).map(n=>Number(n.dataset.measure))});};window.__feedback023PlaybackObserver=new MutationObserver(read);window.__feedback023PlaybackObserver.observe(document.body,{childList:true,subtree:true,characterData:true});window.__feedback023OriginalMedia=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=(...args)=>{window.__feedback023Playback.mediaRequests++;return window.__feedback023OriginalMedia(...args);};})()`);
    try {
      await click('#transport-play');await until(`${query('#transport-stop')}?.disabled===false`,'echte afspeelsessie gestart');await until('window.__feedback023Playback.frames.some(frame=>frame.loop===2)','tweede echte oefenronde',18000);await screenshot('05a-maat-2-tijdens-ronde-2.png');await until(`${query('#notice')}?.textContent==='Oefening afgerond.'`,'beide oefenrondes afgerond',18000);
      report.playback=await evaluate('({...window.__feedback023Playback,completedAt:performance.now()})');const frames=report.playback.frames;assert.deepEqual(frames.map(({measure,pulse,loop})=>({measure,pulse,loop})),[1,2].flatMap(loop=>[1,2,3,4].map(pulse=>({measure:2,pulse,loop}))),'Alleen maat 2 wordt met vier tellen tweemaal afgespeeld.');assert.ok(frames.every(frame=>frame.highlight.length===1&&frame.highlight[0]===2),'Het echte spelende maatlicht volgt dezelfde route.');assert.equal(report.playback.mediaRequests,0);const roundMs=frames[4].at-frames[0].at;assert.ok(roundMs>=3400&&roundMs<=4600,`Vier tellen op 60 BPM duren ongeveer vier seconden (${roundMs}ms).`);const elapsed=report.playback.completedAt-frames[0].at;assert.ok(elapsed>=7400&&elapsed<=9200,`Twee rondes duren ongeveer acht seconden (${elapsed}ms).`);report.playback.interpretation='Werkelijke PracticeSession DOM-callbacks met elektronische begeleiding; geen fysieke microfoon- of gitaarbeoordeling.';await screenshot('05-een-maat-twee-rondes-60bpm.png');
    }finally{await evaluate('window.__feedback023PlaybackObserver?.disconnect();if(window.__feedback023OriginalMedia)navigator.mediaDevices.getUserMedia=window.__feedback023OriginalMedia').catch(()=>{});if(await evaluate(`${query('#transport-stop')}?.disabled===false`))await click('#transport-stop');}
  });
  report.fixtures={canonicalProject,preferenceProject};
}

module.exports={runFeedback023,UI,midiContent};
if(require.main===module&&!process.versions.electron) {
  const child=spawn(require('electron'),[path.resolve(__dirname,'..'),'--self-test','--accept-feedback-023',...process.argv.slice(2)],{stdio:'inherit',windowsHide:true});
  const timer=setTimeout(()=>{console.error('De gerichte feedbackregressie nam te veel tijd in beslag.');child.kill();},240000);
  child.once('error',error=>{clearTimeout(timer);console.error(error);process.exitCode=1;});
  child.once('exit',async(code,signal)=>{
    clearTimeout(timer);process.exitCode=code??1;
    const output=process.argv.find(value=>value.startsWith('--smoke-out='))?.slice('--smoke-out='.length);
    if(output)try{await fs.writeFile(path.join(path.resolve(output),'process-exit.json'),JSON.stringify({exitCode:code,signal,finished:new Date().toISOString(),runner:process.execPath,child:require('electron')},null,2));}catch(error){console.error(error);process.exitCode=1;}
  });
}
