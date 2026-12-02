import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { describeTheorySelection, scoreTheory } from '../src/score-theory.mjs';
import { asciiPitchText } from '../src/project-genre.mjs';
import { ordinaryGenres, theoryTextSnapshot } from './theory-display-fixture.mjs';

const explicitScales = {
  Ab: ['G♯','A♯','B♯','C♯','D♯','E♯','F♯♯'],
  Bb: ['A♯','B♯','C♯♯','D♯','E♯','F♯♯','G♯♯'],
  Eb: ['D♯','E♯','F♯♯','G♯','A♯','B♯','C♯♯'],
};
const usesExplicitScale = ({key,mode}) => mode === 'major' && Object.hasOwn(explicitScales,key);

test('all theory text variants use sharp spelling on every rock key and include the audit regression', () => {
  const rows = theoryTextSnapshot(describeTheorySelection,scoreTheory,'rock');
  const labels = rows.flatMap(row=>[row.title,row.beginner,row.advanced,row.expert,...row.scaleTones]);
  assert.equal(rows.length,432);
  for(const label of labels) assert.doesNotMatch(label, /[♭𝄫]|(?<![A-Za-z])[A-G][b#]/);
  assert.ok(labels.includes('Trap 7 in A♯.'), 'The former B♭ leak in the note inspector is covered.');
  assert.ok(labels.some(label=>label.includes('tussendominant')), 'Secondary dominants exercise their own wording.');
  for (const row of rows.filter(usesExplicitScale)) {
    assert.deepEqual(row.scaleTones, row.selection.percussion ? [] : explicitScales[row.key], row.key);
  }
});

function normalizedRockRow(row) {
  return {
    ...row,
    title:asciiPitchText(row.title),beginner:asciiPitchText(row.beginner),
    advanced:asciiPitchText(row.advanced),expert:asciiPitchText(row.expert),
    scaleTones:row.scaleTones.map(asciiPitchText),
  };
}

test('historical theory text changes are limited to the approved spellings and confirmed cadences', () => {
  const ordinaryBaseline = '69377483953098132a90c0df42881eff8a61b6ced56df09a0f5692896b78838d';
  // The v0.6d.10 Rock snapshot with the three newly spelled major scales removed and accidentals in ASCII.
  const rockBaseline = '0acc2cc1481b51cfeabefd3cfbb433518359f88bf0d302e726fa16050de1d63a';
  const tonicText = 'Dit akkoord kan rust geven op de tonica.';
  const cadenceText = tonicText + ' V–I is een mogelijke slotbeweging. De frase bepaalt of dit als slot klinkt.';
  for (const genre of [...ordinaryGenres, 'rock']) {
    let updated = 0;
    let rows = theoryTextSnapshot(describeTheorySelection, scoreTheory, genre).map((row) => {
      // The fixture uses Db7 in F# and Gb7 in B. Both sound on the fifth degree.
      if (!['F#', 'B'].includes(row.key) || row.kind === 'no-chord' || row.selection.index < 3) return row;
      assert.equal(row.expert, cadenceText, `${genre} · ${row.key} ${row.mode} · ${row.kind} · ${row.selection.index}`);
      updated++;
      return { ...row, expert: tonicText };
    });
    assert.equal(updated, 16, genre);
    if (genre === 'rock') {
      rows = rows.filter(row=>!usesExplicitScale(row)).map(normalizedRockRow);
      assert.equal(rows.length,378);
    }
    const hash = createHash('sha256').update(JSON.stringify(rows)).digest('hex');
    const baseline = genre === 'rock' ? rockBaseline : ordinaryBaseline;
    assert.equal(hash,baseline,genre);
  }
});
