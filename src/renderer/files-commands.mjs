import { createChordBuilder } from '../chord-builder-model.mjs';
import { switchWorkspacePart } from '../parts-workspace.mjs';
import { inspectEdition } from '../sources.mjs';

export const filesCommands = [
  {
    ids: ['cancel'],
    allowWhileBusy: true,
    run: ({ api, state, updateTaskProgress }) => {
      if (state.busy) {
        state.busy.status = 'Annuleren en tijdelijke bestanden opruimen…';
        state.busy.controller.abort();
        updateTaskProgress();
      }
      api?.cancelRecognition().catch(() => {});
    },
  },
  {
    ids: ['import-error-close'],
    allowWhileBusy: true,
    run: ({ render, state }) => {
      state.importFailure = null;
      render();
    },
  },
  {
    ids: ['import-retry'],
    allowWhileBusy: true,
    run: async ({ render, state }) => {
      state.importFailure = null;
      render();
      await state.retryImport?.();
    },
  },
  {
    ids: ['new-score'],
    run: async ({ newEmptyWorkspace }) => {
      await newEmptyWorkspace();
    },
  },
  {
    ids: ['library-close'],
    run: ({ render, state }) => {
      state.pending = null;
      state.view = 'edit';
      state.importMode = null;
      render();
    },
  },
  {
    ids: ['library-search', 'library-recent'],
    run: ({ $, render, state }, name) => {
      state.homeRoute = name === 'library-recent' ? 'recent' : 'search';
      state.view = 'music';
      render();
      if (name === 'library-search') $('#search-title')?.focus();
    },
  },
  {
    ids: ['parts-manager'],
    run: async ({ manageParts }) => {
      await manageParts();
    },
  },
  {
    ids: ['part-add'],
    run: async ({ configurePart }) => {
      await configurePart();
    },
  },
  {
    ids: ['ensemble-view'],
    run: (services) => {
      const { render, scrollToMeasure, state } = services;
      if (state.score.parts.length < 2 || state.sheetView === 'ensemble') return;
      state.sheetView = 'ensemble';
      render();
      if (!services.playbackFrame) scrollToMeasure(state.measure);
    },
  },
  {
    prefixes: ['part-switch:'],
    run: ({ adoptPartsWorkspace, render, state, workspaceDocument }, name) => {
      const id = decodeURIComponent(name.slice(12));
      const wasEnsemble = state.sheetView === 'ensemble';
      state.sheetView = 'part';
      if (wasEnsemble && id === state.partId) {
        render();
        return;
      }
      adoptPartsWorkspace(switchWorkspacePart(workspaceDocument(), id), { changed: false });
    },
  },
  {
    ids: ['part-export'],
    run: async ({ saveCurrentPart }) => {
      await saveCurrentPart();
    },
  },
  {
    ids: ['part-source'],
    run: async ({ compareSource }) => {
      await compareSource();
    },
  },
  {
    ids: ['part-import'],
    run: async ({ filePicker, openLocal, state }) => {
      try {
        state.importMode = 'append';
        await openLocal(await filePicker());
      } finally {
        state.importMode = null;
      }
    },
  },
  {
    ids: ['home:search'],
    run: ({ $, render, state }) => {
      state.homeRoute = 'search';
      state.view = 'music';
      render();
      $('#search-title')?.focus();
    },
  },
  {
    prefixes: ['music-website:'],
    run: async ({ $, api, get, notify, state }, name) => {
      const form = $('#search-form');
      const query = [
        ...new Set(
          ['title', 'artist', 'composer', 'version']
            .map((key) => (form ? get(form, key) : state.query[key]))
            .filter(Boolean),
        ),
      ]
        .join(' ')
        .slice(0, 240)
        .trim();
      if (!query) {
        notify('Vul eerst een nummer of artiest in.', true);
        $('#search-title')?.focus();
        return;
      }
      const provider = name.split(':')[1];
      if (api?.openMusicSearch) await api.openMusicSearch({ provider, query });
      else
        window.open(
          (provider === 'songsterr'
            ? 'https://www.songsterr.com/?pattern='
            : 'https://imslp.org/index.php?title=Special:Search&search=') + encodeURIComponent(query),
          '_blank',
          'noopener',
        );
    },
  },
  {
    ids: ['source-compare'],
    run: async ({ compareSource }) => {
      await compareSource();
    },
  },
  {
    prefixes: ['recent-open:'],
    run: async ({ api, openProjectFile, task }, name) => {
      await task(
        async () => {
          const file = await api.openRecentProject({ fileId: name.slice(12) });
          return (await openProjectFile(file)) ? 'Recent project geopend.' : 'Je huidige project blijft behouden.';
        },
        'Muziekstuk openen…',
        false,
      );
    },
  },
  {
    prefixes: ['recent-remove:'],
    run: async ({ api, render, state }, name) => {
      const result = await api.removeRecentProject({ fileId: name.slice(14) });
      state.recentProjects = result.items;
      state.recentWarning = result.warning;
      render();
    },
  },
  {
    ids: ['clear-filters'],
    run: ({ $, render, state }) => {
      state.query = { title: state.query.title };
      render();
      $('#search-form').requestSubmit();
    },
  },
  {
    ids: ['open', 'open-project'],
    run: async ({ openChosenFile }) => {
      await openChosenFile();
    },
  },
  {
    ids: ['save-project'],
    run: async ({ runSave }) => {
      await runSave('project');
    },
  },
  {
    ids: ['save-project-as'],
    run: async ({ runSave }) => {
      await runSave('project', { saveAs: true });
    },
  },
  {
    ids: ['example'],
    run: async ({ previewExample }) => {
      await previewExample();
    },
  },
  {
    ids: ['own'],
    run: async ({ allowNew, initializeComposer, render, setDirty, state, stopPractice }) => {
      if (!(await allowNew())) return;
      stopPractice();
      state.builder = initializeComposer(createChordBuilder());
      state.view = 'music';
      setDirty(state.dirty);
      render();
    },
  },
  {
    ids: ['cancel-part'],
    run: ({ changeView, hasPart, state }) => {
      state.pending = null;
      changeView(hasPart() ? 'edit' : 'music');
    },
  },
  {
    ids: ['back-source'],
    run: ({ changeView, state }) => {
      state.pending = null;
      changeView('music');
    },
  },
  {
    prefixes: ['edition:', 'alternative:'],
    run: async ({ clearUnchosenSource, request, state, task }, name) => {
      const [type, n] = name.split(':');
      const group = state[type === 'edition' ? 'searchGroups' : 'alternativeGroups']?.[Number(n)];
      if (!group) return;
      clearUnchosenSource();
      state.retryImport = null;
      await task(async (context) => {
        const choices = [],
          issues = [];
        for (const row of group.editions) {
          const result = await inspectEdition(row, { request, ...context });
          context.signal.throwIfAborted();
          choices.push(...result.choices);
          issues.push(...result.issues);
        }
        state.edition = group;
        state.pending = { choices: [...new Map(choices.map((choice) => [choice.id, choice])).values()], issues };
        state.view = 'parts';
      }, 'Beschikbare partijen zoeken…');
    },
  },
  {
    prefixes: ['part:'],
    run: async ({ selectPartAt }, name) => {
      await selectPartAt(Number(name.split(':')[1]));
    },
  },
];
