'use strict';
const {parentPort,workerData,isMainThread}=require('node:worker_threads');
const {createRequire}=require('node:module');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {deflateSync}=require('node:zlib');
const {MAX_PDF_BYTES,MAX_PDF_MB,MAX_PDF_PAGES}=require('../src/pdf-limits.mjs');
const {prepareScanImage}=require('../src/pdf-scan-preparation.mjs');
const {notationOnlyImage}=require('./pdf-tab-suppression.cjs');
// Eight A4 pages at the chosen resolution require about 70 million pixels.
const MAX_BYTES=20*1024*1024,MAX_PIXELS=16_000_000,MAX_TOTAL_PIXELS=72_000_000,DPI=300;
const fail=(message,code)=>{throw Object.assign(new Error(message),{code});};
function rasterDimensions(width,height){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)fail('Deze PDF-pagina heeft geen bruikbaar formaat.','PDF_RASTER_DIMENSIONS');
  const pixelWidth=Math.ceil(width*DPI/72),pixelHeight=Math.ceil(height*DPI/72);
  if(pixelWidth>8192||pixelHeight>8192||pixelWidth*pixelHeight>MAX_PIXELS)fail('Deze PDF-pagina is te groot voor herstel op 300 DPI.','PDF_RASTER_PIXELS');
  return {width:pixelWidth,height:pixelHeight,scale:DPI/72};
}
function parsePgm(bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length<8||bytes.length>MAX_PIXELS+4096)fail('De grijze PDF-pagina is te groot of onvolledig.','PDF_RASTER_IMAGE');
  let index=0;const whitespace=value=>[9,10,11,12,13,32].includes(value);
  const token=()=>{while(index<bytes.length){if(whitespace(bytes[index]))index++;else if(bytes[index]===35){while(index<bytes.length&&bytes[index]!==10)index++;}else break;if(index>4096)fail('De grijze PDF-pagina heeft een ongeldige kop.','PDF_RASTER_IMAGE');}const begin=index;while(index<bytes.length&&!whitespace(bytes[index])&&bytes[index]!==35)index++;if(index>4096)fail('De grijze PDF-pagina heeft een ongeldige kop.','PDF_RASTER_IMAGE');return Buffer.from(bytes.subarray(begin,index)).toString('ascii');};
  if(token()!=='P5')fail('De PDF-renderer leverde geen verliesvrije grijze pagina.','PDF_RASTER_IMAGE');
  const widthToken=token(),heightToken=token(),maximum=token();
  if(!/^\d+$/.test(widthToken)||!/^\d+$/.test(heightToken)||maximum!=='255')fail('De grijze PDF-pagina heeft een ongeldige pixelindeling.','PDF_RASTER_IMAGE');
  const width=Number(widthToken),height=Number(heightToken);
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>8192||height>8192||width*height>MAX_PIXELS||!whitespace(bytes[index]))fail('De grijze PDF-pagina vraagt te veel pixels.','PDF_RASTER_PIXELS');
  if(bytes[index++]===13&&bytes[index]===10)index++;
  if(bytes.length-index!==width*height)fail('De grijze PDF-pagina is niet volledig.','PDF_RASTER_IMAGE');
  return {width,height,gray:bytes.subarray(index)};
}
function grayscaleImagePdf(gray,width,height,pageWidth,pageHeight){
  if(!(gray instanceof Uint8Array)||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>MAX_PIXELS||gray.length!==width*height||!Number.isFinite(pageWidth)||!Number.isFinite(pageHeight)||pageWidth<=0||pageHeight<=0)fail('Ongeldige PDF-paginapixels.','PDF_RASTER_IMAGE');
  const compressed=deflateSync(gray,{level:6});if(compressed.length>MAX_BYTES)fail('De herstelde PDF-pagina wordt groter dan 20 MB.','PDF_RASTER_OUTPUT');
  const content=Buffer.from(`q\n${pageWidth} 0 0 ${pageHeight} 0 0 cm\n/Im0 Do\nQ\n`,'ascii');
  const objects=[Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'),Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`),Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${compressed.length} >>\nstream\n`),compressed,Buffer.from('\nendstream')]),Buffer.concat([Buffer.from(`<< /Length ${content.length} >>\nstream\n`),content,Buffer.from('endstream')])];
  const chunks=[Buffer.from('%PDF-1.7\n%\xE2\xE3\xCF\xD3\n','binary')],offsets=[0];let length=chunks[0].length;
  for(const [index,object]of objects.entries()){offsets.push(length);const chunk=Buffer.concat([Buffer.from(`${index+1} 0 obj\n`),object,Buffer.from('\nendobj\n')]);chunks.push(chunk);length+=chunk.length;}
  const start=length;chunks.push(Buffer.from(`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.slice(1).map(value=>String(value).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`));return new Uint8Array(Buffer.concat(chunks));
}
function renderReplacements(rasters,geometries,{notationOnly,tabTargets,scanPreparation}){
  const replacements=new Map(),tabPages=[],preprocessedPages=[];
  let total=0,compressedTotal=0;
  for(const row of rasters){
    const image=parsePgm(row.bytes),geometry=geometries.get(row.page);
    total+=image.width*image.height;
    if(total>MAX_TOTAL_PIXELS)fail('Er zijn te veel paginapixels voor één PDF-herstel.','PDF_RASTER_PIXELS');
    const target=scanPreparation?.pages.includes(row.page);
    const cleaned=tabTargets.includes(row.page)?notationOnlyImage(image):null;
    const systems=cleaned?.suppressed.length??0;
    if(systems)tabPages.push({page:row.page,systems});
    if(target)preprocessedPages.push(row.page);
    if(notationOnly&&!systems&&!target)continue;
    const masked=systems?{...image,gray:cleaned.gray}:image;
    const prepared=target?prepareScanImage(masked,scanPreparation.mode):masked;
    const pdf=grayscaleImagePdf(prepared.gray,image.width,image.height,geometry.width,geometry.height);
    compressedTotal+=pdf.length;
    if(compressedTotal>MAX_BYTES)fail('De herstelde pagina’s worden groter dan 20 MB.','PDF_RASTER_OUTPUT');
    replacements.set(row.page,pdf);
  }
  return {replacements,tabPages,preprocessedPages};
}
async function rasterize({bytes,pages,runtimeHome,notationOnly,tabTargets,scanPreparation}){
  if(!(bytes instanceof Uint8Array)||bytes.length>MAX_PDF_BYTES)fail('De PDF is te groot voor herstel.','PDF_RASTER_INPUT');
  const load=runtimeHome?createRequire(path.join(runtimeHome,'package.json')):require,modulePath=load.resolve('pdfjs-dist/legacy/build/pdf.mjs'),resource=path.resolve(path.dirname(modulePath),'../..'),dir=name=>path.join(resource,name).replaceAll('\\','/')+'/';
  const {getDocument}=await import(pathToFileURL(modulePath).href);
  const task=getDocument({data:bytes.slice(),isEvalSupported:false,stopAtErrors:true,disableFontFace:true,useSystemFonts:false,useWorkerFetch:false,enableXfa:false,cMapUrl:dir('cmaps'),cMapPacked:true,standardFontDataUrl:dir('standard_fonts'),wasmUrl:dir('wasm'),verbosity:0});
  try{
    const document=await task.promise;
    if(!Number.isInteger(document.numPages)||document.numPages<1||document.numPages>MAX_PDF_PAGES||pages.some(page=>page>document.numPages))fail('Een te herstellen pagina ontbreekt in deze PDF.','PDF_RASTER_PAGES');
    if(typeof document.extractPages!=='function')fail('De gebundelde PDF-lezer ondersteunt dit herstel niet.','PDF_RASTER_RUNTIME');
    const geometries=new Map();let budget=0;
    for(const number of pages){const page=await document.getPage(number),natural=page.getViewport({scale:1}),bounds=rasterDimensions(natural.width,natural.height);budget+=bounds.width*bounds.height;if(budget>MAX_TOTAL_PIXELS)fail('Er zijn te veel paginapixels voor één PDF-herstel.','PDF_RASTER_PIXELS');geometries.set(number,{width:natural.width,height:natural.height});}
    const sourcePages=Array.from({length:document.numPages},(_,index)=>index+1);parentPort.postMessage({plan:{sourcePages,rasterizedPages:[...pages]}});
    const rasters=await new Promise((resolve,reject)=>parentPort.once('message',message=>Array.isArray(message?.rasters)?resolve(message.rasters):reject(new Error('De PDF-renderer leverde geen paginapixels.'))));
    if(rasters.length!==pages.length||rasters.some((row,index)=>row.page!==pages[index]))fail('De herstelde pagina’s komen niet overeen met de bronkeuze.','PDF_RASTER_PAGES');
    const {replacements,tabPages,preprocessedPages}=renderReplacements(rasters,geometries,{notationOnly,tabTargets,scanPreparation});
    const rasterizedPages=[...replacements.keys()];
    const metadata={sourcePages,rasterizedPages,...(notationOnly?{tabPages}:{}),...(scanPreparation?{preprocessedPages}:{})};
    if(!rasterizedPages.length)return {bytes:null,...metadata};
    const pageInfos=[];let start=0;for(const number of rasterizedPages){if(number-1>start)pageInfos.push({document:null,includePages:[[start,number-2]]});pageInfos.push({document:replacements.get(number),includePages:[0]});start=number;}
    if(start<document.numPages)pageInfos.push({document:null,includePages:[[start,document.numPages-1]]});
    const output=await document.extractPages(pageInfos);if(!(output instanceof Uint8Array)||output.length<5||output.length>MAX_PDF_BYTES)fail(`De herstelde volledige PDF wordt groter dan ${MAX_PDF_MB} MB of kon niet worden gemaakt.`,'PDF_RASTER_OUTPUT');
    return {bytes:output,...metadata};
  }finally{await task.destroy().catch(()=>{});}
}
if(!isMainThread&&parentPort)rasterize(workerData).then(result=>parentPort.postMessage({result},result.bytes?[result.bytes.buffer]:[])).catch(error=>parentPort.postMessage({error:{message:error?.message||'De PDF-pagina kon niet worden hersteld.',code:error?.code||'PDF_RASTER_FAILED'}}));
module.exports={rasterDimensions,parsePgm,grayscaleImagePdf};
