import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import postcss from 'postcss';
import { inspectStyles } from './style-census.mjs';

const [mapFile, output, sourceDirectory = 'src'] = process.argv.slice(2);
if (!mapFile || !output) throw new Error('Gebruik: node tools/build-role-colour-sheet.mjs <kleurkaart> <uitvoermap> [bronmap].');

const roleNotes = {
  '--playhead': ['Speellijn', 'De lopende tel. Vergelijk lijn en kop op wit muziekpapier en in alle thema’s.'],
  '--playhead-halo': ['Contour van de speellijn', 'Houd de smalle aftekening rond de speellijn onafhankelijk van de lijnkleur.'],
  '--amber': ['Amber', 'Gedeelde basiskleur. Transport, navigatie, merk en overige amberacties houden hun eigen functie.'],
  '--transport': ['Afspelentoets', 'Afspelen heeft een eigen rol. Houd de toets herkenbaar in rust, focus en afspelen.'],
  '--nav-active': ['Actieve werkplek', 'De markering van de geselecteerde werkplek. Controleer rand en vlak afzonderlijk.'],
  '--theory-tonic': ['Tonica', 'T in schema, legenda en theoretische uitleg.'],
  '--theory-subdominant': ['Subdominant', 'S in schema, legenda en theoretische uitleg.'],
  '--theory-dominant': ['Dominant', 'D in schema, legenda en theoretische uitleg.'],
  '--theory-ink': ['Theorietekst', 'Leesbare tekst binnen de muziekanalyse.'],
  '--theory-key': ['Toonsoort', 'Toonsoortmarkering in analyse en legenda.'],
  '--theory-secondary': ['Tussendominant', 'Toelichting bij een tijdelijke dominantfunctie.'],
  '--theory-cadence': ['Slotbeweging', 'Alleen voor informatie over cadensen.'],
  '--theory-line': ['Theoriefiguur en lijnen', 'Hals, verbindingen, diagrammen en markeringen.'],
  '--heading': ['Koppen', 'Groene koppen wachten op een keuze van de eigenaar.'],
  '--warning': ['Waarschuwing', 'Aandacht of twijfel. Houd waarschuwing visueel herkenbaar naast fout en succes.'],
  '--warning-tint': ['Waarschuwingsvlak', 'De vulling bij de waarschuwing heeft een eigen contrast met de tekst.'],
  '--danger-tint': ['Foutvlak', 'Achtergrond voor een fout of ongeldige invoer.'],
  '--icon-muted': ['Gedempt pictogram', 'Alleen bij een gedempte of uitgeschakelde bediening.'],
  '--shadow-1': ['Schaduw 1 · licht', 'Licht verhoogde kaart, knop of bronvoorbeeld.'],
  '--shadow-2': ['Schaduw 2 · zwevend', 'Popover, keuzelijst en secundair paneel.'],
  '--shadow-3': ['Schaduw 3 · dialoog', 'Venster boven de werkruimte.'],
  '--backdrop': ['Achtergronddoek', 'Vlak rondom het papier of een voorvertoning.'],
  '--scrim': ['Scrim', 'Doorschijnende bedekking achter een modaal venster. Beoordeel op dezelfde ondergrond.'],
  '--shadow-tint': ['Tint', 'Inwendige licht- of schaduwtint. Focusranden en betekenisvolle lijnen tellen apart.'],
};

const steps = {
  'tot-6': 'Tot ΔE 6 · functie en eigenschap komen overeen',
  'tot-10-met-beeld': 'Boven ΔE 6 t/m 10 · vóór en na per venster vereist',
  'eigen-rol': 'Eigen rol of oorspronkelijke waarde behouden',
  'eigenaar': 'Wacht op de eigenaar',
  'controle': 'Functie of eigenschap vraagt controle',
  'ongebruikt': 'Geen verwijzing gevonden',
};

const propertyNames = {
  tekst: 'Tekst', rand: 'Rand', vlak: 'Vlak', lijn: 'Lijn', schaduw: 'Schaduw',
  pictogram: 'Pictogram', variabele: 'Variabele', gemengd: 'Gemengd',
};

const namedSources = new Map([
  ['--playhead', '--palette-1565b7'], ['--nav-active', '--palette-e89556'],
  ['--amber', '--palette-f2b85f'], ['--warning', '--palette-c59031'],
]);

const refs = (value) => [...value.matchAll(/var\(\s*(--[\w-]+)/g)].map(([, name]) => name);
const isHex = (value) => /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(value);
const list = (values) => [...new Set(values)];
const escape = (text) => String(text ?? '').replace(/[&<>"']/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

function declarations(styles) {
  const rows = [];
  for (const { file, ast } of styles) ast.walkDecls((decl) => {
    const selector = decl.parent.selector ?? '';
    const at = [];
    for (let node = decl.parent; node; node = node.parent)
      if (node.type === 'atrule') at.unshift('@' + node.name + ' ' + node.params);
    rows.push({ file, line: decl.source.start.line, column: decl.source.start.column, selector,
      property: decl.prop, value: decl.value, at, refs: refs(decl.value) });
  });
  return rows;
}

function scopeOf(row) {
  const theme = row.selector.match(/data-interface-theme\s*=\s*['"]?(dark|contrast|light)\b/)?.[1];
  if (row.at.some((entry) => entry.includes('print'))) return 'papier';
  return theme ?? 'basis';
}

function propertyGroup({ property, value, selector }) {
  if (property.startsWith('--')) return 'variabele';
  if (property === 'text-shadow') return 'schaduw';
  if (property === 'box-shadow') {
    if (/^inset\s+(?:-?\d+(?:\.\d+)?px\s+0|0\s+-?\d+(?:\.\d+)?px)\s+var\(/.test(value)) return 'lijn';
    if (/0\s+0\s+0\s+(?:\d|var\()/.test(value) || /\binset\s+(?:\d\w+\s+)?0\s+0\s/.test(value)) return 'rand';
    return 'schaduw';
  }
  if (/^(?:text-decoration|stroke)/.test(property)) return 'lijn';
  if (/^border/.test(property) && /(?:separator|divider|rule)\b/.test(selector)) return 'lijn';
  if (/^(?:border|outline)/.test(property)) return 'rand';
  if (/^(?:color|-webkit-text-fill-color|caret-color)$/.test(property))
    return /(?:part-symbol|ui-icon|icon-muted|\.symbol\b)/.test(selector) ? 'pictogram' : 'tekst';
  if (property === 'fill') return /(?:svg|icon|symbol)/.test(selector) ? 'pictogram' : 'vlak';
  if (/^(?:background|accent-color|scrollbar-color)/.test(property)) return 'vlak';
  return 'gemengd';
}

function theoryRole(context) {
  if (/data-harmony-role\s*=\s*['"]T|--d5-tonic\b/.test(context)) return '--theory-tonic';
  if (/data-harmony-role\s*=\s*['"]S|--d5-subdominant\b/.test(context)) return '--theory-subdominant';
  if (/data-harmony-role\s*=\s*['"]D|--d5-dominant\b/.test(context)) return '--theory-dominant';
  if (/data-secondary\b/.test(context)) return '--theory-secondary';
  if (/data-cadence\b/.test(context)) return '--theory-cadence';
  if (/score-theory-key|d5-key-chip/.test(context)) return '--theory-key';
  return null;
}

function controlShadow({ selector, value }) {
  if (/\binset\b/.test(value) || /\btext-shadow\b/.test(selector)) return '--shadow-tint';
  if (/::backdrop/.test(selector)) return '--scrim';
  if (/\b(?:modal|dialog)\b/.test(selector)) return '--shadow-3';
  if (/\b(?:popover|flyout|menu|drawer|picker|floating|tool-window)\b/.test(selector)) return '--shadow-2';
  return '--shadow-1';
}

const specialized = [
  [/\b(?:score-playhead|playback-cursor)\b/, '--playhead-halo', ['rand', 'schaduw']],
  [/\b(?:score-playhead|playback-cursor)\b/, '--playhead'],
  [/::backdrop|\bscrim\b/, '--scrim', ['vlak']],
  [/\btransport-play\b|\.transport-bar[^,]*\.button\.primary\b/, '--transport', ['vlak', 'rand']],
  [/\bnav-button\.active\b|\[aria-current=['"](?:page|location)['"]\]\s*::(?:before|after)|\.d5-station[^,]*\[aria-current/, '--nav-active', ['vlak', 'rand', 'lijn']],
  [/\.button\.amber\b/, '--amber', ['vlak', 'rand']],
  [/\b(?:warning|caution|notice\.warn)\b/, '--warning-tint', ['vlak']],
  [/\b(?:warning|caution|notice\.warn)\b/, '--warning'],
  [/invalid|\.error\b|\bdanger\b/, '--danger-tint', ['vlak']],
  [/invalid|\.error\b|\bdanger\b/, '--danger', ['tekst']],
  [/\b(?:sheet-scroll|d5-paper-scroll|progression-sheet-preview|paper-view|source-review-pane)\b/, '--backdrop', ['vlak']],
  [/\b(?:ui-icon|icon-muted|part-symbol)\b[^,]*(?:disabled|muted)|(?:disabled|muted)[^,]*\b(?:ui-icon|icon-muted|part-symbol)\b/, '--icon-muted', ['pictogram']],
  [/:focus-visible|:focus-within/, '--focus', ['rand']],
  [/\b(?:is-selected|selected|current)\b|\[aria-(?:pressed|selected|current)\s*=|\[data-active/, '--accent-tint', ['vlak']],
  [/:hover/, '--panel-hover', ['vlak']],
  [/\.btn-primary\b|\.button\.primary\b/, '--on-accent', ['tekst']],
  [/\.btn-primary\b|\.button\.primary\b/, '--accent', ['vlak']],
  [/\b(?:button|select|input|textarea)\b/, '--control-border', ['rand']],
  [/\b(?:button|select|input|textarea|tile|card|chip|field)\b/, '--elevated', ['vlak']],
  [/\.workspace-body|\.d5-center|\.companion-shell\s*$/, '--surface', ['vlak']],
  [/\.modal\b|\.tool-panel\b|\.workspace-header\b|\.transport-bar\b|\.workspace-tools\b/, '--panel', ['vlak']],
  [/(?:^|[\s>])h[1-4](?:$|[\s.:#\[])|(?:^|[\s>.#])[a-z-]*(?:heading|title)(?=$|[:\[])/, '--heading', ['tekst']],
  [/\b(?:link|anchor)\b|(^|\s|,)a[:.\s>,+~\[]/, '--link', ['tekst']],
  [/\b(?:hint|caption|muted|label|help|description|small)\b/, '--text-muted', ['tekst']],
];

function classify(row) {
  const group = propertyGroup(row);
  const context = row.selector;
  const harmonic = theoryRole(context);
  let role = harmonic;
  if (!role && group === 'schaduw') role = row.property === 'text-shadow' ? '--shadow-tint' : controlShadow(row);
  if (!role) role = specialized.find(([pattern, , groups]) => pattern.test(context) && (!groups || groups.includes(group)))?.[1];
  if (!role && /\b(?:score-theory|d5-neck|d5-theory|harmony-visual|harmony-scale)\b/.test(context))
    role = group === 'tekst' ? '--theory-ink' : '--theory-line';
  if (!role && group === 'rand') role = '--border';
  if (!role) role = { tekst: '--text', pictogram: '--icon-ink', lijn: '--separator' }[group] ?? null;
  return { group, role };
}

function selectorUses(row, origin = null) {
  const branches = postcss.list.comma(row.selector);
  return (branches.length ? branches : [row.selector]).map((selector) => {
    const result = classify({ ...row, selector });
    const amber = origin?.property === '--amber' && !['--nav-active', '--transport'].includes(result.role);
    return { ...result, role: theoryRole(`${origin?.selector ?? ''} ${origin?.property ?? ''}`)
      ?? (amber ? '--amber' : result.role), selector };
  });
}

// A custom property definition can be the source of several jobs. Follow it to
// its CSS use sites and keep the roles distinct instead of picking one.
function classifyUses(rows) {
  const grouped = Map.groupBy(rows.flatMap((row) => row.refs.map((ref) => ({ ref, row }))), ({ ref }) => ref);
  function resolveConsumers(name, seen) {
    if (seen.has(name)) return [];
    const visited = new Set([...seen, name]);
    return (grouped.get(name) ?? []).flatMap(({ row }) =>
      row.property.startsWith('--') ? resolveConsumers(row.property, visited) : [row]);
  }
  return (row) => {
    if (!row.property.startsWith('--'))
      return [...Map.groupBy(selectorUses(row), ({ group, role }) => `${group}/${role}`).values()]
        .map((items) => ({ group: items[0].group, role: items[0].role, selectors: list(items.map(({ selector }) => selector)) }));
    const uses = resolveConsumers(row.property, new Set()).flatMap((consumer) =>
      selectorUses(consumer, row).map((classified) => ({ ...classified, consumer })));
    const roles = Map.groupBy(uses,
      ({ group, role }) => `${group}/${role}`);
    const semantic = [...roles.values()].map((items) => ({
      group: items[0].group, role: items[0].role, via: items.length,
      examples: items.slice(0, 3).map(({ consumer }) => ({ file: consumer.file, line: consumer.line,
        selector: consumer.selector, property: consumer.property })),
    }));
    return semantic.length ? semantic : [{ group: 'variabele', role: null }];
  };
}

function themeReferences(rows) {
  const definitions = new Map();
  for (const row of rows.filter(({ file, selector, property }) =>
    file === 'styles/tokens.css' && selector === ':root' && property.startsWith('--'))) {
    definitions.set(row.property, row.value);
  }
  const byTheme = new Map(['basis', 'dark', 'contrast'].map((theme) => [
    theme, new Map([...definitions, ...rows.filter((row) => row.file === 'styles/tokens.css'
      && row.selector.startsWith(':root') && !row.selector.includes('data-genre')
      && scopeOf(row) === theme && row.property.startsWith('--')).map(({ property, value }) => [property, value])]),
  ]));
  function valueOf(name, definitions, seen = new Set()) {
    if (seen.has(name)) return null;
    const value = definitions.get(name);
    if (!value) return null;
    if (isHex(value)) return value;
    const singleAlias = value.match(/^var\(\s*(--[\w-]+)\s*\)$/)?.[1];
    return singleAlias ? valueOf(singleAlias, definitions, new Set([...seen, name])) : null;
  }
  return (role) => Object.fromEntries([...byTheme].map(([theme, defs]) => [theme, valueOf(role, defs)]));
}

function rgb(hex) {
  return hex.slice(1, 7).match(/../g).map((part) => parseInt(part, 16));
}

function lab(hex) {
  const [r, g, b] = rgb(hex).map((value) => {
    const c = value / 255;
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  });
  const [x, y, z] = [
    (.4124564 * r + .3575761 * g + .1804375 * b) / .95047,
    .2126729 * r + .7151522 * g + .072175 * b,
    (.0193339 * r + .119192 * g + .9503041 * b) / 1.08883,
  ].map((v) => v > (6 / 29) ** 3 ? Math.cbrt(v) : v / (3 * (6 / 29) ** 2) + 4 / 29);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function difference(first, second) {
  if (!isHex(first) || !isHex(second) || (first.slice(7) || 'ff') !== (second.slice(7) || 'ff')) return null;
  const target = lab(second);
  return +Math.hypot(...lab(first).map((value, index) => value - target[index])).toFixed(3);
}

function ownerDecision(hex, { group, role }) {
  const [r, g, b] = rgb(hex);
  if (role === '--heading' && g >= r + 8 && g >= b + 8) return 'Groene koppen';
  const brownFunction = ['--heading', '--surface', '--panel', '--elevated', '--text', '--text-muted', '--border',
    '--control-border', '--separator', '--backdrop', '--shadow-tint', null].includes(role);
  if (brownFunction && ['vlak', 'tekst', 'rand', 'lijn', 'schaduw'].includes(group) && r >= g + 4
    && g >= b + 4 && r - b >= 20 && r - g <= (g - b) * 2.2 && b > 24) return 'Warme aardetinten';
  return null;
}

const allWindows = ['Schrijven', 'Akkoorden', 'Oefenen', 'Bronnen', 'Uitvoer', 'Instellingen', 'Greepvenster', 'Kaarten'];

function affectedWindows(row, role) {
  const context = `${row.file} ${row.selector}`;
  if (role === '--heading' || role === '--nav-active' || /workspace-header|part-tabs|transport-bar/.test(context))
    return allWindows;
  if (/progression-|chord-cards/.test(context)) return ['Greepvenster', 'Kaarten'];
  if (/d5-(?:source|original)|source-review/.test(context)) return ['Bronnen'];
  if (/practice|mixer/.test(context)) return ['Oefenen'];
  if (/d5-(?:chord|neck)|harmony/.test(context)) return ['Akkoorden', 'Greepvenster'];
  if (/output|export/.test(context)) return ['Uitvoer'];
  if (/setting|interface-appearance/.test(context)) return ['Instellingen'];
  if (/entry|notation/.test(context)) return ['Schrijven'];
  return allWindows;
}

function propose(row, semantic, hex, references, mixed) {
  const { group, role } = semantic;
  const scope = scopeOf(row);
  const owner = ownerDecision(hex, semantic);
  const reference = references(role);
  const deltaByTheme = Object.fromEntries(Object.entries(reference).map(([theme, value]) => [theme, difference(hex, value)]));
  const delta = scope === 'papier' ? null : deltaByTheme[scope];
  const propertySpecific = !mixed && role && !['gemengd', 'variabele', 'schaduw'].includes(group)
    && !row.value.includes('gradient(') && !['--scrim', '--shadow-tint'].includes(role);
  let decision = 'eigen-rol';
  if (owner) decision = 'eigenaar';
  else if (!role || mixed || !propertySpecific && role && delta !== null && delta <= 10) decision = 'controle';
  else if (propertySpecific && delta !== null && delta <= 6) decision = 'tot-6';
  else if (propertySpecific && delta !== null && delta <= 10) decision = 'tot-10-met-beeld';
  return { group, role, scope, decision, owner, reference, delta, deltaByTheme,
    selectors: semantic.selectors,
    evidence: decision === 'tot-10-met-beeld' ? { status: 'ontbreekt', windows: affectedWindows(row, role) } : null,
    ...('via' in semantic ? { via: semantic.via, consumers: semantic.examples } : {}),
  };
}

function trace(map, rows, currentRows) {
  const colors = Map.groupBy(map.colors.filter(({ token }) => token.startsWith('--palette-')), ({ token }) => token);
  const occurrences = Map.groupBy(rows.flatMap((row) => row.refs.map((token) => ({ token: namedSources.get(token) ?? token, row }))),
    ({ token }) => token);
  const semantics = classifyUses(rows);
  const references = themeReferences(currentRows);
  return [...colors].map(([token, swatches]) => {
    const hex = swatches[0].output;
    assert.ok(isHex(hex), token);
    assert.ok(swatches.every(({ output: value }) => value === hex), token);
    const locations = (occurrences.get(token) ?? []).map(({ row }) => {
      const { refs: _ignored, ...source } = row;
      const uses = semantics(row);
      return { ...source, uses: uses.map((use) => propose(row, use, hex, references, uses.length > 1)) };
    });
    const exactName = [...namedSources].find(([, legacy]) => legacy === token)?.[0];
    return { token, hex, exactName: exactName && references(exactName).basis === hex ? exactName : null,
      count: locations.length, sourceCount: swatches.reduce((sum, row) => sum + row.occurrences, 0),
      origin: swatches.map(({ input, occurrences, deltaE }) => ({ input, occurrences, deltaE })),
      locations,
    };
  });
}

function usesByRole(colors) {
  const uses = colors.flatMap(({ locations, ...color }) => locations.length
    ? locations.flatMap(({ uses, ...where }) => uses.map((use) => ({ ...color, ...where, ...use })))
    : [{ ...color, group: 'variabele', role: null, decision: 'ongebruikt', delta: null }]);
  return Map.groupBy(uses, ({ group, role }) => `${group}/${role ?? 'te-bepalen'}`);
}

function reportRows(uses) {
  const merged = Map.groupBy(uses, ({ token, decision, owner, delta, scope }) => [token, decision, owner, delta, scope].join('/'));
  return [...merged.values()].sort(([a], [b]) => (a.delta ?? Infinity) - (b.delta ?? Infinity) || a.hex.localeCompare(b.hex));
}

function swatch(hex) {
  return hex ? `<span class="sample" style="--sample:${hex}"></span><code>${hex}</code>` : '—';
}

function example(row) {
  return `${row.file}:${row.line} · ${row.selector || row.at.at(-1) || 'CSS'} · ${row.property}`;
}

function roleTable(key, uses) {
  const [property, role] = key.split('/');
  const [label, note] = roleNotes[role] ?? [role === 'te-bepalen' ? 'Te bepalen' : role,
    'Vergelijk alleen toepassingen met dezelfde functie en eigenschap.'];
  return `<details class="role" data-role="${escape(role)}" open><summary>
    <strong>${escape(propertyNames[property])} · ${escape(label)}</strong> <code>${escape(role)}</code>
    <span>${uses.length} gebruiksregels</span></summary><p>${escape(note)}</p><table>
    <thead><tr><th>Kleur in 0.6d.10</th><th>Rolwaarde in dit thema</th><th>ΔE</th><th>Beoordeling</th><th>Gebruik per declaratie</th></tr></thead>
    <tbody>${reportRows(uses).map((items) => {
      const row = items[0];
      const details = row.file ? `<details><summary>${escape(example(row))}${items.length > 1 ? ` · +${items.length - 1}` : ''}</summary>
        <ul>${items.map((item) => `<li>${escape(example(item))}${item.via ? ` → ${item.via} gebruiksplekken via alias` : ''}</li>`).join('')}</ul></details>`
        : 'Geen verwijzing in de onderzochte CSS';
      return `<tr data-decision="${row.decision}"><td><a href="#${row.token}">${swatch(row.hex)}</a></td>
        <td>${swatch(row.reference?.[row.scope])} <small>${escape(row.scope)}</small></td>
        <td>${row.delta?.toLocaleString('nl-NL') ?? '—'}</td>
        <td>${escape(steps[row.decision])}${row.owner ? ` · ${escape(row.owner)}` : ''}
        ${row.evidence ? `<small class="proof-windows">${escape(list(items.flatMap(({ evidence }) => evidence.windows)).join(', '))}</small>` : ''}
        </td><td>${details}</td></tr>`;
    }).join('')}</tbody></table></details>`;
}

function inventory(groups, currentRows) {
  const uses = [...groups.values()].flat();
  const roleColor = themeReferences(currentRows);
  return Object.entries(roleNotes).map(([role, [name, note]]) => {
    const observed = uses.filter((row) => row.role === role);
    return { role, name, note, reference: roleColor(role), uses: observed.length,
      properties: list(observed.map(({ group }) => group)),
      examples: observed.slice(0, 3).map(({ file, line, selector, property, value, hex }) =>
        ({ file, line, selector, property, value, hex })),
      currentUses: currentRows.filter(({ refs }) => refs.includes(role))
        .map(({ file, line, selector, property }) => ({ file, line, selector, property })),
    };
  });
}

function roleInventoryHtml(entries) {
  return `<details class="role" open><summary><strong>Afzonderlijke rollen en schaduwplan</strong></summary><table>
    <thead><tr><th>Rol</th><th>Basis</th><th>Donker</th><th>Hoog contrast</th><th>Functie en nog te toetsen</th></tr></thead>
    <tbody>${entries.map((entry) => `<tr><td><strong>${escape(entry.name)}</strong><br><code>${escape(entry.role)}</code></td>
      <td>${swatch(entry.reference.basis)}</td><td>${swatch(entry.reference.dark)}</td><td>${swatch(entry.reference.contrast)}</td>
      <td>${escape(entry.note)} <small>${entry.uses} historische toepassingen · ${entry.currentUses.length} rechtstreekse verwijzingen naar deze naam.</small></td>
    </tr>`).join('')}</tbody></table></details>`;
}

function html(colors, groups, counts, sourceLabel, roles) {
  return `<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Kleurenblad · Guitarist Companion 0.6d.10</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#e8eff4;color:#172635;font:14px/1.35 system-ui,sans-serif}
main{max-width:1540px;margin:auto;padding:28px}h1,h2,p{margin:0}h1{font-size:30px}
header p,.intro p{margin:7px 0}.intro{border-bottom:1px solid #879daf;padding-bottom:14px}
.overview{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:7px;margin:12px 0}
.overview div,.register article{background:#fff;border:1px solid #becbd6;border-radius:4px;padding:7px}
.register{display:grid;grid-template-columns:repeat(auto-fit,minmax(195px,1fr));gap:4px}
.register article{min-width:0}.register small,.role small{color:#4b6176}.register small{display:block;overflow-wrap:anywhere}
.role{margin:10px 0;background:#fff;border:1px solid #bdcbd9;border-radius:6px;overflow:hidden}
.role>summary{background:#edf3f7;padding:8px;cursor:pointer}.role>summary span{color:#4b6176;padding-left:9px}
.role>p{padding:6px 8px}table{width:100%;border-collapse:collapse;font-size:12px}
.proof-windows{display:block}
th,td{text-align:left;padding:4px 6px;border-top:1px solid #dfe7ed;vertical-align:top}th{background:#f5f8fa}
td:first-child,td:nth-child(2){min-width:124px}td details summary{overflow-wrap:anywhere;cursor:pointer}td ul{margin:4px 0;padding-left:20px}
.sample{width:24px;height:13px;border:1px solid #879daf;background:
linear-gradient(var(--sample),var(--sample)),repeating-conic-gradient(#d5dce1 0 25%,#fff 0 50%) 0/8px 8px;display:inline-block;margin-right:5px;vertical-align:-2px}
a{color:#265d96}code{font-size:12px}[data-decision="tot-6"] td:first-child{border-inline-start:4px solid #447866}
[data-decision="tot-10-met-beeld"] td:first-child{border-inline-start:4px solid #be8524}
[data-decision="eigenaar"] td:first-child{border-inline-start:4px solid #986756}
.controls{display:flex;flex-wrap:wrap;gap:12px;margin:14px 0}label{font-weight:650}select{font:inherit;margin-left:4px} [hidden]{display:none}
@media(max-width:700px){main{padding:12px}.role{overflow:auto}table{min-width:640px}}
</style><main><header class="intro"><h1>Kleurenblad · functie en eigenschap</h1>
<p>Alle ${colors.length} waarden uit het palet van 0.6d.10 zijn hieronder terug te vinden. Een waarde kan bij meerdere rollen staan, afhankelijk van de CSS-declaratie.</p>
<p>Bron ${escape(sourceLabel)}. De voorgestelde rolkleur komt uit de huidige bron. ΔE is CIE76 (D65) op dezelfde dekking. ‘Basis’ is de lichte rolwaarde. Leesbaarheid en kleurverloop worden in het toepasselijke thema gecontroleerd.</p>
<p>Er staan nog geen beelden van voorgestelde samenvoegingen boven ΔE 6 op dit blad. De beoordeling blijft daar open tot voor- en nabeeld per venster. Groene koppen en warme aardetinten wachten op de eigenaar.</p>
<div class="overview">${Object.entries(steps).map(([key, title]) => `<div><strong>${counts[key] ?? 0}</strong> · ${escape(title)}</div>`).join('')}</div>
</header>${roleInventoryHtml(roles)}<div class="controls"><label>Eigenschap<select id="property"><option value="">Alles</option>
${Object.entries(propertyNames).map(([key, value]) => `<option value="${key}">${value}</option>`).join('')}</select></label>
<label>Beoordeling<select id="decision"><option value="">Alles</option>
${Object.entries(steps).map(([key, value]) => `<option value="${key}">${escape(value)}</option>`).join('')}</select></label>
<a href="#register">Naar alle 238 paletwaarden</a></div>
<section><h2>Voorgestelde rollen</h2>
${[...groups].toSorted(([a], [b]) => a.localeCompare(b, 'nl')).map(([key, values]) =>
  `<div data-property="${key.split('/')[0]}">${roleTable(key, values)}</div>`).join('\n')}</section>
<section id="register"><h2>Oorspronkelijk palet</h2><p>Iedere waarde heeft precies één vermelding in dit overzicht. Alle herkomst en declaraties staan ook in het JSON-register.</p>
<div class="register">${colors.map((row) => `<article id="${row.token}" data-token="${row.token}">${swatch(row.hex)}
  <small>${row.token} · ${row.count} verwijzingen${row.exactName ? ` · ${row.exactName}` : ''}</small></article>`).join('')}</div></section>
<script>
const filters = [...document.querySelectorAll('select')];
for (const item of filters) item.addEventListener('change', () => {
  const [property, decision] = filters.map((select) => select.value);
  for (const section of document.querySelectorAll('[data-property]')) {
    const rows = [...section.querySelectorAll('[data-decision]')];
    for (const row of rows) row.hidden = Boolean(decision && decision !== row.dataset.decision);
    section.hidden = Boolean(property && property !== section.dataset.property) || rows.every((row) => row.hidden);
  }
});
</script></main></html>\n`;
}

const sourcePath = resolve(sourceDirectory);
const [map, sourceStyles, currentStyles] = await Promise.all([
  readFile(resolve(mapFile), 'utf8').then(JSON.parse), inspectStyles(sourcePath), inspectStyles(resolve('src')),
]);
const currentRows = declarations(currentStyles);
const colors = trace(map, declarations(sourceStyles), currentRows);
assert.equal(colors.length, 238, 'Iedere oorspronkelijke paletwaarde blijft traceerbaar');
const groups = usesByRole(colors);
const counts = Object.fromEntries([...Map.groupBy([...groups.values()].flat(), ({ decision }) => decision)]
  .map(([decision, rows]) => [decision, rows.length]));
const roles = inventory(groups, currentRows);
const sourceLabel = sourcePath.endsWith(resolve('src')) ? 'de huidige bronmap' : 'de opgegeven versiebron';
await mkdir(resolve(output), { recursive: true });
await Promise.all([
  writeFile(resolve(output, 'Kleurenblad.html'), html(colors, groups, counts, sourceLabel, roles)),
  writeFile(resolve(output, 'kleurrollen-voorstel.json'), JSON.stringify({
    source: sourceLabel, threshold: { model: 'CIE76 D65', sameAlpha: true, sameRoleAndProperty: 6, withBeforeAfter: 10 },
    colors: colors.length, counts, roles, palette: colors,
    proposals: [...groups].map(([key, usages]) => ({ key, count: usages.length, tokens: list(usages.map(({ token }) => token)) })),
  }, null, 2) + '\n'),
]);
console.log(JSON.stringify({ values: colors.length, rolesByProperty: groups.size, counts }));
