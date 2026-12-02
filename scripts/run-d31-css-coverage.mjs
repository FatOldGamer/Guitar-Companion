import {execFileSync, spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {appendFile, mkdir, readFile, symlink, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '..');
const output = path.join(root, '.local/d31-coverage');
const frozen = path.join(output, 'frozen-app');
const fixtureRoot = path.join(root, '.local/d11-aanvulling2-verification/windows/repertoire');
const stamp = new Date().toISOString().replaceAll(/[-:.]/g, '');
const routes = {
  harmony: ['--accept-audit-d29-harmony'],
  'chord-flow': ['--accept-audit-d10-chord-flow'],
  tonality: ['--accept-audit-op7-op8'],
  style: ['--accept-audit-d10-style', '--d29-colors'],
  tools: ['--accept-audit-d29-tools'],
  wheel: ['--accept-audit-d10-proof'],
  genre: ['--accept-audit-d30-genre'],
  bouwstenen: ['--accept-audit-op14-style'],
  repertoire: ['--accept-audit-d8'],
  vensters: ['--d31-extra-windows'],
};

async function hash(filename) {
  const digest = createHash('sha256');
  for await (const bytes of createReadStream(filename)) digest.update(bytes);
  return digest.digest('hex');
}

async function verifyBaseline() {
  const baseline = JSON.parse((await readFile(path.join(output, 'baseline.json'), 'utf8')).replace(/^\uFEFF/, ''));
  const gitHead = execFileSync('git', ['rev-parse', 'v0.6d.11-opmaak'], {cwd: root, encoding: 'utf8'}).trim();
  if (gitHead !== baseline.commit) throw Error('De tag van de nulmeting is gewijzigd.');
  const files = [baseline.archive, ...baseline.css];
  for (const {Path, Hash} of files) {
    if (await hash(Path) !== Hash.toLowerCase()) throw Error('De bevroren bron wijkt af: ' + Path);
  }
  const rawEntry = require('@electron/asar').extractFile(baseline.archive.Path, 'dist/index.html');
  if (!rawEntry.equals(await readFile(path.join(frozen, 'dist/index.html')))) throw Error('De renderer is gewijzigd.');
  return baseline;
}

async function installHook() {
  const test = path.join(frozen, 'tests/desktop.cjs');
  if (!(await readFile(test, 'utf8')).includes('GC_D31_COVERAGE_HOOK')) {
    await appendFile(test, '\nif (process.env.GC_D31_COVERAGE_HOOK) require(process.env.GC_D31_COVERAGE_HOOK).wrap(module.exports);\n');
  }
  const updates = [
    ['audit-d5.cjs', '    report.current=name;', '    await globalThis.gcD31Surface?.(name);'],
    ['audit-d10-style.cjs', '    report.views[theme][name] = captured;', '    await globalThis.gcD31Surface?.(theme+"/"+name);'],
  ];
  for (const [file, anchor, hook] of updates) {
    const target = path.join(frozen, 'tests', file);
    const source = await readFile(target, 'utf8');
    if (!source.includes(anchor)) throw Error('Meldpunt in test ontbreekt: ' + file);
    if (!source.includes(hook)) await writeFile(target, source.replace(anchor, anchor + '\n' + hook));
  }
  const local = path.join(frozen, '.local');
  await mkdir(local, {recursive: true});
  for (const name of ['audiveris', 'poppler']) {
    try { await symlink(path.join(root, '.local', name), path.join(local, name), 'junction'); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
}

async function run(route, visible) {
  const nativeOutput = path.join(output, 'runs', stamp, route);
  const data = path.join(nativeOutput, 'coverage.json');
  const test = path.join(nativeOutput, 'test');
  const args = [frozen, '--self-test', '--smoke-out=' + test, ...routes[route]];
  if (visible) args.push('--visible-tool-windows');
  const env = {
    ...process.env,
    GC_D5_PDF_PROJECT: process.env.GC_D5_PDF_PROJECT || path.join(fixtureRoot, 'bronproject.guitarist'),
    GC_D6_SCAN_PDF: process.env.GC_D6_SCAN_PDF || path.join(fixtureRoot, 'Amazing-Grace.pdf'),
    GC_D31_COVERAGE_HOOK: path.join(root, 'tests/d31-css-coverage.cjs'),
    GC_D31_COVERAGE_ROUTE: route,
    GC_D31_COVERAGE_RAW: data,
  };
  await mkdir(nativeOutput, {recursive: true});
  console.log(route, 'begonnen', nativeOutput);
  const result = await new Promise((resolve, reject) => {
    const child = spawn(require('electron'), args, {cwd: root, env, windowsHide: true});
    child.stdout.pipe(process.stdout);
    child.stderr.pipe(process.stderr);
    child.once('error', reject);
    child.once('exit', (code, signal) => resolve({code, signal}));
  });
  const raw = await readFile(data, 'utf8').then(JSON.parse).catch(() => null);
  const count = raw?.targets.reduce((sum, target) => sum + target.snapshots.length, 0) ?? 0;
  await writeFile(path.join(nativeOutput, 'exit.json'), JSON.stringify({...result, count}));
  console.log(route, 'exit', result.code, 'CDP-metingen', count);
  return result.code === 0 && count > 0;
}

const selected = process.argv.slice(2).filter(arg => !arg.startsWith('--'));
const cases = selected.length ? selected : Object.keys(routes);
for (const name of cases) if (!Object.hasOwn(routes, name)) throw Error('Onbekende route: ' + name);
await verifyBaseline();
await installHook();
for (const name of cases) {
  if (!(await run(name, !process.argv.includes('--hidden')))) process.exitCode = 1;
}
