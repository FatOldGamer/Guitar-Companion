import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { buildSpessaWorklet } from '../scripts/build-spessa-worklet.mjs';
import { renderSpessaQuantum } from '../src/spessa-frame-clock.mjs';

function makeSynth(events, rate) {
  return {
    currentTime: 0,
    eventQueue: events.map(([frame, value]) => ({ time: frame / rate, value })),
    value: 0,
    dispatched: [],
    process(left, right, start, length, channels) {
      const frame = Math.round(this.currentTime * rate);
      while (this.eventQueue[0]?.time <= this.currentTime) {
        const { value } = this.eventQueue.shift();
        this.value = value;
        this.dispatched.push({ frame, value });
      }
      left.fill(this.value, start, start + length);
      right.fill(this.value, start, start + length);
      channels[0][0].fill(this.value, start, start + length);
      this.currentTime += length / rate;
    }
  };
}

test('the Spessa worklet dispatches inside a quantum on the nearest audio frame at common output rates', () => {
  for (const rate of [44100, 48000, 96000]) {
    const synth = makeSynth([[1002.2, 1], [1002.4, 2], [1002.51, 3], [1115.9, 4], [1128, 5]], rate);
    const outputs = [[new Float32Array(128), new Float32Array(128)]];
    const channels = [[new Float32Array(128), new Float32Array(128)]];
    // The synth's previous clock is 1000 frames behind the audio device.
    renderSpessaQuantum(synth, outputs, channels, 1000, rate);
    assert.deepEqual(synth.dispatched, [
      { frame: 1002, value: 1 }, { frame: 1002, value: 2 }, { frame: 1003, value: 3 },
      { frame: 1116, value: 4 }
    ]);
    assert.deepEqual(Array.from(outputs[0][0].slice(0, 5)), [0, 0, 2, 3, 3]);
    assert.deepEqual(outputs[0][1], outputs[0][0]);
    assert.deepEqual(channels[0][0], outputs[0][0]);
    assert.deepEqual(Array.from(outputs[0][0].slice(115, 118)), [3, 4, 4]);
    renderSpessaQuantum(synth, outputs, channels, 1128, rate);
    assert.deepEqual(synth.dispatched.at(-1), { frame: 1128, value: 5 });
    assert.equal(outputs[0][0][0], 5);
  }
});

test('the committed asset is reproduced by the exact-frame changes to the installed Spessa worklet', async () => {
  const upstream = await readFile(new URL('../node_modules/spessasynth_lib/dist/spessasynth_processor.min.js', import.meta.url), 'utf8');
  const bundled = await readFile(new URL('../public/audio/spessasynth_processor.min.js', import.meta.url), 'utf8');
  assert.ok(upstream.includes('registerProcessor'));
  assert.equal(bundled === buildSpessaWorklet(upstream), true);
});
