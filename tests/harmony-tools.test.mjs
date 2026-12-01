import test from 'node:test';
import assert from 'node:assert/strict';
import {HARMONY_GROUPS,HARMONY_TOOLS,harmonyToolAvailability} from '../src/harmony-tools.mjs';
import {hasUiIcon} from '../src/ui-icons.mjs';

test('harmony tasks have real icons and only expose eligible musical operations',()=>{
  assert.equal(HARMONY_GROUPS.length,6);assert.equal(new Set(HARMONY_TOOLS.map(t=>t.id)).size,HARMONY_TOOLS.length);
  for(const group of HARMONY_GROUPS){assert.ok(group.tools.some(t=>t.quick));assert.ok(group.tools.filter(t=>t.quick).length<=3);for(const tool of group.tools)assert.ok(hasUiIcon(tool.icon),tool.id);}
  assert.equal(harmonyToolAvailability('inversions',{}).enabled,false);
  assert.equal(harmonyToolAvailability('inversions',{chords:[{beat:0,symbol:'C'}]}).enabled,true);
  assert.equal(harmonyToolAvailability('transpose',{range:{startBeat:0,endBeat:4},noteOnly:true}).enabled,false,'A single selected note must not silently transpose the whole measure.');
  assert.equal(harmonyToolAvailability('transpose',{range:{startBeat:0,endBeat:4},noteOnly:false}).enabled,true);
  assert.equal(harmonyToolAvailability('walkdown',{chords:[{beat:0,symbol:'C'},{beat:4,symbol:'G'}]}).enabled,false,'A connection needs an explicitly selected passage.');
  assert.equal(harmonyToolAvailability('scales',{}).enabled,true);
});
