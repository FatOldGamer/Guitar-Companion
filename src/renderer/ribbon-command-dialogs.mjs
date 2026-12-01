import { findRibbonCommand, ribbonCommandIndex, searchRibbonCommands } from '../audit-c-workspace.mjs';
import { WORKSPACE_AREAS } from '../neutral-navigation.mjs';
import { planPractice, PracticeSession } from '../practice.mjs';
import { harmonyAuditionScore } from '../harmony-session.mjs';
import { revealRibbonElement } from '../ribbon-disclosure-scroll.mjs';
import { uiIcon } from '../ui-icons.mjs';
import { SHORTCUTS, shortcutForAction } from './keyboard-shortcuts.mjs';

function allRibbonCommands(services) {
  const { hasCommand, state, workspaceInspector, workspaceTools } = services;
  const areas = [...WORKSPACE_AREAS].sort(
    (a, b) => Number(b.id === state.ribbonTab) - Number(a.id === state.ribbonTab),
  );
  const template = document.createElement('template');
  const rows = areas.flatMap(({ id, label }) => {
    template.innerHTML = workspaceTools({ tab: id, commandIndex: true });
    for (const slot of template.content.querySelectorAll('[data-inspector-slot]'))
      slot.innerHTML = workspaceInspector(slot.dataset.inspectorSlot, id);
    const controls = new Map(
      [...template.content.querySelectorAll('button[data-action]')].map((button) => [button.dataset.action, button]),
    );
    return ribbonCommandIndex(template.content, id, services.stationLabel?.(id) ?? label)
      .filter(({ action }) => hasCommand(action))
      .map((row) => {
        const control = controls.get(row.action);
        const reason =
          control?.disabled || control?.getAttribute('aria-disabled') === 'true'
            ? control.dataset.cReason || 'Kies een passende selectie om deze opdracht te gebruiken.'
            : '';
        return { ...row, control, reason, icon: control?.querySelector('[data-icon]')?.dataset.icon };
      });
  });
  const known = new Set(rows.map(({ action }) => action));
  for (const { action, label, icon, scope } of SHORTCUTS) {
    if (known.has(action) || scope === 'gallery' || !hasCommand(action)) continue;
    rows.push({ tab: scope === 'score' ? 'view' : state.ribbonTab, tabLabel: 'Sneltoetsen', action, label, icon });
  }
  return rows;
}

async function showRibbonCommand(services, { tab, action: command, control, reason }) {
  const { $, docking, notify, rememberRibbonTasks, setCommandLegend, setRibbon, state } = services;
  if (services.executeCommand) {
    if (reason) {
      notify(reason);
      return;
    }
    if (!['view', 'files'].includes(tab)) setRibbon(tab);
    await services.executeCommand(command, control);
    return;
  }
  if (docking.isDetached(tab)) {
    const target = { tab, action: command, serial: ++services.serial };
    services.detachedTarget = target;
    try {
      await docking.open(tab);
    } finally {
      if (services.detachedTarget === target) services.detachedTarget = null;
    }
    return;
  }
  state.commandFilters.delete(tab);
  setRibbon(tab);
  const target = findRibbonCommand($('#ribbon-tools'), command);
  if (target) {
    rememberRibbonTasks();
    target.focus({ preventScroll: true });
    revealRibbonElement(target);
    setCommandLegend(target);
  } else {
    $('#ribbon-tools [data-c-filter]')?.focus({ preventScroll: true });
    notify('Deze opdracht is bij de huidige selectie niet beschikbaar.');
  }
}

async function openGlobalRibbonSearch(services) {
  const { $, dialog, escape, state } = services;
  const index = allRibbonCommands(services);
  const initial = state.commandFilters.get(state.ribbonTab) ?? '';
  const closed = dialog({
    title: 'Zoek een opdracht',
    body: `<section class="c-global-command-search"><label class="field"><span>Opdracht</span><input type="search" data-c-global-query value="${escape(initial)}" autocomplete="off"></label><p class="c-global-command-count" data-c-global-count role="status"></p><ul class="c-global-command-results" aria-label="Gevonden opdrachten"></ul></section>`,
    buttons: [['cancel', 'Sluiten']],
  });
  const form = $('dialog.modal[open] .c-global-command-search').closest('form');
  form.closest('dialog').setAttribute('aria-label', 'Zoek een opdracht');
  const search = form.querySelector('[data-c-global-query]');
  const count = form.querySelector('[data-c-global-count]');
  const result = form.querySelector('.c-global-command-results');
  let matches = [];
  function updateResults() {
    matches = searchRibbonCommands(index, search.value);
    count.textContent = !search.value.trim()
      ? 'Typ de naam van een opdracht.'
      : matches.length
        ? `${matches.length} ${matches.length === 1 ? 'opdracht' : 'opdrachten'}`
        : 'Geen opdracht gevonden.';
    result.innerHTML = matches
      .map(({ action, label, tabLabel, reason, icon }, i) => {
        const shortcut = shortcutForAction(action);
        const hint = [label, shortcut?.label, shortcut?.note].filter(Boolean).join(' · ');
        return `<li><button type="submit" class="button" value="match:${i}" data-c-global-result data-command-action="${escape(action)}" title="${escape(hint)}"${shortcut?.aria ? ` aria-keyshortcuts="${escape(shortcut.aria)}"` : ''}${reason ? ' data-d5-unavailable' : ''}><span>${uiIcon(icon ?? 'edit')}${escape(label)}</span><span>${escape(reason || tabLabel)}</span></button></li>`;
      })
      .join('');
    result.scrollTop = 0;
  }
  search.addEventListener('input', updateResults);
  search.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    const first = result.querySelector('button');
    if (event.key === 'Escape') {
      event.preventDefault();
      form.closest('dialog').close('cancel');
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (first) form.requestSubmit(first);
    }
    if (event.key === 'ArrowDown' && first) {
      event.preventDefault();
      first.focus();
    }
  });
  result.addEventListener('keydown', (event) => {
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    const buttons = [...result.querySelectorAll('button')],
      index = buttons.indexOf(document.activeElement);
    if (index < 0) return;
    event.preventDefault();
    (event.key === 'ArrowDown' ? (buttons[index + 1] ?? buttons[index]) : (buttons[index - 1] ?? search)).focus();
  });
  updateResults();
  search.focus({ preventScroll: true });
  const chosen = await closed;
  const match = matches[Number(chosen?.result.split(':')[1])];
  if (match) await showRibbonCommand(services, match);
}

async function openRibbonHelp(services) {
  const { $, dialog, escape, state } = services;
  const shortcuts = SHORTCUTS.flatMap(({ action, label, number }) => {
    if (number === 6) return action.endsWith(':0') ? [['Fret invullen in TAB', '0–9']] : [];
    if (number === 52) return action.endsWith('-1') ? [['Kies een greep in het Greepvenster', '1–9']] : [];
    const binding = shortcutForAction(action);
    return [[label, binding.label, binding.note]];
  });
  const listenButtons = [
    ['length', 'Halve, kwart- en achtste noot', 'duration'],
    ['attack', 'Gewoon, staccato, tenuto', 'staccato'],
    ['trill', 'Gewoon, met triller', 'trill'],
  ];
  const preview = (duration) => ({ midi: 64, beat: 0, duration });
  const examples = {
    length: [preview(2), { ...preview(1), beat: 2.5 }, { ...preview(0.5), beat: 4 }],
    attack: [0, 1.25, 2.5].map((beat, index) => ({
      ...preview(1),
      beat,
      expression: index ? { articulations: [index === 1 ? 'staccato' : 'tenuto'] } : undefined,
    })),
    trill: [preview(1), { ...preview(1), beat: 1.75, expression: { ornaments: ['trill'] } }],
  };
  const closed = dialog({
    title: 'Hulp en sneltoetsen',
    body: `<section class="c-help"><dl>${shortcuts.map(([label, keys, note]) => `<dt>${escape(label)}</dt><dd title="${escape(note)}"><kbd>${escape(keys)}</kbd></dd>`).join('')}</dl><h3>Luister naar het verschil</h3><div class="c-help-examples">${listenButtons.map(([id, label, icon]) => `<button type="button" class="button" data-c-listen="${id}">${uiIcon(icon)}${escape(label)}</button>`).join('')}</div><p data-c-help-status role="status"></p></section>`,
    buttons: [['cancel', 'Gereed', true]],
  });
  const modal = $('dialog.modal[open]:last-of-type'),
    status = modal?.querySelector('[data-c-help-status]');
  let listening;
  for (const button of modal?.querySelectorAll('[data-c-listen]') ?? [])
    button.addEventListener('click', async () => {
      if (state.playing) {
        status.textContent = 'Pauzeer het stuk om een voorbeeld te beluisteren.';
        return;
      }
      listening ??= new PracticeSession();
      status.textContent = 'Voorbeeld afspelen…';
      try {
        await listening.start(planPractice(harmonyAuditionScore(examples[button.dataset.cListen], { tempo: 96 })), {
          click: false,
          backing: true,
          onComplete: () => {
            status.textContent = '';
          },
          onError: (error) => {
            status.textContent = error.message;
          },
        });
      } catch (error) {
        status.textContent = error.message;
      }
    });
  await closed;
  listening?.stop();
}

export function createRibbonCommandDialogs(context) {
  const services = { ...context, detachedTarget: null, serial: 0 };
  return {
    openGlobalRibbonSearch: () => openGlobalRibbonSearch(services),
    openRibbonHelp: () => openRibbonHelp(services),
    get detachedTarget() {
      return services.detachedTarget;
    },
  };
}
