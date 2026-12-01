import assert from 'node:assert/strict';
import test from 'node:test';
import { joinRecognizedMeasures } from '../src/recognized-measures.mjs';

function example() {
  const measures = Array.from({ length:4 }, (_, i) => ({ start:i * 4, length:4, numerator:4, denominator:4, label:String(i) }));
  measures[0].repeatStart = true;
  measures[2].repeatEnd = 2;
  measures[3].key = 'F';
  const part = {
    notes:[{ beat:4, duration:1 }, { beat:8, duration:1.5 }, { beat:9.5, duration:1.5 }, { beat:12, duration:4 }],
    chords:[{ beat:4, symbol:'Bb' }, { beat:9.5, symbol:'F+7' }],
    graceNotes:[{ beat:8.5, midi:60 }],
  };
  return { measures, parts:[part], tempoMap:[{ beat:0, bpm:90 }, { beat:9.5, bpm:105 }], recognition:{ reviewRequired:true }, warnings:[] };
}

const candidates = [{ firstIndex:1, splitBeat:1, length:4 }];

test('joining a false barline preserves events and renumbers from corroborated print labels', () => {
  const original = example();
  const repaired = joinRecognizedMeasures(original, candidates, 1);
  assert.equal(repaired.recognition.joinedMeasures, 1);
  assert.deepEqual(repaired.measures.map(bar => [bar.label, bar.start, bar.length, bar.repeatStart, bar.repeatEnd, bar.key]), [
    ['1', 0, 4, true, undefined, undefined], ['2', 4, 4, undefined, 2, undefined], ['3', 8, 4, undefined, undefined, 'F'],
  ]);
  assert.deepEqual(repaired.parts[0].notes.map(note => [note.beat, note.duration]), [[4, 1], [5, 1.5], [6.5, 1.5], [8, 4]]);
  assert.deepEqual(repaired.parts[0].chords, [{ beat:4, symbol:'Bb' }, { beat:6.5, symbol:'F+7' }]);
  assert.deepEqual(repaired.parts[0].graceNotes, [{ beat:5.5, midi:60 }]);
  assert.deepEqual(repaired.tempoMap, [{ beat:0, bpm:90 }, { beat:6.5, bpm:105 }]);
  assert.equal(original.parts[0].notes[1].beat, 8);
});

test('keeps the source measures when an event does not fit or a repeat begins on the split', () => {
  const original = example();
  original.parts[0].chords.push({ beat:6, symbol:'D7' });
  assert.equal(joinRecognizedMeasures(original, candidates), original);
  original.parts[0].chords.pop();
  original.measures[2].repeatStart = true;
  assert.equal(joinRecognizedMeasures(original, candidates), original);
});
