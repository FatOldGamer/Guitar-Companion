import assert from 'node:assert/strict';
import { deltaE as cie76 } from './colour-plan-model.mjs';
import { colourRole as oldColourRole } from './colour-plan-roles.mjs';
import { colourRows, coverageLookup, fixedPalette, pastRoleLookup } from './d31-colour-input.mjs';
import { roles, shadow, themes } from './d31-colour-roles.mjs';

export const formula = 'CIE76 (D65, sRGB), bij transparantie na compositie op dezelfde ondergrond';
const byRole = new Map(roles.map((item) => [item.role + '/' + item.facet, item]));
const selected = /\[aria-(?:selected|pressed)\s*=\s*['"]?true\b|\[aria-current|:checked|\bis-(?:selected|current|active)\b/;
const focus = /:focus(?:-visible|-within)?\b/;
const mediaScope = (row) => row.at.some((entry) => /@media[^\n]*\bprint\b/.test(entry));
const lightCardHeadings = new Set(['.chord-grip-preview > h3', '.export-card h3, .export-card strong']);

function facetOf(row, past) {
  const { property: p, value, selector: q } = row;
  if (p === 'box-shadow' || p === 'text-shadow' || p === 'filter') {
    if (/score-playhead\b/.test(q)) return 'schaduw';
    const line = /^inset\s+(?:-?\d+(?:\.\d+)?px\s+0|0\s+-?\d+(?:\.\d+)?px)\s+var\(/;
    return line.test(value) ? 'lijn' : 'schaduw';
  }
  if (/^outline|^border(?:-|$)/.test(p)) return /playhead/.test(q) ? 'lijn' : 'rand';
  if (/^(?:text-decoration|stroke)/.test(p)) return 'lijn';
  if (/(?:^color$|caret-color|-webkit-text-fill-color)/.test(p) || p === 'fill' && /text|note-label/.test(q))
    return /(?:ui-icon|part-symbol|\.symbol\b)/.test(q) ? 'pictogram' : 'tekst';
  if (/background|fill|accent-color|scrollbar-color/.test(p)) return /score-playhead/.test(q) ? 'lijn' : 'vlak';
  if (p.startsWith('--')) {
    const inferred = /shadow|halo/.test(p) ? 'schaduw' : /border|outline|edge/.test(p) ? 'rand'
      : /(?:nth|line|stroke|playhead)/.test(p) ? 'lijn' : /ink|muted|txt/.test(p) ? 'tekst' : 'vlak';
    return ['vlak', 'tekst', 'rand', 'lijn', 'schaduw', 'pictogram'].includes(past?.facet) ? past.facet : inferred;
  }
  return 'vlak';
}

function states(row, facet, prior) {
  const q = row.selector + ' ' + row.property;
  if (/score-playhead|playback-cursor/.test(q)) return facet === 'schaduw' ? '--playhead-halo' : '--playhead';
  if (q.includes('::backdrop')) return '--scrim';
  if (/transport-play|\.transport-bar[^,]*\.button\.primary/.test(q) && ['vlak', 'rand'].includes(facet))
    return facet === 'rand' ? '--transport-edge' : '--transport';
  if (/\.d5-station|\.nav-button\.active/.test(q) && selected.test(q))
    return facet === 'lijn' ? '--nav-active' : facet === 'vlak' ? '--nav-surface' : null;
  if (facet === 'schaduw') {
    if (/^inset|drop-shadow|text-shadow/.test(row.value + row.property)) return '--shadow-tint';
    if (prior?.startsWith('--shadow')) return prior;
    if (/modal|dialog|d5-note-tools/.test(q)) return '--shadow-3';
    if (/menu|pane|popover|flyout|tool-window/.test(q)) return '--shadow-2';
    return '--shadow-1';
  }
  if (/invalid|\.error\b|\bdanger\b/.test(q))
    return ({ vlak: '--danger-tint', tekst: '--danger', rand: '--danger-border' })[facet];
  if (/warning|attention|caution|recognition-note|fit-warning/.test(q))
    return ({ vlak: '--warning-tint', tekst: '--warning-ink', rand: '--warning' })[facet];
  if (/\.success|\.valid(?:\b|[.])|\bverified\b|\bis-ready\b/.test(q))
    return ({ vlak: '--success-tint', tekst: '--success', rand: '--success-border' })[facet];
  return null;
}

function baseRole(row, facet, past) {
  const q = row.selector + ' ' + row.property;
  if (facet === 'tekst' && row.property === 'color' && lightCardHeadings.has(row.selector))
    return '--heading-on-light-surface';
  const name = states(row, facet, past?.role);
  if (name && byRole.has(name + '/' + facet)) return name;
  if (past?.owner === 'Groene koppen' && facet === 'tekst') return '--heading';
  if (facet === 'tekst' && /(?:^|[\s>])h[1-4](?:$|[\s.:#\[])|[.#][\w-]*(?:heading|title)(?=$|[:\[])/.test(row.selector))
    return '--heading';
  if (past?.role?.startsWith('--theory') && byRole.has(past.role + '/' + facet)) return past.role;
  if (focus.test(q)) return ({ rand: '--focus', lijn: '--focus-line', vlak: '--focus-surface', tekst: '--focus-ink' })[facet] ?? '--icon-ink';
  if (selected.test(q)) return ({ rand: '--selection-outline', lijn: '--selection-line', vlak: '--accent-tint', tekst: '--selection-ink' })[facet] ?? '--icon-ink';
  if (/btn-primary|button\.primary|d5-(?:chord|export)-primary/.test(q))
    return ({ vlak: '--accent', rand: '--accent-outline', tekst: '--on-accent' })[facet] ?? '--icon-ink';
  const onPaper = mediaScope(row) || /\.paper(?:\b|\.)|--sheet-(?:ink|edge)|#music-sheet.+notation/.test(q);
  if (onPaper && facet === 'vlak' && (row.token === '--sheet-white' || row.colour === '#ffffff')) return '--sheet-white';
  if (onPaper) return ({ rand: '--paper-edge', lijn: '--paper-line', tekst: '--paper-ink', vlak: '--paper-tint' })[facet] ?? '--icon-ink';
  if (past?.owner && facet === 'vlak') return /tool|window|pane|header|modal/.test(q) ? '--panel' : '--elevated';
  if (byRole.has(row.token + '/' + facet)) return row.token;
  if (byRole.has(past?.role + '/' + facet)) return past.role;
  const historical = oldColourRole({ ...row, group: facet }).role;
  if (byRole.has(historical + '/' + facet)) return historical;
  if (facet === 'tekst' && /h[1-4]\b|heading|title/.test(q)) return '--heading';
  if (facet === 'vlak' && /:hover/.test(q)) return '--panel-hover';
  if (facet === 'vlak' && /source-preview|sheet-scroll|paper-view/.test(q)) return '--backdrop';
  if (facet === 'vlak' && /window|pane|header|modal|driver/.test(q)) return '--panel';
  return ({ rand: '--border', lijn: '--separator', vlak: '--elevated', tekst: '--text', schaduw: '--shadow-1' })[facet] ?? '--icon-ink';
}

function matteColor(value, backdrop) {
  if (!/^#[a-f0-9]{6}(?:[a-f0-9]{2})?$/i.test(value)) return null;
  if (value.length === 7) return value;
  const alpha = parseInt(value.slice(7), 16) / 255;
  return '#' + [1, 3, 5].map((index) => {
    const color = parseInt(value.slice(index, index + 2), 16), base = parseInt(backdrop.slice(index, index + 2), 16);
    return Math.round(color * alpha + base * (1 - alpha)).toString(16).padStart(2, '0');
  }).join('');
}

function difference(first, second, backdrop) {
  const a = matteColor(first, backdrop), b = matteColor(second, backdrop);
  return a && b ? cie76(a, b) : null;
}

function nearest(row, role, matte) {
  return role.hues[row.theme].map((value) => ({ value, difference: difference(row.colour, value, matte) }))
    .sort((a, b) => (a.difference ?? Infinity) - (b.difference ?? Infinity))[0];
}

function choices(row, role) {
  const q = row.selector;
  const list = [role];
  if (role === '--border' && /button|select|input|\.choice|chip/.test(q)) list.push('--control-border');
  if (role === '--text' && /small|hint|description|caption|meta|help/.test(q)) list.push('--text-muted');
  if (role === '--text' && /\.link\b|\ba(?=[.# :\[])/.test(q)) list.push('--link');
  return list;
}

function candidate(row, facet, name) {
  const matte = /paper|sheet|playhead/.test(name) ? '#ffffff' : byRole.get('--surface/vlak').hues[row.theme][0];
  const compatible = choices(row, name).map((role) => byRole.get(role + '/' + facet));
  const original = compatible[0];
  const first = nearest(row, original, matte);
  if (first.difference === null || first.difference <= 10) return { ...first, role: original, matte };
  const options = compatible.slice(1).map((item) => ({ ...nearest(row, item, matte), role: item }))
    .filter(({ difference: distance }) => distance !== null && distance <= 10)
    .sort((a, b) => a.difference - b.difference);
  return { ...(options[0] ?? { ...first, role: original }), matte };
}

function adoptedStatus(from, to, distance) {
  if (from === to) return 'zelfde-waarde';
  if (distance === null) return 'beeld-en-betekenis';
  if (distance <= 6) return 'binnen-6';
  if (distance <= 10) return 'beeld-6-tot-10';
  return 'eigen-betekenis-met-beeld';
}

function explanation(row, role, past, status) {
  const component = row.selector || row.property;
  if (role.role === '--heading-on-light-surface')
    return 'Het greepvoorbeeld en de exportgeschiedenis houden een lichte kaart in elk thema. Deze kop gebruikt daarom dezelfde donkere inkt als papier.';
  if (past?.owner === 'Groene koppen') return 'De kop behoudt zijn hiërarchie en krijgt de herkenbare kopkleur van het thema.';
  if (past?.owner === 'Warme aardetinten') return 'Koele themakleur voor hetzelfde onderdeel. Waarschuwingen, afspelen en theorie behouden hun eigen signaalfunctie.';
  if (status !== 'eigen-betekenis-met-beeld') return role.name;
  return `${role.name}. Bij ${component.replaceAll(/\s+/g, ' ')} is dit een voorstel voor de betekenis van de bediening, geen samenvoeging op basis van kleurnabijheid.`;
}

function assign(row, lookup, covered) {
  const past = lookup(row), facet = facetOf(row, past);
  const originalRole = baseRole(row, facet, past);
  const { role, value: to, difference: distance, matte } = candidate(row, facet, originalRole);
  const delta = distance === null ? null : +distance.toFixed(3);
  const status = adoptedStatus(row.colour, to, distance);
  const owner = past?.owner === 'Groene koppen' || past?.owner === 'Warme aardetinten' ? past.owner : null;
  return { ...row, role: role.role, roleFrom: past?.role ?? null, roleInPlan: originalRole, theme: row.theme,
    facet, to, delta, status, owner, historicalIds: past?.historicalIds ?? [], coverage: covered(row), method: formula,
    meaning: explanation(row, role, past, status), matte: row.colour.length === 9 || to.length === 9 ? matte : null,
    requiresBeforeAfter: !!owner || status.startsWith('eigen-') || status.startsWith('beeld-') };
}

function sorted(values) {
  return [...new Set(values)].sort();
}

function historicalHold(previous) {
  return sorted(previous.applications.filter(({ owner }) => owner).map(({ hex }) => hex));
}

function themesSummary(assignments, fixed) {
  const output = {};
  for (const theme of themes) {
    const assignmentsHere = assignments.filter((row) => row.theme === theme);
    const values = sorted([...roles.flatMap(({ hues }) => hues[theme]), ...fixed[theme].map(({ value }) => value)]);
    const old = sorted([...assignmentsHere.map(({ colour }) => colour), ...fixed[theme].map(({ value }) => value)]);
    const withOldOwnerColours = sorted([...values, ...assignmentsHere.filter(({ owner }) => owner).map(({ colour }) => colour)]);
    output[theme] = { before: old.length, after: values.length,
      fixed: fixed[theme].length, feasibleWithoutRemoval: values.length <= 100, values,
      withOldOwnerColours: withOldOwnerColours.length,
      table: roles.map((role) => {
        const uses = assignmentsHere.filter((row) => row.role === role.role && row.facet === role.facet);
        const before = sorted(uses.map(({ colour }) => colour));
        return { role: role.role, facet: role.facet, group: role.group, budget: role.budget, before,
          after: sorted(role.hues[theme]), live: uses.filter(({ coverage }) => coverage.state === 'in-beeld-gemeten').length,
          assignments: uses.length };
      }),
    };
  }
  return output;
}

function unfinishedColours(rows) {
  const unused = [];
  for (const [value, occurrences] of Map.groupBy(rows, ({ colour }) => colour)) {
    if (occurrences.length && occurrences.every(({ coverage }) => coverage.state === 'niet-gezien-in-gemeten-routes'))
      unused.push({ value, declarations: occurrences.map(({ file, line, selector, property }) => ({ file, line, selector, property })) });
  }
  return unused;
}

export function buildColourProposal(previous, baseline, source, coverage) {
  const fix = Object.fromEntries(themes.map((theme) => [theme, fixedPalette(baseline, theme)]));
  const oldHolds = historicalHold(previous);
  const history = Object.fromEntries(themes.map((theme) => {
    const { fixed: count, ownerHeld, lowerBound } = previous.totals[theme];
    return [theme, { fixed: count, ownerHeld, lowerBound, independentLowerBound: fix[theme].length }];
  }));
  assert.equal(oldHolds.length, 55);
  assert.deepEqual(themes.map((theme) => fix[theme].length), [20, 27, 25]);
  const lookup = pastRoleLookup(previous), covered = coverageLookup(coverage);
  const applications = colourRows(source).map((row, id) => ({ id: id + 1, ...assign(row, lookup, covered) }));
  const links = Map.groupBy(applications.flatMap(({ id, historicalIds }) =>
    historicalIds.map((historical) => ({ historical, id }))), ({ historical }) => historical);
  const ownerHistory = previous.applications.filter(({ owner }) => owner === 'Groene koppen' || owner === 'Warme aardetinten')
    .map(({ id, owner, file, line, selector, property, token, hex }) => ({
      id, owner, file, line, selector, property, token, hex, applications: (links.get(id) ?? []).map((item) => item.id),
    }));
  const summary = themesSummary(applications, fix);
  const union = sorted(Object.values(summary).flatMap(({ values }) => values));
  const unionWithOldOwnerColours = sorted([...union, ...applications.filter(({ owner }) => owner).map(({ colour }) => colour)]);
  assert.ok(union.length <= 200 && Object.values(summary).every(({ feasibleWithoutRemoval }) => feasibleWithoutRemoval));
  assert.ok(Object.values(summary).flatMap(({ table }) => table).every(({ budget, after }) => after.length <= budget));
  return { schema: 'd31-kleurplan-v1', formula, baseline: 'v0.6d.11-opmaak', fixedSource: 'v0.6d.10',
    limits: { perTheme: 100, union: 200 }, fixed: fix, history, historicalHold: oldHolds,
    coverageBaseline: coverage?.baseline ?? null, coverageRoutes: coverage?.routes ?? [],
    coverageSummary: {
      complete: coverage?.complete ?? false,
      expected: coverage?.expectedRoutes?.length ?? 0,
      routes: coverage?.routes?.length ?? 0,
      states: coverage?.surfaces?.length ?? 0,
      rules: coverage?.rules?.length ?? 0,
    },
    summary, union, unionWithOldOwnerColours, roles, shadow, historicalPalette: previous.historicalValues, applications, ownerHistory,
    proposedRemovals: unfinishedColours(applications) };
}
