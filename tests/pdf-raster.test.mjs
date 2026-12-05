import test,{before} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {mkdtemp,writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
const require=createRequire(import.meta.url);
const {rasterizePdf,createPdfRasterizer}=require('../desktop/pdf-raster.cjs');
const {rasterDimensions,parsePgm,grayscaleImagePdf}=require('../desktop/pdf-raster-worker.cjs');
const {notationOnlyImage}=require('../desktop/pdf-tab-suppression.cjs');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
let fixture;
async function fixtureRuntime(){
  if(!fixture)fixture=(async()=>{
    const home=await mkdtemp(path.join(os.tmpdir(),'gc-raster-fixture-')),bin=path.join(home,'Library/bin'),producer=path.join(home,'producer.cjs');
    await (await import('node:fs/promises')).mkdir(bin,{recursive:true});await writeFile(path.join(bin,'pdftoppm.exe'),'test double, never executed');
    await writeFile(producer,"const fs=require('node:fs');const args=process.argv.slice(2),prefix=args.at(-1),pixels=Buffer.alloc(1250*625,255);pixels.fill(0,1000,2000);fs.writeFileSync(prefix+'.pgm',Buffer.concat([Buffer.from('P5\\n1250 625\\n255\\n'),pixels]));");
    const calls=[],render=createPdfRasterizer({spawnProcess:(exe,args,options)=>{calls.push({exe,args,options});return spawn(process.execPath,[producer,...args],options);}});
    return {home,calls,render};
  })();
  return fixture;
}
async function fixtureRasterize(input){const value=await fixtureRuntime();return value.render({...input,popplerHome:value.home});}

function textPdf(){
  const streams=Array.from({length:3},(_,index)=>`BT /F1 16 Tf 15 60 Td (ORIGINAL-PAGE-${index+1}) Tj ET\n`);
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R 5 0 R 7 0 R] /Count 3 >>'];
  for(let i=0;i<3;i++)objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 150] /Resources << /Font << /F1 9 0 R >> >> /Contents ${4+i*2} 0 R >>`,`<< /Length ${Buffer.byteLength(streams[i])} >>\nstream\n${streams[i]}endstream`);
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  let text='%PDF-1.7\n',offsets=[0];for(const [index,object]of objects.entries()){offsets.push(Buffer.byteLength(text));text+=`${index+1} 0 obj\n${object}\nendobj\n`;}
  const start=Buffer.byteLength(text);text+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.slice(1).map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return {bytes:new Uint8Array(Buffer.from(text)),streams};
}
async function loadPdf(bytes){
  const {getDocument,OPS}=await import(pathToFileURL(require.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href);
  const task=getDocument({data:bytes.slice(),isEvalSupported:false,useSystemFonts:false,disableFontFace:true,verbosity:0});
  return {document:await task.promise,task,OPS};
}

before(async()=>{
  // Source inspection in pdf-info/pdf-chords loads PDF.js on the main thread
  // before raster repair starts a worker. Match that real application order:
  // first loading the N-API canvas dependency in a short-lived worker produced
  // intermittent test-process stops; the exact native cause remains unproven.
  const {bytes}=textPdf(),{document,task}=await loadPdf(bytes);
  try{
    assert.equal(document.numPages,3);
    const page=await document.getPage(1),content=await page.getTextContent();
    assert.equal(content.items.map(item=>item.str).join(''),'ORIGINAL-PAGE-1');
  }finally{await task.destroy();}
});

test('raster bounds retain exact300DPI and reject oversized/native allocation dimensions',()=>{
  assert.deepEqual(rasterDimensions(300,150),{width:1250,height:625,scale:300/72});
  assert.ok(rasterDimensions(595.28,841.89).width*rasterDimensions(595.28,841.89).height<16_000_000);
  for(const [width,height]of [[0,1],[-1,1],[Infinity,1],[NaN,1],[2000,2000],[20000,2]])assert.throws(()=>rasterDimensions(width,height));
  assert.throws(()=>grayscaleImagePdf(new Uint8Array(3),2,2,100,100));
});

test('P5 parsing keeps exact gray bytes including leading whitespace pixels and rejects malformed output',()=>{
  const bytes=Buffer.concat([Buffer.from('P5\n# exact bytes\n2 2\n255\n'),Buffer.from([10,13,32,255])]);
  assert.deepEqual([...parsePgm(bytes).gray],[10,13,32,255]);
  const crlf=Buffer.concat([Buffer.from('P5\r\n2 2\r\n255\r\n'),Buffer.from([0,1,2,3])]);assert.deepEqual([...parsePgm(crlf).gray],[0,1,2,3]);
  for(const text of ['P6\n2 2\n255\n1234','P5\n2 2\n1024\n1234','P5\n2 2\n255\n123','P5\n2 2\n255\n12345','P5\n5000 5000\n255\n1234'])assert.throws(()=>parsePgm(Buffer.from(text)));
});

test('only explicitly labelled TAB paired with notation is masked, without mutating its source pixels',()=>{
  const width=1250,height=1300,gray=new Uint8Array(width*height).fill(255);
  const ink=(left,right,top,bottom)=>{
    for(let y=top;y<bottom;y++)gray.fill(0,y*width+left,y*width+right);
  };
  for(let line=0;line<5;line++)ink(40,1001,40+25*line,41+25*line);
  for(let line=0;line<6;line++)ink(40,1001,280+25*line,281+25*line);
  assert.equal(notationOnlyImage({width,height,gray}).gray,gray,'an unlabelled second staff remains');
  ink(49,73,284,289);
  ink(59,63,292,319);
  ink(52,54,330,359);
  ink(68,70,330,359);
  ink(52,70,350,354);
  ink(50,67,367,370);
  ink(50,53,371,389);
  const original=hash(gray),masked=notationOnlyImage({width,height,gray});
  assert.equal(masked.suppressed.length,1);
  assert.equal(hash(gray),original);
  assert.equal(masked.gray[40*width+400],0);
  assert.equal(masked.gray[280*width+400],255);
  const tabByItself=gray.slice();
  tabByItself.fill(255,0,200*width);
  assert.equal(notationOnlyImage({width,height,gray:tabByItself}).gray,tabByItself);
});

test('TAB mode returns original page numbering without rewriting a PDF when no TAB can be confirmed',async()=>{
  const {bytes}=textPdf(),before=hash(bytes);
  const result=await fixtureRasterize({bytes,pages:[2],notationOnly:true});
  assert.deepEqual(result,{bytes:null,sourcePages:[1,2,3],rasterizedPages:[],tabPages:[]});
  assert.equal(hash(bytes),before);
});

test('hybrid worker copies all untouched page streams and rasterizes only the requested page',async()=>{
  const {bytes,streams}=textPdf(),before=hash(bytes);
  const result=await fixtureRasterize({bytes,pages:[2],runtimeHome:path.resolve('.')});
  assert.equal(hash(bytes),before);assert.deepEqual(result.sourcePages,[1,2,3]);assert.deepEqual(result.rasterizedPages,[2]);assert.ok(result.bytes.length<20*1024*1024);
  const output=Buffer.from(result.bytes);
  assert.ok(output.includes(Buffer.from(streams[0])));assert.ok(output.includes(Buffer.from(streams[2])));assert.ok(!output.includes(Buffer.from(streams[1])));
  const {document,task,OPS}=await loadPdf(result.bytes);
  try{
    assert.equal(document.numPages,3);
    for(const number of [1,3])assert.equal((await(await document.getPage(number)).getTextContent()).items.map(item=>item.str).join(''),`ORIGINAL-PAGE-${number}`);
    const page=await document.getPage(2);assert.equal((await page.getTextContent()).items.length,0);assert.deepEqual(page.view,[0,0,300,150]);
    const ops=await page.getOperatorList(),index=ops.fnArray.indexOf(OPS.paintImageXObject);assert.ok(index>=0);assert.deepEqual(ops.argsArray[index].slice(1),[1250,625]);
  }finally{await task.destroy();}
  const {calls,home}=await fixtureRuntime(),call=calls.at(-1);assert.equal(call.exe,path.join(home,'Library/bin/pdftoppm.exe'));assert.deepEqual(call.args.slice(0,9),['-f','2','-l','2','-r','300','-gray','-cropbox','-singlefile']);assert.equal(call.options.env.PATH,path.join(home,'Library/bin'));assert.equal(call.options.windowsHide,true);
});

test('first and last requested pages preserve middle page and sorted original-page metadata',async()=>{
  const {bytes,streams}=textPdf(),result=await fixtureRasterize({bytes,pages:[3,1]});
  assert.deepEqual(result.sourcePages,[1,2,3]);assert.deepEqual(result.rasterizedPages,[1,3]);assert.ok(Buffer.from(result.bytes).includes(Buffer.from(streams[1])));
  const {document,task}=await loadPdf(result.bytes);try{assert.equal(document.numPages,3);assert.equal((await(await document.getPage(2)).getTextContent()).items[0].str,'ORIGINAL-PAGE-2');}finally{await task.destroy();}
});

test('scan preparation replaces only its selected physical pages and leaves unconfirmed TAB intact',async()=>{
  const {bytes,streams}=textPdf(),before=hash(bytes),progress=[];
  const result=await fixtureRasterize({bytes,pages:[1,3],notationOnly:true,
    scanPreparation:{mode:'paper',pages:[3]},onPage:(...step)=>progress.push(step)});
  assert.deepEqual(progress,[[1,1,2],[3,2,2]],'a page selected for both operations renders once');
  assert.deepEqual(result.sourcePages,[1,2,3]);
  assert.deepEqual(result.rasterizedPages,[3]);
  assert.deepEqual(result.preprocessedPages,[3]);
  assert.deepEqual(result.tabPages,[]);
  assert.equal(hash(bytes),before);
  const output=Buffer.from(result.bytes);
  assert.ok(output.includes(Buffer.from(streams[0])));
  assert.ok(output.includes(Buffer.from(streams[1])));
  assert.ok(!output.includes(Buffer.from(streams[2])));
});

test('scan preparation has the same physical page limit and validates input and cancellation',async()=>{
  const {bytes}=textPdf();
  const result=await fixtureRasterize({bytes,scanPreparation:{mode:'grayscale',pages:[3,1]}});
  assert.deepEqual(result.preprocessedPages,[1,3]);
  assert.deepEqual(result.rasterizedPages,[1,3]);
  assert.equal('tabPages' in result,false);
  await assert.rejects(()=>fixtureRasterize({bytes,scanPreparation:{mode:'unknown',pages:[1]}}),{code:'PDF_RASTER_PROFILE'});
  await assert.rejects(()=>fixtureRasterize({bytes,scanPreparation:{mode:'paper',pages:[1,1]}}),{code:'PDF_RASTER_PAGES'});
  await assert.rejects(()=>fixtureRasterize({bytes,notationOnly:true,pages:[1,2,3,4,5,6,7,8],scanPreparation:{mode:'paper',pages:[9]}}),{code:'PDF_RASTER_PAGES'});
  const controller=new AbortController();
  await assert.rejects(()=>fixtureRasterize({bytes,scanPreparation:{mode:'paper',pages:[1]},signal:controller.signal,
    onPage:()=>controller.abort()}),{name:'AbortError'});
});

test('worker rejects missing pages and invalid inputs without transferring caller data',async()=>{
  const {bytes}=textPdf();
  for(const input of [new Uint8Array(8),new Uint8Array(20*1024*1024+1)])await assert.rejects(()=>rasterizePdf({bytes:input,pages:[1]}),{code:'PDF_RASTER_INPUT'});
  for(const pages of [[],[1,1],[0],[1.2],[501],Array.from({length:9},(_,i)=>i+1)])await assert.rejects(()=>rasterizePdf({bytes,pages}),{code:'PDF_RASTER_PAGES'});
  await assert.rejects(()=>fixtureRasterize({bytes,pages:[4]}),{code:'PDF_RASTER_PAGES'});
  await assert.rejects(()=>rasterizePdf({bytes,pages:[1],signal:AbortSignal.abort()}),{name:'AbortError'});
  await assert.rejects(()=>rasterizePdf({bytes,pages:[1],popplerHome:path.join(os.tmpdir(),'missing-poppler-'+Date.now())}),{code:'PDF_RASTER_RUNTIME'});
});

test('active worker abort and timeout terminate work and release the single-worker lock',async()=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'gc-raster-control-')),workerPath=path.join(dir,'wait.cjs'),marker=path.join(dir,'started.txt');
  await writeFile(workerPath,`require('node:fs').writeFileSync(${JSON.stringify(marker)},'started');setInterval(()=>{},1000);`);
  const {home}=await fixtureRuntime(),run=createPdfRasterizer({workerPath,timeoutMs:3000}),controller=new AbortController(),{bytes}=textPdf(),first=run({bytes,pages:[1],popplerHome:home,signal:controller.signal});
  await assert.rejects(()=>run({bytes,pages:[1],popplerHome:home}),{code:'PDF_RASTER_BUSY'});
  for(let attempt=0;attempt<100;attempt++){if(await readFile(marker).catch(()=>null))break;await new Promise(resolve=>setTimeout(resolve,10));}
  assert.equal(await readFile(marker,'utf8'),'started');controller.abort();await assert.rejects(()=>first,{name:'AbortError'});
  const again=new AbortController(),second=run({bytes,pages:[1],popplerHome:home,signal:again.signal});again.abort();await assert.rejects(()=>second,{name:'AbortError'});
  const timed=createPdfRasterizer({workerPath,timeoutMs:20});await assert.rejects(()=>timed({bytes,pages:[1],popplerHome:home}),{code:'PDF_RASTER_TIMEOUT'});
});

test('abort and timeout terminate the separately owned native child and remove its private work directory',async()=>{
  const {home}=await fixtureRuntime(),controller=new AbortController(),{bytes}=textPdf();let native,work;
  const run=createPdfRasterizer({spawnProcess:(exe,args,options)=>{work=path.dirname(args.at(-1));native=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],options);return native;}});
  const result=run({bytes,pages:[1],popplerHome:home,signal:controller.signal});
  for(let attempt=0;attempt<200&&!native;attempt++)await new Promise(resolve=>setTimeout(resolve,10));assert.ok(native?.pid);controller.abort();await assert.rejects(()=>result,{name:'AbortError'});
  assert.ok(native.exitCode!==null||native.signalCode!==null);await assert.rejects(()=>readFile(path.join(work,'original.pdf')),{code:'ENOENT'});
  let timedChild,timedWork;
  const timed=createPdfRasterizer({timeoutMs:1000,spawnProcess:(exe,args,options)=>{timedWork=path.dirname(args.at(-1));timedChild=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],options);return timedChild;}});
  await assert.rejects(()=>timed({bytes,pages:[1],popplerHome:home}),{code:'PDF_RASTER_TIMEOUT'});assert.ok(timedChild?.pid);assert.ok(timedChild.exitCode!==null||timedChild.signalCode!==null);await assert.rejects(()=>readFile(path.join(timedWork,'original.pdf')),{code:'ENOENT'});
});

test('malformed worker output is rejected without being treated as a recovered PDF',async()=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'gc-raster-invalid-')),workerPath=path.join(dir,'bad.cjs');
  await writeFile(workerPath,"require('node:worker_threads').parentPort.postMessage({result:{bytes:new TextEncoder().encode('%PDF-invalid'),sourcePages:[2,1],rasterizedPages:[1]}});");
  const {home}=await fixtureRuntime();await assert.rejects(()=>createPdfRasterizer({workerPath})({bytes:textPdf().bytes,pages:[1],popplerHome:home}),{code:'PDF_RASTER_RESULT'});
});
