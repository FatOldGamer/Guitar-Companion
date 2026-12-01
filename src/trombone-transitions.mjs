// First-position pitches of the commonly used partials on a straight B-flat
// tenor. The naturally flat seventh partial is omitted in favour of the eighth.
const openPitches = [46, 53, 58, 62, 65, 70, 72];
// Standard pitch-wheel range of the sampler, in semitones.
export const TENOR_BEND_RANGE = 2;
const epsilon = 1e-7;
const separated = new Set(['accent', 'marcato', 'stress', 'staccato', 'staccatissimo',
  'portato', 'spiccato', 'breath', 'caesura']);

const nearestPartial = midi => openPitches.find(root => root - midi >= 0 && root - midi <= 6);
const articulated = note => note.expression?.articulations?.some(mark => separated.has(mark));

// A player usually has several options above the fourth partial. Assume the
// shortest slide position when simulating ordinary transitions between notes.
export function tenorTransition(note, next) {
  const semitones = next.midi - note.midi;
  if (!semitones || Math.abs(semitones) > 2 || Math.min(note.duration, next.duration) < .025 ||
      articulated(note) || articulated(next)) return;
  const partial = nearestPartial(note.midi);
  if (partial === undefined || partial !== nearestPartial(next.midi)) return;
  // Ordinary tongued legato masks most of the motion of the slide.
  return { cents: Math.sign(semitones) * 28, seconds: Math.min(.018, note.duration * .25, next.duration * .25) };
}

export function tromboneTransitions(notes) {
  const transitions = new WeakMap();
  for (const part of Map.groupBy(notes, note => note.partId).values()) {
    part.sort((a, b) => a.time - b.time);
    let previousEnd = -Infinity;
    for (const [index, note] of part.entries()) {
      const next = part[index + 1], end = note.time + note.duration;
      const unaccompanied = note.time >= previousEnd - epsilon;
      previousEnd = Math.max(previousEnd, end);
      if (!next || note.ornamental || next.ornamental || !unaccompanied || Math.abs(end - next.time) > epsilon ||
          next.time + epsilon >= (part[index + 2]?.time ?? Infinity) ||
          note.loop !== next.loop || next.measure < note.measure || next.measure > note.measure + 1 ||
          (next.measure === note.measure && next.beat <= note.beat)) continue;
      const transition = tenorTransition(note, next);
      if (transition) transitions.set(note, transition);
    }
  }
  return transitions;
}

// Keep all controls on the note's audio clock. Reset before the next note-on.
export function tenorSlideEvents(transition, end, rate) {
  const units = transition.cents * 8192 / (100 * TENOR_BEND_RANGE);
  const steps = Math.max(4, Math.ceil(transition.seconds / .003));
  const curve = Array.from({length: steps}, (_, index) => {
    const progress = (index + 1) / steps;
    const before = Math.max(1, Math.round(transition.seconds * (1 - progress) * rate));
    const smooth = progress ** 2 * (3 - 2 * progress);
    return { time: (Math.round(end * rate) - before) / rate, value: 8192 + Math.round(units * smooth) };
  });
  return [...curve, { time: end, value: 8192 }];
}
