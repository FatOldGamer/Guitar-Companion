import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';

const root=path.resolve(import.meta.dirname,'..');
const option=(name,fallback)=>process.argv.find(value=>value.startsWith(`--${name}=`))?.slice(name.length+3)??fallback;
const input=path.resolve(option('input','C:/Users/willi/Music/Gumbo Jazzband/A4'));
const output=path.resolve(option('output',path.join(root,'test-results/a4-batch/recognition')));
const concurrency=Math.min(2,Math.max(1,Number(option('concurrency','2'))));
const selection=option('select','').toLowerCase();
const limit=Number(option('limit','0'));
const home=path.join(root,'.local/audiveris/Audiveris');
const require=createRequire(import.meta.url);
const {recoverPdfChords}=require('../desktop/pdf-chords.cjs');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
await fs.access(path.join(home,'Audiveris.exe'));
await fs.mkdir(output,{recursive:true});
const filenames=(await fs.readdir(input,{withFileTypes:true})).filter(row=>row.isFile()&&/\.pdf$/i.test(row.name)&&(!selection||row.name.toLowerCase().includes(selection))).map(row=>row.name).sort((a,b)=>a.localeCompare(b,'nl',{numeric:true}));
if(limit>0)filenames.splice(limit);
const manifest={kind:'guitarist-companion-a4-recognition',version:1,input,output,started:new Date().toISOString(),status:'running',sources:[]};
for(const name of filenames){
  const filename=path.join(input,name),bytes=await fs.readFile(filename),sourceSha256=sha(bytes);
  manifest.sources.push({name,path:filename,sha256:sourceSha256,id:sourceSha256.slice(0,12),bytes:bytes.length,status:'pending'});
}
let serial=Promise.resolve();
const persist=()=>serial=serial.then(()=>fs.writeFile(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2)));
await persist();
async function allFiles(folder){
  const files=[];
  for(const entry of await fs.readdir(folder,{withFileTypes:true})){
    const file=path.join(folder,entry.name);
    if(entry.isDirectory())files.push(...await allFiles(file));else if(entry.isFile())files.push(file);
  }
  return files;
}
async function job(source,index){
  const directory=path.join(output,source.id),reportPath=path.join(directory,'recognition.json');
  try{
    const prior=JSON.parse(await fs.readFile(reportPath,'utf8'));
    if(prior.source.sha256!==source.sha256)throw Error('Bronhashconflict.');
    if(prior.status==='recognized'&&!process.argv.includes('--force')){
      for(const result of prior.results)await fs.access(path.join(directory,result.relativePath));
      Object.assign(source,{status:'recognized',report:reportPath,cached:true,results:prior.results.length,partial:prior.results.some(row=>row.recognition.partial)});
      console.log(`CACHED ${index+1}/${filenames.length}: ${source.name}`);await persist();return;
    }
  }catch(error){if(error.message==='Bronhashconflict.')throw error;}
  await fs.mkdir(directory,{recursive:true});
  const work=await fs.mkdtemp(path.join(directory,'job-')),resultRoot=path.join(work,'output'),profile=path.join(work,'profile'),sourcePath=path.join(work,'score.pdf');
  await Promise.all([fs.mkdir(resultRoot),fs.mkdir(profile),fs.copyFile(source.path,sourcePath)]);
  Object.assign(source,{status:'recognizing',started:new Date().toISOString(),report:reportPath});await persist();
  console.log(`START ${index+1}/${filenames.length}: ${source.name}`);
  const report={kind:'guitarist-companion-a4-recognition-result',version:1,source:{...source},status:'running',work,results:[]};
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(new Error('Audiveris overschreed de zes minuten.')),360000);
  let log='',exitCode=null;
  try{
    await new Promise((resolve,reject)=>{
      const child=spawn(path.join(home,'Audiveris.exe'),['-batch','-export','-output',resultRoot,'--',sourcePath],{
        cwd:work,windowsHide:true,signal:controller.signal,
        env:{...process.env,APPDATA:profile,LOCALAPPDATA:profile,TESSDATA_PREFIX:path.join(home,'tessdata'),OMP_THREAD_LIMIT:'2',_JAVA_OPTIONS:`-XX:ActiveProcessorCount=2 -Xmx1536m -Duser.home="${profile}"`},
      });
      const capture=chunk=>{log+=chunk.toString();};
      child.stdout.on('data',capture);child.stderr.on('data',capture);
      let problem;child.once('error',error=>{problem=error;});child.once('close',code=>{exitCode=code;problem?reject(problem):resolve();});
    });
    const files=(await allFiles(resultRoot)).filter(file=>/\.(mxl|musicxml)$/i.test(file)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
    if(!files.length)throw Error(`Geen bewerkbare partituur gevonden. ${log.slice(-1500)}`);
    const partial=/no correct rhythm|error visiting measure|unresolved rhythm|Voice\{[^}\r\n]*excess:[^}\r\n]*\}\s+too long/i.test(log);
    for(const file of files){
      const result={name:path.basename(file),relativePath:path.relative(directory,file),sha256:sha(await fs.readFile(file)),recognition:{partial},warnings:[]};
      if(partial)result.warnings.push('Audiveris meldde ritmeproblemen. Deze kandidaat vereist controle aan de oorspronkelijke PDF.');
      try{
        const recovered=await recoverPdfChords({inputPath:sourcePath,resultPath:file,selectedPages:[],signal:AbortSignal.timeout(30000)});
        result.pdfChords=recovered?.parts;result.pdfMeasureJoins=recovered?.joins;result.pdfFirstMeasureLabel=recovered?.firstMeasureLabel;
        result.warnings.push(...(recovered?.warnings??[]));
      }catch(error){result.warnings.push(`PDF-akkoordherstel: ${error.message}`);}
      report.results.push(result);
    }
    Object.assign(report,{status:'recognized',exitCode,partial,finished:new Date().toISOString()});
    Object.assign(source,{status:'recognized',results:files.length,partial,finished:report.finished});
    console.log(`DONE ${index+1}/${filenames.length}: ${source.name} (${files.length} deelpartituur, concept${partial?', ritmecontrole nodig':''})`);
  }catch(error){
    Object.assign(report,{status:'failed',exitCode,error:String(controller.signal.reason?.message??error.stack??error),finished:new Date().toISOString()});
    Object.assign(source,{status:'failed',error:report.error,finished:report.finished});
    console.log(`FAIL ${index+1}/${filenames.length}: ${source.name}: ${error.message}`);
  }finally{
    clearTimeout(timer);await fs.writeFile(path.join(directory,'audiveris.log'),log);await fs.writeFile(reportPath,JSON.stringify(report,null,2));await persist();
  }
}
let cursor=0;
await Promise.all(Array.from({length:concurrency},async()=>{while(cursor<manifest.sources.length){const index=cursor++;await job(manifest.sources[index],index);}}));
manifest.finished=new Date().toISOString();manifest.counts=Object.fromEntries(['recognized','failed'].map(status=>[status,manifest.sources.filter(source=>source.status===status).length]));
manifest.status=manifest.counts.failed?'completed-with-errors':'completed';await persist();console.log(JSON.stringify(manifest.counts));
if(manifest.counts.failed)process.exitCode=1;
