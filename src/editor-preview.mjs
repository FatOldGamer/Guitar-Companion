import { sheetSizes } from './sheet-sizes.mjs';
import { sheetStyleSample } from './notation.mjs';

const button = (field, label) => `<button type="button" data-editor-focus="${field}">${label}</button>`;

export const editorWindows = {
  layout:'Pagina-indeling',
  dimensions:'Weergave en afmetingen',
  style:'Bladstijl en akkoordnotatie',
  measures:'Geselecteerde maten',
};

const illustrated = (content,viewBox='0 0 40 26') => `<svg viewBox="${viewBox}" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true" focusable="false">${content}</svg>`;
const notationRules = (left,right,top,gap) => Array.from({length:5},(_,i)=>`<path d="M${left} ${top + i*gap}H${right}"/>`).join('');
const sheetOutline = '<rect x="11" y="2" width="18" height="22" rx="1"/>';
const grip = '<path d="M15 3v10h10V3Zm0 3h10m-10 4h10m-7-7v10m4-10v10"/><circle cx="18" cy="6" r="1.5" fill="currentColor"/><circle cx="22" cy="10" r="1.5" fill="currentColor"/>';
const scopeSymbols = {
  sheet:`${sheetOutline}<rect x="14" y="1" width="18" height="21" rx="1" fill="var(--editor-choice-bg,white)"/><path d="M17 7h12m-12 4h12m-12 4h12"/>`,
  page:`${sheetOutline}<path d="M14 7h12m-12 3h12m-12 5h12m-12 3h12"/>`,
  line:`${sheetOutline}<rect x="8" y="8.5" width="24" height="9" rx="1.5" fill="var(--editor-choice-bg,white)"/><path d="M10 11h20m-20 2h20m-20 2h20m-13-4v4m7-4v4"/>`,
};

export const layoutScopes = [
  ['sheet','Hele blad'], ['page','Pagina'], ['line','Muziekregel'],
];

export function layoutScopeTabs(active,caption) {
  return `<div class="editor-layout-scopes" role="tablist" aria-label="Bereik van de pagina-indeling">${layoutScopes.map(([id,label])=>
    `<button type="button" id="layout-scope-${id}" role="tab" data-layout-scope="${id}" aria-selected="${id===active}" aria-controls="layout-panel-${id}" tabindex="${id===active?0:-1}">${illustrated(scopeSymbols[id])}<strong>${label}</strong><small aria-hidden="true">${caption[id]}</small></button>`).join('')}</div>`;
}

export function styleExample(style) {
  const sample = sheetStyleSample(style);
  return illustrated(`
    <g style="color:${sample.ink};stroke-width:${sample.thickness}">${notationRules(4,80,20,3)}
    <ellipse cx="29" cy="29" rx="3.6" ry="2.4" transform="rotate(-15 29 29)" fill="currentColor"/>
    <path d="M32 28V17M57 32V21M80 20v12"/><ellipse cx="54" cy="32" rx="3.6" ry="2.4" transform="rotate(-15 54 32)" fill="currentColor"/>
    <text x="25" y="13" fill="currentColor" stroke="none" font-size="11" font-weight="${sample.weight}" font-style="${sample.emphasis}" style='font-family:${sample.family}'>${sample.chord}</text></g>`, '0 0 84 37');
}

export const orientationExample = orientation => illustrated(orientation === 'portrait'
  ? `${sheetOutline}<path d="M14 8h12m-12 3h12m-12 4h12m-12 3h12"/>`
  : '<rect x="4" y="4" width="32" height="18" rx="1"/><path d="M8 9h24m-24 3h24m-24 3h24m-24 3h24"/>');

export function gripPlacementExample(placement) {
  const above = placement === 'above';
  return illustrated(`<g transform="translate(0 ${above?0:8})">${grip}</g><text x="20" y="${above?23:9}" text-anchor="middle" stroke="none" fill="currentColor" font-size="8">C</text>`);
}

export function gripDisplayExample(display) {
  const overview = display === 'both' || display === 'overview';
  const inline = display === 'both' || display === 'inline';
  return illustrated(`<rect x="8" y="1" width="24" height="24" rx="1"/>${overview?'<rect x="11" y="4" width="18" height="7" rx="1" fill="currentColor" fill-opacity=".18"/>':''}
    ${inline?`<g transform="translate(11 10) scale(.45)">${grip}</g>`:''}<path d="M11 19h18m-18 2h18m-18 2h18"/>`);
}

export function barlineExample(type,side) {
  const start = side === 'start';
  const x = start ? 6 : 31;
  const stroke = type === 'none' ? ' stroke-dasharray="1.5 2" opacity=".6"' : '';
  return illustrated(`${notationRules(4,36,7,3)}
    <path d="M${x} 5v16"${stroke}/>${type === 'double' || type === 'final' ? `<path d="M${x+3} 5v16" stroke-width="${type==='final'?3:1.3}"/>`:''}`);
}

const dimensionMarks = {
  notation: '♩', headings:'Aa', harmony:'C⁷', markings:'[A]', footer:'1/2', base:'↔',
};
export const dimensionMark = group => dimensionMarks[group];

const diagrams = {
  layout: `<div class="editor-diagram-page">
    <div class="editor-diagram-margin">${button('layout:margin','Marge rondom')}</div>
    <div class="editor-diagram-system"><i></i><i></i><i></i><i></i>${button('layout:measuresPerLine','Maten naast elkaar')}</div>
    <div class="editor-diagram-space">${button('layout:systemGap','Ruimte tussen regels')}</div>
    <div class="editor-diagram-system"><i></i><i></i><i></i><i></i></div>
    <div class="editor-diagram-end">${button('layout:rowsPerPage','Regels op een pagina')}</div>
  </div><div class="editor-diagram-links">${button('layout-line:count','Eén regel')}${button('layout-page:count','Eén pagina')}</div>`,
  dimensions: `<div class="editor-diagram-page editor-diagram-sizes">
    <div class="editor-diagram-sample-text">${button('sheet-layout:titleSize','Titel')}${button('sheet-layout:subtitleSize','Ondertitel')}</div>
    <div class="editor-diagram-example-notes">${button('sheet-layout:noteSize','♩ Notengrootte')}</div>
    <div class="editor-diagram-ruler">${button('sheet-layout:staffHeight','↕ Balkhoogte')}${button('sheet-layout:tabNumberSize','Fretcijfers')}</div>
    <div class="editor-diagram-end">${button('sheet-layout:annotationSize','Maattekst')}${button('sheet-layout:pageNumberSize','Paginanummer')}</div>
  </div><div class="editor-diagram-links">${button('sheet-layout:showNotes','Noten, TAB en akkoorden')}${button('sheet-layout:fitPages','Aantal pagina’s')}</div>`,
  style: `<div class="editor-diagram-page editor-diagram-style">
    <div class="editor-diagram-heading">${button('sheet:title','Titel')}${button('sheet:subtitle','Ondertitel')}</div>
    <div class="editor-diagram-chord"><span class="editor-grip-icon" aria-hidden="true"></span>${button('sheet:chordGripPlacement','Greep bij akkoord')}</div>
    <div class="editor-diagram-overview">${button('sheet:chordGripDisplay','Greepoverzicht')}${button('sheet:legendOrder','Volgorde')}</div>
  </div><div class="editor-diagram-links">${button('sheet:sheetStyle','Bladstijl')}${button('sheet:orientation','Staand of liggend')}</div>`,
  measures: `<div class="editor-diagram-page editor-diagram-measure">
    <div class="editor-diagram-mark">${button('measure-markup:volta','Alternatief einde')}${button('measure-markup:breakMark','Break')}</div>
    <div class="editor-diagram-single"><i></i>${button('preview:note','♩ Noot of akkoord')}<i></i></div>
    <div class="editor-diagram-end">${button('measure-markup:beginBarline','Begin')}${button('measure-markup:text','Tekst')}${button('measure-markup:endBarline','Einde')}</div>
  </div>`,
};

export const editorDiagram = kind => diagrams[kind];
const pixelsPerMillimetre = 96 / 25.4;
export const millimetres = px => Math.round(px / pixelsPerMillimetre * 10) / 10;
export const pixels = mm => mm * pixelsPerMillimetre;

function clearCloneIds(node) {
  node.removeAttribute('id');
  for (const child of node.querySelectorAll('[id]')) child.removeAttribute('id');
}

function measurePreview(source, range) {
  const measureRows = [];
  let size = 0, paper;
  for (const row of source.querySelectorAll('.music-line')) {
    const bars = [...row.querySelectorAll(':scope > .music-bar')];
    const columns = row.style.gridTemplateColumns.split(' ');
    const selected = bars.flatMap((bar,index)=>{
      const measure = Number(bar.dataset.measureIndex);
      return measure >= range[0] && measure <= range[1] ? [{bar,width:columns[index]}] : [];
    });
    if (!selected.length) continue;
    paper ??= row.closest('.paper');
    const copy = row.cloneNode(false);
    copy.style.marginInlineStart = '';
    copy.style.zoom = '';
    copy.style.gridTemplateColumns = selected.map(item=>item.width).join(' ');
    const width = selected.reduce((sum,item)=>sum + Number.parseFloat(item.width),0);
    copy.style.width = `${width}px`;
    size = Math.max(size,width);
    copy.append(...selected.map(item=>item.bar.cloneNode(true)));
    measureRows.push(copy);
  }
  if (!paper) return null;
  const preview = paper.cloneNode(false);
  preview.classList.add('editor-measure-paper');
  preview.style.width = `${size+24}px`;
  preview.append(...measureRows);
  return preview;
}

function makeLayoutRows(preview,{first,label}) {
  for (const row of preview.querySelectorAll('.music-line')) {
    const start = Number(row.dataset.rowStart);
    row.dataset.layoutRow = '';
    row.toggleAttribute('data-layout-selected',start === first);
    row.tabIndex = 0;
    row.setAttribute('role','button');
    row.setAttribute('aria-label',`Selecteer regel · ${label(start,start+row.children.length-1)}`);
    row.setAttribute('aria-pressed',String(start === first));
    for (const mark of row.querySelectorAll('button,[tabindex]')) mark.tabIndex = -1;
  }
}

export function showLayoutGuide(container,kind) {
  const paper = container?.querySelector('.paper');
  if (!paper) return;
  paper.querySelector('[data-layout-guide]')?.remove();
  if (!kind) return;

  const ruler = document.createElement('div');
  ruler.dataset.layoutGuide = kind;
  ruler.setAttribute('aria-hidden','true');
  const label = document.createElement('span');
  label.className = 'layout-guide-label';
  ruler.append(label);
  const pageRect = paper.getBoundingClientRect();
  const zoom = Number(paper.style.zoom) || 1;
  const selected = paper.querySelector('[data-layout-selected]');
  if (kind === 'margin') {
    const margin = parseFloat(getComputedStyle(paper).paddingLeft);
    const position = selected ? (selected.getBoundingClientRect().top-pageRect.top)/zoom : margin;
    ruler.style.cssText = `top:${Math.max(14,position-8)}px;width:${margin}px`;
    label.textContent = `${millimetres(margin).toFixed(1)} mm`;
  } else {
    const rows = [...paper.querySelectorAll('.music-line')];
    if (rows.length < 2) {
      ruler.dataset.layoutGuideEmpty = '';
      label.textContent = 'Op deze pagina is geen ruimte tussen muzieksystemen te meten.';
    } else {
      const index = Math.min(rows.length-2,Math.max(0,rows.indexOf(selected)));
      const upper = rows[index].getBoundingClientRect(), lower = rows[index+1].getBoundingClientRect();
      const height = Math.max(0,lower.top-upper.bottom)/zoom;
      const edge = (Math.min(upper.left,lower.left)-pageRect.left)/zoom;
      ruler.style.cssText = `left:${Math.max(8,edge-12)}px;top:${(upper.bottom-pageRect.top)/zoom}px;height:${height}px`;
      label.textContent = `${millimetres(height).toFixed(1)} mm`;
    }
  }
  paper.append(ruler);
}

/** The example uses the same engraving as the document sent to the printer. */
export function renderEditorPreview(container, source, {page, range, layout, sizes, fitPage}) {
  if (!source) return;
  const preview = range ? measurePreview(source,range) : source.querySelectorAll('.paper')[page-1]?.cloneNode(true);
  if (!preview) {
    container.textContent = 'Het voorbeeld is niet beschikbaar bij deze indeling.';
    return;
  }
  clearCloneIds(preview);
  if (!range) for (const mark of preview.querySelectorAll('[data-selected],[data-playing]')) {
    mark.removeAttribute('data-selected');
    mark.removeAttribute('data-playing');
  }
  preview.dataset.previewPage = page;
  preview.inert = !range && !layout && !sizes;
  const width = Number.parseFloat(preview.style.width || preview.style.getPropertyValue('--paper-width'));
  const height = Number.parseFloat(preview.style.getPropertyValue('--paper-height'));
  const availableWidth = Math.max(layout || sizes ? 1 : 120,container.clientWidth-24);
  const availableHeight = Math.max(1,container.clientHeight-24);
  const mode = layout?.mode ?? sizes?.zoom ?? (fitPage?'page':null);
  const wholePage = mode === 'page' && height;
  preview.style.zoom = width ? Math.min(range ? 1.2 : .95,availableWidth/width,wholePage ? availableHeight/height : Infinity) : 1;
  const previous = container.firstElementChild;
  const sameView = previous?.dataset.previewPage === String(page) && previous?.dataset.previewZoom === mode;
  const scroll = container.scrollTop;
  const focusedRow = container.contains(document.activeElement) ? document.activeElement.dataset.rowStart : undefined;
  if (layout) {
    preview.dataset.previewZoom = layout.mode;
    preview.toggleAttribute('data-layout-current-page',layout.scope==='page');
    if (layout.picked != null) preview.dataset.layoutAnchor = layout.picked;
    makeLayoutRows(preview,layout);
  }
  if (sizes) {
    preview.dataset.previewZoom = mode;
    for (const node of preview.querySelectorAll('button,[tabindex]')) node.tabIndex = -1;
    const targets = new Set();
    for (const node of preview.querySelectorAll('[data-size]')) {
      node.toggleAttribute('data-size-active',node.dataset.size === sizes.selected);
      if (targets.has(node.dataset.size)) continue;
      const size = sheetSizes.find(item=>item.name===node.dataset.size);
      if (!size) continue;
      targets.add(size.name);
      node.dataset.sizeTarget = '';
      node.tabIndex = 0;
      node.setAttribute('role','button');
      node.setAttribute('aria-label',`Grootte aanpassen · ${size.label}`);
    }
  }
  container.replaceChildren(preview);
  if (sizes) {
    container.scrollTop = sameView ? scroll : 0;
    return;
  }
  if (!layout) return;
  showLayoutGuide(container,layout.guide);
  if (sameView) container.scrollTop = scroll;
  else if (layout.mode === 'width') {
    const selected = preview.querySelector('[data-layout-selected]');
    if (selected) container.scrollTop += selected.getBoundingClientRect().top-container.getBoundingClientRect().top-14;
  }
  if (focusedRow != null) preview.querySelector(`[data-row-start="${focusedRow}"]`)?.focus({preventScroll:true});
}

