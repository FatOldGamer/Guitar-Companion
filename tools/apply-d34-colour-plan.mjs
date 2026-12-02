import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { inspectStyles } from './style-census.mjs';
import { compactSelector } from './d31-colour-input.mjs';

const themes = ['light', 'dark', 'contrast'];
const depthRoles = new Set(['--shadow-1', '--shadow-2', '--shadow-3']);
const approvedCounts = Object.freeze({ light: 44, dark: 51, contrast: 47, union: 104 });
const fileName = 'styles/colour-roles.css';

function declarationKey({ file, selector, property, value }) {
  return JSON.stringify([file, compactSelector(selector), property, value]);
}

function declarationScope(declaration) {
  const scope = [];
  for (let node = declaration.parent; node; node = node.parent)
    if (node.type === 'atrule') scope.unshift(`@${node.name} ${node.params}`);
  return scope;
}

function sourceIndex(styles) {
  const declarations = [];
  for (const { file, ast } of styles) ast.walkDecls((declaration) => declarations.push({
    file, declaration, selector: declaration.parent.selector ?? '', property: declaration.prop, value: declaration.value,
    line: declaration.source.start.line, column: declaration.source.start.column, at: declarationScope(declaration),
  }));
  return Map.groupBy(declarations, declarationKey);
}

function sourceFor(row, index, alreadyApplied) {
  const options = index.get(declarationKey(row)) ?? (alreadyApplied && index.get(declarationKey(alreadyApplied))) ?? [];
  if (options.length === 1) return options[0];
  const anchor = alreadyApplied ?? row;
  const exact = options.filter(({ at }) => JSON.stringify(at) === JSON.stringify(anchor.at));
  return exact.length === 1 ? exact[0] : exact.find(({ line, column }) => line === anchor.line && column === anchor.column);
}

function orderedBasket(model) {
  const basket = Object.fromEntries(themes.map((theme) => {
    const values = [...new Set([...model.fixed[theme].map(({ value }) => value), ...model.roles.flatMap(({ hues }) => hues[theme])])].sort();
    assert.equal(values.length, approvedCounts[theme], `Goedgekeurde kleurentelling: ${theme}`);
    assert.deepEqual(values, model.summary[theme].values);
    return [theme, values];
  }));
  assert.equal(new Set(Object.values(basket).flat()).size, approvedCounts.union, 'Goedgekeurde kleurentelling over de thema’s');
  return basket;
}

function roleReferences(model) {
  const definitions = new Map();
  const checkedRoles = Map.groupBy(model.roles, ({ role }) => role);
  const approved = new Map(model.roles.map((item) => [`${item.role}/${item.facet}`, item.hues]));
  const aliases = { tekst: 'text', vlak: 'surface', rand: 'border', lijn: 'line', schaduw: 'shadow', pictogram: 'icon' };

  const base = (role, facet) => role.slice(2) + (checkedRoles.get(role).length > 1 ? `-${aliases[facet]}` : '');

  function remember(name, values) {
    const old = definitions.get(name);
    if (old) assert.deepEqual(old, values, `Samenvallende rolnaam: ${name}`);
    else definitions.set(name, values);
    return name;
  }

  function reference(rows) {
    const [{ role, facet }] = rows;
    const valuesByTheme = Object.fromEntries(rows.map(({ theme, to }) => [theme, to]));
    const shades = approved.get(`${role}/${facet}`);
    const indices = themes.map((theme) => {
      const entries = shades[theme];
      if (valuesByTheme[theme]) {
        const index = entries.indexOf(valuesByTheme[theme]);
        assert.ok(index >= 0, `Niet-goedgekeurde kleur voor ${role} in ${theme}`);
        return index;
      }
      return 0;
    });
    const variant = indices.some(Boolean) ? `-${indices.map((index) => index + 1).join('')}` : '';
    const values = Object.fromEntries(themes.map((theme, index) => [theme, shades[theme][indices[index]]]));
    return remember(`--ui-colour-${base(role, facet)}${variant}`, values);
  }

  for (const { role, facet, hues } of model.roles) remember(`--ui-colour-${base(role, facet)}`,
    Object.fromEntries(themes.map((theme) => [theme, hues[theme][0]])));
  return { definitions, reference };
}

function endOfFunction(value, position) {
  let depth = 1;
  for (let index = position; index < value.length; index += 1) {
    if (value[index] === '(') depth += 1;
    if (value[index] === ')') depth -= 1;
    if (depth === 0) return index + 1;
  }
  throw new Error(`Ongesloten CSS-functie in ${value}`);
}

function foundTokens(value, names) {
  const hits = [];
  for (const match of value.matchAll(/var\(\s*(--[\w-]+)/g)) {
    if (names.has(match[1])) hits.push({ token: match[1], start: match.index,
      end: endOfFunction(value, match.index + match[0].length) });
  }
  for (const token of names.keys()) {
    if (token.startsWith('--')) continue;
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matcher = new RegExp(`(?<![\\w#-])${escaped}(?![\\w-])`, 'giu');
    for (const match of value.matchAll(matcher)) hits.push({ token, start: match.index, end: match.index + token.length });
  }
  return hits.sort((one, two) => one.start - two.start || two.end - one.end);
}

function paletteValue(value, rows, { reference, screenOnly }) {
  // Named references resolve at their actual element. Flattening them to a swatch loses local roles, such as a harmony function or paper ink.
  const replaceable = ({ token }) => !token.startsWith('--') || /^--palette-[a-f0-9]+$/iu.test(token);
  const names = Map.groupBy(rows.filter(replaceable), ({ token }) => token);
  const hits = foundTokens(value, names);
  const applied = new Map();
  const kept = new Set(rows.filter((row) => !replaceable(row)).map(({ token }) => token));
  const edits = [];
  for (const { token, start, end } of hits) {
    if (edits.length && edits.at(-1).end > start) continue;
    const role = reference(names.get(token));
    const before = value.slice(start, end);
    applied.set(token, role);
    edits.push({ start, end, after: screenOnly ? `var(${role})` : `var(${role},${before})` });
  }
  const after = edits.reverse().reduce((css, item) => css.slice(0, item.start) + item.after + css.slice(item.end), value);
  return { after, applied, kept };
}

function shadowValue(source, rows, plan, screenOnly, output) {
  const [{ role }] = rows;
  if (!output.applied.size || output.kept.size || !screenOnly || source.property !== 'box-shadow' || !depthRoles.has(role) ||
      !rows.every((row) => row.role === role) || /\binset\b|(?:^|,\s*)0\s+0\s/.test(source.value)) return output;
  const [semantic] = output.applied.values();
  return { after: `${plan.shadow.levels[role]} var(${semantic})`, kept: output.kept,
    applied: new Map(rows.map(({ token }) => [token, semantic])) };
}

const readability = [
  { selector: /^#workspace\[data-station\] \.workspace-rail$/u, property: 'color', value: 'var(--text)', note: 'Navigatietekst op het themapaneel' },
  { selector: /^#workspace\[data-station\] \.d5-station$/u, property: 'color', value: 'var(--text)', note: 'Navigatiepictogrammen en labels volgen de tekstkleur' },
  { selector: /^\.workspace-header \.button$/u, property: 'color', value: 'var(--text)', note: 'Knoppen op de lichte of donkere werkbalk' },
  { selector: /^\.export-card h3, \.export-card strong$/u, property: 'color', value: 'var(--heading)', note: 'Kop op een uitvoerkaart die met het thema meewisselt' },
  { selector: /^#editor-diagram button$/u, property: 'color', value: 'var(--text)', note: 'Diagramknop leest op de eigen themakleur' },
  { selector: /^#editor-diagram button$/u, property: 'background', value: 'var(--elevated)', note: 'Diagramknop draagt een eigen themavlak' },
  { selector: /^\.home-search$/u, property: 'background', value: 'var(--panel)', note: 'Tekst waaronder Verfijnen volgt het thema van het zoekpaneel' },
  { selector: /^\.entry-results \.edition-card(?:\s*>\s*details)?$/u, property: 'background', value: 'var(--panel)', note: 'Bronopties en uitklaptekst delen het themapaneel' },
  { selector: /^\.d5-neck-marker\[data-degree='1'\]$/u, property: '--d5-tone-background', value: 'var(--accent)', note: 'Gevulde grondtoonmarkering mét leesbare cijfers' },
  { selector: /^\.d5-neck-marker\[data-degree='1'\]$/u, property: '--d5-tone-foreground', value: 'var(--on-accent)', note: 'Tekst op de gevulde grondtoonmarkering' },
];

function toSheet(definitions, shadow) {
  const definitionRows = [...definitions].sort(([one], [two]) => one.localeCompare(two));
  const light = definitionRows.map(([name, values]) => `    ${name}: ${values.light};`);
  const dark = definitionRows.filter(([, values]) => values.dark !== values.light).map(([name, values]) => `    ${name}: ${values.dark};`);
  const contrast = definitionRows.filter(([, values]) => values.contrast !== values.light).map(([name, values]) => `    ${name}: ${values.contrast};`);
  const updatedAliases = ['accent-outline', 'amber', 'danger-tint', 'heading-on-light-surface', 'scrim', 'warning'];
  return [
    '/* Goedgekeurd kleurenblad D34. Gegenereerd met tools/apply-d34-colour-plan.mjs. */',
    '@media screen {', '  :root {', ...light,
    ...updatedAliases.map((name) => `    --${name}: var(--ui-colour-${name});`),
    ...Object.entries(shadow.levels).map(([level, size]) => `    ${level}: ${size} var(--ui-colour-${level.slice(2)});`),
    '  }', "  :root[data-interface-theme='dark'] {", ...dark, '  }',
    "  :root[data-interface-theme='contrast'] {", ...contrast, '  }', '}', '',
  ].join('\n');
}

function recordRow(row, source, after, applied, status) {
  return { id: row.id, theme: row.theme, file: row.file, line: source?.line ?? row.line, column: source?.column ?? row.column,
    selector: source?.selector ?? row.selector, property: row.property, at: source?.at ?? row.at, original: row.value,
    value: after, token: row.token, role: row.role, facet: row.facet, CSSVariable: applied, approved: row.to,
    colourBefore: row.colour, baselineCoverage: row.coverage.state, status };
}

function pruneLegacySwatches(styles) {
  const referenced = new Set();
  for (const { ast } of styles) ast.walkDecls(({ value }) => {
    for (const hit of value.matchAll(/var\(\s*(--palette-[a-f0-9]+)(?![\w-])/gi)) referenced.add(hit[1]);
  });
  const tokens = styles.find(({ file }) => file === 'styles/tokens.css');
  const removed = [];
  tokens.ast.walkDecls(/^--palette-[a-f0-9]+$/iu, (decl) => {
    if (referenced.has(decl.prop)) return;
    removed.push(decl.prop);
    decl.remove();
  });
  return removed;
}

async function applyColourPlan(input, src, manifest, { checkOnly, previous }) {
  const planBytes = await readFile(input);
  const plan = JSON.parse(planBytes);
  assert.equal(plan.schema, 'd31-kleurplan-v1');
  assert.equal(plan.applications.length, 6080);
  const basket = orderedBasket(plan);
  const styles = await inspectStyles(src);
  assert.ok(previous || !styles.some(({ file }) => file === fileName), 'Gebruik een bron vóór uitvoering van D34 B1 of geef het vorige bewijs mee.');
  const index = sourceIndex(styles);
  const priorById = new Map((previous?.applications ?? []).map((row) => [row.id, row]));
  const { definitions, reference } = roleReferences(plan);
  const records = [];
  const changes = new Set();
  const groups = Map.groupBy(plan.applications, ({ file, line, column }) => `${file}:${line}:${column}`);
  const missing = [];
  for (const rows of groups.values()) {
    const [row] = rows;
    const source = sourceFor(row, index, priorById.get(row.id));
    if (!source) {
      missing.push(...rows.map((entry) => recordRow(entry, null, null, null, 'bron-ontbreekt')));
      continue;
    }
    const explicitPrint = source.at.some((entry) => /^@media\s+print\b/u.test(entry));
    if (explicitPrint) {
      records.push(...rows.map((entry) => recordRow(entry, source, source.value, null, 'vaste-afdrukregel')));
      continue;
    }
    const screenOnly = source.at.includes('@media screen');
    const original = row.value;
    const tokens = paletteValue(original, rows, { reference, screenOnly });
    const { after, applied, kept } = shadowValue({ ...source, value: original }, rows, plan, screenOnly, tokens);
    const readable = readability.find(({ selector, property }) => selector.test(source.selector) && property === source.property);
    if (readable) {
      source.declaration.value = readable.value;
      if (source.value !== readable.value) changes.add(source.file);
      const name = readable.value.match(/^var\((--[\w-]+)\)$/u)?.[1];
      records.push(...rows.map((entry) => ({ ...recordRow(entry, source, readable.value, name, 'leesbare-themarol'), note: readable.note })));
      continue;
    }
    source.declaration.value = after;
    if (after !== source.value) changes.add(source.file);
    records.push(...rows.map((entry) => recordRow(entry, source, after, applied.get(entry.token) ?? (kept.has(entry.token) ? entry.token : null),
      applied.has(entry.token) ? 'palette-role' : kept.has(entry.token) ? 'contextual-role' : 'onbereikbare-terugval')));
  }
  assert.equal(missing.length, 0, JSON.stringify(missing));
  assert.equal(records.length, plan.applications.length);
  assert.ok([...definitions.values()].every((values) => themes.every((theme) => basket[theme].includes(values[theme]))));
  const removed = pruneLegacySwatches(styles);
  if (removed.length) changes.add('styles/tokens.css');
  const app = styles.find(({ file }) => file === 'styles/app.css');
  const tokenImport = app.ast.nodes.find((node) => node.name === 'import' && node.params.startsWith("'./tokens.css'"));
  assert.ok(tokenImport, 'Ontbrekende app-tokens');
  if (!app.ast.nodes.some((node) => node.name === 'import' && node.params.includes("'./colour-roles.css'"))) {
    app.ast.insertAfter(tokenImport, { name: 'import', params: "'./colour-roles.css' layer(app)", type: 'atrule' });
    changes.add(app.file);
  }
  const css = toSheet(definitions, plan.shadow);
  if (!checkOnly) {
    const writes = styles.filter(({ file }) => changes.has(file)).map(({ path, ast }) => writeFile(path, ast.toString()));
    await Promise.all([...writes, writeFile(join(src, fileName), css)]);
  }
  const report = { status: 'passed', mode: checkOnly ? 'controle' : 'aangebracht', style: relative(process.cwd(), join(src, fileName)).replaceAll('\\', '/'),
    approvedPlanSha256: createHash('sha256').update(planBytes).digest('hex'), counts: approvedCounts, colours: basket,
    files: [...new Set([fileName, ...(previous?.files ?? []), ...changes])].sort(),
    sourceDeclarations: groups.size, statuses: Object.fromEntries([...Map.groupBy(records, ({ status }) => status)].map(([key, rows]) => [key, rows.length])),
    removedUnreferenced: [...new Set([...(previous?.removedUnreferenced ?? []), ...removed])].sort(),
    definitions: Object.fromEntries(definitions), fixed: Object.fromEntries(themes.map((theme) => [theme, plan.fixed[theme].map(({ value }) => value)])),
    applications: records.sort((first, second) => first.id - second.id) };
  await mkdir(dirname(manifest), { recursive: true });
  await writeFile(manifest, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ mode: report.mode, counts: report.counts, files: report.files.length, statuses: report.statuses }));
}

const [input, src, manifest, ...options] = process.argv.slice(2);
if (!input || !src || !manifest || options.some((flag) => flag !== '--check' && flag !== '--herzien'))
  throw new Error('Gebruik: node tools/apply-d34-colour-plan.mjs <kleurplan.json> <src> <bewijs.json> [--check] [--herzien]');
const previous = options.includes('--herzien') ? JSON.parse(await readFile(manifest, 'utf8')) : null;
await applyColourPlan(resolve(input), resolve(src), resolve(manifest), { checkOnly: options.includes('--check'), previous });
