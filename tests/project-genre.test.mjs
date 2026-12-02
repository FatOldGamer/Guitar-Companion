import assert from 'node:assert/strict';
import { test } from 'node:test';
import { genreKeyChoices, genrePitchText, harmonyProjectGenre, projectGenre, sharpWrittenScore } from '../src/project-genre.mjs';
import { parseHarmonyChord } from '../src/harmony-theory.mjs';

test('oude projecten openen als Standaard en de greepkeuze leest hetzelfde projectgenre', () => {
  assert.equal(projectGenre({}), 'standaard');
  assert.equal(harmonyProjectGenre({}), 'any');
  assert.equal(harmonyProjectGenre({ projectGenre: 'akoestisch' }), 'acoustic');
  assert.equal(harmonyProjectGenre({ projectGenre: 'klassiek' }), 'classical');
  assert.equal(harmonyProjectGenre({ projectGenre: 'rock' }), 'rock');
});

test('rock spelt bemolde tonen enharmonisch en houdt verlaagde akkoordgraden hoorbaar hetzelfde', () => {
  const source = 'E♭ · B♭maj7/E♭ · ♭VII · ♭9';
  assert.equal(genrePitchText(source, 'jazz'), source);
  assert.equal(genrePitchText(source, 'rock'), 'D# · A#maj7/D# · verlaagde VII · verlaagde 9');
  const note = { midi: 58, accidental: 'flat', spelling: { step: 'B', alter: -1, octave: 3 } };
  const score = { parts: [{ notes: [note] }] };
  assert.deepEqual(sharpWrittenScore(score, 'rock').parts[0].notes, [{ midi: 58 }]);
  assert.equal(note.accidental, 'flat');
});

test('rock keeps all 12 roots, the same sounding octave and parseable chord text', () => {
  assert.deepEqual(genreKeyChoices(['Bb', 'Gb'], 'rock'), ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']);
  assert.equal(genrePitchText('Cb4 B#4', 'rock', { octave: true }), 'B3 C5');
  assert.equal(genrePitchText('Stemming Es · akkoord Bb7b9/Eb', 'rock'), 'Stemming D# · akkoord A#7 verlaagde 9/D#');
  const original = 'B♭7(♭9)/E♭';
  const exported = genrePitchText(original, 'rock', { syntax: true });
  assert.equal(exported, 'A#7(b9)/D#');
  assert.deepEqual(parseHarmonyChord(exported).pitchClasses, parseHarmonyChord(original).pitchClasses);
  assert.equal(parseHarmonyChord(exported).bass, parseHarmonyChord(original).bass);
  const altered = 'Ab#5';
  const alteredExport = genrePitchText(altered, 'rock', { syntax: true });
  assert.equal(alteredExport, 'G#(#5)');
  assert.deepEqual(parseHarmonyChord(alteredExport).pitchClasses, parseHarmonyChord(altered).pitchClasses);
});
