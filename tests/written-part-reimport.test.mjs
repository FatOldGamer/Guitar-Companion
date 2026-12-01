import test from 'node:test';
import assert from 'node:assert/strict';
import {parseMusicXml,parseMidi} from '../src/sources.mjs';
import {scoreToXml,scoreToMidi} from '../src/export.mjs';
import {scoreInWrittenPitch} from '../src/written-part.mjs';
import {parseProject,projectBytes} from '../src/project.mjs';

const fixture=notationTransposition=>({title:'Zelf geschreven instrumentpartij',key:'F',tempo:90,measures:[{start:0,length:4,numerator:4,denominator:4,key:'F'},{start:4,length:4,numerator:4,denominator:4}],parts:[{
 id:'p',name:'Geschreven partij',instrument:'other',program:notationTransposition==='b-flat'?56:65,clef:'treble',clefLine:2,notationTransposition,composed:true,key:'F',notes:[
 {beat:0,duration:1,midi:77,spelling:{step:'F',alter:0,octave:5}},
 {beat:1,duration:1,midi:71,spelling:{step:'C',alter:-1,octave:5},accidental:'flat'}],chords:[{beat:0,symbol:'F7/Ab'}]}]});
const music=score=>score.parts[0].notes.map(n=>[n.beat,n.duration,n.midi,n.spelling]);
const xml=score=>new TextDecoder().decode(scoreToXml(score));
test('our composed constant Bb/Eb G-clef parts reopen in written pitch with exact concert MIDI, key, harmony and chromatic spelling',async()=>{
 for(const preset of ['b-flat','e-flat']){
  const source=fixture(preset),before=structuredClone(source),written=scoreInWrittenPitch(source),loaded=await parseMusicXml(xml(source)),part=loaded.parts[0];
  assert.equal(part.notationTransposition,preset);assert.equal(part.sourceNotation.display,'written-preset');assert.equal(part.writtenOctaveShift,0);assert.equal(loaded.key,'F');assert.equal(part.chords[0].symbol,'F7/Ab');assert.deepEqual(music(loaded),music(source));
  assert.deepEqual(music(scoreInWrittenPitch(loaded)),music(written));assert.equal(scoreInWrittenPitch(loaded).key,preset==='b-flat'?'G':'D');assert.equal(scoreInWrittenPitch(loaded).parts[0].notes[0].midi,preset==='b-flat'?79:86);
  assert.equal((await parseMidi(scoreToMidi(loaded))).parts[0].notes[0].midi,77);assert.deepEqual(source,before);assert.deepEqual(parseProject(projectBytes(loaded,part.id,{},{})).score,loaded);
  const again=await parseMusicXml(xml(loaded));assert.equal(again.parts[0].notationTransposition,preset);assert.deepEqual(music(again),music(source));assert.equal(again.warnings.some(w=>w.includes('Dit blad gebruikt concertnotatie')),false);
 }
});
test('ordinary or varying/staff-specific/octave-clef sources keep explicit concert fallback rather than guessing a written preset',async()=>{
 const original=xml(fixture('b-flat'));
 const cases=[
  original.replace(/<miscellaneous-field name="guitarist-companion-composed-parts">.*?<\/miscellaneous-field>/,''),
  original.replace('<transpose>','<transpose number="1">'),
  original.replace('<measure number="2">','<measure number="2"><attributes><transpose><diatonic>-5</diatonic><chromatic>-9</chromatic></transpose></attributes>'),
  original.replace('<measure number="2">','<measure number="2"><attributes><clef><sign>F</sign><line>4</line></clef></attributes>'),
  original.replace('<sign>G</sign><line>2</line>','<sign>G</sign><line>2</line><clef-octave-change>0</clef-octave-change>')];
 for(const input of cases){const score=await parseMusicXml(input);assert.equal(score.parts[0].notationTransposition,undefined);assert.equal(score.parts[0].sourceNotation.display,'concert');assert.equal(score.parts[0].notes[0].midi,77);assert.ok(score.warnings.some(w=>w.includes('concertnotatie')));}
});
test('archived preset metadata alone cannot opt a concert document into transposed display',async()=>{
 const once=await parseMusicXml(xml(fixture('b-flat'))),output=xml(once).replace(/<transpose>.*?<\/transpose>/g,''),loaded=await parseMusicXml(output);
 assert.equal(loaded.parts[0].notationTransposition,undefined);assert.equal(loaded.parts[0].sourceNotation.display,'concert');
});
