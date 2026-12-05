import { getCompositionTool } from '../composition-tools.mjs';
import { uiIcon } from '../ui-icons.mjs';

export const D5_STATIONS = Object.freeze([
  { id: 'write', label: 'Schrijven', icon: 'edit', ribbon: 'compose' },
  { id: 'chords', label: 'Akkoorden', icon: 'chords', ribbon: 'chords' },
  { id: 'practice', label: 'Oefenen', icon: 'practice', ribbon: 'tempo' },
  { id: 'sources', label: 'Bronnen', icon: 'copy', ribbon: 'files' },
  { id: 'output', label: 'Uitvoer', icon: 'output', ribbon: 'layout' },
]);

const ribbonStations = new Map([
  ['compose', 'write'],
  ['notes', 'write'],
  ['measures', 'write'],
  ['expression', 'write'],
  ['chords', 'chords'],
  ['tempo', 'practice'],
  ['practice', 'practice'],
  ['files', 'sources'],
  ['layout', 'output'],
  ['output', 'output'],
]);

export function stationForRibbon(ribbon) {
  return ribbonStations.get(ribbon);
}

export function stationLabel(ribbon) {
  return D5_STATIONS.find((station) => station.id === stationForRibbon(ribbon))?.label ?? 'Instellingen';
}

export function d5Rail(active) {
  return `<nav class="d5-stations" aria-label="Werkplekken">${D5_STATIONS.map(
    ({ id, label, icon }) =>
      `<button type="button" class="d5-station" data-action="station:${id}" ${active === id ? 'aria-current="page"' : ''}>
        ${uiIcon(icon)}<span>${label}</span>
      </button>`,
  ).join('')}</nav>
  <button type="button" class="d5-station d5-settings" data-action="d5-settings">${uiIcon('settings')}<span>Instellingen</span></button>`;
}

export function d5PaletteButton() {
  return `<button type="button" class="d5-palette-trigger" data-action="c-search-all"
    aria-label="Zoek een opdracht (Ctrl+K)" aria-keyshortcuts="Control+k">${uiIcon('search')}
    <span>Zoek een opdracht</span><kbd>Ctrl K</kbd></button>`;
}

const noteGroups = [
  ['Duur', ['whole', 'half', 'quarter', 'eighth', 'sixteenth', 'dot', 'triplet']],
  ['Toonhoogte', ['semitone-up', 'semitone-down', 'octave-up', 'octave-down']],
  ['Techniek', ['hammer-on', 'pull-off', 'shift-slide', 'vibrato', 'natural-harmonic', 'articulation-staccato']],
  ['Dynamiek', ['dynamic-pp', 'dynamic-p', 'dynamic-mf', 'dynamic-f', 'dynamic-ff']],
];
const measureTools = [
  'meter',
  'key',
  'staff-clef',
  'barline',
  'section-letter',
  'section-name',
  'repeat-start',
  'repeat-end',
];

function toolbar(title, controls) {
  return controls
    ? `<section class="d5-properties"><h3>${title}</h3><div class="d5-controls">${controls}</div></section>`
    : '';
}

function tools(ids, draw) {
  return ids.map(getCompositionTool).filter(Boolean).map(draw).join('');
}

function notePositionButtons(positions) {
  return positions
    .map(
      ({ string, fret, selected }) =>
        `<button type="button" class="button d5-position" data-action="d5-note-position:${string}:${fret}"
        aria-pressed="${selected}" aria-label="Snaar ${string}, fret ${fret}" title="Snaar ${string}, fret ${fret}">${string} · ${fret}</button>`,
    )
    .join('');
}

function clipboardToolbar({ action, clipboardKind, copyMeasures }, notes) {
  if (notes) {
    return toolbar(
      'Klembord',
      action('keyboard-copy', 'Noten kopiëren', '', 'copy') +
        (clipboardKind === 'notes'
          ? action('keyboard-paste', 'Plak op deze tel · Ctrl+V', '', 'paste') +
            action('keyboard-paste-between', 'Plak ertussen · Ctrl+Shift+V', '', 'measure-insert-before')
          : ''),
    );
  }
  if (!copyMeasures) return '';
  return toolbar(
    'Klembord',
    action('keyboard-copy', 'Maten kopiëren', '', 'copy') +
      (clipboardKind === 'measures'
        ? action('keyboard-paste-between', 'Plak ervoor · Ctrl+Shift+V', '', 'measure-insert-before') +
          action('keyboard-paste', 'Plak erna · Ctrl+V', '', 'measure-add')
        : ''),
  );
}

function noteProperties(services) {
  const { notes, draw, positions, action, iconAction, selectionLabel, theory, escape } = services;
  const title = notes.length === 1 ? '1 noot' : notes.length + ' noten';
  const heading = `<header class="d5-panel-heading ui-panel-head">${uiIcon('notes')}<div class="ui-panel-titles"><h2>${title}</h2><p>${escape(selectionLabel)}</p></div>
    ${iconAction('clear-selection', 'Selectie wissen', 'close')}</header>`;
  const sections = noteGroups.map(([label, ids]) => toolbar(label, tools(ids, draw)));
  const where = toolbar('Snaar en fret', notePositionButtons(positions));
  const other = toolbar(
    'Meer',
    action('c-search-all', 'Alle opdrachten', '', 'search') +
      (notes.length === 1 && services.allowPitch ? action('d5-note-pitch', 'Exacte toonhoogte', '', 'pitch-up') : ''),
  );
  const summary = theory
    ? `<section class="d5-theory-summary"><div><h3>Theorie</h3><p>${escape(theory)}</p></div>
      ${iconAction('d5-note-listen', 'Geselecteerde noot beluisteren', 'volume')}</section>`
    : '';
  return (
    heading +
    clipboardToolbar(services, true) +
    sections.slice(0, 2).join('') +
    where +
    sections.slice(2).join('') +
    other +
    summary
  );
}

function measureProperties(services) {
  const { draw, action, iconAction, selectionLabel, cursor, escape } = services;
  return `<header class="d5-panel-heading ui-panel-head">${uiIcon('meter')}<div class="ui-panel-titles"><h2>${escape(selectionLabel)}</h2></div>
    ${iconAction('clear-selection', 'Selectie wissen', 'close')}</header>
    ${clipboardToolbar(services, false)}
    ${toolbar('Maat en vorm', tools(measureTools, draw))}
    ${toolbar(
      'Bewerken',
      (cursor
        ? action('entry-add', 'Noot invoegen', '', 'note-add') +
          action('keyboard-rest', 'Rust plaatsen · R', '', 'rest')
        : '') +
        action('sheet-dialog:measures', 'Tekst en markeringen', '', 'edit') +
        tools(['insert-measure-before', 'insert-measure', 'clear-measure-content', 'delete-measures'], draw) +
        action('c-search-all', 'Alle opdrachten', '', 'search'),
    )}`;
}

const restLengths = [
  [4, 'Hele rust', 'whole'],
  [2, 'Halve rust', 'half'],
  [1, 'Kwartrust', 'quarter'],
  [0.5, 'Achtste rust', 'eighth'],
  [0.25, 'Zestiende rust', 'sixteenth'],
  [0.125, 'Tweeëndertigste rust', 'thirty-second'],
];

function restProperties({ rest, action, iconAction, selectionLabel, escape }) {
  const durationButtons = restLengths
    .map(([duration, label, name]) =>
      iconAction(
        `d5-rest-duration:${duration}`,
        label,
        getCompositionTool(name)?.icon ?? 'rest',
        `aria-pressed="${Math.abs(rest.duration - duration) < 1e-7}"`,
      ),
    )
    .join('');
  return `<header class="d5-panel-heading ui-panel-head">${uiIcon('rest')}<div class="ui-panel-titles"><h2>Rust</h2><p>${escape(selectionLabel)}</p></div>
    ${iconAction('clear-selection', 'Selectie wissen', 'close')}</header>
    ${toolbar('Duur', durationButtons)}
    ${toolbar('Bewerken', action('keyboard-delete', 'Rust verwijderen · Delete', '', 'nt-delete'))}`;
}

export function d5WritePanel(services) {
  if (services.rest) return restProperties(services);
  if (services.notes.length) return noteProperties(services);
  if (services.measureSelected) return measureProperties(services);
  if (services.chordEditor) {
    return `<header class="d5-panel-heading ui-panel-head">${uiIcon('chords')}<h2>Akkoord</h2></header>
      ${services.chordEditor}${services.action('station:chords', 'Naar Akkoorden', '', 'chords')}`;
  }
  const { action, cursor, hasNotes } = services;
  return `<header class="d5-panel-heading ui-panel-head">${uiIcon('edit')}<h2>Schrijven</h2></header>
    <p class="d5-context-hint">${cursor ? 'Voeg een noot toe op de gekozen plek.' : 'Klik op de notenbalk of sleep een kader om te bewerken.'}</p>
    ${toolbar(
      'Invoeren',
      (cursor ? action('entry-add', 'Noot invoegen', '', 'note-add') : '') +
        (!hasNotes ? action('manual-score-entry', 'Noten in meerdere maten schrijven', '', 'edit') : '') +
        action('compose-add-measure', 'Maat toevoegen', '', 'plus'),
    )}
    ${toolbar('Gereedschap', action('c-search-all', 'Zoek een opdracht', '', 'search'))}`;
}

export function d5NoteQuickActions(draw) {
  return tools(['diatonic-up', 'diatonic-down', 'duration-halve', 'duration-double'], draw);
}
