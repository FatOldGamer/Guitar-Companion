import test from 'node:test';
import assert from 'node:assert/strict';
import {arrangeScore} from '../src/arrangement.mjs';

const source=()=>{
  const symbols=['C','Am','G','F','C'];
  return {title:'Handgreep en basovergang',key:'C',tempo:120,tempoMap:[],
    measures:symbols.map((_,index)=>({start:index*4,length:4,numerator:4,denominator:4})),
    parts:[{id:'g',name:'Gitaar',instrument:'guitar',notes:[],chords:symbols.map((symbol,index)=>({beat:index*4,symbol}))}]};
};
const fretsAt=(part,beat)=>{
  const frets=Array(6).fill(null);
  for(const note of part.notes.filter(note=>note.role==='accompaniment'&&note.beat===beat))frets[6-note.string]=note.fret;
  return frets;
};
const choice={id:'walk:0:4',action:'apply',variant:'0-1-3'};

test('a conflicting saved walkdown cannot silently replace the smart grip explicitly chosen by the user',()=>{
  const score=source(),before=structuredClone(score),selected=[null,null,null,0,1,0];
  const result=arrangeScore(score,'g',{mode:'accompaniment',inversions:true,
    voicingOverrides:[{beat:0,frets:selected}],walkdownChoices:[choice]});
  assert.deepEqual(fretsAt(result.part,0),selected);
  assert.notEqual(result.walkdowns.find(row=>row.id===choice.id)?.applied,true);
  assert.ok(result.warnings.some(message=>message.includes('basovergangen passen niet bij de grepen')));
  assert.equal(result.part.notes.some(note=>note.role==='walkdown'&&note.beat<4),false);
  assert.deepEqual(result.part.chords.map(chord=>chord.symbol),score.parts[0].chords.map(chord=>chord.symbol));
  assert.deepEqual(score,before);
});

test('compatible explicit grips at both walkdown endpoints remain exact while the passing bass is applied',()=>{
  const score=source(),first=[8,null,null,0,8,0],last=[5,7,7,5,5,5];
  const result=arrangeScore(score,'g',{mode:'accompaniment',inversions:true,
    voicingOverrides:[{beat:0,frets:first},{beat:4,frets:last}],walkdownChoices:[choice]});
  assert.deepEqual(fretsAt(result.part,0),first);assert.deepEqual(fretsAt(result.part,4),last);
  assert.equal(result.walkdowns.find(row=>row.id===choice.id)?.applied,true);
  assert.ok(result.part.notes.some(note=>note.role==='walkdown'&&note.beat===3&&note.midi===47));
  assert.equal(result.warnings.some(message=>message.includes('basovergangen passen niet bij de grepen')),false);
});
