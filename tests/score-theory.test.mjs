import assert from 'node:assert/strict';
import test from 'node:test';
import {describeTheorySelection,scoreTheory} from '../src/score-theory.mjs';
import {scoreTheoryBands} from '../src/score-theory-view.mjs';
import {harmonyToolAvailability} from '../src/harmony-tools.mjs';

const measures=Array.from({length:5},(_,i)=>({start:i*4,length:4,numerator:4,denominator:4,label:String(i+1)}));
const chords=[[0,'G7'],[1,'G7'],[4,'C7'],[8,'F'],[12,'G'],[16,'N.C.']].map(([beat,symbol])=>({beat,symbol}));
function makeScore(details={}){
  return {key:'F',mode:'major',measures:[...measures.slice(0,3),{...measures[3],key:'G',mode:'major'},measures[4]],
    parts:[{id:'p',name:'Piano',notes:[],chords,...details}]};
}

test('Score theory detects the actual G7–C7–F transition and ignores an extra G7 attack',()=>{
  const analysis=scoreTheory(makeScore());
  assert.deepEqual(analysis.changes.map(row=>[row.label,row.symbol]),[['V7/V','G7'],['V7','C7'],['I','F'],['I','G'],['?','N.C.']]);
  assert.equal(analysis.attacks[0].row,analysis.attacks[1].row);
  assert.equal(analysis.harmonyByMeasure[0].length,1);
  assert.equal(analysis.harmonyByMeasure[2][0].cadence,'V–I');
  assert(!analysis.harmonyByMeasure[3][0].cadence,'The explicitly changed key is a new center.');
  assert.equal(analysis.centers[3].changed,true);
  const card=describeTheorySelection(analysis,{index:0,beat:1});
  assert.equal(card.title,'G7');
  assert.equal(card.tick,2);
  assert.match(card.advanced,/V7\/V.*C7/);
  assert.match(card.expert,/B stijgt een halve toon naar C/);
});

test('Theory reads written Bb instrument names while audio events retain concert MIDI',()=>{
  const score=makeScore({name:'Bes-trompet',notationTransposition:'b-flat',notes:[
    {beat:0,duration:1,midi:65,editId:'a',spelling:{step:'F',alter:0,octave:4}},
    {beat:1,duration:1,midi:69,editId:'b',spelling:{step:'A',alter:0,octave:4}},
  ]});
  const analysis=scoreTheory(score);
  const card=describeTheorySelection(analysis,{index:0,noteIds:['b']});
  assert.equal(card.title,'B4');
  assert.equal(card.center.key,'G');
  assert.equal(card.scaleDegree,3);
  assert.equal(card.interval.number,3);
  assert.equal(card.interval.quality,'groot');
  assert.equal(card.notes[0].midi,69);
  assert.match(card.expert,/Geschreven B4 · klinkend A4/);
  assert.equal(analysis.harmonyByMeasure[0][0].symbol,'A7');
  assert.equal(analysis.harmonyByMeasure[0][0].soundingSymbol,'G7');
  assert.equal(analysis.harmonyByMeasure[0][0].label,'V7/V');
});

test('Ensemble theory bands align key changes with beats of another measure grid',()=>{
  const score=makeScore();
  const grid=[{start:0,length:8},{start:8,length:4},{start:12,length:8}];
  const bands=scoreTheoryBands(score,grid);
  assert.deepEqual(bands[0].rows.map(row=>row.label),['V7/V','V7']);
  assert.equal(bands[1].rows[0].cadence,'V–I');
  assert.equal(bands[2].key,'G');
});

test('A selected note uses the chord already sounding at its onset',()=>{
  const analysis=scoreTheory(makeScore({
    chords:[{beat:2,symbol:'C7'}],
    notes:[{beat:0,duration:1,midi:65,editId:'a'}],
  }));
  assert.equal(describeTheorySelection(analysis,{index:0,noteIds:['a']}).row,null);
  assert.equal(describeTheorySelection(analysis,{index:0}).tick,3);
});

test('Melodic instruments can explore theory with a single selected note',()=>{
  const context={guitarCapable:false,notes:[{midi:60,beat:0,duration:1}],chords:[]};
  assert.equal(harmonyToolAvailability('construct',context).enabled,true);
  assert.equal(harmonyToolAvailability('scales',context).enabled,true);
  assert.equal(harmonyToolAvailability('family',context).instrumentOnly,true);
  assert.equal(harmonyToolAvailability('scales',{...context,percussion:true}).instrumentOnly,true);
});
