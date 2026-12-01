import {test} from 'node:test';
import assert from 'node:assert/strict';
import {HARMONY_TOOLS} from '../src/harmony-tools.mjs';
import {fileRibbonControls} from '../src/workspace-shell.mjs';
import {COMPOSITION_TOOLS} from '../src/composition-tools.mjs';
import {WORKSPACE_AREAS} from '../src/neutral-navigation.mjs';
import {NOTE_DYNAMICS} from '../src/note-expression.mjs';
import {notationIconFor, notationIconWidth} from '../src/notation-icons.mjs';
import {UI_ICON_NAMES, hasUiIcon, iconMinSize, iconSet, uiIcon} from '../src/ui-icons.mjs';

const fileIcon = action => fileRibbonControls[action]?.match(/data-icon="([^"]+)"/)?.[1];
const drawing = icon => uiIcon(icon).split('focusable="false">')[1];

test('the preview registers unique font-independent notation glyphs alongside the existing icons', () => {
  const keys = UI_ICON_NAMES.filter(icon=>icon.startsWith('nt-'));
  const set = iconSet('standaard');
  assert.equal(keys.length, 55 + NOTE_DYNAMICS.length);
  for(const key of keys){
    assert.ok(hasUiIcon(key));
    assert.ok(uiIcon(key).includes(`viewBox="0 0 ${notationIconWidth(key)} 24"`));
    assert.doesNotMatch(set[key].inner, /<text|font-family/i);
  }
  assert.equal(notationIconFor('nonexistent','unknown'), 'unknown');
});

test('all dynamic signs use font-independent glyphs at a fixed height and their intended minimum size', () => {
  const glyphs = new Set();
  for(const value of NOTE_DYNAMICS){
    const key = notationIconFor(`dynamic-${value}`, 'unknown');
    assert.equal(key, `nt-dyn-${value}`);
    const icon = uiIcon(key);
    assert.match(icon, /viewBox="0 0 (24|32|40) 24"/);
    if(value.length>2) assert.ok(notationIconWidth(key)>24);
    assert.equal(iconMinSize(key),24);
    assert.equal(drawing(key), drawing(`dynamic-${value}`));
    assert.match(icon, /<path\b/);
    assert.doesNotMatch(icon, /<text\b/);
    glyphs.add(drawing(key));
  }
  assert.equal(glyphs.size,NOTE_DYNAMICS.length);
  assert.equal(notationIconWidth('nt-whole'),24);
});

test('notation tool mappings resolve to registered glyphs and keep distinct actions visually distinct', () => {
  const tools = new Map(COMPOSITION_TOOLS.map(entry => [entry.action, notationIconFor(entry.id,entry.icon)]));
  assert.equal(COMPOSITION_TOOLS.filter(entry=>tools.get(entry.action)!==entry.icon).length,42 + NOTE_DYNAMICS.length);
  for(const icon of tools.values()) assert.ok(hasUiIcon(icon), icon);

  const ribbonIcons = new Map([...tools,
    ...HARMONY_TOOLS.map(entry => ['harmony-tool:'+entry.id,notationIconFor('harmony-tool:'+entry.id,entry.icon)]),
    ['entry-add','nt-entry-cursor'],
    ['entry-delete','nt-delete'],
    ['manual-score-entry','edit'],
    ['select-all','barline'],
    ['entry-drum-assign','check'],
    ['notes-technique','guitar-technique'],
    ['notes-expression-reset','undo'],
    ['sheet-dialog:measures','edit'],
    ['selected-text-edit','nt-text-edit'],
    ['composer-open','nt-arrange-chords'],
    ['harmony-select:chords','chord-names'],
    ['harmony-select:notes','notes'],
    ['progression:choose','nt-suggest-progression'],
    ['progression:walkdowns','walkdown'],
    ['progression:voice-leading','next-chord'],
    ['export-pdf','score-preview'],
    ['export-xml','nt-export-xml'],
    ['export-midi','music'],
    ['inspector:export','history'],
  ]);
  for(const area of WORKSPACE_AREAS.filter(item=>['compose','measures','expression','chords','output'].includes(item.id))){
    const shown = new Map();
    for(const action of area.tasks.flatMap(task=>task.groups.flatMap(group=>group.actions))){
      // Akkoorden replaces the Cards command with a labeled workflow.
      if(area.id==='chords'&&action==='composition-tool:cards') continue;
      const icon = ribbonIcons.get(action) ?? fileIcon(action);
      if(!icon) continue;
      const shape = drawing(icon);
      assert.ok(!shown.has(shape), area.id + ': ' + shown.get(shape) + ' and ' + action);
      shown.set(shape,action);
    }
  }
});
