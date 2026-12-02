import { applyToLabel } from '../ui/labels.mjs';
export const CHORD_TASK_STEPS = Object.freeze([
  ['choose', 'Kiezen', 'selection-all'],
  ['suggest', 'Voorstellen', 'next-chord'],
  ['grips', 'Grepen', 'harmony-grip'],
  ['compare', 'Vergelijken', 'harmony-compare'],
  ['apply', 'Toepassen', 'check'],
]);

const preferenceKey = 'guitarist.chords.calm';

const stepRequirements = {
  choose: '',
  suggest: 'Kies eerst een akkoord.',
  grips: 'Vraag eerst akkoordvoorstellen op.',
  compare: 'Kies eerst een greep of akkoordvoorstel.',
  apply: 'Vergelijk eerst het voorstel.',
};

function currentStep({ hasChord, choosing, applied, proposed, canPropose, canGrip, chosen, compared }) {
  if (!hasChord || choosing) return 'choose';
  if (applied) return 'apply';
  if (!proposed || !canPropose) return 'suggest';
  if (canGrip && !chosen) return 'grips';
  return compared ? 'apply' : 'compare';
}

function primaryAction(step, { hasChord, canGrip, proposalName, comparisonIndex, canPropose, scope, applied }) {
  switch (step) {
    case 'choose':
      return hasChord
        ? { action: 'd5-chord:choose-focus', label: 'Kies een akkoord', icon: 'selection-all' }
        : {
            action: 'd5-chord:place:0',
            label: proposalName ? `Kies akkoord ${proposalName}` : 'Kies een akkoord',
            icon: 'plus',
            disabled: !proposalName,
          };
    case 'suggest':
      return {
        action: 'd5-chord:prepare-proposal',
        label: 'Akkoorden voorstellen',
        icon: 'next-chord',
        disabled: !canPropose,
      };
    case 'grips':
      return { action: 'd5-chord:grip-focus', label: 'Greep kiezen', icon: 'harmony-grip' };
    case 'compare':
      return canGrip
        ? { action: 'd5-chord:compare-grip', label: 'Vergelijk greep', icon: 'harmony-compare' }
        : {
            action: `d5-chord:hear-next:${comparisonIndex ?? 0}`,
            label: 'Vergelijk akkoordvoorstel',
            icon: 'harmony-compare',
          };
    default:
      return {
        action: canGrip ? 'd5-chord:apply-grip' : `d5-chord:place:${comparisonIndex ?? 0}`,
        label: applied ? `Toegepast op ${scope}` : applyToLabel(scope),
        icon: 'check',
        disabled: applied,
      };
  }
}

export function deriveChordTask(facts) {
  const current = currentStep(facts);
  const index = CHORD_TASK_STEPS.findIndex(([id]) => id === current);
  const steps = CHORD_TASK_STEPS.map(([id, label, icon], position) => {
    const available = id !== 'grips' || facts.canGrip;
    const state = id === current ? 'current' : available && position < index ? 'done' : 'disabled';
    const reason = available ? stepRequirements[id] : 'Deze selectie biedt geen greepvoorstellen.';
    return { id, label, icon, state, reason: state === 'disabled' ? reason : '' };
  });
  const primary = primaryAction(current, facts);
  const next = primary.disabled
    ? null
    : (CHORD_TASK_STEPS.slice(index + 1).find(([id]) => id !== 'grips' || facts.canGrip)?.[0] ?? null);
  const inGripFlow = facts.canGrip && ['grips', 'compare', 'apply'].includes(current);
  return {
    current,
    next,
    primary: { ...primary, step: current },
    steps,
    showGrips: !facts.calm || inGripFlow,
    showSuggestions: !facts.calm || !inGripFlow,
  };
}

function storedCalm(storage) {
  try {
    return (storage ?? globalThis.localStorage)?.getItem(preferenceKey) === 'on';
  } catch {
    return false;
  }
}

export function createChordTaskState(storage) {
  let calm = storedCalm(storage),
    more = false;
  return {
    get calm() {
      return calm;
    },
    get more() {
      return more;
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
