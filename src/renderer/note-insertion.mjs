import { instrumentDefinition } from '../instruments.mjs';
import { meterDuration } from '../measure-rhythm.mjs';
import { defaultNoteEntryPitch, noteEntryKey, stepNoteEntryPitch } from '../note-entry.mjs';
import './note-insertion.css';

const EPS = 1e-7;
const values = [
  [4, 'Hele noot'],
  [2, 'Halve noot'],
  [1.5, 'Gepunteerde kwartnoot'],
  [1, 'Kwartnoot'],
  [0.75, 'Gepunteerde achtste noot'],
  [0.5, 'Achtste noot'],
  [0.25, 'Zestiende noot'],
  [0.125, 'Tweeëndertigste noot'],
];

function gapPosition(target, event, context) {
  const { noteInsertBefore, noteInsertStaff, noteInsertVoice, noteInsertKind, noteInsertClef } = target.dataset;
  const svg = target.closest('svg');
  const beat = Number(noteInsertBefore);
  const measureIndex = Number(target.closest('.music-bar')?.dataset.measureIndex);
  const bar = context.score.measures[measureIndex];
  if (!bar || !svg || !Number.isFinite(beat)) return null;
  const tab = noteInsertKind === 'tab';
  const bounds = svg.getBoundingClientRect();
  const view = svg.viewBox.baseVal;
  const middleY = Number(svg.dataset.entryMidY),
    stepY = Number(svg.dataset.entryStepY);
  const mouse = event.type === 'click' && event.detail > 0 && bounds.height > 0;
  const logicalHeight = view.height || Number(svg.getAttribute('height')) || bounds.height;
  const logicalY = mouse ? ((event.clientY - bounds.top) * logicalHeight) / bounds.height + view.y : middleY;
  const steps = stepY > 0 ? Math.round((logicalY - middleY) / stepY) : 0;
  const definition = instrumentDefinition(context.part, context.settings);
  const entry = { ...context, entryClef: noteInsertClef };
  const base = defaultNoteEntryPitch(entry, beat);
  const pitch = tab || definition.percussion ? base : stepNoteEntryPitch(base, -steps, noteEntryKey(entry, beat));
  const string = tab ? Math.min(definition.stringCount, Math.max(1, steps + 1)) : undefined;
  const capo = context.part.capo ?? 0;
  const fretLimit = Math.min(context.settings.maxFret ?? 24, 24 - capo);
  return {
    bar,
    measureIndex,
    beat,
    tab,
    string,
    fretLimit,
    pitch,
    staff: Number(noteInsertStaff) || 1,
    voice: noteInsertVoice || '1',
    openPitch: tab ? definition.tuning[definition.stringCount - string] + capo : undefined,
  };
}

function choosePitch(menu, position, pitchLabel) {
  const { pitch, tab, string, fretLimit } = position;
  const label = menu.querySelector('[data-insert-pitch-label]'),
    control = menu.elements?.pitch ?? menu.querySelector('[name=pitch]');
  label.textContent = tab ? `Fret · snaar ${string}` : 'Toonhoogte';
  const first = tab ? 0 : Math.max(0, pitch.midi - 24);
  const last = tab ? fretLimit : Math.min(127, pitch.midi + 24);
  for (let value = first; value <= last; value++) {
    const option = menu.ownerDocument.createElement('option');
    option.value = value;
    option.textContent = tab ? String(value) : pitchLabel(value);
    control.append(option);
  }
  control.value = String(tab ? 0 : pitch.midi);
}

function placeMenu(menu, anchor) {
  const bounds = anchor.getBoundingClientRect(),
    view = menu.ownerDocument.documentElement;
  const left = Math.max(8, Math.min(bounds.left, view.clientWidth - menu.offsetWidth - 8));
  const top =
    bounds.bottom + menu.offsetHeight + 8 < view.clientHeight
      ? bounds.bottom + 5
      : Math.max(8, bounds.top - menu.offsetHeight - 5);
  Object.assign(menu.style, { left: `${left}px`, top: `${top}px` });
}

function paintMovement(sheet, context, position, result) {
  const end = position.bar.start + position.bar.length;
  const ids = new Set(
    context.part.notes
      .filter(({ beat }) => beat < end - EPS && Math.abs(result.mapping.mapBeat(beat) - beat) > EPS)
      .map(({ editId }) => editId),
  );
  for (const glyph of sheet.querySelectorAll('[data-entry-note-id],[data-note-id]')) {
    if (ids.has(glyph.dataset.entryNoteId ?? glyph.dataset.noteId))
      glyph.toggleAttribute('data-note-insert-moving', true);
  }
  for (const bar of sheet.querySelectorAll('.music-bar[data-measure-index]')) {
    const index = Number(bar.dataset.measureIndex);
    if (index > position.measureIndex && result.growth > EPS) bar.toggleAttribute('data-note-insert-shift', true);
  }
  return ids.size;
}

function describeMovement(result, duration, moved, position, measureCount) {
  const { bar, measureIndex } = position;
  const local = moved ? ` ${moved === 1 ? '1 noot schuift' : `${moved} noten schuiven`} binnen deze maat.` : '';
  const later =
    measureIndex < measureCount - 1 && result.growth > EPS
      ? ` Latere maten beginnen ${meterDuration(result.growth, bar)} later. Hun noten blijven op dezelfde tel in hun eigen maat.`
      : '';
  const excess = result.overflow > EPS ? ` Deze maat krijgt ${meterDuration(result.overflow, bar)} te veel.` : '';
  return `${meterDuration(duration, bar)} invoegen.${local}${later}${excess}`;
}

/** A temporary overlay keeps the actual score unchanged until a preview is confirmed. */
export function createNoteInsertionMenu(document, services) {
  let active;
  function close({ focus = false } = {}) {
    if (!active) return;
    const { anchor, menu, listeners } = active;
    active = undefined;
    listeners.abort();
    anchor.setAttribute('aria-expanded', 'false');
    anchor.removeAttribute('data-note-insert-selected');
    clearMovement(document);
    menu.remove();
    if (focus && anchor.isConnected) anchor.focus({ preventScroll: true });
  }

  function open(anchor, event) {
    close();
    const context = services.context();
    const position = gapPosition(anchor, event, context);
    if (!position) return;
    const menu = document.createElement('dialog');
    const listeners = new globalThis.AbortController();
    active = { anchor, menu, listeners };
    connectMenu(document, services, { ...active, context, position, close });
  }

  return { open, close };
}

function initializeMenu(menu, { bar, measureIndex, beat }) {
  menu.id = 'note-insert-menu';
  menu.setAttribute('aria-labelledby', 'note-insert-title');
  menu.innerHTML = `<form><header><strong id="note-insert-title">Noot invoegen</strong>
    <button class="button" type="button" value="cancel" aria-label="Sluiten">×</button></header>
    <p data-note-insert-position></p>
    <div class="note-insert-fields"><label><span data-insert-pitch-label></span><select name="pitch"></select></label>
    <label>Nootwaarde<select name="duration">${values.map(([value, name]) => `<option value="${value}" ${value === 1 ? 'selected' : ''}>${name}</option>`).join('')}</select></label></div>
    <p data-note-insert-status role="status" hidden></p>
    <p data-note-insert-preview role="status" hidden></p>
    <div class="note-insert-actions"><button class="button" type="submit" value="place" data-action="note-insert-here">Plaats op deze tel</button>
    <button class="button primary" type="submit" value="time" data-action="note-insert-time">Voeg tijd in</button>
    <button class="button" type="submit" value="paste" data-action="note-insert-paste" aria-keyshortcuts="Control+Shift+V" hidden>Plak ertussen · Ctrl+Shift+V</button>
    <button class="button primary" type="submit" value="confirm" data-action="note-insert-confirm" hidden>Invoegen</button></div></form>`;
  menu.querySelector('[data-note-insert-position]').textContent =
    `Maat ${bar.label ?? measureIndex + 1} · tel ${new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 3 }).format(1 + ((beat - bar.start) * bar.denominator) / 4)}`;
  return menu.querySelector('form');
}

function noteAtPosition(position, value) {
  const pitch = position.tab
    ? { midi: position.openPitch + value, string: position.string, fret: value }
    : value === position.pitch.midi
      ? position.pitch
      : { midi: value };
  return { ...pitch, staff: position.staff, voice: position.voice };
}

function placementIssue({ bar, tab, beat }, notes, note, length) {
  if (beat + length > bar.start + bar.length + EPS) return 'Deze noot loopt voorbij de maatstreep.';
  if (
    tab &&
    notes.some(
      (current) =>
        current.string === note.string &&
        current.beat < beat + length - EPS &&
        current.beat + current.duration > beat + EPS,
    )
  )
    return 'Deze snaar klinkt al op deze tel.';
  if (
    !tab &&
    notes.some(
      (current) =>
        current.midi === note.midi &&
        Number(current.staff ?? 1) === note.staff &&
        String(current.voice ?? '1') === note.voice &&
        Math.abs(current.beat - beat) < EPS,
    )
  )
    return 'Deze toon staat al op deze tel.';
  return '';
}

function bindDismissal(document, { anchor, menu, close }, signal) {
  menu.querySelector('[value=cancel]').addEventListener('click', () => close({ focus: true }), { signal });
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (!menu.contains(event.target) && event.target !== anchor) close();
    },
    { signal, capture: true },
  );
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close({ focus: true });
    },
    { signal, capture: true },
  );
}

function safely(work, onError) {
  try {
    work();
  } catch (error) {
    onError(error);
  }
}

function preparePreview(form, services, { anchor, menu, context, position }, copied) {
  const { measureIndex, beat } = position;
  const preview = menu.querySelector('[data-note-insert-preview]'),
    sheet = anchor.closest('#sheet'),
    time = form.querySelector('[value=time]'),
    paste = form.querySelector('[value=paste]'),
    confirm = form.querySelector('[value=confirm]');
  let planned, mode;
  function prepare(action) {
    const pasting = action === 'paste';
    const operation = { type: 'insert-time', measureIndex, beat };
    const length = pasting
      ? copied.reduce((end, note) => Math.max(end, note.beat + note.duration), 0)
      : Number(form.elements.duration.value);
    Object.assign(
      operation,
      pasting
        ? { notes: copied }
        : { duration: length, note: noteAtPosition(position, Number(form.elements.pitch.value)) },
    );
    mode = action;
    planned = undefined;
    preview.hidden = true;
    time.hidden = false;
    paste.hidden = !copied.length;
    confirm.hidden = true;
    clearMovement(sheet);
    planned = services.plan(operation);
    const moved = paintMovement(sheet, context, position, planned);
    preview.textContent = describeMovement(planned, length, moved, position, context.score.measures.length);
    preview.hidden = false;
    time.hidden = true;
    paste.hidden = true;
    confirm.hidden = false;
    confirm.textContent = pasting ? 'Plakken en invoegen' : 'Invoegen';
    if (pasting)
      for (const control of form.querySelectorAll('.note-insert-fields,[value=place],[data-note-insert-status]')) {
        control.hidden = true;
      }
    placeMenu(menu, anchor);
  }
  paste.hidden = !copied.length;
  return {
    prepare,
    confirm,
    result: () => planned,
    refresh: () => {
      if (planned && mode === 'time') prepare(mode);
    },
  };
}

function bindChoices(form, services, session) {
  const { menu, listeners, context, position, close } = session;
  const { signal } = listeners,
    { beat } = position,
    { pitch, duration } = form.elements;
  const status = menu.querySelector('[data-note-insert-status]'),
    place = form.querySelector('[value=place]');
  const copied = services.copiedNotes?.() ?? [];
  const preview = preparePreview(form, services, session, copied);
  const readNote = () => noteAtPosition(position, Number(pitch.value));
  function refresh() {
    status.textContent = placementIssue(position, context.part.notes, readNote(), Number(duration.value));
    place.disabled = Boolean(status.textContent);
    status.hidden = !status.textContent;
    preview.refresh();
  }
  const current = () =>
    services.context().revision === context.revision && services.context().part.id === context.part.id;
  function run(action) {
    if (!current()) {
      close();
      return;
    }
    if (action === 'time' || (action === 'paste' && copied.length)) {
      preview.prepare(action);
      preview.confirm.focus();
      return;
    }
    if (action === 'confirm' && preview.result()) {
      close();
      services.commit(preview.result());
      return;
    }
    if (action === 'place' && !place.disabled) {
      const result = services.plan({ type: 'insert-note', beat, duration: Number(duration.value), ...readNote() });
      close();
      services.commit(result);
    }
  }
  choosePitch(form, position, services.pitchLabel);
  refresh();
  form.addEventListener('change', () => safely(refresh, services.onError), { signal });
  form.addEventListener(
    'submit',
    (event) => {
      event.preventDefault();
      safely(() => run(event.submitter?.value), services.onError);
    },
    { signal },
  );
  form.addEventListener(
    'keydown',
    (event) => {
      if (!copied.length || !event.ctrlKey || !event.shiftKey || event.altKey || event.key.toLowerCase() !== 'v')
        return;
      event.preventDefault();
      safely(() => run('paste'), services.onError);
    },
    { signal },
  );
}

function clearMovement(root) {
  for (const item of root.querySelectorAll('[data-note-insert-moving],[data-note-insert-shift]')) {
    item.removeAttribute('data-note-insert-moving');
    item.removeAttribute('data-note-insert-shift');
  }
}

function connectMenu(document, services, session) {
  const { anchor, menu, listeners, position } = session;
  bindChoices(initializeMenu(menu, position), services, session);
  bindDismissal(document, session, listeners.signal);
  anchor.setAttribute('aria-expanded', 'true');
  anchor.toggleAttribute('data-note-insert-selected', true);
  document.body.append(menu);
  menu.show();
  placeMenu(menu, anchor);
  menu.querySelector('[name=pitch]').focus({ preventScroll: true });
}
