'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const { availableParallelism, tmpdir } = require('node:os');
const path = require('node:path');
const { AUDIO_SAMPLE_RATE, MAX_AUDIO_PCM_BYTES } = require('../src/audio-import-options.mjs');

const modelFile = 'dettato-f16.gguf';
const executableFile = 'audiocpp_cli.exe';
const maxMidiBytes = 20 * 1024 * 1024;
const stageByLog = [
  ['dettato.tuning_ms', 'Toonhoogten en inzetten herkennen…'],
  ['dettato.evidence.features_ms', 'De gevonden noten vergelijken…'],
  ['dettato.grouping_ms', 'Melodie en slagwerk aan partijen koppelen…'],
  ['dettato.transcribe_ms', 'De instrumentpartijen samenstellen…'],
];

function audioDuration(bytes) {
  const error = 'De audio kon niet als lokale WAV worden voorbereid. Open een opname van maximaal twaalf minuten.';
  if (!Buffer.isBuffer(bytes) || bytes.length <= 44 || bytes.length > MAX_AUDIO_PCM_BYTES || bytes.length % 2 !== 0) {
    throw new Error(error);
  }
  if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 16) !== 'WAVEfmt ' ||
      bytes.toString('ascii', 36, 40) !== 'data' || bytes.readUInt32LE(4) !== bytes.length - 8 ||
      bytes.readUInt32LE(16) !== 16 || bytes.readUInt16LE(20) !== 1 || bytes.readUInt16LE(22) !== 1 ||
      bytes.readUInt32LE(24) !== AUDIO_SAMPLE_RATE || bytes.readUInt32LE(28) !== AUDIO_SAMPLE_RATE * 2 ||
      bytes.readUInt16LE(32) !== 2 || bytes.readUInt16LE(34) !== 16 || bytes.readUInt32LE(40) !== bytes.length - 44) {
    throw new Error(error);
  }
  return (bytes.length - 44) / (AUDIO_SAMPLE_RATE * 2);
}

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

function runCli({ home, input, directory, signal, onStage, spawnProcess }) {
  const threads = String(Math.max(1, Math.min(availableParallelism() - 1, 6)));
  const args = ['--family', 'dettato', '--model', path.join(home, modelFile), '--task', 'midi', '--backend', 'best',
    '--threads', threads, '--audio', input, '--out-dir', directory, '--log'];
  const readLog = engineLog(onStage);
  return new Promise((resolve, reject) => {
    const child = spawnProcess(path.join(home, executableFile), args, {
      cwd: home, signal, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, TEMP: directory, TMP: directory, TMPDIR: directory },
    });
    let launchError;
    child.stdout.on('data', readLog);
    child.stderr.on('data', readLog);
    child.once('error', (error) => { launchError = error; });
    child.once('close', (exitCode) => {
      if (signal.aborted) reject(signal.reason);
      else if (exitCode !== 0 || launchError) reject(new Error('De lokale audioherkenner kon deze opname niet verwerken. Probeer een korter fragment.'));
      else resolve();
    });
  });
}

async function readEngineMidi(directory) {
  const file = path.join(directory, 'result.mid');
  const stat = await fs.stat(file).catch(() => null);
  if (!stat?.isFile() || stat.size < 14 || stat.size > maxMidiBytes) {
    throw new Error('De audioherkenner leverde geen bewerkbare noten op. Probeer een opname waarin de instrumenten duidelijk klinken.');
  }
  const midi = await fs.readFile(file);
  if (midi.toString('ascii', 0, 4) !== 'MThd') throw new Error('De audioherkenner leverde geen geldige noten op.');
  return new Uint8Array(midi);
}

async function runAudioTranscription({ home, bytes, signal, onStage = () => {}, spawnProcess = spawn }) {
  const seconds = audioDuration(bytes);
  signal.throwIfAborted();
  if (!(await audioEngineAvailable(home))) throw new Error('De lokale audioherkenner ontbreekt. Open een portable met audioherkenning.');
  const timeout = AbortSignal.timeout(Math.max(360_000, 120_000 + Math.ceil(seconds * 9000)));
  const active = AbortSignal.any([signal, timeout]);
  const directory = await fs.mkdtemp(path.join(tmpdir(), 'gc-audio-'));
  try {
    const input = path.join(directory, 'opname.wav');
    await fs.writeFile(input, bytes, { signal: active });
    active.throwIfAborted();
    onStage('De lokale audioherkenner wordt geladen…');
    await runCli({ home, input, directory, signal: active, onStage, spawnProcess });
    active.throwIfAborted();
    const result = await readEngineMidi(directory);
    active.throwIfAborted();
    return result;
  } catch (error) {
    if (timeout.aborted && !signal.aborted) throw new Error('De audioherkenning is verlopen. Kies een korter fragment.');
    throw error;
  } finally {
    await fs.rm(directory, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
  }
}

async function transcribeAudioFile({ name, home, bytes, settings }, job) {
  let outcome = 'failed';
  try {
    job.progress.update('prepare', 'De opname wordt lokaal voorbereid.');
    const notes = await runAudioTranscription({ home, bytes, signal: job.controller.signal,
      onStage: (detail) => job.progress.update('recognize', detail) });
    job.controller.signal.throwIfAborted();
    outcome = 'completed';
    return { name: `${path.parse(name).name}.mid`, bytes: notes, settings };
  } catch (error) {
    if (job.canceled) { outcome = 'canceled'; return { canceled: true }; }
    throw error;
  } finally {
    const messages = {
      completed: 'De herkende instrumentpartijen worden geopend.',
      canceled: 'Audiotranscriptie geannuleerd. Je huidige partij blijft behouden.',
      failed: 'Audiotranscriptie gestopt. Bekijk de melding voor de vervolgstap.',
    };
    job.progress.finish(outcome, messages[outcome]);
  }
}

module.exports = { audioDuration, audioEngineAvailable, runAudioTranscription, transcribeAudioFile };
