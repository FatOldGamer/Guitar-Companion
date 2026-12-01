import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {SoundBankLoader,SpessaSynthProcessor} from 'spessasynth_core';
import {recordingAddress,recordingBank} from '../src/recording-library.mjs';
import {NYLON_RECORDING_GAIN_DB,recordingNoteVelocity} from '../src/instrument-audio.mjs';
import {limitPracticeInstrumentMix} from '../src/practice-channel-eq.mjs';

const sampleRate=48000,quantum=128,frames=24576;
const nylonGain=10 ** (NYLON_RECORDING_GAIN_DB/20),masterGain=.55;
const nylon=recordingBank('gc:classical-nylon-guitar');
const saxophone=recordingBank('gc:alto-sax-eb');

async function sampler(t) {
  const synth=new SpessaSynthProcessor(sampleRate,{effectsEnabled:false});
  t.after(()=>synth.destroy());
  await synth.ready;
  for(const bank of [nylon,saxophone]){
    const bytes=await readFile(new URL(`../public/soundfonts/${bank.file}`,import.meta.url));
    synth.soundBankManager.addSoundBank(SoundBankLoader.fromArrayBuffer(Uint8Array.from(bytes).buffer),bank.id);
  }
  function assign(channel,bank,gain,pan) {
    const {bankMSB,bankLSB,program}=recordingAddress(bank);
    const state=synth.midiChannels[channel];
    state.setDrums(false);
    synth.controllerChange(channel,0,bankMSB);
    synth.controllerChange(channel,32,bankLSB);
    synth.programChange(channel,program);
    assert.deepEqual([state.preset.bankMSB,state.preset.bankLSB,state.preset.program],[bankMSB,bankLSB,program]);
    state.setSystemParameter('gain',gain);
    synth.controllerChange(channel,7,100);
    synth.controllerChange(channel,10,64);
    state.setSystemParameter('pan',pan);
  }
  return function render({notes,velocity=88,gain=1,mixed=false,sax=false,changes=new Map()}) {
    synth.stopAll(true);
    assign(0,nylon,gain,0);
    assign(1,saxophone,1,0);
    for(const midi of notes)synth.noteOn(0,midi,velocity);
    if(sax)synth.noteOn(1,65,88);
    const wave=[new Float32Array(frames),new Float32Array(frames)];
    for(let offset=0;offset<frames;offset+=quantum){
      for(const [parameter,value] of Object.entries(changes.get(offset)??{}))synth.midiChannels[0].setSystemParameter(parameter,value);
      synth.process(wave[0].subarray(offset,offset+quantum),wave[1].subarray(offset,offset+quantum));
    }
    limitPracticeInstrumentMix(wave);
    const mixGain=mixed?masterGain/Math.sqrt(2):masterGain;
    for(const data of wave)for(let frame=0;frame<data.length;frame++)data[frame]*=mixGain;
    return wave;
  };
}

function rms(samples,from=0,to=samples.length){
  let sum=0;
  for(let frame=from;frame<to;frame++)sum+=samples[frame]**2;
  return Math.sqrt(sum/(to-from));
}

function peak(wave) {
  let highest=0;
  for(const channel of wave)for(const sample of channel){
    assert.ok(Number.isFinite(sample));
    highest=Math.max(highest,Math.abs(sample));
  }
  return highest;
}

test('nylon gain lifts recorded attacks and sustained tone while keeping chord headroom',async t=>{
  const render=await sampler(t);
  for(const midi of [40,55,69,83]){
    const before=render({notes:[midi]});
    const after=render({notes:[midi],gain:nylonGain});
    for(const [start,end] of [[0,1536],[1968,7152],[7152,16384]]){
      const original=rms(before[0],start,end);
      assert.ok(original>1e-5,`MIDI ${midi} levert echte audio in dit meetvenster.`);
      const change=20*Math.log10(rms(after[0],start,end)/original);
      assert.ok(Math.abs(change-NYLON_RECORDING_GAIN_DB)<.08,`MIDI ${midi} verandert ${change.toFixed(2)} dB.`);
    }
  }
  const chords=[{name:'Open E',notes:[40,47,52,56,59,64]},
    {name:'F♯ mineur met barré',notes:[42,49,54,57,61,66]},
    {name:'F♯ met twee gelijke tonen',notes:[42,49,54,61,66,66]}];
  for(const chord of chords) for(const mixed of [false,true]){
    const crest=peak(render({notes:chord.notes,gain:nylonGain*2,velocity:127,mixed,sax:mixed}));
    const clickHeadroom=.27*masterGain;
    assert.ok(crest>.02&&crest+clickHeadroom<.97,`Zessnarig akkoord op 200% behoudt ruimte voor een klik (piek ${crest.toFixed(4)}).`);
    t.diagnostic(`${chord.name} · ${mixed?'met altsaxofoon':'solo'}: piek ${(20*Math.log10(crest)).toFixed(2)} dBFS.`);
  }
});

test('pianissimo guitar samples are audible while quiet dynamics remain ordered',async t=>{
  const render=await sampler(t);
  const note=[69],start=1968,end=7152;
  const level=(velocity,gain)=>rms(render({notes:note,velocity,gain})[0],start,end);
  const velocities=[16,26,38,50,62,78].map(velocity=>recordingNoteVelocity({velocity},nylon));
  assert.ok(velocities.every((value,index)=>index===0||value>velocities[index-1]));
  const oldPP=level(38,10 ** (13/20)),pp=level(velocities[2],nylonGain),p=level(velocities[3],nylonGain);
  const normal=level(88,nylonGain),clarity=20*Math.log10(pp/oldPP),relative=20*Math.log10(pp/normal);
  assert.ok(clarity>8&&relative<-5&&pp<p&&p<normal,`pp verandert ${clarity.toFixed(2)} dB en ligt ${relative.toFixed(2)} dB onder de gewone aanslag.`);
  t.diagnostic(`pp ${clarity.toFixed(2)} dB luider, ${relative.toFixed(2)} dB onder de gewone aanslag`);
});

test('live gain, mute and hard pan change a sounding note without retriggering it',async t=>{
  const render=await sampler(t);
  const reference=render({notes:[69],gain:nylonGain});
  const before=render({notes:[69],gain:nylonGain*2});
  const mixed=render({notes:[69],gain:nylonGain,changes:new Map([
    [4096,{gain:0}],[8192,{gain:nylonGain,pan:-1}],[12288,{pan:1}],
  ])});
  assert.ok(Math.abs(rms(before[0],128,2560)/rms(reference[0],128,2560)-2)<.002,'200% doubles a quiet test signal.');
  assert.equal(rms(mixed[0],4096,8192),0,'Mute silences the sounding note.');
  assert.equal(rms(mixed[1],4096,8192),0);
  assert.ok(rms(mixed[0],8192,12288)>.001,'Unmute resumes the tail of the same attack.');
  assert.ok(rms(mixed[1],8192,12288)<.00001,'Left pan attenuates the right output.');
  assert.ok(rms(mixed[1],12288,16384)>.001,'Right pan restores the opposite output.');
  assert.ok(rms(mixed[0],12288,16384)<.00001);
});

test('nylon gain does not boost the other sample channel in the same synth',async t=>{
  const render=await sampler(t);
  const notes=[69],mixed=true;
  const reference=render({notes:[],sax:true,mixed});
  const guitar=render({notes,gain:nylonGain,mixed});
  const both=render({notes,gain:nylonGain,sax:true,mixed});
  for(const [channel,isolated] of reference.entries()){
    assert.ok(rms(isolated)>.001,'De opgenomen altsaxofoon klinkt in de controle.');
    const residual=both[channel].map((sample,frame)=>sample-guitar[channel][frame]-isolated[frame]);
    assert.ok(rms(residual)/rms(isolated)<.002,'De altsaxofoon behoudt exact zijn eigen niveau.');
  }
});
