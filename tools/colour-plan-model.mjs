import assert from 'node:assert/strict';
import { colorLiteral, normalizeColor } from './style-census.mjs';
import { colourRole, familyOf, proposedThemes, shadowPlan, themes } from './colour-plan-roles.mjs';

export const formula = 'CIE76 (D65, sRGB) · gelijke alfawaarde';
const hexColor = /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i;
const distinct = (values) => [...new Set(values)].sort();
const label = (name) => name?.replace(/^--/, '').replaceAll('-', ' ') ?? '';
function activeIn(row, theme) {
  const selector = row.selectors?.join(', ') ?? row.selector;
  const scoped = [...selector.matchAll(/data-interface-theme\s*=\s*['"]?(dark|contrast|light)\b/g)].map(([, key]) => key);
  return !scoped.length || scoped.includes(theme);
}

function lab(hex) {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
  });
  const [x, y, z] = [
    (.4124564 * r + .3575761 * g + .1804375 * b) / .95047,
    .2126729 * r + .7151522 * g + .072175 * b,
    (.0193339 * r + .119192 * g + .9503041 * b) / 1.08883,
  ].map((v) => v > (6 / 29) ** 3 ? Math.cbrt(v) : v / (3 * (6 / 29) ** 2) + 4 / 29);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

export function deltaE(a, b) {
  if (!hexColor.test(a ?? '') || !hexColor.test(b ?? '') || (a.slice(7) || 'ff') !== (b.slice(7) || 'ff')) return null;
  const target = lab(b);
  return Math.hypot(...lab(a).map((value, index) => value - target[index]));
}

const rounded = (distance) => distance === null ? null : +distance.toFixed(3);
const proposedDefinitions = [
  '--playhead-halo', '--theory-ink', '--theory-key', '--theory-secondary', '--theory-cadence',
  '--theory-line', '--warning-tint', '--shadow-1', '--shadow-2', '--shadow-3', '--scrim', '--shadow-tint',
];

function cssTheme(selector) {
  return selector?.match(/data-interface-theme\s*=\s*['"]?(dark|contrast|light)\b/)?.[1] ?? 'light';
}

function references(styles) {
  const tokenRows = styles.find(({ file }) => file === 'styles/tokens.css').ast;
  const values = themeMaps(tokenRows);
  function resolve(name, definitions, seen = new Set()) {
    if (seen.has(name)) return null;
    const value = definitions.get(name);
    if (hexColor.test(value ?? '')) return value;
    const alias = value?.match(/^var\(\s*(--[\w-]+)\s*\)$/)?.[1];
    return alias ? resolve(alias, definitions, new Set([...seen, name])) : null;
  }
  return (role, theme) => proposedThemes[role]?.[themes.indexOf(theme)] ?? resolve(role, values.get(theme));
}

function themeMaps(ast) {
  const base = new Map(), overrides = new Map(themes.map((key) => [key, new Map()]));
  ast.walkDecls((decl) => {
    if (!decl.prop.startsWith('--') || !decl.parent.selector?.startsWith(':root') || decl.parent.selector.includes('data-genre'))
      return;
    if (decl.parent.selector === ':root') base.set(decl.prop, decl.value);
    else overrides.get(cssTheme(decl.parent.selector)).set(decl.prop, decl.value);
  });
  return new Map(themes.map((theme) => [theme, new Map([...base, ...overrides.get(theme)])]));
}

function fixedPalette(styles, theme) {
  const out = new Set(), ast = styles.find(({ file }) => file === 'styles/tokens.css').ast;
  const overrides = new Set();
  ast.walkDecls((decl) => {
    if (decl.parent.selector?.startsWith(':root[data-interface-theme') && cssTheme(decl.parent.selector) === theme)
      overrides.add(decl.prop);
  });
  for (const { file, ast: stylesheet } of styles) stylesheet.walkDecls((decl) => {
    const selector = decl.parent.selector ?? '';
    if (decl.prop.startsWith('--palette-')) return;
    if (selector.includes('data-interface-theme') && cssTheme(selector) !== theme) return;
    if (file === 'styles/tokens.css' && selector === ':root' && overrides.has(decl.prop)) return;
    for (const [value] of decl.value.matchAll(colorLiteral)) out.add(normalizeColor(value));
  });
  return [...out].sort();
}

function groupSubstance(row) {
  if (/gradient\(/.test(row.value)) return row.property + '/verloop';
  if (row.group === 'variabele' && row.property.startsWith('--')) return row.property;
  if (row.property === 'stroke' || row.property === 'fill') return row.property;
  if (row.facet === 'schaduw') return row.property;
  return row.facet;
}

function rowsFrom(previous) {
  let serial = 0;
  return previous.palette.flatMap(({ token, hex, locations }) => locations.flatMap((location) =>
    location.uses.map((record) => {
      const { group, role, owner, scope, selectors = null, consumers = null } = record;
      const { file, line, column, selector, property, value } = location;
      const row = { id: ++serial, token, hex, file, line, column, selector, property, value, group, role, owner,
        scope, selectors, consumers };
      return { ...row, historicalRole: role, ...colourRole(row) };
    })));
}

function qualifiedName(row) {
  const scope = row.selectors?.[0] ?? row.selector;
  const names = [...scope.matchAll(/[.\#]([a-z][\w-]+)/ig)].map(([, name]) => name);
  if (names.length) return label(names.at(-1));
  return /theme/.test(scope) ? 'thema-specificatie' : label(row.property);
}

function keep(row, reference, distance) {
  return {
    value: row.hex,
    reference,
    delta: rounded(distance),
    method: formula,
    status: row.owner ? 'eigenaar' : 'behouden',
    roleVariant: row.owner ? null : `${row.role}-${qualifiedName(row).replaceAll(/[^\w-]+/g, '-')}`,
  };
}

function chooseCandidate(row, colors, limit) {
  const matches = colors.map((value) => ({ value, difference: deltaE(row.hex, value) }))
    .filter(({ difference }) => difference !== null && difference <= limit);
  return matches.sort((a, b) => a.difference - b.difference)[0];
}

function groupPlan(rows, reference, limit) {
  const approved = [], fixed = rows.filter(({ owner }) => owner);
  const candidates = reference ? [reference] : [];
  const colors = [...Map.groupBy(rows.filter(({ owner }) => !owner), ({ hex }) => hex)];
  colors.sort(([a, first], [b, second]) => second.length - first.length || a.localeCompare(b));
  for (const [hex, same] of colors) {
    const match = chooseCandidate(same[0], candidates, limit);
    if (!match) {
      candidates.push(hex);
      for (const row of same) approved.push([row.id, keep(row, reference, reference ? deltaE(hex, reference) : null)]);
      continue;
    }
    for (const row of same) approved.push([row.id, {
      value: match.value, reference: match.value, delta: rounded(match.difference), method: formula,
      status: match.value === hex ? 'gelijk' : match.difference <= 6 ? 'samenvoegen' : 'beeld-per-venster',
      roleVariant: null,
    }]);
  }
  for (const row of fixed) approved.push([row.id, keep(row, reference, reference ? deltaE(row.hex, reference) : null)]);
  return new Map(approved);
}

function laneKey(row) {
  return [row.role, row.facet, groupSubstance(row)].join('/');
}

function countLanes(rows, strict, conditional) {
  const lanes = Map.groupBy(rows, laneKey);
  return [...lanes.values()].map((uses) => {
    const [first] = uses;
    return { role: first.role, facet: first.facet, property: groupSubstance(first),
      before: distinct(uses.map(({ hex }) => hex)),
      after6: distinct(uses.map(({ id }) => strict.get(id).value)),
      after10: distinct(uses.map(({ id }) => conditional.get(id).value)),
      hold: uses.filter(({ owner }) => owner).length, uses: uses.length };
  });
}

function themePlan(rows, theme, reference) {
  const active = rows.filter((row) => activeIn(row, theme));
  const roles = Map.groupBy(active, laneKey);
  const strict = new Map(), conditional = new Map();
  for (const group of roles.values()) {
    const row = group[0];
    const ref = /verloop/.test(groupSubstance(row)) ? null : reference(row.role, theme);
    for (const [id, decision] of groupPlan(group, ref, 6)) strict.set(id, decision);
    for (const [id, decision] of groupPlan(group, ref, 10)) conditional.set(id, decision);
  }
  return { active, strict, conditional, lanes: countLanes(active, strict, conditional) };
}

function roleTotals(lanes) {
  return [...Map.groupBy(lanes, ({ role }) => role)].map(([role, rows]) => ({
    role, facets: distinct(rows.map(({ facet }) => facet)),
    ...Object.fromEntries(['before', 'after6', 'after10'].map((name) =>
      [name, distinct(rows.flatMap((row) => row[name])).length])),
    holds: rows.reduce((sum, row) => sum + row.hold, 0),
  }));
}

function totalsFor(all, fixed, targets) {
  const { active, strict, conditional, lanes } = all;
  const source = active.map(({ hex }) => hex);
  const hold = active.filter(({ owner }) => owner).map(({ hex }) => hex);
  const represented = {
    before: distinct([...source, ...fixed]),
    after6: distinct([...strict.values().map(({ value }) => value), ...fixed, ...targets]),
    after10: distinct([...conditional.values().map(({ value }) => value), ...fixed, ...targets]),
  };
  const flags = {
    onlySource: distinct(source).length,
    onlySourceAfter6: distinct([...strict.values()].map(({ value }) => value)).length,
    onlySourceAfter10: distinct([...conditional.values()].map(({ value }) => value)).length,
    ...Object.fromEntries(Object.entries(represented).map(([name, values]) => [name, values.length])),
    fixed: distinct(fixed).length,
    ownerHeld: distinct(hold).length,
    lowerBound: distinct([...fixed, ...hold]).length,
  };
  const byRole = roleTotals(lanes);
  return { ...flags, byRole, lanes, represented,
    blockers: byRole.toSorted((a, b) => b.after10 - a.after10).slice(0, 10) };
}

export function buildModel(previous, baselineStyles, currentStyles) {
  const rows = rowsFrom(previous), reference = references(currentStyles);
  assert.equal(previous.palette.length, 238);
  assert.equal(rows.length, 1545);
  assert.equal(rows.filter(({ owner }) => owner === 'Groene koppen').length, 14);
  assert.equal(rows.filter(({ owner }) => owner === 'Warme aardetinten').length, 104);
  const assignedLayers = rows.filter((row) => !row.historicalRole && row.group === 'vlak');
  assert.equal(assignedLayers.length, 176);
  assert.ok(assignedLayers.every(({ layer }) => layer));
  assert.ok(rows.every(({ role }) => /^--/.test(role)));
  const plans = Object.fromEntries(themes.map((theme) => [theme, themePlan(rows, theme, reference)]));
  const activeRoles = distinct([...rows.map(({ role }) => role), ...Object.keys(proposedThemes)]);
  const roleReferences = Object.fromEntries(activeRoles.map((role) => [role,
    Object.fromEntries(themes.map((theme) => [theme, reference(role, theme)])),
  ]));
  const totals = Object.fromEntries(themes.map((theme) => {
    const targets = proposedDefinitions.map((role) => roleReferences[role][theme]);
    return [theme, totalsFor(plans[theme], fixedPalette(baselineStyles, theme), targets)];
  }));
  const mapped = rows.map((row) => ({ ...row, family: row.owner ? 'Besluit eigenaar' : familyOf(row.role),
    plans: Object.fromEntries(themes.flatMap((theme) => {
      const { strict, conditional } = plans[theme];
      return strict.has(row.id) ? [[theme, { after6: strict.get(row.id), after10: conditional.get(row.id) }]] : [];
    })),
  }));
  const unapproved = mapped.flatMap((row) => Object.entries(row.plans).flatMap(([theme, { after10 }]) =>
    after10.status === 'beeld-per-venster' ? [{ id: row.id, theme, file: row.file, line: row.line,
      role: row.role, facet: row.facet, from: row.hex, to: after10.value, delta: after10.delta,
      window: windowFor(row), method: formula }] : []));
  const global = Object.fromEntries(['before', 'after6', 'after10'].map((name) =>
    [name, distinct(Object.values(totals).flatMap((t) => t.represented[name])).length]));
  return { historicalValues: previous.palette.map(({ token, hex }) => ({ token, hex })),
    goal: 60, themes, method: formula, totals, roleReferences, applications: mapped, approvalQueue: unapproved,
    global, proposedDefinitions, shadowPlan, initialUnassignedPlanes: assignedLayers.length };
}

function windowFor({ file, selector }) {
  const scope = `${file} ${selector}`;
  if (/workspace-header|part-tabs|transport-bar|\.d5-station/.test(scope)) return 'Alle acht vensters';
  if (/progression-|chord-cards/.test(scope)) return 'Kaarten en Greepvenster';
  if (/source|original-media/.test(scope)) return 'Bronnen';
  if (/practice|mixer/.test(scope)) return 'Oefenen';
  if (/d5-(?:chord|neck)|harmony/.test(scope)) return 'Akkoorden en Greepvenster';
  if (/output|export/.test(scope)) return 'Uitvoer';
  if (/setting|interface-appearance/.test(scope)) return 'Instellingen';
  if (/entry|notation/.test(scope)) return 'Schrijven';
  return 'Alle acht vensters';
}

export function verifyColourPlan(model) {
  const { historicalValues, applications, approvalQueue } = model;
  assert.equal(new Set(historicalValues.map(({ token }) => token)).size, 238);
  assert.equal(new Set(applications.map(({ token }) => token)).size, 238);
  assert.equal(new Set(applications.filter(({ hex }) => hex === '#306dac').map(({ file, line, column }) =>
    `${file}:${line}:${column}`)).size, 63);
  assert.equal(model.global.before, 296, 'Beginpunt komt overeen met de 0.6d.10-kleurtelling');
  for (const role of model.proposedDefinitions) {
    assert.ok(themes.every((theme) => hexColor.test(model.roleReferences[role][theme])), role);
  }
  for (const row of applications) {
    for (const { after6, after10 } of Object.values(row.plans)) {
      if (row.owner) assert.equal(after6.value, row.hex);
      if (row.owner) assert.equal(after10.value, row.hex);
      for (const [result, limit] of [[after6, 6], [after10, 10]]) {
        if (row.hex === result.value) continue;
        const distance = deltaE(row.hex, result.value);
        assert.ok(distance !== null && distance <= limit, `${row.file}:${row.line} · ${row.role}`);
        assert.equal(result.method, formula);
      }
    }
  }
  assert.ok(approvalQueue.every((item) => item.delta >= 6 && item.delta <= 10 && item.window));
  assert.ok([model.shadowPlan.scrim, model.shadowPlan.inset, ...model.shadowPlan.levels.map(({ color }) => color)]
    .every((color) => color.slice(0, 7) === model.shadowPlan.tint));
  return {
    status: 'passed',
    method: formula,
    palette: historicalValues.length,
    applications: applications.length,
    originalBlueDeclarations: 63,
    assignedPlanes: model.initialUnassignedPlanes,
    owners: Object.fromEntries([...Map.groupBy(applications.filter(({ owner }) => owner), ({ owner }) => owner)]
      .map(([owner, rows]) => [owner, rows.length])),
    withBeforeAfter: approvalQueue.length,
    global: model.global,
    totals: Object.fromEntries(themes.map((key) => {
      const { before, after6, after10, lowerBound } = model.totals[key];
      return [key, { before, after6, after10, lowerBound }];
    })),
  };
}
