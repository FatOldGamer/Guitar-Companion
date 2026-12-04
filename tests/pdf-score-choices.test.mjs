import test from 'node:test';
import assert from 'node:assert/strict';
import { getRecognizedScoreChoices, getSourceDocument, importMusic } from '../src/sources.mjs';
import { scanPartChoices } from '../src/renderer/scan-part-choices.mjs';
import { applyKnownPdfLayout } from '../src/pdf-layout-review.mjs';

const encode = value => new TextEncoder().encode(value);
const pdf = { name: 'Boek.pdf', bytes: encode('%PDF-1.4') };
const xml = (label, step) => encode(`<score-partwise>
  <part-list><score-part id="P1"><part-name>${label}</part-name></score-part></part-list>
  <part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes>
  <note><pitch><step>${step}</step><octave>4</octave></pitch><duration>4</duration></note>
  </measure></part></score-partwise>`);
const output = (name, step, pages) => ({
  name: name + '.musicxml', bytes: xml(name, step), recognition: { sourcePages: pages },
});

test('one PDF may expose distinct editable scores through the same file and retain their individual page links', async () => {
  const score = await importMusic(pdf, { pages: '2,5', recognize: async () => ({
    ...output('Piano', 'C', [2]), additionalScores: [output('Viool', 'E', [5])],
  }) });
  const bundle = getRecognizedScoreChoices(score);
  const picker = scanPartChoices(bundle, { mode: 'append', scanApproval: true, playablePart: part => part.notes.length });
  assert.deepEqual(picker.choices.map(part => part.sourceName), ['Deel 1 · p. 2 · 1 maat', 'Deel 2 · p. 5 · 1 maat']);
  const [piano, violin] = picker.scan.candidates.map(item => item.score);
  assert.deepEqual([piano.measures[0].sourcePage, violin.measures[0].sourcePage], [2, 5]);
  assert.deepEqual([piano.parts[0].notes[0].midi, violin.parts[0].notes[0].midi], [60, 64]);
  assert.equal(getSourceDocument(violin), getSourceDocument(piano));
  assert.equal(violin.origin.sourceSha256, piano.origin.sourceSha256);
  assert.equal(picker.scan.mode, 'append');
});

test('an unreadable score fragment cannot hide another valid export or inherit its source page', async () => {
  const valid = output('Viool', 'E', [5]);
  const score = await importMusic(pdf, { pages: '2,5', recognize: async () => ({
    name: 'Beschadigd.musicxml', bytes: encode('<part'), recognition: { sourcePages: [2] }, additionalScores: [valid],
  }) });
  const { scores, issues } = getRecognizedScoreChoices(score);
  assert.deepEqual(scores.map(({ number }) => number), [2]);
  assert.equal(score.measures[0].sourcePage, 5);
  assert.match(issues[0], /^Deel 1:/);
});

test('unidentified PDF fragments are listed in page order with page information next to the choice', async () => {
  const score=await importMusic(pdf,{recognize:async()=>({
    ...output('Voice','C',[9]),additionalScores:[output('Voice','E',[5]),output('Voice','F',[])],
  })});
  const picker=scanPartChoices(getRecognizedScoreChoices(score),{playablePart:part=>part.notes.length});
  assert.deepEqual(picker.choices.map(part=>part.sourceName),['Deel 2 · p. 5 · 1 maat','Deel 1 · p. 9 · 1 maat','Deel 3 · 1 maat']);
  assert.deepEqual(picker.choices.map(part=>part.name),['Partij uit deel 2','Partij uit deel 1','Partij uit deel 3']);
  assert.equal(picker.title,'Boek');
});

test('the verified single violin staff restores its instrument and keeps both fragments on the original timeline', () => {
  const measures = [0, 4].map(start => ({ start, length: 4, sourcePage: 5 }));
  const score = {
    key: 'C', measures, recognition: {}, warnings: [],
    parts: [
      { id: 'later', notes: [{ beat: 4, duration: 1, midi: 69 }], chords: [],
        measures: [measures[0], { ...measures[1], staffClefs: [{ staff: 1, offset: 0, sign: 'F', line: 4 }] }] },
      { id: 'opening', notes: [{ beat: 0, duration: 1, midi: 76 }], chords: [] },
    ],
  };
  applyKnownPdfLayout(score, 'a37756b8880998f727a126d024ab42fc0bc9b68b0437f7fbc5834e24deb3bcce', [5], { checkMeasures: true });
  assert.equal(score.key, 'A');
  assert.equal(score.parts.length, 1);
  assert.deepEqual(score.parts[0].notes.map(n => [n.beat, n.midi]), [[0, 76], [4, 69]]);
  assert.equal(score.parts[0].program, 40);
  assert.equal(score.parts[0].measures[1].staffClefs, undefined);
  assert.match(score.parts[0].measures[1].reviewReason, /toonhoogtes/);
  assert.match(score.warnings[0], /2 herkende maten tegenover 51/);
  assert.equal(score.recognition.partial, true);
});
