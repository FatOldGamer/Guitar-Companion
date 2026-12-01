import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import asar from '@electron/asar';
const root=path.resolve(import.meta.dirname,'..'),output=path.join(root,'test-results/instruments-016');
const resources=path.join(root,'release/win-unpacked/resources'),archive=path.join(resources,'app.asar');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const report={status:'running',resources,archive,checks:[]};
try{
  const version=JSON.parse(asar.extractFile(archive,'package.json')).version;
  assert.equal(version,'0.1.16');report.version=version;
  for(const filename of ['soundfonts/MS Basic.sf3','audio/spessasynth_processor.min.js']){
    const original=await fs.readFile(path.join(root,'public',filename)),packed=asar.extractFile(archive,path.join('dist',filename));
    assert.equal(hash(packed),hash(original));
    report.checks.push({kind:'asset',filename,bytes:packed.length,sha256:hash(packed),status:'passed'});
  }
  for(const filename of ['SpessaSynth-LICENSE','SpessaSynth-Core-LICENSE','STB-Vorbis-LICENSE','STB-Vorbis-Readme.md','MS-Basic-License.md','MS-Basic-Readme.md','MS-Basic-Changelog.md','MS-Basic-Upstream.json','Instrument-Library.txt']){
    const original=await fs.readFile(path.join(root,'.local/third-party-notices',filename)),packed=await fs.readFile(path.join(resources,'licenses',filename));
    assert.equal(hash(packed),hash(original));assert.ok(packed.length>20);
    report.checks.push({kind:'license-or-attribution',filename,bytes:packed.length,sha256:hash(packed),status:'passed'});
  }
  const html=asar.extractFile(archive,'dist/index.html').toString();
  assert.match(html,/script-src[^;]*'wasm-unsafe-eval'/);assert.doesNotMatch(html,/script-src[^;]*'unsafe-eval'/);
  const desktop=asar.extractFile(archive,'tests/desktop.cjs').toString();
  assert.ok(desktop.includes('runInstrumentAcceptance'));assert.ok(desktop.includes('assert.match(project.score.title,/that.s a plenty/i)'));
  assert.ok(desktop.includes("assert.equal(sourceBeamGroups,77"));assert.ok(desktop.includes("assert.equal(sourceBeamGroups,23"));
  report.archiveSha256=hash(await fs.readFile(archive));
  const exe=path.join(root,'release',`Guitarist-Companion-${version}-Portable.exe`),bytes=await fs.readFile(exe);
  report.executable={path:exe,bytes:bytes.length,sha256:hash(bytes)};
  const manifest=await fs.readFile(path.join(root,'release/SHA256SUMS.txt'),'utf8');
  assert.ok(manifest.includes(`${report.executable.sha256}  ${path.basename(exe)}`));
  report.cspWebAssemblyOnly=true;report.status='passed';
}catch(error){report.status='failed';report.error=error.stack??String(error);process.exitCode=1;}
await fs.mkdir(output,{recursive:true});
await fs.writeFile(path.join(output,'packaged-assets-verification.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
