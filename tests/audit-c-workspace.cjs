'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {setTimeout:delay} = require('node:timers/promises');

const action=name=>`[data-action="${name}"]`;
const query=selector=>`document.querySelector(${JSON.stringify(selector)})`;

async function runAuditCWorkspace({win,app,dialog,output}){
  const contents=win.webContents;
  const evaluate=code=>contents.executeJavaScript(code,true);
  const visible=selector=>`Boolean(${query(selector)}?.getClientRects().length)`;
  const report={status:'running',packaged:app.isPackaged,version:app.getVersion(),cases:[],errors:[]};
  const writeReport=()=>fs.writeFile(path.join(output,'audit-c-workspace.json'),JSON.stringify(report,null,2)+'\n');
  const originalOpen=dialog.showOpenDialog;
  const collectError=entry=>{if(entry.level===3||entry.level==='error')report.errors.push(entry.message);};
  contents.on('console-message',collectError);

  async function until(expression,label){
    const deadline=Date.now()+25000;
    while(Date.now()<deadline){
      const value=await evaluate(expression);
      if(value)return value;
      await delay(45);
    }
    throw Error('Niet bereikt: '+label+' · '+await evaluate('document.querySelector("#notice")?.textContent||""'));
  }

  async function click(selector){
    const point=await until(`(()=>{const node=${query(selector)};if(!node||node.disabled||!node.getClientRects().length)return null;node.scrollIntoView({block:"center",behavior:"instant"});const r=node.getBoundingClientRect();const x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);return node.contains(document.elementFromPoint(x,y))?{x,y}:null;})()`,selector);
    for(const [type,buttons] of [['mousePressed',1],['mouseReleased',0]])await contents.debugger.sendCommand('Input.dispatchMouseEvent',{type,buttons,button:'left',clickCount:1,...point});
    await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  }

  async function step(name,test){
    await test();
    report.cases.push(name);
    await writeReport();
  }

  async function capture(name){
    try{
      const image=await contents.capturePage({stayAwake:true,stayHidden:true});
      if(!image.isEmpty())await fs.writeFile(path.join(output,name),image.toPNG());
    }catch(error){(report.captureWarnings??=[]).push({name,reason:error.message});}
  }

  try{
    if(!contents.debugger.isAttached())contents.debugger.attach('1.3');
    await contents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    await until(visible('#c-start .c-start'),'Benoemde startkeuzes');
    await step('De vier startroutes staan boven een bewerkbaar leeg blad',async()=>{
      assert.deepEqual(await evaluate('[...document.querySelectorAll("#c-start strong")].map(node=>node.textContent)'),['Muziek zoeken','Bestand openen','Nieuw leeg blad','Voorbeeld proberen']);
      assert.equal(await evaluate('document.querySelectorAll("#sheet .music-bar").length'),4);
      assert.equal(await evaluate('document.querySelectorAll(".sheet-tools [data-action^=\\"layer:\\"]").length'),3);
    });
    await step('Onbeschikbare knoppen krijgen focus en geven hun reden zonder de muziek te wijzigen',async()=>{
      const selector='#ribbon-tools '+action('composition-tool:semitone-up');
      await until(query(selector)+'?.getAttribute("aria-disabled")==="true"','Toonhoogte zonder noot niet toepasbaar');
      await evaluate(query(selector)+'.focus();true');
      assert(await evaluate('document.activeElement==='+query(selector)));
      await until(query('#c-command-legend')+'?.textContent.toLowerCase().includes("select")','Reden in legenda');
      await click(selector);
      assert.equal(await evaluate(query('#project-state')+'.textContent'),'Nieuw muziekstuk');
    });
    await step('Raster staat standaard aan en beide weergaven blijven doorzoekbaar in elke werkbalk',async()=>{
      await click(action('ribbon:expression'));
      assert.equal(await evaluate(query('#ribbon-tools')+'.dataset.commandList'),'false');
      await click(action('c-command-list'));
      assert.equal(await evaluate(query('#ribbon-tools')+'.dataset.commandList'),'true');
      await click(action('c-command-list'));
      assert.equal(await evaluate(query('#ribbon-tools')+'.dataset.commandList'),'false');
      await until(visible('[data-c-filter]'),'Zoekveld voor opdrachten');
      for(const type of ['rawKeyDown','keyUp'])await contents.debugger.sendCommand('Input.dispatchKeyEvent',{type,key:'k',code:'KeyK',windowsVirtualKeyCode:75,modifiers:2});
      await until('document.activeElement?.hasAttribute("data-c-filter")','Ctrl+K geeft focus aan het zoekveld');
      await evaluate(`(()=>{const field=document.querySelector('[data-c-filter]');field.value='cresendo';field.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
      const matches=await evaluate('[...document.querySelectorAll("#ribbon-tools [data-c-command]:not([hidden])")].map(node=>node.dataset.action)');
      assert(matches.includes('composition-tool:crescendo'));
      assert(!matches.includes('composition-tool:diminuendo'));
      for(const type of ['rawKeyDown','keyUp'])await contents.debugger.sendCommand('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
      assert.equal(await evaluate(query('[data-c-filter]')+'.value'),'');
      await click(action('ribbon:chords'));
      assert.equal(await evaluate(query('#ribbon-tools')+'.dataset.commandList'),'false');
      await evaluate(`(()=>{const field=document.querySelector('[data-c-filter]');field.value='modus';field.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
      assert(await evaluate(visible('#ribbon-tools '+action('harmony-tool:modes'))));
      await click(action('c-command-list'));
      assert.equal(await evaluate(query('#ribbon-tools')+'.dataset.commandList'),'true');
    });
    await step('F1 opent sneltoetsen en speelt drie voorbeelden af zonder de muziek te wijzigen',async()=>{
      for(const type of ['rawKeyDown','keyUp'])await contents.debugger.sendCommand('Input.dispatchKeyEvent',{type,key:'F1',code:'F1',windowsVirtualKeyCode:112});
      await until(query('dialog[open] h2')+'?.textContent==="Hulp en sneltoetsen"','Sneltoetsenhulp');
      assert.equal(await evaluate('document.querySelectorAll("dialog[open] [data-c-listen]").length'),3);
      for(const example of ['length','attack','trill']){
        await click(`[data-c-listen="${example}"]`);
        await until(query('[data-c-help-status]')+'?.textContent==="Voorbeeld afspelen…"','Voorbeeld start');
        await until(query('[data-c-help-status]')+'?.textContent===""','Voorbeeld eindigt');
      }
      for(const type of ['rawKeyDown','keyUp'])await contents.debugger.sendCommand('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
      await until('!document.querySelector("dialog[open]")','Hulp sluit met Escape');
      assert.equal(await evaluate(query('#project-state')+'.textContent'),'Nieuw muziekstuk');
    });
    await step('Markeringen zitten bij Maten en de wisopdracht heeft een eigen groep',async()=>{
      await click(action('ribbon:compose'));
      await click('#sheet [data-select-measure="0"]');
      assert.equal(await evaluate(query('[data-form="measure-markup"]')+'?.closest("#ribbon-tools")??null'),null);
      await click(action('ribbon:measures'));
      await until(visible('#ribbon-tools [data-ribbon-task="measures:markeringen"] h3'),'Bewerken vanaf Markeringen');
      assert.equal(await evaluate(query('#ribbon-tools [data-ribbon-task="measures:markeringen"] h3')+'.textContent'),'Tekst en markeringen');
      assert.deepEqual(await evaluate(`['insert','delete'].map(id=>document.querySelector('[data-composition-tool="'+id+'-measure'+(id==='delete'?'s':'')+'"]').closest('[data-ribbon-group]').dataset.ribbonGroup)`),['measures:invoegen','measures:verwijderen']);
      assert(await evaluate(query('[data-composition-tool="delete-measures"]')+'.hasAttribute("data-c-destructive")'));
      const task='#ribbon-tools [data-ribbon-task="measures:markeringen"]';
      await click(task+' > summary');
      assert.equal(await evaluate(query(task)+'.open'),false);
      await click(action('ribbon:compose'));
      await click(action('ribbon:measures'));
      assert.equal(await evaluate(query(task)+'.open'),false);
      await click(task+' > summary');
    });
    await step('Maatsoort noemt het bereik, past toe met Enter en is terug te draaien vanuit de geschiedenis',async()=>{
      await click(action('ribbon:measures'));
      await click('#sheet [data-select-measure="0"]');
      await until(query('.c-target')+'?.textContent.toLowerCase().includes("maat 1")','Maat 1 in de doelregel');
      await click(action('composition-tool:meter'));
      const numerator='[data-form="composition-inline"] [name="meterNumerator"]';
      await until(visible(numerator),'Maatsoortformulier');
      await evaluate(query(numerator)+'.value="3";'+query(numerator)+'.focus();true');
      for(const type of ['rawKeyDown','keyUp'])await contents.debugger.sendCommand('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
      await until(query('#notice')+'?.textContent.includes("4/4 → 3/4")','Maatsoort toegepast');
      await click(action('edit-history'));
      await until(query('dialog[open] h2')+'?.textContent==="Bewerkingsgeschiedenis"','Bewerkingsgeschiedenis geopend');
      await click('.c-history-list button');
      await until(query('#project-state')+'?.textContent==="Nieuw muziekstuk"','Oorspronkelijke maatsoort hersteld');
    });
    await step('Big Butter and Egg Man houdt alle vier partijen zichtbaar bij een lintwissel',async()=>{
      const original=process.env.GC_BUTTER_PROJECT;
      assert(original,'GC_BUTTER_PROJECT is vereist voor deze proef.');
      const local=path.join(output,'Big Butter and Egg Man - C-proef.guitarist');
      await fs.copyFile(original,local);
      dialog.showOpenDialog=async()=>({canceled:false,filePaths:[local]});
      await click('.workspace-top-actions '+action('open-project'));
      await until(query('.workspace-title h1')+'?.textContent.toLowerCase().includes("big butter and egg man")','Gumbo-project geopend');
      await click(action('ensemble-view'));
      await click(action('ribbon:compose'));
      await until(query('#sheet-status')+'?.textContent.includes("4 partijen")','Vier partijen blijven zichtbaar');
      await capture('vier-partijen.png');
    });
    await step('TAB krijgt grotere cijfers en balken en de grotere voorvertoning toont dezelfde selectie',async()=>{
      await click(action('ribbon:layout'));
      await click('#ribbon-tools '+action('sheet-dialog:dimensions'));
      await until(visible('#editor-controls '+action('tab-size:extra')),'TAB-leesbaarheid');
      await click('#editor-controls '+action('tab-size:extra'));
      await until(query('#sheet-layout [name="tabNumberSize"]')+'?.value==="155"','Grotere TAB-cijfers');
      assert.equal(await evaluate(query('#sheet-layout [name="tabHeight"]')+'.value'),'155');
      await click('#sheet-dialog '+action('sheet-dialog:enlarge'));
      await until(visible('body > #sheet-dialog.c-enlarged #editor-preview .paper'),'Vergrote papieren voorvertoning');
      assert.equal(await evaluate(query('#sheet-dialog '+action('sheet-dialog-close'))+'.textContent.trim()'),'Gereed');
      await click('#sheet-dialog '+action('sheet-dialog-close'));
      await until(query('#sheet-status')+'?.textContent.includes("4 partijen")','Na Gereed blijft het ensemble zichtbaar');
    });
    await step('Bij 800 px krijgt het blad de ruimte en sluit het lintpaneel bij een klik op het blad',async()=>{
      await contents.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width:800,height:650,deviceScaleFactor:1,mobile:false});
      await until('innerWidth===800','Smalle werkruimte');
      await click(action('ribbon:measures'));
      assert(await evaluate(query('#music-sheet')+'.getBoundingClientRect().width/innerWidth>.6'));
      assert(await evaluate(query('.workspace-body')+'.hasAttribute("data-c-pane-open")'));
      await click('#ensemble-view');
      await until('!'+query('.workspace-body')+'.hasAttribute("data-c-pane-open")','Lade sluit bij terug naar blad');
      assert.equal(await evaluate(query('#sheet-status')+'.textContent.includes("4 partijen")'),true);
      await contents.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');
    });
    assert.deepEqual(report.errors,[]);
    report.status='passed';
  }catch(error){
    report.status='failed';
    report.failure=error.stack;
    await capture('fout.png');
  }finally{
    dialog.showOpenDialog=originalOpen;
    contents.removeListener('console-message',collectError);
    await writeReport();
  }
  return report.status==='passed'?0:1;
}

module.exports={runAuditCWorkspace};
