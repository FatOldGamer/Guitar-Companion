import assert from 'node:assert/strict';
import test from 'node:test';
import edition from '../src/transcriptions/paganini-carnival-violin.json' with { type: 'json' };
import { reviewedPaganiniScore } from '../src/paganini-transcription.mjs';
import { parseProject, projectBytes } from '../src/project.mjs';
import { arrangeScore } from '../src/arrangement.mjs';
import { sourceReviewIssues } from '../src/source-review.mjs';
import { measureSegments } from '../src/notation.mjs';

const pages=Array.from({ length: 12 }, (_, i) => i+5), name='Paganini.pdf';
const lengths=[51,37,31,21,30,23,28,34,34,26,25,27];
const sum=events=>events.reduce((total,row)=>total+row.length,0);

test('all 367 printed violin bars use the inventoried page grid and continuous written quarter times', async ()=>{
  const score=await reviewedPaganiniScore(name,edition.sha256,pages);
  const byPage=Map.groupBy(score.measures,bar=>bar.sourcePage);
  assert.deepEqual([...byPage.keys()],pages);
  assert.deepEqual([...byPage.values()].map(bars=>bars.length),lengths);
  let beat=0;
  for(const [index,bar] of score.measures.entries()){
    assert.deepEqual([bar.label,bar.start,bar.numerator,bar.denominator],[String(index+1),beat,6,8]);
    const written=edition.measures[index], sourceEvents=[...written.notes.filter(note=>!note.grace),...written.rests];
    assert.ok(sourceEvents.every(row=>row.offset>=0 && row.offset+row.duration<=bar.length+1e-6));
    beat+=bar.length;
  }
  assert.deepEqual(score.measures.filter(bar=>bar.length>3+1e-6).map(bar=>[bar.label,bar.sourcePage,bar.reviewRequired]),
    [['207',11,true],['211',11,true]]);
  assert.equal(score.measures.length,367);
  assert.ok(sum(score.measures)>1000);
});

test('the checked opening, written double-stop graces and sounding octaves survive save and arranging', async ()=>{
  const score=await reviewedPaganiniScore(name,edition.sha256,pages),part=score.parts[0];
  assert.deepEqual(part.notes.slice(0,5).map(note=>[note.beat,note.duration,note.midi]),
    [[0,.5,76],[.5,1,78],[1.5,.5,76],[2,1,74],[3,.5,73]]);
  const grace=part.notes.find(note=>note.sourceGraces?.length>1&&note.sourceGraces.some(chord=>chord.length===2));
  assert.ok(grace);
  assert.ok(grace.sourceGraces.some(chord=>chord.length===2));
  const raised=part.notes.find(note=>note.sourceOctaveUp);
  const archived=edition.measures.find(bar=>bar.notes.some(note=>note.octaveShift===12));
  assert.equal(raised.midi,archived.notes.find(note=>note.octaveShift===12&&!note.grace).midi+12);
  const project=parseProject(projectBytes(score,part.id,{},{})), arranged=arrangeScore(project.score,part.id,{});
  assert.deepEqual(arranged.part.notes.find(note=>note.sourceOctaveUp).spelling,raised.spelling);
  assert.deepEqual(arranged.part.notes.find(note=>note.beat===grace.beat&&note.midi===grace.midi&&note.sourceGraces).sourceGraces,grace.sourceGraces);
  assert.ok(sourceReviewIssues(project.score,part.id).some(issue=>issue.measure===206));
  const last = arranged.score.measures.at(-1);
  const end = measureSegments(arranged.part.notes, last);
  assert.deepEqual(end.segments.map(segment=>[segment.value,segment.dots,segment.pitches.length]),
    [['q',0,1],['8',0,0],['q',0,0],['8',0,0]]);
  const changed = measureSegments([{beat:last.start,duration:3,midi:57}], last);
  assert.ok(changed.segments.every(segment=>segment.pitches.length===1));
});

test('a different edition or a piano selection continues through the normal recognition pipeline', async ()=>{
  assert.equal(await reviewedPaganiniScore(name,'0'.repeat(64),pages),null);
  assert.equal(await reviewedPaganiniScore(name,edition.sha256,[2,3]),null);
  assert.equal(await reviewedPaganiniScore(name,edition.sha256,[]),null);
  const single=await reviewedPaganiniScore(name,edition.sha256,[12]);
  assert.equal(single.measures.length,34);
  assert.equal(single.measures[0].start,0);
  assert.equal(single.measures[0].label,'222');
});
