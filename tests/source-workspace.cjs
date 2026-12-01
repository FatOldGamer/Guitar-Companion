'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { createHash } = require('node:crypto');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');

const guitarProFixture = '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';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const wait = milliseconds => new Promise(resolve=>setTimeout(resolve,milliseconds));
const query = selector => 'document.querySelector('+JSON.stringify(selector)+')';
const argument = name => process.argv.find(value=>value.startsWith(name+'='))?.slice(name.length+1);
const scoreTitle = 'Samen in de studio';
const performer = 'Guitarist Companion Test Ensemble';
const version = 'Live 2001';
const recording = '67eee2f0-f01c-4b1a-9211-09da22e41c15';
const escapeXml = text => String(text).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));

function musicXml(track) {
  const id='catalog-guitar-'+track;
  const pitches=track===1?[['C',3],['D',3],['E',3],['F',3]]:[['G',3],['A',3],['B',3],['C',4]];
  return '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>'+escapeXml(scoreTitle)+'</work-title></work>'+
    '<part-list><score-part id="'+id+'"><part-name>Gitaar '+track+'</part-name><score-instrument id="'+id+'-instrument"><instrument-name>Guitar</instrument-name></score-instrument>'+
    '<midi-instrument id="'+id+'-instrument"><midi-program>25</midi-program></midi-instrument></score-part></part-list><part id="'+id+'"><measure number="1">'+
    '<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'+
    '<direction><sound tempo="96"/></direction>'+pitches.map(([step,octave])=>'<note><pitch><step>'+step+'</step><octave>'+octave+'</octave></pitch><duration>4</duration><type>quarter</type></note>').join('')+
    '</measure></part></score-partwise>';
}

async function printedPdf(app,filename) {
  const load=app.isPackaged?createRequire(path.join(process.resourcesPath,'pdf-runtime','package.json')):require;
  const {getDocument}=await import(pathToFileURL(load.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href);
  const job=getDocument({data:new Uint8Array(await fs.readFile(filename)),disableFontFace:true,useSystemFonts:false,stopAtErrors:true,verbosity:0});
  try {
    const pdf=await job.promise,pages=[];
    for(let number=1;number<=pdf.numPages;number++) {
      const text=await (await pdf.getPage(number)).getTextContent();
      pages.push(text.items.flatMap(item=>typeof item.str==='string'?[item.str]:[]));
    }
    return {pages,text:pages.flat().join(' ')};
  } finally {await job.destroy();}
}

async function runSourceWorkspace({win,app,dialog}) {
  win.setTitle('Guitarist Companion · Bronnen- en importtest');
  const liveCatalog=process.argv.includes('--source-live-catalog');
  const input=argument('--source-root');
  if(!liveCatalog)assert.ok(input&&path.isAbsolute(input)&&!input.startsWith('\\\\'),'Kies een absolute lokale A4-bronmap.');
  const configured=argument('--smoke-out');
  const output=configured?path.resolve(configured):await fs.mkdtemp(path.join(os.tmpdir(),'guitarist-source-workspace-'));
  await fs.mkdir(output,{recursive:true});
  const copies=path.join(output,'inputs');
  await fs.mkdir(copies,{recursive:true});
  const report={status:'running',version:app.getVersion(),packaged:app.isPackaged,executable:process.execPath,liveCatalog,
    started:new Date().toISOString(),cases:[],errors:[],requests:[],originals:[],exports:[],clicks:[]};
  const record=()=>fs.writeFile(path.join(output,'source-workspace-report.json'),JSON.stringify(report,null,2));
  const evaluate=code=>win.webContents.executeJavaScript(code,true);
  const opening=[],saving=[];
  const originalOpen=dialog.showOpenDialog,originalSave=dialog.showSaveDialog,originalFetch=globalThis.fetch;
  dialog.showOpenDialog=async()=>{
    assert.ok(opening.length,'Alleen een opgegeven bron of bewaard testproject wordt geopend.');
    return {canceled:false,filePaths:[opening.shift()]};
  };
  dialog.showSaveDialog=async(_window,config)=>{
    const filename=saving.shift();
    assert.ok(filename&&path.dirname(filename)===output,'Alle uitvoer gaat naar de eigen testmap.');
    assert.equal(path.extname(filename).slice(1),config.filters[0].extensions[0]);
    return {canceled:false,filePath:filename};
  };
  let catalogEnabled=false, catalogUnavailable=false;
  globalThis.fetch=async (address,options)=>{
    const url=new URL(address);report.requests.push(url.href);
    if(liveCatalog)return originalFetch(address,options);
    assert.equal(url.origin,'https://archive.org','Alleen de testcatalogus wordt geraadpleegd.');
    if(!catalogEnabled)throw Error('Tijdens lokale import is geen catalogus nodig.');
    if(catalogUnavailable)throw Error('Testcatalogus tijdelijk onbereikbaar.');
    if(url.pathname==='/advancedsearch.php')return Response.json({response:{numFound:2,docs:[{identifier:'companion-source-one'},{identifier:'companion-source-two'}]}});
    const segments=url.pathname.split('/').filter(Boolean);
    const track=segments[1]==='companion-source-one'?1:segments[1]==='companion-source-two'?2:null;
    assert.ok(track,'Bekend testcatalogusitem');
    if(segments[0]==='metadata')return Response.json({metadata:{title:scoreTitle,artist:performer,version,'musicbrainz-recording-id':recording},
      files:[{name:'gitaar-'+track+'.musicxml',source:'original',size:String(Buffer.byteLength(musicXml(track)))}]});
    assert.equal(segments[0],'download');assert.equal(decodeURIComponent(segments[2]),'gitaar-'+track+'.musicxml');
    return new Response(musicXml(track),{headers:{'content-type':'application/xml'}});
  };
  const onConsole=event=>{if(event.level==='error'||event.level===3)report.errors.push(event.message);};
  win.webContents.on('console-message',onConsole);
  async function until(expression,label,timeout=25000) {
    const end=Date.now()+timeout;
    do {
      const result=await evaluate(expression);if(result)return result;
      const error=await evaluate(query('#notice.error.show')+'?.textContent');if(error)throw Error(label+': '+error);
      await wait(100);
    } while(Date.now()<end);
    throw Error(label+': tijd verstreken.');
  }
  async function click(selector) {
    const point=await evaluate('(()=>{const node='+query(selector)+';if(!node||node.disabled)return null;node.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});'+
      'const r=node.getBoundingClientRect(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);return node.contains(document.elementFromPoint(x,y))?{x,y}:null;})()');
    assert.ok(point,'Bereikbare knop of invoer '+selector);
    for(const type of ['mouseMoved','mousePressed','mouseReleased'])await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{
      type,...point,...(type==='mouseMoved'?{}:{button:'left',buttons:type==='mousePressed'?1:0,clickCount:1}),
    });
    report.clicks.push(selector);
  }
  const action=async name=>{
    await click('[data-action='+JSON.stringify(name)+']');
    if(name==='view:music'&&!await evaluate('Boolean('+query('#search-title')+')')&&await evaluate('Boolean('+query('[data-action="home:search"]')+')'))await click('[data-action="home:search"]');
  };
  async function key(key,modifiers=0) {
    const virtual={Tab:9,Enter:13,Escape:27,Backspace:8}[key]??key.toUpperCase().charCodeAt(0);
    for(const type of ['rawKeyDown','keyUp'])await win.webContents.debugger.sendCommand('Input.dispatchKeyEvent',{type,key,code:key.length===1?'Key'+key.toUpperCase():key,windowsVirtualKeyCode:virtual,modifiers});
  }
  async function fill(selector,value) {
    await until('Boolean('+query(selector)+')','Invoer aanwezig '+selector);
    await click(selector);await key('a',2);
    if(value==='')await key('Backspace');
    else await win.webContents.debugger.sendCommand('Input.insertText',{text:String(value)});
    await key('Tab');
  }
  async function screenshot(filename) {
    await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
    const picture=await win.webContents.capturePage({stayHidden:true,stayAwake:true});assert.equal(picture.isEmpty(),false);
    await fs.writeFile(path.join(output,filename),picture.toPNG());
  }
  async function step(name,work) {
    const started=Date.now();
    try {await work();report.cases.push({name,status:'passed',ms:Date.now()-started});}
    catch(error){report.cases.push({name,status:'failed',ms:Date.now()-started,error:error.stack??String(error)});throw error;}
    finally{await record();}
  }
  async function home() {await action('view:music');await until('Boolean('+query('#search-title')+')','Muziekstart');}
  async function save(kind,name) {
    const filename=path.join(output,name);saving.push(filename);
    if(kind.startsWith('export-')) {await action('inspector:export');await until('Boolean('+query('[data-action='+JSON.stringify(kind)+']')+')','Exportknop');}
    if(kind==='save-project')await key('S',10);else await action(kind);
    await until(query('#notice')+'?.textContent.includes('+JSON.stringify(name)+')',name+' bewaard',45000);
    assert.equal(saving.length,0);
    const bytes=await fs.readFile(filename);assert.ok(bytes.length>32,name+' heeft inhoud');
    report.exports.push({filename:name,bytes:bytes.length,sha256:digest(bytes)});return filename;
  }
  async function reopen(filename) {
    await home();
    opening.push(filename);await action('open-project');await wait(50);
    if(await evaluate('Boolean('+query('.modal[open] button[value="open"]')+')'))await click('.modal[open] button[value="open"]');
    await until('Boolean('+query('#workspace #sheet .paper')+')','Project heropend');
    await until(query('#notice')+'?.textContent==="Muziekstuk geopend."','Het bewaarde muziekstuk is daadwerkelijk opnieuw geladen');
    await until(query('#project-state')+'?.textContent==="Opgeslagen"','Projectstatus opgeslagen');
  }
  const preview=()=>evaluate('({bars:document.querySelectorAll("#sheet .music-bar").length,chords:[...document.querySelectorAll("#sheet [data-chord-beat]")].map(n=>n.textContent),'+
    'notes:[...document.querySelectorAll("#sheet .engraving.tab svg")].flatMap(svg=>JSON.parse(svg.dataset.rhythmicPositions).flatMap(e=>e.notes.map(([s,f])=>[e.beat,s,f])))})');
  async function exportAndReopen(prefix,verify) {
    const projectFile=await save('save-project',prefix+'.guitarist');
    const project=JSON.parse(await fs.readFile(projectFile,'utf8'));assert.equal(project.kind,'guitarist-companion');await verify(project);
    const before=await preview();assert.equal(before.bars,project.score.measures.length);assert.ok(before.notes.length>0,'TAB heeft klinkende noten');
    const pdfFile=await save('export-pdf',prefix+'.pdf'),printed=await printedPdf(app,pdfFile);
    assert.ok(printed.pages.length>0,'Werkelijk leesbare PDF');
    assert.ok(printed.text.replace(/\s/g,'').includes(project.score.title.replace(/\s/g,'')),'De juiste titel staat in PDF');
    const xmlFile=await save('export-xml',prefix+'.musicxml'),xml=await fs.readFile(xmlFile,'utf8');
    assert.ok(xml.startsWith('<?xml'));assert.match(xml,/<score-partwise/);
    assert.equal((xml.match(/<measure\b/g)||[]).length,project.score.measures.length,'MusicXML bewaart alle geschreven maten');
    assert.ok((xml.match(/<pitch>/g)||[]).length>0);
    const midiFile=await save('export-midi',prefix+'.mid'),midi=await fs.readFile(midiFile);
    assert.equal(midi.subarray(0,4).toString(),'MThd');assert.match(midi.toString('latin1'),/MTrk/);
    await reopen(projectFile);assert.deepEqual(await preview(),before,'Na heropenen blijven maten, akkoorden en TAB gelijk');
    return {project:projectFile,pdf:pdfFile,printedPages:printed.pages.length,measures:before.bars,tabNotes:before.notes.length,xmlNotes:(xml.match(/<pitch>/g)||[]).length};
  }
  async function liveSearchToExport(){
    const rasterOnly=process.argv.includes('--source-live-raster');
    const runtime=async name=>app.isPackaged?require('./feedback-024-runtime.cjs'):import(pathToFileURL(path.resolve(__dirname,'../src',name+'.mjs')).href);
    const {parseMusicXml,parseMidi}=await runtime('sources');
    const {arrangeScore}=await runtime('arrangement');
    const {performedScoreTiming}=await runtime('practice');
    const searches=rasterOnly?[{title:'Greensleeves',composer:'Michel Rondeau'}]:[
      {title:'Red Onion Drag',artist:"Louis Dumaine's Jazzola Eight"}, {title:'Gumbo',artist:'Tony Parenti'},
      {title:'Sizzling the Blues'}, {title:'Du Hast',artist:'Rammstein'}, {title:'Pneuma',artist:'Tool'},
      {title:'Fury of the Storm',artist:'DragonForce'}, {title:'All Meat and No Potatoes',artist:'Jazz Vipers'},
      {title:'Greensleeves',composer:'Michel Rondeau'},
      {title:'Andante Patetico e Dolorosa'},
    ];
    await action('ribbon:files');
    const searchGroup='#ribbon-tools details:not([open]):has([data-action="library-search"]) > summary';
    if(await evaluate('Boolean('+query(searchGroup)+')'))await click(searchGroup);
    await action('library-search');
    report.searches=[];
    for(const fields of searches){
      await step('Live catalogus · '+fields.title,async()=>{
        const started=Date.now(),requestIndex=report.requests.length;
        await fill('#search-title',fields.title);
        if(!await evaluate(query('#search-form .filters')+'.open'))await click('#search-form .filters > summary');
        for(const name of ['artist','composer'])await fill('#search-form [name="'+name+'"]',fields[name]??'');
        await click('#search-form button[type="submit"]');
        await until('(Boolean('+query('.entry-results h2')+') && !'+query('#busy-strip')+')','Uitkomst van '+fields.title,180000);
        const result=await evaluate(`({
          heading:${query('.entry-results h2')}.textContent.trim(),
          titles:Array.from(document.querySelectorAll('.entry-results [data-action^="edition:"] strong'),node=>node.textContent),
          cards:Array.from(document.querySelectorAll('.entry-results [data-action^="edition:"]'),node=>node.textContent.trim()),
          issues:Array.from(document.querySelectorAll('.entry-results details li'),node=>node.textContent)
        })`);
        assert.ok(report.requests.slice(requestIndex).some(request=>request.includes('advancedsearch.php')),'De echte catalogus is bevraagd.');
        if(fields.title==='Gumbo')assert.ok(result.titles.every(title=>!/(?:mumbo|polka)/i.test(title)),'Mumbo Gumbo en The gumbo polka zijn verschillende stukken.');
        report.searches.push({...fields,...result,ms:Date.now()-started});
      });
    }
    if(!rasterOnly){
      await step('Pneuma · het officiële fragment is aantoonbaar een PDF van drie pagina’s',async()=>{
        const pneuma=report.searches.find(row=>row.title==='Pneuma');
        assert.ok(pneuma.cards.some(card=>card.includes('Drums · fragment 5:40–7:40')));
        await fill('#search-title','Pneuma');
        if(!await evaluate(query('#search-form .filters')+'.open'))await click('#search-form .filters > summary');
        await fill('#search-form [name="artist"]','Tool');
        await click('#search-form button[type="submit"]');
        await until(query('.entry-results [data-action^="edition:"]')+'?.textContent.includes("fragment 5:40–7:40")','Officieel fragment gelabeld');
        await click('.entry-results [data-action^="edition:"]');
        await until('Boolean('+query('.part-picker .unread-sources')+')','PDF-fragment kiezen');
        const file=await evaluate('Array.from(document.querySelectorAll(".part-source-card button")).find(node=>node.textContent.includes("Danny_Carey-Pneuma_LTM_Music.pdf"))?.dataset.action');
        assert.ok(file,'Het fragment staat afzonderlijk in de bronlijst.');
        await action(file);
        await until(query('.scan-preview[open] button[value="scan"]')+'?.disabled===false && '+query('.scan-preview canvas')+'?.width>100','Officiële PDF gerenderd');
        assert.equal(Number(await evaluate(query('[data-scan-count]')+'.textContent')),3);
        assert.ok(report.requests.includes('https://ae.vicfirth.com/wp-content/uploads/Danny_Carey-Pneuma_LTM_Music.pdf'));
        await screenshot('pneuma-officieel-fragment.png');
        await click('.scan-preview[open] [data-scan-close]');
        await action('library-close');
        await action('ribbon:files');
        if(await evaluate('Boolean('+query(searchGroup)+')'))await click(searchGroup);
        await action('library-search');
        await until('Boolean('+query('#search-title')+')','Terug naar zoeken');
        await fill('#search-title','Andante Patetico e Dolorosa');
        if(!await evaluate(query('#search-form .filters')+'.open'))await click('#search-form .filters > summary');
        await fill('#search-form [name="artist"]','');
        await click('#search-form button[type="submit"]');
        await until(query('.entry-results [data-action^="edition:"] strong')+'?.textContent==="Andante Patetico e Dolorosa"','Terug bij de orkestpartituur');
      });
    }
    if(rasterOnly){
      await step('Greensleeves · originele PDF herkent opnieuw na de tempo-OCR-fout',async()=>{
        assert.ok(report.searches.at(-1).titles.includes('Greensleeves'));
        await click('.entry-results [data-action^="edition:"]');
        await until('Boolean('+query('.part-picker .unread-sources')+')','Originele PDF-bronnen');
        const file=await evaluate('Array.from(document.querySelectorAll(".part-source-card button")).find(node=>node.textContent.includes("Sco.pdf"))?.dataset.action');
        assert.ok(file,'De complete PDF-partituur is beschikbaar.');
        await action(file);
        await until(query('.scan-preview[open] button[value="scan"]')+'?.disabled===false && '+query('.scan-preview canvas')+'?.width>100','Originele PDF gerenderd',120000);
        assert.equal(Number(await evaluate(query('[data-scan-count]')+'.textContent')),3);
        await screenshot('greensleeves-originele-pdf.png');
        await click('.scan-preview[open] button[value="scan"]');
        await until('document.querySelectorAll(".part-picker .part-card:not(:disabled)").length>1','Herkende instrumentpartijen',360000);
        report.recognizedParts=await evaluate('Array.from(document.querySelectorAll(".part-picker .part-card:not(:disabled) strong"),node=>node.textContent)');
        await screenshot('greensleeves-partijkeuze.png');
        await click('.part-picker .part-card:not(:disabled)');
        await until('Boolean('+query('#sheet .paper')+') && !'+query('#workspace-library[open]'),'Herkende partij geopend');
      });
      await step('Greensleeves · het herkenningsconcept bewaart alle bronpagina’s en exporteert',async()=>{
        const project=JSON.parse(await fs.readFile(await save('save-project','greensleeves-concept.guitarist'),'utf8'));
        assert.equal(project.score.origin.title,'Greensleeves');
        assert.equal(project.score.origin.provider,'Internet Archive');
        assert.match(project.score.origin.filename,/Sco\.pdf$/);
        const recognition=project.score.recognition;
        assert.ok(recognition.partial&&recognition.reviewRequired);
        assert.deepEqual(recognition.rasterizedPages,[1]);
        assert.deepEqual(recognition.sourcePages,[1,2,3]);
        assert.equal(project.score.measures.length,41);
        report.recognition={...recognition,parts:project.score.parts.map(part=>({name:part.name,notes:part.notes.length}))};
        const pdf=await printedPdf(app,await save('export-pdf','greensleeves-concept.pdf'));
        assert.ok(pdf.pages.length&&pdf.text.includes('Greensleeves'));
        const xml=await parseMusicXml(await fs.readFile(await save('export-xml','greensleeves-concept.musicxml'),'utf8'));
        assert.equal(xml.parts.length,1);
        const midi=await parseMidi(new Uint8Array(await fs.readFile(await save('export-midi','greensleeves-concept.mid'))));
        assert.ok(midi.parts.flatMap(part=>part.notes).length);
      });
      return;
    }
    await step('Andante Patetico e Dolorosa · echte catalogus, MusicXML en trombone kiezen',async()=>{
      assert.ok(report.searches.at(-1).titles.includes('Andante Patetico e Dolorosa'));
      await screenshot('borch-live-resultaat.png');
      await click('.entry-results [data-action^="edition:"]');
      await until('document.querySelectorAll(".part-picker .part-card:not(:disabled)").length>10','Bewerkbare partijen uit de echte MusicXML en MIDI',120000);
      report.recognizedParts=await evaluate('Array.from(document.querySelectorAll(".part-picker .part-card:not(:disabled)"),node=>({name:node.querySelector("strong").textContent,source:node.querySelector("small")?.textContent}))');
      await screenshot('borch-partijkeuze.png');
      const partAction=await evaluate('Array.from(document.querySelectorAll(".part-picker .part-card")).find(node=>node.querySelector("strong")?.textContent.includes("Trombone")&&node.querySelector("small")?.textContent.includes("MusicXML"))?.dataset.action');
      assert.ok(partAction,'Het MusicXML bevat de gevraagde trombone.');
      await action(partAction);
      await until('Boolean('+query('#sheet .paper')+') && !'+query('#workspace-library[open]'),'Gekozen partij geopend');
    });
    await step('Trombone en altviool hebben ieder hun eigen PDF, MusicXML en MIDI',async()=>{
      const project=JSON.parse(await fs.readFile(await save('save-project','borch-online.guitarist'),'utf8'));
      assert.equal(project.score.origin.title,'Andante Patetico e Dolorosa');
      assert.equal(project.score.origin.provider,'Internet Archive');
      assert.ok(project.score.origin.filename.endsWith('.musicxml'));
      assert.ok(project.score.parts.length>=11);
      const pitches=notes=>notes.map(n=>[Math.round(n.beat*960),Math.round(n.duration*960),n.midi]).sort((a,b)=>a[0]-b[0]||a[2]-b[2]||a[1]-b[1]);
      report.parts=[];
      const checkedParts=project.score.parts.filter(part=>/^(Trombone|Viola)$/.test(part.name));
      assert.equal(checkedParts.length,2);
      for(const part of checkedParts){
        const actionName='part-switch:'+encodeURIComponent(part.id),tab='[data-action='+JSON.stringify(actionName)+']';
        if(await evaluate(query(tab)+'?.getAttribute("aria-selected")')!=='true')await click(tab);
        await until(query(tab)+'?.getAttribute("aria-selected")==="true"','Gekozen partij '+part.name);
        const model=arrangeScore(project.score,part.id,project.partStates?.[part.id]?.settings??(part.id===project.partId?project.settings:{}));
        const prefix='borch-'+part.name.toLowerCase(),pdf=await printedPdf(app,await save('export-pdf',prefix+'.pdf'));
        assert.ok(pdf.pages.length>0&&pdf.text.trim(),'PDF bevat zichtbare score-inhoud.');
        const xml=await parseMusicXml(await fs.readFile(await save('export-xml',prefix+'.musicxml'),'utf8'));
        assert.equal(xml.parts.length,1);
        assert.deepEqual(pitches(xml.parts[0].notes),pitches(model.part.notes),'MusicXML bevat de noten van precies deze partij.');
        const midiBytes=await fs.readFile(await save('export-midi',prefix+'.mid'));
        assert.equal(midiBytes.readUInt16BE(10),2,'Eén MIDI-track voor tempo en één track voor de gekozen partij.');
        const midi=await parseMidi(new Uint8Array(midiBytes)),midiNotes=midi.parts.flatMap(channel=>channel.notes);
        assert.deepEqual(pitches(midiNotes),pitches(performedScoreTiming(model.score,part.id).notes),'MIDI bevat de uitvoeringsnoten van precies deze partij.');
        const program=part.name==='Trombone'?57:41;
        assert.ok(midi.parts.every(channel=>channel.program===program),'De gekozen partij klinkt met het eigen GM-instrument.');
        if(part.name==='Viola'){assert.equal(xml.parts[0].clef,'C');assert.equal(xml.parts[0].clefLine,3);}
        report.parts.push({id:part.id,name:part.name,measures:model.score.measures.length,notes:model.part.notes.length,pdfPages:pdf.pages.length,midiNotes:midiNotes.length,midiProgram:program});
      }
    });
  }
  try {
    win.setContentSize(1366,768);win.webContents.setBackgroundThrottling(false);win.webContents.debugger.attach('1.3');
    await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    if(liveCatalog){
      await until('Boolean('+query('#sheet .paper')+')','Werkruimte');
      assert.equal((await evaluate('guitarist.info()')).omr,true,'Lokale herkenning is beschikbaar.');
      await liveSearchToExport();
      assert.deepEqual(report.errors,[]);
      report.status='passed';
      return 0;
    }
    await until('Boolean('+query('#search-title')+')||Boolean('+query('[data-action="home:search"]')+')','Nieuw startscherm');
    if(!await evaluate('Boolean('+query('#search-title')+')'))await action('home:search');
    assert.equal((await evaluate('guitarist.info()')).omr,true,'Lokale herkenning is meegeleverd');
    const originals=[
      {id:'baby',name:'Baby brown C met modulaties.pdf',hash:'8c2a527cb51ebc1a031c3bb738beddf71eaeecc496eb02996b10acd7e595472a',title:'Baby Brown',bars:81,notes:348,chords:110,pages:'1-2'},
      {id:'big',name:'Big butter and egg man C.pdf',hash:'4660d2d8ef81871edf4e37c25cc84777cac7ad790a3e6433ca6c09e10b41e089',title:'Big butter and egg man',bars:36,notes:133,chords:28,pages:''},
    ];
    for(const source of originals) {
      const filename=path.join(input,source.name),before=digest(await fs.readFile(filename));assert.equal(before,source.hash,'Exacte oorspronkelijke bron '+source.name);
      report.originals.push({filename,sha256Before:before});const copy=path.join(copies,source.name);await fs.copyFile(filename,copy);
      await step(source.title+' vanuit de originele PDF via bewuste herkenning rechtstreeks naar de partij',async()=>{
        await home();opening.push(copy);await action('open');
        await until('Boolean('+query('.modal[open] button[value="scan"]')+')','Herkenningskeuze');
        assert.equal(await evaluate('Boolean('+query('#workspace')+')'),false,'Herkenning begint pas na de eigen keuze');
        await until(query('.modal[open] button[value="scan"]')+'?.disabled===false&&'+query('.scan-preview canvas')+'?.width>100','Oorspronkelijke PDF met metadata en getekende pagina vóór herkenning');
        assert.ok(Number(await evaluate(query('[data-scan-count]')+'.textContent'))>=1,'Het echte aantal PDF-pagina’s is bekend');
        if(!await evaluate(query('[data-scan-next]')+'.disabled')){
          await click('[data-scan-next]');await until(query('[data-scan-page]')+'?.value==="2"&&'+query('.modal[open] button[value="scan"]')+'?.disabled===false','Tweede oorspronkelijke PDF-pagina');
          await click('[data-scan-previous]');await until(query('[data-scan-page]')+'?.value==="1"&&'+query('.modal[open] button[value="scan"]')+'?.disabled===false','Eerste bronpagina terug');
        }
        if(source.pages)await fill('.modal[open] [name="pages"]',source.pages);
        await click('.modal[open] button[value="scan"]');
        if(source.id==='baby'){
          await until('Boolean('+query('#busy-strip')+')||Boolean('+query('#workspace #sheet .paper')+')','Herkenning gestart');
          if(await evaluate('Boolean('+query('#busy-strip')+')')){
            await screenshot('baby-herkenningstatus.png');win.webContents.setZoomFactor(2);
            try{await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');await screenshot('baby-herkenningstatus-200procent.png');}
            finally{win.webContents.setZoomFactor(1);}
          }
        }
        await until('Boolean('+query('#workspace #sheet .paper')+')',source.title+' herkend en direct geopend',360000);
        assert.equal(await evaluate('Boolean('+query('.part-picker')+')'),false,'De enige bruikbare partij opent direct');
        assert.equal(await evaluate(query('.workspace-title h1')+'.textContent'),source.title);
        assert.equal(await evaluate('document.querySelectorAll("#sheet .music-bar").length'),source.bars);
        if(source.id==='baby')assert.deepEqual(await evaluate('[...document.querySelector(\'[data-measure-label="67"]\').querySelectorAll(".engraving.tab svg")].flatMap(svg=>JSON.parse(svg.dataset.rhythmicPositions).flatMap(row=>row.notes))'),[[1,5],[2,7],[1,5],[3,7]],'Maat67 behoudt de gecorrigeerde TAB');
        await screenshot(source.id+'-import-werkruimte.png');
      });
      await step(source.title+' naar PDF, MusicXML, MIDI en bewaard project met heropenen',async()=>{
        Object.assign(report.originals.at(-1),await exportAndReopen(source.id+'-bron',project=>{
          const selected=project.score.parts.find(part=>part.id===project.partId);assert.ok(selected);
          assert.equal(project.score.title,source.title);assert.equal(project.score.measures.length,source.bars);
          assert.equal(selected.notes.length,source.notes);assert.equal(selected.chords.length,source.chords);
          assert.equal(project.score.recognition.sourceVerified,true);
          assert.equal(project.score.recognition.sourceSha256??project.score.origin.sourceSha256,source.hash);
        }));
      });
    }
    await step('Guitar Pro met twee tracks naar Gitaar2 met zijn eigen noten',async()=>{
      const filename=path.join(copies,'Gitaarselectie.gp'),bytes=Buffer.from(guitarProFixture,'base64');
      assert.ok(bytes.byteLength<20*1024*1024);await fs.writeFile(filename,bytes);report.guitarPro={bytes:bytes.length,sha256:digest(bytes)};
      await home();opening.push(filename);await action('open');
      await until('Boolean('+query('.part-picker .part-card')+')','GuitarPro-partijen');
      assert.deepEqual(await evaluate('[...document.querySelectorAll(".part-card strong")].map(n=>n.textContent)'),['Gitaar 1','Gitaar 2']);
      await click('.part-card[data-action="part:1"]');await until('Boolean('+query('#workspace #sheet .paper')+')','Tweede gitaartrack geopend');
      assert.equal(await evaluate(query('[data-action="ribbon:compose"]')+'?.getAttribute("aria-selected")'),'true','Een partij met noten opent Componeren.');
      assert.equal(await evaluate(query('#tool-panel .inspector-heading h2')+'?.textContent'),'Componeren','Het eigenschappenpaneel hoort bij de actieve Componeren-tab.');
      await screenshot('guitar-pro-gitaar2.png');
    });
    await step('Guitar Pro Gitaar2 exporteren en project opnieuw openen',async()=>{
      report.guitarPro.output=await exportAndReopen('guitar-pro-gitaar2',project=>{
        assert.equal(project.partId,'gp-track-2-staff-1');assert.equal(project.score.parts.length,2);
        const part=project.score.parts.find(part=>part.id===project.partId);
        assert.deepEqual(part.notes.map(n=>[n.beat,n.midi,n.string,n.fret]),[[0,64,1,0],[1,65,1,1],[2,67,1,3],[3,59,2,0],[4,60,2,1]]);
      });
    });
    await step('Eén gevonden nummer combineert twee catalogusbronnen en toont beide gitaarpartijen',async()=>{
      await home();catalogEnabled=true;await fill('#search-title',scoreTitle);
      await click('#search-form .filters > summary');await fill('#search-form [name="artist"]',performer);await fill('#search-form [name="version"]',version);
      await click('#search-form button[type="submit"]');await until('Boolean('+query('.entry-results .edition-card')+')','Gegroepeerde muziek gevonden');
      assert.equal(await evaluate('document.querySelectorAll(".entry-results .edition-card").length'),1,'De gebruiker ziet één nummer');
      assert.equal(await evaluate('document.querySelectorAll(".entry-results .edition-open").length'),1);await screenshot('catalogus-zoekresultaat.png');await click('.edition-open');
      await until('document.querySelectorAll(".part-picker .part-card").length===2','Partijen uit beide bronnen');
      assert.deepEqual(await evaluate('[...document.querySelectorAll(".part-card strong")].map(n=>n.textContent)'),['Gitaar 1','Gitaar 2']);
      await screenshot('catalogus-twee-bronnen-twee-partijen.png');await click('.part-card[data-action="part:1"]');
      await until('Boolean('+query('#workspace #sheet .paper')+')','Catalogus Gitaar2 geopend');
    });
    await step('Gitaar2 uit de tweede bron blijft correct in alle exports en bij heropenen',async()=>{
      report.catalog=await exportAndReopen('catalogus-gitaar2',project=>{
        assert.equal(project.partId,'catalog-guitar-2');assert.equal(project.score.parts.length,1);assert.equal(project.score.parts[0].name,'Gitaar 2');
        assert.deepEqual(project.score.parts[0].notes.map(n=>n.midi),[55,57,59,60]);
        assert.equal(project.score.origin.filename,'gitaar-2.musicxml');assert.match(project.score.origin.fileUrl,/companion-source-two/);assert.equal(project.score.origin.match,'exact');
      });
      assert.ok(report.requests.some(url=>url.includes('/download/companion-source-one/')));
      assert.ok(report.requests.some(url=>url.includes('/download/companion-source-two/')));
    });
    await step('Een onbereikbare catalogus meldt een onvoltooide zoekactie en bewaart de actieve muziek',async()=>{
      const current=await preview();
      await home();catalogUnavailable=true;
      await fill('#search-title','Onbereikbare catalogusproef');
      await click('#search-form button[type="submit"]');
      await until(query('.entry-results h2')+'?.textContent==="Zoeken kon niet worden voltooid"','Eerlijke feedback over de onvoltooide zoekactie');
      const heading=await evaluate(query('.entry-results h2')+'.textContent');
      const status=await evaluate(query('.entry-results .source-status')+'?.textContent');
      assert.match(status,/Niet alle bronnen konden worden gecontroleerd/,'De netwerkonzekerheid staat zichtbaar bij de uitkomst');
      assert.doesNotMatch(heading,/Geen resultaat/,'Een onbereikbare catalogus geldt niet als bewijs dat het stuk ontbreekt');
      assert.equal(await evaluate('document.querySelectorAll(".entry-results .edition-card").length'),0);
      assert.ok(await evaluate(query('.entry-results [data-action="open"]')+'?.getBoundingClientRect().width>0'),'Eigen muziek openen blijft direct beschikbaar');
      await screenshot('catalogus-onbereikbaar-eerlijke-feedback.png');
      await action('resume-current');
      await until('Boolean('+query('#workspace #sheet .paper')+')','Terug naar de bestaande muziek');
      assert.equal(await evaluate(query('.workspace-title h1')+'.textContent'),scoreTitle);
      assert.deepEqual(await preview(),current,'De eerder gekozen partij, alle akkoorden en TAB blijven behouden');
      report.offlineCatalog={heading,status,notFoundClaimed:false,activeProjectRetained:true};
    });
    assert.deepEqual(report.errors,[],'Geen JavaScriptfouten in de echte importwerkruimte');report.status='passed';
  } catch(error) {
    report.status='failed';report.failure=error.stack??String(error);await screenshot('failure.png').catch(()=>{});
    report.lastMarkup=await evaluate('document.querySelector("#app")?.innerText.slice(0,14000)').catch(()=>null);console.error(error);
  } finally {
    for(const original of report.originals) {
      original.sha256After=digest(await fs.readFile(original.filename));
      if(original.sha256After!==original.sha256Before){report.status='failed';report.failure='Een oorspronkelijke PDF is gewijzigd.';}
    }
    report.finished=new Date().toISOString();if(win.webContents.debugger.isAttached())win.webContents.debugger.detach();
    win.webContents.removeListener('console-message',onConsole);dialog.showOpenDialog=originalOpen;dialog.showSaveDialog=originalSave;globalThis.fetch=originalFetch;
    await record();console.log(report.status+' '+output);
  }
  return report.status==='passed'?0:1;
}

module.exports={runSourceWorkspace};

