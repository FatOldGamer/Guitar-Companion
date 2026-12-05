'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { controls } = require('./audit-d9.cjs');
const { clickAt, saveEditorProject } = require('./audit-note-insertion.cjs');
const { installPlaybackCapture } = require('./multitrack-playback.cjs');

const title = 'Proef · Eigen instrumenten en klanken';
const dialogSelector = 'dialog.modal[open]';
const tab = (c, id) => `#part-tabs ${c.actions(`part-switch:${encodeURIComponent(id)}`)}`;
const current = (c) => c.get('#part-tabs [role=tab][aria-selected=true]');
const mixer = '#tool-panel .d5-practice-mixer';
const mixerRow = (id) => `${mixer} [data-mixer-row="${encodeURIComponent(id)}"]`;

const variants = [
  { query: 'guitar banjo', type: 'guitar-banjo-sx', bank: 'guitar-banjo-sx', clef: 'treble', label: /gitaarbanjo/iu },
  { query: 'traingel', type: 'triangle', bank: 'triangle', clef: 'percussion', label: /triangel/iu },
  { query: 'cornet', type: 'cornet-bb', clef: 'treble', label: /kornet in bes/iu },
];

function fixture() {
  const measures = Array.from({ length: 4 }, (_, index) => ({
    start: 4 * index,
    length: 4,
    numerator: 4,
    denominator: 4,
    label: String(index + 1),
  }));
  const notes = measures.map(({ start }) => ({ beat: start, duration: 1, midi: 69, velocity: 88 }));
  return {
    kind: 'guitarist-companion',
    version: 1,
    partId: 'original-guitar',
    settings: { notation: 'staff', mode: 'original' },
    practice: {
      mode: 'score',
      bpm: 120,
      firstMeasure: 1,
      lastMeasure: 4,
      backing: true,
      click: false,
      loops: 1,
      countInBars: 0,
    },
    score: {
      title,
      measures,
      tempo: 120,
      key: 'C',
      mode: 'major',
      parts: [
        {
          id: 'original-guitar',
          name: 'Klassieke gitaar',
          instrument: 'guitar',
          instrumentType: 'classical-nylon-guitar',
          program: 24,
          tuning: [40, 45, 50, 55, 59, 64],
          notes,
          chords: [],
        },
      ],
    },
  };
}

async function openProject(c) {
  await c.click(c.actions('d5-project-menu'));
  await c.click('dialog[open] [value=open-project]');
  await c.until(
    `!${c.get('#busy-strip')} && !${c.get('dialog[open]')} && ${c.get('.workspace-title h1')}?.textContent===${JSON.stringify(title)}`,
    'Het instrumentenproefstuk is geopend',
  );
}

async function addInstrument(c, variant) {
  const previous = await c.read(`${current(c)}?.dataset.action`);
  await clickAt(c, c.actions('part-add'));
  const search = `${dialogSelector} [name=partInstrumentSearch]`;
  await c.until(`Boolean(${c.get(search)}?.checkVisibility())`, 'Instrument zoeken in nieuwe partij');
  await clickAt(c, search);
  await c.wc.debugger.sendCommand('Input.insertText', { text: variant.query });
  await c.frame();
  const fields = await c.read(`(() => {
    const form=document.querySelector('${dialogSelector} form'), select=form.elements.partProgram;
    return {selected:select.value,name:select.selectedOptions[0]?.textContent,
      clef:form.querySelector('[data-clef-visual]').getAttribute('aria-label'),
      recording:form.querySelector('#gc-instrument-recording').textContent};
  })()`);
  assert.equal(fields.selected, variant.type);
  assert.match(fields.name, variant.label);
  assert.match(fields.clef, variant.clef === 'percussion' ? /slagwerksleutel/iu : /g-sleutel/iu);
  assert.match(fields.recording, variant.bank ? /Opname ·/u : /Geen eigen opname/iu);
  await c.screenshot(`instrumentkeuze-${variant.type}`);
  await clickAt(c, `${dialogSelector} [value=apply]`);
  await c.until(
    `!${c.get(dialogSelector)} && Boolean(${current(c)}) && ${current(c)}.dataset.action!==${JSON.stringify(previous)}`,
    'De nieuwe partij staat in beeld',
  );
  const id = decodeURIComponent((await c.read(`${current(c)}.dataset.action`)).slice('part-switch:'.length));
  const first = `#c-first-note ${c.actions('first-note')}`;
  await c.until(`Boolean(${c.get(first)}?.checkVisibility())`, 'De nieuwe partij accepteert een eerste noot');
  await clickAt(c, first);
  await c.until(`Boolean(${c.get('#sheet [data-entry-note-id]')})`, 'De eerste noot staat op de nieuwe partij');
  return { ...variant, id, fields };
}

function checkSaved(project, chosen) {
  assert.equal(project.score.parts.length, 4);
  return chosen.map((variant) => {
    const part = project.score.parts.find((row) => row.id === variant.id);
    assert.equal(part.instrumentType, variant.type);
    assert.equal(part.clef, variant.clef);
    assert.equal(part.notes.length, 1);
    const practice = project.partId === part.id ? project.practice : project.partStates[part.id].practice;
    assert.equal(practice.instrumentPreset, `gc:${variant.bank ?? variant.type}`);
    if (variant.type === 'cornet-bb') assert.equal(part.notationTransposition, 'b-flat');
    if (variant.type === 'triangle') {
      assert.equal(part.percussion, true);
      assert.equal(part.notes[0].midi, 81);
    }
    if (variant.type === 'guitar-banjo-sx') assert.equal(part.tuning.length, 6);
    return {
      id: part.id,
      instrumentType: part.instrumentType,
      program: part.program,
      clef: part.clef,
      transposition: part.notationTransposition ?? null,
      notes: part.notes.map(({ beat, midi }) => [beat, midi]),
      preset: practice.instrumentPreset,
    };
  });
}

async function checkMixer(c, chosen) {
  const toggle = c.actions('mixer-toggle');
  if (!(await c.read(`${c.get(toggle)}.getAttribute('aria-expanded')==='true'`))) await clickAt(c, toggle);
  await c.until(
    `document.querySelectorAll('${mixer} [data-mixer-row]').length===4`,
    'Vier instrumenten staan in de mixer',
  );
  const rows = await c.read(`[...document.querySelectorAll('${mixer} [data-mixer-row]')].map(node=>({
    id:decodeURIComponent(node.dataset.mixerRow),kind:node.dataset.mixerToneKind,label:node.querySelector('.mixer-row-heading small').textContent
  }))`);
  for (const entry of chosen) {
    const row = rows.find((item) => item.id === entry.id);
    assert.equal(row.kind, entry.bank ? 'recording' : 'unavailable');
    assert.match(row.label, entry.bank ? entry.label : /Geen opname/iu);
  }
  await c.screenshot('mixer-opnamen-en-kornet');
  const missing = chosen.find((row) => !row.bank);
  await clickAt(c, `${mixerRow(missing.id)} ${c.actions(`mix-properties:${encodeURIComponent(missing.id)}`)}`);
  const listen = `${dialogSelector} [data-sample-play]`;
  await c.until(`Boolean(${c.get(listen)}?.checkVisibility())`, 'Eigenschappen van het kornet zijn bereikbaar');
  assert.ok(await c.read(`${c.get(listen)}.disabled`));
  await c.screenshot('kornet-zonder-opname');
  await clickAt(c, `${dialogSelector} [value=cancel]`);
  return rows;
}

async function capturePlayback(c, channels) {
  await clickAt(c, '#transport-play');
  await c.until(
    `(() => {
    const run=window.multitrackQa.runs.at(-1), active=new Set(run?.renderedNotes.map(note=>note.channel));
    return ${JSON.stringify(channels)}.every(channel=>active.has(channel)&&run.blocks.some(({data})=>
      data[channel]?.some(value=>Math.abs(value)>0.0001)));
  })()`,
    'Elke verwachte partij levert noten en hoorbaar geluid',
  );
  return c.read(`(() => {
    const run=multitrackQa.runs.at(-1), peaks=[0,0,0,0];
    for (const {data} of run.blocks) for (const [channel,samples] of data.slice(0,4).entries())
      for (const sample of samples) peaks[channel]=Math.max(peaks[channel],Math.abs(sample));
    return {banks:run.banks,notes:run.renderedNotes.filter(note=>note.channel<4),peaks,
      status:document.querySelector('#notice')?.textContent};
  })()`);
}

async function checkPlayback(c, savedParts) {
  await installPlaybackCapture(c.read, { stereo: true });
  await clickAt(c, `#part-tabs ${c.actions('ensemble-view')}`);
  await c.until(`Boolean(${c.get('#ensemble-view:not([hidden])')})`, 'De gezamenlijke muziek is zichtbaar');
  const measured = await capturePlayback(c, [0, 1, 2]);
  for (const bank of ['classical-nylon-guitar', 'guitar-banjo-sx', 'triangle'])
    assert.ok(measured.banks.includes(bank), bank);
  assert.equal(measured.banks.includes('cornet-bb'), false);
  assert.ok(!measured.notes.some((note) => note.channel === 3), 'Het kornet speelt niet als een ander instrument.');
  assert.ok(
    measured.peaks.slice(0, 3).every((peak) => peak > 0.0001),
    `Elke beschikbare partij is hoorbaar: ${measured.peaks}`,
  );
  assert.equal(measured.peaks[3], 0, 'De ontbrekende opname draagt geen signaal bij.');
  assert.match(measured.status, /Kornet.*Geen opname/iu);
  for (const [offset, part] of savedParts.slice(0, 2).entries()) {
    assert.ok(measured.notes.some((note) => note.channel === offset + 1 && note.midi === part.notes[0][1]));
  }
  await c.screenshot('afspelen-zonder-kornetopname');
  await clickAt(c, '#transport-stop');
  return measured;
}

async function checkGenericPlayback(c, file, partId) {
  await clickAt(c, `${mixerRow(partId)} ${c.actions(`mix-properties:${encodeURIComponent(partId)}`)}`);
  const option = (level, id) => `${dialogSelector} [data-recording-list="${level}"] [data-recording-choice="${id}"]`;
  const preset = 'ms-basic:0:0:56:0';
  await clickAt(c, option('category', 'generic'));
  await clickAt(c, option('type', 'koperblazers'));
  await clickAt(c, option('recording', preset));
  const picker = `${dialogSelector} [data-recording-selector]`;
  const value = c.get(`${picker} [name=instrumentPreset]`);
  assert.equal(await c.read(`${value}.value`), preset);
  assert.equal(await c.read(`${c.get(picker)}.dataset.recordingKind`), 'generic');
  await c.screenshot('expliciete-algemene-klank');
  await clickAt(c, `${dialogSelector} [value=apply]`);
  const project = await saveEditorProject(c, file);
  const practice = project.partId === partId ? project.practice : project.partStates[partId].practice;
  assert.equal(practice.instrumentPreset, preset);
  assert.equal(project.score.parts.find(({ id }) => id === partId).instrumentType, 'cornet-bb');
  await openProject(c);
  if (!(await c.read(`Boolean(${c.get('#ensemble-view:not([hidden])')})`))) {
    await clickAt(c, `#part-tabs ${c.actions('ensemble-view')}`);
  }
  const measured = await capturePlayback(c, [0, 1, 2, 3]);
  assert.ok(measured.banks.includes('ms-basic'), 'Het geluid komt uit de bewust gekozen algemene bibliotheek.');
  assert.equal(measured.banks.includes('cornet-bb'), false);
  assert.ok(
    measured.peaks.every((peak) => peak > 0.0001),
    'Vier partijen klinken na expliciete keuze van een algemene klank.',
  );
  await clickAt(c, '#transport-stop');
  return { preset, notationType: 'cornet-bb', banks: measured.banks, peaks: measured.peaks };
}

async function checkLicenses(c) {
  await c.click(c.actions('station:sources'));
  await clickAt(c,'[data-recording-license-panel] > summary');
  const search='[data-recording-license-search]';
  const result=c.get('[data-recording-license-results]');
  const count=c.get('[data-recording-license-count]');
  await c.until(`${count}?.textContent.includes('134 opnamebanken')`,'Alle licenties staan in Bronnen');
  await clickAt(c,search);
  await c.wc.debugger.sendCommand('Input.insertText',{text:'gitaarbanjo'});
  await c.until(`Boolean(${result}?.textContent.includes('Gitaarbanjo'))`,'De opnamebron is vindbaar');
  const details=await c.read(`${result}.textContent`);
  assert.match(details,/CC0/u);
  assert.match(details,/Herdistributie toegestaan/u);
  assert.match(details,/Vereiste vermelding/u);
  await c.screenshot('licentie-per-opnamebank');
  await clickAt(c,'[data-recording-license-missing]');
  await clickAt(c,search);
  await c.key('a','KeyA',2);
  await c.wc.debugger.sendCommand('Input.insertText',{text:'althobo'});
  await c.until(`${result}?.textContent.includes('Geen eigen opname')`,'Ontbrekende instrumenten hebben een eigen zoekfilter');
  assert.match(await c.read(`${result}.textContent`),/Althobo/u);
  await c.screenshot('instrument-zonder-eigen-opname');
  return { listedBanks:134,license:'CC0',redistribution:true,attribution:true,missingFilter:'Althobo' };
}

async function runAuditRecordingExpansion({ app, win, dialog, output }) {
  const c = controls(win, output),
    originalOpen = dialog.showOpenDialog;
  const report = { status: 'running', version: app.getVersion(), packaged: app.isPackaged, visible: win.isVisible() };
  try {
    win.setContentSize(1424, 921);
    if (process.argv.includes('--visible-tool-windows')) win.show();
    report.visible = win.isVisible();
    c.wc.debugger.attach('1.3');
    const file = path.join(output, 'proef-instrumenttypen.guitarist');
    await fs.writeFile(file, JSON.stringify(fixture()));
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    await openProject(c);
    await c.click(c.actions('station:write'));
    const chosen = [];
    for (const variant of variants) chosen.push(await addInstrument(c, variant));
    report.searchChoices = chosen.map(({ query, fields }) => ({ query, ...fields }));
    report.saved = checkSaved(await saveEditorProject(c, file), chosen);
    await clickAt(c, tab(c, 'original-guitar'));
    await openProject(c);
    await c.until(
      `${current(c)}?.dataset.action===${JSON.stringify('part-switch:' + chosen.at(-1).id)}`,
      'De laatste partij is hersteld bij heropenen',
    );
    report.mixer = await checkMixer(c, chosen);
    report.playback = await checkPlayback(c, report.saved);
    report.genericPlayback = await checkGenericPlayback(c, file, chosen.at(-1).id);
    report.licenses=await checkLicenses(c);
    report.status = 'passed';
  } catch (error) {
    report.status = 'failed';
    report.error = error.stack;
    await c.screenshot('fout').catch(() => {});
  } finally {
    dialog.showOpenDialog = originalOpen;
    if (c.wc.debugger.isAttached()) c.wc.debugger.detach();
    await fs.writeFile(path.join(output, 'audit-recording-expansion.json'), JSON.stringify(report, null, 2) + '\n');
  }
  return report.status === 'passed' ? 0 : 1;
}

module.exports = { runAuditRecordingExpansion };
