import test from 'node:test';
import assert from 'node:assert/strict';
import {planHarmonyConnections} from '../src/harmony-connections.mjs';
import {parseHarmonyChord} from '../src/harmony-theory.mjs';

const chords=[{symbol:'Bb',beat:0,duration:4},{symbol:'G',beat:4,duration:4}];
test('Bb to G gives a playable chromatic bass route in the existing time span',()=>{
  const result=planHarmonyConnections({chords,division:1,kind:'walkdown'});
  const route=result.candidates.find(c=>c.notes.map(n=>n.midi).join(',')==='46,45,44,43'&&c.notes.map(n=>n.beat).join(',')==='0,2,3,4');
  assert.ok(route);assert.deepEqual(route.notes.map(n=>n.beat),[0,2,3,4]);
  assert.deepEqual(route.notes.map(n=>n.fret),[6,5,4,3]);
  assert.ok(route.notes.every(n=>n.string===6));
  assert.equal(route.notes.at(-1).beat,4);assert.equal(route.notes.at(-1).beat+route.notes.at(-1).duration,8);
  assert.equal(route.newHarmony,false);assert.equal(route.chords,undefined);
  assert.equal(result.zeroVariant.isProposal,false);assert.deepEqual(result.zeroVariant.chords,chords);
});

test('strict diatonic routes reject chromatic passing notes instead of changing the scale',()=>{
  const cToA=[{symbol:'C',beat:0,duration:4},{symbol:'Am',beat:4,duration:4}];
  const result=planHarmonyConnections({chords:cToA,key:'C',allowChromatic:false,division:1});
  assert.ok(result.candidates.length);
  assert.ok(result.candidates.every(c=>!c.notes.some(n=>n.pitchClass===10)));
  assert.ok(result.candidates.some(c=>c.notes.map(n=>n.pitchClass).join(',')==='0,11,9'));
  const outside=planHarmonyConnections({chords,key:'C',allowChromatic:false});assert.equal(outside.candidates.length,0);
});

test('routes respect every authored intermediate chord boundary',()=>{
  const result=planHarmonyConnections({chords:[{symbol:'C',beat:0,duration:2},{symbol:'Bb',beat:2,duration:2},{symbol:'Am',beat:4,duration:2}],division:.5});
  assert.ok(result.candidates.length);
  assert.ok(result.candidates.every(c=>c.notes.some(n=>n.beat===2&&n.pitchClass===10)&&c.notes.some(n=>n.beat===4&&n.pitchClass===9)));
});

test('a held melody is not interrupted by a bass note on its occupied string',()=>{
  const melody={midi:64,beat:0,duration:8,string:6,fret:24,role:'melody'};
  const result=planHarmonyConnections({chords,notes:[melody],division:1});
  assert.ok(result.candidates.every(c=>c.notes.every(n=>n.string!==6)));
  const impossible=planHarmonyConnections({chords,notes:[{midi:40,beat:0,duration:8,string:6,fret:0,role:'melody'}],preserveMelody:true});
  assert.equal(impossible.candidates.length,0);
  assert.match(impossible.reason,/Geen variant gevonden/);
});

test('missing timing and short selected ranges produce explicit bounded failure',()=>{
  assert.match(planHarmonyConnections({chords:[{symbol:'C',beat:0},{symbol:'Am',beat:4}]}).reason,/duur.*ontbreekt/i);
  const short=planHarmonyConnections({chords:[{symbol:'Bb',beat:0,duration:.2},{symbol:'G',beat:.2,duration:1}],division:.5});
  assert.equal(short.candidates.length,0);
  assert.equal(planHarmonyConnections({chords:[{symbol:'C weird',beat:0,duration:4}]}).candidates.length,0);
});

test('minor line cliché declares new harmony and spells the moving line correctly',()=>{
  const result=planHarmonyConnections({chords:[{symbol:'Am',beat:0,duration:4}],kind:'line-cliche',division:.5});
  const route=result.candidates.find(c=>c.bassLine[0].midi===45);
  assert.ok(route);assert.deepEqual(route.bassLine.map(n=>n.name),['A','G#','G','F#']);
  assert.deepEqual(route.bassLine.map(n=>n.beat),[0,1,2,3]);assert.equal(route.newHarmony,true);
  assert.deepEqual(route.chords.map(c=>c.symbol),['Am','Am(maj7)/G#','Am7/G','Am6/F#']);
  assert.ok(route.chords.every(c=>parseHarmonyChord(c.symbol).status==='known'));
  assert.equal(planHarmonyConnections({chords:[{symbol:'C',beat:0,duration:4}],kind:'line-cliche'}).candidates.length,0);
});

test('turnaround includes its cadence arrival and never appends a measure',()=>{
  const result=planHarmonyConnections({chords:[{symbol:'C',beat:0,duration:4},{symbol:'C',beat:4,duration:1}],kind:'turnaround',endBeat:5,division:.5});
  assert.ok(result.candidates.length);
  const candidate=result.candidates[0];assert.deepEqual(candidate.chords.map(c=>c.symbol),['C','Am7','Dm7','G7','C']);
  assert.equal(candidate.notes.at(-1).beat,4);assert.equal(candidate.notes.at(-1).duration,1);assert.equal(candidate.newHarmony,true);
  for(const chord of candidate.chords){
    const sounding=new Set(candidate.notes.filter(n=>n.beat===chord.beat).map(n=>(n.midi%12+12)%12));
    assert.ok(parseHarmonyChord(chord.symbol).requiredPitchClasses.every(pc=>sounding.has(pc)));
  }
  assert.equal(planHarmonyConnections({chords:[{symbol:'C',beat:0,duration:4},{symbol:'G7',beat:4,duration:4}],kind:'turnaround'}).candidates.length,0);
  assert.equal(planHarmonyConnections({chords:[{symbol:'C',beat:0,duration:1},{symbol:'C',beat:1,duration:1}],kind:'turnaround',division:1}).candidates.length,0);
});

test('candidate limits disclose the search restriction and keep original untouched',()=>{
  const source=structuredClone(chords),result=planHarmonyConnections({chords,division:.25,limit:1});
  assert.ok(result.candidates.length<=1);assert.equal(result.coverage.truncated,true);assert.deepEqual(chords,source);
  const capped=planHarmonyConnections({chords,capo:2,kind:'walkup',division:.5});
  assert.ok(capped.candidates.every(c=>c.notes.every(n=>n.physicalFret===n.fret+2)));
  const tooBroad=planHarmonyConnections({chords:[{symbol:'C',beat:0,duration:200},{symbol:'Am',beat:200,duration:4}]});
  assert.match(tooBroad.reason,/128/);assert.equal(tooBroad.coverage.complete,false);
  const outside={midi:100,beat:400,duration:1,string:1,fret:36};
  const scoped=planHarmonyConnections({chords,notes:[outside],endBeat:8});
  assert.deepEqual(scoped.zeroVariant.notes,[]);
});
