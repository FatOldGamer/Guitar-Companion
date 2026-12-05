import assert from 'node:assert/strict';
import test from 'node:test';
import { refineOrchestra } from '../src/core/audio-orchestra.ts';

const notes = (pitch, first = 0.2, count = 12) => Array.from({ length: count }, (_, i) => ({
  beat: first + i * 0.37, duration: 0.24, midi: pitch + i % 5, velocity: 0.8,
}));
const part = (id, name, program, events) => ({ id, name, program, instrument: 'other', notes: events, chords: [] });
const score = (parts, tempo = 120) => ({
  title: 'Orkestproef', tempo, tempoMap: [{ beat: 0, bpm: tempo }],
  measures: Array.from({ length: 5 }, (_, i) => ({ start: i * 4, length: 4, numerator: 4, denominator: 4 })), parts,
});

test('consensus aligns different raw beat clocks and adds a missing, locally supported note only once', () => {
  const all = notes(67);
  const initial = score([part('viool', 'violin', 40, all.filter((_, i) => i !== 5))]);
  const frozen = structuredClone(initial);
  const left = score([part('g', 'violin', 40, all)]);
  const alternate = all.map(({ beat, duration, ...note }) => ({ ...note, beat: beat * 0.75, duration: duration * 0.75 }));
  const right = score([part('h', 'Viool', 40, alternate)], 90);
  const result = refineOrchestra(initial, left, right);
  assert.deepEqual(initial, frozen);
  assert.equal(result.recovered, 1);
  assert.equal(result.reinforced, 11);
  assert.equal(result.contested, 0);
  assert.equal(result.parts[0].name, 'Viool');
  const recovered = result.parts[0].notes.find((note) => note.audioEvidence === 'recovered');
  assert.equal(recovered.midi, all[5].midi);
  assert.ok(Math.abs(recovered.beat - all[5].beat) < 1e-8);
});

test('keeps simultaneous attacks in separate primary lanes and does not add a competing instrument', () => {
  const events = notes(67);
  const first = part('soloviool', 'violin', 40, events);
  const second = part('rivoel', 'Violin 2', 40, events.map((note) => ({ ...note, duration: 0.16 })));
  const primary = score([first, second]);
  const left = score([part('x', 'flute', 73, events)]);
  const right = score([part('y', 'flute', 73, events)]);
  const result = refineOrchestra(primary, left, right);
  assert.deepEqual(result.parts, [first, second]);
  assert.equal(result.recovered, 0);
});

test('a different recognized program is marked contested and the primary note and program remain', () => {
  const events = notes(70);
  const primary = score([part('a', 'clarinet', 71, events)]);
  const left = score([part('l', 'flute', 73, events)]);
  const result = refineOrchestra(primary, left, left);
  assert.equal(result.contested, 12);
  assert.equal(result.recovered, 0);
  assert.equal(result.parts[0].program, 71);
  result.parts[0].notes.forEach(({ audioEvidence, ...note }, i) => {
    assert.equal(audioEvidence, 'contested');
    assert.deepEqual(note, events[i]);
  });
});

test('requires a separate consistent whole-instrument line and a supported instrument name', () => {
  const primary = score([part('a', 'cello', 42, notes(48))]);
  const independent = notes(74, 0.4, 9);
  const front = score([part('l', 'flute', 73, independent)]);
  const back = score([part('r', 'Dwarsfluit', 73, independent)]);
  const result = refineOrchestra(primary, front, back);
  assert.equal(result.recovered, 9);
  assert.deepEqual(result.parts.map(({ name, program }) => [name, program]), [['Cello', 42], ['Dwarsfluit', 73]]);
  for (const alternate of [
    score([part('r', 'violin', 73, independent)]),
    score([part('r', 'flute', 73, independent.slice(0, 5))]),
    score([part('r', 'flute', 73, independent.map((note) => ({ ...note, beat: note.beat + 0.12 })))]),
    undefined,
  ]) assert.equal(refineOrchestra(primary, front, alternate).recovered, 0);
});
