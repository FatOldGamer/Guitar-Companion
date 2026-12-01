import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createInstrumentPart,playbackPreset} from '../src/instruments.mjs';
import {planPractice,PracticeSession} from '../src/practice.mjs';
import {parseProject} from '../src/project.mjs';

const measures = [0,4].map(start=>({start,length:4,numerator:4,denominator:4}));
const notes = (first,second)=>[first,second].map((midi,index)=>({beat:index*4,duration:1,midi}));
const fixture = ()=>({
  title:'Samenspel',key:'C',tempo:120,tempoMap:[{beat:4,bpm:60}],measures,
  parts:[
    createInstrumentPart({id:'guitar',program:24,notes:notes(60,64),measures,independent:true,performanceOrder:[1,2],tempo:120,tempoMap:[{beat:4,bpm:60}]}),
    createInstrumentPart({id:'horn',program:56,notes:notes(72,74),measures,independent:true,performanceOrder:[1,2,1,2],tempo:96,tempoMap:[],notationTransposition:'b-flat'}),
    createInstrumentPart({id:'drums',program:0,percussion:true,notes:notes(36,38),measures,independent:true,tempo:88,tempoMap:[]}),
  ],
});

test('solo keeps its own form while the ensemble plays a shared route and tempo',()=>{
  const score = fixture();
  const baseline = structuredClone(score);
  const options = {partId:'guitar',lastMeasure:2,countInBars:1};
  const solo = planPractice(score,options);
  assert.deepEqual(solo.bars.map(({measure,time})=>[measure,time]),[[1,0],[2,2]]);
  assert.deepEqual(solo.notes.map(({midi})=>midi),[60,64]);

  const all = planPractice(score,{...options,scope:'all'});
  assert.deepEqual(all.bars.map(({measure,time})=>[measure,time]),[[1,0],[2,2],[1,6],[2,8]]);
  assert.equal(all.countInDuration,2);
  assert.equal(all.duration,12);
  assert.deepEqual(all.clicks.filter(({accent})=>accent).map(({time})=>time),[0,2,6,8]);
  assert.deepEqual(all.cues.map(({time,midi})=>[time,midi]),[[0,[60]],[2,[64]],[6,[60]],[8,[64]]]);
  assert.deepEqual(new Map(all.tracks.map(({id,instrumentPreset})=>[id,playbackPreset(instrumentPreset).id])),
    new Map([['guitar','0:0:24:0'],['horn','0:0:56:0'],['drums','0:0:0:1']]));
  for (const [partId,pitches] of [['guitar',[60,64]],['horn',[72,74]],['drums',[36,38]]]) {
    assert.deepEqual(all.notes.filter(note=>note.partId===partId).map(({time,duration,midi})=>[time,duration,midi]),
      [[0,.5,pitches[0]],[2,1,pitches[1]],[6,.5,pitches[0]],[8,1,pitches[1]]]);
  }
  assert.deepEqual(score,baseline);
});

test('a different meter shares written beat offsets and cannot replace the selected form',()=>{
  const score = fixture();
  score.parts = score.parts.slice(0,2);
  Object.assign(score.parts[1],{
    measures:[0,3,6,9].map(start=>({start,length:3,numerator:3,denominator:4})),
    performanceOrder:[1,2,1,2,3,4],
    notes:[{beat:3.5,duration:1,midi:72},{beat:6,duration:1,midi:74},{beat:9,duration:1,midi:76}],
  });
  const all = planPractice(score,{scope:'all',partId:'guitar',lastMeasure:2});
  assert.deepEqual(all.bars.map(({measure})=>measure),[1,2]);
  assert.deepEqual(all.notes.filter(({partId})=>partId==='horn').map(({time,duration,midi})=>[time,duration,midi]),[[1.75,.75,72],[4,1,74]]);
  score.parts[1].rhythmUnknown = true;
  assert.throws(()=>planPractice(score,{scope:'all',partId:'guitar',lastMeasure:2}),/ritme.*ontbreekt/i);
  assert.doesNotThrow(()=>planPractice(score,{partId:'guitar',lastMeasure:2}));
});

test('the ensemble uses one audio clock and overrides the active track only',async()=>{
  const previous = Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
  const contexts = [];
  const parameter = ()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}});
  class MockContext {
    constructor(){this.currentTime=0;this.sampleRate=48000;this.state='suspended';this.destination={};this.clicks=[];contexts.push(this);}
    async resume(){this.state='running';}
    async close(){this.state='closed';}
    createGain(){return {gain:parameter(),connect(){},disconnect(){}};}
    createBuffer(_channels,length){const data=new Float32Array(length);return {getChannelData:()=>data};}
    createBufferSource(){return {connect(){},disconnect(){},start:onset=>this.clicks.push(onset),stop(){}};}
    createOscillator(){return {...this.createBufferSource(),frequency:parameter()};}
  }
  const scheduled = [],loaded = [],ready = [];
  let stops = 0;
  const session = new PracticeSession({instrumentFactory:async(context,_destination,program,options)=>{
    loaded.push({context,program,options});
    return {outsideRange:new Map([['Trompet in Bes',1]]),schedule(note,onset){scheduled.push({partId:note.partId,midi:note.midi,onset});},stop(){stops++;}};
  }});
  const all = planPractice(fixture(),{scope:'all',partId:'guitar',lastMeasure:2});
  try{
    Object.defineProperty(globalThis,'AudioContext',{configurable:true,value:MockContext});
    assert.equal(await session.start(all,{instrumentProgram:25,onRangeNotice:value=>ready.push(value)}),true);
    assert.equal(contexts.length,1);
    assert.equal(loaded.length,1);
    const [{context,program,options}] = loaded;
    assert.equal(context,contexts[0]);
    assert.equal(program,25);
    assert.equal(options.activePartId,'guitar');
    assert.deepEqual(ready,[new Map([['Trompet in Bes',1]])],'The player reports notes outside the range of the chosen instrument.');
    assert.equal(playbackPreset(options.tracks.find(track=>track.id==='horn').instrumentPreset).program,56);
    assert.equal(playbackPreset(options.tracks.find(track=>track.id==='drums').instrumentPreset).isDrum,true);
    const firstClick = context.clicks[0];
    assert.ok(Number.isFinite(firstClick));
    const firstNotes = scheduled.filter(note=>Math.abs(note.onset-firstClick)<1e-8);
    assert.deepEqual(new Map(firstNotes.map(note=>[note.partId,note.midi])),new Map([['guitar',60],['horn',72],['drums',36]]));
  }finally{
    session.stop();
    if(previous)Object.defineProperty(globalThis,'AudioContext',previous);
    else delete globalThis.AudioContext;
  }
  assert.equal(stops,1);
  assert.equal(contexts[0].state,'closed');
});

const antibesProject = process.env.GC_ANTIBES_PROJECT;
test('the saved Antibes project plays its four actual instruments together through the coda', {skip:!antibesProject}, async()=>{
  const saved = parseProject(new Uint8Array(await readFile(antibesProject)));
  const guitar = saved.score.parts.find(part=>part.program===24);
  const solo = planPractice(saved.score,{partId:guitar.id,lastMeasure:75});
  const all = planPractice(saved.score,{partId:guitar.id,lastMeasure:75,scope:'all'});
  assert.equal(solo.bars.length,159);
  assert.equal(all.bars.length,191);
  assert.equal(all.bars.at(-1).measure,75);
  assert.equal(all.clicks.length,191*4);
  for(const [index,tick] of all.clicks.entries()){
    assert.ok(Math.abs(tick.time-index*60/90)<1e-9,`Kwarttik ${index+1} blijft in fase.`);
    assert.equal(tick.pulse,index%4+1);
    assert.equal(tick.accent,index%4===0);
  }
  const tracks = new Map(all.tracks.map(({id,instrumentPreset})=>[id,playbackPreset(instrumentPreset).program]));
  const opening = all.notes.filter(({time})=>time===0).map(({partId,midi})=>[tracks.get(partId),midi]).sort((a,b)=>a[0]-b[0]);
  assert.deepEqual(opening,[[56,77],[57,65],[65,77]]);
  const guitarStart=all.notes.find(note=>note.partId===guitar.id);
  assert.equal(guitarStart.measure,5);
  assert.equal(guitarStart.beat,0);
  assert.ok(Math.abs(guitarStart.time-16*60/90)<1e-9);
  assert.deepEqual(all.notes.filter(note=>note.partId===guitar.id&&note.time===guitarStart.time).map(note=>note.midi).sort((a,b)=>a-b),[60,65,69]);
  const upbeat=all.notes.filter(({measure,beat})=>measure===1&&beat===1.5);
  assert.equal(upbeat.length,3);
  assert.ok(upbeat.every(note=>Math.abs(note.time-1.5*60/90)<1e-9));
  assert.ok(!all.clicks.some(({time})=>Math.abs(time-upbeat[0].time)<1e-9),'Op 2-en valt bij kwarttellen bewust geen tik.');
  for (const part of saved.score.parts) {
    assert.ok(all.notes.some(note=>note.partId===part.id&&note.measure===75),'Every piece reaches the coda.');
  }
});
