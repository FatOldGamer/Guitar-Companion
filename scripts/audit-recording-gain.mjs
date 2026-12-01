import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {SoundBankLoader,SpessaLog,SpessaSynthProcessor} from 'spessasynth_core';
import {RECORDING_BANKS,recordingAddress} from '../src/recording-library.mjs';

const rate=48000,quantum=128,blockFrames=Math.round(rate*.4),attackFrames=Math.round(rate*.1),peakFrames=rate*.56;
const frames=Math.ceil(peakFrames/quantum)*quantum;
const releaseFrame=Math.floor(rate*.44/quantum)*quantum;
const masterGain=.55,referenceId='classical-nylon-guitar',referenceGainDb=16;
const peakCeilingDbfs=-9;
const dataDirectory=new URL('../public/soundfonts/recordings/',import.meta.url);
const outputFile=new URL('../src/recording-gain.json',import.meta.url);
const scalar=db=>10**(db/20);
const round=(number,places=2)=>Number(number.toFixed(places));
const toDb=value=>20*Math.log10(value);
const tell=(...message)=>process.stdout.write(message.join(' ')+'\n');
SpessaLog.warnEnabled=false;

function argument(name) {
  return process.argv.find(value=>value.startsWith(`--${name}=`))?.slice(name.length+3);
}

function percentile(numbers,part) {
  const ordered=numbers.toSorted((a,b)=>a-b), at=(ordered.length-1)*part, left=Math.floor(at);
  return ordered[left]+(ordered[Math.ceil(at)]-ordered[left])*(at-left);
}

/** BS.1770-5 Tables 1–2 define the two K filters at 48 kHz.
 * These fixed 400 ms note windows are a comparison probe, not a programme
 * loudness measurement with the standard's relative gating. */
function kEnergy(samples) {
  let preA=0,preB=0,rlbA=0,rlbB=0,energy=0,attackEnergy=0;
  for(let index=0;index<blockFrames;index++){
    const sample=samples[index]*masterGain;
    const filtered=1.53512485958697*sample+preA;
    preA=-2.69169618940638*sample+1.69065929318241*filtered+preB;
    preB=1.19839281085285*sample-.73248077421585*filtered;
    const weighted=filtered+rlbA;
    rlbA=-2*filtered+1.99004745483398*weighted+rlbB;
    rlbB=filtered-.99007225036621*weighted;
    energy+=weighted**2;
    if(index+1===attackFrames)attackEnergy=energy;
  }
  return {long:energy/blockFrames,short:attackEnergy/attackFrames};
}

function signalDetails(left,right) {
  let peak=0,energy=0;
  for(let i=0;i<left.length;i++){
    peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
    if(i<blockFrames)energy+=left[i]**2+right[i]**2;
  }
  const a=kEnergy(left),b=kEnergy(right);
  return {loudness:-.691+10*Math.log10(a.long+b.long),attackLoudness:-.691+10*Math.log10(a.short+b.short),
    rms:toDb(Math.sqrt(energy/(2*blockFrames))*masterGain),peak:toDb(peak*masterGain)};
}

function audioRenderer(synth,bank) {
  const left=new Float32Array(frames),right=new Float32Array(frames);
  const outputs=Array.from({length:frames/quantum},(_,block)=>{
    const index=block*quantum;
    return [left.subarray(index,index+quantum),right.subarray(index,index+quantum)];
  });
  return (key,velocity,{gain=1,peaksOnly=false}={})=>{
    synth.stopAll(true);
    synth.midiChannels[0].setSystemParameter('gain',gain);
    left.fill(0);right.fill(0);
    synth.noteOn(0,key,velocity);
    for(let block=0;block<outputs.length;block++){
      if(!bank.oneShot&&!bank.isDrum&&block*quantum===releaseFrame)synth.noteOff(0,key);
      const [a,b]=outputs[block];
      synth.process(a,b);
    }
    if(!peaksOnly)return signalDetails(left,right);
    let peak=0;
    for(let i=0;i<left.length;i++)peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
    return toDb(peak*masterGain);
  };
}

async function withBank(bank, callback) {
  const bytes=await readFile(new URL(`${bank.id}.sf3`,dataDirectory));
  const synth=new SpessaSynthProcessor(rate,{effectsEnabled:false});
  try{
    await synth.ready;
    synth.soundBankManager.addSoundBank(SoundBankLoader.fromArrayBuffer(Uint8Array.from(bytes).buffer),bank.id);
    const {bankMSB,bankLSB,program}=recordingAddress(bank),channel=synth.midiChannels[0];
    channel.setDrums(false);
    if(bank.isDrum)channel.setDrums(true);
    synth.controllerChange(0,0,bankMSB);
    synth.controllerChange(0,32,bankLSB);
    synth.programChange(0,program);
    synth.controllerChange(0,7,100);
    synth.controllerChange(0,10,64);
    channel.setSystemParameter('pan',0);
    assert.deepEqual([channel.preset.bankMSB,channel.preset.bankLSB,channel.preset.program],
      [bankMSB,bankLSB,program],`${bank.id} gebruikt de eigen opnamebank`);
    return await callback(audioRenderer(synth,bank));
  }finally{synth.destroy();}
}

const midiKeys=bank=>bank.keys??Array.from({length:bank.range[1]-bank.range[0]+1},(_,index)=>bank.range[0]+index);

async function analyseBank(bank) {
  const manifest=JSON.parse(await readFile(new URL(`${bank.id}.sources.json`,dataDirectory),'utf8'));
  const keys=midiKeys(bank);
  return withBank(bank,render=>{
    const normal=[],short=[],rms=[],keysMeasured=[];
    let worstPeak=-Infinity,peakTests=0,worstCase;
    for(const key of keys){
      const velocities=new Set([88,127,...manifest.samples
        .filter(sample=>key>=(sample.keyMin??sample.root)&&key<=(sample.keyMax??sample.root))
        .map(sample=>sample.velocityMax)]);
      const probe=render(key,88);
      assert.ok(Number.isFinite(probe.loudness),`${bank.id}, ${key}: toon heeft een hoorbaar signaal`);
      normal.push(probe.loudness);
      short.push(probe.attackLoudness);
      rms.push(probe.rms);
      keysMeasured.push(key);
      for(const velocity of velocities){
        const peak=velocity===88?probe.peak:render(key,velocity,{peaksOnly:true});
        if(peak>worstPeak){worstPeak=peak;worstCase={key,velocity};}
        peakTests++;
      }
    }
    const previousGainDb=bank.id===referenceId?referenceGainDb:0;
    return {id:bank.id,name:bank.name,category:bank.category,keys:keysMeasured,peakTests,worstCase,
      median:percentile(normal,.5),p10:percentile(normal,.1),p90:percentile(normal,.9),
      attackMedian:percentile(short,.5),rmsMedian:percentile(rms,.5),previousGainDb,worstPeak};
  });
}

function gainFor(probe,target) {
  if(probe.id===referenceId)return referenceGainDb;
  const normalization=target-probe.median;
  const safety=peakCeilingDbfs-probe.worstPeak;
  // Round down a tenth of a dB to keep the chosen peak reserve intact.
  return Math.floor((Math.min(normalization,safety)+1e-8)*10)/10;
}

async function verifyBank(bank,probe) {
  return withBank(bank,render=>{
    const middle=probe.keys[Math.floor(probe.keys.length/2)],gain=scalar(probe.gainDb);
    for(const normKey of new Set([probe.keys[0],middle,probe.keys.at(-1)])){
      const before=render(normKey,88),after=render(normKey,88,{gain});
      assert.ok(Math.abs(after.loudness-before.loudness-probe.gainDb)<.02,`${bank.id}, ${normKey}: synth past vaste gain toe`);
    }
    const quiet=render(middle,38),quietAfter=render(middle,38,{gain});
    assert.ok(Math.abs(quietAfter.loudness-quiet.loudness-probe.gainDb)<.02,`${bank.id}: zachtere aanslag behoudt zijn eigen niveauverschil`);
    const {key,velocity}=probe.worstCase;
    const max=render(key,velocity,{gain,peaksOnly:true});
    assert.ok(Math.abs(max-probe.worstPeak-probe.gainDb)<.02,`${bank.id}: maximale dynamische piek na kalibratie`);
    assert.ok(max<=(bank.id===referenceId?-1:peakCeilingDbfs)+.03,`${bank.id}: voldoende reserve voor een harde aanslag`);
    return {measuredPeakDbfs:round(max),verifiedKeys:Math.min(probe.keys.length,3),
      representativeQuietDbK:round(quietAfter.loudness)};
  });
}

async function transientComparison(probes) {
  const result={};
  for(const [id,keys] of Object.entries({'acoustic-jazz-drum-kit':[36,38,42,51],
    'suspended-cymbal':[70],'classical-nylon-guitar':[69],'alto-sax-eb':[69]})){
    const probe=probes.find(item=>item.id===id);
    const bank=RECORDING_BANKS.find(item=>item.id===id);
    result[id]=await withBank(bank,render=>keys.map(key=>{
      const {loudness,attackLoudness,rms,peak}=render(key,88,{gain:scalar(probe.gainDb)});
      return {key,velocity:88,first100MsDbK:round(attackLoudness),first400MsDbK:round(loudness),rmsDbfs:round(rms),peakDbfs:round(peak)};
    }));
  }
  return result;
}

async function audit() {
  const reportFile=argument('output');
  const probes=[];
  const started=performance.now();
  for(const bank of RECORDING_BANKS){
    probes.push(await analyseBank(bank));
    tell(`${probes.length}/${RECORDING_BANKS.length}`.padStart(7),bank.id,
      `${round(probes.at(-1).median,1)} dB K`, `${round((performance.now()-started)/1000,1)} s`);
  }
  const target=probes.find(probe=>probe.id===referenceId).median+referenceGainDb;
  for(const [index,probe] of probes.entries()){
    probe.gainDb=gainFor(probe,target);
    probe.verification=await verifyBank(RECORDING_BANKS[index],probe);
  }
  const map=Object.fromEntries(probes.map(probe=>[probe.id,probe.gainDb]));
  const encoded=JSON.stringify(map,null,2)+'\n';
  if(process.argv.includes('--write'))await writeFile(outputFile,encoded,'utf8');
  if(process.argv.includes('--check'))assert.equal(await readFile(outputFile,'utf8'),encoded,'Bereken de opnamevolumes opnieuw met --write.');
  const spread=levels=>({min:round(Math.min(...levels)),max:round(Math.max(...levels)),
    p10:round(percentile(levels,.1)),p90:round(percentile(levels,.9))});
  const instruments=probes.map(probe=>({id:probe.id,name:probe.name,category:probe.category,
    keyCount:probe.keys.length,peakTests:probe.peakTests,worstCase:probe.worstCase,
    gainDb:probe.gainDb,previousGainDb:probe.previousGainDb,
    beforeDbK:round(probe.median+probe.previousGainDb),afterDbK:round(probe.median+probe.gainDb),
    attackAfterDbK:round(probe.attackMedian+probe.gainDb),rmsAfterDbfs:round(probe.rmsMedian+probe.gainDb),
    noteLevelsAfterDbK:{p10:round(probe.p10+probe.gainDb),p90:round(probe.p90+probe.gainDb)},
    deviationDb:round(probe.median+probe.gainDb-target),limitedByPeak:probe.median+probe.gainDb<target-.12,
    ...probe.verification}));
  const report={status:'passed',dataVersion:1,reference:{id:referenceId,gainDb:referenceGainDb,targetDbK:round(target)},
    method:{sampleRate:rate,blockMs:blockFrames/rate*1000,transientWindowMs:attackFrames/rate*1000,masterGain,normalVelocity:88,perNotePeakCeilingDbfs:peakCeilingDbfs,
      weighting:'ITU-R BS.1770-5 K-weging, mediane 400 ms nootmeting zonder programmagating',
      source:'https://www.itu.int/dms_pubrec/itu-r/rec/bs/R-REC-BS.1770-5-202311-I%21%21PDF-E.pdf'},
    count:instruments.length,keys:instruments.reduce((total,probe)=>total+probe.keyCount,0),
    testedAttacks:instruments.reduce((total,probe)=>total+probe.peakTests,0),
    before:spread(instruments.map(probe=>probe.beforeDbK)),after:spread(instruments.map(probe=>probe.afterDbK)),
    peakLimited:instruments.filter(probe=>probe.limitedByPeak).map(probe=>probe.id),instrumentExamples:await transientComparison(probes),instruments};
  if(reportFile){await mkdir(path.dirname(path.resolve(reportFile)),{recursive:true});await writeFile(reportFile,JSON.stringify(report,null,2)+'\n','utf8');}
  tell(JSON.stringify({status:report.status,banks:report.count,keys:report.keys,attacks:report.testedAttacks,targetDbK:report.reference.targetDbK,
    before:report.before,after:report.after,limited:report.peakLimited}));
}

await audit();
