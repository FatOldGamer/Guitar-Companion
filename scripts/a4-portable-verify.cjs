'use strict';
const fs=require('node:fs');
const fsp=require('node:fs/promises');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const arg=(name,fallback)=>process.argv.find(value=>value.startsWith(`--${name}=`))?.slice(name.length+3)??fallback;
const version=arg('version','0.1.16'),directory=path.resolve(arg('output',path.join(root,'test-results/a4-batch/portable-016-qa')));
const source=arg('source','C:/Users/willi/Music/Gumbo Jazzband/A4');
fs.mkdirSync(directory,{recursive:true});
const exe=path.join(root,'release',`Guitarist-Companion-${version}-Portable.exe`);
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const report={status:'running',version,executable:exe,started:new Date().toISOString(),cases:[]};
const record=()=>fs.writeFileSync(path.join(directory,'portable-verification.json'),JSON.stringify(report,null,2));
async function runCase(id,args){
  const output=path.join(directory,id);assert.ok(!fs.existsSync(output),'Use a new empty test output.');
  const stdout=fs.openSync(path.join(directory,`${id}.stdout.log`),'a'),stderr=fs.openSync(path.join(directory,`${id}.stderr.log`),'a');
  const item={id,status:'running',output,started:new Date().toISOString()};report.cases.push(item);record();
  try{
    const child=spawn(exe,['--self-test',...args,`--smoke-out=${output}`],{cwd:root,windowsHide:true,stdio:['ignore',stdout,stderr]});
    item.pid=child.pid;record();
    const timer=setTimeout(()=>child.kill(),800000);
    try{item.exitCode=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',resolve);});}finally{clearTimeout(timer);}
    assert.equal(item.exitCode,0,'Portable self-test exit status');
    const result=JSON.parse(await fsp.readFile(path.join(output,'report.json'),'utf8'));
    assert.equal(result.status,'passed');assert.equal(result.version,version);assert.equal(result.packaged,true);
    assert.deepEqual(result.consoleErrors??result.errors??[],[]);
    item.result={status:result.status,version:result.version,packaged:result.packaged,cases:result.cases?.map(row=>({id:row.id,status:row.status,playedRoute:row.playedRoute})),originals:result.originals?.map(row=>({id:row.id,status:row.status,measures:row.model?.measures,notes:row.model?.notes})),report:path.join(output,'report.json')};
    item.status='passed';
  }catch(error){item.status='failed';item.error=error.stack??String(error);throw error;}
  finally{fs.closeSync(stdout);fs.closeSync(stderr);item.finished=new Date().toISOString();record();}
}
(async()=>{
  const manifest=fs.readFileSync(path.join(root,'release/SHA256SUMS.txt'),'utf8');
  report.sha256Before=hash(exe);assert.ok(manifest.includes(`${report.sha256Before}  ${path.basename(exe)}`));record();
  const plenty=arg('plenty-project','');
  await runCase('instrument-library',['--accept-instruments']);
  await runCase('mini-navigation',['--accept-navigation',...(plenty?[`--accept-plenty-project=${path.resolve(plenty)}`]:[])]);
  if(arg('only','')!=='navigation'){
    await runCase('big-butter',[`--accept-big-butter-root=${source}`]);
    await runCase('baby-and-basin',[`--accept-pdf-root=${source}`]);
  }
  report.sha256After=hash(exe);assert.equal(report.sha256After,report.sha256Before);assert.equal(fs.readFileSync(path.join(root,'release/SHA256SUMS.txt'),'utf8'),manifest);
  report.status='passed';report.finished=new Date().toISOString();record();
})().catch(error=>{report.status='failed';report.error=error.stack??String(error);report.finished=new Date().toISOString();record();process.exitCode=1;});
