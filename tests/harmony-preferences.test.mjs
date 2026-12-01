import test from 'node:test';
import assert from 'node:assert/strict';
import {effectiveChordPreferences,mixedChordPreferences,updateChordPreferences,preferenceDefaults} from '../src/harmony-preferences.mjs';
import * as workspace from '../src/workspace-model.mjs';
import {arrangeScore,voiceChord,previewWalkdown,GUITAR_TUNINGS} from '../src/arrangement.mjs';
import {parseChordText} from '../src/sources.mjs';
import {parseProject,projectBytes} from '../src/project.mjs';

const global={family:'power',neckPosition:3,inversions:false};
const ranges=()=>[{startBeat:0,endBeat:8,family:'shell',neckPosition:8,inversions:true}];
const reset={family:null,neckPosition:null,inversions:null};
const at=(settings,rows,beat)=>effectiveChordPreferences(settings,{beat},rows);
const pcs=notes=>[...new Set(notes.map(note=>note.midi%12))].sort((a,b)=>a-b);
const positions=notes=>notes.map(note=>[note.string??note.str,note.fret,note.midi]).sort((a,b)=>a[0]-b[0]);

test('workspace preference exports are the same pure resolver used by the music engine',()=>{
  assert.equal(workspace.effectiveChordPreferences,effectiveChordPreferences);
  assert.equal(workspace.mixedChordPreferences,mixedChordPreferences);
  assert.equal(workspace.updateChordPreferences,updateChordPreferences);
  assert.deepEqual(effectiveChordPreferences(),preferenceDefaults);
  assert.equal(Object.isFrozen(preferenceDefaults),true);
});

test('reset inside an overlapping range inherits current globals without changing any range boundary or other chords',()=>{
  const original=ranges(),before=structuredClone(original);
  const rows=updateChordPreferences(original,[4],reset);
  assert.deepEqual(original,before);
  assert.deepEqual(rows[0],before[0]);
  assert.deepEqual(rows[1],{startBeat:4,endBeat:4,inherit:['family','inversions','neckPosition']});
  assert.deepEqual(at(global,rows,4),global);
  for(const beat of [0,3.999,4.001,8])assert.deepEqual(at(global,rows,beat),{family:'shell',inversions:true,neckPosition:8});
  assert.deepEqual(at({...global,family:'barre',neckPosition:6,inversions:true},rows,4),{family:'barre',inversions:true,neckPosition:6});
  assert.deepEqual(mixedChordPreferences(global,[{beat:4}],rows),{count:1,family:'power',inversions:false,neckPosition:3,inherited:{family:true,inversions:true,neckPosition:true}});
});

test('partial inheritance cancels the selected field only and later inversion edits preserve existing markers',()=>{
  const original=[...ranges(),{startBeat:4,endBeat:4,family:'barre',neckPosition:10,inversions:true}];
  const inherited=updateChordPreferences(original,[4],{family:null});
  assert.deepEqual(at(global,inherited,4),{family:'power',inversions:true,neckPosition:10});
  assert.deepEqual(mixedChordPreferences(global,[{beat:4}],inherited).inherited,{family:true,inversions:false,neckPosition:false});
  const all=updateChordPreferences(inherited,[4],reset);
  const inverted=updateChordPreferences(all,[4],{inversions:true});
  assert.deepEqual(inverted.at(-1),{startBeat:4,endBeat:4,inversions:true,inherit:['family','neckPosition']});
  assert.deepEqual(at({...global,family:'open',neckPosition:2},inverted,4),{family:'open',inversions:true,neckPosition:2});
  const local=updateChordPreferences(inverted,[4],{family:'auto'});
  assert.deepEqual(at({...global,family:'power'},local,4),{family:'auto',inversions:true,neckPosition:3});
  assert.deepEqual(local.at(-1).inherit,['neckPosition']);
});

test('overlapping ranges and mixed selections retain last-rule provenance separately for every preference',()=>{
  const original=[...ranges(),{startBeat:2,endBeat:6,neckPosition:5}];
  const rows=updateChordPreferences(original,[4],{family:null});
  assert.deepEqual(at(global,rows,4),{family:'power',inversions:true,neckPosition:5});
  assert.deepEqual(at(global,rows,3),{family:'shell',inversions:true,neckPosition:5});
  const mixed=mixedChordPreferences(global,[{beat:3},{beat:4}],rows);
  assert.deepEqual(mixed,{count:2,family:'mixed',inversions:true,neckPosition:5,inherited:{family:false,inversions:false,neckPosition:false}});
  const explicitSame=[{startBeat:4,endBeat:4,family:'power'}];
  assert.equal(mixedChordPreferences(global,[{beat:4}],explicitSame).inherited.family,false);
  assert.equal(mixedChordPreferences(global,[{beat:4}],updateChordPreferences(explicitSame,[4],{family:null})).inherited.family,true);
});

test('box resetting fractional chord onsets adds point rules without epsilon splits or data mutation',()=>{
  const beat=4/3,original=ranges(),rows=updateChordPreferences(original,[beat,4,beat],reset);
  assert.equal(rows.length,3);
  assert.deepEqual(rows[0],original[0]);
  assert.equal(rows[1].startBeat,beat);assert.equal(rows[1].endBeat,beat);
  assert.deepEqual(at(global,rows,beat),global);assert.deepEqual(at(global,rows,4),global);
  assert.equal(at(global,rows,beat-0.0001).family,'shell');assert.equal(at(global,rows,beat+0.0001).family,'shell');
  rows[1].inherit.push('unrelated');assert.deepEqual(original,ranges());
});

test('actual generated TAB and tones follow the same inherited preferences reported by the inspector',()=>{
  const source=parseChordText('| C7 | C7 | C7 |'),before=structuredClone(source);
  const harmonyOverrides=updateChordPreferences(ranges(),[4],reset);
  const settings={...global,mode:'accompaniment',harmonyOverrides};
  const arranged=arrangeScore(source,'chords',settings);
  const first=arranged.part.notes.filter(note=>note.beat===0),middle=arranged.part.notes.filter(note=>note.beat===4);
  assert.deepEqual(pcs(middle),[0,7],'The reset chord contains the power-chord root and fifth, not shell thirds/sevenths.');
  assert.ok(pcs(first).includes(4)&&pcs(first).includes(10),'The unselected range still uses its original shell voicing.');
  const prefs=effectiveChordPreferences(settings,{beat:4});
  const expected=voiceChord('C7',[...GUITAR_TUNINGS.standard].reverse(),{...prefs,maxFret:24,previous:first.map(note=>({str:note.string,fret:note.fret,midi:note.midi}))});
  assert.deepEqual(positions(middle),positions(expected));
  assert.ok(middle.every(note=>GUITAR_TUNINGS.standard.at(-note.string)+note.fret===note.midi));
  const changed=arrangeScore(source,'chords',{...settings,family:'shell'});
  assert.ok(pcs(changed.part.notes.filter(note=>note.beat===4)).includes(4),'A later global family change reaches the restored chord.');
  assert.deepEqual(source,before);
});

test('walkdown chord previews resolve endpoint inherit markers instead of resurrecting a shell range',()=>{
  const harmonyOverrides=updateChordPreferences(ranges(),[4],reset);
  const candidate={
    from:{beat:0,symbol:'C7'},to:{beat:4,symbol:'G7'},
    variants:[{id:'test',path:[{beat:0,midi:48,string:5,fret:3},{beat:4,midi:43,string:6,fret:3}]}],
    previewSetup:{...global,harmonyOverrides,tuning:[...GUITAR_TUNINGS.standard].reverse(),open:[...GUITAR_TUNINGS.standard],maxFret:24,capo:0},
  };
  const result=previewWalkdown(candidate,{variant:'test',texture:'chords'});
  assert.ok(pcs(result.parts[0].notes.filter(note=>note.beat===0)).includes(4));
  assert.deepEqual(pcs(result.parts[0].notes.filter(note=>note.beat===4)),[2,7]);
});

test('inherit markers survive project save/reopen while malformed persisted marker lists are rejected',()=>{
  const source=parseChordText('| C7 | G7 | C7 |'),harmonyOverrides=updateChordPreferences(ranges(),[4],reset);
  const saved=parseProject(projectBytes(source,'chords',{...global,harmonyOverrides}));
  assert.deepEqual(saved.settings.harmonyOverrides,harmonyOverrides);
  assert.deepEqual(effectiveChordPreferences({...saved.settings,family:'open'},{beat:4}),{family:'open',inversions:false,neckPosition:3});
  const legacy=parseProject(projectBytes(source,'chords',{harmonyOverrides:ranges()}));
  assert.deepEqual(legacy.settings.harmonyOverrides,ranges());
  for(const inherit of [null,'family',[0],['unknown'],['family','family'],['family','neckPosition','inversions','family']]){
    assert.throws(()=>parseProject(projectBytes(source,'chords',{harmonyOverrides:[{startBeat:4,endBeat:4,inherit}]})),/projectinstellingen zijn ongeldig/);
  }
});

