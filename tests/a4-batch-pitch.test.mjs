import test from 'node:test';
import assert from 'node:assert/strict';
import {guitarizeRecognizedScore} from '../scripts/a4-batch-pitch.mjs';
const xml=(clefs)=>new TextEncoder().encode(`<score-partwise><part id="P1"><measure><attributes>${clefs}</attributes></measure></part></score-partwise>`);
const source=(midi,other={})=>({warnings:[],parts:[{id:'P1',clef:'G',notes:[{beat:0,duration:1,midi}],...other}]});
test('batch guitar pitch keeps Audiveris G8vb pitches once and lowers ordinary G pitches once',()=>{
  // Independent A Kiss PDF evidence: the written D4 sounds as guitar D3.
  for(const [midi,clefOctave,expectedDelta] of [[50,-1,0],[62,0,-12]]){
    const score=source(midi);
    guitarizeRecognizedScore(score,xml(`<clef><sign>G</sign><line>2</line><clef-octave-change>${clefOctave}</clef-octave-change></clef>`));
    assert.equal(score.parts[0].notes[0].midi,50);
    assert.equal(score.parts[0].notes[0].sourceWrittenMidi,62);
    assert.equal(score.parts[0].notes[0].sourceOctaveAdaptation,expectedDelta);
    assert.equal(score.parts[0].notes[0].beat,0);assert.equal(score.parts[0].notes[0].duration,1);
  }
});
test('batch guitar pitch preserves bass clefs, unknown clefs and already source-checked transcriptions',()=>{
  for(const clef of ['<clef><sign>F</sign><line>4</line></clef>','']){
    const score=source(48);guitarizeRecognizedScore(score,xml(clef));assert.equal(score.parts[0].notes[0].midi,48);
  }
  const score=source(57);score.recognition={sourceVerified:true};const before=structuredClone(score);
  guitarizeRecognizedScore(score,xml('<clef><sign>G</sign><line>2</line></clef>'));assert.deepEqual(score,before);
});
