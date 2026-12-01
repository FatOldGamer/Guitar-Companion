import test from 'node:test';
import assert from 'node:assert/strict';
import {arrangeScore,parseChord,pitchClass,transposeChord,voiceChord,compareChordVoicings} from '../src/arrangement.mjs';
import {parseChordText} from '../src/sources.mjs';
import {updateChordPreferences} from '../src/harmony-preferences.mjs';
import {chordGripPreview,neckPositionPicker} from '../src/chord-inspector.mjs';
import {minimumGripFingers,suggestGripFingers} from '../src/grip-fingering.mjs';
const score=()=>parseChordText('| C | Am | F | G7 |');
const arrange=options=>{const source=score();return arrangeScore(source,source.parts[0].id,{mode:'accompaniment',...options});};
const notes=(edited,beat)=>edited.part.notes.filter(note=>note.role==='accompaniment'&&note.beat===beat);
const classes=values=>[...new Set(values.map(note=>note.midi%12))].sort((a,b)=>a-b);
const identity=values=>values.map(({midi,string,fret})=>[midi,string,fret]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
const frets=values=>Array.from({length:6},(_,index)=>values.find(note=>note.string===6-index)?.fret??null);

test('plain shells keep all three chord tones without adding a seventh; characteristic tones and written bass remain',()=>{
  const shell=arrange({family:'shell'});
  assert.deepEqual([0,4,8,12].map(beat=>classes(notes(shell,beat))),[[0,4,7],[0,4,9],[0,5,9],[5,7,11]]);
  for(const [symbol,expected]of [['Cdim',[0,3,6]],['Caug',[0,4,8]],['C5',[0,7]],['C7(no3)',[0,10]],['C13',[0,4,9,10]],['C7#9',[0,3,4,10]]]){
    const grip=voiceChord(symbol,[64,59,55,50,45,40],{family:'shell'});assert.ok(grip);assert.deepEqual(classes(grip),expected);
  }
  const slash=voiceChord('G7/D',[64,59,55,50,45,40],{family:'shell',neckPosition:8,inversions:false});
  assert.ok(slash);assert.equal(Math.min(...slash.map(note=>note.midi))%12,pitchClass('D'));assert.deepEqual(classes(slash),[2,5,7,11]);
});

test('open shapes can use higher frets while keeping real open strings, chord tones and the required bass',()=>{
  const open=arrange({family:'open'}),highOpen=arrange({family:'open',neckPosition:8});
  assert.deepEqual(frets(notes(open,0)),[null,3,2,0,1,0]);assert.deepEqual(frets(notes(open,4)),[null,0,2,2,1,0]);
  assert.notDeepEqual(identity(open.part.notes),identity(highOpen.part.notes),'A higher preference is searched instead of silently ignored');
  for(const [beat,expected,bass]of [[0,[0,4,7],0],[4,[0,4,9],9],[8,[0,5,9],5],[12,[2,5,7,11],7]]){
    const played=notes(highOpen,beat);assert.ok(played.some(n=>n.fret===0));assert.deepEqual(classes(played),expected);assert.equal(Math.min(...played.map(n=>n.midi))%12,bass);
    assert.ok(played.every(n=>n.midi===highOpen.part.tuning[6-n.string]+n.fret));
  }
  for(const beat of [0,4,12])assert.ok(notes(highOpen,beat).filter(n=>n.fret>0).every(n=>n.fret>=6&&n.fret<=10));
  // F has only the open A as an available chord tone in standard tuning.
  // Keeping F in the bass therefore legitimately requires the low F2.
  assert.equal(Math.min(...notes(highOpen,8).map(n=>n.midi)),41);
  const barre=arrange({family:'barre'}),shell=arrange({family:'shell',neckPosition:8});
  for(const beat of [0,4,8,12]){
    const full=notes(barre,beat),strings=full.map(note=>note.string);assert.ok(full.length>=5);assert.ok(full.every(note=>note.fret>0));assert.equal(Math.max(...strings)-Math.min(...strings)+1,strings.length);
    const near=notes(shell,beat);assert.ok(near.every(note=>note.fret>=6&&note.fret<=10));assert.ok(near.every(note=>note.midi===shell.part.tuning[6-note.string]+note.fret));assert.equal(suggestGripFingers(near).status,'suggestion');
  }
});

test('local inversions may keep the best grip, and selected changes never revoice later unselected chords',()=>{
  const open=arrange({family:'open'}),openLocal=arrange({family:'open',harmonyOverrides:updateChordPreferences([],[0,4],{inversions:true})});
  const unchanged=compareChordVoicings(open,openLocal,{beats:[0,4]});assert.equal(unchanged.changedGripCount,0);assert.equal(unchanged.unchanged,true);assert.equal(unchanged.reason,'same-best-voicing');
  for(const family of ['auto','shell','barre','power']){
    const before=arrange({family,neckPosition:8}),after=arrange({family,neckPosition:8,harmonyOverrides:updateChordPreferences([],[0,4],{inversions:true})});
    for(const beat of [8,12])assert.deepEqual(identity(notes(after,beat)),identity(notes(before,beat)),family+': unselected chord must retain the global baseline.');
    assert.deepEqual(compareChordVoicings(before,after,{beats:[0,4]}).changedBeats,[4]);
    assert.deepEqual(classes(notes(before,4)),classes(notes(after,4)));assert.notEqual(Math.min(...notes(after,4).map(note=>note.midi))%12,pitchClass('A'));
  }
});

test('global inversions reduce the actual bass travel when useful, without forcing an inversion on the first chord',()=>{
  const before=arrange({family:'open'}),after=arrange({family:'open',inversions:true});
  const bass=part=>[0,4,8,12].map(beat=>Math.min(...notes(part,beat).map(note=>note.midi)));
  const travel=values=>values.slice(1).reduce((sum,value,index)=>sum+Math.abs(value-values[index]),0);
  assert.equal(bass(after)[0]%12,pitchClass('C'));assert.ok(travel(bass(after))<travel(bass(before)));
  for(const beat of [0,4,8,12])assert.deepEqual(classes(notes(before,beat)),classes(notes(after,beat)));
});

test('comparison counts real pitch/fret changes and reports unavailable rather than successful removed grips',()=>{
  const before=arrange({family:'shell'}),same={...before,part:{...before.part,notes:[...before.part.notes].reverse().map(note=>({...note,editId:'different metadata'}))}};
  assert.equal(compareChordVoicings(before,same).changedGripCount,0);
  const moved={...same,part:{...same.part,notes:same.part.notes.map(note=>note.beat===0?{...note,string:note.string===1?2:1,fret:note.fret+1}:note)}};
  assert.deepEqual(compareChordVoicings(before,moved,{beats:[0,4]}).changedBeats,[0]);
  const missing={...before,part:{...before.part,notes:before.part.notes.filter(note=>note.beat!==0)}};
  const report=compareChordVoicings(before,missing);assert.equal(report.changedGripCount,0);assert.equal(report.removedGripCount,1);assert.equal(report.reason,'unavailable-voicing');
  const source=score(),original=arrangeScore(source,source.parts[0].id,{mode:'original'});assert.equal(compareChordVoicings(original,original).reason,'source-notes-preserved');
});

test('Ab#5 is an altered fifth, mixed tonic accidentals are rejected and homogeneous doubles stay supported',()=>{
  assert.deepEqual(parseChord('Ab#5'),{...parseChord('Ab(#5)'),symbol:'Ab#5'});assert.equal(parseChord('Ab#5').root,8);assert.deepEqual(parseChord('Ab#5').intervals,[0,4,8]);
  assert.equal(parseChord('A#b5').root,10);assert.deepEqual(parseChord('A#b5').intervals,[0,4,6]);
  assert.equal(pitchClass('C##'),2);assert.equal(pitchClass('Abb'),7);assert.throws(()=>pitchClass('Ab#'));
  assert.equal(parseChord('C##5').root,2);assert.equal(parseChord('Abb5').root,7);assert.equal(parseChord('C/Ab#'),null);
  const transposed=transposeChord('Ab#5',1);assert.equal(parseChord(transposed).root,9);assert.deepEqual(parseChord(transposed).intervals,[0,4,8]);
  const parsed=parseChordText('| Ab#5 |'),arranged=arrangeScore(parsed,parsed.parts[0].id,{mode:'accompaniment'});assert.equal(arranged.part.chords[0].symbol,'Ab#5');assert.deepEqual(classes(arranged.part.notes),[0,4,8]);
});

test('compact grip retains actual fret/string drawing and exposes shell formula without edit controls',()=>{
  const shell=arrange({family:'shell',neckPosition:8}),html=chordGripPreview({symbol:'G7',notes:notes(shell,12),family:'shell',compact:true,interactive:true,neckPosition:8});
  assert.match(html,/<summary>Tonen<\/summary>/);assert.match(html,/data-voicing-formula="1 · 3 · ♭7"/);assert.match(html,/data-voicing-bass="G"/);assert.match(html,/data-fret-string/);assert.doesNotMatch(html,/data-finger-string|data-action|<button|vingernummers/);
  const triad=chordGripPreview({symbol:'C',notes:notes(shell,0),family:'shell',compact:true});assert.match(triad,/data-voicing-formula="1 · 3 · 5"/);assert.match(triad,/alle drie akkoordtonen C · E · G/);assert.match(triad,/Er wordt geen septiem toegevoegd/);
});

test('grip explanations match the required shell tones and the centred open-neck preference',()=>{
  const source=parseChordText('| C13 |'),part=arrangeScore(source,source.parts[0].id,{mode:'accompaniment',family:'shell',neckPosition:8});
  const shell=chordGripPreview({symbol:'C13',notes:part.part.notes,family:'shell',neckPosition:8});
  assert.match(shell,/de bepalende akkoordtonen C · E · B♭ · A/);assert.match(shell,/data-voicing-formula="1 · 3 · ♭7 · 13"/);assert.match(shell,/Weggelaten in deze greep: G · D · F/);
  const high=arrange({family:'open',neckPosition:8}),html=chordGripPreview({symbol:'C',notes:notes(high,0),family:'open',neckPosition:8});
  assert.match(html,/Minstens één open snaar/);assert.match(html,/mogen hoger op de hals liggen/);assert.doesNotMatch(html,/blijven in de eerste positie|Kies een andere greepvorm/);
  const picker=neckPositionPicker({value:8});assert.match(picker,/Voorkeursgebied fret 6–10, rond fret 8/);assert.match(picker,/Kies het midden van je halsgebied/);assert.doesNotMatch(picker,/Vanaf fret|fret 8–11/);
});

test('minimum finger groups reject an impossible five-group barre without inventing a fingering',()=>{
  const impossible=[8,7,7,9,10,8].map((fret,index)=>({str:6-index,fret}));assert.equal(minimumGripFingers(impossible),5);
  for(const family of ['open','barre','shell'])for(const neckPosition of ['auto',8]){
    const part=arrange({family,neckPosition});for(const beat of [0,4,8,12]){assert.ok(minimumGripFingers(notes(part,beat))<=4);assert.equal(suggestGripFingers(notes(part,beat)).status,'suggestion',family+' '+neckPosition+' '+beat);}
  }
});
