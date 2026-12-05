import assert from 'node:assert/strict';
import { test } from 'node:test';
import { estimateRockTempo, rockMeterMap } from '../src/core/audio-rock-meter.ts';

const downbeat = 0.12;
const bpm = 120;

function waltzOrCompound(kick, snare, openingCrash = true) {
  const attacks = [];
  for (let bar = 0; bar < 12; bar++) {
    for (let eighth = 0; eighth < 6; eighth++) {
      const seconds = downbeat + (bar * 6 + eighth) * (30 / bpm);
      attacks.push({ seconds, midi: 42, percussion: true });
      if (kick.includes(eighth)) attacks.push({ seconds, midi: 36, percussion: true });
      if (snare.includes(eighth)) attacks.push({ seconds, midi: 38, percussion: true });
    }
  }
  if (openingCrash) attacks.push({ seconds: downbeat, midi: 49, percussion: true });
  return attacks;
}

test('rock meter distinguishes the recurring 3+3 grouping in six eighth notes', () => {
  const attacks = waltzOrCompound([0, 3], [4]);
  const tempo = estimateRockTempo(attacks, 90);
  assert.deepEqual(tempo, { bpm, confident: true });
  assert.deepEqual(rockMeterMap(attacks, tempo.bpm), {
    changes: [{ beat: 0, meter: [6, 8], groups: [3, 3] }],
    downbeatSeconds: downbeat,
  });
});

test('rock meter keeps a quarter-note pattern in 3/4', () => {
  const attacks = waltzOrCompound([0, 2, 4], [3]);
  assert.deepEqual(rockMeterMap(attacks, bpm), {
    changes: [{ beat: 0, meter: [3, 4] }],
    downbeatSeconds: downbeat,
  });
});

test('rock meter can use a recurring kick and backbeat without an opening crash', () => {
  assert.deepEqual(rockMeterMap(waltzOrCompound([0], [3], false), bpm), {
    changes: [{ beat: 0, meter: [6, 8], groups: [3, 3] }],
    downbeatSeconds: downbeat,
  });
  assert.deepEqual(rockMeterMap(waltzOrCompound([], [], false), bpm), {
    changes: [],
    downbeatSeconds: null,
  });
});

test('dotted accompaniment repairs sparse drum recognition and respects a clear quarter-note drum pattern', () => {
  const incompleteDrums = waltzOrCompound([], [3], false);
  incompleteDrums.push({ seconds: downbeat, midi: 36, percussion: true });
  const quarterDrums = waltzOrCompound([0, 2, 4], [], false);
  const pitched = Array.from({ length: 24 }, (_, index) => ({
    seconds: downbeat + index * 0.75,
    midi: 48 + (index % 4),
    percussion: false,
  }));
  assert.deepEqual(rockMeterMap([...incompleteDrums, ...pitched], bpm), {
    changes: [{ beat: 0, meter: [6, 8], groups: [3, 3] }],
    downbeatSeconds: downbeat,
  });
  assert.deepEqual(rockMeterMap([...quarterDrums, ...pitched], bpm), {
    changes: [{ beat: 0, meter: [3, 4] }],
    downbeatSeconds: downbeat,
  });
});
