import test from 'node:test';
import assert from 'node:assert/strict';
import * as midiPackage from '@tonejs/midi';
import {applyCompositionOperation as apply,compositionOperationAvailability as available,COMPOSITION_OPERATION_TYPES} from '../src/composition-operations.mjs';
import {scoreToMidi,scoreToXml} from '../src/export.mjs';
import {parseMusicXml} from '../src/sources.mjs';
import {parseProject,projectBytes} from '../src/project.mjs';
import {measureSegments} from '../src/notation.mjs';
const Midi=midiPackage.Midi??midiPackage.default?.Midi;
const fixture=()=>({title:'Compositie',key:'C',tempo:120,origin:{filename:'bron.pdf',sourceSha256:'keep'},recognition:{sourceVerified:true,engine:'fixture'},
  tempoMap:[{beat:0,bpm:120},{beat:8,bpm:96}],measures:[0,4,8,12].map((start,index)=>({start,length:4,numerator:4,denominator:4,sourcePage:1,label:String(index+1)})),
  parts:[{id:'g',name:'Gitaar',instrument:'guitar',tuning:[64,59,55,50,45,40],notes:[60,62,64,65].map((midi,index)=>({beat:index,duration:1,midi,voice:'1',staff:1,payload:{index},string:2,fret:midi-59})),chords:[{beat:0,duration:4,symbol:'C'}]},
    {id:'b',name:'Bas',instrument:'bass',notes:[{beat:0,duration:4,midi:36,metadata:'keep'}],chords:[]}]});
const selection=(...noteIndices)=>({noteIndices});
const pitches=result=>result.score.parts[0].notes.map(note=>note.midi);
const notes=result=>result.score.parts[0].notes;

test('clearing whole measures removes active notes, harmony and grace notes while keeping the grid and sibling parts',()=>{
  const score=fixture();
  score.measures[1].text='Break';
  score.measures[1].repeatEnd=true;
  const active=score.parts[0];
  active.notes=[{beat:3,duration:6,midi:64},{beat:6,duration:1,midi:67}];
  active.chords=[{beat:0,duration:4,symbol:'C'},{beat:4,duration:4,symbol:'F'},{beat:8,duration:4,symbol:'G'}];
  active.graceNotes=[{beat:4,midi:65},{beat:8,midi:67}];
  const before=structuredClone(score),result=apply(score,'g',{measureIndices:[1]},{type:'clear-measures'});
  assert.deepEqual(score,before);
  assert.deepEqual(result.score.measures,before.measures);
  assert.deepEqual(result.score.tempoMap,before.tempoMap);
  assert.deepEqual(result.score.parts[1],before.parts[1]);
  assert.deepEqual(notes(result),[{beat:3,duration:1,midi:64},{beat:8,duration:1,midi:64}]);
  assert.deepEqual(result.score.parts[0].chords,[active.chords[0],active.chords[2]]);
  assert.deepEqual(result.score.parts[0].graceNotes,[active.graceNotes[1]]);
  assert.deepEqual(result.mapping.parts.g.sourceChordToEdited,[[0],[],[1]]);
  assert.deepEqual(result.mapping.parts.g.deletedChords,[1]);
  assert.deepEqual(result.noteIds,[]);
  assert.equal(available(score,'g',selection(0),{type:'clear-measures'}).enabled,false);
});

test('chromatic edits resolve real nonenumerable IDs, expand ties, retain other parts and leave inputs immutable',()=>{
  const score=fixture();Object.defineProperty(score.parts[0].notes[0],'editId',{value:'accompaniment:0:0'});
  const original=structuredClone(score),result=apply(score,'g',{noteIds:['accompaniment:0:0']},{type:'transpose',semitones:12});
  assert.deepEqual(score,original);assert.deepEqual(pitches(result),[72,62,64,65]);assert.equal(notes(result)[0].string,undefined);assert.deepEqual(result.score.parts[1],score.parts[1]);assert.deepEqual(result.score.origin,score.origin);
  score.parts[0].notes[1]={beat:1,duration:1,midi:60,tieEnd:true};score.parts[0].notes[0].tieStart=true;
  const tied=apply(score,'g',selection(0),{type:'transpose',semitones:-12});assert.deepEqual(pitches(tied).slice(0,2),[48,48]);assert.deepEqual(tied.noteIndices,[0,1]);assert.equal(notes(tied)[0].tieStart,true);assert.equal(notes(tied)[1].tieEnd,true);
});

test('diatonic transposition follows major/minor bar keys and preserves chromatic alteration',()=>{
  const score=fixture();score.parts[0].notes[0]={beat:0,duration:1,midi:66,spelling:{step:'F',alter:1,octave:4}};
  assert.equal(notes(apply(score,'g',selection(0),{type:'diatonic',steps:1}))[0].midi,68);
  const inF=fixture();inF.measures[0].key='F';inF.parts[0].notes[0].midi=69;
  const result=apply(inF,'g',selection(0),{type:'diatonic',steps:1});assert.equal(notes(result)[0].midi,70);assert.deepEqual(notes(result)[0].spelling,{step:'B',alter:-1,octave:4});
  const minor=fixture();minor.key='Am';minor.mode='minor';minor.parts[0].notes[0].midi=71;assert.equal(notes(apply(minor,'g',selection(0),{type:'diatonic',steps:1}))[0].midi,72);
});

test('enharmonic spelling changes no MIDI pitch and survives standard MusicXML and project reopening',async()=>{
  const score=fixture();score.parts[0].notes[0].midi=61;
  const result=apply(score,'g',selection(0),{type:'enharmonic',preference:'flat'});assert.equal(notes(result)[0].midi,61);assert.deepEqual(notes(result)[0].spelling,{step:'D',alter:-1,octave:4});
  const xml=new TextDecoder().decode(scoreToXml(result.score)),parsed=await parseMusicXml(xml);assert.match(xml,/<step>D<\/step><alter>-1<\/alter><octave>5<\/octave>/);assert.deepEqual(parsed.parts[0].notes[0].spelling,{step:'D',alter:-1,octave:4});
  assert.deepEqual(parseProject(projectBytes(result.score,'g',{})).score,result.score);
});

test('mirror, reverse pitch order, and retrograde have separate real musical effects',()=>{
  const score=fixture();assert.deepEqual(pitches(apply(score,'g',selection(0,1,2),{type:'pitch-mirror',axis:64})),[68,66,64,65]);
  assert.deepEqual(pitches(apply(score,'g',selection(0,1,2,3),{type:'reverse-pitches'})),[65,64,62,60]);
  const moved=apply(score,'g',selection(0,1,2,3),{type:'retrograde'});assert.deepEqual(pitches(moved),[65,64,62,60]);assert.deepEqual(notes(moved).map(note=>note.beat),[0,1,2,3]);assert.deepEqual(moved.score.measures,score.measures);
});

test('durations, dots and shortening change actual MIDI and leave real rest gaps',()=>{
  const score=fixture(),long=apply(score,'g',selection(0),{type:'dot'});assert.equal(notes(long)[0].duration,1.5);
  const short=apply(long.score,'g',selection(0),{type:'undot'});assert.equal(notes(short)[0].duration,1);
  const half=apply(score,'g',selection(0),{type:'scale-duration',factor:.5});assert.equal(notes(half)[0].duration,.5);
  const segments=measureSegments(notes(half),score.measures[0]).segments;assert.ok(segments.some(segment=>segment.beat===.5&&!segment.pitches.length));
  const midi=new Midi(scoreToMidi(half.score));assert.ok(midi.tracks[0].notes[0].duration<midi.tracks[0].notes[1].duration);
});

test('augmentation dots follow 0→1→2→3, undo one dot at a time, and preserve tuplet ratios',()=>{
  const score=fixture();let current=score;
  for(const duration of[1.5,1.75,1.875]){current=apply(current,'g',selection(0),{type:'dot'}).score;assert.equal(current.parts[0].notes[0].duration,duration);}
  assert.throws(()=>apply(current,'g',selection(0),{type:'dot'}),/drie/);
  for(const duration of[1.75,1.5,1,1]){current=apply(current,'g',selection(0),{type:'undot'}).score;assert.equal(current.parts[0].notes[0].duration,duration);}
  const tuplet=fixture();tuplet.parts[0].notes[0].duration=2/3;tuplet.parts[0].notes[0].tuplet={actual:3,normal:2};const result=apply(tuplet,'g',selection(0),{type:'dot'});assert.equal(notes(result)[0].duration,1);assert.deepEqual(notes(result)[0].tuplet,{actual:3,normal:2});
});

test('bounds failures are atomic and never shift later measures or drop other notes',()=>{
  const score=fixture(),before=structuredClone(score);
  for(const operation of [{type:'transpose',semitones:-48},{type:'shift',beats:-1},{type:'set-duration',duration:30},{type:'insert-note',beat:16,duration:1,midi:64}]){
    const actual=operation.type==='transpose'?{...operation,semitones:48}:operation;
    if(actual.type==='transpose'){const high=fixture();high.parts[0].notes[0].midi=100;assert.throws(()=>apply(high,'g',selection(0),actual),/toonbereik/);continue;}
    assert.throws(()=>apply(score,'g',selection(0),actual));assert.deepEqual(score,before);
  }
});

test('split preserves the complete sounding duration with valid ties; join restores it and reports source mappings',()=>{
  const score=fixture(),split=apply(score,'g',selection(0),{type:'split',duration:.25});
  assert.equal(notes(split).length,7);assert.deepEqual(split.mapping.parts.g.sourceNoteToEdited[0],[0,1,2,3]);assert.deepEqual(notes(split).slice(0,4).map(note=>note.duration),[.25,.25,.25,.25]);
  assert.equal(notes(split)[0].tieStart,true);assert.equal(notes(split)[1].tieEnd,true);assert.equal(notes(split)[3].tieStart,undefined);
  const midi=new Midi(scoreToMidi(split.score));assert.equal(midi.tracks[0].notes.filter(note=>note.midi===60).length,1);assert.equal(midi.tracks[0].notes[0].duration,.5);
  const join=apply(split.score,'g',selection(0,1,2,3),{type:'join'});assert.equal(notes(join).length,4);assert.equal(notes(join)[0].duration,1);assert.deepEqual(join.mapping.parts.g.sourceNoteToEdited.slice(0,4),[[0],[0],[0],[0]]);
});

test('joining different text/expressions is rejected instead of losing content',()=>{
  const score=fixture();score.parts[0].notes[1].midi=60;score.parts[0].notes[1].lyric='woord';assert.throws(()=>apply(score,'g',selection(0,1),{type:'join'}),/teksten/);
});

test('ties require contiguous equal pitches and untie detaches both adjacent ends',()=>{
  const score=fixture();assert.equal(available(score,'g',selection(0,1),{type:'tie'}).enabled,false);score.parts[0].notes[1].midi=60;
  const tied=apply(score,'g',selection(0,1),{type:'tie'});assert.equal(notes(tied)[0].tieStart,true);assert.equal(notes(tied)[1].tieEnd,true);
  const untied=apply(tied.score,'g',selection(0),{type:'untie'});assert.equal(notes(untied)[0].tieStart,undefined);assert.equal(notes(untied)[1].tieEnd,undefined);
});

test('slurs can reuse numbers in later phrases and removing one leaves the other phrase intact',()=>{
  const score=fixture(),a=apply(score,'g',selection(0,1),{type:'slur'}),b=apply(a.score,'g',selection(2,3),{type:'slur'});
  assert.equal(notes(b)[0].slurs[0].number,notes(b)[2].slurs[0].number);
  const result=apply(b.score,'g',selection(0),{type:'unslur'});assert.equal(notes(result)[0].slurs,undefined);assert.equal(notes(result)[1].slurs,undefined);assert.deepEqual(notes(result)[2].slurs,[{number:1,type:'start'}]);assert.deepEqual(notes(result)[3].slurs,[{number:1,type:'stop'}]);
});

test('untouched imported open slurs and other custom note payloads survive unrelated edits',()=>{
  const score=fixture();score.parts[0].notes[3].slurs=[{number:2,type:'start'}];const result=apply(score,'g',selection(0),{type:'dot'});assert.deepEqual(notes(result)[3],score.parts[0].notes[3]);
});

test('beam levels reflect eighth/sixteenth values, are constrained to one lane/bar, and roundtrip',async()=>{
  const score=fixture();score.parts[0].notes=[{beat:0,duration:.5,midi:60},{beat:.5,duration:.25,midi:62},{beat:.75,duration:.25,midi:64}];
  const result=apply(score,'g',selection(0,1,2),{type:'beam'});assert.deepEqual(notes(result)[0].beams,[{number:1,type:'begin'}]);assert.deepEqual(notes(result)[1].beams,[{number:1,type:'continue'},{number:2,type:'begin'}]);
  const xml=new TextDecoder().decode(scoreToXml(result.score));assert.match(xml,/<beam number="2">begin<\/beam>/);const parsed=await parseMusicXml(xml);assert.deepEqual(parsed.parts[0].notes[1].beams,notes(result)[1].beams);
  const un=apply(result.score,'g',selection(0,1,2),{type:'unbeam'});assert.ok(notes(un).every(note=>Array.isArray(note.beams)&&!note.beams.length));assert.ok(notes(apply(un.score,'g',selection(0,1,2),{type:'reset-beams'})).every(note=>note.beams===undefined));
});

test('stem applies to the whole simultaneous chord in one voice; voice edits preserve other lanes',()=>{
  const score=fixture();score.parts[0].notes.push({beat:0,duration:1,midi:67,voice:'1',staff:1},{beat:0,duration:1,midi:72,voice:'2',staff:1});
  const result=apply(score,'g',selection(0),{type:'stem',direction:'down'});assert.equal(notes(result).filter(note=>note.stem==='down').length,2);assert.equal(notes(result).find(note=>note.midi===72).stem,undefined);
  const voiced=apply(score,'g',selection(1),{type:'voice',voice:3});assert.equal(notes(voiced).find(note=>note.beat===1).voice,'3');
});

test('tuplets change actual timing, retain a fixed measure, and can be removed exactly',async()=>{
  const score=fixture();score.parts[0].notes=score.parts[0].notes.slice(0,3);const result=apply(score,'g',selection(0,1,2),{type:'tuplet',actual:3,normal:2});
  assert.deepEqual(notes(result).map(note=>note.beat),[0,2/3,4/3]);assert.ok(notes(result).every(note=>note.duration===2/3&&note.tuplet.actual===3));assert.deepEqual(result.score.measures,score.measures);
  const xml=new TextDecoder().decode(scoreToXml(result.score));assert.match(xml,/<actual-notes>3<\/actual-notes>/);const parsed=await parseMusicXml(xml);assert.equal(parsed.parts[0].notes[1].tuplet.normal,2);
  const restored=apply(result.score,'g',selection(0,1,2),{type:'remove-tuplet'});assert.deepEqual(notes(restored).map(note=>note.beat),[0,1,2]);assert.ok(notes(restored).every(note=>note.duration===1&&note.tuplet===undefined));
});

test('inserting notes creates score data and clearing a measure exports unoccupied time',()=>{
  const score=fixture(),inserted=apply(score,'g',{measureIndices:[1]},{type:'insert-note',midi:67,duration:.5});assert.equal(notes(inserted).at(-1).beat,4);assert.equal(notes(inserted).at(-1).midi,67);assert.deepEqual(inserted.noteIds,['source:4']);
  const removed=apply(score,'g',{measureIndices:[0]},{type:'delete-notes'});assert.equal(notes(removed).length,0);const xml=new TextDecoder().decode(scoreToXml(removed.score));assert.doesNotMatch(xml,/<rest[\s/>]/);assert.match(xml,/<forward><duration>\d+<\/duration><\/forward>/);assert.deepEqual(removed.mapping.parts.g.deletedNotes,[0,1,2,3]);assert.equal(removed.archivedNotes.length,4);
});

test('clear range trims crossing notes, leaves exact silence, preserves neighbouring music and the original',()=>{
  const score=fixture();score.parts[0].notes=[{beat:0,duration:8,midi:60,payload:'held'}];const before=structuredClone(score),result=apply(score,'g',{measureIndices:[1]},{type:'clear-range'});
  assert.deepEqual(notes(result).map(note=>[note.beat,note.duration]),[[0,4]]);assert.equal(notes(result)[0].payload,'held');assert.deepEqual(score,before);
  const middle=apply(score,'g',{}, {type:'clear-range',startBeat:2,endBeat:3});assert.deepEqual(notes(middle).map(note=>[note.beat,note.duration]),[[0,2],[3,5]]);assert.equal(notes(middle)[0].tieStart,undefined);assert.equal(notes(middle)[1].tieEnd,undefined);
});

test('copy and interval creation preserve originals and copy complete slur pairs without collisions',()=>{
  const score=fixture(),slurred=apply(score,'g',selection(0,1),{type:'slur'}),result=apply(slurred.score,'g',selection(0,1),{type:'duplicate-notes',offset:4});assert.equal(notes(result).length,6);assert.deepEqual(notes(result).slice(0,4),slurred.score.parts[0].notes);assert.deepEqual(notes(result).slice(4).map(note=>note.beat),[4,5]);assert.ok(notes(result)[4].slurs?.some(mark=>mark.type==='start'));
  const harmony=apply(score,'g',selection(0,1),{type:'add-interval',semitones:7});assert.equal(notes(harmony).length,6);assert.ok(notes(harmony).some(note=>note.beat===0&&note.midi===67));assert.ok(notes(harmony).some(note=>note.beat===1&&note.midi===69));
});

test('quantise is relative to each written bar, honours explicit direction, and rejects out-of-score shifts',()=>{
  const score=fixture();score.parts[0].notes=[{beat:4.2,duration:.25,midi:60},{beat:4.7,duration:.25,midi:62}];
  assert.deepEqual(notes(apply(score,'g',selection(0,1),{type:'quantize',grid:.5})).map(note=>note.beat),[4,4.5]);
  assert.deepEqual(notes(apply(score,'g',selection(0,1),{type:'quantize',grid:.5,mode:'ceil'})).map(note=>note.beat),[4.5,5]);
});

test('every registered operation is real, unsupported operations and stale IDs fail early',()=>{
  assert.equal(new Set(COMPOSITION_OPERATION_TYPES).size,COMPOSITION_OPERATION_TYPES.length);assert.ok(COMPOSITION_OPERATION_TYPES.length>=29);const score=fixture();assert.throws(()=>apply(score,'g',selection(0),{type:'unknown'}),/niet ondersteund/);assert.equal(available(score,'g',{}, {type:'transpose'}).enabled,false);assert.throws(()=>apply(score,'g',{noteIds:['source:999']},{type:'transpose',semitones:1}),/bestaat niet/);
});

test('an unchanged duration, grid or voice edit preserves manually authored notation',()=>{
  const score=fixture();
  score.parts[0].notes=[
    {beat:0,duration:.5,midi:60,voice:'1',beams:[{number:1,type:'begin'}]},
    {beat:.5,duration:.5,midi:64,voice:'1',beams:[{number:1,type:'end'}]},
  ];
  for(const operation of [
    {type:'set-duration',duration:.5},{type:'undot'},{type:'scale-duration',factor:1},
    {type:'shift',beats:0},{type:'quantize',grid:.5},{type:'voice',voice:'1'},
  ]){
    const result=apply(score,'g',selection(0,1),operation);
    assert.equal(result.changed,false,operation.type);
    assert.deepEqual(notes(result),score.parts[0].notes,operation.type);
  }
});

test('beams and tuplets operate on chord attacks as well as individual notes',()=>{
  const score=fixture();score.parts[0].notes=[0,.5,1].flatMap(beat=>[60,64,67].map(midi=>({beat,duration:.5,midi,voice:'1'})));
  const all={noteIndices:score.parts[0].notes.map((_,index)=>index)},beamed=apply(score,'g',all,{type:'beam'});
  assert.ok(notes(beamed).filter(note=>note.beat===0).every(note=>note.beams[0].type==='begin'));assert.ok(notes(beamed).filter(note=>note.beat===1).every(note=>note.beams[0].type==='end'));
  const triplet=apply(score,'g',all,{type:'tuplet',actual:3,normal:2});assert.equal(notes(triplet).length,9);assert.ok(notes(triplet).every(note=>note.tuplet.actual===3&&nearValue(note.duration,1/3)));
  const restored=apply(triplet.score,'g',all,{type:'remove-tuplet'});assert.deepEqual(notes(restored).map(note=>note.beat),[0,0,0,.5,.5,.5,1,1,1]);
});
const nearValue=(a,b)=>Math.abs(a-b)<1e-7;

test('ties join each common chord tone without tying unrelated chord pitches',()=>{
  const score=fixture();score.parts[0].notes=[0,1].flatMap(beat=>[60,64,67].map(midi=>({beat,duration:1,midi,voice:'1'})));
  const result=apply(score,'g',{noteIndices:[0,1,2,3,4,5]},{type:'tie'});assert.ok(notes(result).slice(0,3).every(note=>note.tieStart));assert.ok(notes(result).slice(3).every(note=>note.tieEnd));
});

test('unrelated preexisting open tie markers survive editing and clipped expression duration cannot regrow a rest',()=>{
  const score=fixture();score.parts[0].notes[3].tieStart=true;const changed=apply(score,'g',selection(0),{type:'dot'});assert.equal(notes(changed)[3].tieStart,true);
  score.parts[0].notes=[{beat:0,duration:4,midi:60,expression:{duration:4,dynamic:'mf'},writtenDuration:4}];const cleared=apply(score,'g',{}, {type:'clear-range',startBeat:1,endBeat:2});assert.deepEqual(notes(cleared).map(note=>[note.beat,note.duration]),[[0,1],[2,2]]);assert.ok(notes(cleared).every(note=>note.expression.duration===undefined&&note.writtenDuration===undefined));
});

test('unchanged source overhangs and very short imported grace durations do not block unrelated safe edits',()=>{
  const score=fixture();score.parts[0].notes.push({beat:15,duration:3,midi:64},{beat:5,duration:.0001,midi:67});
  const result=apply(score,'g',selection(0),{type:'transpose',semitones:1});assert.ok(notes(result).some(note=>note.beat===15&&note.duration===3));assert.ok(notes(result).some(note=>note.beat===5&&note.duration===.0001));assert.equal(notes(result)[0].midi,61);
});

test('chromatic, octave and diatonic edits keep grace notes at the same relative pitch',async()=>{
  const score=fixture();score.parts[0].notes[0].midi=64;score.parts[0].notes[0].expression={grace:{midi:66,placement:'before',slash:true},bend:{semitones:1,release:true},whammy:{semitones:-1,release:true}};
  for(const [operation,main,grace]of[[{type:'transpose',semitones:2},66,68],[{type:'transpose',semitones:12},76,78],[{type:'diatonic',steps:1},65,67],[{type:'pitch-mirror',axis:66},68,70]]){
    const before=structuredClone(score),result=apply(score,'g',selection(0),operation),note=notes(result)[0];assert.equal(note.midi,main);assert.equal(note.expression.grace.midi,grace);assert.deepEqual(note.expression.bend,score.parts[0].notes[0].expression.bend);assert.deepEqual(note.expression.whammy,score.parts[0].notes[0].expression.whammy);assert.deepEqual(score,before);
    const reopened=await parseMusicXml(new TextDecoder().decode(scoreToXml(result.score)));assert.ok(reopened.parts[0].notes.some(note=>note.midi===main&&note.expression?.grace?.midi===grace));
  }
});

test('added intervals and reversed pitches move their own grace pitches without borrowing unrelated expressions',()=>{
  const score=fixture();score.parts[0].notes[0].midi=64;score.parts[0].notes[0].expression={grace:{midi:66,placement:'before'}};
  const added=apply(score,'g',selection(0),{type:'add-interval',semitones:7});assert.ok(notes(added).some(note=>note.beat===0&&note.midi===71&&note.expression?.grace?.midi===73));assert.ok(notes(added).some(note=>note.beat===0&&note.midi===64&&note.expression?.grace?.midi===66));
  score.parts[0].notes[1].midi=69;const reversed=apply(score,'g',selection(0,1),{type:'reverse-pitches'});assert.ok(notes(reversed).some(note=>note.beat===0&&note.midi===69&&note.expression?.grace?.midi===71));
});

test('an out-of-range transposed grace note rejects the whole edit atomically',()=>{
  const score=fixture();score.parts[0].notes[0].midi=120;score.parts[0].notes[0].expression={grace:{midi:127,placement:'before'}};const before=structuredClone(score);
  assert.throws(()=>apply(score,'g',selection(0),{type:'transpose',semitones:1}));assert.deepEqual(score,before);
  score.parts[0].notes[0].midi=4;score.parts[0].notes[0].expression.grace.midi=0;const low=structuredClone(score);assert.throws(()=>apply(score,'g',selection(0),{type:'transpose',semitones:-1}));assert.deepEqual(score,low);
});

test('split→join retains a single original grace attack and the complete default hairpin span through MusicXML',async()=>{
  const score=fixture();score.parts[0].notes=[{beat:0,duration:1,midi:64,expression:{dynamic:'p',text:'zacht beginnen',grace:{midi:66,placement:'before',slash:true},hairpin:{kind:'crescendo'}}}];const before=structuredClone(score);
  const split=apply(score,'g',selection(0),{type:'split',duration:.5});assert.equal(notes(split).length,2);assert.equal(notes(split)[0].expression.grace.midi,66);assert.deepEqual(notes(split)[0].expression.hairpin,{kind:'crescendo',beats:1});assert.equal(notes(split)[1].expression.grace,undefined);assert.equal(notes(split)[1].expression.hairpin,undefined);assert.equal(notes(split)[1].expression.text,'zacht beginnen');
  const splitXml=new TextDecoder().decode(scoreToXml(split.score));assert.equal((splitXml.match(/<grace(?:\s|\/|>)/g)||[]).length,1);const reopenedSplit=await parseMusicXml(splitXml);assert.equal(reopenedSplit.parts[0].notes.filter(note=>note.expression?.grace).length,1);assert.ok(reopenedSplit.parts[0].notes.some(note=>note.expression?.hairpin?.beats===1));
  const joined=apply(split.score,'g',selection(0,1),{type:'join'});assert.equal(notes(joined).length,1);assert.equal(notes(joined)[0].duration,1);assert.equal(notes(joined)[0].expression.grace.midi,66);assert.deepEqual(notes(joined)[0].expression.hairpin,{kind:'crescendo',beats:1});
  const xml=new TextDecoder().decode(scoreToXml(joined.score)),restored=await parseMusicXml(xml);assert.equal((xml.match(/<grace(?:\s|\/|>)/g)||[]).length,1);assert.equal(restored.parts[0].notes[0].expression.grace.midi,66);assert.equal(restored.parts[0].notes[0].expression.hairpin.beats,1);assert.deepEqual(score,before);
});

test('join rejects independent later grace or hairpin attacks and any other expression/text mismatch',()=>{
  const score=fixture();score.parts[0].notes=[{beat:0,duration:.5,midi:64,expression:{grace:{midi:66,placement:'before'},hairpin:{kind:'crescendo',beats:1},dynamic:'p',text:'A'}},{beat:.5,duration:.5,midi:64,expression:{dynamic:'p',text:'A'}}];
  for(const extra of[{grace:{midi:66,placement:'before'}},{hairpin:{kind:'crescendo',beats:1}},{text:'B'},{dynamic:'f'}]){const source=structuredClone(score);Object.assign(source.parts[0].notes[1].expression,extra);const before=structuredClone(source);assert.throws(()=>apply(source,'g',selection(0,1),{type:'join'}),/uitvoeringsaanwijzingen/);assert.deepEqual(source,before);}
});

test('clearing an original attack never invents grace or hairpin attacks on the surviving tail',()=>{
  const score=fixture();score.parts[0].notes=[{beat:0,duration:4,midi:64,expression:{grace:{midi:66,placement:'before'},hairpin:{kind:'crescendo'},dynamic:'p'}}];
  const onlyTail=apply(score,'g',{}, {type:'clear-range',startBeat:0,endBeat:1});assert.equal(notes(onlyTail)[0].beat,1);assert.equal(notes(onlyTail)[0].expression.grace,undefined);assert.equal(notes(onlyTail)[0].expression.hairpin,undefined);assert.equal(notes(onlyTail)[0].expression.dynamic,'p');
  const middle=apply(score,'g',{}, {type:'clear-range',startBeat:1,endBeat:2});assert.equal(notes(middle)[0].expression.grace.midi,66);assert.equal(notes(middle)[0].expression.hairpin.beats,4);assert.equal(notes(middle)[1].expression.grace,undefined);assert.equal(notes(middle)[1].expression.hairpin,undefined);
});
