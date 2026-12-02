import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { describeTheorySelection, scoreTheory } from '../src/score-theory.mjs';
import { ordinaryGenres, theoryTextSnapshot } from './theory-display-fixture.mjs';

test('all theory text variants use sharp spelling on every rock key and include the audit regression', () => {
  const rows = theoryTextSnapshot(describeTheorySelection,scoreTheory,'rock');
  const labels = rows.flatMap(row=>[row.title,row.beginner,row.advanced,row.expert,...row.scaleTones]);
  assert.equal(rows.length,432);
  for(const label of labels) assert.doesNotMatch(label, /[♭𝄫]|(?<![A-Za-z])[A-G]b/);
  assert.ok(labels.includes('Trap 7 in A#.'), 'The former B♭ leak in the note inspector is covered.');
  assert.ok(labels.some(label=>label.includes('tussendominant')), 'Secondary dominants exercise their own wording.');
});

test('every one of the other five genre template snapshots matches the same 0.6d.9 text', () => {
  const baseline = '69377483953098132a90c0df42881eff8a61b6ced56df09a0f5692896b78838d';
  for(const genre of ordinaryGenres) {
    const rows = theoryTextSnapshot(describeTheorySelection,scoreTheory,genre);
    const hash = createHash('sha256').update(JSON.stringify(rows)).digest('hex');
    assert.equal(hash,baseline,genre);
  }
});
