import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import path from 'node:path';
import {promisify} from 'node:util';
import {unzipSync} from 'fflate';
import {BasicInstrument,BasicPreset,BasicSample,BasicSoundBank,GeneratorTypes,SampleTypes,SoundBankLoader} from 'spessasynth_core';

const root=path.resolve(import.meta.dirname,'../..');
const oldCache=path.join(root,'.local/acoustic-ensemble/iowa-brass');
const out=path.join(root,'public/soundfonts');
const run=promisify(execFile);
const rate=44100,bankMSB=110,bankLSB=0;
const iowa='https://theremin.music.uiowa.edu';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const frames=seconds=>Math.round(seconds*rate);
const rms=(body,from,to)=>Math.sqrt(body.subarray(from,to).reduce((sum,value)=>sum+value*value,0)/(to-from));

async function acquire(cache,filename,url,limit,alternate){
  const file=path.join(cache,filename);
  for(const candidate of [file,alternate].filter(Boolean)){
    try {return await readFile(candidate);}catch(error){if(error.code!=='ENOENT')throw error;}
  }
  const response=await fetch(url,{headers:{'User-Agent':'Guitarist-Companion-Iowa-Brass'},signal:AbortSignal.timeout(45000)});
  if(!response.ok)throw Error(`${response.status} ${url}`);
  if(Number(response.headers.get('content-length'))>limit)throw Error(`Bron is te groot: ${url}`);
  const bytes=Buffer.from(await response.arrayBuffer());
  assert.ok(bytes.length>0&&bytes.length<=limit,`Ongeldige bestandsgrootte: ${url}`);
  await writeFile(file,bytes);
  return bytes;
}

async function parallel(entries,work){
  const result=[];
  let index=0;
  await Promise.all(Array.from({length:6},async()=>{
    while(index<entries.length){const position=index++;result[position]=await work(entries[position],position);}
  }));
  return result;
}

function midi(name){
  const [,letter,accidental,octave]=/^([A-G])([b#]?)(\d)$/.exec(name)??[];
  assert.ok(letter,`Ongeldige brontoon ${name}`);
  return 12*(Number(octave)+1)+({C:0,D:2,E:4,F:5,G:7,A:9,B:11})[letter]+({b:-1,'#':1,'':0})[accidental];
}

async function decode(filename){
  const {stdout}=await run('ffmpeg',['-hide_banner','-loglevel','error','-i',filename,'-af','highpass=f=36','-ac','1','-ar',String(rate),'-f','f32le','pipe:1'],
    {encoding:'buffer',maxBuffer:35_000_000,windowsHide:true});
  return new Float32Array(Uint8Array.from(stdout).buffer);
}

function splitScale(body){
  const step=frames(.008),levels=Array.from({length:Math.floor(body.length/step)},(_,index)=>rms(body,index*step,(index+1)*step));
  const threshold=levels.toSorted((a,b)=>a-b)[Math.floor(levels.length*.8)]*.13;
  const spans=[];
  let first=-1,last=-1;
  for(const [index,level] of levels.entries()){
    if(level<threshold)continue;
    if(index-last>14&&first>=0){if(last-first>20)spans.push([first,last]);first=-1;}
    if(first<0)first=index;
    last=index;
  }
  if(first>=0&&last-first>20)spans.push([first,last]);
  return spans.map(([begin,end])=>[Math.max(0,begin-3)*step,Math.min(body.length,(end+5)*step)]);
}

async function iowaTakes(cache,archiveFolder,[filename,expectedHash],index){
  const url=`${iowa}/sound%20files/MIS/Brass/${archiveFolder}/${filename}`;
  const bytes=await acquire(cache,filename,url,24_000_000,path.join(oldCache,filename));
  assert.equal(hash(bytes),expectedHash,`Iowa-bronarchief gewijzigd: ${filename}`);
  return (await Promise.all(Object.entries(unzipSync(bytes)).map(async ([member,audio])=>{
    const [,lo,hi]=/\.\s*([A-G][b#]?\d)([A-G][b#]?\d)?\.aiff$/.exec(member)??[];
    const low=midi(lo),high=midi(hi??lo),sourceSha256=hash(audio);
    const file=path.join(cache,sourceSha256+'.aiff');
    await writeFile(file,audio);
    const pcm=await decode(file),spans=splitScale(pcm);
    assert.equal(spans.length,high-low+1,`Ontbrekende tonen in ${member}`);
    return spans.map(([start,end],offset)=>({root:low+offset,layer:index+1,source:'iowa',url,member,sourceSha256,archiveSha256:expectedHash,
      sourceStartFrame:start,body:pcm.subarray(start,end),mode:'sustain'}));
  }))).flat();
}

function correlation(body,one,two,length){
  let cross=0,aa=0,bb=0;
  for(let i=0;i<length;i++){const a=body[one+i],b=body[two+i];cross+=a*b;aa+=a*a;bb+=b*b;}
  return cross/Math.sqrt(aa*bb);
}

function period(body,root){
  const ideal=rate/(440*2**((root-69)/12));
  const points=[.11,.23,.40,.67];
  const measured=points.map(time=>{
    const from=frames(time),length=Math.min(frames(.042),body.length-from-Math.ceil(ideal*1.08));
    if(length<frames(.017))return null;
    const first=Math.max(2,Math.floor(ideal*.943)),last=Math.ceil(ideal*1.06);
    const correlations=Array.from({length:last-first+3},(_,i)=>correlation(body,from,from+first+i-1,length-1));
    const at=correlations.slice(1,-1).reduce((best,c,index)=>c>correlations[best]?index+1:best,1);
    const [left,peak,right]=correlations.slice(at-1,at+2);
    const fraction=.5*(left-right)/(left+right-2*peak);
    return {lag:first+at-1+(Number.isFinite(fraction)&&Math.abs(fraction)<1?fraction:0),peak};
  }).filter(row=>row&&row.peak>.5);
  assert.ok(measured.length,`Stemhoogte niet herkenbaar: MIDI ${root}`);
  const good=measured.filter(row=>row.peak>=Math.max(...measured.map(m=>m.peak))-.08).sort((a,b)=>a.lag-b.lag);
  const lag=good[Math.floor(good.length/2)].lag;
  const compensation=Math.round(1200*Math.log2(lag/ideal));
  assert.ok(Math.abs(compensation)<98,`Bron wijkt te veel van MIDI ${root} af: ${compensation} cent`);
  return {lag,pitchCorrection:compensation,detectedHz:rate/lag,correlation:Math.max(...good.map(row=>row.peak))};
}

function trimAttack(input){
  const step=frames(.0005),width=frames(.005);
  const levels=Array.from({length:Math.floor((Math.min(input.length,frames(2))-width)/step)},(_,i)=>rms(input,i*step,i*step+width));
  const global=levels.toSorted((a,b)=>a-b)[Math.floor(levels.length*.95)];
  assert.ok(global>.00025,'Een bronopname bevat geen hoorbare toon.');
  const first=levels.findIndex((level,i)=>level>=global*.20&&(levels[i+1]??0)>=global*.18);
  assert.ok(first>=0,'Een bronopname bevat geen duidelijk begin.');
  const peak=Math.max(...levels.slice(first,first+Math.round(frames(.13)/step)));
  const marked=levels.findIndex((level,i)=>i>=first&&level>=peak*.52&&(levels[i+1]??0)>=peak*.49);
  assert.ok(marked>=0,'Een bronopname bevat geen stabiele aanslag.');
  return Math.max(0,marked*step+Math.round(width/2)-frames(.001));
}

function sampleLoop(body,lag){
  const latest=body.length-frames(.12);
  const start=Math.min(frames(.76),Math.round(latest*.44));
  const desired=Math.min(frames(.46),Math.round(latest*.36));
  const typical=start+Math.round(Math.floor(desired/lag)*lag);
  const width=Math.min(frames(.038),Math.floor(start/3));
  assert.ok(width>64&&typical>start+width,'Opname te kort voor een stabiele lus.');
  const radius=Math.round(lag);
  let end=typical,best=-Infinity;
  for(let candidate=typical-radius;candidate<=typical+radius&&candidate<latest;candidate++){
    const score=correlation(body,start-width,candidate-width,width);
    if(score>best){best=score;end=candidate;}
  }
  // The crossfade aligns the waveform immediately before the loop entrance.
  for(let i=0;i<width;i++){
    const mix=.5-.5*Math.cos(Math.PI*(i+1)/width);
    body[end-width+i]=body[end-width+i]*(1-mix)+body[start-width+i]*mix;
  }
  return {loopStart:start,loopEnd:end,loopCorrelation:Number(best.toFixed(5))};
}

// Match the beginning to the measured sustained pitch before the fast fade.
// Consecutive windows prevent choosing a momentary crossing of the target.
function stableAttack(body,root,maxMs){
  const {lag}=period(body,root);
  const first=Math.floor(lag*.94),last=Math.ceil(lag*1.06),width=frames(.028);
  function pitchMatches(from){
    const scores=Array.from({length:last-first+3},(_,i)=>correlation(body,from,from+first+i-1,width));
    const best=scores.slice(1,-1).reduce((index,score,i)=>score>scores[index]?i+1:index,1);
    const [low,peak,high]=scores.slice(best-1,best+2),fraction=.5*(low-high)/(low+high-2*peak);
    const observed=first+best-1+(Number.isFinite(fraction)&&Math.abs(fraction)<1?fraction:0);
    return peak>.79&&Math.abs(1200*Math.log2(observed/lag))<=28;
  }
  const energyWindow=frames(.005),comparison=frames(.01);
  for(let ms=0;ms<=maxMs;ms+=5){
    const from=frames(ms);
    const soon=Array.from({length:10},(_,i)=>rms(body,from+i*comparison,from+i*comparison+energyWindow));
    if(soon[0]>=Math.max(...soon)*.42&&[0,8,16].every(offset=>pitchMatches(from+frames(offset/1000))))return from;
  }
  return 0;
}

async function prepare(cache,row,{unstableAttackMs,attackSearchMs}){
  const attack=trimAttack(row.body);
  const correction=unstableAttackMs?.get(`${row.root}:${row.layer}`);
  const correctedAttackFrames=correction===undefined&&attackSearchMs
    ?stableAttack(row.body.subarray(attack),row.root,attackSearchMs)
    :frames((correction??0)/1000);
  const from=attack+correctedAttackFrames;
  // Keep the source player's note body and only remove trailing dead air.
  const end=Math.min(row.body.length,from+frames(3.2));
  const body=row.body.slice(from,end);
  assert.ok(body.length>=frames(.095),`Opname te kort: ${row.member}`);
  const tune=period(body,row.root);
  const window=frames(.018),levels=Array.from({length:Math.min(20,Math.floor(body.length/window))},(_,i)=>rms(body,i*window,(i+1)*window));
  const reference=levels.toSorted((a,b)=>a-b)[Math.floor(levels.length*.75)];
  const peak=body.reduce((max,v)=>Math.max(max,Math.abs(v)),0);
  const desired=[.102,.154,.207][row.layer-1];
  const gain=Math.min(28,desired/reference,.84/peak);
  const fade=frames(.00085),tail=frames(.025);
  for(let i=0;i<body.length;i++){
    const attack=.5-.5*Math.cos(Math.PI*Math.min(1,i/fade));
    const release=.5-.5*Math.cos(Math.PI*Math.min(1,(body.length-i-1)/tail));
    body[i]*=gain*attack*release;
  }
  const loop=sampleLoop(body,tune.lag);
  const raw=path.join(cache,hash(Buffer.from(`${row.url}\0${row.root}`))+'.raw');
  await writeFile(raw,Buffer.from(body.buffer,body.byteOffset,body.byteLength));
  const {stdout:ogg}=await run('ffmpeg',['-hide_banner','-loglevel','error','-f','f32le','-ac','1','-ar',String(rate),'-i',raw,'-c:a','libvorbis','-q:a','8','-fflags','+bitexact','-f','ogg','pipe:1'],
    {encoding:'buffer',maxBuffer:1_000_000,windowsHide:true});
  assert.equal(ogg.toString('ascii',0,4),'OggS');
  const {body:original,...source}=row;
  return {...source,...loop,...tune,ogg,frames:body.length,attackTrimFrames:from,
    ...(correctedAttackFrames?{correctedAttackFrames}:{}),gain:Number(gain.toFixed(5))};
}

function addPreset(bank,preset,takes,samplePrefix){
  const instrument=new BasicInstrument(),patch=new BasicPreset(bank);
  patch.name=instrument.name=preset.name;
  patch.bankMSB=bankMSB;patch.bankLSB=bankLSB;patch.program=preset.program;
  bank.addInstruments(instrument);patch.createZone(instrument);bank.addPresets(patch);
  const zones=[];
  for(const [layerIndex,limit] of preset.limits.entries()){
    const series=takes.filter(take=>take.layer===layerIndex+1).sort((a,b)=>a.root-b.root);
    assert.ok(series.length>=8);
    for(const [index,{ogg,...take}] of series.entries()){
      const sample=new BasicSample(`${samplePrefix}-${preset.program}-${take.root}-${take.layer}`,rate,take.root,take.pitchCorrection,SampleTypes.monoSample,take.loopStart,take.loopEnd);
      sample.setStoredData({form:'vorbis',data:ogg});
      bank.addSamples(sample);
      const zone=instrument.createZone(sample);
      const keyRange={min:index===0?0:Math.floor((series[index-1].root+take.root)/2)+1,max:index+1===series.length?127:Math.floor((take.root+series[index+1].root)/2)};
      const velocityRange={min:(preset.limits[layerIndex-1]??0)+1,max:limit};
      assert.ok(keyRange.min<=take.root&&take.root<=keyRange.max);
      zone.keyRange=keyRange;zone.velRange=velocityRange;
      zone.setGenerator(GeneratorTypes.attackVolEnv,-11958);
      zone.setGenerator(GeneratorTypes.releaseVolEnv,Math.round(1200*Math.log2(preset.release)));
      zone.setGenerator(GeneratorTypes.sampleModes,1);
      zone.setGenerator(GeneratorTypes.reverbEffectsSend,33);
      zones.push({...take,keyRange,velocityRange});
    }
  }
  return {id:preset.id,program:preset.program,name:preset.name,bankMSB,bankLSB,loop:preset.loop,releaseMs:Math.round(preset.release*1000),velocities:preset.limits,
    recordedRange:[Math.min(...zones.map(zone=>zone.root)),Math.max(...zones.map(zone=>zone.root))],samples:zones};
}

export async function buildIowaBrass(config){
  const {name,preset,archiveFolder,archives,expectedCount,samplePrefix,recording,performer,comment,catalog}=config;
  const cache=path.join(root,'.local',config.cache),bankFile=`${name}.sf3`,manifestFile=`${name}.sources.json`;
  const creator='University of Iowa Electronic Music Studios';
  await mkdir(cache,{recursive:true});
  await mkdir(out,{recursive:true});
  const termsUrl=`${iowa}/MIS.html`;
  const terms=await acquire(cache,'Iowa-MIS.html',termsUrl,500_000,path.join(oldCache,'MIS.html'));
  assert.match(terms.toString('utf8'),/may be downloaded and used for any projects, without restrictions/i);
  const sources=(await Promise.all(archives.map((archive,index)=>iowaTakes(cache,archiveFolder,archive,index)))).flat();
  assert.equal(sources.length,expectedCount,`${name}: aantal chromatische opnamen in drie dynamieken`);
  const takes=await parallel(sources,async row=>{
    try{return await prepare(cache,row,config);}catch(error){throw Error(`${row.mode}, MIDI ${row.root}, laag ${row.layer}: ${row.member}`,{cause:error});}
  });
  const bank=new BasicSoundBank();
  Object.assign(bank.soundBankInfo,{name,version:{major:3,minor:0},creationDate:new Date('2026-11-27T00:00:00Z'),
    engineer:'Guitarist Companion',copyright:creator,comment:`${comment} Source credits: ${manifestFile}`});
  const programs=[addPreset(bank,preset,takes,samplePrefix)];
  const bytes=Buffer.from(bank.writeSF2({software:'Guitarist Companion'}));
  await BasicSoundBank.ready;
  const parsed=SoundBankLoader.fromArrayBuffer(Uint8Array.from(bytes).buffer);
  assert.equal(parsed.samples.length,takes.length);
  assert.equal(parsed.presets.length,1);
  const p=parsed.presets[0];
  assert.deepEqual([p.bankMSB,p.bankLSB,p.program],[bankMSB,bankLSB,preset.program]);
  for(let key=0;key<=127;key++)for(let velocity=1;velocity<=127;velocity++)assert.equal(p.getVoiceParameters(key,velocity).length,1,`${name}: noot ${key} aanslag ${velocity}`);
  const ffmpeg=(await run('ffmpeg',['-version'],{windowsHide:true})).stdout.split(/\r?\n/)[0];
  const manifest={name,file:bankFile,bytes:bytes.length,sha256:hash(bytes),sampleRate:rate,attackAlignment:'direct',ffmpeg,programs,
    processing:{highPassHz:36,attackFadeMs:.85,format:'Ogg Vorbis quality 8',tuning:'Local period autocorrelation against A4 = 440 Hz',channels:1,
      ...(config.attackSearchMs?{attackTuning:`Earliest stable pitch within 28 cents of the sustained reference, checked across three windows within ${config.attackSearchMs} ms`}:{})},
    licenses:{iowa:{creator,...(performer?{performer}:{}),recording,
      license:'Unrestricted project use',sourceUrl:termsUrl,sourceSha256:hash(terms),catalogUrl:`${iowa}/${catalog}`,filename:'Acoustic Ensemble-iowa-use.txt'}}};
  for(const [filename,data] of [[bankFile,bytes],[manifestFile,JSON.stringify(manifest,null,2)+'\n']]){
    await writeFile(path.join(out,filename+'.tmp'),data);
    await rename(path.join(out,filename+'.tmp'),path.join(out,filename));
  }
  console.log(`${name} · ${takes.length} opnamen · ${bytes.length} bytes · SHA256 ${manifest.sha256}`);
}
