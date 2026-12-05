import { updateNotePitchOverrides } from '../arrangement.mjs';
import { duplicateArrangedCompositionMeasures } from '../composition-session.mjs';
import { staffClefAt } from '../staff-clefs.mjs';

export const notationCommands = [
  {
    ids: ['composition-inline-close'],
    allowWhileBusy: true,
    run: ({ closeCompositionInput }) => {
      closeCompositionInput();
    },
  },
  {
    prefixes: ['composition-tool:'],
    allowWhileBusy: true,
    run: async ({ runCompositionTool }, name) => {
      await runCompositionTool(name.slice(17));
    },
  },
  {
    ids: ['compose-staff-clef'],
    allowWhileBusy: true,
    run: async ({ openStaffClefEditor }) => {
      await openStaffClefEditor();
    },
  },
  {
    ids: ['compose-insert-note', 'compose-transpose', 'compose-tuplet', 'compose-key', 'compose-navigation'],
    allowWhileBusy: true,
    run: async ({ compositionDialog }, name) => {
      await compositionDialog(name);
    },
  },
  {
    ids: ['compose-duplicate-measures'],
    allowWhileBusy: true,
    run: ({ commitComposition, state, useSelection }) => {
      const range = state.activeSelection;
      if (!range) return;
      const result = duplicateArrangedCompositionMeasures(
        state.score,
        state.partId,
        state.edited,
        state.settings,
        state.practice,
        Array.from({ length: range.last - range.first + 1 }, (_, i) => range.first + i),
      );
      commitComposition(result.score, result.settings, result.practice, result.label);
      useSelection(
        {
          kind: 'measure',
          first: result.measureIndices[0],
          last: result.measureIndices.at(-1),
          anchor: result.measureIndices[0],
        },
        { inspector: 'measure' },
      );
    },
  },
  {
    ids: ['composition-select-all-notes'],
    allowWhileBusy: true,
    run: ({ $, selectScoreNotes, state }) => {
      selectScoreNotes(state.edited.part.notes);
      $('#music-sheet')?.focus({ preventScroll: true });
    },
  },
  {
    ids: ['first-note'],
    run: async ({ noteEntry, setOptions, state }) => {
      const kind = state.settings.notation === 'tab' ? 'tab' : 'staff',
        beat = state.edited.score.measures[0].start;
      if (state.settings.notation === 'chords') setOptions({ notation: 'staff' }, { layoutOnly: true });
      const clef = staffClefAt(state.edited.part, state.edited.score.measures, state.settings, 1, beat).clef;
      noteEntry.select({ kind, beat, clef, string: 1 });
      noteEntry.handleKey({ key: kind === 'tab' ? '0' : '1' });
      await noteEntry.idle();
    },
  },
  {
    ids: ['entry-add', 'entry-delete'],
    run: async ({ noteEntry, runNoteOperation, selectedNotes }, name) => {
      if (name === 'entry-delete' && selectedNotes().length) {
        runNoteOperation({ type: 'delete-notes', explicitRest: true });
        return;
      }
      if (name === 'entry-add' && noteEntry.cursor?.kind !== 'staff') return;
      noteEntry.handleKey({ key: name === 'entry-add' ? '1' : 'Delete', preventDefault() {}, stopPropagation() {} });
      await noteEntry.idle();
    },
  },
  {
    ids: ['selected-text-edit'],
    run: async ({ editMeasureField }) => {
      await editMeasureField('text');
    },
  },
  {
    ids: ['manual-score-entry'],
    run: async ({ openManualNotes }) => {
      await openManualNotes();
    },
  },
  {
    ids: ['entry-drum-assign'],
    run: ({ runNoteOperation, state }) => {
      runNoteOperation({
        type: 'set-note-pitch',
        midi: state.settings.entryDrumPitch ?? state.edited.part.defaultDrumPitch ?? 38,
      });
    },
  },
  {
    prefixes: ['notes-step:'],
    run: ({ selectedNoteIds, selectedNotes, setOptions, state }, name) => {
      const amount = Number(name.split(':')[1]),
        ids = selectedNoteIds();
      let overrides = state.settings.noteOverrides || [];
      const done = new Set();
      for (const note of selectedNotes()) {
        const group = note.pitchEditIds || [note.editId];
        if (group.some((id) => done.has(id))) continue;
        overrides = updateNotePitchOverrides(note, overrides, note.midi + amount);
        group.forEach((id) => done.add(id));
      }
      if (ids.length) setOptions({ noteOverrides: overrides });
    },
  },
  {
    ids: ['notes-expression-reset'],
    run: ({ selectedNoteIds, setOptions, state }) => {
      const ids = new Set(selectedNoteIds());
      setOptions({
        expressionOverrides: (state.settings.expressionOverrides || []).filter((row) => !ids.has(row.id)),
      });
    },
  },
  {
    prefixes: ['notes-'],
    run: async ({ noteChoices }, name) => {
      await noteChoices(name.slice(6));
    },
  },
  {
    prefixes: ['compose-mark:'],
    run: ({ markMeasures }, name) => {
      markMeasures(name.split(':')[1]);
    },
  },
  {
    prefixes: ['compose-field:'],
    run: async ({ editMeasureField }, name) => {
      await editMeasureField(name.split(':')[1]);
    },
  },
  {
    ids: ['compose-delete-measures'],
    run: async ({ deleteSelectedMeasures }) => {
      await deleteSelectedMeasures();
    },
  },
  {
    ids: ['compose-meter'],
    run: async ({ editSelectedMeter }) => {
      await editSelectedMeter();
    },
  },
  {
    ids: ['compose-add-measure', 'compose-add-measure-before'],
    run: ({ insertSelectedMeasure }, name) => {
      insertSelectedMeasure({ before: name === 'compose-add-measure-before' });
    },
  },
  {
    ids: ['compose-clear-measure-content'],
    run: ({ clearSelectedMeasureContent }) => clearSelectedMeasureContent(),
  },
  {
    prefixes: ['note-step:'],
    run: ({ $, changeNotePitch, selectedSheetItem }, name) => {
      const row = selectedSheetItem();
      if (row && changeNotePitch(row.midi + Number(name.split(':')[1]))) {
        $(`[data-action="${name}"]`)?.focus({ preventScroll: true });
      }
    },
  },
  {
    ids: ['sheet-item-reset'],
    run: ({ resetSheetItem }) => {
      resetSheetItem();
    },
  },
  {
    ids: ['measure-reset'],
    run: ({ $, notify, updateMeasureSpan }) => {
      if (updateMeasureSpan($('[data-form="measure-markup"]'), { reset: true })) notify('Bronmarkeringen hersteld.');
    },
  },
];
