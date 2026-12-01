import test from 'node:test';
import assert from 'node:assert/strict';
import {indexNotesByMeasure,measureSegments} from '../src/notation.mjs';

const EPS=1e-6;
const grid=[{start:0,length:4},{start:4,length:3},{start:7,length:6},{start:13,length:4}];
const note=(beat,duration,midi,extra={})=>({beat,duration,midi,...extra});
const reference=(notes,measure)=>notes.filter(row=>row.beat<measure.start+measure.length-EPS&&row.beat+row.duration>measure.start+EPS);

function compare(notes,measures=grid){
  const before=structuredClone(notes),beforeGrid=structuredClone(measures);
  const buckets=indexNotesByMeasure(notes,measures);
  assert.equal(buckets.length,measures.length);
  for(const [index,measure]of measures.entries()){
    const expected=reference(notes,measure);
    assert.deepEqual(buckets[index],expected);
    expected.forEach((row,n)=>assert.equal(buckets[index][n],row,'Retain the original note objects and source order.'));
    assert.deepEqual(measureSegments(buckets[index],measure),measureSegments(notes,measure));
  }
  assert.deepEqual(notes,before);assert.deepEqual(measures,beforeGrid);
}

test('indexed segments equal the original whole-part path for source order, rests and sustained overlaps',()=>{
  const notes=[note(0,1.5,64),note(1.5,.5,65),note(3,3,67,{tieStart:true}),note(4,3,55,{voice:2}),
    note(6,2,67,{tieEnd:true}),note(8,7,60,{voice:3}),note(13,1,64),note(16,1,65)];
  compare(notes);
  compare([notes[4],notes[1],notes[6],notes[0],notes[7],notes[3],notes[5],notes[2]]);
  compare([]);
});

test('exact EPS boundaries and notes crossing the entire grid retain reference membership',()=>{
  const notes=[note(-2,30,40),note(0,4,41),note(4,3,42),note(4-EPS*2,EPS,43),
    note(4-EPS,EPS*2,44),note(4-EPS*.5,EPS*.25,45),note(4+EPS,EPS,46),
    note(7-EPS,EPS,47),note(7-EPS*2,EPS*4,48),note(17,2,49),note(-5,.5,50)];
  compare(notes);
});

test('tuplets, held polyphony and duplicate source pitches retain identical segments and metadata',()=>{
  const tuplet={actual:3,normal:2};
  const notes=[note(0,8,40,{tieStart:true,voice:2}),note(0,1/3,64,{tuplet,voice:1}),
    note(1/3,1/3,65,{tuplet,voice:1}),note(2/3,1/3,67,{tuplet,voice:1}),
    note(4,1,55,{voice:3}),note(4,1,55,{voice:4}),note(7,5,40,{tieEnd:true,voice:2})];
  compare(notes);
});

test('gapped, overlapping or unsorted public grids keep old filtering behavior, without stale cache after edits',()=>{
  const notes=[note(0,8,60),note(5,1,64),note(9,1,67)];
  compare(notes,[{start:0,length:3},{start:5,length:2},{start:9,length:1}]);
  compare(notes,[{start:5,length:4},{start:0,length:8},{start:2,length:1}]);
  compare(notes,[]);
  const first=indexNotesByMeasure(notes,grid);
  notes[1].beat=8;
  const second=indexNotesByMeasure(notes,grid);
  assert.notDeepEqual(first.map(rows=>rows.length),second.map(rows=>rows.length));
  compare(notes);
});
