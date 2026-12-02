import { genrePitchText } from './project-genre.mjs';
import { parseSpelledPitch } from './harmony-theory.mjs';

const majors = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
const minors = ['Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'A#'];
const signatureForPitch = (keys) => Object.fromEntries(keys.map((name, index) => [parseSpelledPitch(name).pitchClass, index - 7]));
const majorFifths = signatureForPitch(majors);
const minorFifths = signatureForPitch(minors);

function keyAndMode(key, mode) {
  const quality = mode === 'minor' ? 'minor' : 'major';
  if (typeof key !== 'string' || !key) return { key: '', mode: quality };
  if (key.endsWith('m')) return { key: key.slice(0, -1), mode: 'minor' };
  return { key, mode: quality };
}

function partKey(score, part) {
  if (score.openingKeyUnknown) return keyAndMode('', part?.mode ?? score.mode);
  return keyAndMode(part?.key ?? score.key, part?.mode ?? score.mode);
}

export function openingTonality(score, part = score.parts?.[0]) {
  const authored = partKey(score, part);
  const first = (part?.measures ?? score.measures)?.[0];
  return keyAndMode(first?.key ?? authored.key, first?.mode ?? authored.mode);
}

export function measureTonalities(score, part = score.parts?.[0]) {
  const grid = part?.measures ?? score.measures ?? [];
  let state = partKey(score, part);
  return grid.map((bar) => {
    state = keyAndMode(bar.key ?? state.key, bar.mode ?? state.mode);
    return state;
  });
}

export function tonalityLabel(tonality, genre) {
  if (!tonality.key) return '—';
  return genrePitchText(`${tonality.key} ${tonality.mode === 'minor' ? 'klein' : 'groot'}`, genre);
}

/** Use the explicit spelling where the staff supports it and its enharmonic signature elsewhere. */
export function keySignatureFifths(key, mode) {
  const normal = keyAndMode(key, mode);
  if (!normal.key) return 0;
  const name = normal.key.replaceAll('♭', 'b').replaceAll('♯', '#');
  const minor = normal.mode === 'minor';
  const index = (minor ? minors : majors).indexOf(name);
  if (index >= 0) return index - 7;
  if (!/^[A-G](?:[#b]{0,2}|x)$/.test(name)) return undefined;
  return (minor ? minorFifths : majorFifths)[parseSpelledPitch(name).pitchClass];
}
