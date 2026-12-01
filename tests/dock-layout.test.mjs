import test from 'node:test';import assert from 'node:assert/strict';import {defaultDockLayout,normalizeDockLayout,updateDockLayout,DOCK_TOOLS} from '../src/dock-layout.mjs';
test('dock layout restores only known bounded placements and never persists music or unknown keys',()=>{
  const initial=defaultDockLayout(),changed=updateDockLayout(initial,'chords',{detached:true,area:'ribbon'});
  assert.equal(initial.tools.chords.detached,false);assert.deepEqual(normalizeDockLayout(JSON.parse(JSON.stringify(changed))),changed);
  assert.equal(Object.keys(changed.tools).length,DOCK_TOOLS.length);
  assert.deepEqual(normalizeDockLayout({version:4,tools:changed.tools}),initial);
  assert.deepEqual(normalizeDockLayout({version:2,tools:{chords:{detached:true,area:'outside'},unknown:{detached:true,area:'right'}}}),initial);
  assert.throws(()=>updateDockLayout(initial,'view',{detached:true}),/geldige/);
});

test('legacy sidebar placements migrate to hidden tools without reopening the old sidebar',()=>{
  const layout=normalizeDockLayout({version:1,tools:{chords:{detached:true,area:'left'}}});
  assert.equal(layout.version,3);
  assert.deepEqual(layout.tools.chords,{detached:true,area:'ribbon',visible:false});
});

test('detached windows reopen only after an explicit visible preference and redocking clears it',()=>{
  const old=normalizeDockLayout({version:2,tools:{chords:{detached:true,area:'ribbon',visible:true}}});
  assert.equal(old.tools.chords.visible,false);
  const layout=updateDockLayout(old,'chords',{visible:true});
  assert.equal(normalizeDockLayout(JSON.parse(JSON.stringify(layout))).tools.chords.visible,true);
  assert.equal(updateDockLayout(layout,'chords',{detached:false}).tools.chords.visible,false);
  assert.equal(updateDockLayout(layout,'tempo',{visible:true}).tools.tempo.visible,false);
  assert.throws(()=>updateDockLayout(layout,'chords',{visible:'yes'}),/geldige/);
});

test('a saved detached Arrangement is ignored after its migration into the ribbon',()=>{
  const result=normalizeDockLayout({version:2,tools:{compose:{detached:true,area:'ribbon'},tempo:{detached:true,area:'ribbon'}}});
  assert.equal(result.tools.compose,undefined);assert.equal(result.tools.tempo.detached,true);
  assert.throws(()=>updateDockLayout(result,'compose',{detached:true}),/geldige/);
});
