'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { installEpipeGuards } = require('../desktop/log-stream-errors.cjs');

installEpipeGuards([process.stdout, process.stderr]);

const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const query = selector => `document.querySelector(${JSON.stringify(selector)})`;
const actionSelector = action => `[data-action=${JSON.stringify(action)}]`;
const rail = '.workspace-rail';
const side = '#practice-side-panel';
const editor = '#edit-side-panel';
const clickButton = `.transport-bar ${actionSelector('tempo-click')}`;
const preview = '#practice-next-system:not([hidden])';
const stage = '#paper-view:not([hidden]), #ensemble-view:not([hidden])';
const practiceButton = `.transport-bar ${actionSelector('ribbon:practice')}`;
const mixerButton = `.transport-bar ${actionSelector('mixer-toggle')}`;
const measureControl = measure => `#sheet .music-bar[data-measure="${measure}"] [data-select-measure]`;
const visible = selector => `(() => {
  const item = ${query(selector)};
  return Boolean(item && !item.closest('[hidden]') && item.getBoundingClientRect().width && item.getBoundingClientRect().height);
})()`;

function makeFixture() {
  const bars = 16;
  const tempo = 240;
  const chordNames = ['C', 'Am', 'F', 'G7'];
  const measures = Array.from({ length: bars }, (_, index) => ({
    start: index * 4, length: 4, numerator: 4, denominator: 4, label: String(index + 1),
  }));
  const score = {
    title: 'Oefenwerkruimte · vier akkoorden', composer: 'Eigen proefstuk', key: 'C', tempo, measures,
    parts: [
      { id: 'guitar', name: 'Nylongitaar', instrument: 'guitar', program: 24, tuning: [40, 45, 50, 55, 59, 64],
        notes: [], chords: measures.map(({ start }, index) => ({ beat: start, duration: 4, symbol: chordNames[index % chordNames.length] })) },
      { id: 'brass', name: 'Tenortrombone', instrument: 'other', program: 57, clef: 'bass',
        notes: measures.map(({ start }, index) => ({ midi: index % 2 ? 50 : 48, beat: start, duration: 3.75 })), chords: [] },
    ],
  };
  return {
    score,
    settings: { mode: 'accompaniment', notation: 'both', showChords: true, measuresPerLine: 4, fitPages: 0, systemGap: 24, staffHeight: 118 },
    practice: { mode: 'score', firstMeasure: 1, lastMeasure: bars, bpm: tempo, followTempo: false, tempoPercent: 100,
      click: true, backing: true, loops: 1, countInBars: 0, listen: false, instrumentProgram: 24 },
  };
}

async function runPracticeSideWorkspace({ win, app, dialog, output: providedOutput }) {
  const configuredOutput = process.argv.find(argument => argument.startsWith('--smoke-out='))?.slice(12);
  const output = providedOutput ?? configuredOutput ?? await fs.mkdtemp(path.join(os.tmpdir(), 'guitarist-side-practice-'));
  await fs.mkdir(output, { recursive: true });
  if (process.argv.includes('--expect-packaged')) assert.equal(app.isPackaged, true);

  const report = { status: 'running', version: app.getVersion(), packaged: app.isPackaged, cases: [], clicks: [], keys: [], errors: [], screenshots: [], viewports: {} };
  const reportPath = path.join(output, 'practice-side-workspace-report.json');
  const record = () => fs.writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
  const originalOpen = dialog.showOpenDialog;
  const queue = [];
  dialog.showOpenDialog = async () => {
    assert.ok(queue.length, 'Alleen een testbestand uit de aparte uitvoermap mag worden geopend.');
    return { canceled: false, filePaths: [queue.shift()] };
  };

  const contents = win.webContents;
  const onConsole = event => {
    if (event.level === 'error' || event.level === 3) report.errors.push(event.message);
  };
  contents.on('console-message', onConsole);
  contents.setBackgroundThrottling(false);
  contents.setAudioMuted(true);
  const protocol = contents.debugger;
  if (!protocol.isAttached()) protocol.attach('1.3');
  await protocol.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
  const evaluate = source => contents.executeJavaScript(source, true);
  const frame = () => evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');

  async function until(expression, description, timeout = 12000) {
    const deadline = Date.now() + timeout;
    do {
      const value = await evaluate(expression);
      if (value) return value;
      await sleep(25);
    } while (Date.now() < deadline);
    const status = await evaluate(`${query('#transport-position')}?.textContent ?? document.body.innerText.slice(-350)`);
    throw Error(`${description} niet bereikt. Afspeelstatus: ${status}`);
  }

  async function click(selector) {
    const task=await evaluate(`${query(selector)}?.closest('.ribbon-task-groups')?.closest('details[data-ribbon-task]:not([open])')?.dataset.ribbonTask`);
    if(task)await click(`details[data-ribbon-task=${JSON.stringify(task)}] > summary`);
    const point = await until(`(() => {
      const item = ${query(selector)};
      if (!item || item.disabled || item.closest('[hidden],fieldset[disabled]')) return null;
      item.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
      const bounds = item.getBoundingClientRect();
      const x = Math.round(bounds.left + bounds.width / 2), y = Math.round(bounds.top + bounds.height / 2);
      return item.contains(document.elementFromPoint(x,y)) ? {x,y} : null;
    })()`, `Zichtbaar en aanklikbaar ${selector}`);
    for (const [type, buttons] of [['mouseMoved', 0], ['mousePressed', 1], ['mouseReleased', 0]]) {
      await protocol.sendCommand('Input.dispatchMouseEvent', { type, ...point, button: buttons || type === 'mouseReleased' ? 'left' : 'none', buttons, clickCount: 1 });
    }
    report.clicks.push({ selector, ...point });
    await frame();
  }

  async function key(value, modifiers = 0) {
    const codes = { ArrowUp: 38, ArrowDown: 40, Home: 36, End: 35, Enter: 13, Escape: 27, Delete: 46, Tab: 9, a: 65 };
    const code = value === 'a' ? 'KeyA' : value;
    const keypress = { key: value, code, windowsVirtualKeyCode: codes[value], modifiers };
    await protocol.sendCommand('Input.dispatchKeyEvent', { type: value === 'Enter' ? 'keyDown' : 'rawKeyDown', ...keypress,
      ...(value === 'Enter' ? { text: '\r', unmodifiedText: '\r' } : {}) });
    await protocol.sendCommand('Input.dispatchKeyEvent', { type: 'keyUp', ...keypress });
    report.keys.push({ value, modifiers });
    await frame();
  }

  async function setNumber(selector, value) {
    await click(selector);
    await key('a', 2);
    await protocol.sendCommand('Input.insertText', { text: String(value) });
    await key('Enter');
    assert.equal(Number(await evaluate(`${query(selector)}?.value`)), value);
  }

  async function screenshot(name) {
    await evaluate('document.fonts.ready.then(() => true)');
    await frame();
    const capture = await contents.capturePage({ stayHidden: true, stayAwake: true });
    assert.ok(!capture.isEmpty());
    const bytes = capture.toPNG();
    await fs.writeFile(path.join(output, `${name}.png`), bytes);
    report.screenshots.push({ file: `${name}.png`, ...capture.getSize(), sha256: createHash('sha256').update(bytes).digest('hex') });
  }

  async function step(name, run) {
    const started = Date.now();
    try {
      await run();
      report.cases.push({ name, status: 'passed', milliseconds: Date.now() - started });
    } catch (error) {
      report.cases.push({ name, status: 'failed', error: error.stack ?? String(error) });
      await screenshot(`mislukt-${report.cases.length}`).catch(() => {});
      throw error;
    } finally {
      await record();
    }
  }

  async function geometry() {
    return evaluate(`(() => {
      const describe = selector => {
        const element = document.querySelector(selector);
        if (!element || element.closest('[hidden]')) return null;
        const {left,top,right,bottom,width,height} = element.getBoundingClientRect();
        return width > 0 && height > 0 ? {left,top,right,bottom,width,height} : null;
      };
      return {
        viewport: {width:innerWidth,height:innerHeight}, music: describe('#music-sheet'),
        scoreScroll: describe(${JSON.stringify(stage)}), rail: describe(${JSON.stringify(rail)}),
        tools: describe('.workspace-tools'), side: describe(${JSON.stringify(side)}),
        transport: describe('.transport-bar'), play: describe('#transport-play'),
        overflow: document.documentElement.scrollWidth > innerWidth + 2,
        scoreSystems: Array.from(document.querySelectorAll('#sheet .music-line'), line => ({
          first: Number(line.querySelector('.music-bar')?.dataset.measure),
          top: line.getBoundingClientRect().top, bottom: line.getBoundingClientRect().bottom,
        })),
      };
    })()`);
  }

  function assertGeometry(positions, editing) {
    const { viewport, rail: left, music, scoreScroll, tools, side: practice, play, overflow } = positions;
    assert.ok(left && music && scoreScroll && play, 'Rail, blad en Spelen zijn zichtbaar.');
    assert.equal(overflow, false, 'Geen horizontale overloop van de hele werkruimte.');
    assert.ok(left.right <= music.left + 2, 'Het bedieningslint staat links buiten het blad.');
    if (editing) {
      assert.ok(tools, 'Gereedschappen van de actieve linttab zijn zichtbaar.');
      assert.ok(tools.right <= music.left + 2, 'Bewerkingsinstellingen staan links buiten het blad.');
    }
    if (practice) assert.ok(practice.right <= music.left + 2, 'Oefeninstellingen en mixer staan links buiten het blad.');
    assert.ok(play.left >= 0 && play.right <= viewport.width + 2 && play.bottom <= viewport.height + 2,
      'Spelen blijft helemaal binnen het venster.');
    assert.ok(scoreScroll.height >= viewport.height * .45, `Hoogte van het blad: ${scoreScroll.height}px bij ${viewport.height}px.`);
    assert.ok(scoreScroll.width >= 270, 'Het blad heeft ruimte voor het hele huidige systeem ontdaan van overliggende bediening.');
  }

  async function openFixture(filename,title='vier akkoorden',systems=3) {
    await until(`Boolean(${query(actionSelector('open-project'))})`, 'Lokale werkruimte');
    queue.push(filename);
    await click(actionSelector('open-project'));
    if(await evaluate(`Boolean(${query('dialog[open] [value="open"]')})`))await click('dialog[open] [value="open"]');
    await until(`${query('.workspace-title h1')}?.textContent.includes(${JSON.stringify(title)}) && !${query('dialog[open]')} && document.querySelectorAll('#sheet .music-line').length >= ${systems}`, 'Eigen oefenstuk met verschillende muzieksystemen');
    assert.equal(queue.length, 0);
  }

  async function selectZoom(value) {
    const choices = await evaluate(`Array.from(${query('#zoom')}.options, option => option.value)`);
    assert.ok(choices.includes(value));
    await click('#zoom');
    await key('Home');
    for (let position = 0; position < choices.indexOf(value); position++) await key('ArrowDown');
    await key('Enter');
    assert.equal(await evaluate(`${query('#zoom')}.value`), value);
  }

  async function watchPlayback() {
    await evaluate(`(() => {
      window.sidePracticeObserver?.disconnect();
      window.sidePracticeChecks = [];
      const collect = () => {
        const notation = document.querySelector('#sheet .music-bar[data-playing]');
        if (!notation) return;
        const line = document.querySelector('#sheet .music-line[data-playback-next]');
        const viewport = document.querySelector(${JSON.stringify(stage)}).getBoundingClientRect();
        const cursor = notation.querySelector('.score-playhead')?.getBoundingClientRect();
        const currentLine = notation.closest('.music-line')?.getBoundingClientRect();
        const nextLine = line?.getBoundingClientRect();
        const row = { measure: Number(notation.dataset.measure),
          nextSystem: Number(line?.querySelector('.music-bar')?.dataset.measure) || null,
          preview: Boolean(document.querySelector(${JSON.stringify(preview)})?.getClientRects().length),
          cursorInView: Boolean(cursor && cursor.left >= viewport.left && cursor.left < viewport.right && cursor.top < viewport.bottom && cursor.bottom > viewport.top),
          bothSystemsVisible: Boolean(currentLine && nextLine && currentLine.top >= viewport.top - 2 && nextLine.bottom <= viewport.bottom + 2) };
        const previous = window.sidePracticeChecks.at(-1);
        if (JSON.stringify(row) !== JSON.stringify(previous)) window.sidePracticeChecks.push(row);
      };
      window.sidePracticeObserver = new MutationObserver(collect);
      window.sidePracticeObserver.observe(document.querySelector('#workspace'), {
        subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:['data-playing','data-playback-next','hidden'],
      });
      window.sidePracticeOriginalClock ??= window.AudioContext;
      const AudioContext = window.sidePracticeOriginalClock;
      window.AudioContext = class extends AudioContext {
        constructor(...argumentsList){super(...argumentsList);window.sidePracticeClock=this;}
      };
    })()`);
  }

  async function playbackCase(name, { expectPreview }) {
    const playback = report.viewports[name];
    await watchPlayback();
    await click('#transport-play');
    await until(`window.sidePracticeClock?.state === 'running' && window.sidePracticeChecks.some(row => row.measure === 1)`,
      'Eerste maat op de echte afspeelklok', 45000);
    const playing = await geometry();
    assertGeometry(playing, false);
    assert.equal(await evaluate(visible(editor)), false, 'Tijdens afspelen zonder instellingenpaneel benut het blad de beschikbare ruimte.');
    assert.equal(await evaluate(`Boolean(${query('#practice-cues,[data-current-chord],[data-next-chord]')})`), false, 'De losse akkoordkaartjes zijn verwijderd.');
    assert.equal(playing.tools, null, 'De kolom van de gereedschappen houdt geen lege strook bezet.');
    assert.ok(playing.scoreScroll.width > playback.editor.scoreScroll.width + 100, 'Tijdens afspelen is het blad substantieel breder dan tijdens bewerken.');
    playback.playing = playing;

    await click('#transport-pause');
    await until(`window.sidePracticeClock?.state === 'suspended'`, 'Afspeelklok gepauzeerd');
    const paused = `({ time: sidePracticeClock.currentTime,
      measure: ${query('#sheet .music-bar[data-playing]')}?.dataset.measure,
      cursor: ${query('#sheet .score-playhead')}?.style.transform })`;
    const before = await evaluate(paused);
    await sleep(360);
    assert.deepEqual(await evaluate(paused), before, 'Audioklok, maat en notenlijn blijven op hun plek tijdens pauze.');
    playback.paused = before;
    await screenshot(`${name}-pauze`);
    if (!expectPreview) {
      await click(mixerButton);
      await until(visible(`${side} [data-mixer-row="guitar"]`), 'De mixer blijft bereikbaar tijdens pauze');
      assertGeometry(await geometry(), false);
      assert.equal(await evaluate('sidePracticeClock.currentTime'), before.time);
      assert.equal(await evaluate(`${query('#sheet .music-bar[data-playing]')}?.dataset.measure`), before.measure, 'De huidige maat blijft behouden met de mixer open.');
      await click(mixerButton);
    }

    await click('#transport-pause');
    await until(`window.sidePracticeClock?.state === 'running' && sidePracticeClock.currentTime > ${before.time}`, 'Dezelfde audioklok hervat');
    if (expectPreview) {
      await until(visible(preview), 'Voorvertoning van de volgende regel op het kleine scherm');
      assert.equal(await evaluate(`${query(`${preview} .practice-next-score`)}.inert`), true, 'De voorvertoning is geen tweede bewerkbaar blad.');
      playback.previewGeometry = await evaluate(`(() => {
        const panel = ${query(preview)};
        const content = panel.querySelector('.practice-next-score');
        const copy = content.firstElementChild;
        const measure = document.querySelector('#sheet .music-bar[data-playing]');
        const following = document.querySelector('#sheet .music-line[data-playback-next]');
        const dimensions = node => {
          if (!node) return null;
          const {width,height} = node.getBoundingClientRect();
          return {width,height};
        };
        return {panel:dimensions(panel), content:dimensions(content), copy:dimensions(copy),
          music:dimensions(copy.querySelector('.music-line')), current:dimensions(measure?.closest('.music-line')),
          following:dimensions(following), scoreScroll:dimensions(document.querySelector(${JSON.stringify(stage)})),
          scale:getComputedStyle(copy).getPropertyValue('--preview-scale').trim(),
          currentMeasure:Number(measure?.dataset.measure),
          measures:Array.from(copy.querySelectorAll('.music-bar'), bar => Number(bar.dataset.measure)),
          nextMeasures:Array.from(following?.querySelectorAll('.music-bar') ?? [], bar => Number(bar.dataset.measure))};
      })()`);
      assert.deepEqual(playback.previewGeometry.measures, playback.previewGeometry.nextMeasures, 'De voorvertoning bevat alle maten van de volgende regel.');
      await screenshot(`${name}-volgende-regel`);
    } else {
      await until(`window.sidePracticeChecks.some(row=>row.bothSystemsVisible && !row.preview)`, 'Huidige en aangekondigde regel tegelijk volledig leesbaar');
      await screenshot(`${name}-beide-regels-in-beeld`);
    }
    await until(`window.sidePracticeChecks.some(row => row.measure === 5)`, 'De afspeellijn volgt de overgang naar het volgende muzieksysteem');
    const observed = await evaluate('window.sidePracticeChecks');
    playback.measureUpdates = observed;
    const expected = [1,2,3,4,5];
    const allStates = expected.map(measure => {
      const found = observed.findIndex(row => row.measure === measure);
      assert.ok(found >= 0, `De maatindicator bereikt maat ${measure}.`);
      return found;
    });
    assert.ok(allStates.every((index, position) => position === 0 || index > allStates[position-1]), 'De maten verschijnen in afspeelvolgorde.');
    for (const measure of expected) {
      assert.ok(observed.some(row => row.measure === measure && row.cursorInView), `De afspeellijn is in maat ${measure} werkelijk in beeld.`);
    }
    const secondSystem = playback.editor.scoreSystems[1].first;
    const markedNext = observed.find(row => row.nextSystem === secondSystem && row.measure < secondSystem);
    assert.ok(markedNext, 'De volgende gedrukte regel krijgt tijdens de vorige regel data-playback-next.');
    if (expectPreview) assert.ok(observed.some(row => row.preview && row.measure < secondSystem), 'De voorvertoning wordt vóór de regelovergang getoond.');

    if(!expectPreview){
      playback.liveControlStart=await evaluate(`({time:sidePracticeClock.currentTime,position:${query('#transport-position')}.textContent,range:${query('.transport-range')}?.textContent})`);
      await click(practiceButton);
      const backing=`${side} [name="backing"]`,metronome=`${side} [name="click"]`;
      assert.equal(await evaluate(`${query(backing)}?.disabled`),true,'Hoorbare partij is alleen voor de volgende afspeelbeurt instelbaar.');
      await click(metronome);
      await until(`${query(clickButton)}.getAttribute('aria-pressed')==='false'&&${query('#transport-beats')}.hidden`,'Metronoom en pulsindicatie meteen uit tijdens het afspelen');
      await click(clickButton);
      await until(`${query(clickButton)}.getAttribute('aria-pressed')==='true'&&${query(metronome)}.checked&&!${query('#transport-beats')}.hidden`,'Metronoom en pulsindicatie meteen terug zonder afspelen te onderbreken');
      assert.equal(await evaluate('sidePracticeClock.state'),'running',await evaluate(`(${query('#notice')}?.textContent??'')+' '+(${query('#transport-position')}?.textContent??'')`));
      await click(practiceButton);
      await click(`${rail} ${actionSelector('ribbon:tempo')}`);
      const tempoMetronome='[data-form="tempo-settings"] [name="click"]';
      await click(tempoMetronome);
      await until(`${query(clickButton)}.getAttribute('aria-pressed')==='false'&&${query('#transport-beats')}.hidden`,'Ook de Metronoom in het tempolint schakelt onmiddellijk om');
      await click(tempoMetronome);
      await until(`${query(clickButton)}.getAttribute('aria-pressed')==='true'&&${query(tempoMetronome)}.checked&&!${query('#transport-beats')}.hidden`,'De tempobediening zet de metronoom en pulsindicatie weer aan');
      assert.equal(await evaluate('sidePracticeClock.state'),'running','De tempobediening onderbreekt de audioklok niet.');
    }
    await click('#transport-stop');
    await until(`window.sidePracticeClock?.state === 'closed' && !${query('#sheet [data-playing],#sheet [data-playback-next]')} && !${visible(preview)}`,
      'Stop sluit de audioklok en ruimt afspeelaanwijzingen op');
    await until(visible(editor), 'Bewerkgereedschap terug na Stop');
    await evaluate('window.sidePracticeObserver?.disconnect()');
  }

  try {
    await record();
    const { projectBytes } = app.isPackaged ? require('./feedback-024-runtime.cjs') :
      await import(pathToFileURL(path.resolve(__dirname, '../src/project.mjs')).href);
    const { score, settings, practice } = makeFixture();
    const filename = path.join(output, 'Oefenwerkruimte-akkoorden.guitarist');
    await fs.writeFile(filename, projectBytes(score, 'guitar', settings, practice));

    for (const [width, height] of [[1440, 970], [780, 620]]) {
      const name = `${width}x${height}`;
      const compact = width === 780;
      win.setContentSize(width, height);
      await until(`Math.abs(innerWidth - ${width}) <= 2 && Math.abs(innerHeight - ${height}) <= 2`, `Werkelijke viewport ${name}`);
      if (!compact) await openFixture(filename);
      report.viewports[name] = {};

      await step(`${name} · lint, gereedschap, instellingen en mixer links naast de muziek`, async () => {
        const arrangement = `${rail} ${actionSelector('ribbon:compose')}`;
        const guitar = `${rail} ${actionSelector('ribbon:chords')}`;
        await click(arrangement);
        const orientation = await evaluate(`${query(arrangement)}.closest('[role=tablist]').getAttribute('aria-orientation')`);
        assert.equal(orientation, 'vertical');
        const tabIcons = await evaluate(`Array.from(document.querySelectorAll('${rail} [role=tab]'), tab => {
          const icon = tab.querySelector('svg');
          const bounds = icon?.getBoundingClientRect();
          const label = tab.querySelector(':scope > span');
          const labelBounds = label?.getBoundingClientRect(), tabBounds = tab.getBoundingClientRect();
          return {label:label?.textContent,width:bounds?.width??0,height:bounds?.height??0,
            labelVisible:Boolean(labelBounds?.width&&labelBounds.height&&labelBounds.left>=tabBounds.left&&labelBounds.right<=tabBounds.right)};
        })`);
        assert.ok(tabIcons.length >= 6 && tabIcons.every(icon => icon.width >= 16 && icon.height >= 16),
          'Ieder lint houdt een herkenbaar icoon: ' + JSON.stringify(tabIcons));
        assert.deepEqual(tabIcons.map(tab=>tab.label),['Werkmap','Arrangement','Gitaar','Afspelen','Blad','Beeld']);
        assert.ok(tabIcons.every(tab=>tab.labelVisible),'Alle lintnamen blijven ook op een klein scherm volledig zichtbaar.');
        report.viewports[name].tabIcons = tabIcons;
        await key('ArrowDown');
        await until(`${query(guitar)}?.getAttribute('aria-selected') === 'true' && document.activeElement === ${query(guitar)}`, 'Pijl omlaag selecteert Gitaar');
        await key('ArrowUp');
        await until(`${query(arrangement)}?.getAttribute('aria-selected') === 'true' && document.activeElement === ${query(arrangement)}`, 'Pijl omhoog herstelt Arrangement');
        const viewport = report.viewports[name];
        viewport.editor = await geometry();
        assertGeometry(viewport.editor, true);

        await click(`${rail} ${actionSelector('ribbon:tempo')}`);
        const tempo = await evaluate(`(() => {
          const widthOf = selector => document.querySelector(selector).getBoundingClientRect().width;
          const plot = document.querySelector('.tempo-line-plot').getBoundingClientRect();
          const controls = document.querySelector('.tempo-edit-controls').getBoundingClientRect();
          return {plotWidth:plot.width,toolWidth:widthOf('#tool-panel'),below:controls.top>plot.bottom};
        })()`);
        assert.ok(tempo.plotWidth>tempo.toolWidth*.65&&tempo.below,'De tempografiek gebruikt de breedte van het zijpaneel en staat boven de tempowisselingen.');
        viewport.tempo = tempo;
        const speed='[name="transportTempoPercent"]',bpm='[name="transportBpm"]';
        await setNumber(bpm,192);
        await setNumber(speed,76);
        if(!compact){
          await click(arrangement);
          if(!await evaluate(`${query('[data-ribbon-task="compose:form"]')}?.open`))await click('[data-ribbon-task="compose:form"] > summary');
          await click(actionSelector('composition-tool:tempo-percent'));
          const speedForm='[data-form="composition-inline"][data-inline-kind="tempo-percent"]';
          await click(`${speedForm} [name="tempoPercent"]`);
          await key('a',2);
          await protocol.sendCommand('Input.insertText',{text:'100'});
          await click(`${speedForm} [value="apply"]`);
          assert.equal(await evaluate(`Number(${query(bpm)}.value)`),192,'De oefensnelheid 100% behoudt het eigen tempo.');
          assert.equal(await evaluate(`Number(${query(speed)}.value)`),100);
          await click(`${rail} ${actionSelector('ribbon:tempo')}`);
          assert.equal(await evaluate(`${query('[data-form="tempo-settings"] [name="followTempo"]')}.checked`),false);
        }
        await click(actionSelector('tempo-original'));
        assert.equal(await evaluate(`Number(${query(bpm)}.value)`),240,'Oorspronkelijke snelheid herstelt het tempo van het blad.');
        assert.equal(await evaluate(`Number(${query(speed)}.value)`),100,'Oorspronkelijke snelheid herstelt het volledige tempo.');
        assert.equal(await evaluate(`${query('[data-form="tempo-settings"] [name="followTempo"]')}.checked`),true,'Oorspronkelijke snelheid volgt het tempo van het blad.');
        await click(arrangement);

        await click(practiceButton);
        const firstMeasure = `${side} [name="firstMeasure"]`;
        const lastMeasure = `${side} [name="lastMeasure"]`;
        await until(visible(firstMeasure), 'Oefeninstellingen staan in het zijpaneel');
        viewport.sideSettings = await geometry();
        assertGeometry(viewport.sideSettings, false);
        assert.ok(viewport.sideSettings.side);
        await click(measureControl(1));
        await setNumber(firstMeasure, 1);
        await setNumber(lastMeasure, 16);
        await screenshot(`${name}-maatkeuze-naast-oefenen`);

        const mixerRow = `${side} [data-mixer-row="brass"]`;
        if (!await evaluate(visible(mixerRow))) await click(mixerButton);
        await until(visible(mixerRow), 'Mixer staat in hetzelfde zijpaneel');
        const rows = await evaluate(`Array.from(document.querySelectorAll('${side} [data-mixer-row]'), row => row.dataset.mixerRow)`);
        assert.deepEqual(rows, ['guitar', 'brass']);
        const mute = `${mixerRow} ${actionSelector('mix-mute:brass')}`;
        await click(mute);
        assert.equal(await evaluate(`${query(mute)}.getAttribute('aria-pressed')`), 'true');
        await click(mute);
        assert.equal(await evaluate(`${query(mute)}.getAttribute('aria-pressed')`), 'false');
        viewport.sideMixer = await geometry();
        assertGeometry(viewport.sideMixer, false);
        if (await evaluate(`${query(mixerButton)}?.getAttribute('aria-expanded') === 'true'`)) await click(mixerButton);
        if (await evaluate(`${query(practiceButton)}?.getAttribute('aria-expanded') === 'true'`)) await click(practiceButton);
        await until(visible(editor), 'Zijpaneel sluiten brengt bewerkgereedschap terug');
      });

      await step(`${name} · de afspeelmaat, volgende regel en echte afspeelklok`, async () => {
        if (compact) await selectZoom('large');
        await playbackCase(name, { expectPreview: compact });
      });
    }
    await step('Selectie per type, exact vanaf een noot afspelen, akkoordlus en noten in één keer aanpassen',async()=>{
      win.setContentSize(1440,970);
      const editScore=structuredClone(score);
      editScore.title='Muzikale selecties';
      editScore.measures=editScore.measures.slice(0,3);
      editScore.measures[0].text='Break na het eerste akkoord';
      editScore.parts[0].notes=[
        {midi:60,beat:.75,duration:.5},{midi:64,beat:2.25,duration:.5},
        {midi:65,beat:5.5,duration:.5},{midi:67,beat:8,duration:1},
      ];
      editScore.parts[0].chords=[
        {beat:0,symbol:'C'},{beat:1,symbol:'Am'},{beat:2,symbol:'F'},{beat:3,symbol:'G7'},
        {beat:4,symbol:'F'},{beat:8,symbol:'G7'},
      ];
      editScore.parts[1].notes=editScore.parts[1].notes.slice(0,3);
      const file=path.join(output,'Muzikale selecties.guitarist');
      await fs.writeFile(file,projectBytes(editScore,'guitar',{...settings,mode:'original',notation:'staff',measuresPerLine:1},{...practice,lastMeasure:3}));
      await openFixture(file,'Muzikale selecties',2);
      await selectZoom('fit');
      assert.equal(await evaluate('Boolean(document.querySelector("#playback-scope"))'),false);
      const rect=await evaluate(`(() => {
        const bar=document.querySelector('#sheet [data-measure="1"]'), area=document.querySelector('#paper-view');
        bar.scrollIntoView({block:'center',inline:'nearest'});
        const score=area.getBoundingClientRect(),r=bar.getBoundingClientRect();
        return {x:Math.round(Math.max(score.left+2,r.left+1)),y:Math.round(Math.max(score.top+2,r.top+1)),
          endX:Math.round(Math.min(score.right-18,r.right-1)),endY:Math.round(Math.min(score.bottom-2,r.bottom-1))};
      })()`);
      await protocol.sendCommand('Input.dispatchMouseEvent',{type:'mousePressed',x:rect.x,y:rect.y,button:'left',buttons:1,clickCount:1});
      await protocol.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',x:rect.endX,y:rect.endY,button:'left',buttons:1});
      await protocol.sendCommand('Input.dispatchMouseEvent',{type:'mouseReleased',x:rect.endX,y:rect.endY,button:'left',buttons:0,clickCount:1});
      const pressed=selector=>`document.querySelectorAll(${JSON.stringify(`#sheet ${selector}[aria-pressed=true]`)}).length`;
      await until(`${pressed('[data-chord-beat]')}===4`,'Vier akkoorden winnen de gemengde sleepselectie');
      assert.equal(await evaluate(pressed('[data-note-id]')),0);
      assert.equal(await evaluate(pressed('[data-select-text]')),0);

      await click('#transport-play');
      await until(`${query('#transport-position')}.textContent.includes('ronde 3')`,'Meerdere akkoorden blijven doorlopen na ronde twee',45000);
      assert.ok(await evaluate(`${query('#transport-position')}.textContent.includes('Maat 1')`));
      await click('#transport-stop');
      await key('Escape');
      assert.equal(await evaluate(pressed('[data-chord-beat]')),0);

      await click('#sheet [data-measure="2"] [data-note-id][data-entry-kind="staff"]');
      await click('#transport-play');
      await until(`${query('#transport-position')}.textContent.includes('Maat 2 · tel 2')`,'Afspelen start midden in maat twee',45000);
      await until(`${query('#transport-position')}.textContent.includes('Maat 3')`,'Eén noot speelt door naar de laatste maat');
      await until(`!${query('#transport-play')}.disabled`,'Eén noot speelt eenmaal tot het einde');

      const pitchList=await evaluate(`Array.from(document.querySelectorAll('#sheet [data-note-id][data-entry-kind="staff"]'),node=>Number(node.dataset.entryMidi))`);
      await click(`${rail} ${actionSelector('ribbon:compose')}`);
      await key('a',2);
      await until(`${pressed('[data-note-id]')}===${pitchList.length}`,'Ctrl+A markeert alle noten van de actieve partij');
      assert.equal(await evaluate('document.getSelection().toString()'),'');
      await key('ArrowUp');
      let notes=await evaluate(`Array.from(document.querySelectorAll('#sheet [data-note-id][data-entry-kind="staff"]'),node=>Number(node.dataset.entryMidi))`);
      assert.deepEqual(notes,pitchList.map((midi,index)=>midi+(index===1?1:2)));
      await key('ArrowDown');
      notes=await evaluate(`Array.from(document.querySelectorAll('#sheet [data-note-id][data-entry-kind="staff"]'),node=>Number(node.dataset.entryMidi))`);
      assert.deepEqual(notes,pitchList);
      await key('Delete');
      assert.equal(await evaluate('document.querySelectorAll("#sheet [data-note-id]").length'),0);
      assert.equal(await evaluate('document.querySelectorAll("#sheet [data-chord-beat]").length'),6);
    });
    assert.deepEqual(report.errors, [], 'Geen consolefouten in de renderer.');
    report.status = 'passed';
    return 0;
  } catch (error) {
    report.status = 'failed';
    report.failure = error.stack ?? String(error);
    throw error;
  } finally {
    await evaluate(`window.sidePracticeObserver?.disconnect();
      if (window.sidePracticeOriginalClock) window.AudioContext = window.sidePracticeOriginalClock;`).catch(() => {});
    contents.off('console-message', onConsole);
    if (protocol.isAttached()) protocol.detach();
    dialog.showOpenDialog = originalOpen;
    await record();
    console.log(`${report.status} practice-side-workspace ${reportPath}`);
  }
}

module.exports = { runPracticeSideWorkspace };

if (require.main === module && !process.versions.electron) {
  const { spawn } = require('node:child_process');
  const child = spawn(require('electron'), [path.resolve(__dirname, '..'), '--self-test', '--accept-practice-side-workspace', ...process.argv.slice(2)],
    { stdio: 'inherit', windowsHide: true });
  const timeout = setTimeout(() => child.kill(), 180000);
  child.once('error', error => { clearTimeout(timeout); console.error(error); process.exitCode = 1; });
  child.once('exit', code => { clearTimeout(timeout); process.exitCode = code ?? 1; });
}
