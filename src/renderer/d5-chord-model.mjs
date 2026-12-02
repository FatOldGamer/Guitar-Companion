import { chordGripPreview } from '../chord-inspector.mjs';
import { insertBuilderBar, updateBuilderChord } from '../chord-builder-model.mjs';
import { builderFromScore } from '../composition-model.mjs';
import { buildChordSymbol } from '../harmony-explorer.mjs';
import { materializeHarmonyEdit, voicingChordEnd } from '../harmony-material.mjs';
import { effectiveChordPreferences } from '../harmony-preferences.mjs';
import { chordPreviewNotes, harmonyContext, harmonySettingsPatch } from '../harmony-session.mjs';
import { diatonicChords, mod12, parseHarmonyChord, pitchClassName, romanNumeral } from '../harmony-theory.mjs';
import { generateHarmonyVoicings, validateManualHarmonyVoicing } from '../harmony-voicings.mjs';
import { instrumentDefinition } from '../instruments.mjs';
import { measureTonalities, openingTonality } from '../score-tonality.mjs';

const EPS = 1e-7;
const progression = {
  1: [4, 5, 6, 2],
  2: [5, 1, 7, 4],
  3: [6, 4, 2, 5],
  4: [5, 1, 2],
  5: [1, 6, 4, 2],
  6: [2, 4, 5, 1],
  7: [1, 3, 6, 5],
};
const roles = { T: 'Tonica', S: 'Subdominant', D: 'Dominant' };
const noteLabel = { T: 'rust rond de grondtoon', S: 'beweging weg van de grondtoon', D: 'spanning naar de tonica' };
const roleForDegree = ['', 'T', 'S', '', 'S', 'D', 'T', 'D'];
export const qualityChoices = ['', 'm', '7', 'maj7', 'm7', 'sus2', 'sus4', 'dim', 'add9'];

export function chordAnalysis(symbol, { key, mode }) {
  const unknown = { label: '—', role: '', roleName: '', detail: '' };
  if (!key || !symbol) return unknown;
  try {
    const row = romanNumeral(symbol, { key, mode });
    if (!row.degree) return unknown;
    const role = row.alter === 0 ? roleForDegree[row.degree] || '' : '';
    return {
      ...row,
      role,
      roleName: roles[role] || '',
      detail: noteLabel[role] || 'De functie hangt af van wat ervoor en erna klinkt',
    };
  } catch {
    return unknown;
  }
}

function measureIndex(measures, beat) {
  let first = 0;
  let last = measures.length;
  while (first < last) {
    const middle = Math.floor((first + last) / 2);
    if (measures[middle].start <= beat + EPS) first = middle + 1;
    else last = middle;
  }
  return Math.max(0, first - 1);
}

export function chordWorkspaceModel({ edited, settings, selection = [], measure = 0 }) {
  if (!edited?.part || !edited.score.measures.length) return null;
  const { score, part } = edited;
  const keys = measureTonalities(score, part);
  const measures = score.measures;
  const chords = part.chords
    .map((chord, sourceIndex) => {
      const index = measureIndex(measures, chord.beat);
      return { chord, sourceIndex, index, measure: measures[index].label ?? String(index + 1), tonality: keys[index] };
    })
    .sort((a, b) => a.chord.beat - b.chord.beat || a.sourceIndex - b.sourceIndex);
  const explicit = chords.findIndex(({ chord }) => selection.some((beat) => Math.abs(beat - chord.beat) < EPS));
  const nearest = chords.findIndex(({ index }) => index >= measure);
  const current = explicit >= 0 ? explicit : nearest >= 0 ? nearest : chords.length - 1;
  const active = chords[current];
  const definition = instrumentDefinition(part, settings);
  return {
    active,
    chords,
    current,
    measures,
    part,
    openingKey: openingTonality(score, part),
    tonality: active?.tonality ?? keys[Math.min(measure, keys.length - 1)] ?? keys[0],
    ...definition,
  };
}

export function continuationOptions(row, tonality) {
  // A score without a declared key offers a conventional start in C only when empty.
  const key = tonality.key ?? (row ? '' : 'C');
  if (!key) return [];
  const analysis = chordAnalysis(row?.chord.symbol, tonality);
  const degrees = progression[analysis.degree] ?? [1, 4, 5, 6];
  try {
    const scale = diatonicChords(key, tonality.mode);
    const candidates = degrees.map((degree) => scale[degree - 1]?.symbol).filter(Boolean);
    if (tonality.mode === 'major' && analysis.degree === 4) {
      const root = parseHarmonyChord(key).root;
      if (Number.isInteger(root)) candidates.push(pitchClassName(root + 10));
    }
    const unique = [...new Set(candidates)].filter((symbol) => symbol !== row?.chord.symbol);
    return unique.slice(0, 4).map((symbol) => ({
      symbol,
      ...chordAnalysis(symbol, { ...tonality, key }),
    }));
  } catch {
    return [];
  }
}

export function continuationTarget(model, measure) {
  const { measures, chords, active, current } = model;
  if (!active) {
    const index = Math.min(Math.max(0, measure), measures.length - 1);
    return { index, measure: measures[index].label ?? String(index + 1), verb: 'Plaats in' };
  }
  const next = chords.slice(current + 1).find(({ chord }) => chord.beat > active.chord.beat + EPS);
  const nextMeasure = active.index + 1;
  if (next && next.index <= nextMeasure) return { ...next, verb: 'Vervang in' };
  if (nextMeasure < measures.length) {
    return { index: nextMeasure, measure: measures[nextMeasure].label ?? String(nextMeasure + 1), verb: 'Plaats in' };
  }
  if (measures.length >= 1500) return null;
  return { index: nextMeasure, append: true, measure: String(nextMeasure + 1), verb: 'Voeg toe in' };
}

export function writeContinuation(basis, partId, target, symbol) {
  const builder = builderFromScore(basis, partId);
  if (target.append) {
    const meter = builder.bars[Math.max(0, target.index - 1)].meter;
    return insertBuilderBar(builder, target.index, {
      meter,
      chords: [{ symbol, duration: [meter[0] * 4, meter[1]], sourcePlaceholder: symbol === 'N.C.' }],
    });
  }
  const bar = builder.bars[target.index];
  const index =
    target.sourceIndex === undefined
      ? 0
      : bar?.chords.findIndex((card) => card.sourceChordIndex === target.sourceIndex && !card.compositionContinuation);
  if (!bar || !bar.chords[index]) throw new Error('De plaats voor dit akkoord is gewijzigd.');
  const result = updateBuilderChord(builder, target.index, index, { symbol });
  const card = result.bars[target.index].chords[index];
  delete card.gripFrets;
  return result;
}

export function previewSymbol(row, quality) {
  if (quality == null) return row.chord.symbol;
  const chord = parseHarmonyChord(row.chord.symbol);
  if (chord.status !== 'known') return row.chord.symbol;
  return buildChordSymbol(chord.rootName, quality, chord.bassName ?? '');
}

export function voicingOptions(data, model, row, symbol) {
  const { settings } = data;
  const capo = model.part.capo ?? settings.capo ?? 0;
  const maxFret = Math.min(24, (settings.maxFret ?? 24) + capo);
  const preferences = effectiveChordPreferences(settings, row.chord);
  const neckPosition = Number.isInteger(preferences.neckPosition)
    ? Math.max(capo, Math.min(maxFret, preferences.neckPosition + capo))
    : 'auto';
  const next = model.chords.find(({ chord }) => chord.beat > row.chord.beat + EPS);
  const tail = model.measures.at(-1);
  const endBeat = voicingChordEnd(row.chord, next?.chord.beat, tail.start + tail.length);
  const fixedNotes = model.part.notes.filter(
    (note) =>
      !['accompaniment', 'harmony-connection'].includes(note.role ?? note.harmonyRole) &&
      note.beat < endBeat - EPS &&
      note.beat + note.duration > row.chord.beat + EPS,
  );
  return {
    symbol,
    capo,
    maxFret,
    tuning: model.tuning,
    family: preferences.family,
    neckPosition,
    bassMode: preferences.inversions ? 'any' : 'root',
    fixedNotes,
    startBeat: row.chord.beat,
    endBeat,
    limit: 6,
  };
}

function appliedFrets(data, row, symbol) {
  if (row.chord.symbol !== symbol) return null;
  const override = data.settings.voicingOverrides?.find(({ beat }) => Math.abs(beat - row.chord.beat) < EPS);
  return override?.frets ?? row.chord.authoredGrip?.frets ?? null;
}

function gripTargets(model, matching) {
  return matching ? model.chords.filter(({ chord }) => chord.symbol === model.active.chord.symbol) : [model.active];
}

function checkedGrips(options, others, pinned) {
  const result = generateHarmonyVoicings({ ...options, limit: others.length ? 18 : 6 });
  const checked = pinned ? validateManualHarmonyVoicing(pinned, options).candidate : null;
  const list =
    checked && !result.candidates.some((candidate) => sameFrets(candidate.frets, pinned))
      ? [checked, ...result.candidates]
      : result.candidates;
  const candidates = list
    .filter((candidate) => others.every((rules) => validateManualHarmonyVoicing(candidate.frets, rules).candidate))
    .slice(0, 6);
  return { ...result, pinned, candidates };
}

export function voicingCandidates(data, model, symbol, matching = false) {
  const { active, guitarCapable } = model;
  if (!guitarCapable || !active || parseHarmonyChord(symbol).status !== 'known') return { candidates: [] };
  const options = voicingOptions(data, model, active, symbol);
  const others = matching
    ? gripTargets(model, true)
        .filter((row) => row !== active)
        .map((row) => voicingOptions(data, model, row, symbol))
    : [];
  const pinned = appliedFrets(data, active, symbol);
  const safe = checkedGrips(options, others, pinned);
  if (safe.candidates.length) return safe;
  if (options.fixedNotes.length || others.some((rule) => rule.fixedNotes.length)) {
    const replacement = checkedGrips(
      { ...options, fixedNotes: [] },
      others.map((rule) => ({ ...rule, fixedNotes: [] })),
      pinned,
    );
    if (replacement.candidates.length) return { ...replacement, replaceNotes: true };
  }
  return matching ? { ...safe, reason: 'Er past geen gezamenlijke greep bij deze inzetten. Kies één inzet.' } : safe;
}

export function sameFrets(a, b) {
  return Boolean(a && b && a.length === b.length && a.every((fret, index) => fret === b[index]));
}

export function gripEdit(data, model, symbol, grip, matching, replaceNotes = false) {
  const selected = model.active;
  const targets = gripTargets(model, matching);
  for (const row of targets) {
    const rules = voicingOptions(data, model, row, symbol);
    const result = validateManualHarmonyVoicing(grip.frets, replaceNotes ? { ...rules, fixedNotes: [] } : rules);
    if (!result.candidate) throw new Error('Maat ' + row.measure + ': ' + result.error);
  }
  const rows = targets.map(({ chord }) => ({
    beat: chord.beat,
    frets: grip.frets,
    ...(replaceNotes ? { replaceNotes: true } : {}),
  }));
  const request = { kind: 'voicings', mode: 'combined', rows };
  const changesSymbol = symbol !== selected.chord.symbol;
  if (!changesSymbol && !replaceNotes && ['combined', 'accompaniment'].includes(data.settings.mode)) {
    const context = harmonyContext({
      edited: data.edited,
      settings: data.settings,
      selection: rows.map(({ beat }) => beat),
    });
    return { patch: harmonySettingsPatch(context, { ...request, mode: data.settings.mode }) };
  }
  const result = materializeHarmonyEdit({
    ...data,
    request: changesSymbol
      ? { ...request, kind: 'reharmonize', changes: rows.map(({ beat }) => ({ beat, symbol })) }
      : request,
  });
  if (result.changed) recordAppliedGrip(result.score, data.partId, rows, model.tuning, data.settings.capo);
  return result;
}

function recordAppliedGrip(score, partId, rows, tuning, capo) {
  const part = score.parts.find(({ id }) => id === partId);
  const fretsByBeat = new Map(rows.map(({ beat, frets }) => [beat, frets]));
  for (const chord of part.chords) {
    const frets = fretsByBeat.get(chord.beat);
    if (frets)
      chord.authoredGrip = { symbol: chord.symbol, frets, tuning: part.tuning ?? tuning, capo: part.capo ?? capo ?? 0 };
  }
}

export function chordNotes(symbols) {
  return symbols.flatMap((symbol, index) =>
    chordPreviewNotes(parseHarmonyChord(symbol)).map((note) => ({ ...note, beat: 2 * index })),
  );
}

export function gripDiagram(symbol, candidate, tuning, capo) {
  return chordGripPreview({
    symbol,
    notes: candidate.notes.map((note) => ({ ...note, role: 'accompaniment' })),
    tuning,
    capo,
    diagramOnly: true,
  });
}

export function fretToneRows(tuning, capo, fretCount, symbol) {
  const definition = parseHarmonyChord(symbol);
  return tuning.flatMap((open, stringIndex) =>
    Array.from({ length: fretCount + 1 }, (_, fret) => {
      const midi = open + capo + fret;
      const degree = definition.degrees?.find((tone) => tone.pitchClass === mod12(midi));
      if (!degree) return null;
      return { stringIndex, fret, name: degree.name, degree: degree.degree };
    }).filter(Boolean),
  );
}
