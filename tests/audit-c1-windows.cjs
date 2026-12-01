'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {setTimeout: wait} = require('node:timers/promises');
const {BrowserWindow} = require('electron');

async function runAuditC1Windows({win, app, dialog, output}) {
  const cases = [];
  const windows = () => BrowserWindow.getAllWindows().filter(candidate => candidate !== win);
  const evaluate = (code, target = win) => target.webContents.executeJavaScript(code, true);
  const query = selector => `document.querySelector(${JSON.stringify(selector)})`;
  const action = name => `[data-action="${name}"]`;
  const originalOpen = dialog.showOpenDialog;
  let nativeOpenCalls = 0;
  let status = 'passed';
  let failure;
  async function until(code, label, target = win) {
    for(let i = 0; i < 250; i++) {
      const result = await evaluate(code, target);
      if(result) return result;
      await wait(40);
    }
    throw Error(label);
  }
  async function click(selector, target = win) {
    const node = query(selector);
    await until(`Boolean(${node} && !${node}.disabled)`, selector, target);
    await evaluate(`${node}.click()`, target);
  }
  async function field(name,value) {
    await evaluate(`(() => {
      const input = document.querySelector('[name="${name}"]');
      input.value = ${JSON.stringify(value)};
      input.dispatchEvent(new Event('change', {bubbles:true}));
    })()`);
  }
  async function snapshot(name, target = win) {
    const image = await target.webContents.capturePage({stayHidden: true, stayAwake: true});
    assert.ok(!image.isEmpty(),name);
    await fs.writeFile(path.join(output, name + '.png'), image.toPNG());
  }
  async function waitWindow(title) {
    for(let i = 0; i < 250; i++) {
      const target = windows().find(row => row.getTitle() === title + ' · Guitarist Companion');
      if(target && await evaluate(`Boolean(document.querySelector('#ribbon-tools .ribbon-action-groups'))`,target).catch(()=>false)) return target;
      await wait(40);
    }
    throw Error('Gereedschapsvenster ontbreekt: '+title);
  }
  try {
    await until(`Boolean(document.querySelector('#workspace'))`, 'Werkruimte ontbreekt');
    if(process.env.GC_AUDIT_C1_PROJECT) {
      dialog.showOpenDialog = async () => ({canceled: false, filePaths: [process.env.GC_AUDIT_C1_PROJECT]});
      await click('.workspace-header '+action('open-project'));
      await until(`document.querySelectorAll('#part-tabs [role="tab"]').length === 4`, 'Vier partijen ontbreken');
    } else {
      await click('#c-start '+action('example'));
      await until(`Boolean(document.querySelector('#sheet .music-bar'))`, 'Voorbeeld ontbreekt');
    }
    dialog.showOpenDialog = async () => { nativeOpenCalls++; return {canceled: true, filePaths: []}; };
    await click('.workspace-header '+action('open-project'));
    for(let i=0;i<250&&!nativeOpenCalls;i++)await wait(40);
    assert.equal(nativeOpenCalls,1,'De mapknop bereikt de Windows-bestandskiezer');
    assert.equal(await evaluate('Boolean(document.querySelector("#output-dialog[open]"))'),false,'Er verschijnt geen exportdialoog bij Bestand openen');
    cases.push('Mapknop opent de bestandenroute zonder exportdialoog');

    const paperHeight = 'document.querySelector("#music-sheet").getBoundingClientRect().height';
    const before = await evaluate(paperHeight);
    await click('.transport-bar '+action('ribbon:practice'));
    assert.equal(await evaluate(paperHeight),before);
    assert.equal(await evaluate('getComputedStyle(document.querySelector("#transport-practice-panel")).position'),'absolute');
    await snapshot('oefeninstellingen');
    await evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
    await until('document.querySelector("#transport-practice-panel").hidden','Escape sluit oefeninstellingen niet');
    assert.equal(await evaluate('document.activeElement.dataset.action'),'ribbon:practice');
    cases.push('Oefeninstellingen zonder verlies van bladhoogte en met focusherstel');

    await click(action('ribbon:view'));
    if(await evaluate(query('#ribbon-tools')+'.dataset.commandList')==='false')await click(action('c-command-list'));
    await field('interfaceTheme','dark');
    await field('interfaceScale','125');
    assert.equal(await evaluate('getComputedStyle(document.documentElement).zoom'),'1.25');
    assert.equal(await evaluate('document.documentElement.dataset.interfaceTheme'),'dark');
    const fit = await evaluate(`(() => {
      const bar = document.querySelector('.transport-bar').getBoundingClientRect();
      return bar.top >= 0 && bar.bottom <= innerHeight+2;
    })()`);
    assert.equal(fit,true,'Transportbalk blijft binnen het geschaalde venster');
    await snapshot('donker-125');
    for(const [key,title] of [['chords','Akkoorden'],['tempo','Afspelen'],['layout','Blad']]) {
      await click(action('ribbon:view'));
      await click(action('dock-open:'+key));
      const child = await waitWindow(title);
      child.webContents.setBackgroundThrottling(false);
      await evaluate('document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))',child);
      const measured = await evaluate(`(() => {
        const panel = document.querySelector('#tool-content'), ribbon = panel.querySelector('#ribbon-tools');
        const text = [...panel.querySelectorAll('.c-command-label')].filter(el=>!el.closest('details:not([open])') && el.getClientRects().length);
        const visible = text.filter(el => getComputedStyle(el).position !== 'absolute');
        const bounds = visible.map(el => el.getBoundingClientRect()).filter(rect=>rect.width>0&&rect.height>0);
        const clash = bounds.some((a,i)=>bounds.slice(i+1).some(b=>
          Math.min(a.right,b.right)-Math.max(a.left,b.left)>2 &&
          Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2));
        const badLabel=[...ribbon.querySelectorAll('.button:not(.icon-button)')].find(button=>{
          if(button.closest('details:not([open])')||button.closest('[hidden]')||!button.textContent.trim())return false;
          return button.scrollWidth > button.clientWidth+2;
        });
        const context=panel.querySelector('.harmony-context-strip');
        return {theme:document.documentElement.dataset.interfaceTheme, zoom:getComputedStyle(document.documentElement).zoom,
          display:getComputedStyle(ribbon).display, clash, badLabel:badLabel?.textContent.trim(), labelCount:visible.length,
          contextBackground:context?getComputedStyle(context).backgroundColor:null,
          width:panel.clientWidth, contentWidth:panel.scrollWidth};
      })()`,child);
      await snapshot('los-venster-'+key, child);
      assert.equal(measured.theme,'dark');
      assert.equal(measured.zoom,'1.25');
      assert.equal(measured.display,'block');
      assert.equal(measured.clash,false,JSON.stringify(measured));
      assert.equal(measured.badLabel,undefined,JSON.stringify(measured));
      assert.ok(measured.contentWidth <= measured.width+2,JSON.stringify(measured));
      if(key==='chords'){
        assert.ok(measured.labelCount>0,JSON.stringify(measured));
        assert.equal(measured.contextBackground,'rgb(32, 47, 67)');
        await click(action('progression:cards'), child);
        await until('Boolean(document.querySelector("dialog.progression-dialog[open] [data-p-strip]"))','Kaarten opent vanuit los akkoordvenster');
        await click('dialog.progression-dialog [data-p-action="close"]');
      }else{
        const selector=key==='tempo'?'[data-form="tempo-settings"] [name="bpm"]':'[data-form="quick-layout"] [name="fitPages"]';
        const value=key==='tempo'?'180':'3';
        const node=query(selector);
        await evaluate(`(() => {
          const field=${node};
          field.value=${JSON.stringify(value)};
          field.dispatchEvent(new Event('change',{bubbles:true}));
        })()`,child);
        await until(`${node}?.value===${JSON.stringify(value)}`, 'Wijziging bereikt hoofdvenster: '+title);
      }
      await click('#dock-self',child);
      await until(`Boolean(document.querySelector(${JSON.stringify('#tab-'+key+'[aria-selected="true"]')}))`,'Vastzetten activeert '+title);
      cases.push(title+' los, leesbaar en teruggezet');
    }
    await click(action('ribbon:view'));
    await field('interfaceTheme','contrast');
    await field('interfaceScale','100');
    assert.equal(await evaluate('document.documentElement.dataset.interfaceTheme'),'contrast');
    win.webContents.debugger.attach('1.3');
    await win.webContents.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width:780,height:620,deviceScaleFactor:1,mobile:false});
    await until('innerWidth===780','Kies een venster van 780 px');
    assert.equal(await evaluate('document.querySelector("#music-sheet").getBoundingClientRect().width > 590'),true);
    const narrowCapture=await win.webContents.debugger.sendCommand('Page.captureScreenshot',{format:'png'});
    await fs.writeFile(path.join(output,'hoog-contrast-smal.png'),Buffer.from(narrowCapture.data,'base64'));
    await win.webContents.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');
    await click(action('ribbon:view'));
    await field('interfaceTheme','light');
    assert.equal(await evaluate('document.documentElement.dataset.interfaceTheme'),'light');
    cases.push('Donker en hoog contrast, schaal 125% en smal venster 780 px');
  } catch(error) {
    status='failed';
    failure=error.stack+String(await evaluate("document.body.innerText.slice(0,900)").catch(()=> ""));
    throw error;
  } finally {
    dialog.showOpenDialog=originalOpen;
    await fs.writeFile(path.join(output,'audit-c1-windows.json'),JSON.stringify({status, version:app.getVersion(),packaged:app.isPackaged,cases,failure},null,2));
  }
}

module.exports={runAuditC1Windows};
