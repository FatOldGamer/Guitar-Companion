'use strict';
require('../desktop/log-stream-errors.cjs').installEpipeGuards([process.stdout,process.stderr]);
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path');
const {fileURLToPath}=require('node:url');
const {build}=require('esbuild');
const base=path.resolve(__dirname,'..');
const configured=process.argv.find(x=>x.startsWith('--out='))?.slice(6);
const output=configured?path.resolve(configured):path.join(base,'test-results/playback-sync026','probe-'+Date.now());
if(fs.existsSync(output)&&fs.readdirSync(output).length)throw Error('Use a fresh output directory.');
fs.mkdirSync(output,{recursive:true});
const logfile=path.join(output,'probe.log');
const log=(kind,text)=>fs.appendFileSync(logfile,new Date().toISOString()+' '+kind+' '+text+'\n');
app.setPath('userData',path.join(output,'profile'));app.setPath('sessionData',path.join(output,'profile'));
app.disableHardwareAcceleration();let win;
const watchdog=setTimeout(()=>{log('TIMEOUT','Probe exceeded 90 seconds');app.exit(2);},90000);
const recorder=`class Recorder extends AudioWorkletProcessor {
 constructor(){super();this.blocks=[];this.port.onmessage=e=>{if(e.data==='flush')this.flush();};}
 flush(){if(this.blocks.length){this.port.postMessage(this.blocks);this.blocks=[];}}
 process(inputs,outputs){const a=inputs[0]?.[0],b=inputs[1]?.[0];this.blocks.push({frame:currentFrame,a:a?Array.from(a):[],b:b?Array.from(b):[]});if(this.blocks.length>=128)this.flush();for(const channel of outputs[0]||[])channel.fill(0);return true;}
}registerProcessor('gc-sync-recorder',Recorder);`;
const source=`import{createInstrumentPlayer}from'./src/instrument-audio.mjs';
import{PracticeSession,planPractice}from'./src/practice.mjs';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const assert=(ok,text)=>{if(!ok)throw Error(text)};
const nativeContext=window.AudioContext;
window.runSyncQA=async()=>{
 const cases=[];
 async function setup(context){
  await context.audioWorklet.addModule(new URL('recorder.js',document.baseURI).href);
  const recorder=new AudioWorkletNode(context,'gc-sync-recorder',{numberOfInputs:2,numberOfOutputs:1,outputChannelCount:[1]});
  const mute=context.createGain();mute.gain.value=0;recorder.connect(mute);mute.connect(context.destination);
  const blocks=[];recorder.port.onmessage=e=>blocks.push(...e.data);return {recorder,blocks,mute};
 }
 function flat(blocks,field,rate){const last=blocks.at(-1);const length=last?last.frame+128:0,out=new Float32Array(length);for(const block of blocks)out.set(block[field],block.frame);return out;}
 function onset(samples,rate,from,to,threshold=0.00001){const start=Math.max(0,Math.floor(from*rate)),end=Math.min(samples.length,Math.ceil(to*rate));for(let i=start;i<end;i++)if(Math.abs(samples[i])>threshold)return i/rate;return null;}
 function attack(samples,rate,time){
  const hop=Math.round(rate*.001),window=Math.round(rate*.004),start=Math.max(window,Math.floor((time-.1)*rate)),end=Math.min(samples.length-window,Math.ceil((time+.16)*rate));
  let best=null,bestRise=0;
  for(let at=start;at<end;at+=hop){let before=0,after=0;for(let j=0;j<window;j++){before+=samples[at-j-1]**2;after+=samples[at+j]**2;}const rise=Math.sqrt(after/window)-Math.sqrt(before/window);if(rise>bestRise){bestRise=rise;best=at/rate;}}
  return bestRise>0.00001?{time:best,rise:bestRise}:null;
 }
 function measurements(capture,context,scheduled){const a=flat(capture.blocks,'a',context.sampleRate),b=flat(capture.blocks,'b',context.sampleRate);return scheduled.map(time=>{const note=attack(a,context.sampleRate,time),click=attack(b,context.sampleRate,time);return {expected:time,note,click,noteErrorMs:note==null?null:(note.time-time)*1000,clickErrorMs:click==null?null:(click.time-time)*1000,deltaMs:note==null||click==null?null:(note.time-click.time)*1000};});}
 async function direct(){
  const context=new nativeContext({sampleRate:48000});await context.resume();const capture=await setup(context);
  let player;
  try{
   player=await createInstrumentPlayer(context,capture.recorder,13);
   const scheduled=Array.from({length:4},(_,i)=>context.currentTime+.35+i);
   for(const time of scheduled){player.schedule({midi:72,velocity:.8},time,.08);const osc=context.createOscillator(),gain=context.createGain();gain.gain.value=.08;osc.frequency.value=1090;osc.connect(gain);gain.connect(capture.recorder,0,1);osc.start(time);osc.stop(time+.035);}
   while(context.currentTime<scheduled.at(-1)+.4)await wait(10);
   capture.recorder.port.postMessage('flush');await wait(40);
   const measured=measurements(capture,context,scheduled),a=flat(capture.blocks,'a'),b=flat(capture.blocks,'b');
   const firstNote=onset(a,context.sampleRate,0,context.currentTime),firstClick=onset(b,context.sampleRate,0,context.currentTime);assert(firstNote!==null&&firstClick!==null,'Direct sample capture missing note/click');
   return {name:'direct-future-note-and-oscillator',sampleRate:context.sampleRate,contextTime:context.currentTime,firstNote,firstClick,firstDeltaMs:(firstNote-firstClick)*1000,firstNoteErrorMs:(firstNote-scheduled[0])*1000,measured};
  }finally{player?.stop();await context.close();}
 }
 async function session(bpm,countInBars){
  let capture,context,recordedClicks=[],scheduled=[];
  const Previous=window.AudioContext;
  window.AudioContext=class extends nativeContext{
   constructor(){super({sampleRate:48000});context=this;}
   createOscillator(){const node=super.createOscillator(),connect=node.connect.bind(node),start=node.start.bind(node);node.connect=(dest,...rest)=>{connect(dest,...rest);if(capture)connect(capture.recorder,0,1);return dest;};node.start=(time)=>{recordedClicks.push(time);start(time);};return node;}
  };
  const fixture={title:'Sync QA',key:'C',tempo:bpm,measures:[{start:0,length:4,numerator:4,denominator:4,label:'1'},{start:4,length:4,numerator:4,denominator:4,label:'2'}],parts:[{id:'g',name:'Guitar',instrument:'guitar',notes:Array.from({length:8},(_,i)=>({beat:i,duration:.08,midi:72})),chords:[]}]};
  const plan=planPractice(fixture,{bpm,countInBars,loops:1});
  const player=new PracticeSession({instrumentFactory:async(c,master,id)=>{capture=await setup(c);master.gain.value=0;const synth=await createInstrumentPlayer(c,capture.recorder,id),schedule=synth.schedule.bind(synth);synth.schedule=(note,time,duration)=>{scheduled.push(time);schedule(note,time,duration);};return synth;}});
  try{
   await player.start(plan,{click:true,backing:true,instrumentProgram:13});
   const start=performance.now();while(player.active){assert(performance.now()-start<20000,'Session did not finish');await wait(10);}
   // Stop closes the context after the final block. Recorder posts periodic data.
   await wait(50);
   const measured=measurements(capture,context,scheduled).filter((x,i)=>i%2===0);
   return {name:'practice-session-'+bpm+'-countin'+countInBars,bpm,countInBars,sampleRate:context.sampleRate,scheduled,recordedClicks,measured,plan:{duration:plan.duration,notes:plan.notes.length,clicks:plan.clicks.length}};
  }finally{player.stop();window.AudioContext=Previous;}
 }
 cases.push(await direct());
 cases.push(await session(120,0));
 cases.push(await session(240,1));
 return {status:'measured',scope:'Real SF3 AudioWorklet and oscillator samples on separate capture inputs, both muted after capture; no microphone; threshold onset includes sample attack shape.',cases};
};`;
app.whenReady().then(async()=>{
 const csp=/http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(fs.readFileSync(path.join(base,'index.html'),'utf8'))?.[1];
 await build({stdin:{contents:source,resolveDir:base},bundle:true,format:'iife',platform:'browser',outfile:path.join(output,'probe.js')});
 fs.cpSync(path.join(base,'public/audio'),path.join(output,'audio'),{recursive:true});fs.cpSync(path.join(base,'public/soundfonts'),path.join(output,'soundfonts'),{recursive:true});
 fs.writeFileSync(path.join(output,'recorder.js'),recorder);
 fs.writeFileSync(path.join(output,'index.html'),'<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><script src="probe.js"></script>');
 win=new BrowserWindow({show:false,width:700,height:500,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,backgroundThrottling:false}});
 const requests=[],errors=[];win.webContents.session.setPermissionRequestHandler((_c,p,cb)=>{errors.push('Unexpected permission '+p);cb(false);});
 win.webContents.session.webRequest.onBeforeRequest((details,cb)=>{let allowed=false;if(details.url.startsWith('file:')){const relative=path.relative(output,fileURLToPath(details.url));allowed=relative&&!relative.startsWith('..')&&!path.isAbsolute(relative);}if(!allowed)requests.push(details.url);cb({cancel:!allowed});});
 win.webContents.on('console-message',event=>{log('CONSOLE',event.message);if(event.level==='error'||event.level===3)errors.push(event.message);});
 await win.loadFile(path.join(output,'index.html'));
 const result=await win.webContents.executeJavaScript('runSyncQA()',true);
 fs.writeFileSync(path.join(output,'report.json'),JSON.stringify({...result,errors,requests,electron:process.versions.electron,output},null,2));
 console.log(JSON.stringify(result));clearTimeout(watchdog);win.destroy();app.exit(0);
}).catch(error=>{log('FAILED',error.stack||error);fs.writeFileSync(path.join(output,'report.json'),JSON.stringify({status:'failed',error:error.stack||String(error)},null,2));clearTimeout(watchdog);win?.destroy();app.exit(1);});
