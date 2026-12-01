import test from 'node:test';
import assert from 'node:assert/strict';
import { measureSegments, planBeams } from '../src/notation.mjs';

const bar=(numerator=4,denominator=4,length=numerator*4/denominator)=>({start:0,length,numerator,denominator});
const note=(beat,duration,extra={})=>({beat,duration,midi:60,...extra});
const beam=(type,number=1)=>({number,type});
const plan=(notes,measure=bar())=>planBeams(measureSegments(notes,measure).segments,measure);
const indices=groups=>groups.map(group=>group.indices);

test('missing source beam data uses quarter-beat groups in common time',()=>{
  const notes=Array.from({length:8},(_,i)=>note(i/2,.5));
  assert.deepEqual(indices(plan(notes)),[[0,1],[2,3],[4,5],[6,7]]);
  assert.ok(plan(notes).every(group=>group.source==='meter'));
});

test('written primary beams take priority over metrical grouping',()=>{
  const notes=Array.from({length:8},(_,i)=>note(i/2,.5,{beams:[beam(i%4===0?'begin':i%4===3?'end':'continue')]}));
  const result=plan(notes);
  assert.deepEqual(indices(result),[[0,1,2,3],[4,5,6,7]]);
  assert.ok(result.every(group=>group.source==='source'));
});

test('explicitly flagged source notes are never silently beamed by the fallback',()=>{
  const notes=Array.from({length:8},(_,i)=>note(i/2,.5,{beams:[]}));
  assert.deepEqual(plan(notes),[]);
});

test('source flags and unknown material can coexist without bridging a flagged note',()=>{
  const notes=Array.from({length:8},(_,i)=>note(i/2,.5,i<2?{beams:[]}:{}));
  assert.deepEqual(indices(plan(notes)),[[2,3],[4,5],[6,7]]);
});

test('fallback beams break at rests and quarter notes',()=>{
  assert.deepEqual(indices(plan([note(0,.5),note(1,.5),note(1.5,.5),note(2,1),note(3,.5),note(3.5,.5)])),[[2,3],[5,6]]);
});

test('an explicit source beam can span a short written rest',()=>{
  const notes=[note(0,.25,{beams:[beam('begin'),beam('forward hook',2)]}),note(.75,.25,{beams:[beam('end'),beam('backward hook',2)]})];
  assert.deepEqual(indices(plan(notes)),[[0,2]]);
});

test('an explicit beam never crosses a quarter rest or a written measure boundary',()=>{
  assert.deepEqual(plan([note(0,.5,{beams:[beam('begin')]}),note(1.5,.5,{beams:[beam('end')]})]),[]);
  const notes=[note(3.5,.5,{beams:[beam('begin')]}),note(4,.5,{beams:[beam('end')]})];
  assert.deepEqual(plan(notes),[]);
  assert.deepEqual(plan(notes,{...bar(),start:4}),[]);
});

test('incomplete and conflicting source declarations do not create invented connections',()=>{
  assert.deepEqual(plan([note(0,.5,{beams:[beam('begin')]}),note(.5,.5,{beams:[beam('continue')]})]),[]);
  const notes=[note(0,.5,{beams:[beam('begin')]}),note(0,.5,{midi:64,beams:[]}),note(.5,.5,{beams:[beam('end')]})];
  assert.deepEqual(plan(notes),[]);
});

test('six eight and nine eight use dotted-quarter primary beams',()=>{
  for(const count of [6,9]){
    const notes=Array.from({length:count},(_,i)=>note(i/2,.5));
    assert.deepEqual(indices(plan(notes,bar(count,8))),Array.from({length:count/3},(_,i)=>[i*3,i*3+1,i*3+2]));
  }
});

test('compound-meter sixteenths retain eighth-pulse secondary divisions',()=>{
  const notes=Array.from({length:12},(_,i)=>note(i/4,.25));
  const groups=plan(notes,bar(6,8));
  assert.deepEqual(indices(groups),[[0,1,2,3,4,5],[6,7,8,9,10,11]]);
  assert.deepEqual(groups.map(group=>group.breakSecondaryAt),[[1,3],[1,3]]);
});

test('cut time uses half-note pulses without changing written durations',()=>{
  const notes=Array.from({length:8},(_,i)=>note(i/2,.5));
  assert.deepEqual(indices(plan(notes,bar(2,2))),[[0,1,2,3],[4,5,6,7]]);
});

test('dotted eighths and sixteenths form a complete pulse',()=>{
  assert.deepEqual(indices(plan([note(0,.75),note(.75,.25),note(1,.5),note(1.5,.5)])),[[0,1],[2,3]]);
});

test('tuplets beam within their own written group and retain their exact clock',()=>{
  const tuplet={actual:3,normal:2};
  const notes=Array.from({length:6},(_,i)=>note(i/6,1/6,{tuplet}));
  const measure=bar(1,4),before=structuredClone(notes),segments=measureSegments(notes,measure).segments;
  assert.deepEqual(indices(planBeams(segments,measure)),[[0,1,2],[3,4,5]]);
  assert.ok(Math.abs(segments.at(-1).end-1)<1e-9);assert.deepEqual(notes,before);
});

test('beam declarations are preserved for every simultaneous chord head',()=>{
  const notes=[0,.5].flatMap((at,index)=>[60,64,67].map(midi=>note(at,.5,{midi,beams:[beam(index?'end':'begin')]})));
  assert.deepEqual(indices(plan(notes)),[[0,1]]);
});

test('a subdivided sustained source note does not copy a beam onto the new fragment',()=>{
  const notes=[note(0,1,{beams:[]}),note(0,.5,{midi:64}),note(.5,.5,{midi:65})];
  assert.deepEqual(indices(plan(notes)),[[0,1]]);
});
