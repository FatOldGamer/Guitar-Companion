'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const query = selector => `document.querySelector(${JSON.stringify(selector)})`;
const action = (name, field = 'action') => `[data-${field}=${JSON.stringify(name)}]`;

async function runChordCards({ win, app, dialog, output }) {
  const runtime = app.isPackaged
    ? require('./feedback-024-runtime.cjs')
    : await import(pathToFileURL(path.resolve(__dirname, '../src/project.mjs')).href);
  const { projectBytes, parseProject } = runtime;
  const filename = path.join(output, 'Akkoordkaarten-test.guitarist');
  const measures = Array.from({ length: 4 }, (_, i) => ({ start: i * 4, length: 4, numerator: 4, denominator: 4, label: String(i + 1) }));
  const tuning = [40, 45, 50, 55, 59, 64];
  const notes = [{ beat: 0, duration: 4, midi: 48 }, { beat: 4, duration: 4, midi: 50 }, { beat: 8, duration: 4, midi: 53 }];
  const score = {
    title: 'Kaarten · C7 en F7', key: 'C', tempo: 100, measures,
    parts: [
      { id: 'guitar', name: 'Gitaar', instrument: 'guitar', tuning, notes: [], chords: ['C7', 'F7', 'C7', 'F7'].map((symbol, i) => ({ symbol, beat: 4 * i, duration: 4 })) },
      { id: 'brass', name: 'Trombone', instrument: 'other', program: 57, independent: true, clef: 'bass', key: 'C',
        tempo: 100, measures: structuredClone(measures), notes, chords: [] },
    ],
  };
  const settings = { mode: 'original', notation: 'both', family: 'shell', neckPosition: 8, showChords: true };
  await fs.writeFile(filename, projectBytes(score, 'guitar', settings, {}));

  const report = { status: 'running', version: app.getVersion(), packaged: app.isPackaged, cases: [] };
  const saveReport = () => fs.writeFile(path.join(output, 'akkoordkaarten-0514-report.json'), JSON.stringify(report, null, 2));
  let projectPath=filename;
  const opened = dialog.showOpenDialog;
  const saved = dialog.showSaveDialog;
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [projectPath] });
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: projectPath });
  const contents = win.webContents;
  const debuggerApi = contents.debugger;
  debuggerApi.attach('1.3');
  await debuggerApi.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
  const evaluate = code => contents.executeJavaScript(code, true);

  async function until(expression, description = expression) {
    for (let attempt = 0; attempt < 160; attempt++) {
      const value = await evaluate(expression);
      if (value) return value;
      await delay(40);
    }
    throw Error(`Niet bereikt: ${description}. ${await evaluate('document.body.innerText.slice(-500)')}`);
  }
  async function click(selector, modifiers = 0) {
    const point = await until(`(async () => {
      const candidate = ${query(selector)};
      if (!candidate || candidate.disabled || candidate.closest('[hidden]')) return null;
      candidate.scrollIntoView({block:candidate.hasAttribute('data-select-measure')?'center':'nearest',inline:'nearest',behavior:'instant'});
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const node = ${query(selector)};
      if (!node || node.disabled || node.closest('[hidden]')) return null;
      const r=node.getBoundingClientRect(), x=Math.round(r.left+r.width/2), y=Math.round(r.top+r.height/2);
      return node.contains(document.elementFromPoint(x,y)) ? {x,y} : null;
    })()`, selector);
    for (const type of ['mousePressed', 'mouseReleased'])
      await debuggerApi.sendCommand('Input.dispatchMouseEvent', { ...point, type, modifiers, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
    await delay(30);
  }
  async function key(value, windowsVirtualKeyCode, modifiers = 0) {
    const code=value.length===1?`Key${value.toUpperCase()}`:value;
    const event={ key:value,code,windowsVirtualKeyCode,modifiers };
    await debuggerApi.sendCommand('Input.dispatchKeyEvent', { ...event,type:value==='Enter'?'keyDown':'rawKeyDown',...(value==='Enter'?{text:'\r',unmodifiedText:'\r'}:{}) });
    await debuggerApi.sendCommand('Input.dispatchKeyEvent', { ...event,type:'keyUp' });
  }
  async function setInput(selector, value) {
    await click(selector);
    await key('a', 65, 2);
    await debuggerApi.sendCommand('Input.insertText', { text: value });
    assert.equal(await evaluate(`${query(selector)}.value`), value);
  }
  async function selectOption(selector, value) {
    const index=await evaluate(`Array.from(${query(selector)}.options).findIndex(option=>option.value===${JSON.stringify(value)})`);
    assert.ok(index>=0,`${selector} biedt ${value} aan.`);
    await click(selector);
    await key('Home',36);
    for(let i=0;i<index;i++)await key('ArrowDown',40);
    await key('Enter',13);
    await until(`${query(selector)}?.value===${JSON.stringify(value)}`,'gewenste fret gekozen');
  }
  const step = async (name, run) => {
    await run();
    report.cases.push(name);
  };
  const cardAction = name => action(name, 'p-action');
  const dialogSelector = 'dialog.progression-dialog[open]:modal';
  const neckPosition = `${dialogSelector} .progression-arrangement-grips [name="neckPosition"]`;
  const proposedTiles = '[data-p-action^="arrangement-grip:"]';
  const customPicker = 'dialog.progression-grip-dialog[data-arrangement-custom-grip][open]:modal';
  const customCard = index => cardAction(`arrangement-grip-custom:${index}`);
  const calculate = () => until(`!${query('.progression-calculating')} && Boolean(${query('.progression-proposal.is-selected:not([data-p-choice="original"])')})`, 'speelbaar voorstel');
  const bar = measure => `#sheet .music-bar[data-measure="${measure}"] [data-select-measure]`;
  const cards = index => `[data-p-bar="${index}"] [data-chord-card]`;
  const noteMusic = notes => notes.map(({beat,duration,midi,voice,staff})=>[beat,duration,midi,voice,staff]).sort();
  const overlaps = (note,start,end) => note.beat<end&&note.beat+note.duration>start;
  function outsideMusic(notes,spans){
    let retained=notes;
    for(const [start,end] of spans){
      retained=retained.flatMap(note=>{
        if(!overlaps(note,start,end))return [note];
        const stop=note.beat+note.duration;
        const pieces=[];
        if(note.beat<start)pieces.push({...note,duration:start-note.beat});
        if(stop>end)pieces.push({...note,beat:end,duration:stop-end});
        return pieces;
      });
    }
    return noteMusic(retained);
  }
  const screenshot = async name => fs.writeFile(path.join(output, name), (await contents.capturePage({ stayHidden: true, stayAwake: true })).toPNG());
  const openGallery = async () => {
    await click(cardAction('grip-mode:suggest'));
    await until(`Boolean(${query(`${dialogSelector} [data-p-arrangement-group][open] [data-p-arrangement-grip] svg`)})`, 'greepdiagram voor de hele partij in het kaartvenster');
  };
  async function assertGalleryTiles(groupCount) {
    const groups=await evaluate(`Array.from(document.querySelectorAll('[data-p-arrangement-group]'),(group,index)=>{
      const tiles=Array.from(group.querySelectorAll('button[data-p-action^="arrangement-grip"]'));
      return {last:tiles.at(-1)?.dataset.pAction,lastText:tiles.at(-1)?.textContent.trim(),custom:tiles.filter(tile=>tile.dataset.pAction.startsWith('arrangement-grip-custom:')).length,
        redundantLabels:tiles.slice(0,-1).filter(tile=>Array.from(tile.children).some(child=>child.tagName.toLowerCase()!=='svg'&&/Alleen diagram/i.test(child.textContent))).length};
    })`);
    assert.equal(groups.length,groupCount);
    for(const [index,group] of groups.entries()){
      assert.equal(group.last,`arrangement-grip-custom:${index}`,'Aangepast staat als laatste bij elke akkoordgroep.');
      assert.match(group.lastText,/Aangepast/);
      assert.equal(group.custom,1);
      assert.equal(group.redundantLabels,0,'Voorstellen herhalen het label Alleen diagram nergens onder een greep.');
    }
  }
  async function assertDiagramReadability() {
    await evaluate('document.fonts.ready.then(()=>true)');
    const result=await evaluate(`(() => {
      const buttons=Array.from(document.querySelectorAll(${JSON.stringify(`${dialogSelector} [data-p-arrangement-group][open] ${proposedTiles}`)}));
      return {viewport:[innerWidth,innerHeight],documentWidth:document.documentElement.scrollWidth,grips:buttons.map(button=>{
        const svg=button.querySelector('svg'),labels=Array.from(svg.querySelectorAll('[data-grip-label]'),node=>{
          const matrix=node.getScreenCTM(),box=node.getBoundingClientRect();
          return {kind:node.dataset.gripLabel,text:node.textContent,
            data:node.closest('[data-fret]')?.dataset.fret??node.dataset.baseFret,
            px:parseFloat(getComputedStyle(node).fontSize)*Math.hypot(matrix.a,matrix.b),
            visible:box.width>0&&box.height>0};
        });
        return {width:svg.getBoundingClientRect().width,labels};
      })};
    })()`);
    assert.ok(result.grips.length>=6,'De geopende Bb-groep toont minstens zes grepen.');
    assert.ok(result.documentWidth<=result.viewport[0]+1,'Het kaartvenster veroorzaakt geen horizontale paginaschuifbalk.');
    for(const {width,labels} of result.grips){
      assert.ok(width>=135,`Greepdiagram is breed genoeg (${width} px).`);
      assert.deepEqual(labels.filter(label=>label.kind==='string').map(label=>label.text),['6','5','4','3','2','1']);
      for(const kind of ['fret','position'])assert.ok(labels.some(label=>label.kind===kind),`${kind} is zichtbaar.`);
      for(const label of labels){
        assert.ok(label.visible&&label.px>=12,`Leesbaar ${label.kind}-cijfer op ${result.viewport[0]}px (${label.px} px).`);
        if(label.kind!=='string')assert.equal(label.text,label.data,`${label.kind}-cijfer komt overeen met de greep.`);
      }
    }
    return {viewport:result.viewport,minLabelPx:Math.min(...result.grips.flatMap(grip=>grip.labels.map(label=>label.px))),minDiagramPx:Math.min(...result.grips.map(grip=>grip.width))};
  }

  try {
    win.setContentSize(1440,970);
    await click(action('open-project'));
    await until(`Boolean(${query(bar(2))})`, 'geladen notenblad');
    await click('#tab-chords');
    await click(bar(1));
    await click(bar(2), 8);
    await click(action('progression:cards'));
    await until(`Boolean(${query(dialogSelector)})&&!${query('.progression-inline')}`,'Gitaar opent Kaarten in een apart venster');
    await calculate();

    await step('Variant C leidt via Bereik, Greepvoorkeur, Vergelijken en Toepassen naar precies één gewijzigde inzet',async()=>{
      const original=parseProject(new Uint8Array(await fs.readFile(filename))).score;
      const stages=`${dialogSelector} .chord-workflow-steps`;
      const stage=name=>`${stages} ${cardAction('step:'+name)}`;
      assert.deepEqual(await evaluate(`Array.from(${query(stages)}.querySelectorAll('button span:last-child'),node=>node.textContent)`),['Bereik','Greepvoorkeur','Vergelijken','Toepassen']);
      await until(`${query('[data-p-strip] .music-bar')}`,'originele muziek blijft zichtbaar in Kaarten');
      await click(stage('preferences'));
      await until(`${query('.progression-preferences')}?.open===true`,'greepvoorkeur geopend');
      await selectOption(`${dialogSelector} [name="neckPosition"]`,'7');
      await click('[data-p-select-bar="0"]');
      await openGallery();
      assert.equal(await evaluate(`${query('[name="gripScope"]')}.value`),'cards');
      await click(proposedTiles);
      await until(`${query('[data-p-grip-impact]')}?.textContent.includes('1 akkoordinzet krijgt nieuwe noten')`,'precies één inzet in het overzicht');
      await click(stage('compare'));
      await until(`${query('[data-p-sheet] .music-bar')}`,'gekozen greep in bladmuziek');
      await screenshot('grepen-vergelijking.png');
      await click(cardAction('preview:original'));
      await until(`${query(cardAction('preview:original'))}?.getAttribute('aria-pressed')==='true'`,'origineel getoond');
      await click(stage('apply'));
      await until(`${query(cardAction('arrangement-grips-apply'))}?.textContent.includes('maat 1')`,'de bevestigingsknop noemt maat 1');
      await click(cardAction('arrangement-grips-apply'));
      await until(`!${query(dialogSelector)}`,'greep toegepast');
      await click(action('save-project'));
      await until(`${query('#project-state')}.textContent.includes('Opgeslagen')`,'proefproject opgeslagen');
      const result=parseProject(new Uint8Array(await fs.readFile(filename))).score;
      assert.deepEqual(result.parts[0].chords.flatMap(chord=>chord.authoredGrip?[chord.beat]:[]),[0]);
      assert.deepEqual(result.parts[1],score.parts[1]);
      await key('z',90,2);
      await click(action('save-project'));
      await until(`${query('#project-state')}.textContent.includes('Opgeslagen')`,'hersteld proefproject opgeslagen');
      assert.deepEqual(parseProject(new Uint8Array(await fs.readFile(filename))).score,original);
      await click(bar(1));
      await click(bar(2),8);
      await click(action('progression:cards'));
      await calculate();
    });

    await step('Aangepast sluit veilig, weigert een ongeldige greep en past een geldige greep toe op beide C7-inzetten',async()=>{
      await openGallery();
      const groups=await evaluate(`[...document.querySelectorAll('[data-p-arrangement-group] > summary')].map(row=>[row.querySelector('strong').textContent,row.querySelector('small').textContent])`);
      assert.deepEqual(groups,[['C7','1×'],['F7','1×']],'De aantallen volgen de geladen kaarten.');
      assert.equal(await evaluate(`${query(neckPosition)}.value`),'8');
      await assertGalleryTiles(2);
      await screenshot('greepvoorstellen.png');
      await click(customCard(0));
      await until(`Boolean(${query(customPicker)})`,'aangepaste greep geopend');
      await key('Escape',27);
      await until(`!${query(customPicker)}&&Boolean(${query(neckPosition)})`,'aangepaste greep geannuleerd');
      assert.equal(await evaluate(`${query(cardAction('arrangement-grips-apply'))}.disabled`),true,'Annuleren laat de akkoordgroep zonder greepselectie.');
      await click(customCard(0));
      await until(`Boolean(${query(customPicker)})`,'aangepaste greep heropend');
      for(let index=0;index<6;index++)await setInput(`${customPicker} [name="fret-${index}"]`,'x');
      const submit=`${customPicker} [value="save"]`;
      if(!await evaluate(`${query(submit)}.disabled`))await click(submit);
      await until(`Boolean(${query(customPicker)})&&(() => {
        const form=${query(customPicker+' form')};
        return ${query(submit)}.disabled||form?.matches(':invalid')||Array.from(form?.querySelectorAll('[role="alert"],[role="status"],[aria-live],.progression-error')??[]).some(node=>node.textContent.trim());
      })()`,'ongeldige greep met zes gedempte snaren tegengehouden');
      assert.equal(await evaluate(`${query(cardAction('arrangement-grips-apply'))}.disabled`),true,'Ongeldige invoer selecteert geen greep.');
      const customFrets=[null,3,2,3,null,null];
      for(const [index,value] of customFrets.entries())await setInput(`${customPicker} [name="fret-${index}"]`,String(value??'x'));
      await screenshot('aangepaste-greep.png');
      await click(submit);
      await until(`!${query(customPicker)}&&${query(cardAction('arrangement-grips-apply'))}?.disabled===false`,'geldige aangepaste greep gekozen');
      assert.equal(await evaluate(`${query(customCard(0))}.getAttribute('aria-pressed')`),'true');
      await selectOption('[name="gripScope"]','part');
      await until(`${query('[data-p-grip-impact]')}?.textContent.includes('2 akkoordinzetten krijgen nieuwe noten')`,'beide C7-inzetten staan in het toepassingsbereik');
      await click(cardAction('arrangement-grips-apply'));
      await until(`!${query(dialogSelector)}`,'grepen toegepast');
      await click(action('save-project'));
      await until(`${query('#project-state')}.textContent.includes('Opgeslagen')`,'nieuwe grepen opgeslagen');
      const savedScore=parseProject(new Uint8Array(await fs.readFile(filename))).score;
      const sameChords=savedScore.parts[0].chords.filter(chord=>chord.symbol==='C7');
      assert.deepEqual(sameChords.map(chord=>chord.beat),[0,8]);
      assert.deepEqual(sameChords.map(chord=>chord.authoredGrip?.frets),[customFrets,customFrets]);
      assert.equal(savedScore.parts[0].chords.filter(chord=>chord.authoredGrip).length,2);
      assert.deepEqual(savedScore.parts[1],score.parts[1]);
      await click(action('undo'));
      await click(bar(1));
      await click(bar(2),8);
      await click(action('progression:cards'));
      await calculate();
    });

    await step('Verdelen zonder selectie en Escape om één kaartselectie te wissen', async () => {
      assert.equal(await evaluate(`${query('[data-p-division-label]')}.textContent`), 'Alle maten verdelen');
      assert.equal(await evaluate(`Boolean(${query('[name="preserveMelody"]')})`), false);
      await selectOption(`${dialogSelector} [name="division"]`,'quarter');
      await click(cardAction('divide'));
      await until(`document.querySelectorAll(${JSON.stringify(cards(0))}).length===4 && document.querySelectorAll(${JSON.stringify(cards(1))}).length===4`, 'elk van beide maten in vier kwartkaarten');
      await calculate();
      await click(cardAction('undo'));
      await calculate();
      await click('[data-p-select-bar="1"]');
      assert.equal(await evaluate(`${query('[data-p-division-label]')}.textContent`), 'Geselecteerde maten verdelen');
      await key('Escape', 27);
      await until(`${query('[data-p-division-label]')}?.textContent==='Alle maten verdelen'`, 'selectie opgeheven');
    });
    await step('Escape keert van de grepen terug naar Kaarten en sluit daarna het kaartvenster', async () => {
      await openGallery();
      await key('Escape',27);
      await until(`Boolean(${query(`${dialogSelector} ${cardAction('grip-mode:suggest')}`)})&&!${query(neckPosition)}`,'terug naar Kaarten in hetzelfde venster');
      await key('Escape',27);
      await until(`!${query(dialogSelector)}`,'kaartvenster gesloten');
      assert.equal(await evaluate(`document.activeElement===${query(action('progression:cards'))}`),true,'Focus keert terug naar Kaarten in het Gitaar-lint.');
      await click(action('progression:cards'));
      await calculate();
    });

    await step('Slimme greep en een eigen shellgreep op fret acht', async () => {
      assert.deepEqual(await evaluate(`[...${query(dialogSelector)}.querySelectorAll('[name="family"],[name="neckPosition"]')].map(node=>node.value)`), ['shell', '8']);
      await click(cardAction('grip-mode:smart'));
      await calculate();
      await click(cardAction('grip-mode:manual'));
      await calculate();
      await click(cardAction('grip:0:0'));
      for (const [index, value] of ['8', 'x', '8', '9', 'x', 'x'].entries())
        await setInput(`.progression-grip-dialog [name="fret-${index}"]`, value);
      await click('.progression-grip-dialog [value="save"]');
      await calculate();
      assert.equal(await evaluate(`${query('.progression-card-voicing small')}.textContent`), '8 × 8 9 × ×');
    });

    await step('Aanslagen per tel met X, R, opslag en uitsluitend bassnaren 5 en 6', async () => {
      await click(cardAction('strumming:1:0'));
      const panel='.strumming-editor[open]';
      await click(`${panel} [data-bass-strings="5,6"]`);
      for(const [index,stroke] of [[0,'bass'],[2,'mute'],[4,'rest'],[6,'up']]){
        await click(`${panel} [data-strum-step="${index}"]`);
        await click(`${panel} [data-strum-stroke="${stroke}"]`);
      }
      assert.deepEqual(await evaluate(`[...document.querySelectorAll('${panel} [name="bassString"]:checked')].map(node=>Number(node.value))`), [6,5]);
      await screenshot('aanslag-maten-en-bassnaren.png');
      await click(`${panel} [value="apply"]`);
      await calculate();
      assert.match(await evaluate(`${query(cardAction('strumming:1:0'))}.textContent`), /B.*X.*R.*↑/);
    });

    await step('Eén nieuwe maat verschijnt in beide partijen en gekozen grepen overleven opslag', async () => {
      await click(cardAction('insert-after:0'));
      await until(`!${query(dialogSelector)} && Boolean(${query(bar(5))})`, 'maat toegevoegd in de gitaarpartij');
      await click(action('part-switch:brass'));
      await until(`Boolean(${query(bar(5))})`, 'maat toegevoegd in de zelfstandige trombone');
      await click(action('save-project'));
      await until(`${query('#project-state')}.textContent.includes('Opgeslagen')`, 'muziekstuk opgeslagen');
      const result = parseProject(new Uint8Array(await fs.readFile(filename))).score;
      assert.equal(result.measures.length, 5);
      assert.equal(result.parts[1].measures.length, 5);
      assert.deepEqual(result.parts[1].notes.map(note => note.beat), [0, 8, 12]);
      const played = result.parts[0].notes.filter(note => note.beat === 0);
      assert.deepEqual(tuning.map((_, i) => played.find(note => note.string === 6 - i)?.fret ?? null), [8, null, 8, 9, null, null]);
      const strummed=result.parts[0].chords.find(chord=>chord.beat===8).strumming;
      assert.deepEqual(strummed.bassStrings,[5,6]);
      assert.deepEqual(strummed.cells.map(cell=>cell.stroke),['bass','hold','mute','hold','rest','hold','up','hold']);
      assert.equal(result.parts[0].notes.filter(note=>note.beat===9&&note.expression?.techniques.includes('dead-note')).length,6);
      assert.ok(!result.parts[0].notes.some(note=>note.beat===10));
    });

    await step('Via Akkoorden is een aangepast aanslagpatroon speelbaar op het echte blad',async()=>{
      await click(action('part-switch:guitar'));
      await click('#tab-chords');
      const composerTask='#ribbon-tools [data-ribbon-task="chords:kaarten-en-schema"]';
      if(!await evaluate(`${query(composerTask)}?.open`))await click(`${composerTask} > summary`);
      await click(`${composerTask} ${action('composer-open')}`);
      await click(action('builder-strumming:3:0'));
      const panel='.strumming-editor[open]';
      await click(`${panel} [data-strum-step="0"]`);
      await click(`${panel} [data-strum-stroke="rest"]`);
      await click(`${panel} [data-strum-step="2"]`);
      await click(`${panel} [data-strum-stroke="down"]`);
      await click(`${panel} [value="apply"]`);
      await click('[data-builder-continue]');
      await until(`!document.querySelector('#chord-builder') && Boolean(${query('#sheet .music-bar[data-measure="4"] [data-note-id]')})`,'noten van het aangepaste patroon op het blad');
      await click(action('save-project'));
      await until(`${query('#project-state')}.textContent.includes('Opgeslagen')`,'bewerkt schema opgeslagen');
      const result=parseProject(new Uint8Array(await fs.readFile(filename))).score;
      assert.deepEqual(result.parts[0].chords.find(chord=>chord.beat===12).strumming.cells.slice(0,3).map(cell=>cell.stroke),['rest','hold','down']);

      projectPath=path.join(output,'Aangehouden-akkoord.guitarist');
      const held=structuredClone(score);
      held.title='Aangehouden akkoord';
      Object.assign(held.parts[0].chords[0],{
        strumming:{division:1,cells:['down','hold','hold','hold'].map(stroke=>({stroke}))},
        strummingMaterialized:false,
      });
      await fs.writeFile(projectPath,projectBytes(held,'guitar',settings,{}));
      await click(action('open-project'));
      await until(`${query('.workspace-title h1')}?.textContent==='Aangehouden akkoord' && Boolean(${query(bar(1))})`,'de proef met één aangehouden aanslag geopend');
      await click('#tab-chords');
      await click(bar(1));
      await click(action('progression:cards'));
      await selectOption(`${dialogSelector} [name="division"]`,'quarter');
      await click(cardAction('divide'));
      await calculate();
      await click(cardAction('apply'));
      await until(`!${query(dialogSelector)}`,'de vier kwartkaarten zijn toegepast');
      await click(action('save-project'));
      await until(`${query('#project-state')}.textContent.includes('Opgeslagen')`,'de aangehouden aanslag is opgeslagen');
      const divided=parseProject(new Uint8Array(await fs.readFile(projectPath))).score;
      assert.deepEqual(divided.parts[0].chords.filter(chord=>chord.beat<4).map(chord=>chord.beat),[0,1,2,3]);
      const firstBarNotes=divided.parts[0].notes.filter(note=>note.beat<4);
      assert.ok(firstBarNotes.length>=3&&firstBarNotes.every(note=>note.beat===0&&note.duration===4),
        'De eerste aanslag klinkt vier tellen uit, zonder nieuwe aanslagen op tellen 2, 3 en 4.');
      assert.deepEqual(divided.parts[1],held.parts[1]);
    });

    await step('Kaarten vervangt alle noten in geladen maten en een gekozen greep vervangt alleen de bijbehorende akkoordinzetten',async()=>{
      projectPath=path.join(output,'Kaarten-met-melodie.guitarist');
      const original=structuredClone(score);
      original.title='Kaarten met melodie';
      const melody=[
        {eventId:'melody-replace',beat:0,duration:2,midi:64,string:1,fret:0,voice:'1',harmonyRole:'melody'},
        {eventId:'compatible-melody-replace',beat:2,duration:2,midi:69,string:1,fret:5,voice:'1',harmonyRole:'melody'},
        {eventId:'melody-selected-replace',beat:4,duration:4,midi:65,string:1,fret:1,voice:'1',harmonyRole:'melody'},
        {eventId:'melody-later-keep',beat:8,duration:4,midi:64,string:1,fret:0,voice:'1',harmonyRole:'melody'},
        {eventId:'melody-latest-keep',beat:12,duration:4,midi:69,string:1,fret:5,voice:'1',harmonyRole:'melody'},
      ];
      original.parts[0].notes=melody;
      await fs.writeFile(projectPath,projectBytes(original,'guitar',settings,{}));
      await click(action('open-project'));
      await until(`${query('.workspace-title h1')}?.textContent==='Kaarten met melodie' && Boolean(${query(bar(2))})`,'het aparte proefproject met melodie is geopend');
      await click('#tab-chords');
      await click(bar(1));
      await click(bar(2),8);
      await click(action('progression:cards'));
      async function saveScore(){
        await click(action('save-project'));
        await until(`${query('#project-state')}.textContent.includes('Opgeslagen')`,'proefproject opgeslagen');
        return parseProject(new Uint8Array(await fs.readFile(projectPath))).score;
      }
      function checkMelody(actual,expected){
        for(const note of expected){
          const saved=actual.parts[0].notes.find(candidate=>candidate.eventId===note.eventId);
          assert.ok(saved,`Oorspronkelijke noot ${note.eventId} staat in de partij.`);
          for(const [key,value] of Object.entries(note))assert.equal(saved[key],value,`${note.eventId}: ${key}`);
        }
        assert.deepEqual(actual.parts[1],original.parts[1]);
      }
      const chordField='[data-p-field="symbol:0:0"]', apply=cardAction('apply');
      await setInput(chordField,'Dm');
      await key('Enter',13);
      await until(`${query(apply)}?.disabled===false && ${query(apply)}.textContent.includes('Toepassen op maten 1–2')`,'Dm kan de bestaande C7 vervangen, ook bij een dissonante oorspronkelijke melodietoon');
      const previewText=await evaluate(`${query(dialogSelector)}.innerText`);
      assert.doesNotMatch(previewText,/Een melodietoon past niet/i);
      assert.match(previewText,/(?:vervang|overschrijv).{0,64}(?:noten|melodie)|(?:noten|melodie).{0,64}(?:vervang|overschrijv)/i);
      await click(apply);
      await until(`!${query(dialogSelector)}`,'akkoordwijziging toegepast');
      const after=await saveScore();
      assert.deepEqual(after.parts[0].chords.map(chord=>chord.symbol),['Dm','F7','C7','F7']);
      assert.ok(after.parts[0].notes.some(note=>note.beat===0&&note.harmonyRole==='accompaniment'&&note.midi%12===2),'Dm heeft een klinkende grondtoon.');
      assert.ok(after.parts[0].notes.some(note=>note.beat===4&&note.harmonyRole==='accompaniment'&&note.midi%12===5),'Ook het ongewijzigde F7 in de geladen maten wordt opnieuw ingespeeld.');
      assert.ok(!after.parts[0].notes.some(note=>melody.slice(0,3).some(source=>source.eventId===note.eventId)),'Alle oorspronkelijk geschreven noten in de twee geladen maten verdwijnen.');
      checkMelody(after,melody.slice(3));

      await key('z',90,2);
      await until(`${query('#project-state')}.textContent.includes('Niet opgeslagen')`,'Ctrl+Z maakte de akkoordwijziging ongedaan');
      const restored=await saveScore();
      assert.deepEqual(restored,original,'Ctrl+Z herstelt de hele muziektoestand van vóór de akkoordwijziging.');

      await click(bar(1));
      await click(bar(2),8);
      await click(action('progression:cards'));
      await openGallery();
      await click(customCard(0));
      await until(`Boolean(${query(customPicker)})`,'C7-greep aanpassen');
      for(const [index,value] of ['x','3','2','3','x','x'].entries())await setInput(`${customPicker} [name="fret-${index}"]`,value);
      await click(`${customPicker} [value="save"]`);
      await selectOption('[name="gripScope"]','part');
      await click(cardAction('arrangement-grips-apply'));
      await until(`!${query(dialogSelector)}`,'C7-greep toegepast');
      const grips=await saveScore();
      assert.deepEqual(grips.parts[0].chords.filter(chord=>chord.authoredGrip).map(chord=>chord.beat),[0,8]);
      assert.deepEqual(grips.parts[0].notes.filter(note=>note.harmonyRole!=='accompaniment').map(note=>note.eventId),[melody[2].eventId,melody[4].eventId]);
      checkMelody(grips,[melody[2],melody[4]]);
    });

    await step('De interactieve hals toont de F-akkoordtonen, herkent F/C en Dm en bewaart de gekozen greep',async()=>{
      projectPath=path.join(output,'Interactieve-F-greep.guitarist');
      const fixture=structuredClone(score);
      fixture.title='Interactieve F-greep';
      fixture.parts[0].chords=['F','C7','F','C7'].map((symbol,i)=>({symbol,beat:i*4,duration:4}));
      fixture.parts[0].notes=[{eventId:'outside-f-grip',beat:4,duration:1,midi:64,string:1,fret:0,voice:'1',harmonyRole:'melody'}];
      const source=projectBytes(fixture,'guitar',settings,{});
      await fs.writeFile(projectPath,source);
      await click(action('open-project'));
      await until(`${query('.workspace-title h1')}?.textContent==='Interactieve F-greep' && Boolean(${query(bar(1))})`,'proefproject met twee F-akkoorden geopend');
      await click('#tab-chords');
      await click(bar(1));
      await click(action('progression:cards'));
      await openGallery();
      assert.equal(await evaluate(`${query('[data-p-arrangement-group] > summary strong')}.textContent`),'F');

      const cell=(string,fret)=>`${customPicker} [data-grip-board-string="${string}"][data-grip-board-fret="${fret}"]`;
      const submit=`${customPicker} [value="save"]`,tones=`${customPicker} [data-custom-grip-tones]`;
      const alternatives=`${customPicker} [data-custom-grip-alternatives]`;
      async function mark(string,fret,pitch){
        const selector=cell(string,fret);
        await click(selector);
        await until(`${query(selector)}?.getAttribute('aria-pressed')==='true'`,`nieuwe positie snaar ${string}, fret ${fret} gekozen`);
        if(pitch){
          const readout=await evaluate(`(() => {
            const node=${query(selector)};
            const visible=Array.from(node.querySelectorAll('[data-grip-board-pitch]')).some(child=>{
              const box=child.getBoundingClientRect();
              return child.textContent.trim()===${JSON.stringify(pitch)}&&box.width>0&&box.height>0&&getComputedStyle(child).visibility!=='hidden';
            });
            return {label:node.getAttribute('aria-label'),visible};
          })()`);
          assert.match(readout.label,new RegExp(pitch),`${pitch} is toegankelijk benoemd op de greep.`);
          assert.equal(readout.visible,true,`${pitch} is zichtbaar bij de gekozen fret.`);
        }
      }
      async function chooseF(){
        await mark(6,8,'C3');
        await mark(4,7,'A3');
        await mark(3,10,'F4');
        await until(`${query(submit)}?.disabled===false && ${query(alternatives)}?.textContent.includes('F/C')`,'de volledige F-greep is geldig en toont F/C');
      }

      await click(customCard(0));
      await until(`Boolean(${query(customPicker)}) && Boolean(${query(cell(6,8))})`,'de interactieve hals is geopend bij fret 8');
      assert.equal(await evaluate(`${query(submit)}.disabled`),true,'Zes gedempte snaren vormen geen geldige greep.');
      const chordTones=await evaluate(`${query(tones)}?.textContent||''`);
      for(const tone of ['F','A','C'])assert.match(chordTones,new RegExp('\\b'+tone+'\\b'),`De verwachte F-akkoordtoon ${tone} staat bij de hals.`);
      await mark(1,0,'E4');
      await mark(1,'mute');
      await chooseF();
      assert.match(await evaluate(`${query(alternatives)}.textContent`),/2(?:e|de)?\s+omkering|tweede omkering/i);
      await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
      await screenshot('aangepaste-f-greep-f-over-c.png');

      await mark(6,10,'D3');
      await until(`${query(submit)}?.disabled===true && /\\bDm\\b/.test(${query(alternatives)}?.textContent||'')`,'Dm wordt herkend maar kan niet als F-greep worden toegepast');
      await mark(6,8,'C3');
      await until(`${query(submit)}?.disabled===false`,'terug naar een geldige F-greep');
      await key('Escape',27);
      await until(`!${query(customPicker)}`,'de greep gesloten zonder keuze');
      assert.equal(await evaluate(`${query(cardAction('arrangement-grips-apply'))}.disabled`),true);
      assert.deepEqual(new Uint8Array(await fs.readFile(projectPath)),source);

      await click(customCard(0));
      await chooseF();
      await click(submit);
      await until(`!${query(customPicker)} && ${query(customCard(0))}?.getAttribute('aria-pressed')==='true'`,'de interactieve F-greep is als voorstel gekozen');
      assert.match(await evaluate(`${query('#project-state')}.textContent`),/Opgeslagen/);
      assert.deepEqual(new Uint8Array(await fs.readFile(projectPath)),source);
      await selectOption('[name="gripScope"]','part');
      await click(cardAction('arrangement-grips-apply'));
      await until(`!${query(dialogSelector)}`,'F-greep toegepast op alle gelijknamige akkoordkaarten');
      await click(action('save-project'));
      await until(`${query('#project-state')}.textContent.includes('Opgeslagen')`,'de gekozen F-greep is opgeslagen');
      const saved=parseProject(new Uint8Array(await fs.readFile(projectPath))).score;
      const [guitar]=saved.parts,chosen=guitar.chords.filter(chord=>chord.authoredGrip);
      assert.deepEqual(chosen.map(chord=>[chord.beat,chord.symbol,chord.authoredGrip.frets]),[
        [0,'F',[8,null,7,10,null,null]],[8,'F',[8,null,7,10,null,null]],
      ]);
      for(const beat of [0,8])assert.deepEqual(guitar.notes.filter(note=>note.beat===beat).map(({midi,string,fret})=>[midi,string,fret]),[[48,6,8],[57,4,7],[65,3,10]]);
      assert.deepEqual(guitar.notes.filter(note=>note.beat===4).map(({eventId,beat,duration,midi,string,fret})=>[eventId,beat,duration,midi,string,fret]),[['outside-f-grip',4,1,64,1,0]]);
      assert.deepEqual(saved.parts[1],fixture.parts[1]);
    });

    const weary=process.argv.find(item=>item.startsWith('--verify-weary-grips='))?.slice('--verify-weary-grips='.length);
    if(weary)await step('Weary Blues toont leesbare greepdiagrammen rond fret 8 in het kaartvenster en behoudt de vier partijen',async()=>{
      projectPath=path.join(output,'Weary-blues-proef.guitarist');
      const originalBytes=await fs.readFile(weary),original=parseProject(new Uint8Array(originalBytes));
      const sourceChords=original.score.parts[0].chords;
      await fs.writeFile(projectPath,originalBytes);
      await click(action('open-project'));
      await until(`${query('.workspace-title h1')}?.textContent.toLowerCase().includes('weary blues')&&Boolean(${query(bar(5))})`,'Weary Blues geopend');
      await click('#tab-chords');
      await click(action('ensemble-view'));
      await until(`!${query('#ensemble-view')}?.hidden`,'alle partijen zichtbaar achter het kaartvenster');
      await click(action('progression:cards'));
      await openGallery();
      await selectOption(neckPosition,'8');
      await until(`Boolean(${query(`${dialogSelector} [data-p-arrangement-group][open] [data-p-arrangement-grip] svg`)})&&!${query(`${dialogSelector} .progression-calculating`)}`,'greepvoorstellen rond fret 8 berekend');
      const groups=await evaluate(`[...document.querySelectorAll('[data-p-arrangement-group] > summary')].map(row=>[row.querySelector('strong').textContent,row.querySelector('small').textContent])`);
      assert.deepEqual(groups.map(([symbol])=>symbol),['Bb','F','C7','F7','G7','Cm','Edim']);
      assert.deepEqual(groups.map(([symbol,count])=>[symbol,count]),groups.map(([symbol])=>[symbol,`${sourceChords.filter(chord=>chord.symbol===symbol).length}×`]));
      assert.ok(await evaluate(`document.querySelectorAll(${JSON.stringify(`${proposedTiles} svg`)}).length>=42`));
      await assertGalleryTiles(7);
      report.diagramReadability=[await assertDiagramReadability()];
      await screenshot('weary-blues-grepen.png');
      try{
        win.setContentSize(800,680);
        await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
        report.diagramReadability.push(await assertDiagramReadability());
      }finally{win.setContentSize(1440,970);}
      await click(`${dialogSelector} [data-p-arrangement-group="0"] ${proposedTiles}[aria-pressed="false"]`);
      await click(cardAction('arrangement-grips-apply'));
      await until(`!${query(dialogSelector)}`,'Weary Blues akkoordgreep toegepast');
      assert.equal(await evaluate(`${query('#ensemble-view')}.hidden`),false,'Het overzicht van alle partijen blijft actief na het toepassen.');
      await click(action('save-project'));
      await until(`${query('#project-state')}.textContent.includes('Opgeslagen')`,'Weary Blues proefkopie opgeslagen');
      const result=parseProject(new Uint8Array(await fs.readFile(projectPath))).score;
      assert.equal(result.parts.length,4);
      assert.equal(result.parts[0].chords.filter(chord=>chord.authoredGrip).length,23);
      assert.deepEqual(result.parts.slice(1),original.score.parts.slice(1));
      const bbSpans=sourceChords.flatMap((chord,i)=>chord.symbol==='Bb'?[[chord.beat,sourceChords[i+1]?.beat??440]]:[]);
      const outsideBb=note=>!bbSpans.some(([start,end])=>overlaps(note,start,end));
      assert.deepEqual(outsideMusic(result.parts[0].notes,bbSpans),outsideMusic(original.score.parts[0].notes,bbSpans));
      assert.ok(!result.parts[0].notes.some(note=>note.harmonyRole!=='accompaniment'&&!outsideBb(note)),'De gekozen Bb-greep vervangt de bestaande noten bij elke Bb-inzet.');

      await click(action(`part-switch:${encodeURIComponent(original.partId)}`));
      await until(`${query('#ensemble-view')}?.hidden`,'terug naar het gitaarblad');
      await click(bar(9));
      await until(`Boolean(${query('#sheet .music-bar[data-measure="9"][data-selected]')})`,'maat 9 op het gitaarblad geselecteerd');
      await click(action('progression:cards'));
      await until(`${query(`${dialogSelector} .progression-scope`)}?.textContent.includes('Maat 9 · 1 maat')`,'alleen maat 9 in Kaarten');
      await click(`${dialogSelector} .progression-preferences > summary`);
      await selectOption(`${dialogSelector} [name="neckPosition"]`,'8');
      await click(cardAction('split:0:0'));
      await calculate();
      await click(cardAction('apply'));
      await until(`!${query(dialogSelector)}`,'zelfde akkoord in twee kaarten toegepast');
      await click(action('save-project'));
      await until(`${query('#project-state')}.textContent.includes('Opgeslagen')`,'gewijzigde proefkopie opgeslagen');
      const split=parseProject(new Uint8Array(await fs.readFile(projectPath))).score;
      assert.deepEqual(split.parts[0].chords.filter(chord=>chord.beat>=32&&chord.beat<36).map(chord=>[chord.beat,chord.symbol]),[[32,'C7'],[34,'C7']]);
      const outsideSplit=note=>!overlaps(note,32,36);
      assert.deepEqual(outsideMusic(split.parts[0].notes,[[32,36]]),outsideMusic(result.parts[0].notes,[[32,36]]),'De Kaarten-wijziging blijft binnen maat 9.');
      assert.ok(!split.parts[0].notes.some(note=>note.harmonyRole!=='accompaniment'&&!outsideSplit(note)));
      for(const [i,part] of original.score.parts.entries())if(i)assert.deepEqual(split.parts[i],part);
    });
    if(weary)await step('Weary Blues maten 5–28 verdelen op kwartnoten rond fret 8 en grepen blijven openen',async()=>{
      const before=parseProject(new Uint8Array(await fs.readFile(projectPath))).score;
      await click(bar(5));
      await click(bar(28),8);
      await click(action('progression:cards'));
      const scope=`${dialogSelector} .progression-scope`;
      await until(`${query(scope)}?.textContent.includes('Maat 5–28') && ${query(scope)}.textContent.includes('24 maten')`,'maten 5 tot en met 28 geopend');
      await click(`${dialogSelector} .progression-preferences > summary`);
      await selectOption(`${dialogSelector} [name="neckPosition"]`,'8');
      const division=`${dialogSelector} [name="division"]`;
      const durationOrder=await evaluate(`Array.from(${query(division)}?.options??[],node=>node.value)`);
      assert.equal(durationOrder[0],'whole','De hele noot staat als eerste bij Verdelen.');
      assert.ok(durationOrder.indexOf('half')>0&&durationOrder.indexOf('half')<durationOrder.indexOf('quarter'),'De halve noot staat vóór de kwartnoot.');
      assert.equal(await evaluate(`${query(division)}.value`),'whole');
      await selectOption(division,'quarter');
      await click(cardAction('divide'));
      const apply=cardAction('apply'),status=`${dialogSelector} .progression-status`;
      const waitForDraft=()=>until(`${query(apply)}?.disabled===false && ${query(apply)}.textContent.includes('Toepassen op')
        && !${query(`${dialogSelector} .progression-calculating`)}`,'kwartindeling kan de geselecteerde partij opnieuw inspelen');
      await waitForDraft();
      const validateSubdivision=()=>until(`document.querySelectorAll(${JSON.stringify(`${dialogSelector} [data-p-bar]`)}).length===24 &&
        Array.from(document.querySelectorAll(${JSON.stringify(`${dialogSelector} [data-p-bar]`)})).every(bar=>bar.querySelectorAll('[data-chord-card]').length===4)`,'alle 24 maten bevatten vier kwartkaarten');
      await validateSubdivision();
      assert.equal(await evaluate(`${query(status)}.classList.contains('is-error')`),false);
      assert.doesNotMatch(await evaluate(`${query(status)}.textContent`),/Geen greep voldoet|Een melodietoon past niet/i);
      await screenshot('weary-blues-5-28-kwartnoten.png');
      await openGallery();
      assert.equal(await evaluate(`${query(neckPosition)}.value`),'8','Greepvoorstellen nemen het gekozen halsgebied mee.');
      await click(cardAction('arrangement-grip:0:0'));
      assert.match(await evaluate(`${query('#project-state')}.textContent`),/Opgeslagen/,'Een gekozen greep blijft een voorstel tot de gebruiker het toepast.');
      assert.deepEqual(parseProject(new Uint8Array(await fs.readFile(projectPath))).score,before);
      await click(cardAction('arrangement-grips-back'));
      await waitForDraft();
      await validateSubdivision();
      assert.equal(await evaluate(`${query(division)}.value`),'quarter','Terug naar Kaarten behoudt de gekozen onderverdeling.');
      await click(apply);
      await until(`!${query(dialogSelector)}`,'kwartindeling toegepast');
      await click(action('save-project'));
      await until(`${query('#project-state')}.textContent.includes('Opgeslagen')`,'kwartindeling opgeslagen');
      const after=parseProject(new Uint8Array(await fs.readFile(projectPath))).score;
      assert.deepEqual(after.parts[0].chords.filter(chord=>chord.beat>=16&&chord.beat<20).map(chord=>[chord.beat,chord.symbol]),[[16,'Bb'],[17,'Bb'],[18,'Bb'],[19,'Bb']]);
      const outsideDivision=note=>!overlaps(note,16,112);
      assert.deepEqual(outsideMusic(after.parts[0].notes,[[16,112]]),outsideMusic(before.parts[0].notes,[[16,112]]));
      assert.ok(after.parts[0].notes.some(note=>!outsideDivision(note)&&note.harmonyRole==='accompaniment'));
      assert.ok(!after.parts[0].notes.some(note=>!outsideDivision(note)&&note.harmonyRole!=='accompaniment'));
      assert.deepEqual(after.parts.slice(1),before.parts.slice(1));
      await key('z',90,2);
      await until(`${query('#project-state')}.textContent.includes('Niet opgeslagen')`,'Ctrl+Z herstelde de indeling van maten 5–28');
      await click(action('save-project'));
      await until(`${query('#project-state')}.textContent.includes('Opgeslagen')`,'herstelde proefkopie opgeslagen');
      assert.deepEqual(parseProject(new Uint8Array(await fs.readFile(projectPath))).score,before);
    });
    if(weary)await step('Heel Weary Blues opent in Kaarten en een wijziging in maat 110 kan worden opgeslagen en hersteld',async()=>{
      async function savedScore(){
        await click(action('save-project'));
        await until(`${query('#project-state')}.textContent.includes('Opgeslagen')`,'proefkopie opgeslagen');
        return parseProject(new Uint8Array(await fs.readFile(projectPath))).score;
      }
      const before=parseProject(new Uint8Array(await fs.readFile(projectPath))).score;
      assert.equal(before.measures.length,110);
      const scope=`${dialogSelector} .progression-scope`;
      const measureJump=`${dialogSelector} select[name="cardMeasure"]`;
      const whole=() => until(`/\\b110 maten\\b/.test(${query(scope)}?.textContent||'') &&
        document.querySelectorAll(${JSON.stringify(`${dialogSelector} [data-p-bar]`)}).length===110 &&
        Boolean(${query(measureJump)}) && ${query(cardAction('apply'))}?.disabled===false &&
        !${query(`${dialogSelector} .progression-calculating`)}`,'alle 110 maten van de volledige gitaarpartij beschikbaar');
      const timing=report.fullPartyTiming={measures:110};
      async function time(name,limit,run){
        const started=performance.now();
        await run();
        timing[name]=Math.round(performance.now()-started);
        assert.ok(timing[name]<=limit,`${name} duurde ${timing[name]} ms (grens ${limit} ms).`);
      }

      await key('Escape',27);
      await until(`!${query('#sheet .music-bar[data-selected]')}`,'geen actieve maatselectie in het blad');
      await time('openMs',2500,async()=>{
        await click(action('progression:cards'));
        await whole();
      });
      await key('Escape',27);
      await until(`!${query(dialogSelector)}`,'volledige partij gesloten zonder wijzigingen');
      await click(bar(5));
      await click(action('progression:cards'));
      await until(`${query(scope)}?.textContent.includes('Maat 5') && !${query(measureJump)}`,'kaarten zijn eerst beperkt tot maat 5');
      await time('expandMs',2500,async()=>{
        await click(cardAction('whole-part'));
        await whole();
      });

      const lastMeasure=before.measures.at(-1);
      assert.equal(lastMeasure.start,436);
      await time('jumpMs',1800,async()=>{
        await click(measureJump);
        await key('End',35);
        await key('Enter',13);
        await until(`(() => {
          const row=${query(`${dialogSelector} [data-p-bar="109"]`)};
          if (!row || ${query(measureJump)}?.value!=='109') return false;
          const card=row.getBoundingClientRect(), pane=row.closest('.progression-body').getBoundingClientRect();
          return card.top<pane.bottom && card.bottom>pane.top;
        })()`,'maat 110 zichtbaar na springen met de maatkiezer');
      });
      const lastSymbol='[data-p-field="symbol:109:0"]',apply=cardAction('apply');
      assert.equal(await evaluate(`${query(lastSymbol)}?.value`),'Bb');
      await setInput(lastSymbol,'Dm');
      await time('prepareMs',3000,async()=>{
        await key('Enter',13);
        await until(`${query(apply)}?.disabled===false && ${query(apply)}.textContent.includes('Toepassen op') &&
          Boolean(${query(`${dialogSelector} [data-p-choice="cards"].is-selected > span`)})`,'berekend voorstel voor de wijziging in maat 110');
      });
      await screenshot('weary-blues-kaarten-maat-110.png');
      await time('applyMs',4000,async()=>{
        await click(apply);
        await until(`!${query(dialogSelector)}&&${query('#project-state')}?.textContent.includes('Niet opgeslagen')`,'gewijzigd akkoord terug op het blad');
      });
      const after=await savedScore();
      assert.deepEqual(after.measures,before.measures);
      assert.deepEqual(after.tempoMap,before.tempoMap);
      assert.deepEqual(after.parts.slice(1),before.parts.slice(1));
      const [was]=before.parts,[now]=after.parts;
      const earlier=event=>event.beat<lastMeasure.start;
      const effectiveChord=(chords,beat)=>chords.findLast(event=>event.beat<=beat)?.symbol??'N.C.';
      for(let beat=0;beat<lastMeasure.start;beat+=0.5)assert.equal(effectiveChord(now.chords,beat),effectiveChord(was.chords,beat),`De harmonie op tel ${beat} blijft gelijk.`);
      assert.ok(now.notes.filter(earlier).length>0&&now.notes.every(note=>note.harmonyRole==='accompaniment'),'Alle 110 geladen maten krijgen akkoordbegeleiding en vervangen de oorspronkelijke gitaarmelodie.');
      assert.deepEqual(now.chords.filter(event=>!earlier(event)).map(event=>[event.beat,event.symbol]),[[436,'Dm']]);
      const lastNotes=now.notes.filter(note=>!earlier(note));
      assert.ok(lastNotes.length>0&&lastNotes.every(note=>[2,5,9].includes(note.midi%12)),'In maat 110 klinkt de nieuwe Dm-greep.');
      assert.ok(lastNotes.some(note=>note.midi%12===2),'De gekozen greep bevat de grondtoon D.');

      await key('z',90,2);
      await until(`${query('#project-state')}.textContent.includes('Niet opgeslagen')`,'Ctrl+Z heeft de opgeslagen maatwijziging ongedaan gemaakt');
      assert.deepEqual(await savedScore(),before,'Ctrl+Z brengt alle vier de partijen en de oorspronkelijke slotmaat exact terug.');
    });
    await step('Walkdown blijft vindbaar vanuit de passage met vergelijking, toepassen en herstel',async()=>{
      projectPath=path.join(output,'Walkdown-variant-C.guitarist');
      const model=structuredClone(score);
      model.title='Walkdown Bb naar G';
      model.parts[0].chords.forEach((chord,index)=>{chord.symbol=['Bb','G','C','F'][index];});
      Object.assign(model.parts[1],{title:model.title,mode:'major',origin:{},rhythmUnknown:false,tempoMap:[],warnings:[]});
      await fs.writeFile(projectPath,projectBytes(model,'guitar',{...settings,family:'auto',mode:'accompaniment'},{}));
      const original=parseProject(new Uint8Array(await fs.readFile(projectPath))).score;
      await click(action('open-project'));
      await until(`${query('.workspace-title h1')}?.textContent==='Walkdown Bb naar G'`,'Bb naar G geladen');
      await click('#tab-chords');
      await click(bar(1));
      await click(bar(2),8);
      await click(action('progression:walkdowns'));
      await until(`Boolean(${query('.progression-inline [data-p-choice]:not([data-p-choice="original"])')})`,'walkdown-kandidaten in beeld');
      await click('.progression-inline [data-p-choice]:not([data-p-choice="original"])');
      await click('.progression-inline '+cardAction('compare'));
      await until(`Boolean(${query('.progression-inline [data-p-sheet] .music-bar')})`,'walkdown in de notatie');
      await click('.progression-inline '+cardAction('apply'));
      await until(`${query('#project-state')}?.textContent.includes('Niet opgeslagen')`,'walkdown is toegepast');
      await click(action('save-project'));
      await until(`${query('#project-state')}?.textContent.includes('Opgeslagen')`,'walkdown opgeslagen');
      const result=parseProject(new Uint8Array(await fs.readFile(projectPath))).score;
      assert.deepEqual(result.parts[0].notes.filter(note=>note.provenance?.method==='bounded-harmony-connection').map(note=>note.midi%12),[10,9,8,7]);
      assert.deepEqual(result.parts[1],original.parts[1]);
      await key('z',90,2);
      await click(action('save-project'));
      await until(`${query('#project-state')}?.textContent.includes('Opgeslagen')`,'herstelde route opgeslagen');
      assert.deepEqual(parseProject(new Uint8Array(await fs.readFile(projectPath))).score,original);
    });
    report.status = 'passed';
    return 0;
  } catch (error) {
    report.status = 'failed';
    report.error = error.stack;
    await screenshot('kaarten-mislukt.png').catch(() => {});
    throw error;
  } finally {
    dialog.showOpenDialog = opened;
    dialog.showSaveDialog = saved;
    if (debuggerApi.isAttached()) debuggerApi.detach();
    await saveReport();
  }
}

module.exports = { runChordCards };
