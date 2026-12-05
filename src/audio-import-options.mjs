export const AUDIO_EXTENSIONS = Object.freeze(['wav', 'mp3', 'flac', 'm4a', 'aac', 'ogg', 'opus']);
export const AUDIO_SAMPLE_RATE = 48_000;
export const MAX_AUDIO_SECONDS = 20 * 60;
export const MAX_AUDIO_BYTES = 160 * 1024 * 1024;
export const MAX_AUDIO_PCM_BYTES = 44 + 4 * AUDIO_SAMPLE_RATE * MAX_AUDIO_SECONDS;
export const AUDIO_DENOMINATORS = Object.freeze([2, 4, 8, 16]);
export const AUDIO_PROFILES = Object.freeze(['mix', 'rock', 'orchestra', 'solo-violin']);

export function isAudioSource(name) {
  return typeof name === 'string' && AUDIO_EXTENSIONS.includes(name.match(/\.([a-z0-9]+)$/iu)?.[1]?.toLowerCase());
}

/** @param {{tempo?:unknown,numerator?:unknown,denominator?:unknown,profile?:unknown,inferMeter?:unknown,firstDownbeatSeconds?:unknown}} options */
export function audioImportSettings({ tempo, numerator = 4, denominator = 4, profile, inferMeter, firstDownbeatSeconds } = {}) {
  if (tempo !== undefined && (typeof tempo !== 'number' || !Number.isFinite(tempo) || tempo < 20 || tempo > 300)) {
    throw new Error('Kies een kwartnoottempo tussen 20 en 300 BPM.');
  }
  if (typeof numerator !== 'number' || !Number.isInteger(numerator) || numerator < 1 || numerator > 32 ||
      typeof denominator !== 'number' || !AUDIO_DENOMINATORS.includes(denominator)) {
    throw new Error('Kies een maatsoort met 1 tot 32 tellen en een noemer van 2, 4, 8 of 16.');
  }
  return { ...(tempo === undefined ? {} : { tempo }), numerator, denominator,
    ...audioProfileSettings(profile, inferMeter, firstDownbeatSeconds),
  };
}

/** @param {unknown} profile @param {unknown} inferMeter @param {unknown} firstDownbeatSeconds */
function audioProfileSettings(profile, inferMeter, firstDownbeatSeconds) {
  if (profile !== undefined && !AUDIO_PROFILES.includes(profile)) throw new Error('Kies een soort opname.');
  if (inferMeter !== undefined && typeof inferMeter !== 'boolean') throw new Error('Kies of de maatsoort moet worden geschat.');
  if (firstDownbeatSeconds !== undefined && (profile !== 'solo-violin' || typeof firstDownbeatSeconds !== 'number' ||
      !Number.isFinite(firstDownbeatSeconds) || firstDownbeatSeconds < 0 || firstDownbeatSeconds >= MAX_AUDIO_SECONDS)) {
    throw new Error('Kies het begin van de eerste volle maat in seconden vanaf het begin van de opname.');
  }
  return { ...(profile === undefined || profile === 'mix' ? {} : { profile }),
    ...(inferMeter !== undefined && profile === 'rock' ? { inferMeter } : {}),
    ...(firstDownbeatSeconds === undefined ? {} : { firstDownbeatSeconds }),
  };
}
