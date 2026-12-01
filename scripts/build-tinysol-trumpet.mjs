import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {promisify} from 'node:util';
import {measuredPitch} from './audit-recording-library.mjs';
import {buildOpenInstruments} from './build-versilian-library.mjs';

function tuneSustainedPitch(wave,midi,rate){
  const estimates=[110,180,250,340,430].map(ms=>measuredPitch(wave,midi,rate,Math.round(ms*rate/1000)))
    .filter(value=>value?.correlation>.83&&Math.abs(value.cents)<75)
    .map(value=>value.cents).sort((a,b)=>a-b);
  if(estimates.length<4)return 0;
  const middle=estimates.length>>1;
  const median=(estimates[middle]+estimates[(estimates.length-1)>>1])/2;
  return Math.abs(median)>8&&Math.sign(estimates[0])===Math.sign(estimates.at(-1))
    ?-Math.round(median):0;
}

// Use the ZIP and CSV published for this exact version of the dataset.
const directory=path.resolve(process.argv[2]??path.join(import.meta.dirname,'../.local/tinysol'));
const archive=path.join(directory,'TinySOL.zip');
const metadata=await readFile(path.join(directory,'TinySOL_metadata.csv'));
const hash=createHash('md5');
for await(const block of createReadStream(archive))hash.update(block);
assert.equal(hash.digest('hex'),'73b776bd2a36d6741a7594ff8fe2ea6b','TinySOL.zip wijkt af van de Zenodo-bron.');
assert.equal(createHash('md5').update(metadata).digest('hex'),'f4d20e1a896530bf1d3b1d199e7467be','TinySOL_metadata.csv wijkt af van de Zenodo-bron.');

const takes=[];
for(const line of metadata.toString('utf8').split(/\r?\n/)){
  const [file,,,instrument,,technique,,note,key,dynamic,,resampled]=line.split(',');
  if(instrument!=='TpC'||technique!=='ord'||resampled!=='False')continue;
  assert.match(file,/^Brass\/TpC\/TpC-ord-[A-G]#?[3-6]-(?:pp|mf|ff)-N\.wav$/);
  const midi=Number(key);
  assert.ok(Number.isInteger(midi)&&midi>=54&&midi<=86&&file.includes(`-${note}-${dynamic}-`));
  takes.push({file:`TinySOL/audio/Brass/Trumpet_C/ordinario/${path.posix.basename(file)}`,midi,dynamic});
}
assert.equal(takes.length,92);
const lowerBounds={pp:1,mf:49,ff:108};
const map=[];
for(let midi=54;midi<=86;midi++){
  const layers=takes.filter(take=>take.midi===midi).sort((a,b)=>lowerBounds[a.dynamic]-lowerBounds[b.dynamic]);
  assert.ok(layers.length>=2&&layers[0].dynamic==='pp',`Ontbrekende dynamiek voor MIDI ${midi}`);
  const boundaries=[1,...layers.slice(1).map(take=>take.dynamic==='ff'&&layers.length===2?66:lowerBounds[take.dynamic]),128];
  for(const [index,take] of layers.entries()){
    map.push(`<region> sample=${take.file} key=${midi} lovel=${boundaries[index]} hivel=${boundaries[index+1]-1}`);
  }
}

const run=promisify(execFile);
await run('tar',['-xf',archive,'-C',directory,...takes.map(take=>take.file)],{windowsHide:true});
const patch='trumpet-c-original-takes.sfz';
await writeFile(path.join(directory,patch),map.join('\n')+'\n');
const authors='Carmine Emanuele Cella, Daniele Ghisi, Vincent Lostanlen, Fabien Lévy, Joshua Fineberg en Yan Maresz';
const license='TinySOL-CC-BY-4.txt';
const licenseUrl='https://creativecommons.org/licenses/by/4.0/';
const attribution=`TinySOL (2020), ${authors}. Originele SOL-opnamen: IRCAM, Parijs. Versie 10.5281/zenodo.3632193, https://doi.org/10.5281/zenodo.3632193. Creative Commons Attribution 4.0 International, ${licenseUrl}. Guitarist Companion verzorgde selectie, aanslaguitlijning, kalibratie van toonhoogte en niveaus, monoconversie, lussen en SF3-codering.`;
await writeFile(path.join(directory,license),attribution+'\n');
await buildOpenInstruments([{
  id:'trumpet-c',name:'Trompet in C · IRCAM',patch,
  category:'aerophone',family:'Koperblazers',program:56,patchProgram:107,sustain:true,
  limitToRecordedRange:true,onsetToleranceMs:65,tail:7,tuneWave:tuneSustainedPitch,
  excitation:'Lippen brengen de luchtkolom in trilling. De ventielen verlengen de buis in stappen. De kortere C-buis klinkt op geschreven toonhoogte.',
  aliases:['C-trompet','C trumpet','Trompette en ut'],techniques:['Aangehouden solotoon zonder demper'],
  processing:'44.1 kHz mono Vorbis from original non-resampled TinySOL C trumpet takes. Exact recorded concert pitch per key, with velocity layers where recorded. Use the adjacent dynamic of the same pitch where a layer was not recorded. A fixed cents correction centres consistent deviations in the held notes and preserves note attacks. Sustain loops use a phase-aligned crossfade.',
}],{
  name:'IRCAM Studio On Line · TinySOL',author:'TinySOL · IRCAM Studio On Line',baseDirectory:directory,
  revision:'10.5281/zenodo.3632193',url:'https://doi.org/10.5281/zenodo.3632193',attribution,
  license:'CC-BY-4.0',licenseMatch:/Creative Commons Attribution 4\.0 International/,licenseUrl,
  licensePath:license,licenseFile:`recordings/${license}`,
  recording:'C-trompet uit IRCAM Studio On Line (Parijs, 1996–1999), ordinario zonder demper. De openbare catalogus vermeldt merk en model niet.',
});
