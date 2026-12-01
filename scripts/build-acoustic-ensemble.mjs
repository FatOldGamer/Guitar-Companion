import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {promisify} from 'node:util';
import {unzipSync} from 'fflate';
import {BasicInstrument,BasicPreset,BasicSample,BasicSoundBank,GeneratorTypes,SampleTypes,SoundBankLoader} from 'spessasynth_core';

const root=path.resolve(import.meta.dirname,'..');
const cache=path.join(root,'.local/acoustic-ensemble');
const out=path.join(root,'public/soundfonts');
const run=promisify(execFile);
const rate=32000;
const sampleFormat='Acoustic Ensemble.sf3';
const licenses={
  meta:{author:'Meta Creative Audio',repository:'facebookincubator/Meta-open-sound',revision:'514c926efecdb3c7812bf00eedf8e5c8d61dd681',licensePath:'systems/instruments/meta-nylon-guitar/LICENSE'},
  karoryfer:{author:'Karoryfer Samples',repository:'sfzinstruments/karoryfer.weresax',revision:'a4d756b21d2a573aca0d840cce7e71ba5effd4c6',licensePath:'LICENSE'},
};
const instruments=[
  {id:'guitar',program:24,name:'Acoustic Nylon',source:'meta',tail:2.8,release:.17},
  {id:'trumpet',program:56,name:'Acoustic Trumpet',source:'iowa',folder:'Bbtrumpet',archives:['Trumpet.novib.pp.zip','Trumpet.vib.mf.zip','Trumpet.novib.ff.zip'],range:[52,87],limits:[45,96,127],tail:4.6,release:.105},
  {id:'trombone',program:57,name:'Acoustic Trombone',source:'iowa',folder:'tenortrombone',archives:['TenorTrombone.pp.zip','TenorTrombone.mf.zip','TenorTrombone.ff.zip'],range:[40,72],limits:[45,96,127],tail:3.05,release:.125},
  {id:'alto-sax',program:65,name:'Acoustic Alto Sax',source:'karoryfer',folder:'Samples/alto',range:[49,82],tail:1.55,release:.07},
];
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const urlPath=location=>location.split('/').map(encodeURIComponent).join('/');
const sourceUrl=(source,location)=>{
  const {repository,revision}=licenses[source];
  return `https://raw.githubusercontent.com/${repository}/${revision}/${urlPath(location)}`;
};

async function fetchFile(url,file=path.join(cache,sha256(url)+path.extname(new URL(url).pathname))) {
  try {return {file,bytes:await readFile(file)};}catch(error){if(error.code!=='ENOENT')throw error;}
  const response=await fetch(url,{headers:{'User-Agent':'Guitarist-Companion-Acoustic-Build'},signal:AbortSignal.timeout(60000)});
  if(!response.ok)throw Error(`${response.status} ${url}`);
  const bytes=Buffer.from(await response.arrayBuffer());
  await writeFile(file,bytes);
  return {file,bytes};
}

function parseRecordedPitch(pitch) {
  const [match,letter,accidental,octave]=pitch.match(/^([A-G])([b#]?)(\d)$/)??[];
  assert.ok(match,`Ongeldige brontoon ${pitch}`);
  return 12*(Number(octave)+1)+({C:0,D:2,E:4,F:5,G:7,A:9,B:11})[letter]+({b:-1,'#':1,'':0})[accidental];
}

async function listSamples(instrument) {
  const {source,folder}=instrument;
  if(instrument.id==='guitar'){
    const base='systems/instruments/meta-nylon-guitar';
    const {bytes}=await fetchFile(sourceUrl(source,`${base}/meta-nylon-guitar.sfz`));
    const channelOne=bytes.toString('utf8').split(/<master>/)[1];
    const auto=channelOne.split('<group>').filter(group=>/^\s*sw_last=24\b/.test(group));
    return auto.flatMap(group=>[...group.matchAll(/<region>\s+key=(\d+)\s+sample=(\S+)/g)]).map(([,root,file])=>{
      const layer=Number(file.match(/Vel0([123])/)[1]);
      return {root:Number(root),layer,url:sourceUrl(source,`${base}/ogg/${file}`)};
    });
  }
  if(instrument.id==='alto-sax'){
    const rows=[];
    for(const [index,dynamic] of ['piano','forte'].entries()){
      const {bytes}=await fetchFile(sourceUrl(source,`Programs/alto_map_${dynamic}_condenser.sfz`));
      for(const [,file,root] of bytes.toString('utf8').matchAll(/sample=[^\r\n]*[\\/]([^\\/\r\n]+_rr1_cnd\.wav)\s+lokey=\d+\s+hikey=\d+\s+pitch_keycenter=(\d+)/g)){
        rows.push({root:Number(root),layer:index+1,url:sourceUrl(source,`${folder}/${file}`)});
      }
    }
    return rows;
  }
  assert.fail(`Onbekende individuele samplebron ${source}`);
}

function rms(samples,start,end) {
  let total=0;
  for(let i=start;i<end;i++)total+=samples[i]*samples[i];
  return Math.sqrt(total/(end-start));
}

function alignAttack(body,loopStart,loopEnd,material) {
  const window=Math.round(rate*.005),step=Math.round(rate*.00025);
  const horizon=Math.round(rate*(material.source==='iowa'?.18:.12)/step);
  const search=Math.round(rate*.30/step);
  const limit=Math.min(body.length-window,(search+horizon)*step);
  const levels=[];
  for(let i=0;i<=limit;i+=step)levels.push(rms(body,i,i+window));
  // Measure the peak over the window listeners get to hear after the cut.
  // Some quiet brass takes continue swelling after the first transient.
  const first=levels.slice(0,search+1).findIndex((level,i)=>{
    const peak=Math.max(...levels.slice(i,i+horizon+1));
    return peak>0&&level>=peak*.55&&(levels[i+1]??0)>=peak*.50;
  });
  assert.ok(first>=0,`Geen stabiele aanslag in ${material.name}.`);
  const fade=Math.round(rate*.001);
  const rise=Array.from({length:fade},(_,i)=>.5-.5*Math.cos(Math.PI*i/fade));
  const anchor=first*step+Math.floor(window/2);
  let attackTrimFrames=anchor;
  if(material.source==='iowa'){
    const peak=Math.max(...levels.slice(first,first+horizon+1));
    // For a low note a 5 ms window spans less than one cycle. Start before
    // a strong part of the wave so the fade does not hide the first pulse.
    let best=0;
    const last=Math.min(anchor+Math.round(rate*.014),body.length-window);
    for(let candidate=anchor;candidate<=last;candidate+=step){
      let sum=0;
      for(let i=0;i<window;i++)sum+=(body[candidate+i]*(rise[i]??1))**2;
      const energy=Math.sqrt(sum/window);
      if(energy>best){best=energy;attackTrimFrames=candidate;}
      if(energy>=peak*.57)break;
    }
  }
  assert.ok(Math.max(0,loopStart-attackTrimFrames)<loopEnd-attackTrimFrames,'Aanslagbewerking moet de lus intact laten.');
  const aligned=body.subarray(attackTrimFrames);
  // Start a new voice from silence with a one-millisecond fade into its attack.
  for(let i=0;i<fade;i++)aligned[i]*=rise[i];
  return {body:aligned,loopStart:Math.max(0,loopStart-attackTrimFrames),loopEnd:loopEnd-attackTrimFrames,attackTrimFrames};
}

function estimatedPeriod(samples,root,analysisOffset) {
  const expected=rate/(440*2**((root-69)/12));
  let best=-1,lag=Math.round(expected);
  const start=Math.min(Math.round(analysisOffset*rate),samples.length-Math.round(.08*rate));
  const end=Math.min(start+Math.round(.045*rate),samples.length-Math.ceil(expected*1.05));
  const curves=new Map();
  for(let shift=Math.floor(expected*.96);shift<=Math.ceil(expected*1.04);shift++){
    let cross=0,aa=0,bb=0;
    for(let i=start;i<end;i++){
      const a=samples[i],b=samples[i+shift];
      cross+=a*b;aa+=a*a;bb+=b*b;
    }
    const correlation=cross/Math.sqrt(aa*bb);
    curves.set(shift,correlation);
    if(correlation>best){best=correlation;lag=shift;}
  }
  const left=curves.get(lag-1),right=curves.get(lag+1);
  const fraction=Number.isFinite(left+right)?(.5*(left-right)/(left+right-2*best)):0;
  const cents=Math.round(1200*Math.log2((lag+fraction)/expected));
  const pitchCorrection=best>.9&&Number.isFinite(cents)&&Math.abs(cents)<=55?cents:0;
  return {lag,correlation:best,pitchCorrection};
}

function prepareWave(input,material,take) {
  const step=Math.round(.004*rate);
  const energy=Array.from({length:Math.floor(input.length/step)},(_,i)=>rms(input,i*step,(i+1)*step));
  const levels=energy.toSorted((a,b)=>a-b);
  const reference=levels[Math.floor(levels.length*.82)];
  if(!(reference>0.00006))throw Error(`Stille opname ${take.url}`);
  const threshold=Math.max(.00012,reference*(material.id==='guitar'?.08:.16));
  const onset=energy.findIndex((value,i)=>value>=threshold&&(energy[i+1]??0)>=threshold*.65);
  if(onset<0)throw Error(`Geen aanslag in ${take.url}`);
  const from=Math.max(0,(onset-1)*step);
  const available=input.length-from;
  const maxFrames=Math.round(rate*material.tail);
  const natural=material.id==='guitar';
  const body=input.slice(from,from+Math.min(available,maxFrames));
  const end=body.length;
  assert.ok(end>=rate*.24,`Te korte opname ${take.url}`);
  const offsets=natural?[.075,.135,.22]:[.22];
  const period=offsets.map(offset=>estimatedPeriod(body,take.root,offset)).sort((a,b)=>b.correlation-a.correlation)[0];
  assert.ok(period.correlation>.3,`Toon ${take.root} komt niet overeen met ${take.url} (${period.correlation.toFixed(2)})`);

  let loopStart=0,loopEnd=end;
  if(!natural){
    const loopTarget=Math.min(Math.round(rate*.52),Math.round(end*.4));
    loopStart=Math.min(end-Math.round(rate*.12),Math.round(rate*.41));
    loopEnd=Math.min(end-64,loopStart+Math.round(loopTarget/period.lag)*period.lag);
    const blend=Math.min(Math.round(rate*.035),loopStart-1,loopEnd-loopStart-1);
    // Use the pre-roll of the loop entrance to make the loop seam continuous.
    for(let i=0;i<blend;i++){
      const t=(i+1)/blend;
      body[loopEnd-blend+i]=(1-t)*body[loopEnd-blend+i]+t*body[loopStart-blend+i];
    }
  }
  const referenceBody=Math.max(threshold,rms(body,Math.min(end-1,Math.round(rate*.035)),Math.min(end,Math.round(rate*(natural?.24:.5)))));
  let peak=0;
  for(const sample of body)peak=Math.max(peak,Math.abs(sample));
  const target=(natural?.16:.17)*(.78+.14*take.layer);
  const gain=Math.min(3.2,target/referenceBody,.84/peak);
  const fadeIn=Math.round(rate*.002),fadeOut=Math.round(rate*.085);
  for(let i=0;i<end;i++)body[i]*=gain*Math.min(1,i/fadeIn,natural?(end-i-1)/fadeOut:1);
  return {...alignAttack(body,loopStart,loopEnd,material),trimMs:from/rate*1000,correlation:Number(period.correlation.toFixed(3)),pitchCorrection:period.pitchCorrection};
}

async function prepareTake(material,take) {
  const {file,bytes}=await fetchFile(take.url);
  const {stdout}=await run('ffmpeg',['-hide_banner','-loglevel','error','-i',file,'-t','14','-ac','1','-ar',String(rate),'-f','f32le','pipe:1'],{encoding:'buffer',maxBuffer:4_000_000,windowsHide:true});
  assert.equal(stdout.byteLength%4,0);
  const input=new Float32Array(Uint8Array.from(stdout).buffer);
  const {body,...settings}=prepareWave(input,material,take);
  const ogg=await encodeWave(body,take.url);
  return {...take,ogg,...settings,sourceSha256:sha256(bytes),frames:body.length};
}

async function encodeWave(body,identity) {
  const rawPath=path.join(cache,sha256(identity)+'.raw');
  await writeFile(rawPath,Buffer.from(body.buffer,body.byteOffset,body.byteLength));
  const {stdout:ogg}=await run('ffmpeg',['-hide_banner','-loglevel','error','-f','f32le','-ac','1','-ar',String(rate),'-i',rawPath,'-c:a','libvorbis','-q:a','5','-fflags','+bitexact','-f','ogg','pipe:1'],{encoding:'buffer',maxBuffer:1_200_000,windowsHide:true});
  assert.equal(ogg.toString('ascii',0,4),'OggS');
  return ogg;
}

function sustainedRegions(samples,step) {
  const energy=Array.from({length:Math.floor(samples.length/step)},(_,i)=>rms(samples,i*step,(i+1)*step));
  const levels=energy.toSorted((a,b)=>a-b);
  const threshold=levels[Math.floor(levels.length*.8)]*.13;
  assert.ok(threshold>0.00004,'Stille chromatische schaal.');
  const regions=[];
  let first=-1,last=-1;
  for(const [i,value] of energy.entries()){
    if(value<threshold)continue;
    if(first>=0&&i-last>14){if(last-first>20)regions.push([first,last]);first=-1;}
    if(first<0)first=i;
    last=i;
  }
  if(last-first>20)regions.push([first,last]);
  return {energy,regions};
}

function prepareBrassWave(input,energy,region,step,root,material,layer) {
  const [first,last]=region;
  const reference=rms(input,(first+12)*step,Math.min((first+65)*step,last*step));
  const attackThreshold=reference*.035;
  let start=first;
  // Retain the tongue/breath sound before the measured steady tone, while
  // excluding the silence between pitches in the published chromatic scale.
  while(start>Math.max(0,first-15)&&energy[start-1]>=attackThreshold)start--;
  const from=Math.max(0,start-1)*step;
  const to=Math.min(input.length,(last+3)*step,from+Math.round(rate*material.tail));
  const body=input.slice(from,to);
  const period=estimatedPeriod(body,root,.27);
  assert.ok(period.correlation>.52,`Toon ${root} in ${material.name} is niet herkenbaar (${period.correlation.toFixed(2)}).`);
  const loopStart=Math.round(body.length*.53);
  const loopEnd=loopStart+Math.floor((body.length*.9-loopStart)/period.lag)*period.lag;
  const blend=Math.min(Math.round(rate*.055),loopEnd-loopStart-1);
  for(let i=0;i<blend;i++){
    const t=(i+1)/blend;
    body[loopEnd-blend+i]=(1-t)*body[loopEnd-blend+i]+t*body[loopStart-blend+i];
  }
  let peak=0;
  for(const point of body)peak=Math.max(peak,Math.abs(point));
  const target=[.115,.15,.185][layer-1];
  const gain=Math.min(24,target/reference,.85/peak);
  for(let index=0;index<body.length;index++)body[index]*=gain*Math.min(1,index/(rate*.002));
  return {...alignAttack(body,loopStart,loopEnd,material),trimMs:0,sourceStartMs:from/rate*1000,correlation:Number(period.correlation.toFixed(3)),pitchCorrection:period.pitchCorrection};
}

const iowaOrigin='https://theremin.music.uiowa.edu';
const iowaCache=path.join(cache,'iowa-brass');
const iowaArchives={
  'TenorTrombone.ff.zip':'cca2b5ff93cf535d53bbecb6ab4780762240adb1a44dfcda5f62a955162c3d74',
  'TenorTrombone.mf.zip':'c722cfdf8ec3fcb14db7a89a16ef8b282b151aa92992845877c77f9c7a11c75d',
  'TenorTrombone.pp.zip':'9d34ce72f96dfbaffd02775e07419e282fc905cf5f311ac01b9766715a936efd',
  'Trumpet.novib.ff.zip':'897b0ccd14f5a17e3d609385a9dbe743e6354f12a5902a75de54387b5805718d',
  'Trumpet.novib.pp.zip':'ae6207a83d8ba19d03a222a05ad9ed955f36af7a589d9c55eb4dfe1ad86a4a23',
  'Trumpet.vib.mf.zip':'34969b252bce607e203da22953e695e6e60d9ea3b96bfe22051214c5b063aa4d',
};
async function readIowaScale(material,layer,filename) {
  const url=`${iowaOrigin}/sound%20files/MIS/Brass/${material.folder}/${filename}`;
  const {bytes}=await fetchFile(url,path.join(iowaCache,filename));
  const archiveSha256=sha256(bytes);
  assert.equal(archiveSha256,iowaArchives[filename],`Het Iowa-bronarchief ${filename} is gewijzigd.`);
  const archive=unzipSync(bytes);
  const rows=[];
  const step=Math.round(rate*.008);
  for(const [sourceMember,source] of Object.entries(archive)){
    const range=sourceMember.match(/\.\s*([A-G][b#]?\d)([A-G][b#]?\d)?\.aiff$/);
    assert.ok(range,`Onbekende bestandsnaam ${sourceMember}`);
    const low=parseRecordedPitch(range[1]),high=parseRecordedPitch(range[2]??range[1]);
    const temporary=path.join(iowaCache,sha256(source)+'.aiff');
    await writeFile(temporary,source);
    const {stdout}=await run('ffmpeg',['-hide_banner','-loglevel','error','-i',temporary,'-ac','1','-ar',String(rate),'-f','f32le','pipe:1'],{encoding:'buffer',maxBuffer:22_000_000,windowsHide:true});
    const input=new Float32Array(Uint8Array.from(stdout).buffer);
    const {energy,regions}=sustainedRegions(input,step);
    assert.equal(regions.length,high-low+1,`Onvolledige chromatische schaal in ${sourceMember}`);
    for(const [index,region] of regions.entries()){
      const root=low+index;
      const {body,...settings}=prepareBrassWave(input,energy,region,step,root,material,layer);
      rows.push({root,layer,url,sourceMember,sourceSha256:sha256(source),archiveSha256,frames:body.length,...settings,
        ogg:await encodeWave(body,`${url}#${root}`)});
    }
  }
  return rows.sort((a,b)=>a.root-b.root);
}

async function mapWithLimit(entries,callback) {
  let index=0;
  const result=[];
  await Promise.all(Array.from({length:8},async()=>{
    while(index<entries.length){const i=index++;result[i]=await callback(entries[i]);}
  }));
  return result;
}

function assemblePreset(bank,material,takes) {
  const preset=new BasicPreset(bank),instrument=new BasicInstrument();
  preset.name=instrument.name=material.name;
  preset.program=material.program;
  preset.bankMSB=preset.bankLSB=0;
  bank.addInstruments(instrument);
  preset.createZone(instrument);
  bank.addPresets(preset);
  const layerCount=Math.max(...takes.map(take=>take.layer));
  const velocityLimits=material.limits??(layerCount===3?[43,84,127]:[63,127]);
  const natural=material.id==='guitar';
  const range=material.range??[40,83];
  for(let layer=1;layer<=layerCount;layer++){
    const available=takes.filter(take=>take.layer===layer).sort((a,b)=>a.root-b.root);
    assert.ok(available.length>5,`${material.name}: onvoldoende samples in laag ${layer}`);
    for(const [index,take] of available.entries()){
      const {root,ogg,loopStart,loopEnd,pitchCorrection}=take;
      const sample=new BasicSample(`${material.id}-${root}-${layer}`,rate,root,pitchCorrection,SampleTypes.monoSample,loopStart,loopEnd);
      sample.setStoredData({form:'vorbis',data:ogg});
      bank.addSamples(sample);
      const zone=instrument.createZone(sample);
      const min=index===0?0:Math.floor((available[index-1].root+root)/2)+1;
      const max=index+1===available.length?127:Math.floor((root+available[index+1].root)/2);
      assert.ok(min<=max,`Ongeldig toonbereik ${material.name}/${root}`);
      zone.keyRange={min,max};
      zone.velRange={min:layer===1?1:velocityLimits[layer-2]+1,max:velocityLimits[layer-1]};
      zone.setGenerator(GeneratorTypes.attackVolEnv,-11958);
      zone.setGenerator(GeneratorTypes.releaseVolEnv,Math.round(1200*Math.log2(material.release)));
      if(!natural)zone.setGenerator(GeneratorTypes.sampleModes,1);
      zone.setGenerator(GeneratorTypes.reverbEffectsSend,45);
    }
  }
  return {name:preset.name,program:preset.program,range,layers:layerCount,samples:takes.map(({ogg,...info})=>info)};
}

await mkdir(cache,{recursive:true});
await mkdir(iowaCache,{recursive:true});
await mkdir(out,{recursive:true});
const ffmpeg=(await run('ffmpeg',['-version'],{windowsHide:true})).stdout.split(/\r?\n/)[0];
const bank=new BasicSoundBank();
Object.assign(bank.soundBankInfo,{
  name:'Acoustic Ensemble',creationDate:new Date('2026-11-27T00:00:00Z'),engineer:'Guitarist Companion',
  copyright:'Meta Creative Audio and Karoryfer Samples (CC0); University of Iowa Electronic Music Studios (unrestricted project use)',
  comment:'Recorded guitar, trumpet, tenor trombone and alto saxophone; see Acoustic Ensemble.sources.json.',
});
// Set the file version to SF3 so that the Vorbis data is copied directly.
bank.soundBankInfo.version={major:3,minor:0};
const individual=instruments.filter(material=>material.source!=='iowa');
const layouts=await Promise.all(individual.map(listSamples));
const acquired=await mapWithLimit(layouts.flatMap((rows,i)=>rows.map(take=>[individual[i],take])),async([material,take])=>{
  try{return [material,await prepareTake(material,take)];}catch(error){throw new Error(`${material.name} · ${take.url}`,{cause:error});}
});
const brass=await Promise.all(instruments.filter(material=>material.source==='iowa').flatMap(material=>
  material.archives.map(async(filename,index)=>(await readIowaScale(material,index+1,filename)).map(take=>[material,take]))));
acquired.push(...brass.flat());
const programs=instruments.map(material=>assemblePreset(bank,material,acquired.filter(([source])=>source===material).map(([,take])=>take)));
const bytes=Buffer.from(bank.writeSF2({software:'Guitarist Companion'}));
await BasicSoundBank.ready;
const parsed=SoundBankLoader.fromArrayBuffer(Uint8Array.from(bytes).buffer);
assert.ok(parsed.samples.every(sample=>sample.isCompressed));
for(const program of programs){
  const preset=parsed.presets.find(row=>row.program===program.program&&row.bankMSB===0&&row.bankLSB===0);
  assert.ok(preset,`Ontbrekende GM-klank ${program.program}`);
  for(let midi=program.range[0];midi<=program.range[1];midi++)for(const velocity of [1,43,64,85,127])assert.ok(preset.getVoiceParameters(midi,velocity).length>0,`${program.name} MIDI ${midi} velocity ${velocity}`);
}
const bundledLicenses={};
for(const [id,license] of Object.entries(licenses)){
  const url=sourceUrl(id,license.licensePath);
  const {bytes}=await fetchFile(url);
  assert.match(bytes.toString('utf8'),/CC0|Creative Commons Zero/i);
  const filename=`Acoustic Ensemble-${id}-CC0.txt`;
  await writeFile(path.join(out,filename),bytes);
  bundledLicenses[id]={...license,license:'CC0-1.0',sourceUrl:url,filename,sha256:sha256(bytes)};
}
const termsUrl=`${iowaOrigin}/MIS.html`;
const {bytes:termsPage}=await fetchFile(termsUrl,path.join(iowaCache,'MIS.html'));
assert.match(termsPage.toString('utf8'),/may be downloaded and used for any projects, without restrictions/i);
const termsFile='Acoustic Ensemble-iowa-use.txt';
const terms=[
  'Musical Instrument Samples, University of Iowa Electronic Music Studios',
  'Project director: Lawrence Fritts',
  `Source and use terms: ${termsUrl}`,
  'The recordings “may be downloaded and used for any projects, without restrictions.”',
  `Tenor trombone: ${iowaOrigin}/MIStenortrombone.html`,
  `B-flat trumpet, performed by Aren Van Houzen: ${iowaOrigin}/MISBbtrumpet.html`,
  'Guitarist Companion extracted individual pitches and adjusted levels, tuning, playback loops, attack alignment and sample encoding.',
  '',
].join('\n');
await writeFile(path.join(out,termsFile),terms);
bundledLicenses.iowa={author:'University of Iowa Electronic Music Studios',license:'Unrestricted project use',sourceUrl:termsUrl,filename:termsFile,sha256:sha256(terms),sourceSha256:sha256(termsPage)};
const manifest={name:'Acoustic Ensemble',file:sampleFormat,bytes:bytes.length,sha256:sha256(bytes),sampleRate:rate,attackAlignment:'direct',ffmpeg,licenses:bundledLicenses,programs};
await writeFile(path.join(out,sampleFormat),bytes);
await writeFile(path.join(out,'Acoustic Ensemble.sources.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(programs.map(({name,program,samples})=>`${program} ${name} · ${samples.length} samples`).join('\n'));
console.log(`${sampleFormat} · ${bytes.length} bytes · ${manifest.sha256}`);
