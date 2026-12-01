import test from 'node:test';
import assert from 'node:assert/strict';
import {parseManualPart,compileManualPart,MANUAL_ENTRY_EXAMPLE} from '../src/manual-score-entry.mjs';
import {verifyScore} from '../src/project.mjs';
import {scoreToXml,scoreToMidi} from '../src/export.mjs';
import {parseMusicXml,parseMidi} from '../src/sources.mjs';

test('readable manual rows compile explicit notes, gaps, harmonies and original measure labels',()=>{
 const p=compileManualPart(MANUAL_ENTRY_EXAMPLE);assert.equal(p.measures.length,2);assert.deepEqual(p.measures.map(m=>[m.start,m.length,m.label]),[[0,4,'1'],[4,4,'2']]);assert.deepEqual(p.notes.map(n=>[n.beat,n.duration,n.midi]),[[0,.5,77],[.5,.5,76],[2,2,72],[4,4,77]]);assert.deepEqual(p.chords.map(c=>[c.beat,c.duration,c.symbol]),[[0,2,'F'],[2,2,'C7'],[4,4,'F']]);assert.equal(p.measures[0].repeatStart,true);assert.equal(p.measures[1].repeatEnd,2);assert.equal(p.measures[1].finalBarline,true);
});

test('written guitar octaves convert once to sounding pitch and preserve enharmonic spelling',()=>{
 const p=compileManualPart('1 | 0:B#4/1 1:Cb5/1 2:F5/2 | 0:C | key=F',{writtenOctaveShift:12});
 assert.deepEqual(p.notes.map(n=>n.midi),[60,59,65]);assert.deepEqual(p.notes.map(n=>n.spelling),[{step:'B',alter:1,octave:3},{step:'C',alter:-1,octave:4},{step:'F',alter:0,octave:4}]);
 assert.equal(parseManualPart('1 | 0:F5/4 | |',{writtenOctaveShift:2}).valid,false);
});

test('pitch tokens are explicit scientific pitches rather than guessed key-signature accidentals',()=>{
 const p=compileManualPart('1 | 0:B4/1 1:Bb4/1 2:E4/1 3:Eb4/1 | 0:Bb | key=Bb');assert.deepEqual(p.notes.map(n=>n.midi),[71,70,64,63]);assert.deepEqual(p.notes.map(n=>n.spelling.alter),[0,-1,0,-1]);
});

test('a pickup and subsequent meter/key/tempo changes retain exact quarter-beat timing',()=>{
 const p=compileManualPart('0 | 0:C4/1 | | length=1;meter=4/4;key=Am;tempo=84\n1 | 0:A4/3 | 0:Am | meter=3/4\n2 | 0:Bb4/1.5 | 0:Bb | meter=3/8;key=Bb;tempo=120');
 assert.deepEqual(p.measures.map(m=>[m.start,m.length,m.numerator,m.denominator,m.key,m.mode]),[[0,1,4,4,'A','minor'],[1,3,3,4,'A','minor'],[4,1.5,3,8,'Bb','minor']]);assert.deepEqual(p.tempoMap,[{beat:0,bpm:84},{beat:4,bpm:120}]);
});

test('explicit major mode can be set when a minor passage changes to major',()=>{
 const p=compileManualPart('1 | 0:A4/4 | 0:Am | key=Am\n2 | 0:C5/4 | 0:C | key=C;mode=major');assert.equal(p.measures[1].mode,'major');assert.equal(parseManualPart('1 | | | key=Am;mode=major').valid,false);
});

test('a typed slash bass and 6/9 are chord names and their durations run to the next authored change',()=>{
 const p=compileManualPart('1 | | 0:C6/9/E 2:G7 |\n2 | | |\n3 | | 0:N.C. |');assert.deepEqual(p.chords.map(c=>[c.beat,c.duration,c.symbol]),[[0,2,'C6/9/E'],[2,6,'G7'],[8,4,'N.C.']]);assert.equal(p.notes.length,0,'Manual harmony must not generate accompaniment.');
});

test('bracketed simultaneous tones and voice/staff suffixes remain independent explicit events',()=>{
 const p=compileManualPart('1 | 0:[F4,A4,C5]/2 2:D5/2@2.1 | 0:F 2:Dm |');assert.deepEqual(p.notes.map(n=>n.midi),[65,69,72,74]);assert.equal(p.notes[3].voice,'2');assert.equal(p.notes[3].staff,1);
 assert.equal(parseManualPart('1 | 0:[C4,C4]/4 | |').valid,false);
});

test('a rest creates a gap and cannot overlap a note in the same voice',()=>{
 const p=compileManualPart('1 | 0:-/1 1:C4/1 2:r/2 | |');assert.equal(p.rests.length,2);assert.deepEqual(p.notes.map(n=>[n.beat,n.duration]),[[1,1]]);
 assert.equal(parseManualPart('1 | 0:-/2 1:C4/1 | |').valid,false);
 assert.equal(compileManualPart('1 | 0:-/4@1 0:C4/4@2 | |').notes.length,1);
});

test('outbound ties join matching notes across a barline and preserve their explicit durations',()=>{
 const p=compileManualPart('1 | 0:F4/4~ | 0:F |\n2 | 0:F4/2 2:G4/2 | |');assert.equal(p.notes[0].tieStart,true);assert.equal(p.notes[1].tieEnd,true);assert.equal(p.notes[0].duration,4);assert.equal(p.notes[1].duration,2);
 const bad=parseManualPart('1 | 0:F4/4~ | |\n2 | 0:G4/4 | |');assert.equal(bad.valid,false);assert.equal(bad.errors[0].line,1);assert.match(bad.errors[0].message,/aansluitende/);
});

test('tuplets use the actual duration once and separately describe written duration',()=>{
 const p=compileManualPart('1 | 0:C5/2/3{3:2} 2/3:D5/2/3{3:2} 4/3:E5/2/3{3:2} 2:-/2 | |');assert.deepEqual(p.notes.map(n=>n.duration),[2/3,2/3,2/3]);assert.deepEqual(p.notes.map(n=>n.writtenDuration),[1,1,1]);assert.ok(p.notes.every(n=>n.tuplet.actual===3&&n.tuplet.normal===2));assert.equal(p.notes[2].beat,4/3);
});

test('printed form marks, quoted annotations and both start-barline spellings are supported',()=>{
 const p=compileManualPart('A | | | startBarline=double;repeatStart;sectionLetter=A;sectionName="Intro; zacht";text="A | B";segno\nB | | | repeatEnd=3;volta=1,2;endingText="Eerste en tweede";toCoda;dalSegno=coda\nC | | | coda;finalBarline;endBarline=single');
 assert.equal(p.measures[0].beginBarline,'double');assert.equal(p.measures[0].sectionName,'Intro; zacht');assert.equal(p.measures[0].text,'A | B');assert.equal(p.measures[0].segno,true);assert.deepEqual(p.measures[1].volta,[1,2]);assert.equal(p.measures[1].dalSegno,'coda');assert.equal(p.measures[2].coda,true);
});

test('source text is never evaluated and unsupported features report the actual input line',()=>{
 const p=parseManualPart('// A hand-entered measure\n1 | 0:C4/4 | 0:C |\n2 | | | unknownField=someValue\n3 | 0:H4/4 | |');assert.equal(p.valid,false);assert.deepEqual(p.errors.map(e=>e.line),[3,4]);assert.match(p.errors[0].message,/unknownField/);assert.match(p.errors[1].message,/toon|spelling|noot|pitch/i);assert.throws(()=>compileManualPart('1 | 0:C4/0 | |'),/Regel 1/);
});

test('malformed ranges, duplicate harmony onsets and unknown chords cannot silently commit',()=>{
 for(const text of ['1 | 3:C4/2 | |','1 | -1:C4/1 | |','1 | 0:C4/4 | 0:C 0:G |','1 | | 0:H7 |','1 | | | meter=3/3','1 | | | repeatEnd=1','1 | | | beginBarline=double;startBarline=single','1 | 0:C4/4 | | length=5'])assert.equal(parseManualPart(text).valid,false,text);
 const opaque=compileManualPart('1 | | 0:UnknownChord |',{allowUnknownChords:true});assert.equal(opaque.chords[0].symbol,'UnknownChord');assert.equal(opaque.warnings.length,1);
 const alt=compileManualPart('1 | 0:E4/4 | 0:C7alt |');assert.equal(alt.warnings.length,1);assert.equal(alt.notes.length,1);
});

test('manual entry does not mutate options or infer notes in empty rows',()=>{
 const options={meter:[3,4],key:'F',mode:'major',tempo:100},before=structuredClone(options);const p=compileManualPart('1 | | |\n2 | 0:C4/3 | |',options);assert.deepEqual(options,before);assert.equal(p.notes.length,1);assert.equal(p.notes[0].beat,3);assert.equal(p.chords.length,0);assert.equal(p.measures[0].length,3);
});

test('whitespace in explicit pitch groups and chord degrees is lexical data, not an import format',()=>{
 const p=compileManualPart('1 | 0:[C4, E4, G4]/4 | 0:C[1, 3, 5] | text="<script> stays literal"');assert.deepEqual(p.notes.map(n=>n.midi),[60,64,67]);assert.equal(p.chords[0].symbol,'C[1, 3, 5]');assert.equal(p.measures[0].text,'<script> stays literal');
 assert.equal(parseManualPart('1 | 0:C4/0.5 0.25:C4/0.5 | |').valid,false);
});

test('invalid options and excessive total time fail during compilation rather than later export',()=>{
 for(const options of [{tempo:0},{meter:[4,3]},{mode:'dorian'},{writtenOctaveShift:2},{key:'H'}])assert.equal(parseManualPart('1 | | |',options).valid,false);
 const long=Array.from({length:400},(_,i)=>`${i+1} | | | meter=32/1`).join('\n'),result=parseManualPart(long);assert.equal(result.valid,false);assert.ok(result.errors.some(e=>e.message.includes('50000')));assert.equal(parseManualPart('').valid,false);
});

test('prepared manual pitches, timing, tuplets and ties produce standard score/XML/MIDI data',async()=>{
 const p=compileManualPart('1 | 0:C4/1 1:D4/1 2:E4/2~ | 0:C | key=C\n2 | 0:E4/4 | 0:C |');
 const score={title:'Handmatig ingevoerd',key:p.key,mode:p.mode,tempo:p.tempo,tempoMap:p.tempoMap,measures:p.measures,parts:[{id:'hand',name:'Handmatig',instrument:'other',program:65,clef:'treble',notes:p.notes,chords:p.chords}]};assert.doesNotThrow(()=>verifyScore(score));
 const xml=new TextDecoder().decode(scoreToXml(score));assert.match(xml,/<tied[^>]*type="start"/);assert.match(xml,/<tied[^>]*type="stop"/);const reopened=await parseMusicXml(xml);assert.deepEqual(reopened.parts[0].notes.map(n=>[n.beat,n.duration,n.midi]),p.notes.map(n=>[n.beat,n.duration,n.midi]));
 const midi=await parseMidi(scoreToMidi(score));assert.deepEqual(midi.parts[0].notes.map(n=>[n.beat,n.duration,n.midi]),[[0,1,60],[1,1,62],[2,6,64]]);
});
