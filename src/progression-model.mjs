import {builderFromScore} from './composition-model.mjs';
import {chordDuration,chordDurationBeats,splitBuilderChord,moveBuilderChord} from './chord-builder-model.mjs';
import {parseHarmonyChord,diatonicChords,pitchClassName} from './harmony-theory.mjs';
import {generateHarmonyVoicings,rankHarmonyVoicings,validateManualHarmonyVoicing} from './harmony-voicings.mjs';
import {planHarmonyConnections} from './harmony-connections.mjs';
import {materializeHarmonyEdit,voicingChordEnd} from './harmony-material.mjs';
import {arrangeScore} from './arrangement.mjs';
import {instrumentDefinition} from './instruments.mjs';
import {continueStrum,rhythmSymbol,sliceStrumming,strumChordNotes,strumPatternForDuration,validStrumming} from './strumming.mjs';
import {planGripOccurrences,summarizeGripOccurrences,skippedGripMeasuresText} from './progression-grip-impact.mjs';

const EPS=1e-7,clone=value=>structuredClone(value),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const endOf=n=>n.beat+n.duration,pc=n=>((n%12)+12)%12;
const standardTuning=[40,45,50,55,59,64];
const overlap=(n,range)=>n.beat<range.endBeat-EPS&&endOf(n)>range.startBeat+EPS;
const accompaniment=n=>(n.harmonyRole??n.role)==='accompaniment'||n.role==='harmony-connection';
const hash=value=>{let h=2166136261;for(const c of JSON.stringify(value)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return (h>>>0).toString(16);};
const contextSignature=c=>hash([c.source,c.partId,c.edited,c.settings,c.range,Boolean(c.wholePart)]);
const capacity=bar=>chordDurationBeats(bar.capacityDuration??[bar.meter[0]*4,bar.meter[1]]);
const musicOf=model=>model.bars.map(b=>({chords:b.chords.map(c=>({symbol:c.symbol,duration:chordDuration(c.duration),strumming:c.strumming,gripFrets:c.gripFrets}))}));

export const PROGRESSION_CATEGORIES=Object.freeze([
  {id:'cards',label:'Kaarten',icon:'chords',hint:'Akkoorden en hun duur in deze passage wijzigen.'},
  {id:'voice-leading',label:'Soepele grepen',icon:'harmony-voicelead',hint:'Dezelfde akkoorden, met kleine bewegingen en omkeringen.'},
  {id:'substitutions',label:'Andere kleur',icon:'harmony-substitute',hint:'Diatonische alternatieven met gedeelde tonen en verwante functie.'},
  {id:'dominants',label:'Naar een doel',icon:'harmony-cadence',hint:'Een doelakkoord voorbereiden met een dominant of ii–V.'},
  {id:'common-tone',label:'Gedeelde toon',icon:'tie',hint:'Een gemeenschappelijke toon boven de grepen laten terugkomen.'},
  {id:'pedal',label:'Vaste bas',icon:'harmony-bass',hint:'Een passende bastoon onder de akkoordroute houden.'},
  {id:'walkdowns',label:'Walkdown',icon:'harmony-walkdown',hint:'Dalende, stijgende en chromatische verbindingen vergelijken.'},
  {id:'rhythm',label:'Ritme',icon:'duration',hint:'Aanvallen verdelen, verdichten of binnen de maat vervroegen.'},
]);

function withAuthoredNotes(context){
  const {edited,settings,source,partId}=context;
  const mode=edited.options?.mode??settings?.mode;
  if(!['melody','accompaniment'].includes(mode)&&!(mode==='combined'&&edited.options?.range))return context;
  return {...context,edited:arrangeScore(source,partId,{...settings,mode:'original'})};
}

/** Explicit diagrams and overrides take priority over older materialized TAB
 * accompaniment. An ordinary melody is never treated as a saved grip. */
function configuredChordFrets(context){
  const {edited:{part},settings={}}=context;
  if(!instrumentDefinition(part).guitarCapable)return [];
  const tuning=part.tuning??standardTuning,capo=part.capo??settings.capo??0;
  const overrides=new Map((settings.voicingOverrides??[]).map(row=>[row.beat,row.frets]));
  const notes=part.notes.filter(accompaniment).sort((a,b)=>a.beat-b.beat);
  const result=[];
  let cursor=0;
  const chords=part.chords.map((chord,index)=>({chord,index})).sort((a,b)=>a.chord.beat-b.chord.beat);
  for(const [i,{chord,index}] of chords.entries()){
    const definition=parseHarmonyChord(chord.symbol);
    const authored=chord.authoredGrip;
    const direct=overrides.get(chord.beat)??(authored?.symbol===chord.symbol&&authored.capo===capo&&same(authored.tuning,tuning)?authored.frets:null);
    if(validConfiguredFrets(direct,capo)){result[index]=direct;continue;}
    if(definition.status!=='known')continue;
    const stop=Math.min(chords[i+1]?.chord.beat??Infinity,chord.duration>0?endOf(chord):Infinity);
    while(cursor<notes.length&&notes[cursor].beat<chord.beat-EPS)cursor++;
    const frets=Array(6).fill(null),tones=new Set();
    const allowed=new Set([...definition.pitchClasses,...(definition.bass==null?[]:[definition.bass])]);
    let conflict=false;
    for(let i=cursor;i<notes.length&&notes[i].beat<stop-EPS;i++){
      const note=notes[i],slot=6-(note.string??note.str);
      if(!Number.isInteger(slot)||slot<0||slot>=6||!Number.isInteger(note.fret)||note.midi!==tuning[slot]+capo+note.fret||!allowed.has(pc(note.midi)))continue;
      if(frets[slot]!==null&&frets[slot]!==note.fret){conflict=true;break;}
      frets[slot]=note.fret;
      tones.add(pc(note.midi));
    }
    if(!conflict&&tones.size>=2&&validConfiguredFrets(frets,capo))result[index]=frets;
  }
  return result;
}

function validConfiguredFrets(frets,capo){
  return Array.isArray(frets)&&frets.length===6&&frets.some(Number.isInteger)&&frets.every(fret=>fret===null||Number.isInteger(fret)&&fret>=0&&fret<=24-capo);
}

/** A section is a contiguous group of existing measure slots. Card edits
 * can replace their music while retaining the underlying form and tempo. */
export function createProgressionSession(context){
  if(!context?.source||!context.edited?.score||!context.edited?.part||context.edited.part.id!==context.partId)throw Error('Open eerst een bestaande partij.');
  const signature=contextSignature(context);
  context=withAuthoredNotes(context);
  const grid=context.edited.part.measures??context.edited.score.measures,range=context.range;
  if(!Array.isArray(grid)||!grid.length||!range||!Number.isFinite(range.startBeat)||!Number.isFinite(range.endBeat))throw Error('Selecteer eerst aaneengesloten bestaande maten.');
  const first=grid.findIndex(m=>Math.abs(m.start-range.startBeat)<EPS),last=grid.findIndex(m=>Math.abs(m.start+m.length-range.endBeat)<EPS);
  if(first<0||last<first)throw Error('Selecteer volledige bestaande maten.');
  for(let i=first+1;i<=last;i++)if(Math.abs(grid[i-1].start+grid[i-1].length-grid[i].start)>EPS)throw Error('De geselecteerde maten moeten aansluiten.');
  const score={...context.edited.score,parts:context.edited.score.parts.map(p=>p.id===context.partId?context.edited.part:p)};
  const model=builderFromScore(score,context.partId,{first,last,chordsOnly:true});
  const configured=configuredChordFrets(context);
  // builderFromScore has already followed the part's key/mode changes through
  // the first selected measure. Global ribbon context may still say C while
  // this passage is in G; legacy projects can encode minor as an Am suffix.
  const currentKey=String(model.metadata.key??context.key??''),minor=currentKey.endsWith('m');
  const declaredKey=context.source.key??context.source.parts.find(p=>p.id===context.partId)?.key??grid.slice(0,first+1).findLast(m=>m.key)?.key;
  return {version:1,signature,partId:context.partId,range:clone(range),first,last,
    key:declaredKey?currentKey.replace(/m$/,''):null,mode:minor?'minor':'major',
    model,originalModel:clone(model),configured,context:clone(context),labels:grid.slice(first,last+1).map((m,i)=>m.label??String(first+i+1))};
}

export function validateProgressionModel(session,model){
  const errors=[],bars=[],ids=new Set();
  if(!model||!Array.isArray(model.bars)||model.bars.length!==session.originalModel.bars.length)return {valid:false,errors:['De passage moet dezelfde bestaande maten houden.'],bars:[]};
  for(const [i,bar]of model.bars.entries()){
    const original=session.originalModel.bars[i],issues=[];let used=0;
    if(bar.id!==original.id||!same(bar.meter,original.meter)||!same(bar.capacityDuration,original.capacityDuration)||bar.sourceMeasureIndex!==original.sourceMeasureIndex)issues.push('Maatsoort en bestaande maatpositie blijven in deze editor vast.');
    if(!Array.isArray(bar.chords)||!bar.chords.length||bar.chords.length>128)issues.push('Gebruik 1 tot 128 akkoordkaarten per maat.');
    for(const card of bar.chords??[]){
      if(typeof card.id!=='string'||ids.has(card.id))issues.push('Iedere akkoordkaart moet een eigen identiteit hebben.');ids.add(card.id);
      try{used+=chordDurationBeats(card.duration);if(card.strumming!==undefined&&!validStrumming(card.strumming))throw Error('Een akkoordkaart heeft een ongeldig aanslagpatroon.');}catch(error){issues.push(error.message);}
      if(typeof card.symbol!=='string'||!card.symbol.trim()||card.symbol.length>180)issues.push('Vul een akkoord, R of X in.');
    }
    const max=capacity(original);if(Math.abs(used-max)>EPS)issues.push(used<max?'Deze maat is nog niet vol.':'Deze maat bevat te veel tellen.');
    bars.push({valid:!issues.length,used,capacity:max,remaining:max-used,errors:[...new Set(issues)]});errors.push(...issues.map(text=>`Maat ${session.labels[i]}: ${text}`));
  }
  return {valid:!errors.length,errors,bars};
}

export function editProgressionModel(session,model,edit){
  const next=clone(model),bar=next.bars[edit.bar],card=bar?.chords[edit.chord];
  if(edit.type==='strumming'){
    if(!card)throw Error('Kies een bestaande akkoordkaart.');
    if(edit.pattern===undefined)delete card.strumming;
    else card.strumming=strumPatternForDuration(edit.pattern,chordDurationBeats(card.duration));
  }else if(edit.type==='symbol'||edit.type==='duration'||edit.type==='grip'){
    if(!card)throw Error('Kies een bestaande akkoordkaart.');
    if(edit.type==='symbol'){
      let symbol=String(edit.value).trim();
      if(/^[rx]$/i.test(symbol))symbol=symbol.toUpperCase();
      if(symbol!==card.symbol)delete card.gripFrets;
      card.symbol=symbol;
    }else if(edit.type==='duration')card.duration=chordDuration(edit.value);
    else if(edit.value===null)delete card.gripFrets;
    else{
      if(!Array.isArray(edit.value)||edit.value.length!==6||edit.value.some(fret=>fret!==null&&(!Number.isInteger(fret)||fret<0||fret>24)))throw Error('Gebruik per snaar een fret van 0–24 of ×.');
      card.gripFrets=[...edit.value];
    }
  }else if(edit.type==='split')return splitBuilderChord(next,edit.bar,edit.chord);
  else if(edit.type==='move-chord')return moveBuilderChord(next,edit.fromBar,edit.fromChord,edit.toBar,edit.to);
  else if(edit.type==='remove'){
    if(!card)throw Error('Kies een bestaande akkoordkaart.');
    if(bar.chords.length===1){card.symbol='R';card.duration=chordDuration(capacity(bar));delete card.strumming;delete card.gripFrets;}
    else{const target=edit.chord===0?bar.chords[1]:bar.chords[edit.chord-1];target.duration=chordDuration(chordDurationBeats(target.duration)+chordDurationBeats(card.duration));bar.chords.splice(edit.chord,1);}
  }else if(edit.type==='move-bar'){
    if(!Number.isInteger(edit.from)||!Number.isInteger(edit.to)||!next.bars[edit.from]||!next.bars[edit.to])throw Error('Kies twee bestaande maatkaarten.');
    const lo=Math.min(edit.from,edit.to),hi=Math.max(edit.from,edit.to),cap=capacity(next.bars[lo]);
    if(next.bars.slice(lo,hi+1).some(b=>Math.abs(capacity(b)-cap)>EPS))throw Error('Versleep akkoordinhoud alleen tussen maten met dezelfde tijdsruimte.');
    const contents=next.bars.map(b=>b.chords);const [moved]=contents.splice(edit.from,1);contents.splice(edit.to,0,moved);next.bars.forEach((b,i)=>{b.chords=contents[i];});
  }else if(edit.type==='divide'){
    const unit=chordDurationBeats(edit.value);for(const index of edit.bars??[edit.bar]){
      const selected=next.bars[index];if(!selected)throw Error('Kies een bestaande maat.');
      const spans=[];
      for(const chord of selected.chords){
        const span=spans.at(-1),length=chordDurationBeats(chord.duration);
        if(span&&span.chord.symbol===chord.symbol&&!span.chord.strumming&&!chord.strumming&&same(span.chord.gripFrets,chord.gripFrets))span.length+=length;
        else spans.push({chord,length});
      }
      const divided=[];
      for(const {chord,length} of spans){
        let from=0;
        while(length-from>EPS){
          if(divided.length>=128)throw Error('Deze onderverdeling maakt te veel kaarten.');
          const duration=Math.min(unit,length-from),strumming=sliceStrumming(chord.strumming,from,duration);
          divided.push(from===0&&Math.abs(duration-chordDurationBeats(chord.duration))<EPS?chord:
            {...chord,id:from===0?chord.id:`progression-${next.nextId++}`,duration:chordDuration(duration),compositionContinuation:false,...(strumming?{strumming}:{})});
          from+=duration;
        }
      }
      selected.chords=divided;
    }
  }else throw Error('Deze kaartbewerking is onbekend.');
  return next;
}

export function progressionTimeline(session,model){
  const validation=validateProgressionModel(session,model);if(!validation.valid)throw Error(validation.errors[0]);
  const grid=session.context.edited.part.measures??session.context.edited.score.measures,result=[];
  model.bars.forEach((bar,index)=>{
    let beat=grid[session.first+index].start;
    for(const card of bar.chords){
      const duration=chordDurationBeats(card.duration);
      result.push({beat,duration,symbol:card.symbol,cardId:card.id,barIndex:index,
        ...(card.strumming===undefined?{}:{strumming:strumPatternForDuration(card.strumming,duration)}),...(card.gripFrets==null?{}:{gripFrets:card.gripFrets})});
      beat+=duration;
    }
  });
  return result;
}

const fixedNotes=(session,preserve=true)=>preserve?session.context.edited.part.notes.filter(n=>!accompaniment(n)&&overlap(n,session.range)):[];
function optionsFor(session,options={}){
  const part=session.context.edited.part,settings=session.context.settings??{},capo=part.capo??settings.capo??0;
  if(!instrumentDefinition(part).guitarCapable)throw Error('Kies een zessnarige gitaarpartij voor deze fysieke akkoordvoorstellen.');
  const family=options.family??settings.family??'auto';
  return {tuning:part.tuning??standardTuning,capo,maxFret:Math.min(24,capo+(settings.maxFret??24)),family,
    neckPosition:options.neckPosition??(settings.neckPosition==='auto'||settings.neckPosition==null?'auto':Number(settings.neckPosition)+capo),
    bassMode:options.bassMode??'any',strictTones:!['shell','power'].includes(family),limit:12};
}
function melodicCompatibility(session,timeline,options){
  const fixed=fixedNotes(session,options.preserveMelody!==false),before=progressionTimeline(session,session.originalModel);
  if(!fixed.length)return '';
  for(const chord of timeline){
    const d=parseHarmonyChord(chord.symbol),original=before.filter(c=>overlap(c,{startBeat:chord.beat,endBeat:endOf(chord)}));
    if(original.length&&original.every(c=>c.symbol===chord.symbol))continue;
    for(const note of fixed.filter(n=>overlap(n,{startBeat:chord.beat,endBeat:endOf(chord)})))
      if(d.status==='known'&&!d.pitchClasses.includes(pc(note.midi)))return 'Een melodietoon past niet in dit vervangende akkoord. Kies een akkoord dat de melodie ondersteunt.';
  }
  return '';
}

function realize(session,timeline,options={},seed=0,targetCardId,replaceNotes=false){
  const physical=optionsFor(session,options),fixed=fixedNotes(session,options.preserveMelody!==false);
  const reason=replaceNotes?'':melodicCompatibility(session,timeline,options);
  if(reason)throw Error(reason);
  const open=physical.tuning.map(pitch=>pitch+physical.capo).reverse(),maxFret=physical.maxFret-physical.capo;
  const before=session.context.edited.part.notes.filter(n=>n.beat<(timeline[0]?.beat??session.range.startBeat)-EPS&&accompaniment(n));
  let previous=before.length?before.filter(n=>Math.abs(n.beat-before.at(-1).beat)<EPS):null;
  const rows=[],notes=[],cache=new Map(),omissions=new Set(),alternateGrips=new Set();
  for(const [index,chord]of timeline.entries()){
    const definition=parseHarmonyChord(chord.symbol);
    const row={beat:chord.beat,...(replaceNotes?{replaceNotes}:{})};
    if(definition.status==='none'){
      rows.push({...row,frets:Array(physical.tuning.length).fill(null)});
      if(rhythmSymbol(chord.symbol)==='mute')notes.push(...strumChordNotes([],chord,endOf(chord),{open,maxFret}).map(note=>({...note,role:'accompaniment'})));
      continue;
    }
    if(definition.status!=='known')throw Error(`Kies eerst de concrete tonen van ${chord.symbol}. De bron blijft bewaard.`);
    const held=fixed.filter(n=>overlap(n,{startBeat:chord.beat,endBeat:endOf(chord)}));
    const bassStrings=chord.strumming?.bassStrings,physicalForChord={...physical,bassStrings};
    const cacheKey=JSON.stringify([chord.symbol,previous?.map(n=>[n.midi,n.string??n.str,n.fret]),held.length?chord.duration:null,held.map(n=>[n.midi,n.string??n.str,n.fret,n.beat-chord.beat,n.duration]),options.commonMidi,options.pedalMidi,bassStrings]);
    let result=cache.get(cacheKey);
    if(!result){
      const settings={...physicalForChord,symbol:chord.symbol,previous,fixedNotes:held,startBeat:chord.beat,endBeat:endOf(chord),...(options.commonMidi!=null?{topVoice:options.commonMidi}:{}),...(options.pedalMidi!=null?{melody:options.pedalMidi}:{})};
      result=rankHarmonyVoicings(generateHarmonyVoicings(settings),{genre:options.genre??'any'});
      if(replaceNotes&&!result.candidates.length&&options.gripMode!=='manual'){
        const alternate=rankHarmonyVoicings(generateHarmonyVoicings({...settings,family:'auto',strictTones:false}),{genre:options.genre??'any'});
        if(alternate.candidates.length)result={...alternate,usedAlternate:true};
      }
      if(options.pedalMidi!=null)result={...result,candidates:result.candidates.filter(c=>c.bass===options.pedalMidi),reason:'Geen greep met deze exact gelijke bastoon binnen de beschikbare voorbeelden.'};
      cache.set(cacheKey,result);
    }
    if(targetCardId&&chord.cardId===targetCardId)return result;
    let selected=result.candidates[index===0?Math.min(seed,result.candidates.length-1):0],usedAlternate=result.usedAlternate;
    if(options.gripMode!=='smart'&&chord.gripFrets&&definition.status==='known'){
      const checked=validateManualHarmonyVoicing(chord.gripFrets,{...physicalForChord,symbol:chord.symbol,previous,fixedNotes:held,startBeat:chord.beat,endBeat:endOf(chord)});
      if(!checked.candidate){
        // Keep an earlier conflicting personal grip from blocking suggestions
        // for a later card. Commit still validates the entire chosen route.
        if(!targetCardId)throw Error(`${chord.symbol}: ${checked.error}`);
      }else{selected=checked.candidate;usedAlternate=false;}
    }
    if(!selected)throw Error(replaceNotes?`Geen speelbare greep gevonden voor ${chord.symbol}. Kies een andere greep of pas het akkoord aan.`:result.reason||'Geen speelbare greep met deze vaste melodie en halsvoorkeur.');
    if(usedAlternate)alternateGrips.add(chord.symbol);
    if(selected.omittedDegrees?.length)omissions.add(`${chord.symbol}: ${selected.omittedDegrees.join(', ')} niet in de gitaar.`);
    rows.push({...row,frets:clone(selected.frets),...(usedAlternate?{usedAlternate:true}:{})});previous=selected.notes;
    continueStrum(notes,timeline[index-1],chord,endOf(chord));
    notes.push(...strumChordNotes(selected.notes,chord,endOf(chord),{open,root:definition.root,maxFret,bassStrings}).map(note=>({...note,role:'accompaniment'})));
  }
  const notices=alternateGrips.size?[`Andere greepstijl gebruikt voor ${[...alternateGrips].join(', ')}.`]:[];
  return {rows,notes,omissions:[...omissions],notices};
}

export function progressionGripOptions(session,model,options,cardId){
  const timeline=progressionTimeline(session,model);
  const chosen=timeline.find(chord=>chord.cardId===cardId);
  if(!chosen||parseHarmonyChord(chosen.symbol).status!=='known')throw Error('Vul eerst een herkenbaar akkoord in.');
  const local=timeline.filter(chord=>chord.barIndex===chosen.barIndex);
  return realize(session,local,{...options,preserveMelody:false},0,cardId,true);
}

function gripName(symbol,definition=parseHarmonyChord(symbol)){
  return definition.status==='known'?JSON.stringify([definition.rootName,[...definition.formula].sort(),definition.bassName]):`other:${String(symbol).trim()}`;
}

function addGripOccurrence(groups,symbol,occurrence){
  const definition=parseHarmonyChord(symbol);
  if(definition.status==='none')return;
  const id=gripName(symbol,definition);
  if(!groups.has(id))groups.set(id,{id,symbol,definition,occurrences:[]});
  groups.get(id).occurrences.push({symbol,...occurrence});
}

function cardMeasureIndices(model,selected){
  if(!Array.isArray(selected)||selected.some(i=>!Number.isInteger(i)||!model.bars[i]))throw Error('Kies bestaande maatkaarten.');
  return selected.length?[...new Set(selected)].sort((a,b)=>a-b):model.bars.map((_,i)=>i);
}

/** Use actual cards as the gallery index, including a pending chord rename
 * and a harmony carried into the first loaded measure. */
export function arrangementCardGripGroups(session,model,selected=[]){
  const part=session.context.edited.part,grid=part.measures??session.context.edited.score.measures,groups=new Map();
  for(const i of cardMeasureIndices(model,selected)){
    let beat=grid[session.first+i].start;
    for(const card of model.bars[i].chords){
      const endBeat=beat+chordDurationBeats(card.duration);
      const source=part.chords[card.sourceChordIndex];
      const configuredFrets=card.gripFrets??(source?.symbol===card.symbol?session.configured[card.sourceChordIndex]:undefined);
      addGripOccurrence(groups,card.symbol,{beat,endBeat,bassStrings:card.strumming?.bassStrings,configuredFrets});
      beat=endBeat;
    }
  }
  return [...groups.values()];
}

/** A replacement is applied to every occurrence of that name in the part. */
export function arrangementGripGroups(context){
  context=withAuthoredNotes(context);
  const part=context.edited.part,grid=part.measures??context.edited.score.measures;
  const end=grid.at(-1).start+grid.at(-1).length;
  const configured=configuredChordFrets(context);
  const sourceIndex=new Map(part.chords.map((chord,index)=>[chord,index]));
  const chords=[...part.chords].sort((a,b)=>a.beat-b.beat);
  const groups=new Map();
  for(const [i,chord] of chords.entries()){
    const endBeat=Math.min(voicingChordEnd(chord,chords[i+1]?.beat,end),Number.isFinite(chord.duration)?endOf(chord):Infinity);
    const sameBeat=nearBeat(chord.beat,chords[i-1]?.beat)||nearBeat(chord.beat,chords[i+1]?.beat);
    addGripOccurrence(groups,chord.symbol,{beat:chord.beat,endBeat,bassStrings:chord.strumming?.bassStrings,duplicate:sameBeat,configuredFrets:configured[sourceIndex.get(chord)]});
  }
  return [...groups.values()];
}

/** Use the same onsets for the review and the committed change. Only names on
 * the loaded cards qualify, even when the whole-part option is chosen. */
export function arrangementGripApplicationGroups(context,session,model,cardMeasures=[],scope='cards'){
  if(!['cards','part'].includes(scope))throw Error('Kies of de grepen voor de maatkaarten of de hele gitaarpartij gelden.');
  const cardGroups=arrangementCardGripGroups(session,model,cardMeasures);
  const partGroups=new Map(arrangementGripGroups(context).map(group=>[group.id,group.occurrences]));
  const grid=context.edited.part.measures??context.edited.score.measures;
  const intervals=[];
  for(const index of cardMeasureIndices(model,cardMeasures)){
    const bar=grid[session.first+index];
    const end=bar.start+bar.length;
    const previous=intervals.at(-1);
    if(previous&&nearBeat(previous.end,bar.start))previous.end=end;
    else intervals.push({start:bar.start,end});
  }
  return cardGroups.map(group=>{
    const onsets=partGroups.get(group.id)??[];
    let index=0;
    const occurrences=scope==='part'?onsets:onsets.flatMap(occurrence=>{
      while(intervals[index]&&intervals[index].end<=occurrence.beat+EPS)index++;
      const interval=intervals[index];
      return interval&&occurrence.beat>=interval.start-EPS?[{...occurrence,endBeat:Math.min(occurrence.endBeat,interval.end)}]:[];
    });
    return {...group,occurrences};
  });
}

function nearBeat(a,b){return Math.abs(a-b)<EPS;}

export function arrangementGripSuggestions(context,group,options={}){
  if(!group.occurrences.length)return {...group,candidates:[],reason:'Binnen dit bereik begint geen inzet van dit akkoord. Kies de maat waarin het akkoord begint of gebruik Alle gelijknamige inzetten.'};
  if(group.definition.status!=='known')return {...group,candidates:[],reason:group.definition.status==='ambiguous'?'Kies eerst de concrete gewijzigde tonen van dit akkoord.':'Deze akkoordnaam heeft nog geen herkenbare opbouw.'};
  const physical=optionsFor({context},options);
  const plan=rankHarmonyVoicings(generateHarmonyVoicings({...physical,symbol:group.symbol,limit:36}),{genre:options.genre});
  const existing=new Map();
  for(const occurrence of group.occurrences){
    const frets=occurrence.configuredFrets;
    if(!validConfiguredFrets(frets,physical.capo))continue;
    const key=JSON.stringify(frets);
    if(existing.has(key)){existing.get(key).configuredCount++;continue;}
    const notes=frets.flatMap((fret,i)=>fret===null?[]:[{string:6-i,fret,midi:physical.tuning[i]+physical.capo+fret}]);
    const bass=Math.min(...notes.map(note=>note.midi));
    const bassName=pitchClassName(bass,{preferFlats:!/[#♯]/.test(group.symbol)})+(Math.floor(bass/12)-1);
    existing.set(key,{frets,notes,bass,bassName,configuredCount:1});
  }
  const proposed=plan.candidates.filter(grip=>!existing.has(JSON.stringify(grip.frets))).slice(0,6);
  return {...group,reason:plan.reason,candidates:[...existing.values(),...proposed]};
}

function arrangementGripRules(physical,custom){
  return custom?{...physical,family:'auto',strictTones:false}:physical;
}

export function validateArrangementCustomGrip(context,group,frets,options={}){
  const physical=arrangementGripRules(optionsFor({context},options),true);
  return validateManualHarmonyVoicing(frets,{...physical,symbol:group.symbol});
}

export function arrangementGripReview(context,groups,choices,options={},mode='notes'){
  const physical=optionsFor({context},options);
  const grid=context.edited.part.measures??context.edited.score.measures;
  const details=new Map();
  const rows=groups.flatMap(group=>{
    const choice=choices.get(group.id);
    if(!choice)return [];
    const rules=arrangementGripRules(physical,choice.custom===true);
    const planned=planGripOccurrences(group,choice.frets,rules,mode);
    details.set(group.id,summarizeGripOccurrences(planned,grid));
    return planned;
  });
  return {...summarizeGripOccurrences(rows,grid),details};
}

export function arrangementGripImpact(context,groups,choices,options={},mode='notes'){
  const {played,diagrams}=arrangementGripReview(context,groups,choices,options,mode);
  return {played,diagrams};
}

export function contextWithMaterializedProgression(context,material){
  if(!material?.changed)return withAuthoredNotes(context);
  return {...context,source:material.score,settings:material.settings,edited:arrangeScore(material.score,context.partId,material.settings)};
}

function materializeProgressionVoicings(context,request){
  const {settings,edited}=context,part=edited.part;
  if(!settings?.voicingOverrides?.length)return materializeHarmonyEdit({...context,request});
  // Materialization clears settings-based overrides. Keep an untouched grip's
  // diagram and bake its playback only where it previously sounded.
  const overrides=new Map(settings.voicingOverrides.map(row=>[row.beat,row.frets]));
  const replaced=new Set(request.rows.map(row=>row.beat));
  const tuning=part.tuning??standardTuning,capo=part.capo??settings.capo??0;
  const grid=part.measures??edited.score.measures,end=grid.at(-1).start+grid.at(-1).length;
  const mode=settings.mode,beginning=settings.range?.startBeat??0,limit=settings.range?.endBeat??end;
  const rows=request.mode==='accompaniment'?request.rows.map(row=>({...row,replaceNotes:true})):[...request.rows];
  const chords=part.chords.map((chord,index)=>{
    const frets=overrides.get(chord.beat);
    if(replaced.has(chord.beat)||!validConfiguredFrets(frets,capo))return chord;
    const pending=chord.strummingMaterialized===false;
    const active=mode==='original'?pending:['accompaniment','combined'].includes(mode)&&chord.beat>=beginning-EPS;
    const nextBeat=part.chords[index+1]?.beat;
    const stop=Math.min(voicingChordEnd(chord,nextBeat,mode==='original'?end:limit),pending&&chord.duration>0?endOf(chord):Infinity);
    if(active&&stop>chord.beat+EPS&&!nearBeat(chord.beat,part.chords[index-1]?.beat)){
      rows.push({beat:chord.beat,endBeat:stop,frets,replaceNotes:mode==='accompaniment'});
    }
    return {...chord,authoredGrip:{symbol:chord.symbol,frets,tuning,capo}};
  });
  rows.sort((a,b)=>a.beat-b.beat);
  return materializeHarmonyEdit({...context,edited:{...edited,part:{...part,chords}},request:{...request,rows,mode:'combined'}});
}

function applyArrangementGripChoices(context,request,applicationGroups){
  const choices=request.choices;
  if(!Array.isArray(choices))throw Error('Kies bestaande akkoordgrepen.');
  const mode=request.applyMode??'notes';
  if(!['notes','diagrams'].includes(mode))throw Error('Kies noten vervangen of alleen diagrammen.');
  if(!choices.length)return {score:context.source,settings:context.settings,partId:context.partId,changed:Boolean(request.passage),label:'Eerder ingestelde grepen behouden'};
  const physical=optionsFor({context},request.options);
  const groups=new Map(applicationGroups.filter(group=>group.occurrences.length).map(group=>[group.id,group]));
  if(choices.length>groups.size)throw Error('Kies bestaande akkoordgrepen.');
  const seen=new Set(),byBeat=new Map(),planned=[];
  for(const {id,frets,custom} of choices){
    const group=groups.get(id);
    if(!group||seen.has(id))throw Error('Kies iedere bestaande akkoordnaam één keer.');
    seen.add(id);
    const rules=arrangementGripRules(physical,custom===true);
    const checked=validateManualHarmonyVoicing(frets,{...rules,symbol:group.symbol});
    if(!checked.candidate)throw Error(checked.error);
    planned.push(...planGripOccurrences(group,checked.candidate.frets,rules,mode));
    for(const occurrence of group.occurrences){
      if(!byBeat.has(occurrence.beat))byBeat.set(occurrence.beat,new Map());
      byBeat.get(occurrence.beat).set(id,{symbol:occurrence.symbol,frets:checked.candidate.frets,tuning:physical.tuning,capo:physical.capo});
    }
  }
  const played=planned.filter(row=>row.replaceNotes).map(({occurrence:{beat,endBeat},frets})=>({beat,endBeat,frets,replaceNotes:true}));
  played.sort((a,b)=>a.beat-b.beat);
  const realized=played.length?materializeProgressionVoicings(context,{kind:'voicings',rows:played,mode:'combined'}):{score:clone(context.source),settings:context.settings,partId:context.partId};
  const part=realized.score.parts.find(row=>row.id===context.partId);
  const effectiveById=new Map(context.edited.part.chords.map(chord=>[chord.editId,chord]));
  for(const [i,chord] of part.chords.entries()){
    const effective=played.length?chord:effectiveById.get(`chord:${i}`)??chord;
    const grip=byBeat.get(effective.beat)?.get(gripName(effective.symbol));
    if(grip)chord.authoredGrip=clone(grip);
  }
  const settings={...realized.settings};
  if(!settings.chordGripDisplay||settings.chordGripDisplay==='none')settings.chordGripDisplay='inline';
  if(settings.showChords===false)settings.showChords=true;
  const gripImpact=summarizeGripOccurrences(planned,context.edited.part.measures??context.edited.score.measures);
  const {diagrams,skippedMeasures}=gripImpact;
  const counts=`${played.length} met nieuwe noten · ${diagrams} alleen diagram`;
  const skipped=skippedMeasures.length?` · Overgeslagen voor noten: ${skippedMeasures.length===1?'maat':'maten'} ${skippedGripMeasuresText(skippedMeasures)}`:'';
  return {...realized,settings,changed:true,label:`Grepen ingesteld · ${counts}${skipped}`,gripImpact,affectedChordBeats:[...byBeat.keys()].sort((a,b)=>a-b)};
}

function changedTimeline(session,timeline){
  const music=rows=>rows.map(({beat,duration,symbol,strumming,gripFrets})=>({beat,duration,symbol,strumming,gripFrets}));
  return !same(music(timeline),music(progressionTimeline(session,session.originalModel)));
}
const functionGroup=degree=>[1,3,6].includes(degree)?'tonic':[2,4].includes(degree)?'predominant':[5,7].includes(degree)?'dominant':null;
function variantsFor(session,category,timeline,options){
  const variants=[],add=(id,label,chords,explanation,extra={})=>variants.push({id,label,timeline:clone(chords),explanation,...extra});
  if(category==='cards')add('cards','Mijn akkoordkaarten',timeline,'De akkoorden vervangen de noten van de gitaar binnen de geladen maten.');
  if(category==='voice-leading')for(let seed=0;seed<3;seed++)add('voice-'+seed,seed?'Andere beginligging '+(seed+1):'Kleine bewegingen',timeline,'De akkoordopbouw blijft gelijk. Omkeringen veranderen de laagste gitaarnoot; een externe bas kan de ensemblebas bepalen.',{seed});
  if(category==='substitutions'){
    if(!session.key)throw Error('Kies eerst de toonsoort; diatonische vervanging hangt van die context af.');
    if(new Set(session.model.bars.map(b=>b.key).filter(Boolean)).size>1)throw Error('Selecteer voor diatonische vervanging een passage binnen één toonsoort.');
    const palette=diatonicChords(session.key,session.mode==='minor'?'minor':'major');
    for(const [index,chord]of timeline.entries()){
      const d=parseHarmonyChord(chord.symbol),old=palette.find(c=>c.pitchClasses.length===d.pitchClasses.length&&c.pitchClasses.every(p=>d.pitchClasses.includes(p)));
      if(!old)continue;
      for(const replacement of palette){if(replacement.symbol===chord.symbol||functionGroup(replacement.degree)!==functionGroup(old.degree)||replacement.pitchClasses.filter(p=>d.pitchClasses.includes(p)).length<2)continue;
        const changed=clone(timeline);changed[index].symbol=replacement.symbol;
        add('sub-'+index+'-'+replacement.degree,chord.symbol+' → '+replacement.symbol,changed,'Twee gedeelde tonen en een verwante tonale functie. Dit is een voorstel, geen bewijs dat de vervanging bij iedere stijl of melodie past.');
      }
    }
  }
  if(category==='dominants')for(let index=0;index<timeline.length-1;index++){
    const current=timeline[index],target=timeline[index+1],d=parseHarmonyChord(target.symbol);if(d.status!=='known'||current.duration<1-EPS||!d.pitchClasses.includes(pc(d.root+7))||![3,4].some(third=>d.pitchClasses.includes(pc(d.root+third))))continue;
    const minor=d.pitchClasses.includes(pc(d.root+3))&&!d.pitchClasses.includes(pc(d.root+4));
    const dominant=pitchClassName(pc(d.root+7),{preferFlats:!target.symbol.includes('#')})+'7';
    const split=current.duration/2,chain=[{...current,duration:split},{...current,beat:current.beat+split,duration:current.duration-split,symbol:dominant}];
    add('v-'+index,dominant+' → '+target.symbol,[...timeline.slice(0,index),...chain,...timeline.slice(index+1)],'De laatste helft van het voorbereidingsakkoord wordt V7 van het volgende doel. Het doel houdt zijn oorspronkelijke inzet.');
    if(current.duration>=2-EPS){const ii=pitchClassName(pc(d.root+2),{preferFlats:!target.symbol.includes('#')})+(minor?'m7b5':'m7');
      add('ii-v-'+index,ii+' · '+dominant+' → '+target.symbol,[...timeline.slice(0,index),{...current,symbol:ii,duration:split},{...current,beat:current.beat+split,duration:current.duration-split,symbol:dominant},...timeline.slice(index+1)],'ii–V bereidt het bestaande doel voor binnen dezelfde tijd. Bij een mineurdoel is ii halfverminderd. Tijdelijke dominantwerking is geen automatische modulatie.');}
  }
  if(category==='common-tone'||category==='pedal'){
    const definitions=timeline.map(c=>parseHarmonyChord(c.symbol));if(definitions.some(d=>d.status!=='known'))throw Error('Deze vergelijking vraagt concrete akkoorden in de hele passage.');
    const shared=definitions[0].pitchClasses.filter(p=>definitions.every(d=>d.pitchClasses.includes(p)));
    if(!shared.length)throw Error('Deze akkoorden delen geen toon. Er wordt geen willekeurige pedaaltoon toegevoegd.');
    for(const tone of shared){const name=definitions[0].degrees.find(t=>t.pitchClass===tone)?.name??pitchClassName(tone);
      if(category==='pedal')for(const midi of [40+pc(tone-4),52+pc(tone-4)])add('pedal-'+midi,'Vaste bas '+name+Math.floor(midi/12-1),timeline.map(c=>({...c,symbol:c.symbol.replace(/\/[A-G][#b♯♭]*$/,'')+'/'+name})),'Deze bas blijft exact op dezelfde toonhoogte en is een akkoordtoon van iedere klank. De bas wordt bij iedere greep opnieuw aangeslagen; een aangehouden pedaal met dissonanten vraagt verdere stemvoering.',{bassMode:'root',pedalMidi:midi});
      else for(const midi of [60+tone,72+tone])add('common-'+midi,name+' als boventoon',timeline,'Dezelfde klinkende boventoon keert terug. Een aangehouden of onafhankelijke stem wordt alleen bedoeld als de noten zo genoteerd zijn.',{commonMidi:midi});
    }
  }
  if(category==='rhythm'){
    for(const [unit,label]of [[1,'Kwartaanvallen'],[.5,'Achtste-aanvallen']]){
      const divided=[];for(const chord of timeline){let beat=chord.beat,remaining=chord.duration;while(remaining>EPS){const duration=Math.min(unit,remaining);divided.push({...chord,beat,duration});beat+=duration;remaining-=duration;}}
      if(divided.length<=512)add('pulse-'+unit,label,divided,'Alleen de begeleidingsaanvallen veranderen. Akkoordgrenzen en melodieritme blijven behouden.');
    }
    const merged=[];for(const c of timeline){const prev=merged.at(-1);if(prev&&prev.symbol===c.symbol&&Math.abs(endOf(prev)-c.beat)<EPS&&prev.barIndex===c.barIndex)prev.duration+=c.duration;else merged.push(clone(c));}
    add('long','Langere klanken',merged,'Aangrenzende gelijke akkoorden binnen dezelfde maat worden één langere klank.');
    const anticipated=clone(timeline);let changed=false;
    for(let i=1;i<anticipated.length;i++){const prev=anticipated[i-1],current=anticipated[i],bar=session.model.bars[current.barIndex];if(current.barIndex!==prev.barIndex||bar.meter[1]!==4||current.symbol===prev.symbol||prev.duration<1-EPS)continue;prev.duration-=.5;current.beat-=.5;current.duration+=.5;changed=true;}
    if(changed)add('anticipate','Halve tel eerder',anticipated,'Een bestaande wissel binnen een eenvoudige kwartmaat komt een achtste eerder. Geen wissel gaat over een maat- of selectiegrens.');
  }
  return variants.slice(0,16);
}

const serialOptions=options=>Object.fromEntries(Object.entries(options).filter(([key])=>['preserveMelody','genre','family','neckPosition','bassMode','commonMidi','connectionKind','allowChromatic','gripMode','revoice'].includes(key)));
function requestFor(session,category,model,options,variant){return {kind:'progression',version:1,signature:session.signature,range:clone(session.range),category,model:clone(model),options:serialOptions(options),variantId:variant.id};}

/** Finite, inspectable examples rather than an unbounded claim to all musical
 * possibilities. Every enabled choice has already passed full materialization. */
export function proposeProgressions(session,category='cards',options={}){
  if(!PROGRESSION_CATEGORIES.some(c=>c.id===category))throw Error('Kies eerst een bewerking.');
  const cards=category==='cards',model=options.model??session.model,timeline=progressionTimeline(session,model),baseOptions={preserveMelody:true,...serialOptions(options),...(cards?{preserveMelody:false}:{})};
  const result={category,original:{id:'original',label:'Geen wijziging',request:requestFor(session,category,model,baseOptions,{id:'original'}),enabled:true,changed:false},candidates:[],rejected:[],coverage:'Beperkte, concrete voorbeelden binnen de geselecteerde maten; geen volledige opsomming van alle muziek.'};
  if(category!=='cards'&&(session.last-session.first>=64||session.range.endBeat-session.range.startBeat>256)){
    result.rejected.push({reason:'Kies voor dit voorstel een passage van maximaal 64 maten en 256 kwarttellen.'});
    return result;
  }
  if(cards&&session.context.wholePart&&baseOptions.revoice!==true&&!progressionChanged(session,model))return result;
  let variants;
  try{
    if(category==='walkdowns'){
      const planned=planHarmonyConnections({...optionsFor(session,baseOptions),chords:timeline,notes:session.context.edited.part.notes.map(n=>({...n,role:n.role??n.harmonyRole})),kind:baseOptions.connectionKind??'walkdown',key:session.key??'C',keyMode:session.mode,genre:baseOptions.genre??'any',preserveMelody:baseOptions.preserveMelody!==false,allowChromatic:baseOptions.allowChromatic!==false,...session.range,limit:12});
      variants=planned.candidates.map(c=>({id:c.id,label:c.label,explanation:c.explanation,connection:c,timeline:c.chords??timeline}));
      if(!variants.length)result.rejected.push({label:'Baslijn',reason:planned.reason||planned.reasons?.join(' ')||'Geen fysieke verbinding gevonden binnen deze passage en voorwaarden.'});
    }else variants=variantsFor(session,category,timeline,baseOptions);
  }catch(error){result.rejected.push({label:PROGRESSION_CATEGORIES.find(c=>c.id===category).label,reason:error.message});variants=[];}
  const seen=new Set();
  for(const variant of variants){
    try{
      const realized=variant.connection?null:realize(session,variant.timeline,{...baseOptions,...variant},variant.seed??0,undefined,cards);
      const key=hash([variant.timeline,realized?.rows,variant.connection?.notes]);if(seen.has(key))continue;seen.add(key);
      const candidate={...variant,notices:realized?.notices??[],explanation:[variant.explanation,...(realized?.omissions??[])].filter(Boolean).join(' '),request:requestFor(session,category,model,baseOptions,variant),rows:realized?.rows,notes:realized?.notes??variant.connection.notes,enabled:true,changed:true};
      candidate.material=materializeResolved(session,candidate,baseOptions);candidate.changed=candidate.material.changed;
      result.candidates.push(candidate);
    }catch(error){result.rejected.push({id:variant.id,label:variant.label,reason:error.message});}
  }
  return result;
}

function replaceScopedChords(existing,timeline,range,total,{addBoundary=true}={}){
  const ordered=[...existing].sort((a,b)=>a.beat-b.beat),result=[];
  for(const [i,chord]of ordered.entries()){
    const stop=Math.min(total,ordered[i+1]?.beat??total,Number.isFinite(chord.duration)?endOf(chord):total);
    if(chord.beat>=range.endBeat-EPS||stop<=range.startBeat+EPS){result.push(clone(chord));continue;}
    if(chord.beat<range.startBeat-EPS)result.push({...clone(chord),duration:range.startBeat-chord.beat});
    if(stop>range.endBeat+EPS)result.push({...clone(chord),beat:range.endBeat,duration:stop-range.endBeat,eventId:undefined});
  }
  // applyVoicings consumes existing onsets. A silent endpoint prevents the last
  // new grip sustaining beyond this section when the source had a harmony gap.
  if(addBoundary&&range.endBeat<total-EPS&&!result.some(c=>Math.abs(c.beat-range.endBeat)<EPS))result.push({beat:range.endBeat,symbol:'N.C.',duration:Math.min(total,...ordered.filter(c=>c.beat>range.endBeat).map(c=>c.beat))-range.endBeat,progressionBoundary:true});
  return [...result,...timeline.map(({beat,duration,symbol,strumming})=>({beat,duration,symbol,...(strumming===undefined?{}:{strumming}),harmonySource:'proposal'}))].sort((a,b)=>a.beat-b.beat);
}

function materializeResolved(session,candidate,options,{keepExistingNotes=false}={}){
  const context=session.context;if(candidate.id==='original')return {score:context.source,settings:context.settings,partId:context.partId,label:'Geen wijziging',changed:false};
  if(candidate.connection){
    if(candidate.connection.newHarmony){const reason=melodicCompatibility(session,candidate.timeline,options);if(reason)throw Error(reason);}
    return {...materializeHarmonyEdit({...context,request:{kind:'connection',candidate:candidate.connection,preserveMelody:options.preserveMelody!==false}}),label:candidate.label};
  }
  const validation=validateProgressionModel(session,candidate.request.model);if(!validation.valid)throw Error(validation.errors[0]);
  // Candidate frets pass the same solver constraints used for the displayed
  // example, including held melody strings and all written chord tones.
  const fixed=fixedNotes(session,options.preserveMelody!==false),physical=optionsFor(session,options);
  for(const [i,chord]of candidate.timeline.entries())if(parseHarmonyChord(chord.symbol).status!=='none'){
    const {frets,replaceNotes,usedAlternate}=candidate.rows[i],held=replaceNotes?[]:fixed.filter(n=>overlap(n,{startBeat:chord.beat,endBeat:endOf(chord)}));
    const checked=validateManualHarmonyVoicing(frets,{...physical,...(usedAlternate?{family:'auto',strictTones:false}:{}),bassStrings:chord.strumming?.bassStrings,symbol:chord.symbol,fixedNotes:held,startBeat:chord.beat,endBeat:endOf(chord),...(candidate.commonMidi!=null?{topVoice:candidate.commonMidi}:{}),...(candidate.pedalMidi!=null?{melody:candidate.pedalMidi}:{})});
    if(!checked.candidate)throw Error(checked.error);
    if(candidate.pedalMidi!=null&&checked.candidate.bass!==candidate.pedalMidi)throw Error('De vaste bastoon moet op exact dezelfde toonhoogte blijven.');
  }
  const edited=clone(context.edited),grid=edited.part.measures??edited.score.measures,total=grid.at(-1).start+grid.at(-1).length;
  const cards=candidate.request.category==='cards';
  edited.part.chords=replaceScopedChords(edited.part.chords,candidate.timeline,session.range,total,{addBoundary:!cards});
  const rows=cards?candidate.rows.map((row,index)=>({...row,endBeat:endOf(candidate.timeline[index])})):candidate.rows;
  if(cards){
    const tuning=edited.part.tuning??standardTuning,capo=edited.part.capo??context.settings.capo??0;
    const retained=new Map(candidate.timeline.flatMap((chord,index)=>chord.gripFrets&&same(chord.gripFrets,rows[index].frets)?[[chord.beat,chord.gripFrets]]:[]));
    for(const chord of edited.part.chords){
      const frets=retained.get(chord.beat);
      if(frets)chord.authoredGrip={symbol:chord.symbol,frets,tuning,capo};
    }
  }
  const request={kind:'voicings',rows,mode:options.preserveMelody!==false?'combined':'accompaniment',
    ...(keepExistingNotes?{keepExistingNotes:true,range:session.range}:{})};
  const result=cards?materializeProgressionVoicings({...context,edited},request):materializeHarmonyEdit({...context,edited,request});
  const operation=result.score.noteCompositionEdits?.operations.at(-1);if(operation)operation.progression={category:candidate.request.category,id:candidate.id,range:clone(session.range),label:candidate.label};
  return {...result,label:candidate.label};
}

/** Apply and audition use this same entry point. Recompute against the current
 * snapshot, never trust a stale dialog or a client-supplied fret array. The
 * caller records this complete result as ONE normal undoable composition edit. */
export function materializeProgressionProposal(context,request,{keepExistingNotes=false}={}){
  const session=createProgressionSession(context);
  if(!request||!['progression','arrangement-grips'].includes(request.kind)||request.version!==1||request.signature!==session.signature||!same(request.range,session.range))throw Error('De muziek is intussen gewijzigd. Open de passage opnieuw.');
  if(request.kind==='arrangement-grips'){
    if(request.passage?.kind&&request.passage.kind!=='progression')throw Error('Kies een geldig kaartvoorstel voor de passage.');
    const material=request.passage?materializeProgressionProposal(context,request.passage,{keepExistingNotes:request.applyMode==='diagrams'}):null;
    const model=request.passage?.model??session.originalModel;
    const target=contextWithMaterializedProgression(context,material);
    const applicationGroups=request.cardMeasures===undefined&&request.scope===undefined
      ?arrangementGripGroups(target)
      :arrangementGripApplicationGroups(target,session,model,request.cardMeasures,request.scope??'part');
    return applyArrangementGripChoices(target,request,applicationGroups);
  }
  if(request.variantId==='original')return materializeResolved(session,{id:'original'},{});
  const options={...request.options,model:request.model},results=proposeProgressions(session,request.category,options),candidate=results.candidates.find(c=>c.id===request.variantId);
  if(!candidate)throw Error(results.rejected.find(c=>c.id===request.variantId)?.reason??results.rejected[0]?.reason??'Dit voorstel past niet meer bij deze passage.');
  return keepExistingNotes&&request.category==='cards'?materializeResolved(session,candidate,options,{keepExistingNotes}):candidate.material;
}

export function progressionChanged(session,model){return !same(musicOf(model),musicOf(session.originalModel));}
