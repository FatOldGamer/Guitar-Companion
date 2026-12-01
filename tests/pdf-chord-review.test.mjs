import assert from 'node:assert/strict';
import test from 'node:test';
import { reviewPrintedChordAttacks, reviewRecognizedPdfChords } from '../src/pdf-chord-review.mjs';
import { sourceReviewIssues } from '../src/source-review.mjs';
import edition from '../src/transcriptions/amazing-grace-printed-chords.json' with { type: 'json' };

function document(chords, measureCount = chords.length) {
  const measures = Array.from({ length: measureCount }, (_, index) => ({
    label: String(index + 1), start: index * 3, length: 3, numerator: 3, denominator: 4,
  }));
  const notes = chords.flatMap((pitches, index) => pitches.map((midi) => ({ beat: index * 3, duration: 3, midi })));
  const part = { id: 'voice', name: 'Voice', notes, chords: [] };
  return { measures, parts: [part], recognition: {}, warnings: [] };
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

test('independent source labels expose the mismatch on both Amazing Grace measures by hash', () => {
  const score = document([[55,59,62],[55,59,62],[62,66,72],[],[],[55,59,62],[55,59,62],[62,66,72]], 21);
  score.recognition = { sourceSha256: edition.sha256, sourcePages: [1,2] };
  const original = structuredClone(score.parts[0].notes);
  reviewRecognizedPdfChords(score, {});
  assert.equal(score.recognition.printedMeasureCount, 13);
  assert.match(score.warnings[0], /13 gedrukte maten.*21/);
  const issues = sourceReviewIssues(score, 'voice');
  assert.deepEqual(issues.map(row => row.measure+1), [6,8]);
  assert.match(issues[0].reason, /maat 6 heeft D7.*G–B–D/);
  assert.match(issues[1].reason, /maat 8 heeft G.*D–F#–C/);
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
