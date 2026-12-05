import { handleEditorConfirmation } from './editor-keyboard.mjs';
import { isShortcutField, resolveShortcut } from './keyboard-shortcuts.mjs';

const isActivation = (event) => !event.ctrlKey && !event.metaKey && !event.altKey && ['Enter', ' '].includes(event.key);

function commandScopes(session, event) {
  const { canEdit, scoreOpen, cursor, selection, builder, playback, playing } = session;
  const scopes = [];
  if (canEdit) {
    if (cursor && event.target.closest?.('#music-sheet')) scopes.push(cursor.kind);
    if (selection || cursor) scopes.push('selection');
  }
  if (scoreOpen && !builder) scopes.push('score');
  if (scoreOpen || builder || playback || playing) scopes.push('global');
  return scopes;
}

function take(event, work) {
  event.preventDefault();
  work();
  return true;
}

function handleFocusNavigation(document, event, services) {
  if (!event.target.matches?.('.ribbon-tab')) return false;
  const offsets = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  if (!(event.key in offsets) && !['Home', 'End'].includes(event.key)) return false;
  const names = services.ribbonNames();
  const index = names.indexOf(services.read().ribbonTab);
  const i =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? names.length - 1
        : (index + offsets[event.key] + names.length) % names.length;
  return take(event, () => {
    services.setRibbon(names[i]);
    document.getElementById('tab-' + names[i])?.focus();
  });
}

function handleBusy(document, event, services) {
  if (event.key === 'Escape') return take(event, () => services.run('cancel', event));
  if (event.key !== 'Tab') return false;
  const controls = [...document.querySelectorAll('#busy-strip button:not(:disabled)')];
  if (!controls.length) return false;
  return take(event, () => {
    const index = controls.indexOf(document.activeElement);
    controls[(index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length].focus();
  });
}

function handleEscape(document, event, services, session) {
  if (event.key !== 'Escape' || document.querySelector('dialog:modal')) return false;
  if (event.target.matches?.('[data-c-filter]') && event.target.value) {
    return take(event, () => {
      event.target.value = '';
      event.target.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    });
  }
  if (session.practicePanel && event.target.closest?.('#transport-practice-panel,.transport-actions')) {
    return take(event, () => services.run('practice-settings-close', event));
  }
  const editor = document.querySelector('#ribbon-inline-editor > dialog[open]');
  if (editor) return take(event, () => editor.close());
  if (session.compositionInput) return take(event, services.closeCompositionInput);
  if (session.builder?.selectedBars.length) return take(event, services.clearBuilderSelection);
  const outline = document.querySelector('.score-outline:not([hidden])');
  if (outline && !isShortcutField(event.target)) {
    const restoreFocus = outline.contains(event.target);
    return take(event, () => {
      void Promise.resolve(services.run('toggle-outline', event)).then(() => {
        if (restoreFocus) document.querySelector('#c-score-tools [data-action="toggle-outline"]')?.focus();
      });
    });
  }
  return false;
}

function handleActivation(event, services, editable, measureDialog) {
  if (!isActivation(event) || isShortcutField(event.target)) return false;
  const size = event.target.closest?.('#editor-preview [data-size-target]');
  if (size && services.hasSizePreview()) return take(event, () => services.selectSize(size.dataset.size));
  if (event.target.matches?.('[data-layout-row]') && services.hasLayoutSelection())
    return take(event, () => services.selectLayoutRow(Number(event.target.dataset.rowStart)));
  if (editable && event.target.matches?.('[data-select-text]'))
    return take(event, () => services.selectText(Number(event.target.dataset.selectText), measureDialog));
  const clef = editable && event.target.closest?.('#sheet [data-select-clef]');
  if (clef) return take(event, () => services.selectClef(clef));
  const rest = editable && event.target.closest?.('#sheet [data-rest-id]');
  if (rest) return take(event, () => services.selectRest(rest.dataset.restId));
  if (event.target.matches?.('[data-note-id][role="button"]'))
    return take(event, () => services.selectNote(event.target, event));
  return false;
}

function handleScopedCommand(event, services, session, dialog) {
  const measureDialog = dialog?.dataset.sheetWindow === 'measures';
  const canEdit = session.scoreOpen && !session.builder && !session.ensemble && (!dialog || measureDialog);
  if (handleActivation(event, services, canEdit, measureDialog)) return;
  const scopes = commandScopes({ ...session, canEdit }, event);
  const binding = resolveShortcut(
    event,
    dialog ? scopes.filter((scope) => scope === 'selection' || scope === 'score') : scopes,
  );
  if (
    !binding ||
    (dialog && binding.scope === 'score' && !['composition-select-all-notes', 'keyboard-copy'].includes(binding.action))
  )
    return;
  if (!canEdit && binding.action === 'composition-select-all-notes') return;
  take(event, () => services.run(binding.action, event, { measureDialog }));
}

function routeKey(document, services, event) {
  if (event.defaultPrevented || event.isComposing) return;
  const session = services.read();
  if (session.busy) return handleBusy(document, event, services);
  if (handleEscape(document, event, services, session)) return;
  const dialog =
    document.querySelector('dialog[open]:not([data-ribbon-editor])') ??
    event.target.closest?.('dialog[open][data-ribbon-editor]');
  const sheetDialog = dialog?.id === 'sheet-dialog';
  if (
    (sheetDialog || !dialog || dialog.matches('#ribbon-inline-editor > dialog')) &&
    handleEditorConfirmation(event, services.editorConfirmations)
  )
    return;
  if (dialog && !sheetDialog) return;
  if (handleFocusNavigation(document, event, services)) return;
  handleScopedCommand(event, services, session, dialog);
}

export function bindWorkspaceKeyboard(document, services) {
  document.addEventListener('keydown', (event) => routeKey(document, services, event));
}
