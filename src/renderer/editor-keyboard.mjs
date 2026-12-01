const inlineConfirm = '[data-form="composition-inline"] input:not([type="checkbox"]):not([type="radio"])';
const meterFields = new Set(['meterNumerator', 'meterDenominator']);
const changeFields = new Set(['selectionBpm', 'selectionLoops', 'transportBpm', 'transportTempoPercent']);
const workspaceForms = new Set([
  'edit-settings',
  'chord-settings',
  'quick-layout',
  'note-pitch',
  'chord-symbol',
  'measure-markup',
]);

function requestPrimary(target) {
  const form = target.form;
  const primary = form?.querySelector('button.primary:not(:disabled)');
  if (!primary) return null;
  return () => form.requestSubmit(primary);
}

function handleChange(target) {
  target.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
}

function checkedCommit(target, commit, services) {
  return () => {
    try {
      commit();
    } catch (error) {
      services.showEditorError(target, error);
    }
  };
}

function editorIntent(target, services) {
  const { form, name, tagName } = target;
  const formKind = form?.dataset.form;
  if (target.matches?.(inlineConfirm)) return requestPrimary(target);
  if (formKind === 'chord-builder' && tagName !== 'BUTTON' && tagName !== 'TEXTAREA') {
    return meterFields.has(name)
      ? () => {
          void services.changeComposerMeter().catch(services.onError);
        }
      : () => services.syncBuilderInput(target);
  }
  if (target.matches?.('[data-neck-input]') || changeFields.has(name)) return () => handleChange(target);
  if (tagName === 'BUTTON') return null;
  return settingsIntent(target, formKind, services);
}

function settingsIntent(target, formKind, services) {
  const { form, name, tagName } = target;
  if (formKind === 'tempo-settings') return checkedCommit(target, () => services.commitTempoControl(target), services);
  if (form?.id === 'practice-form')
    return checkedCommit(target, () => services.commitPracticeControl(target), services);
  if (workspaceForms.has(formKind))
    return checkedCommit(target, () => services.commitWorkspaceControl(form, target), services);
  if (target.dataset?.sizeNumber && !services.busy) return () => services.finishNumericSize(target, true);
  if (tagName === 'INPUT' && (services.autoLayoutForms?.has(formKind) || formKind === 'sheet'))
    return () => services.queueLayoutChange(form, name);
  return null;
}

/** Custom Enter handling for fields that commit live changes, separate from workspace commands. */
export function handleEditorConfirmation(event, services) {
  if (event.defaultPrevented || event.isComposing || event.key !== 'Enter' || !event.target) return false;
  const intent = editorIntent(event.target, services);
  if (!intent) return false;
  event.preventDefault();
  intent();
  return true;
}
