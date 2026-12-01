import test from 'node:test';
import assert from 'node:assert/strict';
import {startInputCheck} from '../src/input-check.mjs';

function setup(options = {}) {
  const log = [],callbacks = new Map();
  let frame = new Float32Array(2048),nextTimer = 0;
  const tracks = [{stop:()=>log.push('track-a')},{stop:()=>log.push('track-b')}];
  const stream = {getTracks:()=>tracks};
  const analyser = {
    fftSize:2048,disconnect:()=>log.push('analyser-disconnect'),
    getFloatTimeDomainData:samples=>{if(options.readError) throw options.readError;samples.set(frame);},
  };
  const context = {
    state:'running',destination:{destination:true},close:async()=>log.push('context-close'),
    createMediaStreamSource:media=>{
      assert.equal(media,stream);
      return {connect:node=>{assert.equal(node,analyser);log.push('connect-analyser');},disconnect:()=>log.push('source-disconnect')};
    },
    createAnalyser:()=>analyser,
  };
  const dependencies = {
    getUserMedia:async request=>{assert.deepEqual(request,{audio:true,video:false});log.push('get-user-media');return stream;},
    AudioContext:class {constructor(){if(options.contextError)throw options.contextError;return context;}},
    setInterval:(callback,ms)=>{assert.equal(ms,80);callbacks.set(++nextTimer,callback);return nextTimer;},
    clearInterval:id=>{assert.ok(callbacks.delete(id));log.push('cancel-timer');},
  };
  return {dependencies,log,context,callbacks,stream,
    frame:samples=>{frame=samples;},
    tick:()=>{for(const callback of callbacks.values()) callback();},
  };
}

test('an explicit input check reports signal level without routing audio to the speakers',async()=>{
  const meter = setup(),levels = [];
  assert.deepEqual(meter.log,[]);
  const check = await startInputCheck({dependencies:meter.dependencies,onLevel:level=>levels.push(level)});
  assert.equal(levels.length,1);
  assert.deepEqual(levels[0],{rms:0,peak:0,active:false,clipping:false});
  const samples = new Float32Array(2048).fill(.125);
  samples[0] = -1;
  meter.frame(samples);
  meter.tick();
  assert.ok(levels[1].rms>.125 && levels[1].rms<.13);
  assert.deepEqual([levels[1].peak,levels[1].active,levels[1].clipping],[1,true,true]);
  assert.equal(meter.log.filter(entry=>entry === 'connect-analyser').length,1);
  check.stop();
  check.stop();
  meter.tick();
  assert.equal(levels.length,2);
  for(const name of ['track-a','track-b','source-disconnect','analyser-disconnect','context-close','cancel-timer']) {
    assert.equal(meter.log.filter(entry=>entry === name).length,1,name);
  }
});

test('abort before permission skips capture and abort during permission releases a late stream',async()=>{
  const initial = setup(),before = new AbortController();
  before.abort();
  await assert.rejects(()=>startInputCheck({dependencies:initial.dependencies,signal:before.signal}),{name:'AbortError'});
  assert.deepEqual(initial.log,[]);
  const late = setup(),signal = new AbortController();
  let grant;
  late.dependencies.getUserMedia = ()=>new Promise(resolve=>{grant=resolve;});
  const pending = startInputCheck({dependencies:late.dependencies,signal:signal.signal});
  await Promise.resolve();
  signal.abort();
  await assert.rejects(pending,{name:'AbortError'});
  grant(late.stream);
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(late.log,['track-a','track-b']);
  assert.equal(late.callbacks.size,0);
});

test('startup and sampling failures release input and reach the error callback',async()=>{
  const problem = new Error('context failed'),startup = setup({contextError:problem}),errors = [];
  await assert.rejects(()=>startInputCheck({dependencies:startup.dependencies,onError:error=>errors.push(error)}),problem);
  assert.deepEqual(errors,[problem]);
  assert.deepEqual(startup.log,['get-user-media','track-a','track-b']);
  const readError = new Error('input interrupted'),reading = setup({readError});
  await assert.rejects(()=>startInputCheck({dependencies:reading.dependencies,onError:error=>errors.push(error)}),readError);
  assert.equal(errors.at(-1),readError);
  assert.equal(reading.callbacks.size,0);
  assert.ok(reading.log.includes('context-close'));
});

test('abort after starting stops the timer, all tracks and the audio context',async()=>{
  const meter = setup(),signal = new AbortController();
  const check = await startInputCheck({dependencies:meter.dependencies,signal:signal.signal});
  signal.abort();
  check.stop();
  assert.equal(meter.callbacks.size,0);
  assert.equal(meter.log.filter(entry=>entry === 'context-close').length,1);
  assert.equal(meter.log.filter(entry=>entry === 'track-a').length,1);
});
