import assert from 'node:assert/strict';
import test from 'node:test';
import { measureRhythmStatus, restForId } from '../src/measure-rhythm.mjs';
import { withEditedMeasureRhythm } from '../src/renderer/note-edit-rhythm.mjs';
import { applyCompositionOperation } from '../src/composition-operations.mjs';
import { measureSegments } from '../src/notation.mjs';
import { scoreToXml } from '../src/export.mjs';
import { parseMusicXml } from '../src/sources.mjs';
import { applyCompositionEdit, builderFromScore } from '../src/composition-model.mjs';
import { changeMeter } from '../src/chord-builder-model.mjs';

const bar = { start: 0, length: 4, numerator: 4, denominator: 4 };
const quarters = [0, 1, 2, 3].map(beat => ({ beat, duration: 1, midi: 60, editId: `n${beat}` }));

test('edited rhythm counts chords only once and keeps under- and overfull measures distinct', () => {
  const draft = { ...bar, rhythmDraftParts: ['first'] };
  const notes = [...quarters.slice(0, 3), { ...quarters[0], midi: 64 }];
  assert.deepEqual(measureRhythmStatus(draft, notes, 'first'), { kind: 'under', amount: 1, sign: '−1', label: '1 kwartnoot te weinig' });
  assert.equal(measureRhythmStatus(draft, notes, 'second'), null);
  assert.equal(measureRhythmStatus(bar, notes, 'first'), null);
  assert.deepEqual(measureRhythmStatus({ ...draft, rhythmDraft: true, length: 5 }, [...quarters, { beat: 4, duration: 1 }], 'first'),
    { kind: 'over', amount: 1, sign: '+1', label: '1 kwartnoot te veel' });
  const compound = { ...draft, length: 3, numerator: 6, denominator: 8 };
  assert.deepEqual(measureRhythmStatus(compound, [{ beat: 1, duration: 1.5 }], 'first'),
    { kind: 'under', amount: 3, sign: '−3', label: '3 achtsten te weinig' });
  assert.equal(measureRhythmStatus(draft, [], 'first'), null);
  assert.equal(measureRhythmStatus({ ...draft, length:5 }, quarters, 'first'), null);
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

test('real rests have their own editable duration and empty time stays unmarked', () => {
  const project = { title: 'Rusten', tempo:90, measures: [bar], parts: [{ id:'first', name:'Piano', instrument:'other', notes:quarters.slice(2), chords:[] }] };
  const placed = applyCompositionOperation(project, 'first', {}, { type:'insert-rest', beat:0, duration:2 });
  assert.equal(measureRhythmStatus(placed.score.measures[0], quarters.slice(2), 'first'), null);
  const restId = placed.restIds[0], read = score => restForId(score, 'first', restId);
  assert.equal(read(placed.score).duration, 2);
  const shortened = applyCompositionOperation(placed.score, 'first', {}, { type:'set-rest-duration', restId, duration:.5 });
  assert.equal(read(shortened.score).duration, .5);
  const rendered = measureSegments(quarters.slice(2), shortened.score.measures[0], [], { partId:'first' }).segments;
  assert.equal(rendered[0].rest.id, restId);
  assert.equal(rendered.find(segment=>segment.beat===.5).rest, undefined);
  const removed = applyCompositionOperation(shortened.score, 'first', {}, { type:'delete-rests', restIds:[restId] });
  assert.equal(read(removed.score), undefined);
  assert.equal(measureRhythmStatus(removed.score.measures[0], quarters.slice(2), 'first').sign, '−2');
  const cleared = applyCompositionOperation(placed.score, 'first', { measureIndices:[0] }, { type:'clear-measures' });
  assert.equal(read(cleared.score), undefined);
  assert.equal(measureRhythmStatus(cleared.score.measures[0], [], 'first'), null);
});

test('MusicXML keeps written rests distinct from spacers and empty bars', async () => {
  const score = { title:'Een maat met rust', tempo:90, measures: [
    { ...bar, rhythmRests:[{ partId:'first', offset:1, duration:1 }] }, { ...bar, start:4 },
  ], parts:[{ id:'first', name:'Piano', notes:[{ beat:2, duration:1, midi:60, voice:'1' }], chords:[] }] };
  const xml = new TextDecoder().decode(scoreToXml(score));
  assert.equal([...xml.matchAll(/<rest\b/g)].length, 1);
  assert.match(xml, /<forward><duration>38400<\/duration><\/forward>/);
  const reopened = await parseMusicXml(xml);
  assert.deepEqual(reopened.measures[0].sourceRests.map(({offset,duration})=>[offset,duration]), [[1,1]]);
  assert.equal(reopened.measures[1].sourceRests, undefined);
  assert.equal(reopened.parts[0].notes[0].beat, 2);
});

test('a proportional meter change retains the position and duration of real rests', () => {
  const score = { title:'Een rustig ritme', tempo:90, key:'C', measures:[{ ...bar, rhythmDraftParts:['first'],
    rhythmRests:[{ partId:'first', offset:1, duration:1 }] }], parts:[{ id:'first', name:'Piano', instrument:'other',
    notes:[quarters[0],...quarters.slice(2)], chords:[] }] };
  const cards = changeMeter(builderFromScore(score,'first'), [2,4], {strategy:'scale',barIndices:[0]});
  const result = applyCompositionEdit(score,'first',cards).score;
  assert.deepEqual(result.measures[0].rhythmRests,[{ partId:'first', offset:.5, duration:.5 }]);
  assert.equal(measureRhythmStatus(result.measures[0],result.parts[0].notes,'first'),null);
});
