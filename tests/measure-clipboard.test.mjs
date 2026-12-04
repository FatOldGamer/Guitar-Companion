import test from 'node:test';
import assert from 'node:assert/strict';
import { copyMeasurePassage, pasteMeasurePassage } from '../src/measure-clipboard.mjs';
import { remapArrangementState } from '../src/composition-model.mjs';
import { parseProject, projectBytes } from '../src/project.mjs';
import { scoreToXml } from '../src/export.mjs';
import { parseMusicXml } from '../src/sources.mjs';
import { scoreTempoPoints, tempoAt } from '../src/tempo-model.mjs';

const note = (beat, duration, midi, extra = {}) => ({ beat, duration, midi, ...extra });
const clef = (sign, line, offset = 0) => ({ staff: 1, sign, line, offset });
const fixture = () => ({
  title: 'Bron', key: 'G', tempo: 90, origin: { filename: 'bron.pdf' },
  measures: [
    { start: 0, length: 3, numerator: 3, denominator: 4, label: '1', sourcePage: 1, sectionName: 'Intro',
      staffClefs: [clef('G', 2)] },
    { start: 3, length: 2.5, numerator: 5, denominator: 8, label: '2', sourcePage: 2,
      text: 'Rustig', staffClefs: [clef('C', 3, 0.5)], rhythmRests: [{ partId: 'g', offset: 1, duration: 0.5 }] },
    { start: 5.5, length: 4, numerator: 4, denominator: 4, label: '3', sourcePage: 3 },
  ],
  tempoMap: [{ beat: 0, bpm: 90 }, { beat: 4, bpm: 100 }, { beat: 5.5, bpm: 120, transition: 'linear' }],
  parts: [
    { id: 'g', name: 'Gitaar', instrument: 'guitar', notes: [
      note(0, 0.5, 65), note(3, 1, 67, { sourceId: 'pdf-a', sourceHref: 'original-2', slurs: [{ number: 1, type: 'start' }] }),
      note(4.5, 0.5, 69, { slurs: [{ number: 1, type: 'stop' }] }), note(5.5, 2, 70),
    ], chords: [{ beat: 3, duration: 2.5, symbol: 'G7' }], graceNotes: [{ beat: 3, midi: 66 }] },
    { id: 'p', name: 'Piano', instrument: 'piano', notes: [note(0, 1, 49), note(3, 1, 51), note(5.5, 1, 53)], chords: [] },
    { id: 'other', name: 'Losse partij', independent: true, measures: [{ start: 0, length: 4, numerator: 4, denominator: 4 }],
      notes: [note(0, 1, 72)], chords: [] },
  ],
});

test('copy and paste before preserves the mixed meter, notes, annotations and selected part IDs after switching active parts', () => {
  const score = fixture(), before = structuredClone(score);
  const passage = copyMeasurePassage(score, 'g', { first: 1 });
  const result = pasteMeasurePassage(score, 'p', passage, { measureIndex: 2, side: 'before', matchParts: true });
  const [guitar, piano, separate] = result.score.parts;
  assert.deepEqual(score, before);
  assert.deepEqual(result.measureIndices, [2]);
  assert.deepEqual(result.score.measures.map(({ start, numerator, denominator }) => [start, numerator, denominator]),
    [[0, 3, 4], [3, 5, 8], [5.5, 5, 8], [8, 4, 4]]);
  assert.deepEqual(guitar.notes.map(({ beat, duration, midi }) => [beat, duration, midi]),
    [[0, 0.5, 65], [3, 1, 67], [4.5, 0.5, 69], [5.5, 1, 67], [7, 0.5, 69], [8, 2, 70]]);
  assert.deepEqual(piano.notes.map(({ beat, midi }) => [beat, midi]), [[0, 49], [3, 51], [5.5, 51], [8, 53]]);
  assert.equal(guitar.notes[3].sourceHref, undefined);
  assert.deepEqual(guitar.notes[3].slurs, [{ number: 1, type: 'start' }]);
  assert.deepEqual(guitar.notes[4].slurs, [{ number: 1, type: 'stop' }]);
  assert.ok(guitar.chords.some(({ beat, symbol, duration }) => beat === 5.5 && symbol === 'G7' && duration === 2.5));
  assert.deepEqual(guitar.graceNotes.map(({ beat }) => beat), [3, 5.5]);
  assert.equal(guitar.measures[2].text, 'Rustig');
  assert.equal(guitar.measures[2].sourcePage, undefined);
  assert.equal(guitar.measures[2].sourceMeasureIndex, null);
  assert.deepEqual(guitar.measures[2].rhythmRests, [{ partId: 'g', offset: 1, duration: 0.5 }]);
  assert.equal(separate.measures.length, 1);
  assert.deepEqual(separate.notes, before.parts[2].notes);
  assert.equal(result.partMappings.has('other'), false);
  assert.deepEqual(result.noteIds, ['source:2']);
  assert.deepEqual(result.mapping.parts.g.sourceNoteToEdited, [[0], [1], [2], [5]]);
  assert.deepEqual(parseProject(projectBytes(result.score, 'p', {})).score, result.score);
});

test('cross-project paste after maps to the active track only and restores following clef/tempo', async () => {
  const source = fixture(), passage = copyMeasurePassage(source, 'g', { first: 0, last: 1 });
  const target = fixture();
  target.title = 'Doel'; target.origin.filename = 'doel.pdf';
  target.parts[1].measures = target.measures.map((bar) => ({ ...bar, staffClefs: [clef('F', 4)] }));
  const result = pasteMeasurePassage(target, 'p', passage, { measureIndex: 0, side: 'after' });
  const [guitar, piano] = result.score.parts;
  assert.equal(result.score.origin.filename, 'doel.pdf');
  assert.deepEqual(result.measureIndices, [1, 2]);
  assert.deepEqual(guitar.notes.map(({ beat, midi }) => [beat, midi]), [[0, 65], [8.5, 67], [10, 69], [11, 70]]);
  assert.deepEqual(piano.notes.map(({ beat, midi }) => [beat, midi]), [[0, 49], [3, 65], [6, 67], [7.5, 69], [8.5, 51], [11, 53]]);
  assert.deepEqual(piano.measures[1].staffClefs, [clef('G', 2)]);
  assert.deepEqual(piano.measures[2].staffClefs, [clef('C', 3, 0.5)]);
  assert.deepEqual(piano.measures[3].staffClefs, [clef('F', 4)]);
  assert.equal(result.score.measures[1].staffClefs, undefined);
  assert.deepEqual(piano.measures[2].rhythmRests, [{ partId: 'p', offset: 1, duration: 0.5 }]);
  const tempo = scoreTempoPoints(result.score);
  assert.equal(tempoAt(tempo, 7.75), tempoAt(scoreTempoPoints(source), 4.75));
  assert.equal(tempoAt(tempo, 8.5), 90);
  const state = remapArrangementState({ practice: { firstMeasure: 2, lastMeasure: 3 } }, result.partMappings.get('g')).state;
  assert.deepEqual(state.practice, { firstMeasure: 4, lastMeasure: 5 });
  const xml = new TextDecoder().decode(scoreToXml({ ...result.score, parts: [piano] }));
  const imported = await parseMusicXml(xml);
  assert.ok(imported.parts[0].notes.some(({ beat, midi }) => beat === 6 && midi === 67));
});

test('copying into an independent part inserts only into that written timeline', () => {
  const score = fixture(), passage = copyMeasurePassage(score, 'g', { first: 1 });
  const result = pasteMeasurePassage(score, 'other', passage, { measureIndex: 0, side: 'after' });
  assert.deepEqual(result.score.measures, score.measures);
  assert.deepEqual(result.score.parts.slice(0, 2), score.parts.slice(0, 2));
  const part = result.score.parts[2];
  assert.equal(part.independent, true);
  assert.deepEqual(part.measures.map(({ start, length }) => [start, length]), [[0, 4], [4, 2.5]]);
  assert.deepEqual(part.notes.map(({ beat, midi }) => [beat, midi]), [[0, 72], [4, 67], [5.5, 69]]);
  assert.equal(result.partMappings.size, 1);
  assert.deepEqual(parseProject(projectBytes(result.score, 'other', {})).score, result.score);
});

test('a rest-only source can be pasted as a complete bar without deleting adjacent sound', () => {
  const score = fixture();
  score.parts[0].notes = score.parts[0].notes.filter(({ beat }) => beat < 3 || beat >= 5.5);
  score.parts[0].chords = [];
  const passage = copyMeasurePassage(score, 'g', { first: 1 });
  const result = pasteMeasurePassage(score, 'g', passage, { measureIndex: 0, side: 'before' });
  assert.deepEqual(result.measureIndices, [0]);
  assert.deepEqual(result.noteIds, []);
  assert.deepEqual(result.score.parts[0].notes.map(({ beat }) => beat), [2.5, 8]);
  assert.equal(result.score.parts[0].chords.length, 0);
});

test('pasting at an unchanged tempo introduces no redundant beginning or ending mark', () => {
  const score = fixture();
  score.tempoMap = [{ beat: 0, bpm: 90 }];
  const passage = copyMeasurePassage(score, 'g', { first: 0 });
  const result = pasteMeasurePassage(score, 'g', passage, { measureIndex: 1, side: 'before' });
  assert.deepEqual(result.score.tempoMap, score.tempoMap);
});
