import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const required = ['audiocpp_cli.exe', 'dettato-f16.gguf', 'licenses/AudioCPP-LICENSE.txt',
  'licenses/Dettato-LICENSE.txt', 'licenses/Dettato-NOTICE.txt', 'licenses/Bronnen.txt'];
const rockModel = 'weights/scnet/scnet.int8.onnx';
const rockRequired = [rockModel, 'node_modules/onnxruntime-node/bin/napi-v6/win32/x64/onnxruntime_binding.node',
  'licenses/SCNet-LICENSE.txt', 'licenses/SCNet-modelkaart.md', 'licenses/ONNXRuntime-LICENSE',
  'licenses/ONNXRuntime-ThirdPartyNotices.txt', 'licenses/Bronnen.txt'];

function normalizedName(name) {
  return typeof name === 'string' && /^[a-z\d][a-z\d_.@\/-]*$/iu.test(name) &&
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

async function verifyRuntime(directory, { engine, version, files: requiredFiles, model, preparation, pinnedSha }) {
  const manifestPath = path.join(directory, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8').catch(() => {
    throw new Error(`De module ${engine} ontbreekt. Voer ${preparation} uit.`);
  }));
  if (manifest.schemaVersion !== 1 || manifest.platform !== 'win32-x64' || manifest.engine !== engine ||
      manifest.version !== version || manifest.licenseComplete !== true || !Array.isArray(manifest.files) ||
      (pinnedSha && manifest.modelSha256 !== pinnedSha)) {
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
  if (!requiredFiles.every((file) => files.has(file)) || files.get(model).sha256 !== manifest.modelSha256) {
    throw new Error(`De module ${engine} mist het model of de bijbehorende licenties.`);
  }
  await verifyFiles(directory, files);
  if (files.size) throw new Error('De audioherkenner mist bestanden uit de gecontroleerde bundel.');
  return manifest;
}

export function verifyAudioEngine(directory) {
  return verifyRuntime(directory, { engine: 'audio.cpp', version: '0.9.7', files: required, model: 'dettato-f16.gguf',
    preparation: 'scripts/prepare-audio-engine.ps1' });
}

export function verifyRockEngine(directory) {
  return verifyRuntime(directory, { engine: 'SCNet', version: '0.7.1', files: rockRequired, model: rockModel,
    preparation: 'scripts/prepare-rock-engine.ps1', pinnedSha: '98228931494151762a1c4ab1ec7899a894b1f81fd4a509921a9d2f9bacc50845' });
}
