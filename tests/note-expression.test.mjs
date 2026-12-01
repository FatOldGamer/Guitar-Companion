import test from 'node:test';
import assert from 'node:assert/strict';
import * as midiPackage from '@tonejs/midi';
import {applyNoteExpression,applyExpressionOverrides,updateNoteExpressionOverrides,performedNoteExpression,
  validateNoteExpression,noteExpressionLabels,validateNoteExpressionOverrides,expressionMarkActive,expressionMarkValues} from '../src/note-expression.mjs';
import {scoreToXml,scoreToMidi} from '../src/export.mjs';
import {projectBytes,parseProject,verifyScore} from '../src/project.mjs';
import {performedScoreTiming,planPractice} from '../src/practice.mjs';
import {measureSegments,techniqueMarks,scoreProvenance} from '../src/notation.mjs';
import {parseMusicXml} from '../src/sources.mjs';
import {arrangeScore} from '../src/arrangement.mjs';

const Midi=midiPackage.Midi??midiPackage.default?.Midi;
const decode=new TextDecoder();
const bar=start=>({start,length:4,numerator:4,denominator:4});
const note=(beat,duration,midi,extra={})=>({beat,duration,midi,...extra});
const score=()=>({title:'Expressie',tempo:120,measures:[bar(0),bar(4)],parts:[{id:'guitar',name:'Gitaar',instrument:'guitar',
  notes:[note(0,1,60),note(1,1,64),note(3,2,67)],chords:[]}]});

test('the tremolo-picking editor choice recognizes and removes the legacy mark without touching stroke parameters',()=>{
  const expression={techniques:['vibrato','tremolo','palm-mute'],tremolo:{strokes:2}},before=structuredClone(expression);
  assert.equal(expressionMarkActive(expression,'techniques','tremolo-picking'),true);
  assert.deepEqual(expressionMarkValues(expression,'techniques','tremolo-picking',true),['vibrato','palm-mute']);
  assert.deepEqual(expressionMarkValues(expression,'techniques','tremolo-picking',false),['vibrato','palm-mute','tremolo-picking']);
  assert.deepEqual(expression,before);
});

test('the new tremolo-picking mark stays canonical and the separate stroke parameter is not an alias',()=>{
  const expression={techniques:['tremolo-picking','tap'],tremolo:{strokes:3}},before=structuredClone(expression);
  assert.equal(expressionMarkActive(expression,'techniques','tremolo-picking'),true);
  assert.deepEqual(expressionMarkValues(expression,'techniques','tremolo-picking',true),['tap']);
  assert.deepEqual(expressionMarkValues(expression,'techniques','tremolo-picking',false),['tap','tremolo-picking']);
  assert.equal(expressionMarkActive({tremolo:{strokes:3}},'techniques','tremolo-picking'),false);
  assert.deepEqual(expression,before);
});

test('mixed tremolo aliases collapse on add and both clear on remove while ordinary marks use their own field',()=>{
  const expression={techniques:['tremolo','slap','tremolo-picking','pick-up'],articulations:['tenuto','accent']},before=structuredClone(expression);
  assert.deepEqual(expressionMarkValues(expression,'techniques','tremolo-picking',false),['slap','pick-up','tremolo-picking']);
  assert.deepEqual(expressionMarkValues(expression,'techniques','tremolo-picking',true),['slap','pick-up']);
  assert.deepEqual(expressionMarkValues(expression,'articulations','accent',false),['tenuto','accent']);
  assert.deepEqual(expressionMarkValues(expression,'articulations','tenuto',true),['accent']);
  assert.equal(expressionMarkActive(expression,'ornaments','trill'),false);
  assert.deepEqual(expressionMarkValues(undefined,'ornaments','trill',false),['trill']);
  assert.deepEqual(expression,before);
});

test('opposing playing techniques replace one another and retain compatible marks',()=>{
  for(const [previous,next] of [
    ['arco','pizzicato'],['pizzicato','arco'],['pick-down','pick-up'],['pick-up','fingerstyle'],
    ['brush-down','brush-up'],['brush-up','rasgueado'],['rasgueado','arpeggio-up'],['arpeggio-up','arpeggio-down'],
    ['slide-in-above','slide-in-below'],['slide-out-down','slide-out-up'],['slide','shift-slide'],
    ['shift-slide','legato-slide'],['wide-vibrato','vibrato'],['natural-harmonic','pinch-harmonic'],
  ]){
    const expression={techniques:['palm-mute',previous]};
    const updated=expressionMarkValues(expression,'techniques',next,false);
    assert.deepEqual(updated,['palm-mute',next],`${previous} → ${next}`);
    assert.deepEqual(expressionMarkValues({techniques:updated},'techniques',next,true),['palm-mute']);
    assert.deepEqual(expression.techniques,['palm-mute',previous]);
  }
  assert.deepEqual(expressionMarkValues({articulations:['accent','plop','doit']},'articulations','scoop',false),['accent','doit','scoop']);
  assert.deepEqual(expressionMarkValues({articulations:['tenuto','scoop','doit']},'articulations','falloff',false),['tenuto','scoop','falloff']);
});

test('batch expression edits resolve all selected source IDs without changing source order or input',()=>{
  const source=score(),before=structuredClone(source),patch={dynamic:'pp',articulations:['accent'],techniques:['vibrato'],text:'dolce'};
  const edited=applyNoteExpression(source,'guitar',['source:2','source:0','source:2'],patch);
  assert.deepEqual(source,before);
  assert.deepEqual(edited.parts[0].notes.map(row=>row.midi),[60,64,67]);
  assert.deepEqual(edited.parts[0].notes[0].expression,patch);
  assert.deepEqual(edited.parts[0].notes[2].expression,patch);
  assert.equal(edited.parts[0].notes[1],source.parts[0].notes[1]);
  assert.throws(()=>applyNoteExpression(source,'guitar',['source:0','source:99'],patch),/bestaat niet meer/);
  assert.deepEqual(source,before);
  assert.throws(()=>applyNoteExpression(source,'missing',['source:0'],patch),/partij ontbreekt/);
});

test('overrides preserve generated and connected tie IDs and explicitly clear imported expression',()=>{
  const first=note(0,1,60,{expression:{dynamic:'p',text:'oud'}}),second=note(1,1,60);
  Object.defineProperties(first,{editId:{value:'source:0'},pitchEditIds:{value:['source:0','source:1']}});
  Object.defineProperty(second,'editId',{value:'source:1'});
  const generated=note(2,1,64);Object.defineProperty(generated,'editId',{value:'accompaniment:2:0'});
  let overrides=updateNoteExpressionOverrides(first.pitchEditIds,[],{dynamic:'ff',articulations:['tenuto']});
  overrides=updateNoteExpressionOverrides(['source:0','accompaniment:2:0'],overrides,{text:null});
  const applied=applyExpressionOverrides([first,second,generated],overrides);
  assert.equal(applied[0].editId,first.editId);
  assert.equal(Object.getOwnPropertyDescriptor(applied[0],'editId').enumerable,false);
  assert.deepEqual(applied[0].pitchEditIds,['source:0','source:1']);
  assert.deepEqual(applied[0].expression,{dynamic:'ff',articulations:['tenuto']});
  assert.deepEqual(applied[1].expression,applied[0].expression);
  assert.equal(applied[2].expression,undefined);
  assert.equal(first.expression.text,'oud');
  assert.throws(()=>validateNoteExpressionOverrides([...overrides,overrides[0]]),/ongeldige waarde/);
  const reordered=score();reordered.parts[0].notes=[generated,first,second];
  const edited=applyNoteExpression(reordered,'guitar',['source:0'],{dynamic:'ppp'});
  assert.equal(edited.parts[0].notes[0],generated);
  assert.equal(edited.parts[0].notes[1].expression.dynamic,'ppp');
});

test('written duration edits change the real notes once and keep an unbroken sustain through bar fragments',()=>{
  const source=score();
  const edited=applyNoteExpression(source,'guitar',['source:0','source:1'],{duration:.5});
  assert.deepEqual(edited.parts[0].notes.map(row=>row.duration),[.5,.5,2]);
  const held=score();held.parts[0].notes=[note(3,2,67,{expression:{dynamic:'mf',articulations:['staccato']}})];
  const performance=performedScoreTiming(held);
  assert.equal(performance.notes.length,1);
  assert.equal(performance.notes[0].beat,3);
  assert.equal(performance.notes[0].duration,.9);
  assert.equal(planPractice(held,{lastMeasure:2}).notes[0].duration,.45);
  const natural=note(0,3,60);
  assert.equal(performedNoteExpression(natural),natural);
  assert.equal(performedNoteExpression({...natural,expression:{articulations:['let-ring']}}).duration,3);
});

test('dynamics, accent and percussive gates produce distinct MIDI velocities and durations',()=>{
  const source=score();source.parts[0].notes=[
    note(0,1,60,{expression:{dynamic:'ppp'}}),
    note(1,1,62,{expression:{dynamic:'fff',articulations:['accent','staccato']}}),
    note(2,1,64,{expression:{techniques:['palm-mute']}}),
    note(3,1,65,{expression:{techniques:['dead-note']}}),
  ];
  const midi=new Midi(scoreToMidi(source)),notes=midi.tracks.flatMap(track=>track.notes).sort((a,b)=>a.midi-b.midi);
  assert.equal(Math.round(notes[0].velocity*127),26);
  assert.equal(Math.round(notes[1].velocity*127),127);
  assert.deepEqual(notes.map(row=>row.durationTicks/midi.header.ppq),[1,.45,.55,.15]);
  assert.equal(source.parts[0].notes[1].duration,1);
});

test('bend target intervals, release, fingering and text are stored and exported as visible notation',()=>{
  const patch={dynamic:'mp',articulations:['accent','tenuto','let-ring'],techniques:['vibrato','tremolo','natural-harmonic','tap'],
    bend:{semitones:2,release:true},fingering:'3',text:'dolce & sopra'};
  const edited=applyNoteExpression(score(),'guitar',['source:0'],patch);
  const note=edited.parts[0].notes[0],xml=decode.decode(scoreToXml(edited));
  assert.equal(note.midi+note.expression.bend.semitones,62);
  assert.match(xml,/<dynamics><mp\/><\/dynamics>/);
  assert.match(xml,/<accent\/><tenuto\/>/);
  assert.match(xml,/<bend><bend-alter>2<\/bend-alter><\/bend><bend><bend-alter>2<\/bend-alter><release\/><\/bend>/);
  assert.match(xml,/<harmonic><natural\/><\/harmonic>/);
  assert.match(xml,/<fingering>3<\/fingering>/);
  assert.match(xml,/<tremolo type="single">3<\/tremolo>/);
  assert.match(xml,/<words>dolce &amp; sopra<\/words>/);
  assert.match(xml,/guitarist-companion-expression:/);
  assert.ok(noteExpressionLabels(note).includes('bend 2 ↘ release'));
  const marks=techniqueMarks(measureSegments(edited.parts[0].notes,edited.measures[0]).segments);
  assert.match(marks[0].label,/mp.*let ring.*vib\..*dolce & sopra/);
  assert.equal(marks.filter(mark=>mark.label.includes('dolce')).length,1);
  const tooHigh=score();tooHigh.parts[0].notes[0].midi=127;
  assert.throws(()=>applyNoteExpression(tooHigh,'guitar',['source:0'],{bend:{semitones:1}}),/buigdoel/);
});

test('expression fields and generated overrides survive reopening a saved project unchanged',()=>{
  const edited=applyNoteExpression(score(),'guitar',['source:1'],{dynamic:'f',techniques:['slide','hammer-on','pull-off','pinch-harmonic','slap','pop'],text:'espressivo'});
  const settings={expressionOverrides:updateNoteExpressionOverrides(['accompaniment:0:0'],[],{dynamic:'pp',fingering:'p'}),
    voicingOverrides:[{beat:0,frets:[null,3,2,0,1,0]}]};
  const practice={tempoPercent:50,countInBars:2,metronomeNumerator:6,metronomeDenominator:8,
    tempoEdits:[{measure:2,bpm:90,transition:'linear'}]};
  edited.tempoMap=[{beat:0,bpm:120},{beat:4,bpm:90,transition:'linear'}];
  const restored=parseProject(projectBytes(edited,'guitar',settings,practice));
  assert.deepEqual(restored.score,edited);
  assert.deepEqual(restored.settings,settings);
  assert.deepEqual(restored.practice,practice);
});

test('malformed expression collections, unsafe text and out of bounds numbers are rejected before reopening',()=>{
  // ffff is an intentionally supported written dynamic from 0.2.5 onward.
  for(const expression of [null,[],{dynamic:'fffff'},{articulations:['accent','accent']},{techniques:['fake']},
    {bend:{semitones:NaN}},{bend:{semitones:13}},{bend:{semitones:2,release:1}},{fingering:3},
    {text:'x'.repeat(161)},{text:'bad\u0000text'},{duration:0},{duration:257},{unknown:true}])
    assert.throws(()=>validateNoteExpression(expression),/ongeldige waarde/);
  for(const expressionOverrides of [null,[{id:'source:0',expression:{text:'bad\u0000'}}],
    [{id:'source:0',expression:{}},{id:'source:0',expression:{dynamic:'mf'}}]])
    assert.throws(()=>parseProject(projectBytes(score(),'guitar',{expressionOverrides})),/projectinstellingen zijn ongeldig/);
  const bad=score();bad.parts[0].notes[0].expression={bend:{semitones:500}};
  assert.throws(()=>verifyScore(bad),/ongeldige waarde/);
  const badTempo=score();badTempo.tempoMap=[{beat:0,bpm:120,transition:'curve'}];
  assert.throws(()=>verifyScore(badTempo),/ongeldige tempogegevens/);
});

test('MusicXML renders intermediate tempo events during an authored linear ramp',()=>{
  const source=score();source.tempoMap=[{beat:4,bpm:60,transition:'linear'}];
  const xml=decode.decode(scoreToXml(source));
  assert.match(xml,/<sound tempo="90"\/>/);
  assert.match(xml,/<sound tempo="60"\/>/);
  assert.match(xml,/<metronome print-object="no">/);
  assert.match(xml,/<words>rit\.<\/words>/);
  assert.match(xml,/name="guitarist-companion-tempo-map"/);
  assert.equal(source.tempoMap.length,1);
});

test('MusicXML reopening restores expressive pitches, ties, dynamics, techniques and performed durations',async()=>{
  const source=score();source.parts[0].notes=[
    note(0,.5,60,{expression:{dynamic:'ppp',articulations:['accent'],text:'dolce & sopra'}}),
    note(1,1,64,{expression:{dynamic:'fff',techniques:['dead-note','palm-mute','slap','pop'],fingering:'p'}}),
    note(3,2,67,{expression:{dynamic:'mp',articulations:['staccato'],techniques:['vibrato','slide','hammer-on','pull-off','pinch-harmonic','tap'],bend:{semitones:2,release:true}}}),
  ];
  const restored=await parseMusicXml(decode.decode(scoreToXml(source)));
  assert.deepEqual(restored.parts[0].notes.map(row=>[row.beat,row.duration,row.midi]),[[0,.5,60],[1,1,64],[3,1,67],[4,1,67]]);
  assert.deepEqual(restored.parts[0].notes.filter(row=>row.expression).map(row=>row.expression),source.parts[0].notes.map(row=>row.expression));
  assert.equal(restored.parts[0].notes[2].tieStart,true);
  assert.equal(restored.parts[0].notes[3].tieEnd,true);
  const played=value=>performedScoreTiming(value).notes.map(row=>[row.beat,row.duration,row.midi,row.velocity]);
  assert.deepEqual(played(restored),played(source));
  const midi=value=>{const file=new Midi(scoreToMidi(value));return file.tracks.flatMap(track=>track.notes).map(row=>[row.ticks,row.durationTicks,row.midi,row.velocity]);};
  assert.deepEqual(midi(restored),midi(source));
});

test('MusicXML reopening recovers the exact authored ramp instead of the exported staircase',async()=>{
  const source=score();source.tempo=117.5;
  source.tempoMap=[{beat:0,bpm:117.5},{beat:6.5,bpm:63.25,transition:'linear'},{beat:7.5,bpm:148.7,transition:'step'}];
  const restored=await parseMusicXml(decode.decode(scoreToXml(source)));
  assert.equal(restored.tempo,117.5);
  assert.deepEqual(restored.tempoMap,source.tempoMap);
  const timing=value=>planPractice(value,{lastMeasure:2}).notes.map(row=>[row.time,row.duration,row.midi]);
  assert.deepEqual(timing(restored),timing(source));
});

test('arrangement applies source and generated expression overrides to the actual exported notes',async()=>{
  const source=score();source.key='C';source.parts[0].chords=[{beat:0,symbol:'C'},{beat:4,symbol:'G7'}];
  const original=arrangeScore(source,'guitar',{mode:'combined'}),generated=original.part.notes.find(row=>row.editId.startsWith('accompaniment:'));
  assert.ok(generated);
  const expressionOverrides=updateNoteExpressionOverrides(['source:0',generated.editId],[],{dynamic:'pp',articulations:['staccato'],bend:{semitones:1}});
  const arranged=arrangeScore(source,'guitar',{mode:'combined',expressionOverrides});
  const edited=arranged.part.notes.filter(row=>['source:0',generated.editId].includes(row.editId));
  assert.equal(edited.length,2);
  assert.ok(edited.every(row=>row.expression.dynamic==='pp'));
  assert.ok(edited.every(row=>Object.getOwnPropertyDescriptor(row,'editId').enumerable===false));
  const reopened=await parseMusicXml(decode.decode(scoreToXml(arranged.score)));
  assert.equal(reopened.parts[0].notes.filter(row=>row.expression?.dynamic==='pp').length,2);
});

const xmlEscape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function expressionMetadata(xml,expression){
  return xml.replace(/guitarist-companion-expression:[\s\S]*?<\/other-notation>/,
    'guitarist-companion-expression:'+xmlEscape(JSON.stringify({version:1,expression}))+'</other-notation>');
}

test('invalid optional bend metadata cannot block an otherwise valid MusicXML import',async()=>{
  const source=score();source.parts[0].notes=[note(0,1,127,{expression:{bend:{semitones:0}}})];
  const xml=expressionMetadata(decode.decode(scoreToXml(source)),{bend:{semitones:12}});
  const restored=await parseMusicXml(xml);
  assert.equal(restored.parts[0].notes[0].midi,127);
  assert.equal(restored.parts[0].notes[0].duration,1);
  assert.equal(restored.parts[0].notes[0].expression,undefined);
  assert.match(restored.warnings.join(' '),/nootexpressie.*ongeldig/);
  assert.equal(verifyScore(restored),restored);
});

test('optional metadata cannot override the written MusicXML duration when a later expression is edited',async()=>{
  const source=score();source.parts[0].notes=[note(0,1,60,{expression:{dynamic:'p'}})];
  for(const duration of [256,'invalid']){
    const xml=expressionMetadata(decode.decode(scoreToXml(source)),{dynamic:'pp',duration});
    const restored=await parseMusicXml(xml);
    assert.deepEqual(restored.parts[0].notes[0].expression,{dynamic:'p'});
    assert.match(restored.warnings.join(' '),/geschreven MusicXML-duur is behouden/);
    const changed=applyNoteExpression(restored,restored.parts[0].id,['source:0'],{dynamic:'ff'});
    assert.equal(changed.parts[0].notes[0].duration,1);
  }
});

test('a ramp discontinuity keeps its incoming endpoint and exact authored map through XML and project reopening',async()=>{
  const source=score();source.tempoMap=[{beat:0,bpm:120},{beat:4,bpm:80,transition:'linear',beforeBpm:100},{beat:8,bpm:60,transition:'linear'}];
  const restored=await parseMusicXml(decode.decode(scoreToXml(source)));
  assert.deepEqual(restored.tempoMap,source.tempoMap);
  assert.deepEqual(parseProject(projectBytes(source,'guitar',{})).score.tempoMap,source.tempoMap);
  for(const beforeBpm of [null,'100',14,1001]){
    const malformed=structuredClone(source);malformed.tempoMap[1].beforeBpm=beforeBpm;
    assert.throws(()=>verifyScore(malformed),/ongeldige tempogegevens/);
  }
  const badTransition=structuredClone(source);badTransition.tempoMap[1].transition='step';
  assert.throws(()=>verifyScore(badTransition),/ongeldige tempogegevens/);
  const xml=decode.decode(scoreToXml(source)).replace('beforeBpm&quot;:100','beforeBpm&quot;:1001');
  const fallback=await parseMusicXml(xml);
  assert.match(fallback.warnings.join(' '),/Extra tempocurve is ongeldig/);
  assert.ok(fallback.tempoMap.every(point=>point.beforeBpm===undefined));
});

test('printed provenance identifies derived music and expression edits without inheriting source verification',()=>{
  const source=score();source.recognition={sourceVerified:true};
  assert.deepEqual(scoreProvenance(source),{edited:false,label:'Melodie gecontroleerd aan de bron'});
  for(const settings of [{expressionOverrides:[{id:'source:0',expression:{dynamic:'p'}}]},
    {voicingOverrides:[{beat:0,frets:[null,3,2,0,1,0]}]}]){
    assert.equal(scoreProvenance(source,settings).edited,true);
    assert.match(scoreProvenance(source,settings).label,/bewerking controleren/);
  }
  source.compositionEdits={kind:'derived-composition',outputVerified:false};
  assert.equal(scoreProvenance(source).edited,true);
  assert.match(scoreProvenance(source).label,/bewerking controleren/);
  assert.equal(source.recognition.sourceVerified,true);
});

test('MIDI follows the incoming ramp endpoint and the tempo jump on the same boundary',()=>{
  const source=score();source.tempoMap=[{beat:0,bpm:120},{beat:4,bpm:80,transition:'linear',beforeBpm:100},{beat:8,bpm:60,transition:'linear'}];
  const midi=new Midi(scoreToMidi(source)),ppq=midi.header.ppq;
  assert.ok(Math.abs(midi.header.tempos.find(point=>point.ticks===2*ppq).bpm-110)<.001);
  assert.ok(Math.abs(midi.header.tempos.find(point=>point.ticks===4*ppq).bpm-80)<.001);
  const plan=planPractice(source,{lastMeasure:2});
  assert.ok(Math.abs(midi.header.ticksToSeconds(8*ppq)-plan.duration)<.003);
  const midiNotes=midi.tracks.flatMap(track=>track.notes).sort((a,b)=>a.ticks-b.ticks);
  for(const [index,played] of plan.notes.entries()){
    assert.ok(Math.abs(midiNotes[index].time-played.time)<.003);
    assert.ok(Math.abs(midiNotes[index].duration-played.duration)<.003);
  }
});
