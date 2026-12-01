import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHORD_DURATIONS,chordDuration,chordDurationBeats,chordDurationText,
  createChordBuilder,validateChordBuilder,builderFromText,builderToText,builderToScore,
  updateBuilderMetadata,updateBuilderChord,insertBuilderBar,removeBuilderBar,moveBuilderBar,
  insertBuilderChord,removeBuilderChord,moveBuilderChord,splitBuilderChord,
} from '../src/chord-builder-model.mjs';
import { arrangeScore,parseChord } from '../src/arrangement.mjs';
import { planPractice } from '../src/practice.mjs';

const authored=model=>({metadata:model.metadata,bars:model.bars.map(({id,...bar})=>({...bar,chords:bar.chords.map(({id,...item})=>item)}))});
const deepFreeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);for(const item of Object.values(value))deepFreeze(item);}return value;};

test('written values use exact quarter-beat fractions, including dots and triplets',()=>{
  assert.deepEqual(chordDuration({denominator:4}),[1,1]);
  assert.deepEqual(chordDuration({denominator:4,dots:1}),[3,2]);
  assert.deepEqual(chordDuration({denominator:8,dots:1}),[3,4]);
  assert.deepEqual(chordDuration({denominator:2,dots:2}),[7,2]);
  assert.deepEqual(chordDuration(4/3),[4,3]);
  assert.deepEqual(chordDuration('quarter-triplet'),[2,3]);
  assert.equal(chordDurationText([6,4]),'3/2');
  assert.equal(chordDurationBeats('eighth'),.5);
  assert.ok(CHORD_DURATIONS.every(item=>item.beats===chordDurationBeats(item.duration)));
  for(const value of [0,-1,NaN,'',[1,0],[1,-2],{denominator:3},{denominator:4,dots:-1}])assert.throws(()=>chordDuration(value));
});

test('new cell strings divide the full bar without rounding and are independent of their input',()=>{
  const cells=deepFreeze(['C Am G7','F','N.C.']),meta=deepFreeze({title:'Omloop',tempo:88.5,meter:[3,4],key:'Bb'});
  const model=createChordBuilder({cells,metadata:meta});
  assert.equal(validateChordBuilder(model).valid,true);
  assert.deepEqual(model.bars[0].chords.map(item=>item.duration),[[1,1],[1,1],[1,1]]);
  assert.deepEqual(model.bars[1].chords[0].duration,[3,1]);
  const four=createChordBuilder({cells:['C Am G7']});
  assert.deepEqual(four.bars[0].chords.map(item=>item.duration),[[4,3],[4,3],[4,3]]);
  assert.deepEqual(validateChordBuilder(four).bars[0].used,[4,1]);
  model.metadata.meter[0]=4;
  assert.deepEqual(meta.meter,[3,4]);
});

test('G7 quarter plus two dotted-quarter Ab#5 cards fill exactly 4/4 and reach actual score timing',()=>{
  const model=builderFromText('{title: Duren}\n{tempo: 60}\n{time: 4/4}\n| G7@1 Ab#5@3/2 Ab#5@3/2 |');
  const check=validateChordBuilder(model);
  assert.equal(check.valid,true);
  assert.deepEqual(check.bars[0].used,[4,1]);
  assert.deepEqual(check.bars[0].remaining,[0,1]);
  const score=builderToScore(model);
  assert.deepEqual(score.parts[0].chords.map(({beat,symbol,duration})=>({beat,symbol,duration})),[
    {beat:0,symbol:'G7',duration:1},{beat:1,symbol:'Ab#5',duration:1.5},{beat:2.5,symbol:'Ab#5',duration:1.5},
  ]);
  assert.equal(planPractice(score,{mode:'metronome'}).duration,4);
  assert.deepEqual(authored(builderFromText(builderToText(model))),authored(model));
});

test('the raised fifth of Ab#5 is really based on A-flat, and accompaniment keeps the explicit rhythm',()=>{
  const definition=parseChord('Ab#5');
  assert.equal(definition.root,8,'A-flat followed by #5 must not become a mixed-accidental A powerchord.');
  assert.equal(definition.fifth,8);
  assert.equal(definition.third,4);
  const score=builderToScore(builderFromText('{tempo: 60}\n| G7@1 Ab#5@3/2 Ab#5@3/2 |'));
  const result=arrangeScore(score,'chords',{mode:'accompaniment',family:'auto',inversions:false});
  const groups=new Map();for(const note of result.part.notes){const group=groups.get(note.beat)??[];group.push(note);groups.set(note.beat,group);}
  assert.deepEqual([...groups.keys()],[0,1,2.5]);
  for(const beat of [1,2.5]){
    assert.ok(groups.get(beat).some(note=>note.midi%12===8));
    assert.ok(groups.get(beat).every(note=>[8,0,4].includes(note.midi%12)));
    assert.ok(groups.get(beat).every(note=>note.duration===1.5));
  }
});

test('cards and text roundtrip titles, composer, artist, capo, repeats, changing meter/key/tempo',()=>{
  const text='{title: Eigen vorm}\n{artist: Eigen band}\n{composer: Componist}\n{capo: 2}\n{key: Bb}\n{tempo: 88.5}\n{time: 4/4}\n|: Bb7@1 G7@3 |\n{time: 3/4}\n{tempo: 96}\n{key: Cm}\n| Cm7@3/2 F7@3/2 :|';
  const model=builderFromText(text),again=builderFromText(builderToText(model));
  assert.equal(validateChordBuilder(model).valid,true);
  assert.deepEqual(authored(again),authored(model));
  const score=builderToScore(again);
  assert.deepEqual(score.tempoMap,[{beat:0,bpm:88.5},{beat:4,bpm:96}]);
  assert.deepEqual(score.measures.map(bar=>[bar.start,bar.length,bar.repeatStart,bar.repeatEnd,bar.key,bar.mode]),[[0,4,true,undefined,'Bb','major'],[4,3,undefined,2,'C','minor']]);
  assert.equal(score.parts[0].capo,2);
  assert.equal(score.artist,'Eigen band');assert.equal(score.composer,'Componist');
});

test('move/insert/remove existing bars keep every other card, identity and effective musical context',()=>{
  const original=deepFreeze(builderFromText('{title: Context}\n| C |\n{time: 3/4}\n{tempo: 120}\n{key: Am}\n| Am |\n{time: 4/4}\n| F |'));
  const ids=original.bars.map(bar=>bar.id),originalData=authored(original);
  let edited=moveBuilderBar(original,1,0);
  assert.deepEqual(edited.bars.map(bar=>bar.id),[ids[1],ids[0],ids[2]]);
  assert.deepEqual(edited.metadata.meter,[3,4]);assert.equal(edited.metadata.tempo,120);assert.equal(edited.metadata.key,'Am');
  assert.deepEqual(authored(builderFromText(builderToText(edited))),authored(edited));
  edited=insertBuilderBar(edited,1,{chords:[{symbol:'N.C.',duration:[3,1]}]});
  assert.equal(edited.bars.length,4);assert.equal(edited.bars[1].chords[0].symbol,'N.C.');
  edited=removeBuilderBar(edited,1);
  assert.deepEqual(edited.bars.map(bar=>bar.id),[ids[1],ids[0],ids[2]]);
  assert.deepEqual(authored(original),originalData);
});

test('additional authored metadata and measure markings survive a text-mode switch',()=>{
  let model=createChordBuilder({cells:['C'],metadata:{title:'Extra informatie',copyright:'Eigen werk'}});
  model=insertBuilderBar(model,1,{label:'B',repeatEnd:3,endBarline:'double',sectionLetter:'A',sectionName:'Chorus',text:'Collectief',chords:[{symbol:'G7',duration:[4,1]}]});
  const again=builderFromText(builderToText(model));
  assert.deepEqual(authored(again),authored(model));
  const score=builderToScore(again);
  assert.equal(score.measures[1].repeatEnd,3);
  assert.equal(score.measures[1].sectionName,'Chorus');
  assert.equal(score.measures[1].text,'Collectief');
  assert.equal(score.measures[1].label,'B');
  assert.throws(()=>builderFromText('| C |\n{measure: {"chords":[]}}'),/gewone akkoord/);
});

test('subcards split one duration explicitly; additions/removals never silently change other durations',()=>{
  const original=deepFreeze(createChordBuilder({cells:['C','F']}));
  let edited=splitBuilderChord(original,0,0,'G7');
  assert.deepEqual(edited.bars[0].chords.map(item=>[item.symbol,item.duration]),[['C',[2,1]],['G7',[2,1]]]);
  assert.equal(validateChordBuilder(edited).valid,true);
  edited=updateBuilderChord(edited,0,0,{duration:'quarter'});
  edited=updateBuilderChord(edited,0,1,{duration:[3,1]});
  const before=edited.bars[0].chords.map(item=>item.duration);
  const extra=insertBuilderChord(edited,0,1,{symbol:'Dm7',duration:'eighth'});
  assert.equal(validateChordBuilder(extra).errors.some(error=>error.code==='overflow'),true);
  assert.deepEqual(extra.bars[0].chords.filter(item=>item.symbol!=='Dm7').map(item=>item.duration),before);
  assert.deepEqual(removeBuilderChord(extra,0,1).bars,edited.bars);
  assert.deepEqual(original.bars[0].chords[0].duration,[4,1]);
});

test('moving subcards within and between bars preserves their identity/duration and reports under/overfill',()=>{
  const original=createChordBuilder({cells:['C G7','F Am']});
  const chosen=original.bars[0].chords[1],allIds=original.bars.flatMap(bar=>bar.chords.map(item=>item.id)).sort();
  let moved=moveBuilderChord(original,0,1,1,1);
  assert.deepEqual(moved.bars[1].chords[1],chosen);
  assert.deepEqual(moved.bars.flatMap(bar=>bar.chords.map(item=>item.id)).sort(),allIds);
  assert.deepEqual(validateChordBuilder(moved).errors.map(error=>error.code),['incomplete','overflow']);
  moved=moveBuilderChord(moved,1,1,0,1);
  assert.deepEqual(moved.bars,original.bars);
  moved=moveBuilderChord(original,0,0,0,1);
  assert.deepEqual(moved.bars[0].chords.map(item=>item.symbol),['G7','C']);
});

test('unknown, empty and incomplete authored cards remain visible through text mode and cannot play stale data',()=>{
  const unknown=builderFromText('| Calt@1 G7@3 |');
  assert.equal(validateChordBuilder(unknown).valid,false);
  assert.equal(validateChordBuilder(unknown).errors[0].symbol,'Calt');
  assert.throws(()=>builderToScore(unknown),/Calt/);
  assert.equal(builderFromText(builderToText(unknown)).bars[0].chords[0].symbol,'Calt');
  const blank=updateBuilderChord(createChordBuilder({cells:['C']}),0,0,{symbol:''});
  assert.equal(builderFromText(builderToText(blank)).bars[0].chords[0].symbol,'');
  const empty=createChordBuilder({cells:['','G7']});
  const emptyAgain=builderFromText(builderToText(empty));
  assert.equal(emptyAgain.bars.length,2);assert.deepEqual(emptyAgain.bars[0].chords,[]);
  assert.equal(validateChordBuilder(emptyAgain).valid,false);
  const incomplete=builderFromText('| C@1 |');
  assert.equal(validateChordBuilder(incomplete).errors[0].code,'incomplete');
  assert.throws(()=>builderToScore(incomplete),/1 van 4/);
  assert.equal(validateChordBuilder(builderFromText('| C@5 |')).errors[0].code,'overflow');
});

test('partial explicit rhythm allocates only the remaining time; slash chords are not duration syntax',()=>{
  const model=builderFromText('| G7@1 Ab#5 Ab#5 | C6/9@2 C/E@2 |');
  assert.deepEqual(model.bars[0].chords.map(item=>item.duration),[[1,1],[3,2],[3,2]]);
  assert.deepEqual(model.bars[1].chords.map(item=>item.symbol),['C6/9','C/E']);
  assert.throws(()=>builderFromText('| C@4 G7 |'),/geen tijd over/);
  assert.throws(()=>builderFromText('| C@0 |'),/groter dan nul|positieve duur/);
  assert.throws(()=>builderFromText('{unrecognized: something}\n| C |'),/verliesloos/);
  assert.throws(()=>builderFromText('| C@1\/0 |'),/geldige breuk/);
});

test('changing the meter preserves authored values by default; explicit fitting is an independent choice',()=>{
  const original=deepFreeze(createChordBuilder({cells:['C G7','F'],metadata:{title:'Mijn stuk',tempo:84}}));
  const unchangedDurations=updateBuilderMetadata(original,{meter:[3,4]});
  assert.deepEqual(unchangedDurations.bars[0].chords.map(item=>item.duration),[[2,1],[2,1]]);
  assert.equal(validateChordBuilder(unchangedDurations).valid,false);
  const fitted=updateBuilderMetadata(original,{meter:[3,4],title:'Drie tellen',tempo:60},{fitDurations:true});
  assert.deepEqual(fitted.bars[0].chords.map(item=>item.duration),[[3,2],[3,2]]);
  assert.equal(validateChordBuilder(fitted).valid,true);
  assert.equal(builderToScore(fitted).tempo,60);
  assert.equal(original.metadata.title,'Mijn stuk');assert.deepEqual(original.metadata.meter,[4,4]);
});

test('invalid destinations are rejected without removing any existing authored bar or chord',()=>{
  const model=deepFreeze(createChordBuilder({cells:['C G7','F']}));
  assert.throws(()=>moveBuilderBar(model,0,2),/bestaande maat/);
  assert.throws(()=>insertBuilderBar(model,-1),/bestaande maten/);
  assert.throws(()=>moveBuilderChord(model,0,0,1,5),/akkoordkaarten/);
  assert.throws(()=>removeBuilderChord(model,0,3),/akkoordkaart/);
  assert.deepEqual(model.bars.map(bar=>bar.chords.map(item=>item.symbol)),[['C','G7'],['F']]);
});

test('the supported long schema retains unique cards and exact timing; oversized input is rejected before construction',()=>{
  const model=createChordBuilder({cells:Array(1500).fill('C G7')});
  const identities=model.bars.flatMap(bar=>[bar.id,...bar.chords.map(item=>item.id)]);
  assert.equal(new Set(identities).size,4500);
  assert.equal(validateChordBuilder(model).valid,true);
  const again=builderFromText(builderToText(model));
  assert.equal(again.bars.length,1500);
  assert.equal(builderToScore(again).parts[0].chords.at(-1).beat,5998);
  assert.throws(()=>createChordBuilder({cells:Array(1501).fill('C')}),/1.500/);
  assert.throws(()=>builderFromText(`| ${Array(50001).fill('C').join(' ')} |`),/50.000/);
  const malformed=createChordBuilder({cells:['C']});malformed.bars[0].chords=[null];
  assert.equal(validateChordBuilder(malformed).valid,false);
});
