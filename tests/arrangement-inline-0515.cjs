'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { exerciseAllCompositionTools } = require('./composition-affordances.cjs');

const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const query = selector => `document.querySelector(${JSON.stringify(selector)})`;
const actionSelector = name => `[data-action=${JSON.stringify(name)}]`;
const ribbonTasks = '#ribbon-tools .ribbon-action-groups details[data-ribbon-task]';
const taskSelector = id => `${ribbonTasks}[data-ribbon-task=${JSON.stringify(id)}]`;
const inlineForm = '[data-form="composition-inline"]';
const overviewPalette = 'dialog[open].composition-palette';
const expectedTasks = {
  files: [['starten','Starten'],['partijen','Partijen'],['bron','Bron']],
  compose: [['selecteren','Selecteren'],['invoeren','Invoeren'],['toonhoogte','Toonhoogte'],['ritme','Ritme'],['binden-en-bogen','Binden en bogen'],['patronen','Patronen']],
  measures: [['maten','Maten'],['maat-toonsoort-en-tempo','Maat, toonsoort en tempo'],['markeringen','Markeringen'],['herhalen-en-springen','Herhalen en springen']],
  expression: [['dynamiek','Dynamiek'],['articulatie-en-versiering','Articulatie en versiering'],['gitaartechniek','Gitaartechniek'],['notatie-en-tekst','Notatie en tekst']],
  chords: [['kaarten-en-schema','Kaarten en schema'],['passage-voorstellen','Passage voorstellen'],['onderzoek','Onderzoek'],['akkoord-bouwen','Akkoord bouwen'],['grepen-zoeken','Grepen zoeken'],['ladders-en-functies','Ladders en functies'],['verbinden-en-moduleren','Verbinden en moduleren']],
  tempo: [['afspelen','Afspelen'],['oefenen','Oefenen'],['mixer','Mixer'],['tempo-en-metronoom','Tempo en metronoom']],
  layout: [['snelle-opmaak','Snelle opmaak'],['pagina-indeling','Pagina-indeling'],['afmetingen','Afmetingen'],['stijl-en-titel','Stijl en titel']],
  output: [['exporteren','Exporteren'],['bewaren','Bewaren'],['uitvoerbestanden','Uitvoerbestanden']],
  view: [['werkblad','Werkblad'],['werkruimte','Werkruimte']],
};

function makeScore() {
  const pitches = [60, 60, 62, 64, 64, 65, 67, 67];
  const measures = Array.from({ length: 6 }, (_, index) => ({
    start: index * 4, length: 4, numerator: 4, denominator: 4, label: String(index + 1),
  }));
  return {
    title: 'Arrangement – proefpartituur',
    key: 'C',
    tempo: 90,
    tempoMap: [{ beat: 0, bpm: 90 }],
    measures,
    parts: [{
      id: 'g', name: 'Gitaar', instrument: 'guitar', tuning: [40, 45, 50, 55, 59, 64],
      notes: measures.flatMap(bar => pitches.map((midi, index) => ({
        beat: bar.start + index / 2, midi, duration: .5, voice: '1',
      }))),
      chords: [{ beat: 4, duration: 4, symbol: 'C' }, { beat: 8, duration: 4, symbol: 'F' }],
    }],
  };
}

async function runArrangementInline({ win, app, dialog, output }) {
  const runtime = module => app.isPackaged
    ? Promise.resolve(require('./feedback-024-runtime.cjs'))
    : import(pathToFileURL(path.resolve(__dirname, '../src', `${module}.mjs`)).href);
  const { COMPOSITION_GROUPS } = await runtime('composition-tools');
  const { projectBytes } = await runtime('project');
  const score = makeScore();
  const source = path.join(output, 'arrangement-inline.guitarist');
  await fs.writeFile(source, projectBytes(score, 'g', { mode: 'original', notation: 'both' }, {}));
  const requested = process.argv.find(argument => argument.startsWith('--arrangement-ids='))?.split('=')[1].split(',');
  const requestedGroup = process.argv.find(argument => argument.startsWith('--arrangement-group='))?.split('=')[1];
  const cases = COMPOSITION_GROUPS.map(group => ({
    ...group, tools: group.tools.filter(tool => (!requested || requested.includes(tool.id)) && (!requestedGroup || requestedGroup === group.id)),
  })).filter(group => group.tools.length);
  assert.ok(cases.length, 'Kies bestaande Arrangement-gereedschappen.');

  const report = { status: 'running', version: app.getVersion(), packaged: app.isPackaged, requested: requested ?? requestedGroup ?? 'all', cases: [], groups: [], errors: [], clicks: 0 };
  const record = () => fs.writeFile(path.join(output, 'arrangement-inline-report.json'), JSON.stringify(report, null, 2) + '\n');
  const openQueue = [], saveQueue = [];
  const nativeOpen = dialog.showOpenDialog, nativeSave = dialog.showSaveDialog;
  dialog.showOpenDialog = async () => {
    assert.ok(openQueue.length, 'Open uitsluitend bestanden uit deze test.');
    return { canceled: false, filePaths: [openQueue.shift()] };
  };
  dialog.showSaveDialog = async () => {
    assert.ok(saveQueue.length, 'Sla uitsluitend testresultaten op in deze uitvoermap.');
    return { canceled: false, filePath: saveQueue.shift() };
  };
  const contents = win.webContents;
  const protocol = contents.debugger;
  const errorListener = event => {
    if (event.level === 'error' || event.level === 3) report.errors.push(event.message);
  };
  contents.on('console-message', errorListener);
  contents.setAudioMuted(true);
  contents.setBackgroundThrottling(false);
  if (!protocol.isAttached()) protocol.attach('1.3');
  await protocol.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
  const evaluate = code => contents.executeJavaScript(code, true);
  const frame = () => evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
  const compositionAreas = new Map();

  async function until(expression, description = expression, timeout = 8000) {
    const end = Date.now() + timeout;
    do {
      const result = await evaluate(expression);
      if (result) return result;
      await wait(30);
    } while (Date.now() < end);
    const detail = await evaluate(`[${query('#notice')}?.textContent,${query(inlineForm)}?.innerText,document.querySelector('dialog[open]')?.innerText].filter(Boolean).join(' / ')`);
    throw Error(`Niet bereikt: ${description}. ${detail}`);
  }

  async function click(selector, modifiers = 0) {
    const trace=process.argv.includes('--arrangement-pointer-trace')&&selector.includes('composition-tool:count-in');
    const read=trace&&`(() => {
      const node=${query(selector)},tools=document.querySelector('.workspace-tools'),r=node?.getBoundingClientRect();
      const box=r&&[r.x,r.y,r.width,r.height];
      return {box,focus:document.activeElement?.outerHTML?.slice(0,330),scroll:tools?.scrollTop,connected:node?.isConnected};
    })()`;
    const point = await until(`(() => {
      const node = ${query(selector)};
      if (!node || node.disabled || node.closest('[hidden],fieldset[disabled]')) return null;
      const point=()=>{
        const box = node.getBoundingClientRect();
        const x = Math.round(box.left + box.width / 2), y = Math.round(box.top + box.height / 2);
        return box.width && box.height && node.contains(document.elementFromPoint(x,y)) ? {x,y} : null;
      };
      const visible=point();
      if(visible)return visible;
      node.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
      return point();
    })()`, `Bedienbaar ${selector}`);
    if(trace)report.pointerTrace={point,before:await evaluate(read)};
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']){
      await protocol.sendCommand('Input.dispatchMouseEvent', { ...point, type, modifiers, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
      if(trace)report.pointerTrace[type]={
        ...await evaluate(read),
        hit:await evaluate(`document.elementFromPoint(${point.x},${point.y})?.closest('[data-action],details,form')?.outerHTML.slice(0,300)`),
      };
    }
    report.clicks++;
    await frame();
  }

  const action = (name, modifiers) => click(actionSelector(name), modifiers);
  async function ribbonAction(name) {
    const button = `${ribbonTasks} ${actionSelector(name)}`;
    const area=compositionAreas.get(name);
    if(area&&await evaluate(`${query('#tab-'+area)}?.getAttribute('aria-selected')!=='true'`))
      await click(`.ribbon-primary ${actionSelector('ribbon:'+area)}`);
    const placement = await evaluate(`(() => {
      const button=${query(button)};
      return {task:button?.closest('details[data-ribbon-task]')?.dataset.ribbonTask,
        group:button?.closest('section[data-ribbon-group]')?.dataset.ribbonGroup};
    })()`);
    assert.ok(placement.group && placement.task,`Lintactie ${name} zit in een knopgroep binnen een taak.`);
    await openTask(placement.task);
    if(name==='composition-tool:count-in'&&process.argv.includes('--arrangement-count-in-keyboard')){
      await evaluate(`${query(button)}.focus()`);
      await until(`document.activeElement===${query(button)}`,'Focus op aftelknop');
      await key('Enter');
      return;
    }
    if(name==='composition-tool:count-in'&&process.argv.includes('--arrangement-count-in-scrolled')){
      const center=await evaluate(`(() => {
        const r=document.querySelector('.workspace-tools').getBoundingClientRect();
        return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};
      })()`);
      await protocol.sendCommand('Input.dispatchMouseEvent',{type:'mouseWheel',...center,deltaX:0,deltaY:900});
      await frame();
    }
    await click(button);
  }
  async function key(value, modifiers = 0) {
    const fixed = { Tab: 9, Enter: 13, Escape: 27, ' ':32, Home: 36, End: 35, ArrowUp: 38, ArrowDown: 40 };
    const windowsVirtualKeyCode = fixed[value] ?? value.toUpperCase().charCodeAt(0);
    const code = value === ' ' ? 'Space' : value.length === 1 ? `Key${value.toUpperCase()}` : value;
    const character = value==='Enter'?'\r':value===' '?' ':null;
    for (const type of [character ? 'keyDown' : 'rawKeyDown', 'keyUp'])
      await protocol.sendCommand('Input.dispatchKeyEvent', { type, key: value, code, windowsVirtualKeyCode, modifiers,
        ...(type === 'keyDown' && character ? { text: character, unmodifiedText: character } : {}) });
    await frame();
  }

  async function fill(selector, value, commit = 'Tab') {
    await click(selector);
    if (await evaluate(`${query(selector)}.tagName==='SELECT'`)) {
      const index = await evaluate(`Array.from(${query(selector)}.options).findIndex(item => item.value===${JSON.stringify(String(value))})`);
      assert.ok(index >= 0, `${selector} biedt ${value} aan.`);
      await key('Home');
      for (let i = 0; i < index; i++) await key('ArrowDown');
      await key('Enter');
    } else {
      await key('a', 2);
      await protocol.sendCommand('Input.insertText', { text: String(value) });
      if (commit) await key(commit);
    }
    assert.equal(await evaluate(`${query(selector)}?.value`), String(value), selector);
  }

  async function open(file) {
    openQueue.push(file);
    await action('open-project');
    if (await evaluate(`Boolean(${query('dialog[open] [value="open"]')})`))
      await click('dialog[open] [value="open"]');
    await until(`!${query('dialog[open]')}&&Boolean(${query('#notice')}?.textContent.includes('Muziekstuk geopend.'))`, 'Werkmap geladen', 30000);
    assert.equal(openQueue.length, 0);
  }

  async function project(name) {
    const file = path.join(output, name);
    saveQueue.push(file);
    await key('S', 10);
    await until(`Boolean(${query('#notice')}?.textContent.includes(${JSON.stringify(name)}))`, `${name} opgeslagen`, 30000);
    assert.equal(saveQueue.length, 0);
    return JSON.parse(await fs.readFile(file, 'utf8'));
  }

  const note = index => `#sheet [data-note-id="source:${index}"][data-entry-kind="staff"]`;
  async function selectNotes(first, last) {
    await click(note(first));
    if (last !== first) await click(note(last), 8);
    await until(`${query(note(first))}?.getAttribute('aria-pressed')==='true'&&${query(note(last))}?.getAttribute('aria-pressed')==='true'`,
      `noten ${first + 1} t/m ${last + 1} geselecteerd`);
  }
  const selectMeasure = index => click(`#sheet .music-bar[data-measure="${index + 1}"] [data-select-measure]`);

  async function openTask(id) {
    const selector = taskSelector(id);
    if (!(await evaluate(`Boolean(${query(`${selector}[open]`)})`))) await click(`${selector} > summary`);
    await until(`${query(selector)}?.open`, `Taak ${id} geopend`);
  }

  async function ribbonGeometry() {
    return evaluate(`(() => {
      const viewport = document.documentElement;
      const rail = document.querySelector('.workspace-rail').getBoundingClientRect();
      const tools = document.querySelector('.workspace-tools').getBoundingClientRect();
      const sheet = document.querySelector('#music-sheet').getBoundingClientRect();
      function visibleText(button) {
        return Array.from(button.childNodes).some(child => {
          if (child.nodeType === 3) return Boolean(child.textContent.trim());
          if (child.localName === 'svg' || !child.textContent.trim()) return false;
          const box = child.getBoundingClientRect(), style = getComputedStyle(child);
          return box.width > 4 && box.height > 4 && style.visibility === 'visible' && style.clipPath === 'none';
        });
      }
      const tasks = Array.from(document.querySelectorAll(${JSON.stringify(ribbonTasks)}), task => {
        const summary = task.querySelector(':scope > summary');
        const label = summary.querySelector('.ribbon-task-name');
        const head = summary.getBoundingClientRect(), style = getComputedStyle(summary);
        const groups = Array.from(task.querySelectorAll('section[data-ribbon-group]'),group=>({id:group.dataset.ribbonGroup,role:group.getAttribute('role'),name:group.getAttribute('aria-label')}));
        return {
          id: task.dataset.ribbonTask, name: label?.textContent.trim(), accessibleName: summary.getAttribute('aria-label'), groups,
          labelWidth: label?.getBoundingClientRect().width ?? 0, icons: Array.from(summary.querySelectorAll('svg'),icon=>icon.dataset.icon),
          height: head.height, topPadding: parseFloat(style.paddingTop), bottomPadding: parseFloat(style.paddingBottom),
          topMargin: parseFloat(style.marginTop), bottomMargin: parseFloat(style.marginBottom),
          left: head.left - tools.left, open: task.open, ownWidth: head.width,
          fieldCount:task.querySelectorAll('input,select,textarea').length,
          buttons: Array.from(task.querySelectorAll('section[data-ribbon-group] button[data-action]'), button => {
            const box = button.getBoundingClientRect(), row = button.closest('.ribbon-group-content').getBoundingClientRect();
            const icon = button.querySelector('svg')?.dataset.icon ??
              (button.querySelector('.part-symbol svg') ? 'instrument' : null) ??
              (button.matches('.tempo-line-point') && button.querySelector('span[aria-hidden="true"]') ? 'tempopunt' : null);
            return { id: button.dataset.action, name: button.getAttribute('aria-label') || button.title,
              tooltip: button.title, icon, visibleText: visibleText(button), contextual:Boolean(button.closest('.ribbon-inspector-slot')),
              left: box.left - row.left, top: box.top, width: box.width };
          }),
        };
      });
      return { tasks, viewport: [innerWidth,innerHeight], overflow: viewport.scrollWidth > innerWidth + 2,
        adjacent: rail.right <= tools.left + 2 && tools.right <= sheet.left + 2 };
    })()`);
  }

  async function tool(id) {
    assert.ok(COMPOSITION_GROUPS.some(group=>group.tools.some(entry=>entry.id===id)),`Bekend Arrangement-gereedschap ${id}.`);
    await ribbonAction(`composition-tool:${id}`);
    assert.equal(await evaluate(`Boolean(${query(overviewPalette)})`), false);
  }

  async function applyDialog() {
    await click(`${inlineForm} button[value="apply"]`);
    await until(`!${query(inlineForm)}`, 'Inline bewerking bevestigd');
  }

  async function snapshot(name) {
    const capture = await contents.capturePage({ stayHidden: true, stayAwake: true });
    if (!capture.isEmpty()) await fs.writeFile(path.join(output, name), capture.toPNG());
  }

  async function step(name, work) {
    const started = Date.now();
    try {
      await work();
      report.cases.push({ name, status: 'passed', milliseconds: Date.now() - started });
    } catch (error) {
      report.cases.push({ name, status: 'failed', error: error.stack, milliseconds: Date.now() - started });
      await snapshot(`failed-${report.cases.length}.png`).catch(() => {});
      throw error;
    } finally {
      await record();
    }
  }

  async function recover(entry, trial) {
    console.error(`${entry.id}: ${trial.error.split('\n')[0]}`);
    await snapshot(`failed-tool-${entry.id}.png`).catch(() => {});
    openQueue.length = 0;
    saveQueue.length = 0;
    if (await evaluate(`Boolean(${query('dialog[open]')})`)) await key('Escape');
    const close = '#ribbon-inline-editor dialog[open] :is([data-h-action="close"],[data-action="sheet-dialog-close"])';
    if(await evaluate(`Boolean(${query(close)})`))await click(close);
    if (await evaluate(`Boolean(${query('#chord-builder')})`)) {
      await action('builder-cancel');
      if (await evaluate(`Boolean(${query('dialog[open] [value="open"]')})`))
        await click('dialog[open] [value="open"]');
    }
    await until(`!${query('dialog[open]')}&&Boolean(${query('#workspace')})`, 'Werkruimte na een gemelde testfout');
  }

  try {
    await record();
    win.setContentSize(1440, 970);
    await until(`Boolean(${query(actionSelector('open-project'))})`, 'Werkruimte bruikbaar');
    await open(source);
    await action('ribbon:compose');
    await step('Geregistreerde muziekbewerkingen zijn verdeeld over herkenbare taken', async () => {
      const layout = await evaluate(`(() => {
        const rail=document.querySelector('.workspace-rail'), tools=document.querySelector('.workspace-tools'), sheet=document.querySelector('#music-sheet');
        return {rail:rail.getBoundingClientRect().right,toolsLeft:tools.getBoundingClientRect().left,toolsRight:tools.getBoundingClientRect().right,
          sheet:sheet.getBoundingClientRect().left,tabDraggable:document.querySelector('#tab-compose').draggable,detach:!!document.querySelector('[data-action="dock-open:compose"]')};
      })()`);
      assert.ok(layout.rail <= layout.toolsLeft + 2 && layout.toolsRight <= layout.sheet + 2, JSON.stringify(layout));
      assert.equal(layout.tabDraggable, false);
      assert.equal(layout.detach, false);
      const utilityGaps = await evaluate(`(() => {
        const toolbar=document.querySelector('#ribbon-tools .ribbon-view-tools');
        const status=toolbar.querySelector('.ribbon-selection').getBoundingClientRect();
        const buttons=Array.from(toolbar.querySelectorAll('button'),node=>node.getBoundingClientRect());
        return [status.left-toolbar.getBoundingClientRect().left,...buttons.map((box,index)=>box.left-(buttons[index-1]??status).right)];
      })()`);
      assert.ok(utilityGaps.length>1&&utilityGaps.every(gap=>gap>=0&&gap<=14), 'Gereedschappen bovenin staan aaneengesloten links.');
      assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('.ribbon-primary [role="tab"] > span'),label=>{
        const box=label.getBoundingClientRect();
        const rail=label.closest('.workspace-rail').getBoundingClientRect();
        return box.width>4&&box.height>4&&box.right<=rail.right+1&&getComputedStyle(label).visibility==='visible'?label.textContent.trim():null;
      })`), ['Muziek','Noten','Maten','Uitdrukking','Akkoorden','Afspelen','Blad','Uitvoer','Weergave']);
      const commands=new Map(COMPOSITION_GROUPS.flatMap(group=>group.tools.map(entry=>[entry.id,entry])));
      const reached=new Map();
      const musicAreas=['compose','measures','expression','chords','tempo'];
      for (const area of musicAreas) {
      await action('ribbon:'+area);
      for (const [id,label] of expectedTasks[area]) {
        const taskId=`${area}:${id}`,selector=taskSelector(taskId);
        await openTask(taskId);
        const taskUi = await evaluate(`(() => {
          const task = ${query(selector)}, summary = task.querySelector(':scope > summary');
          const visibleLabel = node => Array.from(node.childNodes).some(child => {
            if (child.nodeType===3) return Boolean(child.textContent.trim());
            if (child.localName==='svg' || !child.textContent.trim()) return false;
            const r=child.getBoundingClientRect(), style=getComputedStyle(child);
            return r.width>4 && r.height>4 && style.visibility==='visible' && style.opacity!=='0';
          });
          const iconOffset = node => node.querySelector('svg')?.getBoundingClientRect().left-node.getBoundingClientRect().left;
          return {summary:{label:summary.getAttribute('aria-label'),title:summary.title,visibleLabel:visibleLabel(summary),icons:Array.from(summary.querySelectorAll('svg'),icon=>icon.dataset.icon)},
            heading:summary.querySelector('.ribbon-task-name')?.textContent.trim(),
            groups:Array.from(task.querySelectorAll('section[data-ribbon-group]'),node=>node.dataset.ribbonGroup),
            tools:Array.from(task.querySelectorAll('[data-composition-tool]'), node=>({
              id:node.dataset.compositionTool, command:node.dataset.action,label:node.getAttribute('aria-label'),title:node.title, disabled:node.disabled,
              group:node.closest('section[data-ribbon-group]')?.dataset.ribbonGroup,
              icon:node.querySelector('svg')?.dataset.icon,visibleLabel:visibleLabel(node),iconOffset:iconOffset(node)
            }))};
        })()`);
        assert.equal(taskUi.summary.label,label);
        assert.ok(taskUi.summary.title.includes(label));
        assert.equal(taskUi.heading,label);
        assert.equal(taskUi.summary.visibleLabel,true,taskId+' heeft een zichtbare taaknaam.');
        assert.deepEqual(taskUi.summary.icons,['next'],taskId+' heeft alleen een inklappijl naast de taaknaam.');
        assert.ok(taskUi.groups.length>0);
        const rendered=taskUi.tools;
        for (const row of rendered) {
          const entry=commands.get(row.id);
          assert.ok(entry,`Onbekend Arrangement-gereedschap ${row.id}.`);
          assert.ok(row.group && taskUi.groups.includes(row.group),`${row.id} heeft een eigen knopgroep.`);
          assert.ok(!reached.has(row.id),`${row.id} staat één keer in de werkbalk.`);
          reached.set(row.id,[taskId,row.group]);
          compositionAreas.set(row.command,area);
          assert.equal(row.command, entry.action);
          assert.equal(row.icon, entry.icon);
          assert.ok(row.label.includes(entry.label), row.id);
          assert.ok(row.title.includes(entry.label), row.id);
          assert.equal(row.visibleLabel, false, row.id);
          assert.ok(row.iconOffset >= 0 && row.iconOffset <= 16, row.id);
          if (['notes', 'range'].includes(entry.requires)) assert.equal(row.disabled, true, row.id);
          if (row.disabled) assert.notEqual(row.label, entry.label, `Geef een reden voor uitgeschakeld ${row.id}`);
        }
        if (id === 'toonhoogte') await snapshot('noten-toonhoogte.png');
        await click(`${selector} > summary`);
        assert.equal(await evaluate(`${query(selector)}.open`), false);
        report.groups.push({ id:taskId, groups:taskUi.groups, count:rendered.length, disabledWithoutSelection:rendered.filter(row=>row.disabled).length });
      }
      }
      assert.deepEqual([...reached.keys()].sort(),[...commands.keys()].sort(),'Alle oorspronkelijke Arrangement-acties zijn opgenomen.');
      for(const [id,area,task,group] of [
        ['insert-note','compose','invoeren','noot-of-rust'],['select-all','compose','selecteren','bereik'],['sharp-spelling','compose','toonhoogte','schrijfwijze'],
        ['retrograde','compose','patronen','omkeren-en-spiegelen'],['slur','compose','binden-en-bogen','fraseringsboog'],
        ['dynamic','expression','dynamiek','dynamiekpalet'],['bend','expression','gitaartechniek','buigen-en-tremolohendel'],
        ['staff-clef','measures','maat-toonsoort-en-tempo','sleutel'],['cards','chords','kaarten-en-schema','kaarten-openen'],
        ['repeat-start','measures','herhalen-en-springen','herhaling'],['note-text','expression','notatie-en-tekst','tekst-en-vingerzetting'],
      ])assert.deepEqual(reached.get(id),[`${area}:${task}`,`${area}:${group}`],id);
      report.layout = { ...layout, utilityGaps };
    });

    try{await step('Negen werkbalken gebruiken compacte inklapbare taken met toegankelijke knopgroepen', async () => {
      const tabs = Object.keys(expectedTasks);
      report.ribbonTabs = {};
      try {
        for (const [width,height] of [[1440,970],[800,680]]) {
          win.setContentSize(width,height);
          await frame();
          const layouts = report.ribbonTabs[width] = {};
          for (const tab of tabs) {
            await action('ribbon:'+tab);
            assert.equal(await evaluate(`${query('#ribbon-tools')}?.getAttribute('aria-labelledby')`), 'tab-'+tab);
            let geometry = await ribbonGeometry();
            assert.equal(geometry.adjacent,true,`${tab} gebruikt dezelfde werkruimtekolommen.`);
            assert.equal(geometry.overflow,false,`${tab} blijft bij ${width}px binnen de werkruimte.`);
            assert.deepEqual(geometry.tasks.map(({id,name})=>[id,name]),expectedTasks[tab].map(([id,name])=>[`${tab}:${id}`,name]),`${tab} toont de taken in de bedoelde volgorde.`);
            const initial=geometry.tasks.find(task=>task.open)??geometry.tasks[0];
            const selector=taskSelector(initial.id);
            const summary=`${selector} > summary`;
            if (!initial.open) await click(summary);
            const groupIds=geometry.tasks.flatMap(task=>task.groups.map(group=>group.id));
            assert.equal(new Set(groupIds).size,groupIds.length,`${tab} gebruikt iedere knopgroep één keer.`);
            for (const task of geometry.tasks) {
              assert.ok(task.name&&task.labelWidth>4,`${task.id} heeft een zichtbare taaknaam.`);
              assert.equal(task.accessibleName,task.name,`${task.id} heeft een leesbare naam.`);
              assert.deepEqual(task.icons,['next'],`${task.id} toont alleen de inklappijl.`);
              assert.ok(task.height>=20&&task.height<=28&&task.topPadding<=3&&task.bottomPadding<=3&&task.topMargin<=2&&task.bottomMargin<=2,
                `${task.id} gebruikt weinig verticale ruimte (hoogte ${task.height}px, padding ${task.topPadding}/${task.bottomPadding}px).`);
              assert.ok(task.left>=-1&&task.left<=10&&task.ownWidth>100,`${task.id} begint links in de werkbalkkolom.`);
              assert.ok(task.groups.length>0&&(task.buttons.length>0||task.fieldCount>0||task.id==='output:uitvoerbestanden'),`${task.id} bevat echte knopgroepen.`);
              for(const group of task.groups)assert.ok(group.id.startsWith(tab+':')&&group.role==='group'&&group.name,`${group.id} heeft een rollennaam.`);
              for(const button of task.buttons.filter(button=>!button.contextual)){
                assert.ok(button.name&&button.tooltip&&button.icon&&button.icon!=='unknown',`${tab} · ${button.id} heeft een icoon, naam en tooltip.`);
                assert.equal(button.visibleText,false,`${tab} · ${button.id} toont alleen het actie-icoon.`);
              }
            }
            geometry=await ribbonGeometry();
            const opened=geometry.tasks.find(task=>task.id===initial.id);
            const firstButton=opened.buttons.find(button=>button.width>0);
            if(firstButton)assert.ok(firstButton.left>=0&&firstButton.left<=14,`${initial.id} lijnt de acties links uit.`);
            if(width===1440)await snapshot(tab==='files'?'werkmap-taken.png':`lint-${tab}.png`);
            await click(summary);
            await until(`${query(selector)}?.open===false`,`${initial.name} sluit met de muis`);
            assert.equal(await evaluate(`(() => {
              const content = ${query(`${selector} > .ribbon-task-groups`)};
              return Array.from(content.querySelectorAll('button[data-action]')).some(button => button.checkVisibility());
            })()`),false,`${initial.name} verbergt de acties na inklappen.`);
            assert.equal(await evaluate(`document.activeElement===${query(summary)}`),true,`${initial.name} behoudt de toetsenbordfocus.`);
            await key('Enter');
            await until(`${query(selector)}?.open===true`,`${initial.name} opent met Enter`);
            await key(' ');
            await until(`${query(selector)}?.open===false`,`${initial.name} sluit met Spatie`);
            assert.equal(await evaluate(`${query('#transport-play')}?.disabled`),false,'Spatie op een groepsnaam start de muziek niet.');
            await key(' ');
            await until(`${query(selector)}?.open===true`,`${initial.name} opent opnieuw met Spatie`);
            await action('ribbon:'+(tab==='view'?'files':'view'));
            await action('ribbon:'+tab);
            assert.equal(await evaluate(`${query(selector)}?.open`),true,`${initial.name} onthoudt zijn toestand na het wisselen van werkbalk.`);
            layouts[tab]={viewport:geometry.viewport,tasks:geometry.tasks.map(({id,name,height,topPadding,bottomPadding,open,groups,buttons})=>({id,name,height,topPadding,bottomPadding,open,groups:groups.length,actions:buttons.length}))};
          }
        }
      } finally {
        win.setContentSize(1440,970);
        await frame();
      }
      await action('ribbon:view');
      const outline = `${query('.workspace-body')}.hasAttribute('data-outline-open')`;
      const before = await evaluate(outline);
      await ribbonAction('toggle-outline');
      assert.equal(await evaluate(outline),!before,'Een echte actie in de nieuwe Beeld-groep opent de structuur.');
      await ribbonAction('toggle-outline');
      assert.equal(await evaluate(outline),before);
      await action('ribbon:compose');
    });}catch(error){await recover({id:'ribbon-tabs'},{error:error.stack});}

    try{await step('Opmaak en Gitaar openen hun werkbediening in het lint', async () => {
      async function inlineEditor(selector) {
        await until(`Boolean(${query(`#ribbon-inline-editor > ${selector}`)})`, 'Bediening in de lintkolom');
        return evaluate(`(() => {
          const editor=${query(`#ribbon-inline-editor > ${selector}`)};
          const box=editor.getBoundingClientRect(), tools=editor.closest('.workspace-tools').getBoundingClientRect();
          return !editor.matches(':modal')&&box.width>100&&box.left>=tools.left-1&&box.right<=tools.right+1;
        })()`);
      }
      await action('ribbon:layout');
      await ribbonAction('sheet-dialog:dimensions');
      assert.equal(await inlineEditor('#sheet-dialog[open]'),true,'Afmetingen opent naast het muziekblad.');
      await snapshot('lint-opmaak-afmetingen.png');
      await action('ribbon:chords');
      await until(`!${query('#sheet-dialog[open]')}`, 'De vorige linteditor sluit na de tabwissel');

      await ribbonAction('harmony-group:all');
      assert.equal(await inlineEditor('dialog.harmony-palette[open]'),true,'Akkoordonderzoek is vindbaar in het lint.');
      await click('#ribbon-inline-editor .harmony-palette[open] [data-harmony-tool="scales"]');
      assert.equal(await inlineEditor('dialog.harmony-dialog[open]'),true,'Ook de gekozen toonladderbediening staat in het lint.');
      await until(`!${query('#ribbon-inline-editor .harmony-palette[open]')}`,'Slechts één werkpaneel tegelijk');
      assert.equal(await evaluate(`Boolean(document.activeElement?.closest('#ribbon-inline-editor .harmony-dialog[open]'))`),true,'De gekozen linteditor neemt de toetsenbordfocus over.');
      await key('Escape');
      await until(`!${query('#ribbon-inline-editor dialog[open]')}`, 'De Gitaar-editor sluit met Escape');
      await action('ribbon:compose');
    });}catch(error){await recover({id:'ribbon-inline-editors'},{error:error.stack});}

    await step('Lint inklappen geeft ruimte aan het blad en uitklappen herstelt de bediening', async () => {
      const width = `${query('#music-sheet')}.getBoundingClientRect().width`;
      const extended = await evaluate(width);
      const button = query(actionSelector('toggle-ribbon'));
      await action('toggle-ribbon');
      assert.equal(await evaluate(`${button}.getAttribute('aria-expanded')`), 'false');
      assert.ok(await evaluate(width) > extended + 100);
      await action('toggle-ribbon');
      assert.equal(await evaluate(`${button}.getAttribute('aria-expanded')`), 'true');
      assert.ok(Math.abs(await evaluate(width) - extended) <= 2);
    });

    await step('Een open taak blijft open bij een nieuwe selectie; inline Annuleren past niets toe', async () => {
      await openTask('compose:toonhoogte');
      await selectNotes(0, 1);
      assert.equal(await evaluate(`${query(taskSelector('compose:toonhoogte'))}.open`), true);
      await tool('transpose-custom');
      assert.equal(await evaluate(`${query(inlineForm)}?.closest('.workspace-tools')!==null`), true);
      await fill(`${inlineForm} [name="semitones"]`, '8');
      assert.equal(await evaluate('Boolean(document.querySelector("dialog[open]"))'), false);
      await action('composition-inline-close');
      assert.equal(await evaluate(`Boolean(${query(inlineForm)})`), false);
      const saved = await project('annuleren.guitarist');
      assert.deepEqual(saved.score.parts[0].notes, score.parts[0].notes);
    });

    try{await step('Invoerknoppen maken en verwijderen noten en openen hun uitgebreide editor', async () => {
      const blank = structuredClone(score);
      blank.parts[0].notes = [];
      blank.parts[0].chords = [];
      blank.parts[0].composed = true;
      const blankFile = path.join(output, 'leeg-blad.guitarist');
      await fs.writeFile(blankFile, projectBytes(blank, 'g', { mode: 'original', notation: 'both' }, {}));
      await open(blankFile);
      await action('ribbon:compose');
      await openTask('compose:invoeren');
      await click('#sheet .music-bar[data-measure="1"] svg[data-entry-surface="staff"]');
      await ribbonAction('entry-add');
      await until(`Boolean(${query('#sheet [data-note-id]')})`, 'Noot aangemaakt met de invoerknop');
      await ribbonAction('entry-delete');
      await until(`!${query('#sheet [data-note-id]')}`, 'De verwijderknop heeft de aangemaakte noot verwijderd');
      await key('Escape');
      await action('ribbon:chords');
      await ribbonAction('composer-open');
      await until(`Boolean(${query('#chord-builder')})`, 'Kaarten voor maten en akkoorden geopend');
      await action('builder-cancel');
      await until(`Boolean(${query('#workspace')})`, 'Terug van de kaarteditor');
      await ribbonAction('manual-score-entry');
      const editor = inlineForm;
      await until(`Boolean(${query(`${editor} [name="manualNotes"]`)})`, 'Handmatige noteninvoer staat in het lint');
      assert.equal(await evaluate('Boolean(document.querySelector("dialog[open]"))'), false);
      await fill(`${editor} [name="manualNotes"]`, '1 | 0:C4/1 1:E4/0.5 | 0:C | sectionName=Intro');
      await click(`${editor} [data-manual-preview]`);
      await until(`Boolean(${query(`${editor} .manual-entry-preview:not([hidden]) .paper`)})`, 'Voorbeeld bevat gegraveerde noten');
      await click(`${editor} button[value="apply"]`);
      await until(`!${query(editor)}&&Boolean(${query('#sheet [data-note-id]')})`, 'Handmatige noten staan op het blad');
      const saved = await project('invoer.guitarist');
      assert.equal(saved.score.parts[0].notes.length, 2);
      assert.equal(saved.score.parts[0].chords[0].symbol, 'C');
    });}catch(error){await recover({id:'entry'}, {error:error.stack});}

    await step('Slagwerk toont de eigen invoerbediening bij Speeltechniek en aanslag',async()=>{
      const drums=structuredClone(score);
      drums.title='Arrangement – slagwerkproef';
      drums.parts=[{id:'d',name:'Slagwerk',instrument:'drums',notes:[{beat:0,duration:.5,midi:38,unpitched:true,displayStep:'C',displayOctave:5}],chords:[]}];
      const file=path.join(output,'slagwerk-navigation.guitarist');
      await fs.writeFile(file,projectBytes(drums,'d',{mode:'original',notation:'staff'},{}));
      await open(file);
      await action('ribbon:compose');
      const group=`${taskSelector('compose:invoeren')} section[data-ribbon-group="compose:slagwerk"]`;
      await openTask('compose:invoeren');
      const assign=`${group} ${actionSelector('entry-drum-assign')}`;
      assert.equal(await evaluate(`${query(assign)}?.disabled`),true,'De toewijzing vraagt eerst een nootselectie.');
      await selectNotes(0,0);
      await openTask('compose:invoeren');
      await fill(`${group} [name="entryDrumPitch"]`,'42');
      await ribbonAction('entry-drum-assign');
      const saved=await project('slagwerk-hihat.guitarist');
      const {arrangeScore}=await runtime('arrangement');
      assert.equal(arrangeScore(saved.score,saved.partId,saved.settings).part.notes[0].midi,42);
      await action('ribbon:chords');
      await openTask('chords:onderzoek');
      assert.equal(await evaluate(`${query('section[data-ribbon-group="chords:starten"] [data-action="part-add"]')}?.disabled`),false,'Een niet-gitaarpartij heeft een bruikbare doorgang naar instrument toevoegen.');
      await open(source);
      await action('ribbon:compose');
      assert.equal(await evaluate(`Boolean(${query('section[data-ribbon-group="compose:slagwerk"]')})`),false,'Een gitaarpartij heeft geen slagwerkbediening.');
    });

    try{await step('Bij een vervangend akkoord kan Origineel de passage nog steeds volledig behouden', async () => {
      await open(source);
      await action('ribbon:compose');
      await selectMeasure(1);
      await tool('cards');
      const panel = 'dialog.progression-dialog[open]:modal';
      const original = `${panel} [data-p-choice="original"]`;
      const apply = `${panel} [data-p-action="apply"]`;
      const symbol = `${panel} [data-p-field="symbol:0:0"]`;
      await until(`Boolean(${query(symbol)})&&!${query(`${panel} .progression-calculating`)}`, 'Akkoordkaarten geopend');
      assert.equal(await evaluate(`Boolean(${query('.progression-inline')})`),false,'Arrangement toont de kaarten in een apart venster.');
      await click(original);
      await fill(symbol, 'Dm7', 'Enter');
      await until(`${query(apply)}?.disabled===false&&${query(apply)}.textContent.includes('Voorstel toepassen')`, 'Dm7 kan ook met een dissonante bronnoot worden toegepast');
      assert.match(await evaluate(`${query(`${panel} .progression-status`)}.textContent`),/(?:vervang|overschrijv).{0,64}(?:noten|melodie)|(?:noten|melodie).{0,64}(?:vervang|overschrijv)/i);
      assert.equal(await evaluate(`${query(original)}?.getAttribute('aria-pressed')`), 'false');
      assert.equal(await evaluate(`${query(symbol)}?.value`), 'Dm7');
      await click(original);
      assert.match(await evaluate(`${query(apply)}?.textContent`), /Origineel behouden/);
      await click(apply);
      await until(`!${query(panel)}`, 'Het expliciete behoud sluit de kaarteditor');
      const saved = await project('origineel-akkoord-behouden.guitarist');
      assert.deepEqual(saved.score.parts[0].chords, score.parts[0].chords);
      assert.deepEqual(saved.score.parts[0].notes, score.parts[0].notes);
    });}catch(error){await recover({id:'original-card'}, {error:error.stack});}

    await exerciseAllCompositionTools({
      groups: cases, fixture: score, output, runtime, open, project, selectNotes, selectMeasure, tool, action, click, fill, key, evaluate, until,
      applyDialog, step, report, record, inlineForm, recover,
    });
    assert.deepEqual(report.cases.filter(row=>row.status==='failed').map(row=>row.name),[]);
    assert.deepEqual(report.errors, []);
    report.status = 'passed';
    return 0;
  } catch (error) {
    report.status = 'failed';
    report.failure = error.stack;
    console.error(error);
    return 1;
  } finally {
    dialog.showOpenDialog = nativeOpen;
    dialog.showSaveDialog = nativeSave;
    contents.off('console-message', errorListener);
    if (protocol.isAttached()) protocol.detach();
    await record();
  }
}

module.exports = { runArrangementInline };
