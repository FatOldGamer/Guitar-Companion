import test from 'node:test';
import assert from 'node:assert/strict';
import {createNoteEntryController,planNoteEntry,normalizeNoteEntryCursor,defaultNoteEntryPitch,stepNoteEntryPitch,entryCursorMatches} from '../src/note-entry.mjs';
import {applyArrangedCompositionOperation} from '../src/composition-session.mjs';
import {applyCompositionOperation} from '../src/composition-operations.mjs';
import {arrangeScore,createArrangementOptions} from '../src/arrangement.mjs';
import {parseProject,projectBytes} from '../src/project.mjs';
import {scoreToMidi} from '../src/export.mjs';

const fixture=()=>({title:'Directe noteninvoer',key:'C',tempo:90,measures:[0,4].map(start=>({start,length:4,numerator:4,denominator:4})),parts:[
  {id:'g',name:'Gitaar',instrument:'guitar',tuning:[40,45,50,55,59,64],notes:[],chords:[],composed:true},
  {id:'other',name:'Andere partij',instrument:'guitar',notes:[{beat:0,duration:4,midi:48,payload:'ongewijzigd'}],chords:[]}]});
function session(score=fixture(),patch={}){
  let source=score,settings=createArrangementOptions(source,'g',{mode:'original',...patch}),arranged=arrangeScore(source,'g',settings);const edits=[],errors=[],cursors=[],messages=[];let time=1000;
  const getContext=()=>({part:arranged.part,score:arranged.score,settings});
  const controller=createNoteEntryController({getContext,now:()=>time,onCursor:(cursor,{message}={})=>{cursors.push(cursor);if(message)messages.push(message);},onError:e=>errors.push(e),apply:request=>{
    const result=applyArrangedCompositionOperation(source,'g',arranged,settings,request.selection,request.operation);edits.push(request);
    if(result.changed){source=result.score;settings=result.settings;arranged=arrangeScore(source,'g',settings);}return result;
  }});
  const key=async name=>{let consumed=false;assert.equal(controller.handleKey({key:name,target:{closest:()=>null},preventDefault(){consumed=true;}}),true);assert.ok(consumed);await controller.idle();time+=100;};
  return {controller,key,edits,errors,cursors,messages,getContext,get source(){return source;},get settings(){return settings;},setTime:value=>{time=value;}};
}

test('letter steps follow spelled diatonic positions across E/F, B/C and active key signatures',()=>{
  assert.deepEqual(stepNoteEntryPitch({midi:64,spelling:{step:'E',alter:0,octave:4}},1,{key:'C'}),{midi:65,spelling:{step:'F',alter:0,octave:4}});
  assert.deepEqual(stepNoteEntryPitch({midi:71,spelling:{step:'B',alter:0,octave:4}},1,{key:'C'}),{midi:72,spelling:{step:'C',alter:0,octave:5}});
  assert.deepEqual(stepNoteEntryPitch({midi:66,spelling:{step:'F',alter:1,octave:4}},1,{key:'G'}),{midi:67,spelling:{step:'G',alter:0,octave:4}});
  assert.deepEqual(stepNoteEntryPitch({midi:71},1,{key:'D'}),{midi:73,spelling:{step:'C',alter:1,octave:5}});
  const score=fixture();score.parts[0].notes=[{beat:0,duration:.5,midi:64,voice:'2',expression:{dynamic:'p'}}];const s=session(score),note=s.getContext().part.notes[0];
  const plan=planNoteEntry(s.getContext(),{kind:'staff',beat:0,noteId:note.editId},'ArrowUp');assert.deepEqual(plan.operation,{type:'diatonic',steps:1});assert.deepEqual(plan.selection.noteIds,[note.editId]);
});

test('an empty staff supports insertion, pitch cursor movement, navigation, deletion and project reopening without touching another part',async()=>{
  const score=fixture(),before=structuredClone(score),s=session(score);s.controller.select({kind:'staff',beat:0,duration:4,voice:'1',staff:1});
  assert.equal(s.controller.cursor.midi,59,'a guitar B4 on paper is sounding B3');
  await s.key('1');await s.key('ArrowRight');await s.key('ArrowUp');await s.key('1');
  assert.deepEqual(s.source.parts[0].notes.map(n=>[n.beat,n.duration,n.midi]),[[0,1,59],[1,1,60]]);
  assert.equal(s.controller.handleKey({key:'0',target:{closest:()=>null},preventDefault(){throw Error('0 is not a staff shortcut');}}),false);
  assert.equal(s.source.parts[0].notes.length,2);
  await s.key('Delete');assert.deepEqual(s.source.parts[0].notes.map(n=>[n.beat,n.duration,n.midi]),[[0,1,59]]);
  assert.deepEqual(s.source.parts[1],before.parts[1].key===undefined?{...before.parts[1],key:'C'}:before.parts[1]);assert.deepEqual(score,before);
  assert.equal(s.errors.length,0);assert.deepEqual(s.source.measures,score.measures);assert.equal(s.source.noteCompositionEdits.operations.length,3);
  assert.deepEqual(parseProject(projectBytes(s.source,'g',s.settings,{})).score,s.source);
});

test('TAB digits preserve rhythm and expression, combine into a fret, and zero remains an open string',async()=>{
  const score=fixture();score.parts[0].notes=[{beat:0,duration:2,midi:60,string:2,fret:1,voice:'2',expression:{dynamic:'mp'}},{beat:4,duration:1,midi:67,string:1,fret:3,voice:'1'}];
  const s=session(score),note=s.getContext().part.notes[0];s.controller.select({kind:'tab',beat:0,duration:2,string:2,noteId:note.editId});
  await s.key('1');await s.key('2');assert.equal(s.source.parts[0].notes[0].fret,12);assert.equal(s.source.parts[0].notes[0].midi,71);assert.equal(s.source.parts[0].notes[0].duration,2);assert.equal(s.source.parts[0].notes[0].voice,'2');assert.equal(s.source.parts[0].notes[0].expression.dynamic,'mp');
  assert.equal(s.edits[0].group,s.edits[1].group);
  s.setTime(3000);await s.key('0');assert.equal(s.source.parts[0].notes[0].fret,0);assert.equal(s.source.parts[0].notes[0].midi,59);assert.equal(s.source.parts[0].notes.length,2);
  assert.equal(s.source.parts[0].notes[1].midi,67);assert.equal(s.errors.length,0);
});

test('Delete reports the new rest, leaves its timing intact and never deletes a different chord tone',async()=>{
  const score=fixture();score.parts[0].notes=[{beat:0,duration:.5,midi:53},{beat:0,duration:.5,midi:57},{beat:1,duration:1,midi:64}];
  const s=session(score);
  for(const midi of [57,53]){
    const note=s.getContext().part.notes.find(n=>n.beat===0&&n.midi===midi);
    s.controller.select({kind:'staff',beat:0,duration:.5,noteId:note.editId});
    await s.key('Delete');
    assert.equal(s.messages.at(-1),'Noot verwijderd.');
    assert.ok(!s.source.parts[0].notes.some(n=>n.beat===0&&n.midi===midi));
  }
  const afterRemoval=s.source;
  await s.key('Delete');
  assert.equal(s.messages.at(-1),'Hier staat een rust. Selecteer een noot om die te verwijderen.');
  assert.equal(s.edits.length,2);
  assert.equal(s.source,afterRemoval);
  assert.deepEqual(s.source.parts[0].notes.map(({beat,duration,midi})=>[beat,duration,midi]),[[1,1,64]]);
  assert.deepEqual(s.source.measures,score.measures);
});

test('TAB insertion uses the selected string, capo once and rejects an overflowing two-digit fret atomically',async()=>{
  const score=fixture();score.parts[0].capo=2;const s=session(score,{capo:2});s.controller.select({kind:'tab',beat:0,duration:4,string:4});
  await s.key('0');assert.equal(s.source.parts[0].notes[0].midi,52);assert.equal(s.source.parts[0].notes[0].string,4);assert.equal(s.source.parts[0].notes[0].fret,0);
  s.setTime(3000);await s.key('2');const before=structuredClone(s.source);await s.key('4');assert.equal(s.errors.length,1);assert.match(s.errors[0].message,/24.*22/);assert.deepEqual(s.source,before);
  await s.key('ArrowUp');assert.equal(s.controller.cursor.string,3);await s.key('ArrowDown');assert.equal(s.controller.cursor.string,4);
  assert.equal(s.source.parts[0].notes.length,1);await s.key('Delete');assert.equal(s.source.parts[0].notes.length,0);
});

test('direct pitch properties preserve selected duration and exact spelling and fail on inconsistent string or written pitch',()=>{
  const score=fixture();score.parts[0].notes=[{midi:60,beat:0,duration:1,voice:'2',expression:{dynamic:'f'}},{midi:65,beat:1,duration:1,voice:'1'}];const before=structuredClone(score);
  const result=applyCompositionOperation(score,'g',{noteIndices:[0]},{type:'set-note-pitch',midi:61,string:3,fret:6,spelling:{step:'D',alter:-1,octave:4}});
  assert.equal(result.score.parts[0].notes[0].midi,61);assert.equal(result.score.parts[0].notes[0].fret,6);assert.equal(result.score.parts[0].notes[0].duration,1);assert.equal(result.score.parts[0].notes[0].expression.dynamic,'f');assert.deepEqual(result.score.parts[0].notes[1],score.parts[0].notes[1]);assert.deepEqual(score,before);
  assert.throws(()=>applyCompositionOperation(score,'g',{noteIndices:[0]},{type:'set-note-pitch',midi:61,string:3,fret:5}),/snaar en fret/);
  assert.throws(()=>applyCompositionOperation(score,'g',{noteIndices:[0]},{type:'set-note-pitch',midi:61,spelling:{step:'D',alter:0,octave:4}}),/geschreven toon/);
});

test('a TAB edit cannot overwrite an independently held note on its string; switching parts cancels queued input',async()=>{
  const score=fixture();score.parts[0].notes=[{midi:60,beat:0,duration:3,string:2,fret:1,voice:'2'}];const s=session(score);s.controller.select({kind:'tab',beat:1,duration:1,string:2});await s.key('5');assert.equal(s.edits.length,0);assert.equal(s.errors.length,1);assert.equal(s.source.parts[0].notes[0].midi,60);
  let active={part:{...score.parts[0],notes:[]},score,settings:{}},calls=0;const c=createNoteEntryController({getContext:()=>active,apply:()=>{calls++;}});c.select({kind:'staff',beat:0});c.handleKey({key:'1',preventDefault(){}});active={...active,part:{...active.part,id:'different'}};await c.idle();assert.equal(calls,0);assert.equal(c.cursor,null);
});

test('clef defaults keep written and sounding octaves separate and unpitched input is not treated as a scale',()=>{
  const score=fixture(),base={score,settings:{},part:score.parts[0]};
  for(const [clef,midi]of [['bass',50],['alto',60],['tenor',57]])assert.equal(defaultNoteEntryPitch({...base,part:{id:'p',instrument:'other',program:0,clef,notes:[],chords:[]}}).midi,midi);
  assert.equal(defaultNoteEntryPitch({...base,part:{...base.part,writtenOctaveShift:0}}).midi,71);
  const drums={...base,part:{id:'d',instrument:'drums',notes:[],chords:[]}};assert.equal(defaultNoteEntryPitch(drums).midi,38);
  assert.throws(()=>planNoteEntry(drums,{kind:'staff',beat:0},'ArrowUp'),/Slagwerk/);
  assert.equal(planNoteEntry(drums,{kind:'staff',beat:0},'1').operation.unpitched,true);
  assert.throws(()=>normalizeNoteEntryCursor(drums,{kind:'tab',beat:0}),/geen snaren/);
  assert.equal(entryCursorMatches({dataset:{entryKind:'tab',entryBeat:'0',entryString:'4',entryNoteId:'n0'}},{kind:'tab',beat:0,string:4,noteId:'n0'}),true);
});

test('explicit percussion assignment resolves an unknown imported key without transposing other GM instruments or source voices',()=>{
  const score=fixture();score.parts[0]={id:'g',name:'Drums',instrument:'drums',percussion:true,notes:[
    {midi:38,beat:0,duration:1,voice:'1',unpitched:true,percussionKeyUnknown:true,displayStep:'A',displayOctave:5,displayHead:'x',expression:{dynamic:'p',grace:{midi:42,placement:'before'}}},
    {midi:42,beat:0,duration:1,voice:'2',unpitched:true,displayStep:'G',displayOctave:5,displayHead:'x'}],chords:[],composed:true};
  const before=structuredClone(score),result=applyCompositionOperation(score,'g',{noteIndices:[0]},{type:'set-note-pitch',midi:38}),part=result.score.parts[0];
  assert.equal(part.notes[0].midi,38);assert.equal(part.notes[0].percussionKeyUnknown,undefined);assert.equal(part.notes[0].displayStep,'C');assert.equal(part.notes[0].displayOctave,5);assert.equal(part.notes[0].displayHead,undefined);
  assert.deepEqual(part.notes[0].expression,before.parts[0].notes[0].expression);assert.deepEqual(part.notes[1],before.parts[0].notes[1]);assert.deepEqual(result.score.parts[1],before.parts[1]);assert.deepEqual(score,before);
  assert.throws(()=>scoreToMidi(score),/GM-slagwerktoewijzing/);assert.ok(scoreToMidi(result.score).length>20);
  assert.deepEqual(parseProject(projectBytes(result.score,'g',{},{})).score,result.score);
});

test('changing a tied TAB fragment keeps its real time cursor, complete tie and independent voice intact',async()=>{
  const score=fixture();score.parts[0].notes=[{beat:3,duration:1,midi:60,string:2,fret:1,tieStart:true,voice:'1'},{beat:4,duration:2,midi:60,string:2,fret:1,tieEnd:true,voice:'1'},{beat:4,duration:1,midi:67,string:1,fret:3,voice:'2'}];
  const s=session(score),note=s.getContext().part.notes.find(n=>n.beat===4&&n.voice==='1');s.controller.select({kind:'tab',beat:4,string:2,noteId:note.editId});await s.key('1');await s.key('2');
  assert.deepEqual(s.source.parts[0].notes.filter(n=>n.voice==='1').map(n=>[n.beat,n.duration,n.midi,n.string,n.fret]),[[3,1,71,2,12],[4,2,71,2,12]]);
  assert.equal(s.controller.cursor.beat,4);assert.equal(s.controller.cursor.noteId,s.getContext().part.notes.find(n=>n.beat===4&&n.voice==='1').editId);assert.equal(s.source.parts[0].notes.find(n=>n.voice==='2').midi,67);assert.equal(s.errors.length,0);
});

test('selecting a different simultaneous head cancels queued input for the previous head',async()=>{
  const score=fixture();score.parts[0].notes=[{beat:0,duration:1,midi:60,voice:'1'},{beat:0,duration:1,midi:64,voice:'1'}];const s=session(score),[low,high]=s.getContext().part.notes;
  s.controller.select({kind:'staff',beat:0,noteId:low.editId});s.controller.handleKey({key:'ArrowUp',preventDefault(){}});s.controller.select({kind:'staff',beat:0,noteId:high.editId});await s.controller.idle();
  assert.equal(s.edits.length,0);assert.deepEqual(s.source.parts[0].notes.map(n=>n.midi),[60,64]);assert.equal(s.controller.cursor.noteId,high.editId);
});
