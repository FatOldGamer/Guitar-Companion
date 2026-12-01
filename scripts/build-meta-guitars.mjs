import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import path from 'node:path';
import {promisify} from 'node:util';
import {BasicInstrument,BasicPreset,BasicSample,BasicSoundBank,GeneratorTypes,SampleTypes,SoundBankLoader} from 'spessasynth_core';

const revision='514c926efecdb3c7812bf00eedf8e5c8d61dd681';
const repository='facebookincubator/Meta-open-sound';
const root=path.resolve(import.meta.dirname,'..');
const cache=path.join(root,'.local/meta-original'),out=path.join(root,'public/soundfonts/recordings');
const run=promisify(execFile),rate=44100,bankMSB=117;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
await Promise.all([mkdir(cache,{recursive:true}),mkdir(out,{recursive:true})]);

async function retrieve(collection,filename) {
  const local=path.join(cache,collection+'-'+path.basename(filename));
  const url=`https://raw.githubusercontent.com/${repository}/${revision}/systems/instruments/${collection}/${filename}`;
  try{return {local,url,bytes:await readFile(local)};}catch(error){if(error.code!=='ENOENT')throw error;}
  for(let attempt=0;;attempt++){
    try {
      const response=await fetch(url,{signal:AbortSignal.timeout(45000)});
      if(!response.ok)throw Error(`Opnamebron ${response.status}: ${url}`);
      const bytes=Buffer.from(await response.arrayBuffer());
      await writeFile(local,bytes);
      return {local,url,bytes};
    } catch(error) {
      if(attempt>=2)throw error;
      await new Promise(resolve=>setTimeout(resolve,250*(attempt+1)));
    }
  }
}

async function prepare(collection,row,manifest) {
  const sourcePath='ogg/'+row.filename;
  const source=await retrieve(collection,sourcePath);
  const checksum=sha(source.bytes);
  assert.equal(checksum,manifest.get(sourcePath),sourcePath);
  const {stdout:decoded}=await run('ffmpeg',['-hide_banner','-loglevel','error','-i',source.local,
    '-ac','1','-ar',String(rate),'-t','8','-f','f32le','pipe:1'],{encoding:'buffer',maxBuffer:2_000_000,windowsHide:true});
  const wave=new Float32Array(decoded.buffer,decoded.byteOffset,decoded.byteLength/4);
  const peak=wave.reduce((level,sample)=>Math.max(level,Math.abs(sample)),0);
  const first=wave.findIndex(sample=>Math.abs(sample)>peak*.022);
  assert.ok(peak>.01&&first>=0&&first<rate*.2,sourcePath+' heeft een duidelijke aanslag.');
  const from=Math.max(0,first-35),signal=wave.subarray(from),gain=Math.min(1,.91/peak);
  const tail=Math.min(signal.length,1764);
  for(let i=0;i<signal.length;i++)signal[i]*=gain*Math.min(1,i/26,(signal.length-i-1)/tail);
  const temp=source.local+'.raw';
  await writeFile(temp,Buffer.from(signal.buffer,signal.byteOffset,signal.byteLength));
  const {stdout:ogg}=await run('ffmpeg',['-hide_banner','-loglevel','error','-f','f32le','-ac','1','-ar',String(rate),
    '-i',temp,'-c:a','libvorbis','-q:a','8','-fflags','+bitexact','-f','ogg','pipe:1'],
  {encoding:'buffer',maxBuffer:600_000,windowsHide:true});
  assert.equal(ogg.toString('ascii',0,4),'OggS');
  return {ogg,provenance:{...row,sourcePath,sourceUrl:source.url,sha256:checksum,trimFrames:from}};
}

const guitars=[
  {id:'classical-nylon-guitar',name:'Klassieke gitaar · nylon',material:'nylon',program:24,patchProgram:24,defaultFor:24,
    layers:[[1,1,127]], techniques:['vingeraanslag'],aliases:['nylongitaar','akoestische gitaar','klassieke gitaar','nylon string','fingerstyle'],
    excitation:'De vingers trekken de nylon snaren los. Het zachtere materiaal en de houten klankkast bepalen de ronde attack en natuurlijke uitdoving.'},
  {id:'classical-nylon-guitar-pick',name:'Klassieke gitaar · nylon met plectrum',material:'nylon',program:24,patchProgram:27,
    layers:[[2,1,70],[3,71,127]],techniqueOf:'classical-nylon-guitar',technique:'plectrum',techniques:['plectrum'],aliases:['nylongitaar plectrum','nylon pick'],
    excitation:'Een plectrum trekt de nylon snaar los. Afzonderlijke zachte en harde plectrumaanslagen houden het ritselende begin en de klankkast hoorbaar.'},
  {id:'acoustic-steel-string-guitar',name:'Akoestische gitaar · stalen snaren',material:'steel',program:25,patchProgram:25,defaultFor:25,
    layers:[[1,1,48],[2,49,96],[3,97,127]],techniques:['drie aanslagsterktes'],aliases:['staalsnarige gitaar','steel string','western gitaar','akoestische gitaar'],
    excitation:'De aangeslagen stalen snaren dragen meer hoge boventonen en blijven langer resoneren in de klankkast. Iedere gespeelde toon gebruikt een opname van de passende snaar.'},
];

for(const {material,id,name,layers,...details} of guitars){
  const collection=`meta-${material}-guitar`,mapping=collection+'.sfz';
  const [{bytes:checksums},{bytes:sfz},{bytes:terms}]=await Promise.all([
    retrieve(collection,'SHA256SUMS'),retrieve(collection,mapping),retrieve(collection,'LICENSE'),
  ]);
  const hashes=new Map(checksums.toString('utf8').trim().split(/\r?\n/).map(line=>line.split(/\s{2,}/,2).reverse()));
  assert.equal(sha(sfz),hashes.get(mapping));assert.equal(sha(terms),hashes.get('LICENSE'));
  const singleChannel=sfz.toString('utf8').split(/<master>/)[1];
  const groups=singleChannel.split('<group>').slice(1).filter(group=>material!=='nylon'||/^\s*sw_last=24\b/.test(group));
  const candidates=groups.flatMap(group=>[...group.matchAll(/<region>\s+key=(\d+)\s+sample=(\S+)/g)]);
  const rows=layers.flatMap(([layer,velocityMin,velocityMax])=>candidates
    .filter(([,key,filename])=>filename.includes(`Vel0${layer}`))
    .map(([,key,filename])=>({root:Number(key),filename,velocityMin,velocityMax,sourceLayer:layer,
      string:filename.match(/_String(.*?)_Vel/)?.[1]})));
  const range=[40,material==='nylon'?83:84];
  assert.equal(rows.length,(range[1]-range[0]+1)*layers.length);

  const bank=new BasicSoundBank(),instrument=new BasicInstrument(),preset=new BasicPreset(bank);
  Object.assign(bank.soundBankInfo,{name,version:{major:3,minor:0},creationDate:new Date('2026-11-28T00:00:00Z'),
    engineer:'Guitarist Companion',copyright:'Meta Creative Audio · CC0 1.0'});
  instrument.name=preset.name=id;
  preset.bankMSB=bankMSB;preset.bankLSB=0;preset.program=details.patchProgram;
  bank.addInstruments(instrument);preset.createZone(instrument);bank.addPresets(preset);
  const samples=[];
  for(let index=0;index<rows.length;index+=7){
    for(const {ogg,provenance} of await Promise.all(rows.slice(index,index+7).map(row=>prepare(collection,row,hashes)))){
      const {root:midi,velocityMin:min,velocityMax:max}=provenance;
      const sample=new BasicSample(`G${midi}-${min}`,rate,midi,0,SampleTypes.monoSample);
      sample.setStoredData({form:'vorbis',data:ogg});bank.addSamples(sample);
      const zone=instrument.createZone(sample);
      zone.keyRange={min:midi,max:midi};zone.velRange={min,max};
      zone.setGenerator(GeneratorTypes.attackVolEnv,-11958);
      zone.setGenerator(GeneratorTypes.releaseVolEnv,material==='nylon'?-1900:-2100);
      samples.push(provenance);
    }
  }
  const bytes=Buffer.from(bank.writeSF2({software:'Guitarist Companion'}));
  await BasicSoundBank.ready;
  const own=SoundBankLoader.fromArrayBuffer(Uint8Array.from(bytes).buffer).presets[0];
  assert.deepEqual([own.bankMSB,own.bankLSB,own.program],[bankMSB,0,details.patchProgram]);
  for(let key=range[0];key<=range[1];key++)for(const velocity of [15,60,112])assert.equal(own.getVoiceParameters(key,velocity).length,1);
  const source={name:'Meta Creative Audio · Meta Open Sound',url:`https://github.com/${repository}/tree/${revision}/systems/instruments/${collection}`,
    license:'CC0-1.0',licenseFile:'recordings/Meta-Open-Sound-CC0.txt',licenseSha256:sha(terms),revision};
  const file=id+'.sf3',manifest={id,name,...details,category:'chordophone',family:'Gitaar',pitch:'pitched',range,
    bankMSB,bankLSB:0,file,bytes:bytes.length,sha256:sha(bytes),source,samples};
  for(const [filename,data] of [[file,bytes],['Meta-Open-Sound-CC0.txt',terms],[id+'.sources.json',JSON.stringify(manifest,null,2)+'\n']]){
    const target=path.join(out,filename);await writeFile(target+'.tmp',data);await rename(target+'.tmp',target);
  }
  console.log(`${name} · ${samples.length} opnamen · ${bytes.length} bytes`);
}
