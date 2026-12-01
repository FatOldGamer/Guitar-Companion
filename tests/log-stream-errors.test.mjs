import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const require=createRequire(import.meta.url);
const helper=path.resolve('desktop/log-stream-errors.cjs');
const {installEpipeGuards}=require(helper);

test('only EPIPE is handled; duplicate subscriptions and disposal preserve unrelated listeners',()=>{
  const stream=new EventEmitter();let unrelated=0;
  const listener=()=>unrelated++;stream.on('error',listener);
  const first=installEpipeGuards([stream,stream,undefined]);
  const second=installEpipeGuards([stream]);
  assert.doesNotThrow(()=>stream.emit('error',Object.assign(new Error('closed log reader'),{code:'EPIPE'})));
  assert.equal(unrelated,1);
  const other=Object.assign(new Error('disk IO failure'),{code:'EIO'});
  assert.doesNotThrow(()=>stream.emit('error',other),'A previously handled error must keep its existing handling.');
  assert.equal(unrelated,2);
  const unhandled=new EventEmitter();const removeUnhandled=installEpipeGuards([unhandled]);
  assert.throws(()=>unhandled.emit('error',other),error=>error===other,'Other otherwise unhandled errors must still escape.');
  removeUnhandled();
  const onceStream=new EventEmitter();let onceError;
  onceStream.once('error',error=>{onceError=error;});
  const removeOnce=installEpipeGuards([onceStream]);
  assert.doesNotThrow(()=>onceStream.emit('error',other),'A pre-existing one-time handler still owns its first error.');
  assert.equal(onceError,other);
  assert.throws(()=>onceStream.emit('error',other),error=>error===other,'After that handler is consumed, another error must escape.');
  removeOnce();
  first();first();
  assert.doesNotThrow(()=>stream.emit('error',Object.assign(new Error('another closed pipe'),{code:'EPIPE'})));
  second();
  assert.deepEqual(stream.listeners('error'),[listener]);
  stream.off('error',listener);
  assert.throws(()=>stream.emit('error',Object.assign(new Error('guard disposed'),{code:'EPIPE'})),{code:'EPIPE'});
});

const childSource=String.raw`
const fs=require('node:fs'),path=require('node:path');
const {errorMonitor}=require('node:events');
const [folder,method,guarded,helper]=process.argv.slice(2);
const mark=(name,value)=>fs.writeFileSync(path.join(folder,name+'.json'),JSON.stringify(value));
let writes=0,timer,finishTimer,secondWriteAfterEpipe=false;
const streamErrors=[];
if(guarded==='yes')require(helper).installEpipeGuards([process.stdout,process.stderr]);
{
  const target=method==='warn'?process.stderr:process.stdout;
  // Observation must not itself handle EPIPE. The unguarded positive control
  // uses exactly this same passive monitor and must still fail.
  target.on(errorMonitor,error=>{
    streamErrors.push(error.code);
    if(error.code!=='EPIPE')return;
    if(!secondWriteAfterEpipe){
      secondWriteAfterEpipe=true;
      setImmediate(()=>{
        method==='warn'?console.warn('SECOND_CONSOLE_WRITE_AFTER_OBSERVED_EPIPE'):console.log('SECOND_CONSOLE_WRITE_AFTER_OBSERVED_EPIPE');
        mark('second-write',{afterObservedEpipe:true,stream:method==='warn'?'stderr':'stdout',method});
      });
    }
  });
}
const el=process.versions.electron?require('electron'):null;
if(el){
  el.app.disableHardwareAcceleration();el.app.setPath('userData',path.join(folder,'profile'));
  // Only this expected-failure child intercepts Electron's native crash dialog.
  // The actual exception remains observed and terminates with a failure code.
  el.dialog.showErrorBox=(title,content)=>{mark('error-box',{title,content});clearInterval(timer);clearTimeout(finishTimer);el.app.exit(27);};
}
process.on('uncaughtExceptionMonitor',error=>{
  mark('uncaught',{code:error.code,message:error.message,stack:error.stack});
  // Negative-control instrumentation only: record the actual exception and
  // terminate before Electron can show its standard dialog on the desktop.
  if(el){clearInterval(timer);clearTimeout(finishTimer);el.app.exit(27);}
});
const ready=()=>{
  mark('ready',{node:process.version,electron:process.versions.electron});
  const payload='GC_PIPE_CONSOLE_'+'x'.repeat(32768);
  timer=setInterval(()=>{for(let i=0;i<16;i++){writes++;method==='warn'?console.warn(payload):console.log(payload);}},1);
  finishTimer=setTimeout(async()=>{
    clearInterval(timer);
    let rendererAction=null;
    if(el){
      const window=new el.BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,offscreen:true}});
      await window.loadURL('data:text/html,<button id="continue">Continue</button><output id="result">not yet</output>');
      rendererAction=await window.webContents.executeJavaScript("(()=>{document.querySelector('button').addEventListener('click',()=>document.querySelector('output').textContent='Renderer continued after closed pipe');document.querySelector('button').click();return document.querySelector('output').textContent;})()");
    }
    const followUpFile=path.join(folder,'continued-action.txt');
    fs.writeFileSync(followUpFile,'Independent action after the log reader closed.');
    mark('finished',{writes,followUp:fs.readFileSync(followUpFile,'utf8'),rendererAction,secondWriteAfterEpipe,streamErrors});
    el?el.app.exit(0):process.exit(0);
  },220);
};
el?el.app.whenReady().then(ready):ready();
`;

async function probe(runtime,method,guarded){
  const folder=await mkdtemp(path.join(os.tmpdir(),'gc-pipe-inflight-'));
  const script=path.join(folder,'child.cjs');await writeFile(script,childSource);
  const executable=runtime==='node'?process.execPath:require('electron');
  const child=spawn(executable,[script,folder,method,guarded?'yes':'no',helper],{
    windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,ELECTRON_DISABLE_SECURITY_WARNINGS:'true'},
  });
  const target=method==='warn'?'stderr':'stdout';
  let readerClosed=false,bytesBeforeClose=0,otherOutput='';
  child[target].on('data',chunk=>{
    bytesBeforeClose+=chunk.length;
    // Ignore any Electron bootstrap newline. Close only after our actual
    // console producer is actively writing, with its remaining burst in flight.
    if(!readerClosed&&chunk.includes(Buffer.from('GC_PIPE_CONSOLE_'))){readerClosed=true;child[target].destroy();}
  });
  child[target==='stdout'?'stderr':'stdout'].on('data',chunk=>{if(otherOutput.length<16000)otherOutput+=chunk.toString();});
  const result=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{child.kill();reject(new Error(`${runtime}/${method}: child did not finish`));},10000);
    child.once('error',error=>{clearTimeout(timer);reject(error);});
    child.once('exit',(code,signal)=>{clearTimeout(timer);resolve({code,signal});});
  });
  const read=async name=>{try{return JSON.parse(await readFile(path.join(folder,name+'.json'),'utf8'));}catch(error){if(error.code==='ENOENT')return null;throw error;}};
  const report={runtime,method,guarded,readerClosed,bytesBeforeClose,...result,ready:await read('ready'),uncaught:await read('uncaught'),errorBox:await read('error-box'),finished:await read('finished'),secondWrite:await read('second-write'),otherOutput};
  if(process.env.GC_PIPE_PROOF_DIR){await mkdir(process.env.GC_PIPE_PROOF_DIR,{recursive:true});await writeFile(path.join(process.env.GC_PIPE_PROOF_DIR,`${runtime}-${method}-${guarded?'guarded':'unguarded'}.json`),JSON.stringify(report,null,2)+'\n');}
  return report;
}

for(const runtime of ['node','electron'])for(const method of ['warn','log']){
  test(`${runtime} console.${method}: reader closes during a real write; guard prevents the proven crash`,{timeout:25000},async()=>{
    const unguarded=await probe(runtime,method,false);
    assert.equal(unguarded.readerClosed,true,'The reader must close after the real logging payload arrives.');
    assert.ok(unguarded.bytesBeforeClose>0);
    assert.equal(unguarded.uncaught?.code,'EPIPE','The unprotected positive control must actually reproduce EPIPE.');
    assert.notEqual(unguarded.code,0,'An unprotected child must fail, not silently pass the diagnostic.');
    assert.match(unguarded.uncaught.stack,new RegExp(`console\\.${method}`));
    const guarded=await probe(runtime,method,true);
    assert.equal(guarded.readerClosed,true);
    assert.ok(guarded.bytesBeforeClose>0);
    assert.equal(guarded.code,0,JSON.stringify(guarded));
    assert.equal(guarded.uncaught,null);
    assert.equal(guarded.errorBox,null);
    assert.ok(guarded.finished.writes>=16,'The real producer continues and reaches its normal completion.');
    assert.equal(guarded.finished.followUp,'Independent action after the log reader closed.');
    assert.equal(guarded.finished.secondWriteAfterEpipe,true,'A second console write must be scheduled after the first actual EPIPE event.');
    assert.deepEqual(guarded.secondWrite,{afterObservedEpipe:true,stream:method==='warn'?'stderr':'stdout',method},'That second write must actually run, not merely remain queued.');
    assert.ok(guarded.finished.streamErrors.length>=1);
    assert.ok(guarded.finished.streamErrors.every(code=>code==='EPIPE'),'No later stream error may be masked.');
    if(runtime==='electron')assert.equal(guarded.finished.rendererAction,'Renderer continued after closed pipe','A real hidden BrowserWindow must still load, execute a DOM action and return its changed feedback.');
  });
}
