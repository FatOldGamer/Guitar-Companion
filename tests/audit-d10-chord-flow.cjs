'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { controls } = require('./audit-d9.cjs');

const primary = '#tool-panel [data-chord-primary-step]';
const step = (id) => `#tool-panel [data-chord-step="${id}"]`;

async function enter(c) {
  const key = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
  await c.wc.debugger.sendCommand('Input.dispatchKeyEvent', { ...key, type: 'keyDown', text: '\r', unmodifiedText: '\r' });
  await c.wc.debugger.sendCommand('Input.dispatchKeyEvent', { ...key, type: 'keyUp' });
  await c.frame();
}

async function observe(c, expected) {
  const [id, label, screenshot, disabled = false] = expected;
  await c.until(`document.querySelector('${primary}')?.dataset.chordPrimaryStep===${JSON.stringify(id)} &&
    document.querySelector('${primary}')?.textContent.trim()===${JSON.stringify(label)}`, label);
  const current = await c.read(`(() => {
    const buttons=[...document.querySelectorAll('${primary}')];
    const bar=document.querySelector('#tool-panel [data-chord-step][aria-current="step"]');
    const button=buttons[0];
    return { current:bar?.dataset.chordStep, step:bar?.querySelector('.step-bar-label')?.textContent.trim(),
      label:button.textContent.trim(), action:button.dataset.action, disabled:button.disabled, controls:buttons.length };
  })()`);
  assert.equal(current.current, id);
  assert.equal(current.label, label);
  assert.equal(current.disabled, disabled);
  assert.equal(current.controls, 1);
  await c.screenshot(screenshot);
  return { ...current, screenshot: `${screenshot}.png` };
}

async function keyboardReview(c) {
  await c.read(`${c.get(step('grips'))}.focus()`);
  await c.key('ArrowLeft');
  assert.equal(await c.read('document.activeElement?.dataset.chordStep'), 'suggest');
  await enter(c);
  await c.until(`document.querySelector('${primary}')?.dataset.chordPrimaryStep==='suggest'`, 'Voltooide stap openen via Enter');
  assert.equal(await c.read('document.activeElement?.dataset.chordPrimaryStep'), 'suggest');
  await c.click(primary);
}

async function currentStepKeyboard(c) {
  await c.read(`${c.get(step('choose'))}.focus()`);
  for (const type of ['rawKeyDown', 'keyUp']) {
    await c.wc.debugger.sendCommand('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  }
  await c.frame();
  const current = await c.read(`(() => {
    const node = document.activeElement;
    return { id:node.dataset.chordStep, current:node.getAttribute('aria-current'),
      disabled:node.disabled || node.getAttribute('aria-disabled') === 'true',
      description:node.getAttribute('aria-describedby'), notice:document.querySelector('#notice')?.textContent };
  })()`);
  assert.deepEqual({ ...current, notice: undefined }, {
    id: 'suggest', current: 'step', disabled: false, description: null, notice: undefined,
  });
  const before = await c.read(`document.querySelector('${primary}').dataset.action`);
  await enter(c);
  assert.equal(await c.read(`document.querySelector('${primary}').dataset.action`), before);
  assert.equal(await c.read('document.activeElement?.dataset.chordStep'), current.id);
  assert.equal(await c.read("document.querySelector('#notice')?.textContent"), current.notice);
  await c.screenshot('stap-0-4-huidige-stap-met-toetsenbord');
  return { ...current, tab: true, enterStayed: true, screenshot: 'stap-0-4-huidige-stap-met-toetsenbord.png' };
}

async function runAuditD10ChordFlow({ win, app, output }) {
  const c = controls(win, output);
  const report = { version: app.getVersion(), visible: win.isVisible(), states: [], errors: [], status: 'running' };
  const errorListener = (event) => {
    if ((event.level === 'error' || event.level === 3) && !event.message.startsWith('ResizeObserver loop completed'))
      report.errors.push(event.message);
  };
  try {
    c.wc.on('console-message', errorListener);
    c.wc.debugger.attach('1.3');
    await c.wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
    await c.until('Boolean(document.querySelector("#workspace[data-station=write]"))', 'Een leeg blad opent');
    if (process.argv.includes('--visible-tool-windows')) assert.equal(report.visible = win.isVisible(), true);
    await c.click(c.actions('station:chords'));
    report.states.push(await observe(c, ['choose', 'Kies akkoord C', 'akkoorden-stap-1-kiezen']));
    const blocked = await c.read(`(() => {
      const button=${c.get(step('apply'))};
      return {disabled:button.getAttribute('aria-disabled'),title:button.title,
        why:document.getElementById(button.getAttribute('aria-describedby'))?.textContent};
    })()`);
    assert.equal(blocked.disabled, 'true');
    assert.match(blocked.title, /Vergelijk eerst het voorstel/);
    assert.match(blocked.why, /Vergelijk eerst het voorstel/);
    await c.click(primary);
    report.states.push(await observe(c, ['suggest', 'Akkoorden voorstellen', 'akkoorden-stap-2-voorstellen']));
    report.currentStepKeyboard = await currentStepKeyboard(c);
    report.unavailableStep = blocked;
    await c.click(primary);
    report.states.push(await observe(c, ['grips', 'Greep kiezen', 'akkoorden-stap-3-grepen']));
    await keyboardReview(c);
    await c.click(primary);
    assert.match(await c.read('document.activeElement?.dataset.action'), /^d5-chord:grip:/);
    await enter(c);
    report.states.push(await observe(c, ['compare', 'Vergelijk greep', 'akkoorden-stap-4-vergelijken']));
    await c.click(primary);
    report.states.push(await observe(c, ['apply', 'Toepassen op maat 1', 'akkoorden-stap-5-toepassen']));
    await c.click(primary);
    report.states.push(await observe(c, ['apply', 'Toegepast op maat 1', 'akkoorden-stap-6-toegepast', true]));
    await c.key('z', 'KeyZ', 2);
    await c.until(`document.querySelector('${primary}')?.dataset.chordPrimaryStep==='suggest'`, 'Ongedaan maken toont opnieuw Voorstellen');
    report.keyboardReview = true;
    report.undo = true;
    assert.deepEqual(report.errors, []);
    report.status = 'passed';
    return 0;
  } catch (error) {
    report.status = 'failed';
    report.error = error.stack;
    throw error;
  } finally {
    c.wc.removeListener('console-message', errorListener);
    if (c.wc.debugger.isAttached()) c.wc.debugger.detach();
    await fs.writeFile(path.join(output, 'opdracht-9-akkoordworkflow.json'), `${JSON.stringify(report, null, 2)}\n`);
  }
}

module.exports = { runAuditD10ChordFlow };
