'use strict';

const { AUDIO_SAMPLE_RATE: rate, MAX_AUDIO_SECONDS } = require('../src/audio-import-options.mjs');
const waveHeaderBytes = 44;
const maxFrames = rate * MAX_AUDIO_SECONDS;
const waveError = 'De opname kon niet als lokale PCM-audio worden voorbereid.';

async function readExact(file, length, position) {
  const buffer = Buffer.allocUnsafe(length);
  let total = 0;
  while (total < length) {
    const { bytesRead } = await file.read(buffer, total, length - total, position + total);
    if (!bytesRead) throw Error(waveError);
    total += bytesRead;
  }
  return buffer;
}

async function inspectWave(file) {
  const { size } = await file.stat();
  const header = await readExact(file, 12, 0);
  if (header.toString('ascii', 0, 4) !== 'RIFF' || header.toString('ascii', 8) !== 'WAVE' || header.readUInt32LE(4) !== size - 8) {
    throw Error(waveError);
  }
  let layout;
  for (let cursor = 12; cursor + 8 <= size;) {
    const chunk = await readExact(file, 8, cursor);
    const name = chunk.toString('ascii', 0, 4);
    const count = chunk.readUInt32LE(4);
    const offset = cursor + 8;
    if (offset + count > size) throw Error(waveError);
    if (name === 'fmt ' && count >= 16) layout = await readExact(file, 16, offset);
    if (name === 'data') return waveDescription(layout, count, offset);
    cursor = offset + count + (count % 2);
  }
  throw Error(waveError);
}

function waveDescription(layout, count, offset) {
  const channels = layout?.readUInt16LE(2);
  if (!layout || layout.readUInt16LE(0) !== 1 || (channels !== 1 && channels !== 2) || layout.readUInt32LE(4) !== rate ||
      layout.readUInt16LE(12) !== channels * 2 || layout.readUInt16LE(14) !== 16 || count % (channels * 2)) {
    throw Error(waveError);
  }
  const frames = count / (channels * 2);
  if (frames < 1 || frames > maxFrames) throw Error(`Kies voor herkenning maximaal ${MAX_AUDIO_SECONDS / 60} minuten uit de opname.`);
  return { channels, frames, offset };
}

async function waveFrames(file, wave, start, count) {
  const { channels, offset } = wave;
  const bytes = await readExact(file, count * channels * 2, offset + start * channels * 2);
  const left = new Float32Array(count), right = new Float32Array(count);
  for (let frame = 0; frame < count; frame++) {
    left[frame] = bytes.readInt16LE(frame * channels * 2) / 32768;
    right[frame] = channels === 2 ? bytes.readInt16LE(frame * 4 + 2) / 32768 : left[frame];
  }
  return [left, right];
}

function monoWaveHeader(frames) {
  const header = Buffer.alloc(waveHeaderBytes);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + frames * 2, 4);
  header.write('WAVEfmt ', 8, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(frames * 2, 40);
  return header;
}

module.exports = { rate, waveHeaderBytes, inspectWave, monoWaveHeader, readExact, waveFrames };
