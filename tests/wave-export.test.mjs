import assert from 'node:assert/strict';
import test from 'node:test';
import { createWaveFile, renderPracticeWave } from '../src/wave-export.mjs';
import contracts from '../desktop/ipc-contracts.cjs';

test('writes a valid stereo PCM WAV with the sample clock and interleaving intact', () => {
  const wave = createWaveFile(48000, 3);
  const view = new DataView(wave.bytes.buffer);
  const label = (from, to) => new TextDecoder().decode(wave.bytes.slice(from, to));
  assert.equal(label(0, 4), 'RIFF');
  assert.equal(label(8, 16), 'WAVEfmt ');
  assert.equal(view.getUint32(4, true), wave.bytes.length - 8);
  assert.equal(view.getUint16(20, true), 1);
  assert.equal(view.getUint16(22, true), 2);
  assert.equal(view.getUint32(24, true), 48000);
  assert.equal(view.getUint32(28, true), 192000);
  assert.equal(view.getUint16(34, true), 16);
  assert.equal(label(36, 40), 'data');
  assert.equal(view.getUint32(40, true), 12);
  assert.equal(wave.append(Int16Array.of(10, -20)), 1 / 3);
  assert.equal(wave.finished, false);
  assert.equal(wave.append(Int16Array.of(300, -400, 32767, -32768)), 1);
  assert.equal(wave.finished, true);
  assert.deepEqual(Array.from({ length: 6 }, (_, index) => view.getInt16(44 + 2 * index, true)), [10, -20, 300, -400, 32767, -32768]);
  assert.throws(() => wave.append(Int16Array.of(1, 2)), /meer audiogegevens/);
  assert.throws(() => createWaveFile(48000, 4, 56), /groter zijn dan 64 MB/);
});

test('rejects unbounded and already cancelled WAV exports before creating audio', async () => {
  await assert.rejects(renderPracticeWave({ plan: { duration: Infinity } }), /eindige speelduur/);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(renderPracticeWave({ plan: { duration: 1 }, signal: controller.signal }), { name: 'AbortError' });
});

test('desktop IPC accepts a single WAV but retains the score-only batch formats', () => {
  const bytes = createWaveFile(44100, 1).bytes;
  assert.deepEqual(contracts.mainRequest('save', { kind: 'wav', title: 'Mix', bytes }), {
    kind: 'wav', title: 'Mix', bytes, projectFileId: undefined,
  });
  assert.throws(() => contracts.mainRequest('save-separate-outputs', { kind: 'wav', entries: [{ bytes }] }), /uitvoerformaat/);
});
