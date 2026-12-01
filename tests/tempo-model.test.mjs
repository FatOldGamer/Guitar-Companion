import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreTempoPoints,tempoAt,tempoSeconds,tempoBeatAtSeconds,practiceTempoPoints,expandTempoMap} from '../src/tempo-model.mjs';
import {performedScoreTiming,planPractice,practicePosition,PracticeSession} from '../src/practice.mjs';
import {tempoLine,tempoLineModel} from '../src/tempo-line.mjs';

const close=(actual,expected,tolerance=1e-10)=>assert.ok(Math.abs(actual-expected)<tolerance,`${actual} ≠ ${expected}`);
const score=(extras={})=>({tempo:120,measures:Array.from({length:3},(_,index)=>({start:index*4,length:4,numerator:4,denominator:4})),
  parts:[{id:'g',instrument:'guitar',notes:[{beat:0,duration:8,midi:64},{beat:8,duration:1,midi:67}]}],...extras});

test('linear BPM ramps integrate logarithmically in both directions and cursor inversion is exact',()=>{
  for(const [start,end] of [[60,120],[120,60],[90,90],[20,300]]) {
    const points=[{beat:0,bpm:start},{beat:8,bpm:end,transition:'linear'}];
    const expected=start===end?8*60/start:8*60/(end-start)*Math.log(end/start);
    close(tempoSeconds(points,0,8),expected);
    close(tempoSeconds(points,8,0),-expected);
    close(tempoAt(points,4),(start+end)/2);
    for(const beat of [0,.001,1,3.7,7.999,8,11])close(tempoBeatAtSeconds(points,0,tempoSeconds(points,0,beat)),beat);
    close(tempoSeconds(points,1,7),tempoSeconds(points,0,7)-tempoSeconds(points,0,1));
  }
});

test('missing and explicit step transitions retain abrupt tempo changes',()=>{
  for(const transition of [undefined,'step']) {
    const points=[{beat:0,bpm:120},{beat:4,bpm:60,...(transition?{transition}:{})}];
    close(tempoSeconds(points,0,8),6);
    assert.equal(tempoAt(points,3.99),120);
    assert.equal(tempoAt(points,4),60);
    close(tempoBeatAtSeconds(points,0,3),5);
  }
});

test('percentage scales the whole source curve and absolute edits without mutating the score',()=>{
  const source=score({tempoMap:[{beat:8,bpm:60,transition:'linear'}]}),before=structuredClone(source);
  const full=planPractice(source,{lastMeasure:3,bpm:120,tempoEdits:[{measure:3,bpm:100,transition:'linear'}]});
  const slow=planPractice(source,{lastMeasure:3,bpm:120,tempoPercent:80,tempoEdits:[{measure:3,bpm:100,transition:'linear'}]});
  close(slow.bpm,96);close(slow.duration,full.duration/.8);
  close(slow.bars[2].changes[0].bpm,80);
  full.clicks.forEach((click,index)=>close(slow.clicks[index].time,click.time/.8));
  slow.notes.forEach((note,index)=>close(note.duration,full.notes[index].duration/.8));
  const model=tempoLineModel({score:source,bpm:120,tempoPercent:80,points:[{measure:3,bpm:100,transition:'linear'}],selectedMeasure:2});
  close(model.selectedBpm,88);
  assert.match(tempoLine({score:source}),/class="tempo-step" d="[^"]+ L /);
  assert.deepEqual(source,before);
  const fractional=practiceTempoPoints(score({tempo:91.5}),{tempoPercent:80});
  close(fractional.speed,73.2);close(fractional.baseBpm,91.5);
  const mixed=score({measures:[{start:0,length:3,numerator:3,denominator:4},{start:3,length:5,numerator:5,denominator:4},{start:8,length:4,numerator:4,denominator:4}],tempoMap:[{beat:8,bpm:60,transition:'linear'}]});
  const mixedModel=tempoLineModel({score:mixed});
  close(mixedModel.pathPoints.find(point=>point.position===2).bpm,97.5);
});

test('a ramp crosses measure boundaries, selected excerpts and repeats on the same performed clock',()=>{
  const source=score({tempo:60,tempoMap:[{beat:8,bpm:120,transition:'linear'}],performanceOrder:[1,2,1,2,3]});
  const expectedFirst=8*Math.log(1.5),expectedSecond=8*Math.log(4/3);
  const plan=planPractice(source,{lastMeasure:3,loops:2});
  assert.deepEqual(plan.bars.map(bar=>bar.measure),[1,2,1,2,3,1,2,1,2,3]);
  for(const bar of plan.bars)close(bar.duration,bar.measure===1?expectedFirst:bar.measure===2?expectedSecond:2);
  close(plan.duration,4*(expectedFirst+expectedSecond)+4);
  assert.deepEqual(plan.bars[0].changes.map(({beat,bpm,transition})=>({beat,bpm,...(transition?{transition}:{})})),[{beat:0,bpm:60},{beat:4,bpm:90,transition:'linear'}]);
  const excerpt=planPractice(source,{firstMeasure:2,lastMeasure:2,bpm:90});
  close(excerpt.bars[0].duration,expectedSecond);
  const time=tempoSeconds(scoreTempoPoints(source),0,2.5);
  close(practicePosition(plan,time).beat,2.5);
  const performed=performedScoreTiming(source);
  assert.deepEqual(performed.bars.map(bar=>bar.measure),[1,2,1,2,3]);
  assert.equal(performed.bars[0].changes.at(-1).transition,'linear');
});

test('skipped tempo marks do not change a forward jump, and backwards jumps reset source tempo',()=>{
  const source=score({tempoMap:[{beat:5,bpm:60}],performanceOrder:[1,3,1,2,3]});
  const plan=planPractice(source,{lastMeasure:3});
  assert.deepEqual(plan.bars.map(bar=>[bar.measure,bar.duration]),[[1,2],[3,2],[1,2],[2,3.5],[3,4]]);
});

test('ramp export samples preserve explicit endpoints and remain close to the analytic clock',()=>{
  const points=[{beat:0,bpm:120},{beat:8,bpm:60,transition:'linear'},{beat:10,bpm:100}];
  const expanded=expandTempoMap(points,{endBeat:12,step:1/128});
  assert.deepEqual(expanded[0],{beat:0,bpm:120});
  assert.deepEqual(expanded.find(point=>point.beat===8),{beat:8,bpm:60});
  assert.deepEqual(expanded.find(point=>point.beat===10),{beat:10,bpm:100});
  close(tempoSeconds(expanded,0,12),tempoSeconds(points,0,12),.003);
  assert.throws(()=>expandTempoMap(points,{step:0}));
});

test('count-in uses full meter before a pickup and custom meter controls pulse accents',()=>{
  const source=score({measures:[{start:0,length:1,numerator:3,denominator:4},{start:1,length:4,numerator:4,denominator:4}],parts:[{id:'g',notes:[{beat:0,duration:1,midi:64}]}]});
  const plan=planPractice(source,{lastMeasure:2,countInBars:2});
  close(plan.countInDuration,3);
  assert.deepEqual(plan.countInClicks.map(click=>[click.time,click.pulse,click.accent]),[[-3,1,true],[-2.5,2,false],[-2,3,false],[-1.5,1,true],[-1,2,false],[-.5,3,false]]);
  assert.equal(plan.notes[0].time,0);assert.equal(plan.bars[0].duration,.5);
  assert.equal(plan.clicks[1].time,.5);
  assert.equal(practicePosition(plan,-2).countIn,true);
  assert.equal(practicePosition(plan,-3.1),null);
  const custom=planPractice(source,{lastMeasure:2,countInBars:1,metronomeNumerator:6,metronomeDenominator:8});
  close(custom.countInDuration,1.5);
  assert.deepEqual(custom.clicks.filter(click=>click.measure===2).map(click=>click.accent),[true,false,false,false,false,false,true,false]);
  for(const options of [{countInBars:5},{tempoPercent:0},{metronomeDenominator:3},{metronomeNumerator:0},{tempoEdits:[{measure:2,bpm:80,transition:'curve'}]}])assert.throws(()=>planPractice(source,options));
});

test('count-in session callbacks precede aligned music even with regular clicks disabled',async()=>{
  const originalAudio=globalThis.AudioContext,originalSet=globalThis.setInterval,originalClear=globalThis.clearInterval;
  let update,context;const noteStarts=[],clickStarts=[],positions=[],completed=[];
  const parameter=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}});
  class MockAudioContext {
    constructor(){context=this;this.currentTime=0;this.sampleRate=48000;this.state='running';this.destination={};}
    async resume(){}async close(){this.state='closed';}
    createGain(){return {gain:parameter(),connect(){},disconnect(){}};}
    createOscillator(){return {frequency:parameter(),connect(){},disconnect(){},start(time){clickStarts.push(time);},stop(){}};}
    createBuffer(channels,length,sampleRate){const data=new Float32Array(length);return {sampleRate,getChannelData(){return data;}};}
    createBufferSource(){return {connect(){},disconnect(){},start(time){clickStarts.push(time);},stop(){}};}
  }
  const session=new PracticeSession({instrumentFactory:async()=>({schedule(note,time){noteStarts.push(time);},stop(){}})});
  try {
    globalThis.AudioContext=MockAudioContext;globalThis.setInterval=callback=>{update=callback;return 1;};globalThis.clearInterval=()=>{};
    const plan=planPractice(score(),{lastMeasure:1,countInBars:1});
    assert.equal(await session.start(plan,{click:false,onTick:position=>positions.push(position),onComplete:()=>completed.push(true)}),true);
    context.currentTime=.08;update();
    assert.equal(positions.at(-1).countIn,true);assert.ok(clickStarts.length);assert.equal(noteStarts.length,0);
    for(let time=.18;time<plan.countInDuration+.08;time+=.1){context.currentTime=time;update();}
    context.currentTime=plan.countInDuration+.08;update();
    close(noteStarts[0],plan.countInDuration+.08);assert.equal(positions.at(-1).measure,1);
    for(let time=context.currentTime+.1;time<plan.countInDuration+plan.duration+.09;time+=.1){context.currentTime=time;update();}
    context.currentTime=plan.countInDuration+plan.duration+.09;update();
    assert.equal(positions.at(-1),null);assert.equal(completed.length,1);assert.equal(context.state,'closed');
  } finally {
    session.stop();globalThis.AudioContext=originalAudio;globalThis.setInterval=originalSet;globalThis.clearInterval=originalClear;
  }
});

test('beforeBpm retains an analytic incoming ramp and an instantaneous boundary jump',()=>{
  const source=score({tempoMap:[{beat:4,bpm:80,beforeBpm:100,transition:'linear'},{beat:8,bpm:60,transition:'linear'}]});
  const points=scoreTempoPoints(source);
  assert.equal(points[1].beforeBpm,100);close(tempoAt(points,2),110);close(tempoAt(points,4),80);close(tempoAt(points,6),70);
  close(tempoSeconds(points,0,4),12*Math.log(120/100));close(tempoSeconds(points,4,8),12*Math.log(80/60));
  for(const beat of [0,1,3.999,4,4.001,6,8,11])close(tempoBeatAtSeconds(points,0,tempoSeconds(points,0,beat)),beat);
  const scaled=practiceTempoPoints(source,{tempoPercent:80}).points;
  close(scaled[1].beforeBpm,80);close(scaled[1].bpm,64);close(tempoSeconds(scaled,0,8),tempoSeconds(points,0,8)/.8);
  const exactStart=practiceTempoPoints(source,{firstMeasure:2,tempoPercent:80}).points;
  close(exactStart.find(point=>point.beat===4).beforeBpm,80);
  const expanded=expandTempoMap(points,{endBeat:12,step:1/256});
  assert.deepEqual(expanded.find(point=>point.beat===4),{beat:4,bpm:80});close(expanded.find(point=>point.beat===2).bpm,110);
  close(tempoSeconds(expanded,0,12),tempoSeconds(points,0,12),.003);
  for(const beforeBpm of [0,-1,Infinity,'100'])assert.throws(()=>scoreTempoPoints(score({tempoMap:[{beat:4,bpm:80,beforeBpm,transition:'linear'}]})));
  assert.throws(()=>scoreTempoPoints(score({tempoMap:[{beat:4,bpm:80,beforeBpm:100}]})));
});

test('performed clocks and graph retain internal/boundary jumps without applying skipped source marks',()=>{
  const source=score({tempoMap:[{beat:2,bpm:80,beforeBpm:100,transition:'linear'}]});
  const plan=planPractice(source,{lastMeasure:3});
  close(plan.bars[0].duration,6*Math.log(120/100)+1.5);
  assert.equal(plan.bars[0].changes[1].beforeBpm,100);
  assert.equal(performedScoreTiming(source).bars[0].changes[1].beforeBpm,100);
  assert.match(tempoLine({score:source}),/class="tempo-step" d="[^"]+ L [^"]+ V /);
  const boundary=score({tempoMap:[{beat:4,bpm:80,beforeBpm:100,transition:'linear'}],performanceOrder:[1,3,1,2,3]});
  const performed=planPractice(boundary,{lastMeasure:3});
  close(performed.bars[0].duration,12*Math.log(120/100));
  close(performed.bars[1].duration,4*60/100);
  close(performed.bars[2].duration,12*Math.log(120/100));
  close(performed.bars[3].duration,3);
  const model=tempoLineModel({score:boundary});assert.equal(model.pathPoints.find(point=>point.beat===4).beforeBpm,100);
});
