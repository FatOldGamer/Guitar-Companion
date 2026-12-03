import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recognizedPdfReview, sourceWorkspaceSnapshot } from '../src/renderer/d5-source-model.mjs';
import { createSourceWorkspace } from '../src/renderer/d5-source-workspace.mjs';
import { addWorkspacePart, createPartsWorkspace } from '../src/parts-workspace.mjs';
import { parseProject, projectBytes } from '../src/project.mjs';
import { parseMusicXml } from '../src/sources.mjs';

function recognizedContext() {
  const score = {
    measures: [
      { start: 0, length: 4, label: 'A' },
      {
        start: 4,
        length: 4,
        reviewRequired: true,
        reviewReason: 'Controleer <ritme>',
        label: 'B',
        sourcePage: 2,
        sourceSystem: 3,
      },
    ],
    parts: [
      { id: 'guitar', name: 'Gitaar', notes: [], chords: [{ beat: 4, estimated: true, symbol: 'C' }] },
      { id: 'piano', name: 'Piano', notes: [], chords: [] },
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
  assert.equal(model.location(1), 'Gitaar · Maat B · herkende regel 3 · bronpagina 2');
});

test('checks follow the active part only and users can reopen the same review point', () => {
  const desk = createSourceWorkspace();
  const guitar = recognizedContext();
  const view = desk.view(guitar);
  assert.match(view.original, /Bron &lt;test&gt;.pdf/);
  assert.match(view.panel, /data-action="d5-source:measure:1"/);
  assert.match(view.top, /Controleer &lt;ritme&gt;/);
  assert.equal(desk.changeReview(-1, 'confirmed'), undefined);
  const review = desk.changeReview(1, 'confirmed');
  assert.match(desk.view({ ...guitar, review }).top, /1 van 2 maten bekeken/);
  assert.equal(desk.view({ ...guitar, review }).selectedIssue, undefined);
  assert.match(desk.view({ ...guitar, review, partId: 'piano' }).top, /0 van 2 maten bekeken/);
  desk.view({ ...guitar, review });
  const reopened = desk.changeReview(1, null);
  assert.equal(desk.view({ ...guitar, review: reopened }).selectedIssue.measure, 1);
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
  const view = createSourceWorkspace().view({
    ...context,
    partId: 'piano',
    measure: 0,
    score: { ...context.score, measures: context.score.measures.slice(0, 1) },
  });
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
  const review = desk.changeReview(1, 'confirmed');
  desk.unmount();
  desk.resetSelection();
  assert.equal(desk.view({ ...context, review, measure: 0 }).initialMeasure, undefined);
});

test('only recognized PDFs start in the source review', () => {
  const { source } = recognizedContext();
  assert.equal(recognizedPdfReview(source), true);
  assert.equal(recognizedPdfReview({ origin: source.origin }), false);
  assert.equal(recognizedPdfReview({ recognition: {}, origin: { filename: 'Bron.png' } }), false);
  assert.equal(recognizedPdfReview({ recognition: {}, origin: {} }, { name: 'Korte scan.pdf' }), true);
});

test('deferred checks survive saved part settings and adding an unrelated part until confirmed', () => {
  const ctx = recognizedContext();
  const { score, partId, source } = ctx;
  Object.assign(score, source, { title: 'Bron', tempo: 84, key: 'G', mode: 'major' });
  score.measures.forEach((bar) => Object.assign(bar, { numerator: 4, denominator: 4 }));
  for (const part of score.parts)
    Object.assign(part, { instrument: 'other', notes: [{ beat: 0, duration: 1, midi: 60 }] });
  const desk = createSourceWorkspace();
  const initial = desk.view({ ...ctx, originalScore: score });
  assert.match(initial.panel, /Klopt zo/);
  assert.match(initial.panel, /Aanpassen/);
  assert.match(initial.panel, /Markeer voor later/);
  const review = desk.changeReview(1, 'later');
  const saved = createPartsWorkspace({ score, partId, settings: { sourceReview: review } });
  const { settings, practice, partStates, documents } = saved;
  const reopened = parseProject(projectBytes(score, partId, settings, practice, partStates, documents));
  const after = addWorkspacePart(reopened, { name: 'Extra', instrument: 'other', activate: false });
  const pending = {
    ...ctx,
    review: after.settings.sourceReview,
    originalScore: after.score,
    partStates: after.partStates,
  };
  const reviewView = createSourceWorkspace().view(pending);
  assert.equal(reviewView.selectedIssue.later, true);
  assert.match(reviewView.panel, /Gitaar<\/strong><small>0 open · 1 voor later/);
  assert.match(reviewView.panel, /Piano<\/strong><small>1 open · 0 voor later/);
  desk.view(pending);
  const confirmed = desk.changeReview(1, 'confirmed');
  assert.equal(desk.view({ ...pending, review: confirmed }).selectedIssue, undefined);
});

test('source locations preserve explicit recognised system boundaries and leave unknown ones absent', async () => {
  const row = (index, print = '') =>
    `<measure number="${index}">${print}<note><pitch><step>G</step><octave>4</octave></pitch><duration>4</duration></note></measure>`;
  const wrap = (rows) =>
    `<score-partwise version="4.0"><part-list><score-part id="part"><part-name>Melodie</part-name></score-part></part-list><part id="part">${rows.join('')}</part></score-partwise>`;
  const xml = wrap([
    row(1, '<print><system-layout/></print>'),
    row(2, '<print new-system="yes"/>'),
    row(3),
    row(4, '<print new-page="yes" new-system="yes"/>'),
  ]);
  const parsed = await parseMusicXml(xml, { recognizedPdf: true, sourcePages: [3, 5] });
  assert.deepEqual(
    parsed.measures.map((bar) => [bar.sourcePage, bar.sourceSystem]),
    [
      [3, 1],
      [3, 2],
      [3, 2],
      [5, 1],
    ],
  );
  const bare = await parseMusicXml(wrap([row(1), row(2, '<print new-system="yes"/>')]), {
    recognizedPdf: true,
    sourcePages: [1],
  });
  assert.deepEqual(
    bare.measures.map((bar) => bar.sourceSystem),
    [undefined, undefined],
  );
  const ordinary = await parseMusicXml(xml);
  assert.deepEqual(
    ordinary.measures.map((bar) => bar.sourceSystem),
    [undefined, undefined, undefined, undefined],
  );
});
