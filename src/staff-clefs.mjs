import {instrumentDefinition} from './instruments.mjs';

export const MAX_STAVES=32;
const MAX_CLEF_EDITS=4096,EPS=1e-7;
export const MUSICXML_CLEF_SIGNS=Object.freeze(['G','F','C','percussion','TAB','jianpu','none']);
const defaultLines={G:2,F:4,C:3,percussion:2};
const clefTypes={G:{1:'french',2:'treble'},F:{3:'baritone-f',4:'bass',5:'subbass'},C:{1:'soprano',2:'mezzo-soprano',3:'alto',4:'tenor',5:'baritone-c'},percussion:{2:'percussion'}};
export const STAFF_CLEF_CHOICES=Object.freeze([
  Object.freeze(['treble','G-sleutel']),
  Object.freeze(['bass','F-sleutel']),
  Object.freeze(['alto','C-sleutel · alt']),
  Object.freeze(['tenor','C-sleutel · tenor']),
]);
const authoredClefs=new Map([
  ['treble',{sign:'G',line:2}],['bass',{sign:'F',line:4}],['alto',{sign:'C',line:3}],['tenor',{sign:'C',line:4}],
]);

export function validStaffClef(change,length){
  return Boolean(change&&Number.isInteger(change.staff)&&change.staff>=1&&change.staff<=MAX_STAVES&&
    Number.isFinite(change.offset)&&change.offset>=0&&change.offset<=length+1e-7&&MUSICXML_CLEF_SIGNS.includes(change.sign)&&
    (change.line===undefined||Number.isInteger(change.line)&&change.line>=1&&change.line<=5)&&
    (change.octaveChange===undefined||Number.isInteger(change.octaveChange)&&Math.abs(change.octaveChange)<=8)&&
    (change.hidden===undefined||typeof change.hidden==='boolean'));
}

export function staffCount(part,measures=part.measures??[]){
  let count=part.staves??1;
  for(const note of part.notes??[])count=Math.max(count,note.staff??1);
  for(const bar of measures)for(const change of bar.staffClefs??[])count=Math.max(count,change.staff);
  if(!Number.isInteger(count)||count<1||count>MAX_STAVES)throw Error('Een partij ondersteunt maximaal 32 genummerde notenbalken.');
  return count;
}

export function staffClefType(change,fallback='treble'){
  if(!change||change.sign==='none'||change.sign==='TAB'||change.sign==='jianpu')return fallback;
  return clefTypes[change.sign]?.[change.line??defaultLines[change.sign]]??clefTypes[change.sign]?.[defaultLines[change.sign]]??fallback;
}

export function staffClefAnnotation(change){
  return change?.octaveChange===1?'8va':change?.octaveChange===-1?'8vb':undefined;
}

export function defaultStaffClef(part,staff,definition){
  if(staff===2&&definition.program<8&&!definition.percussion)return {staff,offset:0,sign:'F',line:4};
  const sign=part.clef==='TAB'?'TAB':definition.clefSign;
  return {staff,offset:0,sign,...(sign!=='TAB'?{line:part.clefLine??definition.clefLine}:{})};
}

export const showStaffClef=change=>!change?.hidden&&change?.sign!=='none';

export function staffMiddlePitch(clef){
  return ({french:['D',5],treble:['B',4],soprano:['G',4],'mezzo-soprano':['E',4],alto:['C',4],tenor:['A',3],'baritone-c':['F',3],
    'baritone-f':['F',3],bass:['D',3],subbass:['B',2]})[clef]??['B',4];
}

function clefMeasureIndex(measures,beat){
  if(!Number.isFinite(beat)||beat<0||beat>50000)return -1;
  let left=0,right=measures.length-1;
  while(left<=right){
    const middle=(left+right)>>1,bar=measures[middle];
    if(beat<bar.start-EPS)right=middle-1;
    else if(beat>=bar.start+bar.length-EPS)left=middle+1;
    else return middle;
  }
  return -1;
}

export function validStaffClefEdits(edits,part,measures,{requireOnGrid=true}={}){
  if(!Array.isArray(edits)||edits.length>MAX_CLEF_EDITS)return false;
  const staves=staffCount(part,measures),lastBeats=new Map();
  for(const edit of edits){
    if(!edit||!Number.isInteger(edit.staff)||edit.staff<1||edit.staff>staves||!Number.isFinite(edit.beat)||edit.beat<0||edit.beat>50000||
      requireOnGrid&&clefMeasureIndex(measures,edit.beat)<0||
      edit.clef!==null&&!authoredClefs.has(edit.clef)||edit.beat<=(lastBeats.get(edit.staff)??-Infinity)+EPS)return false;
    lastBeats.set(edit.staff,edit.beat);
  }
  return true;
}

export function legacyMeasureClef(part,bar){
  if(!bar.clef)return null;
  const source={...part,clef:bar.clef,clefLine:bar.clefLine};
  return defaultStaffClef(source,1,instrumentDefinition(source));
}

/** Project authored notation onto the native grid without turning a shared
 * grid into a separate timeline or changing the imported source symbols. */
export function withStaffClefEdits(part,measures){
  if(!part.staffClefEdits?.length)return measures;
  const byMeasure=new Map();
  const editableChanges=index=>{
    if(!byMeasure.has(index)){
      const bar=measures[index],changes=[...(bar.staffClefs??[])],legacy=legacyMeasureClef(part,bar);
      if(legacy&&!changes.some(change=>change.staff===1&&change.offset<EPS))changes.push(legacy);
      byMeasure.set(index,changes);
    }
    return byMeasure.get(index);
  };
  for(const edit of part.staffClefEdits){
    const index=clefMeasureIndex(measures,edit.beat);
    if(index<0)continue;
    const offset=Math.max(0,edit.beat-measures[index].start);
    const matches=(change,at)=>change.staff===edit.staff&&Math.abs(change.offset-at)<=EPS;
    // MusicXML may place a barline clef at the previous measure's final offset.
    if(index>0&&offset<EPS){
      const previous=measures[index-1],at=edit.beat-previous.start;
      if(previous.staffClefs?.some(change=>matches(change,at))){
        byMeasure.set(index-1,editableChanges(index-1).filter(change=>!matches(change,at)));
      }
    }
    const kept=editableChanges(index).filter(change=>!matches(change,offset));
    if(edit.clef!==null)kept.push({staff:edit.staff,offset,...authoredClefs.get(edit.clef)});
    byMeasure.set(index,kept);
  }
  return measures.map((bar,index)=>{
    const changes=byMeasure.get(index);
    if(!changes)return bar;
    const {clef,clefLine,...result}=bar;
    return {...result,staffClefs:changes.sort((a,b)=>a.offset-b.offset||a.staff-b.staff)};
  });
}

export function staffClefAt(part,measures,settings,staff,beat){
  const definition=instrumentDefinition(part,settings);
  const initial=staff===1&&settings?.clef?{staff,offset:0,sign:definition.clefSign,line:definition.clefLine}:defaultStaffClef(part,staff,definition);
  let active={...initial,beat:0},fallback=staffClefType(initial,definition.clef),exact=false;
  for(const bar of withStaffClefEdits(part,measures)){
    if(bar.start>beat+EPS)break;
    const changes=(bar.staffClefs??[]).filter(change=>change.staff===staff);
    if(staff===1&&!changes.some(change=>change.offset<EPS)){
      const fallbackClef=legacyMeasureClef(part,bar);
      if(fallbackClef)changes.unshift(fallbackClef);
    }
    for(const change of changes.sort((a,b)=>a.offset-b.offset)){
      const position=bar.start+change.offset;
      if(position>beat+EPS)continue;
      fallback=staffClefType(change,fallback);
      active={...change,beat:position};
      exact=Math.abs(position-beat)<=EPS;
    }
  }
  return {...active,clef:fallback,exact};
}

/** Set or remove a clef at one written position. Score pitches, rhythm,
 * playback, sibling parts and arrangement preferences are shared unchanged. */
export function editStaffClef(score,partId,{staff,beat,clef},settings={}){
  const partIndex=score.parts.findIndex(part=>part.id===partId),part=score.parts[partIndex];
  if(!part)throw Error('Kies een bestaande partij.');
  const measures=part.measures??score.measures;
  if(!Number.isInteger(staff)||staff<1||staff>staffCount(part,measures))throw Error('Kies een bestaande notenbalk.');
  const index=clefMeasureIndex(measures,beat);
  if(index<0)throw Error('Kies een tel binnen de geschreven maten.');
  if(clef!==null&&!authoredClefs.has(clef))throw Error('Kies een G-, F- of C-sleutel.');
  if(Math.abs(beat-measures[index].start)<=EPS)beat=measures[index].start;
  const at=staffClefAt(part,measures,settings,staff,beat);
  const start=staffClefAt(part,measures,settings,staff,measures[0].start);
  if(instrumentDefinition(part).percussion||at.sign==='TAB'||start.sign==='TAB')throw Error('Kies een notenbalk met toonhoogten.');
  const label=clef===null?'Sleutelwissel verwijderd':'Sleutel geplaatst',measureIndices=[index];
  const requested=authoredClefs.get(clef);
  const same=at.sign===requested?.sign&&(at.line??defaultLines[at.sign])===requested?.line&&!at.hidden&&!at.octaveChange;
  if(clef===null?!at.exact:same)return {score,partId,changed:false,label,measureIndices,noteIds:[],noteIndices:[]};
  const edits=(part.staffClefEdits??[]).filter(edit=>edit.staff!==staff||Math.abs(edit.beat-beat)>EPS);
  const original=staffClefAt({...part,staffClefEdits:[]},measures,settings,staff,beat);
  if(clef!==null||original.exact)edits.push({staff,beat,clef});
  edits.sort((a,b)=>a.beat-b.beat||a.staff-b.staff);
  if(!validStaffClefEdits(edits,part,measures))throw Error('Deze partij bevat te veel of ongeldige sleutelwisselingen.');
  const updated={...part,staffClefEdits:edits};
  if(!edits.length)delete updated.staffClefEdits;
  const parts=[...score.parts];
  parts[partIndex]=updated;
  return {score:{...score,parts},partId,changed:true,label,measureIndices,noteIds:[],noteIndices:[]};
}
