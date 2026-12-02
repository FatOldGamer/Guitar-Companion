import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectStyleContract, styleProblems, themeContrast } from '../tools/style-lint.mjs';
import { chordWorkflowMarkup } from '../src/chord-workflow.mjs';
import { bindStepBarKeyboard, stepBarMarkup } from '../src/ui/step-bar.mjs';

test('colour literals and cascade exceptions stay in their designated stylesheets', async () => {
  const { measurements } = await inspectStyleContract();
  assert.deepEqual(styleProblems(measurements), []);
  assert.equal(measurements.literalLocations.length, 0);
  assert.ok(measurements.important <= 10);
});

test('theme text, selections and focus meet their applicable contrast thresholds', async () => {
  const { tokens } = await inspectStyleContract();
  const measured = themeContrast(tokens);
  assert.equal(measured.length, 27);
  assert.deepEqual(measured.filter(({ ratio, minimum }) => ratio < minimum), []);
});

test('common workflow marks the current step, its alternatives and unavailable actions', () => {
  const markup = stepBarMarkup({
    label: 'Proef',
    actionAttribute: 'data-p-action',
    steps: [
      { id: 'selection', label: 'Kiezen', state: 'done', action: 'step:range' },
      { id: 'choice', label: 'Kies <greep>', state: 'current' },
      { id: 'apply', label: 'Toepassen', state: 'disabled', reason: 'Kies eerst een greep.' },
    ],
  });
  assert.match(markup, /data-step-id="choice"[^>]+aria-current="step"/);
  assert.doesNotMatch(markup, /data-step-id="choice"[^>]+aria-disabled/);
  assert.match(markup, /data-step-id="selection"[^>]+data-p-action="step:range"/);
  assert.match(markup, /data-step-id="apply"[^>]+title="Toepassen · Kies eerst een greep."/);
  const description = markup.match(/data-step-id="apply"[^>]+aria-describedby="([^"]+)"/)[1];
  assert.ok(markup.includes(`id="${description}" hidden>Kies eerst een greep.</span>`));
  assert.match(markup, /Kies &lt;greep&gt;/);
  const gallery = chordWorkflowMarkup({ active: 'preferences', available: id => id !== 'apply' });
  assert.match(gallery, /data-step-id="preferences"[^>]+aria-current="step"/);
  assert.match(gallery, /data-step-id="apply"[^>]+aria-disabled="true"/);
});

test('the steps can be reached with arrows, Home and End inside the steps only', () => {
  const root = new EventTarget();
  bindStepBarKeyboard(root);
  let focus;
  const items = ['first', 'second', 'third'].map(id => ({
    focus: () => { focus = id; }, closest: () => ({ querySelectorAll: () => items }),
    getAttribute: name => name === 'aria-current' && id === 'second' ? 'step' : null,
  }));
  function press(key) {
    const event = new Event('keydown', { cancelable: true });
    Object.defineProperties(event, {
      key: { value: key }, target: { value: { closest: () => items[1] } },
    });
    root.dispatchEvent(event);
    return event.defaultPrevented;
  }
  assert.equal(press('ArrowLeft'), true);
  assert.equal(focus, 'first');
  assert.equal(press('ArrowRight'), true);
  assert.equal(focus, 'third');
  assert.equal(press('Home'), true);
  assert.equal(focus, 'first');
  assert.equal(press('End'), true);
  assert.equal(focus, 'third');
  assert.equal(press('Enter'), true);
});
