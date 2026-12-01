import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {BasicSoundBank,SoundBankLoader,SpessaSynthProcessor} from 'spessasynth_core';

const directory=new URL('../public/soundfonts/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('Acoustic Ensemble.sources.json',directory),'utf8'));
const SHA256=bytes=>createHash('sha256').update(bytes).digest('hex');
const load=async file=>SoundBankLoader.fromArrayBuffer(Uint8Array.from(await readFile(new URL(file,directory))).buffer);
await BasicSoundBank.ready;
const acoustic=await load(manifest.file);

test('four sampled instruments have complete ranges and verifiable source permissions',async()=>{
  const file=await readFile(new URL(manifest.file,directory));
  assert.equal(SHA256(file),manifest.sha256);
  assert.equal(file.byteLength,manifest.bytes);
  assert.equal(manifest.attackAlignment,'direct');
  assert.deepEqual(acoustic.presets.map(preset=>preset.program),[24,56,57,65]);
  assert.equal(acoustic.samples.length,400);
  for(const license of Object.values(manifest.licenses)){
    const source=await readFile(new URL(license.filename,directory));
    assert.equal(SHA256(source),license.sha256);
    if(license.license==='CC0-1.0'){
      assert.match(license.revision,/^[0-9a-f]{40}$/);
      assert.match(source.toString('utf8'),/CC0|Creative Commons Zero/i);
    }else{
      assert.equal(license.license,'Unrestricted project use');
      assert.equal(license.sourceUrl,'https://theremin.music.uiowa.edu/MIS.html');
      assert.match(source.toString('utf8'),/may be downloaded and used for any projects, without restrictions/i);
    }
  }
  for(const preset of acoustic.presets){
    for(let key=0;key<=127;key++){
      for(const velocity of [1,43,48,64,84,85,127])assert.equal(preset.getVoiceParameters(key,velocity).length,1,`${preset.name} note ${key} velocity ${velocity}`);
    }
  }
  for(const sample of acoustic.samples)assert.ok(sample.isCompressed&&sample.loopStart<sample.loopEnd&&sample.loopEnd<=sample.sampleLength);
});

test('the aligned recordings retain their pitch, velocity layers and playable loops',()=>{
  const presets=new Map([[24,'guitar'],[56,'trumpet'],[57,'trombone'],[65,'alto-sax']]);
  const samplesByName=new Map(acoustic.samples.map(sample=>[sample.name,sample]));
  for(const {program,samples} of manifest.programs){
    for(const {root,layer,attackTrimFrames,loopStart,loopEnd,frames,pitchCorrection,sourceSha256} of samples){
      const sample=samplesByName.get(`${presets.get(program)}-${root}-${layer}`);
      assert.ok(sample);
      assert.equal(sample.originalKey,root);
      assert.equal(sample.pitchCorrection,pitchCorrection);
      assert.equal(sample.loopStart,loopStart);
      assert.equal(sample.loopEnd,loopEnd);
      assert.ok(loopEnd<=frames);
      assert.match(sourceSha256,/^[a-f0-9]{64}$/);
      assert.ok(Number.isInteger(attackTrimFrames)&&attackTrimFrames>=0&&attackTrimFrames<manifest.sampleRate*.32);
    }
  }
  for(const {program,samples} of manifest.programs.filter(row=>[56,57].includes(row.program))){
    const [low,high]=program===56?[52,86]:[40,72];
    for(let layer=1;layer<=3;layer++)for(let pitch=low;pitch<=high;pitch++){
      const sample=samples.find(row=>row.layer===layer&&row.root===pitch);
      assert.ok(sample,`GM ${program}, toon ${pitch}, laag ${layer}: gebruik een opname van de klinkende toon`);
      assert.match(sample.url,/^https:\/\/theremin\.music\.uiowa\.edu\//);
      assert.ok(sample.loopStart+sample.attackTrimFrames>=Math.round(.8*manifest.sampleRate),'Het natuurlijke toonverloop duurt vanaf de bronaanslag tot minstens 800 ms.');
    }
  }
});

test('Spessa plays recorded Antibes instruments and keeps the general library',async context=>{
  const old=await load('MS Basic.sf3');
  const rate=48000,block=128;
  const synth=new SpessaSynthProcessor(rate,{effectsEnabled:false});
  await synth.ready;
  context.after(()=>synth.destroy());
  synth.soundBankManager.addSoundBank(old,'ms-basic');
  const choices=[[24,65],[56,77],[57,65],[65,77]];
  function render(program,pitch){
    synth.stopAll(true);
    synth.programChange(0,program);
    const waveform=new Float32Array(block*420),right=new Float32Array(block);
    synth.noteOn(0,pitch,88);
    for(let index=0;index<waveform.length;index+=block)synth.process(waveform.subarray(index,index+block),right);
    return waveform;
  }
  const basicWaveforms=new Map(choices.map(([program,pitch])=>[program,render(program,pitch)]));
  synth.soundBankManager.addSoundBank(acoustic,'acoustic-ensemble');
  synth.soundBankManager.priorityOrder=['acoustic-ensemble','ms-basic'];
  for(const [program,pitch] of choices){
    const waveform=render(program,pitch);
    assert.match(synth.midiChannels[0].preset.name,/^Acoustic /);
    // A preset name alone does not prove a different sound. Compare rendered
    // samples with level factored out, since turning MS Basic up is no change of timbre.
    const basic=basicWaveforms.get(program);
    let cross=0,recordedEnergy=0,basicEnergy=0;
    for(let index=Math.round(rate*.06);index<Math.round(rate*.2);index++){
      cross+=waveform[index]*basic[index];
      recordedEnergy+=waveform[index]**2;
      basicEnergy+=basic[index]**2;
    }
    const correlation=cross/Math.sqrt(recordedEnergy*basicEnergy);
    assert.ok(Math.abs(correlation)<.995,`${synth.midiChannels[0].preset.name} geeft dezelfde PCM-vorm als MS Basic`);
    const windows=[];
    for(let start=0;start<waveform.length;start+=48){
      const points=waveform.subarray(start,start+48);
      windows.push(Math.sqrt(points.reduce((sum,value)=>sum+value*value,0)/points.length));
    }
    const reference=windows.slice(20,250).toSorted((a,b)=>a-b)[150];
    const first=windows.findIndex((value,i)=>value>=reference*.22&&(windows[i+1]??0)>=reference*.16);
    assert.ok(reference>.002,`GM ${program} moet hoorbaar zijn`);
    assert.ok(first>=0&&first<=30,`GM ${program} begint op ${first} ms`);
    assert.ok(windows.every(Number.isFinite));
    if(program!==24)assert.ok(windows.slice(-120).some(value=>value>=reference*.4),`GM ${program} houdt de noot hoorbaar vast`);
    context.diagnostic(`${synth.midiChannels[0].preset.name}, MIDI ${pitch}, first audible window ${first} ms, RMS reference ${reference.toFixed(5)}`);
  }
  for(const program of [0,41,73,118]){
    synth.programChange(0,program);
    assert.equal(synth.midiChannels[0].preset.program,program);
    assert.ok(!synth.midiChannels[0].preset.name.startsWith('Acoustic '));
  }
});

test('the recorded Antibes pitches have a simultaneous PCM onset and prompt articulation',async ()=>{
  const usableRanges=[[24,48,65],[56,60,77],[57,48,65],[65,60,77]];
  for(const rate of [44100,48000]){
    const synth=new SpessaSynthProcessor(rate,{effectsEnabled:false});
    await synth.ready;
    synth.soundBankManager.addSoundBank(await load(manifest.file),'acoustic-ensemble');
    try{
      const block=128,window=Math.round(rate*.005),half=Math.floor(window/2),hop=Math.round(rate*.00025);
      const pad=2*block,duration=block*Math.ceil(rate*.20/block);
      for(const [program,lowest,highest] of usableRanges){
        synth.programChange(0,program);
        assert.match(synth.midiChannels[0].preset?.name??'',/^Acoustic /);
        const horizon=Math.round(rate*([56,57].includes(program)?.18:.12));
        for(let pitch=lowest;pitch<=highest;pitch++){
          synth.stopAll(true);
          const left=new Float32Array(pad+duration),right=new Float32Array(block);
          for(let index=0;index<pad;index+=block)synth.process(left.subarray(index,index+block),right);
          synth.noteOn(0,pitch,88);
          for(let index=pad;index<left.length;index+=block)synth.process(left.subarray(index,index+block),right);
          const first=left.findIndex(value=>Math.abs(value)>1e-7);
          const label=`GM ${program}, MIDI ${pitch} bij ${rate} Hz`;
          assert.ok(first>=pad&&first<=pad+Math.ceil(rate*.0005),`${label}: eerste hoorbare sample op het tijdstip van de noot`);
          const levels=[];
          for(let start=pad-half;start<=pad+horizon;start+=hop){
            let energy=0;
            for(let frame=start;frame<start+window;frame++)energy+=left[frame]**2;
            levels.push(Math.sqrt(energy/window));
          }
          const peak=Math.max(...levels);
          const onset=ratio=>levels.findIndex((level,index)=>level>=peak*ratio&&(levels[index+1]??0)>=peak*ratio*.90)*hop/rate;
          const firstArticulation=onset(.14),strongArticulation=onset(.40);
          assert.ok(firstArticulation>=0&&firstArticulation<=.0016,`${label}: aanzet na ${(firstArticulation*1000).toFixed(2)} ms`);
          assert.ok(strongArticulation>=0&&strongArticulation<=.007,`${label}: duidelijke aanslag na ${(strongArticulation*1000).toFixed(2)} ms`);
        }
      }
    }finally{synth.destroy();}
  }
});
