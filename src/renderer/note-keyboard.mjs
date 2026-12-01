export function copyNotePassage(notes, part) {
  if (!notes.length) return null;
  const first = notes.reduce((minimum, note) => Math.min(minimum, note.beat), Infinity);
  return {
    partId: part.id,
    notes: notes.map((note) => ({ ...structuredClone(note), beat: note.beat - first })),
  };
}

export function pastedNotes(clipboard, beat, part) {
  if (!clipboard || !Number.isFinite(beat)) return [];
  return clipboard.notes.map((source) => {
    const note = { ...structuredClone(source), beat: Number((beat + source.beat).toFixed(9)) };
    for (const key of ['id', 'editId', 'pitchEditIds', 'role', 'chord', 'unplayable', 'beams']) delete note[key];
    if (clipboard.partId !== part.id) {
      delete note.string;
      delete note.fret;
      note.staff = Math.min(note.staff ?? 1, part.staves ?? 1);
    }
    return note;
  });
}

export function measureKeyboardTarget(grid, index, mode, unit = 1) {
  const move = mode === 'previous' ? -1 : mode === 'next' ? 1 : 0;
  const target = Math.max(0, Math.min(grid.length - 1, index + move));
  const bar = grid[target];
  if (!bar) return null;
  const offset = mode === 'end' ? Math.max(0, Math.ceil(bar.length / unit - 1e-8) - 1) * unit : 0;
  return { index: target, beat: bar.start + offset };
}

export function adjacentNotes(notes, selected, direction, extend) {
  const ordered = [...notes].sort((a, b) => a.beat - b.beat || a.midi - b.midi);
  const picked = new Set(selected);
  const indices = ordered.flatMap((note, index) => (picked.has(note) ? [index] : []));
  if (!indices.length) return [];
  const first = indices[0];
  const last = indices.at(-1);
  const next = direction < 0 ? Math.max(0, first - 1) : Math.min(ordered.length - 1, last + 1);
  if (!extend) return [ordered[next]];
  return ordered.slice(Math.min(first, next), Math.max(last, next) + 1);
}
