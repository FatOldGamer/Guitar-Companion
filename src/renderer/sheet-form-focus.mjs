export function activeLayoutControl() {
  const active = document.activeElement;
  const panel = active?.closest('#sheet-dialog, #tool-panel');
  if (!panel?.contains(active)) return null;
  const base = `#${panel.id}`;
  if (active.id?.startsWith('layout-scope-')) return `${base} #${CSS.escape(active.id)}`;
  if (active.dataset.sheetChoice) return `${base} [data-sheet-choice="${CSS.escape(active.dataset.sheetChoice)}"]`;
  if (active.dataset.measureMark) return `${base} [data-measure-mark="${CSS.escape(active.dataset.measureMark)}"]`;
  if (active.name && active.form?.dataset.form) {
    return `${base} [data-form="${CSS.escape(active.form.dataset.form)}"] [name="${CSS.escape(active.name)}"]`;
  }
  if (active.name && active.form?.id)
    return `${base} #${CSS.escape(active.form.id)} [name="${CSS.escape(active.name)}"]`;
  if (active.dataset.action) return `${base} [data-action="${CSS.escape(active.dataset.action)}"]`;
  return null;
}

export function queueSheetFormChange(form, commit, blocked, notify) {
  setTimeout(() => {
    if (!form.isConnected || blocked()) return;
    const focus = activeLayoutControl();
    try {
      commit();
    } catch (error) {
      notify(error.message, true);
    } finally {
      if (!form.isConnected && focus) document.querySelector(focus)?.focus({ preventScroll: true });
    }
  }, 0);
}
