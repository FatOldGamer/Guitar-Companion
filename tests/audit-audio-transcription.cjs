'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { Midi, scoreTempoPoints, tempoAt, tempoSeconds } = require('./feedback-024-runtime.cjs');
const { controls } = require('./audit-d9.cjs');
const { clickAt, saveEditorProject } = require('./audit-note-insertion.cjs');
const { rawAudioEvidence, sameRawAudio, batchAudioEvidence, saveReopenedAudio, observePrintedMeters, sixEightEvidence } =
  require('./audit-audio-transcription-proof.cjs');
const { MAX_AUDIO_SECONDS } = require('../src/audio-import-options.mjs');

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const argument = (name) => process.argv.find((arg) => arg.startsWith(name + '='))?.slice(name.length + 1);
const tabs = '#part-tabs [role=tab]';
const ensemble = '#ensemble-view:not([hidden]) .ensemble-system';
const singleScore = '#paper-view:not([hidden]) #sheet [data-entry-note-id]';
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

async function chooseAudioSettings(c, { profile, tempo, meter, inferMeter, firstDownbeatSeconds }) {
  await waitFor(c, `Boolean(${c.get(audioDialog)}?.checkVisibility())`, 'De gewone bestandenkiezer opent de audiotranscriptie');
  const selected = await c.read(`(() => {
    const pane = ${c.get(audioDialog)};
    const field = (name) => pane.querySelector('[name="audio-'+name+'"]');
    const set = (name, value) => {
      const input = field(name);
      if (!input) return null;
      const key = input.type === 'checkbox' ? 'checked' : 'value';
      input[key] = value;
      input.dispatchEvent(new Event('input',{bubbles:true}));
      input.dispatchEvent(new Event('change',{bubbles:true}));
      return input[key];
    };
    return {
      profile: set('profile', ${JSON.stringify(profile)}),
      tempo: set('tempo', ${JSON.stringify(String(tempo ?? ''))}),
      numerator: set('numerator', ${JSON.stringify(String(meter[0]))}),
      denominator: set('denominator', ${JSON.stringify(String(meter[1]))}),
      inferMeter: set('infer-meter', ${inferMeter}),
      firstDownbeat: set('first-downbeat', ${JSON.stringify(String(firstDownbeatSeconds ?? ''))}),
      rockControls: field('infer-meter')?.checkVisibility() ?? false,
      soloControls: field('first-downbeat')?.checkVisibility() ?? false,
    };
  })()`);
  assert.equal(selected.tempo, String(tempo ?? ''));
  assert.equal(selected.numerator, String(meter[0]));
  assert.equal(selected.denominator, String(meter[1]));
  if (selected.profile !== null || profile !== 'mix') assert.equal(selected.profile, profile);
  assert.equal(selected.rockControls, profile === 'rock');
  assert.equal(selected.soloControls, profile === 'solo-violin');
  if (profile === 'rock') assert.equal(selected.inferMeter, inferMeter);
  if (profile === 'solo-violin') assert.equal(selected.firstDownbeat, String(firstDownbeatSeconds ?? ''));
  await c.screenshot('01-audio-import');
}

async function beginRecognition(c, settings) {
  await openFile(c);
  await chooseAudioSettings(c, settings);
  await clickAt(c, 'dialog[open] [value=transcribe]');
  await waitFor(c, `Boolean(${c.get('#busy-strip')}?.checkVisibility())`, 'De voortgang van de audiotranscriptie verschijnt', 15_000);
  assert.ok(await c.read(`Boolean(${c.get('#busy-strip [data-action=cancel]')}?.checkVisibility())`));
}

async function watchRecognition(c) {
  await c.read(`window.audioAuditProgress=[]; window.stopAudioAuditProgress=guitarist.onRecognitionProgress(row=>window.audioAuditProgress.push(row)); true`);
  return () => c.read(`(() => {
    window.stopAudioAuditProgress();
    const events = window.audioAuditProgress;
    delete window.audioAuditProgress;
    delete window.stopAudioAuditProgress;
    return events;
  })()`);
}

async function checkCancellation(c, settings) {
  const projectTitle = await c.read(`${c.get(title)}?.textContent`);
  const projectParts = await c.read(`[...document.querySelectorAll(${JSON.stringify(tabs)})].map(node=>node.dataset.action)`);
  const stopWatching = await watchRecognition(c);
  try {
    await beginRecognition(c, settings);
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
    await stopWatching();
  }
}

async function recognize(c, settings) {
  const previous = await c.read(`${c.get(title)}?.textContent.trim()`);
  await beginRecognition(c, settings);
  await c.screenshot('02-audio-transcriptie-voortgang');
  const observed = await waitFor(c, `(() => {
    const failure = ${c.get('#import-failure [data-import-cause]')};
    if (failure) return { error: failure.textContent.trim() };
    const rows = [...document.querySelectorAll(${JSON.stringify(tabs)})];
    const system = ${c.get(ensemble)};
    if (${c.get('#busy-strip')} || ${c.get(title)}?.textContent.trim() === ${JSON.stringify(previous)}) return null;
    if (rows.length === 1 && ${settings.profile !== 'mix'} && ${c.get(singleScore)}?.checkVisibility()) {
      const name = rows[0].textContent.trim();
      return {tabs: [name], names: [name], ids: [decodeURIComponent(rows[0].dataset.action.split(':')[1])], view: 'part'};
    }
    if (!system || rows.length < 2) return null;
    const tracks = [...system.querySelectorAll('[data-ensemble-part]')];
    return tracks.length === rows.length && {
      tabs: rows.map(row => row.textContent.trim()),
      names: tracks.map(track => track.getAttribute('aria-label')),
      ids: tracks.map(track => track.dataset.ensemblePart),
      view: 'ensemble',
    };
  })()`, 'De herkende partijen staan in de editor', 600_000);
  assert.ok(!observed.error, observed.error);
  assert.deepEqual(observed.names, observed.tabs);
  assert.equal(new Set(observed.ids).size, observed.ids.length);
  await c.screenshot('03-audio-alle-herkende-partijen');
  return observed;
}

async function recognizeAndRecord(c, settings, report) {
  const stopWatching = await watchRecognition(c);
  try {
    const observed = await recognize(c, settings);
    await waitFor(c, `window.audioAuditProgress.find(row=>row.phase==='done'&&row.state==='completed')`,
      'De lokale audioherkenner bevestigt het afronden');
    return observed;
  } finally {
    try { report.progress = await stopWatching(); }
    catch (error) { report.progressError = error.message; }
  }
}

function savedRhythm(score, reference, { profile, inferMeter }) {
  const points = scoreTempoPoints(score);
  const secondsAt = (beat) => tempoSeconds(points, 0, beat);
  const firstFull = score.measures.find((bar) => Math.abs(bar.length - bar.numerator * 4 / bar.denominator) < 1e-6);
  const firstFullMeasureSeconds = firstFull ? secondsAt(firstFull.start) : null;
  const firstDownbeatSeconds = score.origin?.firstDownbeatSeconds ??
    (profile === 'solo-violin' || inferMeter ? null : firstFullMeasureSeconds);
  const firstNoteBeat = score.parts.reduce((first, part) => part.notes.reduce((min, note) => Math.min(min, note.beat), first), Infinity);
  const referenceSeconds = reference?.firstDownbeatSeconds ?? null;
  const relative = (seconds, downbeat) => downbeat === null ? null : seconds - downbeat;
  return {
    firstDownbeatSeconds,
    firstFullMeasureSeconds,
    firstNoteSeconds: secondsAt(firstNoteBeat),
    pickupBeats: firstFull ? Math.max(0, firstFull.start - firstNoteBeat) : null,
    measures: score.measures.map(({ start, length, numerator, denominator, label }, index) => {
      const unit = 4 / denominator;
      const startSeconds = secondsAt(start);
      return { index, label, startBeat: start, length, meter: [numerator, denominator], partial: Math.abs(length - numerator * unit) > 1e-6,
        startSeconds, endSeconds: secondsAt(start + length), relativeStartSeconds: relative(startSeconds, firstDownbeatSeconds),
        startRelativeToReferenceSeconds: relative(startSeconds, referenceSeconds), quarterBpm: tempoAt(points, start),
        beatSeconds: Array.from({ length: Math.ceil(length / unit - 1e-6) }, (_, beat) => secondsAt(start + beat * unit)),
      };
    }),
    tempoMarkers: points.map((point) => ({ ...point, seconds: secondsAt(point.beat) })),
  };
}

function checkSavedScore(saved, file, { profile, tempo, meter, inferMeter, firstDownbeatSeconds }, observed, reference) {
  const score = saved.score;
  assert.equal(score.origin?.filename, path.basename(file));
  assert.equal(score.origin?.format, 'Audio');
  if (tempo === undefined || profile === 'solo-violin' || inferMeter) {
    assert.ok(score.tempo >= 20 && score.tempo <= 300);
    if (profile === 'mix') assert.ok(score.warnings.some((warning) => /(?:Geschat tempo|Begintempo) .* BPM/.test(warning)));
  } else assert.equal(score.tempo, tempo);
  if (profile !== 'mix') assert.equal(score.origin.profile, profile);
  const storedMeter = [score.measures[0].numerator, score.measures[0].denominator];
  if (!inferMeter) assert.deepEqual(storedMeter, meter);
  assert.ok(score.warnings.some((warning) => /Concept uit audio/i.test(warning)));
  assert.deepEqual(score.parts.map((part) => part.id), observed.ids);
  assert.ok(score.parts.every((part) => part.notes.length && part.notes.some((note) => Number.isInteger(note.midi))));
  const rhythm = savedRhythm(score, reference, { profile, inferMeter });
  if (firstDownbeatSeconds !== undefined) {
    assert.ok(Number.isFinite(rhythm.firstDownbeatSeconds));
    assert.ok(Math.abs(rhythm.firstDownbeatSeconds - firstDownbeatSeconds) < 0.001);
  }
  return {
    tempo: score.tempo, meter: storedMeter, measures: score.measures.length,
    warnings: score.warnings, origin: score.origin, rhythm,
    parts: score.parts.map(({ id, name, notes, instrument, instrumentType, program, percussion }) =>
      ({ id, name, instrument, instrumentType, program, percussion: percussion === true, notes: notes.length })),
  };
}

function specializationChecks(profile, reference, sourceHash, saved, progress) {
  const expectedSource = sourceHash === reference?.audio?.sha256 || sourceHash === reference?.mixSha256;
  if (!expectedSource || !Array.isArray(reference?.parts)) return null;
  const details = progress.filter(({ phase }) => phase === 'recognize').map(({ detail }) => detail);
  if (profile === 'rock' && /^Eigen rockproef\b/.test(reference.description) && reference.parts.some(({ family }) => family === 'guitar')) {
    return {
      'Een gitaarlaag is naar noten omgezet': details.some((detail) => /^Gitaar en overige instrumenten naar noten (?:omzetten|omgezet)/.test(detail)),
      'De partituur bevat een gitaarpartij met MIDI-programma 24–31': saved.parts.some(({ program, percussion }) => Number.isInteger(program) && program >= 24 && program <= 31 && !percussion),
    };
  }
  if (profile === 'orchestra' && /^Eigen orkestfragment\b/.test(reference.description)) {
    return {
      'De linker- en rechterkant zijn beide afzonderlijk geanalyseerd': ['Links', 'Rechts'].every((side) =>
        details.some((detail) => new RegExp(`^${side} in het orkest afzonderlijk (?:beluisteren|beluisterd)`).test(detail))),
      'De partituur bevestigt dat de stereocontrole is uitgevoerd': saved.warnings.some((warning) => /^Stereocontrole bevestigde\b/.test(warning)),
    };
  }
  return null;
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

async function checkNoteEdit(c, project, original, raw) {
  const part = original.score.parts.find((candidate) => !candidate.percussion && candidate.instrument !== 'drums');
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
  const rawAfterEdit = raw && sameRawAudio(changed.score, raw);
  await c.screenshot('03a-audio-noot-bewerkt');
  await c.key('z', 'KeyZ', 2);
  const restored = await saveEditorProject(c, project);
  assert.deepEqual(sameRecognizedNotes(restored.score.parts), sameRecognizedNotes(original.score.parts),
    'Ongedaan maken herstelt exact alle herkende toonhoogtes en timings.');
  const rawAfterUndo = raw && sameRawAudio(restored.score, raw);
  return { part: part.name, beat: Number(timing[0]), fromMidi: Number(beforeMidi), toMidi: Number(afterMidi), undo: true,
    rawAfterEdit, rawAfterUndo };
}

async function exportParts(c, format, count, folder) {
  const editor = '#output-dialog[open]';
  const submit = `${editor} [data-output-save]:not(:disabled)`;
  await clickAt(c, c.actions('station:output'));
  await clickAt(c, `#tool-panel ${c.actions(`export-dialog:${format}`)}`);
  await waitFor(c, `Boolean(${c.get(editor)})`, 'Het exportvenster opent');
  if (count > 1) await c.read(`(() => {
    const select = ${c.get(`${editor} [name=part]`)};
    select.value = 'all';
    select.dispatchEvent(new Event('change',{bubbles:true}));
  })()`);
  assert.equal(await c.read(`${c.get(`${editor} [name=part]`)}.value`), count > 1 ? 'all' : '0');
  await waitFor(c, `Boolean(${c.get(submit)}?.checkVisibility())`, `De partijen staan klaar voor ${format.toUpperCase()}`);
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
    timeSignatures: midi.header.timeSignatures.map(({ ticks, timeSignature }) => ({ ticks, meter: timeSignature })),
    tracks: midi.tracks.filter((track) => track.notes.length).map((track) => ({
      name: track.name, program: track.instrument.number, percussion: track.instrument.percussion, notes: track.notes.length,
    })),
  };
}

async function combineMidiForMeasurement(folder, exports, output) {
  const grouped = new Midi();
  for (const [index, { file }] of exports.entries()) {
    const piece = new Midi(await fs.readFile(path.join(folder, file)));
    if (index === 0) {
      grouped.header.fromJSON(piece.header.toJSON());
      grouped.header.name = 'Uitgevoerde audioherkenning';
    }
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
  await waitFor(c, `JSON.stringify([...document.querySelectorAll(${JSON.stringify(tabs)})].map(node=>node.textContent.trim()))===${JSON.stringify(JSON.stringify(observed.tabs))}`,
    'De opgeslagen partijen openen opnieuw');
  if (observed.view === 'ensemble') {
    if (!(await c.read(`Boolean(${c.get(ensemble)})`))) await clickAt(c, `#part-tabs ${c.actions('ensemble-view')}`);
    await waitFor(c, `Boolean(${c.get(ensemble)}?.querySelector('[data-ensemble-part]'))`, 'Alle opgeslagen partijen keren terug op het blad');
  } else {
    await waitFor(c, `Boolean(${c.get(singleScore)}?.checkVisibility())`, 'De noten van de opgeslagen partij keren terug op het blad');
  }
  await c.screenshot('06-audio-opgeslagen-en-heropend');
}

function recognitionSettings(reference) {
  const profile = argument('--audio-profile') ?? 'mix';
  const inferMeter = process.argv.includes('--audio-infer-meter');
  const anchor = argument('--audio-first-downbeat');
  const firstDownbeatSeconds = anchor === undefined ? undefined : Number(anchor);
  assert.ok(['mix', 'rock', 'orchestra', 'solo-violin'].includes(profile), `Onbekend audioprofiel ${profile}.`);
  if (inferMeter) assert.equal(profile, 'rock', 'Maatsoorten schatten hoort bij een rockopname.');
  if (anchor !== undefined) {
    assert.equal(profile, 'solo-violin', 'Een gekozen eerste volle maat hoort bij een vioolsolo.');
    assert.ok(anchor.trim() && Number.isFinite(firstDownbeatSeconds) && firstDownbeatSeconds >= 0 && firstDownbeatSeconds < MAX_AUDIO_SECONDS,
      `Het tijdstip moet binnen de eerste ${MAX_AUDIO_SECONDS / 60} minuten liggen.`);
  }
  return {
    profile, inferMeter, firstDownbeatSeconds,
    tempo: process.argv.includes('--audio-auto-tempo') ? undefined : reference?.tempo ?? 120,
    meter: profile === 'mix' || inferMeter ? [4, 4] : reference?.timeSignature ?? [4, 4],
  };
}

async function runAuditAudioTranscription({ app, win, dialog, output }) {
  const report = { status: 'running', version: app.getVersion(), packaged: app.isPackaged, visible: false };
  const c = controls(win, output);
  const originalOpen = dialog.showOpenDialog;
  const originalSave = dialog.showSaveDialog;
  const source = argument('--audio-transcription-fixture');
  const checkCompoundMeter = process.argv.includes('--audio-audit-6-8');
  const checkRaw = checkCompoundMeter || process.argv.includes('--audio-audit-raw');
  let printed;
  try {
    assert.ok(path.isAbsolute(source ?? ''), 'Geef een absoluut lokaal audiobestand op.');
    const referencePath = argument('--audio-transcription-expected') ?? path.join(path.dirname(source), 'verwacht.json');
    const reference = await fs.readFile(referencePath, 'utf8').then(JSON.parse).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    const settings = recognitionSettings(reference);
    report.settings = settings;
    report.tempoMode = settings.tempo === undefined ? 'automatic' : 'manual';
    if (reference) report.reference = {
      tempo: reference.tempo,
      meter: reference.timeSignature,
      rhythm: reference.rhythm ? {
        ...reference.rhythm,
        measures: reference.rhythm.measures.map((bar) => ({
          ...bar, relativeStartSeconds: bar.startSeconds - reference.rhythm.firstDownbeatSeconds,
        })),
      } : undefined,
    };
    report.source = { filename: path.basename(source), sha256Before: hash(await fs.readFile(source)) };
    const project = path.join(output, 'uit-audio.guitarist');
    let savePath = project;
    const exports = path.join(output, 'uitvoer');
    await fs.mkdir(exports);
    let file = source;
    dialog.showOpenDialog = async (_window, options) => ({ canceled: false, filePaths: [options.properties.includes('openDirectory') ? exports : file] });
    dialog.showSaveDialog = async (_window, options) => {
      const [extension] = options.filters[0].extensions;
      assert.ok(['guitarist', 'pdf', 'mid'].includes(extension), 'De dialoog vraagt om een project, PDF of MIDI-bestand.');
      return { canceled: false, filePath: extension === 'guitarist' ? savePath : path.join(exports, path.basename(options.defaultPath)) };
    };
    win.setContentSize(1424, 921);
    if (process.argv.includes('--visible-tool-windows')) win.show();
    report.visible = win.isVisible();
    c.wc.debugger.attach('1.3');
    if (process.argv.includes('--audio-cancel')) report.cancellation = await checkCancellation(c, settings);
    const observed = await recognizeAndRecord(c, settings, report);
    report.ensemble = observed;
    const saved = await saveEditorProject(c, project);
    report.saved = checkSavedScore(saved, source, settings, observed, reference?.rhythm);
    if (checkRaw) {
      report.rawAudio = rawAudioEvidence(saved.score, report.source.filename);
      const knownSource = [reference?.audio?.sha256, reference?.mixSha256].includes(report.source.sha256Before);
      report.batch = batchAudioEvidence(report.progress, report.rawAudio, settings.profile, knownSource);
    }
    const rhythmFile = 'uitvoer-ritme-voor-meting.json';
    await fs.writeFile(path.join(output, rhythmFile), JSON.stringify(report.saved.rhythm, null, 2) + '\n');
    report.edit = await checkNoteEdit(c, project, saved, report.rawAudio);
    if (checkCompoundMeter) printed = observePrintedMeters(c);
    report.pdf = await exportParts(c, 'pdf', observed.ids.length, exports);
    report.midi = await exportParts(c, 'midi', observed.ids.length, exports);
    report.measurement = { ...await combineMidiForMeasurement(exports, report.midi, output), rhythmFile };
    await checkReopen(c, observed, (next) => { file = next; }, project, output);
    if (checkRaw) {
      savePath = path.join(output, 'heropend-audio.guitarist');
      report.reopenedAudio = await saveReopenedAudio(c, savePath, report.rawAudio);
    }
    if (checkCompoundMeter) report.sixEight = await sixEightEvidence({ app, report, reference, exports, printed });
    report.source.sha256After = hash(await fs.readFile(source));
    assert.equal(report.source.sha256Before, report.source.sha256After);
    assert.ok(report.progress?.some(({ phase }) => phase === 'recognize'), report.progressError || 'De herkenningsfasen ontbreken.');
    report.specialization = specializationChecks(settings.profile, reference, report.source.sha256Before, report.saved, report.progress);
    for (const [description, verified] of Object.entries(report.specialization ?? {})) assert.ok(verified, description);
    report.status = 'passed';
  } catch (error) {
    report.error = error.stack || String(error);
    report.status = 'failed';
    await c.screenshot('fout').catch(() => {});
  } finally {
    printed?.stop();
    dialog.showOpenDialog = originalOpen;
    dialog.showSaveDialog = originalSave;
    if (c.wc.debugger.isAttached()) c.wc.debugger.detach();
    await fs.writeFile(path.join(output, 'audit-audio-transcription.json'), JSON.stringify(report, null, 2) + '\n');
  }
  return report.status === 'passed' ? 0 : 1;
}

module.exports = { runAuditAudioTranscription };
