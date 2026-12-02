export const themes = ['light', 'dark', 'contrast'];
export const themeNames = { light: 'Licht', dark: 'Donker', contrast: 'Hoog contrast' };

// Each reference is a proposed colour for a single job. Assigning the same
// exact value to two jobs in this proposal keeps both role names separate.
const panelInk = ['#182b3e', '#f0f5ff', '#ffffff'];
const panelMuted = ['#4b6176', '#bacce1', '#edf3fa'];
const selectedInk = ['#22578f', '#d2e9ff', '#ffffff'];
const selectedOutline = ['#306dac', '#a6d7ff', '#ffe083'];
const warningSurface = ['#f4eee1', '#3c3020', '#302312'];
const shadowInk = '#182b3e';
export const shadowPlan = {
  tint: shadowInk,
  levels: [
    { role: '--shadow-1', use: 'Verhoogde kaart', shape: '0 1px 5px', color: shadowInk + '22' },
    { role: '--shadow-2', use: 'Zwevend keuzemenu', shape: '0 4px 12px', color: shadowInk + '33' },
    { role: '--shadow-3', use: 'Modaal venster', shape: '0 12px 30px', color: shadowInk + '55' },
  ],
  backdrop: '--backdrop',
  scrim: shadowInk + '94',
  inset: shadowInk + '22',
};
export const proposedThemes = {
  '--playhead-halo': ['#ffffff99', '#ffffff99', '#ffffff99'],
  '--theory-ink': panelInk,
  '--theory-key': ['#4a2d68', '#dfcef8', '#f4eaff'],
  '--theory-key-border': ['#ac9fca', '#9d8bbd', '#cfb3f4'],
  '--theory-key-surface': ['#e9f3fb', '#2d2540', '#251a37'],
  '--theory-secondary': ['#604414', '#f6d69d', '#ffe3ac'],
  '--theory-secondary-border': ['#a88a47', '#bd9e64', '#ffd48e'],
  '--theory-secondary-surface': ['#f8e9ce', '#3c3020', '#302312'],
  '--theory-cadence': ['#244e35', '#a9dbc0', '#c6ffdd'],
  '--theory-cadence-border': ['#81a78b', '#81a78b', '#a9dbc0'],
  '--theory-cadence-surface': ['#e4eee7', '#22392c', '#162e20'],
  '--theory-line': ['#526b7d', '#bacce1', '#edf3fa'],
  '--theory-surface': ['#e9f3fb', '#293d54', '#1b2b3c'],
  '--theory-root': ['#306dac', '#91c9f8', '#91c9f8'],
  '--warning-tint': warningSurface,
  '--warning-ink': ['#604414', '#f6d69d', '#ffe3ac'],
  '--selection-outline': selectedOutline,
  '--selection-ink': selectedInk,
  '--accent-outline': ['#265d96', '#7897b5', '#b8c5d5'],
  '--accent-ink': selectedInk,
  '--focus-ink': ['#2966ac', '#a6d7ff', '#ffe083'],
  '--focus-surface': ['#e2edf8', '#2c4462', '#20364e'],
  '--icon-ink': panelInk,
  '--icon-surface': ['#f6f9fc', '#293d54', '#1b2b3c'],
  '--separator': ['#bdcbd9', '#6684a1', '#b8c5d5'],
  '--progress-track': ['#e2edf8', '#2c4462', '#20364e'],
  '--progress-fill': ['#265d96', '#a6d7ff', '#ffe083'],
  '--tempo-mark': ['#477963', '#a3e4bd', '#b5f9cd'],
  '--shadow-1': Array(3).fill(shadowInk + '22'),
  '--shadow-2': Array(3).fill(shadowInk + '33'),
  '--shadow-3': Array(3).fill(shadowInk + '55'),
  '--scrim': Array(3).fill(shadowInk + '94'),
  '--shadow-tint': Array(3).fill(shadowInk + '22'),
  '--paper-ink': Array(3).fill('#202323'),
  '--paper-line': Array(3).fill('#202323'),
  '--paper-edge': Array(3).fill('#bdcbd9'),
  '--paper-tint': Array(3).fill('#f6f9fc'),
};

const controls = /(?:[.#-](?:button|action|step|toggle|input|handle|chip|choice)|(?:button|select|input)\b)/;
const selected = /\[aria-(?:pressed|selected)\s*=\s*['"]?true\b|\[aria-current\b|:checked\b|\b(?:is-selected|selected|is-active|is-current)\b/;
const focused = /:focus(?:-visible|-within)?\b/;
const shadowRoles = new Set(['--shadow-1', '--shadow-2', '--shadow-3', '--scrim', '--shadow-tint', '--backdrop']);
const layers = new Set(['--surface', '--panel', '--elevated', '--panel-hover']);

function controlRole(context, facet, original) {
  if (focused.test(context)) {
    if (facet === 'rand' || facet === 'lijn') return '--focus';
    if (facet === 'vlak') return '--focus-surface';
    if (facet === 'tekst' || facet === 'pictogram') return '--focus-ink';
  }
  if (selected.test(context)) {
    if (facet === 'rand' || facet === 'lijn') return '--selection-outline';
    if (facet === 'tekst' || facet === 'pictogram') return '--selection-ink';
    if (facet === 'vlak') return '--accent-tint';
  }
  if (/(?:\.button\.primary|btn-primary|d5-chord-primary|d5-export-primary|primary-action)/.test(context))
    return { rand: '--accent-outline', vlak: '--accent', tekst: '--on-accent', pictogram: '--on-accent' }[facet];
  if (controls.test(context) && /\.accent\b|data-accent\b|\.primary\b/.test(context))
    return { rand: '--accent-outline', vlak: '--accent', tekst: '--accent-ink', pictogram: '--accent-ink' }[facet];
  return original;
}

function layerFor(context) {
  if (/:hover|panel-hover/.test(context)) return '--panel-hover';
  if (/^\s*(?::root|body|html)(?:\s|$)|sheet-scroll|paper-view|work-layout|workspace-body|workspace-content|workspace-background/.test(context))
    return '--surface';
  if (/rail|header|sidebar|tool-window|panel|dialog|(?<!-)modal|inspector|workspace-tools|practice-console|original-media|progress-activity/.test(context))
    return '--panel';
  return '--elevated';
}

function theoryDetail(role, facet) {
  if (['--theory-key', '--theory-secondary', '--theory-cadence'].includes(role)) {
    if (facet === 'rand' || facet === 'lijn') return role + '-border';
    if (facet === 'vlak') return role + '-surface';
  }
  if (role === '--theory-line' && facet === 'tekst') return '--theory-ink';
  if (role === '--theory-line' && facet === 'vlak') return '--theory-surface';
  return role;
}

function diagramRole(context, facet) {
  if (/tempo-line-(?:point|key)|beat-grid|tempo-mark/.test(context)) return '--tempo-mark';
  if (/score-theory|d5-neck|d5-chord-legend|harmony-(?:voice|center|neck|fret|tone|note|stack|scale|grip|motion)|fret-grid|eq-node/.test(context)) {
    if (/is-root|data-tone-degree\s*=\s*['"]?1\b/.test(context)) return '--theory-root';
    return facet === 'vlak' ? '--theory-surface' : facet === 'tekst' ? '--theory-ink' : '--theory-line';
  }
  if (/progress(?:-activity|-progress|\s|$)|loading/.test(context))
    return /accent-color|::(?:before|after)|active/.test(context) ? '--progress-fill' : '--progress-track';
  return null;
}

function semanticRole(row, facet, context) {
  const { role, property } = row;
  if (shadowRoles.has(role)) return role;
  if (property === 'filter' && row.value.includes('drop-shadow(')) return '--shadow-tint';
  if (property === '--harmony-blue') return '--theory-root';
  if (property === '--workspace-amber') return '--amber';
  if (property === '--cream' && !role) return '--elevated';
  if (role?.startsWith('--playhead') || role === '--transport' || role === '--nav-active' || role === '--amber') return role;
  if (role?.startsWith('--theory')) return theoryDetail(role, facet);
  if (role === '--warning' && (facet === 'tekst' || facet === 'pictogram')) return '--warning-ink';
  if (role?.includes('warning') || role?.includes('danger')) return role;
  if (facet === 'pictogram' && /muted|disabled|aria-disabled/.test(context)) return '--icon-muted';
  const specialized = controlRole(context, facet, null) ?? diagramRole(`${context} ${property}`, facet);
  if (specialized) return specialized;
  if (row.scope === 'papier' || /\.paper(?:\.theme|\b)|--sheet-(?:ink|edge|paper)/.test(context))
    return { tekst: '--paper-ink', rand: '--paper-edge', lijn: '--paper-line', vlak: '--paper-tint' }[facet] ?? '--paper-ink';
  if (role) return role;
  if (facet === 'vlak') return /icon|symbol|action-sign/.test(context) ? '--icon-surface' : layerFor(context);
  return { tekst: '--text', rand: '--border', lijn: '--separator', pictogram: '--icon-ink' }[facet] ?? null;
}

function inferFacet(row, context) {
  if (row.property === 'filter' && row.value.includes('drop-shadow(')) return 'schaduw';
  if (row.group === 'vlak' && /^fill$/.test(row.property) && /note-label|text|caption/.test(context)) return 'tekst';
  if (row.group === 'vlak' && /score-playhead\b/.test(context)) return 'lijn';
  if (row.group !== 'gemengd' && row.group !== 'variabele') return row.group;
  if (/stroke|line|caret/.test(row.property)) return 'lijn';
  if (/color|ink/.test(row.property)) return 'tekst';
  if (/backdrop|surface|accent|background/.test(context)) return 'vlak';
  return 'overig';
}

export function colourRole(row) {
  const choices = row.selectors?.length ? row.selectors : [row.selector];
  const classified = choices.map((selector) => {
    const context = (selector || '') + ' ' + row.property;
    const facet = inferFacet(row, context);
    return { role: semanticRole(row, facet, context), facet, context };
  });
  const { role, facet, context } = classified[0];
  const roles = [...new Set(classified.map((item) => item.role).filter(Boolean))];
  const joint = roles.length > 1 ? 'Gedeelde declaratie met meerdere functies' : null;
  const owner = row.owner ?? joint ?? (!role ? 'Functie van deze variabele bevestigen' : null);
  const layer = facet === 'vlak' || row.group === 'vlak' ? (layers.has(role) ? role : layerFor(context)) : null;
  return { role: role ?? '--unresolved-decoration', facet, layer, owner, ...(joint ? { roles } : {}) };
}

export function familyOf(role) {
  if (role.startsWith('--theory')) return 'Akkoordtheorie en figuren';
  if (role.startsWith('--paper')) return 'Blad en afdruk';
  if (role.startsWith('--shadow') || shadowRoles.has(role)) return 'Schaduw en afdekking';
  if (/^--(?:playhead|transport|tempo)/.test(role)) return 'Afspelen en tempo';
  if (/^--(?:warning|danger|success|progress)/.test(role)) return 'Status en waarschuwingen';
  if (/^--(?:selection|focus|accent|on-accent|nav-active|amber|control|icon)/.test(role))
    return 'Bediening, selectie en focus';
  if (/^--(?:heading|text|link)/.test(role)) return 'Koppen, tekst en links';
  return 'Vlaklagen, randen en lijnen';
}
