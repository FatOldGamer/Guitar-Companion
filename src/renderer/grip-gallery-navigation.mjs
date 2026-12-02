import { resolveShortcut, shortcutForAction } from './keyboard-shortcuts.mjs';

const groupSelector = '[data-p-arrangement-group]';
const gripSelector = '[data-p-arrangement-grip]';

export function gripGroupStatus(group, { selected, skipped }) {
  if (skipped.has(group.id)) return 'skipped';
  return selected.has(group.id) || group.candidates.some((grip) => grip.configuredCount) ? 'chosen' : 'open';
}

export function galleryKeyAttributes(title, ...actions) {
  const keys = actions.map(shortcutForAction).filter(Boolean);
  return {
    title: [title, ...keys.map(({ label }) => label)].join(' · '),
    aria: keys.map(({ aria }) => aria).join(' '),
  };
}

export function captureOpenGripGroups(gallery, body) {
  if (gallery.navigation || !body?.querySelector(groupSelector)) return;
  gallery.open = new Set(
    [...body.querySelectorAll(`${groupSelector}[open]`)].map(({ dataset }) => Number(dataset.pArrangementGroup)),
  );
}

export function finishGripNavigation(gallery, modal) {
  const movement = gallery.navigation;
  if (!movement) return false;
  gallery.navigation = null;
  const group = modal.querySelector(`[data-p-arrangement-group="${movement.index}"]`);
  const candidates = [...(group?.querySelectorAll(gripSelector) ?? [])];
  const target = movement.close
    ? group?.querySelector('summary')
    : (candidates[movement.choice ?? 0] ??
      group?.querySelector('.progression-grip-custom') ??
      group?.querySelector('summary'));
  target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  target?.focus({ preventScroll: true });
  return Boolean(target);
}

function gripDraft(gallery, id) {
  return { id, selected: gallery.selected.get(id), custom: gallery.custom.get(id), skipped: gallery.skipped.has(id) };
}

function restoreDraft(gallery, { id, selected, custom, skipped }) {
  if (selected) gallery.selected.set(id, selected);
  else gallery.selected.delete(id);
  if (custom) gallery.custom.set(id, custom);
  else gallery.custom.delete(id);
  if (skipped) gallery.skipped.add(id);
  else gallery.skipped.delete(id);
  gallery.preview = null;
  gallery.error = '';
}

export function createGripNavigation({ modal, read, draw, choose }) {
  function show(index, movement = {}) {
    const gallery = read();
    if (!gallery.groups[index]) return;
    gallery.active = index;
    gallery.open = movement.close ? new Set() : new Set([index]);
    gallery.navigation = { index, ...movement };
    draw();
  }

  function advance(index) {
    show(Math.min(index + 1, read().groups.length - 1));
  }

  function move(direction) {
    const { active, groups } = read();
    const target = active + direction;
    if (target >= 0 && target < groups.length) show(target);
  }

  function remember(index) {
    const gallery = read();
    const { id } = gallery.groups[index];
    gallery.undo.push(gripDraft(gallery, id));
    gallery.redo.length = 0;
  }

  function revisit(action) {
    const gallery = read();
    if (gallery.busy) return;
    const other = action === 'undo' ? 'redo' : 'undo';
    const draft = gallery[action].pop();
    if (!draft) return;
    const index = gallery.groups.findIndex(({ id }) => id === draft.id);
    if (index < 0) return;
    gallery[other].push(gripDraft(gallery, draft.id));
    restoreDraft(gallery, draft);
    show(index);
  }

  function click(action) {
    const gallery = read();
    if (action === 'gallery:previous') move(-1);
    else if (action === 'gallery:next') move(1);
    else if (action === 'gallery:undo') revisit('undo');
    else if (action === 'gallery:redo') revisit('redo');
    else if (action === 'gallery:skip') {
      const current = gallery.groups[gallery.active];
      if (!current) return true;
      if (!gallery.skipped.has(current.id)) remember(gallery.active);
      gallery.selected.delete(current.id);
      gallery.skipped.add(current.id);
      gallery.preview = null;
      advance(gallery.active);
    } else if (action.startsWith('gallery:group:')) show(Number(action.slice('gallery:group:'.length)));
    else return false;
    return true;
  }

  function key(event) {
    const binding = resolveShortcut(event, ['gallery']);
    if (!binding) return false;
    const gallery = read();
    const { action } = binding;
    const control = event.target.closest(gripSelector);
    if (action === 'gallery:confirm' && !control) return false;
    event.preventDefault();
    event.stopPropagation();
    if (action === 'gallery:apply') modal.querySelector('[data-p-action="arrangement-grips-apply"]')?.click();
    else if (action === 'gallery:confirm') choose(control.dataset.pAction, { confirmed: true });
    else if (action.startsWith('gallery:choose-')) {
      const index = Number(action.at(-1)) - 1;
      if (gallery.groups[gallery.active]?.candidates[index]) show(gallery.active, { choice: index });
    } else click(action);
    return true;
  }

  return { show, advance, remember, click, key };
}
