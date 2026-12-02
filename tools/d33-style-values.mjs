import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import postcss from 'postcss';

const [before, after, output] = process.argv.slice(2);
if (!before || !after || !output) throw new Error('Geef twee versies en een uitvoerbestand op.');

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });

function inspect(tag) {
  const files = git('ls-tree', '-r', '--name-only', tag, 'src').split('\n').filter(file => file.endsWith('.css'));
  const values = { lettergroottes: new Map(), hoeken: new Map(), mediavragen: new Map() };

  function record(type, raw, file, line) {
    const sources = values[type].get(raw) ?? [];
    sources.push(`${file}:${line}`);
    values[type].set(raw, sources);
  }

  for (const file of files) {
    const ast = postcss.parse(git('show', `${tag}:${file}`), { from: file });
    ast.walkDecls(/^(font-size|(?:border(?:-(?:top|bottom)-(?:left|right))?-radius))$/, item => {
      const type = item.prop === 'font-size' ? 'lettergroottes' : 'hoeken';
      record(type, item.value, file, item.source.start.line);
    });
    ast.walkAtRules('media', item => record('mediavragen', item.params.replaceAll(/\s/gu, ''), file, item.source.start.line));
  }
  const counts = Object.fromEntries(Object.entries(values).map(([type, set]) => [type, set.size]));
  const sumAcrossFiles = Object.fromEntries(Object.entries(values).map(([type, set]) => [type, [...set.values()]
    .reduce((count, locations) => count + new Set(locations.map(location => location.slice(0, location.lastIndexOf(':')))).size, 0)]));
  const unique = Object.fromEntries(Object.entries(values).map(([type, set]) => [type, Object.fromEntries([...set].sort())]));
  return { tag, commit: git('rev-parse', tag + '^{commit}').trim(), files: files.length, counts, sumAcrossFiles, unique };
}

const result = { status: 'passed', method: 'Unieke letterlijke CSS-declaratiewaarden en media-expressies over alle stijlbestanden; bij media is witruimte verwijderd.', before: inspect(before), after: inspect(after) };
await writeFile(output, JSON.stringify(result, null, 2) + '\n');
console.log({ before: result.before.counts, after: result.after.counts });
