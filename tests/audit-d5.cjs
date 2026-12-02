'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {setTimeout: delay} = require('node:timers/promises');
const {BrowserWindow} = require('electron');
const {checkPartTabs,checkChordLayout,checkChordScoreInView,checkOutputLayout,checkScaleLabels,checkScanReview} = require('./audit-d6.cjs');

async function runAuditD5({win,app,dialog,output}){
  const latestFollowup=process.argv.includes('--accept-audit-d8');
  const liveFollowup=latestFollowup||process.argv.includes('--accept-audit-d7');
  const followup=liveFollowup||process.argv.includes('--accept-audit-d6');
  const wc=win.webContents;
  const report={status:'running',version:app.getVersion(),packaged:app.isPackaged,cases:[],errors:[]};
  const get=selector=>'document.querySelector('+JSON.stringify(selector)+')';
  const action=id=>'[data-action="'+id+'"]';
  const panel=id=>'#tool-panel '+action(id);
  const evalJs=code=>wc.executeJavaScript(code,true);
  const noteSlot='#sheet [data-entry-kind="staff"][data-entry-beat="0"]';
  const firstNote=noteSlot+'[data-entry-note-id]';
  const originalOpen=dialog.showOpenDialog,originalSave=dialog.showSaveDialog;
  const listen=event=>{if((event.level==='error'||event.level===3)&&!event.message.startsWith('ResizeObserver loop completed'))report.errors.push(event.message);};
  async function until(expression,label,timeout=14000){
    const end=Date.now()+timeout;
    while(Date.now()<end){
      const value=await evalJs(expression);
      if(value)return value;
      await delay(55);
    }
    throw Error(label+' · '+await evalJs('document.querySelector("#notice")?.textContent||document.querySelector("#app")?.textContent.slice(0,240)||""'));
  }
  async function fresh(){
    await evalJs('document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))');
  }
  async function compactViewport(work){
    const native=latestFollowup&&win.isVisible();
    const bounds=native?win.getBounds():null;
    if(native)win.setContentSize(800,650);
    else await wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width:800,height:650,deviceScaleFactor:1,mobile:false});
    try {
      await until('Math.abs(innerWidth-800)<=1&&Math.abs(innerHeight-650)<=1','Vensterinhoud op 800 × 650 ingesteld');
      await fresh();
      return await work(native);
    } finally {
      if(native)win.setBounds(bounds);
      else await wc.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');
      await fresh();
    }
  }
  async function click(selector){
    const point=await until(`(()=>{
      const node=${get(selector)};
      if(!node||node.disabled||!node.getClientRects().length)return null;
      node.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
      const r=node.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);
      const hit=document.elementFromPoint(x,y);
      return node.contains(hit)||node.hasAttribute('data-entry-kind')&&node.closest('svg')?.contains(hit)?{x,y}:null;
    })()`,selector);
    for(const [type,buttons] of [['mousePressed',1],['mouseReleased',0]]){
      await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type,buttons,button:'left',clickCount:1,...point});
    }
    await fresh();
  }
  async function key(key,code=key,windowsVirtualKeyCode,modifiers=0){
    for(const type of ['rawKeyDown','keyUp'])await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode,modifiers});
    await fresh();
  }
  async function screenshot(name){
    await fresh();
    const shot=await wc.debugger.sendCommand('Page.captureScreenshot',{format:'png'});
    await fs.writeFile(path.join(output,name+'.png'),Buffer.from(shot.data,'base64'));
  }
  async function exported(file, timeout=25000){
    const end=Date.now()+timeout;
    while(Date.now()<end){if(await fs.stat(file).catch(()=>null))return fs.readFile(file);await delay(60);}
    throw Error('Bestand ontbreekt · '+await evalJs('document.querySelector("dialog[open] [role=alert],#notice")?.textContent||""'));
  }
  async function station(id){
    await click('.d5-stations '+action('station:'+id));
    await until(`document.querySelector('#workspace')?.dataset.station===${JSON.stringify(id)}`,'Werkplek '+id);
    assert.ok(await evalJs('Boolean(document.querySelector("#transport-play"))'));
  }
  async function step(name, work){
    report.current=name;
    const details=await work();
    report.cases.push({name,...details});
    delete report.current;
  }
  async function queryPalette(query,result){
    await key('k','KeyK',75,2);
    const input='dialog[open] [data-c-global-query]';
    await until('Boolean('+get(input)+')','Ctrl+K opent het opdrachtvenster');
    await evalJs(`(()=>{const input=${get(input)};input.value=${JSON.stringify(query)};input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    const match='dialog[open] [data-c-global-result][data-command-action="'+result+'"]';
    await until('Boolean('+get(match)+')','De opdracht verschijnt in de zoekresultaten');
    await click(match);
    await until('!document.querySelector("dialog[open] [data-c-global-query]")','Opdrachtenzoeker sluit');
  }
  const controls={wc,click,key,until,evalJs,screenshot,action,station,dialog,output};

  try{
    wc.on('console-message',listen);
    wc.debugger.attach('1.3');
    await wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    await until('Boolean(document.querySelector("#workspace[data-station=write]"))','Schrijven opent op een leeg blad');
    if(process.argv.includes('--visible-tool-windows')){
      for(let attempt=0;attempt<30&&!win.isVisible();attempt++)await delay(50);
      assert.equal(win.isVisible(),true,'De proef gebruikt een zichtbaar Windows-venster.');
    }
    report.visible=win.isVisible();
    await step('Vijf werkplekken behouden het blad en de transportbalk',async()=>{
      const panes=await evalJs(`[...document.querySelectorAll('.d5-stations button')].map(node=>node.textContent.trim())`);
      assert.deepEqual(panes,['Schrijven','Akkoorden','Oefenen','Bronnen','Uitvoer']);
      assert.equal(await evalJs('document.querySelectorAll("#workspace [role=tablist]:not(#part-tabs [role=tablist]):not(#part-tabs)").length'),0);
      assert.equal(await evalJs('Boolean(document.querySelector(".ribbon-tool-actions #ribbon-tools"))'),false);
      assert.ok(await evalJs('document.querySelector(".workspace-tools").getBoundingClientRect().left>document.querySelector("#music-sheet").getBoundingClientRect().left'));
      for(const id of ['chords','practice','sources','output','write'])await station(id);
      await screenshot('schrijven-lege-partij');
      return {panes};
    });
    if(!process.argv.includes('--d5-visual-only')){
      await step('Noot op het blad, vijf korte acties en Ctrl+K voert een opdracht uit',async()=>{
        await click(noteSlot);
        await click(panel('entry-add'));
        await until('Boolean('+get(firstNote)+')','De noot is toegevoegd');
        await click(firstNote);
        await until('document.querySelector("#d5-note-tools:not([hidden])")?.querySelectorAll("button").length===5','Vijf acties verschijnen bij de noot');
        assert.equal(await evalJs('document.querySelector("#tool-panel .d5-panel-heading h2").textContent'),'1 noot');
        await queryPalette('staccato','composition-tool:articulation-staccato');
        await until(get(panel('composition-tool:articulation-staccato'))+'?.getAttribute("aria-pressed")==="true"','Staccato is daadwerkelijk toegepast');
        await click(panel('composition-tool:dynamic-mf'));
        await until(get(panel('composition-tool:dynamic-mf'))+'?.getAttribute("aria-pressed")==="true"','Dynamiek is toegepast');
        const other=await evalJs('document.querySelector("#tool-panel [data-action^=\\"d5-note-position:\\"][aria-pressed=false]")?.dataset.action');
        if(other){
          await click(panel(other));
          await until(get(panel(other))+'?.getAttribute("aria-pressed")==="true"','De gekozen snaar en fret zijn toegepast');
        }
        await screenshot('schrijven-noot');
        return {changedString:Boolean(other)};
      });
      await step('Akkoord plaatsen, grepen afleiden en gekozen greep vastzetten',async()=>{
        await station('chords');
        await click(panel('d5-chord:place:0'));
        await until('document.querySelectorAll(".d5-chord-cell").length>=1','Er is een echt akkoord geplaatst');
        const count=await evalJs('document.querySelectorAll("#d5-workspace-content .d5-chord-grip").length');
        assert.ok(count>=1&&count<=6,count);
        await click('#d5-workspace-content .d5-chord-grip[data-action]');
        await click(panel('d5-chord:compare-grip'));
        await click(panel('d5-chord:apply-grip'));
        await screenshot('akkoorden-grepen');
        return {grips:count};
      });
      if(followup)await step('D4–D5 · Bladhoogte, grepen naast de hals en snaarvolgorde van TAB',async()=>{
        const wide=await checkChordLayout(controls);
        const compact=await compactViewport(async native=>{
          const layout=await checkChordLayout(controls,true);
          if(latestFollowup)layout.staffAndTab=await checkChordScoreInView(controls,'d11-noten-en-tab-smal');
          return {...layout,native};
        });
        return {wide,compact};
      });
      if(liveFollowup)await step('Notenbalk en TAB tegelijk in beeld, greepacties uitgelijnd',()=>checkChordScoreInView(controls));
      await step('Grepen blijven als naslag naast het blad beschikbaar',async()=>{
        await click(action('d5-card-window'));
        const end=Date.now()+12000;
        while(Date.now()<end){
          const tool=BrowserWindow.getAllWindows().find(item=>item!==win&&item.getTitle()==='Akkoorden · Guitarist Companion');
          if(tool&&(!latestFollowup||!report.visible||tool.isVisible())&&!tool.webContents.isLoading()&&await tool.webContents.executeJavaScript('Boolean(document.querySelector("#tool-content .d5-detached-cards svg"))').catch(()=>false)){
            const visible=tool.isVisible();
            tool.close();
            return {nativeWindow:true,visible};
          }
          await delay(80);
        }
        throw Error('Greepdiagrammen ontbreken in het naslagvenster.');
      });
      await step('Oefenpercentage, tempotrap, mixer en echte afspeelklok',async()=>{
        await station('practice');
        await click(panel('tempo-percent:70'));
        await click(panel('d5-practice-ladder'));
        await click(panel('d5-practice-every:1'));
        assert.equal(await evalJs(get(panel('d5-practice-ladder'))+'.getAttribute("aria-checked")'),'true');
        await until(get(panel('tempo-percent:70'))+'?.getAttribute("aria-pressed")==="true"','70% oefentempo is gekozen');
        assert.ok(await evalJs('Boolean(document.querySelector("#tool-panel .mixer-row"))'));
        await click('#transport-play');
        await until('document.querySelector("#transport-position")?.textContent.includes("Maat ")','De afspeelklok bereikt het blad',25000);
        const running=await evalJs('document.querySelector("#transport-position").textContent');
        await screenshot('oefenen-afspelen');
        await click('#transport-stop');
        return {running};
      });
      if(followup)await step('D10 · Oefentempo noemt procenten op de knoppen',()=>checkScaleLabels(controls));
      await step('WAV via Uitvoer schrijft hoorbare PCM-audio',async()=>{
        await station('output');
        const target=path.join(output,'Variant-D-Mix.wav');
        dialog.showSaveDialog=async()=>({canceled:false,filePath:target});
        await click(panel('d5-output-wav'));
        await click('#d5-wave-dialog [type=submit]');
        const bytes=await exported(target,45000);
        assert.equal(bytes.subarray(0,4).toString(),'RIFF');
        assert.equal(bytes.subarray(8,12).toString(),'WAVE');
        assert.equal(bytes.readUInt16LE(22),2);
        assert.ok(bytes.subarray(44).some(value=>value!==0),'De mix bevat hoorbare audio.');
        return {sampleRate:bytes.readUInt32LE(24),frames:(bytes.length-44)/4};
      });
      if(followup)await step('D1–D3 · Actieve partij zichtbaar, tabs compact en vaste acties bruikbaar',()=>checkPartTabs(controls,{testMixer:liveFollowup}));
      await step('Originele PDF naast de herkende partij',async()=>{
        const source=process.env.GC_D5_PDF_PROJECT;
        assert.ok(source,'De Windows-proef heeft een project met een originele PDF nodig.');
        const project=path.join(output,'bronproject.guitarist');
        await fs.copyFile(source,project);
        dialog.showOpenDialog=async()=>({canceled:false,filePaths:[project]});
        const title=get('.workspace-title h1')+'?.textContent';
        const opened=title+'!=='+JSON.stringify(await evalJs(title));
        await click(action('d5-project-menu'));
        await click('dialog[open] [value=open-project]');
        await until('Boolean(document.querySelector("dialog[open] [value=open]")) || ('+opened+'&&Boolean('+title+'))','Project wordt geopend');
        if(await evalJs('Boolean(document.querySelector("dialog[open] [value=open]"))'))await click('dialog[open] [value=open]');
        await until(opened+'&&document.querySelectorAll("#part-tabs [role=tab]").length===4','De vier partijen uit het project zijn geladen');
        await station('sources');
        await until('Boolean(document.querySelector("[data-d5-original-rendered]"))','De originele PDF is gerenderd',24000);
        assert.equal(await evalJs('document.querySelector("#music-sheet").getAttribute("aria-label")'),'Herkende partij');
        assert.ok(await evalJs(`(()=>{const a=document.querySelector('[data-d5-source-original]').getBoundingClientRect(),b=document.querySelector('#music-sheet').getBoundingClientRect();return a.width>0&&b.left>=a.left+a.width-1;})()`),'Origineel en herkende maat staan naast elkaar.');
        await screenshot('bronnen-originele-pdf');
      });
      await step('Bladstijl en Letter-papier rechtstreeks naar PDF',async()=>{
        await station('output');
        await click(panel('d5-output-style:classical'));
        await click(panel('d5-output-paper:letter'));
        await click(panel('d5-output-theory'));
        assert.equal(await evalJs(get(panel('d5-output-paper:letter'))+'.getAttribute("aria-pressed")'),'true');
        await until('Boolean(document.querySelector("[data-d5-output-pages] button"))','De paginavoorbeelden zijn beschikbaar');
        await screenshot('uitvoer-paginavoorbeeld');
        const pdf=path.join(output,'Variant-D-Letter.pdf');
        dialog.showSaveDialog=async()=>({canceled:false,filePath:pdf});
        await click(panel('export-dialog:pdf'));
        await click('dialog[open] button.primary');
        const bytes=await exported(pdf);
        assert.equal(bytes.subarray(0,4).toString(),'%PDF');
        assert.ok(bytes.length>1000);
        const paper=bytes.toString('latin1').match(/\/MediaBox\s+\[\s*0\s+0\s+612\s+792\s*\]/);
        assert.ok(paper,'Het geëxporteerde formaat is Letter.');
        return {bytes:bytes.length,paper:'Letter · 612 × 792 pt'};
      });
      if(followup)await step('D6–D7 · Pagina’s naast het blad en exportlabels op woordgrenzen',()=>checkOutputLayout(controls));
      await step('Compact venster houdt vijf werkplekken, blad en paneel binnen het scherm',()=>compactViewport(async native=>{
        let outputLayout;
        if(followup){
          await station('output');
          await until('Boolean(document.querySelector("[data-d5-output-pages] button"))','Paginavoorbeelden in een smal venster');
          outputLayout=await checkOutputLayout(controls,'d6-uitvoer-smal');
        }
        await station('write');
        const sizes=await evalJs(`(()=>{const a=document.querySelector('.workspace-tools'),b=document.querySelector('#music-sheet');return {window:innerWidth,edge:Math.round(a.getBoundingClientRect().right),sheet:b.clientWidth,body:document.documentElement.scrollWidth};})()`);
        assert.ok(sizes.edge<=sizes.window&&sizes.sheet>120&&sizes.body<=sizes.window,JSON.stringify(sizes));
        await screenshot('smal-venster');
        return {...sizes,outputLayout,native};
      }));
      if(followup){
        await wc.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');
        await step('Echte PDF · opslagkeuze, maatmarkering, akkoord- en partijcontrole',()=>checkScanReview(controls,{liveFollowup,latestFollowup}));
      }
    }
    assert.deepEqual(report.errors,[]);
    report.status='passed';
  }catch(error){
    report.status='failed';
    report.failure=error.stack;
    await screenshot('mislukte-stap').catch(()=>{});
  }finally{
    wc.off('console-message',listen);
    dialog.showOpenDialog=originalOpen;
    dialog.showSaveDialog=originalSave;
    const reportName=latestFollowup?'audit-d8.json':liveFollowup?'audit-d7.json':followup?'audit-d6.json':'audit-d5.json';
    await fs.writeFile(path.join(output,reportName),JSON.stringify(report,null,2)+'\n');
  }
  return report.status==='passed'?0:1;
}

module.exports={runAuditD5};

