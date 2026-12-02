import test from 'node:test';
import assert from 'node:assert/strict';
import {performedPracticeMeasures,performedScoreTiming,planPractice} from '../src/practice.mjs';
import {scoreToXml,scoreToMidi} from '../src/export.mjs';
import {parseMusicXml,parseMidi} from '../src/sources.mjs';
import {projectBytes,parseProject,verifyScore} from '../src/project.mjs';
import fs from 'node:fs/promises';

const score=()=>({title:'Expliciete bronroute',key:'C',tempo:120,tempoMap:[{beat:0,bpm:120},{beat:8,bpm:90}],
  measures:Array.from({length:5},(_,i)=>({start:i*4,length:4,numerator:4,denominator:4,label:String(i+1)})),
  parts:[{id:'g',name:'Gitaar',instrument:'guitar',notes:Array.from({length:5},(_,i)=>({beat:i*4,duration:4,midi:60+i})),chords:[]}],warnings:[]});
const sound=notes=>notes.map(n=>[n.beat,n.duration,n.midi]);
const decode=bytes=>new TextDecoder().decode(bytes);

test('an explicit source order controls native playback, passage loops, projects, XML and MIDI without duplicating printed bars',async()=>{
  const source=score(),order=[1,2,1,3,4,3,5];source.performanceOrder=order;
  const before=structuredClone(source);
  assert.deepEqual(performedPracticeMeasures(source.measures,order),[0,1,0,2,3,2,4]);
  const played=performedScoreTiming(source);
  assert.deepEqual(played.bars.map(b=>b.measure),order);
  assert.equal(played.beatLength,28);
  assert.deepEqual(sound(played.notes),order.map((measure,i)=>[i*4,4,59+measure]));
  const excerpt=planPractice(source,{firstMeasure:3,lastMeasure:4,loops:2});
  assert.deepEqual(excerpt.bars.map(b=>b.measure),[3,4,3,3,4,3]);
  assert.deepEqual(parseProject(projectBytes(source,'g',{})).score.performanceOrder,order);
  const xml=decode(scoreToXml(source));
  assert.equal([...xml.matchAll(/<measure\b/g)].length,5);
  assert.match(xml,/<miscellaneous-field name="guitarist-companion-performance-order">/);
  const imported=await parseMusicXml(xml);
  assert.deepEqual(imported.performanceOrder,order);
  assert.deepEqual(sound(performedScoreTiming(imported).notes),sound(played.notes));
  const midi=await parseMidi(scoreToMidi(imported));
  assert.deepEqual(sound(midi.parts.find(part=>part.notes.length).notes),sound(played.notes));
  assert.deepEqual(source,before);
});

test('an explicit source jump does not tie a new attack to the outgoing note',()=>{
  const source=score();source.performanceOrder=[1,2,1];
  source.parts[0].notes=[{beat:0,duration:4,midi:64,tieEnd:true},{beat:4,duration:4,midi:64,tieStart:true}];
  assert.deepEqual(sound(performedScoreTiming(source).notes),[[0,4,64],[4,4,64],[8,4,64]]);
});

test('native/project/export performance orders reject missing, excessive and fractional source references',()=>{
  for(const order of [null,[],[0],[6],[1.5],['1'],Array(10001).fill(1)]){
    const source=score();source.performanceOrder=order;
    assert.throws(()=>verifyScore(source),/uitvoeringsroute/);
    assert.throws(()=>parseProject(projectBytes(source,'g',{})),/uitvoeringsroute/);
    assert.throws(()=>scoreToXml(source),/uitvoeringsroute/);
    assert.throws(()=>performedScoreTiming(source),/uitvoeringsroute/);
  }
});

test('malformed MusicXML performance metadata cannot replace the written music',async()=>{
  const source=score();source.performanceOrder=[1,2,1];
  const xml=decode(scoreToXml(source));
  for(const payload of ['invalid','{"version":2,"measures":[1]}','{"version":1,"measures":[9]}','{"version":1,"measures":[]}',
    '{"version":1,"measures":[1],"extra":true}']){
    const changed=xml.replace(/(<miscellaneous-field name="guitarist-companion-performance-order">)[\s\S]*?(<\/miscellaneous-field>)/,(_,a,b)=>a+payload+b);
    const imported=await parseMusicXml(changed);
    assert.equal(imported.performanceOrder,undefined);
    assert.equal(imported.measures.length,5);
    assert.deepEqual(sound(imported.parts[0].notes),sound(source.parts[0].notes));
    assert.ok(imported.warnings.some(warning=>/uitvoeringsroute.*ongeldig/.test(warning)));
  }
});

test('source beam levels, hooks, tuplets and explicit unbeamed notes survive XML/project roundtrips',async()=>{
  const source=score();source.measures=source.measures.slice(0,1);
  source.parts[0].notes=[
    {beat:0,duration:.25,midi:60,beams:[{number:1,type:'begin'},{number:2,type:'forward hook'}]},
    {beat:.25,duration:.75,midi:62,beams:[{number:1,type:'end'}]},
    {beat:1,duration:.5,midi:64,beams:[]},
    {beat:1.5,duration:1/3,midi:65,writtenDuration:.5,tuplet:{actual:3,normal:2},beams:[{number:1,type:'begin'}]},
    {beat:1.5+1/3,duration:1/3,midi:67,writtenDuration:.5,tuplet:{actual:3,normal:2},beams:[{number:1,type:'continue'}]},
    {beat:1.5+2/3,duration:1/3,midi:69,writtenDuration:.5,tuplet:{actual:3,normal:2},beams:[{number:1,type:'end'}]},
  ];
  verifyScore(source);
  const xml=decode(scoreToXml(source));
  assert.match(xml,/<beam number="2">forward hook<\/beam>/);
  assert.match(xml,/<type>eighth<\/type><dot\/>/);
  const imported=await parseMusicXml(xml);
  assert.deepEqual(imported.parts[0].notes.map(n=>n.beams),source.parts[0].notes.map(n=>n.beams));
  assert.deepEqual(imported.parts[0].notes.map(n=>n.writtenDuration),[.25,.75,.5,.5,.5,.5]);
  assert.deepEqual(sound(imported.parts[0].notes),sound(source.parts[0].notes));
  assert.deepEqual(parseProject(projectBytes(source,'g',{})).score.parts[0].notes,source.parts[0].notes);
});

test('beam metadata rejects invalid levels, duplicate levels and unknown beam types',()=>{
  for(const beams of [null,'begin',[{number:0,type:'begin'}],[{number:9,type:'begin'}],[{number:1,type:'none'}],[{number:1,type:'begin'},{number:1,type:'end'}]]){
    const source=score();source.parts[0].notes[0].beams=beams;
    assert.throws(()=>verifyScore(source),/balkgroepering/);
    assert.throws(()=>scoreToXml(source),/balkgroepering/);
  }
});

test('saved practice accepts optional zero-based GM instruments and rejects an invalid program',()=>{
  for(const instrumentProgram of [0,24,127])assert.equal(parseProject(projectBytes(score(),'g',{}, {instrumentProgram})).practice.instrumentProgram,instrumentProgram);
  for(const instrumentProgram of [-1,128,24.5,'24'])assert.throws(()=>parseProject(projectBytes(score(),'g',{}, {instrumentProgram})),/oefeninstellingen/);
});

test('Dans source header AA B AA, Interlude, CC, CC swingend and Coda performs all159 reviewed bar visits',async()=>{
  const source=JSON.parse(await fs.readFile(new URL('./fixtures/dans-source-score.json',import.meta.url),'utf8'));
  const range=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
  // Read from both original source pages: first/second endings and jump on the
  // final A/C reprise. These visits do not come from the software's repeat parser.
  const expected=[...range(1,4),...range(5,20),...range(5,15),...range(21,25),...range(26,37),
    ...range(5,20),...range(5,15),...range(21,24),...range(38,42),
    ...range(43,58),...range(43,53),...range(59,63),
    ...range(43,58),...range(43,53),...range(59,62),...range(64,75)];
  verifyScore(source);
  assert.equal(source.origin.sourceSha256,'87d8b51a8c9d8d6c9a2477f5fe32caf1cad0a86557ea3b0d88c1f6b6779bf50c');
  assert.equal(source.measures.length,75);assert.equal(source.parts[0].notes.length,236);
  assert.equal(source.parts[0].chords.length,51);
  assert.deepEqual(source.parts[0].chords.filter(chord=>chord.beat>=244&&chord.beat<248).map(chord=>[chord.beat,chord.symbol]),[[244,'Bb']],'De tekst Herhaal C is geen extra C-akkoord.');
  assert.deepEqual(source.performanceOrder,expected);assert.equal(expected.length,159);
  const timing=performedScoreTiming(source);
  assert.deepEqual(timing.bars.map(bar=>bar.measure),expected);assert.equal(timing.beatLength,636);
  assert.equal(timing.notes.length,437);
  const practice=planPractice(source,{firstMeasure:1,lastMeasure:75,bpm:90});
  assert.deepEqual(practice.bars.map(bar=>bar.measure),expected);
  assert.ok(Math.abs(practice.duration-424)<1e-7);
  const xml=decode(scoreToXml(source)),imported=await parseMusicXml(xml);
  assert.equal([...xml.matchAll(/<measure\b/g)].length,75);
  assert.deepEqual(imported.performanceOrder,expected);
  assert.deepEqual(sound(performedScoreTiming(imported).notes),sound(timing.notes));
  assert.deepEqual(Buffer.from(scoreToMidi(imported)),Buffer.from(scoreToMidi(source)));
  const midi=await parseMidi(scoreToMidi(source));
  const ticks=notes=>notes.map(note=>[Math.round(note.beat*9600),Math.round(note.duration*9600),note.midi]);
  assert.deepEqual(ticks(midi.parts.find(part=>part.notes.length).notes),ticks(timing.notes));
});

test('source slurs/open curves remain visual and a repeat tie only joins its actual matching return attack',async()=>{
  const source=score();source.performanceOrder=[1,2,3,2,3,4,5];
  source.parts[0].notes[0].slurs=[{number:16,type:'start'}];
  source.parts[0].notes[1].slurs=[{number:16,type:'stop'}];
  source.parts[0].notes[2]={beat:8,duration:4,midi:61,openTieStart:true,repeatTieTo:2};
  const expected=[[0,4,60],[4,4,61],[8,8,61],[16,4,61],[20,4,63],[24,4,64]];
  assert.deepEqual(sound(performedScoreTiming(source).notes),expected);
  const linear=structuredClone(source);delete linear.performanceOrder;
  assert.deepEqual(sound(performedScoreTiming(linear).notes),[[0,4,60],[4,4,61],[8,4,61],[12,4,63],[16,4,64]]);
  const detached=structuredClone(source);detached.parts[0].notes[1].articulations=['staccato'];
  assert.equal(performedScoreTiming(detached).notes.length,7);
  const different=structuredClone(source);different.parts[0].notes[1].midi=62;
  assert.equal(performedScoreTiming(different).notes.length,7);
  const xml=decode(scoreToXml(source));
  assert.match(xml,/<slur number="16" type="start"\/>/);
  assert.match(xml,/<other-notation type="single" print-object="no">guitarist-companion-phrase:/);
  assert.doesNotMatch(xml,/<tie type="start"\/>/);
  const imported=await parseMusicXml(xml);
  assert.deepEqual(imported.parts[0].notes[0].slurs,source.parts[0].notes[0].slurs);
  assert.deepEqual(imported.parts[0].notes[1].slurs,source.parts[0].notes[1].slurs);
  assert.equal(imported.parts[0].notes[2].repeatTieTo,2);
  assert.equal(imported.parts[0].notes[2].openTieStart,true);
  assert.deepEqual(sound(performedScoreTiming(imported).notes),expected);
  assert.deepEqual(Buffer.from(scoreToMidi(imported)),Buffer.from(scoreToMidi(source)));
});

test('phrase metadata validates source targets without guessing a missing curve duration',()=>{
  for(const extra of [{slurs:[{number:17,type:'start'}]},{slurs:[{number:1,type:'continue'}]},{openTieStart:'yes'},{repeatTieTo:0},{repeatTieTo:6}]){
    const source=score();Object.assign(source.parts[0].notes[0],extra);
    assert.throws(()=>verifyScore(source),/boog|bindboog|herhalingsdoel/i);
    assert.throws(()=>scoreToXml(source),/boog|bindboog|herhalingsdoel/i);
  }
});

test('scan import preserves notes and valid slurs when Audiveris repeats a closing slur',async()=>{
  const source=score();
  source.parts[0].notes[0].slurs=[{number:7,type:'start'}];
  source.parts[0].notes[1].slurs=[{number:7,type:'stop'}];
  const stop='<slur number="7" type="stop"/>';
  const xml=decode(scoreToXml(source)).replace(stop,stop.repeat(2));
  const imported=await parseMusicXml(xml,{recognizedPdf:true,sourcePages:[2]});
  assert.deepEqual(imported.parts[0].notes.map(({midi,beat,duration,slurs})=>({midi,beat,duration,slurs})),
    source.parts[0].notes.map(({midi,beat,duration,slurs})=>({midi,beat,duration,slurs})));
  assert.equal(imported.measures[1].sourcePage,2);
  assert.match(imported.measures[1].reviewReason,/dubbele of ongeldige fraseboog/u);
  await assert.rejects(parseMusicXml(xml),/ongeldige fraseringsboog/u);
});
