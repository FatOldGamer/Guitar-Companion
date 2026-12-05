'use strict';
const {Worker}=require('node:worker_threads');
const {spawn}=require('node:child_process');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {MAX_PDF_BYTES,MAX_PDF_MB,MAX_PDF_PAGES}=require('../src/pdf-limits.mjs');
const {SCAN_PREPARATION_MODES}=require('../src/pdf-scan-preparation.mjs');
const MAX_PGM_BYTES=16_000_000+4096;
const MAX_RASTER_PAGES=8;
const abortError=()=>Object.assign(new Error('Het herstellen van de PDF is geannuleerd.'),{name:'AbortError',code:'ABORT_ERR'});
const error=(message,code)=>Object.assign(new Error(message),{code});
const sourcePagesValid=pages=>Array.isArray(pages)&&pages.length>0&&pages.length<=MAX_PDF_PAGES&&pages.every((page,index)=>page===index+1);
const pdfValid=output=>output instanceof Uint8Array&&output.length>=5&&output.length<=MAX_PDF_BYTES&&Buffer.from(output.subarray(0,5)).toString()==='%PDF-';
const samePages=(left,right)=>JSON.stringify(left)===JSON.stringify(right);
const unionPages=(left,right)=>[...new Set([...left,...right])].sort((a,b)=>a-b);
function rasterPages(pages=[],required=true){
  if(!Array.isArray(pages)||(required&&!pages.length)||pages.length>MAX_RASTER_PAGES||
    pages.some(page=>!Number.isInteger(page)||page<1||page>MAX_PDF_PAGES)||new Set(pages).size!==pages.length){
    throw error('Kies één tot acht verschillende bestaande bronpagina’s voor PDF-voorbewerking.','PDF_RASTER_PAGES');
  }
  return [...pages].sort((a,b)=>a-b);
}
function rasterPlan(pages,notationOnly,scanPreparation){
  const normalPages=rasterPages(pages,!scanPreparation);
  const tabTargets=notationOnly?normalPages:[];
  if(scanPreparation===undefined)return {requested:normalPages,notationOnly,tabTargets};
  if(!SCAN_PREPARATION_MODES.includes(scanPreparation?.mode))throw error('Kies een geldige PDF-voorbewerking.','PDF_RASTER_PROFILE');
  const prepared={mode:scanPreparation.mode,pages:rasterPages(scanPreparation.pages)};
  const requested=rasterPages(unionPages(tabTargets,prepared.pages));
  return {requested,notationOnly,tabTargets,scanPreparation:prepared};
}
function validResult(result,expected,{requested,notationOnly,tabTargets,scanPreparation}){
  if(!result||!samePages(result.sourcePages,expected))return false;
  if(scanPreparation&&!samePages(result.preprocessedPages,scanPreparation.pages))return false;
  if(!notationOnly)return pdfValid(result.bytes)&&samePages(result.rasterizedPages,requested);
  const rows=result.tabPages;
  if(!Array.isArray(rows)||rows.length>tabTargets.length)return false;
  if(!rows.every((row,index)=>row&&tabTargets.includes(row.page)&&Number.isInteger(row.systems)&&row.systems>0&&(!index||row.page>rows[index-1].page)))return false;
  const rendered=unionPages(rows.map(row=>row.page),scanPreparation?.pages??[]);
  if(!samePages(result.rasterizedPages,rendered))return false;
  return rendered.length?pdfValid(result.bytes):result.bytes===null;
}
async function removeJob(folder){
  if(!folder)return;
  const target=path.resolve(folder),prefix=path.join(path.resolve(os.tmpdir()),'gc-pdf-raster-');
  if(!target.startsWith(prefix))throw Error('Ongeldige tijdelijke PDF-herstellocatie.');
  await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:100});
}
async function stopChild(child){
  if(!child||child.exitCode!==null||child.signalCode!==null)return;
  const closed=new Promise(resolve=>child.once('close',resolve));
  child.kill();
  // pdftoppm has no helpers. Its own process handle is terminated separately;
  // ending the merge worker cannot stop this native renderer process.
  let timer;
  try{await Promise.race([closed,new Promise(resolve=>{timer=setTimeout(resolve,2000);})]);}finally{clearTimeout(timer);}
  if(child.exitCode===null&&child.signalCode===null)throw error('Het PDF-herstelproces kon niet worden afgesloten.','PDF_RASTER_CLEANUP');
}
function createPdfRasterizer({workerPath=path.join(__dirname,'pdf-raster-worker.cjs'),timeoutMs=60000,spawnProcess=spawn}={}){
  let active=false;
  if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>120000)throw Error('Ongeldige PDF-hersteltijd.');
  return async function rasterizePdf({bytes,pages,runtimeHome,popplerHome,signal,notationOnly=false,scanPreparation,onPage}={}){
    if(!pdfValid(bytes))throw error(`Kies een geldige PDF van maximaal ${MAX_PDF_MB} MB.`,'PDF_RASTER_INPUT');
    const plan=rasterPlan(pages,notationOnly,scanPreparation),{requested}=plan;
    if(signal?.aborted)throw abortError();
    if(active)throw error('Er wordt al een PDF-pagina hersteld. Wacht tot die bewerking klaar is.','PDF_RASTER_BUSY');
    const root=path.resolve(popplerHome||path.join(__dirname,'../.local/poppler')),executable=path.join(root,'Library','bin','pdftoppm.exe');
    const copy=new Uint8Array(bytes);
    let worker,child,folder;
    active=true;
    try{
      await fs.access(executable);
      folder=await fs.mkdtemp(path.join(os.tmpdir(),'gc-pdf-raster-'));
      const input=path.join(folder,'original.pdf');await fs.writeFile(input,copy,{signal});
      if(signal?.aborted)throw abortError();
      return await new Promise((resolve,reject)=>{
        let settled=false,timer,planned=false,expectedSourcePages;
        const finish=(failure,result)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);failure?reject(failure):resolve(result);};
        const abort=()=>finish(abortError());
        const renderPage=async number=>{
          if(settled||signal?.aborted)throw abortError();
          const prefix=path.join(folder,'page-'+number),output=prefix+'.pgm';
          const args=['-f',String(number),'-l',String(number),'-r','300','-gray','-cropbox','-singlefile',input,prefix];
          await new Promise((done,failed)=>{
            const processChild=spawnProcess(executable,args,{cwd:path.dirname(executable),windowsHide:true,stdio:['ignore','ignore','pipe'],env:{...process.env,PATH:path.dirname(executable)}});child=processChild;
            processChild.stderr?.resume();
            processChild.once('error',()=>failed(error('De gebundelde PDF-renderer kon niet starten.','PDF_RASTER_RUNTIME')));
            processChild.once('close',code=>{if(child===processChild)child=null;code===0?done():failed(error('De oorspronkelijke PDF-pagina kon niet worden gelezen.','PDF_RASTER_RENDER'));});
          });
          if(settled||signal?.aborted)throw abortError();
          const stat=await fs.stat(output);if(stat.size<8||stat.size>MAX_PGM_BYTES)throw error('De PDF-pagina vraagt te veel pixels voor veilig herstel.','PDF_RASTER_PIXELS');
          return {page:number,bytes:new Uint8Array(await fs.readFile(output,{signal}))};
        };
        try{
          worker=new Worker(workerPath,{workerData:{bytes:copy,pages:requested,runtimeHome,notationOnly,tabTargets:plan.tabTargets,scanPreparation:plan.scanPreparation},transferList:[copy.buffer],resourceLimits:{maxOldGenerationSizeMb:256,maxYoungGenerationSizeMb:32,stackSizeMb:4}});
          signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted){abort();return;}
          timer=setTimeout(()=>finish(error('Het herstellen van deze PDF-pagina duurde te lang. De oorspronkelijke PDF is behouden.','PDF_RASTER_TIMEOUT')),timeoutMs);
          worker.once('error',failure=>finish(error(failure?.code==='ERR_WORKER_OUT_OF_MEMORY'?'Deze PDF-pagina vraagt te veel geheugen.':'De PDF-pagina kon niet veilig worden hersteld.',failure?.code??'PDF_RASTER_WORKER')));
          worker.once('exit',code=>{if(!settled)finish(error(`De PDF-hersteller is gestopt (${code}).`,'PDF_RASTER_EXIT'));});
          worker.on('message',message=>{
            if(settled)return;
            if(message?.error){finish(error(String(message.error.message||'De PDF-pagina kon niet worden hersteld.').slice(0,400),message.error.code||'PDF_RASTER_FAILED'));return;}
            if(message?.plan){
              const incoming=message.plan;
              if(planned||!sourcePagesValid(incoming.sourcePages)||!samePages(incoming.rasterizedPages,requested)||requested.at(-1)>incoming.sourcePages.length){finish(error('De bronpaginagegevens voor PDF-herstel kloppen niet.','PDF_RASTER_PLAN'));return;}
              planned=true;expectedSourcePages=[...incoming.sourcePages];
              void(async()=>{const rasters=[];for(const page of requested){onPage?.(page,rasters.length+1,requested.length);rasters.push(await renderPage(page));}if(!settled)worker.postMessage({rasters},rasters.map(row=>row.bytes.buffer));})().catch(failure=>finish(failure));return;
            }
            const result=message?.result;
            if(!planned||!validResult(result,expectedSourcePages,plan)){finish(error('De herstelde PDF mist betrouwbare bronpaginagegevens.','PDF_RASTER_RESULT'));return;}
            finish(null,result);
          });
        }catch(failure){finish(failure);}
      });
    }catch(failure){
      if(signal?.aborted)throw abortError();
      if(failure?.code==='ENOENT')throw error('De meegeleverde PDF-herstelruntime ontbreekt. De oorspronkelijke PDF is behouden.','PDF_RASTER_RUNTIME');
      throw failure;
    }finally{
      try{await Promise.all([worker?.terminate().catch(()=>{}),stopChild(child)]);}finally{try{await removeJob(folder);}finally{active=false;}}
    }
  };
}
const rasterizePdf=createPdfRasterizer();

async function prepareRecognitionPdf({source,target,bytes,selection,pageCount,runtimeHome,popplerHome,signal,notationOnly=false,scanPreparation,onPrepare,onPage}){
  const count=selection.length||pageCount||0;
  const tabAllowed=notationOnly&&count>0&&count<=MAX_RASTER_PAGES;
  const tabTargets=tabAllowed?(selection.length?selection:Array.from({length:count},(_,index)=>index+1)):[];
  const tabLimit=notationOnly&&!tabAllowed?'TAB kan op maximaal acht gekozen pagina’s tegelijk apart worden gehouden. De volledige selectie is gelezen.':'';
  const original={input:source,tabPages:[],preprocessedPages:[],notice:tabLimit};
  if(!tabAllowed&&!scanPreparation)return original;
  onPrepare?.();
  try{
    const raster=await rasterizePdf({bytes,pages:tabTargets,notationOnly:tabAllowed,scanPreparation,runtimeHome,popplerHome,signal,onPage});
    const tabPages=raster.tabPages??[],preprocessedPages=raster.preprocessedPages??[];
    const noTab=tabAllowed&&!tabPages.length?'Er is geen TAB onder een notenbalk met voldoende zekerheid gevonden. De volledige bron is gelezen.':'';
    const notice=tabLimit||noTab;
    if(!raster.bytes)return {...original,notice};
    await fs.writeFile(target,raster.bytes,{signal});
    return {input:target,tabPages,preprocessedPages,notice};
  }catch{
    signal?.throwIfAborted();
    const failure=scanPreparation?'De gekozen PDF-voorbewerking kon niet worden toegepast. De oorspronkelijke pagina’s zijn gelezen.':'TAB kon niet apart worden gehouden. De volledige bron is gelezen.';
    return {...original,notice:failure};
  }
}

async function prepareNotationPdf(options){
  const {input,tabPages,notice}=await prepareRecognitionPdf({...options,notationOnly:true});
  return {input,tabPages,notice};
}

module.exports={rasterizePdf,createPdfRasterizer,prepareRecognitionPdf,prepareNotationPdf};
