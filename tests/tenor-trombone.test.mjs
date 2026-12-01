import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { SoundBankLoader, SpessaSynthProcessor } from 'spessasynth_core';
import { playbackPreset } from '../src/instruments.mjs';
import { TROMBONE_BANK, soloRecordingBank } from '../src/recorded-solo-instruments.mjs';

const soundfonts = new URL('../public/soundfonts/', import.meta.url);
const rate = 48000;
const frame = milliseconds => Math.round(rate * milliseconds / 1000);
const rms = samples => Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);

function openingPitchCents(samples, midi) {
  const targetPeriod = rate / (440 * 2 ** ((midi - 69) / 12));
  let bestPeriod = 0, bestCorrelation = -Infinity;
  for (let lag = Math.floor(targetPeriod * .94); lag <= Math.ceil(targetPeriod * 1.06); lag++) {
    let cross = 0, power = 0, shiftedPower = 0;
    for (let i = frame(8); i < frame(38); i++) {
      const left = samples[i], right = samples[i + lag];
      cross += left * right;
      power += left ** 2;
      shiftedPower += right ** 2;
    }
    const correlation = cross / Math.sqrt(power * shiftedPower);
    if (correlation > bestCorrelation) {
      bestCorrelation = correlation;
      bestPeriod = lag;
    }
  }
  assert.ok(bestCorrelation > .6, `De gemeten trombonetoon ${midi} heeft een herkenbare grondtoon.`);
  return 1200 * Math.log2(targetPeriod / bestPeriod);
}

test('the ordinary trombone routes to the recorded tenor bank', () => {
  assert.deepEqual(soloRecordingBank(playbackPreset(57)), TROMBONE_BANK);
  assert.notDeepEqual(soloRecordingBank(playbackPreset(56)), TROMBONE_BANK);
  assert.equal(soloRecordingBank(playbackPreset(58)), undefined);
});

test('one Iowa tenor recording session supplies all pitches and dynamics with prompt attacks and short release', async t => {
  const [bytes, manifest] = await Promise.all([
    readFile(new URL(TROMBONE_BANK.file, soundfonts)),
    readFile(new URL('GC Tenor Trombone.sources.json', soundfonts), 'utf8').then(JSON.parse),
  ]);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), manifest.sha256);
  assert.equal(bytes.length, manifest.bytes);
  assert.equal(manifest.attackAlignment, 'direct');
  assert.deepEqual(Object.keys(manifest.licenses), ['iowa']);
  assert.equal(manifest.licenses.iowa.catalogUrl, 'https://theremin.music.uiowa.edu/MIStenortrombone.html');
  assert.match(manifest.licenses.iowa.recording, /1997/);
  assert.equal(manifest.licenses.iowa.license, 'Unrestricted project use');

  const { program, bankMSB, bankLSB } = TROMBONE_BANK;
  assert.equal(manifest.programs.length, 1);
  const [entry] = manifest.programs;
  assert.deepEqual([entry.bankMSB, entry.bankLSB, entry.program], [110, 0, 57]);
  assert.deepEqual(entry.recordedRange, [40, 72]);
  assert.equal(entry.releaseMs, 40);
  assert.equal(entry.samples.length, 99);
  assert.ok(entry.samples.every(sample => sample.source === 'iowa' && /\/tenortrombone\/TenorTrombone\.(pp|mf|ff)\.zip$/i.test(sample.url)));
  const roots = Array.from({ length: 33 }, (_, i) => 40 + i);
  for (const layer of [1, 2, 3]) {
    assert.deepEqual(entry.samples.filter(sample => sample.layer === layer).map(sample => sample.root).sort((a, b) => a - b), roots);
  }

  const soundfont = SoundBankLoader.fromArrayBuffer(Uint8Array.from(bytes).buffer);
  assert.deepEqual(soundfont.presets.map(preset => [preset.bankMSB, preset.bankLSB, preset.program]), [[bankMSB, bankLSB, program]]);
  assert.equal(soundfont.samples.length, 99);
  for (const midi of roots) for (const velocity of [24, 88, 116]) {
    assert.equal(soundfont.presets[0].getVoiceParameters(midi, velocity).length, 1);
  }

  const synth = new SpessaSynthProcessor(rate, { effectsEnabled: false });
  t.after(() => synth.destroy());
  await synth.ready;
  synth.soundBankManager.addSoundBank(soundfont, TROMBONE_BANK.id);
  synth.midiChannels[0].setDrums(false);
  synth.controllerChange(0, 0, bankMSB);
  synth.controllerChange(0, 32, bankLSB);
  synth.programChange(0, program);
  assert.deepEqual([synth.midiChannels[0].preset.bankMSB, synth.midiChannels[0].preset.bankLSB, synth.midiChannels[0].preset.program], [110, 0, 57]);

  const noteOff = 7168;
  function render(midi, velocity) {
    synth.stopAll(true);
    const left = new Float32Array(12288), right = new Float32Array(128);
    synth.noteOn(0, midi, velocity);
    for (let i = 0; i < left.length; i += 128) {
      if (i === noteOff) synth.noteOff(0, midi);
      synth.process(left.subarray(i, i + 128), right);
    }
    assert.ok(left.every(Number.isFinite));
    return left;
  }

  const levels = [24, 88, 116].map(velocity => rms(render(48, velocity).subarray(frame(20), frame(40))));
  assert.ok(levels[0] > 0 && levels[0] < levels[1] && levels[1] < levels[2], 'De drie opgenomen dynamieken klinken hoorbaar en nemen toe in sterkte.');

  // C3 in bar 4, E3 in bar 18, and F4 at the head of Antibes.
  for (const midi of [48, 52, 65]) {
    const samples = render(midi, 88);
    const firstSignal = samples.findIndex(value => Math.abs(value) > 1e-5);
    assert.ok(firstSignal >= 0 && firstSignal <= frame(2), `De trombonetoon ${midi} begint binnen 2 ms.`);
    const cents = openingPitchCents(samples, midi);
    assert.ok(Math.abs(cents) < 25, `De trombonetoon ${midi} begint binnen 25 cent (${cents.toFixed(1)}).`);
    const before = rms(samples.subarray(noteOff - frame(5), noteOff));
    const after = milliseconds => rms(samples.subarray(noteOff + frame(milliseconds), noteOff + frame(milliseconds + 5)));
    assert.ok(after(10) < before * .30, `De voorgaande trombonetoon ${midi} valt minstens 10 dB weg binnen 10 ms.`);
    assert.ok(after(20) < before * .09, `De voorgaande trombonetoon ${midi} valt minstens 20 dB weg binnen 20 ms.`);
    t.diagnostic(`MIDI ${midi}, eerste signaal ${(firstSignal * 1000 / rate).toFixed(3)} ms, ${cents.toFixed(1)} cent.`);
  }
});
