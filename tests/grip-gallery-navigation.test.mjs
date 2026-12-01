import test from 'node:test';
import assert from 'node:assert/strict';
import { gripGroupStatus, nextUndecidedGrip, galleryKeyAttributes } from '../src/renderer/grip-gallery-navigation.mjs';

test('grip navigation follows the printed chord order and advances past chosen and skipped groups', () => {
  const groups = ['C', 'Am', 'F', 'G7', 'Dm'].map((id) => ({ id, candidates: [] }));
  groups[2].candidates.push({ configuredCount: 1 });
  const gallery = { groups, selected: new Map([['C', {}]]), skipped: new Set(['G7']) };
  assert.deepEqual(
    groups.map((group) => gripGroupStatus(group, gallery)),
    ['chosen', 'open', 'chosen', 'skipped', 'open'],
  );
  assert.equal(nextUndecidedGrip(gallery, 0), 1);
  gallery.selected.set('Am', {});
  assert.equal(nextUndecidedGrip(gallery, 0), 4);
  assert.equal(nextUndecidedGrip(gallery, 4), -1);
  gallery.selected.delete('C');
  assert.equal(gripGroupStatus(groups[0], gallery), 'open');
  assert.equal(
    nextUndecidedGrip(gallery, 4),
    -1,
    'Completion returns to Compare without reopening intentionally passed groups.',
  );
});

test('gallery tooltips and ARIA reuse the shortcut registry', () => {
  const keys = galleryKeyAttributes('Greep kiezen', 'gallery:choose-3', 'gallery:confirm');
  assert.equal(keys.title, 'Greep kiezen · 3 · Enter');
  assert.equal(keys.aria, '3 Enter');
});
