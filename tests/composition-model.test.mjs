import test from 'node:test';
import assert from 'node:assert/strict';
import {builderFromScore,applyCompositionEdit,remapArrangementState,validateCompositionEdits,compositionToText,mergeCompositionText} from '../src/composition-model.mjs';
import {parseProject,projectBytes} from '../src/project.mjs';
import {applyNoteExpression} from '../src/note-expression.mjs';
import {scoreTempoPoints,tempoAt,tempoSeconds} from '../src/tempo-model.mjs';
import {planPractice} from '../src/practice.mjs';
import {changeMeter,repartitionBuilderBars,createChordBuilder,insertBuilderBar,removeBuilderBar,updateBuilderChord,updateBuilderMetadata,validateChordBuilder} from '../src/chord-builder-model.mjs';

function fixture(count=16){
  const measures=Array.from({length:count},(_,index)=>({start:index*4,length:4,numerator:4,denominator:4,label:String(index+1),sourcePage:Math.floor(index/4)+1,
    ...(index===0?{repeatStart:true}:{}),...(index===3?{key:'F',mode:'major',sectionName:'B'}:{}),...(index===count-1?{repeatEnd:3,endBarline:'final'}:{})}));
  return {title:'Gebonden bron',artist:'Band',composer:'Auteur',key:'C',tempo:84,origin:{filename:'Origineel.pdf',format:'PDF',sourceSha256:'abc'},
    recognition:{sourceSha256:'abc',sourceVerified:false,engine:'test',confidence:.73},tempoMap:[{beat:0,bpm:84},{beat:14,bpm:96},{beat:48,bpm:112}],measures,
    parts:[{id:'g',name:'Gitaar',instrument:'guitar',tuning:[64,59,55,50,45,40],capo:2,custom:'keep',
      notes:measures.map((bar,index)=>({beat:bar.start+.25,duration:1.5,midi:60+index%7,voice:'1',custom:index,string:2,fret:1,spelling:{step:'C',alter:0,octave:4}})),
      chords:measures.flatMap((bar,index)=>[{beat:bar.start,symbol:index%2?'G7':'C',duration:2,printed:'keep-a'},{beat:bar.start+2,symbol:'Am',duration:2,printed:'keep-b'}])},
    {id:'b',name:'Bas',instrument:'bass',key:'D',mode:'minor',measures:measures.map(bar=>({...bar,key:bar.key==='F'?'Bb':bar.key})),
      notes:measures.map((bar,index)=>({beat:bar.start+.5,duration:1,midi:36+index%4,voice:'bass',custom:{keep:true}})),
      chords:measures.map(bar=>({beat:bar.start,symbol:'Dm',annotation:'bass-harmony'}))}]};
}

test('bound score editor has a byte-equivalent no-op including source identity and independent parts',()=>{
  const score=fixture(),before=structuredClone(score),model=builderFromScore(score,'g',{first:10,last:13});
  assert.deepEqual(model.bars.map(bar=>bar.sourceMeasureIndex),[10,11,12,13]);
  assert.equal(model.bars[0].notes[0].sourceNoteIndex,10);
  const {score:result,mapping}=applyCompositionEdit(score,'g',model);
  assert.deepEqual(result,before);assert.deepEqual(score,before);assert.notEqual(result,score);
  assert.deepEqual(mapping.sourceMeasureToEdited,Array.from({length:16},(_,i)=>i));
});

test('real insertion between written measures 12/13 shifts all parts, tempi, and source mappings without losing payloads',()=>{
  const score=fixture();score.measures[13].label='Coda';score.parts[1].measures[13].label='Coda';
  const before=structuredClone(score),model=insertBuilderBar(builderFromScore(score,'g'),12,{meter:[5,8],chords:[{symbol:'D7',duration:[5,2]}]});
  const {score:result,mapping}=applyCompositionEdit(score,'g',model);
  assert.equal(result.measures.length,17);assert.equal(result.measures[12].start,48);assert.equal(result.measures[12].length,2.5);
  for(const grid of [result.measures,result.parts[1].measures])assert.deepEqual(grid.slice(11,16).map(bar=>bar.label),['12','13','14','Coda','16']);
  assert.equal(result.measures[12].sourceMeasureIndex,null);assert.equal(result.measures[13].sourceMeasureIndex,12);
  assert.equal(result.parts[0].notes[11].beat,before.parts[0].notes[11].beat);
  assert.equal(result.parts[0].notes[12].beat,before.parts[0].notes[12].beat+2.5);
  assert.equal(result.parts[1].notes[12].beat,before.parts[1].notes[12].beat+2.5);
  assert.deepEqual(result.parts[1].notes[12].custom,{keep:true});
  assert.equal(result.tempoMap.find(row=>row.bpm===112).beat,50.5);
  assert.deepEqual(result.origin,score.origin);assert.deepEqual(result.recognition,score.recognition);
  assert.equal(result.compositionEdits.outputVerified,false);assert.equal(result.compositionEdits.kind,'derived-composition');
  assert.equal(result.parts[0].custom,'keep');assert.equal(result.measures.at(-1).repeatEnd,3);
  assert.equal(result.parts[1].measures[4].key,'Bb');
  assert.deepEqual(mapping.sourceMeasureToEdited.slice(11,14),[11,13,14]);assert.equal(mapping.mapBeat(48),50.5);assert.equal(mapping.mapBeat(48,{edge:'end'}),48);
  assert.deepEqual(score,before);
});

test('bar deletion archives intentional removals, retains downstream key and tempo, and maps untouched notes before/after',()=>{
  const score=fixture(),model=removeBuilderBar(builderFromScore(score,'g'),3),{score:result,mapping}=applyCompositionEdit(score,'g',model);
  assert.equal(result.measures.length,15);assert.equal(result.measures[3].key,'F');
  assert.equal(result.parts[1].measures[3].key,'Bb');
  assert.deepEqual(result.tempoMap.slice(0,2),[{beat:0,bpm:84},{beat:12,bpm:96}]);
  assert.equal(result.parts[0].notes[2].beat,8.25);assert.equal(result.parts[0].notes[3].beat,12.25);
  assert.equal(mapping.sourceMeasureToEdited[3],null);assert.equal(mapping.sourceMeasureToEdited[4],3);
  assert.deepEqual(mapping.parts.g.sourceNoteToEdited[3],[]);assert.deepEqual(mapping.parts.g.sourceNoteToEdited[4],[3]);
  assert.equal(result.compositionEdits.deleted.measures[0].measure.key,'F');
  assert.deepEqual(result.compositionEdits.deleted.parts.find(row=>row.partId==='g').notes[0].event,score.parts[0].notes[3]);
  assert.equal(mapping.mapBeat(13),null);assert.equal(mapping.mapBeat(13,{deleted:'nearest'}),12);
});

test('editing existing bound harmony and durations retains note payloads and every other part',()=>{
  const score=fixture(4);score.tempoMap=score.tempoMap.filter(mark=>mark.beat<16);
  let model=builderFromScore(score,'g',{first:1,last:1});
  model=updateBuilderChord(model,0,0,{symbol:'F#m7b5',duration:[3,2]});
  model=updateBuilderChord(model,0,1,{duration:[5,2]});
  const {score:result}=applyCompositionEdit(score,'g',model);
  assert.deepEqual(result.parts[0].chords.slice(2,4).map(item=>[item.beat,item.symbol,item.duration]),[[4,'F#m7b5',1.5],[5.5,'Am',2.5]]);
  assert.equal(result.parts[0].chords[2].printed,'keep-a');
  assert.deepEqual(result.parts[0].notes,score.parts[0].notes);
  assert.deepEqual(result.parts[1].notes,score.parts[1].notes);assert.deepEqual(result.parts[1].chords,score.parts[1].chords);
});

test('custom meters scale exact thirds losslessly and selected keep never drops authored symbols',()=>{
  const initial=createChordBuilder({cells:['C Dm G7','Am']});
  const model=changeMeter(initial,'5/8',{strategy:'scale',barIndices:[0]});
  assert.deepEqual(model.bars[0].chords.map(item=>item.duration),[[5,6],[5,6],[5,6]]);
  assert.deepEqual(model.bars[0].chords.map(item=>item.symbol),['C','Dm','G7']);
  assert.deepEqual(model.bars[1].meter,[4,4]);assert.equal(validateChordBuilder(model).valid,true);
  const reverted=changeMeter(model,'4/4',{strategy:'scale',barIndices:[0]});
  assert.deepEqual(reverted.bars[0].chords.map(item=>item.duration),[[4,3],[4,3],[4,3]]);
  const kept=changeMeter(initial,[5,8],{strategy:'keep',barIndices:[0]});
  assert.deepEqual(kept.bars[0].chords,initial.bars[0].chords);assert.equal(validateChordBuilder(kept).errors.some(error=>error.code==='overflow'),true);
});

test('quarter redivision fills 5/8 with 1 + 1 + 1/2 while retaining harmonic identities',()=>{
  const initial=createChordBuilder({cells:['C','Dm G7']});
  const model=changeMeter(initial,[5,8],{strategy:'repartition',duration:'quarter',barIndices:[0]});
  assert.deepEqual(model.bars[0].chords.map(item=>item.duration),[[1,1],[1,1],[1,2]]);
  assert.deepEqual(model.bars[0].chords.map(item=>item.symbol),['C','C','C']);
  assert.equal(model.bars[0].chords[0].id,initial.bars[0].chords[0].id);assert.equal(new Set(model.bars[0].chords.map(item=>item.id)).size,3);
  assert.deepEqual(model.bars[1],initial.bars[1]);assert.equal(validateChordBuilder(model).valid,true);
  const split=repartitionBuilderBars(initial,[2,3],{barIndices:[1]});
  assert.deepEqual(split.bars[1].chords.map(item=>item.symbol),['Dm','Dm','Dm','G7','G7','G7']);
  assert.deepEqual(split.bars[1].chords.map(item=>item.duration),Array(6).fill([2,3]));
});

test('bound 5/8 redivision scales actual notes and splits a long duration into tied quarters',()=>{
  const score=fixture(2);score.tempoMap=[{beat:0,bpm:84}];score.parts[0].notes=[{beat:0,duration:4,midi:64,string:1,fret:0,technique:'let-ring'}];
  score.parts[0].chords=[{beat:0,symbol:'C',duration:4},{beat:4,symbol:'G7',duration:4}];
  const model=changeMeter(builderFromScore(score,'g'),[5,8],{strategy:'repartition',duration:'quarter',barIndices:[0]});
  const {score:result,mapping}=applyCompositionEdit(score,'g',model),notes=result.parts[0].notes;
  assert.deepEqual(notes.map(note=>[note.beat,note.duration]),[[0,1],[1,1],[2,.5]]);
  assert.deepEqual(notes.map(note=>[note.tieEnd??false,note.tieStart??false]),[[false,true],[true,true],[true,false]]);
  assert.equal(notes[0].technique,'let-ring');assert.equal(notes[1].technique,undefined);
  assert.deepEqual(mapping.parts.g.sourceNoteToEdited[0],[0,1,2]);
  assert.deepEqual(result.parts[0].chords.map(chord=>[chord.beat,chord.duration,chord.symbol]),[[0,2.5,'C'],[2.5,4,'G7']]);
  assert.equal(result.parts[1].notes[1].beat,3);
});

test('unknown untouched source harmonies and simultaneous authored symbols survive a different chord edit',()=>{
  const score=fixture(2);score.tempoMap=[];score.parts[0].chords.unshift({beat:0,symbol:'LegacyCustom??',payload:'must-survive'});
  let model=builderFromScore(score,'g');model=updateBuilderChord(model,1,0,{symbol:'D7'});
  const {score:result}=applyCompositionEdit(score,'g',model);
  assert.equal(result.parts[0].chords.find(item=>item.payload==='must-survive').symbol,'LegacyCustom??');
});

test('remapping settings covers zero/one-based measures, onsets, note/chord ids and archived deleted rows',()=>{
  const score=fixture(4);score.tempoMap=[];
  const model=removeBuilderBar(builderFromScore(score,'g'),1),{mapping}=applyCompositionEdit(score,'g',model);
  const state={settings:{lineBreaks:[1,2,3],annotations:[{measure:1,text:'removed'},{measure:2,text:'kept'}],
    chordRootOverrides:[{beat:8,root:'F'}],noteOverrides:[{id:'source:2',shift:1},{id:'source:1',shift:2}],chordSymbolOverrides:[{id:'chord:4',symbol:'D7'}]},
    selection:{kind:'measure',first:2,last:3},practice:{firstMeasure:2,lastMeasure:4,tempoEdits:[{measure:2,bpm:90},{measure:3,bpm:100}]}};
  const {state:result,unmapped}=remapArrangementState(state,mapping);
  assert.deepEqual(result.settings.lineBreaks,[1,2]);assert.deepEqual(result.settings.annotations,[{measure:1,text:'kept'}]);
  assert.deepEqual(result.settings.chordRootOverrides,[{beat:4,root:'F'}]);assert.deepEqual(result.settings.noteOverrides,[{id:'source:1',shift:1}]);
  assert.deepEqual(result.settings.chordSymbolOverrides,[{id:'chord:2',symbol:'D7'}]);
  assert.deepEqual(result.selection,{kind:'measure',first:1,last:2});assert.equal(result.practice.firstMeasure,2);assert.equal(result.practice.lastMeasure,3);
  assert.deepEqual(result.practice.tempoEdits,[{measure:2,bpm:100}]);assert.equal(unmapped.length,3);assert.equal(state.selection.first,2);
});

test('stale source guards and invalid keep changes fail explicitly without mutating the source',()=>{
  const score=fixture(),model=builderFromScore(score,'g');
  assert.throws(()=>applyCompositionEdit({...score,title:'changed'},'g',model),/inmiddels gewijzigde bron/);
  assert.throws(()=>applyCompositionEdit(score,'g',changeMeter(model,'5/8',{strategy:'keep',barIndices:[0]})),/kwarttellen/);
  assert.equal(score.measures[0].length,4);
});

test('successive edits compose PDF mappings and accumulate removed events without a growing history chain',()=>{
  const score=fixture(4);score.tempoMap=[];
  const inserted=applyCompositionEdit(score,'g',insertBuilderBar(builderFromScore(score,'g'),1,{chords:[{symbol:'D7',duration:4}]})).score;
  const removed=applyCompositionEdit(inserted,'g',removeBuilderBar(builderFromScore(inserted,'g'),2)).score;
  assert.deepEqual(removed.compositionEdits.sourceMeasureToEdited,[0,null,2,3]);
  assert.deepEqual(removed.compositionEdits.editedMeasureToSource,[0,null,2,3]);
  assert.equal(removed.compositionEdits.previous,undefined);
  assert.equal(removed.measures[1].sourceMeasureIndex,null);assert.equal(removed.measures[1].compositionInserted,true);
  assert.deepEqual(removed.compositionEdits.sourceIdentity.origin,score.origin);
  const again=applyCompositionEdit(removed,'g',removeBuilderBar(builderFromScore(removed,'g'),2)).score;
  assert.equal(again.compositionEdits.deleted.measures.length,2);
  assert.equal(again.compositionEdits.deleted.parts.find(row=>row.partId==='g').notes.length,2);
  assert.equal(again.compositionEdits.sourceMeasureToEdited[2],null);
  assert.doesNotThrow(()=>validateCompositionEdits(again.compositionEdits));
});

test('linear source route, repeat tie targets, settings, practice, and PDF hash survive edited project roundtrip',()=>{
  const score=fixture(4);score.tempoMap=[{beat:0,bpm:84}];score.performanceOrder=[1,2,1,3,4];score.parts[0].notes[3].repeatTieTo=3;
  const model=insertBuilderBar(builderFromScore(score,'g'),2,{chords:[{symbol:'Dm',duration:4}]}),{score:result,mapping}=applyCompositionEdit(score,'g',model);
  assert.deepEqual(result.performanceOrder,[1,2,1,3,4,5]);
  assert.equal(result.parts[0].notes[3].repeatTieTo,4);
  const {state}=remapArrangementState({settings:{noteOverrides:[{id:'accompaniment:8:0',shift:1}],expressionOverrides:[{id:'source:3',expression:{dynamic:'p'}},{id:'walkdown:8.5:1',expression:{articulations:['staccato']}}]},practice:{firstMeasure:3,lastMeasure:4}},mapping);
  assert.deepEqual(state.settings.noteOverrides,[{id:'accompaniment:12:0',shift:1}]);
  assert.equal(state.settings.expressionOverrides[1].id,'walkdown:12.5:1');
  const restored=parseProject(projectBytes(result,'g',state.settings,state.practice));
  assert.deepEqual(restored.score,result);assert.deepEqual(restored.settings,state.settings);assert.deepEqual(restored.practice,state.practice);
  assert.deepEqual(restored.score.origin,score.origin);assert.deepEqual(restored.score.recognition,score.recognition);
});

test('a sustained note across changed and unchanged bars maps each source segment once and keeps ties',()=>{
  const score=fixture(3);score.tempoMap=[];score.parts[0].notes=[{beat:0,duration:6,midi:64,voice:'1',technique:'let-ring'},{beat:9,duration:.5,midi:67}];
  const {score:result}=applyCompositionEdit(score,'g',changeMeter(builderFromScore(score,'g'),[5,8],{strategy:'scale',barIndices:[0]}));
  assert.deepEqual(result.parts[0].notes.map(note=>[note.beat,note.duration]),[[0,2.5],[2.5,2],[7.5,.5]]);
  assert.equal(result.parts[0].notes[0].tieStart,true);assert.equal(result.parts[0].notes[1].tieEnd,true);
  const unchanged=fixture(3);unchanged.tempoMap=[];unchanged.parts[0].notes=[{beat:0,duration:6,midi:64,technique:'let-ring'}];
  const edit=updateBuilderChord(builderFromScore(unchanged,'g',{first:2,last:2}),0,0,{symbol:'F'});
  assert.deepEqual(applyCompositionEdit(unchanged,'g',edit).score.parts[0].notes,unchanged.parts[0].notes);
});

test('provenance validation rejects inconsistent maps, dangerous fractions and unbounded history',()=>{
  const score=fixture(2);score.tempoMap=[];
  const result=applyCompositionEdit(score,'g',insertBuilderBar(builderFromScore(score,'g'),1,{chords:[{symbol:'D7',duration:4}]})).score;
  const invalid=structuredClone(result.compositionEdits);invalid.sourceMeasureToEdited[0]=2;
  assert.throws(()=>validateCompositionEdits(invalid),/bronkoppelingen/);
  const badFraction=structuredClone(result.compositionEdits);badFraction.intervals[0].editedStartFraction=[0,0];
  assert.throws(()=>validateCompositionEdits(badFraction),/bronkoppelingen/);
  const deep=structuredClone(result.compositionEdits);let tail=deep;
  for(let i=0;i<34;i++){tail.previous=structuredClone(result.compositionEdits);tail=tail.previous;}
  assert.throws(()=>validateCompositionEdits(deep),/bronkoppelingen/);
});

test('deleting the complete selected excerpt removes real source measures while retaining the surrounding score',()=>{
  const score=fixture(4);score.tempoMap=[];
  const model=removeBuilderBar(builderFromScore(score,'g',{first:1,last:1}),0);
  const {score:result,mapping}=applyCompositionEdit(score,'g',model);
  assert.equal(result.measures.length,3);assert.deepEqual(mapping.sourceMeasureToEdited,[0,null,1,2]);
  assert.equal(result.parts[0].notes[0].custom,0);assert.equal(result.parts[0].notes[1].custom,2);
  const firstRemoved=applyCompositionEdit(score,'g',removeBuilderBar(builderFromScore(score,'g',{first:0,last:0}),0));
  assert.equal(firstRemoved.score.measures.length,3);assert.equal(firstRemoved.score.parts[0].notes[0].custom,1);
});

test('part initial key/capo edits and unrelated unpitched events remain coherent in the edited timeline',()=>{
  const score=fixture(3);score.tempoMap=[];score.parts[0].key='C';score.parts[0].unpitchedNotes=[{beat:4.5,duration:.5,midi:42,kind:'percussion',custom:'keep'}];
  const model=insertBuilderBar(updateBuilderMetadata(builderFromScore(score,'g'),{key:'Dm',capo:4}),1,{chords:[{symbol:'A7',duration:4}]});
  const result=applyCompositionEdit(score,'g',model).score;
  assert.equal(result.parts[0].key,'D');assert.equal(result.parts[0].mode,'minor');assert.equal(result.parts[0].capo,4);
  assert.deepEqual(result.parts[0].unpitchedNotes,[{beat:8.5,duration:.5,midi:42,kind:'percussion',custom:'keep'}]);
});

test('physical expression durations follow meter scaling, fragments, and generated override remapping',()=>{
  const score=fixture(2);score.tempoMap=[];
  score.parts[0].notes=[{beat:0,duration:1,midi:64,expression:{duration:1,dynamic:'p'}}];
  const model=changeMeter(builderFromScore(score,'g'),[3,4],{strategy:'scale',barIndices:[0]}),{score:result,mapping}=applyCompositionEdit(score,'g',model);
  assert.equal(result.parts[0].notes[0].duration,.75);assert.equal(result.parts[0].notes[0].expression.duration,.75);
  assert.equal(applyNoteExpression(result,'g',['source:0'],{dynamic:'f'}).parts[0].notes[0].duration,.75);
  const state={settings:{expressionOverrides:[{id:'accompaniment:0:0',expression:{duration:1,dynamic:'f'}},{id:'source:0',expression:{duration:1}}]}};
  const remapped=remapArrangementState(state,mapping).state;
  assert.equal(remapped.settings.expressionOverrides[0].expression.duration,.75);assert.equal(remapped.settings.expressionOverrides[1].expression.duration,.75);
  score.parts[0].notes=[{beat:0,duration:4,midi:64,expression:{duration:4}}];
  const split=applyCompositionEdit(score,'g',changeMeter(builderFromScore(score,'g'),[5,8],{strategy:'repartition',duration:'quarter',barIndices:[0]})).score;
  assert.deepEqual(split.parts[0].notes.map(note=>note.expression.duration),[1,1,.5]);
});

test('deleting the middle of a source ramp preserves both clipped curves and their instantaneous jump exactly',()=>{
  const score=fixture(4);score.tempo=120;score.performanceOrder=[1,2,3,4];score.tempoMap=[{beat:0,bpm:120},{beat:12,bpm:60,transition:'linear'}];
  const original=scoreTempoPoints(score),model=removeBuilderBar(builderFromScore(score,'g'),1),{score:result}=applyCompositionEdit(score,'g',model),points=scoreTempoPoints(result);
  const cut=result.tempoMap.find(point=>point.beat===4);
  assert.deepEqual(cut,{beat:4,bpm:80,beforeBpm:100,transition:'linear'});
  for(const beat of [0,1,2,3.999])assert.ok(Math.abs(tempoAt(points,beat)-tempoAt(original,beat))<1e-10);
  for(const beat of [4,5,7.999,8,11])assert.ok(Math.abs(tempoAt(points,beat)-tempoAt(original,beat+4))<1e-10);
  const expected=tempoSeconds(original,0,4)+tempoSeconds(original,8,16);
  assert.ok(Math.abs(tempoSeconds(points,0,12)-expected)<1e-10);
  assert.ok(Math.abs(planPractice(result,{lastMeasure:3}).duration-expected)<1e-10);
  assert.equal(builderFromScore(score,'g').bars[2].tempo,80);
});

test('scaling selected measures maps source ramp coordinates and preserves existing beforeBpm discontinuities',()=>{
  const score=fixture(3);score.tempo=120;score.tempoMap=[{beat:0,bpm:120},{beat:4,bpm:80,beforeBpm:100,transition:'linear'},{beat:8,bpm:60,transition:'linear'}];
  const {score:result}=applyCompositionEdit(score,'g',changeMeter(builderFromScore(score,'g'),[5,8],{strategy:'scale',barIndices:[0]}));
  const points=scoreTempoPoints(result);
  assert.equal(tempoAt(points,1.25),110);assert.equal(tempoAt(points,2.5),80);assert.equal(tempoAt(points,4.5),70);
  assert.deepEqual(result.tempoMap.find(point=>point.beat===2.5),{beat:2.5,bpm:80,beforeBpm:100,transition:'linear'});
  assert.equal(parseProject(projectBytes(result,'g',{})).score.tempoMap[1].beforeBpm,100);
});

test('bound text no-op and one chord edit preserve note/source identities without printing internal JSON',()=>{
  const score=fixture(4);score.tempoMap=[];score.parts[0].chords[0].symbol='LegacyCustom??';
  const model=builderFromScore(score,'g'),text=compositionToText(model);
  assert.equal(text.includes('sourceNoteIndex'),false);assert.equal(text.includes('sourceMeasureIndex'),false);assert.equal(text.includes('"notes"'),false);
  const roundtrip=mergeCompositionText(model,text);
  assert.deepEqual(roundtrip.bars,model.bars);assert.deepEqual(roundtrip.compositionBinding,model.compositionBinding);
  assert.deepEqual(applyCompositionEdit(score,'g',roundtrip).score,score);
  const edited=mergeCompositionText(model,text.replace('G7@2','D7@2')),result=applyCompositionEdit(score,'g',edited).score;
  assert.deepEqual(result.parts[0].notes,score.parts[0].notes);assert.deepEqual(result.parts[1].notes,score.parts[1].notes);
  assert.equal(edited.bars[1].chords[0].sourceChordIndex,2);assert.equal(result.parts[0].chords[2].symbol,'D7');
  assert.equal(result.parts[0].chords[0].symbol,'LegacyCustom??');
});

test('bound text duration/meter edits map actual notes and preserve their original binding',()=>{
  const score=fixture(2);score.tempoMap=[];
  const model=builderFromScore(score,'g',{first:0,last:0}),text=compositionToText(model);
  const edited=mergeCompositionText(model,text.replace('{time: 4/4}','{time: 5/8}').replace('C@2 Am@2','C@1 Am@3/2'));
  const result=applyCompositionEdit(score,'g',edited).score;
  assert.equal(edited.bars[0].sourceMeasureIndex,0);assert.equal(edited.bars[0].notes[0].sourceNoteIndex,0);
  assert.equal(result.measures[0].length,2.5);assert.equal(result.parts[0].notes[0].beat,.15625);assert.equal(result.parts[0].notes[0].duration,.9375);
  assert.equal(result.parts[0].notes[1].beat,2.75);
});

test('bound text uniquely inserts/deletes measures and rejects ambiguous source-note remapping',()=>{
  const score=fixture(3);score.tempoMap=[];score.parts[0].chords=score.measures.map((bar,index)=>({beat:bar.start,symbol:['C','Dm','G7'][index],duration:4}));
  const model=builderFromScore(score,'g'),text=compositionToText(model);
  const inserted=mergeCompositionText(model,text.replace('| Dm@4 |','| F@4 |\n| Dm@4 |'));
  assert.deepEqual(inserted.bars.map(bar=>bar.sourceMeasureIndex??null),[0,null,1,2]);
  assert.deepEqual(inserted.bars[2].notes,model.bars[1].notes);
  assert.equal(applyCompositionEdit(score,'g',inserted).score.parts[0].notes[1].beat,8.25);
  const deleted=mergeCompositionText(model,text.replace('| Dm@4 |\n',''));
  assert.deepEqual(deleted.bars.map(bar=>bar.sourceMeasureIndex),[0,2]);
  assert.deepEqual(applyCompositionEdit(score,'g',deleted).mapping.sourceMeasureToEdited,[0,null,1]);
  const repeated=fixture(3);repeated.tempoMap=[];for(const bar of repeated.measures){delete bar.repeatStart;delete bar.repeatEnd;delete bar.key;delete bar.sectionName;}
  repeated.parts[0].chords=repeated.measures.map(bar=>({beat:bar.start,symbol:'C',duration:4}));
  const repeatModel=builderFromScore(repeated,'g'),repeatText=compositionToText(repeatModel);
  assert.throws(()=>mergeCompositionText(repeatModel,repeatText.replace('| C@4 |\n','')),/niet duidelijk welke bronmaat/);
});
