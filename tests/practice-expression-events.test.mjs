import { test } from 'node:test';
import assert from 'node:assert/strict';
import { practiceExpressionEvents } from '../src/practice-expression-events.mjs';
import { tempoSeconds } from '../src/tempo-model.mjs';
import { expressionMarkValues } from '../src/note-expression.mjs';

const note = ({midi=60,time=0,duration=.5,expression,...more}={}) =>
  ({midi,time,duration,measure:1,beat:0,loop:1,velocity:88,...more,...(expression?{expression}:{})});
const close = (value, expected) => assert.ok(Math.abs(value-expected)<1e-8,`${value} should equal ${expected}`);
const midiOf = notes => notes.map(event=>event.midi);

test('ordinary notes and pitched percussion ornaments retain their original references',()=>{
  const original = [note(),note({expression:{dynamic:'p',articulations:['staccato'],techniques:['pizzicato']}})];
  assert.equal(practiceExpressionEvents(original),original);
  const drums = [note({partId:'d',expression:{ornaments:['trill'],grace:{midi:39,placement:'before'},techniques:['arpeggio-up']}})];
  assert.equal(practiceExpressionEvents(drums,{isPercussion:event=>event.partId==='d'}),drums);
});

test('percussion tremolo repeats the original strike without pitched ornamentation',()=>{
  const drum=note({midi:38,partId:'d',expression:{ornaments:['trill'],tremolo:{strokes:3}}});
  const events=practiceExpressionEvents([drum],{isPercussion:event=>event.partId==='d'});
  assert.equal(events.length,8);
  assert.ok(events.every(event=>event.midi===38&&event.partId==='d'));
  close(events[0].time,0);
  close(events.at(-1).time+events.at(-1).duration,drum.duration);
});

test('metered tremolo follows the performed BPM ramp, including a repeated bar',()=>{
  const changes = [{beat:0,bpm:90},{beat:4,bpm:180,transition:'linear'}];
  const duration = tempoSeconds(changes,0,4);
  const bars = [{time:0,length:4,changes},{time:duration,length:4,changes}];
  const start=duration+tempoSeconds(changes,0,1);
  const source=note({time:start,duration:tempoSeconds(changes,1,2),loop:2,expression:{tremolo:{strokes:2}}});
  const events=practiceExpressionEvents([source],{bars});
  assert.equal(events.length,4);
  assert.ok(events.every(event=>event.loop===2&&event.expression===source.expression&&event.ornamental));
  for(const [index,event] of events.entries()){
    const beat=1+index/4;
    close(event.time,duration+tempoSeconds(changes,0,beat));
    close(event.duration,tempoSeconds(changes,beat,beat+.25));
  }
  assert.equal(events[0].time,source.time);
  close(events.at(-1).time+events.at(-1).duration,source.time+source.duration);
});

test('trills and turns use the key, and mordents respect enharmonic spelling',()=>{
  const decorate=(midi,ornament,context,spelling)=>practiceExpressionEvents([note({midi,spelling,expression:{ornaments:[ornament]}})],{keyAt:()=>context});
  const trill=decorate(64,'trill',{key:'E',mode:'minor'});
  assert.deepEqual(midiOf(trill).slice(0,5),[64,66,64,66,64]);
  assert.deepEqual(midiOf(decorate(67,'turn',{key:'G'})),[69,67,66,67]);
  assert.deepEqual(midiOf(decorate(67,'inverted-turn',{key:'G'})),[66,67,69,67]);
  const late=decorate(67,'delayed-turn',{key:'G'});
  assert.deepEqual(midiOf(late),[67,69,67,66,67]);
  assert.ok(late[0].duration>late[1].duration);
  assert.deepEqual(midiOf(decorate(68,'mordent',{key:'C'},{step:'G',alter:1,octave:4})),[68,65,68]);
  assert.deepEqual(midiOf(decorate(67,'inverted-mordent',{key:'G'})),[67,69,67]);
  assert.deepEqual(midiOf(decorate(64,'shake',{key:'E',mode:'minor'})).slice(0,4),[64,66,64,66]);
  assert.equal(trill[1].originalMidi,64);
  assert.equal(trill[0].originalMidi,undefined);
});

test('a written enharmonic neighbour stays in the correct octave',()=>{
  const ornament=(midi,step,alter,mark)=>practiceExpressionEvents([note({midi,
    spelling:{step,alter,octave:4},expression:{ornaments:[mark]}})]);
  assert.deepEqual(midiOf(ornament(65,'E',1,'inverted-mordent')),[65,65,65]);
  assert.deepEqual(midiOf(ornament(64,'F',-1,'mordent')),[64,64,64]);
  assert.deepEqual(midiOf(ornament(71,'B',0,'turn')),[72,71,69,71]);
  assert.deepEqual(midiOf(ornament(60,'C',0,'mordent')),[60,59,60]);
});

test('before-beat ornaments preserve the written attack and on-beat grace starts on it',()=>{
  const source=note({expression:{grace:{midi:59,placement:'before',slash:true}},hairpinEnvelope:{start:0}});
  const other=note({partId:'other',midi:67});
  const [pickup,principal,untouched]=practiceExpressionEvents([source,other]);
  assert.deepEqual(midiOf([pickup,principal,untouched]),[59,60,67]);
  assert.ok(pickup.time<0&&pickup.time>=-.055);
  close(pickup.time+pickup.duration,0);
  assert.equal(principal,source);
  assert.equal(untouched,other);
  assert.equal(pickup.hairpinEnvelope,source.hairpinEnvelope);
  const [slide1,slide2,main]=practiceExpressionEvents([note({midi:67,expression:{ornaments:['schleifer']}})],{keyAt:()=>({key:'G'})});
  assert.deepEqual(midiOf([slide1,slide2,main]),[64,66,67]);
  close(slide2.time+slide2.duration,main.time);
  const [graceOn,target]=practiceExpressionEvents([note({time:1,expression:{grace:{midi:59,placement:'on'}}})]);
  assert.equal(graceOn.time,1);
  close(target.time,1.25);
  close(target.time+target.duration,1.5);
});

test('a grace attack keeps the playing technique but has no principal bend or fade',()=>{
  for(const placement of ['before','on']){
    const expression={grace:{midi:59,placement},bend:{semitones:2},whammy:{semitones:-1},
      techniques:['pizzicato','wide-vibrato','fade-in'],articulations:['scoop']};
    const source=note({time:1,expression,practiceGain:{from:.3,to:1,seconds:.5}});
    const [pickup,principal]=practiceExpressionEvents([source]);
    assert.deepEqual(midiOf([pickup,principal]),[59,60]);
    assert.deepEqual(pickup.expression,{techniques:['pizzicato']});
    assert.equal(pickup.practiceGain,undefined);
    assert.equal(principal.expression,expression);
    assert.equal(principal.practiceGain,source.practiceGain);
  }
  const schleifer=note({midi:67,expression:{ornaments:['schleifer'],bend:{semitones:1}}});
  const [low,high,principal]=practiceExpressionEvents([schleifer]);
  assert.equal(low.expression,undefined);
  assert.equal(high.expression,undefined);
  assert.equal(principal,schleifer);
});

test('new pickup timing never overlaps an already held note of the same pitch',()=>{
  const held=note({time:0,midi:59,duration:1});
  const target=note({time:1,expression:{grace:{midi:59,placement:'before',slash:true}}});
  const original=[held,target];
  assert.equal(practiceExpressionEvents(original),original);
});

test('a down-brush follows the physical string order and preserves the chord end',()=>{
  const string3=note({time:.5,midi:64,string:3,expression:{techniques:['brush-down']}});
  const string2=note({time:.5,midi:62,string:2});
  const string1=note({time:.5,midi:72,string:1});
  const unrelated=note({time:.5,midi:60,staff:2});
  const events=practiceExpressionEvents([string1,string2,string3,unrelated]);
  assert.deepEqual(events.filter(event=>event.staff!==2).map(event=>event.midi),[64,62,72]);
  assert.equal(events[0].time,.5);
  assert.equal(events[1],unrelated);
  for(const event of events)close(event.time+event.duration,1);
});

test('switching an authored down-brush to an up-brush reverses the real attack sequence',()=>{
  const down={techniques:['brush-down','palm-mute']};
  const up={techniques:expressionMarkValues(down,'techniques','brush-up',false)};
  const chord=expression=>[note({midi:64,string:3,expression}),note({midi:62,string:2}),note({midi:72,string:1})];
  assert.deepEqual(midiOf(practiceExpressionEvents(chord(down))),[64,62,72]);
  const playback=practiceExpressionEvents(chord(up));
  assert.deepEqual(midiOf(playback),[72,62,64]);
  assert.deepEqual(playback[2].expression.techniques,['palm-mute','brush-up']);
  for(const event of playback)close(event.time+event.duration,.5);
});

test('arpeggio direction follows pitch and a rasgueado produces three audible sweeps',()=>{
  const chord=mark=>[note({midi:60,string:5,expression:{techniques:[mark]}}),
    note({midi:64,string:3}),note({midi:67,string:2})];
  const arpeggio=practiceExpressionEvents(chord('arpeggio-down'));
  assert.deepEqual(midiOf(arpeggio),[67,64,60]);
  assert.equal(arpeggio[0].time,0);
  const fan=practiceExpressionEvents(chord('rasgueado'));
  assert.deepEqual(midiOf(fan),[60,64,67,60,64,67,60,64,67]);
  close(fan.at(-1).time+fan.at(-1).duration,.5);
  const fast=practiceExpressionEvents(chord('rasgueado'),{bars:[{time:0,length:4,changes:[{beat:0,bpm:200}]}]});
  assert.deepEqual(midiOf(fast),midiOf(fan));
});

test('dense tremolo keeps audible durations and bounds the event count',()=>{
  const bars=[{time:0,length:4,changes:[{beat:0,bpm:600}]}];
  const source=note({duration:.1,expression:{tremolo:{strokes:5}}});
  const events=practiceExpressionEvents([source],{bars});
  assert.ok(events.length>2&&events.length<9);
  assert.ok(events.every(event=>event.duration>=.012-1e-7));
  assert.throws(()=>practiceExpressionEvents([source],{bars,maxEvents:3}),/kortere oefenpassage/);
});
