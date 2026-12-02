'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { controls, fixture } = require('./audit-d9.cjs');
const { applyKey, setRock } = require('./audit-op7-op8.cjs');

const staff = '#sheet [data-entry-kind="staff"][data-entry-note-id]';
const theory = 'dialog.score-theory-dialog[open]';
const asTyped = (value) => value.replaceAll('♯', '#').replaceAll('𝄪', '##');
const explanation = 'Kruisen staan bij de noten.';

async function chordFunctions(c, name, key) {
  await c.click(c.actions('station:chords'));
  await c.click(c.actions('d5-chord:select:0'));
  const lists = await c.read(`(() => {
    const read = selector => [...document.querySelectorAll(selector)].map(card => [
      card.querySelector('strong').textContent.trim(), card.querySelector('small').textContent.trim(),
      card.dataset.harmonyRole,
    ]);
    return { key: document.querySelector('.d5-key-chip')?.innerText, schema: read('.d5-chord-cell'), next: read('.d5-chord-next') };
  })()`);
  await c.screenshot(name);
  assert.equal(lists.key, key);
  return lists;
}

function assertFunctions(lists, tonic, fourth) {
  assert.deepEqual(lists.schema, [
    [tonic, 'I · T', 'T'], ['F', 'V · D', 'D'], ['Gm', 'vi · T', 'T'], [fourth, 'IV · S', 'S'], ['C7', 'II7 · S', 'S'],
  ]);
  const shown = new Map(lists.schema.map(([symbol, label, role]) => [symbol, [label, role]]));
  const overlap = lists.next.filter(([symbol]) => shown.has(symbol));
  assert.ok(overlap.length >= 2, 'Het schema en het zijpaneel tonen minstens twee gedeelde harmonieën.');
  for (const [symbol, label, role] of overlap) assert.deepEqual([label, role], shown.get(symbol), symbol);
}

async function checkAccidentals(c, root) {
  await c.click(c.actions('station:write'));
  const result = await c.read(`(() => {
    const bar=document.querySelector('#sheet [data-measure-index="0"]');
    const notes=[...bar.querySelectorAll(${JSON.stringify(staff.replace('#sheet ',''))})].map(node=>[
      Number(node.dataset.entryMidi),node.dataset.entryBeat, node.getAttribute('aria-label'),
      node.querySelectorAll('path').length,
    ]);
    return {
      hint:document.querySelector('#sheet [data-rock-accidentals-hint]')?.innerText,
      signature:bar.dataset.keySignature,
      printedSignature:!!bar.querySelector('.vf-keysignature'),
      notes,
    };
  })()`);
  assert.equal(result.hint, explanation);
  assert.equal(result.signature, 'C');
  assert.equal(result.printedSignature, false);
  assert.deepEqual(result.notes.map(([midi]) => midi), [58, 58, 60, 67]);
  assert.deepEqual(
    result.notes.map(([, , label]) => asTyped(label).toLowerCase().match(/[a-g]#{1,2} \d+/u)?.[0]),
    ['a# 4', 'a# 4', 'b# 4', 'f## 5'],
  );
  assert.ok(result.notes.every(([, , , paths]) => paths >= 2), 'Ook de herhaalde noot heeft een gegraveerd voorteken.');
  await c.screenshot(`rock-${root}-blad`);
  await c.click(`${staff}[data-entry-midi="67"]`);
  await c.click('#c-score-tools [data-action="score-theory"]');
  await c.until(`Boolean(${c.get(theory)})`, 'Theorie opent');
  const learning = await c.read(`(() => {
    const dialog=document.querySelector('${theory}');
    return {title:dialog.querySelector('.score-theory-dialog-entry strong').innerText,
      hint:dialog.querySelector('[data-rock-accidentals-hint]')?.innerText,
      scale:[...dialog.querySelectorAll('.score-theory-tones > span')].map(node=>node.lastChild.textContent.trim())};
  })()`);
  assert.equal(asTyped(learning.title), 'F##5');
  assert.equal(learning.hint, explanation);
  assert.ok(learning.scale.map(asTyped).includes('F##'));
  await c.screenshot(`rock-${root}-theorie`);
  await c.click(`${theory} footer [data-theory-close]`);
  return { ...result, learning };
}

async function exportRockPdf(c, dialog, output) {
  await c.click(c.actions('station:output'));
  const file=path.join(output,'rock-A-sharp.pdf');
  dialog.showSaveDialog=async()=>({canceled:false,filePath:file});
  await c.click('#tool-panel [data-action="export-dialog:pdf"]');
  const save='dialog[open] [data-output-save]:not(:disabled)';
  await c.until(`Boolean(${c.get(save)})`,'PDF-voorvertoning gereed');
  assert.equal(await c.read(`${c.get('[data-output-all]')}.textContent`), 'Alle pagina’s (2)');
  await c.screenshot('rock-A-uitvoer');
  await c.click('[data-output-page=next]');
  await c.until(`Boolean(${c.get('[data-output-image] canvas[aria-label="Voorvertoning van PDF-pagina 2"]')})`, 'Laatste PDF-pagina verschijnt');
  await c.screenshot('rock-A-uitvoer-laatste');
  await c.click(save);
  for(let tries=0; tries<200; tries++){
    const bytes=await fs.readFile(file).catch(()=>null);
    if(bytes){
      assert.equal(bytes.subarray(0,4).toString(),'%PDF');
      return { file:path.basename(file), bytes:bytes.length, previewPages:2 };
    }
    await delay(50);
  }
  throw Error('PDF is niet opgeslagen · '+await c.read('document.querySelector("[data-output-status],#notice")?.textContent'));
}

async function runAuditD29Harmony({ win, app, dialog, output }) {
  const c = controls(win, output);
  const originalOpen = dialog.showOpenDialog, originalSave=dialog.showSaveDialog;
  const report = { version: app.getVersion(), packaged: app.isPackaged, visible: win.isVisible(), status: 'running' };
  const source = fixture();
  source.score.title = 'Proef · Harmonische functies';
  const prototype=source.score.parts[0].notes;
  source.score.parts[0].notes=[
    ...[58,58,60,67].map((midi,beat)=>({midi,beat,duration:1,string:[3,3,2,1][beat],fret:[3,3,1,3][beat]})),
    ...prototype.slice(1,-1),
    { ...prototype.at(-1), midi:78, string:1, fret:14 },
  ];
  const file = path.join(output, 'harmonische-functies.guitarist');
  try {
    await fs.writeFile(file, JSON.stringify(source));
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    c.wc.debugger.attach('1.3');
    await c.wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
    await c.until('Boolean(document.querySelector("#workspace"))', 'Werkruimte start');
    if (process.argv.includes('--visible-tool-windows')) {
      win.show();
      await c.frame();
      assert.equal(report.visible = win.isVisible(), true);
    }
    await c.key('o', 'KeyO', 2);
    await c.until(`document.querySelector('.workspace-title h1')?.textContent === ${JSON.stringify(source.score.title)}`, 'Werkmap laden');
    report.standard = await chordFunctions(c, 'standaard-akkoorden', 'B♭ groot');
    await setRock(c);
    await applyKey(c, 'A#', 'Toonsoort is nu A♯ groot.');
    report.rock = await chordFunctions(c, 'rock-akkoorden', 'A♯ groot');
    assertFunctions(report.standard, 'B♭', 'E♭');
    assertFunctions(report.rock, 'A♯', 'D♯');
    report.accidentals={};
    for (const root of ['A','D','G']) {
      if(root!=='A')await applyKey(c,`${root}#`,`Toonsoort is nu ${root}♯ groot.`);
      report.accidentals[`${root}#`]=await checkAccidentals(c,root);
    }
    await applyKey(c,'A#','Toonsoort is nu A♯ groot.');
    report.pdf=await exportRockPdf(c,dialog,output);
    report.status = 'passed';
  } catch (error) {
    report.status = 'failed';
    report.error = error.stack;
    await c.screenshot('fout').catch(() => {});
    throw error;
  } finally {
    dialog.showOpenDialog = originalOpen;
    dialog.showSaveDialog = originalSave;
    if (c.wc.debugger.isAttached()) c.wc.debugger.detach();
    await fs.writeFile(path.join(output, 'rock-akkoorden.json'), JSON.stringify(report, null, 2));
  }
}

module.exports = { runAuditD29Harmony };
