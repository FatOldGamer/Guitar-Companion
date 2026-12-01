'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {setTimeout:wait}=require('node:timers/promises');

function example(){
  const measures=Array.from({length:8},(_,i)=>({start:i*4,length:4,numerator:4,denominator:4,label:String(i+1)}));
  const parts=[['g','Gitaar',24,'guitar',64],['t','Trompet',56,'other',65],['s','Saxofoon',65,'other',63],['b','Trombone',57,'other',55]]
    .map(([id,name,program,instrument,midi])=>({id,name,program,instrument,
      notes:measures.flatMap(bar=>[0,1,2,3].map(beat=>({beat:bar.start+beat,duration:.7,midi}))),chords:[]}));
  return {kind:'guitarist-companion',version:1,score:{title:'Oefenproef vier partijen',tempo:200,key:'C',measures,parts},partId:'g',
    settings:{mode:'original',notation:'both'},practice:{bpm:200,followTempo:true,tempoPercent:100,firstMeasure:1,lastMeasure:8,loops:1,countInBars:0,click:true,backing:true,mode:'score'}};
}

async function runAuditCPractice({win,app,dialog,output}){
  const wc=win.webContents,report={status:'running',packaged:app.isPackaged,version:app.getVersion(),cases:[],errors:[]};
  const file=path.join(output,'audit-c-practice.json');
  const record=()=>fs.writeFile(file,JSON.stringify(report,null,2)+'\n');
  const originalOpen=dialog.showOpenDialog;
  const consoleListener=event=>{if(event.level===3||event.level==='error')report.errors.push(event.message);};
  const run=source=>wc.executeJavaScript(source,true);
  const query=selector=>`document.querySelector(${JSON.stringify(selector)})`;
  const action=name=>`[data-action="${name}"]`;
  const tab=name=>action('ribbon:'+name);
  const frame=()=>run('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  const position=()=>run(query('#transport-position')+'?.textContent');
  async function until(code,description,milliseconds=16000){
    const end=Date.now()+milliseconds;
    while(Date.now()<end){const result=await run(code);if(result)return result;await wait(40);}
    throw Error(description+' · '+await position());
  }
  async function click(selector){
    const node=query(selector);
    await until(`Boolean(${node}&&!${node}.disabled&&!${node}.closest('[hidden]'))`,selector);
    await run(`${node}.click();true`);await frame();
  }
  async function field(selector,value){
    const node=query(selector);
    await until(`Boolean(${node})`,selector);
    await run(`(()=>{const node=${node};node.value=${JSON.stringify(String(value))};node.dispatchEvent(new Event('input',{bubbles:true}));node.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
    await frame();
  }
  async function step(name,test){
    await test();report.cases.push(name);await record();
  }
  async function screenshot(name){
    try{await fs.writeFile(path.join(output,name), (await wc.capturePage({stayHidden:true,stayAwake:true})).toPNG());}
    catch(error){report.captureWarning=error.message;}
  }
  const control=(part,id)=>action('mix-'+id+':'+part);
  const band='#transport-practice-panel ',bar='.transport-bar ';
  try{
    wc.on('console-message',consoleListener);
    wc.setBackgroundThrottling(false);
    wc.setAudioMuted(true);
    const source=process.env.GC_AUDIT_C_PRACTICE_PROJECT;
    const fixture=path.join(output,'Oefenproef.guitarist');
    if(source)await fs.copyFile(source,fixture);else await fs.writeFile(fixture,JSON.stringify(example()));
    const project=JSON.parse(await fs.readFile(fixture,'utf8')),guitar=encodeURIComponent(project.partId);
    const trombone=encodeURIComponent(project.score.parts.find(part=>part.program===57).id);
    dialog.showOpenDialog=async()=>({canceled:false,filePaths:[fixture]});
    await click('.workspace-top-actions '+action('open-project'));
    await until(`document.querySelectorAll('#part-tabs [role="tab"]').length===4`,'Vier opgenomen partijen openen');
    await step('Eén afspeelbalk met oefenband, zonder dubbel transport in Afspelen',async()=>{
      await click(tab('tempo'));
      await click(bar+action('ribbon:practice'));
      assert.equal(await run(`document.querySelectorAll('${action('transport-play')}').length`),1);
      assert.equal(await run(`${query('#transport-practice-panel')}.previousElementSibling.classList.contains('transport-bar')`),true);
      assert.equal(await run(`${query('#practice-microphone-status')}.textContent`),'Microfoon uit.');
      await screenshot('oefenband.png');
    });
    await step('Gekozen beginmaat, 70 procent en twee aftelmaten blijven voorspelbaar',async()=>{
      await field(band+'[name="firstMeasure"]',5);
      await field(band+'[name="lastMeasure"]',6);
      await click(band+action('tempo-percent:70'));
      await click(band+action('repeat-times:4'));
      await field(band+'[name="countInBars"]',2);
      assert.match(await run(query('#transport-play')+'.textContent'),/Herhaal maat|Herhaal maten/i);
      assert.match(await run(query('.c-transport-summary')+'.textContent'),/70%.*4×/);
      assert.match(await run(query('[data-practice-target]')+'.textContent'),/5.*6.*vast/i);
      await click(action('ensemble-view'));
      await click(tab('compose'));
      assert.equal(await run(`${query('#ensemble-view')}.hidden`),false);
      assert.equal(await run(`${query('#transport-practice-panel')}.hidden`),false);
      await run(`window.cAuditPositions=[];new MutationObserver(()=>window.cAuditPositions.push(${query('#transport-position')}?.textContent)).observe(document.body,{subtree:true,childList:true,characterData:true});true`);
      const left=await run(`${query('#music-sheet')}.getBoundingClientRect().left`);
      await click('#transport-play');
      await until(`window.cAuditPositions.some(s=>s?.includes('Vooraf aftellen'))`,'Aftellen hoorbaar gepland',30000);
      await until(`${query('#transport-position')}?.textContent.startsWith('Maat 5')`,'Begin bij maat 5',30000);
      assert.equal(await run(`${query('#music-sheet')}.getBoundingClientRect().left`),left);
      await click('#transport-pause');
      assert.match(await run(query('#transport-play')+'.textContent'),/Verder · maat [56]/);
      await click('#transport-play');
      // The concert fixture can visit the same written bars several times per
      // round. Give the real audio clock time to complete that musical form.
      await until(`window.cAuditPositions.some(s=>s?.includes('ronde 4'))`,'Vierde gespeelde ronde',105000);
      await until(`${query('#transport-position')}?.textContent==='Klaar om te spelen'`,'Einde na vier rondes',40000);
      const observed=await run('window.cAuditPositions');
      assert.ok(observed.some(text=>text?.includes('Klanken laden')&&text?.includes('van 4')));
      assert.ok(!observed.some(text=>text?.includes('ronde 5')));
    });
    await step('Doorlopende lus, geweigerde microfoon en mixer tijdens het spelen',async()=>{
      await field(band+'[name="countInBars"]',0);
      await click(band+action('repeat-times:infinite'));
      await run(`Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{throw new DOMException('Denied','NotAllowedError')}});true`);
      await click(band+'[name="listen"]');
      await click('#transport-play');
      await until(`${query('#practice-microphone-status')}?.textContent.includes('geweigerd')`,'Weigering wordt uitgelegd',15000);
      await until(`${query('#transport-position')}?.textContent.includes('ronde 1')`,'Afspelen na microfoonweigering',25000);
      assert.match(await run(query('.c-transport-summary')+'.textContent'),/∞/);
      await click('#part-tabs '+control(trombone,'mute'));
      await click('#part-tabs '+control(guitar,'solo'));
      assert.equal(await run(`Array.from(document.querySelectorAll('[data-part-audibility]'),el=>el.dataset.partAudibility).filter(value=>value==='Stil door solo').length`),2);
      await click('#part-tabs '+control(guitar,'volume'));
      await field('dialog[open] [data-mix-field="volume"]',68);
      await field('dialog[open] [data-mix-field="pan"]',-39);
      await click('dialog[open] button[value="cancel"]');
      assert.equal(await run(`${query('#part-tabs '+control(guitar,'volume'))}.textContent.trim()`),'68%');
      await click(bar+action('mixer-toggle'));
      assert.equal(await run(`${query('[data-mixer-row="'+guitar+'"] [data-mix-field="pan"]')}.getAttribute('aria-valuetext')`),'Links 39%');
      await click('#practice-mixer '+control(guitar,'solo'));
      assert.equal(await run(`${query('#part-tabs '+control(trombone,'mute'))}.getAttribute('aria-pressed')`),'true');
      assert.equal(await run(query('#transport-stop')+'.disabled'),false);
      await screenshot('mixer-en-partijtabs.png');
      await click('#transport-stop');
    });
    await step('Partij verplaatsen en verwijderen met herstel via Ongedaan maken',async()=>{
      await click('.workspace-top-actions '+action('parts-manager'));
      await click(`dialog[open] [value="up:${trombone}"]`);
      await until(`Boolean(${query('dialog[open] [value="remove:'+trombone+'"]')})`,'Verplaatste partij in lijst');
      const order=await run(`Array.from(document.querySelectorAll('#part-tabs [role="tab"]'),el=>el.dataset.action)`);
      const before=project.score.parts.map(part=>'part-switch:'+encodeURIComponent(part.id));
      assert.notDeepEqual(order,before);
      await click(`dialog[open] [value="remove:${trombone}"]`);
      await click('dialog[open] [value="remove"]');
      await until(`document.querySelectorAll('#part-tabs [role="tab"]').length===3`,'Trombone verwijderd');
      await click('.workspace-top-actions '+action('undo'));
      await until(`document.querySelectorAll('#part-tabs [role="tab"]').length===4`,'Trombone hersteld');
      assert.deepEqual(await run(`Array.from(document.querySelectorAll('#part-tabs [role="tab"]'),el=>el.dataset.action)`),order);
    });
    assert.deepEqual(report.errors,[]);
    report.status='passed';
  }catch(error){
    report.status='failed';report.failure=error.stack;
    await screenshot('mislukt.png');
  }finally{
    dialog.showOpenDialog=originalOpen;
    wc.removeListener('console-message',consoleListener);
    await record();
    app.exit(report.status==='passed'?0:1);
  }
}
module.exports={runAuditCPractice};
