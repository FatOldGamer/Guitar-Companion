'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { controls, fixture, probeTitle } = require('./audit-d9.cjs');
const { observeColors, checkColors } = require('./audit-d29-colors.cjs');

const themes = ['light', 'dark', 'contrast'];
const themeField = 'dialog[open] [name="interfaceTheme"]';
const settings = 'dialog[open] .d5-settings-dialog';
const gallery = 'dialog[open] [data-p-grip-position]';
const progression = 'dialog.progression-dialog[open]';
const primary = '.btn-primary, .primary, .d5-chord-primary, .d5-export-primary';

function measureStyle(primarySelector, modal) {
  const top = [...document.querySelectorAll('dialog[open]')].at(-1);
  const scope = modal ? top : document.querySelector('#tool-panel');
  const stage = modal ? top : document.querySelector('#workspace');
  const visible = (node) => Boolean(node?.getClientRects().length) && getComputedStyle(node).visibility === 'visible';
  const color = (value) => (value.match(/[\d.]+/g) || []).map(Number);
  const over = ([r, g, b, alpha = 1], base) =>
    [r, g, b].map((value, i) => value * alpha + base[i] * (1 - alpha));
  const background = (node) =>
    node ? over(color(getComputedStyle(node).backgroundColor), background(node.parentElement)) : [255, 255, 255];
  const luminance = (rgb) => rgb.map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
  const contrast = (foreground, base) => {
    const pair = [luminance(over(foreground, base)), luminance(base)].sort((a, b) => b - a);
    return +( (pair[0] + 0.05) / (pair[1] + 0.05) ).toFixed(3);
  };
  const style = (node) => {
    const { color: foreground, borderTopColor: border } = getComputedStyle(node);
    const base = background(node);
    return {
      label: (node.matches('input:not([type=checkbox])') ? node.value : node.textContent).trim().replace(/\s+/g, ' '),
      id: node.dataset.stepId ?? node.dataset.action ?? node.dataset.pAction ?? node.value,
      state: node.dataset.stepState ?? null,
      current: node.getAttribute('aria-current'),
      accessibleName: node.getAttribute('aria-label') || node.textContent.trim(),
      disabled: node.matches(':disabled,[aria-disabled=true]'),
      sharedPrimary: node.classList.contains('btn-primary'),
      hovered: node.matches(':hover'),
      foreground,
      background: base,
      border,
      contrast: contrast(color(foreground), base),
    };
  };
  const accentProbe = document.createElement('span');
  accentProbe.style.cssText = 'color: var(--accent); position: absolute; visibility: hidden;';
  scope?.append(accentProbe);
  const accent = color(getComputedStyle(accentProbe).color).slice(0, 3);
  accentProbe.remove();
  const keyChip = stage?.querySelector('.d5-key-chip');
  const primaries = [...(scope?.querySelectorAll(primarySelector) ?? [])].filter(visible).map(style);
  const bars = [...(stage?.querySelectorAll('.step-bar,.d5-chord-taskbar,.d5-source-steps,.chord-workflow-steps') ?? [])]
    .filter(visible)
    .map((bar) => ({
      name: bar.getAttribute('aria-label'),
      shared: bar.classList.contains('step-bar'),
      items: [...bar.querySelectorAll(bar.classList.contains('step-bar') ? 'button' : ':scope > *')].filter(visible).map(style),
    }));
  const sampleSelector = modal ? 'h2,legend,.field > span,.progression-symbol,.progression-bar > header small' : [
    '.workspace-title h1', '.workspace-header kbd', '.transport-bar [data-action="ribbon:practice"]',
    '.d5-source-progress span', '[data-d5-source-message]', '.d5-source-review-controls button:not(.btn-primary)',
    '#d5-schema-title', '#d5-neck-title', '.d5-chord-legend > span', '#sheet-status',
    '.mixer-slider > span', '.transport-range', '.c-transport-summary',
  ].join(',');
  const samples = [...(modal ? top : document).querySelectorAll(sampleSelector)].filter(visible).map(style);
  return {
    theme: document.documentElement.dataset.interfaceTheme,
    title: modal ? top?.querySelector('h2')?.textContent : null,
    station: document.querySelector('#workspace')?.dataset.station,
    viewport: { width: innerWidth, height: innerHeight, deviceScale: devicePixelRatio },
    primary: primaries,
    accent,
    stepBars: bars,
    keyChip: visible(keyChip) ? style(keyChip) : null,
    samples: samples.filter(({ label, disabled }) => label && !disabled),
  };
}

function measureIcons(selector, surface) {
  const root = document.querySelector(selector);
  const trims = (text) => text?.trim().replace(/\s+/g, ' ');
  const nodes = [...(root?.querySelectorAll('button,select,summary,[role="button"]') ?? [])];
  return nodes.map((node) => {
    const container = node.closest('details[data-p-arrangement-group]');
    const id = node.dataset.action ?? node.dataset.pAction ?? node.dataset.stepId ?? (node.name
      ? 'value:' + node.name : container ? 'group:' + container.dataset.pArrangementGroup : undefined);
    const label = trims(node.getAttribute('aria-label') || node.getAttribute('title') ||
      (node.matches('select') ? node.labels?.[0]?.firstChild?.textContent : node.textContent) || node.name);
    const title = node.matches('select') ? node.options[node.selectedIndex]?.textContent : undefined;
    const drawings = [...node.querySelectorAll('svg[data-icon]')];
    const icons = drawings.filter((svg) => !svg.closest('.step-bar-marker')).map((svg) => svg.dataset.icon);
    const markerIcons = drawings.filter((svg) => svg.closest('.step-bar-marker')).map((svg) => svg.dataset.icon);
    const diagram = node.matches('[data-p-arrangement-grip]') ||
      (node.matches('.progression-grip-custom') && Boolean(node.querySelector('svg:not([data-icon])')));
    const density = id?.startsWith('d5-output-density:');
    const value = density || node.matches('select,.progression-grip-chips [data-step-id]') ||
      ['d5-output-style:classical', 'd5-output-style:standard', 'd5-output-paper:a4', 'd5-output-paper:letter',
        'preview:original', 'preview:proposal'].includes(id);
    const exception = id === 'step:range' ? 'Geen passend pictogram voor Bereik in de set.' : null;
    const kind = icons.length ? 'ui-icoon' : diagram ? 'akkoorddiagram' : value ? 'waarde' : 'uitzondering';
    const visible = Boolean(node.getClientRects().length) && getComputedStyle(node).visibility === 'visible';
    const box = node.getBoundingClientRect();
    return {
      surface, id: id || 'label:' + label, label, title, icons, markerIcons, diagram, kind,
      visible, inViewport: visible && box.bottom > 0 && box.right > 0 && box.top < innerHeight && box.left < innerWidth,
      disabled: node.matches(':disabled,[aria-disabled=true]'),
      reason: density ? 'Kiest een indelingswaarde. Lijnen tonen hoeveel witruimte erbij hoort.'
        : kind === 'waarde' ? 'Kiest een waarde.' : kind === 'uitzondering' ? exception : null,
    };
  });
}

async function closeDialog(c) {
  const close = await c.read(`(()=>{const top=[...document.querySelectorAll('dialog[open]')].at(-1);
    return top?.matches(${JSON.stringify(progression)}) ? 'progression' : 'regular';})()`);
  if (close === 'progression') await c.click(progression + ' .progression-header [data-p-action="close"]');
  else await c.click('dialog[open] [value="cancel"]');
  await c.until("!document.querySelector('dialog[open]')", 'Dialoog gesloten');
}

async function openTheme(c, theme) {
  const selector = c.actions('d5-settings');
  const trigger = await c.read(`document.querySelector(${JSON.stringify(selector)})?.getClientRects().length`);
  if (trigger) await c.click(selector);
  else await c.click('.d5-project-genre button');
  await c.until(`Boolean(document.querySelector(${JSON.stringify(settings)}))`, 'Instellingen geopend');
  await c.read(`(()=>{const field=document.querySelector(${JSON.stringify(themeField)});
    field.value=${JSON.stringify(theme)};field.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await c.until(`document.documentElement.dataset.interfaceTheme===${JSON.stringify(theme)}`, 'Thema actief');
}

async function checkStepKeys(c, failures) {
  const buttons = '.d5-chord-taskbar.step-bar [data-step-id]';
  const original = await c.read(`[...document.querySelectorAll(${JSON.stringify(buttons)})].map(node=>node.dataset.stepId)`);
  if (original.length < 2) {
    failures.push('Akkoorden · geen twee toetsenbordstappen');
    return null;
  }
  await c.read(`document.querySelector(${JSON.stringify(buttons)}).focus()`);
  const focused = () => c.read('document.activeElement?.dataset.stepId');
  await c.key('ArrowRight');
  const right = await focused();
  await c.key('ArrowLeft');
  const left = await focused();
  if (right !== original[1] || left !== original[0]) failures.push('Pijltoetsen verplaatsen focus niet naar een andere stap');
  const done = buttons + '[data-step-state="done"][data-action]';
  const action = await c.read(`(()=>{const done=document.querySelector(${JSON.stringify(done)});done?.focus();return done?.dataset.action;})()`);
  let enter = null;
  let clicked = null;
  if (action) {
    const key = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
    await c.wc.debugger.sendCommand('Input.dispatchKeyEvent', { ...key, type: 'keyDown', text: '\r', unmodifiedText: '\r' });
    await c.wc.debugger.sendCommand('Input.dispatchKeyEvent', { ...key, type: 'keyUp' });
    await c.frame();
    const current = () => c.read(`document.querySelector('.d5-chord-taskbar [aria-current="step"]')?.dataset.stepId`);
    enter = await current();
    const [target] = original.filter((id) => action.endsWith(':'+id));
    if (target && enter !== target) {
      await c.click(done);
      clicked = await current();
      failures.push('Enter activeert voltooide stap niet: '+action);
    }
  }
  return { ids: original, right, left, action, enter, clicked };
}

function checkView(report, theme, view, expectedFlow, failures) {
  const name = theme + '/' + view;
  if (report.theme !== theme) failures.push(name + ' · verkeerd thema');
  if (report.primary.length > 1) failures.push(name + ' · meer dan één primaire actie');
  for (const action of report.primary.filter(({ disabled }) => !disabled)) {
    if (action.contrast < 4.5) failures.push(name + ' · primaire actie contrast ' + action.contrast);
    if (action.sharedPrimary && !action.hovered && action.background.join() !== report.accent.join())
      failures.push(name + ' · primaire actie wijkt af van accent ' + action.background.join());
  }
  if (view === 'akkoorden' && !report.keyChip?.label) failures.push(name + ' · toonsoortchip leeg');
  if (view === 'akkoorden' && report.keyChip?.contrast < 4.5) failures.push(name + ' · toonsoortchip contrast ' + report.keyChip.contrast);
  for (const sample of report.samples) {
    if (sample.contrast < 4.5) failures.push(name + ' · ' + sample.label + ' · contrast ' + sample.contrast);
  }
  if (expectedFlow && !report.stepBars.length) failures.push(name + ' · geen stappenbalk');
  for (const bar of report.stepBars) {
    if (!bar.shared) failures.push(name + ' · gebruikt de oude stappenbalk');
    if (bar.items.filter(({ current }) => current === 'step').length !== 1)
      failures.push(name + ' · één stap met aria-current vereist');
    for (const { accessibleName, contrast, current } of bar.items) {
      if (!accessibleName || contrast < 4.5)
        failures.push(name + ' · stap ' + accessibleName + ' contrast ' + contrast);
      if (current === 'step' && !accessibleName.trim())
        failures.push(name + ' · huidige stap heeft geen toegankelijke naam');
    }
  }
}

function lab([red, green, blue]) {
  const [r, g, b] = [red, green, blue].map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const [x, y, z] = [
    (r * .4124564 + g * .3575761 + b * .1804375) / .95047,
    r * .2126729 + g * .7151522 + b * .072175,
    (r * .0193339 + g * .119192 + b * .9503041) / 1.08883,
  ].map((value) => value > (6 / 29) ** 3 ? Math.cbrt(value) : value / (3 * (6 / 29) ** 2) + 4 / 29);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function deltaE(before, after) {
  const base = lab(before);
  return +Math.hypot(...lab(after).map((value, index) => value - base[index])).toFixed(2);
}

function compareColors(before, after) {
  const changed = [];
  function record(theme, view, element, earlier, current) {
    if (!earlier || !current) return;
    const text = (color) => (color.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    const samples = [['achtergrond', earlier.background, current.background], ['tekst', text(earlier.foreground), text(current.foreground)]];
    for (const [component, oldColor, newColor] of samples) {
      const difference = deltaE(oldColor, newColor);
      if (difference > 6) changed.push({ theme, view, element, component, before: oldColor, after: newColor, deltaE76: difference });
    }
  }
  for (const theme of themes) {
    for (const [view, _after] of Object.entries(after.views[theme])) {
      const _before = before.views[theme][view];
      if (!_before) continue;
      record(theme, view, 'primaire actie', _before.primary[0], _after.primary[0]);
      record(theme, view, 'toonsoortchip', _before.keyChip, _after.keyChip);
      for (const bar of _after.stepBars) {
        const base = _before.stepBars.find(({ name }) => name === bar.name);
        for (const [index, item] of bar.items.entries()) {
          record(theme, view, item.accessibleName, base?.items[index], item);
        }
      }
    }
  }
  return { method: 'CIELAB D65 ΔE76, gemeten tekst en effen achtergronden van kerncomponenten', threshold: 6, changed };
}

async function runAuditD10Style({ win, app, dialog, output }) {
  const before = process.argv.includes('--style-before');
  const fixedViewport = process.argv.includes('--d31-fixed-viewport');
  const c = controls(win, output);
  const previewInput = process.argv.find(arg=>arg.startsWith('--b6-preview='))?.slice(13);
  const preview = previewInput ? await require('./audit-b6-previews.cjs').loadPreview(previewInput, output, app) : null;
  const auditColors = process.argv.includes('--d29-colors');
  const colors = { status: 'running', version: app.getVersion(), before, packaged: app.isPackaged, views: {}, findings: [] };
  const saveColors = () => fs.writeFile(path.join(output, 'd29-themas.json'), JSON.stringify(colors, null, 2) + '\n');
  const project = fixture();
  project.score.origin = { filename: 'Themavoorbeeld.pdf', format: 'PDF' };
  project.score.recognition = { engine: 'Themavoorbeeld', sourceVerified: false };
  project.score.measures[0].reviewRequired = true;
  const filename = path.join(output, 'themavoorbeeld.guitarist');
  await fs.writeFile(filename, JSON.stringify(project));
  const originalOpen = dialog.showOpenDialog;
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filename] });
  c.wc.debugger.attach('1.3');
  const report = { version: app.getVersion(), before, visible: win.isVisible(), views: {}, failures: [] };
  const registeredIcons = new Map();
  const iconReportFile = path.join(output, 'uitvoer-greepvenster-pictogrammen.json');
  const baseReport = process.argv.find((arg) => arg.startsWith('--style-before-report='))?.split('=').slice(1).join('=');
  const filenameForReport = path.join(output, 'stijl-proef.json');
  const save = () => fs.writeFile(filenameForReport, JSON.stringify(report, null, 2) + '\n');
  const station = async (id) => {
    await c.click(c.actions('station:' + id));
    await c.until(`document.querySelector('#workspace')?.dataset.station===${JSON.stringify(id)}`, 'Werkplek ' + id);
  };
  const snapshot = async (theme, name, { modal = false, flow = false } = {}) => {
    const captured = await c.read(`(${measureStyle.toString()})(${JSON.stringify(primary)},${Boolean(modal)})`);
    report.views[theme][name] = captured;
    if (!before) checkView(captured, theme, name, flow, report.failures);
    if (auditColors) {
      await c.frame();
      const image = await c.wc.capturePage();
      const result = await observeColors(c, image, { measureWhites: theme !== 'light', measureChips: name === 'schrijven' });
      colors.views[theme + '/' + name] = result;
      colors.findings.push(...checkColors(theme, name, result));
      await fs.writeFile(path.join(output, theme + '-' + name + '.png'), image.toPNG());
      await saveColors();
    } else if (preview) await preview.capture(c,theme,name);
    else await c.screenshot(theme + '-' + name);
    await save();
  };
  const registerIcons = async (selector, surface, state) => {
    for (const action of await c.read(`(${measureIcons.toString()})(${JSON.stringify(selector)},${JSON.stringify(surface)})`)) {
      const { visible, inViewport, disabled, ...properties } = action;
      const key = surface + '/' + action.id;
      const item = registeredIcons.get(key) ?? { ...properties, locations: [] };
      if (visible && !item.locations.some((location) => location.visible)) Object.assign(item, properties);
      item.locations.push({ state, label: properties.label, kind: properties.kind, icons: properties.icons, visible, inViewport, disabled });
      registeredIcons.set(key, item);
    }
    await fs.writeFile(iconReportFile, JSON.stringify([...registeredIcons.values()], null, 2));
  };
  try {
    if(fixedViewport){
      win.setContentSize(1424,921);
      await c.until('innerWidth===1424 && innerHeight===921', 'Vergelijkingsvenster 1424 bij 921');
    }
    await c.key('o', 'KeyO', 2);
    await c.until(`document.querySelector(".workspace-title h1")?.textContent===${JSON.stringify(probeTitle)}`, 'Voorbeeld openen');
    if (process.argv.includes('--visible-tool-windows')) {
      for (let i = 0; i < 30 && !win.isVisible(); i++) await delay(60);
      report.visible = win.isVisible();
      assert.ok(report.visible, 'Zichtbaar Windows-venster vereist');
    }
    for (const theme of preview ? themes.slice(0,2) : themes) {
      report.views[theme] = {};
      await station('write');
      await openTheme(c, theme);
      await snapshot(theme, 'instellingen', { modal: true });
      await closeDialog(c);
      await c.click('#sheet [data-entry-kind="staff"][data-entry-note-id]');
      await snapshot(theme, 'schrijven');
      await station('chords');
      await c.click(c.actions('d5-chord:select:0'));
      await snapshot(theme, 'akkoorden', { flow: true });
      await c.click(c.actions('progression:cards'));
      await c.until(`Boolean(document.querySelector(${JSON.stringify(progression + ' [data-p-field]')}))`, 'Kaarten geopend');
      await snapshot(theme, 'kaarten', { modal: true });
      await closeDialog(c);
      await c.key('G', 'KeyG', 10);
      await c.until(`Boolean(document.querySelector(${JSON.stringify(gallery)}))`, 'Greepvenster geopend');
      await snapshot(theme, 'greepvenster', { modal: true, flow: true });
      if (!before && theme === 'light') {
        await registerIcons(progression, 'Greepvenster', 'Grepen kiezen');
        await c.click(progression + ' .progression-footer [data-p-action="step:compare"]');
        await c.until(`Boolean(document.querySelector(${JSON.stringify(progression + ' [data-p-action="grip-listen-original"]')}))`, 'Vergelijken geopend');
        await registerIcons(progression, 'Greepvenster', 'Grepen vergelijken');
      }
      await closeDialog(c);
      await station('practice');
      await snapshot(theme, 'oefenen');
      await station('sources');
      await snapshot(theme, 'bronnen', { flow: true });
      await station('output');
      await snapshot(theme, 'uitvoer');
      if (!before && theme === 'light') await registerIcons('#tool-panel', 'Uitvoer', 'Standaard');
    }
    if (!before) {
      await station('chords');
      await c.click(c.actions('d5-chord:select:0'));
      report.stepKeys = await checkStepKeys(c, report.failures);
      for (const { kind, reason, surface, id, locations } of registeredIcons.values()) {
        if (kind === 'uitzondering' && !reason && locations.some(({ visible }) => visible))
          report.failures.push(surface + ' · pictogram of geldige uitzondering ontbreekt: ' + id);
      }
      if (baseReport) {
        const previous = JSON.parse(await fs.readFile(baseReport, 'utf8'));
        const differences = compareColors(previous, report);
        await fs.writeFile(path.join(output, 'stijl-kleurverschillen.json'), JSON.stringify(differences, null, 2));
      }
    }
  } catch (error) {
    report.failures.push(error.message);
    throw error;
  } finally {
    if (auditColors) {
      colors.status = colors.findings.length || report.failures.length ? 'failed' : 'passed';
      await saveColors();
      if (!before) report.failures.push(...colors.findings);
    }
    report.status = report.failures.length ? 'failed' : 'passed';
    await save();
    await preview?.finish(report.visible);
    dialog.showOpenDialog = originalOpen;
    if (c.wc.debugger.isAttached()) c.wc.debugger.detach();
  }
  assert.deepEqual(report.failures, []);
  return 0;
}

module.exports = { runAuditD10Style };
