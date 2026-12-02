import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import postcss from 'postcss';

const [origin, destination, implicitBorders] = process.argv.slice(2);
assert.ok(origin && destination, 'Geef de runtime-cascademeting en een uitvoermap op.');
const report = JSON.parse(await readFile(origin,'utf8'));
assert.equal(report.applications.length,743);
if (implicitBorders) {
  const supplemental = JSON.parse(await readFile(implicitBorders,'utf8'));
  for (const [id, samples] of Object.entries(supplemental)) {
    const row = report.applications.find(row=>String(row.id)===id);
    assert.ok(row);
    for (const {id:sampleId,element,value,winner,actual} of samples) {
      const observed = row.observations.find(sample=>sample.view===row.theme+'-harmonie-manual'&&sample.id===sampleId&&sample.element===element&&sample.value===value);
      assert.ok(observed && !observed.winner && winner.evidence.paints===false,
        'De aanvullende proef moet bij de oorspronkelijke waarneming horen.');
      observed.winner = winner;
      observed.verifiedBy = path.basename(implicitBorders);
      row.reproducedPriorValues = [...new Set([...row.reproducedPriorValues,...actual.filter(colour=>row.priorValues.includes(colour))])];
    }
  }
}
const git = (...args) => execFileSync('git',args,{ encoding:'utf8' });
const tag = 'v0.6d.13';
const commit = git('rev-parse',`${tag}^{commit}`).trim();
const selectorText = value => value.trim().replaceAll(/\s*([>+~,:=])\s*/gu,'$1').replaceAll(/=(["'])([\w-]+)\1/gu,'=$2')
  .replaceAll(/::(before|after|first-letter|first-line)\b/gu,':$1').replaceAll(/\s+/gu,' ');
const valueText = value => value.trim().replaceAll(/\s*([(),])\s*/gu,'$1').replaceAll(/\s+/gu,' ')
  .replaceAll(/#[\da-f]{3,8}\b/giu, colour => [4,5].includes(colour.length) ? '#' + [...colour.slice(1).toLowerCase()].map(digit=>digit.repeat(2)).join('') : colour.toLowerCase())
  .replace(/^(?:black|white|transparent)$/u, colour=>({black:'#000000',white:'#ffffff',transparent:'#00000000'}[colour]));

function selectors(value) {
  const parts = [];
  let depth = 0, quote = '', first = 0;
  for (let index = 0; index < value.length; index++) {
    const character = value[index];
    if (character === '\\') { index++; continue; }
    if (quote) { if (character === quote) quote = ''; continue; }
    if (character === '"' || character === "'") { quote = character; continue; }
    if (character === '(' || character === '[') depth++;
    if (character === ')' || character === ']') depth--;
    if (character === ',' && !depth) { parts.push(selectorText(value.slice(first,index))); first=index+1; }
  }
  return [...parts,selectorText(value.slice(first))].sort();
}

const candidates = new Map();
const files = git('ls-tree','-r','--name-only',tag,'src','dev').split('\n').filter(file=>file.endsWith('.css'));
for (const file of files) {
  const ast = postcss.parse(git('show',`${tag}:${file}`),{ from:file });
  ast.walkDecls(declaration => {
    if (!declaration.parent.selector) return;
    const { prop, value, important } = declaration;
    const key = [prop,valueText(value),Boolean(important)].join('|');
    const previous = candidates.get(key) ?? [];
    const conditions = [];
    for (let parent = declaration.parent.parent; parent?.type === 'atrule'; parent = parent.parent) conditions.unshift('@'+parent.name+' '+parent.params);
    previous.push({ selector:declaration.parent.selector, selectors:selectors(declaration.parent.selector), file,line:declaration.source.start.line,
      column:declaration.source.start.column,conditions });
    candidates.set(key,previous);
  });
}

function annotate(winner) {
  if (!winner) return;
  for (const variable of winner.variables ?? []) annotate(variable.source);
  if (winner.origin !== 'stylesheet') return;
  const key = [winner.name,valueText(winner.value),winner.important].join('|');
  const parts = selectors(winner.selector);
  const locations = (candidates.get(key) ?? []).filter(entry=>entry.selectors.some(selector=>parts.includes(selector)));
  const rule = locations.filter(entry=>entry.selectors.join('|')===parts.join('|'));
  const unambiguous = rule.length === 1 ? rule[0] : rule.length === 0 && locations.length === 1 ? locations[0] : null;
  winner.locations = (unambiguous ? [unambiguous] : rule.length ? rule : locations).map(({selectors:_selectors,...item})=>item);
  winner.locationStatus = unambiguous ? 'unieke-bronovereenkomst' : winner.locations.length ? 'meerdere-bronovereenkomsten' : 'alleen-samengesteld-bestand';
}

function classify(row, sample) {
  if (!sample.winner) return sample.actual.length ? 'onbevestigde-winnaar' : 'geen-kleurwaarde';
  if (sample.winner.evidence?.paints===false) return 'standaardkleur-zonder-zichtbare-rand';
  if (sample.themeColourFound) return 'doelkleur-bij-hermeting';
  if (sample.winner.value.includes('color-mix(')) return 'berekende-mengkleur';
  if (!sample.actual.length) return 'gewonnen-declaratie-zonder-kleur';
  if (selectors(sample.winner.selector).join('|') !== selectors(row.selector).join('|') || sample.winner.name !== row.property) return 'andere-cascaderegel';
  return 'dezelfde-regel-andere-waarde';
}

const counts = {};
for (const row of report.applications) {
  const categories = new Set();
  for (const sample of row.observations) {
    annotate(sample.winner);
    sample.classification = classify(row,sample);
    categories.add(sample.classification);
  }
  if (!categories.size) categories.add('niet-opnieuw-bereikt');
  row.classifications = [...categories];
  for (const category of categories) counts[category] = (counts[category] ?? 0) + 1;
}

report.sourceCommit = commit;
report.outcomes = counts;
await writeFile(path.join(destination,'d36-css-winnaars-met-bron.json'),JSON.stringify(report,null,2)+'\n');

const example = report.applications.find(row=>row.id === 7);
const measured = example.observations.find(row=>row.winner && row.actual.includes('#7d92aa'));
const exampleSource = measured?.winner?.locations?.[0];
const code = value => '`' + value + '`';
const summary = [
  '# CSS-cascade bij 743 bestaande afwijkingen', '',
  'De campagne volgt de oorspronkelijke toewijzingsnummers en venstertoestanden uit 0.6d.13. Een regel is als winnaar bewezen als Chromium de herkenbare testkleur teruggeeft nadat die declaratie op dezelfde positie en met dezelfde prioriteit tijdelijk is vervangen. Daarna is de oorspronkelijk berekende waarde opnieuw gecontroleerd.', '',
  `Van 743 toewijzingen zijn er ${report.counts.measured} opnieuw gezien. Bij ${report.counts.provenWinner} is minstens één winnende auteursregel experimenteel bevestigd. Bij ${report.counts.measuredWithoutWinner} zichtbare toewijzingen is de oorsprong nog onbewezen en ${report.counts.notReproduced} zijn in de oorspronkelijke toestanden niet opnieuw bereikt.`, '',
  `Bij ${report.applications.filter(row=>row.priorValues.length===row.reproducedPriorValues.length).length} zijn bovendien alle eerder geregistreerde kleuren verklaard. Een samengestelde eigenschap zoals een rand heeft waar nodig een aparte uitkomst per zijde.`, '',
  ...(implicitBorders ? ['De twee extra berekende randkleuren bij de harmoniegereedschappen (§487 en §488) volgen de tekstkleur via `currentColor`. De gerichte herhaling toonde `border-style: none` en `border-width: 0px` op alle vier zijden. Ook deze berekende waarden zijn verklaard. De aanvullende proef staat in het register bij de herhaalde toestand.', ''] : []),
  measured ? `Bij de rand van de ingedrukte partituurknop (§7) was de uitkomst ${measured.actual.join(', ')} in plaats van ${example.approved}. De regel ${code(measured.winner.selector)} wint met ${code(measured.winner.name + ': ' + measured.winner.value)}${exampleSource ? ` uit ${code(exampleSource.file + ':' + exampleSource.line)}` : ''}.` : 'Het voorbeeld van de ingedrukte partituurknop is apart herkenbaar aan toewijzing 7.', '',
  'Per observatie staan de oorspronkelijke en berekende waarde, het element, de winnaarsproef, het gebundelde CSS-bestand en de positie in de regelboom in het register. Als een exacte bronovereenkomst ontbreekt of dubbel is, blijft de gebundelde regel de directe runtime-waarneming. Achtergrond- en kaderkleuren zijn hier berekende CSS-waarden. De aparte contrastmeting controleert het beeld.', '',
  '[Register per toewijzing](d36-css-winnaars-met-bron.json)', '',
].join('\n');
await writeFile(path.join(destination,'D36-cascade.md'),summary);
console.log(JSON.stringify({commit,counts:report.counts,outcomes:counts,example:measured?.winner?.locations},null,2));
