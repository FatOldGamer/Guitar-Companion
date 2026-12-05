import { NAVIGATION_MODES, navigationCommand, validateFineOffset, validatePerformanceOrder } from './navigation.mjs';
import { createInstrumentPlayer } from './instrument-audio.mjs';
import { playbackPreset,instrumentDefinition,instrumentPlaybackPreset } from './instruments.mjs';
import { practiceTempoPoints, scoreTempoPoints, tempoAt, tempoSeconds, tempoBeatAtSeconds } from './tempo-model.mjs';
import { performedNoteExpression } from './note-expression.mjs';
import { practiceExpressionEvents } from './practice-expression-events.mjs';
import { applyPracticeHairpins } from './practice-tone-effects.mjs';
import { applyTempoLadder, createPracticeRoundClock, tempoLadderSettings } from './practice-tempo-ladder.mjs';

const EPS = 1e-7;
const MAX_BARS = 10000;
const MAX_ANALYSIS_EVENTS = 24000;
const MAX_MATERIALIZED_REPEATS = 12;
const MATERIALIZED_EVENT_BUDGET = 24000;
const MAX_ATTEMPTS = 30;
const clip = (value, low, high) => Math.min(high, Math.max(low, value));
const near = (a, b) => Math.abs(a-b) < EPS;
const sortedPitches = pitches => [...new Set(pitches)].sort((a,b) => a-b);
const pitchClass = midi => (midi % 12 + 12) % 12;
const pitchHz = midi => 440 * 2 ** ((midi - 69) / 12);

function sourcePart(score, id) {
  const part = id == null ? score?.parts?.[0] : score?.parts?.find(candidate => candidate.id === id);
  if (!part) throw new Error('Kies eerst een partij om te oefenen.');
  return part;
}

function timingForPart(score,part){
  if(!part.independent&&!part.tempo&&!part.tempoMap&&!part.performanceOrder)return score;
  const result={...score,tempo:part.tempo??score.tempo,tempoMap:part.tempoMap??score.tempoMap};
  if(part.performanceOrder)result.performanceOrder=part.performanceOrder;else if(part.independent)delete result.performanceOrder;
  if(part.independent)result.rhythmUnknown=part.rhythmUnknown??false;
  return result;
}

function measuresOf(score, part) {
  if (part.measures?.length) return part.measures;
  if (score.measures?.length) return score.measures;
  const end = (part.notes || []).reduce((value, note) => Math.max(value, note.beat + note.duration), 0);
  const chordsEnd = (part.chords || []).reduce((value, chord) => Math.max(value,chord.beat+EPS),0);
  const count = Math.max(1, Math.ceil(Math.max(end, chordsEnd) / 4));
  if (!Number.isFinite(count) || count > 2000) throw new Error('De maatgrenzen van deze partij zijn ongeldig.');
  return Array.from({length:count}, (_, index) => ({start:index*4,length:4,numerator:4,denominator:4,label:String(index+1)}));
}

export function practiceMeasureCount(score, partId) {
  return measuresOf(score, sourcePart(score, partId)).length;
}

export function performedPracticeMeasures(measures,performanceOrder) {
  return performedMeasureVisits(measures,performanceOrder).map(visit=>visit.index);
}

/** Preserve the actual length of the return visit that reaches a Fine. */
function performedMeasureVisits(measures,performanceOrder) {
  if(performanceOrder!==undefined)return validatePerformanceOrder(performanceOrder,measures.length).map(number=>({index:number-1}));
  const starts = new Map(), ends = new Map(), open = [];
  const codas=[],toCodas=[],segnos=[],commands=[],blocks=[];
  for (let index = 0; index < measures.length; index++) {
    const bar = measures[index];
    validateFineOffset(bar);
    if(bar.coda)codas.push(index);
    if(bar.toCoda)toCodas.push(index);
    if(bar.segno)segnos.push(index);
    if(bar.daCapo&&bar.dalSegno)throw new Error('Een maat kan niet tegelijk D.C. en D.S. aanwijzen.');
    const command=navigationCommand(bar);
    if(command){
      if(!NAVIGATION_MODES.includes(command.mode))throw new Error('Kies voor D.C. of D.S. een einde, Fine of Coda.');
      commands.push(index);
    }
    if (bar.repeatStart) open.push(index);
    if (!bar.repeatEnd) continue;
    const plays = bar.repeatEnd === true ? 2 : bar.repeatEnd;
    if (!Number.isInteger(plays) || plays < 2 || plays > 16) throw new Error('Een herhaling moet 2–16 keer gespeeld worden.');
    const start = open.pop() ?? 0;
    const block = {start,end:index,plays,afterJump:bar.repeatAfterJump===true};
    blocks.push(block);
    const nested = starts.get(start) ?? [];
    starts.set(start,[block,...nested]);
    ends.set(index,block);
  }
  const namedTarget=(indices,markerField,targetId,label)=>{
    const named=indices.some(index=>measures[index][markerField]);
    const selected=targetId&&named?indices.filter(index=>measures[index][markerField]===targetId):indices;
    if(selected.length!==1)throw new Error(`Deze ${label}-route is niet eenduidig: gebruik één passend doelteken.`);
    return selected[0];
  };
  const hasCodaReturn=commands.length>0;
  const result=[], active=[];
  let index=0, steps=0, endedPass=null, returned=false, returnMode=null, finishedNavigation=false;
  const frameFor=block=>({block,pass:returned&&!block.afterJump?block.plays:1});
  const moveTo=target=>{
    active.length=0;
    for(const block of blocks.filter(block=>block.start<target&&block.end>=target).sort((a,b)=>a.start-b.start||b.end-a.end))active.push(frameFor(block));
    endedPass=null;
    index=target;
  };
  while (index < measures.length) {
    if (++steps > MAX_BARS * 2 || result.length >= MAX_BARS) throw new Error('De herhalingen bevatten te veel afspeelmaten.');
    for (const block of starts.get(index) ?? []) if (!active.some(frame => frame.block === block)) active.push(frameFor(block));
    const endings = [measures[index].volta].flat().filter(value => value != null);
    const block = ends.get(index);
    // After an inner repeat, its pass is only carried into its remaining
    // endings. An enclosing repeat's first ending uses the enclosing pass.
    if(!endings.length||endings.includes(1)||block)endedPass=null;
    const pass = endedPass ?? active.at(-1)?.pass ?? (returned?2:1);
    const played=!endings.length || endings.includes(pass);
    if (played) result.push({index});
    if(played&&returned&&measures[index].fine&&['fine','end'].includes(returnMode)){
      if(measures[index].fineOffset!==undefined)result.at(-1).endOffset=measures[index].fineOffset;
      finishedNavigation=true;
      break;
    }
    if(played&&measures[index].toCoda&&returned&&['coda','end'].includes(returnMode)&&codas.length){
      const target=namedTarget(codas,'codaId',measures[index].toCodaId,'coda');
      if(target<=index)throw new Error('Het codateken moet na de verwijzing naar coda staan.');
      finishedNavigation=true;
      returnMode='end';
      moveTo(target);
      continue;
    }
    if(played&&measures[index].toCoda&&!hasCodaReturn&&!returned&&codas.length&&active.length){
      const secondPass=active.every(frame=>frame.pass===2);
      const targets=measures[index].toCodaId?codas.filter(target=>measures[target].codaId===measures[index].toCodaId):codas;
      const codaTarget=targets.length===1?targets[0]:null;
      if(targets.length!==1||toCodas.length!==1){
        if(secondPass)throw new Error('Deze coda-route is niet eenduidig: gebruik één codateken en één verwijzing naar coda.');
      }else if(codaTarget<=index){
        if(secondPass)throw new Error('Het codateken moet na de verwijzing naar coda staan.');
      }else{
        // MusicXML's To Coda defaults to the second pass. Every repeat that
        // this jump exits must reach that pass, including any enclosing repeat.
        const exits=active.findIndex(frame=>frame.block.end<codaTarget);
        if(exits>=0&&active.slice(exits).every(frame=>frame.pass===2)){
          active.splice(exits);
          endedPass=null;
          index=codaTarget;
          continue;
        }
      }
    }
    if (block) {
      const frame = active.at(-1);
      if (frame?.block !== block) throw new Error('De herhalingstekens overlappen onduidelijk.');
      if (frame.pass < block.plays) {
        frame.pass++;
        endedPass=null;
        index = block.start;
        continue;
      }
      endedPass = active.pop().pass;
    }
    if(played&&!returned&&navigationCommand(measures[index])){
      if(commands.length!==1)throw new Error('Meerdere D.C./D.S.-opdrachten vragen een afzonderlijke broncontrole.');
      const bar=measures[index],command=navigationCommand(bar);
      const target=command.kind==='daCapo'?0:namedTarget(segnos,'segnoId',bar.dalSegnoId,'segno');
      if(target>index)throw new Error('Het segnoteken moet vóór de D.S.-opdracht staan.');
      if(command.mode==='fine'&&!measures.some(measure=>measure.fine))throw new Error('D.C./D.S. al Fine heeft nog geen Fine-teken.');
      if(command.mode==='coda'&&(!toCodas.length||!codas.length))throw new Error('D.C./D.S. al Coda heeft een verwijzing en een codadoel nodig.');
      returned=true;
      returnMode=command.mode;
      moveTo(target);
      continue;
    }
    index++;
  }
  if(returned&&['fine','coda'].includes(returnMode)&&!finishedNavigation)throw new Error('De aangegeven Fine/Coda kon na de terugsprong niet worden bereikt. Controleer de bronroute.');
  return result;
}

function beatsInSeconds(bar, points, continuedTempo) {
  let first=0,last=points.length-1;
  while(first<last){
    const middle=(first+last+1)>>1;
    if(points[middle].beat<=bar.start+EPS)first=middle;
    else last=middle-1;
  }
  const initial=points[first],end=bar.start+bar.length;
  const initialBpm=near(initial.beat,bar.start)?initial.bpm:continuedTempo??tempoAt(points,bar.start);
  const changes=[{beat:0,bpm:initialBpm,time:0}];
  let rampStart=bar.start,rampBpm=initialBpm;
  for(let index=first+1;points[index];index++) {
    const point=points[index];
    if(point.beat<end-EPS) {
      changes.push({beat:point.beat-bar.start,bpm:point.bpm,...(point.transition===undefined?{}:{transition:point.transition}),...(point.beforeBpm===undefined?{}:{beforeBpm:point.beforeBpm})});
      rampStart=point.beat;rampBpm=point.bpm;
    } else {
      // A boundary point makes a ramp that crosses the barline explicit in
      // this local clock, so exports and the cursor use the same curve.
      if(point.transition==='linear')changes.push({beat:bar.length,bpm:rampBpm+((point.beforeBpm??point.bpm)-rampBpm)*(end-rampStart)/(point.beat-rampStart),transition:'linear'});
      break;
    }
  }
  for(let index=1;index<changes.length;index++)changes[index].time=tempoSeconds(changes,0,changes[index].beat);
  const seconds=beat=>tempoSeconds(changes,0,beat);
  return {changes,seconds,endTempo:tempoAt(changes,bar.length)};
}

function indexNotes(measures, notes, limit=90000) {
  if (notes.length > limit) throw new Error('Deze partij bevat te veel noten voor de tijdlijn.');
  if (notes.some(note=>!note||!Number.isFinite(note.beat) || note.beat<0 || !Number.isFinite(note.duration) || note.duration<=0 || !Number.isInteger(note.midi) || note.midi<0 || note.midi>127)) throw new Error('De partij bevat een ongeldige toonhoogte, duur of nootpositie.');
  const sorted = notes.map((note,index)=>({note,index})).filter(({note})=>!note.playbackMuted).sort((a,b)=>a.note.beat-b.note.beat);
  let cursor=0, active=[], indexed=0;
  return measures.map(({start,length})=>{
    active=active.filter(({note})=>note.beat+note.duration>start+EPS);
    while (sorted[cursor] && sorted[cursor].note.beat<start+length-EPS) {
      const item = sorted[cursor++];
      if (item.note.beat+item.note.duration>start+EPS) active.push(item);
    }
    indexed+=active.length;
    if(indexed>limit*4)throw new Error('Kies een partij met minder gelijktijdig aangehouden noten.');
    return [...active];
  });
}

function indexPracticeChords(measures, chords) {
  const ordered=(chords??[]).filter(chord=>Number.isFinite(chord?.beat)&&chord.beat>=0&&
    typeof chord.symbol==='string'&&chord.symbol.trim()).sort((a,b)=>a.beat-b.beat);
  let index=0, previous='';
  return measures.map(bar=>{
    while(index<ordered.length&&ordered[index].beat<bar.start-EPS)previous=ordered[index++].symbol;
    const before=previous, first=index;
    while(index<ordered.length&&ordered[index].beat<bar.start+bar.length-EPS)previous=ordered[index++].symbol;
    return {before,chords:ordered.slice(first,index)};
  });
}

function performedBarClocks(measures, points, visits) {
  let previousIndex, previousTempo;
  const lastVisits=new Map(visits.map(({index},visit)=>[index,visit]));
  return visits.map(({index,endOffset},visit)=>{
    const written=measures[index];
    const bar=endOffset===undefined?written:{...written,length:endOffset};
    const movesForward=previousIndex!==undefined&&index>previousIndex;
    const clock=beatsInSeconds(bar,points,movesForward?previousTempo:undefined);
    previousIndex=index;
    previousTempo=clock.endTempo;
    return {index,bar,clock,finalVisit:lastVisits.get(index)===visit};
  });
}

function ensemblePerformanceVisits(score, part, measures, activeOrder) {
  let leader=part.id;
  let order=performedMeasureVisits(measures,activeOrder);
  for(const candidate of score.parts){
    if(candidate===part)continue;
    const grid=measuresOf(score,candidate);
    // A repeat or jump can only conduct the ensemble if its measure numbers
    // refer to the same written beats. Other grids still sound at their
    // written beat offsets within the selected part's passage.
    if(grid.length!==measures.length||!grid.every((bar,index)=>
      near(bar.start,measures[index].start)&&near(bar.length,measures[index].length)))continue;
    const route=performedMeasureVisits(grid,timingForPart(score,candidate).performanceOrder);
    const preciseStop=route.at(-1)?.endOffset!==undefined;
    const currentPreciseStop=order.at(-1)?.endOffset!==undefined;
    if(preciseStop!==currentPreciseStop?preciseStop:route.length>order.length||route.length===order.length&&candidate.id<leader){
      order=route;
      leader=candidate.id;
    }
  }
  return order;
}

function appendSoundingBar(bar, source, {origin, coordinate, previous, priorWrittenEnd, output, measure, loop, finalVisit=false,playbackDetails}) {
  const attacks=new Map(), tails=new Map(), playedHere=new Map();
  for (const {note,index:noteIndex} of source) {
    if(note.omitOnFinalPass&&finalVisit)continue;
    const from=Math.max(note.beat,bar.start), to=Math.min(note.beat+note.duration,bar.start+bar.length);
    if(to<=from+EPS)continue;
    const beat=from-bar.start, onset=origin+coordinate(beat), length=coordinate(to-bar.start)-coordinate(beat);
    const key=JSON.stringify([note.midi,note.string??null,note.staff??1,String(note.voice??1)]);
    const earlier=playedHere.get(key), preceding=earlier??previous.get(key);
    const continued=note.beat<from-EPS, reachesEnd=near(to,bar.start+bar.length);
    const detached=source=>[source?.articulation,...(Array.isArray(source?.articulations)?source.articulations:[])].some(mark=>['staccato','staccatissimo','detached-legato'].includes(typeof mark==='string'?mark:mark?.type));
    const jumpTie=preceding?.repeatTieTo===measure&&preceding.sourceMeasure>=measure&&near(note.beat,bar.start)&&
      !detached(note)&&!preceding.detached;
    const ties=preceding&&near(preceding.played.time+preceding.played.duration,onset)&&(
      continued&&preceding.noteIndex===noteIndex&&near(priorWrittenEnd,bar.start) ||
      note.tieEnd&&preceding.tieStart&&(earlier||near(priorWrittenEnd,bar.start)||Boolean((bar.volta?.length||Number.isInteger(bar.volta))&&bar.start>priorWrittenEnd))||jumpTie);
    const played=ties?preceding.played:{time:onset,duration:0,measure,beat,loop,midi:note.midi,...(note.velocity==null?{}:{velocity:note.velocity}),...(note.expression?{expression:note.expression}:{})};
    played.duration+=length;
    if (!ties) {
      if(playbackDetails)playbackDetails.set(played,{string:note.string,staff:note.staff,voice:note.voice,
        spelling:note.spelling,writtenDuration:note.duration});
      output.push(played);
      if (!continued) {
        if (!attacks.has(beat)) attacks.set(beat,[]);
        attacks.get(beat).push(note.midi);
      }
    }
    const active={noteIndex,tieStart:note.tieStart&&near(to,note.beat+note.duration),repeatTieTo:near(to,note.beat+note.duration)?note.repeatTieTo:undefined,sourceMeasure:measure,detached:detached(note),played};
    playedHere.set(key,active);
    if (reachesEnd) tails.set(key,active);
  }
  return {attacks,tails};
}

const releaseArticulations=new Set(['staccato','staccatissimo','spiccato','portato','breath','caesura']);
const releaseTechniques=new Set(['palm-mute','muted','dead-note','dead-slap']);

function sustainLetRing(notes,bars,isPercussion) {
  if(!notes.some(note=>note.expression?.articulations?.includes('let-ring')))return notes;
  const nextStrike=new Map(),sustained=new Map();
  let barIndex=bars.length-1,sectionEnd=bars[barIndex].time+bars[barIndex].duration;
  for(let index=notes.length-1;index>=0;index--){
    const note=notes[index];
    while(barIndex>0&&note.time<bars[barIndex].time-EPS){
      const following=bars[barIndex--],prior=bars[barIndex];
      if(following.loop!==prior.loop||!near(following.start,prior.start+prior.length))sectionEnd=following.time;
    }
    if(!Number.isInteger(note.string)||note.string<1||isPercussion(note))continue;
    const id=JSON.stringify([note.partId,note.staff??1,note.string]);
    const next=nextStrike.get(id)??Infinity;
    nextStrike.set(id,note.time);
    const {articulations=[],techniques=[]}=note.expression??{};
    if(!articulations.includes('let-ring')||articulations.some(mark=>releaseArticulations.has(mark))||
      techniques.some(mark=>releaseTechniques.has(mark)))continue;
    const writtenEnd=note.time+note.duration;
    const end=next<sectionEnd-EPS?next:Math.min(sectionEnd,writtenEnd+1.5);
    if(end>writtenEnd+EPS)sustained.set(index,{...note,duration:end-note.time,letRing:true,
      effectDuration:note.effectDuration??note.duration});
  }
  return sustained.size?notes.map((note,index)=>sustained.get(index)??note):notes;
}

/** Full quarter-beat performance for exporters. Uses the same form and ties
 * as listening playback without applying an exercise tempo or passage limit. */
export function performedScoreTiming(score, partId) {
  const part=sourcePart(score,partId), measures=measuresOf(score,part);
  score=timingForPart(score,part);
  const sourceNotes=indexNotes(measures,part.notes||[],50000);
  const notes=[], bars=[];
  let beat=0, priorWrittenEnd=null, previous=new Map();
  const visits=performedMeasureVisits(measures,score.performanceOrder);
  for(const {index,bar,clock,finalVisit} of performedBarClocks(measures,scoreTempoPoints(score),visits)){
    const run=appendSoundingBar(bar,sourceNotes[index],{origin:beat,coordinate:value=>value,output:notes,previous,priorWrittenEnd,measure:index+1,loop:1,finalVisit});
    bars.push({...bar,measure:index+1,beat,changes:clock.changes.map(({beat,bpm,transition,beforeBpm})=>({beat,bpm,...(transition===undefined?{}:{transition}),...(beforeBpm===undefined?{}:{beforeBpm})}))});
    beat+=bar.length;
    priorWrittenEnd=bar.start+bar.length;
    previous=run.tails;
    if(notes.length>100000)throw new Error('De herhalingen leveren meer dan 100.000 klinkende exportnoten op.');
  }
  return {notes:notes.map(({time,beat:beatInMeasure,...note})=>performedNoteExpression({...note,beat:time,beatInMeasure})),bars,beatLength:beat};
}

/** Manual timing is expressed in quarter beats after the measure start. */
export function readManualHits(text) {
  const source=String(text??'').trim();
  if (!source || source.length>272) throw new Error('Vul één of meer tellen in, bijvoorbeeld 1 2 2.5 4.');
  const points=source.split(/[\s,;]+/).map(token=>Number(token)-1);
  if (points.length>32||points.some((point,index)=>!Number.isFinite(point)||point<0||index>0&&point<=points[index-1])) throw new Error('Vul maximaal 32 tellen in, oplopend vanaf 1.');
  return points;
}

/** Build one shared clock for accompaniment, clicks and listening cues. */
export const CLICK_OFFSET_MS=Object.freeze({min:-30,max:50,default:0});

export function planPractice(source,{partId,harmonyPart,firstMeasure=1,lastMeasure,bpm,tempoPercent=100,countInBars=0,metronomeNumerator,metronomeDenominator,clickOffsetMs=CLICK_OFFSET_MS.default,loops=1,streamRepeats=false,mode,scope='part',manualHits,tempoEdits=[],beatRange,tempoLadder}={}) {
  const part=sourcePart(source,partId), measures=measuresOf(source,part);
  const score=timingForPart(source,part);
  const instrument=instrumentDefinition(part);
  lastMeasure ??= Math.min(firstMeasure+3,measures.length);
  const unknown=Boolean(part.rhythmUnknown || score.rhythmUnknown);
  mode ??= unknown?'metronome':'score';
  if(!['part','all'].includes(scope))throw new Error('Kies één partij of alle partijen samen.');
  const allParts=scope==='all'&&source.parts.length>1;
  if(allParts&&mode==='manual')throw new Error('Eigen ritme geldt voor één partij. Kies bij ‘Oefen met’ de optie ‘Partij’ om samen te spelen.');
  const ensemble=allParts&&mode==='score';
  if (!['score','metronome','manual'].includes(mode)) throw new Error('Kies partij, vrije metronoom of eigen timing.');
  if (unknown && mode==='score') throw new Error('De bron geeft geen betrouwbaar ritme. Vul de timing aan of gebruik de vrije metronoom.');
  if(mode==='score'&&instrument.percussion&&part.notes?.some(note=>note?.percussionKeyUnknown))throw Error('Kies eerst de GM-slagwerktoewijzing voor de ongekende brontekens.');
  if (![firstMeasure,lastMeasure].every(Number.isInteger) || firstMeasure<1 || lastMeasure<firstMeasure || lastMeasure>measures.length) throw new Error('Kies een bestaand maatbereik.');
  if (loops!==null&&(!Number.isSafeInteger(loops)||loops<1)) throw new Error('Vul een positief geheel aantal herhalingen in, of laat het veld leeg.');
  if (measures.length>2000 || measures.some((bar,index)=>!Number.isFinite(bar.start)||bar.start<0||!Number.isFinite(bar.length)||bar.length<=0||!Number.isInteger(bar.numerator)||bar.numerator<1||bar.numerator>64||![1,2,4,8,16,32,64,128].includes(bar.denominator)||index>0&&!near(bar.start,measures[index-1].start+measures[index-1].length))) throw new Error('De maatgrenzen of maatsoort zijn ongeldig.');
  const scoreEnd=measures.at(-1).start+measures.at(-1).length;
  const findMeasure=beat=>measures.findIndex(bar=>beat>=bar.start-EPS&&beat<bar.start+bar.length-EPS)+1;
  const rangeStart=beatRange?.start,rangeEnd=beatRange?.tail?scoreEnd:beatRange?.end;
  if(beatRange){
    if(mode==='manual'||!Number.isFinite(rangeStart)||!Number.isFinite(rangeEnd)||rangeStart<measures[0].start-EPS||rangeEnd>scoreEnd+EPS||rangeEnd-rangeStart<=EPS)throw new Error('Kies een geldig bereik van noten of akkoorden.');
    firstMeasure=findMeasure(rangeStart);
    lastMeasure=findMeasure(rangeEnd-2*EPS)||firstMeasure;
  }
  if(!Number.isInteger(countInBars)||countInBars<0||countInBars>4)throw new Error('Kies nul tot vier maten vooraf tellen.');
  if(!Number.isInteger(clickOffsetMs)||clickOffsetMs<CLICK_OFFSET_MS.min||clickOffsetMs>CLICK_OFFSET_MS.max)throw new Error('Kies een tikverschuiving tussen −30 en +50 ms.');
  if(metronomeNumerator!==undefined&&(!Number.isInteger(metronomeNumerator)||metronomeNumerator<1||metronomeNumerator>32)||metronomeDenominator!==undefined&&![1,2,4,8,16,32,64].includes(metronomeDenominator))throw new Error('Kies een geldige maatsoort voor de metronoom.');
  const {speed,baseBpm,points}=practiceTempoPoints(score,{measures,firstMeasure,bpm,tempoPercent,tempoEdits});
  const sourceOffset=beatRange?.tail?0:firstMeasure-1;
  const passage=measures.slice(sourceOffset,lastMeasure);
  const begins=passage[0].start, ends=passage.at(-1).start+passage.at(-1).length;
  const notesInPassage=track=>(track.notes||[]).filter(note=>!note||!Number.isFinite(note.beat)||!Number.isFinite(note.duration)||
    note.beat<ends-EPS&&note.beat+note.duration>begins+EPS);
  const bars=[],clicks=[],notes=[],cues=[],harmony=[],playbackDetails=new WeakMap();
  const writtenHarmony=indexPracticeChords(measures,(harmonyPart??part).chords);
  const addHarmony=(time,symbol)=>{
    if(harmony.at(-1)?.time===time)harmony.at(-1).symbol=symbol;
    else harmony.push({time,symbol});
  };
  const sourceTracks=mode==='score'||mode==='manual'&&unknown?(ensemble?source.parts:[part]).map(track=>{
    const written=notesInPassage(track);
    if(track!==part&&written.length){
      if(track.rhythmUnknown||!track.independent&&source.rhythmUnknown)throw new Error(`Het ritme van ${track.name||track.id} ontbreekt. Vul het ritme aan om alle partijen samen te spelen.`);
      if(instrumentDefinition(track).percussion&&written.some(note=>note?.percussionKeyUnknown))throw new Error(`Kies eerst de GM-slagwerktoewijzing voor ${track.name||track.id}.`);
    }
    return {part:track,written:indexNotes(passage,written),previous:new Map(),notes:ensemble?[]:notes};
  }):[];
  const activeTrack=sourceTracks.find(track=>track.part===part);
  const visits=ensemble?ensemblePerformanceVisits(source,part,measures,score.performanceOrder):performedMeasureVisits(measures,score.performanceOrder);
  const sequence=performedBarClocks(measures,points,visits);
  // Transport reuses a single cycle. Small explicit plans still expose their
  // unfolded events to callers that inspect a short performance timeline.
  let compact=loops===null||loops>MAX_MATERIALIZED_REPEATS||(streamRepeats||tempoLadderSettings(tempoLadder).enabled)&&loops>1;
  let time=0;
  for (let loop=1;loop<=(compact?1:loops);loop++) {
    for(const track of sourceTracks)track.previous.clear();
    let priorWrittenEnd=null;
    let reachedStart=false;
    for (const {index,bar:written,clock,finalVisit} of sequence) {
      const measure=index+1;
      const entered=beatRange?.tail&&reachedStart;
      const start=beatRange&&!entered?Math.max(written.start,rangeStart):written.start;
      const end=beatRange&&!beatRange.tail?Math.min(written.start+written.length,rangeEnd):written.start+written.length;
      const beforeTail=beatRange?.tail&&!reachedStart&&measure!==firstMeasure;
      if (beforeTail||!entered&&(measure<firstMeasure||measure>lastMeasure||end-start<=EPS)) {
        for(const track of sourceTracks)track.previous.clear();
        priorWrittenEnd=null;
        continue;
      }
      reachedStart=true;
      const startOffset=start-written.start;
      const trimmed=startOffset>EPS||end<written.start+written.length-EPS;
      const bar=trimmed?{...written,start,length:end-start}:written;
      const {changes,seconds}=trimmed?beatsInSeconds({start:startOffset,length:bar.length},clock.changes):clock;
      const duration=seconds(bar.length), pulseLength=4/(metronomeDenominator??bar.denominator),pulseCount=metronomeNumerator??bar.numerator;
      bars.push({measure,start:bar.start,length:bar.length,label:bar.label??String(measure),time,duration,loop,changes,pulseLength,pulseCount,...(startOffset>EPS?{startOffset}:{})});
      const harmonyAtMeasure=writtenHarmony[index];
      const before=harmonyAtMeasure.chords.findLast(chord=>chord.beat<bar.start-EPS)?.symbol??harmonyAtMeasure.before;
      const chords=startOffset>EPS?harmonyAtMeasure.chords.filter(chord=>chord.beat>=bar.start-EPS):harmonyAtMeasure.chords;
      const startsWithChord=chords.length>0&&chords[0].beat<=bar.start+EPS;
      // A jump restores the destination's written context, including the
      // absence of harmony before the first chord in a repeated introduction.
      if(!startsWithChord&&(priorWrittenEnd===null||!near(priorWrittenEnd,bar.start))&&
        (harmony.at(-1)?.symbol??'')!==before)addHarmony(time,before);
      for(const chord of chords){
        if(chord.beat>=bar.start+bar.length-EPS)break;
        addHarmony(time+seconds(Math.max(0,chord.beat-bar.start)),chord.symbol);
      }
      for (let step=Math.max(0,Math.ceil((startOffset-EPS)/pulseLength)),beat=step*pulseLength-startOffset;beat<bar.length-EPS;beat=(++step)*pulseLength-startOffset) {
        clicks.push({time:time+seconds(Math.max(0,beat)),measure,beat:step*pulseLength,loop,pulse:step%pulseCount+1,accent:step%pulseCount===0});
      }
      let attacks=new Map();
      if (mode==='manual') {
        const hits = Array.isArray(manualHits)?manualHits:manualHits?.[measure];
        if (!Array.isArray(hits) || !hits.length || hits.length>32 || hits.some((beat,i)=>!Number.isFinite(beat)||beat<0||beat>=measures[index].length-EPS||i>0&&beatsTooClose(beat,hits[i-1]))) {
          throw new Error(`Vul voor maat ${measure} oplopende aanslagen binnen de maat in.`);
        }
        const pitchGroups=Map.groupBy((activeTrack?.written[measure-firstMeasure]??[]).filter(({note})=>note.beat>=bar.start-EPS),({note})=>note.beat);
        if (pitchGroups.size && pitchGroups.size!==hits.length) throw new Error(`Maat ${measure} heeft ${pitchGroups.size} TAB-aanslagen. Vul evenveel tellen in.`);
        const writtenGroups=[...pitchGroups.values()];
        for (const [place,beat] of hits.entries()) {
          if(beat>=bar.length-EPS)break;
          const pitches=(writtenGroups[place]||[]).map(({note})=>note.midi);
          attacks.set(beat,pitches);
          for (const midi of pitches) notes.push({time:time+seconds(beat),duration:seconds(Math.min(hits[place+1]??bar.length,bar.length))-seconds(beat),measure,beat,loop,midi});
        }
      } else if (mode==='score') {
        for(const track of sourceTracks){
          const run=appendSoundingBar(bar,track.written[index-sourceOffset],{origin:time,coordinate:seconds,
            output:track.notes,previous:track.previous,priorWrittenEnd,measure,loop,finalVisit,playbackDetails});
          track.previous=run.tails;
          if(track===activeTrack)attacks=run.attacks;
        }
      }
      for (const [beat, pitches] of attacks) {
        const midi=sortedPitches(pitches);
        cues.push({time:time+seconds(beat),measure,beat,loop,midi,kind:midi.length>1?'chord':midi.length?'note':'rhythm'});
      }
      priorWrittenEnd=bar.start+bar.length;
      time+=duration;
    }
    if(loop===1&&!compact&&loops>1){
      const noteCount=ensemble?sourceTracks.reduce((sum,track)=>sum+track.notes.length,0):notes.length;
      compact=(bars.length+clicks.length+noteCount+cues.length+harmony.length)*loops>MATERIALIZED_EVENT_BUDGET;
    }
  }
  if (!bars.length) throw new Error('De gekozen maten worden binnen deze herhalingen overgeslagen.');
  const soundingNotes=ensemble?sourceTracks.flatMap(track=>track.notes.map(note=>{
    const routed={...note,partId:track.part.id};
    playbackDetails.set(routed,playbackDetails.get(note));
    return routed;
  })).sort((a,b)=>a.time-b.time):notes;
  const firstPlayed=measures[bars[0].measure-1];
  const countInNumerator=metronomeNumerator??firstPlayed.numerator;
  const countInDenominator=metronomeDenominator??firstPlayed.denominator;
  const countInPulseLength=4/countInDenominator,countInTempo=bars[0].changes[0].bpm;
  const countInDuration=countInBars*countInNumerator*countInPulseLength*60/countInTempo;
  const countInClicks=Array.from({length:countInBars*countInNumerator},(_,step)=>({time:-countInDuration+step*countInPulseLength*60/countInTempo,measure:0,beat:step*countInPulseLength,loop:0,pulse:step%countInNumerator+1,accent:step%countInNumerator===0,countIn:true}));
  const tracks=ensemble?sourceTracks.map(({part:track})=>({id:track.id,instrumentPreset:playbackPreset(track.practiceInstrumentPreset??instrumentPlaybackPreset(track)).id})):undefined;
  const performed=soundingNotes.map(performedNoteExpression);
  let playbackNotes;
  const firstBeat=bars[0].start;
  const inheritedHairpin=firstBeat>0&&sourceTracks.some(({part:track})=>track.notes?.some(note=>
    note.expression?.hairpin&&note.beat<firstBeat&&note.beat+(note.expression.hairpin.beats??note.duration)>firstBeat));
  if(inheritedHairpin||performed.some(note=>note.expression)){
    const performance=performed.map((note,index)=>({...note,...playbackDetails.get(soundingNotes[index])}));
    const identities=new Map(sourceTracks.map(({part:track})=>[ensemble?track.id:undefined,track]));
    const keys=new Map([...identities].map(([id,track])=>{
      let key=track.key??score.key,mode=track.mode??score.mode;
      return [id,measuresOf(score,track).map(bar=>{
        key=bar.key??key;mode=bar.mode??mode;
        return {key,mode};
      })];
    }));
    const unpitched=new Set([...identities].filter(([,track])=>instrumentDefinition(track).percussion).map(([id])=>id));
    const isPercussion=note=>unpitched.has(note.partId);
    const writtenTracks=[...identities].map(([id,track])=>({id,notes:track.notes??[]}));
    playbackNotes=practiceExpressionEvents(applyPracticeHairpins(performance,bars,writtenTracks),{
      bars,keyAt:note=>keys.get(note.partId)?.[note.measure-1],isPercussion,
    });
    playbackNotes=sustainLetRing(playbackNotes,bars,isPercussion);
  }
  const plan={partId:part.id,firstMeasure,lastMeasure,bpm:speed,baseBpm,tempoPercent,loops,mode,
    duration:loops===null?Infinity:compact?time*loops:time,...(compact?{cycleDuration:time}:{}),bars,clicks,notes:performed,harmony,
    ...(playbackNotes?{playbackNotes}:{}),cues,countInBars,countInDuration,countInClicks,countInNumerator,countInDenominator,clickOffsetMs,
    ...(ensemble?{scope,tracks}:{}),
    percussion:instrument.percussion,channel:instrument.channel,instrumentProgram:instrument.program,
    instrumentPreset:tracks?.find(track=>track.id===part.id)?.instrumentPreset??instrumentPlaybackPreset(part)};
  return applyTempoLadder(plan,tempoLadder);
}

const beatsTooClose = (beat, previous) => beat - previous < EPS;

function rms(samples, from=0, to=samples.length) {
  let energy=0;
  for (let index=from;index<to;index++) energy+=samples[index]**2;
  return to>from?Math.sqrt(energy/(to-from)):0;
}

function toneEnergy(samples, coefficient) {
  let earlier=0, previous=0;
  for (const sample of samples) {
    const next=sample+coefficient*previous-earlier;
    earlier=previous;
    previous=next;
  }
  return Math.max(0,previous**2+earlier**2-coefficient*previous*earlier);
}

/** Narrow-band energy across the playable register. Every pitch candidate is
 * measured independently of the score, so a target can't confirm itself. */
export function analyzeFrame(samples, rate, {noiseFloor=.0015}={}) {
  if (!samples || samples.length<1024 || samples.length>16384 || !Number.isFinite(rate) || rate<8000 || rate>192000) throw new Error('Het audiovenster is ongeldig.');
  let offset=0, clipped=0;
  for (const sample of samples) {offset+=sample;if(Math.abs(sample)>.985)clipped++;}
  offset/=samples.length;
  const window=new Float64Array(samples.length);
  let energy=0, area=0;
  for (let index=0;index<samples.length;index++) {
    const signal=samples[index]-offset, weight=.5-.5*Math.cos(2*Math.PI*index/(samples.length-1));
    energy+=signal**2;
    window[index]=signal*weight;
    area+=weight;
  }
  const level=Math.sqrt(energy/samples.length);
  const uncertain = reason => ({midi:[], confidence:0,level,reason});
  if (!Number.isFinite(level) || clipped>samples.length*.012) return uncertain('overstuurd');
  if (level<Math.max(.0025,noiseFloor*2.5)) return uncertain('zacht-of-stil');
  if (samples.length/rate<.064) return uncertain('aanslag-te-kort');

  const first=34, last=91;
  const measured=Array.from({length:last-first+1},(_,index)=>{
    const midi=first+index;
    const coefficient=2*Math.cos(2*Math.PI*pitchHz(midi)/rate);
    return {midi,power:2*toneEnergy(window,coefficient)/area**2};
  });
  const peak=Math.max(...measured.map(point=>point.power));
  const peaks = measured.filter(({power},index)=>power>=peak*.055 && power>(measured[index-1]?.power??-1) && power>(measured[index+1]?.power??-1));
  const tonalSignal=peaks.reduce((sum,pitch)=>sum+pitch.power,0)/(level**2);
  if (tonalSignal<.68 || peaks.length>12) return uncertain('ruis-of-onduidelijke-tonen');
  const fundamentals=[];
  for (const item of peaks) {
    const isOvertone=fundamentals.some(root=>{
      const ratio=pitchHz(item.midi)/pitchHz(root.midi), harmonic=Math.round(ratio);
      return harmonic>=2&&harmonic<=6&&Math.abs(ratio-harmonic)<.028*harmonic&&item.power<root.power*.42;
    });
    if(!isOvertone)fundamentals.push(item);
  }
  const confidence=clip(.61+(tonalSignal-.68)*.9,0,.94);
  if (fundamentals.length>6) return uncertain('te-veel-overlappende-tonen');
  return {midi:fundamentals.map(point=>point.midi),confidence,level,reason:confidence<.72?'onzekere-tonen':''};
}

export class PracticeAttackMonitor {
  constructor() {
    this.baseline=[];
    this.previous=0;
    this.lastHit=-Infinity;
    this.pending=null;
  }

  ingest(samples, rate, time) {
    const recent=rms(samples,Math.max(0,samples.length-Math.floor(rate*.009)));
    if (time<-.035) {
      if (this.baseline.length<28) this.baseline.push(recent);
      this.previous=recent;
      return null;
    }
    const floor=Math.max(.001,median(this.baseline)??.0015);
    let heard=null;
    if(this.pending && time>=this.pending.time+.096){
      const tail=Math.min(samples.length,Math.ceil((time-this.pending.time)*rate));
      heard={...analyzeFrame(samples.subarray(samples.length-tail),rate,{noiseFloor:floor}),...this.pending};
      this.pending=null;
    }
    if (time>=0 && time-this.lastHit>.102 && recent>Math.max(.0038,floor*3.5,this.previous*1.95)) {
      const lookup=Math.floor(rate*.024), width=Math.floor(rate*.003);
      const start=Math.max(0,samples.length-lookup);
      let attack=samples.length-Math.floor(rate*.005);
      for(let index=start;index+width<=samples.length;index+=width) if(rms(samples,index,index+width)>Math.max(.0038,floor*3,this.previous*1.6)) {attack=index;break;}
      const onset=time-(samples.length-attack)/rate;
      this.pending={time:onset,attackLevel:recent};
      this.lastHit=time;
    }
    this.previous=this.previous*.38+recent*.62;
    return heard;
  }
}

function median(values) {
  if (!values.length) return null;
  const ordered=[...values].sort((a,b)=>a-b), middle=ordered.length>>1;
  return ordered.length%2?ordered[middle]:(ordered[middle-1]+ordered[middle])/2;
}

/** A clear partial chord can still be incomplete or masked by the room.
 * Compare pitch classes for chords and actual pitch for single notes. */
export function gradePractice(plan,onsets,{latencyMs=0,signalUncertain=false}={}) {
  if (!Array.isArray(onsets)||onsets.length>MAX_ANALYSIS_EVENTS||!Number.isFinite(latencyMs)||Math.abs(latencyMs)>300) throw new Error('De opnamegegevens of invoercorrectie zijn ongeldig.');
  const cuesPerCycle=plan.cues.length;
  const totalCues=cuesPerCycle?cuesPerCycle*(plan.cycleDuration?(plan.loops??Infinity):1):0;
  const assessedCount=Math.min(totalCues,MAX_ANALYSIS_EVENTS);
  const clock=plan.tempoLadder?createPracticeRoundClock(plan):null;
  const cues=plan.cycleDuration?Array.from({length:assessedCount},(_,i)=>{
    const round=Math.floor(i/cuesPerCycle),cue=plan.cues[i%cuesPerCycle];
    return {...cue,time:clock?clock.timeForRound(round,cue.time):cue.time+round*plan.cycleDuration,loop:cue.loop+round,
      ...(clock?{timeScale:clock.scaleForRound(round)}:{})};
  }):plan.cues.slice(0,assessedCount);
  const cutoff=assessedCount<totalCues?cues.at(-1).time+.235:Infinity;
  const heard=onsets.filter(item=>Number.isFinite(item.time)).map(item=>({...item,time:item.time-latencyMs/1000})).filter(item=>item.time<=cutoff).sort((a,b)=>a.time-b.time);
  const rhythmOnly=cues.some(cue=>cue.kind==='rhythm');
  const usable=item=>item.confidence>=.72 && item.midi?.length || rhythmOnly && item.attackLevel>=.004;
  const anySignal=heard.some(usable);
  const issues=new Map(), timing=[];
  let next=0,extra=0;
  const results=cues.map((cue,index)=>{
    const before=cue.time-(cues[index-1]?.time??-Infinity),after=(cues[index+1]?.time??Infinity)-cue.time;
    const tolerance=clip(24*(cue.timeScale??1)/plan.bpm,.075,.235), left=cue.time-Math.min(tolerance,before*.5), right=cue.time+Math.min(tolerance,after*.5);
    let match;
    while (next<heard.length && heard[next].time<left-EPS) {if(usable(heard[next])&&!signalUncertain)extra++;next++;}
    while (next<heard.length && heard[next].time<=right+EPS) {
      const candidate=heard[next++];
      if (!match || usable(candidate)&&!usable(match) || Boolean(usable(candidate))===Boolean(usable(match))&&Math.abs(candidate.time-cue.time)<Math.abs(match.time-cue.time)) {
        if (match && usable(match) && !signalUncertain) extra++;
        match=candidate;
      } else if(usable(candidate)&&!signalUncertain) extra++;
    }
    let status='uncertain';
    if (!signalUncertain) {
      if (!match) status=anySignal&&Math.min(before,after)>.095?'missed':'uncertain';
      else if (cue.kind==='rhythm' && (match.attackLevel>=.004||usable(match))) status='matched';
      else if (match.confidence>=.72 && match.midi?.length) {
        const chord=cue.kind==='chord';
        const expected=chord?sortedPitches(cue.midi.map(pitchClass)):cue.midi;
        const observed=chord?sortedPitches(match.midi.map(pitchClass)):sortedPitches(match.midi);
        if (observed.length===expected.length && observed.every((note,i)=>note===expected[i])) status='matched';
        else if (match.confidence>=.8 && observed.some(note=>!expected.includes(note))) status='different';
      }
    }
    const timingMs=match&&status!=='uncertain'?Math.round((match.time-cue.time)*1000):null;
    if (timingMs!==null) timing.push(timingMs);
    const timingIssue=timingMs!==null&&Math.abs(timingMs)>=55?(timingMs<0?'early':'late'):null;
    if (timingIssue||status==='different'||status==='missed') {
      const problem=issues.get(cue.measure)??{measure:cue.measure,early:0,late:0,different:0,missed:0};
      if(timingIssue) problem[timingIssue]++;
      if(status==='different'||status==='missed') problem[status]++;
      issues.set(cue.measure,problem);
    }
    return {measure:cue.measure,beat:cue.beat,loop:cue.loop,status,timingMs};
  });
  if (!signalUncertain) for(;next<heard.length;next++) if(usable(heard[next]))extra++;
  const counts={matched:0,uncertain:0,different:0,missed:0};
  for (const entry of results) counts[entry.status]++;
  return {...counts,extra,total:results.length,offsetMs:median(timing),timingErrorMs:median(timing.map(Math.abs)),issues:[...issues.values()],results};
}

export function recordAttempt(plan,grade) {
  const {results,...summary}=grade;
  return {...summary,when:new Date().toISOString(),partId:plan.partId,firstMeasure:plan.firstMeasure,lastMeasure:plan.lastMeasure,bpm:plan.bpm,mode:plan.mode};
}

/** Only immutable measurements are retained. Repeated findings require two
 * attempts, even when a user hears the same exercise several times per run. */
export function summarizeAttempts(attempts,{partId,firstMeasure,lastMeasure,mode}={}) {
  const selected=attempts.filter(row=>(partId==null||row.partId===partId)&&(firstMeasure==null||row.firstMeasure===firstMeasure)&&
    (lastMeasure==null||row.lastMeasure===lastMeasure)&&(mode==null||row.mode===mode)).slice(-MAX_ATTEMPTS);
  const byTempo=new Map(), repetitions=new Map();
  for(const attempt of selected){
    const data=byTempo.get(attempt.bpm)??{bpm:attempt.bpm,attempts:0,matched:0,measured:0,uncertain:0,timing:[]};
    data.attempts++;
    data.matched+=attempt.matched;
    data.measured+=attempt.matched+attempt.different+attempt.missed;
    data.uncertain+=attempt.uncertain;
    if(Number.isFinite(attempt.timingErrorMs))data.timing.push(attempt.timingErrorMs);
    byTempo.set(attempt.bpm,data);
    const seen=new Set();
    for(const problem of attempt.issues??[]) for(const issue of ['different','early','late','missed']) if(problem[issue]>0){
      const key=`${problem.measure}:${issue}`;
      if(seen.has(key))continue;
      seen.add(key);
      const data=repetitions.get(key)??{measure:problem.measure,issue,attempts:0};
      data.attempts++;
      repetitions.set(key,data);
    }
  }
  const recurring=[...repetitions.values()].filter(data=>data.attempts>=2).sort((a,b)=>b.attempts-a.attempts||a.measure-b.measure)[0];
  let suggestion=null;
  if(recurring){
    const text={different:'Oefen de tonen van het akkoord of de melodie één voor één en speel daarna de hele maat.',
      early:'Tel één maat mee en laat elke aanslag pas met de puls vallen.',late:'Zet de volgende greep klaar en speel de wissel eerst op lager tempo.',
      missed:'Vertraag en oefen alleen de aanslagen van deze maat. Voeg de aangrenzende maat toe als de overgang lukt.'};
    suggestion={...recurring,firstMeasure:recurring.measure,lastMeasure:recurring.measure,bpm:Math.max(20,Math.round(selected.at(-1).bpm*.85)),text:text[recurring.issue]};
  }
  return {suggestion,attempts:selected.length,byTempo:[...byTempo.values()].sort((a,b)=>a.bpm-b.bpm).map(({timing,...data})=>({...data,timingErrorMs:median(timing)}))};
}

function firstPracticeEventAfter(events,time) {
  let first=0,last=events.length;
  while(first<last){
    const middle=(first+last)>>1;
    if(events[middle].time<=time)first=middle+1;
    else last=middle;
  }
  return first;
}

/** Current written harmony and its next appearance on the audible clock. */
export function practiceHarmonyAt(plan,time) {
  if(!Number.isFinite(time)||time<-(plan.countInDuration??0)||time>=plan.duration)return {current:'',next:''};
  const position=practiceRoundPosition(plan,time);
  const {round,localTime}=position;
  const harmony=plan.harmony??[];
  const first=firstPracticeEventAfter(harmony,localTime);
  let next=first;
  while(next<harmony.length&&!harmony[next].symbol)next++;
  const restarts=plan.cycleDuration&&(plan.loops===null||round+1<plan.loops);
  const nextChord=harmony[next]??(restarts?harmony.find(event=>event.symbol):undefined);
  return {current:harmony[first-1]?.symbol??'',next:nextChord?.symbol??''};
}

function practiceRoundPosition(plan,time,clock) {
  if(plan.tempoLadder)return (clock??createPracticeRoundClock(plan)).position(time);
  const round=plan.cycleDuration&&time>=0?Math.floor(time/plan.cycleDuration):0;
  return {round,localTime:time-round*(plan.cycleDuration??0),scale:1,percent:plan.tempoPercent};
}

export function practicePosition(plan,time,clock) {
  if(!Number.isFinite(time))return null;
  if(time<0&&time>=-(plan.countInDuration??0)) {
    const elapsed=time+plan.countInDuration,pulseLength=4/plan.countInDenominator;
    const beat=elapsed*plan.bars[0].changes[0].bpm/60;
    const pulseCount=plan.countInNumerator,pulseIndex=beat/pulseLength;
    const totalPulses=pulseCount*plan.countInBars,completed=Math.floor(pulseIndex+EPS);
    return {time,duration:plan.duration,visitIndex:-1,measure:0,beat,length:pulseLength*totalPulses,loop:0,pulse:completed%pulseCount+1,pulseCount,pulseLength,pulsePhase:pulseIndex%1,countIn:true,remaining:-time,remainingPulses:Math.max(1,totalPulses-completed)};
  }
  if(time<0 || time>=plan.duration || !plan.bars.length) return null;
  const {round,localTime,scale,percent}=practiceRoundPosition(plan,time,clock);
  const visitIndex=Math.max(0,firstPracticeEventAfter(plan.bars,localTime)-1);
  const bar=plan.bars[visitIndex], elapsed=localTime-bar.time;
  const beat=clip(tempoBeatAtSeconds(bar.changes,0,elapsed),0,bar.length);
  const writtenBeat=beat+(bar.startOffset??0),pulseIndex=writtenBeat/bar.pulseLength;
  return {time,duration:plan.duration,visitIndex,measure:bar.measure,beat:writtenBeat,length:bar.length,loop:bar.loop+round,pulse:Math.floor(pulseIndex+EPS)%(bar.pulseCount??Infinity)+1,pulseCount:bar.pulseCount,pulseLength:bar.pulseLength,pulsePhase:pulseIndex%1,
    ...(plan.tempoLadder?{tempoPercent:percent,bpm:tempoAt(bar.changes,beat)/scale}:{})};
}

/** Time of the sample frame reaching the audio output, on the context clock. */
function audibleTime(context){
  const timestamp=context.getOutputTimestamp?.();
  if(timestamp?.performanceTime>0&&Number.isFinite(timestamp.contextTime)){
    const elapsed=Math.max(0,performance.now()-timestamp.performanceTime)/1000;
    return clip(timestamp.contextTime+elapsed,0,context.currentTime);
  }
  return Math.max(0,context.currentTime-(context.baseLatency||0)-(context.outputLatency||0));
}

function audibleScoreClicks(plan) {
  if(plan.mode!=='score')return plan.clicks;
  const notes=plan.playbackNotes??plan.notes, clicks=[];
  let noteIndex=0, clickIndex=0, release=-Infinity;
  // Follow performed occurrences, including a note tied across a measure line.
  for(const bar of plan.bars){
    const end=bar.time+bar.duration-EPS;
    while(notes[noteIndex]?.time<end){
      const {time,duration}=notes[noteIndex++];
      release=Math.max(release,time+duration);
    }
    while(plan.clicks[clickIndex]?.time<end){
      const click=plan.clicks[clickIndex++];
      if(release>bar.time+EPS)clicks.push(click);
    }
  }
  return clicks;
}

// Both the sampler and these short click buffers are queued on the audio clock.
// Keep enough events ahead for an expensive page update, without queuing the
// entire score in the synthesizer's individually sorted MIDI event queue.
const AUDIO_LOOKAHEAD_SECONDS=1;
const CLICK_DURATION=.026;
function scheduleClick(run,onset,accent,destination=run.master) {
  const {context,sounds}=run;
  const key=accent?'accent':'pulse';
  run.clickBuffers??=new Map();
  let buffer=run.clickBuffers.get(key);
  if(!buffer){
    const rate=context.sampleRate,frequency=accent?2350:1950,peak=accent?.27:.21;
    buffer=context.createBuffer(1,Math.ceil(CLICK_DURATION*rate),rate);
    const data=buffer.getChannelData(0);
    for(let index=0;index<data.length;index++){
      const time=index/rate;
      const gain=time<.004?.0001*(peak/.0001)**(time/.004):peak*(.0001/peak)**((time-.004)/.022);
      // A short, descending double tone stays distinct from a sustained
      // instrument pitch. The lead-in still peaks 4 ms after the grid beat.
      const phase=2*Math.PI*time*(frequency-4100*time);
      data[index]=(.84*Math.sin(phase)+.16*Math.sin(1.37*phase))*gain;
    }
    run.clickBuffers.set(key,buffer);
  }
  const source=context.createBufferSource();source.buffer=buffer;source.connect(destination);
  source.onended=()=>{source.disconnect();sounds.delete(source);};
  sounds.add(source);source.start(onset);
}

/** Local input frames are read only while listening, then overwritten. The
 * caller receives event features for grading, never audio samples. */
export class PracticeSession {
  constructor({instrumentFactory=createInstrumentPlayer}={}) {
    this.active = null;
    this.instrumentFactory=instrumentFactory;
  }

  changeInstrument(program){
    playbackPreset(program);
    const run=this.active;
    if(!run)return;
    const previous=run.instrumentProgram;
    run.instrumentProgram=program;
    const changed=run.instrument?.setProgram?.(program);
    return changed?.catch?.(error=>{
      if(this.active===run&&run.instrumentProgram===program)run.instrumentProgram=previous;
      throw error;
    })??changed;
  }

  changePartMix(partId,settings) {
    const run=this.active;
    if(!run)return;
    const mix={...run.mix[partId],...settings};
    run.mix[partId]=mix;
    return run.instrument?.setPartMix?.(partId,mix);
  }

  changePartProgram(partId,program) {
    playbackPreset(program);
    const run=this.active;
    if(!run)return;
    if(partId===run.partId)return this.changeInstrument(program);
    if(!run.instrument)run.pendingPrograms.set(partId,program);
    else {
      run.pendingPrograms.delete(partId);
      return run.instrument.setPartProgram?.(partId,program);
    }
  }

  changeMetronome(enabled) {
    const run=this.active;
    if(!run?.liveMetronome)return;
    run.clickEnabled=Boolean(enabled);
    run.hadMetronome||=run.clickEnabled;
    if(run.metronomeGain)run.metronomeGain.gain.value=Number(run.clickEnabled);
  }

  get paused() {return Boolean(this.active?.paused);}

  async pause() {
    const run=this.active;
    if(!run?.update||run.paused||run.pauseTransition)return false;
    run.pauseTransition=true;
    run.paused=true;
    try {
      // Suspend the shared audio clock so queued clicks, notes and effect
      // automation keep their original timestamps and sustain positions.
      await run.context.suspend();
      return this.active===run;
    } catch(error) {
      if(this.active!==run)return false;
      run.paused=false;
      run.update();
      throw error;
    } finally {run.pauseTransition=false;}
  }

  async resume() {
    const run=this.active;
    if(!run?.paused||run.pauseTransition)return false;
    run.pauseTransition=true;
    try {
      await run.context.resume();
      if(this.active!==run)return false;
      run.paused=false;
      run.update();
      return this.active===run;
    } catch(error) {
      if(this.active!==run)return false;
      throw error;
    } finally {run.pauseTransition=false;}
  }

  stop() {
    const current=this.active;
    this.active=null;
    if(!current)return;
    clearInterval(current.timer);
    for(const source of current.sounds){try{source.stop();}catch{}source.disconnect();}
    current.sounds.clear();
    for(const track of current.stream?.getTracks()??[])track.stop();
    current.input?.disconnect();
    current.instrument?.stop();
    current.ensembleMix?.disconnect();
    current.metronomeGain?.disconnect();
    current.master?.disconnect();
    if(current.context.state!=='closed')current.context.close().catch(()=>{});
  }

  async start(plan,{listen=false,click=true,liveMetronome=false,backing=true,repeat=false,headphones=false,instrumentProgram=plan.instrumentPreset??plan.instrumentProgram??24,mix={},capture,onMicrophone,onLoadProgress,onRangeNotice,onRecordingNotice,onTick,onComplete,onError}={}) {
    this.stop();
    const AudioContext=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!AudioContext)throw new Error('Audio afspelen is hier niet beschikbaar.');
    const media=globalThis.navigator?.mediaDevices;
    if(listen&&!media?.getUserMedia){
      if(!onMicrophone)throw new Error('Microfoontoegang is niet beschikbaar. Afspelen blijft beschikbaar.');
      listen=false;onMicrophone('unavailable');
    }
    playbackPreset(instrumentProgram);
    const context=new AudioContext(), run={context,sounds:new Set(),partId:plan.partId,instrumentProgram,liveMetronome,clickEnabled:click,hadMetronome:click,
      mix:Object.assign(Object.create(null),structuredClone(mix)),pendingPrograms:new Map()};
    this.active=run;
    try {
      const resumed=context.resume();
      const stream=listen?media.getUserMedia({audio:{autoGainControl:false,noiseSuppression:false,echoCancellation:false},video:false}).then(value=>{
        if(this.active===run){run.stream=value;onMicrophone?.('active');}
        else for(const track of value.getTracks())track.stop();
      }).catch(error=>{
        if(!onMicrophone)throw error;
        if(this.active===run){
          listen=false;
          onMicrophone(['NotAllowedError','PermissionDeniedError'].includes(error?.name)?'denied':'unavailable');
        }
      }):null;
      await Promise.all([resumed,stream]);
      if(this.active!==run)return false;

      const destination=capture?await capture.connect(context):context.destination;
      if(this.active!==run)return false;
      run.master=context.createGain();
      run.master.gain.value=.55;
      run.master.connect(destination);
      if(liveMetronome){
        // Keep the clock and queued sources intact when the score click is muted.
        // Count-in clicks connect directly to the master and remain independent.
        run.metronomeGain=context.createGain();
        run.metronomeGain.gain.value=Number(run.clickEnabled);
        run.metronomeGain.connect(run.master);
      }
      const notes=backing?(plan.playbackNotes??plan.notes):[];
      if(notes.length){
        const loading=onLoadProgress?value=>{if(this.active===run)onLoadProgress(value);}:undefined;
        const sounding=plan.tracks?new Set(notes.map(note=>note.partId)):undefined;
        const recordingNotice=unavailable=>{
          if(this.active!==run)return;
          if(sounding){
            const silent=[...unavailable.keys()].filter(partId=>sounding.has(partId)).length;
            run.ensembleMix.gain.value=1/Math.sqrt(Math.max(1,sounding.size-silent));
          }
          onRecordingNotice?.(unavailable);
        };
        if(plan.tracks){
          const tracks=plan.tracks.filter(track=>sounding.has(track.id)||track.id===plan.partId);
          run.ensembleMix=context.createGain();
          run.ensembleMix.gain.value=1/Math.sqrt(sounding.size);
          run.ensembleMix.connect(run.master);
          run.instrument=await this.instrumentFactory(context,run.ensembleMix,instrumentProgram,{tracks,activePartId:plan.partId,notes,mix:run.mix,onLoadProgress:loading,onRecordingNotice:recordingNotice});
        }else run.instrument=await this.instrumentFactory(context,run.master,instrumentProgram,{activePartId:plan.partId,notes,mix:run.mix,onLoadProgress:loading,onRecordingNotice:recordingNotice});
        if(this.active!==run){run.instrument.stop();return false;}
        for(let chosen=instrumentProgram;chosen!==run.instrumentProgram;){
          chosen=run.instrumentProgram;
          await run.instrument.setProgram?.(chosen);
          if(this.active!==run)return false;
        }
        for(const [partId,program] of run.pendingPrograms){
          run.pendingPrograms.delete(partId);
          await run.instrument.setPartProgram?.(partId,program);
          if(this.active!==run)return false;
        }
        for(const [partId,settings] of Object.entries(run.mix))run.instrument.setPartMix?.(partId,settings);
        if(run.instrument.outsideRange?.size)onRangeNotice?.(run.instrument.outsideRange);
      }
      let analyser=null, frame=null;
      if(listen){
        analyser=context.createAnalyser();
        const size=2**Math.ceil(Math.log2(context.sampleRate*.12));
        analyser.fftSize=clip(size,4096,16384);
        frame=new Float32Array(analyser.fftSize);
        run.input=context.createMediaStreamSource(run.stream);
        run.input.connect(analyser);
      }
      const countIn=plan.countInDuration??0;
      const wait=Math.max(listen?.34:.08,(run.instrument?.openingLead??0)+.035-countIn);
      const rate=context.sampleRate;
      const frameTime=time=>Math.round(time*rate)/rate;
      const start=frameTime(context.currentTime+wait+countIn), monitor=new PracticeAttackMonitor(), observations=[];
      const countInTicks=plan.countInClicks??[];
      const scoreTicks=click||liveMetronome?audibleScoreClicks(plan):[];
      const ticks=[...countInTicks,...scoreTicks];
      const clickOffset=(plan.clickOffsetMs??CLICK_OFFSET_MS.default)/1000;
      const cycle=plan.cycleDuration??plan.duration;
      const period=repeat&&!plan.cycleDuration?Math.max(.02,cycle):cycle;
      const rounds=repeat||plan.loops===null?Infinity:plan.cycleDuration?plan.loops:1;
      const duration=rounds===Infinity?Infinity:plan.duration;
      const positionPlan=plan.cycleDuration&&duration!==plan.duration?{...plan,duration}:plan;
      const clock=plan.tempoLadder?createPracticeRoundClock(plan):null;
      const roundTime=(round,time)=>clock?clock.timeForRound(round,time):time+round*period;
      const clickTime=(pulse,round)=>roundTime(round,pulse.time)+clickOffset;
      const outputEnd=(pulse,round=0)=>Math.max(duration,pulse?clickTime(pulse,round)+CLICK_DURATION:0);
      const countInOutputEnd=outputEnd(countInTicks.at(-1));
      const scoreOutputEnd=ticks.length>countInTicks.length?outputEnd(ticks.at(-1),rounds-1):countInOutputEnd;
      const captureLead=click&&scoreTicks.length||countInTicks.length?Math.min(clickOffset,0):0;
      capture?.start(frameTime(start-countIn+captureLead),frameTime(start+(click?scoreOutputEnd:countInOutputEnd)));
      let clickIndex=0,noteIndex=0,clickRound=0,noteRound=0;
      const positionAt=time=>{
        if(!repeat||plan.cycleDuration)return practicePosition(positionPlan,time,clock);
        const round=Math.max(0,Math.floor(time/period));
        const position=practicePosition(plan,time-round*period);
        return position&&round?{...position,loop:position.loop+round*plan.loops}:position;
      };
      const nextClickTime=()=>ticks[clickIndex]?clickTime(ticks[clickIndex],clickRound):Infinity;
      const nextNoteTime=()=>notes[noteIndex]?roundTime(noteRound,notes[noteIndex].time):Infinity;
      const update=()=>{
        if(this.active!==run||run.paused)return;
        try{
          const time=context.currentTime-start, ahead=time+AUDIO_LOOKAHEAD_SECONDS;
          const audible=run.lastAudible=Math.max(run.lastAudible??-Infinity,audibleTime(context)-start);
          // Do not let a very long unresponsive renderer turn expired clicks
          // into silence while moving still-sustaining notes onto a later beat.
          const nextNote=notes[noteIndex];
          const noteDeadline=nextNote?nextNoteTime()-(run.instrument?.leadTime?.(nextNote)??0):Infinity;
          const lastRendered=context.currentTime-1/rate;
          const missedClick=(run.clickEnabled||ticks[clickIndex]?.countIn)&&frameTime(start+nextClickTime())<lastRendered;
          if(missedClick||frameTime(start+noteDeadline)<lastRendered)throw Error('Afspelen is gestopt omdat het programma te lang niet reageerde. Start de passage opnieuw.');
          while(nextClickTime()<=ahead){
            const onset=nextClickTime();
            const pulse=ticks[clickIndex++];
            const absoluteOnset=frameTime(start+onset);
            if(absoluteOnset>=lastRendered)scheduleClick(run,absoluteOnset,pulse.accent,pulse.countIn?run.master:run.metronomeGain??run.master);
            if(clickIndex===ticks.length&&ticks.length>countInTicks.length&&clickRound+1<rounds){clickIndex=countInTicks.length;clickRound++;}
          }
          while(nextNoteTime()<=ahead+(run.instrument?.maxLead??0)){
            const onset=nextNoteTime();
            const note=notes[noteIndex++];
            const scale=clock?.scaleForRound(noteRound)??1;
            run.instrument.schedule(note,frameTime(start+onset),Math.min(.002+note.duration*scale,(cycle-note.time)*scale+.002),
              frameTime(start+onset+note.duration*scale),scale);
            if(noteIndex===notes.length&&noteRound+1<rounds){noteIndex=0;noteRound++;}
          }
          if(analyser&&time>=0){
            analyser.getFloatTimeDomainData(frame);
            const heard=monitor.ingest(frame,context.sampleRate,time);
            if(heard&&heard.time>=0&&heard.time<duration&&observations.length<MAX_ANALYSIS_EVENTS)observations.push(heard);
          }
          if(audible>=(run.clickEnabled?scoreOutputEnd:countInOutputEnd)&&time>=duration+(listen?.12:0)&&(!capture||capture.finished)){
            this.stop();
            onTick?.(null);
            onComplete?.(observations,{signalUncertain:listen&&!headphones&&Boolean(run.hadMetronome&&scoreTicks.length||notes.length)});
          } else if(onTick){
            const position=positionAt(audible);
            const tickPosition=clickOffset?positionAt(audible-clickOffset):position;
            let metronome=null;
            if(tickPosition&&(run.clickEnabled||tickPosition.countIn===true)){
              const {pulse,pulseCount,pulseLength,pulsePhase,countIn=false,remainingPulses}=tickPosition;
              metronome={pulse,pulseCount,pulseLength,pulsePhase,countIn,...(countIn?{remainingPulses}:{})};
            }
            if(position||metronome)onTick({...position??{time:audible,duration,waiting:true},metronome,clickEnabled:metronome!==null});
          }
        }catch(error){this.stop();onError?.(error);}
      };
      run.update=update;
      run.timer=setInterval(update,16);
      update();
      return this.active===run;
    }catch(error){
      if(this.active!==run)return false;
      this.stop();
      if(['NotAllowedError','PermissionDeniedError'].includes(error?.name))throw new Error('Microfoontoegang is geweigerd. Oefenen zonder microfoon blijft beschikbaar.');
      throw error;
    }
  }
}
