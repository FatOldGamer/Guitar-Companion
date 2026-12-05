import { arrangeScore } from '../arrangement.mjs';
import { AUDIO_DENOMINATORS, audioImportSettings, MAX_AUDIO_SECONDS } from '../audio-import-options.mjs';
import { scoreToMidi, scoreToXml } from '../export.mjs';
import { fileByteArray } from '../file-bytes.mjs';
import { openOutputDialog } from '../output-dialog.mjs';
import { appendWorkspaceScore, switchWorkspacePart } from '../parts-workspace.mjs';
import { parseProject, projectBytes } from '../project.mjs';
import { asciiPitchText } from '../project-genre.mjs';
import { previewScan } from '../scan-preview.mjs';
import { getSourceDocument, importMusic, isAudioSource } from '../sources.mjs';
import { partDisplayNames } from '../workspace-shell.mjs';
import { decodeRecognitionAudio } from './audio-file-decode.mjs';

function filePicker(services) {
  const { api } = services;
  if (api) return api.chooseFile();
  return new Promise((resolve) => {
    const chooser = document.createElement('input');
    chooser.type = 'file';
    chooser.accept =
      '.guitarist,.json,.gp,.gp3,.gp4,.gp5,.gp6,.gp7,.gp8,.gpx,.mxl,.musicxml,.xml,.mid,.midi,.txt,.tab,.cho,.chopro,.chordpro,.pdf,.png,.jpg,.jpeg,.tif,.tiff';
    chooser.addEventListener('change', () => resolve(chooser.files[0] ?? null), { once: true });
    chooser.addEventListener('cancel', () => resolve(null), { once: true });
    chooser.click();
  });
}

async function acceptOpenFile(services, file) {
  const { api } = services;
  if (file?.localFileId) await api?.acceptOpenFile?.(file.localFileId);
}

async function openProjectFile(services, file) {
  const { startProject } = services;
  const saved = parseProject(await fileByteArray(file));
  return startProject(saved.score, saved.partId, saved, { sourceFile: file });
}

async function chooseScan(services, file, initialPages = '') {
  const { api, dialog, escape, field } = services;
  const name = typeof file === 'string' ? file : file.name;
  const pdf = /\.pdf$/i.test(name);
  const info = await api?.info();
  if (pdf && typeof file === 'object') {
    const result = await previewScan(file, {
      inspectPdf: api?.inspectPdf ? (data) => api.inspectPdf(data) : undefined,
      cancelPdfLayout: () => api?.cancelPdfLayout?.(),
      initialPages,
      recognitionAvailable: Boolean(info?.omr),
    });
    if (result?.pdfMode === 'library') return result;
    return result
      ? {
          recognize: (data) =>
            api.recognize({
              ...data,
              ...(result.notationOnly ? { notationOnly: true } : {}),
              ...(result.scanPreparation ? { scanPreparation: result.scanPreparation } : {}),
            }),
          pages: result.pages,
        }
      : null;
  }
  if (!info?.omr) throw new Error('Lokale notenherkenning is in deze uitvoering niet beschikbaar.');
  const decision = await dialog({
    title: 'Een partituur herkennen',
    body: `<p>${escape(name)} wordt lokaal gelezen. Controleer de herkende noten aan het origineel.</p>${pdf ? field('Pagina’s (leeg betekent allemaal)', 'pages', initialPages, 'text', 'placeholder="1-3, 5"') : ''}`,
    buttons: [
      ['cancel', 'Annuleren'],
      ['scan', 'Noten herkennen', true],
    ],
  });
  if (!decision) return null;
  return { recognize: (data) => api.recognize(data), pages: String(decision.fields.get('pages') || '').trim() };
}

const audioBeatUnits = AUDIO_DENOMINATORS.map((unit) => [
  unit,
  `${{ 2: 'Halve noot', 4: 'Kwartnoot', 8: 'Achtste noot', 16: 'Zestiende noot' }[unit]} (${unit})`,
]);

const audioProfiles = [
  ['mix', 'Gemengde opname'],
  ['rock', 'Rockband'],
  ['orchestra', 'Orkest'],
  ['solo-violin', 'Vioolsolo zonder begeleiding'],
];

function readAudioSettings(fields) {
  const bpm = String(fields.get('audio-tempo') ?? '').trim();
  const profile = fields.get('audio-profile') || 'mix';
  const downbeat = String(fields.get('audio-first-downbeat') ?? '').trim();
  return audioImportSettings({
    ...(bpm ? { tempo: Number(bpm) } : {}),
    numerator: Number(fields.get('audio-numerator')),
    denominator: Number(fields.get('audio-denominator')),
    profile,
    ...(profile === 'rock' ? { inferMeter: fields.get('audio-infer-meter') === 'yes' } : {}),
    ...(profile === 'solo-violin' && downbeat ? { firstDownbeatSeconds: Number(downbeat) } : {}),
  });
}

async function chooseAudioTranscription(services, file, previous = {}) {
  const { api, dialog, escape, field, select } = services;
  if (!api?.transcribeAudio) throw new Error('Gebruik de Windows-app om uit een opname bladmuziek te maken.');
  if ((await api.info?.())?.audio === false) {
    throw new Error(
      'De lokale audiomodule ontbreekt. Open een volledige Guitarist Companion Portable met audiotranscriptie.',
    );
  }
  const decision = await dialog({
    title: 'Opname naar bladmuziek',
    body: `<div class="audio-import-settings"><p><strong>${escape(file.name)}</strong></p>
      ${select('Soort opname', 'audio-profile', previous.profile ?? 'mix', audioProfiles)}
      <p>Guitarist Companion verwerkt de opname lokaal. Vergelijk de herkende partijen met de opname.</p>
      ${field('Tempo (BPM)', 'audio-tempo', previous.tempo ?? '', 'number', 'min="20" max="300" step="0.01" placeholder="Schatten"')}
      <div class="fields">${field('Tellen per maat', 'audio-numerator', previous.numerator ?? 4, 'number', 'min="1" max="32" step="1" required')}
      ${select('Nootwaarde van één tel', 'audio-denominator', previous.denominator ?? 4, audioBeatUnits)}</div>
      <div class="audio-rock-settings"><label><input type="checkbox" name="audio-infer-meter" value="yes" ${previous.inferMeter === false ? '' : 'checked'}> Maatsoortwisselingen schatten</label></div>
      <div class="audio-solo-settings">${field('Eerste volle maat (seconden)', 'audio-first-downbeat', previous.firstDownbeatSeconds ?? '', 'number', `min="0" max="${MAX_AUDIO_SECONDS - 0.001}" step="any" placeholder="Schatten"`)}</div></div>`,
    buttons: [
      ['cancel', 'Annuleren'],
      ['transcribe', 'Maak bladmuziek', true],
    ],
  });
  if (!decision) return null;
  const settings = readAudioSettings(decision.fields);
  return {
    settings,
    transcribeAudio: (context) => async (data) => {
      const bytes = await decodeRecognitionAudio(data.bytes, {
        ...context,
        preserveStereo: settings.profile === 'rock' || settings.profile === 'orchestra',
      });
      context.signal?.throwIfAborted();
      return api.transcribeAudio({ ...data, bytes, ...settings });
    },
  };
}

function showImportFailure(services, error, name) {
  const { render, state } = services;
  state.importFailure = { name, message: error.message || String(error) };
  render();
}

async function openChosenFile(services) {
  const { state } = services;
  state.importMode = null;
  let file;
  try {
    file = await filePicker(services);
  } catch (error) {
    state.retryImport = null;
    showImportFailure(services, error);
    return;
  }
  await openLocal(services, file);
}

async function prepareLocalImport(services, file, previousPages, audioSettings) {
  if (isAudioSource(file.name)) {
    const audio = await chooseAudioTranscription(services, file, audioSettings);
    return (
      audio && {
        kind: 'audio',
        options: (context) => ({ transcribeAudio: audio.transcribeAudio(context) }),
        retry: { audioSettings: audio.settings },
      }
    );
  }
  if (/\.(pdf|png|jpe?g|tiff?)$/i.test(file.name)) {
    const scan = await chooseScan(services, file, previousPages);
    return (
      scan && {
        kind: scan.pdfMode === 'library' ? 'library' : 'scan',
        options: () => scan,
        retry: { previousPages: scan.pages },
      }
    );
  }
  return { kind: 'notation', options: () => ({}) };
}

const localImportLabels = {
  audio: 'Noten uit opname herkennen…',
  scan: 'Noten herkennen…',
  library: 'Bibliotheektranscriptie openen…',
  notation: 'Muziek inladen…',
};

async function loadLocalScore(services, file, route, context, approval, mode) {
  const { state, chooseImported } = services;
  const score = await importMusic(file, { ...context, ...route.options(context) });
  context.signal.throwIfAborted();
  if (!score) return 'Geannuleerd. Je project is ongewijzigd.';
  const showEnsemble = route.kind === 'audio';
  state.importScore = score;
  state.importSource = ['scan', 'library'].includes(route.kind)
    ? (getSourceDocument(score) ?? { name: file.name, bytes: await fileByteArray(file) })
    : undefined;
  if (!(await chooseImported(score, approval, { mode, showEnsemble }))) return 'Je project is ongewijzigd.';
  await acceptOpenFile(services, file);
  if (showEnsemble) return 'Bladmuziek gemaakt als concept. Kies een partij om die te bewerken.';
  return state.pending ? 'Muziek ingelezen. Kies je partij.' : 'Muziek ingelezen. Kies je partij of druk op Spelen.';
}

async function openLocal(services, file, { previousPages, audioSettings, mode = services.state.importMode } = {}) {
  const {
    adoptPartsWorkspace,
    clearUnchosenSource,
    confirmScanImport,
    notify,
    render,
    state,
    task,
    workspaceDocument,
  } = services;
  if (!file) return;
  state.retryImport = () => openLocal(services, file, { previousPages, audioSettings, mode });
  state.importFailure = null;
  try {
    if (file.project || /\.guitarist$/i.test(file.name || '')) {
      if (mode !== 'append') {
        await openProjectFile(services, file);
        return;
      }
      const saved = parseProject(await fileByteArray(file));
      adoptPartsWorkspace(appendWorkspaceScore(workspaceDocument(), saved), {
        label: 'Zelfstandige partij toevoegen',
      });
      await acceptOpenFile(services, file);
      return;
    }
    const route = await prepareLocalImport(services, file, previousPages, audioSettings);
    if (!route) {
      notify('Geannuleerd. Je project is ongewijzigd.');
      return;
    }
    const approval = route.kind === 'notation' ? undefined : await confirmScanImport(mode);
    if (approval === false) return;
    if (clearUnchosenSource()) render();
    state.retryImport = () => openLocal(services, file, { ...route.retry, mode });
    await task(
      (context) => loadLocalScore(services, file, route, context, approval, mode),
      localImportLabels[route.kind],
      true,
      {
        recognizing: ['scan', 'audio'].includes(route.kind),
        audio: route.kind === 'audio',
        importName: file.name,
        pageRange: /\.pdf$/i.test(file.name) ? route.retry.previousPages || 'Alle pagina’s' : undefined,
      },
    );
  } catch (error) {
    showImportFailure(services, error, file.name);
  }
}

async function savePdf({ api, ensurePartSheet, state }, title) {
  if (!ensurePartSheet()) throw new Error('Het blad is nog niet beschikbaar.');
  if (!api) {
    window.print();
    return;
  }
  const saved = await api.printPdf({ title });
  if (!saved?.canceled) state.exports = [saved, ...state.exports].slice(0, 8);
  return saved?.canceled ? 'PDF-export geannuleerd.' : `PDF bewaard · ${saved.name}`;
}

async function runSave(services, kind, { saveAs = false } = {}) {
  const {
    activeSheetTitle,
    api,
    hasPart,
    notify,
    refreshRecents,
    saveBuilderProject,
    setDirty,
    state,
    task,
    workspaceDocument,
    workspaceSaveTitle,
  } = services;
  if (state.builder) {
    if (kind === 'project') return saveBuilderProject({ saveAs });
    notify('Open dit schema in de werkruimte om te exporteren.', true);
    return;
  }
  if (!hasPart()) return;
  let completed = false;
  await task(
    async () => {
      const title = kind === 'project' ? workspaceSaveTitle() : activeSheetTitle();
      const model = { ...state.edited.score, title };
      if (kind === 'pdf') return savePdf(services, title);
      const bytes =
        kind === 'project'
          ? projectBytes(
              state.score,
              state.partId,
              state.settings,
              state.practice,
              workspaceDocument().partStates,
              state.documents,
            )
          : kind === 'xml'
            ? scoreToXml(model)
            : scoreToMidi(model);
      if (api) {
        const saved = await api.save({
          kind,
          title,
          bytes,
          projectFileId: kind === 'project' && !saveAs ? state.projectFileId : undefined,
        });
        if (saved?.canceled) return 'Opslaan geannuleerd.';
        if (kind === 'project') {
          state.projectFileId = saved.projectFileId;
          state.projectName = title;
          state.isExample = false;
          setDirty(false);
        }
        completed = true;
        if (kind === 'project') await refreshRecents();
        state.exports = [saved, ...state.exports].slice(0, 8);
        return `Bewaard · ${saved.name}`;
      }
      const url = URL.createObjectURL(new Blob([bytes]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${asciiPitchText(title)}.${{ project: 'guitarist', xml: 'musicxml', midi: 'mid' }[kind]}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1200);
      if (kind === 'project') {
        state.projectName = title;
        state.isExample = false;
        setDirty(false);
      }
      completed = true;
      return 'Bestand gereed.';
    },
    kind === 'pdf' ? 'PDF maken…' : 'Bestand opslaan…',
    false,
  );
  return completed;
}

function exportDialog(services, format = 'pdf') {
  const {
    adoptPartsWorkspace,
    api,
    docking,
    hasPart,
    notify,
    openSheetDialog,
    render,
    setRibbon,
    state,
    workspaceDocument,
    workspaceSaveTitle,
  } = services;
  if (state.builder || !hasPart()) return;
  const activeId = state.partId,
    score = state.score;
  const names = partDisplayNames(score.parts);
  const parts = score.parts.map((part, index) => ({ id: part.id, name: names[index] }));
  const getPart = (id) => {
    const index = score.parts.findIndex((part) => part.id === id);
    if (index < 0) throw Error('Kies een bestaande partij.');
    const settings = id === activeId ? state.settings : state.partStates[id]?.settings;
    const edited = id === activeId ? state.edited : arrangeScore(score, id, settings);
    return {
      name: parts[index].name,
      score: { ...edited.score, title: settings?.title || edited.score.title },
      settings: settings ?? {},
    };
  };
  openOutputDialog({
    parts,
    activeId,
    title: workspaceSaveTitle(),
    suggested: format,
    getPart,
    api,
    showLayout: (id) => {
      if (id && id !== state.partId)
        adoptPartsWorkspace(switchWorkspacePart(workspaceDocument(), id), { changed: false });
      setRibbon('layout');
      openSheetDialog('layout', { inRibbon: true });
    },
    onSaved(files, label, error) {
      state.exports = [...files.slice(0, 8), ...state.exports].slice(0, 8);
      render();
      const count = files.length,
        first = files[0];
      notify(
        error ||
          (!count
            ? 'Afdrukvenster geopend.'
            : count === 1
              ? `${label} opgeslagen · ${first.name}`
              : `${count} ${label}-bestanden opgeslagen.`),
        Boolean(error),
        {
          actions: first?.fileId
            ? [...(count === 1 ? [['saved-open:0', 'Open bestand']] : []), ['saved-folder:0', 'Toon map']]
            : [],
        },
      );
    },
    onClose: () => docking.rendered(),
  });
  docking.rendered();
}

export function createProjectFiles(services) {
  return {
    filePicker: () => filePicker(services),
    acceptOpenFile: (file) => acceptOpenFile(services, file),
    openProjectFile: (file) => openProjectFile(services, file),
    chooseScan: (file, pages) => chooseScan(services, file, pages),
    openChosenFile: () => openChosenFile(services),
    openLocal: (file, options) => openLocal(services, file, options),
    runSave: (kind, options) => runSave(services, kind, options),
    exportDialog: (format) => exportDialog(services, format),
  };
}
