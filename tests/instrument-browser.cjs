'use strict';
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs');
const path=require('node:path');
const {fileURLToPath}=require('node:url');
const {build}=require('esbuild');
const base=path.resolve(__dirname,'..');
const output=path.join(base,'test-results/instruments-016',`browser-${Date.now()}`);
fs.mkdirSync(output,{recursive:true});
fs.writeFileSync(path.join(base,'test-results/instruments-016/browser-latest.json'),JSON.stringify({output},null,2));
const logFile=path.join(output,'browser.log');
fs.writeFileSync(logFile,'');
const log=(kind,message)=>fs.appendFileSync(logFile,`${new Date().toISOString()} ${kind} ${message}\n`);
app.setPath('userData',path.join(output,'profile'));
app.setPath('sessionData',path.join(output,'profile'));
app.disableHardwareAcceleration();
let win;
const watchdog=setTimeout(()=>{log('TIMEOUT','Browser/audio probe exceeded90seconds.');app.exit(2);},90000);
const source=`import{createInstrumentPlayer}from'./src/instrument-audio.mjs';
import{PLAYBACK_PRESETS}from'./src/instruments.mjs';
const assert=(condition,message)=>{if(!condition)throw Error(message)};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
window.runAudioQA=async()=>{
  await WebAssembly.compile(new Uint8Array([0,97,115,109,1,0,0,0]));
  let javaScriptEvalBlocked=false;
  try{new Function('return 1')();}catch{javaScriptEvalBlocked=true;}
  assert(javaScriptEvalBlocked,'The instrument permission also enabled general JavaScript evaluation');
  window.instrumentQAProgress={stage:'creating-audio-context',cases:[]};
  const context=new AudioContext({sampleRate:44100});
  const analyser=context.createAnalyser();analyser.fftSize=2048;
  const mute=context.createGain();mute.gain.value=0;
  analyser.connect(mute);mute.connect(context.destination);
  await context.resume();assert(context.state==='running','AudioContext is not running');
  let player;
  const cases=[];
  const capture=async(preset,pitches,label)=>{
    window.instrumentQAProgress.stage=label;
    player.setProgram(preset);
    await wait(55);
    const instrument=player.instrument,channel=instrument.isDrum?9:0;
    const snapshot=await player.synth.getSnapshot(),patch=snapshot.midiChannels[channel].patch;
    assert(patch&&patch.program===instrument.program&&patch.bankMSB===instrument.bankMSB&&patch.bankLSB===instrument.bankLSB&&patch.isDrum===instrument.isDrum,label+': wrong bank/program/drum channel');
    const onset=context.currentTime+.14,duration=.4;
    for(const midi of pitches)player.schedule({midi,velocity:.7},onset,duration);
    const data=new Float32Array(analyser.fftSize),freq=new Float32Array(analyser.frequencyBinCount);
    let peak=0,energy=0,samples=0,voiceCount=0,preEnergy=0,preSamples=0,centroid=0,frames=0;
    const spectrum=new Array(64).fill(0),started=performance.now();
    while(context.currentTime<onset+duration+.08){
      assert(performance.now()-started<4000,label+': audio clock stalled');
      analyser.getFloatTimeDomainData(data);
      assert(data.every(Number.isFinite),label+': non-finite samples');
      const now=context.currentTime;
      if(now<onset-.04){for(const sample of data){preEnergy+=sample*sample;preSamples++;}}
      if(now>onset+.04&&now<onset+duration){
        for(const sample of data){energy+=sample*sample;peak=Math.max(peak,Math.abs(sample));samples++;}
        voiceCount=Math.max(voiceCount,player.synth.voiceCount);
        analyser.getFloatFrequencyData(freq);
        let weight=0,weighted=0;
        for(let i=1;i<freq.length;i++){
          const amplitude=Number.isFinite(freq[i])?10**(freq[i]/20):0;
          weight+=amplitude;weighted+=amplitude*i*context.sampleRate/analyser.fftSize;
          spectrum[Math.min(63,Math.floor(i*64/freq.length))]+=amplitude;
        }
        if(weight)centroid+=weighted/weight;
        frames++;
      }
      await wait(10);
    }
    const rms=Math.sqrt(energy/Math.max(1,samples)),preRms=Math.sqrt(preEnergy/Math.max(1,preSamples));
    assert(rms>1e-6&&peak>1e-5,label+': no actual sampled audio');
    if(!cases.length)assert(preRms<1e-7,'A future scheduled note sounded before its WebAudio onset');
    const total=spectrum.reduce((a,b)=>a+b,0)||1;
    const result={label,preset:instrument.id,name:instrument.name,channel,patch,pitches,rms,peak,preRms,voiceCount,centroidHz:centroid/Math.max(1,frames),spectrum:spectrum.map(x=>x/total),status:'passed'};
    cases.push(result);window.instrumentQAProgress.cases=cases;
    console.info('INSTRUMENT_QA_CASE '+JSON.stringify({...result,spectrum:undefined}));return result;
  };
  try{
    window.instrumentQAProgress.stage='loading-sf3-audio-worklet';
    player=await createInstrumentPlayer(context,analyser,24);
    await capture(24,[60],'nylon-guitar');
    const chord=await capture(24,[48,55,60,64,67],'guitar-five-note-chord');
    assert(chord.voiceCount>=5,'The five-note chord was reduced to a monophonic sound');
    await capture(65,[60],'alto-saxophone');
    await capture(13,[72],'xylophone');
    await capture(43,[40],'double-bass-arco');
    const variant=PLAYBACK_PRESETS.find(p=>!p.isDrum&&(p.bankMSB||p.bankLSB)&&p.program===24)??PLAYBACK_PRESETS.find(p=>!p.isDrum&&(p.bankMSB||p.bankLSB));
    assert(variant,'No bank variant exists in the catalog');
    await capture(variant.id,[60],'exact-bank-variant');
    await capture('0:0:0:1',[36,38,42],'standard-drums');
    await capture('0:0:56:1',[48,53,60],'marching-snare-actual-keys');
    const guitar=cases[0],sax=cases[2];
    const spectralDistance=Math.sqrt(guitar.spectrum.reduce((sum,x,i)=>sum+(x-sax.spectrum[i])**2,0));
    assert(spectralDistance>.02,'Guitar and alto sax produced indistinguishable spectra');
    player.stop();player.stop();
    await wait(180);
    const afterStop=new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(afterStop);
    const stopRms=Math.sqrt(afterStop.reduce((sum,x)=>sum+x*x,0)/afterStop.length);
    assert(stopRms<1e-7,'Stopping left sampled audio connected');
    player=await createInstrumentPlayer(context,analyser,24);
    await capture(24,[60],'restart-with-cloned-cached-soundbank');
    player.stop();player=null;
    const closed=new AudioContext(),closedGain=closed.createGain();
    const pending=createInstrumentPlayer(closed,closedGain,24);await closed.close();
    let closeRejected=false;try{await pending;}catch{closeRejected=true;}
    assert(closeRejected,'A stopped context still created a live instrument sampler');
    return {status:'passed',webAssemblyAllowed:true,javaScriptEvalBlocked,contextState:context.state,sampleRate:context.sampleRate,outputGain:mute.gain.value,cases,spectralDistance,stopRms,restart:true,closedContextRejected:true};
  }finally{try{player?.stop();}finally{await context.close();}}
};`;

app.whenReady().then(async()=>{
  const csp=/http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(fs.readFileSync(path.join(base,'index.html'),'utf8'))?.[1];
  if(!csp)throw Error('Application CSP was not found.');
  await build({stdin:{contents:source,resolveDir:base},bundle:true,format:'iife',platform:'browser',outfile:path.join(output,'probe.js')});
  fs.cpSync(path.join(base,'public/audio'),path.join(output,'audio'),{recursive:true});
  fs.cpSync(path.join(base,'public/soundfonts'),path.join(output,'soundfonts'),{recursive:true});
  fs.writeFileSync(path.join(output,'index.html'),`<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><title>Instrument WebAudio QA</title><script src="probe.js"></script>`);
  win=new BrowserWindow({show:false,width:800,height:600,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,backgroundThrottling:false}});
  const requests=[];
  win.webContents.session.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
  win.webContents.session.webRequest.onBeforeRequest((details,callback)=>{
    let allowed=false;
    if(details.url.startsWith('file:')){const relative=path.relative(output,fileURLToPath(details.url));allowed=relative&&!relative.startsWith('..')&&!path.isAbsolute(relative);}
    requests.push({url:details.url,allowed});callback({cancel:!allowed});
  });
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('console-message',details=>log('RENDERER',JSON.stringify({level:details.level,message:details.message,lineNumber:details.lineNumber,sourceId:details.sourceId})));
  win.webContents.on('render-process-gone',(_event,details)=>log('PROCESS',JSON.stringify(details)));
  await win.loadFile(path.join(output,'index.html'));
  log('START','Actual Electron renderer loaded with application CSP.');
  const result=await Promise.race([win.webContents.executeJavaScript('window.runAudioQA()',true),new Promise((_,reject)=>setTimeout(()=>reject(Error('Audio worklet probe timed out after60seconds')),60000))]);
  fs.writeFileSync(path.join(output,'report.json'),JSON.stringify({...result,csp,requests,electron:process.versions.electron,chrome:process.versions.chrome,scope:'Actual AudioContext/AudioWorklet sampler path, muted after analysis; no microphone requested; this does not claim subjective timbre quality.'},null,2));
  log('PASSED',`${result.cases.length} real browser audio cases`);
  clearTimeout(watchdog);win.destroy();app.exit(0);
}).catch(error=>{
  log('FAILED',error.stack??String(error));
  fs.writeFileSync(path.join(output,'report.json'),JSON.stringify({status:'failed',error:error.stack??String(error)},null,2));
  clearTimeout(watchdog);try{win?.destroy();}finally{app.exit(1);}
});
