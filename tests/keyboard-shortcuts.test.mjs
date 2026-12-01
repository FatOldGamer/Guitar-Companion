import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SHORTCUTS,
  isShortcutField,
  resolveShortcut,
  resolveWheelShortcut,
  shortcutForAction,
} from '../src/renderer/keyboard-shortcuts.mjs';
import { handleEditorConfirmation } from '../src/renderer/editor-keyboard.mjs';

const staff = ['staff', 'selection', 'score', 'global'];
const tab = ['tab', 'selection', 'score', 'global'];
const gallery = ['gallery'];
const fromToken = (token) => {
  const [key, ...modifiers] = token.split('+').reverse();
  return {
    key: { Space: ' ', Plus: '+' }[key] ?? (key.length === 1 ? key.toLowerCase() : key),
    ctrlKey: modifiers.includes('Control'),
    shiftKey: modifiers.includes('Shift'),
    code: 'KeyQ',
  };
};
const input = { closest: (selector) => (selector.includes('input') ? input : null) };

test('all 61 proposals are discoverable and shortcut chords are unique inside each possible combined scope', () => {
  assert.deepEqual(
    [...new Set(SHORTCUTS.map(({ number }) => number))],
    Array.from({ length: 61 }, (_, index) => index + 1),
  );
  assert.equal(new Set(SHORTCUTS.map(({ action }) => action)).size, SHORTCUTS.length);
  for (const context of [staff, tab, gallery]) {
    const keys = new Map();
    for (const binding of SHORTCUTS.filter(({ scope }) => context.includes(scope))) {
      for (const key of binding.keys) {
        assert.ok(!keys.has(key), `${key}: ${binding.action} collides with ${keys.get(key)}`);
        keys.set(key, binding.action);
      }
    }
  }
});

for (const binding of SHORTCUTS.filter((binding) => binding.keys.length)) {
  test(`${binding.action} resolves only in its declared scope and never steals field input`, () => {
    const hints = shortcutForAction(binding.action);
    assert.ok(binding.label && binding.icon && hints.label);
    assert.equal(hints.aria, binding.keys.join(' '));
    for (const alias of binding.aliases) assert.deepEqual(shortcutForAction(alias), hints);
    for (const key of binding.keys) {
      const event = fromToken(key);
      assert.equal(resolveShortcut(event, [binding.scope]), binding);
      assert.equal(resolveShortcut(event, []), null);
      assert.equal(resolveShortcut({ ...event, target: input }, [binding.scope]), null);
      assert.equal(resolveShortcut({ ...event, isComposing: true }, [binding.scope]), null);
      assert.equal(resolveShortcut({ ...event, defaultPrevented: true }, [binding.scope]), null);
      assert.equal(resolveShortcut({ ...event, altKey: true }, [binding.scope]), null);
      assert.equal(resolveShortcut({ ...event, getModifierState: () => true }, [binding.scope]), null);
      assert.equal(resolveShortcut({ ...event, repeat: true }, [binding.scope]), binding.repeat ? binding : null);
    }
  });
}

test('Dutch shifted typography follows the typed symbol and never the physical key code', () => {
  const action = (event) => resolveShortcut(event, staff)?.action;
  for (const shiftKey of [true, false]) {
    for (const key of ['=', '+']) {
      assert.equal(action({ key, shiftKey, code: 'IntlBackslash' }), 'composition-tool:duration-double');
      assert.equal(action({ key, shiftKey, code: 'NumpadAdd', ctrlKey: true }), 'zoom-in');
    }
    for (const key of ['-', '−']) {
      assert.equal(action({ key, shiftKey, code: 'Minus' }), 'composition-tool:duration-halve');
      assert.equal(action({ key, shiftKey, code: 'NumpadSubtract', ctrlKey: true }), 'zoom-out');
    }
    assert.equal(action({ key: '<', shiftKey, code: 'Comma' }), 'composition-tool:crescendo');
    assert.equal(action({ key: '>', shiftKey, code: 'Period' }), 'composition-tool:diminuendo');
  }
  assert.equal(action({ key: 'v', code: 'KeyZ' }), 'composition-tool:vibrato');
  assert.equal(action({ key: 'V', shiftKey: true, code: 'KeyZ' }), 'composition-tool:wide-vibrato');
  assert.equal(action({ key: 'v', metaKey: true }), 'keyboard-paste');
  assert.equal(action({ key: 'Dead', code: 'Quote' }), undefined);
  assert.equal(action({ key: "'", code: 'Quote' }), undefined);
  assert.equal(shortcutForAction('zoom-in').aria, 'Control+= Control+Plus');
});

test('the same keys edit a TAB fret, staff position or grip only in the matching context', () => {
  assert.equal(resolveShortcut({ key: '1' }, staff).action, 'entry-add');
  assert.equal(resolveShortcut({ key: '1' }, tab).action, 'keyboard-fret:1');
  assert.equal(resolveShortcut({ key: '1' }, gallery).action, 'gallery:choose-1');
  assert.equal(resolveShortcut({ key: '5' }, staff), null);
  assert.equal(resolveShortcut({ key: '5' }, tab).action, 'keyboard-fret:5');
  assert.equal(resolveShortcut({ key: '5' }, gallery).action, 'gallery:choose-5');
  assert.equal(resolveShortcut({ key: '0' }, gallery), null);
  assert.equal(resolveShortcut({ key: 'ArrowRight' }, tab).action, 'keyboard-position-next');
  assert.equal(resolveShortcut({ key: 'ArrowRight' }, gallery).action, 'gallery:next');
  assert.equal(resolveShortcut({ key: 'r' }, gallery), null);
  assert.equal(resolveShortcut({ key: 'x' }, ['score', 'global']), null);
  assert.equal(shortcutForAction('composition-tool:dead-note').note, 'In Guitar Pro gebruik je X voor een dode noot.');
  assert.equal(shortcutForAction('composition-tool:palm-mute').note, 'In Guitar Pro demp je met P.');
});

test('native Space activation, editable regions and ordinary scrolling keep priority', () => {
  const button = { closest: (selector) => (selector.startsWith('button,') ? button : null) };
  assert.equal(resolveShortcut({ key: ' ', target: button }, staff), null);
  assert.equal(resolveShortcut({ key: ' ' }, staff).action, 'keyboard-play-pause');
  assert.equal(resolveShortcut({ key: ' ', ctrlKey: true, target: button }, staff).action, 'keyboard-play-start');
  for (const editable of [
    input,
    { isContentEditable: true },
    { closest: (selector) => selector.includes('combobox') },
  ]) {
    assert.ok(isShortcutField(editable));
    assert.equal(resolveShortcut({ key: 'r', target: editable }, tab), null);
  }
  assert.equal(resolveWheelShortcut({ deltaY: 3 }, ['score']), null);
  assert.equal(resolveWheelShortcut({ deltaY: 3, ctrlKey: true }, ['global']), null);
  assert.equal(resolveWheelShortcut({ deltaY: 0, ctrlKey: true }, ['score']), null);
  assert.equal(resolveWheelShortcut({ deltaY: -3, ctrlKey: true, target: input }, ['score']), null);
  assert.equal(resolveWheelShortcut({ deltaY: 3, ctrlKey: true }, ['score']).action, 'zoom-wheel');
  assert.deepEqual(shortcutForAction('zoom-wheel'), { label: 'Ctrl+scrollen', aria: '', note: '' });
});

test('native and app-specific editor fields retain their Enter behavior', () => {
  const calls = [];
  const submitter = {};
  const nested = {
    matches: () => true,
    tagName: 'INPUT',
    form: {
      dataset: { form: 'composition-inline' },
      querySelector: () => submitter,
      requestSubmit: (value) => calls.push(value),
    },
  };
  const layout = { tagName: 'INPUT', name: 'margin', form: { dataset: { form: 'sheet' } } };
  const select = { tagName: 'SELECT', name: 'transportTempoPercent', dispatchEvent: (event) => calls.push(event.type) };
  const plain = { tagName: 'TEXTAREA', form: { dataset: { form: 'chord-builder' } } };
  const service = { queueLayoutChange: (_form, name) => calls.push(name) };
  const enter = (target, options) =>
    handleEditorConfirmation(
      {
        key: 'Enter',
        target,
        preventDefault: () => calls.push('prevented'),
        ...options,
      },
      service,
    );
  assert.equal(enter(nested, { isComposing: true }), false);
  assert.equal(enter(plain), false);
  assert.equal(enter(layout), true);
  assert.equal(enter(select), true);
  assert.equal(enter(nested), true);
  assert.deepEqual(calls, ['prevented', 'margin', 'prevented', 'change', 'prevented', submitter]);
});
