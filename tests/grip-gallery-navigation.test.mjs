import test from 'node:test';
import assert from 'node:assert/strict';
import { createGripNavigation, finishGripNavigation, galleryKeyAttributes, gripGroupStatus } from '../src/renderer/grip-gallery-navigation.mjs';

test('grip group statuses distinguish configured, chosen and skipped grips', () => {
  const groups = ['C', 'Am', 'F', 'G7', 'Dm'].map((id) => ({ id, candidates: [] }));
  groups[2].candidates.push({ configuredCount: 1 });
  const gallery = { groups, selected: new Map([['C', {}]]), skipped: new Set(['G7']) };
  assert.deepEqual(
    groups.map((group) => gripGroupStatus(group, gallery)),
    ['chosen', 'open', 'chosen', 'skipped', 'open'],
  );
  gallery.selected.delete('C');
  assert.equal(gripGroupStatus(groups[0], gallery), 'open');
});

function navigationFixture() {
  const chords = ['C', 'Am', 'F', 'G7', 'Dm', 'Em', 'A7', 'D7', 'E7', 'F7', 'Bb', 'Gm'];
  const groups = chords.map((id) => ({ id, candidates: [{}] }));
  const gallery = { groups, selected: new Map(), custom: new Map(), skipped: new Set(), undo: [], redo: [], active: 0 };
  const focus = [];
  const modal = {
    querySelector(selector) {
      const index = Number(selector.match(/"(\d+)"/)[1]);
      return {
        querySelectorAll: () => [{
          scrollIntoView: () => focus.push(['scroll', index]),
          focus: () => focus.push(['focus', index]),
        }],
      };
    },
  };
  const navigation = createGripNavigation({
    modal,
    read: () => gallery,
    draw: () => finishGripNavigation(gallery, modal),
  });
  function choose(index) {
    navigation.remember(index);
    gallery.selected.set(chords[index], { frets: [null, 3, 2, 0, 1, 0] });
    navigation.advance(index);
  }
  const outcome = () => ({ active: gallery.active, open: [...gallery.open], focus: focus.at(-1) });
  return { choose, gallery, navigation, outcome };
}

test('choosing a grip opens the next group in score order, including a configured group, and stops on the last', () => {
  const { choose, gallery, navigation, outcome } = navigationFixture();
  gallery.groups[1].candidates[0].configuredCount = 1;
  for (let index = 0; index < gallery.groups.length; index += 1) {
    choose(index);
    const active = Math.min(index + 1, gallery.groups.length - 1);
    assert.deepEqual(outcome(), { active, open: [active], focus: ['focus', active] });
  }
  navigation.click('gallery:next');
  assert.deepEqual(outcome(), { active: 11, open: [11], focus: ['focus', 11] });
  navigation.click('gallery:group:6');
  choose(6);
  assert.deepEqual(outcome(), { active: 7, open: [7], focus: ['focus', 7] });
});

test('local undo returns to the edited group and redo restores the draft without touching other groups', () => {
  const { choose, gallery, navigation, outcome } = navigationFixture();
  for (let index = 0; index < 5; index += 1) choose(index);
  navigation.click('gallery:undo');
  assert.equal(gallery.selected.has('Dm'), false);
  assert.equal(gallery.selected.size, 4);
  assert.deepEqual(outcome(), { active: 4, open: [4], focus: ['focus', 4] });
  navigation.click('gallery:redo');
  assert.equal(gallery.selected.has('Dm'), true);
  assert.equal(gallery.selected.size, 5);
  assert.deepEqual(outcome(), { active: 4, open: [4], focus: ['focus', 4] });
});

test('gallery tooltips and ARIA reuse the shortcut registry', () => {
  const keys = galleryKeyAttributes('Greep kiezen', 'gallery:choose-3', 'gallery:confirm');
  assert.equal(keys.title, 'Greep kiezen · 3 · Enter');
  assert.equal(keys.aria, '3 Enter');
});
