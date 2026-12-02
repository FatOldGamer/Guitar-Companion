'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {setTimeout: delay} = require('node:timers/promises');

function prepareTargets(targets) {
  const found = new Map();
  const textBlocks = node => [...node.childNodes].filter(child => child.nodeType === Node.TEXT_NODE && child.textContent.trim());
  const text = node => textBlocks(node).map(child => child.textContent).join(' ').trim();
  function visibleBoxes(node, rects) {
    let left = 0, top = 0, right = innerWidth, bottom = innerHeight;
    for (let parent = node.parentElement; parent; parent = parent.parentElement) {
      const {overflowX,overflowY} = getComputedStyle(parent);
      if (overflowX === 'visible' && overflowY === 'visible') continue;
      const bounds = parent.getBoundingClientRect();
      if (overflowX !== 'visible') { left = Math.max(left,bounds.left); right = Math.min(right,bounds.right); }
      if (overflowY !== 'visible') { top = Math.max(top,bounds.top); bottom = Math.min(bottom,bounds.bottom); }
    }
    return [...rects].map(rect=>[Math.max(rect.left,left),Math.max(rect.top,top),Math.min(rect.right,right),Math.min(rect.bottom,bottom)])
      .filter(([x,y,endX,endY])=>endX>x&&endY>y);
  }
  function boxes(node) {
    if (node instanceof SVGTextContentElement) return visibleBoxes(node,[node.getBoundingClientRect()]);
    return textBlocks(node).flatMap(child => {
      const range = document.createRange();
      range.selectNodeContents(child);
      return visibleBoxes(node,range.getClientRects());
    });
  }
  for (const target of targets) {
    for (const node of document.querySelectorAll(target.selector)) {
      const actual = text(node);
      if (!actual || (target.text !== undefined && actual !== target.text) || !node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) continue;
      const bounds = boxes(node);
      if (!bounds.length) continue;
      const match = { ...target,text:actual };
      if (found.has(node)) found.get(node).matches.push(match);
      else found.set(node, { node,target:match,matches:[match],bounds,style:node.getAttribute('style') });
    }
  }
  const entries = [...found.values()];
  const swatch = document.createElement('span');
  swatch.style.cssText = 'pointer-events:none;position:fixed;left:3px;top:3px;width:10px;height:10px;z-index:2147483647';
  ([...document.querySelectorAll('dialog:modal')].at(-1) ?? document.body).append(swatch);
  window.d36ContrastProbe = {
    paint(mode) {
      const colours = {real:'#0e57e1', mask:'#7c23f0', marker:'#f04172'};
      swatch.style.backgroundColor = colours[mode];
      for (const {node} of entries) {
        if (mode === 'real') continue;
        const fill = node.namespaceURI === 'http://www.w3.org/2000/svg' ? 'fill' : '-webkit-text-fill-color';
        node.style.setProperty(fill, mode === 'mask' ? 'transparent' : '#ff00ff', 'important');
        node.style.setProperty('text-shadow','none','important');
      }
      const bounds = swatch.getBoundingClientRect();
      return { rgb:[...colours[mode].slice(1).matchAll(/../g)].map(([hex])=>parseInt(hex,16)), x:bounds.left+5, y:bounds.top+5 };
    },
    stable() {
      return entries.map(({node,target,bounds}) => node.isConnected && text(node) === target.text && JSON.stringify(boxes(node)) === JSON.stringify(bounds));
    },
    restore() {
      swatch.remove();
      for (const {node,style} of entries) {
        if (style === null) node.removeAttribute('style');
        else node.setAttribute('style',style);
      }
    },
  };
  return { size:[innerWidth,innerHeight], entries:entries.map(({node,target,matches,bounds})=>({ ...target,matches,bounds,
    foreground:node.namespaceURI === 'http://www.w3.org/2000/svg' ? getComputedStyle(node).fill : getComputedStyle(node).color })) };
}

const luminance = channels => channels.map(value => value / 255)
  .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
  .reduce((sum,value,index)=>sum + value * [.2126,.7152,.0722][index],0);

function pixel(buffer,width,x,y) {
  const offset = (y * width + x) * 4;
  return [buffer[offset+2],buffer[offset+1],buffer[offset]];
}

const distance = (a,b) => Math.max(...a.map((value,index) => Math.abs(value-b[index])));

function highestPaint({ bounds }, frames) {
  const {width,height,scaleX,scaleY,real,empty,marker} = frames;
  let ink = 0, backgroundMatches = new Set(), strongest = null;
  for (const [left,top,right,bottom] of bounds) {
    for (let y = Math.max(0,Math.floor(top*scaleY)); y < Math.min(height,Math.ceil(bottom*scaleY)); y++) {
      for (let x = Math.max(0,Math.floor(left*scaleX)); x < Math.min(width,Math.ceil(right*scaleX)); x++) {
        const bg = pixel(empty,width,x,y);
        if (distance(pixel(marker,width,x,y),bg) < 24) continue;
        ink++;
        backgroundMatches.add(bg.join(','));
        const fg = pixel(real,width,x,y);
        const change = Math.abs(luminance(fg)-luminance(bg));
        if (!strongest || change > strongest.change) strongest = { fg, bg, at:[x,y], change };
      }
    }
  }
  if (!strongest) return { status:'geen-getekend-tekstvlak' };
  const {fg,bg,at} = strongest;
  const [light,dark] = [luminance(fg),luminance(bg)].sort((a,b)=>b-a);
  return { status:'gemeten', foregroundPixel:fg, backgroundPixel:bg, pixelLocation:at,
    paintedRatio:+((light+.05)/(dark+.05)).toFixed(2), inkPixels:ink, backgroundSamples:backgroundMatches.size };
}

async function capture(c, targets, output, view) {
  const setup = await c.read(`(${prepareTargets})(${JSON.stringify(targets)})`);
  async function render(mode) {
    const swatch = await c.read(`window.d36ContrastProbe.paint(${JSON.stringify(mode)})`);
    for (let i=0;i<8;i++) {
      await c.frame();
      const image = await c.wc.capturePage();
      const {width,height} = image.getSize();
      if (!width || !height) continue;
      const pixels = image.toBitmap();
      const scaleX = width/setup.size[0], scaleY = height/setup.size[1];
      if (distance(pixel(pixels,width,Math.floor(swatch.x*scaleX),Math.floor(swatch.y*scaleY)),swatch.rgb) <= 3)
        return {image,width,height,pixels,scaleX,scaleY};
      await delay(50);
    }
    throw Error(`Het compositiebeeld voor ${mode} in ${view} toont niet de verwachte testkleur.`);
  }
  try {
    const screenshot = await c.wc.capturePage();
    const real = await render('real');
    const empty = await render('mask');
    const marker = await render('marker');
    const {width,height,scaleX,scaleY} = real;
    assert.deepEqual(empty.image.getSize(),real.image.getSize());
    assert.deepEqual(marker.image.getSize(),real.image.getSize());
    const frames = {width,height,scaleX,scaleY,real:real.pixels,empty:empty.pixels,marker:marker.pixels};
    const stable = await c.read('window.d36ContrastProbe.stable()');
    const text = setup.entries.map((entry,index) => ({...entry, ...(stable[index] ? highestPaint(entry,frames) : {status:'gewijzigd-tijdens-meting'})}));
    const missed = targets.filter(target=>!text.some(entry=>entry.matches.some(match=>match.selector===target.selector&&
      (target.text===undefined || match.text===target.text))));
    await fs.writeFile(path.join(output, `d36-${view}.png`),screenshot.toPNG());
    await fs.writeFile(path.join(output, `d36-${view}-achtergrond.png`),empty.image.toPNG());
    return {view,viewport:setup.size,image:`d36-${view}.png`,backgroundImage:`d36-${view}-achtergrond.png`,text,missed};
  } finally {
    await c.read('window.d36ContrastProbe.restore(); delete window.d36ContrastProbe');
    await c.frame();
  }
}

async function createPaintedContrast(c, output, {win,viewport} = {}) {
  const filename = process.env.GC_D36_PREVIOUS_COLOUR;
  assert.ok(filename, 'Geef de kleurmeting van 0.6d.13 op.');
  const previous = JSON.parse(await fs.readFile(filename,'utf8'));
  const targets = new Map(), measurements = [];
  for (const item of previous.applications) for (const {view,text,ratio,background} of item.findings) {
    if (ratio >= 4.5) continue;
    const inView = targets.get(view) ?? new Map();
    inView.set(`${item.selector}|${text}`, {id:item.id,selector:item.selector,text,priorRatio:ratio,priorBackground:background});
    targets.set(view,inView);
  }
  assert.ok(targets.size >= 15, 'De eerdere lage contrastwaarden ontbreken.');
  const screenshotTargets = {
    'harmonie-construct': ['.harmony-consequence','.harmony-pitch-circle .harmony-tone-label','.harmony-pitch-circle .harmony-degree-label',
      '.harmony-interval-stack .harmony-degree-label','.harmony-interval-stack .harmony-stack-name'],
    'export-pdf': ['#output-title','[data-output-status]'],
    equalizer: ['.mixer-eq legend','.eq-preamp span','.eq-chart svg text','.recording-choice span'],
  };
  for (const theme of ['light','dark','contrast']) for (const [view, selectors] of Object.entries(screenshotTargets)) {
    const name = `${theme}-${view}`;
    const inView = targets.get(name) ?? new Map();
    selectors.forEach(selector=>inView.set(selector,{ selector }));
    targets.set(name,inView);
  }
  return {
    async record(view) {
      if (!targets.has(view)) return;
      if (win) {
        if (win.isMaximized()) win.unmaximize();
        win.setMaximizable(false);
        const [width,height] = viewport;
        if (String(win.getContentSize()) !== String(viewport)) win.setContentSize(width,height);
        await c.until(`innerWidth === ${width} && innerHeight === ${height}`, 'Vast meetvenster');
      }
      measurements.push(await capture(c,[...targets.get(view).values()],output,view));
    },
    async finish(report) {
      const requireReadable = process.argv.includes('--d36-require-readable');
      const measured = measurements.flatMap(probe=>probe.text.filter(row=>row.status==='gemeten'));
      const below = measured.filter(row=>row.paintedRatio<4.5);
      const complete = measurements.length===targets.size && measurements.every(row=>!row.missed.length&&row.text.every(target=>target.status==='gemeten'));
      const status = requireReadable && (!complete||below.length) ? 'failed' : report.status;
      const summary = { status, version:report.version, visible:report.visible, packaged:report.packaged,
        expectedViews:targets.size, views:measurements, measured:measured.length,
        belowMinimum:below.length };
      await fs.writeFile(path.join(output,'d36-werkelijk-contrast.json'),JSON.stringify(summary,null,2));
      if (requireReadable) {
        assert.equal(summary.views.length,summary.expectedViews,'Alle eerdere contrastgevallen en de drie gevraagde vensters zijn bezocht.');
        assert.ok(complete,'Alle in beeld aanwezige geplande teksten zijn in het compositiebeeld gemeten.');
        assert.deepEqual(below.map(({text,paintedRatio})=>({text,paintedRatio})),[],
          'Gemeten letters moeten ten minste 4,5:1 halen.');
      }
      return summary;
    },
  };
}

module.exports = { createPaintedContrast };
