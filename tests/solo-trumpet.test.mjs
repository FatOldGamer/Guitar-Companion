import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {SoundBankLoader,SpessaSynthProcessor} from 'spessasynth_core';
import {playbackPreset} from '../src/instruments.mjs';
import {TRUMPET_BANK,TROMBONE_BANK,soloRecordingBank} from '../src/recorded-solo-instruments.mjs';

const root=new URL('../public/soundfonts/',import.meta.url);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');

function openingPitchCents(wave,midi){
  const expected=48000/(440*2**((midi-69)/12));
  const first=Math.floor(expected*.94),last=Math.ceil(expected*1.06);
  const correlations=[];
  for(let lag=first;lag<=last;lag++){
    let ab=0,aa=0,bb=0;
    for(let i=240;i<1440;i++){
      const a=wave[i],b=wave[i+lag];
      ab+=a*b;aa+=a*a;bb+=b*b;
    }
    correlations.push(ab/Math.sqrt(aa*bb));
  }
  const best=correlations.indexOf(Math.max(...correlations));
  return 1200*Math.log2(expected/(first+best));
}

test('only the ordinary GM trumpet uses the recorded B-flat trumpet',()=>{
  assert.equal(soloRecordingBank(playbackPreset(56)),TRUMPET_BANK);
  assert.equal(soloRecordingBank(playbackPreset(59)),undefined);
  const legacy=playbackPreset('gc:trumpet:harmon');
  assert.equal(legacy.program,59,'Saved mute choices retain their standard GM sound.');
  assert.equal(soloRecordingBank(legacy),undefined);
  assert.equal(soloRecordingBank(playbackPreset(57)),TROMBONE_BANK);
});

test('one recorded B-flat trumpet covers all dynamics with tuned attacks and short releases',async t=>{
  const [bytes,manifest]=await Promise.all([readFile(new URL(TRUMPET_BANK.file,root)),readFile(new URL('GC Solo Trumpet.sources.json',root),'utf8').then(JSON.parse)]);
  assert.equal(hash(bytes),manifest.sha256);
  assert.equal(bytes.length,manifest.bytes);
  assert.equal(manifest.attackAlignment,'direct');
  assert.deepEqual(Object.keys(manifest.licenses),['iowa']);
  assert.equal(manifest.licenses.iowa.license,'Unrestricted project use');
  assert.equal(manifest.licenses.iowa.performer,'Aren Van Houzen');
  assert.match(manifest.licenses.iowa.recording,/Bach 180S37/);
  assert.equal(manifest.programs.length,1);
  assert.equal(manifest.programs[0].samples.length,107);
  assert.equal(manifest.programs[0].releaseMs,35);
  assert.deepEqual(new Set(manifest.programs[0].samples.map(sample=>sample.source)),new Set(['iowa']));
  assert.deepEqual(new Set(manifest.programs[0].samples.map(sample=>sample.layer)),new Set([1,2,3]));
  const soundfont=SoundBankLoader.fromArrayBuffer(Uint8Array.from(bytes).buffer);
  const {program}=TRUMPET_BANK;
  assert.deepEqual(soundfont.presets.map(preset=>[preset.bankMSB,preset.bankLSB,preset.program]),[[TRUMPET_BANK.bankMSB,TRUMPET_BANK.bankLSB,program]]);
  assert.equal(soundfont.samples.length,107);
  const synth=new SpessaSynthProcessor(48000,{effectsEnabled:false});
  t.after(()=>synth.destroy());
  await synth.ready;
  synth.soundBankManager.addSoundBank(soundfont,TRUMPET_BANK.id);
  synth.midiChannels[0].setDrums(false);
  synth.controllerChange(0,0,TRUMPET_BANK.bankMSB);
  synth.controllerChange(0,32,TRUMPET_BANK.bankLSB);
  function render(velocity,{midi=77,noteOffAt=-1}={}){
    synth.stopAll(true);
    synth.programChange(0,program);
    const preset=synth.midiChannels[0].preset;
    assert.deepEqual([preset.bankMSB,preset.bankLSB,preset.program],[TRUMPET_BANK.bankMSB,TRUMPET_BANK.bankLSB,program]);
    const left=new Float32Array(12288),right=new Float32Array(128);
    synth.noteOn(0,midi,velocity);
    for(let i=0;i<left.length;i+=128){
      if(i===noteOffAt)synth.noteOff(0,midi);
      synth.process(left.subarray(i,i+128),right);
    }
    const first=left.findIndex(sample=>Math.abs(sample)>1e-5);
    assert.ok(first>=0&&first<=96,`${preset.name} produces its first signal within 2 ms (${first} samples).`);
    assert.ok(left.every(Number.isFinite));
    return left;
  }
  const [preset]=soundfont.presets;
  for(let note=52;note<=87;note++)for(const velocity of [24,63,88,116])assert.equal(preset.getVoiceParameters(note,velocity).length,1);
  const signature=velocity=>hash(Buffer.from(render(velocity).buffer));
  assert.equal(new Set([24,88,116].map(signature)).size,3);
  for(const midi of [60,63,64,65]){
    const cents=openingPitchCents(render(88,{midi}),midi);
    assert.ok(Math.abs(cents)<35,`De gewone trompettoon ${midi} begint binnen 35 cent (${cents.toFixed(1)}).`);
  }
  const edge=7168;
  const rms=(wave,start)=>Math.sqrt(wave.subarray(start,start+240).reduce((sum,value)=>sum+value*value,0)/240);
  for(const midi of [60,65,72,77]){
    const wave=render(88,{midi,noteOffAt:edge});
    assert.ok(rms(wave,edge+480)<rms(wave,edge-240)*.16,`De vorige trompettoon ${midi} valt minstens 16 dB weg binnen 10 ms.`);
    assert.ok(rms(wave,edge+960)<rms(wave,edge-240)*.02,`De vorige trompettoon ${midi} valt minstens 34 dB weg binnen 20 ms.`);
  }
});
