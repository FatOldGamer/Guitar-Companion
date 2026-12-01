export const projectGenres = Object.freeze(['standaard', 'akoestisch', 'klassiek', 'blues', 'jazz', 'rock']);

const harmonyGenres = { standaard: 'any', akoestisch: 'acoustic', klassiek: 'classical' };
const natural = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const sharpNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function projectGenre(score) {
  return projectGenres.includes(score?.projectGenre) ? score.projectGenre : 'standaard';
}

export function harmonyProjectGenre(score) {
  const genre = projectGenre(score);
  return harmonyGenres[genre] ?? genre;
}

/** Project presentation only. Altered chord degrees keep their full meaning. */
export function genrePitchText(value, genre) {
  const text = String(value ?? '');
  if (genre !== 'rock') return text;
  return text
    .replace(/(?<![A-Za-z])([A-G])([b♭]{1,2})(?=$|\d|[^\p{L}]|m|dim|aug|sus|add)/gu,
      (_, name, accidentals) => sharpNames[(natural[name] - accidentals.length + 12) % 12])
    .replace(/♭(?=[IV]+\b|\d)/g, 'verlaagde ')
    .replaceAll('♭', ' mol ');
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
