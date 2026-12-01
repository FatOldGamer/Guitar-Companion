'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {setTimeout: wait} = require('node:timers/promises');

async function runAuditC1Theory({win, app, dialog, output}) {
  const project = process.env.GC_AUDIT_C1_PROJECT;
  assert(project, 'Zet GC_AUDIT_C1_PROJECT op het vierpartijenproject Big Butter and Egg Man');
  const contents = win.webContents;
  const evaluate = code => contents.executeJavaScript(code, true);
  const node = selector => `document.querySelector(${JSON.stringify(selector)})`;
  const cases = [];
  const errors = [];
  const originalOpen = dialog.showOpenDialog;
  const recordError = event => { if (event.level === 'error' || event.level === 3) errors.push(event.message); };
  contents.on('console-message',recordError);
  dialog.showOpenDialog = async () => ({canceled:false,filePaths:[project]});

  async function until(expression,label) {
    const deadline = Date.now()+12000;
    while (Date.now()<deadline) {
      const result = await evaluate(expression);
      if (result) return result;
      await wait(35);
    }
    throw Error(label + ' · ' + await evaluate(node('#notice')+'?.textContent||""'));
  }
  async function click(selector) {
    const point = await until(`(()=>{
      const button=${node(selector)};
      if (!button || button.disabled || !button.getClientRects().length) return false;
      button.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
      const box=button.getBoundingClientRect();
      const x=Math.round(box.left+box.width/2),y=Math.round(box.top+box.height/2);
      return button.contains(document.elementFromPoint(x,y)) ? {x,y} : false;
    })()`,selector);
    for (const [type,buttons] of [['mousePressed',1],['mouseReleased',0]]) {
      await contents.debugger.sendCommand('Input.dispatchMouseEvent',{type,buttons,button:'left',clickCount:1,...point});
    }
    await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  }
  async function screenshot(name) {
    const image=await contents.capturePage({stayHidden:true,stayAwake:true});
    assert(!image.isEmpty());
    await fs.writeFile(path.join(output,name+'.png'),image.toPNG());
  }
  function setLevel(selector,level) {
    return evaluate(`(()=>{const n=${node(selector)};n.value=${JSON.stringify(level)};n.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  }

  try {
    if (!contents.debugger.isAttached()) contents.debugger.attach('1.3');
    await contents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    await click('.workspace-header [data-action="open-project"]');
    await until(node('.workspace-title h1')+'?.textContent.toLowerCase().includes("big butter and egg man")','Repertoire geopend');
    await click('[data-action="analysis-toggle"]');
    await until(node('#sheet [data-theory-beat="8"]')+'?.textContent.includes("V7/V")','G7 als V7/V bij maat 3');
    await click('#sheet [data-theory-beat="8"]');
    await until(node('.score-theory-dialog [data-theory-explanation]')+'?.textContent.includes("leidt naar C7")','Uitleg van G7');
    await setLevel('.score-theory-dialog [data-theory-level]','expert');
    await until(node('.score-theory-dialog [data-theory-explanation] p:last-child')+'?.textContent.includes("B stijgt een halve toon naar C")','Expert toont de stembeweging');
    await click('.score-theory-dialog [data-theory-listen="selection"]');
    await wait(200);
    assert.equal(await evaluate(node('.score-theory-dialog [data-theory-audio-status]')+'.textContent'),'');
    await click('.score-theory-dialog [data-theory-stop]');
    await screenshot('g7-expert');
    await click('.score-theory-dialog footer [data-theory-close]');
    cases.push('Gitaaranalyse G7–C7–F · V7/V en leidtoon, uitleg, beluisteren, stoppen');

    await click('#part-tabs [data-action="ensemble-view"]');
    await until(`document.querySelectorAll('#ensemble-view .ensemble-track').length>=4`,'Ensembleweergave');
    await click('#ensemble-view [data-theory-part="bb"][data-theory-beat="8"]');
    assert.match(await evaluate(node('.score-theory-dialog-entry strong')+'.textContent'),/A7/);
    assert.match(await evaluate(node('.score-theory-dialog-entry small')+'.textContent'),/G majeur/);
    assert.equal(await evaluate(node('.score-theory-dialog [data-theory-level]')+'.value'),'expert');
    await click('.score-theory-dialog footer [data-theory-close]');
    assert(await evaluate('!document.querySelector("#ensemble-view").hidden'));
    await screenshot('ensemble-analyse');
    cases.push('Analyse van geschreven Bes-trompet in ensemble met behoud van de vier partijen');

    await click('#part-tabs [role="tab"][data-action="part-switch:bb"]');
    await click('[data-action="ribbon:chords"]');
    await evaluate(`(()=>{const field=document.querySelector('[data-c-filter]');field.value='toonladder';field.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    await click('#ribbon-tools [data-action="harmony-tool:scales"]');
    await until(node('dialog.harmony-dialog[open] [name="scaleRoot"]')+'?.value==="G"','Toonladder in geschreven G voor Bes-trompet');
    assert.equal(await evaluate(node('dialog.harmony-dialog h2')+'.textContent'),'Toonladders onderzoeken');
    assert.equal(await evaluate(node('dialog.harmony-dialog[open] svg.harmony-neck')+'===null'),true);
    assert.equal(await evaluate(node('#ribbon-tools')+'.getClientRects().length'),0);
    assert(await evaluate(node('dialog.harmony-dialog footer')+'.getBoundingClientRect().bottom<=innerHeight'));
    await click('dialog.harmony-dialog [data-h-action="audition-preview"]');
    await wait(200);
    assert.equal(await evaluate(node('dialog.harmony-dialog footer .harmony-status')+'.textContent'),'');
    await click('dialog.harmony-dialog [data-h-action="stop"]');
    await screenshot('trompet-toonladder');
    await click('dialog.harmony-dialog header [data-h-action="close"]');
    cases.push('Toonladder op melodie-instrument als aparte zijwerkbank met vaste luisterknoppen');

    await click('[data-action="analysis-toggle"]');
    assert.equal(await evaluate('document.querySelectorAll("#sheet .score-theory-band").length'),0);
    assert.equal(await evaluate(node('#project-state')+'.textContent'),'Opgeslagen');
    assert.deepEqual(errors,[]);
  } catch(error) {
    await screenshot('mislukte-theoriestap').catch(()=>{});
    throw error;
  } finally {
    dialog.showOpenDialog=originalOpen;
    contents.off('console-message',recordError);
    await fs.writeFile(path.join(output,'audit-c1-theory.json'),JSON.stringify({version:app.getVersion(),packaged:app.isPackaged,cases,errors},null,2)+'\n');
  }
}

module.exports = {runAuditC1Theory};
