const EPSILON = 1e-7;

function barIndex(grid, beat) {
  let first = 0, last = grid.length - 1;
  while (first < last) {
    const index = Math.ceil((first + last) / 2);
    if (grid[index].start <= beat + EPSILON) first = index;
    else last = index - 1;
  }
  return first;
}

/** Rejoin only the complementary fragments for which the PDF has no barline. */
export function joinRecognizedMeasures(score, candidates, firstMeasureLabel) {
  if (!Array.isArray(candidates) || !candidates.length || score.parts.length !== 1) return score;
  const { measures: grid, tempoMap } = score, [part] = score.parts;
  const bins = grid.map(() => []);
  for (const event of [...part.notes, ...part.chords, ...(part.graceNotes || []), ...tempoMap]) {
    bins[barIndex(grid, event.beat)].push(event);
  }
  const joins = new Map(), occupied = new Set();
  for (const candidate of candidates) {
    const { firstIndex, splitBeat, length } = candidate || {};
    if (!Number.isInteger(firstIndex) || firstIndex < 0 || occupied.has(firstIndex) || occupied.has(firstIndex + 1) ||
      !Number.isFinite(splitBeat) || !(splitBeat > 0 && splitBeat < length)) continue;
    const first = grid[firstIndex], second = grid[firstIndex + 1];
    if (!first || !second || first.repeatEnd || second.repeatStart || second.key || second.mode ||
      first.volta || second.volta || first.numerator !== second.numerator || first.denominator !== second.denominator ||
      Math.abs(length - first.numerator * 4 / first.denominator) > EPSILON) continue;
    const remainder = length - splitBeat;
    const fits = (index, extent) => bins[index].every(event => {
      const start = event.beat - grid[index].start;
      return start >= -EPSILON && start < extent && start + (event.duration ?? 0) <= extent + EPSILON;
    });
    if (!fits(firstIndex, splitBeat) || !fits(firstIndex + 1, remainder)) continue;
    joins.set(firstIndex, { splitBeat, length });
    occupied.add(firstIndex);
    occupied.add(firstIndex + 1);
  }
  if (!joins.size) return score;

  const labelsStart = Number(grid[0].label);
  const rebased = [], positions = [];
  const renumber = Number.isSafeInteger(labelsStart) && grid.every((bar, index) => String(bar.label) === String(labelsStart + index));
  const firstLabel = joins.size === candidates.length && Number.isSafeInteger(firstMeasureLabel) && firstMeasureLabel > 0 ? firstMeasureLabel : labelsStart;
  let start = 0;
  for (let index = 0; index < grid.length; index++) {
    const current = grid[index], joined = joins.get(index);
    positions[index] = start;
    const bar = { ...current, start, label:renumber ? String(firstLabel + rebased.length) : current.label };
    if (joined) {
      positions[index + 1] = start + joined.splitBeat;
      const tail = grid[++index];
      bar.length = joined.length;
      if (tail.repeatEnd) bar.repeatEnd = tail.repeatEnd;
    }
    start += bar.length;
    rebased.push(bar);
  }
  const rebase = entries => entries.map(event => {
    const index = barIndex(grid, event.beat);
    return { ...event, beat:positions[index] + (event.beat - grid[index].start) };
  });
  const repaired = { ...part, notes:rebase(part.notes), chords:rebase(part.chords) };
  if (part.graceNotes) repaired.graceNotes = rebase(part.graceNotes);
  return {
    ...score, parts:[repaired], measures:rebased, tempoMap:rebase(tempoMap),
    recognition:{ ...score.recognition, joinedMeasures:joins.size },
    warnings:[...score.warnings, 'Maatdelen die de herkenner zonder gedrukte maatstreep had gesplitst, zijn samengevoegd.'],
  };
}
