const naturalPitches = { C:0,D:2,E:4,F:5,G:7,A:9,B:11 };
const accidentals = ['flat-flat','flat','natural','sharp','double-sharp'];

/** Stored spellings refer to concert MIDI, independently of the written guitar octave. */
export function sourceSpelling(note, octaveShift = 0) {
  const { step,alter,octave } = note.spelling ?? {};
  if (typeof step !== 'string' || !Object.hasOwn(naturalPitches,step) || !Number.isInteger(alter) || alter < -2 || alter > 2 ||
    !Number.isInteger(octave) || !Number.isInteger(octaveShift / 12)) return null;
  if ((octave+1)*12+naturalPitches[step]+alter !== note.midi) return null;
  return { step,alter,octave:octave+octaveShift/12 };
}

export function sourceAccidental(note) {
  const spelling = sourceSpelling(note);
  return spelling && accidentals[spelling.alter+2] === note.accidental ? note.accidental : null;
}
