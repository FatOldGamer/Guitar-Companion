import { chordDuration } from './chord-builder-model.mjs';
import { applyCompositionEdit, builderFromScore } from './composition-model.mjs';
import {
  attachCopiedSlurs, copyChords, copyTimedNotes, harmonyAt, invertOrigins, originMapping, repairTies, spliceCopiedTempo,
} from './composition-operations.mjs';
import { sharesCompositionTimeGrid } from './composition-time.mjs';
import { instrumentDefinition } from './instruments.mjs';
import { scoreForPartContext } from './materialization-context.mjs';
import { verifyScore } from './project.mjs';
import { staffClefAt, staffCount, withStaffClefEdits } from './staff-clefs.mjs';
import { scoreTempoPoints, tempoAt } from './tempo-model.mjs';
import { partRest, restFields } from './measure-rhythm.mjs';

const EPS = 1e-7;
const clone = (value) => structuredClone(value);
const gridFor = (score, part) => part.measures ?? score.measures;
const sessionEnd = (grid) => grid.at(-1).start + grid.at(-1).length;
const near = (a, b) => Math.abs(a - b) < EPS;
const activeTempo = (score, part) => scoreTempoPoints({ tempo: part.tempo ?? score.tempo, tempoMap: part.tempoMap ?? score.tempoMap });
const displayFields = [
  'beginBarline', 'endBarline', 'doubleBarline', 'finalBarline', 'text', 'sectionLetter',
  'sectionName', 'break', 'breakMark',
];
const sourceLinks = [
  'sourceId', 'sourcePartId', 'sourcePage', 'sourceSystem', 'sourceMeasureIndex', 'sourceDocumentId', 'sourceHref',
  'sourceUrl', 'sourceRef', 'sourceLocation', 'origin', 'recognition', 'provenance', 'editId', 'pitchEditIds',
];

function withoutSourceLinks(event) {
  const clean = clone(event);
  for (const field of sourceLinks) delete clean[field];
  return clean;
}

function openingClefs(part, measures, beat) {
  return Array.from({ length: staffCount(part, measures) }, (_, index) => {
    const { staff, sign, line, hidden, octaveChange } = staffClefAt(part, measures, {}, index + 1, beat);
    return { staff, offset: 0, sign, ...(line === undefined ? {} : { line }),
      ...(hidden === undefined ? {} : { hidden }), ...(octaveChange === undefined ? {} : { octaveChange }) };
  });
}

function repeatMarks(measures, first, last) {
  const starts = [], included = new Set();
  for (const [index, bar] of measures.entries()) {
    if (bar.repeatStart) starts.push(index);
    if (!bar.repeatEnd) continue;
    const start = starts.pop() ?? 0;
    if (start >= first && index <= last) for (let at = start; at <= index; at++) included.add(at);
  }
  return included;
}

function copiedMeasureMetadata(score, part, first, last) {
  const measures = gridFor(score, part), engraved = withStaffClefEdits(part, measures), repeats = repeatMarks(measures, first, last);
  const points = activeTempo(score, part), opening = openingClefs(part, measures, measures[first].start);
  let key = part.key ?? score.key ?? 'C', mode = part.mode ?? score.mode ?? (key.endsWith('m') ? 'minor' : 'major');
  return engraved.slice(0, last + 1).flatMap((bar, index) => {
    key = bar.key ?? key;
    mode = bar.mode ?? mode;
    if (index < first) return [];
    const metadata = Object.fromEntries(displayFields.filter((field) => Object.hasOwn(bar, field)).map((field) => [field, clone(bar[field])]));
    if (repeats.has(index)) {
      for (const field of ['repeatStart', 'repeatEnd', 'volta', 'endingText']) if (Object.hasOwn(bar, field)) metadata[field] = clone(bar[field]);
    }
    for (const field of restFields) {
      const localRests = (bar[field] ?? []).filter((rest) => partRest(rest, part.id));
      if (localRests.length) metadata[field] = clone(localRests);
    }
    if(bar.rhythmDraftParts?.length?bar.rhythmDraftParts.includes(part.id):bar.rhythmDraft)metadata.rhythmDraft=true;
    const clefs = clone(bar.staffClefs ?? []);
    if (index === first) {
      for (const clef of opening) if (!clefs.some((change) => change.staff === clef.staff && near(change.offset, 0))) clefs.push(clef);
    }
    return [{ ...metadata, length: bar.length, numerator: bar.numerator, denominator: bar.denominator,
      key: key.replace(/m$/, ''), mode, tempo: tempoAt(points, bar.start), staffClefs: clefs }];
  });
}

function copiedNotes(notes, from, to) {
  const rows = copyTimedNotes(notes, from, to, 0);
  attachCopiedSlurs([], rows, notes, from, to);
  repairTies(rows);
  return rows.map(({ note }) => withoutSourceLinks(note));
}

function copiedTempo(score, part, from, to) {
  const points = activeTempo(score, part), tempo = tempoAt(points, from);
  const tempoMap = [{ beat: 0, bpm: tempo }, ...points.filter((row) => row.beat > from + EPS && row.beat < to - EPS)
    .map((row) => ({ ...clone(row), beat: row.beat - from }))];
  const end = points.find((row) => row.beat >= to - EPS);
  if (end?.transition === 'linear') {
    const bpm = near(end.beat, to) ? end.beforeBpm ?? end.bpm : tempoAt(points, to);
    tempoMap.push({ beat: to - from, bpm, transition: 'linear' });
  }
  return { tempo, tempoMap };
}

function copyPart(score, part, first, last) {
  const grid = gridFor(score, part), from = grid[first].start, to = grid[last].start + grid[last].length;
  const definition = instrumentDefinition(part);
  return {
    id: part.id, percussion: definition.percussion, tuning: definition.tuning, capo: part.capo ?? 0,
    ...copiedTempo(score, part, from, to),
    measures: copiedMeasureMetadata(score, part, first, last),
    notes: copiedNotes(part.notes, from, to),
    chords: copyChords(part.chords, from, to, 0, sessionEnd(grid)).map(({ chord }) => withoutSourceLinks(chord)),
    ...Object.fromEntries(['graceNotes', 'unpitchedNotes'].filter((field) => part[field]?.length).map((field) => [
      field, part[field].filter((event) => event.beat >= from - EPS && event.beat < to - EPS)
        .map((event) => withoutSourceLinks({ ...event, beat: event.beat - from })),
    ])),
  };
}

/** Snapshot a contiguous range in its own quarter-beat coordinates. */
export function copyMeasurePassage(score, partId, { first, last = first } = {}) {
  verifyScore(score);
  const active = score.parts.find((part) => part.id === partId), grid = active && gridFor(score, active);
  if (!grid || !Number.isInteger(first) || !Number.isInteger(last) || first < 0 || last < first || last >= grid.length) {
    throw Error('Selecteer één of meer aaneengesloten maten.');
  }
  const shared = sharesCompositionTimeGrid(score, active);
  const parts = score.parts.filter((part) => part === active || shared && sharesCompositionTimeGrid(score, part))
    .map((part) => copyPart(score, part, first, last));
  const measures = parts.find((part) => part.id === partId).measures;
  return { kind: 'measure-passage', version: 1, sourcePartId: partId, measures, parts };
}

function insertionContext(score, partId, passage, { measureIndex, side = 'after' }) {
  const active = score.parts.find((part) => part.id === partId), grid = active && gridFor(score, active);
  if (!grid || !Number.isInteger(measureIndex) || !grid[measureIndex] || !['before', 'after'].includes(side)) {
    throw Error('Kies een maat om de kopie ervoor of erna te plakken.');
  }
  const index = measureIndex + (side === 'after' ? 1 : 0), end = sessionEnd(grid);
  const duration = passage.measures.reduce((sum, { length }) => sum + length, 0);
  if (grid.length + passage.measures.length > 1500 || !Number.isFinite(duration) || duration <= 0 || end + duration > 50000) {
    throw Error('Door deze plakactie wordt de partituur langer dan de ondersteunde maatindeling.');
  }
  return { active, grid, index, end, duration, at: grid[index]?.start ?? end, shared: sharesCompositionTimeGrid(score, active) };
}

function validatePassage(passage) {
  if (passage?.kind !== 'measure-passage' || passage.version !== 1 || !Array.isArray(passage.measures) || !passage.measures.length ||
      !Array.isArray(passage.parts) || !passage.parts.some((part) => part?.id === passage.sourcePartId)) {
    throw Error('Kopieer eerst de maten die je wilt plakken.');
  }
}

function insertBlankPassage(working, partId, measures, index) {
  const model = builderFromScore(working, partId);
  const cards = measures.map(({ length, numerator, denominator, key, mode, tempo }, offset) => {
    const duration = chordDuration(length);
    return { id: `bar-${model.nextId++}`, sourceMeasureIndex: null, key: key + (mode === 'minor' ? 'm' : ''), tempo,
      meter: [numerator, denominator], label: String(index + offset + 1), capacityDuration: duration, notes: [],
      chords: [{ id: `chord-${model.nextId++}`, sourcePlaceholder: true, sourceChordIndex: null, symbol: 'N.C.', duration }] };
  });
  model.bars.splice(index, 0, ...cards);
  return applyCompositionEdit(working, partId, model);
}

function copiedTiesAndFrets(source, target, at) {
  const tuning = instrumentDefinition(target).tuning;
  const matchingFrets = JSON.stringify(tuning) === JSON.stringify(source.tuning) && (target.capo ?? 0) === source.capo;
  return source.notes.map((note) => {
    const clean = { ...clone(note), beat: note.beat + at };
    if (!matchingFrets) { delete clean.string; delete clean.fret; }
    delete clean.repeatTieTo;
    delete clean.omitOnFinalPass;
    return clean;
  });
}

function mergeMusic(original, target, source, map, { at, duration, end }) {
  const additions = source ? copiedTiesAndFrets(source, target, at) : [];
  const oldOrigins = invertOrigins(map.sourceNoteToEdited, target.notes.length);
  const rows = target.notes.map((note, index) => ({ note, origins: oldOrigins[index], attack: map.editedNoteAttacks[index] }));
  rows.push(...additions.map((note) => ({ note, origins: [], attack: true, copied: true })));
  rows.sort((a, b) => a.note.beat - b.note.beat || a.note.midi - b.note.midi);
  target.notes = rows.map(({ note }) => note);
  map.sourceNoteToEdited = originMapping(rows, original.notes.length);
  map.editedNoteDurations = target.notes.map(({ duration }) => duration);
  map.editedNoteAttacks = rows.map(({ attack }) => attack !== false);
  map.copiedNoteIndices = rows.flatMap(({ copied }, index) => copied ? [index] : []);
  mergeHarmony(original, target, source, map, { at, duration, end });
  for (const field of ['graceNotes', 'unpitchedNotes']) {
    const existing = target[field] ?? [];
    // The structural editor remaps unpitchedNotes itself; graceNote positions
    // are stored separately and do not pass through its pitched-note mapper.
    if (field === 'graceNotes') for (const row of existing) if (row.beat >= at - EPS) row.beat += duration;
    const added = (source?.[field] ?? []).map((row) => ({ ...clone(row), beat: at + row.beat }));
    if (existing.length || added.length) target[field] = [...existing, ...added].sort((a, b) => a.beat - b.beat);
  }
}

function mergeHarmony(original, target, source, map, { at, duration, end }) {
  if (!original.chords.length && !source?.chords.some((chord) => chord.symbol !== 'N.C.')) return;
  const origins = invertOrigins(map.sourceChordToEdited, target.chords.length);
  const rows = target.chords.map((chord, index) => ({ chord, origins: origins[index] }));
  const incoming = source?.chords ?? [{ beat: 0, symbol: 'N.C.', duration }];
  for (const chord of incoming) rows.push({ chord: { ...clone(chord), beat: at + chord.beat }, origins: [] });
  if (at < end - EPS && !rows.some(({ chord }) => near(chord.beat, at + duration))) {
    const restore = harmonyAt(original.chords, at, end);
    const chord = restore ? { ...clone(restore.event), duration: restore.stop - at } : { symbol: 'N.C.' };
    rows.push({ chord: { ...chord, beat: at + duration }, origins: [] });
  }
  rows.sort((a, b) => a.chord.beat - b.chord.beat);
  target.chords = rows.map(({ chord }) => chord);
  map.sourceChordToEdited = originMapping(rows, original.chords.length);
}

function putMeasureMetadata(grid, source, partId, index) {
  for (const [offset, metadata] of source.entries()) {
    const { tempo, sourceRests, rhythmRests, rhythmDraft, ...written } = clone(metadata), bar = grid[index + offset];
    Object.assign(bar, written);
    for (const [field, rests] of Object.entries({sourceRests,rhythmRests})) {
      if(rests) bar[field]=rests.map(rest=>({...rest,partId}));
    }
    if(rhythmDraft)bar.rhythmDraftParts=[...new Set([...(bar.rhythmDraftParts??[]),partId])];
  }
}

function putSharedMetadata(grid, source, index) {
  for (const [offset, { staffClefs, sourceRests, rhythmRests, tempo, rhythmDraft, ...written }] of source.entries()) {
    Object.assign(grid[index + offset], clone(written));
  }
}

function insertClefRestoration(grid, insertedEnd, original, originalGrid, beat) {
  if (!grid[insertedEnd]) return;
  const bar = grid[insertedEnd];
  const changes = bar.staffClefs ?? [];
  const initial = openingClefs(original, originalGrid, beat);
  for (const clef of initial) {
    if (!changes.some((change) => change.staff === clef.staff && near(change.offset, 0))) changes.unshift(clef);
  }
  bar.staffClefs = changes;
}

function sourceForTarget(sources, activeId, target, passage, matchParts) {
  if (matchParts) return sources.get(target.id);
  return target.id === activeId ? sources.get(passage.sourcePartId) : null;
}

function copiedTempoAtDestination(score, at, duration, end, donor) {
  const points = spliceCopiedTempo(score, at, 0, duration, end, donor);
  return points.filter((point, index) => {
    if (!index || !near(point.beat, at) && !near(point.beat, at + duration)) return true;
    const previous = points[index - 1], next = points[index + 1];
    if (!near(previous.bpm, point.bpm)) return true;
    if (point.transition === 'linear' && !near(point.beforeBpm ?? point.bpm, previous.bpm)) return true;
    return next?.transition === 'linear' && !near(next.beforeBpm ?? next.bpm, point.bpm);
  });
}

function pastePartTempo(working, original, target, context, donor) {
  if (!original.tempoMap?.length) return;
  const { at, duration, end } = context;
  const timing = { tempo: original.tempo ?? working.tempo, tempoMap: original.tempoMap };
  const copied = donor ?? { tempo: tempoAt(scoreTempoPoints(timing), at) };
  target.tempoMap = copiedTempoAtDestination(timing, at, duration, end, copied);
  if (original.tempo !== undefined) target.tempo = target.tempoMap[0].bpm;
}

function materializePaste(score, partId, passage, context, matchParts) {
  const { active, shared, index, grid, at } = context;
  const aligned = score.parts.filter((part) => part === active || shared && sharesCompositionTimeGrid(score, part));
  const standalone = shared ? score : scoreForPartContext(score, { ...active, independent: true });
  const working = { ...standalone, parts: shared ? aligned : [{ ...active, independent: false }] };
  const applied = insertBlankPassage(working, partId, passage.measures, index), result = applied.score;
  const commonGrid = clone(result.measures);
  const sources = new Map(passage.parts.map((part) => [part.id, part]));
  const pasteByPartId = matchParts && aligned.some(({ id }) => sources.has(id));
  result.tempoMap = copiedTempoAtDestination(working, at, context.duration, context.end, sources.get(passage.sourcePartId));
  result.tempo = result.tempoMap[0].bpm;
  if (result.parts.length > 1) putSharedMetadata(result.measures, passage.measures, index);
  for (const target of result.parts) {
    const original = aligned.find(({ id }) => id === target.id), source = sourceForTarget(sources, partId, target, passage, pasteByPartId);
    if (source && Boolean(instrumentDefinition(target).percussion) !== Boolean(source.percussion) && source.notes.length) {
      throw Error('Kies een slagwerkpartij voor slagwerknoten of een partij met toonhoogten voor melodienoten.');
    }
    mergeMusic(original, target, source, applied.mapping.parts[target.id], context);
    pastePartTempo(working, original, target, context, source);
    if (source) {
      if (result.parts.length > 1 && !target.measures) target.measures = clone(commonGrid);
      const targetGrid = gridFor(result, target);
      putMeasureMetadata(targetGrid, source.measures, target.id, index);
      insertClefRestoration(targetGrid, index + passage.measures.length, original, gridFor(working, original), at);
    }
  }
  if (shared) return { ...applied, score: { ...result, parts: score.parts.map((part) => result.parts.find(({ id }) => id === part.id) ?? clone(part)) } };
  const rebuilt = { ...result.parts[0], measures: result.parts[0].measures ?? result.measures, independent: true,
    tempo: result.tempo, tempoMap: result.tempoMap };
  if (result.performanceOrder) rebuilt.performanceOrder = result.performanceOrder;
  return { ...applied, score: { ...clone(score), parts: score.parts.map((part) => part.id === partId ? rebuilt : clone(part)) } };
}

/** Paste before/after a measure without replacing any original material. */
export function pasteMeasurePassage(score, partId, passage, options = {}) {
  verifyScore(score);
  validatePassage(passage);
  const context = insertionContext(score, partId, passage, options);
  const applied = materializePaste(score, partId, passage, context, options.matchParts === true);
  verifyScore(applied.score);
  const { mapping } = applied, noteIndices = mapping.parts[partId].copiedNoteIndices;
  const partMappings = new Map(Object.keys(mapping.parts).map((id) => [id, { ...mapping, partId: id }]));
  return { ...applied, partId, partMappings, changed: true, label: 'Maten geplakt',
    measureIndices: mapping.insertedMeasures, noteIndices, noteIds: noteIndices.map((index) => `source:${index}`) };
}
