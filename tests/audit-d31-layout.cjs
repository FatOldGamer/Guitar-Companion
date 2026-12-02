'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { controls, fixture, probeTitle } = require('./audit-d9.cjs');

const viewport = [1424, 921];
const editor = '#sheet-dialog[open]';
const themes = ['light', 'dark', 'contrast'];

function panelHeading() {
  const heading = document.querySelector('#tool-panel .d5-panel-heading');
  const icon = heading.querySelector('svg').getBoundingClientRect();
  const label = heading.querySelector('h2');
  const title = label.getBoundingClientRect();
  return { title: label.textContent, gap: +(title.left - icon.right).toFixed(2), viewport: [innerWidth, innerHeight] };
}

function contrastMeasurements(selector, targets) {
  const surface = document.querySelector(selector);
  const rgb = (value) => [...value.matchAll(/[\d.]+/g)].map((hit) => Number(hit[0]));
  const blend = ([r,g,b,a = 1], base) => [r,g,b].map((value,index) => value * a + base[index] * (1-a));
  const background = (node) => node ? blend(rgb(getComputedStyle(node).backgroundColor),background(node.parentElement)) : [255,255,255];
  const luminance = (channels) => channels.map((value) => value/255).map((value) => value<=0.04045 ? value/12.92 : ((value+0.055)/1.055)**2.4)
    .reduce((sum,value,index)=>sum+value*[0.2126,0.7152,0.0722][index],0);
  return [...surface.querySelectorAll(targets)].filter((label) => label.checkVisibility({checkVisibilityCSS:true})).map((label) => {
    const fg = getComputedStyle(label).color, bg = background(label);
    const values=[luminance(blend(rgb(fg),bg)),luminance(bg)].sort((a,b)=>b-a);
    return { label:label.textContent.trim(), foreground:fg, background:bg, ratio:+((values[0]+0.05)/(values[1]+0.05)).toFixed(2) };
  });
}

function textLayout() {
  function inspect(content, scroll) {
    const outline=scroll.getBoundingClientRect();
    const zoom=outline.width/scroll.offsetWidth;
    const left=outline.left+scroll.clientLeft*zoom, right=left+scroll.clientWidth*zoom;
    const text=document.createTreeWalker(content,NodeFilter.SHOW_TEXT);
    const boxes=[], brokenWords=[], clippedLabels=[];
    let words=0;
    for(let node=text.nextNode();node;node=text.nextNode()) {
      const label=node.textContent.trim();
      if(!label) continue;
      const owner=node.parentElement;
      if (!owner.checkVisibility({checkVisibilityCSS:true}) || owner.closest('svg,[hidden],.visually-hidden')) continue;
      const closed=owner.closest('details:not([open])');
      if(closed && !closed.querySelector(':scope > summary')?.contains(owner)) continue;
      const range=document.createRange();
      range.selectNodeContents(node);
      const rects=[...range.getClientRects()].filter(rect=>rect.width>1&&rect.height>1);
      if(!rects.length) continue;
      const control=owner.closest('button,label,summary');
      const bounds=control?.getBoundingClientRect();
      if(bounds&&rects.some(rect=>rect.left<bounds.left-1||rect.right>bounds.right+1)) clippedLabels.push(label);
      for (const rect of rects) boxes.push({text:label,x:rect.left,y:rect.top,right:rect.right,bottom:rect.bottom});
      for(const token of node.textContent.matchAll(/\p{L}[\p{L}\p{M}]*/gu)) {
        words++;
        range.setStart(node,token.index);
        range.setEnd(node,token.index+token[0].length);
        if(new Set([...range.getClientRects()].filter(rect=>rect.width>0&&rect.height>1).map(rect=>Math.round(rect.top))).size>1)
          brokenWords.push({word:token[0],label});
      }
    }
    const outside=boxes.filter(box=>box.x<left-1||box.right>right+1);
    const overlap=[];
    for (const [index,box] of boxes.entries()) for (const other of boxes.slice(index+1)) {
      const width=Math.min(box.right,other.right)-Math.max(box.x,other.x);
      const height=Math.min(box.bottom,other.bottom)-Math.max(box.y,other.y);
      if(width>2&&height>3) overlap.push([box.text,other.text]);
    }
    return {panelWidth:+outline.width.toFixed(2), overflow:scroll.scrollWidth-scroll.clientWidth,
      textBoxes:boxes.length, words, brokenWords, clippedLabels, outside, overlap};
  }
  const rail=document.querySelector('#workspace .workspace-rail');
  const panel=document.querySelector('#tool-panel .d5-chord-more');
  const scroll=panel.closest('.workspace-tools');
  const options=document.querySelector('#tool-panel .chord-display-options');
  return {...inspect(panel,scroll), navigation:inspect(rail,rail), chordDisplay:options?inspect(options,scroll):null};
}

async function selectTheme(c, theme) {
  await c.click(c.actions('d5-settings'));
  await c.read(`(() => {const field=document.querySelector('dialog[open] [name=interfaceTheme]'); field.value=${JSON.stringify(theme)}; field.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await c.until(`document.documentElement.dataset.interfaceTheme===${JSON.stringify(theme)}`, 'Thema gewijzigd');
  await c.click('dialog[open] [value=cancel]');
}

async function checkContrast(c, baseline) {
  const result={};
  const inspectorTargets='.editor-dialog-heading h2, .c-print-note, #editor-controls legend, #editor-controls .check, #editor-controls .field > span, #editor-controls summary, .editor-preview-side > details > summary, #editor-preview-label';
  const measurements=(surface,targets)=>c.read(`(${contrastMeasurements})(${JSON.stringify(surface)},${JSON.stringify(targets)})`);
  for (const theme of themes) {
    await selectTheme(c,theme);
    await c.click(c.actions('station:output'));
    const navigation=await measurements('#workspace .workspace-rail','.d5-station > span');
    assert.equal(navigation.length,6);
    await c.click('#tool-panel [data-action="sheet-dialog:style"]');
    await c.until(`Boolean(${c.get(editor)})`, 'Bladstijl en akkoordnotatie geopend');
    const stats=await measurements(editor,inspectorTargets);
    assert.ok(stats.length>=8);
    result[theme]={minimum:Math.min(...stats.map(row=>row.ratio)), elements:stats,
      navigationMinimum:Math.min(...navigation.map(row=>row.ratio)), navigation};
    await c.screenshot(`${theme}-bladstijl`);
    if(!baseline) assert.ok(Math.min(result[theme].minimum,result[theme].navigationMinimum)>=4.5,
      JSON.stringify([...stats,...navigation].filter(row=>row.ratio<4.5)));
    await c.click(`${editor} [data-action=sheet-dialog-close]`);
  }
  return result;
}

async function checkChordPanel(c, baseline) {
  await selectTheme(c,'light');
  await c.click(c.actions('station:chords'));
  await c.click(c.actions('d5-chord:select:0'));
  await c.click(c.actions('d5-chord:more'));
  await c.until(`Boolean(${c.get('.d5-chord-more')})`, 'Meer gereedschap staat open');
  const samples=[];
  for (const width of [280,320,360]) for (const scale of [100,125,150]) {
    await c.read(`(() => {
      document.documentElement.style.setProperty('--interface-scale',${JSON.stringify(String(scale/100))});
      document.querySelector('.workspace-body').style.gridTemplateColumns='80px minmax(0,1fr) ${width*100/scale}px';
      for(const row of document.querySelectorAll('.d5-chord-more details')) row.open=true;
      const pane = document.querySelector('.workspace-tools');
      const firstGroup = document.querySelector('.d5-chord-more .ribbon-task');
      pane.scrollTop += (firstGroup.getBoundingClientRect().top - pane.getBoundingClientRect().top) / ${scale/100};
    })()`);
    await c.frame();
    const measurement=await c.read(`(${textLayout})()`);
    const row={width,scale,...measurement};
    samples.push(row);
    if (width===280||scale===150) await c.screenshot(`akkoorden-meer-${width}-${scale}`);
    assert.ok(Math.abs(width-row.panelWidth)<=2 && row.textBoxes>=10, JSON.stringify(row));
    assert.ok(row.navigation.words>=6 && row.words>=10, JSON.stringify(row));
    if(!baseline) assert.ok(row.chordDisplay?.words>=15, 'De akkoordweergave ontbreekt in het paneel Akkoorden.');
    if(!baseline) for(const [container, result] of [['Akkoorden',row],['Navigatie',row.navigation],['Akkoordlabels',row.chordDisplay]]) {
      if(!result) continue;
      const {overflow,outside,overlap,brokenWords,clippedLabels}=result;
      assert.deepEqual({overflow,outside,overlap,brokenWords,clippedLabels},
        {overflow:0,outside:[],overlap:[],brokenWords:[],clippedLabels:[]},JSON.stringify({width,scale,container,result}));
    }
  }
  return samples;
}

async function checkBundledPlectrum(c, app) {
  const file='src/icons-data.json';
  const bytes=await fs.readFile(path.join(app.getAppPath(),file));
  const design=JSON.parse(bytes);
  const paths=[...design.GENRE.standaard.genre.matchAll(/\bd="([^"]+)"/g)].map((hit)=>hit[1]);
  await c.click(c.actions('d5-settings'));
  const shown=await c.read(`Array.from(document.querySelectorAll('dialog[open] [data-project-genre=standaard] svg path'), node => node.getAttribute('d'))`);
  assert.ok(paths.length>=2&&paths.every(item=>shown.includes(item)),JSON.stringify(shown));
  await c.click('dialog[open] [value=cancel]');
  return {file, pathCount:paths.length, livePathsMatch:true, sha256:require('node:crypto').createHash('sha256').update(bytes).digest('hex')};
}

async function runAuditD31Layout({win, app, dialog, output}) {
  const c=controls(win, output);
  const baseline=process.argv.includes('--d31-baseline');
  const report={status:'running', version:app.getVersion(), packaged:app.isPackaged, visible:false, viewport, baseline};
  const oldOpen=dialog.showOpenDialog;
  try {
    c.wc.debugger.attach('1.3');
    win.setContentSize(...viewport);
    if(process.argv.includes('--visible-tool-windows'))win.show();
    report.visible=win.isVisible();
    await c.until(`innerWidth===${viewport[0]} && innerHeight===${viewport[1]} && Boolean(${c.get('#workspace')})`, 'Werkruimte op vaste grootte');
    await c.click(c.actions('station:write'));
    report.heading=await c.read(`(${panelHeading})()`);
    assert.equal(report.heading.title,'Schrijven');
    await c.screenshot('schrijven-zonder-selectie');
    if(!baseline) assert.ok(report.heading.gap>=0&&report.heading.gap<=12, JSON.stringify(report.heading));
    const project=path.join(output,'opmaakproef.guitarist');
    await fs.writeFile(project, JSON.stringify(fixture()));
    dialog.showOpenDialog=async()=>({canceled:false,filePaths:[project]});
    await c.key('o','KeyO',2);
    await c.until(`document.querySelector('.workspace-title h1')?.textContent===${JSON.stringify(probeTitle)}`, 'Opmaakproef open');
    if(app.isPackaged)report.icons=await checkBundledPlectrum(c,app);
    report.contrast=await checkContrast(c, baseline);
    report.chordPanel=await checkChordPanel(c, baseline);
    for(const file of (await fs.readdir(output)).filter(name=>name.endsWith('.png'))){
      const png=await fs.readFile(path.join(output,file));
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],viewport,file);
    }
    report.status='passed';
  } catch(error) {
    report.status='failed'; report.error=error.stack;
    await c.screenshot('fout').catch(()=>{});
    throw error;
  } finally {
    dialog.showOpenDialog=oldOpen;
    if(c.wc.debugger.isAttached())c.wc.debugger.detach();
    await fs.writeFile(path.join(output,'d31-opmaak.json'),JSON.stringify(report,null,2));
  }
}

module.exports={runAuditD31Layout};
