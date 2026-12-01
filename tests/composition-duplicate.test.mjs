import test from 'node:test';
import assert from 'node:assert/strict';
import {duplicateCompositionMeasures as duplicate} from '../src/composition-operations.mjs';
import {parseProject,projectBytes,verifyScore} from '../src/project.mjs';
import {remapArrangementState,validateCompositionEdits} from '../src/composition-model.mjs';
import {scoreTempoPoints,tempoAt} from '../src/tempo-model.mjs';
import {scoreToXml,scoreToMidi} from '../src/export.mjs';
import {parseMusicXml} from '../src/sources.mjs';
import * as midiPackage from '@tonejs/midi';
const Midi=midiPackage.Midi??midiPackage.default?.Midi;
const fixture=()=>({title:'Maten kopiëren',tempo:120,key:'C',origin:{filename:'origineel.pdf',sourceSha256:'a'.repeat(64)},recognition:{sourceVerified:true,confidence:1},
  measures:[0,4,8,12].map((start,index)=>({start,length:4,numerator:4,denominator:4,label:String(index+1),sourcePage:1})),tempoMap:[{beat:0,bpm:120},{beat:8,bpm:96}],
  parts:[{id:'g',name:'Gitaar',instrument:'guitar',notes:[0,1,2,3].map((beat,index)=>({beat,duration:1,midi:60+index,voice:'1',payload:'g-'+index})),chords:[{beat:0,symbol:'C',duration:4,printed:'keep'}]},
  {id:'b',name:'Bas',instrument:'bass',notes:[{beat:0,duration:4,midi:36,sourcePayload:{keep:true}},{beat:8,duration:4,midi:38}],chords:[{beat:0,symbol:'C'},{beat:8,symbol:'D'}],unpitchedNotes:[{beat:1,duration:1,midi:42,unpitched:true,sourcePayload:'percussion'}]}]});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} ≠ ${b}`);

test('duplicate actual measures adds notes/chords to every part, remaps originals and records new source-independent measures',()=>{
  const score=fixture(),before=structuredClone(score),result=duplicate(score,'g',{first:0,last:0,insertBefore:2});
  assert.deepEqual(score,before);assert.equal(result.score.measures.length,5);assert.deepEqual(result.score.measures.map(bar=>bar.start),[0,4,8,12,16]);
  assert.equal(result.score.parts[0].notes.length,8);assert.deepEqual(result.score.parts[0].notes.slice(4).map(note=>[note.beat,note.midi,note.payload]),[[8,60,'g-0'],[9,61,'g-1'],[10,62,'g-2'],[11,63,'g-3']]);
  assert.deepEqual(result.score.parts[1].notes.map(note=>[note.beat,note.midi]),[[0,36],[8,36],[12,38]]);assert.deepEqual(result.score.parts[1].unpitchedNotes.map(note=>note.beat),[1,9]);
  assert.deepEqual(result.mapping.parts.b.sourceNoteToEdited,[[0],[2]]);assert.deepEqual(result.mapping.parts.b.sourceUnpitchedNoteToEdited,[[0]]);assert.deepEqual(result.mapping.sourceMeasureToEdited,[0,1,3,4]);
  assert.equal(result.score.measures[2].sourceMeasureIndex,null);assert.equal(result.score.measures[2].compositionInserted,true);assert.equal(result.score.measures[2].sourcePage,undefined);assert.deepEqual(result.score.origin,score.origin);assert.deepEqual(result.score.recognition,score.recognition);
  assert.equal(result.score.compositionEdits.outputVerified,false);assert.doesNotThrow(()=>validateCompositionEdits(result.score.compositionEdits));assert.deepEqual(result.measureIndices,[2]);assert.deepEqual(result.noteIds,['source:4','source:5','source:6','source:7']);
});

test('copy at the beginning and end preserves grid boundaries and labels',()=>{
  const score=fixture();for(const insertBefore of[0,4]){const result=duplicate(score,'g',{first:0,last:1,insertBefore});assert.equal(result.score.measures.length,6);assert.deepEqual(result.score.measures.map(bar=>bar.label),['1','2','3','4','5','6']);assert.equal(result.score.measures.at(-1).start,20);assert.doesNotThrow(()=>verifyScore(result.score));}
});

test('source and destination harmony carry-ins are explicit; copied harmony never silently continues into the destination',()=>{
  const score=fixture();score.parts[0].chords=[{beat:0,symbol:'C'},{beat:6,symbol:'F'},{beat:12,symbol:'G'}];
  const result=duplicate(score,'g',{first:1,last:1,insertBefore:3}),chords=result.score.parts[0].chords;
  assert.ok(chords.some(chord=>chord.beat===12&&chord.symbol==='C'&&chord.duration===2));assert.ok(chords.some(chord=>chord.beat===14&&chord.symbol==='F'&&chord.duration===2));assert.ok(chords.some(chord=>chord.beat===16&&chord.symbol==='G'));
  const restore=duplicate(score,'g',{first:0,last:0,insertBefore:2}).score.parts[0].chords;assert.ok(restore.some(chord=>chord.beat===12&&chord.symbol==='F'),'The destination carried F is resumed after the copied C.');
});

test('chordless copied material explicitly silences an active destination chord and restores it afterwards',()=>{
  const score=fixture();score.parts[0].chords=[{beat:8,symbol:'G'}];const result=duplicate(score,'g',{first:0,last:0,insertBefore:3}),chords=result.score.parts[0].chords;
  assert.ok(chords.some(chord=>chord.beat===12&&chord.symbol==='N.C.'));assert.ok(chords.some(chord=>chord.beat===16&&chord.symbol==='G'));
});

test('copied sustained notes are clipped to the passage; existing crossing notes are preserved as structural-editor fragments',()=>{
  const score=fixture();score.parts[0].notes=[{beat:2,duration:8,midi:60,tieStart:true,payload:'sustain'}];const result=duplicate(score,'g',{first:1,last:1,insertBefore:3});
  const copied=result.score.parts[0].notes.filter(note=>note.beat>=12&&note.beat<16);assert.equal(copied.length,1);assert.equal(copied[0].beat,12);assert.equal(copied[0].duration,4);assert.equal(copied[0].tieStart,undefined);assert.equal(copied[0].payload,'sustain');assert.ok(result.score.parts[0].notes.some(note=>note.beat===2&&note.duration===8));
});

test('copied slur pairs remain real and independent, incomplete copy-boundary slurs do not become bogus open curves',()=>{
  const score=fixture();score.parts[0].notes[0].slurs=[{number:1,type:'start'}];score.parts[0].notes[1].slurs=[{number:1,type:'stop'}];score.parts[0].notes[2].slurs=[{number:2,type:'start'}];
  const result=duplicate(score,'g',{first:0,last:0,insertBefore:2});const original=result.score.parts[0].notes.filter(note=>note.beat<4),copied=result.score.parts[0].notes.filter(note=>note.beat>=8&&note.beat<12);assert.deepEqual(original[0].slurs,score.parts[0].notes[0].slurs);assert.ok(copied[0].slurs.some(mark=>mark.type==='start'));assert.ok(copied[1].slurs.some(mark=>mark.type==='stop'));assert.equal(copied[2].slurs,undefined);
});

test('linear tempo slices preserve incoming ramp endpoints, reset jumps and copied internal curves exactly',()=>{
  const score=fixture();score.tempo=60;score.tempoMap=[{beat:0,bpm:60},{beat:8,bpm:120,transition:'linear'},{beat:12,bpm:90,transition:'linear'}];
  const result=duplicate(score,'g',{first:0,last:0,insertBefore:2}),points=scoreTempoPoints(result.score);
  assert.deepEqual(points.find(point=>point.beat===8),{beat:8,bpm:60,transition:'linear',beforeBpm:120});assert.deepEqual(points.find(point=>point.beat===12),{beat:12,bpm:120,transition:'linear',beforeBpm:90});
  for(const offset of[0,1,2,3,3.999])close(tempoAt(points,8+offset),tempoAt(scoreTempoPoints(score),offset));for(const beat of[0,2,6,7.999])close(tempoAt(points,beat),tempoAt(scoreTempoPoints(score),beat));for(const oldBeat of[8,9,10,11.999,12,14])close(tempoAt(points,oldBeat+4),tempoAt(scoreTempoPoints(score),oldBeat));
});

test('other parts retain copied key context, while original source contexts reset correctly after insertion',()=>{
  const score=fixture();score.parts[1].key='D';score.parts[1].measures=score.measures.map((bar,index)=>({...bar,key:index<2?'D':'F',mode:'major'}));
  const result=duplicate(score,'g',{first:0,last:0,insertBefore:3}),bars=result.score.parts[1].measures;assert.equal(bars[3].key,'D');assert.equal(bars[4].key,'F');assert.deepEqual(bars.map(bar=>bar.start),[0,4,8,12,16]);
});

test('settings/practice anchors remap around real inserted music and survive project reopening',()=>{
  const score=fixture(),result=duplicate(score,'g',{first:0,last:0,insertBefore:2});const state={settings:{lineBreaks:[2],tempoOverrides:[{measure:3,bpm:80}],noteOverrides:[{id:'source:0',shift:1}]},practice:{firstMeasure:3,lastMeasure:4,tempoEdits:[{measure:3,bpm:70}]}};
  const remapped=remapArrangementState(state,result.mapping).state;assert.deepEqual(remapped.settings.lineBreaks,[3]);assert.equal(remapped.settings.tempoOverrides[0].measure,4);assert.equal(remapped.practice.firstMeasure,4);assert.equal(remapped.practice.lastMeasure,5);assert.equal(remapped.practice.tempoEdits[0].measure,4);assert.equal(remapped.settings.noteOverrides[0].id,'source:0');
  assert.deepEqual(parseProject(projectBytes(result.score,'g',remapped.settings,remapped.practice)).score,result.score);
});

test('actual standard MusicXML and MIDI contain the new note events at the new times',async()=>{
  const score=fixture(),result=duplicate(score,'g',{first:0,last:0,insertBefore:2}),xml=new TextDecoder().decode(scoreToXml(result.score)),parsed=await parseMusicXml(xml);assert.equal(parsed.parts[0].notes.length,8);assert.deepEqual(parsed.parts[0].notes.slice(4).map(note=>note.beat),[8,9,10,11]);
  const midi=new Midi(scoreToMidi(result.score));assert.equal(midi.tracks[0].notes.length,8);assert.ok(midi.tracks[0].notes[4].time>midi.tracks[0].notes[3].time);
});

test('ambiguous navigation, reviewed playback routes and polymetric shared timelines fail atomically',()=>{
  const cases=[score=>score.measures[0].repeatStart=true,score=>score.measures[3].toCoda=true,score=>score.performanceOrder=[1,2,1,3],score=>score.parts[1].measures=score.measures.map((bar,index)=>({...bar,start:index*3,length:3,numerator:3}))];
  for(const setup of cases){const score=fixture();setup(score);const before=structuredClone(score);assert.throws(()=>duplicate(score,'g',{first:0,last:0,insertBefore:2}));assert.deepEqual(score,before);}
});
