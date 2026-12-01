'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {setTimeout: delay} = require('node:timers/promises');

async function runAuditC2({win, app, dialog, output}) {
  const wc = win.webContents;
  const preliminary = process.argv.includes('--c2-raster-preview');
  const sections = [];
  const errors = [];
  const report = {status:'running',version:app.getVersion(),packaged:app.isPackaged,visible:win.isVisible(),preliminary,sections,errors};
  const query = selector => 'document.querySelector('+JSON.stringify(selector)+')';
  const action = id => '[data-action="'+id+'"]';
  const toolbar = id => '#ribbon-tools '+action(id);
  const evaluate = code => wc.executeJavaScript(code,true);
  const ready = () => evaluate('document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))');
  const staffBeat = '#sheet [data-entry-kind="staff"][data-entry-beat="0"]';
  const firstNote = staffBeat+'[data-entry-note-id]';
  const mode = () => evaluate(query('#ribbon-tools')+'.dataset.commandList');
  const listening = event => {
    if((event.level==='error'||event.level===3)&&!event.message.startsWith('ResizeObserver loop completed'))errors.push(event.message);
  };
  async function until(expression,label) {
    for(let i=0;i<200;i++){
      const result=await evaluate(expression);
      if(result)return result;
      await delay(50);
    }
    throw Error(label+' · '+await evaluate('document.querySelector("#notice")?.textContent||""'));
  }
  async function click(selector,{scroll=true}={}) {
    const point=await until(`(()=>{
      const node=${query(selector)};
      if(!node||node.disabled||!node.getClientRects().length)return null;
      if(${scroll})node.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
      const r=node.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);
      const hit=document.elementFromPoint(x,y);
      return node.contains(hit)||node.hasAttribute('data-entry-kind')&&node.closest('svg')?.contains(hit)?{x,y}:null;
    })()`,selector);
    for(const [type,buttons] of [['mousePressed',1],['mouseReleased',0]]){
      await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type,buttons,button:'left',clickCount:1,...point});
    }
    await ready();
  }
  async function step(name, work) {
    const metrics=await work();
    sections.push({name,...metrics});
  }
  async function saveImage(name) {
    await ready();
    const snapshot=await wc.debugger.sendCommand('Page.captureScreenshot',{format:'png'});
    await fs.writeFile(path.join(output,name+'.png'),Buffer.from(snapshot.data,'base64'));
  }
  async function change(name,value) {
    await evaluate(`(()=>{
      const input=${query('[name="'+name+'"]')};
      input.value=${JSON.stringify(value)};
      input.dispatchEvent(new Event('change',{bubbles:true}));
    })()`);
    await ready();
  }
  const glyphMetrics=()=>evaluate(`(()=>{
    const keys=['composition-tool:insert-note','entry-add','composition-tool:delete-notes','entry-delete','composition-tool:tie','composition-tool:slur'];
    return Object.fromEntries(keys.map(key=>{
      const button=[...document.querySelectorAll('#ribbon-tools button[data-action]')].find(node=>node.dataset.action===key);
      const svg=button?.querySelector('svg');
      if(!svg)return [key,null];
      const rect=button.getBoundingClientRect(),style=getComputedStyle(svg);
      return [key,{shape:svg.innerHTML,width:parseFloat(style.width),height:parseFloat(style.height),buttonWidth:rect.width,buttonHeight:rect.height}];
    }));
  })()`);
  const filters=()=>evaluate(`(()=>{
    const field=document.querySelector('#ribbon-tools [data-c-filter]');
    return field?.getAttribute('aria-label')||'';
  })()`);
  async function typeSearch(text) {
    await evaluate(`(()=>{
      const input=document.querySelector('#ribbon-tools [data-c-filter]');
      input.focus();
      input.value=${JSON.stringify(text)};
      input.dispatchEvent(new Event('input',{bubbles:true}));
    })()`);
    await ready();
  }
  async function key(key,code=key,windowsVirtualKeyCode) {
    for(const type of ['rawKeyDown','keyUp']){
      await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode});
    }
    await ready();
  }

  const originalOpen=dialog.showOpenDialog;
  try {
    wc.on('console-message',listening);
    wc.debugger.attach('1.3');
    await wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    await until(`Boolean(${query('#ribbon-tools')} && ${query(staffBeat)})`,'Lege muziekwerkruimte');
    if(preliminary)assert.equal(report.visible,true,'Voorproef gebruikt een zichtbaar Windows-venster');

    await step('N4 · raster en onderscheid tussen directe invoer, dialoog, rust en wissen',async()=>{
      await click(action('ribbon:compose'));
      assert.equal(await mode(),preliminary?'true':'false','Verwachte beginweergave voor nieuw profiel');
      if(preliminary)await click(toolbar('c-command-list'));
      assert.equal(await mode(),'false');
      const metrics=await glyphMetrics();
      for(const [id,m] of Object.entries(metrics)){
        assert.ok(m,id);
        assert.ok(m.width>=24 && m.height>=24,JSON.stringify({id,...m}));
        assert.ok(m.buttonWidth>=34 && m.buttonHeight>=34,JSON.stringify({id,...m}));
      }
      assert.equal(new Set(Object.values(metrics).map(icon=>icon.shape)).size,Object.keys(metrics).length);
      await saveImage('noten-raster');
      await click(staffBeat);
      await until(`${query(toolbar('entry-add'))}?.getAttribute('aria-disabled')==='false'||${query(toolbar('entry-add'))}?.getAttribute('aria-disabled')===null`,'Directe nootinvoer wordt actief');
      await click(toolbar('entry-add'));
      await until(`Boolean(${query(firstNote)})`,'Directe invoer tekent een noot op tel 1');
      assert.equal(await evaluate('Boolean(document.querySelector("[data-form=composition-inline]"))'),false);
      await click(firstNote);
      await saveImage('noten-raster-bewerkbaar');
      await click(toolbar('entry-delete'));
      await until('!'+query(firstNote),'De prullenbak verwijdert de gekozen noot');
      await click('#sheet [data-select-measure="0"]');
      await click(toolbar('composition-tool:insert-note'));
      await until(`Boolean(${query('[data-form="composition-inline"] [name="rest"]')})`,'Noot of rust opent het aparte invoerformulier');
      await click('[data-form="composition-inline"] button.primary');
      await until(`Boolean(${query(firstNote)})`,'Formulier voert de noot in');
      await click(firstNote);
      await click(toolbar('composition-tool:delete-notes'));
      await until('!'+query(firstNote),'Noten naar rusten laat de gekozen noot verdwijnen');
      assert.equal(await evaluate('document.querySelectorAll("#sheet .music-bar").length'),4);
      return {minimumSvgWidth:Math.min(...Object.values(metrics).map(m=>m.width)),minimumTileWidth:Math.min(...Object.values(metrics).map(m=>m.buttonWidth))};
    });

    await step('N4 · donkere weergave en hoog contrast bij 800 px',async()=>{
      await click(action('ribbon:view'));
      await change('interfaceTheme','dark');
      await click(action('ribbon:compose'));
      await saveImage('noten-raster-donker');
      await wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width:800,height:650,deviceScaleFactor:1,mobile:false});
      await click(action('ribbon:view'));
      await change('interfaceTheme','contrast');
      await click(action('ribbon:compose'));
      assert.ok(Object.values(await glyphMetrics()).every(m=>m.width>=24&&m.height>=24));
      assert.equal(await evaluate('document.querySelector(".workspace-tools").scrollWidth <= document.querySelector(".workspace-tools").clientWidth+2'),true);
      await saveImage('noten-raster-hoog-contrast-smal');
      await wc.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');
      await click(action('ribbon:view'));
      await change('interfaceTheme','light');
    });

    if(!preliminary){
      await step('N4 · onderscheidende pictogrammen op alle negen linttabs',async()=>{
        const counts={};
        for(const tab of ['files','compose','measures','expression','chords','tempo','layout','output','view']){
          await click(action('ribbon:'+tab));
          const measured=await evaluate(`(()=>{
            const drawings=new Map();
            let minimum=Infinity,count=0;
            for(const button of document.querySelectorAll('#ribbon-tools .ribbon-action-groups :is([data-c-command],.icon-button)[data-action]')){
              const svg=button.querySelector(':scope > svg.ui-icon');
              if(!svg)continue;
              const measured=getComputedStyle(svg);
              count++;
              minimum=Math.min(minimum,parseFloat(measured.width),parseFloat(measured.height));
              if(button.closest('.tool-window-row')?.querySelector('strong'))continue;
              const key=svg.innerHTML;
              if(!drawings.has(key))drawings.set(key,new Set());
              drawings.get(key).add(button.dataset.action);
            }
            return {minimum,count,duplicates:[...drawings.values()].filter(names=>names.size>1).map(names=>[...names])};
          })()`);
          assert.deepEqual(measured.duplicates,[],tab);
          if(measured.count)assert.ok(measured.minimum>=24,JSON.stringify({tab,...measured}));
          counts[tab]=measured.count;
        }
        return {counts};
      });

      await step('N1 · nootwaarden van lang naar kort en dynamiek van zacht naar luid',async()=>{
        await click(action('ribbon:compose'));
        const getActions=group=>evaluate(`[...document.querySelectorAll(${JSON.stringify('#ribbon-tools [data-ribbon-group="'+group+'"] [data-composition-tool]')})].map(node=>node.dataset.compositionTool)`);
        const durations=['whole','half','quarter','eighth','sixteenth','thirtysecond','duration-custom'];
        const dynamics=['pppp','ppp','pp','p','mp','mf','f','ff','fff','ffff'].map(value=>'dynamic-'+value);
        assert.deepEqual(await getActions('compose:nootwaarde'),durations);
        await click(action('ribbon:expression'));
        assert.deepEqual((await getActions('expression:dynamiekpalet')).slice(0,10),dynamics);
        await saveImage('dynamiek-raster');
        await click(toolbar('c-command-list'));
        assert.equal(await mode(),'true');
        assert.equal(await evaluate(`['p','mf','f'].every(level=>!document.querySelector('#ribbon-tools [data-composition-tool="dynamic-'+level+'"]').closest('[data-ribbon-more]'))`),true);
        await saveImage('dynamiek-lijst');
        await click(toolbar('c-command-list'));
      });

      const fixture=process.env.GC_AUDIT_C2_PROJECT;
      assert(fixture,'Een vierpartijenproef is nodig.');
      const local=path.join(output,'proef.guitarist');
      await fs.copyFile(fixture,local);
      dialog.showOpenDialog=async()=>({canceled:false,filePaths:[local]});
      await click('.workspace-header '+action('open-project'));
      await click('dialog[open] [value="open"]');
      await until(`document.querySelectorAll('#part-tabs [role="tab"]').length===4`,'Vier partijen geladen');
      await wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width:1200,height:620,deviceScaleFactor:1,mobile:false});
      await ready();

      await step('N2 · tabwissel brengt het lint omhoog, ook met alle partijen in beeld',async()=>{
        await click(action('ensemble-view'));
        await click(action('ribbon:compose'));
        const metric=()=>evaluate(`Object.fromEntries(['.workspace-tools','#ensemble-view'].map(selector=>[selector,document.querySelector(selector).scrollTop]))`);
        await evaluate(`document.querySelector('.workspace-tools').scrollTop=260;document.querySelector('#ensemble-view').scrollTop=110;`);
        const before=await metric();
        assert.ok(before['.workspace-tools']>40&&before['#ensemble-view']>40,JSON.stringify(before));
        await click(action('ribbon:measures'));
        const after=await metric();
        assert.equal(after['.workspace-tools'],0,JSON.stringify(after));
        assert.equal(after['#ensemble-view'],before['#ensemble-view']);
        assert.equal(await evaluate(query('#ensemble-view')+'.hidden'),false);
      });

      await step('N3 · lage accordeon krijgt zichtbare inhoud onder de vaste kop',async()=>{
        await click(action('ribbon:chords'));
        const task='#ribbon-tools details[data-ribbon-task="chords:ladders-en-functies"]';
        const summary=task+' > summary';
        assert.equal(await evaluate(query(task)+'.open'),false);
        await evaluate(`(()=>{
          const panel=document.querySelector('.workspace-tools');
          const summary=${query(summary)};
          panel.scrollTop+=summary.getBoundingClientRect().bottom-panel.getBoundingClientRect().bottom+9;
        })()`);
        const before=await evaluate(query('.workspace-tools')+'.scrollTop');
        await click(summary,{scroll:false});
        await until(`${query(task)}?.open && ${query(task+' .ribbon-button-group button')}?.getBoundingClientRect().bottom <= ${query('.workspace-tools')}.getBoundingClientRect().bottom`,'Eerste toets van de opengeklapte groep valt binnen het paneel');
        assert.ok(await evaluate(query('.workspace-tools')+'.scrollTop')>before);
        await saveImage('accordeon-in-beeld');
      });

      await wc.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');
      await ready();

      await step('N5 · lokaal zoekbereik benoemd, globale treffer brengt de juiste opdracht in beeld',async()=>{
        await click(action('ribbon:compose'));
        assert.match(await filters(),/Noten/);
        await click('#ensemble-view [data-ensemble-select-measure="4"]');
        const selection=await evaluate(query('.c-target')+'.textContent');
        assert.match(selection,/maat 5/i);
        await typeSearch('cresendo');
        await until(`${query('[data-c-command-results]')}?.textContent.includes('Geen opdracht')`,'Lokaal zijn er geen resultaten');
        await click(toolbar('c-search-all'));
        const result='dialog[open] [data-c-global-result][data-command-action="composition-tool:crescendo"]';
        await until(`Boolean(${query(result)})`,'Globaal verschijnt Crescendo');
        await saveImage('zoeken-alle-tabbladen');
        await click(result);
        assert.equal(await evaluate(query('#workspace')+'.dataset.ribbonTab'),'expression');
        assert.equal(await evaluate(query('#ensemble-view')+'.hidden'),false);
        assert.equal(await evaluate(query('.c-target')+'.textContent'),selection);
        await until(`document.activeElement?.dataset.action==='composition-tool:crescendo'`,'Gevonden opdracht heeft toetsenbordfocus');
      });

      await step('N6 · statusregel houdt dezelfde hoogte bij focus op verschillende opdrachten',async()=>{
        await click(action('ribbon:compose'));
        await typeSearch('');
        const geometry=()=>evaluate(`(()=>{
          const label=document.querySelector('.c-command-status'),groups=document.querySelector('.ribbon-action-groups');
          return [label.offsetHeight,groups.getBoundingClientRect().top-label.getBoundingClientRect().top];
        })()`);
        const before=await geometry();
        await evaluate(query(toolbar('composition-tool:semitone-up'))+'.focus({preventScroll:true})');
        await until(query('#c-command-legend')+'.textContent.includes("Selecteer")','Reden voor onbeschikbare toets wordt getoond');
        assert.deepEqual(await geometry(),before);
        await evaluate(query(toolbar('composition-tool:select-measures'))+'.focus({preventScroll:true})');
        assert.deepEqual(await geometry(),before);
      });

      await step('Raster is de standaard en een expliciete keuze voor Lijst wordt onthouden',async()=>{
        await click(toolbar('c-command-list'));
        assert.equal(await mode(),'true');
        await evaluate('location.reload()').catch(()=>{});
        await until(`${query('#ribbon-tools')}?.dataset.commandList==='true'`,'Lijstvoorkeur blijft na opnieuw openen behouden');
      });
    }
    assert.deepEqual(errors,[]);
    report.status='passed';
  }catch(error){
    report.status='failed';
    report.failure=error.stack;
    await saveImage('mislukte-stap').catch(()=>{});
  }finally{
    dialog.showOpenDialog=originalOpen;
    wc.off('console-message',listening);
    await fs.writeFile(path.join(output,'audit-c2.json'),JSON.stringify(report,null,2)+'\n');
  }
  return report.status==='passed'?0:1;
}

module.exports={runAuditC2};
