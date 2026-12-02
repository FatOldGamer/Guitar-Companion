import { parseHarmonyChord, parseSpelledPitch, pitchClassName, sameHarmony, scaleFamily } from './harmony-theory.mjs';
import { asciiPitchText, projectGenre } from './project-genre.mjs';
import { keyForGenre, measureTonalities } from './score-tonality.mjs';

const epsilon = 1e-7;
const noteName = '[A-Ga-g](?:#+|b+|x)?';
const chordName = new RegExp(`^(${noteName})(.*?)(?:/(${noteName}))?$`);
const spellings = ['flat-flat', 'flat', 'natural', 'sharp', 'double-sharp'];

function respeller(from, to) {
  const cached = new Map();
  return ({ key, mode }) => {
    if (!key) return null;
    const written = asciiPitchText(key);
    const target = keyForGenre(written, to);
    if (target === written && target === keyForGenre(written, from)) return null;
    const id = `${target}:${mode}`;
    if (!cached.has(id)) {
      const scale = new Map(scaleFamily(target, mode).notes.map((tone) => [tone.pitchClass, tone.name]));
      const fallback = (pitch) => pitchClassName(pitch, { preferFlats: target.includes('b') });
      const note = (pitch) => scale.get(pitch) ?? fallback(pitch);
      const chord = to === 'rock' ? (pitch) => pitchClassName(pitch, { preferFlats: false }) : note;
      cached.set(id, { note, chord });
    }
    return cached.get(id);
  };
}

function chordSpelling(symbol, names) {
  if (!names || !symbol) return symbol;
  const original = parseHarmonyChord(symbol);
  if (!['known', 'ambiguous'].includes(original.status)) return symbol;
  const match = chordName.exec(asciiPitchText(symbol).trim());
  if (!match) return symbol;
  const root = names.chord(original.root);
  const bass = original.bass === null ? '' : '/' + names.chord(original.bass);
  const suffix = match[2];
  if (root === original.rootName && (!bass || bass.slice(1) === original.bassName)) return symbol;
  const result = root + suffix + bass;
  if (sameHarmony(original, parseHarmonyChord(result))) return result;
  // An altered fifth after an accidental can otherwise become part of the root.
  const disambiguated = root + '(' + suffix + ')' + bass;
  return sameHarmony(original, parseHarmonyChord(disambiguated)) ? disambiguated : symbol;
}

function reviseKey(record, to, field = 'key') {
  const key = keyForGenre(record[field], to);
  return key === record[field] ? record : { ...record, [field]: key };
}

function rewriteNote(note, names) {
  if (!names || note.unpitched) return note;
  const chord = chordSpelling(note.chord, names);
  if (!note.spelling) return chord === note.chord ? note : { ...note, chord };
  const pitch = parseSpelledPitch(names.note(note.midi % 12) + '0');
  const spelling = { step: pitch.letter, alter: pitch.alter, octave: (note.midi - pitch.midi) / 12 };
  if (note.spelling.step === spelling.step && note.spelling.alter === spelling.alter &&
    note.spelling.octave === spelling.octave && chord === note.chord) return note;
  return {
    ...note,
    spelling,
    ...(note.accidental ? { accidental: spellings[spelling.alter + 2] } : {}),
    ...(chord !== note.chord ? { chord } : {}),
  };
}

function rewriteChord(chord, names) {
  const symbol = chordSpelling(chord.symbol, names);
  if (symbol === chord.symbol) return chord;
  const grip = chord.authoredGrip;
  return { ...chord, symbol, ...(grip?.symbol === chord.symbol ? { authoredGrip: { ...grip, symbol } } : {}) };
}

function measureNames(score, part, respell) {
  const measures = part?.measures ?? score.measures;
  const byMeasure = measureTonalities(score, part).map(respell);
  const atBeat = (beat) => {
    if (!Number.isFinite(beat)) return null;
    let first = 0;
    let last = measures.length;
    while (first < last) {
      const middle = Math.floor((first + last) / 2);
      if (measures[middle].start <= beat + epsilon) first = middle + 1;
      else last = middle;
    }
    return byMeasure[Math.max(first - 1, 0)];
  };
  return { byMeasure, atBeat };
}

function rewriteMeasures(measures, byMeasure, to) {
  return measures.map((measure, index) => {
    const revised = reviseKey(measure, to);
    const instruction = measure.conditionalHarmonyInstruction;
    const symbol = chordSpelling(instruction?.symbol, byMeasure[index]);
    return symbol === instruction?.symbol
      ? revised
      : { ...revised, conditionalHarmonyInstruction: { ...instruction, symbol } };
  });
}

function rewriteSettings(settings, part, atBeat, respell, to, mode) {
  if (!settings) return settings;
  const revised = { ...reviseKey(settings, to, 'targetKey') };
  const targetNames = respell({ key: settings.targetKey, mode });
  if (settings.chordRootOverrides) revised.chordRootOverrides = settings.chordRootOverrides.map((row) => ({
    ...row, root: chordSpelling(row.root, atBeat(row.beat)),
  }));
  if (settings.chordSymbolOverrides) revised.chordSymbolOverrides = settings.chordSymbolOverrides.map((row) => {
    const chord = part.chords[Number(/^chord:(\d+)$/.exec(row.id)?.[1])];
    return { ...row, symbol: chordSpelling(row.symbol, (row.transposition ? targetNames : null) ?? atBeat(chord?.beat)) };
  });
  if (settings.harmonyContexts) revised.harmonyContexts = settings.harmonyContexts.map((row) => ({
    ...row, symbol: chordSpelling(row.symbol, atBeat(row.beat) ?? targetNames),
  }));
  return revised;
}

/** Re-key the active and independent parties together. No events move or change sounding pitch. */
export function changeProjectGenre({ score, partId, settings, partStates }, to) {
  const respell = respeller(projectGenre(score), to);
  const revisedStates = { ...partStates };
  let activeSettings = settings;
  const parts = score.parts.map((part) => {
    const { byMeasure, atBeat } = measureNames(score, part, respell);
    const previousSettings = part.id === partId ? settings : partStates?.[part.id]?.settings;
    const revised = rewriteSettings(previousSettings, part, atBeat, respell, to, part.mode ?? score.mode);
    if (part.id === partId) activeSettings = revised;
    if (revised && revisedStates[part.id]) revisedStates[part.id] = { ...revisedStates[part.id], settings: revised };
    return {
      ...reviseKey(part, to),
      ...(part.measures ? { measures: rewriteMeasures(part.measures, byMeasure, to) } : {}),
      notes: part.notes.map((note) => rewriteNote(note, atBeat(note.beat))),
      chords: part.chords.map((chord) => rewriteChord(chord, atBeat(chord.beat))),
    };
  });
  const { byMeasure } = measureNames(score, null, respell);
  return {
    score: { ...reviseKey(score, to), projectGenre: to, measures: rewriteMeasures(score.measures, byMeasure, to), parts },
    settings: activeSettings,
    partStates: revisedStates,
  };
}
