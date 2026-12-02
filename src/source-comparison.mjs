import {loadSource,rememberSource,sourceDigest,sourceReviewIssues,sourcePageForMeasure} from './source-review.mjs';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let pdfRuntime;
const destroyPdf=async pdf=>{try{await pdf?.destroy();}catch{/* An obsolete preview must not reject the current comparison. */}};
async function readPdf(bytes,{signal}={}){
  if(!pdfRuntime)pdfRuntime=import('pdfjs-dist/build/pdf.mjs').then(async api=>{const worker=await import('pdfjs-dist/build/pdf.worker.min.mjs?url');api.GlobalWorkerOptions.workerSrc=worker.default;return api;});
  const api=await pdfRuntime;signal?.throwIfAborted();
  const task=api.getDocument({data:bytes.slice(),isEvalSupported:false});
  const abort=()=>{void destroyPdf(task);};
  signal?.addEventListener('abort',abort,{once:true});
  try{return await task.promise;}
  catch(error){await destroyPdf(task);throw error;}
  finally{signal?.removeEventListener('abort',abort);}
}

export function sourceComparisonIndex(value,count){
  if(String(value??'').trim()==='')return null;
  const number=Number(value);
  return Number.isInteger(number)&&number>=1&&number<=count?number-1:null;
}

export async function openSourceComparison({score,partId,measure=0,renderMusic,chooseFile,onSelect,onAttach,initialSource,pdfLoader=readPdf}){
  const part=score.parts.find(part=>part.id===partId);
  const sourceHash=initialSource?.sha256??part?.origin?.sourceSha256??(part?.sourceId||part?.independent?undefined:score.origin?.sourceSha256??score.recognition?.sourceSha256);
  const grid=score.parts.find(part=>part.id===partId)?.measures??score.measures;
  const initial=sourceComparisonIndex(Number(measure)+1,grid.length)??0;
  const modal=document.createElement('dialog');modal.className='source-comparison modal';modal.setAttribute('aria-labelledby','source-review-title');
  const issues=sourceReviewIssues(score,partId);
  const filename=initialSource?.name??part?.origin?.filename??score.origin?.filename;
  const navigation=(kind,label,input)=>`<nav class="source-review-navigation" aria-label="${label} kiezen"><button type="button" class="button" data-review-step="${kind}:-1" aria-label="${kind==='page'?'Vorige bronpagina':'Vorige maat'}" disabled>‹</button><label>${label} ${input}</label><button type="button" class="button" data-review-step="${kind}:1" aria-label="${kind==='page'?'Volgende bronpagina':'Volgende maat'}" disabled>›</button></nav>`;
  modal.innerHTML=`<header><div><h2 id="source-review-title">Bron en partij vergelijken</h2><p ${filename==null?'':'data-file-name'}>${escape(filename??score.title)}</p></div><button type="button" data-review-close class="button primary">Gereed</button></header>
    <div class="source-review-tools"><button type="button" data-review-link class="button">Originele PDF koppelen</button><p role="status" data-review-status></p></div>
    ${issues.length?`<details class="source-review-issues"><summary>Controlepunten · ${issues.length}</summary><div>${issues.map(row=>`<button type="button" class="button compact" data-review-issue="${row.measure}">Maat ${escape(grid[row.measure]?.label??row.measure+1)} · ${escape(row.reason)}</button>`).join('')}</div></details>`:''}
    <div class="source-review-columns">
      <section><h3>Originele PDF</h3><div class="source-review-page-tools">${navigation('page','Pagina','<input data-review-page type="number" min="1" step="1" required value="1" disabled>')}<button type="button" class="button" data-review-fit aria-pressed="true" disabled>Hele pagina</button></div><div class="source-review-original"><canvas aria-label="Originele bronpagina" hidden></canvas><p data-review-empty>Geen PDF gekoppeld.</p></div></section>
      <section><h3>Je huidige partij</h3>${navigation('measure','Maat',`<input data-review-measure type="number" min="1" step="1" required max="${grid.length}" value="${initial+1}">`)}<div class="source-review-music sheet-root"></div></section>
    </div>`;
  document.body.append(modal);modal.showModal();
  let pdf,renderTask,closed=false,drawSequence=0,attachSequence=0,chooseSequence=0,attachController;
  let renderQueue=Promise.resolve();
  const status=modal.querySelector('[data-review-status]'),pageInput=modal.querySelector('[data-review-page]'),measureInput=modal.querySelector('[data-review-measure]');
  const music=modal.querySelector('.source-review-music'),canvas=modal.querySelector('canvas');
  const empty=modal.querySelector('[data-review-empty]'),fitButton=modal.querySelector('[data-review-fit]');
  const fitFragment=()=>{
    for(const paper of music.querySelectorAll?.('.paper')??[]){
      const width=Number.parseFloat(paper.style.getPropertyValue('--paper-width'));
      if(width>0&&music.clientWidth>0)paper.style.zoom=Math.max(.15,Math.min(1,(music.clientWidth-2)/width));
    }
  };
  const fragmentObserver=typeof ResizeObserver==='function'?new ResizeObserver(fitFragment):null;
  fragmentObserver?.observe(music);
  const setStatus=(message,alert=false)=>{if(!closed){status.textContent=message;status.setAttribute('role',alert?'alert':'status');}};
  const pageFor=index=>sourcePageForMeasure(score,index,pdf?.numPages??1,partId);
  const updateNavigation=()=>{
    for(const button of modal.querySelectorAll('[data-review-step]')){
      const [kind,direction]=button.dataset.reviewStep.split(':'),input=kind==='page'?pageInput:measureInput;
      const limit=kind==='page'?pdf?.numPages??0:grid.length;
      button.disabled=input.disabled||sourceComparisonIndex(Number(input.value)+Number(direction),limit)===null;
    }
  };
  const drawMusic=()=>{
    const index=sourceComparisonIndex(measureInput.value,grid.length);
    if(index===null)return;
    try{
      const fragmentIndex=renderMusic(music,index);
      if(Number.isInteger(fragmentIndex))music.querySelector?.(`.music-bar[data-measure-index="${fragmentIndex}"]`)?.setAttribute('data-review-current','');
      fitFragment();onSelect?.(index);updateNavigation();
    }
    catch(error){setStatus(error?.message??String(error),true);return;}
    const page=pageFor(index);
    if(page){pageInput.value=page;return drawPdf();}
    if(pdf)setStatus('De bronpagina is handmatig gekozen; er is geen betrouwbare maatpositie bekend.');
  };
  function drawPdf(){
    const index=sourceComparisonIndex(pageInput.value,pdf?.numPages??0);
    if(!pdf||closed||index===null)return Promise.resolve();
    const sequence=++drawSequence,document=pdf;updateNavigation();
    canvas.hidden=true;empty.hidden=false;empty.textContent=`Bronpagina ${index+1} laden…`;
    renderTask?.cancel();
    renderQueue=renderQueue.catch(()=>{}).then(async()=>{
      if(closed||sequence!==drawSequence||document!==pdf)return;
      try{
        const page=await document.getPage(index+1);
        if(closed||sequence!==drawSequence||document!==pdf)return;
        const natural=page.getViewport({scale:1});
        if(!Number.isFinite(natural.width)||!Number.isFinite(natural.height)||natural.width<=0||natural.height<=0)throw Error('Deze bronpagina heeft geen bruikbaar paginaformaat.');
        const scale=Math.min(1.45,8192/natural.width,8192/natural.height,Math.sqrt(16000000/natural.width/natural.height));
        const viewport=page.getViewport({scale});
        canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
        const task=page.render({canvasContext:canvas.getContext('2d'),viewport});renderTask=task;
        try{await task.promise;}finally{if(renderTask===task)renderTask=null;}
        if(!closed&&sequence===drawSequence){canvas.dataset.reviewPage=String(index+1);canvas.hidden=false;empty.hidden=true;}
      }catch(error){
        if(error.name!=='RenderingCancelledException'&&!closed&&sequence===drawSequence){empty.textContent='Deze bronpagina kan niet worden getoond.';setStatus(error.message,true);}
      }
    });
    return renderQueue;
  }
  async function attach(document,{user=false}={}){
    const sequence=++attachSequence;
    attachController?.abort();attachController=new AbortController();
    const signal=attachController.signal;
    let next;
    try{
      const bytes=document.bytes instanceof Uint8Array?document.bytes:new Uint8Array(document.bytes);
      const digest=await sourceDigest(bytes);
      if(closed||sequence!==attachSequence)return;
      if(sourceHash&&digest!==sourceHash)throw Error('Dit is niet dezelfde bron-PDF. Kies de oorspronkelijke PDF; je partij blijft behouden.');
      next=await pdfLoader(bytes,{signal});
      if(closed||sequence!==attachSequence)return;
      await rememberSource({name:document.name,bytes});
      if(closed||sequence!==attachSequence)return;
      ++drawSequence;renderTask?.cancel();
      await renderQueue.catch(()=>{});
      if(closed||sequence!==attachSequence)return;
      const previous=pdf;pdf=next;next=null;await destroyPdf(previous);
      if(closed||sequence!==attachSequence)return;
      if(user)await onAttach?.({...document,sha256:digest});
      if(closed||sequence!==attachSequence)return;
      pageInput.disabled=false;pageInput.max=pdf.numPages;
      if(fitButton)fitButton.disabled=false;
      pageInput.value=pageFor(sourceComparisonIndex(measureInput.value,grid.length)??initial)??1;
      setStatus(sourceHash?'De oorspronkelijke bron-PDF is op inhoud gecontroleerd.':'PDF gekoppeld voor deze vergelijking; de oorspronkelijke bron heeft geen controlehash.');
      await drawPdf();
    }catch(error){if(!closed&&sequence===attachSequence)throw error;}
    finally{await destroyPdf(next);}
  }
  modal.querySelector('[data-review-link]').addEventListener('click',async()=>{
    const choice=++chooseSequence;
    try{
      const file=await chooseFile();if(!file||closed||choice!==chooseSequence)return;
      if(!/[.]pdf$/i.test(file.name))throw Error('Kies de oorspronkelijke PDF.');
      const bytes=file.bytes instanceof Uint8Array?file.bytes:new Uint8Array(await file.arrayBuffer());
      if(!closed&&choice===chooseSequence)await attach({name:file.name,bytes,localFileId:file.localFileId},{user:true});
    }catch(error){if(choice===chooseSequence)setStatus(error.message,true);}
  });
  const commitPage=()=>{if(sourceComparisonIndex(pageInput.value,pdf?.numPages??0)!==null&&pageInput.reportValidity())void drawPdf();else pageInput.reportValidity();};
  const commitMeasure=()=>{if(sourceComparisonIndex(measureInput.value,grid.length)!==null&&measureInput.reportValidity())void drawMusic();else measureInput.reportValidity();};
  pageInput.addEventListener('change',commitPage);measureInput.addEventListener('change',commitMeasure);
  for(const[input,commit]of [[pageInput,commitPage],[measureInput,commitMeasure]])input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();commit();}});
  fitButton?.addEventListener('click',()=>{
    const fitted=fitButton.getAttribute('aria-pressed')==='true';
    fitButton.setAttribute('aria-pressed',String(!fitted));
    modal.toggleAttribute('data-review-width',fitted);
  });
  for(const button of modal.querySelectorAll('[data-review-step]'))button.addEventListener('click',()=>{
    const [kind,direction]=button.dataset.reviewStep.split(':'),input=kind==='page'?pageInput:measureInput;
    input.value=Number(input.value)+Number(direction);
    if(kind==='page')commitPage();else commitMeasure();
  });
  modal.querySelectorAll('[data-review-issue]').forEach(button=>button.addEventListener('click',()=>{measureInput.value=Number(button.dataset.reviewIssue)+1;void drawMusic();}));
  modal.querySelector('[data-review-close]').addEventListener('click',()=>modal.close());
  modal.addEventListener('close',()=>{
    closed=true;++drawSequence;++attachSequence;++chooseSequence;attachController?.abort();renderTask?.cancel();fragmentObserver?.disconnect();
    const previous=pdf;pdf=undefined;
    void renderQueue.catch(()=>{}).then(()=>destroyPdf(previous));modal.remove();
  },{once:true});
  drawMusic();
  try{const stored=initialSource??await loadSource(sourceHash);if(stored&&!closed&&chooseSequence===0&&attachSequence===0)await attach(stored);}
  catch(error){setStatus(error.message,true);}
}
