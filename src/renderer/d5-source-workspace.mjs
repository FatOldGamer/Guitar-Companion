import { uiIcon } from '../ui-icons.mjs';
import { stepBarMarkup } from '../ui/step-bar.mjs';
import {
  originalDocumentIdentity,
  sourcePartReviewCounts,
  sourceReviewKey,
  sourceWorkspaceSnapshot,
} from './d5-source-model.mjs';
import { createOriginalPreview } from './d5-source-preview.mjs';
import { changeSourceReview, sourceReviewStatuses } from '../source-review-marks.mjs';
import { mountRecordingLicensePanel, recordingLicensePanel } from './recording-license-panel.mjs';

const escape = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character],
  );

function action(name, label, icon, variant = '') {
  const title = escape(label);
  return `<button type="button" class="button d5-source-action ${variant}" data-action="${name}" title="${title}">
    ${uiIcon(icon)}<span>${title}</span></button>`;
}

function sourceActions() {
  return `<div class="d5-source-actions">
    ${action('open-project', 'Bestand openen', 'open')}
    ${action('library-search', 'Muziek zoeken', 'search')}
    ${action('part-import', 'Partij toevoegen', 'plus')}
  </div>`;
}

function stages(model) {
  const stages = [
    { id: 'choose', label: 'Bron kiezen', icon: 'search', action: 'library-search' },
    { id: 'import', label: 'Inlezen', icon: 'open', action: model.kind === 'pdf' ? 'source-compare' : 'part-import' },
    {
      id: 'review',
      label: 'Controleren',
      icon: 'score-preview',
      action: model.recognized ? `d5-source:measure:${model.selected}` : undefined,
    },
    { id: 'use', label: 'Gebruiken', icon: 'check' },
  ];
  return stepBarMarkup({
    label: 'Bronverwerking',
    classes: 'd5-source-steps',
    steps: stages.map((step, index) => ({
      ...step,
      state: index + 1 === model.stage ? 'current' : index + 1 < model.stage ? 'done' : 'next',
      action: index + 1 < model.stage ? step.action : undefined,
    })),
  });
}

function progress(model) {
  if (!model.recognized) return '';
  if (model.verified && !model.issues.length) {
    return `<span class="d5-source-verified">${uiIcon('check')} Bron eerder gecontroleerd</span>`;
  }
  const max = model.grid.length;
  const value = model.confirmed.length;
  return `<div class="d5-source-progress">
    <span>${value} van ${max} maten bekeken</span>
    <progress max="${max}" value="${value}" aria-label="Bekeken maten"></progress>
  </div>`;
}

function issueNotice(model) {
  const issue = model.selectedIssue;
  if (!issue) return '';
  const { measure, reasons } = issue;
  return `<section class="d5-source-callout" aria-label="Aandachtspunt bij geselecteerde maat">
    ${uiIcon(issue.later ? 'history' : 'info')}<div><strong>${escape(model.location(measure))}</strong>
    <p>${reasons.map(escape).join(' ')}</p></div>
    ${action(`d5-source:listen:${measure}`, 'Beluister maat', 'play')}
  </section>`;
}

function originalPanel(model) {
  if (!model.kind) return '';
  const pager = (direction, label, icon) =>
    `<button type="button" class="button icon-button" data-d5-source-${direction} aria-label="${label}" title="${label}" hidden>${uiIcon(icon)}</button>`;
  const navigation =
    model.kind === 'pdf'
      ? `<nav class="d5-source-pager" aria-label="Bronpagina kiezen">
        ${pager('prev', 'Vorige bronpagina', 'back')}
        ${pager('next', 'Volgende bronpagina', 'next')}
      </nav>`
      : '';
  return `<section class="d5-source-original" data-d5-source-original aria-labelledby="d5-original-title">
    <header>
      <div><h2 id="d5-original-title">Origineel</h2><p data-file-name title="${escape(model.filename)}">${escape(model.filename)}</p></div>
      <span data-d5-source-page role="status"></span>${navigation}
    </header>
    ${
      model.kind === 'pdf'
        ? `<div class="d5-source-match">
      <p data-d5-source-match role="status" hidden></p>
      <button type="button" class="button" data-d5-source-point aria-pressed="false" hidden>Wijs maat aan</button>
    </div>`
        : ''
    }
    <div class="d5-source-original-media">
      <p data-d5-source-message role="status"></p>
      <canvas aria-label="Originele bronpagina" hidden></canvas>
      <span data-d5-source-marker hidden aria-hidden="true"></span>
      <img alt="Originele partituurscan" hidden>
    </div>
  </section>`;
}

function issueRows(model) {
  return model.issues
    .map(
      ({ measure, reasons, later }) => `<li>
      <button type="button" class="d5-source-issue" data-action="d5-source:measure:${measure}"${model.selected === measure ? ' aria-current="true"' : ''}>
        ${uiIcon(later ? 'history' : 'info')}<span><strong>${escape(model.location(measure))}</strong>
        <small>${later ? '<b>Voor later</b> ' : ''}${reasons.map(escape).join(' ')}</small></span>${uiIcon('next')}
      </button></li>`,
    )
    .join('');
}

function reviewActions(model) {
  if (!model.recognized || (model.verified && !model.issues.length)) return '';
  const index = model.selected;
  const label = escape(model.location(index));
  const checked = model.selectedStatus === 'confirmed';
  const later = model.selectedStatus === 'later';
  const previous = index > 0 ? action(`d5-source:measure:${index - 1}`, 'Vorige maat', 'back') : '';
  const next = index + 1 < model.grid.length ? action(`d5-source:measure:${index + 1}`, 'Volgende maat', 'next') : '';
  const confirm = checked
    ? action(`d5-source:uncheck:${index}`, 'Opnieuw bekijken', 'undo')
    : action(`d5-source:checked:${index}`, 'Klopt zo', 'check', 'primary btn btn-primary');
  const adjustment = action(`d5-source:edit:${index}`, 'Aanpassen', 'edit');
  const mark = later
    ? action(`d5-source:uncheck:${index}`, 'Markering weghalen', 'undo')
    : action(`d5-source:later:${index}`, 'Markeer voor later', 'history');
  const listen = model.selectedIssue ? '' : action(`d5-source:listen:${index}`, 'Beluister maat', 'play');
  return `<div class="d5-source-review-controls"><h3>${label}</h3>
    <div class="d5-source-actions">${model.canMark ? confirm : ''}${adjustment}${model.canMark && !checked ? mark : ''}</div>
    <div class="d5-source-actions">${listen}${previous}${next}</div></div>`;
}

function reviewDetails(model, source) {
  const warnings = [...new Set([...(source.reviewInformation ?? []), ...(source.warnings ?? [])])];
  if (source.recognition?.reviewScope) warnings.unshift(source.recognition.reviewScope);
  if (!warnings.length && !model.confirmed.length) return '';
  const notes = warnings.length
    ? `<details class="d5-source-details"><summary>${model.library ? 'Transcriptiedetails' : 'Herkenningsdetails'}</summary>${warnings.map((line) => `<p>${escape(line)}</p>`).join('')}</details>`
    : '';
  const checked = model.confirmed.length
    ? `<details class="d5-source-details"><summary>Bekeken ${model.confirmed.length}</summary><div class="d5-source-actions">${model.confirmed
        .toSorted((first, second) => first - second)
        .map((index) => action(`d5-source:measure:${index}`, `Maat ${model.measureLabel(index)}`, 'check'))
        .join('')}</div></details>`
    : '';
  return notes + checked;
}

function partOverview(rows) {
  if (rows.length < 2) return '';
  return `<ul class="d5-source-part-overview" aria-label="Twijfelmaten per partij">${rows
    .map((row) => {
      const label = `<strong>${escape(row.name)}</strong><small>${row.open} open · ${row.later} voor later</small>`;
      return `<li>${
        row.current
          ? `<span aria-current="true">${label}</span>`
          : `<button type="button" class="button" data-action="part-switch:${escape(encodeURIComponent(row.id))}">${label}</button>`
      }</li>`;
    })
    .join('')}</ul>`;
}

function rightPanel(model, context) {
  const { source } = context;
  const compare = model.kind === 'pdf' ? action('source-compare', 'Vergelijking vergroten', 'score-preview') : '';
  const title = model.recognized ? 'Twijfelmaten' : 'Bronnen';
  return `<section class="d5-source-panel" aria-label="${title}">
    <header class="ui-panel-head"><h2>${title}</h2>${model.recognized ? `<span>${model.openCount} open · ${model.laterCount} voor later</span>` : ''}</header>
    ${model.library ? `<p class="d5-source-limit" data-source-library>Bekende uitgave · bibliotheektranscriptie${model.sampled ? ' · Steekproef gecontroleerd' : ''}</p>` : ''}
    ${model.stage === 1 ? action('part-import', 'Kies een bronbestand', 'open', 'primary btn btn-primary') : ''}
    ${model.stage === 4 ? action('station:write', 'Gebruik deze partij', 'check', 'primary btn btn-primary') : ''}
    ${model.measureMismatch ? `<p class="d5-source-limit" data-d5-source-measure-count>De PDF telt ${model.measureMismatch.printed} maten. De herkenning telt ${model.measureMismatch.recognized} maten.</p>` : ''}
    ${partOverview(sourcePartReviewCounts(context, model))}
    ${model.issues.length ? `<p class="d5-source-limit">${model.library ? 'Deze lezingen van de bron vragen controle.' : 'Gebaseerd op signalen uit de herkenning. Vergelijk ook toonhoogte en ritme met het origineel.'}</p><ol class="d5-source-issues">${issueRows(model)}</ol>` : ''}
    ${model.recognized && !model.library && !model.verified && !model.issues.length && model.confirmed.length < model.grid.length ? '<p>De herkenning gaf geen openstaande aanwijzingen per maat. Vergelijk de overige maten met het origineel.</p>' : ''}
    ${reviewActions(model)}${reviewDetails(model, source)}
    ${compare ? `<div class="d5-source-actions">${compare}</div>` : ''}
    ${model.filename ? `<details class="d5-source-details"><summary>Andere bron openen</summary>${sourceActions()}</details>` : sourceActions()}
    ${recordingLicensePanel}
  </section>`;
}

function previewInput(context, model, identity, manualPositions) {
  const { source, score, partId, readSource } = context;
  return {
    ...identity,
    kind: model.kind,
    selected: model.selected,
    label: model.recognized ? model.measureLabel(model.selected) : undefined,
    manualPositions,
    partId,
    readSource,
    score: { ...score, origin: source.origin, recognition: source.recognition },
  };
}

function paintReview(root, context) {
  if (!root) return;
  const { score, partId, review } = context;
  const grid = score.parts.find((part) => part.id === partId)?.measures ?? score.measures;
  const statuses = review ? sourceReviewStatuses(grid, review, sourceReviewKey(context)) : new Map();
  for (const bar of root.querySelectorAll('[data-d5-source-later],[data-d5-source-confirmed]')) {
    const status = statuses.get(Number(bar.dataset.measureIndex));
    if (status !== 'confirmed') delete bar.dataset.d5SourceConfirmed;
    if (status !== 'later' && bar.hasAttribute('data-d5-source-later')) {
      delete bar.dataset.d5SourceLater;
      bar.querySelector('.bar-index')?.removeAttribute('aria-description');
    }
  }
  for (const [index, status] of statuses) {
    const bar = root.querySelector(`.music-bar[data-measure-index="${index}"]`);
    if (!bar) continue;
    if (status === 'later') {
      bar.dataset.d5SourceLater = '';
      bar.querySelector('.bar-index')?.setAttribute('aria-description', 'Gemarkeerd voor later');
    } else {
      bar.dataset.d5SourceConfirmed = '';
    }
  }
}

export function createSourceWorkspace() {
  const entered = new Set();
  const manualPositions = new Map();
  const identities = new WeakMap();
  let sequence = 0;
  let preview;
  let active;
  return {
    view(context) {
      const base = originalDocumentIdentity(context);
      if (!base.hash && context.attached && !identities.has(context.attached))
        identities.set(context.attached, ++sequence);
      const identity = { ...base, key: base.key + (identities.get(context.attached) ?? '') };
      let model = sourceWorkspaceSnapshot(context);
      const initialMeasure =
        model.recognized && !entered.has(identity.key)
          ? (model.issues.find((issue) => !issue.later) ?? model.issues[0])?.measure
          : undefined;
      if (model.recognized) entered.add(identity.key);
      if (initialMeasure !== undefined && initialMeasure !== model.selected)
        model = sourceWorkspaceSnapshot({ ...context, measure: initialMeasure });
      if (!manualPositions.has(identity.key)) manualPositions.set(identity.key, new Map());
      active = { model, review: context.review };
      return {
        top: `<div class="d5-source-pipeline">${stages(model)}${progress(model)}</div>${issueNotice(model)}`,
        original: originalPanel(model),
        panel: rightPanel(model, context),
        selectedIssue: model.selectedIssue,
        selected: model.recognized ? model.selected : undefined,
        initialMeasure,
        recognized: model.recognized,
        preview: previewInput(context, model, identity, manualPositions.get(identity.key)),
      };
    },
    async mount(host, view) {
      if (preview && preview.host === host && preview.key === view.preview.key) return preview.update(view.preview);
      preview?.dispose();
      preview = host ? createOriginalPreview(host, view.preview) : undefined;
      await preview?.open();
    },
    unmount() {
      preview?.dispose();
      preview = undefined;
      active = undefined;
    },
    resetSelection() {
      entered.clear();
    },
    resetProject() {
      entered.clear();
      manualPositions.clear();
    },
    paintMeasure(index) {
      for (const target of document.querySelectorAll('[data-d5-source-selected]'))
        delete target.dataset.d5SourceSelected;
      if (!Number.isInteger(index)) return;
      for (const target of document.querySelectorAll(
        `#sheet .music-bar[data-measure-index="${index}"],#ensemble-view .music-bar[data-measure-index="${index}"]`,
      ))
        target.dataset.d5SourceSelected = '';
    },
    paintReview,
    mountLicenses: mountRecordingLicensePanel,
    changeReview(index, status) {
      if (!active?.model.recognized || !Number.isInteger(index)) return undefined;
      return changeSourceReview(active.model.grid, active.review, active.model.reviewKey, index, status);
    },
  };
}
