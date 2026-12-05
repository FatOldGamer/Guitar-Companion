'use strict';

const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { inspectAudioPcm, hasAudibleStereo, monoPerspective } = require('./audio-wave.cjs');
const { audioEngineAvailable, runDettatoSession } = require('./dettato-session.cjs');

function audioDuration(bytes) {
  return inspectAudioPcm(bytes).seconds;
}

async function orchestraVariants(bytes, wave, options) {
  if (!hasAudibleStereo(bytes, wave)) return [];
  const variants = [];
  for (const [role, label] of [['left', 'Links'], ['right', 'Rechts']]) {
    options.signal.throwIfAborted();
    const input = path.join(options.directory, `${role}.wav`);
    try {
      const perspective = await monoPerspective(bytes, wave, role, options.signal);
      await fs.writeFile(input, perspective, { signal: options.signal });
      variants.push({ id: role, audio: input, completed: `${label} in het orkest afzonderlijk beluisterd.` });
    }
    catch { options.signal.throwIfAborted(); }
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
      variants.push({ id: role, audio: layer.wavPath, completed: `${label} naar noten omgezet.` });
    }
    return variants;
  } catch {
    options.signal.throwIfAborted();
    return [];
  }
}

async function runAudioAnalysis({ home, bytes, signal, onStage = () => {}, spawnProcess, profile, firstDownbeatSeconds }) {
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
    const engine = { home, directory, signal: active, onStage, spawnProcess, durationSeconds: wave.seconds };
    const sources = profile === 'orchestra' ? await orchestraVariants(bytes, wave, engine)
      : profile === 'rock' ? await rockVariants(input, engine) : [];
    active.throwIfAborted();
    onStage('De lokale audioherkenner wordt geladen…');
    const results = await runDettatoSession(engine, [{ id: 'mix', audio: input }, ...sources]);
    active.throwIfAborted();
    const variants = sources.flatMap(({ id }) => results.has(id) ? [{ role: id, ...results.get(id) }] : []);
    return { ...results.get('mix'), variants, durationSeconds: wave.seconds,
      ...(profile === 'orchestra' ? { spatial: variants.length === 2 } : {}) };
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
