'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

const sleep = delay => new Promise(resolve=>setTimeout(resolve,delay));
const query = selector => `document.querySelector(${JSON.stringify(selector)})`;
const button = action => `[data-action="${action}"]`;

function project(title, countInBars=0) {
  const score = {
    title,key:'C',tempo:100,
    measures:[{start:0,length:4,numerator:4,denominator:4,label:'1'}],
    parts:[{id:'guitar',name:'Gitaar',instrument:'guitar',program:24,notes:[{midi:60,beat:0,duration:4}],chords:[]}],
  };
  return Buffer.from(JSON.stringify({kind:'guitarist-companion',version:1,score,partId:'guitar',settings:{notation:'staff',mode:'original'},practice:{countInBars}}));
}

async function runProjectFileRoute({win,app,dialog,output}) {
  const openDialog=dialog.showOpenDialog,saveDialog=dialog.showSaveDialog;
  const opening=[],saving=[],openCalls=[],saveCalls=[];
  dialog.showOpenDialog=async(_win,options)=>{
    openCalls.push(options.defaultPath??null);
    const filename=opening.shift();
    return filename?{canceled:false,filePaths:[filename]}:{canceled:true,filePaths:[]};
  };
  dialog.showSaveDialog=async(_win,options)=>{
    saveCalls.push(options.defaultPath);
    const filename=saving.shift();
    return filename?{canceled:false,filePath:filename}:{canceled:true};
  };

  const contents=win.webContents,protocol=contents.debugger;
  const evaluate=code=>contents.executeJavaScript(code,true);
  const report={status:'running',version:app.getVersion(),packaged:app.isPackaged,openCalls,saveCalls,cases:[]};
  const record=()=>fs.writeFile(path.join(output,'project-file-route-report.json'),JSON.stringify(report,null,2)+'\n');
  async function until(expression,label) {
    const deadline=Date.now()+8000;
    while(Date.now()<deadline){
      const value=await evaluate(expression);
      if(value)return value;
      await sleep(25);
    }
    const notice=await evaluate(`${query('#notice')}?.textContent`);
    throw Error(`${label} niet bereikt. ${notice??''}`);
  }
  async function click(selector) {
    const task=await evaluate(`${query(selector)}?.closest('.ribbon-task-groups')?.closest('details[data-ribbon-task]:not([open])')?.dataset.ribbonTask`);
    if(task)await click(`details[data-ribbon-task=${JSON.stringify(task)}] > summary`);
    const point=await until(`(()=>{
      const target=${query(selector)};
      if(!target||target.disabled)return null;
      target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
      const rect=target.getBoundingClientRect(), x=rect.left+rect.width/2, y=rect.top+rect.height/2;
      return target.contains(document.elementFromPoint(x,y))?{x,y}:null;
    })()`,`Knop ${selector}`);
    await protocol.sendCommand('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',clickCount:1});
    await protocol.sendCommand('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',clickCount:1});
  }
  async function shortcut(letter,shift=false) {
    const key=shift?letter.toUpperCase():letter;
    const press={key,code:'Key'+letter.toUpperCase(),windowsVirtualKeyCode:letter.toUpperCase().charCodeAt(0),modifiers:shift?10:2};
    await protocol.sendCommand('Input.dispatchKeyEvent',{type:'rawKeyDown',...press});
    await protocol.sendCommand('Input.dispatchKeyEvent',{type:'keyUp',...press});
  }
  const opened=title=>until(`${query('.workspace-title h1')}?.textContent===${JSON.stringify(title)}`,title);
  const notice=name=>until(`${query('#notice')}?.textContent.includes(${JSON.stringify(name)})`,name);
  const countIn=async filename=>JSON.parse(await fs.readFile(filename,'utf8')).practice.countInBars;
  async function waitFor(check,label) {
    const deadline=Date.now()+8000;
    while(Date.now()<deadline){
      if(await check())return;
      await sleep(25);
    }
    throw Error(`${label} niet bereikt.`);
  }
  async function savedCountIn(filename,expected) {
    await waitFor(async()=>await countIn(filename)===expected,'Bestand bijgewerkt');
    await until(`!${query('#busy-strip')}`,'Opslag afgerond');
  }
  async function canceledOpen(trigger) {
    const before=openCalls.length;
    await trigger();
    await waitFor(()=>openCalls.length===before+1,'Bestandenkiezer geopend');
    return openCalls.at(-1);
  }
  async function step(name,work) {
    await work();
    report.cases.push(name);
  }
  try {
    protocol.attach('1.3');
    await protocol.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    const sourceFolder=path.join(output,'Eerste map'),importFolder=path.join(output,'Andere map'),saveFolder=path.join(output,'Kopie');
    await Promise.all([sourceFolder,importFolder,saveFolder].map(folder=>fs.mkdir(folder,{recursive:true})));
    const source=path.join(sourceFolder,'Eerste.guitarist'),other=path.join(importFolder,'Tweede.json');
    const imported=path.join(importFolder,'Import.cho'),copy=path.join(saveFolder,'Kopie.guitarist');
    await Promise.all([fs.writeFile(source,project('Eerste')),fs.writeFile(other,project('Tweede')),fs.writeFile(imported,'{title: Import}\n| C | G7 |\n')]);

    await step('Opslaan overschrijft het geopende project zonder dialoog',async()=>{
      opening.push(source);
      await click(button('open-project'));
      await opened('Eerste');await notice('Muziekstuk geopend.');
      await click(button('tempo-countin'));
      await click(`.workspace-top-actions ${button('save-project')}`);
      await notice('Bewaard · Eerste.guitarist');
      assert.equal(saveCalls.length,0);
      assert.equal(await countIn(source),1);
    });

    await step('Een geannuleerde wissel behoudt opslagdoel en laatst geopende map',async()=>{
      await click(button('tempo-countin'));
      opening.push(other);
      await click(button('open-project'));
      await click('dialog[open] button[value="cancel"]');
      await shortcut('s');
      await notice('Bewaard · Eerste.guitarist');
      await savedCountIn(source,0);
      assert.equal(saveCalls.length,0);
      assert.equal(await countIn(source),0);
      assert.deepEqual(await fs.readFile(other),project('Tweede'));
      assert.equal(await canceledOpen(()=>click(button('open-project'))),sourceFolder);
    });

    await step('Opslaan als kiest een nieuwe locatie en koppelt gewone opslag eraan',async()=>{
      saving.push(copy);
      await click(`.workspace-rail ${button('ribbon:files')}`);
      await click(button('save-project-as'));
      await notice('Bewaard · Kopie.guitarist');
      await click(button('tempo-countin'));
      await shortcut('s');
      await notice('Bewaard · Kopie.guitarist');
      await savedCountIn(copy,1);
      assert.equal(saveCalls.length,1);
      assert.equal(await countIn(copy),1);
      assert.equal(await countIn(source),0);
    });

    await step('Een nieuw geïmporteerd stuk onthoudt zijn map en vraagt zelf om een opslagpad',async()=>{
      opening.push(imported);
      await shortcut('o');
      await opened('Import');await notice('Muziek ingelezen.');
      assert.equal(openCalls.at(-1),sourceFolder);
      assert.equal(await canceledOpen(()=>shortcut('o')),importFolder);
      await shortcut('s');
      await notice('Opslaan geannuleerd.');
      assert.equal(saveCalls.length,2);
      assert.equal(await countIn(copy),1);
      const stored=JSON.parse(await fs.readFile(path.join(app.getPath('userData'),'recent-projects.json'),'utf8'));
      assert.equal(stored.lastOpenFolder,importFolder);
    });

    await step('Een gesleept bestaand project houdt zijn bestandsnaam en extensie',async()=>{
      await evaluate(`document.body.append(Object.assign(document.createElement('input'),{id:'file-route-test-input',type:'file'}));true`);
      const {root}=await protocol.sendCommand('DOM.getDocument');
      const {nodeId}=await protocol.sendCommand('DOM.querySelector',{nodeId:root.nodeId,selector:'#file-route-test-input'});
      await protocol.sendCommand('DOM.setFileInputFiles',{nodeId,files:[other]});
      await evaluate(`(()=>{
        const chooser=${query('#file-route-test-input')}, transfer=new DataTransfer();
        transfer.items.add(chooser.files[0]);chooser.remove();
        window.dispatchEvent(new DragEvent('drop',{dataTransfer:transfer,cancelable:true}));
      })()`);
      await click('dialog[open] button[value="open"]');
      await opened('Tweede');await notice('Muziekstuk geopend.');
      await click(button('tempo-countin'));
      await shortcut('s');
      await notice('Bewaard · Tweede.json');
      assert.equal(saveCalls.length,2);
      assert.equal(await countIn(other),1);
    });
    await step('Een recent project onthoudt dezelfde map en opslaglocatie',async()=>{
      await click(`.workspace-rail ${button('ribbon:files')}`);
      await click(button('library-recent'));
      const recent=await until(`Array.from(document.querySelectorAll('.recent-project')).find(item=>item.title.includes('Eerste')||item.querySelector('small')?.textContent===${JSON.stringify(sourceFolder)})?.dataset.action`,'Eerste project in Recente');
      await click(button(recent));
      await opened('Eerste');await notice('Recent project geopend.');
      assert.equal(await canceledOpen(()=>click(button('open-project'))),sourceFolder);
      await click(button('tempo-countin'));
      await shortcut('s');
      await notice('Bewaard · Eerste.guitarist');
      assert.equal(saveCalls.length,2);
      assert.equal(await countIn(source),1);
      assert.equal(await countIn(copy),1);
    });
    report.status='passed';
    return 0;
  } catch(error) {
    report.status='failed';
    report.failure=error.stack;
    return 1;
  } finally {
    dialog.showOpenDialog=openDialog;dialog.showSaveDialog=saveDialog;
    if(protocol.isAttached())protocol.detach();
    await record();
    console.log(`${report.status} project-file-route ${output}`);
  }
}

module.exports={runProjectFileRoute};
