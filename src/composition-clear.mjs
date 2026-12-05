import { removePartRests } from './measure-rhythm.mjs';

const EPS = 1e-7;

function matchesClearLane(note, { staff, voice, string }) {
  return (
    (staff === undefined || (note.staff ?? 1) === staff) &&
    (voice === undefined || String(note.voice ?? 1) === String(voice)) &&
    (string === undefined || note.string === string)
  );
}

export function clearSpans(rows, spans, lane, { create, sanitizeRhythm, retainAttackExpression }) {
  const clip = (row, beat, end, originalAttack) => {
    const piece = create({ ...row.note, beat, duration: end - beat }, row.origins);
    delete piece.note[originalAttack ? 'tieStart' : 'tieEnd'];
    sanitizeRhythm(piece.note);
    retainAttackExpression(piece.note, row.note, originalAttack);
    return piece;
  };
  for (const { start, end } of spans) {
    rows = rows.flatMap((row) => {
      const { note } = row;
      const noteEnd = note.beat + note.duration;
      if (noteEnd <= start + EPS || note.beat >= end - EPS || !matchesClearLane(note, lane)) return [row];
      const pieces = [];
      if (note.beat < start - EPS) pieces.push(clip(row, note.beat, start, true));
      if (noteEnd > end + EPS) pieces.push(clip(row, end, noteEnd, false));
      return pieces;
    });
  }
  return rows;
}

export function clearMeasureEvents(target, spans, grid, indices) {
  const isCleared = ({ beat }) => spans.some(({ start, end }) => beat >= start - EPS && beat < end - EPS);
  const chords = [];
  const sourceChordToEdited = target.chords.map((chord) => {
    if (isCleared(chord)) return [];
    chords.push(chord);
    return [chords.length - 1];
  });
  target.chords = chords;
  for (const key of ['graceNotes', 'unpitchedNotes']) {
    if (target[key]) target[key] = target[key].filter((event) => !isCleared(event));
  }
  for (const index of indices) removePartRests(grid[index], target.id);
  return sourceChordToEdited;
}
