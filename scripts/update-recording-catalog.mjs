import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {recordingLicense} from '../src/recording-licenses.mjs';

const root = path.resolve(import.meta.dirname, '..');
const audio = path.join(root, 'public/soundfonts');
const directory = path.join(audio, 'recordings');
const catalog = path.join(root, 'src/recording-catalog.json');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const validHash = value => /^[0-9a-f]{64}$/.test(value);
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const categories = ['aerophone','chordophone','idiophone','membranophone','electrophone'];
const midi = value => Number.isInteger(value) && value >= 0 && value <= 127;
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const fields = ['id','name','family','category','excitation','source','file','bytes','sha256','program','bankMSB',
  'bankLSB','patchProgram','range','melodyRange','defaultFor','aliases','techniques','pitch','keys','unpitchedKeys','oneShot','isDrum','onsetToleranceMs','techniqueOf','technique','playbackKey'];
const addresses = new Set(), defaults = new Set(), labels = new Set(), assets = new Set();
const entries = [];
const files = (await readdir(directory).catch(error => {
  if (error.code === 'ENOENT') return [];
  throw error;
})).sort();
for (const filename of files.filter(file => file.endsWith('.sources.json'))) {
  const item = JSON.parse(await readFile(path.join(directory, filename), 'utf8'));
  assert.ok(idPattern.test(item.id) && filename === `${item.id}.sources.json` && item.file === `${item.id}.sf3`, filename);
  const describe = label => `${filename} · ${label}`;
  for (const key of ['name','family','excitation']) assert.ok(nonempty(item[key]), describe(key));
  assert.ok(!labels.has(item.name.toLocaleLowerCase('nl')), describe('Dubbele instrumentnaam'));
  labels.add(item.name.toLocaleLowerCase('nl'));
  assert.ok(categories.includes(item.category), describe('Instrumentklasse'));
  for (const key of ['program','bankLSB','patchProgram']) assert.ok(midi(item[key]), describe(key));
  assert.ok(Number.isInteger(item.bankMSB) && (item.bankMSB >= 111 && item.bankMSB <= 127 ||
    item.isDrum===true && item.bankMSB===0 && item.bankLSB===0), describe('Eigen banknummer'));
  const address = [item.bankMSB,item.bankLSB,item.patchProgram,Boolean(item.isDrum)].join(':');
  assert.ok(!addresses.has(address), describe('Dubbele SoundFont-bank en patch'));
  addresses.add(address);
  assert.ok(item.range?.length === 2 && item.range.every(midi) && item.range[0] <= item.range[1], describe('Speelbereik'));
  if (item.melodyRange !== undefined) assert.ok(item.melodyRange?.length===2 && item.melodyRange.every(midi) &&
    item.melodyRange[0]>=item.range[0] && item.melodyRange[0]<=item.melodyRange[1] && item.melodyRange[1]<=item.range[1], describe('Melodiebereik'));
  for (const key of ['aliases','techniques']) if (item[key] !== undefined) {
    assert.ok(Array.isArray(item[key]) && item[key].every(nonempty), describe(key));
  }
  if (item.defaultFor !== undefined) {
    assert.ok(item.defaultFor === item.program && !item.isDrum
      && !defaults.has(item.defaultFor), describe('Overschrijving van General MIDI'));
    defaults.add(item.defaultFor);
  }
  if (item.keys !== undefined) {
    assert.ok(Array.isArray(item.keys) && item.keys.length && item.keys.every(key=>midi(key)&&key>=item.range[0]&&key<=item.range[1]), describe('Slagwerktoetsen'));
  }
  if (item.unpitchedKeys !== undefined) assert.ok(Array.isArray(item.unpitchedKeys) &&
    item.unpitchedKeys.every(key=>midi(key)&&key>=item.range[0]&&key<=item.range[1]&&(!item.keys||item.keys.includes(key))), describe('Toetsen met vaste toonhoogte'));
  if (item.playbackKey !== undefined) assert.ok(midi(item.playbackKey) && (!item.keys || item.keys.includes(item.playbackKey)), describe('Slagwerktoets'));
  const source = item.source;
  assert.ok(nonempty(source?.name) && nonempty(source.license) && new URL(source.url).protocol === 'https:'
    && /^[a-zA-Z0-9_ .-]+(?:\/[a-zA-Z0-9_ .-]+)*\.txt$/.test(source.licenseFile)
    && !source.licenseFile.split('/').some(component=>component==='..'||component==='.'), describe('Bron en gebruiksvoorwaarden'));
  const license = await readFile(path.join(audio, source.licenseFile));
  assert.ok(license.length && (!source.licenseSha256 || hash(license) === source.licenseSha256), describe('Licentietekst'));
  const rights = recordingLicense(source);
  assert.ok(rights.redistributionAllowed && new URL(rights.termsUrl).protocol === 'https:',describe('Toestemming voor herdistributie'));
  assert.ok(Array.isArray(item.samples) && item.samples.length && item.samples.every(take=>midi(take.root)&&
    midi(take.velocityMin)&&midi(take.velocityMax)&&take.velocityMin>0&&take.velocityMin<=take.velocityMax&&
    nonempty(take.sourcePath)&&validHash(take.sha256)), describe('Verifieerbare opnamegegevens'));
  const recording = await readFile(path.join(directory, item.file));
  assert.ok(recording.length === item.bytes && hash(recording) === item.sha256, describe('SoundFont-controlesom'));
  assets.add(item.file);
  const row = Object.fromEntries(fields.filter(field => item[field] !== undefined).map(field => [field,item[field]]));
  row.source = {...source, licenseSha256:hash(license)};
  entries.push(row);
}
assert.deepEqual(files.filter(file => file.endsWith('.sf3')), [...assets].sort(), 'Iedere klankbank heeft een bronmanifest.');
const indexed = new Map(entries.map(item=>[item.id,item]));
const variants = new Set();
for(const item of entries)if(item.techniqueOf||item.technique){
  const base = indexed.get(item.techniqueOf),key=`${item.techniqueOf}:${item.technique}`;
  assert.ok(base&&base!==item&&base.category===item.category&&base.source.name===item.source.name&&
    nonempty(item.technique)&&!variants.has(key), `Ongeldige speelwijze voor ${item.id}`);
  variants.add(key);
}
const built = JSON.stringify(entries,null,2)+'\n';
if (process.argv.includes('--check')) assert.equal(await readFile(catalog,'utf8'),built,'Voer node scripts/update-recording-catalog.mjs uit.');
else await writeFile(catalog,built);
console.log(`${entries.length} instrumentopnamen gecontroleerd.`);
