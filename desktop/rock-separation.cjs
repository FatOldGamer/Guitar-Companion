'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { roles } = require('./rock-separation-worker.cjs');

const modelFile = 'weights/scnet/scnet.int8.onnx';
const modelRuntime = 'node_modules/onnxruntime-node/bin/napi-v6/win32/x64/onnxruntime_binding.node';
const separationError = 'De audio kon niet in afzonderlijke rocklagen worden gesplitst. Probeer een korter fragment.';

async function rockEngineAvailable(runtimeHome) {
  try {
    const files = await Promise.all([modelFile, modelRuntime].map((name) => fs.stat(path.join(runtimeHome, name))));
    return files.every((file) => file.isFile() && file.size > 0);
  } catch {
    return false;
  }
}

function validResult(value) {
  const { layers } = value ?? {};
  return Array.isArray(layers) && layers.length === roles.length && layers.every((layer, index) =>
    layer?.role === roles[index] && Number.isFinite(layer.energy) && layer.energy >= 0 && layer.energy <= 1);
}

function runUtility({ wavPath, directory, runtimeHome, signal, onProgress }, fork) {
  const child = fork(path.join(__dirname, 'rock-separation-worker.cjs'), [], {
    cwd: directory, stdio: 'pipe', serviceName: 'Rockpartijen scheiden',
    env: { ...process.env, ORT_DISABLE_TELEMETRY: '1' },
  });
  child.stdout?.resume();
  child.stderr?.resume();
  return new Promise((resolve, reject) => {
    let result;
    const stop = () => child.kill();
    child.on('error', () => stop());
    signal.addEventListener('abort', stop, { once: true });
    child.once('spawn', () => {
      if (signal.aborted) stop();
      else child.postMessage({ wavPath, directory, runtimeHome });
    });
    child.on('message', (message) => {
      if (signal.aborted) return;
      if (message?.progress) onProgress(message.progress);
      if (validResult(message?.result)) result = message.result;
      if (result || message?.failed) stop();
    });
    child.once('exit', () => {
      signal.removeEventListener('abort', stop);
      if (signal.aborted) reject(signal.reason);
      else if (result) resolve(result);
      else reject(Error(separationError));
    });
    if (signal.aborted) stop();
  });
}

async function separateRock({ wavPath, directory, signal, onProgress = () => {}, runtimeHome }, fork) {
  signal.throwIfAborted();
  if (!(await rockEngineAvailable(runtimeHome))) throw Error('De lokale rockscheider ontbreekt. Open een portable met rockherkenning.');
  const layerDir = await fs.mkdtemp(path.join(directory, 'rock-'));
  const result = await runUtility({ wavPath, directory: layerDir, runtimeHome, signal, onProgress }, fork ?? require('electron').utilityProcess.fork);
  signal.throwIfAborted();
  return { layers: result.layers.map(({ role, energy }) => ({ role, energy, wavPath: path.join(layerDir, `${role}.wav`) })) };
}

module.exports = { separateRock };
