import test from 'node:test';
import assert from 'node:assert/strict';
import {endingDisplay,endingKey,hasEnding} from '../src/ending-data.mjs';
import {verifyScore,projectBytes,parseProject} from '../src/project.mjs';
import {scoreToXml,scoreToMidi} from '../src/export.mjs';
import {parseMusicXml} from '../src/sources.mjs';
import {performedPracticeMeasures} from '../src/practice.mjs';

const makeScore=()=>({title:'Letterlijke eindes',key:'C',tempo:120,
  measures:Array.from({length:6},(_,i)=>({start:i*4,length:4,numerator:4,denominator:4,label:String(i+1),
    ...[{repeatStart:true},{volta:[1],endingText:''},{volta:[1],endingText:'',repeatEnd:2},
        {volta:[2],endingText:'Last time'},{volta:[2],endingText:'Last time'},{}][i]})),
  parts:[{id:'g',name:'Gitaar',instrument:'guitar',notes:Array.from({length:6},(_,i)=>({beat:i*4,duration:4,midi:60+i})),chords:[]}]});
const labels=score=>score.measures.map(bar=>Object.hasOwn(bar,'endingText')?bar.endingText:null);

test('empty label is an explicit visible ending, distinct from no ending and default numbers',()=>{
  assert.equal(hasEnding({}),false);
  assert.equal(hasEnding({endingText:''}),true);
  assert.equal(endingDisplay({volta:[1],endingText:''}),'');
  assert.equal(endingDisplay({volta:[2],endingText:'Laatste maal'}),'Laatste maal');
  assert.equal(endingDisplay({volta:[1,2]}),'1, 2.');
  assert.equal(endingKey({volta:[1],endingText:''}),endingKey({volta:[1],endingText:'Several times'}));
});

test('literal and unlabelled MusicXML brackets survive reopening without changing the performance',async()=>{
  const score=makeScore(),route=performedPracticeMeasures(score.measures);
  const raw=scoreToXml(score),xml=new TextDecoder().decode(raw);
  assert.match(xml,/<ending number="2" type="start">Last time<\/ending>/);
  assert.match(xml,/guitarist-companion-ending-labels/);
  assert.ok(!xml.includes('\u200b'));
  const imported=await parseMusicXml(xml);
  assert.deepEqual(labels(imported),labels(score));
  assert.deepEqual(performedPracticeMeasures(imported.measures),route);
  assert.deepEqual(scoreToMidi(imported),scoreToMidi(score));
  const project=parseProject(projectBytes(score,'g',{},{}));
  assert.deepEqual(labels(project.score),labels(score));
});

test('MusicXML can carry a literal bracket without inventing a numbered branch',async()=>{
  const score=makeScore();
  for(const bar of score.measures)for(const field of ['volta','endingText','repeatStart','repeatEnd'])delete bar[field];
  score.measures[1].endingText='Several times';score.measures[2].endingText='Several times';
  score.measures[4].endingText='';
  const xml=new TextDecoder().decode(scoreToXml(score));
  assert.match(xml,/<ending number="" type="start">Several times<\/ending>/);
  const imported=await parseMusicXml(xml);
  assert.deepEqual(labels(imported),labels(score));
  assert.ok(imported.measures.every(bar=>!bar.volta));
  assert.deepEqual(performedPracticeMeasures(imported.measures),[0,1,2,3,4,5]);
  score.measures[0].repeatStart=true;
  score.measures[2].repeatEnd=3;
  const repeatedXml=new TextDecoder().decode(scoreToXml(score));
  assert.ok(!repeatedXml.includes('<repeat direction="backward" times='));
  const repeated=await parseMusicXml(repeatedXml);
  assert.equal(repeated.measures[2].repeatEnd,3);
  assert.deepEqual(performedPracticeMeasures(repeated.measures),performedPracticeMeasures(score.measures));
});

test('malformed empty-label metadata cannot create a bracket on an unrelated measure',async()=>{
  const xml=new TextDecoder().decode(scoreToXml(makeScore()));
  const unsafe=xml.replace('name="guitarist-companion-ending-labels">', 'name="ignored-labels">')
    .replace('</miscellaneous>','<miscellaneous-field name="guitarist-companion-ending-labels">{"version":1,"measures":[{"measure":6,"text":""}]}</miscellaneous-field></miscellaneous>');
  const imported=await parseMusicXml(unsafe);
  assert.equal(Object.hasOwn(imported.measures[5],'endingText'),false);
  assert.ok(imported.warnings.some(warning=>warning.includes('lege eindeteksten')));
  assert.equal(imported.measures[3].endingText,'Last time');
});

test('standard ending text preserves escaped punctuation and authored whitespace',async()=>{
  const score=makeScore();
  score.measures[3].endingText=score.measures[4].endingText=' Last <time> & reprise ';
  const imported=await parseMusicXml(new TextDecoder().decode(scoreToXml(score)));
  assert.equal(imported.measures[3].endingText,' Last <time> & reprise ');
  assert.equal(imported.measures[4].endingText,' Last <time> & reprise ');
});

test('ending text is bounded and both reference muting flags retain true and false in XML',async()=>{
  for(const value of [null,{},'x'.repeat(121),'bad\u0000label']){
    const score=makeScore();score.measures[1].endingText=value;
    assert.throws(()=>verifyScore(score),/alternatief einde/);
    assert.throws(()=>scoreToXml(score),/alternatief einde/);
  }
  const score=makeScore();
  Object.assign(score.parts[0].notes[1],{playbackMuted:true,omitOnFinalPass:true});
  Object.assign(score.parts[0].notes[2],{playbackMuted:false,omitOnFinalPass:false});
  const imported=await parseMusicXml(new TextDecoder().decode(scoreToXml(score)));
  assert.deepEqual(imported.parts[0].notes.slice(1,3).map(({playbackMuted,omitOnFinalPass})=>({playbackMuted,omitOnFinalPass})),
    [{playbackMuted:true,omitOnFinalPass:true},{playbackMuted:false,omitOnFinalPass:false}]);
  for(const value of [0,'yes',null]){
    score.parts[0].notes[0].omitOnFinalPass=value;
    assert.throws(()=>verifyScore(score),/laatste herhaling/);
  }
});
