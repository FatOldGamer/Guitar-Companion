import test from 'node:test';
import assert from 'node:assert/strict';
import {arrangeScore} from '../src/arrangement.mjs';
import {performedScoreTiming,planPractice} from '../src/practice.mjs';
import {scoreToXml,scoreToMidi} from '../src/export.mjs';
import {parseMusicXml,parseMidi} from '../src/sources.mjs';

test('a printed final-pass chord omission stays visible and only mutes that harmony on its last visit',async()=>{
  const score={title:'Bij slot niet de F7',key:'C',tempo:120,performanceOrder:[1,2,1,2],warnings:[],
    measures:[{start:0,length:4,numerator:4,denominator:4,label:'1'},
      {start:4,length:4,numerator:4,denominator:4,label:'2',text:'Bij slot niet de F7',conditionalHarmonyInstruction:{symbol:'F7',omitOnFinalPass:true}}],
    parts:[{id:'g',name:'Gitaar',instrument:'guitar',notes:[],chords:[{beat:0,symbol:'C'},{beat:4,symbol:'F7'}]}]};
  const arranged=arrangeScore(score,'g',{mode:'accompaniment',family:'shell',neckPosition:1,maxFret:24});
  assert.deepEqual(arranged.part.chords.map(chord=>chord.symbol),['C','F7']);
  assert.ok(arranged.part.notes.filter(note=>note.chord==='F7').every(note=>note.omitOnFinalPass));
  const expected=performedScoreTiming(arranged.score);
  assert.equal(expected.beatLength,16);assert.ok(expected.notes.some(note=>note.beat===4));
  assert.ok(expected.notes.every(note=>note.beat<12));
  const plan=planPractice(arranged.score,{lastMeasure:2,loops:2,bpm:120});
  assert.equal(plan.bars.length,8);assert.equal(plan.notes.filter(note=>note.measure===2).length,expected.notes.filter(note=>note.beat===4).length*2);
  const xml=await parseMusicXml(new TextDecoder().decode(scoreToXml(arranged.score)));
  assert.deepEqual(performedScoreTiming(xml).notes.map(note=>[note.beat,note.duration,note.midi]),expected.notes.map(note=>[note.beat,note.duration,note.midi]));
  const midi=await parseMidi(scoreToMidi(arranged.score));
  assert.deepEqual(midi.parts.flatMap(part=>part.notes).map(note=>[note.beat,note.duration,note.midi]),expected.notes.map(note=>[note.beat,note.duration,note.midi]));
});
