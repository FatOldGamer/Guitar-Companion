import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { extractContours, nearest, openScore, pageExamples } from './audit-d37-paths-shapes.mjs';
import { readVectorPage } from './audit-d37-paths-score.mjs';

const [corpus, heldOut, referenceFile, output] = process.argv.slice(2);
const useContext = process.argv.includes('--context');
const checkedProject = process.argv.find((argument) => argument.startsWith('--project='))?.slice(10);
assert.ok(corpus && heldOut && referenceFile && output,
  'Geef de map Bladmuziek, de te toetsen PDF, het D35-maatregister met bronwaarden en een uitvoerpad op.');

// Documenten uit de toetsset worden nooit aan het model toegevoegd.
const fit = [['2ndRegimentNGNJ.pdf', [3]], ['AmIWastingMyTime.pdf', [2]], ['debussyfirstarabesque.pdf', [1, 2, 3, 4]]];
const check = [['AtShrineRose.pdf', [2]], ['Aurora.pdf', [3]]];
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function examples(book) {
  const [name, pages] = book;
  const task = await openScore(path.join(corpus, name));
  try {
    const doc = await task.promise, samples = [];
    for (const number of pages) {
      const page = await doc.getPage(number);
      samples.push(...await pageExamples(page, await page.getOperatorList()));
      page.cleanup();
    }
    return { name, pages, samples };
  } finally { await task.destroy(); }
}

const teachingBooks = await Promise.all(fit.map(examples));
const checkingBooks = await Promise.all(check.map(examples));
const corpusHashes = await Promise.all(fit.map(async ([name]) => digest(await fs.readFile(path.join(corpus, name)))));
const testHash = digest(await fs.readFile(heldOut));
assert.ok(!corpusHashes.includes(testHash), 'Het toetsbestand komt overeen met een trainingsbestand.');
const model = new Map();
for (const { samples } of teachingBooks) for (const item of samples) model.set(`${item.font}/${item.label}`, item);
const learned = [...model.values()];
assert.ok(learned.length > 10, 'Te weinig gelabelde vormen in Bladmuziek gevonden.');

const training = teachingBooks.map(({ name, pages, samples }) => ({ name, pages, shapes: samples.map(({ font, label, observations }) => ({ font, label, observations })) }));
const glyphTests = checkingBooks.map(({ name, pages, samples }) => {
  const predictions = samples.map((shape) => {
    const otherFonts = learned.filter((model) => model.font !== shape.font);
    return { font: shape.font, label: shape.label, observations: shape.observations, prediction: nearest(learned, shape)[0],
      crossFont: otherFonts.some((candidate) => candidate.label === shape.label) ? nearest(otherFonts, shape)[0] : null };
  });
  const learnedClass = new Set(learned.map(({ label }) => label));
  const checked = predictions.filter(({ label }) => learnedClass.has(label));
  return { name, pages, allOccurrences: predictions.reduce((sum, p) => sum+p.observations, 0),
    testedOccurrences: checked.reduce((sum, p) => sum+p.observations, 0),
    correctOccurrences: checked.filter((p) => p.label === p.prediction.label).reduce((sum, p) => sum+p.observations, 0),
    crossFontTested: checked.filter((p) => p.crossFont !== null).reduce((sum, p) => sum+p.observations, 0),
    crossFontCorrect: checked.filter((p) => p.crossFont?.label === p.label).reduce((sum, p) => sum+p.observations, 0), predictions };
});

const task = await openScore(heldOut);
const pages = [];
try {
  const doc = await task.promise;
  let state = { key: null, clef: null, meter: null };
  for (let number = 1; number <= doc.numPages; number++) {
    const page = await doc.getPage(number), operators = await page.getOperatorList();
    const contours = extractContours(page, operators);
    const read = readVectorPage(contours, page.getViewport({ scale: 1 }).width, learned, state, useContext);
    state = read.state;
    pages.push({ number, textOperators: operators.fnArray.filter((op) => op === OPS.showText).length,
      contours: contours.length, systems: read.systems });
    page.cleanup();
  }
} finally { await task.destroy(); }

// The reference is opened only after recognition and never supplies labels or counts to the recognizer.
const reference = JSON.parse(await fs.readFile(referenceFile, 'utf8'));
assert.equal(reference.sha256, testHash, 'Het D35-maatregister hoort bij een andere PDF.');
const project = checkedProject ? JSON.parse(await fs.readFile(checkedProject, 'utf8')) : null;
if (project) assert.equal(project.score.measures.length, reference.measures.length, 'Het referentieproject hoort bij een andere telling.');
const readBars = pages.flatMap(({ systems }) => systems).flatMap(({ measures }) => measures);
const compare = reference.measures.map(({ measure, reference: notes }, i) => {
  const read = readBars[i];
  return { measure, exact: !!read && JSON.stringify(notes) === JSON.stringify(read.notes), notes, candidate: read?.notes ?? [],
    problems: read?.problems ?? [], readBeats: read?.clock ?? null, sourceBeats: project?.score.measures[i].length ?? null,
    lengthExact: project ? read?.clock === project.score.measures[i].length : null };
});
const metrics = { sourceFile: heldOut, sourceSha256: testHash, sourceMeasures: reference.measures.length,
  reconstructedMeasures: readBars.length, exactMeasures: compare.filter(({ exact }) => exact).length,
  closedClocks: readBars.filter(({ closed }) => closed).length,
  sourceNotes: compare.reduce((n, measure) => n+measure.notes.length, 0),
  reconstructedNotes: readBars.reduce((n, measure) => n+measure.notes.length, 0),
  exactIncludingMeasureLength: project ? compare.filter(({ exact, lengthExact }) => exact && lengthExact).length : null,
};
await fs.writeFile(output, JSON.stringify({ experimental: true, contextRecovery: useContext, training, learnedLabels: [...new Set(learned.map((s) => s.label))].sort(),
  templateCount: learned.length, glyphTests, metrics, compare, pages }, null, 2)+'\n');
console.log(JSON.stringify({ templates: learned.length, glyphTests: glyphTests.map(({ predictions, ...counts }) => counts), metrics }, null, 2));
