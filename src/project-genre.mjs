import { parseSpelledPitch, pitchClassName } from './harmony-theory.mjs';

export const projectGenres = Object.freeze(['standaard', 'akoestisch', 'klassiek', 'blues', 'jazz', 'rock']);

const harmonyGenres = { standaard: 'any', akoestisch: 'acoustic', klassiek: 'classical' };
const namedFlats = { As: 'Ab', Bes: 'Bb', Ces: 'Cb', Des: 'Db', Es: 'Eb', Fes: 'Fb', Ges: 'Gb' };
const noteWithAccidental =
  /(?<![\p{L}\p{N}])([A-G](?:[b♭]{1,2}|[#♯]{1,2}|[♮𝄫𝄪x]))(?:(-?\d+)|([b♭#♯]\d+))?(?=$|[^\p{L}]|m|dim|aug|sus|add|alt|no)/gu;

function sharpPitch(name, octave = '') {
  const parsed = parseSpelledPitch(name + octave);
  const pitch = pitchClassName(parsed.pitchClass, { preferFlats: false });
  return parsed.midi === undefined ? pitch : pitch + (Math.floor(parsed.midi / 12) - 1);
}

export function projectGenre(score) {
  return projectGenres.includes(score?.projectGenre) ? score.projectGenre : 'standaard';
}

export function harmonyProjectGenre(score) {
  const genre = projectGenre(score);
  return harmonyGenres[genre] ?? genre;
}

/** Pitch spelling is a display rule. Never change a stored symbol or its intervals. */
export function genrePitchText(value, genre, { octave = false, syntax = false } = {}) {
  const text = String(value ?? '');
  if (genre !== 'rock') return text;
  const tones = text
    .replace(noteWithAccidental, (_, note, number, alteration) => alteration ? `${sharpPitch(note)}(${alteration})`
      : octave ? sharpPitch(note, number) : sharpPitch(note) + (number ?? ''))
    .replace(/(?<![\p{L}\p{N}])(?:As|Bes|Ces|Des|Es|Fes|Ges)(?!\p{L})/gu,
      (name) => sharpPitch(namedFlats[name]));
  if (syntax) return tones.replaceAll('♭', 'b').replaceAll('𝄫', 'bb');
  return tones
    .replace(/(?:bb|♭♭|𝄫|b|♭)(?=\d|[IViv]+\b)/gu, (mark, offset, source) =>
      `${offset && /[\p{L}\p{N}]/u.test(source[offset - 1]) ? ' ' : ''}${['b', '♭'].includes(mark) ? '' : 'dubbel '}verlaagde `)
    .replaceAll('𝄫', ' dubbel mol ')
    .replaceAll('♭', ' mol ');
}

export function genreKeyChoices(keys, genre) {
  if (genre !== 'rock') return keys;
  return Array.from({ length: 12 }, (_, pitch) => pitchClassName(pitch, { preferFlats: false }));
}

export function sharpWrittenScore(score, genre) {
  if (genre !== 'rock' || !score?.parts) return score;
  return {
    ...score,
    parts: score.parts.map((part) => ({
      ...part,
      notes: part.notes.map((note) => {
        if (!(note.spelling?.alter < 0)) return note;
        const { spelling, accidental, ...display } = note;
        return display;
      }),
    })),
  };
}
