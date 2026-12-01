import test from 'node:test';
import assert from 'node:assert/strict';
import {tempoLine,tempoLineModel} from '../src/tempo-line.mjs';
import {planPractice} from '../src/practice.mjs';

const measures=[4,3,6,4].reduce((rows,length)=>[...rows,{start:rows.length?rows.at(-1).start+rows.at(-1).length:0,length,numerator:length,denominator:4}],[]);
const score={tempo:120,measures,tempoMap:[{beat:5.5,bpm:90},{beat:13,bpm:150}],parts:[{id:'g',instrument:'guitar',notes:[]}]};

test('tempo graph preserves within-measure source changes and plots steps rather than invented ramps',()=>{
  const before=structuredClone(score);
  const model=tempoLineModel({score,bpm:60});
  assert.deepEqual(model.points.map(({beat,bpm,measure,position})=>[beat,bpm,measure,position]),[[0,60,1,1],[5.5,45,2,2.5],[13,75,4,4]]);
  assert.deepEqual(score,before);
  const html=tempoLine({score,bpm:60});
  assert.match(html,/class="tempo-step" d="M [^"]+ H [^"]+ V /);
  assert.match(html,/binnen de maat/);
  assert.match(html,/vóór herhalingen/);
});

test('graph and actual playback share selected-range scaling and absolute user tempo points',()=>{
  const options={score,bpm:80,firstMeasure:3,lastMeasure:4,points:[{measure:4,bpm:110}]};
  const model=tempoLineModel(options);
  const plan=planPractice(score,{partId:'g',mode:'metronome',bpm:80,firstMeasure:3,lastMeasure:4,tempoEdits:options.points});
  for(const bar of plan.bars) {
    const atStart=model.points.findLast(point=>point.beat<=bar.start+1e-7);
    assert.equal(bar.changes[0].bpm,atStart.bpm);
    const inside=model.points.filter(point=>point.beat>bar.start+1e-7&&point.beat<bar.start+bar.length-1e-7);
    assert.deepEqual(bar.changes.slice(1).map(point=>[point.beat,point.bpm]),inside.map(point=>[point.beat-bar.start,point.bpm]));
  }
  assert.equal(model.points.find(point=>point.measure===4).bpm,110);
  assert.equal(model.points.find(point=>point.measure===4).kind,'practice');
  assert.equal(model.points.find(point=>point.measure===3).kind,'start');
});

test('tempo at source beat zero wins over metadata, exactly as playback; flat tempi have finite coordinates',()=>{
  const altered={...score,tempoMap:[{beat:0,bpm:90}]};
  const model=tempoLineModel({score:altered,firstMeasure:2,bpm:45});
  assert.equal(model.points[0].bpm,45);
  const html=tempoLine({score:altered,bpm:90});
  assert.doesNotMatch(html,/NaN|Infinity/);
  assert.match(html,/data-tempo-cursor/);
  assert.match(html,/data-action="tempo-select:1"/);
});

test('single-measure score keeps cursor, native point button and graph within width',()=>{
  const single={...score,measures:[measures[0]],tempoMap:[]};
  const html=tempoLine({score:single,selectedMeasure:1});
  assert.match(html,/type="range" min="1" max="1"/);
  assert.match(html,/<button type="button" class="tempo-line-point/);
  assert.match(html,/aria-label="Maat 1: 120 BPM/);
  assert.doesNotMatch(html,/NaN|Infinity/);
});

test('graph rejects ambiguous duplicate points, nonexistent bars and invalid values without hiding the error',()=>{
  for(const options of [
    {points:[{measure:2,bpm:70},{measure:2,bpm:90}]},
    {points:[{measure:9,bpm:90}]},{points:[{measure:1,bpm:1001}]},
    {firstMeasure:4,lastMeasure:2},{bpm:0},
  ]) {
    assert.throws(()=>tempoLineModel({score,...options}));
    const html=tempoLine({score,...options});
    assert.match(html,/data-tempo-invalid/);
    assert.match(html,/role="status"/);
    assert.doesNotMatch(html,/<svg/);
  }
});
