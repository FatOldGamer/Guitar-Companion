import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
const root=path.resolve(import.meta.dirname,'..'),batch=path.join(root,'test-results/a4-batch');
const option=(key,fallback)=>process.argv.find(arg=>arg.startsWith(`--${key}=`))?.slice(key.length+3)??fallback;
const output=path.resolve(option('output',path.join(batch,'published')));
const read=async file=>JSON.parse(await fs.readFile(file,'utf8'));
const hash=async file=>createHash('sha256').update(await fs.readFile(file)).digest('hex');
const publication=await read(path.join(output,'Controle/publicatie.json'));
const inventory=await read(path.join(batch,'inventory/manifest.json'));
const audit=await read(path.join(batch,'final-audit.json'));
const result={status:'checking',version:'0.1.16',checkedAt:new Date().toISOString(),output,originals:[],parts:[],audits:[],errors:[]};
for(const original of inventory.files){
  const source=publication.sources.find(row=>row.sha256===original.sha256);
  const current=await hash(original.source),copy=source&&await hash(path.join(output,source.source));
  result.originals.push({name:original.name,unchanged:current===original.sha256,copyMatches:copy===original.sha256});
  if(current!==original.sha256||copy!==original.sha256||source?.remaining?.length)result.errors.push(`${original.name}: bron of controle niet intact`);
  for(const part of source?.parts??[]){
    const row={source:original.name,name:part.name,files:{}};
    for(const kind of ['project','pdf','musicxml','midi']){
      const file=part.files[kind];
      row.files[kind]=Boolean(file)&&await hash(path.join(output,file))===publication.files[file];
      if(!row.files[kind])result.errors.push(`${original.name}: ${kind} ontbreekt of gewijzigd`);
    }
    result.parts.push(row);
  }
}
for(const file of Object.keys(publication.files).filter(file=>file.startsWith(`Controle${path.sep}`))){
  const matches=await hash(path.join(output,file))===publication.files[file];result.audits.push({file,matches});if(!matches)result.errors.push(`${file}: audit gewijzigd`);
}
const portable=path.join(root,'release/Guitarist-Companion-0.1.16-Portable.exe'),sums=(await fs.readFile(path.join(root,'release/SHA256SUMS.txt'),'utf8')).trim().split(/\s+/);
result.portable={file:portable,sha256:await hash(portable),matchesChecksum:sums[1]===path.basename(portable)&&sums[0]===await hash(portable)};
if(!result.portable.matchesChecksum)result.errors.push('Portablevingerafdruk wijkt af.');
if(result.originals.length!==132||result.parts.length!==133||audit.openItems||audit.integrity.failed)result.errors.push('Onvolledige repertoirecontrole.');
result.status=result.errors.length?'failed':'passed';
await fs.writeFile(path.join(batch,'publication-verification-016.json'),JSON.stringify(result,null,2));
console.log(JSON.stringify({status:result.status,sources:result.originals.length,parts:result.parts.length,audits:result.audits.length,errors:result.errors,portable:result.portable}));
if(result.errors.length)process.exitCode=1;
