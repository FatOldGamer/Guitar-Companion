'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

async function checkPartTabs({wc, click, until, evalJs, screenshot, action}){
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
    return {tabs:snapshots,switched};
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

async function checkScanReview({click,until,evalJs,screenshot,action,station,dialog,output}){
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
    await until('Boolean(document.querySelector("#workspace[data-station]"))','Het herkende blad opent');
    assert.ok(await evalJs('!document.querySelector('+JSON.stringify(consent)+')'),'De opslagvraag verschijnt één keer.');
    await station('sources');
    await until('Boolean(document.querySelector("[data-d5-original-rendered]"))','Originele Amazing Grace-PDF naast de herkende partij',24000);
    const issue='.d5-source-issues '+action('d5-source:measure:3');
    await until('Boolean(document.querySelector('+JSON.stringify(issue)+'))','Maat 4 staat bij Twijfelmaten');
    const evidence=await evalJs('document.querySelector('+JSON.stringify(issue)+').textContent.trim().replace(/ +/g," ")');
    await click(issue);
    await until('document.querySelector('+JSON.stringify(issue)+')?.getAttribute("aria-current")==="true"','Selectie springt naar maat 4');
    await screenshot('d8-twijfelmaat-amazing-grace');
    return {beforeRecognition:true,cancelledWithoutRecognition:true,originalRendered:true,evidence};
  }finally{
    await evalJs('window.d6ScanUnsubscribe?.();true').catch(()=>{});
  }
}

module.exports={checkPartTabs,checkChordLayout,checkOutputLayout,checkScaleLabels,checkScanReview};
