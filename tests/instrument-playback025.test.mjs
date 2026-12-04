import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {SoundBankLoader,SpessaSynthProcessor} from 'spessasynth_core';
import {INSTRUMENTS,PLAYBACK_PRESETS,SOUND_LIBRARY,playbackPreset} from '../src/instruments.mjs';
import {PracticeSession,planPractice} from '../src/practice.mjs';
import {projectBytes,parseProject} from '../src/project.mjs';
import {samplerAttackSchedule,soundfontAttackLead} from '../src/soundfont-attacks.mjs';

const fixture=()=>({title:'Meespeelklanken',key:'C',tempo:120,measures:[{start:0,length:4,numerator:4,denominator:4}],parts:[{id:'g',name:'Gitaar',instrument:'guitar',notes:[{beat:0,duration:1,midi:60},{beat:1,duration:1,midi:64},{beat:2,duration:1,midi:67}],chords:[]}]});
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('aligned recordings start on the scored frame and legacy pre-roll preserves fast note gates',()=>{
  for(const program of [24,56,57,65])assert.equal(soundfontAttackLead(playbackPreset(program),77,'acoustic-ensemble'),0);
  assert.ok(soundfontAttackLead(playbackPreset(56),77,'ms-basic')>0);
  const first={midi:77,partId:'solo',time:0,duration:.04,lead:.095},
    harmony={midi:77,partId:'harmony',time:.02,duration:.04,lead:.008},
    second={midi:77,partId:'solo',time:.04,duration:.04,lead:.12},
    third={midi:77,partId:'solo',time:.08,duration:.04,lead:.155};
  const {schedule,openingLead}=samplerAttackSchedule([first,harmony,second,third],note=>note.lead);
  assert.equal(openingLead,.095);
  assert.deepEqual(schedule(first,10,.042),{start:10-.095,end:10.04});
  assert.equal(schedule(harmony,10.02,.042).end,10.02+.042);
  assert.equal(schedule(second,10.04,.042).start,10.04-.12);
  assert.ok(Math.abs(schedule(second,10.04,.042).end-10.08)<1e-10);
  assert.equal(schedule(third,10.08,.042).start,10.08-.155);
  const fastLayer={...first,lead:.01};
  const reversal=samplerAttackSchedule([fastLayer,second],note=>note.lead);
  assert.ok(reversal.schedule(second,10.04,.042).start>reversal.schedule(fastLayer,10,.042).start);
});

test('the 311 displayed presets are exact available MS Basic SF3 banks, including all 128 GM melodic programs',async()=>{
  const bytes=await readFile(new URL('../public/soundfonts/MS Basic.sf3',import.meta.url));assert.equal(createHash('sha256').update(bytes).digest('hex'),SOUND_LIBRARY.sha256);
  const bank=SoundBankLoader.fromArrayBuffer(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  const synth=new SpessaSynthProcessor(22050,{effectsEnabled:false});await synth.ready;
  try{
    synth.soundBankManager.addSoundBank(bank,'ms-basic');
    assert.equal(PLAYBACK_PRESETS.length,311);assert.equal(INSTRUMENTS.length,128);assert.equal(synth.soundBankManager.presetList.length,311);
    for(const row of INSTRUMENTS)assert.ok(PLAYBACK_PRESETS.some(preset=>!preset.isDrum&&preset.bankMSB===0&&preset.bankLSB===0&&preset.program===row.program));
    for(const preset of PLAYBACK_PRESETS){
      const channel=preset.isDrum?9:0;synth.controllerChange(channel,0,preset.bankMSB);synth.controllerChange(channel,32,preset.bankLSB);synth.programChange(channel,preset.program);
      const actual=synth.midiChannels[channel].preset;assert.ok(actual,`${preset.id} exists`);
      assert.deepEqual([actual.bankMSB,actual.bankLSB,actual.program,actual.isDrum],[preset.bankMSB,preset.bankLSB,preset.program,preset.isDrum],`${preset.id} was not silently substituted`);
      assert.equal(playbackPreset(preset.id),preset);
    }
    assert.match(playbackPreset(65).label,/Altsaxofoon/);assert.match(playbackPreset(13).label,/Xylofoon/);assert.match(playbackPreset(43).label,/Contrabas/);
  }finally{synth.destroy();}
});

test('actual SF3 guitar, alto saxophone, xylophone and triangle samples produce finite non-silent and different audio',async()=>{
  const bytes=await readFile(new URL('../public/soundfonts/MS Basic.sf3',import.meta.url)),bank=SoundBankLoader.fromArrayBuffer(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  const synth=new SpessaSynthProcessor(22050,{effectsEnabled:false});await synth.ready;synth.soundBankManager.addSoundBank(bank,'ms-basic');
  try{
    const fingerprints=[];
    for(const [id,pitch]of[['0:0:24:0',60],['0:0:65:0',60],['0:0:13:0',72],['0:0:0:1',81]]){
      const preset=playbackPreset(id),channel=preset.isDrum?9:0;synth.stopAll(true);synth.controllerChange(channel,0,preset.bankMSB);synth.controllerChange(channel,32,preset.bankLSB);synth.programChange(channel,preset.program);synth.noteOn(channel,pitch,88);
      const left=new Float32Array(128),right=new Float32Array(128);let energy=0,peak=0,weighted=0,count=0;
      for(let block=0;block<100;block++){synth.process(left,right);for(const sample of left){assert.ok(Number.isFinite(sample));energy+=sample*sample;peak=Math.max(peak,Math.abs(sample));weighted+=sample*(count%61+1);count++;}if(block===70)synth.noteOff(channel,pitch);}
      assert.ok(Math.sqrt(energy/count)>1e-7&&peak>1e-6,`${id}/${pitch}: actual sample is silent`);fingerprints.push([energy,peak,weighted].map(value=>value.toFixed(6)).join(':'));
    }
    assert.equal(new Set(fingerprints).size,4,'The selected programs must not reuse one substitute oscillator.');
  }finally{synth.destroy();}
});

function mockAudio(){
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'AudioContext'),contexts=[];
  class Context{
    constructor(){this.currentTime=0;this.sampleRate=48000;this.state='suspended';this.destination={};contexts.push(this);}
    async resume(){this.state='running';}async close(){this.state='closed';}
    createGain(){return {gain:{value:0},connect(){},disconnect(){}};}
  }
  Object.defineProperty(globalThis,'AudioContext',{configurable:true,value:Context});
  return {contexts,restore(){if(descriptor)Object.defineProperty(globalThis,'AudioContext',descriptor);else delete globalThis.AudioContext;}};
}

test('changing the audible instrument during practice does not alter score, note pitches, rhythm or the playback plan',async()=>{
  const mock=mockAudio(),score=fixture(),before=structuredClone(score),plan=planPractice(score,{bpm:120,firstMeasure:1,lastMeasure:1}),planBefore=structuredClone(plan),events=[];
  let selected='';const session=new PracticeSession({instrumentFactory:async(_context,_destination,id)=>{selected=playbackPreset(id).id;return {setProgram(value){selected=playbackPreset(value).id;events.push({type:'program',selected});},schedule(note,onset,duration){events.push({type:'note',selected,midi:note.midi,onset,duration});},stop(){events.push({type:'stop'});}};}});
  try{
    assert.equal(await session.start(plan,{click:false,backing:true,instrumentProgram:'0:0:65:0'}),true);assert.equal(selected,'0:0:65:0');
    session.changeInstrument('0:0:13:0');assert.equal(selected,'0:0:13:0');assert.equal(session.active.instrumentProgram,'0:0:13:0');
    mock.contexts[0].currentTime=.6;await wait(25);assert.ok(events.some(row=>row.type==='note'&&row.midi===64&&row.onset===.58));
    assert.ok(events.some(row=>row.type==='program'&&row.selected==='0:0:13:0'),'The new sampler program also applies to attacks that were queued earlier.');
    assert.deepEqual(score,before);assert.deepEqual(plan,planBefore);assert.throws(()=>session.changeInstrument('0:0:999:0'),/bestaande instrumentklank/);assert.equal(selected,'0:0:13:0');
  }finally{session.stop();mock.restore();}
});

test('an instrument chosen while the library loads wins over the earlier default',async()=>{
  const mock=mockAudio(),plan=planPractice(fixture()),changes=[];let release;
  const pendingFactory=new Promise(resolve=>{release=resolve;}),session=new PracticeSession({instrumentFactory:async()=>pendingFactory});
  try{
    const starting=session.start(plan,{click:false,instrumentProgram:24});await wait(0);session.changeInstrument('0:0:65:0');release({setProgram(id){changes.push(id);},schedule(){},stop(){}});assert.equal(await starting,true);assert.deepEqual(changes,['0:0:65:0']);assert.equal(session.active.instrumentProgram,'0:0:65:0');
  }finally{session.stop();mock.restore();}
});

test('exact melodic and drum preset identities persist in practice preferences while music and arrangement settings remain untouched',()=>{
  const score=fixture(),settings={mode:'original',notation:'both'},before=structuredClone(score);
  for(const preset of[playbackPreset(65),playbackPreset(13),PLAYBACK_PRESETS.find(row=>row.bankMSB!==0&&!row.isDrum),playbackPreset('0:0:0:1')]){
    const saved=parseProject(projectBytes(score,'g',settings,{instrumentPreset:preset.id,instrumentProgram:preset.program,firstMeasure:1,lastMeasure:1,mode:'score',backing:true}));assert.deepEqual(saved.score,score);assert.deepEqual(saved.settings,settings);assert.equal(saved.practice.instrumentPreset,preset.id);assert.equal(playbackPreset(saved.practice.instrumentPreset),preset);
  }
  assert.deepEqual(score,before);
});

test('an explicit generic sound and a removed custom recording both survive saving without substituting a preset',()=>{
  const score=fixture();
  for(const id of ['ms-basic:8:0:24:0','ms-basic:0:0:8:1','gc:niet-meer-beschikbare-opname']){
    const saved=parseProject(projectBytes(score,'g',{}, {instrumentPreset:id,mode:'score',backing:true}));
    assert.equal(saved.practice.instrumentPreset,id);
  }
});
