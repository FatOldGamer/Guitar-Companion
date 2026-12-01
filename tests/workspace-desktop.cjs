'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');

const wait = milliseconds => new Promise(resolve => setTimeout(resolve,milliseconds));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const query = selector => `document.querySelector(${JSON.stringify(selector)})`;

async function readPrintedPdf(app, filename) {
  const load = app.isPackaged ? createRequire(path.join(process.resourcesPath,'pdf-runtime','package.json')) : require;
  const { getDocument } = await import(pathToFileURL(load.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href);
  const source = new Uint8Array(await fs.readFile(filename));
  const details = { bytes:source.byteLength,sha256:hash(source) };
  const task = getDocument({data:source,disableFontFace:true,useSystemFonts:false,stopAtErrors:true,verbosity:0});
  try {
    const pdf = await task.promise;
    const pages = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      pages.push((await page.getTextContent()).items.flatMap(item=>typeof item.str==='string'?[item.str]:[]));
    }
    return {...details,pages};
  } finally { await task.destroy(); }
}

async function runWorkspaceAcceptance({win,app,dialog}) {
  win.setTitle('Guitarist Companion · Werkruimtetest');
  const configured = process.argv.find(value=>value.startsWith('--smoke-out='))?.slice('--smoke-out='.length);
  const output = configured ? path.resolve(configured) : await fs.mkdtemp(path.join(os.tmpdir(),'guitarist-workspace-'));
  await fs.mkdir(output,{recursive:true});
  const report = {
    status:'running',version:app.getVersion(),packaged:app.isPackaged,executable:process.execPath,
    profile:app.getPath('userData'),started:new Date().toISOString(),cases:[],errors:[],clicks:[],exports:[],requests:[],
  };
  const record = () => fs.writeFile(path.join(output,'workspace-report.json'),JSON.stringify(report,null,2));
  const evaluate = source => win.webContents.executeJavaScript(source,true);
  const opening = [], saving = [];
  const originalOpen = dialog.showOpenDialog, originalSave = dialog.showSaveDialog, originalFetch = globalThis.fetch;
  dialog.showOpenDialog = async()=>{
    const filename = opening.shift();
    return filename ? {canceled:false,filePaths:[filename]} : {canceled:true,filePaths:[]};
  };
  dialog.showSaveDialog = async(_window,configuration)=>{
    const filename = saving.shift();
    if (!filename) return {canceled:true};
    assert.equal(path.extname(filename).slice(1),configuration.filters[0].extensions[0]);
    return {canceled:false,filePath:filename};
  };
  globalThis.fetch = async input=>{
    report.requests.push(String(input));
    throw new Error('Deze lokale werkruimteproef gebruikt geen internetbronnen.');
  };
  const consoleListener = event=>{if(event.level==='error'||event.level===3)report.errors.push(event.message);};
  win.webContents.on('console-message',consoleListener);

  async function until(expression,description,timeout=20000) {
    const expires = Date.now()+timeout;
    do {
      const value = await evaluate(expression);
      if (value) return value;
      await wait(80);
    } while (Date.now()<expires);
    const notice = await evaluate(`${query('#notice')}?.textContent || ''`);
    throw new Error(`${description} niet bereikt. ${notice}`);
  }
  const shown = selector=>until(`(() => {const node=${query(selector)};return node&&!node.hidden&&node.getBoundingClientRect().width>0&&node.getBoundingClientRect().height>0;})()`,`${selector} zichtbaar`);
  const text = (selector,value)=>until(`${query(selector)}?.textContent.includes(${JSON.stringify(value)})`,`${selector} toont ${value}`);
  async function click(selector,modifiers=0) {
    const point = await evaluate(`(() => {
      const node=${query(selector)};
      if(!node||node.disabled||node.closest('[hidden]'))return null;
      node.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
      const rect=node.getBoundingClientRect(),x=Math.round(rect.x+rect.width/2),y=Math.round(rect.y+rect.height/2);
      return node.contains(document.elementFromPoint(x,y))?{x,y}:null;
    })()`);
    if(!point)report.blockedControl=await evaluate(`(() => {const node=${query(selector)};if(!node)return {selector:${JSON.stringify(selector)},missing:true};const rect=node.getBoundingClientRect(),hit=document.elementFromPoint(Math.round(rect.x+rect.width/2),Math.round(rect.y+rect.height/2));return {selector:${JSON.stringify(selector)},disabled:node.disabled,hidden:!!node.closest('[hidden]'),markup:node.outerHTML.slice(0,1200),hit:hit?.outerHTML.slice(0,500)};})()`);
    assert.ok(point,`${selector} is zichtbaar en bedienbaar.`);
    const debuggerApi = win.webContents.debugger;
    await debuggerApi.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',modifiers,...point});
    await debuggerApi.sendCommand('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,modifiers,...point});
    await debuggerApi.sendCommand('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,modifiers,...point});
    report.clicks.push(selector);
  }
  const action = async name=>{
    if(name==='inspector:measure'&&!await evaluate(`Boolean(${query('[data-action="inspector:measure"]')})`))await click('[data-action="ribbon:notes"]');
    if(name==='inspector:measure'){
      const proof=await evaluate(`(()=>{const button=${query('.ribbon-tools [data-action="sheet-dialog:measures"]')};return {svg:!!button?.querySelector('svg'),text:button?.textContent.trim(),width:button?.clientWidth,scrollWidth:button?.scrollWidth,label:button?.getAttribute('aria-label')};})()`);
      assert.equal(proof.svg,true,'Het dynamische maatlabel behoudt het ribbonicoon.');assert.ok(proof.scrollWidth<=proof.width+1,'Het ribbonicoon heeft geen uitlopende maattekst die het buurgereedschap bedekt.');
      (report.ribbonMeasureIconProof??=[]).push(proof);
    }
    await click(`[data-action=${JSON.stringify(name)}]`);
    if(['view:music','back-source'].includes(name)&&!await evaluate(`Boolean(${query('#search-title')})`)&&await evaluate(`Boolean(${query('[data-action="home:search"]')})`))await click('[data-action="home:search"]');
  };
  async function keyboard(key,modifiers=0) {
    const debuggerApi = win.webContents.debugger;
    const code=key.length===1?`Key${key.toUpperCase()}`:key;
    const windowsVirtualKeyCode={Tab:9,Enter:13,Escape:27}[key]??(key.length===1?key.toUpperCase().charCodeAt(0):undefined);
    for(const type of ['rawKeyDown','keyUp'])await debuggerApi.sendCommand('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode,modifiers});
  }
  async function fill(selector,value,{commit='change'}={}) {
    const scope=selector.includes('chord-settings')?'selection':selector.includes('edit-settings')?'global':null;
    if(scope&&!await evaluate(`Boolean(${query(selector)})`)){await action('ribbon:chords');await action('guitar-scope:'+scope);}
    for(let depth=0;depth<8;depth++){
      const closed=await evaluate(`(()=>{let node=${query(selector)},closed;while(node){if(node.tagName==='DETAILS'&&!node.open)closed=node;node=node.parentElement;}if(!closed)return false;closed.setAttribute('data-control-proof-open','');return true;})()`);
      if(!closed)break;
      await click('[data-control-proof-open] > summary');await evaluate("document.querySelector('[data-control-proof-open]')?.removeAttribute('data-control-proof-open')");
    }
    await shown(selector);
    const kind = await evaluate(`${query(selector)}.tagName`);
    if (kind === 'SELECT') {
      assert.equal(await evaluate(`(() => {const node=${query(selector)};node.value=${JSON.stringify(String(value))};if(node.value!==${JSON.stringify(String(value))})return false;node.dispatchEvent(new Event('input',{bubbles:true}));node.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`),true,selector);
    } else {
      await click(selector);
      await keyboard('a',2);
      await win.webContents.debugger.sendCommand('Input.insertText',{text:String(value)});
      if (commit==='Tab'||commit==='Enter') await keyboard(commit);
      else if (commit==='change') await evaluate(`${query(selector)}.dispatchEvent(new Event('change',{bubbles:true}))`);
    }
  }
  async function screenshot(name) {
    const image = await win.webContents.capturePage({stayHidden:true,stayAwake:true});
    assert.equal(image.isEmpty(),false);
    await fs.writeFile(path.join(output,name),image.toPNG());
  }
  async function step(name,work) {
    const started = Date.now();
    try {await work();report.cases.push({name,status:'passed',ms:Date.now()-started});}
    catch(error){report.cases.push({name,status:'failed',error:error.stack??String(error)});throw error;}
    finally {await record();}
  }
  async function save(name,filename) {
    const absolute = path.join(output,filename);
    saving.push(absolute);
    if(name.startsWith('export-')&&!await evaluate(`Boolean(${query(`[data-action=${JSON.stringify(name)}]`)})`))await action('inspector:export');
    await action(name);
    await until(`${query('#notice')}?.textContent.includes(${JSON.stringify(filename)})`,`${filename} opgeslagen`);
    assert.equal(saving.length,0);
    const bytes = await fs.readFile(absolute);
    assert.ok(bytes.byteLength>30);
    report.exports.push({name:filename,bytes:bytes.byteLength,sha256:hash(bytes)});
    return absolute;
  }
  async function identity({remember=false}={}) {
    const value = await evaluate(`(() => {
      const workspace=document.querySelector('#workspace'),sheet=document.querySelector('#music-sheet');
      ${remember?'window.__qaWorkspace=workspace;window.__qaMusicSheet=sheet;':''}
      return {workspace:!!workspace,sheet:!!sheet,workspaceSame:workspace===window.__qaWorkspace,sheetSame:sheet===window.__qaMusicSheet};
    })()`);
    assert.deepEqual(value,{workspace:true,sheet:true,workspaceSame:true,sheetSame:true},'De muziekwerkruimte en het blad blijven dezelfde DOM-elementen.');
  }
  const notes = () => evaluate(`Array.from(document.querySelectorAll('#music-sheet .engraving.tab svg')).flatMap(svg=>JSON.parse(svg.dataset.rhythmicPositions).flatMap(event=>event.notes.map(([string,fret])=>({beat:event.beat,duration:event.duration,string,fret}))))`);
  const renderedChords = () => evaluate("[...document.querySelectorAll('#music-sheet [data-chord-beat]')].map(node=>[Number(node.dataset.chordBeat),node.textContent])");
  const scope = () => evaluate(`${query('.ribbon-selection')}?.textContent.trim()`);
  const mode = name=>action('ribbon:'+({edit:'chords',practice:'practice',layout:'layout',notes:'notes'}[name]??name));

  try {
    win.setContentSize(1366,768);
    win.webContents.setBackgroundThrottling(false);
    win.webContents.debugger.attach('1.3');
    await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    await until(`Boolean(${query('[data-action="own"]')})`,'startscherm met zelf muziek maken');
    await evaluate('document.fonts.ready.then(()=>true)');
    const tools = {win,app,output,report,evaluate,until,shown,text,click,action,keyboard,fill,screenshot,step,save,identity,notes,renderedChords,scope,mode,opening};
    await exerciseWorkspace(tools);
    assert.deepEqual(report.errors,[],'Geen JavaScriptfouten in de werkruimte.');
    assert.deepEqual(report.requests,[],'Eigen muziek en lokale uitvoer werken zonder netwerkverzoek.');
    report.status='passed';
  } catch(error) {
    report.status='failed';
    report.failure=error.stack??String(error);
    await screenshot('failure.png').catch(()=>{});
    report.lastMarkup=await evaluate("document.querySelector('#app')?.innerText.slice(0,12000)").catch(()=>null);
    console.error(error);
  } finally {
    report.finished=new Date().toISOString();
    if(win.webContents.debugger.isAttached())win.webContents.debugger.detach();
    win.webContents.removeListener('console-message',consoleListener);
    dialog.showOpenDialog=originalOpen;
    dialog.showSaveDialog=originalSave;
    globalThis.fetch=originalFetch;
    await record();
    console.log(`${report.status} ${output}`);
  }
  return report.status==='passed'?0:1;
}

async function exerciseWorkspace(tools) {
  // The user flows below use the same controls as the visible application.
  const {win,app,output,report,evaluate,until,shown,text,click,action,keyboard,fill,screenshot,step,save,identity,notes,renderedChords,scope,mode,opening} = tools;
  report.contract = 'workspace-0.2.0';
  const field = (form,name)=>`[data-form=${JSON.stringify(form)}] [name=${JSON.stringify(name)}]`;
  const builderCell = index=>`[data-form="chord-builder"] [data-builder-measure="${index}"] [data-builder-chord="0"]`;
  const bar = number=>`#music-sheet .music-bar[data-measure="${number}"]`;
  const barButton = number=>`${bar(number)} [data-select-measure]`;
  const builderTitle = 'Vier akkoorden uit de werkruimte';
  const chordNames = ['C','Am','F','G7'];
  async function enterField(form,name,value,commit='Tab') {
    await fill(field(form,name),value,{commit});
  }
  async function visibleControls() {
    const geometry = await evaluate(`(() => {
      const rect=node=>{const r=node.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
      const selectors=['.workspace-header','.ribbon-selection','#transport-play','#transport-stop','.context-inspector'];
      return {height:innerHeight,width:innerWidth,scrollHeight:document.documentElement.scrollHeight,items:selectors.map(selector=>({selector,...rect(document.querySelector(selector))}))};
    })()`);
    assert.ok(geometry.scrollHeight<=geometry.height+2,'De werkruimte heeft geen buitenste verticale scrolbalk.');
    for(const item of geometry.items){
      assert.ok(item.width>0&&item.height>0,`${item.selector} zichtbaar`);
      assert.ok(item.left>=-1&&item.top>=-1&&item.right<=geometry.width+1&&item.bottom<=geometry.height+1,`${item.selector} blijft binnen het scherm van 1366 × 768.`);
    }
    return geometry;
  }
  async function selectedChordPreference() {
    return evaluate(`(() => {
      const form=document.querySelector('[data-form="chord-settings"]');
      const value=name=>{const node=form.elements[name];return node.type==='checkbox'?node.checked:node.value;};
      return {family:value('family'),inversions:value('inversions'),text:form.textContent};
    })()`);
  }
  async function setInversions() {
    const selector=field('chord-settings','inversions');
    const kind=await evaluate(`${query(selector)}.type`);
    if(kind==='checkbox'){
      if(!await evaluate(`${query(selector)}.checked`))await click(selector);
    }else await fill(selector,'true');
  }
  async function acceptOpen() {
    if(await evaluate(`Boolean(${query('dialog[open] button[value="discard"]')})`)) await click('dialog[open] button[value="discard"]');
    else if(await evaluate(`Boolean(${query('dialog[open] button[value="open"]')})`)) await click('dialog[open] button[value="open"]');
  }
  let firstNotes, preferenceProject;
  await step('Visueel vier maten bouwen, een onbekend akkoord herstellen en één partij direct openen',async()=>{
    await action('own');
    await until(`Boolean(${query('[data-form="chord-builder"]')})`,'visuele akkoordbouwer');
    await fill(field('chord-builder','title'),builderTitle,{commit:'Tab'});
    for(let index=0;index<4;index++)await fill(builderCell(index),index===2?'Flurble':chordNames[index],{commit:'Tab'});
    await until(`${query('[data-builder-measure="2"]')}?.hasAttribute('data-invalid')&&${query('[data-builder-error="2"]')}?.textContent.includes('Flurble')`,'Onbekend akkoord bij de juiste maat gemarkeerd');
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('[data-builder-chord]')).map(node=>node.value)`),['C','Am','Flurble','G7']);
    await screenshot('01-builder-foutbehoud.png');
    await fill(builderCell(2),'F',{commit:'Tab'});
    await click('.builder-live-preview > summary');
    await until(`document.querySelectorAll('.builder-preview .music-bar').length===4`,'vier maten in de bewust geopende voorvertoning');
    await click('[data-form="chord-builder"] button[type="submit"]');
    await until(`Boolean(${query('#workspace')})`,'de enige zekere partij direct in de werkruimte');
    assert.equal(await evaluate(`Boolean(${query('.part-list')})`),false,'Een enkele partij vraagt geen extra keuze.');
    assert.deepEqual((await renderedChords()).map(([,symbol])=>symbol),chordNames);
    await identity({remember:true});
    report.smallViewport=await visibleControls();
    firstNotes=await notes();
    assert.ok(firstNotes.length>0);
    await screenshot('02-vaste-werkruimte.png');
  });
  await step('Algemene powerchords en lokale omkeringen behouden hun zichtbare overerving',async()=>{
    await enterField('edit-settings','family','power');
    await until(`${query(field('edit-settings','family'))}?.value==='power'`,'algemene powerchords gekozen');
    await click(`${bar(2)} [data-chord-beat]`);
    await click(`${bar(3)} [data-chord-beat]`,8);
    await until(`${query('.ribbon-selection')}?.textContent.includes('2')`,'twee akkoorden als actieve selectie');
    const before=await selectedChordPreference();
    assert.equal(before.family,'inherit');
    await setInversions();
    await until(`(() => {const node=${query(field('chord-settings','inversions'))};return node&&(node.type==='checkbox'?node.checked:node.value==='true');})()`,'lokale omkering zichtbaar opgeslagen');
    await click(`${bar(1)} [data-chord-beat]`);
    await click(`${bar(2)} [data-chord-beat]`);
    await click(`${bar(3)} [data-chord-beat]`,8);
    const local=await selectedChordPreference();
    assert.equal(local.family,'inherit');
    assert.ok(local.inversions===true||local.inversions==='true');
    assert.match(local.text,/Powerchord/i,'Het lokale paneel noemt de effectieve algemene greepfamilie.');
    preferenceProject=await save('save-project','Werkruimte power en omkeringen.guitarist');
    const saved=JSON.parse(await fs.readFile(preferenceProject,'utf8'));
    assert.equal(saved.settings.family,'power');
    const edits=saved.settings.harmonyOverrides.filter(row=>[4,8].includes(row.startBeat));
    assert.equal(edits.length,2);
    assert.ok(edits.every(row=>row.inversions===true&&!Object.hasOwn(row,'family')),'De lokale omkering erft de algemene powerchordfamilie.');
    const sounding=await notes(),open=[64,59,55,50,45,40],roots=[0,9,5,7];
    for(const [index,root] of roots.entries()){
      const grip=sounding.filter(note=>note.beat===index*4);
      const classes=new Set(grip.map(note=>(open[note.string-1]+note.fret)%12));
      assert.ok(grip.length>=2&&grip.length<=3,'Elke effectieve powergreep bevat twee of drie gespeelde tonen.');
      assert.deepEqual([...classes].sort((a,b)=>a-b),[root,(root+7)%12].sort((a,b)=>a-b),'Lokale omkeringen voegen geen ongevraagde akkoordtonen toe.');
    }
    report.effectivePreference={selection:await scope(),settings:saved.settings};
    await identity();
    await screenshot('03-lokale-omkering.png');
  });
  await step('Het geselecteerde greepdiagram volgt algemene halspositie en capo zonder herselectie',async()=>{
    await click(`${bar(1)} [data-chord-beat]`);
    const checkGrip=async()=>{
      await until(`Boolean(${query('#selected-grip svg')})`,'werkelijk greepdiagram van het geselecteerde akkoord');
      const diagram=await evaluate(`(() => {const svg=${query('#selected-grip svg')},frets=Array(6).fill(null);for(const mark of svg.querySelectorAll('[data-open-string]'))frets[6-Number(mark.dataset.openString)]=0;for(const mark of svg.querySelectorAll('[data-fret-string]'))frets[6-Number(mark.dataset.fretString)]=Number(mark.dataset.fret);return frets;})()`);
      const frets=Array(6).fill(null);
      for(const note of (await notes()).filter(note=>note.beat===0))frets[6-note.string]=note.fret;
      assert.deepEqual(diagram,frets,'Het getoonde halsdiagram komt exact overeen met de huidige TAB.');
      return diagram;
    };
    const before=await checkGrip();
    await enterField('edit-settings','neckPosition','5');
    const neck=await checkGrip();
    const capo=field('edit-settings','capo');
    const summary=await evaluate(`(() => {const node=${query(capo)}.closest('details');return node&&!node.open;})()`);
    if(summary)await click('[data-form="edit-settings"] details > summary');
    await enterField('edit-settings','capo',2);
    const moved=await checkGrip();
    assert.equal(await evaluate(`${query(field('edit-settings','capo'))}.value`),'2','Capo is opgeslagen en het hierboven gecontroleerde diagram volgt de werkelijk gewijzigde TAB.');
    assert.equal(await evaluate(`${query(field('edit-settings','capo'))}.closest('details').open`),true,'De gebruikte sectie blijft na een greepwijziging open; de volgende invoer hoeft haar niet opnieuw te openen.');
    await enterField('edit-settings','capo',0);
    await enterField('edit-settings','neckPosition','auto');
    assert.deepEqual(await checkGrip(),before);
    report.gripChanges={before,neck,capo2:moved};
    await click(`${bar(2)} [data-chord-beat]`);
    await click(`${bar(3)} [data-chord-beat]`,8);
  });
  await step('Selectie, muziek en scroll blijven behouden bij wisselen van werkwijze',async()=>{
    const selected=await scope();
    assert.match(selected,/2–3/);
    const before=await renderedChords();
    for(const name of ['practice','layout','edit']){
      await mode(name);
      await identity();
      assert.equal(await scope(),selected);
      assert.deepEqual(await renderedChords(),before);
      await visibleControls();
    }
  });
  await step('Een vastgezette oefenlus blijft herkenbaar bij een nieuwe bewerkselectie',async()=>{
    await action('loop-lock');
    await action('clear-selection');
    await click(`${bar(1)} [data-chord-beat]`);
    await mode('practice');
    assert.equal(await evaluate(`${query(field('practice','firstMeasure'))}.value`),'2');
    assert.equal(await evaluate(`${query(field('practice','lastMeasure'))}.value`),'3');
    assert.match(await evaluate(`${query('.transport-range')}.textContent`),/Vastgezet/);
    await action('loop-lock');
    assert.equal(await evaluate(`${query(field('practice','firstMeasure'))}.value`),'1');
    assert.equal(await evaluate(`${query(field('practice','lastMeasure'))}.value`),'1');
    await mode('edit');
    await click(`${bar(2)} [data-chord-beat]`);
    await click(`${bar(3)} [data-chord-beat]`,8);
    await identity();
  });
  await step('Visueel een tempowissel en aanslagen binnen de selectie instellen',async()=>{
    await mode('practice');
    await until(`Boolean(${query('[data-form="practice"]')})`,'oefeninstellingen');
    assert.equal(await evaluate(`${query(field('practice','firstMeasure'))}.value`),'2');
    assert.equal(await evaluate(`${query(field('practice','lastMeasure'))}.value`),'3');
    await enterField('practice','bpm',240);
    await enterField('practice','loops',3);
    await action('tempo-add');
    await fill('[data-tempo-row="0"] [name="measure"]','3');
    await fill('[data-tempo-row="0"] [name="pointBpm"]','300');
    await click('[data-beat-offset="0.5"]');
    assert.equal(await evaluate(`${query('[data-beat-offset="0.5"]')}.getAttribute('aria-pressed')`),'true');
    await enterField('practice','mode','manual');
    await until(`${query(bar(3))}?.textContent.includes('300')`,'tempowissel in de muziek');
    const path=await save('save-project','Werkruimte oefenritme.guitarist');
    const saved=JSON.parse(await fs.readFile(path,'utf8'));
    assert.deepEqual(saved.practice.tempoEdits,[{measure:3,bpm:300}]);
    assert.ok(saved.practice.manual.includes('1.5'),'Een aangeklikte halve tel blijft opgeslagen.');
    assert.ok(!saved.practice.listen,'Meeluisteren is uit zonder inschakeling.');
    report.practice=saved.practice;
    await identity();
    await screenshot('04-visueel-oefenen.png');
  });
  await step('De geselecteerde passage driemaal afspelen en tussendoor kunnen stoppen',async()=>{
    const listen=field('practice','backing');
    if(await evaluate(`${query(listen)}.checked`))await click(listen);
    await evaluate(`(() => {
      window.__qaFrames=[];
      const watch=new MutationObserver(()=>{
        const text=document.querySelector('#practice-position')?.textContent||document.querySelector('#transport-position')?.textContent||'';
        if(text&&window.__qaFrames.at(-1)!==text)window.__qaFrames.push(text);
      });
      watch.observe(document.querySelector('#workspace'),{childList:true,subtree:true,characterData:true});
      window.__qaPlaybackObserver=watch;
    })()`);
    await click('#transport-play');
    await until("window.__qaFrames.some(frame=>frame.includes('ronde 2'))",'tweede ronde gestart');
    await until("window.__qaFrames.some(frame=>frame.includes('ronde 3'))",'derde ronde gestart');
    await text('#notice','Oefening afgerond.');
    const frames=await evaluate('window.__qaFrames');
    const measures=frames.flatMap(value=>{const match=/Maat\s+(\d+)/.exec(value);return match?[Number(match[1])]:[];});
    assert.ok(measures.length>=3);
    assert.ok(measures.every(measure=>measure===2||measure===3),'Elke ronde blijft binnen de gekozen maten.');
    await click('#transport-play');
    await until(`${query('#transport-stop')}?.disabled===false`,'vaste stopknop beschikbaar');
    await click('#transport-stop');
    await until(`${query('#transport-stop')}?.disabled===true`,'afspelen gestopt');
    await evaluate('window.__qaPlaybackObserver.disconnect()');
    report.playback={frames};
    await identity();
  });
  await step('Pagina-indeling reageert gelijk op Tab en Enter met een enkele herstelstap',async()=>{
    await mode('layout');
    await action('sheet-dialog:layout');
    await until(`Boolean(${query('#sheet-dialog[open]')})`,'pagina-editor');
    await click('#editor-preview [data-layout-row]');
    const count=field('layout-line','count');
    const firstRow=()=>evaluate("document.querySelector('#music-sheet .music-line').children.length");
    await fill(count,'3',{commit:'Tab'});
    await until("document.querySelector('#music-sheet .music-line').children.length===3",'drie bestaande maten na Tab');
    await fill(count,'2',{commit:'Enter'});
    await until("document.querySelector('#music-sheet .music-line').children.length===2",'twee bestaande maten na Enter');
    await click('#sheet-dialog [data-action="undo"]');
    await until("document.querySelector('#music-sheet .music-line').children.length===3",'Undo herstelt de vorige indeling');
    assert.equal(await evaluate("document.querySelectorAll('#music-sheet .music-bar').length"),4);
    await action('sheet-dialog-close');
    assert.equal(await firstRow(),3);
    await identity();
    await screenshot('05-pagina-indeling.png');
  });
  await step('Project, PDF, MusicXML en MIDI bevatten de gekozen muziek en instellingen',async()=>{
    const project=await save('save-project','Werkruimte definitief.guitarist');
    const pdf=await save('export-pdf','Werkruimte definitief.pdf');
    const xml=await save('export-xml','Werkruimte definitief.musicxml');
    const midi=await save('export-midi','Werkruimte definitief.mid');
    const printed=await readPrintedPdf(app,pdf);
    assert.ok(printed.pages.length>0);
    assert.ok(printed.pages.flat().join('').includes(builderTitle));
    for(const chord of chordNames)assert.ok(printed.pages.flat().includes(chord),`${chord} staat in de PDF.`);
    const scoreXml=await fs.readFile(xml,'utf8');
    assert.equal((scoreXml.match(/<measure /g)||[]).length,4);
    assert.equal((scoreXml.match(/<harmony>/g)||[]).length,4);
    assert.equal((await fs.readFile(midi)).subarray(0,4).toString(),'MThd');
    const saved=JSON.parse(await fs.readFile(project,'utf8'));
    assert.equal(saved.settings.family,'power');
    assert.equal(saved.settings.lineOverrides[0].count,3);
    assert.deepEqual(saved.score.parts[0].chords.map(chord=>chord.symbol),chordNames);
    await action('view:music');
    opening.push(project);
    await action('open-project');
    await text('#notice','Project geopend.');
    await until(`${query('.workspace-header')}?.textContent.includes(${JSON.stringify(builderTitle)})`,'opgeslagen werkruimte heropend');
    await mode('edit');
    await click(`${bar(2)} [data-chord-beat]`);
    await click(`${bar(3)} [data-chord-beat]`,8);
    const effective=await selectedChordPreference();
    assert.equal(effective.family,'inherit');
    assert.ok(effective.inversions===true||effective.inversions==='true');
    report.print={pageCount:printed.pages.length,...Object.fromEntries(Object.entries(printed).filter(([name])=>name!=='pages'))};
    await identity({remember:true});
  });
  await step('Een mislukte nieuwe bron behoudt het actieve project en meldt de fout',async()=>{
    const before=await renderedChords();
    const invalid=path.join(output,'andere-bron-ongeldig.musicxml');
    await fs.writeFile(invalid,'Deze bron bevat geen MusicXML.');
    await action('view:music');
    opening.push(invalid);
    await action('open');
    await until(`${query('#notice')}?.matches('.error.show')`,'fout bij de nieuwe bron');
    await action('view:edit');
    assert.deepEqual(await renderedChords(),before);
    assert.ok(await evaluate(`${query('.workspace-header')}.textContent.includes(${JSON.stringify(builderTitle)})`));
    assert.equal(await evaluate(`Boolean(${query('.part-list')})`),false);
    report.afterImportFailure={title:builderTitle,chords:before};
  });
  await step('Een walkdown vergelijken met het origineel en bewust overslaan',async()=>{
    await click(barButton(2));
    await click(barButton(3),8);
    await mode('edit');
    await action('inspector:walkdowns');
    await fill('#walkdown-search [name="first"]','1',{commit:'Tab'});
    await fill('#walkdown-search [name="last"]','2',{commit:'Tab'});
    await fill('#walkdown-search [name="walkdownBasis"]','chords');
    await fill('#walkdown-search [name="walkdownGenre"]','blues');
    await click('#walkdown-search button[type="submit"]');
    await mode('practice');
    assert.equal(await evaluate(`${query(field('practice','firstMeasure'))}.value`),'1');
    assert.equal(await evaluate(`${query(field('practice','lastMeasure'))}.value`),'2');
    await mode('edit');
    await action('inspector:walkdowns');
    await until(`Boolean(${query('.walkdown button')})`,'walkdownvoorstel binnen de gekozen twee maten');
    const original=await notes();
    await click('.walkdown button');
    await until(`Boolean(${query('#walkdown-original .engraving.tab svg')})&&Boolean(${query('#walkdown-preview .engraving.tab svg')})`,'origineel en vergelijking naast elkaar');
    assert.equal(await evaluate(`${query('dialog[open] [name="variant"]')}.value`),'__original__');
    assert.equal(await evaluate(`${query('dialog[open] button[value="apply"]')}.disabled`),true,'Een voorstel wordt bewust gekozen voordat toepassen kan.');
    const variant=await evaluate(`Array.from(${query('dialog[open] [name="variant"]')}.options).find(option=>!option.value.startsWith('__'))?.value`);
    assert.ok(variant);
    await fill('dialog[open] [name="variant"]',variant);
    await text('#walkdown-variant-name','Voorstel');
    assert.equal(await evaluate(`${query('dialog[open] button[value="apply"]')}.disabled`),false);
    assert.deepEqual(await notes(),original,'Een voorvertoning verandert de werkelijke partij nog niet.');
    await screenshot('07-walkdown-vergelijken.png');
    await click('dialog[open] button[value="skip"]');
    await until(`!${query('dialog[open]')}`,'vergelijking gesloten');
    assert.deepEqual(await notes(),original,'Geen walkdown kiezen behoudt de daadwerkelijke noten.');
    assert.match(await scope(),/1–2/);
  });
  await step('Een onvolledig akkoordsymbool blijft als concept bewaard bij modewissels',async()=>{
    await mode('edit');
    await click(`${bar(2)} [data-chord-beat]`);
    const before=await renderedChords();
    await action('inspector:measure');
    const symbol=field('chord-symbol','symbol');
    await fill(symbol,'zz-invoer',{commit:'Tab'});
    await until(`${query('[data-form="chord-symbol"] .sheet-edit-error')}?.textContent.length>0`,'veldfeedback bij een onvolledig akkoord');
    assert.deepEqual(await renderedChords(),before,'Een onvolledig akkoord wordt niet in de partij gezet.');
    await mode('practice');
    await mode('edit');
    if(!await evaluate(`Boolean(${query(symbol)})`))await action('inspector:measure');
    assert.equal(await evaluate(`${query(symbol)}.value`),'zz-invoer','Dezelfde akkoordbewerking houdt de onvoltooide tekst vast.');
    assert.deepEqual(await renderedChords(),before);
    await fill(symbol,'Am',{commit:'Enter'});
    assert.deepEqual(await renderedChords(),before);
  });
  const babyInput=process.argv.find(value=>value.startsWith('--workspace-project='))?.slice('--workspace-project='.length);
  if(babyInput)await step('Baby Brown maat 67 blijft geselecteerd tijdens bewerken, oefenen en opmaken',async()=>{
    const original=await fs.readFile(babyInput);
    const project=JSON.parse(original);
    assert.ok(project.score.measures.some(measure=>String(measure.label)==='67'));
    await action('view:music');
    opening.push(path.resolve(babyInput));
    await action('open-project');
    await until(`Boolean(${query('dialog[open] button[value="discard"],dialog[open] button[value="open"]')})||Boolean(${query(`${bar(67)} [data-select-measure]`)})`,'projectwissel Baby Brown verwerkt');
    await acceptOpen();
    await until(`Boolean(${query(`${bar(67)} [data-select-measure]`)})`,'Baby Brown maat 67');
    await click(barButton(67));
    await identity({remember:true});
    const summary=await scope();
    assert.match(summary,/67/);
    for(const name of ['practice','layout','edit']){
      await mode(name);
      await identity();
      assert.equal(await scope(),summary);
    }
    await mode('practice');
    assert.equal(await evaluate(`${query(field('practice','firstMeasure'))}.value`),'67');
    assert.equal(await evaluate(`${query(field('practice','lastMeasure'))}.value`),'67');
    await enterField('practice','loops',2);
    await enterField('practice','bpm',240);
    if(await evaluate(`${query(field('practice','backing'))}.checked`))await click(field('practice','backing'));
    await click('#transport-play');
    await until(`(${query('#practice-position')}?.textContent||${query('#transport-position')}?.textContent||'').includes('Maat 67')`,'maat 67 speelt');
    await until(`(${query('#practice-position')}?.textContent||${query('#transport-position')}?.textContent||'').includes('ronde 2')`,'maat 67 wordt gericht herhaald');
    await text('#notice','Oefening afgerond.');
    assert.equal(hash(await fs.readFile(babyInput)),hash(original),'Het oorspronkelijke Baby Brown-project blijft intact.');
    report.baby={projectHash:hash(original),selection:summary};
    await screenshot('06-baby-brown-maat-67.png');
    await mode('notes');
    if(!await evaluate(`Boolean(${query(`${bar(67)} .engraving.tab svg`)})`))await action('layer:tab');
    await click(`${bar(67)} .engraving.tab [data-note-id]`);
    await until(`Boolean(${query('[data-form="note-pitch"]')})`,'de gekozen bronnoot direct in het contextpaneel');
    const currentPitch=()=>evaluate(`Number(${query(field('note-pitch','pitch'))}.value)`);
    assert.equal(await currentPitch(),69);
    await action('note-step:1');
    assert.equal(await currentPitch(),70);
    const open=[64,59,55,50,45,40];
    const changed=(await notes()).find(note=>note.beat===261.5);
    assert.equal(open[changed.string-1]+changed.fret,70,'De TAB klinkt een halve toon hoger.');
    await action('undo');
    assert.equal(await currentPitch(),69);
    const restored=(await notes()).find(note=>note.beat===261.5);
    assert.equal(open[restored.string-1]+restored.fret,69);
    assert.equal(hash(await fs.readFile(babyInput)),hash(original));
    await identity();
    await screenshot('08-baby-brown-directe-nootbewerking.png');
  });
  await step('De invoercontrole blijft bruikbaar wanneer microfoontoegang wordt geweigerd',async()=>{
    const permissions=[];
    win.webContents.session.setPermissionRequestHandler((_contents,permission,callback)=>{permissions.push(permission);callback(false);});
    await mode('practice');
    const summary='[data-form="practice"] details:has([data-action="latency-guide"]) > summary';
    if(!await evaluate(`${query(summary)}.parentElement.open`))await click(summary);
    await action('latency-guide');
    await text('#input-check-status','De microfoon staat uit.');
    assert.deepEqual(permissions,[],'De invoercontrole vraagt pas toestemming na de bewuste inschakeling.');
    await click('#input-check-start');
    await until(`${query('#input-check-start')}?.disabled===false&&${query('#input-check-status')}?.textContent!=='De microfoon staat uit.'`,'toegangsweigering laat opnieuw proberen toe');
    assert.ok(permissions.includes('media'),'De toestemming is binnen het geïsoleerde testprofiel geweigerd.');
    assert.equal(await evaluate(`${query('#input-check-level')}.value`),0);
    report.inputDenial={permissions,status:await evaluate(`${query('#input-check-status')}.textContent`)};
    await screenshot('09-microfoon-geweigerd.png');
    await click('dialog[open] button[value="cancel"]');
    await identity();
  });
  for(const factor of [1.5,2])await step(`Werkruimte op ${factor*100}% vergroting houdt afspelen, herstel en paneel bereikbaar`,async()=>{
    win.webContents.setZoomFactor(factor);
    try{
      await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
      const selectors=['#transport-play','#transport-stop','.workspace-header [data-action="undo"]','[data-action="ribbon:chords"]','[data-action="toggle-inspector"]'];
      const metrics=await evaluate(`(() => {
        const rect=node=>{const r=node.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
        return {width:innerWidth,height:innerHeight,scrollHeight:document.documentElement.scrollHeight,controls:${JSON.stringify(selectors)}.map(selector=>({selector,...rect(document.querySelector(selector))}))};
      })()`);
      assert.ok(metrics.scrollHeight<=metrics.height+2,'De vergrote werkruimte heeft geen buitenste verticale scroll nodig.');
      for(const control of metrics.controls)assert.ok(control.width>0&&control.height>0&&control.left>=-1&&control.top>=-1&&control.right<=metrics.width+1&&control.bottom<=metrics.height+1,`${control.selector} blijft bereikbaar bij ${factor*100}%.`);
      const panelVisible=()=>evaluate(`(() => {const r=${query('.context-inspector')}.getBoundingClientRect();return r.width>0&&r.height>0;})()`);
      const initiallyVisible=await panelVisible();
      await action('toggle-inspector');
      assert.notEqual(await panelVisible(),initiallyVisible,'Het paneel kan worden verborgen of geopend.');
      await action('toggle-inspector');
      assert.equal(await panelVisible(),initiallyVisible);
      const focused=[];
      for(let index=0;index<12;index++){
        await keyboard('Tab');
        const item=await evaluate(`(() => {const node=document.activeElement,r=node.getBoundingClientRect();return {tag:node.tagName,action:node.dataset?.action||'',name:node.getAttribute('aria-label')||node.textContent.slice(0,65),width:r.width,height:r.height,top:r.top,bottom:r.bottom,left:r.left,right:r.right};})()`);
        assert.ok(item.width>0&&item.height>0&&item.top>=-1&&item.left>=-1&&item.right<=metrics.width+1&&item.bottom<=metrics.height+1,'Tab verplaatst focus uitsluitend naar zichtbare bediening.');
        focused.push(item);
      }
      (report.zoom??=[]).push({factor,...metrics,focused});
      await screenshot(`10-workspace-zoom-${factor*100}.png`);
      await identity();
    }finally{win.webContents.setZoomFactor(1);await evaluate('new Promise(resolve=>requestAnimationFrame(resolve))');}
  });
}

module.exports={runWorkspaceAcceptance,readPrintedPdf};
if(require.main===module&&!process.versions.electron){
  const runner=spawn(require('electron'),[path.resolve(__dirname,'..'),'--self-test','--accept-workspace',...process.argv.slice(2)],{stdio:'inherit',windowsHide:true});
  const timer=setTimeout(()=>{console.error('De werkruimtetest nam te veel tijd in beslag.');runner.kill();},300000);
  runner.once('error',error=>{clearTimeout(timer);console.error(error);process.exitCode=1;});
  runner.once('exit',code=>{clearTimeout(timer);process.exitCode=code??1;});
}
