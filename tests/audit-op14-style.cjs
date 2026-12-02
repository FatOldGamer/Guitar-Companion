'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { BrowserWindow } = require('electron');
const { controls } = require('./audit-d9.cjs');

async function checkWorkspace(c) {
  await c.click(c.actions('d5-settings'));
  const close = 'dialog[open] [data-ui-close]';
  const header = await c.read(`(() => {
    const modal = document.querySelector('dialog[open]');
    const heading = modal.querySelector('.ui-panel-head h2');
    return { title: heading.textContent, transform: getComputedStyle(heading).textTransform,
      closeButton: modal.querySelector('[data-ui-close]').getAttribute('aria-label') };
  })()`);
  assert.deepEqual(header, { title: 'Instellingen', transform: 'none', closeButton: 'Sluiten' });
  await c.screenshot('vensterkop-instelingen');
  await c.click(close);
  await c.until('!document.querySelector("dialog[open]")', 'De knop Sluiten werkt');
  await c.click(c.actions('d5-settings'));
  await c.key('Escape');
  await c.until('!document.querySelector("dialog[open]")', 'Escape sluit Instellingen');
  await c.click(c.actions('station:output'));
  const output = await c.until(`(() => {
    const chip = document.querySelector('.d5-output-panel .ui-choice[aria-pressed=true]');
    const heading = document.querySelector('.d5-output-panel .ui-section-title');
    return chip && heading && { mark: getComputedStyle(chip,'::after').borderBottomWidth,
      label: chip.getAttribute('aria-label'), heading: heading.textContent, transform: getComputedStyle(heading).textTransform };
  })()`, 'Keuze en kop in Uitvoer');
  assert.equal(output.mark, '2px');
  assert.ok(output.label);
  assert.equal(output.transform, 'none');
  await c.screenshot('uitvoer-keuze');
  return { header, output, escape: true, closeButton: true };
}

async function demoCases(c) {
  const combinations = await c.read(`[
    [...document.querySelector('[name=theme]').options].map(option => option.value),
    [...document.querySelector('[name=genre]').options].map(option => option.value)
  ]`);
  assert.deepEqual(combinations.map(values => values.length), [3, 6]);
  const cases = [];
  for (const theme of combinations[0]) for (const genre of combinations[1]) {
    await c.read(`(() => {
      for (const [name,value] of Object.entries(${JSON.stringify({ theme, genre })})) {
        const field = document.querySelector('[name='+name+']');
        field.value = value;
        field.dispatchEvent(new Event('change', {bubbles:true}));
      }
    })()`);
    await c.frame();
    const rendered = await c.read(`(() => {
      const emblem = document.querySelector('[data-demo-emblem] svg');
      const choice = document.querySelector('.ui-choice[aria-pressed=true]');
      const primary = document.querySelector('[data-demo-open]');
      const coords = node => { const r=node.getBoundingClientRect();return [r.x,r.y,r.width,r.height]; };
      return { theme:document.documentElement.dataset.interfaceTheme, genre:document.documentElement.dataset.genre,
        emblem:emblem?.dataset.icon, choice:getComputedStyle(choice,'::after').borderBottomWidth,
        primary:getComputedStyle(primary).backgroundColor, geometry:[coords(choice),coords(primary)],
        visible:[choice,primary].every(node=>node.clientWidth>=node.scrollWidth-1 && node.getClientRects().length) };
    })()`);
    assert.equal(rendered.theme, theme);
    assert.equal(rendered.genre, genre);
    assert.equal(rendered.emblem, 'genre-' + genre);
    assert.equal(rendered.choice, '2px');
    assert.equal(rendered.visible, true);
    if (cases.length) assert.deepEqual(rendered.geometry, cases[0].geometry);
    await c.screenshot(`bouwstenen-${theme}-${genre}`);
    cases.push(rendered);
  }
  await c.click('.ui-choice[aria-pressed=false]');
  await c.click('[data-demo-open]');
  assert.equal(await c.read('document.querySelector("dialog[open] [data-demo-value]").textContent'), 'Letter');
  const foot = await c.read(`(() => {
    const form=document.querySelector('dialog[open] .ui-dialog-foot');
    return [...form.querySelectorAll('button')].map(node=>node.getBoundingClientRect().x);
  })()`);
  assert.ok(foot[0] < foot[1]);
  await c.key('Escape');
  await c.until('!document.querySelector("dialog[open]")', 'Escape sluit het bouwstenenvenster');
  return cases;
}

async function runAuditOp14Style({ win, app, output }) {
  const c = controls(win, output);
  const visible = process.argv.includes('--visible-tool-windows');
  const report = { version: app.getVersion(), status: 'running', packaged: app.isPackaged, visible: false };
  let demo;
  try {
    c.wc.debugger.attach('1.3');
    await c.until('Boolean(document.querySelector("#workspace"))', 'Werkruimte start');
    if (visible) win.show();
    report.visible = win.isVisible();
    report.workspace = await checkWorkspace(c);
    demo = new BrowserWindow({ width: 1024, height: 720, show: visible, webPreferences: { sandbox: true } });
    await demo.loadFile(path.join(app.getAppPath(), 'dist', 'dev', 'style-demo.html'));
    assert.equal(demo.isVisible(), visible);
    const proof = controls(demo, output);
    proof.wc.debugger.attach('1.3');
    await proof.wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
    await proof.until('Boolean(document.querySelector("[data-demo-emblem] svg"))', 'Bouwstenen zijn geladen');
    report.combinations = await demoCases(proof);
    report.status = 'passed';
  } catch (error) {
    report.status = 'failed';
    report.error = error.stack;
    await c.screenshot('fout').catch(() => {});
    throw error;
  } finally {
    if (c.wc.debugger.isAttached()) c.wc.debugger.detach();
    if (demo && !demo.isDestroyed()) demo.destroy();
    await fs.writeFile(path.join(output, 'opdracht-14-bouwstenen.json'), JSON.stringify(report, null, 2));
  }
}

module.exports = { runAuditOp14Style };
