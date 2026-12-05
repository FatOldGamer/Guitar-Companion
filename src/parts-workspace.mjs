import {verifyScore,validateWorkspaceProject} from './project.mjs';
import {createArrangementOptions,arrangeScore} from './arrangement.mjs';
import {createInstrumentPart,instrumentDefinition,instrumentPlaybackPreset} from './instruments.mjs';
import {MAX_EMBEDDED_SOURCE_BYTES} from './pdf-limits.mjs';
import {transferRestPart} from './measure-rhythm.mjs';
const clone=v=>structuredClone(v);
const own=(object,key)=>Object.hasOwn(object,key);
function freshId(parts,base='part'){
  const used=new Set(parts.map(p=>p.id));let id=String(base).replace(/[^A-Za-z0-9_-]/g,'-').slice(0,100)||'part',n=2;
  if(['__proto__','prototype','constructor'].includes(id))id='part-'+id;
  if(!used.has(id))return id;while(used.has(id+'-'+n))n++;return id+'-'+n;
}
function defaults(score,part){
  const instrument=instrumentDefinition(part),sourceClefs=(part.measures??score.measures).some(bar=>bar.staffClefs?.length),settings={...createArrangementOptions(score,part.id),...(!sourceClefs?{clef:instrument.clef}:{}),
    notation:instrument.guitarCapable?'both':'staff'};
  const sound=instrumentPlaybackPreset(part);
  return {settings,practice:{firstMeasure:1,lastMeasure:(part.measures??score.measures).length,bpm:part.tempo??score.tempo,followTempo:true,
    loops:1,countInBars:1,click:true,backing:true,mode:'score',instrumentProgram:instrument.program,instrumentPreset:typeof sound==='string'?sound:`0:0:${sound}:0`,attempts:[]}};
}
const check=validateWorkspaceProject;
export function createPartsWorkspace(input,options={}){
  const project=input?.score?input:{score:input};verifyScore(project.score);
  const score=clone(project.score),partId=options.partId??project.partId??score.parts[0].id,part=score.parts.find(p=>p.id===partId);
  if(!part)throw Error('Kies een bestaande partij.');
  const partStates=Object.assign(Object.create(null),clone(project.partStates??{}));
  for(const row of score.parts)if(!own(partStates,row.id))partStates[row.id]=defaults(score,row);
  const base=defaults(score,part),settings={...base.settings,...partStates[partId].settings,...(project.settings??{}),...(options.settings??{})},practice={...base.practice,...partStates[partId].practice,...(project.practice??{}),...(options.practice??{})};
  partStates[partId]={settings:clone(settings),practice:clone(practice)};
  const result=check({score,partId,settings,practice,partStates,documents:project.documents??{}});
  return options.source?attachWorkspaceSource(result,options.source):result;
}
export function storeActivePart(workspace,{settings=workspace.settings,practice=workspace.practice}={}){
  if(!workspace?.score?.parts?.some(p=>p.id===workspace.partId))throw Error('Kies een bestaande actieve partij.');
  const active={settings:clone(settings??{}),practice:clone(practice??{})};
  return {...workspace,...active,partStates:{...(workspace.partStates??{}),[workspace.partId]:clone(active)}};
}
function mutableWorkspace(workspace){const next=storeActivePart(workspace);return {...next,score:clone(next.score),partStates:clone(next.partStates),documents:{...(next.documents??{})}};}
export function switchWorkspacePart(workspace,partId){
  const next=storeActivePart(workspace),part=next.score.parts.find(p=>p.id===partId);if(!part)throw Error('Deze partij staat niet in de werkmap.');
  const state=next.partStates[partId]??defaults(next.score,part);
  return {...next,partId,settings:clone(state.settings),practice:clone(state.practice)};
}
function activate(next,id,activate){return activate?switchWorkspacePart(next,id):check(next);}
export function addWorkspacePart(workspace,config={}){
  const next=mutableWorkspace(workspace),active=next.score.parts.find(p=>p.id===next.partId),id=freshId(next.score.parts,config.id??'part');
  const {activate:select=true,settings,practice,...spec}=config;
  const part=createInstrumentPart({...spec,id,measures:spec.measures??active.measures??next.score.measures,independent:true,
    tempo:spec.tempo??active.tempo??next.score.tempo,tempoMap:spec.tempoMap??active.tempoMap??next.score.tempoMap??[],key:spec.key??active.key??next.score.key});
  next.score.parts.push(part);const base=defaults(next.score,part);next.partStates[id]={settings:{...base.settings,...settings},practice:{...base.practice,...practice}};
  return {...activate(next,id,select),addedPartIds:[id]};
}
export function duplicateWorkspacePart(workspace,partId=workspace.partId,{name,activate:select=true}={}){
  const next=mutableWorkspace(workspace),original=next.score.parts.find(p=>p.id===partId);if(!original)throw Error('Kies een bestaande partij om te kopiëren.');
  const id=freshId(next.score.parts,partId),part={...clone(original),id,name:name??original.name+' · kopie'};
  transferRestPart(part.measures??next.score.measures,original.id,id,{share:!part.measures});
  next.score.parts.push(part);next.partStates[id]=clone(next.partStates[partId]??defaults(next.score,part));
  if(next.partStates[id].practice?.attempts)next.partStates[id].practice.attempts=[];
  return {...activate(next,id,select),addedPartIds:[id]};
}

export function reorderWorkspacePart(workspace,partId,direction){
  const index=workspace.score.parts.findIndex(part=>part.id===partId);
  if(index<0||![-1,1].includes(direction))throw Error('Kies een bestaande partij en een richting.');
  const nextIndex=index+direction;
  if(nextIndex<0||nextIndex>=workspace.score.parts.length)return workspace;
  const next=mutableWorkspace(workspace),parts=next.score.parts;
  [parts[index],parts[nextIndex]]=[parts[nextIndex],parts[index]];
  return check(next);
}

export function removeWorkspacePart(workspace,partId){
  const index=workspace.score.parts.findIndex(part=>part.id===partId);
  if(index<0)throw Error('Kies een bestaande partij.');
  if(workspace.score.parts.length<2)throw Error('Behoud minstens één partij.');
  const next=mutableWorkspace(workspace);
  next.score.parts.splice(index,1);
  delete next.partStates[partId];
  if(next.partId===partId){
    const part=next.score.parts[Math.min(index,next.score.parts.length-1)];
    next.partId=part.id;
    Object.assign(next,next.partStates[part.id]??defaults(next.score,part));
  }
  return check(next);
}
/** A deliberate new guitar edition; the original instrument and all concert
 * pitches remain in the workspace. Physical source positions are not borrowed
 * from a different instrument or tuning. */
export function deriveGuitarWorkspacePart(workspace,partId=workspace.partId,{name,activate:select=true}={}){
  const original=workspace.score.parts.find(p=>p.id===partId);if(!original)throw Error('Kies een bestaande partij.');
  if(instrumentDefinition(original).percussion)throw Error('Slagwerknoten zijn GM-klanken. Kies eerst expliciete toonhoogten voor een gitaarderivaat.');
  const selected=switchWorkspacePart(workspace,partId),played=arrangeScore(selected.score,partId,selected.settings);
  const copy=duplicateWorkspacePart(selected,partId,{name:name??original.name+' · gitaar',activate:true}),id=copy.partId,part=copy.score.parts.find(p=>p.id===id),partName=part.name;
  Object.assign(part,clone(played.part),{id,name:partName,independent:true,rhythmUnknown:played.part.rhythmUnknown??played.score.rhythmUnknown??false,measures:clone(played.score.measures),tempo:played.score.tempo,tempoMap:clone(played.score.tempoMap)});
  if(played.score.performanceOrder)part.performanceOrder=clone(played.score.performanceOrder);else delete part.performanceOrder;
  Object.assign(part,{instrument:'guitar',instrumentType:'gm:24',program:24,percussion:false,channel:0,clef:'treble',clefLine:2,writtenOctaveShift:12,tuning:[40,45,50,55,59,64],capo:0});
  delete part.notationTransposition;delete part.staves;delete part.staffClefEdits;delete part.defaultDrumPitch;
  for(const bar of part.measures)delete bar.staffClefs;
  part.notes=part.notes.map(n=>{const note={...n};for(const key of ['string','str','fret','physicalFret','unplayable','staff'])delete note[key];return note;});
  copy.settings={...copy.settings,mode:'original',notation:'both',clef:'treble',clefLine:2,writtenOctaveShift:12,tuning:'source',capo:0,targetKey:played.score.key,tempo:played.score.tempo,
    noteOverrides:[],expressionOverrides:[],voicingOverrides:[],measureOverrides:[],tempoOverrides:[],chordSymbolOverrides:[],chordRootOverrides:[],walkdownChoices:[]};
  copy.practice={...copy.practice,instrumentProgram:24,instrumentPreset:'0:0:24:0',attempts:[]};
  const result=storeActivePart(copy);return {...check(select?result:switchWorkspacePart(result,workspace.partId)),addedPartIds:[id]};
}
function sourceDocument(source){
  if(!source||source.localReference===true)return null;
  let base64=source.base64;
  if(base64===undefined){
    const bytes=source.bytes instanceof Uint8Array?source.bytes:source.bytes instanceof ArrayBuffer?new Uint8Array(source.bytes):null;
    if(!bytes?.length||bytes.length>MAX_EMBEDDED_SOURCE_BYTES)throw Error('Voeg een bronbestand van maximaal 20 MB toe.');
    let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));base64=btoa(binary);
  }
  return {name:String(source.name??'Bron.pdf'),mime:source.mime??'application/pdf',...(source.sha256?{sha256:source.sha256}:{}),base64};
}
function linkSource(part,source){
  if(typeof source.sha256!=='string'||!/^[a-f0-9]{64}$/.test(source.sha256))throw Error('De lokale PDF-bron mist een geldige controlehash.');
  part.origin={...(part.origin??{}),filename:String(source.name??'Bron.pdf'),format:'PDF',sourceSha256:source.sha256};
  delete part.sourceId;
}
export function attachWorkspaceSource(workspace,source,{partIds=workspace.score.parts.map(p=>p.id)}={}){
  const next=mutableWorkspace(workspace);
  if(source?.localReference===true){
    for(const part of next.score.parts)if(partIds.includes(part.id))linkSource(part,source);
    return check(next);
  }
  const document=sourceDocument(source);if(!document)throw Error('Geef een bronbestand op.');
  const documents=next.documents??{},id=Object.entries(documents).find(([,d])=>d.base64===document.base64)?.[0]??freshId(Object.keys(documents).map(id=>({id})),document.sha256??'source');
  documents[id]=document;next.documents=documents;
  for(const part of next.score.parts)if(partIds.includes(part.id)){part.sourceId=id;if(document.sha256)part.origin={...(part.origin??{}),sourceSha256:document.sha256};}
  return check(next);
}
function appendAudioSources(target,incoming,parts){
  const indexes=new Set(parts.map(part=>part.audioSourceIndex).filter(index=>index!==undefined));
  const mapped=new Map();
  if(!indexes.size)return mapped;
  const sources=[...(target.audioAnalysis?.sources??[])];
  for(const index of indexes){
    mapped.set(index,sources.length);
    sources.push(clone(incoming.audioAnalysis.sources[index]));
  }
  target.audioAnalysis={version:1,sources};
  return mapped;
}
export function appendWorkspaceScore(workspace,input,{partIds,activate:select=true,source}={}){
  const incoming=input?.score?input:{score:input};verifyScore(incoming.score);
  const next=mutableWorkspace(workspace),selected=incoming.score.parts.filter(p=>!partIds||partIds.includes(p.id));
  if(!selected.length)throw Error('Kies minstens één partij om toe te voegen.');
  const documents=next.documents??={},documentMap=new Map();
  for(const [oldId,document]of Object.entries(incoming.documents??{})){
    const existing=Object.entries(documents).find(([,d])=>d.base64===document.base64)?.[0],id=existing??freshId(Object.keys(documents).map(id=>({id})),oldId);
    documents[id]=clone(document);documentMap.set(oldId,id);
  }
  const document=sourceDocument(source);let sourceId;
  if(document){sourceId=Object.entries(documents).find(([,d])=>d.base64===document.base64)?.[0]??freshId(Object.keys(documents).map(id=>({id})),document.sha256??'source');documents[sourceId]=document;}
  const audioSourceMap=appendAudioSources(next.score,incoming.score,selected);
  const addedPartIds=[],partIdMap=Object.create(null);
  for(const original of selected){
    const id=freshId(next.score.parts,original.id),part={...clone(original),id,independent:true,measures:clone(original.measures??incoming.score.measures),
      key:original.key??incoming.score.key,mode:original.mode??incoming.score.mode,tempo:original.tempo??incoming.score.tempo,
      title:original.title??incoming.score.title,rhythmUnknown:original.rhythmUnknown??incoming.score.rhythmUnknown??false,
      warnings:clone(original.warnings??incoming.score.warnings??[]),tempoMap:clone(original.tempoMap??incoming.score.tempoMap??[]),origin:clone(original.origin??incoming.score.origin??{})};
    transferRestPart(part.measures,original.id,id);
    if(original.recognition??incoming.score.recognition)part.recognition=clone(original.recognition??incoming.score.recognition);
    const archive=Object.fromEntries(['noteCompositionEdits','compositionEdits','structureCompositionEdits'].filter(k=>incoming.score[k]!==undefined).map(k=>[k,clone(incoming.score[k])]));
    if(Object.keys(archive).length)part.importedEdition={sourcePartId:original.id,...archive};
    if(original.performanceOrder??incoming.score.performanceOrder)part.performanceOrder=clone(original.performanceOrder??incoming.score.performanceOrder);
    const documentId=sourceId??documentMap.get(original.sourceId);if(documentId)part.sourceId=documentId;else delete part.sourceId;
    if(audioSourceMap.has(original.audioSourceIndex))part.audioSourceIndex=audioSourceMap.get(original.audioSourceIndex);
    if(source?.localReference===true)linkSource(part,source);
    next.score.parts.push(part);const base=defaults(next.score,part),stored=incoming.partStates?.[original.id]??{},state=incoming.partId===original.id?{settings:{...stored.settings,...incoming.settings},practice:{...stored.practice,...incoming.practice}}:stored;
    next.partStates[id]={settings:{...base.settings,...clone(state.settings??{})},practice:{...base.practice,...clone(state.practice??{})}};
    if(next.partStates[id].practice.attempts)next.partStates[id].practice.attempts=next.partStates[id].practice.attempts.map(a=>a.partId===original.id?{...a,partId:id}:a);
    addedPartIds.push(id);partIdMap[original.id]=id;
  }
  next.documents=documents;const target=partIdMap[incoming.partId]??addedPartIds[0];
  return {...activate(next,target,select),addedPartIds,partIdMap};
}
export function standalonePartProject(workspace,partId=workspace.partId){
  const current=switchWorkspacePart(workspace,partId),part=clone(current.score.parts.find(p=>p.id===partId));
  const score={...clone(current.score),title:part.title??current.score.title,parts:[part],measures:clone(part.measures??current.score.measures),key:part.key??current.score.key,
    mode:part.mode??current.score.mode,tempo:part.tempo??current.score.tempo,tempoMap:clone(part.tempoMap??current.score.tempoMap??[]),origin:clone(part.origin??current.score.origin??{}),
    formText:part.formText??current.score.formText,composer:part.composer??current.score.composer};
  if(part.performanceOrder)score.performanceOrder=clone(part.performanceOrder);else if(part.independent)delete score.performanceOrder;
  if(part.independent){if(part.recognition)score.recognition=clone(part.recognition);else delete score.recognition;score.rhythmUnknown=part.rhythmUnknown??false;score.warnings=clone(part.warnings??[]);}
  if(score.noteCompositionEdits?.partId===partId){
    score.noteCompositionEdits.originalParts=(score.noteCompositionEdits.originalParts??[]).filter(p=>p.id===partId);
    score.noteCompositionEdits.operations=score.noteCompositionEdits.operations.filter(op=>!op.partId||op.partId===partId);
  }else delete score.noteCompositionEdits;
  const sourceAudio=part.audioSourceIndex===undefined?undefined:score.audioAnalysis?.sources[part.audioSourceIndex];
  if(sourceAudio){
    score.audioAnalysis={version:1,sources:[sourceAudio]};
    part.audioSourceIndex=0;
    if(score.noteCompositionEdits){
      score.noteCompositionEdits.originalPart.audioSourceIndex=0;
      for(const original of score.noteCompositionEdits.originalParts)original.audioSourceIndex=0;
    }
  }else delete score.audioAnalysis;
  // Container-wide edit maps can carry other parts' archived notes. A separate
  // edition exports its current authored music and its own source reference.
  delete score.compositionEdits;delete score.structureCompositionEdits;
  const documents=part.sourceId?{[part.sourceId]:clone(current.documents[part.sourceId])}:{};
  return check({...current,score,partStates:{[partId]:clone(current.partStates[partId])},documents});
}
export function getWorkspacePartSource(workspace,partId=workspace.partId){
  const part=workspace.score.parts.find(p=>p.id===partId),document=workspace.documents?.[part?.sourceId];if(!document)return null;
  const binary=atob(document.base64),bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  return {name:document.name,sha256:document.sha256,mime:document.mime,bytes};
}
export function arrangedWorkspacePart(workspace,partId=workspace.partId){const selected=switchWorkspacePart(workspace,partId);return arrangeScore(selected.score,partId,selected.settings);}
