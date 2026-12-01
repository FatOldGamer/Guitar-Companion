import {analyseHarmonyNotes,mod12,parseHarmonyChord,parseSpelledPitch,pitchClassName} from './harmony-theory.mjs';
import {validateManualHarmonyVoicing} from './harmony-voicings.mjs';

const standardTuning=[40,45,50,55,59,64];
const element=(value,index)=>Array.isArray(value)?value[index]:value;

function stringPitch({string,fret,open,capo,maxFret,definition,preferFlats}){
  if(fret===null||typeof fret==='string'&&/^[x×]$/i.test(fret.trim()))return {string,fret:null,status:'muted'};
  const value=typeof fret==='string'&&/^\d+$/.test(fret.trim())?Number(fret):fret;
  if(!Number.isInteger(value)||value<0||!Number.isInteger(open)||!Number.isInteger(capo)||capo<0||!Number.isInteger(maxFret)||capo+value>maxFret){
    return {string,fret:value,status:'invalid'};
  }
  const physicalFret=capo+value,midi=open+physicalFret,pitchClass=mod12(midi);
  if(midi<0||midi>127)return {string,fret:value,status:'invalid'};
  const degree=definition.degrees.find(tone=>tone.pitchClass===pitchClass)??null;
  const name=degree?.name??(definition.bass===pitchClass?definition.bassName:null)??pitchClassName(midi,{preferFlats});
  const octave=(midi-parseSpelledPitch(`${name}0`).midi)/12,pitch=name+octave;
  return {string,str:string,fret:value,status:value===0?'open':'fretted',physicalFret,midi,pitchClass,name,pitch,pitchName:pitch,octave,degree,degreeLabel:degree?.label??null};
}

function inversionOf(definition,bass){
  const order=definition.root===bass.pitchClass?0:definition.degrees.findIndex(tone=>tone.pitchClass===bass.pitchClass);
  const degree=definition.degrees.find(tone=>tone.pitchClass===bass.pitchClass);
  const bassName=(definition.bass===bass.pitchClass?definition.bassName:null)??degree?.name??bass.name;
  const base=definition.bassName?definition.symbol.slice(0,definition.symbol.lastIndexOf('/')).trim():definition.symbol;
  const symbol=definition.bass===bass.pitchClass?definition.symbol:order===0?base:`${base}/${bassName}`;
  return {symbol,label:order===0?'Grondligging':order>0?`${order}e omkering`:'Vaste bas',order:order<0?null:order,bassName,bassDegree:degree?.label??null};
}

function exactInterpretations(notes,bass,inversion,{symbol,key,keyMode}){
  if(!bass)return [];
  const {candidates}=analyseHarmonyNotes(notes,{symbol,key,keyMode,limit:48});
  const exact=new Map();
  for(const candidate of candidates){
    if(candidate.match!=='exact')continue;
    const reading=inversionOf(parseHarmonyChord(candidate.symbol),bass);
    if(!exact.has(reading.symbol))exact.set(reading.symbol,{symbol:reading.symbol,label:`${reading.symbol} · ${reading.label}`,inversion:reading,rootName:candidate.rootName,match:'exact',isTarget:reading.symbol===inversion?.symbol});
  }
  return [...exact.values()];
}

/** Inspect the chosen physical frets without changing the written chord. */
export function inspectCustomGrip(frets,{symbol='',tuning=standardTuning,capo=0,maxFret=24,bassMode='any',bassStrings,family='auto',strictTones=false,key='',keyMode='major'}={}){
  const definition=parseHarmonyChord(symbol),preferFlats=!/[#♯]/.test(key||definition.rootName||'');
  const strings=Array.from({length:6},(_,index)=>stringPitch({string:6-index,fret:frets?.[index],open:tuning?.[index],capo:element(capo,index),maxFret,definition,preferFlats}));
  const normalized=strings.map(row=>row.fret),notes=strings.filter(row=>Number.isInteger(row.midi));
  const bass=notes.reduce((lowest,note)=>!lowest||note.midi<lowest.midi?note:lowest,null);
  const present=new Set(notes.map(note=>note.pitchClass));
  const validation=Array.isArray(frets)&&frets.length===6&&!strings.some(row=>row.status==='invalid')
    ?validateManualHarmonyVoicing(normalized,{symbol,tuning,capo,maxFret,bassMode,bassStrings,family,strictTones})
    :{candidate:null,error:'Gebruik per snaar een geldige fret of ×.',coverage:{complete:false}};
  const plainTriad=definition.degrees.length===3&&definition.degrees.every(tone=>tone.degree<=5);
  const identityRequired=plainTriad?definition.pitchClasses:definition.requiredPitchClasses;
  const required=validation.coverage?.fullRequiredPitchClasses??(strictTones?definition.pitchClasses:identityRequired);
  const degrees=definition.degrees.map(tone=>({...tone,required:required.includes(tone.pitchClass),present:present.has(tone.pitchClass)}));
  const bassPitch=definition.bass??(bassMode==='root'?definition.root:null);
  const bassKind=definition.bass!==null?'slash':bassPitch!==null?'root':'free';
  const bassMatches=bassPitch===null?null:bass?.pitchClass===bassPitch;
  const extraNotes=definition.status==='known'?notes.filter(note=>!definition.pitchClasses.includes(note.pitchClass)&&definition.bass!==note.pitchClass):[];
  const missingRequired=degrees.filter(tone=>tone.required&&!tone.present),missingOptional=degrees.filter(tone=>!tone.required&&!tone.present);
  const target={
    symbol:definition.symbol,status:definition.status,root:definition.root,rootName:definition.rootName,quality:definition.quality,
    degrees,missingRequired,missingOptional,extraNotes,
    bass:{kind:bassKind,name:definition.bassName??(bassKind==='root'?definition.rootName:null),pitchClass:bassPitch,required:bassPitch!==null,matches:bassMatches,strings:bassStrings??null,
      matchesStrings:Array.isArray(bassStrings)?notes.some(note=>note.midi===bass?.midi&&bassStrings.includes(note.string)):null},
  };
  const inversion=definition.status==='known'&&bass&&identityRequired.every(pc=>present.has(pc))&&!extraNotes.length?inversionOf(definition,bass):null;
  const interpretations=exactInterpretations(notes,bass,inversion,{symbol,key,keyMode});
  return {frets:normalized,strings,notes,bass,target,inversion,interpretations,validation};
}
