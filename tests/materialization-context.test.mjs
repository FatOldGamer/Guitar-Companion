import test from 'node:test';
import assert from 'node:assert/strict';
import {blankWorkspaceScore} from '../src/workspace-shell.mjs';
import {createPartsWorkspace,appendWorkspaceScore,arrangedWorkspacePart,storeActivePart} from '../src/parts-workspace.mjs';
import {applyArrangedCompositionOperation,duplicateArrangedCompositionMeasures} from '../src/composition-session.mjs';
import {materializeHarmonyEdit} from '../src/harmony-material.mjs';
import {arrangeScore} from '../src/arrangement.mjs';
import {parseProject,projectBytes,verifyScore} from '../src/project.mjs';
import {createEditHistory} from '../src/edit-history.mjs';
import {builderFromScore,applyCompositionEdit} from '../src/composition-model.mjs';
import {insertBuilderBar,removeBuilderBar,changeMeter} from '../src/chord-builder-model.mjs';

const clone=value=>structuredClone(value),bars=count=>Array.from({length:count},(_,i)=>({start:i*4,length:4,numerator:4,denominator:4}));
function workspace(count=5){
  const master=blankWorkspaceScore();master.tempoMap=[{beat:0,bpm:90},{beat:4,bpm:110}];master.performanceOrder=[1,2,3,4,1];master.parts[0].notes=[{beat:0,duration:1,midi:59}];
  const incoming={title:'Eigen bron',key:'F',mode:'minor',tempo:120,tempoMap:[{beat:0,bpm:120},...(count>2?[{beat:8,bpm:80}]:[])],performanceOrder:[1,1],measures:bars(count),origin:{filename:'eigen.xml'},parts:[{id:'import',name:'Zelfstandige gitaar',instrument:'guitar',notes:[{beat:0,duration:1,midi:60,string:2,fret:1}],chords:[{beat:0,symbol:'C'}]}]};
  let w=appendWorkspaceScore(createPartsWorkspace(master),incoming);
  w=storeActivePart(w,{settings:{...w.settings,mode:'original',tempo:96,tempoOverrides:[{measure:1,bpm:80}]}});
  return w;
}
const rendered=(w,id=w.partId)=>arrangedWorkspacePart(w,id);
const context=played=>({measures:played.score.measures,key:played.score.key,mode:played.score.mode,tempo:played.score.tempo,tempoMap:played.score.tempoMap,performanceOrder:played.score.performanceOrder});
const music=played=>played.part.notes.map(n=>[n.beat,n.duration,n.midi]);
function accepted(w,result){return storeActivePart({...w,score:result.score,settings:result.settings});}
function reopen(w){return parseProject(projectBytes(w.score,w.partId,w.settings,w.practice,w.partStates,w.documents));}

test('editing shorter and longer imported parts preserves master bars, key, tempo curve and performed route through save, switch and undo',()=>{
  for(const count of [1,5]){
    const w=workspace(count),before=clone(w),master=rendered(w,'guitar-1'),played=rendered(w),history=createEditHistory(w);
    const r=applyArrangedCompositionOperation(w.score,w.partId,played,w.settings,{noteIds:[played.part.notes[0].editId]},{type:'diatonic',steps:1}),next=accepted(w,r);
    assert.deepEqual(clone(w),before);assert.deepEqual(r.score.parts[0],w.score.parts[0]);assert.deepEqual(context(rendered(next,'guitar-1')),context(master));
    assert.deepEqual(context(rendered(next)),context(played));assert.equal(rendered(next).part.notes[0].midi,61);assert.equal(r.settings.tempo,80);assert.equal(r.settings.tempoOverrides.length,0);
    assert.deepEqual(r.score.noteCompositionEdits.originalPart,w.score.parts[1]);assert.doesNotThrow(()=>verifyScore(r.score));
    const saved=reopen(next);assert.deepEqual(context(rendered(saved,'guitar-1')),context(master));assert.deepEqual(context(rendered(saved)),context(played));assert.equal(rendered(saved).part.notes[0].midi,61);
    history.commit(next);assert.deepEqual(history.undo(),clone(w));assert.deepEqual(context(rendered(history.redo(),'guitar-1')),context(master));
  }
});

test('harmony notation and full-part transposition stay inside the imported part and preserve its accepted tempo',()=>{
  for(const kind of ['reharmonize','transpose']){
    const w=workspace(),before=clone(w),played=rendered(w),master=rendered(w,'guitar-1');
    const request=kind==='reharmonize'?{kind,mode:'notation',changes:[{beat:0,symbol:'Dm7'}]}:{kind,semitones:2,diatonic:1,range:{startBeat:0,endBeat:20}};
    const r=materializeHarmonyEdit({source:w.score,partId:w.partId,edited:played,settings:w.settings,request}),next=accepted(w,r);
    assert.deepEqual(clone(w),before);assert.deepEqual(r.score.parts[0],w.score.parts[0]);assert.deepEqual(context(rendered(next,'guitar-1')),context(master));
    assert.deepEqual(rendered(next).score.tempoMap,played.score.tempoMap);assert.deepEqual(rendered(next).score.performanceOrder,played.score.performanceOrder);assert.equal(r.settings.tempo,80);
    assert.deepEqual(context(rendered(reopen(next),'guitar-1')),context(master));
    if(kind==='reharmonize'){assert.equal(rendered(next).part.chords[0].symbol,'Dm7');assert.deepEqual(music(rendered(next)),music(played));}
    else{assert.equal(rendered(next).part.notes[0].midi,62);assert.equal(rendered(next).score.key,'G');assert.equal(r.score.key,w.score.key);}
  }
});

test('duplicating an imported measure changes only its own route and grid; duplicating the master leaves independent music untouched',()=>{
  const w=workspace();delete w.score.performanceOrder;delete w.score.parts[1].performanceOrder;
  const before=clone(w),master=rendered(w,'guitar-1'),played=rendered(w);
  const r=duplicateArrangedCompositionMeasures(w.score,w.partId,played,w.settings,w.practice,[0]),next=accepted(w,r);
  assert.deepEqual(clone(w),before);assert.deepEqual(r.score.parts[0],w.score.parts[0]);assert.equal(rendered(next).score.measures.length,6);assert.deepEqual(context(rendered(next,'guitar-1')),context(master));assert.equal(rendered(next).part.notes.length,2);assert.doesNotThrow(()=>reopen(next));
  const masterState={...w,partId:'guitar-1',settings:w.partStates['guitar-1'].settings,practice:w.partStates['guitar-1'].practice},masterPlayed=rendered(masterState),masterEdit=duplicateArrangedCompositionMeasures(w.score,'guitar-1',masterPlayed,masterState.settings,masterState.practice,[0]);
  const changedMaster=accepted(masterState,masterEdit);assert.equal(rendered(changedMaster).score.measures.length,5);assert.deepEqual(context(rendered(changedMaster,'import')),context(played));assert.deepEqual(music(rendered(changedMaster,'import')),music(played));assert.doesNotThrow(()=>reopen(changedMaster));
});

test('removing, inserting and resizing a measure uses only the independent part’s grid, tempo and source mapping',()=>{
  for(const operation of ['remove','insert','meter']){
    const w=workspace(),before=clone(w),master=rendered(w,'guitar-1'),model=builderFromScore(w.score,'import');
    assert.equal(model.metadata.tempo,120);assert.equal(model.metadata.title,'Eigen bron');assert.equal(model.bars[2].tempo,80);
    const changed=operation==='remove'?removeBuilderBar(model,1):operation==='insert'?insertBuilderBar(model,1):changeMeter(model,[3,4],{strategy:'scale',barIndices:[1]});
    const r=applyCompositionEdit(w.score,'import',changed),part=r.score.parts.find(p=>p.id==='import'),next=accepted(w,{...r,settings:{...w.settings,tempo:part.tempo,tempoOverrides:[]}});
    assert.deepEqual(clone(w),before);assert.deepEqual(r.score.parts[0],w.score.parts[0]);assert.deepEqual(context(rendered(next,'guitar-1')),context(master));
    assert.equal(part.measures.length,operation==='remove'?4:operation==='insert'?6:5);assert.equal(part.tempo,120);assert.equal(r.score.measures.length,4);assert.equal(part.measures[1].length,operation==='meter'?3:4);
    assert.deepEqual(r.mapping.parts['guitar-1'].sourceNoteToEdited,[[0]]);assert.deepEqual(r.score.compositionEdits.deleted.parts.map(p=>p.partId),['import']);assert.doesNotThrow(()=>reopen(next));
  }
});

test('a shared structural edit leaves independent music intact and separate edit histories remain valid when switching back',()=>{
  let w=workspace();const childBefore=context(rendered(w)),childNotes=music(rendered(w)),masterSettings=w.partStates['guitar-1'].settings;
  const first=applyCompositionEdit(w.score,'import',removeBuilderBar(builderFromScore(w.score,'import'),1));
  w=accepted(w,{...first,settings:{...w.settings,tempo:120,tempoOverrides:[]}});const editedChild=context(rendered(w));
  const masterModel=insertBuilderBar(builderFromScore(w.score,'guitar-1'),1),second=applyCompositionEdit(w.score,'guitar-1',masterModel);
  let activeMaster=storeActivePart({...w,partId:'guitar-1',score:second.score,settings:{...masterSettings,tempo:second.score.tempo},practice:w.partStates['guitar-1'].practice});
  assert.equal(rendered(activeMaster).score.measures.length,5);assert.deepEqual(context(rendered(activeMaster,'import')),editedChild);assert.deepEqual(music(rendered(activeMaster,'import')),childNotes);
  const finalModel=changeMeter(builderFromScore(second.score,'import'),[3,4],{strategy:'scale',barIndices:[1]}),third=applyCompositionEdit(second.score,'import',finalModel);
  const active=third.score.parts.find(p=>p.id==='import');assert.equal(active.measures.length,4);assert.equal(active.measures[1].length,3);assert.equal(third.score.measures.length,5);
  assert.equal(active.compositionEdits.partId,'import');assert.equal(active.compositionEdits.sourceMeasureToEdited.length,childBefore.measures.length);assert.doesNotThrow(()=>verifyScore(third.score));
});

test('independent composition metadata belongs to the selected part and never renames the containing music',()=>{
  const w=workspace(),model=builderFromScore(w.score,'import');model.metadata.title='Nieuwe eigen titel';model.metadata.composer='Andere componist';
  const r=applyCompositionEdit(w.score,'import',model),part=r.score.parts.find(p=>p.id==='import');
  assert.equal(r.score.title,w.score.title);assert.equal(r.score.composer,w.score.composer);assert.equal(part.title,'Nieuwe eigen titel');assert.equal(part.composer,'Andere componist');assert.deepEqual(r.score.parts[0],w.score.parts[0]);assert.equal(builderFromScore(r.score,'import').metadata.title,'Nieuwe eigen titel');
});

test('inserting a card adds and saves the same time in both shared and independent parts',()=>{
  for(const partId of ['guitar-1','import']){
    const w=workspace(),otherId=partId==='import'?'guitar-1':'import';
    const sibling=w.score.parts.find(part=>part.id===otherId);
    sibling.notes.push({beat:8,duration:1,midi:65});
    const unchanged=clone(w.score),model=builderFromScore(w.score,partId);
    const cards=insertBuilderBar(model,1,{meter:[3,4],chords:[{symbol:'N.C.',duration:3,sourcePlaceholder:true}]});
    const result=applyCompositionEdit(w.score,partId,cards,{insertInAllParts:true});
    for(const [id,originalCount] of [['guitar-1',4],['import',5]]){
      const part=result.score.parts.find(part=>part.id===id),grid=part.measures??result.score.measures;
      assert.equal(grid.length,originalCount+1);
      assert.deepEqual([grid[1].start,grid[1].length,grid[1].numerator],[4,3,3]);
      assert.equal(result.partMappings.get(id).mapBeat(8),11);
      assert.equal(result.partMappings.get(id).mapMeasure(2,{oneBased:true}),3);
    }
    assert.equal(result.score.parts.find(part=>part.id===otherId).notes.at(-1).beat,11);
    assert.deepEqual(w.score,unchanged);
    assert.deepEqual(result.score.origin,unchanged.origin);
    assert.deepEqual(reopen({...w,score:result.score}).score,JSON.parse(JSON.stringify(result.score)));
  }
});
