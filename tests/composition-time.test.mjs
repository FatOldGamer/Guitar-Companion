import test from 'node:test';
import assert from 'node:assert/strict';
import { arrangeScore, createArrangementOptions } from '../src/arrangement.mjs';
import { insertCompositionTime } from '../src/composition-time.mjs';
import { applyArrangedCompositionOperation } from '../src/composition-session.mjs';
import { measureRhythmStatus } from '../src/measure-rhythm.mjs';
import { parseProject, projectBytes } from '../src/project.mjs';
import { copyNotePassage, pastedNotes } from '../src/renderer/note-keyboard.mjs';

const grid = () => [0, 4, 8].map((start) => ({ start, length: 4, numerator: 4, denominator: 4 }));
const note = (beat, midi, duration = 1) => ({ beat, duration, midi });
const fixture = () => ({
  title: 'Tijd invoegen', key: 'C', tempo: 100, measures: grid(),
  tempoMap: [{ beat: 0, bpm: 100 }, { beat: 2, bpm: 110 }, { beat: 4, bpm: 120 }],
  parts: [
    { id: 'g', name: 'Gitaar', instrument: 'guitar', notes: [note(0, 60), note(1, 62), note(2, 64), note(3, 65), note(4, 67)],
      chords: [{ beat: 2, symbol: 'G7', duration: 1 }] },
    { id: 'b', name: 'Bas', instrument: 'bass', notes: [note(2, 35, 2), note(4, 36)], chords: [] },
    { id: 'i', name: 'Losse partij', independent: true, title: 'Losse partij', key: 'C', mode: 'major', tempo: 100,
      tempoMap: [], origin: {}, rhythmUnknown: false, warnings: [], measures: grid(),
      notes: [note(2, 50), note(4, 51)], chords: [] },
  ],
});

test('a fifth quarter grows a written 4/4 bar and shifts the next shared bar without shortening any note', () => {
  const score = fixture();
  Object.assign(score.measures[0], { text: 'Intro', repeatStart: true, rhythmRests: [{ offset: 2, duration: 1, partId: 'b' }],
    staffClefs: [{ staff: 1, offset: 2, sign: 'F', line: 4, octaveChange: 0 }] });
  const before = structuredClone(score);
  const edited = insertCompositionTime(score, 'g', { measureIndex: 0, beat: 2, duration: 1, note: { midi: 63 } });
  const [g, b, separate] = edited.score.parts, [bar] = edited.score.measures;
  assert.deepEqual(score, before);
  assert.deepEqual([bar.numerator, bar.denominator, bar.length, bar.rhythmDraft], [4, 4, 5, true]);
  assert.deepEqual(edited.score.measures.map(({ start }) => start), [0, 5, 9]);
  assert.deepEqual(g.notes.map(({ beat, midi, duration }) => [beat, midi, duration]),
    [[0, 60, 1], [1, 62, 1], [2, 63, 1], [3, 64, 1], [4, 65, 1], [5, 67, 1]]);
  assert.deepEqual(g.chords, [{ beat: 3, symbol: 'G7', duration: 1 }]);
  assert.deepEqual(b.notes, [note(2, 35, 2), note(5, 36)]);
  assert.deepEqual(separate, score.parts[2]);
  assert.deepEqual(bar.rhythmRests, before.measures[0].rhythmRests);
  assert.equal(bar.staffClefs[0].offset, 3);
  assert.equal(bar.text, 'Intro');
  assert.equal(bar.repeatStart, true);
  assert.deepEqual(edited.score.tempoMap.map(({ beat }) => beat), [0, 3, 5]);
  assert.deepEqual(edited.noteIds, ['source:2']);
  assert.deepEqual(edited.mapping.parts.g.sourceNoteToEdited, [[0], [1], [3], [4], [5]]);
  assert.equal(edited.mapping.mapBeat(2), 3);
  assert.equal(edited.partMappings.get('b').mapBeat(2), 2);
  assert.equal(edited.partMappings.get('b').mapBeat(4), 5);
  assert.equal(edited.partMappings.has('i'), false);
  assert.deepEqual(parseProject(projectBytes(edited.score, 'g', {})).score, edited.score);
});

test('a measure consumes its own unused capacity first and preserves begins and durations across voices', () => {
  const score = fixture();
  score.parts[0].notes = [note(0, 60, 2), { ...note(1, 64, 2), voice: '2' }, note(4, 67)];
  score.parts[0].chords = [];
  score.tempoMap = [{ beat: 0, bpm: 100 }, { beat: 4, bpm: 120 }];
  const edited = insertCompositionTime(score, 'g', { measureIndex: 0, beat: 1, duration: 1, note: { midi: 62 } });
  assert.equal(edited.growth, 0);
  assert.equal(edited.overflow, 0);
  assert.deepEqual(edited.score.measures.map(({ start, length }) => [start, length]), [[0, 4], [4, 4], [8, 4]]);
  assert.deepEqual(edited.score.parts[0].notes, [
    note(0, 60, 2), { ...note(1, 62), voice: '1', staff: 1 }, { ...note(2, 64, 2), voice: '2' }, note(4, 67),
  ]);
  assert.deepEqual(edited.score.parts[1], score.parts[1]);
});

test('opening a gap between tied notes separates their attacks while later adjoining ties remain', () => {
  const score = fixture();
  score.parts[0].notes = [
    { ...note(0, 60), tieStart: true },
    { ...note(1, 60), tieEnd: true },
    { ...note(2, 64), tieStart: true },
    { ...note(3, 64), tieEnd: true },
  ];
  const result = insertCompositionTime(score, 'g', { measureIndex: 0, beat: 1, duration: 1, note: { midi: 62 } });
  const [first, , afterCut, laterStart, laterStop] = result.score.parts[0].notes;
  assert.equal(first.tieStart, undefined);
  assert.equal(afterCut.tieEnd, undefined);
  assert.equal(laterStart.tieStart, true);
  assert.equal(laterStop.tieEnd, true);
});

test('time inserted at an independent bar end uses the active part grid and tempo only', () => {
  const score = fixture();
  score.parts[2].tempoMap = [{ beat: 0, bpm: 120 }, { beat: 4, bpm: 130 }];
  const edited = insertCompositionTime(score, 'i', { measureIndex: 0, beat: 4, duration: 0.5, note: { midi: 66 } });
  assert.deepEqual(edited.score.measures, score.measures);
  assert.deepEqual(edited.score.tempoMap, score.tempoMap);
  assert.deepEqual(edited.score.parts.slice(0, 2), score.parts.slice(0, 2));
  assert.deepEqual(edited.score.parts[2].measures.map(({ start }) => start), [0, 4.5, 8.5]);
  assert.deepEqual(edited.score.parts[2].notes.map(({ beat, midi }) => [beat, midi]), [[2, 50], [4, 66], [4.5, 51]]);
  assert.deepEqual(edited.score.parts[2].tempoMap.map(({ beat }) => beat), [0, 4.5]);
  assert.throws(() => insertCompositionTime(score, 'i', { measureIndex: 1, beat: 2, duration: 1 }), /Kies een plek/);
});

test('part-specific clefs and keys stay on their shared MusicXML timeline', () => {
  const score = fixture(), partId = 'g';
  score.parts[0].measures = grid();
  score.parts[0].measures[0].staffClefs = [{ staff: 1, offset: 2, sign: 'F', line: 4, octaveChange: 0 }];
  score.parts[1].measures = grid();
  score.parts[1].measures[0].staffClefs = [{ staff: 1, offset: 2, sign: 'C', line: 3, octaveChange: 0 }];
  score.parts[1].measures[1].key = 'F';
  const settings = createArrangementOptions(score, partId, { mode: 'original' });
  const arranged = arrangeScore(score, partId, settings);
  const result = applyArrangedCompositionOperation(score, partId, arranged, settings, { measureIndices: [0] },
    { type: 'insert-time', measureIndex: 0, beat: 1, duration: 1, note: { midi: 63 } });
  const [guitar, bass, separate] = result.score.parts;
  assert.equal(guitar.independent, undefined);
  assert.deepEqual(result.score.measures.map(({ length, start }) => [length, start]), [[5, 0], [4, 5], [4, 9]]);
  assert.equal(result.score.measures[0].staffClefs, undefined);
  assert.equal(guitar.measures[0].staffClefs[0].offset, 3);
  assert.equal(bass.measures[0].staffClefs[0].offset, 2);
  assert.equal(bass.measures[1].start, 5);
  assert.equal(bass.measures[1].key, 'F');
  assert.equal(bass.notes[1].beat, 5);
  assert.deepEqual(separate, score.parts[2]);
});

test('composition session remaps practice and preserves the active independent tempo in saved drafts', () => {
  const score = fixture(), partId = 'i';
  score.parts[2].tempo = 120;
  score.parts[2].tempoMap = [{ beat: 0, bpm: 120 }, { beat: 4, bpm: 130 }];
  const settings = createArrangementOptions(score, partId, { mode: 'original' });
  const arranged = arrangeScore(score, partId, settings);
  const result = applyArrangedCompositionOperation(score, partId, arranged, settings, { measureIndices: [0] },
    { type: 'insert-time', measureIndex: 0, beat: 4, duration: 1, note: { midi: 61 } }, { firstMeasure: 2, lastMeasure: 3 });
  assert.deepEqual(result.practice, { firstMeasure: 2, lastMeasure: 3 });
  assert.deepEqual(result.score.parts[2].tempoMap, [{ beat: 0, bpm: 120 }, { beat: 5, bpm: 130 }]);
  assert.equal(result.score.parts[2].measures[0].rhythmDraft, true);
  assert.deepEqual(result.score.parts.slice(0, 2), score.parts.slice(0, 2));
  assert.deepEqual(parseProject(projectBytes(result.score, partId, result.settings, result.practice)).score, result.score);
});

test('pasting a selection between notes keeps its rhythm, notation and one archived operation', () => {
  const score = fixture(), partId = 'g', guitar = score.parts[0];
  score.mode = 'major';
  guitar.tuning = [40, 45, 50, 55, 59, 64];
  const tied = { string: 4, fret: 2, staff: 1, voice: '2' };
  const phrase = [
    { ...note(8, 52, .5), ...tied, tieStart: true, expression: { dynamic: 'p' } },
    { ...note(8.5, 52, .5), ...tied, tieEnd: true },
    { ...note(9.5, 55), string: 3, fret: 0, staff: 1, voice: '2', expression: { techniques: ['palm-mute'] } },
  ];
  guitar.notes.push(...phrase);
  const before = structuredClone(score);
  const settings = createArrangementOptions(score, partId, { mode: 'original' });
  const arranged = arrangeScore(score, partId, settings);
  const clip = copyNotePassage(phrase, guitar);
  const notes = pastedNotes(clip, 0, guitar);
  const operation = { type: 'insert-time', measureIndex: 0, beat: 2, notes };
  const result = applyArrangedCompositionOperation(score, partId, arranged, settings, { noteIds: [], measureIndices: [] },
    operation, { firstMeasure: 2, lastMeasure: 3 });
  const [active, bass] = result.score.parts, [bar] = result.score.measures;
  assert.equal(result.growth, 2.5);
  assert.deepEqual([bar.length, bar.numerator, bar.denominator, result.overflow], [6.5, 4, 4, 2.5]);
  assert.deepEqual(result.noteIds, ['source:2', 'source:3', 'source:4']);
  const pasted = result.noteIndices.map((index) => active.notes[index]);
  assert.deepEqual(pasted, notes.map((row) => ({ ...row, beat: row.beat + 2 })));
  assert.deepEqual(bar.rhythmRests, [{ partId, offset: 3, duration: .5 }]);
  assert.deepEqual(result.mapping.parts.g.sourceNoteToEdited.slice(0, 5), [[0], [1], [5], [6], [7]]);
  assert.deepEqual(active.notes.slice(5, 8).map(({ beat, midi, duration }) => [beat, midi, duration]),
    [[4.5, 64, 1], [5.5, 65, 1], [6.5, 67, 1]]);
  assert.deepEqual(bass.notes, [note(2, 35, 2), note(6.5, 36)]);
  assert.deepEqual(result.practice, { firstMeasure: 2, lastMeasure: 3 });
  assert.deepEqual(result.score.noteCompositionEdits.operations, [{ type: 'insert-time', partId, parameters: operation, notes: 0, measures: [] }]);
  assert.deepEqual(result.score.noteCompositionEdits.originalPart, before.parts[0]);
  assert.deepEqual(parseProject(projectBytes(result.score, partId, result.settings, result.practice)).score, result.score);
  assert.deepEqual(score, before);
});

test('pasted pauses fill remaining capacity and invalid copied timing leaves the score intact', () => {
  const score = fixture(), active = score.parts[0], partId = active.id;
  active.notes = [note(0, 60), note(1, 62), note(4, 67)];
  active.chords = [];
  score.tempoMap = [{ beat: 0, bpm: 100 }, { beat: 4, bpm: 120 }];
  const original = structuredClone(score);
  const request = { measureIndex: 0, beat: 1, notes: [note(0, 63, .5), note(1.5, 65, .5)] };
  const result = insertCompositionTime(score, partId, request);
  const bar = result.score.measures[0], notes = result.score.parts[0].notes;
  assert.equal(result.growth, 0);
  assert.deepEqual(bar.rhythmRests, [{ partId, offset: 1.5, duration: 1 }]);
  assert.deepEqual(notes.map(({ beat, midi }) => [beat, midi]), [[0, 60], [1, 63], [2.5, 65], [3, 62], [4, 67]]);
  assert.equal(measureRhythmStatus(bar, notes, partId), null);
  assert.throws(() => insertCompositionTime(score, partId, { ...request, duration: 1 }), /minstens de lengte/);
  assert.throws(() => insertCompositionTime(score, partId, { ...request, notes: [note(-.5, 63)] }), /ongeldige toonhoogte of tijdsduur/);
  assert.throws(() => insertCompositionTime(score, partId, { ...request, note: { midi: 63 } }), /geldige selectie/);
  assert.deepEqual(score, original);
});
