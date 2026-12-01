import test from 'node:test';
import assert from 'node:assert/strict';
import { performedPracticeMeasures, performedScoreTiming, planPractice, practicePosition } from '../src/practice.mjs';
import { scoreToXml, scoreToMidi } from '../src/export.mjs';
import { parseMusicXml, parseMidi } from '../src/sources.mjs';
import { projectBytes, parseProject } from '../src/project.mjs';
import { fineLabel, isNavigationLabel, navigationLabel, parseNavigationWords, toCodaLabel } from '../src/navigation.mjs';

const bar=(index,marks={})=>({start:index*4,length:4,numerator:4,denominator:4,label:String(index+1),...marks});
const source=form=>({title:'Routecontrole',key:'C',tempo:120,measures:form.map((marks,index)=>bar(index,marks)),
  parts:[{id:'g',name:'Gitaar',instrument:'guitar',tuning:[40,45,50,55,59,64],notes:form.map((_,index)=>({beat:index*4,duration:4,midi:60+index})),chords:[]}],warnings:[]});
const decode=bytes=>new TextDecoder().decode(bytes);
const pitches=notes=>notes.map(({beat,duration,midi})=>[beat,duration,midi]);

test('D.C. al Fine plays complete measures then returns once and stops at the printed Fine',()=>{
  const form=[{},{fine:true},{daCapo:'fine'},{}];
  assert.deepEqual(performedPracticeMeasures(form),[0,1,2,0,1]);
  const score=source(form),before=structuredClone(score);
  assert.deepEqual(performedScoreTiming(score).bars.map(bar=>bar.measure),[1,2,3,1,2]);
  assert.deepEqual(planPractice(score,{lastMeasure:4}).notes.map(note=>[note.midi,note.duration]),[[60,2],[61,2],[62,2],[60,2],[61,2]]);
  assert.deepEqual(score,before);
});

test('a mid-bar Fine preserves the first pass and stops the return visits, notes, clicks and MIDI',async()=>{
  const score=source([{segno:true},{fine:true,fineOffset:3,dalSegno:'fine'}]);
  score.parts[0].notes=[
    {beat:0,duration:4,midi:53,tieStart:true},
    {beat:4,duration:3,midi:53,tieEnd:true},
    {beat:7,duration:1,midi:60},
    {beat:7.5,duration:.25,midi:55}
  ];
  const timing=performedScoreTiming(score);
  assert.deepEqual(timing.bars.map(({measure,length})=>[measure,length]),[[1,4],[2,4],[1,4],[2,3]]);
  assert.deepEqual(pitches(timing.notes),[[0,7,53],[7,1,60],[7.5,.25,55],[8,7,53]]);
  assert.equal(timing.beatLength,15);
  const practice=planPractice(score,{lastMeasure:2});
  assert.deepEqual(practice.clicks.filter(click=>click.measure===2).map(click=>click.beat),[0,1,2,3,0,1,2]);
  assert.equal(practice.duration,7.5);
  assert.equal(practicePosition(practice,7.49).length,3);
  assert.equal(practicePosition(practice,7.5),null);
  const midi=await parseMidi(scoreToMidi(score));
  assert.deepEqual(pitches(midi.parts.find(part=>part.notes.length).notes),pitches(timing.notes));
  const xml=decode(scoreToXml(score));
  assert.match(xml,/<offset sound="yes">-9600<\/offset><sound fine="yes"/);
  const restorable=await parseMusicXml(xml);
  assert.equal(restorable.measures[1].length,4);
  assert.equal(restorable.measures[1].fineOffset,3);
  assert.equal(performedScoreTiming(restorable).beatLength,15);
  assert.equal(parseProject(projectBytes(score,'g',{})).score.measures[1].fineOffset,3);
  for(const fineOffset of [0,4.1,NaN]){
    const corrupt=structuredClone(score);
    corrupt.measures[1].fineOffset=fineOffset;
    assert.throws(()=>performedScoreTiming(corrupt),/Plaats Fine/);
  }
});

test('a shared-grid ensemble adopts the exact Fine even when another track is selected',()=>{
  const score=source([{segno:true},{fine:true,fineOffset:2.5,dalSegno:'fine'}]);
  score.parts.push({...structuredClone(score.parts[0]),id:'other',name:'Andere partij',independent:true,
    measures:[bar(0),bar(1)],notes:[{beat:0,duration:4,midi:60},{beat:4,duration:4,midi:61}]});
  const practice=planPractice(score,{partId:'other',scope:'all',lastMeasure:2});
  assert.equal(practice.duration,7.25);
  assert.deepEqual(practice.notes.filter(note=>note.partId==='other').map(note=>note.duration),[2,2,2,1.25]);
});

test('D.S. al Coda ignores an earlier repeated To Coda until the actual return command',()=>{
  const form=[{repeatStart:true},{segno:true},{toCoda:true},{repeatEnd:2},{dalSegno:'coda'},{},{coda:true},{}];
  const expected=[0,1,2,3,0,1,2,3,4,1,2,6,7];
  assert.deepEqual(performedPracticeMeasures(form),expected);
  const score=source(form),played=performedScoreTiming(score);
  assert.deepEqual(played.bars.map(bar=>bar.measure-1),expected);
  assert.equal(played.beatLength,52);
  assert.deepEqual(played.notes.map(note=>[note.midi,note.duration]),expected.map(index=>[60+index,4]));
});

test('repeats after a return are skipped by the explicit default policy and can be opted in',()=>{
  const form=[{repeatStart:true},{repeatEnd:2},{daCapo:'end'}];
  assert.deepEqual(performedPracticeMeasures(form),[0,1,0,1,2,0,1,2]);
  assert.deepEqual(performedPracticeMeasures([{repeatStart:true},{repeatEnd:2,repeatAfterJump:true},{daCapo:'end'}]),[0,1,0,1,2,0,1,0,1,2]);
  assert.deepEqual(performedPracticeMeasures([{repeatStart:true},{repeatEnd:2,volta:[1]},{volta:[2]},{daCapo:'end'}]),[0,1,0,2,3,0,2,3]);
  // An unqualified native D.C. still observes a Fine printed on its return.
  assert.deepEqual(performedPracticeMeasures([{fine:true},{daCapo:'end'},{}]),[0,1,0]);
});

test('named return targets disambiguate signs and malformed active routes are reported',()=>{
  assert.deepEqual(performedPracticeMeasures([{segno:true,segnoId:'A'},{segno:true,segnoId:'B'},{fine:true},{dalSegno:'fine',dalSegnoId:'B'}]),[0,1,2,3,1,2]);
  assert.throws(()=>performedPracticeMeasures([{},{dalSegno:'fine'},{fine:true}]),/segno-route/);
  assert.throws(()=>performedPracticeMeasures([{segno:true},{dalSegno:'fine'}]),/Fine-teken/);
  assert.throws(()=>performedPracticeMeasures([{segno:true},{dalSegno:'coda'}]),/verwijzing en een codadoel/);
  assert.throws(()=>performedPracticeMeasures([{segno:true},{daCapo:'end',dalSegno:'end'}]),/niet tegelijk/);
  assert.throws(()=>performedPracticeMeasures([{daCapo:'later'}]),/Fine of Coda/);
  assert.throws(()=>performedPracticeMeasures([{daCapo:'end'},{daCapo:'end'}]),/Meerdere D.C./);
  assert.throws(()=>performedPracticeMeasures([{segno:true,segnoId:'A'},{fine:true},{dalSegno:'fine',dalSegnoId:'Z'}]),/segno-route/);
});

test('a D.S. jump into a numbered ending never ties a fresh attack to the outgoing note',()=>{
  const score=source([{segno:true,volta:[2],fine:true},{},{dalSegno:'fine'}]);
  score.parts[0].notes=[{beat:0,duration:4,midi:64,tieEnd:true},{beat:4,duration:4,midi:64},{beat:8,duration:4,midi:64,tieStart:true}];
  const played=performedScoreTiming(score);
  assert.deepEqual(played.bars.map(bar=>bar.measure),[2,3,1]);
  assert.deepEqual(pitches(played.notes),[[0,4,64],[4,4,64],[8,4,64]]);
});

test('source navigation labels and native MusicXML sound markers survive project/XML/MIDI roundtrip',async()=>{
  const score=source([{segno:true,segnoId:'S'},{fine:true,fineText:'FINE'},{dalSegno:'fine',dalSegnoId:'S',navigationText:'D.S. AL FINE'},{finalBarline:true}]);
  const xml=decode(scoreToXml(score));
  assert.match(xml,/<segno\/>/);
  assert.match(xml,/<sound segno="S"\/>/);
  assert.match(xml,/<words>FINE<\/words><\/direction-type><sound fine="yes"\/>/);
  assert.match(xml,/<words>D.S. AL FINE<\/words><\/direction-type><sound dalsegno="S"\/>/);
  const measures=[...xml.matchAll(/<measure\b[^>]*>([\s\S]*?)<\/measure>/g)].map(match=>match[1]);
  assert.ok(measures[0].indexOf('<segno/>')<measures[0].indexOf('<note>'));
  for(const [index,marker]of[[1,'fine="yes"'],[2,'dalsegno="S"']])assert.ok(measures[index].lastIndexOf('</note>')<measures[index].indexOf(marker));
  const restored=await parseMusicXml(xml);
  assert.equal(restored.measures[0].segno,true);
  assert.equal(restored.measures[0].segnoId,'S');
  assert.equal(restored.measures[1].fineText,'FINE');
  assert.equal(restored.measures[2].navigationText,'D.S. AL FINE');
  assert.deepEqual(performedPracticeMeasures(restored.measures),[0,1,2,0,1]);
  const reopened=parseProject(projectBytes(score,'g',{}));
  assert.deepEqual(reopened.score.measures,score.measures);
  const midi=await parseMidi(scoreToMidi(score));
  assert.deepEqual(pitches(midi.parts.find(part=>part.notes.length).notes),pitches(performedScoreTiming(score).notes));
});

test('MusicXML declares repeat-after-jump policy and imports bare sound/barline sign variants',async()=>{
  for(const afterJump of [false,true]){
    const score=source([{repeatStart:true},{repeatEnd:2,repeatAfterJump:afterJump},{daCapo:'end'}]);
    const xml=decode(scoreToXml(score));
    assert.match(xml,new RegExp('after-jump="'+(afterJump?'yes':'no')+'"'));
    const restored=await parseMusicXml(xml);
    assert.equal(restored.measures[1].repeatAfterJump,afterJump);
    assert.deepEqual(performedPracticeMeasures(restored.measures),performedPracticeMeasures(score.measures));
  }
  const xml=`<score-partwise><part-list><score-part id="P"><part-name>Guitar</part-name></score-part></part-list><part id="P">
    <measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><barline location="left"><segno/></barline><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note></measure>
    <measure number="2"><note><rest/><duration>4</duration></note><sound fine="yes"/></measure>
    <measure number="3"><note><rest/><duration>4</duration></note><direction><direction-type><words>D.S. al Fine</words></direction-type><sound dalsegno="S"/></direction></measure>
    </part></score-partwise>`;
  const restored=await parseMusicXml(xml);
  assert.equal(restored.measures[0].segno,true);
  assert.equal(restored.measures[1].fine,true);
  assert.deepEqual(performedPracticeMeasures(restored.measures),[0,1,2,0,1]);
});

test('MusicXML preserves repeat-after-jump on the same barline as a numbered ending',async()=>{
  for(const afterJump of [false,true]){
    const score=source([{repeatStart:true},{volta:[1],repeatEnd:2,repeatAfterJump:afterJump},{volta:[2]},{daCapo:'end'}]);
    const xml=decode(scoreToXml(score));
    assert.match(xml,/<ending number="1" type="stop"\/><repeat direction="backward"\/>/);
    assert.match(xml,/<miscellaneous-field name="guitarist-companion-ending-repeats">/);
    assert.doesNotMatch(xml,/<repeat[^>]*(?:times|after-jump)=/);
    const restored=await parseMusicXml(xml);
    assert.deepEqual(restored.measures[1].volta,[1]);
    assert.equal(restored.measures[1].repeatAfterJump,afterJump);
    assert.deepEqual(performedPracticeMeasures(restored.measures),performedPracticeMeasures(score.measures));
    assert.deepEqual(pitches(performedScoreTiming(restored).notes),pitches(performedScoreTiming(score).notes));
  }
});

test('MusicXML ending-repeat metadata is bounded, atomic and never changes an unrelated measure',async()=>{
  const score=source([{repeatStart:true},{volta:[1],repeatEnd:3,repeatAfterJump:true},{volta:[2,3]},{daCapo:'end'}]);
  const original=decode(scoreToXml(score));
  const restored=await parseMusicXml(original);
  assert.equal(restored.measures[1].repeatEnd,3);
  assert.equal(restored.measures[1].repeatAfterJump,true);
  assert.deepEqual(performedPracticeMeasures(restored.measures),performedPracticeMeasures(score.measures));
  const replace=payload=>original.replace(/(<miscellaneous-field name="guitarist-companion-ending-repeats">)[\s\S]*?(<\/miscellaneous-field>)/,(_,start,end)=>start+payload+end);
  for(const payload of ['invalid','{"version":2,"measures":[]}','{"version":1,"measures":[{"measure":1,"afterJump":true}]}',
    '{"version":1,"measures":[{"measure":2,"afterJump":true},{"measure":2,"afterJump":false}]}',
    '{"version":1,"measures":[{"measure":2,"afterJump":true},{"measure":5,"afterJump":false}]}',
    '{"version":1,"measures":[{"measure":2,"afterJump":"yes"}]}',' '.repeat(64*1024+1)]){
    const parsed=await parseMusicXml(replace(payload));
    assert.equal(parsed.measures[1].repeatAfterJump,undefined);
    assert.equal(parsed.measures[1].repeatEnd,2);
    assert.equal(parsed.parts[0].notes.length,score.parts[0].notes.length);
    assert.ok(parsed.warnings.some(message=>/herhaalinstellingen.*ongeldig/.test(message)));
  }
});

test('navigation display parsing is restricted to actual commands and preserves exact source wording',()=>{
  assert.deepEqual(parseNavigationWords('D.S. al Coda'),{kind:'dalSegno',mode:'coda'});
  assert.deepEqual(parseNavigationWords('Da Capo al Fine'),{kind:'daCapo',mode:'fine'});
  assert.equal(parseNavigationWords('D C7'),null);
  assert.equal(parseNavigationWords('After chorus'),null);
  const bar={dalSegno:'coda',navigationText:'D.S. AL CODA',fine:true,fineText:'fine',toCoda:true,toCodaText:'Last time to coda'};
  assert.equal(navigationLabel(bar),'D.S. AL CODA');
  assert.equal(fineLabel(bar),'fine');
  assert.equal(toCodaLabel(bar),'Last time to coda');
  assert.equal(isNavigationLabel('D.S. AL CODA',bar),true);
  assert.equal(isNavigationLabel('Last time to coda',bar),true);
  assert.equal(isNavigationLabel('Keep playing through this break',bar),false);
});
