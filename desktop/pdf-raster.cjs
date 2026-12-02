'use strict';
const {Worker}=require('node:worker_threads');
const {spawn}=require('node:child_process');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {MAX_PDF_BYTES,MAX_PDF_MB,MAX_PDF_PAGES}=require('../src/pdf-limits.mjs');
const MAX_PGM_BYTES=16_000_000+4096;
const abortError=()=>Object.assign(new Error('Het herstellen van de PDF is geannuleerd.'),{name:'AbortError',code:'ABORT_ERR'});
const error=(message,code)=>Object.assign(new Error(message),{code});
const sourcePagesValid=pages=>Array.isArray(pages)&&pages.length>0&&pages.length<=MAX_PDF_PAGES&&pages.every((page,index)=>page===index+1);
const pdfValid=output=>output instanceof Uint8Array&&output.length>=5&&output.length<=MAX_PDF_BYTES&&Buffer.from(output.subarray(0,5)).toString()==='%PDF-';
const samePages=(left,right)=>JSON.stringify(left)===JSON.stringify(right);
function validResult(result,expected,requested,notationOnly){
  if(!result||!samePages(result.sourcePages,expected))return false;
  if(!notationOnly)return pdfValid(result.bytes)&&samePages(result.rasterizedPages,requested);
  const rows=result.tabPages;
  if(!Array.isArray(rows)||rows.length>requested.length)return false;
  if(!rows.every((row,index)=>row&&requested.includes(row.page)&&Number.isInteger(row.systems)&&row.systems>0&&(!index||row.page>rows[index-1].page)))return false;
  if(!samePages(result.rasterizedPages,rows.map(row=>row.page)))return false;
  return rows.length?pdfValid(result.bytes):result.bytes===null;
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
  return async function rasterizePdf({bytes,pages,runtimeHome,popplerHome,signal,notationOnly=false}={}){
    if(!pdfValid(bytes))throw error(`Kies een geldige PDF van maximaal ${MAX_PDF_MB} MB.`,'PDF_RASTER_INPUT');
    if(!Array.isArray(pages)||!pages.length||pages.length>8||pages.some(page=>!Number.isInteger(page)||page<1||page>MAX_PDF_PAGES)||new Set(pages).size!==pages.length)throw error('Kies één tot acht verschillende bestaande bronpagina’s voor PDF-herstel.','PDF_RASTER_PAGES');
    if(signal?.aborted)throw abortError();
    if(active)throw error('Er wordt al een PDF-pagina hersteld. Wacht tot die bewerking klaar is.','PDF_RASTER_BUSY');
    const root=path.resolve(popplerHome||path.join(__dirname,'../.local/poppler')),executable=path.join(root,'Library','bin','pdftoppm.exe');
    const requested=[...pages].sort((a,b)=>a-b),copy=new Uint8Array(bytes);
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
          worker=new Worker(workerPath,{workerData:{bytes:copy,pages:requested,runtimeHome,notationOnly},transferList:[copy.buffer],resourceLimits:{maxOldGenerationSizeMb:256,maxYoungGenerationSizeMb:32,stackSizeMb:4}});
          signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted){abort();return;}
          timer=setTimeout(()=>finish(error('Het herstellen van deze PDF-pagina duurde te lang. De oorspronkelijke PDF is behouden.','PDF_RASTER_TIMEOUT')),timeoutMs);
          worker.once('error',failure=>finish(error(failure?.code==='ERR_WORKER_OUT_OF_MEMORY'?'Deze PDF-pagina vraagt te veel geheugen.':'De PDF-pagina kon niet veilig worden hersteld.',failure?.code??'PDF_RASTER_WORKER')));
          worker.once('exit',code=>{if(!settled)finish(error(`De PDF-hersteller is gestopt (${code}).`,'PDF_RASTER_EXIT'));});
          worker.on('message',message=>{
            if(settled)return;
            if(message?.error){finish(error(String(message.error.message||'De PDF-pagina kon niet worden hersteld.').slice(0,400),message.error.code||'PDF_RASTER_FAILED'));return;}
            if(message?.plan){
              const plan=message.plan;
              if(planned||!sourcePagesValid(plan.sourcePages)||JSON.stringify(plan.rasterizedPages)!==JSON.stringify(requested)||requested.at(-1)>plan.sourcePages.length){finish(error('De bronpaginagegevens voor PDF-herstel kloppen niet.','PDF_RASTER_PLAN'));return;}
              planned=true;expectedSourcePages=[...plan.sourcePages];
              void(async()=>{const rasters=[];for(const page of requested)rasters.push(await renderPage(page));if(!settled)worker.postMessage({rasters},rasters.map(row=>row.bytes.buffer));})().catch(failure=>finish(failure));return;
            }
            const result=message?.result;
            if(!planned||!validResult(result,expectedSourcePages,requested,notationOnly)){finish(error('De herstelde PDF mist betrouwbare bronpaginagegevens.','PDF_RASTER_RESULT'));return;}
            finish(null,{bytes:result.bytes,sourcePages:result.sourcePages,rasterizedPages:result.rasterizedPages,...(notationOnly?{tabPages:result.tabPages}:{})});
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

async function prepareNotationPdf({source,target,bytes,selection,pageCount,runtimeHome,popplerHome,signal,onPrepare}){
  const pages=selection.length?selection:Array.from({length:pageCount??0},(_,index)=>index+1);
  if(!pages.length||pages.length>8){
    return {input:source,tabPages:[],notice:'TAB kan op maximaal acht gekozen pagina’s tegelijk apart worden gehouden. De volledige selectie is gelezen.'};
  }
  onPrepare();
  try{
    const raster=await rasterizePdf({bytes:new Uint8Array(bytes),pages,notationOnly:true,runtimeHome,popplerHome,signal});
    if(!raster.bytes)return {input:source,tabPages:[],notice:'Er is geen TAB onder een notenbalk met voldoende zekerheid gevonden. De volledige bron is gelezen.'};
    await fs.writeFile(target,raster.bytes,{signal});
    return {input:target,tabPages:raster.tabPages,notice:''};
  }catch{
    signal.throwIfAborted();
    return {input:source,tabPages:[],notice:'TAB kon niet apart worden gehouden. De volledige bron is gelezen.'};
  }
}

module.exports={rasterizePdf,createPdfRasterizer,prepareNotationPdf};
