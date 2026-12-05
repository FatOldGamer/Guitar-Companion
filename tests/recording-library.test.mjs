import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {SoundBankLoader, SpessaSynthProcessor} from 'spessasynth_core';
import {auditRecordingLibrary, measuredPitch} from '../scripts/audit-recording-library.mjs';
import {instrumentProgramFromName, playbackPreset} from '../src/instruments.mjs';
import {planPractice} from '../src/practice.mjs';
import {parseProject, projectBytes} from '../src/project.mjs';
import {recordingGain} from '../src/recording-gain.mjs';
import {RECORDING_BANKS, recordingAddress, recordingBank, recordingTechnique} from '../src/recording-library.mjs';
import {recordingChoices} from '../src/recording-selector.mjs';

test('pitch measurements distinguish a shifted octave from the written note', () => {
  const rate = 48000;
  const wave = hz => Float32Array.from({length: rate / 4}, (_, index) => {
    const phase = 2 * Math.PI * hz * index / rate;
    return .23 * Math.sin(phase) + .5 * Math.sin(phase * 2) + .27 * Math.sin(phase * 3);
  });
  for (const [hz, cents] of [[220, -1200], [440, 0], [880, 1200], [440 * 2 ** (40 / 1200), 40]]) {
    const pitch = measuredPitch(wave(hz), 69, rate);
    assert.ok(pitch && pitch.correlation > .98 && Math.abs(pitch.cents - cents) < 2,
      `De PCM-metingen detecteren ${hz.toFixed(2)} Hz als ${cents} cent ten opzichte van A4.`);
  }
  assert.equal(measuredPitch(new Float32Array(rate / 4), 69, rate), null);
});

test('all dedicated recording banks match their bundled sources and render the advertised registers', async () => {
  const report = await auditRecordingLibrary(RECORDING_BANKS);
  assert.equal(report.status, 'passed');
  assert.equal(report.count, RECORDING_BANKS.length);
  assert.deepEqual(Object.keys(report.categories).sort(), ['aerophone', 'chordophone', 'electrophone', 'idiophone', 'membranophone']);
  assert.ok(report.audibleProbes >= report.count, 'Elke opnamebank is via dezelfde synthesizer gebruikt als de Windows-app.');
});

test('legacy MIDI choices resolve only their verified recording when one is available', () => {
  for (let program = 0; program < 128; program++) {
    const expected = RECORDING_BANKS.find(bank => bank.defaultFor === program);
    assert.equal(recordingBank(playbackPreset(program)), expected, `Exacte opnamekeuze voor MIDI-programma ${program}.`);
  }
});

test('existing synth lead projects use the selectable block-wave synth and retain the low written pitches', async () => {
  const presetId = 'gc:square-lead-synth';
  const bank = recordingBank(playbackPreset('0:0:80:0'));
  assert.equal(bank, recordingBank(presetId));
  assert.equal(instrumentProgramFromName('synth lead'), 80);
  const selector = recordingChoices(presetId);
  const group = selector.categories.find(({id}) => id === 'electronic');
  assert.ok(group.types.find(({id}) => id === 'synthesizer').recordings.some(({id}) => id === presetId));

  const bytes = await readFile(new URL(`../public/soundfonts/${bank.file}`, import.meta.url));
  const synth = new SpessaSynthProcessor(48000, {effectsEnabled: false});
  try {
    await synth.ready;
    synth.soundBankManager.addSoundBank(SoundBankLoader.fromArrayBuffer(Uint8Array.from(bytes).buffer), bank.id);
    const {bankMSB, bankLSB, program} = recordingAddress(bank);
    const channel = 1;
    synth.controllerChange(channel, 0, bankMSB);
    synth.controllerChange(channel, 32, bankLSB);
    synth.programChange(channel, program);
    synth.midiChannels[channel].setSystemParameter('gain', recordingGain(bank));
    const selected = synth.midiChannels[channel].preset;
    assert.deepEqual([selected.bankMSB, selected.bankLSB, selected.program], [bankMSB, bankLSB, 80]);
    for (const midi of [28, 31, 61]) {
      synth.stopAll(true);
      synth.noteOn(channel, midi, 88);
      const left = new Float32Array(49152), right = new Float32Array(left.length);
      for (let frame = 0; frame < left.length; frame += 128) {
        synth.process(left.subarray(frame, frame + 128), right.subarray(frame, frame + 128));
      }
      for (const from of [1024, 40000]) {
        const signal = left.subarray(from, from + 6400);
        const rms = Math.sqrt(signal.reduce((energy, value) => energy + value ** 2, 0) / signal.length);
        assert.ok(rms > .005, `MIDI ${midi} klinkt ook in de aangehouden lus.`);
        const pitch = measuredPitch(signal, midi);
        assert.ok(pitch && pitch.correlation > .98 && Math.abs(pitch.cents) < 3, JSON.stringify({midi, pitch}));
      }
      synth.noteOff(channel, midi);
    }
  } finally { synth.destroy(); }
});

test('recorded playing techniques route to the specific bank of their instrument', () => {
  const techniques = RECORDING_BANKS.filter(bank => bank.techniqueOf);
  assert.ok(techniques.length, 'De catalogus bevat technieken met aparte opnamen.');
  for (const variant of techniques) {
    const parent = recordingBank(`gc:${variant.techniqueOf}`);
    assert.ok(parent, `${variant.name} hoort bij een opgenomen instrument.`);
    assert.equal(parent.category, variant.category);
    assert.equal(parent.family, variant.family);
    assert.equal(recordingTechnique(parent, variant.technique), variant);
    assert.notDeepEqual(recordingAddress(parent), recordingAddress(variant), 'Elke speeltechniek opent haar eigen opnamebank.');
    if (parent.techniques.includes('arco')) assert.equal(recordingTechnique(variant, 'arco'), parent);
  }
});

test('recorded variants keep their exact namespaced identities in projects and ensemble playback plans', () => {
  const part = (id, bank) => ({
    id, name: bank.name, instrument: bank.isDrum ? 'drums' : 'other',
    program: bank.program, percussion: Boolean(bank.isDrum),
    notes: [{beat: 0, duration: 1, midi: bank.range[0]}], chords: [],
  });
  for (const bank of RECORDING_BANKS) {
    const presetId = `gc:${bank.id}`;
    const preset = playbackPreset(presetId);
    assert.equal(preset.id, presetId);
    assert.equal(preset.program, bank.program, 'MIDI-uitwisseling behoudt het bijbehorende GM-programma.');
    assert.equal(recordingBank(preset)?.id, bank.id);
    const score = {
      title: 'Bibliotheekproef', key: 'C', tempo: 200,
      measures: [{start: 0, length: 4, numerator: 4, denominator: 4}],
      parts: [part('a', bank), part('b', bank)],
    };
    const practice = {instrumentPreset: presetId, instrumentProgram: bank.program};
    const reopened = parseProject(projectBytes(score, 'a', {mode: 'original', notation: 'staff'}, practice));
    assert.equal(reopened.practice.instrumentPreset, presetId);
    assert.equal(reopened.score.parts[0].notes[0].midi, bank.range[0]);
    const restored = {...reopened.score,
      parts: reopened.score.parts.map(track => ({...track, practiceInstrumentPreset: reopened.practice.instrumentPreset}))};
    const plan = planPractice(restored, {partId: 'a', scope: 'all', bpm: 200});
    assert.deepEqual(plan.tracks.map(track => track.instrumentPreset), [presetId, presetId]);
    assert.deepEqual(plan.clicks.map(click => Math.round(click.time * 48000)), [0, 14400, 28800, 43200]);
    assert.ok(plan.notes.every(note => note.time === 0 && note.midi === bank.range[0]));
  }
});
