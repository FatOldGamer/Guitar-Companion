'use strict';

const assert = require('node:assert/strict');

function inspectDocument() {
  const top = [...document.querySelectorAll('dialog[open]')].at(-1);
  const visible = (node) => Boolean(node.getClientRects().length) && getComputedStyle(node).visibility === 'visible';
  const bar = document.querySelector('.workspace-header');
  const css = (node, key) => getComputedStyle(node)[key];
  const swatch = (node) => [css(node, 'color'), css(node, 'backgroundColor'), css(node, 'borderTopColor')];
  const chips = [...bar.querySelectorAll('.workspace-part-tabs [role="tab"]')].map((tab) => ({
    id: tab.dataset.action,
    name: tab.title,
    selected: tab.getAttribute('aria-selected') === 'true',
    colors: swatch(tab),
    symbol: tab.querySelector('.part-symbol') ? css(tab.querySelector('.part-symbol'), 'color') : null,
    frame: tab.closest('.c-monitored-part') ? swatch(tab.closest('.c-monitored-part')) : null,
    controls: [...(tab.closest('.c-monitored-part')?.querySelectorAll('button:not([role="tab"])') ?? [])]
      .filter(visible)
      .map((button) => ({ id: button.dataset.action, label: button.getAttribute('aria-label'), colors: swatch(button) })),
  }));
  const paperRoles = [
    ['.paper, .sheet-page', 'Muziekpapier of afdrukvoorbeeld.'],
    ['.d5-page-thumbnail', 'Miniatuur van het afdrukvoorbeeld, inclusief de papierkleur.'],
    ['.d5-source-original-media canvas', 'Originele bronpagina met eigen papierkleur.'],
  ];
  function clipped(node) {
    const box = node.getBoundingClientRect();
    const result = { left: Math.max(0, box.left), top: Math.max(0, box.top),
      right: Math.min(innerWidth, box.right), bottom: Math.min(innerHeight, box.bottom) };
    for (let ancestor = node.parentElement; ancestor; ancestor = ancestor.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(ancestor);
      if (overflowX === 'visible' && overflowY === 'visible') continue;
      const bounds = ancestor.getBoundingClientRect();
      if (overflowX !== 'visible') {
        result.left = Math.max(result.left, bounds.left + ancestor.clientLeft);
        result.right = Math.min(result.right, bounds.left + ancestor.clientLeft + ancestor.clientWidth);
      }
      if (overflowY !== 'visible') {
        result.top = Math.max(result.top, bounds.top + ancestor.clientTop);
        result.bottom = Math.min(result.bottom, bounds.top + ancestor.clientTop + ancestor.clientHeight);
      }
    }
    return result;
  }
  const exclusions = paperRoles.flatMap(([selector, reason]) =>
    [...document.querySelectorAll(selector)].filter((element) => visible(element) && (!top || top.contains(element)))
      .map((element) => ({ selector, reason, ...clipped(element) }))
      .filter(({ left, top, right, bottom }) => right > left && bottom > top));
  const paperSelector = paperRoles.map(([selector]) => selector).join(',');
  const candidates = top ? [top, ...top.querySelectorAll('*')] : [...document.body.querySelectorAll('*')];
  const whiteSurfaces = candidates.filter((node) => {
    if (node.closest(paperSelector) || !visible(node)) return false;
    const style = getComputedStyle(node);
    return style.backgroundColor === 'rgb(255, 255, 255)' && style.backgroundImage === 'none' && style.opacity === '1';
  }).flatMap((node) => {
    const bounds = clipped(node), { left, top: y, right, bottom } = bounds;
    if (right - left <= 24 || bottom - y <= 24) return [];
    if (!node.contains(document.elementFromPoint((left + right) / 2, (y + bottom) / 2))) return [];
    return [{ ...bounds, element: [node.localName, node.id, typeof node.className === 'string' ? node.className : '',
      node.dataset.action ?? node.getAttribute('aria-label')].filter(Boolean).join(' ') }];
  });
  return { width: innerWidth, height: innerHeight, bar: css(bar, 'backgroundColor'), chips, exclusions, whiteSurfaces };
}

function contrast(first, second) {
  const measure = (value) => [...value.matchAll(/\d+(?:\.\d+)?/g)].slice(0, 3).map(([v], index) => {
    const channel = Number(v) / 255;
    return (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4) *
      [0.2126, 0.7152, 0.0722][index];
  }).reduce((sum, channel) => sum + channel, 0);
  const pair = [measure(first), measure(second)].sort((a, b) => b - a);
  return +((pair[0] + 0.05) / (pair[1] + 0.05)).toFixed(3);
}

function probeChips(chrome) {
  const rows = chrome.chips.map((chip) => {
    const [ink, surface, outline] = chip.colors;
    return {
      ...chip, contrast: contrast(ink, surface),
      symbolContrast: chip.symbol ? contrast(chip.symbol, surface) : null,
      outlineContrast: chip.selected ? contrast(outline, chrome.bar) : null,
      controls: chip.controls.map((control) => ({ ...control, contrast: contrast(...control.colors) })),
    };
  });
  return { bar: chrome.bar, rows };
}

function mapMask(exclusions, scaleX, scaleY, width, height) {
  const mask = new Uint8Array(width * height);
  for (const { left, top, right, bottom } of exclusions) {
    const first = Math.max(0, Math.ceil(left * scaleX));
    const end = Math.min(width, Math.floor(right * scaleX));
    for (let y = Math.max(0, Math.ceil(top * scaleY)); y < Math.min(height, Math.floor(bottom * scaleY)); y++)
      mask.fill(1, y * width + first, y * width + end);
  }
  return mask;
}

// Each histogram column stores the number of consecutive white pixels above it.
// Popping a taller column gives the widest rectangle at that height in this row.
function whiteRectangles(pixels, { width, height }, mask, minWidth, minHeight) {
  const results = [];
  const columns = new Int32Array(width + 1);
  const stack = new Int32Array(width + 1);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      const offset = at * 4;
      const white = !mask[at] && pixels.readUInt32LE(offset) === 0xffffffff;
      columns[x] = white ? columns[x] + 1 : 0;
    }
    let depth = 0;
    for (let x = 0; x <= width; x++) {
      const high = columns[x];
      while (depth && columns[stack[depth - 1]] > high) {
        const runHeight = columns[stack[--depth]];
        const left = depth ? stack[depth - 1] + 1 : 0;
        if (runHeight >= minHeight && x - left >= minWidth)
          results.push({ x: left, y: y + 1 - runHeight, width: x - left, height: runHeight });
      }
      stack[depth++] = x;
    }
  }
  const uncovered = [];
  const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width
    && a.y < b.y + b.height && b.y < a.y + a.height;
  for (const next of results.sort((a, b) => b.width * b.height - a.width * a.height))
    if (!uncovered.some((known) => overlaps(known, next))) uncovered.push(next);
  return uncovered;
}

async function observeColors(c, image, { measureWhites, measureChips }) {
  const dom = await c.read(`(${inspectDocument.toString()})()`);
  const chips = measureChips ? probeChips(dom) : null;
  if (!measureWhites) return { chips, white: null };
  const size = image.getSize();
  const pixels = image.toBitmap();
  assert.equal(pixels.length, size.width * size.height * 4, 'De screenshot heeft vier bytes per pixel');
  const sx = size.width / dom.width, sy = size.height / dom.height;
  const mask = mapMask(dom.exclusions, sx, sy, size.width, size.height);
  const raw = whiteRectangles(pixels, size, mask, Math.floor(24 * sx) + 1, Math.floor(24 * sy) + 1);
  const rectangles = raw.map(({ x, y, width, height }) => ({
    x: +(x / sx).toFixed(2), y: +(y / sy).toFixed(2),
    width: +(width / sx).toFixed(2), height: +(height / sy).toFixed(2),
  }));
  const hits = await c.read(`(${JSON.stringify(rectangles)}).map(({x,y,width,height})=>
    document.elementsFromPoint(x+width/2,y+height/2).slice(0,5).map(node=>[
      node.localName,node.id,typeof node.className==='string'?node.className:'',
      getComputedStyle(node).backgroundColor
    ].filter(Boolean).join(' ')))`);
  return { chips, white: { size, ratio: [sx, sy], exclusions: dom.exclusions, surfaces: dom.whiteSurfaces,
    rectangles: rectangles.map((rectangle, index) => ({ ...rectangle, elements: hits[index] })) } };
}

function checkColors(theme, name, measurement) {
  const failures = [];
  const chips = measurement.chips?.rows ?? [];
  if (measurement.chips && (chips.length !== 2 || chips.filter(({ selected }) => selected).length !== 1))
    failures.push(`${theme}/${name} · proef vereist twee partijen en één geselecteerde chip`);
  for (const chip of chips) {
    if (chip.contrast < 4.5) failures.push(`${theme}/${chip.name} · tekstcontrast ${chip.contrast}`);
    if (chip.selected && chip.outlineContrast < 3)
      failures.push(`${theme}/${chip.name} · contrast actieve rand ${chip.outlineContrast}`);
    if (chip.symbolContrast !== null && chip.symbolContrast < 3)
      failures.push(`${theme}/${chip.name} · pictogramcontrast ${chip.symbolContrast}`);
    if (chip.controls.length !== 3) failures.push(`${theme}/${chip.name} · drie zichtbare bedieningselementen vereist`);
    for (const { label, contrast: ratio } of chip.controls)
      if (ratio < 4.5) failures.push(`${theme}/${label} · tekstcontrast ${ratio}`);
  }
  for (const box of measurement.white?.rectangles ?? []) {
    failures.push(`${theme}/${name} · wit vlak ${box.width} × ${box.height} px bij ${box.elements[0]}`);
  }
  for (const { element } of measurement.white?.surfaces ?? [])
    failures.push(`${theme}/${name} · puur wit ontwerpvlak bij ${element}`);
  return failures;
}

module.exports = { observeColors, checkColors };
