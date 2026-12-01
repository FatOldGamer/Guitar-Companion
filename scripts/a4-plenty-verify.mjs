import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { arrangeScore } from '../src/arrangement.mjs';
import { performedScoreTiming } from '../src/practice.mjs';
import { parseMusicXml } from '../src/sources.mjs';
import { scoreToXml, scoreToMidi } from '../src/export.mjs';
import { parseProject, projectBytes, verifyScore } from '../src/project.mjs';

const directory=path.resolve('test-results/a4-batch/repaired/1f8d28ff5a3a');
const source=JSON.parse(await fs.readFile(path.join(directory,'score.json'),'utf8'));
const audit=JSON.parse(await fs.readFile(path.join(directory,'audit.json'),'utf8'));
const range=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
// This form is read independently from the original's repeat signs and endings.
const expectedRoute=[...range(1,16),...range(1,16),...range(17,32),...range(17,32),...range(1,15),33,
  ...range(34,41),...range(34,39),...range(42,43),...range(44,87),
  ...range(88,95),...range(88,91),...range(96,101)];
const shape=note=>[note.beat,note.duration,note.midi,Boolean(note.tieStart),Boolean(note.tieEnd)];
const ordered=notes=>notes.map(shape).sort((a,b)=>a[0]-b[0]||a[2]-b[2]||a[1]-b[1]);
const report={status:'running',sourceSha256:audit.source.sha256,sourceCorrectness:'awaiting-independent-review',expectedRoute};
try {
  const original=await fs.readFile(audit.source.path);
  assert.equal(createHash('sha256').update(original).digest('hex'),audit.source.sha256);
  verifyScore(source);assert.equal(source.measures.length,101);
  assert.equal(source.parts[0].notes.length,308);assert.equal(source.parts[0].chords.length,49);
  const arranged=arrangeScore(source,source.parts[0].id,{mode:'original',notation:'both',maxFret:24});
  assert.deepEqual(ordered(arranged.part.notes),ordered(source.parts[0].notes),'Source pitches and rhythms stay intact.');
  assert.equal(arranged.part.notes.filter(note=>!Number.isInteger(note.string)||!Number.isInteger(note.fret)).length,0);
  const timing=performedScoreTiming(arranged.score);
  assert.deepEqual(timing.bars.map(bar=>bar.measure),expectedRoute);
  assert.equal(timing.beatLength,632);
  const project=projectBytes(source,source.parts[0].id,arranged.options,{firstMeasure:1,lastMeasure:101,bpm:90,loops:1,mode:'score'});
  const reopened=parseProject(project);assert.deepEqual(reopened.score,source);
  const xml=scoreToXml(arranged.score),roundtrip=await parseMusicXml(new TextDecoder().decode(xml));
  assert.deepEqual(ordered(roundtrip.parts[0].notes),ordered(arranged.part.notes),'MusicXML retains all written pitches/rhythms/ties.');
  assert.equal(roundtrip.parts[0].chords.length,49);
  const xmlTiming=performedScoreTiming(roundtrip);
  assert.deepEqual(xmlTiming.bars.map(bar=>bar.measure),expectedRoute,'MusicXML retains the complete source navigation.');
  assert.equal(xmlTiming.beatLength,632);
  assert.deepEqual(xmlTiming.notes.map(note=>[note.beat,note.duration,note.midi]),timing.notes.map(note=>[note.beat,note.duration,note.midi]));
  const midi=scoreToMidi(arranged.score),xmlMidi=scoreToMidi(roundtrip);
  assert.deepEqual(Buffer.from(xmlMidi),Buffer.from(midi),'MIDI before/after MusicXML import is identical.');
  await fs.writeFile(path.join(directory,'reference.guitarist'),project);
  await fs.writeFile(path.join(directory,'reference.musicxml'),xml);
  await fs.writeFile(path.join(directory,'reference.mid'),midi);
  Object.assign(report,{status:'passed',writtenMeasures:101,sourceNotes:308,chords:49,ties:arranged.part.notes.filter(note=>note.tieStart).length,
    performedMeasures:timing.bars.length,performedBeats:timing.beatLength,performedAttacks:timing.notes.length,
    unplayableNotes:0,maximumFret:Math.max(...arranged.part.notes.map(note=>note.fret)),
    xmlRoundtrip:{writtenNotes:roundtrip.parts[0].notes.length,performedMeasures:xmlTiming.bars.length,midiBytesIdentical:true},
    sourceHashUnchanged:true});
} catch(error) {report.status='failed';report.error=error.stack??String(error);process.exitCode=1;}
await fs.writeFile(path.join(directory,'native-verification.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report));
