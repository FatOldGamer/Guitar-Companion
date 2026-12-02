import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keySignatureFifths, measureTonalities, openingTonality, tonalityLabel } from '../src/score-tonality.mjs';
import { defaultNoteEntryPitch, stepNoteEntryPitch } from '../src/note-entry.mjs';
import { arrangeScore } from '../src/arrangement.mjs';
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
  assert.equal(tonalityLabel(key,'rock'),'A# groot');
  assert.equal(tonalityLabel(key,'standaard'),'Bb groot');
  assert.equal(tonalityLabel(openingTonality(initial),'standaard'),'C groot');
});

test('an independent part retains its own grid and a missing key has a visible dash', () => {
  const part={...initial.parts[0],key:'Am',measures:[{...measures[0],key:'C#',mode:'minor'}]};
  assert.equal(tonalityLabel(openingTonality(initial,part),'standaard'),'C# klein');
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
