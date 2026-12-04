import {applyCompositionOperation,duplicateCompositionMeasures} from './composition-operations.mjs';
import {remapArrangementState} from './composition-model.mjs';
import {finalizePartMaterialization,hasOwnPartContext} from './materialization-context.mjs';
import {editStaffClef} from './staff-clefs.mjs';
import {insertCompositionTime,sharesCompositionTimeGrid} from './composition-time.mjs';
const clone=value=>structuredClone(value);
export function applyArrangedCompositionOperation(source,partId,arranged,settings,selection,operation,practice){
  if(operation.type==='set-staff-clef'){
    const result=editStaffClef(source,partId,operation,settings);
    return {...result,settings,noteIds:[...(selection?.noteIds??[])]};
  }
  return arrangedEdit(source,partId,arranged,settings,selection,operation,practice);
}
function insertArrangedTime(basis,active,partId,operation,separate){
  if(separate)Object.assign(active,{measures:clone(basis.measures),tempo:basis.tempo,tempoMap:clone(basis.tempoMap)});
  const result=insertCompositionTime(basis,partId,operation);
  if(separate){
    const edited=result.score.parts.find(part=>part.id===partId);
    Object.assign(result.score,{measures:edited.measures,tempo:edited.tempo,tempoMap:edited.tempoMap});
  }
  return result;
}
function arrangedEdit(source,partId,arranged,settings,selection,operation,practice){
  const basis=clone(source),active=basis.parts.find(part=>part.id===partId),original=source.parts.find(part=>part.id===partId);
  if(!active||!arranged?.part)throw Error('Kies een bestaande gitaarpartij.');
  const oldKey=basis.key;for(const part of basis.parts)if(part.id!==partId&&part.key===undefined)part.key=oldKey;
  const authoredRhythm=arranged.part.chords.some(chord=>chord.strummingMaterialized===false);
  const notes=arranged.part.notes.map(note=>{
    const copy=clone(note);
    if(authoredRhythm&&note.role==='accompaniment')copy.harmonyRole='accompaniment';
    for(const name of ['editId','pitchEditIds','role','chord','unplayable'])delete copy[name];
    return copy;
  });
  const chords=clone(arranged.part.chords);
  if(authoredRhythm)for(const chord of chords)if(chord.strummingMaterialized===false)chord.strummingMaterialized=true;
  Object.assign(active,clone(arranged.part),{notes,chords,composed:true});
  basis.key=arranged.score.key;basis.tempo=arranged.score.tempo;basis.tempoMap=clone(arranged.score.tempoMap||[]);basis.measures=clone(arranged.score.measures);
  if(active.measures)active.measures=clone(basis.measures);
  if(arranged.score.performanceOrder)basis.performanceOrder=[...arranged.score.performanceOrder];else delete basis.performanceOrder;
  const ids=new Set(selection.noteIds||[]),noteIndices=arranged.part.notes.flatMap((note,index)=>ids.has(note.editId)||(note.pitchEditIds||[]).some(id=>ids.has(id))?[index]:[]);
  const structuralBasis=operation.type==='duplicate-measures'?{...basis,parts:basis.parts.filter(p=>p.id===partId||!hasOwnPartContext(original)&&!hasOwnPartContext(source.parts.find(row=>row.id===p.id)))}:basis;
  const sharedTimeInsert=operation.type==='insert-time'&&sharesCompositionTimeGrid(source,original);
  if(sharedTimeInsert&&original.measures)basis.measures=clone(source.measures);
  const result=operation.type==='insert-time'?insertArrangedTime(basis,active,partId,operation,!sharedTimeInsert):
    operation.type==='duplicate-measures'?duplicateCompositionMeasures(structuralBasis,partId,{first:selection.measureIndices[0],last:selection.measureIndices.at(-1)}):
      applyCompositionOperation(basis,partId,{noteIndices,measureIndices:selection.measureIndices||[]},operation);
  if(!result.changed)return {...result,settings,score:source};
  const clearSharedMeasures=operation.type==='clear-measures'&&!hasOwnPartContext(original);
  finalizePartMaterialization(source,result.score,partId,arranged.score,{preserveSharedContext:clearSharedMeasures,explicitIndependentOnly:sharedTimeInsert});
  const previous=source.noteCompositionEdits;
  const originals=[...(previous?.originalParts||[]),...(previous?.originalPart?[previous.originalPart]:[])];
  const firstOriginal=originals.find(part=>part.id===partId)||original;
  result.score.noteCompositionEdits={version:1,partId,originalPart:clone(firstOriginal),originalParts:clone(originals.filter(part=>part.id!==partId)),operations:[...(previous?.operations||[]),{type:operation.type,partId,parameters:clone(operation),notes:noteIndices.length,measures:[...(selection.measureIndices||[])]}].slice(-200)};
  const authored=result.score.parts.find(p=>p.id===partId);
  result.settings={...settings,mode:'original',targetKey:authored.key??result.score.key,tempo:authored.tempo??result.score.tempo,tuning:'source',noteOverrides:[],expressionOverrides:[],chordSymbolOverrides:[],chordRootOverrides:[],measureOverrides:[],harmonyOverrides:[],voicingOverrides:[],tempoOverrides:[],walkdownChoices:[]};
  if(clearSharedMeasures)Object.assign(result.settings,{tempo:settings.tempo,measureOverrides:settings.measureOverrides,tempoOverrides:settings.tempoOverrides});
  if(['duplicate-measures','insert-time'].includes(operation.type)){
    const remapped=remapArrangementState({settings:result.settings,practice},result.mapping).state;
    result.settings=remapped.settings;result.practice=remapped.practice;
  }
  return result;
}
export function duplicateArrangedCompositionMeasures(source,partId,arranged,settings,practice,measureIndices){return arrangedEdit(source,partId,arranged,settings,{measureIndices},{type:'duplicate-measures'},practice);}
