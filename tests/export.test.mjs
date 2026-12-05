import test from 'node:test';
import assert from 'node:assert/strict';
import * as midiPackage from '@tonejs/midi';
import {XMLParser} from 'fast-xml-parser';
import {scoreToXml,scoreToMidi} from '../src/export.mjs';
import {parseMusicXml,parseMidi} from '../src/sources.mjs';
import {performedScoreTiming,planPractice} from '../src/practice.mjs';
import {verifiedPdfTranscription} from '../src/verified-pdf.mjs';

const Midi=midiPackage.Midi??midiPackage.default?.Midi;
const decode=new TextDecoder();
const measure=(start,length=4,other={})=>({start,length,numerator:4,denominator:4,...other});
const note=(beat,duration,midi,more={})=>({beat,duration,midi,...more});
const score=(measures,notes,extra={})=>({title:'Test & tablatuur',artist:'Een speler',composer:'Een schrijver',key:'D',mode:'minor',tempo:120,measures,
  parts:[{id:'guitar',name:'Gitaar 2',instrument:'guitar',notes,chords:[],tuning:[40,45,50,55,59,64],capo:2}],...extra});
const sounds=notes=>notes.map(({beat,duration,midi})=>[beat,duration,midi]).sort((a,b)=>a[0]-b[0]||a[2]-b[2]||a[1]-b[1]);

test('MIDI time signatures distinguish the 6/8 dotted-quarter pulse from the 3/4 quarter pulse',()=>{
  const bars=[measure(0,3,{numerator:6,denominator:8}),measure(3,3,{numerator:3})];
  const bytes=Buffer.from(scoreToMidi(score(bars,[note(0,1,57),note(3,1,60)])));
  assert.notEqual(bytes.indexOf(Buffer.from([0xff,0x58,0x04,6,3,36,8])),-1);
  assert.notEqual(bytes.indexOf(Buffer.from([0xff,0x58,0x04,3,2,24,8])),-1);
});

test('coda and to-coda directions use musical XML markers and survive reopening',async()=>{
  const original=score([measure(0,4,{toCoda:true,text:'To Coda'}),measure(4,4,{coda:true,sectionName:'Coda'})],
    [note(0,4,57),note(4,4,60)]);
  const text=decode.decode(scoreToXml(original));
  assert.match(text,/<coda\/>/);
  assert.match(text,/<sound coda="coda"\/>/);
  assert.match(text,/<sound tocoda="coda"\/>/);
  assert.equal((text.match(/<words>To Coda<\/words>/g)??[]).length,1);
  const restored=await parseMusicXml(text);
  assert.equal(restored.measures[0].toCoda,true);
  assert.equal(restored.measures[1].coda,true);
  assert.deepEqual(sounds(restored.parts[0].notes),sounds(original.parts[0].notes));
});

function xmlNavigationPositions(xml){
  const value=(nodes,key)=>nodes?.find(node=>Object.hasOwn(node,key))?.[key];
  const number=(nodes,key)=>Number(value(nodes,key)?.[0]?.['#text']??0);
  const tree=new XMLParser({preserveOrder:true,ignoreAttributes:false}).parse(xml);
  const entries=value(value(tree,'score-partwise'),'part');
  const positions=[];
  let divisions=1;
  for(const entry of entries){
    if(!entry.measure)continue;
    const events=entry.measure;
    divisions=number(value(events,'attributes'),'divisions')||divisions;
    let cursor=0;
    for(const [index,event] of events.entries()){
      if(event.note&&!value(event.note,'chord'))cursor+=number(event.note,'duration');
      if(event.backup)cursor-=number(event.backup,'duration');
      if(event.forward)cursor+=number(event.forward,'duration');
      if(!event.direction)continue;
      const sound=event.direction.find(row=>row.sound)?.[':@'];
      const type=sound?.['@_tocoda']?'toCoda':sound?.['@_coda']?'coda':null;
      if(type)positions.push({measure:entry[':@']['@_number'],type,beat:(cursor+number(event.direction,'offset'))/divisions,
        followedByTiming:events.slice(index+1).some(row=>row.note||row.backup||row.forward),
        followsEndBarline:events.slice(0,index).some(row=>row.barline&&row[':@']?.['@_location']==='right')});
    }
  }
  return positions;
}

test('To Coda follows all voices and the silent tail while its target stays at measure start',async()=>{
  for(const notes of [[],[note(0,1,57)],[note(0,4,57,{voice:'lead'}),note(1,1,64,{voice:'answer'})]]){
    const original=score([measure(0,4,{toCoda:true,text:'To Coda',finalBarline:true}),measure(4,4,{coda:true})],[...notes,note(4,1,60)]);
    const xml=decode.decode(scoreToXml(original));
    const positions=xmlNavigationPositions(xml);
    assert.deepEqual(positions,[
      {measure:'1',type:'toCoda',beat:4,followedByTiming:false,followsEndBarline:false},
      {measure:'2',type:'coda',beat:0,followedByTiming:true,followsEndBarline:false},
    ]);
    assert.equal((xml.match(/<words>To Coda<\/words>/g)??[]).length,1);
    const restored=await parseMusicXml(xml);
    assert.equal(restored.measures[0].toCoda,true);
    assert.equal(restored.measures[1].coda,true);
    assert.deepEqual(sounds(restored.parts[0].notes),sounds(original.parts[0].notes));
  }
});

test('Big Butter exports the confirmed repeat and the coda direction at the end of measure 28',async()=>{
  const original=verifiedPdfTranscription({},'4660d2d8ef81871edf4e37c25cc84777cac7ad790a3e6433ca6c09e10b41e089',[]);
  const xml=decode.decode(scoreToXml(original));
  assert.deepEqual(xmlNavigationPositions(xml),[
    {measure:'28',type:'toCoda',beat:4,followedByTiming:false,followsEndBarline:false},
    {measure:'33',type:'coda',beat:0,followedByTiming:true,followsEndBarline:false},
  ]);
  assert.equal((xml.match(/<words>To Coda<\/words>/g)??[]).length,1);
  assert.doesNotMatch(xml,/dacapo|dalsegno/);
  assert.equal((xml.match(/<repeat\b/g)??[]).length,2);
  const bars=[...xml.matchAll(/<measure number="(\d+)"[^>]*>([\s\S]*?)<\/measure>/g)];
  assert.deepEqual(bars.filter(([, ,body])=>body.includes('<repeat ')).map(([,number])=>Number(number)),[1,32]);
  assert.match(bars[0][2],/<barline location="left">[\s\S]*?<repeat direction="forward"\/>/);
  assert.match(bars[31][2],/<barline location="right">[\s\S]*?<repeat direction="backward" times="2"\/>/);
  assert.match(bars[35][2],/<barline location="right"><bar-style>light-heavy<\/bar-style>/);
  const restored=await parseMusicXml(xml);
  assert.equal(restored.measures[27].toCoda,true);
  assert.equal(restored.measures[32].coda,true);
  assert.equal(restored.measures[0].repeatStart,true);
  assert.equal(restored.measures[31].repeatEnd,2);
  assert.ok(!restored.measures[31].finalBarline);
  assert.equal(restored.measures[35].finalBarline,true);
  assert.equal(restored.measures.length,36);
  assert.deepEqual(sounds(restored.parts[0].notes),sounds(original.parts[0].notes));
  const expected=[...Array.from({length:32},(_,i)=>i+1),...Array.from({length:28},(_,i)=>i+1),33,34,35,36];
  assert.deepEqual(performedScoreTiming(original).bars.map(bar=>bar.measure),expected);
  assert.deepEqual(performedScoreTiming(restored).bars.map(bar=>bar.measure),expected);
  const midi=await parseMidi(scoreToMidi(original));
  const quantized=rows=>sounds(rows).map(row=>row.map(value=>Math.round(value*1e7)/1e7));
  assert.deepEqual(quantized(midi.parts.find(part=>part.notes.length).notes),quantized(performedScoreTiming(original).notes));
});

test('MusicXML preserves a reviewed F-sharp, an explicit natural and the final barline',async()=>{
  const sharp={spelling:{step:'F',alter:1,octave:4},accidental:'sharp'};
  const notes=[note(0,.5,66,sharp),note(.5,.5,65,sharp),note(1,1,64,{spelling:{step:'E',alter:0,octave:4},accidental:'natural'})];
  const source=score([measure(0,2.5,{finalBarline:true})],notes,{key:'F',mode:'major'});
  const xml=decode.decode(scoreToXml(source));
  assert.match(xml,/<pitch><step>F<\/step><alter>1<\/alter><octave>5<\/octave><\/pitch><duration>4800<\/duration><voice>1<\/voice><type>eighth<\/type><accidental>sharp<\/accidental>/);
  assert.match(xml,/<pitch><step>F<\/step><octave>5<\/octave><\/pitch><duration>4800<\/duration><voice>1<\/voice><type>eighth<\/type><\/note>/);
  assert.match(xml,/<pitch><step>E<\/step><octave>5<\/octave><\/pitch><duration>9600<\/duration><voice>1<\/voice><type>quarter<\/type><accidental>natural<\/accidental>/);
  assert.match(xml,/<barline location="right"><bar-style>light-heavy<\/bar-style><\/barline>/);
  assert.deepEqual(sounds((await parseMusicXml(xml)).parts[0].notes),sounds(notes));
});

test('MusicXML keeps pickup, multiple staves, chord groups, original voices and a cross-bar tie',async()=>{
  const source=score([measure(0,1,{label:'opmaat'}),measure(1),measure(5,3,{numerator:3,key:'G',mode:'major'})],[
    note(.5,2,64,{voice:'solo & lead',staff:1,string:2,fret:3}),
    note(.5,2,67,{voice:'solo & lead',staff:1,string:1,fret:1}),
    note(.5,.25,72,{voice:'antwoord',staff:1}),
    note(1,4,45,{voice:'laag',staff:2,string:5,fret:0}),
    note(4.5,.5,72,{voice:'solo & lead',staff:1,tieStart:true}),
    note(5,1,72,{voice:'solo & lead',staff:1,tieEnd:true}),
  ],{tempoMap:[{beat:2.125,bpm:87}]});
  source.parts[0].chords=[{beat:0,symbol:'Dm'},{beat:2.125,symbol:'G7/B'},{beat:5,symbol:'N.C.'}];
  const before=structuredClone(source), xml=decode.decode(scoreToXml(source));
  assert.match(xml,/<measure number="opmaat" implicit="yes">/);
  assert.match(xml,/<chord\/>/);
  assert.match(xml,/<staves>2<\/staves>/);
  assert.match(xml,/<transpose><chromatic>0<\/chromatic><octave-change>-1<\/octave-change><\/transpose>/);
  assert.match(xml,/<pitch><step>E<\/step><octave>5<\/octave><\/pitch>/);
  const imported=await parseMusicXml(xml), part=imported.parts[0];
  assert.equal(imported.title,source.title);
  assert.deepEqual(imported.measures.map(({start,length,numerator,denominator})=>[start,length,numerator,denominator]),[[0,1,4,4],[1,4,4,4],[5,3,3,4]]);
  assert.deepEqual([imported.key,imported.mode,imported.measures[2].key,imported.measures[2].mode],['D','minor','G','major']);
  assert.deepEqual(imported.tempoMap,[{beat:0,bpm:120},{beat:2.125,bpm:87}]);
  assert.deepEqual(part.chords,source.parts[0].chords);
  assert.deepEqual(part.tuning,source.parts[0].tuning);
  assert.equal(part.capo,2);
  assert.deepEqual(part.notes.filter(row=>row.midi===64).map(row=>[row.beat,row.duration,row.voice,row.staff,row.string,row.fret,row.tieStart,row.tieEnd]),[
    [.5,.5,'solo & lead',1,2,3,true,undefined],[1,1.5,'solo & lead',1,2,3,undefined,true],
  ]);
  assert.deepEqual(part.notes.find(row=>row.midi===45).voice,'laag');
  assert.equal(part.notes.find(row=>row.midi===45).staff,2);
  assert.deepEqual(sounds(performedScoreTiming(imported).notes),sounds(performedScoreTiming(source).notes));
  assert.deepEqual(source,before);
});

test('MusicXML allocates a separate stable voice when unnamed note durations overlap',async()=>{
  const source=score([measure(0),measure(4)],[note(0,6,60),note(2,1,67),note(4,1,65)]);
  const parsed=await parseMusicXml(decode.decode(scoreToXml(source)));
  const [start,later]=parsed.parts[0].notes.filter(row=>row.midi===60);
  assert.equal(start.voice,later.voice);
  assert.notEqual(start.voice,parsed.parts[0].notes.find(row=>row.midi===67).voice);
  assert.deepEqual(sounds(performedScoreTiming(parsed).notes),[[0,6,60],[2,1,67],[4,1,65]]);
});

test('MIDI and MusicXML both preserve the performed ties, ending order and resumed tempo',async()=>{
  const source=score([measure(0,4,{repeatStart:true}),measure(4,4,{volta:[1],repeatEnd:2,key:'F',mode:'major'}),measure(8,4,{volta:[2]}),measure(12,3,{numerator:3})],[
    note(0,1,60),note(2,2,67,{tieStart:true,string:1}),note(4,2,67,{tieEnd:true,string:1}),
    note(6,1,62),note(8,2,67,{tieEnd:true,string:1}),note(10,1,64),note(13,.5,65),
  ],{tempoMap:[{beat:5,bpm:60}]});
  const xml=await parseMusicXml(decode.decode(scoreToXml(source)));
  assert.deepEqual(xml.measures.map(({repeatStart,repeatEnd,volta})=>[repeatStart,repeatEnd,volta]),
    [[true,undefined,undefined],[undefined,2,[1]],[undefined,undefined,[2]],[undefined,undefined,undefined]]);
  const expect=[[0,1,60],[2,4,67],[6,1,62],[8,1,60],[10,4,67],[14,1,64],[17,.5,65]];
  assert.deepEqual(sounds(performedScoreTiming(source).notes),expect);
  assert.deepEqual(sounds(performedScoreTiming(xml).notes),expect);
  const bytes=scoreToMidi(source), binary=new Midi(bytes), parsed=await parseMidi(bytes);
  assert.deepEqual(sounds(parsed.parts.flatMap(part=>part.notes)),expect);
  assert.deepEqual(parsed.tempoMap.map(({beat,bpm})=>[beat,Math.round(bpm)]),[[0,120],[5,60],[8,120]]);
  assert.deepEqual(binary.header.keySignatures.map(({ticks,key,scale})=>[ticks/binary.header.ppq,key,scale]),[[0,'F','minor'],[4,'F','major'],[8,'F','minor']]);
  assert.deepEqual(parsed.measures.map(({start,length,numerator})=>[start,length,numerator]),[[0,4,4],[4,4,4],[8,4,4],[12,4,4],[16,3,3]]);
  assert.equal(binary.tracks[0].endOfTrackTicks,19*binary.header.ppq);
  const practice=planPractice(source,{lastMeasure:4});
  const intervals=binary.tracks.flatMap(track=>track.notes).map(({time,duration,midi})=>[time,duration,midi]);
  assert.deepEqual(intervals,practice.notes.map(({time,duration,midi})=>[time,duration,midi]));
});

test('MIDI spans changing meter with later attacks, supports overlapping unisons and retains the silent end',async()=>{
  const source=score([measure(0,1),measure(1),measure(5,3,{numerator:3})],[
    note(0,6,60,{string:3,velocity:.5}),note(1,2,60,{string:2}),note(3,1,60,{string:2}),note(6,.5,62),
  ]);
  const bytes=scoreToMidi(source), imported=await parseMidi(bytes), raw=new Midi(bytes);
  assert.deepEqual(sounds(imported.parts.flatMap(part=>part.notes)),[[0,6,60],[1,2,60],[3,1,60],[6,.5,62]]);
  assert.deepEqual(imported.measures.map(({start,length})=>[start,length]),[[0,1],[1,4],[5,3]]);
  assert.equal(new Set(raw.tracks.map(track=>track.channel)).size,2);
  assert.equal(new Set(raw.tracks.map(track=>track.instrument.number)).size,1);
  assert.equal(raw.tracks[0].endOfTrackTicks,8*raw.header.ppq);
  assert.ok(Math.abs(imported.parts.flatMap(part=>part.notes).find(row=>row.beat===0).velocity-.5)<.01);
});

test('MusicXML retains harmony-only bars and MIDI asks for real timing and sounding notes',async()=>{
  const source=score([measure(0)],[]);
  source.parts[0].chords=[{beat:.5,symbol:'Ebb7/Gbb'},{beat:2,symbol:'N.C.'}];
  const xml=await parseMusicXml(decode.decode(scoreToXml(source)));
  assert.deepEqual(xml.parts[0].chords,source.parts[0].chords);
  assert.throws(()=>scoreToMidi(source),/klinkende noten nodig/);
  source.rhythmUnknown=true;
  assert.throws(()=>scoreToMidi(source),/geen vaste speeltijden/);
});

test('MusicXML keeps a 6/9 quality separate from any slash bass',async()=>{
  const source=score([measure(0)],[]);
  source.parts[0].chords=[{beat:0,symbol:'C6/9'},{beat:1,symbol:'C6/9/G'},{beat:2,symbol:'C/E'},{beat:3,symbol:'F#6/9/Bbb'}];
  const xml=decode.decode(scoreToXml(source));
  const harmonies=new XMLParser({ignoreAttributes:false}).parse(xml)['score-partwise'].part.measure.harmony;
  assert.equal(harmonies[0].kind['#text'],'major-sixth');
  assert.equal(harmonies[0].kind['@_text'],'6/9');
  assert.deepEqual(harmonies[0].degree,{'degree-value':9,'degree-alter':0,'degree-type':'add','@_print-object':'no'});
  assert.equal(harmonies[1].bass['bass-step'],'G');
  assert.equal(harmonies[1].degree['degree-value'],9);
  assert.equal(harmonies[1].offset,9600);
  const parsed=await parseMusicXml(xml);
  assert.deepEqual(parsed.parts[0].chords,source.parts[0].chords);
});

test('MusicXML keeps editable chord qualities and written shorthand without a guessed root',async()=>{
  const source=score([measure(0),measure(4)],[]);
  source.parts[0].chords=[
    {beat:0,symbol:'C△7'},
    {beat:1,symbol:'D−7'},
    {beat:2,symbol:'G7(b9,#11)/B'},
    {beat:3.5,symbol:'7'},
    {beat:5,symbol:'Am7 / E'},
  ];
  const xml=decode.decode(scoreToXml(source));
  assert.match(xml,/<direction id="gc-chord-shorthand-4" placement="above"><direction-type><words>7<\/words><\/direction-type><offset>33600<\/offset><\/direction>/);
  assert.equal(xml.match(/<harmony>/g)?.length,4);
  const reopened=await parseMusicXml(xml);
  assert.deepEqual(reopened.parts[0].chords,[
    ...source.parts[0].chords.slice(0,-1),{beat:5,symbol:'Am7/E'},
  ]);
  assert.deepEqual(reopened.warnings,[]);
});

test('MusicXML roundtrips edited sections and barlines alongside repeat endings and tempi',async()=>{
  const source=score([
    measure(0,4,{repeatStart:true,sectionLetter:'B',sectionName:'Bridge & terug',text:'Collectief <zacht>',breakMark:true}),
    measure(4,4,{volta:[1],repeatEnd:2,beginBarline:'double'}),
    measure(8,4,{volta:[2],doubleBarline:true,beginBarline:'none'}),
    measure(12,4,{section:'Coda',beginBarline:'single',finalBarline:true}),
    measure(16,4,{beginBarline:'none',endBarline:'none'}),
    measure(20,4,{endBarline:'single'})
  ],[note(0,4,60),note(4,4,64),note(8,4,67)],{tempoMap:[{beat:5,bpm:150}]});
  const xml=decode.decode(scoreToXml(source));
  assert.match(xml,/<rehearsal>B<\/rehearsal>/);
  assert.match(xml,/<words>Bridge &amp; terug<\/words>/);
  assert.match(xml,/<words>Collectief &lt;zacht&gt;<\/words>/);
  assert.match(xml,/<direction id="gc-break-1" placement="above"><direction-type><words>Break<\/words><\/direction-type><\/direction>/);
  assert.match(xml,/<barline location="left"><bar-style>light-light<\/bar-style><ending number="1" type="start"\/>/);
  assert.match(xml,/<barline location="left"><bar-style>none<\/bar-style><ending number="2" type="start"\/>/);
  assert.match(xml,/<ending number="1" type="stop"\/><repeat direction="backward"\/>/);
  assert.match(xml,/<bar-style>light-light<\/bar-style><ending number="2" type="discontinue"\/>/);
  assert.match(xml,/<barline location="right"><bar-style>none<\/bar-style><\/barline>/);
  assert.match(xml,/<barline location="right"><bar-style>regular<\/bar-style><\/barline>/);
  const reopened=await parseMusicXml(xml);
  const symbols=({repeatStart,repeatEnd,volta,beginBarline,endBarline,doubleBarline,finalBarline,sectionLetter,sectionName,section,breakMark,text}) =>
    ({repeatStart,repeatEnd,volta,beginBarline,endBarline,doubleBarline,finalBarline,sectionLetter,sectionName,section,breakMark,text});
  assert.deepEqual(reopened.measures.map(symbols),source.measures.map(symbols));
  assert.deepEqual(reopened.tempoMap,[{beat:0,bpm:120},{beat:5,bpm:150}]);
  assert.deepEqual(sounds(reopened.parts[0].notes),sounds(source.parts[0].notes));
});
