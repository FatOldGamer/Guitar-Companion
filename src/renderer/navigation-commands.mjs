export const navigationCommands = [
  {
    ids: ['notice-dismiss'],
    allowWhileBusy: true,
    run: ({ dismissNotice }) => {
      dismissNotice();
    },
  },
  {
    ids: ['analysis-toggle'],
    allowWhileBusy: true,
    run: ({ render, state }) => {
      state.analysisVisible = !state.analysisVisible;
      render();
    },
  },
  {
    ids: ['score-theory'],
    allowWhileBusy: true,
    run: ({ inspectScoreTheory }, _name, control) => {
      inspectScoreTheory(control);
    },
  },
  {
    ids: ['show-target'],
    allowWhileBusy: true,
    run: ({ $, scrollToMeasure, state }) => {
      const index = state.activeSelection?.first;
      if (index != null) {
        scrollToMeasure(index);
        $('#music-sheet')?.focus({ preventScroll: true });
      }
    },
  },
  {
    ids: ['c-focus-score'],
    allowWhileBusy: true,
    run: ({ $, state }) => {
      if (state.compactPane && matchMedia('(max-width:899px)').matches) {
        state.compactPane = false;
        $('.workspace-body')?.removeAttribute('data-c-pane-open');
      }
      $('#music-sheet')?.focus({ preventScroll: true });
    },
  },
  {
    ids: ['c-keyboard-help'],
    allowWhileBusy: true,
    run: async ({ openRibbonHelp }) => {
      await openRibbonHelp();
    },
  },
  {
    ids: ['c-search-all'],
    allowWhileBusy: true,
    run: async ({ openGlobalRibbonSearch }) => {
      await openGlobalRibbonSearch();
    },
  },
  {
    ids: ['c-command-list'],
    allowWhileBusy: true,
    run: ({ $, render, setRibbonPreference, state }) => {
      state.commandList = !state.commandList;
      setRibbonPreference('display', state.commandList ? 'list' : 'raster');
      render();
      $('#ribbon-tools [data-action="c-command-list"]')?.focus({ preventScroll: true });
    },
  },
  {
    ids: ['edit-history'],
    allowWhileBusy: true,
    run: async (services) => {
      const { dialog, escape, notify, restoreWorkspace } = services;
      const labels = services.editHistory?.undoLabels ?? [];
      if (!labels.length) return;
      const selected = await dialog({
        title: 'Bewerkingsgeschiedenis',
        body: `<p>Kies een bewerking om die en de latere stappen ongedaan te maken.</p><ol class="c-history-list">${labels.map((label, index) => `<li><button class="button" type="submit" value="${index + 1}">${escape(label)}</button></li>`).join('')}</ol>`,
        buttons: [['cancel', 'Sluiten']],
      });
      if (selected) {
        const restored = services.editHistory.undo(Number(selected.result));
        if (restored) {
          restoreWorkspace(restored);
          notify('Hersteld tot vóór ' + labels[Number(selected.result) - 1]);
        }
      }
    },
  },
  {
    prefixes: ['dock-'],
    allowWhileBusy: true,
    run: async ({ docking }, name) => {
      await docking.command(name);
    },
  },
  {
    ids: ['toggle-ribbon'],
    allowWhileBusy: true,
    run: ({ render, state }) => {
      state.ribbonCollapsed = !state.ribbonCollapsed;
      render();
    },
  },
  {
    prefixes: ['selection-mode:'],
    run: ({ render, setRibbon, state }, name) => {
      const mode = name.split(':')[1];
      if (mode === 'measures') {
        state.selectionMode = 'measures';
        render();
      } else setRibbon(mode === 'chords' ? 'chords' : 'compose');
    },
  },
  {
    prefixes: ['mode:'],
    run: ({ changeView }, name) => {
      const mode = name.split(':')[1];
      changeView(mode === 'layout' ? 'output' : mode);
    },
  },
  {
    prefixes: ['inspector:'],
    run: ({ render, revealRibbonTask, state }, name) => {
      const key = name.split(':')[1];
      state.inspector = key;
      state.ribbonTab =
        {
          guitar: 'chords',
          walkdowns: 'chords',
          measure: 'compose',
          tempo: 'tempo',
          layout: 'layout',
          export: 'output',
          source: 'files',
          view: 'view',
        }[key] ?? state.ribbonTab;
      if (key === 'source' || key === 'export') {
        revealRibbonTask(key === 'source' ? 'files:bron' : 'output:exporteren');
        if (key === 'export' && state.exports.length) revealRibbonTask('output:uitvoerbestanden');
        state.ribbonCollapsed = false;
        state.practicePanelOpen = false;
        state.mixerOpen = false;
      }
      if (key === 'measure' && state.activeSelection?.kind === 'chord' && state.selection.length === 1) {
        const row = state.edited.part.chords.find((row) => row.beat === state.selection[0]);
        if (row) state.sheetItem = { kind: 'chord', id: row.editId };
      }
      state.panelOpen = true;
      render();
    },
  },
  {
    ids: ['ribbon-more'],
    run: ({ render, state }) => {
      state.ribbonExpanded = !state.ribbonExpanded;
      state.panelOpen = true;
      render();
    },
  },
  {
    ids: ['toggle-inspector'],
    run: ({ render, state }) => {
      state.panelOpen = !state.panelOpen;
      render();
    },
  },
  {
    ids: ['select-all'],
    run: ({ state, useSelection }) => {
      useSelection(
        { kind: 'measure', first: 0, last: state.edited.score.measures.length - 1, anchor: 0 },
        {
          inspector:
            state.ribbonTab === 'chords' ? 'guitar' : state.ribbonTab === 'compose' ? 'measure' : state.inspector,
        },
      );
    },
  },
  {
    ids: ['toggle-outline'],
    run: ({ render, state }) => {
      state.outlineOpen = !state.outlineOpen;
      render();
    },
  },
  {
    ids: ['show-workspace-windows'],
    run: ({ $, revealRibbonTask, setRibbon }) => {
      revealRibbonTask('view:werkruimte');
      setRibbon('view');
      $('#ribbon-tools details[data-ribbon-task="view:werkruimte"] summary')?.focus();
    },
  },
  {
    prefixes: ['ribbon:'],
    run: ({ revealRibbonTask, setRibbon }, name, control) => {
      if (name === 'ribbon:tempo' && control?.closest('#practice-side-panel'))
        revealRibbonTask('tempo:tempo-en-metronoom');
      setRibbon(name.split(':')[1]);
    },
  },
  {
    prefixes: ['section:'],
    run: ({ useSelection }, name) => {
      const [, first, last] = name.split(':').map(Number);
      useSelection({ kind: 'measure', first, last, anchor: first }, { scroll: true });
    },
  },
  {
    prefixes: ['view:'],
    run: async ({ changeView, manageParts, practiceFromSheet, setRibbon, state }, name, control) => {
      if (name === 'view:music') {
        state.view = 'edit';
        setRibbon('files');
        return;
      }
      if (name === 'view:parts' && !state.pending) {
        await manageParts();
        return;
      }
      if (name === 'view:practice' && state.view === 'output' && control?.closest('.work-actions')) practiceFromSheet();
      changeView(name.split(':')[1]);
    },
  },
  {
    ids: ['resume-current'],
    run: ({ changeView }) => {
      changeView('edit');
    },
  },
  {
    ids: ['undo', 'redo'],
    run: (services, name) => {
      const { notify, restoreWorkspace } = services;
      const label = name === 'undo' ? services.editHistory?.undoLabel : services.editHistory?.redoLabel;
      const restored = services.editHistory?.[name]();
      if (restored) {
        restoreWorkspace(restored);
        notify((name === 'undo' ? 'Ongedaan: ' : 'Opnieuw: ') + label);
      }
    },
  },
  {
    ids: ['clear-selection'],
    run: ({ clearKeyboardSelection }) => {
      clearKeyboardSelection();
    },
  },
];
