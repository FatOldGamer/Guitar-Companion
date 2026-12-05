import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve('.local/audio-repertoire-fixtures');
const home=resolve('.local/audio-transcription/runtime');
const proof=resolve('.local/audit-mp3-performance');
await mkdir(proof,{recursive:true});
const runtime=JSON.parse(await readFile(join(root,'rock-proof-release-runtime.json'),'utf8'));
const requests=runtime.layers.filter(({role})=>['bass','drums','other'].includes(role)).map(({role,wavPath})=>({id:role,audio:wavPath}));
const setup=join(proof,'requests.json');
await writeFile(setup,JSON.stringify({requests}));
const baseline=['--family','dettato','--model',join(home,'dettato-f16.gguf'),'--task','midi','--backend','best','--threads','6','--log','--metrics'];
async function run(id, specific){
  const dir=join(proof,id);
  await mkdir(dir,{recursive:true});
  const start=performance.now();
  let out='';
  const child=spawn(join(home,'audiocpp_cli.exe'),[...baseline,...specific,'--out-dir',dir],{cwd:home,windowsHide:true,env:{...process.env,TMP:dir,TEMP:dir,TMPDIR:dir}});
  child.stdout.on('data',x=>out+=x);
  child.stderr.on('data',x=>out+=x);
  const code=await new Promise((ok,fail)=>{child.once('close',ok);child.once('error',fail);});
  const wallMs=performance.now()-start;
  await writeFile(join(dir,'engine.log'),out);
  const output=await inspect(dir);
  const metricLines=out.split(/\r?\n/).filter(x=>/metrics|using device|unimplemented|failed/i.test(x)).slice(-20);
  return {id,wallMs,code,output,metricLines};
}
async function inspect(dir,prefix=''){
  const files=[];
  for(const entry of await readdir(dir,{withFileTypes:true})){
    const path=join(dir,entry.name);
    if(entry.isDirectory()) files.push(...(await inspect(path,`${prefix}${entry.name}/`)));
    else if(entry.name.endsWith('.mid')) {const bytes=await readFile(path);files.push({file:`${prefix}${entry.name}`,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});}
  }
  return files;
}
const rows=[];
for(const r of requests) rows.push(await run(`los-${r.id}`,['--audio',r.audio]));
rows.push(await run('batch',['--request-sequence',setup,'--batch-manifest-out',join(proof,'batch-manifest.json')]));
await writeFile(join(proof,'resultaat.json'),JSON.stringify(rows,null,2)+'\n');
console.log(JSON.stringify(rows));
