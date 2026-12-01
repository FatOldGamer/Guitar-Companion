'use strict';
// Current-workspace controls acceptance. This does not reuse the retired home
// navigation or assert that inventory alone proves a control's musical effect.
require('../desktop/log-stream-errors.cjs').installEpipeGuards([process.stdout,process.stderr]);
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),{createHash}=require('node:crypto'),{spawn}=require('node:child_process'),{BrowserWindow}=require('electron');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),q=s=>`document.querySelector(${JSON.stringify(s)})`,sel=a=>`[data-action=${JSON.stringify(a)}]`,hash=b=>createHash('sha256').update(b).digest('hex');

async function runWorkspace040Controls({win,app,dialog}){
 const option=process.argv.find(a=>a.startsWith('--smoke-out=')),output=option?path.resolve(option.slice(12)):await fs.mkdtemp(path.join(os.tmpdir(),'guitarist-controls-040-'));
 const dimensionsCase='Alle aangeboden afmetingen bewaren waarden; titel en paginanummer veranderen zichtbaar';
 await fs.mkdir(output,{recursive:true});
 const report={status:'running',version:app.getVersion(),packaged:app.isPackaged,executable:process.execPath,profile:app.getPath('userData'),started:new Date().toISOString(),cases:[],screens:[],clicks:[],keys:[],edits:[],exports:[],errors:[],requests:[],permissions:[],limits:[
  'Werkelijke muis- en toetsinvoer in een eigen verborgen Electron-profiel. Alleen native bestandskeuzers krijgen vaste testpaden; de muziektoestand wordt niet door tests gepatcht.',
  'Inventaris, werkelijk aanklikken, opgeslagen instellingen en visueel effect worden afzonderlijk geregistreerd. Een aangetroffen control is niet automatisch getest.',
  'Deze smokeproef bestrijkt het huidige bestandslint, Beeld, Opmaak, Tempo, Oefenen en passagevensters. Alle173 compositietools en alle37 gitaarvensters hebben afzonderlijke suites.',
  'Geen online zoekresultaat, PDF-notenherkenning, akoestische luisterkwaliteit, microfoonproef, ingebouwde voorbeeldcollectie of volledige parametercombinaties. Externe bestandsopeners en mappen worden niet op het gebruikersbureaublad gestart.',
 ]};
 function coverage(){
  const controls=report.screens.flatMap(screen=>screen.inventory.controls.map(control=>({...control,screen:screen.name}))),actions=new Map();
  for(const control of controls)if(control.action){const row=actions.get(control.action)??{action:control.action,labels:[],screens:[],enabledObserved:false};if(!row.labels.includes(control.label))row.labels.push(control.label);if(!row.screens.includes(control.screen))row.screens.push(control.screen);row.enabledObserved||=!control.disabled;actions.set(control.action,row);}
  const clicked=new Set(report.clicks.map(row=>row.action).filter(Boolean));
  return {scope:'Unieke waargenomen actie-ID’s, niet iedere gerenderde instantie of alle mogelijke runtimewaarden.',screens:report.screens.length,observedInstances:controls.length,uniqueActions:actions.size,clickedActions:clicked.size,observedActionsActuallyClicked:[...actions.keys()].filter(action=>clicked.has(action)).length,actionsNotClicked:[...actions.values()].filter(row=>!clicked.has(row.action)),editedFields:report.edits.map(row=>({selector:row.selector,value:row.value,commit:row.commit})),deliberateGaps:['Geen externe websites of systeemapplicaties openen.','Microfoon bewust inschakelen is wel zichtbaar geïnventariseerd maar niet aangezet.','Niet iedere opgeslagen grootte heeft een aanwezig bronelement; drie zelfstandige geometrie-effecten worden getoetst.','Gitaar37 en Arrangement173 horen bij hun afzonderlijke suites.']};
 }
 const record=()=>fs.writeFile(path.join(output,'workspace-040-controls-report.json'),JSON.stringify(report,null,2)+'\n');
 const original={open:dialog.showOpenDialog,save:dialog.showSaveDialog,fetch:globalThis.fetch},opening=[],saving=[],watched=new Map();
 dialog.showOpenDialog=async()=>{assert(opening.length,'Alleen eigen testbestanden openen.');return{canceled:false,filePaths:[opening.shift()]};};
 dialog.showSaveDialog=async(_w,options)=>{assert(saving.length,'Uitvoer blijft binnen de eigen testmap.');const file=saving.shift();assert.equal(path.extname(file).slice(1),options.filters[0].extensions[0]);return{canceled:false,filePath:file};};
 globalThis.fetch=async url=>{report.requests.push(String(url));throw Error('Deze lokale controlsproef gebruikt geen netwerk.');};
 const session=win.webContents.session;
 session.webRequest.onBeforeRequest((details,callback)=>{const external=/^(https?|wss?):/i.test(details.url);if(external)report.requests.push(details.url);callback({cancel:external});});
 session.setPermissionRequestHandler((_contents,permission,callback)=>{report.permissions.push(permission);callback(false);});
 const watch=w=>{const listener=event=>{if(event.level==='error'||event.level===3)report.errors.push({window:w.id,message:event.message});};w.webContents.on('console-message',listener);watched.set(w,listener);};
 const created=(_event,w)=>watch(w);watch(win);app.on('browser-window-created',created);
 const evaluate=(code,target=win)=>target.webContents.executeJavaScript(code,true),checkpoint=(target=win)=>evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))',target);
 const runtime=name=>app.isPackaged?Promise.resolve(require('./feedback-024-runtime.cjs')):import(pathToFileURL(path.resolve(__dirname,`../src/${name}.mjs`)).href);
 async function until(code,label,target=win,timeout=20000){const stop=Date.now()+timeout;do{const value=await evaluate(code,target);if(value)return value;await wait(45);}while(Date.now()<stop);throw Error(label+' niet bereikt: '+await evaluate(`${q('#notice')}?.textContent||document.body.innerText.slice(-600)`,target));}
 async function attach(w){if(!w.webContents.debugger.isAttached())w.webContents.debugger.attach('1.3');await w.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});}
 async function reveal(s,target=win){
  for(let n=0;n<8;n++){
   const summary=await evaluate(`(()=>{const n=${q(s)};if(!n)return false;let closed;for(let p=n.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS'&&!p.open&&!p.querySelector(':scope>summary')?.contains(n))closed=p;return Boolean(closed?.querySelector(':scope>summary'));})()`,target);
   if(!summary)break;
   // Resolve the closed ancestor to an observed summary index, then click it.
   const index=await evaluate(`(()=>{const n=${q(s)};let closed;for(let p=n?.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS'&&!p.open&&!p.querySelector(':scope>summary')?.contains(n))closed=p;return Array.from(document.querySelectorAll('summary')).indexOf(closed?.querySelector(':scope>summary'));})()`,target);
   await click(`summary:nth-of-type(1)`,target,{summaryIndex:index});
  }
 }
 async function click(s,target=win,{summaryIndex}={}){
  if(summaryIndex===undefined)await reveal(s,target);
  const expression=summaryIndex===undefined?q(s):`Array.from(document.querySelectorAll('summary'))[${summaryIndex}]`;
  const point=await until(`(()=>{const n=${expression};if(!n||n.disabled||n.closest('[hidden],fieldset[disabled]'))return null;n.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});const r=n.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);return r.width>0&&r.height>0&&n.contains(document.elementFromPoint(x,y))?{x,y,action:n.dataset.action||n.dataset.pAction||n.dataset.pCategory||null,name:n.name||n.dataset.sizeNumber||null,label:n.getAttribute('aria-label')||n.title||n.textContent.trim().slice(0,100)}:null;})()`,s+' bereikbaar',target);
  for(const[type,buttons]of[['mouseMoved',0],['mousePressed',1],['mouseReleased',0]])await target.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type,x:point.x,y:point.y,button:type==='mouseMoved'?'none':'left',buttons,clickCount:1});
  report.clicks.push({window:target.id,selector:s,summaryIndex,...point});await checkpoint(target);
 }
 const action=name=>click(sel(name));
 async function key(value,modifiers=0,target=win){const codes={Tab:9,Enter:13,Escape:27,Home:36,End:35,ArrowLeft:37,ArrowRight:39,ArrowUp:38,ArrowDown:40},code=/^\d$/.test(value)?'Digit'+value:value.length===1?'Key'+value.toUpperCase():value,windowsVirtualKeyCode=codes[value]??value.toUpperCase().charCodeAt(0);for(const type of[value==='Enter'?'keyDown':'rawKeyDown','keyUp'])await target.webContents.debugger.sendCommand('Input.dispatchKeyEvent',{type,key:value,code,windowsVirtualKeyCode,modifiers,...(type==='keyDown'&&value==='Enter'?{text:'\r',unmodifiedText:'\r'}:{})});report.keys.push({window:target.id,key:value,modifiers});await checkpoint(target);}
 async function fill(s,value,commit='Tab'){
  await reveal(s);await until(`Boolean(${q(s)})`,s);
  if(await evaluate(`${q(s)}.tagName==='SELECT'`)){
   const index=await evaluate(`Array.from(${q(s)}.options).filter(o=>!o.hidden&&!o.disabled&&!o.parentElement.hidden).findIndex(o=>o.value===${JSON.stringify(String(value))})`);assert(index>=0,s+' biedt '+value);await click(s);await key('Home');for(let i=0;i<index;i++)await key('ArrowDown');await key('Enter');
  }else{await click(s);await key('a',2);await win.webContents.debugger.sendCommand('Input.insertText',{text:String(value)});if(commit)await key(commit);}
  report.edits.push({selector:s,value,commit});await checkpoint();
 }
 async function checked(s,want){await reveal(s);if(await evaluate(`${q(s)}.checked`)!==want)await click(s);}
 async function snapshot(name,target=win){
  await evaluate('document.fonts.ready.then(()=>true)',target);await checkpoint(target);
  const controls=await evaluate(`(()=>{const visible=n=>{const r=n.getBoundingClientRect();return r.width>0&&r.height>0&&!n.closest('[hidden]');};return {viewport:{width:innerWidth,height:innerHeight},bodyOverflow:document.documentElement.scrollWidth>innerWidth+2,unknownIcons:Array.from(document.querySelectorAll('svg[data-icon="unknown"]')).filter(visible).length,controls:Array.from(document.querySelectorAll('button,input:not([type=hidden]),select,textarea,summary,a[href],[role=button]')).filter(visible).map(n=>({tag:n.tagName,type:n.type||null,action:n.dataset.action||n.dataset.pAction||n.dataset.pCategory||null,name:n.name||n.dataset.sizeNumber||null,label:n.getAttribute('aria-label')||n.title||n.querySelector('span')?.textContent?.trim()||n.textContent.trim().slice(0,100),disabled:n.disabled||Boolean(n.closest('fieldset[disabled]')),value:n.value,checked:n.type==='checkbox'?n.checked:undefined,icon:n.querySelector('svg')?.dataset.icon??null})),dialogs:Array.from(document.querySelectorAll('dialog[open]')).map(n=>({title:n.querySelector('h2,h3')?.textContent,width:n.clientWidth,height:n.clientHeight,scrollWidth:n.scrollWidth}))};})()`,target);
  const capture=await target.webContents.capturePage({stayHidden:true,stayAwake:true});assert(!capture.isEmpty());const bytes=capture.toPNG();await fs.writeFile(path.join(output,name+'.png'),bytes);report.screens.push({name:name+'.png',window:target.id,...capture.getSize(),sha256:hash(bytes),inventory:controls});await record();return controls;
 }
 async function step(name,work){if(process.argv.includes('--size-controls-only')&&name!==dimensionsCase)return;const start=Date.now();try{await work();report.cases.push({name,status:'passed',ms:Date.now()-start});}catch(error){report.cases.push({name,status:'failed',ms:Date.now()-start,error:error.stack||String(error)});await snapshot('failure-'+(report.cases.length+1)).catch(()=>{});throw error;}finally{await record();}}
 async function close(){await key('Escape');await until(`!${q('dialog[open]')}`,'venster gesloten');}
 async function save(name,basename){const file=path.join(output,basename);saving.push(file);if(name.startsWith('export-')&&!await evaluate(`Boolean(${q(sel(name))})`))await action('inspector:export');if(name==='save-project')await key('S',10);else await action(name);await until(`${q('#notice')}?.textContent.includes(${JSON.stringify(basename)})`,basename+' opgeslagen');assert.equal(saving.length,0);const bytes=await fs.readFile(file);assert(bytes.length>30);report.exports.push({name:basename,bytes:bytes.length,sha256:hash(bytes)});return file;}
 const project=async name=>JSON.parse(await fs.readFile(await save('save-project',name+'.guitarist'),'utf8'));
 const active=p=>p.score.parts.find(part=>part.id===p.partId);
 let fixture,seed,arrange,serial=0;
 async function openSeed(){if(await evaluate(`${q('#project-state')}?.textContent.includes('Niet opgeslagen')`))await project('checkpoint-'+(++serial));opening.push(seed);await action('open-project');await until(`${q('#notice')}?.textContent.includes('Muziekstuk geopend.')&&Boolean(${q('#sheet .music-bar')})`,'eigen bronproject geopend');assert.equal(opening.length,0);}
 async function measure(index){await action('ribbon:compose');await click(`#sheet .music-bar[data-measure="${index+1}"] [data-select-measure]`);}
 async function sheetDialog(kind){await action('ribbon:layout');await action('sheet-dialog:'+kind);await until(`${q('#sheet-dialog[open]')}?.dataset.sheetWindow===${JSON.stringify(kind)}`,'opmaakvenster '+kind);}
 async function sheetClose(){await click('#sheet-dialog [data-action="sheet-dialog-close"]');await until(`!${q('#sheet-dialog[open]')}`,'opmaakvenster gereed');}
 async function scoreViewport(label){
  await checkpoint();
  const metrics=await evaluate(`(() => {
   const score=document.querySelector('#paper-view').getBoundingClientRect();
   const ribbon=document.querySelector('.workspace-tools').getBoundingClientRect();
   const transport=document.querySelector('.practice-console').getBoundingClientRect();
   const firstSystem=document.querySelector('#sheet .music-line');
   const first=firstSystem?.getBoundingClientRect();
   const firstStaffTops=[...firstSystem?.querySelectorAll('.engraving.staff')??[]].map(item=>item.getBoundingClientRect().top);
   const top=Math.max(0,score.top),bottom=Math.min(innerHeight,score.bottom);
   const visibleHeight=Math.max(0,bottom-top);
   return {viewport:{width:innerWidth,height:innerHeight},score:{top,bottom,visibleHeight,share:visibleHeight/innerHeight},
    ribbonHeight:ribbon.height,transportHeight:transport.height,
    firstSystemOffset:first?.top-top,firstStaffTops,
    visibleSystems:[...document.querySelectorAll('#sheet .music-line')].filter(row=>{
      const rect=row.getBoundingClientRect();return rect.top<bottom&&rect.bottom>top;
    }).length};
  })()`);
  (report.scoreViewports??={})[label]=metrics;
  return metrics;
 }
 const music=p=>({measures:p.score.measures,parts:p.score.parts.map(part=>({id:part.id,notes:part.notes,chords:part.chords}))});
 try{
  if(process.argv.includes('--expect-packaged'))assert.equal(app.isPackaged,true,'Werkelijke portable vereist.');
  win.setContentSize(1440,970);win.webContents.setBackgroundThrottling(false);win.webContents.setAudioMuted(true);await attach(win);
  const projectRuntime=await runtime('project'),arrangement=await runtime('arrangement');arrange=arrangement.arrangeScore;
  fixture={title:'Huidige werkruimte controls',artist:'Eigen controlebron',key:'C',mode:'major',tempo:96,tempoMap:[{beat:0,bpm:96}],measures:Array.from({length:8},(_,i)=>({start:i*4,length:4,numerator:4,denominator:4,label:String(i+1),...(i===0?{sectionLetter:'A',sectionName:'Intro',text:'Collectief'}:{})})),parts:[{id:'g',name:'Gitaar controls',instrument:'guitar',program:24,tuning:[40,45,50,55,59,64],notes:[],chords:Array.from({length:8},(_,i)=>({beat:i*4,duration:4,symbol:['C','Am','F','G7'][i%4]}))}]};
  seed=path.join(output,'controls-bron.guitarist');await fs.writeFile(seed,projectRuntime.projectBytes(fixture,'g',{mode:'accompaniment',notation:'both',noteSize:100,staffHeight:100,titleSize:100,fitPages:0,measuresPerLine:4},{bpm:96,followTempo:true,firstMeasure:1,lastMeasure:8,loops:1,click:true,backing:true,listen:false,countInBars:0,mode:'score',tempoPercent:100,instrumentProgram:24}));
  await until(`Boolean(${q(sel('open-project'))})&&Boolean(${q('#sheet .paper')})`,'vaste werkruimte');
  if(process.argv.includes('--ux-compact-review')){
   const viewport=await scoreViewport('start');
   assert(viewport.score.share>=.55,`Het startblad krijgt ten minste 55% van de vensterhoogte; gemeten ${Math.round(viewport.score.share*100)}%.`);
   const staves=viewport.firstStaffTops;
   assert(staves.length>=2&&Math.max(...staves)-Math.min(...staves)<=1,`De notenbalken op de eerste regel liggen op dezelfde hoogte (${staves.join(', ')} px).`);
  }
  await snapshot('00-leeg-startblad');await openSeed();
  await step('De zes linten en de afzonderlijke oefenbediening worden geïnventariseerd',async()=>{
   for(const tab of['files','compose','chords','tempo','layout','view']){await action('ribbon:'+tab);const screen=await snapshot('01-lint-'+tab);assert.equal(screen.unknownIcons,0,tab+' heeft geldige iconen');assert.equal(screen.bodyOverflow,false,tab+' heeft geen paginabrede overloop');}
   assert.deepEqual(await evaluate('Array.from(document.querySelectorAll(".ribbon-tab span")).map(n=>n.textContent.trim())'),['Werkmap','Arrangement','Gitaar','Afspelen','Blad','Beeld']);
   await action('ribbon:practice');const practice=await snapshot('01-oefenbediening');assert.equal(practice.unknownIcons,0);assert.equal(practice.bodyOverflow,false);
  });
  await step('Hoofdbediening schakelt echte lagen, bewaart oefenlus en kan een nieuw schema veilig sluiten',async()=>{
   await openSeed();await action('ribbon:layout');
   const selectors={notes:'#sheet [data-entry-grid="staff"]',tab:'#sheet [data-entry-grid="tab"]',chords:'#sheet [data-chord-beat]'};report.layerEffects=[];
   for(const layer of['notes','tab','chords']){const count=()=>evaluate(`document.querySelectorAll(${JSON.stringify(selectors[layer])}).length`),before=await count();assert(before>0,layer+' is aanwezig');await action('layer:'+layer);assert.equal(await count(),0,layer+' verdwijnt uit het werkelijke blad');await action('layer:'+layer);assert.equal(await count(),before,layer+' komt terug');report.layerEffects.push({layer,before,off:0,restored:true});}
   await measure(1);await action('ribbon:practice');await fill('#practice-form [name="firstMeasure"]','2');await fill('#practice-form [name="lastMeasure"]','3');
   // Editing an explicit range already locks it. Unlocking here would also
   // replace that range by the current sheet selection, so retain this lock.
   if(await evaluate(`${q('[data-action="loop-lock"][aria-pressed]')}.getAttribute('aria-pressed')`)!=='true')await action('loop-lock');assert.equal(await evaluate(`${q('[data-action="loop-lock"][aria-pressed]')}.getAttribute('aria-pressed')`),'true');
   await measure(5);let locked=await project('01-vastgezette-lus');assert.equal(locked.practice.firstMeasure,2);assert.equal(locked.practice.lastMeasure,3);assert.equal(locked.practice.loopLocked,true);await action('loop-lock');const unlocked=await project('01-losgelaten-lus');assert.equal(unlocked.practice.firstMeasure,6);assert.equal(unlocked.practice.lastMeasure,6);assert.equal(unlocked.practice.loopLocked,false);await action('loop-lock');assert.equal(await evaluate(`${q('[data-action="loop-lock"][aria-pressed]')}.getAttribute('aria-pressed')`),'true');await action('loop-lock');
   await action('ribbon:files');const beforeBuilder=await project('01-voor-nieuw-schema');await action('own');await until(`Boolean(${q('#chord-builder')})`,'nieuw akkoordschema');await snapshot('01-nieuw-akkoordschema');await action('builder-cancel');await until(`!${q('#chord-builder')}&&Boolean(${q('#workspace')})`,'schema gesloten zonder bronwijziging');const afterBuilder=await project('01-na-nieuw-schema');assert.deepEqual(music(afterBuilder),music(beforeBuilder));
   await action('inspector:source');await until(`${q('#tool-panel')}?.textContent.includes('Bron en controle')`,'brondetails');await snapshot('01-brondetails');await action('ribbon:view');
   for(const[actionName,attribute]of[['ribbon-more','data-ribbon-expanded'],['toggle-inspector','data-panel-closed']]){const before=await evaluate(`${q('.workspace-body')}.hasAttribute(${JSON.stringify(attribute)})`);await action(actionName);assert.equal(await evaluate(`${q('.workspace-body')}.hasAttribute(${JSON.stringify(attribute)})`),!before);await action(actionName);assert.equal(await evaluate(`${q('.workspace-body')}.hasAttribute(${JSON.stringify(attribute)})`),before);}
  });
  await step('Bestand opent zoeken, recent, partijbeheer en bronvergelijking met duidelijke uitweg',async()=>{
   await action('ribbon:files');
   for(const kind of['library-search','library-recent']){await action(kind);await until(`Boolean(${q('#workspace-library[open]')})`,'muziekbibliotheek');if(kind==='library-search'){await fill('#search-title','Controls lokaal');}await snapshot('02-'+kind);await action('library-close');await until(`!${q('#workspace-library[open]')}`,'terug naar vaste muziek');}
   const beforeExample=await project('02-voor-voorbeeld');await action('example');await until(`Boolean(${q('dialog[open] #example-preview')})`,'voorbeeld wordt alleen bekeken');await snapshot('02-voorbeeld-bekijken');await close();const afterExample=await project('02-na-voorbeeld');assert.deepEqual(music(afterExample),music(beforeExample));assert.deepEqual(afterExample.settings,beforeExample.settings,'Sluiten van het voorbeeld behoudt de huidige opmaak.');
   await action('parts-manager');await until(`Boolean(${q('dialog[open]')})`,'partijbeheer');await snapshot('02-partijen');await close();
   await action('part-add');await until(`Boolean(${q('dialog[open] [name="partName"]')})`,'instrumentinstellingen');await fill('dialog[open] [name="partName"]','Niet toegepaste testpartij');await snapshot('02-instrumentvenster');await close();assert.equal(await evaluate('document.querySelectorAll(".workspace-part-tabs [role=tab]").length'),1);
   await action('part-source');await until(`Boolean(${q('.source-comparison[open]')})`,'bron naast muziek');await fill('[data-review-measure]','2','Enter');await snapshot('02-bron-naast-partij');await click('[data-review-close]');await until(`!${q('.source-comparison[open]')}`,'bronvergelijking gesloten');
   const saved=await project('02-bron-ongewijzigd');assert.deepEqual(music(saved),music({score:fixture}));
  });
  await step('Pagina-indeling verandert echte regels, pagina’s en een lokale regel zonder matenverlies',async()=>{
   await openSeed();await measure(0);await sheetDialog('layout');
   const scope=async id=>evaluate(`${q('[data-layout-scope="'+id+'"]')}.getAttribute('aria-selected')==="true"&&!${q('#layout-panel-'+id)}.hidden`);
   assert.equal(await scope('sheet'),true);
   await click('[data-layout-scope="sheet"]');await key('ArrowRight');assert.equal(await scope('page'),true);
   assert.equal(await evaluate(`${q('#layout-panel-sheet')}.hidden`),true);
   assert.equal(await evaluate(`${q('#editor-preview .paper')}.hasAttribute('data-layout-current-page')`),true);
   await key('ArrowLeft');assert.equal(await scope('sheet'),true);
   await fill('#sheet-dialog [data-form="layout"] [name="measuresPerLine"]','2','Enter');await fill('#sheet-dialog [data-form="layout"] [name="rowsPerPage"]','2');await fill('#sheet-dialog [name="margin"]','15','Tab');await snapshot('03-pagina-indeling');await sheetClose();
   const saved=await project('03-indeling');assert.equal(saved.settings.measuresPerLine,2);assert.equal(saved.settings.rowsPerPage,2);assert.equal(saved.score.measures.length,8);assert.deepEqual(active(saved).chords,fixture.parts[0].chords);
   const counts=await evaluate('Array.from(document.querySelectorAll("#sheet .music-line")).map(n=>n.querySelectorAll(".music-bar").length)');assert(counts.length>=4);assert(counts.every(n=>n===2),'De acht bestaande maten staan twee aan twee.');report.layoutRows=counts;
   await sheetDialog('layout');await click('#editor-preview .music-line');await until(`${q('[data-layout-scope="line"]')}.getAttribute('aria-selected')==="true"`,'die muziekregel wordt actief');assert.equal(await scope('line'),true);await fill('#sheet-dialog [data-form="layout-line"] [name="count"]','3','Enter');await snapshot('03-lokale-regel');
   await click('[data-layout-scope="page"]');assert.equal(await scope('page'),true);
   await fill('#layout-panel-page [name="count"]','1','Enter');await snapshot('03-lokale-pagina');
   await sheetClose();const local=await project('03-lokale-regel');assert(local.settings.lineOverrides.some(r=>r.count===3));assert(local.settings.pageOverrides.some(r=>r.count===1));assert.equal(local.score.measures.length,8);
  });
  await step(dimensionsCase,async()=>{
   await openSeed();await sheetDialog('dimensions');
   const fields=await evaluate('Array.from(document.querySelectorAll("#sheet-layout [data-size-number]")).map(n=>({name:n.dataset.sizeNumber,min:Number(n.min),max:Number(n.max),value:Number(n.value)}))');assert(fields.length>=20);report.sizeFields=fields;
   const visualSize=field=>evaluate(field==='staffHeight'?`${q('#editor-preview .music-line svg')}.getBoundingClientRect().height`:`getComputedStyle(${q(field==='titleSize'?'#editor-preview .paper-title':'#editor-preview .paper-page-number')}).fontSize`);report.dimensionEffects=[];
   const titleInput='#sheet-layout [data-size-number="titleSize"]',titleSlider='#sheet-layout [name="titleSize"]';
   const originalTitle=Number.parseFloat(await visualSize('titleSize'));
   await fill(titleInput,'16.2',null);
   assert.equal(await evaluate(`${q(titleSlider)}.value`),'16.2','Numerieke invoer verplaatst de schuif vóór bevestiging.');
   assert.ok(Math.abs(Number.parseFloat(await visualSize('titleSize'))/originalTitle-.162)<.002,'Numerieke invoer past het voorbeeld direct aan.');
   await fill(titleInput,'12.5',null);await key('Enter');
   await click('#sheet-dialog [data-action="undo"]');assert.equal(await evaluate(`${q(titleSlider)}.value`),'100','Een invoersessie is één herstelstap.');
   await click('#sheet-dialog [data-action="redo"]');assert.equal(await evaluate(`${q(titleSlider)}.value`),'12.5');
   await fill(titleInput,'99',null);await fill(titleInput,'9','Enter');
   assert.equal(await evaluate(`${q(titleSlider)}.value`),'12.5','Een ongeldig definitief percentage herstelt de laatste bevestigde instelling.');
   await click(titleSlider);await key('Home');
   assert.equal(await evaluate(`${q(titleInput)}.value`),'10','De schuif synchroniseert het veld aan de ondergrens.');
   const preview=await snapshot('04-tien-procent');assert.equal(preview.bodyOverflow,false);
   for(const [index,field] of fields.entries()){
    assert.equal(field.min,10,field.name+' kan tot 10%.');
    const number=`#sheet-layout [data-size-number="${field.name}"]`, slider=`#sheet-layout [name="${field.name}"]`;
    const check=['staffHeight','pageNumberSize'].includes(field.name),before=check?await visualSize(field.name):null;
    await fill(number,'10',index%2?'Tab':'Enter');
    const pair=await evaluate(`(()=>{ const n=${q(number)},s=${q(slider)},a=n.getBoundingClientRect(),b=s.getBoundingClientRect();return {value:s.value,min:s.min,sideBySide:a.left>=b.right-1&&Math.abs((a.top+a.bottom-b.top-b.bottom)/2)<4};})()`);
    assert.deepEqual(pair,{value:'10',min:'10',sideBySide:true},field.name+' staat naast zijn gesynchroniseerde schuif.');
    if(check){const after=await visualSize(field.name);assert.notEqual(after,before,field.name+' verandert zelfstandig de werkelijke weergave.');report.dimensionEffects.push({field:field.name,before,after});}
   }
   await snapshot('04-alle-afmetingen');await sheetClose();const saved=await project('04-afmetingen');for(const field of fields)assert.equal(saved.settings[field.name],10,field.name+' opgeslagen');report.sizeCoverage={stored:fields.map(f=>f.name),visibleGeometry:['staffHeight','titleSize','pageNumberSize'],notClaimed:'Niet ieder afzonderlijk onderdeel is aanwezig in deze korte oefenbron.'};
  });
  await step('Bladstijl, lettertypen, titel en akkoordgrepen veranderen het werkelijke voorbeeld',async()=>{
   await openSeed();await sheetDialog('style');
   const choice=(name,value)=>`#sheet-dialog [data-sheet-choice="${name}:${value}"]`;
   assert.equal(await evaluate(`document.querySelectorAll('#sheet-dialog [data-sheet-choice^="sheetStyle:"] svg').length`),6);
   assert.equal(await evaluate(`${q(choice('sheetStyle','jazz')+' svg text')}.textContent`),'CΔ7');
   await click(choice('sheetStyle','jazz'));
   await until(`${q(choice('sheetStyle','jazz'))}.getAttribute('aria-pressed')==="true"`,'jazzstijl in voorbeeld');
   await click(choice('chordGripDisplay','both'));await click(choice('chordGripPlacement','above'));
   await fill('#sheet-dialog [name="title"]','Controls Jazz','Enter');await fill('#sheet-dialog [name="subtitle"]','AABA · eigen voorbeeld','Tab');await fill('#sheet-dialog [name="titleFont"]','Georgia');await fill('#sheet-dialog [name="legendOrder"]','alphabetical');await snapshot('05-jazz-stijl-grepen');await sheetClose();
   const p=await project('05-stijl');assert.equal(p.settings.sheetStyle,'jazz');assert.equal(p.settings.title,'Controls Jazz');assert.equal(p.settings.titleFont,'Georgia');assert.equal(p.settings.chordGripDisplay,'both');assert.equal(p.settings.chordGripPlacement,'above');assert.equal(p.settings.legendOrder,'alphabetical');assert.equal(await evaluate(`${q('#sheet .paper-title')}.textContent`),'Controls Jazz');assert.equal(await evaluate(`${q('#sheet .paper')}.dataset.sheetStyle`),'jazz');
  });
  await step('Geselecteerde maat opent tekst- en vormeditor; markeringen blijven lokaal en undo werkt',async()=>{
   await openSeed();const before=await project('06-voor-markering');await measure(1);await sheetDialog('measures');await fill('#sheet-dialog [name="sectionLetter"]','B','Enter');await fill('#sheet-dialog [name="text"]','Break hier','Tab');
   await click('#sheet-dialog [data-measure-mark="endBarline:double"]');
   assert.equal(await evaluate(`${q('#sheet-dialog [data-measure-mark="endBarline:double"]')}.getAttribute('aria-pressed')`),'true');
   await snapshot('06-maatvenster');await sheetClose();const after=await project('06-markering');const actual=arrange(after.score,after.partId,after.settings);assert.equal(actual.score.measures[1].sectionLetter,'B');assert.equal(actual.score.measures[1].text,'Break hier');assert.equal(actual.score.measures[1].doubleBarline,true);assert.equal(actual.score.measures[0].sectionLetter,'A');
   await action('undo');const undone=await project('06-markering-undo');assert.equal(arrange(undone.score,undone.partId,undone.settings).score.measures[1].doubleBarline,undefined);assert.deepEqual(active(undone).chords,active(before).chords);
  });
  await step('Tempo, percentage, aftellen en metronoom zijn opgeslagen en lijnwissels veranderen echt',async()=>{
   await openSeed();await measure(2);await action('ribbon:tempo');await fill('[data-form="tempo-settings"] [name="bpm"]','120','Enter');await action('tempo-percent:80');await action('tempo-countin');await action('tempo-click');await action('tempo-add');await until('document.querySelectorAll("[data-tempo-row]").length>0','tempopunt');await fill('[data-tempo-row]:last-child [data-tempo-field="bpm"]','90');await click('[data-tempo-row]:last-child [data-action$=":linear"]');await snapshot('07-tempo-lijn');const p=await project('07-tempo');assert.equal(p.practice.tempoPercent,80);assert.equal(p.practice.countInBars,1);assert.equal(p.practice.click,false);assert(arrange(p.score,p.partId,p.settings).score.tempoMap.some(r=>r.beat===8&&r.bpm===90&&r.transition==='linear'));await action('tempo-remove:0');assert.equal(await evaluate('document.querySelectorAll("[data-tempo-row]").length'),0);await action('tempo-original');
  });
  await step('Oefenen kiest bibliotheekinstrument, lus en eigen ritme; geluid blijft bewust gedempt',async()=>{
   await openSeed();await measure(1);await action('ribbon:practice');await action('mix-properties:g');
   for(const [level,id] of [['category','wind'],['type','saxofoon'],['recording','gc:alto-sax-eb']]){
    const choice=`dialog[open] [data-recording-list="${level}"] [data-recording-choice="${id}"]`;
    await click(choice);
    assert.equal(await evaluate(`${q(choice)}?.getAttribute('aria-pressed')`),'true');
   }
   await click('dialog[open] button[value="apply"]');await until(`!${q('dialog[open]')}`,'opname gekozen');
   await fill('#practice-form [name="firstMeasure"]','2');await fill('#practice-form [name="lastMeasure"]','3');await fill('#practice-form [name="loops"]','2');await fill('#practice-form [name="bpm"]','60','Enter');await fill('#practice-form [name="mode"]','manual');await click('#practice-form [data-beat-offset="0.5"]');await fill('#practice-form [name="latencyMs"]','37','Tab');await snapshot('08-oefenen-instrument-lus');const p=await project('08-oefenen');assert.equal(p.practice.instrumentProgram,65);assert.equal(p.practice.instrumentPreset,'gc:alto-sax-eb');assert.equal(p.practice.firstMeasure,2);assert.equal(p.practice.lastMeasure,3);assert.equal(p.practice.loops,2);assert.equal(p.practice.bpm,60);assert.equal(p.practice.latencyMs,37);assert.equal(active(p).instrument,'guitar');assert(p.practice.manual);await fill('#practice-form [name="mode"]','score');await checked('#practice-form [name="listen"]',false);await action('transport-play');await until(`${q('#transport-stop')}?.disabled===false`,'echte afspeelroute gestart',win,45000);await action('practice-stop');await until(`${q('#transport-play')}?.disabled===false`,'afspelen gestopt');await action('latency-guide');await until(`Boolean(${q('dialog[open] #input-check-start')})`,'microfoon-uitleg');assert.equal(await evaluate(`${q('#input-check-status')}.textContent`),'De microfoon staat uit.');await snapshot('08-timing-uitleg');await close();
  });
  await step('Passagegereedschap blijft in het lint en Kaarten opent een apart venster',async()=>{
   const inline='.progression-inline',cards='dialog.progression-dialog[open]:modal';
   await openSeed();await measure(0);await action('ribbon:chords');await click(sel('progression:choose'));await until(`Boolean(${q(inline+' [data-p-category]')})`,'doelkeuze voor passage in het lint');await snapshot('09-passage-doelen');
   const categories=await evaluate('Array.from(document.querySelectorAll(".progression-category-grid [data-p-category]")).map(n=>n.dataset.pCategory)');assert.equal(categories.length,8);
   for(const category of categories.filter(category=>category!=='cards')){
    await click(`${inline} [data-p-category="${category}"]`);
    await until(`Boolean(${q(inline)})&&!${q(inline+' .progression-calculating')}`,'voorstel in het lint berekend');
    assert.equal(await evaluate(`Boolean(${q(cards)})`),false);
    await snapshot('09-passage-'+category);
   }
   await click(`${inline} [data-p-category="cards"]`);
   await until(`Boolean(${q(cards+' [data-p-field="symbol:0:0"]')})&&!${q(inline)}`,'apart kaartvenster vanuit de doelkeuze');
   await snapshot('09-passage-cards');
   await close();
   await action('progression:cards');
   await until(`Boolean(${q(cards+' [data-p-field="symbol:0:0"]')})`,'geselecteerde maatkaart in een apart venster');
   await fill(`${cards} [data-p-field="symbol:0:0"]`,'Dm7','Enter');
   await until(`!${q(cards+' .progression-calculating')}&&!${q(cards+' [data-p-action="listen-proposal"]')}?.disabled`,'speelbaar gewijzigd voorstel');
   await click(`${cards} [data-p-action="compare"]`);
   await until(`Boolean(${q(cards+' [data-p-sheet] .paper')})`,'volledige voorbeeldmuziek');
   await snapshot('09-volledige-vergelijking');
   await click(`${cards} [data-p-action="listen-proposal"]`);
   await click(`${cards} [data-p-action="stop"]`);
   await click(`${cards} [data-p-action="apply"]`);
   await until(`!${q(cards)}`,'voorstel toegepast');
   const p=await project('09-passagetoepassing');
   assert.equal(active(p).chords.find(c=>c.beat===0).symbol,'Dm7');
   assert.deepEqual(active(p).chords.filter(c=>c.beat>=4).map(c=>[c.beat,c.symbol]),fixture.parts[0].chords.filter(c=>c.beat>=4).map(c=>[c.beat,c.symbol]));
   await action('undo');
   const undone=await project('09-passage-undo');
   assert.deepEqual(music(undone),music({score:fixture}));
  });
  await step('Beeld beheert de losmaakbare gereedschapsvensters en herstelt dezelfde werkruimte',async()=>{
   await openSeed();await action('ribbon:view');const initial=await evaluate(`${q('.workspace-body')}.hasAttribute('data-outline-open')`);await action('toggle-outline');assert.equal(await evaluate(`${q('.workspace-body')}.hasAttribute('data-outline-open')`),!initial);await action('toggle-outline');
   assert.equal(await evaluate(`Boolean(${q(sel('dock-open:compose'))})`),false,'Arrangement blijft in het lint.');
   for(const tool of ['chords','tempo','layout']){
    await action('dock-open:'+tool);
    const toolState=`guitarist.toolRequest({op:'state'}).then(rows=>rows.find(row=>row.key===${JSON.stringify(tool)}))`;
    const detached=await until(`${toolState}.then(row=>row?.detached?row:null)`,'echt los venster '+tool);
    const title={chords:'Gitaar',tempo:'Afspelen',layout:'Blad'}[tool];
    let child;const end=Date.now()+8000;
    do{child=BrowserWindow.getAllWindows().find(w=>w!==win&&w.getTitle().startsWith(title));if(child)break;await wait(50);}while(Date.now()<end);
    assert(child,'Echt '+title+'-venster bestaat.');
    await until(`Boolean(${q('.tool-ribbon')})`,'inhoud van echt '+title+'-venster',child);await snapshot('10-los-'+tool,child);
    if(detached.visible)await action('dock-hide:'+tool);
    const dockButton=q(`[data-action^="dock-place:${tool}:"]`);
    await until(`${toolState}.then(row=>row?.detached&&!row.visible)`,'los venster verborgen');
    await until(`Boolean(${dockButton}?.closest('.tool-window-row').querySelector('[data-icon="window-hidden"]'))`,'verborgen-icoon in Beeld');
    assert.equal(await evaluate(`Boolean(${q(sel('dock-hide:'+tool))})`),false);
   }
   await action('dock-show-all');await snapshot('10-beeld-vensters');await action('dock-all');await until('guitarist.toolRequest({op:"state"}).then(rows=>rows.every(r=>!r.detached))','alle losse vensters zijn werkelijk vastgezet');report.afterDockAllTab=await evaluate('document.querySelector(".ribbon-tab[aria-selected=true]")?.dataset.toolTab');assert.equal(report.afterDockAllTab,'view','Een bulkactie in Beeld behoudt de actieve linttab.');await action('dock-reset');await action('ribbon:view');const screen=await snapshot('10-beeld-hersteld');assert.equal(screen.bodyOverflow,false);
  });
  await step('Bestand maakt een leeg blad en opent werkelijk ChordPro; drie exportknoppen produceren bestanden',async()=>{
   await openSeed();await project('11-voor-leeg-blad');await action('ribbon:files');await action('new-score');await click('dialog[open] button[value="apply"]');await until(`!${q('dialog[open]')}&&Boolean(${q('#sheet .music-bar')})`,'nieuw muziekblad');const blank=await project('11-leeg-blad');assert.equal(active(blank).notes.length,0);assert.equal(blank.score.measures.length,4);
   const notation=path.join(output,'controls-import.cho');await fs.writeFile(notation,'{title: Controls tekstbron}\n{key: C}\n{time: 4/4}\nC | Am | F | G7 |\n');opening.push(notation);await action('ribbon:files');await action('open');await until(`${q('#notice')}?.textContent.includes('Muziek ingelezen')`,'echte tekstimport');const imported=await project('11-tekstimport');assert.deepEqual(active(imported).chords.map(c=>c.symbol),['C','Am','F','G7']);await action('inspector:export');await snapshot('11-exporteren');
   for(const[kind,extension]of[['pdf','pdf'],['xml','musicxml'],['midi','mid']]){const file=await save('export-'+kind,'11-controles.'+extension),bytes=await fs.readFile(file);if(kind==='pdf')assert.equal(bytes.subarray(0,5).toString(),'%PDF-');if(kind==='xml')assert.match(bytes.toString(),/<score-partwise/);if(kind==='midi')assert.equal(bytes.subarray(0,4).toString(),'MThd');}
  });
  if(process.argv.includes('--ux-compact-review')){
   win.setContentSize(1024,768);await checkpoint();
   for(const tab of ['files','compose','chords','tempo','layout','view']){
    await action('ribbon:'+tab);
    if(tab==='compose')await scoreViewport('compact-arrangement');
    await snapshot('12-compact-'+tab);
   }
   await action('mixer-toggle');await click('#practice-mixer [data-action^="mix-properties:"]');
   assert.equal(await evaluate(`(()=>{const button=${q('dialog.mixer-properties-modal [value="apply"]')},r=button.getBoundingClientRect();return r.bottom<=innerHeight&&button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));})()`),true,'Toepassen blijft zonder scrollen bereikbaar');
   await snapshot('12-compact-klank');await close();
  }
  const reviewPdf=process.argv.find(value=>value.startsWith('--ux-pdf='))?.slice(9);
  if(reviewPdf)await step('Bronpagina, herkenningsstatus en herkende muziek zijn zichtbaar in de werkruimte',async()=>{
   win.setContentSize(1366,768);await action('ribbon:files');opening.push(path.resolve(reviewPdf));await action('open');
   await until(`${q('dialog.scan-preview[open] button[value="scan"]')}?.disabled===false`,'getekende bronpagina');
   await snapshot('13-pdf-bekijken');await click('dialog.scan-preview[open] button[value="scan"]');
   const stage=await until(`Boolean(${q('#busy-strip')})?'review':Boolean(${q('#notice.show')}?.textContent.includes('Muziek ingelezen'))?'complete':null`,'herkenning actief of voltooid');
   if(stage==='review')await snapshot('13-pdf-herkenning');
   await until(`!${q('#busy-strip')}&&Boolean(${q('#sheet .paper')})&&${q('.workspace-title h1')}?.textContent!=='Controls tekstbron'`,'andere muziek op het blad',win,360000);
   await snapshot('13-pdf-herkende-muziek');
  });
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.requests,[]);assert.deepEqual(report.permissions,[]);report.status='passed';
 }catch(error){report.status='failed';report.failure=error.stack||String(error);report.lastScreen=await evaluate('document.body.innerText.slice(-14000)').catch(()=>null);}
 finally{
  await evaluate('guitarist.toolRequest({op:"reset"})').catch(()=>{});for(const[w,listener]of watched)if(!w.isDestroyed()){w.webContents.removeListener('console-message',listener);if(w.webContents.debugger.isAttached())w.webContents.debugger.detach();}app.removeListener('browser-window-created',created);session.webRequest.onBeforeRequest(null);session.setPermissionRequestHandler(null);dialog.showOpenDialog=original.open;dialog.showSaveDialog=original.save;globalThis.fetch=original.fetch;report.coverage=coverage();report.finished=new Date().toISOString();await record();console.log(report.status+' workspace-040-controls '+output);
 }
 return report;
}
module.exports={runWorkspace040Controls};
if(require.main===module&&!process.versions.electron){const child=spawn(require('electron'),[path.resolve(__dirname,'..'),'--self-test','--accept-workspace-040-controls',...process.argv.slice(2)],{stdio:'inherit',windowsHide:true});child.once('exit',code=>{process.exitCode=code??1;});}
