import test from 'node:test';
import assert from 'node:assert/strict';
import {performedScoreTiming} from '../src/practice.mjs';
import {scoreToXml,scoreToMidi} from '../src/export.mjs';
import {parseMusicXml,parseMidi} from '../src/sources.mjs';
import {verifyScore} from '../src/project.mjs';

test('visible reference notes preserve the source score but leave a real silent bar in playback and MIDI',async()=>{
  const score={title:'Referentie voor de band',tempo:120,key:'C',warnings:[],
    measures:Array.from({length:3},(_,i)=>({start:i*4,length:4,numerator:4,denominator:4,label:String(i+1)})),
    parts:[{id:'g',name:'Gitaar',instrument:'guitar',notes:[{beat:0,duration:4,midi:60},
      {beat:4,duration:4,midi:64,playbackMuted:true},{beat:8,duration:4,midi:67}],chords:[]}]};
  verifyScore(score);
  const sound=performedScoreTiming(score);
  assert.equal(sound.beatLength,12);assert.deepEqual(sound.notes.map(n=>[n.beat,n.duration,n.midi]),[[0,4,60],[8,4,67]]);
  const xml=scoreToXml(score),restored=await parseMusicXml(new TextDecoder().decode(xml));
  assert.equal(restored.parts[0].notes.length,3);assert.equal(restored.parts[0].notes[1].playbackMuted,true);
  assert.deepEqual(performedScoreTiming(restored).notes.map(n=>[n.beat,n.duration,n.midi]),[[0,4,60],[8,4,67]]);
  const midi=await parseMidi(scoreToMidi(score));
  assert.deepEqual(midi.parts.flatMap(part=>part.notes).map(n=>[n.beat,n.duration,n.midi]),[[0,4,60],[8,4,67]]);
  assert.throws(()=>verifyScore({...score,parts:[{...score.parts[0],notes:[{...score.parts[0].notes[0],playbackMuted:'yes'}]}]}),/speelstatus/);
});
