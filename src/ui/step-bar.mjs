import { uiIcon } from '../ui-icons.mjs';

const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (character) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

function stepItem(step, index, { actionAttribute, metadataPrefix }) {
  const { id, label, icon, state, reason, action, status, statusKey = state } = step;
  const title = [label, status, reason].filter(Boolean).join(' · ');
  const current = state === 'current' ? ' aria-current="step"' : '';
  const deactivated = action ? ` ${actionAttribute}="${escape(action)}"` : ' aria-disabled="true"';
  const data = metadataPrefix
    ? ` data-${metadataPrefix}="${escape(id)}" data-${metadataPrefix}-state="${escape(statusKey)}"`
    : '';
  const marker = state === 'done' || statusKey === 'chosen'
    ? uiIcon('check')
    : state === 'skipped' || statusKey === 'skipped' ? uiIcon('harmony-omit') : index + 1;
  return `<button type="button" class="button step-bar-item" data-step-id="${escape(id)}" data-step-state="${escape(state)}"${data}${current}${deactivated}
    title="${escape(title)}" aria-label="${escape(title)}"><span class="step-bar-marker" aria-hidden="true">${marker}</span>
    <span class="step-bar-label">${icon ? uiIcon(icon) : ''}${escape(label)}</span></button>`;
}

export function stepBarMarkup({ label, steps, classes = '', actionAttribute = 'data-action', metadataPrefix, compact = false }) {
  return `<nav class="step-bar${compact ? ' step-bar-compact' : ''}${classes ? ' ' + classes : ''}" aria-label="${escape(label)}">
    ${steps.map((step, index) => stepItem(step, index, { actionAttribute, metadataPrefix })).join('')}</nav>`;
}

export function bindStepBarKeyboard(root) {
  root.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const step = event.target.closest?.('[data-step-id]');
    const bar = step?.closest('.step-bar');
    if (!bar) return;
    const items = [...bar.querySelectorAll('[data-step-id]')];
    const current = items.indexOf(step);
    const target = event.key === 'Home' ? 0
      : event.key === 'End' ? items.length - 1
        : (current + (event.key === 'ArrowLeft' ? -1 : 1) + items.length) % items.length;
    event.preventDefault();
    event.stopPropagation();
    items[target]?.focus();
  }, { capture: true });
}
