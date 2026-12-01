import assert from 'node:assert/strict';
import {test} from 'node:test';
import {tenorSlideEvents, tenorTransition, tromboneTransitions} from '../src/trombone-transitions.mjs';

const played = (midi, time, extra = {}) => ({midi, time, measure:1, loop:1, duration:.15, ...extra});

test('tenor uses a short slide in the same partial and a quick change between partials', () => {
  const f = played(65, 0), e = played(64, .15), d = played(62, .30), c = played(60, .45);
  const transitions = tromboneTransitions([f, e, d, c]);
  assert.deepEqual(transitions.get(f), {cents:-28, seconds:.018});
  assert.equal(transitions.get(e), undefined); // Positions 2 and 1, in different partials.
  assert.deepEqual(transitions.get(d), {cents:-28, seconds:.018});
  assert.deepEqual(tenorTransition(c, d), {cents:28, seconds:.018});
});

test('stepwise motion past the last slide position still changes partial', () => {
  assert.equal(tenorTransition(played(46, 0), played(47, .15)), undefined);
  assert.equal(tenorTransition(played(39, 0), played(40, .15)), undefined);
  assert.equal(tenorTransition(played(59, 0), played(65, .15)), undefined);
});

test('rests, repeats, accents and polyphony leave the tenor pitch wheel alone', () => {
  const f = played(65, .15);
  for(const next of [played(64, .31), played(65, .30), played(64, .30,{loop:2}),
    played(64, .30,{measure:5}), played(64, .30,{expression:{articulations:['accent']}}),
    played(64, .30,{partId:'other'})]){
    assert.equal(tromboneTransitions([f,next]).get(f), undefined);
  }
  const e = played(64, .30);
  assert.equal(tromboneTransitions([played(55,0,{duration:.25}),f,e]).get(f), undefined);
  assert.equal(tromboneTransitions([f,e,played(62,.30)]).get(f), undefined);
  assert.equal(tromboneTransitions([played(63,.15),f,e]).get(f), undefined);
  const repeated = played(65, .15, {beat:3});
  assert.equal(tromboneTransitions([repeated,played(64,.30,{beat:0})]).get(repeated), undefined);
});

test('wheel moves monotonically before the exact boundary and resets on it', () => {
  const rate = 48000, end = .45;
  for(const cents of [-28,28]){
    const events = tenorSlideEvents({cents,seconds:.018},end,rate);
    assert.deepEqual(events.at(-1), {time:end,value:8192});
    const curve = events.slice(0,-1);
    assert.equal(Math.round(curve.at(-1).time * rate), Math.round(end * rate) - 1);
    assert.ok(curve.every(({time,value},index)=>time>=end-.018&&time<end&&value>=0&&value<=16383
      &&(index===0||Math.sign(cents)*(value-curve[index-1].value)>=0)));
  }
});
