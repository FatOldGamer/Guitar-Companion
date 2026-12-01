import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {SoundBankLoader,SpessaSynthProcessor} from 'spessasynth_core';
import {PLAYBACK_PRESETS,INSTRUMENTS,SOUND_LIBRARY} from '../src/instruments.mjs';
const root=path.resolve(import.meta.dirname,'..');
const output=path.join(root,'test-results/instruments-016');await fs.mkdir(output,{recursive:true});
const bytes=await fs.readFile(path.join(root,'public/soundfonts/MS Basic.sf3'));
assert.equal(createHash('sha256').update(bytes).digest('hex'),SOUND_LIBRARY.sha256);
const bank=SoundBankLoader.fromArrayBuffer(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
const synth=new SpessaSynthProcessor(22050,{effectsEnabled:false});await synth.ready;
synth.soundBankManager.addSoundBank(bank,'ms-basic');
assert.equal(PLAYBACK_PRESETS.length,synth.soundBankManager.presetList.length);
assert.equal(new Set(PLAYBACK_PRESETS.map(preset=>preset.id)).size,PLAYBACK_PRESETS.length);
for(const instrument of INSTRUMENTS)assert.ok(PLAYBACK_PRESETS.some(preset=>!preset.isDrum&&preset.bankMSB===0&&preset.bankLSB===0&&preset.program===instrument.program));
const results=[];
for(const preset of PLAYBACK_PRESETS){
  synth.stopAll(true);
  const channel=preset.isDrum?9:0;
  synth.controllerChange(channel,0,preset.bankMSB);synth.controllerChange(channel,32,preset.bankLSB);synth.programChange(channel,preset.program);
  const selected=synth.midiChannels[channel].preset;
  assert.ok(selected&&selected.program===preset.program&&selected.bankMSB===preset.bankMSB&&selected.bankLSB===preset.bankLSB&&selected.isDrum===preset.isDrum,`${preset.name}: requested patch was substituted`);
  const rawPreset=bank.presets.find(item=>item.program===preset.program&&item.bankMSB===preset.bankMSB&&item.bankLSB===preset.bankLSB&&item.isDrum===preset.isDrum);
  // SpessaSynth additionally exposes four editable GS user drum maps backed
  // by real bank samples; those are not independent raw SF3 preset records.
  assert.ok(rawPreset||preset.isDrum&&/^User Drum Set /.test(preset.name),`${preset.name}: missing exact sound-bank patch`);
  const sourcePreset=rawPreset??selected;
  // Marching and effect kits do not necessarily map GM kick/snare/hat keys.
  // Choose keys that this actual patch has populated at the tested velocity.
  const coveredKeys=Array.from({length:128},(_,key)=>key).filter(key=>sourcePreset.getVoiceParameters(key,88).length>0);
  assert.ok(coveredKeys.length,`${preset.name}: no populated keys`);
  const preferred=(preset.isDrum?[36,38,42]:[60,64,67]).filter(key=>coveredKeys.includes(key));
  const pitches=[...new Set([...preferred,...[.25,.5,.75].map(fraction=>coveredKeys[Math.floor((coveredKeys.length-1)*fraction)])])].slice(0,3);
  for(const pitch of pitches)synth.noteOn(channel,pitch,88);
  const left=new Float32Array(128),right=new Float32Array(128);
  let energy=0,peak=0,count=0;
  for(let block=0;block<180;block++){
    synth.process(left,right);
    for(const sample of left){assert.ok(Number.isFinite(sample),`${preset.name}: invalid audio`);energy+=sample*sample;peak=Math.max(peak,Math.abs(sample));count++;}
    if(block===120)for(const pitch of pitches)synth.noteOff(channel,pitch);
  }
  const rms=Math.sqrt(energy/count);
  assert.ok(rms>1e-7,`${preset.name}: silent preset`);
  results.push({...preset,presetSource:rawPreset?'sf3-preset':'synthesizer-user-drum-map',coveredKeys,pitches,rms,peak,status:'passed'});
  await fs.writeFile(path.join(output,'library-progress.json'),JSON.stringify({completed:results.length,total:PLAYBACK_PRESETS.length,last:results.at(-1)},null,2));
}
synth.destroy();
const report={status:'passed',library:SOUND_LIBRARY,gmInstruments:INSTRUMENTS.length,presets:results.length,
  checks:'All available patches independently synthesized with actual SF3 samples; finite non-silent audio; no substitute oscillators. This is a signal/content check, not a subjective listening review.',results};
await fs.writeFile(path.join(output,'library-verification.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify({status:report.status,gmInstruments:report.gmInstruments,presets:report.presets}));
