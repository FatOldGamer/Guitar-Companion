'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const { availableParallelism, tmpdir } = require('node:os');
const path = require('node:path');
const { inspectAudioPcm, hasAudibleStereo, monoPerspective } = require('./audio-wave.cjs');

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
  return inspectAudioPcm(bytes).seconds;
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

async function detectVariant({ role, input, directory, signal, ...engine }) {
  const output = path.join(directory, role);
  await fs.mkdir(output);
  await runCli({ ...engine, input, directory: output, signal });
  signal.throwIfAborted();
  return { role, bytes: await readEngineMidi(output) };
}

async function orchestraVariants(bytes, wave, options) {
  if (!hasAudibleStereo(bytes, wave)) return [];
  const variants = [];
  for (const [role, label] of [['left', 'Links'], ['right', 'Rechts']]) {
    options.signal.throwIfAborted();
    options.onStage(`${label} in het orkest afzonderlijk beluisteren…`);
    const input = path.join(options.directory, `${role}.wav`);
    const perspective = await monoPerspective(bytes, wave, role, options.signal);
    await fs.writeFile(input, perspective, { signal: options.signal });
    try { variants.push(await detectVariant({ ...options, role, input, onStage: () => {} })); }
    catch { options.signal.throwIfAborted(); }
    finally { await fs.rm(input, { force: true }); }
  }
  return variants;
}

const rockHome = (home) => path.basename(home) === 'runtime'
  ? path.resolve(home, '../../audio-rock/runtime')
  : path.join(path.dirname(home), 'audio-rock');

async function rockVariants(input, options) {
  try {
    const { separateRock } = require('./rock-separation.cjs');
    const result = await separateRock({ wavPath: input, directory: options.directory, signal: options.signal,
      runtimeHome: rockHome(options.home), onProgress: (progress) => {
        const detail = typeof progress === 'string' ? progress : progress?.detail;
        if (typeof detail === 'string') options.onStage(detail);
      } });
    const variants = [];
    for (const [role, label] of [['drums', 'Drumlaag'], ['bass', 'Baslaag'], ['other', 'Gitaar en overige instrumenten']]) {
      const layer = result.layers.find((item) => item.role === role);
      if (!layer) continue;
      options.onStage(`${label} naar noten omzetten…`);
      try { variants.push(await detectVariant({ ...options, role, input: layer.wavPath, onStage: () => {} })); }
      catch { options.signal.throwIfAborted(); }
    }
    return { variants };
  } catch {
    options.signal.throwIfAborted();
    return { variants: [] };
  }
}

async function runAudioAnalysis({ home, bytes, signal, onStage = () => {}, spawnProcess = spawn, profile, firstDownbeatSeconds }) {
  const wave = inspectAudioPcm(bytes);
  signal.throwIfAborted();
  if (firstDownbeatSeconds >= wave.seconds) throw new Error('De eerste volle maat moet binnen de opname beginnen.');
  if (!(await audioEngineAvailable(home))) throw new Error('De lokale audioherkenner ontbreekt. Open een portable met audioherkenning.');
  const timeout = AbortSignal.timeout(Math.max(360_000, 120_000 + Math.ceil(wave.seconds * 9000)));
  const active = AbortSignal.any([signal, timeout]);
  const directory = await fs.mkdtemp(path.join(tmpdir(), 'gc-audio-'));
  try {
    const input = path.join(directory, 'opname.wav');
    await fs.writeFile(input, bytes, { signal: active });
    active.throwIfAborted();
    onStage('De lokale audioherkenner wordt geladen…');
    const engine = { home, directory, signal: active, onStage, spawnProcess };
    await runCli({ ...engine, input });
    active.throwIfAborted();
    const primary = await readEngineMidi(directory);
    const variations = profile === 'orchestra' ? { variants: await orchestraVariants(bytes, wave, engine) }
      : profile === 'rock' ? await rockVariants(input, engine) : { variants: [] };
    active.throwIfAborted();
    return { bytes: primary, variants: variations.variants.map(({ role, bytes }) => ({ role, bytes })),
      ...(profile === 'orchestra' ? { spatial: variations.variants.length === 2 } : {}) };
  } catch (error) {
    if (timeout.aborted && !signal.aborted) throw new Error('De audioherkenning is verlopen. Kies een korter fragment.');
    throw error;
  } finally {
    await fs.rm(directory, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
  }
}

async function runAudioTranscription(options) {
  return (await runAudioAnalysis(options)).bytes;
}

async function transcribeAudioFile({ name, home, bytes, settings }, job) {
  let outcome = 'failed';
  try {
    job.progress.update('prepare', 'De opname wordt lokaal voorbereid.');
    const analysis = await runAudioAnalysis({ home, bytes, ...settings, signal: job.controller.signal,
      onStage: (detail) => job.progress.update('recognize', detail) });
    job.controller.signal.throwIfAborted();
    outcome = 'completed';
    return { name: `${path.parse(name).name}.mid`, ...analysis, settings };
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
