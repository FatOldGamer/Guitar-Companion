'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

const expectedMissing = 3560;
const rank = {
  visible: 9, root: 8, outside: 7, occluded: 6, hidden: 5, pseudo: 4,
  absent: 3, unsupported: 2, conditional: 1,
};

function unreachedReason(row) {
  if (!['absent','conditional','unsupported'].includes(row.best)) return undefined;
  if (row.best === 'unsupported') return { category:'dom-query', evidence:row.selector };
  if (row.selector.split(',').every(selector=>/#workspace:not\(\[data-station\]\)/u.test(selector))) {
    return { category:'workspace-without-station', evidence:'De werkruimte in src/main.mjs draagt altijd data-station.' };
  }
  const conditions = Object.keys(row.inactiveCounts);
  if (row.best === 'conditional') return { category:'inactive-css-condition', evidence:conditions };
  const meaningfulConditions = conditions.filter(condition=>condition !== '@media screen');
  if (meaningfulConditions.length) return { category:'conditional-selector', evidence:meaningfulConditions };
  if (!row.stylesheetDeclarations.length) return { category:'no-cssom-match', evidence:row.selector };
  const interactive = [...new Set(row.selector.match(/(?<!:):(?:hover|active|focus(?:-visible|-within)?|checked|disabled|invalid|placeholder-shown|user-invalid)\b/gu) ?? [])];
  if (interactive.length) return { category:'interaction-selector', evidence:interactive };
  const transient = [...new Set(row.selector.match(/(?:recognition-steps|task-progress[\w-]*|import-error|is-invalid|is-error|notice\.error|progression-calculating|aria-invalid)/gu) ?? [])];
  if (transient.length) return { category:'transient-selector', evidence:transient };
  return { category:'selector-unmatched', evidence:row.selector };
}

function reachabilityScreen(rows) {
  // The evaluator runs inside the active Electron renderer. Its state tests do not
  // insert elements or force pseudo-classes merely to make a selector match.
  const { innerWidth: width, innerHeight: height } = window;
  const top = [...document.querySelectorAll('dialog:modal')].at(-1);
  const outlines = new Map();
  const states = new Map();

  function splitList(selector) {
    let depth = 0, quote = '', start = 0;
    const list = [];
    for (let index = 0; index < selector.length; index++) {
      const character = selector[index];
      if (character === '\\') { index++; continue; }
      if (quote) { if (character === quote) quote = ''; continue; }
      if (character === '"' || character === "'") { quote = character; continue; }
      if ('(['.includes(character)) depth++;
      if (')]'.includes(character)) depth--;
      if (character === ',' && !depth) {
        list.push(selector.slice(start, index).trim());
        start = index + 1;
      }
    }
    return [...list, selector.slice(start).trim()];
  }

  function bounds(node) {
    if (outlines.has(node)) return outlines.get(node);
    const style = getComputedStyle(node);
    const box = node.getBoundingClientRect();
    const base = { left: 0, top: 0, right: width, bottom: height };
    const parent = node.parentElement ? bounds(node.parentElement).clip : base;
    const clip = { ...parent };
    if (node !== document.body && node !== document.documentElement) {
      if (style.overflowX !== 'visible') {
        clip.left = Math.max(clip.left, box.left);
        clip.right = Math.min(clip.right, box.right);
      }
      if (style.overflowY !== 'visible') {
        clip.top = Math.max(clip.top, box.top);
        clip.bottom = Math.min(clip.bottom, box.bottom);
      }
    }
    const result = { style, box, clip, parent };
    outlines.set(node, result);
    return result;
  }

  function nodeState(node, pseudo) {
    if (node === document.documentElement && !pseudo) return 'root';
    if (!node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true })) return 'hidden';
    const { box, parent, style } = bounds(node);
    if (box.width <= 0 && box.height <= 0) return 'hidden';
    if (pseudo === 'placeholder' && !node.matches(':placeholder-shown')) return 'pseudo';
    if (pseudo === 'selection' && !String(document.getSelection())) return 'pseudo';
    if (pseudo === 'backdrop' && !node.matches('dialog:modal')) return 'pseudo';
    if (['before', 'after', 'marker'].includes(pseudo) && getComputedStyle(node, `::${pseudo}`).content === 'none') return 'pseudo';
    if (['before', 'after'].includes(pseudo) && getComputedStyle(node, `::${pseudo}`).content === 'normal') return 'pseudo';
    if (top && !top.contains(node) && !node.contains(top)) return 'occluded';
    const left = Math.max(box.left - 0.1, parent.left), right = Math.min(box.right + 0.1, parent.right);
    const upper = Math.max(box.top - 0.1, parent.top), lower = Math.min(box.bottom + 0.1, parent.bottom);
    if (left >= right || upper >= lower) return 'outside';
    if (style.pointerEvents === 'none') return 'visible';
    for (const [horizontal, vertical] of [[0.5, 0.5], [0.2, 0.2], [0.8, 0.8]]) {
      const at = document.elementFromPoint(left + (right-left)*horizontal, upper + (lower-upper)*vertical);
      if (at && (node.contains(at) || at.contains(node))) return 'visible';
    }
    return 'occluded';
  }

  function scan(selector) {
    if (states.has(selector)) return states.get(selector);
    const result = {}, visible = [];
    for (const member of splitList(selector)) {
      const pseudo = /::?(before|after|placeholder|marker|selection|backdrop)\s*$/u.exec(member);
      let matches;
      try { matches = document.querySelectorAll(pseudo ? member.slice(0, pseudo.index).trim() || '*' : member); }
      catch { result.unsupported = (result.unsupported ?? 0) + 1; continue; }
      if (!matches.length) result.absent = (result.absent ?? 0) + 1;
      for (const node of matches) {
        const status = nodeState(node, pseudo?.[1]);
        result[status] = (result[status] ?? 0) + 1;
        if (status === 'visible' && visible.length < 16) visible.push({node,pseudo:pseudo?.[1]});
      }
    }
    const indexed = {result,visible};
    states.set(selector,indexed);
    return indexed;
  }

  function hex(value) {
    if (value.startsWith('#')) {
      return value.length === 4 || value.length === 5
        ? '#' + [...value.slice(1).toLowerCase()].map(char=>char+char).join('')
        : value.toLowerCase();
    }
    const channels = value.match(/[\d.]+/gu)?.map(Number) ?? [];
    if (channels.length < 3) return '';
    if (channels[3] < 1) channels[3] *= 255;
    else channels.length = 3;
    return '#' + channels.map(channel=>Math.round(channel).toString(16).padStart(2,'0')).join('');
  }

  function measuredProperties(property, nodes) {
    const properties = property === 'border' ? ['border-top','border-right','border-bottom','border-left'] : [property];
    return [...new Set(nodes.flatMap(({node,pseudo}) => {
      const style = pseudo ? getComputedStyle(node,`::${pseudo}`) : bounds(node).style;
      return properties.map(name=>style.getPropertyValue(name).trim()).filter(Boolean);
    }))];
  }

  function inactiveConditions(conditions) {
    return conditions.filter(condition => {
      if (condition.startsWith('@media ')) return !matchMedia(condition.slice(7)).matches;
      if (condition.startsWith('@supports ')) return !CSS.supports(condition.slice(10));
      return false;
    });
  }

  return {
    viewport: [width,height], medium: matchMedia('print').matches ? 'print' : 'screen',
    rows: rows.map(({ id, selector, at, property, approved }) => {
      const inactive = inactiveConditions(at);
      if (inactive.length) return { id, statuses: { conditional: 1 }, inactive };
      const { result:statuses, visible } = scan(selector);
      const properties = measuredProperties(property,visible);
      const plannedColour = properties.some(value=>(value.match(/rgba?\([^)]*\)|#[\da-f]{3,8}\b/giu) ?? []).map(hex).includes(approved));
      return { id, statuses, properties, plannedColour };
    }),
  };
}

function stylesheetSelectors(rows) {
  const normalize = value => value.trim().replace(/\s*([>,=+~])\s*/gu, '$1')
    .replace(/(['"])([\w-]+)\1/gu,'$2').replace(/::(before|after)\b/gu,':$1').replace(/\s+/gu,' ');
  const seen = new Map(), unreadable = [];
  const normalizer = new CSSStyleSheet();
  normalizer.insertRule('*{}');
  const selectorRule = normalizer.cssRules[0];
  function members(selector) {
    selectorRule.selectorText = '*';
    try { selectorRule.selectorText = selector; }
    catch { return [normalize(selector)]; }
    const text = selectorRule.selectorText;
    if (text === '*' && selector.trim() !== '*') return [normalize(selector)];
    let depth = 0, quote = '', left = 0;
    const values = [];
    for (let index=0;index<text.length;index++) {
      const character = text[index];
      if (character === '\\') { index++; continue; }
      if (quote) { if (character === quote) quote = ''; continue; }
      if ('\"\''.includes(character)) { quote=character; continue; }
      if ('(['.includes(character)) depth++;
      if (')]'.includes(character)) depth--;
      if (!depth && character===',') { values.push(normalize(text.slice(left,index))); left=index+1; }
    }
    return [...values, normalize(text.slice(left))];
  }
  function walk(rules, href, groups = []) {
    for (const rule of rules) {
      if (rule.selectorText && rule.style) {
        const evidence = { href, selector: rule.selectorText, groups, style:rule.style };
        for (const key of members(rule.selectorText)) {
          const entries = seen.get(key) ?? [];
          entries.push(evidence);
          seen.set(key,entries);
        }
      }
      if (rule.cssRules?.length) {
        const boundary = rule.cssText.slice(0,rule.cssText.indexOf('{')).trim();
        walk(rule.cssRules, href, [...groups, boundary]);
      }
    }
  }
  for (const sheet of document.styleSheets) {
    const href = sheet.href ? new URL(sheet.href).pathname.split('/').at(-1) : '<style>';
    try { walk(sheet.cssRules, href); }
    catch (error) { unreadable.push({ href, error: error.name }); }
  }
  return { unreadable, rows: rows.map(({id,selector,property}) => {
    const selectorMembers = members(selector);
    const candidates = new Map();
    for (const member of selectorMembers) for (const declaration of seen.get(member) ?? []) {
      const value = declaration.style.getPropertyValue(property);
      if (!value) continue;
      const hit = candidates.get(declaration) ?? { href:declaration.href, selector:declaration.selector, groups:declaration.groups, value, matchingMembers:[] };
      hit.matchingMembers.push(member);
      candidates.set(declaration,hit);
    }
    return { id, declarations:[...candidates.values()] };
  }) };
}

async function createReachability(c, source, priorPath) {
  const prior = JSON.parse(await fs.readFile(priorPath, 'utf8'));
  assert.equal(prior.status, 'passed');
  assert.equal(prior.approvedPlanSha256, source.approvedPlanSha256);
  const baseline = prior.applications.filter(row => row.seen.length === 0);
  assert.equal(baseline.length, expectedMissing, 'Het register moet de 3560 ongemeten toewijzingen uit 0.6d.13 bevatten.');
  const data = new Map(source.applications.map(row => [row.id, row]));
  const result = new Map(baseline.map(row => {
    const current = data.get(row.id);
    assert.ok(current && current.theme === row.theme, `Toewijzing ${row.id} ontbreekt of gebruikt een ander thema.`);
    return [row.id, { ...current, occurrences: [], stateTotals: {}, inactiveCounts: {}, best:'', computedValues:[], approvedScenes:[] }];
  }));
  const probes = Object.groupBy([...result.values()], row=>row.theme);
  const scenes = [];
  let styles = null;

  async function record(theme, label, context = c) {
    if (!styles) {
      const descriptors = [...result.values()].map(({id,selector,property})=>({id,selector,property}));
      styles = await c.read(`(${stylesheetSelectors})(${JSON.stringify(descriptors)})`);
    }
    const sample = probes[theme].map(({id,selector,at,property,approved})=>({id,selector,at,property,approved}));
    const { rows, ...dimensions } = await context.read(`(${reachabilityScreen})(${JSON.stringify(sample)})`);
    assert.equal(rows.length, sample.length);
    const name = `${theme}-${label}`;
    const emulated = dimensions.medium === 'print' || label.includes('emulatie');
    scenes.push({name, theme, detached: context !== c, emulated, ...dimensions});
    for (const { id, statuses, inactive = [], properties = [], plannedColour } of rows) {
      const entry = result.get(id);
      for (const condition of inactive) entry.inactiveCounts[condition] = (entry.inactiveCounts[condition] ?? 0) + 1;
      for (const [state, count] of Object.entries(statuses)) entry.stateTotals[state] = (entry.stateTotals[state] ?? 0) + count;
      const best = Object.keys(statuses).sort((a,b)=>rank[b]-rank[a])[0];
      if (rank[best] > (rank[entry.best] ?? 0)) {
        entry.best = best;
        entry.occurrences = [];
      }
      if (entry.best === best && entry.occurrences.length < 8) entry.occurrences.push({ scene:name, statuses });
      if (statuses.visible) {
        const key = emulated ? 'visibleEmulated' : 'visibleNative';
        entry[key] = (entry[key] ?? 0) + 1;
      }
      for (const value of properties) {
        if (entry.computedValues.length < 24 && !entry.computedValues.includes(value)) entry.computedValues.push(value);
      }
      if (plannedColour && entry.approvedScenes.length < 16) entry.approvedScenes.push(name);
    }
  }

  async function finish(output, failures = [], runtime = {}) {
    const styleById = new Map(styles?.rows.map(row=>[row.id,row.declarations]));
    const rows = [...result.values()].map(row=>{
      const current = { ...row, stylesheetDeclarations:styleById.get(row.id) ?? [] };
      return { ...current, unreached:unreachedReason(current) };
    });
    const grouped = Object.groupBy(rows,row=>row.best || 'not-measured');
    const counts = Object.fromEntries(Object.entries(grouped).map(([state, values])=>[state,values.length]));
    await fs.writeFile(path.join(output, 'd36-bereikbaarheid.json'),JSON.stringify({
      ...runtime, status: !scenes.length ? 'failed' : runtime.status ?? 'passed',
      baseline: prior.version, expectedMissing, counts,
      visibleNative: rows.filter(row=>row.visibleNative).length,
      visibleOnlyEmulated: rows.filter(row=>row.visibleEmulated&&!row.visibleNative).length,
      approvedColourMeasured: rows.filter(row=>row.approvedScenes.length).length,
      approvedPlanSha256: source.approvedPlanSha256, scenes, failures, stylesheetErrors: styles?.unreadable ?? [], rows,
      interpretation: {
        visible: 'Selector gevonden op een zichtbaar schermelement of een zichtbaar gegenereerd pseudo-element.',
        root: 'Selector geldt voor het document. Dit is bewijs van bereik en geen meting van een afzonderlijk geschilderd element.',
        outside: 'Selector heeft een element buiten het zichtbare of niet-afgeknipte deel van de pagina.',
        occluded: 'Selector heeft een element achter een andere laag. Dit bewijst aanwezigheid in de DOM.',
        hidden: 'Selector heeft een verborgen element in de DOM.',
        pseudo: 'Het element bestaat, maar het pseudo-element stond niet getekend.',
        absent: 'Geen element gevonden in de geteste toestanden. Onbereikbaarheid is hiermee niet bewezen.',
        conditional: 'Geen geteste toestand voldeed aan de voorwaarden van de CSS-declaratie.',
        unsupported: 'Selector kon niet met de DOM-query worden getest.',
        stylesheetDeclarations: 'Getroffen selector en eigenschap volgens CSSOM. Een lege lijst bewijst geen ontbrekende regel, bijvoorbeeld door selectorcompactie of een onleesbaar stijlblad.',
      },
    },null,2));
    return { counts, scenes:scenes.length, failures:failures.length };
  }

  return { record, finish };
}

async function extendedCoverageScenes({ c, win, dialog, theme, record, reopen, output, reach }) {
  const { BrowserWindow } = require('electron');
  const originalOpen = dialog.showOpenDialog;
  const station = name => c.click(c.actions(`station:${name}`));
  const combined = record ?? ((label) => reach.record(theme,label));
  const named = (label, screenshot = false) => combined(`extra-${label}`, screenshot);
  const present = selector => c.read(`Boolean(${c.get(selector)}?.getClientRects().length)`);
  const clickIfPresent = async selector => {
    if (!await present(selector)) return false;
    await c.click(selector);
    return true;
  };
  const close = async () => {
    if (await c.read('Boolean(document.querySelector("dialog:modal"))')) await c.key('Escape');
  };
  const clearEditors = async () => {
    await close();
    if (await clickIfPresent(c.actions('builder-cancel'))) {
      await clickIfPresent('dialog:modal [value=open]');
    }
    await close();
  };
  const failures = [];
  async function step(label, task) {
    try { await task(); }
    catch (error) {
      failures.push({ theme, label, reason:error.message });
      await clearEditors();
    }
  }
  async function hover(selector, label) {
    if (!await present(selector)) return;
    const point = await c.read(`(() => {
      const current = ${c.get(selector)};
      current.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
      const box = current.getBoundingClientRect();
      const x = Math.floor(box.left + box.width/2), y = Math.floor(box.top + box.height/2);
      return current.contains(document.elementFromPoint(x,y)) ? {x,y} : null;
    })()`);
    if (!point) return;
    await c.wc.debugger.sendCommand('Input.dispatchMouseEvent',{ type:'mouseMoved', ...point });
    await c.frame();
    await named(label);
    await c.wc.debugger.sendCommand('Input.dispatchMouseEvent',{ type:'mouseMoved', x:0, y:0 });
  }
  async function command(search, action) {
    await c.click('.d5-palette-trigger');
    await c.read(`(() => {const node=document.querySelector('[data-c-global-query]');node.value=${JSON.stringify(search)};node.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    await c.click(`dialog:modal [data-command-action=${JSON.stringify(action)}]:not([data-d5-unavailable])`);
  }
  async function intoView(selector) {
    await c.read(`${c.get(selector)}?.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})`);
    await c.frame();
  }

  await step('partijen en ensemble', async () => {
    await station('write');
    await c.click(c.actions('part-add'));
    await named('partij-toevoegen');
    await close();
    const button = await c.read(`[...document.querySelectorAll('#part-tabs button[data-action]')].find(button=>/alle partijen/i.test(button.textContent))?.dataset.action || ''`);
    if (button) {
      await c.click(c.actions(button));
      await named('ensemble', true);
      await c.click('#part-tabs [role=tab]');
    }
  });

  await step('noten en sneltoetsen', async () => {
    await station('write');
    await c.click('#sheet [data-entry-kind="staff"][data-entry-note-id]');
    if (await clickIfPresent(c.actions('d5-note-pitch'))) {
      await named('exacte-toonhoogte');
      await close();
    }
    const help = { key:'F1',code:'F1',windowsVirtualKeyCode:112 };
    for (const type of ['rawKeyDown','keyUp']) await c.wc.debugger.sendCommand('Input.dispatchKeyEvent',{type,...help});
    if (await c.read('Boolean(document.querySelector(".c-help"))')) {
      await named('sneltoetsenhulp');
      await close();
    }
  });

  await step('akkoordgrepen en naslag', async () => {
    await station('chords');
    await c.click(c.actions('d5-chord:select:0'));
    await hover('#tool-panel .d5-chord-primary','akkoorden-aanwijzen');
    await hover('.d5-chord-stage button','schema-aanwijzen');
    if (await clickIfPresent('#d5-workspace-content .d5-chord-grip[data-action]')) await named('greep-gekozen');
    if (await clickIfPresent(c.actions('d5-chord:compare-grip'))) {
      await named('greep-vergelijken');
      await close();
    }
    if (reach && await clickIfPresent(c.actions('d5-card-window'))) {
      const handle = await c.until(`Boolean(document.querySelector('#workspace'))`, 'werkruimte na openen naslag');
      if (!handle) return;
      let detached;
      for (let attempt=0;attempt<48;attempt++) {
        detached = BrowserWindow.getAllWindows().find(item=>item!==win&&item.getTitle()==='Akkoorden · Guitarist Companion');
        if (detached?.isVisible() && !detached.webContents.isLoading() && await detached.webContents.executeJavaScript('Boolean(document.querySelector(".d5-detached-cards svg"))').catch(()=>false)) break;
        detached = null;
        await new Promise(resolve=>setTimeout(resolve,70));
      }
      if (!detached) throw new Error('Zichtbaar greepvenster met diagrammen ontbreekt.');
      try {
        const read = script=>detached.webContents.executeJavaScript(script,true);
        const actualTheme = await read('document.documentElement.dataset.interfaceTheme||"light"');
        assert.equal(actualTheme,theme);
        await reach.record(theme,'extra-grepen-naslag',{read});
        await fs.writeFile(path.join(output,`${theme}-extra-grepen-naslag.png`),(await detached.webContents.capturePage()).toPNG());
      } finally { detached.close(); }
    }
  });

  await step('kaarten met gekozen greep', async () => {
    await station('chords');
    await c.click(c.actions('progression:cards'));
    if (await clickIfPresent('dialog:modal [data-p-select-bar="0"]')) await named('kaart-geselecteerd');
    await hover('dialog:modal [data-p-field^="symbol:"]','kaart-aanwijzen');
    if (await clickIfPresent('dialog:modal [data-p-action^="strumming:"]')) {
      await named('kaart-aanslag');
      await close();
    }
    await c.click('dialog:modal [data-p-action="close"]');
    await c.key('G','KeyG',10);
    await c.click('dialog:modal [data-p-arrangement-group][open] [data-p-arrangement-grip]');
    await named('kaart-greep-bevestigd');
    await c.click('dialog:modal [data-p-action="step:compare"]:not(:disabled)');
    await c.until(`Boolean(${c.get('dialog:modal [data-p-sheet] [data-measure-index]')})`,'vergelijkblad met gekozen greep');
    await named('kaart-vergelijkblad',true);
    await c.click('dialog:modal [data-p-action="close"]');
  });

  await step('componist en speelduur', async () => {
    await station('write');
    const cleared = await clickIfPresent('#tool-panel [data-action="clear-selection"]');
    if (!cleared) {
      await c.read('document.activeElement?.blur()');
      await c.key('Escape');
    }
    await command('Maten en akkoorden bewerken','composer-open');
    await c.until(`Boolean(${c.get('#chord-builder .builder-measure')})`,'compositiewerkbank zonder actieve selectie');
    await named('compositie-kaarten', true);
    await c.click('#chord-builder [data-builder-select-all]');
    await named('compositie-geselecteerd');
    await c.click('#chord-builder [data-builder-duration]');
    await named('compositie-nootwaarde');
    await close();
    if (await clickIfPresent('#chord-builder .strumming-card-button')) {
      await named('compositie-aanslag');
      await close();
    }
    await c.click(c.actions('builder-mode:text'));
    await c.click('#chord-builder .builder-text summary');
    await named('compositie-tekst');
    await c.click(c.actions('builder-cancel'));
    await c.until(`Boolean(${c.get('#workspace')})`,'terug van compositiewerkbank');
  });

  await step('oefenen en mixer', async () => {
    await station('practice');
    await c.click(c.actions('d5-practice-ladder'));
    await named('oefenladder');
    const solo = '#tool-panel [data-action^="mix-solo:"]';
    await c.click(solo);
    await named('mixer-solo');
    await c.click(solo);
    const mute = '#tool-panel [data-action^="mix-mute:"]';
    await c.click(mute);
    await named('mixer-gedempt');
    await c.click(mute);
    await c.click(c.actions('ribbon:practice'));
    await named('oefeninstellingen', true);
    await clickIfPresent(c.actions('practice-settings-close')) || await c.click(c.actions('ribbon:practice'));
    const tempoDetail = '#tool-panel details:has(#tempo-line-view) > summary';
    if (await clickIfPresent(tempoDetail)) {
      await intoView('#tempo-line-view');
      await named('tempoverloop');
      await c.click('#tool-panel .metronome-options summary');
      await intoView('#tool-panel .metronome-options');
      await named('klikcorrectie');
      await c.click(tempoDetail);
    }
    const countdown = c.actions('tempo-countin');
    if (await c.read(`${c.get(countdown)}?.getAttribute('aria-pressed')==='false'`)) await c.click(countdown);
    await c.click('#transport-play');
    try {
      await c.until(`Boolean(${c.get('#transport-countdown:not([hidden])')}) || ${c.get('#transport-position')}?.textContent.includes('Maat ')`, 'aftellen of afspelen');
      await named('oefenen-actief', true);
    } finally { await clickIfPresent('#transport-stop:not(:disabled)'); }
  });

  await step('compact en afdrukmedium', async () => {
    const original = win.getContentSize();
    try {
      win.setContentSize(804, 680);
      await c.until('innerWidth<=810','werkbreedte maximaal 810 px');
      for (const name of ['write','chords','sources','output']) {
        await station(name);
        await named(`smal-${name}`);
      }
      for (const width of [736, 536]) {
        await c.wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width,height:660,deviceScaleFactor:1,mobile:false});
        await c.until(`innerWidth===${width}`,`gesimuleerde werkbreedte ${width} px`);
        for (const name of ['chords','output']) {
          await station(name);
          await named(`emulatie-${width}-${name}`);
        }
      }
    } finally {
      await c.wc.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');
      win.setContentSize(...original);
      await c.until(`innerWidth===${original[0]}&&innerHeight===${original[1]}`,'werkbreedte en werkhoogte zijn hersteld');
    }
    await station('output');
    await c.wc.debugger.sendCommand('Emulation.setEmulatedMedia',{media:'print'});
    try { await named('afdrukmedium'); }
    finally { await c.wc.debugger.sendCommand('Emulation.setEmulatedMedia',{media:''}); }
  });

  if (process.env.GC_D5_PDF_PROJECT) await step('bronvergelijking', async () => {
    const original = process.env.GC_D5_PDF_PROJECT;
    const copy = path.join(output, `${theme}-bronprobe.guitarist`);
    await fs.copyFile(original,copy);
    dialog.showOpenDialog = async()=>({canceled:false,filePaths:[copy]});
    try {
      await c.click(c.actions('d5-project-menu'));
      await c.click('dialog:modal [value=open-project]');
      await c.until(`Boolean(${c.get('dialog:modal [value=open]')})||document.querySelectorAll('#part-tabs [role=tab]').length>=4`,'bronproject met meerdere partijen');
      await clickIfPresent('dialog:modal [value=open]');
      await c.until(`document.querySelectorAll('#part-tabs [role=tab]').length>=4`,'bronpartijen beschikbaar');
      await station('sources');
      await c.until(`Boolean(${c.get('[data-d5-original-rendered]')})`,'originele PDF bekeken');
      await named('oorspronkelijke-bron', true);
      if (await clickIfPresent('.d5-source-issues [data-action^="d5-source:measure:"]')) await named('bron-twijfelmaat');
    } finally { dialog.showOpenDialog = originalOpen; }
  });

  if (process.env.GC_D6_SCAN_PDF) await step('scanvoorbeeld', async () => {
    const copy = path.join(output,`${theme}-scanproef.pdf`);
    await fs.copyFile(process.env.GC_D6_SCAN_PDF,copy);
    dialog.showOpenDialog = async()=>({canceled:false,filePaths:[copy]});
    try {
      await c.click(c.actions('d5-project-menu'));
      await c.click('dialog:modal [value=open-project]');
      await c.until(`Boolean(${c.get('.scan-preview [value=scan]')})`,'scanvoorbeeld vóór herkenning');
      await named('scanvoorcontrole',true);
      await close();
    } finally { dialog.showOpenDialog = originalOpen; }
  });

  await clearEditors();
  if (reopen) {
    const pending = reopen();
    const job = await Promise.race([pending.then(()=>false),c.until(`Boolean(${c.get('dialog:modal [value=open]')})`,'keuze voor onbewaarde wijzigingen').then(()=>true).catch(()=>false)]);
    if (job) await c.click('dialog:modal [value=open]');
    await pending;
  }
  return failures;
}

module.exports = { createReachability, extendedCoverageScenes, unreachedReason };
