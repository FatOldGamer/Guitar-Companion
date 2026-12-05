import {verifyScore} from './project.mjs';
import {sourceSpelling} from './pitch-spelling.mjs';
import {builderFromScore,applyCompositionEdit} from './composition-model.mjs';
import {chordDuration} from './chord-builder-model.mjs';
import {scoreTempoPoints,tempoAt} from './tempo-model.mjs';
import {transposeExpressionPitches} from './note-expression.mjs';
import {instrumentDefinition} from './instruments.mjs';
import {percussionEntryDisplay} from './note-entry-pitches.mjs';
import {editStaffClef} from './staff-clefs.mjs';
import {keySignatureFifths,rockExplicitKey} from './score-tonality.mjs';
import {stepNoteEntryPitch} from './note-entry.mjs';
import {writtenKeyName} from './written-part.mjs';
import {clearSpans,clearMeasureEvents} from './composition-clear.mjs';
import { editCompositionRests, restOperationTypes } from './composition-rests.mjs';

const EPS=1e-7,clone=value=>structuredClone(value);
const natural={C:0,D:2,E:4,F:5,G:7,A:9,B:11},letters=Object.keys(natural);
const mod=(number,base)=>((number%base)+base)%base;
const near=(left,right)=>Math.abs(left-right)<EPS;
const finite=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;
const lane=note=>`${note.staff??1}:${note.voice??'1'}`;
const endOf=note=>note.beat+note.duration;
const ordered=rows=>[...rows].sort((a,b)=>a.note.beat-b.note.beat||a.note.midi-b.note.midi||a.order-b.order);
const labels={transpose:'Transponeren',diatonic:'Diatonisch verplaatsen',enharmonic:'Enharmonisch herschrijven','pitch-mirror':'Melodie spiegelen','reverse-pitches':'Toonvolgorde omkeren',retrograde:'Passage achterstevoren',
  'set-duration':'Nootwaarde wijzigen','scale-duration':'Nootwaarden schalen',dot:'Punt toevoegen',undot:'Punt verwijderen',shift:'Noten verschuiven',quantize:'Ritme uitlijnen',split:'Noten splitsen',join:'Noten samenvoegen',tie:'Overbinden',untie:'Overbinding verwijderen',slur:'Fraseboog toevoegen',unslur:'Fraseboog verwijderen',beam:'Waardestrepen verbinden',unbeam:'Waardestrepen losmaken','reset-beams':'Waardestrepen automatisch',stem:'Stokrichting wijzigen',voice:'Stem wijzigen',tuplet:'Antimetrische figuur maken','remove-tuplet':'Antimetrische figuur opheffen','delete-notes':'Noten in rusten veranderen','clear-range':'Passage in rusten veranderen','insert-note':'Noot invoegen','duplicate-notes':'Noten kopiëren','add-interval':'Interval toevoegen'};
labels['set-note-pitch']='Noot en snaarpositie wijzigen';
labels['set-staff-clef']='Sleutel plaatsen';
labels['paste-notes']='Noten plakken';
labels['clear-measures']='Maatinhoud gewist';
export const COMPOSITION_OPERATION_TYPES=Object.freeze(Object.keys(labels));
export const TONAL_COMPOSITION_OPERATIONS=Object.freeze(['transpose','diatonic','enharmonic','pitch-mirror','reverse-pitches','add-interval']);

function context(score,partId,selection={},{copy=true,validate=true}={}){
  if(validate)verifyScore(score);
  const part=score.parts.find(row=>row.id===partId);
  if(!part)throw Error('Kies een bestaande partij.');
  const grid=part.measures??score.measures,end=grid.at(-1).start+grid.at(-1).length;
  const indices=new Set();
  for(const index of selection.noteIndices??[]){if(!Number.isInteger(index)||!part.notes[index])throw Error('Een geselecteerde noot bestaat niet meer.');indices.add(index);}
  const ids=new Map();
  if(selection.noteIds?.length)part.notes.forEach((note,index)=>{for(const id of[note.editId,note.id,...(note.pitchEditIds??[])])if(id!==undefined){if(!ids.has(id))ids.set(id,[]);ids.get(id).push(index);}});
  for(const id of selection.noteIds??[]){
    const direct=ids.get(id)??[];
    if(direct.length){for(const index of direct)indices.add(index);continue;}
    const match=/^source:(\d+)$/.exec(String(id));
    if(!match||!part.notes[Number(match[1])])throw Error('Een geselecteerde noot bestaat niet meer.');
    indices.add(Number(match[1]));
  }
  const measureIndices=[...new Set(selection.measureIndices??[])].sort((a,b)=>a-b);
  if(measureIndices.some(index=>!Number.isInteger(index)||!grid[index]))throw Error('Kies bestaande maten.');
  if(!indices.size&&measureIndices.length)for(const [index,note] of part.notes.entries())if(measureIndices.some(i=>note.beat>=grid[i].start-EPS&&note.beat<grid[i].start+grid[i].length-EPS))indices.add(index);
  const rows=part.notes.map((note,index)=>({note:copy?clone(note):note,origins:[index],selected:indices.has(index),order:index}));
  return {part,grid,end,rows,measureIndices};
}

function sequence(rows,{samePitch=false,sameDuration=false,contiguous=false}={}){
  const chosen=ordered(rows.filter(row=>row.selected));
  if(chosen.length<2)throw Error('Selecteer minstens twee noten.');
  if(new Set(chosen.map(row=>lane(row.note))).size!==1)throw Error('Kies noten uit dezelfde stem en notenbalk.');
  if(samePitch&&chosen.some(row=>row.note.midi!==chosen[0].note.midi))throw Error('Overbindingen verbinden opeenvolgende noten van dezelfde toonhoogte.');
  if(sameDuration&&chosen.some(row=>!near(row.note.duration,chosen[0].note.duration)))throw Error('Kies gelijke nootwaarden.');
  if(contiguous&&chosen.some((row,index)=>index&& !near(endOf(chosen[index-1].note),row.note.beat)))throw Error('Kies aansluitende noten zonder rust of overlap.');
  return chosen;
}
function attacks(rows,{contiguous=false,sameDuration=false}={}){
  const notes=sequence(rows),groups=[];
  for(const row of notes){const previous=groups.at(-1);if(previous&&near(previous[0].note.beat,row.note.beat))previous.push(row);else groups.push([row]);}
  if(groups.length<2)throw Error('Kies minstens twee opeenvolgende aanslagen.');
  if(groups.some(group=>group.some(row=>!near(row.note.duration,group[0].note.duration))))throw Error('Kies akkoordtonen met dezelfde geschreven duur.');
  if(contiguous&&groups.some((group,index)=>index&&!near(endOf(groups[index-1][0].note),group[0].note.beat)))throw Error('Kies aansluitende aanslagen zonder rust of overlap.');
  if(sameDuration&&groups.some(group=>!near(group[0].note.duration,groups[0][0].note.duration)))throw Error('Kies gelijke nootwaarden.');
  return groups;
}
function tiePairs(rows){
  const groups=attacks(rows,{contiguous:true}),pairs=[];
  for(let index=1;index<groups.length;index++)for(const previous of groups[index-1]){const next=groups[index].find(row=>row.note.midi===previous.note.midi);if(next)pairs.push([previous,next]);}
  if(!pairs.length)throw Error('Overbindingen verbinden opeenvolgende noten van dezelfde toonhoogte.');return pairs;
}

/** Cheap selection check used to disable impossible commands before a dialog. */
export function compositionOperationAvailability(score,partId,selection,operation,{knownBounds=true}={}){
  try{
    if(!COMPOSITION_OPERATION_TYPES.includes(operation?.type))throw Error('Deze compositiebewerking wordt niet ondersteund.');
    if(operation.type==='set-staff-clef'){
      editStaffClef(score,partId,operation);
      return {enabled:true,reason:''};
    }
    const ctx=context(score,partId,selection,{copy:false,validate:false}),chosen=ordered(ctx.rows.filter(row=>row.selected));
    if(TONAL_COMPOSITION_OPERATIONS.includes(operation.type)&&(instrumentDefinition(ctx.part).percussion||chosen.some(row=>row.note.unpitched)))throw Error('Slagwerknoten zijn klanken, geen toonhoogten. Kies expliciet een slagwerkstem om de klank te wijzigen.');
    if(operation.type==='clear-measures'){
      if(!ctx.measureIndices.length)throw Error('Selecteer hele maten om de inhoud te wissen.');
    }else if(['insert-note','clear-range','paste-notes'].includes(operation.type)){
      if(!ctx.measureIndices.length&&!chosen.length&&!Number.isFinite(operation.beat??operation.startBeat))throw Error('Selecteer een maat of een bestaande noot.');
    }else if(!chosen.length)throw Error('Selecteer eerst noten.');
    if(operation.type==='tie')tiePairs(ctx.rows);
    if(operation.type==='join')joinCandidates(ctx.rows);
    if(operation.type==='slur')slurCandidates(ctx.rows);
    if(operation.type==='beam')beamCandidates(ctx.rows,ctx.grid);
    const takingTuplet=['tuplet','remove-tuplet'].includes(operation.type);
    const tuplet=takingTuplet?tupletCandidates(ctx.rows,ctx.grid,operation,operation.type==='remove-tuplet'):null;
    checkKnownNoteChanges(score,ctx,chosen,operation,tuplet,knownBounds);
    return {enabled:true,reason:''};
  }catch(error){return {enabled:false,reason:error.message};}
}

const fixedPitchChanges=new Set(['transpose','pitch-mirror','add-interval']);
const fixedTimeChanges=new Set(['shift','quantize','duplicate-notes']);
function checkKnownNoteChanges(score,ctx,chosen,operation,tuplet,knownBounds){
  const type=operation.type;
  // These fixed commands know their result before the user presses the button.
  if(type==='diatonic')diatonicSelection(chosen,operation,ctx,score,{preview:true});
  else if(fixedPitchChanges.has(type)){
    const axis=operation.axis??chosen[0].note.midi;
    for(const {note} of chosen){
      const midi=type==='pitch-mirror'?axis*2-note.midi:note.midi+operation.semitones;
      pitch({...note},midi);
    }
  }
  if(!tuplet&&!fixedTimeChanges.has(type)&&!durationOperations.has(type))return;
  const first=chosen[0]?.note.beat;
  let delta;
  if(type==='duplicate-notes')delta=operation.offset??chosen.reduce((end,row)=>Math.max(end,endOf(row.note)),first)-first;
  else if(type==='shift')delta=operation.beats;
  if(type==='quantize'&&!finite(operation.grid,1/128,16))return;
  const factor=tuplet?(type==='tuplet'?tuplet.normal/tuplet.actual:tuplet.actual/tuplet.normal):1;
  for(const {note} of chosen){
    const duration=durationOperations.has(type)?plannedDuration(note,operation):note.duration*factor;
    const beat=delta!==undefined?note.beat+delta:tuplet?first+(note.beat-first)*factor:type==='quantize'?quantizedBeat(note,ctx.grid,operation):note.beat;
    if(!knownBounds||near(beat,note.beat)&&near(duration,note.duration))continue;
    if(beat<-EPS||beat+duration>ctx.end+EPS)throw Error('De bewerking valt buiten de bestaande maatindeling. Voeg eerst een maat toe of kies een kortere duur.');
  }
}

function sanitizePitch(note){for(const field of ['string','fret','unplayable','spelling','accidental'])delete note[field];if(note.technique==='harmonic')delete note.technique;}
function sanitizeRhythm(note){delete note.beams;delete note.tuplet;delete note.writtenDuration;if(note.expression)delete note.expression.duration;}
function retainAttackExpression(note,original,originalAttack){
  if(!note.expression)return;
  if(!originalAttack){delete note.expression.grace;delete note.expression.hairpin;}
  else if(note.expression.hairpin&&note.expression.hairpin.beats===undefined&&!near(note.duration,original.duration)){
    if(original.duration>256)throw Error('Deze dynamiekboog is te lang om exact te bewaren. Geef eerst een ondersteunde booglengte op.');
    note.expression.hairpin.beats=original.duration;
  }
  if(!Object.keys(note.expression).length)delete note.expression;
}
function changeDuration(note,duration){if(!finite(duration,1/1024,5000))throw Error('Kies een geldige positieve nootwaarde.');note.duration=duration;sanitizeRhythm(note);}
function rhythmShape(note){
  const scale=note.tuplet?note.tuplet.normal/note.tuplet.actual:1;
  for(let power=-4;power<=10;power++){const base=2**-power;for(let dots=0;dots<=3;dots++)if(near(note.duration,base*(2-2**-dots)*scale))return {base,dots,scale};}
  throw Error('Deze duur heeft geen gewone of gepunteerde nootwaarde.');
}
const durationOperations=new Set(['set-duration','scale-duration','dot','undot']);
function plannedDuration(note,operation){
  const {type}=operation;
  if(type==='set-duration')return operation.duration;
  if(type==='scale-duration')return note.duration*operation.factor;
  const shape=rhythmShape(note),dots=type==='dot'?shape.dots+1:Math.max(0,shape.dots-1);
  if(dots>3)throw Error('Gebruik maximaal drie augmentatiestippen.');
  return shape.base*(2-2**-dots)*shape.scale;
}
function quantizedBeat(note,grid,operation){
  const round=operation.mode==='floor'?Math.floor:operation.mode==='ceil'?Math.ceil:Math.round;
  const bar=grid[measureAt(grid,note.beat)],offset=note.beat-bar.start;
  return bar.start+round(offset/operation.grid)*operation.grid;
}
function pitch(note,midi){if(!Number.isInteger(midi)||!finite(midi,0,127))throw Error('De bewerking valt buiten het ondersteunde toonbereik.');if(midi!==note.midi){const expression=transposeExpressionPitches(note.expression,midi-note.midi);sanitizePitch(note);note.midi=midi;if(expression!==undefined)note.expression=expression;}}
function entryProperties(note,operation,part){
  if(instrumentDefinition(part).percussion&&operation.midi!==undefined){
    // An explicit user choice resolves an unknown imported drum key. GM keys
    // identify instruments; retaining the old displayed pitch would contradict it.
    sanitizePitch(note);delete note.percussionKeyUnknown;delete note.displayHead;
    Object.assign(note,{unpitched:true},percussionEntryDisplay(note.midi));
  }
  if(operation.spelling!==undefined){
    if(!sourceSpelling({midi:note.midi,spelling:operation.spelling}))throw Error('De geschreven toon komt niet overeen met de klinkende noot.');
    note.spelling=clone(operation.spelling);delete note.accidental;
  }
  if(operation.string!==undefined||operation.fret!==undefined){
    const definition=instrumentDefinition(part),{string,fret}=operation,capo=part.capo??0;
    if(!definition.tabCapable||!Number.isInteger(string)||string<1||string>definition.stringCount||!Number.isInteger(fret)||!finite(fret,0,36)||definition.tuning[definition.stringCount-string]+capo+fret!==note.midi)throw Error('De snaar en fret komen niet overeen met de stemming, capo en klinkende noot.');
    note.string=string;note.fret=fret;
  }
  if(operation.unpitched===true){
    note.unpitched=true;
    if(operation.displayStep!==undefined){if(!letters.includes(operation.displayStep))throw Error('Kies een geldige slagwerkpositie.');note.displayStep=operation.displayStep;}
    if(operation.displayOctave!==undefined){if(!Number.isInteger(operation.displayOctave)||!finite(operation.displayOctave,-1,9))throw Error('Kies een geldige slagwerkpositie.');note.displayOctave=operation.displayOctave;}
    if(operation.displayHead!==undefined){if(!['x','normal'].includes(operation.displayHead))throw Error('Kies een geldige slagwerknootkop.');note.displayHead=operation.displayHead;}
  }
}
function measureAt(grid,beat){return grid.findLastIndex(bar=>beat>=bar.start-EPS);}

function spellings(midi){
  return letters.flatMap(step=>Array.from({length:11},(_,octave)=>octave-1).flatMap(octave=>{const alter=midi-(octave+1)*12-natural[step];return Math.abs(alter)<=2?[{step,alter,octave}]:[];}));
}
function signature(key,mode){
  const fifths=keySignatureFifths(key,mode);if(fifths===undefined)throw Error('Kies een ondersteunde majeur- of mineurtoonsoort.');
  const result=Object.fromEntries(letters.map(step=>[step,0]));for(const step of(fifths<0?'BEADGCF':'FCGDAEB').slice(0,Math.abs(fifths)))result[step]=Math.sign(fifths);return result;
}
function diatonic(note,steps,key,mode){
  const sig=signature(key,mode),source=sourceSpelling(note)??spellings(note.midi).sort((a,b)=>Math.abs(a.alter-sig[a.step])-Math.abs(b.alter-sig[b.step])||Math.abs(a.alter)-Math.abs(b.alter))[0];
  const from=source.octave*7+letters.indexOf(source.step),to=from+steps,step=letters[mod(to,7)],octave=Math.floor(to/7),alter=sig[step]+source.alter-sig[source.step];
  if(Math.abs(alter)>2)throw Error('Deze diatonische verplaatsing vereist meer dan een dubbel voorteken.');
  pitch(note,(octave+1)*12+natural[step]+alter);note.spelling={step,alter,octave};delete note.accidental;
}
function diatonicSelection(chosen,operation,ctx,score,{preview=false}={}){
  let key=operation.key??ctx.part.key??score.key??'C',mode=operation.mode??ctx.part.mode??score.mode??'major';
  let index=operation.key===undefined?0:ctx.grid.length;
  const {notationTransposition}=ctx.part;
  for(const {note} of chosen){
    while(index<ctx.grid.length&&ctx.grid[index].start<=note.beat+EPS){
      const bar=ctx.grid[index++];key=bar.key??key;mode=bar.mode??mode;
    }
    const target=preview?{...note}:note;
    const rockKey=score.projectGenre==='rock'?rockExplicitKey({key:writtenKeyName(key,notationTransposition),mode},'rock'):'';
    if(rockKey){
      const {midi,spelling}=stepNoteEntryPitch(target,operation.steps,{key,mode,rockKey,notationTransposition});
      pitch(target,midi);target.spelling=spelling;delete target.accidental;
    }else diatonic(target,operation.steps,key,mode);
  }
}
function enharmonic(note,preference){
  const candidates=spellings(note.midi),current=sourceSpelling(note),simple=candidates.filter(row=>Math.abs(row.alter)<=1);
  let choice;
  if(preference==='cycle'){
    const rows=candidates.sort((a,b)=>Math.abs(a.alter)-Math.abs(b.alter)||letters.indexOf(a.step)-letters.indexOf(b.step));
    const index=rows.findIndex(row=>current&&row.step===current.step&&row.alter===current.alter&&row.octave===current.octave);choice=rows[(index+1)%rows.length];
  }else if(['sharp','flat'].includes(preference))choice=simple.find(row=>row.alter===(preference==='sharp'?1:-1))??simple.find(row=>row.alter===0)??simple[0];
  else throw Error('Kies kruis, mol of de volgende enharmonische spelling.');
  note.spelling=choice;delete note.accidental;
}

function tieIndex(rows){
  const starts=new Map(),ends=new Map(),key=(note,beat)=>`${lane(note)}:${note.midi}:${Math.round(beat/EPS)}`;
  const add=(map,note,beat,row)=>{const id=key(note,beat);if(!map.has(id))map.set(id,[]);map.get(id).push(row);};
  for(const row of rows){if(row.note.tieStart)add(starts,row.note,endOf(row.note),row);if(row.note.tieEnd)add(ends,row.note,row.note.beat,row);}
  const find=(map,note,beat)=>[-1,0,1].flatMap(offset=>map.get(`${lane(note)}:${note.midi}:${Math.round(beat/EPS)+offset}`)??[]);
  return {before:note=>find(starts,note,note.beat).filter(row=>near(endOf(row.note),note.beat)),after:note=>find(ends,note,endOf(note)).filter(row=>near(row.note.beat,endOf(note)))};
}
export function repairTies(rows,protectedMarks=new Set()){
  const index=tieIndex(rows);
  for(const row of rows){const n=row.note;
    if(n.tieStart&&!index.after(n).some(other=>other!==row&&other.note.tieEnd)&&!row.origins.some(origin=>protectedMarks.has(`${origin}:tieStart`)))delete n.tieStart;
    if(n.tieEnd&&!index.before(n).some(other=>other!==row&&other.note.tieStart)&&!row.origins.some(origin=>protectedMarks.has(`${origin}:tieEnd`)))delete n.tieEnd;
  }
}
function expandTies(rows){
  const index=tieIndex(rows),queue=rows.filter(row=>row.selected);for(let at=0;at<queue.length;at++){const row=queue[at];for(const other of[...(row.note.tieStart?index.after(row.note):[]),...(row.note.tieEnd?index.before(row.note):[])])if(!other.selected){other.selected=true;queue.push(other);}}
}
function removeSlurs(rows,selectedOnly=false){
  const remove=new Set(),data=slurPairs(rows);
  for(const pair of data.pairs)if(!selectedOnly||pair.some(({row})=>row.selected))for(const entry of pair)remove.add(entry.mark);
  for(const entry of data.unmatched)if(!selectedOnly||entry.row.selected)remove.add(entry.mark);
  for(const row of rows){if(!row.note.slurs)continue;row.note.slurs=row.note.slurs.filter(mark=>!remove.has(mark));if(!row.note.slurs.length)delete row.note.slurs;}
}
function slurPairs(rows){
  const pending=new Map(),pairs=[],unmatched=[];
  for(const row of ordered(rows))for(const mark of row.note.slurs??[]){const key=`${lane(row.note)}:${mark.number}`;if(mark.type==='start'){if(pending.has(key))unmatched.push(pending.get(key));pending.set(key,{row,mark});}else{const start=pending.get(key);if(start&&start.row.note.beat<row.note.beat-EPS){pairs.push([start,{row,mark}]);pending.delete(key);}else unmatched.push({row,mark});}}
  unmatched.push(...pending.values());return {pairs,unmatched};
}
function slurCandidates(rows){
  const notes=sequence(rows),from=notes[0],to=notes.at(-1);
  if(near(from.note.beat,to.note.beat))throw Error('Kies twee verschillende nootbeginnen voor een fraseboog.');
  const used=new Set(slurPairs(rows).pairs.filter(([a,b])=>lane(a.row.note)===lane(from.note)&&a.row.note.beat<=to.note.beat&&b.row.note.beat>=from.note.beat).map(([a])=>a.mark.number));
  let number=1;while(used.has(number))number++;
  if(number>6)throw Error('Er zijn al zes overlappende fraseringen in deze passage.');
  return {from,to,number};
}
function joinCandidates(rows){
  const notes=sequence(rows,{samePitch:true,contiguous:true});
  const expression=note=>{const result={...note.expression};delete result.grace;delete result.hairpin;return result;};
  const firstExpression=JSON.stringify(expression(notes[0].note));
  for(const [index,row]of notes.entries())if(row.note.lyric||row.note.slurs?.length||row.note.technique!==notes[0].note.technique||index&&(row.note.expression?.grace||row.note.expression?.hairpin)||JSON.stringify(expression(row.note))!==firstExpression)throw Error('Deze noten hebben teksten, frasebogen of verschillende uitvoeringsaanwijzingen. Verwijder of harmoniseer die eerst om ze samen te voegen.');
  return notes;
}
function repairSlurs(rows,protectedMarks=new Set()){
  for(const {row,mark}of slurPairs(rows).unmatched){if(row.origins.some(index=>protectedMarks.has(`${index}:${lane(row.note)}:${mark.number}:${mark.type}`)))continue;row.note.slurs=row.note.slurs.filter(item=>item!==mark);}
  for(const row of rows)if(row.note.slurs&&!row.note.slurs.length)delete row.note.slurs;
}
function beamCandidates(rows,grid){
  const groups=attacks(rows,{contiguous:true}),chosen=groups.map(group=>group[0]),measure=measureAt(grid,chosen[0].note.beat);
  if(chosen.some(row=>measureAt(grid,row.note.beat)!==measure||rhythmShape(row.note).base>.5+EPS))throw Error('Verbind aansluitende achtsten of kortere noten binnen één maat.');
  const depths=chosen.map(row=>Math.log2(1/rhythmShape(row.note).base));
  if(depths.some(value=>value<1||value>8||!near(value,Math.round(value))))throw Error('Deze noten hebben geen gewone achtste of kortere nootwaarde.');
  return {groups,depths};
}
function assignBeams(rows,grid){
  const {groups,depths}=beamCandidates(rows,grid),chosen=groups.map(group=>group[0]);
  groups.flat().forEach(row=>row.note.beams=[]);
  for(let level=1;level<=Math.max(...depths);level++)for(let at=0;at<chosen.length;){
    if(depths[at]<level){at++;continue;}
    let stop=at+1;while(stop<chosen.length&&depths[stop]>=level)stop++;
    for(let index=at;index<stop;index++)for(const row of groups[index])row.note.beams.push({number:level,type:stop-at===1?(index? 'backward hook':'forward hook'):index===at?'begin':index===stop-1?'end':'continue'});
    at=stop;
  }
}
function tupletCandidates(rows,grid,operation,remove=false){
  const groups=attacks(rows,{sameDuration:true,contiguous:true}),notes=groups.flat(),first=notes[0].note.beat,ratio=remove?notes[0].note.tuplet:operation;
  const actual=ratio?.actual,normal=ratio?.normal;
  if(!Number.isInteger(actual)||!Number.isInteger(normal)||!finite(actual,2,16)||!finite(normal,1,16)||actual===normal)throw Error(remove?'Selecteer één volledige antimetrische figuur.':'Kies een ondersteunde verhouding, bijvoorbeeld 3:2.');
  if(remove){if(groups.length!==actual||notes.some(row=>row.note.tuplet?.actual!==actual||row.note.tuplet?.normal!==normal))throw Error('Selecteer één volledige antimetrische figuur.');}
  else {const bar=measureAt(grid,first);if(groups.length!==actual||notes.some(row=>row.note.tuplet||measureAt(grid,row.note.beat)!==bar))throw Error('Kies precies het aantal gelijke, aansluitende aanslagen uit één maat, zonder bestaande antimetrische figuur.');}
  return {groups,notes,first,actual,normal};
}

/** Pure, atomic edits of the authored timeline. */
export function applyCompositionOperation(score,partId,selection={},operation={}){
  if(operation.type==='set-staff-clef')return editStaffClef(score,partId,operation);
  if(restOperationTypes.has(operation.type))return editCompositionRests(score,partId,operation);
  const check=compositionOperationAvailability(score,partId,selection,operation);if(!check.enabled)throw Error(check.reason);
  const ctx=context(score,partId,selection),next=clone(score),target=next.parts.find(row=>row.id===partId);
  const originalRows=ctx.part.notes.map((note,index)=>({note,order:index,origins:[index]}));
  const protectedSlurs=new Set(slurPairs(originalRows).unmatched.flatMap(({row,mark})=>row.origins.map(index=>`${index}:${lane(row.note)}:${mark.number}:${mark.type}`)));
  const originalTies=tieIndex(originalRows),protectedTies=new Set(originalRows.flatMap((row,index)=>[...(row.note.tieStart&&!originalTies.after(row.note).length?[`${index}:tieStart`]:[]),...(row.note.tieEnd&&!originalTies.before(row.note).length?[`${index}:tieEnd`]:[])]));
  let rows=ctx.rows,sourceChordToEdited=ctx.part.chords.map((_,index)=>[index]);
  const selected=()=>ordered(rows.filter(row=>row.selected));
  const type=operation.type;
  if(['transpose','diatonic','pitch-mirror','enharmonic','set-note-pitch'].includes(type))expandTies(rows);
  const chosen=selected(),first=chosen[0]?.note.beat??ctx.grid[ctx.measureIndices[0]??0].start,last=chosen.length?Math.max(...chosen.map(row=>endOf(row.note))):first;
  const create=(note,origins=[])=>({note:clone(note),origins:[...origins],selected:true,order:rows.length});
  if(type==='set-note-pitch'){
    if(!Number.isInteger(operation.midi)||!finite(operation.midi,0,127))throw Error('Kies een geldige klinkende toonhoogte.');
    const percussion=instrumentDefinition(ctx.part).percussion;
    for(const row of chosen){if(percussion)row.note.midi=operation.midi;else pitch(row.note,operation.midi);entryProperties(row.note,operation,ctx.part);}
  }else if(type==='transpose'){
    if(!Number.isInteger(operation.semitones)||!finite(operation.semitones,-48,48))throw Error('Kies een interval van maximaal vier octaven.');
    for(const row of chosen)pitch(row.note,row.note.midi+operation.semitones);
  }else if(type==='diatonic'){
    if(!Number.isInteger(operation.steps)||!finite(operation.steps,-28,28))throw Error('Kies een diatonisch interval van maximaal vier octaven.');
    diatonicSelection(chosen,operation,ctx,score);
  }else if(type==='enharmonic')for(const row of chosen)enharmonic(row.note,operation.preference??'cycle');
  else if(type==='pitch-mirror'){const axis=operation.axis??chosen[0].note.midi;if(!Number.isInteger(axis)||!finite(axis,0,127))throw Error('Kies een bestaande toon als spiegelas.');for(const row of chosen)pitch(row.note,axis*2-row.note.midi);}
  else if(type==='reverse-pitches'){const pitches=chosen.map(row=>({midi:row.note.midi,spelling:row.note.spelling})).reverse();chosen.forEach((row,index)=>{pitch(row.note,pitches[index].midi);if(pitches[index].spelling)row.note.spelling=clone(pitches[index].spelling);});}
  else if(type==='retrograde')for(const row of chosen){const note=row.note;note.beat=first+last-endOf(note);const start=note.tieStart,end=note.tieEnd;delete note.tieStart;delete note.tieEnd;if(start)note.tieEnd=true;if(end)note.tieStart=true;if(note.slurs)note.slurs=note.slurs.map(mark=>({...mark,type:mark.type==='start'?'stop':'start'}));delete note.beams;}
  else if(durationOperations.has(type)){
    if(type==='scale-duration'&&!finite(operation.factor,1/16,16))throw Error('Kies een lengtefactor van 1/16 tot en met 16.');
    for(const row of chosen){
      const duration=plannedDuration(row.note,operation);
      if(near(duration,row.note.duration))continue;
      const ratio=(type==='dot'||type==='undot')&&row.note.tuplet&&clone(row.note.tuplet);
      changeDuration(row.note,duration);
      if(ratio)row.note.tuplet=ratio;
    }
  }else if(type==='shift'){
    if(!finite(operation.beats,-50000,50000))throw Error('Kies een geldige verschuiving.');
    if(operation.beats)for(const row of chosen){row.note.beat+=operation.beats;delete row.note.beams;}
  }else if(type==='quantize'){
    if(!finite(operation.grid,1/128,16)||!['nearest','floor','ceil',undefined].includes(operation.mode))throw Error('Kies een geldige ritmische rasterwaarde.');
    for(const row of chosen){const beat=quantizedBeat(row.note,ctx.grid,operation);if(!near(beat,row.note.beat)){row.note.beat=beat;delete row.note.beams;}}
  }else if(type==='split'){
    const replacements=new Map();for(const row of chosen){const unit=operation.duration??row.note.duration/2;if(!finite(unit,1/1024,row.note.duration-EPS))throw Error('Kies een splitsduur die korter is dan de noot.');const parts=[];let at=row.note.beat;while(at<endOf(row.note)-EPS){if(parts.length>1024)throw Error('De noot wordt in te veel delen gesplitst.');const note={...clone(row.note),beat:at,duration:Math.min(unit,endOf(row.note)-at)};sanitizeRhythm(note);delete note.tieStart;delete note.tieEnd;delete note.slurs;retainAttackExpression(note,row.note,!parts.length);if(parts.length||row.note.tieEnd)note.tieEnd=true;if(at+note.duration<endOf(row.note)-EPS||row.note.tieStart)note.tieStart=true;parts.push(create(note,row.origins));at+=note.duration;}if(row.note.slurs){const starts=row.note.slurs.filter(mark=>mark.type==='start'),stops=row.note.slurs.filter(mark=>mark.type==='stop');if(starts.length)parts[0].note.slurs=clone(starts);if(stops.length)parts.at(-1).note.slurs=clone(stops);}replacements.set(row,parts);}rows=rows.flatMap(row=>replacements.get(row)??[row]);
  }else if(type==='join'){
    const notes=joinCandidates(rows),joined=create(notes[0].note,notes.flatMap(row=>row.origins));joined.note.duration=endOf(notes.at(-1).note)-notes[0].note.beat;sanitizeRhythm(joined.note);delete joined.note.tieStart;delete joined.note.tieEnd;if(notes[0].note.tieEnd)joined.note.tieEnd=true;if(notes.at(-1).note.tieStart)joined.note.tieStart=true;delete joined.note.slurs;
    const set=new Set(notes);rows=rows.filter(row=>!set.has(row));rows.push(joined);
  }else if(type==='tie'){
    for(const [previous,next]of tiePairs(rows)){previous.note.tieStart=true;next.note.tieEnd=true;}
  }else if(type==='untie')for(const row of chosen){delete row.note.tieStart;delete row.note.tieEnd;delete row.note.openTieStart;delete row.note.repeatTieTo;}
  else if(type==='slur'){
    const {from,to,number}=slurCandidates(rows);(from.note.slurs??=[]).push({number,type:'start'});(to.note.slurs??=[]).push({number,type:'stop'});
  }else if(type==='unslur')removeSlurs(rows,true);
  else if(type==='beam')assignBeams(rows,ctx.grid);
  else if(type==='unbeam')for(const row of chosen)row.note.beams=[];
  else if(type==='reset-beams')for(const row of chosen)delete row.note.beams;
  else if(type==='stem'){if(!['up','down','none','auto'].includes(operation.direction))throw Error('Kies een geldige stokrichting.');for(const row of rows)if(chosen.some(selected=>near(selected.note.beat,row.note.beat)&&lane(selected.note)===lane(row.note))){row.selected=true;if(operation.direction==='auto')delete row.note.stem;else row.note.stem=operation.direction;}}
  else if(type==='voice'){const voice=String(operation.voice);if(!['1','2','3','4'].includes(voice))throw Error('Kies stem 1, 2, 3 of 4.');for(const row of chosen)if(String(row.note.voice??1)!==voice){row.note.voice=voice;delete row.note.beams;}}
  else if(type==='tuplet'){
    const {notes,actual,normal}=tupletCandidates(rows,ctx.grid,operation);
    const factor=normal/actual;for(const row of notes){row.note.beat=first+(row.note.beat-first)*factor;changeDuration(row.note,row.note.duration*factor);row.note.tuplet={actual,normal};}
  }else if(type==='remove-tuplet'){
    const {notes,actual,normal}=tupletCandidates(rows,ctx.grid,operation,true);
    const factor=actual/normal;for(const row of notes){row.note.beat=first+(row.note.beat-first)*factor;changeDuration(row.note,row.note.duration*factor);}
  }else if(type==='delete-notes')rows=rows.filter(row=>!row.selected);
  else if(type==='clear-range'){
    const spans=operation.startBeat!==undefined||operation.endBeat!==undefined?[{start:operation.startBeat,end:operation.endBeat}]:ctx.measureIndices.length?ctx.measureIndices.map(index=>({start:ctx.grid[index].start,end:ctx.grid[index].start+ctx.grid[index].length})):[{start:first,end:last}];
    if(spans.some(span=>!finite(span.start,0,ctx.end)||!finite(span.end,0,ctx.end)||span.end<=span.start))throw Error('Kies een bestaande passage om in rusten te veranderen.');
    rows=clearSpans(rows,spans,operation,{create,sanitizeRhythm,retainAttackExpression});
  }else if(type==='clear-measures'){
    const spans=ctx.measureIndices.map(index=>({start:ctx.grid[index].start,end:ctx.grid[index].start+ctx.grid[index].length}));
    rows=clearSpans(rows,spans,{},{create,sanitizeRhythm,retainAttackExpression});
    for(const row of rows)row.selected=false;
    sourceChordToEdited=clearMeasureEvents(target,spans,target.measures??next.measures,ctx.measureIndices);
  }else if(type==='insert-note'){
    const beat=operation.beat??(ctx.measureIndices.length?ctx.grid[ctx.measureIndices[0]].start:last),note={beat,duration:operation.duration??1,midi:operation.midi??64,voice:String(operation.voice??'1'),staff:operation.staff??1};
    if(!Number.isInteger(note.midi)||!finite(note.midi,0,127)||!finite(note.duration,1/1024,5000)||!['1','2','3','4'].includes(note.voice)||!Number.isInteger(note.staff)||!finite(note.staff,1,8))throw Error('Kies een geldige toonhoogte, nootwaarde, stem en notenbalk.');
    entryProperties(note,operation,ctx.part);
    for(const row of rows)row.selected=false;rows.push(create(note));
  }else if(type==='paste-notes'){
    const incoming=operation.notes;
    if(!Array.isArray(incoming)||!incoming.length||incoming.length+rows.length>90000)throw Error('Kopieer eerst een geldige selectie noten.');
    const definition=instrumentDefinition(ctx.part);
    if(incoming.some(note=>Boolean(note.unpitched)!==definition.percussion))throw Error('Plak noten in een partij met hetzelfde soort toonhoogten.');
    for(const row of rows)row.selected=false;
    for(const note of incoming)rows.push(create(note));
  }else if(type==='duplicate-notes'||type==='add-interval'){
    if(type==='duplicate-notes'&&!finite(operation.offset??last-first,-50000,50000))throw Error('Kies een geldige plaats voor de kopie.');
    if(type==='add-interval'&&(!Number.isInteger(operation.semitones)||!finite(operation.semitones,-48,48)||operation.semitones===0))throw Error('Kies een interval van minstens een halve toon.');
    const copies=chosen.map(row=>{const note=clone(row.note);if(type==='duplicate-notes')note.beat+=operation.offset??last-first;else pitch(note,note.midi+operation.semitones);delete note.slurs;delete note.beams;return create(note);});
    const copyByOriginal=new Map(chosen.map((row,index)=>[row,copies[index]]));
    for(const [a,b]of slurPairs(chosen).pairs){const begin=copyByOriginal.get(a.row),end=copyByOriginal.get(b.row),occupied=new Set(slurPairs([...rows,...copies]).pairs.filter(([start,stop])=>lane(start.row.note)===lane(begin.note)&&start.row.note.beat<=end.note.beat&&stop.row.note.beat>=begin.note.beat).map(([start])=>start.mark.number));let number=1;while(occupied.has(number))number++;if(number>6)throw Error('De kopie zou meer dan zes overlappende frasebogen maken.');(begin.note.slurs??=[]).push({number,type:'start'});(end.note.slurs??=[]).push({number,type:'stop'});}
    for(const row of rows)row.selected=false;rows.push(...copies);
  }
  if(rows.length>90000)throw Error('De partij bevat door deze bewerking te veel noten.');
  if(rows.some(row=>!finite(row.note.beat,0,50000)||!finite(row.note.duration,.00001,5000)||(row.note.beat>ctx.end+EPS||endOf(row.note)>ctx.end+EPS)&&!row.origins.some(index=>near(row.note.beat,ctx.part.notes[index].beat)&&near(row.note.duration,ctx.part.notes[index].duration))))throw Error('De bewerking valt buiten de bestaande maatindeling. Voeg eerst een maat toe of kies een kortere duur.');
  repairTies(rows,protectedTies);repairSlurs(rows,protectedSlurs);rows=ordered(rows);
  target.notes=rows.map(row=>{delete row.note.editId;delete row.note.pitchEditIds;return row.note;});verifyScore(next);
  const sourceNoteToEdited=Array.from({length:ctx.part.notes.length},()=>[]);rows.forEach((row,to)=>row.origins.forEach(index=>sourceNoteToEdited[index].push(to)));
  const changed=JSON.stringify(next)!==JSON.stringify(score),noteIndices=rows.flatMap((row,index)=>row.selected?[index]:[]);
  const mapping={partId,sourceLength:ctx.end,editedLength:ctx.end,sourceMeasureToEdited:ctx.grid.map((_,index)=>index),editedMeasureToSource:ctx.grid.map((_,index)=>index),deletedMeasures:[],insertedMeasures:[],
    mapBeat:beat=>Number.isFinite(beat)?beat:null,mapMeasure:(index,{oneBased=false}={})=>Number.isInteger(index)&&index>=(oneBased?1:0)&&index<ctx.grid.length+(oneBased?1:0)?index:null,
    parts:Object.fromEntries(score.parts.map(part=>[part.id,part.id===partId?{sourceNoteToEdited,sourceChordToEdited,deletedNotes:sourceNoteToEdited.flatMap((rows,index)=>rows.length?[]:[index]),deletedChords:sourceChordToEdited.flatMap((rows,index)=>rows.length?[]:[index]),editedNoteDurations:target.notes.map(note=>note.duration)}:{sourceNoteToEdited:part.notes.map((_,index)=>[index]),sourceChordToEdited:part.chords.map((_,index)=>[index]),deletedNotes:[],deletedChords:[],editedNoteDurations:part.notes.map(note=>note.duration)}]))};
  return {score:next,partId,changed,label:labels[type],noteIndices,noteIds:noteIndices.map(index=>`source:${index}`),archivedNotes:ctx.part.notes.flatMap((note,index)=>sourceNoteToEdited[index].length===1&&JSON.stringify(note)===JSON.stringify(target.notes[sourceNoteToEdited[index][0]])?[]:[{sourceIndex:index,event:clone(note)}]),mapping};
}

const navigationFields=['repeatStart','repeatEnd','volta','coda','toCoda','segno','fine','daCapo','dalSegno','repeatAfterJump','repeatTieTo'];

export function spliceCopiedTempo(score,at,from,to,end,clipboardScore=score){
  const points=scoreTempoPoints(score),copiedPoints=scoreTempoPoints(clipboardScore),duration=to-from,output=[];
  const segments=[{start:0,end:at,target:0,tempo:points},{start:from,end:to,target:at,tempo:copiedPoints},{start:at,end,target:at+duration,tempo:points}].filter(segment=>segment.end>segment.start+EPS);
  let incoming=null;
  for(const segment of segments){
    const current={beat:segment.target,bpm:tempoAt(segment.tempo,segment.start)};
    if(incoming?.linear){current.transition='linear';if(!near(incoming.bpm,current.bpm))current.beforeBpm=incoming.bpm;}
    output.push(current);
    for(const point of segment.tempo)if(point.beat>segment.start+EPS&&point.beat<segment.end-EPS)output.push({...clone(point),beat:segment.target+point.beat-segment.start});
    const endpoint=segment.tempo.find(point=>point.beat>=segment.end-EPS),linear=endpoint?.transition==='linear';
    incoming={linear,bpm:linear&&near(endpoint.beat,segment.end)?endpoint.beforeBpm??endpoint.bpm:tempoAt(segment.tempo,segment.end)};
  }
  if(incoming?.linear)output.push({beat:end+duration,bpm:incoming.bpm,transition:'linear'});
  // Events beyond the written end are deliberately not invented or dropped.
  // A source tempo mark at that end remains at the new written end.
  for(const point of points)if(point.beat>=end-EPS){const existing=output.find(row=>near(row.beat,point.beat+duration));if(existing){const prior=existing.bpm;Object.assign(existing,clone(point),{beat:point.beat+duration});if(existing.transition==='linear'&&!near(prior,existing.bpm))existing.beforeBpm=prior;}else output.push({...clone(point),beat:point.beat+duration});}
  return output.sort((a,b)=>a.beat-b.beat);
}

export function copyTimedNotes(originals,from,to,at){
  return originals.flatMap((original,index)=>{
    const begin=Math.max(from,original.beat),end=Math.min(to,endOf(original));if(end<=begin+EPS)return[];
    const note={...clone(original),beat:at+begin-from,duration:end-begin};
    delete note.editId;delete note.pitchEditIds;
    if(original.beat<from-EPS)delete note.tieEnd;
    if(endOf(original)>to+EPS){delete note.tieStart;delete note.openTieStart;}
    if(note.expression?.duration!==undefined)note.expression.duration=note.duration;
    return[{note,origins:[],selected:true,order:originals.length+index,sourceCopyIndex:index}];
  });
}

export function attachCopiedSlurs(existing,copied,originals,from,to){
  const originalRows=originals.map((note,index)=>({note,order:index,sourceCopyIndex:index})),pairs=slurPairs(originalRows).pairs;
  for(const row of copied)delete row.note.slurs;
  for(const [begin,end]of pairs){
    if(begin.row.note.beat<from-EPS||end.row.note.beat>=to-EPS)continue;
    const first=copied.find(row=>row.sourceCopyIndex===begin.row.sourceCopyIndex),last=copied.find(row=>row.sourceCopyIndex===end.row.sourceCopyIndex);if(!first||!last)continue;
    const occupied=new Set(slurPairs([...existing,...copied]).pairs.filter(([a,b])=>lane(a.row.note)===lane(first.note)&&a.row.note.beat<=last.note.beat&&b.row.note.beat>=first.note.beat).map(([a])=>a.mark.number));
    let number=1;while(occupied.has(number))number++;if(number>6)throw Error('De gekopieerde passage zou meer dan zes overlappende frasebogen maken.');
    (first.note.slurs??=[]).push({number,type:'start'});(last.note.slurs??=[]).push({number,type:'stop'});
  }
}

export function harmonyAt(chords,beat,end){
  const sorted=[...chords].sort((a,b)=>a.beat-b.beat);
  let current=null;for(const [index,event]of sorted.entries()){if(event.beat>beat+EPS)break;const stop=Math.min(event.duration==null?end:event.beat+event.duration,sorted[index+1]?.beat??end);current=stop>beat+EPS?{event,stop}:null;}
  return current;
}
export function copyChords(originals,from,to,at,end){
  const sorted=originals.map((event,index)=>({event,index})).sort((a,b)=>a.event.beat-b.event.beat),rows=[];
  for(const [position,{event,index}]of sorted.entries()){
    const begin=Math.max(from,event.beat),stop=Math.min(to,event.duration==null?end:event.beat+event.duration,sorted[position+1]?.event.beat??end);
    if(stop<=begin+EPS)continue;
    rows.push({chord:{...clone(event),beat:at+begin-from,duration:stop-begin},origins:[],order:originals.length+index});
  }
  if(!rows.length||rows[0].chord.beat>at+EPS)rows.unshift({chord:{beat:at,symbol:'N.C.',duration:(rows[0]?.chord.beat??at+to-from)-at},origins:[],order:originals.length});
  return rows;
}
export function invertOrigins(mapping,length){const result=Array.from({length},()=>[]);mapping.forEach((indices,sourceIndex)=>indices.forEach(index=>result[index]?.push(sourceIndex)));return result;}
export function originMapping(rows,length){const result=Array.from({length},()=>[]);rows.forEach((row,index)=>row.origins.forEach(sourceIndex=>result[sourceIndex].push(index)));return result;}

/** Duplicate complete written measures on the shared timeline. The existing
 * structural editor remaps originals; copied notes are then genuinely added
 * to every part. Ambiguous navigation/polymetric cases fail atomically. */
export function duplicateCompositionMeasures(score,partId,{first,last=first,insertBefore=last+1}={}){
  verifyScore(score);
  const part=score.parts.find(row=>row.id===partId),grid=part?.measures??score.measures;
  if(!part||!Number.isInteger(first)||!Number.isInteger(last)||first<0||last<first||last>=grid.length||!Number.isInteger(insertBefore)||insertBefore<0||insertBefore>grid.length)throw Error('Kies bestaande, aaneengesloten maten en een geldige invoegpositie.');
  if(grid.length+last-first+1>1500)throw Error('De kopie overschrijdt de grens van 1.500 maten.');
  if(score.performanceOrder||score.measures.some(bar=>bar.daCapo||bar.dalSegno||bar.coda||bar.toCoda||bar.segno||bar.fine))throw Error('Deze partij heeft een afzonderlijke uitvoeringsroute of sprongtekens. Vereenvoudig of controleer die route eerst voordat je maten kopieert.');
  for(const original of score.parts){const own=original.measures??score.measures;if(own.length!==grid.length||own.some((bar,index)=>!near(bar.start,grid[index].start)||!near(bar.length,grid[index].length)))throw Error('Partijen met verschillende maatgrenzen kunnen niet gezamenlijk worden gekopieerd.');}
  for(let index=first;index<=last;index++)for(const original of score.parts)if(navigationFields.some(field=>(original.measures??score.measures)[index][field]))throw Error('De selectie bevat herhalingen, alternatieve eindes of sprongtekens. Kies eerst een passage zonder uitvoeringsroute.');
  const from=grid[first].start,to=grid[last].start+grid[last].length,end=grid.at(-1).start+grid.at(-1).length,at=grid[insertBefore]?.start??end,duration=to-from;
  if(end+duration>50000)throw Error('De gekopieerde tijdlijn wordt te lang.');
  for(const original of score.parts)if(original.notes.some(note=>note.beat<to-EPS&&endOf(note)>from+EPS&&(note.repeatTieTo!==undefined||note.omitOnFinalPass)))throw Error('Een bronnoot in deze passage heeft een herhalingsafhankelijke uitvoering. Controleer die route eerst.');
  const model=builderFromScore(score,partId),copies=model.bars.slice(first,last+1).map((original,offset)=>{
    const bar=clone(original);bar.id=`bar-${model.nextId++}`;bar.sourceMeasureIndex=null;bar.notes=[];bar.label=String(insertBefore+offset+1);
    bar.chords=[{id:`chord-${model.nextId++}`,symbol:'N.C.',sourcePlaceholder:true,sourceChordIndex:null,duration:chordDuration(grid[first+offset].length)}];
    return bar;
  });
  model.bars.splice(insertBefore,0,...copies);
  const applied=applyCompositionEdit(score,partId,model),next=applied.score,mapping=applied.mapping;
  for(const original of score.parts){
    const target=next.parts.find(row=>row.id===original.id),map=mapping.parts[original.id];
    const previousOrigins=invertOrigins(map.sourceNoteToEdited,target.notes.length),existing=target.notes.map((note,index)=>({note,origins:previousOrigins[index],order:index,selected:false}));
    const copied=copyTimedNotes(original.notes,from,to,at);attachCopiedSlurs(existing,copied,original.notes,from,to);
    // Copies have their own tie topology; they must not connect to a coincident
    // source note at a new boundary merely because pitch and beat happen to fit.
    repairTies(copied);
    const rows=ordered([...existing,...copied]);target.notes=rows.map(row=>row.note);
    map.sourceNoteToEdited=originMapping(rows,original.notes.length);map.editedNoteDurations=target.notes.map(note=>note.duration);
    const chordOrigins=invertOrigins(map.sourceChordToEdited,target.chords.length),harmony=target.chords.map((chord,index)=>({chord,origins:chordOrigins[index],order:index}));
    harmony.push(...copyChords(original.chords,from,to,at,end));
    if(insertBefore<grid.length&&!harmony.some(row=>near(row.chord.beat,at+duration))){const active=harmonyAt(original.chords,at,end);harmony.push({chord:active?{...clone(active.event),beat:at+duration,duration:active.stop-at}:{beat:at+duration,symbol:'N.C.'},origins:[],order:original.chords.length*2+1});}
    harmony.sort((a,b)=>a.chord.beat-b.chord.beat||a.order-b.order);target.chords=harmony.map(row=>row.chord);
    map.sourceChordToEdited=originMapping(harmony,original.chords.length);
    if(original.unpitchedNotes){const oldOrigins=invertOrigins(map.sourceUnpitchedNoteToEdited,target.unpitchedNotes.length),old=target.unpitchedNotes.map((note,index)=>({note,origins:oldOrigins[index],order:index,selected:false})),all=ordered([...old,...copyTimedNotes(original.unpitchedNotes,from,to,at)]);target.unpitchedNotes=all.map(row=>row.note);map.sourceUnpitchedNoteToEdited=originMapping(all,original.unpitchedNotes.length);}
    if(target.measures){
      let key=original.key??score.key,mode=original.mode??score.mode;
      const contexts=(original.measures??score.measures).map(bar=>{key=bar.key??key;mode=bar.mode??mode;return {key,mode};});
      for(let offset=0;offset<copies.length;offset++)Object.assign(target.measures[insertBefore+offset],contexts[first+offset]);
    }
    if(original.staffClefEdits?.length){
      const copied=original.staffClefEdits.filter(edit=>edit.beat>=from-EPS&&edit.beat<to-EPS).map(edit=>({...edit,beat:at+edit.beat-from}));
      target.staffClefEdits=[...(target.staffClefEdits??[]),...copied].sort((a,b)=>a.beat-b.beat||a.staff-b.staff);
    }
    map.copiedNoteIndices=rows.flatMap((row,index)=>row.selected?[index]:[]);
  }
  for(const bars of [next.measures,...next.parts.map(row=>row.measures).filter(Boolean)])bars.forEach((bar,index)=>{if(/^\d+$/.test(String(bar.label??'')))bar.label=String(index+1);});
  next.tempoMap=spliceCopiedTempo(score,at,from,to,end);next.tempo=next.tempoMap[0].bpm;
  verifyScore(next);
  const noteIndices=mapping.parts[partId].copiedNoteIndices;
  return {score:next,partId,mapping,remap:mapping,changed:true,label:'Maten dupliceren',measureIndices:copies.map((_,offset)=>insertBefore+offset),noteIndices,noteIds:noteIndices.map(index=>`source:${index}`)};
}
