import { setLayoutOverride } from '../arrangement.mjs';
import { tabReadability } from '../audit-c-workspace.mjs';
import { chordChangesOnlyEnabled } from '../chord-display.mjs';

export const layoutCommands = [
  {
    ids: ['chord-changes-only'],
    run: ({ setOptions, state }) => {
      setOptions({ chordsOnChangeOnly: !chordChangesOnlyEnabled(state.settings) }, { layoutOnly: true });
    },
  },
  {
    prefixes: ['layer:'],
    run: ({ notify, setOptions, state }, name) => {
      const o = state.settings,
        part = name.split(':')[1],
        layers = {
          notes: ['staff', 'both'].includes(o.notation),
          tab: ['tab', 'both'].includes(o.notation),
          chords: o.showChords,
        };
      layers[part] = !layers[part];
      if (!Object.values(layers).some(Boolean)) {
        notify('Laat minstens één onderdeel zichtbaar.', true);
        return;
      }
      setOptions(
        {
          notation: layers.notes ? (layers.tab ? 'both' : 'staff') : layers.tab ? 'tab' : 'chords',
          showChords: layers.chords,
        },
        { layoutOnly: true },
      );
    },
  },
  {
    prefixes: ['reading:'],
    run: ({ setOptions }, name) => {
      setOptions(
        name.endsWith('compact')
          ? { noteSize: 85, staffHeight: 90, tabNumberSize: 90, textSize: 90, systemGap: 10, margin: 35 }
          : { noteSize: 110, staffHeight: 110, tabNumberSize: 110, textSize: 100, systemGap: 18, margin: 45 },
        { layoutOnly: true },
      );
    },
  },
  {
    prefixes: ['saved-open:', 'saved-folder:'],
    run: async ({ api, state }, name) => {
      const entry = state.exports[Number(name.split(':')[1])];
      if (entry?.fileId)
        await api.revealSaved({ fileId: entry.fileId, action: name.startsWith('saved-open:') ? 'open' : 'folder' });
    },
  },
  {
    ids: ['sheet-dialog-close'],
    run: ({ $ }) => {
      const window = $('#sheet-dialog');
      setTimeout(() => window?.close(), 0);
    },
  },
  {
    prefixes: ['sheet-dialog:'],
    run: ({ $, notationAreas, openSheetDialog, state }, name, control) => {
      const kind = name.split(':')[1];
      if (kind === 'enlarge') {
        const current = $('#sheet-dialog')?.dataset.sheetWindow;
        if (current) openSheetDialog(current, { enlarged: true });
        return;
      }
      const belongsToRibbon =
        state.ribbonTab === 'layout' || (notationAreas.has(state.ribbonTab) && kind === 'measures');
      openSheetDialog(kind, { inRibbon: belongsToRibbon && Boolean(control?.closest?.('#ribbon-tools')) });
    },
  },
  {
    prefixes: ['tab-size:'],
    run: ({ setOptions }, name) => {
      const preset = tabReadability[name.slice(9)];
      if (preset) setOptions(preset, { layoutOnly: true });
    },
  },
  {
    prefixes: ['layout-preview:'],
    run: (services, name) => {
      const { refreshEditorPreview } = services;
      if (!services.layoutSelection) return;
      services.layoutSelection.zoom = name.split(':')[1];
      refreshEditorPreview();
    },
  },
  {
    prefixes: ['layout-page:'],
    run: (services, name) => {
      const { layoutContext, selectLayoutPage } = services;
      if (!services.layoutSelection) return;
      const page = layoutContext().page + (name.endsWith(':next') ? 1 : -1);
      setTimeout(() => {
        if (services.layoutSelection) selectLayoutPage(page);
      }, 0);
    },
  },
  {
    prefixes: ['dimensions-preview:'],
    run: (services, name) => {
      const { refreshEditorPreview } = services;
      if (!services.sizePreview) return;
      services.sizePreview.zoom = name.split(':')[1];
      refreshEditorPreview();
    },
  },
  {
    prefixes: ['dimensions-page:'],
    run: (services, name) => {
      const { $, refreshEditorPreview } = services;
      if (!services.sizePreview) return;
      const pages = Number($('#sheet').dataset.pages) || 1;
      services.sizePreview.page = Math.max(
        1,
        Math.min(pages, services.sizePreview.page + (name.endsWith(':next') ? 1 : -1)),
      );
      refreshEditorPreview();
    },
  },
  {
    ids: ['export-dialog'],
    prefixes: ['export-dialog:'],
    run: ({ exportDialog }, name) => {
      exportDialog(name.split(':')[1]);
    },
  },
  {
    prefixes: ['export-'],
    run: async ({ runSave }, name) => {
      await runSave(name.slice(7));
    },
  },
  {
    ids: ['layout-break'],
    run: (services, _name, control) => {
      const { setOptions, state } = services;
      if (!services.layoutSelection) return;
      const index = Number(control.form.elements.breakMeasure.value);
      const old = state.settings.lineBreaks ?? [];
      if (!index || old.includes(index)) return;
      services.layoutSelection.measure = state.measure = index;
      services.layoutSelection.split = null;
      setOptions({ lineBreaks: [...old, index].sort((a, b) => a - b) }, { layoutOnly: true, focusMeasure: index });
    },
  },
  {
    ids: ['reset-line', 'reset-page', 'remove-layout-break'],
    run: (services, name) => {
      const { layoutContext, setOptions, state } = services;
      if (!services.layoutSelection) return;
      const line = name !== 'reset-page';
      const anchor = line ? 'startMeasure' : 'page';
      const setting = line ? 'lineOverrides' : 'pageOverrides';
      const { first, page } = layoutContext();
      const index = line ? first : page;
      const old = state.settings[setting];
      if (index == null) return;
      const values = { [setting]: setLayoutOverride(old, anchor, index, null) };
      if (line) {
        values.lineBreaks = (state.settings.lineBreaks ?? []).filter((item) => item !== index);
        services.layoutSelection.measure = state.measure = index;
        services.layoutSelection.split = null;
      } else Object.assign(services.layoutSelection, { page, measure: null, split: null });
      setOptions(values, { layoutOnly: true, ...(line ? { focusMeasure: index } : { focusPage: index }) });
    },
  },
];
