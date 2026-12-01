'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { readPrintedPdf } = require('./workspace-desktop.cjs');

const workbars = {
  files: ['Muziek', ['starten','partijen','bron']],
  compose: ['Noten', ['selecteren','invoeren','toonhoogte','ritme','binden-en-bogen','patronen']],
  measures: ['Maten', ['maten','maat-toonsoort-en-tempo','markeringen','herhalen-en-springen']],
  expression: ['Uitdrukking', ['dynamiek','articulatie-en-versiering','gitaartechniek','notatie-en-tekst']],
  chords: ['Akkoorden', ['kaarten-en-schema','passage-voorstellen','onderzoek','akkoord-bouwen','grepen-zoeken','ladders-en-functies','verbinden-en-moduleren']],
  tempo: ['Afspelen', ['afspelen','oefenen','mixer','tempo-en-metronoom']],
  layout: ['Blad', ['snelle-opmaak','pagina-indeling','afmetingen','stijl-en-titel']],
  output: ['Uitvoer', ['exporteren','bewaren','uitvoerbestanden']],
  view: ['Weergave', ['werkblad','werkruimte']],
};
const query = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
const actionSelector = name => '[data-action=' + JSON.stringify(name) + ']';
const taskSelector = (bar, task) => 'details[data-ribbon-task=' + JSON.stringify(bar + ':' + task) + ']';
const frame = 'new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))';
const delay = ms => new Promise(resolve => setTimeout(resolve,ms));
const foundScore = '<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Navigatiecatalogus</work-title></work><part-list><score-part id="P1"><part-name>Catalogusgitaar</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>';

function fixtureScore() {
  const measures = Array.from({length:4}, (_,i) => ({
    start:i*4, length:4, numerator:4, denominator:4, label:String(i+1),
  }));
  return { title:'Navigatieproef', key:'C', tempo:90, tempoMap:[{beat:0,bpm:90}], measures, parts:[
    {id:'nav-guitar',name:'Gitaar',instrument:'guitar',program:24,tuning:[40,45,50,55,59,64],
      notes:measures.flatMap(bar => [60,62,64,65].map((midi,i) => ({beat:bar.start+i,duration:1,midi,voice:'1'}))),
      chords:[{beat:0,duration:4,symbol:'C'},{beat:4,duration:4,symbol:'F'}]},
    {id:'nav-drums',name:'Drumstel',instrument:'drums',program:0,percussion:true,channel:9,
      chords:[],notes:measures.map(bar=>({beat:bar.start,duration:1,midi:38,voice:'1'}))},
    {id:'nav-trumpet',name:'Trompet in Bes',instrument:'other',program:56,
      chords:[],notes:measures.map(bar=>({beat:bar.start,duration:1,midi:72,voice:'1'}))},
    {id:'nav-trombone',name:'Trombone',instrument:'other',program:57,
      chords:[],notes:measures.map(bar=>({beat:bar.start,duration:1,midi:48,voice:'1'}))},
  ]};
}

async function runNavigationOverhaul({win,app,dialog,output}) {
  const wc=win.webContents;
  const report={status:'running',version:app.getVersion(),packaged:app.isPackaged,cases:[],clicks:[],keys:[],workbars:{},requests:[],errors:[]};
  const record=()=>fs.writeFile(path.join(output,'navigation-overhaul-report.json'),JSON.stringify(report,null,2)+'\n');
  const originalOpen=dialog.showOpenDialog,originalSave=dialog.showSaveDialog;
  const originalFetch=globalThis.fetch;
  const opening=[],saving=[];
  dialog.showOpenDialog=async()=>{
    assert(opening.length,'Openen gebruikt alleen expliciete testpaden of annuleringen.');
    const file=opening.shift();
    return file?{canceled:false,filePaths:[file]}:{canceled:true,filePaths:[]};
  };
  dialog.showSaveDialog=async()=>{
    assert(saving.length,'Bewaren gebruikt alleen expliciete uitvoerpaden.');
    return {canceled:false,filePath:saving.shift()};
  };
  const onError=entry=>{if(entry.level===3||entry.level==='error')report.errors.push(entry.message);};
  wc.on('console-message',onError);
  wc.session.webRequest.onBeforeRequest((details,callback)=>callback({cancel:/^(https?|wss?):/i.test(details.url)}));
  globalThis.fetch=async input=>{
    const url=new URL(input);
    report.requests.push(url.pathname);
    assert.equal(url.origin,'https://archive.org','De route gebruikt alleen de ingestelde catalogus.');
    if(url.pathname==='/advancedsearch.php')return Response.json({response:{numFound:1,docs:[{identifier:'navigation-catalog-fixture'}]}});
    if(url.pathname==='/metadata/navigation-catalog-fixture')return Response.json({
      metadata:{title:'Navigatiecatalogus'},files:[{name:'Catalogusgitaar.musicxml',source:'original',size:Buffer.byteLength(foundScore)}],
    });
    if(url.pathname==='/download/navigation-catalog-fixture/Catalogusgitaar.musicxml')return new Response(foundScore);
    throw Error('Onverwacht catalogusverzoek: '+url.pathname);
  };
  const evaluate=source=>wc.executeJavaScript(source,true);
  async function until(expression,label,timeout=18000) {
    const end=Date.now()+timeout;
    while(Date.now()<end){const found=await evaluate(expression);if(found)return found;await delay(40);}
    const detail=await evaluate('['+query('#notice')+'?.textContent,'+query('dialog[open] h2')+'?.textContent].filter(Boolean).join(" · ")');
    throw Error('Niet bereikt: '+label+(detail?' · '+detail:''));
  }
  function visible(selector) {
    return 'Boolean('+query(selector)+'?.getClientRects().length)';
  }
  async function click(selector,{reveal=true}={}) {
    if(reveal){
      const ancestors=await evaluate('(()=>{const target='+query(selector)+';let item=target?.parentElement;const result=[];while(item){if(item.tagName==="DETAILS"&&!item.open&&!item.querySelector(":scope > summary")?.contains(target)){let p=item;const steps=[];while(p&&p!==document.body){if(p.id){steps.unshift("#"+CSS.escape(p.id));break;}steps.unshift(p.localName+":nth-child("+(Array.from(p.parentElement.children).indexOf(p)+1)+")");p=p.parentElement;}result.unshift(steps.join(" > ")+" > summary");}item=item.parentElement;}return result;})()');
      for(const summary of ancestors)await click(summary,{reveal:false});
    }
    const point=await until('(()=>{const target='+query(selector)+';if(!target||target.disabled||target.closest("[hidden],fieldset[disabled]"))return null;target.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});const box=target.getBoundingClientRect(),x=Math.round(box.left+box.width/2),y=Math.round(box.top+box.height/2);return box.width&&box.height&&target.contains(document.elementFromPoint(x,y))?{x,y}:null;})()',selector);
    for(const [type,buttons] of [['mouseMoved',0],['mousePressed',1],['mouseReleased',0]]){
      await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type,...point,button:type==='mouseMoved'?'none':'left',buttons,clickCount:1});
    }
    report.clicks.push(selector);
    await evaluate(frame);
  }
  async function key(keyName,modifiers=0) {
    const keys={Escape:27,Delete:46,ArrowDown:40,ArrowUp:38,Enter:13,Home:36,End:35,' ':32};
    const text=keyName==='Enter'?'\r':keyName===' '?' ':undefined;
    const code=keyName===' '?'Space':keyName.length===1?'Key'+keyName.toUpperCase():keyName;
    const windowsVirtualKeyCode=keys[keyName]??(keyName.length===1?keyName.toUpperCase().charCodeAt(0):0);
    assert(windowsVirtualKeyCode,'Toets ondersteund in deze proef.');
    for(const type of [text?'keyDown':'rawKeyDown','keyUp'])await wc.debugger.sendCommand('Input.dispatchKeyEvent',{
      type,key:keyName,code,windowsVirtualKeyCode,modifiers,...(text&&type==='keyDown'?{text,unmodifiedText:text}:{}),
    });
    report.keys.push(keyName);
    await evaluate(frame);
  }
  async function fill(selector,value){
    await click(selector);
    await key('a',2);
    await wc.debugger.sendCommand('Input.insertText',{text:String(value)});
    await evaluate(frame);
    assert.equal(await evaluate(query(selector)+'?.value'),String(value),selector);
  }
  const action=(name,scope='')=>click((scope?scope+' ':'')+actionSelector(name));
  async function switchBar(bar) {
    const button='.ribbon-primary '+actionSelector('ribbon:'+bar);
    await click(button);
    await until(query(button)+'?.getAttribute("aria-selected")==="true"',bar+' actief');
  }
  async function route(bar,task,command) {
    await switchBar(bar);
    await action(command,'#ribbon-tools '+taskSelector(bar,task));
  }
  async function expectWindow(selector,placement='modal') {
    await until(visible(selector),selector+' zichtbaar');
    const actual=await evaluate('(()=>{const panel='+query(selector)+';return panel.matches(":modal")?"modal":panel.closest("#ribbon-inline-editor")?"inline":panel.closest("#edit-side-panel")?"editor":panel.closest("#practice-side-panel")?"practice":"elsewhere";})()');
    assert.equal(actual,placement,selector+' op de juiste plek');
  }
  async function dismiss(selector) {
    await key('Escape');
    await until('!'+visible(selector),selector+' gesloten');
  }
  async function step(name,run) {
    const started=Date.now();
    try{
      await run();
      report.cases.push({name,status:'passed',milliseconds:Date.now()-started});
    }catch(error){
      report.cases.push({name,status:'failed',error:error.stack});
      const image=await wc.capturePage({stayHidden:true,stayAwake:true}).catch(()=>null);
      if(image&&!image.isEmpty())await fs.writeFile(path.join(output,'navigation-overhaul-error.png'),image.toPNG());
      throw error;
    }finally{await record();}
  }
  const runtime=name=>app.isPackaged?Promise.resolve(require('./feedback-024-runtime.cjs')):import(pathToFileURL(path.join(__dirname,'..','src',name+'.mjs')).href);
  const note='#sheet [data-note-id="source:0"][data-entry-kind="staff"]';
  const currentModal='dialog.modal[open]';
  const library='#workspace-library[open]';

  try{
    wc.setBackgroundThrottling(false);
    wc.setAudioMuted(true);
    win.setContentSize(1440,970);
    if(!wc.debugger.isAttached())wc.debugger.attach('1.3');
    await wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    const {projectBytes,parseProject}=await runtime('project'), {COMPOSITION_TOOLS}=await runtime('composition-tools'), {HARMONY_TOOLS}=await runtime('harmony-tools');
    const fixture=path.join(output,'navigatieproef.guitarist');
    const score=fixtureScore();
    await fs.writeFile(fixture,projectBytes(score,'nav-guitar',{mode:'original',notation:'both',showChords:true},{bpm:90,click:false}));
    await until(visible('.ribbon-primary '+actionSelector('ribbon:files')),'hoofdwerkbalk');

    await step('Een leeg beginblad heeft invoer en herkenbare onbeschikbare notenacties',async()=>{
      assert.equal(await evaluate('document.querySelectorAll("#sheet [data-note-id]").length'),0);
      await switchBar('compose');
      const tone='#ribbon-tools '+actionSelector('composition-tool:semitone-up');
      const entry='#ribbon-tools '+actionSelector('manual-score-entry');
      assert(await evaluate(query(tone)+'?.disabled || '+query(tone)+'?.getAttribute("aria-disabled")==="true"'));
      assert(await evaluate(query(tone)+'?.title'));
      assert(await evaluate(query(entry)+' && !'+query(entry)+'.disabled'));
      assert(await evaluate(visible('.transport-bar')));
    });

    await step('Vier partijen blijven zichtbaar tijdens lintwissels, bladopmaak en PDF-export',async()=>{
      const external=process.env.GC_ANTIBES_PROJECT;
      const ensembleFixture=external?path.join(output,'Antibes-proefkopie.guitarist'):fixture;
      if(external)await fs.copyFile(external,ensembleFixture);
      const project=parseProject(new Uint8Array(await fs.readFile(ensembleFixture)));
      const tracks=project.score.parts;
      const active=tracks.find(track=>track.id===project.partId);
      assert.equal(tracks.length,4);
      assert(active?.notes.length,'De actieve partij bevat noten voor Ctrl+A.');
      const expectedIds=tracks.map(track=>track.id).sort();
      const toggle='.workspace-part-tabs '+actionSelector('ensemble-view');
      const solo='#paper-view #sheet .music-bar';
      const ensembleTracks='#ensemble-view .ensemble-track';
      async function assertEnsemble(label) {
        await until(visible(ensembleTracks),label+' — partituur gerenderd');
        assert.deepEqual(await evaluate('[...new Set([...document.querySelectorAll('+JSON.stringify(ensembleTracks)+')].map(track=>track.dataset.ensemblePart))].sort()'),expectedIds,label);
        assert.equal(await evaluate(query(toggle)+'?.getAttribute("aria-pressed")'),'true',label);
        assert.equal(await evaluate(visible(solo)),false,label);
      }
      opening.push(ensembleFixture);
      await action('open-project','.workspace-header');
      await until(query('.workspace-title h1')+'?.textContent.includes('+JSON.stringify(project.score.title)+')','het vierpartijenproject geladen');
      await click(toggle);
      await assertEnsemble('Alle partijen activeren');
      await click(toggle);
      await assertEnsemble('Alle partijen opnieuw kiezen');
      for(const bar of Object.keys(workbars)){
        await switchBar(bar);
        await assertEnsemble(workbars[bar][0]);
      }
      await key('a',2);
      await assertEnsemble('Ctrl+A');
      await key('Escape');
      await route('layout','pagina-indeling','sheet-dialog:layout');
      await until(visible('#editor-preview .paper .music-bar'),'bladopmaak toont de actieve partij in de voorvertoning');
      await assertEnsemble('Bladopmaak');
      await action('sheet-dialog-close','#sheet-dialog');
      await until('!'+visible('#sheet-dialog[open]'),'bladopmaak gesloten');
      if(external){
        await route('chords','kaarten-en-schema','progression:cards');
        const cards='dialog.progression-dialog[open]';
        const selectedGrip=cards+' [data-p-arrangement-grip][aria-pressed="true"]';
        const apply=cards+' [data-p-action="arrangement-grips-apply"]';
        await expectWindow(cards);
        await click(cards+' [data-p-select-bar="4"]');
        await click(cards+' [data-p-select-bar="6"]');
        await click(cards+' [data-p-action="grip-mode:suggest"]');
        await until(visible(selectedGrip),'de bestaande grepen zijn voorgeselecteerd');
        const groups=await evaluate('[...document.querySelectorAll("[data-p-arrangement-group] > summary")].map(row=>[row.querySelector("strong").textContent,row.querySelector("small").textContent])');
        assert.deepEqual(groups.map(([symbol,count])=>[symbol.toUpperCase(),count]),[['F','8×']],'Alleen het akkoord op de aangekruiste maatkaarten verschijnt.');
        assert.equal(await evaluate('document.querySelectorAll('+JSON.stringify(selectedGrip)+').length'),2,'Beide bewaarde F-grepen blijven geselecteerd.');
        assert.equal(await evaluate(query(apply)+'?.disabled'),true,'De voorselectie stelt geen wijziging voor.');
        const image=await wc.capturePage({stayHidden:true,stayAwake:true});
        await fs.writeFile(path.join(output,'antibes-grepen-voorgeselecteerd.png'),image.toPNG());
        await click(cards+' [data-p-action="close"]');
        await assertEnsemble('Kaarten sluiten');
        report.cardGrips={selectedMeasureLabels:['5','7'],groups,configuredGrips:2};
      }
      await action('inspector:export','.workspace-header');
      await assertEnsemble('Exporteren');
      const filename=path.join(output,'actieve-partij-vanuit-ensemble.pdf');
      saving.push(filename);
      await route('output','exporteren','export-pdf');
      await until(query('#notice')+'?.textContent.includes('+JSON.stringify(path.basename(filename))+')','PDF van actieve partij bewaard',42000);
      await assertEnsemble('Na PDF-export');
      const printed=await readPrintedPdf(app,filename);
      const printedText=printed.pages.flat().join(' ');
      assert(printedText.includes(active.name),'De PDF vermeldt de actieve partij.');
      await action('part-switch:'+encodeURIComponent(active.id),'.workspace-part-tabs');
      await until(visible(solo),'De expliciete partijkeuze toont één partij.');
      assert.equal(await evaluate(visible(ensembleTracks)),false);
      const soloFilename=path.join(output,'actieve-partij-als-soloblad.pdf');
      saving.push(soloFilename);
      await route('output','exporteren','export-pdf');
      await until(query('#notice')+'?.textContent.includes('+JSON.stringify(path.basename(soloFilename))+')','PDF van de afzonderlijk gekozen partij bewaard',42000);
      const soloPrinted=await readPrintedPdf(app,soloFilename);
      assert.deepEqual(printed.pages,soloPrinted.pages,'De export vanuit Alle partijen komt overeen met de PDF van de gekozen partij.');
      report.ensemble={title:project.score.title,tracks:tracks.map(track=>track.name),ribbons:Object.keys(workbars).length,pdfPages:printed.pages.length};
    });

    opening.push(fixture);
    await action('open-project','.workspace-header');
    await until(query('#notice')+'?.textContent.includes("Muziekstuk geopend.")','de gitaarproef geladen');

    await step('Alle lintsecties openen standaard en groeperen de knoppen compact op kleur',async()=>{
      assert.deepEqual(await evaluate('[...document.querySelectorAll(".ribbon-primary [role=tab]")].map(n=>[n.dataset.toolTab,n.querySelector(":scope > span").textContent.trim()])'),
        Object.entries(workbars).map(([id,[label]])=>[id,label]));
      for(const [bar,[,tasks]] of Object.entries(workbars)){
        await switchBar(bar);
        const rows=await evaluate(`Array.from(document.querySelectorAll('#ribbon-tools details[data-ribbon-task]'),tab=>{
          const summary=tab.querySelector(':scope > summary');
          const groupPanel=tab.querySelector(':scope > .ribbon-task-groups');
          return {
            id:tab.dataset.ribbonTask,
            label:summary.querySelector('.ribbon-task-name').textContent.trim(),
            icons:Array.from(summary.querySelectorAll('svg'),icon=>icon.dataset.icon),
            open:tab.open,
            overflow:groupPanel.scrollWidth>groupPanel.clientWidth+2,
            groups:Array.from(groupPanel.querySelectorAll(':scope > section[data-ribbon-group]'),group=>{
              const {left,right,top}=group.getBoundingClientRect();
              return {id:group.dataset.ribbonGroup,name:group.getAttribute('aria-label'),role:group.getAttribute('role'),
                hasHeading:Boolean(group.querySelector(':scope > h3')),color:getComputedStyle(group).backgroundColor,left,right,top,
                actions:Array.from(group.querySelectorAll('[data-action]'),button=>button.dataset.action)};
            }),
          };
        })`);
        assert.deepEqual(rows.map(row=>row.id),tasks.map(id=>bar+':'+id),'Taakvolgorde in '+bar);
        assert(rows.every(row=>row.label&&row.groups.length>0),'Elke tab heeft een herkenbare naam en minstens één knopgroep.');
        assert(rows.every(row=>row.open),`Alle secties van ${bar} zijn standaard open.`);
        const groups=rows.flatMap(row=>row.groups.map(group=>group.id));
        assert.equal(groups.length,new Set(groups).size,'Groepen in '+bar+' hebben een eigen identiteit.');
        for(const row of rows){
          assert.deepEqual(row.icons,['next'],`${row.label} toont bij de naam alleen de inklappijl.`);
          assert.equal(row.overflow,false,`${row.label} past binnen de lintbreedte.`);
          for(const [index,group] of row.groups.entries()){
            assert(group.name&&group.role==='group',`${group.id} behoudt een toegankelijke groepsnaam.`);
            assert.equal(group.hasHeading,false,`${group.id} gebruikt geen aparte titelregel.`);
            assert.notEqual(group.color,'rgba(0, 0, 0, 0)',`${group.id} heeft een herkenbare achtergrond.`);
            if(index)assert.notEqual(group.color,row.groups[index-1].color,`${group.id} heeft een andere tint dan de vorige groep.`);
          }
        }
        if(bar==='compose'){
          const [first,second]=rows.find(row=>row.id==='compose:selecteren').groups;
          assert(Math.abs(first.top-second.top)<=2&&first.right<=second.left+1,'De selectiegroepen staan naast elkaar op dezelfde regel.');
        }
        report.workbars[bar]=rows;
        for(const task of tasks){
          const target='#ribbon-tools '+taskSelector(bar,task);
          const before=await evaluate(query(target)+'.open');
          const summary=target+' > summary';
          await click(summary);
          await until(query(target)+'.open==='+!before,task+' wisselt open/dicht');
          await click(summary);
          await until(query(target)+'.open==='+before,task+' keert terug');
        }
        assert(await evaluate(visible('#paper-view #sheet .music-bar')),'Notenblad blijft in beeld in '+bar);
      }
      const location=await evaluate('(()=>{const r=s=>document.querySelector(s).getBoundingClientRect();return {rail:r(".workspace-rail").left,tools:r(".workspace-tools").left,sheet:r("#music-sheet").left,headerBottom:r(".workspace-header").bottom,sheetTop:r("#music-sheet").top,transportTop:r(".transport-bar").top};})()');
      assert(location.rail<=location.tools&&location.tools<location.sheet&&location.headerBottom<location.sheetTop&&location.sheetTop<location.transportTop);
      const task='#ribbon-tools '+taskSelector('compose','ritme');
      await switchBar('compose');
      const open=await evaluate(query(task)+'.open');
      await click(task+' > summary');
      await switchBar('measures');
      await switchBar('compose');
      assert.equal(await evaluate(query(task)+'.open'),!open,'De tabstand blijft behouden bij wisselen van werkbalk.');
    });

    await step('Bestanden, zoeken, recent, instrumenten en bronvergelijking vanuit Muziek',async()=>{
      opening.push(null);
      await route('files','starten','open');
      for(let tries=0;opening.length&&tries<50;tries++)await delay(40);
      assert.equal(opening.length,0,'Het bestaande bestandsvenster is aangeroepen.');
      for(const [command,label] of [['library-search','Muziek zoeken'],['library-recent','Recente werkmappen']]){
        await route('files','starten',command);
        await expectWindow(library);
        assert.equal(await evaluate(query(library)+'?.getAttribute("aria-label")'),label);
        await action('library-close',library);
        await until('!'+visible(library),'Terug naar blad');
      }
      await route('files','starten','new-score');
      await expectWindow(currentModal);
      assert(await evaluate(visible(currentModal+' [name=partInstrumentSearch]')));
      await dismiss(currentModal);
      await route('files','starten','own');
      await until(visible('#chord-builder'),'akkoordschema in de bestaande werkruimte');
      await action('builder-cancel','.composer-editor');
      await until('!'+visible('#chord-builder'),'akkoordschema gesloten');
      await route('files','partijen','part-add');
      await expectWindow(currentModal);
      assert(await evaluate(visible(currentModal+' [name=partName]')));
      await dismiss(currentModal);
      await route('files','bron','part-source');
      await expectWindow('dialog.source-comparison[open]');
      await click('dialog[open] [data-review-close]');
      await until('!'+visible('dialog.source-comparison[open]'),'bronvergelijking gesloten');
      await route('files','partijen','parts-manager');
      await expectWindow(currentModal);
      assert.equal(await evaluate('document.querySelectorAll(".part-manager-row").length'),score.parts.length);
      await dismiss(currentModal);
      opening.push(null);
      await route('files','partijen','part-import');
      for(let tries=0;opening.length&&tries<50;tries++)await delay(40);
      assert.equal(opening.length,0,'Partij importeren gebruikt het bestandsvenster.');
    });

    await step('Alle muziekbewerkingen, toonhoogte, sleutelkeuze en slagwerk',async()=>{
      const observed=[];
      for(const bar of Object.keys(workbars)){
        await switchBar(bar);
        observed.push(...await evaluate('[...document.querySelectorAll("#ribbon-tools [data-composition-tool]")].map(n=>n.dataset.compositionTool)'));
      }
      const expected=COMPOSITION_TOOLS.map(tool=>tool.id);
      assert.deepEqual([...new Set(observed)].sort(),[...expected].sort(),'Alle 176 geregistreerde bewerkingen blijven bereikbaar.');
      await switchBar('compose');
      assert(await evaluate(query('#ribbon-tools '+actionSelector('composition-tool:semitone-up'))+'.disabled'));
      await click(note);
      await until(query(note)+'?.getAttribute("aria-pressed")==="true"','bestaande notenselectie');
      assert.equal(await evaluate(query('#ribbon-tools '+actionSelector('composition-tool:semitone-up'))+'.disabled'),false);
      await route('compose','toonhoogte','composition-tool:semitone-up');
      await until('!'+query('.workspace-header '+actionSelector('undo'))+'?.disabled','toonhoogtebewerking staat in geschiedenis');
      await action('undo','.workspace-header');
      await until('!'+query('.workspace-header '+actionSelector('redo'))+'?.disabled','toonhoogtebewerking kan opnieuw worden uitgevoerd');
      if(!await evaluate(query(note)+'?.getAttribute("aria-pressed")==="true"'))await click(note);
      await route('measures','maat-toonsoort-en-tempo','composition-tool:staff-clef');
      const clefSelector='[data-inline-kind="staff-clef"] [name=staffClef], dialog[open] [name=staffClef]';
      await until(visible(clefSelector),'sleutelkeuze geopend vanuit Maten');
      await key('Escape');
      await until('!'+visible(clefSelector),'sleutelkeuze gesloten');
      if(!await evaluate(query(note)+'?.getAttribute("aria-pressed")==="true"'))await click(note);
      await route('measures','markeringen','sheet-dialog:measures');
      await until(visible('#sheet-dialog[open][data-sheet-window="measures"]'),'maatdetails geopend vanuit Maten');
      await action('sheet-dialog-close','#sheet-dialog');
      await until('!'+visible('#sheet-dialog[open]'),'maattekens gesloten');
      await action('part-switch:nav-drums','.workspace-part-tabs');
      await until(query('.workspace-part-tabs [aria-selected=true]')+'?.textContent.includes("Drumstel")','slagwerk is actief');
      await switchBar('compose');
      const percussion='#ribbon-tools '+actionSelector('entry-drum-assign');
      assert(await evaluate('Boolean('+query(percussion)+')'),'De conditionele slagwerkknop blijft bereikbaar.');
      assert(await evaluate(query(percussion)+'.disabled'),'De slagwerkknop wacht op een notenselectie.');
      await click(note);
      await until(query(percussion)+'?.disabled===false','slagwerktoon kan worden bewerkt');
      const drumTone='#ribbon-tools '+actionSelector('composition-tool:semitone-up');
      assert(await evaluate(query(drumTone)+'?.disabled || '+query(drumTone)+'?.getAttribute("aria-disabled")==="true"'));
      await switchBar('view');
      const drumTab='#ribbon-tools '+actionSelector('layer:tab');
      assert(await evaluate(query(drumTab)+'?.disabled || '+query(drumTab)+'?.getAttribute("aria-disabled")==="true"'));
      await action('part-switch:nav-guitar','.workspace-part-tabs');
    });

    await step('Alle harmoniebewerkingen, Kaarten en het toonladdergereedschap',async()=>{
      await switchBar('chords');
      const harmonyButtons=JSON.stringify('#ribbon-tools [data-action^="harmony-tool:"]');
      const actions=await evaluate('[...document.querySelectorAll('+harmonyButtons+')].map(n=>n.dataset.action.slice(13))');
      assert.deepEqual([...new Set(actions)].sort(),HARMONY_TOOLS.map(tool=>tool.id).sort());
      await route('chords','onderzoek','harmony-group:all');
      await expectWindow('dialog.harmony-palette[open]','inline');
      const palette='dialog.harmony-palette[open]';
      assert.equal(await evaluate('document.querySelectorAll('+JSON.stringify(palette+' [data-harmony-tool]')+').length'),37);
      await fill(palette+' input[type=search]','barre');
      assert(await evaluate(visible(palette+' [data-harmony-tool=family]')));
      await click(palette+' [data-h-action=close]');
      await route('chords','ladders-en-functies','harmony-tool:scales');
      await expectWindow('dialog.harmony-dialog[open]','inline');
      await click('dialog.harmony-dialog[open] [data-h-action="close"]');
      await route('chords','kaarten-en-schema','progression:cards');
      await expectWindow('dialog.progression-dialog[open]');
      await click('dialog.progression-dialog[open] [data-p-action="close"]');
      await until('!'+visible('dialog.progression-dialog[open]'),'Kaarten gesloten');
    });

    await step('Afspelen houdt tempo, oefenpaneel, mixer en opname-eigenschappen bereikbaar',async()=>{
      await switchBar('tempo');
      const before=await evaluate(query('.transport-bar '+actionSelector('tempo-click'))+'?.getAttribute("aria-pressed")');
      await route('tempo','afspelen','composition-tool:metronome');
      await until(query('.transport-bar '+actionSelector('tempo-click'))+'?.getAttribute("aria-pressed")!=='+JSON.stringify(before),'metronoomschakelaar werkt in transport');
      await route('tempo','afspelen','composition-tool:metronome');
      await route('tempo','afspelen','ribbon:practice');
      await expectWindow('#transport-practice-panel','practice');
      await action('latency-guide','#transport-practice-panel');
      await expectWindow(currentModal);
      assert(await evaluate(visible('#input-check-start')));
      await dismiss(currentModal);
      await route('tempo','afspelen','mixer-toggle');
      await expectWindow('#practice-mixer','practice');
      await action('mix-properties:nav-guitar','#practice-mixer');
      await expectWindow('dialog.mixer-properties-modal[open]');
      assert(await evaluate(visible('[data-mixer-properties] [data-eq-disclosure] > summary')));
      await dismiss('dialog.mixer-properties-modal[open]');
      await action('mixer-toggle','.transport-bar');
      await until('!'+visible('#practice-mixer'),'mixer gesloten');
    });

    await step('Een leeg herhaalveld blijft bewaard en speelt door tot Stop',async()=>{
      const repeatFile=path.join(output,'doorlopend-oefenen.guitarist');
      const repeatTitle='Doorlopend oefenen';
      const oneBar={...score,title:repeatTitle,tempo:600,tempoMap:[{beat:0,bpm:600}],measures:score.measures.slice(0,1),parts:[{
        ...score.parts[0],notes:score.parts[0].notes.filter(note=>note.beat<4),chords:score.parts[0].chords.slice(0,1),
      }]};
      await fs.writeFile(repeatFile,projectBytes(oneBar,'nav-guitar',{mode:'original'},{
        loops:1,firstMeasure:1,lastMeasure:1,bpm:600,followTempo:false,mode:'metronome',click:true,backing:false,countInBars:0,
      }));
      const repeats='.transport-bar [name="selectionLoops"]';
      const position=query('#transport-position')+'?.textContent';
      const open=async(file,title)=>{
        opening.push(file);
        await action('open-project','.workspace-header');
        const loaded=query('.workspace-title h1')+'?.textContent==='+JSON.stringify(title);
        const discard='dialog[open] button[value="open"]';
        await until(loaded+'||'+visible(discard),'oefenproject of bevestiging zichtbaar');
        if(await evaluate(visible(discard)))await click(discard);
        await until(loaded,'oefenproject geladen');
      };
      await open(repeatFile,repeatTitle);
      assert.equal(await evaluate(query(repeats)+'?.value'),'1');
      await fill(repeats,25);
      await key('Enter');
      assert.equal(await evaluate(query(repeats)+'?.defaultValue'),'25');
      await click('#transport-play');
      await until(`${query('#transport-play')}?.disabled && /ronde [1-9]/.test(${position})`,'25 herhalingen starten');
      await click('#transport-stop');

      await click(repeats);
      await key('a',2);
      await key('Delete');
      await key('Enter');
      assert.equal(await evaluate(query(repeats)+'?.defaultValue'),'');
      await action('save-project','.workspace-header');
      await until(query('#project-state')+'?.textContent==="Opgeslagen"','leeg herhaalveld opgeslagen');
      assert.equal(parseProject(new Uint8Array(await fs.readFile(repeatFile))).practice.loops,null);
      await open(fixture,score.title);
      await open(repeatFile,repeatTitle);
      assert.equal(await evaluate(query(repeats)+'?.value'),'');
      assert.equal(await evaluate(query(repeats)+'?.placeholder'),'∞');

      await click('#transport-play');
      await until(`/ronde ([3-9]|[0-9]{2,})$/.test(${position})`,'ongelimiteerd oefenen bereikt minstens de derde ronde');
      await click('#transport-pause');
      await until(query('#transport-pause')+'?.getAttribute("aria-label")==="Verder spelen"','oefening gepauzeerd');
      const paused=await evaluate(position);
      await delay(300);
      assert.equal(await evaluate(position),paused);
      await click('#transport-pause');
      await until(query('#transport-pause')+'?.getAttribute("aria-label")==="Pauzeren" && ('+position+')!=='+JSON.stringify(paused),'dezelfde oefening hervat');
      await click('#transport-stop');
      await until('!'+query('#transport-play')+'?.disabled && '+query('#transport-stop')+'?.disabled','doorlopende oefening gestopt');

      if(process.env.GC_LONG_PRACTICE_PROJECT){
        const ensembleFile=path.join(output,'Did you mean it - oefenproef.guitarist');
        await fs.copyFile(process.env.GC_LONG_PRACTICE_PROJECT,ensembleFile);
        const ensemble=parseProject(new Uint8Array(await fs.readFile(ensembleFile)));
        assert.equal(ensemble.score.parts.length,4);
        await open(ensembleFile,ensemble.score.title);
        await fill('.transport-bar [name="transportBpm"]',200);
        await key('Enter');
        await fill(repeats,10);
        await key('Enter');
        await action('ensemble-view','.workspace-part-tabs');
        await evaluate(`(() => {
          const original=window.AudioWorkletNode;
          const heard=window.practiceDurationChannels=new Set();
          window.restorePracticeDurationWorklet=()=>{window.AudioWorkletNode=original;};
          window.AudioWorkletNode=class extends original {
            constructor(...args){
              super(...args);
              this.port.addEventListener('message',event=>{
                for(const message of Array.isArray(event.data)?event.data:[event.data]){
                  if(message?.type==='eventCall'&&message.data?.type==='noteOn')heard.add(message.data.data.channel);
                }
              });
              this.port.start();
            }
          };
        })()`);
        try{
          await click('#transport-play');
          await until(`window.practiceDurationChannels.size>=4 && /Maat \\d+ · tel \\d+ · ronde 1$/.test(${position}) && Boolean(${query('#ensemble-view [data-playing]')})`,
            'vier audiokanalen spelen met een zichtbare cursor op 200 BPM',45000);
          report.practiceDuration={title:ensemble.score.title,bpm:200,loops:10,audioChannels:await evaluate('window.practiceDurationChannels.size'),cursor:await evaluate(position)};
          await click('#transport-stop');
          await until('!'+query('#transport-play')+'?.disabled','de lange oefening gestopt');
        }finally{
          await evaluate('window.restorePracticeDurationWorklet(); delete window.restorePracticeDurationWorklet; delete window.practiceDurationChannels;');
        }
        await action('save-project','.workspace-header');
        await until(query('#project-state')+'?.textContent==="Opgeslagen"','instellingen van de lange proefkopie opgeslagen');
        const fixed=parseProject(new Uint8Array(await fs.readFile(ensembleFile))).practice;
        assert.equal(fixed.bpm,200);
        assert.equal(fixed.followTempo,false);
        assert.equal(fixed.loops,10);
      }
      await open(fixture,score.title);
    });

    await step('Bladinstellingen verschijnen in het lint en uitvoer blijft werken',async()=>{
      for(const [tab,kind] of [['pagina-indeling','layout'],['afmetingen','dimensions'],['stijl-en-titel','style']]){
        await route('layout',tab,'sheet-dialog:'+kind);
        const selector='#sheet-dialog[open][data-sheet-window='+JSON.stringify(kind)+']';
        await expectWindow(selector,'inline');
        assert(await evaluate(visible(selector+' #editor-controls')));
        if(kind==='layout'){
          const measures=selector+' [name=measuresPerLine]';
          await fill(measures,2);
          await key('Enter');
          await until('document.querySelectorAll("#sheet .music-line").length >= 2','maten worden werkelijk verdeeld');
          assert.equal(await evaluate('document.querySelectorAll("#sheet .music-bar").length'),4);
        }
        await action('sheet-dialog-close',selector);
        await until('!'+visible(selector),'bladeditor gesloten');
      }
      for(const [format,extension,pattern] of [['pdf','pdf',/^%PDF-/],['xml','musicxml',/<score-partwise/],['midi','mid',/^MThd/]]){
        const file=path.join(output,'navigatie-uitvoer.'+extension);
        saving.push(file);
        await route('output','exporteren','export-'+format);
        await until(query('#notice')+'?.textContent.includes('+JSON.stringify(path.basename(file))+')',format+' geëxporteerd',42000);
        assert.match((await fs.readFile(file)).toString('utf8'),pattern);
      }
    });

    await step('Akkoordwisselingen tonen alleen de eerste akkoordnaam en greep, ook in PDF',async()=>{
      const filename=path.join(output,'akkoordwisselingen.guitarist');
      const title='Bladproef akkoordwisselingen';
      const guitar=score.parts[0],tuning=guitar.tuning;
      const frets={C:[8,10,10,9,8,8],F:[13,15,15,14,13,13]};
      const original=[[0,'C'],[2,'C'],[4,'C'],[8,'C'],[12,'F'],[16,'F'],[20,'C'],[24,'C'],[28,'C']];
      const changes=[[0,'C'],[12,'F'],[20,'C']];
      const chords=original.map(([beat,symbol],index)=>({beat,symbol,duration:(original[index+1]?.[0]??32)-beat,
        authoredGrip:{symbol,frets:frets[symbol],tuning,capo:0},
      }));
      const measures=Array.from({length:8},(_,i)=>({start:i*4,length:4,numerator:4,denominator:4,label:`M${i+1}`}));
      const chordScore={...score,title,measures,parts:[{...guitar,notes:[],chords}]};
      await fs.writeFile(filename,projectBytes(chordScore,guitar.id,{
        mode:'original',notation:'chords',showChords:true,chordGripDisplay:'inline',measuresPerLine:2,fitPages:1,
      },{}));

      async function open(project,expectedTitle){
        const loaded=query('.workspace-title h1')+'?.textContent==='+JSON.stringify(expectedTitle);
        const discard='dialog[open] button[value="open"]';
        opening.push(project);
        await action('open-project','.workspace-header');
        await until(loaded+'||'+visible(discard),'bladproef of bevestiging zichtbaar');
        if(await evaluate(visible(discard)))await click(discard);
        await until(loaded,'bladproef geladen');
      }
      const style='#sheet-dialog[open][data-sheet-window="style"]';
      const checkbox=style+' [name="chordsOnChangeOnly"]';
      const openStyle=()=>route('layout','stijl-en-titel','sheet-dialog:style');
      async function closeStyle(){
        await action('sheet-dialog-close',style);
        await until('!'+visible(style),'bladstijl gesloten');
      }
      async function checkSheet(surface,onsets){
        const rows=`Array.from(${query(surface)}.querySelectorAll('.chord-symbol'),node=>[Number(node.dataset.chordBeat??node.dataset.renderChordBeat),node.dataset.chordSymbol])`;
        await until(`Boolean(${query(surface)})&&JSON.stringify(${rows})===${JSON.stringify(JSON.stringify(onsets))}`,'verwachte akkoordnamen bij '+surface);
        const grips=await evaluate(`Array.from(${query(surface)}.querySelectorAll('.inline-chord-grip'),node=>[Number(node.dataset.gripBeat),JSON.parse(node.dataset.gripFrets)])`);
        assert.deepEqual(grips,onsets.map(([beat,symbol])=>[beat,frets[symbol]]),`De grepen volgen dezelfde inzetten op ${surface}.`);
      }
      async function checkPdf(name,onsets){
        const pdfFile=path.join(output,name);
        saving.push(pdfFile);
        await route('output','exporteren','export-pdf');
        await until(query('#notice')+'?.textContent.includes('+JSON.stringify(name)+')','akkoordblad geëxporteerd',42000);
        const {pages}=await readPrintedPdf(app,pdfFile);
        const tokens=pages.flat().map(value=>value.trim());
        assert.deepEqual(tokens.filter(word=>word==='C'||word==='F'),onsets.map(([,symbol])=>symbol),'PDF bevat de verwachte akkoordnamen.');
        assert.deepEqual(tokens.filter(word=>word==='8'||word==='13'),onsets.map(([,symbol])=>String(frets[symbol][0])),'PDF bevat de positieaanduidingen van de verwachte gripdiagrammen.');
        return {file:name,pages:pages.length,chords:onsets.length};
      }

      await open(filename,title);
      await checkSheet('#sheet',original);
      assert(await evaluate('document.querySelectorAll("#sheet .music-line").length>1'),'De proef bevat herhaalde akkoorden over regelgrenzen.');
      report.chordDisplay={original:await checkPdf('akkoordlabels-alle-inzetten.pdf',original)};
      await openStyle();
      assert.equal(await evaluate(query(checkbox)+'?.checked'),false);
      await checkSheet('#editor-preview',original);
      await click(checkbox);
      assert.equal(await evaluate(query(checkbox)+'?.checked'),true);
      await checkSheet('#editor-preview',changes);
      await closeStyle();
      await checkSheet('#sheet',changes);
      report.chordDisplay.changes=await checkPdf('akkoordlabels-bij-wisseling.pdf',changes);
      await action('save-project','.workspace-header');
      await until(query('#project-state')+'?.textContent==="Opgeslagen"','weergavekeuze opgeslagen');
      const saved=parseProject(new Uint8Array(await fs.readFile(filename)));
      assert.equal(saved.settings.chordsOnChangeOnly,true);
      assert.deepEqual(saved.score.parts[0].chords,chords,'De weergave laat alle bronakkoorden intact.');

      await open(fixture,score.title);
      await open(filename,title);
      await checkSheet('#sheet',changes);
      await openStyle();
      assert.equal(await evaluate(query(checkbox)+'?.checked'),true);
      await click(checkbox);
      assert.equal(await evaluate(query(checkbox)+'?.checked'),false);
      await checkSheet('#editor-preview',original);
      await closeStyle();
      await checkSheet('#sheet',original);
      await open(fixture,score.title);
    });

    await step('Weergave bewaart snelle toegang tot muziekweergave en vensters',async()=>{
      await route('view','werkblad','toggle-outline');
      await until(visible('.score-outline'),'structuur naast het blad zichtbaar');
      assert(await evaluate(visible('#paper-view #sheet')));
      await route('view','werkblad','toggle-outline');
      await until('!'+visible('.score-outline'),'structuur weer dicht');
      await route('view','werkruimte','dock-reset');
      assert(await evaluate(visible('.ribbon-primary')));
      await action('toggle-ribbon','.ribbon-primary');
      await until('!'+visible('#edit-side-panel'),'hoofdlint ingeklapt');
      await action('toggle-ribbon','.ribbon-primary');
      await until(visible('#edit-side-panel'),'hoofdlint weer open');
    });

    await step('Pijltoetsen houden focus op het hoofdlint',async()=>{
      await switchBar('files');
      assert.equal(await evaluate('document.activeElement?.id'),'tab-files','De focus blijft bij de aangeklikte werkbalk.');
      await key('ArrowDown');
      await until(query('#tab-compose')+'?.getAttribute("aria-selected")==="true" && document.activeElement?.id==="tab-compose"','toetsenbord schuift naar Noten');
      await key('End');
      await until(query('#tab-view')+'?.getAttribute("aria-selected")==="true" && document.activeElement?.id==="tab-view"','End schuift naar Weergave');
      await key('Home');
      await until(query('#tab-files')+'?.getAttribute("aria-selected")==="true" && document.activeElement?.id==="tab-files"','Home schuift terug naar Muziek');
    });
    await step('Gecontroleerde zoekopdracht, partij kiezen en PDF-uitvoer',async()=>{
      await route('files','starten','library-search');
      await expectWindow(library);
      assert.equal(await evaluate('document.activeElement?.id'),'search-title');
      await fill('#search-title','Navigatiecatalogus');
      await key('Enter');
      await until(visible(library+' '+actionSelector('edition:0')),'catalogusresultaat zichtbaar');
      await action('edition:0',library);
      const part=library+' .part-card';
      await until(query(part)+'?.textContent.includes("Catalogusgitaar")','beschikbare cataloguspartij');
      await click(part);
      await until('!'+visible(library),'bronkeuze gesloten');
      if(await evaluate(visible(currentModal+' button[value=open]')))await click(currentModal+' button[value=open]');
      await until(query('.workspace-title h1')+'?.textContent.includes("Navigatiecatalogus")','gekozen bron geeft een geopend werkblad');
      const file=path.join(output,'navigatiecatalogus.pdf');
      saving.push(file);
      await route('output','exporteren','export-pdf');
      await until(query('#notice')+'?.textContent.includes("navigatiecatalogus.pdf")','gekozen bron geëxporteerd',42000);
      assert.match((await fs.readFile(file)).subarray(0,5).toString('ascii'),/^%PDF-/);
      assert.deepEqual(report.requests,[
        '/advancedsearch.php','/metadata/navigation-catalog-fixture','/download/navigation-catalog-fixture/Catalogusgitaar.musicxml',
      ]);
    });
    assert.equal(opening.length,0);
    assert.equal(saving.length,0);
    assert.deepEqual(report.errors,[]);
    report.status='passed';
    return 0;
  }catch(error){
    report.status='failed';
    report.failure=error.stack;
    return 1;
  }finally{
    dialog.showOpenDialog=originalOpen;
    dialog.showSaveDialog=originalSave;
    globalThis.fetch=originalFetch;
    wc.session.webRequest.onBeforeRequest(null);
    wc.removeListener('console-message',onError);
    if(wc.debugger.isAttached())wc.debugger.detach();
    await record();
  }
}

module.exports={runNavigationOverhaul};

