import assert from 'node:assert/strict';
import test from 'node:test';
import {arrangeScore} from '../src/arrangement.mjs';
import {scoreToMidi,scoreToXml} from '../src/export.mjs';
import {defaultNoteEntryPitch,planNoteEntry} from '../src/note-entry.mjs';
import {parseProject,projectBytes} from '../src/project.mjs';
import {parseMidi,parseMusicXml} from '../src/sources.mjs';
import {scoreInWrittenPitch,writtenToSounding} from '../src/written-part.mjs';

const cases=[
  {transposition:'b-flat',program:56,step:'G',octave:5,midi:79,key:'G',chord:'G7/B♭',writtenChord:'G7/Bb',soundingChord:'F7/Ab',base:69,halfSteps:-2},
  {transposition:'e-flat',program:65,step:'D',octave:6,midi:86,key:'D',chord:'D7/F',writtenChord:'D7/F',soundingChord:'F7/Ab',base:62,halfSteps:-9},
];

for(const spec of cases)test(`${spec.transposition} retains printed pitches, editable identities and concert playback`,async()=>{
  const bar={start:0,length:4,numerator:4,denominator:4,label:'1'};
  const note={beat:0,duration:1,midi:spec.midi,spelling:{step:spec.step,alter:0,octave:spec.octave}};
  const entered={key:spec.key,measures:[bar],notes:[note],chords:[{beat:0,symbol:spec.chord}]};
  const material=writtenToSounding(entered,spec.transposition);
  const part={id:'horn',name:'Blazer',instrument:'other',clef:'treble',program:spec.program,
    notationTransposition:spec.transposition,composed:true,...material};
  const score={title:'Geschreven noten',key:'F',tempo:90,measures:material.measures,parts:[part]};
  assert.equal(part.notes[0].midi,77);
  assert.equal(part.chords[0].symbol,spec.soundingChord);
  const arranged=arrangeScore(score,part.id);
  const written=scoreInWrittenPitch(arranged.score);
  assert.equal(written.key,spec.key);
  assert.equal(written.parts[0].notes[0].midi,spec.midi);
  assert.equal(written.parts[0].chords[0].symbol,spec.writtenChord);
  assert.equal(written.parts[0].notes[0].editId,arranged.part.notes[0].editId);
  assert.equal(written.parts[0].chords[0].editId,arranged.part.chords[0].editId);
  assert.equal(arranged.part.notes[0].midi,77);
  const context={part:arranged.part,score:arranged.score,settings:arranged.options};
  assert.equal(defaultNoteEntryPitch(context).midi,spec.base);
  const hit={kind:'staff',beat:0,duration:1,noteId:arranged.part.notes[0].editId,midi:spec.midi};
  assert.equal(planNoteEntry(context,hit,'ArrowUp').cursor.midi,79);
  const saved=parseProject(projectBytes(score,part.id,{},{}));
  assert.equal(saved.score.parts[0].notationTransposition,spec.transposition);
  const xml=new TextDecoder().decode(scoreToXml(arranged.score));
  assert.match(xml,new RegExp(`<step>${spec.step}</step><octave>${spec.octave}</octave>`));
  assert.match(xml,new RegExp(`<chromatic>${spec.halfSteps}</chromatic>`));
  assert.equal((await parseMusicXml(xml)).parts[0].notes[0].midi,77);
  assert.equal((await parseMidi(scoreToMidi(arranged.score))).parts[0].notes[0].midi,77);
});
