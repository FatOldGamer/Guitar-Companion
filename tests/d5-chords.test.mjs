import assert from 'node:assert/strict';
import test from 'node:test';
import { arrangeScore, createArrangementOptions } from '../src/arrangement.mjs';
import { applyCompositionEdit } from '../src/composition-model.mjs';
import { diatonicChords, pitchClassName } from '../src/harmony-theory.mjs';
import { genrePitchText, projectGenres } from '../src/project-genre.mjs';
import { parseChordText } from '../src/sources.mjs';
import { blankWorkspaceScore } from '../src/workspace-shell.mjs';
import { workspaceTasks } from '../src/neutral-navigation.mjs';
import {
  chordAnalysis,
  chordNotes,
  chordWorkspaceModel,
  continuationOptions,
  continuationTarget,
  fretToneRows,
  gripEdit,
  sameFrets,
  voicingCandidates,
  writeContinuation,
} from '../src/renderer/d5-chord-model.mjs';

import { createChordWorkspace } from '../src/renderer/d5-chord-workspace.mjs';
import { chordSystemZoomLimit, createChordScoreFocus } from '../src/renderer/d5-chord-score-focus.mjs';
import { createChordTaskState } from '../src/renderer/d5-chord-task-state.mjs';

function workspace(source, selection = [], measure = 0, overrides = {}) {
  const partId = source.parts[0].id;
  const settings = { ...createArrangementOptions(source, partId), ...overrides };
  const edited = arrangeScore(source, partId, settings);
  const data = { source, partId, edited, settings, selection, measure };
  return { data, model: chordWorkspaceModel(data) };
}

const song = () => parseChordText('{title: Werkplek akkoordproef}\n{key: C}\n| Am | F | C | F |');

const flatTonics = ['C', 'Db', 'Ebb', 'Eb', 'Fb', 'F', 'Gb', 'Abb', 'Ab', 'Bbb', 'Bb', 'Cb'];
const sharpTonics = ['B#', 'C#', 'D', 'D#', 'E', 'E#', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const guide = [
  ['I', 1, 'T'], ['ii', 2, 'S'], ['iii', 3, ''], ['IV', 4, 'S'], ['V', 5, 'D'],
  ['vi', 6, 'T'], ['vii°', 7, 'D'], ['V7', 5, 'D'], ['II7', 2, 'S'],
];

function degreeLabels(symbols, key) {
  return symbols.map((symbol) => {
    const { label, degree, role } = chordAnalysis(symbol, { key, mode: 'major' });
    return [label, degree, role];
  });
}

function majorChords(key) {
  const chords = diatonicChords(key);
  return [...chords.map(({ symbol }) => symbol), `${chords[4].rootName}7`, `${chords[1].rootName}7`];
}

test('all twelve major keys and six genres preserve diatonic functions, V7 and II7 through enharmonic spelling', () => {
  for (const [pitch, flat] of flatTonics.entries()) {
    const standard = pitchClassName(pitch);
    const sharp = sharpTonics[pitch];
    const baseline = degreeLabels(majorChords(standard), standard);
    assert.deepEqual(baseline, guide, `Standaard · ${standard}`);
    for (const genre of projectGenres) {
      for (const [tonic, chords] of [[flat, majorChords(sharp)], [sharp, majorChords(flat)]]) {
        const key = genrePitchText(tonic, genre, { syntax: true });
        const symbols = chords.map((symbol) => genrePitchText(symbol, genre, { syntax: true }));
        assert.deepEqual(degreeLabels(symbols, key), baseline, `${genre} · ${key}: ${symbols.join(', ')}`);
      }
    }
  }
});

test('chromatic degree ties are stable across spelling, and a minor scale tone still wins on an exact match', () => {
  assert.deepEqual(degreeLabels(['C#', 'F#', 'Gb', 'Db'], 'C'), [
    ['bII', 2, ''], ['#IV', 4, ''], ['#IV', 4, ''], ['bII', 2, ''],
  ]);
  assert.equal(chordAnalysis('B#', { key: 'A', mode: 'minor' }).label, 'III');
});

test('the chord workspace reveals the current full system while leaving manual scrolling alone', () => {
  const viewport = { innerHeight: 819, innerWidth: 1456 };
  const view = {
    scrollTop: 0,
    clientHeight: 296,
    ownerDocument: { defaultView: viewport },
    getBoundingClientRect() {
      return { top: 100, bottom: 100 + this.clientHeight, height: this.clientHeight, width: 900 };
    },
  };
  const system = {
    getBoundingClientRect() {
      return { top: 470 - view.scrollTop, bottom: 680 - view.scrollTop, height: 210 };
    },
    querySelector() {
      return {};
    },
    closest() {
      return { style: { zoom: 0.7 } };
    },
  };
  assert.equal(chordSystemZoomLimit(view, system), 280 / 300);
  const reveal = createChordScoreFocus();
  reveal(view, system);
  assert.equal(view.scrollTop, 362);
  view.scrollTop = 90;
  view.clientHeight = 255;
  reveal(view, system);
  assert.equal(view.scrollTop, 90);
  viewport.innerWidth = 800;
  reveal(view, system);
  assert.equal(view.scrollTop, 362);
  view.scrollTop = 90;
  reveal(view, undefined);
  reveal(view, system);
  assert.equal(view.scrollTop, 362);
});

test('an active F in C major offers actual continuation chords with accessible harmonic roles', () => {
  const { model } = workspace(song(), [4], 1);
  assert.equal(model.active.chord.symbol, 'F');
  assert.equal(model.active.measure, '2');
  assert.equal(chordAnalysis('F', model.tonality).role, 'S');
  assert.deepEqual(
    continuationOptions(model.active, model.tonality).map(({ symbol, role }) => [symbol, role]),
    [
      ['G', 'D'],
      ['C', 'T'],
      ['Dm', 'S'],
      ['Bb', ''],
    ],
  );
  assert.deepEqual(
    chordNotes(['F', 'G']).map(({ beat }) => beat),
    [0, 0, 0, 2, 2, 2],
  );
  assert.equal(continuationTarget(model, 1).verb, 'Vervang in');
});

test('six checked voicings can pin just one occurrence or all matching occurrences', () => {
  const { model, data } = workspace(song(), [4], 1);
  const options = voicingCandidates(data, model, 'F');
  assert.equal(options.candidates.length, 6);
  assert.equal(new Set(options.candidates.map((candidate) => candidate.frets.join(':'))).size, 6);
  const choice = options.candidates[2];
  const single = gripEdit(data, model, 'F', choice, false).patch.voicingOverrides;
  const matching = gripEdit(data, model, 'F', choice, true).patch.voicingOverrides;
  assert.deepEqual(single, [{ beat: 4, frets: choice.frets }]);
  assert.deepEqual(
    matching.map(({ beat }) => beat),
    [4, 12],
  );
  const reopened = workspace(data.source, [4], 1, { voicingOverrides: single });
  const saved = voicingCandidates(reopened.data, reopened.model, 'F');
  assert.ok(saved.candidates.some((candidate) => sameFrets(candidate.frets, saved.pinned)));
  assert.deepEqual(
    data.source.parts[0].chords.map(({ symbol }) => symbol),
    ['Am', 'F', 'C', 'F'],
  );
});

test('placing a suggestion uses the actual next event and preserves other measures and the source', () => {
  const source = song();
  const { data, model } = workspace(source, [4], 1);
  const target = continuationTarget(model, 1);
  const cards = writeContinuation(source, data.partId, target, 'G');
  const result = applyCompositionEdit(source, data.partId, cards, { insertInAllParts: true }).score;
  assert.deepEqual(
    result.parts[0].chords.map(({ symbol }) => symbol),
    ['Am', 'F', 'G', 'F'],
  );
  assert.equal(result.measures.length, 4);
  assert.equal(source.parts[0].chords[2].symbol, 'C');
});

test('the first chord can be placed into a blank guitar project without inserting a measure', () => {
  const source = blankWorkspaceScore({ bars: 4 });
  const { data, model } = workspace(source, [], 1);
  assert.equal(model.active, undefined);
  const target = continuationTarget(model, 1);
  const cards = writeContinuation(source, data.partId, target, 'C');
  const result = applyCompositionEdit(source, data.partId, cards, { insertInAllParts: true }).score;
  assert.equal(result.measures.length, 4);
  assert.deepEqual(
    result.parts[0].chords.map(({ beat, symbol }) => [beat, symbol]),
    [[4, 'C']],
  );
});

test('the fretboard uses actual tuning and capo to locate the displayed chord tones', () => {
  const rows = fretToneRows([40, 45, 50, 55, 59, 64], 1, 5, 'F');
  assert.ok(
    rows.some(({ stringIndex, fret, name, degree }) => stringIndex === 0 && fret === 0 && name === 'F' && degree === 1),
  );
  assert.ok(
    rows.some(({ stringIndex, fret, name, degree }) => stringIndex === 1 && fret === 2 && name === 'C' && degree === 5),
  );
  assert.ok(
    rows.some(({ stringIndex, fret, name, degree }) => stringIndex === 3 && fret === 1 && name === 'A' && degree === 3),
  );
});

test('a preview with all strings occupied requires explicit replacement and changes only the chosen onset', () => {
  const source = parseChordText('{key: C}\n| F | F | G |');
  const part = source.parts[0];
  part.tuning = [40, 45, 50, 55, 59, 64];
  part.notes = part.tuning.map((midi, i) => ({ midi, beat: 4, duration: 2, string: 6 - i, fret: 0, role: 'melody' }));
  part.notes.push({ midi: 60, beat: 0, duration: 1 });
  const { model, data } = workspace(source, [4], 1, { mode: 'original' });
  const options = voicingCandidates(data, model, 'F');
  assert.equal(options.replaceNotes, true);
  assert.equal(options.candidates.length, 6);
  assert.equal(part.notes.length, 7);
  const edit = gripEdit(data, model, 'F', options.candidates[0], false, options.replaceNotes);
  assert.equal(edit.changed, true);
  assert.deepEqual(
    edit.score.parts[0].notes.filter(({ beat }) => beat === 0).map(({ midi }) => midi),
    [60],
  );
  assert.deepEqual(
    edit.score.parts[0].notes.filter(({ beat }) => beat === 4).map(({ midi }) => midi),
    options.candidates[0].notes.map(({ midi }) => midi).sort((a, b) => a - b),
  );
});

test('workspace targets update from the real selection, preview plays, and explicitly applying pins a grip', async () => {
  let { data } = workspace(song(), [4], 1);
  let preview, edit;
  const controller = createChordWorkspace({
    read: () => data,
    render() {},
    selectBeat(beat) {
      data = { ...data, selection: [beat] };
    },
    audition(notes, options) {
      preview = { notes, options };
    },
    setOptions(patch) {
      edit = patch;
    },
  });
  assert.match(controller.stage(), /Gitaarhals met de tonen van F/);
  const strings = [...controller.stage().matchAll(/data-string="(\d)" x="11" y="([\d.]+)"/g)];
  assert.deepEqual(
    strings.map(([, number]) => Number(number)),
    [1, 2, 3, 4, 5, 6],
  );
  assert.ok(strings.every((row, i) => !i || Number(row[2]) > Number(strings[i - 1][2])));
  assert.match(controller.panel(), /Wat kan erna\?/);
  assert.match(controller.panel(), /G · Vervang in maat 3/);
  assert.doesNotMatch(controller.panel(), /d5-card-window/);
  const [cardTools] = controller.panel({ canDetach: true }).match(/aria-label="Kaarten">[\s\S]*?<\/section>/);
  assert.match(cardTools, /progression:cards[\s\S]*d5-card-window/);
  await controller.handle('d5-chord:grip:1');
  assert.equal(preview.options.title, 'F');
  assert.ok(preview.notes.every(({ beat, duration }) => beat === 0 && duration === 2));
  assert.equal(edit, undefined);
  await controller.handle('d5-chord:compare-grip');
  assert.ok(preview.notes.some(({ beat }) => beat === 2));
  await controller.handle('d5-chord:apply-grip');
  assert.equal(edit.voicingOverrides[0].beat, 4);
  await controller.handle('d5-chord:hear-next:0');
  assert.equal(preview.options.title, 'F – G');
  assert.ok(preview.notes.some(({ beat }) => beat === 2));
  await controller.handle('d5-chord:select:2');
  assert.match(controller.stage(), /Gitaarhals met de tonen van C/);
  assert.match(controller.reference(), /C · maat 3/);
  assert.doesNotMatch(controller.reference(), /<button|data-action=/);
});

test('the first chord view gives the current task priority without losing the complete catalogue', async () => {
  const { data } = workspace(parseChordText('| C | F | G | C | Dm | G | C | F |'), [0]);
  const actions = workspaceTasks('chords').flatMap((task) => task.groups.flatMap((group) => group.actions));
  assert.equal(new Set(actions).size, 94);
  let catalogueRenders = 0;
  const controller = createChordWorkspace({
    read: () => data,
    advancedTools: () => {
      catalogueRenders++;
      return actions.map((action) => `<button data-catalog-action="${action}">Gereedschap</button>`).join('');
    },
    render() {},
  });
  const panel = controller.panel();
  assert.equal(controller.task().current, 'suggest');
  assert.match(panel, /data-chord-primary-step="suggest"/);
  assert.match(panel, /<details class="d5-chord-research"><summary>Onderzoek/);
  assert.match(panel, /aria-keyshortcuts="Control\+G"/);
  assert.doesNotMatch(panel, /data-action="d5-chord:quality:/);
  assert.equal(catalogueRenders, 0);
  const controls = [
    ...(controller.stage() + panel)
      .replace(/<svg\b[\s\S]*?<\/svg>/g, '')
      .matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g),
  ];
  const taskControls = controls.filter(([, attributes]) => !/data-chord-step=/.test(attributes));
  const accented = taskControls.filter(
    ([, attributes, body]) =>
      /d5-chord-primary|aria-pressed="true"/.test(attributes) || body.replace(/<[^>]+>/g, '').trim(),
  );
  assert.ok(accented.length <= 7, String(accented.length));
  assert.equal(controls.filter(([, attributes]) => /d5-chord-primary/.test(attributes)).length, 1);
  await controller.handle('d5-chord:more');
  const expanded = controller.panel();
  assert.match(expanded, /data-action="d5-chord:quality:/);
  assert.equal(catalogueRenders, 1);
  assert.deepEqual(
    [...expanded.matchAll(/data-catalog-action="([^"]+)"/g)].map(([, action]) => action),
    actions,
  );
});

test('Rustig persists by user, only keeps the active task, and leaves actions usable', async () => {
  const values = new Map(),
    storage = {
      getItem: (key) => values.get(key),
      setItem: (key, value) => values.set(key, value),
    };
  const { data } = workspace(song(), [4], 1);
  let auditioned;
  const services = {
    read: () => data,
    render() {},
    storage,
    audition: (notes) => {
      auditioned = notes;
    },
  };
  const controller = createChordWorkspace(services);
  await controller.handle('d5-chord:calm');
  assert.match(controller.panel(), /data-action="d5-chord:prepare-proposal"/);
  assert.match(controller.panel(), /d5-chord:place:0/);
  assert.doesNotMatch(controller.panel(), /progression:cards|Onderzoek|d5-chord:apply-grip/);
  assert.doesNotMatch(controller.stage(), /class="d5-neck"/);
  await controller.handle('d5-chord:hear-next:0');
  assert.ok(auditioned.length);
  assert.equal(controller.task().current, 'suggest');
  await controller.handle('d5-chord:prepare-proposal');
  assert.equal(controller.task().current, 'grips');
  assert.match(controller.panel(), /d5-chord:grip-focus/);
  assert.doesNotMatch(controller.panel(), /d5-chord:place:0/);
  assert.match(controller.stage(), /class="d5-neck"/);
  const reopened = createChordWorkspace(services);
  assert.match(reopened.panel(), /data-action="d5-chord:prepare-proposal"/);
  assert.equal(createChordTaskState(storage).calm, true);
  await reopened.handle('d5-chord:more');
  assert.match(reopened.panel(), /progression:cards/);
});
