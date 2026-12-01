import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSpelledPitch,transposeSpelledPitch,intervalBetween,spellDegree,parseHarmonyChord,constructHarmonyChord,scaleFamily,scaleRotations,diatonicChords,fretboardPositions,analyseHarmonyNotes,romanNumeral,harmonyAlternatives,compareVoiceLeading,HARMONY_QUALITIES,SCALE_FAMILIES} from '../src/harmony-theory.mjs';

test('spelling preserves enharmonic octave boundaries and signed intervals',()=>{
  assert.equal(parseSpelledPitch('B#3').midi,60);assert.equal(parseSpelledPitch('Cb4').midi,59);
  assert.equal(parseSpelledPitch('Bbb4').midi,69);
  assert.equal(transposeSpelledPitch('E4',{diatonic:2,semitones:4}).text,'G#4');
  assert.equal(transposeSpelledPitch('E4',{diatonic:3,semitones:4}).text,'Ab4');
  const value=transposeSpelledPitch('Cb4',{diatonic:4,semitones:7});
  assert.equal(transposeSpelledPitch(value,{diatonic:-4,semitones:-7}).text,'Cb4');
  assert.deepEqual([intervalBetween('C4','F#4').number,intervalBetween('C4','F#4').quality],[4,'overmatig']);
  assert.deepEqual([intervalBetween('C4','Gb4').number,intervalBetween('C4','Gb4').quality],[5,'verminderd']);
  assert.equal(intervalBetween('E3','F4').number,9);assert.equal(intervalBetween('C4','Bbb4').quality,'verminderd');
  assert.equal(spellDegree('Db','#9').name,'E');assert.equal(spellDegree('C','bb7').name,'Bbb');
});

test('generative chord grammar separates additions, changes, omissions and slash bass',()=>{
  assert.deepEqual(parseHarmonyChord('C7#9').degrees.map(d=>d.name),['C','E','G','Bb','D#']);
  assert.deepEqual(parseHarmonyChord('Cdim7').degrees.map(d=>d.name),['C','Eb','Gb','Bbb']);
  assert.deepEqual(parseHarmonyChord('F#maj7').degrees.map(d=>d.name),['F#','A#','C#','E#']);
  assert.deepEqual(parseHarmonyChord('Cm(maj7)').formula,['1','b3','5','7']);
  assert.deepEqual(parseHarmonyChord('Caugmaj7').formula,['1','3','#5','7']);
  assert.deepEqual(parseHarmonyChord('C6/9/E').formula,['1','3','5','6','9']);
  assert.equal(parseHarmonyChord('C6/9/E').bassName,'E');
  assert.deepEqual(parseHarmonyChord('Cadd9').formula,['1','3','5','9']);
  assert.deepEqual(parseHarmonyChord('C9').formula,['1','3','5','b7','9']);
  assert.deepEqual(parseHarmonyChord('C7sus4').formula,['1','4','5','b7']);
  assert.deepEqual(parseHarmonyChord('C7add#11omit5').formula,['1','3','b7','#11']);
  assert.deepEqual(parseHarmonyChord('C7b9#9').formula,['1','3','5','b7','b9','#9']);
  assert.equal(parseHarmonyChord('C7alt').status,'ambiguous');
  assert.deepEqual(parseHarmonyChord('C7alt').formula,['1','3','b7']);
  assert.equal(parseHarmonyChord('Caddbanana').status,'unknown');
  assert.equal(parseHarmonyChord('N.C.').status,'none');
  assert.equal(parseHarmonyChord('C/D').bass,2);assert.equal(parseHarmonyChord('C/D').pitchClasses.includes(2),false);
  const custom=constructHarmonyChord({root:'C',degrees:['1','4','b7']});
  assert.deepEqual(custom.degrees.map(d=>d.name),['C','F','Bb']);
  assert.deepEqual(parseHarmonyChord(custom.symbol).formula,custom.formula);
  assert.deepEqual(constructHarmonyChord({root:'C',quality:'5',bass:'G'}).formula,['1','5']);
  assert.ok(HARMONY_QUALITIES.length>25);assert.ok(SCALE_FAMILIES.length>=9);
});

test('scale families generate rotations, spellings and directional conventions',()=>{
  assert.deepEqual(scaleFamily('F#','major').notes.map(n=>n.name),['F#','G#','A#','B','C#','D#','E#']);
  assert.equal(scaleFamily('B4','major').notes[1].octave,5);
  assert.equal(scaleFamily('B4','major').notes[1].midi,73);
  assert.deepEqual(scaleFamily('D','major',1).notes.map(n=>n.name),['D','E','F','G','A','B','C']);
  assert.deepEqual(scaleFamily('E','harmonic-minor',4).notes.map(n=>n.name),['E','F','G#','A','B','C','D']);
  assert.deepEqual(scaleFamily('F','melodic-minor',3).notes.map(n=>n.name),['F','G','A','B','C','D','Eb']);
  assert.deepEqual(scaleFamily('A','pentatonic',4).notes.map(n=>n.name),['A','C','D','E','G']);
  assert.deepEqual(scaleFamily('A','melodic-minor',0,{direction:'descending',convention:'classical'}).notes.map(n=>n.name),['A','G','F','E','D','C','B']);
  assert.deepEqual(scaleFamily('A','melodic-minor',0,{direction:'descending',convention:'jazz'}).notes.map(n=>n.name),['A','G#','F#','E','D','C','B']);
  assert.equal(scaleRotations('C','major').length,7);assert.equal(scaleRotations('C','pentatonic').length,5);
  const setCount=family=>new Set(Array.from({length:12},(_,pc)=>scaleFamily(['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'][pc],family).pitchClasses.sort((a,b)=>a-b).join(','))).size;
  assert.equal(setCount('whole-tone'),2);assert.equal(setCount('octatonic'),3);
  assert.deepEqual(scaleFamily('C',{steps:[2,2,1,2,2,2,1]}).notes.map(n=>n.name),['C','D','E','F','G','A','B']);
  assert.deepEqual(scaleFamily('F#',{steps:[2,2,1,2,2,2,1]},3).notes.map(n=>n.name),['F#','G#','A#','B#','C#','D#','E#']);
  assert.throws(()=>scaleFamily('C',{steps:[2,2,2]}));
});

test('diatonic harmony derives thirds and sevenths in major and minor',()=>{
  assert.deepEqual(diatonicChords('C').map(c=>c.symbol),['C','Dm','Em','F','G','Am','Bdim']);
  assert.deepEqual(diatonicChords('C','major',0,{seventh:true}).map(c=>c.symbol),['Cmaj7','Dm7','Em7','Fmaj7','G7','Am7','Bm7b5']);
  assert.deepEqual(diatonicChords('A','minor').map(c=>c.symbol),['Am','Bdim','C','Dm','Em','F','G']);
  const harmonic=diatonicChords('A','harmonic-minor',0,{seventh:true});
  assert.equal(harmonic[0].symbol,'Am(maj7)');assert.equal(harmonic[4].symbol,'E7');assert.equal(harmonic[6].symbol,'G#dim7');
  assert.equal(romanNumeral('C',{key:'A',mode:'minor'}).label,'III');
  assert.equal(romanNumeral('C',{key:'A',mode:'minor',reference:'major'}).label,'bIII');
  assert.throws(()=>diatonicChords('C','pentatonic'));
});

test('all fretboard positions are generated, with physical and relative capo frets',()=>{
  assert.deepEqual(fretboardPositions('C4',{maxFret:19}).map(n=>[n.string,n.fret]),[[5,15],[4,10],[3,5],[2,1]]);
  assert.deepEqual(fretboardPositions('C4',{maxFret:22}).map(n=>[n.string,n.fret]),[[6,20],[5,15],[4,10],[3,5],[2,1]]);
  assert.equal(fretboardPositions('E4',{maxFret:22}).length,5);
  assert.equal(fretboardPositions('E4',{maxFret:24}).length,6);
  assert.equal(fretboardPositions('E5',{maxFret:22}).length,3);
  const spelling=fretboardPositions('B#3',{maxFret:22})[0];
  assert.equal(spelling.name,'B#');assert.equal(spelling.octave,3);assert.equal(spelling.midi,60);
  const capo=fretboardPositions('F#4',{capo:2,maxFret:22}).find(n=>n.string===1);
  assert.equal(capo.fret,0);assert.equal(capo.physicalFret,2);assert.equal(capo.midi,66);
  const partial=fretboardPositions('E4',{capo:{1:2},maxFret:22});assert.equal(partial.some(n=>n.string===1),false);
  assert.ok(fretboardPositions('C',{tuning:[35,40,45,50,55,59,64],maxFret:22}).every(n=>n.pitchClass===0));
  assert.deepEqual(fretboardPositions('C1',{maxFret:19}),[]);
});

test('note analysis reports ambiguity and separate guitar/ensemble basses',()=>{
  const ambiguous=analyseHarmonyNotes(['A2','C4','E4','G4']);
  assert.equal(ambiguous.status,'ambiguous');
  assert.ok(ambiguous.candidates.some(c=>c.symbol==='Am7'));assert.ok(ambiguous.candidates.some(c=>c.symbol==='C6'));
  const missingFifth=analyseHarmonyNotes(['C3','Eb3','Bb3']);
  assert.ok(missingFifth.candidates.some(c=>c.symbol==='Cm7'));assert.ok(missingFifth.candidates.some(c=>c.symbol==='Cm7b5'));
  const ensemble=analyseHarmonyNotes(['E3','G3','C4','E4'],{symbol:'C',externalBass:['C2']});
  assert.equal(ensemble.guitarBass.name,'E');assert.equal(ensemble.ensembleBass.name,'C');
  assert.equal(ensemble.candidates.find(c=>c.symbol==='C').guitarBassDegree,'3');
  assert.equal(ensemble.candidates.find(c=>c.symbol==='C').bassDegree,'1');
  assert.equal(analyseHarmonyNotes([{rest:true,midi:60}]).status,'silence');
  const unlabeled=analyseHarmonyNotes([{pitchClass:0},{pitchClass:4},{pitchClass:7}]);
  assert.equal(unlabeled.guitarBass,null);assert.ok(unlabeled.caveats.some(t=>t.includes('Zonder octaven')));
});

test('alternatives declare changed harmony and respect a fixed melody',()=>{
  const rows=harmonyAlternatives('G7',{key:'C',nextSymbol:'C'});
  assert.ok(rows.some(r=>r.symbol==='Db7'&&r.type==='tritone'));
  assert.ok(harmonyAlternatives('C',{key:'C',nextSymbol:'Dm'}).some(r=>r.symbol==='A7'&&r.type==='secondary-dominant'));
  const fixed=harmonyAlternatives('G7',{key:'C',nextSymbol:'C',melody:['D4']});
  assert.equal(fixed.some(r=>r.symbol==='Db7'),false);
  assert.ok(fixed.every(r=>r.pitchClasses.includes(2)&&r.melodyChecked));
});

test('voice-leading keeps explicit crossing voices distinct from rank order',()=>{
  const crossing=compareVoiceLeading([{midi:60,voiceId:'a'},{midi:64,voiceId:'b'}],[{midi:67,voiceId:'a'},{midi:62,voiceId:'b'}]);
  assert.equal(crossing.mapping,'explicit');assert.deepEqual(crossing.pairs.map(p=>p.semitones),[7,-2]);
  const shell=compareVoiceLeading([50,53,60],[43,53,59]);
  assert.equal(shell.mapping,'candidate');assert.ok(shell.commonPitches.includes(53));assert.equal(shell.bassMotion,-7);
  assert.equal(compareVoiceLeading([],[]).bassMotion,null);
});

test('all declared chord qualities and scale rotations preserve sounding interval content',()=>{
  for(const root of ['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'])for(const quality of HARMONY_QUALITIES){
    const chord=parseHarmonyChord(root+quality.suffix);
    assert.ok(['known','ambiguous'].includes(chord.status),root+quality.suffix);
    for(const tone of chord.degrees){
      assert.equal(parseSpelledPitch(tone.name).pitchClass,tone.pitchClass);
      assert.equal((tone.pitchClass-chord.root+12)%12,(tone.semitones%12+12)%12);
    }
  }
  for(const family of SCALE_FAMILIES)for(const scale of scaleRotations('F#',family.id)){
    assert.equal(new Set(scale.pitchClasses).size,family.steps.length);
    assert.equal(scale.steps.reduce((a,b)=>a+b,0),12);
    for(const tone of scale.notes)assert.equal(parseSpelledPitch(tone.name+tone.octave).midi,tone.midi);
  }
});
