import test from 'node:test';
import assert from 'node:assert/strict';
import { chordChanges, chordOverview, formatChordLabel, measureSegments, signatureFor, writtenPitch,notationInstrument,notationPitchDescription,percussionWrittenPitch,noteEntrySlots } from '../src/notation.mjs';
import { chordReminderScope, indexChordDisplay } from '../src/chord-display.mjs';
import { parseChord } from '../src/arrangement.mjs';

test('engraving represents dots and short notes without changing the measure clock', () => {
  const notes = [
    { beat:0,duration:1.5,midi:40 },
    { beat:1.5,duration:1/32,midi:45 },
    { beat:1.53125,duration:2.46875,midi:43 },
  ];
  const { segments, approximate } = measureSegments(notes,{ start:0,length:4 });
  assert.equal(approximate,false);
  assert.deepEqual(segments.slice(0,2).map(({ beat,end,value,dots }) => ({ beat,end,value,dots })),[
    { beat:0,end:1.5,value:'q',dots:1 },
    { beat:1.5,end:1.53125,value:'128',dots:0 },
  ]);
  assert.equal(segments.at(-1).end,4);
  assert.equal(segments.at(-1).pitches[0],notes[2]);
});

test('uses actual written tuplet lengths and keeps a tie across a measure boundary', () => {
  const ratio = { actual:3,normal:2 };
  const notes = Array.from({ length:3 },(_,index) => ({ beat:index/3,duration:1/3,midi:60+index,tuplet:ratio }));
  notes.push({ beat:3,duration:2,midi:62 });
  const left = measureSegments(notes,{ start:0,length:4 });
  const right = measureSegments(notes,{ start:4,length:4 });
  assert.equal(left.approximate,false);
  assert.deepEqual(left.segments.slice(0,3).map(segment => [segment.value,segment.dots,segment.ratio]),Array(3).fill(['8',0,ratio]));
  assert.equal(left.segments.at(-1).pitches[0],right.segments[0].pitches[0]);
  assert.equal(left.segments.at(-1).end,right.segments[0].beat);
});

test('an unsupported subdivision retains the authored note attacks for the warning and anchors', () => {
  const notes = [{ beat:0,duration:.007,midi:60 },{ beat:.007,duration:.003,midi:61 }];
  const result = measureSegments(notes,{ start:0,length:1 });
  assert.equal(result.approximate,true);
  assert.deepEqual(result.segments.slice(0,2).map(segment => [segment.beat,segment.pitches[0].midi]),[[0,60],[.007,61]]);
  assert.equal(result.segments.at(-1).end,1);
});

test('spells keys with characteristic sharps and flats while keeping the written octave', () => {
  assert.equal(writtenPitch(72,'C#'),'b#/4');
  assert.equal(writtenPitch(59,'Cb'),'cb/4');
  assert.equal(writtenPitch(53,'F#'),'e#/3');
  assert.equal(writtenPitch(70,'Bb'),'bb/4');
  assert.equal(writtenPitch(40,'C',12),'e/3');
});

test('reviewed enharmonic spellings take priority only while matching concert MIDI', () => {
  const spelling = { step:'F',alter:1,octave:4 };
  assert.equal(writtenPitch(66,'F',12,spelling),'f#/5');
  assert.equal(writtenPitch(65,'F',12,spelling),'f/5');
  assert.equal(writtenPitch(66,'F',12,{ step:'F',alter:2,octave:4 }),'gb/5');
  assert.equal(writtenPitch(60,'C',0,{ step:'B',alter:1,octave:3 }),'b#/3');
});

test('a spellable enharmonic key keeps the same tonic and mode on the sheet', () => {
  assert.equal(signatureFor({ key:'Db',mode:'minor' }),'C#m');
  assert.equal(signatureFor({ key:'G♭m' }),'F#m');
  assert.equal(signatureFor({ key:'Db',mode:'major' }),'Db');
  assert.equal(signatureFor({ key:'B#',mode:'major' }),'C');
});

test('chord changes keep the first appearance, slash bass, quality and return after a chord or no-chord marker',()=>{
  const symbols=['F','f','Fmaj','F/A','F/A','Fmaj7','FΔ7','N.C.','N.C.','F','G7','F'];
  const chords=symbols.map((symbol,index)=>({symbol,beat:index*2,authoredGrip:{frets:[index,null,7,null,null,null]}}));
  assert.deepEqual(chordChanges(chords).map(chord=>chord.beat),[0,6,10,14,18,20,22]);
  assert.deepEqual(chords.map(chord=>chord.symbol),symbols);
});

test('chord reminders reuse active harmony at a bar start without inventing chord onsets', () => {
  const grid = Array.from({length:8},(_,index) => ({ start:index * 4,length:4 }));
  const first = { beat:2,symbol:'C7',editId:'first' };
  const repeated = { beat:8,symbol:'C7',editId:'repeated' };
  const second = { beat:13,symbol:'F7',duration:5 };
  const silence = { beat:24,symbol:'N.C.' };
  const chords = [first,repeated,second,silence];
  const before = structuredClone(chords);
  const shown = chordChanges(chords);
  const bars = indexChordDisplay(grid,chords,shown);
  assert.deepEqual(bars.map(bar=>bar.chords),[[first],[],[],[second],[],[],[silence],[]]);
  assert.deepEqual(bars.map(bar=>bar.reminder),[
    null,{source:first,beat:4,carried:true},{source:repeated,beat:8,carried:false},
    {source:repeated,beat:12,carried:true},{source:second,beat:16,carried:true},null,null,null,
  ]);
  assert.deepEqual(chords,before);
  assert.deepEqual(chordReminderScope({}),{measure:false,system:false,page:false});
  assert.deepEqual(chordReminderScope({chordsOnEveryPage:true}),{measure:false,system:false,page:true});
  assert.deepEqual(chordReminderScope({chordsOnEverySystem:true}),{measure:false,system:true,page:true});
  assert.deepEqual(chordReminderScope({chordsOnEveryMeasure:true}),{measure:true,system:true,page:true});
  assert.deepEqual(chordReminderScope({chordsOnEveryMeasure:true,chordsOnChangeOnly:false}),{measure:false,system:false,page:false});
});

test('chord overview shows a single actual full grip and leaves isolated walkdown notes label-only', () => {
  const tuning = [40,45,50,55,59,64];
  const chord = (beat,symbol,frets) => frets.flatMap((fret,index) => fret === null ? [] : [{ beat,duration:1,
    midi:tuning[index]+fret,string:6-index,fret,role:'accompaniment',chord:symbol }]);
  const frets = [0,2,0,1,0,null];
  const part = { tuning,chords:[{ beat:0,symbol:'E7' },{ beat:2,symbol:'D7' },{ beat:4,symbol:'E7' }],notes:[
    ...chord(0,'E7',[0,null,0,1,null,null]),
    { beat:2,duration:1,midi:50,string:4,fret:0,role:'walkdown' },
    ...chord(4,'E7',frets),
  ] };
  assert.deepEqual(chordOverview(part),[{ symbol:'E7',frets },{ symbol:'D7',frets:null }]);
  assert.deepEqual(chordOverview(part,'alphabetical').map(chord => chord.symbol),['D7','E7']);
});

test('a source chord yields a diagram only for a coherent, simultaneous fingering', () => {
  const tuning = [40,45,50,55,59,64], frets = [null,10,9,7,8,null];
  const part = { tuning,chords:[{ beat:0,symbol:'G' }],notes:frets.flatMap((fret,index) => fret === null ? [] : [{ beat:0,duration:1,midi:tuning[index]+fret,string:6-index,fret }]) };
  assert.deepEqual(chordOverview(part),[{ symbol:'G',frets }]);
  part.notes[0].midi += 1;
  assert.deepEqual(chordOverview(part),[{ symbol:'G',frets:null }]);
});

test('differently styled chord names preserve pitch classes, extensions and slash bass', () => {
  const styles = ['standard','rock','acoustic','jazz','blues','classical'];
  const authored = ['Bbmaj7/D','Cmmaj7','F#m7','Gdim7','Bbø7','Caug','Db7(#9,b13)','C6/9','Bbb'];
  for (const style of styles) for (const symbol of authored) {
    const original = parseChord(symbol);
    const label = parseChord(formatChordLabel(symbol,style));
    assert.ok(label,`${style}: ${symbol}`);
    assert.deepEqual([label.root,label.bass,label.intervals],[original.root,original.bass,original.intervals]);
  }
  assert.equal(formatChordLabel('Bbmaj7/D','jazz'),'B♭Δ7/D');
  assert.equal(formatChordLabel('Bbmaj7/D','rock'),'BbM7/D');
  assert.equal(formatChordLabel('F#m7','classical'),'F♯min7');
  assert.equal(formatChordLabel('Onbekend','jazz'),'Onbekend');
});

test('explicit manual fingering follows each actual grip into the overview without conflating variants',()=>{
  const tuning=[40,45,50,55,59,64],frets=[null,3,2,0,1,0];
  const part={tuning,chords:[{beat:0,symbol:'C'},{beat:4,symbol:'C'}],notes:[0,4].flatMap(beat=>frets.flatMap((fret,index)=>fret===null?[]:[{beat,duration:4,midi:tuning[index]+fret,string:6-index,fret,role:'accompaniment',chord:'C'}]))};
  const before=structuredClone(part);
  assert.deepEqual(chordOverview(part),[{symbol:'C',frets}]);
  const settings={fingeringOverrides:[{beat:0,fingers:[0,3,0,0,0,0]},{beat:4,fingers:[0,4,0,0,0,0]}]};
  const result=chordOverview(part,'appearance',settings);
  assert.equal(result.length,2);
  assert.deepEqual(result.map(row=>[row.beat,row.frets,row.fingers[1]]),[[0,frets,3],[4,frets,4]]);
  assert.deepEqual(part,before);
  const invalid={fingeringOverrides:[{beat:0,fingers:[0,1,0,0,4,0]}]};
  assert.deepEqual(chordOverview(part,'appearance',invalid),[{symbol:'C',frets}]);
});

test('notation uses the actual instrument clef and string count, with no fabricated TAB on wind or percussion parts',()=>{
  const guitar=notationInstrument({instrument:'guitar'},{notation:'both'});assert.equal(guitar.tab,true);assert.equal(guitar.staff,true);assert.equal(guitar.octaveShift,12);assert.equal(guitar.stringCount,6);
  const viola=notationInstrument({instrument:'other',program:41,clef:'alto'},{notation:'tab'});assert.equal(viola.clef,'alto');assert.equal(viola.tab,false);assert.equal(viola.staff,true);assert.equal(viola.octaveShift,0);
  const bass=notationInstrument({instrument:'bass',program:33,tuning:[28,33,38,43]},{notation:'both'});assert.equal(bass.clef,'bass');assert.equal(bass.tab,true);assert.equal(bass.stringCount,4);
  assert.equal(notationInstrument({instrument:'other',clef:'C',clefLine:4},{notation:'staff'}).clef,'tenor');
  assert.equal(notationInstrument({instrument:'other',clef:'bass'},{clef:'treble'}).clef,'treble');
  const drums=notationInstrument({instrument:'drums'},{notation:'both'});assert.equal(drums.clef,'percussion');assert.equal(drums.tab,false);assert.equal(drums.staff,true);
});

test('unpitched GM keys keep concrete staff positions independently from sounding pitch or source-authored display positions',()=>{
  assert.equal(percussionWrittenPitch({midi:36}),'f/4');assert.equal(percussionWrittenPitch({midi:38}),'c/5');assert.equal(percussionWrittenPitch({midi:42}),'g/5/X');assert.equal(percussionWrittenPitch({midi:81}),'a/5/X');
  assert.equal(percussionWrittenPitch({midi:38,displayStep:'E',displayOctave:5}),'e/5');
  assert.equal(percussionWrittenPitch({midi:42,displayStep:'D',displayOctave:5,displayHead:'normal'}),'d/5');
});

test('rest and empty-measure entry positions cover existing written time without creating notes or changing the meter',()=>{
  const measure={start:8,length:3,numerator:3,denominator:4},before=structuredClone(measure);
  assert.deepEqual(noteEntrySlots([],measure),[{beat:8,duration:1},{beat:9,duration:1},{beat:10,duration:1}]);
  const slots=noteEntrySlots([{beat:8,end:8.5},{beat:8.5,end:11}],measure);
  assert.deepEqual(slots.map(s=>s.beat),[8,8.5,9,10]);assert.equal(slots.reduce((n,s)=>n+s.duration,0),3);assert.deepEqual(measure,before);
  assert.throws(()=>noteEntrySlots([],measure,0),/tijdstap/);
});

test('a transposing instrument sound never claims native written notation, while explicit octave notation states its actual direction',()=>{
  assert.equal(notationPitchDescription({instrument:'other',program:65,name:'Altsaxofoon',notationTranspose:{diatonic:-5,chromatic:-9,octaveChange:0}}),'Concertnotatie · klinkende tonen');
  assert.equal(notationPitchDescription({instrument:'bass'}),'Concertnotatie · klinkende tonen');
  assert.equal(notationPitchDescription({instrument:'other',program:43,writtenOctaveShift:12}),'Noten klinken een octaaf lager');
  assert.equal(notationPitchDescription({instrument:'other',writtenOctaveShift:-24}),'Noten klinken 2 octaven hoger');
  assert.equal(notationPitchDescription({instrument:'guitar'}),'Noten klinken een octaaf lager');
  assert.equal(notationPitchDescription({instrument:'drums'}),'');
});
