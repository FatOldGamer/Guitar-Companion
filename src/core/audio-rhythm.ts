import type { Note, Part, Score } from './music-model.ts';
import { scoreTempoPoints, tempoSeconds } from './tempo.ts';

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

export function rhythmForAudioScore(score: Score, requestedBpm?: number) {
  const sourceTempo = scoreTempoPoints(score);
  const toSeconds = (beat: number) => tempoSeconds(sourceTempo, 0, beat);
  const { bpm, estimated } =
    requestedBpm === undefined
      ? estimateAudioTempo(attackTimes(score.parts, toSeconds))
      : { bpm: requestedBpm, estimated: false };
  const beatAt = (beat: number) => Math.round((toSeconds(beat) * bpm) / (60 * SIXTEENTH)) * SIXTEENTH;
  const parts = score.parts.map((part) => quantizedPart(part, beatAt));
  let end = 0;
  for (const part of parts) for (const note of part.notes) end = Math.max(end, note.beat + note.duration);
  return { parts, bpm, end, estimated };
}
