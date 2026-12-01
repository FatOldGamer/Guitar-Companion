import test from 'node:test';
import assert from 'node:assert/strict';
import {parseMusicXml,parseMidi} from '../src/sources.mjs';
import {scoreToXml,scoreToMidi} from '../src/export.mjs';
import {parseProject,projectBytes} from '../src/project.mjs';
import {instrumentDefinition} from '../src/instruments.mjs';
import {validSourceNotation} from '../src/source-notation.mjs';
const xml=({name='Klarinet',program=72,step='C',octave=5,transpose='<diatonic>-1</diatonic><chromatic>-2</chromatic>',clefOctave='',second='' }={})=>`<score-partwise><work><work-title>Bronnotatie</work-title></work><part-list><score-part id="P1"><part-name>${name}</part-name><midi-instrument><midi-program>${program}</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><key><fifths>0</fifths></key><clef><sign>G</sign><line>2</line>${clefOctave}</clef>${transpose?`<transpose>${transpose}</transpose>`:''}</attributes><harmony><root><root-step>C</root-step></root><kind>major</kind></harmony><note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>4</duration></note></measure>${second}</part></score-partwise>`;

test('Bb and Eb source intervals retain concert notes, keys and harmony with an explicit export label and provenance',async()=>{
 for(const [transpose,midi,key]of[['<diatonic>-1</diatonic><chromatic>-2</chromatic>',70,'Bb'],['<diatonic>-5</diatonic><chromatic>-9</chromatic>',63,'Eb']]){
  const score=await parseMusicXml(xml({transpose})),part=score.parts[0];assert.equal(part.notes[0].midi,midi);assert.equal(score.key,key);assert.equal(part.chords[0].symbol,key);assert.equal(part.writtenOctaveShift,0);assert.equal(part.sourceNotation.display,'concert');assert(score.warnings.some(w=>w.includes('concertnotatie')));
  const saved=parseProject(projectBytes(score,part.id,{mode:'original'},{}));assert.deepEqual(saved.score.parts[0].sourceNotation,part.sourceNotation);
  const exported=new TextDecoder().decode(scoreToXml(score));assert.match(exported,/Concertnotatie · klinkende tonen/);assert.doesNotMatch(exported,/<transpose>/);const reopened=await parseMusicXml(exported);assert.equal(reopened.parts[0].notes[0].midi,midi);assert.equal(reopened.key,key);assert.equal(reopened.parts[0].chords[0].symbol,key);assert.deepEqual(reopened.parts[0].sourceNotation,part.sourceNotation);assert.equal((await parseMidi(scoreToMidi(score))).parts[0].notes[0].midi,midi);
 }
});
test('a constant explicit octave source restores the written octave once and roundtrips MIDI unchanged',async()=>{
 const score=await parseMusicXml(xml({name:'Contrabas',program:44,step:'E',octave:2,transpose:'<diatonic>0</diatonic><chromatic>0</chromatic><octave-change>-1</octave-change>'})),part=score.parts[0];assert.equal(part.notes[0].midi,28);assert.equal(part.writtenOctaveShift,12);assert.equal(instrumentDefinition(part).writtenOctaveShift,12);assert.equal(part.sourceNotation.display,'source-octave');
 const exported=new TextDecoder().decode(scoreToXml(score));assert.match(exported,/<step>E<\/step><octave>2<\/octave>/);assert.match(exported,/<octave-change>-1<\/octave-change>/);const reopened=await parseMusicXml(exported);assert.equal(reopened.parts[0].notes[0].midi,28);assert.equal(reopened.parts[0].writtenOctaveShift,12);assert.equal((await parseMidi(scoreToMidi(score))).parts[0].notes[0].midi,28);
});
test('changing intervals and clef octave marks remain archived with an explicit concert fallback',async()=>{
 const second='<measure number="2"><attributes><transpose><diatonic>0</diatonic><chromatic>0</chromatic><octave-change>-1</octave-change></transpose></attributes><note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration></note></measure>';
 const changing=await parseMusicXml(xml({second})),part=changing.parts[0];assert.deepEqual(part.notes.map(n=>n.midi),[70,60]);assert.equal(part.sourceNotation.transpositions.length,2);assert.equal(part.writtenOctaveShift,0);assert.equal(part.sourceNotation.display,'concert');
 const marked=await parseMusicXml(xml({name:'Gitaar',program:25,transpose:'',clefOctave:'<clef-octave-change>-1</clef-octave-change>'}));assert.equal(marked.parts[0].sourceNotation.clefOctaves[0].octaveChange,-1);assert.equal(marked.parts[0].writtenOctaveShift,0);assert.equal(marked.parts[0].notes[0].midi,72);assert(marked.warnings.some(w=>w.includes('concertnotatie')));
 assert.equal(validSourceNotation({...part.sourceNotation,transpositions:[{measure:0,beat:0,chromatic:200,octaveChange:0}]}),false);
});
