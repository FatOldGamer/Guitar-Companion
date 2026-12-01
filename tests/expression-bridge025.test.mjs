import test from 'node:test';
import assert from 'node:assert/strict';
import {arrangeScore} from '../src/arrangement.mjs';
import {transposeExpressionPitches} from '../src/note-expression.mjs';
import {builderFromScore,applyCompositionEdit,remapArrangementState} from '../src/composition-model.mjs';
import {changeMeter,removeBuilderBar} from '../src/chord-builder-model.mjs';
import {scoreToXml} from '../src/export.mjs';
import {parseMusicXml} from '../src/sources.mjs';
import {projectBytes,parseProject} from '../src/project.mjs';

const fixture=()=>({title:'Expressiebrug',key:'C',tempo:90,
  measures:[0,4,8].map(start=>({start,length:4,numerator:4,denominator:4})),
  parts:[{id:'g',name:'Gitaar',instrument:'guitar',notes:[{beat:0,duration:1,midi:64},{beat:4,duration:1,midi:67},{beat:8,duration:1,midi:69}],chords:[]}]});
const xml=score=>new TextDecoder().decode(scoreToXml(score));
const reopened=async text=>(await parseMusicXml(text)).parts[0].notes;
const all=(text,pattern)=>[...text.matchAll(pattern)];

test('global and individual pitch changes carry absolute grace pitches without moving relative bends',()=>{
  const source=fixture();source.parts[0].notes[0].expression={grace:{midi:66,placement:'before'},bend:{semitones:2}};
  source.parts[0].graceNotes=[{beat:0,midi:66}];const before=structuredClone(source);
  const moved=arrangeScore(source,'g',{mode:'melody',targetKey:'D'}).part;
  assert.equal(moved.notes[0].midi,66);assert.equal(moved.notes[0].expression.grace.midi,68);
  assert.equal(moved.graceNotes[0].midi,68);assert.equal(moved.notes[0].expression.bend.semitones,2);
  const individual=arrangeScore(source,'g',{mode:'melody',targetKey:'D',noteOverrides:[{id:'source:0',shift:1}]}).part;
  assert.equal(individual.notes[0].midi,67);assert.equal(individual.notes[0].expression.grace.midi,69);
  assert.deepEqual(source,before);
});

test('grace pitch helper validates atomically and resolves settings-only anchors once per selected note',()=>{
  const expression={grace:{midi:126,placement:'on'},whammy:{semitones:-2}},before=structuredClone(expression);
  assert.throws(()=>transposeExpressionPitches(expression,2),/ongeldige waarde/);assert.deepEqual(expression,before);
  assert.deepEqual(transposeExpressionPitches(expression,-2),{grace:{midi:124,placement:'on'},whammy:{semitones:-2}});
  const source=fixture(),settings={mode:'melody',targetKey:'D',expressionOverrides:source.parts[0].notes.slice(0,2).map((note,index)=>({id:`source:${index}`,expression:{grace:{midi:61,placement:'before',anchorMidi:note.midi}}}))};
  const saved=parseProject(projectBytes(source,'g',settings)),arranged=arrangeScore(saved.score,'g',saved.settings).part;
  assert.deepEqual(arranged.notes.slice(0,2).map(note=>note.expression.grace),[{midi:63,placement:'before'},{midi:63,placement:'before'}]);
  const materialized=parseProject(projectBytes({...source,key:'D',parts:[arranged]},'g',{}));
  const again=arrangeScore(materialized.score,'g',{mode:'melody',targetKey:'D'}).part;
  assert.deepEqual(again.notes.slice(0,2).map(note=>note.expression.grace.midi),[63,63]);
});

test('meter scaling remaps the whole hairpin span and exports a split sustain with exactly one grace and one wedge',async()=>{
  const source=fixture();source.parts[0].notes=[{beat:0,duration:6,midi:64,expression:{grace:{midi:66,placement:'before',slash:true},hairpin:{kind:'crescendo',beats:8,toDynamic:'ff'}}},{beat:8,duration:1,midi:67}];
  const before=structuredClone(source),model=changeMeter(builderFromScore(source,'g'),'3/4',{strategy:'scale',barIndices:[0,1]}),result=applyCompositionEdit(source,'g',model).score;
  assert.deepEqual(result.measures.map(bar=>[bar.start,bar.length]),[[0,3],[3,3],[6,4]]);
  assert.deepEqual(result.parts[0].notes.map(note=>[note.beat,note.duration]),[[0,3],[3,1.5],[6,1]]);
  assert.equal(result.parts[0].notes[0].expression.hairpin.beats,6);assert.equal(result.parts[0].notes[1].expression,undefined);
  const text=xml(result);assert.equal(all(text,/<grace\b/g).length,1);assert.equal(all(text,/<wedge type="crescendo"/g).length,1);assert.equal(all(text,/<wedge type="stop"/g).length,1);
  const restored=await reopened(text);assert.equal(restored[0].expression.hairpin.beats,6);assert.equal(restored.filter(note=>note.expression?.grace).length,1);
  assert.deepEqual(source,before);
});

test('default hairpins retain their original full sustain when the written note fragments and overrides fan out',()=>{
  const source=fixture();source.parts[0].notes=[{beat:0,duration:6,midi:64,expression:{hairpin:{kind:'diminuendo'},grace:{midi:66,placement:'before'}}}];
  const model=changeMeter(builderFromScore(source,'g'),'3/4',{strategy:'scale',barIndices:[0,1]}),{score,mapping}=applyCompositionEdit(source,'g',model);
  assert.equal(score.parts[0].notes[0].expression.hairpin.beats,4.5);assert.equal(score.parts[0].notes[1].expression,undefined);
  const initial={settings:{expressionOverrides:[{id:'source:0',expression:{grace:{midi:65,placement:'on',anchorMidi:64},hairpin:{kind:'crescendo',beats:8}}},{id:'accompaniment:0:0',expression:{hairpin:{kind:'diminuendo',beats:8}}}]}},before=structuredClone(initial);
  const {state}=remapArrangementState(initial,mapping),overrides=state.settings.expressionOverrides;
  assert.equal(overrides[0].expression.hairpin.beats,6);assert.equal(overrides[0].expression.grace.anchorMidi,64);
  assert.deepEqual(overrides[1],{id:'source:1',expression:{}});assert.equal(overrides[2].expression.hairpin.beats,6);
  assert.deepEqual(initial,before);
});

test('deleting the original attack never invents a new grace or hairpin on the remaining tied tail',()=>{
  const source=fixture();source.parts.push({id:'other',name:'Tweede partij',instrument:'guitar',notes:[{beat:0,duration:6,midi:64,expression:{grace:{midi:66,placement:'on'},hairpin:{kind:'crescendo',beats:8}}}],chords:[]});
  const {score,mapping}=applyCompositionEdit(source,'g',removeBuilderBar(builderFromScore(source,'g'),0));
  assert.deepEqual(score.parts[1].notes.map(note=>[note.beat,note.duration,note.expression]),[[0,2,undefined]]);
  assert.deepEqual(mapping.parts.other.editedNoteAttacks,[false]);
});

test('current standard articulations, ornaments, fingers, tremolo and dynamics supersede stale optional metadata',async()=>{
  const source=fixture();source.parts[0].notes[0].expression={dynamic:'p',articulations:['staccato','let-ring'],ornaments:['trill'],fingering:'2',tremolo:{strokes:1},text:'dolce'};
  const text=xml(source),changed=text.replace('<staccato/>','<tenuto/>').replace('<trill-mark/>','<mordent/>').replace('<fingering>2</fingering>','<fingering>3</fingering>').replace('<tremolo type="single">1</tremolo>','<tremolo type="single">2</tremolo>').replace('<dynamics><p/></dynamics>','<dynamics><ff/></dynamics>');
  const expression=(await reopened(changed))[0].expression;
  assert.deepEqual(new Set(expression.articulations),new Set(['tenuto','let-ring']));assert.deepEqual(expression.ornaments,['mordent']);
  assert.equal(expression.fingering,'3');assert.deepEqual(expression.tremolo,{strokes:2});assert.equal(expression.dynamic,'ff');assert.equal(expression.text,'dolce');
  const removed=changed.replace('<tenuto/>','').replace('<mordent/>','').replace('<fingering>3</fingering>','').replace('<tremolo type="single">2</tremolo>','').replace('<dynamics><ff/></dynamics>','');
  assert.deepEqual((await reopened(removed))[0].expression,{articulations:['let-ring'],text:'dolce'});
});

test('monophonic written grace edits and removal take precedence over stale metadata and remain outside musical time',async()=>{
  const source=fixture();source.parts[0].notes[0].expression={grace:{midi:66,placement:'before',slash:true},text:'keep'};
  const text=xml(source),changed=text.replace(/(<note><grace[\s\S]*?<pitch>)<step>F<\/step><alter>1<\/alter>/,'$1<step>G</step>');
  const notes=await reopened(changed);assert.equal(notes[0].expression.grace.midi,67);assert.equal(notes[0].beat,0);assert.equal(notes[0].duration,1);
  const removed=changed.replace(/<note><grace\b[\s\S]*?<\/note>/,'');assert.deepEqual((await reopened(removed))[0].expression,{text:'keep'});
});

test('current standard wedge endpoints and kind override metadata, while removing a complete wedge clears it',async()=>{
  const source=fixture();source.parts[0].notes[0].expression={hairpin:{kind:'crescendo',beats:6,toDynamic:'f'},text:'keep'};
  const text=xml(source),divisions=Number(/<divisions>(\d+)<\/divisions>/.exec(text)[1]),changed=text.replace('<wedge type="crescendo"','<wedge type="diminuendo"').replace(/(<wedge type="stop"[\s\S]*?<offset>)\d+(<\/offset>)/,(_,start,end)=>`${start}${divisions/2}${end}`);
  const expression=(await reopened(changed))[0].expression;
  assert.equal(expression.hairpin.kind,'diminuendo');assert.equal(expression.hairpin.beats,4.5);assert.equal(expression.hairpin.toDynamic,'f');
  const removed=text.replace(/<direction[^>]*><direction-type><wedge\b[\s\S]*?<\/direction>/g,'');
  assert.deepEqual((await reopened(removed))[0].expression,{text:'keep'});
});

test('standard harmonic edits retain precise metadata-only distinctions and avoid duplicating chord dynamics',async()=>{
  const source=fixture();source.parts[0].notes=[{beat:0,duration:1,midi:64,expression:{dynamic:'p',techniques:['pinch-harmonic'],text:'dolce'}},{beat:0,duration:1,midi:67}];
  const text=xml(source),same=await reopened(text);assert.deepEqual(same[0].expression,source.parts[0].notes[0].expression);assert.equal(same[1].expression,undefined);
  const changed=text.replace('<harmonic><artificial/></harmonic>','<harmonic><natural/></harmonic>');
  assert.deepEqual((await reopened(changed))[0].expression,{dynamic:'p',techniques:['natural-harmonic'],text:'dolce'});
});

test('native hammer and pull marks replace stale common techniques without deleting metadata-only instructions',async()=>{
  const source=fixture();source.parts[0].notes[0].expression={techniques:['hammer-on','palm-mute'],text:'poco'};
  const changed=xml(source).replace('<other-technical>hammer-on</other-technical>','<pull-off type="start">P</pull-off>');
  assert.deepEqual((await reopened(changed))[0].expression,{techniques:['palm-mute','pull-off'],text:'poco'});
  const removed=changed.replace('<pull-off type="start">P</pull-off>','');
  assert.deepEqual((await reopened(removed))[0].expression,{techniques:['palm-mute'],text:'poco'});
});
