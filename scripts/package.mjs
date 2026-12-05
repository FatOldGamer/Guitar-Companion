import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {RECORDING_BANKS,recordingLicenseList} from '../src/recording-library.mjs';
import {MS_BASIC_LICENSE_SOURCE} from '../src/recording-licenses.mjs';
import { verifyAudioEngine, verifyRockEngine } from './audio-engine-manifest.mjs';

const root = path.resolve(import.meta.dirname, '..');
const output = path.resolve(root, process.argv[2] || 'release');
const electron = path.join(root, 'node_modules/electron/dist');
const {displayVersion,version}=JSON.parse(await readFile(path.join(root,'package.json'),'utf8'));
const audioEngines=await Promise.all([
  verifyAudioEngine(path.join(root,'.local/audio-transcription/runtime')),
  verifyRockEngine(path.join(root,'.local/audio-rock/runtime')),
]);
for (const engine of audioEngines) console.log(`${engine.engine} ${engine.version} en ${engine.files.length} bestanden gecontroleerd.`);
for (const file of ['Audiveris.exe', 'app/audiveris.jar', 'tessdata/eng.traineddata', 'runtime/bin/server/jvm.dll']) {
  await access(path.join(root, '.local/audiveris/Audiveris', file)).catch(() => { throw new Error(`Audiveris mist ${file}. Voer scripts/prepare-omr.ps1 uit.`); });
}
await access(path.join(electron, 'electron.exe'));
const popplerRoot=path.join(root,'.local/poppler');
const popplerManifest=JSON.parse(await readFile(path.join(popplerRoot,'manifest.json'),'utf8'));
if(popplerManifest.version!=='26.11.0'||popplerManifest.licenseComplete!==true||!Array.isArray(popplerManifest.files)||!popplerManifest.files.length)throw new Error('De gecontroleerde Poppler-bundel of de bijbehorende licenties ontbreken.');
const popplerFiles=new Set();
for(const item of popplerManifest.files){
  if(typeof item.path!=='string'||!item.path||item.path.includes('\\')||item.path.includes(':')||path.posix.isAbsolute(item.path)||path.win32.isAbsolute(item.path)||item.path.split('/').some(piece=>!piece||piece==='.'||piece==='..')||popplerFiles.has(item.path.toLowerCase())||!/^[a-f0-9]{64}$/.test(item.sha256))throw new Error('Ongeldig Poppler-bestandsmanifest.');
  const bytes=await readFile(path.join(popplerRoot,item.path));
  if(createHash('sha256').update(bytes).digest('hex')!==item.sha256)throw new Error(`De Poppler-bundel is gewijzigd: ${item.path}.`);
  popplerFiles.add(item.path.toLowerCase());
}
async function verifyPopplerTree(directory,relative=''){
  for(const entry of await readdir(directory,{withFileTypes:true})){
    const file=relative+entry.name;
    if(entry.isDirectory())await verifyPopplerTree(path.join(directory,entry.name),file+'/');
    else if(!entry.isFile()||file!=='manifest.json'&&!popplerFiles.has(file.toLowerCase()))throw new Error(`Onverwacht bestand in Poppler-bundel: ${file}.`);
  }
}
await verifyPopplerTree(popplerRoot);
for(const file of ['Library/bin/pdftoppm.exe','share/poppler'])await access(path.join(popplerRoot,file));
const notices = path.join(root, '.local/portable-notices');
await mkdir(notices, { recursive:true });
await copyFile(path.join(popplerRoot,'manifest.json'),path.join(notices,'Poppler-Runtime-Manifest.json'));
await writeFile(path.join(notices,'Poppler-Runtime.txt'),'Poppler 26.11.0 (GPL-2.0-or-later) is shipped as a separate executable. Its exact conda-forge packages, build recipes, source references, DLL hashes and individual dependency notices are included in resources/poppler/manifest.json and resources/poppler/notices.\n');
for (const [label, name] of [
  ['alphaTab','@coderline/alphatab'], ['VexFlow','vexflow'], ['MIDI','@tonejs/midi'],
  ['XML','fast-xml-parser'], ['fflate','fflate'], ['strnum','strnum'], ['PDF.js','pdfjs-dist'],
  ['Canvas','@napi-rs/canvas'], ['Canvas-Windows','@napi-rs/canvas-win32-x64-msvc'],
  ['ReadableStream','node-readable-to-web-readable-stream'],
  ['DM-Sans','@fontsource-variable/dm-sans'], ['Manrope','@fontsource-variable/manrope'],
  ['SpessaSynth','spessasynth_lib'], ['SpessaSynth-Core','spessasynth_core'], ['STB-Vorbis','stb-vorbis'],
]) {
  const base = path.join(root, 'node_modules', name);
  for (const license of ['LICENSE','LICENSE.md','LICENSE.txt','OFL.txt']) {
    try { await copyFile(path.join(base, license), path.join(notices, `${label}-${license}`)); break; }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}
const audioRoot=path.join(root,'public/soundfonts');
const recordingNotices=path.join(notices,'recordings');
await mkdir(recordingNotices,{recursive:true});
await copyFile(path.join(audioRoot,MS_BASIC_LICENSE_SOURCE.licenseFile),path.join(notices,MS_BASIC_LICENSE_SOURCE.licenseFile));
await writeFile(path.join(notices,'Recording-Licenses.json'),JSON.stringify(recordingLicenseList(),null,2)+'\n');
for(const bank of RECORDING_BANKS){
  await copyFile(path.join(audioRoot,bank.file.replace(/\.sf3$/,'.sources.json')),path.join(recordingNotices,`${bank.id}.sources.json`));
  await copyFile(path.join(audioRoot,bank.source.licenseFile),path.join(recordingNotices,path.basename(bank.source.licenseFile)));
}
await copyFile(path.join(root,'node_modules/stb-vorbis/README.md'),path.join(notices,'STB-Vorbis-Readme.md'));
const synthPackages=await Promise.all(['spessasynth_lib','spessasynth_core','stb-vorbis'].map(async name=>{
  const data=JSON.parse(await readFile(path.join(root,'node_modules',name,'package.json'),'utf8'));
  return `${name} ${data.version}: ${data.license}; ${data.repository?.url??data.homepage??''}`;
}));
await writeFile(path.join(notices,'Instrument-Library.txt'),
  `${RECORDING_BANKS.length} named instrument banks with recorded or synthesized samples. Instrument source manifests and source terms are in recordings/.\n`+
  synthPackages.join('\n')+'\n'+
  'stb-vorbis includes the original stb_vorbis decoder under its public-domain or MIT option; its upstream notice is described in STB-Vorbis-Readme.md.\n');
const omrNotices = 'Audiveris 5.11.0 (GNU AGPL v3). Exact source and build files: https://github.com/Audiveris/audiveris/tree/5.11.0\nEnglish OCR data from Tesseract (Apache 2.0): https://github.com/tesseract-ocr/tessdata/tree/4.1.0\nJava runtime notices ship in the Audiveris runtime directory.\n';
await writeFile(path.join(notices, 'Audiveris-and-OCR.txt'), omrNotices);
for (const name of ['Audiveris-LICENSE.txt', 'Tesseract-LICENSE.txt']) {
  const source = path.join(root, '.local', name);
  await copyFile(source, path.join(notices, name)).catch(error => { if (error.code !== 'ENOENT') throw error; });
}

function run(script, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script,...args], { cwd:root, windowsHide:true, stdio:'inherit', env:{ ...process.env, CSC_IDENTITY_AUTO_DISCOVERY:'false', ELECTRON_BUILDER_CACHE:path.join(root,'.local/electron-builder-cache'), ELECTRON_BUILDER_COMPRESSION_LEVEL:'3' } });
    child.once('error', reject);
    child.once('exit', code => code === 0 ? resolve() : reject(new Error(`Bouwstap mislukt (${code}).`)));
  });
}
await run('scripts/update-recording-catalog.mjs',['--check']);
await run('scripts/build-spessa-worklet.mjs', ['--check']);
await run('scripts/build-feedback-runtime.mjs', []);
await run('node_modules/vite/bin/vite.js', ['build','--configLoader','native']);
await run('node_modules/electron-builder/cli.js', ['--win','portable','--x64','--publish','never',`--config.electronDist=${electron}`,`--config.directories.output=${output}`]);
const packagedResources=path.join(output,'win-unpacked','resources');
await Promise.all([
  verifyAudioEngine(path.join(packagedResources,'audio-transcription')),
  verifyRockEngine(path.join(packagedResources,'audio-rock')),
]);
const name = `Guitarist-Companion-${displayVersion??version}-Portable.exe`;
const hash = createHash('sha256');
for await (const chunk of createReadStream(path.join(output, name))) hash.update(chunk);
await writeFile(path.join(output, 'SHA256SUMS.txt'), `${hash.digest('hex')}  ${name}\n`);
console.log(path.join(output,name));
