import assert from 'node:assert/strict';
import test from 'node:test';
import { arrangeScore, createArrangementOptions } from '../src/arrangement.mjs';
import { createChordWorkspace } from '../src/renderer/d5-chord-workspace.mjs';
import { deriveChordTask } from '../src/renderer/d5-chord-task-state.mjs';
import { parseChordText } from '../src/sources.mjs';

const guitar = { hasChord: true, canGrip: true, canPropose: true, proposalName: 'C', scope: 'maat 2' };

test('one projection aligns the active step, the next step and the primary action in all six states', () => {
  const states = [
    [{ ...guitar, hasChord: false, canGrip: false }, 'choose', 'suggest', 'Kies akkoord C', 'd5-chord:place:0'],
    [guitar, 'suggest', 'grips', 'Akkoorden voorstellen', 'd5-chord:prepare-proposal'],
    [{ ...guitar, proposed: true }, 'grips', 'compare', 'Greep kiezen', 'd5-chord:grip-focus'],
    [{ ...guitar, proposed: true, chosen: true }, 'compare', 'apply', 'Vergelijk greep', 'd5-chord:compare-grip'],
    [
      { ...guitar, proposed: true, chosen: true, compared: true },
      'apply',
      null,
      'Toepassen op maat 2',
      'd5-chord:apply-grip',
    ],
    [{ ...guitar, applied: true }, 'apply', null, 'Toegepast op maat 2', 'd5-chord:apply-grip'],
  ];
  for (const [facts, current, next, label, action] of states) {
    const task = deriveChordTask(facts);
    assert.equal(task.current, current);
    assert.equal(task.next, next);
    assert.deepEqual(
      task.steps.filter(({ state }) => state === 'current').map(({ id }) => id),
      [current],
    );
    assert.equal(task.primary.step, current);
    assert.equal(task.primary.label, label);
    assert.equal(task.primary.action, action);
    assert.equal(Boolean(task.primary.disabled), Boolean(facts.applied));
    assert.ok(task.steps.filter(({ state }) => state === 'disabled').every(({ reason }) => reason));
  }
});

test('unavailable fingerings and absent proposals do not create an unreachable next step', () => {
  const nonGuitar = deriveChordTask({ ...guitar, canGrip: false, proposed: true });
  assert.equal(nonGuitar.current, 'compare');
  assert.equal(nonGuitar.steps.find(({ id }) => id === 'grips').state, 'disabled');
  const unavailable = deriveChordTask({ ...guitar, canGrip: false, canPropose: false, proposed: true });
  assert.equal(unavailable.current, 'suggest');
  assert.equal(unavailable.next, null);
  assert.equal(unavailable.primary.disabled, true);
});

const stateMarker = (panel) =>
  [...panel.matchAll(/<[^<>]+\bdata-chord-step="([^"]+)"[^<>]*>/g)].find(([tag]) =>
    tag.includes('aria-current="step"'),
  )?.[1];

test('renderer refreshes the bar, primary action and enabled steps together after proposal, save and undo', async () => {
  const original = parseChordText('{key: C}\n| Am | F | G | C |');
  const partId = original.parts[0].id;
  const initial = createArrangementOptions(original, partId, { mode: 'original' });
  const state = (source, settings) => ({
    source,
    settings,
    partId,
    edited: arrangeScore(source, partId, settings),
    selection: [4],
    measure: 1,
  });
  let data = state(original, initial);
  const frames = [];
  const view = createChordWorkspace({
    read: () => data,
    storage: {},
    render() {
      frames.push(view.panel());
    },
    audition() {},
    focus() {},
    commit({ score, settings }) {
      data = state(score, settings);
      frames.push(view.panel());
    },
  });
  function expectStep(id) {
    const panel = view.panel();
    assert.equal(view.task().current, id);
    assert.equal(stateMarker(panel), id);
    assert.match(panel, new RegExp(`data-chord-primary-step="${id}"`));
    return panel;
  }
  assert.match(expectStep('suggest'), /Vraag eerst akkoordvoorstellen op/);
  await view.handle('d5-chord:review-step:apply');
  expectStep('suggest');
  await view.handle('d5-chord:prepare-proposal');
  expectStep('grips');
  await view.handle('d5-chord:grip:1');
  expectStep('compare');
  await view.handle('d5-chord:review-step:grips');
  expectStep('grips');
  await view.handle('d5-chord:grip:1');
  await view.handle('d5-chord:compare-grip');
  expectStep('apply');
  await view.handle('d5-chord:apply-grip');
  assert.match(expectStep('apply'), /Toegepast op maat 2/);
  assert.ok(data.source.parts[0].chords[1].authoredGrip);
  data = state(original, initial);
  expectStep('suggest');
  for (const markup of frames) {
    assert.equal(markup.match(/data-chord-primary-step="(\w+)"/)[1], stateMarker(markup));
  }
});
