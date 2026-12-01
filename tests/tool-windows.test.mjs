import test from 'node:test';import assert from 'node:assert/strict';import {EventEmitter} from 'node:events';import {createRequire} from 'node:module';import path from 'node:path';import {pathToFileURL} from 'node:url';
const {createToolWindows}=createRequire(import.meta.url)('../desktop/tool-windows.cjs');
function environment({testMode=false,screen,mainBounds}={}){
  class Surface extends EventEmitter{
    constructor(){super();this.mainFrame={url:''};this.messages=[];}
    send(channel,payload){this.messages.push({channel,payload});}
    setWindowOpenHandler(handler){this.openHandler=handler;}
  }
  class Window extends EventEmitter{
    constructor(options={}){super();this.options=options;this.webContents=new Surface();this.visible=false;this.destroyed=false;this.bounds={x:options.x??30,y:options.y??40,width:options.width??1300,height:options.height??900};}
    async loadFile(file,{hash}={}){this.webContents.mainFrame.url=pathToFileURL(file).href+(hash?'#'+hash:'');}
    show(){this.visible=true;} showInactive(){this.visible=true;this.shownInactive=true;} hide(){this.visible=false;} focus(){this.focused=true;}
    isVisible(){return this.visible;} isMinimized(){return false;} isDestroyed(){return this.destroyed;}
    isMaximized(){return false;} isFullScreen(){return false;}
    getBounds(){return {...this.bounds};}
    getNormalBounds(){return this.getBounds();}
    setBounds(bounds){this.bounds={...bounds};}
    destroy(){this.destroyed=true;this.emit('closed');}
    close(){let prevented=false;this.emit('close',{preventDefault(){prevented=true;}});if(!prevented)this.destroy();}
  }
  const main=new Window(mainBounds),entry=path.resolve('dist/index.html');main.webContents.mainFrame.url=pathToFileURL(entry).href;
  let handler;const ipcMain={handle(channel,fn){assert.equal(channel,'guitarist:tools');handler=fn;},removeHandler(){handler=null;}};
  const manager=createToolWindows({BrowserWindow:Window,ipcMain,screen,getMainWindow:()=>main,entry,preload:'trusted-preload',testMode});
  const event=(window,frame=window.webContents.mainFrame)=>({sender:window.webContents,senderFrame:frame});
  const invoke=(request,window=main,frame)=>handler(event(window,frame),request);
  return {manager,main,invoke,Window};
}
test('only the trusted main frame can create or publish tool windows',async()=>{
  const env=environment(),foreign=new env.Window();foreign.webContents.mainFrame.url=env.main.webContents.mainFrame.url;
  await assert.rejects(env.invoke({op:'open',key:'chords'},foreign),/buiten/);
  await assert.rejects(env.invoke({op:'open',key:'chords'},env.main,{url:env.main.webContents.mainFrame.url}),/buiten/);
  await assert.rejects(env.invoke({op:'open',key:'unknown'}),/bestaand/);
  await assert.rejects(env.invoke({op:'publish',panels:{chords:{html:'x'.repeat(1500001),revision:1}}}),/inhoud/);
  assert.equal(env.manager.windows.size,0);env.manager.dispose();
});
test('a floating window shares snapshots, blocks navigation and hides without losing its identity',async()=>{
  const env=environment();await env.invoke({op:'publish',panels:{chords:{html:'<button>Note</button>',revision:1}}});
  await env.invoke({op:'open',key:'chords'});const child=env.manager.windows.get('chords');
  assert.equal(child.options.webPreferences.nodeIntegration,false);assert.equal(child.options.webPreferences.sandbox,true);
  assert.deepEqual(child.webContents.openHandler(),{action:'deny'});
  const ready=await env.invoke({op:'ready'},child);assert.equal(ready.key,'chords');assert.equal(ready.snapshot.revision,1);
  await assert.rejects(env.invoke({op:'publish',panels:{}},child),/hoofdwerkruimte/);
  child.close();assert.equal(child.isVisible(),false);assert.equal(env.manager.windows.get('chords'),child);
  assert.deepEqual(env.main.webContents.messages.at(-1).payload,{type:'state',key:'chords',hidden:true,windows:env.manager.state()});
  await env.invoke({op:'focus',key:'chords'});assert.equal(env.manager.windows.get('chords'),child);assert.equal(child.isVisible(),true);
  await env.invoke({op:'publish',panels:{chords:{html:'<button>New selection</button>',revision:2}}});
  assert.equal(child.webContents.messages.at(-1).payload.revision,2);env.manager.dispose();
});
test('startup restore fits detached tools into the current work area without focusing them',async()=>{
  let workArea={x:-1280,y:30,width:1280,height:970};
  const screen={getDisplayMatching:()=>({workArea})};
  const env=environment({screen,mainBounds:{x:2950,y:940,width:1200,height:900}});
  const fits=({x,y,width,height})=>x>=workArea.x&&y>=workArea.y&&x+width<=workArea.x+workArea.width&&y+height<=workArea.y+workArea.height;

  await env.invoke({op:'restore',key:'chords'});await env.invoke({op:'restore',key:'tempo'});
  const chords=env.manager.windows.get('chords'),tempo=env.manager.windows.get('tempo');
  for(const window of [chords,tempo]){
    assert.equal(window.isVisible(),true);assert.equal(window.shownInactive,true);assert.equal(window.focused,undefined);
    assert(fits(window.getBounds()));
  }
  assert.notDeepEqual(chords.getBounds(),tempo.getBounds());
  assert.equal(env.manager.windows.has('layout'),false);

  await env.invoke({op:'hide-self'},chords);
  assert.equal(env.main.webContents.messages.at(-1).payload.hidden,true);
  workArea={x:0,y:0,width:780,height:560};
  await env.invoke({op:'focus',key:'chords'});
  assert.equal(chords.focused,true);assert(fits(chords.getBounds()));
  env.manager.dispose();
});
test('stale actions never execute; valid actions wait for the authoritative edit acknowledgment',async()=>{
  const env=environment();await env.invoke({op:'publish',panels:{chords:{html:'selection',revision:7}}});await env.invoke({op:'open',key:'chords'});const child=env.manager.windows.get('chords');
  assert.deepEqual(await env.invoke({op:'relay',message:{kind:'action',action:'pitch',revision:6}},child),{stale:true});
  assert.equal(env.main.webContents.messages.filter(row=>row.payload.type==='command').length,0);
  await env.invoke({op:'publish',panels:{chords:{html:'Kaarteditor geopend',disabled:true,revision:8}}});
  await assert.rejects(env.invoke({op:'relay',message:{kind:'history',action:'undo',revision:8}},child),/niet beschikbaar/);
  await env.invoke({op:'publish',panels:{chords:{html:'selection',revision:7}}});
  await assert.rejects(env.invoke({op:'relay',message:{kind:'history',action:'open-project',revision:7}},child),/Geschiedenis/);
  await assert.rejects(env.invoke({op:'relay',message:{kind:'history',action:'compose-delete-measures',revision:7}},child),/Geschiedenis/);
  let resolved=false;const request=env.invoke({op:'relay',message:{kind:'action',action:'pitch',revision:7}},child).then(result=>{resolved=true;return result;});
  await Promise.resolve();assert.equal(resolved,false);const command=env.main.webContents.messages.at(-1).payload;
  assert.equal(command.key,'chords');assert.equal(command.message.action,'pitch');
  await assert.rejects(env.invoke({op:'result',requestId:command.requestId,ok:true},child),/hoofdwerkruimte/);
  await env.invoke({op:'result',requestId:command.requestId,ok:true});assert.deepEqual(await request,{ok:true});env.manager.dispose();
});
test('redocking removes only its own tool window, reset and shutdown leave no orphan windows or pending edits',async()=>{
  const env=environment({testMode:true});await env.invoke({op:'open',key:'chords'});await env.invoke({op:'open',key:'tempo'});
  const chords=env.manager.windows.get('chords'),tempo=env.manager.windows.get('tempo');assert.equal(chords.isVisible(),false);
  await env.invoke({op:'dock-self',area:'ribbon'},chords);assert.equal(chords.isDestroyed(),true);assert.equal(tempo.isDestroyed(),false);
  assert.ok(env.main.webContents.messages.some(row=>row.payload.type==='docked'&&row.payload.area==='ribbon'));
  await env.invoke({op:'publish',panels:{tempo:{html:'tempo',revision:1}}});
  const waiting=env.invoke({op:'relay',message:{kind:'history',action:'undo',revision:1}},tempo);env.manager.dispose();
  assert.equal((await waiting).ok,false);assert.equal(tempo.isDestroyed(),true);assert.equal(env.manager.windows.size,0);
});

test('a person can keep an interactive action dialog open beyond the control timeout',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const env=environment();await env.invoke({op:'publish',panels:{chords:{html:'selection',revision:1}}});
  await env.invoke({op:'open',key:'chords'});const child=env.manager.windows.get('chords');
  let resolved=false;const request=env.invoke({op:'relay',message:{kind:'action',action:'dialog',revision:1}},child).then(result=>{resolved=true;return result;});
  await Promise.resolve();const command=env.main.webContents.messages.at(-1).payload;
  t.mock.timers.tick(90000);await Promise.resolve();assert.equal(resolved,false);
  await env.invoke({op:'result',requestId:command.requestId,ok:true});assert.deepEqual(await request,{ok:true});env.manager.dispose();
});

test('malformed tool messages leave the published snapshot and pending edit intact',async()=>{
  const env=environment();
  await env.invoke({op:'publish',panels:{chords:{html:'original selection',revision:7}}});
  await env.invoke({op:'open',key:'chords'});
  const child=env.manager.windows.get('chords');
  const count=child.webContents.messages.length;
  await assert.rejects(env.invoke({op:'publish',panels:{
    chords:{html:'replacement',revision:8},
    tempo:{html:'invalid',revision:8,disabled:'false'},
  }}),/vensterinhoud/);
  assert.equal(child.webContents.messages.length,count);
  assert.equal((await env.invoke({op:'ready'},child)).snapshot.html,'original selection');

  const invalidControl={kind:'control',revision:7,index:0,values:[{tag:'INPUT',name:'tempo',value:90}]};
  await assert.rejects(env.invoke({op:'relay',message:invalidControl},child),/gereedschapsbewerking/);
  await assert.rejects(env.invoke({op:'relay',message:{kind:'action',revision:7,action:null}},child),/gereedschapsbewerking/);
  assert.equal(env.main.webContents.messages.filter(row=>row.payload.type==='command').length,0);

  const control={...invalidControl,values:[{tag:'INPUT',name:'tempo',value:'90',checked:false}]};
  const waiting=env.invoke({op:'relay',message:control},child);
  const {requestId,message}=env.main.webContents.messages.at(-1).payload;
  assert.deepEqual(message,control);
  await assert.rejects(env.invoke({op:'result',requestId,ok:'true'}),/vensteropdracht/);
  assert.deepEqual(await env.invoke({op:'result',requestId,ok:true}),{done:true});
  assert.deepEqual(await waiting,{ok:true});
  env.manager.dispose();
});
