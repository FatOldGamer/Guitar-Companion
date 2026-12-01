import { resolveShortcut, shortcutForAction } from './keyboard-shortcuts.mjs';

const groupSelector = '[data-p-arrangement-group]';
const compareSelector = '[data-p-action="step:compare"]';
const gripSelector = '[data-p-arrangement-grip]';

export function gripGroupStatus(group, { selected, skipped }) {
  if (skipped.has(group.id)) return 'skipped';
  return selected.has(group.id) || group.candidates.some((grip) => grip.configuredCount) ? 'chosen' : 'open';
}

export function nextUndecidedGrip(gallery, index) {
  return gallery.groups.findIndex(
    (group, candidate) => candidate > index && gripGroupStatus(group, gallery) === 'open',
  );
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
  const compare = modal.querySelector(`.progression-footer ${compareSelector}`);
  const candidates = [...(group?.querySelectorAll(gripSelector) ?? [])];
  const target = movement.compare
    ? compare
    : movement.close
      ? group?.querySelector('summary')
      : (candidates[movement.choice ?? 0] ??
        group?.querySelector('.progression-grip-custom') ??
        group?.querySelector('summary'));
  target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  target?.focus({ preventScroll: true });
  return Boolean(target);
}

export function createGripNavigation({ modal, read, draw, choose }) {
  function show(index, movement = {}) {
    const gallery = read();
    if (!gallery.groups[index]) return;
    gallery.active = index;
    gallery.open = movement.compare || movement.close ? new Set() : new Set([index]);
    gallery.navigation = { index, ...movement };
    draw();
  }

  function advance(index) {
    const next = nextUndecidedGrip(read(), index);
    if (next === -1) show(index, { compare: true });
    else show(next);
  }

  function move(direction) {
    const { active, groups } = read();
    const target = active + direction;
    if (target === groups.length) show(active, { compare: true });
    else if (target >= 0) show(target);
  }

  function click(action) {
    const gallery = read();
    if (action === 'gallery:previous') move(-1);
    else if (action === 'gallery:next') move(1);
    else if (action === 'gallery:skip') {
      const current = gallery.groups[gallery.active];
      if (!current) return true;
      gallery.selected.delete(current.id);
      gallery.skipped.add(current.id);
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

  return { show, advance, click, key };
}
