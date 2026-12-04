import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,rename,rm,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {promisify} from 'node:util';
import {BasicInstrument,BasicPreset,BasicSample,BasicSoundBank,GeneratorTypes,Modulator,ModulatorSource,SampleTypes,SoundBankLoader} from 'spessasynth_core';
import {attackZones} from './lib/versilian-sfz.mjs';
import {versilianInstruments} from './lib/versilian-instruments.mjs';

const base=path.resolve(import.meta.dirname,'..');
const out=path.join(base,'public/soundfonts/recordings');
const cache=path.join(base,'.local/versilian-library');
const bankMSB=112;
const rate=44100;
const run=promisify(execFile);
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const rawPath=item=>item.split('/').map(encodeURIComponent).join('/');
const versilian={
  name:'Versilian Studios · VCSL 1.2.2',
  repository:'sgossner/VCSL',
  revision:'b6e6ac82d22248edee98a0bde185eb9ef6d439ad',
  licenseRevision:'c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e',
  licensePath:'LICENSE',
  licenseFile:'recordings/Versilian-VCSL-CC0.txt',
  author:'Versilian Studios LLC',
};
const upstream=(source,item)=>`https://raw.githubusercontent.com/${source.repository}/${item===source.licensePath?source.licenseRevision??source.revision:source.revision}/${rawPath(item)}`;
const inflight=new Map();

async function atomicWrite(file,bytes){
  const staged=`${file}.${randomUUID()}.tmp`;
  try{
    await writeFile(staged,bytes);
    await rename(staged,file);
  }finally{
    await rm(staged,{force:true});
  }
}

async function retrieve(url,item){
  const file=path.join(cache,sha256(url)+path.extname(item));
  try{return {file,bytes:await readFile(file)};}catch(error){if(error.code!=='ENOENT')throw error;}
  for(let attempt=0;;attempt++){
    try{
      const response=await fetch(url,{headers:{'User-Agent':'Guitarist-Companion-Versilian-Library'},
        signal:AbortSignal.timeout(40000)});
      if(!response.ok)throw Error(`${response.status} ${url}`);
      const bytes=Buffer.from(await response.arrayBuffer());
      await atomicWrite(file,bytes);
      return {file,bytes};
    }catch(error){
      if(attempt>=2||String(error.message).startsWith('404 ')) throw error;
      await new Promise(resolve=>setTimeout(resolve,200*(attempt+1)));
    }
  }
}

function acquire(source,item){
  if(source.baseDirectory){
    const file=path.join(source.baseDirectory,item);
    return readFile(file).then(bytes=>({file,bytes}));
  }
  const url=upstream(source,item);
  if(!inflight.has(url))inflight.set(url,retrieve(url,item).finally(()=>inflight.delete(url)));
  return inflight.get(url);
}

async function parallel(items,limit,apply){
  let index=0;
  const output=new Array(items.length);
  await Promise.all(Array.from({length:Math.min(limit,items.length)}, async()=>{
    while(index<items.length){const slot=index++;output[slot]=await apply(items[slot]);}
  }));
  return output;
}

function audioHeader(bytes){
  if(bytes.toString('ascii',0,4)==='fLaC'){
    assert.ok(bytes.length>=42&&(bytes[4]&127)===0,'Ontbrekende FLAC-streaminformatie');
    const sampleRate=bytes.readUIntBE(18,3)>>>4;
    assert.ok(sampleRate>=8000&&sampleRate<=192000,'Ongeldige FLAC-bronfrequentie');
    return {sampleRate};
  }
  assert.equal(bytes.toString('ascii',0,4),'RIFF');
  assert.equal(bytes.toString('ascii',8,12),'WAVE');
  let sampleRate,loop;
  for(let offset=12;offset+8<=bytes.length;){
    const id=bytes.toString('ascii',offset,offset+4),size=bytes.readUInt32LE(offset+4);
    if(id==='fmt '&&size>=16)sampleRate=bytes.readUInt32LE(offset+12);
    if(id==='smpl'&&size>=60&&bytes.readUInt32LE(offset+36)>0&&bytes.readUInt32LE(offset+48)===0){
      loop=[bytes.readUInt32LE(offset+52),bytes.readUInt32LE(offset+56)+1];
    }
    offset+=8+size+(size&1);
  }
  assert.ok(sampleRate>=8000&&sampleRate<=192000,'Ongeldige bronfrequentie');
  return {sampleRate,loop};
}

function referenceRms(wave,start,length){
  let total=0;
  for(let i=start;i<start+length;i++)total+=wave[i]**2;
  return Math.sqrt(total/length);
}

function locateAttack(wave,offset){
  const window=Math.ceil(rate*.001);
  const end=Math.min(wave.length-window,offset+Math.round(rate*.2));
  const levels=[];
  for(let frame=offset;frame<=end;frame+=window)levels.push(referenceRms(wave,frame,window));
  const reference=Math.max(...levels);
  assert.ok(reference>.000025,'Geen hoorbare aanslag');
  const hit=levels.findIndex((value,index)=>value>=reference*.045&&(levels[index+1]??0)>=reference*.025);
  assert.ok(hit>=0,'Geen stabiele aanslag');
  return Math.max(offset,offset+(hit-1)*window);
}

function stableLoop(wave,root){
  if(wave.length<rate*.45)return;
  const period=rate/(440*2**((root-69)/12));
  const begin=Math.round(wave.length*.35);
  const target=Math.round(wave.length*.72);
  const blend=Math.min(Math.round(rate*.038),Math.round(wave.length*.08));
  let end=target,cost=Infinity;
  for(let cursor=target-Math.ceil(period);cursor<=target+Math.ceil(period);cursor++){
    let error=0;
    for(let i=0;i<blend;i+=6)error+=(wave[begin-blend+i]-wave[cursor-blend+i])**2;
    if(error<cost){cost=error;end=cursor;}
  }
  for(let i=0;i<blend;i++){
    const fraction=(i+1)/blend;
    const mix=.5-.5*Math.cos(fraction*Math.PI);
    wave[end-blend+i]=wave[end-blend+i]*(1-mix)+wave[begin-blend+i]*mix;
  }
  return [begin,end];
}

async function prepare(source,zone,material){
  const {sourcePath}=zone;
  const {file,bytes}=await acquire(source,sourcePath);
  const header=audioHeader(bytes);
  const offset=Math.round(zone.offset*rate/header.sampleRate);
  const tail=material.tail??(material.sustain?7:5);
  const {stdout}=await run('ffmpeg',['-hide_banner','-loglevel','error','-i',file,'-t',String(tail+offset/rate),
    '-ac','1','-ar',String(rate),'-f','f32le','pipe:1'],{encoding:'buffer',maxBuffer:8_000_000,windowsHide:true});
  const wave=new Float32Array(Uint8Array.from(stdout).buffer);
  const start=locateAttack(wave,offset);
  const body=wave.subarray(start);
  assert.ok(body.length>=Math.round(rate*.04),'Te korte opname');
  const fineTune=zone.fineTune+(material.tuneWave?.(body,zone.root,rate)??0);
  let peak=0;
  for(const value of body)peak=Math.max(peak,Math.abs(value));
  const level=referenceRms(body,0,Math.min(body.length,Math.round(rate*.16)));
  const averageVelocity=(zone.velocityMin+zone.velocityMax)/2;
  const target=zone.velocityCurve===0?.105:(.055+.079*averageVelocity/127);
  const gain=Math.min(target/level,.86/peak)*10**((zone.gainAdjustmentDb??0)/20);
  const fadeIn=Math.round(rate*.0009),fadeOut=Math.round(rate*.035);
  for(let i=0;i<body.length;i++)body[i]*=gain*Math.min(1,i/fadeIn,(body.length-1-i)/fadeOut);
  let loop;
  if(material.sustain){
    const authored=zone.loopStart===undefined ? header.loop : [Number(zone.loopStart),Number(zone.loopEnd)+1];
    const aligned=authored?.map(frame=>Math.round(frame*rate/header.sampleRate)-start);
    if(aligned?.[0]>=32&&aligned[1]>aligned[0]+32&&aligned[1]<body.length-fadeOut)loop=aligned;
    else loop=stableLoop(body,zone.root);
  }
  const pcm=path.join(cache,randomUUID()+'.raw');
  let ogg;
  try{
    await writeFile(pcm,Buffer.from(body.buffer,body.byteOffset,body.byteLength));
    ({stdout:ogg}=await run('ffmpeg',['-hide_banner','-loglevel','error','-f','f32le','-ac','1','-ar',String(rate),'-i',pcm,
      '-c:a','libvorbis','-q:a','7','-fflags','+bitexact','-f','ogg','pipe:1'],
      {encoding:'buffer',maxBuffer:3_000_000,windowsHide:true}));
  }finally{
    await rm(pcm,{force:true});
  }
  assert.equal(ogg.toString('ascii',0,4),'OggS');
  return {...zone,ogg,loop,fineTune,frames:body.length,sha256:sha256(bytes),attackTrimFrames:start};
}

const timecents=seconds=>Math.round(1200*Math.log2(Math.max(.001,Math.min(100,seconds))));

function addPreset(bank,item,takes){
  const patch=new BasicPreset(bank),instrument=new BasicInstrument();
  patch.name=instrument.name=item.id;
  patch.bankMSB=bankMSB;
  // The SoundFont extension persists any nonzero MSB with LSB zero.
  patch.bankLSB=0;
  patch.program=item.patchProgram;
  bank.addInstruments(instrument);
  patch.createZone(instrument);
  bank.addPresets(patch);
  for(const [index,take] of takes.entries()){
    const [loopStart,loopEnd]=take.loop??[0,take.frames];
    const sample=new BasicSample(`VC${item.patchProgram}-${index+1}`,rate,take.root,0,SampleTypes.monoSample,loopStart,loopEnd);
    sample.setStoredData({form:'vorbis',data:take.ogg});
    bank.addSamples(sample);
    const zone=instrument.createZone(sample);
    zone.keyRange={min:take.keyMin,max:take.keyMax};
    zone.velRange={min:take.velocityMin,max:take.velocityMax};
    zone.setGenerator(GeneratorTypes.attackVolEnv,timecents(.001));
    const release=item.sustain?Math.min(.23,take.release):item.oneShot?Math.max(4,take.release):Math.min(1.1,take.release);
    zone.setGenerator(GeneratorTypes.releaseVolEnv,timecents(release));
    zone.setGenerator(GeneratorTypes.sampleModes,take.loop?1:0);
    zone.setGenerator(GeneratorTypes.reverbEffectsSend,take.loop?28:14);
    if(item.unpitched||item.unpitchedKeys?.includes(take.root))zone.setGenerator(GeneratorTypes.scaleTuning,0);
    else{
      const coarse=Math.trunc(take.fineTune/100);
      if(coarse)zone.setGenerator(GeneratorTypes.coarseTune,coarse);
      if(take.fineTune%100)zone.setGenerator(GeneratorTypes.fineTune,Math.round(take.fineTune%100));
    }
    if(take.velocityCurve===0){
      zone.addModulators(new Modulator(new ModulatorSource(2,1,false,false,true),new ModulatorSource(),GeneratorTypes.initialAttenuation,0));
    }
  }
}

async function build(item,source,licenseSha256){
  const {licenseFile,repository,revision}=source;
  const {bytes:sfz}=await acquire(source,item.patch);
  const sourceMap=sfz.toString('utf8');
  const mapKey=key=>item.mapKey?.[key]??key+(item.soundingShift??0);
  const zones=attackZones(item.mapSfz?.(sourceMap)??sourceMap,{filter:item.filter&&
    (name=>item.filter.test(name)),mapKey,limitToRecordedRange:item.limitToRecordedRange,highestKey:item.highestKey});
  assert.ok(zones.length,`${item.id}: geen afspeelbare opnamen`);
  const prepared=await parallel(zones,8,async zone=>{
    const filename=path.posix.basename(zone.file);
    const samplePath=item.replaceSamples?.[filename]?path.posix.join(path.posix.dirname(zone.file),item.replaceSamples[filename]):zone.file;
    const sourcePath=path.posix.join(path.posix.dirname(item.patch),samplePath);
    const fineTune=zone.fineTune+(item.tuningCorrections?.[filename]??0);
    const root=item.rootCorrections?.[filename]??zone.root;
    const gainAdjustmentDb=item.sampleGainDb?.[filename];
    assert.ok(gainAdjustmentDb===undefined||Number.isFinite(gainAdjustmentDb)&&gainAdjustmentDb<=0,'Ongeldige bronverzwakking');
    try{return await prepare(source,{...zone,root,sourcePath,fineTune,gainAdjustmentDb},item);}
    catch(error){throw Error(`${item.id}, ${sourcePath}`,{cause:error});}
  });
  const bank=new BasicSoundBank();
  Object.assign(bank.soundBankInfo,{name:item.name,version:{major:3,minor:0},creationDate:new Date('2020-01-03T00:00:00Z'),
    engineer:'Guitarist Companion',copyright:`${source.author} (${source.license??'CC0'})`,
    comment:`Source maps: ${item.patch}. See ${item.id}.sources.json.`});
  addPreset(bank,item,prepared);
  const bytes=Buffer.from(bank.writeSF2({software:'Guitarist Companion'}));
  const parsed=SoundBankLoader.fromArrayBuffer(Uint8Array.from(bytes).buffer);
  assert.equal(parsed.samples.length,prepared.length);
  assert.equal(parsed.presets.length,1);
  const [preset]=parsed.presets;
  assert.deepEqual([preset.bankMSB,preset.bankLSB,preset.program],[bankMSB,0,item.patchProgram]);
  const keys=[...new Set(zones.flatMap(zone=>Array.from({length:zone.keyMax-zone.keyMin+1},(_,i)=>zone.keyMin+i)))].sort((a,b)=>a-b);
  for(const key of keys)for(let velocity=1;velocity<=127;velocity++){
    assert.equal(preset.getVoiceParameters(key,velocity).length,1,`${item.id}: MIDI ${key} × velocity ${velocity}`);
  }
  const file=item.id+'.sf3',manifest=item.id+'.sources.json';
  const range=[keys[0],keys.at(-1)];
  const samples=prepared.map(take=>({
    root:take.root,velocityMin:take.velocityMin,velocityMax:take.velocityMax,keyMin:take.keyMin,keyMax:take.keyMax,
    sourcePath:take.sourcePath,sha256:take.sha256,attackTrimFrames:take.attackTrimFrames,frames:take.frames,
    ...(take.loop?{loopStart:take.loop[0],loopEnd:take.loop[1]}:{}),
    ...(take.fineTune?{tuningCents:take.fineTune}:{}),
    ...(take.gainAdjustmentDb?{gainAdjustmentDb:take.gainAdjustmentDb}:{}),
  }));
  const result={
    id:item.id,name:item.name,family:item.family,category:item.category,excitation:item.excitation,
    source:{name:source.name,url:source.url??`https://github.com/${repository}/blob/${revision}/${rawPath(item.patch)}`,
      license:source.license??'CC0-1.0',licenseFile,licenseSha256,licenseUrl:source.licenseUrl??upstream(source,source.licensePath),
      ...(source.recording?{recording:source.recording}:{}),...(source.attribution?{attribution:source.attribution}:{}),
      revision,patchSha256:sha256(sfz)},
    file,bytes:bytes.length,sha256:sha256(bytes),program:item.program,bankMSB,bankLSB:0,patchProgram:item.patchProgram,
    range,pitch:item.unpitched?'unpitched':'pitched',
    ...(item.unpitched||keys.length!==range[1]-range[0]+1?{keys}:{}),
    ...(item.unpitched?{playbackKey:keys.includes(item.playbackKey)?item.playbackKey:keys[0]}:{}),
    ...(item.unpitchedKeys?{unpitchedKeys:item.unpitchedKeys}:{}),
    ...(item.melodyRange?{melodyRange:item.melodyRange}:{}),
    ...(item.oneShot?{oneShot:true}:{}),
    ...(item.defaultFor===undefined?{}:{defaultFor:item.defaultFor}),
    ...(item.soundingShift?{sourceMappingShift:item.soundingShift}:{}),
    ...(item.replaceSamples?{sampleSubstitutions:item.replaceSamples}:{}),
    ...(item.tuningCorrections?{tuningCorrections:item.tuningCorrections}:{}),
    ...(item.rootCorrections?{sampleRootCorrections:item.rootCorrections}:{}),
    ...(item.aliases?{aliases:item.aliases.map(alias=>alias.trim())}:{}),
    ...(item.techniques?{techniques:item.techniques}:{}),
    ...(item.onsetToleranceMs?{onsetToleranceMs:item.onsetToleranceMs}:{}),
    sampleRate:rate,samples,
    processing:item.processing??'44.1 kHz mono Vorbis. Attack offsets, MIDI maps and recorded dynamics derive from the original SFZ. Closest velocity layer and first round robin only. Sustain loops preserve the source loop where available.',
  };
  for(const [filename,data] of [[file,bytes],[manifest,JSON.stringify(result,null,2)+'\n']]){
    await atomicWrite(path.join(out,filename),data);
  }
  console.log(`${item.id} · ${samples.length} opnamen · ${range.join('–')} MIDI · ${bytes.length} bytes`);
}

export async function buildOpenInstruments(items,source){
  await mkdir(cache,{recursive:true});
  await mkdir(out,{recursive:true});
  await BasicSoundBank.ready;
  const {bytes:license}=await acquire(source,source.licensePath);
  assert.match(license.toString('utf8'),source.licenseMatch??/CC0|Creative Commons Zero/i);
  await atomicWrite(path.join(base,'public/soundfonts',source.licenseFile),license);
  const licenseSha256=sha256(license);
  await parallel(items,3,async item=>{
    try{await build(item,source,licenseSha256);}
    catch(error){console.error(error);process.exitCode=1;}
  });
}

if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
  const ids=new Set(process.argv.slice(2));
  const selected=ids.size?versilianInstruments.filter(item=>ids.delete(item.id)):versilianInstruments;
  assert.deepEqual([...ids],[],'Onbekende instrumenten');
  await buildOpenInstruments(selected,versilian);
}
