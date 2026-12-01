'use strict';
// A deliberately visible, short desktop proof. All files/windows/profile belong
// to this self-test process. No existing user window is selected or closed.
require('../desktop/log-stream-errors.cjs').installEpipeGuards([process.stdout,process.stderr]);
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),{BrowserWindow,screen}=require('electron');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const query=selector=>`document.querySelector(${JSON.stringify(selector)})`;
const action=key=>`[data-action=${JSON.stringify(key)}]`;

async function runVisibleDock025({win,app,dialog}){
  assert.ok(process.argv.includes('--self-test')&&process.argv.includes('--visible-tool-windows'),'De voorgrondproef vereist beide expliciete testvlaggen.');
  const configured=process.argv.find(value=>value.startsWith('--smoke-out='))?.slice(12);
  const output=configured?path.resolve(configured):await fs.mkdtemp(path.join(os.tmpdir(),'guitarist-visible-dock025-'));
  await fs.mkdir(output,{recursive:true});
  const report={status:'running',version:app.getVersion(),packaged:app.isPackaged,executable:process.execPath,profile:app.getPath('userData'),started:new Date().toISOString(),cases:[],windows:[],clicks:[],screenshots:[],errors:[],requests:[],permissions:[],limits:[
    'Deze eigen QA-vensters worden werkelijk zichtbaar op het bureaublad. Een bestaande gebruikersapp wordt niet geselecteerd of gesloten.',
    'Native isVisible/isFocused, offscreen-instelling en getBounds/getContentBounds vormen het voorgrondbewijs; DOMbreedte wordt daar apart mee vergeleken. Er wordt geen CDP-focusemulatie gebruikt.',
    'De afbeeldingen bevatten uitsluitend de eigen webinhoud. Er worden geen andere desktopvensters of schermen vastgelegd.',
    'Dit is een korte zichtbare proef voor één gereedschap; de brede, geïsoleerde compositieproef test de overige venstertoestanden en muziekbewerking.',
    'Vastzetten betekent terug in het lint. Het eigenschappenblok ligt boven de muziek, niet in een rechterzijpaneel; links/rechts/onderaan zijn geen beschikbare dockplaatsen.',
  ]};
  const record=()=>fs.writeFile(path.join(output,'visible-dock025-report.json'),JSON.stringify(report,null,2)+'\n');
  const bounded=(promise,label,timeout=7000)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error(label+' duurt te lang.')),timeout);Promise.resolve(promise).then(value=>{clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);reject(error);});});
  const evaluate=(code,target=win)=>bounded(target.webContents.executeJavaScript(code,true),'Reactie van het QA-venster');
  const originalOpen=dialog.showOpenDialog,originalFetch=globalThis.fetch,opening=[];
  const tracked=new Map();let child;
  const watch=target=>{const onConsole=event=>{if(event.level===3||event.level==='error')report.errors.push({window:target.id,message:event.message});};target.webContents.on('console-message',onConsole);tracked.set(target,onConsole);};
  const created=(_event,target)=>{target.webContents.setBackgroundThrottling(false);watch(target);};win.webContents.setBackgroundThrottling(false);watch(win);app.on('browser-window-created',created);
  dialog.showOpenDialog=async()=>{assert.equal(opening.length,1,'Alleen het eigen QA-muziekbestand mag worden geopend.');return {canceled:false,filePaths:[opening.shift()]};};
  globalThis.fetch=async url=>{report.requests.push(String(url));throw Error('Deze zichtbare lokale vensterproef gebruikt geen internet.');};
  win.webContents.session.webRequest.onBeforeRequest((details,callback)=>{if(/^(https?|wss?):/i.test(details.url)){report.requests.push(details.url);callback({cancel:true});}else callback({});});
  win.webContents.session.setPermissionRequestHandler((_contents,permission,callback)=>{report.permissions.push(permission);callback(false);});
  async function until(check,label,timeout=7000){const end=Date.now()+timeout;do{const value=await check();if(value)return value;await wait(50);}while(Date.now()<end);throw Error(label+' niet bereikt.');}
  const dom=(expression,label,target=win)=>until(()=>evaluate(expression,target),label);
  const checkpoint=target=>evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))',target);
  async function click(selector,target=win){
    assert.ok(!target.isDestroyed()&&target.isVisible(),'De eigen invoer wordt alleen naar een zichtbaar QA-venster gestuurd.');
    // Focus on the QA main window before its own input is legitimate. Detached
    // window activation is asserted BEFORE any click in that child can occur.
    target.focus();await until(()=>target.isFocused(),'Het QA-venster krijgt native invoerfocus');
    const point=await dom(`(()=>{const n=${query(selector)};if(!n||n.disabled)return null;n.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});const r=n.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);return r.width>0&&r.height>0&&n.contains(document.elementFromPoint(x,y))?{x,y}:null;})()`,selector+' bereikbaar',target);
    for(const type of ['mouseMove','mouseDown','mouseUp']){if(target.isDestroyed())break;target.webContents.sendInputEvent({type,...point,button:'left',clickCount:1});}
    report.clicks.push({window:target.id,selector});if(selector!=='#dock-self'&&!target.isDestroyed())await checkpoint(target);
  }
  async function snapshot(name,target=win){
    assert.ok(target.isVisible(),'Een vastgelegd QA-venster is werkelijk zichtbaar.');
    await checkpoint(target);const capture=await bounded(target.webContents.capturePage({stayAwake:true}),'Afbeelding van het QA-venster');assert.ok(!capture.isEmpty());
    await fs.writeFile(path.join(output,name),capture.toPNG());
    report.screenshots.push({name,window:target.id,width:capture.getSize().width,height:capture.getSize().height});
  }
  async function nativeState(label,target){
    const row={label,id:target.id,title:target.getTitle(),visible:target.isVisible(),focused:target.isFocused(),minimized:target.isMinimized(),bounds:target.getBounds(),contentBounds:target.getContentBounds(),offscreen:target.webContents.getLastWebPreferences().offscreen===true,
      dom:await evaluate('({innerWidth,innerHeight,contentWidth:document.querySelector("#tool-content")?.clientWidth??null,contentHeight:document.querySelector("#tool-content")?.clientHeight??null})',target)};
    report.windows.push(row);return row;
  }
  async function assertRibbonProperties(){
    const layout=await evaluate(`(()=>{const panel=${query('#tool-panel')},tools=${query('.workspace-tools')},music=${query('#music-sheet')},p=panel?.getBoundingClientRect(),t=tools?.getBoundingClientRect(),m=music?.getBoundingClientRect();return {insideRibbon:Boolean(panel?.closest('.workspace-tools')),panel:p?{top:p.top,bottom:p.bottom,left:p.left,right:p.right}:null,ribbon:t?{top:t.top,bottom:t.bottom,left:t.left,right:t.right}:null,music:m?{top:m.top,left:m.left,right:m.right}:null,dockActions:[...document.querySelectorAll('[data-action^="dock-place:"]')].map(node=>node.dataset.action)};})()`);
    assert.ok(layout.insideRibbon,'Alle eigenschappen horen bij het lint.');assert.ok(layout.panel&&layout.ribbon&&layout.music);
    assert.ok(layout.panel.top>=layout.ribbon.top-2&&layout.panel.bottom<=layout.music.top+2,'Het eigenschappenblok staat boven de muziek en niet ernaast.');
    assert.ok(layout.dockActions.every(value=>value.endsWith(':ribbon')),'Geen links/rechts/onderaan-dockplaatsen aanbieden.');return layout;
  }
  async function step(name,work){report.activeStep=name;await record();try{const evidence=await work();report.cases.push({name,status:'passed',...(evidence?{evidence}:{})});await record();}catch(error){report.cases.push({name,status:'failed',error:error.stack});throw error;}}
  await record();
  try{
    await step('Een afzonderlijk QA-hoofdvenster is werkelijk zichtbaar en opent alleen zijn eigen muziek',async()=>{
      assert.notEqual(win.webContents.getLastWebPreferences().offscreen,true);
      // Making this one QA main window visible is test setup, not evidence for
      // ordinary application auto-show. Child show/focus remains product-owned.
      win.show();win.focus();await until(()=>win.isVisible(),'Het QA-hoofdvenster is zichtbaar');
      await dom(`Boolean(${query(action('open-project'))})`,'De lokale startpagina is geladen');
      const runtime=app.isPackaged?require('./feedback-024-runtime.cjs'):await import(pathToFileURL(path.resolve(__dirname,'../src/project.mjs')).href);
      const fixture={title:'Zichtbare vensterproef · eigen QA-muziek',key:'C',tempo:90,measures:[0,4].map(start=>({start,length:4,numerator:4,denominator:4})),parts:[{id:'g',name:'Gitaar',instrument:'guitar',notes:[{beat:0,duration:1,midi:64},{beat:1,duration:1,midi:67},{beat:4,duration:2,midi:69}],chords:[]}]};
      const file=path.join(output,'eigen-qa-muziek.guitarist');await fs.writeFile(file,runtime.projectBytes(fixture,'g',{mode:'original',notation:'both'},{}));opening.push(file);
      await click(action('open-project'));await dom(`Boolean(${query('#workspace')})&&${query('.workspace-title h1')}?.textContent===${JSON.stringify(fixture.title)}`,'Het eigen QA-muziekstuk is geopend');assert.equal(opening.length,0);
      await click(action('ribbon:compose'));report.ribbon=await assertRibbonProperties();await snapshot('01-zichtbare-hoofdwerkruimte.png');await wait(1600);return await nativeState('hoofdwerkruimte met eigenschappen in het lint',win);
    });
    let childId,initial;
    await step('Componeren wordt een zichtbaar native venster en krijgt zelf de voorgrondfocus',async()=>{
      await click(action('dock-open:compose'));
      child=await until(()=>BrowserWindow.getAllWindows().find(target=>target!==win&&!target.isDestroyed()&&target.webContents.getURL().endsWith('#compose')),'Het Componeren-venster bestaat');childId=child.id;
      await until(()=>child.isVisible()&&child.isFocused(),'Het losse venster is zichtbaar en heeft native focus');assert.notEqual(child.webContents.getLastWebPreferences().offscreen,true);
      await dom(`${query('#tool-title')}?.textContent==='Componeren'&&Boolean(${query('#tool-content [data-action]')})`,'De gereedschappen zijn geladen',child);
      initial=await nativeState('losgemaakt met native focus',child);await snapshot('02-componeren-zichtbaar-en-gefocust.png',child);await wait(1600);return initial;
    });
    await step('Verplaatsen en vergroten verandert echte vensterafmetingen en de inhoudsbreedte',async()=>{
      const work=screen.getDisplayMatching(child.getBounds()).workArea;
      const width=Math.max(370,Math.min(work.width-60,initial.bounds.width+130)),height=Math.max(350,Math.min(work.height-100,Math.max(520,initial.bounds.height-100)));
      const requested={x:work.x+Math.min(180,Math.max(0,work.width-width)),y:work.y+Math.min(90,Math.max(0,work.height-height)),width,height};child.setBounds(requested);
      await until(()=>{const actual=child.getBounds();return ['x','y','width','height'].every(key=>Math.abs(actual[key]-requested[key])<=2);},'De native venstergrenzen volgen de gewenste plek en omvang');
      await dom(`Math.abs(innerWidth-${child.getContentBounds().width})<=2&&innerWidth!==${initial.dom.innerWidth}`,'De echte inhoudsbreedte is mee veranderd',child);
      const resized=await nativeState('verplaatst en vergroot',child);assert.ok(resized.dom.contentWidth>300&&resized.dom.contentWidth<=resized.dom.innerWidth);assert.ok(Math.abs((resized.dom.innerWidth-initial.dom.innerWidth)-(resized.contentBounds.width-initial.contentBounds.width))<=2);
      await snapshot('03-verplaatst-en-vergroot.png',child);await wait(1600);return {requested,actual:resized};
    });
    await step('Het native sluitkruis verbergt de gereedschappen; Beeld haalt hetzelfde venster naar voren',async()=>{
      child.close();await until(()=>!child.isDestroyed()&&!child.isVisible(),'Sluiten verbergt het eigen gereedschapsvenster');assert.equal(child.id,childId);assert.equal(win.isVisible(),true);
      await click(action('ribbon:view'));await dom(`${query('.tool-window-row')}?.textContent.includes('verborgen')`,'Beeld toont de verborgen toestand');await assertRibbonProperties();await snapshot('04-beeld-toont-verborgen-venster.png');await wait(1000);
      const count=BrowserWindow.getAllWindows().length;await click(action('dock-open:compose'));await until(()=>child.isVisible()&&child.isFocused(),'Beeld toont en focust het bestaande venster');assert.equal(child.id,childId);assert.equal(BrowserWindow.getAllWindows().length,count);
      const restored=await nativeState('via Beeld hersteld, zelfde venster',child);await snapshot('05-via-beeld-weer-naar-voren.png',child);await wait(1600);return {sameWindowId:childId,windowCount:count,restored};
    });
    await step('Terugzetten in het lint sluit het losse venster en laat de hoofdwerkruimte zichtbaar',async()=>{
      await click('#dock-self',child);await until(()=>child.isDestroyed(),'Het vastgezette childvenster is vernietigd');assert.equal(win.isVisible(),true);assert.equal(win.isDestroyed(),false);
      await click(action('ribbon:compose'));await dom(`!${query('.detached-ribbon-notice')}&&Boolean(${query('.ribbon-action-groups [data-action]')})`,'De compositiegereedschappen staan weer in de hoofdwerkruimte');
      await assertRibbonProperties();await snapshot('06-weer-vastgezet.png');await wait(1000);return await nativeState('weer in het lint van de zichtbare hoofdwerkruimte',win);
    });
    assert.equal(report.errors.length,0);assert.equal(report.requests.length,0);assert.equal(report.permissions.length,0);
    report.status='passed';report.finished=new Date().toISOString();await record();return 0;
  }catch(error){report.status='failed';report.failure=error.stack;report.failureNative=BrowserWindow.getAllWindows().filter(target=>!target.isDestroyed()).map(target=>({id:target.id,title:target.getTitle(),visible:target.isVisible(),focused:target.isFocused(),minimized:target.isMinimized(),bounds:target.getBounds(),offscreen:target.webContents.getLastWebPreferences().offscreen===true}));report.finished=new Date().toISOString();await record();return 1;}
  finally{
    dialog.showOpenDialog=originalOpen;globalThis.fetch=originalFetch;app.removeListener('browser-window-created',created);
    for(const [target,listener]of tracked)if(!target.isDestroyed()&&!target.webContents.isDestroyed())target.webContents.removeListener('console-message',listener);
  }
}
module.exports={runVisibleDock025};
