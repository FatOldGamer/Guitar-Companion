'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { controls, fixture } = require('./audit-d9.cjs');

const genres = ['standaard', 'akoestisch', 'klassiek', 'blues', 'jazz'];
const cases = [
  { index: 'A', rock: 'A#', normal: 'Bb', chords: ['A#','E#','F##m','D#'], expected: ['B♭','F','Gm','E♭'] },
  { index: 'D', rock: 'D#', normal: 'Eb', chords: ['D#','A#','B#m','G#'], expected: ['E♭','B♭','Cm','A♭'] },
  { index: 'G', rock: 'G#', normal: 'Ab', chords: ['G#','D#','E#m','C#'], expected: ['A♭','E♭','Fm','D♭'] },
];
const keyLabel = (key) => key.replaceAll('#', '♯').replaceAll('b', '♭') + ' groot';

function project(name, startGenre, key, chordNames) {
  const saved = fixture();
  saved.score.title = 'Proef · ' + name;
  saved.score.projectGenre = startGenre;
  saved.score.key = key;
  saved.score.measures[0].key = key;
  saved.score.measures[4].key = 'F';
  const [guitar, trumpet] = saved.score.parts;
  guitar.chords = chordNames.map((symbol,index) => ({ symbol, beat:index*4 }));
  trumpet.key = 'D#';
  trumpet.measures = saved.score.measures.map((bar) => ({ ...bar }));
  trumpet.measures[0].key = 'G#';
  trumpet.measures[4].key = 'A#';
  trumpet.notationTransposition = 'b-flat';
  trumpet.notes = [{midi:60,beat:0,duration:1}];
  trumpet.chords = [{symbol:'E#m',beat:0},{symbol:'E#',beat:16}];
  saved.partStates = { trumpet:{settings:{targetKey:'G#'},practice:{bpm:110}} };
  return saved;
}

async function load(c, dialog, filename, music) {
  await fs.writeFile(filename, JSON.stringify(music));
  dialog.showOpenDialog = async () => ({ canceled:false, filePaths:[filename] });
  const current = `document.querySelector('.workspace-title h1')?.textContent === ${JSON.stringify(music.score.title)}`;
  const choice = 'dialog[open] button[value="open"]';
  await c.key('o','KeyO',2);
  await c.until(`(${current}) || Boolean(${c.get(choice)})`, 'Testproject laden');
  if (await c.read(`Boolean(${c.get(choice)})`)) await c.click(choice);
  await c.until(current, 'Testproject geladen');
}

async function switchGenre(c, genre) {
  await c.click(c.actions('d5-settings'));
  await c.click(`dialog[open] [data-project-genre="${genre}"]`);
  await c.until(`document.documentElement.dataset.genre === ${JSON.stringify(genre)}`, 'Genre is toegepast');
  await c.click('dialog[open] [value="cancel"]');
}

async function snapshot(c, name) {
  await c.click(c.actions('station:chords'));
  const result = await c.read(`({
    genre:document.documentElement.dataset.genre,
    title:document.querySelector('.d5-key-chip')?.textContent.trim(),
    paper:document.querySelector('#sheet .paper-head')?.dataset.projectKey,
    chords:[...document.querySelectorAll('.d5-chord-cell strong')].map(node=>node.textContent.trim()),
    parts:[...document.querySelectorAll('#part-tabs [role="tab"]')].map(node=>node.textContent.trim()),
  })`);
  await c.screenshot(name);
  return result;
}

async function assertKeyPicker(c, key) {
  await c.click(c.actions('station:write'));
  await c.click('#sheet [data-select-measure="0"]');
  const action = c.actions('composition-tool:key');
  if (await c.read(`Boolean(${c.get(action)}?.getClientRects().length)`)) await c.click(action);
  else {
    await c.click('.d5-palette-trigger');
    const search = c.get('[data-c-global-query]');
    await c.until(`Boolean(${search})`, 'Zoek een opdracht');
    await c.read(`${search}.value='toonsoort';${search}.dispatchEvent(new Event('input',{bubbles:true}));true`);
    await c.click('[data-command-action="composition-tool:key"]');
  }
  const menu = '[data-inline-kind="key"] select[name="key"]';
  await c.until(`Boolean(${c.get(menu)})`, 'Toonsoortkeuze opent');
  const selected = await c.read(`({value:${c.get(menu)}.value,label:${c.get(menu)}.selectedOptions[0].label})`);
  assert.equal(selected.value, key);
  await c.click('[data-inline-kind="key"] [data-action="composition-inline-close"]');
  return selected;
}

async function checkSwitch(c, { name, genre, key, chords }) {
  await switchGenre(c, genre);
  const result = await snapshot(c, name);
  assert.equal(result.title, keyLabel(key));
  assert.equal(result.paper, result.title);
  assert.deepEqual(result.chords, chords);
  assert.deepEqual(result.parts, ['Gitaar', 'Trompet']);
  return { ...result, picker: await assertKeyPicker(c, key) };
}

async function assertPersisted(c, filename, original, item) {
  const save = '.workspace-top-actions [data-action="save-project"]';
  await c.click(save);
  await c.until('document.querySelector("#notice")?.textContent.includes("Bewaard")', 'De testkopie is opgeslagen');
  const stored = JSON.parse(await fs.readFile(filename,'utf8'));
  assert.equal(stored.score.key,item.normal);
  assert.equal(stored.score.measures[0].key,item.normal);
  assert.equal(stored.score.measures[4].key,'F');
  assert.deepEqual(stored.score.parts[1].measures.filter(bar=>bar.key).map(bar=>bar.key), ['Ab','Bb']);
  assert.equal(stored.partStates.trumpet.settings.targetKey,'Ab');
  assert.equal(stored.partStates.trumpet.practice.bpm,110);
  assert.equal(stored.score.parts[1].notationTransposition,'b-flat');
  assert.deepEqual(stored.score.parts.map(part=>part.notes.map(note=>note.midi)), original.score.parts.map(part=>part.notes.map(note=>note.midi)));
  const sourceTrumpet=original.score.parts[1],savedTrumpet=stored.score.parts[1];
  const expectedWrittenKeys={Ab:'Bb',Bb:'C'};
  const trumpetChanges=savedTrumpet.measures.flatMap((bar,index)=>bar.key?[{
    measure:index+1,sourceConcertKey:sourceTrumpet.measures[index].key,
    savedConcertKey:bar.key,expectedWrittenKey:expectedWrittenKeys[bar.key],
  }]:[]);
  return {keys:[stored.score.key,stored.score.measures[4].key],trumpet:trumpetChanges.map(change=>change.savedConcertKey),
    trumpetChanges,notationTransposition:savedTrumpet.notationTransposition,midiPreserved:true};
}

async function runAuditD30Genre({ win, app, dialog, output }) {
  const c = controls(win, output);
  const originalOpen = dialog.showOpenDialog;
  const report = { version:app.getVersion(), packaged:app.isPackaged, visible:win.isVisible(), cases:[], status:'running' };
  try {
    c.wc.debugger.attach('1.3');
    await c.wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled:true });
    await c.until('Boolean(document.querySelector("#workspace"))', 'Werkruimte start');
    if (process.argv.includes('--visible-tool-windows')) {
      win.show();
      await c.frame();
      assert.equal(report.visible=win.isVisible(),true);
    }
    for (const item of cases) for (const genre of genres) {
      const name = `${item.index}-naar-${genre}`;
      report.current = name;
      const original = project(name,'rock',item.rock,item.chords);
      const file = path.join(output,name+'.guitarist');
      await load(c,dialog,file,original);
      const result = await checkSwitch(c,{name,genre,key:item.normal,chords:item.expected});
      report.cases.push({ name, from:keyLabel(item.rock), ...result });
      if (genre==='standaard') {
        await c.click(c.actions('undo'));
        const undo = await snapshot(c,`${item.index}-ongedaan`);
        assert.equal(undo.title,keyLabel(item.rock));
        await c.click(c.actions('redo'));
        const redo = await snapshot(c,`${item.index}-opnieuw`);
        assert.equal(redo.title,keyLabel(item.normal));
        report.cases.at(-1).persisted = await assertPersisted(c,file,original,item);
      }
    }
    report.current='omgekeerd';
    const original = project('omgekeerd','standaard','Bb',['Bb','F','Gm','Eb']);
    await load(c,dialog,path.join(output,'omgekeerd.guitarist'),original);
    report.cases.push({name:'omgekeerd',from:'B♭ groot',...(await checkSwitch(c,{name:'B-mol-naar-rock',genre:'rock',key:'A#',chords:['A♯','F','Gm','D♯']}))});
    delete report.current;
    report.status='passed';
  } catch (error) {
    report.status='failed';
    report.error=error.stack;
    await c.screenshot('fout').catch(()=>{});
    throw error;
  } finally {
    dialog.showOpenDialog=originalOpen;
    if (c.wc.debugger.isAttached()) c.wc.debugger.detach();
    await fs.writeFile(path.join(output,'d30-genrewissels.json'),JSON.stringify(report,null,2));
  }
}

module.exports = { runAuditD30Genre };
