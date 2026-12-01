import {test} from 'node:test';
import assert from 'node:assert/strict';
import {HARMONY_TOOLS} from '../src/harmony-tools.mjs';
import {fileRibbonControls} from '../src/workspace-shell.mjs';
import {COMPOSITION_TOOLS} from '../src/composition-tools.mjs';
import {WORKSPACE_AREAS} from '../src/neutral-navigation.mjs';
import {NOTE_DYNAMICS} from '../src/note-expression.mjs';
import {NOTATION_ICON_PATHS, notationIconFor, notationIconWidth} from '../src/notation-icons.mjs';
import {UI_ICON_NAMES, hasUiIcon, uiIcon} from '../src/ui-icons.mjs';

const fileIcon = action => fileRibbonControls[action]?.match(/data-icon="([^"]+)"/)?.[1];
const drawing = icon => uiIcon(icon).split('focusable="false">')[1];

test('the preview registers unique font-independent notation glyphs alongside the existing icons', () => {
  const keys = Object.keys(NOTATION_ICON_PATHS);
  assert.equal(keys.length, 55 + NOTE_DYNAMICS.length);
  assert.equal(UI_ICON_NAMES.filter(icon=>!icon.startsWith('nt-')).length,287);
  assert.equal(new Set(Object.values(NOTATION_ICON_PATHS)).size, keys.length);
  for(const key of keys){
    assert.ok(key.startsWith('nt-'));
    assert.ok(hasUiIcon(key));
    assert.ok(uiIcon(key).includes(`viewBox="0 0 ${notationIconWidth(key)} 24"`));
    assert.doesNotMatch(NOTATION_ICON_PATHS[key], /<text|font-family/i);
  }
  assert.equal(notationIconFor('nonexistent','unknown'), 'unknown');
});

test('all dynamic signs use the same reinforced path glyphs at a fixed height', () => {
  const letterOutlines = new Map();
  for(const value of NOTE_DYNAMICS){
    const key = notationIconFor(`dynamic-${value}`, 'unknown');
    assert.equal(key, `nt-dyn-${value}`);
    const icon = uiIcon(key);
    assert.match(icon, /viewBox="0 0 (24|32|40) 24"/);
    if(value.length>2) assert.ok(notationIconWidth(key)>24);
    const outlines = [...icon.matchAll(/<path d="([^"]+)"/g)].map(match=>match[1]);
    assert.equal(outlines.length,value.length);
    assert.equal([...icon.matchAll(/stroke-width="\.65" vector-effect="non-scaling-stroke"/g)].length,value.length,key);
    for(let i=0;i<value.length;i++){
      const previousOutline = letterOutlines.get(value[i]);
      if(previousOutline) assert.equal(outlines[i],previousOutline);
      else letterOutlines.set(value[i],outlines[i]);
    }
  }
  assert.equal(new Set(letterOutlines.values()).size, letterOutlines.size);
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
    ['select-all','selection-all'],
    ['entry-drum-assign','check'],
    ['notes-technique','guitar-technique'],
    ['notes-expression-reset','undo'],
    ['sheet-dialog:measures','edit'],
    ['selected-text-edit','nt-text-edit'],
    ['composer-open','nt-arrange-chords'],
    ['harmony-select:chords','chords'],
    ['harmony-select:notes','notes'],
    ['progression:choose','nt-suggest-progression'],
    ['progression:walkdowns','walkdown'],
    ['progression:voice-leading','nt-chord-inversions'],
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
