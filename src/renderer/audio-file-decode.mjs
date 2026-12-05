import { AUDIO_SAMPLE_RATE, MAX_AUDIO_BYTES, MAX_AUDIO_SECONDS } from '../audio-import-options.mjs';

const MAX_FRAMES = AUDIO_SAMPLE_RATE * MAX_AUDIO_SECONDS;
const CHUNK_FRAMES = 1 << 20;

function printableTag(view, offset) {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3),
  );
}

function declaredWaveSeconds(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.byteLength < 12 || printableTag(view, 0) !== 'RIFF' || printableTag(view, 8) !== 'WAVE') return;
  let bytesPerSecond;
  for (let offset = 12; offset + 8 <= view.byteLength; ) {
    const tag = printableTag(view, offset);
    const size = view.getUint32(offset + 4, true);
    const dataStart = offset + 8;
    if (dataStart + size > view.byteLength) return;
    if (tag === 'fmt ' && size >= 16) bytesPerSecond = view.getUint32(dataStart + 8, true);
    if (tag === 'data' && bytesPerSecond) return size / bytesPerSecond;
    offset = dataStart + size + (size % 2);
  }
}

function checkDuration(seconds) {
  if (seconds > MAX_AUDIO_SECONDS) {
    throw new Error(
      `Kies een opname van maximaal ${MAX_AUDIO_SECONDS / 60} minuten of knip het gewenste fragment uit.`,
    );
  }
}

function audioMetadataSeconds(bytes, signal) {
  const audio = document.createElement('audio');
  const url = URL.createObjectURL(new Blob([bytes]));
  audio.preload = 'metadata';
  return new Promise((resolve, reject) => {
    const release = () => {
      globalThis.clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      audio.removeEventListener('loadedmetadata', loaded);
      audio.removeEventListener('error', unavailable);
      audio.removeAttribute('src');
      audio.load();
      URL.revokeObjectURL(url);
    };
    const abort = () => {
      release();
      reject(signal.reason);
    };
    const loaded = () => {
      const duration = audio.duration;
      release();
      resolve(Number.isFinite(duration) ? duration : undefined);
    };
    const unavailable = () => {
      release();
      resolve(undefined);
    };
    const timer = setTimeout(unavailable, 3500);
    audio.addEventListener('loadedmetadata', loaded);
    audio.addEventListener('error', unavailable);
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
    else audio.src = url;
  });
}

async function decodeAudio(bytes, signal) {
  const decoder = new globalThis.OfflineAudioContext(1, 1, AUDIO_SAMPLE_RATE);
  const audio = decoder.decodeAudioData(new Uint8Array(bytes).buffer);
  if (!signal) return audio;
  let abort;
  const canceled = new Promise((_, reject) => {
    abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
  });
  try {
    return await Promise.race([audio, canceled]);
  } finally {
    signal.removeEventListener('abort', abort);
  }
}

export async function encodeRecognitionWave(sound, signal, preserveStereo = false) {
  signal?.throwIfAborted();
  const frames = sound.length;
  if (!frames || sound.sampleRate !== AUDIO_SAMPLE_RATE || !sound.numberOfChannels) {
    throw new Error('Deze opname heeft geen bruikbare audio.');
  }
  checkDuration(frames / AUDIO_SAMPLE_RATE);
  const channelCount = preserveStereo && sound.numberOfChannels === 2 ? 2 : 1;
  const block = channelCount * 2;
  const pcm = new Uint8Array(44 + frames * block);
  const head = new DataView(pcm.buffer);
  const tag = (offset, value) => {
    for (let index = 0; index < value.length; index++) pcm[offset + index] = value.charCodeAt(index);
  };
  tag(0, 'RIFF');
  head.setUint32(4, pcm.length - 8, true);
  tag(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, channelCount, true);
  head.setUint32(24, AUDIO_SAMPLE_RATE, true);
  head.setUint32(28, AUDIO_SAMPLE_RATE * block, true);
  head.setUint16(32, block, true);
  head.setUint16(34, 16, true);
  tag(36, 'data');
  head.setUint32(40, frames * block, true);

  const channels = Array.from({ length: sound.numberOfChannels }, (_, index) => sound.getChannelData(index));
  for (let start = 0; start < frames; start += CHUNK_FRAMES) {
    if (start) await new Promise((resume) => setTimeout(resume, 0));
    signal?.throwIfAborted();
    const end = Math.min(start + CHUNK_FRAMES, frames);
    for (let frame = start; frame < end; frame++) {
      const position = 44 + frame * block;
      if (channelCount === 2) {
        head.setInt16(position, pcmSample(channels[0][frame]), true);
        head.setInt16(position + 2, pcmSample(channels[1][frame]), true);
      } else {
        let total = 0;
        for (const channel of channels) total += channel[frame];
        head.setInt16(position, pcmSample(total / channels.length), true);
      }
    }
  }
  return pcm;
}

function pcmSample(value) {
  const sample = Math.max(-1, Math.min(1, value));
  return Math.round(sample * (sample < 0 ? 32768 : 32767));
}

export async function decodeRecognitionAudio(bytes, { signal, onStatus, preserveStereo = false } = {}) {
  signal?.throwIfAborted();
  if (!(bytes instanceof Uint8Array) || !bytes.byteLength || bytes.byteLength > MAX_AUDIO_BYTES) {
    throw new Error(`Kies een geldige opname van maximaal ${MAX_AUDIO_BYTES / 1024 / 1024} MB.`);
  }
  onStatus?.('Opname openen…');
  checkDuration(declaredWaveSeconds(bytes) ?? (await audioMetadataSeconds(bytes, signal)));
  signal?.throwIfAborted();
  let sound;
  try {
    sound = await decodeAudio(bytes, signal);
  } catch {
    signal?.throwIfAborted();
    throw new Error('Deze opname kon niet worden afgespeeld. Probeer een WAV-, MP3- of FLAC-bestand.');
  }
  signal?.throwIfAborted();
  if (sound.length > MAX_FRAMES) checkDuration(sound.length / AUDIO_SAMPLE_RATE);
  onStatus?.('Opname klaarzetten voor herkenning…');
  return await encodeRecognitionWave(sound, signal, preserveStereo);
}
