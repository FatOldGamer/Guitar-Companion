'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

async function checkEnsembleMixer({click,key,until,evalJs,screenshot,station}){
  await station('practice');
  const row='#tool-panel [data-mixer-row]:first-child';
  await until('document.querySelectorAll("#tool-panel [data-mixer-row]").length===4','De mixer heeft vier instrumenten');
  const volume=row+' input[data-mix-field="volume"]';
  const mute=row+' [data-action^="mix-mute:"]';
  await click(volume);
  await key('End','End',35);
  await until('document.querySelector('+JSON.stringify(volume)+')?.getAttribute("aria-valuetext")==="200%"','De schuifregelaar past het partijvolume aan');
  await click(mute);
  await until('document.querySelector('+JSON.stringify(mute)+')?.getAttribute("aria-pressed")==="true"','Eén instrument staat gedempt');
  assert.equal(await evalJs('document.querySelectorAll("#tool-panel [data-mixer-row][data-muted]").length'),1);
  assert.equal(await evalJs('document.querySelector("#ensemble-view").hidden'),false);
  await screenshot('d7-mixer-vier-partijen');
  await click(mute);
  await until('document.querySelector('+JSON.stringify(mute)+')?.getAttribute("aria-pressed")==="false"','Instrument is weer hoorbaar');
  const solo=row+' [data-action^="mix-solo:"]';
  await click(solo);
  await until('document.querySelectorAll("#tool-panel [data-mixer-row][data-muted]").length===3','Solo dempt de drie overige partijen');
  await click(solo);
  await until('document.querySelectorAll("#tool-panel [data-mixer-row][data-muted]").length===0','Na solo zijn alle partijen weer hoorbaar');
  const fits=await evalJs('(()=>{const panel=document.querySelector(".workspace-tools");return panel.scrollWidth<=panel.clientWidth+1;})()');
  assert.ok(fits,'Langere partijnamen houden de mixer binnen het paneel.');
  return {rows:4,volume:'200%',individualMute:true,solo:true,ensembleVisible:true};
}

async function checkPartTabs(controls,{testMixer=false}={}){
  const {wc,click,until,evalJs,screenshot,action}=controls;
  await wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width:1120,height:800,deviceScaleFactor:1,mobile:false});
  const tabs='#part-tabs [role=tablist]';
  const layout=()=>evalJs(`(()=>{
    const list=document.querySelector('${tabs}'), tab=list.querySelector('[data-current-part]');
    const viewport=list.getBoundingClientRect(), selected=tab.getBoundingClientRect();
    const fixed=document.querySelector('#part-tabs .part-tab-actions').getBoundingClientRect();
    return {name:tab.textContent.trim(),count:list.querySelectorAll('[role=tab]').length,levels:list.querySelectorAll('[data-action^="mix-"]').length,
      overflow:list.scrollWidth>list.clientWidth,scroll:list.scrollLeft,fixed:fixed.left>=viewport.right-1&&fixed.right<=innerWidth,
      visible:selected.left>=viewport.left-1&&selected.right<=viewport.right+1};
  })()`);
  try{
    const snapshots=[];
    for(let i=2;i<=4;i++){
      await click('#part-tabs '+action('part-add'));
      const name='Klassieke gitaar '+i+' · tweede begeleidingslijn';
      await until('Boolean(document.querySelector("dialog[open] [name=partName]"))','Naam van de instrumentpartij');
      await evalJs(`document.querySelector('dialog[open] [name=partName]').value=${JSON.stringify(name)};true`);
      await click('dialog[open] [value=apply]');
      await until(`document.querySelectorAll('${tabs} [role=tab]').length===${i}`,'Instrumentpartij toegevoegd');
      const state=await layout();
      assert.equal(state.name,name);
      assert.ok(state.fixed&&state.visible,JSON.stringify(state));
      if(i>=3)assert.equal(state.levels,0);
      snapshots.push(state);
    }
    assert.ok(snapshots.at(-1).overflow&&snapshots.at(-1).scroll>0,'De actieve vierde partij scrolt zichtbaar naar voren.');
    await screenshot('d1-d3-partijbalk');
    await click('#part-tabs '+action('parts-manager'));
    await until('Boolean(document.querySelector("dialog[open]"))','Partijen en bronbestanden opent');
    await click('dialog[open] [value^="switch:"]');
    const switched=await layout();
    assert.ok(switched.visible&&switched.name==='Gitaar 1',JSON.stringify(switched));
    await click('#part-tabs '+action('ensemble-view'));
    await until('document.querySelector("#ensemble-view:not([hidden])")?.querySelector(".ensemble-system")','Alle partijen staan onder elkaar');
    const mixer=testMixer?await checkEnsembleMixer(controls):undefined;
    return {tabs:snapshots,switched,mixer};
  }finally{
    await wc.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');
  }
}

async function checkChordLayout({evalJs,screenshot},compact=false){
  const layout=await evalJs(`(()=>{
    const content=document.querySelector('#d5-workspace-content'), center=content.parentElement, sheet=document.querySelector('#music-sheet');
    const neck=content.querySelector('svg.d5-neck'), grip=content.querySelector('.d5-chord-grip');
    const a=neck?.getBoundingClientRect(),b=grip?.getBoundingClientRect(), c=content.getBoundingClientRect();
    return {sheet:sheet.getBoundingClientRect().height, center:center.clientHeight, nextTo:a&&b&&b.left>=a.right-2,
      neckUnclipped:a&&a.bottom<=c.bottom+1,strings:[...neck?.querySelectorAll('.d5-neck-string')??[]]
        .sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top).map(n=>n.textContent)};
  })()`);
  const minimum=compact?Math.max(180,layout.center*.36):layout.center*.44;
  assert.ok(layout.sheet>=minimum&&layout.nextTo&&layout.neckUnclipped,JSON.stringify(layout));
  assert.deepEqual(layout.strings,['1','2','3','4','5','6']);
  await screenshot(compact?'d4-d5-akkoorden-smal':'d4-d5-akkoorden');
  return layout;
}

async function checkChordScoreInView({evalJs,until,screenshot}, screenshotName='d7-noten-en-tab'){
  const layout=`(()=>{
    const stage=document.querySelector('#d5-workspace-content .d5-chord-stage');
    const part=document.querySelector('#sheet .music-bar[data-measure-index="'+stage.dataset.scoreMeasure+'"]');
    const system=part?.closest('.music-line');
    if(!system)return null;
    const paper=document.querySelector('#paper-view').getBoundingClientRect();
    const staff=[...system.querySelectorAll('.engraving.staff > svg')];
    const tab=[...system.querySelectorAll('.engraving.tab > svg')];
    const lanes=[...staff,...tab].map(el=>el.getBoundingClientRect());
    const buttons=[...document.querySelectorAll('.d5-chord-card-tools button')];
    const aligned=buttons.map(el=>el.getBoundingClientRect());
    return {staff:staff.length,tab:tab.length,visible:lanes.every(({top,bottom})=>top>=paper.top-2&&bottom<=paper.bottom+2),
      zoom:document.querySelector('#zoom').value,aligned:aligned.length===2&&aligned.every(rect=>Math.abs(aligned[0].top-rect.top)<2&&Math.abs(aligned[0].height-rect.height)<2)&&buttons.every(button=>button.title&&button.getAttribute('aria-label')&&button.querySelector('svg'))};
  })()`;
  await until(`(()=>{const row=${layout};return row?.staff&&row.tab&&row.visible;})()`,'Notenbalk en TAB staan samen in beeld');
  const result=await evalJs(layout);
  assert.ok(result.aligned,JSON.stringify(result));
  assert.equal(result.zoom,'fit');
  await screenshot(screenshotName);
  return result;
}

async function checkOutputLayout({click,until,evalJs,screenshot},screenshotName='d6-d7-uitvoer'){
  const result=await evalJs(`(()=>{
    const rail=document.querySelector('[data-d5-output-pages]'), view=document.querySelector('#paper-view');
    const a=rail.getBoundingClientRect(),b=view.getBoundingClientRect();
    const messages=[...document.querySelectorAll('.d5-export-tile small')].map(node=>{
      const text=node.firstChild, word=/[^ ]+/g;
      return [...text.data.matchAll(word)].every(match=>{
        const segment=document.createRange();segment.setStart(text,match.index);segment.setEnd(text,match.index+match[0].length);
        return segment.getClientRects().length===1;
      });
    });
    return {railWidth:a.width,left:a.right<=b.left+1,top:Math.abs(a.top-b.top),previewHeight:b.height,wordBoundaries:messages.every(Boolean)&&messages.length>=4};
  })()`);
  assert.ok(result.railWidth>20&&result.left&&result.top<80&&result.previewHeight>320&&result.wordBoundaries,JSON.stringify(result));
  const second='[data-d5-output-pages] [data-action="d5-output-page:2"]';
  if(await evalJs('Boolean(document.querySelector('+JSON.stringify(second)+'))')){
    await click(second);
    await until('document.querySelector('+JSON.stringify(second)+')?.getAttribute("aria-current")==="page"','De miniatuur bladert naar pagina 2');
    result.pageNavigation=true;
  }
  await screenshot(screenshotName);
  return result;
}

async function checkScaleLabels({evalJs}){
  const labels=await evalJs(`[...document.querySelectorAll('#tool-panel [data-action^="tempo-percent:"]')].map(button=>({
    value:button.dataset.action.split(':')[1],label:button.textContent.trim()
  }))`);
  assert.ok(labels.length>=4);
  assert.ok(labels.every(({label,value})=>label===value+'%'),JSON.stringify(labels));
  return {labels:labels.map(row=>row.label)};
}

async function checkLinkedSource({wc,click,evalJs,until,action,screenshot}, issue){
  const marker='[data-d5-source-marker]:not([hidden])';
  const highlight=index=>`#sheet .music-bar[data-measure-index="${index}"][data-d5-source-selected]`;
  const original=page=>`[data-d5-source-original] canvas[data-d5-original-rendered="${page}"]`;
  const matched='[data-d5-source-match]';
  const query=selector=>'document.querySelector('+JSON.stringify(selector)+')';
  await until(query(issue)+'?.getAttribute("aria-current")==="true"&&Boolean('+query(highlight(3))+')','De eerste twijfelmaat wordt automatisch geselecteerd en uitgelicht');
  await until(query(matched)+'?.textContent.includes("Maat 4 · bronpagina 1")','De originele bronpagina hoort bij maat 4');
  assert.equal(await evalJs('Boolean('+query(marker)+')'),false);
  await screenshot('d7-eerste-twijfelmaat');
  await click('[data-d5-source-point]');
  const points=await evalJs(`(()=>{
    const r=document.querySelector('[data-d5-source-original] canvas[data-d5-marking]').getBoundingClientRect();
    return [[.057,.38],[.34,.59]].map(([x,y])=>({x:r.left+r.width*x,y:r.top+r.height*y}));
  })()`);
  for(const [type,buttons,point] of [['mousePressed',1,points[0]],['mouseMoved',1,points[1]],['mouseReleased',0,points[1]]]){
    await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type,buttons,button:type==='mouseMoved'?'none':'left',clickCount:1,...point});
  }
  await until('Boolean('+query(marker)+')&&'+query(matched)+'?.textContent.includes("zelf aangewezen")','De handmatig aangewezen bronmaat krijgt een kader');
  const markWidth=await evalJs(query(marker)+'.getBoundingClientRect().width');
  assert.ok(markWidth>35);
  await screenshot('d7-twijfelmaat-op-beide-bladen');

  await click('.d5-source-issues '+action('d5-source:measure:18'));
  await until('Boolean('+query(highlight(18))+')&&Boolean('+query(original(2))+')','Maat 19 opent de tweede originele bronpagina');
  assert.equal(await evalJs('Boolean('+query(marker)+')'),false);
  await click(issue);
  await until('Boolean('+query(highlight(3))+')&&Boolean('+query(original(1))+')&&Boolean('+query(marker)+')','De aanwijzing keert terug bij dezelfde bronmaat');
  return {firstMeasure:4,linkedOriginalPage:1,switchedOriginalPage:2,manualMarkerRestored:true};
}

async function checkChordReviewAndParts({click,until,evalJs,screenshot,action,station}){
  await until('document.querySelector("[data-d5-source-measure-count]")?.textContent.includes("13 maten")&&document.querySelector("[data-d5-source-measure-count]").textContent.includes("21 maten")','De bron en herkenning tonen verschillende maatgetallen');
  const installedWrongChordComparison=await evalJs('Boolean(document.querySelector(".d5-source-issues")?.textContent.match(/Gedrukte maat .* heeft /u))');
  assert.equal(installedWrongChordComparison,false,'De vergelijking wijst geen gedrukte akkoorden toe aan verkeerd uitgelijnde maten.');
  await screenshot('d13-akkoordcontrole');
  await click('.d5-source-issues '+action('d5-source:measure:3'));
  await click('#tool-panel '+action('d5-source:checked:3'));
  const reviewStatus=()=>evalJs('document.querySelector(".d5-source-progress")?.textContent.trim()??""');
  const before=await reviewStatus();
  assert.match(before,/1 van 21 maten bekeken/);
  const current=await evalJs('document.querySelector("#part-tabs [data-current-part]")?.dataset.action');
  await click('#part-tabs '+action('part-add'));
  await until('Boolean(document.querySelector("dialog[open] [name=partName]"))','Naam van de extra partij');
  await evalJs(`document.querySelector('dialog[open] [name=partName]').value='Klassieke gitaar · lange begeleidingslijn';true`);
  await click('dialog[open] [value=apply]');
  await until('document.querySelectorAll("#part-tabs [role=tab]").length===3','De extra partij is toegevoegd');
  assert.equal(await evalJs('document.querySelector("#workspace").dataset.station'),'sources');
  assert.equal(await evalJs('document.querySelector("#part-tabs [data-current-part]")?.dataset.action'),current);
  assert.equal(await reviewStatus(),before);
  assert.ok(await evalJs('Boolean(document.querySelector("[data-d5-source-marker]:not([hidden])"))'),'De eerder aangewezen bronmaat blijft zichtbaar.');
  await screenshot('d16-controle-behouden');
  await click('#part-tabs '+action('ensemble-view'));
  await station('practice');
  await until('document.querySelectorAll("#tool-panel .mixer-row").length===3&&document.querySelectorAll("#ensemble-view .ensemble-track-name").length>=3','De drie partijen staan in de mixer en de partijkolom');
  const names=await evalJs(`(()=>{
    const mixer=[...document.querySelectorAll('#tool-panel .mixer-row-heading strong')].map(el=>el.textContent);
    const tracks=[...document.querySelectorAll('#ensemble-view .ensemble-track-name')].slice(0,3).map(el=>el.title);
    const word=[...document.querySelectorAll('#ensemble-view .ensemble-track-word')].find(el=>el.textContent==='begeleidingslijn');
    if(!word)return {mixer,tracks,wordKept:false};
    const style=getComputedStyle(word),box=word.getBoundingClientRect(),lineHeight=parseFloat(style.lineHeight);
    return {mixer,tracks,wordKept:style.whiteSpace==='nowrap'&&style.textOverflow==='ellipsis'&&box.height<=lineHeight+1&&box.width<=word.parentElement.clientWidth+1};
  })()`);
  assert.deepEqual(names.mixer.slice(0,2),['Voice · 1','Voice · 2']);
  assert.deepEqual(names.tracks,names.mixer);
  assert.ok(names.wordKept,JSON.stringify(names));
  await screenshot('d14-d15-partijnamen');
  return {unmatchedGridNotCompared:true,printedMeasures:13,recognizedMeasures:21,checkedCountPreserved:1,sourcePartPreserved:true,...names};
}

async function checkScanReview(controls,{liveFollowup=false,latestFollowup=false}={}){
  const {click,until,evalJs,screenshot,action,station,dialog,output}=controls;
  const source=process.env.GC_D6_SCAN_PDF;
  assert.ok(source,'De Windows-proef heeft de Amazing Grace-PDF nodig.');
  const copy=path.join(output,path.basename(source));
  await fs.copyFile(source,copy);
  dialog.showOpenDialog=async()=>({canceled:false,filePaths:[copy]});
  await evalJs(`window.d6ScanProgress=[];window.d6ScanUnsubscribe=guitarist.onRecognitionProgress(value=>window.d6ScanProgress.push(value));true`);
  const consent='dialog[open] [value=open]';
  const cancelled=()=>evalJs('window.d6ScanProgress.length===0');
  async function startScan(){
    await click(action('d5-project-menu'));
    await click('dialog[open] [value=open-project]');
    await until('document.querySelector(".scan-preview [value=scan]")?.disabled===false','Origineel en paginakeuze zichtbaar');
    await until('document.querySelector("[data-scan-layout]")?.hidden===false','De PDF-voorcontrole is klaar');
    const separateTab='.scan-preview [name=notationOnly]';
    if(await evalJs(`document.querySelector(${JSON.stringify(separateTab)})?.checked`))await click(separateTab);
    await click('.scan-preview [value=scan]');
    await until('Boolean(document.querySelector('+JSON.stringify(consent)+'))','Keuze voor onbewaarde wijzigingen vóór herkenning');
    assert.ok(await cancelled(),'Herkenning mag nog geen startmelding hebben verstuurd.');
  }
  try{
    await startScan();
    await screenshot('d9-voor-de-herkenning');
    await click('dialog[open] [value=cancel]');
    await until('!document.querySelector("dialog[open]")&&document.querySelector("#project-state")?.textContent.includes("Niet opgeslagen")','Annuleren bewaart het huidige werk');
    assert.ok(await cancelled());
    await startScan();
    await click(consent);
    await until('window.d6ScanProgress.some(event=>event.state==="completed")','Audiveris voltooit herkenning van Amazing Grace',240000);
    await until('Boolean(document.querySelector(".part-card"))||/amazing.?grace/i.test(document.querySelector(".workspace-title h1")?.textContent??"")','De herkende partij is beschikbaar');
    if(await evalJs('Boolean(document.querySelector(".part-card"))'))await click('.part-card:not(:disabled)');
    await until('Boolean(document.querySelector("#workspace[data-station=sources]"))','De import opent rechtstreeks in Twijfelmaten');
    assert.ok(await evalJs('!document.querySelector('+JSON.stringify(consent)+')'),'De opslagvraag verschijnt één keer.');
    await until('Boolean(document.querySelector("[data-d5-original-rendered]"))','Originele Amazing Grace-PDF naast de herkende partij',24000);
    const issue='.d5-source-issues '+action('d5-source:measure:3');
    await until('Boolean(document.querySelector('+JSON.stringify(issue)+'))','Maat 4 staat bij Twijfelmaten');
    const evidence=await evalJs('document.querySelector('+JSON.stringify(issue)+').textContent.trim().replace(/ +/g," ")');
    let followup;
    if(liveFollowup)followup=await checkLinkedSource(controls,issue);
    else {
      await click(issue);
      await until('document.querySelector('+JSON.stringify(issue)+')?.getAttribute("aria-current")==="true"','Selectie springt naar maat 4');
    }
    await screenshot('d8-twijfelmaat-amazing-grace');
    const latest=latestFollowup?await checkChordReviewAndParts(controls):undefined;
    const deferred=latestFollowup?await checkDeferredReview(controls):undefined;
    return {beforeRecognition:true,cancelledWithoutRecognition:true,originalRendered:true,reviewOpenedAutomatically:true,evidence,followup,latest,deferred};
  }finally{
    await evalJs('window.d6ScanUnsubscribe?.();true').catch(()=>{});
  }
}

async function checkDeferredReview({click,until,evalJs,screenshot,action,station,dialog,output}){
  const tab=index=>`#part-tabs [role="tab"]:nth-of-type(${index})`;
  const part=index=>`#part-tabs [role="tab"]:nth-of-type(${index})[data-current-part]`;
  const activeTab=()=>evalJs('document.querySelector("#part-tabs [data-current-part]").dataset.action');
  const deferredButton='#tool-panel [data-action^="d5-source:later:"]';
  const anyMark='Boolean(document.querySelector("#sheet [data-d5-source-later]"))';
  await station('sources');
  await click(tab(2));
  await until(`Boolean(document.querySelector(${JSON.stringify(part(2))}))`,'Partij 2 staat in broncontrole');
  const row=await activeTab();
  // The preceding probe confirmed measure 4. Select another open issue
  // before requesting a deferred review in the same part.
  await click('.d5-source-issues [data-action^="d5-source:measure:"]');
  await until(`Boolean(document.querySelector(${JSON.stringify(deferredButton)}))`,'Markeer voor later is beschikbaar');
  const mark=await evalJs(`Number(document.querySelector(${JSON.stringify(deferredButton)}).dataset.action.split(":").at(-1))`);
  await click(deferredButton);
  await until(anyMark,'De maat heeft een zichtbare markering voor later');
  const marked=`#sheet .music-bar[data-measure-index="${mark}"][data-d5-source-later]`;
  assert.ok(await evalJs(`Boolean(document.querySelector(${JSON.stringify(marked)}))`));
  await click(tab(1));
  await until(`Boolean(document.querySelector(${JSON.stringify(part(1))}))`,'Partij 1 is actief');
  assert.equal(await evalJs(anyMark),false,'Partij 1 neemt geen markering van partij 2 over.');
  await click(tab(2));
  await until(anyMark,'De markering komt terug bij partij 2');
  await click('#part-tabs '+action('part-add'));
  await until('Boolean(document.querySelector("dialog[open] [name=partName]"))','Een nieuw instrument kan worden toegevoegd');
  await click('dialog[open] [value=apply]');
  await until('document.querySelectorAll("#part-tabs [role=tab]").length===4','De vierde partij is toegevoegd');
  assert.equal(await activeTab(),row);
  assert.ok(await evalJs(anyMark),'Partij toevoegen wist de markering niet.');
  const projectFile=path.join(output,'twijfelmaten-per-partij.guitarist');
  const previousSave=dialog.showSaveDialog,previousOpen=dialog.showOpenDialog;
  try{
    dialog.showSaveDialog=async()=>({canceled:false,filePath:projectFile});
    await click(action('save-project'));
    await until('document.querySelector("#project-state")?.textContent.trim()==="Opgeslagen"','De broncontrole wordt opgeslagen');
    const saved=JSON.parse(await fs.readFile(projectFile,'utf8'));
    assert.ok(saved.partStates[saved.partId].settings.sourceReview.marks.some(mark=>mark.status==='later'));
    await click(tab(1));
    await until(`Boolean(document.querySelector(${JSON.stringify(part(1))}))&&!${anyMark}`,'Partij 1 staat zonder de opgeslagen markering in beeld');
    dialog.showOpenDialog=async()=>({canceled:false,filePaths:[projectFile]});
    await click(action('d5-project-menu'));
    await click('dialog[open] [value=open-project]');
    await until(`Boolean(document.querySelector(${JSON.stringify(part(2))}))&&${anyMark}`,'De opgeslagen markering staat na heropenen op het blad van partij 2');
    await station('sources');
    await click('.d5-source-issues '+action(`d5-source:measure:${mark}`));
    await screenshot('d37-twijfelmaat-voor-later');
    await click('#tool-panel '+action(`d5-source:checked:${mark}`));
    await until(`!${anyMark}`,'Klopt zo verwijdert de uitgestelde markering');
    return {partId:saved.partId,measure:mark+1,partIsolation:true,keptOnPartAdd:true,keptOnReopen:true,confirmed:true};
  }finally{
    dialog.showSaveDialog=previousSave;dialog.showOpenDialog=previousOpen;
  }
}

module.exports={checkPartTabs,checkChordLayout,checkChordScoreInView,checkOutputLayout,checkScaleLabels,checkScanReview};
