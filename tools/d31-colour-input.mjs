import { colorLiteral, normalizeColor } from './style-census.mjs';
import { themes } from './d31-colour-roles.mjs';

const variableRef = /var\(\s*(--[\w-]+)/g;
const hexColor = /^#[\da-f]{6}(?:[\da-f]{2})?$/i;
const fallbackColors = new Map([['white', '#ffffff'], ['black', '#000000']]);
const scopedTheme = (selector) => selector?.match(/data-interface-theme\s*=\s*['"]?(dark|contrast|light)\b/)?.[1];
const declarationSwatches = (value) => [...value.matchAll(colorLiteral)].map(([colour]) => [colour, normalizeColor(colour)]);
const namedSource = new Map([
  ['--playhead', '--palette-1565b7'], ['--nav-active', '--palette-e89556'],
  ['--amber', '--palette-f2b85f'], ['--warning', '--palette-c59031'],
]);

export function rowsFromStyles(styles) {
  const rows = [];
  for (const { file, ast } of styles) ast.walkDecls((decl) => {
    const selector = decl.parent.selector ?? '';
    const at = [];
    for (let node = decl.parent; node; node = node.parent)
      if (node.type === 'atrule') at.unshift('@' + node.name + ' ' + node.params);
    rows.push({ file, line: decl.source.start.line, column: decl.source.start.column, selector,
      property: decl.prop, value: decl.value, at, important: !!decl.important });
  });
  return rows;
}

function colorValue(value) {
  const out = normalizeColor(value ?? '');
  if (hexColor.test(out)) return out;
  return fallbackColors.get(out) ?? null;
}

function resolver(rows) {
  const definitions = Map.groupBy(rows.filter(({ property }) => property.startsWith('--')), ({ property }) => property);
  const cache = new Map();
  function resolve(token, theme, seen = new Set()) {
    if (seen.has(token)) return null;
    const candidates = (definitions.get(token) ?? [])
      .filter(({ selector }) => !selector.includes('data-genre') && (!scopedTheme(selector) || scopedTheme(selector) === theme))
      .toSorted((a, b) => Number(!!scopedTheme(b.selector)) - Number(!!scopedTheme(a.selector)));
    for (const { value } of candidates) {
      const literal = colorValue(value);
      if (literal) return literal;
      const exact = value.match(/^var\(\s*(--[\w-]+)\s*\)$/)?.[1];
      if (exact) {
        const found = resolve(exact, theme, new Set([...seen, token]));
        if (found) return found;
      }
    }
    return null;
  }
  return (token, theme) => {
    const key = token + '/' + theme;
    if (!cache.has(key)) cache.set(key, resolve(token, theme));
    return cache.get(key);
  };
}

export const compactSelector = (value) => String(value ?? '').replaceAll(/\s+/g, ' ').trim();
const compactValue = (value) => String(value ?? '').replaceAll(/\s+/g, '');
const logical = (row) => [row.file, compactSelector(row.selector), row.property].join('\0');

export function pastRoleLookup(previous) {
  const byKey = Map.groupBy(previous.applications, (row) => logical(row) + '\0' + row.token);
  return (row) => {
    const records = byKey.get(logical(row) + '\0' + (namedSource.get(row.token) ?? row.token)) ?? [];
    const owner = records.find(({ owner }) => owner === 'Groene koppen' || owner === 'Warme aardetinten');
    const record = owner ?? records[0];
    return record ? { ...record, historicalIds: records.map(({ id }) => id) } : null;
  };
}

function newTokenEntry(row, token, theme, resolve) {
  const actual = resolve(token, theme);
  return actual ? { ...row, token, colour: actual, sourceKind: 'variabele', theme } : null;
}

function namedColourEntries(row, theme) {
  if (!/^(?:color|background|border|outline|fill|stroke|box-shadow|text-shadow|filter)/.test(row.property)) return [];
  return [...row.value.matchAll(/(^|[\s,(])(?<name>black|white)(?=$|[\s,)])/gi)]
    .map(({ groups: { name } }) => ({ ...row, token: name, colour: fallbackColors.get(name.toLowerCase()), sourceKind: 'letterlijk', theme }));
}

function fillsFor(row, theme, resolve) {
  const [matchingTheme] = Array.from(row.selector.matchAll(/data-interface-theme\s*=\s*['"]?(dark|contrast|light)\b/g), ([, key]) => key);
  if (matchingTheme && !new RegExp(`data-interface-theme\\s*=\\s*['"]?${theme}\\b`).test(row.selector)) return [];
  const unique = [...new Set([...row.value.matchAll(variableRef)].map(([, token]) => token))];
  return [
    ...unique.map((token) => newTokenEntry(row, token, theme, resolve)).filter(Boolean),
    ...declarationSwatches(row.value).map(([token, colour]) => ({ ...row, token, colour, sourceKind: 'letterlijk', theme })),
    ...namedColourEntries(row, theme),
  ];
}

export function colourRows(source) {
  const rows = rowsFromStyles(source);
  const resolve = resolver(rows);
  return rows.filter(({ file, selector, property }) => !(file === 'styles/tokens.css' && selector.startsWith(':root')
    && property.startsWith('--'))).flatMap((row) => themes.flatMap((theme) => fillsFor(row, theme, resolve)));
}

function reasonFor(row) {
  if (row.property === '--genre-accent')
    return 'Het vastgelegde genre-accent blijft als voorinstelling beschikbaar.';
  if (row.property === '--sheet-white') return 'Vaste papierkleur voor blad en export.';
  if (row.selector.includes(':root')) return 'Al gedefinieerde themareferentie. Het voorstel deelt toepassingen uit het losse palet opnieuw in.';
  return 'Letterlijke kleur buiten de 238 paletverwijzingen. Deze blijft als bestaande referentie in de berekening.';
}

export function fixedPalette(source, theme) {
  const rows = rowsFromStyles(source);
  const overrides = new Set(rows.filter(({ selector }) => selector.startsWith(':root[data-interface-theme')
    && scopedTheme(selector) === theme).map(({ property }) => property));
  const candidates = rows.filter(({ file, selector, property }) => !property.startsWith('--palette-')
    && (!scopedTheme(selector) || scopedTheme(selector) === theme)
    && !(file === 'styles/tokens.css' && selector === ':root' && overrides.has(property)));
  return [...Map.groupBy(candidates.flatMap((row) => declarationSwatches(row.value).map(([, color]) =>
    ({ color, file: row.file, line: row.line, rule: row.selector, property: row.property, reason: reasonFor(row) }))),
  ({ color }) => color)].sort(([first], [second]) => first.localeCompare(second))
    .map(([value, sources]) => ({ value, reasons: [...new Set(sources.map(({ reason }) => reason))], sources }));
}

export function coverageLookup(coverage) {
  const all = coverage?.rules ?? [];
  const surfacesById = new Map((coverage?.surfaces ?? []).map((surface) => [surface.id, surface]));
  const coverageFiles = (row) => String(row.file ?? '').replaceAll('\\', '/').replace(/^src\//, '');
  const keyOf = (row) => [coverageFiles(row), compactSelector(row.selector), row.property].join('\0');
  const byKey = Map.groupBy(all, keyOf);
  return (row) => {
    const sameRule = byKey.get(keyOf(row)) ?? [];
    const matching = sameRule.filter((other) => (other.token === row.token || other.colour?.toLowerCase() === row.colour)
      && (!other.value || compactValue(other.value) === compactValue(row.value)));
    const exact = matching.filter(({ line }) => line === row.line);
    const relevant = exact.length ? exact : matching;
    const used = relevant.find((candidate) => candidate.used === true || candidate.state === 'used');
    const unused = relevant.some((candidate) => candidate.state === 'unused-in-measured-routes' || candidate.used === false);
    const state = used ? 'in-beeld-gemeten' : unused ? 'niet-gezien-in-gemeten-routes' : 'dekking-onbekend';
    const surfaces = [...new Set(relevant.flatMap((candidate) => candidate.surfaces ?? []))];
    const observed = surfaces.map((id) => surfacesById.get(id)).filter(Boolean);
    const stations = { write: 'Schrijven', chords: 'Akkoorden', practice: 'Oefenen', sources: 'Bronnen', output: 'Uitvoer' };
    const windows = [...new Set(observed.flatMap(({ station, tool, dialogs }) =>
      [stations[station], tool, ...(dialogs ?? []).map((dialog) =>
        typeof dialog === 'string' ? dialog : dialog.title || dialog.id)].filter(Boolean)))];
    return { state, surfaces, windows, matches: relevant.length,
      themeConfirmed: observed.some(({ theme }) => theme === row.theme),
      measuredThemes: [...new Set(observed.map(({ theme }) => theme).filter(Boolean))] };
  };
}
