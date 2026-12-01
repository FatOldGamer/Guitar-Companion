import test from 'node:test';
import assert from 'node:assert/strict';
import {arrangeScore} from '../src/arrangement.mjs';
import {performedScoreTiming,planPractice} from '../src/practice.mjs';
import {scoreToXml,scoreToMidi} from '../src/export.mjs';
import {parseMusicXml,parseMidi} from '../src/sources.mjs';

const source = () => ({
  title:'Bewerkbare uitvoeringsroute',key:'C',tempo:120,performanceOrder:[1,2,1,2,3,4],
  measures:Array.from({length:4},(_,index)=>({
    start:index*4,length:4,numerator:4,denominator:4,label:String(index+1),
    ...(index === 0 ? {repeatStart:true} : index === 1 ? {repeatEnd:2} : {}),
  })),
  parts:[{id:'g',name:'Gitaar',instrument:'guitar',tuning:[40,45,50,55,59,64],
    notes:Array.from({length:4},(_,index)=>({beat:index*4,duration:4,midi:60+index})),chords:[]}],
});
const visits = score => performedScoreTiming(score).bars.map(bar=>bar.measure);
const pitches = score => performedScoreTiming(score).notes.map(note=>[note.beat,note.duration,note.midi]);

test('changing or clearing a repeat sign replaces a reviewed route with the edited musical form',()=>{
  for(const [edit,expected] of [
    [{measure:1,repeatEnd:0},[1,2,3,4]],
    [{measure:1,repeatEnd:3},[1,2,1,2,1,2,3,4]],
    [{measure:1,repeatStart:true},[1,2,2,3,4]],
  ]){
    const original=source(),before=structuredClone(original);
    const {score,warnings}=arrangeScore(original,'g',{measureOverrides:[edit]});
    assert.equal(Object.hasOwn(score,'performanceOrder'),false);
    assert.match(warnings.join(' '),/route.*gewijzigde.*Controleer/);
    assert.deepEqual(visits(score),expected);
    assert.deepEqual(planPractice(score).bars.map(bar=>bar.measure),expected);
    assert.deepEqual(original,before,'De bevestigde bronroute blijft beschikbaar in de originele partituur.');
  }
});

test('labels, ending appearance, barlines and identical repeat values retain the reviewed route',()=>{
  const original=source();
  original.measures[0].volta=[1,2];
  const before=structuredClone(original);
  for(const edits of [
    [{measure:0,text:'Break',sectionLetter:'A',sectionName:'Intro'}],
    [{measure:0,beginBarline:'double',endBarline:'final',endingText:'Alleen op aanwijzing'}],
    [{measure:0,repeatStart:true,volta:[2,1]},{measure:1,repeatEnd:2}],
    [{measure:2,coda:false,toCoda:false,repeatStart:false,repeatEnd:0,volta:[]}],
  ]){
    const arranged=arrangeScore(original,'g',{measureOverrides:edits});
    assert.deepEqual(arranged.score.performanceOrder,original.performanceOrder);
    assert.equal(arranged.warnings.some(warning=>warning.includes('gewijzigde herhalings-')),false);
    assert.deepEqual(visits(arranged.score),original.performanceOrder);
    assert.deepEqual(original,before);
  }
  original.measures[1].repeatEnd=true;
  assert.deepEqual(arrangeScore(original,'g',{measureOverrides:[{measure:1,repeatEnd:2}]}).score.performanceOrder,original.performanceOrder);
});

test('numbered endings and coda changes invalidate only an explicit route over changed signs',()=>{
  const original=source(),before=structuredClone(original);
  const ending=arrangeScore(original,'g',{measureOverrides:[{measure:1,volta:[1]},{measure:2,volta:[2]}]}).score;
  assert.equal(Object.hasOwn(ending,'performanceOrder'),false);
  assert.deepEqual(visits(ending),[1,2,1,3,4]);
  for(const edit of [{measure:2,coda:true},{measure:1,toCoda:true}]){
    const arranged=arrangeScore(original,'g',{measureOverrides:[edit]}).score;
    assert.equal(Object.hasOwn(arranged,'performanceOrder'),false);
  }
  const coda=arrangeScore(original,'g',{measureOverrides:[{measure:0,toCoda:true},{measure:3,coda:true}]}).score;
  assert.deepEqual(visits(coda),[1,2,1,4]);
  const ordinary=source();
  delete ordinary.performanceOrder;
  const arranged=arrangeScore(ordinary,'g',{measureOverrides:[{measure:1,repeatEnd:3}]});
  assert.equal(arranged.warnings.some(warning=>warning.includes('gewijzigde herhalings-')),false);
  assert.deepEqual(original,before);
});

test('edited repeat playback, MusicXML and MIDI use the same new route',async()=>{
  for(const edits of [[{measure:1,repeatEnd:0}],[{measure:1,repeatEnd:3}],[{measure:0,toCoda:true},{measure:3,coda:true}]]){
    const arranged=arrangeScore(source(),'g',{measureOverrides:edits}).score;
    const xml=new TextDecoder().decode(scoreToXml(arranged));
    assert.doesNotMatch(xml,/guitarist-companion-performance-order/);
    const restored=await parseMusicXml(xml);
    assert.deepEqual(visits(restored),visits(arranged));
    assert.deepEqual(pitches(restored),pitches(arranged));
    const midi=await parseMidi(scoreToMidi(arranged));
    const notes=midi.parts.find(part=>part.notes.length).notes;
    assert.deepEqual(notes.map(note=>[note.beat,note.duration,note.midi]),pitches(arranged));
    assert.equal(planPractice(arranged).duration,performedScoreTiming(arranged).beatLength/2);
  }
});
