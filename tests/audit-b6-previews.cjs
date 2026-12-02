'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

const groups = [
  { id: 'groene-koppen', owner: 'Groene koppen', count: 14 },
  { id: 'warme-aardetinten', owner: 'Warme aardetinten', count: 104 },
];

function collectRows(inventory, group) {
  const rows = inventory.applications.filter(({ owner }) => owner === group.owner).map((application) => {
    const { id, token, hex, file, line, selector, selectors, property, value, role, layer, plans } = application;
    const reference = Object.fromEntries(['light','dark'].map(theme=>[theme,
      plans[theme]?.after6.reference ?? inventory.roleReferences[role]?.[theme] ?? inventory.roleReferences[layer]?.[theme] ?? null,
    ]));
    const delta = Object.fromEntries(['light','dark'].map(theme=>[theme, plans[theme]?.after6.delta ?? null]));
    return { id, token, hex, file, line, selector, selectors, property, value, role, layer, reference, delta };
  });
  assert.equal(rows.length, group.count, group.owner);
  assert.ok(rows.every(({ role, token }) => role && /^--palette-[a-f0-9]+$/i.test(token)), group.owner);
  return rows;
}

function browserProbe() {
  const normalizer = new CSSStyleSheet();
  const selectorText = (selector) => {
    normalizer.replaceSync(`${selector}{--b6-probe:1}`);
    return normalizer.cssRules[0]?.selectorText;
  };
  const rules = [];
  function collect(container) {
    for (const rule of container.cssRules) {
      if (rule.selectorText && rule.style) rules.push(rule);
      if (rule.styleSheet) collect(rule.styleSheet);
      if (rule.cssRules) collect(rule);
    }
  }
  for (const sheet of document.styleSheets) collect(sheet);
  const alterations = [];

  function target(row) {
    const theme = document.documentElement.dataset.interfaceTheme === 'dark' ? 'dark' : 'light';
    const value = row.reference[theme];
    if (!value) return null;
    if (!/^#[a-f0-9]{6}(?:[a-f0-9]{2})?$/i.test(value)) throw Error('Onbekende voorbeeldkleur ' + row.role + ' · ' + row.selector);
    return value.length === 7 && row.hex.length === 9 ? value + row.hex.slice(7) : value;
  }

  function referenceMarker(row) {
    const names = [...row.value.matchAll(/var\(\s*(--[\w-]+)/g)].map(([,name])=>name);
    const root = getComputedStyle(document.documentElement);
    const bound = names.includes(row.token) ? [row.token] : names.filter(name=>root.getPropertyValue(name).trim().toLowerCase()===row.hex);
    if (!bound.length) return null;
    return new RegExp(`var\\(\\s*(?:${bound.join('|')})\\s*\\)`, 'g');
  }

  function inspectRows(rows) {
    const known = new Map(), missing = [], held = [];
    for (const row of rows) {
      const source = selectorText(row.selector);
      const marker = referenceMarker(row), colour = target(row);
      if (!colour) { held.push(row); continue; }
      const declaration = new RegExp(`(^|;)\\s*${row.property}:\\s*[^;]+`, 'g');
      const replaceColour = (value) => marker ? value.replace(declaration, block=>block.replace(marker,colour)) : value;
      const candidates = rules.filter(rule=>rule.selectorText===source&&replaceColour(rule.style.cssText)!==rule.style.cssText);
      if (!candidates.length) missing.push(row);
      for (const rule of candidates) {
        const original = rule.style.cssText;
        const pending = known.get(rule) ?? { original, changed: original };
        pending.changed = replaceColour(pending.changed);
        known.set(rule,pending);
      }
    }
    return { known, missing, held };
  }

  function visibleProperty(row) {
    const selectors = row.selectors.map((selector) => ({ selector: selector.replace(/::(?:before|after)$/, ''),
      pseudo: selector.match(/::(?:before|after)$/)?.[0] }));
    return selectors.flatMap(({ selector, pseudo }) => [...document.querySelectorAll(selector)].flatMap((node) => {
      const box = node.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0 || box.left >= innerWidth || box.right <= 0 || box.top >= innerHeight || box.bottom <= 0)
        return [];
      const css = getComputedStyle(node, pseudo);
      return css.visibility === 'visible' ? [{ node, pseudo, value: css.getPropertyValue(row.property), row }] : [];
    }));
  }

  return {
    apply(rows) {
      const { known, missing, held } = inspectRows(rows);
      const observed = rows.flatMap(visibleProperty);
      for (const [rule, value] of known) {
        if (value.changed === value.original) continue;
        alterations.push({ rule, original: value.original });
        rule.style.cssText = value.changed;
      }
      const visible = observed.flatMap(({node,pseudo,value,row})=>{
        const after = getComputedStyle(node,pseudo).getPropertyValue(row.property);
        return value !== after ? [{ selector: row.selector, property: row.property, file: row.file, line: row.line,
          before: value, after }] : [];
      });
      return { changedRules: alterations.length, missing, held, visible };
    },
    restore() {
      for (const entry of alterations.reverse()) {
        entry.rule.style.cssText = entry.original;
        const normalized = document.createElement('span').style;
        normalized.cssText = entry.original;
        if (entry.rule.style.cssText !== normalized.cssText)
          throw Error('Tijdelijke kleuren konden niet volledig worden teruggedraaid: ' + entry.rule.selectorText);
      }
      alterations.length = 0;
    },
  };
}

function pixelDifference(before, after) {
  const first = before.toBitmap(), next = after.toBitmap();
  assert.equal(first.length,next.length,'Dezelfde venstermaat in beide opnamen.');
  let different = 0;
  for (let index = 0; index < first.length; index += 4) {
    if (first.readUInt32LE(index) !== next.readUInt32LE(index)) different++;
  }
  return { different, total: first.length / 4 };
}

function comparisonHtml(windows) {
  const tile = ({file,different,visible})=>`<div><a href="${file}"><img loading="lazy" src="${file}" alt="${file}"></a>
    <p>${different===undefined?'Huidige app':different<=2&&!visible.length?'Geen zichtbaar effect':`${different.toLocaleString('nl')} gewijzigde pixels`}</p></div>`;
  const body = windows.map(({theme,name,baseline,alternatives})=>`<section><h2>${name} · ${theme==='dark'?'Donker':'Licht'}</h2>
    <div class="row">${[baseline,...alternatives].map(tile).join('')}</div></section>`).join('');
  return `<!doctype html><html lang="nl"><meta charset="utf-8"><title>Kleurvoorstellen in acht vensters</title><style>
    body{margin:0 auto;padding:24px;max-width:1800px;background:#edf2f7;color:#182b3e;font:16px system-ui}
    .row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px} img{width:100%;height:auto;border-radius:4px}
    p{margin:6px 0 16px} h2{margin:18px 0 8px} .columns{position:sticky;top:0;padding:10px 0;background:#edf2f7}
    </style><main><h1>Kleurvoorstellen</h1><p>Elke variant past één groep toe. Klik een afbeelding aan om de oorspronkelijke grootte te bekijken.</p>
    <p>Regels die de huidige weergave niet bepalen, veranderen in deze beelden geen pixels. De tabel in het kleurenblad toont ook hun bronwaarden.</p>
    <div class="row columns"><strong>Huidige app</strong><strong>Voorstel voor groene koppen</strong><strong>Voorstel voor warme aardetinten</strong></div>${body}</main></html>`;
}

async function loadPreview(input, output, app) {
  const contents = await fs.readFile(input);
  const inventory = JSON.parse(contents);
  const inventoryGroups = groups.map(group=>({ ...group, rows: collectRows(inventory,group) }));
  const windows = [];
  async function capture(c, theme, name) {
    await c.frame();
    const baseline = await c.wc.capturePage();
    const basename = `${theme}-${name}`;
    const file = `${basename}-voor.png`;
    await fs.writeFile(path.join(output,file),baseline.toPNG());
    await c.read(`globalThis.b6Probe = (${browserProbe.toString()})();void 0`);
    const alternatives = [];
    for (const { id, rows } of inventoryGroups) {
      try {
        const changes = await c.read(`(()=>{
          try{return globalThis.b6Probe.apply(${JSON.stringify(rows)})}
          catch(error){return {error:error.stack??String(error)}}
        })()`);
        if (changes.error) throw Error(changes.error);
        await c.frame();
        const image = await c.wc.capturePage();
        const after = `${basename}-na-${id}.png`;
        await fs.writeFile(path.join(output,after),image.toPNG());
        alternatives.push({id,file:after,...pixelDifference(baseline,image),...changes});
      } finally {
        const restoreError = await c.read('(()=>{try{globalThis.b6Probe.restore();return null}catch(error){return error.message}})()');
        if (restoreError) throw Error(restoreError);
        await c.frame();
        const result = alternatives.find(variant=>variant.id===id);
        if (result) result.restoredPixels = pixelDifference(baseline,await c.wc.capturePage()).different;
      }
    }
    await c.read('delete globalThis.b6Probe');
    windows.push({theme,name,baseline:{file,...baseline.getSize()},alternatives});
  }
  async function finish(visible) {
    const report = { status: windows.length === 16 ? 'passed' : 'incomplete', version: app.getVersion(), visible,
      scope:'Alleen tijdelijke CSS in een geïsoleerde Electron-proef. Beide voorstellen zijn afzonderlijk vergeleken.',
      colorMethod:inventory.method, pictureMethod:'Beeldverschillen zijn een telling van pixels. De twee voorstellen zijn afzonderlijk vergeleken.',
      input:{ file:path.basename(input), sha256:createHash('sha256').update(contents).digest('hex') },
      groups: inventoryGroups, windows };
    await fs.writeFile(path.join(output,'b6-kleurvoorstellen.json'),JSON.stringify(report,null,2)+'\n');
    await fs.writeFile(path.join(output,'B6-kleurvoorstellen.html'),comparisonHtml(windows));
  }
  return { capture, finish };
}

module.exports = { loadPreview };
