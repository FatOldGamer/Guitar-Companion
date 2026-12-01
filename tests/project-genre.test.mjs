import assert from 'node:assert/strict';
import { test } from 'node:test';
import { genrePitchText, harmonyProjectGenre, projectGenre, sharpWrittenScore } from '../src/project-genre.mjs';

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
