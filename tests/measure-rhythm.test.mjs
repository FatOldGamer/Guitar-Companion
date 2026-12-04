import assert from 'node:assert/strict';
import test from 'node:test';
import { measureRhythmStatus } from '../src/measure-rhythm.mjs';
import { withEditedMeasureRhythm } from '../src/renderer/note-edit-rhythm.mjs';

const bar = { start: 0, length: 4, numerator: 4, denominator: 4 };
const quarters = [0, 1, 2, 3].map(beat => ({ beat, duration: 1, midi: 60, editId: `n${beat}` }));

test('edited rhythm counts chords only once and keeps under- and overfull measures distinct', () => {
  const draft = { ...bar, rhythmDraftParts: ['first'] };
  const notes = [...quarters.slice(0, 3), { ...quarters[0], midi: 64 }];
  assert.deepEqual(measureRhythmStatus(draft, notes, 'first'), { kind: 'under', amount: 1, label: '1 kwarttel te weinig' });
  assert.equal(measureRhythmStatus(draft, notes, 'second'), null);
  assert.equal(measureRhythmStatus(bar, notes, 'first'), null);
  assert.deepEqual(measureRhythmStatus({ ...draft, rhythmDraft: true, length: 5 }, quarters, 'first'),
    { kind: 'over', amount: 1, label: '1 kwarttel te veel' });
});

test('intentional rests count and filling a rest removes that annotation so deleting the replacement leaves a gap', () => {
  const project = (notes, measure = bar) => ({ measures: [measure], parts: [{ id: 'first', notes, chords: [] }] });
  const after = quarters.slice(0, 3);
  const before = project(quarters);
  const arranged = score => ({ score, part: score.parts[0] });
  const selection = { noteIds: ['n3'], measureIndices: [0] };
  const apply = (source, notes, operation) => withEditedMeasureRhythm(source, 'first', arranged(source),
    { changed: true, score: project(notes, source.measures[0]) }, selection, operation).score;
  const rest = apply(before, after, { type: 'delete-notes', explicitRest: true });
  assert.equal(measureRhythmStatus(rest.measures[0], after, 'first'), null);
  assert.deepEqual(rest.measures[0].rhythmRests, [{ offset: 3, duration: 1, partId: 'first' }]);
  const replaced = apply(rest, quarters, { type: 'insert-note' });
  assert.deepEqual(replaced.measures[0].rhythmRests, []);
  const erased = apply(replaced, after, { type: 'delete-notes' });
  assert.equal(measureRhythmStatus(erased.measures[0], after, 'first').kind, 'under');
});

test('marking an empty tel as an intentional rest commits the metadata even if no note changes', () => {
  const draft = { ...bar, rhythmDraftParts: ['first'] }, notes = quarters.slice(1);
  const part = { id: 'first', notes, chords: [] }, score = { measures: [draft], parts: [part] };
  const result = withEditedMeasureRhythm(score, 'first', { part, score }, { score, changed: false }, {},
    { type: 'clear-range', explicitRest: true, startBeat: 0, endBeat: 1 });
  assert.ok(result.changed);
  assert.equal(measureRhythmStatus(result.score.measures[0], notes, 'first'), null);
  assert.equal(measureRhythmStatus(draft, notes, 'first').kind, 'under');
});
