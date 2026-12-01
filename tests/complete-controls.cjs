'use strict';

// This suite inventories real, visible DOM controls. A click is recorded separately
// from a passed outcome assertion; absent contexts and untouched options stay gaps.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {spawn}=require('node:child_process');
const {createHash}=require('node:crypto');
const {createRequire}=require('node:module');
const {pathToFileURL,fileURLToPath}=require('node:url');
const {runWorkspaceAcceptance}=require('./workspace-desktop.cjs');
const {runSourceWorkspace}=require('./source-workspace.cjs');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const query=selector=>`document.querySelector(${JSON.stringify(selector)})`;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
// Mirrors literal action declarations in src/main.mjs. In development the list
// is regenerated from that source; packaged runs retain this shipped reference.
const shippedActionCatalog=["arrange-whole","back-source","builder-add","builder-cancel","builder-chord-left:*","builder-chord-remove:*","builder-chord-right:*","builder-left:*","builder-listen","builder-mode:cards","builder-mode:text","builder-remove:*","builder-right:*","cancel","cancel-part","clear-filters","clear-selection","dimensions-page:next","dimensions-page:previous","dimensions-preview:page","dimensions-preview:width","enable-accompaniment","example","export-midi","export-pdf","export-xml","guitar-scope:global","guitar-scope:selection","home:search","import-error-close","import-retry","inspector:export","inspector:guitar","inspector:measure","inspector:practice","inspector:source","inspector:walkdowns","latency-guide","layer:*","layer:chords","layer:notes","layer:tab","layout-break","layout-page:next","layout-page:previous","layout-preview:page","layout-preview:width","local-reset","loop-lock","measure-reset","music-website:imslp","music-website:songsterr","note-step:-1","note-step:1","open","open-project","own","practice-stop","practice-suggestion","reading:comfortable","reading:compact","recent-remove:*","redo","remove-layout-break","reset-line","reset-page","ribbon:chords","ribbon:layout","ribbon:notes","ribbon:practice","save-project","saved-folder:*","saved-open:*","select-all","selection-inversions","selection-mode:auto","selection-mode:chords","selection-mode:measures","selection-play","sheet-dialog-close","sheet-dialog:dimensions","sheet-dialog:layout","sheet-dialog:measures","sheet-dialog:style","sheet-item-reset","source-compare","tempo-add","tempo-add-at:*","tempo-remove:*","toggle-inspector","toggle-outline","transport-play","undo","view:edit","view:music","view:parts","walkdown-clear","walkdown-pick","walkdown:*"];
function literalRenderActions(source){
  const references=[...source.matchAll(/\b(?:action|reset|iconAction|tool)\(\s*['"`]([^'"`]+)['"`]|data-action=['"]([A-Za-z0-9:_.-]+)['"]/g)].map(match=>{
    const name=match[1]||match[2];return name.includes('${')?name.slice(0,name.indexOf('${')).replace(/:$/,'')+':*':name.replace(/:$/,':*');
  });
  return [...new Set([...references,'ribbon:notes','ribbon:chords','ribbon:practice','ribbon:layout','layer:notes','layer:tab','layer:chords'])].sort();
}
async function actionCatalog(){
  const scope='Alleen letterlijke render-actiereferenties; dynamische controls staan daarnaast in de DOM-inventaris. Geen claim dat dit iedere knop of waardevergelijking omvat.';
  try{const source=await fs.readFile(path.join(__dirname,'../src/main.mjs'),'utf8');return {origin:'actuele renderreferenties src/main.mjs',scope,complete:false,sha256:hash(source),actions:literalRenderActions(source)};}
  catch{return {origin:'meegeleverde actuele renderreferenties',scope,complete:false,actions:shippedActionCatalog};}
}

function installInventory(){
  if(window.__completeControls)return;
  const selector='button,input:not([type="hidden"]),select,textarea,summary,a[href],[role="button"],[data-action],[data-select-measure]:is(button,[tabindex]),[data-chord-beat]:is(button,[tabindex]),[data-note-id][tabindex],[data-editor-focus],[data-size][tabindex],[data-layout-row]';
  const rows=new Map(),events=[],contexts=new Set(),renderTimings=[],longTasks=[];
  let current='baseline-workspace',scanScheduled=false;
  const attributes=['data-action','data-review-link','data-review-page','data-review-measure','data-review-issue','data-review-close','data-finger-string','data-neck-input','data-tempo-cursor','data-builder-chord','data-builder-duration','data-builder-bar-handle','data-builder-chord-handle','data-size-number','data-editor-focus','data-select-measure','data-chord-beat','data-note-id','data-layout-row'];
  const family=value=>value.replace(/^(recent-(?:open|remove)):.+$/,'$1:*').replace(/^((?:builder-(?:left|right|remove|chord-(?:add|remove|left|right))|tempo-(?:select|remove|add-at)|saved-(?:open|folder)|walkdown|part|edition|alternative|section|neck-position)):[\d:.]+$/,'$1:*');
  const context=node=>{const dialog=node.closest('dialog');return dialog?`dialog:${dialog.dataset.sheetWindow||dialog.id||dialog.className||'generic'}`:node.closest('#workspace')?'workspace':node.closest('.chord-builder')?'builder':'library';};
  const visible=node=>{const rect=node.getBoundingClientRect(),style=getComputedStyle(node);return !!(rect.width&&rect.height)&&style.visibility!=='hidden'&&style.display!=='none'&&!node.closest('[hidden]');};
  const identify=node=>{
    const form=node.closest('form'),scope=context(node),field=form?.dataset.form||form?.id||'';
    let type=node.tagName.toLowerCase(),instance=type;
    const attr=attributes.find(name=>node.hasAttribute(name));
    if(attr){const value=node.getAttribute(attr);instance=`${attr}=${value}`;type=attr==='data-action'?`action:${family(value)}`:`${attr}${['data-finger-string','data-size-number','data-editor-focus'].includes(attr)?`:${value}`:''}`;}
    else if(node.name){type=`field:${field}:${node.name}:${node.type||node.tagName.toLowerCase()}`;instance=`${type}:${node.id||''}`;}
    else if(node.id){type=`id:${node.id}`;instance=type;}
    else if(node.tagName==='SUMMARY'){type=`summary:${field}:${node.textContent.trim().slice(0,100)}`;instance=type;}
    else if(node.tagName==='A'){type='external-link';instance=node.getAttribute('href');}
    else {type=`${type}:${field}:${node.getAttribute('value')||node.getAttribute('aria-label')||node.textContent.trim().slice(0,100)}`;instance=type;}
    return {key:`${scope}|${type}`,scope,type,instance};
  };
  function remember(node){
    if(!(node instanceof Element)||!visible(node))return;
    const id=identify(node);contexts.add(id.scope);
    let row=rows.get(id.key);
    if(!row){row={...id,tag:node.tagName.toLowerCase(),inputType:node.type||null,label:node.getAttribute('aria-label')||node.labels?.[0]?.textContent.trim()||node.textContent.trim().slice(0,160),seen:0,enabled:0,instances:new Set(),labels:new Set(),states:new Set(),eventTypes:{},invoked:0,verifiedBy:new Set(),options:new Map(),values:new Set(),firstState:current};rows.set(id.key,row);}
    row.seen++;if(!node.disabled&&!node.closest('fieldset[disabled]'))row.enabled++;
    row.labels.add(node.getAttribute('aria-label')||node.labels?.[0]?.textContent.trim()||node.textContent.trim().slice(0,160));row.states.add(JSON.stringify({disabled:Boolean(node.disabled||node.closest('fieldset[disabled]')),pressed:node.getAttribute('aria-pressed'),...('checked'in node?{checked:node.checked}:{})}));
    row.instances.add(id.instance);
    if(node.tagName==='SELECT')for(const option of node.options)row.options.set(option.value,{value:option.value,label:option.label,disabled:option.disabled});
    return row;
  }
  function scan(){scanScheduled=false;for(const node of document.querySelectorAll(selector))remember(node);}
  const observer=new MutationObserver(()=>{if(!scanScheduled){scanScheduled=true;requestAnimationFrame(scan);}});
  observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','open','disabled','aria-pressed','value']});
  let performanceObserver;const inventoryStarted=performance.now();
  try{performanceObserver=new PerformanceObserver(list=>{for(const entry of list.getEntries())if(entry.startTime>=inventoryStarted)longTasks.push({case:current,start:entry.startTime,duration:entry.duration,name:entry.name});});performanceObserver.observe({type:'longtask',buffered:true});}catch{/* Not all Electron engines expose longtask entries. */}
  for(const name of ['click','input','change','submit','keydown'])document.addEventListener(name,event=>{
    const node=event.target instanceof Element?event.target.closest(selector):null;if(!node)return;
    const row=remember(node);if(!row)return;
    if(name==='keydown'&&!['Enter','Tab','Escape','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
    row.eventTypes[name]=(row.eventTypes[name]||0)+1;
    if(name!=='keydown')row.invoked++;
    if('value'in node&&(name==='change'||name==='input'))row.values.add(String(node.value));
    events.push({case:current,key:row.key,instance:identify(node).instance,type:name,keyName:event.key||undefined,value:'value'in node?String(node.value):undefined,trusted:event.isTrusted,time:Date.now()});
    if(['click','change','submit'].includes(name)){const started=performance.now(),scenario=current,key=row.key;requestAnimationFrame(()=>requestAnimationFrame(()=>renderTimings.push({case:scenario,key,event:name,ms:performance.now()-started})));}
  },true);
  window.__completeControls={scan,setCase:name=>{current=name;scan();},verify:name=>{for(const event of events)if(event.case===name&&event.type!=='keydown')rows.get(event.key)?.verifiedBy.add(name);},snapshot:()=>{scan();return {contexts:[...contexts],events,renderTimings,longTasks,longTaskObserverAvailable:!!performanceObserver,controls:[...rows.values()].map(row=>({...row,instances:[...row.instances],labels:[...row.labels],states:[...row.states].map(JSON.parse),verifiedBy:[...row.verifiedBy],options:[...row.options.values()],values:[...row.values]}))};},stop:()=>{observer.disconnect();performanceObserver?.disconnect();}};
  scan();
}

function fixtureXml(){
  const chords=[['C','major'],['A','minor'],['F','major'],['G','dominant'],['C','major'],['D','minor'],['G','dominant'],['C','major']];
  return `<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Volledige bedieningsproef</work-title></work><part-list><score-part id="G1"><part-name>Gitaar</part-name><score-instrument id="I1"><instrument-name>Guitar</instrument-name></score-instrument><midi-instrument id="I1"><midi-program>25</midi-program></midi-instrument></score-part></part-list><part id="G1">${chords.map(([root,kind],i)=>`<measure number="${i+1}">${i===0?'<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction><sound tempo="120"/></direction>':''}${i===1?'<direction><offset>3</offset><sound tempo="96"/></direction>':''}<harmony><root><root-step>${root}</root-step></root><kind>${kind}</kind></harmony>${['C','E','G','C'].map((step,j)=>`<note><pitch><step>${step}</step><octave>${j===3?5:4}</octave></pitch><duration>2</duration><type>quarter</type></note>`).join('')}</measure>`).join('')}</part></score-partwise>`;
}

function fixturePdf(){
  const content='BT /F1 14 Tf 30 100 Td (Bedieningsproef annuleren) Tj ET';
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',`<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let pdf='%PDF-1.4\n';const offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(Buffer.byteLength(pdf));pdf+=`${i+1} 0 obj\n${objects[i]}\nendobj\n`;}const xref=Buffer.byteLength(pdf);pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Root 1 0 R /Size ${objects.length+1} >>\nstartxref\n${xref}\n%%EOF\n`;return Buffer.from(pdf);
}

async function printedPdf(app,filename){
  const load=app.isPackaged?createRequire(path.join(process.resourcesPath,'pdf-runtime','package.json')):require;
  const {getDocument}=await import(pathToFileURL(load.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href);
  const task=getDocument({data:new Uint8Array(await fs.readFile(filename)),disableFontFace:true,useSystemFonts:false,verbosity:0});
  try{const pdf=await task.promise,pages=[];for(let n=1;n<=pdf.numPages;n++)pages.push((await(await pdf.getPage(n)).getTextContent()).items.map(item=>item.str||''));return {count:pdf.numPages,pages};}finally{await task.destroy();}
}

async function runCompleteControls({win,app,dialog}){
  const configured=process.argv.find(value=>value.startsWith('--smoke-out='))?.slice('--smoke-out='.length);
  const output=configured?path.resolve(configured):await fs.mkdtemp(path.join(os.tmpdir(),'guitarist-controls-'));
  await fs.mkdir(output,{recursive:true});
  const report={status:'running',contract:'actual-dom-controls-v1',version:app.getVersion(),packaged:app.isPackaged,executable:process.execPath,profile:app.getPath('userData'),started:new Date().toISOString(),cases:[],errors:[],exports:[],requests:[],shellCalls:[],limits:['Dit is een geautomatiseerde bedieningsproef; geen onderzoek met gitaristen of fysieke microfoons.','Alleen daadwerkelijk bezochte DOM-toestanden zijn geïnventariseerd. Niet bezochte contexten en niet geoefende opties blijven expliciete gaten.','Een geregistreerde klik is afzonderlijk van een inhoudelijk geverifieerd resultaat.','Muziekzoeken gebruikt gecontroleerde antwoorden; actuele catalogusdekking wordt hier niet bewezen.']};
  const record=()=>fs.writeFile(path.join(output,'complete-controls-report.json'),JSON.stringify(report,null,2));
  const evaluate=code=>win.webContents.executeJavaScript(code,true);
  const original={open:dialog.showOpenDialog,save:dialog.showSaveDialog,fetch:globalThis.fetch};
  const opening=[],saving=[];
  const shell=require('electron').shell;
  original.openPath=shell.openPath;original.folder=shell.showItemInFolder;original.external=shell.openExternal;
  const listener=event=>{if(event.level==='error'||event.level===3)report.errors.push(event.message);};
  const field=(form,name)=>`[data-form=${JSON.stringify(form)}] [name=${JSON.stringify(name)}]`;
  const bar=n=>`#music-sheet .music-bar[data-measure="${n}"]`;
  const actionSelector=name=>`[data-action=${JSON.stringify(name)}]`;
  const caseFilter=process.argv.find(value=>value.startsWith('--controls-case='))?.slice('--controls-case='.length);
  async function revealControl(selector){
    for(let depth=0;depth<8;depth++){
      const closed=await evaluate(`(()=>{let node=${query(selector)},closed;while(node){if(node.tagName==='DETAILS'&&!node.open)closed=node;node=node.parentElement;}if(!closed)return false;closed.setAttribute('data-control-proof-open','');return true;})()`);
      if(!closed)break;
      await click('[data-control-proof-open] > summary');await evaluate("document.querySelector('[data-control-proof-open]')?.removeAttribute('data-control-proof-open')");
    }
  }
  async function until(code,description,timeout=20000){const end=Date.now()+timeout;do{const value=await evaluate(code);if(value)return value;await wait(70);}while(Date.now()<end);throw Error(`${description} niet bereikt. ${await evaluate(`${query('#notice')}?.textContent||''`)}`);}
  async function click(selector,modifiers=0){
    let point;const end=Date.now()+8000;do{point=await evaluate(`(()=>{const n=${query(selector)};if(!n||n.disabled||n.closest('[hidden],fieldset[disabled]'))return null;n.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});const r=n.getBoundingClientRect(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);return r.width&&r.height&&n.contains(document.elementFromPoint(x,y))?{x,y}:null;})()`);if(point)break;await wait(80);}while(Date.now()<end);
    if(!point)report.blockedControl=await evaluate(`(()=>{const n=${query(selector)};if(!n)return {selector:${JSON.stringify(selector)},missing:true};const r=n.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {selector:${JSON.stringify(selector)},disabled:n.disabled,markup:n.outerHTML.slice(0,1200),hit:hit?.outerHTML.slice(0,1200)};})()`);
    assert.ok(point,`${selector} werkelijk bereikbaar`);
    const watchPoint=selector.includes('tempo-select:');let pressed;
    if(watchPoint)await evaluate(`(()=>{window.__qaTempoPoint=${query(selector)};const r=window.__qaTempoPoint.getBoundingClientRect();window.__qaTempoBefore={x:r.x,y:r.y,width:r.width,height:r.height,transform:getComputedStyle(window.__qaTempoPoint).transform,translate:getComputedStyle(window.__qaTempoPoint).translate};})()`);
    for(const [type,buttons]of [['mouseMoved',0],['mousePressed',1],['mouseReleased',0]]){
      await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type,...point,button:type==='mouseMoved'?'none':'left',buttons,clickCount:1,modifiers});
      if(type==='mousePressed'&&watchPoint)pressed=await evaluate(`(()=>{const n=window.__qaTempoPoint,r=n.getBoundingClientRect(),hit=document.elementFromPoint(${point.x},${point.y});return {selector:${JSON.stringify(selector)},before:window.__qaTempoBefore,pressed:{x:r.x,y:r.y,width:r.width,height:r.height,transform:getComputedStyle(n).transform,translate:getComputedStyle(n).translate},sameNode:${query(selector)}===n,connected:n.isConnected,pointerStillInside:n.contains(hit),hit:hit?.tagName};})()`);
    }
    if(pressed){(report.pointerGeometry??=[]).push(pressed);assert.equal(pressed.pointerStillInside,true,'Het ingedrukte tempopunt blijft onder dezelfde muispositie staan.');assert.equal(pressed.sameNode,true,'De puntknop blijft dezelfde node tot mouseup.');}
  }
  async function ensureHomeSearch(){if(!await evaluate(`Boolean(${query('#search-title')})`)&&await evaluate(`Boolean(${query('[data-action="home:search"]')})`))await click('[data-action="home:search"]');}
  const action=async name=>{
    if(name==='inspector:measure'&&!await evaluate(`Boolean(${query(actionSelector(name))})`))await click(actionSelector('ribbon:notes'));
    if(name==='inspector:measure'){
      const proof=await evaluate(`(()=>{const b=${query('.ribbon-tools [data-action="sheet-dialog:measures"]')};return {svg:!!b?.querySelector('svg'),text:b?.textContent.trim(),width:b?.clientWidth,scrollWidth:b?.scrollWidth,label:b?.getAttribute('aria-label')};})()`);
      assert.equal(proof.svg,true,'Het actuele maatlabel laat het ribbonicoon intact.');assert.ok(proof.scrollWidth<=proof.width+1,'Er loopt geen maattekst over het naburige gereedschap.');(report.ribbonMeasureIconProof??=[]).push(proof);
    }
    await revealControl(actionSelector(name));await click(actionSelector(name));if(['view:music','back-source'].includes(name))await ensureHomeSearch();
  };
  async function guitarContext(selector){
    const scope=selector.includes('chord-settings')?'selection':selector.includes('edit-settings')?'global':null;
    if(scope&&!await evaluate(`Boolean(${query(selector)})`)){await mode('edit');await action('guitar-scope:'+scope);}
  }
  async function key(key,modifiers=0){const code=key.length===1?`Key${key.toUpperCase()}`:key,windowsVirtualKeyCode={Tab:9,Enter:13,Escape:27,Home:36,End:35,ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40}[key]??key.toUpperCase().charCodeAt(0);for(const type of [key==='Enter'?'keyDown':'rawKeyDown','keyUp'])await win.webContents.debugger.sendCommand('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode,modifiers,...(key==='Enter'&&type==='keyDown'?{text:'\r',unmodifiedText:'\r'}:{})});}
  async function fill(selector,value,commit='Tab'){
    await guitarContext(selector);
    await revealControl(selector);
    const kind=await evaluate(`${query(selector)}?.tagName`);assert.ok(kind,selector);
    if(kind==='SELECT'||await evaluate(`${query(selector)}?.type==='range'`)){
      // OS select popups are outside the page inventory. Native controls receive
      // their normal input/change events; event provenance remains in the report.
      assert.equal(await evaluate(`(()=>{const n=${query(selector)};n.value=${JSON.stringify(String(value))};if(n.value!==${JSON.stringify(String(value))})return false;n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`),true,`${selector} kent ${value}`);
      await until(`${query(selector)}?.value===${JSON.stringify(String(value))}`,`${selector} kiest ${value}`);
    }else{
      await click(selector);await key('a',2);await win.webContents.debugger.sendCommand('Input.insertText',{text:String(value)});if(commit)await key(commit);
    }
    await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  }
  async function check(selector,value){await guitarContext(selector);if(await evaluate(`${query(selector)}?.checked`)!==value)await click(selector);assert.equal(await evaluate(`${query(selector)}?.checked`),value);}
  async function details(selector){await guitarContext(selector);if(!await evaluate(`${query(selector)}?.open`))await click(`${selector} > summary`);}
  async function step(name,work){if(caseFilter&&!name.startsWith('Zonder geladen')&&!name.startsWith('Gecontroleerde eigen bron')&&!new RegExp(caseFilter).test(name)){report.cases.push({name,status:'skipped',reason:'Expliciete gerichte selectie van scenario’s.'});return;}await evaluate(`window.__completeControls.setCase(${JSON.stringify(name)})`);const started=Date.now();try{await work();await evaluate(`window.__completeControls.verify(${JSON.stringify(name)})`);report.cases.push({name,status:'passed',ms:Date.now()-started});}catch(error){report.cases.push({name,status:'failed',error:error.stack||String(error)});await fs.writeFile(path.join(output,`failure-${report.cases.length}.png`),(await win.webContents.capturePage({stayHidden:true})).toPNG()).catch(()=>{});if(!process.argv.includes('--controls-continue-after-failure'))throw error;}finally{await record();}}
  async function screenshot(basename){
    await evaluate('document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(resolve)))');
    let capture;
    // A directly launched hidden window can be DOM-ready before Viz has its
    // first surface. Retry only that capture-startup error, with a strict bound.
    for(let attempt=0;attempt<3;attempt++){
      try{capture=await win.webContents.capturePage({stayHidden:true,stayAwake:true});break;}
      catch(error){
        if(!String(error.message??error).includes('UnknownVizError')||attempt===2)throw error;
        (report.captureRetries??=[]).push({name:basename,attempt:attempt+1,error:String(error.message??error)});
        await new Promise(resolve=>setTimeout(resolve,100));
        await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
      }
    }
    const bytes=capture.toPNG();await fs.writeFile(path.join(output,basename),bytes);(report.screenshots??=[]).push({name:basename,...capture.getSize(),zoom:win.webContents.getZoomFactor(),sha256:hash(bytes)});
  }
  async function mode(name){await action('ribbon:'+({edit:'chords',practice:'practice',layout:'layout',notes:'notes'}[name]??name));}
  async function acceptOpen(){const target=await until(`Boolean(${query('dialog[open] button[value="open"]')})||Boolean(${query('#workspace')})`,'project openen');if(target&&await evaluate(`Boolean(${query('dialog[open] button[value="open"]')})`))await click('dialog[open] button[value="open"]');}
  async function openProject(filename,expectedTitle='Volledige bedieningsproef'){if(await evaluate(`Boolean(${query('#sheet-dialog[open]')})`))await key('Escape');if(await evaluate(`Boolean(${query('#workspace')})`))await action('view:music');await ensureHomeSearch();opening.push(filename);await action('open-project');await acceptOpen();await until(`${query('.workspace-title h1')}?.textContent===${JSON.stringify(expectedTitle)}`,'testproject actief');}
  async function save(actionName,basename){const filename=path.join(output,basename);saving.push(filename);if(actionName.startsWith('export-')&&!await evaluate(`Boolean(${query(actionSelector(actionName))})`))await action('inspector:export');if(actionName==='save-project')await key('S',10);else await action(actionName);await until(`${query('#notice')}?.textContent.includes(${JSON.stringify(basename)})`,`${basename} bewaard`);assert.equal(saving.length,0);const bytes=await fs.readFile(filename);report.exports.push({action:actionName,name:basename,bytes:bytes.length,sha256:hash(bytes)});return filename;}
  const notes=()=>evaluate(`Array.from(document.querySelectorAll('#music-sheet .engraving.tab svg')).flatMap(s=>JSON.parse(s.dataset.rhythmicPositions).flatMap(e=>e.notes.map(([string,fret])=>({beat:e.beat,string,fret,duration:e.duration}))))`);
  const chords=()=>evaluate("Array.from(document.querySelectorAll('#music-sheet [data-chord-beat]')).map(n=>n.textContent)");
  let fixtureProject;
  try{
    win.setContentSize(1440,900);
    await evaluate(`(${installInventory.toString()})()`);
    report.runtimeAssets=[];for(const url of await evaluate("Array.from(document.querySelectorAll('script[src],link[rel=stylesheet]')).map(n=>n.src||n.href)")){const entry={url};try{const bytes=await fs.readFile(fileURLToPath(url));Object.assign(entry,{bytes:bytes.length,sha256:hash(bytes)});}catch(error){entry.error=error.message;}report.runtimeAssets.push(entry);}
    win.webContents.debugger.attach('1.3');await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    dialog.showOpenDialog=async()=>{const file=opening.shift();return file?{canceled:false,filePaths:[file]}:{canceled:true,filePaths:[]};};
    try{await step('Zonder geladen project veilig teruggaan uit partijkeuze en herkenning annuleren',async()=>{
      await screenshot('01-startpagina.png');
      const filename=path.join(output,'Twee-startpartijen.musicxml'),xml=fixtureXml().replace('</part-list>','<score-part id="G2"><part-name>Gitaar 2</part-name><score-instrument id="I2"><instrument-name>Guitar</instrument-name></score-instrument><midi-instrument id="I2"><midi-program>25</midi-program></midi-instrument></score-part></part-list>').replace('</score-partwise>','<part id="G2"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>G</step><octave>3</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>');await fs.writeFile(filename,xml);opening.push(filename);await action('open');await until(`Boolean(${query('.part-picker')})`,'twee eerste partijen');await action('back-source');await until(`Boolean(${query('#search-title')})`,'startscherm zonder partij');
      const declined=path.join(output,'Alleen-annulering-herkenning.pdf');await fs.writeFile(declined,fixturePdf());opening.push(declined);await action('open');await until(`${query('dialog[open] button[value="scan"]')}?.disabled===false&&${query('.scan-preview canvas')}?.width>100`,'herkenning pas na een echte bronpagina');assert.equal(await evaluate(`${query('[data-scan-count]')}.textContent`),'1');await fill('[data-scan-page]','1','Enter');await until(`${query('dialog[open] button[value="scan"]')}?.disabled===false`,'bronpagina klaar');await fill('.scan-preview [name="pages"]','2');await click('dialog[open] button[value="scan"]');assert.ok(await evaluate(`Boolean(${query('.scan-preview')})`),'Een niet bestaande bronpagina wordt niet herkend.');assert.match(await evaluate(`${query('[data-scan-status]')}.textContent`),/bestaande pagina/);await click('dialog[open] button[value="cancel"]');await until(`!${query('dialog[open]')}`,'herkenning niet gestart');assert.equal(await evaluate(`Boolean(${query('#workspace')})`),false);opening.push(declined);await action('open');await until(`Boolean(${query('[data-scan-close]')})`,'bronvoorbeeld opnieuw bekijken');await click('[data-scan-close]');await until(`!${query('dialog[open]')}`,'bronvoorbeeld via sluiten verlaten');
    });}finally{dialog.showOpenDialog=original.open;if(win.webContents.debugger.isAttached())win.webContents.debugger.detach();}
    if(process.argv.includes('--controls-skip-baseline'))report.baseline={status:'skipped',reason:'Expliciete gerichte debugrun; geen volledige opleverproef.'};
    else{await evaluate("window.__completeControls.setCase('baseline-workspace')");report.baselineExitCode=await runWorkspaceAcceptance({win,app,dialog});
      report.baseline=JSON.parse(await fs.readFile(path.join(output,'workspace-report.json'),'utf8'));
      assert.equal(report.baselineExitCode,0,'De bestaande werkruimteroutes moeten blijven werken.');
      await evaluate("window.__completeControls.verify('baseline-workspace')");
      report.cases.push({name:'Bestaande werkruimteroutes met afzonderlijke inhoudscontroles',status:'passed',checks:report.baseline.cases.length,evidence:'workspace-report.json'});}
    dialog.showOpenDialog=async()=>{const file=opening.shift();return file?{canceled:false,filePaths:[file]}:{canceled:true,filePaths:[]};};
    dialog.showSaveDialog=async(_win,options)=>{const filePath=saving.shift();if(!filePath)return {canceled:true};assert.equal(path.extname(filePath).slice(1),options.filters[0].extensions[0]);return {canceled:false,filePath};};
    globalThis.fetch=async url=>{report.requests.push(String(url));throw Error('Geen live internet in de lokale knoppenproef.');};
    shell.openPath=async filename=>{report.shellCalls.push({action:'open',filename});return '';};
    shell.showItemInFolder=filename=>{report.shellCalls.push({action:'folder',filename});};
    shell.openExternal=async url=>{report.shellCalls.push({action:'external',url});};
    win.webContents.on('console-message',listener);win.setContentSize(1440,900);win.webContents.setZoomFactor(1);
    win.webContents.debugger.attach('1.3');await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    await step('Gecontroleerde eigen bron met echte bronnoten, akkoorden en tempowisseling openen',async()=>{
      const source=path.join(output,'Bedieningsproef.musicxml');await fs.writeFile(source,fixtureXml());
      if(!await evaluate(`Boolean(${query('#search-title')})`))await action('view:music');opening.push(source);await action('open');await acceptOpen();
      await until(`${query('.workspace-title h1')}?.textContent==='Volledige bedieningsproef'`,'eigen MusicXML ingelezen');
      assert.equal(await evaluate("document.querySelectorAll('#music-sheet .music-bar').length"),8);
      assert.deepEqual(await chords(),['C','Am','F','G7','C','Dm','G7','C']);
      assert.ok((await notes()).length>=32,'De bron bevat afzonderlijk bewerkbare echte noten.');
      fixtureProject=await save('save-project','Bedieningsproef basis.guitarist');
      const project=JSON.parse(await fs.readFile(fixtureProject,'utf8'));
      project.score.parts[0].chords[0].estimated=true;project.score.measures[1].rhythmUncertain=true;project.score.measures[0].sourcePage=1;
      if(project.score.parts[0].measures){project.score.parts[0].measures[1].rhythmUncertain=true;project.score.parts[0].measures[0].sourcePage=1;}
      await fs.writeFile(fixtureProject,JSON.stringify(project));
    });
    await step('Beginnerroute maakt de stap naar spelen, twee akkoordomkeringen en één maat tweemaal op 60 BPM duidelijk',async()=>{
      await openProject(fixtureProject);await action('view:music');await action('own');await fill(field('chord-builder','title'),'Eerste duidelijke speelroute');
      await screenshot('02-bouwer-verder.png');
      assert.match(await evaluate(`${query('[data-builder-continue]')}.textContent`),/Open in werkruimte/);assert.equal(await evaluate("document.querySelectorAll('.builder-preview button,.builder-preview [role=button]').length"),0,'Het bouwvoorbeeld biedt geen onwerkzame selectieknoppen.');await click('[data-builder-continue]');await until(`Boolean(${query('#workspace')})`,'werkruimte na de expliciete vervolgactie');
      await action('selection-mode:chords');assert.equal(await evaluate(`${query('#workspace')}.dataset.selectionMode`),'chords');const original=await notes();await click(`${bar(1)} [data-chord-beat]`);await click(`${bar(2)} [data-chord-beat]`);assert.match(await evaluate(`${query('.ribbon-selection')}.textContent`),/2 akkoorden/);await action('selection-inversions');assert.equal(await evaluate(`${query('[data-action="selection-inversions"]')}.getAttribute('aria-pressed')`),'true');
      const hoverPoint=await evaluate(`(()=>{const r=${query('[data-action="selection-inversions"]')}.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',...hoverPoint});report.beginnerContrast=await evaluate(`(()=>{const n=${query('[data-action="selection-inversions"]')},s=getComputedStyle(n);return {color:s.color,background:s.backgroundColor,opacity:s.opacity,disabled:n.disabled,hovered:n.matches(':hover'),pressed:n.getAttribute('aria-pressed')};})()`);const luminance=color=>{const [r,g,b]=color.match(/[\d.]+/g).slice(0,3).map(Number).map(c=>{const v=c/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});return .2126*r+.7152*g+.0722*b;};const foreground=luminance(report.beginnerContrast.color),background=luminance(report.beginnerContrast.background);report.beginnerContrast.ratio=(Math.max(foreground,background)+.05)/(Math.min(foreground,background)+.05);assert.equal(report.beginnerContrast.disabled,false);assert.equal(report.beginnerContrast.hovered,true);assert.ok(report.beginnerContrast.ratio>=4.5,'De ingeschakelde omkering blijft ook onder de muis duidelijk leesbaar.');
      await screenshot('03-twee-akkoorden-omkeringen.png');
      assert.deepEqual((await notes()).filter(note=>note.beat>=8),original.filter(note=>note.beat>=8),'Buiten de twee gekozen akkoorden blijven de noten exact gelijk.');await action('inspector:guitar');assert.equal(await evaluate(`${query(field('chord-settings','family'))}.value`),'inherit');
      await mode('practice');await click(`${bar(2)} [data-select-measure]`);assert.match(await evaluate(`${query('.ribbon-selection')}.textContent`),/Maat 2/);assert.equal(await evaluate("document.querySelectorAll('#music-sheet .music-bar[data-selected]').length"),1);await fill('[name="selectionLoops"]','2','Enter');await fill('[name="transportBpm"]','60','');
      await evaluate("window.__beginnerFrames=[];window.__beginnerWatch=new MutationObserver(()=>{const t=document.querySelector('#transport-position')?.textContent||'';if(t&&window.__beginnerFrames.at(-1)!==t)window.__beginnerFrames.push(t);});window.__beginnerWatch.observe(document.querySelector('.transport-bar'),{subtree:true,childList:true,characterData:true});");
      await action('selection-play');await screenshot('04-maat2-60bpm-tweemaal.png');await until("window.__beginnerFrames.some(t=>t.includes('ronde 2'))",'tweede ronde op het gekozen rustige tempo',30000);await until(`${query('#notice')}?.textContent.includes('Oefening afgerond')`,'twee rondes voltooid',30000);const frames=await evaluate('window.__beginnerFrames');await evaluate('window.__beginnerWatch.disconnect()');assert.ok(frames.some(t=>t.includes('Maat 2')));assert.ok(frames.filter(t=>t.startsWith('Maat ')).every(t=>/^Maat 2 ·/.test(t)),'De selectie speelt uitsluitend maat 2.');
      const saved=JSON.parse(await fs.readFile(await save('save-project','Beginnerroute-60BPM-tweemaal.guitarist'),'utf8'));assert.equal(saved.practice.bpm,60);assert.equal(saved.practice.loops,2);assert.equal(saved.practice.firstMeasure,2);assert.equal(saved.practice.lastMeasure,2);assert.ok([0,4].every(beat=>saved.settings.harmonyOverrides.some(row=>row.startBeat===beat&&row.inversions===true)));report.beginnerWorkflow={frames,bpm:60,loops:2,measure:2,actualHumanUsabilityStudy:false};
      await mode('notes');
    });
    await step('Eén klik op Exporteren verwerkt een nog actief geldig veld en opent meteen de uitvoer',async()=>{
      await openProject(fixtureProject);await mode('edit');await details('[data-form="edit-settings"] details');await fill(field('edit-settings','tempo'),'132','');assert.equal(await evaluate('document.activeElement.name'),'tempo');await click('.workspace-header [data-action="inspector:export"]');await until(`Boolean(${query('.export-choices')})`,'de eerste klik opent uitvoer na veldblur',3000);assert.equal(await evaluate(`${query('[name="transportBpm"]')}.value`),'132');
    });
    await step('Akkoordbouwer voegt toe, verplaatst, verwijdert, beluistert en annuleert zonder bronverlies',async()=>{
      await openProject(fixtureProject);const before=await notes();await action('view:music');await action('own');await action('builder-add');
      const cells=()=>evaluate("Array.from(document.querySelectorAll('[data-builder-chord]')).map(n=>n.value)");
      assert.deepEqual(await cells(),['C','Am','F','G7','C']);await action('builder-left:4');assert.deepEqual(await cells(),['C','Am','F','C','G7']);await action('builder-right:3');assert.deepEqual(await cells(),['C','Am','F','G7','C']);await action('builder-remove:4');assert.deepEqual(await cells(),['C','Am','F','G7']);
      await action('builder-mode:text');await fill('[data-builder-text]','{title: Tekstinvoerproef}\n{time: 3/4}\n| Dm | G7 | C | C |','Tab');await details('.builder-live-preview');await until("document.querySelectorAll('.builder-preview .music-bar').length===4",'ChordPro-voorbeeld');assert.match(await evaluate("document.querySelector('.builder-preview').textContent"),/Tekstinvoerproef/);
      await action('builder-listen');await wait(100);await action('builder-cancel');if(await evaluate(`Boolean(${query('dialog[open] button[value="open"]')})`))await click('dialog[open] button[value="open"]');await ensureHomeSearch();await until(`Boolean(${query('#search-title')})`,'bouwer gesloten');await action('view:edit');assert.deepEqual(await notes(),before,'Afbreken verandert het bestaande project niet.');
    });
    await step('Kaarten en tekst delen één ritmisch schema dat met exacte akkoordduren wordt bewaard',async()=>{
      await openProject(fixtureProject);await action('view:music');await action('own');await action('builder-mode:text');
      await fill('[data-builder-text]','{title: Exacte akkoordduren}\n{tempo: 60}\n{time: 4/4}\n| G7@1 Ab#5@3/2 Ab#5@3/2 |');
      await action('builder-mode:cards');assert.equal(await evaluate("document.querySelectorAll('[data-builder-measure]').length"),1);
      assert.deepEqual(await evaluate("[...document.querySelectorAll('[data-builder-chord]')].map(n=>n.value)"),['G7','Ab#5','Ab#5']);
      assert.deepEqual(await evaluate("[...document.querySelectorAll('[data-builder-duration]')].map(n=>n.value)"),['quarter','quarter-dot','quarter-dot']);
      await action('builder-mode:text');assert.match(await evaluate(`${query('[data-builder-text]')}.value`),/G7@1 Ab#5@3\/2 Ab#5@3\/2/);
      await fill(field('chord-builder','title'),'Eén bron voor kaart en tekst');assert.match(await evaluate(`${query('[data-builder-text]')}.value`),/Eén bron voor kaart en tekst/);
      await action('builder-mode:cards');await click('[data-builder-continue]');await until(`Boolean(${query('#workspace')})`,'ritmische kaarten in de werkruimte');
      const file=await save('save-project','Exacte-ritmische-akkoordkaarten.guitarist'),saved=JSON.parse(await fs.readFile(file,'utf8'));
      assert.equal(saved.score.title,'Eén bron voor kaart en tekst');assert.deepEqual(saved.score.parts[0].chords.map(row=>[row.beat,row.symbol,row.duration]),[[0,'G7',1],[1,'Ab#5',1.5],[2.5,'Ab#5',1.5]]);
      const actual=await notes();assert.deepEqual([...new Set(actual.map(row=>row.beat))],[0,1,2.5]);assert.ok(actual.filter(row=>row.beat===1||row.beat===2.5).every(row=>row.duration===1.5));
      const printed=await printedPdf(app,await save('export-pdf','Exacte-ritmische-akkoordkaarten.pdf'));assert.equal(printed.pages.length,1);assert.match(printed.pages.flat().join(' '),/Eén bron voor kaart en tekst/);
    });
    await step('Walkdown Bb7 naar G7 horen, annuleren en bewust toepassen wijzigt de echte begeleidingsnoten',async()=>{
      await openProject(fixtureProject);await action('view:music');await action('own');await fill(field('chord-builder','title'),'Walkdown-proef');for(const [index,value]of ['Bb7','G7','C7','F7'].entries())await fill(`[data-builder-measure="${index}"] [data-builder-chord="0"]`,value);await click('[data-form="chord-builder"] button[type="submit"]');await until(`Boolean(${query('#workspace')})`,'walkdownschema');await fill(field('edit-settings','mode'),'accompaniment');await fill(field('edit-settings','family'),'barre');
      await click(`${bar(1)} [data-select-measure]`);await click(`${bar(2)} [data-select-measure]`,8);await mode('edit');await action('inspector:walkdowns');await fill('#walkdown-search [name="walkdownBasis"]','chords');await fill('#walkdown-search [name="walkdownGenre"]','blues');await click('#walkdown-search button[type="submit"]');await until(`Boolean(${query('.walkdown button')})`,'Bb7–G7-voorstel');
      const before=await notes();await click('.walkdown button');await until(`Boolean(${query('dialog[open] [name="variant"]')})`,'vergelijking');await click('dialog[open] button[value="cancel"]');await until(`!${query('dialog[open]')}`,'vergelijking geannuleerd');assert.deepEqual(await notes(),before);
      await click('.walkdown button');const variant=await evaluate(`Array.from(${query('dialog[open] [name="variant"]')}.options).find(o=>!o.value.startsWith('__'))?.value`);assert.ok(variant);await fill('dialog[open] [name="variant"]',variant);await fill('dialog[open] [name="texture"]','chords');await click('#audition-original');await wait(80);await click('#audition');await wait(80);assert.deepEqual(await notes(),before,'Luisteren en vergelijken zijn nog geen bewerking.');
      await click('dialog[open] button[value="apply"]');await until(`${query('#notice')}?.textContent.includes('Gekozen walkdown toegepast')`,'bewuste toepassing');const after=await notes();assert.notDeepEqual(after,before,'De gekozen overgang staat echt in de TAB.');
      const saved=JSON.parse(await fs.readFile(await save('save-project','Bewust toegepaste walkdown.guitarist'),'utf8'));assert.ok(saved.settings.walkdownChoices.some(row=>row.action==='apply'&&row.variant===variant&&row.texture==='chords'));await action('undo');assert.deepEqual(await notes(),before);await action('redo');assert.deepEqual(await notes(),after);report.walkdown={variant,beforeCount:before.length,afterCount:after.length};
    });
    await step('Ongedaan en opnieuw tonen een actie, herstellen muziek en wissen de verlaten tak',async()=>{
      await openProject(fixtureProject);await mode('edit');
      const before=await notes();await fill(field('edit-settings','mode'),'accompaniment');await fill(field('edit-settings','family'),'power');const changed=await notes();assert.notDeepEqual(changed,before);
      const undo=await evaluate(`${query('.workspace-header [data-action="undo"]')}.getAttribute('aria-label')`);assert.match(undo,/Ongedaan: .+/);assert.doesNotMatch(undo,/geen bewerking/);
      await action('undo');assert.notDeepEqual(await notes(),changed);await until(`${query('.workspace-header [data-action="redo"]')}?.disabled===false`,'Opnieuw beschikbaar');
      const redo=await evaluate(`${query('.workspace-header [data-action="redo"]')}.getAttribute('aria-label')`);assert.ok(redo.replace(/^Opnieuw:/,'')===undo.replace(/^Ongedaan:/,''),'Beide richtingen benoemen dezelfde bewerking.');
      await action('redo');assert.deepEqual(await notes(),changed);await action('undo');await fill(field('edit-settings','family'),'shell');assert.equal(await evaluate(`${query('.workspace-header [data-action="redo"]')}.disabled`),true);
      await details('[data-form="edit-settings"] details');await fill(field('edit-settings','tempo'),'132');assert.equal(await evaluate(`${query('[name="transportBpm"]')}.value`),'132');await action('undo');assert.equal(await evaluate(`${query('[name="transportBpm"]')}.value`),'120','Undo herstelt een gekoppeld algemeen speeltempo mee.');await action('redo');assert.equal(await evaluate(`${query('[name="transportBpm"]')}.value`),'132');await mode('practice');await fill(field('practice','bpm'),'96');await mode('edit');await details('[data-form="edit-settings"] details');await fill(field('edit-settings','tempo'),'144');await action('undo');assert.equal(await evaluate(`${query('[name="transportBpm"]')}.value`),'96','Een zelfstandig oefentempo blijft bij een globale undo behouden.');
      report.history={undo,redo};
    });
    await step('Een geaccepteerd fractioneel algemeen tempo blijft geldig en speelbaar in de oefenmodule',async()=>{
      await openProject(fixtureProject);await mode('edit');await details('[data-form="edit-settings"] details');await fill(field('edit-settings','tempo'),'132.5','Enter');assert.equal(await evaluate(`${query(field('edit-settings','tempo'))}.value`),'132.5');await mode('practice');assert.equal(await evaluate(`${query(field('practice','bpm'))}.value`),'132.5');assert.equal(await evaluate(`${query(field('practice','bpm'))}.checkValidity()`),true,'Een aanvaard basistempo maakt de afspeelvelden niet ongeldig.');assert.equal(await evaluate(`${query('[name="transportBpm"]')}.value`),'132.5');await click('#transport-play');await until(`${query('#transport-stop')}?.disabled===false`,'fractioneel tempo speelt');await click('#transport-stop');
      const fractional=path.join(output,'Fractionele-brontempo.musicxml');await fs.writeFile(fractional,fixtureXml().replace('sound tempo="120"','sound tempo="132.5"'));await action('view:music');opening.push(fractional);await action('open');await acceptOpen();await until(`Boolean(${query('#workspace')})`,'bron met fractioneel tempo geopend');await mode('practice');assert.equal(await evaluate(`${query(field('practice','bpm'))}.value`),'132.5','Ook een nieuw bronbestand begint op het oorspronkelijke tempo zonder afronding.');
    });
    await step('Klikbare hals, effectieve greep en handmatige vingers blijven verschillende bewerkingen',async()=>{
      await openProject(fixtureProject);await mode('edit');await fill(field('edit-settings','mode'),'accompaniment');await fill(field('edit-settings','family'),'open');await click(`${bar(1)} [data-chord-beat]`);
      await action('guitar-scope:global');await details('.guitar-properties > details:has(.neck-position-picker)');
      await click('.neck-position-picker[data-neck-scope="global"] [data-action="neck-position:6"]');await until(`${query(field('edit-settings','neckPosition'))}?.value==='6'`,'halspositie daadwerkelijk opgeslagen');
      assert.equal(await evaluate(`${query('.neck-position-picker[data-neck-scope="global"] [data-action="neck-position:6"]')}.getAttribute('aria-pressed')`),'true');
      const shifted=await notes();assert.ok(shifted.length);for(const fret of [1,21]){await click(`.neck-position-picker[data-neck-scope="global"] [data-action="neck-position:${fret}"]`);assert.equal(await evaluate(`${query(field('edit-settings','neckPosition'))}.value`),String(fret));assert.ok((await notes()).every(note=>note.fret>=0&&note.fret<=24),'Ook de uiterste voorkeur blijft op echte frets speelbaar.');}await click('.neck-position-picker[data-neck-scope="global"] [data-action="neck-position:auto"]');
      await fill(field('edit-settings','family'),'open');await action('guitar-scope:selection');const fullGrip='.guitar-properties > details:has(.finger-manual)';await details(fullGrip);await until(`Boolean(${query(fullGrip+' [data-finger-string]')})`,'vingerinstellingen voor een echte greep');await details(fullGrip+' .finger-manual');
      const before=await notes(),selector=fullGrip+' [data-finger-string="5"]';assert.ok(await evaluate(`Boolean(${query(selector)})`));await fill(selector,'4');
      await until(`${query(fullGrip+' [data-finger-status]')}?.dataset.fingerStatus==='manual'||${query(fullGrip+' [data-finger-status]')}?.dataset.fingerStatus==='unavailable'`,'handmatige vingerzetting of duidelijke onmogelijkheid');assert.deepEqual(await notes(),before,'Vingernummers veranderen nooit frets of gespeelde tonen.');
      await action('fingers-reset');assert.deepEqual(await notes(),before);report.neck={shiftedNotes:shifted.length};
    });
    await step('Algemene gitaarpresets, lokale uitzonderingen en passagebereik zijn hoorbare muziekvoorkeuren',async()=>{
      await openProject(fixtureProject);await mode('edit');await click(`${bar(1)} [data-chord-beat]`);await action('enable-accompaniment');
      for(const family of ['open','power','shell']){await fill(field('edit-settings','family'),family);assert.equal(await evaluate(`${query(field('edit-settings','family'))}.value`),family);assert.ok((await notes()).length>0);}
      await fill(field('edit-settings','family'),'barre');await check(field('edit-settings','inversions'),true);await fill(field('chord-settings','family'),'open');await fill(field('chord-settings','neckPosition'),'3');await check(field('chord-settings','inversions'),false);await action('local-reset');assert.equal(await evaluate(`${query(field('chord-settings','family'))}.value`),'inherit');
      await details('.guitar-properties > details:has(.neck-position-picker)');await click('.neck-position-picker[data-neck-scope="selection"] [data-action="neck-position:5"]');await fill('.neck-position-picker[data-neck-scope="selection"] [data-neck-input]','4');assert.equal(await evaluate(`${query(field('chord-settings','neckPosition'))}.value`),'4');await action('local-reset');
      await details('[data-form="edit-settings"] details');await fill(field('edit-settings','targetKey'),'D');assert.equal((await chords())[0],'D');for(const tuning of ['drop-d','dadgad','open-g','standard']){await fill(field('edit-settings','tuning'),tuning);assert.ok((await notes()).length>0);}await fill(field('edit-settings','tempo'),'132');await fill(field('edit-settings','capo'),'2');
      await action('transport-play');await until(`${query('#transport-stop')}?.disabled===false`,'selectie hoorbaar gestart');await click('#transport-stop');await action('clear-selection');assert.match(await evaluate(`${query('.ribbon-selection')}.textContent`),/Hele partij/);if(!await evaluate("document.querySelector('.workspace-body').hasAttribute('data-outline-open')"))await action('toggle-outline');await action('select-all');await click('.outline-sections [data-action^="section:"]');assert.match(await evaluate(`${query('.ribbon-selection')}.textContent`),/1/);
      await action('view:parts');await until(`Boolean(${query('.part-picker')})`,'bestaande partijkeuze');await action('cancel-part');assert.ok(await evaluate(`Boolean(${query('#workspace')})`));
    });
    await step('Een eerder opgeslagen passagevoorkeur kan zichtbaar naar de hele partij worden hersteld',async()=>{
      const source=JSON.parse(await fs.readFile(fixtureProject,'utf8'));source.settings={...source.settings,mode:'accompaniment',family:'power',range:{startBeat:4,endBeat:12}};
      const filename=path.join(output,'Eerder-opgeslagen-passagebereik.guitarist');await fs.writeFile(filename,JSON.stringify(source));await openProject(filename);await mode('edit');await action('guitar-scope:global');
      const before=await notes();await action('arrange-whole');const saved=JSON.parse(await fs.readFile(await save('save-project','Hersteld-naar-hele-partij.guitarist'),'utf8'));
      assert.equal(saved.settings.range,null);assert.deepEqual(saved.score.parts[0].chords,source.score.parts[0].chords);assert.notDeepEqual(await notes(),before,'De bewerking wordt nu ook buiten het oude passagebereik werkelijk uitgevoerd.');
    });
    await step('Meegeleverd voorbeeld en passagekiezer voor walkdowns bieden een veilige terugweg',async()=>{
      await openProject(fixtureProject);await action('view:music');await action('example');await until(`Boolean(${query('#workspace')})`,'meegeleverd speelvoorbeeld');assert.equal(await evaluate("document.querySelectorAll('#music-sheet .music-bar').length"),8);assert.ok((await notes()).length>0);await click(`${bar(1)} [data-select-measure]`);await action('inspector:walkdowns');await action('walkdown-pick');await click(`${bar(1)} [data-select-measure]`);await click(`${bar(2)} [data-select-measure]`);await until(`Boolean(${query('[data-action="walkdown-clear"]')})`,'onderzocht passagebereik');assert.match(await evaluate(`${query('.ribbon-selection')}.textContent`),/1–2/);const before=await notes();await action('walkdown-clear');assert.equal(await evaluate("document.querySelectorAll('.walkdown').length"),0);await action('walkdown-pick');await action('walkdown-pick');assert.deepEqual(await notes(),before);await save('save-project','Meegeleverd-voorbeeld-na-passagekeuze.guitarist');
    });
    await step('Noot verhogen en verlagen, akkoord vervangen en de bron gericht herstellen',async()=>{
      await openProject(fixtureProject);await mode('edit');await fill(field('edit-settings','mode'),'original');await mode('notes');await click(`${bar(1)} .engraving.tab [data-note-id]`);await until(`Boolean(${query(field('note-pitch','pitch'))})`,'nooteditor');
      const pitch=Number(await evaluate(`${query(field('note-pitch','pitch'))}.value`)),before=await notes();await action('note-step:1');assert.equal(Number(await evaluate(`${query(field('note-pitch','pitch'))}.value`)),pitch+1);assert.notDeepEqual(await notes(),before);await action('note-step:-1');assert.deepEqual(await notes(),before);
      await fill(field('note-pitch','pitch'),String(pitch+2));await action('sheet-item-reset');assert.deepEqual(await notes(),before);
      await click(`${bar(1)} [data-chord-beat]`);await action('inspector:measure');await fill(field('chord-symbol','symbol'),'Dm7','Enter');assert.equal((await chords())[0],'Dm7');await action('sheet-item-reset');assert.equal((await chords())[0],'C');
    });
    await step('Maattekst, secties, strepen, herhalingen en eindes wijzigen zonder maten te verliezen',async()=>{
      await openProject(fixtureProject);await mode('notes');await click(`${bar(1)} [data-select-measure]`);const before=(await notes()).length;
      await fill(field('measure-markup','text'),'Collectief spelen','Enter');await fill(field('measure-markup','sectionLetter'),'A');await fill(field('measure-markup','sectionName'),'Intro');
      for(const [name,value]of [['beginBarline','double'],['endBarline','final'],['repeatStart','on'],['repeatEnd','2'],['volta','1'],['endingText','Eerste keer'],['breakMark','on'],['coda','on'],['toCoda','on']])await fill(field('measure-markup',name),value);
      const filename=await save('save-project','Maatmarkeringen.guitarist'),project=JSON.parse(await fs.readFile(filename,'utf8')),mark=project.settings.measureOverrides.find(row=>row.measure===0);
      assert.equal(mark.text,'Collectief spelen');assert.equal(mark.sectionLetter,'A');assert.equal(mark.sectionName,'Intro');assert.equal(mark.repeatStart,true);assert.equal(mark.repeatEnd,2);assert.deepEqual(mark.volta,[1]);assert.equal(mark.endingText,'Eerste keer');assert.equal(mark.beginBarline,'double');assert.equal(mark.endBarline,'final');
      assert.equal(await evaluate("document.querySelectorAll('#music-sheet .music-bar').length"),8);assert.equal((await notes()).length,before);
      const printed=await printedPdf(app,await save('export-pdf','Maatmarkeringen.pdf'));assert.match(printed.pages.flat().join(' '),/Collectief spelen/);assert.match(printed.pages.flat().join(' '),/Intro/);
      await click(`${bar(1)} [data-select-measure]`);await check(field('measure-markup','clearText'),true);await until(`!${query(`${bar(1)} .bar-prelude`)}?.textContent.includes('Collectief spelen')`,'alleen de maattekst gewist');assert.match(await evaluate(`${query(bar(1))}.textContent`),/Intro/);
      await action('measure-reset');await until(`!${query(bar(1))}?.textContent.includes('Intro')`,'bronmarkeringen terug');
    });
    await step('Grote maateditor verbindt klikbare noten en akkoorden met dezelfde echte partij',async()=>{
      await openProject(fixtureProject);await mode('layout');await click(`${bar(1)} [data-select-measure]`);await action('sheet-dialog:measures');await until(`Boolean(${query('#sheet-dialog[data-sheet-window="measures"]')})`,'grote maateditor');const before=await notes();
      await click('#editor-preview [data-chord-id]');await fill('#sheet-dialog [data-form="chord-symbol"] [name="symbol"]','Dm7','Enter');assert.equal((await chords())[0],'Dm7');await click('#sheet-dialog [data-action="sheet-item-reset"]');assert.equal((await chords())[0],'C');
      await click('#editor-preview [data-note-id][role="button"]');await click('#sheet-dialog [data-action="note-step:1"]');assert.notDeepEqual(await notes(),before);await click('#sheet-dialog [data-action="sheet-item-reset"]');assert.deepEqual(await notes(),before);
      await click('#sheet-dialog [data-action="note-step:-1"]');assert.notDeepEqual(await notes(),before);await click('#sheet-dialog [data-action="sheet-item-reset"]');assert.deepEqual(await notes(),before);await fill('#sheet-dialog [data-form="measure-markup"] [name="text"]','Break in voorbeeld','Enter');assert.match(await evaluate(`${query(bar(1))}.textContent`),/Break in voorbeeld/);await click('#sheet-dialog [data-action="undo"]');assert.doesNotMatch(await evaluate(`${query(bar(1))}.textContent`),/Break in voorbeeld/);await click('#sheet-dialog [data-action="redo"]');assert.match(await evaluate(`${query(bar(1))}.textContent`),/Break in voorbeeld/);await click('#sheet-dialog [data-action="measure-reset"]');assert.doesNotMatch(await evaluate(`${query(bar(1))}.textContent`),/Break in voorbeeld/);await action('sheet-dialog-close');
    });
    await step('Klikbare uitleg in ieder editorvenster brengt focus naar het bedoelde werkelijke veld',async()=>{
      await openProject(fixtureProject);await mode('layout');report.diagramFocus=[];
      for(const kind of ['layout','dimensions','style','measures']){if(kind==='measures')await click(`${bar(1)} [data-select-measure]`);await action(`sheet-dialog:${kind}`);const summary=await evaluate("document.querySelector('#sheet-dialog #editor-diagram').closest('details').id||''");const detailsSelector=summary?'#'+summary:'#sheet-dialog .editor-preview-side > details';await details(detailsSelector);const targets=await evaluate("Array.from(document.querySelectorAll('#editor-diagram [data-editor-focus]')).map(n=>n.dataset.editorFocus)");assert.ok(targets.length);
        for(const target of targets){await click(`#editor-diagram [data-editor-focus=${JSON.stringify(target)}]`);const [form,name]=target.split(':');const active=await evaluate("({name:document.activeElement.name,form:document.activeElement.form?.dataset.form||document.activeElement.form?.id,note:document.activeElement.hasAttribute('data-note-id'),chord:document.activeElement.hasAttribute('data-chord-id')})");if(form==='preview')assert.ok(active.note||active.chord,'Het voorbeeld krijgt echte muziekfocus.');else{assert.equal(active.name,name,target);assert.equal(active.form,form,target);}report.diagramFocus.push({kind,target,active});}
        await action('sheet-dialog-close');}
    });
    await step('Alle aanwezige afmetingen afzonderlijk invoeren en bewaren; toetsen en vensters behouden hun context',async()=>{
      await openProject(fixtureProject);await mode('layout');await action('sheet-dialog:dimensions');await until(`Boolean(${query('#sheet-dialog[open]')})`,'afmetingenvenster');await key('Tab');assert.equal(await evaluate("document.activeElement.closest('dialog')?.id"),'sheet-dialog');
      for(const name of ['showNotes','showTab','showChords']){const selector=`#sheet-layout [name="${name}"]`;await check(selector,false);await check(selector,true);}await fill('#sheet-layout [name="fitPages"]','2');
      await details('#sheet-layout [data-size-group="notation"]');await click('#sheet-layout [name="staffHeight"]');await key('ArrowRight');assert.equal(await evaluate(`${query('#sheet-layout [name="staffHeight"]')}.value`),await evaluate(`${query('[data-size-number="staffHeight"]')}.value`),'Schuif en getal blijven werkelijk gekoppeld.');
      const names=await evaluate("Array.from(document.querySelectorAll('[data-size-number]')).map(n=>n.dataset.sizeNumber)");assert.ok(names.length>=20);report.dimensions=[];
      for(let i=0;i<names.length;i++){const name=names[i],selector=`[data-size-number=${JSON.stringify(name)}]`;await evaluate(`${query(selector)}.closest('details')?.setAttribute('open','')`);const before=Number(await evaluate(`${query(selector)}.value`)),min=Number(await evaluate(`${query(selector)}.min`)),max=Number(await evaluate(`${query(selector)}.max`)),value=Math.min(max,Math.max(min,before===110?105:110));await fill(selector,value,i%2?'Enter':'Tab');await until(`Number(${query(selector)}?.value)===${value}`,`${name} verwerkt`);report.dimensions.push({name,before,value});}
      await click('#sheet-dialog [data-action="undo"]');await click('#sheet-dialog [data-action="redo"]');await action('dimensions-preview:width');await action('dimensions-preview:page');if(!await evaluate(`${query('#dimensions-next-page')}.disabled`)){await action('dimensions-page:next');await action('dimensions-page:previous');await fill('#dimensions-page-select','2');await fill('#dimensions-page-select','1');}await action('sheet-dialog-close');await action('sheet-dialog:dimensions');await key('Escape');await until(`!${query('#sheet-dialog[open]')}`,'Escape sluit afmetingen');
      const saved=JSON.parse(await fs.readFile(await save('save-project','Afzonderlijke afmetingen.guitarist'),'utf8'));for(const row of report.dimensions)assert.equal(saved.settings[row.name],row.value,`${row.name} werkelijk opgeslagen`);
      const printed=await printedPdf(app,await save('export-pdf','Afzonderlijke afmetingen.pdf'));assert.ok(printed.count>0);assert.ok(printed.pages.flat().includes('C'));assert.equal(saved.score.measures.length,8);
    });
    await step('Stijl, tekst, akkoordgrepen en oriëntatie veranderen het blad en de PDF',async()=>{
      await openProject(fixtureProject);await mode('layout');await action('sheet-dialog:style');
      report.styleThemes=[];for(const style of ['rock','acoustic','jazz','blues','classical']){await fill(field('sheet','sheetStyle'),style);await wait(80);report.styleThemes.push({style,fingerprint:await evaluate("(()=>{const p=document.querySelector('#sheet .paper'),h=p.querySelector('h1');return [p.style.getPropertyValue('--ink'),p.style.getPropertyValue('--sheet-accent'),h?getComputedStyle(h).fontFamily:''].join('|');})()")});}assert.equal(new Set(report.styleThemes.map(row=>row.fingerprint)).size,5,'De vijf thema’s hebben werkelijk verschillende opmaak.');
      for(const [name,value]of [['sheetStyle','jazz'],['orientation','landscape'],['title','Eigen proeftitel'],['subtitle','Controle ondertitel'],['chordGripDisplay','both'],['chordGripPlacement','above'],['legendOrder','alphabetical']])await fill(field('sheet',name),value);
      await click('#sheet-dialog [data-action="undo"]');await click('#sheet-dialog [data-action="redo"]');assert.equal(await evaluate(`${query(field('sheet','legendOrder'))}.value`),'alphabetical');
      await action('sheet-dialog-close');await until(`!${query('#sheet-dialog')}`,'stijlvenster klaar');
      const saved=JSON.parse(await fs.readFile(await save('save-project','Bladstijl.guitarist'),'utf8'));assert.equal(saved.settings.sheetStyle,'jazz');assert.equal(saved.settings.legendOrder,'alphabetical');assert.equal(saved.settings.orientation,'landscape');
      const pdf=await printedPdf(app,await save('export-pdf','Bladstijl.pdf'));assert.match(pdf.pages.flat().join(' '),/Eigen proeftitel/);assert.match(pdf.pages.flat().join(' '),/Controle ondertitel/);
      report.style={pages:pdf.count,settings:saved.settings};
    });
    await step('Bestaande maten per regel en regels per pagina aanpassen, afbreken en herstellen',async()=>{
      await openProject(fixtureProject);await mode('layout');await action('sheet-dialog:layout');await fill(field('layout','measuresPerLine'),'32');assert.equal(await evaluate(`${query(field('layout','measuresPerLine'))}.value`),'32');assert.equal(await evaluate("document.querySelectorAll('#music-sheet .music-bar').length"),8);await fill(field('layout','measuresPerLine'),'4');await fill(field('layout','rowsPerPage'),'32');assert.equal(await evaluate(`${query(field('layout','rowsPerPage'))}.value`),'32');await fill(field('layout','rowsPerPage'),'1');await fill(field('layout','margin'),'15');await fill(field('layout','systemGap'),'5');
      await click('#editor-preview [data-layout-row]');await fill(field('layout-line','count'),'32','Enter');assert.equal(await evaluate(`${query(field('layout-line','count'))}.value`),'32');assert.equal(await evaluate("document.querySelectorAll('#music-sheet .music-bar').length"),8);await action('reset-line');
      await click('#editor-preview [data-layout-row]');await fill(field('layout-line','count'),'3','Enter');await until("document.querySelector('#music-sheet .music-line')?.children.length===3",'drie bestaande maten op eerste regel');assert.equal(await evaluate("document.querySelectorAll('#music-sheet .music-bar').length"),8);
      await click('#sheet-dialog [data-action="undo"]');await until("document.querySelector('#music-sheet .music-line')?.children.length===4",'herstel van vorige regel');await click('#sheet-dialog [data-action="redo"]');await until("document.querySelector('#music-sheet .music-line')?.children.length===3",'regel opnieuw drie maten');
      await action('reset-line');await fill(field('layout-page','count'),'32','Tab');assert.equal(await evaluate(`${query(field('layout-page','count'))}.value`),'32');assert.equal(await evaluate("document.querySelectorAll('#music-sheet .music-bar').length"),8);await action('reset-page');await fill(field('layout-page','count'),'2','Tab');await until(`${query('[data-action="reset-page"]')}?.disabled===false`,'eigen pagina-instelling');await action('reset-page');
      await click('#editor-preview [data-layout-row]');if(await evaluate(`Boolean(${query('[data-action="layout-break"]')})`)){await action('layout-break');assert.equal(await evaluate("document.querySelectorAll('#music-sheet .music-bar').length"),8);if(await evaluate(`Boolean(${query('[data-action="remove-layout-break"]')})`))await action('remove-layout-break');}
      for(const name of ['layout-preview:width','layout-preview:page'])await action(name);
      if(!await evaluate(`${query('#layout-next-page')}.disabled`)){await action('layout-page:next');await action('layout-page:previous');}
      await action('sheet-dialog-close');await action('sheet-dialog:layout');await key('Escape');assert.equal(await evaluate("document.querySelectorAll('#music-sheet .music-bar').length"),8);
    });
    await step('Noten, TAB en akkoorden wisselen; minimaal één laag en dezelfde bronmuziek behouden',async()=>{
      await openProject(fixtureProject);await mode('layout');const before=await chords();
      for(const name of ['notes','tab','chords']){const selector=actionSelector(`layer:${name}`),was=await evaluate(`${query(selector)}.getAttribute('aria-pressed')`);await action(`layer:${name}`);assert.notEqual(await evaluate(`${query(selector)}.getAttribute('aria-pressed')`),was);await action(`layer:${name}`);assert.equal(await evaluate(`${query(selector)}.getAttribute('aria-pressed')`),was);}
      assert.deepEqual(await chords(),before);await action('reading:compact');await action('reading:comfortable');await fill(field('quick-layout','fitPages'),'2');await until(`${query('.sheet-fit-status')}?.textContent.length>0`,'paginadoel met eerlijke haalbaarheidsfeedback');
      await fill('#zoom','large');await fill('#zoom','fit');await action('toggle-inspector');assert.equal(await evaluate("document.querySelector('.workspace-body').hasAttribute('data-panel-closed')"),true);await action('toggle-inspector');
    });
    await step('Visuele tempolijn kiest de maat en voegt daar een gevalideerd tempopunt toe',async()=>{
      await openProject(fixtureProject);await mode('practice');await fill('[data-tempo-cursor]','3');await until(`${query('.tempo-line')}?.dataset.tempoSelected==='3'`,'grafische tempocursor');await action('tempo-add-at:3');
      await fill('[data-tempo-row="0"] [data-tempo-field="bpm"]','144','Enter');await fill('[data-tempo-cursor]','1');await action('tempo-select:3');await until(`${query('.tempo-line')}?.dataset.tempoSelected==='3'`,'een werkelijke puntklik verplaatst de cursor van maat1 naar3');await fill('[data-tempo-row="0"] [data-tempo-field="measure"]','999','Enter');await until(`${query('#tempo-error')}?.textContent.length>0`,'ongeldige maat blijft zonder verborgen tempopunt');
      await fill('[data-tempo-row="0"] [data-tempo-field="measure"]','3','Tab');const saved=JSON.parse(await fs.readFile(await save('save-project','Tempografiek.guitarist'),'utf8'));assert.deepEqual(saved.practice.tempoEdits,[{measure:3,bpm:144}]);assert.ok(saved.score.tempoMap.length>=2,'De oorspronkelijke tempowisseling blijft bewaard.');await mode('practice');await action('tempo-remove:0');assert.equal(await evaluate("document.querySelectorAll('[data-tempo-row]').length"),0);
      for(const offset of [0,.5,1,1.5,2,2.5,3,3.5]){const selector=`[data-beat-offset="${offset}"]`,before=await evaluate(`${query(selector)}.getAttribute('aria-pressed')`);await click(selector);assert.notEqual(await evaluate(`${query(selector)}.getAttribute('aria-pressed')`),before);await click(selector);assert.equal(await evaluate(`${query(selector)}.getAttribute('aria-pressed')`),before);}
    });
    await step('Lege tempo-invoer blijft een concept bij taakwissels en herstelt zonder grafiekcrash',async()=>{
      await openProject(fixtureProject);await mode('practice');await fill(field('practice','bpm'),'','');await mode('edit');await mode('practice');assert.equal(await evaluate(`${query(field('practice','bpm'))}.value`),'');assert.ok(await evaluate(`Boolean(${query('.tempo-line svg .tempo-step')})`),'De grafiek blijft op het laatst geldige tempo bestaan.');
      for(const add of ['tempo-add-at:1','tempo-add']){await action(add);await until(`Boolean(${query('[data-tempo-row="0"]')})`,'tempopunt met geldig laatst bewaard tempo');assert.equal(await evaluate(`${query('[data-tempo-row="0"] [data-tempo-field="bpm"]')}.value`),'120');assert.ok(await evaluate(`Boolean(${query('.tempo-line svg .tempo-step')})`));await action('tempo-remove:0');}
      await fill(field('practice','bpm'),'60','Tab');await until(`${query(field('practice','bpm'))}?.value==='60'`,'geldig tempo verwerkt');assert.ok(await evaluate(`Boolean(${query('.tempo-line svg .tempo-step')})`));
    });
    await step('Toetsenbordfocus blijft bij modus, lus en herstel wanneer de werkbalk opnieuw wordt getekend',async()=>{
      await openProject(fixtureProject);await mode('practice');assert.equal(await evaluate('document.activeElement.dataset.action'),'ribbon:practice');await action('loop-lock');assert.equal(await evaluate('document.activeElement.dataset.action'),'loop-lock');await key('Enter');assert.equal(await evaluate('document.activeElement.dataset.action'),'loop-lock');assert.equal(await evaluate(`${query('[data-action="loop-lock"]')}.getAttribute('aria-pressed')`),'false');
      await mode('edit');await fill(field('edit-settings','family'),'power');await action('undo');assert.equal(await evaluate('document.activeElement.dataset.action'),'redo','Na de laatste herstelstap gaat focus naar het beschikbare Opnieuw.');await action('redo');assert.equal(await evaluate('document.activeElement.dataset.action'),'undo','Na de laatste redo blijft een beschikbare herstelknop bereikbaar.');
    });
    await step('Gericht oefenvoorstel uit twee expliciete testpogingen kiest het problematische fragment',async()=>{
      const project=JSON.parse(await fs.readFile(fixtureProject,'utf8'));project.practice.attempts=[1,2].map(n=>({when:`2026-11-21T10:0${n}:00.000Z`,partId:project.partId,mode:'score',bpm:120,firstMeasure:1,lastMeasure:8,matched:3,uncertain:0,different:2,missed:0,total:5,issues:[{measure:3,different:2}]}));const filename=path.join(output,'Synthetische-oefenpogingen.guitarist');await fs.writeFile(filename,JSON.stringify(project));await openProject(filename);await mode('practice');await action('inspector:practice');await action('practice-suggestion');assert.equal(await evaluate(`${query(field('practice','firstMeasure'))}.value`),'3');assert.equal(await evaluate(`${query(field('practice','lastMeasure'))}.value`),'3');assert.equal(await evaluate(`${query(field('practice','bpm'))}.value`),'102');
      const originalPreset=await evaluate(`${query(field('practice','instrumentPreset'))}.value`);assert.equal(await evaluate(`${query(field('practice','instrumentPreset'))}.options.length`),311);await fill(field('practice','instrumentSearch'),'xylofoon');const xylophone=await evaluate(`Array.from(${query(field('practice','instrumentPreset'))}.options).find(o=>!o.hidden&&/xylofoon/i.test(o.textContent))?.value`);assert.ok(xylophone);await fill(field('practice','instrumentPreset'),xylophone);await fill(field('practice','instrumentSearch'),'');await fill(field('practice','instrumentPreset'),originalPreset);
      await fill(field('practice','loops'),'2');await fill(field('practice','mode'),'metronome');await check(field('practice','click'),true);await check(field('practice','backing'),false);await details('[data-form="practice"] details');await check(field('practice','headphones'),true);await fill(field('practice','latencyMs'),'25');await fill('[name="transportBpm"]','144','Enter');assert.equal(await evaluate(`${query(field('practice','bpm'))}.value`),'144');await click('#practice-run');await until(`${query('#practice-stop')}?.disabled===false`,'oefenknop gestart');await click('#practice-stop');report.syntheticPractice={attempts:2,measure:3,proposedBpm:102,physicalPerformanceTested:false};
    });
    await step('Bronvergelijking toont een echte PDF, controlepunten en losse maatkeuze zonder herimport',async()=>{
      const project=JSON.parse(await fs.readFile(fixtureProject,'utf8'));project.settings.lineOverrides=[{startMeasure:6,count:1}];project.settings.lineBreaks=[6];const anchored=path.join(output,'Bronvergelijking-met-late-regelankers.guitarist');await fs.writeFile(anchored,JSON.stringify(project));await openProject(anchored);const original=await notes(),sourcePdf=await save('export-pdf','Vergelijkingsbron.pdf');await action('inspector:source');await action('source-compare');await until(`Boolean(${query('dialog[open] [data-review-link]')})`,'bronvergelijking');assert.match(await evaluate(`${query('.source-review-music')}.textContent`),/Maat 1/,'Globale regelankers buiten het fragment veroorzaken geen crash.');
      assert.equal(await evaluate(`${query('[data-review-page]')}.disabled`),true);opening.push(sourcePdf);await click('[data-review-link]');await until(`${query('[data-review-page]')}?.disabled===false&&${query('dialog[open] canvas')}?.width>100`,'echte bronpagina gerenderd');
      assert.match(await evaluate(`${query('[data-review-status]')}.textContent`),/geen controlehash/);await fill('[data-review-page]','1','Enter');await fill('[data-review-measure]','4','Enter');assert.match(await evaluate(`${query('.source-review-music')}.textContent`),/Maat 4/);const fragment=await evaluate(`${query('.source-review-music')}.textContent`);for(const value of ['','0','1.5','9']){await fill('[data-review-measure]',value,'Enter');assert.deepEqual(await evaluate(`${query('.source-review-music')}.textContent`),fragment,'Ongeldige maatkeuze verandert het geldige fragment niet.');}await fill('[data-review-measure]','4','Enter');await click('[data-review-issue="1"]');assert.equal(await evaluate(`${query('[data-review-measure]')}.value`),'2');
      await click('[data-review-close]');await until(`!${query('.source-comparison')}`,'vergelijking gesloten');assert.deepEqual(await notes(),original);await action('source-compare');await key('Escape');await until(`!${query('.source-comparison')}`,'Escape sluit ook vergelijking');
      report.sourceComparison={source:'Vergelijkingsbron.pdf',proof:'PDF zonder oorspronkelijke bronhash: koppeling en bediening bewezen, geen identificatie als oorspronkelijke publicatie.'};
    });
    await step('Bewaren annuleren, uitvoer openen en map tonen gebruiken uitsluitend opgeslagen testbestanden',async()=>{
      await openProject(fixtureProject);await action('inspector:export');const before=(await fs.readdir(output)).length;await action('export-pdf');await until(`${query('#notice')}?.textContent.toLowerCase().includes('geannuleerd')`,'annuleren gereed');assert.equal((await fs.readdir(output)).length,before,'Annuleren maakt geen uitvoerbestand.');
      const exported=await save('export-xml','Opgeslagen-koppeling.musicxml');await action('saved-open:0');await action('saved-folder:0');await until('true','uitvoeracties');await wait(100);assert.deepEqual(report.shellCalls.slice(-2),[{action:'open',filename:exported},{action:'folder',filename:exported}]);
      const xml=await fs.readFile(exported,'utf8');assert.equal((xml.match(/<measure /g)||[]).length,8);assert.match(xml,/<harmony>/);
    });
    await step('Een grote importfout kan opnieuw worden bekeken en gesloten zonder oude muziek te vervangen',async()=>{
      await openProject(fixtureProject);const before=await notes(),invalid=path.join(output,'Ongeldige-import-met-herstel.musicxml');await fs.writeFile(invalid,'Geen MusicXML');await action('view:music');opening.push(invalid);await action('open');await until(`Boolean(${query('#import-failure [data-action="import-retry"]')})`,'duidelijke importfout met vervolgstap');assert.match(await evaluate(`${query('#import-failure')}.textContent`),/huidige muziek blijft behouden/);await details('#import-failure details');await action('import-retry');await until(`Boolean(${query('#import-failure [data-action="import-error-close"]')})&&!${query('[data-action="cancel"]')}`,'herhaalde bronfout blijft herstelbaar');await action('import-error-close');assert.equal(await evaluate(`Boolean(${query('#import-failure')})`),false);await action('view:edit');assert.deepEqual(await notes(),before);
      opening.push(invalid);await key('o',2);await until(`Boolean(${query('#workspace #import-failure')})`,'importfout vanuit de actieve werkruimte');await click('#workspace [data-action="import-retry"]');await until(`Boolean(${query('#workspace #import-failure')})&&!${query('[data-action="cancel"]')}`,'herproberen in de werkruimte');opening.push(path.join(output,'Bedieningsproef.musicxml'));await click('#workspace #import-failure [data-action="open"]');await until(`${query('#notice')}?.textContent==='Muziek ingelezen.'&&!${query('#import-failure')}`,'een andere geldige eigen bron herstelt de werkruimte');assert.deepEqual(await notes(),before);opening.push(invalid);await key('o',2);await until(`Boolean(${query('#workspace #import-failure')})`,'werkruimtefout nogmaals');await click('#workspace [data-action="import-error-close"]');assert.equal(await evaluate(`Boolean(${query('#import-failure')})`),false);assert.deepEqual(await notes(),before);
    });
    await step('Andere muziekwebsites krijgen de zoekterm zonder stilzwijgend een partij te laden',async()=>{
      await openProject(fixtureProject);const before=await notes();await action('view:music');await fill('#search-title','Basin Street Blues');const start=report.shellCalls.length;for(const provider of ['songsterr','imslp'])await action(`music-website:${provider}`);await wait(100);const links=report.shellCalls.slice(start).filter(row=>row.action==='external');assert.equal(links.length,2);assert.ok(links.some(row=>new URL(row.url).hostname==='www.songsterr.com'));assert.ok(links.some(row=>new URL(row.url).hostname==='imslp.org'));assert.ok(links.every(row=>decodeURIComponent(row.url).replaceAll('+',' ').includes('Basin Street Blues')));assert.ok(await evaluate(`Boolean(${query('#search-title')})`));await action('view:edit');assert.deepEqual(await notes(),before);
    });
    await step('Recente projecten openen, uit lijst verwijderen en ontbrekend bestand eerlijk melden',async()=>{
      await openProject(fixtureProject);await mode('layout');await action('sheet-dialog:style');await fill(field('sheet','title'),'Mijn herkenbare projectnaam','Enter');await action('sheet-dialog-close');const first=await save('save-project','Recent-eerste.guitarist'),second=await save('save-project','Recent-tweede.guitarist');const original=JSON.parse(await fs.readFile(first,'utf8'));assert.equal(original.score.title,'Volledige bedieningsproef');assert.equal(original.settings.title,'Mijn herkenbare projectnaam');await action('view:music');
      // The display prioritises the work title. Resolve the registered ID via its
      // local API, then exercise the corresponding visible native button.
      const recents=await evaluate('window.guitarist.recentProjects()');const firstRow=recents.items.find(row=>row.name===path.basename(first)),secondRow=recents.items.find(row=>row.name===path.basename(second));assert.ok(firstRow&&secondRow);
      assert.equal(firstRow.title,'Mijn herkenbare projectnaam');assert.equal(await evaluate(`${query(`[data-action="recent-open:${firstRow.fileId}"] strong`)}.textContent`),'Mijn herkenbare projectnaam');await action(`recent-open:${firstRow.fileId}`);await until(`${query('.workspace-title h1')}?.textContent==='Mijn herkenbare projectnaam'`,'recent project met bewerkte bladkop geopend');assert.equal(JSON.parse(await fs.readFile(first,'utf8')).score.title,'Volledige bedieningsproef');await action('view:music');await action(`recent-remove:${firstRow.fileId}`);await until(`!${query(actionSelector(`recent-open:${firstRow.fileId}`))}`,'verwijderd uit recente lijst');assert.ok((await fs.stat(first)).isFile(),'Uit lijst verwijderen verwijdert geen muziekbestand.');
      await fs.unlink(second);await action(`recent-open:${secondRow.fileId}`);await until(`${query('#notice')}?.classList.contains('error')`,'ontbrekend recent bestand gemeld');assert.ok(await evaluate(`Boolean(${query('#search-title')})`),'De bibliotheek blijft bruikbaar.');assert.match(await evaluate(`${query('#notice')}.textContent`),/ontbreekt|verplaatst|niet meer|gevonden/i);
      await action(`recent-remove:${secondRow.fileId}`);assert.ok((await fs.stat(fixtureProject)).isFile());report.recents={firstId:firstRow.fileId,secondId:secondRow.fileId,firstRetained:true,missingSecondReported:true};
    });
    await step('Andere uitgave pas na bewezen ontbreken en eigen instemming openen; zoeken annuleren blijft veilig',async()=>{
      await openProject(fixtureProject);const before=await notes();await action('view:music');const blockedFetch=globalThis.fetch;report.fixtureRequests=[];
      globalThis.fetch=async(address,options={})=>{const url=new URL(address);assert.equal(url.origin,'https://archive.org');report.fixtureRequests.push(url.href);if(url.pathname==='/advancedsearch.php'){if(/Langzame/i.test(url.searchParams.get('q')))await new Promise((resolve,reject)=>{const timer=setTimeout(resolve,5000);const abort=()=>{clearTimeout(timer);reject(options.signal?.reason||new DOMException('Aborted','AbortError'));};if(options.signal?.aborted)abort();else options.signal?.addEventListener('abort',abort,{once:true});});return Response.json({response:{numFound:1,docs:[{identifier:'controls-alternative'}]}});}if(url.pathname==='/metadata/controls-alternative')return Response.json({metadata:{title:'Andere uitgaveproef',artist:'Andere artiest'},files:[{name:'andere-uitgave.musicxml',source:'original',size:String(Buffer.byteLength(fixtureXml()))}]});assert.equal(url.pathname,'/download/controls-alternative/andere-uitgave.musicxml');return new Response(fixtureXml());};
      try{await fill('#search-title','Andere uitgaveproef');await details('#search-form .filters');await fill('#search-form [name="artist"]','Gewenste artiest');await click('#search-form button[type="submit"]');await until(`Boolean(${query('[data-action="alternative:0"]')})`,'andere uitgave na ontbrekende gevraagde uitvoering');assert.equal(await evaluate(`document.querySelectorAll(${JSON.stringify('[data-action^="edition:"]')}).length`),0);
        await action('alternative:0');await until(`Boolean(${query('.part-picker [data-action="part:0"]')})`,'nog niet aanvaarde alternatieve bron');await action('part:0');await until(`Boolean(${query('dialog[open] button[value="use"]')})`,'bewuste instemming');await click('dialog[open] button[value="cancel"]');assert.ok(await evaluate(`Boolean(${query('.part-picker')})`));await action('part:0');await click('dialog[open] button[value="use"]');await until(`Boolean(${query('#workspace')})`,'aanvaarde andere uitgave');const saved=JSON.parse(await fs.readFile(await save('save-project','Aanvaarde-andere-uitgave.guitarist'),'utf8'));assert.equal(saved.score.origin.match,'different');assert.ok(saved.score.origin.alternativeProof);
        await action('view:music');await action('clear-filters');await until(`Boolean(${query('[data-action="edition:0"]')})`,'zonder artiestfilter wordt de bron een titelmatch');await fill('#search-title','Andere artiest');await click('#search-form button[type="submit"]');await until(`${query('[data-action="edition:0"]')}?.textContent.includes('Andere uitgaveproef')`,'zoeken op alleen artiest vindt zijn nummer');assert.match(await evaluate(`${query('[data-action="edition:0"]')}.textContent`),/uitvoering nog niet bevestigd/,'Een artiestmatch wordt niet ten onrechte als bevestigde uitvoering gepresenteerd.');await fill('#search-title','Langzame lokale catalogus');await click('#search-form button[type="submit"]');await until(`Boolean(${query('[data-action="cancel"]')})`,'annuleerbare zoektaak');assert.equal(await evaluate(`Boolean(${query('[data-action="cancel"]')}.closest('[role="dialog"]'))`),true,'Een taak is zichtbaar als een duidelijke voortgangsdialoog.');const cancelStarted=Date.now();await action('cancel');await until(`${query('#notice')}?.textContent.includes('geannuleerd')`,'taak geannuleerd');report.cancelButtonMs=Date.now()-cancelStarted;
        await click('#search-form button[type="submit"]');await until(`Boolean(${query('[data-action="cancel"]')})`,'tweede annuleerbare zoektaak');await screenshot('05-grote-taakstatus.png');win.webContents.setZoomFactor(2);try{await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');await screenshot('06-grote-taakstatus-200procent.png');report.progressAt200=await evaluate("(()=>{const b=document.querySelector('[data-action=cancel]'),r=b.getBoundingClientRect();return {viewport:{width:innerWidth,height:innerHeight},cancel:{left:r.left,top:r.top,right:r.right,bottom:r.bottom},active:document.activeElement.dataset.action,scrollable:document.querySelector('.task-progress-window')?.scrollHeight>document.querySelector('.task-progress-window')?.clientHeight};})()");await key('Tab');assert.equal(await evaluate('document.activeElement.dataset.action'),'cancel','Tab blijft bij de beschikbare taakactie.');await key('Escape');await until(`${query('#notice')}?.textContent.includes('geannuleerd')&&!${query('[data-action="cancel"]')}`,'Escape annuleert de taak en sluit de voortgang');}finally{win.webContents.setZoomFactor(1);}await action('view:edit');assert.deepEqual(await notes(),before,'Zoek- en alternatievebronbediening vervormt de bronnoten niet.');
      }finally{globalThis.fetch=blockedFetch;}
    });
    if(!process.argv.includes('--controls-skip-sources')){
    // Reuse the existing actual-UI source suite, including original PDF copies,
    // Guitar Pro track selection and grouped multi-source catalogue selection.
    await action('view:music');
    // Source acceptance deliberately starts from a clean search, including when
    // a previous failing scenario retained an open artist/version filter.
    const beforeResetFetch=globalThis.fetch;globalThis.fetch=async()=>Response.json({response:{numFound:0,docs:[]}});
    try{await details('#search-form .filters');for(const name of ['artist','composer','version'])await fill(`#search-form [name="${name}"]`,'');await fill('#search-title','Voorbereiding onafhankelijke bronproef');await click('#search-form button[type="submit"]');await until(`!${query('[data-action="cancel"]')}`,'zoekfilters hersteld');}finally{globalThis.fetch=beforeResetFetch;}
    await evaluate("window.__completeControls.setCase('source-workspace-regressies')");win.webContents.debugger.detach();
    const addedSourceArgument=!process.argv.some(value=>value.startsWith('--source-root='));if(addedSourceArgument)process.argv.push('--source-root='+path.join(os.homedir(),'Music','Gumbo Jazzband','A4'));
    try{report.sourceExitCode=await runSourceWorkspace({win,app,dialog});report.source=JSON.parse(await fs.readFile(path.join(output,'source-workspace-report.json'),'utf8'));assert.equal(report.sourceExitCode,0,'De bron-, catalogus- en Guitar Pro-routes blijven werken.');await evaluate("window.__completeControls.verify('source-workspace-regressies')");report.cases.push({name:'Bestaande bronroutes inclusief Guitar Pro en twee catalogusbronnen',status:'passed',checks:report.source.cases.length,evidence:'source-workspace-report.json'});}finally{if(addedSourceArgument)process.argv.pop();}
    win.webContents.debugger.attach('1.3');await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    await step('Externe bronverwijzing gebruikt uitsluitend de veilige browserroute zonder echte browser te starten',async()=>{await action('inspector:source');await click('#tool-panel a[href]');await until('true','bronverwijzing');await wait(100);const opened=report.shellCalls.filter(row=>row.action==='external').at(-1);assert.ok(opened);assert.equal(new URL(opened.url).origin,'https://archive.org');});
    await step('Werkelijke Baby Brown-bron wordt op hash gekoppeld en maat 67 blijft in de bronvergelijking correct',async()=>{
      const filename=path.join(output,'baby-bron.guitarist'),saved=JSON.parse(await fs.readFile(filename,'utf8'));assert.equal(saved.score.recognition.sourceSha256,'8c2a527cb51ebc1a031c3bb738beddf71eaeecc496eb02996b10acd7e595472a');await openProject(filename,saved.score.title);await action('inspector:source');await action('source-compare');await until(`${query('[data-review-status]')}?.textContent.includes('op inhoud gecontroleerd')&&${query('dialog[open] canvas')}?.width>100`,'opgeslagen oorspronkelijke PDF op inhoud teruggevonden',30000);await fill('[data-review-measure]','67','Enter');assert.match(await evaluate(`${query('.source-review-music')}.textContent`),/Maat 67/);const actual=await evaluate("[...document.querySelector('.source-review-music [data-measure-label=\"67\"]').querySelectorAll('.engraving.tab svg')].flatMap(s=>JSON.parse(s.dataset.rhythmicPositions).flatMap(e=>e.notes))");assert.deepEqual(actual,[[1,5],[2,7],[1,5],[3,7]],'De echte gecorrigeerde bronnoten van maat 67 staan ook in de vergelijking.');await click('[data-review-close]');
    });
    }else report.source={status:'skipped',reason:'Expliciete gerichte debugrun; bronimport is geen onderdeel van deze deelrun.'};
    assert.deepEqual(report.errors,[],'Geen onverwachte JavaScriptfouten tijdens de aanvullende controles.');
    assert.deepEqual(report.requests,[],'De aanvullende lokale route heeft geen live netwerk nodig.');
    report.status=report.cases.some(row=>row.status==='failed')?'failed':'passed';
  }catch(error){report.status='failed';report.failure=error.stack||String(error);console.error(error);}
  finally{
    const scenarios=report.cases.flatMap(row=>row.evidence==='workspace-report.json'?report.baseline?.cases??[]:row.evidence==='source-workspace-report.json'?report.source?.cases??[]:[row]);report.summary={groups:report.cases.length,scenarios:scenarios.length,passed:scenarios.filter(row=>row.status==='passed').length,failed:scenarios.filter(row=>row.status==='failed').length,skipped:scenarios.filter(row=>row.status==='skipped').length};
    report.inventory=await evaluate('window.__completeControls?.snapshot()').catch(()=>null);
    if(report.inventory){
      const controls=report.inventory.controls;
      report.actionCatalog=await actionCatalog();const invoked=new Set(controls.filter(row=>row.invoked).map(row=>row.type.replace(/^action:/,'')));report.actionCatalog.unobserved=report.actionCatalog.actions.filter(name=>!controls.some(row=>row.type===`action:${name}`));report.actionCatalog.uninvoked=report.actionCatalog.actions.filter(name=>!invoked.has(name));
      const samples=report.inventory.renderTimings.map(row=>row.ms).sort((a,b)=>a-b),percentile=p=>samples.length?samples[Math.min(samples.length-1,Math.ceil(samples.length*p)-1)]:null;
      report.performance={measurement:'Tijd van DOM-bedieningsevent tot twee volgende animatieframes; geen claim over totale importduur.',limitations:'Gemeten met actieve controlinventaris en deels synthetische veldinvoer; deze instrumentatie kan de tijden beïnvloeden. Dit is geen onafhankelijke prestatiebenchmark.',samples:samples.length,p50Ms:percentile(.5),p95Ms:percentile(.95),maxMs:samples.at(-1)??null,longTaskObserverAvailable:report.inventory.longTaskObserverAvailable,longTasks:report.inventory.longTasks.length,longTaskMaxMs:Math.max(0,...report.inventory.longTasks.map(row=>row.duration)),scenarios:report.cases.map(row=>({name:row.name,ms:row.ms??null}))};
      report.coverage={observedControlTypes:controls.length,observedLiteralInstances:controls.reduce((n,row)=>n+row.instances.length,0),invokedTypes:controls.filter(row=>row.invoked).length,verifiedTypes:controls.filter(row=>row.verifiedBy.length).length,complete:false,
        untouched:controls.filter(row=>!row.invoked).map(row=>({key:row.key,label:row.label,reason:row.enabled?'Nog niet bediend in een bewezen scenario.':'Alleen in uitgeschakelde toestand gezien.'})),
        invokedWithoutOutcomeProof:controls.filter(row=>row.invoked&&!row.verifiedBy.length).map(row=>({key:row.key,label:row.label})),
        untestedSelectValues:controls.filter(row=>row.options.length).flatMap(row=>row.options.filter(option=>!option.disabled&&!row.values.includes(option.value)).map(option=>({key:row.key,value:option.value,label:option.label}))),
        uninvokedLiteralInstances:controls.flatMap(row=>row.instances.filter(instance=>!report.inventory.events.some(event=>event.key===row.key&&event.instance===instance&&event.type!=='keydown')).map(instance=>({key:row.key,instance,interpretation:'Een dynamisch exemplaar van een bedieningsfamilie; geen bewijs dat elk afzonderlijk exemplaar bediend is.'}))),
        unvisitedContexts:[...(!report.source||report.source.status!=='passed'?['Bronnensuite nog niet succesvol afgerond: catalogusgroepering en Guitar Pro-tracks']:[]),...(!report.walkdown?['Positieve walkdowntoepassing nog niet succesvol afgerond']:[]),'Fysiek microfoonsignaal en meerdere menselijke speelbeurten','Windows-schermlezer en tekstloze meertalige gebruikerstest'],
        genericValueHandling:'Selectievelden, numerieke velden en schuiven worden als generieke bedieningen met opgeslagen/gerenderde uitkomsten gecontroleerd. Niet iedere combinatie van waarden of alle 311 klanken wordt afzonderlijk via de GUI afgespeeld; de volledige presetlijst heeft eigen unit-/assetcontroles.',
        interpretation:'Alleen de benoemde scenario’s met hun inhoudscontroles zijn bewezen. Volledige knopdekking is niet geclaimd zolang bovenstaande gaten bestaan.'};
      await fs.writeFile(path.join(output,'control-matrix.json'),JSON.stringify(report.coverage,null,2));
    }
    await evaluate('window.__completeControls?.stop()').catch(()=>{});
    if(win.webContents.debugger.isAttached())win.webContents.debugger.detach();win.webContents.removeListener('console-message',listener);
    dialog.showOpenDialog=original.open;dialog.showSaveDialog=original.save;globalThis.fetch=original.fetch;shell.openPath=original.openPath;shell.showItemInFolder=original.folder;shell.openExternal=original.external;
    report.finished=new Date().toISOString();await record();console.log(`${report.status} complete-controls ${output}`);
  }
  return report.status==='passed'?0:1;
}

module.exports={runCompleteControls,installInventory,fixtureXml,fixturePdf};
if(require.main===module&&!process.versions.electron){
  const child=spawn(require('electron'),[path.resolve(__dirname,'..'),'--self-test','--accept-complete-controls',...process.argv.slice(2)],{stdio:'inherit',windowsHide:true});
  const timer=setTimeout(()=>{console.error('De volledige bedieningsproef nam te veel tijd in beslag.');child.kill();},600000);
  child.once('error',error=>{clearTimeout(timer);console.error(error);process.exitCode=1;});child.once('exit',code=>{clearTimeout(timer);process.exitCode=code??1;});
}
