import {parseHarmonyChord,parseSpelledPitch,pitchClassName,romanNumeral} from './harmony-theory.mjs';
import {effectiveChordPreferences,updateChordPreferences} from './harmony-preferences.mjs';
import {harmonyContextsForVoicings} from './harmony-contexts.mjs';
const EPS=1e-7;
const clone=v=>structuredClone(v);

/** Context is a snapshot; browsing candidates never edits the score. */
export function harmonyContext({edited,settings,selection=[],noteIds=[],range=null}={}){
  const allChords=edited?.part?.chords||[],allNotes=(edited?.part?.notes||[]).map(n=>n.role||!n.harmonyRole?n:{...n,role:n.harmonyRole,...(n.editId?{editId:n.editId}:{}),...(n.pitchEditIds?{pitchEditIds:n.pitchEditIds}:{})});
  const selected=new Set(selection),ids=new Set(noteIds);
  const chords=allChords.filter(c=>selected.has(c.beat));
  const notes=ids.size?allNotes.filter(n=>ids.has(n.editId)||(n.pitchEditIds||[]).some(id=>ids.has(id))):range?allNotes.filter(n=>n.beat<range.endBeat-EPS&&n.beat+n.duration>range.startBeat+EPS):[];
  const first=chords[0],preferences=effectiveChordPreferences(settings||{},first||{});
  return {allChords,allNotes,chords,notes,range,noteOnly:ids.size>0,settings:clone(settings||{}),preferences,
    tuning:clone(edited?.part?.tuning||[40,45,50,55,59,64]),capo:settings?.capo||0,
    maxFret:Math.min(24,(settings?.maxFret??24)+(settings?.capo||0)),
    key:edited?.score?.key||settings?.targetKey||'C',keyMode:edited?.score?.mode||'major',tempo:edited?.score?.tempo||90,
    measures:edited?.score?.measures||[],transposition:edited?.transposition||0,mode:settings?.mode||'original'};
}

export function soundingAt(notes,beat){return notes.filter(n=>Number.isFinite(n.midi)&&n.beat<=beat+EPS&&n.beat+n.duration>beat+EPS);}
export function harmonyPassageNotes(notes,{startBeat,endBeat}){return notes.filter(n=>n.beat<endBeat-EPS&&n.beat+n.duration>startBeat+EPS).map(n=>({...n,beat:Math.max(startBeat,n.beat),duration:Math.min(endBeat,n.beat+n.duration)-Math.max(startBeat,n.beat)}));}
export function harmonyMoment(context,index=0){
  const beat=context.chords[index]?.beat??(context.noteOnly?context.notes[0]?.beat:context.range?.startBeat)??context.notes[0]?.beat??0;
  const chord=context.chords[index]||context.allChords.findLast(c=>c.beat<=beat+EPS);
  return {chord,beat,notes:soundingAt(context.noteOnly?context.notes:context.allNotes,beat)};
}
export function chordPreviewNotes(definition,{rootOctave=3,duration=2}={}){
  if(definition?.status!=='known')return [];
  const root=parseSpelledPitch(definition.rootName+rootOctave).midi;
  return definition.degrees.map(d=>({midi:root+d.semitones,beat:0,duration,name:d.name,degree:d.label}));
}
export function harmonyAuditionScore(notes,{tempo=84,title='Muzikaal voorbeeld',tuning=[40,45,50,55,59,64],capo=0}={}){
  if(!notes?.length||notes.some(n=>!Number.isFinite(n.beat)||!Number.isFinite(n.duration)||n.duration<=0||!Number.isInteger(n.midi)||n.midi<0||n.midi>127))throw Error('Voor dit voorbeeld ontbreken betrouwbare toonhoogten of nootduren.');
  const start=Math.min(...notes.map(n=>n.beat)),end=Math.max(...notes.map(n=>n.beat+n.duration))-start;
  const grid=[];for(let beat=0;beat<end-EPS;beat+=4)grid.push({start:beat,length:Math.min(4,end-beat),numerator:4,denominator:4,label:String(grid.length+1)});
  return {title,key:'C',tempo,tempoMap:[],measures:grid,parts:[{id:'harmony-preview',name:'Gitaar',instrument:'guitar',tuning,capo,notes:notes.map(n=>({...n,beat:n.beat-start})),chords:[]}]};
}

export function harmonySettingsPatch(context,request){
  const {settings,transposition}=context;
  const chosen=request.scope==='global'?context.allChords:context.chords;
  if(!chosen.length)throw Error('Selecteer eerst een akkoord.');
  const beats=new Set(chosen.map(c=>c.beat));
  if(request.kind==='symbols'){
    const changes=request.changes||chosen.map(c=>({beat:c.beat,symbol:request.symbol}));
    if(changes.some(c=>!beats.has(c.beat)))throw Error('De wijziging valt buiten de gekozen akkoorden.');
    const changed=new Map(changes.map(c=>[c.beat,c.symbol]));
    for(const symbol of changed.values())if(!['known','none'].includes(parseHarmonyChord(symbol).status))throw Error('Kies eerst een concrete akkoordopbouw. Onbekende bronnotatie blijft behouden.');
    const rows=chosen.filter(c=>changed.has(c.beat));
    const ids=new Set(rows.map(c=>c.editId));
    return {chordSymbolOverrides:[...(settings.chordSymbolOverrides||[]).filter(r=>!ids.has(r.id)),...rows.map(c=>({id:c.editId,symbol:changed.get(c.beat),transposition}))],voicingOverrides:(settings.voicingOverrides||[]).filter(r=>!changed.has(r.beat))};
  }
  if(request.kind==='preferences'){
    const patch={...request.preferences};
    const result=request.scope==='global'?patch:{harmonyOverrides:updateChordPreferences(settings.harmonyOverrides||[],[...beats],patch)};
    // A preference is a default for future suggestions. A deliberately chosen
    // grip remains authoritative until the player chooses a replacement.
    return result;
  }
  if(request.kind==='voicings'){
    const rows=request.rows||[];
    if(!rows.length||rows.some(r=>!beats.has(r.beat)||!Array.isArray(r.frets)||r.frets.length!==6||r.frets.some(f=>f!==null&&(!Number.isInteger(f)||f<0||f>24-context.capo))))throw Error('Deze greep past niet binnen de gekozen akkoorden of hals.');
    const replaced=new Set(rows.map(r=>r.beat));
    const mode=request.mode||(['original','melody'].includes(context.mode)?'combined':context.mode);
    const preferences=request.preferences?(request.scope==='global'?{...request.preferences,harmonyOverrides:updateChordPreferences(settings.harmonyOverrides||[],[...replaced],Object.fromEntries(Object.keys(request.preferences).map(k=>[k,null])))}:{harmonyOverrides:updateChordPreferences(settings.harmonyOverrides||[],[...replaced],request.preferences)}):{};
    return {...preferences,mode,harmonyContexts:harmonyContextsForVoicings(settings,request,context.allChords),...(request.scope==='global'?{range:null}:{}),
      voicingOverrides:[...(settings.voicingOverrides||[]).filter(r=>!replaced.has(r.beat)),...rows.map(r=>({beat:r.beat,frets:[...r.frets]}))]};
  }
  throw Error('Onbekende harmoniebewerking.');
}

export function harmonyFunctionRows(context,{key=context.key,mode='major'}={}){
  return context.chords.map(chord=>({chord,...romanNumeral(chord.symbol,{key,mode})}));
}
export function candidateCadences(chords,{key='C',mode='major',phraseEnd=false,melody=[]}={}){
  if(chords.length<2)return [];
  const rows=chords.map(c=>({chord:c,analysis:romanNumeral(c.symbol,{key,mode})})),last=rows.at(-1),previous=rows.at(-2),a=previous.analysis.degree,b=last.analysis.degree;
  const results=[];
  const p=parseHarmonyChord(previous.chord.symbol),q=parseHarmonyChord(last.chord.symbol),third=(c,n)=>c.degrees?.some(d=>d.degree===3&&d.alter===n);
  const unaltered=previous.analysis.alter===0&&last.analysis.alter===0,dominant=unaltered&&a===5&&third(p,0),tonic=unaltered&&b===1&&(third(q,0)||third(q,-1));
  if(dominant&&tonic)results.push({label:'Authentieke beweging',detail:phraseEnd?'Mogelijk slot; controleer melodie en basligging.':'V-I; een frase-einde is nog niet bevestigd.'});
  if(unaltered&&a===4&&tonic)results.push({label:'Plagale beweging',detail:phraseEnd?'IV-I bij het gekozen frase-einde.':'IV-I; de frase bepaalt de slotwerking.'});
  if(dominant&&b===6)results.push({label:'Bedrieglijke wending',detail:'V-vi ontwijkt de verwachte I.'});
  if(last.analysis.alter===0&&b===5&&third(q,0))results.push({label:'Mogelijk halfslot',detail:phraseEnd?'De gekozen frase eindigt op V.':'Een V is geen halfslot zonder frasegrens.'});
  return results.length?results:[{label:'Geen eenvoudige slotkandidaat',detail:'Dit beperkte profiel onderzoekt V-I, IV-I, V-vi en een einde op V.'}];
}
export function namedMidi(midi){return {midi,name:pitchClassName(midi)+String(Math.floor(midi/12)-1),pitchClass:((midi%12)+12)%12};}
