import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {verifyScore} from '../src/project.mjs';
import {performedScoreTiming} from '../src/practice.mjs';
import {scoreToXml,scoreToMidi} from '../src/export.mjs';
import {parseMusicXml,parseMidi} from '../src/sources.mjs';

const batch=path.resolve(import.meta.dirname,'../test-results/a4-batch');
const reviews=JSON.parse(await fs.readFile(path.join(batch,'remaining-form-review-agent.json'),'utf8'));
const sound=notes=>notes.map(n=>[Math.round(n.beat*9600),Math.round(n.duration*9600),n.midi]).sort((a,b)=>a[0]-b[0]||a[2]-b[2]||a[1]-b[1]);
const report={status:'running',sources:[],errors:[]};
for(const[id,review]of Object.entries(reviews)){
  try{
    const score=JSON.parse(await fs.readFile(path.join(batch,'ready',id,'score.json'),'utf8'));
    assert.equal(score.origin.sourceSha256,review.sourceSha256);
    assert.equal(score.measures.length,review.sourceMeasureCount);
    for(const change of review.measures)Object.assign(score.measures[change.number-1],change.marks);
    if(review.performanceOrder)score.performanceOrder=review.performanceOrder;
    verifyScore(score);
    const performed=performedScoreTiming(score);
    assert.deepEqual(performed.bars.map(b=>b.measure),review.expectedPerformanceOrder);
    const xml=scoreToXml(score),restored=await parseMusicXml(new TextDecoder().decode(xml));
    assert.deepEqual(performedScoreTiming(restored).bars.map(b=>b.measure),review.expectedPerformanceOrder);
    assert.deepEqual(sound(performedScoreTiming(restored).notes),sound(performed.notes));
    const midi=await parseMidi(scoreToMidi(restored));
    assert.deepEqual(sound(midi.parts.find(part=>part.notes.length).notes),sound(performed.notes));
    report.sources.push({id,name:review.name,status:'passed',writtenMeasures:score.measures.length,
      performedMeasures:performed.bars.length,performedBeats:performed.beatLength,attacks:performed.notes.length,
      sourcePages:review.pagesReviewed.length,xmlMidiRoundtrip:true,explicitPracticeRoute:!!review.performanceOrder});
  }catch(error){report.errors.push({id,name:review.name,error:error.message});}
}
report.status=report.errors.length?'failed':'passed';
await fs.writeFile(path.join(batch,'remaining-form-review-agent-verification.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify({status:report.status,sources:report.sources.length,errors:report.errors},null,2));
if(report.errors.length)process.exitCode=1;
