import assert from 'node:assert/strict';
import test from 'node:test';
import {applyPracticeChannelEq,configurePracticeChannelEq,legacyPracticeEqPoints,limitPracticeInstrumentMix} from '../src/practice-channel-eq.mjs';
import {PRACTICE_EQ_FREQUENCIES} from '../src/practice-mix.mjs';

const sampleRate=48000;

function toneGain(hertz,bands){
  const channel={outputLeft:new Float32Array(128),outputRight:new Float32Array(128)};
  configurePracticeChannelEq(channel,bands,sampleRate);
  let originalPower=0,filteredPower=0;
  for(let block=0;block<160;block++){
    const {outputLeft,outputRight}=channel;
    outputLeft.set(outputLeft.map((_,index)=>.05*Math.sin((block*128+index)*hertz*2*Math.PI/sampleRate)));
    outputRight.set(outputLeft);
    if(block>=80)for(const value of outputLeft)originalPower+=value*value;
    applyPracticeChannelEq(channel,128);
    assert.deepEqual(outputLeft,outputRight);
    if(block>=80)for(const value of outputLeft)filteredPower+=value*value;
  }
  configurePracticeChannelEq(channel,{lowDb:0,midDb:0,highDb:0},sampleRate);
  assert.equal(channel.guitaristEq,undefined);
  return 10*Math.log10(filteredPower/originalPower);
}

test('bass, mid and treble controls independently shape actual PCM frequencies',()=>{
  assert.ok(toneGain(100,{lowDb:9})>8);
  assert.ok(Math.abs(toneGain(4000,{lowDb:9}))<.1);
  assert.ok(Math.abs(toneGain(1000,{midDb:-7})+7)<.05);
  assert.ok(Math.abs(toneGain(80,{midDb:-7}))<.2);
  assert.ok(toneGain(11000,{highDb:9})>8.9);
  assert.ok(Math.abs(toneGain(100,{highDb:9}))<.05);
});

test('all ten graphic EQ controls shape their centre frequency in stereo',()=>{
  const frequencies=PRACTICE_EQ_FREQUENCIES;
  assert.deepEqual(frequencies,[70,180,320,600,1000,3000,6000,12000,14000,16000]);
  for(const [index,hertz] of frequencies.entries()){
    const target=index%2===0?7:-9;
    const eq=frequencies.map((_,band)=>band===index?target:0);
    assert.ok(Math.abs(toneGain(hertz,{eq,frequencies})-target)<.12,`Band van ${hertz} Hz`);
  }
  const eq=frequencies.map(hertz=>hertz===14000?8:0);
  assert.ok(Math.abs(toneGain(12000,{eq,frequencies}))<2);
  assert.ok(Math.abs(toneGain(16000,{eq,frequencies}))<2);
});

test('preamp affects a flat graphic or legacy EQ and zero graphic gains override old settings',()=>{
  const frequencies=PRACTICE_EQ_FREQUENCIES,eq=frequencies.map(()=>0);
  for(const frequency of [70,1000,16000]){
    assert.ok(Math.abs(toneGain(frequency,{preampDb:6})-6)<.01);
    assert.ok(Math.abs(toneGain(frequency,{eq,frequencies,preampDb:-5,lowDb:10,midDb:-3,highDb:12})+5)<.01);
  }
  const channel={outputLeft:new Float32Array(128),outputRight:new Float32Array(128)};
  configurePracticeChannelEq(channel,{eq:frequencies.map(hertz=>hertz===16000?12:0),frequencies},32000);
  assert.equal(channel.guitaristEq,undefined);
});

test('legacy handle positions reflect the actual legacy transfer response',()=>{
  const bands={lowDb:6,midDb:-5,highDb:3};
  for(const [index,point] of legacyPracticeEqPoints(bands).entries()){
    assert.ok(Math.abs(toneGain(PRACTICE_EQ_FREQUENCIES[index],bands)-point)<.04);
  }
});

test('output protection preserves note onset and quiet PCM with no lookahead',()=>{
  const dry=Float32Array.of(0,.2,-.9,1.1,-1.2,1.5,-4,4,0);
  const signal=[dry.slice(),dry.slice()];
  limitPracticeInstrumentMix(signal);
  assert.deepEqual(signal[0],signal[1]);
  assert.deepEqual(signal[0].slice(0,4),dry.slice(0,4));
  assert.equal(signal[0][8],0);
  for(let index=4;index<8;index++){
    assert.ok(Math.abs(signal[0][index])<=1.49001);
    assert.ok(Math.abs(signal[0][index]*.55)+.27*.55<1);
    assert.equal(Math.sign(signal[0][index]),Math.sign(dry[index]));
  }
});
