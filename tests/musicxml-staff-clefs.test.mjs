import assert from 'node:assert/strict';
import test from 'node:test';
import {arrangeScore} from '../src/arrangement.mjs';
import {applyArrangedCompositionOperation} from '../src/composition-session.mjs';
import {scoreToXml} from '../src/export.mjs';
import {planNoteEntry,entryCursorMatches} from '../src/note-entry.mjs';
import {createPartsWorkspace,standalonePartProject,switchWorkspacePart} from '../src/parts-workspace.mjs';
import {parseProject,projectBytes,verifyScore} from '../src/project.mjs';
import {parseMusicXml} from '../src/sources.mjs';

const pitched=(step,octave,duration,voice,staff)=>`<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${duration}</duration><voice>${voice}</voice><staff>${staff}</staff></note>`;
const clef=(staff,sign,line)=>`<clef number="${staff}"><sign>${sign}</sign><line>${line}</line></clef>`;
const backup=duration=>`<backup><duration>${duration}</duration></backup>`;

const xml=`<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Twee pianobalken</work-title></work><part-list>
  <score-part id="piano"><part-name>Piano</part-name><midi-instrument id="piano-1"><midi-program>1</midi-program></midi-instrument></score-part>
  <score-part id="alto"><part-name>Altviool</part-name><midi-instrument id="alto-1"><midi-program>42</midi-program></midi-instrument></score-part></part-list>
  <part id="piano"><measure number="1"><attributes><divisions>2</divisions><staves>2</staves>${clef(2,'F',4)}${clef(1,'G',2)}</attributes>
    ${pitched('E',4,8,1,1)}${backup(8)}${pitched('C',3,4,2,2)}<attributes>${clef(2,'G',2)}</attributes>${pitched('G',4,4,2,2)}</measure>
  <measure number="2"><attributes>${clef(1,'F',4)}</attributes>${pitched('A',3,8,1,1)}${backup(8)}${pitched('D',5,8,2,2)}</measure></part>
  <part id="alto"><measure number="1"><attributes><divisions>2</divisions>${clef(1,'C',3)}</attributes>${pitched('A',4,8,1,1)}</measure>
    <measure number="2">${pitched('C',5,8,1,1)}</measure></part></score-partwise>`;

const timeline=part=>part.notes.map(({beat,duration,midi,staff,voice})=>[beat,duration,midi,staff,voice]);
const clefChanges=part=>part.measures.map(bar=>bar.staffClefs??[]);
const decodeExport=score=>new TextDecoder().decode(scoreToXml(score));
const expectedClefs=[[
  {staff:1,offset:0,sign:'G',line:2},{staff:2,offset:0,sign:'F',line:4},{staff:2,offset:2,sign:'G',line:2},
],[{staff:1,offset:0,sign:'F',line:4}]];

test('MusicXML imports separate stave clefs and exact sounding notes without splitting one piano into parts',async()=>{
  const score=await parseMusicXml(xml);
  verifyScore(score);
  assert.deepEqual(score.parts.map(part=>part.id),['piano','alto']);
  const [piano,alto]=score.parts;
  assert.equal(piano.staves,2);
  assert.equal(piano.clef,'G','The first clef in the XML happens to belong to the lower staff.');
  assert.deepEqual(clefChanges(piano),expectedClefs);
  assert.deepEqual(timeline(piano),[[0,2,48,2,'2'],[0,4,64,1,'1'],[2,2,67,2,'2'],[4,4,57,1,'1'],[4,4,74,2,'2']]);
  assert.deepEqual(clefChanges(alto),[[{staff:1,offset:0,sign:'C',line:3}],[]]);
});

test('piano export writes both numbered clefs, a timed mid-measure change and the next staff-specific change',async()=>{
  const score=await parseMusicXml(xml),workspace=createPartsWorkspace(score),selected=standalonePartProject(workspace);
  const out=decodeExport(arrangeScore(selected.score,selected.partId,selected.settings).score);
  assert.match(out,/<staves>2<\/staves><clef number="1"><sign>G<\/sign><line>2<\/line><\/clef><clef number="2"><sign>F<\/sign><line>4<\/line><\/clef>/);
  assert.match(out,/<forward><duration>19200<\/duration><\/forward><attributes><clef number="2"><sign>G<\/sign><line>2<\/line><\/clef><\/attributes><backup><duration>19200<\/duration><\/backup>/);
  assert.match(out,/<measure number="2"><attributes><clef number="1"><sign>F<\/sign><line>4<\/line><\/clef><\/attributes>/);
  const roundTrip=(await parseMusicXml(out)).parts[0];
  assert.deepEqual(clefChanges(roundTrip),expectedClefs);
  assert.deepEqual(timeline(roundTrip),timeline(score.parts[0]));
  const solo=switchWorkspacePart(workspace,'alto'),alto=await parseMusicXml(decodeExport(arrangeScore(solo.score,solo.partId,solo.settings).score));
  assert.equal(alto.parts[0].clef,'C');
  assert.equal(alto.parts[0].clefLine,3);
});

test('lower-staff notation entry edits only that voice and survives saving and reopening',async()=>{
  const score=await parseMusicXml(xml),workspace=createPartsWorkspace(score);
  const visible=arrangeScore(workspace.score,workspace.partId,workspace.settings),lower=visible.part.notes.find(note=>note.staff===2);
  const shape=planNoteEntry({...visible,settings:workspace.settings},{kind:'staff',staff:2,voice:'2',noteId:lower.editId,clef:'bass',beat:0},'ArrowUp');
  const edit=applyArrangedCompositionOperation(workspace.score,workspace.partId,visible,workspace.settings,shape.selection,shape.operation);
  const reopened=parseProject(projectBytes(edit.score,workspace.partId,edit.settings,workspace.practice,workspace.partStates));
  const grand=reopened.score.parts[0];
  assert.deepEqual(timeline(grand),[[0,2,50,2,'2'],[0,4,64,1,'1'],[2,2,67,2,'2'],[4,4,57,1,'1'],[4,4,74,2,'2']]);
  assert.deepEqual(clefChanges(grand),expectedClefs);
  assert.deepEqual(timeline(reopened.score.parts[1]),timeline(score.parts[1]));
  const cursor=planNoteEntry(visible,{kind:'staff',staff:2,voice:'2',clef:'bass',beat:1},'1');
  assert.equal(cursor.operation.staff,2);assert.equal(cursor.operation.midi,50);
  assert.equal(entryCursorMatches({dataset:{entryKind:'staff',entryBeat:'1',entryStaff:'1'}},cursor.cursor),false);
  assert.equal(entryCursorMatches({dataset:{entryKind:'staff',entryBeat:'1',entryStaff:'2'}},cursor.cursor),true);
});
