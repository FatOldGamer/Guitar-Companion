import {
  builderToText,
  chordDurationBeats,
  insertBuilderBar,
  insertBuilderChord,
  moveBuilderBar,
  moveBuilderChord,
  removeBuilderBar,
  removeBuilderChord,
  splitBuilderChord,
  updateBuilderChord,
} from '../chord-builder-model.mjs';
import { compositionToText } from '../composition-model.mjs';
import { planPractice } from '../practice.mjs';
import { openStrummingEditor } from '../strumming-ui.mjs';

export const composerCommands = [
  {
    ids: ['builder-cancel'],
    run: async ({
      commitComposition,
      confirmBuilderLeave,
      hasPart,
      render,
      setDirty,
      state,
      stopPractice,
      workspaceSaveTitle,
    }) => {
      if (!(await confirmBuilderLeave())) return;
      const b = state.builder,
        saved = b?.fromWorkspace ? b.savedMaterial : null;
      stopPractice();
      state.builder = null;
      if (hasPart()) {
        state.view = 'edit';
        state.ribbonTab = 'compose';
        state.inspector = 'measure';
      }
      if (saved) {
        commitComposition(saved.score, saved.settings, saved.practice, 'Bewaard akkoordschema toepassen', {
          partStates: saved.partStates,
        });
        state.projectFileId = b.projectFileId;
        state.projectName = workspaceSaveTitle();
        state.isExample = false;
      }
      setDirty(saved ? false : state.dirty);
      render();
    },
  },
  {
    prefixes: ['builder-mode:'],
    run: ({ notify, render, state }, name) => {
      const b = state.builder,
        mode = name.split(':')[1];
      if (mode === b.mode) return;
      if (mode === 'cards' && b.textError) {
        notify('Herstel de tekst eerst: ' + b.textError, true);
        return;
      }
      b.mode = mode;
      if (mode === 'text') b.textDraft = b.fromWorkspace ? compositionToText(b.model) : builderToText(b.model);
      render();
    },
  },
  {
    ids: ['builder-undo', 'builder-redo'],
    run: ({ composerHistory }, name) => {
      composerHistory(name.split('-')[1]);
    },
  },
  {
    ids: ['builder-stop'],
    run: ({ stopPractice }) => {
      stopPractice();
    },
  },
  {
    ids: ['builder-rhythm'],
    run: async ({ distributeBuilderRhythm }) => {
      await distributeBuilderRhythm();
    },
  },
  {
    prefixes: ['builder-duration:'],
    run: async ({ chooseBuilderDuration }, name) => {
      const [, bi, ci] = name.split(':').map(Number);
      await chooseBuilderDuration(bi, ci);
    },
  },
  {
    prefixes: ['builder-strumming:'],
    run: async ({ $, mutateBuilder, state }, name) => {
      const [, bi, ci] = name.split(':').map(Number),
        row = state.builder.model.bars[bi],
        chord = row.chords[ci];
      const at = row.chords.slice(0, ci).reduce((sum, item) => sum + chordDurationBeats(item.duration), 0);
      const result = await openStrummingEditor({
        symbol: chord.symbol,
        duration: chordDurationBeats(chord.duration),
        at,
        meter: row.meter,
        measure: `Maat ${bi + 1}`,
        pattern: chord.strumming,
      });
      if (result)
        mutateBuilder(
          (model) => updateBuilderChord(model, bi, ci, { strumming: result.pattern }),
          'Aanslagpatroon aanpassen',
        );
      $("[data-action='" + name + "']")?.focus({ preventScroll: true });
    },
  },
  {
    ids: ['builder-add'],
    run: ({ mutateBuilder }) => {
      mutateBuilder((m) => insertBuilderBar(m));
    },
  },
  {
    prefixes: ['builder-remove:'],
    run: ({ mutateBuilder }, name) => {
      mutateBuilder((m) => removeBuilderBar(m, Number(name.split(':')[1])));
    },
  },
  {
    prefixes: ['builder-left:', 'builder-right:'],
    run: ({ mutateBuilder }, name) => {
      const index = Number(name.split(':')[1]);
      mutateBuilder((m) => moveBuilderBar(m, index, index + (name.startsWith('builder-left') ? -1 : 1)));
    },
  },
  {
    prefixes: ['builder-chord-add:'],
    run: ({ mutateBuilder }, name) => {
      const bi = Number(name.split(':')[1]);
      mutateBuilder((m) =>
        m.bars[bi].chords.length
          ? splitBuilderChord(m, bi, m.bars[bi].chords.length - 1, 'C')
          : insertBuilderChord(m, bi, 0, { symbol: 'C', duration: (m.bars[bi].meter[0] * 4) / m.bars[bi].meter[1] }),
      );
    },
  },
  {
    prefixes: ['builder-chord-remove:'],
    run: ({ mutateBuilder }, name) => {
      const [, bi, ci] = name.split(':').map(Number);
      mutateBuilder((m) => removeBuilderChord(m, bi, ci));
    },
  },
  {
    prefixes: ['builder-chord-left:', 'builder-chord-right:'],
    run: ({ mutateBuilder }, name) => {
      const [, bi, ci] = name.split(':').map(Number);
      mutateBuilder((m) => moveBuilderChord(m, bi, ci, bi, ci + (name.startsWith('builder-chord-left') ? -1 : 1)));
    },
  },
  {
    ids: ['builder-listen'],
    run: async ({ builderArrangement, player, state }) => {
      if (state.builder?.valid) await player.start(planPractice(builderArrangement()), { click: false, backing: true });
    },
  },
];
