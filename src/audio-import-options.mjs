export const AUDIO_EXTENSIONS = Object.freeze(['wav', 'mp3', 'flac', 'm4a', 'aac', 'ogg', 'opus']);
export const AUDIO_SAMPLE_RATE = 48_000;
export const MAX_AUDIO_SECONDS = 12 * 60;
export const MAX_AUDIO_BYTES = 160 * 1024 * 1024;
export const MAX_AUDIO_PCM_BYTES = 44 + 2 * AUDIO_SAMPLE_RATE * MAX_AUDIO_SECONDS;
export const AUDIO_DENOMINATORS = Object.freeze([2, 4, 8, 16]);

export function isAudioSource(name) {
  return typeof name === 'string' && AUDIO_EXTENSIONS.includes(name.match(/\.([a-z0-9]+)$/iu)?.[1]?.toLowerCase());
}

/** @param {{tempo?:unknown,numerator?:unknown,denominator?:unknown}} options */
export function audioImportSettings({ tempo, numerator = 4, denominator = 4 } = {}) {
  if (tempo !== undefined && (typeof tempo !== 'number' || !Number.isFinite(tempo) || tempo < 20 || tempo > 300)) {
    throw new Error('Kies een kwartnoottempo tussen 20 en 300 BPM.');
  }
  if (typeof numerator !== 'number' || !Number.isInteger(numerator) || numerator < 1 || numerator > 32 ||
      typeof denominator !== 'number' || !AUDIO_DENOMINATORS.includes(denominator)) {
    throw new Error('Kies een maatsoort met 1 tot 32 tellen en een noemer van 2, 4, 8 of 16.');
  }
  return { ...(tempo === undefined ? {} : { tempo }), numerator, denominator };
}
