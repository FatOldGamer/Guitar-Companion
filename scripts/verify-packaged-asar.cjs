'use strict';

const {createHash}=require('node:crypto');
const path=require('node:path');
const {readAsar}=require('app-builder-lib/out/asar/asar.js');

const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');

async function verifyArchive(file){
  const archive=await readAsar(file);
  function requireFile(name){
    if(!archive.getFile(path.normalize(name),false)?.integrity)throw new Error(`Startbestand ontbreekt in ${path.basename(file)}: ${name}`);
  }
  for(const name of ['package.json','desktop/main.cjs','desktop/preload.cjs','assets/mark.png']){
    requireFile(name);
  }
  requireFile('dist/soundfonts/MS Basic.sf3');
  requireFile('dist/soundfonts/MS Basic_License.md');
  for(const page of ['dist/index.html','dist/tool-window.html']){
    requireFile(page);
    const markup=(await archive.readFile(page)).toString('utf8');
    const staticAssets=[...markup.matchAll(/\b(?:src|href)="(\.\/assets\/[^"#?]+)"/g)];
    if(!staticAssets.some(([,name])=>name.endsWith('.js')))throw new Error(`Startscript ontbreekt in ${page}.`);
    for(const [,name] of staticAssets)requireFile(path.posix.join(path.posix.dirname(page),name));
  }
  let verified=0;
  async function checkTree(entries,folder){
    for(const [name,entry] of Object.entries(entries)){
      const filename=path.join(folder,name);
      if(entry.files){
        await checkTree(entry.files,filename);
      }else if(entry.integrity){
        const bytes=await archive.readFile(filename);
        if(bytes.length!==entry.size||sha256(bytes)!==entry.integrity.hash){
          throw new Error(`Ongeldig bestand in ${path.basename(file)}: ${filename}`);
        }
        verified++;
      }
    }
  }
  await checkTree(archive.header.files,'');
  if(verified===0)throw new Error(`Geen bestandscontroles gevonden in ${path.basename(file)}.`);
  return verified;
}

module.exports=async({appOutDir})=>{
  const verified=await verifyArchive(path.join(appOutDir,'resources','app.asar'));
  console.log(`ASAR-integriteit gecontroleerd voor ${verified} bestanden.`);
};
