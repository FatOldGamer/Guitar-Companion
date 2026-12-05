import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const required = ['audiocpp_cli.exe', 'dettato-f16.gguf', 'licenses/AudioCPP-LICENSE.txt',
  'licenses/Dettato-LICENSE.txt', 'licenses/Dettato-NOTICE.txt', 'licenses/Bronnen.txt'];

function normalizedName(name) {
  return typeof name === 'string' && /^[a-z\d][a-z\d_.\/-]*$/iu.test(name) &&
    name.split('/').every((component) => component && component !== '.' && component !== '..');
}

async function verifyFiles(directory, files, prefix = '') {
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const name = prefix + item.name;
    const filename = path.join(directory, item.name);
    if (item.isDirectory()) {
      await verifyFiles(filename, files, name + '/');
      continue;
    }
    if (!item.isFile()) throw new Error(`Ongeldig bestand in de audioherkenner: ${name}.`);
    if (name === 'manifest.json') continue;
    const expected = files.get(name);
    if (!expected || (await stat(filename)).size !== expected.bytes) throw new Error(`Onverwacht bestand in de audioherkenner: ${name}.`);
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(filename)) hash.update(chunk);
    if (hash.digest('hex') !== expected.sha256) throw new Error(`Bestand in de audioherkenner is gewijzigd: ${name}.`);
    files.delete(name);
  }
}

export async function verifyAudioEngine(directory) {
  const manifestPath = path.join(directory, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8').catch(() => {
    throw new Error('De audioherkenner ontbreekt. Voer scripts/prepare-audio-engine.ps1 uit.');
  }));
  if (manifest.schemaVersion !== 1 || manifest.platform !== 'win32-x64' || manifest.engine !== 'audio.cpp' ||
      manifest.version !== '0.9.7' || manifest.licenseComplete !== true || !Array.isArray(manifest.files)) {
    throw new Error('De audioherkenner mist een bijpassend bestands- en licentiemanifest.');
  }
  const files = new Map(), lowerNames = new Set();
  for (const entry of manifest.files) {
    if (!normalizedName(entry?.path) || !/^[a-f0-9]{64}$/u.test(entry.sha256) ||
        !Number.isSafeInteger(entry.bytes) || entry.bytes < 1 || lowerNames.has(entry.path.toLowerCase())) {
      throw new Error('Ongeldige bestandslijst van de audioherkenner.');
    }
    files.set(entry.path, entry);
    lowerNames.add(entry.path.toLowerCase());
  }
  if (!required.every((file) => files.has(file)) || files.get('dettato-f16.gguf').sha256 !== manifest.modelSha256) {
    throw new Error('De audioherkenner mist het Dettato-model of de bijbehorende licenties.');
  }
  await verifyFiles(directory, files);
  if (files.size) throw new Error('De audioherkenner mist bestanden uit de gecontroleerde bundel.');
  return manifest;
}
