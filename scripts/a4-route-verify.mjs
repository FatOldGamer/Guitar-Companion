import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyScore,projectBytes,parseProject} from '../src/project.mjs';
import {performedScoreTiming,planPractice} from '../src/practice.mjs';
import {scoreToXml,scoreToMidi} from '../src/export.mjs';
import {parseMusicXml,parseMidi} from '../src/sources.mjs';

const root=path.resolve(import.meta.dirname,'..'),batch=path.join(root,'test-results/a4-batch');
const ready=process.argv.find(value=>value.startsWith('--ready='))?.slice('--ready='.length)??'ready-016';
const reviews=JSON.parse(await fs.readFile(path.join(batch,'performance-route-reviews.json'),'utf8'));
const quantized=notes=>notes.map(n=>[Math.round(n.beat*9600),Math.round(n.duration*9600),n.midi]).sort((a,b)=>a[0]-b[0]||a[2]-b[2]||a[1]-b[1]);
const report={status:'running',sources:[]};
for(const[id,review]of Object.entries(reviews)){
  const sourceBytes=await fs.readFile(path.join(batch,ready,id,'score.json'));
  const score=JSON.parse(sourceBytes),written=structuredClone(score.measures);
  assert.equal(score.origin.sourceSha256,review.sourceSha256);
  assert.equal(score.measures.length,review.sourceMeasureCount);
  score.performanceOrder=review.performanceOrder;
  verifyScore(score);
  const before=structuredClone(score),performed=performedScoreTiming(score);
  assert.deepEqual(performed.bars.map(bar=>bar.measure),review.performanceOrder);
  assert.equal(performed.bars.length,review.expectedPerformedMeasures);
  assert.ok(Math.abs(performed.beatLength-review.expectedPerformedBeats)<1e-7);
  assert.deepEqual(score.measures,written);
  const reopened=parseProject(projectBytes(score,score.parts[0].id,{}));
  assert.deepEqual(reopened.score.performanceOrder,review.performanceOrder);
  const practice=planPractice(score,{firstMeasure:1,lastMeasure:score.measures.length,bpm:score.tempo});
  assert.deepEqual(practice.bars.map(bar=>bar.measure),review.performanceOrder);
  const xml=scoreToXml(score),restored=await parseMusicXml(new TextDecoder().decode(xml));
  assert.equal(restored.measures.length,score.measures.length);
  assert.deepEqual(restored.performanceOrder,review.performanceOrder);
  assert.deepEqual(quantized(performedScoreTiming(restored).notes),quantized(performed.notes));
  const midi=scoreToMidi(score),roundtripMidi=scoreToMidi(restored);
  const midiSource=await parseMidi(midi),midiRestored=await parseMidi(roundtripMidi);
  assert.deepEqual(quantized(midiSource.parts.find(part=>part.notes.length).notes),quantized(performed.notes));
  assert.deepEqual(quantized(midiRestored.parts.find(part=>part.notes.length).notes),quantized(performed.notes));
  assert.deepEqual(midiRestored.tempoMap,midiSource.tempoMap);
  assert.deepEqual(score,before);
  const output=path.join(batch,'route-qa',id);await fs.mkdir(output,{recursive:true});
  await fs.writeFile(path.join(output,'performance.musicxml'),xml);
  await fs.writeFile(path.join(output,'performance.mid'),midi);
  report.sources.push({id,name:review.name,status:'passed',sourceSha256:review.sourceSha256,
    inputScoreSha256:createHash('sha256').update(sourceBytes).digest('hex'),writtenMeasures:score.measures.length,
    performedMeasures:performed.bars.length,performedBeats:performed.beatLength,attacks:performed.notes.length,
    practiceSeconds:practice.duration,xmlReimportMidiSemanticallyIdentical:true,
    midiBytesIdentical:Buffer.from(midi).equals(Buffer.from(roundtripMidi)),output});
}
report.status='passed';
await fs.writeFile(path.join(batch,'performance-route-verification.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
