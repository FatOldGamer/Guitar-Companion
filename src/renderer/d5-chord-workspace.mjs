import { parseHarmonyChord } from '../harmony-theory.mjs';
import { getIconGenre, uiIcon } from '../ui-icons.mjs';
import { stepBarMarkup } from '../ui/step-bar.mjs';
import { genrePitchText } from '../project-genre.mjs';
import { tonalityLabel } from '../score-tonality.mjs';
import { createChordTaskState } from './d5-chord-task-state.mjs';
import {
  chooseChordGrip,
  chordTaskCommands,
  currentChordTask,
  hearChordContinuation,
} from './d5-chord-task-controller.mjs';
import { shortcutForAction } from './keyboard-shortcuts.mjs';
import {
  chordAnalysis,
  chordNotes,
  chordWorkspaceModel,
  continuationOptions,
  continuationTarget,
  fretToneRows,
  gripDiagram,
  gripEdit,
  previewSymbol,
  qualityChoices,
  sameFrets,
  voicingCandidates,
  writeContinuation,
} from './d5-chord-model.mjs';

const escape = (value) =>
  genrePitchText(value, getIconGenre()).replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
const windowSize = 5;
function chordButton(id, label, icon, { text = false, primary = false, attributes = '' } = {}) {
  const shortcut = shortcutForAction(id);
  const title = [label, shortcut?.label, shortcut?.note].filter(Boolean).join(' · ');
  const classes = text ? 'd5-chord-wide' : 'd5-chord-icon';
  return `<button type="button" class="${classes}${primary ? ' d5-chord-primary btn btn-primary btn-lg' : ''}" data-action="${id}" aria-label="${escape(label)}" title="${escape(title)}"${shortcut?.aria ? ` aria-keyshortcuts="${escape(shortcut.aria)}"` : ''}${attributes ? ' ' + attributes : ''}>${uiIcon(icon)}${text ? `<span>${escape(label)}</span>` : ''}</button>`;
}
const iconButton = (id, label, icon) => chordButton(id, label, icon);
const message = (text) => `<p class="d5-chord-hint">${escape(text)}</p>`;
const roleText = (analysis) => (analysis.role ? `${analysis.label} · ${analysis.role}` : analysis.label);

function chordCell(row, index, active) {
  const analysis = chordAnalysis(row.chord.symbol, row.tonality);
  const title = `Maat ${row.measure}, ${row.chord.symbol}${analysis.roleName ? ', ' + analysis.roleName : ''}`;
  return `<button type="button" class="d5-chord-cell" data-harmony-role="${analysis.role}" data-action="d5-chord:select:${index}"
    aria-pressed="${index === active}" title="${escape(title)}" aria-label="${escape(title)}">
    <strong>${escape(row.chord.symbol)}</strong><small>${escape(roleText(analysis))}</small><small class="d5-chord-measure">${escape(row.measure)}</small>
  </button>`;
}

function schema(model, offset) {
  const end = Math.min(offset + windowSize, model.chords.length);
  const key = tonalityLabel(model.openingKey, getIconGenre());
  const chords = model.chords
    .slice(offset, end)
    .map((row, i) => chordCell(row, offset + i, model.current))
    .join('');
  return `<section class="d5-chord-surface d5-chord-schema" aria-labelledby="d5-schema-title">
    <div class="d5-chord-toolbar"><h2 id="d5-schema-title">Akkoordenschema</h2><span class="d5-key-chip" data-project-key="${escape(key)}">${escape(key)}</span>
      ${chords ? '<div class="d5-chord-legend"><span data-harmony-role="T">T · tonica</span><span data-harmony-role="S">S · subdominant</span><span data-harmony-role="D">D · dominant</span></div>' : ''}
      <div class="d5-chord-pages">
        ${offset > 0 ? iconButton('d5-chord:page:back', 'Vorige akkoorden', 'back') : ''}
        ${model.chords.length > windowSize ? `<span>${offset + 1}–${end} van ${model.chords.length}</span>` : ''}
        ${end < model.chords.length ? iconButton('d5-chord:page:next', 'Volgende akkoorden', 'next') : ''}
        ${model.measures.length < 1500 ? iconButton('d5-chord:measure-add', 'Maat toevoegen', 'plus') : ''}
      </div>
    </div>
    ${chords ? `<div class="d5-chord-strip">${chords}</div>` : message('Kies rechts een akkoord om te beginnen.')}
  </section>`;
}

function qualityRow(row, selected) {
  if (!row) return '';
  if (parseHarmonyChord(row.chord.symbol).status !== 'known') return '';
  const carried = parseHarmonyChord(row.chord.symbol);
  const choices = qualityChoices.map((quality) => {
    const current = selected ?? carried.quality;
    const value = quality || 'maj';
    return `<button type="button" class="d5-chord-chip ui-choice" data-action="d5-chord:quality:${value}" aria-pressed="${current === quality}">${value}</button>`;
  });
  return `<div class="d5-chord-qualities" aria-label="Akkoordtype" role="group">${choices.join('')}</div>`;
}

const neckStart = 49;
const neckFretWidth = 37;
const stringY = (index) => 15 + (5 - index) * 17;

function guitarNeck(symbol, tuning, capo, maxFret, grip) {
  const fretCount = Math.min(maxFret - capo, 12);
  if (fretCount < 1) return '';
  const last = Math.max(fretCount, ...(grip?.frets ?? []).filter(Number.isInteger));
  const first = last - fretCount + 1;
  const end = neckStart + fretCount * neckFretWidth;
  const fretX = (fret) => (fret === 0 ? 32 : neckStart + (fret - first + 0.5) * neckFretWidth);
  const board = `<rect class="d5-neck-wood" x="${neckStart}" y="5" width="${end - neckStart}" height="105" rx="4"/>`;
  const wires = Array.from({ length: fretCount + 1 }, (_, index) => {
    const fret = first + index - 1;
    const boundary = neckStart + neckFretWidth * index;
    const number = index ? `<text x="${fretX(fret)}" y="123" text-anchor="middle">${capo + fret}</text>` : '';
    return `<path class="d5-neck-wire" d="M${boundary} 5V110" stroke-width="${!index && first === 1 ? '3' : '1'}"/>${number}`;
  }).join('');
  const strings = Array.from({ length: tuning.length }, (_, position) => {
    const index = tuning.length - 1 - position;
    const y = stringY(index);
    return `<text class="d5-neck-string" data-string="${6 - index}" x="11" y="${y + 3.5}" text-anchor="middle">${6 - index}</text><path class="d5-neck-wire" d="M20 ${y}H${end}" stroke-width="${2.1 - index * 0.18}"/>`;
  }).join('');
  const markers = fretToneRows(tuning, capo, last, symbol)
    .filter(({ fret }) => fret === 0 || fret >= first)
    .map(({ stringIndex, fret, name, degree }) => {
      const x = fretX(fret),
        y = stringY(stringIndex),
        selected = grip?.frets[stringIndex] === fret;
      return `<g class="d5-neck-marker" data-degree="${degree}"${selected ? ' data-voiced' : ''}>
      ${selected ? `<circle class="d5-neck-ring" cx="${x}" cy="${y}" r="10.5"/>` : ''}
      <circle cx="${x}" cy="${y}" r="7.8"/><text x="${x}" y="${y + 3.5}" text-anchor="middle">${escape(name)}</text>
    </g>`;
    })
    .join('');
  return `<section class="d5-chord-surface d5-neck-surface" aria-labelledby="d5-neck-title">
      <div class="d5-chord-toolbar"><h2 id="d5-neck-title">Gitaarhals</h2>
      <div class="d5-chord-legend"><span data-tone-degree="1">Grondtoon</span><span data-tone-degree="3">Terts</span><span data-tone-degree="5">Kwint</span></div></div>
      <svg class="d5-neck" viewBox="0 0 ${end + 7} 128" role="img" aria-label="Gitaarhals met de tonen van ${escape(symbol)}, fret ${capo + first} tot ${capo + last}">${board}${wires}${strings}${markers}<text x="${fretX(0)}" y="123" text-anchor="middle">${capo}</text></svg>
    </section>`;
}

function gripCaption(candidate) {
  const frets = candidate.frets.filter((value) => Number.isInteger(value) && value > 0);
  return frets.length ? `Fret ${Math.min(...frets)}` : 'Open';
}

function gripFrets(candidate) {
  return `<span class="d5-chord-grip-frets" title="Frets van snaar 6 naar snaar 1">${candidate.frets.map((fret) => fret ?? '×').join(' ')}</span>`;
}

function grips(symbol, options, chosen, tuning, capo) {
  if (!options.candidates.length) return message(options.reason || 'Voor deze keuze is geen gitaarhouding berekend.');
  const cards = options.candidates
    .map((candidate, index) => {
      const saved = sameFrets(options.pinned, candidate.frets);
      const label = `${symbol} · ${gripCaption(candidate)}${saved ? ' · op het blad' : ''}`;
      return `<div class="d5-chord-grip-option"><button type="button" class="d5-chord-grip ui-choice" aria-pressed="${candidate.id === chosen?.id}" data-action="d5-chord:grip:${index}" title="${escape(label)}">
      ${gripDiagram(symbol, candidate, tuning, capo)}${saved ? `<span class="d5-grip-saved" aria-label="Op het blad">${uiIcon('check')}</span>` : ''}
    </button>${gripFrets(candidate)}</div>`;
    })
    .join('');
  return `<section class="d5-voicings" aria-labelledby="d5-grips-title"><h2 id="d5-grips-title">Grepen voor ${escape(symbol)}</h2>
    <div class="d5-chord-grip-grid">${cards}</div></section>`;
}

function suggestionCard(option, index, target) {
  const action = `${target.verb} maat ${target.measure}`;
  return `<li class="d5-chord-next" data-harmony-role="${option.role}">
    <div><strong>${escape(option.symbol)}</strong><small>${escape(roleText(option))}</small></div>
    ${iconButton('d5-chord:hear-next:' + index, 'Hoor ' + option.symbol, 'play')}
    ${iconButton('d5-chord:place:' + index, option.symbol + ' · ' + action, 'plus')}
  </li>`;
}

function gripButtons(snapshot, matching) {
  const { model, options, symbol } = snapshot;
  const sameSymbol = model.chords.filter(({ chord }) => chord.symbol === model.active?.chord.symbol).length;
  const hasGripControls = model.guitarCapable && model.active && parseHarmonyChord(symbol).status === 'known';
  if (!hasGripControls) return '';
  return `<div class="d5-chord-place">${
    sameSymbol > 1
      ? chordButton('d5-chord:scope', matching ? 'Alle gelijke akkoorden' : 'Deze inzet', 'selection-all', {
          attributes: `aria-pressed="${matching}"`,
        })
      : ''
  }
        ${options.replaceNotes ? message('Deze greep vervangt de bestaande noten binnen het akkoord.') : ''}</div>`;
}

function taskBar(task) {
  return stepBarMarkup({
    label: 'Stappen voor akkoorden',
    classes: 'd5-chord-taskbar',
    metadataPrefix: 'chord-step',
    steps: task.steps.map((step) => ({
      ...step,
      action: step.state === 'done' ? `d5-chord:review-step:${step.id}` : undefined,
    })),
  });
}

function chordTaskControls(preferences) {
  return `<div class="d5-chord-settings">
    ${chordButton('d5-chord:calm', 'Rustig', 'calm', { attributes: `aria-pressed="${preferences.calm}"` })}
    ${chordButton('d5-chord:more', 'Meer gereedschap', 'more', { attributes: `aria-expanded="${preferences.more}" aria-controls="d5-chord-more"` })}
  </div>`;
}

function taskPrimary({ primary }) {
  return chordButton(primary.action, primary.label, primary.icon, {
    text: true,
    primary: true,
    attributes: `data-chord-primary-step="${primary.step}"${primary.disabled ? ' disabled' : ''}`,
  });
}

function cardTools(canDetach) {
  return `<section class="d5-chord-card-tools" aria-label="Kaarten">
    ${iconButton('progression:cards', 'Akkoordkaarten', 'chords')}
    ${canDetach ? iconButton('d5-card-window', 'Grepen naast het blad openen', 'window-restore') : ''}
  </section>`;
}

function advancedPanel(snapshot, ui, canDetach, advancedTools) {
  if (!ui.task.more) return '<div id="d5-chord-more" hidden></div>';
  return `<section id="d5-chord-more" class="d5-chord-more" aria-label="Meer gereedschap">
    ${snapshot.model.guitarCapable && ui.task.calm ? cardTools(canDetach) : ''}
    ${snapshot.model.active ? qualityRow(snapshot.model.active, ui.draft.quality) : ''}
    ${advancedTools?.() ?? ''}
  </section>`;
}

function inspector(snapshot, ui, canDetach, advancedTools) {
  const { model, task } = snapshot;
  const { calm } = ui.task;
  const heading = model.active?.chord.symbol ?? 'Akkoord toevoegen';
  return `<div class="d5-chord-panel">
    <section class="d5-chord-task">
      <div class="d5-chord-toolbar"><h2>${escape(heading)}</h2>${chordTaskControls(ui.task)}</div>
      ${taskBar(task)}
      ${taskPrimary(task)}
      ${task.showGrips ? gripButtons(snapshot, Boolean(ui.draft.matching)) : ''}
    </section>
    ${task.showSuggestions ? nextChoices(snapshot) : ''}
    ${model.guitarCapable && !calm ? cardTools(canDetach) : ''}
    ${model.active && !calm ? researchPanel(model) : ''}
    ${advancedPanel(snapshot, ui, canDetach, advancedTools)}
  </div>`;
}

function nextChoices(snapshot) {
  const { model, target, suggestions } = snapshot;
  if (!target || !suggestions.length) return '';
  return `<section class="d5-chord-task-body"><h2>${model.active ? 'Wat kan erna?' : 'Begin je schema'}</h2>
    ${message(`${target.verb} maat ${target.measure}${target.chord ? ' · ' + target.chord.symbol : ''}`)}
    <ul class="d5-chord-next-list">${suggestions.map((option, index) => suggestionCard(option, index, target)).join('')}</ul></section>`;
}

function researchPanel(model) {
  const analysis = chordAnalysis(model.active.chord.symbol, model.tonality);
  const key = tonalityLabel(model.tonality, getIconGenre());
  return `<details class="d5-chord-research"><summary>Onderzoek</summary>
    ${analysis.roleName ? `<strong class="d5-chord-degree" data-harmony-role="${analysis.role}">${escape(analysis.label)} · ${escape(analysis.roleName)}</strong>` : ''}
    ${analysis.detail ? message(analysis.detail + '.') : ''}${key ? message(key) : ''}
    ${analysis.degree ? iconButton('d5-chord:hear-current', 'Hoor in het schema', 'play') : ''}</details>`;
}

function auditionOptions(snapshot, title) {
  return {
    title,
    tempo: snapshot.data.edited.score.tempo,
    tuning: snapshot.model.guitarCapable ? snapshot.model.tuning : undefined,
    capo: snapshot.model.part.capo ?? snapshot.data.settings.capo ?? 0,
  };
}

function readSnapshot(read, ui) {
  const data = read();
  const model = chordWorkspaceModel(data);
  if (!model) return null;
  const key = model.active ? `${data.partId}:${model.active.chord.beat}:${model.active.chord.symbol}` : data.partId;
  if (ui.draft.key !== key || ui.draft.edited !== data.edited) {
    ui.draft = { key, edited: data.edited };
    ui.offset = Math.max(0, Math.floor(model.current / windowSize) * windowSize);
  }
  const symbol = model.active ? previewSymbol(model.active, ui.draft.quality) : '';
  const stamp = [data.edited, data.settings, model.active?.chord.beat, symbol, ui.draft.matching];
  if (!ui.cached || stamp.some((value, i) => value !== ui.cached.stamp[i])) {
    ui.cached = { stamp, options: voicingCandidates(data, model, symbol, Boolean(ui.draft.matching)) };
  }
  const options = ui.cached.options;
  const selected =
    options.candidates.find((candidate) => candidate.id === ui.draft.grip) ??
    options.candidates.find((candidate) => sameFrets(options.pinned, candidate.frets)) ??
    options.candidates[0];
  const target = continuationTarget(model, data.measure);
  const suggestions = continuationOptions(model.active, model.tonality);
  const current = { data, model, symbol, options, selected, target, suggestions };
  return { ...current, task: currentChordTask(current, ui) };
}

async function hear(audition, snapshot, symbols) {
  const notes = chordNotes(symbols);
  if (notes.length) await audition(notes, auditionOptions(snapshot, symbols.join(' – ')));
}

function saveModel(services, snapshot, target, symbol, label) {
  const basis = services.buildBasis();
  const model = writeContinuation(basis, snapshot.data.partId, target, symbol);
  const result = services.buildMaterial(basis, model);
  const guitarWithoutNotes =
    snapshot.model.guitarCapable && !result.score.parts.find((part) => part.id === snapshot.data.partId)?.notes.length;
  const settings =
    label === 'Akkoord plaatsen' && result.settings.mode === 'original' && guitarWithoutNotes
      ? { ...result.settings, mode: 'accompaniment' }
      : result.settings;
  services.commit({ ...result, settings, label });
}

function chordWrites(ui, services, focus) {
  const { commit, setOptions } = services;
  return [
    [
      'apply-grip',
      (snapshot) => {
        const { data, model, symbol, selected } = snapshot;
        if (!selected || snapshot.task.current !== 'apply' || snapshot.task.primary.disabled) return;
        const result = gripEdit(
          data,
          model,
          symbol,
          selected,
          ui.draft.matching,
          Boolean(snapshot.options.replaceNotes),
        );
        if (result.patch) {
          if (setOptions(result.patch) === false) {
            ui.draft.revising = false;
            services.render();
          }
        } else if (result.changed) commit(result);
        focus('[data-chord-step="apply"]');
      },
    ],
    [
      'place',
      (snapshot, argument) => {
        const option = snapshot.suggestions[Number(argument)];
        if (snapshot.target && option)
          saveModel(services, snapshot, snapshot.target, option.symbol, 'Akkoord plaatsen');
      },
    ],
    [
      'measure-add',
      (snapshot) => {
        const { model, data } = snapshot;
        const index = (model.active?.index ?? data.measure) + 1;
        saveModel(services, snapshot, { append: true, index }, 'N.C.', 'Maat invoegen');
      },
    ],
  ];
}

function chordCommands(ui, services) {
  const {
    selectBeat,
    render,
    audition,
    focus = (selector) => globalThis.document?.querySelector(selector)?.focus(),
  } = services;
  return new Map([
    ...chordTaskCommands(ui, { render, focus, audition, auditionOptions }),
    [
      'select',
      ({ model }, argument, event) => {
        const row = model.chords[Number(argument)];
        if (row) {
          ui.draft.choosing = false;
          selectBeat(row.chord.beat, Boolean(event?.shiftKey));
        }
      },
    ],
    [
      'page',
      ({ model }, argument) => {
        ui.offset = Math.max(
          0,
          Math.min(ui.offset + (argument === 'next' ? windowSize : -windowSize), model.chords.length - 1),
        );
        render();
      },
    ],
    [
      'quality',
      (_snapshot, argument) => {
        const quality = argument === 'maj' ? '' : argument;
        if (!qualityChoices.includes(quality)) return;
        ui.draft.quality = quality;
        ui.draft.grip = undefined;
        ui.draft.proposal = undefined;
        ui.draft.comparedGrip = undefined;
        ui.draft.revising = true;
        render();
      },
    ],
    [
      'scope',
      () => {
        ui.draft.matching = !ui.draft.matching;
        ui.draft.revising = true;
        render();
      },
    ],
    [
      'grip',
      (snapshot, argument) =>
        chooseChordGrip(ui, snapshot, Number(argument), { audition, auditionOptions, render, focus }),
    ],
    [
      'hear-current',
      async (snapshot) => {
        const { model } = snapshot;
        const symbols = model.chords
          .slice(Math.max(0, model.current - 1), model.current + 2)
          .map(({ chord }) => chord.symbol);
        await hear(audition, snapshot, symbols);
      },
    ],
    [
      'hear-next',
      (snapshot, argument) =>
        hearChordContinuation(
          ui,
          snapshot,
          argument,
          (current, symbols) => hear(audition, current, symbols),
          render,
          focus,
        ),
    ],
    ...chordWrites(ui, services, focus),
  ]);
}

function stageView(current, ui) {
  if (!current) return '<div class="d5-chord-panel"><p>Open een partij om met akkoorden te werken.</p></div>';
  const { model, symbol, options, selected } = current;
  const header = schema(model, ui.offset);
  const measure = model.active?.index ?? current.data.measure;
  if (!current.task.showGrips || !model.guitarCapable || !model.active || parseHarmonyChord(symbol).status !== 'known')
    return `<div class="d5-chord-stage" data-score-measure="${measure}">${header}</div>`;
  const capo = model.part.capo ?? current.data.settings.capo ?? 0;
  const maxFret = Math.min(24, (current.data.settings.maxFret ?? 24) + capo);
  return `<div class="d5-chord-stage" data-score-measure="${measure}">${header}
    <div class="d5-chord-instruments">
      ${guitarNeck(symbol, model.tuning, capo, maxFret, selected)}
      ${grips(symbol, options, selected, model.tuning, capo)}
    </div></div>`;
}

function referenceView(current) {
  if (!current?.model.active) return '<div class="d5-chord-stage"><p>Kies een akkoord in het schema.</p></div>';
  const { model, symbol, options, selected, data } = current;
  const { tuning, guitarCapable, part, active } = model;
  if (!guitarCapable) return '<div class="d5-chord-stage"><p>Kies een gitaarpartij voor de greepkaarten.</p></div>';
  const capo = part.capo ?? data.settings.capo ?? 0;
  const maxFret = Math.min(24, (data.settings.maxFret ?? 24) + capo);
  const diagrams = options.candidates
    .map(
      (candidate) =>
        `<div class="d5-chord-grip d5-chord-reference-grip"${candidate.id === selected?.id ? ' data-voiced' : ''}>
       ${gripDiagram(symbol, candidate, tuning, capo)}${gripFrets(candidate)}<span>${gripCaption(candidate)}</span></div>`,
    )
    .join('');
  return `<div class="d5-chord-stage"><section class="d5-chord-surface">
    <strong>${escape(symbol)} · maat ${escape(active.measure)}</strong></section>
    ${guitarNeck(symbol, tuning, capo, maxFret, selected)}
    ${diagrams ? `<div class="d5-chord-grip-grid">${diagrams}</div>` : ''}</div>`;
}

export function createChordWorkspace({ read, advancedTools, storage, ...services }) {
  const ui = { draft: {}, offset: 0, task: createChordTaskState(storage) };
  const snapshot = () => readSnapshot(read, ui);
  const commands = chordCommands(ui, services);

  return {
    stage: () => stageView(snapshot(), ui),
    task: () => snapshot()?.task,
    reference: () => referenceView(snapshot()),
    panel({ canDetach = false } = {}) {
      const current = snapshot();
      return current ? inspector(current, ui, canDetach, advancedTools) : '';
    },
    async handle(name, _control, event) {
      const current = snapshot();
      if (!current || current.data.busy) return;
      const [, action, argument] = name.split(':');
      await commands.get(action)?.(current, argument, event);
    },
  };
}
