import assert from 'node:assert/strict';
import test from 'node:test';
import { reviewPrintedChordAttacks, reviewRecognizedPdfChords } from '../src/pdf-chord-review.mjs';
import { sourceReviewIssues } from '../src/source-review.mjs';
import { arrangeScore } from '../src/arrangement.mjs';
import { chordChanges } from '../src/notation.mjs';
import { parseProject, projectBytes } from '../src/project.mjs';
import edition from '../src/transcriptions/amazing-grace-printed-chords.json' with { type: 'json' };

function document(chords, measureCount = chords.length) {
  const measures = Array.from({ length: measureCount }, (_, index) => ({
    label: String(index + 1), start: index * 3, length: 3, numerator: 3, denominator: 4,
  }));
  const notes = chords.flatMap((pitches, index) => pitches.map((midi) => ({ beat: index * 3, duration: 3, midi })));
  const part = { id: 'voice', name: 'Voice', notes, chords: [] };
  return { title: 'Bronproef', tempo: 84, key: 'G', measures, parts: [part], recognition: {}, warnings: [] };
}

test('printed chord comparison respects shell voicings, monophony and differing transposition', () => {
  const score = document([[55,59,62],[62,66,72],[55],[55,59,62],[55,59,62]]);
  const [part] = score.parts;
  reviewPrintedChordAttacks(score, part, [
    { measureIndex: 0, offset: 0, symbol: 'G/B' },
    { measureIndex: 1, offset: 0, symbol: 'D7' },
    { measureIndex: 2, offset: 0, symbol: 'D7' },
    { measureIndex: 3, offset: 0, symbol: 'D7' },
    { measureIndex: 4, offset: 1, symbol: 'D7' },
  ]);
  const result = sourceReviewIssues(score, part.id);
  assert.deepEqual(result.map(row => row.measure), [3]);
  assert.match(result[0].reason, /PDF vermeldt D7.*G–B–D/);
  assert.equal(part.chords.length, 0);
  assert.equal(part.notes.length, 13);
  const transposed = document([[55,59,62]]);
  transposed.parts[0].sourceNotation = { transpositions: [{ chromatic: -2 }] };
  reviewPrintedChordAttacks(transposed, transposed.parts[0], [{ measureIndex: 0, offset: 0, symbol: 'D7' }]);
  assert.deepEqual(sourceReviewIssues(transposed, 'voice'), []);
});

test('independent source labels report a mismatched measure count without comparing misaligned chords', () => {
  const score = document([[55,59,62],[55,59,62],[62,66,72],[],[],[55,59,62],[55,59,62],[62,66,72]], 21);
  score.recognition = { sourceSha256: edition.sha256, sourcePages: [1,2] };
  const original = structuredClone(score.parts[0].notes);
  reviewRecognizedPdfChords(score, {});
  assert.equal(score.recognition.printedMeasureCount, 13);
  assert.match(score.warnings[0], /13 gedrukte maten.*21/);
  const issues = sourceReviewIssues(score, 'voice');
  assert.deepEqual(issues, []);
  assert.deepEqual(score.parts[0].notes, original);
});

test('automatic vector chord comparison requires verified location and unambiguous offset', () => {
  const score = document([[55,59,62],[55,59,62],[55,59,62]]);
  reviewRecognizedPdfChords(score, {
    pdfMeasurePositions: { partId: 'voice', measures: [
      { measureIndex: 0, page: 1, left: .1, right: .3, top: .1, bottom: .2 },
      { measureIndex: 1, page: 1, left: .3, right: .6, top: .1, bottom: .2 },
    ] },
    pdfChords: [{ partId: 'voice', chords: [
      { measureIndex: 0, offset: 0, symbol: 'D7' },
      { measureIndex: 1, offset: 0, symbol: 'D7', estimated: true },
      { measureIndex: 2, offset: 0, symbol: 'D7' },
    ] }],
  });
  assert.deepEqual(sourceReviewIssues(score, 'voice').map(row => row.measure), [0]);
});

test('marks missing chords and prints the recognized G return on the aligned Amazing Grace part', () => {
  const pitches = { G: [55,59,62], D7: [62,66,72], C: [60,64,67] };
  const score = document(edition.symbols.map((symbol) => pitches[symbol]));
  score.recognition = { sourceSha256: edition.sha256, sourcePages: [1,2] };
  const part = score.parts[0];
  part.chords = [1,2,3,4,6,7,10,12].map((number) => ({ beat: (number - 1) * 3, symbol: edition.symbols[number-1] }));
  const previous = structuredClone(part.chords);
  reviewRecognizedPdfChords(score, {});
  const issues = sourceReviewIssues(score, part.id);
  assert.deepEqual(issues.map((row) => row.measure + 1), [9,13]);
  assert.match(issues[0].reason, /maat 9 heeft C.*ontbreekt/i);
  assert.match(issues[1].reason, /maat 13 heeft G.*ontbreekt/i);
  assert.deepEqual(part.chords.filter(chord=>chord.printedSourceChange).map(chord=>chord.beat), [27]);
  assert.deepEqual(part.chords.map(({ beat, symbol }) => ({ beat, symbol })), previous);
  const saved = parseProject(projectBytes(score, part.id, {}));
  const printable = arrangeScore(saved.score, part.id, { targetKey: 'A' }).part.chords;
  assert.deepEqual(chordChanges(printable).map(chord=>chord.beat), [0,6,9,15,18,27,33]);
  assert.equal(printable.find(chord=>chord.beat===27)?.symbol, 'A');
});
