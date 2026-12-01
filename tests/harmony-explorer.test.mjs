import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildChordSymbol,scaleNotes,modulationPivots,suggestVoicings,voicingMovement} from '../src/harmony-explorer.mjs';
test('chord building and scale/modulation tools are checked pitch sets',()=>{
  assert.equal(buildChordSymbol('G','m7','Bb'),'Gm7/Bb');
  assert.deepEqual(scaleNotes('C').map(n=>n.name),['C','D','E','F','G','A','B']);
  assert.ok(modulationPivots('C','G').pivotChords.includes('Am'));
  assert.throws(()=>buildChordSymbol('H','7'));assert.throws(()=>scaleNotes('C','invented'));
});
test('smart C grips near a preceding F rank real movement and keep the authored pitch quality',()=>{
  const previous=[{string:5,fret:8,midi:53},{string:4,fret:10,midi:60},{string:3,fret:10,midi:65},{string:2,fret:10,midi:69}];
  const options=suggestVoicings({symbol:'C',previous,neckPosition:8,family:'auto',bassMode:'any',strictTones:true});
  assert.ok(options.length>=2);
  for(const option of options){assert.deepEqual([...new Set(option.notes.map(n=>n.midi%12))].sort((a,b)=>a-b),[0,4,7]);assert.equal(option.movement,voicingMovement(previous,option.notes));}
  assert.ok(options.every((row,i)=>!i||row.rank>=options[i-1].rank));
  assert.ok(options[0].position>=5&&options[0].position<=11);
});
test('root bass mode and explicit slash bass are enforced rather than renamed',()=>{
  for(const option of suggestVoicings({symbol:'C7',bassMode:'root'}))assert.equal(Math.min(...option.notes.map(n=>n.midi))%12,0);
  const inversions=suggestVoicings({symbol:'C/E',bassMode:'any',strictTones:true});assert.ok(inversions.length);
  for(const option of inversions){assert.equal(option.symbol,'C/E');assert.equal(Math.min(...option.notes.map(n=>n.midi))%12,4);}
});
