import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WORKSPACE_AREAS } from '../src/neutral-navigation.mjs';
import { bindCommandContext, createCommandRegistry } from '../src/renderer/command-registry.ts';
import { composerCommands } from '../src/renderer/composer-commands.mjs';
import { filesCommands } from '../src/renderer/files-commands.mjs';
import { guitarCommands } from '../src/renderer/guitar-commands.mjs';
import { layoutCommands } from '../src/renderer/layout-commands.mjs';
import { navigationCommands } from '../src/renderer/navigation-commands.mjs';
import { notationCommands } from '../src/renderer/notation-commands.mjs';
import { practiceCommands } from '../src/renderer/practice-commands.mjs';

const families = [
  composerCommands,
  filesCommands,
  guitarCommands,
  layoutCommands,
  navigationCommands,
  notationCommands,
  practiceCommands,
];

test('all commands in the navigation catalog resolve to an executable command family', () => {
  const registry = createCommandRegistry({
    commands: families.flatMap((routes) => bindCommandContext(routes, {})),
    isBusy: () => false,
    onDisabled: () => {},
  });
  const ids = WORKSPACE_AREAS.flatMap((area) =>
    area.tasks.flatMap((task) => task.groups.flatMap((group) => group.actions)),
  );
  // Forms, panels and pointers are handled by their own surfaces.
  const unhandled = ids.filter((id) => !/^(?:panel|control|context):/.test(id) && !registry.has(id));
  assert.deepEqual(unhandled, []);
  assert.equal(registry.has('unknown-command'), false);
});

test('exact routes and specific prefixes win and busy or disabled controls keep their previous policy', async () => {
  const calls = [];
  let busy = false;
  const registry = createCommandRegistry({
    commands: [
      { prefixes: ['export-'], run: (name) => calls.push(name) },
      { prefixes: ['export-dialog:'], run: () => calls.push('specific') },
      { ids: ['export-dialog:pdf'], run: () => calls.push('exact') },
      { ids: ['cancel'], allowWhileBusy: true, run: () => calls.push('cancel') },
    ],
    isBusy: () => busy,
    onDisabled: (control) => calls.push(control),
  });
  await registry.run('export-dialog:pdf');
  await registry.run('export-dialog:midi');
  await registry.run('export-xml');
  busy = true;
  await registry.run('export-pdf');
  await registry.run('cancel');
  const disabled = { getAttribute: (name) => (name === 'aria-disabled' ? 'true' : null) };
  await registry.run('cancel', disabled);
  assert.deepEqual(calls, ['exact', 'specific', 'export-xml', 'cancel', disabled]);
});

test('duplicate routes are rejected and an asynchronous failure reaches the error path', async () => {
  const route = { ids: ['again'], run: () => {} };
  const options = { isBusy: () => false, onDisabled: () => {} };
  assert.throws(
    () => createCommandRegistry({ ...options, commands: [route, route] }),
    /Dubbele opdracht|Dubbele of lege/,
  );
  const registry = createCommandRegistry({
    ...options,
    commands: [
      {
        ids: ['undo'],
        async run() {
          throw Error('Bewerking mislukt');
        },
      },
    ],
  });
  await assert.rejects(registry.run('undo'), /Bewerking mislukt/);
});

test('navigation and layout use current workspace services when handling an action', async () => {
  const changes = [];
  let layout;
  let history = { undoLabel: 'Oud', undo: () => 'oud' };
  const registry = createCommandRegistry({
    commands: [
      ...bindCommandContext(navigationCommands, {
        get editHistory() {
          return history;
        },
        restoreWorkspace: (value) => changes.push(value),
        notify: (message) => changes.push(message),
      }),
      ...bindCommandContext(layoutCommands, {
        get layoutSelection() {
          return layout;
        },
        refreshEditorPreview: () => changes.push('preview'),
        exportDialog: (format) => changes.push(format),
        runSave: (kind) => changes.push('bewaar-' + kind),
      }),
    ],
    isBusy: () => false,
    onDisabled: () => {},
  });
  await registry.run('layout-preview:width');
  layout = { zoom: 'page' };
  await registry.run('layout-preview:width');
  history = { undoLabel: 'Nieuw', undo: () => 'nieuw' };
  await registry.run('undo');
  await registry.run('export-dialog:xml');
  await registry.run('export-midi');
  assert.equal(layout.zoom, 'width');
  assert.deepEqual(changes, ['preview', 'nieuw', 'Ongedaan: Nieuw', 'xml', 'bewaar-midi']);
});
