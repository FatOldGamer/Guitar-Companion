import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditHistory} from '../src/edit-history.mjs';

test('undo and redo restore full settings and expose the actual action descriptions',()=>{
  const initial = {family:'power',inversions:false,annotations:[{measure:0,text:'Intro'}]};
  const history = createEditHistory(initial);
  const changed = {...initial,inversions:true};
  assert.equal(history.commit(changed,{label:'Omkeringen voor maten 2–3'}),true);
  changed.annotations[0].text = 'Extern veranderd';
  initial.family = 'shell';
  assert.equal(history.undoLabel,'Omkeringen voor maten 2–3');
  assert.deepEqual(history.undo(),{family:'power',inversions:false,annotations:[{measure:0,text:'Intro'}]});
  assert.equal(history.canUndo,false);
  assert.equal(history.canRedo,true);
  assert.equal(history.redoLabel,'Omkeringen voor maten 2–3');
  assert.deepEqual(history.redo(),{family:'power',inversions:true,annotations:[{measure:0,text:'Intro'}]});
  const exposed = history.current;
  exposed.annotations[0].text = 'Nog een externe wijziging';
  assert.equal(history.current.annotations[0].text,'Intro');
});

test('continuous size changes coalesce into one undo step and an explicit end starts another step',()=>{
  const history = createEditHistory({noteSize:100});
  for (const noteSize of [110,120,125]) {
    history.commit({noteSize},{label:'Notengrootte aanpassen',coalesceKey:'note-slider'});
  }
  assert.deepEqual(history.undo(),{noteSize:100});
  assert.equal(history.canUndo,false);
  assert.deepEqual(history.redo(),{noteSize:125});
  history.endCoalescing();
  history.commit({noteSize:130},{label:'Notengrootte verfijnen',coalesceKey:'note-slider'});
  assert.deepEqual(history.undo(),{noteSize:125});
  assert.equal(history.undoLabel,'Notengrootte aanpassen');
});

test('selecting an earlier step restores its predecessor and keeps later steps redoable in order',()=>{
  const history=createEditHistory({tempo:90});
  for(const tempo of [95,100,105])history.commit({tempo},{label:String(tempo)});
  assert.deepEqual(history.undoLabels,['105','100','95']);
  assert.equal(history.undo(4),null);
  assert.deepEqual(history.undo(2),{tempo:95});
  assert.deepEqual(history.redo(),{tempo:100});
  assert.deepEqual(history.redo(),{tempo:105});
});

test('a cancelled gesture has no undo step and cannot absorb an earlier unrelated action',()=>{
  const history = createEditHistory({noteSize:100,title:'Bron'});
  history.commit({noteSize:100,title:'Eigen titel'},{label:'Titel wijzigen'});
  history.commit({noteSize:120,title:'Eigen titel'},{label:'Notengrootte',coalesceKey:'slider'});
  history.commit({noteSize:100,title:'Eigen titel'},{label:'Notengrootte',coalesceKey:'slider'});
  assert.equal(history.undoLabel,'Titel wijzigen');
  history.commit({noteSize:110,title:'Eigen titel'},{label:'Notengrootte',coalesceKey:'slider'});
  assert.deepEqual(history.undo(),{noteSize:100,title:'Eigen titel'});
  assert.deepEqual(history.undo(),{noteSize:100,title:'Bron'});
});

test('no-op changes preserve redo while a genuine new edit starts a fresh branch',()=>{
  const history = createEditHistory({capo:0});
  history.commit({capo:2},{label:'Capo op fret 2'});
  history.undo();
  assert.equal(history.commit({capo:0},{label:'Geen wijziging'}),false);
  assert.equal(history.canRedo,true);
  history.commit({capo:3},{label:'Capo op fret 3'});
  assert.equal(history.canRedo,false);
  assert.equal(history.redo(),null);
  assert.deepEqual(history.undo(),{capo:0});
});

test('the configured bound drops only the oldest snapshots and reset starts a clean project',()=>{
  const history = createEditHistory({tempo:80},{limit:2});
  for (const tempo of [90,100,110]) history.commit({tempo},{label:`Tempo ${tempo} BPM`});
  assert.deepEqual(history.undo(),{tempo:100});
  assert.deepEqual(history.undo(),{tempo:90});
  assert.equal(history.undo(),null);
  assert.deepEqual(history.redo(),{tempo:100});
  history.reset({title:'Ander project',tempo:72});
  assert.equal(history.canUndo,false);
  assert.equal(history.canRedo,false);
  assert.equal(history.undoLabel,'');
  assert.equal(history.redoLabel,'');
  assert.deepEqual(history.current,{title:'Ander project',tempo:72});
  assert.throws(()=>createEditHistory({}, {limit:0}),RangeError);
});

test('a different control breaks coalescing even when that control produces no change',()=>{
  const history = createEditHistory({noteSize:100});
  history.commit({noteSize:110},{label:'Eerste schuifbeweging',coalesceKey:'slider'});
  history.commit({noteSize:110},{label:'Ander onderdeel',coalesceKey:'other'});
  history.commit({noteSize:120},{label:'Tweede schuifbeweging',coalesceKey:'slider'});
  assert.deepEqual(history.undo(),{noteSize:110});
  assert.equal(history.undoLabel,'Eerste schuifbeweging');
});

test('layout history shares immutable music internally and restores independent copies',()=>{
  const score={parts:[{notes:[{midi:60,duration:1}]}]};
  const initial={score,settings:{noteSize:100}};
  const history=createEditHistory(initial,{immutableScore:true});
  const resized={...initial,settings:{noteSize:90}};
  assert.equal(history.commit(resized,{label:'Notengrootte'}),true);
  assert.equal(history.commit({...resized,score:structuredClone(score)}),false);
  const edited=structuredClone(resized);
  edited.score.parts[0].notes[0].midi=62;
  assert.equal(history.commit(edited,{label:'Noot hoger'}),true);
  const undone=history.undo();
  assert.deepEqual(undone,resized);
  undone.score.parts[0].notes[0].midi=48;
  assert.deepEqual(history.undo(),initial);
  assert.deepEqual(history.redo(),resized);
  assert.deepEqual(history.redo(),edited);
});
