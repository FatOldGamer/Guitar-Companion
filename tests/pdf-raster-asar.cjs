'use strict';
const {app}=require('electron');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const base=path.resolve(__dirname,'..');
app.whenReady().then(async()=>{
  const output=await fs.mkdtemp(path.join(base,'test-results','pdf-raster-asar-')),source=path.join(output,'source');
  await fs.mkdir(path.join(source,'desktop'),{recursive:true});
  for(const file of ['pdf-raster.cjs','pdf-raster-worker.cjs'])await fs.copyFile(path.join(base,'desktop',file),path.join(source,'desktop',file));
  const {createPackage}=await import('@electron/asar'),archive=path.join(output,'app.asar');await createPackage(source,archive);
  const {grayscaleImagePdf}=require('../desktop/pdf-raster-worker.cjs');
  const {rasterizePdf}=require(path.join(archive,'desktop','pdf-raster.cjs'));
  const bytes=grayscaleImagePdf(new Uint8Array([0,255,255,0]),2,2,72,72),result=await rasterizePdf({bytes,pages:[1],runtimeHome:base,popplerHome:path.join(base,'.local/poppler')});
  assert.deepEqual(result.sourcePages,[1]);assert.deepEqual(result.rasterizedPages,[1]);assert.ok(result.bytes.length>0);
  await fs.writeFile(path.join(output,'result.pdf'),result.bytes);
  await fs.writeFile(path.join(output,'report.json'),JSON.stringify({status:'passed',workerEntrypoint:path.join(archive,'desktop','pdf-raster-worker.cjs'),runtimeHome:base,outputBytes:result.bytes.length,sourcePages:result.sourcePages,rasterizedPages:result.rasterizedPages,limits:'Development Electron with ASAR worker entry. Actual final portable runtime and fuses still require their separate acceptance test.'},null,2));
  console.log(output);app.exit(0);
}).catch(error=>{console.error(error);app.exit(1);});
