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
