'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const { createRequire } = require('node:module');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { pathToFileURL } = require('node:url');

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const sixEight = [6, 8];

function rawAudioEvidence(score, filename) {
  const analysis = score.audioAnalysis;
  assert.equal(analysis?.version, 1, 'Het opgeslagen project bevat de oorspronkelijke audioanalyse.');
  assert.equal(analysis.sources.length, 1);
  const [{ name, durationSeconds, passes }] = analysis.sources;
  assert.equal(name, filename);
  assert.ok(Number.isFinite(durationSeconds) && durationSeconds > 0);
  const roles = passes.map(({ role }) => role);
  assert.equal(roles[0], 'mix');
  assert.equal(new Set(roles).size, roles.length);
  const summary = [];
  for (const { role, tracks } of passes) {
    const events = tracks.flatMap((track) => track.events);
    for (const { onsetSeconds, offsetSeconds, pitch, velocity } of events) {
      assert.ok(Number.isFinite(onsetSeconds) && onsetSeconds >= 0);
      assert.ok(Number.isFinite(offsetSeconds) && offsetSeconds >= onsetSeconds && offsetSeconds <= durationSeconds + 2);
      assert.ok(Number.isInteger(pitch) && pitch >= 0 && pitch <= 127);
      assert.ok(Number.isInteger(velocity) && velocity >= 0 && velocity <= 127);
    }
    summary.push({ role, tracks: tracks.length, events: events.length, firstEvents: events.slice(0, 3) });
  }
  assert.ok(summary[0].events > 0, 'De hoofdanalyse bevat onbehandelde inzetten.');
  return { filename, durationSeconds, passes: summary, sha256: hash(JSON.stringify(analysis)) };
}

function sameRawAudio(score, expected) {
  const current = rawAudioEvidence(score, expected.filename);
  assert.equal(current.sha256, expected.sha256, 'De oorspronkelijke bronseconden blijven exact bewaard.');
  return current.sha256;
}

function batchAudioEvidence(progress, raw, profile, knownSource) {
  const stage = /^Gedeelde Dettato-sessie gestart · (\d+) analys(?:e|es)…$/;
  const transitions = progress.filter(({ detail }, index) => detail !== progress[index - 1]?.detail);
  const sessions = transitions.filter(({ detail }) => stage.test(detail));
  assert.equal(sessions.length, 1, 'Alle geplande analyses gebruikten één Dettato-proces.');
  const requests = Number(sessions[0].detail.match(stage)[1]);
  const roles = raw.passes.map(({ role }) => role);
  const plan = { rock: ['mix', 'drums', 'bass', 'other'], orchestra: ['mix', 'left', 'right'] }[profile] ?? ['mix'];
  assert.ok(requests >= roles.length && requests <= plan.length);
  if (knownSource) {
    assert.equal(requests, plan.length);
    assert.deepEqual(roles.toSorted(), plan.toSorted());
  }
  return { sessions: sessions.length, requests, roles, launch: sessions[0].detail };
}

async function saveReopenedAudio(c, file, previous) {
  await c.key('s', 'KeyS', 10);
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const saved = await fs.readFile(file, 'utf8').then(JSON.parse).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (saved) return { file: path.basename(file), sha256: sameRawAudio(saved.score, previous) };
    await delay(100);
  }
  throw Error('Het heropende audioproject is niet als nieuw bestand opgeslagen.');
}

function readPrintSignatures() {
  // Compare the VexFlow glyph contours that are actually sent to Electron's PDF printer.
  const digit = (shape) => {
    const d = shape.getAttribute('d') ?? '';
    const outline = d.match(/[A-Z]/g)?.join('');
    if (outline === 'MCCCCCCCCMCCCCMCCCC') return 8;
    if (outline !== 'MCCCCCLCCCCCCCCCCCCCCMCCCC') return null;
    const [first, second] = [...d.matchAll(/M(-?[\d.]+)\s+(-?[\d.]+)/g)].map((move) => Number(move[2]));
    return second > first ? 6 : null;
  };
  return [...document.querySelectorAll('.score-export-print g.vf-timesignature')].map((group) =>
    [...group.querySelectorAll('path')].map(digit));
}

function observePrintedMeters(c) {
  const original = c.wc.printToPDF;
  const pages = new Map();
  c.wc.printToPDF = async function (...args) {
    const meters = await c.read(`(${readPrintSignatures})()`);
    const bytes = await original.apply(this, args);
    pages.set(hash(bytes), meters);
    return bytes;
  };
  return { pages, stop: () => { c.wc.printToPDF = original; } };
}

async function inspectPdf(app, file) {
  const loader = app.isPackaged ? createRequire(path.join(process.resourcesPath, 'pdf-runtime', 'package.json')) : require;
  const { getDocument, OPS } = await import(pathToFileURL(loader.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href);
  const data = new Uint8Array(await fs.readFile(file));
  const task = getDocument({ data, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const operators = await page.getOperatorList();
    const drawingPaths = operators.fnArray.filter((op) => op === OPS.constructPath).length;
    assert.ok(drawingPaths > 0, `${path.basename(file)} bevat getekende muziek.`);
    return { pages: pdf.numPages, drawingPaths };
  } finally { await task.destroy(); }
}

async function sixEightEvidence({ app, report, reference, exports, printed }) {
  assert.deepEqual(report.settings.meter, [4, 4], 'De startinstelling biedt 6/8 niet aan als antwoord.');
  assert.deepEqual(reference?.timeSignature, sixEight);
  assert.equal(report.source.sha256Before, reference.audio.sha256, 'Gebruik de vooraf gemaakte rockproef in 6/8.');
  assert.deepEqual(report.saved.meter, sixEight);
  const rhythm = report.saved.rhythm;
  assert.ok(rhythm.measures.every(({ meter }) => String(meter) === '6,8'));
  const fullMeasures = rhythm.measures.filter(({ partial, length }) => !partial && length === 3).length;
  assert.ok(fullMeasures >= reference.rhythm.measures.length - 1, 'De herkenning vindt het grootste deel van de maatgrenzen.');
  const firstDownbeatErrorMs = Math.abs(rhythm.firstDownbeatSeconds - reference.rhythm.firstDownbeatSeconds) * 1000;
  assert.ok(rhythm.firstDownbeatSeconds !== null && firstDownbeatErrorMs <= 125, `Eerste tel wijkt ${firstDownbeatErrorMs} ms af.`);
  assert.ok(report.rawAudio.passes.some(({ firstEvents }) => firstEvents.some(({ onsetSeconds }) =>
    Math.abs((onsetSeconds - rhythm.firstDownbeatSeconds) * 4 - Math.round((onsetSeconds - rhythm.firstDownbeatSeconds) * 4)) > 1e-3)),
  'De ruwe inzetten zijn niet naar het 6/8-raster afgerond.');
  for (const { file, timeSignatures } of report.midi) {
    assert.deepEqual(timeSignatures[0]?.meter, sixEight, `${file} bevat een maatsoort-meta-event met 6/8.`);
    assert.ok(timeSignatures.every(({ meter }) => String(meter) === '6,8'), `${file} behoudt 6/8 tot het einde.`);
  }
  const pdfParts = await Promise.all(report.pdf.map(async ({ file, sha256 }) => {
    const meters = printed.pages.get(sha256);
    assert.ok(meters?.length, `Het opgeslagen ${file} komt uit een drukproef met maatsoorttekens.`);
    for (const meter of meters) assert.deepEqual(meter, sixEight, `${file} drukt de cijfers 6 en 8 af.`);
    return { file, meters, ...await inspectPdf(app, path.join(exports, file)) };
  }));
  return { measureDurationInQuarterNotes: 3, fullMeasures, firstDownbeatErrorMs, pdfParts };
}

module.exports = { rawAudioEvidence, sameRawAudio, batchAudioEvidence, saveReopenedAudio, observePrintedMeters, sixEightEvidence };
