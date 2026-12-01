'use strict';
require('../desktop/log-stream-errors.cjs').installEpipeGuards([process.stdout,process.stderr]);
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),{createHash}=require('node:crypto');
const {BrowserWindow}=require('electron');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),hash=bytes=>createHash('sha256').update(bytes).digest('hex'),query=selector=>`document.querySelector(${JSON.stringify(selector)})`;

async function runInstrument025({win,app,dialog}){
  const configured=process.argv.find(value=>value.startsWith('--smoke-out='))?.slice(12),output=configured?path.resolve(configured):await fs.mkdtemp(path.join(os.tmpdir(),'guitarist-instrument025-'));
  await fs.mkdir(output,{recursive:true});
  const report={status:'running',version:app.getVersion(),packaged:app.isPackaged,executable:process.execPath,profile:app.getPath('userData'),started:new Date().toISOString(),cases:[],exports:[],screenshots:[],errors:[],requests:[],permissions:[],limits:[
    'Werkelijke muis- en toetsbediening en de meegeleverde SF3/AudioWorklet; de einduitgang wordt alleen voor deze test gedempt.',
    'Gemeten niet-stil audiosignaal en exacte bank/program-snapshots zijn geen subjectieve beoordeling van instrumentklank.',
    'Geen microfoon, externe website of bediening van de geopende gebruikerssessie.',
  ]};
  const record=()=>fs.writeFile(path.join(output,'instrument025-report.json'),JSON.stringify(report,null,2)+'\n'),evaluate=(code,target=win)=>target.webContents.executeJavaScript(code,true);
  const originalOpen=dialog.showOpenDialog,originalSave=dialog.showSaveDialog,opening=[],saving=[],children=[];
  dialog.showOpenDialog=async()=>{assert.ok(opening.length);return {canceled:false,filePaths:[opening.shift()]};};
  dialog.showSaveDialog=async()=>{assert.ok(saving.length);return {canceled:false,filePath:saving.shift()};};
  const consoleListener=event=>{if(event.level==='error'||event.level===3)report.errors.push(event.message);};win.webContents.on('console-message',consoleListener);
  win.webContents.session.webRequest.onBeforeRequest((details,callback)=>{const external=/^(https?|wss?):/.test(details.url);if(external)report.requests.push(details.url);callback({cancel:external});});
  win.webContents.session.setPermissionRequestHandler((_contents,permission,callback)=>{report.permissions.push(permission);callback(false);});
  const checkpoint=(target=win)=>evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))',target);
  async function until(expression,label,timeout=25000,target=win){const end=Date.now()+timeout;do{const value=await evaluate(expression,target);if(value)return value;await wait(50);}while(Date.now()<end);throw Error(`${label} niet bereikt: ${await evaluate(`${query('#notice')}?.textContent||${query('#tool-status')}?.textContent||''`,target)}`);}
  async function click(selector,target=win){const point=await until(`(()=>{const n=${query(selector)};if(!n||n.disabled)return null;n.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});const r=n.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);return r.width&&r.height&&n.contains(document.elementFromPoint(x,y))?{x,y}:null;})()`,selector+' bereikbaar',25000,target);for(const type of['mousePressed','mouseReleased'])await target.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type,...point,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1});try{if(!target.isDestroyed())await checkpoint(target);}catch(error){if(!target.isDestroyed())throw error;}}
  const action=(name,target=win)=>click(`[data-action=${JSON.stringify(name)}]`,target);
  async function key(value,modifiers=0,target=win){const code=value.length===1?'Key'+value.toUpperCase():value,vk={Enter:13,Home:36,ArrowDown:40,Escape:27,Tab:9}[value]??value.toUpperCase().charCodeAt(0);for(const type of[value==='Enter'?'keyDown':'rawKeyDown','keyUp'])await target.webContents.debugger.sendCommand('Input.dispatchKeyEvent',{type,key:value,code,windowsVirtualKeyCode:vk,modifiers,...(type==='keyDown'&&value==='Enter'?{text:'\r',unmodifiedText:'\r'}:{})});await checkpoint(target);}
  async function search(text,target=win){const selector='#practice-form [name="instrumentSearch"]';await click(selector,target);await key('a',2,target);await target.webContents.debugger.sendCommand('Input.insertText',{text});await checkpoint(target);}
  async function choosePreset(id,target=win){
    const selector='#practice-form [name="instrumentPreset"]';
    const state=await evaluate(`(()=>{const n=${query(selector)};return {value:n.value,target:Array.from(n.options).findIndex(o=>o.value===${JSON.stringify(id)}),offered:Array.from(n.options).filter(o=>!o.hidden&&!o.disabled).map(o=>o.value)};})()`,target);
    assert.ok(state.target>=0&&state.offered.includes(id),`${id} beschikbaar`);
    await click(selector,target);await key('Home',0,target);
    // Native selectors skip hidden options, so walk the actual offered subset.
    const selected=state.offered.indexOf(id);for(let i=0;i<selected;i++)await key('ArrowDown',0,target);await key('Enter',0,target);
    await until(`${query(selector)}?.value===${JSON.stringify(id)}`,'Native instrumentkeuze',25000,target);
  }
  async function openProject(filename,title){if(await evaluate(`Boolean(${query('#workspace')})`))await action('view:music');opening.push(filename);await action('open-project');if(await evaluate(`Boolean(${query('.modal[open] button[value="open"]')})`))await click('.modal[open] button[value="open"]');await until(`${query('#workspace .workspace-title h1')}?.textContent===${JSON.stringify(title)}`,'Muziekstuk geopend');await action('ribbon:practice');await until(`Boolean(${query('#practice-form [name="instrumentPreset"]')})`,'Oefenen met bibliotheek');}
  async function save(name){const file=path.join(output,name);saving.push(file);await action('save-project');await until(`${query('#notice')}?.textContent.includes(${JSON.stringify(name)})`,'Opgeslagen');const bytes=await fs.readFile(file),project=JSON.parse(bytes.toString('utf8'));report.exports.push({name,bytes:bytes.length,sha256:hash(bytes)});return {file,project};}
  async function screenshot(name,target=win){await checkpoint(target);const image=await target.webContents.capturePage({stayHidden:true,stayAwake:true}),bytes=image.toPNG();await fs.writeFile(path.join(output,name),bytes);report.screenshots.push({name,sha256:hash(bytes),...image.getSize()});}
  async function step(name,fn){const item={name,status:'running'};report.cases.push(item);await record();try{await fn(item);item.status='passed';}catch(error){item.status='failed';item.error=error.stack||error.message;throw error;}finally{await record();}}
  const fixture={title:'Klankkeuze bij oefenen',key:'C',mode:'major',tempo:240,tempoMap:[{beat:0,bpm:240}],measures:[0,4].map((start,index)=>({start,length:4,numerator:4,denominator:4,label:String(index+1)})),parts:[{id:'g',name:'Gitaar',instrument:'guitar',tuning:[40,45,50,55,59,64],notes:Array.from({length:8},(_,index)=>({beat:index,duration:.75,midi:[60,64,67,72][index%4],voice:'1'})),chords:[]}],warnings:[]};
  const settings={mode:'original',notation:'both',maxFret:24,tempo:240},seed={kind:'guitarist-companion',version:1,score:fixture,partId:'g',settings,practice:{firstMeasure:1,lastMeasure:2,bpm:240,followTempo:true,loops:1,instrumentProgram:24,mode:'score',click:false,backing:true}};
  const sourceFile=path.join(output,'instrument025-bron.guitarist');await fs.writeFile(sourceFile,JSON.stringify(seed));
  let baselineSettings;
  try{
    await record();win.setContentSize(1450,980);win.webContents.setBackgroundThrottling(false);win.webContents.debugger.attach('1.3');await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    await until(`Boolean(${query('[data-action="open-project"]')})`,'Startscherm');
    await evaluate(`(()=>{
      const NativeAudio=window.AudioContext,NativeWorklet=window.AudioWorkletNode;window.instrument025={runs:[],nodes:[],messages:[],micRequests:0};
      const qa=window.instrument025;
      window.AudioContext=class extends NativeAudio{
        constructor(options){super(options);this.evidence={sampleRate:this.sampleRate,energy:0,samples:0,peak:0,closed:false,outputs:0,startedAt:performance.now()};Object.defineProperty(this.evidence,'state',{get:()=>this.state,enumerable:true});qa.runs.push(this.evidence);}
        createGain(){const gain=super.createGain(),context=this,connect=gain.connect.bind(gain);gain.connect=function(destination,...args){if(destination!==context.destination)return connect(destination,...args);const analyser=context.createAnalyser();analyser.fftSize=2048;const mute=NativeAudio.prototype.createGain.call(context);mute.gain.value=0;connect(analyser);analyser.connect(mute);mute.connect(destination);context.evidence.outputs++;const data=new Float32Array(analyser.fftSize),timer=setInterval(()=>{if(context.state==='closed'){clearInterval(timer);context.evidence.closed=true;return;}analyser.getFloatTimeDomainData(data);for(const value of data){if(!Number.isFinite(value))context.evidence.nonFinite=true;context.evidence.energy+=value*value;context.evidence.peak=Math.max(context.evidence.peak,Math.abs(value));context.evidence.samples++;}},10);return destination;};return gain;}
      };
      window.AudioWorkletNode=class extends NativeWorklet{
        constructor(...args){super(...args);qa.nodes.push(this);const nativePost=this.port.postMessage.bind(this.port);this.port.postMessage=(message,transfer)=>{if(message?.type==='midiMessage')qa.messages.push({at:performance.now(),node:qa.nodes.indexOf(this),data:Array.from(message.data.messageData),options:message.data.options});return nativePost(message,transfer||[]);};}
      };
      window.instrument025Snapshot=()=>new Promise((resolve,reject)=>{const node=qa.nodes.at(-1);if(!node){reject(Error('Geen echte instrument-worklet'));return;}const timer=setTimeout(()=>{node.port.removeEventListener('message',listener);reject(Error('Snapshot niet ontvangen'));},5000);const listener=event=>{for(const message of Array.isArray(event.data)?event.data:[event.data])if(message?.type==='isFullyInitialized'&&message.data?.type==='synthesizerSnapshot'){clearTimeout(timer);node.port.removeEventListener('message',listener);resolve(message.data.data.midiChannels.map(channel=>channel.patch));}};node.port.addEventListener('message',listener);node.port.postMessage({type:'requestSynthesizerSnapshot',channelNumber:-1,data:null});});
      if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{qa.micRequests++;return Promise.reject(Error('Deze proef gebruikt geen microfoon.'));};return true;
    })()`);
    await step('Oefenen toont de volledige lokale instrumentenbibliotheek direct onder het lint',async item=>{
      await openProject(sourceFile,fixture.title);
      item.catalog=await evaluate(`(()=>{const select=${query('#practice-form [name="instrumentPreset"]')},box=select.getBoundingClientRect(),panel=${query('#tool-panel')},tools=${query('.workspace-tools')};return {count:select.options.length,value:select.value,labels:Array.from(select.options).map(o=>o.textContent),box:{top:box.top,bottom:box.bottom},underRibbon:tools.contains(panel),firstFields:Array.from(${query('#practice-form')}.querySelectorAll('[name]')).slice(0,2).map(n=>n.name)};})()`);
      assert.equal(item.catalog.count,311);assert.equal(item.catalog.value,'0:0:24:0');assert.equal(item.catalog.underRibbon,true);assert.deepEqual(item.catalog.firstFields,['instrumentSearch','instrumentPreset']);assert.ok(item.catalog.box.top>=0&&item.catalog.box.bottom<=980);assert.ok(item.catalog.labels.some(label=>/Altsaxofoon/.test(label)));assert.ok(item.catalog.labels.some(label=>/Xylofoon/.test(label)));baselineSettings=(await save('instrument025-basis.guitarist')).project.settings;await screenshot('01-oefenen-instrumentenbibliotheek.png');
    });
    for(const preset of[{name:'altsaxofoon',search:'altsax',id:'0:0:65:0',program:65},{name:'xylofoon',search:'xylofoon',id:'0:0:13:0',program:13}])await step(`${preset.name}: zoeken, kiezen, bewaren, heropenen en echte SF3-noten afspelen`,async item=>{
      await search(preset.search);await choosePreset(preset.id);const saved=await save('instrument025-'+preset.name+'.guitarist');assert.deepEqual(saved.project.score,fixture);assert.deepEqual(saved.project.settings,baselineSettings);assert.equal(saved.project.practice.instrumentPreset,preset.id);assert.equal(saved.project.practice.instrumentProgram,preset.program);
      await openProject(saved.file,fixture.title);assert.equal(await evaluate(`${query('#practice-form [name="instrumentPreset"]')}.value`),preset.id);
      const before=await evaluate('instrument025.runs.length');await click('#practice-run');await until(`instrument025.runs.length>${before}&&instrument025.messages.some(row=>row.node===instrument025.nodes.length-1&&row.data[0]===192&&row.data[1]===${preset.program})`,'Echte SF3 bank/program aangestuurd');
      const patches=await evaluate('instrument025Snapshot()');assert.deepEqual([patches[0].bankMSB,patches[0].bankLSB,patches[0].program,patches[0].isDrum],[0,0,preset.program,false]);
      await until('instrument025.runs.at(-1).energy>0.000001','Werkelijk gesampled audiosignaal');item.patch=patches[0];await until(`!${query('#practice-run')}.disabled&&instrument025.runs.at(-1).closed`,'Afspelen voltooid');item.audio=await evaluate('(()=>{const r=instrument025.runs.at(-1);return {...r,rms:Math.sqrt(r.energy/Math.max(1,r.samples))};})()');assert.ok(item.audio.rms>1e-6&&item.audio.peak>1e-5);assert.equal(item.audio.nonFinite,undefined);assert.equal(item.audio.outputs,1);await screenshot('02-'+preset.name+'-afgespeeld.png');
    });
    await step('Een andere instrumentklank tijdens afspelen gebruikt dezelfde afspeelklok en laat de muziek ongewijzigd',async item=>{
      await search('altsax');await choosePreset('0:0:65:0');await click('#practice-run');await until('instrument025.messages.some(row=>row.node===instrument025.nodes.length-1&&row.data[0]===192&&row.data[1]===65)','Saxofoon begonnen');
      const before=await evaluate('({contexts:instrument025.runs.length,node:instrument025.nodes.length-1,time:performance.now(),noteCount:instrument025.messages.length})');
      await search('xylofoon');await choosePreset('0:0:13:0');await until('instrument025.messages.some(row=>row.node===instrument025.nodes.length-1&&row.data[0]===192&&row.data[1]===13)','Live instrumentwissel');
      const patches=await evaluate('instrument025Snapshot()');assert.equal(patches[0].program,13);assert.equal(await evaluate('instrument025.runs.length'),before.contexts);
      const switchedAt=await evaluate(`instrument025.messages.findLast(row=>row.node===${before.node}&&row.data[0]===192&&row.data[1]===13).at`);
      await until(`instrument025.messages.some(row=>row.node===${before.node}&&row.at>${switchedAt}&&(row.data[0]&240)===144)`,'Noten doorgestuurd na klankwisseling');
      await until(`!${query('#practice-run')}.disabled&&instrument025.runs.at(-1).closed`,'Zelfde oefening afgerond');const saved=await save('instrument025-live-wissel.guitarist');assert.deepEqual(saved.project.score,fixture);assert.deepEqual(saved.project.settings,baselineSettings);assert.equal(saved.project.practice.instrumentPreset,'0:0:13:0');assert.equal(saved.project.practice.instrumentProgram,13);item.patch=patches[0];item.messages=await evaluate(`instrument025.messages.filter(row=>row.node===${before.node})`);item.contexts=before.contexts;assert.ok(item.messages.some(row=>row.data[0]===192&&row.data[1]===65));assert.ok(item.messages.some(row=>row.data[0]===192&&row.data[1]===13));
    });
    await step('Het losse Oefenen-venster wisselt instrument en speelt via dezelfde hoofdwerkruimte zonder eigen audio',async item=>{
      await action('ribbon:view');await action('dock-open:practice');
      let child;const deadline=Date.now()+12000;while(!child&&Date.now()<deadline){child=BrowserWindow.getAllWindows().find(window=>window!==win&&!window.isDestroyed()&&window.getTitle().startsWith('Oefenen'));if(!child)await wait(50);}assert.ok(child,'Oefenen is een echt afzonderlijk BrowserWindow.');
      const listener=event=>{if(event.level==='error'||event.level===3)report.errors.push({child:child.id,message:event.message});};child.webContents.on('console-message',listener);children.push({child,listener});
      child.webContents.setBackgroundThrottling(false);child.webContents.debugger.attach('1.3');await child.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});await until(`Boolean(${query('#practice-form [name="instrumentPreset"]')})`,'Los Oefenen-venster gevuld',25000,child);
      await evaluate('(()=>{window.instrument025ChildContexts=0;const Native=window.AudioContext;window.AudioContext=class extends Native{constructor(...args){super(...args);window.instrument025ChildContexts++;}};return true;})()',child);
      await search('altsax',child);const filtered=await evaluate(`Array.from(${query('#practice-form [name="instrumentPreset"]')}.options).filter(option=>!option.hidden).length`,child);assert.ok(filtered<311,'Het losse venster filtert de instrumenten direct tijdens typen.');await choosePreset('0:0:65:0',child);
      // This case tests an explicit Stop, so do not race the two-second fixture's
      // natural ending while crossing the two real BrowserWindow processes.
      await click('#practice-form [name="loops"]',child);await key('a',2,child);await child.webContents.debugger.sendCommand('Input.insertText',{text:'12'});await key('Tab',0,child);
      // Leave an edited input focused, so pressing Spelen also commits blur.
      // A queued relay must not discard the following play action.
      await search('altsax',child);
      const before=await evaluate('({contexts:instrument025.runs.length,nodes:instrument025.nodes.length})');await click('#practice-run',child);
      await until(`instrument025.runs.length===${before.contexts+1}&&instrument025.nodes.length>${before.nodes}&&instrument025.messages.some(row=>row.node===instrument025.nodes.length-1&&row.data[0]===192&&row.data[1]===65)`,'Afspelen vanuit los venster gebruikt echte nieuwe hoofdsynth');
      item.beforeSnapshot=await evaluate('({at:performance.now(),context:{...instrument025.runs.at(-1)},messages:instrument025.messages.filter(row=>row.node===instrument025.nodes.length-1)})');const patches=await evaluate('instrument025Snapshot()');assert.equal(patches[0].program,65);assert.equal(await evaluate('instrument025ChildContexts',child),0);
      await until('instrument025.runs.at(-1).energy>0.000001','Echt audiosignaal vanuit los venster');
      await until(`${query('#practice-stop')}?.disabled===false`,'Stop in los venster actief',25000,child);await click('#practice-stop',child);
      await until(`instrument025.runs.at(-1).closed&&!${query('#practice-run')}.disabled`,'Stop sluit de hoofdaudio');
      item.patch=patches[0];item.mainAudioContexts=before.contexts+1;item.mainWorkletNodes=await evaluate('instrument025.nodes.length');item.childAudioContexts=await evaluate('instrument025ChildContexts',child);item.windowId=child.id;await screenshot('03-los-oefenen-instrumentkeuze.png',child);
      const saved=await save('instrument025-los-venster.guitarist');assert.deepEqual(saved.project.score,fixture);assert.deepEqual(saved.project.settings,baselineSettings);assert.equal(saved.project.practice.instrumentPreset,'0:0:65:0');assert.equal(saved.project.practice.instrumentProgram,65);assert.equal(saved.project.practice.loops,12);
      await click('#dock-self',child);await until(`Boolean(${query('#practice-form [name="instrumentPreset"]')})`,'Oefenen terug in het lint');
    });
    assert.equal(await evaluate('instrument025.micRequests'),0);assert.equal(report.requests.length,0);assert.equal(report.permissions.length,0);assert.deepEqual(report.errors,[]);report.status='passed';
  }catch(error){report.status='failed';report.failure=error.stack||error.message;try{await screenshot('failure.png');}catch{}throw error;}
  finally{dialog.showOpenDialog=originalOpen;dialog.showSaveDialog=originalSave;win.webContents.removeListener('console-message',consoleListener);for(const {child,listener}of children)if(!child.isDestroyed())child.webContents.removeListener('console-message',listener);report.finished=new Date().toISOString();await record();}
  return report;
}
module.exports={runInstrument025};
