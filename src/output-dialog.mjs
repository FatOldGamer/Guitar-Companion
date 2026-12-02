import {renderSheet} from './notation.mjs';
import {scoreToMidi,scoreToXml} from './export.mjs';
import {readPdf,scanCanvasBounds} from './scan-preview.mjs';
import {scoreTheoryBand,scoreTheoryBands} from './score-theory-view.mjs';
import {uiIcon} from './ui-icons.mjs';
import {asciiPitchText} from './project-genre.mjs';

const formats={
  pdf:['PDF','pdf','Afdrukken en delen'],
  xml:['MusicXML','musicxml','Openen in een notatieprogramma'],
  midi:['MIDI','mid','Afspelen of importeren in een muziekprogramma'],
};
const styles={standard:'Standaard',rock:'Rock',acoustic:'Akoestisch',jazz:'Jazz',blues:'Blues',classical:'Klassiek'};

/** Return the selected source pages, in print order, with no duplicates. */
export function selectedOutputPages(input,count){
  if(!Number.isInteger(count)||count<1)throw Error('Deze partij heeft geen pagina’s.');
  const text=String(input??'').trim();
  if(!text)return Array.from({length:count},(_,index)=>index+1);
  const selected=new Set();
  for(const item of text.split(',')){
    const match=/^\s*(\d+)\s*(?:[-–—]\s*(\d+)\s*)?$/.exec(item);
    if(!match)throw Error('Gebruik paginanummers zoals 1, 3–5.');
    const first=Number(match[1]),last=Number(match[2]??match[1]);
    if(first<1||last<first||last>count)throw Error(`Kies pagina’s van 1 tot en met ${count}.`);
    for(let page=first;page<=last;page++)selected.add(page);
  }
  return [...selected].sort((a,b)=>a-b);
}

export function outputFileTitle(title,part){
  const suffix=String(part||'Partij');
  const common=String(title||'Naamloos').trim();
  const joined=common===suffix?common:`${common.slice(0,Math.max(24,97-suffix.length))} – ${suffix}`;
  const sanitized=asciiPitchText(joined).replace(/[<>:"/\\|?*\u0000-\u001f]/g,'-').slice(0,100).replace(/^[. ]+|[. ]+$/g,'');
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(sanitized)?'_'+sanitized:sanitized||'Naamloos';
}

function makePaper({score,settings}){
  const root=document.createElement('div');
  // Pagination measures the DOM. Keep its temporary sheet offscreen until measured.
  root.style.cssText='position:fixed;left:-12000px;top:0;visibility:hidden;pointer-events:none';
  root.setAttribute('aria-hidden','true');
  document.body.append(root);
  try{
    renderSheet(root,score,{...settings,editable:false},settings.printTheory?{
      analysisBands:scoreTheoryBands(score),analysisBand:band=>scoreTheoryBand(band,{editable:false,printable:true}),
    }:{});
  }finally{root.remove();}
  return root;
}

async function printSelected(paper,pages,print){
  const target=document.createElement('div');
  target.className=`score-export-print${paper.classList.contains('landscape')?' landscape':''}`;
  target.setAttribute('aria-hidden','true');
  for(const page of pages)target.append(paper.children[page-1].cloneNode(true));
  document.body.append(target);
  try{return await print();}
  finally{target.remove();}
}

function browserSave(bytes,title,extension){
  const url=URL.createObjectURL(new Blob([bytes]));
  const link=document.createElement('a');link.href=url;link.download=`${title}.${extension}`;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1200);
  return {name:link.download};
}

/** The preview reads the same PDF bytes that are written on confirmation. */
export function openOutputDialog({parts,activeId,title,suggested='pdf',getPart,api,showLayout,onSaved,onClose}){
  const existing=document.querySelector('#output-dialog[open]');
  if(existing){existing.querySelector('[name="format"]').focus();return;}
  const modal=document.createElement('dialog');
  modal.id='output-dialog';
  modal.className='modal score-export';
  modal.setAttribute('aria-labelledby','output-title');
  modal.innerHTML=`<form>
    <header class="score-export-head ui-panel-head"><h2 id="output-title">Exporteren</h2><button type="button" class="button" data-output-close aria-label="Exportvenster sluiten">×</button></header>
    <div class="score-export-body">
      <div class="score-export-options">
        <label for="output-format">Formaat</label><select id="output-format" name="format"></select><p data-output-purpose></p>
        <label for="output-part">Partij</label><select id="output-part" name="part"></select>
        <label hidden data-output-preview-for>Voorvertoning van<select name="previewPart"></select></label>
        <fieldset data-output-pages><legend>Pagina’s</legend>
          <label><input type="radio" name="range" value="all" checked> <span data-output-all>Alle pagina’s</span></label>
          <label><input type="radio" name="range" value="choose"> Pagina’s kiezen</label>
          <label class="score-export-range" hidden data-output-range>Geselecteerde pagina’s <input type="text" name="pages" maxlength="200" placeholder="1, 3–5"></label>
        </fieldset>
        <p data-output-batch-note hidden>Elke partij krijgt een eigen bestand met alle pagina’s.</p>
        <div class="score-export-layout" data-output-layout><strong>Opmaak</strong><span data-output-sheet></span><button type="button" class="button text-button" data-output-edit-layout>Blad aanpassen</button></div>
        <output data-output-name></output>
      </div>
      <section class="score-export-preview" aria-label="Voorvertoning" data-output-preview>
        <div class="score-export-page-nav"><button type="button" class="button" data-output-page="prev" aria-label="Vorige pagina">‹</button><span data-output-page-info>PDF-voorvertoning</span><button type="button" class="button" data-output-page="next" aria-label="Volgende pagina">›</button></div>
        <div class="score-export-page" data-output-image></div>
      </section>
    </div>
    <footer class="score-export-footer"><p data-output-status role="status"></p><div class="ui-dialog-foot"><button type="button" class="button" data-output-cancel>Annuleren</button><button type="submit" class="button primary btn btn-primary" data-output-save disabled>${uiIcon('output')}Exporteer bestand</button></div></footer>
  </form>`;
  const $=selector=>modal.querySelector(selector),form=$('form');
  const {part,format,previewPart,pages}=form.elements;
  for(const [value,[label]] of Object.entries(formats))format.add(new Option(label,value));
  format.value=Object.hasOwn(formats,suggested)?suggested:'pdf';
  for(const [index,row] of parts.entries()){
    part.add(new Option(row.name,String(index)));previewPart.add(new Option(row.name,String(index)));
  }
  if(parts.length>1&&api?.saveSeparateOutputs)part.add(new Option('Alle partijen · aparte bestanden','all'));
  part.value=String(Math.max(0,parts.findIndex(row=>row.id===activeId)));
  previewPart.value=part.value;
  const figure=$('[data-output-image]'),message=$('[data-output-status]'),submit=$('[data-output-save]');
  const previous=$('[data-output-page="prev"]'),next=$('[data-output-page="next"]');
  let revision=0,frame=0,pipeline=Promise.resolve(),saved=false,writing=false,disposed=false,typingTimer;
  let paper=null,documentPdf,renderTask,current,pageNumber=1;
  let pendingDocument;
  const report=(text,error=false)=>{message.textContent=text;message.setAttribute('role',error?'alert':'status');};
  const resetPages=()=>{form.elements.range.value='all';pages.value='';};
  function pageStep(resolved,count){
    const pageLabel=resolved.pages[pageNumber-1];
    $('[data-output-page-info]').textContent=`Voorbeeld · ${pageNumber} van ${count}${pageLabel!==pageNumber?` · bladpagina ${pageLabel}`:''}`;
    previous.disabled=pageNumber<=1;next.disabled=pageNumber>=count;
  }
  async function draw(){
    if(!current||current.kind!=='pdf'||disposed)return;
    const call=++frame,prepared=current;
    const pdf=documentPdf;
    renderTask?.cancel();pageStep(prepared,prepared.pages.length);
    if(!pdf){
      figure.replaceChildren(prepared.paper.children[prepared.pages[pageNumber-1]-1].cloneNode(true));
      return;
    }
    try{
      const page=await pdf.getPage(pageNumber);
      if(disposed||call!==frame)return;
      const natural=page.getViewport({scale:1}),bounds=scanCanvasBounds(natural.width,natural.height,{scale:1.25,maxSide:1300,maxPixels:1_700_000});
      const canvas=document.createElement('canvas');canvas.width=bounds.width;canvas.height=bounds.height;
      canvas.setAttribute('aria-label',`Voorvertoning van PDF-pagina ${prepared.pages[pageNumber-1]}`);
      renderTask=page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport:page.getViewport({scale:bounds.scale})});
      await renderTask.promise;
      if(!disposed&&call===frame)figure.replaceChildren(canvas);
    }catch(error){if(!disposed&&call===frame)report(error.message||'De voorvertoning kon niet worden getoond.',true);}
  }
  async function refreshSelection(job){
    if(disposed||job!==revision)return;
    const kind=format.value,batch=part.value==='all',id=parts[Number(batch?previewPart.value:part.value)]?.id;
    const material=getPart(id);
    const fullTitle=outputFileTitle(title,material.name);
    const isPdf=kind==='pdf',choosePages=isPdf&&!batch&&form.elements.range.value==='choose';
    $('[data-output-purpose]').textContent=formats[kind][2];
    $('[data-output-preview-for]').hidden=!batch||!isPdf;
    $('[data-output-pages]').hidden=!isPdf||batch;
    $('[data-output-range]').hidden=!choosePages;
    $('[data-output-layout]').hidden=!isPdf;
    $('[data-output-preview]').hidden=!isPdf;
    $('[data-output-batch-note]').hidden=!batch;
    $('[data-output-batch-note]').textContent=isPdf?'Elke partij krijgt een eigen PDF met alle pagina’s.':'Elke partij krijgt een eigen bestand.';
    $('[data-output-name]').textContent=batch?`${parts.length} bestanden, bijvoorbeeld ${fullTitle}.${formats[kind][1]}`:`${fullTitle}.${formats[kind][1]}`;
    submit.textContent=batch?`${parts.length} partijen exporteren`:`${material.name} exporteren`;
    if(!isPdf){
      current={kind,batch,id,material,title:fullTitle};
      report('');submit.disabled=false;return;
    }
    const {settings}=material;
    $('[data-output-sheet]').textContent=`${settings.paperSize==='letter'?'Letter':'A4'} · ${settings.orientation==='landscape'?'Liggend':'Staand'} · ${settings.measuresPerLine??4} maten per regel (voorkeur) · ${styles[settings.sheetStyle]??'Standaard'}`;
    // Cache the most recent engraving while reviewing page selections.
    await document.fonts.ready;
    if(disposed||job!==revision)return;
    if(paper?.id!==id)paper={id,root:makePaper(material)};
    const count=paper.root.children.length;
    $('[data-output-all]').textContent=`Alle pagina’s (${count})`;
    if(choosePages&&!pages.value.trim()){report('Vul de gewenste paginanummers in.');return;}
    const chosen=selectedOutputPages(choosePages?pages.value:'',count);
    const bytes=api?.outputPreviewPdf?await printSelected(paper.root,chosen,api.outputPreviewPdf):null;
    if(disposed||job!==revision)return;
    if(bytes){
      pendingDocument=new AbortController();
      const pdf=await readPdf(bytes,{signal:pendingDocument.signal});
      pendingDocument=null;
      if(disposed||job!==revision){await pdf.destroy();return;}
      if(pdf.numPages!==chosen.length){await pdf.destroy();throw Error('Het aantal pagina’s in de uitvoer wijkt af van de voorvertoning.');}
      documentPdf=pdf;
    }
    current={kind,batch,id,material,paper:paper.root,pages:chosen,title:fullTitle,bytes};
    pageNumber=1;
    await draw();
    if(disposed||job!==revision)return;
    submit.disabled=false;
    report(`${chosen.length} ${chosen.length===1?'pagina':'pagina’s'} voor ${material.name}`);
  }
  function refresh(){
    clearTimeout(typingTimer);
    const job=++revision;
    ++frame;renderTask?.cancel();pendingDocument?.abort();
    if(documentPdf){void documentPdf.destroy().catch(()=>{});documentPdf=null;}
    current=null;figure.replaceChildren();submit.disabled=true;previous.disabled=next.disabled=true;
    $('[data-output-page-info]').textContent='PDF-voorvertoning';
    report(format.value==='pdf'?'Voorvertoning voorbereiden…':'');
    pipeline=pipeline.then(()=>refreshSelection(job)).catch(error=>{
      if(!disposed&&job===revision)report(error.message||'De uitvoer kon niet worden voorbereid.',true);
    });
  }
  form.addEventListener('change',event=>{
    if(event.target===part||event.target===format)resetPages();
    if(event.target===part&&part.value!=='all')previewPart.value=part.value;
    refresh();
  });
  pages.addEventListener('input',()=>{
    clearTimeout(typingTimer);
    submit.disabled=true;
    typingTimer=setTimeout(refresh,220);
  });
  previous.addEventListener('click',()=>{if(pageNumber>1){pageNumber--;void draw();}});
  next.addEventListener('click',()=>{if(pageNumber<current?.pages.length){pageNumber++;void draw();}});
  const quit=()=>{if(!writing)modal.close();};
  $('[data-output-close]').addEventListener('click',quit);
  $('[data-output-cancel]').addEventListener('click',quit);
  modal.addEventListener('cancel',event=>{if(writing)event.preventDefault();});
  $('[data-output-edit-layout]').addEventListener('click',()=>{
    if(writing)return;
    const id=parts[Number(part.value==='all'?previewPart.value:part.value)]?.id;
    modal.close();showLayout?.(id);
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(writing||disposed||!current||submit.disabled)return;
    if(current.kind==='pdf'&&!current.batch&&form.elements.range.value==='choose'){
      try{
        const chosen=selectedOutputPages(pages.value,current.paper.children.length);
        if(chosen.join()!==current.pages.join()){refresh();return;}
      }catch(error){report(error.message,true);return;}
    }
    writing=true;submit.disabled=true;
    for(const input of form.querySelectorAll('input, select, button'))input.disabled=true;
    const {kind,batch}=current;
    const encode=material=>kind==='xml'?scoreToXml(material.score):scoreToMidi(material.score);
    report('Export voorbereiden…');
    try{
      let result;
      if(batch){
        const entries=[];
        for(const row of parts){
          const material=getPart(row.id);
          const bytes=kind!=='pdf'?encode(material):row.id===current.id?current.bytes:await (async()=>{
            const root=makePaper(material);
            return printSelected(root,selectedOutputPages('',root.children.length),api.outputPreviewPdf);
          })();
          entries.push({title:outputFileTitle(title,material.name),bytes});
        }
        result=await api.saveSeparateOutputs({kind,entries});
      }else if(kind==='pdf'&&!current.bytes){
        await printSelected(current.paper,current.pages,()=>window.print());
        result={files:[]};
      }else{
        const bytes=kind==='pdf'?current.bytes:encode(current.material);
        const file=api?await api.save({kind,title:current.title,bytes}):browserSave(bytes,current.title,formats[kind][1]);
        result={canceled:file?.canceled,files:file?.canceled?[]:[file]};
      }
      if(result.canceled){report('Opslag geannuleerd. Je kunt het opnieuw proberen.');return;}
      saved=true;modal.close();onSaved?.(result.files,formats[kind][0],result.error);
    }catch(error){report(error.message||'Het bestand kon niet worden opgeslagen.',true);}
    finally{
      writing=false;
      for(const input of form.querySelectorAll('input, select, button'))input.disabled=false;
      if(current?.kind==='pdf')pageStep(current,current.pages.length);
      submit.disabled=false;
    }
  });
  modal.addEventListener('close',()=>{
    disposed=true;clearTimeout(typingTimer);++revision;++frame;renderTask?.cancel();pendingDocument?.abort();void documentPdf?.destroy().catch(()=>{});
    modal.remove();onClose?.(saved);
  },{once:true});
  document.body.append(modal);modal.showModal();refresh();
  return modal;
}
