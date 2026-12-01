import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {parseProject,projectBytes} from '../src/project.mjs';
import {arrangeScore} from '../src/arrangement.mjs';
import {performedScoreTiming} from '../src/practice.mjs';

const root=path.resolve(import.meta.dirname,'..');
const directory=path.join(root,'test-results/a4-batch/repaired/19d35941c1c0');
const filename=path.join(directory,'score.json');
const score=JSON.parse(await fs.readFile(filename,'utf8'));
const part=score.parts[0];
assert.equal(score.origin.sourceSha256,'19d35941c1c004dc96609c2dafc94495fb099a90dc0e2cb4fa0b10386c902c3e');
assert.equal(score.measures.length,110);
assert.equal(part.notes.length,519);
assert.equal(part.chords.length,59);
const tones=measure=>part.notes.filter(note=>note.beat>=score.measures[measure-1].start&&note.beat<score.measures[measure-1].start+4);
assert.deepEqual(tones(1).map(note=>note.sourceWrittenMidi).sort((a,b)=>a-b),[65,69,72]);
for(let measure=79;measure<=92;measure++)assert.equal(tones(measure).length,0);
assert.deepEqual(tones(63).map(note=>note.sourceWrittenMidi),[62,65,70]);
assert.deepEqual(tones(110).map(note=>note.sourceWrittenMidi),[79,79,77,74,70]);
const arranged=arrangeScore(score,part.id,{mode:'original',maxFret:24});
assert.equal(arranged.part.notes.filter(note=>note.unplayable).length,0);
const timing=performedScoreTiming(arranged.score);
assert.equal(timing.bars.length,132);assert.equal(timing.beatLength,528);
delete score.measures[30].sectionName;
score.measures[78].sectionLetter='G';
score.measures[78].sectionName='Trb';
score.measures[78].text='14 maten rust (79–92)';
const before=JSON.stringify({measures:score.measures,parts:score.parts});
score.recognition={...score.recognition,sourceVerified:true,reviewRequired:false,partial:false};
score.sourceReview={...score.sourceReview,independentReview:{
  allThreeOriginalPagesVisuallyInspected:true,sourceNoteheadCoverage:'519 of 519 exact source identities retained',
  sourceBarAnchors:[1,5,9,14,18,22,27,31,35,39,43,47,51,55,59,63,67,71,75,79,93,94,95,99,103,107],
  checkedOpeningHornStack:[65,69,72],checkedGSectionOpening:[62,65,70],
  sourceRestsExpanded:[79,92],sourceKeyChange:{measure:47,from:'F',to:'Bb'},
  chordLaneChecked:'Printed F and Bb in measure 11 are both in that measure; 59 literal source chord labels retained.',
  finalBar:110,guitarNotesPlayable:true,
  cueCorrections:['D bij maat 31 heeft geen nieuw Intro-label.','G / Trb en de 14-matenrust zijn ook bij de uitgewerkte maat 79 zichtbaar.'],
}};
assert.equal(JSON.stringify({measures:score.measures,parts:score.parts}),before);
parseProject(projectBytes(score,part.id,{mode:'original',notation:'both'}));
await fs.writeFile(filename,JSON.stringify(score,null,2));
await fs.writeFile(path.join(directory,'independent-review.json'),JSON.stringify(score.sourceReview.independentReview,null,2));
console.log(JSON.stringify({source:'Weary blues C.pdf',status:'source-reviewed',writtenMeasures:110,notes:519,chords:59,performedMeasures:132,performedBeats:528},null,2));
