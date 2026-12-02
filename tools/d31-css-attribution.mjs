import {execFileSync} from 'node:child_process';
import {readdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import postcss from 'postcss';
import {colorLiteral, normalizeColor} from './style-census.mjs';

const expectedRoutes = [
  'harmony', 'chord-flow', 'tonality', 'style', 'tools', 'wheel', 'genre', 'bouwstenen', 'repertoire', 'vensters',
];
const tokenMatches = /var\(\s*(--[\w-]+)/g;

function normalizedSelector(selector) {
  return selector.trim().replaceAll(/\s*([>+~,:=])\s*/g, '$1')
    .replaceAll(/=(["'])([\w-]+)\1/g, '=$2')
    .replaceAll(/::(before|after|first-letter|first-line)\b/g, ':$1')
    .replaceAll(/\s+/g, ' ');
}

function normalizedValue(value) {
  return value.trim().replaceAll(colorLiteral, normalizeColor).replaceAll(/\s*,\s*/g, ',').replaceAll(/\s+/g, ' ');
}

function conditions(node) {
  const parents = [];
  for (let parent = node.parent; parent?.type === 'atrule'; parent = parent.parent) {
    // Vite supplies @layer gc-app around files that did not have their own layer.
    if (parent.name !== 'layer') parents.unshift('@' + parent.name + parent.params.replaceAll(/\s/g, ''));
  }
  return parents.join(' ');
}

function ruleKey(rule, declaration) {
  return [conditions(rule), declaration.prop, normalizedValue(declaration.value), Boolean(declaration.important)].join('|');
}

function utf8Offsets(text) {
  const offsets = new Uint32Array(text.length + 1);
  let units = 0, bytes = 0;
  for (const point of text) {
    offsets[units] = bytes;
    units += point.length;
    bytes += Buffer.byteLength(point);
  }
  offsets[units] = bytes;
  return offsets;
}

function candidates(ast, asset, indexed) {
  // CSS.RuleUsage reports byte offsets on these archived file stylesheets.
  const offsets = utf8Offsets(ast.source.input.css);
  ast.walkRules(rule => {
    for (const declaration of rule.nodes) {
      if (declaration.type !== 'decl') continue;
      const key = ruleKey(rule, declaration);
      const entries = indexed.get(key) ?? [];
      entries.push({
        selectors: rule.selectors.map(normalizedSelector),
        asset,
        startOffset: offsets[rule.source.start.offset],
        endOffset: offsets[rule.source.end.offset],
      });
      indexed.set(key, entries);
    }
  });
}

function sourceMatch(rule, declaration, indexed) {
  if (rule.type !== 'rule') return [];
  const selectors = rule.selectors.map(normalizedSelector);
  return (indexed.get(ruleKey(rule, declaration)) ?? []).filter(entry =>
    selectors.every(selector => entry.selectors.includes(selector)),
  );
}

function colorTargets(decl, aliases) {
  const entries = new Map();
  for (const [literal] of decl.value.matchAll(colorLiteral)) {
    const colour = normalizeColor(literal);
    entries.set(colour, {colour, token: null});
  }
  for (const [, token] of decl.value.matchAll(tokenMatches)) {
    const colours = aliases.get(token) ?? [];
    for (const colour of colours) entries.set(token + colour, {colour, token});
  }
  return [...entries.values()];
}

function colorAliases(sources) {
  const aliases = new Map();
  for (const {ast} of sources) ast.walkDecls(/^--/, decl => {
    if (!aliases.has(decl.prop)) aliases.set(decl.prop, new Set());
    const colors = aliases.get(decl.prop);
    for (const [literal] of decl.value.matchAll(colorLiteral)) colors.add(normalizeColor(literal));
  });
  return aliases;
}

function rangeKey(asset, startOffset, endOffset) {
  return [asset, startOffset, endOffset].join(':');
}

function markUsage(ranges, usage, byId, id) {
  for (const range of ranges) {
    if (!range.used) continue;
    const sheet = byId.get(range.styleSheetId);
    const key = rangeKey(sheet?.asset ?? range.styleSheetId, range.startOffset, range.endOffset);
    if (!sheet?.asset) {
      usage.unresolvedRanges.add(key);
      continue;
    }
    if (!usage.used.has(key)) usage.used.set(key, new Set());
    usage.used.get(key).add(id);
  }
}

function pickCoverage(runs) {
  const used = new Map(), surfaces = new Map(), unresolvedRanges = new Set();
  const usage = {used, unresolvedRanges};
  for (const run of runs) for (const target of run.targets) {
    const byId = new Map(target.sheets.map(sheet => [sheet.id, sheet]));
    let previous = null;
    for (const sample of target.snapshots) {
      const styleTheme = sample.caseName.match(/^(light|dark|contrast)\//)?.[1];
      const theme = sample.surface.theme || styleTheme || null;
      const facet = sample.surface.genre || '';
      const id = [run.route, sample.caseName, theme, facet, sample.surface.station, sample.surface.tool,
        sample.surface.dialogs.map(dialog => dialog.title || dialog.id).join('/'), sample.surface.size.join('×')].join('|');
      surfaces.set(id, {id, route: run.route, caseName: sample.caseName, ...sample.surface, theme, kind: 'snapshot'});
      markUsage(sample.coverage, usage, byId, id);
      if (sample.transition.length) {
        const transition = id + '|transition';
        surfaces.set(transition, {
          id: transition, route: run.route, caseName: sample.caseName, ...sample.surface,
          theme: null, kind: 'transition', previous, next: id,
        });
        markUsage(sample.transition, usage, byId, transition);
      }
      previous = id;
    }
  }
  return {used, surfaces: [...surfaces.values()], unresolvedRanges: unresolvedRanges.size};
}

function location(file, declaration) {
  const {line, column} = declaration.source.start;
  const {selector = '@' + declaration.parent.name} = declaration.parent;
  return {file, line, column, selector, property: declaration.prop, value: declaration.value};
}

function ruleState(matches, surfaces, complete, indirect) {
  if (indirect) return 'indirect-token-reference';
  if (matches.length !== 1) return 'unmapped';
  if (surfaces.size) return 'used';
  return complete ? 'unused-in-measured-routes' : 'measurement-in-progress';
}

function evaluateSources(sources, indexed, coverage, complete) {
  const aliases = colorAliases(sources), rules = [];
  for (const {file, ast} of sources) ast.walkDecls(declaration => {
    const colors = colorTargets(declaration, aliases);
    if (!colors.length) return;
    const matches = sourceMatch(declaration.parent, declaration, indexed);
    const surfaces = new Set(matches.flatMap(match => [...(coverage.used.get(rangeKey(
      match.asset, match.startOffset, match.endOffset,
    )) ?? [])]));
    const state = ruleState(matches, surfaces, complete, declaration.prop.startsWith('--'));
    const used = state === 'used' ? true : state === 'unused-in-measured-routes' ? false : null;
    const sourceLocation = location(file, declaration);
    for (const color of colors) rules.push({
      ...sourceLocation, ...color, state, used, surfaces: [...surfaces], sourceMatch: matches,
    });
  });
  return rules;
}

function aggregate(rules) {
  const values = new Map();
  for (const {colour, file, line, state, token, surfaces} of rules) {
    const key = [token, colour].join('|');
    const entry = values.get(key) ?? {colour, token, states: {}, surfaces: new Set(), locations: new Set()};
    entry.states[state] = (entry.states[state] ?? 0) + 1;
    surfaces.forEach(id => entry.surfaces.add(id));
    entry.locations.add(file + ':' + line);
    values.set(key, entry);
  }
  return [...values.values()].map(({surfaces, locations, ...entry}) => ({
    ...entry, surfaces: [...surfaces], locations: [...locations],
  }));
}

function readGitSources(commit) {
  const git = (...args) => execFileSync('git', args, {encoding: 'utf8'});
  const files = git('ls-tree', '-r', '--name-only', commit, 'src').split('\n').filter(file => file.endsWith('.css'));
  return files.map(file => ({file: file.slice(4), ast: postcss.parse(git('show', commit + ':' + file), {from: file})}));
}

async function readRuns(folder) {
  const dates = await readdir(path.join(folder, 'runs')).catch(() => []);
  const current = new Map();
  for (const date of dates.sort()) {
    const dir = path.join(folder, 'runs', date);
    for (const route of await readdir(dir)) {
      const file = path.join(dir, route, 'coverage.json');
      const measurement = await readFile(file, 'utf8').then(JSON.parse).catch(() => null);
      const exit = await readFile(path.join(dir, route, 'exit.json'), 'utf8').then(JSON.parse).catch(() => null);
      if (measurement && exit) current.set(route, {
        ...measurement,
        status: exit.code,
        evidence: path.relative(folder, file).replaceAll('\\', '/'),
      });
    }
  }
  if (!current.has('style')) {
    const file = path.join(folder, 'style-raw.json');
    const initial = await readFile(file, 'utf8').then(JSON.parse).catch(() => null);
    if (initial) current.set('style', {...initial, evidence: 'style-raw.json'});
  }
  return [...current.values()];
}

export async function attribute(folder) {
  const baseline = JSON.parse((await readFile(path.join(folder, 'baseline.json'), 'utf8')).replace(/^\uFEFF/, ''));
  const sources = readGitSources(baseline.commit);
  const indexed = new Map();
  for (const {Path: filename} of baseline.css) {
    candidates(postcss.parse(await readFile(filename, 'utf8'), {from: filename}), path.basename(filename), indexed);
  }
  const runs = await readRuns(folder);
  const routes = runs.map(({route, status, error, visible, targets, evidence}) => ({
    route, status, error, visible, evidence,
    samples: targets.reduce((sum, target) => sum + target.snapshots.length, 0),
    errors: targets.flatMap(target => target.errors),
  }));
  const complete = expectedRoutes.every(name =>
    routes.some(route => route.route === name && route.status === 0 && route.samples > 0 && !route.errors.length),
  );
  const coverage = pickCoverage(runs);
  const rules = evaluateSources(sources, indexed, coverage, complete);
  return {
    baseline, complete, expectedRoutes, routes, surfaces: coverage.surfaces, rules, values: aggregate(rules),
    unmapped: {
      sourceDeclarations: rules.filter(rule => rule.state === 'unmapped').length,
      inlineOrUnknownRanges: coverage.unresolvedRanges,
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const folder = path.resolve(process.argv[2] ?? '.local/d31-coverage');
  const result = await attribute(folder);
  await writeFile(path.join(folder, 'css-coverage.json'), JSON.stringify(result));
  const states = {};
  for (const rule of result.rules) states[rule.state] = (states[rule.state] ?? 0) + 1;
  console.log({complete: result.complete, routes: result.routes.length, surfaces: result.surfaces.length, states});
}
