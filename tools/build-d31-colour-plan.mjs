import assert from 'node:assert/strict';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import postcss from 'postcss';
import { inspectStyles } from './style-census.mjs';
import { buildColourProposal } from './d31-colour-plan.mjs';
import { colourPlanHtml } from './d31-colour-html.mjs';
import { previewCss, previewOperations } from './d31-colour-preview.mjs';

const [previous, output, source, baseline, coverage] = process.argv.slice(2);
if (!previous || !output || !source || !baseline)
  throw new Error('Gebruik: node tools/build-d31-colour-plan.mjs <vorig-plan.json> <uitvoermap> <opmaak-src> <d10-src> [css-coverage.json]');
const readJson = (file) => readFile(resolve(file), 'utf8').then(JSON.parse);
const [old, currentStyles, oldStyles, measured] = await Promise.all([
  readJson(previous), inspectStyles(resolve(source)), inspectStyles(resolve(baseline)), coverage ? readJson(coverage) : null,
]);
const plan = buildColourProposal(old, oldStyles, currentStyles, measured);
const operations = previewOperations(plan);
const owners = previewOperations(plan, ({ owner }) => !!owner);
const css = previewCss(operations, 'volledig voorstel');
const ownerCss = previewCss(owners, 'alleen de kleuren waarover de eigenaar beslist');
postcss.parse(css);
postcss.parse(ownerCss);
assert.equal(plan.ownerHistory.length, 118);
assert.ok(plan.applications.every(({ role, facet, to }) => plan.roles.some(({ hues, ...item }) =>
  item.role === role && item.facet === facet && Object.values(hues).some((values) => values.includes(to)))));
assert.ok(plan.roles.filter(({ role }) => ['--heading', '--heading-on-light-surface', '--surface', '--panel', '--elevated', '--panel-hover'].includes(role))
  .every(({ budget }) => budget === 1));
const data = { status: 'passed', applications: plan.applications.length,
  measured: plan.applications.filter(({ coverage }) => coverage.state === 'in-beeld-gemeten').length,
  ownersMapped: plan.ownerHistory.filter(({ applications }) => applications.length).length, candidates: operations.length,
  budget: Object.fromEntries(Object.entries(plan.summary).map(([theme, { before, after, fixed }]) => [theme, { before, after, fixed }])),
  union: plan.union.length,
};
await mkdir(output, { recursive: true });

async function publish(name, content) {
  const file = join(output, name);
  const temporary = `${file}.${process.pid}.tmp`;
  await writeFile(temporary, content);
  await rename(temporary, file);
}

await Promise.all([
  publish('Kleurenblad.html', colourPlanHtml(plan)),
  publish('kleurplan.json', JSON.stringify(plan, null, 2) + '\n'),
  publish('kandidaat-kleuren.css', css),
  publish('kandidaat-eigenaar.css', ownerCss),
  publish('preview-declaraties.json', JSON.stringify(operations, null, 2) + '\n'),
  publish('datacontrole.json', JSON.stringify(data, null, 2) + '\n'),
  publish('LEESMIJ.md', `# D31 · Kleurplan beoordelen

Open \`Kleurenblad.html\` in een browser. Het eerste scherm toont het kleurdoel per thema en de zuivere ondergrens. De tabellen daaronder koppelen elke rol aan zijn eigenschap en gekozen waarden. Bij de toewijzingen kun je filteren op thema en CSS-dekking.

\`kleurplan.json\` bevat de brondeclaraties, de voorstellen, de CIE76-afstand, de gekoppelde vensters en de historische regels voor groen en warme aardetinten. Gebruik \`preview-declaraties.json\` om een testwijziging per brondeclaratie te isoleren. De twee CSS-bestanden zijn alleen voor kleurproeven.

Maak de kleurenbladopname in een browser op 1.424 × 921 pixels. Voor een appvergelijking laad je de kandidaat alleen in een geïsoleerd venster. Houd dezelfde toestand, hetzelfde thema en dezelfde viewport aan. Zorg dat je het specifieke veranderde element kunt aanwijzen. De bronwaarden van de app en de portable blijven ongewijzigd.
`),
]);
console.log(JSON.stringify(data));
