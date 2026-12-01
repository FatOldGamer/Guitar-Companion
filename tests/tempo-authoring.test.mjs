import test from 'node:test';
import assert from 'node:assert/strict';
import * as midiPackage from '@tonejs/midi';
import {arrangeScore} from '../src/arrangement.mjs';
import {scoreToXml,scoreToMidi} from '../src/export.mjs';
import {parseMusicXml} from '../src/sources.mjs';
import {parseProject,projectBytes} from '../src/project.mjs';
import {planPractice} from '../src/practice.mjs';
import {scoreTempoPoints,tempoAt} from '../src/tempo-model.mjs';
import {scoreProvenance} from '../src/notation.mjs';
import {builderFromScore,applyCompositionEdit,remapArrangementState} from '../src/composition-model.mjs';
import {insertBuilderBar,removeBuilderBar} from '../src/chord-builder-model.mjs';

const Midi=midiPackage.Midi??midiPackage.default?.Midi;
const decode=new TextDecoder();
function source(){
  const measures=Array.from({length:4},(_,i)=>({start:i*4,length:4,numerator:4,denominator:4,label:String(i+1)}));
  return {title:'Geschreven tempi',key:'C',tempo:120,tempoMap:[{beat:0,bpm:120},{beat:8,bpm:96}],measures,
    parts:[{id:'g',name:'Gitaar',instrument:'guitar',notes:measures.map((bar,i)=>({beat:bar.start,duration:1,midi:60+i})),chords:[]}]};
}
const near=(actual,expected,tolerance=.001)=>assert.ok(Math.abs(actual-expected)<tolerance,`${actual} differs from ${expected}`);

test('authored tempo overlays change the actual score exported to XML and MIDI without changing the source',async()=>{
  const original=source(),before=structuredClone(original),settings={mode:'original',tempoOverrides:[{measure:2,bpm:72}]},settingsBefore=structuredClone(settings);
  const arranged=arrangeScore(original,'g',settings);
  assert.deepEqual(arranged.score.tempoMap,[{beat:0,bpm:120},{beat:4,bpm:72},{beat:8,bpm:96}]);
  const xml=decode.decode(scoreToXml(arranged.score));
  assert.match(xml,/<sound tempo="72"\/>/);
  const reopened=await parseMusicXml(xml);
  assert.deepEqual(reopened.tempoMap,arranged.score.tempoMap);
  const midi=new Midi(scoreToMidi(arranged.score));
  near(midi.header.tempos.find(point=>point.ticks===4*midi.header.ppq).bpm,72);
  assert.deepEqual(original,before);
  assert.deepEqual(settings,settingsBefore);
});

test('the PDF header score receives the actual authored first tempo and identifies an edited source',()=>{
  const original=source();original.recognition={sourceVerified:true};
  const settings={mode:'original',tempoOverrides:[{measure:1,bpm:73.5}]},arranged=arrangeScore(original,'g',settings);
  // renderSheet's printed header consumes score.tempo; the first measure does
  // not receive the later-measure tempo-mark element. Test that input contract.
  assert.equal(arranged.score.tempo,73.5);
  assert.equal(arranged.score.tempoMap[0].bpm,73.5);
  assert.equal(tempoAt(scoreTempoPoints(arranged.score),0),73.5);
  assert.equal(scoreProvenance(arranged.score,settings).edited,true);
  assert.match(scoreProvenance(arranged.score,settings).label,/bewerking controleren/);
  assert.equal(original.tempo,120);
});

test('authored linear endpoints and beforeBpm survive XML and project reopening and reach MIDI playback',async()=>{
  const original=source();original.tempoMap=[{beat:0,bpm:120}];
  const settings={mode:'original',tempoOverrides:[{measure:2,bpm:80,transition:'linear',beforeBpm:100},{measure:3,bpm:60,transition:'linear'}]};
  const arranged=arrangeScore(original,'g',settings);
  assert.equal(tempoAt(scoreTempoPoints(arranged.score),2),110);
  assert.equal(tempoAt(scoreTempoPoints(arranged.score),4),80);
  const reopened=await parseMusicXml(decode.decode(scoreToXml(arranged.score)));
  assert.deepEqual(reopened.tempoMap,arranged.score.tempoMap);
  const project=parseProject(projectBytes(original,'g',settings));
  assert.deepEqual(project.score,original);
  assert.deepEqual(project.settings,settings);
  assert.deepEqual(arrangeScore(project.score,'g',project.settings).score.tempoMap,arranged.score.tempoMap);
  const midi=new Midi(scoreToMidi(arranged.score));
  near(midi.header.tempos.find(point=>point.ticks===2*midi.header.ppq).bpm,110);
  near(midi.header.tempos.find(point=>point.ticks===4*midi.header.ppq).bpm,80);
  near(midi.header.ticksToSeconds(16*midi.header.ppq),planPractice(arranged.score,{lastMeasure:4}).duration,.003);
});

test('authored tempo rows are remapped as one-based measures after insertion and deletion',()=>{
  const original=source(),settings={tempoOverrides:[{measure:1,bpm:120},{measure:3,bpm:80,transition:'linear',beforeBpm:100}]};
  const added=applyCompositionEdit(original,'g',insertBuilderBar(builderFromScore(original,'g'),1,{meter:[5,8],chords:[{symbol:'C',duration:[5,2]}]}));
  const remapped=remapArrangementState({settings},added.mapping).state.settings;
  assert.deepEqual(remapped.tempoOverrides,[{measure:1,bpm:120},{measure:4,bpm:80,transition:'linear',beforeBpm:100}]);
  const played=arrangeScore(added.score,'g',{mode:'original',...remapped}).score;
  assert.equal(played.tempoMap.find(point=>point.beat===10.5).bpm,80);
  const deleted=applyCompositionEdit(original,'g',removeBuilderBar(builderFromScore(original,'g'),2));
  const removed=remapArrangementState({settings},deleted.mapping);
  assert.deepEqual(removed.state.settings.tempoOverrides,[{measure:1,bpm:120}]);
  assert.equal(removed.unmapped.length,1);
  assert.deepEqual(settings.tempoOverrides[1],{measure:3,bpm:80,transition:'linear',beforeBpm:100});
});

test('authored tempo validation rejects duplicate anchors and invalid incoming ramp endpoints',()=>{
  for(const tempoOverrides of [null,[{measure:0,bpm:90}],[{measure:5,bpm:90}],
    [{measure:2,bpm:90},{measure:2,bpm:100}],
    [{measure:2,bpm:14}],[{measure:2,bpm:1001}],
    ...[null,'100',14,1001].map(beforeBpm=>[{measure:2,bpm:80,transition:'linear',beforeBpm}]),
    [{measure:2,bpm:80,transition:'step',beforeBpm:100}]])
    assert.throws(()=>parseProject(projectBytes(source(),'g',{tempoOverrides})),/projectinstellingen zijn ongeldig/);
  for(const bpm of [15,1000])assert.equal(parseProject(projectBytes(source(),'g',{tempoOverrides:[{measure:2,bpm}]})).settings.tempoOverrides[0].bpm,bpm);
});

test('extra persisted properties cannot move an authored tempo away from its selected measure',()=>{
  const settings={mode:'original',tempoOverrides:[{measure:2,bpm:72,beat:999}]},arranged=arrangeScore(source(),'g',settings).score;
  assert.equal(arranged.tempoMap.find(point=>point.beat===4).bpm,72);
  assert.ok(arranged.tempoMap.every(point=>point.beat!==999));
  assert.ok(!Object.hasOwn(arranged.tempoMap.find(point=>point.beat===4),'measure'));
});
