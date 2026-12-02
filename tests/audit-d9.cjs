'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {setTimeout: delay} = require('node:timers/promises');

const probeTitle='Proef · Akkoorden, toetsen en zoom';
const guitar={id:'guitar',name:'Gitaar',instrument:'guitar',tuning:[40,45,50,55,59,64]};
const trumpet={id:'trumpet',name:'Trompet',instrument:'other',program:56};
function fixture(){
  const measures=Array.from({length:24},(_,index)=>({start:index*4,length:4,numerator:4,denominator:4,label:String(index+1)}));
  const notes=[{midi:58,beat:0,duration:1,string:3,fret:3,spelling:{step:'B',alter:-1,octave:3},accidental:'flat'},
    ...measures.slice(1).map(({start})=>({midi:60,beat:start,duration:1,string:2,fret:1}))];
  const chords=['Bb','F','Gm','Eb','C7'].map((symbol,index)=>({symbol,beat:index*4}));
  return {kind:'guitarist-companion',version:1,partId:'guitar',settings:{notation:'both'},practice:{},
    score:{title:probeTitle,key:'Bb',mode:'major',tempo:96,measures,parts:[{...guitar,notes,chords},{...trumpet,notes:[],chords:[]}]}};
}

function controls(win,output){
  const wc=win.webContents;
  const read=source=>wc.executeJavaScript(source,true);
  const get=selector=>'document.querySelector('+JSON.stringify(selector)+')';
  const actions=id=>'[data-action='+JSON.stringify(id)+']';
  const frame=()=>read('document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))');
  async function until(source,description){
    for(let i=0;i<130;i++){
      const current=await read(source);
      if(current)return current;
      await delay(55);
    }
    throw Error(description+' · '+await read('document.querySelector("#notice")?.textContent||""'));
  }
  async function click(selector){
    await until(`Boolean(${get(selector)}?.getClientRects().length)`,selector);
    await read(`(()=>{const node=${get(selector)};if(node.click)node.click();else node.dispatchEvent(new MouseEvent('click',{bubbles:true}));})()`);await frame();
  }
  async function key(key,code=key,modifiers=0){
    const windowsVirtualKeyCode=key==='Escape'?27:key==='Enter'?13:key.length===1?key.toUpperCase().charCodeAt(0):undefined;
    for(const type of ['rawKeyDown','keyUp'])await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type,key,code,modifiers,windowsVirtualKeyCode});
    await frame();
  }
  async function screenshot(name){
    await frame();
    await fs.writeFile(path.join(output,name+'.png'),(await wc.capturePage()).toPNG());
  }
  return {wc,read,get,actions,frame,until,click,key,screenshot};
}

async function zoomTest(c,viewSelector,measureSelector){
  const {wc,read,get,frame}=c;
  const view=get(viewSelector),measure=get(measureSelector);
  await read(`${measure}.scrollIntoView({block:'center',inline:'center'})`);await frame();
  const point=await read(`(()=>{const a=${measure}.getBoundingClientRect(),b=${view}.getBoundingClientRect();
    return {x:a.left+a.width*.55,y:Math.max(b.top+5,Math.min(b.bottom-5,a.top+a.height*.5)),fx:.55,
      fy:(Math.max(b.top+5,Math.min(b.bottom-5,a.top+a.height*.5))-a.top)/a.height};})()`);
  const wheel=async(deltaY,modifiers=2)=>{
    await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseWheel',x:point.x,y:point.y,deltaY,deltaX:0,modifiers});
    await frame();
  };
  const level=()=>read(`document.querySelector('#zoom').value`);
  const distance=()=>read(`(()=>{const a=${measure}.getBoundingClientRect();return Math.max(Math.abs(a.left+a.width*${point.fx}-${point.x}),Math.abs(a.top+a.height*${point.fy}-${point.y}));})()`);
  const initial=await level();
  await wheel(-100);const zoomIn=await level(),driftIn=await distance();
  await wheel(100);const zoomOut=await level(),driftOut=await distance();
  assert.notEqual(zoomIn,initial);
  assert.ok(Number(zoomOut)<Number(zoomIn),JSON.stringify({zoomIn,zoomOut}));
  assert.ok(Math.max(driftIn,driftOut)<=4,JSON.stringify({driftIn,driftOut,point}));
  const beforeScroll=await read(`${view}.scrollTop`);
  await wheel(85,0);
  assert.equal(await level(),zoomOut);
  assert.notEqual(await read(`${view}.scrollTop`),beforeScroll);
  return {initial,zoomIn,zoomOut,driftIn,driftOut};
}

async function checkGenreAndKeyboard(c){
  const {click,actions,until,read,key,screenshot}=c;
  await click('.d5-project-genre button');
  await click('[data-project-genre="rock"]');
  assert.equal(await read('document.documentElement.dataset.genre'),'rock');
  assert.equal(await read("document.querySelector('.d5-project-genre [data-icon]').dataset.genre"),'rock');
  await click('dialog[open] [value="cancel"]');
  const staff = '#sheet [data-entry-kind="staff"][data-entry-note-id]';
  await click(staff);
  await key('v','KeyV');
  await until(`document.querySelector('[data-action="composition-tool:vibrato"]')?.getAttribute('aria-pressed')==='true'`,'V past vibrato toe');
  await key('x','KeyX');
  await until(`document.querySelector('#sheet').textContent.includes('P.M.')`,'X brengt palm mute aan');
  await key('k','KeyK',2);
  await until(`document.querySelector('[data-c-global-query]')?.matches(':focus')`,'Ctrl+K opent het zoekveld');
  await c.wc.debugger.sendCommand('Input.insertText',{text:'r'});
  const query=await read(`document.querySelector('[data-c-global-query]').value`);
  assert.ok(query.endsWith('r'));
  await key('Escape');
  await until(`!document.querySelector('dialog[open]')`,'Opdrachtenvenster sluit');
  await click(staff);
  const before=await read(`document.querySelectorAll(${JSON.stringify(staff)}).length`);
  await key('r','KeyR');
  await until(`document.querySelectorAll(${JSON.stringify(staff)}).length<${before}`,'R vervangt een noot door een rust');
  await key('z','KeyZ',2);
  await until(`document.querySelectorAll(${JSON.stringify(staff)}).length===${before}`,'Ongedaan maken herstelt de noot');
  const tab='#sheet [data-entry-kind="tab"]:not([data-entry-note-id])[data-entry-string="1"]';
  await click(tab);
  await key('5','Digit5');
  await until(`[...document.querySelectorAll('#sheet .engraving.tab text')].some(node=>node.textContent==='5')`,'Toets 5 zet fret 5 op de gekozen snaar');
  await screenshot('rock-en-sneltoetsen');
  return {genre:'rock',textEntry:query,vibrato:true,palmMute:true,restUndo:true,tabFret:5,palette:true};
}

async function checkChordPanel(c){
  const {read,click,actions,screenshot}=c;
  await click(actions('station:chords'));
  const metrics=()=>read(`(() => {
    const pane = document.querySelector('#tool-panel'),shown = node => {const r=node.getBoundingClientRect();return r.width>0&&r.height>0&&r.top<innerHeight&&r.bottom>0};
    const buttons=[...pane.querySelectorAll('button')].filter(shown);
    return {buttons:buttons.length,textOrAccent:buttons.filter(node=>node.textContent.trim()||node.matches('.primary,.d5-chord-primary')).length,
      borderedSections:[...document.querySelectorAll('#d5-workspace-content section,#tool-panel section')].filter(node=>shown(node)&&parseFloat(getComputedStyle(node).borderTopWidth)>0).length,
      current:pane.querySelector('[aria-current="step"]')?.textContent.trim()};
  })()`);
  const result=await metrics();
  assert.equal(await read(`[...document.querySelectorAll('.d5-chord-cell strong')].some(node=>node.textContent==='A#')`),true,'Rock toont Bes als A# in het akkoordenschema.');
  assert.ok(result.textOrAccent<=7,JSON.stringify(result));
  await screenshot('akkoorden-nameting');
  await click(actions('d5-chord:calm'));
  assert.equal(await read(`document.querySelector(${JSON.stringify(actions('d5-chord:calm'))}).getAttribute('aria-pressed')`),'true');
  await click(actions('d5-chord:calm'));
  return result;
}

async function checkGallery(c){
  const {key,click,read,until,screenshot}=c;
  await click('#sheet [data-entry-kind="staff"][data-entry-note-id]');
  await key('G','KeyG',10);
  await until(`Boolean(document.querySelector('[data-p-grip-position]'))`,'Ctrl+Shift+G opent het greepvenster voor de hele partij');
  await click('[data-p-action="arrangement-grip:0:0"]');
  await until(`document.activeElement?.dataset.pAction?.startsWith('arrangement-grip:1:')`,'De volgende greep krijgt focus');
  assert.equal(await read(`document.querySelector('[data-p-action="gallery:group:0"]').dataset.pGripState`),'chosen');
  await screenshot('grepen-volgend-akkoord');
  const before=await read(`document.querySelectorAll('#sheet [data-entry-kind="staff"][data-entry-note-id]').length`);
  await read(`(()=>{const el=document.querySelector('[name="gripApplyMode"]');el.value='diagrams';el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await c.frame();
  await key('Enter','Enter',2);
  assert.equal(await read(`Boolean(document.querySelector('[data-p-grip-position]'))`),true,'Het keuzeveld behoudt de toetsen.');
  await read(`document.querySelector('[data-p-action="arrangement-grips-apply"]').focus()`);
  await key('Enter','Enter',2);
  await until(`!document.querySelector('[data-p-grip-position]')`,'Ctrl+Enter past grepen toe');
  assert.equal(await read(`document.querySelectorAll('#sheet [data-entry-kind="staff"][data-entry-note-id]').length`),before);
  return {advance:true,focusedGrip:true,diagramOnly:true};
}

async function runAuditD9({win,app,dialog,output}){
  const c=controls(win,output);
  const {wc,read,actions,click,until}=c;
  const report={version:app.getVersion(),packaged:app.isPackaged,visible:win.isVisible(),cases:{}};
  const saved=dialog.showOpenDialog;
  try{
    wc.debugger.attach('1.3');
    await wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    await until('Boolean(document.querySelector("#workspace"))','Werkruimte opent');
    if(process.argv.includes('--visible-tool-windows')){
      for(let i=0;i<30&&!win.isVisible();i++)await delay(60);
      report.visible=win.isVisible();
      assert.equal(report.visible,true,'De proef gebruikt een zichtbaar Windows-venster.');
    }
    const project=path.join(output,'proef.guitarist');
    await fs.writeFile(project,JSON.stringify(fixture()));
    dialog.showOpenDialog=async()=>({canceled:false,filePaths:[project]});
    await c.key('o','KeyO',2);
    await until(`document.querySelector(".workspace-title h1")?.textContent===${JSON.stringify(probeTitle)}`,'Proefproject geopend');
    await click(actions('station:write'));
    report.cases.zoom=await zoomTest(c,'#paper-view','#sheet [data-measure="12"]');
    await c.key('0','Digit0',2);
    assert.equal(await read('document.querySelector("#zoom").value'),'fit');
    await click(actions('ensemble-view'));
    await read(`[...document.querySelectorAll('.ensemble-system')].find(row=>Number(row.dataset.ensembleFirst)<=12&&Number(row.dataset.ensembleLast)>=12).scrollIntoView({block:'center'})`);
    const measure='#ensemble-view .ensemble-track [data-measure="12"]';
    await until(`Boolean(document.querySelector(${JSON.stringify(measure)}))`,'Ensemble toont maat 12');
    report.cases.ensembleZoom=await zoomTest(c,'#ensemble-view',measure);
    const customZoom=await read('document.querySelector("#zoom").value');
    await click(actions('part-switch:trumpet'));
    assert.equal(await read('document.querySelector("#zoom").value'),customZoom);
    await click(actions('part-switch:guitar'));
    await c.key('0','Digit0',2);
    report.cases.keys=await checkGenreAndKeyboard(c);
    report.cases.chords=await checkChordPanel(c);
    report.cases.gallery=await checkGallery(c);
    report.status='passed';
  }catch(error){
    report.status='failed';report.error=error.stack;
    await c.screenshot('fout').catch(()=>{});
    throw error;
  }finally{
    dialog.showOpenDialog=saved;
    if(wc.debugger.isAttached())wc.debugger.detach();
    await fs.writeFile(path.join(output,'audit-d9.json'),JSON.stringify(report,null,2));
  }
}

module.exports={runAuditD9,controls,fixture,probeTitle};
