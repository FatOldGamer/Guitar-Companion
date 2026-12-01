import test from 'node:test';
import assert from 'node:assert/strict';
import {applyCompositionOperation,compositionOperationAvailability,TONAL_COMPOSITION_OPERATIONS} from '../src/composition-operations.mjs';
import {COMPOSITION_TOOLS,compositionToolAvailability} from '../src/composition-tools.mjs';
const fixture=()=>({title:'Slagwerk',key:'C',tempo:90,measures:[{start:0,length:4,numerator:4,denominator:4}],parts:[{id:'d',name:'Drums',instrument:'drums',notes:[{beat:0,duration:.5,midi:38,unpitched:true,displayStep:'C',displayOctave:5},{beat:.5,duration:.5,midi:42,unpitched:true,displayStep:'G',displayOctave:5,displayHead:'x'}],chords:[]}]});
test('tonal commands never silently reassign GM drum identities or their staff symbols',()=>{
  const score=fixture(),before=structuredClone(score),selection={noteIndices:[0,1]};
  for(const type of TONAL_COMPOSITION_OPERATIONS){
    const operation={type,semitones:1,steps:1,preference:'sharp'};
    assert.equal(compositionOperationAvailability(score,'d',selection,operation).enabled,false,type);
    assert.throws(()=>applyCompositionOperation(score,'d',selection,operation),/Slagwerknoten/,type);assert.deepEqual(score,before);
  }
  // Imported mixed parts must protect unpitched source events too, even when
  // their container has no explicit drum instrument identity.
  const mixed=fixture();mixed.parts[0].instrument='other';assert.equal(compositionOperationAvailability(mixed,'d',selection,{type:'transpose',semitones:1}).enabled,false);
});
test('ribbon eligibility respects the part and preserves rhythm, retrograde and explicit GM assignment',()=>{
  const score=fixture(),part=score.parts[0],context={part,notes:part.notes,hasRange:true,measures:score.measures};
  const blocked=COMPOSITION_TOOLS.filter(tool=>tool.command.type==='operation'&&TONAL_COMPOSITION_OPERATIONS.includes(tool.command.operation.type)||tool.id==='transpose-custom');
  for(const tool of blocked)assert.equal(compositionToolAvailability(tool,context).enabled,false,tool.id);
  assert.equal(compositionToolAvailability('semitone-up',{...context,part:undefined,percussion:true,notes:part.notes.map(({unpitched,...note})=>note)}).enabled,false);
  assert.equal(compositionToolAvailability('eighth',context).enabled,true);assert.equal(compositionToolAvailability('retrograde',context).enabled,true);assert.equal(compositionToolAvailability('dynamic-f',context).enabled,true);
  const assigned=applyCompositionOperation(score,'d',{noteIndices:[0]},{type:'set-note-pitch',midi:42}).score.parts[0].notes[0];
  assert.equal(assigned.midi,42);assert.equal(assigned.displayStep,'G');assert.equal(assigned.displayOctave,5);assert.equal(assigned.displayHead,'x');assert.equal(assigned.beat,0);assert.equal(assigned.duration,.5);
  const rhythmic=applyCompositionOperation(score,'d',{noteIndices:[0]},{type:'set-duration',duration:.25});assert.equal(rhythmic.score.parts[0].notes[0].midi,38);assert.equal(rhythmic.score.parts[0].notes[0].duration,.25);
});
