'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createRequire } = require('node:module');
const { performance } = require('node:perf_hooks');
const { setTimeout: delay } = require('node:timers/promises');
const { pathToFileURL } = require('node:url');
const { controls } = require('./audit-d9.cjs');

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const argument = name => process.argv.find(item => item.startsWith(name + '='))?.slice(name.length + 1);

function nativeRequest(name, encoded, { pages, cancelAfter, notationOnly, scanPreparation }) {
  return `
    (async () => {
      const progress = [], started = performance.now();
      const remove = guitarist.onRecognitionProgress(event => progress.push({ ...event, measuredAt: performance.now() - started }));
      const bytes = Uint8Array.from(atob(${JSON.stringify(encoded)}), char => char.charCodeAt(0));
      const timer = ${JSON.stringify(cancelAfter ?? null)} === null ? null : setTimeout(() => guitarist.cancelRecognition(), ${JSON.stringify(cancelAfter ?? null)});
      try {
        const result = await guitarist.recognize({ name: ${JSON.stringify(name)}, bytes, pages: ${JSON.stringify(pages)}, notationOnly: ${notationOnly === true}, scanPreparation: ${JSON.stringify(scanPreparation)} });
        return { result, progress, durationMs: performance.now() - started };
      } catch (error) {
        return { error: error.message, progress, durationMs: performance.now() - started };
      } finally {
        clearTimeout(timer);
        remove();
      }
    })()
  `;
}

async function trialScanPreparation(c) {
  const mode = '[name=scanPreparationMode]';
  const preview = '[data-scan-preparation-preview]';
  await c.click('[data-scan-preparation] > summary');
  await c.read(`(() => {
    const option = ${c.get(mode)};
    option.value = 'paper';
    option.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await waitFor(c.read, `Boolean(${c.get(preview)}?.checkVisibility() && !${c.get(preview)}.disabled)`, 'Voorbeeld van voorbewerking beschikbaar', 30);
  if (await c.read(`${c.get(preview)}.getAttribute('aria-pressed')`) !== 'true') await c.click(preview);
  await c.screenshot('voorbewerking-papier');
  await c.click(preview);
  assert.equal(await c.read(`${c.get(preview)}.getAttribute('aria-pressed')`), 'false');
  await c.screenshot('voorbewerking-origineel');
}

async function waitFor(read,expression,label,seconds){
  const end=Date.now()+seconds*1000;
  while(Date.now()<end){
    const result=await read(expression);
    if(result)return result;
    await delay(120);
  }
  throw Error(label+' · '+await read('document.querySelector("#notice")?.textContent||""'));
}

async function printedChordSymbols(app,bytes){
  const load=app.isPackaged?createRequire(path.join(process.resourcesPath,'pdf-runtime','package.json')):require;
  const {getDocument}=await import(pathToFileURL(load.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href);
  const task=getDocument({data:new Uint8Array(bytes),disableFontFace:true,useSystemFonts:false,stopAtErrors:true,verbosity:0});
  try{
    const pdf=await task.promise,printed=[];
    for(let page=1;page<=pdf.numPages;page++){
      const {items}=await (await pdf.getPage(page)).getTextContent();
      printed.push(...items.map(item=>item.str?.trim()).filter(symbol=>symbol==='G'||symbol==='D7'));
    }
    return printed;
  }finally{await task.destroy();}
}

async function runTabPreview({app,win,dialog,output,input}){
  const report={version:app.getVersion(),packaged:app.isPackaged,status:'running'};
  const c=controls(win,output);
  const originalOpen=dialog.showOpenDialog,originalSave=dialog.showSaveDialog;
  try{
    assert.ok(path.isAbsolute(input));
    const sourceSha256=sha(await fs.readFile(input));
    const projectPath=path.join(output,'Amazing Grace.guitarist'),pdfPath=path.join(output,'Amazing Grace.pdf');
    win.setContentSize(1424,921);
    if(process.argv.includes('--visible-tool-windows'))win.show();
    report.visible=win.isVisible();
    dialog.showOpenDialog=async()=>({canceled:false,filePaths:[input]});
    dialog.showSaveDialog=async(_window,options)=>({canceled:false,filePath:options.filters[0].extensions.includes('pdf')?pdfPath:projectPath});
    await c.read('window.d35Events=[];window.d35Unsubscribe=guitarist.onRecognitionProgress(row=>window.d35Events.push(row));true');
    await c.click(c.actions('d5-project-menu'));
    await c.click('dialog[open] [value=open-project]');
    const tab='.scan-preview [name=notationOnly]';
    await waitFor(c.read,`Boolean(${c.get(tab)}?.checkVisibility()&&!${c.get(tab)}.disabled)`,'TAB-optie in origineel PDF-voorbeeld',60);
    const defaultTab=process.argv.includes('--d35-pdf-default-tab');
    if(defaultTab)await waitFor(c.read,`${c.get(tab)}?.checked===true`,'TAB staat automatisch aan bij de bevestigde combinatie',60);
    else {
      assert.equal(await c.read(`${c.get(tab)}.checked`),false);
      await c.click(tab);
    }
    report.automaticTab=defaultTab;
    assert.equal(await c.read(`${c.get(tab)}.checked`),true);
    assert.ok(await c.read(`${c.get('#scan-tab-help')}.checkVisibility()`));
    const verifyFaintLayout=process.argv.includes('--d35-pdf-faint-layout');
    if(verifyFaintLayout){
      await waitFor(c.read,`${c.get('[data-scan-layout]')}?.textContent.includes('Waarschijnlijk bladmuziek')`,'Voorcontrole vindt de lichte notenbalken',60);
      report.preflight=await c.read(`${c.get('[data-scan-layout]')}.textContent`);
      report.previewContrast=await testContrast(c,'.scan-preview .scan-details','voorcontrole');
      report.previewHeadingContrast=await testContrast(c,'.scan-preview-header h2','PDF-kop',false);
      report.previewFooterContrast=await testContrast(c,'.scan-preview-footer>p','PDF-voettekst',false);
    }
    await c.screenshot('origineel-en-tab-keuze');
    const verifyPreparation = process.argv.includes('--d35-pdf-scan-preparation');
    if (verifyPreparation) await trialScanPreparation(c);
    await c.click('.scan-preview [value=scan]');
    if(verifyFaintLayout){
      await waitFor(c.read,`${c.get('#busy-strip')}?.textContent.includes('Gekozen bereik · Alle pagina’s')`,'Het gekozen PDF-bereik is zichtbaar tijdens herkenning',30);
      report.progressContrast=await testContrast(c,'.task-progress-window','voortgang');
      report.cancelContrast=await testContrast(c,'.task-progress-window [data-action="cancel"]','Annuleren',false);
    }
    const done=await waitFor(c.read,'window.d35Events.find(row=>["completed","failed"].includes(row.state))','Herkenning van Amazing Grace afgerond',180);
    assert.equal(done.state,'completed');
    const notes='#sheet [data-entry-note-id]';
    await waitFor(c.read,`(!${c.get('#busy-strip')} && (${c.get('.part-card:not(:disabled)')} || ${c.get(notes)}))&&true`,'Herkende partituur zichtbaar',30);
    const part='.part-card:not(:disabled)';
    if(await c.read(`Boolean(${c.get(part)})`))await c.click(part);
    await c.until(`Boolean(${c.get(notes)})`,'Leesbare noten op het blad');
    if(defaultTab){
      assert.equal(await c.read(`${c.get('#workspace')}?.dataset.station`),'sources');
      report.opensSourceReview=true;
    }
    assert.equal(await c.read('document.querySelectorAll("#sheet .music-bar").length'),13);
    await c.screenshot('herkende-partij');
    await c.click(c.actions('save-project'));
    await waitFor(c.read,`${c.get('#project-state')}?.textContent.trim()==='Opgeslagen'`,'Herkende partij is opgeslagen',30);
    const saved=JSON.parse(await fs.readFile(projectPath,'utf8'));
    assert.equal(saved.score.parts.length,1);
    assert.equal(saved.score.measures.length,13);
    assert.equal(saved.score.origin.sourceSha256,sourceSha256);
    assert.ok(saved.score.warnings.some(warning=>/TAB.*apart gehouden/iu.test(warning)));
    if (verifyPreparation) {
      assert.ok(saved.score.warnings.some(warning => /bronpagina’s 1.*papierachtergrond/u.test(warning)));
      assert.ok(await c.read('window.d35Events.some(row => row.phase === "prepare" && row.detail.includes("voorbewerkt"))'));
      report.scanPreparation = { mode: 'paper', pages: [1], originalVerified: true };
    }
    if(defaultTab){
      const measures=saved.score.parts[0].measures??saved.score.measures;
      assert.deepEqual(measures.filter(bar=>bar.reviewReason?.includes('ontbreekt een akkoord')).map(bar=>bar.label),['9','13']);
      assert.deepEqual(saved.score.parts[0].chords.filter(chord=>chord.printedSourceChange).map(({symbol,beat})=>({symbol,beat})),[{symbol:'G',beat:27}]);
      const sourceReturn='#sheet [data-measure-index="9"] [data-chord-symbol="G"]';
      assert.ok(await c.read(`Boolean(${c.get(sourceReturn)}?.checkVisibility())`),'De opgeslagen G in maat 10 staat in de standaardweergave.');
      report.missingPrintedChords=['9','13'];
      report.printedChordReturn='10';
      assert.equal(saved.score.tempo,84);
      report.tempo=saved.score.tempo;
      report.title=saved.score.title;
    }
    await c.click(c.actions('station:sources'));
    await waitFor(c.read,`Boolean(${c.get('[data-d5-original-rendered]')})`,'Bronvenster toont de bewaarde originele PDF',30);
    await c.screenshot('origineel-naast-herkende-partij');
    await c.click(c.actions('station:output'));
    await c.click('#tool-panel [data-action="export-dialog:pdf"]');
    await c.click('#output-dialog[open] [data-output-save]:not(:disabled)');
    const deadline=Date.now()+30_000;
    let pdf;
    while(!pdf&&Date.now()<deadline){
      pdf=await fs.readFile(pdfPath).catch(()=>null);
      if(!pdf)await delay(100);
    }
    assert.equal(pdf?.subarray(0,5).toString(),'%PDF-');
    if(defaultTab){
      report.printedSymbols=await printedChordSymbols(app,pdf);
      assert.deepEqual(report.printedSymbols,['G','D7','G','D7','G','G','D7']);
    }
    assert.equal(sha(await fs.readFile(input)),sourceSha256);
    Object.assign(report,{sourceSha256,parts:saved.score.parts.length,measures:saved.score.measures.length,
      sourcePages:saved.score.recognition.sourcePages,recognitionMs:done.elapsedMs,pdfBytes:pdf.length,pdfSha256:sha(pdf),status:'passed'});
  }catch(error){
    Object.assign(report,{status:'failed',error:error.stack||String(error)});
    await c.screenshot('fout').catch(()=>{});
  }finally{
    dialog.showOpenDialog=originalOpen;dialog.showSaveDialog=originalSave;
    await c.read('window.d35Unsubscribe?.();true').catch(()=>{});
    await fs.writeFile(path.join(output,'audit-tab-preview.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify(report));
  }
  return report.status==='passed'?0:1;
}

const reviewIssue = '#tool-panel .d5-source-issues [data-action^="d5-source:measure:"]';
const reviewButton = (c, command, index) => '#tool-panel ' + c.actions(`d5-source:${command}:${index}`);
const reviewBar = index => `#sheet .music-bar[data-measure-index="${index}"]`;
const warningVisibility = (c,index) => `getComputedStyle(${c.get(`${reviewBar(index)} .source-review-warning`)}).visibility`;

function readDebussyReview(c) {
  return c.read(`(() => {
    const progress = document.querySelector('.d5-source-progress progress');
    const issues = [...document.querySelectorAll(${JSON.stringify(reviewIssue)})].map(node => ({
      index: Number(node.dataset.action.split(':').at(-1)),
      label: node.querySelector('strong').textContent.trim(),
      selected: node.getAttribute('aria-current') === 'true',
      later: node.querySelector('small b')?.textContent === 'Voor later',
    }));
    const counts = document.querySelector('#tool-panel .d5-source-panel .ui-panel-head span')?.textContent.trim();
    return { issues, checked: progress?.value, measureCount: progress?.max, counts };
  })()`);
}

async function clickDebussyReview(c, selector) {
  const point = await c.read(`(() => {
    const button = ${c.get(selector)};
    if (!button?.checkVisibility() || button.disabled) return null;
    button.scrollIntoView({block:'nearest',behavior:'instant'});
    const {x,y,width,height} = button.getBoundingClientRect();
    const point = {x:x+width/2,y:y+height/2};
    return button.contains(document.elementFromPoint(point.x,point.y)) ? point : null;
  })()`);
  assert.ok(point, `De zichtbare knop moet op het scherm bereikbaar zijn: ${selector}`);
  for(const type of ['mousePressed','mouseReleased']){
    await c.wc.debugger.sendCommand('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1});
  }
  await c.frame();
}

async function checkDebussyReview(c) {
  const initial = await readDebussyReview(c);
  assert.equal(initial.checked,0);
  assert.equal(initial.measureCount,38);
  const [first, second, third] = initial.issues;
  assert.ok(third,'Minstens drie herkenningssignalen zijn nodig voor de drie acties.');
  assert.deepEqual(initial.issues.map(row=>row.index),initial.issues.map(row=>row.index).toSorted((a,b)=>a-b));
  assert.ok(first.selected);
  assert.match(first.label,/Piano · Maat 13 · herkende regel \d+ · bronpagina 1/u);
  assert.equal(initial.counts,`${initial.issues.length} open · 0 voor later`);
  assert.equal(await c.read(warningVisibility(c,first.index)),'visible');
  await clickDebussyReview(c,reviewButton(c,'checked',first.index));
  const confirmed=await readDebussyReview(c);
  assert.equal(confirmed.checked,1);
  assert.deepEqual(confirmed.issues.map(row=>row.index),initial.issues.slice(1).map(row=>row.index));
  assert.equal(confirmed.counts,`${initial.issues.length-1} open · 0 voor later`);
  assert.equal(await c.read(warningVisibility(c,first.index)),'hidden');
  assert.ok(await c.read(`${c.get(reviewButton(c,'uncheck',first.index))}?.textContent.includes('Opnieuw bekijken')`));
  await c.screenshot('debussy-maat-bevestigd');

  await c.click(reviewButton(c,'measure',second.index));
  await clickDebussyReview(c,reviewButton(c,'later',second.index));
  const deferred=await readDebussyReview(c);
  assert.equal(deferred.checked,1);
  assert.deepEqual(deferred.issues.filter(row=>row.later).map(row=>row.index),[second.index]);
  assert.equal(deferred.counts,`${initial.issues.length-2} open · 1 voor later`);
  const marked=`${reviewBar(second.index)}[data-d5-source-later]`;
  assert.ok(await c.read(`Boolean(${c.get(marked)})`),'De uitgestelde maat is zichtbaar gemarkeerd op het blad.');
  await c.screenshot('debussy-maat-voor-later');

  await c.click(reviewButton(c,'measure',third.index));
  await clickDebussyReview(c,reviewButton(c,'edit',third.index));
  const selectedOnSheet=`${reviewBar(third.index)}[data-selected]`;
  await waitFor(c.read,`${c.get('#workspace')}?.dataset.station==='write' && Boolean(${c.get(selectedOnSheet)})`,
    'Aanpassen opent dezelfde maat in Schrijven',20);
  assert.equal(await c.read(warningVisibility(c,first.index)),'visible','De ruwe herkenningswaarschuwing blijft buiten Bronnen beschikbaar.');
  await c.screenshot('debussy-maat-in-schrijven');
  await c.click(c.actions('station:sources'));
  const returned=await readDebussyReview(c);
  assert.equal(returned.issues.find(row=>row.selected)?.index,third.index);
  assert.equal(returned.checked,1);
  assert.ok(returned.issues.find(row=>row.index===second.index)?.later);
  return {initial,confirmed,deferred,edited:third,first,second,third,confirmedBadgeDismissed:true};
}

async function checkDebussyReviewReopen(c, dialog, projectPath, saved, review) {
  const state=saved.partStates[saved.partId].settings.sourceReview;
  const originalPart=saved.score.parts.find(part=>part.id===saved.partId);
  const grid=originalPart.measures??saved.score.measures;
  const {first,second,third}=review;
  assert.deepEqual(JSON.parse(state.key),[saved.partId,saved.score.origin.sourceSha256]);
  assert.deepEqual(state.marks,[
    {measure:grid[first.index].sourceMeasureIndex??first.index,status:'confirmed'},
    {measure:grid[second.index].sourceMeasureIndex??second.index,status:'later'},
  ]);
  await c.click(reviewButton(c,'measure',second.index));
  await clickDebussyReview(c,reviewButton(c,'uncheck',second.index));
  const marked=`${reviewBar(second.index)}[data-d5-source-later]`;
  assert.equal(await c.read(`Boolean(${c.get(marked)})`),false);
  assert.equal(await c.read(`${c.get('#project-state')}.textContent.trim()`),'Niet opgeslagen');
  dialog.showOpenDialog=async()=>({canceled:false,filePaths:[projectPath]});
  await c.click(c.actions('d5-project-menu'));
  await c.click('dialog[open] [value=open-project]');
  await c.click('dialog[open] [value=open]');
  await waitFor(c.read,`${c.get('#project-state')}?.textContent.trim()==='Opgeslagen'`,'Het opgeslagen project is heropend',30);
  await c.click(c.actions('station:sources'));
  const reopened=await readDebussyReview(c);
  assert.equal(reopened.checked,1);
  assert.equal(reopened.issues.find(row=>row.selected)?.index,third.index);
  assert.ok(!reopened.issues.some(row=>row.index===first.index),'De bevestigde maat blijft uit de open lijst.');
  assert.deepEqual(reopened.issues.filter(row=>row.later).map(row=>row.index),[second.index]);
  assert.equal(await c.read(warningVisibility(c,first.index)),'hidden');
  await c.click(reviewButton(c,'measure',second.index));
  await waitFor(c.read,`Boolean(${c.get(marked)})`,'De uitgestelde markering is per partij opgeslagen',20);
  await waitFor(c.read,`Boolean(${c.get('[data-d5-original-rendered="1"]')})`,'Het herkenningsblad en bronpagina 1 staan opnieuw naast elkaar',45);
  await c.screenshot('debussy-markeringen-na-heropenen');
  return {partId:saved.partId,savedMarks:state.marks,firstOpenAfterReopen:third.label,reopened};
}

async function runDebussyPreview({app,win,dialog,output,input}){
  const c=controls(win,output);
  const originalOpen=dialog.showOpenDialog,originalSave=dialog.showSaveDialog;
  const report={version:app.getVersion(),packaged:app.isPackaged,status:'running',visible:win.isVisible()};
  try{
    assert.ok(path.isAbsolute(input));
    win.setContentSize(1424,921);
    if(process.argv.includes('--visible-tool-windows'))win.show();
    report.visible=win.isVisible();
    c.wc.debugger.attach('1.3');
    const sourceSha256=sha(await fs.readFile(input));
    const projectPath=path.join(output,'La fille aux cheveux de lin.guitarist');
    const pdfPath=path.join(output,'La fille aux cheveux de lin.pdf');
    dialog.showOpenDialog=async()=>({canceled:false,filePaths:[input]});
    dialog.showSaveDialog=async(_window,options)=>({canceled:false,filePath:options.filters[0].extensions.includes('pdf')?pdfPath:projectPath});
    await c.click(c.actions('d5-project-menu'));
    await c.click('dialog[open] [value=open-project]');
    await waitFor(c.read,`${c.get('.scan-preview [value=scan]')}?.disabled===false`,'Originele Debussy-scan is gereed',55);
    assert.equal(await c.read(`${c.get('.scan-preview [name=notationOnly]')}.checked`),false);
    await c.click('.scan-preview [value=scan]');
    await waitFor(c.read,`${c.get('#workspace')}?.dataset.station==='sources' && !${c.get('#busy-strip')} && Boolean(${c.get('#sheet [data-entry-note-id]')})`,
      'De herkenning opent direct bij de broncontrole',225);
    await waitFor(c.read,`Boolean(${c.get('[data-d5-original-rendered]')})`,'Originele Debussy-scan naast de herkende partij',45);
    await c.screenshot('debussy-direct-controleren');
    const review=await checkDebussyReview(c);
    report.review=review;
    await c.click(c.actions('save-project'));
    await waitFor(c.read,`${c.get('#project-state')}?.textContent.trim()==='Opgeslagen'`,'Herkende Debussy-partij opgeslagen',30);
    const saved=JSON.parse(await fs.readFile(projectPath,'utf8'));
    assert.equal(saved.score.origin.sourceSha256,sourceSha256);
    assert.equal(saved.score.title,'La Fille aux Cheveux de Lin');
    assert.equal(saved.score.tempo,66);
    assert.equal(saved.score.parts.length,1);
    assert.equal(saved.score.measures.length,38);
    const first=saved.score.measures[0];
    assert.deepEqual([first.numerator,first.denominator],[3,4]);
    report.reviewPersistence=await checkDebussyReviewReopen(c,dialog,projectPath,saved,review);
    await c.click(c.actions('station:output'));
    await c.click('#tool-panel [data-action="export-dialog:pdf"]');
    await c.click('#output-dialog[open] [data-output-save]:not(:disabled)');
    await waitFor(c.read,`!${c.get('#busy-strip')}`,'PDF-export afgerond',30);
    const pdf=await fs.readFile(pdfPath);
    assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
    assert.equal(sha(await fs.readFile(input)),sourceSha256);
    Object.assign(report,{sourceSha256,title:saved.score.title,tempo:saved.score.tempo,parts:saved.score.parts.length,
      measures:saved.score.measures.length,meter:[first.numerator,first.denominator],firstMeasureLabel:first.label,
      pdfBytes:pdf.length,pdfSha256:sha(pdf),status:'passed'});
  }catch(error){
    Object.assign(report,{status:'failed',error:error.stack||String(error)});
    await c.screenshot('fout').catch(()=>{});
  }finally{
    dialog.showOpenDialog=originalOpen;dialog.showSaveDialog=originalSave;
    if(c.wc.debugger.isAttached())c.wc.debugger.detach();
    await fs.writeFile(path.join(output,'audit-debussy-preview.json'),JSON.stringify(report,null,2)+'\n');
  }
  return report.status==='passed'?0:1;
}

async function testContrast(c,selector,name,capture=true){
  const rows=[];
  for(const theme of ['dark','contrast']){
    const measurement=await c.read(`(() => {
      const root=document.documentElement;
      const previous=root.dataset.interfaceTheme;
      root.dataset.interfaceTheme=${JSON.stringify(theme)};
      const target=document.querySelector(${JSON.stringify(selector)});
      const {color}=getComputedStyle(target);
      let backgroundColor='rgba(0, 0, 0, 0)';
      for(let node=target;node&&backgroundColor==='rgba(0, 0, 0, 0)';node=node.parentElement){
        backgroundColor=getComputedStyle(node).backgroundColor;
      }
      function luminance(value){
        return value.match(/[0-9]+/g).slice(0,3).map(channel=>Number(channel)/255)
          .map(channel=>channel<=.04045?channel/12.92:((channel+.055)/1.055)**2.4)
          .reduce((sum,channel,index)=>sum+channel*[.2126,.7152,.0722][index],0);
      }
      const values=[luminance(color),luminance(backgroundColor)].sort((a,b)=>a-b);
      return {color,backgroundColor,previous,ratio:(values[1]+.05)/(values[0]+.05)};
    })()`);
    try{
      assert.ok(measurement.ratio>=4.5,`${name} ${theme}: ${measurement.ratio.toFixed(2)}:1`);
      if(capture)await c.screenshot(`${name}-${theme}`);
      rows.push({theme,contrast:+measurement.ratio.toFixed(2),text:measurement.color,background:measurement.backgroundColor});
    }finally{
      await c.read(`document.documentElement.dataset.interfaceTheme=${JSON.stringify(measurement.previous)}`);
    }
  }
  return rows;
}

async function runAuditD35Pdf({win, app, dialog}) {
  const input = argument('--d35-pdf-cases');
  const output = argument('--smoke-out');
  const preview = argument('--d35-pdf-preview');
  const debussy = argument('--d35-pdf-debussy');
  if(debussy&&path.isAbsolute(output??''))return runDebussyPreview({app,win,dialog,output,input:debussy});
  if(preview&&path.isAbsolute(output??''))return runTabPreview({app,win,dialog,output,input:preview});
  assert.ok(path.isAbsolute(input ?? '') && path.isAbsolute(output ?? ''));
  const cases = JSON.parse(await fs.readFile(input, 'utf8'));
  if (process.argv.includes('--visible-tool-windows')) win.show();
  const report = { status:'running', version:app.getVersion(), packaged:app.isPackaged, visible:win.isVisible(), cases:[] };
  const write = () => fs.writeFile(path.join(output, 'herkenning.json'), JSON.stringify(report,null,2) + '\n');
  await write();
  let mismatches = 0;
  for (const test of cases) {
    assert.match(test.id,/^[a-z0-9-]+$/u);
    const bytes = await fs.readFile(test.file);
    if(test.sha256)assert.equal(sha(bytes),test.sha256,`Geregistreerde PDF ${test.id} is gewijzigd vóór de herkenning.`);
    const name = path.basename(test.file);
    const started = performance.now();
    const observed = await win.webContents.executeJavaScript(nativeRequest(name, bytes.toString('base64'), test));
    const { result, progress, error } = observed;
    const entry = {
      ...test, sha256:sha(bytes), durationMs:Math.round(observed.durationMs ?? performance.now() - started),
      firstProgressMs:progress.length ? Math.round(progress[0].measuredAt) : null, progress,
      status:error ? 'failed' : result.canceled ? 'canceled' : 'recognized', ...(error ? { error } : {}),
    };
    if (result?.bytes) {
      const rawFile = test.id + path.extname(result.name);
      assert.match(rawFile,/\.(mxl|musicxml)$/u);
      await fs.writeFile(path.join(output, rawFile), result.bytes);
      const { bytes:unused, ...details } = result;
      entry.music = { ...details, rawFile, rawSha256:sha(result.bytes) };
    }
    assert.equal(sha(await fs.readFile(test.file)),entry.sha256);
    const expected=test.expected??(test.sha256?'recognized':undefined);
    if (expected && expected !== entry.status) mismatches++;
    const prepared = result?.recognition?.scanPreparation;
    if (test.expectPreparation && (prepared?.mode !== test.scanPreparation?.mode ||
        JSON.stringify(prepared?.pages) !== JSON.stringify(test.scanPreparation?.pages))) {
      entry.preparationMismatch = true;
      mismatches++;
    }
    report.cases.push(entry);
    await write();
    console.log(JSON.stringify({pdf:test.id,status:entry.status,durationMs:entry.durationMs}));
  }
  report.status = mismatches ? 'failed' : 'passed';
  await write();
  return mismatches ? 1 : 0;
}

module.exports = {runAuditD35Pdf};
