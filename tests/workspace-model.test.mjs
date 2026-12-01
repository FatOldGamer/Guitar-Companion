import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSelection,extendSelection,getSelectionSummary,dominantSheetSelection,itemPracticeRange,effectiveChordPreferences,mixedChordPreferences,
  updateChordPreferences,validateChordCells,chordCellsFromText,chordCellsToChordPro,
  addChordCell,moveChordCell,removeChordCell,validateTempoRows,beatGrid,toggleGridHit,manualHitsFromGrid,
} from '../src/workspace-model.mjs';
import { parseChordText } from '../src/sources.mjs';

test('box selection uses a single dominant type and counts a note visible in staff and TAB only once',()=>{
  const candidates={note:['n1','n2','n2','n3'],chord:[0,1,2,3],text:[0]};
  assert.deepEqual(dominantSheetSelection(candidates,'note'),{kind:'chord',values:[0,1,2,3]});
  assert.equal(dominantSheetSelection({note:['n1'],chord:[0]},'chord').kind,'chord');
  assert.equal(dominantSheetSelection({note:[],chord:[],text:[]},'note'),null);
  const measures=[{start:0,length:4}];
  assert.deepEqual(getSelectionSummary({measures,chords:[{beat:1}],selection:{kind:'note',first:0}}).chordBeats,[]);
});

test('one selection continues and a group loops through the duration of its last sounding item',()=>{
  const measures=[{start:0,length:4},{start:4,length:4}];
  const one=itemPracticeRange({measures,kind:'note',items:[{beat:2.5,duration:.5}]});
  assert.deepEqual(one,{start:2.5,tail:true,automaticLoop:false});
  assert.deepEqual(itemPracticeRange({measures,kind:'note',items:[{beat:2.5,duration:.5},{beat:5,duration:1.5}]}),
    {start:2.5,end:6.5,tail:false,automaticLoop:true});
  assert.deepEqual(itemPracticeRange({measures,kind:'chord',items:[{beat:1,end:3},{beat:3,end:5}]}),
    {start:1,end:5,tail:false,automaticLoop:true});
});
import { readManualHits,planPractice } from '../src/practice.mjs';
import { arrangeScore } from '../src/arrangement.mjs';

const measures = Array.from({length:8},(_,index)=>({start:index*4,length:4,numerator:4,denominator:4,label:String(index)}));
const chords = [{beat:0,symbol:'C'},{beat:2,symbol:'Am'},{beat:4,symbol:'F'},{beat:12,symbol:'G7'}];

test('a first measure numbered zero is selected and a reversed range keeps its original anchor',()=>{
  const selected = normalizeSelection({kind:'measure',first:0},measures.length);
  assert.deepEqual(selected,{kind:'measure',first:0,last:0,anchor:0});
  const summary = getSelectionSummary({measures,selection:selected,chords});
  assert.equal(summary.label,'Maat 0');
  assert.equal(summary.chordCount,2);
  assert.deepEqual(summary.chordBeats,[0,2]);
  const anchor = normalizeSelection({kind:'measure',first:4},measures.length);
  const backwards = extendSelection(anchor,2,measures.length);
  const forwards = extendSelection(backwards,6,measures.length);
  assert.deepEqual([backwards.first,backwards.last,forwards.first,forwards.last,forwards.anchor],[2,4,4,6,4]);
  assert.equal(normalizeSelection({first:8},8),null);
  assert.equal(getSelectionSummary({measures,selection:null}).label,'Geen selectie');
});

test('chord, line and page selections use one measure span and report their actual scope',()=>{
  const chordSelection = {kind:'chord',first:0,last:1,chordBeats:[2,99,2]};
  assert.equal(getSelectionSummary({measures,chords,selection:chordSelection}).label,'1 akkoord · maten 0–1');
  assert.deepEqual(getSelectionSummary({measures,chords,selection:chordSelection}).chordBeats,[2]);
  assert.equal(getSelectionSummary({measures,selection:{kind:'line',first:0,last:3}}).label,'Regel · maten 0–3');
  assert.equal(getSelectionSummary({measures,selection:{kind:'page',first:0,last:3,page:1}}).label,'Pagina 1 · maten 0–3');
});

test('inversions alone inherit global power chords and preserve existing local voicing choices',()=>{
  const settings = {family:'power',inversions:false,neckPosition:6};
  const overrides = [{startBeat:0,endBeat:0,neckPosition:3},{startBeat:4,endBeat:4,family:'shell'}];
  const updated = updateChordPreferences(overrides,[0,4],{inversions:true});
  assert.deepEqual(effectiveChordPreferences(settings,{beat:0},updated),{family:'power',inversions:true,neckPosition:3});
  assert.deepEqual(effectiveChordPreferences(settings,{beat:4},updated),{family:'shell',inversions:true,neckPosition:6});
  assert.deepEqual(overrides,[{startBeat:0,endBeat:0,neckPosition:3},{startBeat:4,endBeat:4,family:'shell'}]);
  const source = parseChordText('| C | G7 |');
  const arrangement = arrangeScore(source,'chords',{...settings,harmonyOverrides:updated,mode:'accompaniment'});
  assert.ok(arrangement.part.notes.length>0);
  assert.equal(arrangement.options.harmonyOverrides[0].family,undefined);
});

test('local automatic differs from inheritance and mixed effective values are exposed',()=>{
  const settings = {family:'power',inversions:false,neckPosition:6};
  const overrides = [
    {startBeat:0,endBeat:12,neckPosition:5},
    {startBeat:0,endBeat:0,family:'auto',inversions:true,neckPosition:'auto'},
  ];
  const mixed = mixedChordPreferences(settings,[{beat:0},{beat:4}],overrides);
  assert.deepEqual(mixed,{count:2,family:'mixed',inversions:'mixed',neckPosition:'mixed',
    inherited:{family:false,inversions:false,neckPosition:false}});
  const inherit = updateChordPreferences(overrides,[0],{family:null,neckPosition:null});
  assert.deepEqual(effectiveChordPreferences(settings,{beat:0},inherit),{family:'power',inversions:true,neckPosition:6});
  assert.deepEqual(mixedChordPreferences(settings,[{beat:8}],[]),{count:1,family:'power',inversions:false,neckPosition:6,
    inherited:{family:true,inversions:true,neckPosition:true}});
  assert.deepEqual(effectiveChordPreferences(settings,{family:'auto',inversions:false}),{family:'auto',inversions:false,neckPosition:6});
});

test('adding, moving and removing a chord bar preserves every other authored cell',()=>{
  const original = ['Bb7 G7','Cm7','F7','Bb7'];
  const inserted = addChordCell(original,1,'N.C.');
  assert.deepEqual(inserted,['Bb7 G7','N.C.','Cm7','F7','Bb7']);
  const moved = moveChordCell(inserted,0,3);
  assert.deepEqual(moved,['N.C.','Cm7','F7','Bb7 G7','Bb7']);
  assert.deepEqual(removeChordCell(moved,0),['Cm7','F7','Bb7 G7','Bb7']);
  assert.deepEqual(original,['Bb7 G7','Cm7','F7','Bb7']);
  assert.deepEqual(moveChordCell(original,3,0),['Bb7','Bb7 G7','Cm7','F7']);
  assert.throws(()=>moveChordCell(original,0,4),/bestaande maat/);
});

test('unknown chords produce a targeted cell error and a valid grid becomes complete ChordPro',()=>{
  const original = ['C','Calt','F G7'];
  const invalid = validateChordCells(original);
  assert.equal(invalid.valid,false);
  assert.deepEqual(invalid.errors.map(({index,symbol})=>({index,symbol})),[{index:1,symbol:'Calt'}]);
  assert.throws(()=>chordCellsToChordPro(original),/Maat 2/);
  assert.deepEqual(original,['C','Calt','F G7']);
  const cells = [' Bb7  G7 ','N.C.','Cm7 F7','Bb6/9'];
  const text = chordCellsToChordPro(cells,{title:'Omloop',artist:'Eigen band',key:'Bb',tempo:84,meter:[3,4]});
  const parsed = parseChordText(text);
  assert.equal(parsed.title,'Omloop');
  assert.equal(parsed.tempo,84);
  assert.equal(parsed.measures.length,4);
  assert.ok(parsed.measures.every(bar=>bar.length === 3 && bar.numerator === 3));
  assert.deepEqual(parsed.parts[0].chords.map(chord=>chord.symbol),['Bb7','G7','N.C.','Cm7','F7','Bb6/9']);
  assert.deepEqual(chordCellsFromText(text).cells,['Bb7 G7','N.C.','Cm7 F7','Bb6/9']);
  assert.equal(parseChordText(chordCellsToChordPro(['-'])).parts[0].chords[0].symbol,'N.C.');
  assert.equal(validateChordCells(['']).valid,false);
});

test('the new chord grid never silently removes imported repeat or tempo structure',()=>{
  assert.throws(()=>chordCellsFromText('|: C | G7 :|'),/herhalingen/);
  assert.throws(()=>chordCellsFromText('{tempo: 84}\n| C |\n{tempo: 100}\n| G7 |'),/tempowisselingen/);
  assert.throws(()=>chordCellsToChordPro(['C'],{title:'A',meter:[0,4]}),/maatsoort/);
  assert.throws(()=>chordCellsToChordPro(['C'],{tempo:NaN}),/tempo/);
  const safe = chordCellsToChordPro(['C'],{title:'A}\n{tempo: 1000'});
  assert.equal(parseChordText(safe).tempo,90);
});

test('visual tempo rows validate complete written measures and feed the performed clock',()=>{
  const original = [{measure:'3',bpm:'120'},{measure:'1',bpm:'60'}];
  const valid = validateTempoRows(original,4);
  assert.deepEqual(valid,{valid:true,rows:[{measure:1,bpm:60},{measure:3,bpm:120}],errors:[]});
  assert.deepEqual(original,[{measure:'3',bpm:'120'},{measure:'1',bpm:'60'}]);
  assert.equal(validateTempoRows([{measure:2,bpm:90},{measure:2,bpm:100}],4).valid,false);
  assert.equal(validateTempoRows([{measure:0,bpm:90},{measure:5,bpm:1001}],4).valid,false);
  assert.equal(validateTempoRows([{measure:1,bpm:90}],undefined).valid,false);
  const score = parseChordText('| C | F | G7 | C |');
  const plan = planPractice(score,{mode:'metronome',tempoEdits:valid.rows});
  assert.equal(plan.duration,12);
});

test('visual tempo rows keep a gradual transition through validation',()=>{
  const rows=[{measure:'3',bpm:'120',transition:'linear',beforeBpm:100},{measure:'1',bpm:'60',transition:'step'}];
  const valid=validateTempoRows(rows,4);
  assert.deepEqual(valid,{valid:true,rows:[{measure:1,bpm:60,transition:'step'},{measure:3,bpm:120,transition:'linear',beforeBpm:100}],errors:[]});
  const score=parseChordText('| C | F | G7 | C |');
  const plan=planPractice(score,{mode:'metronome',tempoEdits:valid.rows});
  assert.ok(plan.duration<12);
});

test('a clicked beat grid maps ordinary and half beats to existing quarter-beat timing',()=>{
  const four = beatGrid(measures[0]);
  assert.deepEqual(four.map(hit=>[hit.offset,hit.label]),[[0,'1'],[.5,'&'],[1,'2'],[1.5,'&'],[2,'3'],[2.5,'&'],[3,'4'],[3.5,'&']]);
  let selected = toggleGridHit([],0);
  selected = toggleGridHit(selected,1.5);
  selected = toggleGridHit(selected,3);
  assert.deepEqual(readManualHits(manualHitsFromGrid(selected,measures[0])),[0,1.5,3]);
  assert.deepEqual(toggleGridHit(selected,1.5),[0,3]);
  const eighths = {length:1.5,numerator:3,denominator:8};
  assert.deepEqual(beatGrid(eighths).map(hit=>hit.offset),[0,.25,.5,.75,1,1.25]);
  assert.deepEqual(readManualHits(manualHitsFromGrid([0,.75,1],eighths)),[0,.75,1]);
  assert.throws(()=>manualHitsFromGrid([4],measures[0]),/binnen de maat/);
  assert.throws(()=>manualHitsFromGrid([]),/aanslagen/);
});
