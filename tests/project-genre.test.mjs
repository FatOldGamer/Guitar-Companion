import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asciiPitchText, genreKeyChoices, genrePitchText, harmonyProjectGenre, projectGenre, projectGenres, sharpWrittenScore } from '../src/project-genre.mjs';
import { parseHarmonyChord } from '../src/harmony-theory.mjs';
import { outputFileTitle } from '../src/output-dialog.mjs';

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
  assert.equal(genrePitchText(source, 'rock'), 'D♯ · A♯maj7/D♯ · verlaagde VII · verlaagde 9');
  const note = { midi: 58, accidental: 'flat', spelling: { step: 'B', alter: -1, octave: 3 } };
  const score = { parts: [{ notes: [note] }] };
  assert.deepEqual(sharpWrittenScore(score, 'rock').parts[0].notes, [{ midi: 58 }]);
  assert.equal(note.accidental, 'flat');
});

test('rock keeps all 12 roots, the same sounding octave and parseable chord text', () => {
  assert.deepEqual(genreKeyChoices(['Bb', 'Gb'], 'rock'), ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']);
  assert.equal(genrePitchText('Cb4 B#4', 'rock', { octave: true }), 'B3 C5');
  assert.equal(genrePitchText('Stemming Es · akkoord Bb7b9/Eb', 'rock'), 'Stemming D♯ · akkoord A♯7 verlaagde 9/D♯');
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

test('typographic labels share one convention while editable and filename strings use ASCII', () => {
  for (const genre of projectGenres.filter(genre => genre !== 'rock')) {
    assert.equal(genrePitchText('Bb groot · F#4 · BbΔ7/Eb · bIV · C7#11', genre),
      'B♭ groot · F♯4 · B♭Δ7/E♭ · ♭IV · C7♯11');
    assert.equal(genrePitchText('B♭ groot · F♯4', genre, { syntax: true }), 'Bb groot · F#4');
  }
  assert.equal(asciiPitchText('B𝄪b · E𝄫 · A♯ B♭'), 'B##b · Ebb · A# Bb');
  assert.equal(genrePitchText('Bron Bb-blues.pdf · noot Bb3 · positie #42', 'jazz'),
    'Bron Bb-blues.pdf · noot B♭3 · positie #42');
  assert.equal(outputFileTitle('Blues in B♭ en F♯', 'Gitaar'),'Blues in Bb en F# – Gitaar');
});

test('Rock keeps the standard instrument name and theoretical sharps where explicitly shown', () => {
  assert.equal(genrePitchText('Trompet in Bes · geschreven Bes · Bes-instrument', 'rock'),
    'Trompet in Bes · geschreven A♯ · A♯-instrument');
  assert.equal(genrePitchText('Partij: Trompet in Bes selecteren', 'rock'),
    'Partij: Trompet in Bes selecteren');
  assert.equal(genrePitchText('A# B# C##', 'rock', { preserveSharps: true }), 'A♯ B♯ C♯♯');
  assert.equal(genrePitchText('A# B# C##', 'rock'), 'A♯ C D');
});
