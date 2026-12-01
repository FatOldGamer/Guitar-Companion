import {parseChord,pitchClass,voiceChord} from './arrangement.mjs';

const mod=n=>(n%12+12)%12;
const flats=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
export const SCALE_TYPES=Object.freeze({major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10],dorian:[0,2,3,5,7,9,10],mixolydian:[0,2,4,5,7,9,10],blues:[0,3,5,6,7,10],pentatonic:[0,2,4,7,9]});
export const CHORD_QUALITIES=Object.freeze([['','Majeur'],['m','Mineur'],['6','Majeur 6'],['m6','Mineur 6'],['7','Dominant 7'],['maj7','Majeur 7'],['m7','Mineur 7'],['9','Dominant 9'],['m9','Mineur 9'],['maj9','Majeur 9'],['add9','Add 9'],['dim','Verminderd'],['dim7','Verminderd 7'],['m7b5','Halfverminderd'],['aug','Overmatig'],['sus2','Sus 2'],['sus4','Sus 4'],['5','Powerchord']].filter(([quality])=>parseChord('C'+quality)));
export function buildChordSymbol(root,quality='',bass=''){
  pitchClass(root);if(!CHORD_QUALITIES.some(([id])=>id===quality))throw Error('Kies een ondersteund akkoordtype.');if(bass)pitchClass(bass);
  const symbol=root+quality+(bass?'/'+bass:'');if(!parseChord(symbol))throw Error('Dit akkoord kan niet worden opgebouwd.');return symbol;
}
export function scaleNotes(root,type='major'){
  if(!SCALE_TYPES[type])throw Error('Kies een bestaande toonladder.');const key=pitchClass(root);return SCALE_TYPES[type].map((step,index)=>({degree:index+1,pitchClass:mod(key+step),name:flats[mod(key+step)]}));
}
export function chordToneNames(symbol){const chord=parseChord(symbol);if(!chord)throw Error('Kies een herkenbaar akkoord.');return [...new Set(chord.intervals.map(n=>mod(chord.root+n)))].map(pc=>({pitchClass:pc,name:flats[pc]}));}
export function modulationPivots(from,to,{fromType='major',toType='major'}={}){
  const first=new Set(scaleNotes(from,fromType).map(n=>n.pitchClass)),last=new Set(scaleNotes(to,toType).map(n=>n.pitchClass));
  const shared=[...first].filter(pc=>last.has(pc)),chords=[];
  for(const pc of shared)for(const suffix of ['','m','dim']){const symbol=flats[pc]+suffix,tones=chordToneNames(symbol);if(tones.every(t=>first.has(t.pitchClass)&&last.has(t.pitchClass)))chords.push(symbol);}
  return {from,to,commonNotes:shared.map(pc=>flats[pc]),pivotChords:chords};
}
const position=notes=>{const frets=notes.map(n=>n.fret).filter(n=>n>0);return frets.length?Math.min(...frets):0;};
export function voicingMovement(previous,next){
  if(!previous?.length)return position(next)*.15;
  const hand=Math.abs(position(previous)-position(next));
  const strings=next.reduce((sum,n)=>{const old=previous.find(p=>(p.str??p.string)===(n.str??n.string));return sum+(old?Math.abs(old.fret-n.fret):1.5);},0);
  return Number((hand*3+strings*.35).toFixed(3));
}

/** Suggestions remain the same authored chord. The bass and every sounding
 * pitch are checked; the result never silently becomes another chord quality. */
export function suggestVoicings({symbol,previous=[],following=[],tuning=[40,45,50,55,59,64],capo=0,family='auto',neckPosition='auto',bassMode='root',strictTones=false,limit=8}={}){
  const chord=parseChord(symbol);if(!chord)throw Error('Selecteer een herkenbaar akkoord.');
  if(!Array.isArray(tuning)||tuning.length!==6||!tuning.every(n=>Number.isInteger(n)&&n>=24&&n<=88)||!Number.isInteger(capo)||capo<0||capo>12)throw Error('De stemming of capo is ongeldig.');
  if(!['root','any'].includes(bassMode))throw Error('Kies grondtoonbas of vrije omkering.');
  const open=[...tuning].reverse().map(n=>n+capo),maxFret=24-capo,prior=previous.map(n=>({str:n.str??n.string,fret:n.fret,midi:n.midi}));
  const desired=Number.isInteger(neckPosition)?neckPosition:position(prior)||1;
  const necks=[...new Set([desired,Math.max(1,desired-2),Math.min(21,desired+2),'auto'])];
  const allowed=new Set(chord.intervals.map(n=>mod(chord.root+n)));if(chord.bass!==null)allowed.add(chord.bass);
  const bassClasses=bassMode==='root'?[chord.root]:[...allowed];
  const previousBass=prior.length?Math.min(...prior.map(n=>n.midi)):48;
  const bases=[...new Set(open.flatMap(n=>Array.from({length:maxFret+1},(_,fret)=>n+fret)).filter(n=>bassClasses.includes(mod(n))))].sort((a,b)=>Math.abs(a-previousBass)-Math.abs(b-previousBass)).slice(0,12);
  const seen=new Set(),result=[];
  for(const neck of necks)for(const bass of [undefined,...bases]){
    const notes=voiceChord(symbol,open,{family,neckPosition:neck,maxFret,inversions:bassMode==='any',previous:prior,...(bass===undefined?{}:{forceBass:bass})});
    if(!notes?.length)continue;
    const ordered=[...notes].sort((a,b)=>a.str-b.str),signature=ordered.map(n=>n.str+':'+n.fret).join('|');if(seen.has(signature))continue;seen.add(signature);
    const sounding=[...notes].sort((a,b)=>a.midi-b.midi),lowest=mod(sounding[0].midi),pcs=new Set(notes.map(n=>mod(n.midi)));
    if(notes.some(n=>!allowed.has(mod(n.midi)))||bassMode==='root'&&lowest!==chord.root||strictTones&&[...allowed].some(pc=>!pcs.has(pc)))continue;
    const frets=Array(6).fill(null);for(const n of notes)frets[6-n.str]=n.fret;
    const movement=voicingMovement(prior,notes),nextMovement=following.length?voicingMovement(notes,following):0,rank=movement+nextMovement*.25+(Number.isInteger(neckPosition)?Math.abs(position(notes)-neckPosition)*.2:0);
    result.push({id:signature,symbol,notes,frets,bass:flats[lowest],isInversion:lowest!==chord.root,tones:[...pcs].sort((a,b)=>a-b).map(pc=>flats[pc]),missingTones:[...allowed].filter(pc=>!pcs.has(pc)).map(pc=>flats[pc]),movement,rank:Number(rank.toFixed(3)),position:position(notes)});
  }
  return result.sort((a,b)=>a.rank-b.rank||a.position-b.position||a.id.localeCompare(b.id)).slice(0,Math.max(1,Math.min(24,limit)));
}
