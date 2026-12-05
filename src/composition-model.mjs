import {createChordBuilder,chordDuration,validateChordBuilder,builderFromText,builderToText,insertBuilderBar} from './chord-builder-model.mjs';
import {scoreTempoPoints,tempoAt as evaluatedTempoAt} from './tempo-model.mjs';
import {scoreForPartContext,finalizePartMaterialization} from './materialization-context.mjs';
import {rhythmSymbol,sliceStrumming,strumPatternForDuration} from './strumming.mjs';
import {scaleMeasureRests} from './measure-rhythm.mjs';

const clone=value=>structuredClone(value);
const EPS=1e-9;
const value=fraction=>fraction[0]/fraction[1];
const fraction=number=>{
  if(number===0)return [0,1];
  const sign=number<0?-1:1;let reduced=Math.abs(number),factor=1;
  while(reduced>256){reduced/=2;factor*=2;}
  const result=chordDuration(reduced);return rational(result[0]*factor*sign,result[1]);
};
const gcd=(a,b)=>{while(b)[a,b]=[b,a%b];return Math.abs(a)||1;};
const rational=(n,d=1)=>{const g=gcd(n,d);if(!Number.isSafeInteger(n)||!Number.isSafeInteger(d)||!d)throw new Error('De timing is te groot voor een exacte breuk.');return [n/g,d/g];};
const add=(a,b)=>{const g=gcd(a[1],b[1]);return rational(a[0]*(b[1]/g)+b[0]*(a[1]/g),a[1]*(b[1]/g));};
const sub=(a,b)=>add(a,[-b[0],b[1]]);
const mul=(a,b)=>rational(a[0]*b[0],a[1]*b[1]);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const length=bar=>bar.length??bar.duration;
const capacity=bar=>bar.capacityDuration?chordDuration(bar.capacityDuration):rational(bar.meter[0]*4,bar.meter[1]);
const barFields=['repeatStart','repeatEnd','beginBarline','endBarline','finalBarline','volta','endingText','text','sectionLetter','sectionName','break','breakMark','coda','toCoda'];
const modelState=model=>({metadata:model.metadata,bars:model.bars});

// A stale editor must never overwrite a newly imported or independently edited
// score. This is a deterministic revision guard, not a source-file digest.
function signature(score){let hash=2166136261;for(const char of JSON.stringify(score)){hash^=char.charCodeAt(0);hash=Math.imul(hash,16777619);}return (hash>>>0).toString(16);}
function source(score,partId){
  const part=score?.parts?.find(row=>row.id===partId),grid=part?.measures??score?.measures;
  if(!part||!Array.isArray(grid)||!grid.length)throw new Error('Kies een bestaande partij met maten.');
  for(const bar of grid)if(!Number.isFinite(bar.start)||!Number.isFinite(length(bar))||length(bar)<=0)throw new Error('De bron heeft geen geldige maatindeling.');
  return {part,grid};
}
function keyAt(score,part,grid,index){
  let key=part.key??score.key??'C',mode=part.mode??score.mode??'major';
  for(let i=0;i<=index;i++){if(grid[i].key!==undefined)key=grid[i].key;if(grid[i].mode!==undefined)mode=grid[i].mode;}
  return `${String(key).replace(/m$/,'')}${mode==='minor'||String(key).endsWith('m')?'m':''}`;
}
const tempoAt=(score,beat)=>evaluatedTempoAt(scoreTempoPoints(score),beat);
function locate(grid,beat,{edge='start'}={}){
  if(edge==='end')for(let i=grid.length-1;i>=0;i--)if(beat>grid[i].start+EPS&&beat<=grid[i].start+length(grid[i])+EPS)return i;
  for(let i=0;i<grid.length;i++)if(beat>=grid[i].start-EPS&&beat<grid[i].start+length(grid[i])-EPS)return i;
  return null;
}

/** Open an inclusive, zero-based range as cards bound to the original score.
 * Gaps and carried harmonies are explicit editor cards, with bindings that let
 * apply distinguish them from newly authored N.C. symbols. No source is lost. */
export function builderFromScore(score,partId,{first=0,last,chordsOnly=false}={}){
  const container=score,{part,grid}=source(score,partId);score=scoreForPartContext(score,part);last??=grid.length-1;
  if(!Number.isInteger(first)||!Number.isInteger(last)||first<0||last<first||last>=grid.length)throw new Error('Kies een bestaand maatbereik.');
  const model=createChordBuilder({cells:[],metadata:{title:score.title??'Mijn compositie',artist:score.artist??'',composer:score.composer??'',
    key:keyAt(score,part,grid,first),tempo:tempoAt(score,grid[first].start),meter:[grid[first].numerator??4,grid[first].denominator??4],...(part.capo!==undefined?{capo:part.capo}:{})}});
  const chords=(part.chords??[]).map((event,index)=>({event,index})).sort((a,b)=>a.event.beat-b.event.beat||a.index-b.index);
  for(let index=first;index<=last;index++){
    const original=grid[index],start=original.start,end=start+length(original),meter=[original.numerator??4,original.denominator??4];
    const bar={...clone(original),id:`bar-${model.nextId++}`,meter,key:keyAt(score,part,grid,index),tempo:tempoAt(score,start),
      sourceMeasureIndex:index,chords:[],notes:[]};
    delete bar.start;delete bar.length;delete bar.duration;delete bar.numerator;delete bar.denominator;delete bar.mode;
    if(Math.abs(length(original)-meter[0]*4/meter[1])>EPS)bar.capacityDuration=fraction(length(original));
    const boundaries=new Set([start,end]);
    for(const {event} of chords){if(event.beat>start+EPS&&event.beat<end-EPS)boundaries.add(event.beat);if(event.duration&&event.beat+event.duration>start+EPS&&event.beat+event.duration<end-EPS)boundaries.add(event.beat+event.duration);}
    const points=[...boundaries].sort((a,b)=>a-b);
    for(let at=0;at<points.length-1;at++){
      const begin=points[at],stop=points[at+1];let active;
      for(const row of chords){if(row.event.beat>begin+EPS)break;if(row.event.duration==null||row.event.beat+row.event.duration>begin+EPS)active=row;else active=undefined;}
      const item={id:`chord-${model.nextId++}`,symbol:active?.event.symbol??'N.C.',duration:fraction(stop-begin),
        sourceChordIndex:active?.index??null,sourcePlaceholder:!active,
        ...(active&&begin>active.event.beat+EPS?{compositionContinuation:true,compositionGroup:`source-chord-${active.index}`}:{})};
      if(active?.event.strumming){
        item.strumming=sliceStrumming(active.event.strumming,begin-active.event.beat,stop-begin);
      }
      if(active)item.compositionGroup=`source-chord-${active.index}`;
      bar.chords.push(item);
    }
    if(!chordsOnly)for(const [noteIndex,note] of (part.notes??[]).entries())if(note.beat>=start-EPS&&note.beat<end-EPS){
      const bound={...clone(note),id:`note-${noteIndex}`,sourceNoteIndex:noteIndex,offset:fraction(note.beat-start),duration:fraction(note.duration)};
      delete bound.beat;bar.notes.push(bound);
    }
    model.bars.push(bar);
  }
  if(!chordsOnly)model.compositionBinding={version:1,partId,first,last,sourceSignature:signature(container),sourceIdentity:{origin:clone(score.origin??null),recognition:clone(score.recognition??null)},
    sourceMeasureCount:grid.length,originalState:clone(modelState(model))};
  return model;
}

/** The editable text is the authored music, not a JSON dump of bound notes or
 * source recognition. Source bindings live in the bound model throughout. */
export function compositionToText(model){
  if(!model?.compositionBinding)return builderToText(model);
  const printable=clone(model);
  printable.bars=model.bars.map(bar=>{
    const result={id:bar.id,meter:clone(bar.meter),tempo:bar.tempo,key:bar.key,chords:clone(bar.chords)};
    for(const field of barFields)if(bar[field]!==undefined)result[field]=clone(bar[field]);
    return result;
  });
  return builderToText(printable);
}

const barSignature=bar=>JSON.stringify([bar.meter,bar.key,bar.tempo,bar.chords.map(item=>[item.symbol,chordDuration(item.duration)]),barFields.map(field=>bar[field]??null)]);
function textBarAlignment(oldBars,newBars){
  if(oldBars.length===newBars.length)return newBars.map((_,index)=>index);
  const old=oldBars.map(barSignature),fresh=newBars.map(barSignature),n=old.length,m=fresh.length;
  const prefix=Array.from({length:n+1},()=>new Uint16Array(m+1)),suffix=Array.from({length:n+1},()=>new Uint16Array(m+1));
  for(let i=0;i<n;i++)for(let j=0;j<m;j++)prefix[i+1][j+1]=old[i]===fresh[j]?prefix[i][j]+1:Math.max(prefix[i][j+1],prefix[i+1][j]);
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)suffix[i][j]=old[i]===fresh[j]?suffix[i+1][j+1]+1:Math.max(suffix[i+1][j],suffix[i][j+1]);
  const anchors=[],best=prefix[n][m];
  for(let i=0;i<n;i++)for(let j=0;j<m;j++)if(old[i]===fresh[j]&&prefix[i][j]+1+suffix[i+1][j+1]===best)anchors.push([i,j]);
  const ambiguous=()=>{throw new Error('Deze tekstwijziging maakt niet duidelijk welke bronmaat bij de bestaande noten hoort. Voeg of verwijder deze maten met de maatkaarten; daarna kun je de tekst verder bewerken.');};
  if(anchors.length!==best)ambiguous();
  anchors.sort((a,b)=>a[0]-b[0]);
  const alignment=Array(m).fill(null);let previousOld=-1,previousNew=-1;
  for(const [oldIndex,newIndex] of [...anchors,[n,m]]){
    const oldGap=oldIndex-previousOld-1,newGap=newIndex-previousNew-1;
    if(oldGap&&newGap&&oldGap!==newGap)ambiguous();
    if(oldGap===newGap)for(let offset=1;offset<=newGap;offset++)alignment[previousNew+offset]=previousOld+offset;
    if(oldIndex<n)alignment[newIndex]=oldIndex;
    previousOld=oldIndex;previousNew=newIndex;
  }
  return alignment;
}

/** Merge text edits back into the bound cards. Equal-sized excerpts retain
 * their ordinal source identities. Structural changes use unique unchanged
 * musical anchors; ambiguous deletions never silently detach source notes. */
export function mergeCompositionText(boundModel,text){
  if(!boundModel?.compositionBinding)throw new Error('Open de bestaande partij eerst als gebonden maatkaarten.');
  const parsed=builderFromText(text),alignment=textBarAlignment(boundModel.bars,parsed.bars),next=clone(boundModel);
  next.metadata={...next.metadata,...clone(parsed.metadata)};
  const allocate=prefix=>`${prefix}-${next.nextId++}`;
  next.bars=parsed.bars.map((bar,index)=>{
    const oldIndex=alignment[index],old=oldIndex===null?null:boundModel.bars[oldIndex],result=old?clone(old):{id:allocate('bar'),notes:[]};
    result.meter=clone(bar.meter);result.key=bar.key;result.tempo=bar.tempo;
    for(const field of barFields){if(bar[field]===undefined)delete result[field];else result[field]=clone(bar[field]);}
    if(Object.hasOwn(bar,'label'))result.label=bar.label;
    if(old&&!equal(old.meter,bar.meter)){delete result.capacityDuration;result.compositionTimeStrategy='scale';}
    const oldOffsets=[];let oldOffset=[0,1];
    for(const item of old?.chords??[]){oldOffsets.push(value(oldOffset));oldOffset=add(oldOffset,chordDuration(item.duration));}
    const used=new Set();let offset=[0,1];
    result.chords=bar.chords.map((item,chordIndex)=>{
      let previous;
      if(old?.chords.length===bar.chords.length)previous=old.chords[chordIndex];
      else if(old){
        let at=oldOffsets.findLastIndex(start=>start<=value(offset)+EPS);if(at>=0)previous=old.chords[at];
      }
      const first=previous&&!used.has(previous.id),card={...(previous?clone(previous):{}),id:first?previous.id:allocate('chord'),symbol:item.symbol,duration:chordDuration(item.duration)};
      if(item.strumming!==undefined)card.strumming=clone(item.strumming);
      else delete card.strumming;
      if(previous){
        used.add(previous.id);
        if(!first){card.compositionContinuation=true;card.compositionGroup=previous.compositionGroup??previous.id;}
        if(card.sourcePlaceholder&&card.symbol!=='N.C.')card.sourcePlaceholder=false;
      }
      offset=add(offset,card.duration);return card;
    });
    return result;
  });
  return next;
}

function fullBars(score,part,grid,model){
  const {first,last}=model.compositionBinding;
  const unedited=index=>({sourceMeasureIndex:index,meter:[grid[index].numerator??4,grid[index].denominator??4],capacityDuration:fraction(length(grid[index])),
    tempo:tempoAt(score,grid[index].start),key:keyAt(score,part,grid,index),unmodified:true});
  return [...Array.from({length:first},(_,i)=>unedited(i)),...clone(model.bars),...Array.from({length:grid.length-last-1},(_,i)=>unedited(last+i+1))];
}
function makeMapping(grid,bars){
  const sourceMeasureToEdited=Array(grid.length).fill(null),editedMeasureToSource=[],intervals=[];
  let start=[0,1];
  for(const [editedIndex,bar] of bars.entries()){
    const sourceIndex=bar.sourceMeasureIndex??null,span=capacity(bar);
    if(sourceIndex!==null){if(!Number.isInteger(sourceIndex)||sourceIndex<0||sourceIndex>=grid.length||sourceMeasureToEdited[sourceIndex]!==null)throw new Error('Iedere bronmaat mag maar één keer aan een maatkaart gekoppeld zijn.');sourceMeasureToEdited[sourceIndex]=editedIndex;}
    editedMeasureToSource.push(sourceIndex);
    const old=sourceIndex===null?null:grid[sourceIndex];
    intervals.push({sourceIndex,editedIndex,sourceStart:old?.start??null,sourceLength:old?length(old):null,editedStart:value(start),editedLength:value(span),
      editedStartFraction:[...start],editedLengthFraction:span,strategy:bar.compositionTimeStrategy??'scale'});
    start=add(start,span);
  }
  const result={sourceMeasureToEdited,editedMeasureToSource,intervals,deletedMeasures:sourceMeasureToEdited.flatMap((entry,index)=>entry===null?[index]:[]),
    insertedMeasures:editedMeasureToSource.flatMap((entry,index)=>entry===null?[index]:[]),sourceLength:grid.at(-1).start+length(grid.at(-1)),editedLength:value(start),parts:{}};
  result.mapBeat=(beat,options={})=>remapCompositionBeat(result,beat,options);
  result.mapMeasure=(index,{oneBased=false,deleted='null'}={})=>{
    const old=index-(oneBased?1:0),mapped=sourceMeasureToEdited[old];
    if(mapped!=null)return mapped+(oneBased?1:0);
    if(deleted!=='nearest'||!Number.isInteger(old))return null;
    for(let distance=1;distance<=grid.length;distance++)for(const candidate of [old+distance,old-distance])if(sourceMeasureToEdited[candidate]!=null)return sourceMeasureToEdited[candidate]+(oneBased?1:0);
    return null;
  };
  return result;
}

/** Serializable intervals can also be used after loading a saved edit. */
export function remapCompositionBeat(mapping,beat,{edge='start',deleted='null'}={}){
  if(!Number.isFinite(beat)||beat<0)return null;
  if(Math.abs(beat-mapping.sourceLength)<EPS)return mapping.editedLength;
  const candidates=mapping.intervals.filter(row=>row.sourceIndex!==null);
  const match=candidates.find(row=>edge==='end'?beat>row.sourceStart+EPS&&beat<=row.sourceStart+row.sourceLength+EPS:beat>=row.sourceStart-EPS&&beat<row.sourceStart+row.sourceLength-EPS);
  if(match){
    const offset=sub(fraction(beat),fraction(match.sourceStart));
    const factor=match.strategy==='keep'?[1,1]:mul(match.editedLengthFraction,[...fraction(match.sourceLength)].reverse());
    return value(add(match.editedStartFraction,mul(offset,factor)));
  }
  if(beat>mapping.sourceLength)return mapping.editedLength+beat-mapping.sourceLength;
  if(deleted!=='nearest'||!candidates.length)return null;
  const nearest=[...candidates].sort((a,b)=>Math.min(Math.abs(beat-a.sourceStart),Math.abs(beat-a.sourceStart-a.sourceLength))-Math.min(Math.abs(beat-b.sourceStart),Math.abs(beat-b.sourceStart-b.sourceLength)))[0];
  return beat<nearest.sourceStart?nearest.editedStart:nearest.editedStart+nearest.editedLength;
}

function mappedEvent(event,mapping){
  const beat=mapping.mapBeat(event.beat);if(beat===null)return null;
  const output={...clone(event),beat};
  if(event.duration!=null){const end=mapping.mapBeat(event.beat+event.duration,{edge:'end',deleted:'nearest'});output.duration=Math.max(EPS,(end??beat+event.duration)-beat);}
  return output;
}
function sourceSegments(event,grid,mapping){
  const end=event.beat+event.duration,segments=[];
  for(const [index,bar] of grid.entries()){
    const first=Math.max(event.beat,bar.start),last=Math.min(end,bar.start+length(bar));
    if(last<=first+EPS||mapping.sourceMeasureToEdited[index]===null)continue;
    const span=mapping.intervals[mapping.sourceMeasureToEdited[index]],factor=span.strategy==='keep'?1:span.editedLength/span.sourceLength;
    const beat=span.editedStart+(first-bar.start)*factor,duration=(last-first)*factor;
    const previous=segments.at(-1);
    if(previous&&Math.abs(previous.beat+previous.duration-beat)<EPS)previous.duration+=duration;else segments.push({beat,duration});
  }
  if(end>mapping.sourceLength+EPS){const first=Math.max(event.beat,mapping.sourceLength);segments.push({beat:mapping.editedLength+first-mapping.sourceLength,duration:end-first});}
  return segments;
}
function remapTimedExpression(expression,sourceBeat,sourceDuration,mapping,{attack=true}={}){
  if(!expression)return;
  if(!attack){if(expression.grace)delete expression.grace;if(expression.hairpin)delete expression.hairpin;return;}
  if(!expression.hairpin)return;
  const span=expression.hairpin.beats??sourceDuration;if(!Number.isFinite(span))return;
  const start=mapping.mapBeat(sourceBeat,{deleted:'nearest'}),end=mapping.mapBeat(sourceBeat+span,{edge:'end',deleted:'nearest'});
  if(start===null||end===null)throw Error('De dynamische overgang kan niet naar de nieuwe maatindeling worden verplaatst. Controleer eerst het bereik van de overgang.');
  const duration=value(sub(fraction(end),fraction(start)));
  if(duration<-EPS)throw Error('De nieuwe maatvolgorde keert een dynamische overgang om. Verwijder of splits eerst die overgang.');
  if(duration<=EPS)delete expression.hairpin;else expression.hairpin.beats=duration;
}
function splitNote(note,segments,bars,mapping,{forceSplit=false}={}){
  const pieces=[];
  for(const segment of segments){
    let at=fraction(segment.beat),stop=add(at,fraction(segment.duration));
    while(value(at)<value(stop)-EPS){
      const index=mapping.intervals.findIndex(row=>value(at)>=row.editedStart-EPS&&value(at)<row.editedStart+row.editedLength-EPS);
      const span=mapping.intervals[index],bar=bars[index];
      let end=value(stop);
      if(span&&(forceSplit||bar?.rhythmUnit||Math.abs(span.editedLength-(span.sourceLength??span.editedLength))>EPS))end=Math.min(end,span.editedStart+span.editedLength);
      if(bar?.rhythmUnit)end=Math.min(end,value(add(at,chordDuration(bar.rhythmUnit))));
      const finish=fraction(end);pieces.push({...clone(note),beat:value(at),duration:value(sub(finish,at))});at=finish;
    }
  }
  for(let index=0;index<pieces.length;index++){
    const item=pieces[index],before=pieces[index-1],after=pieces[index+1];
    // Expression durations are already physical written-note durations. A
    // later dynamic/articulation edit must not restore the pre-meter value.
    if(item.expression?.duration!==undefined){if(item.duration<=256)item.expression.duration=item.duration;else delete item.expression.duration;}
    remapTimedExpression(item.expression,note.beat,note.duration,mapping,{attack:index===0&&(forceSplit||mapping.mapBeat(note.beat)!==null)});
    if(item.expression&&!Object.keys(item.expression).length)delete item.expression;
    if(before&&Math.abs(before.beat+before.duration-item.beat)<EPS)item.tieEnd=true;
    else if(index)delete item.tieEnd;
    if(after&&Math.abs(item.beat+item.duration-after.beat)<EPS)item.tieStart=true;
    else if(index<pieces.length-1)delete item.tieStart;
    if(index){delete item.technique;delete item.slurs;delete item.beams;}
  }
  return pieces;
}
function notePayload(bound){const result=clone(bound);for(const field of ['id','sourceNoteIndex','offset','duration'])delete result[field];return result;}
function renderNotes(part,selected,grid,bars,mapping,originalState){
  const bindings=new Map(),originals=new Map();
  if(selected)for(const bar of bars)for(const note of bar.notes??[])bindings.set(note.sourceNoteIndex,{note,bar});
  if(selected)for(const bar of originalState.bars)for(const note of bar.notes??[])originals.set(note.sourceNoteIndex,note);
  const rows=[],deleted=[],noteMap=Array.from({length:part.notes?.length??0},()=>[]);
  for(const [sourceIndex,event] of (part.notes??[]).entries()){
    let payload=event,segments,forceSplit=false;
    const binding=bindings.get(sourceIndex),original=originals.get(sourceIndex);
    if(binding&&original&&!equal(binding.note,original)){
      const span=mapping.intervals.find(row=>bars[row.editedIndex]===binding.bar);
      payload={...clone(event),...notePayload(binding.note)};
      segments=[{beat:span.editedStart+value(binding.note.offset),duration:value(chordDuration(binding.note.duration))}];
      forceSplit=true;
    }else if(selected&&original&&!binding)segments=[];
    else segments=sourceSegments(event,grid,mapping);
    if(!segments.length){deleted.push({sourceIndex,event:clone(event)});continue;}
    for(const [piece,note] of splitNote(payload,segments,bars,mapping,{forceSplit}).entries()){
      if(note.repeatTieTo!==undefined){const target=mapping.mapMeasure(note.repeatTieTo,{oneBased:true});if(target===null)delete note.repeatTieTo;else note.repeatTieTo=target;}
      rows.push({sourceIndex,note,attack:piece===0&&(forceSplit||mapping.mapBeat(payload.beat)!==null)});
    }
  }
  rows.sort((a,b)=>a.note.beat-b.note.beat||a.sourceIndex-b.sourceIndex);
  rows.forEach((row,index)=>noteMap[row.sourceIndex].push(index));
  return {notes:rows.map(row=>row.note),attacks:rows.map(row=>row.attack),noteMap,deleted};
}

function renderChords(part,selected,bars,mapping,originalState){
  const rows=[],deleted=[],chordMap=Array.from({length:part.chords?.length??0},()=>[]);
  const editedSource=new Set(selected?originalState.bars.map(bar=>bar.sourceMeasureIndex):[]),represented=new Set(originalState.bars.flatMap(bar=>bar.chords.map(item=>item.sourceChordIndex)));
  for(const [sourceIndex,event] of (part.chords??[]).entries()){
    const span=mapping.intervals.find(row=>row.sourceIndex!==null&&event.beat>=row.sourceStart-EPS&&event.beat<row.sourceStart+row.sourceLength-EPS);
    if(selected&&span&&editedSource.has(span.sourceIndex)&&represented.has(sourceIndex))continue;
    const chord=mappedEvent(event,mapping);if(chord)rows.push({sourceIndex,chord});else deleted.push({sourceIndex,event:clone(event)});
  }
  if(selected){
    const originalCards=new Map(originalState.bars.flatMap(bar=>bar.chords.map(item=>[item.id,item]))),groups=[];
    for(const [index,bar] of bars.entries()){
      if(bar.unmodified)continue;
      let offset=[0,1];
      for(const item of bar.chords){
        const span=mapping.intervals[index],beat=value(add(span.editedStartFraction,offset)),duration=chordDuration(item.duration),original=originalCards.get(item.id);
        offset=add(offset,duration);
        if(item.sourcePlaceholder&&item.symbol==='N.C.')continue;
        const sourceIndex=item.sourceChordIndex??null,previous=groups.at(-1),group=item.compositionGroup??item.id;
        const rhythmChanged=!equal(item.strumming,original?.strumming)||
          (item.symbol!==original?.symbol&&(Boolean(item.strumming)||Boolean(rhythmSymbol(item.symbol))||Boolean(rhythmSymbol(original?.symbol))));
        if(!rhythmChanged&&item.compositionContinuation&&previous&&previous.group===group&&previous.chord.symbol===item.symbol&&Math.abs(previous.chord.beat+previous.chord.duration-beat)<EPS){previous.chord.duration=value(add(fraction(previous.chord.duration),duration));continue;}
        // A carried, unchanged source harmony that began before this editing
        // range is already present as its original source event.
        if(item.compositionContinuation&&sourceIndex!==null&&!groups.some(row=>row.sourceIndex===sourceIndex)&&
          (part.chords[sourceIndex]?.beat??Infinity)<mapping.intervals[index].sourceStart-EPS&&original&&item.symbol===original.symbol&&!rhythmChanged)continue;
        const base=sourceIndex!==null?part.chords[sourceIndex]:{};
        const chord={...clone(base),beat,symbol:item.symbol,duration:value(duration)};
        if(rhythmChanged){
          if(item.strumming===undefined)delete chord.strumming;
          else chord.strumming=strumPatternForDuration(item.strumming,chord.duration);
          chord.strummingMaterialized=false;
        }
        groups.push({sourceIndex,group,chord});
      }
    }
    rows.push(...groups);
    for(const [sourceIndex,event] of (part.chords??[]).entries())if(!rows.some(row=>row.sourceIndex===sourceIndex)&&!deleted.some(row=>row.sourceIndex===sourceIndex))deleted.push({sourceIndex,event:clone(event)});
  }
  rows.sort((a,b)=>a.chord.beat-b.chord.beat||(a.sourceIndex??Infinity)-(b.sourceIndex??Infinity));
  rows.forEach((row,index)=>{if(row.sourceIndex!==null)chordMap[row.sourceIndex].push(index);});
  return {chords:rows.map(row=>row.chord),chordMap,deleted};
}

function renderGrid(oldGrid,referenceGrid,bars,mapping,score,part){
  let effectiveKey=part?.key??score.key??'C',effectiveMode=part?.mode??score.mode??'major';
  const contexts=oldGrid.map(bar=>{if(bar.key!==undefined)effectiveKey=bar.key;if(bar.mode!==undefined)effectiveMode=bar.mode;return {key:effectiveKey,mode:effectiveMode};});
  return bars.map((bar,index)=>{
    const sourceIndex=bar.sourceMeasureIndex??null,span=mapping.intervals[index];
    const original=sourceIndex===null?{}:clone(oldGrid[sourceIndex]??referenceGrid[sourceIndex]);
    const output={...original,start:span.editedStart,length:span.editedLength,numerator:bar.meter[0],denominator:bar.meter[1],label:bar.label??original.label??String(index+1)};
    scaleMeasureRests(output,span);
    if(mapping.insertedMeasures.length&&/^\d+$/.test(String(output.label)))output.label=String(index+1);
    delete output.duration;
    if(sourceIndex===null){output.compositionInserted=true;output.sourceMeasureIndex=null;}
    else output.sourceMeasureIndex=Object.hasOwn(original,'sourceMeasureIndex')?original.sourceMeasureIndex:sourceIndex;
    if(part?.id===mapping.partId||!part){
      if(!bar.unmodified){output.key=bar.key.replace(/m$/,'');output.mode=bar.key.endsWith('m')?'minor':'major';for(const field of barFields){if(bar[field]===undefined)delete output[field];else output[field]=clone(bar[field]);}}
      else if(contexts[sourceIndex])Object.assign(output,contexts[sourceIndex]);
    }else if(contexts[sourceIndex])Object.assign(output,contexts[sourceIndex]);
    return output;
  });
}

function remapPerformanceOrder(order,mapping){
  return order.flatMap(number=>{
    const mapped=mapping.mapMeasure(number,{oneBased:true});if(mapped===null)return [];
    const index=mapped-1,before=[];
    for(let at=index-1;at>=0&&mapping.editedMeasureToSource[at]===null;at--)before.unshift(at+1);
    const after=[];
    if(index===mapping.intervals.length-1||mapping.editedMeasureToSource.slice(index+1).every(row=>row===null))for(let at=index+1;at<mapping.intervals.length;at++)after.push(at+1);
    return [...before,mapped,...after];
  });
}

function cumulativeDeleted(previous,current,revision){
  const stamp=rows=>rows.map(row=>({...row,revision}));
  const parts=new Map((previous?.parts??[]).map(row=>[row.partId,clone(row)]));
  for(const row of current.parts){const existing=parts.get(row.partId)??{partId:row.partId,notes:[],chords:[]};existing.notes.push(...stamp(row.notes));existing.chords.push(...stamp(row.chords));if(row.unpitchedNotes?.length)existing.unpitchedNotes=[...(existing.unpitchedNotes??[]),...stamp(row.unpitchedNotes)];parts.set(row.partId,existing);}
  return {measures:[...clone(previous?.measures??[]),...stamp(current.measures)],parts:[...parts.values()],tempoMap:[...clone(previous?.tempoMap??[]),...stamp(current.tempoMap)]};
}

function incomingTempo(points,beat){
  if(beat<=0)return {bpm:points[0].bpm};
  let previous=points[0],next;
  for(let index=1;index<points.length;index++){
    if(points[index].beat>=beat-EPS){next=points[index];break;}
    previous=points[index];
  }
  if(next?.transition==='linear')return {bpm:previous.bpm+((next.beforeBpm??next.bpm)-previous.bpm)*(beat-previous.beat)/(next.beat-previous.beat),transition:'linear'};
  return {bpm:previous.bpm};
}

/** Clip each retained source segment analytically. An incoming endpoint and
 * the following segment's initial BPM can differ at the same edited beat;
 * beforeBpm retains both values without approximating the cut with epsilon. */
function renderTempoMap(score,bars,mapping,originalState){
  const points=scoreTempoPoints(score),output=[],authored=new Map((score.tempoMap??[]).map(row=>[row.beat,row]));
  function begin(beat,bpm,extra={}){
    const previous=output.at(-1);
    if(previous&&Math.abs(previous.beat-beat)<EPS){
      const incoming=previous.beforeBpm??previous.bpm,transition=previous.transition;
      Object.assign(previous,clone(extra),{beat,bpm});delete previous.beforeBpm;
      if(transition==='linear'){previous.transition='linear';if(Math.abs(incoming-bpm)>EPS)previous.beforeBpm=incoming;}
      else delete previous.transition;
    }else output.push({...clone(extra),beat,bpm});
  }
  for(const [index,bar] of bars.entries()){
    const span=mapping.intervals[index],old=bar.sourceMeasureIndex==null?null:span.sourceStart,
      original=originalState.bars.find(row=>row.id===bar.id),changed=bar.sourceMeasureIndex==null||original&&bar.tempo!==original.tempo;
    const initial=changed?bar.tempo:evaluatedTempoAt(points,old);
    const initialEvent=old===null?{}:authored.get(old)??{};
    begin(span.editedStart,initial,initialEvent);
    if(old===null){output.push({beat:span.editedStart+span.editedLength,bpm:initial,synthetic:true});continue;}
    const oldEnd=old+span.sourceLength,factor=span.editedLength/span.sourceLength;
    for(const point of points)if(point.beat>old+EPS&&point.beat<oldEnd-EPS)output.push({...clone(authored.get(point.beat)??point),beat:span.editedStart+(point.beat-old)*factor});
    const incoming=incomingTempo(points,oldEnd),end=span.editedStart+span.editedLength;
    output.push({beat:end,...incoming,synthetic:true});
  }
  const last=output.at(-1);
  // Preserve an actual mark at/beyond the final written endpoint too.
  for(const point of score.tempoMap??[])if(point.beat>=mapping.sourceLength-EPS){
    const beat=mapping.mapBeat(point.beat);if(last&&Math.abs(last.beat-beat)<EPS)begin(beat,point.bpm,point);else output.push({...clone(point),beat});
  }
  return output.filter((point,index,list)=>!(point.synthetic&&index&&point.beforeBpm===undefined&&point.transition!=='linear'&&point.bpm===list[index-1].bpm))
    .map(({synthetic,...point})=>point);
}

/** Apply an editor revision to its original score. Structural edits affect the
 * shared timeline; untouched parts retain their payloads and shift in time.
 * Removed source material is archived explicitly, and every surviving source
 * measure/note/chord receives a source-to-edited mapping. */
function applyLocalCompositionEdit(score,partId,model,{allowUnknownSourceChords=true}={}){
  const container=score,{part,grid}=source(score,partId),binding=model?.compositionBinding;
  if(!binding||binding.partId!==partId||binding.sourceSignature!==signature(score))throw new Error('Deze kaarteditor hoort bij een andere of inmiddels gewijzigde bron. Open de huidige partij opnieuw in de kaarteditor.');
  score=scoreForPartContext(score,part);
  const bars=fullBars(score,part,grid,model),mapping=makeMapping(grid,bars);mapping.partId=partId;
  const originalState=binding.originalState;
  if(equal(modelState(model),originalState)){
    for(const row of score.parts)mapping.parts[row.id]={sourceNoteToEdited:(row.notes??[]).map((_,i)=>[i]),sourceChordToEdited:(row.chords??[]).map((_,i)=>[i]),sourceNoteBeats:(row.notes??[]).map(note=>note.beat),sourceNoteDurations:(row.notes??[]).map(note=>note.duration),editedNoteDurations:(row.notes??[]).map(note=>note.duration),editedNoteAttacks:(row.notes??[]).map(()=>true),deletedNotes:[],deletedChords:[]};
    return {score:clone(container),mapping,remap:mapping};
  }
  const check=validateChordBuilder(model),originalCards=new Map(originalState.bars.flatMap(bar=>bar.chords.map(item=>[item.id,item])));
  const errors=check.errors.filter(error=>{
    if(error.code==='bars'&&!model.bars.length&&bars.length)return false;
    const item=model.bars[error.barIndex]?.chords[error.chordIndex];
    return !(allowUnknownSourceChords&&error.code==='chord'&&(originalCards.get(item?.id)?.symbol===item?.symbol||
      Number.isInteger(item?.sourceChordIndex)&&part.chords[item.sourceChordIndex]?.symbol===item.symbol));
  });
  if(errors.length)throw new Error(errors[0].message);
  if(!bars.length)throw new Error('Bewaar minstens één maat in de compositie.');
  const next=clone(score),deleted={measures:mapping.deletedMeasures.map(sourceIndex=>({sourceIndex,measure:clone(grid[sourceIndex])})),parts:[],tempoMap:[]};
  next.measures=renderGrid(score.measures??grid,grid,bars,mapping,score,null);
  next.parts=score.parts.map(original=>{
    const selected=original.id===partId;
    if(!selected&&(part.independent||original.independent)){
      mapping.parts[original.id]={sourceNoteToEdited:(original.notes??[]).map((_,i)=>[i]),sourceChordToEdited:(original.chords??[]).map((_,i)=>[i]),sourceNoteBeats:(original.notes??[]).map(n=>n.beat),sourceNoteDurations:(original.notes??[]).map(n=>n.duration),editedNoteDurations:(original.notes??[]).map(n=>n.duration),editedNoteAttacks:(original.notes??[]).map(()=>true),deletedNotes:[],deletedChords:[]};
      return clone(original);
    }
    const noteResult=renderNotes(original,selected,grid,bars,mapping,originalState),chordResult=renderChords(original,selected,bars,mapping,originalState);
    mapping.parts[original.id]={sourceNoteToEdited:noteResult.noteMap,sourceChordToEdited:chordResult.chordMap,editedNoteDurations:noteResult.notes.map(note=>note.duration),editedNoteAttacks:noteResult.attacks,sourceNoteBeats:(original.notes??[]).map(note=>note.beat),sourceNoteDurations:(original.notes??[]).map(note=>note.duration),
      deletedNotes:noteResult.deleted.map(row=>row.sourceIndex),deletedChords:chordResult.deleted.map(row=>row.sourceIndex)};
    deleted.parts.push({partId:original.id,notes:noteResult.deleted,chords:chordResult.deleted});
    const result={...clone(original),notes:noteResult.notes,chords:chordResult.chords};
    if(original.unpitchedNotes){
      const unpitched=renderNotes({notes:original.unpitchedNotes},false,grid,bars,mapping,originalState);
      result.unpitchedNotes=unpitched.notes;mapping.parts[original.id].sourceUnpitchedNoteToEdited=unpitched.noteMap;
      deleted.parts.at(-1).unpitchedNotes=unpitched.deleted;
    }
    if(selected&&model.metadata.capo!==originalState.metadata.capo){if(model.metadata.capo===undefined)delete result.capo;else result.capo=model.metadata.capo;}
    if(selected&&binding.first===0&&bars[0]?.key!==originalState.bars[0]?.key){result.key=bars[0].key.replace(/m$/,'');result.mode=bars[0].key.endsWith('m')?'minor':'major';}
    if(original.measures)result.measures=renderGrid(original.measures,grid,bars,mapping,score,original);
    if(original.staffClefEdits?.length){
      result.staffClefEdits=original.staffClefEdits.flatMap(edit=>{
        const beat=mapping.mapBeat(edit.beat);
        return beat===null?[]:[{...edit,beat}];
      }).sort((a,b)=>a.beat-b.beat||a.staff-b.staff);
    }
    if(selected&&original.measures)next.measures=clone(result.measures);
    return result;
  });
  for(const [sourceIndex,event] of (score.tempoMap??[]).entries())if(mapping.mapBeat(event.beat)===null)deleted.tempoMap.push({sourceIndex,event:clone(event)});
  next.tempoMap=renderTempoMap(score,bars,mapping,originalState);
  if(model.metadata.title!==originalState.metadata.title)next.title=model.metadata.title;
  if(model.metadata.artist!==originalState.metadata.artist)next.artist=model.metadata.artist;
  if(model.metadata.composer!==originalState.metadata.composer)next.composer=model.metadata.composer;
  if(next.tempoMap[0]?.beat===0)next.tempo=next.tempoMap[0].bpm;
  if(next.measures[0]?.key!==undefined){next.key=next.measures[0].key;next.mode=next.measures[0].mode;}
  if(score.performanceOrder)next.performanceOrder=remapPerformanceOrder(score.performanceOrder,mapping);
  if(next.performanceOrder&&(next.performanceOrder.length===0||next.performanceOrder.length>10000))throw new Error('De bewerkte uitvoeringsroute moet één tot 10.000 maatbezoeken bevatten.');
  // Keep source identity and source recognition verbatim. This explicit edit
  // record describes the derivative; it makes no new source-verification claim.
  const prior=part.compositionEdits??(score.compositionEdits?.partId&&score.compositionEdits.partId!==partId?undefined:score.compositionEdits);
  next.compositionEdits={kind:'derived-composition',partId,sourceIdentity:clone(prior?.sourceIdentity??binding.sourceIdentity),outputVerified:false,
    sourceMeasureToEdited:prior?prior.sourceMeasureToEdited.map(index=>index===null?null:mapping.sourceMeasureToEdited[index]):[...mapping.sourceMeasureToEdited],
    editedMeasureToSource:prior?mapping.editedMeasureToSource.map(index=>index===null?null:prior.editedMeasureToSource[index]):[...mapping.editedMeasureToSource],
    intervals:clone(mapping.intervals),deleted:cumulativeDeleted(prior?.deleted,deleted,binding.sourceSignature)};
  validateCompositionEdits(next.compositionEdits);
  next.parts.find(p=>p.id===partId).compositionEdits=clone(next.compositionEdits);
  finalizePartMaterialization(container,next,partId,score,{explicitIndependentOnly:true,authoredMetadata:true});
  return {score:next,mapping,remap:mapping};
}

/** Card insertion creates the same amount of musical time in each part.
 * An independent part keeps its own original meter, tempo and route. Its
 * insertion position is the corresponding bar slot, or the end if shorter. */
export function applyCompositionEdit(score,partId,model,options={}){
  const active=applyLocalCompositionEdit(score,partId,model,options);
  if(!options.insertInAllParts||!active.mapping.insertedMeasures.length||score.parts.length<2)return active;

  const primary=active.score.parts.find(part=>part.id===partId);
  const grid=primary.measures??active.score.measures;
  const additions=active.mapping.insertedMeasures.map(index=>({
    index,meter:[grid[index].numerator,grid[index].denominator],duration:fraction(grid[index].length),
  }));
  const partMappings=new Map([[partId,active.mapping]]);
  let result=active.score;
  let sharedMapping=primary.independent?null:active.mapping;
  for(const part of score.parts){
    if(part.id===partId)continue;
    if(!part.independent&&sharedMapping){
      partMappings.set(part.id,{...sharedMapping,partId:part.id});
      continue;
    }
    let cards=builderFromScore(result,part.id);
    for(const {index,meter,duration} of additions)cards=insertBuilderBar(cards,Math.min(index,cards.bars.length),{
      meter,capacityDuration:duration,chords:[{symbol:'N.C.',duration,sourcePlaceholder:true}],
    });
    const edited=applyLocalCompositionEdit(result,part.id,cards,options);
    result=edited.score;
    partMappings.set(part.id,edited.mapping);
    if(!part.independent)sharedMapping=edited.mapping;
  }
  // Keep the active part's edit summary as the root summary. Every other
  // part still owns its own provenance and the timing map for its settings.
  result.compositionEdits=active.score.compositionEdits;
  for(const field of ['origin','rhythmUnknown','warnings','recognition']){
    if(Object.hasOwn(score,field))result[field]=clone(score[field]);
    else delete result[field];
  }
  return {...active,score:result,partMappings};
}

/** Validate persisted edit provenance without accepting an unbounded archive.
 * The active score is validated separately by the project reader. */
export function validateCompositionEdits(input){
  const fail=()=>{throw new Error('De compositiebewerking bevat ongeldige of te grote bronkoppelingen.');};
  const object=item=>item!==null&&typeof item==='object'&&!Array.isArray(item);
  const integer=(item,max)=>Number.isInteger(item)&&item>=0&&item<=max;
  const number=(item,max=50000)=>Number.isFinite(item)&&item>=0&&item<=max;
  const array=(items,max,test)=>Array.isArray(items)&&items.length<=max&&items.every(test);
  const fractionPair=item=>Array.isArray(item)&&item.length===2&&integer(item[0],Number.MAX_SAFE_INTEGER)&&Number.isInteger(item[1])&&item[1]>0&&item[1]<=65536;
  let nodes=0;
  function json(item,depth=0){
    if(++nodes>2000000||depth>48)fail();
    if(item===null||item===undefined||typeof item==='boolean')return;
    if(typeof item==='number'){if(!Number.isFinite(item))fail();return;}
    if(typeof item==='string'){if(item.length>1000000)fail();return;}
    if(Array.isArray(item)){if(item.length>100000)fail();for(const value of item)json(value,depth+1);return;}
    if(!object(item)||Object.keys(item).length>1000)fail();
    for(const [key,value] of Object.entries(item)){if(key.length>1000||['__proto__','prototype','constructor'].includes(key))fail();json(value,depth+1);}
  }
  function record(row,depth=0){
    if(depth>32||!object(row)||row.kind!=='derived-composition'||row.outputVerified!==false||!object(row.sourceIdentity))fail();
    if(![null,undefined].includes(row.sourceIdentity.origin)&&!object(row.sourceIdentity.origin)||![null,undefined].includes(row.sourceIdentity.recognition)&&!object(row.sourceIdentity.recognition))fail();
    if(!array(row.sourceMeasureToEdited,1500,index=>index===null||integer(index,1499))||!array(row.editedMeasureToSource,1500,index=>index===null||integer(index,1499)))fail();
    if(!row.sourceMeasureToEdited.length||!row.editedMeasureToSource.length)fail();
    for(const [index,mapped] of row.sourceMeasureToEdited.entries())if(mapped!==null&&row.editedMeasureToSource[mapped]!==index)fail();
    for(const [index,mapped] of row.editedMeasureToSource.entries())if(mapped!==null&&row.sourceMeasureToEdited[mapped]!==index)fail();
    if(!array(row.intervals,1500,span=>object(span)&&(span.sourceIndex===null||integer(span.sourceIndex,1499))&&integer(span.editedIndex,1499)&&
      (span.sourceStart===null||number(span.sourceStart))&&(span.sourceLength===null||number(span.sourceLength,256))&&number(span.editedStart)&&number(span.editedLength,256)&&span.editedLength>0&&
      fractionPair(span.editedStartFraction)&&fractionPair(span.editedLengthFraction)&&['keep','scale'].includes(span.strategy)))fail();
    const deleted=row.deleted;
    const archived=(entry,max)=>object(entry)&&integer(entry.sourceIndex,max)&&object(entry.event);
    if(!object(deleted)||!array(deleted.measures,1500,entry=>object(entry)&&integer(entry.sourceIndex,1499)&&object(entry.measure))||
      !array(deleted.parts,128,part=>object(part)&&typeof part.partId==='string'&&part.partId.length<=1000&&array(part.notes,90000,entry=>archived(entry,89999))&&array(part.chords,25000,entry=>archived(entry,24999))&&
        (part.unpitchedNotes===undefined||array(part.unpitchedNotes,90000,entry=>archived(entry,89999))))||
      !array(deleted.tempoMap,10000,entry=>archived(entry,9999)))fail();
    if(row.previous!==undefined)record(row.previous,depth+1);
  }
  json(input);record(input);
  if(JSON.stringify(input).length>20*1024*1024)fail();
  return input;
}

/** Remap the existing arrangement/settings/practice contract. Deleted rows
 * are dropped only from their active settings lists; `unmapped` preserves them
 * for review/undo. The returned state is isolated from the input. */
export function remapArrangementState(state,mapping){
  const output=clone(state),unmapped=[];
  const zeroFields=new Set(['measure','startMeasure','endMeasure','first','last','anchor']);
  const beatFields=new Set(['beat','startBeat','endBeat']);
  function visit(node,path=[],practice=false){
    if(!node||typeof node!=='object')return node;
    if(Array.isArray(node))return node.flatMap((item,index)=>{
      const kind=path.at(-1),match=/^(source|chord):(\d+)$/.exec(item?.id??'');
      if(match&&['noteOverrides','expressionOverrides','chordSymbolOverrides'].includes(kind)){
        const table=mapping.parts[mapping.partId]?.[kind==='chordSymbolOverrides'?'sourceChordToEdited':'sourceNoteToEdited'],indices=table?.[Number(match[2])];
        if(indices){if(!indices.length)unmapped.push({path:[...path,index],value:clone(item)});return indices.map(id=>{
          const result={...clone(item),id:`${match[1]}:${id}`},duration=mapping.parts[mapping.partId]?.editedNoteDurations?.[id];
          if(kind==='expressionOverrides'&&result.expression?.duration!=null&&duration!==undefined)result.expression.duration=duration;
          if(kind==='expressionOverrides'){
            const part=mapping.parts[mapping.partId],sourceIndex=Number(match[2]);
            remapTimedExpression(result.expression,part?.sourceNoteBeats?.[sourceIndex],part?.sourceNoteDurations?.[sourceIndex],mapping,{attack:part?.editedNoteAttacks?.[id]!==false});
          }
          return result;
        });}
      }
      const generated=/^(accompaniment|walkdown):([\d.eE+-]+):(\d+)$/.exec(item?.id??'');
      if(generated&&['noteOverrides','expressionOverrides'].includes(kind)){
        const beat=mapping.mapBeat(Number(generated[2]));
        if(beat===null){unmapped.push({path:[...path,index],value:clone(item)});return [];}
        const result={...clone(item),id:`${generated[1]}:${beat}:${generated[3]}`};
        if(kind==='expressionOverrides')remapTimedExpression(result.expression,Number(generated[2]),item.expression?.duration,mapping);
        if(kind==='expressionOverrides'&&result.expression?.duration!=null){
          const end=mapping.mapBeat(Number(generated[2])+result.expression.duration,{edge:'end',deleted:'nearest'});
          if(end!==null&&end>beat)result.expression.duration=value(sub(fraction(end),fraction(beat)));
        }
        return [result];
      }
      const mapped=visit(item,[...path,index],practice);if(mapped===null){unmapped.push({path:[...path,index],value:clone(item)});return [];}return [mapped];
    });
    const result={};
    for(const [field,item] of Object.entries(node)){
      const withinPractice=practice||field==='practice'||field==='tempoEdits'||field==='tempoOverrides'||field==='attempts';
      if(field==='lineBreaks'&&Array.isArray(item)){result[field]=[...new Set(item.map(index=>mapping.mapMeasure(index)).filter(index=>index!==null&&index>0))];continue;}
      if(field==='firstMeasure'||field==='lastMeasure')result[field]=mapping.mapMeasure(item,{oneBased:true,deleted:'nearest'});
      else if(zeroFields.has(field)&&Number.isInteger(item)){
        result[field]=mapping.mapMeasure(item,{oneBased:practice&&field==='measure'});if(result[field]===null)return null;
      }else if(beatFields.has(field)&&Number.isFinite(item)){
        result[field]=mapping.mapBeat(item,{edge:field==='endBeat'?'end':'start',deleted:field==='endBeat'?'nearest':'null'});if(result[field]===null)return null;
      }else result[field]=visit(item,[...path,field],withinPractice);
    }
    return result;
  }
  const remapped=visit(output)??{};
  return {state:remapped,unmapped};
}
