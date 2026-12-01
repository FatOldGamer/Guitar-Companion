import assert from 'node:assert/strict';
import { test } from 'node:test';
import { projectBytes } from '../src/project.mjs';
import { createProjectFiles } from '../src/renderer/project-files.mjs';

const score = {
  title: 'Eén maat',
  tempo: 90,
  measures: [{ start: 0, length: 4, numerator: 4, denominator: 4 }],
  parts: [
    { id: 'guitar', name: 'Gitaar', instrument: 'guitar', notes: [{ beat: 0, duration: 4, midi: 64 }], chords: [] },
  ],
};

test('opening routes both selected and retried files through project validation', async () => {
  let file = { name: 'fout.guitarist', bytes: new Uint8Array([0]) };
  const state = { importMode: 'append' };
  const opened = [];
  const files = createProjectFiles({
    state,
    api: { chooseFile: async () => file },
    render() {},
    startProject: (...args) => opened.push(args),
  });
  await files.openChosenFile();
  assert.equal(state.importMode, null);
  assert.equal(state.importFailure.name, 'fout.guitarist');
  assert.equal(opened.length, 0);
  await state.retryImport();
  assert.equal(state.importFailure.name, 'fout.guitarist');
  file = { name: 'goed.guitarist', bytes: projectBytes(score, 'guitar', {}) };
  await files.openChosenFile();
  assert.equal(state.importFailure, null);
  assert.equal(opened.length, 1);
  const [music, partId, project, options] = opened[0];
  assert.deepEqual(music, score);
  assert.equal(partId, 'guitar');
  assert.deepEqual(project.settings, {});
  assert.equal(options.sourceFile, file);
});

test('project saving reuses the active file until Save As is requested', async () => {
  const saves = [];
  const dirty = [];
  const state = { score, partId: 'guitar', edited: { score }, settings: {}, exports: [], projectFileId: 'eerste' };
  const files = createProjectFiles({
    state,
    hasPart: () => true,
    task: (work) => work(),
    workspaceSaveTitle: () => score.title,
    workspaceDocument: () => ({ partStates: {} }),
    api: {
      save: async (options) => {
        saves.push(options);
        return { name: 'Eén maat.guitarist', projectFileId: options.projectFileId ?? 'tweede' };
      },
    },
    setDirty: (value) => dirty.push(value),
    refreshRecents: async () => {},
  });
  assert.equal(await files.runSave('project'), true);
  assert.equal(await files.runSave('project', { saveAs: true }), true);
  assert.deepEqual(
    saves.map((save) => save.projectFileId),
    ['eerste', undefined],
  );
  assert.equal(state.projectFileId, 'tweede');
  assert.deepEqual(dirty, [false, false]);
});

const xml = new TextEncoder().encode('<score-partwise><part-list><score-part id="G"><part-name>Gitaar</part-name></score-part></part-list><part id="G"><measure number="1"><note><pitch><step>G</step><octave>4</octave></pitch><duration>4</duration></note></measure></part></score-partwise>');

test('scan confirmation happens before recognition and cancellation preserves the dirty project', async () => {
  const calls = [];
  const state = { score, partId: 'guitar', dirty: true };
  const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'voorbeeld.png');
  const approval = { work: state.score };
  let accept = false;
  const files = createProjectFiles({
    state,
    api: {
      info: async () => ({ omr: true }),
      recognize: async ({ bytes }) => {
        calls.push('recognize');
        assert.deepEqual([...bytes], [0x89, 0x50, 0x4e, 0x47]);
        return { name: 'voorbeeld.musicxml', bytes: xml };
      },
    },
    dialog: async () => {
      calls.push('scan');
      return { result: 'scan', fields: new Map() };
    },
    escape: String,
    confirmScanImport: async () => {
      calls.push('confirm');
      return accept ? approval : false;
    },
    clearUnchosenSource: () => false,
    task: async (run) => run({ signal: new AbortController().signal }),
    chooseImported: async (_, useApproval) => {
      calls.push('import');
      assert.equal(useApproval, approval);
      assert.deepEqual(state.importSource.bytes, await file.bytes());
      return true;
    },
  });
  await files.openLocal(file);
  assert.deepEqual(calls, ['scan', 'confirm']);
  assert.equal(state.score, score);
  assert.equal(state.dirty, true);
  accept = true;
  await state.retryImport();
  assert.deepEqual(calls, ['scan', 'confirm', 'scan', 'confirm', 'recognize', 'import']);
});

test('retrying recognition for an appended part retains its intent after the command has closed', async () => {
  const state = { score, importMode: 'append', dirty: true };
  const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'extra.png');
  const confirmations = [], destinations = [];
  let fail = true;
  const files = createProjectFiles({
    state,
    api: {
      info: async () => ({ omr: true }),
      recognize: async () => {
        if (fail) throw Error('Tijdelijk probleem');
        return { name: 'extra.musicxml', bytes: xml };
      },
    },
    dialog: async () => ({ result: 'scan', fields: new Map() }),
    escape: String,
    confirmScanImport: async (mode) => {
      confirmations.push(mode);
      return null;
    },
    clearUnchosenSource: () => false,
    task: async (run) => run({ signal: new AbortController().signal }),
    render() {},
    chooseImported: async (_, _approval, { mode }) => {
      destinations.push(mode);
      return true;
    },
  });
  await files.openLocal(file);
  assert.match(state.importFailure.message, /Tijdelijk probleem/);
  state.importMode = null;
  fail = false;
  await state.retryImport();
  assert.deepEqual(confirmations, ['append', 'append']);
  assert.deepEqual(destinations, ['append']);
  assert.equal(state.score, score);
});
