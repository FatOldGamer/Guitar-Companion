'use strict';
const path=require('node:path');
const {createRequire}=require('node:module');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const {MAX_PDF_BYTES,MAX_PDF_MB,MAX_PDF_PAGES,PDF_PREVIEW_PROBE_PAGES}=require('../src/pdf-limits.mjs');
const {inspectScorePage,createScoreRasterizer}=require('./pdf-score-layout.cjs');
const clean=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,240):'';
function pdfModules(runtimeHome){
 const load=runtimeHome?createRequire(path.join(runtimeHome,'package.json')):require;
 const modulePath=load.resolve('pdfjs-dist/legacy/build/pdf.mjs');
 return {load,modulePath};
}
async function localPdf(bytes,{runtimeHome,signal}={}){
 const {modulePath}=pdfModules(runtimeHome), resource=path.resolve(path.dirname(modulePath),'../..');
 const factoryDir=name=>path.join(resource,name).replaceAll('\\','/')+'/';
 const {getDocument}=await import(pathToFileURL(modulePath).href);
 signal.throwIfAborted();
 const task=getDocument({data:bytes,isEvalSupported:false,stopAtErrors:true,disableFontFace:true,useSystemFonts:false,useWorkerFetch:false,
  cMapUrl:factoryDir('cmaps'),cMapPacked:true,standardFontDataUrl:factoryDir('standard_fonts'),wasmUrl:factoryDir('wasm'),verbosity:0});
 const abort=()=>{void task.destroy().catch(()=>{});};signal.addEventListener('abort',abort,{once:true});
 try{return await task.promise;}
 catch(error){await task.destroy().catch(()=>{});throw error;}
 finally{signal.removeEventListener('abort',abort);}
}
async function readLayout(document,{runtimeHome,signal}={}){
 const {load,modulePath}=pdfModules(runtimeHome);
 const {OPS}=await import(pathToFileURL(modulePath).href);
 const rasterize=createScoreRasterizer(load('@napi-rs/canvas').createCanvas);
 const pages=[];
 for(let number=1;number<=Math.min(document.numPages,PDF_PREVIEW_PROBE_PAGES);number++){
  signal.throwIfAborted();
  try{
   const page=await document.getPage(number);
   const {kind,notation,staffCount,tablatureCount,musicFont,chordSymbols,confirmedTab}=await inspectScorePage(page,OPS,{signal,rasterize});
   pages.push({page:number,kind,notation,staffCount,tablatureCount,musicFont,chordSymbols,confirmedTab});
   page.cleanup();
  }catch{signal.throwIfAborted();}
 }
 return pages;
}
function createPdfInspector({loadDocument=localPdf,inspectLayout=readLayout}={}){
 const cache=new Map();
 return async function inspectPdf({name,bytes,runtimeHome,signal,layout=false}={}){
  if(!(bytes instanceof Uint8Array)||bytes.length<5||bytes.length>MAX_PDF_BYTES||Buffer.from(bytes.subarray(0,5)).toString()!=='%PDF-')throw Error(`Kies een geldige PDF van maximaal ${MAX_PDF_MB} MB.`);
  signal?.throwIfAborted();
  const snapshot=new Uint8Array(bytes),sourceSha256=createHash('sha256').update(snapshot).digest('hex');
  const cached=cache.get(sourceSha256);
  if(cached&&(!layout||cached.layout))return structuredClone({...cached,name:clean(name)||'Bron.pdf'});
  const bounded=AbortSignal.any([AbortSignal.timeout(layout?25_000:15_000),...(signal?[signal]:[])]);
  let document;
  const abort=()=>{void document?.destroy().catch(()=>{});};
  bounded.addEventListener('abort',abort,{once:true});
  try{
   document=await loadDocument(snapshot,{runtimeHome,signal:bounded});bounded.throwIfAborted();
   if(!Number.isInteger(document.numPages)||document.numPages<1||document.numPages>MAX_PDF_PAGES)throw Error(`Kies een PDF met één tot ${MAX_PDF_PAGES} pagina’s. Splits een groter boek eerst in delen.`);
   const [metadata,page]=await Promise.all([document.getMetadata().catch(()=>null),document.getPage(1)]);
   bounded.throwIfAborted();
   const viewport=page.getViewport({scale:1});
   if(!Number.isFinite(viewport.width)||!Number.isFinite(viewport.height)||viewport.width<=0||viewport.height<=0)throw Error('De eerste PDF-pagina heeft geen bruikbaar paginaformaat.');
   const result={sourceSha256,pageCount:document.numPages,title:clean(metadata?.info?.Title),author:clean(metadata?.info?.Author),
    firstPage:{width:viewport.width,height:viewport.height,rotation:Number.isFinite(page.rotate)?page.rotate:0}};
   if(layout) result.layout=await inspectLayout(document,{runtimeHome,signal:bounded});
   bounded.throwIfAborted();
   cache.set(sourceSha256,result);while(cache.size>8)cache.delete(cache.keys().next().value);
   return structuredClone({...result,name:clean(name)||'Bron.pdf'});
  }catch(error){
   if(signal?.aborted)throw signal.reason;
   if(bounded.aborted)throw Error('Het lezen van de PDF duurde te lang. Kies een kleiner bestand of een deel van het boek.');
   throw Error(clean(error?.message)||'Deze PDF kan niet worden gelezen. Kies een onbeschadigd PDF-bestand.');
  }finally{bounded.removeEventListener('abort',abort);try{await document?.destroy();}catch{}}
 };
}
module.exports={createPdfInspector};

