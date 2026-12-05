// @ts-check
'use strict';

const { MAX_PDF_PAGES } = require('../src/pdf-limits.mjs');
const { MAX_SCAN_PREPARATION_PAGES, SCAN_PREPARATION_MODES } = require('../src/pdf-scan-preparation.mjs');
const { audioImportSettings, isAudioSource } = require('../src/audio-import-options.mjs');

const outputKinds = /** @type {const} */ (['pdf', 'xml', 'midi']);
const saveKinds = /** @type {const} */ (['project', 'wav', ...outputKinds]);
const toolKeys = Object.freeze(/** @type {const} */ (['chords', 'tempo', 'layout']));

/** @param {unknown} value @param {string} error @returns {Record<string, unknown>} */
function record(value, error) {
  if (!value || Object.prototype.toString.call(value) !== '[object Object]') throw Error(error);
  return /** @type {Record<string, unknown>} */ (value);
}

/** @template T @param {readonly T[]} allowed @param {unknown} value @returns {value is T} */
function isOneOf(allowed, value) {
  return allowed.some((candidate) => candidate === value);
}

/** @param {unknown} value @param {string} error */
function text(value, error) {
  if (typeof value !== 'string') throw Error(error);
  return value;
}

/** @param {unknown} value @param {string} error */
function optionalText(value, error) {
  return value === undefined ? undefined : text(value, error);
}

/** @param {unknown} value @param {string} error */
function boolean(value, error) {
  if (typeof value !== 'boolean') throw Error(error);
  return value;
}

/** @param {unknown} value @param {string} error */
function bytes(value, error) {
  if (!(value instanceof Uint8Array)) throw Error(error);
  return value;
}

/** @param {unknown} value @param {string} error @returns {unknown[]} */
function array(value, error) {
  if (!Array.isArray(value)) throw Error(error);
  return value;
}

const fileTitleError = 'Kies een geldige titel voor dit bestand.';
const fileBytesError = 'Kies een bestand met geldige bestandsgegevens.';
const recentError = 'Kies een project uit de lijst met recente projecten.';
const requestIdError = 'Kies een geldige aanvraagcode.';

/** @param {unknown} value */
function none(value) {
  if (value !== undefined) throw Error('Deze opdracht verwacht geen gegevens.');
}

/** @param {unknown} value */
function save(value) {
  const { kind, title, bytes: data, projectFileId } = record(value, 'Kies een uitvoerformaat.');
  if (!isOneOf(saveKinds, kind)) throw Error('Kies een uitvoerformaat.');
  return {
    kind,
    title: optionalText(title, fileTitleError),
    bytes: bytes(data, fileBytesError),
    projectFileId: optionalText(projectFileId, 'Open het muziekstuk opnieuw of gebruik Opslaan als.'),
  };
}

/** @param {unknown} value */
function saveSeparate(value) {
  const error = 'Kies minstens één partij en een uitvoerformaat.';
  const { kind, entries } = record(value, error);
  if (!isOneOf(outputKinds, kind)) throw Error(error);
  const items = array(entries, error);
  if (items.length < 1 || items.length > 128) throw Error(error);
  return {
    kind,
    entries: Array.from(items, (item) => {
      const { title, bytes: data } = record(item, error);
      return { title: optionalText(title, fileTitleError), bytes: bytes(data, fileBytesError) };
    }),
  };
}

/** @param {unknown} value */
function printPdf(value) {
  return { title: optionalText(record(value === undefined ? {} : value, fileTitleError).title, fileTitleError) };
}

/** @param {unknown} value */
function inspectPdf(value) {
  const error = 'Kies een geldige PDF.';
  const { name, bytes: data, layout } = record(value, error);
  return {
    name: optionalText(name, 'Kies een geldige PDF-naam.'),
    bytes: bytes(data, fileBytesError),
    ...(layout === undefined ? {} : { layout: boolean(layout, error) }),
  };
}

/** @param {unknown} value @param {number} limit @param {string} error */
function recognitionPages(value, limit, error) {
  const pages = array(value, error);
  if (pages.length > limit) throw Error(error);
  return Array.from(pages, (page) => {
    if (typeof page !== 'number' || !Number.isInteger(page) || page < 1 || page > MAX_PDF_PAGES) throw Error(error);
    return page;
  });
}

/** @param {unknown} value @param {string} name @param {number[]} selection */
function scanPreparationOptions(value, name, selection) {
  const error = 'Kies bestaande PDF-pagina’s binnen het bereik voor notenherkenning.';
  const { mode, pages } = record(value, error);
  const targets = recognitionPages(pages, MAX_SCAN_PREPARATION_PAGES, error);
  if (
    !/\.pdf$/i.test(name) ||
    !isOneOf(SCAN_PREPARATION_MODES, mode) ||
    !targets.length ||
    new Set(targets).size !== targets.length ||
    (selection.length && targets.some((page) => !selection.includes(page)))
  ) {
    throw Error(error);
  }
  return { mode, pages: targets.sort((left, right) => left - right) };
}

/** @param {unknown} value */
function recognize(value) {
  const error = 'Kies een geldige PDF, PNG, JPG of TIFF.';
  const { name, bytes: data, pages = [], notationOnly, scanPreparation } = record(value, error);
  const filename = text(name, error);
  const selection = recognitionPages(pages, MAX_PDF_PAGES, 'Kies geldige paginanummers.');
  return {
    name: filename,
    bytes: bytes(data, fileBytesError),
    pages: selection,
    ...(notationOnly === undefined ? {} : { notationOnly: boolean(notationOnly, error) }),
    ...(scanPreparation === undefined
      ? {}
      : { scanPreparation: scanPreparationOptions(scanPreparation, filename, selection) }),
  };
}

/** @param {unknown} value */
function transcribeAudio(value) {
  const error = 'Kies een ondersteunde audio-opname.';
  const {
    name,
    bytes: data,
    tempo,
    numerator,
    denominator,
    profile,
    inferMeter,
    firstDownbeatSeconds,
  } = record(value, error);
  const nameText = text(name, error);
  if (!isAudioSource(nameText) || nameText.length > 400) throw Error(error);
  return {
    name: nameText,
    bytes: bytes(data, fileBytesError),
    settings: audioImportSettings({ tempo, numerator, denominator, profile, inferMeter, firstDownbeatSeconds }),
  };
}

/** @param {unknown} value */
function revealSaved(value) {
  const error = 'Kies een bestand dat tijdens deze sessie is opgeslagen.';
  const { fileId, action } = record(value, error);
  if (action !== 'open' && action !== 'folder') throw Error(error);
  return { fileId: text(fileId, error), action };
}

/** @param {unknown} value */
function recentProject(value) {
  return { fileId: text(record(value, recentError).fileId, recentError) };
}

/** @param {unknown} value */
function requestPublic(value) {
  const { url, type, requestId } = record(value, 'Kies een ondersteunde openbare bron.');
  if (type !== 'json' && type !== 'bytes') throw Error('Kies een toegestaan antwoordtype.');
  return {
    url: text(url, 'Kies een ondersteunde openbare bron.'),
    type,
    requestId: optionalText(requestId, requestIdError),
  };
}

/** @param {unknown} value */
function cancelRequest(value) {
  return { requestId: text(record(value, requestIdError).requestId, requestIdError) };
}

/** @param {unknown} value */
function musicSearch(value) {
  const error = 'Kies een ondersteunde muziekwebsite en zoekterm.';
  const { provider, query } = record(value, error);
  if (provider !== 'songsterr' && provider !== 'imslp') throw Error(error);
  return { provider, query: text(query, error) };
}

/** @satisfies {Record<string, (value: unknown) => unknown>} */
const mainRequests = {
  info: none,
  'choose-file': (value) => optionalText(value, 'Kies een type muziekbestand.'),
  'read-dropped-file': (value) => text(value, 'Kies een lokaal muziekbestand.'),
  'accept-open-file': (value) => text(value, 'Kies een geopend muziekbestand.'),
  save,
  'save-separate-outputs': saveSeparate,
  'output-preview-pdf': none,
  'print-pdf': printPdf,
  'reveal-saved': revealSaved,
  'recent-projects': none,
  'open-recent-project': recentProject,
  'remove-recent-project': recentProject,
  request: requestPublic,
  'cancel-request': cancelRequest,
  'open-music-search': musicSearch,
  'inspect-pdf': inspectPdf,
  'cancel-pdf-layout': none,
  recognize,
  'transcribe-audio': transcribeAudio,
  'cancel-recognition': none,
  'set-dirty': (value) => boolean(value, 'Geef aan of het muziekstuk onbewaarde wijzigingen heeft.'),
  'complete-close-save': (value) => boolean(value, 'Geef aan of het muziekstuk is opgeslagen.'),
};

/**
 * Validate and project each Electron request before it reaches app state, file
 * I/O, or the renderer-to-renderer relay. Channel handlers own content checks.
 * @template {keyof typeof mainRequests} Name
 * @param {Name} name
 * @param {unknown} value
 * @returns {ReturnType<(typeof mainRequests)[Name]>}
 */
function mainRequest(name, value) {
  if (!Object.hasOwn(mainRequests, name)) throw Error('Onbekende werkruimteopdracht.');
  return /** @type {ReturnType<(typeof mainRequests)[Name]>} */ (mainRequests[name](value));
}

const toolError = 'Ongeldige vensteropdracht.';
const panelError = 'Ongeldige vensterinhoud.';
const relayError = 'Ongeldige gereedschapsbewerking.';

/** @param {unknown} value @param {string} error */
function integer(value, error) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw Error(error);
  return value;
}

/** @param {unknown} value @param {string} error */
function actionId(value, error) {
  const action = text(value, error);
  if (!action || action.length > 160) throw Error(error);
  return action;
}

/** @param {unknown} item */
function controlValue(item) {
  const { tag, name, value, checked } = record(item, relayError);
  if (tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'TEXTAREA') throw Error(relayError);
  const content = text(value, relayError);
  if (content.length > 10000) throw Error(relayError);
  return {
    tag,
    name: text(name, relayError),
    value: content,
    checked: checked === undefined ? undefined : boolean(checked, relayError),
  };
}

/** @param {unknown} value */
function relayMessage(value) {
  const { kind, revision: inputRevision, action, index: inputIndex, values: inputValues } = record(value, relayError);
  const revision = integer(inputRevision, relayError);
  if (kind === 'action') return { kind, revision, action: actionId(action, relayError) };
  if (kind === 'history') {
    if (action !== 'undo' && action !== 'redo')
      throw Error('Geschiedenis ondersteunt alleen ongedaan maken en opnieuw uitvoeren.');
    return { kind, revision, action };
  }
  if (kind !== 'control') throw Error(relayError);
  const index = integer(inputIndex, relayError);
  const items = array(inputValues, relayError);
  if (index >= items.length || items.length > 80000) throw Error(relayError);
  const values = Array.from(items, controlValue);
  const message = { kind, revision, index, values };
  if (JSON.stringify(message).length > 80000) throw Error(relayError);
  return message;
}

/** @param {unknown} value */
function optionalArea(value) {
  if (value !== undefined && value !== 'ribbon') throw Error(toolError);
  return value;
}

/** @param {unknown} value */
function childToolRequest(value) {
  const { op, area, message } = record(value, toolError);
  if (op === 'ready' || op === 'hide-self' || op === 'end-drag') return { op };
  if (op === 'dock-self') return { op, area: optionalArea(area) };
  if (op === 'relay') return { op, message: relayMessage(message) };
  throw Error('Deze opdracht hoort bij de hoofdwerkruimte.');
}

/** @param {unknown} value */
function optionalAppearance(value) {
  if (value === undefined) return undefined;
  const { scale, theme } = record(value, panelError);
  if (typeof scale !== 'number' || !Number.isFinite(scale)) throw Error(panelError);
  return { scale, theme: text(theme, panelError) };
}

/** @param {unknown} value @param {(typeof toolKeys)[number]} key */
function optionalTarget(value, key) {
  if (value === undefined || value === null) return value;
  const { tab, action, serial } = record(value, panelError);
  if (tab !== key) throw Error(panelError);
  return { tab, action: actionId(action, panelError), serial: integer(serial, panelError) };
}

/** @param {unknown} value @param {(typeof toolKeys)[number]} key */
function toolSnapshot(value, key) {
  const { html, revision, disabled, dockArea, selection, appearance, commandTarget } = record(value, panelError);
  if (typeof html !== 'string' || html.length > 1500000) throw Error(panelError);
  return {
    html,
    revision: integer(revision, panelError),
    disabled: disabled === undefined ? undefined : boolean(disabled, panelError),
    dockArea: optionalArea(dockArea),
    selection: optionalText(selection, panelError),
    appearance: optionalAppearance(appearance),
    commandTarget: optionalTarget(commandTarget, key),
  };
}

/** @param {unknown} value */
function mainToolRequest(value) {
  const { op, key, area, visible, panels, requestId, ok, error } = record(value, toolError);
  if (op === 'state' || op === 'reset' || op === 'focus-main') return { op };
  if (op === 'result') {
    return {
      op,
      requestId: integer(requestId, toolError),
      ok: boolean(ok, toolError),
      error: optionalText(error, toolError)?.slice(0, 500),
    };
  }
  if (op === 'publish') {
    return {
      op,
      panels: Object.entries(record(panels, 'Vensterinhoud ontbreekt.')).map(([tool, panel]) => {
        if (!isOneOf(toolKeys, tool)) throw Error(panelError);
        return /** @type {const} */ ([tool, toolSnapshot(panel, tool)]);
      }),
    };
  }
  if (!isOneOf(toolKeys, key)) throw Error('Kies een bestaand gereedschapsvenster.');
  if (op === 'open' || op === 'focus' || op === 'restore') {
    return { op, key, visible: visible === undefined ? true : boolean(visible, toolError) };
  }
  if (op === 'dock') return { op, key, area: optionalArea(area) };
  if (op === 'hide') return { op, key };
  throw Error('Onbekende vensteropdracht.');
}

module.exports = { mainRequest, mainToolRequest, childToolRequest, toolKeys };
