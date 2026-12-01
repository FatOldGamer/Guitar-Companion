import test from 'node:test';
import assert from 'node:assert/strict';
import { parseProject, projectBytes, verifyScore } from '../src/project.mjs';

const score=()=>({title:'Eén maat',tempo:90,measures:[{start:0,length:4,numerator:4,denominator:4}],
  parts:[{id:'guitar',name:'Gitaar',instrument:'guitar',notes:[{beat:0,duration:4,midi:64}],chords:[]}]});

test('project rejects malformed persisted editing and practice collections before loading the score',()=>{
  for(const settings of [{lineOverrides:null},{pageOverrides:{}},{sections:[] ,harmonyOverrides:[null]},
    {annotations:[{measure:0,text:[]}]},{walkdownChoices:[{id:'one',action:'skip',texture:'invalid'}]}]){
    assert.throws(()=>parseProject(projectBytes(score(),'guitar',settings)),/projectinstellingen zijn ongeldig/);
  }
  for(const practice of [{attempts:{}},{tempoEdits:'12:95'},{attempts:[null]},{tempoEdits:[{measure:1,bpm:[]}]}]){
    assert.throws(()=>parseProject(projectBytes(score(),'guitar',{},practice)),/oefeninstellingen zijn ongeldig/);
  }
});

test('older projects without optional settings and current practice metadata remain openable',()=>{
  const source=score();
  const older=parseProject(projectBytes(source,'guitar',undefined,undefined));
  assert.deepEqual(older.settings,{});
  assert.equal(older.practice,undefined);
  const settings={orientation:'portrait',range:null,harmonyOverrides:[{startBeat:0,endBeat:0,family:'shell'}],
    walkdownChoices:[{id:'walk:0:4',variant:null,action:'skip',texture:'notes'}],lineOverrides:[{startMeasure:0,count:4}]};
  const practice={mode:'score',firstMeasure:1,lastMeasure:1,bpm:84,loops:2,latencyMs:350,
    attempts:[{mode:'score',partId:'guitar',bpm:84,when:'2026-11-18T09:00:00Z',matched:2,uncertain:0,different:1,missed:0,
      issues:[{measure:1,different:1}],timingErrorMs:41}]};
  const parsed=parseProject(projectBytes(source,'guitar',settings,practice));
  assert.deepEqual(parsed.score,source);
  assert.deepEqual(parsed.settings,settings);
  assert.deepEqual(parsed.practice,practice);
});

test('click adjustment saves separately from the practice tempo and microphone correction',()=>{
  const source=score(),practice={clickOffsetMs:12,bpm:90,latencyMs:35};
  const opened=parseProject(projectBytes(source,'guitar',{},practice));
  assert.deepEqual(opened.score,source);
  assert.deepEqual(opened.practice,practice);
  for(const clickOffsetMs of [-31,51,1.5,'12'])assert.throws(()=>parseProject(projectBytes(source,'guitar',{},{clickOffsetMs})),/oefeninstellingen zijn ongeldig/);
});

test('unlimited and large finite practice repeats roundtrip in the workspace and individual parts',()=>{
  const source=score();
  for (const loops of [null,13,1000,Number.MAX_SAFE_INTEGER]){
    const practice={loops};
    const opened=parseProject(projectBytes(source,'guitar',{},practice,{guitar:{settings:{},practice}}));
    assert.equal(opened.practice.loops,loops);
    assert.equal(opened.partStates.guitar.practice.loops,loops);
  }
  for (const loops of [0,-1,1.5,'13',Number.MAX_SAFE_INTEGER+1]){
    assert.throws(()=>parseProject(projectBytes(source,'guitar',{},{loops})),/oefeninstellingen zijn ongeldig/);
  }
});

test('practice mix roundtrips a ten-band curve, a preamp and earlier three-band settings',()=>{
  const open=mix=>parseProject(projectBytes(score(),'guitar',{},{mix})).practice.mix;
  const legacy={lowDb:5,midDb:-2,highDb:3},eq=[-12,0,1,2,3,4,5,6,0,12];
  assert.deepEqual(open(legacy),legacy);
  assert.deepEqual(open({...legacy,eq,preampDb:-3}),{...legacy,eq,preampDb:-3});
  for(const mix of [{eq:eq.slice(1)},{eq:[...eq,0]},{eq:eq.map(()=>13)},{eq:['0',...eq.slice(1)]},{preampDb:12.1}]){
    assert.throws(()=>open(mix),/oefeninstellingen zijn ongeldig/);
  }
});

test('playing contexts roundtrip optional assumptions and reject malformed or duplicated chord anchors',()=>{
  const context={beat:0,symbol:'Cmaj7',externalBass:36,melody:64,rootless:true,voicingType:'spread',genre:'jazz',strictTones:true,exact:false};
  const source=score(),opened=parseProject(projectBytes(source,'guitar',{harmonyContexts:[context]}));
  assert.deepEqual(opened.settings.harmonyContexts,[context]);assert.deepEqual(opened.score,source);
  assert.doesNotThrow(()=>parseProject(projectBytes(source,'guitar',{harmonyContexts:[{beat:0,symbol:'C'}]})));
  for(const rows of [null,[null],[context,context],[{...context,beat:-1}],[{...context,externalBass:128}],[{...context,melody:'E4'}],[{...context,rootless:'true'}],[{...context,voicingType:'drop9'}],[{...context,genre:'x'.repeat(81)}]]){
    assert.throws(()=>parseProject(projectBytes(source,'guitar',{harmonyContexts:rows})),/projectinstellingen zijn ongeldig/);
  }
});

test('malformed source parts and zero-beat meters are reported as invalid project music',()=>{
  const badPart=score();badPart.parts.push(null);
  assert.throws(()=>verifyScore(badPart),/ongeldige partij/);
  const badMeter=score();badMeter.measures[0].numerator=0;
  assert.throws(()=>verifyScore(badMeter),/ongeldige maatindeling/);
});

test('the project boundary reports malformed notes as music errors', () => {
  for (const badNote of [null, [], {beat: '0', duration: 4, midi: 64}, {beat: 0, duration: 0, midi: 64}]) {
    const source = score();
    source.parts[0].notes = [badNote];
    assert.throws(() => parseProject(projectBytes(source, 'guitar', {})), /ongeldige noten of akkoorden/);
  }
});

test('a project source reference requires an actual saved document', () => {
  const source = score();
  source.parts[0].sourceId = 'toString';
  assert.throws(() => parseProject(projectBytes(source, 'guitar', {}, undefined, undefined, {})), /bronverwijzing/);
  const documents = {toString: {name: 'bron.pdf', base64: 'ZmlsZQ=='}};
  const parsed = parseProject(projectBytes(source, 'guitar', {}, undefined, undefined, documents));
  assert.deepEqual(parsed.documents, documents);
});

test('reopening checks track-specific grids and the actual anchors used by the layout planners',()=>{
  const source=score();
  source.measures.push({...source.measures[0],start:4});
  source.parts[0].measures=[{...source.measures[0]}];
  const parse=(settings={})=>parseProject(projectBytes(source,'guitar',settings));
  assert.equal(parse({lineOverrides:[{startMeasure:0,count:6}]}).settings.lineOverrides[0].count,6);
  for(const settings of [
    {lineOverrides:[{startMeasure:1,count:4}]},
    {lineOverrides:[{startMeasure:0,count:4},{startMeasure:0,count:2}]},
    {lineBreaks:[1]},
    {pageOverrides:[{page:1,count:4},{page:1,count:2}]},
  ]) assert.throws(()=>parse(settings),/projectinstellingen zijn ongeldig/);
  for(const measures of ['broken',[],[...source.measures.slice(0,1),{...source.measures[1],start:4.001}]]){
    source.parts[0].measures=measures;
    assert.throws(()=>parse(),/ongeldige maatindeling/);
  }
  delete source.parts[0].measures;
  source.tempoMap=0;
  assert.throws(()=>parse(),/ongeldige tempogegevens/);
  delete source.tempoMap;
  assert.equal(parse({lineOverrides:[{startMeasure:1,count:4}]}).score.measures.length,2);
  assert.deepEqual(parse({lineBreaks:[1]}).settings.lineBreaks,[1]);
  assert.equal(parse().settings.lineBreaks,undefined);
  for(const lineBreaks of [null,[0],[1,1],[2],['1']]) {
    assert.throws(()=>parse({lineBreaks}),/projectinstellingen zijn ongeldig/);
  }
});

test('bladeditor settings survive saving and reject invalid numbers or duplicate edit anchors',()=>{
  const source=score();
  const parse=settings=>parseProject(projectBytes(source,'guitar',settings));
  const settings={
    notation:'staff',showChords:false,fitPages:2,noteSize:110,staffWidth:85,textSize:90,chordGripDisplay:'both',chordGripPlacement:'above',
    chordsOnChangeOnly:true,
    noteOverrides:[{id:'source:0',shift:-1}],
    chordSymbolOverrides:[{id:'chord:0',symbol:'Fm7/C',transposition:-3}],
    measureOverrides:[{measure:0,beginBarline:'none',endBarline:'double',breakMark:true,repeatStart:false,repeatEnd:2,volta:[1,2],
      sectionLetter:'A',sectionName:'Intro',text:'Break',coda:true,toCoda:false}],
  };
  assert.deepEqual(parse(settings).settings,settings);
  assert.equal(parse({...settings,chordsOnChangeOnly:false}).settings.chordsOnChangeOnly,false);
  assert.equal(parse({}).settings.chordsOnChangeOnly,undefined);
  assert.deepEqual(parse(settings).score,source);
  for (const changes of [
    {fitPages:41},{showChords:'false'},{staffWidth:101},{textSize:9},{noteSize:150.5},
    {chordGripDisplay:'under'},{chordGripPlacement:'inline'},{chordsOnChangeOnly:'true'},
    {noteOverrides:[{id:'source:0',shift:128}]},
    {noteOverrides:[...settings.noteOverrides,...settings.noteOverrides]},
    {chordSymbolOverrides:[{id:'chord:0',symbol:' '}]},
    {measureOverrides:[{measure:1,endBarline:'double'}]},
    {measureOverrides:[{measure:0,volta:[2,2]}]},
    {measureOverrides:[{measure:0,repeatEnd:1}]},
    {measureOverrides:[{measure:0,beginBarline:'final'}]},
    {measureOverrides:[{measure:0,breakMark:'Break'}]},
    {measureOverrides:[{measure:0,coda:'yes'}]},
    {measureOverrides:[{measure:0,toCoda:1}]},
  ]) assert.throws(()=>parse({...settings,...changes}),/projectinstellingen zijn ongeldig/);
});

test('independent sheet component sizes persist optional finite percentages without changing source music',()=>{
  const fields=['staffHeight','tabHeight','tabNumberSize','titleSize','subtitleSize','headingSize','creditSize',
    'chordSize','gripSize','legendGripSize','annotationSize','sectionSize','variationSize','measureNumberSize','pageNumberSize',
    'sourceTextSize','techniqueSize','formSize','sectionLetterSize','legendTitleSize'];
  const original=score(),before=structuredClone(original);
  const parse=settings=>parseProject(projectBytes(original,'guitar',settings));
  const olderSettings={notation:'both',noteSize:100,textSize:100,chordLegend:true};
  const older=parse(olderSettings);
  assert.deepEqual(older.settings,olderSettings);
  for(const field of fields)assert.equal(Object.hasOwn(older.settings,field),false);
  const settings={...olderSettings,noteSize:10,textSize:10,staffWidth:10,...Object.fromEntries(fields.map((field,index)=>[field,index%3===0?10:index%3===1?12.5:200]))};
  const current=parse(settings);
  assert.deepEqual(current.settings,settings);
  assert.deepEqual(current.score,before);
  assert.deepEqual(original,before);
  for(const field of fields){
    for(const value of [NaN,Infinity,-Infinity,-1,0,9.999,200.001,null,'100',true,{},[]]){
      assert.throws(()=>parse({...settings,[field]:value}),/projectinstellingen zijn ongeldig/,`${field} rejects ${String(value)}`);
    }
  }
  for(const settings of [{noteSize:9},{noteSize:151},{noteSize:10.5},{textSize:9},{textSize:161},{textSize:10.5},{staffWidth:9},{staffWidth:10.5}]){
    assert.throws(()=>parse(settings),/projectinstellingen zijn ongeldig/,'The lower limit is 10 and the existing integer precision remains.');
  }
});
