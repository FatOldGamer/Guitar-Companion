import assert from 'node:assert/strict';
import test from 'node:test';
import {auditRecordingLibrary, measuredPitch} from '../scripts/audit-recording-library.mjs';
import {playbackPreset} from '../src/instruments.mjs';
import {planPractice} from '../src/practice.mjs';
import {parseProject, projectBytes} from '../src/project.mjs';
import {RECORDING_BANKS, recordingAddress, recordingBank, recordingTechnique} from '../src/recording-library.mjs';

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
