import test from 'node:test';
import assert from 'node:assert/strict';
import { arrangeScore, changeChordRoot, createArrangementOptions, editablePitchRange, parseChord, pitchClass, planLines, planPages,
  previewWalkdown, setLayoutOverride, transposeChord, updateNotePitchOverrides, voiceChord, walkdownsInMeasures } from '../src/arrangement.mjs';
import { performedScoreTiming, planPractice } from '../src/practice.mjs';
import { scoreToXml } from '../src/export.mjs';
import { parseMusicXml } from '../src/sources.mjs';
import {parseHarmonyChord} from '../src/harmony-theory.mjs';

const open = [40,45,50,55,59,64];
const measure = (index,length=4) => ({start:index*4,length,numerator:4,denominator:4,label:String(index+1)});
const source = () => ({title:'Eigen bluesoefening', key:'Bb', tempo:96,
  tempoMap:[{beat:0,bpm:96},{beat:4,bpm:120}],measures:[measure(0),measure(1)],parts:[{
    id:'lead',name:'Gitaar 2',instrument:'guitar',tuning:open,
    notes:[{beat:0,duration:4,midi:70,string:1,fret:6,technique:{kind:'slide',targetMidi:67}},
      {beat:4,duration:4,midi:67,string:1,fret:3}],
    chords:[{beat:0,symbol:'Bb7'},{beat:4,symbol:'G7'}]
  }]});

test('coda directions can be added, removed and restored without changing the sounding notes',async()=>{
  const input=source();
  input.measures[0].text='To Coda';
  input.measures[0].toCoda=true;
  input.measures[1].coda=true;
  const before=structuredClone(input);
  const base=arrangeScore(input,'lead');
  const removed=arrangeScore(input,'lead',{measureOverrides:[
    {measure:0,toCoda:false},{measure:1,coda:false},
  ]});
  assert.equal(removed.score.measures[0].toCoda,undefined);
  assert.equal(removed.score.measures[0].text,undefined);
  assert.equal(removed.score.measures[1].coda,undefined);
  assert.deepEqual(removed.part.notes,base.part.notes);
  assert.deepEqual(input,before);
  const restored=arrangeScore(input,'lead');
  assert.equal(restored.score.measures[0].toCoda,true);
  assert.equal(restored.score.measures[1].coda,true);
  assert.throws(()=>arrangeScore(input,'lead',{measureOverrides:[{measure:0,coda:'yes'}]}),/coda/);
});

test('transposition changes notes, a slide target, harmony and synchronized tempi while original data is kept',()=>{
  const input=source();
  input.measures[1].key='F';
  const before=structuredClone(input);
  const original=arrangeScore(input,'lead');
  assert.deepEqual(original.part.notes,input.parts[0].notes);
  const result=arrangeScore(input,'lead',{targetKey:'C',tempo:72});
  assert.deepEqual(result.part.notes.map(note=>[note.beat,note.duration,note.midi]),[[0,4,72],[4,4,69]]);
  assert.equal(result.part.notes[0].technique.targetMidi,69);
  assert.deepEqual(result.part.chords.map(chord=>chord.symbol),['C7','A7']);
  assert.equal(result.score.measures[1].key,'G');
  assert.deepEqual(result.score.tempoMap,[{beat:0,bpm:72},{beat:4,bpm:90}]);
  assert.ok(result.part.notes.every(note=>open.at(-note.string)+note.fret===note.midi));
  assert.deepEqual(input,before);
});

test('the chosen part supplies its own mode and transposed measure keys throughout the arrangement',()=>{
  const input=source();
  input.mode='minor';
  input.measures[1]={...input.measures[1],key:'D',mode:'minor'};
  const lead=input.parts[0];
  lead.key='C';
  lead.measures=[measure(0),{...measure(1),key:'G',mode:'major'}];
  const before=structuredClone(input);
  const result=arrangeScore(input,'lead',{targetKey:'D'});
  assert.equal(result.score.key,'D');
  assert.equal(result.score.mode,'major');
  assert.equal(result.part.mode,'major');
  assert.deepEqual(result.part.measures,result.score.measures);
  assert.deepEqual([result.score.measures[1].key,result.score.measures[1].mode],['A','major']);
  assert.equal(arrangeScore({...input,mode:'major',parts:[{...lead,mode:'minor'}]},'lead').score.mode,'minor');
  assert.deepEqual(input,before);
});

test('in the original arrangement exact high frets take precedence, while recomputed ties keep one string',()=>{
  const input=source();
  input.parts[0].notes=[{beat:0,duration:2,midi:90,string:1,fret:26,technique:'slide'},
    {beat:2,duration:2,midi:67,tieStart:true},{beat:4,duration:4,midi:67,tieEnd:true}];
  const original=arrangeScore(input,'lead');
  assert.deepEqual(original.part.notes[0],input.parts[0].notes[0]);
  assert.ok(original.warnings.some(warning=>warning.includes('boven de gekozen fretgrens')));
  assert.equal(original.part.notes[1].string,original.part.notes[2].string);
  assert.equal(original.part.notes[1].fret,original.part.notes[2].fret);
  assert.equal(open.at(-original.part.notes[1].string)+original.part.notes[1].fret,67);
});

test('qualified/slash chord transposition and local onset root edits retain their quality',()=>{
  assert.deepEqual(parseChord('B♭maj7(#11)/A♭').intervals,[0,4,7,11,18]);
  assert.equal(parseChord('Dø7').seventh,10);
  assert.deepEqual(parseChord('Cm(maj7)').intervals,[0,3,7,11]);
  assert.deepEqual(parseChord('D7sus4').intervals,[0,5,7,10]);
  assert.equal(transposeChord('Bbmaj7(#11)/Ab',2),'Cmaj7(#11)/A#');
  assert.equal(changeChordRoot('Bb7/F','D'),'D7/A');
  const input=source(),result=arrangeScore(input,'lead',{mode:'accompaniment',chordRootOverrides:[{beat:4,root:'F'}]});
  assert.deepEqual(result.part.chords.map(chord=>chord.symbol),['Bb7','F7']);
  assert.equal(Math.min(...result.part.notes.filter(note=>note.beat===4).map(note=>note.midi))%12,5);
  assert.equal(input.parts[0].chords[1].symbol,'G7');
});

test('direct note edits use stable IDs and preserve timing, TAB continuity, playback and MusicXML',async()=>{
  const input=source();
  input.parts[0].notes.unshift({beat:0,duration:4,midi:53,string:4,fret:3});
  const before=structuredClone(input);
  const initial=arrangeScore(input,'lead');
  assert.deepEqual(initial.part.notes.map(note=>note.editId),['source:0','source:1','source:2']);
  const settings={noteOverrides:[{id:'source:1',shift:1}]};
  const edited=arrangeScore(input,'lead',settings);
  assert.deepEqual(edited.part.notes.map(note=>[note.editId,note.beat,note.duration,note.midi,note.string,note.fret]),[
    ['source:0',0,4,53,4,3],['source:1',0,4,71,1,7],['source:2',4,4,67,1,3]
  ]);
  assert.deepEqual(planPractice(edited.score).notes.map(note=>note.midi),[53,71,67]);
  const imported=await parseMusicXml(new TextDecoder().decode(scoreToXml(edited.score)));
  assert.deepEqual(imported.parts[0].notes.map(note=>[note.midi,note.string,note.fret]),[[53,4,3],[71,1,7],[67,1,3]]);
  const transposed=arrangeScore(input,'lead',{...settings,targetKey:'C'});
  assert.equal(transposed.part.notes.find(note=>note.editId==='source:1').midi,73);
  assert.deepEqual(arrangeScore(input,'lead',{...settings,noteOverrides:[]}).part.notes,initial.part.notes);
  assert.deepEqual(input,before);
});

test('editing a selected tie continuation changes the entire sounding note without adding an attack',async()=>{
  const input=source();
  input.parts[0].notes=[
    {beat:3,duration:1,midi:64,string:1,fret:0,tieStart:true,voice:'1'},
    {beat:4,duration:1,midi:64,string:1,fret:0,tieEnd:true,voice:'1'},
    {beat:4,duration:1,midi:64,string:2,fret:5,voice:'2'}
  ];
  const initial=arrangeScore(input,'lead');
  const continuation=initial.part.notes.find(note=>note.editId==='source:1');
  assert.deepEqual(continuation.pitchEditIds,['source:0','source:1']);
  const noteOverrides=updateNotePitchOverrides(continuation,[],65);
  const edited=arrangeScore(input,'lead',{noteOverrides});
  const tied=edited.part.notes.filter(note=>note.pitchEditIds);
  assert.deepEqual(tied.map(note=>[note.editId,note.midi,note.string,note.fret]),[
    ['source:0',65,1,1],['source:1',65,1,1]
  ]);
  const played=planPractice(edited.score).notes;
  assert.equal(played.filter(note=>note.midi===65).length,1);
  assert.equal(played.find(note=>note.midi===65).duration,60/96+60/120);
  assert.equal(played.filter(note=>note.midi===64).length,1);
  const xml=new TextDecoder().decode(scoreToXml(edited.score));
  const imported=await parseMusicXml(xml);
  assert.equal(imported.parts[0].notes.filter(note=>note.midi===65&&(note.tieStart||note.tieEnd)).length,2);
  assert.deepEqual(updateNotePitchOverrides(tied[1],noteOverrides),[]);
  assert.deepEqual(updateNotePitchOverrides(tied[1],noteOverrides,64),[]);
  const legacy=arrangeScore(input,'lead',{noteOverrides:[{id:'source:1',shift:1}]});
  assert.deepEqual(legacy.part.notes.map(note=>note.midi),[64,64,65]);
  assert.ok(legacy.part.notes.every(note=>!note.pitchEditIds));
});

test('a pitch edit may refinger an earlier held note while keeping its sound and other tab positions',()=>{
  const input=source();
  const earlier={beat:0,duration:.5,midi:64,string:1,fret:0};
  input.parts[0].notes=[
    {beat:0,duration:4,midi:45,string:6,fret:5},
    earlier,
    {beat:1,duration:1,midi:47,string:5,fret:2}
  ];
  const noteOverrides=[{id:'source:2',shift:-4}];
  const adjusted=arrangeScore(input,'lead',{noteOverrides});
  assert.deepEqual(adjusted.part.notes.map(note=>[note.beat,note.duration,note.midi,note.string,note.fret]),[
    [0,4,45,5,0],[0,.5,64,1,0],[1,1,43,6,3]
  ]);
  assert.deepEqual(planPractice(adjusted.score).notes.map(note=>note.midi),[45,64,43]);
  assert.deepEqual(arrangeScore(input,'lead').part.notes,input.parts[0].notes);
  input.parts[0].notes[1]={beat:0,duration:.5,midi:47,string:5,fret:2};
  assert.throws(()=>arrangeScore(input,'lead',{noteOverrides}),/niet tegelijk/);
});

test('lowered melody keeps the edited note, impossible pitches and simultaneous positions explain the error',()=>{
  const input=source();
  input.parts[0].notes=[{beat:0,duration:1,midi:65},{beat:0,duration:1,midi:64}];
  const edited=arrangeScore(input,'lead',{mode:'melody',noteOverrides:[{id:'source:0',shift:-2}]});
  assert.deepEqual(edited.part.notes.map(note=>[note.editId,note.midi]),[['source:0',63]]);
  assert.deepEqual(editablePitchRange(input.parts[0],{tuning:'drop-d',capo:2}),{min:40,max:88});
  assert.throws(()=>arrangeScore(input,'lead',{noteOverrides:[{id:'source:0',shift:-26}]}),/buiten de gekozen gitaarstemming/);
  input.parts[0].notes=[{beat:0,duration:1,midi:88,string:1,fret:24},{beat:0,duration:1,midi:83,string:2,fret:24}];
  assert.throws(()=>arrangeScore(input,'lead',{noteOverrides:[{id:'source:1',shift:1}]}),/niet tegelijk/);
});

test('direct full-symbol edits transpose with the score and recalculate the generated grip',()=>{
  const input=source();
  const options={mode:'accompaniment',targetKey:'C',chordSymbolOverrides:[{id:'chord:0',symbol:'Fmaj7/A'}]};
  const changed=arrangeScore(input,'lead',options);
  assert.equal(changed.transposition,2);
  assert.deepEqual(changed.part.chords.map(chord=>[chord.editId,chord.symbol]),[['chord:0','Gmaj7/B'],['chord:1','A7']]);
  const firstGrip=changed.part.notes.filter(note=>note.beat===0);
  assert.equal(firstGrip[0].midi%12,11);
  assert.deepEqual(new Set(firstGrip.map(note=>note.midi%12)),new Set([7,11,2,6]));
  assert.ok(firstGrip.every(note=>note.chord==='Gmaj7/B'&&open.at(-note.string)+note.fret===note.midi));
  const top=firstGrip.at(-1);
  const revised=arrangeScore(input,'lead',{...options,noteOverrides:[{id:top.editId,shift:1}]});
  assert.equal(revised.part.notes.find(note=>note.editId===top.editId).midi,top.midi+1);
  assert.equal(revised.part.notes.length,changed.part.notes.length);
  assert.deepEqual(arrangeScore(input,'lead',{...options,chordSymbolOverrides:[]}).part.chords.map(chord=>chord.symbol),['C7','A7']);
  const spelled={id:'chord:0',symbol:'D♭m7/A♭',transposition:2};
  assert.equal(arrangeScore(input,'lead',{targetKey:'C',chordSymbolOverrides:[spelled]}).part.chords[0].symbol,'D♭m7/A♭');
  assert.equal(arrangeScore(input,'lead',{targetKey:'Eb',chordSymbolOverrides:[spelled]}).part.chords[0].symbol,'Em7/B');
  assert.throws(()=>arrangeScore(input,'lead',{chordSymbolOverrides:[{id:'chord:0',symbol:'ogeldig'}]}),/herkenbaar akkoord/);
});

test('voicing families, tuning and capo yield coherent pitches, with local harmony overrides isolated',()=>{
  const standard=[...open].reverse();
  const grip=voiceChord('G7/B',standard,{inversions:false,family:'auto'});
  assert.equal(grip[0].midi%12,pitchClass('B'));
  assert.deepEqual([...new Set(grip.map(note=>note.midi%12))].sort((a,b)=>a-b),[2,5,7,11]);
  assert.ok(voiceChord('E',standard,{family:'open'}).some(note=>note.fret===0));
  assert.ok(voiceChord('F',standard,{family:'barre'}).every(note=>note.fret>0));
  const body=source();
  const result=arrangeScore(body,'lead',{mode:'accompaniment',tuning:'drop-d',capo:2,
    harmonyOverrides:[{startBeat:4,endBeat:4,family:'shell'}]});
  const notes=result.part.notes;
  assert.deepEqual([...new Set(notes.filter(note=>note.beat===0).map(note=>note.midi%12))].sort((a,b)=>a-b),[2,5,8,10]);
  assert.deepEqual([...new Set(notes.filter(note=>note.beat===4).map(note=>note.midi%12))].sort((a,b)=>a-b),[5,7,11]);
  assert.ok(notes.every(note=>result.part.tuning.at(-note.string)+2+note.fret===note.midi));
});

test('a neck preference around eight includes the fourth-string A at fret seven',()=>{
  const standard=[...open].reverse(),grip=voiceChord('Am',standard,{family:'auto',neckPosition:8});
  assert.ok(grip);assert.deepEqual(grip[0],{str:4,fret:7,midi:57});
  assert.deepEqual([...new Set(grip.map(n=>n.midi%12))].sort((a,b)=>a-b),[0,4,9]);
  assert.ok(grip.every(n=>n.fret>=6&&n.fret<=10));
  const score={title:'Am rond acht',key:'C',tempo:90,measures:[measure(0)],parts:[{id:'g',name:'Gitaar',instrument:'guitar',tuning:open,notes:[{beat:0,duration:4,midi:57}],chords:[]}]};
  const refingered=arrangeScore(score,'g',{mode:'melody',neckPosition:8});
  assert.equal(refingered.part.notes[0].string,4);assert.equal(refingered.part.notes[0].fret,7);assert.equal(refingered.part.notes[0].midi,57);
});

test('open-string accompaniment searches high fret windows and respects the requested neck neighbourhood',()=>{
  const standard=[...open].reverse(),low=voiceChord('E',standard,{family:'open'}),high=voiceChord('E',standard,{family:'open',neckPosition:12});
  assert.ok(low&&high);assert.ok(low.every(n=>n.fret<=4));
  assert.ok(high.some(n=>n.fret===0),'Open is a sounding open string, including in a high shape');
  assert.ok(high.filter(n=>n.fret>0).every(n=>n.fret>=10&&n.fret<=14));
  assert.equal(new Set(high.map(n=>n.str)).size,6,'All six strings remain available in the search');
  for(const n of high)assert.equal(standard[n.str-1]+n.fret,n.midi);
  assert.deepEqual([...new Set(high.map(n=>n.midi%12))].sort((a,b)=>a-b),[4,8,11]);
});

test('shell accompaniment retains complete plain triads and the declared characteristic extension tones',()=>{
  const standard=[...open].reverse();
  for(const symbol of ['Am','C','Cdim','Caug','Csus4','C13','C7#9','Cdim7','Am6','Cadd9','Cmaj7']){
    const definition=parseHarmonyChord(symbol),grip=voiceChord(symbol,standard,{family:'shell',neckPosition:8});
    assert.ok(grip,symbol+' has a playable shell within the finite guitar profile');
    const triad=definition.degrees.length===3&&definition.degrees.every(d=>d.degree<=5),expected=triad?definition.pitchClasses:definition.requiredPitchClasses;
    assert.deepEqual([...new Set(grip.map(n=>n.midi%12))].sort((a,b)=>a-b),[...expected].sort((a,b)=>a-b),symbol);
    assert.ok(grip.length<=expected.length,symbol+' invents no extra voice');
  }
});

test('neck preferences never replace an exact forced bass string or a held shared melody tone',()=>{
  const standard=[...open].reverse();
  for(const str of [4,5]){
    const grip=voiceChord('Am',standard,{family:'auto',neckPosition:8,forceBass:57,forceBassString:str});
    assert.ok(grip);assert.equal(grip[0].midi,57);assert.equal(grip[0].str,str);assert.equal(grip[0].fret,57-standard[str-1]);
  }
  const fixed=[{str:1,fret:8,midi:72}],grip=voiceChord('Am',standard,{family:'shell',neckPosition:8,fixed,lowestPitch:72,sharedPitchClasses:[0]});
  assert.ok(grip);assert.ok(grip.every(n=>n.str!==1&&n.midi<72));
  assert.deepEqual([...new Set([...grip,...fixed].map(n=>n.midi%12))].sort((a,b)=>a-b),[0,4,9]);
  const slash=voiceChord('Am/C',standard,{family:'shell',neckPosition:8,inversions:false});
  assert.ok(slash);assert.equal(slash[0].midi%12,0);assert.deepEqual([...new Set(slash.map(n=>n.midi%12))].sort((a,b)=>a-b),[0,4,9]);
});

test('melody and chord tones share the guitar without simultaneous strings or lost melody',()=>{
  const s=source(),result=arrangeScore(s,'lead',{mode:'combined'});
  const melody=result.part.notes.filter(note=>!note.role);
  assert.deepEqual(melody.map(note=>[note.beat,note.duration,note.midi]),s.parts[0].notes.map(note=>[note.beat,note.duration,note.midi]));
  assert.ok(result.part.notes.some(note=>note.role==='accompaniment'));
  for(const [index,a] of result.part.notes.entries())for(const b of result.part.notes.slice(index+1)){
    if(a.beat<b.beat+b.duration&&b.beat<a.beat+a.duration)assert.notEqual(a.string,b.string);
  }
});

test('genre selection, preview, application and skip operate on exact harmony anchors',()=>{
  const s=source(),baseline=arrangeScore(s,'lead',{mode:'accompaniment',walkdownGenre:'blues'}),walk=baseline.walkdowns[0];
  assert.equal(arrangeScore(s,'lead',{mode:'accompaniment',walkdownGenre:'rock'}).walkdowns.length,0);
  const variant=walk.variants[0].id;
  assert.equal(previewWalkdown(walk,{variant}).parts[0].notes.length,4);
  assert.equal(baseline.part.notes.filter(note=>note.role==='walkdown').length,0);
  const applied=arrangeScore(s,'lead',{mode:'accompaniment',walkdownGenre:'blues',walkdownChoices:[{id:walk.id,variant,action:'apply'}]});
  assert.equal(applied.walkdowns[0].applied,true);
  assert.deepEqual(applied.part.notes.filter(note=>note.role==='walkdown').map(note=>[note.beat,note.midi,note.string,note.fret]),[[2,45,6,5],[3,44,6,4]]);
  const skipped=arrangeScore(s,'lead',{mode:'accompaniment',walkdownGenre:'blues',walkdownChoices:[{id:walk.id,variant,action:'skip'}]});
  assert.deepEqual(skipped.part.notes,baseline.part.notes);
  const blocked=source();blocked.measures[0].repeatEnd=2;
  assert.equal(arrangeScore(blocked,'lead',{walkdownGenre:'blues'}).walkdowns.length,0);
});

test('an unplayable combined walkdown leaves both endpoint grips unchanged',()=>{
  const s=source(),settings={mode:'combined',walkdownGenre:'blues'};
  // The fixed source itself occupies the only reachable bass string. Combined
  // mode now preserves the actual authored positions instead of refingering it.
  s.parts[0].notes=[{beat:0,duration:4,midi:46,string:6,fret:6},{beat:4,duration:4,midi:43,string:6,fret:3}];
  const baseline=arrangeScore(s,'lead',settings),candidate=baseline.walkdowns[0];
  const wanted=arrangeScore(s,'lead',{...settings,walkdownChoices:[{id:candidate.id,variant:candidate.variants[0].id,action:'apply'}]});
  assert.equal(wanted.walkdowns[0].applied,undefined);
  assert.deepEqual(wanted.part.notes,baseline.part.notes);
  assert.ok(wanted.warnings.some(warning=>warning.includes('basovergangen passen niet')));
});

test('note-only material surfaces an observed falling pattern without generating accompaniment',()=>{
  const s=source();
  s.parts[0].chords=[];
  s.parts[0].notes=[{beat:0,duration:1,midi:46},{beat:1,duration:1,midi:45},{beat:2,duration:1,midi:43}];
  const result=arrangeScore(s,'lead');
  assert.equal(result.walkdowns.length,1);
  assert.deepEqual(result.walkdowns[0].observed.map(note=>note.midi),[46,45,43]);
  assert.deepEqual(result.walkdowns[0].variants,[]);
  assert.throws(()=>previewWalkdown(result.walkdowns[0],{texture:'chords'}),/geen akkoordnamen/);
});

test('walkdown search recognizes a descending run inside the selected measures and keeps a skip in the original arrangement',()=>{
  const input=source();
  input.parts[0].notes=[{beat:0,duration:.5,midi:46},{beat:1,duration:.5,midi:45},
    {beat:2,duration:.5,midi:44},{beat:4,duration:.5,midi:43}];
  const original=arrangeScore(input,'lead');
  assert.deepEqual(original.walkdowns.map(row=>row.id),['walk:0:4']);
  assert.deepEqual(walkdownsInMeasures(original,0,1,'chords').map(row=>row.id),['walk:0:4']);
  assert.deepEqual(walkdownsInMeasures(original,0,0,'chords'),[]);
  const [row]=walkdownsInMeasures(original,0,0,'notes');
  assert.equal(row.id,'source:0:2');
  assert.deepEqual(row.observed.map(note=>[note.midi,note.editId]),[[46,'source:0'],[45,'source:1'],[44,'source:2']]);
  assert.deepEqual(walkdownsInMeasures(original,1,1),[]);
  const skipped=arrangeScore(input,'lead',{walkdownChoices:[{id:row.id,action:'skip'},{id:'walk:0:4',action:'skip'}]});
  assert.equal(walkdownsInMeasures(skipped,0,0,'notes')[0].choice,'skip');
  assert.equal(walkdownsInMeasures(skipped,0,1,'chords')[0].choice,'skip');
  assert.deepEqual(skipped.part.notes,original.part.notes);
});

test('a descending source-note pattern remains available beside unrelated chords and keeps its rests in preview',()=>{
  const s=source();
  s.parts[0].notes=[{beat:.5,duration:.25,midi:52},{beat:1,duration:.5,midi:50},{beat:2.5,duration:.5,midi:49}];
  const result=arrangeScore(s,'lead');
  const byNotes=result.walkdowns.find(walk=>walk.origin==='notes');
  assert.ok(result.walkdowns.some(walk=>walk.origin==='chords'));
  assert.deepEqual(byNotes.observed.map(note=>note.midi),[52,50,49]);
  assert.equal(byNotes.variants.length,0);
  const preview=previewWalkdown(byNotes,{texture:'notes'});
  assert.deepEqual(preview.parts[0].notes.map(note=>[note.beat,note.duration,note.midi]),[[0,.25,52],[.5,.5,50],[2,.5,49]]);
  assert.equal(preview.measures[0].length,2.5);
  s.parts[0].notes=[{beat:0,duration:.5,midi:46},{beat:1,duration:.5,midi:45},{beat:2,duration:.5,midi:44},{beat:4,duration:.5,midi:43}];
  const deduplicated=arrangeScore(s,'lead').walkdowns;
  assert.equal(deduplicated.length,1);
  assert.equal(deduplicated[0].origin,'chords');
  assert.deepEqual(deduplicated[0].observed.map(note=>note.midi),[46,45,44,43]);
});

test('an observed walkdown previews valid guitar TAB with the current tuning, capo and original note lengths',()=>{
  const input=source();
  input.parts[0].notes=[{beat:.5,duration:.65,midi:52,tieEnd:true},
    {beat:1,duration:.5,midi:50},{beat:2.5,duration:.5,midi:49,tieStart:true}];
  const arranged=arrangeScore(input,'lead',{tuning:'drop-d',capo:2});
  const observed=arranged.walkdowns.find(row=>row.origin==='notes');
  const preview=previewWalkdown(observed,{notes:arranged.part.notes});
  const [part]=preview.parts;
  assert.deepEqual(part.tuning,[38,45,50,55,59,64]);
  assert.equal(part.capo,2);
  assert.deepEqual(part.notes.map(note=>[note.beat,note.duration,note.midi]),[[0,.65,52],[.5,.5,50],[2,.5,49]]);
  assert.deepEqual(part.notes.map(note=>[note.string,note.fret]),arranged.part.notes.map(note=>[note.string,note.fret]));
  assert.ok(part.notes.every(note=>part.tuning.at(-note.string)+part.capo+note.fret===note.midi&&!note.tieStart&&!note.tieEnd));
  assert.ok(previewWalkdown(observed).parts[0].notes.every(note=>Number.isInteger(note.fret)));
});

test('walkdown chord audition generates two actual chord grips from annotated source harmony',()=>{
  const result=arrangeScore(source(),'lead',{mode:'original',walkdownGenre:'blues'}), candidate=result.walkdowns[0];
  const variant=candidate.variants[0].id;
  const chords=previewWalkdown(candidate,{variant,texture:'chords',notes:result.part.notes}).parts[0].notes;
  assert.deepEqual([...new Set(chords.map(note=>note.beat))],[0,4]);
  for(const [beat,quality] of [[0,[2,5,8,10]],[4,[2,5,7,11]]]){
    const group=chords.filter(note=>note.beat===beat);
    assert.deepEqual([...new Set(group.map(note=>note.midi%12))].sort((a,b)=>a-b),quality);
    assert.ok(group.every(note=>open.at(-note.string)+note.fret===note.midi));
  }
  const mixed=previewWalkdown(candidate,{variant,texture:'combined',notes:result.part.notes}).parts[0].notes;
  assert.deepEqual(mixed.filter(note=>note.role!=='accompaniment').map(note=>[note.beat,note.midi]),[[2,45],[3,44]]);
});

test('the walkdown chord preview honors the descending bass even when the current chords use a different octave',()=>{
  const input=source();
  input.parts[0].chords=[{beat:0,symbol:'C7'},{beat:4,symbol:'Ab7'}];
  // Keep the deliberate octave contrast explicit: the second chord prefers a
  // higher neighbourhood; the selected walkdown must still force its lower
  // arrival. Do not depend on the obsolete one-sided meaning of neck=5.
  const settings={mode:'accompaniment',neckPosition:5,harmonyOverrides:[{startBeat:4,endBeat:4,neckPosition:8}]};
  const original=arrangeScore(input,'lead',settings), candidate=original.walkdowns[0],variant='0-2-4',texture='chords';
  const bass=notes=>[0,4].map(beat=>Math.min(...notes.filter(note=>note.beat===beat).map(note=>note.midi)));
  assert.deepEqual(bass(original.part.notes),[48,56]);
  const preview=previewWalkdown(candidate,{variant,texture,notes:original.part.notes}).parts[0].notes;
  const applied=arrangeScore(input,'lead',{...settings,walkdownChoices:[{id:candidate.id,variant,texture,action:'apply'}]});
  assert.equal(applied.walkdowns[0].applied,true);
  assert.deepEqual(bass(preview),[48,44]);
  assert.deepEqual(bass(preview),bass(applied.part.notes));
});

test('simultaneous unison ties stay on the same string in each voice despite reversed event order',()=>{
  const input=source();
  input.parts[0].notes=[
    {beat:0,duration:1,midi:64,voice:'Lead',tieStart:true},
    {beat:0,duration:1,midi:64,voice:'Echo',tieStart:true},
    {beat:1,duration:1,midi:64,voice:'Echo',tieEnd:true},
    {beat:1,duration:1,midi:64,voice:'Lead',tieEnd:true},
  ];
  const result=arrangeScore(input,'lead',{mode:'original'});
  for(const voice of ['Lead','Echo']){
    const [start,end]=result.part.notes.filter(note=>note.voice===voice);
    assert.equal(end.string,start.string);
    assert.equal(end.fret,start.fret);
  }
  assert.equal(new Set(result.part.notes.map(note=>note.string)).size,2);
  assert.deepEqual(performedScoreTiming(result.score).notes.map(note=>[note.beat,note.duration,note.midi]),[[0,2,64],[0,2,64]]);
});

test('melody extraction removes clipped ties and retains both performed alternate-ending connections',()=>{
  const input=source();
  input.parts[0].notes=[
    {beat:0,duration:2,midi:64,tieStart:true},
    {beat:1,duration:1,midi:67},
    {beat:2,duration:1,midi:64,tieEnd:true},
  ];
  const before=structuredClone(input);
  const melody=arrangeScore(input,'lead',{mode:'melody'});
  assert.deepEqual(melody.part.notes.map(note=>[note.beat,note.duration,note.midi]),[[0,1,64],[1,1,67],[2,1,64]]);
  assert.doesNotMatch(new TextDecoder().decode(scoreToXml(melody.score)),/<tie type=/);
  assert.deepEqual(input,before);
  const repeated=source();
  repeated.measures=[{...measure(0),repeatStart:true},{...measure(1),repeatEnd:2,volta:1},{...measure(2),volta:2}];
  repeated.parts[0].notes=[
    {beat:3,duration:1,midi:64,tieStart:true},
    {beat:4,duration:1,midi:64,tieEnd:true},
    {beat:8,duration:1,midi:64,tieEnd:true},
  ];
  const arranged=arrangeScore(repeated,'lead',{mode:'melody'});
  assert.deepEqual(arranged.part.notes.map(note=>[Boolean(note.tieStart),Boolean(note.tieEnd)]),[[true,false],[false,true],[false,true]]);
  assert.deepEqual(performedScoreTiming(arranged.score).notes.map(note=>[note.beat,note.duration]),[[3,2],[11,2]]);
});

test('arrangement can be limited to a passage without changing notes outside it',()=>{
  const s=source(),before=structuredClone(s),result=arrangeScore(s,'lead',{mode:'accompaniment',range:{startBeat:4,endBeat:8}});
  const options=createArrangementOptions(s,'lead',{mode:'accompaniment'});
  assert.equal(options.range,null);
  assert.deepEqual(arrangeScore(s,'lead',{...result.options,...options}).part.notes,
    arrangeScore(s,'lead',options).part.notes);
  assert.deepEqual(result.part.notes.filter(note=>note.beat<4),s.parts[0].notes.slice(0,1));
  assert.deepEqual(result.part.notes.filter(note=>note.beat>=4).map(note=>note.role),result.part.notes.filter(note=>note.beat>=4).map(()=> 'accompaniment'));
  assert.ok(result.part.notes.every(note=>note.beat+note.duration<=8));
  assert.deepEqual(result.part.chords,s.parts[0].chords);
  assert.deepEqual(s,before);
  assert.throws(()=>arrangeScore(s,'lead',{mode:'melody',range:{startBeat:4,endBeat:9}}),/buiten de partij/);
});

test('measure edits preserve the source and drive alternate ending playback',()=>{
  const input=source();
  const part=input.parts[0];
  part.measures=[{...measure(0),section:'Intro uit bron'},{...measure(1),text:'Tijdelijk'},{...measure(2),finalBarline:true}];
  part.notes=[{beat:0,duration:1,midi:64},{beat:4,duration:1,midi:67},{beat:8,duration:1,midi:65}];
  const before=structuredClone(input);
  const edits=[{measure:0,repeatStart:true,sectionLetter:' A ',sectionName:' Thema '},
    {measure:1,endBarline:'double',repeatEnd:2,volta:[1],text:' Break '},{measure:2,volta:[2]}];
  const arranged=arrangeScore(input,'lead',{measureOverrides:edits});
  assert.equal(arranged.part.measures,arranged.score.measures);
  assert.deepEqual(arranged.part.measures.map(({section,sectionLetter,sectionName,text,repeatStart,repeatEnd,volta,doubleBarline,finalBarline})=>
    [section,sectionLetter,sectionName,text,repeatStart,repeatEnd,volta,doubleBarline,finalBarline]),[
    ['Intro uit bron','A','Thema',undefined,true,undefined,undefined,undefined,undefined],
    [undefined,undefined,undefined,'Break',undefined,2,[1],true,undefined],
    [undefined,undefined,undefined,undefined,undefined,undefined,[2],undefined,true]
  ]);
  assert.deepEqual(planPractice(arranged.score,{bpm:96}).bars.map(bar=>bar.measure),[1,2,1,3]);
  assert.deepEqual(planPractice(arranged.score,{bpm:96}).notes.map(note=>note.midi),[64,67,64,65]);
  const sourceWithForm=arranged.score;
  const removed=arrangeScore(sourceWithForm,'lead',{measureOverrides:[{measure:0,repeatStart:false},{measure:1,repeatEnd:0,volta:[],text:''},{measure:2,volta:[],endBarline:'single'}]});
  assert.deepEqual(removed.score.measures.map(bar=>[bar.repeatStart,bar.repeatEnd,bar.volta,bar.text,bar.finalBarline]),Array.from({length:3},()=>Array(5).fill(undefined)));
  const cleared=arrangeScore(input,'lead',{measureOverrides:[{measure:0,sectionName:''}]});
  assert.equal(cleared.score.measures[0].section,undefined);
  assert.equal(cleared.score.measures[0].sectionName,undefined);
  assert.deepEqual(input,before);
});

test('entering and closing barlines and break markings edit only the written measure',()=>{
  const input=source(), original=structuredClone(input);
  const marked=arrangeScore(input,'lead',{measureOverrides:[
    {measure:0,beginBarline:'double',endBarline:'none',breakMark:true,text:'Staccato'},
    {measure:1,beginBarline:'none',endBarline:'final'}
  ]});
  assert.deepEqual(marked.score.measures.map(({beginBarline,endBarline,finalBarline,breakMark,text})=>
    [beginBarline,endBarline,finalBarline,breakMark,text]),[
    ['double','none',undefined,true,'Staccato'],
    ['none',undefined,true,undefined,undefined]
  ]);
  assert.deepEqual(input,original);
  assert.deepEqual(planPractice(marked.score).notes,planPractice(arrangeScore(input,'lead').score).notes);
  const cleared=arrangeScore(marked.score,'lead',{measureOverrides:[{measure:0,beginBarline:'single',endBarline:'single',breakMark:false}]});
  assert.deepEqual(cleared.score.measures[0],{...original.measures[0],beginBarline:'single',endBarline:'single',text:'Staccato'});
  assert.throws(()=>arrangeScore(input,'lead',{measureOverrides:[{measure:0,beginBarline:'final'}]}),/beginstreep/);
  assert.throws(()=>arrangeScore(input,'lead',{measureOverrides:[{measure:0,breakMark:'yes'}]}),/break/);
});

test('width, anchored overrides and page limits reflow every original measure exactly once',()=>{
  const bars=Array.from({length:12},(_,i)=>measure(i)),before=structuredClone(bars);
  const lineOverrides=setLayoutOverride([], 'startMeasure',5,3);
  const result=planLines(bars,{measuresPerLine:4,lineOverrides,availableWidth:4,measureWidths:[1,1,1,1,1,2,2,2]});
  assert.deepEqual(result.lines.map(line=>[line.first,line.count]),[[0,4],[4,1],[5,2],[7,3],[10,2]]);
  assert.match(result.warnings[0],/2 van 3/);
  assert.deepEqual(result.lines.flatMap(line=>line.indices),bars.map((_,i)=>i));
  const pages=planPages(result.lines,{rowsPerPage:3,pageOverrides:[{page:2,count:1}],availableHeight:5,rowHeights:[2,2,2,2,2],gap:1});
  assert.deepEqual(pages.pages.map(page=>[page.number,page.count]),[[1,2],[2,1],[3,2]]);
  assert.deepEqual(pages.pages.flatMap(page=>page.lines),result.lines);
  assert.deepEqual(setLayoutOverride(lineOverrides,'startMeasure',5),[]);
  assert.deepEqual(setLayoutOverride([...lineOverrides,{startMeasure:7,count:2}],'startMeasure',5,null),[{startMeasure:7,count:2}]);
  assert.deepEqual(setLayoutOverride([{page:1,count:2},{page:2,count:1}],'page',2,null),[{page:1,count:2}]);
  assert.deepEqual(bars,before);
});

test('line planning reserves room for the clef and key once per row, including after a manual break',()=>{
  const bars=Array.from({length:12},(_,index)=>measure(index));
  const settings={availableWidth:210,measureWidths:bars.map(()=>40),firstMeasureWidths:bars.map(()=>50)};
  const {lines}=planLines(bars,{...settings,measuresPerLine:5,lineOverrides:[{startMeasure:4,count:5}]});
  assert.deepEqual(lines.map(({first,count,width})=>[first,count,width]),[[0,4,170],[4,5,210],[9,3,130]]);
  assert.deepEqual(lines.flatMap(({indices})=>indices),bars.map((_,index)=>index));
  assert.throws(()=>planLines(bars,{...settings,availableWidth:45}),/Maat 1 past niet/);
});

test('page planning charges the larger opening row only at a physical page start', () => {
  const lines=Array.from({length:5},(_,first)=>({first}));
  const settings={availableHeight:8,rowHeights:[2,2,2,2,2],gap:1};
  assert.deepEqual(planPages(lines,settings).pages.map(({firstRow,count,used})=>[firstRow,count,used]),[[0,3,8],[3,2,5]]);
  assert.deepEqual(planPages(lines,{...settings,openingRowHeights:[2,4,4,6,4]}).pages.map(({firstRow,count,used})=>[firstRow,count,used]),
    [[0,3,8],[3,1,6],[4,1,4]]);
});

test('a manual line break preserves the bar order and only an explicit count can exceed the usual width', () => {
  const bars = Array.from({length:12}, (_, index) => measure(index));
  const settings = {
    measuresPerLine:4, availableWidth:130, explicitAvailableWidth:170,
    measureWidths:bars.map(() => 40), firstMeasureWidths:bars.map(() => 50),
    lineBreaks:[5,9], lineOverrides:[{startMeasure:5,count:4}],
  };
  const { lines } = planLines(bars, settings);
  assert.deepEqual(lines.map(({first,count,width}) => [first,count,width]),
    [[0,3,130],[3,2,90],[5,4,170],[9,3,130]]);
  assert.deepEqual(lines.flatMap(({indices}) => indices), bars.map((_, index) => index));

  const withoutCount = planLines(bars, {...settings,lineOverrides:[]});
  assert.equal(withoutCount.lines.find(row => row.first === 5).count, 3);
  const beyondThePaper = planLines(bars, {...settings,explicitAvailableWidth:169});
  assert.equal(beyondThePaper.lines.find(row => row.first === 5).count, 3);
  assert.match(beyondThePaper.warnings.join('\n'), /Regel vanaf maat 6: 3 van 4/);
  assert.throws(() => planLines(bars, {...settings,lineBreaks:[5,5]}), /één regelafbreking/);
});
