'use strict';

const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { build } = require('esbuild');
const { installEpipeGuards } = require('../desktop/log-stream-errors.cjs');

installEpipeGuards([process.stdout, process.stderr]);
const base = path.resolve(__dirname, '..');
const out = path.resolve(process.argv.find(arg => arg.startsWith('--out='))?.slice(6)
  || path.join(base, '.local', 'wave-qa-' + Date.now()));
app.setPath('userData', path.join(out, 'profile'));
app.setPath('sessionData', path.join(out, 'profile'));
app.disableHardwareAcceleration();

const source = `
import { planPractice } from './src/practice.mjs';
import { renderPracticeWave } from './src/wave-export.mjs';

const score = {
  title: 'WAV-proef', key: 'C', tempo: 200,
  measures: [{ start: 0, length: 4, numerator: 4, denominator: 4, label: '1' }],
  parts: [{ id: 'g', name: 'Gitaar', instrument: 'guitar', notes: [
    { midi: 60, beat: 0, duration: 0.6 }, { midi: 64, beat: 1, duration: 0.6 },
    { midi: 67, beat: 2, duration: 0.6 }, { midi: 60, beat: 3, duration: 0.6 },
  ], chords: [] }],
};
const plan = planPractice(score);
const assert = (truth, message) => { if (!truth) throw Error(message); };
const mix = ({ pan = 0, muted = false, ...rest }) => ({ g: { volume: 95, pan, muted, ...rest } });
const options = { plan, instrumentProgram: 24 };

function inspect(bytes) {
  const wave = new DataView(bytes.buffer);
  const rate = wave.getUint32(24, true), frames = wave.getUint32(40, true) / 4;
  assert(Math.abs(frames - plan.duration * rate) <= 1, 'WAV frame count differs from the planned performance');
  let left = 0, right = 0, first = null;
  const clicks = [];
  for (let frame = 0; frame < frames; frame++) {
    const l = wave.getInt16(44 + 4 * frame, true), r = wave.getInt16(46 + 4 * frame, true);
    left += l*l; right += r*r;
    if (Math.abs(l) > 10 || Math.abs(r) > 10) {
      first ??= frame / rate;
      const step = Math.floor((frame + 1) / (rate * .3));
      clicks[step] ??= frame / rate;
    }
  }
  return { rate, frames, left, right, first, clicks };
}

globalThis.waveQa = async () => {
  const left = inspect(await renderPracticeWave({ ...options, mix: mix({ pan: -100 }) }));
  const right = inspect(await renderPracticeWave({ ...options, mix: mix({ pan: 100 }) }));
  const muted = inspect(await renderPracticeWave({ ...options, mix: mix({ muted: true }) }));
  const click = inspect(await renderPracticeWave({ ...options, mix: mix({ muted: true }), click: true }));
  const controller = new AbortController();
  let cancellation;
  try {
    await renderPracticeWave({ ...options, signal: controller.signal, onProgress: value => {
      if (value.phase === 'capture') controller.abort();
    } });
  } catch (error) { cancellation = error.name; }
  assert(left.left > 300 * left.right && left.left > 10000, 'Left-panned real sampler missing');
  assert(right.right > 300 * right.left && right.right > 10000, 'Right-panned real sampler missing');
  assert(muted.left === 0 && muted.right === 0, 'Muted instrument leaked into WAV');
  assert(click.clicks.length === 4 && click.clicks.every((time, index) => Math.abs(time - index * .3) < .003), 'Metronome differs from beat grid');
  assert(cancellation === 'AbortError', 'Cancelled capture did not terminate with AbortError');
  return { left, right, muted, click, cancellation };
};`;

let win;
const watchdog = setTimeout(() => app.exit(2), 40000);
app.whenReady().then(async () => {
  await fs.mkdir(out, { recursive: true });
  await fs.symlink(path.join(base, 'public', 'soundfonts'), path.join(out, 'soundfonts'), 'junction');
  await fs.symlink(path.join(base, 'public', 'audio'), path.join(out, 'audio'), 'junction');
  await build({ stdin: { contents: source, resolveDir: base }, bundle: true, format: 'iife', platform: 'browser', outfile: path.join(out, 'probe.js') });
  await fs.writeFile(path.join(out, 'index.html'), '<!doctype html><meta charset="utf-8"><script src="probe.js"></script>');
  win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, backgroundThrottling: false } });
  await win.loadFile(path.join(out, 'index.html'));
  const result = await win.webContents.executeJavaScript('waveQa()', true);
  await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(result, null, 2));
  win.destroy();
  clearTimeout(watchdog);
  app.exit(0);
}).catch(async error => {
  await fs.writeFile(path.join(out, 'report.json'), JSON.stringify({ error: error.stack || String(error) }, null, 2));
  win?.destroy();
  clearTimeout(watchdog);
  app.exit(1);
});
