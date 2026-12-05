export interface RockAttack {
  seconds: number;
  midi: number;
  percussion: boolean;
}

export interface AudioMeterChange {
  beat: number;
  meter: [number, number];
  groups?: number[];
}

const cymbals = new Set([49, 52, 55, 57, 59]);
const hats = new Set([42, 44, 46, 51]);
const kick = new Set([35, 36]);
const snare = new Set([37, 38, 40]);

function pulseFit(attacks: readonly number[], bpm: number) {
  const radians = (2 * Math.PI * bpm) / 30;
  let real = 0;
  let imaginary = 0;
  for (const time of attacks) {
    real += Math.cos(time * radians);
    imaginary += Math.sin(time * radians);
  }
  return Math.hypot(real, imaginary) / attacks.length;
}

export function estimateRockTempo(events: readonly RockAttack[], fallback: number) {
  const cymbalTimes = events.filter(({ percussion, midi }) => percussion && hats.has(midi)).map((row) => row.seconds);
  const times = (
    cymbalTimes.length >= 12 ? cymbalTimes : events.filter((row) => row.percussion).map((row) => row.seconds)
  )
    .sort((a, b) => a - b)
    .slice(0, 1300);
  if (times.length < 12 || times.at(-1)! - times[0] < 4) return { bpm: fallback, confident: false };
  let bpm = fallback;
  let rank = -Infinity;
  let fit = 0;
  for (let candidate = 55; candidate <= 216; candidate++) {
    const score = pulseFit(times, candidate);
    const priority = score - 0.055 * Math.abs(Math.log2(candidate / 118));
    if (priority > rank) {
      bpm = candidate;
      fit = score;
      rank = priority;
    }
  }
  return fit >= 0.5 ? { bpm, confident: true } : { bpm: fallback, confident: false };
}

function voiceKind(event: RockAttack) {
  if (!event.percussion) return 3;
  if (kick.has(event.midi)) return 0;
  if (snare.has(event.midi)) return 1;
  return hats.has(event.midi) ? -1 : 2;
}

function referenceGrid(events: readonly RockAttack[], anchor: number, eighthSeconds: number) {
  const last = Math.round(((events.at(-1)?.seconds ?? anchor) - anchor) / eighthSeconds);
  const rows = Array.from({ length: Math.max(0, last + 1) }, () => new Uint8Array(4));
  for (const event of events) {
    const position = (event.seconds - anchor) / eighthSeconds;
    const grid = Math.round(position);
    const type = voiceKind(event);
    if (rows[grid] && type >= 0 && Math.abs(grid - position) < 0.3) rows[grid][type] = 1;
  }
  return rows;
}

function similarity(rows: readonly Uint8Array[], from: number, to: number, lag: number) {
  const weight = [1.35, 1, 0.55, 0.85];
  let coincident = 0;
  let energy = 0;
  for (let index = from; index + lag < to; index++) {
    const earlier = rows[index],
      later = rows[index + lag];
    for (let type = 0; type < weight.length; type++) {
      coincident += weight[type] * earlier[type] * later[type];
      energy += weight[type] * (earlier[type] + later[type]);
    }
  }
  return energy > 0 ? (2 * coincident) / energy : 0;
}

function sectionPeriod(rows: readonly Uint8Array[], from: number, to: number, bounded: boolean) {
  let best: { period: number; rank: number; quality: number } | undefined;
  for (const period of [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]) {
    const width = to - from;
    if (width < period * 2.7) continue;
    const remainder = width % period;
    const mismatch = Math.min(remainder, period - remainder) / period;
    const quality = similarity(rows, from, to, period);
    const rank =
      quality - (bounded ? 0.38 : 0.16) * mismatch - 0.012 * Math.max(0, period - 6) + (period === 8 ? 0.035 : 0);
    if (!best || rank > best.rank) best = { period, rank, quality };
  }
  return best && best.quality >= 0.58 ? best.period : undefined;
}

function recurringKickGroups(rows: readonly Uint8Array[], from: number, to: number, period: number) {
  const totals = new Array<number>(period).fill(0);
  const complete = Math.floor((to - from) / period);
  for (let bar = 0; bar < complete; bar++) {
    for (let index = 0; index < period; index++) totals[index] += rows[from + bar * period + index][0];
  }
  const accents = totals.flatMap((count, index) => (count >= complete * 0.75 ? [index] : []));
  if (accents.length < 2 || accents[0] !== 0) return undefined;
  const groups = accents.map((at, index) => (accents[index + 1] ?? period) - at);
  return groups.every((group) => group >= 2) ? groups : undefined;
}

function sixEighthGroups(rows: readonly Uint8Array[], from: number, to: number) {
  const complete = Math.floor((to - from) / 6);
  const drumAccents = new Float64Array(6);
  const pitchedAccents = new Float64Array(6);
  for (let bar = 0; bar < complete; bar++) {
    for (let position = 0; position < drumAccents.length; position++) {
      const [kick, snare, , pitched] = rows[from + bar * 6 + position];
      drumAccents[position] += Math.max(kick, 0.85 * snare) / complete;
      pitchedAccents[position] += pitched / complete;
    }
  }
  // Both dotted-quarter pulses must recur, with a stronger midpoint than the competing quarter-note pulses.
  const drumMargin = drumAccents[3] - (drumAccents[2] + drumAccents[4]) / 2;
  const compoundDrums = Math.min(drumAccents[0], drumAccents[3]) >= 0.6 && drumMargin >= 0.16;
  const pitchedMargin = pitchedAccents[3] - (pitchedAccents[2] + pitchedAccents[4]) / 2;
  const compoundPitched = Math.min(pitchedAccents[0], pitchedAccents[3]) >= 0.75 && pitchedMargin >= 0.3;
  return compoundDrums || (compoundPitched && drumMargin >= 0) ? [3, 3] : undefined;
}

function meterForPeriod(period: number, groups?: number[]): [number, number] {
  if (period === 8) return [4, 4];
  if (period === 6 && groups?.join(',') !== '3,3') return [3, 4];
  return [period, 8];
}

function openingAnchor(events: readonly RockAttack[], accents: readonly RockAttack[], openingEnd: number) {
  const openingCymbal = accents.find((event) => event.seconds <= openingEnd);
  const openingKick = events.find((event) => event.seconds <= openingEnd && event.percussion && kick.has(event.midi));
  return (openingCymbal ?? openingKick)?.seconds;
}

export function rockMeterMap(events: readonly RockAttack[], bpm: number) {
  const ordered = [...events].sort((a, b) => a.seconds - b.seconds);
  const eighthSeconds = 30 / bpm;
  const first = ordered[0]?.seconds;
  if (first === undefined || !Number.isFinite(bpm) || bpm <= 0) return { changes: [], downbeatSeconds: null };
  const accents = ordered.filter((event) => event.percussion && cymbals.has(event.midi));
  const start = openingAnchor(ordered, accents, first + eighthSeconds * 1.1);
  if (start === undefined) return { changes: [], downbeatSeconds: null };
  const rows = referenceGrid(ordered, start, eighthSeconds);
  const cuts = [0];
  for (const { seconds } of accents) {
    const position = (seconds - start) / eighthSeconds;
    const at = Math.round(position);
    if (at - cuts.at(-1)! >= 19 && rows.length - at >= 17 && Math.abs(position - at) < 0.32) cuts.push(at);
  }
  const changes: AudioMeterChange[] = [];
  for (const [index, from] of cuts.entries()) {
    const to = cuts[index + 1] ?? rows.length;
    const period = sectionPeriod(rows, from, to, index < cuts.length - 1);
    if (!period) continue;
    const groups =
      period === 6
        ? sixEighthGroups(rows, from, to)
        : period % 2
          ? recurringKickGroups(rows, from, to, period)
          : undefined;
    const meter = meterForPeriod(period, groups);
    const previous = changes.at(-1);
    if (previous?.meter.join(',') === meter.join(',')) continue;
    changes.push({ beat: from / 2, meter, ...(groups ? { groups } : {}) });
  }
  return { changes, downbeatSeconds: changes[0]?.beat === 0 ? start : null };
}
