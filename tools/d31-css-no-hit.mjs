import {execFileSync} from 'node:child_process';
import {readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {colorLiteral, normalizeColor} from './style-census.mjs';

const folder = path.resolve(process.argv[2] ?? '.local/d31-coverage');
const coverage = JSON.parse(await readFile(path.join(folder, 'css-coverage.json'), 'utf8'));

function otherReferences(commit) {
  const command = 'var\\([[:space:]]*--[[:alnum:]_-]+|#[[:xdigit:]]{3,8}|--palette-';
  const args = ['grep', '-I', '-o', '-h', '-E', '-i', command, commit, '--', 'src', 'desktop', 'public',
    ':(exclude)*.css'];
  let matches;
  try { matches = execFileSync('git', args, {encoding: 'utf8'}); }
  catch (error) {
    if (error.status !== 1) throw error;
    matches = '';
  }
  const literals = [...matches.matchAll(colorLiteral)].map(([value]) => normalizeColor(value));
  const tokens = [...matches.matchAll(/var\(\s*(--[\w-]+)/g)].map(([,value]) => value);
  return {literals: new Set(literals), tokens: new Set(tokens), dynamic: /^--palette-$/m.test(matches)};
}

function summarize() {
  const noHit = 'unused-in-measured-routes';
  const candidates = new Map(), colours = new Map();
  for (const rule of coverage.rules) {
    const uses = colours.get(rule.colour) ?? [];
    uses.push(rule);
    colours.set(rule.colour, uses);
    if (rule.state !== noHit) continue;
    const key = [rule.file, rule.line, rule.column, rule.property].join(':');
    const {file, line, column, selector, property, value, sourceMatch} = rule;
    const entry = candidates.get(key) ?? {file, line, column, selector, property, value, sourceMatch, colours: new Set()};
    entry.colours.add(rule.colour);
    candidates.set(key, entry);
  }
  const references = otherReferences(coverage.baseline.commit);
  const possiblyRemovable = [...colours].flatMap(([colour, locations]) => {
    const definitions = locations.filter(rule =>
      rule.state === 'indirect-token-reference' && rule.property === '--palette-' + colour.slice(1) && !rule.token,
    );
    const uses = locations.filter(rule => !definitions.includes(rule));
    if (!uses.length || uses.some(rule => rule.state !== noHit)) return [];
    if (references.literals.has(colour) || references.tokens.has('--palette-' + colour.slice(1))) return [];
    if (definitions.length && references.dynamic) return [];
    return [{colour, declarations: uses.length, tokenDefinitions: definitions.length}];
  });
  return {
    complete: coverage.complete,
    method: 'Remove proposals are limited to declarations with a unique source-to-bundle match and no recorded application.',
    qualification: 'A measured absence does not establish unreachability. Hover, print, transient and optional feature states require verification before deletion.',
    proof: 'css-coverage.json',
    candidates: [...candidates.values()].map(({colours: values, ...entry}) => ({...entry, colours: [...values]})),
    possiblyRemovable,
  };
}

const report = summarize();
await writeFile(path.join(folder, 'css-voorstel-ongemeten.json'), JSON.stringify(report, null, 2));
const body = [
  '# CSS met kleur waarvoor Chromium geen toepassing vastlegde',
  '',
  report.complete ? 'Alle geplande Windows-routes zijn voltooid.' : 'De meting loopt. Er is nog geen verwijdervoorstel.',
  '',
  'Dit is een voorwaardelijk verwijdervoorstel. Elke bronregel is gekoppeld aan een unieke regel in de gepubliceerde bundel. Voor definitieve verwijdering moeten onder meer afdrukken, toetsenbordfocus, aanwijzen, tijdelijke en optionele toestanden nog worden gecontroleerd.',
  '',
  'De totaaltelling verandert pas als alle toepassingen van een unieke kleur verdwenen zijn. Een historische paletdefinitie mag in deze inschatting alleen meetellen als geen andere toepassing ervan overblijft. Ook kleur- en tokenverwijzingen buiten CSS tellen mee.',
  '',
  '| Kandidaat-declaraties | Potentieel vrijvallende unieke kleuren |',
  '| ---: | ---: |',
  `| ${report.candidates.length} | ${report.possiblyRemovable.length} |`,
  '',
  ...report.possiblyRemovable.map(({colour, declarations, tokenDefinitions}) =>
    `- \`${colour}\` · ${declarations} kleurtoepassingen, ${tokenDefinitions} historische paletdefinities`,
  ),
  '',
  'De gegevens per bestand, regel, selector, eigenschap en kleur staan in `css-voorstel-ongemeten.json`.',
];
await writeFile(path.join(folder, 'CSS-verwijdervoorstel.md'), body.join('\n') + '\n');
console.log({clauses: report.candidates.length, possibleUniqueColors: report.possiblyRemovable.length});
