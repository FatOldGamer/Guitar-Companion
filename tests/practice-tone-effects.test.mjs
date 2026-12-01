import assert from 'node:assert/strict';
import {test} from 'node:test';
import {planPractice} from '../src/practice.mjs';
import {performedNoteExpression} from '../src/note-expression.mjs';
import {practiceToneAutomation,practiceToneEffects} from '../src/practice-tone-effects.mjs';

const note=(midi,expression,time=0,duration=.6)=>({midi,time,duration,beat:time*2,measure:1,loop:1,expression});
const automation=(value,options)=>practiceToneAutomation(practiceToneEffects([value]).get(value),value.duration,options);

test('bend, release, whammy and vibrato generate distinct pitch curves at the note boundary',()=>{
  const bent=automation(note(69,{bend:{semitones:2,release:true}})).events;
  assert.equal(bent[0].pitch,8192);
  assert.ok(bent.some(event=>event.pitch>9500));
  assert.ok(Math.abs(bent.findLast(event=>event.pitch!==undefined).pitch-8192)<4);
  const drop=automation(note(69,{whammy:{semitones:-5}})).events;
  assert.ok(drop.findLast(event=>event.pitch!==undefined).pitch<5000);
  const vibrato=automation(note(69,{techniques:['wide-vibrato']})).events;
  assert.ok(vibrato.some(event=>event.pitch>8500)&&vibrato.some(event=>event.pitch<7900));
  const sampled=automation(note(69,{techniques:['vibrato']}),{recordedVibrato:true}).events;
  assert.deepEqual(sampled,[{time:0,pitch:8192,volume:127}]);
});

test('the release mark returns a bend to pitch once',()=>{
  const bend={bend:{semitones:2}};
  const release={techniques:['release']};
  const single=automation(note(69,{...bend,...release})).events;
  assert.ok(single.some(event=>event.pitch>9500));
  assert.ok(Math.abs(single.findLast(event=>event.pitch!==undefined).pitch-8192)<4);

  const second=note(69,release,.6);
  const held=practiceToneEffects([note(69,bend),second]).get(second);
  assert.equal(practiceToneAutomation(held,second.duration).events[0].pitch,9557);

  const returned=practiceToneEffects([note(69,{bend:{...bend.bend,release:true}}),second]);
  assert.equal(returned.get(second),undefined);
});

test('muting changes the spectral filter and a swell changes expression without moving the first event',()=>{
  assert.ok(automation(note(52,{techniques:['palm-mute']})).filter<64);
  const shape=automation(note(52,{techniques:['volume-swell']})).events;
  assert.equal(shape[0].time,0);
  assert.ok(shape[0].volume<60&&shape.some(event=>event.volume>=125)&&shape.at(-1).volume<60);
});

test('an accent scales both normalized and imported MIDI velocities before clipping',()=>{
  const expression={articulations:['accent']};
  assert.equal(performedNoteExpression({midi:60,duration:1,velocity:88,expression}).velocity,100/127);
  assert.equal(performedNoteExpression({midi:60,duration:1,velocity:88/127,expression}).velocity,100/127);
});

test('a hairpin shapes follow-up notes on the actual clock, without altering the grade timeline',()=>{
  const score={tempo:120,key:'C',mode:'major',
    measures:[0,4].map(start=>({start,length:4,numerator:4,denominator:4})),
    parts:[{id:'g',name:'Gitaar',instrument:'guitar',program:24,chords:[],notes:[
      {midi:60,beat:2,duration:1,expression:{dynamic:'p',hairpin:{kind:'crescendo',beats:4,toDynamic:'f'}}},
      {midi:62,beat:3,duration:1},{midi:64,beat:4,duration:1},{midi:65,beat:6,duration:1},
    ]}]};
  const plan=planPractice(score,{partId:'g',firstMeasure:1,lastMeasure:2,loops:2});
  assert.deepEqual(plan.playbackNotes.map(item=>item.time),plan.notes.map(item=>item.time));
  assert.equal(plan.playbackNotes[0].velocity,61/127);
  assert.equal(plan.playbackNotes[2].velocity,83/127);
  assert.equal(plan.playbackNotes[3].velocity,94/127);
  assert.equal(plan.playbackNotes[4].velocity,61/127);
  assert.ok(plan.playbackNotes[1].practiceGain.to>plan.playbackNotes[1].practiceGain.from);
  assert.equal(plan.notes[1].velocity,undefined);
  assert.deepEqual(plan.clicks.map(item=>item.time),Array.from({length:16},(_,index)=>index*.5));
  const selection=planPractice(score,{partId:'g',firstMeasure:2,lastMeasure:2,loops:2});
  assert.deepEqual(selection.playbackNotes.map(item=>item.time),[0,1,2,3]);
  assert.equal(selection.playbackNotes[0].velocity,83/127);
  assert.equal(selection.playbackNotes[2].velocity,83/127);
});

test('an explicit dynamic takes precedence at the end of a hairpin and when starting inside an inherited hairpin',()=>{
  const score={tempo:120,key:'C',mode:'major',
    measures:[0,4,8].map(start=>({start,length:4,numerator:4,denominator:4})),
    parts:[{id:'g',name:'Gitaar',instrument:'guitar',program:24,chords:[],notes:[
      {midi:60,beat:2,duration:1,expression:{dynamic:'p',hairpin:{kind:'crescendo',beats:2,toDynamic:'f'}}},
      {midi:62,beat:4,duration:1,expression:{dynamic:'pp'}},
      {midi:64,beat:5,duration:1,expression:{hairpin:{kind:'crescendo',beats:6,toDynamic:'f'}}},
      {midi:65,beat:8,duration:1,expression:{dynamic:'p'}},
      {midi:67,beat:9,duration:1},
    ]}]};
  const full=planPractice(score,{partId:'g',firstMeasure:1,lastMeasure:3});
  assert.equal(full.playbackNotes.find(item=>item.midi===62).velocity,38/127);
  const selection=planPractice(score,{partId:'g',firstMeasure:3,lastMeasure:3,loops:2});
  assert.deepEqual(selection.playbackNotes.map(item=>item.velocity),[50/127,undefined,50/127,undefined]);
});
