import test from 'node:test';
import assert from 'node:assert/strict';
import {arrangeScore} from '../src/arrangement.mjs';
import {builderFromText,builderToScore,builderToText,splitBuilderChord,updateBuilderChord} from '../src/chord-builder-model.mjs';
import {applyCompositionEdit,builderFromScore,compositionToText,mergeCompositionText} from '../src/composition-model.mjs';
import {applyArrangedCompositionOperation} from '../src/composition-session.mjs';
import {createProgressionSession,editProgressionModel,materializeProgressionProposal,proposeProgressions} from '../src/progression-model.mjs';
import {planPractice} from '../src/practice.mjs';
import {parseProject,projectBytes} from '../src/project.mjs';
import {scoreToMidi,scoreToXml} from '../src/export.mjs';
import {parseMidi,parseMusicXml} from '../src/sources.mjs';
import {changeStrumDivision,defaultStrumming,strumCell,strumChordNotes} from '../src/strumming.mjs';

const open=[64,59,55,50,45,40];
const grip=[{midi:48,string:5,fret:3},{midi:52,string:4,fret:2},{midi:55,string:3,fret:0}];
const pattern={division:2,bassStrings:[5,6],cells:[
  strumCell('bass'),strumCell('hold'),strumCell('down',true),strumCell('rest'),
  strumCell('mute'),strumCell('hold'),strumCell('bass-fifth'),strumCell('palm-up'),
]};

test('rests interrupt sustain, X covers the strings, alternate bass and accents use real musical positions',()=>{
  const notes=strumChordNotes(grip,{symbol:'C',beat:4,strumming:pattern},8,{open,root:0,maxFret:24});
  assert.deepEqual([...new Set(notes.map(note=>note.beat))],[4,5,6,7,7.5]);
  assert.deepEqual(notes.filter(note=>note.beat===4).map(({midi,string,duration})=>[midi,string,duration]),[[48,5,1]]);
  assert.ok(notes.filter(note=>note.beat===5).every(note=>note.duration===.5&&note.expression.articulations.includes('accent')));
  const muted=notes.filter(note=>note.beat===6);
  assert.deepEqual(muted.map(note=>note.string),[1,2,3,4,5,6]);
  assert.ok(muted.every(note=>note.expression.techniques.includes('dead-note')));
  const fifth=notes.find(note=>note.beat===7);
  assert.equal(fifth.midi%12,7);
  assert.ok([5,6].includes(fifth.string));
  assert.ok(notes.filter(note=>note.beat===7.5).every(note=>note.expression.techniques.includes('palm-mute')));
});

test('switching the rhythmic grid and splitting cards retain attacks on the same written positions',()=>{
  const ordinary=defaultStrumming(3,'C');
  ordinary.cells[1]=strumCell('mute');
  const finer=changeStrumDivision(ordinary,3,4);
  assert.equal(finer.cells[2].stroke,'mute');
  assert.throws(()=>changeStrumDivision(ordinary,3,3),/tussen de nieuwe stappen/);
  const model=updateBuilderChord(builderFromText('| C |'),0,0,{strumming:pattern});
  const split=splitBuilderChord(model,0,0);
  assert.deepEqual(split.bars[0].chords.map(card=>card.strumming.cells.map(cell=>cell.stroke)),[
    ['bass','hold','down','rest'],['mute','hold','bass-fifth','palm-up'],
  ]);
});

test('dividing a sustained strum into quarter cards keeps one continuous attack in playback and MIDI',async()=>{
  const raw=builderFromText('| C | R |'),original=updateBuilderChord(raw,0,0,{strumming:defaultStrumming(4,'C')});
  const source=builderToScore(original),partId=source.parts[0].id,settings={mode:'original'};
  const context={source,partId,settings,edited:arrangeScore(source,partId,settings),range:{startBeat:0,endBeat:4}};
  const session=createProgressionSession(context),model=editProgressionModel(session,session.model,{type:'divide',value:'quarter',bars:[0]});
  const plan=proposeProgressions(session,'cards',{model}),proposal=plan.candidates[0];
  assert.ok(proposal,plan.rejected.map(row=>row.reason).join(' '));
  assert.equal(proposal.rows.length,4);
  const result=materializeProgressionProposal(context,proposal.request);
  const requireSustain=notes=>{assert.ok(notes.length);assert.ok(notes.every(note=>note.beat===0&&Math.abs(note.duration-4)<1e-7));};
  requireSustain(proposal.notes);requireSustain(result.score.parts[0].notes);
  const playback=planPractice(result.score,{partId,firstMeasure:1,lastMeasure:1,bpm:120});
  assert.ok(playback.notes.length);
  assert.ok(playback.notes.every(note=>note.time===0&&Math.abs(note.duration-2)<1e-7));
  const midi=await parseMidi(scoreToMidi(result.score));requireSustain(midi.parts[0].notes);
  const authored=structuredClone(result.score);
  authored.parts[0].notes=[];
  for(const chord of authored.parts[0].chords)if(chord.strumming)chord.strummingMaterialized=false;
  requireSustain(arrangeScore(authored,partId,{mode:'original'}).part.notes);
});

test('card rhythm is authored in the score and survives playback, project reopen, MIDI and MusicXML',async()=>{
  const source=builderToScore(builderFromText('| C | R | X |'));
  const partId=source.parts[0].id,settings={mode:'accompaniment',family:'open'};
  const context={source,partId,settings,edited:arrangeScore(source,partId,settings),range:{startBeat:0,endBeat:12}};
  const session=createProgressionSession(context);
  const model=editProgressionModel(session,session.model,{type:'strumming',bar:0,chord:0,pattern});
  const generated=proposeProgressions(session,'cards',{model,family:'open',bassMode:'root'});
  const proposal=generated.candidates[0];
  assert.ok(proposal,generated.rejected.map(row=>row.reason).join(' '));
  const result=materializeProgressionProposal(context,proposal.request);
  const stored=parseProject(projectBytes(result.score,partId,result.settings,{}));
  const reopened=arrangeScore(stored.score,partId,stored.settings);
  assert.deepEqual(reopened.part.chords[0].strumming,pattern);
  assert.deepEqual(reopened.part.chords.map(chord=>chord.symbol),['C','R','X']);
  const notes=reopened.part.notes;
  assert.deepEqual([...new Set(notes.map(note=>note.beat))],[0,1,2,3,3.5,8]);
  assert.ok(notes.filter(note=>note.beat===0||note.beat===3).every(note=>[5,6].includes(note.string)));
  assert.deepEqual(notes.filter(note=>note.beat===8).map(note=>note.string).sort((a,b)=>a-b),[1,2,3,4,5,6]);
  const plan=planPractice(reopened.score,{lastMeasure:3,bpm:120});
  assert.ok(plan.notes.some(note=>note.measure===3&&(note.expression?.techniques??[]).includes('dead-note')));
  assert.ok(plan.notes.every(note=>note.measure!==2));
  assert.ok(!plan.notes.some(note=>note.time>=.75&&note.time<1));
  const exported=new TextDecoder().decode(scoreToXml(reopened.score));
  assert.match(exported,/<notehead>x<\/notehead>/);
  assert.match(exported,/<words>R<\/words>/);
  assert.match(exported,/<words>X<\/words>/);
  const xml=await parseMusicXml(exported);
  assert.deepEqual(xml.parts[0].chords.map(chord=>chord.symbol),['C','R','X']);
  const midi=await parseMidi(scoreToMidi(reopened.score));
  assert.ok(midi.parts[0].notes.some(note=>note.beat>=8));
  assert.ok(!midi.parts[0].notes.some(note=>note.beat>=4&&note.beat<8));
});

test('the ordinary Arrangement editor retains a custom rhythm through text, and note edits do not recreate removed attacks',()=>{
  const original=builderToScore(builderFromText('| C | Am |'));
  const id=original.parts[0].id,settings={mode:'original',family:'open'};
  const draft=updateBuilderChord(builderFromScore(original,id),0,0,{strumming:pattern});
  const typed=mergeCompositionText(draft,compositionToText(draft));
  assert.deepEqual(typed.bars[0].chords[0].strumming,pattern);
  const standalone=updateBuilderChord(builderFromText('| C | Am |'),0,0,{strumming:pattern});
  assert.deepEqual(builderFromText(builderToText(standalone)).bars[0].chords[0].strumming,pattern);
  const {score}=applyCompositionEdit(original,id,typed);
  assert.equal(score.parts[0].chords[0].strummingMaterialized,false);
  const arranged=arrangeScore(score,id,settings);
  assert.deepEqual([...new Set(arranged.part.notes.map(note=>note.beat))],[0,1,2,3,3.5]);
  const edit=applyArrangedCompositionOperation(score,id,arranged,settings,{noteIds:arranged.part.notes.map(note=>note.editId),measureIndices:[0]},{type:'delete-notes'});
  assert.equal(edit.score.parts[0].chords[0].strummingMaterialized,true);
  assert.deepEqual(arrangeScore(edit.score,id,edit.settings).part.notes,[]);
});
