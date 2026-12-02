'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { controls } = require('./audit-d9.cjs');
const { configuration, openTool, prepare, tools } = require('./audit-d29-tools.cjs');
const { createPaintedContrast } = require('./d36-painted-contrast.cjs');
const { createCascadeAudit } = require('./audit-d36-cascade.cjs');
const { createReachability, extendedCoverageScenes } = require('./audit-d36-reachability.cjs');

const viewport = [1424, 921];
const themes = ['light', 'dark', 'contrast'];

function colorSamples(rows) {
  const normalize = value => {
    const digits = value.match(/[\d.]+/g)?.map(Number) ?? [];
    if (value.startsWith('#')) {
      const short = value.length === 4 || value.length === 5;
      return short ? '#' + [...value.slice(1).toLowerCase()].map(char => char + char).join('') : value.toLowerCase();
    }
    if (digits.length < 3) return '';
    if (digits[3] < 1) digits[3] *= 255;
    else digits.length = 3;
    return '#' + digits.map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('');
  };
  const colors = value => (value.match(/rgba?\([^)]*\)|#[\da-f]{3,8}\b/giu) ?? []).map(normalize);
  const table = new Map(), styles = new Map(), root = getComputedStyle(document.documentElement);
  const modal = [...document.querySelectorAll('dialog[open]')].at(-1);
  const getStyle = (node, pseudo = '') => {
    const existing = styles.get(node) ?? {};
    if (!(pseudo in existing)) {
      existing[pseudo] = getComputedStyle(node, pseudo || null);
      styles.set(node, existing);
    }
    return existing[pseudo];
  };
  function selectorParts(selector) {
    const parts = [];
    let depth = 0, quote = '', start = 0;
    for (let index = 0; index < selector.length; index++) {
      const character = selector[index];
      if (character === '\\') { index++; continue; }
      if (quote) { if (character === quote) quote = ''; continue; }
      if (character === '"' || character === "'") { quote = character; continue; }
      if (character === '(' || character === '[') depth++;
      if (character === ')' || character === ']') depth--;
      if (character === ',' && !depth) { parts.push(selector.slice(start,index)); start = index + 1; }
    }
    return [...parts, selector.slice(start)];
  }
  function targets(selector) {
    if (table.has(selector)) return table.get(selector);
    const nodes = [];
    try {
      for (const selectorPart of selectorParts(selector)) {
        const pseudo = selectorPart.match(/::?(before|after|placeholder|marker|selection)\s*$/u);
        const base = pseudo ? selectorPart.slice(0, pseudo.index) : selectorPart;
        for (const node of document.querySelectorAll(base.trim() || '*')) {
          if (modal && !modal.contains(node) && !node.contains(modal)) continue;
          if (!node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true })) continue;
          const box = node.getBoundingClientRect();
          if (!box.width || !box.height || box.right <= 0 || box.left >= innerWidth || box.bottom <= 0 || box.top >= innerHeight) continue;
          const pointX = Math.min(innerWidth - 1, Math.max(0, box.x + box.width / 2));
          const pointY = Math.min(innerHeight - 1, Math.max(0, box.y + box.height / 2));
          const atPoint = document.elementFromPoint(pointX, pointY);
          if (atPoint && !node.contains(atPoint) && !atPoint.contains(node)) continue;
          const pseudoName = pseudo ? '::' + pseudo[1] : '';
          const style = getStyle(node, pseudoName);
          if (pseudoName && ['::before','::after'].includes(pseudoName) && /^(?:none|normal)$/u.test(style.content)) continue;
          nodes.push({ node, style, pseudoName });
        }
      }
    } catch { /* Non-DOM selectors, for example print-only rules, have no screen target. */ }
    table.set(selector, nodes);
    return nodes;
  }
  const rgb = value => value.match(/[\d.]+/g)?.map(Number) ?? [0,0,0,0];
  const mix = ([r,g,b,a = 1], bg) => [r,g,b].map((value,index) => value * a + bg[index] * (1-a));
  function surface(node) {
    const paint = getStyle(node);
    if (paint.backgroundImage !== 'none') return null;
    const local = rgb(paint.backgroundColor);
    if (local.length === 3 || local[3] === 1) return local.slice(0,3);
    const backdrop = node.parentElement ? surface(node.parentElement) : [255,255,255];
    return backdrop ? mix(local, backdrop) : null;
  }
  const luminance = color => color.map(value => value / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
    .reduce((sum,value,index) => sum + value * [0.2126,0.7152,0.0722][index], 0);
  function contrast(node, style, pseudoName) {
    if (pseudoName || node.closest(':disabled,[aria-disabled=true],svg,.paper')) return null;
    const text = [...node.childNodes].filter(child => child.nodeType === Node.TEXT_NODE).map(child => child.textContent).join(' ').trim();
    if (!text || style.opacity !== '1') return null;
    const bg = surface(node);
    if (!bg) return null;
    const lightness = [luminance(mix(rgb(style.color),bg)),luminance(bg)].sort((a,b) => b-a);
    return { text: text.slice(0,100), color: normalize(style.color), background: bg.map(x => Math.round(x)), ratio: +((lightness[0]+0.05)/(lightness[1]+0.05)).toFixed(2) };
  }
  const results = [];
  for (const row of rows) {
    if (!row.selector || row.at.some(value => value.startsWith('@media ') && !matchMedia(value.slice(7)).matches)) continue;
    if (row.at.some(value => value.startsWith('@supports ') && !CSS.supports(value.slice(10)))) continue;
    const matches = targets(row.selector);
    if (!matches.length) continue;
    const values = new Set(), findings = [];
    const variable = row.CSSVariable ? colors(root.getPropertyValue(row.CSSVariable))[0] : null;
    for (const { node, style, pseudoName } of matches.slice(0,16)) {
      const properties = row.property === 'border' ? ['border-top','border-right','border-bottom','border-left'] : [row.property];
      for (const property of properties) {
        for (const value of colors(style.getPropertyValue(property))) values.add(value);
      }
      if (row.property !== 'color' || findings.length >= 3) continue;
      const reading = contrast(node, style, pseudoName);
      if (reading && !findings.some(item => item.text === reading.text)) findings.push(reading);
    }
    results.push({ id: row.id, visible: matches.length, agrees: values.has(row.approved), actual: [...values], variable, findings });
  }
  return results;
}

async function setTheme(c, theme, record) {
  await c.click(c.actions('d5-settings'));
  await c.read(`(() => {
    const field = document.querySelector('dialog[open] [name=interfaceTheme]');
    field.value = ${JSON.stringify(theme)};
    field.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await c.until(`document.documentElement.dataset.interfaceTheme === ${JSON.stringify(theme)}`, 'Themakeuze');
  await record('instellingen');
  await c.click('dialog[open] [value=cancel]');
}

async function harmonyScenes(c, record, unavailable) {
  await c.click(c.actions('station:chords'));
  for (const [id,label,selection] of tools) {
    try {
      await openTool(c,id,label,selection);
      await record('harmonie-' + id, id === 'explain');
      await prepare(c,id);
      if (['construct','position','walkdown'].includes(id)) await record('harmonie-' + id + '-keuzes');
      const explanation = 'dialog.harmony-dialog[open] details.harmony-explanation:not([open]) > summary';
      if (await c.read(`Boolean(${c.get(explanation)})`)) {
        await c.click(explanation);
        await record('harmonie-' + id + '-uitleg');
      }
    } catch (error) {
      unavailable.push({ label, reason: error.message });
    } finally {
      if (await c.read('Boolean(document.querySelector("dialog[open]"))')) await c.key('Escape');
    }
  }
}

async function scenes(c, record, holdPdf) {
  const station = name => c.click(c.actions('station:' + name));
  const close = () => c.key('Escape');
  await station('write');
  await record('schrijven');
  await c.click('#sheet [data-entry-kind="staff"][data-entry-note-id]');
  await record('schrijven-selectie');
  await c.click(c.actions('score-theory'));
  await record('theorie', true);
  await close();
  await c.click(c.actions('toggle-outline'));
  await record('structuur');
  await c.click(c.actions('toggle-outline'));
  await c.click('.d5-palette-trigger');
  await record('opdrachtenzoeker');
  await c.wc.debugger.sendCommand('Input.insertText', {text:'onbekende-opdracht-d34'});
  await record('opdrachten-niets-gevonden');
  await close();
  await c.click(c.actions('d5-project-menu'));
  await record('stukmenu');
  await c.click('dialog[open] [value="parts-manager"]');
  await record('partijen');
  await close();
  await c.click(c.actions('d5-project-menu'));
  await c.click('dialog[open] [value="new-score"]');
  await record('nieuw-blad');
  await close();
  await station('chords');
  await c.click(c.actions('d5-chord:select:0'));
  await record('akkoorden', true);
  await c.click(c.actions('d5-chord:more'));
  await c.read(`document.querySelectorAll('.d5-chord-more details').forEach(item => {item.open = true;})`);
  await record('meer-akkoordgereedschap');
  await c.click(c.actions('progression:cards'));
  await record('kaarten', true);
  await close();
  await c.key('G','KeyG',10);
  await record('grepen-kiezen', true);
  const compare = 'dialog[open] .progression-footer [data-p-action="step:compare"]';
  if (await c.read(`Boolean(${c.get(compare)})`)) {
    await c.click(compare);
    await record('grepen-vergelijken');
  }
  await close();
  await station('practice');
  await record('oefenen');
  await c.click('#tool-panel [data-action^="mix-properties:"]');
  await record('instrumentenbibliotheek', true);
  const eq = 'dialog.mixer-properties-modal[open] [data-eq-disclosure] summary';
  await c.click(eq);
  await record('equalizer');
  await close();
  await station('sources');
  await record('bronnen');
  await c.click(c.actions('library-search'));
  await record('muziekbibliotheek');
  await c.click(c.actions('library-close'));
  await station('output');
  await record('uitvoer', true);
  for (const [id,name] of [['style','bladstijl'],['layout','pagina-indeling'],['dimensions','afmetingen']]) {
    await c.click(c.actions('sheet-dialog:' + id));
    await record(name);
    await c.click('#sheet-dialog .editor-preview-side > details > summary');
    await record(name + '-uitleg', id === 'style');
    await c.click('#sheet-dialog [data-action="sheet-dialog-close"]');
  }
  const resume = holdPdf?.();
  try {
    await c.click('#tool-panel [data-action="export-dialog:pdf"]');
    await record('export-pdf');
  } finally { resume?.(); }
  await close();
}

function mergeSample(byId, label, rows) {
  for (const row of rows) {
    const entry = byId.get(row.id);
    entry.seen.push(label);
    if (row.agrees) entry.confirmed.push(label);
    row.actual.forEach(value => entry.values.add(value));
    if (row.variable) entry.resolved = row.variable;
    for (const issue of row.findings) {
      const key = [label, issue.text, ...issue.background, issue.color].join('|');
      if (!entry.findings.has(key)) entry.findings.set(key, { ...issue, view: label });
    }
  }
}

const stats = rows => Object.groupBy(rows, row => row.confirmed.length ? 'doelkleur-gezien' : row.seen.length ? 'element-gezien' : 'geen-schermmeting');

async function runAuditD34Palette({win, app, dialog, output}) {
  const report = { status:'running', version:app.getVersion(), visible:win.isVisible(), packaged:app.isPackaged, viewport, views:[], counts:{}, unavailable:{} };
  const implementation = process.env.GC_D34_COLOUR_IMPLEMENTATION;
  assert.ok(implementation, 'Geen register bij de goedgekeurde rolkleuren.');
  const source = JSON.parse(await fs.readFile(implementation,'utf8'));
  report.approvedPlanSha256 = source.approvedPlanSha256;
  assert.deepEqual(source.counts, { light:44, dark:51, contrast:47, union:104 });
  report.roleColours = {};
  const data = source.applications.map(row => ({ ...row, seen:[], confirmed:[], values:new Set(), findings:new Map() }));
  assert.equal(new Set(data.map(row=>row.id)).size,6080);
  const byId = new Map(data.map(row=>[row.id,row]));
  const c = controls(win,output);
  const originalOpen = dialog.showOpenDialog;
  const originalPrint = c.wc.printToPDF;
  const painted = process.argv.includes('--d36-painted-contrast') ? await createPaintedContrast(c,output,{win,viewport}) : null;
  const cascade = await createCascadeAudit({c,output,source,version:app.getVersion()});
  const coveragePath = process.env.GC_D36_REACHABILITY_INPUT;
  const reach = coveragePath ? await createReachability(c,source,coveragePath) : null;
  const coverageFailures = [];
  let printGate = null;
  const holdPdf = painted ? () => {
    let resume;
    printGate = new Promise(resolve=>{resume=resolve;});
    return () => { printGate=null; resume(); };
  } : null;
  try {
    if (painted) c.wc.printToPDF = async (...args) => { await printGate; return originalPrint.apply(c.wc,args); };
    c.wc.debugger.attach('1.3');
    win.setContentSize(...viewport);
    if (process.argv.includes('--visible-tool-windows')) win.show();
    report.visible = win.isVisible();
    await c.until('innerWidth===1424 && innerHeight===921 && Boolean(document.getElementById("workspace"))', 'Appvenster');
    if (reach) {
      const theme = await c.read('document.documentElement.dataset.interfaceTheme||"light"');
      await reach.record(theme,'lege-werkruimte-bij-start');
    }
    const project = configuration();
    const input = path.join(output,'kleurmeting.guitarist');
    await fs.writeFile(input, JSON.stringify(project));
    dialog.showOpenDialog = async () => ({ canceled:false, filePaths:[input] });
    const reopen = async () => {
      await c.read('document.activeElement?.blur()');
      await c.key('o','KeyO',2);
      await c.until(`document.querySelector('.workspace-title h1')?.textContent === ${JSON.stringify(project.score.title)}`, 'Proefproject');
    };
    for (const theme of themes) {
      await reopen();
      const probes = data.filter(row => row.theme === theme).map(({id,selector,property,at,CSSVariable,approved}) => ({id,selector,property,at,CSSVariable,approved}));
      const record = async (label, screenshot = false) => {
        await c.frame();
        const values = await c.read(`(${colorSamples})(${JSON.stringify(probes)})`);
        const view = `${theme}-${label}`;
        mergeSample(byId,view,values);
        report.views.push({ theme, label, matched:values.length, exact:values.filter(row => row.agrees).length });
        await painted?.record(view);
        if (screenshot) await c.screenshot(view);
        await cascade?.record(theme,label);
        await reach?.record(theme,label);
      };
      await setTheme(c,theme,record);
      const roles = Object.fromEntries(Object.keys(source.definitions).map(name => [name,source.definitions[name]?.[theme]])
        .filter(([, color]) => color));
      if (!process.argv.includes('--d34-palette-baseline')) {
        const computed = await c.read(`Object.fromEntries(${JSON.stringify(Object.keys(roles))}.map(key => [key, getComputedStyle(document.documentElement).getPropertyValue(key).trim()]))`);
        assert.ok(Object.keys(roles).length > 20, `Paletdefinities voor ${theme}`);
        assert.deepEqual(computed, roles, `Opgegeven rolwaarden voor ${theme}`);
        const distinct = [...new Set([...Object.values(computed), ...source.fixed[theme]])].sort();
        assert.deepEqual(distinct, source.colours[theme], `Goedgekeurde kleuren inclusief vaste waarden in ${theme}`);
        report.roleColours[theme] = distinct;
      }
      const unavailable = report.unavailable[theme] = [];
      await harmonyScenes(c,record,unavailable);
      await reopen();
      await scenes(c,record,holdPdf);
      if (reach) {
        const recordExtra = async (label, screenshot = false) => {
          await c.frame();
          await reach.record(theme,label);
          if (screenshot) await c.screenshot(`${theme}-${label}`);
        };
        coverageFailures.push(...await extendedCoverageScenes({c,win,dialog,theme,record:recordExtra,reopen,output,reach}));
      }
      assert.ok(report.views.filter(view=>view.theme===theme).length >= 35, `Onvoldoende metingen in ${theme}`);
    }
    if (!process.argv.includes('--d34-palette-baseline')) assert.equal(new Set(Object.values(report.roleColours).flat()).size,104);
    report.status = 'passed';
  } catch (error) {
    report.status = 'failed';
    report.error = error.stack;
    await c.screenshot('fout').catch(() => {});
    throw error;
  } finally {
    report.counts = Object.fromEntries(Object.entries(stats(data)).map(([key,rows])=>[key,rows.length]));
    report.previouslyUnseenOrUnknown = Object.fromEntries(Object.entries(stats(data.filter(row=>row.baselineCoverage!=='in-beeld-gemeten'))).map(([key,rows])=>[key,rows.length]));
    report.applications = data.map(row => ({ ...row, values:[...row.values], findings:[...row.findings.values()] }));
    await fs.writeFile(path.join(output,'d34-kleurmeting.json'),JSON.stringify(report,null,2));
    await painted?.finish(report);
    await cascade?.finish(report.status);
    await reach?.finish(output,coverageFailures,{
      status:report.status, version:report.version, visible:report.visible, packaged:report.packaged,
    });
    dialog.showOpenDialog = originalOpen;
    c.wc.printToPDF = originalPrint;
    if (c.wc.debugger.isAttached()) c.wc.debugger.detach();
  }
}

module.exports = { runAuditD34Palette };
