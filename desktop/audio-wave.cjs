'use strict';

const { setImmediate: yieldWork } = require('node:timers/promises');
const { AUDIO_SAMPLE_RATE, MAX_AUDIO_PCM_BYTES, MAX_AUDIO_SECONDS } = require('../src/audio-import-options.mjs');

function inspectAudioPcm(bytes) {
  const error = `De audio kon niet als lokale WAV worden voorbereid. Open een opname van maximaal ${MAX_AUDIO_SECONDS / 60} minuten.`;
  if (!Buffer.isBuffer(bytes) || bytes.length <= 44 || bytes.length > MAX_AUDIO_PCM_BYTES) throw new Error(error);
  const channels = bytes.readUInt16LE(22);
  const block = channels * 2;
  const frames = (bytes.length - 44) / block;
  if (![1, 2].includes(channels) || !Number.isInteger(frames) || frames > AUDIO_SAMPLE_RATE * MAX_AUDIO_SECONDS ||
      bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 16) !== 'WAVEfmt ' ||
      bytes.toString('ascii', 36, 40) !== 'data' || bytes.readUInt32LE(4) !== bytes.length - 8 ||
      bytes.readUInt32LE(16) !== 16 || bytes.readUInt16LE(20) !== 1 ||
      bytes.readUInt32LE(24) !== AUDIO_SAMPLE_RATE || bytes.readUInt32LE(28) !== AUDIO_SAMPLE_RATE * block ||
      bytes.readUInt16LE(32) !== block || bytes.readUInt16LE(34) !== 16 || bytes.readUInt32LE(40) !== bytes.length - 44) {
    throw new Error(error);
  }
  return { channels, frames, seconds: frames / AUDIO_SAMPLE_RATE };
}

function hasAudibleStereo(bytes, { channels, frames }) {
  if (channels !== 2) return false;
  let difference = 0, total = 0;
  for (let frame = 0; frame < frames; frame += 47) {
    const position = 44 + frame * 4;
    const left = bytes.readInt16LE(position), right = bytes.readInt16LE(position + 2);
    difference += (left - right) ** 2;
    total += left * left + right * right;
  }
  return total > 0 && difference / total >= 0.0025;
}

async function monoPerspective(bytes, { channels, frames }, side, signal) {
  if (channels !== 2) return bytes;
  const result = Buffer.allocUnsafe(44 + frames * 2);
  bytes.copy(result, 0, 0, 44);
  result.writeUInt32LE(result.length - 8, 4);
  result.writeUInt16LE(1, 22);
  result.writeUInt32LE(AUDIO_SAMPLE_RATE * 2, 28);
  result.writeUInt16LE(2, 32);
  result.writeUInt32LE(result.length - 44, 40);
  const lane = side === 'right' ? 2 : 0;
  for (let frame = 0; frame < frames; frame++) {
    if (frame % 1_048_576 === 0) {
      await yieldWork();
      signal.throwIfAborted();
    }
    const index = 44 + frame * 4;
    const direct = bytes.readInt16LE(index + lane), opposite = bytes.readInt16LE(index + 2 - lane);
    const sample = Math.round((direct - 0.32 * opposite) / 1.32);
    result.writeInt16LE(sample, 44 + frame * 2);
  }
  return result;
}

module.exports = { inspectAudioPcm, hasAudibleStereo, monoPerspective };
