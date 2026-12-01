export const CHORD_TASK_STEPS = Object.freeze([
  ['choose', 'Kiezen'],
  ['suggest', 'Voorstellen'],
  ['grips', 'Grepen'],
  ['compare', 'Vergelijken'],
  ['apply', 'Toepassen'],
]);

const preferenceKey = 'guitarist.chords.calm';

function storedCalm(storage) {
  try {
    return (storage ?? globalThis.localStorage)?.getItem(preferenceKey) === 'on';
  } catch {
    return false;
  }
}

export function createChordTaskState(storage) {
  let context,
    phase = 'choose',
    calm = storedCalm(storage),
    more = false,
    comparing = 'grips';
  return {
    sync(key, hasChord) {
      if (key === context) return;
      context = key;
      phase = hasChord ? 'suggest' : 'choose';
    },
    get phase() {
      return phase;
    },
    get calm() {
      return calm;
    },
    get more() {
      return more;
    },
    get showGrips() {
      return !calm || ['grips', 'apply'].includes(phase) || (phase === 'compare' && comparing === 'grips');
    },
    get showSuggestions() {
      return !calm || ['choose', 'suggest'].includes(phase) || (phase === 'compare' && comparing === 'suggest');
    },
    move(next, source = 'grips') {
      if (CHORD_TASK_STEPS.some(([id]) => id === next)) phase = next;
      if (next === 'compare') comparing = source;
    },
    toggleMore() {
      more = !more;
    },
    toggleCalm() {
      calm = !calm;
      more = false;
      try {
        (storage ?? globalThis.localStorage)?.setItem(preferenceKey, calm ? 'on' : 'off');
      } catch {
        /* The preference remains usable for the current session. */
      }
    },
  };
}
