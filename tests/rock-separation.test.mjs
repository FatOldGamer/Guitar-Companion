import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { roles, separateRockWorker } from '../desktop/rock-separation-worker.cjs';
import { inspectWave, monoWaveHeader, rate, waveFrames } from '../desktop/rock-wave.cjs';
import { MAX_AUDIO_SECONDS } from '../src/audio-import-options.mjs';

async function temporaryDirectory(t) {
  const directory = await fs.mkdtemp(path.join(tmpdir(), 'gc-rock-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  return directory;
}

async function writeWave(file, frames, sample) {
  const data = Buffer.alloc(frames * 2);
  for (let frame = 0; frame < frames; frame++) data.writeInt16LE(sample(frame), frame * 2);
  await fs.writeFile(file, Buffer.concat([monoWaveHeader(frames), data]));
}

test('rock separation preserves the source sample origin and length across chunk seams', async (t) => {
  const directory = await temporaryDirectory(t);
  const wavPath = path.join(directory, 'mixed.wav');
  const boundary = 24 * rate;
  const frames = boundary + 720;
  await writeWave(wavPath, frames, (frame) => (Math.abs(frame - boundary) <= 6 ? 12345 : 0));
  const progress = [];
  const detect = async () => async (channels, options) => {
    assert.deepEqual(channels[0], channels[1]);
    options.progress({ chunk: 1, totalChunks: 1 });
    return { stems: Object.fromEntries(roles.map((role) => [role, channels])) };
  };
  const result = await separateRockWorker({ wavPath, directory, runtimeHome: directory, progress: (message) => progress.push(message) }, detect);
  assert.deepEqual(result.layers.map(({ role }) => role), roles);
  assert.ok(result.layers.every(({ energy }) => energy > 0));
  assert.deepEqual(progress.filter((item) => item.segment).map(({ chunk, totalChunks }) => [chunk, totalChunks]), [[1, 2], [2, 2]]);
  const file = await fs.open(path.join(directory, 'bass.wav'), 'r');
  try {
    const wave = await inspectWave(file);
    assert.equal(wave.frames, frames);
    const [seam] = await waveFrames(file, wave, boundary - 7, 15);
    assert.deepEqual(Array.from(seam, (value) => Math.round(value * 32768)), [0, ...Array(13).fill(12345), 0]);
  } finally {
    await file.close();
  }
});

test('rock separation reads long recording headers with the app duration limit', async () => {
  const inspectLength = (seconds) => {
    const header = monoWaveHeader(rate * seconds);
    return inspectWave({
      stat: async () => ({ size: header.readUInt32LE(4) + 8 }),
      read: async (target, offset, length, position) => ({
        bytesRead: header.copy(target, offset, position, position + length),
      }),
    });
  };
  assert.equal((await inspectLength(13 * 60)).frames, 13 * 60 * rate);
  assert.equal((await inspectLength(MAX_AUDIO_SECONDS)).frames, MAX_AUDIO_SECONDS * rate);
  await assert.rejects(inspectLength(MAX_AUDIO_SECONDS + 1), /maximaal 20 minuten/);
});
