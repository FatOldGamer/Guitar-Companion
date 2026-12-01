import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, readdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {GeneratorTypes, SoundBankLoader, SpessaSynthProcessor} from 'spessasynth_core';

const project = path.resolve(import.meta.dirname, '..');
export const recordingDirectory = path.join(project, 'public/soundfonts/recordings');
const sampleRate = 48000;
const blockSize = 128;
const checksum = /^[a-f0-9]{64}$/;
const instrumentId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const categories = new Set(['aerophone', 'chordophone', 'idiophone', 'membranophone', 'electrophone']);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const integerBetween = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;
const isText = value => typeof value === 'string' && value.trim().length > 0;
const patchAddress = patch => [patch.bankMSB, patch.bankLSB, patch.patchProgram ?? patch.program, Boolean(patch.isDrum)];

function unique(values, description) {
  assert.equal(new Set(values).size, values.length, description);
}

async function readLicense(directory, filename) {
  assert.ok(isText(filename) && !path.isAbsolute(filename), 'De bronlicentie heeft een relatief bestandspad.');
  const soundfonts = path.dirname(directory);
  const findWithin = base => {
    const file = path.resolve(base, filename);
    assert.ok(file.startsWith(soundfonts + path.sep), 'De bronlicentie staat in de klankenbibliotheek.');
    return file;
  };
  const file = findWithin(soundfonts);
  try {
    return await readFile(file);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return readFile(findWithin(directory));
  }
}

function matchesManifest(entry, manifest) {
  for (const key of ['id', 'name', 'family', 'category', 'excitation', 'program', 'bankMSB', 'bankLSB', 'patchProgram',
    'range', 'defaultFor', 'isDrum', 'keys', 'pitch', 'oneShot', 'bytes', 'sha256', 'techniqueOf', 'technique']) {
    if (Object.hasOwn(entry, key)) assert.deepEqual(manifest[key], entry[key], `${entry.id}: catalogusveld ${key}.`);
  }
  if (entry.file) assert.equal(manifest.file, path.basename(entry.file), `${entry.id}: catalogusbestand.`);
  for (const key of ['aliases', 'techniques']) {
    if (Object.hasOwn(entry, key)) assert.deepEqual(manifest[key] ?? [], entry[key], `${entry.id}: catalogusveld ${key}.`);
  }
  if (entry.source) for (const [key, value] of Object.entries(entry.source)) {
    assert.deepEqual(manifest.source[key], value, `${entry.id}: bronveld ${key}.`);
  }
}

async function inspectManifest(entry, directory) {
  assert.match(entry.id, instrumentId, 'Gebruik een vaste instrument-ID met kleine letters.');
  const manifest = JSON.parse(await readFile(path.join(directory, entry.id + '.sources.json'), 'utf8'));
  matchesManifest(entry, manifest);
  const {id, file, bytes, sha256, source, category, name, family, excitation, range, samples} = manifest;
  assert.equal(id, entry.id);
  assert.equal(file, id + '.sf3');
  assert.ok(isText(name) && isText(family) && isText(excitation) && categories.has(category), `${id}: instrumentfamilie en klankvorming.`);
  assert.ok(Number.isSafeInteger(bytes) && bytes > 0, `${id}: geldige SF3-bestandsgrootte.`);
  assert.match(sha256, checksum, `${id}: SF3-checksum.`);
  assert.ok(integerBetween(manifest.program, 0, 127) && integerBetween(manifest.patchProgram, 0, 127) &&
    integerBetween(manifest.bankMSB, 0, 128) && integerBetween(manifest.bankLSB, 0, 127), `${id}: geldig MIDI-programma.`);
  assert.ok(isText(source?.name) && isText(source.license), `${id}: herkenbare bron en gebruiksvoorwaarden.`);
  assert.equal(new URL(source.url).protocol, 'https:', `${id}: oorspronkelijke HTTPS-bron.`);
  const license = await readLicense(directory, source.licenseFile);
  assert.ok(license.length > 32, `${id}: bronlicentie heeft tekst.`);
  if (source.licenseSha256) assert.equal(hash(license), source.licenseSha256, `${id}: bronlicentie komt overeen met de checksum.`);
  assert.ok(Array.isArray(range) && range.length === 2 && integerBetween(range[0], 0, 127) &&
    integerBetween(range[1], range[0], 127), `${id}: geldig toonbereik.`);
  const keys = manifest.keys ?? Array.from({length: range[1] - range[0] + 1}, (_, index) => range[0] + index);
  assert.ok(Array.isArray(keys) && keys.length && keys.every(key => integerBetween(key, ...range)),
    `${id}: speelbare toetsen binnen het opgegeven bereik.`);
  unique(keys, `${id}: unieke speelbare toetsen.`);
  assert.ok(Array.isArray(samples) && samples.length, `${id}: de opgenomen samples zijn verantwoord.`);
  for (const sample of samples) {
    assert.ok(integerBetween(sample.root, 0, 127) && integerBetween(sample.velocityMin, 1, 127) &&
      integerBetween(sample.velocityMax, sample.velocityMin, 127) && isText(sample.sourcePath), `${id}: geldig brongebied.`);
    assert.match(sample.sha256, checksum, `${id}: checksum van ${sample.sourcePath}.`);
  }
  return {manifest, keys: keys.toSorted((a, b) => a - b)};
}

/** Measure period from the recorded waveform, including octave errors. An
 * instrument with too little periodic energy has no reliable pitch estimate. */
export function measuredPitch(signal, midi, rate = sampleRate, start = 0) {
  const expected = rate / (440 * 2 ** ((midi - 69) / 12));
  const minimum = Math.max(2, Math.floor(expected * .44));
  const maximum = Math.ceil(expected * 2.14);
  const length = Math.min(Math.ceil(Math.max(rate * .060, expected * 2.8)), signal.length - start - maximum);
  if (length < Math.max(expected * 2, rate * .012)) return null;
  const step = Math.max(1, Math.floor(length / 1100));
  const scores = [];
  for (let lag = minimum; lag <= maximum; lag++) {
    let cross = 0, x = 0, y = 0, xx = 0, yy = 0, count = 0;
    for (let index = start; index < start + length; index += step) {
      const a = signal[index], b = signal[index + lag];
      cross += a * b;
      x += a;
      y += b;
      xx += a ** 2;
      yy += b ** 2;
      count++;
    }
    const power = (xx - x ** 2 / count) * (yy - y ** 2 / count);
    scores.push(power > 1e-16 ? (cross - x * y / count) / Math.sqrt(power) : 0);
  }
  const peaks = [];
  for (let index = 1; index < scores.length - 1; index++) {
    const a = scores[index - 1], b = scores[index], c = scores[index + 1];
    if (b >= .65 && b >= a && b > c) {
      const position = index + .5 * (a - c) / (a + c - 2 * b);
      peaks.push({period: minimum + position, correlation: b});
    }
  }
  if (!peaks.length) return null;
  const strongest = peaks.reduce((best, peak) => peak.correlation > best.correlation ? peak : best);
  // The score supplies a candidate note. Real reed and string sounds can
  // also correlate at a dominant harmonic or an alternating cycle. Verify
  // the candidate cycle when it is strong, but detect near-identical half
  // cycles or a missing expected cycle as potential octave substitutions.
  const expectedPeak = peaks.filter(peak => Math.abs(peak.period / expected - 1) < .11 && peak.correlation >= .72)
    .sort((a, b) => b.correlation - a.correlation)[0];
  const highOctave = expectedPeak && peaks.find(peak =>
    Math.abs(peak.period / expectedPeak.period - .5) < .03 &&
    peak.correlation >= Math.max(.88, expectedPeak.correlation - .015));
  const best = highOctave || expectedPeak || strongest;
  return {cents: 1200 * Math.log2(expected / best.period), correlation: best.correlation};
}

function measuredPitchMode(signal, midi, start) {
  // Tuned bars, tines and drums have prominent non-harmonic partials.
  // Verify energy in the pitch mode instead of requiring one wave period.
  const hz = 440 * 2 ** ((midi - 69) / 12);
  const length = Math.min(Math.round(sampleRate * Math.max(.145, 9 / hz)), signal.length - start);
  if (length < sampleRate * .07) return null;
  let power = 0, windowWeight = 0;
  const shaped = signal.subarray(start, start + length).map((value, index) => {
    const weight = (1 - Math.cos(2 * Math.PI * index / (length - 1))) * .5;
    power += value ** 2 * weight;
    windowWeight += weight;
    return value * weight;
  });
  if (power <= 1e-12) return null;
  const bands = [];
  for (let cents = -225; cents <= 225; cents += 9) {
    const a = 2 * Math.cos(2 * Math.PI * hz * 2 ** (cents / 1200) / sampleRate);
    let older = 0, newer = 0;
    for (const value of shaped) {
      const next = value + a * newer - older;
      older = newer;
      newer = next;
    }
    const bandPower = older ** 2 + newer ** 2 - a * older * newer;
    bands.push({cents, share: 2 * bandPower / (power * windowWeight)});
  }
  const peaks = bands.filter((band, index) => band.share >= .025 &&
    band.share >= (bands[index - 1]?.share ?? 0) && band.share > (bands[index + 1]?.share ?? 0));
  return peaks.sort((a, b) => b.share - a.share)[0] ?? null;
}

function render(synth, channel, midi, velocity, oneShot) {
  synth.stopAll(true);
  const left = new Float32Array(19456), right = new Float32Array(19456);
  synth.process(left.subarray(0, blockSize), right.subarray(0, blockSize));
  assert.ok([left, right].every(signal => signal.subarray(0, blockSize).every(value => Math.abs(value) < 1e-7)),
    'Stilte vóór de geplande inzet.');
  synth.noteOn(channel, midi, velocity);
  for (let index = 0; index < left.length; index += blockSize) {
    if (index === 16384 && !oneShot) synth.noteOff(channel, midi);
    synth.process(left.subarray(index, index + blockSize), right.subarray(index, index + blockSize));
  }
  return {left, right};
}

function signalDetails({left, right}, options) {
  let absolutePeak = 0, leftEnergy = 0, rightEnergy = 0, firstFrame = -1;
  for (let index = 0; index < left.length; index++) {
    absolutePeak = Math.max(absolutePeak, Math.abs(left[index]), Math.abs(right[index]));
    leftEnergy += left[index] ** 2;
    rightEnergy += right[index] ** 2;
    if (firstFrame < 0 && (Math.abs(left[index]) > 1e-5 || Math.abs(right[index]) > 1e-5)) firstFrame = index;
  }
  const rms = Math.sqrt((leftEnergy + rightEnergy) / (2 * left.length));
  const label = `${options.id} MIDI ${options.midi} velocity ${options.velocity}`;
  assert.ok(firstFrame >= 0 && Number.isFinite(rms) && absolutePeak > 1e-5 && rms > 1e-7, `${label}: eindige, actieve PCM.`);
  const onsetMs = firstFrame * 1000 / sampleRate;
  assert.ok(onsetMs <= (options.onsetToleranceMs ?? 38), `${label}: eerste geluid pas na ${onsetMs.toFixed(2)} ms.`);
  const signal = leftEnergy >= rightEnergy ? left : right;
  const window = sampleRate * .005;
  const onsetLevels = Array.from({length: 24}, (_, index) =>
    Math.sqrt(signal.subarray(index * window, (index + 1) * window).reduce((power, point) => power + point ** 2, 0) / window));
  const strongOnsetMs = 5 * onsetLevels.findIndex(level => level >= .4 * Math.max(...onsetLevels));
  // Inspect after the attack so the first filters and a bowed transient don't
  // hide the fundamental. Purely percussive noise omits pitch assertions.
  // A period can span only a dozen 48 kHz samples at the top of a piano.
  // Use spectral resolution there as well as for inharmonic percussion.
  const hasPitchMode = options.pitched && (
    options.category === 'membranophone' || options.category === 'idiophone' || options.midi >= 99
  );
  const measurements = options.pitched && !hasPitchMode ? [24, 72, 128, 220]
    .flatMap(ms => {
      const estimate = measuredPitch(signal, options.midi, sampleRate, firstFrame + Math.round(sampleRate * ms / 1000));
      return estimate ? [{...estimate, ms}] : [];
    }) : [];
  // Some flutes briefly sound the lower register before the air jet settles.
  // Use a supported steady-pitch measurement rather than scoring that
  // authentic onset as sustained mistuning.
  const supported = measurements.filter(result => result.correlation >= .8 && Math.abs(result.cents) <= 190);
  const steady = options.oneShot ? supported : supported.filter(result => result.ms >= 128);
  const pitch = (steady.length ? steady : supported.length ? supported : measurements)
    .toSorted((a, b) => b.correlation - a.correlation)[0];
  const strongestMode = midi => [15, 65, 115, 165]
    .map(ms => measuredPitchMode(signal, midi, firstFrame + Math.round(sampleRate * ms / 1000)))
    .filter(Boolean).sort((a, b) => b.share - a.share)[0];
  let mode = hasPitchMode ? strongestMode(options.midi) : undefined;
  if (hasPitchMode && !(mode?.share > .035)) {
    // A chime's audible strike note can be implied by higher modes. Require
    // both the second and third harmonic neighbourhoods, so an instrument
    // recorded solely at the octave above still fails the pitch check.
    const octave = strongestMode(options.midi + 12);
    const third = strongestMode(options.midi + 12 * Math.log2(3));
    if (octave?.share > .035 && third?.share > .035 && Math.abs(octave.cents - third.cents) < 65) {
      mode = {cents: (octave.cents + third.cents) / 2, share: Math.min(octave.share, third.share), harmonics: [2, 3]};
    }
  }
  return {midi: options.midi, velocity: options.velocity, onsetMs, strongOnsetMs, rms, peak: absolutePeak,
    ...(measurements.length ? {pitchWindows: measurements} : {}),
    ...(pitch ? {pitchCents: pitch.cents, pitchCorrelation: pitch.correlation} : {}),
    ...(mode ? {pitchCents: mode.cents, pitchModeEnergyShare: mode.share,
      ...(mode.harmonics ? {pitchModeHarmonics: mode.harmonics} : {})} : {})};
}

export async function auditRecordingBank(entry, {directory = recordingDirectory, audio = true} = {}) {
  const {manifest, keys} = await inspectManifest(entry, directory);
  const {id, file, bytes, sha256, samples} = manifest;
  const binary = await readFile(path.join(directory, file));
  assert.equal(binary.length, bytes, `${id}: verwachte SF3-bestandsgrootte.`);
  assert.equal(hash(binary), sha256, `${id}: verwachte SF3-checksum.`);
  const sf = SoundBankLoader.fromArrayBuffer(Uint8Array.from(binary).buffer);
  assert.equal(sf.presets.length, 1, `${id}: één afzonderlijk instrumentpreset.`);
  const [preset] = sf.presets;
  assert.deepEqual(patchAddress(preset), patchAddress(manifest), `${id}: werkelijk SF3-adres.`);
  assert.ok(sf.samples.length > 0 && sf.samples.every(sample => sample.hasData && sample.sampleLength > 0), `${id}: echte gevulde samplegegevens.`);
  const soundFontSamples = sf.samples.length;

  const velocities = [...new Set([1, 24, 78, 111, 127,
    ...samples.flatMap(({velocityMin, velocityMax}) => [velocityMin, velocityMax])])];
  for (const key of keys) for (const velocity of velocities) {
    assert.ok(preset.getVoiceParameters(key, velocity).length, `${id}: geen zone voor MIDI ${key}, velocity ${velocity}.`);
  }
  for (const {root, keyMin = root, keyMax = root, velocityMin, velocityMax} of samples) {
    const endpoints = [...new Set([keyMin, keyMax])].filter(key => keys.includes(key));
    for (const key of endpoints) for (const velocity of [velocityMin, velocityMax]) {
      const voices = preset.getVoiceParameters(key, velocity);
      assert.ok(voices.some(({sample, generators}) => sample.originalKey === root || generators[GeneratorTypes.overridingRootKey] === root),
        `${id}: brontoon MIDI ${root} voor toets ${key} en aanslag ${velocity} is bereikbaar.`);
    }
  }

  const probes = [];
  if (audio) {
    const synth = new SpessaSynthProcessor(sampleRate, {effectsEnabled: false});
    try {
      await synth.ready;
      synth.soundBankManager.addSoundBank(sf, id);
      // Use the same drum setup as a non-default channel in an ensemble.
      // With no GM base bank loaded, Spessa may initialise channel 9 to a
      // generic drum-map fallback that lacks its GS percussion flag.
      const channel = 0;
      synth.midiChannels[channel].setDrums(Boolean(manifest.isDrum));
      synth.controllerChange(channel, 0, manifest.isDrum ? 0 : manifest.bankMSB);
      synth.controllerChange(channel, 32, manifest.bankLSB);
      synth.programChange(channel, manifest.patchProgram);
      const selected = synth.midiChannels[channel].preset;
      assert.ok(selected, `${id}: een geladen SoundFont-preset.`);
      assert.deepEqual(patchAddress(selected), patchAddress(manifest), `${id}: geen vervangende klank.`);
      const probeKeys = [...new Set([keys[0], keys[Math.floor(keys.length / 2)], keys.at(-1)])];
      const layerKeys = [...new Set(samples.map(take => Math.floor((take.velocityMin + take.velocityMax) / 2)))];
      for (const midi of probeKeys) for (const velocity of new Set([24, 88, ...layerKeys.slice(-2)])) {
        const oneShot = manifest.oneShot || manifest.isDrum;
        const pitched = manifest.pitch ? manifest.pitch === 'pitched' : !oneShot;
        probes.push(signalDetails(render(synth, channel, midi, velocity, oneShot), {...manifest, midi, velocity, pitched}));
      }
      const supported = probes.filter(probe => probe.pitchCorrelation >= .8 || probe.pitchModeEnergyShare >= .035);
      if (manifest.pitch === 'pitched') assert.ok(supported.length,
        `${id}: meetbare grondtoon of stemtoon.`);
      const tolerance = manifest.pitchToleranceCents ?? 65;
      const detuned = supported.filter(probe => Math.abs(probe.pitchCents) > tolerance);
      assert.equal(detuned.length, 0, `${id}: stemming wijkt meer dan ${tolerance} cent af bij ${detuned
        .map(({midi, velocity, pitchCents}) => `MIDI ${midi} v${velocity} (${pitchCents.toFixed(1)} ct)`).join(', ')}.`);
    } finally {
      synth.destroy();
    }
  }
  const recordingKeys = new Set(samples.map(sample => JSON.stringify([
    sample.sourcePath, sample.sha256, sample.start ?? sample.sourceStartFrame ?? null,
  ])));
  return {id, name: manifest.name, family: manifest.family, category: manifest.category, excitation: manifest.excitation,
    address: patchAddress(manifest), recordedSamples: recordingKeys.size, mappedZones: samples.length, soundFontSamples,
    keys: keys.length, range: manifest.range, source: manifest.source, sha256, probes};
}

export async function auditRecordingLibrary(entries, options = {}) {
  const directory = options.directory ?? recordingDirectory;
  assert.ok(Array.isArray(entries) && entries.length, 'De catalogus bevat opnamebanken.');
  unique(entries.map(entry => entry.id), 'Elke opnamebank heeft een eigen ID.');
  unique(entries.map(entry => patchAddress(entry).join(':')), 'Elke afzonderlijke klank heeft een eigen SoundFont-adres.');
  unique(entries.filter(entry => entry.defaultFor !== undefined).map(entry => entry.defaultFor),
    'Per MIDI-programma is er hoogstens één standaardopname.');
  for (const extension of ['.sf3', '.sources.json']) {
    const files = (await readdir(directory)).filter(file => file.endsWith(extension)).sort();
    assert.deepEqual(files, entries.map(entry => entry.id + extension).sort(), 'Alle opnamebestanden staan in de uitgeleverde catalogus.');
  }
  const instruments = [];
  for (const entry of entries) {
    const result = await auditRecordingBank(entry, options);
    instruments.push(result);
    options.onBank?.(result);
  }
  return {status: 'passed', sampleRate, instruments, count: instruments.length,
    categories: Object.fromEntries([...Map.groupBy(instruments, item => item.category)].map(([category, items]) => [category, items.length])),
    audibleProbes: instruments.reduce((sum, item) => sum + item.probes.length, 0)};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const {RECORDING_BANKS} = await import('../src/recording-library.mjs');
  const output = process.argv.find(argument => argument.startsWith('--output='))?.slice('--output='.length);
  const report = await auditRecordingLibrary(RECORDING_BANKS, {
    onBank: item => console.log(`${item.name} · ${item.recordedSamples} opnamen · ${item.probes.length} audiometingen`),
  });
  if (output) await writeFile(output, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({status: report.status, count: report.count, categories: report.categories, audibleProbes: report.audibleProbes}));
}
