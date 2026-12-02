import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import postcss from 'postcss';
import { inspectStyles } from './style-census.mjs';

const sizeGroups = {
  space: [4, 8, 12, 16, 24, 32],
  radius: [4, 8, 12],
  type: [11, 12, 13, 14, 16, 20, 24],
};
const widths = [560, 760, 970, 1100];
const heights = [740];
const nearest = (value, stops) => stops.reduce((best, item) => Math.abs(item - value) < Math.abs(best - value) ? item : best);
const literal = /^([\d.]+)(px|rem)$/u;
const partOfScore = /(?:^|[.\s,#>:(])(?:paper(?:[-\w]*)?|sheet-page|vf-[\w-]+|engraving-[\w-]+|music-(?:bar|head|staff)|staff-(?:note|symbol|system)|printed-[\w-]+|chord-(?:legend|mark|diagram)[-\w]*|ensemble-(?:row|system)|score-theory-band|tab-(?:note|digits))(?=$|[\s.#,>:[)])/iu;
const sizeProperties = /^(?:(?:row-|column-)?gap|(?:padding|margin)(?:-[\w-]+)?)$/u;
const familyNames = ['fonts', 'radii', 'media'];

function preserve(decl) {
  for (let node = decl.parent; node; node = node.parent) {
    if (node.type === 'atrule' && node.name === 'media' && /\bprint\b/u.test(node.params)) return 'afdruk';
    if (node.type === 'atrule' && /keyframes$/u.test(node.name)) return 'animatie';
    if (node.selector && partOfScore.test(node.selector)) return 'blad- en notatieweergave';
  }
  return null;
}

function token(value, family) {
  const match = literal.exec(value);
  if (!match) return value;
  const size = Number(match[1]) * (match[2] === 'rem' ? 16 : 1);
  if (!size || (family === 'space' && size <= 2)) return value;
  return `var(--${family}-${nearest(size, sizeGroups[family])})`;
}

function layoutValue(prop, value) {
  if (prop === 'font-size') {
    const plain = token(value, 'type');
    if (plain !== value) return plain;
    if (/^(?:calc|clamp|min|max)\(/u.test(value)) {
      return value.replace(/(?<![\d.\w-])[\d.]+(?:px|rem)\b/gu, (size) => token(size, 'type'));
    }
  }
  if (/^border(?:-[\w-]+)?-radius$/u.test(prop)) {
    if (/^(?:[1-9]\d{2,}px|50%|100%)$/u.test(value)) return 'var(--radius-round)';
    if (/^(?:0|[\d.]+px)(?:\s+(?:0|[\d.]+px))*$/u.test(value)) {
      return value.replace(/[\d.]+px/gu, (size) => token(size, 'radius'));
    }
  }
  if (sizeProperties.test(prop) && /^(?:auto|0|[\d.]+px)(?:\s+(?:auto|0|[\d.]+px))*$/u.test(value)) {
    return value.replace(/[\d.]+px/gu, (size) => token(size, 'space'));
  }
  return value;
}

function screenBreakpoints(query) {
  return query.replace(/\(\s*(min|max)-(width|height)\s*:\s*(\d+)px\s*\)/giu, (_, extent, dimension, pixels) => {
    const min = extent === 'min';
    const point = nearest(Number(pixels) - Number(min), dimension === 'width' ? widths : heights);
    return `(${dimension} ${min ? '>' : '<='} ${point}px)`;
  });
}

function sourceCounts(ast) {
  const values = { fonts: new Set(), radii: new Set(), media: new Set() };
  ast.walkDecls((decl) => {
    if (decl.prop === 'font-size') values.fonts.add(decl.value);
    if (/^border(?:-[\w-]+)?-radius$/u.test(decl.prop)) values.radii.add(decl.value);
  });
  ast.walkAtRules('media', (rule) => values.media.add(rule.params.replace(/\s/gu, '')));
  return Object.fromEntries(familyNames.map((family) => [family, values[family].size]));
}

function readBaseline(file) {
  const content = execFileSync('git', ['show', `v0.6d.11-opmaak:src/${file}`], { encoding: 'utf8' });
  return postcss.parse(content, { from: file });
}

function applyLayout(ast, file) {
  const changes = [];
  const retained = [];
  ast.walkDecls((decl) => {
    const replacement = layoutValue(decl.prop, decl.value);
    if (replacement === decl.value) return;
    const row = { line: decl.source.start.line, selector: decl.parent.selector, property: decl.prop, from: decl.value, to: replacement };
    const reason = preserve(decl);
    if (reason) { retained.push({ ...row, reason }); return; }
    if (file === 'styles/tokens.css') return;
    changes.push(row);
    decl.value = replacement;
  });
  ast.walkAtRules('media', (rule) => {
    const replacement = screenBreakpoints(rule.params);
    if (replacement === rule.params || /\bprint\b/u.test(rule.params)) return;
    changes.push({ line: rule.source.start.line, property: '@media', from: rule.params, to: replacement });
    rule.params = replacement;
  });
  return { changes, retained };
}

const [mode, output = '.local/d31-verification/maatvoering-per-bestand.json'] = process.argv.slice(2);
const styles = await inspectStyles();
const files = [];
for (const { file, path, ast } of styles) {
  const before = sourceCounts(readBaseline(file));
  const { changes, retained } = applyLayout(ast, file);
  if (mode === '--apply' && changes.length) await writeFile(path, ast.toString());
  files.push({ file, before, after: sourceCounts(ast), changes, retained,
    reason: changes.length ? 'Bedieningsmaten of schermgrenzen gedeeld.' : retained.length ? 'Eigen schaal voor blad, afdruk of animatie.' : 'Import, tokens of al gedeelde maten.' });
}
const report = { baseline: 'v0.6d.11-opmaak', thresholds: { widths, heights }, budgets: { ...sizeGroups, round: '999px' }, files };
await mkdir(dirname(resolve(output)), { recursive: true });
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ files: files.length, changedFiles: files.filter(file => file.changes.length).length, changedDeclarations: files.flatMap(file => file.changes).length, retainedScoreValues: files.flatMap(file => file.retained).length }));
