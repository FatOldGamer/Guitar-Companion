'use strict';

const {createHash}=require('node:crypto');
const path=require('node:path');
const {readAsar}=require('app-builder-lib/out/asar/asar.js');

const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');

async function verifyArchive(file){
  const archive=await readAsar(file);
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
