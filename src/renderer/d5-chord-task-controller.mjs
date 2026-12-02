import { deriveChordTask } from './d5-chord-task-state.mjs';
import { chordNotes } from './d5-chord-model.mjs';

export function currentChordTask({ model, options, selected, target, suggestions }, { draft, task }) {
  const canGrip = options.candidates.length > 0;
  const proposedChord = target ? suggestions[0] : null;
  const scope = canGrip
    ? draft.matching
      ? `${model.chords.filter(({ chord }) => chord.symbol === model.active.chord.symbol).length} gelijke inzetten`
      : `maat ${model.active.measure}`
    : target
      ? `maat ${target.measure}`
      : 'het blad';
  return deriveChordTask({
    hasChord: Boolean(model.active),
    choosing: draft.choosing,
    applied: Boolean(options.pinned && !draft.revising),
    proposed: Boolean(draft.proposal),
    canGrip,
    canPropose: canGrip || Boolean(proposedChord),
    chosen: Boolean(draft.grip && selected?.id === draft.grip),
    compared: canGrip
      ? Boolean(draft.grip && draft.comparedGrip === draft.grip)
      : Number.isInteger(draft.comparedSuggestion),
    proposalName: proposedChord?.symbol,
    comparisonIndex: draft.comparedSuggestion,
    scope,
    calm: task.calm,
  });
}

export function prepareChordProposal(draft, { options, suggestions }) {
  draft.proposal = {
    chords: suggestions.map(({ symbol }) => symbol),
    grips: options.candidates.map(({ id }) => id),
  };
  draft.revising = true;
}

function reviewStep(ui, snapshot, step, render, focus) {
  if (!snapshot.task.steps.some(({ id, state }) => id === step && state === 'done')) return;
  const draft = ui.draft;
  draft.revising = true;
  draft.choosing = step === 'choose';
  draft.proposal = undefined;
  if (step === 'grips' || step === 'compare') prepareChordProposal(draft, snapshot);
  draft.grip = step === 'compare' ? snapshot.selected?.id : undefined;
  draft.comparedGrip = undefined;
  draft.comparedSuggestion = undefined;
  render();
  focus('[data-chord-primary-step]');
}

export function chordTaskCommands(ui, { render, focus, audition, auditionOptions }) {
  return [
    [
      'calm',
      () => {
        ui.task.toggleCalm();
        render();
      },
    ],
    [
      'more',
      () => {
        ui.task.toggleMore();
        render();
      },
    ],
    [
      'prepare-proposal',
      (snapshot) => {
        if (snapshot.task.current !== 'suggest' || snapshot.task.primary.disabled) return;
        prepareChordProposal(ui.draft, snapshot);
        render();
        focus('[data-chord-primary-step]');
      },
    ],
    ['review-step', (snapshot, step) => reviewStep(ui, snapshot, step, render, focus)],
    ['choose-focus', () => focus('.d5-chord-cell[aria-pressed="true"]')],
    ['grip-focus', () => focus('.d5-voicings .d5-chord-grip')],
    ['compare-grip', (snapshot) => compareGrip(ui, snapshot, audition, auditionOptions, render, focus)],
  ];
}

async function compareGrip(ui, snapshot, audition, auditionOptions, render, focus) {
  const { data, model, selected, symbol } = snapshot;
  if (snapshot.task.current !== 'compare' || !selected || !model.active) return;
  const draft = ui.draft;
  const { chord } = model.active;
  const source = data.edited.part.notes.filter(({ beat }) => Math.abs(beat - chord.beat) < 1e-7);
  const original = source.length
    ? source.map((note) => ({ ...note, beat: 0, duration: 2 }))
    : chordNotes([chord.symbol]);
  const proposal = selected.notes.map((note) => ({ ...note, beat: 2, duration: 2 }));
  await audition([...original, ...proposal], auditionOptions(snapshot, `${symbol} · origineel en greep`));
  if (draft !== ui.draft || draft.grip !== selected.id) return;
  draft.comparedGrip = selected.id;
  render();
  focus('[data-chord-primary-step]');
}

export async function hearChordContinuation(ui, snapshot, argument, hear, render, focus) {
  const index = Number(argument);
  const option = snapshot.suggestions[index];
  if (!option) return;
  const draft = ui.draft;
  await hear(snapshot, [snapshot.model.active?.chord.symbol, option.symbol].filter(Boolean));
  if (draft !== ui.draft || snapshot.options.candidates.length || !snapshot.model.active || !snapshot.target) return;
  prepareChordProposal(draft, snapshot);
  draft.comparedSuggestion = index;
  render();
  focus('[data-chord-primary-step]');
}

export async function chooseChordGrip(ui, snapshot, index, { audition, auditionOptions, render, focus }) {
  const candidate = snapshot.options.candidates[index];
  if (!candidate) return;
  ui.draft.grip = candidate.id;
  ui.draft.choosing = false;
  prepareChordProposal(ui.draft, snapshot);
  ui.draft.comparedGrip = undefined;
  render();
  focus('[data-chord-primary-step]');
  await audition(
    candidate.notes.map((note) => ({ ...note, beat: 0, duration: 2 })),
    auditionOptions(snapshot, snapshot.symbol),
  );
}
