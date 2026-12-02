import { performedPracticeMeasures } from './practice.mjs';
import { validateEndingText } from './ending-data.mjs';
import {effectiveChordPreferences} from './harmony-preferences.mjs';
import {minimumGripFingers} from './grip-fingering.mjs';
import {applyExpressionOverrides,transposeExpressionPitches,noteExpressionBendTarget} from './note-expression.mjs';
import {parseHarmonyChord,sameHarmony} from './harmony-theory.mjs';
import {harmonyNeckRegion} from './harmony-voicings.mjs';
import {instrumentDefinition} from './instruments.mjs';
import {bassStringMatches,continueStrum,rhythmSymbol,strumChordNotes} from './strumming.mjs';

const SHARP = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const FLAT = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const NATURAL = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const EPS = 1e-7;
const NOTE_NAME = '[A-G](?:#{1,2}|b{1,2})?';
const ROOT = new RegExp('^'+NOTE_NAME);
const mod = (n,b=12) => ((n%b)+b)%b;
const pitchSort = (a,b) => a-b;
const near = (a,b) => Math.abs(a-b)<EPS;
const startOf = measure => measure.beat ?? measure.start;
const edit = Symbol('score edit');
const walkdownScan = Symbol('walkdown scan');

export const GUITAR_TUNINGS = Object.freeze({
  standard:Object.freeze([40,45,50,55,59,64]),
  'drop-d':Object.freeze([38,45,50,55,59,64]),
  dadgad:Object.freeze([38,45,50,55,57,62]),
  'open-g':Object.freeze([38,43,50,55,59,62]),
});

const spell = (value,preferFlats=false) => (preferFlats?FLAT:SHARP)[mod(value)];
const normalize = text => String(text??'').trim().replaceAll('♭','b').replaceAll('♯','#');

export function pitchClass(name) {
  const match=/^([A-G])((?:#{1,2}|b{1,2})?)$/.exec(normalize(name));
  if(!match)throw new Error(`Onbekende toon ${name}.`);
  const [,letter,sign]=match;
  return mod(NATURAL[letter]+[...sign].reduce((n,c)=>n+(c==='#'?1:-1),0));
}

/** Parse named chord qualities without falling back to a different chord. */
export function parseChord(symbol) {
  const semantic=parseHarmonyChord(symbol);
  if(semantic.status==='known'){
    const degree=n=>semantic.degrees.find(d=>d.degree===n)?.semitones??null;
    const third=degree(3)??degree(2)??degree(4),fifth=degree(5),seventh=degree(7);
    const triad=degree(3)===3&&fifth===6?'diminished':degree(3)===4&&fifth===8?'augmented':degree(3)===3?'minor':degree(3)===4?'major':degree(2)!==null||degree(4)!==null?'suspended':fifth===7?'power':'custom';
    return {symbol:String(symbol),name:semantic.rootName,root:semantic.root,bass:semantic.bass,bassName:semantic.bassName,third,fifth,seventh,triad,intervals:semantic.intervals,degrees:semantic.degrees};
  }
  if(semantic.status!=='unknown')return null;
  const input=normalize(symbol).replace(/\s/g,'');
  if(/^(?:N\.?C\.?|-|%)$/i.test(input))return null;
  const match=new RegExp('^('+NOTE_NAME+')([^/]*)(?:/('+NOTE_NAME+'))?$').exec(input.replace('6/9','69'));
  if(!match)return null;
  const [,name,suffix,bassName]=match;
  let rest=suffix.replace(/[(),]/g,''),third=4,fifth=7,seventh=null,triad='major',extension=null;
  const distances=new Set();
  const qualifier=/^(maj|Maj|M|△|Δ|min|m|−|-|dim|°|o|aug|\+|ø|sus2|sus4|sus)/.exec(rest)?.[0];
  if(qualifier){
    rest=rest.slice(qualifier.length);
    if(['min','m','−','-'].includes(qualifier)){third=3;triad='minor';}
    if(['dim','°','o','ø'].includes(qualifier)){third=3;fifth=6;triad='diminished';}
    if(qualifier==='ø'){seventh=10;if(rest.startsWith('7'))rest=rest.slice(1);}
    if(['aug','+'].includes(qualifier)){fifth=8;triad='augmented';}
    if(qualifier.startsWith('sus')){third=qualifier==='sus2'?2:5;triad='suspended';}
  }
  const trailingMajor=triad==='minor'?/^(maj|Maj|M|△|Δ)(?=7|9|11|13)/.exec(rest)?.[0]:null;
  if(trailingMajor)rest=rest.slice(trailingMajor.length);
  const number=/^(69|13|11|9|7|6|5)/.exec(rest)?.[0];
  if(number){extension=Number(number);rest=rest.slice(number.length);}
  const majorSeventh=trailingMajor||['maj','Maj','M','△','Δ'].includes(qualifier);
  if(extension===5){if(qualifier)return null;third=null;triad='power';}
  if(extension===6||extension===69)distances.add(9);
  if([7,9,11,13].includes(extension))seventh=majorSeventh?11:triad==='diminished'&&qualifier!=='ø'?9:10;
  if([9,11,13,69].includes(extension))distances.add(14);
  if([11,13].includes(extension))distances.add(17);
  if(extension===13)distances.add(21);
  while(rest){
    const suspension=/^sus([24])?/.exec(rest);
    if(suspension){third=suspension[1]==='2'?2:5;triad='suspended';rest=rest.slice(suspension[0].length);continue;}
    const omission=/^no([35])/.exec(rest);
    if(omission){if(omission[1]==='3')third=null;else fifth=null;rest=rest.slice(omission[0].length);continue;}
    const alteration=/^(add)?([#b+-]?)(5|9|11|13)/.exec(rest);
    if(!alteration)return null;
    const [token,add,sign,degree]=alteration;
    if(!add&&!sign)return null;
    const base={5:7,9:14,11:17,13:21}[degree];
    const altered=base+(['b','-'].includes(sign)?-1:['#','+'].includes(sign)?1:0);
    if(degree==='5'&&!add)fifth=altered;
    else{distances.delete(base);distances.add(altered);}
    rest=rest.slice(token.length);
  }
  const root=pitchClass(name);
  const intervals=[0,third,fifth,seventh,...distances].filter(interval=>interval!==null);
  return {symbol:String(symbol),name,root,bass:bassName?pitchClass(bassName):null,bassName,third,fifth,seventh,triad,intervals};
}

export function transposeChord(symbol,semitones,preferFlats=false) {
  if(!semitones)return symbol;
  const source=normalize(symbol),quality=source.slice(ROOT.exec(source)?.[0].length??0).split('/')[0];
  let result=source.replace(new RegExp('^('+NOTE_NAME+')|/('+NOTE_NAME+')$','g'),(_match,root,bass)=>
    `${bass?'/':''}${spell(pitchClass(root||bass)+semitones,preferFlats)}`);
  // A flat-root alteration such as Ab#5 must not turn into the different
  // chord A#5 (A-sharp power chord) when its root is transposed to A.
  if(/^[#b][0-9]/.test(quality))result=result.replace(quality,'('+quality+')');
  return result;
}

export function changeChordRoot(symbol,newRoot) {
  const definition=parseChord(symbol);
  if(!definition)throw new Error('Kies een akkoord met een herkenbare grondtoon.');
  const root=normalize(newRoot);
  return transposeChord(symbol,pitchClass(root)-definition.root,root.includes('b')).replace(ROOT,root);
}

function expectInteger(value,min,max,label) {
  if(!Number.isInteger(value)||value<min||value>max)throw new Error(`${label} moet tussen ${min} en ${max} liggen.`);
  return value;
}

function openStrings(part,settings) {
  const tuning=settings.tuning ?? ((part.tuning??part.sourceTuning)?.length===6?'source':'standard');
  const open=Array.isArray(tuning)?tuning:tuning==='source'?(part.tuning??part.sourceTuning):GUITAR_TUNINGS[tuning];
  if(!Array.isArray(open)||open.length!==6||open.some(note=>!Number.isInteger(note)||note<24||note>88))throw new Error('Kies een geldige zessnarige gitaarstemming.');
  const capo=expectInteger(settings.capo??part.capo??0,0,12,'Capo');
  const maxFret=expectInteger(settings.maxFret??24,0,24,'Hoogste fret');
  return {open:[...open],sounding:[...open].reverse().map(note=>note+capo),capo,maxFret:Math.min(maxFret,24-capo)};
}

export function editablePitchRange(part,settings={}) {
  const {sounding,maxFret}=openStrings(part,settings);
  return {min:Math.min(...sounding),max:Math.max(...sounding)+maxFret};
}

export function noteFretPositions(part,settings,note){
  const {sounding,maxFret}=openStrings(part,settings);
  return sounding.flatMap((pitch,index)=>{
    const string=index+1,fret=note.midi-pitch;
    return Number.isInteger(fret)&&fret>=0&&fret<=maxFret
      ? [{string,fret,selected:note.string===string&&note.fret===fret}] : [];
  });
}

const fretSpan = positions => {
  const frets=positions.map(position=>position.fret).filter(fret=>fret>0);
  return frets.length?Math.max(...frets)-Math.min(...frets):0;
};
const positionOf = positions => {
  const frets=positions.filter(position=>position.fret>0).map(position=>position.fret);
  return frets.length?Math.min(...frets):0;
};

// Legacy arrangement positions are relative to the already capo-adjusted open
// strings. The same neighbourhood therefore uses capo zero in this coordinate
// system; its centre is shifted to physical frets by the workbench separately.
function neckDistance(positions,neck) {
  const region=harmonyNeckRegion(neck);
  return region&&positions.length?positions.reduce((sum,{fret})=>sum+Math.max(0,region.from-fret,fret-region.to),0)/positions.length:0;
}

function fingeringCost(positions,neck,previous=[]) {
  let cost=fretSpan(positions)*2;
  const location=positionOf(positions),prior=positionOf(previous);
  cost+=previous.length?Math.abs(location-prior)*1.2:location*.2;
  cost+=neckDistance(positions,neck)*8;
  return cost+positions.reduce((sum,{fret})=>sum+fret*.06,0);
}

/** Distinct strings for equal or changing pitches, with held positions fixed. */
export function fingerPitches(pitches,tuning,{maxFret=24,neckPosition='auto',previous=[],fixed=[],preferredStrings=[],allowPosition}={}) {
  if(!pitches.length)return [];
  if(pitches.length>6)return null;
  const notes=pitches.map((midi,index)=>({midi,index,string:preferredStrings[index]})).sort((a,b)=>b.midi-a.midi);
  const used=new Set(fixed.map(position=>position.str));
  let best=null,bestCost=Infinity,bestNeckDistance=Infinity;
  function visit(index,positions) {
    if(index===notes.length){
      const all=[...fixed,...positions];
      if(fretSpan(all)>4)return;
      const travel=positions.reduce((cost,{str},index)=>cost+(notes[index].string&&notes[index].string!==str?4:0),0);
      const cost=fingeringCost(all,neckPosition,previous)+travel;
      const distance=neckDistance(all,neckPosition);
      if(distance<bestNeckDistance-EPS||near(distance,bestNeckDistance)&&cost<bestCost){bestNeckDistance=distance;bestCost=cost;best=positions;}
      return;
    }
    const {midi}=notes[index];
    for(const [string,open] of tuning.entries()){
      const str=string+1,fret=midi-open;
      if(used.has(str)||fret<0||fret>maxFret||!Number.isInteger(fret))continue;
      const position={str,fret,midi};
      if(allowPosition&&!allowPosition(notes[index].index,position))continue;
      used.add(str);visit(index+1,[...positions,position]);used.delete(str);
    }
  }
  visit(0,[]);return best;
}

const qualityPitches = (definition,family) => {
  if(family==='shell'){
    const harmony=parseHarmonyChord(definition.symbol);
    // A plain triad keeps its fifth; larger chords keep their declared
    // characteristic tones without inventing a seventh. For an older symbol
    // without a complete semantic definition, omit no source chord tones.
    const plainTriad=harmony.degrees?.length===3&&harmony.degrees.every(tone=>tone.degree<=5);
    return new Set(harmony.status==='known'?(plainTriad?harmony.pitchClasses:harmony.requiredPitchClasses):definition.intervals.map(interval=>mod(definition.root+interval)));
  }
  const intervals=family==='power'?[0,definition.fifth]:definition.intervals;
  return new Set(intervals.filter(value=>value!==null).map(value=>mod(definition.root+value)));
};

/** Search only four-fret grips, with chord quality and slash bass checked first. */
export function voiceChord(symbol,tuning,settings={}) {
  const chord=parseChord(symbol);
  if(!chord)return null;
  const {family='auto',inversions=false,neckPosition='auto',maxFret=24,previous=[],fixed=[],lowestPitch=Infinity,forceBass,forceBassString,bassStrings}=settings;
  if(!['auto','open','barre','power','shell'].includes(family))throw new Error('Kies een bekende greepvorm.');
  const target=qualityPitches(chord,family), allowed=new Set(target);
  const required=new Set(target);
  if(chord.bass!==null){allowed.add(chord.bass);required.add(chord.bass);}
  if(forceBass!==undefined)allowed.add(mod(forceBass));
  if(required.size>6)return null;
  const reserved=new Set(fixed.map(position=>position.str));
  const fixedPitches=new Set(fixed.map(position=>position.midi));
  const sharedClasses=new Set(settings.sharedPitchClasses||[]);
  const missing=new Set([...required].filter(pc=>!sharedClasses.has(pc)));
  let best=null,minCost=Infinity,minNeckDistance=Infinity;
  const visited=new Set();
  const last=maxFret||1;
  for(let anchor=1;anchor<=last;anchor++){
    const ranges=tuning.map((open,string)=>{
      if(reserved.has(string+1))return [null];
      const frets=family==='barre'?[]:[0];
      for(let fret=anchor;fret<=Math.min(anchor+3,maxFret);fret++)frets.push(fret);
      return [null,...frets.filter(fret=>allowed.has(mod(open+fret))&&open+fret<lowestPitch&&!fixedPitches.has(open+fret)).map(fret=>({str:string+1,fret,midi:open+fret}))];
    });
    function visit(index,positions){
      if(index<ranges.length){for(const position of ranges[index])visit(index+1,position?[...positions,position]:positions);return;}
      if(!positions.length||positions.length+fixed.length>6||fretSpan([...positions,...fixed])>4)return;
      const key=positions.map(({str,fret})=>str+':'+fret).join(',');
      if(visited.has(key))return;
      visited.add(key);
      const sorted=[...positions].sort((a,b)=>a.midi-b.midi),bass=sorted[0].midi;
      if(forceBass!==undefined&&bass!==forceBass||chord.bass!==null&&mod(bass)!==chord.bass||forceBass===undefined&&chord.bass===null&&!inversions&&mod(bass)!==chord.root)return;
      if(forceBassString!==undefined&&!sorted.some(position=>position.midi===bass&&position.str===forceBassString))return;
      if(!bassStringMatches(sorted,bassStrings))return;
      const pitchClasses=new Set(positions.map(({midi})=>mod(midi)));
      if([...missing].some(pc=>!pitchClasses.has(pc)))return;
      if(family==='open'&&positions.every(({fret})=>fret>0))return;
      if(family==='barre'&&(positions.length<3||positions.filter(({fret})=>fret===positionOf(positions)).length<2))return;
      if(family==='power'&&positions.length>3||family==='shell'&&positions.length>required.size)return;
      const fullFamily=family==='open'||family==='barre';
      const strings=[...new Set([...positions,...fixed].map(position=>position.str))];
      if(fullFamily&&Math.max(...strings)-Math.min(...strings)+1!==strings.length)return;
      const fullness=fullFamily?Math.min(positions.length,family==='open'?5:6)*2.5+(family==='open'&&positions.length===6?.65:0):Math.min(positions.length,family==='auto'?4:3)*.65;
      const openPedals=Number.isInteger(neckPosition)&&neckPosition>1&&family!=='open'?positions.filter(position=>position.fret===0).length*Math.min(neckPosition,6)*4:0;
      const previousBass=previous.length?Math.min(...previous.map(position=>position.midi)):null;
      const bassMovement=previousBass!==null?Math.abs(bass-previousBass)*.8:0;
      const rootPreference=mod(bass)===chord.root?0:previous.length ? .45 : 2.5;
      const cost=fingeringCost([...positions,...fixed],neckPosition,previous)-fullness+openPedals+bassMovement+
        rootPreference+sorted.filter((position,i)=>i&&position.midi===sorted[i-1].midi).length*1.2;
      const distance=neckDistance([...positions,...fixed],neckPosition);
      if((distance<minNeckDistance-EPS||near(distance,minNeckDistance)&&cost<minCost)&&minimumGripFingers([...positions,...fixed])<=4){minNeckDistance=distance;minCost=cost;best=sorted;}
    }
    visit(0,[]);
  }
  return best;
}

/** Count audible/physical grip changes, never a change of preference metadata. */
export function compareChordVoicings(before,after,{beats}={}) {
  const a=before?.part??before,b=after?.part??after;
  const selected=[...new Set(beats??[...(a?.chords??[]),...(b?.chords??[])].map(chord=>chord.beat))].filter(beat=>Number.isFinite(beat)&&beat>=0).sort((x,y)=>x-y);
  const group=part=>{
    const rows=new Map();
    for(const note of part?.notes??[])if(note.role==='accompaniment'){
      if(!rows.has(note.beat))rows.set(note.beat,[]);
      rows.get(note.beat).push([note.midi,note.string??null,note.fret??null]);
    }
    return new Map([...rows].map(([beat,notes])=>[beat,JSON.stringify(notes.sort((x,y)=>x[0]-y[0]||(x[1]??0)-(y[1]??0)||(x[2]??0)-(y[2]??0)))]));
  };
  const first=group(a),last=group(b),changedBeats=selected.filter(beat=>(first.get(beat)??'[]')!==(last.get(beat)??'[]'));
  const removedGripCount=changedBeats.filter(beat=>first.has(beat)&&!last.has(beat)).length;
  const played=selected.some(beat=>first.has(beat)||last.has(beat)),mode=after?.options?.mode;
  return {chordCount:selected.length,changedGripCount:changedBeats.length-removedGripCount,removedGripCount,unchanged:changedBeats.length===0,changedBeats,
    reason:removedGripCount?'unavailable-voicing':changedBeats.length?'changed':mode==='original'?'source-notes-preserved':played?'same-best-voicing':'no-played-harmony'};
}

export function createArrangementOptions(score,partId,overrides={}) {
  const part=score?.parts?.find(part=>part.id===partId);
  if(!part)throw new Error('Kies een bestaande bronpartij.');
  const instrument=instrumentDefinition(part);
  return {mode:!instrument.guitarCapable||part.notes?.length||!part.chords?.length?'original':'accompaniment',tuning:part.tuning?.length?'source':'standard',capo:part.capo??0,
    maxFret:24,neckPosition:Number.isInteger(part.defaultNeckPosition)&&part.defaultNeckPosition>=1&&part.defaultNeckPosition<=21?part.defaultNeckPosition:'auto',
    family:'auto',inversions:false,targetKey:part.key??score.key??'C',tempo:part.tempo??score.tempo??90,
    harmonyOverrides:[],chordRootOverrides:[],noteOverrides:[],chordSymbolOverrides:[],measureOverrides:[],walkdownGenre:'any',walkdownChoices:[],range:null,...overrides};
}

function selectedPassage(range) {
  if(range==null)return null;
  const {startBeat,endBeat}=range;
  if(!Number.isFinite(startBeat)||!Number.isFinite(endBeat)||startBeat<0||endBeat<=startBeat)throw new Error('Kies een begin en einde voor de passage.');
  return {startBeat,endBeat};
}

function sliceNotes(notes,begin,end) {
  return notes.flatMap(note=>{
    const first=Math.max(begin,note.beat),last=Math.min(end,note.beat+note.duration);
    if(last-first<=EPS)return [];
    if(near(first,note.beat)&&near(last,note.beat+note.duration))return [note];
    // Imported ties/effects require both original endpoints. A fragment starts
    // or ends at the edited boundary and does not carry an unmatched endpoint.
    const {tieStart,tieEnd,technique,...shape}=note;
    return [{...shape,beat:first,duration:last-first}];
  });
}

function highestMelody(notes) {
  const pitch=note=>note[edit]?.before??note.midi;
  const sorted=notes.slice().sort((a,b)=>a.beat-b.beat||pitch(b)-pitch(a));
  const boundaries=new Map();
  for(const note of sorted){
    for(const [beat,key] of [[note.beat,'in'],[note.beat+note.duration,'out']]){
      if(!boundaries.has(beat))boundaries.set(beat,{in:[],out:[]});
      boundaries.get(beat)[key].push(note);
    }
  }
  const points=[...boundaries.keys()].sort(pitchSort),active=new Set(),result=[];
  let previous=null,fragment=null;
  for(const [index,beat] of points.entries()){
    const changes=boundaries.get(beat);
    for(const note of changes.out)active.delete(note);
    for(const note of changes.in)active.add(note);
    const top=[...active].reduce((best,note)=>!best||pitch(note)>pitch(best)||pitch(note)===pitch(best)&&note.beat>best.beat?note:best,null);
    const duration=(points[index+1]??beat)-beat;
    if(previous?.tieStart&&fragment&&top!==previous&&!near(beat,previous.beat+previous.duration))delete fragment.tieStart;
    if(top&&duration>EPS){
      if(previous===top&&fragment&&near(fragment.beat+fragment.duration,beat))fragment.duration+=duration;
      else {
        fragment={...top,beat,duration,...(near(top.beat,beat)?{}:{technique:undefined,tieStart:undefined,tieEnd:undefined})};
        result.push(fragment);
      }
    }else fragment=null;
    previous=top;
  }
  return result;
}

function connectTies(notes,measures,{trim=true}={}){
  const startLinks=new Map(),endLinks=new Map();
  const key=(note,time)=>JSON.stringify([Number(time.toFixed(7)),note.midi,note.string??null,String(note.staff??1),String(note.voice??1)]);
  for(const note of notes){
    if(note.tieEnd)startLinks.set(key(note,note.beat),note);
    if(note.tieStart)endLinks.set(key(note,note.beat+note.duration),note);
  }
  if(!startLinks.size&&!endLinks.size)return;
  const covered=new Map(),related=new Map();
  const link=(outgoing,incoming)=>{
    if(!outgoing||!incoming)return;
    covered.set(outgoing,(covered.get(outgoing)??0)|1);
    covered.set(incoming,(covered.get(incoming)??0)|2);
    if(outgoing[edit]&&incoming[edit]){
      if(!related.has(outgoing))related.set(outgoing,[]);
      if(!related.has(incoming))related.set(incoming,[]);
      related.get(outgoing).push(incoming);
      related.get(incoming).push(outgoing);
    }
  };
  for(const [coordinate,outgoing] of endLinks)link(outgoing,startLinks.get(coordinate));
  if(measures.some(bar=>bar.volta)){
    const endings=new Map();
    let order;
    try{ order=performedPracticeMeasures(measures); }
    catch{ return; } // An unsupported form cannot safely establish alternate endpoints.
    for(let index=1;index<order.length;index++){
      const from=measures[order[index-1]],to=measures[order[index]];
      const end=from.start+from.length;
      if(to.volta&&!near(end,to.start)){
        if(!endings.has(to.start))endings.set(to.start,new Set());
        endings.get(to.start).add(end);
      }
    }
    for(const incoming of startLinks.values()){
      for(const end of endings.get(incoming.beat)??[])link(endLinks.get(key(incoming,end)),incoming);
    }
  }
  if(trim)for(const note of notes){
    const flags=covered.get(note)??0;
    if(note.tieStart&&!(flags&1))delete note.tieStart;
    if(note.tieEnd&&!(flags&2))delete note.tieEnd;
  }
  const visited=new Set();
  for(const note of related.keys()){
    if(visited.has(note))continue;
    const group=[],pending=[note];
    visited.add(note);
    while(pending.length){
      const member=pending.pop();
      group.push(member);
      for(const neighbor of related.get(member)){
        if(visited.has(neighbor))continue;
        visited.add(neighbor);
        pending.push(neighbor);
      }
    }
    const ids=[...new Set(group.map(member=>member[edit].id))];
    if(ids.length>1)for(const member of group)Object.defineProperty(member,'pitchEditIds',{value:ids});
  }
}

function transposeNotes(notes,shift) {
  return notes.map(note=>{
    const midi=note.midi+shift;
    if(!Number.isInteger(midi)||midi<0||midi>127)throw new Error('Een getransponeerde toon valt buiten het toonbereik.');
    if(!shift)return {...note};
    const {string,fret,...rest}=note;
    const technique=note.technique&&typeof note.technique==='object'?{...note.technique,
      ...(Number.isInteger(note.technique.targetMidi)?{targetMidi:note.technique.targetMidi+shift}:{})}:note.technique;
    const expression=transposeExpressionPitches(note.expression,shift),transposed={...rest,midi,...(technique===undefined?{}:{technique}),...(expression?{expression}:{})};
    noteExpressionBendTarget(transposed);return transposed;
  });
}

function replacePitch(note,shift,setup) {
  if(!shift)return note;
  const midi=note.midi+shift;
  if(midi<0||midi>127||!setup.sounding.some(open=>midi>=open&&midi<=open+setup.maxFret)){
    throw new Error('Deze toonhoogte valt buiten de gekozen gitaarstemming en fretgrens.');
  }
  const {string,fret,spelling,accidental,unplayable,technique,...rest}=note;
  let effect=technique;
  if((typeof technique==='string'?technique:technique?.kind)?.includes('harmonic'))effect=undefined;
  if(technique?.kind==='bend'&&Number.isInteger(technique.targetMidi))effect={...technique,targetMidi:technique.targetMidi+shift};
  const expression=transposeExpressionPitches(note.expression,shift),changed={...rest,midi,[edit]:{...note[edit],before:note.midi,preferredString:string},...(effect===undefined?{}:{technique:effect}),...(expression?{expression}:{})};
  noteExpressionBendTarget(changed);return changed;
}

/** Change the sounding pitch of a single note or all connected tie fragments. */
export function updateNotePitchOverrides(note,overrides=[],midi){
  const ids=new Set(note.pitchEditIds??[note.editId]);
  const remaining=overrides.filter(override=>!ids.has(override.id));
  if(midi===undefined)return remaining;
  if(!Number.isInteger(midi))throw new Error('Kies een geldige toonhoogte.');
  const change=midi-note.midi;
  const shifts=new Map(overrides.map(({id,shift})=>[id,shift]));
  for(const id of ids){
    const shift=(shifts.get(id)??0)+change;
    if(shift)remaining.push({id,shift});
  }
  return remaining;
}

function exposeEditId(item) {
  const metadata=item[edit];
  if(metadata){
    delete item[edit];
    Object.defineProperty(item,'editId',{value:metadata.id});
  }
  return item;
}

function measureNavigation(bar) {
  return [
    Boolean(bar.repeatStart),bar.repeatEnd === true ? 2 : bar.repeatEnd || 0,
    [...new Set([bar.volta].flat().filter(value=>value != null))].sort(pitchSort),
    Boolean(bar.coda),Boolean(bar.toCoda),Boolean(bar.segno),Boolean(bar.fine),bar.fineOffset??null,
    bar.daCapo || null,bar.dalSegno || null,Boolean(bar.repeatAfterJump),
    bar.codaId || null,bar.toCodaId || null,bar.segnoId || null,bar.dalSegnoId || null,
  ];
}

function applyMeasureOverrides(measures,overrides) {
  const seen=new Set();
  for(const row of overrides||[]){
    const index=expectInteger(row.measure,0,measures.length-1,'Maatnummer'),bar=measures[index];
    if(seen.has(index))throw new Error('Deze maat heeft meerdere bewerkingen.');
    seen.add(index);
    if(Object.hasOwn(row,'beginBarline')){
      if(!['single','double','none'].includes(row.beginBarline))throw new Error('Kies een enkele, dubbele of open beginstreep.');
      bar.beginBarline=row.beginBarline;
    }
    if(Object.hasOwn(row,'endBarline')){
      if(!['single','double','final','none'].includes(row.endBarline))throw new Error('Kies een enkele, dubbele, open of slotmaatstreep.');
      delete bar.endBarline;
      delete bar.doubleBarline;
      delete bar.finalBarline;
      if(row.endBarline==='double')bar.doubleBarline=true;
      if(row.endBarline==='final')bar.finalBarline=true;
      if(row.endBarline==='single'||row.endBarline==='none')bar.endBarline=row.endBarline;
    }
    if(Object.hasOwn(row,'breakMark')){
      if(typeof row.breakMark!=='boolean')throw new Error('Kies of deze maat een break heeft.');
      if(row.breakMark)bar.breakMark=true;
      else delete bar.breakMark;
    }
    for(const name of ['coda','toCoda']){
      if(!Object.hasOwn(row,name))continue;
      if(typeof row[name]!=='boolean')throw new Error('Kies of deze maat een coda-aanwijzing heeft.');
      if(row[name])bar[name]=true;
      else {
        delete bar[name];
        if(name==='toCoda'&&/^\s*To\s+Coda[.!]?\s*$/i.test(bar.text??''))delete bar.text;
      }
    }
    if(Object.hasOwn(row,'repeatStart')){
      if(typeof row.repeatStart!=='boolean')throw new Error('Kies of de herhaling in deze maat begint.');
      if(row.repeatStart)bar.repeatStart=true;
      else delete bar.repeatStart;
    }
    if(Object.hasOwn(row,'repeatEnd')){
      if(row.repeatEnd===0)delete bar.repeatEnd;
      else bar.repeatEnd=expectInteger(row.repeatEnd,2,16,'Herhalingen');
    }
    if(Object.hasOwn(row,'volta')){
      const endings=row.volta;
      if(!Array.isArray(endings)||new Set(endings).size!==endings.length||endings.some(pass=>!Number.isInteger(pass)||pass<1||pass>16)){
        throw new Error('Gebruik verschillende nummers van 1 tot 16 voor de afloop.');
      }
      if(endings.length)bar.volta=[...endings].sort(pitchSort);
      else delete bar.volta;
      if(!Object.hasOwn(row,'endingText'))delete bar.endingText;
    }
    if(Object.hasOwn(row,'endingText')){validateEndingText(row);bar.endingText=row.endingText;}
    for(const field of ['sectionLetter','sectionName','text']){
      if(!Object.hasOwn(row,field))continue;
      if(typeof row[field]!=='string'||row[field].length>120)throw new Error('Een maattekst mag maximaal 120 tekens bevatten.');
      if(row[field].trim())bar[field]=row[field].trim();
      else {
        delete bar[field];
        if(field==='sectionName')delete bar.section;
      }
    }
  }
}

function refingerHeldNotes(active,batch,notes,assigned,finger) {
  const movable=active.filter(({index})=>!notes[index].tieStart&&!notes[index].tieEnd);
  if(!movable.length)return null;
  const moving=new Set(movable.map(({index})=>index));
  const fixed=active.filter(({index})=>!moving.has(index)).map(item=>item.position);
  const obstacles=movable.map(({index})=>{
    const note=notes[index];
    return assigned.filter((prior,i)=>prior.string&&!moving.has(i)&&
      prior.beat<note.beat+note.duration-EPS&&prior.beat+prior.duration>note.beat+EPS);
  });
  const participants=[...movable.map(({index})=>({index,note:notes[index]})),...batch];
  const positions=finger(participants,fixed,true,(index,{str,fret})=>
    !obstacles[index]?.some(prior=>prior.string===str||prior.fret>0&&fret>0&&Math.abs(prior.fret-fret)>4));
  if(!positions)return null;
  for(const item of movable){
    const index=positions.findIndex(position=>position.midi===notes[item.index].midi);
    const [position]=positions.splice(index,1);
    item.position=position;
    assigned[item.index]={...assigned[item.index],string:position.str,fret:position.fret};
  }
  return positions;
}

function fingerTimeline(notes,setup,settings,preserve) {
  const sorted=notes.map((note,index)=>({note,index})).sort((a,b)=>a.note.beat-b.note.beat||a.index-b.index);
  let active=[],previous=[],unplayable=0;
  const assigned=Array(notes.length);
  for(let index=0;index<sorted.length;){
    const beat=sorted[index].note.beat,batch=[];
    while(index<sorted.length&&near(sorted[index].note.beat,beat))batch.push(sorted[index++]);
    const ties=active.filter(item=>item.tieStart&&near(item.until,beat));
    active=active.filter(item=>item.until>beat+EPS);
    const held=active.map(item=>item.position),pinned=new Map();
    for(const row of batch){
      const {note}=row;
      const matchingTie=note.tieEnd?ties.findIndex(item=>item.position.midi===note.midi&&
        String(item.staff??1)===String(note.staff??1)&&String(item.voice??1)===String(note.voice??1)&&
        (!preserve||!note.string||item.position.str===note.string)):-1;
      if(preserve&&Number.isInteger(note.string)&&note.string>=1&&note.string<=6&&
        Number.isInteger(note.fret)&&note.fret>=0&&note.fret<=36&&
        (setup.sounding[note.string-1]+note.fret===note.midi||note.technique&&/harmonic/.test(JSON.stringify(note.technique)))){
        pinned.set(row,{str:note.string,fret:note.fret,midi:note.midi});
        if(matchingTie>=0)ties.splice(matchingTie,1);
      }else if(matchingTie>=0)pinned.set(row,ties.splice(matchingTie,1)[0].position);
    }
    const fixedSource=[...pinned.values()];
    const occupied=new Set();
    const fits=[...held,...fixedSource].every(position=>{if(occupied.has(position.str))return false;occupied.add(position.str);return true;});
    const missing=batch.filter(row=>!pinned.has(row));
    const finger=(rows,fixed,keepStrings=false,allowPosition)=>fingerPitches(rows.map(({note})=>note.midi),setup.sounding,{
      maxFret:setup.maxFret,neckPosition:settings.neckPosition,previous,fixed,
      preferredStrings:rows.map(({note})=>note[edit]?.preferredString??(keepStrings?note.string:undefined)),
      allowPosition
    });
    let positions=fits?finger(missing,[...held,...fixedSource]):null;
    const pitchEdited=batch.some(({note})=>note[edit]?.before!==undefined)||active.some(item=>item.edited);
    if(pitchEdited&&!positions){
      positions=finger(batch,held,true);
      if(!positions)positions=refingerHeldNotes(active,batch,notes,assigned,finger);
      if(!positions)throw new Error('Deze toon kan niet tegelijk met de andere noten worden gespeeld op de gekozen gitaar.');
      pinned.clear();
    }
    const free=[...(positions||[])];
    for(const row of batch){
      const note=row.note,found=free.findIndex(position=>position.midi===note.midi);
      const position=fits&&pinned.has(row)?pinned.get(row):!pinned.has(row)&&found>=0?free.splice(found,1)[0]:null;
      const {string,fret,...payload}=note;
      if(position){
        assigned[row.index]={...payload,string:position.str,fret:position.fret};
        active.push({position,index:row.index,until:beat+note.duration,tieStart:note.tieStart,staff:note.staff,voice:note.voice,edited:note[edit]?.before!==undefined});
      }else{
        assigned[row.index]={...payload,unplayable:true};unplayable++;
      }
    }
    if(positions?.length||pinned.size)previous=[...(positions||[]),...pinned.values()];
  }
  return {notes:assigned,unplayable};
}

const recipes = Object.freeze({
  rock:[{name:'Chromatisch',steps:[0,1,2]},{name:'Hele tonen',steps:[0,2,4]}],
  acoustic:[{name:'Korte daling',steps:[0,1,3]},{name:'Hele tonen',steps:[0,2,4]}],
  blues:[{name:'Chromatische kleine terts',steps:[0,1,2,3]},{name:'Korte bluesdaling',steps:[0,1,3]},{name:'Chromatisch',steps:[0,1,2]}],
  jazz:[{name:'Chromatische kleine terts',steps:[0,1,2,3]},{name:'Chromatische grote terts',steps:[0,1,2,3,4]},{name:'Hele tonen',steps:[0,2,4]}],
  classical:[{name:'Dalende tonen',steps:[0,2,3]},{name:'Hele tonen',steps:[0,2,4]}]
});

function walkdownContext(notes,setup,settings,measureGrid) {
  const repeats=measureGrid.filter(bar=>bar.repeatEnd).map(bar=>startOf(bar)+(bar.length??bar.duration));
  const crossesRepeat=(from,to)=>repeats.some(beat=>beat>from+EPS&&beat<=to+EPS);
  const bassAt=new Map();
  for(const note of notes)if(!bassAt.has(note.beat)||bassAt.get(note.beat).midi>note.midi)bassAt.set(note.beat,note);
  const bass=[...bassAt.values()].sort((a,b)=>a.beat-b.beat);
  const {walkdownGenre:genre,neckPosition,family,inversions,harmonyOverrides}=settings;
  const previewSetup={tuning:setup.sounding,open:setup.open,capo:setup.capo,maxFret:setup.maxFret,
    neckPosition,family,inversions,harmonyOverrides};
  const choices=new Map((settings.walkdownChoices||[]).map(choice=>[choice.id,choice]));
  return {bass,genre,previewSetup,crossesRepeat,choices};
}

function chordWalkdowns(chords,{bass,genre,previewSetup,crossesRepeat}) {
  const candidates=[];
  const patterns=genre==='any'?Object.values(recipes).flat():recipes[genre]??[];
  for(const [index,from] of chords.entries()){
    const to=chords[index+1],a=parseChord(from.symbol),b=parseChord(to?.symbol);
    if(!to||!a||!b||to.beat<=from.beat)continue;
    if(crossesRepeat(from.beat,to.beat))continue;
    const interval=mod((a.bass??a.root)-(b.bass??b.root));
    const begin=bass.findIndex(note=>near(note.beat,from.beat)),end=bass.findIndex(note=>near(note.beat,to.beat));
    const existing=begin>=0&&end>=begin+2?bass.slice(begin,end+1):[];
    const observed=existing.length&&existing.every((note,i)=>!i||note.midi<existing[i-1].midi)&&mod(existing[0].midi)===(a.bass??a.root)&&
      mod(existing.at(-1).midi)===(b.bass??b.root)?existing:[];
    const id=`walk:${from.beat}:${to.beat}`;
    const variants=[];
    const duration=to.beat-from.beat,base=previewSetup.tuning.at(-1);
    for(const {name,steps} of patterns){
      if(steps.at(-1)!==interval||duration<.5*(steps.length-1))continue;
      const fret=Array.from({length:previewSetup.maxFret+1},(_,n)=>n).find(n=>n>=interval&&mod(base+n)===(a.bass??a.root));
      if(fret===undefined)continue;
      const key=steps.join('-');
      if(variants.some(v=>v.id===key))continue;
      const gap=Math.min(1,duration/(steps.length-1));
      const path=steps.map((step,i)=>({beat:i===0?from.beat:to.beat-gap*(steps.length-1-i),midi:base+fret-step,string:6,fret:fret-step}));
      variants.push({id:key,name,path});
    }
    if(observed.length||variants.length)candidates.push({id,from,to,genre,origin:'chords',observed,variants,previewSetup});
  }
  return candidates;
}

function observedWalkdowns(bass,chordCandidates,{genre,previewSetup,crossesRepeat}) {
  const candidates=[];
  const signature=path=>path.map(note=>`${note.beat.toFixed(7)}:${note.midi}`).join('|');
  const known=new Set(chordCandidates.filter(candidate=>candidate.observed.length).map(candidate=>signature(candidate.observed)));
  for(let index=0;index+2<bass.length;index++){
    const from=bass[index];
    let end=index+1;
    while(end<bass.length&&bass[end].midi<bass[end-1].midi&&from.midi-bass[end].midi<=5&&
      bass[end].beat-from.beat<=8&&!crossesRepeat(from.beat,bass[end].beat))end++;
    if(end-index<3)continue;
    const observed=bass.slice(index,end),to=observed.at(-1);
    if(!known.has(signature(observed)))candidates.push({id:`source:${from.beat}:${to.beat}`,from,to,genre,origin:'notes',observed,variants:[],previewSetup});
    index=end-2;
  }
  return candidates;
}

function finalizeWalkdown(candidate,choices) {
  const choice=choices.get(candidate.id);
  if(choice)candidate.choice=choice.action;
  [candidate.from,candidate.to,...candidate.observed].forEach(exposeEditId);
  return candidate;
}

/** Search within an inclusive, zero-based range of written measures. */
export function walkdownsInMeasures(edited,first,last,basis='both') {
  const context=edited?.[walkdownScan],grid=edited?.score.measures;
  if(!context||!grid[first]||!grid[last]||first>last)return [];
  const start=startOf(grid[first]),stop=startOf(grid[last])+(grid[last].length??grid[last].duration);
  const inRange=note=>note.beat>=start&&note.beat<stop;
  const chords=edited.walkdowns.filter(candidate=>candidate.origin==='chords'&&inRange(candidate.from)&&inRange(candidate.to));
  if(basis==='chords')return chords.filter(candidate=>candidate.variants.length);
  const observed=observedWalkdowns(context.bass.filter(inRange),chords,context).map(candidate=>finalizeWalkdown(candidate,context.choices));
  return [...(basis==='notes'?chords.filter(candidate=>candidate.observed.length):chords),...observed];
}

const chordStop=(chord,next,end)=>Math.min(next?.beat??end,
  (chord.strumming||rhythmSymbol(chord.symbol)||chord.strummingMaterialized===false)&&chord.duration>0?chord.beat+chord.duration:Infinity);

function withoutAuthoredRhythmAccompaniment(notes,spans){
  if(!spans.length)return notes;
  return notes.flatMap(note=>{
    if((note.role??note.harmonyRole)!=='accompaniment')return [note];
    const result=[],end=note.beat+note.duration;
    let first=0,last=spans.length;
    while(first<last){const middle=(first+last)>>1;if(spans[middle].stop<=note.beat+EPS)first=middle+1;else last=middle;}
    let beat=note.beat;
    for(let i=first;i<spans.length&&spans[i].start<end-EPS;i++){
      const span=spans[i];
      if(span.start>beat+EPS)result.push(...sliceNotes([note],beat,span.start));
      beat=Math.max(beat,span.stop);
    }
    if(beat<end-EPS)result.push(...sliceNotes([note],beat,end));
    return result;
  });
}

function buildHarmony(chords,end,setup,settings,melody,candidates,choices,warnings,authored) {
  const entries=new Map();
  const globalPreferences=effectiveChordPreferences(settings,{},[]),hasLocalRules=Boolean(settings.harmonyOverrides?.length);
  let previous=[],previousGlobal=[],reduced=0,melodyOffset=0;
  for(const [index,chord] of chords.entries()){
    if(authored&&!authored.has(chord))continue;
    const rhythm=rhythmSymbol(chord.symbol),stop=chordStop(chord,chords[index+1],end);
    if(!(stop>chord.beat))continue;
    if(rhythm==='mute'){entries.set(chord.beat,{chord,stop,shape:[]});continue;}
    if(!parseChord(chord.symbol))continue;
    while(melodyOffset<melody.length&&melody[melodyOffset].beat+melody[melodyOffset].duration<=chord.beat+EPS)melodyOffset++;
    const active=[];
    for(let i=melodyOffset;i<melody.length&&melody[i].beat<stop-EPS;i++)if(melody[i].beat+melody[i].duration>chord.beat+EPS)active.push(melody[i]);
    const fixed=active.filter(note=>note.string).map(note=>({str:note.string,midi:note.midi,fret:note.fret}));
    const constrained=[...new Map(fixed.map(position=>[position.str,position])).values()];
    const lowestPitch=active.reduce((pitch,note)=>Math.min(pitch,note.midi),Infinity);
    const sharedPitchClasses=active.filter(note=>note.beat<=chord.beat+EPS&&note.beat+note.duration>=stop-EPS).map(note=>mod(note.midi));
    const localPreferences=effectiveChordPreferences(settings,chord);
    const localDiffers=Object.keys(globalPreferences).some(field=>localPreferences[field]!==globalPreferences[field]);
    const canSound=position=>fixed.every(other=>other.str!==position.str&&other.midi>position.midi&&
      (other.fret===0||position.fret===0||Math.abs(other.fret-position.fret)<=4));
    const resolve=(preferences,prior)=>{
      const bassStrings=chord.strumming?.bassStrings;
      const voiceSettings={...settings,...preferences,maxFret:setup.maxFret,previous:prior,fixed:constrained,lowestPitch,sharedPitchClasses,bassStrings};
      const choose=constraint=>{
        if(active.some(note=>note.unplayable))return null;
        const grip=voiceChord(chord.symbol,setup.sounding,{...voiceSettings,...constraint});
        return grip?.every(canSound)?grip:null;
      };
      let shape=choose(),wasReduced=false;
      if(!shape&&active.length&&settings.mode==='combined'){
        // Retain one exact bass only when a full grip cannot fit the held melody.
        const definition=parseChord(chord.symbol),pitch=definition.bass??definition.root;
        const possible=setup.sounding.flatMap((open,string)=>Array.from({length:setup.maxFret+1},(_,fret)=>({str:string+1,fret,midi:open+fret})))
          .filter(position=>mod(position.midi)===pitch&&position.midi<lowestPitch&&!active.some(note=>note.unplayable)&&canSound(position)&&bassStringMatches([position],bassStrings));
        if(possible.length){shape=[possible.sort((a,b)=>fingeringCost([a],preferences.neckPosition,prior)-fingeringCost([b],preferences.neckPosition,prior))[0]];wasReduced=true;}
      }
      return {shape,choose,wasReduced};
    };
    // Local choices must not silently revoice later unselected chords through
    // the sequential voice-leading context. Their global baseline stays fixed.
    const baseline=hasLocalRules?resolve(globalPreferences,previousGlobal):null;
    const result=baseline&&!localDiffers?baseline:resolve(localPreferences,previous);
    let {shape,choose}=result;
    const explicit=(settings.voicingOverrides??[]).find(row=>near(row.beat,chord.beat));
    if(explicit){
      if(!Array.isArray(explicit.frets)||explicit.frets.length!==6)throw Error('De gekozen greep heeft geen geldige snaarindeling.');
      const manual=explicit.frets.flatMap((fret,index)=>fret===null?[]:[{str:6-index,fret,midi:setup.sounding[5-index]+fret}]);
      const definition=parseChord(chord.symbol),allowed=new Set(definition.intervals.map(n=>mod(definition.root+n)));
      if(definition.bass!==null)allowed.add(definition.bass);
      if(!manual.length||manual.some(n=>!Number.isInteger(n.fret)||n.fret<0||n.fret>setup.maxFret||!allowed.has(mod(n.midi))||!canSound(n))||minimumGripFingers(manual)>4||!bassStringMatches(manual,chord.strumming?.bassStrings)||definition.bass!==null&&mod(Math.min(...manual.map(n=>n.midi)))!==definition.bass)throw Error('De gekozen greep past niet meer bij dit akkoord, de stemming, de capo of de bassnaren. Herstel de automatische greep of kies een andere.');
      shape=manual;
      // A later bass transition may constrain this chosen grip, but must never
      // replace it with a newly calculated one behind the user's selection.
      choose=constraint=>manual.some(note=>note.midi===constraint.forceBass&&(constraint.forceBassString===undefined||note.str===constraint.forceBassString))&&Math.min(...manual.map(note=>note.midi))===constraint.forceBass?manual:null;
    }
    if(result.wasReduced&&!explicit)reduced++;
    entries.set(chord.beat,{chord,stop,shape,choose,canSound});
    if(shape)previous=shape;
    if(baseline?.shape)previousGlobal=baseline.shape;
  }
  let conflicts=0;
  for(const candidate of candidates){
    const choice=choices.get(candidate.id);
    if(choice?.action!=='apply')continue;
    const variant=candidate.variants.find(variant=>variant.id===choice.variant);
    const from=entries.get(candidate.from.beat),to=entries.get(candidate.to.beat);
    if(!variant||!from||!to){conflicts++;continue;}
    const first=variant.path[0],last=variant.path.at(-1);
    const texture=choice.texture??'combined';
    const passing=texture==='chords'?[]:variant.path.slice(1,-1);
    const firstGrip=from.anchor===undefined?from.choose({forceBass:first.midi,forceBassString:first.string}):from.anchor===first.midi?from.shape:null;
    const lastGrip=to.anchor===undefined?to.choose({forceBass:last.midi,forceBassString:last.string}):to.anchor===last.midi?to.shape:null;
    if(!firstGrip||!lastGrip||!passing.every(note=>from.canSound({...note,str:note.string}))){conflicts++;continue;}
    from.shape=firstGrip;from.anchor=first.midi;from.passing=passing;from.texture=texture;
    to.shape=lastGrip;to.anchor=last.midi;candidate.applied=true;
  }
  const items=[];
  let missing=0,previousChord;
  for(const {chord,stop,shape,passing=[],texture} of entries.values()){
    if(!shape){missing++;previousChord=null;continue;}
    const grip=texture==='notes'?shape.slice(0,1):shape;
    const end=passing[0]?.beat??stop;
    continueStrum(items,previousChord,chord,end);
    const strummed=strumChordNotes(grip,chord,end,{open:setup.sounding,root:parseChord(chord.symbol)?.root,maxFret:setup.maxFret});
    for(const [index,{str,...note}] of strummed.entries())items.push({...note,string:note.string??str,
      role:'accompaniment',chord:chord.symbol,[edit]:{id:`accompaniment:${chord.beat}:${index}`}});
    for(const [index,note] of passing.entries())items.push({...note,duration:(passing[index+1]?.beat??stop)-note.beat,role:'walkdown',
      [edit]:{id:`walkdown:${note.beat}:${index}`}});
    previousChord=passing.length?null:chord;
  }
  if(missing)warnings.push(`${missing} akkoordwissels hebben geen speelbare greep met deze instelling.`);
  if(reduced)warnings.push(`Bij ${reduced} akkoordwissels klinkt een basnoot onder de melodie omdat een volledige greep niet past.`);
  if(conflicts)warnings.push('Een of meer gekozen basovergangen passen niet bij de grepen of overlappen een naburige overgang.');
  if(settings.family==='power'||(settings.harmonyOverrides||[]).some(row=>row.family==='power'))warnings.push('Powerchords gebruiken de grondtoon en kwint. De oorspronkelijke akkoordnamen blijven zichtbaar.');
  return items;
}

function independentScore(score,part){
  if(!part.independent&&!part.tempoMap&&!part.tempo&&!part.performanceOrder)return score;
  const result={...score,title:part.title??score.title,measures:part.measures??score.measures,key:part.key??score.key,mode:part.mode??score.mode,
    tempo:part.tempo??score.tempo,tempoMap:part.tempoMap??score.tempoMap,origin:part.origin??score.origin,
    formText:part.formText??score.formText,composer:part.composer??score.composer};
  if(part.performanceOrder)result.performanceOrder=part.performanceOrder;else if(part.independent)delete result.performanceOrder;
  if(part.independent){result.rhythmUnknown=part.rhythmUnknown??false;result.warnings=part.warnings??[];if(part.recognition)result.recognition=part.recognition;else delete result.recognition;}
  return result;
}

function arrangeInstrumentPart(score,source,options){
  const definition=instrumentDefinition(source,options),warnings=[...(score.warnings??[])],measures=structuredClone(source.measures??score.measures);
  if(!['original','melody'].includes(options.mode))throw Error('Deze partij behoudt haar eigen instrument. Gitaarbegeleiding vraagt een gitaarpartij.');
  const shift=definition.percussion?0:mod(pitchClass(options.targetKey)-pitchClass(source.key??score.key??'C')+6)-6;
  if(definition.percussion&&((options.noteOverrides??[]).some(n=>n.shift)||options.targetKey!==(source.key??score.key??'C')))throw Error('Slagwerk gebruikt GM-slagwerknoten; toonladdertranspositie is hier niet van toepassing.');
  const edits=new Map((options.noteOverrides??[]).map(row=>[row.id,expectInteger(row.shift,-127,127,'Toonhoogtewijziging')]));
  let notes=(source.notes??[]).map((original,index)=>{
    const delta=edits.get(`source:${index}`)??0,note=transposeNotes([original],shift+delta)[0];
    if(delta){delete note.spelling;delete note.accidental;delete note.string;delete note.fret;}
    if(shift){delete note.string;delete note.fret;}
    if(definition.percussion)note.unpitched=true;
    note[edit]={id:`source:${index}`};return note;
  });
  if(options.mode==='melody'&&!definition.percussion)notes=highestMelody(notes);
  notes=applyExpressionOverrides(notes.map(exposeEditId),options.expressionOverrides??[]);
  const chordEdits=new Map((options.chordSymbolOverrides??[]).map(r=>[r.id,r]));
  const chords=(source.chords??[]).map((chord,index)=>{const change=chordEdits.get(`chord:${index}`);return exposeEditId({...chord,
    symbol:transposeChord(change?.symbol??chord.symbol,shift-(change?.transposition??0),String(options.targetKey).includes('b')),[edit]:{id:`chord:${index}`}});});
  applyMeasureOverrides(measures,options.measureOverrides);
  if(shift)for(const bar of measures)if(bar.key)bar.key=transposeChord(bar.key,shift,String(options.targetKey).includes('b'));
  const tempo=Number(options.tempo);if(!Number.isFinite(tempo)||tempo<15||tempo>1000)throw Error('Kies een geldig tempo.');
  const factor=tempo/(score.tempo||tempo),points=new Map((score.tempoMap??[]).map(p=>[p.beat,{...p,bpm:p.bpm*factor,...(p.beforeBpm===undefined?{}:{beforeBpm:p.beforeBpm*factor})}]));
  if(!points.has(0))points.set(0,{beat:0,bpm:tempo});
  for(const p of options.tempoOverrides??[]){const bar=measures[p.measure-1];if(!bar||!Number.isFinite(p.bpm)||p.bpm<15||p.bpm>1000)throw Error('Een bewerkt tempopunt is ongeldig.');points.set(bar.start,{beat:bar.start,bpm:p.bpm,...(p.transition?{transition:p.transition}:{}),...(p.beforeBpm===undefined?{}:{beforeBpm:p.beforeBpm})});}
  const part={...structuredClone(source),program:definition.program,percussion:definition.percussion,channel:definition.channel,clef:definition.clef,clefLine:definition.clefLine,
    writtenOctaveShift:definition.writtenOctaveShift,key:options.targetKey,notes,chords,...(source.measures?{measures}:{})};
  const arranged={...score,key:options.targetKey,openingKeyUnknown:unknownSourceKey(score,source,options),tempo,tempoMap:[...points.values()].sort((a,b)=>a.beat-b.beat),measures,parts:[part],warnings};
  if((options.measureOverrides??[]).some(p=>Object.keys(p).some(k=>['repeatStart','repeatEnd','volta','coda','toCoda'].includes(k))))delete arranged.performanceOrder;
  return {score:arranged,part,options,warnings,walkdowns:[],transposition:shift};
}

const unknownSourceKey = (score, part, options) => !(part.key ?? score.key) && options.targetKey === 'C';

export function arrangeScore(score, partId, settings={}) {
  const source=score?.parts?.find(part=>part.id===partId);
  if(!source)throw new Error('Kies een bestaande bronpartij.');
  score=independentScore(score,source);
  const options=createArrangementOptions(score,partId,settings);
  if(!instrumentDefinition(source).guitarCapable)return arrangeInstrumentPart(score,source,options);
  if(!['original','melody','accompaniment','combined'].includes(options.mode))throw new Error('Kies een bestaande gitaarbewerking.');
  const warnings=[...(score.warnings||[])],setup=openStrings(source,options);
  if(options.neckPosition!=='auto')expectInteger(options.neckPosition,1,21,'Halspositie');
  const sourceKey=source.key??score.key??'C',sourceMode=source.mode??(source.key?'major':score.mode);
  const shift=mod(pitchClass(options.targetKey)-pitchClass(sourceKey)+6)-6;
  const sourceNotes=source.notes||[];
  if(sourceNotes.some(note=>!Number.isFinite(note.beat)||!Number.isFinite(note.duration)||note.beat<0||note.duration<=0))throw new Error('Een bronnoot heeft ongeldige timing.');
  const pitchEdits=new Map((options.noteOverrides||[]).map(row=>[row.id,expectInteger(row.shift,-127,127,'Toonhoogtewijziging')]));
  const notes=transposeNotes(sourceNotes,shift).map((note,index)=>{
    note[edit]={id:`source:${index}`};
    return replacePitch(note,pitchEdits.get(note[edit].id),setup);
  });
  const passage=options.mode==='original'?null:selectedPassage(options.range);
  const chordEdits=new Map((options.chordSymbolOverrides||[]).map(row=>{
    const symbol=String(row.symbol??'').trim();
    if(symbol.length>60||!parseChord(symbol)&&parseHarmonyChord(symbol).status!=='none')throw new Error('Voer een herkenbaar akkoord in, bijvoorbeeld D7, Am7 of Bbmaj7/F.');
    const transposition=expectInteger(row.transposition??0,-6,5,'Transpositie');
    return [row.id,{symbol,transposition}];
  }));
  const originalChords=(source.chords||[]).map((chord,index)=>({...chord,[edit]:{id:`chord:${index}`}})).sort((a,b)=>a.beat-b.beat);
  const preferFlats=String(options.targetKey).includes('b');
  const chords=originalChords.map(chord=>{
    const local=(options.chordRootOverrides||[]).find(row=>near(row.beat,chord.beat));
    const {symbol,transposition}=chordEdits.get(chord[edit].id)??{symbol:chord.symbol,transposition:0};
    if(!local)return {...chord,symbol:transposeChord(symbol,shift-transposition,preferFlats)};
    const base=transposeChord(symbol,-transposition,String(sourceKey).includes('b'));
    return {...chord,symbol:transposeChord(changeChordRoot(base,local.root),shift,preferFlats)};
  });
  const selectedNotes=passage?sliceNotes(notes,passage.startBeat,passage.endBeat):notes;
  const selectedChords=passage?chords.filter(chord=>chord.beat>=passage.startBeat-EPS&&chord.beat<passage.endBeat-EPS):chords;
  if(passage&&(!selectedChords.length||selectedChords[0].beat>passage.startBeat+EPS)){
    const held=chords.findLast(chord=>chord.beat<passage.startBeat-EPS);
    if(held)selectedChords.unshift({...held,beat:passage.startBeat});
  }
  const hasHarmony=selectedChords.some(chord=>parseChord(chord.symbol));
  if(['accompaniment','combined'].includes(options.mode)&&!hasHarmony&&(!selectedChords.length||selectedChords.some(c=>parseHarmonyChord(c.symbol).status!=='none')))throw new Error('Voor akkoordbegeleiding zijn herkenbare bronakkoorden nodig.');
  if(['melody','combined'].includes(options.mode)&&!selectedNotes.length)throw new Error('Voor melodiebewerking zijn bronnoten nodig.');
  const harmonyMode=['accompaniment','combined'].includes(options.mode);
  if(harmonyMode){
    const unknown=new Set(selectedChords.filter(chord=>!parseChord(chord.symbol)&&!rhythmSymbol(chord.symbol)&&normalize(chord.symbol)!=='%').map(chord=>chord.symbol));
    if(unknown.size)warnings.push(`Geen greep berekend voor onbekende akkoordnamen: ${[...unknown].join(', ')}.`);
  }
  const melodic=options.mode==='melody'||options.mode==='combined';
  const settingsPreserve=source.instrument==='guitar'&&!shift&&(source.tuning??GUITAR_TUNINGS.standard).every((midi,i)=>midi===setup.open[i])&&setup.capo===(source.capo??0);
  const melodyNotes=options.mode==='melody'?highestMelody(selectedNotes):selectedNotes;
  const lead=options.mode==='accompaniment'?{notes:[],unplayable:0}:fingerTimeline(melodyNotes,setup,options,['original','combined'].includes(options.mode)&&settingsPreserve);
  if(lead.unplayable)warnings.push(`${lead.unplayable} bronnoten hebben geen speelbare tabpositie. De toonhoogten blijven in de partij.`);
  if(options.mode==='original'&&settingsPreserve&&lead.notes.some(note=>note.fret>setup.maxFret))warnings.push('De oorspronkelijke partij gebruikt frets boven de gekozen fretgrens. Deze bronposities zijn behouden.');
  const noteIdentity=note=>`${note.beat.toFixed(7)}:${note.duration.toFixed(7)}:${note.midi}`;
  const melodicIdentity=melodic?new Set(melodyNotes.map(noteIdentity)):null;
  if(melodic&&(selectedNotes.length!==melodyNotes.length||selectedNotes.some(note=>!melodicIdentity.has(noteIdentity(note))))){
    warnings.push('De melodiebewerking volgt bij meerstemmigheid de hoogste klinkende toon.');
  }
  if((options.chordRootOverrides||[]).length)warnings.push('De grondtoon van een of meer akkoorden is gewijzigd in deze bewerking.');
  const sourceMeasures=source.measures??score.measures??[];
  const measures=structuredClone(sourceMeasures);
  applyMeasureOverrides(measures,options.measureOverrides);
  const reviewedRouteChanged=Object.hasOwn(score,'performanceOrder')&&(options.measureOverrides||[]).some(({measure})=>
    JSON.stringify(measureNavigation(sourceMeasures[measure]))!==JSON.stringify(measureNavigation(measures[measure])));
  if(reviewedRouteChanged)warnings.push('De uitvoeringsroute wordt nu uit de gewijzigde herhalings- en navigatietekens afgeleid. Controleer de afspeelvolgorde.');
  if(shift)for(const measure of measures){
    if(measure.key)measure.key=transposeChord(measure.key,shift,preferFlats);
  }
  const context=walkdownContext(notes,setup,options,measures);
  const walkdowns=chordWalkdowns(chords,context);
  walkdowns.push(...observedWalkdowns(context.bass,walkdowns,context));
  const end=Math.max(0,...measures.map(bar=>startOf(bar)+(bar.length??bar.duration)),notes.reduce((n,note)=>Math.max(n,note.beat+note.duration),0),
    !measures.length&&chords.length?chords.at(-1).beat+1:0);
  if(passage&&passage.endBeat>end+EPS)throw new Error('Het einde van de passage valt buiten de partij.');
  const applicable=passage?walkdowns.filter(candidate=>candidate.from.beat>=passage.startBeat-EPS&&candidate.to.beat<passage.endBeat-EPS):walkdowns;
  let generated=[];
  if(harmonyMode)generated=buildHarmony(selectedChords,passage?.endBeat??end,setup,options,lead.notes,applicable,context.choices,warnings);
  else if(options.mode==='original'){
    const pending=new Set(selectedChords.filter(chord=>chord.strummingMaterialized===false));
    if(pending.size){
      const spans=selectedChords.flatMap((chord,i)=>pending.has(chord)?[{start:chord.beat,stop:chordStop(chord,selectedChords[i+1],end)}]:[]);
      lead.notes=withoutAuthoredRhythmAccompaniment(lead.notes,spans);
      generated=buildHarmony(selectedChords,end,setup,{...options,mode:'combined'},lead.notes,[],context.choices,warnings,pending);
    }
  }
  let arrangedNotes=[...lead.notes,...generated];
  for(const note of arrangedNotes){
    if(note.role!=='accompaniment')continue;
    const bar=measures.find(bar=>note.beat>=bar.start-EPS&&note.beat<bar.start+bar.length-EPS);
    if(bar?.referenceOnly)note.playbackMuted=true;
    const instruction=bar?.conditionalHarmonyInstruction;
    if(instruction?.omitOnFinalPass){
      const expected=transposeChord(instruction.symbol,shift,options.targetKey.includes('b'));
      if(note.chord===expected||sameHarmony(parseHarmonyChord(note.chord),parseHarmonyChord(expected)))note.omitOnFinalPass=true;
    }
  }
  if(passage){
    const outside=[...sliceNotes(notes,0,passage.startBeat),...sliceNotes(notes,passage.endBeat,Infinity)];
    const unaffected=fingerTimeline(outside,setup,options,settingsPreserve);
    arrangedNotes.push(...unaffected.notes);
    warnings.push('De speelwijze is toegepast op de gekozen passage. De overige bronnoten blijven behouden.');
    if(unaffected.unplayable)warnings.push(`${unaffected.unplayable} bronnoten buiten de passage hebben geen tabpositie.`);
  }
  if(generated.some(note=>pitchEdits.get(note[edit].id))){
    arrangedNotes=fingerTimeline(arrangedNotes.map(note=>note.role?replacePitch(note,pitchEdits.get(note[edit]?.id),setup):note),setup,options,true).notes;
  }
  connectTies(arrangedNotes,measures,{trim:options.mode!=='original'||arrangedNotes.some(note=>note[edit]?.before!==undefined)});
  for(const candidate of walkdowns)finalizeWalkdown(candidate,context.choices);
  const definition=instrumentDefinition(source,options);
  const part={...source,instrument:'guitar',program:definition.program,clef:definition.clef,clefLine:definition.clefLine,writtenOctaveShift:definition.writtenOctaveShift,tuning:setup.open,capo:setup.capo,key:options.targetKey,mode:sourceMode,
    ...(source.graceNotes?{graceNotes:transposeNotes(source.graceNotes,shift)}:{}),
    ...(source.measures?{measures}:{}),notes:applyExpressionOverrides(arrangedNotes.map(exposeEditId),options.expressionOverrides??[]).sort((a,b)=>a.beat-b.beat||a.midi-b.midi),chords:chords.map(exposeEditId)};
  const tempo=Number(options.tempo);
  if(!Number.isFinite(tempo)||tempo<=0||tempo>1000)throw new Error('Kies een geldig tempo.');
  const tempoFactor=tempo/(score.tempo||tempo);
  const tempoByBeat=new Map((score.tempoMap||[]).map(change=>[change.beat,{...change,bpm:change.bpm*tempoFactor,...(change.beforeBpm===undefined?{}:{beforeBpm:change.beforeBpm*tempoFactor})}]));
  if(!tempoByBeat.has(0))tempoByBeat.set(0,{beat:0,bpm:tempo});
  for(const change of options.tempoOverrides||[]){
    const bar=measures[change.measure-1];
    if(!bar||!Number.isFinite(change.bpm)||change.bpm<15||change.bpm>1000||change.transition!==undefined&&!['step','linear'].includes(change.transition)||change.beforeBpm!==undefined&&(!Number.isFinite(change.beforeBpm)||change.beforeBpm<15||change.beforeBpm>1000||change.transition!=='linear'))throw Error('Een bewerkt tempopunt is ongeldig.');
    tempoByBeat.set(bar.start,{beat:bar.start,bpm:change.bpm,...(change.transition?{transition:change.transition}:{}),...(change.beforeBpm===undefined?{}:{beforeBpm:change.beforeBpm})});
  }
  const tempoMap=[...tempoByBeat.values()].sort((a,b)=>a.beat-b.beat);
  const arranged={...score,key:options.targetKey,openingKeyUnknown:unknownSourceKey(score,source,options),mode:sourceMode,tempo:tempoMap[0]?.beat===0?tempoMap[0].bpm:tempo,tempoMap,measures,parts:[part],warnings};
  if(reviewedRouteChanged)delete arranged.performanceOrder;
  return {score:arranged,part,options,warnings,walkdowns,transposition:shift,[walkdownScan]:context};
}

function countedOverrides(entries,anchor,min,max,label){
  const overrides=new Map();
  for(const row of entries||[]){
    const index=expectInteger(row[anchor],min,max,label),count=expectInteger(row.count,1,32,'Aantal');
    if(overrides.has(index))throw new Error(`${label} heeft meerdere instellingen.`);
    overrides.set(index,count);
  }
  return overrides;
}

/** Reflow the existing authored bar indices, keeping manual breaks anchored. */
export function planLines(measures,{
  measuresPerLine=4,lineOverrides=[],lineBreaks=[],availableWidth=Infinity,
  explicitAvailableWidth=availableWidth,measureWidths=[],firstMeasureWidths=[],
}={}){
  expectInteger(measuresPerLine,1,32,'Maten per regel');
  const overrides=countedOverrides(lineOverrides,'startMeasure',0,measures.length-1,'Regelbeginmaat');
  const breaks = new Set();
  if (!Array.isArray(lineBreaks)) throw new Error('De regelafbrekingen zijn ongeldig.');
  for (const index of lineBreaks) {
    expectInteger(index,1,measures.length-1,'Nieuwe regel vanaf maat');
    if (breaks.has(index)) throw new Error('Een maat kan maar één regelafbreking krijgen.');
    breaks.add(index);
  }
  const startsNewRow = index => overrides.has(index) || breaks.has(index);
  const widths=measures.map((_,index)=>measureWidths[index]??1), lines=[], warnings=[];
  const starts=widths.map((width,index)=>firstMeasureWidths[index]??width);
  const invalid=width=>!Number.isFinite(width)||width<=0;
  if (!(availableWidth>0) || !(explicitAvailableWidth>=availableWidth) || widths.some(invalid) || starts.some(invalid)) {
    throw new Error('De maatbreedte moet positief zijn.');
  }
  for(let measure=0;measure<measures.length;){
    const start=measure,explicit=overrides.has(start),requested=overrides.get(start)??measuresPerLine;
    // An explicit count may use more of the page than the usual staff width.
    const limit = explicit ? explicitAvailableWidth : availableWidth;
    if(starts[start]>limit+EPS)throw new Error(`Maat ${measures[start].label??start+1} past niet op het gekozen papier.`);
    let width=starts[measure++];
    while(measure<measures.length&&measure-start<requested&&!startsNewRow(measure)&&width+widths[measure]<=limit+EPS){
      width+=widths[measure];measure++;
    }
    const count=measure-start;
    if(count<requested&&(explicit||measure<measures.length&&!startsNewRow(measure)))warnings.push(`Regel vanaf maat ${measures[start].label??start+1}: ${count} van ${requested} maten passen.`);
    lines.push({first:start,count,indices:Array.from({length:count},(_,i)=>start+i),width,requested,explicit});
  }
  return {lines,warnings};
}

/** Page overrides are one-based and never change order, meter or duration. */
export function planPages(lines,{rowsPerPage='auto',pageOverrides=[],availableHeight=Infinity,rowHeights=[],openingRowHeights=[],firstPageHeight=availableHeight,gap=0}={}){
  if(rowsPerPage!=='auto')expectInteger(rowsPerPage,1,32,'Regels per pagina');
  if(!(availableHeight>0)||!(firstPageHeight>0)||!Number.isFinite(gap)||gap<0)throw new Error('De paginahoogte en regelafstand zijn ongeldig.');
  const overrides=countedOverrides(pageOverrides,'page',1,2000,'Pagina'), pages=[], warnings=[];
  const heights=lines.map((_,index)=>rowHeights[index]??1);
  const openingHeights=heights.map((height,index)=>openingRowHeights[index]??height);
  if([heights,openingHeights].some(list=>list.some(height=>!Number.isFinite(height)||height<=0)))throw new Error('De regelhoogte moet positief zijn.');
  for(let row=0;row<lines.length;){
    const number=pages.length+1,start=row,available=number===1?firstPageHeight:availableHeight;
    const requested=overrides.get(number)??(rowsPerPage==='auto'?Infinity:rowsPerPage);
    let used=0;
    while(row<lines.length&&row-start<requested){
      const combined=used+(row===start?openingHeights[row]:heights[row]+gap);
      if(combined>available+EPS)break;
      used=combined;row++;
    }
    if(row===start){
      if(number===1&&openingHeights[row]<=availableHeight){
        pages.push({number,firstRow:start,lines:[],count:0,used:0,requested:Number.isFinite(requested)?requested:null});
        continue;
      }
      throw new Error(`De muziekregel vanaf maat ${(lines[row].first??0)+1} past niet op dit papier.`);
    }
    const count=row-start;
    if(row<lines.length&&count<requested&&Number.isFinite(requested))warnings.push(`Pagina ${number}: ${count} van ${requested} regels passen.`);
    pages.push({number,firstRow:start,lines:lines.slice(start,row),count,used,requested:Number.isFinite(requested)?requested:null});
  }
  return {pages,warnings};
}

/** Stable reset writes only the selected exception, preserving other anchors. */
export function setLayoutOverride(overrides,anchor,index,count){
  if(!['startMeasure','page'].includes(anchor))throw new Error('Kies een maat- of pagina-instelling.');
  expectInteger(index,anchor==='page'?1:0,2000,'Positie');
  if(count!=null)expectInteger(count,1,32,'Aantal');
  return [...(overrides||[]).filter(row=>row[anchor]!==index),...(count==null?[]:[{[anchor]:index,count}])].sort((a,b)=>a[anchor]-b[anchor]);
}

/** Build a small playable/listenable fragment without applying it to the score. */
export function previewWalkdown(candidate,{variant,texture='notes',tempo=90,notes=[]}={}){
  const selected=candidate?.variants?.find(row=>row.id===variant);
  const path=selected?.path??candidate?.observed;
  if(!path?.length)throw new Error('Kies een beschikbare basovergang.');
  if(!['notes','chords','combined'].includes(texture))throw new Error('Kies noten, akkoorden of beide.');
  if(texture!=='notes'&&(!parseChord(candidate.from?.symbol)||!parseChord(candidate.to?.symbol)))throw new Error('Bij deze bronnoten staan geen akkoordnamen. Kies ‘Noten’ om de overgang te horen.');
  const points=texture==='chords'?[path[0],path.at(-1)]:path;
  const start=points[0].beat;
  const keepRhythm=!selected&&texture==='notes';
  const {tuning,maxFret=24,open=[...tuning].reverse(),capo=0,neckPosition='auto',family='auto',inversions=false,harmonyOverrides=[]}=
    candidate.previewSetup??{tuning:[...GUITAR_TUNINGS.standard].reverse()};
  const playedById=new Map(keepRhythm?notes.filter(note=>note.editId).map(note=>[note.editId,note]):[]);
  const excerpt=points.flatMap((point,index)=>{
    const gap=(points[index+1]?.beat??point.beat+1)-point.beat;
    const duration=keepRhythm?point.duration??gap:gap;
    const endpoint=index===0?candidate.from:index===points.length-1?candidate.to:null;
    if(texture==='notes'||!endpoint){
      const played=playedById.get(point.editId);
      const position=played?.midi===point.midi&&Number.isInteger(played.fret)?{string:played.string,fret:played.fret}:{};
      return [{...point,...position,beat:point.beat-start,duration}];
    }
    const current=notes.filter(note=>near(note.beat,point.beat)&&note.role==='accompaniment'&&note.chord===endpoint.symbol);
    const anchor=current.some(note=>note.midi===point.midi&&note.string===point.string)&&current.every(note=>note.midi>=point.midi);
    let grip=current;
    if(!anchor||new Set(grip.map(note=>mod(note.midi))).size<2){
      const local=effectiveChordPreferences({family,inversions,neckPosition,harmonyOverrides},point);
      const proposed=voiceChord(endpoint.symbol,tuning,{...local,maxFret,forceBass:point.midi,forceBassString:point.string});
      if(!proposed)throw new Error(`Voor ${endpoint.symbol} is met deze basnoot en greepvoorkeur geen speelbare voorbeeldgreep gevonden.`);
      grip=proposed.map(({midi,str,fret})=>({midi,string:str,fret,role:'accompaniment',chord:endpoint.symbol}));
    }
    return grip.map(note=>({...note,beat:point.beat-start,duration}));
  });
  const length=Math.max(...excerpt.map(note=>note.beat+note.duration));
  const measures=[{start:0,length,numerator:4,denominator:4,label:'1'}];
  const fingered=fingerTimeline(excerpt,{sounding:tuning,maxFret},{neckPosition},true);
  connectTies(fingered.notes,measures);
  return {title:'Basovergang',tempo,tempoMap:[],measures,parts:[{id:'preview',name:'Gitaar',instrument:'guitar',tuning:[...open],capo,notes:fingered.notes,chords:[]}]};
}
