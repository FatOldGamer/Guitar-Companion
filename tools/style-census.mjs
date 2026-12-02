import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import postcss from 'postcss';

export const colorLiteral = /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})(?![\da-f\w-])|\b(?:rgba?|hsla?)\([^)]*\)/giu;

export function normalizeColor(color) {
  const lower = color.toLowerCase();
  if (![4, 5].includes(lower.length) || !lower.startsWith('#')) return lower;
  return '#' + [...lower.slice(1)].map((digit) => digit.repeat(2)).join('');
}

async function styleFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const children = await Promise.all(entries.map((entry) => {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) return styleFiles(file);
    return entry.name.endsWith('.css') ? [file] : [];
  }));
  return children.flat().sort();
}

export async function inspectStyles(directory = resolve('src')) {
  const files = await styleFiles(directory);
  return Promise.all(files.map(async (file) => ({
    file: relative(directory, file).replaceAll('\\', '/'),
    ast: postcss.parse(await readFile(file, 'utf8'), { from: file }),
    path: file,
  })));
}

export function census(styles) {
  const colors = new Set(), hex = new Set(), variables = new Set();
  const radii = new Set(), fonts = new Set(), shadows = new Set(), media = new Set();
  const literalLocations = [], importantLocations = [];
  let references = 0;
  for (const { file, ast } of styles) {
    ast.walkDecls((decl) => {
      for (const [value] of decl.value.matchAll(colorLiteral)) {
        const color = normalizeColor(value);
        colors.add(color);
        if (color.startsWith('#')) hex.add(color);
        const centralVariable = file === 'styles/tokens.css' ||
          (file === 'styles/colour-roles.css' && decl.prop.startsWith('--ui-colour-'));
        if (!centralVariable) literalLocations.push({ file, line: decl.source.start.line, value });
      }
      for (const [, ref] of decl.value.matchAll(/var\(\s*(--[\w-]+)/g)) {
        variables.add(ref);
        references += 1;
      }
      if (decl.important) importantLocations.push({ file, property: decl.prop, line: decl.source.start.line });
      if (decl.prop === 'border-radius') radii.add(decl.value);
      if (decl.prop === 'font-size') fonts.add(decl.value);
      if (decl.prop === 'box-shadow') shadows.add(decl.value);
    });
    ast.walkAtRules('media', ({ params }) => media.add(params.replaceAll(/\s+/g, '')));
  }
  return {
    files: styles.length, colors: colors.size, hex: hex.size, variableReferences: references,
    variables: variables.size, important: importantLocations.length, borderRadii: radii.size,
    fontSizes: fonts.size, shadows: shadows.size, mediaVariants: media.size,
    literalLocations, importantLocations,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const target = resolve(process.argv[2] ?? 'verification/style-nulmeting.json');
  const current = census(await inspectStyles());
  const before = process.argv[3] ? JSON.parse(await readFile(process.argv[3], 'utf8')).after : current;
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, JSON.stringify({ before, after: current }, null, 2) + '\n');
  console.log(JSON.stringify({ files: current.files, colors: current.colors, hex: current.hex, important: current.important }));
}
