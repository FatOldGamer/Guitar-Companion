// Source notation is provenance. All musical pitches, chord roots and keys in
// the score remain concert pitches; GM programs never infer a transposition.
import {notationTranspositionForInterval} from './written-part.mjs';
const integer=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const atSource=row=>object(row)&&integer(row.measure,0,1499)&&Number.isFinite(row.beat)&&row.beat>=0&&row.beat<=256&&
  (!Object.hasOwn(row,'staff')||integer(row.staff,1,128));
export function validSourceNotation(value){
 return object(value)&&value.version===1&&['concert','source-octave','written-preset'].includes(value.display)&&Object.keys(value).every(key=>['version','display','transpositions','clefOctaves'].includes(key))&&
  Array.isArray(value.transpositions)&&value.transpositions.length<=5000&&value.transpositions.every(row=>atSource(row)&&Object.keys(row).every(key=>['measure','beat','staff','diatonic','chromatic','octaveChange'].includes(key))&&integer(row.chromatic,-48,48)&&integer(row.octaveChange,-4,4)&&Math.abs(row.chromatic+12*row.octaveChange)<=48&&(!Object.hasOwn(row,'diatonic')||integer(row.diatonic,-35,35)))&&
  Array.isArray(value.clefOctaves)&&value.clefOctaves.length<=5000&&value.clefOctaves.every(row=>atSource(row)&&Object.keys(row).every(key=>['measure','beat','staff','octaveChange'].includes(key))&&integer(row.octaveChange,-4,4));
}
export function sourceWrittenPreset(metadata){
 const rows=metadata?.transpositions,first=rows?.[0];
 if(!first||first.measure!==0||first.beat!==0||metadata.clefOctaves.length)return null;
 const preset=declaredWrittenPreset(first);
 return preset&&rows.every(row=>declaredWrittenPreset(row)===preset)?preset:null;
}
export function declaredWrittenPreset(row){
 if(!row||row.staff||!Number.isInteger(row.diatonic))return null;
 return notationTranspositionForInterval(row.diatonic+7*row.octaveChange,row.chromatic+12*row.octaveChange);
}
export function retainSourceNotation(part,metadata,warnings=[],{allowWrittenPreset=false}={}){
 if(!validSourceNotation(metadata))throw Error('De brongegevens van de instrumentnotatie zijn ongeldig.');
 const source=structuredClone(metadata),rows=source.transpositions,first=rows[0],amount=first?first.chromatic+12*first.octaveChange:0;
 const pureOctave=first&&first.measure===0&&first.beat===0&&!first.staff&&amount%12===0&&Math.abs(amount)<=24&&
  rows.every(row=>!row.staff&&row.chromatic===0&&(row.diatonic??0)===0&&row.chromatic+12*row.octaveChange===amount)&&!source.clefOctaves.some(row=>row.octaveChange!==0)&&
  part.notes.every(note=>note.midi-amount>=0&&note.midi-amount<=127&&(!note.expression?.grace||note.expression.grace.midi-amount>=0&&note.expression.grace.midi-amount<=127));
 const preset=allowWrittenPreset&&part.composed&&!part.percussion&&['G','treble'].includes(part.clef)&&(part.clefLine??2)===2&&part.notes.every(note=>(note.staff??1)===1&&!note.unpitched)?sourceWrittenPreset(source):null;
 source.display=preset?'written-preset':pureOctave?'source-octave':'concert';part.sourceNotation=source;
 part.writtenOctaveShift=pureOctave?-amount:0;
 if(preset)part.notationTransposition=preset;
 if(source.display==='concert'&&(rows.some(row=>row.chromatic+12*row.octaveChange!==0)||source.clefOctaves.some(row=>row.octaveChange!==0))){
  const message='De bron bevat een instrumenttranspositie of octaafaanduiding. Dit blad gebruikt concertnotatie met klinkende tonen; de oorspronkelijke notatiegegevens blijven bewaard.';
  if(typeof warnings.add==='function')warnings.add(message);else if(!warnings.includes(message))warnings.push(message);
 }
 return part;
}
