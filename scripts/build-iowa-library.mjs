import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {unzipSync} from 'fflate';
import {BasicInstrument, BasicPreset, BasicSample, BasicSoundBank, GeneratorTypes, SampleTypes, SoundBankLoader} from 'spessasynth_core';

const root = path.resolve(import.meta.dirname, '..');
const cache = path.join(root, '.local/iowa-library');
const locations = path.join(root, 'public/soundfonts/recordings');
const sourceBase = 'https://theremin.music.uiowa.edu/';
const sampleRate = 44100;
const sourceName = 'University of Iowa Electronic Music Studios';
const licenseFile = 'recordings/Iowa-MIS-voorwaarden.txt';
const piccoloLicense = 'recordings/VSCO2-CE-CC0.txt';
const piccoloRevision = '28092772094b2d9f1148d84cea97f4545b8c687d';
const bassSources = {
  jazz:{creator:'Karoryfer Samples', url:'https://shop.karoryfer.com/pages/free-growlybass',
    repository:'sfzinstruments/karoryfer.growlybass', revision:'4f483268fc66b5a6d5781d421c0d11b8d08d3fc6',
    notice:'growlybass--LICENSE', licenseFile:'recordings/Karoryfer-Growlybass-CC0.txt', writtenShift:-12},
  rbx:{creator:'Andrea Biasior · FreePats', url:'https://freepats.zenvoid.org/ElectricGuitar/clean-electric-bass.html',
    repository:'freepats/electric-bass-YR', revision:'8dcb7ea9116f417273ef8c030d15e7b3aa654301',
    notice:'bass-yr--LICENSE.txt', licenseFile:'recordings/FreePats-YR-CC0.txt', writtenShift:0},
};
const sha256 = value => createHash('sha256').update(value).digest('hex');
const frames = seconds => Math.round(seconds * sampleRate);
const dezip = file => unzipSync(new Uint8Array(file), {filter: ({name, originalSize}) => /\.aif[fc]?$/i.test(name) && originalSize < 25_000_000});

function makeWind(id, name, program, catalog, pattern, settings) {
  return {id, name, program, catalog, family:'Houtblazers', category:'aerophone', bankLSB:0,
    defaultFor:program, techniques:['aangehouden toon'], releaseMs:75, onsetToleranceMs:65, pattern, ...settings};
}

function makeBrass(id, name, program, catalog, pattern, settings) {
  return {id, name, program, catalog, family:'Koperblazers', category:'aerophone', bankLSB:0,
    defaultFor:program, techniques:['aangehouden toon'], releaseMs:85, onsetToleranceMs:80, pattern, ...settings};
}

const edge = 'Een luchtstraal trilt langs een scherpe rand in het mondgat.';
const singleReed = 'Een enkel riet trilt tegen het mondstuk en brengt de luchtkolom op gang.';
const doubleReed = 'Twee rietbladen trillen tegen elkaar en brengen de luchtkolom op gang.';
const lip = 'De lippen trillen in een mondstuk. De lengte van de luchtkolom bepaalt de boventonen.';
const bassSound = 'Een getokkelde metalen snaar verandert het magnetische veld van de elementen. De opgenomen aanslag en uitklank verschillen per speelwijze.';
const pitchNames = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const layerNames = ['pp', 'mf', 'ff'];
const stringSpecs = [
  ['violin', 'Viool', 40, 'MISviolin.html', /^violin\./i, {G:[55,61], D:[62,68], A:[69,75], E:[76,96]}],
  ['viola', 'Altviool', 41, 'MISviola.html', /^viola\./i, {C:[48,54], G:[55,61], D:[62,68], A:[69,88]}],
  ['cello', 'Cello', 42, 'MIScello.html', /^cello\./i, {C:[36,42], G:[43,49], D:[50,56], A:[57,80]}],
  ['double-bass', 'Contrabas', 43, 'MISdoublebass.html', /^bass\./i, {E:[28,32], A:[33,37], D:[38,42], G:[43,67]}],
];

const specs = [
  makeWind('flute-c','Dwarsfluit in C',73,'MISflute.html',/^flute\.nonvib\.(pp|mf|ff)\.zip$/i,
    {excitation:edge, techniques:['aangehouden toon zonder vibrato'], aliases:['fluit','flute']}),
  makeWind('flute-c-vibrato','Dwarsfluit in C · vibrato',73,'MISflute.html',/^flute\.vib\.(pp|mf|ff)\.zip$/i,
    {excitation:edge, techniques:['vibrato'], bankLSB:3, defaultFor:undefined, techniqueOf:'flute-c', technique:'vibrato'}),
  makeWind('alto-flute-g','Altfluit in G',73,'MISaltoflute.html',/^altoflute\.(pp|mf|ff)\.zip$/i,
    {excitation:edge, techniques:['aangehouden toon met vibrato'], bankLSB:1, defaultFor:undefined, aliases:['alto flute']}),
  makeWind('bass-flute-c','Basfluit in C',73,'MISbassflute.html',/^bassflute\.(pp|mf|ff)\.zip$/i,
    {excitation:edge, techniques:['aangehouden toon met vibrato'], bankLSB:2, defaultFor:undefined, aliases:['bass flute']}),
  makeWind('oboe','Hobo',68,'MISoboe.html',/^oboe\.(pp|mf|ff)\..+\.aiff$/i, {excitation:doubleReed, aliases:['oboe']}),
  makeWind('clarinet-bb','Klarinet in Bes',71,'MISBbclarinet.html',/^bbclar\.(pp|mf|ff)\.zip$/i,
    {excitation:singleReed, aliases:['clarinet','Bb klarinet']}),
  makeWind('clarinet-eb','Klarinet in Es',71,'MISEbclarinet.html',/^ebclar\.(pp|mf|ff)\.zip$/i,
    {excitation:singleReed, bankLSB:1, defaultFor:undefined, aliases:['Eb klarinet']}),
  makeWind('bass-clarinet-bb','Basklarinet in Bes',71,'MISbassclarinet.html',/^bassclarinet\.(pp|mf|ff)\.zip$/i,
    {excitation:singleReed, bankLSB:2, defaultFor:undefined, aliases:['bass clarinet'], releaseMs:100,
      attackTuning:{'60:mf':{cents:-58,holdMs:55,fadeEndMs:100}}}),
  makeWind('bassoon','Fagot',70,'MISbassoon.html',/^bassoon\.(pp|mf|ff)\.zip$/i,
    {excitation:doubleReed, aliases:['bassoon'], releaseMs:90}),
  makeWind('soprano-sax-bb','Sopraansaxofoon in Bes',64,'MISsopranosaxophone.html',/^sopsax\.novib\.(pp|mf|ff)\.zip$/i,
    {excitation:singleReed, techniques:['aangehouden toon zonder vibrato'], aliases:['sopraansax','soprano saxophone']}),
  makeWind('soprano-sax-bb-vibrato','Sopraansaxofoon in Bes · vibrato',64,'MISsopranosaxophone.html',/^sopsax\.vib\.(pp|mf|ff)\.zip$/i,
    {excitation:singleReed, techniques:['vibrato'], bankLSB:1, defaultFor:undefined, techniqueOf:'soprano-sax-bb', technique:'vibrato'}),
  makeWind('alto-sax-eb','Altsaxofoon in Es',65,'MISaltosaxophone.html',/^altosax\.novib\.(pp|mf|ff)\.zip$/i,
    {excitation:singleReed, techniques:['aangehouden toon zonder vibrato'], aliases:['altsax','alto saxophone'],
      // This take has a quiet, diffuse start 16 ms before the perceptible
      // attack. Keep the last milliseconds of the approach and reed onset.
      scoredAttackAdjustmentMs:{'77:mf':12}}),
  makeWind('alto-sax-eb-vibrato','Altsaxofoon in Es · vibrato',65,'MISaltosaxophone.html',/^altosax\.vib\.(pp|mf|ff)\.zip$/i,
    {excitation:singleReed, techniques:['vibrato'], bankLSB:1, defaultFor:undefined, techniqueOf:'alto-sax-eb', technique:'vibrato'}),
  makeBrass('trumpet-bb','Trompet in Bes',56,'MISBbtrumpet.html',/^trumpet\.novib\.(pp|mf|ff)\.zip$/i,
    {excitation:'Trillende lippen in een ketelvormig mondstuk, met ventielen om extra buislengte in te schakelen.',
      aliases:['Bb trumpet','Bes-trompet'], techniques:['aangehouden toon zonder vibrato'], releaseMs:35, onsetToleranceMs:25, preciseBrass:true}),
  makeBrass('tenor-trombone','Tenortrombone',57,'MIStenortrombone.html',/^tenortrombone\.(pp|mf|ff)\.zip$/i,
    {excitation:'Trillende lippen brengen een luchtkolom op gang; de schuif wijzigt de lengte binnen dezelfde boventoon.',
      aliases:['tenor trombone','trombone'], releaseMs:40, onsetToleranceMs:25, preciseBrass:true}),
  makeBrass('french-horn-f','Hoorn in F',60,'MISFrenchhorn.html',/^horn\.(pp|mf|ff)\.zip$/i,
    {excitation:lip, aliases:['French horn','walthoorn'], releaseMs:115, singleVelocityWhereNeeded:true,
      attackTuning:{'34:ff':{cents:-115,holdMs:125,fadeEndMs:165}}}),
  makeBrass('bass-trombone','Bastrombone',57,'MISbasstrombone.html',/^basstrombone\.(pp|mf|ff)\.zip$/i,
    {excitation:'Trillende lippen en een lange schuif, met ventielen voor het lage register.', bankLSB:1, defaultFor:undefined, aliases:['bass trombone']}),
  makeBrass('contrabass-tuba-c','Contrabastuba in C',58,'MIStuba.html',/^tuba\.(pp|mf|ff)\.zip$/i,
    {excitation:lip, aliases:['CC tuba','C tuba','contrabas tuba'], releaseMs:115,
      // The soft lowest C is initially sharp, and settles over roughly half
      // a second. Calibrate the transient without removing its slow attack.
      attackTuning:{'24:pp':{cents:-45,holdMs:300,fadeEndMs:500}}}),
  ...stringSpecs.flatMap(([id,name,program,catalog,pattern,stringRanges]) => {
    const common = {id, name, program, patchProgram:program, catalog, pattern, stringRanges,
      family:'Strijkers', category:'chordophone', aliases:[name.toLowerCase()]};
    return [
      {...common, name:`${name} · arco`, bankLSB:0, defaultFor:program, techniques:['arco'],
        excitation:'De haren van de strijkstok brengen de snaar met herhaalde wrijving in trilling.',
        releaseMs:program===43?140:110, onsetToleranceMs:90},
      {...common, id:`${id}-pizzicato`, name:`${name} · pizzicato`, bankLSB:1, program:45, techniques:['pizzicato'],
        techniqueOf:id, technique:'pizzicato',
        excitation:'Een vinger tokkelt de snaar. De aangeslagen snaar klinkt daarna uit.',
        releaseMs:program===43?460:290, onsetToleranceMs:38, oneShot:true},
    ];
  }),
  ...['sustain','staccato'].map(mode => ({
    id:mode==='sustain'?'piccolo-c':'piccolo-c-staccato',
    name:mode==='sustain'?'Piccolo in C':'Piccolo in C · staccato',
    program:72, family:'Houtblazers', category:'aerophone', bankLSB:mode==='sustain'?0:1,
    excitation:edge, techniques:[mode==='sustain'?'aangehouden toon':'staccato'], releaseMs:mode==='sustain'?65:110, onsetToleranceMs:65,
    ...(mode==='sustain'?{defaultFor:72,aliases:['piccolo','kleine dwarsfluit']}:{oneShot:true,technique:'staccato',techniqueOf:'piccolo-c'}),
    piccoloMode:mode,
  })),
  ...[
    ['electric-bass-jazz','Squier Jazz Bass · vingers',33,0,'jazz','growlybass--growlybass_clean.sfz','vingeraanslag',300],
    ['electric-bass-jazz-staccato','Squier Jazz Bass · staccato',33,1,'jazz','growlybass--growlybass_vicious.sfz','staccato',150],
    ['electric-bass-rbx','Yamaha RBX · vingers',33,2,'rbx','bass-yr--FingerBassYR 20190930.sfz','vingeraanslag',500],
    ['electric-bass-rbx-pick','Yamaha RBX · plectrum',34,0,'rbx','bass-yr--PickedBassYR 20190930.sfz','plectrumaanslag',300],
  ].map(([id,name,program,bankLSB,bass,sfz,technique,releaseMs])=>({
    id,name,program,bankLSB,bass,sfz,releaseMs,oneShot:true,onsetToleranceMs:35,
    family:'Basgitaren',category:'chordophone',excitation:bassSound,techniques:[technique],
    ...(bankLSB===0?{defaultFor:program}:{}),
    ...(technique==='staccato'?{techniqueOf:'electric-bass-jazz',technique}:{}),
  })),
];

function readNote(pitch) {
  const [, letter, accidental, octave] = /^([A-G])([b#]?)(\d)$/.exec(pitch) ?? [];
  if (!letter) throw new Error(`Ongeldige toon in bron: ${pitch}`);
  return Number(octave) * 12 + 12 + pitchNames[letter] + (accidental === 'b' ? -1 : accidental === '#' ? 1 : 0);
}

function takeBounds(filename) {
  const match = /\.\s*([A-G][b#]?\d)([A-G][b#]?\d)?\.aif[fc]?$/i.exec(filename);
  if (!match) return null;
  return [readNote(match[1]), readNote(match[2] ?? match[1])];
}

async function getSource({file, url, sha256:expected}) {
  const local = path.join(cache, file);
  let bytes;
  try {
    bytes = await readFile(local);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const remote = new URL(url);
    const allowedRaw=[`/sgossner/VSCO-2-CE/${piccoloRevision}/`,
      ...Object.values(bassSources).map(({repository,revision})=>`/${repository}/${revision}/`)];
    assert.ok(remote.origin==='https://theremin.music.uiowa.edu'&&remote.pathname.startsWith('/sound%20files/MIS/') ||
      remote.origin==='https://raw.githubusercontent.com'&&allowedRaw.some(prefix=>remote.pathname.startsWith(prefix)));
    const response = await fetch(remote,{redirect:'error', signal:AbortSignal.timeout(90000)});
    if (!response.ok) throw new Error(`Iowa-bron ${file}: HTTP ${response.status}`);
    bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(sha256(bytes),expected,`Iowa-bron gewijzigd: ${file}`);
    await writeFile(local, bytes);
  }
  assert.equal(sha256(bytes),expected,`Iowa-bron gewijzigd: ${file}`);
  return bytes;
}

function ffmpeg(args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', ['-hide_banner','-loglevel','error',...args], {windowsHide:true});
    const chunks = [], errors = [];
    child.stdout.on('data', chunk => chunks.push(chunk));
    child.stderr.on('data', chunk => errors.push(chunk));
    child.once('error', reject);
    child.stdin.on('error', reject);
    child.once('close', code => {
      if (code !== 0) reject(new Error(`Audioverwerking mislukt: ${Buffer.concat(errors).toString('utf8')}`));
      else resolve(Buffer.concat(chunks));
    });
    child.stdin.end(input);
  });
}

const levelBetween = (s,a,b) => {
  let sum = 0;
  for (let i=a; i<b; i++) sum += s[i] ** 2;
  return Math.sqrt(sum / (b-a));
};
const quantile = (values,q) => values.toSorted((a,b) => a-b)[Math.min(values.length-1,Math.floor(values.length*q))];
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

function findSpans(body, count, oneShot, longPluck) {
  const step = frames(.008);
  const energies = Array.from({length:Math.floor(body.length / step)}, (_,i) => levelBetween(body,i*step,(i+1)*step));
  const shortPluck=oneShot&&!longPluck;
  const loud = quantile(energies, shortPluck?.974:.85);
  const options = new Map();
  const lead = oneShot ? 4 : 6;
  const thresholds=shortPluck?[.23,.12,.06,.38,.035,.14,.19,.025]:[.10,.06,.035,.14,.19,.025,.004];
  const gaps=shortPluck?[11,17,23,32]:oneShot?[8,13,19,25]:[14,19,9,28];
  for (const ratio of thresholds) for (const gap of gaps) {
    const active = energies.map((value,i) => value > Math.max(.000055,loud*ratio) ? i : -1).filter(i => i >= 0);
    const runs = [];
    for (const index of active) {
      const last = runs.at(-1);
      if (!last || index-last[1]>gap) runs.push([index,index]);
      else last[1]=index;
    }
    const minimumLength = oneShot ? 2 : 9;
    const spans = runs.filter(([start,end]) => end - start >= minimumLength)
      .map(([start,end],i,all) => [Math.max(0,(start-lead)*step,(all[i-1]?.[1]??-1)*step),
        Math.min(body.length,((all[i+1]?.[0]??Infinity)-2)*step,
          (end+(oneShot?12:6))*step)]);
    if (spans.length >= Math.max(1,count-4) && spans.length<=count+(shortPluck?8:4)) {
      const overlapKey=spans.map(span=>Math.round(span[0]/step/3)).join(',');
      if(!options.has(overlapKey))options.set(overlapKey,spans);
    }
  }
  return [...options.values()].sort((a,b)=>Math.abs(a.length-count)-Math.abs(b.length-count)).slice(0,8);
}

function correlation(samples,a,b,size) {
  let dot=0,aa=0,bb=0;
  for (let i=0; i<size; i++) {
    const x=samples[a+i], y=samples[b+i];
    dot+=x*y; aa+=x*x; bb+=y*y;
  }
  return dot/Math.sqrt(aa*bb);
}

function detectPitch(body, midi, oneShot, times=oneShot?[.008,.020,.036,.061,.090]:[.095,.19,.32,.55]) {
  const ideal=sampleRate/hz(midi);
  const lower=Math.max(2,Math.floor(ideal*.948)), upper=Math.ceil(ideal*1.055);
  let best;
  for (const time of times) {
    const at=frames(time), width=Math.max(frames(oneShot?.017:.025),Math.round(ideal*2.2));
    if (at+upper+width+1>=body.length) continue;
    const scores=Array.from({length:upper-lower+3},(_,i)=>correlation(body,at,at+lower+i-1,width));
    const center=scores.slice(1,-1).reduce((index,value,i)=>value>scores[index]?i+1:index,1);
    const [left,peak,right]=scores.slice(center-1,center+2);
    const fraction=.5*(left-right)/(left+right-2*peak);
    const period=lower+center-1+(Number.isFinite(fraction)&&Math.abs(fraction)<1?fraction:0);
    const cents=Math.round(1200*Math.log2(period/ideal));
    if (peak>(oneShot?.65:.76) && Math.abs(cents)<(oneShot?84:76) && (!best || peak>best.score)) best={period,cents,score:peak};
  }
  return best;
}

function preciseBrassAttack(body, root, tunedCents) {
  const radius=frames(.220);
  const width=frames(.005), step=frames(.002);
  const envelope=Array.from({length:Math.floor(Math.min(radius+frames(.10),body.length-width)/step)},
    (_,i)=>levelBetween(body,i*step,i*step+width));
  for(let i=0;i<envelope.length-8&&i*step<=radius;i++){
    if(envelope[i]<Math.max(...envelope.slice(i,i+28))*.45)continue;
    const from=i*step;
    const point=body.subarray(from);
    const agreed=[0,.008,.016].every(offset=>{
      const pitch=detectPitch(point,root,false,[offset]);
      return pitch?.score>.8&&Math.abs(pitch.cents-tunedCents)<=28;
    });
    if(agreed)return Math.max(0,from-frames(.001));
  }
  return 0;
}

function trimAttack(body, oneShot) {
  const step=frames(.00065), width=frames(.002);
  const levels=Array.from({length:Math.floor((Math.min(body.length,frames(oneShot?.14:.34))-width)/step)},
    (_,i)=>levelBetween(body,i*step,i*step+width));
  if (levels.length<5) return null;
  const reference=quantile(levels,oneShot?.91:.84), gate=Math.max(.00008,reference*(oneShot?.045:.046));
  const start=levels.findIndex((level,i)=>level>=gate&&(levels[i+1]??0)>=gate*.85);
  if (start<0) return null;
  return {from:Math.max(0,start*step+Math.round(width/2)-frames(.002)), reference};
}

// Historic scale filenames describe a pitch range, but some sessions contain
// a missed or repeated note. Match in chromatic order using actual waveform
// periods so an extra attack cannot shift every subsequent pitch by one.
function matchScale(body, options, [low,high], oneShot) {
  const count=high-low+1;
  let best={score:-Infinity,notes:[]};
  const candidateCache=new Map();
  const pitchAt=(span,root)=>{
    const key=`${Math.round(span[0]/frames(.015))}:${root}`;
    if (candidateCache.has(key)) return candidateCache.get(key);
    const data=body.subarray(...span), attack=trimAttack(data,oneShot);
    const result=attack&&detectPitch(data.subarray(attack.from),root,oneShot);
    candidateCache.set(key,result);
    return result;
  };
  for (const spans of options) {
    const directly=spans.length===count&&spans.every((span,i)=>pitchAt(span,low+i)?.score>.78);
    if (directly) return spans.map((span,i)=>({root:low+i,span}));
    const rows=spans.length, columns=count;
    const dp=Array.from({length:rows+1},()=>Array(columns+1));
    dp[0][0]={score:0,notes:[]};
    for(let row=0;row<=rows;row++)for(let col=0;col<=columns;col++){
      if(!row&&!col)continue;
      const candidates=[];
      for (const skip of [row>0?dp[row-1][col]:null,col>0?dp[row][col-1]:null]) {
        if (skip) candidates.push({...skip,score:skip.score-.3});
      }
      if (row&&col&&Math.abs(row-col)<=Math.max(4,Math.abs(rows-columns)+1)) {
        const previous=dp[row-1][col-1], span=spans[row-1], root=low+col-1;
        const pitch=pitchAt(span,root);
        if (previous&&pitch) {
          const confidence=pitch.score-Math.abs(pitch.cents)/280;
          candidates.push({score:previous.score+1+confidence,
            notes:[...previous.notes,{root,span}]});
        }
      }
      dp[row][col]=candidates.reduce((top,next)=>next.score>top.score?next:top);
    }
    if (dp[rows][columns].score>best.score) best=dp[rows][columns];
  }
  return best.notes;
}

function seamlessLoop(body, period) {
  const endLimit=body.length-frames(.12);
  const start=Math.min(frames(.65),Math.floor(endLimit*.42));
  const phaseLength=Math.min(frames(.62),Math.floor(endLimit*.38));
  const expected=start+Math.floor(phaseLength/period)*period, half=Math.round(period);
  const width=Math.min(frames(.045),Math.floor(start/3));
  if (width<64 || expected<=start+width) return null;
  let end=Math.round(expected), score=-Infinity;
  for (let candidate=Math.round(expected)-half; candidate<=expected+half && candidate<endLimit; candidate++) {
    const match=correlation(body,start-width,candidate-width,width);
    if (match>score) { score=match;end=candidate; }
  }
  for (let i=0; i<width; i++) {
    const fade=.5-.5*Math.cos(Math.PI*(i+1)/width);
    body[end-width+i]=body[end-width+i]*(1-fade)+body[start-width+i]*fade;
  }
  return {start,end,score:Number(score.toFixed(5))};
}

function retuneAttack(body,{cents,holdMs,fadeEndMs}){
  const original=body.slice(), fadeStart=frames(holdMs/1000), fadeEnd=frames(fadeEndMs/1000);
  let from=0;
  for(let index=0;index<body.length;index++){
    const integer=Math.floor(from), fraction=from-integer;
    body[index]=(1-fraction)*original[integer]+fraction*(original[integer+1]??0);
    const fade=Math.min(1,Math.max(0,(index-fadeStart)/(fadeEnd-fadeStart)));
    from+=2**(cents*(1-fade)/1200);
  }
}

async function prepareTone(body, root, layer, settings) {
  const {oneShot,preciseBrass}=settings;
  const attack=trimAttack(body,oneShot);
  if (!attack) return null;
  const scoredAttackAdjustmentMs=settings.scoredAttackAdjustmentMs?.[`${root}:${layer}`];
  let attackFrom=attack.from+frames((scoredAttackAdjustmentMs??0)/1000);
  if(preciseBrass){
    const pitch=detectPitch(body.subarray(attackFrom),root,oneShot);
    if(!pitch)return null;
    attackFrom+=preciseBrassAttack(body.subarray(attackFrom),root,pitch.cents);
  }
  const data=body.slice(attackFrom,Math.min(body.length,attackFrom+frames(settings.bass?6:oneShot?3.8:2.2)));
  if (data.length<frames(oneShot?.051:.19)) return null;
  const attackTuning=settings.attackTuning?.[`${root}:${layer}`];
  if(attackTuning)retuneAttack(data,attackTuning);
  const bassPitchTimes=settings.bass?[.014,.040,.080,.135,.22,.38,.61]:undefined;
  const pitch=detectPitch(data,root,oneShot,bassPitchTimes);
  if (!pitch) return null;
  const loop=oneShot?null:seamlessLoop(data,pitch.period);
  if (!oneShot&&!loop) return null;
  const peak=data.reduce((max,value)=>Math.max(max,Math.abs(value)),0);
  const target={pp:.088,p:.106,mf:.130,f:.148,ff:.169}[layer];
  const gain=Math.min(34,target/attack.reference,.83/peak);
  const fadeIn=frames(preciseBrass?.00085:.0017), fadeOut=frames(oneShot?.010:.028);
  for (let i=0; i<data.length; i++) {
    const onset=.5-.5*Math.cos(Math.PI*Math.min(1,i/fadeIn));
    const end=.5-.5*Math.cos(Math.PI*Math.min(1,(data.length-i-1)/fadeOut));
    data[i]*=gain*onset*end;
  }
  const ogg=await ffmpeg(['-f','f32le','-ac','1','-ar',String(sampleRate),'-i','pipe:0',
    '-c:a','libvorbis','-q:a','7','-fflags','+bitexact','-f','ogg','pipe:1'],Buffer.from(data.buffer));
  assert.equal(ogg.toString('ascii',0,4),'OggS');
  return {ogg,loop,cents:pitch.cents,correlation:Number(pitch.score.toFixed(4)),sourceTrimFrames:attackFrom,
    ...(scoredAttackAdjustmentMs?{scoredAttackAdjustmentMs}:{}),
    ...(attackTuning?{attackTuning}:{})};
}

async function mapWorkers(items, limit, work) {
  const out=Array(items.length);
  let next=0;
  await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{
    while (next<items.length) {
      const index=next++;
      out[index]=await work(items[index]);
    }
  }));
  return out;
}

function matchingFiles(spec, sources) {
  const technique=spec.oneShot?'pizz':'arco';
  return sources.filter(row=>spec.pattern.test(row.file) && (!spec.stringRanges || (
    row.page===spec.catalog && new RegExp(`\\.${technique}\\.`,'i').test(row.file))));
}

async function readTakeFiles(source) {
  const bytes=await getSource(source);
  if (!source.file.endsWith('.zip')) return [{source, member:source.file, audio:bytes}];
  return Object.entries(dezip(bytes)).map(([member,audio])=>({source,member,audio:Buffer.from(audio)}));
}

async function measureFile(row, spec) {
  const {source,member,audio}=row;
  const limits=takeBounds(member);
  const layer=(/(?:^|\.)(pp|mf|ff)(?:\.|$)/i.exec(member)??[])[1]?.toLowerCase();
  const string=(/\.sul([A-G])\./i.exec(member)??[])[1]?.toUpperCase();
  if (!limits || !layer || (spec.stringRanges&&!spec.stringRanges[string])) return {notes:[],warnings:[`Bestandsnaam: ${member}`]};
  const [low,high]=limits;
  const window=spec.stringRanges?.[string]??[low,high];
  const pcm=await ffmpeg(['-i','pipe:0','-af',`highpass=f=${low<37?16:28}`,'-ac','1','-ar',String(sampleRate),
    '-f','f32le','pipe:1'],audio);
  const body=new Float32Array(Uint8Array.from(pcm).buffer);
  // The contrabass decays more slowly and has more low-level sustain between
  // attacks. Its quiet passes need a separate detection window.
  const matches=matchScale(body,findSpans(body,high-low+1,spec.oneShot,spec.techniqueOf==='double-bass'),[low,high],spec.oneShot);
  const audioHash=sha256(audio);
  const notes=matches.flatMap(({root,span:[start,end]})=>{
    if (root<window[0]||root>window[1]) return [];
    return [{layer,root,start,body:body.subarray(start,end),sourcePath:source.file.endsWith('.zip')?`${source.file}/${member}`:member,
      sourceUrl:source.url,archiveSha256:source.sha256,sha256:audioHash,...(string?{string}:{})}];
  });
  return {notes,warnings:matches.length<high-low+1?[`Gecontroleerde reeks ${member}: ${matches.length}/${high-low+1} tonen`]:[]};
}

function layerZones(takes,{singleVelocityWhereNeeded, velocities=layerNames, pitchFloor=0}={}) {
  const layers=velocities.map(layer=>takes.filter(take=>take.layer===layer).toSorted((a,b)=>a.root-b.root))
    .filter(layer=>layer.length>0);
  assert.ok(layers.length>=(singleVelocityWhereNeeded?1:2),'Te weinig betrouwbare dynamieklagen.');
  // Two recorded dynamics suffice at the edges of certain registers. Use all
  // three elsewhere and restrict pitch shifts to two semitones per keyed take.
  const low=Math.max(pitchFloor,Math.min(...layers.map(layer=>layer[0].root)));
  const high=Math.max(...layers.map(layer=>layer.at(-1).root));
  const byPitch=new Map();
  const ranges=[];
  for (let pitch=low; pitch<=high; pitch++) {
    const nearest=layers.map(layer=>layer.reduce((best,next)=>Math.abs(next.root-pitch)<Math.abs(best.root-pitch)?next:best))
      .filter(take=>Math.abs(take.root-pitch)<=2);
    if (nearest.length<(singleVelocityWhereNeeded?1:2)) continue;
    byPitch.set(pitch,nearest);
    const previous=ranges.at(-1);
    if(previous?.[1]===pitch-1) previous[1]=pitch;
    else ranges.push([pitch,pitch]);
  }
  const range=ranges.toSorted((a,b)=>(b[1]-b[0])-(a[1]-a[0]))[0];
  assert.ok(range&&range[1]-range[0]>=15,'Te kleine betrouwbare chromatische reeks.');
  const zones=[];
  for (let midi=range[0];midi<=range[1];midi++) {
    const nearest=byPitch.get(midi);
    const velocityLimits=[[127],[70,127],[45,96,127],[60,90,120,127]][nearest.length-1];
    for (const [index,take] of nearest.entries()) {
      const velocityMin=(velocityLimits[index-1]??0)+1, velocityMax=velocityLimits[index];
      const prior=zones.slice(-6).find(zone=>zone.original===take&&zone.keyMax===midi-1&&zone.velocityMin===velocityMin&&zone.velocityMax===velocityMax);
      if (prior) prior.keyMax=midi;
      else zones.push({original:take,...take,keyMin:midi,keyMax:midi,velocityMin,velocityMax});
    }
  }
  return {range,zones};
}

async function writeBank(spec, zones, range, warnings, sourceFiles) {
  const {id, name, catalog, pattern, stringRanges, bankLSB:variant, patchProgram=spec.program, releaseMs, oneShot,
    piccoloMode,singleVelocityWhereNeeded,preciseBrass,attackTuning,scoredAttackAdjustmentMs,bass,sfz,...fields}=spec;
  const bankMSB=[111,114,115,116][variant], bankLSB=0;
  const source=piccoloMode?{
    name:'Versilian Studios · VS Chamber Orchestra 2 Community Edition', url:'https://versilian-studios.com/vsco-community/',
    license:'CC0-1.0',licenseFile:piccoloLicense,commit:piccoloRevision,
  }:bass?{name:bassSources[bass].creator,url:bassSources[bass].url,license:'CC0-1.0',
    licenseFile:bassSources[bass].licenseFile,commit:bassSources[bass].revision
  }:{name:sourceName,url:new URL(catalog,sourceBase).href,license:'Unrestricted project use',
    terms:new URL('MIS.html',sourceBase).href,licenseFile};
  source.licenseSha256=sha256(await readFile(path.join(root,'public/soundfonts',source.licenseFile)));
  const file=`${id}.sf3`;
  const bank=new BasicSoundBank();
  Object.assign(bank.soundBankInfo,{name,version:{major:3,minor:0},creationDate:new Date('2026-11-28T00:00:00Z'),
    engineer:'Guitarist Companion',copyright:source.name,comment:`${source.url} – ${id}.sources.json`});
  const instrument=new BasicInstrument(), patch=new BasicPreset(bank);
  instrument.name=patch.name=id;
  patch.bankMSB=bankMSB;patch.bankLSB=bankLSB;patch.program=patchProgram;
  bank.addInstruments(instrument);
  patch.createZone(instrument);
  bank.addPresets(patch);
  const uniqueSamples=new Map();
  for(const zone of zones){
    const {root, layer, cents, loop, ogg, keyMin, keyMax, velocityMin, velocityMax}=zone;
    let sample=uniqueSamples.get(zone.original);
    if(!sample){
      sample=new BasicSample(`${root}-${layer}`,sampleRate,root,cents,SampleTypes.monoSample,loop?.start??0,loop?.end??0);
      sample.setStoredData({form:'vorbis',data:ogg});
      bank.addSamples(sample);
      uniqueSamples.set(zone.original,sample);
    }
    const target=instrument.createZone(sample);
    target.keyRange={min:keyMin,max:keyMax};
    target.velRange={min:velocityMin,max:velocityMax};
    target.setGenerator(GeneratorTypes.attackVolEnv,-11958);
    target.setGenerator(GeneratorTypes.releaseVolEnv,Math.round(1200*Math.log2(releaseMs/1000)));
    if(!oneShot)target.setGenerator(GeneratorTypes.sampleModes,1);
  }
  const bytes=Buffer.from(bank.writeSF2({software:'Guitarist Companion'}));
  await BasicSoundBank.ready;
  const parsed=SoundBankLoader.fromArrayBuffer(Uint8Array.from(bytes).buffer);
  assert.equal(parsed.samples.length,uniqueSamples.size);
  assert.equal(parsed.presets.length,1);
  const [preset]=parsed.presets;
  assert.deepEqual([preset.bankMSB,preset.bankLSB,preset.program],[bankMSB,bankLSB,patchProgram]);
  for(let midi=range[0];midi<=range[1];midi++)for(const velocity of [1,34,45,46,70,71,96,97,127]){
    assert.equal(preset.getVoiceParameters(midi,velocity).length,1,`${id}: noot ${midi}, aanslag ${velocity}`);
  }
  const samples=zones.map(({ogg, loop, body, original, ...metadata})=>({...metadata,...(loop?{loop}:{}),releaseMs}));
  const manifest={id,name,...fields,source,file,bytes:bytes.length,sha256:sha256(bytes),bankMSB,bankLSB,patchProgram,range,
    pitch:'pitched',...(oneShot?{oneShot:true}:{}),samples, sourceFiles,
    processing:{sampleRate,codec:'Ogg Vorbis q7',channels:1,maximumPitchShiftSemitones:piccoloMode?4:2,releaseMs,
      loop:oneShot?'geen; opgenomen uitklank':'fasegebonden lus met kruising in de aangehouden klank',
      ...(preciseBrass?{attack:'eerste stabiele toon binnen 28 cent van zijn gemeten kern, drie meetvensters; behouden tijd op het afspeelraster'}:{})},
    ...(warnings.length?{unusableTakes:warnings}:{})};
  for(const [filename,data] of [[file,bytes],[`${id}.sources.json`,JSON.stringify(manifest,null,2)+'\n']]){
    const target=path.join(locations,filename);
    await writeFile(target+'.tmp',data);
    await rename(target+'.tmp',target);
  }
  console.log(`${name}: ${uniqueSamples.size} opnamen, MIDI ${range.join('–')}, ${Math.round(bytes.length/1000)} kB`);
}

async function buildPiccolo(spec, sources){
  const mapping=sources.find(source=>source.file===`Piccolo${spec.oneShot?'Stac':'Sus'}.sfz`);
  const license=sources.find(source=>source.file==='VSCO2-CE-LICENSE');
  const notice=await getSource(license);
  assert.match(notice.toString('utf8'),/CC0 1.0 Universal/i);
  await writeFile(path.join(root,'public/soundfonts',piccoloLicense),notice);
  const layout=(await getSource(mapping)).toString('utf8');
  const rows=[...layout.matchAll(/sample=([^\r\n]+)\s+lokey=(\d+)\s+hikey=(\d+)\s+pitch_keycenter=(\d+)/g)];
  assert.equal(rows.length,5,'Onverwachte piccolomap');
  const used=[license,mapping];
  const zones=await mapWorkers(rows,4,async([,name,low,high,pitch])=>{
    const source=sources.find(source=>source.file===name.trim());
    used.push(source);
    const bytes=await getSource(source);
    const pcm=await ffmpeg(['-i','pipe:0','-af','highpass=f=40','-ac','1','-ar',String(sampleRate),
      '-f','f32le','pipe:1'],bytes);
    const body=new Float32Array(Uint8Array.from(pcm).buffer);
    // Piccolo sounds an octave above its written note. The original SFZ
    // intentionally uses written key numbers, whereas the score clock uses
    // sounding MIDI for all instruments.
    const root=Number(pitch)+12, keyMin=Number(low)+12, keyMax=Number(high)+12;
    const prepared=await prepareTone(body,root,'mf',spec);
    assert.ok(prepared,`Piccolo-opname ${name} heeft geen verifieerbare toon op MIDI ${root}.`);
    return {...prepared,original:source,root,keyMin,keyMax,velocityMin:1,velocityMax:127,layer:'mf',
      sourcePath:source.sourcePath,sourceUrl:source.url,sha256:source.sha256};
  });
  const range=[Math.min(...zones.map(row=>row.keyMin)),Math.max(...zones.map(row=>row.keyMax))];
  await writeBank(spec,zones,range,[],used.sort((a,b)=>a.file.localeCompare(b.file)));
}

function sfzRegions(text){
  let group={};
  const regions=[];
  const sections=text.replace(/\/\/[^\r\n]*/g,'').split(/<(group|region)>/g);
  for(let index=1;index<sections.length;index+=2){
    const values=Object.fromEntries([...sections[index+1].matchAll(/([a-z_0-9]+)=([^\s]+)/g)].map(([,key,value])=>[key,value]));
    if(sections[index]==='group')group=values;
    else regions.push({...group,...values,sample:values.sample?.replace(/\\/g,'/')});
  }
  return regions;
}

async function buildBass(spec,sources){
  const provenance=bassSources[spec.bass];
  const mapping=sources.find(source=>source.file===spec.sfz);
  const license=sources.find(source=>source.file===provenance.notice);
  const notice=await getSource(license);
  assert.match(notice.toString('utf8'),/CC0 1.0 Universal/i);
  await writeFile(path.join(root,'public/soundfonts',provenance.licenseFile),notice);
  const prefix=spec.bass==='jazz'?(spec.technique==='staccato'?'staccato/':'sustain/'):'samples/';
  const used=[license,mapping];
  const rows=sfzRegions((await getSource(mapping)).toString('utf8')).filter(row=>row.sample?.startsWith(prefix));
  const playable=rows.filter(row=>spec.bass==='rbx'||/_rr1\.wav$/.test(row.sample));
  const tones=(await mapWorkers(playable,6,async row=>{
    const root=Number(row.pitch_keycenter??row.key)+provenance.writtenShift;
    if(root<28)return null; // Standard E1–A1–D2–G2 tuning.
    const source=sources.find(source=>source.sourcePath===row.sample&&source.file.startsWith(spec.bass==='jazz'?'growlybass--':'bass-yr--'));
    assert.ok(source,`Ontbrekende basopname: ${row.sample}`);
    used.push(source);
    const bytes=await getSource(source);
    const pcm=await ffmpeg(['-i','pipe:0','-af','highpass=f=18','-ac','1','-ar',String(sampleRate),'-f','f32le','pipe:1'],bytes);
    const signal=new Float32Array(Uint8Array.from(pcm).buffer);
    const layer=(/_(pp|p|f|ff)_rr1\.wav$/.exec(row.sample)??[])[1]??'mf';
    const prepared=await prepareTone(signal,root,layer,spec);
    if(!prepared)return null;
    const keyMin=Math.max(28,root-2,Number(row.lokey??row.key)+provenance.writtenShift);
    const keyMax=Math.min(root+2,Number(row.hikey??row.key)+provenance.writtenShift);
    return {...prepared,original:source,root,keyMin,keyMax,velocityMin:Math.max(1,Number(row.lovel??1)),
      velocityMax:Number(row.hivel??127),sourcePath:source.sourcePath, sourceUrl:source.url,sha256:source.sha256,layer};
  })).filter(Boolean);
  if(process.env.GC_IOWA_DEBUG){
    const availability=tones.map(({root,layer,correlation,cents,sourcePath})=>({root,layer,correlation,cents,sourcePath}));
    await writeFile(path.join(cache,`${spec.id}.analysis.json`),JSON.stringify(availability,null,2));
  }
  if(spec.bass==='jazz'){
    const singleVelocityWhereNeeded=spec.technique==='staccato';
    const {zones,range}=layerZones(tones,{singleVelocityWhereNeeded,
      velocities:singleVelocityWhereNeeded?['mf']:['pp','p','f','ff'],pitchFloor:28});
    assert.equal(range[0],28,'De bas moet vanaf de laagste standaardsnaar E1 klinken.');
    await writeBank(spec,zones,range,[],used.sort((a,b)=>a.file.localeCompare(b.file)));
    return;
  }
  // Keep only ranges for which every velocity has a documented original
  // recording. A single sample is used only as the source explicitly maps it.
  const boundaries=[Math.min(...tones.map(row=>row.keyMin)),Math.max(...tones.map(row=>row.keyMax))];
  const available=[];
  for(let key=boundaries[0];key<=boundaries[1];key++){
    const rows=tones.filter(row=>row.keyMin<=key&&key<=row.keyMax).sort((a,b)=>a.velocityMin-b.velocityMin);
    if(rows.length&&rows[0].velocityMin===1&&rows.at(-1).velocityMax===127&&
      rows.slice(1).every((row,index)=>row.velocityMin===rows[index].velocityMax+1))available.push(key);
  }
  assert.ok(available.length>=10&&available[0]===28,'De bas heeft geen volledig gedekte lage reeks vanaf E1.');
  const firstGap=available.findIndex((key,index)=>key!==28+index);
  const range=[28,available[firstGap<0?available.length-1:firstGap-1]];
  assert.ok(range[1]-range[0]>=9,'De bas heeft geen aaneengesloten opnamebereik.');
  const zones=tones.filter(row=>row.keyMin<=range[1]).map(row=>({...row,keyMax:Math.min(row.keyMax,range[1])}));
  await writeBank(spec,zones,range,[],used.sort((a,b)=>a.file.localeCompare(b.file)));
}

async function build(spec,allSources){
  if(spec.piccoloMode){await buildPiccolo(spec,allSources);return;}
  if(spec.bass){await buildBass(spec,allSources);return;}
  const sourceFiles=matchingFiles(spec,allSources);
  assert.ok(sourceFiles.length,`Geen bronbestanden voor ${spec.id}`);
  const files=(await mapWorkers(sourceFiles,3,readTakeFiles)).flat();
  const measurements=await mapWorkers(files,6,row=>measureFile(row,spec));
  const warnings=measurements.flatMap(result=>result.warnings);
  const candidates=new Map();
  for(const take of measurements.flatMap(result=>result.notes)){
    const key=`${take.root}:${take.layer}`;
    const group=candidates.get(key)??[];
    group.push(take);
    candidates.set(key,group);
  }
  const takes=(await mapWorkers([...candidates.values()],8,async candidates=>{
    for(const take of candidates){
      const prepared=await prepareTone(take.body,take.root,take.layer,spec);
      if(prepared)return {...take,...prepared};
    }
    return null;
  })).filter(take=>take);
  if(process.env.GC_IOWA_DEBUG){
    const rows={warnings,candidates:[...candidates.keys()],accepted:takes.map(take=>`${take.root}:${take.layer}`)};
    await writeFile(path.join(cache,`${spec.id}.analysis.json`), JSON.stringify(rows,null,2));
  }
  assert.ok(takes.length,`Geen bruikbare toonopnamen: ${spec.id}`);
  const {range,zones}=layerZones(takes,spec);
  await writeBank(spec,zones,range,warnings,sourceFiles);
}

await mkdir(cache,{recursive:true});
await mkdir(locations,{recursive:true});
const sources=JSON.parse(await readFile(new URL('iowa-library-sources.json',import.meta.url),'utf8'));
const requested=process.argv.slice(2);
for(const id of requested)assert.ok(specs.some(spec=>spec.id===id),`Onbekend instrument: ${id}`);
let failures=0;
for(const spec of specs.filter(spec=>requested.length===0||requested.includes(spec.id))){
  try{
    await build(spec,sources);
  }catch(error){
    console.error(`${spec.id}: ${error.message}`);
    failures++;
  }
}
process.exitCode=failures?1:0;
