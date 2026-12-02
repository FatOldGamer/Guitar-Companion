import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import asar from '@electron/asar';
import { confirmIconReferenceHtml } from '../scripts/icon-reference-fit.mjs';

const [archive, reference, output] = process.argv.slice(2);
assert.ok(archive && reference && output, 'Geef app.asar, de referentie-HTML van set 3.1 en een JSON-uitvoer op.');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const svgSource = 'src/ui-icons.mjs';
const setSource = 'src/icons-data.json';
const packedSet = asar.extractFile(archive, setSource);
const packedRenderer = asar.extractFile(archive, svgSource);
assert.deepEqual(packedSet, await readFile(setSource));
assert.deepEqual(packedRenderer, await readFile(svgSource));
const artwork = JSON.parse(packedSet);
const sourceHtml = await readFile(reference);
const matchingFields = confirmIconReferenceHtml(sourceHtml.toString('utf8'), artwork);
const plectrum = [...artwork.GENRE.standaard.genre.matchAll(/\bd="([^"]+)"/g)].map((hit) => hit[1]);
assert.ok(plectrum.length >= 2);
const assets = asar.listPackage(archive)
  .map((entry) => entry.replace(/^[/\\]/u, ''))
  .map((entry) => ({ entry, name: entry.replaceAll('\\', '/') }));
const inUse = [];
for (const { entry, name } of assets.filter(({ name }) => /^dist\/assets\/.+\.js$/u.test(name))) {
  const bytes = asar.extractFile(archive, entry);
  if (plectrum.every((stroke) => bytes.includes(stroke))) inUse.push({ name, sha256: sha256(bytes) });
}
assert.ok(inUse.length, 'De tekenpaden van het plectrum ontbreken in de gebundelde code.');
const small = Object.entries(artwork.small).flatMap(([genre, factors]) =>
  Object.entries(factors).map(([naam, factor]) => ({ genre, naam, factor })));
assert.equal(small.length, 21);
const report = {
  status: 'passed', set: '3.1', archive: basename(archive),
  reference: { name: basename(reference), sha256: sha256(sourceHtml), matchingFields },
  included: [{ name: setSource, sha256: sha256(packedSet) }, { name: svgSource, sha256: sha256(packedRenderer) }],
  inUse, plectrumPathCount: plectrum.length, small,
};
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
