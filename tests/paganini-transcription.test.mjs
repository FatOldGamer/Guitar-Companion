import assert from 'node:assert/strict';
import test from 'node:test';
import edition from '../src/transcriptions/paganini-carnival-violin.json' with { type: 'json' };
import { reviewedPaganiniScore } from '../src/paganini-transcription.mjs';
import { parseProject, projectBytes } from '../src/project.mjs';
import { arrangeScore } from '../src/arrangement.mjs';
import { sourceReviewIssues } from '../src/source-review.mjs';
import { measureSegments } from '../src/notation.mjs';
import { getSourceDocument, importMusic } from '../src/sources.mjs';
import { identityForPdfBytes, usesSampledLibraryReview } from '../src/pdf-known-layouts.mjs';
import { sourceWorkspaceSnapshot } from '../src/renderer/d5-source-model.mjs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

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
  const bar343=score.measures[342];
  const notes343=score.parts[0].notes.filter(note=>note.beat>=bar343.start&&note.beat<bar343.start+bar343.length);
  assert.deepEqual(notes343.slice(0,4).map(note=>note.midi),[82,85,83,88]);
  assert.ok(notes343.some(note=>note.sourceOctaveUp&&note.midi===100));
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

test('review text is in Dutch and describes the uncertain rest rather than establishing a source duration',()=>{
  const alerts=edition.measures.filter(bar=>bar.reviewReason);
  assert.equal(alerts.length,38);
  for(const {reviewReason} of alerts)assert.doesNotMatch(reviewReason,/\b(?:the|keeps|printed|uncertain|verify|source|measure|pitch|rest|triplet|spacing|staff|check)\b/i);
  for(const number of [207,211])assert.match(edition.measures[number-1].reviewReason,/lijkt.*Breitkopf/i);
});

test('Ricordi p.16 confirms every double stop in 347 and keeps the last double stop in 357 under 8va', async ()=>{
  const score=await reviewedPaganiniScore(name,edition.sha256,pages);
  const read=number=>{
    const bar=score.measures[number-1];
    return [...Map.groupBy(score.parts[0].notes.filter(note=>note.beat>=bar.start&&note.beat<bar.start+bar.length),note=>note.beat)]
      .map(([beat,notes])=>[beat-bar.start,notes[0].duration,notes.map(note=>note.midi),notes.some(note=>note.sourceOctaveUp)]);
  };
  assert.deepEqual(read(347),[[0,.5,[82,85],false],[.5,.25,[83,86],false],[1,.5,[93,97],true],
    [1.5,.5,[97,100],true],[2,.25,[95,98],true],[2.5,.25,[83,86],false],[2.75,.25,[81,85],false]]);
  assert.deepEqual(read(357).at(-1),[1.5,.25,[93,97],true]);
  for(const number of [347,357]) assert.equal(score.measures[number-1].reviewRequired,undefined);
  const lastA=edition.measures[346].notes.find(note=>note.offset===2.75&&note.spelling.step==='A');
  assert.equal(lastA.accidental,'natural');
});

test('even a clean one-page Paganini excerpt and older projects remain sampled reviews', async ()=>{
  const score=await reviewedPaganiniScore(name,edition.sha256,[5]);
  assert.equal(score.recognition.sourceVerified,undefined);
  assert.equal(usesSampledLibraryReview(score),true);
  const old={...score,recognition:{...score.recognition,sourceVerified:true}};
  const model=sourceWorkspaceSnapshot({source:old,score:old,partId:'paganini-violin'});
  assert.equal(model.sampled,true);
  assert.equal(model.verified,false);
  assert.equal(usesSampledLibraryReview({...score,recognition:{...score.recognition,engine:'lokale notenherkenning'}}),false);
});

test('a trailing comment keeps the same edition while preserving the attached input bytes',async t=>{
  const source=path.join(process.env.USERPROFILE??'', 'Music/Bladmuziek/PMLP27296-Paganini_Carnevale_di_Venezia.pdf');
  const original=await readFile(source).catch(error=>{if(error.code!=='ENOENT')throw error;return null;});
  if(!original){t.skip('Originele Ricordi-pdf niet lokaal aanwezig.');return;}
  const commented=Buffer.concat([original,Buffer.from('\n% D38 ongewijzigde pagina’s\n')]);
  const appendedContent=Buffer.concat([commented,Buffer.from('42 0 obj\n<<>>\nendobj\n')]);
  assert.equal((await identityForPdfBytes(commented))?.sha,edition.sha256);
  assert.equal(await identityForPdfBytes(appendedContent),undefined);
  const score=await importMusic({name:'Kopie.pdf',bytes:commented},{pdfMode:'library',pages:'5-16'});
  assert.equal(score.measures.length,367);
  assert.equal(score.recognition.method,'library');
  assert.notEqual(score.origin.sourceSha256,edition.sha256);
  assert.equal(score.recognition.referenceSourceSha256,edition.sha256);
  assert.deepEqual(Buffer.from(getSourceDocument(score).bytes),commented);
});
