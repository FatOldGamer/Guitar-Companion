'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');

let output;
let profile;
const bigButterArgument=()=>process.argv.find(value=>value.startsWith('--accept-big-butter-root='))?.slice('--accept-big-butter-root='.length);
const originalPdfArgument=()=>process.argv.find(value=>value.startsWith('--accept-pdf-root='))?.slice('--accept-pdf-root='.length) || bigButterArgument();
const editProjectArgument=()=>process.argv.find(value=>value.startsWith('--edit-project='))?.slice('--edit-project='.length);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const scanCalls=[];
const auditCRecognitions=[];
const basinPrintedChords=['Bb','Cm7','C#dim','Bb','Bb','F+7','Bb','Bb7','Eb','Gb7(b5)','Bb','F7','Bb','Bb','D7','G7','C7','F7','Bb','Dbdim','Cm7','F7','Bb','D7','G7','7','F7','Bb','Eb','Bb'];
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const fixture = `<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Open Studio Test</work-title></work><part-list>
  <score-part id="P1"><part-name>Gitaar 1</part-name><score-instrument id="P1-I1"><instrument-name>Guitar</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-program>25</midi-program></midi-instrument></score-part>
  <score-part id="P2"><part-name>Gitaar 2</part-name><score-instrument id="P2-I1"><instrument-name>Guitar</instrument-name></score-instrument><midi-instrument id="P2-I1"><midi-program>25</midi-program></midi-instrument></score-part>
  </part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure></part><part id="P2"><measure number="1"><attributes><divisions>2</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>G</step><octave>3</octave></pitch><duration>2</duration><type>quarter</type></note><note><pitch><step>A</step><octave>3</octave></pitch><duration>2</duration><type>quarter</type></note><note><rest/><duration>4</duration><type>half</type></note></measure></part></score-partwise>`;

function isolate(app) {
  const configured = process.argv.find(value => value.startsWith('--smoke-out='))?.slice(12);
  if (configured) {
    if (!path.isAbsolute(configured) || configured.startsWith('\\\\')) throw new Error('Kies een absolute lokale testmap.');
    fs.mkdirSync(configured, { recursive:true });
    if (fs.readdirSync(configured).length) throw new Error('Kies een nieuwe testmap.');
    output = path.resolve(configured);
  } else output = fs.mkdtempSync(path.join(os.tmpdir(),'companion-smoke-'));
  profile = process.argv.includes('--accept-audit-c3')
    ? require('./audit-c3.cjs').auditProfile(output)
    : fs.mkdtempSync(path.join(os.tmpdir(),'companion-profile-'));
  app.setPath('userData',profile);
  app.setPath('sessionData',profile);
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('use-fake-device-for-media-stream');
  if(process.argv.includes('--accept-audit-c-files')){
    const {ipcMain}=require('electron');
    const nativeHandle=ipcMain.handle.bind(ipcMain);
    ipcMain.handle=(channel,handle)=>nativeHandle(channel,channel==='guitarist:recognize'?async(_event,argument)=>{
      auditCRecognitions.push({name:argument.name,pages:argument.pages});
      await wait(auditCRecognitions.length===1?120:800);
      throw Error('Een gesimuleerde herkenningsfout.');
    }:handle);
  }
  if(originalPdfArgument() || process.argv.includes('--regression-import')){
    const {ipcMain}=require('electron');
    const nativeHandle=ipcMain.handle.bind(ipcMain);
    ipcMain.handle=(channel,handle)=>nativeHandle(channel,async(event,argument)=>{
      if(!/:(?:recognize|pdf-chords|extract-pdf|pdf-text|read-pdf)$/.test(channel))return handle(event,argument);
      const request={channel,name:argument?.name,pages:argument?.pages,sourceSha256:argument?.bytes?digest(argument.bytes):null,started:new Date().toISOString()};
      scanCalls.push(request);
      try{
        const result=await handle(event,argument);
        const {bytes,...metadata}=result??{};
        request.output={...metadata,...(bytes?{bytes:bytes.length,sha256:digest(bytes)}:{})};
        return result;
      }catch(error){request.error=error.message;throw error;}
      finally{request.finished=new Date().toISOString();}
    });
  }
}

async function run({ win, app, dialog }) {
  if(process.argv.some(arg=>arg.startsWith('--accept-silent-passage=')))return require('./silent-passage.cjs').runSilentPassage({app,win,dialog,output});
  if(process.argv.includes('--accept-audit-audio-transcription'))return require('./audit-audio-transcription.cjs').runAuditAudioTranscription({app,win,dialog,output});
  if(process.argv.includes('--accept-audit-d31-layout'))return require('./audit-d31-layout.cjs').runAuditD31Layout({win,app,dialog,output});
  if(process.argv.includes('--accept-audit-d32-chords'))return require('./audit-d32-chords.cjs').runAuditD32Chords({app,win,dialog,output});
  if(process.argv.includes('--accept-audit-d33-reading'))return require('./audit-d33-reading.cjs').runAuditD33Reading({app,win,dialog,output});
  if(process.argv.includes('--accept-audit-d34-palette'))return require('./audit-d34-palette.cjs').runAuditD34Palette({app,win,dialog,output});
  if(process.argv.includes('--accept-audit-d35-pdf'))return require('./audit-d35-pdf.cjs').runAuditD35Pdf({app,win,dialog});
  if(process.argv.includes('--accept-audit-d37-pdf'))return require('./audit-d37-pdf.cjs').runAuditD37({app,win,dialog,output});
  if(process.argv.includes('--accept-audit-d38-editor'))return require('./audit-d38-editor.cjs').runAuditD38Editor({app,win,dialog,output});
  if(process.argv.includes('--accept-audit-note-insertion'))return require('./audit-note-insertion.cjs').runAuditNoteInsertion({app,win,dialog,output});
  if(process.argv.includes('--accept-audit-music-clipboard'))return require('./audit-music-clipboard.cjs').runAuditMusicClipboard({app,win,dialog,output});
  if(process.argv.includes('--accept-audit-recording-expansion'))return require('./audit-recording-expansion.cjs').runAuditRecordingExpansion({app,win,dialog,output});
  if(process.argv.includes('--accept-audit-paganini'))return require('./audit-paganini.cjs').runAuditPaganini({app,win,dialog,output});
  if(process.argv.includes('--accept-audit-op14-style'))return require('./audit-op14-style.cjs').runAuditOp14Style({win,app,output});
  if(process.argv.includes('--accept-audit-d30-genre'))return require('./audit-d30-genre.cjs').runAuditD30Genre({win,app,dialog,output});
  if(process.argv.includes('--accept-audit-d29-tools'))return require('./audit-d29-tools.cjs').runAuditD29Tools({win,app,dialog,output});
  if(process.argv.includes('--accept-audit-d29-harmony'))return require('./audit-d29-harmony.cjs').runAuditD29Harmony({win,app,dialog,output});
  if(process.argv.includes('--accept-audit-d10-chord-flow'))return require('./audit-d10-chord-flow.cjs').runAuditD10ChordFlow({win,app,output});
  if(process.argv.includes('--accept-audit-d10-style'))return require('./audit-d10-style.cjs').runAuditD10Style({win,app,dialog,output});
  if(process.argv.includes('--accept-audit-d10-proof'))return require('./audit-d10-proof.cjs').runAuditD10Proof({win,app,dialog,output});
  if(process.argv.includes('--accept-audit-d9'))return require('./audit-d9.cjs').runAuditD9({win,app,dialog,output});
  if(process.argv.includes('--accept-audit-op7-op8'))return require('./audit-op7-op8.cjs').runAuditOp7Op8({win,app,dialog,output});
  if(process.argv.some(arg=>['--accept-audit-d5','--accept-audit-d6','--accept-audit-d7','--accept-audit-d8'].includes(arg)))return require('./audit-d5.cjs').runAuditD5({win,app,dialog,output});
  if(process.argv.includes('--accept-audit-c3'))return require('./audit-c3.cjs').runAuditC3({win,app,output});
  if(process.argv.includes('--accept-audit-c2'))return require('./audit-c2.cjs').runAuditC2({win,app,dialog,output});
  if(process.argv.includes('--accept-audit-c1-windows'))return require('./audit-c1-windows.cjs').runAuditC1Windows({win,app,dialog,output});
  if(process.argv.includes('--accept-audit-c1-theory'))return require('./audit-c1-theory.cjs').runAuditC1Theory({win,app,dialog,output});
  if(process.argv.includes('--accept-audit-c-practice'))return require('./audit-c-practice.cjs').runAuditCPractice({win,app,dialog,output});
  if(process.argv.includes('--accept-audit-c-files'))return require('./audit-c-files.cjs').runAuditCFiles({win,app,dialog,output,recognitions:auditCRecognitions});
  if(process.argv.includes('--accept-audit-c-workspace'))return require('./audit-c-workspace.cjs').runAuditCWorkspace({win,app,dialog,output});
  if(process.argv.includes('--accept-navigation-overhaul'))return require('./navigation-overhaul.cjs').runNavigationOverhaul({win,app,dialog,output});
  if(process.argv.includes('--accept-workspace-performance'))return require('./workspace-performance.cjs').runWorkspacePerformance({win,app,dialog,output});
  if(process.argv.includes('--accept-arrangement-inline-0515'))return require('./arrangement-inline-0515.cjs').runArrangementInline({win,app,dialog,output});
  if(process.argv.includes('--accept-project-file-route'))return require('./project-file-route.cjs').runProjectFileRoute({win,app,dialog,output});
  if(process.argv.some(value=>value.startsWith('--accept-blue-moon-fine=')))return require('./blue-moon-fine.cjs').runBlueMoonFine({win,app,dialog,output});
  if(process.argv.includes('--accept-workspace-040-controls'))return require('./workspace-040-controls.cjs').runWorkspace040Controls({win,app,dialog});
  if(process.argv.includes('--accept-practice-side-workspace'))return require('./practice-side-workspace.cjs').runPracticeSideWorkspace({win,app,dialog,output});
  if(process.argv.includes('--accept-chord-cards-0514'))return require('./chord-cards-0514.cjs').runChordCards({win,app,dialog,output});
  if(process.argv.includes('--accept-workspace-040'))return require('./workspace-040.cjs').runWorkspace040({win,app,dialog});
  if(process.argv.includes('--accept-harmony-overhaul'))return require('./harmony-overhaul.cjs').runHarmonyOverhaul({win,app,dialog});
  if(process.argv.includes('--accept-playback-sync026'))return require('./playback-sync-app026.cjs').runPlaybackSync026({win,app,dialog});
  if(process.argv.includes('--accept-visible-dock025'))return require('./visible-dock025.cjs').runVisibleDock025({win,app,dialog});
  if(process.argv.includes('--accept-instrument-025'))return require('./instrument025.cjs').runInstrument025({win,app,dialog});
  if(process.argv.includes('--accept-composition-025'))return require('./composition-025.cjs').runComposition025({win,app,dialog});
  if(process.argv.includes('--accept-feedback-024'))return require('./feedback-024.cjs').runFeedback024({win,app,dialog});
  if(process.argv.includes('--accept-feedback-023'))return require('./feedback-023.cjs').runFeedback023({win,app,dialog});
  if(process.argv.includes('--accept-live-pdf'))return require('./live-pdf-import.cjs').runLivePdfImport({win,app,dialog});
  if(process.argv.includes('--accept-complete-controls'))return require('./complete-controls.cjs').runCompleteControls({win,app,dialog});
  if(process.argv.includes('--accept-source-workspace'))return require('./source-workspace.cjs').runSourceWorkspace({win,app,dialog});
  if(process.argv.includes('--accept-workspace'))return require('./workspace-desktop.cjs').runWorkspaceAcceptance({win,app,dialog});
  if(process.argv.includes('--accept-instruments'))return runInstrumentAcceptance({win,app,dialog});
  if(originalPdfArgument())return runOriginalPdfs({win,app,dialog});
  if(process.argv.includes('--accept-navigation'))return runNavigationAcceptance({win,app,dialog});
  const report = { status:'running', version:app.getVersion(), packaged:app.isPackaged, executable:process.execPath, profile, cases:[], clicks:[], errors:[], requests:[] };
  const editorInput = editProjectArgument();
  if (process.argv.includes('--regression-import')) report.scanCalls = scanCalls;
  const record = () => fsp.writeFile(path.join(output,'report.json'), JSON.stringify(report,null,2));
  const evaluate = code => win.webContents.executeJavaScript(code,true);
  win.webContents.on('console-message', event => { if (event.level === 'error' || event.level === 3) report.errors.push(event.message); });
  const openQueue = [], saveQueue = [];
  dialog.showOpenDialog = async () => {
    const file = openQueue.shift();
    return file ? { canceled:false, filePaths:[file] } : { canceled:true, filePaths:[] };
  };
  dialog.showSaveDialog = async (_window, config) => {
    const filePath = saveQueue.shift();
    if (!filePath) return { canceled:true };
    assert.equal(path.extname(filePath).slice(1), config.filters[0].extensions[0]);
    return { canceled:false, filePath };
  };
  const fixtureSrc = path.join(output,'Open-Studio-Test.musicxml');
  const project = path.join(output,'edited.guitarist');
  const pdf = path.join(output,'Eerste-omloop.pdf');
  const xml = path.join(output,'Eerste-omloop.musicxml');
  const mid = path.join(output,'Eerste-omloop.mid');
  const bad = path.join(output,'invalid.musicxml');
  await fsp.writeFile(fixtureSrc, fixture);
  await fsp.writeFile(bad, 'Ongeldige bladmuziek');
  globalThis.fetch = async input => {
    const url = new URL(input);
    report.requests.push(url.href);
    assert.equal(url.origin,'https://archive.org');
    if (url.pathname === '/advancedsearch.php') {
      if (/langzame knopproef/i.test(url.searchParams.get('q') ?? '')) await wait(1200);
      return Response.json({ response:{ numFound:1, docs:[{ identifier:'guitarist-fixture' }] } });
    }
    if (url.pathname === '/metadata/guitarist-fixture') return Response.json({ metadata:{ title:'Open Studio Test', artist:'Open Studio', version:'Studio Take' }, files:[{ name:'Open-Studio-Test.musicxml', source:'original', size:String(Buffer.byteLength(fixture)) }] });
    if (url.pathname === '/download/guitarist-fixture/Open-Studio-Test.musicxml') return new Response(fixture, { headers:{ 'content-type':'application/xml' } });
    throw new Error('Onverwacht testverzoek.');
  };
  const get = selector => `document.querySelector(${JSON.stringify(selector)})`;
  async function until(expression, description, timeout = 18000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const found = await evaluate(expression);
      if (found) return found;
      await wait(80);
    }
    const context = await evaluate("document.querySelector('#notice')?.textContent || document.querySelector('#sheet')?.textContent?.slice(0,160) || ''");
    throw new Error(`${description}: ${context}`);
  }
  async function click(selector, modifiers = 0) {
    const point = await evaluate(`(() => {
      const target = ${get(selector)};
      if (!target || target.disabled) return null;
      target.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
      const rect = target.getBoundingClientRect(), x = Math.round(rect.x + rect.width / 2), y = Math.round(rect.y + rect.height / 2);
      if (!target.contains(document.elementFromPoint(x,y))) return null;
      return {x,y};
    })()`);
    assert.ok(point, `${selector} is zichtbaar en bedienbaar.`);
    const cdp = win.webContents.debugger;
    await cdp.sendCommand('Input.dispatchMouseEvent',{ type:'mouseMoved',modifiers,...point });
    await cdp.sendCommand('Input.dispatchMouseEvent',{ type:'mousePressed',button:'left',buttons:1,clickCount:1,modifiers,...point });
    await cdp.sendCommand('Input.dispatchMouseEvent',{ type:'mouseReleased',button:'left',buttons:0,clickCount:1,modifiers,...point });
    report.clicks.push(selector);
  }
  async function type(selector, value) {
    assert.equal(await evaluate(`(() => { const input=${get(selector)}; if(!input)return false; input.value=${JSON.stringify(value)}; return input.value===${JSON.stringify(value)}; })()`),true,selector);
  }
  async function change(selector,value) {
    const expected = JSON.stringify(String(value));
    assert.equal(await evaluate(`(() => {
      const input = ${get(selector)};
      if (!input) return false;
      input.value = ${expected};
      if (input.value !== ${expected}) return false;
      input.dispatchEvent(new Event('change',{bubbles:true}));
      return true;
    })()`),true,selector);
  }
  async function changeLayout(form,values) {
    assert.equal(await evaluate(`Boolean(${get(`[data-form="${form}"] button[type=submit]`)})`),false,'Opmaak werkt meteen bij verandering.');
    for (const [name,value] of Object.entries(values)) {
      await change(`[data-form="${form}"] [name="${name}"]`,value);
      await evaluate('new Promise(resolve=>setTimeout(resolve,0))');
    }
  }
  async function pressKey(key,code=key,windowsVirtualKeyCode={Tab:9,Enter:13,Escape:27}[key],modifiers=0) {
    const cdp = win.webContents.debugger;
    for (const type of ['rawKeyDown','keyUp']) await cdp.sendCommand('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode,modifiers});
  }
  async function typeAndCommit(selector,value,commit='Tab') {
    await click(selector);
    await pressKey('a','KeyA',65,2);
    await win.webContents.debugger.sendCommand('Input.insertText',{text:String(value)});
    assert.equal(await evaluate(`${get(selector)}.value`),String(value),'Het veld bevat de getypte waarde.');
    await pressKey(commit);
  }
  async function step(name, work) {
    const start = Date.now();
    try { await work(); report.cases.push({ name, status:'passed', ms:Date.now()-start }); }
    catch (error) { report.cases.push({ name, status:'failed', error:error.stack }); throw error; }
    finally { await record(); }
  }
  async function picture(name) {
    try {
      const photo = await Promise.race([win.webContents.capturePage({ stayHidden:true, stayAwake:true }), wait(5000).then(() => { throw new Error('Geen schermbeeld binnen vijf seconden.'); })]);
      if (photo.isEmpty()) throw new Error('Schermbeeld was leeg.');
      await fsp.writeFile(path.join(output,name), photo.toPNG());
    } catch (error) {
      (report.visualWarnings ??= []).push(`${name}: ${error.message}`);
    }
  }
  const txt = async file => fsp.readFile(file,'utf8');
  const waitText = (selector,text) => until(`${get(selector)}?.textContent.includes(${JSON.stringify(text)})`,`${selector} toont ${text}`);
  const clickAction = name => click(`[data-action="${name}"]`);
  const inputForm = (form,name,value) => type(`[data-form="${form}"] [name="${name}"]`,value);
  const walkdownInput = (name,value) => type(`#walkdown-search [name="${name}"]`,String(value));
  const submitWalkdown = () => click('#walkdown-search button[type="submit"]');
  const chooseWalkdown = () => click('.walkdown button[data-action^="walkdown:"]');
  const editorDialog = '#sheet-dialog[open]';
  async function closeEditorWindow() {
    if (await evaluate(`Boolean(${get(editorDialog)})`)) await click(`${editorDialog} [data-action="sheet-dialog-close"]`);
    await until(`!${get('#sheet-dialog')}`,'het venster is gesloten en de focus teruggekeerd');
  }
  async function openEditorWindow(name) {
    const selector = `${editorDialog}[data-sheet-window="${name}"]`;
    if (await evaluate(`Boolean(${get(selector)})`)) return;
    await closeEditorWindow();
    await clickAction(`sheet-dialog:${name}`);
    await until(`Boolean(${get(selector)})`,`het venster ${name} is geopend`);
  }
  async function selectLayoutMeasure(measure) {
    const bar = `.music-bar[data-measure="${measure}"]`;
    const page = await evaluate(`(() => {
      const target = ${get(`#sheet ${bar}`)};
      return [...document.querySelectorAll('#sheet .paper')].indexOf(target?.closest('.paper')) + 1;
    })()`);
    assert.ok(page > 0,`Maat ${measure} ligt op het hoofdblad.`);
    const target = `#editor-preview ${bar}`;
    if (!await evaluate(`Boolean(${get(target)})`)) await changeLayout('layout-page',{page});
    await until(`Boolean(${get(target)})`,`maat ${measure} staat in de indelingsweergave`);
    const start = await evaluate(`Number(${get(target)}.closest('.music-line').dataset.rowStart) + 1`);
    await click(target);
    await until(`Boolean(${get(`#editor-preview .paper[data-layout-anchor="${measure-1}"] .music-line[data-row-start="${start-1}"][data-layout-selected]`)})`,`de bestaande regel vanaf maat ${start} is geselecteerd`);
    return start;
  }
  try {
    await until(get('#search-title'),'startscherm');
    win.setContentSize(1410,918);
    win.webContents.setBackgroundThrottling(false);
    win.webContents.debugger.attach('1.3');
    await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{ enabled:true });
    await evaluate('document.fonts.ready.then(() => true)');

    await step('Startscherm, geïsoleerd profiel en meegeleverde herkenning', async () => {
      const info = await evaluate('guitarist.info()');
      assert.equal(info.version,app.getVersion());
      assert.equal(info.omr,true);
      assert.equal(await evaluate('typeof window.require'),'undefined');
      assert.equal(await evaluate(`(${get('[data-action="view:parts"]')}).disabled`),true);
      await picture('start.png');
    });

    if (editorInput) {
      await runSheetEditor({app, report, editorInput, openQueue, saveQueue, evaluate, until, click, type, change, changeLayout, pressKey, typeAndCommit, step, picture, waitText, clickAction, get,
        editorDialog,openEditorWindow,closeEditorWindow,selectLayoutMeasure});
      assert.deepEqual(report.errors,[]);
      assert.deepEqual(report.requests,[]);
      report.status = 'passed';
      return 0;
    }

    await step('Zoekopdracht, versie, meerdere partijen en Gitaar 2', async () => {
      await type('#search-title','Open Studio Test');
      await click('.filters > summary');
      await type('#search-form [name="artist"]','Open Studio');
      await type('#search-form [name="version"]','Studio Take');
      await click('#search-form button[type=submit]');
      await waitText('.results','Open Studio Test');
      await clickAction('edition:0');
      await waitText('.part-list','Gitaar 2');
      assert.equal(await evaluate('document.querySelectorAll(".part-card").length'),2);
      await clickAction('part:1');
      await waitText('.work-header','Gitaar 2');
      await until('document.querySelectorAll("#sheet .paper").length === 1','leesbare notenbalk en tablatuur');
      assert.ok(await evaluate('document.querySelectorAll(".engraving svg").length >= 2'));
    });

    await step('Mislukte lokale import behoudt het vorige project', async () => {
      await clickAction('view:music');
      openQueue.push(bad);
      await clickAction('open');
      await until("document.querySelector('#notice')?.matches('.error.show')",'ongeldige import fout');
      await clickAction('view:edit');
      await waitText('.work-header','Gitaar 2');
    });

    await step('Lokaal akkoordenschema openen en naar speelbare gitaar bewerken', async () => {
      await clickAction('view:music');
      const local = path.join(output,'Eerste-omloop.cho');
      await fsp.writeFile(local,'{title: Eerste omloop}\n{key: Bb}\n{tempo: 84}\n{time: 4/4}\n| Bb7 | G7 | Cm7 | F7 | Bb7 | Gm7 | Cm7 F7 | Bb7 |');
      openQueue.push(local);
      await clickAction('open');
      await waitText('.part-list','Akkoorden');
      await clickAction('part:0');
      if (await evaluate('Boolean(document.querySelector(".modal[open]"))')) await click('.modal button[value=open]');
      await waitText('.work-header','Eerste omloop');
      await until('Boolean(document.querySelector("#sheet .paper"))','tablatuur voor akkoordbegeleiding');
      await inputForm('edit-settings','targetKey','C');
      await click('[data-form=edit-settings] button[type=submit]');
      await waitText('.work-header','· C ·');
      await clickAction('undo');
      await waitText('.work-header','· Bb ·');
      await picture('bewerken.png');
    });

    await step('Binnen de gekozen passage een walkdown vinden, voorvertonen en bestaande maten herverdelen', async () => {
      await click('#tool-panel details:has(#walkdown-search) > summary');
      assert.equal(await evaluate(`document.querySelectorAll('.walkdown').length`),0,'Nog geen kandidaten voordat een passage gekozen en doorzocht is.');
      await walkdownInput('first',3);
      await walkdownInput('last',4);
      await walkdownInput('walkdownGenre','blues');
      await walkdownInput('walkdownBasis','chords');
      await submitWalkdown();
      assert.equal(await evaluate(`document.querySelectorAll('.walkdown').length`),0,'Geen kandidaten van elders in het stuk.');
      await walkdownInput('first',1);
      await walkdownInput('last',2);
      await walkdownInput('walkdownGenre','blues');
      await walkdownInput('walkdownBasis','chords');
      await submitWalkdown();
      await waitText('.walkdowns','Bb7 → G7');
      assert.equal(await evaluate(`document.querySelectorAll('.walkdown').length`),1);
      assert.equal(await evaluate(`${get('.walkdowns')}.textContent.includes('Gm7')`),false);
      await chooseWalkdown();
      await until('Boolean(document.querySelector("dialog[open]"))','walkdownvarianten');
      await until(`Boolean(${get('#walkdown-preview .engraving.tab svg')})`,'tabulatuur van de gekozen overgang in het voorbeeld');
      assert.ok(await evaluate(`document.querySelectorAll('#walkdown-preview .music-bar').length <= 2`),'De voorvertoning blijft binnen de gekozen passage.');
      await click('dialog button[value=apply]');
      await waitText('.walkdowns','Toegepast');
      await openEditorWindow('layout');
      await selectLayoutMeasure(1);
      await changeLayout('layout-line',{count:3});
      await until('document.querySelector("#sheet .music-line").children.length === 3','De eerste regel heeft nu drie maten');
      assert.equal(await evaluate('document.querySelectorAll("#sheet .music-bar").length'),8);
      await closeEditorWindow();
    });

    await step('Akkoorden op het blad kiezen, lokaal aanpassen en herstellen', async () => {
      await click('#sheet [data-chord-beat="0"]');
      await until('Boolean(document.querySelector(\'#sheet [data-chord-beat="0"][aria-pressed="true"]\'))','eerste akkoord geselecteerd');
      await click('#sheet [data-chord-beat="8"]', 8);
      assert.equal(await evaluate('document.querySelectorAll(\'#sheet [data-chord-beat][aria-pressed="true"]\').length'),3);
      await clickAction('clear-selection');
      await click('#sheet [data-chord-beat="0"]');
      await inputForm('chord-settings','root','C');
      await click('[data-form=chord-settings] button[type=submit]');
      await waitText('#sheet [data-chord-beat="0"]','C7');
      assert.equal(await evaluate('document.querySelector(\'#sheet [data-chord-beat="4"]\').textContent'),'G7');
      await clickAction('undo');
      await waitText('#sheet [data-chord-beat="0"]','Bb7');
    });

    await step('Meespelen met lokale toestemming, tempowissel en stop of afronding', async () => {
      await clickAction('view:practice');
      await inputForm('practice','firstMeasure','1');
      await inputForm('practice','lastMeasure','1');
      await inputForm('practice','bpm','240');
      await click('#practice-form details > summary');
      await inputForm('practice','tempoEdits','1:240');
      await click('#practice-form [name="listen"]');
      await click('#practice-run');
      await waitText('#practice-position','Maat 1');
      await waitText('#notice','Poging beoordeeld.');
      assert.ok(await evaluate('Boolean(document.querySelector(".feedback"))'));
      await picture('oefenen.png');
    });

    await step('Afgewerkte PDF, MusicXML, MIDI en heropenbaar project', async () => {
      await clickAction('view:output');
      await openEditorWindow('style');
      await change('[data-form=sheet] [name="sheetStyle"]','blues');
      await change('[data-form=sheet] [name="chordGripDisplay"]','overview');
      await until('Boolean(document.querySelector("#sheet .chord-legend svg[data-grip-frets]"))','akkoordoverzicht met speelbare greep');
      await closeEditorWindow();
      await picture('uitvoer.png');
      for (const [name,file] of [['export-pdf',pdf],['export-xml',xml],['export-midi',mid],['save-project',project]]) {
        saveQueue.push(file);
        await clickAction(name);
        await waitText('#notice', path.basename(file));
      }
      assert.equal((await fsp.readFile(pdf)).subarray(0,5).toString(),'%PDF-');
      assert.match(await txt(xml), /<score-partwise/);
      assert.equal((await fsp.readFile(mid)).subarray(0,4).toString(),'MThd');
      const saved = JSON.parse(await txt(project));
      assert.equal(saved.settings.sheetStyle,'blues');
      assert.equal(saved.settings.lineOverrides[0].count,3);
      assert.equal(saved.practice.attempts.length,1);
      assert.equal(saved.practice.attempts[0].bpm,240);
      await openEditorWindow('style');
      await change('[data-form=sheet] [name="orientation"]','landscape');
      await until('document.querySelector("#sheet").classList.contains("landscape")','liggend blad');
      await closeEditorWindow();
      const wide = path.join(output,'Eerste-omloop-liggend.pdf');
      saveQueue.push(wide);
      await clickAction('export-pdf');
      await waitText('#notice',path.basename(wide));
      assert.equal((await fsp.readFile(wide)).subarray(0,5).toString(),'%PDF-');
      openQueue.push(project);
      await clickAction('open-project');
      await until('Boolean(document.querySelector(".modal[open] button[value=open]"))','openen na wijziging van de pagina-oriëntatie');
      await click('.modal button[value=open]');
      await waitText('#notice','Project geopend.');
      assert.equal(await evaluate('document.querySelectorAll(".music-bar").length'),8);
    });

    if (process.argv.includes('--regression-import')) {
      const currentTitle = await evaluate("document.querySelector('.work-header h1').textContent");
      const alternative = path.join(output, 'Nog te kiezen.cho');
      await fsp.writeFile(alternative, '{title: Nog te kiezen}\n| G | D7 |', 'utf8');
      const stage = async () => {
        await clickAction('view:music');
        openQueue.push(alternative);
        await clickAction('open');
        await waitText('.parts-wrap .lead', 'Nog te kiezen');
        await clickAction('view:music');
      };
      const currentPart = async () => {
        await clickAction('view:parts');
        assert.equal(await evaluate("document.querySelector('.parts-wrap .lead').textContent"),currentTitle);
        await clickAction('part:0');
        await waitText('.work-header h1',currentTitle);
      };
      await step('Een mislukte import wist de eerdere kandidaat en behoudt het actieve project', async () => {
        await stage();
        openQueue.push(bad);
        await clickAction('open');
        await until("document.querySelector('#notice')?.matches('.error.show')",'mislukte import gemeld');
        await currentPart();
      });
      await step('Een geannuleerde PDF-herkenning laat een nieuwe bron toe', async () => {
        await stage();
        openQueue.push(pdf);
        await clickAction('open');
        await until('Boolean(document.querySelector("dialog[open] [name=pages]"))','lokale PDF-herkenning');
        await click('dialog button[value=scan]');
        await waitText('#busy-status','Herkent de noten lokaal');
        await clickAction('cancel');
        await waitText('#notice','Bewerking geannuleerd.');
        assert.ok(scanCalls.some(call=>call.name===path.basename(pdf)&&call.finished&&call.output?.canceled===true));
        await currentPart();
        await stage();
        await clickAction('view:parts');
        await waitText('.parts-wrap .lead', 'Nog te kiezen');
        await clickAction('part:0');
        await waitText('.work-header h1','Nog te kiezen');
        openQueue.push(project);
        await clickAction('open-project');
        await until('Boolean(document.querySelector(".modal[open] button[value=open]"))','onbewaard testproject');
        await click('.modal button[value=open]');
        await waitText('.work-header h1',currentTitle);
      });
    }

    if (process.argv.includes('--audit-controls')) {
      const submit = form => click(`[data-form="${form}"] button[type="submit"]`);
      const dialogOpen = 'Boolean(document.querySelector("dialog[open]"))';
      const openDetails = async selector => {
        if (!await evaluate(`${get(selector)}?.parentElement.open`)) await click(selector);
      };
      const selectValue = change;
      const expectView = id => until(`Boolean(${get(`nav [data-action="view:${id}"][aria-current="page"]`)})`,`werkruimte ${id}`);

      await step('Startscherm, eigen akkoorden, voorbeeld en bronannulering',async()=>{
        await click('.brand');
        await expectView('music');
        await clickAction('open');
        await clickAction('open-project');
        await expectView('music');
        await clickAction('own');
        await until(dialogOpen,'akkoorddialoog');
        await click('dialog button[value=open]');
        assert.equal(await evaluate(dialogOpen),true,'Het verplichte akkoordveld blijft staan.');
        await click('dialog button[value=cancel]');
        await until(`!${dialogOpen}`,'lege akkoorddialoog sluiten');
        await clickAction('own');
        await type('dialog [name=chords]','| N.C. |');
        await click('dialog button[value=open]');
        await waitText('#notice','geen partij met bruikbare');
        await expectView('music');
        await clickAction('own');
        await type('dialog [name=chords]','{t: Audit akkoorden}\n| C | G7 |');
        await click('dialog button[value=open]');
        await waitText('.parts-wrap .lead','Audit akkoorden');
        await clickAction('back-source');
        await expectView('music');
        await clickAction('example');
        await waitText('.part-list','Akkoorden');
        assert.equal(await evaluate(`${get('nav [data-action="view:edit"]')}.disabled`),true);
        await clickAction('cancel-part');
        await waitText('.work-header','Eerste omloop');
        await clickAction('view:music');
        openQueue.push(pdf);
        await clickAction('open');
        await until(dialogOpen,'PDF-scanbevestiging');
        await click('dialog button[value=cancel]');
        await until(`!${dialogOpen}`,'PDF-scan geannuleerd');
        await clickAction('view:edit');
        await waitText('.work-header','Eerste omloop');
        await clickAction('view:music');
        await type('#search-title','Langzame knopproef');
        await click('#search-form button[type=submit]');
        await clickAction('cancel');
        await waitText('#notice','Bewerking geannuleerd.');
        await expectView('music');
      });

      await step('Resultaatpartijen, kop van de gekozen bron en akkoord voor andere uitgave',async()=>{
        await clickAction('view:music');
        await type('#search-title','Open Studio Test');
        await openDetails('.filters > summary');
        await type('#search-form [name=artist]','Open Studio');
        await type('#search-form [name=version]','Studio Take');
        await click('#search-form button[type=submit]');
        await waitText('.results','Open Studio Test');
        const {shell} = require('electron');
        const openExternal = shell.openExternal;
        let resolveSource;
        const externalSource = new Promise(resolve=>{resolveSource=resolve;});
        shell.openExternal = async url=>{resolveSource(url);};
        try {
          await click('.results .result-row .external');
          const sourceUrl = await Promise.race([externalSource,wait(2500).then(()=>null)]);
          assert.equal(sourceUrl,'https://archive.org/details/guitarist-fixture');
          await expectView('music');
        } finally { shell.openExternal = openExternal; }
        await clickAction('edition:0');
        await waitText('.part-list','Gitaar 2');
        assert.equal(await evaluate("document.querySelector('.parts-wrap .lead').textContent"),'Open Studio Test');
        await clickAction('cancel-part');
        await waitText('.work-header','Eerste omloop');
        await clickAction('view:music');
        await type('#search-form [name=version]','Live 2025');
        await click('#search-form button[type=submit]');
        await until(`Boolean(${get('[data-action="alternative:0"]')})`,'andere uitgave aangeboden');
        await clickAction('alternative:0');
        await waitText('.part-list','Open-Studio-Test.musicxml');
        const requestsBefore = report.requests.filter(url=>url.includes('/download/')).length;
        await clickAction('part:0');
        await until(dialogOpen,'toestemming andere uitgave');
        await click('dialog button[value=cancel]');
        await until(`!${dialogOpen}`,'andere uitgave geannuleerd');
        assert.equal(report.requests.filter(url=>url.includes('/download/')).length,requestsBefore);
        await clickAction('part:0');
        await click('dialog button[value=use]');
        await waitText('.part-list','Gitaar 2');
        assert.equal(report.requests.filter(url=>url.includes('/download/')).length,requestsBefore+1);
        await clickAction('cancel-part');
        await waitText('.work-header','Eerste omloop');
        await clickAction('view:parts');
        await clickAction('part:0');
        await expectView('edit');
      });

      await step('Maatselectie, indeling, beide herstelknoppen, zoom en pagina',async()=>{
        await click('#sheet [data-select-measure="1"]');
        assert.equal(await evaluate("document.querySelector('.music-bar[data-selected]').dataset.measureIndex"),'1');
        await openEditorWindow('layout');
        await changeLayout('layout',{measuresPerLine:2});
        assert.equal(await selectLayoutMeasure(2),1);
        await changeLayout('layout-line',{count:1});
        assert.equal(await evaluate(`${get('#sheet .music-line[data-row-start="0"]')}.children.length`),1);
        await selectLayoutMeasure(1);
        await clickAction('reset-line');
        await until(`!${get('#sheet .music-line[data-row-start="1"]')}`,'de regel is hersteld');
        await changeLayout('layout-page',{page:1,count:1});
        await until("document.querySelectorAll('#sheet .paper').length>1",'blad in meerdere pagina’s');
        assert.equal(await evaluate("document.querySelector('#sheet .paper .music-lines').children.length"),1);
        await closeEditorWindow();
        await selectValue('#page-select','2');
        assert.equal(await evaluate(`${get('#page-select')}.value`),'2');
        await selectValue('#page-select','1');
        assert.equal(await evaluate(`${get('#page-select')}.value`),'1');
        await openEditorWindow('layout');
        await until(`${get('[data-form="layout-page"] [name="page"]')}.value === '1'`,'Pagina 1 staat in het opmaakformulier');
        await clickAction('reset-page');
        await until("document.querySelector('#sheet .paper .music-lines').children.length>1",'Pagina 1 gebruikt weer de algemene verdeling');
        await closeEditorWindow();
        for (const level of ['large','actual','fit']) {
          await selectValue('#zoom',level);
          assert.ok(await evaluate(`${get('#sheet .paper')}.style.zoom`));
        }
        assert.equal(await evaluate("document.querySelectorAll('#sheet .music-bar').length"),8);
      });

      await step('Speelaanwijzing, passage en alle walkdowndialoogknoppen',async()=>{
        await openDetails('#tool-panel details:has([data-form="annotation"]) > summary');
        await inputForm('annotation','measure','2');
        await inputForm('annotation','text','Collectief');
        await inputForm('annotation','section','A');
        await submit('annotation');
        await waitText('#sheet [data-measure-index="1"]','Collectief');
        await openDetails('#tool-panel details:has([data-form="range"]) > summary');
        await inputForm('range','scope','range');
        await inputForm('range','first','2');
        await inputForm('range','last','3');
        await submit('range');
        await waitText('#notice','Bewerking bijgewerkt');
        assert.equal(await evaluate(`${get('[data-form="range"] [name=scope]')}.value`),'range');
        await clickAction('undo');
        assert.equal(await evaluate(`${get('[data-form="range"] [name=scope]')}.value`),'all');
        await openDetails('#tool-panel details:has(#walkdown-search) > summary');
        await clickAction('walkdown-pick');
        await click('#sheet [data-select-measure="4"]');
        await click('#sheet [data-select-measure="5"]');
        assert.equal(await evaluate(`${get('#walkdown-search [name=first]')}.value`),'5');
        assert.equal(await evaluate(`${get('#walkdown-search [name=last]')}.value`),'6');
        await walkdownInput('walkdownGenre','blues');
        await walkdownInput('walkdownBasis','chords');
        await submitWalkdown();
        await waitText('.walkdowns','Bb7 → Gm7');
        assert.equal(await evaluate(`document.querySelectorAll('.walkdown').length`),1);
        await chooseWalkdown();
        await until(dialogOpen,'walkdowndialoog');
        await until(`Boolean(${get('#walkdown-preview .engraving.tab svg')})`,'voorvertoning van de tweede passage');
        await click('#audition');
        await click('dialog button[value=cancel]');
        await until(`!${dialogOpen}`,'walkdownvoorbeeld sluiten');
        await chooseWalkdown();
        await click('dialog button[value=skip]');
        await waitText('.walkdowns','Overgeslagen');
        await clickAction('walkdown-clear');
        await until("document.querySelectorAll('.walkdown, [data-walkdown-range]').length === 0",'Geen vastgehouden zoekresultaten of gemarkeerd bereik');
      });

      await step('Kaderselectie en plaatselijke greepinstellingen',async()=>{
        const points=await evaluate(`(() => {
          const tags=[...document.querySelectorAll('#sheet .music-line')].find(line=>line.querySelectorAll('[data-chord-beat]').length>=2)?.querySelectorAll('[data-chord-beat]');
          if(!tags)return null;
          tags[0].scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
          const a=tags[0].getBoundingClientRect(),b=tags[1].getBoundingClientRect();
          const x=Math.round(a.left-5),y=Math.round(Math.min(a.top,b.top)-3);
          const hit=document.elementFromPoint(x,y);
          if(!hit?.closest('.paper')||hit.closest('button'))return null;
          return {x,y,toX:Math.round(b.right+3),toY:Math.round(Math.max(a.bottom,b.bottom)+2)};
        })()`);
        assert.ok(points,'Vrij startpunt naast de akkoorden.');
        const cdp=win.webContents.debugger;
        await cdp.sendCommand('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,x:points.x,y:points.y});
        await cdp.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',buttons:1,x:points.toX,y:points.toY});
        await cdp.sendCommand('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,x:points.toX,y:points.toY});
        await until("document.querySelectorAll('#sheet [data-chord-beat][aria-pressed=true]').length>=2",'meerdere akkoorden gekaderd');
        assert.equal(await evaluate("Boolean(document.querySelector('.selection-box'))"),false);
        await inputForm('chord-settings','family','shell');
        await inputForm('chord-settings','neckPosition','5');
        await click('[data-form="chord-settings"] [name=inversions]');
        await submit('chord-settings');
        await waitText('#notice','Bewerking bijgewerkt');
        await clickAction('clear-selection');
        assert.equal(await evaluate("document.querySelectorAll('#sheet [data-chord-beat][aria-pressed=true]').length"),0);
      });

      await step('Speelknop, stopknop, oefensuggestie en geannuleerde uitvoer',async()=>{
        await click('.work-actions [data-action="view:practice"]');
        await inputForm('practice','firstMeasure','1');
        await inputForm('practice','lastMeasure','2');
        await inputForm('practice','loops','12');
        await inputForm('practice','mode','metronome');
        await click('#practice-form [name="click"]');
        await click('#practice-form [name="backing"]');
        await click('#practice-form [name="headphones"]');
        await click('#practice-run');
        await until("!document.querySelector('#practice-stop').disabled",'stopknop beschikbaar');
        await clickAction('practice-stop');
        await waitText('#notice','Oefening gestopt.');
        const suggestionProject=path.join(output,'oefensuggestie.guitarist');
        const seeded=JSON.parse(await txt(project));
        const attempt={ partId:seeded.partId,firstMeasure:1,lastMeasure:4,bpm:120,mode:'score',matched:2,different:1,missed:0,uncertain:0,
          issues:[{measure:3,different:1}] };
        seeded.practice={ ...seeded.practice,firstMeasure:1,lastMeasure:4,bpm:120,mode:'score',attempts:[attempt,attempt] };
        await fsp.writeFile(suggestionProject,JSON.stringify(seeded),'utf8');
        openQueue.push(suggestionProject);
        await clickAction('open-project');
        await until(dialogOpen,'onbewaarde oefeninstellingen');
        await click('dialog button[value=cancel]');
        await until(`!${dialogOpen}`,'huidig project behouden');
        openQueue.push(suggestionProject);
        await clickAction('open-project');
        await until(dialogOpen,'project opnieuw openen');
        await click('dialog button[value=open]');
        await waitText('#notice','Project geopend.');
        await clickAction('view:practice');
        await clickAction('practice-suggestion');
        assert.equal(await evaluate(`${get('#practice-form [name=firstMeasure]')}.value`),'3');
        assert.equal(await evaluate(`${get('#practice-form [name=bpm]')}.value`),'102');
        await waitText('#project-state','Niet opgeslagen');
        await clickAction('view:output');
        await click('.sheet-warnings > summary');
        assert.equal(await evaluate(`${get('.sheet-warnings')}.open`),true);
        for (const id of ['export-pdf','export-xml','export-midi','save-project']) {
          await clickAction(id);
          await until("!document.querySelector('#busy-status')",`${id} keert terug na annuleren`);
          await waitText('#notice','geannuleerd');
        }
      });

      await step('Globale speelinstellingen wijzigen ritme en greep op het blad en in het project',async()=>{
        await clickAction('view:edit');
        await expectView('edit');
        await openDetails('#tool-panel details:nth-of-type(1) > summary');
        const readFirstTab = () => evaluate(`${get('#sheet .music-bar[data-measure="1"] .engraving.tab svg')}.dataset.rhythmicPositions`);
        const baseline = await readFirstTab();
        for (const [name,value] of Object.entries({ mode:'accompaniment',targetKey:'C',tempo:'108',family:'shell',tuning:'drop-d',capo:'2',neckPosition:'5' })) {
          await inputForm('edit-settings',name,value);
        }
        const inversion = '[data-form="edit-settings"] [name="inversions"]';
        if (!await evaluate(`${get(inversion)}.checked`)) await click(inversion);
        await submit('edit-settings');
        await waitText('.work-header','· C · 108 BPM');
        assert.notEqual(await readFirstTab(),baseline,'De wijziging van speelinstellingen heeft een zichtbare andere greep opgeleverd.');
        const arrangement = path.join(output,'andere-stemming-en-grepen.guitarist');
        saveQueue.push(arrangement);
        await clickAction('save-project');
        await waitText('#notice',path.basename(arrangement));
        const {settings} = JSON.parse(await txt(arrangement));
        const { mode,targetKey,tempo,family,tuning,capo,neckPosition,inversions } = settings;
        assert.deepEqual({ mode,targetKey,tempo,family,tuning,capo,neckPosition,inversions },
          { mode:'accompaniment',targetKey:'C',tempo:108,family:'shell',tuning:'drop-d',capo:2,neckPosition:5,inversions:true });
        await clickAction('undo');
        await waitText('.work-header','· Bb · 84 BPM');
        assert.equal(await readFirstTab(),baseline,'Ongedaan maken herstelt de oorspronkelijke greep en timing.');
      });

      await step('Een eigen oefenritme, tempowissel en invoervertraging valideren en bewaren',async()=>{
        await clickAction('view:practice');
        await expectView('practice');
        for (const [name,value] of Object.entries({ mode:'manual',firstMeasure:'1',lastMeasure:'1',bpm:'240',loops:'2',latencyMs:'-25' })) {
          await inputForm('practice',name,value);
        }
        const listening = '#practice-form [name="listen"]';
        if (await evaluate(`${get(listening)}.checked`)) await click(listening);
        await openDetails('#practice-form details > summary');
        await inputForm('practice','manual','3 1');
        await click('#practice-run');
        await waitText('#notice','oplopend vanaf 1');
        assert.equal(await evaluate(`${get('#practice-stop')}.disabled`),true,'Ongeldige timing begint geen oefening.');
        await inputForm('practice','manual','1 2.5 4');
        await inputForm('practice','tempoEdits','1:300');
        await click('#practice-run');
        await waitText('#practice-position','Maat 1');
        await waitText('#notice','Oefening afgerond.');
        const trial = path.join(output,'handmatig-ritme.guitarist');
        saveQueue.push(trial);
        await clickAction('save-project');
        await waitText('#notice',path.basename(trial));
        const {practice} = JSON.parse(await txt(trial));
        const {mode,manual,latencyMs,tempoEdits,loops} = practice;
        assert.deepEqual({mode,manual,latencyMs,tempoEdits,loops},{mode:'manual',manual:'1 2.5 4',latencyMs:-25,tempoEdits:[{measure:1,bpm:300}],loops:2});
      });

      await step('Titel, ondertitel, bladstijl en akkoordgrepen zichtbaar aanpassen',async()=>{
        await clickAction('view:output');
        await expectView('output');
        await openEditorWindow('dimensions');
        const notes = '#sheet-layout [name="showNotes"]', tab = '#sheet-layout [name="showTab"]';
        if (!await evaluate(`${get(notes)}.checked`)) await click(notes);
        if (!await evaluate(`${get(tab)}.checked`)) await click(tab);
        await openEditorWindow('style');
        await typeAndCommit('[data-form="sheet"] [name="title"]','Proefblad voor de band','Tab');
        await waitText('#sheet .paper-head h2','Proefblad voor de band');
        await typeAndCommit('[data-form="sheet"] [name="subtitle"]','Instructie voor versie twee','Enter');
        await waitText('#sheet .paper-subtitle','Instructie voor versie twee');
        await waitText('#editor-preview','Instructie voor versie twee');
        await change('[data-form="sheet"] [name="sheetStyle"]','classical');
        await until(`${get('#sheet .paper')}.classList.contains('theme-classical')`,'de klassieke stijl wordt toegepast');
        await change('[data-form="sheet"] [name="chordGripDisplay"]','both');
        await change('[data-form="sheet"] [name="chordGripPlacement"]','below');
        await change('[data-form="sheet"] [name="legendOrder"]','alphabetical');
        await until(`document.querySelectorAll('#sheet [data-legend-chord]').length > 1`,'er verschijnt een overzicht van de gitaarakkoorden');
        const legends = await evaluate("[...document.querySelectorAll('#sheet [data-legend-chord]')].map(element=>element.dataset.legendChord)");
        assert.deepEqual(legends,[...legends].sort((a,b)=>a.localeCompare(b,'nl')));
        await closeEditorWindow();
      });
    }

    const omrFile = process.argv.find(item => item.startsWith('--smoke-scan='))?.slice(13);
    if (omrFile) await step('Originele PDF via lokale Audiveris naar partijkeuze en PDF', async () => {
      assert.ok(path.isAbsolute(omrFile) && path.extname(omrFile).toLowerCase() === '.pdf');
      await clickAction('view:music');
      openQueue.push(omrFile);
      await clickAction('open');
      await until('Boolean(document.querySelector("dialog[open] [name=pages]"))','paginakeuze');
      await type('dialog [name=pages]','1');
      await click('dialog button[value=scan]');
      await until('Boolean(document.querySelector(".part-card:not(:disabled)"))','noten herkend',150000);
      await click('.part-card:not(:disabled)');
      await until('Boolean(document.querySelector("#sheet .paper, .modal[open] button[value=open]"))','partijkeuze is verwerkt');
      if (await evaluate('Boolean(document.querySelector(".modal[open] button[value=open]"))')) await click('.modal button[value=open]');
      await until('Boolean(document.querySelector("#sheet .paper"))','herkende partij gegraveerd');
      await waitText('#sheet','Herkenningsconcept');
      await clickAction('view:output');
      const target = path.join(output,'herkende-gitaarpartij.pdf');
      saveQueue.push(target);
      await clickAction('export-pdf');
      await waitText('#notice','herkende-gitaarpartij.pdf');
      assert.equal((await fsp.readFile(target)).subarray(0,5).toString(),'%PDF-');
    });
    report.status = 'passed';
  } catch (error) { report.status = 'failed'; report.failure = error.stack; console.error(error); }
  finally {
    if (win.webContents.debugger.isAttached()) win.webContents.debugger.detach();
    await record();
    console.log(`${report.status} ${output}`);
  }
  return report.status === 'passed' ? 0 : 1;
}

async function printedPdf(app, filename, {inkRegions=[]}={}) {
  const load = app.isPackaged ? createRequire(path.join(process.resourcesPath,'pdf-runtime','package.json')) : require;
  const pdfjs = load.resolve('pdfjs-dist/legacy/build/pdf.mjs');
  const { getDocument } = await import(pathToFileURL(pdfjs).href);
  const data = new Uint8Array(await fsp.readFile(filename));
  const file = { bytes:data.byteLength, sha256:digest(data) };
  const task = getDocument({ data,disableFontFace:true,useSystemFonts:false,stopAtErrors:true,verbosity:0 });
  try {
    const document = await task.promise;
    const pages = [];
    const textGeometry = [];
    const glyphInk = [];
    for (let index = 1; index <= document.numPages; index++) {
      const page = await document.getPage(index);
      const text = await page.getTextContent();
      pages.push(text.items.flatMap(item => item.str ? [item.str] : []));
      textGeometry.push(text.items.flatMap(item=>item.str ? [{text:item.str,width:item.width,height:item.height,transform:item.transform}] : []));
      const regions=inkRegions.filter(region=>region.page===index);
      if(regions.length){
        const {createCanvas}=load('@napi-rs/canvas');
        const viewport=page.getViewport({scale:4/3});
        const canvas=createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height));
        const context=canvas.getContext('2d');
        await page.render({canvasContext:context,viewport}).promise;
        for(const region of regions){
          const x=Math.max(0,Math.floor(region.x)), y=Math.max(0,Math.floor(region.y));
          const width=Math.min(canvas.width-x,Math.ceil(region.width)), height=Math.min(canvas.height-y,Math.ceil(region.height));
          assert.ok(width>0&&height>0,'Het symbool ligt binnen de uitgevoerde PDF-pagina.');
          const {data}=context.getImageData(x,y,width,height);
          let pixels=0;
          for(let offset=0;offset<data.length;offset+=4) if(data[offset+3]>0&&data[offset]+data[offset+1]+data[offset+2]<650) pixels++;
          glyphInk.push({...region,pixels});
        }
      }
    }
    return { pages, textGeometry, ...(inkRegions.length?{glyphInk}:{}), ...file };
  } finally { await task.destroy(); }
}

async function runSheetEditor({ app, report, editorInput, openQueue, saveQueue, evaluate, until, click, type, change, changeLayout, pressKey, typeAndCommit, step, picture, waitText, clickAction, get,
  editorDialog,openEditorWindow,closeEditorWindow,selectLayoutMeasure }) {
  assert.ok(path.isAbsolute(editorInput) && path.extname(editorInput).toLowerCase()==='.guitarist');
  const sourceBytes = await fsp.readFile(editorInput);
  const source = JSON.parse(sourceBytes);
  const model = verifyOriginalPdfScore({id:'baby',name:'Baby brown C met modulaties.pdf',sha256:'8c2a527cb51ebc1a031c3bb738beddf71eaeecc496eb02996b10acd7e595472a',pages:[1,2]},source);
  const bar = '#sheet .music-bar[data-measure="67"]';
  const layout = name => `#sheet-layout [name="${name}"]`;
  const measureButton = measure => `#sheet [data-select-measure="${measure-1}"]`;
  const form = name => `[data-form="${name}"]`;
  const formField = (formName,name) => `${form(formName)} [name="${name}"]`;
  const details = report.editor = { sourceSha256:digest(sourceBytes), pages:[], model:{ measures:model.measures,notes:model.notes,chords:model.chords.length } };
  const allMeasures = Array.from({length:model.measures},(_,index)=>index+1);
  const expectedNotes = [[0,69,.5],[.5,66,.5],[1.5,69,.5],[3.5,62,.5]];
  const stepView = () => openEditorWindow('dimensions');
  const measureWindow = `${editorDialog}[data-sheet-window="measures"]`;
  const preview = '#editor-preview[data-editor-preview]';
  async function setValue(selector,value) {
    await change(selector,value);
    await evaluate('new Promise(resolve=>setTimeout(resolve,0))');
  }
  const editorUndo = () => click(`${editorDialog} [data-action="undo"]`);
  async function chooseSheetElement(selector) {
    await closeEditorWindow();
    await click(selector);
    await until(`Boolean(${get(measureWindow)})`,'het maatvenster is geopend vanuit het blad');
  }
  async function structureControls() {
    await openEditorWindow('measures');
    const summary = `${measureWindow} details:has([data-form="measure-markup"]) > summary`;
    if (await evaluate(`${get(summary)} && !${get(summary)}.parentElement.open`)) await click(summary);
  }
  async function applyForm(formName,values) {
    for (const [name,value] of Object.entries(values)) await type(formField(formName,name),String(value));
    await click(`${form(formName)} button[type="submit"]`);
  }
  async function openProject(filename) {
    await closeEditorWindow();
    openQueue.push(filename);
    await clickAction('open-project');
    await until(`Boolean(${get('.modal[open] button[value=open]')}) || ${get('#notice')}?.textContent.includes('Project geopend.')`,'project geopend of bevestiging');
    if (await evaluate(`Boolean(${get('.modal[open] button[value=open]')})`)) await click('.modal button[value=open]');
    await waitText('.work-header h1',model.title);
    await clickAction('view:output');
    await until(`Boolean(${get(bar)})`,'maat 67 op het blad');
  }
  async function save(actionName,name) {
    await closeEditorWindow();
    const filename = path.join(output,name);
    saveQueue.push(filename);
    await clickAction(actionName);
    await waitText('#notice',name);
    return filename;
  }
  async function sheet() {
    const view = await evaluate(`(() => {
      const target = ${get('#sheet')};
      return { pageCount:target.querySelectorAll('.paper').length,
        measures:[...target.querySelectorAll('.music-bar')].map(node=>Number(node.dataset.measure)),
        staff:target.querySelectorAll('.engraving.staff').length,
        tab:target.querySelectorAll('.engraving.tab').length,
        chords:[...target.querySelectorAll('[data-chord-beat]')].map(node=>[Number(node.dataset.chordBeat),node.textContent]),
        rowsBeforeFooter:[...target.querySelectorAll('.paper')].every(page=>[...page.querySelectorAll('.music-line')].every(row=>
          row.getBoundingClientRect().bottom <= page.querySelector('.paper-foot').getBoundingClientRect().top + 1)),
        noBlankPages:[...target.querySelectorAll('.paper')].every(page=>Boolean(page.querySelector('.music-line,.chord-legend'))) };
    })()`);
    assert.deepEqual(view.measures,allMeasures,'Elke bestaande maat verschijnt precies één keer in bronvolgorde.');
    assert.ok(view.rowsBeforeFooter,'Muziekregels en voettekst overlappen nergens.');
    assert.ok(view.noBlankPages,'De pagina-indeling maakt geen lege pagina’s.');
    return view;
  }
  async function dimensions() {
    return evaluate(`(() => {
      const measure = ${get(bar)}, paper=measure.closest('.paper'), row=measure.closest('.music-line');
      return { noteScale:Number(measure.querySelector('.engraving.staff svg').dataset.noteScale),
        rowWidth:parseFloat(getComputedStyle(row).width), chordFont:parseFloat(getComputedStyle(measure.querySelector('[data-chord-beat]')).fontSize),
        headerFont:parseFloat(getComputedStyle(paper.querySelector('.paper-head p')).fontSize) };
    })()`);
  }
  async function playedPitches() {
    const byVoice = await evaluate(`(() => {
      const measure = ${get(bar)};
      const positions = kind => JSON.parse(measure.querySelector('.engraving.'+kind+' svg').dataset.rhythmicPositions);
      return { staff:positions('staff'), tab:positions('tab') };
    })()`);
    const open = [64,59,55,50,45,40];
    const notes = (data, midi) => data.flatMap(({beat,duration,notes}) => notes.map(note => [beat - 261.5,midi(note),duration]));
    const staff = notes(byVoice.staff, midi => midi);
    assert.deepEqual(notes(byVoice.tab, ([string,fret]) => open[string - 1]+fret),staff,'TAB en notenbalk houden dezelfde toonhoogte en duur.');
    return staff;
  }
  async function verifyPdf(name,expectedPages,editedChord,{ chordOnly = false, annotation = '' } = {}) {
    const filename = await save('export-pdf',name);
    const pdf = await printedPdf(app,filename);
    assert.equal(pdf.pages.length,expectedPages,'Het PDF-bestand heeft hetzelfde aantal pagina’s als het blad.');
    assert.ok(pdf.pages.every(page=>page.join('').includes(model.title)),'Iedere PDF-pagina bevat de titel boven de muziek.');
    assert.ok(pdf.pages.flat().some(text=>text.includes(editedChord)),`De PDF bevat ${editedChord}.`);
    if (annotation) assert.ok(pdf.pages.some(page=>page.join('').includes(annotation)),'De muzikale aanwijzing verschijnt in de PDF.');
    if (chordOnly) {
      const labels = new Set(pdf.pages.flat().map(text=>text.trim()).filter(text=>/^\d+$/.test(text)).map(Number));
      assert.deepEqual(allMeasures.filter(label=>!labels.has(label)),[],'De PDF toont alle maatnummers uit het volledige stuk.');
    }
    const {pages,textGeometry,...file} = pdf;
    details.pages.push({name,pageCount:pages.length,...file});
    return pdf;
  }

  if (!process.argv.includes('--audit-sizes-only')) {
  await step('Gecorrigeerde Baby Brown openen en alle maten in de bladeditor tonen',async()=>{
    await openProject(editorInput);
    const initial = await sheet();
    assert.deepEqual([initial.staff,initial.tab,initial.chords.length],[81,81,110]);
    assert.deepEqual(await playedPitches(),expectedNotes);
  });
  await step('De vier bewerkingsvensters tonen een leesbare voorvertoning en sluiten met Escape of Sluiten',async()=>{
    for (const name of ['layout','dimensions','style','measures']) {
      await openEditorWindow(name);
      await until(`Boolean(${get(`${preview} .music-bar`)})`,`het venster ${name} toont muziek uit Baby Brown`);
      assert.equal(await evaluate(`document.querySelectorAll('${editorDialog}').length`),1);
      assert.ok(await evaluate(`Boolean(${get(`${editorDialog} h2`)}?.textContent.trim())`),'Het venster heeft een duidelijke titel.');
      assert.ok(await evaluate(`(() => {const ids=[...document.querySelectorAll('[id]')].map(node=>node.id);return new Set(ids).size===ids.length;})()`),'Het voorbeeld heeft geen dubbele element-ID’s met de partituur.');
      if (name === 'layout') {
        assert.equal(await evaluate(`${get('#layout-help')}.open`),false,'De uitleg laat bij openen ruimte voor de partituur.');
        await click('#layout-help > summary');
        assert.equal(await evaluate(`${get('#layout-help')}.open`),true);
        const marginMarker = '#editor-diagram [data-editor-focus="layout:margin"]';
        const input = formField('layout','margin');
        const original = await evaluate(`${get(input)}.value`);
        assert.equal(original,'13.2','De marge wordt in millimeters getoond.');
        await click(marginMarker);
        await until("document.activeElement?.name === 'margin'",'de marge in de illustratie brengt de cursor naar het juiste veld');
        await until(`Boolean(${get(`${preview} [data-layout-guide="margin"]`)}?.getClientRects().length)`,'de margelinformatie wordt op het werkelijke papier gemarkeerd');
        await typeAndCommit(input,18.5,'Enter');
        for (const paper of ['#sheet .paper',`${preview} .paper`]) {
          await until(`Math.abs(parseFloat(${get(paper)}?.style.getPropertyValue('--paper-margin'))-70)<0.5`,'de nieuwe marge verschijnt direct in beide bladen');
        }
        await typeAndCommit(input,original,'Tab');
        await until(`Math.abs(parseFloat(${get('#sheet .paper')}?.style.getPropertyValue('--paper-margin'))-50)<0.5`,'Tab herstelt de getypte oorspronkelijke marge');
        const gapInput = formField('layout','systemGap');
        const gap = await evaluate(`${get(gapInput)}.value`);
        assert.equal(gap,'4.0');
        await click('#editor-diagram [data-editor-focus="layout:systemGap"]');
        await until(`Boolean(${get(`${preview} [data-layout-guide="systemGap"]`)}?.getClientRects().length)`,'de regelafstand krijgt een eigen aanduiding');
        await typeAndCommit(gapInput,4.8,'Enter');
        await until(`Math.abs(parseFloat(${get(`${preview} .paper`)}?.style.getPropertyValue('--system-gap'))-18)<0.5`,'Enter stelt de regelafstand in millimeters in');
        await picture('dialoog-indeling.png');
        await typeAndCommit(gapInput,gap,'Tab');
        await until(`Math.abs(parseFloat(${get('#sheet .paper')}?.style.getPropertyValue('--system-gap'))-15)<0.5`,'Tab herstelt de oorspronkelijke regelafstand');
        await pressKey('Escape');
        await until(`!${get(editorDialog)}`,'Escape sluit het venster');
      } else {
        const hotspots = { dimensions:['sheet-layout:noteSize','noteSize'],style:['sheet:sheetStyle','sheetStyle'],measures:['measure-markup:breakMark','breakMark'] };
        const [target,nameInForm] = hotspots[name];
        if (name === 'dimensions') {
          assert.equal(await evaluate(`${get('#dimensions-help')}.open`),false,'De afmetingenuitleg staat bij openen ingeklapt.');
          await click('#dimensions-help > summary');
        }
        await click(`#editor-diagram [data-editor-focus="${target}"]`);
        await until(`document.activeElement?.name === ${JSON.stringify(nameInForm)}`,'het gekozen gebied in de illustratie opent de juiste instelling');
        await picture(`dialoog-${name}.png`);
        await closeEditorWindow();
      }
      await until(`document.activeElement === ${get(`[data-action="sheet-dialog:${name}"]`)}`,'de focus keert terug naar de knop die het venster opende');
    }
  });
  await step('Baby Brown pagina 7 toont en bewerkt de bestaande regel 66–68',async()=>{
    const visiblePage = '#page-select';
    const page = formField('layout-page','page');
    const count = formField('layout-line','count');
    const selected = `${preview} .music-line[data-layout-selected]`;
    const lineRows = selector => evaluate(`([...document.querySelectorAll(${JSON.stringify(selector)})].map(row=>
      [...row.querySelectorAll('.music-bar')].map(bar=>Number(bar.dataset.measure))))`);
    const initial = await pageLayout();
    const actualRows = [[62,63,64,65],[66,67,68],[69,70,71,72]];
    assert.deepEqual(initial[6].rows,actualRows,'De originele zetting op pagina 7 bevat maat 67 in de tweede regel.');
    await setValue(visiblePage,7);
    await openEditorWindow('layout');
    assert.equal(await evaluate(`${get(page)}.value`),'7');
    assert.equal(await evaluate(`${get(formField('layout-page','count'))}.value`),'3');
    await waitText('#layout-page-state','Volgt de standaardindeling');
    assert.deepEqual(await lineRows(`${preview} .music-line`),actualRows,'De indelingsweergave toont precies de gekozen pagina.');
    await clickAction('layout-page:next');
    await until(`${get(`${preview} .paper`)}.dataset.previewPage === '8'`,'de volgende pagina verschijnt in de voorvertoning');
    assert.equal(await evaluate(`${get(visiblePage)}.value`),'8');
    await clickAction('layout-page:previous');
    await until(`${get(`${preview} .paper`)}.dataset.previewPage === '7'`,'het voorbeeld is terug op pagina 7');
    const secondRow = `${preview} .music-line[data-row-start="65"]`;
    await evaluate(`${get(secondRow)}.focus()`);
    await pressKey('Enter');
    await until(`${get(secondRow)}?.getAttribute('aria-pressed') === 'true'`,'de tweede regel kan ook met het toetsenbord worden gekozen');
    assert.equal(await selectLayoutMeasure(67),66,'Een klik op maat 67 kiest de regel die begint bij maat 66.');
    await waitText('#layout-selected-line','66–68');
    await waitText('#layout-line-state','Volgt de standaardindeling');
    assert.deepEqual(await lineRows(selected),[[66,67,68]],'Alle drie de maten in de bestaande regel lichten op.');
    assert.equal(await evaluate(`${get(count)}.value`),'3','Het veld toont het werkelijke aantal maten naast elkaar.');

    await clickAction('layout-preview:page');
    await until(`${get('[data-action="layout-preview:page"]')}.getAttribute('aria-pressed') === 'true'`,'de hele pagina is gekozen');
    const pageZoom = await evaluate(`Number(${get(`${preview} .paper`)}.style.zoom)`);
    await clickAction('layout-preview:width');
    const widthZoom = await evaluate(`Number(${get(`${preview} .paper`)}.style.zoom)`);
    assert.ok(pageZoom > 0 && widthZoom >= pageZoom,'Paginabreedte verkleint het blad niet ten opzichte van de hele pagina.');
    assert.equal(await evaluate(`${get('[data-action="layout-preview:width"]')}.getAttribute('aria-pressed')`),'true');
    await clickAction('layout-preview:page');
    await until(`${get('[data-action="layout-preview:page"]')}.getAttribute('aria-pressed') === 'true'`,'de hele pagina past opnieuw in het venster');
    await picture('pagina-indeling-baby-brown-maat67.png');

    await typeAndCommit(count,4,'Enter');
    await waitText('#layout-selected-line','66–69');
    await waitText('#layout-line-state','Eigen instelling');
    assert.deepEqual(await lineRows(selected),[[66,67,68,69]],'Maat 69 schuift zichtbaar naar de gekozen regel.');
    const lengthened = await pageLayout();
    orderedBars(lengthened);
    assert.deepEqual(lengthened[6].rows.slice(0,2),[actualRows[0],[66,67,68,69]]);
    assert.ok(await evaluate(`(() => {const selected=${get(selected)},paper=selected.closest('.paper');const r=selected.getBoundingClientRect(),p=paper.getBoundingClientRect();return r.left>=p.left&&r.right<=p.right;})()`),'De verkleinde regel blijft op het papier.');
    await wait(150);
    await picture('pagina-indeling-baby-brown-maten66-69.png');
    await click(`${editorDialog} [data-action="undo"]`);
    await waitText('#layout-selected-line','66–68');
    assert.deepEqual((await pageLayout()).map(item=>item.rows),initial.map(item=>item.rows));

    await typeAndCommit(count,2,'Tab');
    await waitText('#layout-line-state','Eigen instelling');
    const changed = await pageLayout();
    orderedBars(changed);
    assert.deepEqual(changed.slice(0,6).map(item=>item.rows),initial.slice(0,6).map(item=>item.rows));
    assert.deepEqual(changed[6].rows.slice(0,2),[actualRows[0],[66,67]],'De bestaande regel verandert vanaf maat 66, ook als op 67 is geklikt.');
    assert.deepEqual(await lineRows(`${preview} .music-line`),changed[6].rows);
    await clickAction('reset-line');
    await waitText('#layout-line-state','Volgt de standaardindeling');
    assert.deepEqual((await pageLayout()).map(item=>item.rows),initial.map(item=>item.rows));

    await selectLayoutMeasure(67);
    await setValue(formField('layout-line','breakMeasure'),66);
    await clickAction('layout-break');
    const withBreak = await pageLayout();
    orderedBars(withBreak);
    assert.deepEqual(withBreak[6].rows.slice(0,2),[actualRows[0],[66]],'Een expliciete breuk kan maat 67 op de volgende regel zetten.');
    assert.equal(withBreak[6].rows[2]?.[0],67,'De volgende regel begint nu bij maat 67.');
    await selectLayoutMeasure(67);
    await clickAction('remove-layout-break');
    assert.deepEqual((await pageLayout()).map(item=>item.rows),initial.map(item=>item.rows));
    details.pageSevenLayout = {initial:actualRows,afterLengthening:lengthened[6].rows,afterShortening:changed[6].rows,afterBreak:withBreak[6].rows,pageZoom,widthZoom};
    await closeEditorWindow();
    await setValue(visiblePage,1);
  });
  await step('Notenbalk, tablatuur en akkoorden afzonderlijk zichtbaar maken',async()=>{
    await stepView();
    await click(layout('showNotes'));
    let view = await sheet();
    assert.deepEqual([view.staff,view.tab,view.chords.length],[0,81,110]);
    await click(layout('showChords'));
    view = await sheet();
    assert.deepEqual([view.staff,view.tab,view.chords.length],[0,81,0]);
    await click(layout('showNotes'));
    await click(layout('showTab'));
    view = await sheet();
    assert.deepEqual([view.staff,view.tab,view.chords.length],[81,0,0]);
    await click(layout('showChords'));
    await click(layout('showNotes'));
    view = await sheet();
    assert.deepEqual([view.staff,view.tab,view.chords.length],[0,0,110]);
  });
  await step('Het volledige akkoordenschema verdelen en naar één, twee en drie PDF-pagina’s afdrukken',async()=>{
    for (const target of [1,2,3]) {
      await stepView();
      await setValue(layout('fitPages'),target);
      const view = await sheet();
      assert.equal(view.pageCount,target);
      assert.equal(view.chords.length,110);
      await verifyPdf(`Baby Brown - ${target} pagina${target===1?'':'s'}.pdf`,target,'D7',{chordOnly:true});
    }
    await stepView();
    await setValue(layout('fitPages'),0);
    await click(layout('showNotes'));
    await click(layout('showTab'));
  });
  await step('Notengrootte, balkbreedte en tekst onafhankelijk in het drukbeeld wijzigen',async()=>{
    await stepView();
    const before = await dimensions();
    await setValue(layout('noteSize'),120);
    await setValue(layout('staffWidth'),85);
    await setValue(layout('textSize'),125);
    const after = await dimensions();
    assert.ok(after.noteScale > before.noteScale,'De SVG gebruikt de grotere noteninstelling.');
    assert.ok(after.rowWidth < before.rowWidth,'De notenregel is smaller.');
    assert.ok(after.chordFont > before.chordFont && after.headerFont > before.headerFont,'Akkoord en tekst zijn zichtbaar groter.');
    details.dimensions = {before,after};
    await sheet();
    await picture('bladeditor-opmaak.png');
    await setValue(layout('fitPages'),1);
    const dense = await sheet();
    if (dense.pageCount !== 1) await until(`Boolean(${get('.sheet-fit-status')}?.textContent.trim())`,'melding als dichte notatie meer dan één pagina nodig heeft');
    details.densePageCount = dense.pageCount;
    await setValue(layout('fitPages'),0);
    await closeEditorWindow();
  });
  await step('Een noot in maat 67 omhoog en omlaag zetten, exact instellen en ongedaan maken',async()=>{
    const selector = `${bar} .engraving.staff [data-note-id]`;
    const noteId = await evaluate(`${get(selector)}?.dataset.noteId`);
    assert.ok(noteId,'De eerste noot van maat 67 heeft een selecteerbaar doel.');
    const current = `${bar} .engraving.staff [data-note-id=${JSON.stringify(noteId)}]`;
    const selectNote = async()=>{
      if (!await evaluate(`Boolean(${get('#sheet-selection [data-form="note-pitch"]')})`)) await chooseSheetElement(current);
    };
    await chooseSheetElement(current);
    const pitch = '[data-form="note-pitch"] [name="pitch"]';
    const exact = async value => {
      await selectNote();
      await type(pitch,String(value));
      await click('[data-form="note-pitch"] button[type="submit"]');
    };
    await clickAction('note-step:1');
    assert.deepEqual(await playedPitches(),[[0,70,.5],...expectedNotes.slice(1)]);
    await selectNote();
    await clickAction('note-step:-1');
    assert.deepEqual(await playedPitches(),expectedNotes);
    await exact(68);
    const after = [[0,68,.5],...expectedNotes.slice(1)];
    assert.deepEqual(await playedPitches(),after);
    await editorUndo();
    assert.deepEqual(await playedPitches(),expectedNotes);
    await exact(68);
    assert.deepEqual(await playedPitches(),after);
    await clickAction('sheet-item-reset');
    await until(`Number(${get(pitch)}.value) === 69`,'Bron herstellen toont de oorspronkelijke toon');
    assert.deepEqual(await playedPitches(),expectedNotes);
    await exact(68);
    assert.deepEqual(await playedPitches(),after);
    details.note = {id:noteId,before:expectedNotes,after};
    await until(`Boolean(${get(`${preview} [data-note-id=${JSON.stringify(noteId)}]`)})`,'de bewerkte noot staat in de voorvertoning');
    await click(`${preview} .engraving.staff [data-note-id]:not([data-note-id=${JSON.stringify(noteId)}])`);
    assert.equal(await evaluate(`${get(pitch)}.value`),'66','Een andere noot in de voorvertoning wordt de actieve noot.');
    await picture('bladeditor-noot.png');
    await closeEditorWindow();
  });
  await step('Een akkoordsymbool in dezelfde maat vervangen en de rest van het stuk behouden',async()=>{
    const baseline = await sheet();
    await chooseSheetElement(`${bar} [data-chord-beat]`);
    const symbol = '[data-form="chord-symbol"] [name="symbol"]';
    await type(symbol,'zz-?');
    await click('[data-form="chord-symbol"] button[type="submit"]');
    await until(`Boolean(${get('[data-form="chord-symbol"] .sheet-edit-error')}?.textContent.trim())`,'foutmelding bij het ongeldige akkoord');
    assert.deepEqual((await sheet()).chords,baseline.chords,'Een ongeldig symbool tast de akkoorden niet aan.');
    await type(symbol,'Dmaj7');
    await click('[data-form="chord-symbol"] button[type="submit"]');
    await waitText(`${bar} [data-chord-beat]`,'Dmaj7');
    assert.deepEqual((await sheet()).chords,baseline.chords.map(([beat,symbol])=>[beat,beat===261.5?'Dmaj7':symbol]));
    await clickAction('sheet-item-reset');
    await waitText(`${bar} [data-chord-beat]`,'D7');
    assert.deepEqual((await sheet()).chords,baseline.chords);
    await type(symbol,'Dmaj7');
    await click('[data-form="chord-symbol"] button[type="submit"]');
    await waitText(`${bar} [data-chord-beat]`,'Dmaj7');
    assert.deepEqual(await playedPitches(),details.note.after,'De afzonderlijk bewerkte melodie blijft staan.');
    await picture('bladeditor-akkoord.png');
    await closeEditorWindow();
  });
  await step('Met Shift in beide richtingen selecteren vanaf hetzelfde maatnummer',async()=>{
    const shift = 8;
    const selected = () => evaluate("[...document.querySelectorAll('#sheet .music-bar[data-selected]')].map(node=>Number(node.dataset.measure))");
    await click(measureButton(67));
    await click(measureButton(64),shift);
    assert.deepEqual(await selected(),[64,65,66,67]);
    await click(measureButton(70),shift);
    assert.deepEqual(await selected(),[67,68,69,70],'Het oorspronkelijke ankernummer blijft 67 na wijziging van selectierichting.');
    await structureControls();
    assert.equal(await evaluate(`${get(formField('measure-markup','first'))}.value`),'67');
    assert.equal(await evaluate(`${get(formField('measure-markup','last'))}.value`),'70');
  });
  await step('Structuur en muzikale aanwijzing aan bestaande maten toevoegen',async()=>{
    await structureControls();
    const annotation = 'Collectief proef';
    await applyForm('measure-markup',{first:75,last:77,repeatStart:'on',repeatEnd:2,endBarline:'double',volta:'1',sectionLetter:'B',sectionName:'Refrein proef',text:annotation});
    await waitText('#sheet .music-bar[data-measure="75"]',annotation);
    await until(`Boolean(${get('#sheet .music-bar[data-measure="75"][data-repeat-start] .section-letter')})`,'beginherhaling en sectieletter in maat 75');
    await until(`Boolean(${get('#sheet .music-bar[data-measure="77"][data-double-barline][data-repeat-end="2"]')})`,'dubbele maatstreep met eindherhaling in maat 77');
    await until(`Boolean(${get('#sheet .volta-mark[data-volta="1"]')})`,'eerste alternatief in het blad');
    await applyForm('measure-markup',{first:73,last:73,beginBarline:'none',breakMark:'on'});
    await waitText('#sheet .music-bar[data-measure="73"]','Break');
    await waitText(preview,'Break');
    const before = await sheet();
    assert.equal(before.chords.length,110);
    details.structure = {first:75,last:77,annotation};
  });
  await step('Eén maattekst wissen zonder de herhaling en sectie te verliezen',async()=>{
    const first = '#sheet .music-bar[data-measure="75"]';
    const last = '#sheet .music-bar[data-measure="77"]';
    await closeEditorWindow();
    await click(measureButton(75));
    await structureControls();
    await click(formField('measure-markup','clearText'));
    await click(`${form('measure-markup')} button[type="submit"]`);
    assert.equal(await evaluate(`${get(first)}.textContent.includes(${JSON.stringify(details.structure.annotation)})`),false);
    assert.equal(await evaluate(`${get(first)}.hasAttribute('data-repeat-start')`),true);
    await waitText(`${first} .section-name`,'Refrein proef');
    await waitText(`${first} .section-letter`,'B');
    assert.equal(await evaluate(`${get(last)}.dataset.repeatEnd`),'2');
    assert.equal(await evaluate(`${get(last)}.hasAttribute('data-double-barline')`),true);
    await editorUndo();
    await waitText(first,details.structure.annotation);
    await setValue(formField('measure-markup','last'),77);
    await clickAction('measure-reset');
    await until(`!${get(first)}.querySelector('.section-letter') && !${get(last)}.hasAttribute('data-double-barline')`,'Bronmarkeringen zonder de toegevoegde sectie en dubbele maatstreep');
    assert.equal(await evaluate(`${get(first)}.textContent.includes(${JSON.stringify(details.structure.annotation)})`),false);
    await editorUndo();
    await waitText(first,details.structure.annotation);
  });
  await step('Bewerkingen bewaren, opnieuw openen en als PDF en MusicXML uitvoeren',async()=>{
    await stepView();
    await setValue(layout('fitPages'),3);
    const view = await sheet();
    const filename = await save('save-project','Baby Brown - bewerkt.guitarist');
    const saved = JSON.parse(await fsp.readFile(filename,'utf8'));
    assert.deepEqual(saved.score,source.score,'De bewerkingen worden boven op de originele bron opgeslagen.');
    assert.equal(saved.settings.fitPages,3);
    assert.equal(saved.settings.noteSize,120);
    assert.equal(saved.settings.staffWidth,85);
    assert.equal(saved.settings.textSize,125);
    assert.deepEqual(saved.settings.noteOverrides,[{id:details.note.id,shift:-1}]);
    assert.equal(saved.settings.chordSymbolOverrides?.[0]?.symbol,'Dmaj7');
    await openProject(filename);
    assert.deepEqual(await sheet(),view);
    assert.deepEqual(await playedPitches(),details.note.after);
    await verifyPdf('Baby Brown - bewerkte noten en TAB.pdf',view.pageCount,'Dmaj7',{annotation:details.structure.annotation});
    const xml = await fsp.readFile(await save('export-xml','Baby Brown - bewerkt.musicxml'),'utf8');
    const measureXml = label=>new RegExp(`<measure number="${label}"[^>]*>([\\s\\S]*?)<\\/measure>`).exec(xml)?.[1] || '';
    const measure = measureXml(67);
    assert.match(measure,/<root-step>D<\/root-step>[\s\S]*?<kind[^>]*>major-seventh<\/kind>/);
    assert.match(measure,/<pitch><step>(?:A<\/step><alter>-1|G<\/step><alter>1)<\/alter><octave>5<\/octave><\/pitch>/);
    assert.match(measureXml(75),/<ending number="1" type="start"\/>/);
    assert.match(measureXml(75),/<repeat direction="forward"\/>/);
    assert.match(measureXml(75),/<rehearsal>B<\/rehearsal>/);
    assert.match(measureXml(73),/<barline location="left">\s*<bar-style>none<\/bar-style>/);
    assert.match(measureXml(73),/<words>Break<\/words>/);
    assert.match(measureXml(75),/<words>Collectief proef<\/words>/);
    assert.doesNotMatch(measureXml(76),/<ending|<repeat/);
    assert.match(measureXml(77),/<bar-style>light-light<\/bar-style>/);
    assert.match(measureXml(77),/<ending number="1" type="stop"\/>/);
    assert.match(measureXml(77),/<repeat direction="backward"\/>/);
    assert.equal(digest(await fsp.readFile(editorInput)),details.sourceSha256,'De originele invoer blijft exact ongewijzigd.');
  });
  await step('Alleen de gekozen regel- en pagina-indeling herstellen',async()=>{
    await stepView();
    await setValue(layout('fitPages'),0);
    await openEditorWindow('layout');
    const first = await selectLayoutMeasure(20);
    await changeLayout('layout-line',{count:1});
    const second = await selectLayoutMeasure(40);
    await changeLayout('layout-line',{count:1});
    await selectLayoutMeasure(first);
    await clickAction('reset-line');
    await changeLayout('layout-page',{ page:1,count:1 });
    await changeLayout('layout-page',{ page:2,count:1 });
    await changeLayout('layout-page',{page:1});
    await clickAction('reset-page');
    const filename = await save('save-project','Baby Brown - inspringingen.guitarist');
    const { settings } = JSON.parse(await fsp.readFile(filename,'utf8'));
    assert.deepEqual(settings.lineOverrides,[{startMeasure:second-1,count:1}],'Herstel wist alleen de geselecteerde regel.');
    assert.deepEqual(settings.pageOverrides,[{page:2,count:1}],'Herstel wist alleen de geselecteerde pagina.');
  });
  await step('Bladeren voor en in het opmaakvenster synchroniseert pagina en voorvertoning',async()=>{
    const visiblePage = '#page-select';
    const targetPage = formField('layout-page','page');
    const scrollToPage = number => evaluate(`(() => {
      const view = ${get('#paper-view')}, page = view.querySelectorAll('.paper')[${number-1}];
      if (!page) throw new Error('Pagina ontbreekt.');
      view.scrollTop += page.getBoundingClientRect().top - view.getBoundingClientRect().top - 12;
    })()`);
    await scrollToPage(4);
    await until(`${get(visiblePage)}.value === "4"`,'de zichtbare pagina staat op 4');
    await openEditorWindow('layout');
    assert.equal(await evaluate(`${get(targetPage)}.value`),'4');
    await setValue(targetPage,'5');
    await until(`${get(visiblePage)}.value === "5"`,'de zichtbare pagina op het hoofdblad staat ook op 5');
    await until(`${get(`${preview} .paper`)}?.dataset.previewPage === "5"`,'de voorvertoning toont daadwerkelijk pagina 5');
    await closeEditorWindow();
    assert.equal(await evaluate(`${get(visiblePage)}.value`),'5','Het getoonde blad blijft op de gekozen pagina.');
  });
  await step('Dalende bronnoten in uitsluitend Baby Brown maten 46–47 beluisteren en bekijken',async()=>{
    await clickAction('view:edit');
    const summary = '#tool-panel details:has(#walkdown-search) > summary';
    if (!await evaluate(`${get(summary)}?.parentElement.open`)) await click(summary);
    const fields = '#walkdown-search';
    for (const [name,value] of Object.entries({first:46,last:47,walkdownBasis:'notes'})) {
      await type(`${fields} [name=${JSON.stringify(name)}]`,String(value));
    }
    await click(`${fields} button[type="submit"]`);
    await waitText('.walkdowns','Maten 46–47');
    assert.equal(await evaluate("document.querySelectorAll('.walkdown').length"),1);
    await click('.walkdown button[data-action^="walkdown:"]');
    await until(`Boolean(${get('#walkdown-preview .engraving.tab svg')})`,'dalende bronnoten in TAB');
    assert.ok(await evaluate("document.querySelectorAll('#walkdown-preview .music-bar').length <= 2"),'De melodische voorvertoning valt binnen het gekozen bereik.');
    const pitches = await evaluate(`(() => {
      const open = [64,59,55,50,45,40];
      return [...document.querySelectorAll('#walkdown-preview .engraving.tab svg')].flatMap(svg =>
        JSON.parse(svg.dataset.rhythmicPositions).flatMap(segment=>segment.notes.map(([string,fret])=>open[string-1]+fret)));
    })()`);
    assert.deepEqual(pitches,[69,67,65]);
    details.noteBasedWalkdown = {range:[46,47],pitches};
    await picture('walkdown-bronnoten.png');
    await click('#audition');
    await click('dialog button[value="cancel"]');
  });
  await step('Een benoemde sectie selecteren zonder andere maten mee te nemen',async()=>{
    const section = '#walkdown-search [name="walkdownSection"]';
    const options = await evaluate(`[...${get(section)}.options].map(option=>option.textContent)`);
    assert.ok(options.some(option=>option.startsWith('Intro · 1–5')));
    await setValue(section,0);
    await waitText('#walkdown-status','maten 1–5');
    assert.equal(await evaluate(`${get('#walkdown-search [name="first"]')}.value`),'1');
    assert.equal(await evaluate(`${get('#walkdown-search [name="last"]')}.value`),'5');
    assert.deepEqual(await evaluate("[...document.querySelectorAll('#sheet .music-bar[data-walkdown-range]')].map(node=>Number(node.dataset.measure))"),[1,2,3,4,5]);
  });
  await step('Een onvoltooide akkoordbewerking behouden bij vensterwissels en PDF-export',async()=>{
    await clickAction('view:output');
    const chord = `${bar} [data-chord-beat]`;
    const entry = formField('chord-symbol','symbol');
    const draft = 'Cadd9/E';
    await chooseSheetElement(chord);
    await type(entry,draft);
    await evaluate(`${get(entry)}.dispatchEvent(new Event('input',{bubbles:true}))`);
    await stepView();
    await chooseSheetElement(chord);
    assert.equal(await evaluate(`${get(entry)}.value`),draft);
    await closeEditorWindow();
    await clickAction('export-pdf');
    await waitText('#notice','PDF-export geannuleerd.');
    await chooseSheetElement(chord);
    assert.equal(await evaluate(`${get(entry)}.value`),draft,'Annuleren laat de getypte waarde staan.');
    const pages = (await sheet()).pageCount;
    const pdf = await verifyPdf('Baby Brown - met onafgewerkt akkoord.pdf',pages,'Dmaj7');
    assert.ok(pdf.pages.every(page=>!page.join('').includes(draft)),'De PDF volgt het blad waarop de wijziging nog niet is toegepast.');
    await chooseSheetElement(chord);
    assert.equal(await evaluate(`${get(entry)}.value`),draft,'Een geslaagde uitvoer laat de getypte waarde staan.');
    await chooseSheetElement('#sheet .music-bar[data-measure="66"] [data-chord-beat]');
    assert.notEqual(await evaluate(`${get(entry)}.value`),draft,'Een ander akkoord heeft zijn eigen invoer.');
    await chooseSheetElement(chord);
    assert.equal(await evaluate(`${get(entry)}.value`),draft);
    await click(`${form('chord-symbol')} button[type="submit"]`);
    await waitText(chord,draft);
    await editorUndo();
    await waitText(chord,'Dmaj7');
    assert.equal(await evaluate(`${get(entry)}.value`),'Dmaj7','Een toegepaste en teruggedraaide wijziging laat geen achterhaald concept staan.');
    await closeEditorWindow();
  });
  await step('Een handmatig gekozen maat gebruikt alleen haar eigen bestaande markeringen',async()=>{
    const first = formField('measure-markup','first');
    const clear = formField('measure-markup','clearText');
    const entry = formField('measure-markup','text');
    await click(measureButton(75));
    await structureControls();
    await click(clear);
    await type(entry,'Nog te beoordelen');
    await evaluate(`${get(entry)}.dispatchEvent(new Event('input',{bubbles:true}))`);
    await setValue(first,74);
    await waitText('#sheet-structure .sheet-item-location','74');
    assert.equal(await evaluate(`Boolean(${get(clear)})`),false,'Maat 74 heeft geen maattekst om te wissen.');
    assert.equal(await evaluate(`${get(entry)}.value`),'Nog te beoordelen');
    await setValue(first,75);
    await until(`Boolean(${get(clear)})`,'Wis tekst is weer beschikbaar voor maat 75');
    assert.equal(await evaluate(`${get(clear)}.checked`),false,'De oude wiskeuze werkt niet door op een nieuw maatbereik.');
    assert.equal(await evaluate(`${get(entry)}.value`),'Nog te beoordelen');
    assert.ok(await evaluate(`${get('#sheet .music-bar[data-measure="75"]')}.textContent.includes('Collectief proef')`));
  });
  await step('Een gebonden noot vanuit het tweede deel wijzigen als één klinkende toon',async()=>{
    await openProject(editorInput);
    const [start,continuation] = source.score.parts[0].notes.slice(9,11);
    const written = '#sheet .music-bar[data-measure="4"] .engraving.staff';
    const pitches = async() => {
      const positions = await evaluate(`JSON.parse(${get(`${written} svg`)}.dataset.rhythmicPositions)`);
      return [start,continuation].map(note=>positions.find(item=>Math.abs(item.beat-note.beat)<.00001)?.notes[0]);
    };
    assert.ok(start.tieStart && continuation.tieEnd && start.midi === continuation.midi);
    assert.deepEqual(await pitches(),[start.midi,start.midi]);
    await chooseSheetElement(`${written} [data-note-id="source:10"]`);
    await clickAction('note-step:1');
    assert.deepEqual(await pitches(),[start.midi+1,start.midi+1]);
    await editorUndo();
    assert.deepEqual(await pitches(),[start.midi,start.midi]);
    await closeEditorWindow();
  });
  await step('Maat 67 vanuit de bladeditor afspelen en drie keer gericht herhalen',async()=>{
    assert.deepEqual(await playedPitches(),expectedNotes);
    await chooseSheetElement(`${bar} .engraving.staff [data-note-id]`);
    await closeEditorWindow();
    await click('.work-actions [data-action="view:practice"]');
    await until(`Boolean(${get('#practice-form')})`,'oefening vanuit de geselecteerde noot');
    for (const name of ['firstMeasure','lastMeasure']) {
      assert.equal(await evaluate(`${get(formField('practice',name))}.value`),'67','De editor geeft de geselecteerde maat door.');
    }
    await type(formField('practice','bpm'),'180');
    await type(formField('practice','loops'),'3');
    await evaluate(`(() => {
      window.practiceEditorTrace = [];
      const observer = new MutationObserver(() => {
        const position = document.querySelector('#practice-position')?.textContent;
        const trace = window.practiceEditorTrace;
        if (position?.includes('ronde') && trace.at(-1) !== position) trace.push(position);
      });
      observer.observe(document.querySelector('#app'),{subtree:true,childList:true,characterData:true});
    })()`);
    await click('#practice-run');
    await waitText('#notice','Oefening afgerond.');
    const trace = await evaluate('window.practiceEditorTrace');
    assert.ok(trace.every(line=>/Maat 67\b/i.test(line)),trace.join(', '));
    assert.deepEqual([...new Set(trace.map(line=>Number(/ronde (\d+)/i.exec(line)?.[1])))],[1,2,3]);
    await click('#practice-run');
    await waitText('#practice-position','Maat 67');
    await click('#practice-stop');
    await waitText('#notice','Oefening gestopt.');
    await click(measureButton(66));
    for (const name of ['firstMeasure','lastMeasure']) {
      assert.equal(await evaluate(`${get(formField('practice',name))}.value`),'66');
    }
    details.focusedPractice = {measure:67,bpm:180,rounds:3,trace};
  });
  async function pageLayout() {
    return evaluate(`(() => {
      const bars = row => [...row.querySelectorAll('.music-bar')].map(bar => Number(bar.dataset.measure));
      return [...document.querySelectorAll('#sheet .paper')].map(paper => {
        const rows = [...paper.querySelectorAll('.music-line')];
        return {
          rows:rows.map(bars),
          margin:Number.parseFloat(getComputedStyle(paper).getPropertyValue('--paper-margin')),
          gap:rows.length > 1 ? rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().bottom : null
        };
      });
    })()`);
  }
  function orderedBars(pages) {
    assert.deepEqual(pages.flatMap(page=>page.rows.flat()),allMeasures,'Een gewijzigde opmaak bewaart alle 81 maten in volgorde.');
  }
  await step('Opmaak uit het schermbeeld toepassen op alle 81 maten',async()=>{
    await openProject(editorInput);
    await setValue('#zoom','actual');
    await stepView();
    await click(layout('showTab'));
    for (const [name,value] of Object.entries({noteSize:67,staffHeight:67,tabHeight:67,tabNumberSize:67,staffWidth:67,textSize:89})) await setValue(layout(name),value);
    await openEditorWindow('layout');
    await changeLayout('layout',{measuresPerLine:4,rowsPerPage:'auto',margin:13.2,systemGap:4});
    const before = await pageLayout();
    orderedBars(before);
    assert.deepEqual(before[0].rows.slice(0,4),[[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16]],'De zichtbare ruimte biedt plaats aan vier maten per regel.');
    await changeLayout('layout',{measuresPerLine:4,rowsPerPage:12,margin:6.6,systemGap:1.9});
    const screenshot = await pageLayout();
    orderedBars(screenshot);
    assert.ok(screenshot.every(page=>page.rows.length<=12 && Math.abs(page.margin-25)<0.5),'De ingestelde marge en bovenlimiet gelden op elk blad.');
    assert.ok(screenshot[0].gap < before[0].gap,'De kleinere regelafstand is ook geometrisch zichtbaar.');
    await typeAndCommit(formField('layout','measuresPerLine'),3);
    await until("document.querySelector('#sheet .paper .music-line').children.length === 3",'Tab past Maten per regel toe');
    await changeLayout('layout',{rowsPerPage:2});
    const limited = await pageLayout();
    orderedBars(limited);
    assert.ok(limited.every(page=>page.rows.length <= 2 && page.rows.every(row=>row.length <= 3)));
    assert.equal(limited[0].rows.length,2);
    assert.equal(limited[0].rows[0].length,3);
    assert.ok(limited.length > screenshot.length);
    await changeLayout('layout',{measuresPerLine:4,rowsPerPage:12,margin:6.6,systemGap:1.9});
    assert.deepEqual((await pageLayout()).map(page=>page.rows),screenshot.map(page=>page.rows));
    details.screenshotLayout = {before,screenshot,limitedPages:limited.length};
    await picture('babypartituur-vier-maten.png');
  });
  await step('Een regel en een afzonderlijke pagina aanpassen en zichtbaar herstellen',async()=>{
    const normal = await pageLayout();
    const start = await selectLayoutMeasure(67);
    await changeLayout('layout-line',{count:8});
    const requested = await pageLayout();
    const longer = requested.flatMap(page=>page.rows).find(row=>row[0]===start);
    assert.ok(longer?.length>=4 && longer.length <= 8,'De bestaande rij wordt breder en gebruikt minimaal de beschikbare ruimte voor vier maten.');
    if (longer.length < 8) await waitText('#layout-line-result',`Gevraagd: 8. Er passen ${longer.length} maten op deze regel`);
    assert.ok(await evaluate(`(() => {
      const row = ${get(`#sheet .music-line[data-row-start="${start-1}"]`)}.getBoundingClientRect();
      const view = ${get('#paper-view')}.getBoundingClientRect();
      return row.bottom > view.top && row.top < view.bottom;
    })()`),'De veranderde muziekregel staat in beeld.');
    orderedBars(requested);
    await selectLayoutMeasure(start);
    await changeLayout('layout-line',{count:2});
    await until(`${get(`#sheet .music-line[data-row-start="${start-1}"]`)}?.children.length === 2`,'de gekozen regel bevat twee maten');
    const shorter = await pageLayout();
    assert.deepEqual(shorter.flatMap(page=>page.rows).find(row=>row[0]===start),[start,start+1]);
    orderedBars(shorter);
    await selectLayoutMeasure(start);
    await clickAction('reset-line');
    await until(`JSON.stringify([...document.querySelectorAll('#sheet .music-line')].map(row=>[...row.querySelectorAll('.music-bar')].map(bar=>Number(bar.dataset.measure)))) === ${JSON.stringify(JSON.stringify(normal.flatMap(page=>page.rows)))}`,'Herstel legt de standaardregels terug');
    const target = Math.min(4,normal.length-1);
    assert.ok(target>=2 && normal[target-1].rows.length>2,'De te wijzigen pagina bevat eerst meer dan twee regels.');
    await changeLayout('layout-page',{page:target});
    const pageCountField = formField('layout-page','count');
    assert.equal(await evaluate(`Number(${get(pageCountField)}.value)`),normal[target-1].rows.length,'Het veld toont het werkelijke aantal regels zonder afwijking.');
    await typeAndCommit(pageCountField,2,'Enter');
    await until(`document.querySelectorAll('#sheet .paper')[${target-1}].querySelectorAll('.music-line').length === 2`,'Enter past twee regels op de gekozen pagina toe');
    const limited = await pageLayout();
    assert.equal(limited[target-1].rows.length,2,'Pagina aanpassen verandert de bedoelde zichtbare pagina.');
    assert.equal(await evaluate(`${get('#page-select')}.value`),String(target),'Het gewijzigde blad blijft in beeld.');
    await waitText('#layout-page-state','Eigen instelling');
    assert.equal(await evaluate(`${get(pageCountField)}.value`),'2');
    assert.deepEqual(limited.slice(0,target-1).map(page=>page.rows),normal.slice(0,target-1).map(page=>page.rows));
    orderedBars(limited);
    const pdf = await verifyPdf('Baby Brown - aangepaste pagina.pdf',limited.length,'D7');
    const printedLabels = new Set(pdf.pages[target-1].map(token=>token.trim()));
    assert.ok(limited[target-1].rows.flat().every(measure=>printedLabels.has(String(measure))),'De uitgevoerde pagina bevat dezelfde maten als de voorvertoning.');
    await openEditorWindow('layout');
    await changeLayout('layout-page',{page:target});
    await clickAction('reset-page');
    await until(`document.querySelectorAll('#sheet .paper')[${target-1}].querySelectorAll('.music-line').length === ${normal[target-1].rows.length}`,'De pagina gebruikt weer de algemene verdeling');
    assert.deepEqual((await pageLayout()).map(page=>page.rows),normal.map(page=>page.rows));
    assert.equal(await evaluate(`Number(${get(pageCountField)}.value)`),normal[target-1].rows.length,'Na Herstel toont het veld opnieuw het werkelijke aantal regels.');
    details.screenshotLayout.overrides = {measuresAt67:longer,page:target,rowsBefore:normal[target-1].rows.length,rowsAfter:2};
  });
  await step('Vijf stijlen geven hetzelfde stuk eigen notatie en akkoordspelling',async()=>{
    const page = '#page-select';
    await setValue(page,'2');
    await openEditorWindow('style');
    const subtitle = formField('sheet','subtitle');
    const originalSubtitle = await evaluate(`${get(subtitle)}.value`);
    await typeAndCommit(subtitle,'Auditproef voor pagina één','Enter');
    await waitText(preview,'Auditproef voor pagina één');
    assert.equal(await evaluate(`${get(page)}.value`),'2','De voorvertoning van de titelpagina verplaatst het hoofdblad niet.');
    await setValue(subtitle,originalSubtitle);
    await until(`!${get(preview)}.textContent.includes('Auditproef voor pagina één')`,'de tijdelijke ondertitel is hersteld');
    const baseline = (await sheet()).chords.length;
    const themes = {};
    for (const name of ['rock','acoustic','jazz','blues','classical']) {
      await setValue(formField('sheet','sheetStyle'),name);
      await until(`${get('#sheet .paper')}?.classList.contains('theme-'+${JSON.stringify(name)})`,`stijl ${name} op het blad`);
      await until(`${get(`${preview} .paper`)}?.classList.contains('theme-'+${JSON.stringify(name)})`,`stijl ${name} in het venster`);
      const test = await evaluate(`(() => {
        const paper = document.querySelector('#sheet .paper');
        const staff = paper.querySelector('.engraving.staff svg');
        const chord = document.querySelector('#sheet [data-chord-symbol="Cm7"]');
        return { ink:staff?.dataset.staffInk, text:getComputedStyle(paper).color, heading:getComputedStyle(paper.querySelector('.paper-head h2')).fontFamily,
          symbol:chord?.textContent, original:chord?.dataset.chordSymbol };
      })()`);
      assert.equal(test.original,'Cm7','De naamswijziging tast het uitgeschreven akkoord niet aan.');
      assert.equal((await sheet()).chords.length,baseline);
      themes[name] = test;
    }
    assert.equal(new Set(Object.values(themes).map(theme=>JSON.stringify([theme.ink,theme.text,theme.heading]))).size,5,'Iedere stijl heeft eigen kenmerken in de daadwerkelijke notatie.');
    assert.notEqual(themes.jazz.symbol,themes.rock.symbol,'De akkoordnaam wordt anders gezet per bladstijl.');
    details.themes = themes;
  });
  await step('Akkoordgrepen boven, onder, in overzicht, gecombineerd en verborgen in de voorvertoning',async()=>{
    const selector = formField('sheet','chordGripDisplay');
    const placement = formField('sheet','chordGripPlacement');
    async function grips(name,where,expected) {
      await setValue(selector,name);
      if (where) await setValue(placement,where);
      const inline = '#sheet .inline-chord-grip[data-grip-frets]';
      const overview = '#sheet .chord-legend svg[data-grip-frets]';
      const counts = await until(`(() => {
        const inline = [...document.querySelectorAll('${inline}')];
        const overview = document.querySelectorAll('${overview}').length;
        const expected = ${JSON.stringify(expected)};
        if (Boolean(inline.length) !== expected.inline || Boolean(overview) !== expected.overview) return null;
        if (inline.some(node=>node.dataset.gripPosition !== ${JSON.stringify(where)})) return null;
        return {inline:inline.length,overview};
      })()`,`de gekozen akkoordgreepweergave ${name} is toegepast`);
      if (where && expected.inline) {
        const arrangement = await evaluate(`(() => {
          const bar = ${get(bar)};
          const chord = bar.querySelector('[data-chord-beat]').getBoundingClientRect();
          const grip = bar.querySelector('.inline-chord-grip').getBoundingClientRect();
          return {above:grip.bottom<=chord.top+2,below:grip.top>=chord.bottom-2};
        })()`);
        assert.equal(arrangement[where],true,'De getekende greep staat werkelijk aan de gekozen zijde van de akkoordnaam.');
        await until(`Boolean(${get(`${preview} .inline-chord-grip`)})`,'de diagrammen veranderen ook in de voorvertoning');
      }
      return counts;
    }
    await openEditorWindow('style');
    const displays = [];
    displays.push(await grips('none',null,{inline:false,overview:false}));
    displays.push(await grips('inline','above',{inline:true,overview:false}));
    displays.push(await grips('inline','below',{inline:true,overview:false}));
    displays.push(await grips('overview',null,{inline:false,overview:true}));
    await until(`Boolean(${get(`${preview} .chord-legend svg[data-grip-frets]`)})`,'het akkoordoverzicht is ook vanaf pagina twee direct te zien');
    displays.push(await grips('both','below',{inline:true,overview:true}));
    const view = await sheet();
    await picture('dialoog-akkoordgrepen.png');
    await verifyPdf('Baby Brown - met akkoordgrepen.pdf',view.pageCount,'D7');
    details.gripDisplays = displays;
  });
  }
  const sizeValues = {};
  let sizingBaselinePdf;
  let sizingFinalPdf;
  let sizingBaselineGeometry;
  const numericSize = name => `#sheet-layout [data-size-number="${name}"]`;
  async function sizeControl(name) {
    const selector = layout(name);
    const group = await evaluate(`(() => {
      const input = ${get(selector)};
      if (!input) throw new Error('Instelling ${name} ontbreekt.');
      const group = input.closest('details');
      return group && !group.open ? group.dataset.sizeGroup : null;
    })()`);
    if (group) await click(`#sheet-layout details[data-size-group="${group}"] > summary`);
    assert.equal(await evaluate(`${get(selector)}.value`),'100',`${name} begint op 100%.`);
    return selector;
  }
  async function setIndependentSize(name,value,index) {
    const selector = await sizeControl(name);
    if (index % 3 === 0) await setValue(selector,value);
    else await typeAndCommit(numericSize(name),value,index % 3 === 1 ? 'Enter' : 'Tab');
    await until(`${get(selector)}?.value === '${value}' && ${get(numericSize(name))}?.value === '${value}'`,`${name} synchroniseert schuif en percentageveld`);
    sizeValues[name] = value;
  }
  async function textSizeMetrics() {
    return evaluate(`(() => {
      const names = ['titleSize','subtitleSize','headingSize','creditSize','chordSize','annotationSize','sectionSize',
        'sectionLetterSize','variationSize','measureNumberSize','pageNumberSize','sourceTextSize','techniqueSize','formSize','legendTitleSize'];
      return Object.fromEntries(names.map(name=>{
        const node = document.querySelector('#sheet [data-size="'+name+'"]');
        if (!node) throw new Error('Gedrukte tekst voor '+name+' ontbreekt.');
        return [name,{font:parseFloat(getComputedStyle(node).fontSize),text:node.textContent}];
      }));
    })()`);
  }
  async function musicSizeMetrics() {
    return evaluate(`(() => {
      const measure = ${get('#sheet .music-bar')};
      const staff = measure.querySelector('.engraving.staff svg'), tab = measure.querySelector('.engraving.tab svg');
      const tabNumber = tab.querySelector('[data-size="tabNumberSize"]');
      const note = staff.querySelector('[data-note-id] .vf-notehead, .vf-notehead');
      const grip = measure.querySelector('.inline-chord-grip');
      const legendGrip = ${get('#sheet .chord-legend [data-size="legendGripSize"]')};
      const tabNumberFont = tabNumber ? parseFloat(getComputedStyle(tabNumber).fontSize) : null;
      const tabNumberScale = parseFloat(tab.style.width)/Number(tab.getAttribute('width'));
      return {staffHeight:staff.getBoundingClientRect().height,tabHeight:tab.getBoundingClientRect().height,
        staffSpacing:Number(staff.dataset.lineSpacing),tabSpacing:Number(tab.dataset.lineSpacing),
        rowWidth:measure.closest('.music-line').getBoundingClientRect().width,
        noteScale:Number(staff.dataset.noteScale),tabNumber:tabNumberFont*tabNumberScale,tabNumberFont,tabNumberScale,
        noteHeight:note?.getBoundingClientRect().height,gripWidth:grip.getBoundingClientRect().width,
        legendGripWidth:legendGrip?.getBoundingClientRect().width};
    })()`);
  }
  await step('Hoogte van notenbalk en TAB, fretgetallen en akkoordgrepen afzonderlijk instellen',async()=>{
    const fixture = JSON.parse(sourceBytes);
    fixture.settings = {...fixture.settings,noteSize:100,textSize:100,staffWidth:100,fitPages:0,
      title:'Baby Brown',subtitle:'Losse afmetingen',chordGripDisplay:'both',chordGripPlacement:'below'};
    fixture.score.formText = 'Vormproef AABA';
    fixture.score.origin = {...fixture.score.origin,filename:'afmetingen-bron.pdf'};
    fixture.score.measures[0] = {...fixture.score.measures[0],text:'Annotatieproef',sectionName:'Sectieproef',sectionLetter:'Z',volta:'1'};
    fixture.score.parts[0].notes[0].technique = 'hammer-on';
    const filename = path.join(output,'Baby Brown - afmetingenbron.guitarist');
    await fsp.writeFile(filename,JSON.stringify(fixture));
    await openProject(filename);
    await waitText('#sheet .paper-subtitle','Losse afmetingen');
    await sheet();
    sizingBaselinePdf = await printedPdf(app,await save('export-pdf','Baby Brown - afmetingen basis.pdf'));
    await stepView();
    const dimensionsPage = '#dimensions-page-select';
    await setValue(dimensionsPage,2);
    await until(`${get(`${preview} .paper`)}?.dataset.previewPage === '2'`,'de afmetingenvoorvertoning toont de gekozen pagina');
    await clickAction('dimensions-page:previous');
    await until(`${get(dimensionsPage)}?.value === '1'`,'Vorige pagina synchroniseert de paginakeuze');
    await clickAction('dimensions-page:next');
    await until(`${get(dimensionsPage)}?.value === '2'`,'Volgende pagina synchroniseert de paginakeuze');
    await setValue(dimensionsPage,1);
    await clickAction('dimensions-preview:page');
    const pageZoom = await evaluate(`Number(${get(`${preview} .paper`)}.style.zoom)`);
    await clickAction('dimensions-preview:width');
    const widthZoom = await evaluate(`Number(${get(`${preview} .paper`)}.style.zoom)`);
    assert.ok(widthZoom >= pageZoom && pageZoom > 0,'De afmetingenvoorvertoning wisselt tussen hele pagina en paginabreedte.');
    await clickAction('dimensions-preview:page');
    sizingBaselineGeometry = await musicSizeMetrics();
    assert.ok(sizingBaselineGeometry.noteHeight>0,'De noot heeft een meetbare getekende notenkop.');
    await setIndependentSize('noteSize',125,1);
    const largerNotes = await musicSizeMetrics();
    details.noteSizeIndependence = {before:sizingBaselineGeometry,after:largerNotes};
    assert.ok(largerNotes.noteHeight>sizingBaselineGeometry.noteHeight,'De notengrootte vergroot de werkelijke notenkop.');
    assert.ok(Math.abs(largerNotes.tabNumber-sizingBaselineGeometry.tabNumber)<.05,'De notengrootte laat de eigen fretcijfergrootte behouden.');
    const metricKeys = {staffHeight:'staffHeight',tabHeight:'tabHeight',tabNumberSize:'tabNumber',gripSize:'gripWidth',legendGripSize:'legendGripWidth'};
    let previous = largerNotes;
    for (const [index,name] of Object.keys(metricKeys).entries()) {
      await setIndependentSize(name,125,index);
      const actual = await musicSizeMetrics();
      const target = metricKeys[name];
      assert.ok(Number.isFinite(previous[target]) && previous[target]>0,`${name} heeft een meetbaar onderdeel vóór aanpassen.`);
      assert.ok(actual[target] > previous[target],`${name} vergroot het werkelijk getekende onderdeel.`);
      assert.equal(actual.noteScale,previous.noteScale,'De gezamenlijke noteninstelling blijft behouden.');
      assert.ok(Math.abs(actual.rowWidth-previous.rowWidth)<1,'De hoogte-instelling verandert de ingestelde balkbreedte niet.');
      assert.ok(Math.abs(actual.noteHeight-previous.noteHeight)<.1,`${name} laat de eigen notenkopgrootte behouden.`);
      if (name === 'staffHeight') {
        assert.ok(Math.abs(actual.tabHeight-previous.tabHeight)<1,'De notenbalkhoogte laat TAB even hoog.');
        assert.ok(Math.abs(actual.staffSpacing/previous.staffSpacing-1.25)<.02,'De ruimte tussen de notenbalklijnen volgt de eigen hoogte.');
      }
      if (name === 'tabHeight') {
        assert.ok(Math.abs(actual.staffHeight-previous.staffHeight)<1,'De TAB-hoogte laat de notenbalk even hoog.');
        assert.ok(Math.abs(actual.tabSpacing/previous.tabSpacing-1.25)<.02,'De ruimte tussen de TAB-lijnen volgt de eigen hoogte.');
      }
      if (name === 'tabNumberSize') assert.ok(Math.abs(actual.staffHeight-previous.staffHeight)<1,'Fretcijfers vergroten laat de notenbalkhoogte intact.');
      if (name === 'gripSize') assert.ok(Math.abs(actual.legendGripWidth-previous.legendGripWidth)<.1,'De akkoordgreep bij de maat laat de grootte in het overzicht behouden.');
      if (name === 'legendGripSize') assert.ok(Math.abs(actual.gripWidth-previous.gripWidth)<.1,'De akkoordgreep in het overzicht laat de grootte bij de maat behouden.');
      previous = actual;
    }
    details.independentMusicSizes = {before:sizingBaselineGeometry,after:previous};
    await picture('afmetingen-notenbalk-tab-grepen.png');
  });
  await step('Alle gedrukte tekstsoorten afzonderlijk vergroten, bewaren en werkelijk in PDF uitvoeren',async()=>{
    await stepView();
    const baseline = await textSizeMetrics();
    await click(`${preview} [data-size="titleSize"]`);
    await until(`${get('#sheet-layout details[data-size-group="headings"]')}.open`,'een titelklik opent de instellingen voor kopteksten');
    await until("document.activeElement?.name === 'titleSize' || document.activeElement?.dataset.sizeNumber === 'titleSize'",'een klik op de gedrukte titel richt de bijbehorende grootte-instelling');
    const measurements = {};
    let before = baseline;
    for (const [index,name] of Object.keys(baseline).entries()) {
      await setIndependentSize(name,125,index);
      const after = await textSizeMetrics();
      assert.ok(Math.abs(after[name].font/before[name].font-1.25)<.02,`${name} heeft de eigen gekozen tekstgrootte.`);
      for (const other of Object.keys(baseline).filter(other=>other!==name)) {
        assert.ok(Math.abs(after[other].font-before[other].font)<.05,`${name} laat ${other} onafhankelijk.`);
      }
      const shown = await evaluate(`(() => {
        const name=${JSON.stringify(name)};
        const preview=document.querySelector('#editor-preview .paper');
        const target=preview?.querySelector('[data-size="'+name+'"]');
        if (!target) return null;
        const page=Number(preview.dataset.previewPage);
        const original=document.querySelectorAll('#sheet .paper')[page-1]?.querySelector('[data-size="'+name+'"]');
        if (!original) throw new Error('Dezelfde tekst ontbreekt op de bijbehorende hoofdpagina.');
        return {page,font:parseFloat(getComputedStyle(target).fontSize),originalFont:parseFloat(getComputedStyle(original).fontSize),
          className:target.getAttribute('class'),originalClassName:original.getAttribute('class')};
      })()`);
      if (shown != null) assert.ok(Math.abs(shown.font-shown.originalFont)<.05,`${name} is gelijk op dezelfde pagina in het venster en de partituur (${JSON.stringify(shown)}).`);
      measurements[name] = {before:before[name].font,after:after[name].font};
      before = after;
    }
    await sheet();
    await picture('afmetingen-tekstsoorten.png');
    const filename = await save('save-project','Baby Brown - onafhankelijke afmetingen.guitarist');
    const saved = JSON.parse(await fsp.readFile(filename,'utf8'));
    for (const [name,value] of Object.entries(sizeValues)) assert.equal(saved.settings[name],value,`${name} is bewaard in het project.`);
    const metrics = await textSizeMetrics();
    await openProject(filename);
    assert.deepEqual(await textSizeMetrics(),metrics,'Alle afzonderlijke grootten blijven na heropenen behouden.');
    await stepView();
    for (const [name,value] of Object.entries(sizeValues)) {
      assert.equal(await evaluate(`${get(layout(name))}.value`),String(value));
      assert.equal(await evaluate(`${get(numericSize(name))}.value`),String(value));
    }
    sizingFinalPdf = await printedPdf(app,await save('export-pdf','Baby Brown - onafhankelijke afmetingen.pdf'));
    const height = (pdf,text) => Math.max(...pdf.textGeometry.flat().filter(item=>item.text.trim()===text).map(item=>item.height));
    const pdfSizes = {};
    for (const text of ['Baby Brown','Losse afmetingen','Annotatieproef','Sectieproef','Vormproef AABA','afmetingen-bron.pdf']) {
      const before = height(sizingBaselinePdf,text), after = height(sizingFinalPdf,text);
      assert.ok(Number.isFinite(before) && before>0 && after>before,`De PDF bevat ${text} werkelijk in de vergrote afmeting.`);
      assert.ok(Math.abs(after/before-1.25)<.03,`${text} groeit ook in de PDF met het ingestelde percentage.`);
      pdfSizes[text] = {before,after};
    }
    details.independentTextSizes = {measurements,pdfSizes,settings:sizeValues};
    assert.equal(digest(await fsp.readFile(editorInput)),details.sourceSha256,'De originele Baby Brown blijft ongewijzigd.');
  });
  await step('Schuifbediening via toetsenbord en geldige percentages blijven direct zichtbaar en heropenbaar',async()=>{
    await stepView();
    async function reveal(name) {
      const selector = layout(name);
      const group = await evaluate(`(() => {
        const input = ${get(selector)}, group = input.closest('details');
        return group && !group.open ? group.dataset.sizeGroup : null;
      })()`);
      if (group) await click(`#sheet-layout details[data-size-group="${group}"] > summary`);
      return selector;
    }
    const title = await reveal('titleSize');
    const titleBefore = Number(await evaluate(`${get(title)}.value`));
    const fontBefore = (await textSizeMetrics()).titleSize.font;
    const increment = Number(await evaluate(`${get(title)}.step`));
    await evaluate(`${get(title)}.scrollIntoView({block:'center',behavior:'instant'}); ${get(title)}.focus()`);
    await pressKey('ArrowRight','ArrowRight',39);
    const titleAfter = Number((titleBefore+increment).toFixed(1));
    await until(`${get(title)}?.value === '${titleAfter}' && ${get(numericSize('titleSize'))}?.value === '${titleAfter}'`,'een echte pijltjestoets synchroniseert schuif en percentage');
    await until(`parseFloat(getComputedStyle(${get('#sheet [data-size="titleSize"]')}).fontSize) > ${fontBefore}`,'de echte schuifbediening vergroot direct de afgedrukte titel');
    const previewFont = await evaluate(`parseFloat(getComputedStyle(${get(`${preview} [data-size="titleSize"]`)}).fontSize)`);
    assert.ok(previewFont>fontBefore,'De voorvertoning verandert mee na een toetsenbordstap van de schuif.');
    await editorUndo();
    await until(`${get(title)}?.value === '${titleBefore}'`,'Ongedaan maken herstelt de native schuifbewerking');
    assert.equal((await textSizeMetrics()).titleSize.font,fontBefore);

    const notes = await reveal('noteSize');
    const number = numericSize('noteSize');
    const original = await evaluate(`${get(notes)}.value`);
    const musicBefore = await musicSizeMetrics();
    assert.equal(await evaluate(`${get(number)}.step`),'1','Notengrootte gebruikt de ondersteunde gehele percentages.');
    await evaluate(`(() => { const input=${get(number)}; input.scrollIntoView({block:'center',behavior:'instant'}); input.focus(); input.value='100.1'; })()`);
    assert.equal(await evaluate(`${get(number)}.validity.stepMismatch`),true);
    await pressKey('Enter');
    assert.equal(await evaluate(`${get(notes)}.value`),original,'Een ongeldig percentage vervangt de geldige schuifinstelling niet.');
    assert.deepEqual(await musicSizeMetrics(),musicBefore,'Ongeldige invoer verandert de getekende noten niet.');
    await evaluate(`${get(number)}.value = ${JSON.stringify(original)}`);
    assert.equal(await evaluate(`${get(number)}.validity.valid`),true);

    await reveal('titleSize');
    await typeAndCommit(numericSize('titleSize'),125.5,'Enter');
    await until(`${get(title)}?.value === '125.5'`,'een geldig decimaal titelpercentage wordt toegepast');
    await reveal('gripSize');
    await typeAndCommit(numericSize('gripSize'),125.5,'Tab');
    await until(`${get(layout('gripSize'))}?.value === '125.5'`,'een geldig decimaal greeppercentage wordt toegepast');
    const diagramsBefore = await musicSizeMetrics();
    const textBefore = (await textSizeMetrics()).titleSize.font;
    await reveal('textSize');
    await typeAndCommit(numericSize('textSize'),110,'Enter');
    const diagramsAfter = await musicSizeMetrics();
    assert.ok((await textSizeMetrics()).titleSize.font>textBefore,'De basisgrootte wijzigt de werkelijke tekst.');
    assert.ok(Math.abs(diagramsAfter.gripWidth-diagramsBefore.gripWidth)<.1,'De basisgrootte voor tekst laat akkoordgrepen bij de maten even groot.');
    assert.ok(Math.abs(diagramsAfter.legendGripWidth-diagramsBefore.legendGripWidth)<.1,'De basisgrootte voor tekst laat de akkoordgrepen in het overzicht even groot.');
    const filename = await save('save-project','Baby Brown - native percentages.guitarist');
    const saved = JSON.parse(await fsp.readFile(filename,'utf8'));
    assert.equal(saved.settings.noteSize,Number(original),'Het bewaarde project houdt het laatste geldige notenpercentage.');
    assert.equal(saved.settings.titleSize,125.5);
    assert.equal(saved.settings.gripSize,125.5);
    assert.equal(saved.settings.legendGripSize,125);
    assert.equal(saved.settings.textSize,110);
    await openProject(filename);
    await stepView();
    for (const name of ['titleSize','gripSize']) {
      assert.equal(await evaluate(`${get(layout(name))}.value`),'125.5',`${name} heropent met het decimale percentage.`);
      assert.equal(await evaluate(`${get(numericSize(name))}.value`),'125.5');
    }
    const reopened = await musicSizeMetrics();
    assert.ok(Math.abs(reopened.gripWidth-diagramsAfter.gripWidth)<.1 && Math.abs(reopened.legendGripWidth-diagramsAfter.legendGripWidth)<.1,'Beide afzonderlijke greepgrootten blijven na heropenen behouden.');
    details.nativeSizeEditing = {titleBefore,titleAfter,noteSize:Number(original),titleSize:125.5,gripSize:125.5,legendGripSize:125,textSize:110};
  });
}

async function runOriginalPdfs({win,app,dialog}) {
  const input=originalPdfArgument();
  assert.ok(path.isAbsolute(input)&&!input.startsWith('\\\\'),'Kies de lokale map met de originele PDF’s.');
  const originals=bigButterArgument() ? [
    {id:'big-butter',name:'Big butter and egg man C.pdf',sha256:'4660d2d8ef81871edf4e37c25cc84777cac7ad790a3e6433ca6c09e10b41e089',pages:[],pageInput:'',
      pdf:'Big Butter and Egg Man - gitaar.pdf',project:'Big Butter and Egg Man.guitarist',xml:'Big Butter and Egg Man - gitaar.musicxml',midi:'Big Butter and Egg Man - gitaar.mid'},
  ] : [
    {id:'basin',name:'Basinstreetblues C.pdf',sha256:'e7160c703cf169a2ec5076d38991b3d224c4bcabd74407edfc1dac156524b818',pages:[],pageInput:'',
      pdf:'Basin Street Blues - akkoordbegeleiding.pdf',project:'Basin Street Blues.guitarist',xml:'Basin Street Blues - akkoordbegeleiding.musicxml'},
    {id:'baby',name:'Baby brown C met modulaties.pdf',sha256:'8c2a527cb51ebc1a031c3bb738beddf71eaeecc496eb02996b10acd7e595472a',pages:[1,2],pageInput:'1-2',
      pdf:'Baby Brown - gitaar.pdf',project:'Baby Brown.guitarist',xml:'Baby Brown - gitaar.musicxml'},
  ];
  const report={status:'running',version:app.getVersion(),packaged:app.isPackaged,executable:process.execPath,profile,originals:[],scanCalls,consoleErrors:[],requests:[]};
  const record=()=>fsp.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));
  const evaluate=code=>win.webContents.executeJavaScript(code,true);
  const dom=selector=>`document.querySelector(${JSON.stringify(selector)})`;
  const originalOpen=dialog.showOpenDialog,originalSave=dialog.showSaveDialog,originalFetch=globalThis.fetch;
  let toOpen='',toSave='';
  dialog.showOpenDialog=async()=>{
    assert.ok(toOpen,'Alleen een opgegeven originele PDF of het bewaarde testproject kan worden geopend.');
    const name=toOpen;
    toOpen='';
    return {canceled:false,filePaths:[name]};
  };
  dialog.showSaveDialog=async(_window,config)=>{
    assert.equal(path.dirname(toSave),output);
    assert.equal(path.extname(toSave).slice(1),config.filters[0].extensions[0]);
    const name=toSave;
    toSave='';
    return {canceled:false,filePath:name};
  };
  globalThis.fetch=async input=>{
    report.requests.push(String(input));
    throw new Error('Bij deze lokale PDF-proef hoort geen internetverzoek.');
  };
  win.webContents.on('console-message',event=>{if(event.level==='error'||event.level===3)report.consoleErrors.push(event.message);});

  async function until(expression, description, timeout=16000) {
    const expires=Date.now()+timeout;
    do {
      const value=await evaluate(expression);
      if(value)return value;
      const error=await evaluate("document.querySelector('#notice.error.show')?.textContent");
      if(error)throw new Error(`${description}: ${error}`);
      await wait(90);
    } while(Date.now()<expires);
    throw new Error(`${description}: verstreken na ${timeout} ms.`);
  }
  async function click(selector) {
    const point=await evaluate(`(() => {
      const target=${dom(selector)};
      if(!target||target.disabled)return null;
      target.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
      const box=target.getBoundingClientRect(),x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height/2);
      return target.contains(document.elementFromPoint(x,y))?{x,y}:null;
    })()`);
    assert.ok(point,`${selector} is zichtbaar en bedienbaar.`);
    const cdp=win.webContents.debugger;
    await cdp.sendCommand('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...point});
    await cdp.sendCommand('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,...point});
  }
  const action=name=>click(`[data-action="${name}"]`);
  async function value(selector,newValue) {
    assert.equal(await evaluate(`(() => {const target=${dom(selector)};if(!target)return false;target.value=${JSON.stringify(newValue)};return target.value===${JSON.stringify(newValue)};})()`),true,selector);
  }
  async function save(actionName,name) {
    toSave=path.join(output,name);
    await action(actionName);
    await until(`${dom('#notice')}?.textContent.includes(${JSON.stringify(name)})`,`${name} bewaard`);
    assert.equal(toSave,'');
    const bytes=await fsp.readFile(path.join(output,name));
    assert.ok(bytes.length>30);
    return {name,bytes:bytes.length,sha256:digest(bytes)};
  }
  async function editablePreview() {
    return evaluate(`(() => {
      const view=document.querySelector('#sheet');
      return {pages:view?.querySelectorAll('.paper').length||0,
        bars:view?.querySelectorAll('.music-bar').length||0,
        diagrams:view?.querySelectorAll('.engraving svg').length||0,
        sourceBeams:{staff:view?.querySelectorAll('.engraving.staff [data-beam-source="source"]').length||0,
          tab:view?.querySelectorAll('.engraving.tab [data-beam-source="source"]').length||0,
          empty:[...view.querySelectorAll('[data-beam-source="source"]')].filter(group=>!group.querySelector('path')).length},
        chords:view?.querySelectorAll('[data-chord-beat]').length||0,
        text:view?.textContent.trim().slice(0,1000)||''};
    })()`);
  }
  async function verifyTab(project,{maxFret=13,tolerance=0}={}) {
    const tab = await evaluate(`(() => {
      const scores = [...document.querySelectorAll('#sheet .engraving.tab svg')];
      return { unreadable:scores.some(svg=>svg.textContent.includes('?')), events:scores.flatMap(svg=>JSON.parse(svg.dataset.rhythmicPositions)) };
    })()`);
    assert.equal(tab.unreadable,false,'Geen onbeantwoorde TAB-posities.');
    const open = [64,59,55,50,45,40];
    const expected = project.score.parts[0].notes;
    const played = tab.events.flatMap(({ beat,duration,notes }) => notes.map(([string,fret]) => ({ beat,duration,midi:open[string - 1]+fret,string,fret })));
    assert.equal(played.length,expected.length,'Alle bronnoten verschijnen in de TAB.');
    if(tolerance){
      assert.ok(played.every((note,index)=>note.midi===expected[index].midi&&Math.abs(note.beat-expected[index].beat)<=tolerance&&Math.abs(note.duration-expected[index].duration)<=tolerance),
        'Iedere TAB-positie klinkt op de juiste toon en tel, inclusief de oorspronkelijke trioolduren.');
    }else{
      assert.deepEqual(played.map(({beat,duration,midi})=>[beat,duration,midi]),expected.map(({beat,duration,midi})=>[beat,duration,midi]),
        'Iedere TAB-positie klinkt op de juiste toon en tel, met de bronduur.');
    }
    assert.ok(played.every(({string,fret})=>Number.isInteger(string) && string >= 1 && string <= 6 && Number.isInteger(fret) && fret >= 0 && fret <= maxFret));
    return {notes:played.length,maxFret:Math.max(...played.map(note=>note.fret)),unreadable:tab.unreadable,
      frets:played.map(note=>String(note.fret))};
  }
  try {
    const info=await evaluate('guitarist.info()');
    assert.equal(info.omr,true,'Meegeleverde lokale herkenning vereist.');
    win.setContentSize(1410,918);
    win.webContents.setBackgroundThrottling(false);
    win.webContents.debugger.attach('1.3');
    await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    for(const source of originals) {
      const start=Date.now(),filename=path.join(input,source.name);
      const item={id:source.id,name:source.name,sourceSha256:source.sha256,inputBasename:path.basename(filename),requestedPages:source.pages,status:'running'};
      report.originals.push(item);
      await record();
      console.log(`RUN ${source.name}`);
      assert.equal(digest(await fsp.readFile(filename)),source.sha256,'De test opent exact de goedgekeurde bronuitgave.');
      try {
        await action('view:music');
        toOpen=filename;
        await action('open');
        await until(`Boolean(${dom('dialog[open] [name=pages]')}||${dom('.part-card:not(:disabled)')})`,'PDF geopend voor herkenning');
        if(await evaluate(`Boolean(${dom('dialog[open] [name=pages]')})`)){
          await value('dialog [name=pages]',source.pageInput);
          await click('dialog button[value=scan]');
        }
        await until(`Boolean(${dom('.part-card:not(:disabled)')})`,`${source.name} naar partijkeuze`,360000);
        item.choices=await evaluate("[...document.querySelectorAll('.part-card')].map(button=>({name:button.querySelector('strong')?.textContent,eligible:!button.disabled}))");
        assert.equal(item.choices.filter(part=>part.eligible).length,1,'Één bruikbare partij uit het bronblad.');
        await click('.part-card:not(:disabled)');
        const pending=await until(`Boolean(${dom('#sheet .paper')}||${dom('.modal[open] button[value=open]')})`,'Partijkeuze opent blad of projectbevestiging');
        if(pending&&await evaluate(`Boolean(${dom('.modal[open] button[value=open]')})`))await click('.modal button[value=open]');
        await until(`Boolean(${dom('#sheet .paper')})`,'Gekozen partij zichtbaar');

        if(source.id==='basin'){
          await value('[data-form="edit-settings"] [name="mode"]','accompaniment');
          await click('[data-form="edit-settings"] button[type="submit"]');
          await until(`${dom('[data-form="edit-settings"] [name="mode"]')}?.value==='accompaniment'`,'Akkoordbegeleiding toepassen');
        }
        item.preview=await editablePreview();
        assert.ok(item.preview.pages>0&&item.preview.bars>0&&item.preview.diagrams>0,'Blad bevat daadwerkelijke muzieknotatie.');
        item.project=await save('save-project',source.project);
        const project=JSON.parse(await fsp.readFile(path.join(output,source.project),'utf8'));
        item.model=verifyOriginalPdfScore(source,project);
        if(source.id==='baby'||source.id==='big-butter'){
          assert.equal(item.preview.sourceBeams.staff,item.model.sourceBeamGroups,'Alle bronbalkgroepen zijn werkelijk op de notenbalk getekend.');
          assert.equal(item.preview.sourceBeams.tab,item.model.sourceBeamGroups,'De TAB toont dezelfde bronbalkgroepen.');
          assert.equal(item.preview.sourceBeams.empty,0,'Elke balkgroep bevat echte getekende muziekpaden.');
        }
        assert.equal(item.preview.bars,item.model.measures,'Alle opgeslagen maten staan in het blad.');
        if(source.id==='basin')assert.equal(item.preview.chords,item.model.chords.length,'Elk gedrukt bronakkoord staat in het blad.');
        else item.tablature=await verifyTab(project,source.id==='big-butter' ? {maxFret:24,tolerance:1e-8} : {});
        await action('view:output');
        if(source.id==='big-butter'){
          item.markers=await evaluate(`(() => {
            const bar=document.querySelector('#sheet .music-bar[data-measure="33"][data-coda="true"]');
            const glyph=bar?.querySelector('.coda-symbol svg[data-coda-glyph="true"]');
            const toCoda=document.querySelector('#sheet .music-bar[data-measure="28"][data-to-coda="true"] [data-to-coda-mark="true"]');
            if(!glyph||!toCoda) throw new Error('Het echte codateken en de To Coda-aanwijzing ontbreken.');
            const shape=glyph.getBBox(),viewBox=glyph.viewBox.baseVal,rect=glyph.getBoundingClientRect();
            const paper=bar.closest('.paper'),pageRect=paper.getBoundingClientRect(),prelude=bar.querySelector('.bar-prelude').getBoundingClientRect();
            const factor=parseFloat(paper.style.getPropertyValue('--paper-width'))/pageRect.width;
            const toCodaText=document.createRange();
            toCodaText.selectNodeContents(toCoda);
            const toCodaRect=toCodaText.getBoundingClientRect(),toCodaBar=toCoda.closest('.music-bar').getBoundingClientRect();
            const toCodaPaper=toCoda.closest('.paper'),toCodaPageRect=toCodaPaper.getBoundingClientRect();
            const toCodaFactor=parseFloat(toCodaPaper.style.getPropertyValue('--paper-width'))/toCodaPageRect.width;
            const repeatDots=[];
            for(const [measure,position] of [[1,'begin'],[32,'end']]){
              const source=document.querySelector('#sheet .music-bar[data-measure="'+measure+'"]');
              const group=source.querySelector('.engraving.staff .vf-stavebarline[data-barline-position="'+position+'"][data-barline-type="repeat"]');
              const dots=[...group?.querySelectorAll('[data-repeat-dot="true"]')||[]];
              const paper=source.closest('.paper'),box=paper.getBoundingClientRect();
              const scale=parseFloat(paper.style.getPropertyValue('--paper-width'))/box.width;
              repeatDots.push({measure,position,count:dots.length,regions:dots.map(dot=>{
                const rect=dot.getBoundingClientRect();
                return {kind:'repeat-dot',measure,page:[...document.querySelectorAll('#sheet .paper')].indexOf(paper)+1,x:(rect.left-box.left)*scale,y:(rect.top-box.top)*scale,width:rect.width*scale,height:rect.height*scale};
              })});
            }
            return {toCoda:toCoda.textContent.trim(),toCodaCount:(toCoda.closest('.music-bar').textContent.match(/To Coda/g)||[]).length,
              toCodaRightGap:(toCodaBar.right-toCodaRect.right)*toCodaFactor,repeatDots,
              barlines:[...document.querySelectorAll('#sheet .music-bar')].map(bar=>({
                measure:Number(bar.dataset.measure),rowStart:Number(bar.closest('.music-line').dataset.rowStart)+1,
                begin:bar.dataset.beginBarline,end:bar.dataset.endBarline,repeatStart:bar.dataset.repeatStart,repeatEnd:bar.dataset.repeatEnd,final:bar.dataset.finalBarline,
                staves:[...bar.querySelectorAll('.engraving')].map(engraving=>({
                  kind:engraving.classList.contains('tab')?'tab':'staff',
                  strokes:[...engraving.querySelectorAll('.vf-stavebarline')].map(group=>({position:group.dataset.barlinePosition,kind:group.dataset.barlineType,shapes:group.children.length,dots:group.querySelectorAll('[data-repeat-dot]').length})),
                  gap:bar.previousElementSibling&&bar.dataset.beginBarline==='none'
                    ? engraving.querySelector('.vf-stave').getBoundingClientRect().left-bar.previousElementSibling.querySelector(engraving.classList.contains('tab')?'.tab .vf-stave':'.staff .vf-stave').getBoundingClientRect().right:null,
                })),
              })),
              codaShapes:glyph.querySelectorAll('path,circle,line').length,shape:{x:shape.x,y:shape.y,width:shape.width,height:shape.height},
              insideViewBox:shape.x>=viewBox.x-1&&shape.y>=viewBox.y-1&&shape.x+shape.width<=viewBox.x+viewBox.width+1&&shape.y+shape.height<=viewBox.y+viewBox.height+1,
              insidePrelude:rect.left>=prelude.left-1&&rect.right<=prelude.right+1&&rect.top>=prelude.top-1&&rect.bottom<=prelude.bottom+1,
              region:{kind:'coda',page:[...document.querySelectorAll('#sheet .paper')].indexOf(paper)+1,x:(rect.left-pageRect.left)*factor,y:(rect.top-pageRect.top)*factor,width:rect.width*factor,height:rect.height*factor}};
          })()`);
          assert.equal(item.markers.toCoda,'To Coda');
          assert.equal(item.markers.toCodaCount,1,'To Coda verschijnt eenmaal in maat 28.');
          assert.ok(item.markers.toCodaRightGap>=-1&&item.markers.toCodaRightGap<=10,'To Coda staat aan de rechterkant van maat 28.');
          assert.ok(item.markers.codaShapes>0&&item.markers.shape.width>0&&item.markers.shape.height>0,'Het codateken bestaat uit zichtbare vectormuzieknotatie.');
          assert.ok(item.markers.insideViewBox&&item.markers.insidePrelude,'Het volledige codateken past in de geselecteerde maat.');
          assert.ok(item.markers.repeatDots.every(mark=>mark.count===2&&mark.regions.every(region=>region.width>0&&region.height>0)),'De begin- en eindherhaling hebben ieder twee werkelijk getekende punten.');
          assert.ok(item.markers.barlines.every(bar=>bar.begin===(bar.measure===1?'repeat':bar.measure===bar.rowStart?'single':'none')&&bar.end===(bar.measure===32?'repeat':bar.measure===36?'final':'single')),'Elke regel heeft één beginstreep en normale interne maatgrenzen worden eenmaal getekend.');
          for(const [index,bar] of item.markers.barlines.entries()){
            assert.equal(bar.staves.length,2,'Notenbalk en TAB hebben beide maatstrepen.');
            for(const stave of bar.staves){
              assert.ok(stave.gap===null||Math.abs(stave.gap)<.1,'De balklijnen sluiten over de interne maatgrens exact aan.');
              for(const stroke of stave.strokes){
                if(stroke.kind==='none')assert.equal(stroke.shapes,0,'Een onderdrukte dubbele grens bevat geen getekende maatstreep.');
                if(stroke.kind==='single')assert.equal(stroke.shapes,1,'Een enkele maatstreep bestaat uit één getekende lijn.');
              }
              const previous=item.markers.barlines[index-1];
              if(previous&&bar.rowStart===previous.rowStart&&previous.end==='single'){
                const previousStave=previous.staves.find(item=>item.kind===stave.kind);
                const left=previousStave.strokes.find(stroke=>stroke.position==='end');
                const right=stave.strokes.find(stroke=>stroke.position==='begin');
                assert.equal(left.shapes+right.shapes,1,'Een normale grens tussen twee bestaande maten bevat samen precies één maatstreep.');
              }
            }
          }
        }
        item.pdf=await save('export-pdf',source.pdf);
        item.musicxml=await save('export-xml',source.xml);
        if(source.midi) {
          item.midi=await save('export-midi',source.midi);
          assert.equal((await fsp.readFile(path.join(output,source.midi))).subarray(0,4).toString(),'MThd');
        }
        const pdf=await fsp.readFile(path.join(output,source.pdf));
        assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
        const xml=await fsp.readFile(path.join(output,source.xml),'utf8');
        assert.ok(xml.includes('<score-partwise')&&xml.includes('<pitch>'),'MusicXML bevat werkelijke toonhoogten.');
        item.musicxml.noteTags=(xml.match(/<pitch>/g)??[]).length;
        item.musicxml.harmonies=(xml.match(/<harmony>/g)??[]).length;
        if(source.id==='basin'){
          assert.equal(item.musicxml.harmonies,item.model.chords.filter(chord=>/^[A-G]/.test(chord.symbol)).length);
        }else if(source.id==='baby'){
          assert.ok(xml.includes('<fifths>-4</fifths>')&&xml.includes('<fifths>-1</fifths>'),'MusicXML bewaart de voortekens van As en F.');
          const secondPage=/<measure number="42"[^>]*>([\s\S]*?)<\/measure>/.exec(xml)?.[1];
          assert.match(secondPage??'',/<fifths>-1<\/fifths>/,'De modulatie staat in de maat van het bronmodel.');
          const corrected=/<measure number="67"[^>]*>([\s\S]*?)<\/measure>/.exec(xml)?.[1];
          assert.match(corrected??'',/<step>F<\/step><alter>1<\/alter>/,'Fis behoudt zijn bronspelling in maat 67.');
        }else if(source.id==='big-butter'){
          assert.equal(item.musicxml.noteTags,133,'MusicXML bewaart alle 133 bronnoten.');
          assert.equal(item.musicxml.harmonies,28,'MusicXML bewaart alle 28 bronakkoorden.');
          assert.match(xml,/<fifths>-1<\/fifths>/,'MusicXML bewaart de toonsoort F.');
          const triplet=/<measure number="29"[^>]*>([\s\S]*?)<\/measure>/.exec(xml)?.[1]??'';
          assert.match(triplet,/<actual-notes>3<\/actual-notes>[\s\S]*?<normal-notes>2<\/normal-notes>/,'Het kwartentriool in maat 29 blijft in MusicXML behouden.');
          const coda=/<measure number="33"[^>]*>([\s\S]*?)<\/measure>/.exec(xml)?.[1]??'';
          assert.match(coda,/<coda\s*\/>/,'Het standaard MusicXML-codateken staat in maat 33.');
          assert.match(coda,/<sound\b[^>]*\bcoda="coda"/,'De coda wordt als muzikale bestemming uitgevoerd.');
          assert.ok(coda.search(/<coda\s*\/>/)<coda.search(/<note\b/),'De codabestemming staat vóór de eerste noot van maat 33.');
          const toCoda=/<measure number="28"[^>]*>([\s\S]*?)<\/measure>/.exec(xml)?.[1]??'';
          assert.match(toCoda,/<words>To Coda<\/words>/,'To Coda staat in maat 28.');
          assert.match(toCoda,/<sound\b[^>]*\btocoda="coda"/,'To Coda wordt als muzikale aanwijzing uitgevoerd.');
          const toCodaDirections=[...toCoda.matchAll(/<direction\b[^>]*>[\s\S]*?<\/direction>/g)].filter(match=>/<sound\b[^>]*\btocoda="coda"/.test(match[0]));
          assert.equal(toCodaDirections.length,1,'To Coda wordt eenmaal als muzikale aanwijzing uitgevoerd.');
          assert.ok(toCodaDirections[0].index>Math.max(toCoda.lastIndexOf('</note>'),toCoda.lastIndexOf('</forward>'),toCoda.lastIndexOf('</backup>')),'De To Coda-aanwijzing volgt op de volledige muziek van maat 28.');
          assert.doesNotMatch(toCodaDirections[0][0],/<offset\b/,'De To Coda-aanwijzing gebruikt de eindpositie van de maat.');
          const opening=/<measure number="1"[^>]*>([\s\S]*?)<\/measure>/.exec(xml)?.[1]??'';
          const closing=/<measure number="32"[^>]*>([\s\S]*?)<\/measure>/.exec(xml)?.[1]??'';
          const final=/<measure number="36"[^>]*>([\s\S]*?)<\/measure>/.exec(xml)?.[1]??'';
          assert.match(opening,/<repeat direction="forward"\s*\/>/,'De beginherhaling staat in maat 1.');
          assert.match(closing,/<repeat direction="backward" times="2"\s*\/>/,'De eindherhaling in maat 32 wordt tweemaal gespeeld.');
          assert.doesNotMatch(closing,/<bar-style>light-heavy<\/bar-style>/,'Maat 32 eindigt met de herhaling.');
          assert.match(final,/<bar-style>light-heavy<\/bar-style>/,'De slotstreep staat in maat 36.');
          const fontSizes=await evaluate(`(() => {
            const fret=document.querySelector('#sheet .engraving.tab [data-size="tabNumberSize"]');
            const svg=fret.closest('svg');
            return {fret:parseFloat(getComputedStyle(fret).fontSize)*parseFloat(svg.style.width)/Number(svg.getAttribute('width'))*.75,
              measure:parseFloat(getComputedStyle(document.querySelector('#sheet .bar-index')).fontSize)*.75};
          })()`);
          const printed=await printedPdf(app,path.join(output,source.pdf),{inkRegions:[item.markers.region,...item.markers.repeatDots.flatMap(mark=>mark.regions)]});
          const tokens=printed.textGeometry.flat();
          const frets=tokens.filter(token=>Math.abs(token.height-fontSizes.fret)<.05).flatMap(token=>token.text.trim().split(/\s+/).filter(text=>/^\d+$/.test(text)));
          const labels=tokens.filter(token=>Math.abs(token.height-fontSizes.measure)<.05&&/^\d+$/.test(token.text.trim())).map(token=>Number(token.text.trim()));
          assert.deepEqual(labels,Array.from({length:36},(_,index)=>index+1),'De PDF toont alle 36 maatnummers in bronvolgorde.');
          assert.deepEqual(frets,item.tablature.frets,'Alle 133 gedrukte fretcijfers komen overeen met de speelbare TAB.');
          assert.equal(printed.glyphInk.length,5);
          const codaInk=printed.glyphInk.filter(region=>region.kind==='coda');
          const repeatInk=printed.glyphInk.filter(region=>region.kind==='repeat-dot');
          assert.ok(codaInk[0].pixels>8,'Het echte codateken is ook zichtbaar in de uitgevoerde PDF.');
          assert.ok(repeatInk.every(region=>region.pixels>2),'Alle vier herhalingspunten zijn ook in de PDF getekend.');
          item.printed={pages:printed.pages.length,measureLabels:labels,fretNumbers:frets,fontSizes,codaInk,repeatInk};

          toOpen=path.join(output,source.project);
          await action('open-project');
          await until(`${dom('#notice')}?.textContent==='Project geopend.'`,'Het geïmporteerde Big-project opnieuw openen');
          await action('view:output');
          await until(`${dom('#sheet')}?.querySelectorAll('.music-bar').length===36`,'Alle maten na heropenen');
          item.reopenedTablature=await verifyTab(project,{maxFret:24,tolerance:1e-8});
          item.reopenedPreview=await editablePreview();
          assert.equal(item.reopenedPreview.chords,28);
          assert.equal(await evaluate("document.querySelectorAll('#sheet .music-bar[data-measure=\"33\"][data-coda] svg[data-coda-glyph]').length"),1,'Het codateken blijft na heropenen zichtbaar.');
          item.reopenedToCoda=await evaluate("document.querySelector('#sheet .music-bar[data-measure=\"28\"][data-to-coda] [data-to-coda-mark]')?.textContent.trim()");
          assert.equal(item.reopenedToCoda,'To Coda','De To Coda-aanwijzing in maat 28 blijft na heropenen zichtbaar.');
          item.markerControls=[];
          for(const [measure,field,selector] of [[33,'coda','svg[data-coda-glyph]'],[28,'toCoda','[data-to-coda-mark]']]){
            await click(`#sheet [data-select-measure="${measure-1}"]`);
            await action('sheet-dialog:measures');
            await until(`Boolean(${dom('#sheet-dialog[open] [data-form="measure-markup"]')})`,'Het maatvenster toont de coda-keuzes');
            await value(`#sheet-dialog [data-form="measure-markup"] [name="${field}"]`,'off');
            await click('#sheet-dialog [data-form="measure-markup"] button[type="submit"]');
            const mark=`#sheet .music-bar[data-measure="${measure}"] ${selector}`;
            await until(`!${dom(mark)}`,`De coda-keuze bij maat ${measure} is uitgezet`);
            await action('measure-reset');
            await until(`Boolean(${dom(mark)})`,`De bronmarkering bij maat ${measure} is hersteld`);
            await action('sheet-dialog-close');
            await until(`!${dom('#sheet-dialog')}`,'Het maatvenster is gesloten');
            item.markerControls.push({measure,field,removed:true,sourceRestored:true});
          }
          item.restoredRepeats=await evaluate("[...document.querySelectorAll('#sheet .music-bar')].filter(bar=>bar.dataset.repeatStart||bar.dataset.repeatEnd).map(bar=>({measure:Number(bar.dataset.measure),start:bar.dataset.repeatStart==='true',end:Number(bar.dataset.repeatEnd)||0}))");
          assert.deepEqual(item.restoredRepeats,[{measure:1,start:true,end:0},{measure:32,start:false,end:2}],'Coda-bewerkingen bewaren precies de bevestigde begin- en eindherhaling.');
          item.restoredTablature=await verifyTab(project,{maxFret:24,tolerance:1e-8});
        }
        const deliveredCalls=scanCalls.filter(call=>call.sourceSha256===source.sha256);
        assert.ok(deliveredCalls.some(call=>call.finished&&!call.error&&call.output),'De volledige bron is lokaal verwerkt.');
        if(source.id==='baby')assert.ok(deliveredCalls.some(call=>call.channel==='guitarist:recognize'&&JSON.stringify(call.pages)===JSON.stringify([1,2])&&!call.error),'Beide pagina’s zijn aan de lokale herkenner geleverd.');
        if(source.id==='big-butter')assert.ok(deliveredCalls.some(call=>call.channel==='guitarist:recognize'&&JSON.stringify(call.pages)==='[]'&&!call.error),'De originele Big-PDF is met alle pagina’s door de lokale herkenner verwerkt.');
        assert.equal(digest(await fsp.readFile(filename)),source.sha256,'Het originele bronbestand is ongewijzigd.');
        item.status='passed';
        item.ms=Date.now()-start;
        console.log(`PASS ${source.name}: ${item.model.measures} maten, ${item.model.notes} bronnoten, ${item.model.chords.length} akkoorden`);
      } catch(error) {
        item.status='failed';
        item.error=error.stack;
        item.previewAfterError=await editablePreview().catch(()=>null);
        console.error(`FAIL ${source.name}: ${error.message}`);
      } finally {await record();}
    }
    assert.deepEqual(report.requests,[]);
    assert.deepEqual(report.consoleErrors,[]);
    assert.ok(report.originals.every(item=>item.status==='passed'),'Een of meer originele PDF’s haalden de inhoudelijke acceptatieproef niet.');
    report.status='passed';
  } catch(error) {report.status='failed';report.failure=error.stack;console.error(error);}
  finally {
    if(win.webContents.debugger.isAttached())win.webContents.debugger.detach();
    dialog.showOpenDialog=originalOpen;
    dialog.showSaveDialog=originalSave;
    globalThis.fetch=originalFetch;
    await record();
    console.log(`${report.status} ${output}`);
  }
  return report.status==='passed'?0:1;
}

function verifyOriginalPdfScore(source,project) {
  assert.equal(project.kind,'guitarist-companion');
  const {score,partId,settings}=project;
  const part=score.parts.find(row=>row.id===partId);
  assert.ok(part);
  assert.equal(score.origin?.filename,source.name);
  assert.equal(score.recognition?.sourceSha256??score.origin?.sourceSha256,source.sha256);
  assert.deepEqual(score.recognition?.pages,source.pages);
  const chords=part.chords.map(({beat,symbol})=>({beat,symbol}));
  let notesPerPage;
  const sourceBeamGroups=part.notes.filter(note=>note.beams?.some(mark=>mark.number===1&&mark.type==='begin')).length;
  if(source.id==='baby')assert.equal(sourceBeamGroups,77,'De oorspronkelijke Baby Brown-PDF behoudt alle77 bronbalkgroepen.');
  if(source.id==='big-butter')assert.equal(sourceBeamGroups,23,'De oorspronkelijke Big Butter-PDF behoudt alle23 bronbalkgroepen.');
  if(source.id==='basin'){
    assert.equal(settings.mode,'accompaniment');
    const normalized=chords.map(chord=>chord.symbol.replaceAll('♭','b').replaceAll('♯','#'));
    assert.deepEqual(normalized,basinPrintedChords,'De 30 gedrukte bronakkoorden, inclusief het rootloze 7-teken, staan in bronvolgorde.');
  }else if(source.id==='big-butter'){
    assert.equal(score.recognition?.sourceVerified,true);
    assert.equal(score.recognition?.reviewRequired,false);
    assert.equal(score.recognition?.partial,false);
    assert.equal(score.key,'F');
    assert.equal(score.measures.length,36);
    assert.equal(part.notes.length,133);
    assert.equal(chords.length,28);
    assert.ok(score.measures.every((bar,index)=>bar.start===index*4&&bar.length===4&&bar.numerator===4&&bar.denominator===4),'Alle 36 bronmaten houden 4/4 en de oorspronkelijke tijdsvolgorde.');
    const checkpoints={
      1:[[0,57,2],[2,52,2]],
      4:[[0,55,2],[2,49,1],[3,50,1]],
      23:[[0,57,1.5],[1.5,55,.5],[2,54,.5],[2.5,55,.5],[3,55,1]],
      29:[[0,58,.5],[.5,58,.5],[1,58,1],[2,58,2/3],[2+2/3,57,2/3],[2+4/3,55,2/3]],
      33:[[0,58,.5],[.5,58,.5],[1,57,1],[2,58,1.5],[3.5,59,.5]],
    };
    for(const [number,expected] of Object.entries(checkpoints)){
      const bar=score.measures[Number(number)-1];
      const actual=part.notes.filter(note=>note.beat>=bar.start&&note.beat<bar.start+bar.length).map(note=>[note.beat-bar.start,note.midi,note.duration]);
      assert.equal(actual.length,expected.length,`Maat ${number} houdt alle bronnoten.`);
      assert.ok(actual.every((note,index)=>note.every((value,column)=>Math.abs(value-expected[index][column])<1e-8)),`Toonhoogten en ritmen in maat ${number} komen overeen met de gecontroleerde PDF.`);
    }
    assert.equal(score.measures[32].sectionName??score.measures[32].section,'Coda');
    assert.equal(score.measures[32].coda,true);
    assert.equal(score.measures[27].toCoda,true);
    assert.equal(score.measures[0].repeatStart,true);
    assert.equal(score.measures[31].repeatEnd,2);
    assert.equal(Boolean(score.measures[31].finalBarline),false);
    assert.ok(score.measures.every((bar,index)=>(!bar.repeatStart||index===0)&&(!bar.repeatEnd||index===31)&&(!bar.finalBarline||index===35)&&!bar.doubleBarline),'De bevestigde herhalingen en slotstreep staan uitsluitend in maten 1, 32 en 36.');
    assert.equal(score.measures.at(-1).finalBarline,true);
    const expectedChords=['F','G7','C7','F','C7','F','Abdim','G7','C7','G7','C7','F','Abdim','Gm','C7','F7','Bb','D7','G7','C7','F','G7','Gm7','C7','Bb','C','Bb','F'];
    assert.deepEqual(chords.map(chord=>chord.symbol.replaceAll('♭','b').replaceAll('♯','#')),expectedChords,'Alle 28 akkoordnamen staan in de volgorde van de originele Big-uitgave.');
    assert.ok(part.notes.every(note=>note.beat>=0&&note.beat+note.duration<=144+1e-8&&note.duration>0&&Number.isInteger(note.midi)),'Iedere noot heeft een geldige bronpositie en duur.');
  }else{
    assert.equal(score.recognition?.sourceVerified,true);
    assert.equal(score.measures.length,81);
    assert.equal(score.key,'Ab');
    const modulation=score.measures.find(bar=>bar.key==='F');
    assert.equal(modulation?.label,'42');
    const first=part.notes.filter(note=>note.beat<modulation.start).length;
    const second=part.notes.filter(note=>note.beat>=modulation.start).length;
    assert.ok(first>=100&&second>=100,`Beide pagina’s bevatten de noten van de gekozen partij (${first}, ${second}).`);
    assert.deepEqual([first,second],[176,172]);
    notesPerPage=[first,second];
    assert.equal(chords.length,110);
    assert.equal(score.measures[0].length,1.5);
    assert.equal(score.measures.at(-1).length,2.5);
    const bar = score.measures.find(measure=>measure.label==='67');
    assert.deepEqual(part.notes.filter(note=>note.beat>=bar.start&&note.beat<bar.start+bar.length).map(note=>[note.beat-bar.start,note.midi,note.duration]),
      [[0,69,.5],[.5,66,.5],[1.5,69,.5],[3.5,62,.5]]);
  }
  return {title:score.title,part:part.name,key:score.key,measures:score.measures.length,notes:part.notes.length,chords,notesPerPage,sourceBeamGroups,
    keyChanges:score.measures.filter(bar=>bar.key).map(({label,start,key})=>({label,start,key})),recognition:score.recognition,origin:score.origin,settings:{mode:settings.mode,notation:settings.notation}};
}

async function runInstrumentAcceptance({win,app,dialog}) {
  const report={status:'running',version:app.getVersion(),packaged:app.isPackaged,executable:process.execPath,profile,cases:[],clicks:[],consoleErrors:[]};
  const record=()=>fsp.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));
  const evaluate=code=>win.webContents.executeJavaScript(code,true),dom=selector=>`document.querySelector(${JSON.stringify(selector)})`;
  let toOpen='',toSave='';
  const originalOpen=dialog.showOpenDialog,originalSave=dialog.showSaveDialog;
  dialog.showOpenDialog=async()=>{assert.ok(toOpen);const file=toOpen;toOpen='';return{canceled:false,filePaths:[file]};};
  dialog.showSaveDialog=async()=>{assert.ok(toSave&&path.dirname(toSave)===output);const file=toSave;toSave='';return{canceled:false,filePath:file};};
  win.webContents.on('console-message',event=>{if(event.level==='error'||event.level===3)report.consoleErrors.push(event.message);});
  async function until(expression,label,timeout=22000){
    const end=Date.now()+timeout;
    do{const value=await evaluate(`Boolean(${expression})`);if(value)return value;const problem=await evaluate("document.querySelector('#notice.error.show')?.textContent");if(problem)throw Error(`${label}: ${problem}`);await wait(60);}while(Date.now()<end);
    throw Error(`${label}: tijd verstreken.`);
  }
  async function click(selector){
    const point=await evaluate(`(()=>{const target=${dom(selector)};if(!target||target.disabled)return null;target.scrollIntoView({block:'center',behavior:'instant'});const r=target.getBoundingClientRect(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);return target.contains(document.elementFromPoint(x,y))?{x,y}:null;})()`);
    assert.ok(point,`${selector} zichtbaar en bedienbaar`);
    for(const type of ['mousePressed','mouseReleased'])await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1,...point});
    report.clicks.push(selector);
  }
  const action=name=>click(`[data-action="${name}"]`);
  async function edit(selector,value,event='change'){
    if(await evaluate(`${dom(selector)}?.tagName==='SELECT'`))await evaluate(`${dom(selector)}.focus()`);
    else await click(selector);
    assert.equal(await evaluate(`(()=>{const input=${dom(selector)};input.value=${JSON.stringify(String(value))};input.dispatchEvent(new Event(${JSON.stringify(event)},{bubbles:true}));return input.value;})()`),String(value));
  }
  async function openProject(filename,title){
    toOpen=filename;await action('open-project');
    await until(`Boolean(${dom('.modal[open] button[value=open]')})||${dom('#notice')}?.textContent.includes('Project geopend.')`,'Project geopend');
    if(await evaluate(`Boolean(${dom('.modal[open] button[value=open]')})`))await click('.modal button[value=open]');
    await until(`${dom('.work-header h1')}?.textContent===${JSON.stringify(title)}`,'Projecttitel');
    await action('view:practice');await until(dom('#practice-form'),'Oefenpaneel');
  }
  async function save(name){
    toSave=path.join(output,name);await action('save-project');
    await until(`${dom('#notice')}?.textContent.includes(${JSON.stringify(name)})`,'Project opgeslagen');
    return JSON.parse(await fsp.readFile(path.join(output,name),'utf8'));
  }
  try{
    await record();win.setContentSize(1410,918);win.webContents.setBackgroundThrottling(false);win.webContents.debugger.attach('1.3');await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    await until(dom('#search-title'),'Startscherm');
    // The application remains unmodified. Intercept only the final output gain
    // so its real WebAudio/AudioWorklet signal can be measured without sounding.
    await evaluate(`(()=>{
      const Native=window.AudioContext;window.instrumentAudioEvidence=[];
      window.AudioContext=class extends Native{
        constructor(options){super(options);const context=this,entry={sampleRate:this.sampleRate,peak:0,energy:0,samples:0,closed:false,outputs:0};window.instrumentAudioEvidence.push(entry);this.qaEntry=entry;}
        createGain(){const gain=super.createGain(),context=this,nativeConnect=gain.connect.bind(gain);
          gain.connect=function(destination,...args){if(destination!==context.destination)return nativeConnect(destination,...args);
            const analyser=context.createAnalyser();analyser.fftSize=2048;
            const mute=Native.prototype.createGain.call(context);mute.gain.value=0;
            nativeConnect(analyser);analyser.connect(mute);mute.connect(destination);context.qaEntry.outputs++;
            const data=new Float32Array(analyser.fftSize);const timer=setInterval(()=>{if(context.state==='closed'){clearInterval(timer);context.qaEntry.closed=true;return;}analyser.getFloatTimeDomainData(data);for(const x of data){if(!Number.isFinite(x))context.qaEntry.nonFinite=true;context.qaEntry.peak=Math.max(context.qaEntry.peak,Math.abs(x));context.qaEntry.energy+=x*x;context.qaEntry.samples++;}},10);
            return destination;
          };return gain;
        }
      };return true;
    })()`);
    const title='Portable instrumentencontrole',score={title,key:'C',mode:'major',tempo:120,tempoMap:[{beat:0,bpm:120}],
      measures:[{start:0,length:4,numerator:4,denominator:4,label:'1',finalBarline:true}],
      parts:[{id:'g',name:'Gitaar',instrument:'guitar',tuning:[40,45,50,55,59,64],notes:[60,64,67].map(midi=>({beat:0,duration:4,midi})),chords:[]}],warnings:[]};
    const seed={kind:'guitarist-companion',version:1,score,partId:'g',settings:{mode:'original',notation:'both',measuresPerLine:4,maxFret:24},practice:{firstMeasure:1,lastMeasure:1,bpm:180,loops:1,instrumentProgram:24,mode:'score',click:false,backing:true,listen:false}};
    const filename=path.join(output,'instrument-input.guitarist');await fsp.writeFile(filename,JSON.stringify(seed));await openProject(filename,title);
    report.catalog=await evaluate(`(()=>{const select=${dom('#practice-form [name=instrumentPreset]')};return{count:select.options.length,selected:select.value,labels:[...select.options].map(o=>o.textContent)};})()`);
    assert.equal(report.catalog.count,311);assert.equal(report.catalog.selected,'0:0:24:0');
    assert.ok(report.catalog.labels.some(label=>/Altsaxofoon/.test(label)));assert.ok(report.catalog.labels.some(label=>/Xylofoon/.test(label)));
    for(const item of [{id:'alto-saxophone',search:'altsax',preset:'0:0:65:0',program:65},{id:'xylophone',search:'xylofoon',preset:'0:0:13:0',program:13}]){
      const result={...item,status:'running'};report.cases.push(result);await record();
      await edit('#practice-form [name=instrumentSearch]',item.search,'input');
      result.search=await evaluate(`(()=>{const select=${dom('#practice-form [name=instrumentPreset]')};return{matching:[...select.options].filter(option=>!option.hidden).map(option=>({id:option.value,label:option.textContent})),wanted:[...select.options].find(option=>option.value===${JSON.stringify(item.preset)})?.hidden};})()`);
      assert.equal(result.search.wanted,false,'Gezochte klank blijft selecteerbaar');assert.ok(result.search.matching.length<311,'Zoeken filtert de bibliotheek');
      await edit('#practice-form [name=instrumentPreset]',item.preset);
      const saved=await save(`${item.id}.guitarist`);
      assert.equal(saved.practice.instrumentPreset,item.preset);assert.equal(saved.practice.instrumentProgram,item.program);
      await openProject(path.join(output,`${item.id}.guitarist`),title);
      assert.equal(await evaluate(`${dom('#practice-form [name=instrumentPreset]')}.value`),item.preset,'Opgeslagen klank blijft gekozen na heropenen');
      const before=await evaluate('window.instrumentAudioEvidence.length');
      await click('#practice-run');await until(`${dom('#practice-position')}?.textContent.includes('Maat 1')`,'Oefening gestart met echte klank');
      await until(`!${dom('#practice-run')}.disabled&&window.instrumentAudioEvidence.length>${before}`,'Oefening afgerond');await wait(80);
      result.audio=await evaluate(`(()=>{const a=window.instrumentAudioEvidence.at(-1);return{...a,rms:Math.sqrt(a.energy/Math.max(1,a.samples))};})()`);
      assert.equal(result.audio.outputs,1);assert.equal(Boolean(result.audio.nonFinite),false);assert.equal(result.audio.closed,true);
      assert.ok(result.audio.rms>1e-6&&result.audio.peak>1e-5,'Echte partijklank bevat meetbaar SF3-audiosignaal');
      result.reopenedPreset=item.preset;result.status='passed';await record();
    }
    assert.deepEqual(report.consoleErrors,[]);report.mutedOutput=true;report.microphoneRequested=false;report.status='passed';return 0;
  }catch(error){report.status='failed';report.error=error.stack??String(error);return 1;}
  finally{dialog.showOpenDialog=originalOpen;dialog.showSaveDialog=originalSave;if(win.webContents.debugger.isAttached())win.webContents.debugger.detach();await record();}
}

async function runNavigationAcceptance({win,app,dialog}) {
  const report={status:'running',version:app.getVersion(),packaged:app.isPackaged,executable:process.execPath,profile,cases:[],consoleErrors:[]};
  const record=()=>fsp.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));
  const evaluate=code=>win.webContents.executeJavaScript(code,true),dom=selector=>`document.querySelector(${JSON.stringify(selector)})`;
  let toOpen='',toSave='';
  const originalOpen=dialog.showOpenDialog,originalSave=dialog.showSaveDialog;
  dialog.showOpenDialog=async()=>{assert.ok(toOpen);const file=toOpen;toOpen='';return{canceled:false,filePaths:[file]};};
  dialog.showSaveDialog=async()=>{assert.ok(toSave&&path.dirname(toSave)===output);const file=toSave;toSave='';return{canceled:false,filePath:file};};
  win.webContents.on('console-message',event=>{if(event.level==='error'||event.level===3)report.consoleErrors.push(event.message);});
  async function until(expression,label,timeout=16000){
    const end=Date.now()+timeout;
    do{const value=await evaluate(expression);if(value)return value;const problem=await evaluate("document.querySelector('#notice.error.show')?.textContent");if(problem)throw Error(`${label}: ${problem}`);await wait(70);}while(Date.now()<end);
    throw Error(`${label}: tijd verstreken.`);
  }
  async function click(selector){
    const point=await evaluate(`(()=>{const target=${dom(selector)};if(!target||target.disabled)return null;target.scrollIntoView({block:'center',behavior:'instant'});const r=target.getBoundingClientRect(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);return target.contains(document.elementFromPoint(x,y))?{x,y}:null;})()`);
    assert.ok(point,`${selector} zichtbaar en bedienbaar`);
    for(const type of ['mousePressed','mouseReleased'])await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1,...point});
  }
  const action=name=>click(`[data-action="${name}"]`);
  async function openProject(filename,title){
    toOpen=filename;await action('open-project');
    await until(`Boolean(${dom('.modal[open] button[value=open]')})||${dom('#notice')}?.textContent.includes('Project geopend.')`,'Project geopend');
    if(await evaluate(`Boolean(${dom('.modal[open] button[value=open]')})`))await click('.modal button[value=open]');
    await until(`${dom('.work-header h1')}?.textContent===${JSON.stringify(title)}`,'Projecttitel');
    await action('view:output');await until(`${dom('#sheet .paper')}`,'Blad zichtbaar');
  }
  async function save(actionName,name){
    toSave=path.join(output,name);await action(actionName);
    await until(`${dom('#notice')}?.textContent.includes(${JSON.stringify(name)})`,`${name} opgeslagen`);
    const bytes=await fsp.readFile(path.join(output,name));return{name,bytes:bytes.length,sha256:digest(bytes)};
  }
  async function snapshot(){return evaluate(`(()=>{const target=document.querySelector('#sheet');const glyphs=[...target.querySelectorAll('svg[data-segno-glyph],svg[data-coda-glyph]')];return{bars:target.querySelectorAll('.music-bar').length,marks:[...target.querySelectorAll('[data-navigation-mark]')].map(mark=>({kind:mark.dataset.navigationMark,text:mark.textContent})),glyphs:glyphs.map(glyph=>{const rect=glyph.getBoundingClientRect(),paper=glyph.closest('.paper'),pr=paper.getBoundingClientRect(),factor=parseFloat(paper.style.getPropertyValue('--paper-width'))/pr.width;return{kind:glyph.dataset.segnoGlyph?'segno':'coda',paths:glyph.querySelectorAll('path').length,page:[...target.querySelectorAll('.paper')].indexOf(paper)+1,x:(rect.left-pr.left)*factor,y:(rect.top-pr.top)*factor,width:rect.width*factor,height:rect.height*factor};})};})()`);}
  function midiPerformance(bytes){
    assert.equal(bytes.subarray(0,4).toString(),'MThd');const ppq=bytes.readUInt16BE(12),notes=[],active=new Map();let offset=14,finish=0;
    while(offset<bytes.length){assert.equal(bytes.subarray(offset,offset+4).toString(),'MTrk');let cursor=offset+8,tick=0,status=0;const end=cursor+bytes.readUInt32BE(offset+4);const vlq=()=>{let value=0,byte;do{byte=bytes[cursor++];value=(value<<7)|(byte&127);}while(byte&128);return value;};
      while(cursor<end){tick+=vlq();let value=bytes[cursor];if(value&128){status=value;cursor++;}else value=status;
        if(value===255){cursor++;const length=vlq();cursor+=length;continue;}if(value===240||value===247){cursor+=vlq();continue;}
        const kind=value&240,channel=value&15,pitch=bytes[cursor++],velocity=[192,208].includes(kind)?0:bytes[cursor++],key=`${channel}:${pitch}`;
        if(kind===144&&velocity>0){const note={beat:tick/ppq,duration:0,midi:pitch};notes.push(note);active.set(key,note);}
        if(kind===128||kind===144&&velocity===0){const note=active.get(key);assert.ok(note);note.duration=tick/ppq-note.beat;active.delete(key);}
      }finish=Math.max(finish,tick/ppq);offset=end;
    }assert.equal(active.size,0);return{notes,beats:finish};
  }
  const scenarios=[
    {id:'DS-Coda',form:[{repeatStart:true},{segno:true,segnoId:'S'},{toCoda:true},{repeatEnd:2},{dalSegno:'coda',dalSegnoId:'S',navigationText:'D.S. AL CODA'},{},{coda:true},{fine:true,fineText:'FINE',finalBarline:true}],route:[1,2,3,4,1,2,3,4,5,2,3,7,8],glyphs:['segno','coda'],words:['D.S. AL CODA','FINE']},
    {id:'DC-Fine',form:[{},{fine:true,fineText:'FINE'},{daCapo:'fine',navigationText:'D.C. AL FINE'},{finalBarline:true}],route:[1,2,3,1,2],glyphs:[],words:['FINE','D.C. AL FINE']},
    {id:'DC-Coda-Voltas',form:[{},{toCoda:true},{daCapo:'coda',navigationText:'D.C. AL CODA'},{coda:true,repeatStart:true},{volta:[1]},{volta:[1],repeatEnd:2,repeatAfterJump:true},{volta:[2]},{volta:[2]},{repeatStart:true},{volta:[1],repeatEnd:2,repeatAfterJump:true},{volta:[2]},{volta:[2],fine:true,fineText:'FINE',finalBarline:true}],route:[1,2,3,1,2,4,5,6,4,7,8,9,10,9,11,12],glyphs:['coda'],words:['D.C. AL CODA','FINE']},
  ];
  try{
    await record();win.setContentSize(1410,918);win.webContents.setBackgroundThrottling(false);win.webContents.debugger.attach('1.3');await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    await until(dom('#search-title'),'Startscherm');
    for(const scenario of scenarios){
      const title=`Mini Navigation ${scenario.id}`,score={title,key:'C',mode:'major',tempo:120,tempoMap:[{beat:0,bpm:120}],measures:scenario.form.map((mark,index)=>({start:index*4,length:4,numerator:4,denominator:4,label:String(index+1),...mark})),parts:[{id:'g',name:'Gitaar',instrument:'guitar',tuning:[40,45,50,55,59,64],notes:scenario.form.map((_,index)=>({beat:index*4,duration:4,midi:60+index})),chords:[]}],warnings:[]};
      const seed={kind:'guitarist-companion',version:1,score,partId:'g',settings:{mode:'original',notation:'both',measuresPerLine:4,maxFret:24},practice:{firstMeasure:1,lastMeasure:scenario.form.length,bpm:300,loops:1,mode:'score',click:false,backing:false}};
      const filename=path.join(output,`${scenario.id}-input.guitarist`);await fsp.writeFile(filename,JSON.stringify(seed));await openProject(filename,title);
      const item={id:scenario.id,status:'running',expectedRoute:scenario.route};report.cases.push(item);await record();
      item.preview=await snapshot();assert.equal(item.preview.bars,scenario.form.length);assert.deepEqual(item.preview.glyphs.map(glyph=>glyph.kind),scenario.glyphs);assert.ok(item.preview.glyphs.every(glyph=>glyph.paths>0));
      assert.deepEqual(item.preview.marks.map(mark=>mark.text),scenario.words);
      await action('view:practice');await until(dom('#practice-run'),'Oefenpaneel');await click('#practice-run');await until(`${dom('#practice-position')}?.textContent.includes('Maat 1')`,'Oefening gestart');
      item.playedRoute=await evaluate(`new Promise((resolve,reject)=>{const seen=[];let begun=false;const deadline=Date.now()+30000;const sample=()=>{const text=document.querySelector('#practice-position')?.textContent??'',match=/Maat\\s+(\\d+)/.exec(text);if(match){begun=true;const measure=Number(match[1]);if(seen.at(-1)!==measure)seen.push(measure);}if(begun&&!document.querySelector('#practice-run')?.disabled){clearInterval(timer);resolve(seen);}else if(Date.now()>deadline){clearInterval(timer);reject(Error('Oefenroute nam te lang'));}};const timer=setInterval(sample,35);sample();})`);
      assert.deepEqual(item.playedRoute,scenario.route,'De werkelijke oefenpositie volgt de volledige terugkeerroute.');
      await action('view:output');item.pdf=await save('export-pdf',`${scenario.id}.pdf`);item.xml=await save('export-xml',`${scenario.id}.musicxml`);item.midi=await save('export-midi',`${scenario.id}.mid`);item.project=await save('save-project',`${scenario.id}.guitarist`);
      const midi=midiPerformance(await fsp.readFile(path.join(output,item.midi.name)));
      assert.deepEqual(midi.notes,scenario.route.map((measure,index)=>({beat:index*4,duration:4,midi:59+measure})));assert.equal(midi.beats,scenario.route.length*4);item.midiPerformance=midi;
      const xml=await fsp.readFile(path.join(output,item.xml.name),'utf8');
      assert.match(xml,/<sound\b[^>]*fine="yes"/);assert.match(xml,scenario.id==='DS-Coda'?/<sound\b[^>]*dalsegno="S"/:/<sound\b[^>]*dacapo="yes"/);
      if(scenario.glyphs.includes('segno'))assert.match(xml,/<segno\/>/);
      if(scenario.glyphs.includes('coda')){assert.match(xml,/<coda\/>/);assert.match(xml,/<sound\b[^>]*tocoda=/);}
      item.printed=await printedPdf(app,path.join(output,item.pdf.name),{inkRegions:item.preview.glyphs});
      for(const word of scenario.words)assert.ok(item.printed.pages.flat().join(' ').includes(word));
      assert.equal((item.printed.glyphInk??[]).length,scenario.glyphs.length);
      assert.ok((item.printed.glyphInk??[]).every(region=>region.pixels>8),'De echte muziekpaden staan in de PDF.');
      await openProject(path.join(output,item.project.name),title);item.reopened=await snapshot();assert.deepEqual(item.reopened,item.preview);
      await action('view:music');toOpen=path.join(output,item.xml.name);await action('open');
      await until(`${dom('.part-card')}`,'MusicXML opnieuw ingelezen');await action('part:0');
      if(await evaluate(`Boolean(${dom('.modal[open] button[value=open]')})`))await click('.modal button[value=open]');
      await until(`${dom('.work-header h1')}?.textContent===${JSON.stringify(title)}`,'Titel na MusicXML-import');
      await action('view:output');await until(`${dom('#sheet .paper')}`,'Blad na MusicXML-import');
      item.roundtripMidi=await save('export-midi',`${scenario.id}-MusicXML-roundtrip.mid`);
      item.roundtripPerformance=midiPerformance(await fsp.readFile(path.join(output,item.roundtripMidi.name)));
      assert.deepEqual(item.roundtripPerformance,midi,'MusicXML opnieuw importeren behoudt alle herhalingen, eindes en terugkeren.');
      item.status='passed';await record();
    }
    const plentyProject=process.argv.find(value=>value.startsWith('--accept-plenty-project='))?.slice('--accept-plenty-project='.length);
    if(plentyProject){
      const project=JSON.parse(await fsp.readFile(plentyProject,'utf8'));
      assert.match(project.score.title,/that.s a plenty/i);assert.equal(project.score.measures.length,101);
      const range=(first,last)=>Array.from({length:last-first+1},(_,index)=>first+index);
      const expectedRoute=[...range(1,16),...range(1,16),...range(17,32),...range(17,32),...range(1,15),33,...range(34,41),...range(34,39),...range(42,43),...range(44,87),...range(88,95),...range(88,91),...range(96,101)];
      project.practice={firstMeasure:1,lastMeasure:101,bpm:300,loops:1,mode:'score',click:false,backing:false};
      const filename=path.join(output,'Plenty-input.guitarist');await fsp.writeFile(filename,JSON.stringify(project));
      const item={id:'Actual-Plenty-101',status:'running',expectedRoute};report.cases.push(item);await record();
      await openProject(filename,project.score.title);item.preview=await snapshot();assert.equal(item.preview.bars,101);
      await action('view:practice');await until(dom('#practice-run'),'Plenty-oefenpaneel');await click('#practice-run');
      await until(`${dom('#practice-position')}?.textContent.includes('Maat 1')`,'Plenty-oefening gestart');
      item.playedRoute=await evaluate(`new Promise((resolve,reject)=>{const seen=[];let begun=false;const deadline=Date.now()+180000;const sample=()=>{const text=document.querySelector('#practice-position')?.textContent??'',match=/Maat\\s+(\\d+)/.exec(text);if(match){begun=true;const measure=Number(match[1]);if(seen.at(-1)!==measure)seen.push(measure);}if(begun&&!document.querySelector('#practice-run')?.disabled){clearInterval(timer);resolve(seen);}else if(Date.now()>deadline){clearInterval(timer);reject(Error('Plenty-oefenroute nam te lang'));}};const timer=setInterval(sample,35);sample();})`);
      assert.deepEqual(item.playedRoute,expectedRoute,'Het echte Plenty-project speelt de volledige bronvorm.');
      await action('view:output');item.pdf=await save('export-pdf','Plenty.pdf');item.xml=await save('export-xml','Plenty.musicxml');item.midi=await save('export-midi','Plenty.mid');item.project=await save('save-project','Plenty.guitarist');
      item.midiPerformance=midiPerformance(await fsp.readFile(path.join(output,item.midi.name)));
      // Source section D (written44–55) is a reference cue:41 written notes
      // include2 tied continuations, so39 former attacks now remain silent.
      const dNotes=project.score.parts[0].notes.filter(note=>note.beat>=172&&note.beat<220);
      assert.equal(dNotes.length,41);assert.ok(dNotes.every(note=>note.playbackMuted===true));
      assert.equal(dNotes.filter(note=>note.tieEnd).length,2);
      assert.equal(item.midiPerformance.notes.length,479);assert.equal(item.midiPerformance.beats,632);
      const silentStart=expectedRoute.indexOf(44)*4,silentEnd=(expectedRoute.indexOf(55)+1)*4;
      assert.deepEqual([silentStart,silentEnd],[384,432]);
      assert.ok(item.midiPerformance.notes.every(note=>note.beat+note.duration<=silentStart+1e-8||note.beat>=silentEnd-1e-8),'Referentiesectie D blijft12 volledige uitvoeringsmaten stil.');
      const reference=midiPerformance(await fsp.readFile(path.join(path.dirname(plentyProject),'reference.mid')));
      reference.notes=reference.notes.filter(note=>note.beat<silentStart||note.beat>=silentEnd);
      assert.deepEqual(item.midiPerformance,reference,'De echte portable-export komt overeen met de onafhankelijk gecontroleerde bronroute.');
      item.printed=await printedPdf(app,path.join(output,item.pdf.name));
      const sourceReturnText=project.score.measures.find(measure=>measure.daCapo)?.navigationText??'D.C. al Coda';
      assert.ok(item.printed.pages.length>0);assert.ok(item.printed.pages.flat().join(' ').includes(sourceReturnText),'De exacte terugkeertekst uit de bron staat in de PDF.');
      await openProject(path.join(output,item.project.name),project.score.title);item.reopened=await snapshot();assert.deepEqual(item.reopened,item.preview);
      await action('view:music');toOpen=path.join(output,item.xml.name);await action('open');await until(`${dom('.part-card')}`,'Plenty-MusicXML ingelezen');await action('part:0');
      if(await evaluate(`Boolean(${dom('.modal[open] button[value=open]')})`))await click('.modal button[value=open]');
      await until(`${dom('.work-header h1')}?.textContent===${JSON.stringify(project.score.title)}`,'Titel na Plenty-MusicXML-import');
      await action('view:output');await until(`${dom('#sheet .paper')}`,'Blad na Plenty-MusicXML-import');
      item.roundtripMidi=await save('export-midi','Plenty-MusicXML-roundtrip.mid');
      item.roundtripPerformance=midiPerformance(await fsp.readFile(path.join(output,item.roundtripMidi.name)));
      assert.deepEqual(item.roundtripPerformance,item.midiPerformance,'Plenty-MusicXML-import behoudt alle158uitvoeringsmaten.');
      item.status='passed';await record();
    }
    assert.deepEqual(report.consoleErrors,[]);report.status='passed';return 0;
  }catch(error){report.status='failed';report.error=error.stack??String(error);return 1;}
  finally{dialog.showOpenDialog=originalOpen;dialog.showSaveDialog=originalSave;await record();}
}

module.exports = { isolate, run };
if (require.main === module && !process.versions.electron) {
  const runner = spawn(require('electron'), [path.join(__dirname,'..'),'--self-test',...process.argv.slice(2)], { stdio:'inherit', windowsHide:true });
  const extensive=originalPdfArgument()||process.argv.includes('--accept-arrangement-inline-0515');
  const timer = setTimeout(() => { console.error('De desktoptest nam te veel tijd in beslag.'); runner.kill(); },extensive?800000:240000);
  runner.once('error', error => { clearTimeout(timer); console.error(error); process.exitCode=1; });
  runner.once('exit', code => { clearTimeout(timer); process.exitCode=code ?? 1; });
}
