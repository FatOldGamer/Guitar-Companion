import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {arrangeScore,createArrangementOptions} from '../src/arrangement.mjs';
import {builderFromScore,applyCompositionEdit,remapArrangementState,compositionToText,mergeCompositionText} from '../src/composition-model.mjs';
import {insertBuilderBar,removeBuilderBar,changeMeter,builderToScore} from '../src/chord-builder-model.mjs';
import {projectBytes,parseProject} from '../src/project.mjs';
import {scoreTempoPoints,tempoAt} from '../src/tempo-model.mjs';
import {performedPracticeMeasures} from '../src/practice.mjs';
import {validateTempoRows} from '../src/workspace-model.mjs';
import {finalizePartMaterialization} from '../src/materialization-context.mjs';

// Exercise the real root orchestration functions without starting Electron,
// mounting a DOM, or maintaining a second implementation of the workflow.
const main=await fs.readFile(new URL('../src/main.mjs',import.meta.url),'utf8');
function declaration(name){
  const start=main.indexOf(`function ${name}(`);
  assert.ok(start>=0,`Missing integration entry point ${name}`);
  const end=main.indexOf('\n}',start);
  assert.ok(end>start,`Missing function boundary ${name}`);
  return main.slice(start,end+2);
}
function rootFlow(state){
  return new Function('state','arrangeScore','applyCompositionEdit','remapArrangementState','builderToScore','defaults','defaultPractice','finalizePartMaterialization',
    `${declaration('compositionBasis')}\n${declaration('composerMaterial')}\nreturn {compositionBasis,composerMaterial};`)
    (state,arrangeScore,applyCompositionEdit,remapArrangementState,builderToScore,createArrangementOptions,{},finalizePartMaterialization);
}
function source(){
  const measures=Array.from({length:3},(_,index)=>({start:index*4,length:4,numerator:4,denominator:4,label:String(index+1),sourcePage:1}));
  return {title:'Integratie bron',key:'C',tempo:120,tempoMap:[{beat:0,bpm:120}],origin:{filename:'bron.pdf',format:'PDF',sourceSha256:'a'.repeat(64)},
    recognition:{sourceSha256:'a'.repeat(64),sourceVerified:false},measures,parts:[
      {id:'g',name:'Gitaar',instrument:'guitar',tuning:[64,59,55,50,45,40],notes:measures.map((bar,index)=>({beat:bar.start,duration:1,midi:64+index})),
        chords:measures.map((bar,index)=>({beat:bar.start,duration:4,symbol:['C','G7','Am'][index]}))},
      {id:'b',name:'Bas',instrument:'bass',notes:measures.map(bar=>({beat:bar.start,duration:2,midi:40,sourcePayload:'retained'})),chords:[]}]};
}
function workspace(score,patch={}){
  const settings=createArrangementOptions(score,'g',{mode:'combined',...patch});
  return {score,partId:'g',settings,edited:arrangeScore(score,'g',settings),practice:{bpm:score.tempo,firstMeasure:2,lastMeasure:3,tempoEdits:[{measure:2,bpm:100}],attempts:[]}};
}

test('actual root flow bakes source edits once, remaps generated edits, and saves the same multi-part music it previews',()=>{
  const score=source(),before=structuredClone(score),state=workspace(score,{targetKey:'D',tempo:96,
    noteOverrides:[{id:'source:1',shift:1},{id:'accompaniment:4:0',shift:1}],
    expressionOverrides:[{id:'source:1',expression:{duration:.5,dynamic:'p'}},{id:'accompaniment:4:0',expression:{duration:1,dynamic:'f'}}],
    measureOverrides:[{measure:2,text:'Einde'}]});
  const oldSource=state.edited.part.notes.find(note=>note.editId==='source:1'),oldGenerated=state.edited.part.notes.find(note=>note.editId==='accompaniment:4:0');
  const flow=rootFlow(state),basis=flow.compositionBasis();
  let model=builderFromScore(basis,'g');
  model=mergeCompositionText(model,compositionToText(model).replace('D@4','D7@4'));
  model=insertBuilderBar(model,1,{chords:[{symbol:'E7',duration:4}]});
  const builder={fromWorkspace:true,basis,model},material=flow.composerMaterial(builder),again=flow.composerMaterial(builder);
  assert.deepEqual(again,material);
  assert.deepEqual(material.settings.noteOverrides,[{id:'accompaniment:8:0',shift:1}]);
  assert.deepEqual(material.settings.expressionOverrides,[{id:'accompaniment:8:0',expression:{duration:1,dynamic:'f'}}]);
  assert.deepEqual(material.settings.measureOverrides,[]);
  const committed=arrangeScore(material.score,'g',material.settings),newSource=committed.part.notes.find(note=>note.editId==='source:1'),newGenerated=committed.part.notes.find(note=>note.editId==='accompaniment:8:0');
  assert.equal(newSource.midi,oldSource.midi);assert.equal(newSource.duration,.5);assert.equal(newSource.expression.dynamic,'p');
  assert.equal(newGenerated.midi,oldGenerated.midi);assert.equal(newGenerated.duration,1);assert.equal(newGenerated.expression.dynamic,'f');
  assert.equal(material.score.parts.length,2);assert.deepEqual(material.score.parts[1].notes.map(note=>note.beat),[0,8,12]);
  assert.equal(material.score.parts[1].notes[1].sourcePayload,'retained');
  assert.equal(material.score.measures[3].text,'Einde');assert.equal(material.practice.firstMeasure,3);assert.equal(material.practice.lastMeasure,4);
  const saved=parseProject(projectBytes(material.score,material.partId,material.settings,material.practice));
  assert.deepEqual(saved.score,JSON.parse(JSON.stringify(material.score)));assert.deepEqual(saved.settings,JSON.parse(JSON.stringify(material.settings)));assert.deepEqual(saved.practice,material.practice);
  assert.deepEqual(saved.score.origin,score.origin);assert.deepEqual(saved.score.recognition,score.recognition);assert.deepEqual(score,before);
});

test('actual root flow preserves a previously invalidated reviewed route after baking changed repeat signs',()=>{
  const score=source();score.performanceOrder=[1,2,1,3];score.measures[0].repeatStart=true;score.measures[1].repeatEnd=2;
  const state=workspace(score,{mode:'original',measureOverrides:[{measure:1,repeatEnd:0}]});
  assert.equal(state.edited.score.performanceOrder,undefined);
  const flow=rootFlow(state),basis=flow.compositionBasis();
  assert.equal(basis.performanceOrder,undefined);
  const original=builderFromScore(basis,'g'),model=mergeCompositionText(original,compositionToText(original).replace('C@4','C7@4'));
  const material=flow.composerMaterial({fromWorkspace:true,basis,model});
  assert.equal(material.score.performanceOrder,undefined);assert.deepEqual(material.settings.measureOverrides,[]);
  assert.deepEqual(performedPracticeMeasures(material.score.measures,material.score.performanceOrder),[0,1,2]);
});

test('actual root flow scales both sides of cut tempo ramps once and retains them on a second composition edit',()=>{
  const score=source();score.tempoMap=[{beat:0,bpm:120},{beat:4,bpm:80,beforeBpm:100,transition:'linear'},{beat:8,bpm:60,transition:'linear'}];
  const state=workspace(score,{mode:'original',tempo:96}),flow=rootFlow(state),basis=flow.compositionBasis();
  assert.equal(basis.tempoMap[1].beforeBpm,80);assert.equal(tempoAt(scoreTempoPoints(basis),2),88);
  const model=changeMeter(builderFromScore(basis,'g'),[3,4],{strategy:'scale',barIndices:[0]}),material=flow.composerMaterial({fromWorkspace:true,basis,model});
  const first=arrangeScore(material.score,'g',material.settings).score;
  assert.equal(tempoAt(scoreTempoPoints(first),1.5),88);assert.equal(tempoAt(scoreTempoPoints(first),3),64);
  const nextState={...state,score:material.score,settings:material.settings,practice:material.practice,edited:arrangeScore(material.score,'g',material.settings)},nextFlow=rootFlow(nextState),nextBasis=nextFlow.compositionBasis();
  assert.equal(tempoAt(scoreTempoPoints(nextBasis),1.5),88);assert.equal(nextBasis.tempoMap.find(point=>point.beat===3).beforeBpm,80);
});

test('actual root flow bakes an authored ramp once before a cut and retains the incoming endpoint after reopening',()=>{
  const score=source(),before=structuredClone(score);
  const state=workspace(score,{mode:'original',tempoOverrides:[{measure:3,bpm:80,transition:'linear'}]});
  state.practice.tempoEdits=[];
  const flow=rootFlow(state),basis=flow.compositionBasis();
  assert.equal(tempoAt(scoreTempoPoints(basis),4),100);
  const model=removeBuilderBar(builderFromScore(basis,'g'),1),material=flow.composerMaterial({fromWorkspace:true,basis,model});
  assert.deepEqual(material.settings.tempoOverrides,[]);
  assert.equal(material.settings.tempo,material.score.tempo);
  const edited=arrangeScore(material.score,'g',material.settings).score;
  const boundary=edited.tempoMap.find(point=>point.beat===4);
  assert.equal(boundary.bpm,80);assert.equal(boundary.beforeBpm,100);assert.equal(boundary.transition,'linear');
  assert.equal(tempoAt(scoreTempoPoints(edited),2),110);
  const restored=parseProject(projectBytes(material.score,'g',material.settings,material.practice));
  const nextState={...state,score:restored.score,settings:restored.settings,practice:restored.practice,
    edited:arrangeScore(restored.score,'g',restored.settings)},nextBasis=rootFlow(nextState).compositionBasis();
  assert.equal(tempoAt(scoreTempoPoints(nextBasis),2),110);
  assert.equal(nextBasis.tempoMap.find(point=>point.beat===4).beforeBpm,100);
  assert.deepEqual(score,before);
});

test('actual root begin-tempo control updates an existing first-measure authored point',()=>{
  const score=source(),before=structuredClone(score),state=workspace(score,{tempoOverrides:[{measure:1,bpm:72},{measure:3,bpm:60}]}),practiceDraft={bpm:'old draft'};
  const control=new Function('state','practiceDraft','setOptions',`${declaration('commitTempoControl')}\nreturn commitTempoControl;`)
    (state,practiceDraft,patch=>{state.settings={...state.settings,...patch};state.edited=arrangeScore(state.score,state.partId,state.settings);});
  control({form:{reportValidity:()=>true},hasAttribute:()=>false,name:'bpm',value:'96'});
  assert.equal(state.settings.tempo,96);
  assert.deepEqual(state.settings.tempoOverrides,[{measure:1,bpm:96},{measure:3,bpm:60}]);
  assert.equal(state.edited.score.tempo,96);
  assert.equal(tempoAt(scoreTempoPoints(state.edited.score),0),96);
  assert.equal(state.practice.bpm,96);assert.equal(state.practice.followTempo,true);
  assert.equal(practiceDraft.bpm,undefined);assert.deepEqual(score,before);
});

test('actual root tempo-row control preserves beforeBpm on unchanged rows when another row is edited',()=>{
  const score=source(),state=workspace(score,{tempoOverrides:[{measure:2,bpm:80,transition:'linear',beforeBpm:100},{measure:3,bpm:96}]}),practiceDraft={tempoEdits:'old draft'};
  const rows=[{measure:2,bpm:80,transition:'linear'},{measure:3,bpm:84,transition:'step'}].map(point=>({
    querySelector:selector=>({value:point[/data-tempo-field="([^"]+)"/.exec(selector)[1]]}),
  }));
  const form={reportValidity:()=>true,querySelectorAll:()=>rows};
  const control=new Function('state','practiceDraft','authoredTempoRows','$','validateTempoRows','stopPractice','setOptions',
    `${declaration('commitTempoControl')}\nreturn commitTempoControl;`)
    (state,practiceDraft,()=>state.settings.tempoOverrides,()=>({textContent:''}),validateTempoRows,()=>{},
      patch=>{state.settings={...state.settings,...patch};state.edited=arrangeScore(state.score,state.partId,state.settings);});
  control({form,hasAttribute:()=>true});
  assert.deepEqual(state.settings.tempoOverrides,[{measure:2,bpm:80,transition:'linear',beforeBpm:100},{measure:3,bpm:84}]);
  assert.equal(tempoAt(scoreTempoPoints(state.edited.score),2),110);
  assert.equal(tempoAt(scoreTempoPoints(state.edited.score),8),84);
  assert.deepEqual(state.practice.tempoEdits,[]);assert.equal(practiceDraft.tempoEdits,undefined);
});
