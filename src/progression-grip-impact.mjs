import { validateManualHarmonyVoicing } from './harmony-voicings.mjs';

const EPS = 1e-7;

function occurrenceIssue(frets, physical, { symbol, beat: startBeat, endBeat, bassStrings, duplicate }) {
  if (duplicate) return 'Meerdere akkoorden op dezelfde tel.';
  if (endBeat <= startBeat + EPS) return 'Geen speelduur beschikbaar.';
  return validateManualHarmonyVoicing(frets, { ...physical, symbol, startBeat, endBeat, bassStrings }).error ?? '';
}

export function planGripOccurrences(group, frets, physical, mode) {
  return group.occurrences.map((occurrence) => {
    const reason = mode === 'diagrams' ? '' : occurrenceIssue(frets, physical, occurrence);
    return { occurrence, frets, reason, replaceNotes: mode !== 'diagrams' && !reason };
  });
}

function measureIndex(grid, beat) {
  let low = 0;
  let high = grid.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (grid[middle].start <= beat + EPS) low = middle;
    else high = middle - 1;
  }
  return low;
}

export function summarizeGripOccurrences(rows, grid) {
  const issues = new Map();
  let played = 0;
  for (const { occurrence, reason, replaceNotes } of rows) {
    if (replaceNotes) played++;
    if (!reason) continue;
    const index = measureIndex(grid, occurrence.beat);
    const reasons = issues.get(index) ?? new Set();
    reasons.add(reason);
    issues.set(index, reasons);
  }
  const skippedMeasures = [...issues.entries()]
    .sort(([a], [b]) => a - b)
    .map(([index, reasons]) => ({ index, label: String(grid[index]?.label ?? index + 1), reasons: [...reasons] }));
  return { played, diagrams: rows.length - played, skippedMeasures };
}

export const skippedGripMeasuresText = (measures) =>
  new Intl.ListFormat('nl').format(measures.map(({ label }) => label));
