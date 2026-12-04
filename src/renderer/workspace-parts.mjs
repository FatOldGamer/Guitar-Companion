import {
  createInstrumentPart,
  instrumentDefinition,
  instrumentPlaybackPreset,
  instrumentTypeForPart,
} from '../instruments.mjs';
import { recordingBank } from '../recording-library.mjs';
import { blankWorkspaceScore, clefDiagram, partDisplayNames, partSymbol } from '../workspace-shell.mjs';
import {
  addWorkspacePart,
  deriveGuitarWorkspacePart,
  duplicateWorkspacePart,
  removeWorkspacePart,
  reorderWorkspacePart,
  standalonePartProject,
} from '../parts-workspace.mjs';
import {
  bindInstrumentPicker,
  bindNewScoreLimits,
  instrumentPickerFields,
  newScoreAudition,
  newScoreFields,
  newScoreSettings,
  newScoreTuning,
  pickerInstrument,
} from '../new-score-ui.mjs';
import { projectBytes } from '../project.mjs';
import { uiIcon } from '../ui-icons.mjs';

function bindPartForm(form, { clefs, suggestedName, existing, existingType, newScore }) {
  const { partProgram, partClef, partName, newScoreTuning: tuningField } = form.elements;
  let chosenClef = partClef.value;
  const updateSuggestion = () => {
    const type = pickerInstrument(partProgram.value),
      percussion = Boolean(type.percussion);
    const sample = recordingBank(
      instrumentPlaybackPreset({ instrumentType: type.id, program: type.program, percussion }),
    );
    const suggested = type.clef;
    partClef.options[0].textContent = `Volgens instrument · ${clefs.get(suggested)}`;
    for (const option of partClef.options)
      option.disabled = percussion && option.value !== '' && option.value !== 'percussion';
    partClef.value = percussion && chosenClef !== 'percussion' ? '' : chosenClef;
    partName.placeholder = suggestedName(type);
    const clef = partClef.value || suggested,
      preview = form.querySelector('[data-clef-visual]');
    preview.innerHTML = clefDiagram(clef);
    preview.setAttribute('aria-label', clefs.get(clef));
    form.querySelector('[data-part-visual]').innerHTML = partSymbol({
      instrumentType: type.id,
      program: type.program,
      percussion,
    });
    form.querySelector('#gc-instrument-recording').textContent = sample
      ? `Opname · ${sample.name}`
      : 'Geen eigen opname';
    const listen = form.querySelector('[data-new-score-listen]');
    if (listen) listen.disabled = !sample;
    if (tuningField) {
      tuningField.disabled = type.instrument !== 'guitar' || Boolean(type.tuning);
      tuningField.closest('[data-gc-tuning]').hidden = tuningField.disabled;
    }
  };
  partClef.addEventListener('change', () => {
    chosenClef = partClef.value;
    updateSuggestion();
  });
  bindInstrumentPicker(form, updateSuggestion);
  return (fields) => {
    const type = pickerInstrument(fields.get('partProgram'));
    const sameType = existingType?.id === type.id;
    const name = String(fields.get('partName') || '').trim() || suggestedName(type);
    const writtenOctaveShift = sameType ? instrumentDefinition(existing).writtenOctaveShift : type.writtenOctaveShift;
    const notationTransposition = sameType
      ? (existing.notationTransposition ?? type.notationTransposition)
      : type.notationTransposition;
    return {
      name,
      instrumentType: type.id,
      program: type.program,
      percussion: Boolean(type.percussion),
      instrument: type.instrument,
      clef: fields.get('partClef') || undefined,
      tuning: sameType
        ? existing.tuning
        : type.instrument === 'guitar' && newScore && !type.tuning
          ? newScoreTuning(fields.get('newScoreTuning'))
          : type.tuning,
      ...(notationTransposition === undefined ? {} : { notationTransposition }),
      ...(writtenOctaveShift === undefined ? {} : { writtenOctaveShift }),
    };
  };
}

async function chooseInstrumentPart(
  { title, confirm, parts, existing = null, newScore = false },
  { bindDialogAudition, dialog, field, select },
) {
  const definition = existing ? instrumentDefinition(existing) : null;
  const existingType = existing ? instrumentTypeForPart(existing) : null;
  const program = existingType?.id ?? 24;
  const clefs = new Map([
    ['treble', 'G-sleutel'],
    ['bass', 'F-sleutel'],
    ['alto', 'C-sleutel · alt'],
    ['tenor', 'C-sleutel · tenor'],
    ['percussion', 'Slagwerksleutel'],
  ]);
  const suggestedName = (type) => suggestedPartName(parts, type);
  const waiting = dialog({
    title,
    body: `<fieldset class="gc-part-fields"><legend>Partij</legend>${instrumentPickerFields(program)}<div class="gc-instrument-filters"><div class="part-identity">${select('Sleutel', 'partClef', definition?.clef || '', [['', 'Volgens instrument'], ...clefs])}<div data-clef-visual role="img"></div></div>${field('Naam van de partij', 'partName', existing?.name || '', 'text', 'maxlength="100"')}</div></fieldset>${newScore ? newScoreFields() : ''}`,
    buttons: [
      ['cancel', 'Annuleren'],
      ['apply', confirm, true],
    ],
  });
  const form = document.querySelector('dialog.modal:last-of-type form');
  const readPart = bindPartForm(form, { clefs, suggestedName, existing, existingType, newScore });
  const listen = form.querySelector('[data-new-score-listen]'),
    status = form.querySelector('[data-new-score-listen-status]');
  if (newScore) bindNewScoreLimits(form);
  const stop = listen
    ? bindDialogAudition(listen, status, () => {
        const fields = new FormData(form),
          firstInstrument = readPart(fields);
        const score = newScoreAudition(blankWorkspaceScore({ ...newScoreSettings(fields), firstInstrument }));
        return {
          score,
          options: {
            click: !firstInstrument.percussion,
            backing: true,
            instrumentProgram: instrumentPlaybackPreset(firstInstrument),
          },
        };
      })
    : null;
  const result = await waiting;
  stop?.();
  if (!result) return;
  return { ...readPart(result.fields), ...(newScore ? { music: newScoreSettings(result.fields) } : {}) };
}

function suggestedPartName(parts, type) {
  const base = type.id === 'drum-kit' ? 'Drums' : type.id === 'gm:24' ? 'Gitaar' : type.name;
  const matching = parts.filter((part) => instrumentTypeForPart(part)?.id === type.id);
  return `${base} ${matching.length + 1}`;
}

async function configurePart(partId, services) {
  const { getPartContext, adoptPartsWorkspace, workspaceDocument, sourceReviewOpen } = services;
  const { score } = getPartContext();
  const existing = partId ? score.parts.find((p) => p.id === partId) : null;
  const config = await chooseInstrumentPart(
    {
      title: existing ? 'Instrumentpartij aanpassen' : 'Instrumentpartij toevoegen',
      confirm: existing ? 'Wijzigen' : 'Partij toevoegen',
      parts: score.parts,
      existing,
    },
    services,
  );
  if (!config) return;
  const { instrument: kind, program: p } = config;
  if (!existing) {
    const preserveReview = sourceReviewOpen();
    const next = addWorkspacePart(workspaceDocument(), { ...config, activate: !preserveReview });
    adoptPartsWorkspace(next, { label: 'Instrumentpartij toevoegen', preserveReview });
    return;
  }
  const changedType = instrumentTypeForPart(existing)?.id !== config.instrumentType;
  const inherited = { ...existing };
  if (changedType) {
    delete inherited.defaultDrumPitch;
    delete inherited.notationTransposition;
    delete inherited.writtenOctaveShift;
  }
  const next = workspaceDocument(),
    index = next.score.parts.findIndex((part) => part.id === partId),
    replacement = createInstrumentPart({ ...inherited, ...config, measures: existing.measures || next.score.measures });
  if (kind !== 'other') delete replacement.notationTransposition;
  next.score = structuredClone(next.score);
  next.score.parts[index] = replacement;
  const old = next.partStates[partId],
    sound = instrumentPlaybackPreset(replacement);
  const notationSettings = { ...old.settings };
  if (changedType) delete notationSettings.entryDrumPitch;
  next.partStates = {
    ...next.partStates,
    [partId]: {
      ...old,
      settings: {
        ...notationSettings,
        clef: instrumentDefinition(replacement).clef,
        writtenOctaveShift: instrumentDefinition(replacement).writtenOctaveShift,
        ...(!instrumentDefinition(replacement).tabCapable ? { notation: 'staff', mode: 'original' } : {}),
      },
      practice: {
        ...old.practice,
        instrumentProgram: p,
        instrumentPreset: typeof sound === 'string' ? sound : `0:0:${sound}:0`,
      },
    },
  };
  if (next.partId === partId) {
    next.settings = next.partStates[partId].settings;
    next.practice = next.partStates[partId].practice;
  }
  adoptPartsWorkspace(next, { label: 'Instrumentpartij aanpassen' });
}

async function manageParts(services) {
  const { dialog, escape, getPartContext } = services;
  const { score, partId } = getPartContext();
  const names = partDisplayNames(score.parts);
  const rows = score.parts
    .map((part, i) => {
      const id = escape(encodeURIComponent(part.id)),
        name = escape(names[i]);
      const button = (operation, label, icon, disabled = false) =>
        `<button type="submit" class="button" value="${operation}:${id}" aria-label="${label} · ${name}" ${disabled ? 'disabled' : ''}>${uiIcon(icon)}${label}</button>`;
      const instrument = instrumentDefinition(part);
      return `<div class="part-manager-row c-part-manager-row"><button type="submit" class="button" value="switch:${id}" ${part.id === partId ? 'data-current' : ''}>${partSymbol(part)}${name}</button><div class="part-manager-actions">
      ${button('edit', 'Aanpassen', 'edit')}${button('duplicate', 'Dupliceren', 'copy')}
      ${instrument.guitarCapable || instrument.percussion ? '' : button('guitar', 'Gitaarversie', 'harmony-grip')}
      ${button('up', 'Omhoog', 'pitch-up', i === 0)}${button('down', 'Omlaag', 'pitch-down', i === score.parts.length - 1)}
      ${button('remove', 'Verwijderen', 'close', score.parts.length < 2)}</div></div>`;
    })
    .join('');
  const result = await dialog({
    title: 'Partijen en muziekbladen',
    body: `<div class="part-manager-list">${rows}</div><p class="hint">Elke partij bewaart haar eigen muziek, sleutel, opmaak en bron.</p>`,
    buttons: [
      ['cancel', 'Gereed'],
      ['import', 'PDF of partij toevoegen'],
      ['add', 'Instrument toevoegen', true],
    ],
  });
  if (result) return handlePartManagerChoice(result.result, services);
}

async function handlePartManagerChoice(result, services) {
  const { adoptPartsWorkspace, dialog, escape, getPartContext, notify, removeSoloPart, runAction, workspaceDocument } =
    services;
  if (result === 'add') return configurePart(undefined, services);
  if (result === 'import') return runAction('part-import');
  const [operation, ...tail] = result.split(':'),
    id = decodeURIComponent(tail.join(':'));
  if (operation === 'switch') return runAction('part-switch:' + encodeURIComponent(id));
  if (operation === 'edit') await configurePart(id, services);
  if (operation === 'duplicate')
    adoptPartsWorkspace(duplicateWorkspacePart(workspaceDocument(), id), { label: 'Partij dupliceren' });
  if (operation === 'guitar')
    adoptPartsWorkspace(deriveGuitarWorkspacePart(workspaceDocument(), id), { label: 'Gitaarversie toevoegen' });
  if (operation === 'up' || operation === 'down') {
    adoptPartsWorkspace(reorderWorkspacePart(workspaceDocument(), id, operation === 'up' ? -1 : 1), {
      label: 'Partij verplaatsen',
    });
    return manageParts(services);
  }
  if (operation === 'remove') {
    const { score: currentScore } = getPartContext();
    const part = currentScore.parts.find((row) => row.id === id);
    if (!part || currentScore.parts.length < 2) return;
    const approve = await dialog({
      title: 'Partij verwijderen?',
      body: `<p>${escape(part.name)} wordt uit dit muziekstuk verwijderd. Je kunt deze bewerking ongedaan maken.</p>`,
      buttons: [
        ['cancel', 'Behouden', true],
        ['remove', 'Verwijderen'],
      ],
    });
    if (approve?.result !== 'remove') return manageParts(services);
    removeSoloPart(id);
    adoptPartsWorkspace(removeWorkspacePart(workspaceDocument(), id), { label: 'Partij verwijderen' });
    notify(`${part.name} verwijderd`, false, { actions: [['undo', 'Ongedaan maken']] });
  }
}

async function saveCurrentPart({ api, notify, rememberExport, workspaceDocument }) {
  const project = standalonePartProject(workspaceDocument()),
    part = project.score.parts[0],
    bytes = projectBytes(
      project.score,
      project.partId,
      project.settings,
      project.practice,
      project.partStates,
      project.documents,
    );
  if (api) {
    const saved = await api.save({ kind: 'project', title: part.name, bytes });
    if (!saved.canceled) {
      rememberExport(saved);
      notify('Zelfstandige partij bewaard · ' + saved.name);
    }
    return;
  }
  const url = URL.createObjectURL(new Blob([bytes])),
    a = document.createElement('a');
  a.href = url;
  a.download = part.name + '.guitarist';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

function partButtons(known, escape, activeId) {
  const names = partDisplayNames(known.map(({ item }) => item));
  return known
    .map(
      (
        { item, index },
        i,
      ) => `<button type="button" class="part-card" data-action="part:${index}" ${item.available === false ? 'disabled' : ''}>
    ${partSymbol(item)}<span><strong>${escape(names[i])}</strong>${item.sourceName ? `<small>${escape(item.sourceName)}</small>` : ''}</span>
    ${item.id === activeId ? uiIcon('check') : uiIcon('next')}</button>`,
    )
    .join('');
}

function pickerEntries({ pending, score, edition, partId, hasSelectedPart }, playablePart) {
  const current = pending?.choices ? null : pending?.score || score;
  const choices =
    pending?.choices ||
    (current?.parts || []).map((item) => ({ ...item, kind: 'part', available: playablePart(item) }));
  const known = choices.map((item, index) => ({ item, index })).filter(({ item }) => item.kind === 'part');
  const unread = choices.map((item, index) => ({ item, index })).filter(({ item }) => item.kind !== 'part');
  const title = pending?.title || current?.title || edition?.title || 'Je muziek';
  return { title, known, unread, activeId: hasSelectedPart && !pending?.scan ? partId : null };
}

function sourceButtons(unread, action, escape) {
  return unread
    .map(
      ({ item, index }) => `<article class="entry-card part-source-card">
    ${action('part:' + index, item.filename || item.name || (item.needsRecognition ? 'Bekijk PDF' : 'Bekijk partijen'), '', 'score-preview')}
    <small>${item.requiresConsent ? 'Andere uitgave · vraagt eerst jouw instemming' : item.needsRecognition ? 'PDF · partijen herkennen' : 'Muziekbestand · partijen openen'}</small>
    ${item.sourceName ? `<small>${escape(item.sourceName)}</small>` : ''}</article>`,
    )
    .join('');
}

function partsView({ action, escape, getPartContext, playablePart }) {
  const context = getPartContext();
  const { pending, hasSelectedPart } = context;
  const { title, known, unread, activeId } = pickerEntries(context, playablePart);
  const parts = partButtons(known, escape, activeId);
  const files = sourceButtons(unread, action, escape);
  return `<section class="part-picker"><div class="entry-header"><div><h1>${escape(title)}</h1></div>${hasSelectedPart ? action('cancel-part', 'Terug naar huidige muziek', '', 'back') : action('back-source', 'Terug', '', 'back')}</div>
    ${pending?.scan ? '<h2>Kies een herkende partij</h2>' : ''}
    ${known.length ? `<h2 class="sr-only">Beschikbare partijen</h2><div class="part-list">${parts}</div>` : ''}
    ${unread.length ? `<section class="unread-sources"><h2>Bronbestanden</h2>${files}</section>` : ''}
    ${!known.length && !unread.length ? '<p>Er zijn nog geen speelbare partijen gelezen. Open een andere bron of je eigen bestand.</p>' : ''}
    ${pending?.issues?.length ? `<details><summary>Welke bronnen konden niet volledig worden gelezen?</summary><ul>${pending.issues.map((issue) => `<li>${escape(issue.message || issue)}</li>`).join('')}</ul></details>` : ''}</section>`;
}

export function createWorkspacePartsPanel(services) {
  return {
    chooseInstrumentPart: (options) => chooseInstrumentPart(options, services),
    configurePart: (partId) => configurePart(partId, services),
    manageParts: () => manageParts(services),
    saveCurrentPart: () => saveCurrentPart(services),
    partsView: () => partsView(services),
  };
}
