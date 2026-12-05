import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { createWaveFile, renderPracticeWave } from '../src/wave-export.mjs';
import contracts from '../desktop/ipc-contracts.cjs';

function captureAtFrames(start, end, frameStarts) {
  const messages = [];
  let processor;
  const scope = {
    currentFrame: 0,
    AudioWorkletProcessor: class {
      port = { postMessage: (data) => messages.push(data) };
    },
    registerProcessor: (_, Capture) => (processor = new Capture()),
  };
  runInNewContext(readFileSync(new URL('../public/audio/gc-wave-capture.js', import.meta.url), 'utf8'), scope);
  processor.port.onmessage({ data: { start, end } });
  for (const frame of frameStarts) {
    scope.currentFrame = frame;
    const channel = Float32Array.from({ length: 4 }, (_, i) => (frame + i) / 16);
    processor.process([[channel]], [[new Float32Array(4)]]);
  }
  return messages;
}

test('records each absolute frame once even when render blocks overlap', () => {
  const messages = captureAtFrames(2, 10, [0, 4, 4, 7, 11]);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].done, true);
  const values = Array.from({ length: 8 }, (_, i) => Math.round(((i + 2) / 16) * 32767));
  assert.deepEqual(Array.from(messages[0].pcm), values.flatMap((value) => [value, value]));
});

test('reports a missing frame instead of returning a shorter recording', () => {
  const [message] = captureAtFrames(2, 10, [0, 5, 9]);
  assert.equal(message.incomplete, true);
});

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
