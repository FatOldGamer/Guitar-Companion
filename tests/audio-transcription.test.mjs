import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import midiPackage from '@tonejs/midi';
import { estimateAudioTempo } from '../src/core/audio-rhythm.ts';
import { importMusic, isAudioSource } from '../src/sources.mjs';
import engine from '../desktop/audio-transcription.cjs';
import contracts from '../desktop/ipc-contracts.cjs';

const { Midi } = midiPackage;

function audioMidi() {
  const midi = new Midi();
  midi.header.setTempo(120);
  for (const [name, program, channel, pitch] of [['Nylon guitar', 24, 0, 64], ['Acoustic bass', 32, 1, 41], ['Drums', 0, 9, 36]]) {
    const track = midi.addTrack();
    track.name = name;
    track.channel = channel;
    track.instrument.number = program;
    track.addNote({ midi: pitch, time: 0.02, duration: 0.57 });
    track.addNote({ midi: pitch, time: 0.666, duration: 0.215 });
  }
  return midi.toArray();
}

function pcm() {
  const bytes = Buffer.alloc(46);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(38, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(48_000, 24);
  bytes.writeUInt32LE(96_000, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(2, 40);
  return bytes;
}

test('audio is parsed into independent editable tracks on the selected quarter grid and meter', async () => {
  const mp3 = Uint8Array.from([73, 68, 51]);
  const score = await importMusic({ name: 'Bandproef.MP3', bytes: mp3 }, {
    transcribeAudio: async (request) => {
      assert.equal(request.name, 'Bandproef.MP3');
      assert.deepEqual(request.bytes, mp3);
      return { name: 'engine.mid', bytes: audioMidi(), settings: { tempo: 90, numerator: 3, denominator: 4 } };
    },
  });
  assert.equal(score.title, 'Bandproef');
  assert.equal(score.origin.format, 'Audio');
  assert.deepEqual(score.tempoMap, [{ beat: 0, bpm: 90 }]);
  assert.deepEqual(score.measures.map(({ numerator, denominator }) => [numerator, denominator]), [[3, 4]]);
  assert.deepEqual(score.parts.map(({ instrument }) => instrument), ['guitar', 'bass', 'drums']);
  assert.deepEqual(score.parts[0].notes.map(({ beat, duration }) => [beat, duration]), [[0, 1], [1, 0.25]]);
  assert.equal(await importMusic({ name: 'Bandproef.wav', bytes: mp3 }, { transcribeAudio: async () => ({ canceled: true }) }), null);
});

test('tempo estimation uses repeated attacks, with a transparent fallback for sparse evidence', () => {
  assert.deepEqual(estimateAudioTempo([0, 0.6, 1.2, 1.8, 2.4, 3, 3.6, 4.2]), { bpm: 100, estimated: true });
  assert.deepEqual(estimateAudioTempo([0, 1, 2, 3, 4, 5, 6, 7]), { bpm: 60, estimated: true });
  assert.deepEqual(estimateAudioTempo([0, 0.6]), { bpm: 120, estimated: false });
});

test('the orchestra profile compares both nameless desktop MIDI perspectives', async () => {
  const midi = new Midi();
  const track = midi.addTrack();
  track.instrument.number = 40;
  for (let index = 0; index < 8; index++) track.addNote({ midi: 60 + index, time: index * 0.5, duration: 0.35 });
  const bytes = midi.toArray();
  const score = await importMusic({ name: 'Strijkers.mp3', bytes: Uint8Array.from([73, 68, 51]) }, {
    transcribeAudio: async () => ({ name: 'result.mid', bytes, settings: { profile: 'orchestra', tempo: 120 },
      variants: ['left', 'right'].map((role) => ({ role, bytes })) }),
  });
  assert.equal(score.origin.profile, 'orchestra');
  assert.match(score.warnings.join(' '), /Stereocontrole bevestigde 8 inzetten/);
  assert.equal(score.parts[0].notes.length, 8);
});

test('desktop validates the source type, bar settings and normalized PCM bounds', () => {
  assert.equal(isAudioSource('opname.FLAC'), true);
  const request = { name: 'clip.wav', bytes: pcm() };
  assert.deepEqual(contracts.mainRequest('transcribe-audio', request).settings, { numerator: 4, denominator: 4 });
  for (const invalid of [{ name: 'clip.js' }, { tempo: '100' }, { numerator: 2.5 }, { denominator: 7 }]) {
    assert.throws(() => contracts.mainRequest('transcribe-audio', { ...request, ...invalid }));
  }
  assert.equal(engine.audioDuration(pcm()), 1 / 48_000);
  assert.throws(() => engine.audioDuration(Buffer.alloc(10)), /lokale WAV/);
  const bad = pcm();
  bad.writeUInt32LE(75_000, 24);
  assert.throws(() => engine.audioDuration(bad), /lokale WAV/);
});

test('cancel stops the native process before its private work files are removed', async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'gc-audio-test-'));
  const abort = new AbortController();
  let directory, signalSeen;
  try {
    await Promise.all(['audiocpp_cli.exe', 'dettato-f16.gguf'].map((file) => fs.writeFile(path.join(home, file), 'fixture')));
    const recognition = engine.runAudioTranscription({ home, bytes: pcm(), signal: abort.signal, spawnProcess: (file, args, options) => {
      assert.equal(file, path.join(home, 'audiocpp_cli.exe'));
      assert.equal(options.windowsHide, true);
      directory = args[args.indexOf('--out-dir') + 1];
      const child = new EventEmitter();
      child.stdout = new EventEmitter();
      child.stderr = new EventEmitter();
      options.signal.addEventListener('abort', async () => {
        signalSeen = (await fs.stat(path.join(directory, 'opname.wav'))).isFile();
        child.emit('close', null);
      });
      queueMicrotask(() => abort.abort(new Error('afgebroken')));
      return child;
    } });
    await assert.rejects(recognition, /afgebroken/);
    assert.equal(signalSeen, true);
    await assert.rejects(fs.stat(directory), { code: 'ENOENT' });
  } finally {
    await fs.rm(home, { recursive: true, force: true });
  }
});
