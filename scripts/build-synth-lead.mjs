import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  BasicInstrument, BasicPreset, BasicSample, BasicSoundBank, GeneratorTypes, SampleTypes, SoundBankLoader,
} from 'spessasynth_core';

const directory = path.resolve(import.meta.dirname, '../public/soundfonts/recordings');
const id = 'square-lead-synth';
const name = 'Synthesizer · Blokgolf';
const program = 80;
const bankMSB = 111;
const sampleRate = 48000;
const releaseMs = 45;
const file = `${id}.sf3`;
const sourcePath = 'scripts/build-synth-lead.mjs';
const sourceUrl = 'https://github.com/FatOldGamer/Guitar-Companion';
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

function pulseWave(root, keyMax) {
  const frequency = hz(root);
  const cycles = Math.max(4, Math.round(frequency * 0.18));
  const period = Math.round(cycles * sampleRate / frequency);
  const harmonics = [1, 3, 5, 7, 9].filter((harmonic) => harmonic === 1 || harmonic * hz(keyMax) <= 10800);
  const gain = 0.64 / harmonics.reduce((total, harmonic) => total + harmonic ** -1.35, 0);
  // Whole cycles make both sides of the sustain loop phase-continuous. Leave
  // decoded sample data on both sides for the synthesizer's interpolation.
  const loopStart = period;
  const loopEnd = period * 2;
  const pcm = Buffer.alloc((loopEnd + 128) * 4);
  for (let frame = 0; frame < pcm.length / 4; frame++) {
    const phase = 2 * Math.PI * cycles * (frame % period) / period;
    const value = harmonics.reduce((sum, harmonic) => sum + Math.sin(harmonic * phase) * harmonic ** -1.35, 0);
    pcm.writeFloatLE(value * gain, frame * 4);
  }
  return { pcm, loopStart, loopEnd };
}

function compress(pcm) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-f', 'f32le', '-ar', String(sampleRate), '-ac', '1', '-i', 'pipe:0',
      '-c:a', 'libvorbis', '-q:a', '7', '-fflags', '+bitexact', '-f', 'ogg', 'pipe:1',
    ], { windowsHide: true });
    const output = [], errors = [];
    child.stdout.on('data', (chunk) => output.push(chunk));
    child.stderr.on('data', (chunk) => errors.push(chunk));
    child.stdin.on('error', reject);
    child.once('error', reject);
    child.once('close', (code) => {
      if (code === 0) resolve(Buffer.concat(output));
      else reject(Error(`Vorbis-encoding mislukt: ${Buffer.concat(errors).toString('utf8')}`));
    });
    child.stdin.end(pcm);
  });
}

const bank = new BasicSoundBank();
Object.assign(bank.soundBankInfo, {
  name, version: { major: 3, minor: 0 }, creationDate: new Date('2026-12-05T00:00:00Z'),
  engineer: 'Guitarist Companion', copyright: 'CC0 1.0', comment: `${sourcePath} · ${id}.sources.json`,
});
const instrument = new BasicInstrument();
const patch = new BasicPreset(bank);
instrument.name = patch.name = id;
patch.bankMSB = bankMSB;
patch.bankLSB = 0;
patch.program = program;
bank.addInstruments(instrument);
patch.createZone(instrument);
bank.addPresets(patch);

const samples = [];
for (let keyMin = 0; keyMin < 128; keyMin += 6) {
  const keyMax = Math.min(127, keyMin + 5);
  const root = Math.floor((keyMin + keyMax) / 2);
  const { pcm, loopStart, loopEnd } = pulseWave(root, keyMax);
  const sample = new BasicSample(`${id}-${root}`, sampleRate, root, 0, SampleTypes.monoSample, loopStart, loopEnd);
  sample.setStoredData({ form: 'vorbis', data: await compress(pcm) });
  bank.addSamples(sample);
  const zone = instrument.createZone(sample);
  zone.keyRange = { min: keyMin, max: keyMax };
  zone.velRange = { min: 1, max: 127 };
  zone.setGenerator(GeneratorTypes.attackVolEnv, -10800);
  zone.setGenerator(GeneratorTypes.releaseVolEnv, Math.round(1200 * Math.log2(releaseMs / 1000)));
  zone.setGenerator(GeneratorTypes.sampleModes, 1);
  samples.push({ root, keyMin, keyMax, velocityMin: 1, velocityMax: 127, sourcePath, sha256: sha256(pcm),
    loop: { start: loopStart, end: loopEnd }, releaseMs });
}

const bytes = Buffer.from(bank.writeSF2({ software: 'Guitarist Companion' }));
await BasicSoundBank.ready;
const [verified] = SoundBankLoader.fromArrayBuffer(Uint8Array.from(bytes).buffer).presets;
assert.deepEqual([verified.bankMSB, verified.bankLSB, verified.program], [bankMSB, 0, program]);
for (let key = 0; key < 128; key++) {
  for (const velocity of [1, 88, 127]) assert.equal(verified.getVoiceParameters(key, velocity).length, 1);
}

const licenseFile = 'recordings/Guitarist-Companion-Synth-CC0.txt';
const source = { name: 'Guitarist Companion · eigen syntheseklank', url: sourceUrl, generator: sourcePath,
  license: 'CC0-1.0', licenseFile, licenseSha256: sha256(await readFile(path.join(directory, path.basename(licenseFile)))) };
const manifest = {
  id, name, family: 'Synthesizers', category: 'electrophone', pitch: 'pitched',
  excitation: 'Een elektronisch opgewekte blokgolf met gedoseerde boventonen en een korte uitklank.',
  source, file, bytes: bytes.length, sha256: sha256(bytes), program, bankMSB, bankLSB: 0, patchProgram: program, defaultFor: program,
  range: [0, 127], melodyRange: [24, 96], aliases: ['synth lead', 'square lead', 'blokgolf', 'lead synth'], onsetToleranceMs: 16,
  samples, processing: { sampleRate, codec: 'Ogg Vorbis q7', channels: 1, maximumPitchShiftSemitones: 3, releaseMs },
};
await writeFile(path.join(directory, file), bytes);
await writeFile(path.join(directory, `${id}.sources.json`), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`${name}: ${samples.length} bronklanken, MIDI ${manifest.range.join('–')}, ${bytes.length} bytes.`);
