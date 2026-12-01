'use strict';
require('../desktop/log-stream-errors.cjs').installEpipeGuards([process.stdout,process.stderr]);
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),query=s=>`document.querySelector(${JSON.stringify(s)})`;
// Measure an audible attack, independent of the first near-silent sample and
// of stronger peaks from vibrato later in a sustained wind note.
function attackSample(data,expected,sampleRate,{threshold=.35,lookBack=.045,lookAhead=.12}={}){
 const width=Math.round(sampleRate*.005),hop=Math.max(1,Math.round(sampleRate*.001));
 const from=Math.max(0,Math.round(expected-sampleRate*lookBack)-Math.floor(width/2)),to=Math.min(data.length-width,Math.round(expected+sampleRate*lookAhead));
 const levels=[];
 for(let offset=from;offset<=to;offset+=hop){let sum=0;for(let i=offset;i<offset+width;i++)sum+=data[i]**2;levels.push(Math.sqrt(sum/width));}
 const peak=Math.max(0,...levels);
 if(peak<1e-5)return null;
 const pos=levels.findIndex(value=>value>=threshold*peak);
 return from+pos*hop+Math.floor(width/2);
}

async function runPlaybackSync026({win,app,dialog}){
 const argument=name=>process.argv.find(x=>x.startsWith(name+'='))?.slice(name.length+1);
 const output=path.resolve(argument('--smoke-out'));
 const report={status:'running',version:app.getVersion(),packaged:app.isPackaged,executable:process.execPath,started:new Date().toISOString(),cases:[],errors:[],requests:[],permissions:[],scope:'Actual application Spelen, actual SF3 worklet and oscillator audio captured on an independent AudioWorklet with absolute frame numbers; shared muted destination, no microphone. The capture tap is attached only at the product native connect call.'};
 const record=()=>fs.writeFile(path.join(output,'playback-sync026-report.json'),JSON.stringify(report,null,2));
 const evaluate=code=>win.webContents.executeJavaScript(code,true),opening=[];
 const originalOpen=dialog.showOpenDialog;dialog.showOpenDialog=async()=>({canceled:false,filePaths:[opening.shift()]});
 const onConsole=event=>{if(event.level==='error'||event.level===3)report.errors.push(event.message);};win.webContents.on('console-message',onConsole);
 win.webContents.session.webRequest.onBeforeRequest((details,callback)=>{const external=/^(https?|wss?):/.test(details.url);if(external)report.requests.push(details.url);callback({cancel:external});});
 win.webContents.session.setPermissionRequestHandler((_c,p,cb)=>{report.permissions.push(p);cb(false);});
 async function until(expression,label,timeout=25000){const limit=Date.now()+timeout;do{const value=await evaluate(expression);if(value)return value;await wait(40);}while(Date.now()<limit);throw Error(label+' not reached');}
 async function click(selector){const point=await until(`(()=>{const n=${query(selector)};if(!n||n.disabled)return; n.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});const r=n.getBoundingClientRect();return r.width&&r.height?{x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}:null;})()`,selector);for(const type of['mousePressed','mouseReleased'])await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type,...point,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1});}
 const action=name=>click(`[data-action=${JSON.stringify(name)}]`);
 try{
  win.setContentSize(1440,960);win.webContents.setBackgroundThrottling(false);win.webContents.debugger.attach('1.3');await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
  await until(`Boolean(${query('[data-action="open-project"]')})`,'Start page');
  const rate=argument('--sync-rate')||'default',instrument=Number(argument('--sync-instrument')||13),pitch=Number(argument('--sync-pitch')||72),bpm=Number(argument('--sync-bpm')||120),countInBars=Number(argument('--sync-countin')||0),loops=Number(argument('--sync-loops')||1),workMs=Number(argument('--sync-work-ms')||0),bankDelayMs=Number(argument('--sync-bank-delay-ms')||0),stallMs=Number(argument('--sync-stall-ms')||0),noteBeats=Number(argument('--sync-note-beats')||.10);
  const nextTempo=Number(argument('--sync-next-tempo')||bpm),tempoPercent=Number(argument('--sync-tempo-percent')||100);
  report.parameters={rate,instrument,pitch,bpm,countInBars,loops,workMs,bankDelayMs,stallMs,noteBeats,nextTempo,tempoPercent};
  await evaluate(`(()=>{
   const NativeAudio=window.AudioContext,NativeWorklet=window.AudioWorkletNode;
   const qa=window.sync026={runs:[],schedule:[],clicks:[],messages:[],workMs:${workMs}};
   window.AudioContext=class extends NativeAudio{
    constructor(options){super(${rate==='default'?'options':JSON.stringify({sampleRate:Number(rate)})});
     const context=this,row={rate:this.sampleRate,blocks:[],closed:false,baseLatency:this.baseLatency,outputLatency:this.outputLatency};qa.runs.push(row);this.qa=row;
     this.syncReady=(async()=>{await this.audioWorklet.addModule(new URL('audio/gc-sync-recorder-qa.js',document.baseURI).href);const recorder=new NativeWorklet(this,'gc-sync-recorder-qa',{numberOfInputs:2,numberOfOutputs:1,outputChannelCount:[1],processorOptions:{batch:8}}),mute=NativeAudio.prototype.createGain.call(this);mute.gain.value=0;this.syncMerger=recorder;recorder.connect(mute);mute.connect(this.destination);recorder.port.onmessage=event=>row.blocks.push(...event.data);})();
    }
    async resume(){await this.syncReady;return super.resume();}
    createGain(){const gain=super.createGain(),context=this,connect=gain.connect.bind(gain);gain.connect=(dest,...args)=>{if(dest!==context.destination)return connect(dest,...args);const mute=NativeAudio.prototype.createGain.call(context);mute.gain.value=0;connect(mute);mute.connect(dest);return dest;};return gain;}
    createOscillator(){const node=super.createOscillator(),context=this,connect=node.connect.bind(node),start=node.start.bind(node);node.connect=(dest,...args)=>{const value=connect(dest,...args);connect(context.syncMerger,0,1);return value;};node.start=time=>{qa.clicks.push({time,contextTime:context.currentTime});start(time);};return node;}
    createBufferSource(){const node=super.createBufferSource(),context=this,connect=node.connect.bind(node),start=node.start.bind(node);node.connect=(dest,...args)=>{const value=connect(dest,...args);connect(context.syncMerger,0,1);return value;};node.start=(time,...args)=>{qa.clicks.push({time,contextTime:context.currentTime});start(time,...args);};return node;}
    async close(){this.qa.closed=true;return super.close();}
   };
   window.AudioWorkletNode=class extends NativeWorklet{
    constructor(context,name,options){super(context,name,options);const node=this,connect=node.connect.bind(node);let tapped=false;
     this.port.addEventListener('message',event=>{for(const m of Array.isArray(event.data)?event.data:[event.data])if(Number.isFinite(m?.currentTime))qa.messages.push({time:m.currentTime,contextTime:context.currentTime,type:m.type,event:m.data?.type,midi:m.data?.data?.midiNote});});this.port.start();
     const post=this.port.postMessage.bind(this.port);this.port.postMessage=(data,...args)=>{if(data?.type==='midiMessage'){qa.schedule.push({contextTime:context.currentTime,data});if(${stallMs}&&!qa.stallScheduled&&data.data?.messageData?.[0]===144){qa.stallScheduled=true;setTimeout(()=>{qa.stallAt=context.currentTime;const until=performance.now()+${stallMs};while(performance.now()<until){};qa.stallEnd=context.currentTime;},300);}}if(${bankDelayMs}&&data?.type==='soundBankManager'&&data.data?.type==='addSoundBank'){setTimeout(()=>post(data,...args),${bankDelayMs});return;}post(data,...args);};
     node.connect=(dest,...args)=>{const value=connect(dest,...args);if(!tapped&&(args[0]===undefined||args[0]===0)){tapped=true;connect(context.syncMerger,0,0);qa.synthConnectedAt=context.currentTime;}return value;};
    }
   };
   if(qa.workMs){qa.work=setInterval(()=>{const until=performance.now()+qa.workMs;while(performance.now()<until){}},180);}
   return true;
  })()`);
  const fixture={title:'Playback synchronization QA',key:'C',mode:'major',tempo:bpm,tempoMap:[{beat:0,bpm}],measures:[0,4].map((start,index)=>({start,length:4,numerator:4,denominator:4,label:String(index+1)})),parts:[{id:'g',name:'Gitaar',instrument:'guitar',tuning:[40,45,50,55,59,64],notes:Array.from({length:8},(_,index)=>({beat:index,duration:noteBeats,midi:pitch,voice:'1'})),chords:[]}],warnings:[]};
  if(nextTempo!==bpm)fixture.tempoMap.push({beat:4,bpm:nextTempo});
  const seed={kind:'guitarist-companion',version:1,score:fixture,partId:'g',settings:{mode:'original',notation:'both',maxFret:24,tempo:bpm},practice:{firstMeasure:1,lastMeasure:2,bpm,tempoPercent,followTempo:true,loops,instrumentProgram:instrument,instrumentPreset:`0:0:${instrument}:0`,mode:'score',click:true,backing:true,countInBars}};
  const expectedPlan=require('./feedback-024-runtime.cjs').planPractice(fixture,seed.practice);
  const sourceFile=path.join(output,'sync026-source.guitarist');await fs.writeFile(sourceFile,JSON.stringify(seed));opening.push(sourceFile);
  await action('open-project');await until(`${query('#workspace .workspace-title h1')}?.textContent===${JSON.stringify(fixture.title)}`,'Fixture opened');await action('ribbon:practice');
  await action('transport-play');await until('sync026.runs.length===1','Audio started');
  await until('sync026.runs[0].closed','Playback completion',45000);await wait(150);
  const capture=await evaluate('(()=>{clearInterval(sync026.work);return sync026;})()');
  const sampleRate=capture.runs[0].rate,blocks=capture.runs[0].blocks;
  const length=blocks.at(-1)?blocks.at(-1).frame+128:0,a=new Float32Array(length),b=new Float32Array(length);
  for(const block of blocks){a.set(block.a,block.frame);b.set(block.b,block.frame);}
  const firstSample=b.findIndex(value=>Math.abs(value)>1e-5),firstNoteSample=a.findIndex(value=>Math.abs(value)>1e-5),firstClick=firstSample<0?null:{sample:firstSample};
  assert.ok(firstClick,'Captured metronome must have an attack');
  const expected=expectedPlan.notes.map(note=>firstClick.sample+Math.round((expectedPlan.countInDuration+note.time)*sampleRate));
  const measured=expected.map((sample,index)=>{
   const midi=expectedPlan.notes[index].midi;
   const note=attackSample(a,sample,sampleRate);
   const click=attackSample(b,sample,sampleRate,{lookBack:.02,lookAhead:.02});
   return {index,midi,note,click,deltaMs:note!==null&&click!==null?(note-click)/sampleRate*1000:null};
  });
  const midiAttacks=capture.schedule.filter(({data})=>(data.data?.messageData?.[0]&240)===144&&data.data.messageData[2]>0);
  const renderedAttacks=capture.messages.filter(event=>event.event==='noteOn');
  const frameErrors=renderedAttacks.map(({time},i)=>Math.round(time*sampleRate)-Math.round(midiAttacks[i]?.data.data.options.time*sampleRate));
  report.cases.push({name:'Actual application Spelen and AudioWorklet sample capture',status:'measured',parameters:report.parameters,sampleRate,blocks:capture.runs[0].blocks.length,samples:a.length,firstClick,firstNoteSample,firstDeltaMs:measured[0]?.deltaMs,measured,clocks:{messages:capture.messages,clicks:capture.clicks,synthConnectedAt:capture.synthConnectedAt,midiSchedule:capture.schedule,stallAt:capture.stallAt,stallEnd:capture.stallEnd,frameErrors},context:{...capture.runs[0],blocks:undefined}});
  assert.ok(measured.every(row=>row.note!==null&&row.click!==null),'Captured real note and click attacks for every sampled beat');
  assert.equal(renderedAttacks.length,expectedPlan.notes.length,'The synth actually started every score note.');
  assert.equal(midiAttacks.length,renderedAttacks.length);
  assert.ok(frameErrors.every(error=>error===0),`MIDI attacks must be executed on the requested sample frames, got ${frameErrors}`);
  assert.ok(measured.every(row=>Math.abs(row.deltaMs)<=25),'Every measured attack must stay within 25ms of its matching metronome pulse');
  assert.ok(Math.abs(report.cases[0].firstDeltaMs)<=25,'The first audible note matches the end of the performed count-in.');
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.requests,[]);assert.deepEqual(report.permissions,[]);report.cases[0].status='passed';report.status='passed';
 }catch(error){report.status='failed';report.failure=error.stack||error.message;throw error;}
 finally{dialog.showOpenDialog=originalOpen;win.webContents.removeListener('console-message',onConsole);if(win.webContents.debugger.isAttached())win.webContents.debugger.detach();report.finished=new Date().toISOString();await record();}
 return report.status==='passed'?0:1;
}
module.exports={runPlaybackSync026,attackSample};
