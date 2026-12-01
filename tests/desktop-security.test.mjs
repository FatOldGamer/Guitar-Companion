import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';

const require=createRequire(import.meta.url);
const desktop=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../desktop');
const source=await fs.readFile(path.join(desktop,'main.cjs'),'utf8');

function environment(){
  const handlers=new Map(),files=new Map(),operations=[],permission={};
  const destination=path.resolve('test-results','audit-existing.musicxml');
  let failure,answer={canceled:false,filePath:destination},window,closeAnswer=2,closeOptions;
  const disk={
    async writeFile(filename,bytes,options){operations.push(['write',filename,options]);assert.equal(options.flag,'wx');assert.notEqual(filename,destination);files.set(filename,Buffer.from(bytes).subarray(0,failure==='write'?1:undefined));if(failure==='write')throw Object.assign(Error('full disk'),{code:'ENOSPC'});},
    async rename(from,to){operations.push(['rename',from,to]);if(failure==='rename')throw Object.assign(Error('blocked destination'),{code:'EACCES'});files.set(to,files.get(from));files.delete(from);},
    async unlink(filename){operations.push(['unlink',filename]);files.delete(filename);},
    async access(){},
  };
  const session={defaultSession:{
    setPermissionRequestHandler(fn){permission.request=fn;},setPermissionCheckHandler(fn){permission.check=fn;},
    webRequest:{onBeforeRequest(fn){permission.network=fn;}},on(){},
  }};
  class BrowserWindow{
    constructor(){window=this;this.events=new Map();this.messages=[];this.closed=false;this.webContents={mainFrame:{url:pathToFileURL(path.join(desktop,'../dist/index.html')).href},setWindowOpenHandler(fn){permission.open=fn;},on(){},send:(...args)=>this.messages.push(args)};}
    on(name,listener){this.events.set(name,listener);}once(){}loadFile(){return Promise.resolve();}
    close(){let prevented=false;this.events.get('close')?.({preventDefault(){prevented=true;}});if(!prevented)this.closed=true;}
  }
  const chain={then(){return this;},catch(){return this;}};
  const app={getPath:()=>path.resolve('test-results','audit-profile'),setPath(){},enableSandbox(){},setAppUserModelId(){},whenReady:()=>chain,on(){},getVersion:()=> '0.2.1',quit(){}};
  const electron={app,BrowserWindow,dialog:{showSaveDialog:async()=>answer,showMessageBoxSync:(_win,options)=>(closeOptions=options,closeAnswer)},ipcMain:{handle:(name,fn)=>handlers.set(name,fn)},session,Menu:{setApplicationMenu(){}},shell:{openExternal:async()=>{}}};
  const context={require:name=>name==='electron'?electron:name==='node:fs/promises'?disk:name.startsWith('./')?require(path.join(desktop,name)):require(name),
    __dirname:desktop,Buffer,Uint8Array,URL,AbortSignal,AbortController,console,setTimeout,clearTimeout,process:{argv:[],platform:process.platform,env:{}},globalThis:null};
  context.globalThis=context;
  // Electron loads this entry inside a CommonJS module function.
  vm.runInNewContext('(function(){\n'+source+'\n;globalThis.audit={saveOutput,publicUrl,readBounded,trusted,start};\n})()',context,{filename:'desktop/main.cjs'});
  return {api:context.audit,handlers,files,operations,destination,permission,disk,get window(){return window;},get closeOptions(){return closeOptions;},fail:value=>{failure=value;},answer:value=>{answer=value;},closeAnswer:value=>{closeAnswer=value;}};
}

test('desktop bounded reader closes its handle on oversize, directory and changed-file errors',async()=>{
  const f=environment();let closed=0;
  for(const details of [
    {size:3,data:'abc'},
    {size:3,data:'ab'},
    {size:3,data:'abcd'},
    {size:20*1024*1024+1,data:''},
    {size:3,data:'abc',directory:true},
  ]){
    f.disk.open=async()=>({stat:async()=>({size:details.size,isFile:()=>!details.directory}),close:async()=>{closed++;},read:async(buffer,offset,length,position)=>{
      const content=Buffer.from(details.data).subarray(position,position+length);content.copy(buffer,offset);return {bytesRead:content.length};
    }});
    if(details.data==='abc'&&!details.directory)assert.equal(Buffer.from(await f.api.readBounded(f.destination)).toString(),'abc');
    else await assert.rejects(()=>f.api.readBounded(f.destination),/20 MB|gewijzigd/);
  }
  assert.equal(closed,5);
});

test('desktop saves preserve an existing music file on partial-write and rename failures, then atomically replace it on success',async()=>{
  for(const failure of ['write','rename',null]){
    const f=environment(),original=Buffer.from('original score'),next=Buffer.from('<score-partwise/>');
    f.files.set(f.destination,original);f.fail(failure);
    if(failure)await assert.rejects(()=>f.api.saveOutput('xml','Title',next));
    else {const result=await f.api.saveOutput('xml','Title',next);assert.equal(result.canceled,false);assert.equal(typeof result.fileId,'string');}
    assert.deepEqual(f.files.get(f.destination),failure?original:next);
    assert.equal(f.files.size,1,'Temporary files are removed without deleting the existing destination.');
    assert.ok(f.operations.filter(([op])=>op==='unlink').every(([,filename])=>filename.endsWith('.pending')&&filename!==f.destination));
  }
  const f=environment();f.answer({canceled:true});
  assert.equal((await f.api.saveOutput('xml','Cancel',Buffer.from('music'))).canceled,true);
  assert.deepEqual(f.operations,[]);
  f.answer({canceled:false,filePath:f.destination+'.exe'});
  await assert.rejects(()=>f.api.saveOutput('xml','Wrong extension',Buffer.from('music')),/extensie/);
  assert.deepEqual(f.operations,[]);
});

test('desktop network boundary allows only explicit HTTPS Archive routes and recognized download redirects',()=>{
  const f=environment();
  for(const url of [
    'http://archive.org/metadata/work','https://example.org/metadata/work','https://archive.org:8443/metadata/work',
    'https://user:password@archive.org/metadata/work','https://archive.org/metadata/work#fragment',
    'https://archive.org/private','https://archive.org/download/work/folder%5cscore.xml',
    'file:///private.musicxml','https://127.0.0.1/metadata/work','https://archive.org.evil.invalid/metadata/work',
    'https://ia801234.us.archive.org/items/work/file.pdf',
  ])assert.throws(()=>f.api.publicUrl(url),undefined,url);
  assert.equal(f.api.publicUrl('https://archive.org/metadata/work').hostname,'archive.org');
  assert.equal(f.api.publicUrl('https://archive.org/advancedsearch.php?q=title%3Atest').protocol,'https:');
  assert.equal(f.api.publicUrl('https://ia801234.us.archive.org/items/work/file.pdf',true).hostname,'ia801234.us.archive.org');
  assert.throws(()=>f.api.publicUrl('https://ia801234.evil.archive.org/items/work/file.pdf',true));
});

test('desktop IPC rejects foreign windows, subframes and modified entry URLs before executing a save',async()=>{
  const f=environment();await f.api.start();
  const sender=f.window.webContents,frame=sender.mainFrame,handler=f.handlers.get('guitarist:save');
  const message={kind:'xml',title:'Unsafe',bytes:new Uint8Array(Buffer.from('<score-partwise/>'))};
  for(const event of [
    {sender:{mainFrame:frame},senderFrame:frame},
    {sender,senderFrame:{url:frame.url}},
    {sender,senderFrame:{url:'https://archive.org/metadata/work'}},
  ])await assert.rejects(()=>handler(event,message),/buiten het lokale hoofdvenster/);
  const originalUrl=frame.url;frame.url+='?injected';
  await assert.rejects(()=>handler({sender,senderFrame:frame},message),/buiten het lokale hoofdvenster/);
  frame.url=originalUrl;
  assert.deepEqual(f.operations,[]);
  const result=await handler({sender,senderFrame:frame},message);
  assert.equal(result.canceled,false);assert.ok(f.files.has(f.destination));
});

test('desktop allows microphone audio only in its trusted main frame and blocks renderer network traffic',async()=>{
  const f=environment();await f.api.start();const contents=f.window.webContents,url=contents.mainFrame.url;
  let allowed;
  f.permission.request(contents,'media',value=>{allowed=value;},{isMainFrame:true,requestingUrl:url,mediaTypes:['audio']});assert.equal(allowed,true);
  for(const details of [
    {isMainFrame:false,requestingUrl:url,mediaTypes:['audio']},
    {isMainFrame:true,requestingUrl:'https://archive.org',mediaTypes:['audio']},
    {isMainFrame:true,requestingUrl:url,mediaTypes:['video']},
    {isMainFrame:true,requestingUrl:url,mediaTypes:['audio','video']},
  ]){f.permission.request(contents,'media',value=>{allowed=value;},details);assert.equal(allowed,false);}
  f.permission.request(contents,'geolocation',value=>{allowed=value;},{isMainFrame:true,requestingUrl:url});assert.equal(allowed,false);
  for(const request of [
    {url:'https://archive.org/metadata/work',cancel:true},
    {url:pathToFileURL(path.resolve(desktop,'../private.musicxml')).href,cancel:true},
    {url:pathToFileURL(path.resolve(desktop,'../dist/assets/file.js')).href,cancel:false},
    {url:'blob:file:///opaque-local-reference',cancel:false},
  ]){let answer;f.permission.network({url:request.url},value=>{answer=value;});assert.equal(answer.cancel,request.cancel);}
});

test('save and close leaves unsaved input open until a successful save actually clears the dirty flag',async()=>{
  const f=environment();await f.api.start();
  const sender=f.window.webContents;
  const ipc=(name,value)=>f.handlers.get('guitarist:'+name)({sender,senderFrame:sender.mainFrame},value);
  assert.equal(await ipc('complete-close-save',true),false,'A renderer cannot dismiss the save guard unprompted.');
  await ipc('set-dirty',true);
  f.window.close();
  assert.equal(f.window.closed,false);
  assert.deepEqual(Array.from(f.closeOptions.buttons),['Opslaan en sluiten','Sluiten zonder opslaan','Verder werken']);
  assert.equal(f.closeOptions.defaultId,0);
  assert.equal(f.closeOptions.cancelId,2);
  f.closeAnswer(0);f.window.close();f.window.close();
  assert.deepEqual(f.window.messages,[['guitarist:save-before-close']]);
  assert.equal(await ipc('complete-close-save',false),false);
  assert.equal(f.window.closed,false);
  f.window.close();
  assert.equal(await ipc('complete-close-save',true),false);
  assert.equal(f.window.closed,false);
  f.window.close();
  await ipc('set-dirty',false);
  assert.equal(await ipc('complete-close-save',true),true);
  assert.equal(f.window.closed,true);
});

test('malformed IPC data cannot clear dirty state, consume a close request or start an export',async()=>{
  const f=environment();
  await f.api.start();
  const sender=f.window.webContents;
  const ipc=(name,value)=>f.handlers.get('guitarist:'+name)({sender,senderFrame:sender.mainFrame},value);

  await ipc('set-dirty',true);
  await assert.rejects(ipc('set-dirty','false'),/onbewaarde wijzigingen/);
  f.closeAnswer(0);
  f.window.close();
  assert.equal(f.window.closed,false);
  assert.deepEqual(f.window.messages,[['guitarist:save-before-close']]);
  await assert.rejects(ipc('complete-close-save',{saved:false}),/is opgeslagen/);

  const bytes=new TextEncoder().encode('<score-partwise/>');
  await assert.rejects(ipc('save',null),/uitvoerformaat/);
  await assert.rejects(ipc('save',{kind:'xml',title:['Title'],bytes}),/titel/);
  await assert.rejects(ipc('save',{kind:'xml',title:'Title',bytes:[60,62]}),/bestandsgegevens/);
  await assert.rejects(ipc('save-separate-outputs',{kind:'xml',entries:[{title:'Valid',bytes},,]}),/uitvoerformaat/);
  await assert.rejects(ipc('recognize',{name:'score.pdf',bytes,pages:['1']}),/paginanummers/);
  assert.deepEqual(f.operations,[]);

  await ipc('set-dirty',false);
  assert.equal(await ipc('complete-close-save',true),true);
  assert.equal(f.window.closed,true);
});

