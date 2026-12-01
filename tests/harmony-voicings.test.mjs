import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {generateHarmonyVoicings as generate,validateManualHarmonyVoicing as manual,isHarmonyVoicingType,rankHarmonyVoicings,harmonyNeckRegion} from '../src/harmony-voicings.mjs';
import {minimumGripFingers} from '../src/grip-fingering.mjs';
import {mod12,parseHarmonyChord} from '../src/harmony-theory.mjs';

const mids=candidate=>candidate.notes.map(n=>n.midi).sort((a,b)=>a-b);
const pcs=candidate=>new Set(candidate.notes.map(n=>mod12(n.midi)));
const exactFixture={symbol:'C/E',bassMode:'any',exactPitches:[52,55,60,64],limit:1000};

test('ordinary triads require all three chord tones; display limits never change total',()=>{
  const one=generate({symbol:'C',limit:1}),many=generate({symbol:'C',limit:20});
  assert.ok(one.total>20);assert.equal(one.total,many.total);assert.equal(one.candidates.length,1);assert.equal(many.candidates.length,20);
  assert.deepEqual(one.candidates[0],many.candidates[0]);
  for(const candidate of many.candidates){assert.deepEqual(pcs(candidate),new Set([0,4,7]));assert.equal(mod12(candidate.bass),0);assert.equal(minimumGripFingers(candidate.notes),candidate.fingers);}
  assert.equal(one.coverage.complete,true);assert.equal(one.coverage.windowFrets,4);assert.equal(one.coverage.distinctCandidates,one.total);
  assert.match(one.coverage.description,/vier/);assert.equal(one.coverage.maxFretPhysical,24);
});

test('extended, altered, diminished and strict chord requirements are preserved explicitly',()=>{
  for(const symbol of ['C7','Cmaj9','Cm7b5','Cdim7','C7#9','C7#11','C13']){
    const result=generate({symbol,bassMode:'any',limit:20});assert.ok(result.total>0,symbol+': '+result.reason);
    const definition=parseHarmonyChord(symbol);
    for(const candidate of result.candidates)for(const pc of definition.requiredPitchClasses)assert.ok(pcs(candidate).has(pc),symbol+' misses '+pc);
  }
  const basic=generate({symbol:'C7',family:'shell'});assert.ok(basic.total);
  assert.ok(basic.candidates.every(candidate=>candidate.missingTones.includes('G')));
  const strict=generate({symbol:'C7',strictTones:true});assert.ok(strict.total);
  assert.ok(strict.candidates.every(candidate=>pcs(candidate).size===4&&candidate.missingTones.length===0));
  const impossible=generate({symbol:'C13',strictTones:true});assert.equal(impossible.total,0);assert.match(impossible.reason,/zes/);
});

test('shells retain normal triads and characteristic tones, without inventing sevenths',()=>{
  for(const symbol of ['C','Cm','Csus4']){
    const result=generate({symbol,family:'shell'});assert.ok(result.total,symbol);
    assert.ok(result.candidates.every(candidate=>candidate.notes.length===3&&candidate.missingTones.length===0));
    const allowed=new Set(parseHarmonyChord(symbol).pitchClasses);
    for(const candidate of result.candidates)for(const note of candidate.notes)assert.ok(allowed.has(mod12(note.midi)));
  }
  const altered=generate({symbol:'C7#5',family:'shell'});assert.ok(altered.total);
  assert.ok(altered.candidates.every(candidate=>pcs(candidate).has(8)));
});

test('power grips contain perfect fifths and never silently replace an explicit chord quality',()=>{
  for(const symbol of ['C','Cm','C5']){
    const result=generate({symbol,family:'power',bassMode:'any'});assert.ok(result.total);
    for(const candidate of result.candidates){assert.deepEqual(pcs(candidate),new Set([0,7]));assert.ok(candidate.notes.length<=3);}
  }
  for(const symbol of ['C7','Cdim','Caug','Cno5']){
    const result=generate({symbol,family:'power'});assert.equal(result.total,0);assert.match(result.reason,/karaktertonen|kwint/);
  }
  const inversion=manual([3,3,5,5,null,null],{symbol:'C5',family:'auto',bassMode:'any'});
  assert.ok(inversion.candidate,inversion.error);assert.equal(mod12(inversion.candidate.bass),7);assert.ok(!pcs(inversion.candidate).has(4));
  assert.match(generate({symbol:'C',family:'power',strictTones:true}).reason,/strijdige/);
  assert.ok(generate({symbol:'C5',family:'power',strictTones:true}).total);
  assert.match(generate({symbol:'C/E',family:'power'}).reason,/slashbas/);
  assert.match(generate({symbol:'C',family:'power',melody:64}).reason,/melodietoon/);
});

test('slash bass is independent of the root and external bass determines ensemble context',()=>{
  const result=generate({symbol:'C/E',limit:30});assert.ok(result.total);
  assert.ok(result.candidates.every(c=>mod12(c.bass)===4));
  const same=manual([null,null,2,0,1,0],{symbol:'C',externalBass:36});
  assert.ok(same.candidate,same.error);assert.equal(same.candidate.bass,52);assert.equal(same.candidate.ensembleBass,36);
  const externalSlash=manual([null,3,2,0,1,0],{symbol:'C/E',externalBass:28});
  assert.ok(externalSlash.candidate,externalSlash.error);assert.equal(externalSlash.candidate.ensembleBass,28);
  const wrongSlash=manual([null,3,2,0,1,0],{symbol:'C/E'});assert.equal(wrongSlash.candidate,null);assert.match(wrongSlash.error,/bas/);
  const nonChord=generate({symbol:'C/D',limit:10});assert.ok(nonChord.total);assert.ok(nonChord.candidates.every(c=>mod12(c.bass)===2&&pcs(c).has(0)&&pcs(c).has(4)&&pcs(c).has(7)));
});

test('rootless voicings need the real external root below the guitar and disclose the assumption',()=>{
  const absent=generate({symbol:'Cmaj7',rootless:true});assert.equal(absent.total,0);assert.match(absent.reason,/externe bas/);
  const wrong=generate({symbol:'Cmaj7',rootless:true,externalBass:28});assert.equal(wrong.total,0);assert.match(wrong.reason,/grondtoon/);
  const result=generate({symbol:'Cmaj7',rootless:true,externalBass:36,family:'shell'});assert.ok(result.total);
  for(const candidate of result.candidates){assert.ok(!pcs(candidate).has(0));assert.ok(pcs(candidate).has(4));assert.ok(pcs(candidate).has(11));assert.equal(candidate.ensembleBass,36);assert.match(candidate.explanation,/externe C2/);}
  assert.ok(result.coverage.assumptions.some(text=>/externe/.test(text)));
  const higher=generate({symbol:'Cmaj7',rootless:true,externalBass:120});assert.equal(higher.total,0);
});

test('exact refingering preserves register and all duplicates, including incomplete source voicings',()=>{
  const result=generate(exactFixture);assert.ok(result.total>1,result.reason);
  assert.ok(result.candidates.every(candidate=>assert.deepEqual(mids(candidate),exactFixture.exactPitches)===undefined));
  assert.ok(result.candidates.some(c=>sameFrets(c.frets,[null,null,2,0,1,0])));
  const incomplete=generate({symbol:'Cmaj7',exactPitches:[52,59],bassMode:'any'});assert.ok(incomplete.total);
  assert.ok(incomplete.candidates.every(c=>sameFrets(mids(c),[52,59])));
  const doubled=generate({symbol:'Em',exactPitches:[55,64,64],bassMode:'any',limit:1000});assert.ok(doubled.total);
  for(const candidate of doubled.candidates){assert.deepEqual(mids(candidate),[55,64,64]);assert.equal(new Set(candidate.notes.map(n=>n.string)).size,3);}
  // The two nearest exact C4 positions are frets 1 and 5. This is outside
  // four adjacent fret positions; preserving the unison cannot be faked.
  assert.equal(generate({symbol:'C',exactPitches:[60,60,64],bassMode:'any'}).total,0);
  const unknown=generate({symbol:'mijn klank',exactPitches:[60,64,67]});assert.ok(unknown.total);assert.ok(unknown.coverage.assumptions.some(text=>/akkoordtekst/.test(text)));
});
const sameFrets=(a,b)=>a.length===b.length&&a.every((value,index)=>value===b[index]);

test('manual and generated frets obey exactly the same constraints',()=>{
  const options={symbol:'Fm7',bassMode:'any',neckPosition:8,limit:40},result=generate(options);assert.ok(result.total);
  for(const candidate of result.candidates){const checked=manual(candidate.frets,options);assert.ok(checked.candidate,checked.error);assert.deepEqual(checked.candidate,candidate);}
  assert.match(manual([null,3,2,0,1,1],{symbol:'C'}).error,/F4/);
  assert.match(manual([null,3,2,null,1,0],{symbol:'C'}).error,/vereiste/);
  assert.match(manual([0,6,10,8,0,0],{symbol:'E',exactPitches:[40,51,60,63,59,64]}).error,/vier aangrenzende/);
});

test('capo is applied once; physical bounds and relative TAB frets are explicit',()=>{
  const rel=[null,3,2,0,1,0],base=manual(rel,{symbol:'C'}),capo=manual(rel,{symbol:'D',capo:2});assert.ok(base.candidate&&capo.candidate,capo.error);
  assert.deepEqual(mids(capo.candidate),mids(base.candidate).map(m=>m+2));
  assert.deepEqual(capo.candidate.frets,rel);assert.equal(capo.candidate.position,3);
  assert.ok(capo.candidate.notes.every(n=>n.physicalFret===n.fret+2));
  const bounded=generate({symbol:'D',capo:2,maxFret:5,limit:1000});assert.ok(bounded.total);assert.ok(bounded.candidates.every(c=>c.notes.every(n=>n.physicalFret<=5&&n.fret<=3)));
  const impossible=manual([null,4,2,0,1,0],{symbol:'D',capo:2,maxFret:5});assert.match(impossible.error,/bereik/);
  const partial=manual([null,0,0,0,0,0],{symbol:'D',capo:[0,0,2,2,2,2],exactPitches:[45,52,57,61,66],bassMode:'any'});assert.ok(partial.candidate,partial.error);
});

test('neck is a ranking preference and unusual tunings stay forward-consistent',()=>{
  const near=generate({symbol:'F',neckPosition:8,limit:1});assert.ok(near.total);assert.ok(near.candidates[0].position>=7&&near.candidates[0].position<=9);
  const tuning=[38,45,50,55,59,64],result=generate({symbol:'D',tuning,limit:30});assert.ok(result.total);
  for(const candidate of result.candidates)for(const note of candidate.notes)assert.equal(note.midi,tuning[6-note.string]+note.fret);
  const odd=generate({symbol:'C',tuning:[64,45,50,55,59,40],limit:50});assert.ok(odd.total);assert.ok(odd.candidates.every(c=>mod12(c.bass)===0));
});

test('open/barre filters represent actual string behaviour and real shared frets',()=>{
  const open=generate({symbol:'C',family:'open',limit:30});assert.ok(open.total);assert.ok(open.candidates.every(c=>c.notes.some(n=>n.fret===0)));
  const barre=generate({symbol:'F',family:'barre',limit:30});assert.ok(barre.total);
  assert.ok(barre.candidates.every(c=>c.notes.every(n=>n.fret>0)&&c.fingers<c.notes.length));
  assert.equal(manual([null,null,3,2,1,null],{symbol:'F',family:'barre'}).candidate,null);
});

test('drop 2 and drop 3 reconstruct their closed source instead of merely checking width',()=>{
  assert.equal(isHarmonyVoicingType([55,60,64,71],'drop2'),true); // G3 lowered from C4 E4 G4 B4
  assert.equal(isHarmonyVoicingType([52,60,67,71],'drop3'),true); // E3 lowered from same source
  assert.equal(isHarmonyVoicingType([55,60,64,71],'drop3'),false);
  assert.equal(isHarmonyVoicingType([48,52,67,71],'drop2'),false);
  assert.equal(isHarmonyVoicingType([48,52,67,71],'drop3'),false);
  assert.equal(isHarmonyVoicingType([55,60,64,71,72],'drop2'),false);
  assert.equal(isHarmonyVoicingType([55,60,64,64],'drop2'),false);
  assert.equal(isHarmonyVoicingType([60,64,67,71],'close'),true);
  assert.equal(isHarmonyVoicingType([48,64,67,71],'spread'),true);
  for(const type of ['drop2','drop3']){const result=generate({symbol:'Cmaj7',voicingType:type,bassMode:'any',limit:50});assert.ok(result.total,type+': '+result.reason);assert.ok(result.candidates.every(c=>isHarmonyVoicingType(mids(c),type)));}
});

test('fixed melody is preserved as a real tone; a separate topVoice constrains the uppermost voice',()=>{
  const melody=generate({symbol:'C',melody:64,limit:50});assert.ok(melody.total);assert.ok(melody.candidates.every(c=>mids(c).includes(64)));
  const top=generate({symbol:'C',topVoice:64,limit:50});assert.ok(top.total);assert.ok(top.candidates.every(c=>mids(c).at(-1)===64));
  const passing=generate({symbol:'C',melody:65,limit:50});assert.ok(passing.total);assert.ok(passing.candidates.every(c=>mids(c).includes(65)));assert.ok(passing.coverage.assumptions.some(text=>/buiten de akkoordbouw/.test(text)));
  assert.equal(generate({symbol:'C',exactPitches:[60,64,67],melody:65}).total,0);
});

test('movement, changed tones and explanations derive from actual positions without mutating inputs',()=>{
  const previous=manual([null,3,2,0,1,0],{symbol:'C'}).candidate.notes;
  const options={symbol:'Am',bassMode:'any',previous,following:[{midi:53,string:4,fret:3}],tuning:[40,45,50,55,59,64],limit:30},copy=structuredClone(options);
  const result=generate(options);assert.ok(result.total);assert.deepEqual(options,copy);
  assert.ok(result.candidates.some(c=>c.changedTones.length));assert.ok(result.candidates.every(c=>Number.isFinite(c.movement)&&c.movement>=0));
  const plain=manual([null,0,2,2,1,0],{symbol:'Am',previous}).candidate;
  assert.equal(plain.movementDetails.previous.sharedPositions,3);assert.match(plain.explanation,/3 snaarposities/);
  assert.ok(plain.changedTones.some(c=>c.midi===48&&c.change==='removed'));
  assert.ok(plain.changedTones.some(c=>c.midi===45&&c.change==='added'));
});

test('unknown/ambiguous input and unsupported profiles stay explicit, with no fallback chord',()=>{
  for(const symbol of ['wat?','C7alt','N.C.']){const result=generate({symbol});assert.equal(result.total,0);assert.ok(result.reason);assert.equal(result.coverage.complete,false);}
  assert.match(generate({symbol:'C',tuning:[35,40,45,50,55,59,64]}).reason,/zes/);
  assert.match(generate({symbol:'C',maxFret:25}).reason,/24/);
  assert.match(generate({symbol:'C',capo:3,maxFret:2}).reason,/capofret/);
  assert.equal(generate({symbol:'C',limit:0}).candidates.length,0);assert.ok(generate({symbol:'C',limit:0}).total);
});

test('ordinary searches complete below one second without truncating the declared candidate count',()=>{
  const start=performance.now();const result=generate({symbol:'C13',bassMode:'any',limit:12});const elapsed=performance.now()-start;
  assert.ok(result.total>0);assert.equal(result.coverage.complete,true);assert.ok(result.total>=result.candidates.length);
  assert.ok(elapsed<1000,`Search took ${elapsed.toFixed(1)}ms`);
});

test('required-tone pruning covers an independently enumerated small finite guitar profile',()=>{
  const tuning=[40,45,50,55,59,64],maxFret=5,options={symbol:'C7',tuning,maxFret,bassMode:'any',limit:1000};
  const allowed=new Set(parseHarmonyChord(options.symbol).pitchClasses),choices=tuning.map(open=>[null,...Array.from({length:maxFret+1},(_,fret)=>fret).filter(fret=>allowed.has(mod12(open+fret)))]);
  const expected=new Set(),frets=Array(6).fill(null);
  function visit(index){
    if(index===6){const checked=manual(frets,options);if(checked.candidate)expected.add(checked.candidate.id);return;}
    for(const fret of choices[index]){frets[index]=fret;visit(index+1);}
  }
  visit(0);
  const result=generate(options);
  assert.ok(expected.size>0);assert.equal(result.total,expected.size);
  assert.deepEqual(new Set(result.candidates.map(c=>c.id)),expected);
});

test('fixed source notes reserve their strings, supply real chord tones and stay above the accompaniment',()=>{
  const fixedNotes=[{midi:64,string:1,fret:0,beat:3,duration:2,editId:'held-source',metadata:{source:'pdf'}}];
  const original=structuredClone(fixedNotes),options={symbol:'C',fixedNotes,limit:1000},result=generate(options);
  assert.ok(result.total>0,result.reason);assert.deepEqual(fixedNotes,original);
  assert.equal(result.coverage.fixedNoteCount,1);assert.equal(result.coverage.registerCeilingExclusive,64);
  assert.ok(result.coverage.providedByFixedPitchClasses.includes(4));
  for(const candidate of result.candidates){
    assert.equal(candidate.frets[5],null);assert.ok(candidate.notes.every(n=>n.string!==1&&n.midi<64));
    assert.equal(candidate.retainedNotes[0].editId,'held-source');assert.equal(candidate.retainedNotes[0].beat,3);assert.equal(candidate.retainedNotes[0].duration,2);
    assert.equal(candidate.combinedNotes.length,candidate.notes.length+1);assert.ok(candidate.combinedNotes.some(n=>n.midi===64&&n.string===1));
    assert.ok(candidate.combinedSpan<=4);assert.ok(candidate.fingers<=4);
    const combined=new Set(candidate.combinedNotes.map(n=>mod12(n.midi)));assert.deepEqual(combined,new Set([0,4,7]));
    assert.ok(manual(candidate.frets,options).candidate);
  }
  assert.ok(result.candidates.some(c=>!pcs(c).has(4)),'A fixed third can supply the triad without mandatory duplication');
  result.candidates[0].retainedNotes[0].metadata.source='changed';assert.equal(fixedNotes[0].metadata.source,'pdf');
  assert.match(manual([null,3,2,0,1,0],options).error,/bezet/);
  const givenMelody=generate({...options,melody:64,topVoice:64});assert.ok(givenMelody.total,givenMelody.reason);
});

test('manual combined checks enforce true register, complete hand spread and total finger usage',()=>{
  const lowFixed=[{midi:52,str:4,fret:2}],lowOptions={symbol:'C',fixedNotes:lowFixed,bassMode:'any',limit:1000};
  const low=generate(lowOptions);assert.ok(low.total,low.reason);
  assert.ok(low.candidates.every(c=>c.notes.every(n=>n.midi<52&&n.string!==4)));
  assert.ok(manual([3,3,null,null,null,null],lowOptions).candidate);
  assert.match(manual([null,null,null,0,null,null],{symbol:'C',fixedNotes:lowFixed,exactPitches:[55]}).error,/onder de laagste/);
  const spread=manual([1,3,3,2,null,null],{symbol:'F',fixedNotes:[{midi:76,string:1,fret:12}]});
  assert.equal(spread.candidate,null);assert.match(spread.error,/fretverschillen/);
  const fingers=manual([9,10,11,12,null,null],{symbol:'bron',exactPitches:[49,55,61,67],fixedNotes:[{midi:77,string:1,fret:13}]});
  assert.equal(fingers.candidate,null);assert.match(fingers.error,/meer dan vier vingers/);
  assert.equal(generate({symbol:'C',fixedNotes:[{midi:48,string:5,fret:3}]}).total,0,'Required E and G cannot both fit below held C3 on the only lower string');
});

test('fixed source positions remain consistent with capo and invalid source constraints are explicit',()=>{
  const options={symbol:'D',capo:2,fixedNotes:[{midi:66,string:1,fret:0}],limit:30},result=generate(options);assert.ok(result.total,result.reason);
  for(const c of result.candidates)for(const n of c.combinedNotes)assert.equal(n.midi,[40,45,50,55,59,64][6-n.string]+2+n.fret);
  assert.match(generate({symbol:'C',fixedNotes:[{midi:52,string:6,fret:0}]}).reason,/stemming en capo/);
  assert.match(generate({symbol:'C',fixedNotes:[{midi:64,string:1,fret:0},{midi:64,string:1,fret:0}]}).reason,/dezelfde snaar/);
  assert.match(generate({symbol:'C',fixedNotes:[{midi:64,string:1,fret:0,unplayable:true}]}).reason,/geldige/);
  assert.equal(generate({symbol:'C',exactPitches:[40,48,52,55,60,64],fixedNotes:[{midi:64,string:1,fret:0}]}).total,0);
});

test('fixed-string pruning still covers the declared finite combined search space',()=>{
  const options={symbol:'C7',maxFret:5,bassMode:'any',fixedNotes:[{midi:64,string:1,fret:0}],limit:1000};
  const tuning=[40,45,50,55,59,64],allowed=new Set(parseHarmonyChord(options.symbol).pitchClasses);
  const choices=tuning.map((open,index)=>index===5?[null]:[null,...Array.from({length:6},(_,fret)=>fret).filter(f=>open+f<64&&allowed.has(mod12(open+f)))]);
  const expected=new Set(),frets=Array(6).fill(null);
  function visit(index){if(index===6){const c=manual(frets,options).candidate;if(c)expected.add(c.id);return;}for(const f of choices[index]){frets[index]=f;visit(index+1);}}
  visit(0);const result=generate(options);assert.ok(expected.size);assert.equal(result.total,expected.size);assert.deepEqual(new Set(result.candidates.map(c=>c.id)),expected);
});

test('an accompaniment window reserves sequential source strings without making future notes simultaneous',()=>{
  const fixedNotes=[{midi:64,string:2,fret:5,beat:0,duration:1,id:'e'},{midi:65,string:2,fret:6,beat:1,duration:1,id:'f'}];
  const options={symbol:'C',startBeat:0,endBeat:2,fixedNotes,limit:1000},result=generate(options);
  assert.ok(result.total>0,result.reason);assert.equal(result.coverage.maxSimultaneousFixedNotes,1);assert.deepEqual(result.coverage.reservedStrings,[2]);
  assert.equal(result.coverage.registerCeilingExclusive,64);assert.deepEqual(result.coverage.window,{startBeat:0,endBeat:2});
  assert.ok(!result.coverage.providedByFixedPitchClasses.includes(4),'E is not held over the whole window');
  for(const candidate of result.candidates){
    assert.equal(candidate.frets[4],null);assert.ok(candidate.notes.every(n=>n.midi<64&&n.string!==2));
    assert.ok(pcs(candidate).has(4),'The accompaniment must provide E during the later F');
    assert.deepEqual(candidate.retainedNotes.map(n=>[n.id,n.beat,n.duration]),[['e',0,1],['f',1,1]]);
    assert.ok(candidate.combinedNotes.filter(n=>!n.id).every(n=>n.beat===0&&n.duration===2));
    assert.ok(manual(candidate.frets,options).candidate);
  }
  assert.equal(generate({symbol:'C',fixedNotes}).total,0,'Snapshot mode still rejects same-string simultaneity');
});

test('shared chord tones require coverage of the entire half-open window, including rests and clipped boundaries',()=>{
  const repeated=[{midi:64,string:1,fret:0,beat:-1,duration:2},{midi:64,string:1,fret:0,beat:1,duration:2}];
  const full=generate({symbol:'C',fixedNotes:repeated,startBeat:0,endBeat:2});assert.ok(full.total,full.reason);
  assert.ok(full.coverage.providedByFixedPitchClasses.includes(4));
  const gap=generate({symbol:'C',fixedNotes:[{midi:64,string:1,fret:0,beat:0,duration:.5},{midi:64,string:1,fret:0,beat:1,duration:1}],startBeat:0,endBeat:2});
  assert.ok(gap.total,gap.reason);assert.ok(!gap.coverage.providedByFixedPitchClasses.includes(4));assert.ok(gap.candidates.every(c=>pcs(c).has(4)));
  const after=generate({symbol:'C',fixedNotes:[{midi:64,string:1,fret:0,beat:2,duration:1}],startBeat:0,endBeat:2});
  assert.equal(after.coverage.fixedNoteCount,0);assert.deepEqual(after.coverage.reservedStrings,[]);
  const overlap=generate({symbol:'C',fixedNotes:[{midi:64,string:2,fret:5,beat:0,duration:1.1},{midi:65,string:2,fret:6,beat:1,duration:1}],startBeat:0,endBeat:2});
  assert.equal(overlap.total,0);assert.match(overlap.reason,/tegelijk dezelfde snaar/);
  assert.match(generate({symbol:'C',fixedNotes:[{midi:64,string:1,fret:0}],startBeat:0,endBeat:2}).reason,/inzetten en duren/);
  assert.match(generate({symbol:'C',fixedNotes:[],startBeat:0}).reason,/begin en een later einde/);
});

test('combined fingers and physical spread are checked per simultaneous time slice, not summed over the future',()=>{
  const fixedNotes=[
    {midi:55,string:5,fret:10,beat:0,duration:1},
    {midi:58,string:4,fret:8,beat:1,duration:1},
    {midi:61,string:3,fret:6,beat:2,duration:1},
    {midi:63,string:2,fret:4,beat:3,duration:1},
    {midi:72,string:1,fret:8,beat:4,duration:1},
  ];
  const options={symbol:'Em',exactPitches:[40],fixedNotes,startBeat:0,endBeat:5};
  const result=generate(options);assert.ok(result.total,result.reason);assert.equal(result.coverage.fixedNoteCount,5);assert.equal(result.coverage.maxSimultaneousFixedNotes,1);
  const candidate=manual([0,null,null,null,null,null],options);assert.ok(candidate.candidate,candidate.error);assert.equal(candidate.candidate.fingers,1);
  assert.equal(candidate.candidate.combinedSpan,0,'An open bass uses no fretting finger and does not stretch the held melody');
  assert.ok(!generate({symbol:'Em',exactPitches:[40],fixedNotes}).total,'The simultaneous snapshot has five independent finger positions');
});

test('temporal fixed-note pruning equals a separate finite enumeration',()=>{
  const options={symbol:'C7',maxFret:7,bassMode:'any',fixedNotes:[{midi:64,string:2,fret:5,beat:0,duration:1},{midi:65,string:2,fret:6,beat:1,duration:1}],startBeat:0,endBeat:2,limit:1000};
  const tuning=[40,45,50,55,59,64],allowed=new Set(parseHarmonyChord(options.symbol).pitchClasses),choices=tuning.map((open,index)=>index===4?[null]:[null,...Array.from({length:8},(_,fret)=>fret).filter(f=>open+f<64&&allowed.has(mod12(open+f)))]);
  const expected=new Set(),frets=Array(6).fill(null);
  function visit(index){if(index===6){const c=manual(frets,options).candidate;if(c)expected.add(c.id);return;}for(const f of choices[index]){frets[index]=f;visit(index+1);}}
  visit(0);const result=generate(options);assert.ok(expected.size);assert.equal(result.total,expected.size);assert.deepEqual(new Set(result.candidates.map(c=>c.id)),expected);
});

test('style ranking preserves full solver costs and does not displace preferred neck positions',()=>{
  const source=generate({symbol:'C',family:'shell',neckPosition:8,limit:48}),copy=structuredClone(source);assert.ok(source.total);
  assert.ok(source.candidates.every(c=>Number.isFinite(c.score)));
  for(const genre of ['any','jazz','acoustic']){
    const result=rankHarmonyVoicings(source,{genre});assert.equal(result.total,source.total);assert.ok(result.candidates.length<=12);assert.equal(result.coverage.complete,source.coverage.complete);
    assert.ok(result.candidates[0].notes.every(n=>n.physicalFret>=6&&n.physicalFret<=10),genre+' must retain the centred neck region');
    assert.equal(result.coverage.ranking.consideredCandidates,source.candidates.length);assert.equal(result.coverage.ranking.maximumAdjustment,.18);
    for(const candidate of result.candidates)assert.ok(Math.abs(candidate.score-candidate.rankingScore)<=.1800001);
  }
  assert.deepEqual(source,copy);
  assert.deepEqual(rankHarmonyVoicings(source).candidates.map(c=>c.id),source.candidates.slice(0,12).map(c=>c.id));
});

test('a free-neck open D7 starts with the low shape, while high open shapes remain available',()=>{
  const options={symbol:'D7',family:'open',bassMode:'root',limit:1000};
  const low=generate(options),high=generate({...options,neckPosition:14});
  assert.ok(low.total);assert.equal(low.coverage.complete,true);
  assert.deepEqual(low.candidates[0].frets,[null,null,0,2,1,2]);
  assert.deepEqual(high.candidates[0].frets,[14,15,0,14,15,14]);
  assert.equal(low.total,high.total,'The default changes ranking, never valid membership');
  assert.deepEqual(new Set(low.candidates.map(c=>c.id)),new Set(high.candidates.map(c=>c.id)));
  for(const genre of ['any','acoustic','jazz','rock','blues','classical']){
    assert.deepEqual(rankHarmonyVoicings(low,{genre}).candidates[0].frets,[null,null,0,2,1,2],genre);
  }
  const withCapo=generate({...options,symbol:'E7',capo:2});
  assert.deepEqual(withCapo.candidates[0].frets,[null,null,0,2,1,2],'An effective open shape is measured from the capo');
});

test('the low-open default does not override an explicit shell position at fret eight',()=>{
  for(const symbol of ['C','C7','Cmaj7']){
    const source=generate({symbol,family:'shell',neckPosition:8,limit:48});assert.ok(source.total,symbol);
    for(const genre of ['any','jazz','acoustic']){
      const best=rankHarmonyVoicings(source,{genre}).candidates[0];
      assert.ok(best.notes.every(n=>n.physicalFret>=6&&n.physicalFret<=10),symbol+' / '+genre);
    }
  }
});

test('genre can resolve a close practical tie but cannot overcome a real solver-cost gap',()=>{
  const source={total:3,reason:'',coverage:{complete:true},candidates:[
    {id:'near',score:1,notes:[{midi:60},{midi:64},{midi:67}],frets:[null,null,10,9,8,null]},
    {id:'near-open',score:1.01,notes:[{midi:60},{midi:64},{midi:67}],frets:[0,0,0,0,null,null]},
    {id:'distant-open',score:4,notes:[{midi:60},{midi:64},{midi:67}],frets:[0,0,0,0,0,0]},
  ]};
  const result=rankHarmonyVoicings(source,{genre:'acoustic'});assert.equal(result.candidates[0].id,'near-open');assert.equal(result.candidates.at(-1).id,'distant-open');
  assert.equal(result.total,3);assert.equal(result.coverage.ranking.completeCandidateRanking,true);
  const subset=rankHarmonyVoicings({...source,total:200});assert.equal(subset.coverage.ranking.completeCandidateRanking,false);assert.equal(subset.total,200);
  const legacy=rankHarmonyVoicings({candidates:source.candidates.map(({score,...c})=>c),total:3},{genre:'jazz'});assert.deepEqual(legacy.candidates.map(c=>c.id),source.candidates.map(c=>c.id));
});

test('the shared physical neck neighbourhood is symmetric and bounded by the instrument and capo',()=>{
  assert.deepEqual(harmonyNeckRegion(8),{center:8,from:6,to:10});
  assert.deepEqual(harmonyNeckRegion(8,{capo:7,maxFret:24}),{center:8,from:7,to:10});
  assert.deepEqual(harmonyNeckRegion(8,{maxFret:9}),{center:8,from:6,to:9});
  assert.deepEqual(harmonyNeckRegion(24),{center:24,from:22,to:24});
  assert.deepEqual(harmonyNeckRegion(8,{capo:[2,2,0,0,0,0]}),{center:8,from:6,to:10});
  assert.equal(harmonyNeckRegion('auto'),null);
  for(const [neck,options]of [[25,{}],[1,{capo:2}],['unknown',{}],[8,{maxFret:7}],[8,{capo:25}]])assert.throws(()=>harmonyNeckRegion(neck,options));
});

test('Am around fret eight includes its A on string four fret seven and true inversions preserve the same three pitch classes',()=>{
  for(const family of ['auto','shell']){
    const rooted=rankHarmonyVoicings(generate({symbol:'Am',family,neckPosition:8,bassMode:'root',limit:48}));
    assert.ok(rooted.candidates[0].notes.some(n=>n.string===4&&n.fret===7&&n.midi===57));
    assert.equal(rooted.candidates[0].bass,57);assert.equal(rooted.candidates[0].neckDistance,0);
    const inversions=rankHarmonyVoicings(generate({symbol:'Am',family,neckPosition:8,bassMode:'any',limit:48}));
    const examples=inversions.candidates.slice(0,6);
    assert.ok(examples.some(c=>c.bass===57&&c.notes.some(n=>n.string===4&&n.fret===7&&n.midi===c.bass)));
    assert.deepEqual(new Set(examples.map(c=>mod12(c.bass))),new Set([9,0,4]));
    for(const candidate of [...rooted.candidates,...examples])assert.deepEqual(pcs(candidate),new Set([9,0,4]));
  }
  const cBass=[8,null,7,9,null,null];
  assert.equal(manual(cBass,{symbol:'Am',bassMode:'root',neckPosition:8}).candidate,null);
  for(const symbol of ['Am','Am/C']){
    const changed=manual(cBass,{symbol,bassMode:symbol==='Am'?'any':'root',neckPosition:8});
    assert.ok(changed.candidate,changed.error);assert.equal(changed.candidate.bass,48);assert.deepEqual(pcs(changed.candidate),new Set([9,0,4]));
  }
  for(const symbol of ['Am/C','Am/E']){
    const definition=parseHarmonyChord(symbol),result=rankHarmonyVoicings(generate({symbol,neckPosition:8,bassMode:'root',limit:48}));assert.ok(result.total);
    for(const candidate of result.candidates){assert.equal(mod12(candidate.ensembleBass),definition.bass);assert.deepEqual(pcs(candidate),new Set([9,0,4]));}
  }
});

test('a centred neck request remains first even between low C and Dm or F chords and under every style ranking',()=>{
  const previous=manual([null,3,2,0,1,0],{symbol:'C'}).candidate.notes;
  for(const [symbol,frets]of [['Dm',[null,null,0,2,3,1]],['F',[1,3,3,2,1,1]]]){
    const following=manual(frets,{symbol}).candidate.notes;
    for(const family of ['auto','shell'])for(const bassMode of ['root','any']){
      const generated=generate({symbol:'Am',family,bassMode,neckPosition:8,previous,following,limit:48});
      assert.ok(generated.total);
      for(const genre of ['any','jazz','acoustic','rock','blues','classical']){
        const best=rankHarmonyVoicings(generated,{genre}).candidates[0];
        assert.equal(best.neckDistance,0,[symbol,family,bassMode,genre].join('/'));
        assert.ok(best.notes.every(n=>n.physicalFret>=6&&n.physicalFret<=10));assert.deepEqual(pcs(best),new Set([9,0,4]));
      }
    }
  }
});

test('visible C examples cover available bass-bearing strings without changing the full enumerated chord set',()=>{
  const options={symbol:'C',neckPosition:8,bassMode:'root',limit:1000},centred=generate(options),free=generate({...options,neckPosition:'auto'}),visible=rankHarmonyVoicings(centred).candidates.slice(0,6);
  assert.equal(centred.total,free.total);assert.equal(centred.total,240);
  assert.deepEqual(new Set(centred.candidates.map(c=>c.id)),new Set(free.candidates.map(c=>c.id)));
  assert.deepEqual(new Set(visible.map(c=>c.notes.find(n=>n.midi===c.bass).string)),new Set([6,4]));
  const best=centred.candidates[0];assert.ok(visible.every(c=>c.neckDistance===best.neckDistance&&c.score<=best.score+2));
  assert.equal(centred.coverage.exampleDiversity.maximumCostGap,2);assert.equal(centred.coverage.complete,true);
  const shell=generate({...options,family:'shell'});assert.ok(shell.candidates.some(c=>sameFrets(c.frets,[8,null,null,9,8,null])),'the previously demonstrated C shell remains available');
});

test('neck preference and bass diversity use physical frets and actual lowest pitches with capo and reentrant tuning',()=>{
  for(const options of [{tuning:[40,45,50,55,59,64],capo:2},{tuning:[38,45,50,55,59,64],capo:0},{tuning:[64,45,50,55,59,40],capo:0}]){
    const result=rankHarmonyVoicings(generate({symbol:'Am',family:'auto',bassMode:'any',neckPosition:8,limit:48,...options}));assert.ok(result.total);
    assert.equal(result.candidates[0].neckDistance,0);
    for(const candidate of result.candidates){
      assert.equal(candidate.bass,Math.min(...candidate.notes.map(n=>n.midi)));assert.deepEqual(pcs(candidate),new Set([9,0,4]));
      for(const note of candidate.notes){assert.equal(note.midi,options.tuning[6-note.string]+options.capo+note.fret);assert.equal(note.physicalFret,options.capo+note.fret);}
    }
  }
  const capo=rankHarmonyVoicings(generate({symbol:'Am',family:'shell',bassMode:'root',neckPosition:8,capo:2,limit:48}));
  assert.ok(capo.candidates[0].notes.some(n=>n.string===4&&n.fret===5&&n.physicalFret===7&&n.midi===57));
  const reentrant=rankHarmonyVoicings(generate({symbol:'C',family:'auto',bassMode:'root',neckPosition:8,tuning:[64,45,50,55,59,40],limit:48}));
  assert.ok(reentrant.candidates.slice(0,6).some(c=>c.notes.some(n=>n.midi===c.bass&&n.string===1)),'a reentrant low string one is recognized as a real bass-bearing string');
});
