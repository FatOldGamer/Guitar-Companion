import {scoreTempoPoints} from './tempo-model.mjs';

const clone=value=>structuredClone(value);
const contextFields=['measures','key','mode','tempo','tempoMap','performanceOrder','title','artist','composer'];

function restoreContext(source,result){
  for(const key of contextFields)if(Object.hasOwn(source,key))result[key]=clone(source[key]);else delete result[key];
}

function equivalentContext(source,result){
  const same=(left,right)=>JSON.stringify(left)===JSON.stringify(right);
  const mode=score=>score.mode??(String(score.key).endsWith('m')?'minor':'major');
  return contextFields.every(key=>['key','mode','tempoMap'].includes(key)||same(source[key],result[key]))&&
    (source.key??'C')===(result.key??'C')&&mode(source)===mode(result)&&same(scoreTempoPoints(source),scoreTempoPoints(result));
}

/** Own grids/tempo/routes identify a separately scoped part. Its authored
 * music must not replace the containing workspace's shared defaults. */
export function hasOwnPartContext(part){
  return Boolean(part?.independent||part?.measures||part?.tempo!==undefined||part?.tempoMap||part?.performanceOrder);
}

/** The canonical workspace remains the binding/revision owner, while an
 * independent part supplies the music context used by its structural editor. */
export function scoreForPartContext(score,part){
  if(!part?.independent)return score;
  const result={...score,title:part.title??score.title,artist:part.artist??score.artist,composer:part.composer??score.composer,measures:part.measures??score.measures,key:part.key??score.key,mode:part.mode??score.mode,
    tempo:part.tempo??score.tempo,tempoMap:part.tempoMap??score.tempoMap??[],origin:part.origin??score.origin,
    rhythmUnknown:part.rhythmUnknown??false,warnings:part.warnings??[]};
  if(part.performanceOrder)result.performanceOrder=part.performanceOrder;else delete result.performanceOrder;
  if(part.recognition)result.recognition=part.recognition;else delete result.recognition;
  return result;
}

function inheritedContext(score,part){
  const independent=part.independent===true,key=part.key??score.key;
  const result={...clone(part),independent:true,measures:clone(part.measures??score.measures),
    key,mode:part.mode??score.mode??(String(key).endsWith('m')?'minor':'major'),
    tempo:part.tempo??score.tempo,tempoMap:clone(part.tempoMap??score.tempoMap??[]),
    title:part.title??score.title,origin:clone(part.origin??score.origin??{}),
    rhythmUnknown:independent?part.rhythmUnknown??false:score.rhythmUnknown??false,
    warnings:clone(independent?part.warnings??[]:score.warnings??[])};
  for(const field of ['artist','composer'])if(part[field]??score[field])result[field]=part[field]??score[field];
  const route=part.performanceOrder??(!independent?score.performanceOrder:undefined);
  if(route!==undefined)result.performanceOrder=clone(route);else delete result.performanceOrder;
  const recognition=independent?part.recognition:score.recognition;
  if(recognition!==undefined)result.recognition=clone(recognition);else delete result.recognition;
  return result;
}

/** Finish a freshly cloned/materialized score. The caller has already baked
 * the played context into its temporary container. Move that context onto an
 * independent active part, then restore the unchanged container and siblings.
 * For a shared-score edit, independent siblings retain their original context.
 */
export function finalizePartMaterialization(source,result,partId,renderedScore,{explicitIndependentOnly=false,authoredMetadata=false,preserveEquivalentContext=false,preserveSharedContext=false}={}){
  const original=source.parts.find(p=>p.id===partId),active=result.parts.find(p=>p.id===partId);
  if(!original||!active)throw Error('De bewerkte partij bestaat niet meer.');
  const independent=part=>explicitIndependentOnly?part?.independent===true:hasOwnPartContext(part);
  if(independent(original)){
    const contextual={...renderedScore,...Object.fromEntries(contextFields.filter(k=>Object.hasOwn(result,k)).map(k=>[k,result[k]]))};
    // An explicit absence of a reviewed route is meaningful; do not resurrect
    // a route from the rendered snapshot after a structural edit.
    if(!Object.hasOwn(result,'performanceOrder'))delete contextual.performanceOrder;
    const played={...active,independent:false,measures:active.measures??result.measures,
      key:active.key??result.key,mode:active.mode??result.mode,tempo:result.tempo,tempoMap:result.tempoMap??[]};
    if(authoredMetadata)for(const field of ['title','artist','composer'])if(Object.hasOwn(result,field))played[field]=result[field];else delete played[field];
    if(Object.hasOwn(result,'performanceOrder'))played.performanceOrder=result.performanceOrder;else delete played.performanceOrder;
    Object.assign(active,inheritedContext(contextual,played),{independent:true});
    if(!Object.hasOwn(result,'performanceOrder'))delete active.performanceOrder;
    if(contextual.recognition===undefined)delete active.recognition;
    restoreContext(source,result);
    result.parts=source.parts.map(p=>p.id===partId?active:clone(p));
  }else if(preserveSharedContext||preserveEquivalentContext&&equivalentContext(source,result)){
    restoreContext(source,result);
    result.parts=source.parts.map(p=>p.id===partId?active:clone(p));
  }else{
    const materialized=new Map(result.parts.map(p=>[p.id,p]));
    result.parts=source.parts.map(p=>p.id!==partId&&independent(p)?inheritedContext(source,p):materialized.get(p.id)??clone(p));
  }
  return result;
}
