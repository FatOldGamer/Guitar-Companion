'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {once} = require('node:events');
const {setTimeout: delay} = require('node:timers/promises');
const {BrowserWindow, screen} = require('electron');

const restart = process.argv.includes('--c3-restart');
const layoutKey = 'guitarist:tool-layout:v3';
const resultsFile = 'audit-c3.json';

function auditProfile(output) {
  const parent = path.dirname(output);
  const profile = path.join(parent,'profile-c3');
  assert.equal(path.basename(output),restart?'herstart':'eerste');
  if (restart) {
    const first = JSON.parse(fs.readFileSync(path.join(parent,'eerste',resultsFile),'utf8'));
    assert.equal(first.status,'passed');
    assert.ok(fs.statSync(profile).isDirectory());
  } else {
    fs.mkdirSync(profile);
  }
  return profile;
}

async function runAuditC3({win,app,output}) {
  const wc = win.webContents;
  const report = {status:'running',version:app.getVersion(),packaged:app.isPackaged,restart,cases:[],errors:[]};
  const get = selector => 'document.querySelector('+JSON.stringify(selector)+')';
  const action = id => '[data-action="'+id+'"]';
  const ribbon = id => '#ribbon-tools '+action(id);
  const evaluation = code => wc.executeJavaScript(code,true);
  const ready = () => evaluation('document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))');
  const mode = () => evaluation(get('#ribbon-tools')+'.dataset.commandList');
  const data = () => evaluation('JSON.parse(localStorage.getItem('+JSON.stringify(layoutKey)+'))?.tools');
  const errorListener = event => {
    if ((event.level==='error'||event.level===3) && !event.message.startsWith('ResizeObserver loop completed')) report.errors.push(event.message);
  };
  const chordTitle = 'Akkoorden · Guitarist Companion';
  const playbackTitle = 'Afspelen · Guitarist Companion';
  const layoutTitle = 'Blad · Guitarist Companion';
  const pitchTask = '#ribbon-tools [data-ribbon-task="compose:toonhoogte"]';
  const oneNote = pitchTask+' [data-ribbon-group="compose:een-noot"]';
  const staffBeat = '#sheet [data-entry-kind="staff"][data-entry-beat="0"]';
  const firstNote = staffBeat+'[data-entry-note-id]';

  async function until(callback, label) {
    for (let attempt=0;attempt<220;attempt++) {
      const result = await callback();
      if (result) return result;
      await delay(50);
    }
    throw Error(label);
  }

  async function click(selector) {
    const point = await until(() => evaluation(`(()=>{
      const node=${get(selector)};
      if (!node||node.disabled||!node.getClientRects().length) return null;
      node.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
      const rect=node.getBoundingClientRect();
      const x=Math.round(rect.left+rect.width/2),y=Math.round(rect.top+rect.height/2);
      const hit=document.elementFromPoint(x,y);
      return node.contains(hit)||node.hasAttribute('data-entry-kind')&&node.closest('svg')?.contains(hit)?{x,y}:null;
    })()`),selector);
    for(const [type,buttons] of [['mousePressed',1],['mouseReleased',0]]) {
      await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type,buttons,button:'left',clickCount:1,...point});
    }
    await ready();
  }

  async function setting(name,value) {
    await evaluation(`(()=>{
      const select=${get('[name="'+name+'"]')};
      select.value=${JSON.stringify(value)};
      select.dispatchEvent(new Event('change',{bubbles:true}));
    })()`);
    await ready();
  }

  async function step(name, work) {
    report.current = name;
    report.cases.push({name,...await work()});
    delete report.current;
  }

  async function screenshot(name) {
    await ready();
    const snapshot = await wc.debugger.sendCommand('Page.captureScreenshot',{format:'png'});
    fs.writeFileSync(path.join(output,name+'.png'),Buffer.from(snapshot.data,'base64'));
  }

  const findWindow = title => BrowserWindow.getAllWindows().find(child => child!==win && child.getTitle()===title);
  const visibleTool = title => {
    const child = findWindow(title);
    return child?.isVisible() && child;
  };
  const rowStatus = key => evaluation(get(ribbon('dock-open:'+key))+'?.closest(".tool-window-row").querySelector("[role=img]").getAttribute("aria-label")');
  function withinDisplay(child) {
    const bounds = child.getBounds();
    const area = screen.getDisplayMatching(bounds).workArea;
    assert.ok(bounds.x>=area.x && bounds.y>=area.y && bounds.x+bounds.width<=area.x+area.width && bounds.y+bounds.height<=area.y+area.height,
      JSON.stringify({bounds,area}));
    return {bounds,area};
  }

  async function checkDynamics() {
    const glyphs = await evaluation(`[...document.querySelectorAll('#ribbon-tools [data-icon^="nt-dyn-"]')].map(svg=>{
      const view=svg.viewBox.baseVal,ink=svg.getBBox(),style=getComputedStyle(svg);
      const tile=svg.parentElement.getBoundingClientRect(),box=svg.getBoundingClientRect();
      return {
        label:svg.closest('[data-composition-tool]').dataset.compositionTool.replace('dynamic-',''),
        height:Number.parseFloat(style.height),width:Number.parseFloat(style.width),tileWidth:tile.width,
        fits:ink.x>=view.x&&ink.y>=view.y&&ink.x+ink.width<=view.x+view.width&&ink.y+ink.height<=view.y+view.height&&box.right<=tile.right,
        usesFont:Boolean(svg.querySelector('text'))
      };
    })`);
    assert.equal(glyphs.length,20);
    assert.ok(glyphs.every(glyph=>glyph.height>=24&&glyph.fits&&!glyph.usesFont),JSON.stringify(glyphs));
    for (const label of ['pppp','ffff','sfpp','sfzp','sffz']) {
      assert.ok(glyphs.find(glyph=>glyph.label===label)?.width>24,label);
    }
    return glyphs;
  }

  async function checkMinimumWindowDynamics() {
    await click(action('ribbon:compose'));
    await click(ribbon('c-command-list'));
    await click(firstNote);
    const original = win.getSize();
    const [width,height] = win.getMinimumSize();
    win.setSize(width,height);
    try {
      let size;
      await until(()=>{
        size=win.getSize();
        return Math.abs(size[0]-width)<=2&&Math.abs(size[1]-height)<=2;
      },'Het Windows-venster staat op de kleinste ondersteunde maat.').catch(error=>{
        throw Error(error.message+' Gevraagd: '+width+'×'+height+', gemeten: '+size.join('×'));
      });

      const views=[];
      for (const theme of ['light','dark','contrast']) {
        await click(action('ribbon:view'));
        await setting('interfaceTheme',theme);
        await click(action('ribbon:expression'));
        for (const list of [false,true]) {
          if (list) await click(ribbon('c-command-list'));
          assert.equal(await mode(),String(list));
          assert.equal(await evaluation('document.documentElement.dataset.interfaceTheme'),theme);
          const glyphs=await checkDynamics();
          const panel=await evaluation(`(()=>{
            const node=document.querySelector('.workspace-tools');
            const buttons=[...node.querySelectorAll('button:has(> svg[data-icon^="nt-dyn-"])')];
            return {
              width:innerWidth,height:innerHeight,pixelRatio:devicePixelRatio,
              extraPixels:node.scrollWidth-node.clientWidth,
              controls:buttons.filter(button=>button.getClientRects().length&&button.getAttribute('aria-disabled')!=='true').length
            };
          })()`);
          assert.ok(panel.extraPixels<=1,JSON.stringify(panel));
          assert.equal(panel.controls,20);
          const view=list?'lijst':'raster';
          views.push({theme,view,icons:glyphs.length,minimumIconHeight:Math.min(...glyphs.map(glyph=>glyph.height)),...panel});
          await screenshot('klein-'+theme+'-'+view);
        }
        await click(ribbon('c-command-list'));
      }
      return {requestedWindow:{width,height},actualWindow:{width:size[0],height:size[1]},views};
    } finally {
      win.setSize(...original);
    }
  }

  async function checkOverflow() {
    const overflow = await evaluation(`['.workspace-tools',${JSON.stringify(pitchTask)},${JSON.stringify(pitchTask+' .ribbon-task-groups')}].map(selector=>{
      const node=document.querySelector(selector);
      return {selector,extraPixels:node.scrollWidth-node.clientWidth};
    })`);
    assert.ok(overflow.every(row=>row.extraPixels<=1),JSON.stringify(overflow));
    return overflow;
  }

  try {
    assert.equal(win.isVisible(),true,'De proef gebruikt een zichtbaar Windows-venster.');
    wc.on('console-message',errorListener);
    wc.debugger.attach('1.3');
    await until(()=>evaluation('Boolean('+get(staffBeat)+')'),'De muziekwerkruimte is geladen.');

    if (restart) {
      await step('Lijstvoorkeur en zichtbare losse vensters herstellen bij een koude herstart',async()=>{
        assert.equal(await mode(),'true');
        const chord = await until(()=>visibleTool(chordTitle),'Het eerder zichtbare venster Akkoorden keert terug.');
        assert.equal(chord.isFocused(),false,'Een hersteld venster krijgt geen focus.');
        assert.equal(win.isFocused(),true,'De hoofdwerkruimte houdt focus.');
        assert.equal(Boolean(visibleTool(playbackTitle)),false);
        assert.equal(Boolean(visibleTool(layoutTitle)),false);
        await click(action('ribbon:view'));
        assert.equal(await rowStatus('tempo'),'Verborgen');
        assert.equal(await rowStatus('layout'),'In het lint');
        await screenshot('vensters-na-herstart');
        return {restored:withinDisplay(chord),mainFocused:win.isFocused(),tempo:await rowStatus('tempo'),layout:await rowStatus('layout')};
      });

      await step('Verborgen venster naar voren halen en weer vastzetten',async()=>{
        await click(ribbon('dock-open:tempo'));
        const tempo = await until(()=>visibleTool(playbackTitle),'Afspelen is zichtbaar na openen vanuit Weergave.');
        await until(()=>tempo.isFocused(),'Het expliciet geopende venster krijgt focus.');
        const position = withinDisplay(tempo);
        win.focus();
        await click(ribbon('dock-place:tempo:ribbon'));
        await until(()=>!findWindow(playbackTitle),'Vastzetten sluit de losse weergave van Afspelen.');
        assert.equal((await data()).tempo.detached,false);
        return position;
      });
    } else {
      await step('N7 · twintig dynamiektekens in Raster met verschillende thema’s',async()=>{
        await click(action('ribbon:expression'));
        assert.equal(await mode(),'false','Raster is de standaard in een nieuw profiel.');
        const glyphs = await checkDynamics();
        await screenshot('dynamiek-raster');
        await click(action('ribbon:view'));
        await setting('interfaceTheme','dark');
        await click(action('ribbon:expression'));
        await checkDynamics();
        await screenshot('dynamiek-donker');
        await wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width:800,height:650,deviceScaleFactor:1,mobile:false});
        await click(action('ribbon:view'));
        await setting('interfaceTheme','contrast');
        await click(action('ribbon:expression'));
        await checkDynamics();
        await screenshot('dynamiek-hoog-contrast-smal');
        return {glyphs};
      });

      await step('N8 · Toonhoogte toont alleen relevante nootinstellingen',async()=>{
        await click(action('ribbon:compose'));
        assert.equal(await evaluation('Boolean('+get(oneNote)+')'),false);
        const raster = await checkOverflow();
        await screenshot('toonhoogte-zonder-selectie');
        await wc.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');
        await click(action('ribbon:view'));
        await setting('interfaceTheme','light');
        await click(action('ribbon:compose'));
        await click(staffBeat);
        await click(ribbon('entry-add'));
        await until(()=>evaluation('Boolean('+get(firstNote)+')'),'Een nieuwe noot is zichtbaar.');
        await click(firstNote);
        const editor = oneNote+' form[data-form="note-pitch"] select[name="pitch"]';
        await until(()=>evaluation('Boolean('+get(editor)+'?.getClientRects().length)'),'De geselecteerde noot heeft een toonhoogteveld.');
        await checkOverflow();
        await screenshot('toonhoogte-met-selectie');
        for (const type of ['rawKeyDown','keyUp']) {
          await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
        }
        await until(()=>evaluation('!'+get(oneNote)),'Na Escape verdwijnt het toonhoogteveld.');
        await click(ribbon('c-command-list'));
        assert.equal(await mode(),'true');
        assert.equal(await evaluation('Boolean('+get(oneNote)+')'),false);
        const list = await checkOverflow();
        return {raster,list};
      });

      if (process.argv.includes('--c4-legibility')) {
        await step('Dynamiek op de minimale Windows-venstermaat in Raster en Lijst',checkMinimumWindowDynamics);
        await click(action('ribbon:compose'));
        if (await mode()==='false') await click(ribbon('c-command-list'));
        await click(action('ribbon:view'));
        await setting('interfaceTheme','light');
      }

      await step('N9 · oude vensterindeling opent geen onverwachte losse vensters',async()=>{
        await evaluation(`localStorage.setItem('guitarist:tool-layout:v2',JSON.stringify({version:2,tools:{chords:{detached:true,area:'ribbon'},tempo:{detached:true,area:'ribbon'},layout:{detached:true,area:'ribbon'}}}));`);
        const loaded = once(wc,'did-finish-load');
        wc.reload();
        await loaded;
        await until(()=>evaluation('Boolean('+get(staffBeat)+')'),'De werkruimte wordt opnieuw geladen.');
        await click(action('ribbon:view'));
        for (const key of ['chords','tempo','layout']) assert.equal(await rowStatus(key),'Verborgen');
        assert.equal(BrowserWindow.getAllWindows().length,1);
        await click(ribbon('dock-reset'));
        assert.equal(await rowStatus('layout'),'In het lint');
      });

      await step('N9 · zichtbare en verborgen vensters bewaren vóór herstart',async()=>{
        await click(ribbon('dock-open:chords'));
        const chord = await until(()=>visibleTool(chordTitle),'Het losse venster Akkoorden opent.');
        win.focus();
        await click(ribbon('dock-open:tempo'));
        const tempo = await until(()=>visibleTool(playbackTitle),'Het losse venster Afspelen opent.');
        const placement = {chords:withinDisplay(chord),tempo:withinDisplay(tempo)};
        assert.notDeepEqual(placement.chords.bounds,placement.tempo.bounds);
        tempo.close();
        await until(async()=>!tempo.isVisible()&&(await data()).tempo.visible===false,'Het sluitkruis bewaart Afspelen als verborgen.');
        assert.equal((await data()).chords.visible,true);
        assert.equal((await data()).layout.detached,false);
        assert.equal(await mode(),'true');
        win.focus();
        await screenshot('vensters-voor-herstart');
        return placement;
      });
    }

    assert.deepEqual(report.errors,[]);
    wc.session.flushStorageData();
    report.status = 'passed';
  } catch (error) {
    report.status = 'failed';
    report.failure = error.stack;
    await screenshot('mislukte-stap').catch(()=>{});
  } finally {
    wc.off('console-message',errorListener);
    fs.writeFileSync(path.join(output,resultsFile),JSON.stringify(report,null,2)+'\n');
  }
  return report.status==='passed'?0:1;
}

module.exports = {auditProfile,runAuditC3};
