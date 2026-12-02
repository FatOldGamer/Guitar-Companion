import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { extractContours, openScore, pageExamples } from './audit-d37-paths-shapes.mjs';
import { readVectorPage } from './audit-d37-paths-score.mjs';

const [trainingFolder, sourceFolder, archiveFolder, output] = process.argv.slice(2);
assert.ok(trainingFolder && sourceFolder && archiveFolder && output,
  'Geef de trainingsmap, de originele PDF-map, het referentiearchief en het JSON-uitvoerpad op.');

const trainingInputs = [['2ndRegimentNGNJ.pdf', [3]], ['AmIWastingMyTime.pdf', [2]], ['debussyfirstarabesque.pdf', [1, 2, 3, 4]]];
const developmentPdf = 'Baby brown C met modulaties.pdf';
const digest = (data) => createHash('sha256').update(data).digest('hex');
const close = (left, right) => Number.isFinite(left) && Number.isFinite(right) && Math.abs(left-right) < 1e-6;
const ordered = (notes) => notes.toSorted(([beatA, durationA, midiA], [beatB, durationB, midiB]) =>
  beatA-beatB || midiA-midiB || durationA-durationB);
const matches = (left, right) => left.length === right.length && left.every(([beat, duration, midi], i) =>
  midi === right[i][2] && close(beat, right[i][0]) && close(duration, right[i][1]));

async function loadTraining() {
  const books = [];
  const templates = new Map();
  for (const [file, pages] of trainingInputs) {
    const trainingFile = path.join(trainingFolder, file);
    const task = await openScore(trainingFile);
    try {
      const doc = await task.promise;
      for (const number of pages) {
        const page = await doc.getPage(number);
        for (const item of await pageExamples(page, await page.getOperatorList())) {
          templates.set(`${item.font}/${item.label}`, item);
        }
        page.cleanup();
      }
    } finally { await task.destroy(); }
    books.push({ file, sha256: digest(await readFile(trainingFile)), pages });
  }
  assert.equal(templates.size, 40, 'De vaste D37-trainingsset moet 40 sjablonen geven.');
  return { books, templates: [...templates.values()] };
}

async function recognize(file, templates) {
  const task = await openScore(file);
  try {
    const doc = await task.promise;
    const pages = [];
    let state = { key: null, clef: null, meter: null };
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      const list = await page.getOperatorList();
      const contours = extractContours(page, list);
      const { state: nextState, systems } = readVectorPage(contours, page.getViewport({ scale: 1 }).width, templates, state, true);
      const count = (op) => list.fnArray.filter((entry) => entry === op).length;
      pages.push({ number, textOperators: count(OPS.showText), contours: contours.length, systems: systems.length,
        measures: systems.flatMap(({ measures }) => measures) });
      page.cleanup();
      state = nextState;
    }
    return pages;
  } finally { await task.destroy(); }
}

function referenceMeasures({ score, partId }) {
  const part = score.parts.find(({ id }) => id === partId);
  assert.ok(part, 'De gearchiveerde bronpartij ontbreekt in het project.');
  const notes = part.notes.toSorted((left, right) => left.beat-right.beat);
  let noteIndex = 0;
  return score.measures.map(({ start, length }, index) => {
    const nextStart = score.measures[index+1]?.start ?? Infinity;
    const bar = [];
    while (noteIndex < notes.length && notes[noteIndex].beat < nextStart-1e-6) {
      const { beat, duration, midi, sourceWrittenMidi } = notes[noteIndex++];
      assert.ok(beat >= start-1e-6, 'De gearchiveerde noot ligt voor de maat waarin hij staat.');
      if (Number.isFinite(midi)) bar.push([beat-start, duration, sourceWrittenMidi ?? midi]);
    }
    return { length, notes: ordered(bar) };
  });
}

function comparePageOrder(pages, expected) {
  const reconstructed = pages.flatMap(({ measures }) => measures);
  const sourceSequence = expected.flatMap(({ notes }) => notes);
  const candidateSequence = reconstructed.flatMap(({ notes }) => ordered(notes));
  const checks = expected.map(({ length, notes }, index) => {
    const bar = reconstructed[index];
    const candidateNotes = ordered(bar?.notes ?? []);
    const exactNotes = Boolean(bar) && matches(notes, candidateNotes);
    const exactLength = Boolean(bar) && close(length, bar.clock);
    return { measure: index+1, exactNotes, exactLength, sourceLength: length, candidateLength: bar?.clock ?? null,
      sourceNotes: notes, candidateNotes, problems: bar?.problems ?? ['Geen maat op deze index'] };
  });
  return { referenceMeasures: expected.length, reconstructedMeasures: reconstructed.length,
    exactNotes: checks.filter((entry) => entry.exactNotes).length,
    exactLength: checks.filter((entry) => entry.exactLength).length,
    exactBoth: checks.filter((entry) => entry.exactNotes && entry.exactLength).length,
    referenceNotes: sourceSequence.length, reconstructedNotes: candidateSequence.length,
    sequencePitchMatches: sourceSequence.filter(([, , midi], i) => midi === candidateSequence[i]?.[2]).length,
    sequenceDurationMatches: sourceSequence.filter(([, duration], i) => close(duration, candidateSequence[i]?.[1])).length,
    firstDifference: checks.find((entry) => !entry.exactNotes || !entry.exactLength) ?? null,
    checks };
}

const { books, templates } = await loadTraining();
const archiveFile = path.join(archiveFolder, 'Controle', 'publicatie.json');
const archiveData = await readFile(archiveFile);
const publication = JSON.parse(archiveData);
const sourceCases = publication.sources.filter((entry) => entry.name !== developmentPdf);
const cases = [];
const excluded = [{ name: developmentPdf, reason: 'Eerder gebruikt bij het uitwerken van de D37-herkenner.' }];
for (const record of sourceCases) {
  if (record.status !== 'gecontroleerd' || record.parts.length !== 1) {
    excluded.push({ name: record.name, reason: 'De maatvolgordemeting is alleen geschikt voor één gearchiveerde partij.' });
    continue;
  }
  const file = path.join(sourceFolder, record.name);
  const sha256 = digest(await readFile(file));
  assert.equal(sha256, record.sha256, record.name);
  assert.ok(books.every((book) => book.sha256 !== sha256), record.name);
  const pages = await recognize(file, templates);
  assert.equal(pages.length, record.pages, record.name);
  // Open the reference only after recognition to avoid feeding note and measure labels into the model.
  const referenceRelative = record.parts[0].files.project;
  const reference = await readFile(path.join(archiveFolder, referenceRelative));
  const referenceSha256 = digest(reference);
  assert.equal(referenceSha256, publication.files[referenceRelative], referenceRelative);
  const scoreProof = comparePageOrder(pages, referenceMeasures(JSON.parse(reference)));
  cases.push({ name: record.name, sha256, referenceRelative, referenceSha256,
    pages: pages.map(({ measures, ...meta }) => ({ ...meta, measures: measures.length })), ...scoreProof });
}

const sum = (name, records = cases) => records.reduce((total, entry) => total+entry[name], 0);
const correctCount = (entry) => entry.referenceMeasures === entry.reconstructedMeasures;
const exactScore = (entry) => correctCount(entry) && entry.referenceMeasures === entry.exactBoth;
const pathOnly = cases.filter(({ pages }) => pages.every(({ textOperators, contours }) => textOperators === 0 && contours > 0));
function overview(records) {
  return { files: records.length, pages: records.reduce((count, item) => count+item.pages.length, 0),
    correctMeasureCount: records.filter(correctCount).length, exactScores: records.filter(exactScore).length,
    referenceMeasures: sum('referenceMeasures', records), reconstructedMeasures: sum('reconstructedMeasures', records),
    exactNotesAtSameIndex: sum('exactNotes', records), exactLengthAtSameIndex: sum('exactLength', records),
    exactNotesAndLengthAtSameIndex: sum('exactBoth', records),
    referenceNotes: sum('referenceNotes', records), reconstructedNotes: sum('reconstructedNotes', records),
    pitchMatchesInNoteOrder: sum('sequencePitchMatches', records), durationMatchesInNoteOrder: sum('sequenceDurationMatches', records) };
}

const summaries = { allSinglePart: overview(cases), pathOnly: overview(pathOnly) };
const releaseGate = { allHeldoutMeasureCountsCorrect: pathOnly.length > 0 && pathOnly.every(correctCount),
  noteClockComparison: 'Inzet in maat, duur en geschreven MIDI. Vergelijking per index zonder heruitlijning.' };
const recognizerFiles = ['audit-d37-paths-shapes.mjs', 'audit-d37-paths-score.mjs'];
const recognizerHashes = await Promise.all(recognizerFiles.map(async (file) =>
  [file, digest(await readFile(path.join(import.meta.dirname, file)))]));
await writeFile(output, JSON.stringify({ experimental: true, recognizer: 'Unmodified D37 with context recovery',
  recognizerSha256: Object.fromEntries(recognizerHashes),
  archiveSha256: digest(archiveData), training: books, excluded, summaries, releaseGate, cases }, null, 2)+'\n');
console.log(JSON.stringify({ summaries, excluded, releaseGate }, null, 2));
