import { diatonicChords, mod12, parseSpelledPitch, pitchClassName, scaleFamily } from '../src/harmony-theory.mjs';

export const openingKeys = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const ordinaryGenres = ['standaard', 'akoestisch', 'klassiek', 'blues', 'jazz'];

const measures = Array.from({ length: 5 }, (_, index) => ({
  start: index * 4, length: 4, numerator: 4, denominator: 4, label: String(index + 1),
}));

function fixture(key, mode, kind) {
  const scale = scaleFamily(key, mode).notes;
  const first = parseSpelledPitch(scale[6].name + '4');
  const chordNames = diatonicChords(key, mode).map(chord => chord.symbol);
  const secondary = pitchClassName(mod12(scale[1].pitchClass + 7)) + '7';
  const dominant = pitchClassName(scale[4].pitchClass) + '7';
  const symbols = kind === 'ordinary' ? [chordNames[0], chordNames[1], dominant, chordNames[0]]
    : kind === 'secondary' ? [secondary, chordNames[1], dominant, chordNames[0]]
      : ['N.C.', 'N.C.', 'N.C.', 'N.C.'];
  return {
    key, mode, measures,
    parts: [{
      id:'guitar', name:'Gitaar', instrument:'guitar',
      notes: [
        { midi:first.midi, editId:'scale-note', beat:0, duration:1, spelling:{step:first.letter,octave:4,alter:first.alter} },
        { midi:first.midi+1, editId:'outside-note', beat:1, duration:1 },
      ],
      chords: symbols.map((symbol,index) => ({ symbol, beat: index * 4 })),
    }],
  };
}

export function theoryTextSnapshot(describe, analyse, genre) {
  return openingKeys.flatMap(key => ['major', 'minor'].flatMap(mode => ['ordinary','secondary','no-chord'].flatMap(kind => {
    const analysis = analyse(fixture(key,mode,kind));
    const selections = [
      { index:0, noteIds:[] }, { index:0, noteIds:['scale-note'] }, { index:0, noteIds:['scale-note','outside-note'] },
      { index:0, noteIds:['outside-note'] }, { index:3, noteIds:[] }, { index:4, percussion:true },
    ];
    return selections.map(selection => {
      const { title, beginner, advanced, expert, scaleTones } = describe(analysis, { genre, ...selection });
      return { key, mode, kind, selection, title, beginner, advanced, expert, scaleTones };
    });
  })));
}
