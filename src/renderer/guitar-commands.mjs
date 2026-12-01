import { CHORD_WORKFLOW_STEPS } from '../chord-workflow.mjs';
import { openHarmonyPalette } from '../harmony-workbench.mjs';
import { instrumentDefinition } from '../instruments.mjs';
import { mixedChordPreferences, updateChordPreferences } from '../workspace-model.mjs';

export const guitarCommands = [
  {
    prefixes: ['harmony-tool:'],
    allowWhileBusy: true,
    run: ({ openHarmonyTool, state }, name, control) => {
      openHarmonyTool(name.slice(13), {
        inRibbon: state.ribbonTab === 'chords' && Boolean(control?.closest?.('#edit-side-panel')),
      });
    },
  },
  {
    prefixes: ['harmony-group:'],
    allowWhileBusy: true,
    run: ({ $, currentHarmonyContext, docking, openHarmonyTool, showRibbonEditor, state }, name, control) => {
      const mount =
        state.ribbonTab === 'chords' && control?.closest?.('#ribbon-tools') ? $('#ribbon-inline-editor') : null;
      openHarmonyPalette(name.slice(14), currentHarmonyContext(), {
        open: (id) => openHarmonyTool(id, { inRibbon: Boolean(mount) }),
        ...(mount ? { show: (editor) => showRibbonEditor(editor, mount) } : {}),
        close: () => docking.rendered(),
      });
    },
  },
  {
    prefixes: ['harmony-select:'],
    allowWhileBusy: true,
    run: ({ render, state }, name) => {
      state.selectionMode = name.endsWith('notes') ? 'auto' : 'chords';
      state.ribbonTab = 'chords';
      state.inspector = 'guitar';
      render();
    },
  },
  {
    ids: ['progression:all-grips'],
    run: ({ openProgression }) => {
      openProgression('cards', { whole: true, showGrips: true });
    },
  },
  {
    prefixes: ['chord-step:'],
    run: ({ openProgression }, name) => {
      const step = name.slice(11);
      if (CHORD_WORKFLOW_STEPS.some(([id]) => id === step)) openProgression('cards', { step });
    },
  },
  {
    prefixes: ['progression:'],
    run: ({ openProgression }, name) => {
      openProgression(name === 'progression:choose' ? undefined : name.slice(12));
    },
  },
  {
    ids: ['selection-inversions'],
    run: ({ setOptions, state }) => {
      const chords = state.edited.part.chords.filter((row) => state.selection.includes(row.beat));
      if (chords.length) {
        setOptions({
          harmonyOverrides: updateChordPreferences(state.settings.harmonyOverrides, state.selection, {
            inversions: mixedChordPreferences(state.settings, chords).inversions !== true,
          }),
        });
      }
    },
  },
  {
    prefixes: ['neck-position:'],
    run: ({ changeNeckPosition }, name, control) => {
      const value = name.split(':')[1];
      changeNeckPosition(value === 'auto' ? 'auto' : Number(value), control?.dataset.neckScope);
    },
  },
  {
    prefixes: ['guitar-scope:'],
    run: ({ render, state }, name) => {
      state.guitarScope = name.split(':')[1];
      state.inspector = 'guitar';
      state.panelOpen = true;
      render();
    },
  },
  {
    prefixes: ['guitar-preset:'],
    run: ({ notify, setOptions }, name) => {
      setOptions({ mode: 'accompaniment', family: name.split(':')[1] });
      notify('Akkoordbegeleiding aangepast. Lokale uitzonderingen blijven behouden.');
    },
  },
  {
    ids: ['fingers-reset'],
    run: ({ setOptions, state }) => {
      if (!(state.selection.length === 1)) return;
      setOptions(
        {
          fingeringOverrides: (state.settings.fingeringOverrides ?? []).filter(
            (row) => row.beat !== state.selection[0],
          ),
        },
        { layoutOnly: true },
      );
    },
  },
  {
    ids: ['enable-accompaniment'],
    run: ({ setOptions }) => {
      setOptions({ mode: 'accompaniment' });
    },
  },
  {
    ids: ['arrange-selected-range'],
    run: ({ notify, setOptions, state }) => {
      if (!state.activeSelection) return;
      const grid = state.edited.score.measures;
      setOptions({
        range: {
          startBeat: grid[state.activeSelection.first].start,
          endBeat: grid[state.activeSelection.last].start + grid[state.activeSelection.last].length,
        },
      });
      notify('De speelwijze geldt nu alleen voor de geselecteerde passage.');
    },
  },
  {
    ids: ['arrange-whole'],
    run: ({ notify, setOptions }) => {
      setOptions({ range: null });
      notify('De speelwijze geldt weer voor de hele partij.');
    },
  },
  {
    ids: ['local-reset'],
    run: ({ notify, setOptions, state }) => {
      setOptions({
        harmonyOverrides: updateChordPreferences(state.settings.harmonyOverrides, state.selection, {
          family: null,
          neckPosition: null,
          inversions: null,
        }),
      });
      notify('Selectie volgt de algemene voorkeur.');
    },
  },
  {
    ids: ['chord-build'],
    run: async ({ chordBuilderTool }) => {
      await chordBuilderTool();
    },
  },
  {
    ids: ['smart-chords'],
    run: async ({ smartChords }) => {
      await smartChords();
    },
  },
  {
    ids: ['theory-scales', 'theory-modulation'],
    run: async ({ theoryTool }, name) => {
      await theoryTool(name.split('-')[1]);
    },
  },
  {
    ids: ['composer-open'],
    run: ({ openComposer, openProgression, state }) => {
      if (state.activeSelection && instrumentDefinition(state.edited.part, state.settings).guitarCapable)
        openProgression('cards');
      else openComposer();
    },
  },
  {
    ids: ['walkdown-pick', 'walkdown-clear'],
    run: ({ $, get, render, state }, name) => {
      const form = $('#walkdown-search');
      state.walkdownPick = name === 'walkdown-pick' && !state.walkdownPick;
      state.walkdownAnchor = null;
      state.walkdownDraft = state.walkdownPick
        ? {
            basis: form ? get(form, 'walkdownBasis') : 'both',
            genre: form ? get(form, 'walkdownGenre') : state.settings.walkdownGenre,
          }
        : null;
      if (name === 'walkdown-clear') state.walkdownSearch = null;
      render();
    },
  },
  {
    prefixes: ['walkdown:'],
    run: async ({ showWalkdown }, name) => {
      await showWalkdown(Number(name.split(':')[1]));
    },
  },
];
