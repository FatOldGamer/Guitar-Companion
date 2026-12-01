'use strict';
const {rasterizePdf,createPdfRasterizer}=require('../desktop/pdf-raster.cjs');
const {spawn}=require('node:child_process');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {vectorPdf}=require('./pdf-raster-fixtures.cjs');
const base=path.resolve(__dirname,'..');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
(async()=>{
  const output=await fs.mkdtemp(path.join(base,'test-results','pdf-raster-runtime-')),popplerHome=path.join(base,'.local/poppler'),calls=[];
  const run=createPdfRasterizer({spawnProcess:(exe,args,options)=>{const child=spawn(exe,args,options);calls.push({exe,args,cwd:options.cwd,path:options.env.PATH,pid:child.pid,stderr:''});const record=calls.at(-1);child.stderr?.on('data',chunk=>record.stderr+=chunk.toString());return child;}});
  const {bytes}=vectorPdf([{media:[0,0,5000,5000],crop:[0,0,300,150]},{media:[0,0,5000,5000],crop:[100,200,400,350],rotation:90,x:115,y:260},{rotation:180}]),before=sha(bytes);
  const result=await run({bytes,pages:[1,2,3],popplerHome,runtimeHome:base});assert.equal(sha(bytes),before);assert.deepEqual(result.sourcePages,[1,2,3]);
  await fs.writeFile(path.join(output,'vector-original.pdf'),bytes);await fs.writeFile(path.join(output,'vector-hybrid.pdf'),result.bytes);
  for(const call of calls){assert.ok(call.args.includes('-cropbox'));assert.equal(call.path,path.join(popplerHome,'Library/bin'));assert.doesNotMatch(call.stderr,/font.*(?:error|not found|missing)|fontconfig|could not find/i);}
  const original=path.join(base,'test-results/workspace-021/live-user-pdfs/BirdSong39684-Birdsong.pdf'),birdBytes=new Uint8Array(await fs.readFile(original)),birdHash=sha(birdBytes),bird=await rasterizePdf({bytes:birdBytes,pages:[6],runtimeHome:base,popplerHome});
  await fs.writeFile(path.join(output,'bird-poppler-hybrid.pdf'),bird.bytes);assert.equal(sha(await fs.readFile(original)),birdHash);
  await fs.writeFile(path.join(output,'report.json'),JSON.stringify({status:'rendered-needs-pixel-inspection',method:'Actual fixed bundled Poppler process, P5 pixels and merge worker; no PATH fallback.',popplerHome,calls,sourceSha256:before,birdOriginal:original,birdOriginalSha256:birdHash,birdOriginalUnchanged:true,birdSourcePages:bird.sourcePages,birdRasterizedPages:bird.rasterizedPages,vectorExpectedImageSizes:[[1250,625],[625,1250],[1250,625]],limits:'This is real raster execution and original-preservation proof. Pixel/font inspection and complete native OMR acceptance are separate.'},null,2));console.log(output);
})().catch(error=>{console.error(error);process.exitCode=1;});
