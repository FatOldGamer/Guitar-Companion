import {fileByteArray} from './file-bytes.mjs';
import {layoutForPdfBytes,pdfLayoutPart} from './pdf-known-layouts.mjs';
import {MAX_PDF_BYTES,MAX_PDF_MB,MAX_PDF_PAGES} from './pdf-limits.mjs';
import {MAX_SCAN_PREPARATION_PAGES,prepareScanImage} from './pdf-scan-preparation.mjs';

const MAX_PIXELS=16_000_000,MAX_SIDE=8192;
const clean=value=>String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,240);
const destroy=async value=>{try{await value?.destroy();}catch{/* Closing a preview must remain safe during a pending parse. */}};
let runtime;

export function scanPageIndex(value,count){
  if(String(value??'').trim()==='')return null;
  const number=Number(value);
  return Number.isInteger(count)&&count>=1&&count<=MAX_PDF_PAGES&&Number.isInteger(number)&&number>=1&&number<=count?number-1:null;
}

/** Keep both the backing bitmap and each side bounded, including ceil rounding. */
export function scanCanvasBounds(width,height,{scale=1.4,maxPixels=MAX_PIXELS,maxSide=MAX_SIDE}={}){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0||width>1e7||height>1e7 ||
      !Number.isFinite(scale)||scale<=0||!Number.isInteger(maxPixels)||maxPixels<1||!Number.isInteger(maxSide)||maxSide<1)
    throw Error('Deze PDF-pagina heeft geen bruikbaar paginaformaat.');
  let factor=Math.min(scale,maxSide/width,maxSide/height,Math.sqrt(maxPixels/(width*height)));
  for(let attempt=0;attempt<12;attempt++){
    const bitmapWidth=Math.max(1,Math.ceil(width*factor)),bitmapHeight=Math.max(1,Math.ceil(height*factor));
    if(bitmapWidth<=maxSide&&bitmapHeight<=maxSide&&bitmapWidth*bitmapHeight<=maxPixels)
      return {width:bitmapWidth,height:bitmapHeight,scale:factor};
    factor*=Math.min(maxSide/bitmapWidth,maxSide/bitmapHeight,Math.sqrt(maxPixels/(bitmapWidth*bitmapHeight)))*.999999;
  }
  throw Error('Deze PDF-pagina is te groot om veilig als voorbeeld te tonen.');
}

/** Validate the same page syntax as recognition, additionally against this document. */
export function scanPageRange(value,count){
  const text=String(value??'').trim().replace(/[–—]/g,'-');
  if(scanPageIndex(1,count)===null)throw Error('De PDF heeft geen geldig aantal pagina’s.');
  if(!text)return '';
  if(text.length>MAX_PDF_PAGES*8)throw Error('Gebruik paginabereiken om deze selectie aan te geven.');
  for(const segment of text.split(',')){
    const match=/^\s*(\d{1,3})(?:\s*-\s*(\d{1,3}))?\s*$/.exec(segment);
    if(!match)throw Error('Gebruik paginanummers zoals 1, 3-5, of laat dit veld leeg.');
    const start=Number(match[1]),end=Number(match[2]??match[1]);
    if(start<1||end<start||end>count)throw Error(`Kies bestaande pagina’s van 1 tot ${count}.`);
  }
  return text;
}

function pageSelection(text,count){
  const range=scanPageRange(text,count);
  if(!range)return new Set(Array.from({length:count},(_,index)=>index+1));
  const selected=new Set();
  for(const segment of range.split(',')){
    const [first,last=first]=segment.split('-').map(Number);
    for(let page=first;page<=last;page++)selected.add(page);
  }
  return selected;
}

function pageRange(selection,count){
  if(selection.size===count)return '';
  const ranges=[];
  for(const page of [...selection].sort((a,b)=>a-b)){
    const previous=ranges.at(-1);
    if(previous?.last===page-1)previous.last=page;
    else ranges.push({first:page,last:page});
  }
  return ranges.map(({first,last})=>first===last?String(first):`${first}-${last}`).join(', ');
}

const THUMBNAILS_PER_GROUP=12,THUMBNAIL_BOUNDS={scale:1,maxSide:144,maxPixels:16000};
const MAX_TAB_PAGES=8, LARGE_SCAN_PAGES=20;

export function scanPreparationForSelection(mode,scope,selected,currentPage){
  if(mode!=='grayscale'&&mode!=='paper')return null;
  if(scope==='page')return selected.has(currentPage)?{mode,pages:[currentPage]}:null;
  if(scope!=='selected'||!selected.size||selected.size>MAX_SCAN_PREPARATION_PAGES)return null;
  return {mode,pages:[...selected].sort((a,b)=>a-b)};
}

function renderPreparationPreview(source,target,mode){
  const {width,height}=scanCanvasBounds(source.width,source.height,{scale:1,maxPixels:1_500_000,maxSide:1600});
  target.width=width;
  target.height=height;
  const context=target.getContext('2d',{alpha:false,willReadFrequently:true});
  context.drawImage(source,0,0,width,height);
  const frame=context.getImageData(0,0,width,height),gray=new Uint8Array(width*height);
  for(let pixel=0;pixel<gray.length;pixel++){
    const channel=pixel*4;
    gray[pixel]=Math.round(frame.data[channel]*.299+frame.data[channel+1]*.587+frame.data[channel+2]*.114);
  }
  const prepared=prepareScanImage({width,height,gray},mode).gray;
  for(let pixel=0;pixel<prepared.length;pixel++){
    const channel=pixel*4;
    frame.data[channel]=frame.data[channel+1]=frame.data[channel+2]=prepared[pixel];
  }
  context.putImageData(frame,0,0);
}

export function scanDurationEstimate(count){
  if(!Number.isInteger(count)||count<=LARGE_SCAN_PAGES||count>MAX_PDF_PAGES)return '';
  const duration=minutes=>{
    const hours=Math.floor(minutes/60),rest=minutes%60;
    return [hours?`${hours} uur`:'',rest?`${rest} min`:''].filter(Boolean).join(' ');
  };
  return `Ruwe schatting ${duration(Math.ceil(count*.75))} tot ${duration(count)}.`;
}

function tabRecommendation(selected, layouts){
  return [...selected].some(page=>layouts.get(page)?.confirmedTab>0);
}

export async function readPdf(bytes,{signal}={}){
  runtime??=import('pdfjs-dist/build/pdf.mjs').then(async api=>{
    const worker=await import('pdfjs-dist/build/pdf.worker.min.mjs?url');api.GlobalWorkerOptions.workerSrc=worker.default;return api;
  }).catch(error=>{runtime=null;throw error;});
  const api=await runtime;signal?.throwIfAborted();
  const task=api.getDocument({data:bytes.slice(),isEvalSupported:false,stopAtErrors:true,useWorkerFetch:false,enableXfa:false,verbosity:0});
  const abort=()=>{void destroy(task);};signal?.addEventListener('abort',abort,{once:true});
  try{return await task.promise;}
  catch(error){await destroy(task);throw error;}
  finally{signal?.removeEventListener('abort',abort);}
}

async function fileBytes(file){
  if(Number(file?.size)>MAX_PDF_BYTES)throw Error(`Kies een PDF van maximaal ${MAX_PDF_MB} MB.`);
  const bytes=await fileByteArray(file);
  if(!bytes||bytes.length<5||bytes.length>MAX_PDF_BYTES||String.fromCharCode(...bytes.subarray(0,5))!=='%PDF-')
    throw Error(`Kies een geldige PDF van maximaal ${MAX_PDF_MB} MB.`);
  return bytes;
}

function describePageLayout(page){
  if(!page)return '';
  const type={vector:'Digitale PDF',raster:'Scan',mixed:'Tekening en scan'}[page.kind];
  const staff=page.staffCount===1?'1 vermoedelijke notenbalk':page.staffCount>1?`${page.staffCount} vermoedelijke notenbalken`:'';
  const descriptions={none:'Geen duidelijke notenbalken gevonden',unknown:'Mogelijk bladmuziek',likely:'Waarschijnlijk bladmuziek'};
  const tablature=page.confirmedTab?'TAB onder notenbalk gevonden':page.tablatureCount?'Mogelijk TAB':'';
  return ['Voorcontrole',type,staff||descriptions[page.notation],tablature].filter(Boolean).join(' · ');
}

export function initialScanRange(initialPages,layout,pageCount){
  if(String(initialPages??'').trim()||layout?.pageCount!==pageCount)return initialPages;
  return layout.parts.find(part=>part.id===layout.defaultPartId)?.range??initialPages;
}

function showPartChoices(container, layout){
  if(!layout)return;
  container.querySelector('p').textContent=layout.description;
  const choices=container.querySelector('[data-scan-part-choices]');
  for(const part of layout.parts){
    const button=document.createElement('button');
    button.type='button';button.className='button';button.dataset.scanPart=part.id;
    button.textContent=part.label;button.setAttribute('aria-pressed','false');
    choices.append(button);
  }
  container.hidden=false;
}

/** Preview is opt-in and has no recognition side effects; Escape always returns null. */
export async function previewScan(file,{inspectPdf,cancelPdfLayout,pdfLoader=readPdf,initialPages='',recognitionAvailable=true}={}){
  const modal=document.createElement('dialog');modal.className='modal scan-preview';modal.setAttribute('aria-labelledby','scan-preview-title');
  modal.innerHTML=`<form method="dialog">
    <header class="scan-preview-header"><div><h2 id="scan-preview-title">PDF bekijken</h2><p data-scan-filename data-file-name></p></div><button type="button" class="button text-button" data-scan-close aria-label="PDF-voorbeeld sluiten">×</button></header>
    <div class="scan-preview-content">
      <section class="scan-document" aria-label="Originele PDF">
        <nav class="scan-page-navigation" aria-label="PDF-pagina kiezen"><button type="button" class="button" data-scan-previous disabled aria-label="Vorige PDF-pagina">‹</button><label>Pagina <input type="number" min="1" value="1" data-scan-page aria-label="PDF-pagina" disabled></label><span data-scan-page-count>van …</span><button type="button" class="button" data-scan-next disabled aria-label="Volgende PDF-pagina">›</button></nav>
        <div class="scan-page-view"><button type="button" class="button scan-preparation-preview" data-scan-preparation-preview aria-pressed="false" hidden>Voorbewerking tonen</button><p class="scan-loading" data-scan-loading>De PDF wordt gelezen…</p><canvas data-scan-original-canvas aria-label="Originele PDF-pagina" hidden></canvas><canvas data-scan-prepared-canvas aria-label="Voorbeeld voorbewerking" hidden></canvas></div>
      </section>
      <aside class="scan-details" aria-label="Pagina’s voor herkenning">
        <h3>Pagina’s herkennen</h3><p data-scan-selection role="status">Selectie voorbereiden…</p>
        <div data-scan-part-layout hidden><p class="hint"></p><div class="scan-page-actions" data-scan-part-choices role="group" aria-label="Partij in deze PDF"></div></div>
        <div class="scan-page-actions"><button type="button" class="button" data-scan-select-all disabled>Alles</button><button type="button" class="button" data-scan-select-none disabled>Wis selectie</button><button type="button" class="button" data-scan-suggest hidden></button></div>
        <p data-scan-layout class="hint" hidden></p>
        <nav class="scan-thumbnails-navigation" data-scan-thumbnails-nav aria-label="Groep PDF-pagina’s" hidden><button type="button" class="button" data-scan-thumbnails-prev aria-label="Vorige groep pagina’s">‹</button><span data-scan-thumbnails-range></span><button type="button" class="button" data-scan-thumbnails-next aria-label="Volgende groep pagina’s">›</button></nav>
        <div class="scan-thumbnails" data-scan-thumbnails></div>
        <label class="field scan-range-field"><span>Paginabereik</span><input name="pages" type="text" value="" placeholder="Alle pagina’s" aria-describedby="scan-pages-help" autocomplete="off" disabled></label>
        <p id="scan-pages-help" class="hint">Vink pagina’s aan of typ bijvoorbeeld 1–3, 5.</p>
        <label class="scan-notation-only"><input name="notationOnly" type="checkbox" aria-describedby="scan-tab-help" disabled> TAB apart houden bij herkenning</label>
        <p id="scan-tab-help" class="hint" hidden></p>
        <details class="scan-preparation" data-scan-preparation hidden><summary>Scan voorbereiden</summary>
          <label class="field"><span>Voorbewerking</span><select name="scanPreparationMode" aria-describedby="scan-preparation-info"><option value="">Origineel</option><option value="grayscale">Grijstinten · 300 dpi</option><option value="paper">Grijstinten · papier oplichten</option></select></label>
          <label class="field" data-scan-preparation-scope hidden><span>Voorbewerken</span><select name="scanPreparationScope" aria-describedby="scan-preparation-info"><option value="page">Getoonde pagina</option><option value="selected">Alle geselecteerde pagina’s</option></select></label>
          <p id="scan-preparation-info" class="hint" role="status">Het originele PDF-bestand blijft bewaard.</p>
        </details>
        <details class="scan-metadata"><summary>Bestandsinfo</summary><dl><dt>Titel</dt><dd data-scan-title>Wordt gelezen…</dd><dt>Auteur</dt><dd data-scan-author>Wordt gelezen…</dd><dt>Pagina’s</dt><dd data-scan-count>…</dd></dl></details>
      </aside>
    </div>
    <footer class="scan-preview-footer"><p role="status" data-scan-status>Voorbeeld voorbereiden…</p><div class="tool-actions"><button class="button" type="submit" value="cancel" formnovalidate>Annuleren</button><button class="button primary" type="submit" value="library" hidden disabled>Bibliotheektranscriptie openen</button><button class="button primary" type="submit" value="scan" disabled>Noten herkennen →</button></div></footer>
  </form>`;
  document.body.append(modal);modal.showModal();
  const form=modal.querySelector('form'),status=modal.querySelector('[data-scan-status]'),canvas=modal.querySelector('[data-scan-original-canvas]');
  const jump=modal.querySelector('[data-scan-page]'),previous=modal.querySelector('[data-scan-previous]'),next=modal.querySelector('[data-scan-next]');
  const {pages,notationOnly,scanPreparationMode,scanPreparationScope}=form.elements,tabHelp=modal.querySelector('#scan-tab-help');
  const preparationDetails=modal.querySelector('[data-scan-preparation]'),preparationScope=modal.querySelector('[data-scan-preparation-scope]');
  const preparationInfo=modal.querySelector('#scan-preparation-info'),preparedCanvas=modal.querySelector('[data-scan-prepared-canvas]');
  const preparationPreview=modal.querySelector('[data-scan-preparation-preview]');
  const confirm=form.querySelector('[value="scan"]'),library=form.querySelector('[value="library"]'),loading=modal.querySelector('[data-scan-loading]');
  const selectionStatus=modal.querySelector('[data-scan-selection]'),thumbnails=modal.querySelector('[data-scan-thumbnails]');
  const groupNav=modal.querySelector('[data-scan-thumbnails-nav]'),groupPrev=modal.querySelector('[data-scan-thumbnails-prev]'),groupNext=modal.querySelector('[data-scan-thumbnails-next]');
  const selectAll=modal.querySelector('[data-scan-select-all]'),selectNone=modal.querySelector('[data-scan-select-none]');
  const suggest=modal.querySelector('[data-scan-suggest]'),layoutStatus=modal.querySelector('[data-scan-layout]');
  const partChoices=modal.querySelector('[data-scan-part-layout]');
  modal.querySelector('[data-scan-filename]').textContent=clean(file?.name)||'Bron.pdf';
  const controller=new AbortController();
  let pdf,partLayout,renderTask,closed=false,ready=false,pageIndex=0,sequence=0,renderedPage=0;
  let selected=new Set(),selectionError='',emptySelection=false,selectionAnchor,thumbnailGroup=-1,thumbnailTicket=0,thumbnailTask;
  let tabPreference,layoutReady,submittedPreparation,layoutPending=false,confirming=false,submitBusy=false,showingPreparation=false;
  const pageLayouts=new Map();
  const showLayout=()=>{
    layoutStatus.textContent=describePageLayout(pageLayouts.get(pageIndex+1));
    layoutStatus.hidden=!layoutStatus.textContent;
  };
  let resolveResult;
  const result=new Promise(resolve=>{resolveResult=resolve;});
  const plannedPreparation=()=>scanPreparationForSelection(scanPreparationMode.value,scanPreparationScope.value,selected,pageIndex+1);
  const showOriginal=()=>{
    showingPreparation=false;preparedCanvas.hidden=true;preparedCanvas.width=preparedCanvas.height=1;
    canvas.hidden=renderedPage!==pageIndex+1;
    preparationPreview.setAttribute('aria-pressed','false');preparationPreview.textContent='Voorbewerking tonen';
  };
  const showPreparationSettings=()=>{
    const mode=scanPreparationMode.value, count=selected.size;
    const allUnavailable=!count||count>MAX_SCAN_PREPARATION_PAGES;
    scanPreparationScope.querySelector('[value="selected"]').disabled=allUnavailable;
    if(allUnavailable)scanPreparationScope.value='page';
    preparationScope.hidden=!mode;
    const plan=plannedPreparation();
    preparationPreview.hidden=renderedPage!==pageIndex+1||!plan?.pages.includes(renderedPage)||Boolean(selectionError);
    if(preparationPreview.hidden&&showingPreparation)showOriginal();
    if(!mode){preparationInfo.textContent='Het originele PDF-bestand blijft bewaard.';return;}
    if(!plan){preparationInfo.textContent='Toon een pagina die voor herkenning is geselecteerd.';return;}
    const numbers=plan.pages.join(', '), range=plan.pages.length===1?`Pagina ${numbers}`:`Pagina’s ${numbers}`;
    preparationInfo.textContent=`${range} · Het origineel blijft bewaard.${allUnavailable&&count?' Bij meer dan acht pagina’s kun je de getoonde pagina voorbereiden.':''}`;
  };
  const showSubmission=()=>{
    const stored=pdfLayoutPart(partLayout,[...selected])?.library===true&&!selectionError;
    const preparing=Boolean(scanPreparationMode.value);
    confirm.disabled=!recognitionAvailable||!ready||emptySelection||submitBusy||(preparing&&(!plannedPreparation()||Boolean(selectionError)));
    confirm.classList.toggle('primary',!stored||preparing);
    library.classList.toggle('primary',!preparing);
    library.hidden=!stored;
    library.disabled=!ready||!stored||submitBusy;
    return stored;
  };
  const showSelection=()=>{
    const count=selected.size;
    const estimate=scanDurationEstimate(count);
    showPreparationSettings();
    const stored=showSubmission();
    notationOnly.disabled=count>MAX_TAB_PAGES||!count;
    const recommended=!notationOnly.disabled&&tabRecommendation(selected,pageLayouts);
    notationOnly.checked=!notationOnly.disabled&&(tabPreference??recommended);
    tabHelp.hidden=!notationOnly.checked&&count<=MAX_TAB_PAGES;
    tabHelp.textContent=count>MAX_TAB_PAGES?'Selecteer maximaal acht pagina’s om TAB apart te houden.':
      'Alleen herkenbare TAB onder een notenbalk wordt overgeslagen. In de originele PDF blijft de TAB staan.';
    const text=count===pdf.numPages?`Alle ${count} pagina’s geselecteerd`:count===0?'Kies minstens één pagina':`${count} van ${pdf.numPages} geselecteerd`;
    selectionStatus.textContent=selectionError||(stored?`${text}. Bekende uitgave met bibliotheektranscriptie.`:estimate?`${text}. ${estimate}`:text);
    for(const button of partChoices.querySelectorAll('[data-scan-part]')){
      const {pages:partPages}=partLayout.parts.find(part=>part.id===button.dataset.scanPart);
      button.setAttribute('aria-pressed',String(!selectionError&&partPages.length===count&&partPages.every(page=>selected.has(page))));
    }
    for(const box of thumbnails.querySelectorAll('[data-scan-checked]'))box.checked=selected.has(Number(box.dataset.scanChecked));
    for(const button of thumbnails.querySelectorAll('[data-scan-preview-page]')){
      if(Number(button.dataset.scanPreviewPage)===pageIndex+1)button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
  };
  const resetConfirmation=()=>{
    if(!confirming)return;
    confirming=false;confirm.textContent='Noten herkennen →';
    if(status.textContent.startsWith('Bevestig het bereik'))status.textContent=`Voorbeeld · pagina ${pageIndex+1} van ${pdf.numPages}`;
  };
  const setSelection=nextSelection=>{
    resetConfirmation();
    selected=nextSelection;emptySelection=!selected.size;pages.value=pageRange(selected,pdf.numPages);
    pages.setCustomValidity('');selectionError='';
    showSelection();
  };
  async function drawThumbnails(first,last,ticket){
    for(let number=first;number<=last;number++){
      if(closed||ticket!==thumbnailTicket)return;
      const preview=thumbnails.querySelector(`[data-scan-thumbnail="${number}"]`);
      try{
        const page=await pdf.getPage(number);if(closed||ticket!==thumbnailTicket)return;
        const natural=page.getViewport({scale:1}),bounds=scanCanvasBounds(natural.width,natural.height,THUMBNAIL_BOUNDS);
        preview.width=bounds.width;preview.height=bounds.height;
        const task=page.render({canvasContext:preview.getContext('2d',{alpha:false}),viewport:page.getViewport({scale:bounds.scale})});
        thumbnailTask=task;
        try{await task.promise;}finally{if(thumbnailTask===task)thumbnailTask=null;}
        if(closed||ticket!==thumbnailTicket)return;
        preview.hidden=false;
      }catch{/* Full-page preview reports page errors. Keep the page number selectable. */}
    }
  }
  const setThumbnailGroup=group=>{
    const groups=Math.ceil(pdf.numPages/THUMBNAILS_PER_GROUP);
    if(group<0||group>=groups||group===thumbnailGroup)return;
    thumbnailGroup=group;const ticket=++thumbnailTicket;thumbnailTask?.cancel();
    const first=group*THUMBNAILS_PER_GROUP+1,last=Math.min(first+THUMBNAILS_PER_GROUP-1,pdf.numPages);
    groupNav.hidden=groups<2;groupPrev.disabled=group===0;groupNext.disabled=group===groups-1;
    groupNav.querySelector('[data-scan-thumbnails-range]').textContent=`${first}–${last} van ${pdf.numPages}`;
    thumbnails.innerHTML=Array.from({length:last-first+1},(_,index)=>{
      const n=first+index;
      return `<article class="scan-thumbnail"><button type="button" data-scan-preview-page="${n}" aria-label="Bekijk pagina ${n}"><canvas aria-hidden="true" data-scan-thumbnail="${n}" hidden></canvas><span aria-hidden="true">${n}</span></button><label><input type="checkbox" data-scan-checked="${n}" aria-label="Pagina ${n} herkennen"> <span>${n}</span></label></article>`;
    }).join('');
    showSelection();void drawThumbnails(first,last,ticket);
  };
  const setNavigation=()=>{jump.value=pageIndex+1;previous.disabled=!pdf||pageIndex===0;next.disabled=!pdf||pageIndex>=pdf.numPages-1;};
  const fail=error=>{if(closed)return;ready=false;confirm.disabled=true;library.disabled=true;canvas.hidden=true;loading.hidden=false;loading.textContent='Het PDF-voorbeeld kon niet worden getoond.';status.textContent=clean(error?.message)||'Deze PDF kan niet worden bekeken. Kies een ander bestand.';status.setAttribute('role','alert');};
  const previewUnavailable=()=>{
    renderedPage=0;showOriginal();
    canvas.hidden=true;loading.hidden=false;loading.textContent=`Voorbeeld van pagina ${pageIndex+1} niet beschikbaar.`;
    status.textContent='Je kunt de gekozen pagina’s laten herkennen.';
    setThumbnailGroup(Math.floor(pageIndex/THUMBNAILS_PER_GROUP));showSelection();
  };
  const draw=async index=>{
    if(!pdf||closed||scanPageIndex(index+1,pdf.numPages)===null)return;
    const ticket=++sequence,old=renderTask;old?.cancel();pageIndex=index;setNavigation();showLayout();
    renderedPage=0;showOriginal();showSelection();
    status.textContent=`Pagina ${index+1} wordt getoond…`;status.setAttribute('role','status');
    try{
      if(old)try{await old.promise;}catch{/* Cancellation releases the shared canvas before the next draw. */}
      const page=await pdf.getPage(index+1);if(closed||ticket!==sequence)return;
      const natural=page.getViewport({scale:1}),bounds=scanCanvasBounds(natural.width,natural.height),viewport=page.getViewport({scale:bounds.scale});
      canvas.width=bounds.width;canvas.height=bounds.height;canvas.hidden=false;loading.hidden=true;
      renderTask=page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport});await renderTask.promise;
      if(closed||ticket!==sequence)return;
      renderedPage=index+1;
      status.textContent=`Voorbeeld · pagina ${index+1} van ${pdf.numPages}`;
      setThumbnailGroup(Math.floor(index/THUMBNAILS_PER_GROUP));showSelection();
    }catch(error){if(!closed&&ticket===sequence&&error?.name!=='RenderingCancelledException')previewUnavailable();}
  };
  const go=()=>{const index=scanPageIndex(jump.value,pdf?.numPages);if(index===null){jump.setCustomValidity(`Kies een pagina van 1 tot ${pdf?.numPages??1}.`);jump.reportValidity();return;}jump.setCustomValidity('');void draw(index);};
  jump.addEventListener('input',()=>jump.setCustomValidity(''));
  jump.addEventListener('change',go);jump.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();go();}});
  previous.addEventListener('click',()=>{void draw(pageIndex-1);});next.addEventListener('click',()=>{void draw(pageIndex+1);});
  selectAll.addEventListener('click',()=>{selectionAnchor=undefined;setSelection(pageSelection('',pdf.numPages));});
  selectNone.addEventListener('click',()=>{selectionAnchor=undefined;setSelection(new Set());});
  partChoices.addEventListener('click',event=>{
    const button=event.target.closest('[data-scan-part]');
    if(!button)return;
    const part=partLayout.parts.find(row=>row.id===button.dataset.scanPart);
    selectionAnchor=undefined;setSelection(new Set(part.pages));void draw(part.pages[0]-1);
  });
  suggest.addEventListener('click',()=>{
    const start=Number(suggest.dataset.start);
    selectionAnchor=undefined;setSelection(pageSelection(`${start}-${pdf.numPages}`,pdf.numPages));void draw(start-1);
  });
  groupPrev.addEventListener('click',()=>setThumbnailGroup(thumbnailGroup-1));
  groupNext.addEventListener('click',()=>setThumbnailGroup(thumbnailGroup+1));
  thumbnails.addEventListener('click',event=>{
    const button=event.target.closest('[data-scan-preview-page]');
    if(button){void draw(Number(button.dataset.scanPreviewPage)-1);return;}
    const box=event.target.closest('[data-scan-checked]');if(!box)return;
    const number=Number(box.dataset.scanChecked),anchor=event.shiftKey&&selectionAnchor?selectionAnchor:number;
    const nextSelection=new Set(selected);
    for(let page=Math.min(number,anchor);page<=Math.max(number,anchor);page++){
      if(box.checked)nextSelection.add(page);else nextSelection.delete(page);
    }
    selectionAnchor=number;setSelection(nextSelection);
  });
  pages.addEventListener('input',()=>{
    resetConfirmation();
    pages.setCustomValidity('');selectionAnchor=undefined;emptySelection=false;
    try{selected=pageSelection(pages.value,pdf.numPages);selectionError='';}
    catch(error){selectionError=error.message;}
    showSelection();
  });
  notationOnly.addEventListener('change',()=>{tabPreference=notationOnly.checked;showSelection();});
  for(const field of [scanPreparationMode,scanPreparationScope])field.addEventListener('change',()=>{resetConfirmation();showOriginal();showSelection();});
  preparationPreview.addEventListener('click',()=>{
    if(showingPreparation){showOriginal();return;}
    try{
      renderPreparationPreview(canvas,preparedCanvas,scanPreparationMode.value);
      showingPreparation=true;canvas.hidden=true;preparedCanvas.hidden=false;
      preparationPreview.setAttribute('aria-pressed','true');preparationPreview.textContent='Origineel tonen';
    }catch{showOriginal();status.textContent='Het voorbewerkte voorbeeld is niet beschikbaar. De oorspronkelijke pagina blijft zichtbaar.';}
  });
  pages.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();if(ready)form.requestSubmit(library.hidden||scanPreparationMode.value?confirm:library);}});
  modal.querySelector('[data-scan-close]').addEventListener('click',()=>modal.close('cancel'));
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(event.submitter?.value==='cancel'){modal.close('cancel');return;}
    if(event.submitter?.value==='library'){
      if(!library.disabled)modal.close('library');
      return;
    }
    if(!ready||confirm.disabled)return;
    try{
      if(emptySelection&&!pages.value.trim())throw Error('Kies minstens één pagina voor herkenning.');
      const submittedPages=scanPageRange(pages.value,pdf.numPages);
      pages.value=submittedPages;pages.setCustomValidity('');
      if(selected.size>LARGE_SCAN_PAGES&&!confirming){
        confirming=true;confirm.textContent='Start herkenning';
        status.textContent=`Bevestig het bereik van ${selected.size} pagina’s. Je kunt tijdens herkenning annuleren.`;
        return;
      }
      if(layoutPending&&!notationOnly.disabled&&tabPreference===undefined){
        submitBusy=true;showSelection();status.textContent='Voorcontrole afronden…';
        await layoutReady;
        if(closed)return;
        submitBusy=false;showSelection();
        if(pages.value!==submittedPages||confirm.disabled)return;
      }
      submittedPreparation=plannedPreparation();
      modal.close('scan');
    }
    catch(error){pages.setCustomValidity(error.message);pages.reportValidity();status.textContent=error.message;status.setAttribute('role','alert');}
  });
  modal.addEventListener('close',()=>{
    closed=true;++sequence;++thumbnailTicket;controller.abort();renderTask?.cancel();thumbnailTask?.cancel();void destroy(pdf);
    void Promise.resolve(cancelPdfLayout?.()).catch(()=>{});
    const confirmedRange=pages.value.trim()||(partLayout?`1-${partLayout.pageCount}`:'');
    const answer=modal.returnValue==='library'?{pages:confirmedRange,pdfMode:'library'}:
      modal.returnValue==='scan'?{pages:confirmedRange,...(notationOnly.checked?{notationOnly:true}:{}),...(submittedPreparation?{scanPreparation:submittedPreparation}:{})}:null;
    canvas.width=canvas.height=preparedCanvas.width=preparedCanvas.height=1;modal.remove();resolveResult(answer);
  },{once:true});
  void(async()=>{
    try{
      const bytes=await fileBytes(file);if(closed)return;
      const info=typeof inspectPdf==='function'?inspectPdf({name:clean(file.name)||'Bron.pdf',bytes,layout:true}).catch(()=>null):null;
      const knownLayout=layoutForPdfBytes(bytes).catch(()=>undefined);
      pdf=await pdfLoader(bytes,{signal:controller.signal});if(closed){await destroy(pdf);return;}
      if(scanPageIndex(1,pdf.numPages)===null)throw Error(`Kies een PDF met één tot ${MAX_PDF_PAGES} pagina’s.`);
      const edition=await knownLayout;if(closed)return;
      if(edition?.pageCount===pdf.numPages)partLayout=edition;
      showPartChoices(partChoices,partLayout);
      layoutPending=Boolean(info);
      layoutReady=Promise.all([info,pdf.getMetadata().catch(()=>null)]).then(([native, pdfMetadata])=>{
        if(closed)return;
        const metadata=native?.pageCount===pdf.numPages?native:pdfMetadata?.info??{};
        modal.querySelector('[data-scan-title]').textContent=clean(metadata.title??metadata.Title)||'Niet vermeld';
        modal.querySelector('[data-scan-author]').textContent=clean(metadata.author??metadata.Author)||'Niet vermeld';
        for(const row of metadata.layout??[])pageLayouts.set(row.page,row);
        showLayout();showSelection();
        let start=1;
        while(pageLayouts.get(start)?.notation==='none')start++;
        if(!partLayout&&start>1&&[...pageLayouts.values()].some(row=>row.page>=start&&row.notation==='likely')){
          suggest.dataset.start=String(start);suggest.textContent=`Voorstel vanaf pagina ${start}`;suggest.hidden=false;
        }
      }).catch(()=>{}).finally(()=>{layoutPending=false;});
      modal.querySelector('[data-scan-count]').textContent=String(pdf.numPages);
      modal.querySelector('[data-scan-page-count]').textContent=`van ${pdf.numPages}`;
      jump.max=String(pdf.numPages);jump.disabled=false;pages.disabled=false;selectAll.disabled=false;selectNone.disabled=false;
      preparationDetails.hidden=!recognitionAvailable;
      ready=true;
      const initial=pageSelection(initialScanRange(initialPages,partLayout,pdf.numPages),pdf.numPages);
      setSelection(initial);setNavigation();await draw(initial.values().next().value-1);
    }catch(error){fail(error);}
  })();
  return result;
}
