'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { controls, fixture, probeTitle } = require('./audit-d9.cjs');

const viewport = [1424, 921];
const families = ['Groene koppen', 'Warme aardetinten'];
const themes = ['light', 'dark', 'contrast'];

// Change only a colour that is actually computed on a visible element in this state.
function applyVisiblePaint(rows) {
  const applied = [];
  const matchedElements = new Set();
  const saved = new Map();
  const rgbPattern = /rgba?\([^)]*\)|#[\da-f]{6}(?:[\da-f]{2})?\b/gi;
  const normalize = (colour) => {
    if (colour[0] === '#') return colour.toLowerCase();
    const channels = colour.match(/[\d.]+/g)?.map(Number) ?? [];
    if (channels.length < 3) return '';
    if (channels.length > 3 && channels[3] < 1) channels[3] *= 255;
    else channels.length = 3;
    return '#' + channels.map((part) => Math.round(part).toString(16).padStart(2, '0')).join('');
  };
  const properties = (property) => {
    if (property === 'background') return ['background-color', 'background-image'];
    if (/^border(?:\b|$)/u.test(property) && !property.endsWith('color')) {
      if (property === 'border' || property === 'border-block' || property === 'border-inline')
        return ['top','right','bottom','left'].map((side) => `border-${side}-color`);
      if (/^border-(top|right|bottom|left)$/u.test(property)) return [property+'-color'];
    }
    if (property === 'outline') return ['outline-color'];
    if (property.startsWith('--')) return [];
    return [property];
  };
  const luminance = (hex) => {
    const linear = hex.slice(1).match(/[\da-f]{2}/gi).slice(0,3).map((part) => {
      const channel=parseInt(part,16)/255;
      return channel<=0.04045?channel/12.92:((channel+0.055)/1.055)**2.4;
    });
    return linear[0]*0.2126+linear[1]*0.7152+linear[2]*0.0722;
  };
  const foregroundContrast = (element, foreground) => {
    for(let node=element;node;node=node.parentElement){
      const background=normalize(getComputedStyle(node).backgroundColor);
      if(background.length===7){
        const values=[luminance(background),luminance(foreground)].sort((a,b)=>a-b);
        return {background,contrast:(values[1]+0.05)/(values[0]+0.05)};
      }
    }
    return {};
  };
  for(const row of rows) {
    let nodes;
    try { nodes=document.querySelectorAll(row.selector); } catch { continue; }
    for (const element of nodes) {
      if(!element.checkVisibility({checkVisibilityCSS:true,contentVisibilityAuto:true})||!element.style) continue;
      if(element.closest('dialog:not([open])')) continue;
      const topDialog=[...document.querySelectorAll('dialog[open]')].at(-1);
      if(topDialog&&!topDialog.contains(element)) continue;
      const bounds=element.getBoundingClientRect();
      if(bounds.width<=1 || bounds.height<=1 || bounds.right<=0 || bounds.left>=innerWidth || bounds.bottom<=0 || bounds.top>=innerHeight) continue;
      matchedElements.add(row.id);
      const propertyUpdates=[];
      for(const property of properties(row.property)) {
        const style=getComputedStyle(element);
        if(property.startsWith('border-')&&property.endsWith('-color')&&parseFloat(style.getPropertyValue(property.replace('-color','-width')))===0)continue;
        if(property==='outline-color'&&parseFloat(style.outlineWidth)===0)continue;
        const original=style.getPropertyValue(property);
        const replacement=original.replace(rgbPattern, (match)=>normalize(match)===row.colour?row.to:match);
        if(replacement!==original)propertyUpdates.push({ property, original, replacement });
      }
      if(!propertyUpdates.length) continue;
      if(!saved.has(element))saved.set(element,element.getAttribute('style'));
      for (const {property,replacement} of propertyUpdates) element.style.setProperty(property,replacement,'important');
      applied.push({id:row.id,file:row.file,line:row.line,selector:row.selector,element:element.localName,
        text:element.textContent.trim().replace(/\s+/gu,' ').slice(0,100),from:row.colour,to:row.to,properties:propertyUpdates.map(v=>v.property),
        ...(row.property==='color'?foregroundContrast(element,row.to):{}),
        bounds:[Math.floor(bounds.x),Math.floor(bounds.y),Math.ceil(bounds.right),Math.ceil(bounds.bottom)]});
    }
  }
  window.d31RestorePaint=()=>{for(const [el,style] of saved) {if(style===null)el.removeAttribute('style');else el.setAttribute('style',style);}};
  return {applied,matchedIds:[...matchedElements]};
}

function paintedDifference(before, after, targets) {
  const [width,height]=viewport;
  const a=before.toBitmap(), b=after.toBitmap();
  assert.equal(a.length,width*height*4);
  assert.equal(a.length,b.length);
  for(const item of targets){
    const [left,top,right,bottom]=item.bounds;
    let different=0;
    for(let y=Math.max(top,0);y<Math.min(bottom,height);y++)for(let x=Math.max(left,0);x<Math.min(right,width);x++){
      const pos=(y*width+x)*4;
      if(a.readUInt32LE(pos)!==b.readUInt32LE(pos))different++;
    }
    item.changedPixelsAtElement=different;
  }
  return targets.filter(item=>item.changedPixelsAtElement>1);
}

async function collectPair(c, output, theme, view, family, rows) {
  await c.frame();
  const before=await c.wc.capturePage();
  assert.deepEqual(Object.values(before.getSize()),viewport);
  const {applied:changed,matchedIds}=await c.read(`(${applyVisiblePaint})(${JSON.stringify(rows)})`);
  try {
    if(!changed.length)return {theme,view,family,applied:0,painted:0,matchedIds,examples:[]};
    await c.frame();
    const after=await c.wc.capturePage();
    assert.deepEqual(Object.values(after.getSize()),viewport);
    const compared=paintedDifference(before,after,changed);
    if(family===families[0]) for(const item of compared) {
      if(item.properties.includes('color'))assert.ok(item.contrast>=4.5,JSON.stringify(item));
    }
    const result={theme,view,family,applied:changed.length,painted:compared.length,matchedIds,examples:compared};
    if(!compared.length)return result;
    const stem=`${theme}-${view}-${family===families[0]?'koppen':'aardetinten'}`;
    result.before=stem+'-voor.png'; result.after=stem+'-na.png';
    await Promise.all([fs.writeFile(path.join(output,result.before),before.toPNG()),fs.writeFile(path.join(output,result.after),after.toPNG())]);
    return result;
  } finally { await c.read('window.d31RestorePaint?.(); delete window.d31RestorePaint'); await c.frame(); }
}

async function chooseTheme(c, theme) {
  await c.click(c.actions('d5-settings'));
  await c.read(`(() => {const field=document.querySelector('dialog[open] [name=interfaceTheme]'); field.value=${JSON.stringify(theme)}; field.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await c.until(`document.documentElement.dataset.interfaceTheme===${JSON.stringify(theme)}`, 'Thema gewijzigd');
  await c.click('dialog[open] [value=cancel]');
}

const catalogTitle='Etude uit de kleurproef';
const catalogScore=`<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0"><work><work-title>${catalogTitle}</work-title></work>
<part-list><score-part id="P1"><part-name>Gitaar</part-name><midi-instrument id="P1-I1"><midi-program>25</midi-program></midi-instrument></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
<note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>`;

async function searchFixture(c, snapshot) {
  const network=globalThis.fetch;
  try {
    globalThis.fetch=async (url)=>{
      const address=new URL(url);
      if(address.origin!=='https://archive.org')throw Error('Alleen de lokale testcatalogus is beschikbaar');
      if(address.pathname==='/advancedsearch.php')return Response.json({response:{numFound:1,docs:[{identifier:'d31-kleurbron'}]}});
      if(address.pathname==='/metadata/d31-kleurbron')return Response.json({metadata:{title:catalogTitle},files:[{name:'gitaar.musicxml',source:'original',size:Buffer.byteLength(catalogScore)}]});
      if(address.pathname==='/download/d31-kleurbron/gitaar.musicxml')return new Response(catalogScore);
      throw Error('Onverwacht cataloguspad: '+address.pathname);
    };
    await c.read(`(() => {const title=document.querySelector('#search-title');title.value=${JSON.stringify(catalogTitle)};title.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#search-form').requestSubmit();})()`);
    await c.until(`Boolean(${c.get(c.actions('edition:0'))})`,'Zoekresultaat uit het testregister');
    await snapshot('zoekresultaat');
    await c.click(c.actions('edition:0'));
    await c.until(`Boolean(${c.get(c.actions('part:0'))})`,'Bron- of partijselectie uit het testregister');
    await snapshot('partijselectie');
    await c.click(c.actions('part:0'));
    await c.until(`document.querySelector('.workspace-title h1')?.textContent===${JSON.stringify(catalogTitle)}`, 'Testbron geopend');
  } finally { globalThis.fetch=network; }
}

async function scenes(c,snapshot) {
  for (const [station,view] of [['write','schrijven'],['chords','akkoorden'],['practice','oefenen'],['sources','bronnen'],['output','uitvoer']]) {
    await c.click(c.actions('station:'+station));
    await snapshot(view);
  }
  for (const [key,label] of [['style','bladstijl'],['layout','pagina-indeling'],['dimensions','afmetingen']]) {
    await c.click(`#tool-panel [data-action="sheet-dialog:${key}"]`);
    await c.until('Boolean(document.querySelector("#sheet-dialog[open]"))','Opmaakvenster');
    await c.click('#sheet-dialog .editor-preview-side > details > summary');
    await snapshot(label);
    await c.click('#sheet-dialog [data-action=sheet-dialog-close]');
  }
  await c.click(c.actions('station:write'));
  await c.click('#sheet [data-entry-kind="staff"][data-entry-note-id]');
  if(await c.read(`Boolean(${c.get('#c-score-tools [data-action="score-theory"]')})`)){
    await c.click('#c-score-tools [data-action="score-theory"]');
    await snapshot('theorie');
    await c.key('Escape');
  }
  await c.click(c.actions('d5-project-menu'));
  await c.click('dialog[open] [value=parts-manager]');
  await snapshot('partijen');
  await c.key('Escape');
  await c.click(c.actions('station:write'));
  await c.click(c.actions('d5-project-menu'));
  await c.click('dialog[open] [value=library-search]');
  await snapshot('bibliotheek');
  await searchFixture(c,snapshot);
}

async function greenScenes(c, dialog, output, theme, snapshot) {
  await c.click(c.actions('station:chords'));
  for (const [id,label,measure] of [
    ['explain','De gekozen muziek stap voor stap begrijpen',0],
    ['position','Een halsgebied kiezen',1],
  ]) {
    await c.click(`#sheet [data-select-measure="${measure}"]`);
    await c.click('.d5-palette-trigger');
    await c.read(`(() => {const field=document.querySelector('[data-c-global-query]');field.value=${JSON.stringify(label)};field.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    await c.click(`[data-command-action="harmony-tool:${id}"]:not([data-d5-unavailable])`);
    await c.until(`Boolean(document.querySelector('dialog.harmony-dialog[open][data-harmony-tool="${id}"] .chord-grip-preview > h3'))`,label);
    await snapshot(`akkoordgereedschap-${id}`);
    await c.key('Escape');
  }
  await c.click(c.actions('station:output'));
  const filename=path.join(output,`${theme}-kleurproef.pdf`);
  dialog.showSaveDialog=async()=>({canceled:false,filePath:filename});
  await c.click('#tool-panel [data-action="export-dialog:pdf"]');
  const save='#output-dialog[open] [data-output-save]:not(:disabled)';
  await c.until(`Boolean(${c.get(save)})`,'PDF opslaan');
  await c.click(save);
  const saved='.export-card strong';
  await c.until(`Boolean(${c.get(saved)}) && !document.querySelector('#output-dialog[open]')`,'Afgesloten export met uitvoergeschiedenis');
  await c.read(`${c.get(saved)}.scrollIntoView({block:'center',behavior:'instant'})`);
  await snapshot('uitvoergeschiedenis');
}

async function runAuditD31Palette({win,app,dialog,output}) {
  const planPath=process.argv.find(arg=>arg.startsWith('--d31-colour-plan='))?.slice(18);
  assert.ok(planPath);
  const {applications}=JSON.parse(await fs.readFile(planPath,'utf8'));
  const c=controls(win, output);
  const result={status:'running',version:app.getVersion(),viewport,pairs:[]};
  const oldOpen=dialog.showOpenDialog, oldSave=dialog.showSaveDialog;
  const greenOnly=process.argv.includes('--d31-proof-green');
  try {
    c.wc.debugger.attach('1.3');
    win.setContentSize(...viewport);
    if(process.argv.includes('--visible-tool-windows'))win.show();
    result.visible=win.isVisible();
    const filename=path.join(output,'kleurproef.guitarist');
    const project=fixture();
    if(greenOnly){
      project.score.key='C';
      const part=project.score.parts[0];
      part.chords=['C6','F','G7','C','Bb','G'].map((symbol,index)=>({symbol,beat:index*4,duration:4}));
      part.notes=[...[ [48,5,3],[55,4,5],[57,3,2],[64,2,5] ].map(([midi,string,fret])=>({midi,string,fret,beat:0,duration:1})),...part.notes.slice(1)];
    }
    await fs.writeFile(filename,JSON.stringify(project));
    dialog.showOpenDialog=async()=>({canceled:false,filePaths:[filename]});
    await c.until('innerWidth===1424 && innerHeight===921 && Boolean(document.querySelector("#workspace"))','Werkruimte');
    await c.key('o','KeyO',2);
    await c.until(`document.querySelector('.workspace-title h1')?.textContent===${JSON.stringify(probeTitle)}`,'Kleurvoorbeeld');
    for(const theme of themes){
      if(theme!=='light'){
        const reopened=`document.querySelector('.workspace-title h1')?.textContent===${JSON.stringify(probeTitle)}`;
        await c.key('o','KeyO',2);
        await c.until(`(${reopened})||Boolean(document.querySelector('dialog[open] [value=open]'))`,'Kleurvoorbeeld opnieuw openen');
        if(await c.read(`Boolean(document.querySelector('dialog[open] [value=open]'))`))await c.click('dialog[open] [value=open]');
        await c.until(reopened,'Kleurvoorbeeld opnieuw geopend');
      }
      await chooseTheme(c,theme);
      const record=async(name)=>{
        for(const family of greenOnly?families.slice(0,1):families) {
          const rows=applications.filter(row=>row.theme===theme&&row.owner===family&&row.colour!==row.to&&row.to);
          result.pairs.push(await collectPair(c,output,theme,name,family,rows));
        }
      };
      if(greenOnly)await greenScenes(c,dialog,output,theme,record);
      else await scenes(c,record);
    }
    result.status='passed';
  } catch(error) {
    result.status='failed'; result.error=error.stack;
    await c.screenshot('fout').catch(()=>{});
    throw error;
  } finally {
    dialog.showOpenDialog=oldOpen;
    dialog.showSaveDialog=oldSave;
    if(c.wc.debugger.isAttached())c.wc.debugger.detach();
    await fs.writeFile(path.join(output,'d31-kleurbeelden.json'),JSON.stringify(result,null,2));
  }
}

module.exports={runAuditD31Palette};
