import { gapsInRhythm, mergeRhythmRanges } from '../core/measure-rhythm.ts';
import { partRest, removePartRests, restFields, writtenMeasureRests } from '../measure-rhythm.mjs';
import { indexNotesByMeasure } from '../notation.mjs';

const EPS = 1e-7;
const rhythmEdits = new Set([
  'insert-note',
  'delete-notes',
  'clear-range',
  'clear-measures',
  'paste-notes',
  'duplicate-notes',
  'set-duration',
  'scale-duration',
  'dot',
  'undot',
  'shift',
  'quantize',
  'split',
  'join',
  'tuplet',
  'remove-tuplet',
  'retrograde',
]);
const lane = ({ staff = 1, voice = '1' }) => `${staff}:${voice}`;

function requestedRests(grid, notes, selection, operation) {
  if (!operation.explicitRest) return [];
  if (Number.isFinite(operation.startBeat) && Number.isFinite(operation.endBeat)) {
    return [
      {
        beat: operation.startBeat,
        duration: operation.endBeat - operation.startBeat,
        staff: operation.staff,
        voice: operation.voice,
      },
    ];
  }
  if (operation.type === 'delete-notes') {
    const ids = new Set(selection.noteIds ?? []);
    return notes.filter((note) => ids.has(note.editId) || note.pitchEditIds?.some((id) => ids.has(id)));
  }
  return (selection.measureIndices ?? [])
    .map((index) => grid[index])
    .filter(Boolean)
    .map((bar) => ({ beat: bar.start, duration: bar.length }));
}

function availableRestSpans(bar, rest, occupied) {
  const { offset, duration } = rest;
  const end = Math.min(bar.length, offset + duration);
  const from = Math.max(0, offset);
  if (end - from <= EPS) return [];
  const collisions = occupied
    .filter((event) => lane(event) === lane(rest))
    .map((event) => ({
      start: event.beat - bar.start - from,
      end: event.beat + event.duration - bar.start - from,
    }));
  return gapsInRhythm(mergeRhythmRanges(collisions, end - from), end - from).map(({ start, end: stop }) => {
    const result = { ...rest, offset: Number((from + start).toFixed(9)), duration: Number((stop - start).toFixed(9)) };
    if (Math.abs(result.duration - rest.duration) > EPS) delete result.tuplet;
    return result;
  });
}

function appendNewRests(bar, notes, incoming, partId, measureIndex) {
  if (!incoming.length) return [];
  const taken = [...notes, ...writtenMeasureRests(bar, partId, measureIndex)];
  const ids = [];
  for (const { beat, duration, staff, voice, tuplet } of incoming.toSorted(
    (a, b) => a.beat - b.beat || b.duration - a.duration,
  )) {
    const request = {
      offset: beat - bar.start,
      duration,
      partId,
      ...(staff && staff !== 1 ? { staff } : {}),
      ...(voice && String(voice) !== '1' ? { voice: String(voice) } : {}),
      ...(tuplet ? { tuplet } : {}),
    };
    for (const rest of availableRestSpans(bar, request, taken)) {
      const written = (bar.rhythmRests ??= []);
      ids.push(`rest:${measureIndex}:rhythmRests:${written.length}`);
      written.push(rest);
      taken.push({ ...rest, beat: bar.start + rest.offset });
    }
  }
  return ids;
}

function updateBar(bar, notes, incoming, partId, index, clear) {
  const next = { ...bar, rhythmDraftParts: [...new Set([...(bar.rhythmDraftParts ?? []), partId])] };
  if (clear) removePartRests(next, partId);
  else
    for (const field of restFields) {
      if (!bar[field]) continue;
      next[field] = bar[field].flatMap((rest) =>
        partRest(rest, partId) ? availableRestSpans(bar, rest, notes) : [rest],
      );
    }
  const restIds = clear ? [] : appendNewRests(next, notes, incoming, partId, index);
  return { bar: next, restIds };
}

function sameRhythm(before, after) {
  const signature = (note) => `${note.beat}:${note.duration}:${lane(note)}`;
  if (before.length !== after.length) return false;
  const existing = before.map(signature).sort(),
    current = after.map(signature).sort();
  return existing.every((value, index) => value === current[index]);
}

/** Record intentional rests and leave the remaining time available for entry. */
export function withEditedMeasureRhythm(source, partId, arranged, result, selection, operation) {
  const clear = operation.type === 'clear-measures';
  if (!rhythmEdits.has(operation.type) || (!clear && !result.changed && !operation.explicitRest)) return result;
  const part = result.score.parts.find((row) => row.id === partId);
  const grid = part.measures ?? result.score.measures;
  const previous = indexNotesByMeasure(arranged.part.notes, grid);
  const current = indexNotesByMeasure(part.notes, grid);
  const explicit = indexNotesByMeasure(requestedRests(grid, arranged.part.notes, selection, operation), grid);
  const selected = new Set(selection.measureIndices ?? []),
    restIds = [];
  let annotated = false;
  const measures = grid.map((bar, index) => {
    const shouldClear = clear && selected.has(index);
    if (!shouldClear && !explicit[index].length && sameRhythm(previous[index], current[index])) return bar;
    const updated = updateBar(bar, current[index], explicit[index], partId, index, shouldClear);
    if (JSON.stringify(updated.bar) === JSON.stringify(bar)) return bar;
    annotated = true;
    restIds.push(...updated.restIds);
    return updated.bar;
  });
  if (!annotated) return result;
  const score = part.measures
    ? { ...result.score, parts: result.score.parts.map((row) => (row === part ? { ...row, measures } : row)) }
    : { ...result.score, measures };
  return { ...result, score, changed: true, restIds };
}
