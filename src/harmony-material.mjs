import {verifyScore} from './project.mjs';
import {sourceSpelling} from './pitch-spelling.mjs';
import {transposeExpressionPitches} from './note-expression.mjs';
import {parseHarmonyChord,parseSpelledPitch,transposeSpelledPitch,pitchClassName,fretboardPositions} from './harmony-theory.mjs';
import {updateChordPreferences,preferenceFields} from './harmony-preferences.mjs';
import {harmonyContextsForVoicings} from './harmony-contexts.mjs';
import {finalizePartMaterialization} from './materialization-context.mjs';
import {continueStrum,strumChordNotes,rhythmSymbol} from './strumming.mjs';

const EPS=1e-7,clone=value=>structuredClone(value);
const near=(a,b)=>Math.abs(a-b)<EPS;
const endOf=n=>n.beat+n.duration;
const overlap=(n,range)=>n.beat<range.endBeat-EPS&&endOf(n)>range.startBeat+EPS;
const semanticRole=n=>n.role==='harmony-connection'?'accompaniment':n.role??n.harmonyRole;
const lane=n=>`${n.voice??'1'}:${n.staff??1}`;
const idText=value=>typeof value==='string'&&value.length>0&&value.length<500?value:null;
const derived=['editId','pitchEditIds','role','chord','unplayable','str'];

function spellingFromName(name,midi){
  if(typeof name!=='string')return null;
  try{
    const p=parseSpelledPitch(name);if(p.pitchClass!==((midi%12)+12)%12||p.midi!==undefined&&p.midi!==midi)return null;
    const reference=parseSpelledPitch(p.name+'4').midi,octave=p.octave??4+(midi-reference)/12;
    return {step:p.letter,alter:p.alter,octave};
  }catch{return null;}
}

function cleanNote(note,eventId){
  const result=clone(note),role=semanticRole(note);
  if(role)result.harmonyRole=role;
  if(eventId)result.eventId=eventId;
  if(result.string===undefined&&Number.isInteger(note.str))result.string=note.str;
  if(!sourceSpelling(result)){
    const chord=typeof note.chord==='string'?parseHarmonyChord(note.chord):null;
    const tone=chord?.degrees.find(d=>d.pitchClass===((note.midi%12)+12)%12);
    const spelling=spellingFromName(note.pitchName,note.midi)??spellingFromName(note.name,note.midi)??spellingFromName(tone?.name,note.midi);
    if(spelling&&Math.abs(spelling.alter)<=2)result.spelling=spelling;
  }
  for(const key of derived)delete result[key];
  return result;
}
function cleanChord(chord,eventId){const copy=clone(chord);delete copy.editId;delete copy.pitchEditIds;if(eventId)copy.eventId=eventId;return copy;}
function uniqueEventIds(rows,partId,prefix){
  const used=new Set();
  return rows.map((row,index)=>{
    const seed=idText(row.eventId)??`${partId}:${prefix}:${idText(row.editId)??idText(row.id)??index}`;
    let id=seed,suffix=1;while(used.has(id))id=seed+':'+suffix++;
    used.add(id);return id;
  });
}
const rangeChecked=(range,end)=>{
  if(!range||!Number.isFinite(range.startBeat)||!Number.isFinite(range.endBeat)||range.startBeat<0||range.endBeat<=range.startBeat||range.endBeat>end+EPS)throw Error('Kies een bestaande passage binnen de maatindeling.');
  return {startBeat:range.startBeat,endBeat:Math.min(end,range.endBeat)};
};
function clipped(note,start,end,{fragment=false}={}){
  if(end-start<=EPS)return null;
  if(near(start,note.beat)&&near(end,endOf(note)))return note;
  const copy=clone(note);copy.beat=start;copy.duration=end-start;
  delete copy.tieStart;delete copy.tieEnd;delete copy.openTieStart;delete copy.repeatTieTo;delete copy.beams;delete copy.tuplet;delete copy.writtenDuration;
  if(copy.expression){
    delete copy.expression.duration;
    if(!near(start,note.beat)){delete copy.expression.grace;delete copy.expression.hairpin;}
    if(!Object.keys(copy.expression).length)delete copy.expression;
  }
  if(fragment||!near(start,note.beat)){copy.sourceEventId=note.sourceEventId??note.eventId;copy.eventId=note.eventId+':fragment:'+Number(start.toFixed(9));}
  return copy;
}
function outsidePieces(note,range){
  if(!overlap(note,range))return [note];
  const pieces=[];
  if(note.beat<range.startBeat-EPS)pieces.push(clipped(note,note.beat,range.startBeat));
  if(endOf(note)>range.endBeat+EPS)pieces.push(clipped(note,range.endBeat,endOf(note),{fragment:pieces.length>0}));
  return pieces.filter(Boolean);
}

function detachReplacedTies(before,retained){
  const tieKey=(note,beat)=>JSON.stringify([Number(beat.toFixed(7)),note.midi,note.string??null,lane(note)]);
  function endpoints(notes){
    const starts=new Set(),ends=new Set();
    for(const note of notes){
      if(note.tieStart)starts.add(tieKey(note,endOf(note)));
      if(note.tieEnd)ends.add(tieKey(note,note.beat));
    }
    return {starts,ends};
  }
  const original=endpoints(before),current=endpoints(retained);
  return retained.map(note=>{
    const from=note.tieEnd&&tieKey(note,note.beat),to=note.tieStart&&!note.openTieStart&&!note.repeatTieTo&&tieKey(note,endOf(note));
    const lostStart=from&&original.starts.has(from)&&!current.starts.has(from);
    const lostEnd=to&&original.ends.has(to)&&!current.ends.has(to);
    if(!lostStart&&!lostEnd)return note;
    const copy={...note};
    if(lostStart)delete copy.tieEnd;
    if(lostEnd)delete copy.tieStart;
    return copy;
  });
}

function physicalPosition(position,note,part,settings){
  const tuning=part.tuning??[40,45,50,55,59,64],capo=part.capo??settings.capo??0,string=position.string??position.str;
  const maxFret=Math.min(settings.maxFret??24,24-capo),fret=position.fret;
  if(!Number.isInteger(string)||string<1||string>tuning.length||!Number.isInteger(fret)||fret<0||fret>maxFret)throw Error('De gekozen snaar of fret ligt buiten de beschikbare gitaarhals.');
  const midi=tuning[tuning.length-string]+capo+fret;
  if(position.midi!==undefined&&position.midi!==note.midi||midi!==note.midi)throw Error('Deze halspositie verandert een klinkende toon. Kies een positie met exact dezelfde hoogte.');
  return {string,fret,physicalFret:capo+fret};
}
function introducedCollisions(before,after,changed){
  const oldById=new Map(before.map(n=>[n.eventId,n]));
  const byString=new Map();
  for(const note of after)if(Number.isInteger(note.string)){if(!byString.has(note.string))byString.set(note.string,[]);byString.get(note.string).push(note);}
  for(const note of after){
    if(!changed.has(note.eventId)||!Number.isInteger(note.string))continue;
    for(const other of byString.get(note.string)??[]){
      if(note===other||!overlap(note,{startBeat:other.beat,endBeat:endOf(other)}))continue;
      const a=oldById.get(note.eventId),b=oldById.get(other.eventId);
      if(a&&b&&a.string===b.string&&overlap(a,{startBeat:b.beat,endBeat:endOf(b)}))continue;
      throw Error('Een gekozen snaar is tegelijk nodig voor een andere aangehouden noot. Kies een andere greep of een groter bereik.');
    }
  }
}

function resolveSelected(rendered,requested,ids){
  if(!Array.isArray(requested)||!requested.length)throw Error('Selecteer de bestaande noten die je wilt verplaatsen.');
  const used=new Set();
  return requested.map(ref=>{
    let candidates=[];
    if(ref&&typeof ref==='object'){
      const direct=rendered.indexOf(ref);if(direct>=0)candidates=[direct];
      if(!candidates.length){
        const eventId=idText(ref.eventId),editId=idText(ref.editId);
        candidates=rendered.flatMap((n,i)=>(eventId&&(n.eventId===eventId||ids[i]===eventId)||editId&&(n.editId===editId||(n.pitchEditIds??[]).includes(editId)))?[i]:[]);
        if(candidates.length>1)candidates=candidates.filter(i=>near(rendered[i].beat,ref.beat)&&near(rendered[i].duration,ref.duration)&&rendered[i].midi===ref.midi);
      }
      if(!candidates.length)candidates=rendered.flatMap((n,i)=>near(n.beat,ref.beat)&&near(n.duration,ref.duration)&&n.midi===ref.midi&&String(n.voice??'1')===String(ref.voice??'1')&&(ref.string===undefined||n.string===ref.string)?[i]:[]);
    }else if(typeof ref==='string')candidates=rendered.flatMap((n,i)=>n.eventId===ref||ids[i]===ref||n.editId===ref||(n.pitchEditIds??[]).includes(ref)?[i]:[]);
    candidates=candidates.filter(i=>!used.has(i));
    if(candidates.length!==1)throw Error('De geselecteerde noot is niet meer eenduidig terug te vinden. Selecteer haar opnieuw.');
    used.add(candidates[0]);return candidates[0];
  });
}

function refinger(rendered,notes,part,settings,request){
  const ids=notes.map(n=>n.eventId),selected=resolveSelected(rendered,request.notes??request.noteIds,ids),positions=request.positions;
  if(!Array.isArray(positions)||positions.length!==selected.length)throw Error('Iedere geselecteerde noot vraagt precies één nieuwe snaarpositie.');
  const available=positions.map((position,index)=>({position,index})),changed=new Set();
  for(const index of selected){
    const original=rendered[index],note=notes[index],ownId=idText(original.eventId)??idText(original.editId)??note.eventId;
    let match=available.find(row=>[row.position.eventId,row.position.editId,row.position.noteId].includes(ownId));
    if(!match){
      const same=available.filter(row=>row.position.midi===undefined||row.position.midi===note.midi);
      match=same.find(row=>(row.position.string??row.position.str)===(original.string??original.str))??same[0];
    }
    if(!match)throw Error('De nieuwe greep bevat niet dezelfde tonen en verdubbelingen als de selectie.');
    available.splice(available.indexOf(match),1);
    const position=physicalPosition(match.position,note,part,settings);
    if(note.string!==position.string||note.fret!==position.fret)changed.add(note.eventId);
    Object.assign(note,position);
  }
  introducedCollisions(rendered.map((n,i)=>cleanNote(n,ids[i])),notes,changed);
  return {notes,chords:null,changed:changed.size>0,count:selected.length,range:{startBeat:Math.min(...selected.map(i=>notes[i].beat)),endBeat:Math.max(...selected.map(i=>endOf(notes[i])))},positions:selected.map(i=>({eventId:notes[i].eventId,midi:notes[i].midi,string:notes[i].string,fret:notes[i].fret}))};
}

function preparedCandidateNotes(candidate,part,settings,range,operation){
  if(!Array.isArray(candidate.notes)||!candidate.notes.length)throw Error('Kies een voorstel met concrete speelnoten.');
  return candidate.notes.map((n,index)=>{
    if(!Number.isInteger(n.midi)||n.midi<0||n.midi>127||!Number.isFinite(n.beat)||!Number.isFinite(n.duration)||n.duration<=0||n.beat<range.startBeat-EPS||endOf(n)>range.endBeat+EPS)throw Error('Een voorgestelde noot valt buiten het gekozen tijdsbereik.');
    const copy=cleanNote(n,`${part.id}:harmony:${operation}:note:${index}`);
    const spelling=spellingFromName(n.pitchName,n.midi)??spellingFromName(n.name,n.midi);
    if(spelling&&Math.abs(spelling.alter)>2)throw Error('Deze nieuwe toon vraagt meer dan twee voortekens. Kies eerst een ondersteunde enharmonische schrijfwijze.');
    if(spelling)copy.spelling=spelling;
    copy.harmonyRole='accompaniment';Object.assign(copy,physicalPosition(n,copy,part,settings));
    return copy;
  });
}
function chordSpans(chords,end){
  const ordered=[...chords].sort((a,b)=>a.beat-b.beat);
  return ordered.map((chord,index)=>({chord,end:Math.min(end,ordered[index+1]?.beat??end,Number.isFinite(chord.duration)&&chord.duration>0?chord.beat+chord.duration:end)}));
}
function transformChords(chords,range,end,transform){
  const result=[];
  for(const {chord,end:stop}of chordSpans(chords,end)){
    if(chord.beat>=range.endBeat-EPS||stop<=range.startBeat+EPS){result.push(chord);continue;}
    const begin=Math.max(chord.beat,range.startBeat),finish=Math.min(stop,range.endBeat);
    if(chord.beat<begin-EPS)result.push({...clone(chord),duration:begin-chord.beat});
    const middle=transform(chord,begin,finish);
    if(middle)result.push({...middle,beat:begin,duration:finish-begin,...(begin>chord.beat+EPS?{eventId:chord.eventId+':fragment:'+begin,sourceEventId:chord.eventId}:{})});
    if(stop>range.endBeat+EPS)result.push({...clone(chord),beat:range.endBeat,duration:stop-range.endBeat,eventId:chord.eventId+':fragment:'+range.endBeat,sourceEventId:chord.eventId});
  }
  return result;
}

function connection(notes,chords,part,settings,request,end,operation){
  const candidate=request.candidate;if(!candidate||candidate.isProposal===false)return {notes,chords,changed:false,count:0};
  const range=rangeChecked(candidate.newHarmony?(candidate.replaceHarmonyRange??candidate.range):(candidate.replaceBassRange??candidate.range),end);
  const preserve=request.preserveMelody!==false;
  const incoming=preparedCandidateNotes(candidate,part,settings,range,operation),before=notes.map(clone);
  let replace;
  if(candidate.newHarmony)replace=n=>semanticRole(n)==='accompaniment'||!preserve;
  else{
    const eligible=notes.filter(n=>semanticRole(n)==='accompaniment'||!preserve),bass=new Set();
    const attacks=new Map();for(const n of eligible){if(!attacks.has(n.beat))attacks.set(n.beat,[]);attacks.get(n.beat).push(n);}
    for(const group of attacks.values()){
      const lowest=Math.min(...group.map(n=>n.midi));for(const note of group)if(note.midi===lowest)bass.add(note.eventId);
    }
    replace=n=>bass.has(n.eventId);
  }
  const retained=notes.flatMap(n=>replace(n)?outsidePieces(n,range):[n]);
  const changed=new Set(incoming.map(n=>n.eventId));
  const resulting=[...retained,...incoming].sort((a,b)=>a.beat-b.beat||a.midi-b.midi);
  introducedCollisions(before,resulting,changed);
  let resultingChords=chords;
  if(candidate.newHarmony){
    if(!Array.isArray(candidate.chords)||!candidate.chords.length)throw Error('Een nieuwe harmonie vraagt concrete akkoordsymbolen.');
    const added=candidate.chords.map((c,index)=>{
      if(!Number.isFinite(c.beat)||c.beat<range.startBeat-EPS||c.beat>=range.endBeat-EPS||!Number.isFinite(c.duration)||c.duration<=0||c.beat+c.duration>range.endBeat+EPS||parseHarmonyChord(c.symbol).status!=='known')throw Error('De nieuwe akkoordroute valt buiten het gekozen tijdsbereik of bevat een onbepaalde klank.');
      return {...cleanChord(c,`${part.id}:harmony:${operation}:chord:${index}`),harmonySource:'proposal'};
    });
    resultingChords=[...transformChords(chords,range,end,()=>null),...added].sort((a,b)=>a.beat-b.beat);
  }
  return {notes:resulting,chords:resultingChords,changed:true,count:incoming.length,range};
}

/** Bake only the chosen harmonic time spans. A bounding selection may contain
 * unselected chords; they and all their original notes remain untouched. */
export function voicingChordEnd(chord,nextBeat,end){
  const writtenEnd=(chord.strumming||rhythmSymbol(chord.symbol))&&chord.duration>0?chord.beat+chord.duration:Infinity;
  return Math.min(end,nextBeat??end,writtenEnd);
}

function applyVoicings(notes,chords,part,settings,request,end,operation){
  const rows=request.rows;
  if(!Array.isArray(rows)||!rows.length||rows.length>25000)throw Error('Kies minstens één concrete akkoordgreep.');
  const mode=request.mode??'combined';
  if(!['combined','accompaniment'].includes(mode))throw Error('Kies begeleiding met behoud van de bron of alleen begeleiding.');
  const ordered=[...chords].sort((a,b)=>a.beat-b.beat),seen=new Set(),spans=[],incoming=[];
  const tuning=part.tuning??[40,45,50,55,59,64],capo=part.capo??settings.capo??0;
  const open=tuning.map(midi=>midi+capo).reverse(),maxFret=Math.min(settings.maxFret??24,24-capo);
  for(const [rowIndex,row]of rows.entries()){
    if(!Number.isFinite(row.beat)||seen.has(row.beat))throw Error('Kies iedere bestaande akkoordinzet precies één keer.');
    seen.add(row.beat);
    const index=ordered.findIndex(c=>near(c.beat,row.beat)),chord=ordered[index];
    if(!chord)throw Error('Een gekozen greep verwijst niet naar een bestaande akkoordinzet.');
    const stop=voicingChordEnd(chord,ordered[index+1]?.beat,end);
    if(row.endBeat!==undefined&&row.endBeat>stop+EPS)throw Error('De gekozen greep loopt voorbij de volgende akkoordinzet.');
    const range=rangeChecked({startBeat:row.beat,endBeat:row.endBeat??stop},end);
    spans.push(range);
    const definition=parseHarmonyChord(chord.symbol);
    if(!Array.isArray(row.frets)||row.frets.length!==tuning.length||row.frets.every(f=>f===null)&&definition.status!=='none')throw Error('De greep vraagt één fret of x per snaar en minstens één klinkende snaar.');
    if(definition.status==='none'&&row.frets.some(f=>f!==null))throw Error('Gebruik voor R en X geen gefrette tonen.');
    const grip=[];
    for(const [stringIndex,fret]of row.frets.entries()){
      if(fret===null)continue;
      const midi=tuning[stringIndex]+capo+fret,string=tuning.length-stringIndex;
      grip.push({...physicalPosition({string,fret,midi},{midi},part,settings),midi});
    }
    continueStrum(incoming,ordered[index-1],chord,range.endBeat);
    const performed=strumChordNotes(grip,chord,range.endBeat,{open,root:definition.root,maxFret});
    if(chord.strumming||rhythmSymbol(chord.symbol)||chord.strummingMaterialized===false)chord.strummingMaterialized=true;
    for(const [hit,{midi,string,fret,beat,duration,expression}]of performed.entries()){
      const tone=definition.degrees.find(d=>d.pitchClass===((midi%12)+12)%12);
      const name=tone?.name??pitchClassName(midi),spelling=spellingFromName(name,midi);
      if(spelling&&Math.abs(spelling.alter)>2)throw Error('Een nieuwe akkoordtoon vraagt meer dan twee voortekens. Kies een ondersteunde schrijfwijze.');
      const id=chord.strumming||rhythmSymbol(chord.symbol)?String(hit):String(string);
      const note={midi,beat,duration,eventId:`${part.id}:harmony:${operation}:voicing:${rowIndex}:${id}`,harmonyRole:'accompaniment',voice:'4',staff:1,...(expression?{expression}:{}),
        ...(spelling?{spelling,pitchName:name+spelling.octave}:{}),source:'harmony-proposal',provenance:{kind:'proposal',method:'selected-authored-voicing'}};
      if(midi<0||midi>127)throw Error('Een akkoordtoon ligt buiten het ondersteunde toonbereik.');
      Object.assign(note,physicalPosition({string,fret,midi},note,part,settings));incoming.push(note);
    }
  }
  const replacements=[];
  for(const [index,span] of spans.entries()){
    const replaceAll=mode==='accompaniment'||rows[index].replaceNotes===true;
    const previous=replacements.at(-1);
    if(previous&&previous.replaceAll===replaceAll&&near(previous.endBeat,span.startBeat))previous.endBeat=span.endBeat;
    else replacements.push({...span,replaceAll});
  }
  let retained=notes;
  for(const range of replacements){
    const {replaceAll}=range;
    retained=retained.flatMap(note=>replaceAll||semanticRole(note)==='accompaniment'?outsidePieces(note,range):[note]);
  }
  if(rows.some(row=>row.replaceNotes===true)&&retained.some(note=>note.tieStart||note.tieEnd))retained=detachReplacedTies(notes,retained);
  const result=[...retained,...incoming].sort((a,b)=>a.beat-b.beat||a.midi-b.midi);
  introducedCollisions(notes,result,new Set(incoming.map(n=>n.eventId)));
  return {notes:result,chords,changed:true,count:incoming.length,range:{startBeat:Math.min(...spans.map(s=>s.startBeat)),endBeat:Math.max(...spans.map(s=>s.endBeat))},spans,voicings:rows.map(r=>({beat:r.beat,frets:[...r.frets],...(r.endBeat===undefined?{}:{endBeat:r.endBeat}),...(r.replaceNotes===true?{replaceNotes:true}:{})}))};
}

function saveChordLayout(notes,chords,range,end){
  // The card layout is authored, while the existing notes remain the sounding material.
  for(const chord of chords)if(chord.strumming||rhythmSymbol(chord.symbol))chord.strummingMaterialized=true;
  return {notes,chords,changed:true,count:0,range:rangeChecked(range,end)};
}

function voicingPreferences(settings,request,beats){
  const prefs=request.preferences??{};
  for(const [field,value]of Object.entries(prefs)){
    if(!preferenceFields.includes(field)||field==='family'&&!['auto','open','barre','power','shell'].includes(value)||field==='inversions'&&typeof value!=='boolean'||field==='neckPosition'&&value!=='auto'&&(!Number.isInteger(value)||value<1||value>21))throw Error('De greepvoorkeur is ongeldig.');
  }
  if(!Object.keys(prefs).length)return {};
  if(request.scope==='global')return {...clone(prefs),harmonyOverrides:updateChordPreferences(settings.harmonyOverrides??[],beats,Object.fromEntries(Object.keys(prefs).map(field=>[field,null])))};
  return {harmonyOverrides:updateChordPreferences(settings.harmonyOverrides??[],beats,prefs)};
}

function renameChord(notes,chords,request,end){
  if(!Number.isFinite(request.beat))throw Error('Kies een bestaande akkoordinzet.');
  const index=chords.findIndex(chord=>near(chord.beat,request.beat));
  if(index<0||chords.filter(chord=>near(chord.beat,request.beat)).length!==1)throw Error('De gekozen akkoordinzet is niet eenduidig terug te vinden.');
  const chord=chords[index],definition=parseHarmonyChord(request.symbol);
  const stop=chords.filter(row=>row.beat>request.beat+EPS).reduce((next,row)=>Math.min(next,row.beat),end);
  const range=rangeChecked({startBeat:request.beat,endBeat:stop},end);
  if(definition.status!=='known')throw Error('Kies een bekende, concrete interpretatie van de klinkende tonen.');
  if(chord.symbol===request.symbol)return {notes,chords,changed:false,count:0};
  const sounding=notes.filter(note=>note.beat<=request.beat+EPS&&endOf(note)>request.beat+EPS);
  const actual=new Set(sounding.map(note=>((note.midi%12)+12)%12));
  const expected=new Set([...definition.pitchClasses,...(definition.bass===null?[]:[definition.bass])]);
  if(!actual.size||actual.size!==expected.size||[...actual].some(pc=>!expected.has(pc)))throw Error('Deze naam past niet exact bij alle werkelijk klinkende tonen. Ontbrekende of extra tonen worden niet stilzwijgend aangenomen.');
  if(definition.bass!==null&&((Math.min(...sounding.map(note=>note.midi))%12)+12)%12!==definition.bass)throw Error('De slashbas komt niet overeen met de werkelijk laagste klinkende toon.');
  const changed=chords.map((row,i)=>i===index?{...row,symbol:request.symbol}:row);
  return {notes,chords:changed,changed:true,count:0,range,rename:{beat:request.beat,previousSymbol:chord.symbol,symbol:request.symbol}};
}

function reharmonize(notes,chords,part,settings,request,end,operation){
  const changes=request.changes,mode=request.mode??'combined';
  if(!['notation','combined','accompaniment'].includes(mode))throw Error('Kies alleen akkoordnotatie of een concrete hoorbare harmoniebewerking.');
  if(!Array.isArray(changes)||!changes.length||changes.length>25000)throw Error('Kies minstens één bestaande akkoordnaam om te wijzigen.');
  const changesByBeat=new Map(),symbolChanges=[];
  for(const row of changes){
    if(!row||!Number.isFinite(row.beat)||changesByBeat.has(row.beat)||typeof row.symbol!=='string'||row.symbol.length>1000||!['known','none'].includes(parseHarmonyChord(row.symbol).status))throw Error('Kies iedere bestaande akkoordinzet eenmaal met een concrete akkoordnotatie.');
    const matches=chords.filter(chord=>near(chord.beat,row.beat));
    if(matches.length!==1)throw Error('De gekozen akkoordnaam is niet eenduidig terug te vinden.');
    const stop=chords.filter(chord=>chord.beat>row.beat+EPS).reduce((next,chord)=>Math.min(next,chord.beat),end);
    rangeChecked({startBeat:row.beat,endBeat:stop},end);
    changesByBeat.set(row.beat,row.symbol);symbolChanges.push({beat:row.beat,previousSymbol:matches[0].symbol,symbol:row.symbol});
  }
  const changed=chords.map(chord=>changesByBeat.has(chord.beat)?{...chord,symbol:changesByBeat.get(chord.beat)}:chord);
  if(mode==='notation'){
    const anchors=symbolChanges.filter(row=>row.symbol!==row.previousSymbol);
    return {notes,chords:changed,changed:anchors.length>0,count:0,symbolChanges,range:{startBeat:Math.min(...changesByBeat.keys()),endBeat:Math.max(...[...changesByBeat.keys()].map(beat=>chords.filter(chord=>chord.beat>beat+EPS).reduce((next,chord)=>Math.min(next,chord.beat),end)))}};
  }
  const rows=request.rows;
  if(!Array.isArray(rows)||rows.length!==changesByBeat.size||new Set(rows.map(row=>row?.beat)).size!==rows.length||rows.some(row=>!row||!changesByBeat.has(row.beat)))throw Error('Iedere gewijzigde akkoordnaam vraagt precies één gekozen greep op dezelfde inzet.');
  return {...applyVoicings(notes,changed,part,settings,request,end,operation),symbolChanges};
}

function spellingFor(note){
  const source=sourceSpelling(note);if(source)return parseSpelledPitch(source.step+(source.alter<0?'b'.repeat(-source.alter):'#'.repeat(source.alter))+source.octave);
  for(const name of [note.pitchName,note.name])if(typeof name==='string')try{const p=parseSpelledPitch(name);if(p.midi===note.midi)return p;}catch{}
  return parseSpelledPitch(pitchClassName(note.midi)+String(Math.floor(note.midi/12)-1));
}
function shiftedSymbol(symbol,interval){
  const chord=parseHarmonyChord(symbol);
  if(chord.status==='none'||/^[-%]$/.test(symbol))return symbol;
  if(!['known','ambiguous'].includes(chord.status))throw Error('Het akkoord '+symbol+' heeft nog geen leesbare opbouw en kan niet betrouwbaar worden getransponeerd.');
  const root=transposeSpelledPitch(chord.rootName,interval).name,bass=chord.bassName?transposeSpelledPitch(chord.bassName,interval).name:null;
  const normalized=String(symbol).trim().replace(/♯/g,'#').replace(/♭/g,'b').replace(/𝄫/gu,'bb').replace(/𝄪/gu,'##');
  const oldRoot=/^[A-Ga-g](?:#+|b+|x)?/.exec(normalized)?.[0];
  if(!oldRoot)throw Error('De oorspronkelijke akkoordspelling is niet leesbaar.');
  let suffix=normalized.slice(oldRoot.length);
  if(chord.bassName)suffix=suffix.replace(/\/[A-Ga-g](?:#+|b+|x)?$/,'');
  if(/^[#b]\d/.test(suffix))suffix='('+suffix+')';
  const result=root+suffix+(bass?'/'+bass:'');
  const check=parseHarmonyChord(result);
  if(check.status!==chord.status||check.root!==((chord.root+interval.semitones)%12+12)%12||check.formula.join(',')!==chord.formula.join(','))throw Error('De nieuwe akkoordspelling kan niet zonder betekenisverlies worden opgebouwd.');
  return result;
}
function transpose(notes,chords,part,settings,request,end,grid){
  const interval={semitones:Number(request.semitones),diatonic:Number(request.diatonic)};
  if(!Number.isInteger(interval.semitones)||Math.abs(interval.semitones)>48||!Number.isInteger(interval.diatonic)||Math.abs(interval.diatonic)>28)throw Error('Kies een ondersteund gericht interval.');
  const range=rangeChecked(request.range??{startBeat:0,endBeat:end},end);
  if(!interval.semitones&&!interval.diatonic)return {notes,chords,changed:false,count:0,range};
  const selected=new Set();
  for(const note of notes)if(overlap(note,range)){
    if(note.beat<range.startBeat-EPS||endOf(note)>range.endBeat+EPS)throw Error('Een aangehouden noot kruist de selectiegrens. Vergroot de selectie tot de volledige nootduur.');
    selected.add(note.eventId);
  }
  for(const note of notes)if(note.tieStart||note.tieEnd||note.repeatTieTo||note.openTieStart){
    if(note.repeatTieTo){const beat=grid[note.repeatTieTo-1]?.start;if(selected.has(note.eventId)&&!(beat>=range.startBeat-EPS&&beat<range.endBeat-EPS))throw Error('Deze overbinding keert terug buiten de selectie. Neem beide uiteinden mee.');}
    if(note.tieStart){
      const next=notes.find(n=>near(n.beat,endOf(note))&&n.midi===note.midi&&lane(n)===lane(note)&&n.tieEnd);
      if(next&&selected.has(note.eventId)!==selected.has(next.eventId))throw Error('Een overbinding kruist de selectiegrens. Neem beide gebonden noten mee.');
    }
    if(note.openTieStart&&selected.has(note.eventId))throw Error('De open overbinding heeft geen vast eindpunt in deze selectie. Bepaal eerst de volledige verbinding.');
  }
  for(const note of notes)if(selected.has(note.eventId)){
    const p=transposeSpelledPitch(spellingFor(note),interval);
    if(p.midi<0||p.midi>127||Math.abs(p.alter)>2)throw Error('De getransponeerde toon ligt buiten het ondersteunde toon- of notatiebereik.');
    const positions=fretboardPositions(p.midi,{tuning:part.tuning,capo:part.capo??settings.capo??0,maxFret:Math.min(24,(settings.maxFret??24)+(part.capo??settings.capo??0))});
    if(!positions.length)throw Error('Een getransponeerde toon valt buiten de gekozen gitaarhals. Verruim het bereik of kies een ander interval.');
    note.midi=p.midi;note.spelling={step:p.letter,alter:p.alter,octave:p.octave};note.pitchName=p.text;
    if(note.name!==undefined)note.name=p.text;
    if(note.accidental!==undefined)note.accidental=['flat-flat','flat','natural','sharp','double-sharp'][p.alter+2];
    for(const key of ['string','fret','physicalFret','unplayable'])delete note[key];
    if(note.expression!==undefined)note.expression=transposeExpressionPitches(note.expression,interval.semitones);
  }
  const shifted=transformChords(chords,range,end,(chord)=>({...clone(chord),symbol:shiftedSymbol(chord.symbol,interval)}));
  return {notes,chords:shifted,changed:selected.size>0||shifted.some((c,i)=>c.symbol!==chords[i]?.symbol||c.beat!==chords[i]?.beat),count:selected.size,range,interval};
}

/** Materialize the actual displayed/played arrangement atomically. Reopening
 * starts from authored notes, so no pitch, expression or chord override can be
 * accidentally applied twice. The original part remains an immutable archive.
 */
export function materializeHarmonyEdit({source,partId,edited,settings={},request}={}){
  verifyScore(source);
  const original=source.parts.find(p=>p.id===partId);
  if(!original||!edited?.part||edited.part.id!==partId||!edited.score)throw Error('Kies de huidige bestaande gitaarpartij.');
  if(!request||!['refinger','connection','transpose','voicings','rename','reharmonize'].includes(request.kind))throw Error('Deze harmoniebewerking wordt niet ondersteund.');
  const basis=clone(source),active=basis.parts.find(p=>p.id===partId),grid=clone(edited.score.measures),end=grid.at(-1).start+grid.at(-1).length;
  const ids=uniqueEventIds(edited.part.notes,partId,'event'),chordIds=uniqueEventIds(edited.part.chords,partId,'chord');
  let notes=edited.part.notes.map((n,i)=>cleanNote(n,ids[i])),chords=edited.part.chords.map((c,i)=>cleanChord(c,chordIds[i]));
  const history=source.noteCompositionEdits?.operations??[];
  const oldSequences=history.map(row=>row.parameters?.sequence).filter(n=>Number.isSafeInteger(n)&&n>=0&&n<1e12);
  const usedSequences=[...ids,...chordIds].map(id=>/:harmony:(\d+):/.exec(id)?.[1]).map(Number).filter(n=>Number.isSafeInteger(n)&&n>=0&&n<1e12);
  const operation=Math.max(history.length,...oldSequences,...usedSequences)+1;
  let changed;
  if(request.kind==='refinger')changed=refinger(edited.part.notes,notes,edited.part,settings,request);
  else if(request.kind==='connection')changed=connection(notes,chords,edited.part,settings,request,end,operation);
  else if(request.kind==='voicings')changed=request.keepExistingNotes===true
    ?saveChordLayout(notes,chords,request.range,end):applyVoicings(notes,chords,edited.part,settings,request,end,operation);
  else if(request.kind==='rename')changed=renameChord(notes,chords,request,end);
  else if(request.kind==='reharmonize')changed=reharmonize(notes,chords,edited.part,settings,request,end,operation);
  else changed=transpose(notes,chords,edited.part,settings,request,end,grid);
  const label=request.kind==='refinger'?'Halspositie wijzigen':request.kind==='connection'?'Verbinding toepassen':request.kind==='voicings'?'Gekozen grepen toepassen':request.kind==='rename'?'Akkoordinterpretatie kiezen':request.kind==='reharmonize'?(request.mode==='notation'?'Akkoordnotatie wijzigen':'Harmonie en grepen wijzigen'):'Passage transponeren';
  if(!changed.changed)return {score:source,settings,partId,label,changed:false};
  notes=changed.notes;chords=changed.chords??chords;
  if(notes.length>90000||chords.length>25000)throw Error('Deze bewerking maakt de partij te groot.');
  const oldKey=basis.key;
  Object.assign(active,clone(edited.part),{notes,chords,composed:true});
  for(const name of ['editId','pitchEditIds'])delete active[name];
  basis.key=edited.score.key;basis.mode=edited.score.mode??source.mode;basis.tempo=edited.score.tempo;basis.tempoMap=clone(edited.score.tempoMap??[]);basis.measures=grid;
  if(active.measures)active.measures=clone(grid);
  if(edited.score.performanceOrder)basis.performanceOrder=clone(edited.score.performanceOrder);else delete basis.performanceOrder;
  if(changed.interval&&near(changed.range.startBeat,0)&&near(changed.range.endBeat,end)){
    const shiftedKey=key=>{const result=transposeSpelledPitch(key,changed.interval);if(Math.abs(result.alter)>2)throw Error('De nieuwe toonsoort vraagt meer dan twee voortekens in de grondtoonnaam. Kies een andere schrijfwijze.');return result.name;};
    if(basis.key)basis.key=shiftedKey(basis.key);
    if(active.key)active.key=shiftedKey(active.key);
    for(const measure of basis.measures)if(measure.key)measure.key=shiftedKey(measure.key);
    if(active.measures)active.measures=clone(basis.measures);
  }
  if(oldKey!==undefined&&(request.kind!=='voicings'||basis.key!==oldKey)){
    for(const part of basis.parts)if(part.id!==partId&&part.key===undefined)part.key=oldKey;
  }
  const partScope=request.isolatePart&&source.parts.length>1?{...source,parts:source.parts.map(part=>part.id===partId?{...part,independent:true}:part)}:source;
  finalizePartMaterialization(partScope,basis,partId,edited.score,{preserveEquivalentContext:request.kind==='voicings'});
  const previous=source.noteCompositionEdits,archives=[...(previous?.originalParts??[]),...(previous?.originalPart?[previous.originalPart]:[])];
  const firstOriginal=archives.find(p=>p.id===partId)??original;
  const span=changed.range??{startBeat:Math.min(...notes.map(n=>n.beat),0),endBeat:end};
  const measures=grid.flatMap((m,i)=>m.start<span.endBeat-EPS&&m.start+m.length>span.startBeat+EPS?[i]:[]);
  const parameters={kind:request.kind,sequence:operation,...(changed.range?{range:clone(changed.range)}:{}),...(changed.interval?changed.interval:{}),...(changed.rename?{rename:changed.rename}:{}),...(changed.symbolChanges?{changes:clone(changed.symbolChanges),mode:request.mode??'combined'}:{}),...(changed.positions?{positions:clone(changed.positions)}:{}),...(changed.voicings?{rows:clone(changed.voicings),spans:clone(changed.spans),mode:request.mode??'combined',preferences:clone(request.preferences??{}),voicingOptions:clone(request.voicingOptions??{})}:{}),...(request.candidate?{candidateId:String(request.candidate.id??''),newHarmony:Boolean(request.candidate.newHarmony),preserveMelody:request.preserveMelody!==false}:{})};
  basis.noteCompositionEdits={version:1,partId,originalPart:clone(firstOriginal),originalParts:clone(archives.filter(p=>p.id!==partId)),operations:[...(previous?.operations??[]),{type:'harmony-'+request.kind,partId,parameters,notes:changed.count,measures}].slice(-200)};
  const nextSettings={...clone(settings),mode:'original',targetKey:active.key??basis.key??'C',tempo:active.tempo??basis.tempo,tuning:'source',capo:active.capo??settings.capo??0,range:null,
    noteOverrides:[],expressionOverrides:[],chordSymbolOverrides:[],chordRootOverrides:[],measureOverrides:[],tempoOverrides:[],voicingOverrides:[],walkdownChoices:[]};
  if(changed.voicings)Object.assign(nextSettings,voicingPreferences(settings,request,request.rows.map(r=>r.beat)),{harmonyContexts:harmonyContextsForVoicings(settings,request,chords)});
  verifyScore(basis);
  return {score:basis,settings:nextSettings,partId,label,changed:true};
}
