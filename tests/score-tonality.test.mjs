import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keySignatureFifths, measureTonalities, openingTonality, rockExplicitKey, rockWrittenPitch, tonalityLabel } from '../src/score-tonality.mjs';
import { defaultNoteEntryPitch, noteEntryKey, stepNoteEntryPitch } from '../src/note-entry.mjs';
import { arrangeScore } from '../src/arrangement.mjs';
import { applyCompositionOperation } from '../src/composition-operations.mjs';
import { describeTheorySelection, scoreTheory } from '../src/score-theory.mjs';
import { chordWorkspaceModel } from '../src/renderer/d5-chord-model.mjs';

const measures = Array.from({length:3},(_,index)=>({start:index*4,length:4,numerator:4,denominator:4,label:String(index+1)}));
const initial={
  key:'C',mode:'major',tempo:96,measures,
  parts:[{id:'guitar',name:'Gitaar',instrument:'guitar',notes:[],chords:[{beat:0,symbol:'Bb'},{beat:8,symbol:'F'}]}],
};

test('the first measure carries the actual opening key through arrangement, chord view and score theory', () => {
  const authored={...initial,measures:[{...measures[0],key:'Bb',mode:'major'},measures[1],{...measures[2],key:'F',mode:'minor'}]};
  const edited=arrangeScore(authored,'guitar',{mode:'original'});
  const key={key:'Bb',mode:'major'};
  assert.equal(edited.score.key,'C','Original transposition basis is independent of the authored key event.');
  assert.deepEqual(openingTonality(edited.score),key);
  assert.deepEqual(measureTonalities(edited.score),[key,key,{key:'F',mode:'minor'}]);
  const chords=chordWorkspaceModel({edited,settings:{},measure:2});
  assert.deepEqual(chords.openingKey,key);
  assert.deepEqual(chords.tonality,{key:'F',mode:'minor'});
  const theory=scoreTheory(edited.score);
  assert.deepEqual(theory.openingKey,key);
  assert.equal(theory.centers[2].key,'F');
  assert.equal(tonalityLabel(key,'rock'),'A♯ groot');
  assert.equal(tonalityLabel(key,'standaard'),'B♭ groot');
  assert.equal(tonalityLabel(openingTonality(initial),'standaard'),'C groot');
});

test('an independent part retains its own grid and a missing key has a visible dash', () => {
  const part={...initial.parts[0],key:'Am',measures:[{...measures[0],key:'C#',mode:'minor'}]};
  assert.equal(tonalityLabel(openingTonality(initial,part),'standaard'),'C♯ klein');
  assert.equal(tonalityLabel(openingTonality({...initial,key:''}),'rock'),'—');
  const {key:_,...unknown}=initial;
  const edited=arrangeScore(unknown,'guitar');
  assert.equal(tonalityLabel(chordWorkspaceModel({edited,settings:{}}).openingKey,'rock'),'—');
  assert.equal(tonalityLabel(scoreTheory(edited.score).openingKey,'rock'),'—');
  const analysis=describeTheorySelection(scoreTheory(edited.score),{genre:'rock'});
  assert.equal(analysis.advanced,'De toonsoort is niet ingesteld.');
  assert.deepEqual(analysis.scaleTones,[]);
});

test('the twelve selectable rock spellings permit staff rendering and diatonic entry in both modes', () => {
  const pitches = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  for (const key of pitches) for (const mode of ['major', 'minor']) {
    const part = initial.parts[0];
    const input = { score:{...initial,key,mode},part,settings:{} };
    assert.ok(Number.isInteger(keySignatureFifths(key,mode)));
    const note = defaultNoteEntryPitch(input);
    assert.ok(Number.isInteger(note.midi));
    assert.ok(stepNoteEntryPitch(note, 1, { key, mode }).midi > note.midi);
  }
  assert.equal(keySignatureFifths('A#','major'), keySignatureFifths('Bb','major'));
  assert.equal(keySignatureFifths('A#','minor'), 7);
});

test('extended Rock major keys share their exact written pitches across theory and the note editor', () => {
  for (const [key, flat] of [['G#', 'Ab'], ['D#', 'Eb'], ['A#', 'Bb']]) {
    const part = {...initial.parts[0], notes:[{midi:58, editId:'first', beat:0, duration:1}]};
    const score = {...initial, title:'Rock-voortekens', key, projectGenre:'rock', parts:[part]};
    for (const name of [key, flat]) assert.equal(rockExplicitKey({key:name, mode:'major'},'rock'),key);
    assert.equal(rockExplicitKey({key, mode:'minor'},'rock'),'');
    assert.equal(rockExplicitKey({key, mode:'major'},'jazz'),'');
    assert.deepEqual(rockWrittenPitch(60,key), {step:'B',alter:1,octave:3});
    assert.deepEqual(rockWrittenPitch(67,key), {step:'F',alter:2,octave:4});
    const description=describeTheorySelection(scoreTheory(score),{genre:'rock',noteIds:['first'],octaveShift:12});
    assert.equal(description.title,'A♯4');
    assert.equal(description.rockAccidentalsHint,'Kruisen staan bij de noten.');
    assert.ok(description.scaleTones.includes('F♯♯'));
    const expected={midi:60,spelling:{step:'B',alter:1,octave:3}};
    assert.deepEqual(stepNoteEntryPitch(part.notes[0],1,noteEntryKey({score,part},0)),expected);
    const result=applyCompositionOperation(score,'guitar',{noteIndices:[0]},{type:'diatonic',steps:1});
    assert.deepEqual(result.score.parts[0].notes.map(({midi,spelling})=>({midi,spelling})),[expected]);
    assert.equal(part.notes[0].midi,58);
  }
});

test('transposing Rock parts derive the extended key from the written staff', () => {
  const part = {id:'trumpet',name:'Trompet in Bes',instrument:'other',clef:'treble',notationTransposition:'b-flat',notes:[],chords:[]};
  const score = {...initial,key:'C#',projectGenre:'rock',parts:[part]};
  const context = {score,part};
  const key=noteEntryKey(context,0);
  assert.equal(key.rockKey,'D#');
  // The staff middle is written B♯4, so the concert pitch is A♯4.
  const middle=defaultNoteEntryPitch(context);
  assert.deepEqual(middle,{midi:70,spelling:{step:'A',alter:1,octave:4}});
  assert.deepEqual(stepNoteEntryPitch(middle,1,key),{midi:72,spelling:{step:'B',alter:1,octave:4}});
  assert.equal(noteEntryKey({score:{...score,key:'Bb'},part},0).rockKey,undefined,'Written C major uses its normal key signature.');
});
