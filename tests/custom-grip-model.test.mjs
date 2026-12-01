import assert from 'node:assert/strict';
import test from 'node:test';
import {inspectCustomGrip} from '../src/custom-grip-model.mjs';

const fSecondInversion=[8,null,7,10,null,null];

test('the F grip identifies its real string pitches and second inversion',()=>{
  const grip=inspectCustomGrip(fSecondInversion,{symbol:'F'});
  assert.deepEqual(grip.strings.map(note=>[note.string,note.status]),[[6,'fretted'],[5,'muted'],[4,'fretted'],[3,'fretted'],[2,'muted'],[1,'muted']]);
  assert.deepEqual(grip.notes.map(({pitch,midi,degreeLabel})=>[pitch,midi,degreeLabel]),[['C3',48,'5'],['A3',57,'3'],['F4',65,'1']]);
  assert.deepEqual(grip.target.degrees.map(({name,label,required,present})=>[name,label,required,present]),[['F','1',true,true],['A','3',true,true],['C','5',true,true]]);
  assert.deepEqual(grip.inversion,{symbol:'F/C',label:'2e omkering',order:2,bassName:'C',bassDegree:'5'});
  assert.deepEqual(grip.validation.candidate.frets,fSecondInversion);
  assert.ok(grip.interpretations.some(reading=>reading.symbol==='F/C'&&reading.isTarget&&reading.match==='exact'));
  assert.equal(grip.target.symbol,'F');
});

test('a different actual chord is named without treating it as a valid grip for the written target',()=>{
  const grip=inspectCustomGrip([null,null,0,2,3,1],{symbol:'F'});
  assert.equal(grip.inversion,null);
  assert.equal(grip.validation.candidate,null);
  assert.match(grip.validation.error,/behoort niet/);
  assert.deepEqual(grip.target.missingRequired.map(tone=>tone.name),['C']);
  assert.deepEqual(grip.target.extraNotes.map(tone=>tone.pitch),['D3','D4']);
  assert.ok(grip.interpretations.some(reading=>reading.symbol==='Dm'&&reading.inversion.order===0&&!reading.isTarget));
  assert.equal(grip.target.symbol,'F');
});

test('stated slash bass and the root-bass preference use the lowest sounding MIDI note',()=>{
  const incorrect=inspectCustomGrip(fSecondInversion,{symbol:'F/A'});
  assert.deepEqual([incorrect.target.bass.kind,incorrect.target.bass.name,incorrect.target.bass.matches],['slash','A',false]);
  assert.equal(incorrect.inversion.symbol,'F/C');
  assert.equal(incorrect.validation.candidate,null);
  const correct=inspectCustomGrip(fSecondInversion,{symbol:'F/C',bassMode:'root'});
  assert.ok(correct.target.bass.matches);
  assert.ok(correct.validation.candidate);
  assert.ok(correct.interpretations.every(item=>!item.symbol.includes('/C/C')));
  const root=inspectCustomGrip(fSecondInversion,{symbol:'F',bassMode:'root'});
  assert.deepEqual([root.target.bass.kind,root.target.bass.name,root.target.bass.matches],['root','F',false]);
  assert.equal(root.validation.candidate,null);
  const constrained=inspectCustomGrip(fSecondInversion,{symbol:'F',bassStrings:[5]});
  assert.equal(constrained.target.bass.matchesStrings,false);
  assert.equal(constrained.validation.candidate,null);
});

test('open notes use the entered tuning and capo, and bass does not assume string six',()=>{
  const drop=inspectCustomGrip([0,'0','x','×',null,null],{symbol:'E5',tuning:[38,45,50,55,59,64],capo:2});
  assert.deepEqual(drop.notes.map(({string,status,physicalFret,pitch})=>[string,status,physicalFret,pitch]),[[6,'open',2,'E2'],[5,'open',2,'B2']]);
  assert.equal(drop.inversion.symbol,'E5');
  assert.ok(drop.validation.candidate);
  const reentrant=inspectCustomGrip([0,5,null,null,null,null],{symbol:'G5',tuning:[55,45,50,55,59,64]});
  assert.equal(reentrant.bass.string,5);
  assert.equal(reentrant.bass.pitch,'D3');
  assert.equal(reentrant.inversion.symbol,'G5/D');
});

test('optional extensions follow the greep rules, and compatible incomplete names do not become exact hypotheses',()=>{
  const shell=[null,3,2,3,null,null];
  const grip=inspectCustomGrip(shell,{symbol:'C7',family:'shell'});
  assert.deepEqual(grip.target.missingOptional.map(tone=>tone.name),['G']);
  assert.deepEqual(grip.target.missingRequired,[]);
  assert.ok(grip.validation.candidate);
  assert.equal(grip.inversion.order,0);
  assert.ok(grip.interpretations.every(reading=>reading.symbol!=='C7'));
  const strict=inspectCustomGrip(shell,{symbol:'C7',strictTones:true});
  assert.deepEqual(strict.target.missingRequired.map(tone=>tone.name),['G']);
  assert.equal(strict.validation.candidate,null);
  const power=inspectCustomGrip([1,3,null,null,null,null],{symbol:'F',family:'power'});
  assert.ok(power.validation.candidate);
  assert.equal(power.inversion,null);
  assert.ok(power.interpretations.some(reading=>reading.symbol==='F5'));
});

test('enharmonic spellings retain the correct octave and six or minor seven hypotheses remain distinct',()=>{
  const sharp=inspectCustomGrip([null,3,2,0,1,0],{symbol:'B#'});
  assert.deepEqual(sharp.notes.map(note=>note.pitch),['B#2','D##3','F##3','B#3','D##4']);
  assert.ok(sharp.validation.candidate);
  const ambiguous=inspectCustomGrip([null,3,2,2,1,3],{symbol:'C6'});
  assert.ok(ambiguous.interpretations.some(reading=>reading.symbol==='C6'));
  assert.ok(ambiguous.interpretations.some(reading=>reading.symbol==='Am7/C'));
});

test('invalid frets preserve the other notes for feedback and silence cannot be applied',()=>{
  const incorrect=inspectCustomGrip([8,null,'',10,null,23],{symbol:'F',capo:2});
  assert.equal(incorrect.strings[2].status,'invalid');
  assert.equal(incorrect.strings[5].status,'invalid');
  assert.equal(incorrect.notes.length,2);
  assert.equal(incorrect.validation.candidate,null);
  const muted=inspectCustomGrip(Array(6).fill(null),{symbol:'F'});
  assert.equal(muted.bass,null);
  assert.deepEqual(muted.interpretations,[]);
  assert.match(muted.validation.error,/klinkende snaar/);
});
