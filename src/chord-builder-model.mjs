import { parseChord } from './arrangement.mjs';
import {rhythmSymbol,sliceStrumming,strumPatternForDuration,validStrumming} from './strumming.mjs';

// Durations are reduced rational numbers in quarter-note beats. Keeping them
// exact prevents thirds, dotted values and repeated edits accumulating drift.
const MAX_BARS=1500,MAX_CHORDS=50000,MAX_DENOMINATOR=65536;
const clone=value=>structuredClone(value);
const gcd=(a,b)=>{while(b)[a,b]=[b,a%b];return Math.abs(a)||1;};
function ratio(n,d=1){
  if(!Number.isSafeInteger(n)||!Number.isSafeInteger(d)||d===0)throw new Error('Gebruik een geldige breuk voor de duur.');
  if(d<0){n=-n;d=-d;}
  const divisor=gcd(n,d);return [n/divisor,d/divisor];
}
const add=(a,b)=>{const common=gcd(a[1],b[1]);return ratio(a[0]*(b[1]/common)+b[0]*(a[1]/common),a[1]*(b[1]/common));};
const subtract=(a,b)=>add(a,[-b[0],b[1]]);
const multiply=(a,b)=>ratio(a[0]*b[0],a[1]*b[1]);
const fractionValue=fraction=>fraction[0]/fraction[1];
const sameRatio=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const silent=symbol=>/^(?:N\.?C\.?|-)$/i.test(symbol);
const symbolText=value=>{
  const symbol=String(value??'').trim();
  return silent(symbol)?'N.C.':/^[rx]$/i.test(symbol)?symbol.toUpperCase():symbol;
};
const sameMeter=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a[0]===b[0]&&a[1]===b[1];
const META_FIELDS=['title','artist','composer','key','tempo','meter','capo','comments'];
const BAR_FIELDS=['id','meter','tempo','key','chords'];
function extrasText(object,excluded){
  const extra=Object.fromEntries(Object.entries(object).filter(([key,value])=>!excluded.includes(key)&&value!==undefined));
  return Object.keys(extra).length?JSON.stringify(extra):null;
}
function readExtras(text,reserved){
  let extra;try{extra=JSON.parse(text);}catch{throw new Error('De extra maatinformatie bevat onleesbare JSON.');}
  if(!extra||Array.isArray(extra)||typeof extra!=='object'||Object.keys(extra).some(key=>reserved.includes(key)))throw new Error('Gebruik de gewone akkoord- en maatvelden voor de timing en bladinformatie.');
  return extra;
}

export const CHORD_DURATIONS=Object.freeze([
  ['whole','Hele noot',[4,1]],['half','Halve noot',[2,1]],['half-dot','Gepuntueerde halve',[3,1]],
  ['quarter','Kwartnoot',[1,1]],['quarter-dot','Gepuntueerde kwart',[3,2]],
  ['eighth','Achtste noot',[1,2]],['eighth-dot','Gepuntueerde achtste',[3,4]],
  ['sixteenth','Zestiende noot',[1,4]],['sixteenth-dot','Gepuntueerde zestiende',[3,8]],
  ['thirty-second','Tweeëndertigste noot',[1,8]],['quarter-triplet','Kwartentriool',[2,3]],
  ['eighth-triplet','Achtstentriool',[1,3]],
].map(([id,label,duration])=>Object.freeze({id,label,duration:Object.freeze(duration),beats:fractionValue(duration)})));

/** Accept a quarter-beat fraction, a numeric beat count, a preset ID, or a
 * written duration {denominator:4,dots:1} for a dotted quarter note. */
export function chordDuration(value){
  let result;
  if(Array.isArray(value)&&value.length===2)result=ratio(value[0],value[1]);
  else if(value&&typeof value==='object'){
    if(Object.hasOwn(value,'numerator'))result=ratio(value.numerator,value.denominator);
    else{
      const {denominator,dots=0}=value;
      if(![1,2,4,8,16,32,64,128].includes(denominator)||!Number.isInteger(dots)||dots<0||dots>3)throw new Error('Kies een geldige nootwaarde met nul tot drie punten.');
      result=ratio(4*(2**(dots+1)-1),denominator*2**dots);
    }
  }else{
    const preset=CHORD_DURATIONS.find(item=>item.id===value);
    if(preset)return [...preset.duration];
    const text=String(value??'').trim(),fraction=/^(\d+)\/(\d+)$/.exec(text);
    if(fraction)result=ratio(Number(fraction[1]),Number(fraction[2]));
    else{
      const number=typeof value==='number'?value:Number(text);
      if(!text||!Number.isFinite(number)||number<=0)throw new Error('Kies een duur groter dan nul.');
      // Continued fractions also recover the exact 4/3 from a plain three-
      // chord 4/4 bar rather than introducing decimal rounding into the model.
      let remainder=number,p0=0,p1=1,q0=1,q1=0;
      for(let iteration=0;iteration<32;iteration++){
        const whole=Math.floor(remainder),p=whole*p1+p0,q=whole*q1+q0;
        if(!Number.isSafeInteger(p)||!Number.isSafeInteger(q)||q>MAX_DENOMINATOR)break;
        result=ratio(p,q);
        if(Math.abs(p/q-number)<1e-10)break;
        [p0,p1,q0,q1]=[p1,p,q1,q];
        remainder=1/(remainder-whole);
      }
      if(!result||Math.abs(fractionValue(result)-number)>1e-8)throw new Error('Deze duur kan niet als betrouwbare breuk worden gelezen.');
    }
  }
  if(result[0]<=0||result[1]>MAX_DENOMINATOR||fractionValue(result)>256)throw new Error('Kies een positieve duur van maximaal 256 kwarttellen.');
  return result;
}

export const chordDurationBeats=value=>fractionValue(chordDuration(value));
export const chordDurationText=value=>{const [n,d]=chordDuration(value);return d===1?String(n):`${n}/${d}`;};

function meter(value=[4,4]){
  const parsed=typeof value==='string'?value.split('/').map(Number):value;
  if(!Array.isArray(parsed)||parsed.length!==2||!Number.isInteger(parsed[0])||parsed[0]<1||parsed[0]>64||![1,2,4,8,16,32,64].includes(parsed[1]))throw new Error('Kies een geldige maatsoort.');
  return [...parsed];
}
const capacity=bar=>{const [n,d]=meter(bar.meter);return bar.capacityDuration?chordDuration(bar.capacityDuration):ratio(n*4,d);};
function metadata(input={}){
  return {...clone(input),title:input.title??'Mijn akkoorden',artist:input.artist??'',composer:input.composer??'',key:input.key??'C',tempo:input.tempo??84,meter:meter(input.meter)};
}
function shape(model){
  if(!model||model.version!==1||!Array.isArray(model.bars)||!model.metadata)throw new Error('Dit is geen geldig akkoordschema.');
  return model;
}
function barAt(model,index){shape(model);if(!Number.isInteger(index)||index<0||index>=model.bars.length)throw new Error('Kies een bestaande maat.');return model.bars[index];}
function chordAt(model,barIndex,chordIndex){const bar=barAt(model,barIndex);if(!Number.isInteger(chordIndex)||chordIndex<0||chordIndex>=bar.chords.length)throw new Error('Kies een bestaande akkoordkaart.');return bar.chords[chordIndex];}
function id(model,prefix){
  if(!Number.isSafeInteger(model.nextId)||model.nextId<1){
    let last=0;
    for(const bar of model.bars)for(const name of [bar.id,...bar.chords.map(item=>item.id)])last=Math.max(last,Number(/^(?:bar|chord)-(\d+)$/.exec(name)?.[1]??0));
    model.nextId=last+1;
  }
  return `${prefix}-${model.nextId++}`;
}
function chord(model,spec,duration){return {...(typeof spec==='object'?clone(spec):{}),id:id(model,'chord'),symbol:symbolText(typeof spec==='string'?spec:spec?.symbol??'C'),duration:chordDuration(duration??spec?.duration??1)};}
function newBar(model,spec={},context=model.metadata){
  const next={...clone(spec),id:id(model,'bar'),meter:meter(spec.meter??context.meter),tempo:spec.tempo??context.tempo,key:spec.key??context.key,chords:[]};
  const items=spec.chords??[{symbol:'C',duration:capacity(next)}];
  for(const item of items)next.chords.push(chord(model,item));
  return next;
}
function syncInitial(model){
  const first=model.bars[0];
  if(first)Object.assign(model.metadata,{tempo:first.tempo,key:first.key,meter:[...first.meter]});
  return model;
}

/** New schemas only: each plain cell fills its own bar exactly. */
export function createChordBuilder({cells=['C','Am','F','G7'],metadata:meta={}}={}){
  if(!Array.isArray(cells)||cells.length>MAX_BARS)throw new Error('Gebruik maximaal 1.500 maten.');
  const model={version:1,nextId:1,metadata:metadata(meta),bars:[]};
  let count=0;
  for(const cell of cells){
    const symbols=String(cell??'').trim().split(/\s+/).filter(Boolean),length=ratio(model.metadata.meter[0]*4,model.metadata.meter[1]);
    count+=symbols.length;if(count>MAX_CHORDS)throw new Error('Gebruik maximaal 50.000 akkoordkaarten.');
    const duration=symbols.length?multiply(length,[1,symbols.length]):[1,1];
    model.bars.push(newBar(model,{chords:symbols.map(symbol=>({symbol,duration}))}));
  }
  return model;
}

/** Validation never repairs, rebalances or drops an authored chord. */
export function validateChordBuilder(model){
  const errors=[],bars=[];
  try{shape(model);}catch(error){return {valid:false,errors:[{barIndex:null,chordIndex:null,code:'schema',message:error.message}],bars};}
  const meta=model.metadata;
  for(const name of ['title','artist','composer'])if(typeof meta[name]!=='string'||meta[name].length>240||/[{}\r\n]/.test(meta[name]))errors.push({barIndex:null,chordIndex:null,code:'metadata',field:name,message:'Gebruik voor de titel, artiest en componist één tekstregel van maximaal 240 tekens zonder accolades.'});
  if(!Number.isFinite(meta.tempo)||meta.tempo<15||meta.tempo>1000)errors.push({barIndex:null,chordIndex:null,code:'tempo',message:'Kies een tempo tussen 15 en 1.000 BPM.'});
  if(!/^[A-G][#b]?(?:m)?$/.test(meta.key??''))errors.push({barIndex:null,chordIndex:null,code:'key',message:'Kies een geldige toonsoort.'});
  if(!model.bars.length||model.bars.length>MAX_BARS)errors.push({barIndex:null,chordIndex:null,code:'bars',message:'Gebruik één tot 1.500 maten.'});
  const seen=new Set();let count=0;
  for(const [barIndex,bar] of model.bars.entries()){
    const before=errors.length;let length=[0,1],used=[0,1];
    if(!bar||typeof bar!=='object'){errors.push({barIndex,chordIndex:null,code:'schema',message:`Maat ${barIndex+1} bevat geen leesbare maatkaart.`});continue;}
    if(!bar.id||seen.has(bar.id))errors.push({barIndex,chordIndex:null,code:'id',message:'Maatkaarten moeten een eigen identiteit hebben.'});seen.add(bar.id);
    try{length=capacity(bar);}catch(error){errors.push({barIndex,chordIndex:null,code:'meter',message:`Maat ${barIndex+1}: ${error.message}`});}
    if(!Number.isFinite(bar.tempo)||bar.tempo<15||bar.tempo>1000)errors.push({barIndex,chordIndex:null,code:'tempo',message:`Maat ${barIndex+1}: kies een geldig tempo.`});
    if(!/^[A-G][#b]?(?:m)?$/.test(bar.key??''))errors.push({barIndex,chordIndex:null,code:'key',message:`Maat ${barIndex+1}: kies een geldige toonsoort.`});
    if(bar.repeatStart!==undefined&&typeof bar.repeatStart!=='boolean'||bar.repeatEnd!==undefined&&(!Number.isInteger(bar.repeatEnd)||bar.repeatEnd<2||bar.repeatEnd>16))errors.push({barIndex,chordIndex:null,code:'repeat',message:`Maat ${barIndex+1}: kies een geldige herhaling van 2 tot 16 keer.`});
    if(!Array.isArray(bar.chords)||!bar.chords.length){errors.push({barIndex,chordIndex:null,code:'empty',message:`Vul maat ${barIndex+1} met akkoorden, R of X.`});}
    for(const [chordIndex,item] of (Array.isArray(bar.chords)?bar.chords:[]).entries()){
      count++;
      if(!item||typeof item!=='object'){errors.push({barIndex,chordIndex,code:'schema',message:`Maat ${barIndex+1} bevat geen leesbare akkoordkaart.`});continue;}
      if(!item.id||seen.has(item.id))errors.push({barIndex,chordIndex,code:'id',message:'Akkoordkaarten moeten een eigen identiteit hebben.'});seen.add(item.id);
      const symbol=symbolText(item.symbol);
      if(!symbol||symbol.length>80||/[\s@|{}\[\]]/.test(symbol)||!rhythmSymbol(symbol)&&!parseChord(symbol))errors.push({barIndex,chordIndex,code:'chord',symbol,message:`Maat ${barIndex+1}: ‘${symbol}’ is geen herkenbaar akkoord.`});
      if(item.strumming!==undefined&&!validStrumming(item.strumming))errors.push({barIndex,chordIndex,code:'strumming',message:`Maat ${barIndex+1}: het aanslagpatroon is ongeldig.`});
      try{used=add(used,chordDuration(item.duration));}catch(error){errors.push({barIndex,chordIndex,code:'duration',message:`Maat ${barIndex+1}: ${error.message}`});}
    }
    const remaining=subtract(length,used);
    if(!sameRatio(used,length))errors.push({barIndex,chordIndex:null,code:remaining[0]<0?'overflow':'incomplete',message:`Maat ${barIndex+1} bevat ${fractionValue(used)} van ${fractionValue(length)} kwarttellen. ${remaining[0]<0?'Verkort':'Vul'} de akkoordduren.`});
    bars.push({id:bar.id,capacity:length,used,remaining,capacityBeats:fractionValue(length),usedBeats:fractionValue(used),remainingBeats:fractionValue(remaining),valid:errors.length===before});
  }
  if(count>MAX_CHORDS)errors.push({barIndex:null,chordIndex:null,code:'limit',message:'Gebruik maximaal 50.000 akkoordkaarten.'});
  return {valid:errors.length===0,errors,bars};
}

export function updateBuilderMetadata(model,patch,{fitDurations=false}={}){
  shape(model);const next=clone(model),old=next.metadata;next.metadata=metadata({...old,...clone(patch)});
  for(const bar of next.bars){
    if(Object.hasOwn(patch,'tempo')&&bar.tempo===old.tempo)bar.tempo=next.metadata.tempo;
    if(Object.hasOwn(patch,'key')&&bar.key===old.key)bar.key=next.metadata.key;
    if(Object.hasOwn(patch,'meter')&&sameMeter(bar.meter,old.meter)){
      const previous=capacity(bar);bar.meter=[...next.metadata.meter];
      if(fitDurations){const factor=multiply(capacity(bar),[previous[1],previous[0]]);for(const item of bar.chords)item.duration=multiply(chordDuration(item.duration),factor);}
    }
  }
  return next;
}

function selectedBars(model,barIndices){
  shape(model);
  const indices=barIndices??model.bars.map((_,index)=>index);
  if(!Array.isArray(indices)||new Set(indices).size!==indices.length)throw new Error('Kies iedere maat maximaal één keer.');
  for(const index of indices)barAt(model,index);
  return indices;
}

/** Divide authored harmony durations into exact rhythmic cards. Harmonic
 * boundaries always win over the chosen unit; the final fragment may be short.
 * Every fragment retains its source binding and other authored properties. */
export function repartitionBuilderBars(model,duration='quarter',{barIndices}={}){
  const indices=selectedBars(model,barIndices),unit=chordDuration(duration),next=clone(model);
  for(const index of indices){
    const bar=next.bars[index],items=[];
    for(const item of bar.chords){
      let remaining=chordDuration(item.duration),fragment=0;
      while(remaining[0]>0){
        const length=fractionValue(remaining)>fractionValue(unit)?unit:remaining;
        items.push({...clone(item),id:fragment?id(next,'chord'):item.id,duration:[...length],
          ...(fragment?{compositionContinuation:true,compositionGroup:item.compositionGroup??item.id}:{})});
        remaining=subtract(remaining,length);fragment++;
        if(items.length>MAX_CHORDS)throw new Error('Gebruik maximaal 50.000 akkoordkaarten.');
      }
    }
    bar.chords=items;
    // Notes are represented as bound source events, not inferred from chord
    // cards. The score bridge performs real note splitting with ties.
    bar.rhythmUnit=[...unit];
  }
  if(next.bars.reduce((count,bar)=>count+bar.chords.length,0)>MAX_CHORDS)throw new Error('Gebruik maximaal 50.000 akkoordkaarten.');
  return next;
}

/** Change any valid custom meter without discarding an authored symbol.
 * scale: retain relative harmonic positions; keep: retain exact durations and
 * let validation report gaps/overflow; repartition: scale then divide by unit.
 * `duration`/`unit` are quarter-beat fractions or CHORD_DURATIONS preset IDs. */
export function changeMeter(model,value,{strategy='scale',barIndices,duration='quarter',unit}={}){
  if(!['scale','keep','repartition'].includes(strategy))throw new Error('Kies schalen, duren behouden of opnieuw indelen.');
  const indices=selectedBars(model,barIndices),target=meter(value),next=clone(model);
  for(const index of indices){
    const bar=next.bars[index],previous=capacity(bar);
    bar.meter=[...target];delete bar.capacityDuration;
    const factor=multiply(capacity(bar),[previous[1],previous[0]]);
    if(strategy!=='keep'){
      for(const item of bar.chords)item.duration=multiply(chordDuration(item.duration),factor);
      for(const note of bar.notes??[]){
        // Bound notes retain source-relative timing: the bridge maps both ends
        // across all affected source measures, including sustained notes that
        // extend into an independently sized following bar.
        if(Number.isInteger(note.sourceNoteIndex))continue;
        if(note.offset)note.offset=multiply(note.offset,factor);
        if(note.duration)note.duration=multiply(chordDuration(note.duration),factor);
      }
    }
    bar.compositionTimeStrategy=strategy==='keep'?'keep':'scale';
  }
  if(!barIndices||indices.includes(0))syncInitial(next);
  return strategy==='repartition'?repartitionBuilderBars(next,unit??duration,{barIndices:indices}):next;
}

export function updateBuilderChord(model,barIndex,chordIndex,patch){
  chordAt(model,barIndex,chordIndex);const next=clone(model),item=next.bars[barIndex].chords[chordIndex];
  if(Object.hasOwn(patch,'symbol'))item.symbol=symbolText(patch.symbol);
  if(Object.hasOwn(patch,'duration'))item.duration=chordDuration(patch.duration);
  if(Object.hasOwn(patch,'strumming')){
    if(patch.strumming===undefined)delete item.strumming;
    else item.strumming=strumPatternForDuration(patch.strumming,chordDurationBeats(item.duration));
  }
  return next;
}
export function insertBuilderBar(model,index=model.bars.length,spec={}){
  shape(model);if(!Number.isInteger(index)||index<0||index>model.bars.length)throw new Error('Kies een plaats tussen de bestaande maten.');
  if(model.bars.length>=MAX_BARS)throw new Error('Gebruik maximaal 1.500 maten.');
  if(model.bars.reduce((sum,bar)=>sum+bar.chords.length,0)+(spec.chords?.length??1)>MAX_CHORDS)throw new Error('Gebruik maximaal 50.000 akkoordkaarten.');
  const next=clone(model),context=next.bars[Math.max(0,index-1)]??next.metadata,bar=newBar(next,spec,context);next.bars.splice(index,0,bar);return syncInitial(next);
}
export function removeBuilderBar(model,index){barAt(model,index);const next=clone(model);next.bars.splice(index,1);return syncInitial(next);}
/** `to` is the final zero-based position after moving this existing bar. */
export function moveBuilderBar(model,from,to){barAt(model,from);barAt(model,to);const next=clone(model);next.bars.splice(to,0,...next.bars.splice(from,1));return syncInitial(next);}
export function insertBuilderChord(model,barIndex,index,spec={symbol:'C',duration:1}){
  const bar=barAt(model,barIndex);if(!Number.isInteger(index)||index<0||index>bar.chords.length)throw new Error('Kies een plaats tussen de akkoordkaarten.');
  if(model.bars.reduce((sum,item)=>sum+item.chords.length,0)>=MAX_CHORDS)throw new Error('Gebruik maximaal 50.000 akkoordkaarten.');
  const next=clone(model),item=chord(next,spec);next.bars[barIndex].chords.splice(index,0,item);return next;
}
export function removeBuilderChord(model,barIndex,chordIndex){chordAt(model,barIndex,chordIndex);const next=clone(model);next.bars[barIndex].chords.splice(chordIndex,1);return next;}
/** Moves the same card, retaining symbol, identity and exact duration. `to`
 * is its final position in the destination bar after removing the source. */
export function moveBuilderChord(model,fromBar,fromChord,toBar,to){
  chordAt(model,fromBar,fromChord);barAt(model,toBar);const next=clone(model),[item]=next.bars[fromBar].chords.splice(fromChord,1),target=next.bars[toBar].chords;
  if(!Number.isInteger(to)||to<0||to>target.length)throw new Error('Kies een plaats tussen de akkoordkaarten.');target.splice(to,0,item);return next;
}
/** Explicitly split one authored duration into two equal cards. */
export function splitBuilderChord(model,barIndex,chordIndex,symbol){
  const previous=chordAt(model,barIndex,chordIndex),duration=multiply(chordDuration(previous.duration),[1,2]);
  const beats=chordDurationBeats(duration),second=sliceStrumming(previous.strumming,beats,beats);
  const next=updateBuilderChord(model,barIndex,chordIndex,{duration,strumming:sliceStrumming(previous.strumming,0,beats)});
  return insertBuilderChord(next,barIndex,chordIndex+1,{symbol:symbol??previous.symbol,duration,...(second?{strumming:second}:{})});
}

function token(text){
  const match=/^(\[\]|[^\s@|{}\[\]]+)(?:@(\d+(?:\/\d+|\.\d+)?))?$/.exec(text);
  if(!match)throw new Error(`Onleesbare akkoordkaart ‘${text}’. Gebruik bijvoorbeeld G7@1 of Ab#5@3/2.`);
  return {symbol:match[1]==='[]'?'':symbolText(match[1]),...(match[2]?{duration:chordDuration(match[2])}:{})};
}

/** Parse one text representation into the same model used by the cards.
 * @durations are quarter-beat fractions; plain ChordPro cells divide exactly.
 * Syntax errors throw. Musically incomplete/unknown chords remain authored
 * data and are reported by validateChordBuilder, never silently discarded. */
export function builderFromText(input){
  const text=String(input??'');if(text.length>2*1024*1024)throw new Error('Gebruik een kleiner akkoordschema.');
  const model=createChordBuilder({cells:[]});let current={meter:[...model.metadata.meter],tempo:model.metadata.tempo,key:model.metadata.key},pendingRepeat=false,count=0;
  function addBar(source,endRepeat=false,forceEmpty=false){
    const clean=source.trim();if(!clean&&!forceEmpty){if(endRepeat&&model.bars.length)model.bars.at(-1).repeatEnd=2;return;}
    const items=clean?clean.split(/\s+/).map(value=>token(value.replace(/^\[([^\]]+)\]$/,'$1'))):[],length=ratio(current.meter[0]*4,current.meter[1]);
    count+=items.length;if(count>MAX_CHORDS)throw new Error('Gebruik maximaal 50.000 akkoordkaarten.');
    const specified=items.filter(item=>item.duration).reduce((sum,item)=>add(sum,item.duration),[0,1]);
    const unspecified=items.filter(item=>!item.duration),left=subtract(length,specified);
    if(unspecified.length&&left[0]<=0)throw new Error(`Maat ${model.bars.length+1}: er is geen tijd over voor de akkoorden zonder duur.`);
    const shared=unspecified.length?multiply(left,[1,unspecified.length]):null;
    const spec={...current,chords:items.map(item=>({...item,duration:item.duration??shared})),...(pendingRepeat?{repeatStart:true}:{}),...(endRepeat?{repeatEnd:2}:{})};
    model.bars.push(newBar(model,spec));pendingRepeat=false;
    if(model.bars.length>MAX_BARS)throw new Error('Gebruik maximaal 1.500 maten.');
  }
  for(const raw of text.split(/\r?\n/)){
    const line=raw.trim();if(!line)continue;
    if(line.startsWith('#')){(model.metadata.comments??=[]).push(line.slice(1).trim());continue;}
    const field=/^\{([a-z_]+)\s*:\s*(.*)\}$/i.exec(line);
    if(field){
      const name=field[1].toLowerCase(),value=field[2].trim();
      if(['title','t','artist','composer'].includes(name))model.metadata[name==='t'?'title':name]=value;
      else if(['tempo','bpm'].includes(name)){const bpm=Number(value);if(!Number.isFinite(bpm)||bpm<15||bpm>1000)throw new Error('Kies een tempo tussen 15 en 1.000 BPM.');current.tempo=bpm;if(!model.bars.length)model.metadata.tempo=bpm;}
      else if(['time','meter'].includes(name)){current.meter=meter(value);if(!model.bars.length)model.metadata.meter=[...current.meter];}
      else if(name==='key'){if(!/^[A-G][#b]?(?:m)?$/.test(value))throw new Error('Kies een geldige toonsoort.');current.key=value;if(!model.bars.length)model.metadata.key=value;}
      else if(name==='capo'){if(!/^\d{1,2}$/.test(value)||Number(value)>24)throw new Error('Kies een capo tussen 0 en 24.');model.metadata.capo=Number(value);}
      else if(name==='metadata')model.metadata={...model.metadata,...readExtras(value,META_FIELDS)};
      else if(name==='measure'){
        if(!model.bars.length)throw new Error('Zet extra maatinformatie direct na de bedoelde maat.');
        model.bars[model.bars.length-1]={...model.bars.at(-1),...readExtras(value,BAR_FIELDS)};
      }
      else if(name==='strumming'){
        const bar=model.bars.at(-1),patterns=readExtras(value,[]);
        if(!bar||Object.entries(patterns).some(([index,pattern])=>!/^\d+$/.test(index)||!bar.chords[Number(index)]||!validStrumming(pattern)))throw Error('Het aanslagpatroon verwijst niet naar een geldige akkoordkaart.');
        for(const [index,pattern] of Object.entries(patterns))bar.chords[Number(index)].strumming=pattern;
      }
      else throw new Error(`De aanwijzing ‘${name}’ kan nog niet verliesloos als akkoordkaarten worden bewerkt. Open dit als muziekbestand.`);
      continue;
    }
    if(line.includes('|')){
      const segments=line.split(/(\|:|:\||\|)/);
      for(let index=0;index<segments.length;index+=2){addBar(segments[index],segments[index+1]===':|',index>0&&Boolean(segments[index+1]));if(segments[index+1]==='|:')pendingRepeat=true;}
    }else addBar(line);
  }
  if(!model.bars.length)throw new Error('Voeg minstens één maat met akkoorden toe.');
  return model;
}

/** All output comes from the model; there is no secondary text source. */
export function builderToText(model){
  shape(model);const meta=model.metadata,lines=[];
  const safe=value=>{if(/[{}\r\n]/.test(String(value)))throw new Error('Gebruik één tekstregel zonder accolades voor de bladinformatie.');return String(value);};
  lines.push(`{title: ${safe(meta.title)}}`);
  for(const name of ['artist','composer'])if(meta[name])lines.push(`{${name}: ${safe(meta[name])}}`);
  if(meta.capo!==undefined)lines.push(`{capo: ${meta.capo}}`);
  for(const comment of meta.comments??[])lines.push(`# ${safe(comment)}`);
  const extraMeta=extrasText(meta,META_FIELDS);if(extraMeta)lines.push(`{metadata: ${extraMeta}}`);
  let last={};
  for(const bar of model.bars){
    if(last.key!==bar.key)lines.push(`{key: ${safe(bar.key)}}`);
    if(last.tempo!==bar.tempo)lines.push(`{tempo: ${bar.tempo}}`);
    if(!sameMeter(last.meter,bar.meter))lines.push(`{time: ${meter(bar.meter).join('/')}}`);
    lines.push(`${bar.repeatStart?'|:':'|'} ${bar.chords.map(item=>`${item.symbol||'[]'}@${chordDurationText(item.duration)}`).join(' ')} ${bar.repeatEnd?':|':'|'}`);
    const encodedBar={...bar};if(bar.repeatStart===true)delete encodedBar.repeatStart;if(bar.repeatEnd===2)delete encodedBar.repeatEnd;
    const extraBar=extrasText(encodedBar,BAR_FIELDS);if(extraBar)lines.push(`{measure: ${extraBar}}`);
    const patterns=Object.fromEntries(bar.chords.flatMap((item,index)=>item.strumming===undefined?[]:[[index,item.strumming]]));
    if(Object.keys(patterns).length)lines.push(`{strumming: ${JSON.stringify(patterns)}}`);
    last=bar;
  }
  return lines.join('\n');
}

/** Compile exact offsets into the existing score/practice/export contract. */
export function builderToScore(model){
  const check=validateChordBuilder(model);if(!check.valid)throw new Error(check.errors[0].message);
  const meta=model.metadata,first=model.bars[0],score={title:meta.title,artist:meta.artist,composer:meta.composer,key:first.key.replace(/m$/,''),...(first.key.endsWith('m')?{mode:'minor'}:{}),tempo:first.tempo,tempoMap:[],measures:[],parts:[],warnings:[],origin:{filename:'Eigen akkoorden.cho',format:'Akkoordschema'}};
  const part={id:'chords',name:'Akkoorden',instrument:'guitar',notes:[],chords:[],...(meta.capo!==undefined?{capo:meta.capo}:{})};score.parts.push(part);
  let start=[0,1],previousKey;
  for(const [index,bar] of model.bars.entries()){
    const begin=fractionValue(start),length=capacity(bar),details={};
    for(const name of ['repeatStart','repeatEnd','beginBarline','endBarline','volta','endingText','text','sectionLetter','sectionName','break','coda','toCoda'])if(bar[name]!==undefined)details[name]=clone(bar[name]);
    if(bar.key!==previousKey){details.key=bar.key.replace(/m$/,'');details.mode=bar.key.endsWith('m')?'minor':'major';}
    const [numerator,denominator]=meter(bar.meter);
    score.measures.push({start:begin,length:fractionValue(length),numerator,denominator,label:String(bar.label??index+1),...details});
    if(!score.tempoMap.length||score.tempoMap.at(-1).bpm!==bar.tempo)score.tempoMap.push({beat:begin,bpm:bar.tempo});
    let offset=[0,1];
    for(const item of bar.chords){
      const duration=chordDurationBeats(item.duration),strumming=strumPatternForDuration(item.strumming,duration);
      part.chords.push({beat:fractionValue(add(start,offset)),symbol:item.symbol,duration,...(strumming?{strumming}:{})});
      offset=add(offset,chordDuration(item.duration));
    }
    start=add(start,length);previousKey=bar.key;
  }
  return score;
}
