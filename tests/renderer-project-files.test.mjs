import assert from 'node:assert/strict';
import { test } from 'node:test';
import midiPackage from '@tonejs/midi';
import { AUDIO_SAMPLE_RATE, MAX_AUDIO_SECONDS } from '../src/audio-import-options.mjs';
import { projectBytes } from '../src/project.mjs';
import { encodeRecognitionWave } from '../src/renderer/audio-file-decode.mjs';
import { createProjectFiles } from '../src/renderer/project-files.mjs';

const score = {
  title: 'Eén maat',
  tempo: 90,
  measures: [{ start: 0, length: 4, numerator: 4, denominator: 4 }],
  parts: [
    { id: 'guitar', name: 'Gitaar', instrument: 'guitar', notes: [{ beat: 0, duration: 4, midi: 64 }], chords: [] },
  ],
};

test('opening routes both selected and retried files through project validation', async () => {
  let file = { name: 'fout.guitarist', bytes: new Uint8Array([0]) };
  const state = { importMode: 'append' };
  const opened = [];
  const files = createProjectFiles({
    state,
    api: { chooseFile: async () => file },
    render() {},
    startProject: (...args) => opened.push(args),
  });
  await files.openChosenFile();
  assert.equal(state.importMode, null);
  assert.equal(state.importFailure.name, 'fout.guitarist');
  assert.equal(opened.length, 0);
  await state.retryImport();
  assert.equal(state.importFailure.name, 'fout.guitarist');
  file = { name: 'goed.guitarist', bytes: projectBytes(score, 'guitar', {}) };
  await files.openChosenFile();
  assert.equal(state.importFailure, null);
  assert.equal(opened.length, 1);
  const [music, partId, project, options] = opened[0];
  assert.deepEqual(music, score);
  assert.equal(partId, 'guitar');
  assert.deepEqual(project.settings, {});
  assert.equal(options.sourceFile, file);
});

test('project saving reuses the active file until Save As is requested', async () => {
  const saves = [];
  const dirty = [];
  const state = { score, partId: 'guitar', edited: { score }, settings: {}, exports: [], projectFileId: 'eerste' };
  const files = createProjectFiles({
    state,
    hasPart: () => true,
    task: (work) => work(),
    workspaceSaveTitle: () => score.title,
    workspaceDocument: () => ({ partStates: {} }),
    api: {
      save: async (options) => {
        saves.push(options);
        return { name: 'Eén maat.guitarist', projectFileId: options.projectFileId ?? 'tweede' };
      },
    },
    setDirty: (value) => dirty.push(value),
    refreshRecents: async () => {},
  });
  assert.equal(await files.runSave('project'), true);
  assert.equal(await files.runSave('project', { saveAs: true }), true);
  assert.deepEqual(
    saves.map((save) => save.projectFileId),
    ['eerste', undefined],
  );
  assert.equal(state.projectFileId, 'tweede');
  assert.deepEqual(dirty, [false, false]);
});

const xml = new TextEncoder().encode(
  '<score-partwise><part-list><score-part id="G"><part-name>Gitaar</part-name></score-part></part-list><part id="G"><measure number="1"><note><pitch><step>G</step><octave>4</octave></pitch><duration>4</duration></note></measure></part></score-partwise>',
);

test('scan confirmation happens before recognition and cancellation preserves the dirty project', async () => {
  const calls = [];
  const state = { score, partId: 'guitar', dirty: true };
  const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'voorbeeld.png');
  const approval = { work: state.score };
  let accept = false;
  const files = createProjectFiles({
    state,
    api: {
      info: async () => ({ omr: true }),
      recognize: async ({ bytes }) => {
        calls.push('recognize');
        assert.deepEqual([...bytes], [0x89, 0x50, 0x4e, 0x47]);
        return { name: 'voorbeeld.musicxml', bytes: xml };
      },
    },
    dialog: async () => {
      calls.push('scan');
      return { result: 'scan', fields: new Map() };
    },
    escape: String,
    confirmScanImport: async () => {
      calls.push('confirm');
      return accept ? approval : false;
    },
    clearUnchosenSource: () => false,
    task: async (run) => run({ signal: new AbortController().signal }),
    chooseImported: async (_, useApproval) => {
      calls.push('import');
      assert.equal(useApproval, approval);
      assert.deepEqual(state.importSource.bytes, await file.bytes());
      return true;
    },
  });
  await files.openLocal(file);
  assert.deepEqual(calls, ['scan', 'confirm']);
  assert.equal(state.score, score);
  assert.equal(state.dirty, true);
  accept = true;
  await state.retryImport();
  assert.deepEqual(calls, ['scan', 'confirm', 'scan', 'confirm', 'recognize', 'import']);
});

test('retrying recognition for an appended part retains its intent after the command has closed', async () => {
  const state = { score, importMode: 'append', dirty: true };
  const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'extra.png');
  const confirmations = [],
    destinations = [];
  let fail = true;
  const files = createProjectFiles({
    state,
    api: {
      info: async () => ({ omr: true }),
      recognize: async () => {
        if (fail) throw Error('Tijdelijk probleem');
        return { name: 'extra.musicxml', bytes: xml };
      },
    },
    dialog: async () => ({ result: 'scan', fields: new Map() }),
    escape: String,
    confirmScanImport: async (mode) => {
      confirmations.push(mode);
      return null;
    },
    clearUnchosenSource: () => false,
    task: async (run) => run({ signal: new AbortController().signal }),
    render() {},
    chooseImported: async (_, _approval, { mode }) => {
      destinations.push(mode);
      return true;
    },
  });
  await files.openLocal(file);
  assert.match(state.importFailure.message, /Tijdelijk probleem/);
  state.importMode = null;
  fail = false;
  await state.retryImport();
  assert.deepEqual(confirmations, ['append', 'append']);
  assert.deepEqual(destinations, ['append']);
  assert.equal(state.score, score);
});

const sampleBuffer = {
  length: 4,
  sampleRate: 48_000,
  numberOfChannels: 2,
  getChannelData: (channel) => (channel ? new Float32Array([0.5, 0, 0, -1]) : new Float32Array([0.5, -0.5, 0, -1])),
};

test('audio encoding retains the frame count and writes bounded mono PCM at 48 kHz', async () => {
  const wav = await encodeRecognitionWave(sampleBuffer);
  const view = new DataView(wav.buffer);
  assert.equal(new TextDecoder().decode(wav.subarray(8, 16)), 'WAVEfmt ');
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint32(24, true), 48_000);
  assert.equal(view.getUint16(34, true), 16);
  assert.equal(view.getUint32(40, true), 8);
  assert.deepEqual(
    Array.from({ length: 4 }, (_, index) => view.getInt16(44 + 2 * index, true)),
    [16384, -8192, 0, -32768],
  );
  await assert.rejects(() => encodeRecognitionWave(sampleBuffer, AbortSignal.abort()), { name: 'AbortError' });
  await assert.rejects(() => encodeRecognitionWave({ ...sampleBuffer, length: AUDIO_SAMPLE_RATE * MAX_AUDIO_SECONDS + 1 }),
    new RegExp(`maximaal ${MAX_AUDIO_SECONDS / 60} minuten`));
});

test('opening audio without the local engine keeps the project available and explains the missing module', async () => {
  const state = { score, partId: 'guitar', dirty: true };
  const file = new File([], 'Fragment.mp3');
  const files = createProjectFiles({
    state,
    render() {},
    api: {
      info: async () => ({ audio: false }),
      transcribeAudio: () => assert.fail('Audio must not be sent when the engine is missing.'),
    },
    dialog: () => assert.fail('No recognition settings can be used without the local engine.'),
  });
  await files.openLocal(file);
  assert.match(state.importFailure.message, /lokale audiomodule ontbreekt/);
  assert.equal(state.score, score);
  assert.equal(state.dirty, true);
});

test('opening audio asks to keep the current project before recognition and then opens all recognized parts together', async (t) => {
  const original = globalThis.OfflineAudioContext;
  t.after(() => {
    if (original) globalThis.OfflineAudioContext = original;
    else delete globalThis.OfflineAudioContext;
  });
  const calls = [];
  const state = { score, partId: 'guitar', dirty: true };
  const wav = await encodeRecognitionWave(sampleBuffer);
  const transcription = new midiPackage.Midi();
  for (const [channel, program, pitch] of [
    [0, 24, 64],
    [1, 33, 36],
  ]) {
    const track = transcription.addTrack();
    track.channel = channel;
    track.instrument.number = program;
    track.addNote({ midi: pitch, time: 0, duration: 2 });
  }
  const midi = transcription.toArray();
  globalThis.OfflineAudioContext = class {
    decodeAudioData(bytes) {
      calls.push('decode');
      assert.deepEqual(new Uint8Array(bytes), wav);
      return Promise.resolve(sampleBuffer);
    }
  };
  let accept = false;
  const approval = { work: state.score };
  const file = new File([wav], 'Combinatie.wav');
  const settings = { tempo: 115, numerator: 3, denominator: 8 };
  const files = createProjectFiles({
    state,
    render() {},
    api: {
      transcribeAudio: async (request) => {
        calls.push('recognize');
        assert.deepEqual(request, { name: file.name, bytes: wav, ...settings });
        return { name: 'Combinatie.mid', bytes: midi, settings };
      },
    },
    dialog: async ({ title, buttons }) => {
      calls.push('audio-settings');
      assert.equal(title, 'Opname naar bladmuziek');
      assert.deepEqual(buttons[1], ['transcribe', 'Maak bladmuziek', true]);
      return {
        result: 'transcribe',
        fields: new Map([
          ['audio-tempo', '115'],
          ['audio-numerator', '3'],
          ['audio-denominator', '8'],
        ]),
      };
    },
    escape: String,
    field: () => '',
    select: () => '',
    confirmScanImport: async () => {
      calls.push('confirm');
      return accept ? approval : false;
    },
    clearUnchosenSource: () => false,
    task: async (run, _label, cancelable, options) => {
      assert.equal(cancelable, true);
      assert.equal(options.audio, true);
      assert.equal(options.recognizing, true);
      return run({ signal: new AbortController().signal });
    },
    chooseImported: async (music, useApproval, options) => {
      calls.push('import');
      assert.equal(music.parts.length, 2);
      assert.equal(music.origin.format, 'Audio');
      assert.equal(music.tempo, 115);
      assert.equal(music.measures[0].denominator, 8);
      assert.equal(useApproval, approval);
      assert.equal(options.showEnsemble, true);
      return true;
    },
  });
  await files.openLocal(file);
  assert.deepEqual(calls, ['audio-settings', 'confirm']);
  assert.equal(state.score, score);
  assert.equal(state.dirty, true);
  accept = true;
  await state.retryImport();
  assert.equal(state.importFailure, null, state.importFailure?.message);
  assert.deepEqual(calls, ['audio-settings', 'confirm', 'audio-settings', 'confirm', 'decode', 'recognize', 'import']);
});
