import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import midiPackage from '@tonejs/midi';
import { SoundBankLoader, SpessaSynthProcessor } from 'spessasynth_core';
import { recordingAddress, recordingBank } from '../src/recording-library.mjs';
import { createWaveFile } from '../src/wave-export.mjs';

const { Midi } = midiPackage;
const sampleRate = 44100;
const duration = 8.65;
const tempo = 120;
const tolerance = 0.08;
const intro = 0.125;
const beatsPerSecond = tempo / 60;
const banks = new URL('../public/soundfonts/', import.meta.url);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function makeParts() {
  const chords = [
    { bass: [36, 43, 40, 43], guitar: [55, 60, 64, 67, 64, 60, 55, 64], piano: [72, 76, 79, 74, 76] },
    { bass: [38, 45, 41, 45], guitar: [57, 62, 65, 69, 65, 62, 57, 65], piano: [77, 76, 74, 69, 77] },
    { bass: [31, 43, 47, 41], guitar: [55, 59, 62, 65, 62, 59, 55, 65], piano: [79, 77, 74, 71, 74] },
    { bass: [36, 43, 40, 36], guitar: [55, 60, 64, 67, 64, 60, 55, 60], piano: [72, 76, 74, 72, 84] },
  ];
  const piano = { name: 'Piano', family: 'piano', bank: 'grand-piano-steinway-b', program: 0, pan: -0.15, peak: 0.40, notes: [] };
  const guitar = { name: 'Nylongitaar', family: 'guitar', bank: 'classical-nylon-guitar', program: 24, pan: 0.22, peak: 0.32, notes: [] };
  const bass = { name: 'Elektrische bas', family: 'bass', bank: 'electric-bass-jazz', program: 33, pan: 0, peak: 0.31, notes: [] };
  const drums = { name: 'Drumstel', family: 'drums', bank: 'acoustic-jazz-drum-kit', program: 0, pan: 0, peak: 0.24, percussion: true, notes: [] };
  function note(part, midi, beat, length, velocity) {
    part.notes.push({ midi, time: intro + beat / beatsPerSecond, duration: length / beatsPerSecond, velocity });
  }
  for (const [measure, chord] of chords.entries()) {
    const downbeat = 4 * measure;
    chord.guitar.forEach((midi, i) => note(guitar, midi, downbeat + 0.5 * i, i % 4 === 2 ? 0.7 : 0.43, [86, 74, 79, 70][i % 4]));
    chord.bass.forEach((midi, i) => note(bass, midi, downbeat + i, i === 3 ? 0.6 : 0.8, [91, 77, 81, 76][i]));
    chord.piano.forEach((midi, i) => note(piano, midi, downbeat + [0.25, 1, 1.75, 2.5, 3.25][i], [0.58, 0.6, 0.55, 0.56, 0.45][i], [87, 79, 73, 82, 69][i]));
    for (let i = 0; i < 8; i++) note(drums, 42, downbeat + 0.5 * i, 0.12, i % 2 ? 58 : 70);
    for (const offset of [0, 2]) note(drums, 36, downbeat + offset, 0.17, 91);
    for (const offset of [1, 3]) note(drums, 38, downbeat + offset, 0.16, 86);
  }
  return [piano, guitar, bass, drums].map(part => ({ ...part, notes: part.notes.sort((a, b) => a.time - b.time || a.midi - b.midi) }));
}

function makeLongParts() {
  const chords = {
    bb: { bass: [34, 41, 44, 37, 46, 41], guitar: [46, 56, 62], piano: [62, 65, 68], brass: [65, 68, 70, 74, 77] },
    eb: { bass: [39, 43, 46, 37, 49, 43], guitar: [51, 55, 61], piano: [61, 67, 70], brass: [67, 70, 73, 75, 79] },
    f: { bass: [41, 45, 48, 39, 51, 48], guitar: [53, 57, 63], piano: [63, 69, 72], brass: [65, 69, 72, 75, 81] },
  };
  const progression = ['bb', 'eb', 'bb', 'bb', 'eb', 'eb', 'bb', 'bb', 'f', 'eb', 'bb', 'f'];
  const piano = { name: 'Piano', family: 'piano', bank: 'grand-piano-steinway-b', program: 0, pan: -0.22, peak: 0.28, notes: [] };
  const guitar = { name: 'Nylongitaar', family: 'guitar', bank: 'classical-nylon-guitar', program: 24, pan: 0.24, peak: 0.24, notes: [] };
  const bass = { name: 'Elektrische bas', family: 'bass', bank: 'electric-bass-jazz', program: 33, pan: 0.02, peak: 0.33, notes: [] };
  const trumpet = { name: 'Trompet in Bes', family: 'trumpet', bank: 'trumpet-bb', program: 56, pan: -0.12, peak: 0.31, notes: [] };
  const saxophone = { name: 'Altsaxofon', family: 'saxophone', bank: 'alto-sax-eb', program: 65, pan: 0.15, peak: 0.25, notes: [] };
  const drums = { name: 'Drumstel', family: 'drums', bank: 'acoustic-jazz-drum-kit', program: 0, pan: 0, peak: 0.21, percussion: true, notes: [] };
  function note(part, midi, beat, length, velocity) {
    part.notes.push({ midi, time: intro + beat / beatsPerSecond, duration: length / beatsPerSecond, velocity });
  }
  for (const [measure, key] of progression.entries()) {
    const position = measure * 4;
    const chord = chords[key];
    [0, 1, 2, 3].forEach((beat, i) => note(bass, chord.bass[(i + (measure % 3)) % chord.bass.length], position + beat, 0.83, 83 + i * (i % 2 ? -2 : 1)));
    for (const offset of measure % 2 ? [0.66, 2, 3.66] : [0, 1.66, 3]) {
      chord.guitar.forEach((midi, i) => note(guitar, midi, position + offset + i * 0.018, offset === 3.66 ? 0.22 : 0.44, 74 + ((i + measure) % 4) * 4));
    }
    const pattern = [0.33, 1.33, 2.66, 3.33];
    pattern.forEach((offset, i) => note(piano, chord.piano[(i + measure) % 3] + (i % 2 ? 12 : 0), position + offset, 0.29, 68 + ((i + measure) % 6) * 3));
    if (measure % 3 === 1) note(piano, chord.piano[1] - 12, position + 2.02, 0.67, 69);
    const lead = [0.02, 0.68, 1.03, 1.7, 2.7];
    lead.slice(0, measure % 3 ? 5 : 4).forEach((offset, i) => note(trumpet, chord.brass[(i * 2 + measure) % 5], position + offset, i === 4 ? 0.79 : 0.27, 86 + ((i + measure * 2) % 6) * 3));
    const answer = [0.28, 1.21, 2.04, 2.39, 3.31];
    answer.forEach((offset, i) => note(saxophone, chord.brass[(i + measure * 2) % 5] - (i > 2 ? 12 : 0), position + offset, i === 3 ? 0.59 : 0.32, 75 + ((i * 2 + measure) % 6) * 3));
    for (const offset of [0, 0.67, 1, 2, 2.67, 3]) note(drums, 51, position + offset, 0.19, offset % 1 ? 59 : 72);
    for (const offset of measure % 3 ? [0, 2] : [0, 1.68, 2.7]) note(drums, 36, position + offset, 0.15, 88);
    for (const offset of [1, 3]) note(drums, 38, position + offset, 0.16, 81);
    if (measure % 4 === 3) note(drums, 42, position + 3.68, 0.14, 77);
  }
  return [piano, guitar, bass, trumpet, saxophone, drums].map(part => ({ ...part, notes: part.notes.sort((a, b) => a.time - b.time || a.midi - b.midi) }));
}

function playEvents(part) {
  return part.notes.flatMap(note => [
    { frame: Math.round(note.time * sampleRate), ...note, active: true },
    { frame: Math.round((note.time + note.duration) * sampleRate), ...note, active: false },
  ]).sort((a, b) => a.frame - b.frame || Number(a.active) - Number(b.active));
}

async function renderPart(part, frames) {
  const bank = recordingBank(`gc:${part.bank}`);
  assert.ok(bank, part.bank);
  const bankAddress = recordingAddress(bank);
  const source = await readFile(new URL(bank.file, banks));
  const sound = SoundBankLoader.fromArrayBuffer(Uint8Array.from(source).buffer);
  const synth = new SpessaSynthProcessor(sampleRate, { effectsEnabled: false });
  try {
    await synth.ready;
    synth.soundBankManager.addSoundBank(sound, part.bank);
    synth.midiChannels[0].setDrums(Boolean(part.percussion));
    synth.controllerChange(0, 0, bankAddress.bankMSB);
    synth.controllerChange(0, 32, bankAddress.bankLSB);
    synth.programChange(0, bankAddress.program);
    assert.equal(synth.midiChannels[0].preset?.program, bankAddress.program, part.bank);
    const length = frames;
    const left = new Float32Array(length);
    const right = new Float32Array(length);
    const events = playEvents(part);
    for (let frame = 0, next = 0; frame < length;) {
      while (events[next]?.frame === frame) {
        const event = events[next++];
        if (event.active) synth.noteOn(0, event.midi, event.velocity);
        else synth.noteOff(0, event.midi);
      }
      const end = Math.min(length, frame + 128, events[next]?.frame ?? length);
      synth.process(left.subarray(frame, end), right.subarray(frame, end));
      frame = end;
    }
    let peak = 0;
    for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    assert.ok(peak > 0.001 && Number.isFinite(peak), `Hoorbare opname ${part.bank}`);
    return { left, right, scale: part.peak / peak, sha256: digest(source), license: bank.source.license };
  } finally {
    synth.destroy();
  }
}

function toWave(left, right) {
  const wave = createWaveFile(sampleRate, left.length);
  let peak = 0;
  for (let i = 0; i < left.length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  const scale = 32767 * Math.min(1, 0.93 / peak);
  const pcm = new Int16Array(left.length * 2);
  for (let i = 0; i < left.length; i++) {
    pcm[2 * i] = Math.round(scale * left[i]);
    pcm[2 * i + 1] = Math.round(scale * right[i]);
  }
  wave.append(pcm);
  return wave.bytes;
}

function toMidi(parts) {
  const midi = new Midi();
  midi.header.name = 'Proefmix · vier bekende partijen';
  midi.header.setTempo(tempo);
  for (const [index, part] of parts.entries()) {
    const track = midi.addTrack();
    track.name = part.name;
    track.channel = part.percussion ? 9 : index;
    track.instrument.number = part.program;
    part.notes.forEach(({ velocity, ...note }) => track.addNote({ ...note, velocity: velocity / 127 }));
  }
  return midi.toArray();
}

export async function makeFixture(folder, long = false) {
  const parts = long ? makeLongParts() : makeParts();
  return renderFixture(folder, { parts, seconds: long ? 24.65 : duration });
}

export async function renderFixture(folder, { parts, seconds, metadata = {}, midiBytes = toMidi(parts) }) {
  await mkdir(folder, { recursive: true });
  const left = new Float32Array(Math.round(seconds * sampleRate));
  const right = new Float32Array(left.length);
  for (const part of parts) {
    const recording = await renderPart(part, left.length);
    for (let i = 0; i < left.length; i++) {
      recording.left[i] *= recording.scale * (1 - Math.max(0, part.pan));
      recording.right[i] *= recording.scale * (1 + Math.min(0, part.pan));
      left[i] += recording.left[i];
      right[i] += recording.right[i];
    }
    const stem = toWave(recording.left, recording.right);
    part.recording = { bankSha256: recording.sha256, license: recording.license, stem: `${part.family}.wav`, stemSha256: digest(stem) };
    await writeFile(path.join(folder, part.recording.stem), stem);
  }
  const mix = toWave(left, right);
  const manifest = { sampleRate, duration: seconds, tempo, timeSignature: [4, 4], mix: 'proefmix.wav', mixSha256: digest(mix), ...metadata, parts };
  await Promise.all([
    writeFile(path.join(folder, manifest.mix), mix),
    writeFile(path.join(folder, 'bronpartijen.mid'), midiBytes),
    writeFile(path.join(folder, 'verwacht.json'), JSON.stringify(manifest, null, 2) + '\n'),
  ]);
  return manifest;
}

function instrumentFamily(program, percussion) {
  if (percussion) return 'drums';
  if (program < 8) return 'piano';
  if (program >= 24 && program < 32) return 'guitar';
  if (program >= 32 && program < 40) return 'bass';
  if (program === 56 || program === 59) return 'trumpet';
  if (program >= 64 && program <= 67) return 'saxophone';
  return `gm:${program}`;
}

function matchNotes(expected, detected, instrumentMatches, toleranceSeconds) {
  const candidates = expected.map(note => detected.map((result, index) => ({
    result, index, error: Math.abs(result.time - note.time),
  })).filter(({ result, error }) => note.midi === result.midi && error <= toleranceSeconds && instrumentMatches(note, result))
    .sort((a, b) => a.error - b.error));
  const matches = new Map();
  function assign(expectedIndex, visited) {
    for (const { index } of candidates[expectedIndex]) {
      if (visited.has(index)) continue;
      visited.add(index);
      if (!matches.has(index) || assign(matches.get(index), visited)) {
        matches.set(index, expectedIndex);
        return true;
      }
    }
    return false;
  }
  expected.forEach((_, index) => assign(index, new Set()));
  return [...matches].map(([detectedIndex, expectedIndex]) => ({ expected: expected[expectedIndex], detected: detected[detectedIndex] }));
}

function ratio(numerator, denominator) {
  return denominator ? numerator / denominator : null;
}

function metrics(expected, detected, matches) {
  const average = values => values.length ? values.reduce((total, value) => total + value, 0) / values.length : null;
  return {
    expected: expected.length,
    detected: detected.length,
    matched: matches.length,
    precision: ratio(matches.length, detected.length),
    recall: ratio(matches.length, expected.length),
    f1: ratio(2 * matches.length, expected.length + detected.length),
    meanOnsetErrorMs: average(matches.map(({ expected: a, detected: b }) => 1000 * Math.abs(a.time - b.time))),
    meanDurationErrorMs: average(matches.filter(({ expected: a }) => a.family !== 'drums').map(({ expected: a, detected: b }) => 1000 * Math.abs(a.duration - b.duration))),
  };
}

export function scoreTranscription(reference, midiBytes, toleranceSeconds = tolerance) {
  const midi = new Midi(midiBytes);
  const expected = reference.parts.flatMap(({ notes, percussion, program }) => notes.map(note => ({
    ...note, family: instrumentFamily(program, percussion), program,
  })));
  const tracks = midi.tracks.filter(track => track.notes.length).map(track => ({
    name: track.name, channel: track.channel, program: track.instrument.number,
    family: instrumentFamily(track.instrument.number, track.instrument.percussion), count: track.notes.length,
  }));
  const detected = midi.tracks.flatMap(track => track.notes.map(note => ({
    midi: note.midi, time: note.time, duration: note.duration, program: track.instrument.number,
    family: instrumentFamily(track.instrument.number, track.instrument.percussion),
  })));
  const comparableSound = (a, b) => (a.family === 'drums') === (b.family === 'drums');
  const sameFamily = (a, b) => a.family === b.family;
  const pitchOnly = matchNotes(expected, detected, comparableSound, toleranceSeconds);
  const family = matchNotes(expected, detected, sameFamily, toleranceSeconds);
  const exactProgram = matchNotes(expected, detected, (a, b) => sameFamily(a, b) && (a.family === 'drums' || a.program === b.program), toleranceSeconds);
  const byInstrument = Object.fromEntries([...new Set([...expected, ...detected].map(note => note.family))].map(group => [group, metrics(
    expected.filter(note => note.family === group), detected.filter(note => note.family === group), family.filter(({ expected: note }) => note.family === group),
  )]));
  const pairedExpected = new Set(family.map(pair => pair.expected));
  const pairedDetected = new Set(family.map(pair => pair.detected));
  const assignments = Object.create(null);
  for (const { expected: source, detected: found } of pitchOnly) {
    const key = `${source.family}:${source.program} -> ${found.family}:${found.program}`;
    assignments[key] = (assignments[key] ?? 0) + 1;
  }
  return {
    toleranceMs: toleranceSeconds * 1000, tracks,
    pitchAndOnset: metrics(expected, detected, pitchOnly),
    pitchOnsetAndFamily: metrics(expected, detected, family),
    pitchOnsetAndProgram: metrics(expected, detected, exactProgram),
    byInstrument, assignments,
    unmatchedExpected: expected.filter(note => !pairedExpected.has(note)),
    unmatchedDetected: detected.filter(note => !pairedDetected.has(note)),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [action, source, midi, output] = process.argv.slice(2);
  if ((action === 'make' || action === 'make-long') && source) {
    const result = await makeFixture(source, action === 'make-long');
    console.log(JSON.stringify({ mix: path.join(source, result.mix), sha256: result.mixSha256,
      notes: Object.fromEntries(result.parts.map(part => [part.family, part.notes.length])) }, null, 2));
  } else if (action === 'score' && source && midi) {
    const [reference, transcription] = await Promise.all([readFile(source, 'utf8').then(JSON.parse), readFile(midi)]);
    const report = scoreTranscription(reference, transcription);
    const evidence = JSON.stringify(report, null, 2) + '\n';
    if (output) await writeFile(output, evidence);
    else console.log(evidence);
  } else {
    throw Error('Gebruik make <map>, make-long <map> of score <verwacht.json> <herkend.mid> [resultaat.json].');
  }
}
