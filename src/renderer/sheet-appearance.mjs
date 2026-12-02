import { chordChangesOnlyEnabled, chordReminderLabels } from '../chord-display.mjs';
import { chordDisplayOptions } from './chord-display-options.mjs';
import {
  dimensionMark,
  gripDisplayExample,
  gripPlacementExample,
  orientationExample,
  styleExample,
} from '../editor-preview.mjs';
import { SHEET_FONTS } from '../notation.mjs';
import { sheetSizeGroups, sheetSizes } from '../sheet-sizes.mjs';
import { activeLayoutControl } from './sheet-form-focus.mjs';

export const sheetScale = Object.fromEntries(sheetSizes.map(({ name, min, max }) => [name, [min, max]]));

function sheetSlider(label, name, value) {
  const [min, max] = sheetScale[name];
  const { step } = sheetSizes.find((item) => item.name === name);
  return `<div class="sheet-slider" data-size-control="${name}">
    <label for="sheet-size-${name}">${label}</label>
    <input id="sheet-size-${name}" type="range" name="${name}" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${label}">
    <label class="sheet-size-value"><input type="number" data-size-number="${name}" min="${min}" max="${max}" step="${step}" value="${value}" required aria-label="${label} (%)"><span aria-hidden="true">%</span></label>
  </div>`;
}

function layerMarkup(name, label, mark, active) {
  return `<label class="editor-layer"><input type="checkbox" name="${name}" ${active ? 'checked' : ''}><b aria-hidden="true">${mark}</b><span>${label}</span></label>`;
}

function renderAppearance(settings, { action, select }) {
  return `<form id="sheet-layout"><fieldset class="c-tab-presets"><legend>Leesbaarheid</legend><div>${action('tab-size:normal', 'Normaal')}${action('tab-size:large', 'Groot')}${action('tab-size:extra', 'Extra groot')}</div></fieldset><fieldset class="layer-options"><legend>Op het blad</legend>
    ${layerMarkup('showNotes', 'Noten', '♩', ['both', 'staff'].includes(settings.notation))}
    ${layerMarkup('showTab', 'TAB', 'TAB', ['both', 'tab'].includes(settings.notation))}
    ${layerMarkup('showChords', 'Akkoorden', 'C⁷', settings.notation === 'chords' || settings.showChords)}
    </fieldset>${select('Aantal pagina’s', 'fitPages', settings.fitPages, [[0, 'Automatisch'], ...Array.from({ length: 40 }, (_, i) => [i + 1, String(i + 1)])])}
    <p id="size-selection-status" class="layout-target" role="status"></p>
    <div class="sheet-size-groups">${sheetSizeGroups
      .map(
        ([
          id,
          title,
          entries,
        ]) => `<details class="size-group" data-size-group="${id}" ${id === 'notation' ? 'open' : ''}><summary><span aria-hidden="true">${dimensionMark(id)}</span>${title}</summary><div>
      ${id === 'base' ? '<p class="hint">De basisgrootte vermenigvuldigt alle tekstgroottes. De horizontale ruimte bepaalt hoeveel paginabreedte de muziek gebruikt.</p>' : ''}
      ${entries.map(([name, label]) => sheetSlider(label, name, settings[name] ?? 100)).join('')}
    </div></details>`,
      )
      .join('')}</div></form>`;
}

function syncDimensions(form, settings, active) {
  form.elements.showNotes.checked = ['both', 'staff'].includes(settings.notation);
  form.elements.showTab.checked = ['both', 'tab'].includes(settings.notation);
  form.elements.showChords.checked = settings.notation === 'chords' || settings.showChords;
  form.elements.fitPages.value = settings.fitPages;
  for (const { name } of sheetSizes) {
    const value = settings[name] ?? 100;
    form.elements[name].value = value;
    const number = form.querySelector(`[data-size-number="${name}"]`);
    if (active !== number) number.value = value;
  }
}

function focusDimension(preview, name, fromPreview, refresh) {
  preview.selected = name;
  const field = document.querySelector(`#sheet-layout [name="${name}"]`);
  if (!field) return;
  field.closest('details').open = true;
  for (const item of document.querySelectorAll('[data-size-control]')) {
    item.toggleAttribute('data-size-active', item.dataset.sizeControl === name);
  }
  if (fromPreview) field.focus({ preventScroll: true });
  field.closest('.sheet-slider').scrollIntoView({ block: 'nearest' });
  if (['titleSize', 'subtitleSize', 'formSize', 'legendTitleSize'].includes(name)) preview.page = 1;
  else if (name === 'headingSize' && Number(document.querySelector('#sheet').dataset.pages) > 1 && preview.page === 1)
    preview.page = 2;
  refresh();
}

function sheetVisualChoices(select, label, name, value, options, illustration) {
  return `<fieldset class="editor-visual-choices"><legend>${label}</legend><div class="editor-visual-choice-grid">
    ${options.map(([id, title]) => `<button type="button" class="ui-choice" data-sheet-choice="${name}:${id}" aria-pressed="${id === value}">${illustration(id)}<span>${title}</span></button>`).join('')}
    </div><div hidden>${select(label, name, value, options)}</div></fieldset>`;
}

function renderStyle(settings, { check, field, select }, styles) {
  const visual = (...args) => sheetVisualChoices(select, ...args);
  const display = settings.chordGripDisplay ?? (settings.chordLegend ? 'overview' : 'none');
  const fontChoices = [['', 'Stijlstandaard'], ...SHEET_FONTS];
  return `<form data-form="sheet">
    ${visual('Bladstijl', 'sheetStyle', settings.sheetStyle, styles, styleExample)}
    ${visual(
      'Papier',
      'orientation',
      settings.orientation,
      [
        ['portrait', 'Staand'],
        ['landscape', 'Liggend'],
      ],
      orientationExample,
    )}
    ${visual(
      'Akkoordgrepen',
      'chordGripDisplay',
      display,
      [
        ['none', 'Geen'],
        ['inline', 'Bij akkoorden'],
        ['overview', 'Overzicht'],
        ['both', 'Allebei'],
      ],
      gripDisplayExample,
    )}
    ${chordDisplayOptions(settings, check)}
    ${visual(
      'Greep bij akkoord',
      'chordGripPlacement',
      settings.chordGripPlacement ?? 'below',
      [
        ['above', 'Boven'],
        ['below', 'Onder'],
      ],
      gripPlacementExample,
    )}
    ${select('Volgorde akkoordoverzicht', 'legendOrder', settings.legendOrder, [
      ['appearance', 'Volgorde in het stuk'],
      ['alphabetical', 'A–Z'],
    ])}
    <details class="editor-style-text" data-editor-details="title"><summary><b aria-hidden="true">Aa</b> Titel en lettertypen</summary><div>
      ${field('Titel', 'title', settings.title, 'text', 'maxlength="100" placeholder="Titel van de partij"')}
      ${field('Ondertitel', 'subtitle', settings.subtitle, 'text', 'maxlength="120"')}
      <fieldset><legend>Lettertypen</legend>${select('Titel', 'titleFont', settings.titleFont ?? '', fontChoices)}${select('Tekst', 'textFont', settings.textFont ?? '', fontChoices)}${select('Akkoorden', 'chordFont', settings.chordFont ?? '', fontChoices)}</fieldset>
    </div></details>
  </form>`;
}

export function sheetStyleChanges(settings, read, changesOnly, reminders = {}) {
  const names = [
    'sheetStyle',
    'orientation',
    'title',
    'subtitle',
    'chordGripDisplay',
    'chordGripPlacement',
    'legendOrder',
    'titleFont',
    'textFont',
    'chordFont',
  ];
  const values = Object.fromEntries(names.map((name) => [name, read(name)]));
  for (const name of ['titleFont', 'textFont', 'chordFont']) if (!values[name]) values[name] = undefined;
  const current = {
    ...settings,
    chordGripDisplay: settings.chordGripDisplay ?? (settings.chordLegend ? 'overview' : 'none'),
    chordGripPlacement: settings.chordGripPlacement ?? 'below',
  };
  if (changesOnly !== chordChangesOnlyEnabled(settings)) values.chordsOnChangeOnly = changesOnly;
  for (const [name] of chordReminderLabels) {
    if (typeof reminders[name] === 'boolean' && reminders[name] !== (settings[name] === true))
      values[name] = reminders[name];
  }
  return Object.keys(values).some((name) => values[name] !== current[name]) ? values : null;
}

export function createSheetAppearance({ readSettings, readPreview, refresh, setOptions, widgets, styles }) {
  const sheetAppearance = () => renderAppearance(readSettings(), widgets);
  const sheetStyleControls = () => renderStyle(readSettings(), widgets, styles);
  const syncSizeControls = () =>
    syncDimensions(document.querySelector('#sheet-layout'), readSettings(), document.activeElement);

  function selectSize(name, { fromPreview = false } = {}) {
    const preview = readPreview();
    if (preview && Object.hasOwn(sheetScale, name)) focusDimension(preview, name, fromPreview, refresh);
  }

  function applySheetStyle(form) {
    const reminders = Object.fromEntries(
      chordReminderLabels.flatMap(([name]) => {
        const field = form.elements[name];
        return field && !field.disabled ? [[name, field.checked]] : [];
      }),
    );
    const values = sheetStyleChanges(
      readSettings(),
      (name) => widgets.get(form, name),
      form.elements.chordsOnChangeOnly.checked,
      reminders,
    );
    if (!values) return;
    const focus = activeLayoutControl();
    setOptions(values, { layoutOnly: true, draftForm: form });
    if (focus) document.querySelector(focus)?.focus({ preventScroll: true });
  }
  return { sheetAppearance, sheetStyleControls, syncSizeControls, selectSize, applySheetStyle };
}
