import { monitoredPracticeMix } from '../practice-mix.mjs';
import { CLICK_OFFSET_MS, readManualHits, summarizeAttempts } from '../practice.mjs';
import { beatGrid, manualHitsFromGrid } from '../workspace-model.mjs';

function refreshMixer({ render }, command) {
  const active = document.activeElement;
  const panel = active?.dataset.action === command ? active.closest('#part-tabs,#tool-panel,#practice-mixer') : null;
  render();
  panel?.querySelector(`[data-action="${CSS.escape(command)}"]`)?.focus({ preventScroll: true });
}

export const practiceCommands = [
  {
    ids: ['compose-tempo-point', 'compose-tempo-ramp', 'compose-tempo-percent', 'compose-count-in'],
    allowWhileBusy: true,
    run: async ({ composeTempoForm }, name) => {
      await composeTempoForm(name.slice(8));
    },
  },
  {
    ids: ['practice-stop'],
    allowWhileBusy: true,
    run: ({ stopPractice }) => {
      stopPractice();
    },
  },
  {
    ids: ['ribbon:practice', 'inspector:practice', 'practice-settings-close'],
    run: ({ $, render, state }, name) => {
      state.practicePanelOpen = name !== 'practice-settings-close' && !state.practicePanelOpen;
      render();
      $(
        state.practicePanelOpen
          ? '#transport-practice-panel [data-action="practice-settings-close"]'
          : '.transport-bar [data-action="ribbon:practice"]',
      )?.focus({ preventScroll: true });
    },
  },
  {
    ids: ['mixer-toggle'],
    run: ({ render, state }) => {
      state.mixerOpen = !state.mixerOpen;
      if (state.mixerOpen) state.ribbonCollapsed = false;
      render();
    },
  },
  {
    prefixes: ['mix-properties:'],
    run: async ({ mixerProperties }, name) => {
      await mixerProperties(decodeURIComponent(name.slice(15)));
    },
  },
  {
    prefixes: ['mix-volume:'],
    run: async ({ partVolume }, name) => {
      await partVolume(decodeURIComponent(name.slice(11)));
    },
  },
  {
    prefixes: ['mix-solo:'],
    run: (services, name) => {
      const { mixerPractice, player, state } = services;
      const id = decodeURIComponent(name.slice(9));
      if (state.soloParts.has(id)) state.soloParts.delete(id);
      else state.soloParts.add(id);
      for (const part of state.score.parts)
        player.changePartMix(part.id, monitoredPracticeMix(mixerPractice(part.id)?.mix, part.id, state.soloParts));
      refreshMixer(services, name);
    },
  },
  {
    prefixes: ['mix-mute:'],
    run: (services, name) => {
      const { mixerPractice, updatePartMix } = services;
      const id = decodeURIComponent(name.slice(9)),
        muted = !mixerPractice(id)?.mix?.muted;
      updatePartMix(id, { muted }, { label: muted ? 'Partij dempen' : 'Partij weer hoorbaar maken' });
      refreshMixer(services, name);
    },
  },
  {
    prefixes: ['repeat-times:'],
    run: ({ setPracticeRepeats }, name) => {
      setPracticeRepeats(name.endsWith(':infinite') ? null : Number(name.slice(13)));
    },
  },
  {
    ids: ['practice-pause'],
    run: async ({ player, state, syncPauseControl }) => {
      if (player.paused) await player.resume();
      else if (await player.pause()) {
        state.playPosition = 'Gepauzeerd';
        for (const position of document.querySelectorAll('#practice-position,#transport-position'))
          position.textContent = state.playPosition;
      }
      syncPauseControl();
    },
  },
  {
    ids: ['click-alignment'],
    run: async ({ $, docking, revealRibbonTask, setRibbon, state }) => {
      state.ribbonExpanded = true;
      revealRibbonTask('tempo:tempo-en-metronoom');
      setRibbon('tempo');
      const field = $('#tool-panel [name="clickOffsetMs"]');
      if (field) {
        field.closest('details').open = true;
        field.focus();
      }
      if (docking.isDetached('tempo')) await docking.command('dock-focus:tempo');
    },
  },
  {
    ids: ['click-alignment-reset'],
    run: ({ $, commitTempoControl }) => {
      const field = $('#tool-panel [name="clickOffsetMs"]');
      if (field) {
        field.value = CLICK_OFFSET_MS.default;
        commitTempoControl(field);
      }
    },
  },
  {
    ids: ['selection-play'],
    run: async ({ render, state, syncSelectionDependents, transportPlay }) => {
      if (state.activeSelection) {
        state.loopLocked = false;
        state.practice.loopLocked = false;
        syncSelectionDependents();
        render();
      }
      await transportPlay();
    },
  },
  {
    prefixes: ['tempo-select:'],
    run: ({ refreshTempoGraph, state }, name) => {
      state.tempoCursor = Number(name.split(':')[1]);
      refreshTempoGraph();
      document.querySelector('[data-action="' + name + '"]')?.focus({ preventScroll: true });
    },
  },
  {
    prefixes: ['tempo-add-at:'],
    run: ({ addTempoPoint }, name) => {
      addTempoPoint(Number(name.split(':')[1]));
    },
  },
  {
    ids: ['transport-play', 'audition-selection'],
    run: async ({ transportPlay }) => {
      await transportPlay();
    },
  },
  {
    ids: ['loop-lock'],
    run: (services) => {
      const { render, setDirty, state, syncSelectionDependents, workspaceSnapshot } = services;
      state.loopLocked = !state.loopLocked;
      state.practice.loopLocked = state.loopLocked;
      syncSelectionDependents();
      services.editHistory?.commit(workspaceSnapshot(), {
        label: state.loopLocked ? 'Oefenbereik vastzetten' : 'Oefenbereik loslaten',
      });
      setDirty(true);
      render();
    },
  },
  {
    ids: ['tempo-add'],
    run: ({ addTempoPoint, state }) => {
      addTempoPoint(state.tempoCursor ?? (state.activeSelection?.first ?? state.measure) + 1);
    },
  },
  {
    prefixes: ['tempo-remove:'],
    run: (services, name) => {
      const { authoredTempoRows, setOptions, state } = services;
      const rows = authoredTempoRows().filter((_, i) => i !== Number(name.split(':')[1]));
      state.practice.tempoEdits = [];
      delete services.practiceDraft.tempoEdits;
      setOptions({ tempoOverrides: rows });
    },
  },
  {
    prefixes: ['tempo-transition:'],
    run: ({ $, commitTempoControl }, name) => {
      const [, index, mode] = name.split(':'),
        row = $(`[data-tempo-row="${Number(index)}"]`);
      const transition = row?.querySelector('[data-tempo-field="transition"]');
      if (transition && ['step', 'linear'].includes(mode) && transition.value !== mode) {
        transition.value = mode;
        for (const choice of row.querySelectorAll('[data-action^="tempo-transition:"]'))
          choice.setAttribute('aria-pressed', String(choice.dataset.action === name));
        commitTempoControl(transition);
      }
    },
  },
  {
    prefixes: ['beat:'],
    run: (services, name) => {
      const { notify, practiceFields, render, setDirty, state, stopPractice, workspaceSnapshot } = services;
      const measure = state.edited.score.measures[state.activeSelection?.first ?? state.measure],
        offset = Number(name.split(':')[1]);
      const current = readManualHits(
        practiceFields().manual ||
          manualHitsFromGrid(
            beatGrid(measure)
              .filter((row) => row.main)
              .map((row) => row.offset),
            measure,
          ),
      );
      const next = current.includes(offset) ? current.filter((value) => value !== offset) : [...current, offset];
      if (!next.length) {
        notify('Kies minstens één aanslag.', true);
        return;
      }
      if (state.playing) stopPractice();
      state.practice.manual = manualHitsFromGrid(next, measure);
      state.practice.mode = 'manual';
      delete services.practiceDraft.manual;
      delete services.practiceDraft.mode;
      services.editHistory?.commit(workspaceSnapshot(), { label: 'Eigen ritme wijzigen' });
      setDirty(true);
      render();
    },
  },
  {
    ids: ['tempo-original'],
    prefixes: ['tempo-percent:'],
    run: (services, name) => {
      const { render, setDirty, state, stopPractice, workspaceSnapshot } = services;
      state.practice.tempoPercent = name === 'tempo-original' ? 100 : Number(name.split(':')[1]);
      delete services.practiceDraft.tempoPercent;
      if (name === 'tempo-original') {
        state.practice.followTempo = true;
        state.practice.bpm = state.edited.score.tempo;
        delete services.practiceDraft.bpm;
      }
      stopPractice();
      services.editHistory?.commit(workspaceSnapshot(), { label: 'Speelsnelheid wijzigen' });
      setDirty(true);
      render();
    },
  },
  {
    ids: ['tempo-countin'],
    run: (services) => {
      const { render, setDirty, state, workspaceSnapshot } = services;
      state.practice.countInBars = (state.practice.countInBars ?? 0) ? 0 : 1;
      services.editHistory?.commit(workspaceSnapshot(), { label: 'Aftellen wijzigen' });
      setDirty(true);
      render();
    },
  },
  {
    ids: ['tempo-click'],
    run: ({ applyMetronome, state }) => {
      applyMetronome(!state.practice.click);
    },
  },
  {
    ids: ['latency-guide'],
    run: async ({ inputGuide }) => {
      await inputGuide();
    },
  },
  {
    ids: ['practice-suggestion'],
    run: (services) => {
      const { selectPracticeRange, setDirty, state, useSelection } = services;
      const hint = summarizeAttempts(state.practice.attempts, { partId: state.edited.part.id }).suggestion;
      if (hint) {
        selectPracticeRange(hint.firstMeasure, hint.lastMeasure);
        state.practice.bpm = hint.bpm;
        state.practice.followTempo = false;
        delete services.practiceDraft.bpm;
        setDirty(true);
        useSelection(
          {
            kind: 'measure',
            first: hint.firstMeasure - 1,
            last: hint.lastMeasure - 1,
            anchor: hint.firstMeasure - 1,
          },
          { inspector: 'practice', scroll: true },
        );
      }
    },
  },
];
