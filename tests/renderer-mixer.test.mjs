import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWorkspaceMixer } from '../src/renderer/workspace-mixer.mjs';

test('mixer uses current part state and remembers committed volume changes while another part is soloed', () => {
  const score = {
    parts: [
      { id: 'a', name: 'Gitaar' },
      { id: 'b', name: 'Bas' },
    ],
  };
  const state = { score, partId: 'a', practice: {}, partStates: { b: { practice: {} } }, soloParts: new Set(['a']) };
  const changes = [];
  const committed = [];
  const mixer = createWorkspaceMixer({
    state,
    player: { changePartMix: (id, mix) => changes.push([id, mix.volume, mix.muted]) },
    get editHistory() {
      return { commit: (draft, options) => committed.push([draft, options.label]) };
    },
    setDirty: (value) => committed.push(value),
    syncHistoryControls: () => committed.push('sync'),
    workspaceSnapshot: () => 'snapshot',
  });

  mixer.updatePartMix('b', { volume: 74 }, { commit: false });
  assert.equal(state.partStates.b.practice.mix.volume, 74);
  assert.deepEqual(mixer.partMonitoring().get('b'), { muted: false, volume: 74, solo: false, suppressed: true });
  assert.deepEqual(committed, []);

  state.partId = 'b';
  state.practice = state.partStates.b.practice;
  state.soloParts.clear();
  mixer.updatePartMix('b', { volume: 93 }, { label: 'Partijvolume wijzigen' });
  assert.deepEqual(changes, [
    ['b', 74, true],
    ['b', 93, false],
  ]);
  assert.equal(state.practice.mix.volume, 93);
  assert.deepEqual(committed, [['snapshot', 'Partijvolume wijzigen'], true, 'sync']);
});
