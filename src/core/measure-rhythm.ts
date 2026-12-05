export interface RhythmRange {
  start: number;
  end: number;
}

export interface RhythmRest {
  offset: number;
  duration: number;
  partId?: string;
  staff?: number;
  voice?: string;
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

const meterUnits: Record<number, [string, string]> = {
  1: ['hele noot', 'hele noten'],
  2: ['halve noot', 'halve noten'],
  4: ['kwartnoot', 'kwartnoten'],
  8: ['achtste', 'achtsten'],
  16: ['zestiende', 'zestienden'],
  32: ['tweeëndertigste', 'tweeëndertigsten'],
  64: ['vierenzestigste', 'vierenzestigsten'],
  128: ['honderdachtentwintigste', 'honderdachtentwintigsten'],
};

export function meterDuration(quarters: number, measure: Pick<RhythmMeasure, 'denominator'>): string {
  const units = (quarters * measure.denominator) / 4;
  const names = meterUnits[measure.denominator] ?? ['tel', 'tellen'];
  return `${number.format(units)} ${names[Math.abs(units - 1) < EPS ? 0 : 1]}`;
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
): { kind: 'under' | 'over'; amount: number; sign: string; label: string } | null {
  const authored = measure.rhythmDraftParts?.length
    ? measure.rhythmDraftParts.includes(partId ?? '')
    : measure.rhythmDraft;
  if (!authored) return null;

  const printed = Array.isArray(measure.sourceRests) ? measure.sourceRests : [];
  const restRanges = [...(measure.rhythmRests ?? []), ...printed]
    .filter((rest) => eligible(rest, partId))
    .map(({ offset, duration }) => ({ start: offset, end: offset + duration }));
  const occupied = mergeRhythmRanges([...measureNoteRanges(measure, notes), ...restRanges], measure.length);
  if (!occupied.length) return null;
  const difference = occupied.reduce((sum, { start, end }) => sum + end - start, 0) - nominalMeasureLength(measure);
  if (Math.abs(difference) < EPS) return null;
  const over = difference > 0;
  const quarters = Math.abs(difference);
  const amount = (quarters * measure.denominator) / 4;
  return {
    kind: over ? 'over' : 'under',
    amount,
    sign: `${over ? '+' : '−'}${number.format(amount)}`,
    label: `${meterDuration(quarters, measure)} ${over ? 'te veel' : 'te weinig'}`,
  };
}
