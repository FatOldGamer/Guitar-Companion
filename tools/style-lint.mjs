import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { census, inspectStyles } from './style-census.mjs';

export const styleGoals = Object.freeze({ hex: 60, important: 10 });
// The retained colours are listed for review in the token map. The priority limit applies now.
const migrationBudget = Object.freeze({ ...styleGoals, hex: 296 });

export function styleProblems(measurements, strict = false) {
  const limits = strict ? styleGoals : migrationBudget;
  const problems = measurements.literalLocations.map(({ file, line, value }) =>
    `${file}:${line} — ${value} hoort in de gedeelde stijltokens.`);
  for (const { file, line } of measurements.importantLocations) {
    if (file !== 'styles/utilities.css') problems.push(`${file}:${line} — !important hoort in styles/utilities.css.`);
  }
  for (const key of ['hex', 'important']) {
    if (measurements[key] > limits[key]) problems.push(`${key}: ${measurements[key]} gemeten, ${limits[key]} toegestaan.`);
  }
  return problems;
}

export async function inspectStyleContract() {
  const styles = await inspectStyles();
  const tokens = styles.find(({ file }) => file === 'styles/tokens.css');
  return { measurements: census(styles), tokens: tokens.ast };
}

export function readThemeRoles(tokens) {
  const themes = new Map();
  tokens.walkRules(/^:root(?:\[data-interface-theme='(?:dark|contrast)'\])?$/, (rule) => {
    const theme = /data-interface-theme='([^']+)'/.exec(rule.selector)?.[1] ?? 'light';
    const roles = themes.get(theme) ?? {};
    rule.walkDecls((decl) => {
      if (/^#[\da-f]{6}$/i.test(decl.value)) roles[decl.prop] = decl.value;
    });
    themes.set(theme, roles);
  });
  return themes;
}

function luminance(hex) {
  const components = hex.slice(1).match(/../g).map((part) => parseInt(part, 16) / 255)
    .map((value) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return components.reduce((sum, component, index) => sum + component * [.2126, .7152, .0722][index], 0);
}

export function themeContrast(tokens) {
  const themes = readThemeRoles(tokens);
  const base = themes.get('light');
  const pairs = [
    ['--text', '--surface', 4.5], ['--text', '--panel', 4.5], ['--text', '--elevated', 4.5],
    ['--text', '--accent-tint', 4.5], ['--text-muted', '--panel', 4.5], ['--text-muted', '--elevated', 4.5],
    ['--on-accent', '--accent', 4.5], ['--control-border', '--elevated', 3], ['--focus', '--elevated', 3],
  ];
  return [...themes].flatMap(([theme, overrides]) => {
    const roles = { ...base, ...overrides };
    return pairs.map(([foreground, background, minimum]) => {
      const [darkest, lightest] = [roles[foreground], roles[background]].map(luminance).sort((a, b) => a - b);
      return { theme, foreground, background, minimum, ratio: (lightest + .05) / (darkest + .05) };
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { measurements, tokens } = await inspectStyleContract();
  const problems = styleProblems(measurements, process.argv.includes('--strict'));
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exitCode = 1;
  }
  if (process.argv.includes('--contrast')) console.log(JSON.stringify(themeContrast(tokens), null, 2));
}
