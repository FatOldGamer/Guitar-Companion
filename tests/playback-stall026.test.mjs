import test from 'node:test';
import assert from 'node:assert/strict';
import {PracticeSession,planPractice} from '../src/practice.mjs';

// The audio clock is independent of JavaScript timers. Advancing it without
// advancing mocked timers models a busy renderer, not a slow audio device.
function clockedAudio(){
  const previous=Object.getOwnPropertyDescriptor(globalThis,'AudioContext'),contexts=[];
  const parameter=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){},linearRampToValueAtTime(){}});
  class Context{
    constructor(){this.currentTime=0;this.sampleRate=48000;this.state='suspended';this.destination={};this.sources=[];contexts.push(this);}
    async resume(){this.state='running';}
    async suspend(){this.state='suspended';}
    async close(){this.state='closed';}
    createGain(){return {gain:parameter(),connect(){},disconnect(){}};}
    createBuffer(channels,length,sampleRate){const data=Array.from({length:channels},()=>new Float32Array(length));return {sampleRate,length,duration:length/sampleRate,numberOfChannels:channels,getChannelData:index=>data[index],copyToChannel:(values,index,offset=0)=>data[index].set(values,offset)};}
    source(kind){const context=this;return {kind,buffer:null,frequency:parameter(),connect(destination){this.destination=destination;},disconnect(){},start(onset=0,offset=0,duration){context.sources.push({kind,onset,issuedAt:context.currentTime,offset,duration,buffer:this.buffer,destination:this.destination});},stop(){}};}
    createOscillator(){return this.source('oscillator');}
    createBufferSource(){return this.source('buffer');}
  }
  Object.defineProperty(globalThis,'AudioContext',{configurable:true,value:Context});
  return {contexts,restore(){if(previous)Object.defineProperty(globalThis,'AudioContext',previous);else delete globalThis.AudioContext;}};
}

test('a silent 6/8 measure advances the visual clock and ends without opening an instrument or playing a click',async t=>{
  t.mock.timers.enable({apis:['setInterval']});
  const audio=clockedAudio(), frames=[], errors=[];
  let instruments=0, completed=0;
  const session=new PracticeSession({instrumentFactory:async()=>{instruments++;}});
  const score={tempo:120,measures:[0,3].map(start=>({start,length:3,numerator:6,denominator:8})),
    parts:[{id:'g',instrument:'guitar',notes:[],chords:[]},{id:'d',instrument:'drums',notes:[{beat:3,duration:.5,midi:38}],chords:[]}]};
  const plan=planPractice(score,{scope:'all',firstMeasure:1,lastMeasure:1});
  try{
    assert.equal(plan.duration,1.5);
    assert.equal(plan.notes.length,0);
    assert.equal(await session.start(plan,{click:true,liveMetronome:true,onTick:frame=>frames.push(frame),
      onComplete:()=>completed++,onError:error=>errors.push(error)}),true);
    const [context]=audio.contexts;
    for (const time of [.1,.4,.7]){context.currentTime=time;t.mock.timers.tick(16);}
    session.changeMetronome(false);
    session.changeMetronome(true);
    for (const time of [1,1.3,1.55]){context.currentTime=time;t.mock.timers.tick(16);}
    assert.ok(frames.every((frame,index)=>frame.measure===1&&(!index||frame.beat>frames[index-1].beat)));
    assert.ok(frames.at(-1).beat>2.9);
    assert.equal(context.sources.length,0);
    assert.equal(instruments,0);
    context.currentTime=1.6;t.mock.timers.tick(16);
    assert.equal(completed,1);
    assert.equal(frames.at(-1),null);
    assert.deepEqual(errors,[]);
  }finally{session.stop();audio.restore();}
});

test('a silent opening measure stays quiet and the score metronome resumes at the next sounding measure',async t=>{
  t.mock.timers.enable({apis:['setInterval']});
  const audio=clockedAudio(), frames=[], notes=[];
  const session=new PracticeSession({instrumentFactory:async()=>({schedule(note,onset){notes.push({onset,midi:note.midi});},stop(){}})});
  const score={tempo:120,measures:[{start:0,length:.5,numerator:6,denominator:8},{start:.5,length:3,numerator:6,denominator:8}],
    parts:[{id:'g',instrument:'guitar',notes:[{beat:.5,duration:1,midi:60}],chords:[]}]};
  const plan=planPractice(score,{beatRange:{start:0,tail:true}});
  try{
    assert.equal(await session.start(plan,{click:true,onTick:frame=>frames.push(frame)}),true);
    const [context]=audio.contexts;
    assert.deepEqual(notes,[{onset:.33,midi:60}]);
    assert.deepEqual(clickOnsets(context).map(time=>Math.round(time*1000)),[330,580,830]);
    for(const time of [.1,.2,.34]){context.currentTime=time;t.mock.timers.tick(16);}
    assert.deepEqual(frames.map(frame=>frame.measure),[1,1,2]);
    assert.ok(frames[1].beat>frames[0].beat);
    assert.ok(Math.abs(clickOnsets(context)[0]-notes[0].onset)<.001);
  }finally{session.stop();audio.restore();}
});

test('pause freezes countdown, playback cursor and queued music on the same audio clock',async t=>{
  t.mock.timers.enable({apis:['setInterval']});
  const audio=clockedAudio(), notes=[], frames=[], mixes=[];
  const session=new PracticeSession({instrumentFactory:async(_context,_destination,_program,options)=>{
    assert.equal(options.activePartId,'g');
    assert.deepEqual(options.mix.g,{volume:140,muted:true});
    return {schedule(note,onset){notes.push({midi:note.midi,onset});},
      setPartMix(partId,settings){mixes.push([partId,settings]);},stop(){}};
  }});
  const score={tempo:120,measures:[{start:0,length:4,numerator:4,denominator:4}],
    parts:[{id:'g',instrument:'guitar',notes:[{beat:0,duration:2,midi:60},{beat:3,duration:1,midi:64}],chords:[]}]};
  const plan=planPractice(score,{partId:'g',lastMeasure:1,countInBars:1});
  try {
    assert.equal(await session.start(plan,{mix:{g:{volume:140,muted:true}},onTick(frame){frames.push(frame);}}),true);
    const context=audio.contexts[0];
    for(const time of [.1,.6]){context.currentTime=time;t.mock.timers.tick(16);}
    assert.equal(frames.at(-1).remainingPulses,3);
    assert.equal(await session.pause(),true);
    assert.equal(session.paused,true);
    assert.equal(context.state,'suspended');
    const tickCount=frames.length,queuedClicks=clickOnsets(context);
    t.mock.timers.tick(3200);
    assert.equal(frames.length,tickCount);
    assert.deepEqual(clickOnsets(context),queuedClicks);
    session.changePartMix('g',{muted:false,pan:25});
    assert.deepEqual(mixes.at(-1),['g',{volume:140,muted:false,pan:25}]);
    assert.equal(await session.resume(),true);
    assert.equal(session.paused,false);
    assert.equal(context.state,'running');
    assert.equal(frames.at(-1).remainingPulses,3);

    for(const time of [1.1,1.6,2.1]){context.currentTime=time;t.mock.timers.tick(16);}
    assert.equal(frames.at(-1).measure,1);
    assert.equal(await session.pause(),true);
    const playhead=frames.at(-1);
    t.mock.timers.tick(3200);
    assert.equal(frames.at(-1),playhead);
    assert.equal(await session.resume(),true);
    assert.equal(frames.at(-1).time,playhead.time);
    for(const time of [2.6,3.1,3.6,4.1]){context.currentTime=time;t.mock.timers.tick(16);}
    assert.equal(notes.length,2);
    assert.ok(Math.abs(notes[0].onset-2.08)<1e-8);
    assert.equal(notes[1].onset-notes[0].onset,1.5);
    assert.equal(clickOnsets(context).length,8);
  }finally{session.stop();audio.restore();}
});

test('track changes made while samples load apply before the first scheduled note',async t=>{
  t.mock.timers.enable({apis:['setInterval']});
  const audio=clockedAudio(), events=[];
  let ready;
  const promise=new Promise(resolve=>{ready=resolve;});
  const session=new PracticeSession({instrumentFactory:()=>promise});
  const score={tempo:120,measures:[{start:0,length:4,numerator:4,denominator:4}],parts:[
    {id:'g',instrument:'guitar',notes:[{beat:0,duration:1,midi:60}],chords:[]},
    {id:'t',name:'Trombone',program:57,notes:[{beat:0,duration:1,midi:57}],chords:[]},
  ]};
  const plan=planPractice(score,{partId:'g',scope:'all',lastMeasure:1});
  const mix={t:{volume:80,muted:false}};
  try {
    const starting=session.start(plan,{mix});
    await Promise.resolve();
    assert.equal(await session.pause(),false);
    session.changePartMix('t',{muted:true});
    session.changePartProgram('t',56);
    ready({setPartMix(id,settings){events.push(['mix',id,settings]);},setPartProgram(id,preset){events.push(['program',id,preset]);},
      schedule(note){events.push(['note',note.partId]);},stop(){}});
    assert.equal(await starting,true);
    assert.deepEqual(mix,{t:{volume:80,muted:false}});
    assert.deepEqual(events,[['program','t',56],['mix','t',{volume:80,muted:true}],['note','g'],['note','t']]);
  }finally{session.stop();audio.restore();}
});

test('the running metronome toggles already scheduled score clicks, independently of the count-in and notes',async t=>{
  t.mock.timers.enable({apis:['setInterval']});
  const audio=clockedAudio(),frames=[],notes=[];
  const session=new PracticeSession({instrumentFactory:async()=>({schedule(_note,onset){notes.push(onset);},stop(){}})});
  const score={tempo:120,key:'C',measures:[{start:0,length:2,numerator:2,denominator:4}],parts:[{id:'g',instrument:'guitar',notes:[{beat:0,duration:.5,midi:60},{beat:1,duration:.5,midi:64}],chords:[]}]};
  const plan=planPractice(score,{countInBars:1});
  try{
    assert.equal(await session.start(plan,{click:false,liveMetronome:true,onTick:frame=>frames.push(frame)}),true);
    const run=session.active,{context,master,metronomeGain}=run;
    assert.equal(metronomeGain.gain.value,0);
    context.currentTime=.2;t.mock.timers.tick(16);
    assert.equal(frames.at(-1).metronome.countIn,true);
    assert.deepEqual(context.sources.map(source=>source.destination),[master,master,metronomeGain]);
    session.changeMetronome(true);
    assert.equal(metronomeGain.gain.value,1);
    context.currentTime=.7;t.mock.timers.tick(16);
    assert.equal(context.sources.at(-1).destination,metronomeGain);
    context.currentTime=1.1;t.mock.timers.tick(16);
    assert.equal(frames.at(-1).metronome.countIn,false);
    session.changeMetronome(false);
    assert.equal(metronomeGain.gain.value,0);
    context.currentTime=1.2;t.mock.timers.tick(16);
    assert.equal(frames.at(-1).metronome,null);
    session.changeMetronome(true);
    context.currentTime=1.25;t.mock.timers.tick(16);
    assert.equal(frames.at(-1).metronome.countIn,false);
    assert.equal(metronomeGain.gain.value,1);
    assert.equal(session.active,run);
    assert.equal(context.state,'running');
    assert.equal(notes.length,2);
    assert.ok(Math.abs(notes[1]-notes[0]-.5)<1e-10);
  }finally{session.stop();audio.restore();}
});

function clickOnsets(context){
  const onsets=[];
  for(const source of context.sources){
    if(source.kind==='oscillator'){onsets.push(source.onset);continue;}
    if(!source.buffer)continue;
    // Read actual non-silent regions from a rendered click buffer as well as
    // individual oscillator starts; do not require a particular implementation.
    const rate=source.buffer.sampleRate,data=source.buffer.getChannelData(0);
    const first=Math.floor((source.offset??0)*rate),end=source.duration===undefined?data.length:Math.min(data.length,first+Math.ceil(source.duration*rate));
    let lastActive=-Infinity;
    for(let index=first;index<end;index++)if(Math.abs(data[index])>1e-7){
      if(index-lastActive>rate*.01)onsets.push(source.onset+(index-first)/rate);
      lastActive=index;
    }
  }
  return onsets.sort((a,b)=>a-b);
}

for(const loops of [610,null])test(loops===null?'unbounded playback keeps looping past ten minutes until stopped':'a long finite session plays its exact repeat count and completes',async t=>{
  t.mock.timers.enable({apis:['setInterval']});
  const audio=clockedAudio(),notes=[],errors=[];
  let frame,completed=0;
  const session=new PracticeSession({instrumentFactory:async context=>({
    schedule(_note,onset){notes.push({onset,issuedAt:context.currentTime});},stop(){},
  })});
  const score={tempo:120,measures:[{start:0,length:2,numerator:2,denominator:4}],
    parts:[{id:'g',instrument:'guitar',notes:[{beat:0,duration:.5,midi:60},{beat:1,duration:.5,midi:64}],chords:[]}]};
  const plan=planPractice(score,{loops,countInBars:1,streamRepeats:true});
  try{
    assert.equal(await session.start(plan,{click:true,onTick:value=>{frame=value;},onError:error=>errors.push(error),onComplete:()=>{completed++;}}),true);
    const context=audio.contexts[0];
    const advance=target=>{
      while(context.currentTime<target){
        context.currentTime=Math.min(target,context.currentTime+.125);
        t.mock.timers.tick(16);
      }
    };
    advance(2);
    const start=notes[0].onset;
    advance(start+609.25);
    assert.equal(frame.loop,610);
    assert.equal(frame.measure,1);
    assert.ok(Math.abs(frame.beat-.5)<1e-9);
    assert.equal(await session.pause(),true);
    const frozen=frame,queued=notes.length;
    t.mock.timers.tick(1000);
    assert.equal(frame,frozen);
    assert.equal(notes.length,queued);
    assert.equal(await session.resume(),true);
    assert.equal(frame.loop,610);

    advance(start+(loops===null?612.25:610.05));
    assert.deepEqual(errors,[]);
    if(loops===null){
      assert.equal(context.state,'running');
      assert.equal(frame.loop,613);
      assert.equal(completed,0);
      session.stop();
    }else{
      assert.equal(completed,1);
      assert.equal(notes.length,1220);
    }
    assert.equal(context.state,'closed');
    const clicks=clickOnsets(context);
    assert.equal(clicks.length,notes.length+2,'The two count-in clicks play only once.');
    for(const [index,{onset,issuedAt}] of notes.entries()){
      assert.ok(issuedAt<=onset+1/context.sampleRate);
      assert.ok(Math.abs(onset-(start+index/2))<1e-8,'The musical pulse does not drift at a loop boundary.');
      assert.ok(Math.abs(clicks[index+2]-onset)<.0001,'Metronome and note share the same clock.');
    }
    const stopped=notes.length;
    advance(context.currentTime+1);
    assert.equal(notes.length,stopped);
  }finally{session.stop();audio.restore();}
});

test('a renderer stall cannot drop a metronome beat or submit the matching note after its audio deadline',async t=>{
  t.mock.timers.enable({apis:['setInterval']});
  const audio=clockedAudio(),notes=[];
  const session=new PracticeSession({instrumentFactory:async context=>({
    schedule(note,onset,duration){notes.push({midi:note.midi,onset,duration,issuedAt:context.currentTime});},
    stop(){},
  })});
  const score={title:'Twee gelijke pulsen',key:'C',tempo:120,measures:[{start:0,length:2,numerator:2,denominator:4}],parts:[{id:'g',instrument:'guitar',notes:[{beat:0,duration:.8,midi:60},{beat:1,duration:.8,midi:64}],chords:[]}]};
  const plan=planPractice(score,{partId:'g',firstMeasure:1,lastMeasure:1});
  try{
    assert.equal(await session.start(plan,{listen:false,click:true,backing:true}),true);
    const context=audio.contexts[0],start=notes[0]?.onset;
    assert.ok(Number.isFinite(start),'The first note establishes the common audio epoch.');
    context.currentTime=.2;t.mock.timers.tick(16);
    // The second click/note belongs at 0.58 seconds. The renderer resumes at
    // 0.65 seconds, while the audio engine has continued through that deadline.
    context.currentTime=.65;t.mock.timers.tick(16);
    const actualClicks=clickOnsets(context),lateNotes=notes.filter(row=>row.issuedAt>row.onset+1/context.sampleRate);
    t.diagnostic(JSON.stringify({audioNow:context.currentTime,expectedClickAndNoteOnsets:plan.clicks.map(row=>start+row.time),actualClicks,notes,lateNotes}));
    assert.equal(notes.length,2,'Both written notes must reach the audio engine.');
    assert.equal(actualClicks.length,2,'The metronome must retain both written beats despite the renderer stall.');
    for(let index=0;index<2;index++)assert.ok(Math.abs(actualClicks[index]-(start+plan.clicks[index].time))<.005,'Clicks keep their planned sample-clock times.');
    assert.deepEqual(lateNotes,[],'Instrument attacks must already be scheduled before their audio deadlines.');
    assert.deepEqual(notes.map(row=>row.onset),plan.notes.map(row=>start+row.time),'The written note spacing stays unchanged.');
  }finally{session.stop();audio.restore();}
});

test('dense subdivisions retain all clicks instead of dropping future pulses after forty audio nodes',async()=>{
  const audio=clockedAudio(),session=new PracticeSession();
  const score={tempo:1000,key:'C',measures:[0,4].map(start=>({start,length:4,numerator:32,denominator:32})),parts:[{id:'g',instrument:'guitar',notes:[],chords:[]}]};
  try{
    const plan=planPractice(score,{mode:'metronome',firstMeasure:1,lastMeasure:2});
    assert.equal(plan.clicks.length,64);
    assert.equal(await session.start(plan,{backing:false,click:true}),true);
    const actual=clickOnsets(audio.contexts[0]);assert.equal(actual.length,64);
    actual.forEach((time,index)=>assert.ok(Math.abs(time-(.08+plan.clicks[index].time))<.0001));
  }finally{session.stop();audio.restore();}
});

test('a stall beyond the buffered interval stops cleanly instead of playing expired sustained notes late',async t=>{
  t.mock.timers.enable({apis:['setInterval']});
  const audio=clockedAudio(),notes=[],errors=[];
  const session=new PracticeSession({instrumentFactory:async context=>({schedule(note,onset){notes.push({onset,issuedAt:context.currentTime});},stop(){}})});
  const score={tempo:120,key:'C',measures:[{start:0,length:4,numerator:4,denominator:4}],parts:[{id:'g',instrument:'guitar',notes:[0,1,2,3].map(beat=>({beat,duration:.8,midi:60})),chords:[]}]};
  try{
    await session.start(planPractice(score),{click:true,onError:error=>errors.push(error.message)});
    const queued=notes.length;audio.contexts[0].currentTime=1.7;t.mock.timers.tick(16);
    assert.equal(errors.length,1);assert.match(errors[0],/te lang niet reageerde/);
    assert.equal(session.active,null);assert.equal(audio.contexts[0].state,'closed');
    assert.equal(notes.length,queued,'No expired attacks are moved onto a later beat.');
  }finally{session.stop();audio.restore();}
});

test('the playhead and the end of playback follow the heard output despite driver latency',async t=>{
  t.mock.timers.enable({apis:['setInterval']});
  const audio=clockedAudio(),frames=[],issued=[];
  const session=new PracticeSession({instrumentFactory:async()=>({schedule(_note,onset){issued.push(onset);},stop(){}})});
  const score={tempo:120,key:'C',measures:[{start:0,length:1,numerator:1,denominator:4}],parts:[{id:'g',instrument:'guitar',notes:[{beat:0,duration:1,midi:60}],chords:[]}]};
  try{
    await session.start(planPractice(score),{click:true,onTick:frame=>frames.push(frame)});
    const context=audio.contexts[0];
    let outputTime=.025;
    context.getOutputTimestamp=()=>({contextTime:outputTime,performanceTime:performance.now()});
    context.currentTime=.15;t.mock.timers.tick(16);
    assert.deepEqual(frames,[],'The rendered note is still buffered by the audio output.');
    assert.deepEqual(issued,[.08]);
    context.currentTime=.37;outputTime=.32;t.mock.timers.tick(16);
    assert.ok(Math.abs(frames.at(-1).beat-.48)<.01);
    assert.equal(frames.at(-1).length,1);
    context.currentTime=.61;outputTime=.56;t.mock.timers.tick(16);
    assert.equal(context.state,'running','Playback waits for the sound still in the driver buffer.');
    context.currentTime=.64;outputTime=.59;t.mock.timers.tick(16);
    assert.equal(context.state,'closed');
    assert.equal(frames.at(-1),null);
  }finally{session.stop();audio.restore();}
});

test('click offset keeps the score clock and backing attacks fixed while count-in and pulse indication move together',async t=>{
  t.mock.timers.enable({apis:['setInterval']});
  const audio=clockedAudio(),frames=[],notes=[];
  const score={tempo:120,key:'C',measures:[{start:0,length:1,numerator:1,denominator:4}],parts:[{id:'g',instrument:'guitar',notes:[{beat:0,duration:1,midi:60}],chords:[]}]};
  const session=new PracticeSession({instrumentFactory:async()=>({schedule(_note,onset){notes.push(onset);},stop(){}})});
  const plan=planPractice(score,{countInBars:1,clickOffsetMs:20});
  assert.throws(()=>planPractice(score,{clickOffsetMs:51}),/tikverschuiving/);
  assert.throws(()=>planPractice(score,{clickOffsetMs:-31}),/tikverschuiving/);
  try{
    await session.start(plan,{click:true,onTick:frame=>frames.push(frame)});
    const context=audio.contexts[0];
    assert.ok(Math.abs(notes[0]-.58)<1e-10);
    const onsets=clickOnsets(context);
    assert.equal(onsets.length,2);
    assert.ok(Math.abs(onsets[0]-.10)<.0001&&Math.abs(onsets[1]-.60)<.0001);
    context.currentTime=.09;t.mock.timers.tick(16);
    assert.equal(frames.at(-1).countIn,true);
    assert.equal(frames.at(-1).metronome,null);
    context.currentTime=.59;t.mock.timers.tick(16);
    assert.equal(frames.at(-1).measure,1);
    assert.equal(frames.at(-1).metronome.countIn,true);
    context.currentTime=.61;t.mock.timers.tick(16);
    const frame=frames.at(-1);
    assert.ok(Math.abs(frame.beat-.06)<1e-10);
    assert.equal(frame.metronome.countIn,false);
    assert.ok(Math.abs(frame.metronome.pulsePhase-.02)<1e-10);
  }finally{session.stop();audio.restore();}
});

test('an advanced tick can flash before the first rendered note without advancing the score',async t=>{
  t.mock.timers.enable({apis:['setInterval']});
  const audio=clockedAudio(),frames=[];
  const score={tempo:120,key:'C',measures:[{start:0,length:1,numerator:1,denominator:4}],parts:[{id:'g',instrument:'guitar',notes:[],chords:[]}]};
  const session=new PracticeSession();
  try{
    await session.start(planPractice(score,{mode:'metronome',clickOffsetMs:-30}),{backing:false,onTick:frame=>frames.push(frame)});
    const context=audio.contexts[0];
    context.currentTime=.055;t.mock.timers.tick(16);
    assert.equal(frames.at(-1).waiting,true);
    assert.equal(frames.at(-1).metronome.pulse,1);
    context.currentTime=.082;t.mock.timers.tick(16);
    assert.equal(frames.at(-1).measure,1);
    assert.ok(frames.at(-1).beat<.005);
  }finally{session.stop();audio.restore();}
});

test('a long sample attack gets enough preroll with no extra phase shift for the click',async()=>{
  const audio=clockedAudio(),notes=[];
  const score={tempo:320,key:'C',measures:[{start:0,length:1,numerator:1,denominator:4}],parts:[{id:'g',instrument:'guitar',notes:[{beat:0,duration:.25,midi:60}],chords:[]}]};
  const session=new PracticeSession({instrumentFactory:async()=>({openingLead:.128,maxLead:.128,leadTime:()=>.128,schedule(_note,onset,duration){notes.push({onset,duration});},stop(){}})});
  try{
    await session.start(planPractice(score),{click:true});
    assert.equal(notes.length,1);
    assert.equal(notes[0].onset,.128+.035);
    assert.equal(notes[0].duration,.25*60/320+.002);
    assert.ok(Math.abs(clickOnsets(audio.contexts[0])[0]-notes[0].onset)<.0001);
  }finally{session.stop();audio.restore();}
});
