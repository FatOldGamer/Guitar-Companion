import { asciiPitchText, genrePitchText } from './project-genre.mjs';
import { mod12, parseSpelledPitch, pitchClassName, scaleFamily } from './harmony-theory.mjs';

const majors = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
const minors = ['Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'A#'];
export const compositionKeys = Object.freeze(['Cb', 'C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']);
const signatureForPitch = (keys) => Object.fromEntries(keys.map((name, index) => [parseSpelledPitch(name).pitchClass, index - 7]));
const majorFifths = signatureForPitch(majors);
const minorFifths = signatureForPitch(minors);
const extendedRockKeys = ['G#', 'D#', 'A#'];
const rockScales = new Map(extendedRockKeys.map((key) => [key, scaleFamily(key).notes]));
const rockAlterations = new Map([...rockScales].map(([key, notes]) => [
  key,
  Object.fromEntries(notes.map((tone) => [tone.letter, tone.pitchAlter])),
]));
export const rockAccidentalsExplanation = 'Kruisen staan bij de noten.';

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

export function keyForGenre(value, genre) {
  const parsed = /^([A-G](?:[#b]{0,2}|x))(m?)$/.exec(asciiPitchText(value));
  if (!parsed) return value;
  const [, tonic, mode] = parsed;
  if (genre !== 'rock' && compositionKeys.includes(tonic)) return tonic + mode;
  const pitch = parseSpelledPitch(tonic).pitchClass;
  return pitchClassName(pitch, { preferFlats: genre !== 'rock' }) + mode;
}

/** VexFlow supports at most seven sharps in a conventional key signature. */
export function rockExplicitKey(tonality, genre) {
  if (genre !== 'rock') return '';
  const { key, mode } = keyAndMode(tonality.key, tonality.mode);
  if (mode === 'minor' || !/^[A-G](?:[#b♯♭]{0,2}|x)$/.test(key)) return '';
  const pitch = parseSpelledPitch(key).pitchClass;
  return extendedRockKeys.find((name) => rockScales.get(name)[0].pitchClass === pitch) ?? '';
}

export function rockKeyScale(key) {
  return rockScales.get(key);
}

export function rockKeyAlterations(key) {
  return rockAlterations.get(key);
}

export function rockWrittenPitch(midi, key) {
  const tone = rockKeyScale(key)?.find((candidate) => candidate.pitchClass === mod12(midi));
  if (!tone) return undefined;
  return { step: tone.letter, alter: tone.pitchAlter, octave: tone.octave + (midi - tone.midi) / 12 };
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
