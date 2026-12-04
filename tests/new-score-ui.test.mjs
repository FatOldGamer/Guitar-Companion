import test from 'node:test';
import assert from 'node:assert/strict';
import {blankWorkspaceScore} from '../src/workspace-shell.mjs';
import {matchingInstruments,newScoreAudition,newScoreSettings,newScoreTuning,pickerInstrument,scoreKeyOptions} from '../src/new-score-ui.mjs';
import {instrumentPlaybackPreset} from '../src/instruments.mjs';
import {recordingBank} from '../src/recording-library.mjs';
import {percussionInstrumentVoices} from '../src/note-entry-pitches.mjs';
import {arrangeScore} from '../src/arrangement.mjs';
import {verifyScore} from '../src/project.mjs';
import {planPractice} from '../src/practice.mjs';

test('new sheet retains title, F# minor, custom meter, tempo, measure count and guitar tuning',()=>{
  const fields=new Map(Object.entries({
    newScoreKey:'F#m',newScoreTitle:' Oefenblad ',newScoreTempo:'72.5',
    newScoreNumerator:'5',newScoreDenominator:'8',newScoreBars:'3',
  }));
  const score=blankWorkspaceScore({...newScoreSettings(fields),firstInstrument:{
    name:'Gitaar',program:24,instrument:'guitar',tuning:newScoreTuning('drop-d'),
  }});
  verifyScore(score);
  assert.equal(score.title,'Oefenblad');
  assert.equal(score.tempo,72.5);
  assert.equal(score.key,'F#');
  assert.equal(score.mode,'minor');
  assert.deepEqual(score.measures.map(bar=>[bar.start,bar.length,bar.numerator,bar.denominator]),[[0,2.5,5,8],[2.5,2.5,5,8],[5,2.5,5,8]]);
  const edited=arrangeScore(score,'guitar-1',{});
  assert.deepEqual(edited.part.tuning,[38,45,50,55,59,64]);
  assert.deepEqual(edited.part.notes,[]);
  assert.deepEqual(edited.part.chords,[]);
  assert.equal(edited.score.mode,'minor');

  const spoken=newScoreAudition(score);
  verifyScore(spoken);
  assert.deepEqual(spoken.parts[0].notes.slice(0,8).map(note=>note.midi),[66,68,69,71,73,74,76,78]);
  assert.deepEqual(spoken.parts[0].notes.slice(8).map(note=>note.midi),[38,45,50,55,59,64]);
  const plan=planPractice(spoken);
  assert.equal(plan.notes.length,14);
  assert.equal(plan.notes[0].time,0);
});

test('instrument chooser combines text, category and saved favorite membership',()=>{
  assert.deepEqual(matchingInstruments({query:' Altviool '}).map(instrument=>instrument.program),[41]);
  assert.ok(matchingInstruments({family:'Koperblazers'}).some(row=>row.id==='cornet-bb'));
  assert.deepEqual(matchingInstruments({family:'favorites',favorites:[-1,24,57],query:'trom'}).map(instrument=>instrument.program),[57]);
  assert.deepEqual(matchingInstruments({family:'favorites',favorites:[]}),[]);
  assert.match(scoreKeyOptions('F#m'),/<option value="F#m" selected>F♯ mineur<\/option>/);
  assert.match(scoreKeyOptions('Cb'),/<option value="Cb" selected>C♭ majeur<\/option>/);
});

test('named instruments can be found with aliases and auditioned in their recorded range',()=>{
  assert.equal(matchingInstruments({query:'guitjo'})[0]?.id,'guitar-banjo-sx');
  assert.equal(matchingInstruments({query:'traingel'})[0]?.id,'triangle');
  assert.equal(matchingInstruments({query:'wine glasses'})[0]?.id,'wine-glasses');
  assert.deepEqual(matchingInstruments({family:'favorites',favorites:['triangle'],query:'triangel'}).map(row=>row.id),['triangle']);
  assert.equal(pickerInstrument('57').id,'gm:57');
  for(const id of ['bass-flute-c','wine-glasses','triangle','hand-claps','guitar-banjo-sx']){
    const firstInstrument={instrumentType:id},score=blankWorkspaceScore({firstInstrument});
    const part=score.parts[0],bank=recordingBank(instrumentPlaybackPreset(part));
    assert.ok(bank,id);
    assert.equal(part.instrumentType,id);
    const preview=newScoreAudition(score).parts[0];
    assert.ok(preview.notes.every(({midi})=>midi>=bank.range[0]&&midi<=bank.range[1]&&(!bank.keys||bank.keys.includes(midi))),id);
    if(part.percussion)assert.ok(percussionInstrumentVoices(part).some(([midi])=>midi===part.defaultDrumPitch),id);
  }
  const pipes=newScoreAudition(blankWorkspaceScore({firstInstrument:{instrumentType:'gm:109'}}));
  assert.ok(pipes.parts[0].notes.every(({midi})=>midi>=64&&midi<=81),'De doedelzakproef gebruikt de melodiepijp');
});
