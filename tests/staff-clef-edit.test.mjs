import assert from 'node:assert/strict';
import test from 'node:test';
import {arrangeScore} from '../src/arrangement.mjs';
import {applyCompositionOperation,duplicateCompositionMeasures} from '../src/composition-operations.mjs';
import {applyArrangedCompositionOperation} from '../src/composition-session.mjs';
import {applyCompositionEdit,builderFromScore} from '../src/composition-model.mjs';
import {scoreToMidi,scoreToXml} from '../src/export.mjs';
import {verifyScore,parseProject,projectBytes} from '../src/project.mjs';
import {parseMusicXml} from '../src/sources.mjs';
import {staffClefAt,withStaffClefEdits} from '../src/staff-clefs.mjs';

const grid=[0,3,6].map(start=>({start,length:3,numerator:6,denominator:8}));
const piece=()=>({title:'Sleutelproef',key:'C',tempo:96,tempoMap:[{beat:0,bpm:96},{beat:6,bpm:110}],measures:structuredClone(grid),parts:[
  {id:'p',name:'Piano',instrument:'other',program:0,staves:2,notes:[{beat:0,duration:3,midi:64,staff:1,voice:'1'},
    {beat:0,duration:3,midi:48,staff:2,voice:'2'},{beat:3,duration:1.5,midi:62,staff:1,voice:'1'},{beat:3,duration:3,midi:50,staff:2,voice:'2'}],chords:[]},
  {id:'v',name:'Altviool',instrument:'other',program:41,clef:'alto',notes:[{beat:0,duration:2,midi:55}],chords:[]},
]});
const material=(score,settings={})=>arrangeScore(score,'p',settings);
const command=(staff,beat,clef)=>({type:'set-staff-clef',staff,beat,clef});
const play=(score,operation)=>applyCompositionOperation(score,'p',{},operation);
const get=(score,staff,beat,settings={})=>staffClefAt(score.parts[0],score.parts[0].measures??score.measures,settings,staff,beat);

test('a written staff clef edit keeps arrangement settings and audio byte-identical',async()=>{
  const source=piece(),settings={clef:'treble',tempo:112,targetKey:'D',notation:'staff',measureOverrides:[{measure:0,text:'Intro'}]},arranged=material(source,settings);
  const selected={noteIds:['source:1']};
  const result=applyArrangedCompositionOperation(source,'p',arranged,settings,selected,command(2,1.5,'tenor'));
  assert.equal(result.changed,true);
  assert.deepEqual(result.noteIds,selected.noteIds);assert.equal(result.settings,settings);
  assert.equal(result.score.measures,source.measures);
  assert.equal(result.score.parts[0].measures,undefined);
  assert.equal(result.score.parts[0].notes,source.parts[0].notes);
  assert.equal(result.score.parts[1],source.parts[1]);
  assert.equal(get(result.score,1,1.5,settings).clef,'treble');
  assert.equal(get(result.score,2,1.49,settings).clef,'bass');
  assert.deepEqual(get(result.score,2,1.5,settings),{staff:2,offset:1.5,sign:'C',line:4,beat:1.5,clef:'tenor',exact:true});
  assert.equal(get(result.score,2,6).clef,'tenor');
  const reopened=parseProject(projectBytes(result.score,'p',result.settings,{}));
  assert.deepEqual(reopened.score,result.score);
  const edited=material(reopened.score,reopened.settings).score,xml=new TextDecoder().decode(scoreToXml(edited));
  assert.match(xml,/<forward><duration>14400<\/duration><\/forward><attributes><clef number="2"><sign>C<\/sign><line>4<\/line><\/clef><\/attributes>/);
  assert.deepEqual(scoreToMidi(edited),scoreToMidi(arranged.score));
  const imported=await parseMusicXml(xml);
  assert.equal(get(imported,2,1.5).clef,'tenor');
  const notes=part=>part.notes.map(n=>[n.beat,n.duration,n.midi,n.staff,n.voice]).sort((a,b)=>a[0]-b[0]||a[3]-b[3]);
  assert.deepEqual(notes(imported.parts[0]),notes(edited.parts[0]));
});

test('a legacy opening preference coexists with explicit clefs at the start and a later barline',()=>{
  const source=piece(),settings={clef:'treble'};
  const atBarline=play(source,command(1,3,'alto')).score;
  const atStart=applyArrangedCompositionOperation(atBarline,'p',material(atBarline,settings),settings,{},command(1,0,'bass')).score;
  assert.equal(get(atStart,1,0,settings).clef,'bass');
  assert.equal(get(atStart,1,2.99,settings).clef,'bass');
  assert.equal(get(atStart,1,3,settings).clef,'alto');
  assert.equal(get(atStart,1,6,settings).exact,false);
  assert.deepEqual(withStaffClefEdits(atStart.parts[0],atStart.measures).map(row=>row.staffClefs),[[{staff:1,offset:0,sign:'F',line:4}],[{staff:1,offset:0,sign:'C',line:3}],undefined]);
  const noop=play(atStart,command(1,4,'alto'));assert.equal(noop.changed,false);assert.equal(noop.score,atStart);
  const removed=play(atStart,command(1,3,null));assert.equal(get(removed.score,1,3,settings).clef,'bass');
  assert.equal(play(removed.score,command(1,3,null)).changed,false);
});

test('a sourced clef may be replaced or removed at its exact position while other source events are preserved',()=>{
  const original=piece(),piano=original.parts[0];
  piano.measures=structuredClone(grid);
  piano.measures[0].staffClefs=[{staff:1,offset:0,sign:'G',line:2},{staff:2,offset:0,sign:'F',line:4},{staff:2,offset:2,sign:'G',line:2}];
  piano.measures[1].staffClefs=[{staff:2,offset:0,sign:'F',line:4}];
  const replacement=play(original,command(2,2,'alto')).score,removed=play(replacement,command(2,2,null)).score;
  assert.equal(get(replacement,2,2).clef,'alto');assert.equal(get(replacement,2,3).clef,'bass');
  assert.equal(get(removed,2,2).clef,'bass');assert.equal(get(removed,2,2).exact,false);
  assert.equal(removed.parts[0].measures,piano.measures);
  assert.equal(piano.measures[0].staffClefs[2].sign,'G');
  assert.equal(get(removed,1,2).clef,'treble');assert.equal(get(removed,2,3).exact,true);
});

test('removing an authored or imported switch on lower piano staff at beat three survives saving and MusicXML export',async()=>{
  for(const importedChange of [false,true]){
    const source=piece(),piano=source.parts[0];
    piano.measures=source.measures=[0,4,8].map(start=>({start,length:4,numerator:4,denominator:4}));
    for(const note of piano.notes)if(note.beat===3)note.beat=4;
    piano.measures[0].staffClefs=[{staff:1,offset:0,sign:'G',line:2},{staff:2,offset:0,sign:'C',line:4}];
    piano.measures[1].staffClefs=[{staff:1,offset:0,sign:'F',line:4}];
    piano.measures[2].staffClefs=[{staff:2,offset:0,sign:'F',line:4}];
    if(importedChange)piano.measures[0].staffClefs.push({staff:2,offset:2,sign:'C',line:3});
    const withChange=importedChange?source:play(source,command(2,2,'alto')).score;
    assert.equal(get(withChange,2,2).clef,'alto');
    const before=material(withChange).score;
    const result=applyArrangedCompositionOperation(withChange,'p',material(withChange),{}, {},command(2,2,null));
    assert.equal(result.changed,true);
    assert.equal(result.score.parts[0].measures,piano.measures);
    assert.equal(result.score.parts[0].notes,piano.notes);
    assert.equal(result.score.parts[1],source.parts[1]);
    assert.deepEqual(result.score.parts[0].staffClefEdits,importedChange?[{staff:2,beat:2,clef:null}]:undefined);
    const reopened=parseProject(projectBytes(result.score,'p',result.settings,{}));
    const checkTimeline=score=>{
      assert.equal(get(score,1,2).clef,'treble');
      assert.equal(get(score,1,4).clef,'bass');
      assert.equal(get(score,2,0).clef,'tenor');
      assert.equal(get(score,2,2).clef,'tenor');
      assert.equal(get(score,2,2).exact,false);
      assert.equal(get(score,2,4).clef,'tenor');
      assert.equal(get(score,2,8).clef,'bass');
    };
    checkTimeline(reopened.score);
    const after=material(reopened.score,reopened.settings).score;
    assert.deepEqual(scoreToMidi(after),scoreToMidi(before));
    const exported=await parseMusicXml(new TextDecoder().decode(scoreToXml(after)));
    checkTimeline(exported);
    const notes=part=>part.notes.map(n=>[n.beat,n.duration,n.midi,n.staff,n.voice]).sort((a,b)=>a[0]-b[0]||a[3]-b[3]);
    assert.deepEqual(notes(exported.parts[0]),notes(before.parts[0]));
  }
});

test('removing a clef at the next bar start also hides a source symbol stored at the previous measure end',async()=>{
  const source=piece(),piano=source.parts[0];
  piano.measures=structuredClone(grid);
  piano.measures[0].staffClefs=[{staff:1,offset:3,sign:'C',line:3},{staff:2,offset:0,sign:'C',line:4},{staff:2,offset:3,sign:'G',line:2}];
  const imported=await parseMusicXml(new TextDecoder().decode(scoreToXml(material(source).score)));
  assert.equal(get(imported,2,3).exact,true);
  assert.equal(get(imported,2,3).clef,'treble');
  const removed=applyCompositionOperation(imported,imported.parts[0].id,{},command(2,3,null));
  assert.equal(removed.changed,true);
  assert.equal(get(removed.score,2,3).exact,false);
  assert.equal(get(removed.score,2,3).clef,'tenor');
  assert.equal(get(removed.score,1,3).clef,'alto');
  const arranged=arrangeScore(removed.score,imported.parts[0].id,{});
  const roundtrip=await parseMusicXml(new TextDecoder().decode(scoreToXml(arranged.score)));
  assert.equal(get(roundtrip,2,3).exact,false);
  assert.equal(get(roundtrip,2,3).clef,'tenor');
  assert.equal(get(roundtrip,1,3).clef,'alto');
});

test('invalid staff/time selections fail atomically and globally copied measures do not lose staff edits',()=>{
  const source=piece(),before=structuredClone(source);
  for(const operation of [command(0,1,'bass'),command(3,1,'bass'),command(2,-.5,'bass'),command(2,9,'alto'),command(1,1,'invalid')])
    assert.throws(()=>play(source,operation));
  assert.deepEqual(source,before);
  assert.throws(()=>verifyScore({...source,parts:[{...source.parts[0],staffClefEdits:[{staff:2,beat:9,clef:'tenor'}]},source.parts[1]]}),/sleutels/);
  const edited=play(source,command(2,4.5,'tenor')).score;
  const copied=duplicateCompositionMeasures(edited,'p',{first:1,last:1,insertBefore:0}).score;
  assert.deepEqual(copied.parts[0].staffClefEdits,[{staff:2,beat:1.5,clef:'tenor'},{staff:2,beat:7.5,clef:'tenor'}]);
  assert.equal(copied.parts[1].staffClefEdits,undefined);
});

test('deleted measures remove current clefs without invalidating a historical note-edit snapshot',()=>{
  const authored=play(piece(),command(2,7,'tenor')).score;
  const noteEdit=applyArrangedCompositionOperation(authored,'p',material(authored),{},{noteIds:['source:0']},{type:'transpose',semitones:1}).score;
  const model=builderFromScore(noteEdit,'p');model.bars.pop();
  const trimmed=applyCompositionEdit(noteEdit,'p',model).score;
  assert.deepEqual(trimmed.parts[0].staffClefEdits,[]);
  assert.deepEqual(trimmed.noteCompositionEdits.originalPart.staffClefEdits,[{staff:2,beat:7,clef:'tenor'}]);
  assert.deepEqual(parseProject(projectBytes(trimmed,'p',{},{})).score,trimmed);
});
