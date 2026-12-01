// Diagnostic benchmark: timings are observations, never machine-dependent pass/fail limits.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {writeFile} from 'node:fs/promises';
import {parseMusicXml} from '../src/sources.mjs';
import {arrangeScore} from '../src/arrangement.mjs';
import {indexNotesByMeasure,measureSegments} from '../src/notation.mjs';
import {planPractice} from '../src/practice.mjs';
import {tempoLineModel} from '../src/tempo-line.mjs';

const pitches=[['E',4,0],['F',4,1],['G',4,3],['A',4,5],['B',4,7],['C',5,8],['B',4,7],['A',4,5]];
function xmlFixture(count){
  return `<score-partwise version="4.0"><work><work-title>Dense original guitar ${count}</work-title></work><part-list><score-part id="g"><part-name>Gitaar</part-name></score-part></part-list><part id="g">${Array.from({length:count},(_,index)=>`<measure number="${index+1}">${index===0?'<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction><sound tempo="120"/></direction>':''}${Array.from({length:16},(_,n)=>{const [step,octave,fret]=pitches[n%pitches.length];return `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>1</duration><type>16th</type><notations><technical><string>1</string><fret>${fret}</fret></technical></notations></note>`;}).join('')}</measure>`).join('')}</part></score-partwise>`;
}
async function measured(run){
  await run(); // Separate module/JIT warm-up from the measured samples.
  const samples=[];
  let value;
  for(let i=0;i<5;i++){const start=performance.now();value=await run();samples.push(performance.now()-start);}
  const sorted=[...samples].sort((a,b)=>a-b);
  return {ms:{median:sorted[2],minimum:sorted[0],maximum:sorted[4],samples},value};
}
const results=[];
for(const count of process.argv.includes('--large')?[81,322,1000,1500]:[81,322]){
  const xml=xmlFixture(count);
  const imported=await measured(()=>parseMusicXml(xml,{name:'dense-original.musicxml'}));
  const score=imported.value,part=score.parts[0];
  assert.equal(score.measures.length,count);assert.equal(part.notes.length,count*16);
  const arranged=await measured(()=>arrangeScore(score,part.id,{mode:'original'}));
  assert.equal(arranged.value.part.notes.length,count*16);
  const segments=await measured(()=>score.measures.reduce((total,measure)=>total+measureSegments(part.notes,measure).segments.length,0));
  assert.equal(segments.value,count*16);
  const indexedSegments=await measured(()=>{
    const buckets=indexNotesByMeasure(part.notes,score.measures);
    return score.measures.reduce((total,measure,index)=>total+measureSegments(buckets[index],measure).segments.length,0);
  });
  assert.equal(indexedSegments.value,segments.value);
  const practiceMeasures=Math.min(count,250); // 500 seconds; respects the explicit ten-minute safety bound.
  const practice=await measured(()=>planPractice(score,{partId:part.id,firstMeasure:1,lastMeasure:practiceMeasures,bpm:120}));
  assert.equal(practice.value.bars.length,practiceMeasures);assert.equal(practice.value.notes.length,practiceMeasures*16);
  const tempo=await measured(()=>tempoLineModel({score,firstMeasure:1,lastMeasure:count,bpm:120}));
  assert.equal(tempo.value.count,count);
  results.push({measures:count,notes:part.notes.length,inputBytes:Buffer.byteLength(xml),practiceMeasures,
    importMusicXml:imported.ms,arrangeOriginal:arranged.ms,segmentAllMeasures:segments.ms,segmentIndexedIncludingBuild:indexedSegments.ms,
    segmentationSpeedup:segments.ms.median/indexedSegments.ms.median,planPractice:practice.ms,tempoLine:tempo.ms});
}
const report={schema:'gc-core-performance-v1',checkedAt:new Date().toISOString(),node:process.version,platform:process.platform,
  scope:'Synthetic dense monophonic MusicXML guitar, 16 authored notes per bar. Five warm samples after one discarded warm-up. No UI, PDF, audio, OMR, network or claim of end-to-end responsiveness.',
  correctness:'Original bar/note counts preserved; all measures segmented; practice plan checked for up to 250 bars (within the ten-minute bound).',results};
const target=process.argv.find(arg=>arg.startsWith('--out='))?.slice(6);
if(target)await writeFile(target,JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
