import {parseSpelledPitch,transposeSpelledPitch,pitchClassName} from './harmony-theory.mjs';
import {sourceSpelling} from './pitch-spelling.mjs';

const intervals=Object.freeze({
  'b-flat':Object.freeze({name:'Bes',diatonic:-1,semitones:-2}),
  'e-flat':Object.freeze({name:'Es',diatonic:-5,semitones:-9}),
  'b-flat-low':Object.freeze({name:'Bes · laag',diatonic:-8,semitones:-14}),
  'e-flat-low':Object.freeze({name:'Es · laag',diatonic:-12,semitones:-21}),
  'e-flat-high':Object.freeze({name:'Es · hoog',diatonic:2,semitones:3}),
  a:Object.freeze({name:'A',diatonic:-2,semitones:-3}),
  f:Object.freeze({name:'F',diatonic:-4,semitones:-7}),
  g:Object.freeze({name:'G',diatonic:-3,semitones:-5}),
});

export const isWrittenTransposition=value=>Object.hasOwn(intervals,value);
export const writtenInterval=value=>isWrittenTransposition(value)?intervals[value]:null;
export const notationTranspositionForInterval=(diatonic,semitones)=>Object.entries(intervals)
  .find(([,interval])=>interval.diatonic===diatonic&&interval.semitones===semitones)?.[0]??null;

function invert(interval){
  return {diatonic:-interval.diatonic,semitones:-interval.semitones};
}

function displayIdentity(target,source){
  for(const name of ['editId','pitchEditIds']){
    const descriptor=Object.getOwnPropertyDescriptor(source,name);
    if(descriptor)Object.defineProperty(target,name,descriptor);
  }
  return target;
}

function moveNote(note,interval){
  const midi=note.midi+interval.semitones;
  if(midi<0||midi>127)throw Error('Een getransponeerde noot valt buiten het ondersteunde toonbereik.');
  const before=sourceSpelling(note),input=before?{
    letter:before.step,alter:before.alter,octave:before.octave,
  }:pitchClassName(note.midi)+String(Math.floor(note.midi/12)-1);
  const pitch=transposeSpelledPitch(input,interval);
  const result=displayIdentity({...note,midi},note);
  delete result.spelling;
  delete result.accidental;
  if(Math.abs(pitch.alter)<=2){
    result.spelling={step:pitch.letter,octave:pitch.octave,alter:pitch.alter};
    if(note.accidental)result.accidental=['flat-flat','flat','natural','sharp','double-sharp'][pitch.alter+2];
  }
  if(note.expression?.grace){
    const graceMidi=note.expression.grace.midi+interval.semitones;
    if(graceMidi<0||graceMidi>127)throw Error('Een getransponeerde voorslag valt buiten het ondersteunde toonbereik.');
    result.expression={...note.expression,grace:{...note.expression.grace,midi:graceMidi}};
  }
  return result;
}

function moveKey(key,interval){
  if(!key)return key;
  const minor=key.endsWith('m');
  return transposeSpelledPitch(minor?key.slice(0,-1):key,interval).name+(minor?'m':'');
}

export function writtenKeyName(key,notationTransposition){
  const interval=writtenInterval(notationTransposition);
  return interval?moveKey(key,invert(interval)):key;
}

function moveSymbol(symbol,interval){
  if(!/^[A-G]/.test(symbol)||symbol==='N.C.')return symbol;
  return symbol.replaceAll('♭','b').replaceAll('♯','#').replace(/^([A-G][#b]{0,2})/,name=>moveKey(name,interval))
    .replace(/\/([A-G][#b]{0,2})$/,(_whole,bass)=>'/'+moveKey(bass,interval));
}

function moveMeasures(measures,interval){
  return measures.map(bar=>bar.key?{...bar,key:moveKey(bar.key,interval)}:bar);
}

/** Values typed in a transposing part's written notation become canonical sounding values. */
export function writtenToSounding(material,notationTransposition){
  const interval=writtenInterval(notationTransposition);
  if(!interval)return material;
  return {...material,key:moveKey(material.key,interval),measures:moveMeasures(material.measures,interval),
    notes:material.notes.map(note=>moveNote(note,interval)),
    chords:material.chords.map(chord=>({...chord,symbol:moveSymbol(chord.symbol,interval)}))};
}

/** Build a display/export copy. The workspace, MIDI and playback use the original concert score. */
export function scoreInWrittenPitch(score){
  const part=score?.parts?.[0],written=writtenInterval(part?.notationTransposition);
  if(!written)return score;
  const interval=invert(written),measures=moveMeasures(score.measures,interval);
  const notes=part.notes.map(note=>moveNote(note,interval));
  const chords=part.chords.map(chord=>displayIdentity({...chord,symbol:moveSymbol(chord.symbol,interval)},chord));
  return {...score,key:moveKey(score.key,interval),measures,parts:[{
    ...part,key:moveKey(part.key,interval),notes,chords,...(part.measures?{measures:part.measures===score.measures?measures:moveMeasures(part.measures,interval)}:{}),
  },...score.parts.slice(1)]};
}

/** Map the note under a line of the written staff to the pitch used by keyboard entry. */
export function writtenEntryReference(step,octave,notationTransposition){
  const written=writtenInterval(notationTransposition);
  if(!written)return {step,octave};
  const pitch=transposeSpelledPitch(parseSpelledPitch(step+octave).text,written);
  return {step:pitch.letter,octave:pitch.octave};
}
