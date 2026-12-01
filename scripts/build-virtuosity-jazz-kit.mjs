import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import path from 'node:path';
import {promisify} from 'node:util';
import {BasicInstrument,BasicPreset,BasicSample,BasicSoundBank,GeneratorTypes,SampleTypes,SoundBankLoader} from 'spessasynth_core';

const repository='sfzinstruments/virtuosity_drums';
const revision='9f04cf9a734527edfbb0a4eee1f674e45bbf71bc';
const root=path.resolve(import.meta.dirname,'..');
const cache=path.join(root,'.local/virtuosity-library');
const out=path.join(root,'public/soundfonts/recordings');
const rate=44100, id='acoustic-jazz-drum-kit', label='Akoestisch jazzdrumstel', program=32, patchProgram=113;
const raw=`https://raw.githubusercontent.com/${repository}/${revision}/`;
const run=promisify(execFile);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const strikes=[
  [35,'kick','kick_snoff','Basdrum, snaren los',.5],
  [36,'kick','kick_snon','Basdrum',.5],
  [37,'snare','snare_stickshot1','Snaredrum · stokslag',.4],
  [38,'snare','snare_center','Snaredrum · midden',.45],
  [39,'snare','snare_offcenter','Snaredrum · uit het midden',.45],
  [40,'snare','snare_rimshot','Snaredrum · rimshot',.45],
  [41,'ltom','ltom_center','Lage tom · midden',.7],
  [42,'hh','hh_closed','Hi-hat dicht',.4,1],
  [43,'ltom','ltom_offcenter','Lage tom · uit het midden',.7],
  [44,'hh','hh_pedal','Hi-hatpedaal',.35,1],
  [45,'ltom','ltom_rimshot','Lage tom · rimshot',.6],
  [46,'hh','hh_open','Hi-hat open',1.9,1],
  [47,'ltom','ltom_crossstick','Lage tom · cross-stick',.5],
  [48,'htom','htom_center','Hoge tom · midden',.65],
  [49,'crash','crash_crash','Crashbekken',3.5],
  [50,'htom','htom_offcenter','Hoge tom · uit het midden',.65],
  [51,'ride','ride_ride','Ridebekken',3.3],
  [53,'ride','ride_bell','Ridebekken · bel',3.2],
  [55,'flatride','flatride_crash','Flat ride · crash',2.5],
  [57,'crash','crash_sizzle','Crashbekken · sizzle',3.4],
  [59,'flatride','flatride_ride','Flat ride',3.2],
];

await Promise.all([mkdir(cache,{recursive:true}),mkdir(out,{recursive:true})]);
async function get(url,name) {
  const filename=path.join(cache,name);
  try{return await readFile(filename);}catch(error){if(error.code!=='ENOENT')throw error;}
  const result=await fetch(url,{headers:{'User-Agent':'Guitarist-Companion-sample-builder'},signal:AbortSignal.timeout(50000)});
  if(!result.ok)throw Error(`Opnamebron ${result.status}: ${url}`);
  const bytes=Buffer.from(await result.arrayBuffer());
  await writeFile(filename,bytes);
  return bytes;
}
const api=`https://api.github.com/repos/${repository}/git/trees/${revision}?recursive=1`;
const index=JSON.parse(await get(api,'repository.json'));
assert.equal(index.sha,revision);
assert.equal(index.truncated,false);
const terms=await get(raw+'LICENSE','LICENSE');
assert.match(terms.toString('utf8'),/CC0 1\.0/);
const entries=[];
for (const [key,part,slug,action,release,exclusive=0] of strikes) {
  const prefix=`Samples/oh/${part}/oh_${slug}`;
  const candidates=index.tree.filter(row=>row.type==='blob'&&row.path.startsWith(prefix+'_vl'))
    .map(row=>({...row,layer:Number(row.path.slice(prefix.length).match(/^_vl(\d+)(?:_rr1)?\.flac$/)?.[1])}))
    .filter(row=>Number.isInteger(row.layer)).sort((a,b)=>a.layer-b.layer);
  assert.ok(candidates.length>=3,`Te weinig afzonderlijke aanslagen: ${prefix}`);
  const levels=[0,Math.floor((candidates.length-1)/2),candidates.length-1];
  for(const [i,level] of levels.entries())entries.push({key,action,release,exclusive,source:candidates[level],
    velocityMin:[1,43,90][i],velocityMax:[42,89,127][i]});
}

const bank=new BasicSoundBank();
Object.assign(bank.soundBankInfo,{name:label,version:{major:3,minor:0},creationDate:new Date('2026-11-28T00:00:00Z'),
  engineer:'Guitarist Companion',copyright:'Karoryfer Samples / Versilian Studios, CC0 1.0',
  comment:'One Boston house jazz kit played by Austin McMahon, overhead recordings.'});
const instrument=new BasicInstrument(),preset=new BasicPreset(bank);
instrument.name=preset.name=label;
preset.program=patchProgram;
preset.bankMSB=0;
preset.bankLSB=0;
preset.isGMGSDrum=true;
bank.addInstruments(instrument);
preset.createZone(instrument);
bank.addPresets(preset);

async function prepare(entry) {
  const {source,key}=entry;
  const name=path.basename(source.path), url=raw+source.path;
  const bytes=await get(url,name);
  assert.equal(createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'),source.sha);
  const filename=path.join(cache,name);
  const {stdout:pcm}=await run('ffmpeg',['-hide_banner','-loglevel','error','-i',filename,
    '-ac','1','-ar',String(rate),'-t','6','-f','f32le','pipe:1'],{encoding:'buffer',maxBuffer:2_000_000,windowsHide:true});
  const wave=new Float32Array(pcm.buffer,pcm.byteOffset,pcm.byteLength/4);
  const peak=wave.reduce((level,sample)=>Math.max(level,Math.abs(sample)),0);
  const front=wave.findIndex(sample=>Math.abs(sample)>peak*.028);
  assert.ok(peak>.001&&front>=0&&front<rate,`Geen bruikbare aanslag in ${name}`);
  const start=Math.max(0,front-40),body=wave.subarray(start);
  const fade=Math.min(880,body.length),gain=Math.min(1,.9/peak);
  for(let i=0;i<body.length;i++)body[i]*=gain*Math.min(1,i/32,(body.length-1-i)/fade);
  const temporary=path.join(cache,`${name}.raw`);
  await writeFile(temporary,Buffer.from(body.buffer,body.byteOffset,body.byteLength));
  const {stdout:ogg}=await run('ffmpeg',['-hide_banner','-loglevel','error','-f','f32le','-ar',String(rate),'-ac','1',
    '-i',temporary,'-c:a','libvorbis','-q:a','8','-fflags','+bitexact','-f','ogg','pipe:1'],
  {encoding:'buffer',maxBuffer:600_000,windowsHide:true});
  assert.equal(ogg.toString('ascii',0,4),'OggS');
  return {entry,ogg,take:{root:key,velocityMin:entry.velocityMin,velocityMax:entry.velocityMax,
    sourcePath:source.path,sourceUrl:url,sha256:hash(bytes),recordedLayer:source.layer,action:entry.action,trimFrames:start}};
}
const samples=[];
for(let offset=0;offset<entries.length;offset+=6){
  const rows=await Promise.all(entries.slice(offset,offset+6).map(prepare));
  for(const {entry,ogg,take} of rows){
    const sample=new BasicSample(`J${entry.key}-${entry.velocityMin}`,rate,entry.key,0,SampleTypes.monoSample);
    sample.setStoredData({form:'vorbis',data:ogg});
    bank.addSamples(sample);
    const zone=instrument.createZone(sample);
    zone.keyRange={min:entry.key,max:entry.key};
    zone.velRange={min:entry.velocityMin,max:entry.velocityMax};
    zone.setGenerator(GeneratorTypes.attackVolEnv,-11958);
    zone.setGenerator(GeneratorTypes.releaseVolEnv,Math.round(1200*Math.log2(entry.release)));
    if(entry.exclusive)zone.setGenerator(GeneratorTypes.exclusiveClass,entry.exclusive);
    samples.push(take);
  }
}
const bytes=Buffer.from(bank.writeSF2({software:'Guitarist Companion'}));
await BasicSoundBank.ready;
const exact=SoundBankLoader.fromArrayBuffer(Uint8Array.from(bytes).buffer).presets[0];
assert.deepEqual([exact.bankMSB,exact.bankLSB,exact.program,exact.isDrum],[0,0,patchProgram,true]);
for(const {key} of entries)for(const velocity of [20,70,105])assert.equal(exact.getVoiceParameters(key,velocity).length,1);
const keys=strikes.map(([key])=>key),file=`${id}.sf3`;
const manifest={id,name:label,family:'Drumstellen',category:'membranophone',pitch:'unpitched',
  excitation:'Stokken slaan de vellen en bekkens aan. De hi-hat kan open klinken, dicht klinken of met het pedaal sluiten.',
  source:{name:'Versilian Studios en Karoryfer Samples · Austin McMahon',url:`https://github.com/${repository}/tree/${revision}`,
    license:'CC0-1.0',licenseFile:'recordings/Virtuosity-Drums-CC0.txt',licenseSha256:hash(terms)},
  file,bytes:bytes.length,sha256:hash(bytes),program,bankMSB:0,bankLSB:0,patchProgram,range:[keys[0],keys.at(-1)],keys,
  isDrum:true,oneShot:true,aliases:['jazz drums','drumkit','slagwerk','bekkens','idiofonen'],
  techniques:['stokken','rimshot','cross-stick','hi-hat open/dicht/pedaal'],samples};
for(const [name,data] of [[file,bytes],['Virtuosity-Drums-CC0.txt',terms],[`${id}.sources.json`,JSON.stringify(manifest,null,2)+'\n']]){
  const target=path.join(out,name);
  await writeFile(target+'.tmp',data);
  await rename(target+'.tmp',target);
}
console.log(`${label} · ${keys.length} slagwerktoetsen · ${samples.length} aanslagen · ${bytes.length} bytes`);
