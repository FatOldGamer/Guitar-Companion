import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  analyzeFrame, gradePractice, performedPracticeMeasures, performedScoreTiming, planPractice, PracticeAttackMonitor,
  PracticeSession, practiceHarmonyAt, practicePosition, readManualHits, recordAttempt, summarizeAttempts,
} from '../src/practice.mjs';
import { parseAsciiTab, parseChordText } from '../src/sources.mjs';
import { arrangeScore } from '../src/arrangement.mjs';
import { parseProject } from '../src/project.mjs';
import { verifiedPdfTranscription } from '../src/verified-pdf.mjs';

const bar = (start, overrides={}) => ({start,length:4,numerator:4,denominator:4,...overrides});
const note = (beat, duration, midi, attributes={}) => ({beat,duration,midi,...attributes});
const makeScore = (measures, notes, extras={}) => ({title:'Eigen proefstuk',tempo:120,measures,
  parts:[{id:'g',name:'Gitaar',instrument:'guitar',notes}],...extras});
const hz=midi=>440*2**((midi-69)/12);
const rate=48000;

test('a single practice passage can last longer than ten minutes',()=>{
  const measures=Array.from({length:160},(_,i)=>bar(i*4));
  const score=makeScore(measures,measures.map(({start})=>note(start,1,60)));
  const plan=planPractice(score,{bpm:60,lastMeasure:160});
  assert.equal(plan.duration,640);
  assert.equal(plan.notes.length,160);
  assert.equal(practicePosition(plan,620).measure,156);
});

test('finite large repeat counts and unbounded practice retain just one round of events',()=>{
  const score=makeScore([bar(0),bar(4)],[note(0,1,60),note(4,1,64)]);
  const options={lastMeasure:2,bpm:60,countInBars:1};
  const finite=planPractice(score,{...options,loops:1000000});
  const unbounded=planPractice(score,{...options,loops:null});
  assert.equal(finite.duration,8000000);
  assert.equal(unbounded.duration,Infinity);
  for(const plan of [finite,unbounded]){
    assert.equal(plan.cycleDuration,8);
    assert.equal(plan.countInDuration,4);
    assert.deepEqual(plan.bars.map(({measure,time,loop})=>[measure,time,loop]),[[1,0,1],[2,4,1]]);
    assert.equal(plan.clicks.length,8);
    assert.equal(plan.notes.length,2);
    assert.equal(plan.cues.length,2);
  }
  assert.equal(unbounded.loops,null);
  assert.throws(()=>planPractice(score,{loops:0}));
  assert.throws(()=>planPractice(score,{loops:1.5}));
  assert.throws(()=>planPractice(score,{loops:Number.MAX_SAFE_INTEGER+1}));
});

test('grading a compact finite plan assesses every round in original order',()=>{
  const score=makeScore([bar(0),bar(4)],[note(0,1,60),note(4,1,64)]);
  const options={loops:3,lastMeasure:2};
  const expanded=planPractice(score,options);
  const compact=planPractice(score,{...options,streamRepeats:true});
  const onsets=expanded.cues.map(({time,midi})=>({time:time+.04,midi,confidence:.96}));
  const assessed=gradePractice(compact,onsets);
  assert.equal(assessed.matched,6);
  assert.deepEqual(assessed.results.map(({loop})=>loop),[1,1,2,2,3,3]);
  assert.deepEqual(assessed,gradePractice(expanded,onsets));
});

const longPracticeProject=process.env.GC_LONG_PRACTICE_PROJECT;
test('Did you mean it supports ten 200 BPM rounds with all four parts',{skip:!longPracticeProject},async()=>{
  const project=parseProject(await readFile(longPracticeProject));
  const active=arrangeScore(project.score,project.partId,project.settings);
  const parts=project.score.parts.map(part=>{
    const arranged=part.id===project.partId?active:arrangeScore(project.score,part.id,project.partStates?.[part.id]?.settings);
    const {measures,performanceOrder,tempo,tempoMap,rhythmUnknown}=arranged.score;
    return {...arranged.part,measures,performanceOrder,tempo,tempoMap,rhythmUnknown};
  });
  const plan=planPractice({...active.score,parts},{partId:project.partId,scope:'all',bpm:200,firstMeasure:1,lastMeasure:46,loops:10,streamRepeats:true});
  assert.equal(plan.tracks.length,4);
  assert.equal(plan.bars.length,78);
  assert.equal(plan.notes.length,1680);
  assert.ok(Math.abs(plan.cycleDuration-93.3)<1e-8);
  assert.ok(Math.abs(plan.duration-933)<1e-8);
});

test('play from a written offbeat through later performed repeats, with all instrument attacks aligned',()=>{
  const measures=[bar(0,{repeatStart:true}),bar(4,{repeatEnd:2}),bar(8)];
  const score=makeScore(measures,[note(0,1,60),note(5.5,.5,64),note(8,1,67)]);
  score.parts.push({id:'bass',instrument:'bass',notes:[note(5,1,43),note(8,1,45)]});
  const plan=planPractice(score,{scope:'all',beatRange:{start:5.5,tail:true}});
  assert.deepEqual(plan.bars.map(entry=>entry.measure),[2,1,2,3]);
  assert.equal(plan.bars[0].length,2.5);
  assert.deepEqual(plan.notes.filter(event=>event.time===0).map(event=>event.partId),['g','bass']);
  assert.equal(plan.clicks[0].time,.25);
  assert.equal(plan.clicks[0].pulse,3);
  assert.equal(practicePosition(plan,0).beat,1.5);
});

test('loop an exact sub-measure selection and preserve ramp time, harmony and the written metronome grid',()=>{
  const score=makeScore([bar(0),bar(4)],[note(1.5,1,60),note(2.75,1,65),note(4,1,67)],
    {tempoMap:[{beat:0,bpm:120},{beat:4,bpm:180,transition:'linear'}]});
  score.parts[0].chords=[{beat:0,symbol:'C'},{beat:2.75,symbol:'F'},{beat:4,symbol:'G'}];
  const plan=planPractice(score,{beatRange:{start:1.5,end:3.5},loops:2});
  assert.equal(plan.bars[0].length,2);
  assert.deepEqual(plan.bars.map(row=>row.measure),[1,1]);
  assert.deepEqual(plan.notes.map(event=>event.midi),[60,65,60,65]);
  assert.deepEqual(plan.clicks.map(event=>event.pulse),[3,4,3,4]);
  assert.ok(Math.abs(plan.duration-8*Math.log(172.5/142.5))<1e-9);
  assert.deepEqual(practiceHarmonyAt(plan,0),{current:'C',next:'F'});
  assert.equal(practicePosition(plan,plan.bars[1].time).beat,1.5);
});

// Decaying plucked notes with independent phases and quieter harmonics.
function signal(hits,{length=.16,noise=0,level=.25}={}) {
  let seed=736;
  return Float32Array.from({length:Math.round(length*rate)},(_,index)=>{
    const time=index/rate;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const background=noise*(seed/2**32*2-1);
    return background+hits.reduce((sum,{at,midi})=>{
      const delay=time-at;
      if(delay<0||delay>.21)return sum;
      return sum+midi.reduce((chord,pitch,string)=>{
        const phase=2*Math.PI*hz(pitch)*delay+.13*string;
        return chord+level*Math.min(1,delay/.003)*Math.exp(-delay*4)*
          (Math.sin(phase)+.32*Math.sin(2*phase)+.15*Math.sin(3*phase))/Math.sqrt(midi.length);
      },0);
    },0);
  });
}

test('tempo changes, selected loops, volta and metronome share one performed clock',()=>{
  const measures=[bar(0,{repeatStart:true}),bar(4,{repeatEnd:2,volta:1}),bar(8,{volta:2}),bar(12)];
  const score=makeScore(measures,[note(0,1,64),note(4,2,62),note(8,1,60),note(12,1,59)],{tempoMap:[{beat:5,bpm:60}]});
  const baseline=structuredClone(score);
  assert.deepEqual(performedPracticeMeasures(measures),[0,1,0,2,3]);
  const plan=planPractice(score,{bpm:60,loops:2,lastMeasure:3});
  assert.deepEqual(plan.bars.map(({measure,time,duration,loop})=>[measure,time,duration,loop]),
    [[1,0,4,1],[2,4,7,1],[1,11,4,1],[3,15,4,1],[1,19,4,2],[2,23,7,2],[1,30,4,2],[3,34,4,2]]);
  assert.deepEqual(plan.clicks.slice(4,8).map(pulse=>pulse.time),[4,5,7,9]);
  assert.deepEqual(plan.cues.map(cue=>cue.time),[0,4,11,15,19,23,30,34]);
  assert.deepEqual(plan.notes.map(cue=>cue.time),plan.cues.map(cue=>cue.time));
  assert.equal(plan.duration,38);
  assert.deepEqual(practicePosition(plan,8),{time:8,duration:38,visitIndex:1,measure:2,beat:2.5,length:4,loop:1,pulse:3,pulseCount:4,pulseLength:1,pulsePhase:.5});
  assert.equal(practicePosition(plan,38),null);
  const edited=planPractice(score,{firstMeasure:3,lastMeasure:4,bpm:80,tempoEdits:[{measure:4,bpm:120}]});
  assert.deepEqual(edited.bars.map(({measure,time,duration})=>[measure,time,duration]),[[3,0,3],[4,3,2]]);
  assert.deepEqual(score,baseline);
});

test('practice harmony follows backward repeats and written context on a skipped ending',()=>{
  const measures=[bar(0,{repeatStart:true}),bar(4,{repeatEnd:2,volta:1}),bar(8,{volta:2})];
  const score=makeScore(measures,[note(0,1,64),note(4,1,62),note(8,1,60)]);
  score.parts[0].chords=[{beat:9,symbol:'F'},{beat:5,symbol:'G7'},{beat:1,symbol:'C'}];
  const plan=planPractice(score,{lastMeasure:3});
  assert.deepEqual(plan.bars.map(visit=>visit.measure),[1,2,1,3]);
  assert.deepEqual(plan.harmony,[{time:.5,symbol:'C'},{time:2.5,symbol:'G7'},{time:4,symbol:''},
    {time:4.5,symbol:'C'},{time:6,symbol:'G7'},{time:6.5,symbol:'F'}]);
  assert.deepEqual(practiceHarmonyAt(plan,3.75),{current:'G7',next:'C'});
  assert.deepEqual(practiceHarmonyAt(plan,4),{current:'',next:'C'});
  assert.equal(practicePosition(plan,4).visitIndex,2);
  assert.deepEqual(practiceHarmonyAt(plan,6),{current:'G7',next:'F'});
});

test('practice harmony begins with the written chord held into the selection and restarts it on each loop',()=>{
  const score=makeScore([bar(0),bar(4),bar(8)],[note(4,1,62)]);
  score.parts[0].chords=[{beat:2,symbol:'C'},{beat:6,symbol:'Dm'},{beat:8,symbol:'G7'}];
  const plan=planPractice(score,{firstMeasure:2,lastMeasure:2,loops:2,countInBars:1});
  assert.equal(practicePosition(plan,-.25).visitIndex,-1);
  assert.deepEqual(practiceHarmonyAt(plan,-.25),{current:'',next:'C'});
  assert.deepEqual(practiceHarmonyAt(plan,0),{current:'C',next:'Dm'});
  assert.deepEqual(practiceHarmonyAt(plan,1),{current:'Dm',next:'C'});
  assert.deepEqual(practiceHarmonyAt(plan,2),{current:'C',next:'Dm'});
  assert.deepEqual(practiceHarmonyAt(plan,3.9),{current:'Dm',next:''});
  assert.deepEqual(practiceHarmonyAt(plan,4),{current:'',next:''});
  assert.equal(practicePosition(plan,2).visitIndex,1);
});

test('practice harmony uses the tempo clock and omits the chord exactly on Fine on the return visit',()=>{
  const score=makeScore([bar(0,{fine:true,fineOffset:2.5}),bar(4,{daCapo:'fine'})],
    [note(0,4,60),note(4,4,64)],{tempoMap:[{beat:1,bpm:60}]});
  score.parts[0].chords=[{beat:0,symbol:'C'},{beat:2.5,symbol:'F'},{beat:3,symbol:'G7'},{beat:4,symbol:'Em'}];
  const plan=planPractice(score,{lastMeasure:2});
  assert.deepEqual(plan.harmony,[{time:0,symbol:'C'},{time:2,symbol:'F'},{time:2.5,symbol:'G7'},
    {time:3.5,symbol:'Em'},{time:7.5,symbol:'C'}]);
  assert.equal(plan.duration,9.5);
  assert.deepEqual(practiceHarmonyAt(plan,1.99),{current:'C',next:'F'});
  assert.deepEqual(practiceHarmonyAt(plan,7.49),{current:'Em',next:'C'});
  assert.deepEqual(practiceHarmonyAt(plan,9.49),{current:'C',next:''});
});

test('ensemble chord guidance uses the chosen part and accepts written labels without changing sound',()=>{
  const score=makeScore([bar(0)],[note(0,1,60)]);
  score.parts[0].chords=[{beat:0,symbol:'C'}];
  score.parts.push({id:'sax',name:'Saxofoon',instrument:'other',program:65,notes:[note(0,1,67)],chords:[{beat:0,symbol:'G7'}]});
  const options={partId:'sax',scope:'all'};
  const normal=planPractice(score,options);
  const written=planPractice(score,{...options,harmonyPart:{chords:[{beat:0,symbol:'E7'}]}});
  assert.deepEqual(practiceHarmonyAt(normal,0),{current:'G7',next:''});
  assert.deepEqual(practiceHarmonyAt(written,0),{current:'E7',next:''});
  assert.deepEqual(written.notes,normal.notes);
  const blank=planPractice(score,{...options,harmonyPart:{chords:[]}});
  assert.deepEqual(practiceHarmonyAt(blank,0),{current:'',next:''});
});

test('let ring sustains only the known string to the next strike or musical boundary',()=>{
  const ring={articulations:['let-ring']};
  const measures=[bar(0,{repeatStart:true}),bar(4,{repeatEnd:2}),bar(8)];
  const written=[note(0,.5,64,{string:1,expression:ring}),note(1,.5,59,{string:2}),note(2,.5,67,{string:1}),
    note(3,.5,72,{expression:ring}),note(7,.25,67,{string:1,expression:ring}),
    note(8,.25,55,{string:3,expression:ring}),note(11,.25,69,{string:1,expression:ring})];
  const score=makeScore(measures,written);
  const settings={loops:2,lastMeasure:3};
  const plan=planPractice(score,settings);
  const plain=planPractice(makeScore(measures,written.map(({expression,...value})=>value)),settings);
  assert.deepEqual(plan.cues,plain.cues);
  assert.deepEqual(plan.clicks,plain.clicks);
  assert.deepEqual(plan.notes.map(item=>item.duration),plain.notes.map(item=>item.duration));
  assert.deepEqual(plan.playbackNotes.map(item=>item.time),plain.notes.map(item=>item.time));
  assert.deepEqual(plan.playbackNotes.slice(0,5).map(item=>item.duration),[1,.25,.25,.25,.5]);
  assert.equal(plan.playbackNotes.find(item=>item.midi===55).duration,1.625);
  assert.equal(plan.playbackNotes.find(item=>item.midi===69).duration,.5);
  assert.equal(plan.playbackNotes.filter(item=>item.measure===2)[1].duration,2);
  assert.deepEqual(performedScoreTiming(score,'g').notes.map(item=>item.duration),
    performedScoreTiming(makeScore(measures,written.map(({expression,...value})=>value)),'g').notes.map(item=>item.duration));
});

test('nested repeat endings retain each repeat’s own pass',()=>{
  const plain=[{repeatStart:true},{repeatStart:true},{repeatEnd:2},{volta:[1]},{volta:[1],repeatEnd:2},{volta:[2]},{}];
  const numbered=[{repeatStart:true},{repeatStart:true},{repeatEnd:2,volta:[1]},{volta:[2]},
    {volta:[1],repeatEnd:2},{volta:[2]},{}];
  for(const [form,expected] of [
    [plain,[1,2,3,2,3,4,5,1,2,3,2,3,6,7]],
    [numbered,[1,2,3,2,4,5,1,2,3,2,4,6,7]],
  ]){
    const measures=form.map((marks,index)=>bar(index*4,marks));
    const notes=measures.map(({start},index)=>note(start,.5,60+index));
    const plan=planPractice(makeScore(measures,notes),{lastMeasure:measures.length});
    assert.deepEqual(plan.bars.map(item=>item.measure),expected);
    assert.deepEqual(plan.notes.map(item=>item.midi),expected.map(measure=>59+measure));
  }
});

test('Big Butter performs the confirmed repeat and takes To Coda after the complete second measure 28',()=>{
  const source=verifiedPdfTranscription({},'4660d2d8ef81871edf4e37c25cc84777cac7ad790a3e6433ca6c09e10b41e089',[]);
  const before=structuredClone(source);
  const arrangement=arrangeScore(source,source.parts[0].id);
  const expected=[...Array.from({length:32},(_,i)=>i+1),...Array.from({length:28},(_,i)=>i+1),33,34,35,36];
  assert.deepEqual(performedPracticeMeasures(arrangement.score.measures).map(index=>index+1),expected);
  const performed=performedScoreTiming(arrangement.score);
  assert.equal(performed.bars.length,64);
  assert.equal(performed.beatLength,256);
  assert.deepEqual(performed.bars.map(item=>item.measure),expected);
  assert.equal(performed.bars[59].measure,28);
  assert.equal(performed.bars[59].beat,236);
  assert.equal(performed.bars[60].measure,33);
  assert.equal(performed.bars[60].beat,240);
  const plan=planPractice(arrangement.score,{lastMeasure:36,bpm:120});
  assert.deepEqual(plan.bars.map(item=>item.measure),expected);
  assert.equal(plan.duration,128);
  assert.equal(plan.bars[59].duration,2);
  assert.equal(plan.bars[60].time,120);
  assert.equal(plan.bars.filter(item=>item.measure===29).length,1);
  assert.deepEqual(source,before);
});

test('coda navigation waits for nested repeat second passes and skips no played note',()=>{
  const form=[{repeatStart:true},{repeatStart:true},{toCoda:true},{repeatEnd:2},{},{repeatEnd:2},{coda:true},{}];
  const measures=form.map((marks,index)=>bar(index*4,marks));
  const expected=[1,2,3,4,2,3,4,5,6,1,2,3,4,2,3,7,8];
  const score=makeScore(measures,measures.map(({start},index)=>note(start,4,60+index)));
  const plan=planPractice(score,{lastMeasure:8});
  assert.deepEqual(plan.bars.map(item=>item.measure),expected);
  assert.deepEqual(plan.notes.map(item=>[item.midi,item.duration]),expected.map(measure=>[59+measure,2]));
  assert.equal(plan.duration,expected.length*2);
});

test('To Coda uses the standard second passage even when the repeat requests more rounds',()=>{
  const form=[{repeatStart:true},{toCoda:true},{repeatEnd:3},{coda:true}];
  assert.deepEqual(performedPracticeMeasures(form),[0,1,2,0,1,3]);
  const nested=[{repeatStart:true},{repeatStart:true},{toCoda:true},{repeatEnd:3},{},{repeatEnd:3},{coda:true},{}];
  assert.deepEqual(performedPracticeMeasures(nested),[0,1,2,3,1,2,3,1,2,3,4,5,0,1,2,3,1,2,6,7]);
});

test('To Coda on an excluded ending does not jump and an unpaired route stays linear',()=>{
  const endings=[{repeatStart:true},{toCoda:true,volta:[1]},{repeatEnd:2,volta:[1]},{volta:[2]},{coda:true}];
  assert.deepEqual(performedPracticeMeasures(endings),[0,1,2,0,3,4]);
  assert.deepEqual(performedPracticeMeasures([{toCoda:true},{},{coda:true}]),[0,1,2]);
  assert.deepEqual(performedPracticeMeasures([{toCoda:true},{repeatEnd:2}]),[0,1,0,1]);
  // Backward repeats without a printed opening retain the existing implied start.
  assert.deepEqual(performedPracticeMeasures([{toCoda:true},{repeatEnd:2},{coda:true}]),[0,1,0,2]);
});

test('unrouted coda markings remain linear and only active ambiguous jumps are reported',()=>{
  assert.deepEqual(performedPracticeMeasures([{toCoda:true},{coda:true},{coda:true}]),[0,1,2]);
  assert.deepEqual(performedPracticeMeasures([{toCoda:true},{toCoda:true},{coda:true}]),[0,1,2]);
  assert.deepEqual(performedPracticeMeasures([{coda:true},{toCoda:true}]),[0,1]);
  assert.deepEqual(performedPracticeMeasures([{repeatEnd:2},{toCoda:true},{coda:true},{coda:true}]),[0,0,1,2,3]);
  assert.throws(()=>performedPracticeMeasures([{repeatStart:true,toCoda:true},{repeatEnd:2},{coda:true},{coda:true}]),/niet eenduidig/);
  assert.throws(()=>performedPracticeMeasures([{repeatStart:true,toCoda:true},{repeatEnd:2,toCoda:true},{coda:true}]),/niet eenduidig/);
  assert.throws(()=>performedPracticeMeasures([{repeatStart:true,coda:true},{repeatEnd:2,toCoda:true}]),/na de verwijzing/);
});

test('compound meter subdivision and ties preserve played durations and attack count',()=>{
  const score=makeScore([bar(0,{length:3,numerator:6,denominator:8}),bar(3,{length:2,numerator:2})],
    [note(0,1,64,{tieStart:true,string:1}),note(1,1,64,{tieEnd:true,string:1}),note(2,2,67,{string:1}),note(4,1,65)]);
  const plan=planPractice(score);
  assert.deepEqual(plan.clicks.slice(0,6).map(pulse=>pulse.time),[0,.25,.5,.75,1,1.25]);
  assert.deepEqual(plan.notes.map(({time,duration,midi})=>[time,duration,midi]),[[0,1,64],[1,1,67],[2,.5,65]]);
  assert.deepEqual(plan.cues.map(cue=>cue.midi[0]),[64,67,65]);
  const excerpt=planPractice(score,{firstMeasure:2});
  assert.deepEqual(excerpt.notes.map(item=>[item.time,item.midi]),[[0,67],[.5,65]]);
  assert.deepEqual(excerpt.cues.map(item=>item.midi[0]),[65]);
});

test('untimed tablature starts with free pulse and uses exact manual TAB attack count',()=>{
  const score=makeScore([bar(0)],[note(0,1,48),note(0,1,52),note(0,1,55),note(1,1,64),note(2,1,62)],{rhythmUnknown:true});
  assert.equal(planPractice(score).mode,'metronome');
  assert.equal(planPractice(score).cues.length,0);
  assert.throws(()=>planPractice(score,{mode:'score'}),/geen betrouwbaar ritme/);
  assert.throws(()=>planPractice(score,{mode:'manual',manualHits:[0,1]}),/3 TAB-aanslagen/);
  assert.throws(()=>readManualHits('3 2'),/oplopend/);
  const plan=planPractice(score,{mode:'manual',manualHits:{1:readManualHits('1 2.5 4')}});
  assert.deepEqual(plan.cues.map(({time,midi})=>[time,midi]),[[0,[48,52,55]],[.75,[64]],[1.5,[62]]]);
  assert.deepEqual(plan.notes.slice(-2).map(row=>row.duration),[.75,.5]);
});

test('a manual rhythm works without indexing the original notes in a densely transcribed measure',()=>{
  const notes=Array.from({length:24001},(_,index)=>note(index/10000,.0001,64));
  const score=makeScore([bar(0)],notes);
  const plan=planPractice(score,{mode:'manual',manualHits:[0,2]});
  assert.deepEqual(plan.cues.map(cue=>[cue.time,cue.kind,cue.midi]),[[0,'rhythm',[]],[1,'rhythm',[]]]);
  assert.equal(plan.notes.length,0);
});

test('a short practice excerpt works inside a source above the played-note limit',()=>{
  const measures=Array.from({length:1000},(_,index)=>bar(index*4));
  const notes=measures.flatMap(({start})=>Array.from({length:30},(_,index)=>note(start+index*.125,.125,60+index%6)));
  notes.push(note(1999.75,.5,80));
  const plan=planPractice(makeScore(measures,notes),{firstMeasure:501,lastMeasure:501});
  assert.deepEqual(plan.bars.map(({measure})=>measure),[501]);
  assert.equal(plan.duration,2);
  assert.equal(plan.cues.length,30);
  assert.equal(plan.notes.length,31);
  assert.equal(plan.notes.find(note=>note.midi===80).duration,.125);
  assert.ok(plan.cues.every(cue=>!cue.midi.includes(80)));
});

test('actual chord and tab imports carry through arrangement to the practice plan',()=>{
  const chords=parseChordText('{title: Oefening}\n{tempo: 100}\n|: C | Am | G7 :|');
  const arranged=arrangeScore(chords,chords.parts[0].id,{mode:'accompaniment'});
  const loop=planPractice(arranged.score,{partId:arranged.part.id,bpm:80,loops:2});
  assert.deepEqual(loop.bars.map(({measure})=>measure),[1,2,3,1,2,3,1,2,3,1,2,3]);
  assert.equal(loop.cues.length,12);
  assert.equal(loop.duration,36);

  const tab=parseAsciiTab('e|0---3|\nB|1----|\nG|0----|\nD|2----|\nA|3----|\nE|-----|');
  const guitar=arrangeScore(tab,tab.parts[0].id,{mode:'original'});
  assert.equal(planPractice(guitar.score).mode,'metronome');
  const manual=planPractice(guitar.score,{mode:'manual',manualHits:[0,2]});
  assert.deepEqual(manual.cues.map(cue=>cue.midi),[[48,52,55,60,64],[67]]);
});

test('separates clean acoustic-style chord qualities, low guitar and strong noise',()=>{
  for(const midi of [[40],[48,52,55,60,64],[45,52,57,61,64],[45,52,57,60,64]]){
    const heard=analyzeFrame(signal([{at:0,midi}],{noise:.011}),rate);
    assert.deepEqual(heard.midi,midi);
    assert.ok(heard.confidence>=.8);
  }
  assert.equal(analyzeFrame(signal([],{noise:.22}),rate).reason,'ruis-of-onduidelijke-tonen');
  assert.equal(analyzeFrame(signal([]),rate).reason,'zacht-of-stil');
  assert.equal(analyzeFrame(new Float32Array(8192).fill(1),rate).reason,'overstuurd');
});

test('measured audio attacks keep timing, accept another chord grip and flag major versus minor',()=>{
  const score=makeScore([bar(0)],[note(0,.65,45),note(0,.65,49),note(0,.65,52),note(1,.5,64),note(2,.65,45),note(2,.65,49),note(2,.65,52)]);
  const plan=planPractice(score);
  const stream=signal([{at:.38,midi:[52,57,61,64]},{at:.88,midi:[64]},{at:1.45,midi:[45,52,57,60,64]}],{length:2.3,noise:.001});
  const window=8192,monitor=new PracticeAttackMonitor(),observations=[];
  for(let offset=window;offset<=stream.length;offset+=Math.round(rate*.013)){
    const result=monitor.ingest(stream.subarray(offset-window,offset),rate,offset/rate-.34);
    if(result)observations.push(result);
  }
  const outcome=gradePractice(plan,observations,{latencyMs:40});
  assert.deepEqual(outcome.results.map(row=>row.status),['matched','matched','different']);
  assert.ok(Math.abs(outcome.results[0].timingMs)<16);
  assert.ok(outcome.results[2].timingMs>55);
  assert.deepEqual(outcome.issues,[{measure:1,early:0,late:1,different:1,missed:0}]);
  assert.equal(gradePractice(plan,observations,{signalUncertain:true}).uncertain,3);
  assert.equal(gradePractice(plan,[]).uncertain,3);
  assert.equal(gradePractice(plan,[{time:0,midi:[45,52],confidence:.9}]).results[0].status,'uncertain');
  const attempt=recordAttempt(plan,outcome);
  assert.equal('results' in attempt,false);
  assert.equal(summarizeAttempts([attempt]).suggestion,null);
  const comparison=summarizeAttempts([attempt,{...attempt,bpm:96}],{partId:'g',firstMeasure:1,lastMeasure:1});
  assert.equal(comparison.suggestion.measure,1);
  assert.equal(comparison.suggestion.bpm,82);
  assert.deepEqual(comparison.byTempo.map(row=>row.bpm),[96,120]);
});

test('microphone permission is explicit and a late stream after stopping is released',async()=>{
  const previousAudio=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
  const previousNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  const openContexts=[];
  const audioParameter=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}});
  class MockContext {
    constructor(){this.currentTime=0;this.sampleRate=48000;this.state='suspended';this.destination={};openContexts.push(this);}
    async resume(){this.state='running';}
    async close(){this.state='closed';}
    createGain(){return {gain:audioParameter(),connect(){},disconnect(){}};}
    createOscillator(){return {frequency:audioParameter(),connect(){},disconnect(){},start(){},stop(){}};}
    createBuffer(channels,length,sampleRate){const data=new Float32Array(length);return {sampleRate,getChannelData(){return data;}};}
    createBufferSource(){return {connect(){},disconnect(){},start(){},stop(){}};}
  }
  const session=new PracticeSession({instrumentFactory:async()=>({schedule(){},stop(){}})});
  let requested=0,resolveInput,stopped=0;
  try {
    Object.defineProperty(globalThis,'AudioContext',{value:MockContext,configurable:true});
    Object.defineProperty(globalThis,'navigator',{value:{mediaDevices:{getUserMedia(constraints){
      requested++;
      assert.equal(constraints.video,false);
      return new Promise(resolve=>{resolveInput=resolve;});
    }}},configurable:true});
    const plan=planPractice(makeScore([bar(0)],[note(0,1,64)]));
    assert.equal(await session.start(plan),true);
    assert.equal(requested,0);
    session.stop();
    const pending=session.start(plan,{listen:true});
    assert.equal(requested,1);
    session.stop();
    resolveInput({getTracks:()=>[{stop(){stopped++;}}]});
    assert.equal(await pending,false);
    assert.equal(stopped,1);
    assert.ok(openContexts.every(context=>context.state==='closed'));
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{
      async getUserMedia(){throw new DOMException('Denied','NotAllowedError');},
    }}});
    const status=[];
    assert.equal(await session.start(plan,{listen:true,onMicrophone:value=>status.push(value)}),true);
    assert.deepEqual(status,['denied']);
    session.stop();
    await assert.rejects(session.start(plan,{listen:true}),/Microfoontoegang is geweigerd/);
  } finally {
    session.stop();
    for(const [name,property] of [['AudioContext',previousAudio],['navigator',previousNavigator]]) {
      if(property)Object.defineProperty(globalThis,name,property);else delete globalThis[name];
    }
  }
});
