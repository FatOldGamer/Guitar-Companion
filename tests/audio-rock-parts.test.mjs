import assert from 'node:assert/strict';
import test from 'node:test';
import { refineRock } from '../src/core/audio-rock-parts.ts';

const notes = (pitch, count = 14) => Array.from({ length: count }, (_, i) => ({
  beat: i * 0.28 + 0.04, duration: 0.2, midi: pitch + i % 4, velocity: 0.8,
}));
const part = (id, name, program, events, channel = 0) => ({ id, name, program, channel, notes: events, chords: [] });
const score = (parts, tempo = 120) => ({ title: 'Rockproef', tempo, tempoMap: [{ beat: 0, bpm: tempo }], measures: [], parts });

test('rock layer evidence matches by physical time and keeps sounding notes and original programs', () => {
  const bass = part('bas', 'electric bass', 33, notes(29));
  const drummer = part('drums', 'Drums', 0, notes(36), 9);
  const guitar = part('gitaar', 'electric guitar', 30, notes(64));
  const primary = score([bass, drummer, guitar]);
  const foreignClock = bass.notes.map(({ beat, duration, ...note }) => ({ ...note, beat: beat * 0.75, duration: duration * 0.75 }));
  const variants = {
    bass: score([part('bass', 'electric bass (pick)', 34, foreignClock)], 90),
    drums: score([part('drums', 'Drums', 0, drummer.notes, 9)]),
    other: score([part('lead', 'electric guitar', 26, guitar.notes)]),
  };
  const frozen = structuredClone(primary);
  const refined = refineRock(primary, variants);
  assert.deepEqual(primary, frozen);
  assert.deepEqual(refined.isolated, ['drums', 'bass', 'guitar']);
  assert.deepEqual(refined.uncertain, []);
  assert.deepEqual(refined.parts.map(({ program }) => program), [33, 0, 30]);
  for (const [index, row] of refined.parts.entries()) {
    assert.ok(row.notes.every((note) => note.audioEvidence === 'reinforced'));
    assert.deepEqual(row.notes.map(({ audioEvidence, ...note }) => note), primary.parts[index].notes);
  }
});

test('generic residual corroboration names a guitar candidate without rewriting the MIDI program', () => {
  const synth = part('s', 'synth lead', 80, notes(56));
  const primary = score([synth]);
  const residual = score([part('r', 'synth lead', 80, synth.notes)]);
  const result = refineRock(primary, { other: residual });
  assert.match(result.parts[0].name, /^Gitaar mogelijk/);
  assert.equal(result.parts[0].audioCandidate, 'guitar');
  assert.equal(result.parts[0].program, 80);
  assert.ok(result.uncertain.includes('Gitaar onvoldoende bevestigd'));
  assert.deepEqual(result.parts[0].notes, synth.notes);
  const leakingBass = score([part('b', 'electric bass', 33, synth.notes)]);
  assert.deepEqual(refineRock(primary, { other: residual, bass: leakingBass }).parts, [synth]);
});

test('a strong explicit guitar stem replaces a mislabeled synth and marks notes heard only in the stem', () => {
  const voiced = notes(60);
  const synth = part('known', 'synth lead', 80, [...voiced, { midi: 28, beat: 4, duration: 0.3 }]);
  const extra = { midi: 65, beat: 4.12, duration: 0.2 };
  const other = score([part('g', 'electric guitar', 26, [...voiced, extra])]);
  const result = refineRock(score([synth]), { other });
  assert.deepEqual(result.isolated, ['guitar']);
  assert.equal(result.parts[0].name, 'Elektrische gitaar');
  assert.equal(result.parts[0].program, 26);
  assert.equal(result.parts[0].instrument, 'guitar');
  assert.equal(result.parts[0].notes.length, 15);
  assert.ok(result.parts[0].notes.every(({ midi }) => midi >= 60));
  assert.equal(result.parts[0].notes.at(-1).audioEvidence, 'isolated');
  assert.match(result.uncertain.at(-1), /klankvariant/);
});

test('weak or implausibly labeled stems preserve all original bass and drum data', () => {
  const bass = part('b', 'electric bass', 33, notes(33));
  const drum = part('d', 'Drums', 0, notes(37), 9);
  const primary = score([bass, drum]);
  const result = refineRock(primary, {
    bass: score([part('p', 'piano', 0, bass.notes)]),
    drums: score([part('d', 'Drums', 0, drum.notes.slice(0, 4), 9)]),
  });
  assert.deepEqual(result.parts, [bass, drum]);
  assert.deepEqual(result.isolated, []);
  assert.deepEqual(refineRock(primary, {}).parts, [bass, drum]);
});

test('one isolated guitar layer cannot replace two independent original tracks', () => {
  const line = notes(60);
  const one = part('first', 'synth lead', 80, line);
  const two = part('second', 'other', 81, line.map((note) => ({ ...note, duration: 0.18 })));
  const isolated = score([part('g', 'electric guitar', 26, line)]);
  const qualified = refineRock(score([one, two]), { other: isolated });
  assert.deepEqual(qualified.isolated, []);
  assert.deepEqual(qualified.parts.map(({ id, program, notes: events }) => ({ id, program, count: events.length })), [
    { id: 'first', program: 80, count: 14 }, { id: 'second', program: 81, count: 14 },
  ]);
});
