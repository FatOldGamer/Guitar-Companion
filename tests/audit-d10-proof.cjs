'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { controls, fixture, probeTitle } = require('./audit-d9.cjs');

async function observeWheels(c, selector) {
  await c.read(`(() => {
    const view = ${c.get(selector)};
    globalThis.d10Wheels=[];
    view.addEventListener('wheel', (event) => {
      const {isTrusted,deltaY,ctrlKey,defaultPrevented,clientX,clientY} = event;
      globalThis.d10Wheels.push({isTrusted,deltaY,ctrlKey,defaultPrevented,clientX,clientY});
    });
  })()`);
}

async function wheelProof(c, viewSelector, measureSelector) {
  const { read, get, frame, until } = c;
  const view = get(viewSelector), measure = get(measureSelector), zoomField = get('#zoom');
  await until(`Boolean(${measure}?.getClientRects().length)`, measureSelector);
  await read(`${measure}.scrollIntoView({block:'center',inline:'center'})`);
  await frame();
  await observeWheels(c, viewSelector);
  const point=await read(`(() => {
    const bar=${measure}.getBoundingClientRect(), display=${view}.getBoundingClientRect();
    return {x:Math.round(Math.max(display.left+10,Math.min(display.right-20,bar.left+bar.width*.57))),
      y:Math.round(Math.max(display.top+10,Math.min(display.bottom-20,bar.top+bar.height*.5)))};
  })()`);
  const rect = () => read(`${measure}.getBoundingClientRect().toJSON()`);
  const level = () => read(`${zoomField}.value`);
  const events = await realWheelSteps(c, { rect, point, view, level });
  const delivered = await read('globalThis.d10Wheels');
  assert.equal(delivered.length, events.length);
  for (const [index, event] of events.entries()) {
    assert.deepEqual(delivered[index], {isTrusted:true,deltaY:event.deltaY,ctrlKey:event.ctrl,
      defaultPrevented:event.ctrl, clientX:point.x, clientY:point.y});
  }
  const maximumDrift = Math.max(...events.map(({drift})=>drift?Math.hypot(drift.x,drift.y):0));
  return { point, maximumDrift, events, delivered };
}

async function realWheelSteps(c, { rect, point, view, level }) {
  const { wc, read, frame, until } = c, events=[];
  for (const [deltaY, ctrl] of [[-100,true],[100,true],[-730,true],[170,true],[85,false]]) {
    const prior = await level(), before = await rect(), scrollBefore = await read(`${view}.scrollTop`);
    const fx = (point.x-before.left)/before.width, fy = (point.y-before.top)/before.height;
    assert.ok(fx >= 0 && fx <= 1 && fy >= 0 && fy <= 1, JSON.stringify({ point,before }));
    await wc.debugger.sendCommand('Input.dispatchMouseEvent', {type:'mouseWheel',...point,deltaY,deltaX:0,modifiers:ctrl?2:0});
    if(ctrl)await until(`document.querySelector('#zoom').value!==${JSON.stringify(prior)}`,'Het Ctrl-wiel verandert het zoomniveau');
    else await until(`${view}.scrollTop!==${scrollBefore}`,'Een gewoon muiswiel scrolt door het blad');
    await frame();
    const next = await level(), after = await rect(), scrollAfter = await read(`${view}.scrollTop`);
    const drift = ctrl ? { x:after.left+after.width*fx-point.x, y:after.top+after.height*fy-point.y } : null;
    if (ctrl) {
      const previousScale = Number(prior);
      if (Number.isFinite(previousScale) && previousScale > 0) {
        assert.ok(deltaY<0?Number(next)>previousScale:Number(next)<previousScale, JSON.stringify({deltaY,prior,next}));
      }
      if (deltaY===170) assert.ok(previousScale>=2.5, 'Diepe zoom vanaf ten minste 250%');
      assert.ok(Math.hypot(drift.x,drift.y)<1, JSON.stringify({deltaY,point,prior,next,drift}));
    }else{
      assert.equal(next,prior);
      assert.ok(scrollAfter>scrollBefore);
    }
    events.push({ deltaY, ctrl, prior, next, drift, scrollBefore, scrollAfter });
  }
  return events;
}

async function outlineProof(c) {
  const { click, actions, read, key, until } = c;
  await click(actions('toggle-outline'));
  await until('!document.querySelector(".score-outline")?.hidden','Structuur is open');
  await read('document.querySelector(".score-outline button").focus()');
  await key('Escape','Escape');
  const state = await read(`({
    hidden:document.querySelector('.score-outline').hidden,
    expanded:document.querySelector('[data-action="toggle-outline"]').getAttribute('aria-expanded'),
    focus:document.activeElement?.dataset.action ?? document.activeElement?.id,
  })`);
  return state;
}

async function captureChordActions(c) {
  await c.click(c.actions('station:chords'));
  await c.click(c.actions('d5-chord:more'));
  return c.read(`Array.from(document.querySelectorAll('#tool-panel [data-action], #d5-workspace-content [data-action]'),control => ({
    action:control.dataset.action,
    icon:control.querySelector('svg[data-icon]')?.dataset.icon ?? null,
    label:control.getAttribute('aria-label')||control.title||control.textContent.trim(),
    visible:Boolean(control.getClientRects().length),
    disabled:control.disabled || control.getAttribute('aria-disabled')==='true',
  }))`);
}

async function runAuditD10Proof({win,app,dialog,output}) {
  const c=controls(win,output), saved=dialog.showOpenDialog;
  const report={version:app.getVersion(),packaged:app.isPackaged,visible:win.isVisible(),status:'running'};
  try {
    c.wc.debugger.attach('1.3');
    await c.wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    await c.until('Boolean(document.querySelector("#workspace"))','Werkruimte opent');
    if(process.argv.includes('--visible-tool-windows'))assert.equal(report.visible=win.isVisible(),true);
    const project=path.join(output,'proef.guitarist');
    await fs.writeFile(project,JSON.stringify(fixture()));
    dialog.showOpenDialog=async()=>({canceled:false,filePaths:[project]});
    await c.key('o','KeyO',2);
    await c.until(`document.querySelector(".workspace-title h1")?.textContent===${JSON.stringify(probeTitle)}`,'Proefproject geopend');
    await c.click(c.actions('station:write'));
    report.paper=await wheelProof(c,'#paper-view','#sheet [data-measure="12"]');
    await c.screenshot('wiel-blad');
    await c.key('0','Digit0',2);
    await c.click(c.actions('ensemble-view'));
    await c.until(`(() => {
      const system = Array.from(document.querySelectorAll('#ensemble-view:not([hidden]) .ensemble-system'))
        .find(node => Number(node.dataset.ensembleFirst) <= 12 && Number(node.dataset.ensembleLast) >= 12);
      if (!system) return false;
      system.scrollIntoView({block:'center', inline:'nearest'});
      return true;
    })()`, 'Virtueel ensemblesysteem met maat 12 in beeld');
    report.ensemble=await wheelProof(c,'#ensemble-view','#ensemble-view .ensemble-track [data-measure="12"]');
    await c.screenshot('wiel-ensemble');
    await c.click(c.actions('part-switch:guitar'));
    await c.key('0','Digit0',2);
    report.outline=await outlineProof(c);
    report.chordControls=await captureChordActions(c);
    assert.deepEqual(report.outline,{hidden:true,expanded:'false',focus:'toggle-outline'});
    report.status='passed';
  }catch(error){
    report.status='failed';
    report.error=error.stack;
    throw error;
  }finally{
    dialog.showOpenDialog=saved;
    if(c.wc.debugger.isAttached())c.wc.debugger.detach();
    await fs.writeFile(path.join(output,'opdracht-11-desktop.json'),JSON.stringify(report,null,2)+'\n');
  }
}

module.exports={runAuditD10Proof};
