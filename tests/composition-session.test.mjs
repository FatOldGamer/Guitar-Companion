import test from 'node:test';
import assert from 'node:assert/strict';
import {arrangeScore,createArrangementOptions,GUITAR_TUNINGS} from '../src/arrangement.mjs';
import {applyArrangedCompositionOperation as edit,duplicateArrangedCompositionMeasures as duplicate} from '../src/composition-session.mjs';
import {parseProject,projectBytes,verifyScore} from '../src/project.mjs';
import {scoreProvenance} from '../src/notation.mjs';
import {scoreToXml,scoreToMidi} from '../src/export.mjs';
import {parseMusicXml} from '../src/sources.mjs';
import {scoreTempoPoints,tempoAt} from '../src/tempo-model.mjs';
import * as midiPackage from '@tonejs/midi';
import {compositionToolAvailability} from '../src/composition-tools.mjs';
const Midi=midiPackage.Midi??midiPackage.default?.Midi;
const fixture=()=>({title:'Nieuwe compositiesessie',key:'C',mode:'major',tempo:120,tempoMap:[{beat:0,bpm:120}],origin:{filename:'origineel.pdf',format:'PDF',sourceSha256:'a'.repeat(64)},recognition:{sourceVerified:true,engine:'fixture',sourceSha256:'a'.repeat(64)},
  measures:[0,4,8].map((start,index)=>({start,length:4,numerator:4,denominator:4,label:String(index+1),sourcePage:1})),parts:[
    {id:'g',name:'Gitaar 1',instrument:'guitar',tuning:[...GUITAR_TUNINGS.standard],notes:[64,67,69].map((midi,index)=>({beat:index*4,duration:1,midi,voice:'1',payload:{sourceIndex:index}})),chords:['C','G7','Am'].map((symbol,index)=>({beat:index*4,duration:4,symbol,printed:'keep'}))},
    {id:'b',name:'Gitaar 2',instrument:'guitar',tuning:[...GUITAR_TUNINGS.standard],notes:[{beat:0,duration:2,midi:52,payload:'g2a'},{beat:8,duration:2,midi:55,payload:'g2b'}],chords:[]}]});
const workspace=(score,patch={},partId='g')=>{const settings=createArrangementOptions(score,partId,{mode:'original',...patch});return {score,partId,settings,arranged:arrangeScore(score,partId,settings)};};
const music=notes=>notes.map(note=>({beat:note.beat,duration:note.duration,midi:note.midi,...(note.expression?{expression:note.expression}:{})}));
const ids=arranged=>arranged.part.notes.map(note=>note.editId);
const parseSaved=(result,practice={})=>parseProject(projectBytes(result.score,result.partId,result.settings,practice));

test('clearing a shared measure retains only the active part’s local notation and tempo edits',()=>{
  const score=fixture();
  const options={targetKey:'D',tempo:96,tempoOverrides:[{measure:2,bpm:80}],measureOverrides:[{measure:1,text:'Break'}]};
  const state=workspace(score,options);
  const result=edit(score,'g',state.arranged,state.settings,{measureIndices:[1]},{type:'clear-measures'});
  const edited=workspace(result.score,result.settings);
  assert.equal(edited.arranged.part.notes.some(note=>note.beat>=4&&note.beat<8),false);
  assert.equal(edited.arranged.part.chords.some(chord=>chord.beat>=4&&chord.beat<8),false);
  assert.equal(edited.arranged.score.measures[1].text,'Break');
  assert.equal(edited.arranged.score.key,'D');
  assert.deepEqual(edited.arranged.score.tempoMap,state.arranged.score.tempoMap);
  assert.deepEqual(result.score.parts[1],score.parts[1]);
  assert.deepEqual(result.score.measures,score.measures);
  assert.deepEqual(result.score.tempoMap,score.tempoMap);
  assert.deepEqual(parseSaved(result).score,result.score);
});

test('root session materializes exactly the played source/generated notes once and never mutates the source',async()=>{
  const score=fixture(),before=structuredClone(score),state=workspace(score,{mode:'combined',targetKey:'D',tuning:'drop-d',capo:2,
    noteOverrides:[{id:'source:0',shift:1},{id:'accompaniment:4:0',shift:1}],expressionOverrides:[{id:'source:0',expression:{duration:.5,dynamic:'p'}},{id:'accompaniment:4:0',expression:{duration:.5,dynamic:'f'}}]});
  const selected=state.arranged.part.notes.find(note=>note.editId==='source:0'),generated=state.arranged.part.notes.find(note=>note.editId==='accompaniment:4:0');assert.ok(selected&&generated);
  const result=edit(score,'g',state.arranged,state.settings,{noteIds:['source:0']},{type:'transpose',semitones:1}),rearranged=arrangeScore(result.score,'g',result.settings);
  assert.deepEqual(score,before);assert.equal(result.score.parts[0].notes.length,state.arranged.part.notes.length);assert.equal(result.settings.mode,'original');
  assert.equal(rearranged.part.notes[result.noteIndices[0]].midi,selected.midi+1);assert.equal(rearranged.part.notes[result.noteIndices[0]].duration,.5);assert.equal(rearranged.part.notes[result.noteIndices[0]].expression.dynamic,'p');
  assert.ok(rearranged.part.notes.some(note=>note.beat===generated.beat&&note.midi===generated.midi&&note.duration===.5&&note.expression.dynamic==='f'));
  assert.deepEqual(result.settings.noteOverrides,[]);assert.deepEqual(result.settings.expressionOverrides,[]);assert.deepEqual(result.settings.harmonyOverrides,[]);assert.deepEqual(result.settings.voicingOverrides,[]);
  assert.deepEqual(result.score.parts[1].notes,score.parts[1].notes);assert.deepEqual(result.score.parts[1].chords,score.parts[1].chords);assert.equal(result.score.parts[1].key,'C');
  assert.deepEqual(rearranged.part.tuning,GUITAR_TUNINGS['drop-d']);assert.equal(rearranged.part.capo,2);assert.equal(rearranged.score.key,'D');assert.deepEqual(rearranged.part.chords,state.arranged.part.chords);
  assert.deepEqual(music(rearranged.part.notes),music(result.score.parts[0].notes));assert.ok(result.score.parts[0].notes.every(note=>note.editId===undefined&&note.role===undefined&&note.chord===undefined));
  const reopened=await parseMusicXml(new TextDecoder().decode(scoreToXml(rearranged.score)));assert.equal(reopened.parts[0].notes.length,rearranged.part.notes.length);assert.ok(reopened.parts[0].notes.some(note=>note.beat===0&&note.midi===selected.midi+1&&note.duration===.5));
  const beforeMidi=new Midi(scoreToMidi(state.arranged.score)),afterMidi=new Midi(scoreToMidi(rearranged.score));assert.equal(afterMidi.tracks[0].notes.length,beforeMidi.tracks[0].notes.length);assert.ok(afterMidi.tracks[0].notes.some(note=>note.time===0&&note.midi===selected.midi+1));
});

test('local pitch/expression/measure/harmony/tempo edits become authored data and are not reapplied after save and reopening',()=>{
  const score=fixture(),state=workspace(score,{targetKey:'F',mode:'combined',tempo:96,measureOverrides:[{measure:1,text:'Collectief',repeatStart:true}],
    chordSymbolOverrides:[{id:'chord:0',symbol:'C7'}],tempoOverrides:[{measure:2,bpm:80,transition:'linear'}],expressionOverrides:[{id:'source:1',expression:{dynamic:'mf',text:'bronexpressie'}}]});
  const result=edit(score,'g',state.arranged,state.settings,{noteIds:['source:1']},{type:'stem',direction:'up'}),saved=parseSaved(result),actual=arrangeScore(saved.score,'g',saved.settings);
  assert.deepEqual(actual.score.tempoMap,state.arranged.score.tempoMap);assert.equal(actual.score.measures[1].text,'Collectief');assert.equal(actual.score.measures[1].repeatStart,true);
  assert.deepEqual(saved.settings.measureOverrides,[]);assert.deepEqual(saved.settings.chordSymbolOverrides,[]);assert.deepEqual(saved.settings.tempoOverrides,[]);assert.deepEqual(saved.settings.expressionOverrides,[]);
  const moved=actual.part.notes.find(note=>note.beat===4&&note.expression?.text==='bronexpressie');assert.ok(moved);assert.equal(moved.stem,'up');assert.equal(actual.part.notes.length,state.arranged.part.notes.length);
});

test('source and generated IDs are resolved on the actual arrangement before cloning, including generated note selection',()=>{
  const score=fixture(),state=workspace(score,{mode:'accompaniment',targetKey:'D',family:'shell'}),selected=state.arranged.part.notes.find(note=>note.editId?.startsWith('accompaniment:'));
  assert.ok(selected);assert.equal(Object.keys(selected).includes('editId'),false);
  const result=edit(score,'g',state.arranged,state.settings,{noteIds:[selected.editId]},{type:'transpose',semitones:1});
  const after=arrangeScore(result.score,'g',result.settings);assert.equal(after.part.notes[result.noteIndices[0]].midi,selected.midi+1);assert.equal(after.part.notes.length,state.arranged.part.notes.length);
});

test('sequential changes preserve the true original part once, keep edit provenance, and survive project parse',()=>{
  const score=fixture(),before=structuredClone(score),initial=workspace(score),first=edit(score,'g',initial.arranged,initial.settings,{noteIds:['source:0']},{type:'transpose',semitones:1});
  const arranged=arrangeScore(first.score,'g',first.settings),second=edit(first.score,'g',arranged,first.settings,{noteIds:[arranged.part.notes[0].editId]},{type:'dot'});
  assert.deepEqual(second.score.noteCompositionEdits.originalPart,before.parts[0]);assert.equal(second.score.noteCompositionEdits.operations.length,2);assert.equal(second.score.noteCompositionEdits.operations[0].partId,'g');assert.equal(second.score.noteCompositionEdits.operations[1].type,'dot');
  assert.deepEqual(second.score.origin,before.origin);assert.deepEqual(second.score.recognition,before.recognition);assert.equal(scoreProvenance(second.score,second.settings).edited,true);assert.match(scoreProvenance(second.score,second.settings).label,/bewerking controleren/);
  assert.deepEqual(parseSaved(second).score,second.score);assert.deepEqual(score,before);
});

test('switching between two parts retains both original archives over g→b→g and can save after every edit',()=>{
  const score=fixture(),before=structuredClone(score),a=workspace(score),first=edit(score,'g',a.arranged,a.settings,{noteIds:['source:0']},{type:'transpose',semitones:1});
  assert.doesNotThrow(()=>parseSaved(first));
  const b=workspace(first.score,{},'b'),second=edit(first.score,'b',b.arranged,b.settings,{noteIds:['source:0']},{type:'transpose',semitones:2});assert.doesNotThrow(()=>parseSaved(second));
  const originalSecond={...before.parts[1],key:before.key};
  assert.equal(second.score.noteCompositionEdits.partId,'b');assert.deepEqual(second.score.noteCompositionEdits.originalPart,originalSecond);assert.deepEqual(second.score.noteCompositionEdits.originalParts.find(part=>part.id==='g'),before.parts[0]);
  const aAgain=workspace(second.score,{},'g'),third=edit(second.score,'g',aAgain.arranged,aAgain.settings,{noteIds:['source:0']},{type:'transpose',semitones:1});const saved=parseSaved(third);
  assert.deepEqual(saved.score.noteCompositionEdits.originalPart,before.parts[0]);assert.deepEqual(saved.score.noteCompositionEdits.originalParts.find(part=>part.id==='b'),originalSecond);assert.equal(saved.score.noteCompositionEdits.operations.length,3);assert.deepEqual(saved.score.noteCompositionEdits.operations.map(row=>row.partId),['g','b','g']);
});

test('empty compositions remain editable projects and roundtrip XML with composed=true and no note fallback',async()=>{
  const score=fixture();score.parts=score.parts.slice(0,1);score.parts[0].chords=[];const state=workspace(score),result=edit(score,'g',state.arranged,state.settings,{noteIds:ids(state.arranged)},{type:'delete-notes'});
  assert.equal(result.score.parts[0].notes.length,0);assert.equal(result.score.parts[0].chords.length,0);assert.equal(result.score.parts[0].composed,true);assert.doesNotThrow(()=>verifyScore(result.score));
  const saved=parseSaved(result),actual=arrangeScore(saved.score,'g',saved.settings);assert.equal(actual.part.notes.length,0);assert.equal(actual.part.composed,true);
  const xml=new TextDecoder().decode(scoreToXml(actual.score));assert.doesNotMatch(xml,/<rest[\s/>]/);assert.match(xml,/<forward><duration>\d+<\/duration><\/forward>/);assert.match(xml,/guitarist-companion-composed-parts/);
  const parsed=await parseMusicXml(xml);assert.equal(parsed.parts[0].notes.length,0);assert.equal(parsed.parts[0].composed,true);assert.equal(parsed.parts[0].chords.length,0);
  assert.throws(()=>scoreToMidi(actual.score),/MIDI heeft klinkende noten nodig/,'An empty score never falls back to old source notes.');
});

test('duplicate session copies the played arrangement in all parts, remaps practice/layout and retains exact tempo curves',()=>{
  const score=fixture(),before=structuredClone(score),state=workspace(score,{mode:'combined',targetKey:'D',tempo:90,tempoOverrides:[{measure:3,bpm:120,transition:'linear'}],lineBreaks:[2],lineOverrides:[{startMeasure:2,count:1}],
    expressionOverrides:[{id:'source:0',expression:{duration:.5,dynamic:'p'}}],noteOverrides:[{id:'source:0',shift:1}]}),practice={firstMeasure:3,lastMeasure:3,loops:2,bpm:75,followTempo:false,countInBars:1,tempoPercent:80,tempoEdits:[{measure:3,bpm:80}]};
  const result=duplicate(score,'g',state.arranged,state.settings,practice,[0]),actual=arrangeScore(result.score,'g',result.settings);
  assert.deepEqual(score,before);assert.equal(result.score.measures.length,4);assert.deepEqual(result.measureIndices,[1]);assert.deepEqual(result.score.parts[1].notes.map(note=>note.beat),[0,4,12]);assert.equal(result.score.parts[1].notes[1].payload,'g2a');
  assert.equal(result.settings.mode,'original');assert.deepEqual(result.settings.lineBreaks,[3]);assert.deepEqual(result.settings.lineOverrides,[{startMeasure:3,count:1}]);assert.equal(result.practice.firstMeasure,4);assert.equal(result.practice.lastMeasure,4);assert.equal(result.practice.tempoEdits[0].measure,4);assert.equal(result.practice.tempoPercent,80);
  assert.deepEqual(actual.score.tempoMap,result.score.tempoMap);assert.equal(actual.part.notes.length,state.arranged.part.notes.length+state.arranged.part.notes.filter(note=>note.beat<4).length);
  const sourcePoint=state.arranged.part.notes.find(note=>note.editId==='source:0'),copy=actual.part.notes.find(note=>note.beat===4&&note.midi===sourcePoint.midi&&note.expression?.dynamic==='p');assert.ok(copy);assert.equal(copy.duration,.5);
  const originalCurve=scoreTempoPoints(state.arranged.score),newCurve=scoreTempoPoints(actual.score);for(const beat of[0,1,3.9])assert.ok(Math.abs(tempoAt(newCurve,4+beat)-tempoAt(originalCurve,beat))<1e-7);
  assert.deepEqual(parseSaved(result,result.practice).score,result.score);
});

test('failed edits stay atomic and a true no-op does not turn the source into a false derivative',()=>{
  const score=fixture(),before=structuredClone(score),state=workspace(score);
  assert.throws(()=>edit(score,'g',state.arranged,state.settings,{noteIds:['source:0']},{type:'shift',beats:-100}));assert.deepEqual(score,before);
  const result=edit(score,'g',state.arranged,state.settings,{noteIds:['source:0']},{type:'transpose',semitones:0});assert.equal(result.changed,false);assert.equal(result.score,score);assert.equal(result.settings,state.settings);assert.equal(result.score.noteCompositionEdits,undefined);
});

test('registry/domain eligibility agrees for guitar chord ties and dotted/tuplet beams',()=>{
  const measures=[{start:0,length:4,numerator:4,denominator:4}];
  const chords=[0,1].flatMap(beat=>[60,64,67].map(midi=>({beat,duration:1,midi,voice:'1',staff:1})));
  assert.equal(compositionToolAvailability('tie',{notes:chords,measures}).enabled,true);
  assert.equal(compositionToolAvailability('beam',{notes:[{beat:0,duration:.75,midi:60},{beat:.75,duration:.25,midi:62}],measures}).enabled,true);
  assert.equal(compositionToolAvailability('beam',{notes:[{beat:0,duration:1/3,midi:60,tuplet:{actual:3,normal:2}},{beat:1/3,duration:1/3,midi:62,tuplet:{actual:3,normal:2}}],measures}).enabled,true);
});

test('registry disables impossible beam and tuplet selections before attempting an edit',()=>{
  const measures=[{start:0,length:4,numerator:4,denominator:4},{start:4,length:4,numerator:4,denominator:4}];
  const gap=[{beat:0,duration:.5,midi:60},{beat:2,duration:.5,midi:62}];assert.equal(compositionToolAvailability('beam',{notes:gap,measures}).enabled,false);
  const mixedStaff=[{beat:0,duration:.5,midi:60,voice:'1',staff:1},{beat:.5,duration:.5,midi:62,voice:'1',staff:2}];assert.equal(compositionToolAvailability('beam',{notes:mixedStaff,measures}).enabled,false);
  const unequal=[{beat:0,duration:.5,midi:60},{beat:.5,duration:.25,midi:62},{beat:.75,duration:.25,midi:64}];assert.equal(compositionToolAvailability('triplet',{notes:unequal,measures}).enabled,false);
});

test('grace pitch follows global transposition and subsequent authored pitch edits exactly once',()=>{
  const score=fixture();score.parts[0].notes[0].expression={grace:{midi:66,placement:'before',slash:true}};
  const before=structuredClone(score),state=workspace(score,{targetKey:'D'}),main=state.arranged.part.notes.find(note=>note.editId==='source:0');assert.equal(main.midi,66);assert.equal(main.expression.grace.midi,68);
  const result=edit(score,'g',state.arranged,state.settings,{noteIds:['source:0']},{type:'transpose',semitones:2}),saved=parseSaved(result),actual=arrangeScore(saved.score,'g',saved.settings),changed=actual.part.notes[result.noteIndices[0]];
  assert.equal(changed.midi,68);assert.equal(changed.expression.grace.midi,70);assert.deepEqual(saved.score.noteCompositionEdits.originalPart,before.parts[0]);assert.deepEqual(score,before);
});
