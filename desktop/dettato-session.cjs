'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const { availableParallelism } = require('node:os');
const path = require('node:path');

const modelFile = 'dettato-f16.gguf';
const executableFile = 'audiocpp_cli.exe';
const maxMidiBytes = 20 * 1024 * 1024;
const maxManifestBytes = 40 * 1024 * 1024;
const maxNotes = 50_000;
const noNotes = 'De audioherkenner leverde geen bewerkbare noten op. Probeer een opname waarin de instrumenten duidelijk klinken.';
const invalidNotes = 'De audioherkenner leverde geen geldige noottijden op.';
const stageByLog = [
  ['dettato.tuning_ms', 'Toonhoogten en inzetten herkennen…'],
  ['dettato.evidence.features_ms', 'De gevonden noten vergelijken…'],
  ['dettato.grouping_ms', 'Melodie en slagwerk aan partijen koppelen…'],
  ['dettato.transcribe_ms', 'De instrumentpartijen samenstellen…'],
];

async function audioEngineAvailable(home) {
  try {
    const files = await Promise.all([executableFile, modelFile].map((file) => fs.stat(path.join(home, file))));
    return files.every((file) => file.isFile() && file.size > 0);
  } catch {
    return false;
  }
}

function engineLog(onStage) {
  let tail = '', stage = -1;
  return (chunk) => {
    const text = tail + chunk.toString();
    for (let index = stage + 1; index < stageByLog.length; index++) {
      const [marker, label] = stageByLog[index];
      if (text.includes(marker)) {
        onStage(label);
        stage = index;
      }
    }
    tail = text.slice(-160);
  };
}

function requestLog(requests, onStage) {
  const pending = new Map(requests.map(({ id, completed }) => [id, completed]));
  let tail = '';
  return (chunk) => {
    const text = tail + chunk.toString();
    for (const [, id] of text.matchAll(/^request_id=([a-z]+)\r?\n/gmu)) {
      const label = pending.get(id);
      if (label) onStage(label);
      pending.delete(id);
    }
    tail = text.slice(-48);
  };
}

function runCli({ home, directory, signal, onStage, spawnProcess = spawn }, requestFile, manifestFile, requests) {
  const threads = String(Math.max(1, Math.min(availableParallelism() - 1, 6)));
  const args = ['--family', 'dettato', '--model', path.join(home, modelFile), '--task', 'midi', '--backend', 'best',
    '--threads', threads, '--request-sequence', requestFile, '--batch-manifest-out', manifestFile, '--out-dir', directory, '--log'];
  return new Promise((resolve, reject) => {
    const child = spawnProcess(path.join(home, executableFile), args, {
      cwd: home, signal, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, TEMP: directory, TMP: directory, TMPDIR: directory },
    });
    let launchError;
    child.once('spawn', () => {
      if (signal.aborted) return;
      const detail = requests.length === 1 ? '1 analyse' : `${requests.length} analyses`;
      onStage(`Gedeelde Dettato-sessie gestart · ${detail}…`);
    });
    child.stdout.on('data', requestLog(requests, onStage));
    child.stderr.on('data', engineLog(onStage));
    child.once('error', (error) => { launchError = error; });
    child.once('close', (exitCode) => {
      if (signal.aborted) reject(signal.reason);
      else if (exitCode !== 0 || launchError) {
        reject(new Error('De lokale audioherkenner kon deze opname niet verwerken. Probeer een korter fragment.'));
      } else resolve();
    });
  });
}

async function readBounded(file, limit, message, signal) {
  const stat = await fs.stat(file).catch(() => null);
  if (!stat?.isFile() || !stat.size || stat.size > limit) throw new Error(message);
  return fs.readFile(file, { signal });
}

function midiValue(value) {
  return Number.isInteger(value) && value >= 0 && value <= 127;
}

function rawNote(note, durationSeconds) {
  if (!note || !midiValue(note.pitch) || !midiValue(note.velocity) || !Number.isFinite(note.onset) ||
      !Number.isFinite(note.offset) || note.onset < 0 || note.offset < note.onset || note.offset > durationSeconds + 2) {
    throw new Error(invalidNotes);
  }
  const { pitch, onset, offset, velocity } = note;
  return { pitch, onset, offset, velocity };
}

function rawTracks(entry, durationSeconds) {
  const output = entry?.custom_schema_output;
  const tracks = output?.data?.tracks;
  if (output?.schema !== 'dettato-notes-v1' || !Array.isArray(tracks) || tracks.length > 128) {
    throw new Error(invalidNotes);
  }
  let noteCount = 0;
  return tracks.map((track) => {
    if (!track || !Array.isArray(track.notes) || typeof track.name !== 'string' ||
        !midiValue(track.program) || typeof track.is_drum !== 'boolean') throw new Error(invalidNotes);
    noteCount += track.notes.length;
    if (noteCount > maxNotes) throw new Error('Gebruik een fragment met maximaal 50.000 herkende noten.');
    return { name: track.name.slice(0, 200), program: track.program, isDrum: track.is_drum,
      notes: track.notes.map((note) => rawNote(note, durationSeconds)) };
  });
}

async function readOutput(entry, id, { directory, signal, durationSeconds }) {
  const midi = await readBounded(path.join(directory, `${id}.mid`), maxMidiBytes, noNotes, signal);
  if (midi.length < 14 || midi.toString('ascii', 0, 4) !== 'MThd') throw new Error(noNotes);
  return { bytes: new Uint8Array(midi), rawTracks: rawTracks(entry, durationSeconds) };
}

async function readSession(requests, manifestFile, options) {
  const manifest = await readBounded(manifestFile, maxManifestBytes, invalidNotes, options.signal);
  let entries;
  try { entries = JSON.parse(manifest.toString('utf8'))?.requests; }
  catch { throw new Error(invalidNotes); }
  if (!Array.isArray(entries) || entries.length > requests.length) throw new Error(invalidNotes);
  const results = new Map();
  for (const { id } of requests) {
    options.signal.throwIfAborted();
    try { results.set(id, await readOutput(entries.find((entry) => entry?.id === id), id, options)); }
    catch (error) {
      options.signal.throwIfAborted();
      if (id === 'mix') throw error;
    }
  }
  return results;
}

async function runDettatoSession(options, requests) {
  const requestFile = path.join(options.directory, 'dettato-requests.json');
  const manifestFile = path.join(options.directory, 'dettato-resultaat.json');
  const batch = requests.map(({ id, audio }) => ({ id, audio }));
  await fs.writeFile(requestFile, JSON.stringify({ requests: batch }), { signal: options.signal });
  options.signal.throwIfAborted();
  await runCli(options, requestFile, manifestFile, requests);
  options.signal.throwIfAborted();
  return readSession(requests, manifestFile, options);
}

module.exports = { audioEngineAvailable, runDettatoSession };
