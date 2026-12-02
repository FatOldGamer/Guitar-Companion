import { instrumentDefinition } from '../instruments.mjs';
import { uiIcon } from '../ui-icons.mjs';
import { openWaveDialog } from './d5-wave-dialog.mjs';

const paddingPresets = {
  compact: { measuresPerLine: 6, margin: 35, systemGap: 10 },
  normal: { measuresPerLine: 4, margin: 50, systemGap: 15 },
  loose: { measuresPerLine: 3, margin: 65, systemGap: 20 },
};

const validChoice = (collection, value) => Object.hasOwn(collection, value);
const activeDensity = (settings, preset) =>
  Object.entries(paddingPresets[preset]).every(([key, value]) => settings[key] === value);

function tile(id, label, { icon, pressed, style = '', text = false } = {}) {
  const spacing = paddingPresets[icon]?.systemGap;
  const picture = spacing
    ? `<svg class="ui-icon" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M5 ${12 - spacing / 3}h14M5 12h14M5 ${12 + spacing / 3}h14"/></svg>`
    : icon
      ? uiIcon(icon) + (text ? `<span>${label}</span>` : '')
      : label;
  return `<button type="button" class="d5-work-tile${pressed === undefined ? '' : ' ui-choice'}${style ? ' ' + style : ''}" data-action="${id}" ${pressed === undefined ? '' : `aria-pressed="${pressed}"`} title="${label}" aria-label="${label}">${picture}</button>`;
}

function exportTile(id, label, description, icon, primary = false) {
  return `<button class="d5-export-tile${primary ? ' d5-export-primary btn btn-primary' : ''}" type="button" data-action="${id}">${uiIcon(icon)}<span><strong>${label}</strong><small>${description}</small></span></button>`;
}

function pagesAround(page, count) {
  if (count <= 24) return Array.from({ length: count }, (_, index) => index + 1);
  const adjacent = Array.from({ length: 9 }, (_, index) => page + index - 4).filter(
    (number) => number >= 1 && number <= count,
  );
  return [...new Set([1, ...adjacent, count])];
}

function thumbnailLayout(paper) {
  const systems = paper ? [...paper.querySelectorAll('.music-line')] : [];
  return systems
    .slice(0, 8)
    .map((system) => {
      const divisions = Array.from(
        { length: Math.min(5, Math.max(1, system.querySelectorAll('.music-bar').length)) },
        () => '<i></i>',
      ).join('');
      return `<span>${divisions}</span>`;
    })
    .join('');
}

function thumbnail(paper) {
  const letter = paper?.dataset.paperSize === 'letter';
  const landscape = paper?.parentElement?.classList.contains('landscape');
  return `<span class="d5-page-thumbnail"${letter ? ' data-paper-letter' : ''}${landscape ? ' data-paper-landscape' : ''} aria-hidden="true">${thumbnailLayout(paper)}</span>`;
}

function pageButtons(papers, current) {
  let prior = 0;
  return pagesAround(current, Math.max(1, papers.length))
    .map((page) => {
      const ellipsis = page - prior > 1 ? '<span class="d5-page-gap" aria-hidden="true">…</span>' : '';
      prior = page;
      return `${ellipsis}<button type="button" data-action="d5-output-page:${page}" aria-label="Pagina ${page}" ${page === current ? 'aria-current="page"' : ''}>
      ${thumbnail(papers[page - 1])}<strong>${page}</strong></button>`;
    })
    .join('');
}

function revealCurrentThumbnail(pages) {
  const selection = pages.querySelector('[aria-current="page"]');
  if (!selection || pages.clientHeight >= pages.scrollHeight) return;
  const rail = pages.getBoundingClientRect(),
    tile = selection.getBoundingClientRect();
  if (tile.top < rail.top) pages.scrollTop += tile.top - rail.top - 5;
  else if (tile.bottom > rail.bottom) pages.scrollTop += tile.bottom - rail.bottom + 5;
}

function layerTiles(state) {
  const { notation, showChords, printTheory } = state.settings;
  const tab = instrumentDefinition(state.edited.part).tabCapable;
  return `<div class="d5-work-buttons">${tile('layer:notes', 'Noten', { icon: 'notes', text: true, pressed: ['staff', 'both'].includes(notation) })}
    ${tab ? tile('layer:tab', 'TAB', { icon: 'tab', text: true, pressed: ['tab', 'both'].includes(notation) }) : ''}
    ${tile('layer:chords', 'Akkoorden', { icon: 'chords', text: true, pressed: showChords === true })}${tile('d5-output-theory', 'Theorie', { icon: 'harmony-explain', text: true, pressed: printTheory === true })}</div>`;
}

function styleTiles(state) {
  const { sheetStyle, notation } = state.settings;
  const chords = notation === 'chords';
  return `<div class="d5-work-buttons" aria-label="Bladstijl">
    ${tile('d5-output-style:classical', 'Klassiek', { pressed: !chords && sheetStyle === 'classical' })}
    ${tile('d5-output-style:standard', 'Modern', { pressed: !chords && sheetStyle === 'standard' })}
    ${tile('d5-output-style:chords', 'Akkoordblad', { icon: 'chords', text: true, pressed: chords })}</div>`;
}

function paperTiles(settings) {
  return `<div class="d5-work-buttons">${tile('d5-output-paper:a4', 'A4', { pressed: settings.paperSize !== 'letter' })}
    ${tile('d5-output-paper:letter', 'Letter', { pressed: settings.paperSize === 'letter' })}
    ${tile('d5-output-fit', 'Op 1 pagina', { icon: 'zoom-fit', text: true, pressed: settings.fitPages === 1 })}</div>`;
}

function renderOutputPanel(state, exports, audio) {
  const settings = state.settings;
  return `<div class="d5-work-panel d5-output-panel" data-screen-only>
    <section class="d5-work-block"><h2 class="ui-section-title">Stijl</h2>${styleTiles(state)}</section>
    <section class="d5-work-block"><h2 class="ui-section-title">Ruimte op de pagina</h2><div class="d5-work-buttons">
      ${['compact', 'normal', 'loose'].map((preset, index) => tile('d5-output-density:' + preset, ['Compact', 'Normaal', 'Ruim'][index], { icon: preset, pressed: activeDensity(settings, preset) })).join('')}</div></section>
    <section class="d5-work-block"><h2 class="ui-section-title">Wat staat erop</h2>${layerTiles(state)}</section>
    <section class="d5-work-block"><h2 class="ui-section-title">Pagina</h2>${paperTiles(settings)}<div class="d5-work-buttons d5-output-more">
      ${tile('sheet-dialog:layout', 'Pagina-indeling', { icon: 'layout', text: true })}${tile('sheet-dialog:dimensions', 'Afmetingen', { icon: 'zoom-fit', text: true })}${tile('sheet-dialog:style', 'Bladstijl', { icon: 'settings', text: true })}</div>
      <p class="sheet-fit-status" role="status"></p></section>
    <section class="d5-work-block d5-export-section"><h2 class="ui-section-title">Bewaren als</h2><div class="d5-export-grid">
      ${exportTile('export-dialog:pdf', 'PDF', 'Afdrukken en delen', 'output', true)}
      ${exportTile('export-dialog:xml', 'MusicXML', 'Voor notatiesoftware', 'score-file')}
      ${exportTile('export-dialog:midi', 'MIDI', 'Voor muzieksoftware', 'music')}
      ${audio ? exportTile('d5-output-wav', 'WAV', 'Geluid met de huidige mix', 'sound-all') : ''}
      ${exportTile('save-project', '.guitarist', 'Project opslaan', 'project-folder')}
    </div>${state.exports.length ? `<div class="d5-export-history">${exports()}</div>` : ''}</section>
  </div>`;
}

function waveRoute(state, services) {
  return {
    ids: ['d5-output-wav'],
    run: () =>
      openWaveDialog({
        ...services,
        title: state.score.title,
        hasSelection: Boolean(state.activeSelection || state.loopLocked),
      }),
  };
}

export function createD5Output({ state, readPages, setOptions, openPage, exports, wav, api, onWavSaved, stop }) {
  const layout = (patch) => setOptions(patch, { layoutOnly: true });
  const markup = () => pageButtons(readPages(), state.page);
  let lastPages = null,
    lastMarkup = '';
  function stage() {
    return `<nav class="d5-output-pages" data-d5-output-pages aria-label="Pagina’s" data-screen-only>${markup()}</nav>`;
  }
  function syncPage() {
    const pages = document.querySelector('[data-d5-output-pages]');
    if (!pages) return;
    const updated = markup();
    if (lastPages === pages && lastMarkup === updated) return;
    const action = pages.contains(document.activeElement) ? document.activeElement.dataset.action : null;
    pages.innerHTML = updated;
    lastPages = pages;
    lastMarkup = updated;
    revealCurrentThumbnail(pages);
    if (action)
      [...pages.querySelectorAll('button')]
        .find((button) => button.dataset.action === action)
        ?.focus({ preventScroll: true });
  }
  const routes = [
    {
      prefixes: ['d5-output-page:'],
      run: (name) => {
        const page = Number(name.split(':')[1]);
        if (Number.isInteger(page) && page >= 1 && page <= Math.max(1, readPages().length)) {
          openPage(page);
          syncPage();
        }
      },
    },
    {
      prefixes: ['d5-output-style:'],
      run: (name) => {
        const style = name.split(':')[1];
        if (style === 'chords') {
          layout({ notation: 'chords', showChords: true, sheetStyle: 'standard' });
          return;
        }
        if (!['standard', 'classical'].includes(style)) return;
        const notation = instrumentDefinition(state.edited.part).tabCapable ? 'both' : 'staff';
        layout({ sheetStyle: style, ...(state.settings.notation === 'chords' ? { notation } : {}) });
      },
    },
    {
      prefixes: ['d5-output-density:'],
      run: (name) => {
        const preset = name.split(':')[1];
        if (validChoice(paddingPresets, preset)) layout(paddingPresets[preset]);
      },
    },
    {
      prefixes: ['d5-output-paper:'],
      run: (name) => {
        const paperSize = name.split(':')[1];
        if (['a4', 'letter'].includes(paperSize)) layout({ paperSize });
      },
    },
    { ids: ['d5-output-fit'], run: () => layout({ fitPages: state.settings.fitPages === 1 ? 0 : 1 }) },
    { ids: ['d5-output-theory'], run: () => layout({ printTheory: state.settings.printTheory !== true }) },
  ];
  if (wav) routes.push(waveRoute(state, { wav, api, onWavSaved, stop }));
  return { stage, panel: () => renderOutputPanel(state, exports, typeof wav === 'function'), syncPage, routes };
}
