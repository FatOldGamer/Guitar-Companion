import assert from 'node:assert/strict';
import test from 'node:test';
import midiPackage from '@tonejs/midi';
import { importMusic } from '../src/sources.mjs';
import { parseProject, projectBytes } from '../src/project.mjs';
import { appendWorkspaceScore, createPartsWorkspace, standalonePartProject } from '../src/parts-workspace.mjs';

const { Midi } = midiPackage;

function nativeAudio(first = 0.0123456789) {
  const midi = new Midi();
  midi.header.setTempo(120);
  const track = midi.addTrack();
  track.instrument.number = 40;
  track.name = 'Viool';
  track.addNote({ midi: 69, time: first, duration: 0.018 });
  track.addNote({ midi: 69, time: first + 0.035, duration: 0.02 });
  const notes = [
    { onset: first, offset: first + 0.018, pitch: 69, velocity: 62 },
    { onset: first + 0.035, offset: first + 0.055, pitch: 69, velocity: 77 },
  ];
  const rawTracks = [{ name: 'Viool', program: 40, isDrum: false, notes }];
  const bytes = midi.toArray();
  return {
    name: 'result.mid', bytes, rawTracks, durationSeconds: 1.845,
    settings: { tempo: 120, profile: 'orchestra' },
    variants: ['left', 'right'].map((role) => ({ role, bytes, rawTracks })),
  };
}

const importDemo = (native = nativeAudio(), name = 'Vioolfragment.mp3') => importMusic(
  { name, bytes: Uint8Array.from([73, 68, 51]) }, { transcribeAudio: async () => native },
);

const saved = (workspace) => parseProject(projectBytes(
  workspace.score, workspace.partId, workspace.settings, workspace.practice, workspace.partStates, workspace.documents,
));

test('audio import saves the native source times from every analysis pass even when notation merges attacks', async () => {
  const native = nativeAudio();
  const score = await importDemo(native);
  assert.equal(score.parts[0].notes.length, 1);
  assert.equal(score.parts[0].notes[0].beat, 0);
  assert.equal(score.parts[0].audioSourceIndex, 0);
  const [recording] = score.audioAnalysis.sources;
  assert.equal(recording.name, 'Vioolfragment.mp3');
  assert.equal(recording.durationSeconds, 1.845);
  assert.deepEqual(recording.passes.map(({ role }) => role), ['mix', 'left', 'right']);
  for (const { tracks: [track] } of recording.passes) {
    assert.deepEqual(track.events, native.rawTracks[0].notes.map(({ onset, offset, pitch, velocity }) =>
      ({ onsetSeconds: onset, offsetSeconds: offset, pitch, velocity })));
  }
  const work = createPartsWorkspace(score);
  work.score.parts[0].notes[0].midi = 70;
  assert.deepEqual(saved(work).score.audioAnalysis, score.audioAnalysis);
});

test('appending two recordings with the same filename binds inherited readings to the intended parts', async () => {
  const original = createPartsWorkspace(await importDemo());
  const second = await importDemo(nativeAudio(0.82));
  const appended = appendWorkspaceScore(original, second);
  assert.deepEqual(appended.score.parts.map((part) => part.audioSourceIndex), [0, 1]);
  assert.deepEqual(saved(appended).score.audioAnalysis.sources, [original.score.audioAnalysis.sources[0], second.audioAnalysis.sources[0]]);
  const standalone = saved(standalonePartProject(appended));
  assert.equal(standalone.score.parts[0].audioSourceIndex, 0);
  assert.deepEqual(standalone.score.audioAnalysis, second.audioAnalysis);
});

test('malformed recognizer times are rejected without accepting opaque data as an audio archive', async () => {
  const native = nativeAudio();
  native.rawTracks[0].notes[0].onset = Infinity;
  await assert.rejects(importDemo(native), /ongeldige brongegevens/u);
  const workspace = createPartsWorkspace(await importDemo());
  workspace.score.parts[0].audioSourceIndex = 5;
  assert.throws(() => saved(workspace), /onbekende audio-opname/u);
});
