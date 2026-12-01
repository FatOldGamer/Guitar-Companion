import test from 'node:test';
import assert from 'node:assert/strict';
import {writtenTempoRamps} from '../src/notation.mjs';

const score=tempoMap=>({tempo:120,tempoMap,measures:Array.from({length:3},(_,i)=>({start:i*4,length:4,numerator:4,denominator:4}))});

test('a written ramp is labelled at its start before the first destination, including an implicit initial tempo',()=>{
  const source=score([{beat:8,bpm:160,transition:'linear'}]),before=structuredClone(source);
  assert.deepEqual(writtenTempoRamps(source),[{beat:0,measure:0,kind:'accel',fromBpm:120,toBpm:160,label:'accel.'}]);
  assert.deepEqual(source,before);
});

test('the incoming beforeBpm endpoint determines ritardando even when the destination jumps upwards',()=>{
  const source=score([{beat:4,bpm:140,beforeBpm:90,transition:'linear'},{beat:8,bpm:160,transition:'linear'}]);
  assert.deepEqual(writtenTempoRamps(source),[
    {beat:0,measure:0,kind:'rit',fromBpm:120,toBpm:90,label:'rit.'},
    {beat:4,measure:1,kind:'accel',fromBpm:140,toBpm:160,label:'accel.'},
  ]);
});

test('an inside-measure ramp states its actual starting beat instead of claiming the measure begins with a ramp',()=>{
  assert.equal(writtenTempoRamps(score([{beat:1.5,bpm:90},{beat:4,bpm:120,transition:'linear'}]))[0].label,'accel. vanaf tel 2,5');
  const compound={tempo:120,measures:[{start:0,length:2.5,numerator:5,denominator:8},{start:2.5,length:2.5,numerator:5,denominator:8}],
    tempoMap:[{beat:1,bpm:90},{beat:2.5,bpm:120,transition:'linear'}]};
  assert.deepEqual(writtenTempoRamps(compound),[{beat:1,measure:0,kind:'accel',fromBpm:90,toBpm:120,label:'accel. vanaf tel 3'}]);
});

test('abrupt changes, constant linear segments and ramps starting beyond the written score do not gain false labels',()=>{
  assert.deepEqual(writtenTempoRamps(score([{beat:4,bpm:90},{beat:8,bpm:90,transition:'linear'}])),[]);
  assert.deepEqual(writtenTempoRamps(score([{beat:12,bpm:90},{beat:16,bpm:120,transition:'linear'}])),[]);
});
