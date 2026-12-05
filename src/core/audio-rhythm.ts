import type { Note, Part, Score } from './music-model.ts';
import { scoreTempoPoints, tempoSeconds } from './tempo.ts';
import { estimateRockTempo, rockMeterMap } from './audio-rock-meter.ts';
import { inferSoloPulse } from './audio-solo-rhythm.ts';

const DEFAULT_BPM = 120;
const SIXTEENTH = 0.25;

function attackTimes(parts: readonly Part[], toSeconds: (beat: number) => number): number[] {
  const attacks = parts.flatMap((part) => part.notes.map((note) => toSeconds(note.beat))).sort((a, b) => a - b);
  const distinct: number[] = [];
  for (const time of attacks)
    if (distinct.length === 0 || time - distinct[distinct.length - 1] > 0.035) distinct.push(time);
  return distinct;
}

export function estimateAudioTempo(attacks: readonly number[]) {
  if (attacks.length < 5) return { bpm: DEFAULT_BPM, estimated: false };
  const bins = new Float64Array(141);
  for (let index = 0; index < attacks.length - 1; index++) {
    for (let successor = index + 1; successor <= index + 6 && successor < attacks.length; successor++) {
      const interval = attacks[successor] - attacks[index];
      if (interval > 1.15) break;
      const distanceWeight = successor === index + 1 ? 1 : 0.6;
      for (const [ratio, weight] of [
        [1, 1],
        [2, 0.45],
        [0.5, 0.3],
      ] as const) {
        const bpm = 60 / (interval * ratio);
        const center = Math.round(bpm);
        for (let candidate = Math.max(55, center - 3); candidate <= Math.min(195, center + 3); candidate++) {
          bins[candidate - 55] += weight * distanceWeight * (1 - Math.abs(candidate - bpm) / 4);
        }
      }
    }
  }
  let bpm = DEFAULT_BPM;
  for (let candidate = 55; candidate <= 195; candidate++) {
    if (bins[candidate - 55] > bins[bpm - 55]) bpm = candidate;
  }
  const support = bins[bpm - 55];
  if (support < 0.5 * (attacks.length - 1)) return { bpm: DEFAULT_BPM, estimated: false };
  // Where both levels have recurring attacks, avoid treating a counted backbeat as the entire pulse.
  if (bpm <= 72) {
    let doubled = bpm * 2;
    for (let candidate = bpm * 2 - 2; candidate <= bpm * 2 + 2; candidate++) {
      if (bins[candidate - 55] > bins[doubled - 55]) doubled = candidate;
    }
    if (bins[doubled - 55] >= 0.8 * support) bpm = doubled;
  }
  return { bpm, estimated: true };
}

function quantizedPart(part: Part, beatAt: (beat: number) => number): Part {
  const notesByPitch = new Map<number, Note[]>();
  for (const note of part.notes) {
    const notes = notesByPitch.get(note.midi) ?? [];
    notes.push(note);
    notesByPitch.set(note.midi, notes);
  }
  const notes: Note[] = [];
  for (const group of notesByPitch.values()) {
    group.sort((a, b) => a.beat - b.beat);
    let previous: Note | undefined;
    for (const note of group) {
      const beat = beatAt(note.beat);
      const end = beatAt(note.beat + note.duration);
      const duration = Math.max(SIXTEENTH, end - beat);
      if (previous?.beat === beat) {
        previous.duration = Math.max(previous.duration, duration);
        continue;
      }
      if (previous) previous.duration = Math.min(previous.duration, beat - previous.beat);
      previous = { ...note, beat, duration };
      notes.push(previous);
    }
  }
  return { ...part, notes: notes.sort((a, b) => a.beat - b.beat || a.midi - b.midi) };
}

type Meter = [number, number];
type AudioRhythmOptions = {
  tempo?: number;
  numerator: number;
  denominator: number;
  firstDownbeatSeconds?: number;
  inferMeter?: boolean;
};

function timeline(score: Score) {
  const points = scoreTempoPoints(score);
  return (beat: number) => tempoSeconds(points, 0, beat);
}

function quantizeAudio(parts: readonly Part[], toBeat: (beat: number) => number) {
  const snapped = parts.map((part) => quantizedPart(part, (beat) => Math.round(toBeat(beat) / SIXTEENTH) * SIXTEENTH));
  let end = 0;
  for (const part of snapped) for (const note of part.notes) end = Math.max(end, note.beat + note.duration);
  return { parts: snapped, end };
}

export function rhythmForViolinScore(score: Score, options: AudioRhythmOptions) {
  const toSeconds = timeline(score);
  const pitched = score.parts.filter((part) => !part.percussion).flatMap((part) => part.notes);
  if (!pitched.length) throw new Error('Er zijn geen toonhoogten herkend voor de vioolpartij.');
  const pulse = inferSoloPulse(
    pitched.map((note) => ({
      startSeconds: toSeconds(note.beat),
      endSeconds: toSeconds(note.beat + note.duration),
      velocity: typeof note.velocity === 'number' ? note.velocity : undefined,
    })),
    { ...options, bpm: options.tempo },
  );
  const violin = {
    id: 'audio-violin',
    name: 'Viool',
    instrument: 'other',
    instrumentType: 'gm:40',
    program: 40,
    channel: 0,
    percussion: false,
    notes: pitched,
    chords: [],
  };
  const meter: Meter = [options.numerator, options.denominator];
  const pickup = (pulse.firstDownbeatBeat ?? 0) % ((4 * meter[0]) / meter[1]);
  const meters = [{ beat: 0, meter }, ...(pickup > 0 ? [{ beat: pickup, meter }] : [])];
  return {
    ...quantizeAudio([violin], (beat) => pulse.beatAtSeconds(toSeconds(beat))),
    bpm: pulse.tempo,
    tempoMap: pulse.tempoMap,
    meters,
    estimated: pulse.estimated,
    firstDownbeatSeconds: pulse.firstDownbeatSeconds,
    downbeatSource: pulse.downbeatSource,
  };
}

export function rhythmForRockScore(score: Score, parts: readonly Part[], options: AudioRhythmOptions) {
  const toSeconds = timeline(score);
  const attacks = score.parts.flatMap((part) =>
    part.notes.map((note) => ({
      seconds: toSeconds(note.beat),
      midi: note.midi,
      percussion: part.percussion === true,
    })),
  );
  const fallback = estimateAudioTempo(attackTimes(score.parts, toSeconds)).bpm;
  const tempo = options.tempo ? { bpm: options.tempo, confident: false } : estimateRockTempo(attacks, fallback);
  const { bpm } = tempo;
  const detected = options.inferMeter ? rockMeterMap(attacks, bpm) : { changes: [], downbeatSeconds: null };
  const anchor = detected.downbeatSeconds ?? 0;
  const intro = anchor >= 0.02 ? Math.max(SIXTEENTH, Math.round((anchor * bpm) / (60 * SIXTEENTH)) * SIXTEENTH) : 0;
  const introBpm = intro > 0 ? (intro * 60) / anchor : bpm;
  const hasIntro = intro > 0 && introBpm <= 1000;
  const start = hasIntro ? intro : 0;
  const beatAt = (seconds: number) =>
    hasIntro && seconds < anchor
      ? (seconds * introBpm) / 60
      : Math.max(0, start + ((seconds - (hasIntro ? anchor : 0)) * bpm) / 60);
  const requested: Meter = [options.numerator, options.denominator];
  const changes = detected.changes.map(({ beat, meter }) => ({ beat: start + beat, meter }));
  const meters =
    hasIntro || !changes.length ? [{ beat: 0, meter: changes[0]?.meter ?? requested }, ...changes] : changes;
  const tempoMap = hasIntro
    ? [
        { beat: 0, bpm: introBpm },
        { beat: intro, bpm },
      ]
    : [{ beat: 0, bpm }];
  return {
    ...quantizeAudio(parts, (beat) => beatAt(toSeconds(beat))),
    bpm: tempoMap[0].bpm,
    heardBpm: bpm,
    estimated: tempo.confident,
    meters,
    tempoMap,
    firstDownbeatSeconds: detected.downbeatSeconds,
    meterEstimated: changes.length > 0,
  };
}

export function rhythmForAudioScore(score: Score, requestedBpm?: number) {
  const toSeconds = timeline(score);
  const { bpm, estimated } =
    requestedBpm === undefined
      ? estimateAudioTempo(attackTimes(score.parts, toSeconds))
      : { bpm: requestedBpm, estimated: false };
  return { ...quantizeAudio(score.parts, (beat) => (toSeconds(beat) * bpm) / 60), bpm, estimated };
}
