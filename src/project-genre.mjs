import { parseSpelledPitch, pitchClassName } from './harmony-theory.mjs';

export const projectGenres = Object.freeze(['standaard', 'akoestisch', 'klassiek', 'blues', 'jazz', 'rock']);

const harmonyGenres = { standaard: 'any', akoestisch: 'acoustic', klassiek: 'classical' };
const namedFlats = { As: 'Ab', Bes: 'Bb', Ces: 'Cb', Des: 'Db', Es: 'Eb', Fes: 'Fb', Ges: 'Gb' };
const noteWithAccidental =
  /(?<![\p{L}\p{N}])([A-G](?:[b♭]{1,2}|[#♯]{1,2}|[♮𝄫𝄪x]))(?:(-?\d+)|([b♭#♯]\d+))?(?=$|[^\p{L}]|m|M|Δ|ø|dim|aug|sus|add|alt|no)/gu;
const flatDegree = /(?<!\p{L})(?:bb|♭♭|𝄫|b|♭)(?=\d|[IViv]+\b)/gu;
const sharpDegree = /(?:[#♯]{1,2}|𝄪)(?=[IViv]+\b)|(?<=[(\d])[#♯]{1,2}(?=\d)/gu;
const spelledWord = /\b(Trompet\s+in\s+Bes)\b|(?<![\p{L}\p{N}])(As|Bes|Ces|Des|Es|Fes|Ges)(?!\p{L})/giu;
const filename = /(?:^|[\s(])[\w.\p{L}\p{N}♯♭𝄫𝄪#+-]+\.(?:guitarist|musicxml|mxl|mid|midi|gp[345678x]?|pdf|txt|cho|chordpro|png|jpe?g|tiff?|wav|mp3|json|xml|zip)\b/giu;

export const asciiPitchText = value => String(value ?? '').replaceAll('♯','#').replaceAll('♭','b').replaceAll('𝄫','bb').replaceAll('𝄪','##');
const engravedAccidentals = value => value.replaceAll('#','♯').replaceAll('b','♭');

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
export function genrePitchText(value, genre, { octave = false, syntax = false, preserveSharps = false } = {}) {
  const text = String(value ?? '');
  const rock = genre === 'rock';
  if (syntax && !rock) return asciiPitchText(text);
  const formatTones = fragment => fragment.replace(noteWithAccidental, (_, note, number, alteration) => {
    const normalize = rock && !(preserveSharps && /[#♯𝄪x]/u.test(note));
    const pitch = normalize && octave ? sharpPitch(note, number)
      : (normalize ? sharpPitch(note) : note) + (number ?? '');
    return (syntax ? pitch : engravedAccidentals(pitch)) + (alteration ? `(${alteration})` : '');
  });
  const format = (fragment) => {
    let tones = formatTones(fragment);
    if (rock) tones = tones.replace(spelledWord, (word, instrument) => {
      const pitch = namedFlats[word];
      return instrument || (pitch && (syntax ? sharpPitch(pitch) : engravedAccidentals(sharpPitch(pitch)))) || word;
    });
    if (syntax) return asciiPitchText(tones);
    if (!rock) return tones.replace(flatDegree,engravedAccidentals).replace(sharpDegree,engravedAccidentals);
    return tones.replace(sharpDegree,engravedAccidentals).replace(flatDegree, (mark, offset, source) =>
      `${offset && /[\p{L}\p{N}]/u.test(source[offset - 1]) ? ' ' : ''}${['b', '♭'].includes(mark) ? '' : 'dubbel '}verlaagde `)
      .replaceAll('𝄫', ' dubbel mol ').replaceAll('♭', ' mol ');
  };
  let result = '', offset = 0;
  for (const match of text.matchAll(filename)) {
    result += format(text.slice(offset,match.index)) + asciiPitchText(match[0]);
    offset = match.index + match[0].length;
  }
  return result + format(text.slice(offset));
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
