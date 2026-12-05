'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { Midi } = require('./feedback-024-runtime.cjs');
const { controls } = require('./audit-d9.cjs');
const { clickAt, saveEditorProject } = require('./audit-note-insertion.cjs');

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const argument = (name) => process.argv.find((arg) => arg.startsWith(name + '='))?.slice(name.length + 1);
const tabs = '#part-tabs [role=tab]';
const ensemble = '#ensemble-view:not([hidden]) .ensemble-system';
const audioDialog = 'dialog[open] .audio-import-settings';
const title = '.workspace-title h1';

async function waitFor(c, expression, description, milliseconds = 30_000) {
  const end = Date.now() + milliseconds;
  while (Date.now() < end) {
    const result = await c.read(expression);
    if (result) return result;
    await delay(110);
  }
  const detail = await c.read(`[
    ${c.get('#notice')}?.textContent,
    ${c.get('#busy-status')}?.textContent,
    ${c.get('dialog[open] [role=alert]')}?.textContent,
    ${c.get(title)}?.textContent,
  ].filter(Boolean).join(' · ')`);
  throw Error(`${description} · ${detail}`);
}

async function openFile(c) {
  await clickAt(c, c.actions('d5-project-menu'));
  await clickAt(c, 'dialog[open] [value=open-project]');
}

async function chooseTempo(c, tempo) {
  await waitFor(c, `Boolean(${c.get(audioDialog)}?.checkVisibility())`, 'De gewone bestandenkiezer opent de audiotranscriptie');
  if (tempo !== undefined) await c.read(`(() => {
    const field = document.querySelector('input[name=audio-tempo]');
    field.value = ${JSON.stringify(String(tempo))};
    field.dispatchEvent(new Event('input',{bubbles:true}));
    field.dispatchEvent(new Event('change',{bubbles:true}));
  })()`);
  else assert.equal(await c.read(`document.querySelector('[name=audio-tempo]').value`), '');
  assert.equal(await c.read(`document.querySelector('[name=audio-numerator]').value`), '4');
  assert.equal(await c.read(`document.querySelector('[name=audio-denominator]').value`), '4');
  await c.screenshot('01-audio-import');
}

async function beginRecognition(c, tempo) {
  await openFile(c);
  await chooseTempo(c, tempo);
  await clickAt(c, 'dialog[open] [value=transcribe]');
  await waitFor(c, `Boolean(${c.get('#busy-strip')}?.checkVisibility())`, 'De voortgang van de audiotranscriptie verschijnt', 15_000);
  assert.ok(await c.read(`Boolean(${c.get('#busy-strip [data-action=cancel]')}?.checkVisibility())`));
}

async function checkCancellation(c, tempo) {
  const projectTitle = await c.read(`${c.get(title)}?.textContent`);
  const projectParts = await c.read(`[...document.querySelectorAll(${JSON.stringify(tabs)})].map(node=>node.dataset.action)`);
  await c.read(`window.audioAuditProgress=[]; window.stopAudioAuditProgress=guitarist.onRecognitionProgress(row=>window.audioAuditProgress.push(row)); true`);
  try {
    await beginRecognition(c, tempo);
    const native = await waitFor(c, `window.audioAuditProgress.find(row=>row.phase==='recognize')`, 'Het lokale audioherkenningsproces is gestart');
    await clickAt(c, '#busy-strip [data-action=cancel]');
    await waitFor(c, `!${c.get('#busy-strip')}`, 'De audiotranscriptie is geannuleerd');
    const ended = await waitFor(c, `window.audioAuditProgress.find(row=>row.state==='canceled')`, 'De lokale audioherkenner bevestigt annulering');
    assert.equal(ended.jobId, native.jobId);
    assert.equal(await c.read(`${c.get(title)}?.textContent`), projectTitle);
    assert.deepEqual(await c.read(`[...document.querySelectorAll(${JSON.stringify(tabs)})].map(node=>node.dataset.action)`), projectParts);
    await c.screenshot('00-audio-geannuleerd');
    return { unchanged: true, nativePhase: native.detail, state: ended.state, title: projectTitle };
  } finally {
    await c.read('window.stopAudioAuditProgress(); true');
  }
}

async function recognize(c, tempo) {
  await beginRecognition(c, tempo);
  await c.screenshot('02-audio-transcriptie-voortgang');
  const observed = await waitFor(c, `(() => {
    const rows = [...document.querySelectorAll(${JSON.stringify(tabs)})];
    const system = ${c.get(ensemble)};
    if (${c.get('#busy-strip')} || !system || rows.length < 2) return null;
    const tracks = [...system.querySelectorAll('[data-ensemble-part]')];
    return tracks.length === rows.length && {
      tabs: rows.map(row => row.textContent.trim()),
      names: tracks.map(track => track.getAttribute('aria-label')),
      ids: tracks.map(track => track.dataset.ensemblePart),
    };
  })()`, 'Alle herkende partijen staan samen in de editor', 240_000);
  assert.deepEqual(observed.names, observed.tabs);
  assert.equal(new Set(observed.ids).size, observed.ids.length);
  await c.screenshot('03-audio-alle-herkende-partijen');
  return observed;
}

function checkSavedScore(saved, file, tempo, observed) {
  const score = saved.score;
  assert.equal(score.origin?.filename, path.basename(file));
  assert.equal(score.origin?.format, 'Audio');
  if (tempo === undefined) {
    assert.ok(score.tempo >= 20 && score.tempo <= 300);
    assert.ok(score.warnings.some((warning) => /(?:Geschat tempo|Begintempo) .* BPM/.test(warning)));
  } else assert.equal(score.tempo, tempo);
  assert.equal(score.measures[0].numerator, 4);
  assert.equal(score.measures[0].denominator, 4);
  assert.ok(score.warnings.some((warning) => /Concept uit audio/i.test(warning)));
  assert.deepEqual(score.parts.map((part) => part.id), observed.ids);
  assert.ok(score.parts.every((part) => part.notes.length && part.notes.some((note) => Number.isInteger(note.midi))));
  return {
    tempo: score.tempo, meter: [score.measures[0].numerator, score.measures[0].denominator], measures: score.measures.length,
    warnings: score.warnings, origin: score.origin,
    parts: score.parts.map(({ id, name, notes, instrument, program, isDrum }) => ({ id, name, instrument, program, isDrum, notes: notes.length })),
  };
}

function pitchOccurrences(notes) {
  const quantities = new Map();
  for (const { midi, beat, duration } of notes) {
    const key = `${midi}|${beat}|${duration}`;
    quantities.set(key, (quantities.get(key) ?? 0) + 1);
  }
  return quantities;
}

const sameRecognizedNotes = (parts) => parts.map(({ id, program, notes }) => ({ id, program, notes: pitchOccurrences(notes) }));

async function checkNoteEdit(c, project, original) {
  const part = original.score.parts.find((candidate) => !candidate.isDrum && candidate.instrument !== 'drums');
  assert.ok(part, 'De proef bevat een melodische partij.');
  await clickAt(c, c.actions('station:write'));
  await clickAt(c, c.actions(`part-switch:${encodeURIComponent(part.id)}`));
  const note = '#sheet [data-entry-note-id]';
  await waitFor(c, `Boolean(${c.get(note)}?.checkVisibility())`, 'Het afzonderlijke blad heeft bewerkbare noten');
  await clickAt(c, note);
  const raise = `#tool-panel ${c.actions('composition-tool:semitone-up')}:not(:disabled)`;
  await waitFor(c, `Boolean(${c.get(raise)}?.checkVisibility())`, 'De geselecteerde noot kan een halve toon hoger');
  await clickAt(c, raise);
  const changed = await saveEditorProject(c, project);
  const pitches = pitchOccurrences(part.notes);
  const after = pitchOccurrences(changed.score.parts.find(({ id }) => id === part.id).notes);
  const minus = [...pitches].filter(([key, count]) => count > (after.get(key) ?? 0));
  const plus = [...after].filter(([key, count]) => count > (pitches.get(key) ?? 0));
  assert.equal(minus.length, 1);
  assert.equal(plus.length, 1);
  const [beforeMidi, ...timing] = minus[0][0].split('|');
  const [afterMidi, ...newTiming] = plus[0][0].split('|');
  assert.equal(Number(afterMidi), Number(beforeMidi) + 1);
  assert.deepEqual(timing, newTiming);
  assert.deepEqual(sameRecognizedNotes(changed.score.parts.filter(({ id }) => id !== part.id)),
    sameRecognizedNotes(original.score.parts.filter(({ id }) => id !== part.id)));
  await c.screenshot('03a-audio-noot-bewerkt');
  await c.key('z', 'KeyZ', 2);
  const restored = await saveEditorProject(c, project);
  assert.deepEqual(sameRecognizedNotes(restored.score.parts), sameRecognizedNotes(original.score.parts),
    'Ongedaan maken herstelt exact alle herkende toonhoogtes en timings.');
  return { part: part.name, beat: Number(timing[0]), fromMidi: Number(beforeMidi), toMidi: Number(afterMidi), undo: true };
}

async function exportParts(c, format, count, folder) {
  const editor = '#output-dialog[open]';
  const submit = `${editor} [data-output-save]:not(:disabled)`;
  await clickAt(c, c.actions('station:output'));
  await clickAt(c, `#tool-panel ${c.actions(`export-dialog:${format}`)}`);
  await waitFor(c, `Boolean(${c.get(editor)})`, 'Het exportvenster opent');
  await c.read(`(() => {
    const select = ${c.get(`${editor} [name=part]`)};
    select.value = 'all';
    select.dispatchEvent(new Event('change',{bubbles:true}));
  })()`);
  assert.equal(await c.read(`${c.get(`${editor} [name=part]`)}.value`), 'all');
  await waitFor(c, `Boolean(${c.get(submit)}?.checkVisibility())`, `Alle partijen staan klaar voor ${format.toUpperCase()}`);
  await c.screenshot(format === 'pdf' ? '04-audio-uitvoer-pdf' : '05-audio-uitvoer-midi');
  await clickAt(c, submit);
  await waitFor(c, `!${c.get(editor)}`, `Het exportvenster sluit na ${format.toUpperCase()}`);
  const ext = format === 'midi' ? '.mid' : '.pdf';
  const names = (await fs.readdir(folder)).filter((file) => file.endsWith(ext)).sort();
  assert.equal(names.length, count, `Elke gevonden partij krijgt een eigen ${ext} bestand.`);
  return Promise.all(names.map(async (name) => {
    const bytes = await fs.readFile(path.join(folder, name));
    assert.equal(bytes.subarray(0, format === 'midi' ? 4 : 5).toString('ascii'), format === 'midi' ? 'MThd' : '%PDF-');
    const details = format === 'midi' ? readMidiParts(bytes) : {};
    return { file: name, bytes: bytes.length, sha256: hash(bytes), ...details };
  }));
}

function readMidiParts(bytes) {
  const midi = new Midi(bytes);
  const notes = midi.tracks.reduce((sum, track) => sum + track.notes.length, 0);
  assert.ok(notes > 0);
  return {
    bpm: midi.header.tempos[0]?.bpm ?? null,
    tracks: midi.tracks.filter((track) => track.notes.length).map((track) => ({
      name: track.name, program: track.instrument.number, percussion: track.instrument.percussion, notes: track.notes.length,
    })),
  };
}

async function combineMidiForMeasurement(folder, exports, tempo, output) {
  const grouped = new Midi();
  grouped.header.name = 'Uitgevoerde audioherkenning';
  grouped.header.setTempo(tempo);
  for (const { file } of exports) {
    const piece = new Midi(await fs.readFile(path.join(folder, file)));
    for (const track of piece.tracks.filter((candidate) => candidate.notes.length)) {
      const target = grouped.addTrack();
      target.name = track.name;
      target.channel = track.channel;
      target.instrument.number = track.instrument.number;
      for (const { midi, time, duration, velocity } of track.notes) target.addNote({ midi, time, duration, velocity });
    }
  }
  const file = 'uitvoer-gecombineerd-voor-meting.mid';
  const bytes = grouped.toArray();
  await fs.writeFile(path.join(output, file), bytes);
  return { file, sha256: hash(bytes) };
}

async function makeLeaveProject(folder) {
  const score = {
    title: 'Tussenproject voor heropenen', key: 'C', tempo: 100,
    measures: [{ start: 0, length: 4, numerator: 4, denominator: 4, label: '1' }],
    parts: [{ id: 'temporary', name: 'Gitaar', instrument: 'guitar', notes: [{ midi: 60, beat: 0, duration: 1 }], chords: [] }],
  };
  const fixture = path.join(folder, 'tussenproject.guitarist');
  await fs.writeFile(fixture, JSON.stringify({ kind: 'guitarist-companion', version: 1, score, partId: 'temporary', settings: {}, practice: {} }));
  return { fixture, title: score.title };
}

async function checkReopen(c, observed, setFile, project, folder) {
  const leave = await makeLeaveProject(folder);
  setFile(leave.fixture);
  await openFile(c);
  await waitFor(c, `${c.get(title)}?.textContent.trim()===${JSON.stringify(leave.title)}`, 'Het tussenproject opent');
  assert.equal(await c.read(`document.querySelectorAll(${JSON.stringify(tabs)}).length`), 1);
  setFile(project);
  await openFile(c);
  await waitFor(c, `document.querySelectorAll(${JSON.stringify(tabs)}).length===${observed.ids.length}`, 'De opgeslagen partijen openen opnieuw');
  assert.deepEqual(await c.read(`[...document.querySelectorAll(${JSON.stringify(tabs)})].map(node=>node.textContent.trim())`), observed.tabs);
  if (!(await c.read(`Boolean(${c.get(ensemble)})`))) await clickAt(c, `#part-tabs ${c.actions('ensemble-view')}`);
  await waitFor(c, `Boolean(${c.get(ensemble)}?.querySelector('[data-ensemble-part]'))`, 'Alle opgeslagen partijen keren terug op het blad');
  await c.screenshot('06-audio-opgeslagen-en-heropend');
}

async function runAuditAudioTranscription({ app, win, dialog, output }) {
  const report = { status: 'running', version: app.getVersion(), packaged: app.isPackaged, visible: false };
  const c = controls(win, output);
  const originalOpen = dialog.showOpenDialog;
  const originalSave = dialog.showSaveDialog;
  const source = argument('--audio-transcription-fixture');
  try {
    assert.ok(path.isAbsolute(source ?? ''), 'Geef een absoluut lokaal audiobestand op.');
    const referencePath = argument('--audio-transcription-expected') ?? path.join(path.dirname(source), 'verwacht.json');
    const reference = await fs.readFile(referencePath, 'utf8').then(JSON.parse).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    const tempo = process.argv.includes('--audio-auto-tempo') ? undefined : reference?.tempo ?? 120;
    report.tempoMode = tempo === undefined ? 'automatic' : 'manual';
    report.source = { filename: path.basename(source), sha256Before: hash(await fs.readFile(source)) };
    const project = path.join(output, 'uit-audio.guitarist');
    const exports = path.join(output, 'uitvoer');
    await fs.mkdir(exports);
    let file = source;
    dialog.showOpenDialog = async (_window, options) => ({ canceled: false, filePaths: [options.properties.includes('openDirectory') ? exports : file] });
    dialog.showSaveDialog = async (_window, options) => {
      assert.ok(options.filters[0].extensions.includes('guitarist'), 'De werkmapdialoog wordt geopend voor het project.');
      return { canceled: false, filePath: project };
    };
    win.setContentSize(1424, 921);
    if (process.argv.includes('--visible-tool-windows')) win.show();
    report.visible = win.isVisible();
    c.wc.debugger.attach('1.3');
    if (process.argv.includes('--audio-cancel')) report.cancellation = await checkCancellation(c, tempo);
    const observed = await recognize(c, tempo);
    report.ensemble = observed;
    const saved = await saveEditorProject(c, project);
    report.saved = checkSavedScore(saved, source, tempo, observed);
    report.edit = await checkNoteEdit(c, project, saved);
    report.pdf = await exportParts(c, 'pdf', observed.ids.length, exports);
    report.midi = await exportParts(c, 'midi', observed.ids.length, exports);
    report.measurement = await combineMidiForMeasurement(exports, report.midi, report.saved.tempo, output);
    await checkReopen(c, observed, (next) => { file = next; }, project, output);
    report.source.sha256After = hash(await fs.readFile(source));
    assert.equal(report.source.sha256Before, report.source.sha256After);
    report.status = 'passed';
  } catch (error) {
    report.error = error.stack || String(error);
    report.status = 'failed';
    await c.screenshot('fout').catch(() => {});
  } finally {
    dialog.showOpenDialog = originalOpen;
    dialog.showSaveDialog = originalSave;
    if (c.wc.debugger.isAttached()) c.wc.debugger.detach();
    await fs.writeFile(path.join(output, 'audit-audio-transcription.json'), JSON.stringify(report, null, 2) + '\n');
  }
  return report.status === 'passed' ? 0 : 1;
}

module.exports = { runAuditAudioTranscription };
