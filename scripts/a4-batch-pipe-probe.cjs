'use strict';
const {spawn}=require('node:child_process');
const path=require('node:path');
const fs=require('node:fs/promises');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const output=path.join(root,'test-results/a4-batch/closed-pipe-probe');
(async()=>{
  const child=spawn(path.join(root,'node_modules/electron/dist/electron.exe'),[path.join(__dirname,'a4-batch-export.cjs'),'--probe-closed-pipe',`--output=${output}`],{cwd:root,windowsHide:true,stdio:['ignore','pipe','pipe']});
  // Reproduce the actual failure: the short-lived parent loses its streams.
  child.stdout.destroy();child.stderr.destroy();
  const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',resolve);});
  assert.equal(code,0,'Background worker survives both closed output pipes.');
  const report=JSON.parse(await fs.readFile(path.join(output,'closed-pipe-probe.json'),'utf8'));
  assert.equal(report.status,'passed');
  const log=await fs.readFile(report.logFile,'utf8');
  assert.match(log,/CLOSED_PIPE_PROBE: disk logging/);assert.match(log,/ERROR CLOSED_PIPE_PROBE/);
  console.log(JSON.stringify({status:'passed',exitCode:code,output}));
})().catch(error=>{console.error(error);process.exitCode=1;});
