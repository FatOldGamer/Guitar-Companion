import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sourceWorkspaceSnapshot } from '../src/renderer/d5-source-model.mjs';
import { createSourceWorkspace } from '../src/renderer/d5-source-workspace.mjs';

function recognizedContext() {
  const score = {
    measures: [
      { start: 0, length: 4, label: 'A' },
      { start: 4, length: 4, reviewRequired: true, reviewReason: 'Controleer <ritme>', label: 'B' },
    ],
    parts: [
      { id: 'guitar', notes: [], chords: [{ beat: 4, estimated: true, symbol: 'C' }] },
      { id: 'piano', notes: [], chords: [] },
    ],
  };
  const source = { origin: { filename: 'Bron <test>.pdf', sourceSha256: 'a'.repeat(64) }, recognition: {} };
  return { score, source, partId: 'guitar', measure: 1 };
}

test('source workspace groups real source clues by measure and labels the actual selection', () => {
  const model = sourceWorkspaceSnapshot(recognizedContext());
  assert.equal(model.stage, 3);
  assert.equal(model.kind, 'pdf');
  assert.equal(model.confirmed.length, 0);
  assert.equal(model.selectedIssue.measure, 1);
  assert.equal(model.selectedIssue.reasons.length, 2);
  assert.equal(model.measureLabel(1), 'B');
});

test('checks follow the active part only and users can reopen the same review point', () => {
  const desk = createSourceWorkspace();
  const guitar = recognizedContext();
  const view = desk.view(guitar);
  assert.match(view.original, /Bron &lt;test&gt;.pdf/);
  assert.match(view.panel, /data-action="d5-source:measure:1"/);
  assert.match(view.top, /Controleer &lt;ritme&gt;/);
  assert.equal(desk.setChecked(-1, true), false);
  assert.equal(desk.setChecked(1, true), true);
  assert.match(desk.view(guitar).top, /1 van 2 maten bekeken/);
  assert.equal(desk.view(guitar).selectedIssue, undefined);
  assert.match(desk.view({ ...guitar, partId: 'piano' }).top, /0 van 2 maten bekeken/);
  desk.view(guitar);
  assert.equal(desk.setChecked(1, false), true);
  assert.equal(desk.view(guitar).selectedIssue.measure, 1);
});

test('an original scan is shown without inventing comparison data for a new or notation-only score', () => {
  const desk = createSourceWorkspace();
  const sample = recognizedContext();
  const empty = desk.view({ ...sample, source: {} });
  assert.equal(empty.original, '');
  assert.equal(empty.recognized, false);
  assert.match(empty.panel, /data-action="open-project"/);
  assert.match(empty.panel, /data-action="part-import"/);
  assert.doesNotMatch(empty.panel, /data-action="source-compare"/);
  const image = desk.view({ ...sample, source: { origin: { filename: 'Origineel.jpg' } } });
  assert.match(image.original, /Origineel.jpg/);
  assert.doesNotMatch(image.panel, /data-action="source-compare"/);
  assert.equal(image.preview.kind, 'jpeg');
});

test('absence of detected issues still invites users to compare recognized measures', () => {
  const context = recognizedContext();
  const view = createSourceWorkspace().view({ ...context, partId: 'piano', measure: 0,
    score: { ...context.score, measures: context.score.measures.slice(0, 1) } });
  assert.match(view.panel, /Twijfelmaten/);
  assert.match(view.panel, /Vergelijk de overige maten met het origineel/);
  assert.match(view.top, /0 van 1 maten bekeken/);
  assert.doesNotMatch(view.top, /Bron eerder gecontroleerd/);
});

test('opening a source selects its first unresolved measure once and later follows the chosen measure', () => {
  const desk = createSourceWorkspace();
  const context = recognizedContext();
  const initial = desk.view({ ...context, measure: 0 });
  assert.equal(initial.initialMeasure, 1);
  assert.equal(initial.selected, 1);
  assert.match(initial.panel, /data-action="d5-source:measure:1" aria-current="true"/);
  assert.match(initial.original, /data-d5-source-match/);
  const next = desk.view({ ...context, measure: 0 });
  assert.equal(next.initialMeasure, undefined);
  assert.equal(next.preview.selected, 0);
  desk.setChecked(1, true);
  desk.unmount();
  desk.resetSelection();
  assert.equal(desk.view({ ...context, measure: 0 }).initialMeasure, undefined);
});
