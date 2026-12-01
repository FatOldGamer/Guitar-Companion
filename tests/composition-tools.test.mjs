import test from 'node:test';
import assert from 'node:assert/strict';
import {COMPOSITION_GROUPS,COMPOSITION_TOOLS,getCompositionTool,compositionToolAvailability} from '../src/composition-tools.mjs';
import {UI_ICON_NAMES,hasUiIcon,uiIcon} from '../src/ui-icons.mjs';
import {validateNoteExpression} from '../src/note-expression.mjs';
import {XMLValidator} from 'fast-xml-parser';
import {COMPOSITION_OPERATION_TYPES} from '../src/composition-operations.mjs';

test('every visible composition command has a unique identity, a real icon and a bounded semantic request',()=>{
  assert.equal(new Set(COMPOSITION_TOOLS.map(tool=>tool.id)).size,COMPOSITION_TOOLS.length);
  assert.ok(COMPOSITION_GROUPS.length>=12);
  for(const group of COMPOSITION_GROUPS){
    assert.ok(group.tools.length>0,group.id);assert.ok(group.tools.some(tool=>tool.quick),group.id);
    assert.ok(group.tools.filter(tool=>tool.quick).length<=4,`Compact palette entry points for ${group.id}`);
    for(const tool of group.tools){
      assert.equal(getCompositionTool(tool.id),tool);assert.equal(tool.action,'composition-tool:'+tool.id);
      assert.ok(hasUiIcon(tool.icon),`${tool.id}: missing ${tool.icon}`);
      assert.ok(['none','notes','range'].includes(tool.requires));
      assert.ok(['action','operation','expression-toggle','expression-set','expression-dialog'].includes(tool.command.type));
      if(tool.command.type==='expression-toggle')assert.doesNotThrow(()=>validateNoteExpression({[tool.command.field]:[tool.command.value]}),tool.id);
      if(tool.command.type==='expression-set')assert.doesNotThrow(()=>validateNoteExpression(tool.command.patch,{patch:true}),tool.id);
      if(tool.command.type==='operation')assert.ok(COMPOSITION_OPERATION_TYPES.includes(tool.command.operation.type),tool.id);
    }
  }
});

test('selection feedback distinguishes no selection, same-pitch sustain, phrase, beam and tuplet requirements',()=>{
  const scoreNotes=[{beat:0,duration:.5,midi:60,voice:'1'},{beat:.5,duration:.5,midi:60,voice:'1'},{beat:1,duration:.5,midi:62,voice:'1'}];
  assert.equal(compositionToolAvailability('cards').enabled,false);
  assert.equal(compositionToolAvailability('cards',{hasRange:true,measures:[{start:0,length:4}]}).enabled,true);
  assert.equal(compositionToolAvailability('insert-measure').enabled,false);
  assert.equal(compositionToolAvailability('insert-measure',{hasRange:true}).enabled,true);
  assert.equal(compositionToolAvailability('tie',{notes:scoreNotes.slice(0,2)}).enabled,true);
  assert.equal(compositionToolAvailability('tie',{notes:scoreNotes}).enabled,true,'Matching consecutive tones can tie within a larger phrase.');
  assert.equal(compositionToolAvailability('tie',{notes:scoreNotes.slice(1)}).enabled,false);
  assert.equal(compositionToolAvailability('slur',{notes:scoreNotes}).enabled,true);
  assert.equal(compositionToolAvailability('slur',{notes:[scoreNotes[0],{...scoreNotes[1],voice:'2'}]}).enabled,false);
  assert.equal(compositionToolAvailability('beam',{notes:scoreNotes}).enabled,true);
  assert.equal(compositionToolAvailability('beam',{notes:[{...scoreNotes[0],duration:1},scoreNotes[1]]}).enabled,false);
  assert.equal(compositionToolAvailability('triplet',{notes:scoreNotes}).enabled,true);
  assert.equal(compositionToolAvailability('triplet',{notes:scoreNotes.slice(0,2)}).enabled,false);
  assert.equal(compositionToolAvailability('triplet',{notes:scoreNotes,measures:[{start:0,length:1},{start:1,length:1}]}).enabled,false);
});

test('measure edits require actual measures and independent tempo controls request distinct actions',()=>{
  const measures=[{start:0,length:4},{start:4,length:4}];
  const context={hasRange:true,selectionKind:'note',measureIndices:[0],measures};
  assert.equal(compositionToolAvailability('insert-measure',context).enabled,true);
  assert.equal(compositionToolAvailability('insert-note',context).enabled,true);
  for(const selectionKind of ['note','chord','text'])for(const id of ['delete-measures','duplicate-measures']){
    assert.equal(compositionToolAvailability(id,{...context,selectionKind}).enabled,false,`${id}: ${selectionKind}`);
  }
  assert.equal(compositionToolAvailability('delete-measures',{...context,selectionKind:'measure'}).enabled,true);
  assert.equal(compositionToolAvailability('delete-measures',{...context,selectionKind:'measure',measureIndices:[0,1]}).enabled,false);
  assert.equal(compositionToolAvailability('duplicate-measures',{...context,selectionKind:'line',performanceOrder:[1,2]}).enabled,false);
  assert.equal(compositionToolAvailability('clear-selection',{selectionKind:null}).enabled,false);
  assert.equal(compositionToolAvailability('select-all',{part:{notes:[]}}).enabled,false);
  assert.equal(getCompositionTool('select-all').command.action,'composition-select-all-notes');
  assert.deepEqual(['tempo-point','tempo-ramp','tempo-percent','count-in'].map(id=>getCompositionTool(id).command.action),
    ['compose-tempo-point','compose-tempo-ramp','compose-tempo-percent','compose-count-in']);
});

test('notation controls anticipate impossible fixed values and contextual music techniques',()=>{
  const measures=[{start:0,length:4,numerator:4,denominator:4}];
  const notes=[{beat:0,duration:.5,midi:0},{beat:3.5,duration:.5,midi:65}];
  const context={notes,measures,part:{instrument:'guitar',notes}};
  for(const id of ['shift-earlier','shift-later','whole','diatonic-down','semitone-down','duplicate-notes','tuplet-custom','brush-down','arco','untie','dynamic-clear']){
    assert.equal(compositionToolAvailability(id,context).enabled,false,id);
  }
  for(const id of ['palm-mute','ornament-trill'])assert.equal(compositionToolAvailability(id,context).enabled,true,id);
  assert.equal(compositionToolAvailability('tuplet-custom',{...context,notes:[notes[0],{...notes[1],beat:.5}]}).enabled,true);
  const simultaneous=[{beat:0,duration:.5,midi:60},{beat:0,duration:.5,midi:64}];
  assert.equal(compositionToolAvailability('brush-down',{...context,notes:simultaneous}).enabled,true);
  const violin={program:40,notes};
  assert.equal(compositionToolAvailability('arco',{...context,part:violin}).enabled,true);
  assert.equal(compositionToolAvailability('palm-mute',{...context,part:violin}).enabled,false);
  assert.equal(compositionToolAvailability('join-notes',{...context,notes:[notes[0],{...notes[0],beat:.5,expression:{text:'Slechts op deze noot'}}]}).enabled,false);
});

test('SVGs are structurally valid, theme-safe, non-interactive and unknown icons do not pretend to be settings',()=>{
  assert.equal(new Set(UI_ICON_NAMES).size,UI_ICON_NAMES.length);
  for(const name of UI_ICON_NAMES){
    const svg=uiIcon(name);
    assert.equal(XMLValidator.validate(svg),true,name);
    assert.match(svg,name.startsWith('nt-dyn-') ? /viewBox="0 0 (24|32|40) 24"/ : /viewBox="0 0 24 24"/);
    assert.match(svg,/currentColor/);assert.match(svg,/aria-hidden="true"/);assert.match(svg,/focusable="false"/);
    assert.doesNotMatch(svg,/<script|\bon\w+=|(?:href|src)=|#[0-9a-f]{3,8}\b/i,name);
  }
  assert.match(uiIcon('not-a-function'),/data-icon="unknown"/);assert.doesNotMatch(uiIcon('not-a-function'),/data-icon="settings"/);
  assert.doesNotMatch(uiIcon('tempo'),/>\d+<|<text\b/,'A static tempo icon must not claim a current BPM value.');
  for(const [a,b] of [['notes','music'],['practice','play'],['tempo','metronome'],['tremolo','vibrato'],['vibrato','whammy'],['tie','slur'],['brush-down','arpeggio-down'],['dock','undock'],['close','window-close']])
    assert.notEqual(uiIcon(a).replace(`data-icon="${a}"`,''),uiIcon(b).replace(`data-icon="${b}"`,''),`${a}/${b} must communicate different actions`);
});
