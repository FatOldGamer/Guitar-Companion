'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

function browserCascadeProbe(rows) {
  const marker = '#0143c7';
  const inherited = new Set(['accent-color', 'color', 'fill', 'scrollbar-color', 'stroke']);
  const sides = ['top', 'right', 'bottom', 'left'];
  const modal = [...document.querySelectorAll('dialog[open]')].at(-1);
  const byProperty = new Map(), matchesByNode = new WeakMap(), tracesByNode = new WeakMap();
  const normalized = value => value.trim().replace(/\s+/gu, ' ');
  const tokens = value => Array.from(value.matchAll(/var\(\s*(--[\w-]+)/gu), hit => hit[1]);

  function split(value, separator) {
    const parts = [];
    let depth = 0, quote = '', start = 0;
    for (let index = 0; index < value.length; index++) {
      const character = value[index];
      if (character === '\\') { index++; continue; }
      if (quote) { if (character === quote) quote = ''; continue; }
      if (character === '"' || character === "'") { quote = character; continue; }
      if (character === '(' || character === '[') depth++;
      if (character === ')' || character === ']') depth--;
      if (character === separator && !depth) { parts.push(value.slice(start, index)); start = index + 1; }
    }
    return [...parts, value.slice(start)].filter(part => part.trim());
  }

  const rgba = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/giu;
  const srgb = /color\(\s*srgb\s+([-\d.e]+)\s+([-\d.e]+)\s+([-\d.e]+)(?:\s*\/\s*([-\d.e]+))?\s*\)/giu;
  const channel = value => Math.round(Math.max(0, Math.min(255, value))).toString(16).padStart(2, '0');
  const hex = (r,g,b,a = 1) => '#' + [r,g,b].map(channel).join('') + (a < 1 ? channel(a * 255) : '');
  function colours(value) {
    const named = /^(transparent|black|white)$/u.exec(value);
    if (named) return [{ transparent:'#00000000', black:'#000000', white:'#ffffff' }[named[0]]];
    const literal = [...value.matchAll(/#[\da-f]{3,8}\b/giu)].map(([colour]) => {
      const lower = colour.toLowerCase();
      return lower.length === 4 || lower.length === 5 ? '#' + [...lower.slice(1)].map(digit=>digit.repeat(2)).join('') : lower;
    });
    const rendered = [...value.matchAll(rgba)].map(([,r,g,b,a]) => hex(+r,+g,+b,a === undefined ? 1 : +a));
    const mixed = [...value.matchAll(srgb)].map(([,r,g,b,a]) => hex(+r*255,+g*255,+b*255,a === undefined ? 1 : +a));
    return [...new Set([...literal,...rendered,...mixed])];
  }

  function selectorParts(value) {
    return split(value, ',').map(part => {
      const pseudo = part.trim().match(/::?(before|after|placeholder|marker|selection)\s*$/u);
      return { selector:(pseudo ? part.slice(0, part.lastIndexOf(pseudo[0])) : part).trim() || '*', pseudo:pseudo ? '::' + pseudo[1] : '' };
    });
  }

  function declarations(style) {
    return split(style.cssText, ';').map(text => {
      const separator = text.indexOf(':');
      const name = text.slice(0,separator).trim();
      const important = /!important\s*$/u.test(text);
      const value = text.slice(separator+1).replace(/!important\s*$/u, '').trim();
      return { name, value, important };
    });
  }

  function collect(container, location) {
    let rules;
    try { rules = container.cssRules; }
    catch { return; }
    for (const [index, rule] of Array.from(rules ?? []).entries()) {
      const source = { ...location, hierarchy:[...location.hierarchy,index] };
      if (rule instanceof CSSMediaRule && !matchMedia(rule.conditionText).matches) continue;
      if (rule instanceof CSSSupportsRule && !CSS.supports(rule.conditionText)) continue;
      if (rule.selectorText && rule.style) {
        const parts = declarations(rule.style);
        const candidate = { source, rule, parts, match:selectorParts(rule.selectorText) };
        for (const [position, part] of parts.entries()) {
          const bucket = byProperty.get(part.name) ?? [];
          bucket.push({ candidate, part, position });
          byProperty.set(part.name,bucket);
        }
      }
      if (rule.cssRules) {
        const condition = rule.cssText.slice(0, rule.cssText.indexOf('{')).trim();
        collect(rule, { ...source, contexts:[...source.contexts,condition] });
      }
      if (rule.styleSheet && !rule.styleSheet.disabled) collect(rule.styleSheet, { ...source, asset:rule.styleSheet.href ?? source.asset });
    }
  }

  for (const [sheetIndex, sheet] of [...document.styleSheets,...document.adoptedStyleSheets].entries()) {
    if (sheet.disabled || (sheet.media?.mediaText && !matchMedia(sheet.media.mediaText).matches)) continue;
    const asset = sheet.href ? new URL(sheet.href).pathname.split('/').at(-1) : null;
    collect(sheet, { asset, sheetIndex, hierarchy:[], contexts:[] });
  }

  function logicalSides(style) {
    const { writingMode, direction } = style;
    if (writingMode === 'horizontal-tb') return { 'block-start':'top', 'block-end':'bottom', 'inline-start':direction === 'rtl' ? 'right' : 'left', 'inline-end':direction === 'rtl' ? 'left' : 'right' };
    const inlineStart = (direction === 'rtl') === (writingMode === 'sideways-lr') ? 'top' : 'bottom';
    return { 'block-start':writingMode.endsWith('-rl') ? 'right' : 'left', 'block-end':writingMode.endsWith('-rl') ? 'left' : 'right', 'inline-start':inlineStart, 'inline-end':inlineStart === 'top' ? 'bottom' : 'top' };
  }

  function components(property, style) {
    if (property === 'background') return ['background-color','background-image'];
    if (property === 'outline') return ['outline-color'];
    if (property === 'border' || property === 'border-color') return sides.map(side => `border-${side}-color`);
    const physical = /^border-(top|right|bottom|left)$/u.exec(property)?.[1];
    if (physical) return [`border-${physical}-color`];
    const logical = /^border-((?:block|inline)-(?:start|end))(?:-color)?$/u.exec(property)?.[1];
    return [logical ? `border-${logicalSides(style)[logical]}-color` : property];
  }

  function candidateProperties(component, node, pseudo) {
    const names = [component];
    if (component.startsWith('--')) return names;
    if (component === 'background-color' || component === 'background-image') names.push('background');
    if (component === 'outline-color') names.push('outline');
    const side = /^border-(top|right|bottom|left)-color$/u.exec(component)?.[1];
    if (side) {
      const positions = logicalSides(getComputedStyle(node,pseudo || null));
      const logical = Object.keys(positions).find(key => positions[key] === side);
      const axis = logical.split('-')[0];
      names.push(`border-${side}`, 'border-color', 'border', `border-${logical}`, `border-${logical}-color`, `border-${axis}-color`, `border-${axis}`);
    }
    names.push('all');
    return names;
  }

  function markerValue(name, component) {
    if (name === 'all') return null;
    if (component === 'box-shadow') return `0 0 0 1px ${marker}`;
    if (component === 'scrollbar-color') return `${marker} ${marker}`;
    if (component === 'background-image') return `linear-gradient(${marker},${marker})`;
    if (name === 'outline' || (name.startsWith('border') && !name.endsWith('color'))) return `1px solid ${marker}`;
    return marker;
  }

  function declareStyle(parts) {
    return parts.map(({name,value,important}) => `${name}:${value}${important ? ' !important' : ''};`).join('');
  }

  function selectorFor(node) {
    const parts = [];
    for (let current = node; current && parts.length < 5; current = current.parentElement) {
      if (current.id && document.getElementById(current.id) === current) { parts.unshift('#' + CSS.escape(current.id)); break; }
      const siblings = current.parentElement?.children;
      const index = siblings ? [...siblings].indexOf(current) + 1 : 0;
      parts.unshift(current.localName + (index ? `:nth-child(${index})` : ''));
    }
    return parts.join(' > ');
  }

  function matches(node, candidate, pseudo) {
    let previous = matchesByNode.get(node);
    if (!previous) { previous = new Map(); matchesByNode.set(node,previous); }
    const key = candidate.source.sheetIndex + ':' + candidate.source.hierarchy.join('.') + pseudo;
    if (previous.has(key)) return previous.get(key);
    let match = false;
    try { match = candidate.match.some(part => part.pseudo === pseudo && node.matches(part.selector)); }
    catch { /* Nested or engine-private selectors require a different probe. */ }
    previous.set(key,match);
    return match;
  }

  function trial(style, parts, position, component, read, before) {
    const original = style.cssText;
    const replacements = [...parts];
    const value = markerValue(parts[position].name,component);
    if (value) replacements[position] = { ...parts[position], value };
    else replacements.splice(position,1);
    let after;
    try { style.cssText = declareStyle(replacements); after = normalized(read()); }
    finally { style.cssText = original; }
    if (normalized(read()) !== before || style.cssText !== original) throw Error('CSS-bewijs herstelt de oorspronkelijke toestand niet.');
    return after !== before && (value ? colours(after).includes(marker) : after) ? after : null;
  }

  function author(owner, pseudo, read, before, component) {
    const names = new Set(candidateProperties(component,owner,pseudo));
    if (!pseudo && owner.style) {
      const parts = declarations(owner.style);
      for (let index = parts.length - 1; index >= 0; index--) {
        const part = parts[index];
        if (!names.has(part.name)) continue;
        const after = trial(owner.style,parts,index,component,read,before);
        if (after) return { ...part, selector:selectorFor(owner), origin:'inline', after };
      }
    }
    for (const name of names) {
      const bucket = byProperty.get(name) ?? [];
      for (let index = bucket.length - 1; index >= 0; index--) {
        const { candidate, part, position } = bucket[index];
        if (!matches(owner,candidate,pseudo)) continue;
        const after = trial(candidate.rule.style,candidate.parts,position,component,read,before);
        if (after) return { ...candidate.source, ...part, selector:candidate.rule.selectorText, origin:'stylesheet', after };
      }
    }
    if (!pseudo && owner.hasAttribute(component) && owner.namespaceURI === 'http://www.w3.org/2000/svg') {
      const value = owner.getAttribute(component);
      let after;
      try { owner.setAttribute(component,marker); after = normalized(read()); }
      finally { owner.setAttribute(component,value); }
      if (normalized(read()) !== before) throw Error('SVG-bewijs herstelt de oorspronkelijke toestand niet.');
      if (after !== before && colours(after).includes(marker)) return { name:component, value, selector:selectorFor(owner), origin:'svg-attribuut', after };
    }
    return null;
  }

  function defaultBorder(node, pseudo, read, before, component) {
    if (pseudo || !/^border-(top|right|bottom|left)-color$/u.test(component) || !node.style) return null;
    const side = component.slice(0,-6);
    const computed = getComputedStyle(node);
    const borderStyle = computed.getPropertyValue(side + '-style');
    const borderWidth = computed.getPropertyValue(side + '-width');
    if (!['none','hidden'].includes(borderStyle) || borderWidth !== '0px') return null;
    const original = node.getAttribute('style');
    let after;
    try { node.style.setProperty('color',marker,'important'); after = normalized(read()); }
    finally {
      if (original === null) node.removeAttribute('style');
      else node.setAttribute('style',original);
    }
    if (normalized(read()) !== before) throw Error('De bewijsproef voor currentColor herstelt de oorspronkelijke toestand niet.');
    if (after === before || !colours(after).includes(marker)) return null;
    return { name:component, value:'currentColor', origin:'css-initiële-waarde', selector:selectorFor(node), after,
      evidence:{ testedProperty:'color', borderStyle, borderWidth, paints:false } };
  }

  function trace(node, pseudo, component, depth = 0) {
    const read = () => getComputedStyle(node,pseudo || null).getPropertyValue(component);
    const before = normalized(read());
    let winners = tracesByNode.get(node);
    if (!winners) { winners = new Map(); tracesByNode.set(node,winners); }
    const key = [pseudo,component,before,depth].join(':');
    if (winners.has(key)) return winners.get(key);
    const canInherit = inherited.has(component) || component.startsWith('--');
    let winner = null;
    let owner = node;
    if (pseudo) winner = author(node,pseudo,read,before,component);
    if (!pseudo || canInherit) {
      while (owner && !winner) {
        winner = author(owner,'',read,before,component);
        if (!winner) owner = canInherit ? owner.parentElement : null;
      }
    }
    if (!winner) {
      winner = defaultBorder(node,pseudo,read,before,component);
      owner = node;
    }
    if (winner) {
      winner.owner = selectorFor(owner);
      if (depth < 2) {
        winner.variables = [...new Set(tokens(winner.value))].slice(0,4).map(name => {
          const resolved = normalized(getComputedStyle(owner,owner === node ? pseudo || null : null).getPropertyValue(name));
          const inheritedSource = resolved && colours(resolved).length ? trace(owner,owner === node ? pseudo : '',name,depth+1).winner : null;
          return { name, resolved, source:inheritedSource };
        });
      }
    }
    const result = { before, winner };
    winners.set(key,result);
    return result;
  }

  function usable(node, pseudoName) {
    if (modal && !modal.contains(node) && !node.contains(modal)) return false;
    if (!node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true,contentVisibilityAuto:true})) return false;
    const box = node.getBoundingClientRect();
    if (!box.width || !box.height || box.right <= 0 || box.left >= innerWidth || box.bottom <= 0 || box.top >= innerHeight) return false;
    const x = Math.min(innerWidth-1,Math.max(0,box.x+box.width/2));
    const y = Math.min(innerHeight-1,Math.max(0,box.y+box.height/2));
    const at = document.elementFromPoint(x,y);
    if (at && !node.contains(at) && !at.contains(node)) return false;
    return !['::before','::after'].includes(pseudoName) || !/^(?:none|normal)$/u.test(getComputedStyle(node,pseudoName).content);
  }

  const still = new CSSStyleSheet();
  still.replaceSync('*,:is(*)::before,:is(*)::after{transition:none !important}');
  const sheets = document.adoptedStyleSheets;
  document.adoptedStyleSheets = [...sheets,still];
  try {
    return rows.map(row => {
      const found = new Set(row.done);
      const samples = [];
      let visible = 0;
      for (const part of selectorParts(row.selector)) {
        let visibleNodes;
        try { visibleNodes = [...document.querySelectorAll(part.selector)].filter(node=>usable(node,part.pseudo)).slice(0,16); }
        catch { continue; }
        visible += visibleNodes.length;
        for (const node of visibleNodes) {
          const style = getComputedStyle(node,part.pseudo || null);
          for (const component of components(row.property,style)) {
            const value = normalized(style.getPropertyValue(component));
            const id = `${component}|${value}`;
            if (found.has(id)) continue;
            found.add(id);
            const actual = colours(value);
            const { winner } = trace(node,part.pseudo,component);
            samples.push({ id, component, value, actual, themeColourFound:actual.includes(row.approved), winner,
              element:selectorFor(node), pseudo:part.pseudo || null, text:node.textContent.trim().replace(/\s+/gu,' ').slice(0,60) });
          }
        }
      }
      return { id:row.id, visible, samples };
    });
  } finally { document.adoptedStyleSheets = sheets; }
}

async function createCascadeAudit({c,output,source,version,priorPath = process.env.GC_D36_CASCADE_INPUT}) {
  if (!priorPath) return null;
  const prior = JSON.parse(await fs.readFile(priorPath,'utf8'));
  assert.equal(prior.status,'passed');
  assert.equal(prior.approvedPlanSha256,source.approvedPlanSha256);
  const tracked = prior.applications.filter(row=>row.seen.length&&!row.confirmed.length);
  assert.equal(tracked.length,743,'De oorspronkelijke 743 afwijkingen worden allemaal onderzocht.');
  const entries = new Map(tracked.map(row=>[row.id,{ id:row.id,theme:row.theme,file:row.file,line:row.line,selector:row.selector,property:row.property,
    role:row.role,plannedValue:row.value,approved:row.approved,priorValues:row.values,priorViews:row.seen,observations:[],done:[],evidenced:new Set() }]));
  return {
    async record(theme,label) {
      const view = `${theme}-${label}`;
      const rows = [...entries.values()].filter(row=>row.theme===theme&&row.priorViews.includes(view)&&
        (!row.done.length || !row.priorValues.every(colour=>row.evidenced.has(colour))));
      if (!rows.length) return;
      const rowsForBrowser = rows.map(({id,selector,property,approved,done})=>({id,selector,property,approved,done}));
      const measurements = await c.read(`(${browserCascadeProbe})(${JSON.stringify(rowsForBrowser)})`);
      for (const measured of measurements) {
        const row = entries.get(measured.id);
        for (const sample of measured.samples) {
          row.observations.push({ view, ...sample });
          if (sample.winner) {
            row.done.push(sample.id);
            sample.actual.forEach(colour=>row.evidenced.add(colour));
          }
        }
      }
    },
    async finish(status) {
      const applications = [...entries.values()].map(({done,evidenced,...row})=>({ ...row,
        reproducedPriorValues:row.priorValues.filter(colour=>evidenced.has(colour)) }));
      const counts = {
        measured:applications.filter(row=>row.observations.length).length,
        provenWinner:applications.filter(row=>row.observations.some(observation=>observation.winner)).length,
        measuredWithoutWinner:applications.filter(row=>row.observations.length&&!row.observations.some(observation=>observation.winner)).length,
        notReproduced:applications.filter(row=>!row.observations.length).length,
      };
      await fs.writeFile(path.join(output,'d36-css-winnaars.json'),JSON.stringify({ status:status ?? 'gemeten',version:version ?? prior.version,
        priorVersion:prior.version,priorPath,approvedPlanSha256:source.approvedPlanSha256,
        method:'Werkelijke Chromium-cascade, getest door de declaratie tijdelijk op dezelfde positie en met dezelfde prioriteit te vervangen; berekende waarde en CSS hersteld.',counts,applications },null,2)+'\n');
    },
  };
}

module.exports = { createCascadeAudit, browserCascadeProbe };
