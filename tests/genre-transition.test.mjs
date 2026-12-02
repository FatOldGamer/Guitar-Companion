import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrangeScore } from '../src/arrangement.mjs';
import { changeProjectGenre } from '../src/genre-transition.mjs';
import { parseHarmonyChord } from '../src/harmony-theory.mjs';
import { createPartsWorkspace } from '../src/parts-workspace.mjs';
import { projectGenres } from '../src/project-genre.mjs';
import { parseProject, projectBytes } from '../src/project.mjs';
import { keyForGenre, measureTonalities } from '../src/score-tonality.mjs';

const measures = ['A#', 'D#', 'G#', 'G'].map((key, index) => ({
  start: index * 4, length: 4, numerator: 4, denominator: 4, label: String(index + 1), key, mode: 'major',
}));
const guitar = {
  id: 'guitar', name: 'Gitaar', instrument: 'guitar', tuning: [40, 45, 50, 55, 59, 64],
  notes: [
    { midi: 55, beat: 1, duration: 0.5, string: 3, fret: 0, spelling: {step: 'F', alter: 2, octave: 3}, chord: 'F##m' },
    { midi: 60, beat: 5, duration: 1.5, string: 2, fret: 1, spelling: {step: 'B', alter: 1, octave: 3} },
    { midi: 67, beat: 8, duration: 2, string: 1, fret: 3, spelling: {step: 'F', alter: 2, octave: 4} },
    { midi: 66, beat: 12, duration: 1, string: 1, fret: 2, spelling: {step: 'F', alter: 1, octave: 4} },
  ],
  chords: [
    { beat: 0, symbol: 'A#' },
    { beat: 1, symbol: 'F##m', authoredGrip: {symbol:'F##m', frets:[3,5,5,3,3,3], tuning:[40,45,50,55,59,64], capo:0} },
    { beat: 2, symbol: 'E#7/G##' },
    { beat: 3, symbol: 'D#(b9)' },
    { beat: 4, symbol: 'B#m' },
    { beat: 8, symbol: 'E#m' },
    { beat: 12, symbol: 'F#dim' },
    { beat: 13, symbol: 'N.C.' },
    { beat: 14, symbol: 'F abstruse bronvorm' },
  ],
};

function project() {
  const score = {
    title: 'Proef · genrewissel', key: 'A#', mode: 'major', projectGenre: 'rock',
    tempo: 90, tempoMap: [{beat:0,bpm:90},{beat:8,bpm:132}],
    measures,
    parts: [
      guitar,
      {
        id: 'trumpet', name: 'Trompet in Bes', instrument: 'other', notationTransposition: 'b-flat',
        key: 'D#', measures: [{...measures[0],key:'G#'},{...measures[1],key:'A#'}],
        notes: [{midi:60,beat:0,duration:1}], chords: [{beat:0,symbol:'E#m'},{beat:4,symbol:'E#'}],
      },
    ],
  };
  return createPartsWorkspace({
    score, partId: 'guitar',
    settings: { targetKey: 'A#', chordSymbolOverrides: [{id:'chord:2',symbol:'E#7/G##',transposition:0}] },
    partStates: {
      trumpet: { settings: {targetKey:'G#'}, practice: {bpm:115,attempts:[]} },
    },
  });
}

function pitches(score) {
  return score.parts.map(({ id, notes, chords }) => ({
    id,
    notes: notes.map(({ midi, beat, duration, string, fret }) => [midi, beat, duration, string, fret]),
    chords: chords.map(({ beat, symbol }) => {
      const { status, root, bass, intervals } = parseHarmonyChord(symbol);
      return [beat, status, root, bass, intervals];
    }),
  }));
}

test('switching from Rock respells the major keys, all measure events and each independent party in all five genres', () => {
  for (const genre of projectGenres.filter((name) => name !== 'rock')) {
    const original = project(), archived = structuredClone(original);
    const changed = changeProjectGenre(original, genre);
    assert.equal(changed.score.projectGenre, genre);
    assert.equal(changed.score.key, 'Bb');
    assert.equal(changed.settings.targetKey, 'Bb');
    assert.equal(changed.partStates.trumpet.settings.targetKey, 'Ab');
    assert.equal(changed.partStates.trumpet.practice.bpm, 115);
    assert.deepEqual(measureTonalities(changed.score).map(({key})=>key), ['Bb','Eb','Ab','G']);
    assert.deepEqual(measureTonalities(changed.score, changed.score.parts[1]).map(({key})=>key), ['Ab','Bb']);
    assert.deepEqual(changed.score.parts[0].chords.map(({ symbol }) => symbol), [
      'Bb','Gm','F7/A','Eb(b9)','Cm','Fm','F#dim','N.C.','F abstruse bronvorm',
    ]);
    assert.deepEqual(changed.score.parts[1].chords.map(({symbol})=>symbol), ['Fm','F']);
    assert.deepEqual(changed.score.parts[0].notes.map(({spelling})=>spelling?.step), ['G','C','G','F']);
    assert.equal(changed.score.parts[0].notes[0].chord, 'Gm');
    assert.equal(changed.score.parts[0].chords[1].authoredGrip.symbol, 'Gm');
    assert.deepEqual(changed.score.parts[0].chords[1].authoredGrip.frets, guitar.chords[1].authoredGrip.frets);
    assert.equal(changed.settings.chordSymbolOverrides[0].symbol, 'F7/A');
    assert.deepEqual(pitches(changed.score), pitches(original.score));
    const before = arrangeScore(original.score, 'guitar', original.settings);
    const after = arrangeScore(changed.score, 'guitar', changed.settings);
    assert.deepEqual(pitches(before.score), pitches(after.score));
    assert.deepEqual(changed.score.tempoMap, original.score.tempoMap);
    assert.deepEqual(original, archived);
  }
});

test('B-flat changes back into Rock as A# and survives saving and reopening', async () => {
  const source = project();
  const flat = changeProjectGenre(source, 'standaard');
  const again = changeProjectGenre({ ...source, ...flat }, 'rock');
  assert.equal(again.score.projectGenre, 'rock');
  assert.equal(again.score.key, 'A#');
  assert.deepEqual(again.score.parts[0].chords.slice(0,4).map(({ symbol }) => symbol), ['A#','Gm','F7/A','D#(b9)']);
  assert.deepEqual(pitches(again.score), pitches(source.score));
  const saved = await parseProject(projectBytes(again.score, 'guitar', again.settings, source.practice, again.partStates));
  assert.deepEqual(measureTonalities(saved.score).map(({key})=>key), ['A#','D#','G#','G']);
  assert.deepEqual(pitches(saved.score), pitches(source.score));
});

test('a genre change also handles a Rock display alias, while intentional spellings in accepted keys stay put', () => {
  const source = project();
  source.score.key = 'B♭';
  delete source.score.measures[0].key;
  assert.equal(changeProjectGenre(source,'jazz').score.parts[0].chords[1].symbol,'Gm');
  assert.equal(keyForGenre('C#', 'jazz'), 'C#');
  assert.equal(keyForGenre('D#', 'jazz'), 'Eb');
  assert.equal(keyForGenre('G#', 'klassiek'), 'Ab');
  assert.equal(keyForGenre('B♭', 'rock'), 'A#');
  assert.equal(keyForGenre('G#m', 'blues'), 'Abm');
});
