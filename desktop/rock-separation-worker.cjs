'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const { rate, waveHeaderBytes, inspectWave, monoWaveHeader, waveFrames } = require('./rock-wave.cjs');

const roles = ['bass', 'drums', 'other', 'vocals'];
const coreFrames = 24 * rate;
const contextFrames = 2 * rate;
const blendFrames = 480;

async function loadSeparator(runtimeHome) {
  const load = createRequire(path.join(runtimeHome, 'package.json'));
  const moduleUrl = pathToFileURL(load.resolve('@audio/neural-separate'));
  return (await import(moduleUrl.href)).default;
}

async function openLayer(directory, role, frames) {
  const file = await fs.open(path.join(directory, `${role}.wav`), 'wx');
  try {
    await file.writeFile(monoWaveHeader(frames));
    return { role, file, sumSquares: 0, tail: null };
  } catch (error) {
    await file.close();
    throw error;
  }
}

function layerSample(channels, frame) {
  return (channels[0][frame] + channels[1][frame]) * 0.5;
}

async function writeLayer(layer, channels, block) {
  const { offset, length, remaining, position } = block;
  if (!Array.isArray(channels) || channels.length !== 2 || channels.some((channel) =>
    !(channel instanceof Float32Array) || channel.length < offset + length + remaining)) {
    throw Error('Het scheidingsmodel leverde een onvolledig audiospoor op.');
  }
  const bytes = Buffer.allocUnsafe(length * 2);
  const oldTail = layer.tail;
  for (let frame = 0; frame < length; frame++) {
    let value = layerSample(channels, offset + frame);
    if (oldTail && frame < oldTail.length) {
      const ratio = (frame + 1) / oldTail.length;
      value = oldTail[frame] * (1 - ratio) + value * ratio;
    }
    if (!Number.isFinite(value)) throw Error('Het scheidingsmodel leverde ongeldige audio op.');
    const clipped = Math.min(1, Math.max(-1, value));
    const pcm = Math.round(clipped * (clipped < 0 ? 32768 : 32767));
    bytes.writeInt16LE(pcm, frame * 2);
    layer.sumSquares += clipped ** 2;
  }
  layer.tail = Float32Array.from({ length: remaining }, (_, frame) => layerSample(channels, offset + length + frame));
  const { bytesWritten } = await layer.file.write(bytes, 0, bytes.length, waveHeaderBytes + position * 2);
  if (bytesWritten !== bytes.length) throw Error('Het audiospoor kon niet volledig worden geschreven.');
}

async function separateBlocks({ source, wave, layers, separate, runtimeHome, progress }) {
  const weights = path.join(runtimeHome, 'weights');
  const totalChunks = Math.ceil(wave.frames / coreFrames);
  for (let position = 0, chunk = 1; position < wave.frames; position += coreFrames, chunk++) {
    const start = Math.max(0, position - contextFrames);
    const boundary = Math.min(position + coreFrames, wave.frames);
    const end = Math.min(boundary + contextFrames, wave.frames);
    const audio = await waveFrames(source, wave, start, end - start);
    progress({ chunk, totalChunks, detail: `Bas en drums scheiden · fragment ${chunk} van ${totalChunks}…` });
    const { stems } = await separate(audio, {
      sampleRate: rate, model: 'scnet', weights, device: 'node', step: 0.5, targets: roles,
      progress: ({ chunk: segment, totalChunks: segments }) => progress({ chunk, totalChunks, segment, segments,
        detail: `Bas en drums scheiden · fragment ${chunk} van ${totalChunks} · stap ${segment} van ${segments}…` }),
    });
    const block = { position, offset: position - start, length: boundary - position, remaining: Math.min(blendFrames, end - boundary) };
    for (const layer of layers) await writeLayer(layer, stems[layer.role], block);
  }
}

async function separateRockWorker({ wavPath, directory, runtimeHome, progress = () => {} }, load = loadSeparator) {
  const source = await fs.open(wavPath, 'r');
  const layers = [];
  try {
    const wave = await inspectWave(source);
    const separate = await load(runtimeHome);
    for (const role of roles) layers.push(await openLayer(directory, role, wave.frames));
    await separateBlocks({ source, wave, layers, separate, runtimeHome, progress });
    return { layers: layers.map(({ role, sumSquares }) => ({ role, energy: sumSquares / wave.frames })) };
  } finally {
    await Promise.allSettled([source, ...layers.map(({ file }) => file)].map((file) => file.close()));
  }
}

if (process.parentPort) {
  const { parentPort } = process;
  parentPort.once('message', async ({ data }) => {
    try {
      const result = await separateRockWorker({ ...data, progress: (value) => parentPort.postMessage({ progress: value }) });
      parentPort.postMessage({ result });
    } catch {
      parentPort.postMessage({ failed: true });
    }
  });
}

module.exports = { roles, separateRockWorker };
