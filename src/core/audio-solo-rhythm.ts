import type { TempoMark } from './music-model.ts';

export interface SoloNoteTime {
  startSeconds: number;
  endSeconds: number;
  velocity?: number;
}

interface SoloPulseOptions {
  bpm?: number;
  numerator: number;
  denominator: number;
  firstDownbeatSeconds?: number;
}

interface Attack {
  time: number;
  end: number;
  velocity: number;
}

interface TimingPoint {
  time: number;
  beat: number;
}

interface PulsePath {
  points: TimingPoint[];
  strength: number;
  estimated: boolean;
}

interface Downbeat {
  point: TimingPoint | null;
  source: 'manual' | 'accent' | 'unresolved';
  confidence: number;
}

const GRID = 0.25;
const DEFAULT_BPM = 120;
const ATTACK_TOLERANCE = 0.035;
const SECONDS_TOLERANCE = 0.028;
const MIN_PERIOD = 0.2;
const MAX_PERIOD = 2.4;
const PERIOD_STEP = 0.026;
const PERIODS = Array.from(
  { length: Math.floor(Math.log(MAX_PERIOD / MIN_PERIOD) / PERIOD_STEP) + 1 },
  (_, index) => MIN_PERIOD * Math.exp(PERIOD_STEP * index),
);

const beatShapes = [
  [0.25, 0.135],
  [0.5, 0.037],
  [0.75, 0.06],
  [1, 0],
  [1.25, 0.08],
  [1.5, 0.042],
  [1.75, 0.08],
  [2, 0.032],
  [2.5, 0.055],
  [3, 0.045],
  [3.5, 0.065],
  [4, 0.06],
] as const;

const roundGrid = (beat: number) => Math.round(beat / GRID) * GRID;
const periodToBpm = (period: number) => 60 / period;
const positiveModulo = (value: number, period: number) => ((value % period) + period) % period;

function readAttacks(notes: readonly SoloNoteTime[]) {
  const attacks: Attack[] = [];
  const sorted = notes
    .filter(
      ({ startSeconds, endSeconds }) =>
        Number.isFinite(startSeconds) && startSeconds >= 0 && Number.isFinite(endSeconds) && endSeconds > startSeconds,
    )
    .sort((a, b) => a.startSeconds - b.startSeconds);
  for (const note of sorted) {
    const time = note.startSeconds;
    const velocity = Number.isFinite(note.velocity) ? Math.min(1, Math.max(0, note.velocity!)) : 0.5;
    const previous = attacks.at(-1);
    if (previous && time - previous.time < ATTACK_TOLERANCE) {
      previous.end = Math.max(previous.end, note.endSeconds);
      previous.velocity = Math.max(previous.velocity, velocity);
    } else attacks.push({ time, end: note.endSeconds, velocity });
  }
  return attacks;
}

function durationFit(seconds: number, period: number) {
  // Long empty spans give little information about rubato or about which beats were skipped.
  const length = seconds / period;
  if (length > 4.25) return { beats: Math.max(4, roundGrid(length)), cost: 0.115 };
  let beats = 1;
  let cost = Infinity;
  for (const [candidate, penalty] of beatShapes) {
    const mismatch = (length - candidate) / Math.max(0.55, candidate);
    const score = penalty + 3.2 * mismatch ** 2;
    if (score < cost) {
      cost = score;
      beats = candidate;
    }
  }
  return { beats, cost };
}

function closestTransition(previous: Float64Array, index: number, distance: number) {
  let winner = index;
  let cost = Infinity;
  for (let from = Math.max(0, index - distance); from <= Math.min(previous.length - 1, index + distance); from++) {
    const score = previous[from] + (0.008 * (from - index) ** 2) / Math.max(1, distance / 4);
    if (score < cost) {
      cost = score;
      winner = from;
    }
  }
  return { winner, cost };
}

function calculatePulseStates(attacks: readonly Attack[], bpm?: number) {
  const limit = PERIODS.length;
  const previous = new Float64Array(limit);
  const next = new Float64Array(limit);
  const backtrack = new Uint8Array((attacks.length - 1) * limit);
  const baseline = 60 / (bpm ?? 92);
  const prior = PERIODS.map((period) => Math.log2(period / baseline) ** 2 * (bpm === undefined ? 0.035 : 0.22));
  for (let index = 0; index < attacks.length - 1; index++) {
    const seconds = attacks[index + 1].time - attacks[index].time;
    const range = Math.min(9, Math.max(3, Math.round(seconds * 6)));
    for (let state = 0; state < limit; state++) {
      const { winner, cost } = closestTransition(previous, state, range);
      backtrack[index * limit + state] = winner;
      next[state] = cost + durationFit(seconds, PERIODS[state]).cost + prior[state];
    }
    previous.set(next);
  }
  let state = 0;
  for (let index = 1; index < limit; index++) if (previous[index] < previous[state]) state = index;
  const averageCost = previous[state] / Math.max(1, attacks.length - 1);
  const states = new Uint8Array(attacks.length - 1);
  for (let index = states.length - 1; index >= 0; index--) {
    states[index] = state;
    state = backtrack[index * limit + state];
  }
  return { states, strength: Math.max(0, Math.min(1, 1 - averageCost / 0.15)) };
}

function fallbackPath(lastTime: number, bpm = DEFAULT_BPM): PulsePath {
  const end = Math.max(1, lastTime);
  return {
    points: [
      { time: 0, beat: 0 },
      { time: end, beat: (end * bpm) / 60 },
    ],
    strength: 0,
    estimated: false,
  };
}

function trackPulse(attacks: readonly Attack[], bpm?: number): PulsePath {
  if (attacks.length < 5) return fallbackPath(attacks.at(-1)?.end ?? 0, bpm);
  const { states, strength } = calculatePulseStates(attacks, bpm);
  if (strength < 0.2) return fallbackPath(attacks.at(-1)!.end, bpm);
  const firstTime = attacks[0].time;
  let beat = firstTime < ATTACK_TOLERANCE ? 0 : Math.max(GRID, roundGrid(firstTime / PERIODS[states[0]]));
  const points = [{ time: 0, beat: 0 }];
  if (beat > 0) points.push({ time: firstTime, beat });
  for (let index = 1; index < attacks.length; index++) {
    const seconds = attacks[index].time - attacks[index - 1].time;
    beat += durationFit(seconds, PERIODS[states[index - 1]]).beats;
    points.push({ time: attacks[index].time, beat });
  }
  return { points, strength, estimated: true };
}

function interpolation(points: readonly TimingPoint[], source: 'time' | 'beat') {
  const target = source === 'time' ? 'beat' : 'time';
  return (value: number) => {
    let lo = 1;
    let hi = points.length - 1;
    while (lo < hi) {
      const middle = Math.floor((lo + hi) / 2);
      if (points[middle][source] < value) lo = middle + 1;
      else hi = middle;
    }
    const start = points[lo - 1];
    const end = points[lo];
    return start[target] + ((value - start[source]) * (end[target] - start[target])) / (end[source] - start[source]);
  };
}

function median(values: readonly number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function beatAccents(attacks: readonly Attack[], points: readonly TimingPoint[]) {
  const beatAtTime = interpolation(points, 'time');
  const typicalVelocity = median(attacks.map(({ velocity }) => velocity));
  const typicalDuration = median(attacks.map(({ time, end }) => end - time));
  return attacks.map(({ time, end, velocity }, index) => {
    const precedingRest = index > 0 ? Math.max(0, time - attacks[index - 1].end) : 0;
    const localLength = (end - time) / Math.max(0.1, typicalDuration);
    return {
      beat: roundGrid(beatAtTime(time)),
      weight:
        1.5 * (velocity - typicalVelocity) +
        0.16 * Math.max(-1, Math.min(2, localLength - 1)) +
        Math.min(0.26, 0.45 * precedingRest),
    };
  });
}

function inferDownbeat(attacks: readonly Attack[], pulse: PulsePath, barBeats: number): Downbeat {
  const unresolved: Downbeat = { point: null, source: 'unresolved', confidence: 0 };
  if (!pulse.estimated || attacks.length < 10 || pulse.points.at(-1)!.beat < barBeats * 2.7) return unresolved;
  const accents = beatAccents(attacks, pulse.points);
  const phases = Array.from({ length: Math.ceil(barBeats / GRID) }, (_, index) => ({ index, sum: 0, count: 0 }));
  for (const accent of accents) {
    const phase = phases[Math.round(positiveModulo(accent.beat, barBeats) / GRID) % phases.length];
    phase.sum += accent.weight;
    phase.count++;
  }
  const ranked = phases
    .filter(({ count }) => count >= 3)
    .map((phase) => ({ ...phase, score: phase.sum / phase.count }))
    .sort((a, b) => b.score - a.score);
  const [best, alternate] = ranked;
  if (!best || !alternate || best.score < 0.095 || best.score - alternate.score < 0.065) return unresolved;
  const firstAttack = accents[0].beat;
  const beat = firstAttack + positiveModulo(best.index * GRID - firstAttack, barBeats);
  const time = interpolation(pulse.points, 'beat')(beat);
  const confidence = Math.min(pulse.strength, 0.85, 0.45 + best.score - alternate.score);
  return { point: { time, beat }, source: 'accent', confidence };
}

function pinDownbeat(points: readonly TimingPoint[], time: number): TimingPoint[] {
  if (time === 0) return [...points];
  const approximateBeat = interpolation(points, 'time')(time);
  const beat = Math.max(GRID, roundGrid(approximateBeat));
  // Replace the estimated point at the same written position with the musician's measured time.
  return [
    ...points.filter((point) => (point.time < time ? point.beat < beat : point.time > time && point.beat > beat)),
    { time, beat },
  ].sort((a, b) => a.time - b.time);
}

function reduceTiming(points: readonly TimingPoint[], downbeat: TimingPoint | null) {
  const result = [points[0]];
  let startIndex = 0;
  for (let endIndex = 2; endIndex < points.length; endIndex++) {
    const start = points[startIndex];
    const end = points[endIndex];
    const prior = points[endIndex - 1];
    const ratio = (end.time - start.time) / (end.beat - start.beat);
    const fits =
      end.beat - start.beat <= 8 &&
      prior !== downbeat &&
      points
        .slice(startIndex + 1, endIndex)
        .every((point) => Math.abs(start.time + (point.beat - start.beat) * ratio - point.time) <= SECONDS_TOLERANCE);
    if (!fits) {
      result.push(prior);
      startIndex = endIndex - 1;
    }
  }
  result.push(points.at(-1)!);
  return result;
}

function readTempoMap(points: readonly TimingPoint[]): TempoMark[] {
  return points.slice(0, -1).map((point, index) => ({
    beat: point.beat,
    bpm: periodToBpm((points[index + 1].time - point.time) / (points[index + 1].beat - point.beat)),
  }));
}

/** Local note timing is estimated first. Measure accents establish an optional, independent phase. */
export function inferSoloPulse(notes: readonly SoloNoteTime[], options: SoloPulseOptions) {
  const attacks = readAttacks(notes);
  const pulse = trackPulse(attacks, options.bpm);
  const requestedAnchor = options.firstDownbeatSeconds;
  const anchor =
    requestedAnchor !== undefined && requestedAnchor >= 0 && requestedAnchor < (60 * GRID) / 1000 ? 0 : requestedAnchor;
  const manual =
    typeof anchor === 'number' && Number.isFinite(anchor) && anchor >= 0 && anchor <= (attacks.at(-1)?.end ?? 0);
  const points = manual ? pinDownbeat(pulse.points, anchor) : pulse.points;
  const downbeat: Downbeat = manual
    ? { point: points.find(({ time }) => time === anchor) ?? null, source: 'manual', confidence: pulse.strength }
    : inferDownbeat(attacks, pulse, (4 * options.numerator) / options.denominator);
  const timing = reduceTiming(points, manual ? downbeat.point : null);
  const tempoMap = readTempoMap(timing);
  const timeAtBeat = interpolation(timing, 'beat');
  return {
    tempoMap,
    tempo: tempoMap[0].bpm,
    beatAtSeconds: interpolation(timing, 'time'),
    firstDownbeatBeat: downbeat.point?.beat ?? null,
    firstDownbeatSeconds: downbeat.point ? timeAtBeat(downbeat.point.beat) : null,
    estimated: pulse.estimated,
    confidence: downbeat.confidence,
    pulseConfidence: pulse.strength,
    downbeatSource: downbeat.source,
  };
}
