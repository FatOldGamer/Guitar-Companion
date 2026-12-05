import assert from 'node:assert/strict';
import test from 'node:test';
import { inferSoloPulse } from '../src/core/audio-solo-rhythm.ts';
import { tempoAt, tempoSeconds } from '../src/core/tempo.ts';

const meter = { numerator: 3, denominator: 4 };

function rubatoPhrase() {
  const periods = [0.83, 0.79, 0.71, 0.64, 0.59, 0.54, 0.61, 0.72, 0.86];
  const lead = 0.35;
  const pickup = 0.85;
  const barStarts = [lead + pickup];
  const notes = [{ startSeconds: lead, endSeconds: lead + 0.74, velocity: 0.61 }];
  for (const [bar, period] of periods.entries()) {
    const time = barStarts[bar];
    const pattern = bar % 2 ? [[0, 0.87], [1, 0.4], [1.5, 0.44], [2, 0.86]]
      : [[0, 0.67], [0.75, 0.19], [1, 0.44], [1.5, 0.42], [2, 0.78]];
    for (const [index, [beat, length]] of pattern.entries()) {
      const startSeconds = time + beat * period + 0.006 * Math.sin(index * 2.2);
      notes.push({ startSeconds, endSeconds: startSeconds + period * length,
        velocity: index === 0 ? 0.91 : 0.54 + 0.011 * index });
    }
    if (bar < periods.length - 1) barStarts.push(time + 3 * period);
  }
  return { notes, lead, barStarts };
}

test('solo inference keeps pickup timing, accelerando and ritardando across musical bars', () => {
  const { notes, lead, barStarts } = rubatoPhrase();
  const result = inferSoloPulse(notes, meter);
  assert.equal(result.estimated, true);
  assert.equal(result.downbeatSource, 'accent');
  assert.ok(result.pulseConfidence > 0.5);
  assert.ok(Math.abs(result.firstDownbeatSeconds - barStarts[0]) < 0.04, 'first complete measure follows the pickup');
  assert.ok(result.beatAtSeconds(lead) > 0 && result.firstDownbeatBeat > result.beatAtSeconds(lead));
  assert.equal(result.beatAtSeconds(0), 0);
  assert.equal(result.tempoMap[0].beat, 0);
  assert.ok(result.tempoMap.length > 3 && result.tempoMap.length < notes.length);
  const pulseTempo = (index) => tempoAt(result.tempoMap, result.beatAtSeconds(barStarts[index] + 0.23));
  assert.ok(pulseTempo(5) > pulseTempo(1) + 22, 'tempo speeds up within the performance');
  assert.ok(pulseTempo(5) > pulseTempo(7) + 22, 'tempo eases down within the performance');
  for (const [index, seconds] of barStarts.entries()) {
    const at = tempoSeconds(result.tempoMap, 0, result.firstDownbeatBeat + 3 * index);
    assert.ok(Math.abs(at - seconds) < 0.07, `bar ${index + 1} stays aligned to the performance at ${seconds}`);
  }
});

test('solo inference omits an ambiguous downbeat and respects a manually placed one', () => {
  const evenlyPlayed = Array.from({ length: 14 }, (_, index) => ({
    startSeconds: 0.28 + index * 0.56,
    endSeconds: 0.76 + index * 0.56,
  }));
  const auto = inferSoloPulse(evenlyPlayed, meter);
  assert.equal(auto.estimated, true);
  assert.equal(auto.downbeatSource, 'unresolved');
  assert.equal(auto.firstDownbeatBeat, null);
  assert.equal(auto.firstDownbeatSeconds, null);
  const time = 0.845;
  const manual = inferSoloPulse(evenlyPlayed, { ...meter, firstDownbeatSeconds: time });
  assert.equal(manual.downbeatSource, 'manual');
  assert.equal(manual.firstDownbeatBeat, 1.5);
  assert.ok(Math.abs(manual.firstDownbeatSeconds - time) < 1e-10);
  assert.ok(Math.abs(tempoSeconds(manual.tempoMap, 0, manual.firstDownbeatBeat) - time) < 1e-10);
});

test('sparse notes retain a labeled fallback tempo and sub-grid anchors at audio start stay valid', () => {
  const notes = [
    { startSeconds: 0.3, endSeconds: 0.6 },
    { startSeconds: 0.8, endSeconds: 1.1 },
  ];
  const result = inferSoloPulse(notes, { ...meter, bpm: 72 });
  assert.equal(result.estimated, false);
  assert.equal(result.downbeatSource, 'unresolved');
  assert.deepEqual(result.tempoMap, [{ beat: 0, bpm: 72 }]);
  const anchored = inferSoloPulse(notes, { ...meter, bpm: 72, firstDownbeatSeconds: 0.001 });
  assert.equal(anchored.downbeatSource, 'manual');
  assert.equal(anchored.firstDownbeatBeat, 0);
  assert.deepEqual(anchored.tempoMap, [{ beat: 0, bpm: 72 }]);
});
