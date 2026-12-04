import { gapsInRhythm, measureNoteRanges, mergeRhythmRanges } from '../core/measure-rhythm.ts';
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

function requestedRests(grid, notes, selection, operation) {
  if (!operation.explicitRest) return [];
  if (Number.isFinite(operation.startBeat) && Number.isFinite(operation.endBeat)) {
    return [{ start: operation.startBeat, end: operation.endBeat }];
  }
  if (operation.type === 'delete-notes') {
    const ids = new Set(selection.noteIds ?? []);
    return notes
      .filter((note) => ids.has(note.editId) || note.pitchEditIds?.some((id) => ids.has(id)))
      .map((note) => ({ start: note.beat, end: note.beat + note.duration }));
  }
  return (selection.measureIndices ?? [])
    .map((index) => grid[index])
    .filter(Boolean)
    .map((bar) => ({ start: bar.start, end: bar.start + bar.length }));
}

function editedBar(bar, occupied, previous, newRests, partId, inheritSilence, clear) {
  const declared = bar.rhythmDraft || bar.rhythmDraftParts?.includes(partId);
  const existing = (bar.rhythmRests ?? []).filter((rest) => rest.partId === partId);
  const inherited = inheritSilence && !declared && !clear ? gapsInRhythm(previous, bar.length) : [];
  const desired = mergeRhythmRanges(
    [...inherited, ...existing.map(({ offset, duration }) => ({ start: offset, end: offset + duration })), ...newRests],
    bar.length,
  );
  const empty = gapsInRhythm(occupied, bar.length);
  const rests = empty
    .flatMap((gap) =>
      desired.map((range) => ({
        start: Math.max(gap.start, range.start),
        end: Math.min(gap.end, range.end),
      })),
    )
    .filter(({ start, end }) => end > start + EPS);
  return {
    ...bar,
    rhythmDraftParts: [...new Set([...(bar.rhythmDraftParts ?? []), partId])],
    rhythmRests: [
      ...(bar.rhythmRests ?? []).filter((rest) => rest.partId !== partId),
      ...rests.map(({ start, end }) => ({ offset: start, duration: end - start, partId })),
    ],
  };
}

/** Record edited rhythmic space without interpreting silent spans in an untouched import as mistakes. */
export function withEditedMeasureRhythm(source, partId, arranged, result, selection, operation) {
  if (!rhythmEdits.has(operation.type) || (!result.changed && !operation.explicitRest)) return result;
  const part = result.score.parts.find((row) => row.id === partId);
  const grid = part.measures ?? result.score.measures;
  const previous = indexNotesByMeasure(arranged.part.notes, grid);
  const current = indexNotesByMeasure(part.notes, grid);
  const explicit = requestedRests(grid, arranged.part.notes, selection, operation);
  const clear = operation.type === 'clear-measures';
  const selected = new Set(selection.measureIndices ?? []);
  const originalPart = source.parts.find((row) => row.id === partId);
  const inheritSilence = Boolean(originalPart?.origin?.format || source.origin?.format);
  let annotated = false;
  const measures = grid.map((bar, index) => {
    const before = measureNoteRanges(bar, previous[index]);
    const after = measureNoteRanges(bar, current[index]);
    const rests = mergeRhythmRanges(
      explicit.map(({ start, end }) => ({ start: start - bar.start, end: end - bar.start })),
      bar.length,
    );
    const changed =
      before.length !== after.length ||
      before.some(
        (range, at) => Math.abs(range.start - after[at].start) > EPS || Math.abs(range.end - after[at].end) > EPS,
      );
    if (!changed && !rests.length && !(clear && selected.has(index))) return bar;
    const updated = editedBar(bar, after, before, rests, partId, inheritSilence, clear);
    if (JSON.stringify(updated) === JSON.stringify(bar)) return bar;
    annotated = true;
    return updated;
  });
  if (!annotated) return result;
  const score = part.measures
    ? { ...result.score, parts: result.score.parts.map((row) => (row === part ? { ...row, measures } : row)) }
    : { ...result.score, measures };
  return { ...result, score, changed: true };
}
