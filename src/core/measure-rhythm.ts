export interface RhythmRange {
  start: number;
  end: number;
}

export interface RhythmRest {
  offset: number;
  duration: number;
  partId?: string;
}

export interface RhythmMeasure {
  start: number;
  length: number;
  numerator: number;
  denominator: number;
  rhythmDraft?: boolean;
  rhythmDraftParts?: string[];
  rhythmRests?: RhythmRest[];
  sourceRests?: RhythmRest[];
}

export interface TimedNote {
  beat: number;
  duration: number;
}

const EPS = 1e-7;
const number = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 3 });
const eligible = (rest: RhythmRest, partId?: string) => !rest.partId || rest.partId === partId;

export function nominalMeasureLength(measure: RhythmMeasure): number {
  return (measure.numerator * 4) / measure.denominator;
}

export function quarterCount(value: number): string {
  return `${number.format(value)} ${Math.abs(value - 1) < EPS ? 'kwarttel' : 'kwarttellen'}`;
}

export function mergeRhythmRanges(ranges: RhythmRange[], length: number): RhythmRange[] {
  const sorted = ranges
    .map(({ start, end }) => ({ start: Math.max(0, start), end: Math.min(length, end) }))
    .filter(({ start, end }) => end > start + EPS)
    .sort((left, right) => left.start - right.start || left.end - right.end);
  const merged: RhythmRange[] = [];
  for (const range of sorted) {
    const last = merged.at(-1);
    if (last && last.end + EPS >= range.start) last.end = Math.max(last.end, range.end);
    else merged.push(range);
  }
  return merged;
}

export function gapsInRhythm(ranges: RhythmRange[], length: number): RhythmRange[] {
  const gaps: RhythmRange[] = [];
  let start = 0;
  for (const range of ranges) {
    if (range.start > start + EPS) gaps.push({ start, end: range.start });
    start = range.end;
  }
  if (length > start + EPS) gaps.push({ start, end: length });
  return gaps;
}

export function measureNoteRanges(measure: RhythmMeasure, notes: readonly TimedNote[]): RhythmRange[] {
  return mergeRhythmRanges(
    notes.map(({ beat, duration }) => ({ start: beat - measure.start, end: beat + duration - measure.start })),
    measure.length,
  );
}

export function measureRhythmStatus(
  measure: RhythmMeasure,
  notes: readonly TimedNote[],
  partId?: string,
): { kind: 'under' | 'over'; amount: number; label: string } | null {
  const authored = measure.rhythmDraft || measure.rhythmDraftParts?.includes(partId ?? '');
  if (!authored) return null;
  const expected = nominalMeasureLength(measure);
  const excess = measure.length - expected;
  if (excess > EPS) return { kind: 'over', amount: excess, label: `${quarterCount(excess)} te veel` };
  if (measure.rhythmDraftParts?.length && !measure.rhythmDraftParts.includes(partId ?? '')) return null;

  const printed = Array.isArray(measure.sourceRests) ? measure.sourceRests : [];
  const restRanges = [...(measure.rhythmRests ?? []), ...printed]
    .filter((rest) => eligible(rest, partId))
    .map(({ offset, duration }) => ({ start: offset, end: offset + duration }));
  const occupied = mergeRhythmRanges([...measureNoteRanges(measure, notes), ...restRanges], measure.length);
  const missing = expected - occupied.reduce((sum, { start, end }) => sum + end - start, 0);
  return missing > EPS ? { kind: 'under', amount: missing, label: `${quarterCount(missing)} te weinig` } : null;
}
