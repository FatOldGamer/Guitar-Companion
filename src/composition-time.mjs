import { applyCompositionOperation } from './composition-operations.mjs';
import { verifyScore } from './project.mjs';
import { gapsInRhythm, mergeRhythmRanges } from './core/measure-rhythm.ts';

const EPS = 1e-7;
const timedPartFields = ['notes', 'chords', 'graceNotes', 'unpitchedNotes', 'staffClefEdits', 'tempoMap'];
const lengthOf = (value) => Number.isFinite(value.duration) ? value.duration : 0;
const endOf = (event) => event.beat + lengthOf(event);
const within = (value, start, end) => value >= start - EPS && value < end - EPS;
const choosePartRests = (bar, partId) => (bar.rhythmRests ?? []).filter((rest) => !rest.partId || rest.partId === partId);

export function sharesCompositionTimeGrid(score, part) {
  if (part.independent) return false;
  const { measures } = part;
  return !measures || measures.length === score.measures.length && measures.every((bar, index) => {
    const shared = score.measures[index];
    return Math.abs(bar.start - shared.start) < EPS && Math.abs(bar.length - shared.length) < EPS;
  });
}

function measureGrowth(part, bar, beat, duration) {
  const end = bar.start + bar.length;
  const rests = [...(bar.sourceRests ?? []), ...choosePartRests(bar, part.id)];
  const marks = [...(bar.staffClefs ?? []), ...(bar.fineOffset === undefined ? [] : [{ offset: bar.fineOffset }])];
  const events = [
    ...timedPartFields.flatMap((field) => part[field] ?? []),
    ...[...rests, ...marks].map((row) => ({ ...row, beat: bar.start + row.offset })),
  ];
  let latest = beat;
  for (const event of events) {
    if (within(event.beat, beat, end)) latest = Math.max(latest, Math.min(end, endOf(event)));
  }
  const growth = latest + duration - end;
  return growth > EPS ? growth : 0;
}

function timingMap({ beat, duration, end, growth }) {
  const shared = (value) => value >= end - EPS ? value + growth : value;
  const active = (value, { edge = 'start' } = {}) => {
    if (value >= end - EPS) return shared(value);
    if (value < beat - EPS || edge === 'end' && Math.abs(value - beat) < EPS) return value;
    return value + duration;
  };
  return { shared, active };
}

function updateGrid(grid, change, remap, partId, markDraft = true) {
  const { measureIndex, growth, end } = change;
  for (let index = measureIndex + 1; index < grid.length; index++) grid[index].start += growth;
  const bar = grid[measureIndex], originalStart = bar.start;
  bar.length += growth;
  if (markDraft) {
    bar.rhythmDraft = true;
    bar.rhythmDraftParts = [...new Set([...(bar.rhythmDraftParts ?? []), partId])];
  }
  const offset = (value, fromBarline = false) => {
    if (fromBarline && value < EPS) return value;
    return remap(Math.min(end, originalStart + value)) - originalStart;
  };
  for (const field of ['sourceRests', 'rhythmRests', 'staffClefs']) {
    if (!Array.isArray(bar[field])) continue;
    for (const event of bar[field]) {
      if (field === 'rhythmRests' && event.partId && event.partId !== partId) continue;
      event.offset = offset(event.offset, field === 'staffClefs');
    }
  }
  if (bar.fineOffset !== undefined) bar.fineOffset = offset(bar.fineOffset, true);
}

function retainContiguousTies(before, after) {
  const starts = new Map(), ends = new Map();
  const key = (note, beat) => `${note.staff ?? 1}:${note.voice ?? '1'}:${note.midi}:${Math.round(beat / EPS)}`;
  const add = (groups, id, note) => {
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(note);
  };
  before.forEach((note, index) => {
    if (note.tieStart && !note.openTieStart && !note.repeatTieTo) add(starts, key(note, endOf(note)), after[index]);
    if (note.tieEnd) add(ends, key(note, note.beat), after[index]);
  });
  for (const [id, from] of starts) {
    const to = ends.get(id);
    if (!to) continue;
    const attacks = new Set(to.map((note) => key(note, note.beat)));
    const releases = new Set(from.map((note) => key(note, endOf(note))));
    for (const note of from) if (!attacks.has(key(note, endOf(note)))) delete note.tieStart;
    for (const note of to) if (!releases.has(key(note, note.beat))) delete note.tieEnd;
  }
}

function partsTiming(before, after, remap, { barline, primary }) {
  for (const field of timedPartFields) {
    if (!after[field]) continue;
    for (const event of after[field]) {
      if ((field === 'tempoMap' || field === 'staffClefEdits') && Math.abs(event.beat - barline) < EPS) continue;
      event.beat = remap(event.beat);
    }
  }
  retainContiguousTies(before.notes, after.notes);
  const noteSource = after.notes.map((note, index) => ({ note, index }));
  if (primary) noteSource.sort((a, b) => a.note.beat - b.note.beat || a.note.midi - b.note.midi || a.index - b.index);
  after.notes = noteSource.map(({ note }) => note);
  const sourceNoteToEdited = Array.from(before.notes, () => []);
  noteSource.forEach(({ index }, at) => sourceNoteToEdited[index].push(at));
  return { sourceNoteToEdited,
    sourceChordToEdited: before.chords.map((_, index) => [index]),
    sourceNoteBeats: before.notes.map(({ beat }) => beat),
    sourceNoteDurations: before.notes.map(({ duration }) => duration),
    editedNoteDurations: after.notes.map(({ duration }) => duration),
    editedNoteAttacks: after.notes.map(() => true),
    deletedNotes: [], deletedChords: [],
  };
}

function operationMap(partId, grid, growth, partMaps, remap) {
  const identity = grid.map((_, index) => index), last = grid.at(-1), sourceLength = last.start + last.length;
  return {
    partId, parts: partMaps, sourceLength, editedLength: sourceLength + growth,
    sourceMeasureToEdited: identity, editedMeasureToSource: [...identity], insertedMeasures: [], deletedMeasures: [],
    mapBeat: (value, options) => Number.isFinite(value) && value >= 0 ? remap(value, options) : null,
    mapMeasure: (index, { oneBased = false } = {}) => {
      const base = oneBased ? 1 : 0;
      return Number.isInteger(index) && index >= base && index < grid.length + base ? index : null;
    },
  };
}

function insertPayload(next, partId, change, { note, notes }, partMap) {
  if (note === undefined && notes === undefined) return { score: next, noteIndices: [], noteIds: [] };
  const { measureIndex, beat, duration } = change;
  const operation = notes
    ? { type: 'paste-notes', notes: notes.map((row) => ({ ...row, beat: Number((beat + row.beat).toFixed(9)) })) }
    : { ...note, type: 'insert-note', beat, duration };
  const result = applyCompositionOperation(next, partId, { measureIndices: [measureIndex] }, operation);
  const inserted = result.mapping.parts[partId];
  partMap.sourceNoteToEdited = partMap.sourceNoteToEdited.map((indices) => indices.flatMap((index) => inserted.sourceNoteToEdited[index]));
  partMap.editedNoteDurations = inserted.editedNoteDurations;
  partMap.editedNoteAttacks = inserted.editedNoteDurations.map(() => true);
  return result;
}

function copiedDuration({ note, notes, duration }) {
  if (notes === undefined) return duration;
  if (note !== undefined || !Array.isArray(notes) || !notes.length || notes.length > 90000) {
    throw Error('Kopieer eerst een geldige selectie noten.');
  }
  let span = 0;
  for (const row of notes) {
    if (!row || !Number.isFinite(row.beat) || row.beat < 0 ||
        !Number.isFinite(row.duration) || row.duration < .00001 ||
        !Number.isInteger(row.midi) || row.midi < 0 || row.midi > 127) {
      throw Error('De gekopieerde noten hebben een ongeldige toonhoogte of tijdsduur.');
    }
    span = Math.max(span, endOf(row));
  }
  if (duration !== undefined && duration < span - EPS) throw Error('Kies minstens de lengte van de gekopieerde passage.');
  return duration ?? span;
}

function recordInsertedRests(score, partId, { measureIndex, beat, duration }) {
  const part = score.parts.find((row) => row.id === partId), bar = (part.measures ?? score.measures)[measureIndex];
  const end = beat + duration;
  const occupied = part.notes
    .filter((note) => note.beat < end - EPS && endOf(note) > beat + EPS)
    .map((note) => ({ start: note.beat - beat, end: endOf(note) - beat }));
  for (const rest of [...(bar.sourceRests ?? []), ...choosePartRests(bar, partId)]) {
    const start = bar.start + rest.offset - beat;
    occupied.push({ start, end: start + rest.duration });
  }
  const rests = gapsInRhythm(mergeRhythmRanges(occupied, duration), duration);
  if (rests.length) {
    (bar.rhythmRests ??= []).push(...rests.map(({ start, end }) => ({
      partId, offset: beat + start - bar.start, duration: end - start,
    })));
  }
}

function insertionContext(score, partId, { measureIndex, beat, duration, note }) {
  const part = score.parts.find((row) => row.id === partId);
  if (!part) throw Error('Kies een bestaande partij.');
  const grid = part.measures ?? score.measures, bar = grid[measureIndex], end = bar?.start + bar?.length;
  const validNote = note === undefined || Number.isInteger(note?.midi) && note.midi >= 0 && note.midi <= 127;
  if (!Number.isInteger(measureIndex) || !bar || !Number.isFinite(beat) || beat < bar.start - EPS || beat > end + EPS ||
      !Number.isFinite(duration) || duration < 1 / 1024 || duration > 256 || !validNote) {
    throw Error('Kies een plek in de maat en een geldige nootwaarde.');
  }
  beat = Math.min(end, Math.max(bar.start, beat));
  const growth = measureGrowth(part, bar, beat, duration);
  if (bar.length + growth > 256) throw Error('De invoeging maakt de maat langer dan de ondersteunde 256 kwarttellen.');
  return { part, grid, bar, change: { measureIndex, beat, end, duration, growth } };
}

function retainIndependentTempos(original, result, affected) {
  if (!original.tempoMap?.length) return;
  const affectedIds = new Set(affected.map(({ id }) => id));
  for (const part of result.parts) {
    if (!affectedIds.has(part.id)) part.tempoMap ??= structuredClone(original.tempoMap);
  }
}

/** Insert time at an absolute written quarter beat. The optional copied notes
 * use times relative to that beat. Existing durations stay fixed and only time
 * beyond the existing measure capacity affects the synchronized measure grid. */
export function insertCompositionTime(score, partId, request = {}) {
  verifyScore(score);
  const duration = copiedDuration(request);
  const { part, grid, bar, change } = insertionContext(score, partId, { ...request, duration });
  const { growth } = change, { note, notes } = request;
  const { active, shared } = timingMap(change), next = structuredClone(score);
  const hasSharedGrid = sharesCompositionTimeGrid(score, part);
  if (hasSharedGrid) {
    updateGrid(next.measures, change, part.measures ? shared : active, partId, !part.measures);
    const tempoRemap = part.tempoMap ? shared : active;
    for (const event of next.tempoMap ?? []) {
      if (Math.abs(event.beat - bar.start) >= EPS) event.beat = tempoRemap(event.beat);
    }
  }
  const maps = {}, affected = next.parts.filter((row) => row.id === partId || hasSharedGrid && sharesCompositionTimeGrid(score, row));
  if (hasSharedGrid) retainIndependentTempos(score, next, affected);
  for (const edited of affected) {
    const primary = edited.id === partId;
    const remap = primary ? active : shared;
    if (primary && !hasSharedGrid) edited.measures ??= structuredClone(grid);
    if (edited.measures) updateGrid(edited.measures, change, remap, partId, primary);
    const before = score.parts.find((row) => row.id === edited.id);
    maps[edited.id] = partsTiming(before, edited, remap, { barline: bar.start, primary });
  }
  const inserted = insertPayload(next, partId, change, request, maps[partId]);
  if (notes) recordInsertedRests(inserted.score, partId, change);
  verifyScore(inserted.score);
  const partMappings = new Map(affected.map(({ id }) => [id, operationMap(id, grid, growth, maps, id === partId ? active : shared)]));
  const label = notes ? 'Noten tussenvoegen' : note ? 'Noot tussenvoegen' : 'Tijd in de maat invoegen';
  return { score: inserted.score, label, changed: true,
    mapping: partMappings.get(partId), partMappings, noteIds: inserted.noteIds, noteIndices: inserted.noteIndices,
    oldLength: bar.length, newLength: bar.length + growth, growth,
    overflow: Math.max(0, bar.length + growth - 4 * bar.numerator / bar.denominator),
  };
}
