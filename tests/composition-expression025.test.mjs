import test from 'node:test';
import assert from 'node:assert/strict';
import * as midiPackage from '@tonejs/midi';
import {NOTE_DYNAMICS,NOTE_ARTICULATIONS,NOTE_TECHNIQUES,NOTE_ORNAMENTS,NOTE_EXPRESSION_LABELS,
  validateNoteExpression,applyNoteExpression,performedNoteExpression,noteExpressionLabels} from '../src/note-expression.mjs';
import {scoreToXml,scoreToMidi} from '../src/export.mjs';
import {parseMusicXml,musicParts} from '../src/sources.mjs';
import {projectBytes,parseProject} from '../src/project.mjs';
import {measureSegments,planBeams,scoreProvenance,techniqueMarks} from '../src/notation.mjs';
const decode=new TextDecoder(),Midi=midiPackage.Midi??midiPackage.default?.Midi;
const bar=start=>({start,length:4,numerator:4,denominator:4});
const source=()=>({title:'Compositieexpressie',tempo:90,key:'C',measures:[bar(0),bar(4)],parts:[{
  id:'g',name:'Gitaar',instrument:'guitar',notes:[{beat:0,duration:1,midi:64,string:1,fret:0},{beat:1,duration:1,midi:67,string:1,fret:3},{beat:4,duration:1,midi:69,string:1,fret:5}],chords:[]}]});

test('the broadened expression vocabulary has complete labels and survives a project without changing source IDs',()=>{
  for(const [field,values]of [['dynamic',NOTE_DYNAMICS],['articulations',NOTE_ARTICULATIONS],['techniques',NOTE_TECHNIQUES],['ornaments',NOTE_ORNAMENTS]]){
    assert.equal(new Set(values).size,values.length);
    for(const value of values){
      assert.ok(NOTE_EXPRESSION_LABELS[field][value],`${field}:${value}`);
      const expression={[field]:field==='dynamic'?value:[value]};
      validateNoteExpression(expression);
      const original=source(),edited=applyNoteExpression(original,'g',['source:0','source:2'],expression);
      assert.equal(edited.parts[0].notes[1],original.parts[0].notes[1]);
      assert.deepEqual(edited.parts[0].notes.map(n=>[n.beat,n.duration,n.midi]),original.parts[0].notes.map(n=>[n.beat,n.duration,n.midi]));
      assert.deepEqual(parseProject(projectBytes(edited,'g',{})).score,edited);
      assert.ok(noteExpressionLabels(edited.parts[0].notes[0]).every(label=>typeof label==='string'&&label.length));
    }
  }
});

test('all new articulation, ornament and playing-effect choices are real visible standard XML plus lossless metadata',async()=>{
  const originals=source(),expressions=[
    {dynamic:'sfz',articulations:['marcato','staccatissimo','fermata','breath','caesura','portato'],ornaments:['trill','mordent','inverted-turn'],tremolo:{strokes:2}},
    {techniques:['brush-down','pick-down','legato-slide','wide-vibrato','artificial-harmonic','rasgueado'],whammy:{semitones:-2,release:true}},
    {techniques:['arpeggio-up','tremolo-picking'],ornaments:['delayed-turn','inverted-mordent','shake','schleifer'],hairpin:{kind:'diminuendo',beats:4,toDynamic:'pppp'}},
  ];
  originals.parts[0].notes.forEach((note,i)=>note.expression=expressions[i]);
  const xml=decode.decode(scoreToXml(originals));
  for(const fragment of ['<strong-accent type="up"/>','<staccatissimo/>','<fermata type="upright"/>','<breath-mark/>','<caesura/>','<detached-legato/>',
    '<trill-mark/>','<mordent/>','<inverted-turn/>','<tremolo type="single">2</tremolo>','<bend-alter>-2</bend-alter>','<down-bow/>','<harmonic><artificial/></harmonic>',
    '<wedge type="diminuendo" number="1"/>','<wedge type="stop" number="1"/>','<dynamics><pppp/></dynamics>','<arpeggiate direction="up"/>'])assert.ok(xml.includes(fragment),fragment);
  assert.ok(!xml.includes('<marcato/>'),'The UI name maps to the standard strong-accent element.');
  assert.ok(!xml.includes('<breath/>'));
  const restored=await parseMusicXml(xml);
  assert.deepEqual(restored.parts[0].notes.map(note=>note.expression),expressions);
  assert.deepEqual(restored.parts[0].notes.map(note=>[note.beat,note.duration,note.midi]),originals.parts[0].notes.map(note=>[note.beat,note.duration,note.midi]));
});

test('parameterized grace notes stay outside the written clock but are actual exported grace notes and are preserved',async()=>{
  const original=source();original.parts[0].notes[0].expression={grace:{midi:66,placement:'before',slash:true}};
  original.parts[0].notes[1].expression={grace:{midi:65,placement:'on',slash:false}};
  const xml=decode.decode(scoreToXml(original));
  assert.match(xml,/<grace slash="yes" steal-time-previous="20"\/>/);
  assert.match(xml,/<grace slash="no" steal-time-following="20"\/>/);
  const restored=await parseMusicXml(xml);
  assert.deepEqual(restored.parts[0].notes.map(note=>[note.beat,note.duration,note.midi]),original.parts[0].notes.map(note=>[note.beat,note.duration,note.midi]));
  assert.deepEqual(restored.parts[0].notes.map(note=>note.expression),original.parts[0].notes.map(note=>note.expression));
  assert.deepEqual(restored.parts[0].graceNotes.map(note=>[note.beat,note.midi]),[[0,66],[1,65]]);
  assert.ok(noteExpressionLabels(original.parts[0].notes[0]).some(label=>label.includes('F♯')&&!label.includes('66')));
});

test('new attack and separation values have bounded, distinct real MIDI gates and velocities without invented fermata time',()=>{
  const make=(articulations,dynamic)=>performedNoteExpression({beat:0,duration:2,midi:64,expression:{articulations,...(dynamic?{dynamic}:{})}});
  assert.equal(make(['staccatissimo']).duration,.5);
  assert.equal(make(['portato']).duration,1.5);
  assert.equal(make(['spiccato']).duration,.7);
  assert.equal(make(['fermata']).duration,2);
  assert.ok(make(['marcato']).velocity>make(['accent']).velocity);
  assert.ok(make([], 'ffff').velocity>make([], 'pppp').velocity);
  const edited=source();edited.parts[0].notes[0].expression={dynamic:'pppp',articulations:['staccatissimo']};edited.parts[0].notes[1].expression={dynamic:'ffff',articulations:['marcato']};
  const midi=new Midi(scoreToMidi(edited));
  assert.equal(Math.round(midi.tracks[0].notes[0].velocity*127),16);
  assert.equal(Math.round(midi.tracks[0].notes[1].velocity*127),127);
});

test('strict parameter validation rejects malformed metadata, impossible bends and unsupported values atomically',()=>{
  for(const expression of [{ornaments:['turn','turn']},{ornaments:['fake']},{tremolo:{strokes:0}},{tremolo:{strokes:6}},{tremolo:{strokes:2,x:1}},
    {whammy:{semitones:-13}},{whammy:{semitones:1,release:2}},{grace:{midi:128,placement:'before'}},{grace:{midi:64,placement:'during'}},
    {grace:{midi:64,placement:'on',slash:'yes'}},{hairpin:{kind:'swell'}},{hairpin:{kind:'crescendo',beats:0}},{hairpin:{kind:'crescendo',toDynamic:'forte'}}])assert.throws(()=>validateNoteExpression(expression));
  const original=source(),before=structuredClone(original);original.parts[0].notes[0].midi=0;
  assert.throws(()=>applyNoteExpression(original,'g',['source:0'],{whammy:{semitones:-1}}),/buigdoel/);
  assert.deepEqual(original.parts[0].notes[0].expression,before.parts[0].notes[0].expression);
  const overflow=source();overflow.parts[0].notes[1].expression={hairpin:{kind:'crescendo',beats:20}};
  assert.throws(()=>scoreToXml(overflow),/voorbij het einde/);
});

test('standard external XML restores editable articulations, ornaments, technical marks, stems and enharmonic spelling',async()=>{
  const original=source();original.parts[0].notes[0]={beat:0,duration:1,midi:61,stem:'down',spelling:{step:'D',alter:-1,octave:4},accidental:'flat',expression:{
    articulations:['marcato','fermata','breath'],ornaments:['trill','mordent'],tremolo:{strokes:1},techniques:['pick-up','artificial-harmonic'],fingering:'2'}};
  const raw=decode.decode(scoreToXml(original)).replace(/<other-notation[^>]*>guitarist-companion-expression:[\s\S]*?<\/other-notation>/g,'');
  const restored=await parseMusicXml(raw),note=restored.parts[0].notes[0];
  assert.equal(note.midi,61);assert.equal(note.stem,'down');assert.deepEqual(note.spelling,{step:'D',alter:-1,octave:4});assert.equal(note.accidental,'flat');
  assert.deepEqual(new Set(note.expression.articulations),new Set(['marcato','fermata','breath']));
  assert.deepEqual(note.expression.ornaments,['trill','mordent']);assert.deepEqual(note.expression.tremolo,{strokes:1});
  assert.ok(note.expression.techniques.includes('pick-up'));assert.ok(note.expression.techniques.includes('artificial-harmonic'));assert.equal(note.expression.fingering,'2');
});

test('double and triple augmentation dots remain a single written duration and stemless notes never beam',async()=>{
  for(const [duration,dots]of [[1.75,2],[1.875,3]]){
    const original=source();original.parts[0].notes=[{beat:0,duration,midi:64,stem:'none'}];
    const plan=measureSegments(original.parts[0].notes,original.measures[0]);
    assert.equal(plan.segments[0].dots,dots);assert.equal(plan.segments[0].end,duration);
    const xml=decode.decode(scoreToXml(original));assert.match(xml,new RegExp('<type>quarter</type>'+'<dot/>'.repeat(dots)));assert.match(xml,/<stem>none<\/stem>/);
    const restored=await parseMusicXml(xml);assert.equal(restored.parts[0].notes[0].duration,duration);assert.equal(restored.parts[0].notes[0].stem,'none');
  }
  const segments=measureSegments([{beat:0,duration:.5,midi:64,stem:'none'},{beat:.5,duration:.5,midi:65,stem:'none'}],bar(0)).segments;
  assert.deepEqual(planBeams(segments,bar(0)),[]);
});

test('intentional all-rest compositions survive XML selection and reject untrusted composed metadata',async()=>{
  const original=source();original.parts[0]={...original.parts[0],notes:[],composed:true};
  const xml=decode.decode(scoreToXml(original));assert.match(xml,/guitarist-companion-composed-parts/);
  const restored=await parseMusicXml(xml);assert.equal(restored.parts[0].composed,true);assert.equal(restored.parts[0].notes.length,0);assert.equal(restored.measures.length,2);assert.equal(musicParts(restored).length,1);
  await assert.rejects(()=>parseMusicXml(xml.replace(/<miscellaneous-field name="guitarist-companion-composed-parts">[^<]*<\/miscellaneous-field>/,'')),/geen leesbare/);
  await assert.rejects(()=>parseMusicXml(xml.replace('[&quot;P1&quot;]','[&quot;unknown&quot;]')),/geen leesbare/);
  assert.equal(scoreProvenance({...source(),noteCompositionEdits:{version:1}},{}).edited,true);
  assert.equal(scoreProvenance({...source(),structureCompositionEdits:{version:1}},{}).edited,true);
});

test('engraved meanings are not duplicated as prose while TAB-only notation retains their readable instructions',()=>{
  const notes=[{beat:0,duration:1,midi:64,expression:{dynamic:'mf',articulations:['accent','fermata','let-ring'],ornaments:['trill'],tremolo:{strokes:2},grace:{midi:66,placement:'before'},techniques:['palm-mute'],text:'dolce'}}];
  const segments=measureSegments(notes,bar(0)).segments;
  const staff=techniqueMarks(segments,{staff:true})[0].label,tab=techniqueMarks(segments)[0].label;
  assert.equal(staff,'mf / let ring / P.M. / dolce');
  assert.match(tab,/fermata/);assert.match(tab,/tr/);assert.match(tab,/acciacc\.|appogg\./);assert.match(tab,/trem\. 2/);
});
