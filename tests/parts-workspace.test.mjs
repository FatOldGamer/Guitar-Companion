import test from 'node:test';
import assert from 'node:assert/strict';
import {createPartsWorkspace,storeActivePart,switchWorkspacePart,addWorkspacePart,duplicateWorkspacePart,reorderWorkspacePart,removeWorkspacePart,deriveGuitarWorkspacePart,appendWorkspaceScore,standalonePartProject,getWorkspacePartSource,arrangedWorkspacePart} from '../src/parts-workspace.mjs';
import {createInstrumentPart,instrumentDefinition,playbackPreset} from '../src/instruments.mjs';
import {projectBytes,parseProject,validateWorkspaceProject} from '../src/project.mjs';
import {scoreToXml,scoreToMidi} from '../src/export.mjs';
import {parseMusicXml,parseMidi} from '../src/sources.mjs';
import {planPractice,performedScoreTiming} from '../src/practice.mjs';
import {rememberSource,loadSource,workspaceSource} from '../src/source-review.mjs';
const bars=n=>Array.from({length:n},(_,i)=>({start:i*4,length:4,numerator:4,denominator:4}));
const fixture=()=>({title:'Onafhankelijke partijen',key:'C',tempo:90,tempoMap:[{beat:0,bpm:90}],measures:bars(4),parts:[
  createInstrumentPart({id:'g1',name:'Gitaar 1',notes:[{beat:0,duration:1,midi:60,string:2,fret:1}]}),
  createInstrumentPart({id:'g2',name:'Gitaar 2',notes:[{beat:0,duration:2,midi:57,string:3,fret:2}]}),
  createInstrumentPart({id:'v',name:'Altviool',program:41,notes:[{beat:0,duration:1,midi:60},{beat:1,duration:1,midi:67}]}),
  createInstrumentPart({id:'d',name:'Drums',program:0,percussion:true,notes:[{beat:0,duration:.5,midi:36},{beat:.5,duration:.5,midi:38},{beat:1,duration:.5,midi:42}]})]});
const reopen=w=>parseProject(projectBytes(w.score,w.partId,w.settings,w.practice,w.partStates,w.documents));

test('opening, appending and saving a large PDF keeps its verified reference without embedding it',async()=>{
  const bytes=new Uint8Array(21*1024*1024);
  bytes.set(new TextEncoder().encode('%PDF-1.7'));
  const remembered=await rememberSource({name:'Grote partituur.pdf',bytes});
  const source=workspaceSource(remembered);
  assert.equal(source.localReference,true);
  const first=reopen(createPartsWorkspace(fixture(),{source}));
  assert.deepEqual(first.documents,{});
  assert.equal(first.score.parts[0].origin.sourceSha256,remembered.sha256);
  assert.deepEqual((await loadSource(remembered.sha256)).bytes,bytes);
  const added=appendWorkspaceScore(createPartsWorkspace(fixture()),fixture(),{partIds:['v'],source});
  const last=reopen(added).score.parts.at(-1);
  assert.equal(last.origin.sourceSha256,remembered.sha256);
  assert.equal(last.independent,true);
});

test('part manager reorders and removes a chosen track without mixing their settings or source',()=>{
  const source={name:'Eigen bron.pdf',bytes:new TextEncoder().encode('%PDF-part')};
  const original=createPartsWorkspace(fixture(),{source});
  const ordered=reorderWorkspacePart(original,'v',-1);
  assert.deepEqual(ordered.score.parts.map(part=>part.id),['g1','v','g2','d']);
  assert.equal(ordered.partId,'g1');
  assert.deepEqual(ordered.partStates,original.partStates);
  assert.equal(reorderWorkspacePart(ordered,'g1',-1),ordered);
  const removed=reopen(removeWorkspacePart(ordered,'g1'));
  assert.equal(removed.partId,'v');
  assert.equal(removed.practice.instrumentProgram,41);
  assert.deepEqual(removed.score.parts.map(part=>part.id),['v','g2','d']);
  assert.equal(Object.hasOwn(removed.partStates,'g1'),false);
  assert.deepEqual(getWorkspacePartSource(removed,'v').bytes,source.bytes);
  assert.equal(original.score.parts.length,4);
  assert.throws(()=>removeWorkspacePart(standalonePartProject(original),'g1'),/minstens één partij/);
});

test('a new empty guitar sheet opens for note entry instead of requiring source accompaniment chords',()=>{
  const current=createPartsWorkspace(fixture()),next=addWorkspacePart(current,{name:'Gitaar 2 leeg',program:25});
  assert.equal(next.score.parts.length,5);assert.equal(next.settings.mode,'original');assert.equal(next.settings.notation,'both');assert.equal(arrangedWorkspacePart(next).part.notes.length,0);assert.equal(arrangedWorkspacePart(next).score.measures.length,4);assert.deepEqual(next.score.parts.slice(0,4),current.score.parts);
});

test('bass parts have a usable four-string default while explicit tuning and concert pitches stay leading',async()=>{
  const bass=createInstrumentPart({id:'bass-default',program:33,notes:[{beat:0,duration:1,midi:28,string:4,fret:0}]}),definition=instrumentDefinition(bass);
  assert.equal(bass.instrument,'bass');assert.deepEqual(bass.tuning,[28,33,38,43]);assert.deepEqual(definition.tuning,[28,33,38,43]);assert.equal(definition.stringCount,4);assert.equal(definition.tabCapable,true);assert.equal(definition.guitarCapable,false);assert.equal(definition.clef,'bass');
  assert.deepEqual(instrumentDefinition({instrument:'bass',program:32}).tuning,[28,33,38,43]);
  const custom=createInstrumentPart({id:'five-string',program:33,tuning:[23,28,33,38,43]});assert.deepEqual(instrumentDefinition(custom).tuning,[23,28,33,38,43]);assert.equal(instrumentDefinition(custom).stringCount,5);
  const w=createPartsWorkspace({title:'Vier snaren',key:'C',tempo:90,measures:bars(1),parts:[bass]}),arranged=arrangedWorkspacePart(w),roundtrip=await parseMusicXml(new TextDecoder().decode(scoreToXml(arranged.score)));
  assert.equal(arranged.part.notes[0].midi,28);assert.equal(arranged.part.notes[0].string,4);assert.equal(arranged.part.notes[0].fret,0);assert.deepEqual(roundtrip.parts[0].tuning,[28,33,38,43]);assert.equal(roundtrip.parts[0].notes[0].midi,28);assert.equal(roundtrip.parts[0].notes[0].string,4);assert.equal(roundtrip.parts[0].notes[0].fret,0);
});

test('all part states are initialized once; switching preserves independent layout, practice and music',()=>{
  const score=fixture(),before=structuredClone(score);let w=createPartsWorkspace(score);assert.equal(Object.keys(w.partStates).length,4);
  w=storeActivePart(w,{settings:{...w.settings,measuresPerLine:8},practice:{...w.practice,bpm:60,loops:2}});const guitar=structuredClone(w.partStates.g1);
  w=switchWorkspacePart(w,'v');assert.equal(w.settings.clef,'alto');assert.equal(w.settings.notation,'staff');assert.equal(w.practice.instrumentProgram,41);
  w=storeActivePart(w,{settings:{...w.settings,measuresPerLine:3,noteSize:130}});w=switchWorkspacePart(w,'g1');assert.deepEqual({settings:w.settings,practice:w.practice},guitar);
  const saved=reopen(w);assert.deepEqual(saved.partStates,w.partStates);assert.deepEqual(saved.score,score);assert.deepEqual(score,before);
  assert.equal(switchWorkspacePart(saved,'v').settings.measuresPerLine,3);
});
test('duplicate and add create separate identified parts without changing an existing source or its settings',()=>{
  const original=createPartsWorkspace(fixture()),before=structuredClone(original);let w=duplicateWorkspacePart(original,'g1');assert.equal(w.partId,'g1-2');
  w.score.parts.find(p=>p.id==='g1-2').notes[0].midi=62;assert.equal(w.score.parts[0].notes[0].midi,60);assert.deepEqual(original,before);
  w=addWorkspacePart(w,{name:'Xylofoon',program:13});assert.equal(w.score.parts.length,6);assert.equal(instrumentDefinition(w.score.parts.at(-1)).program,13);
  assert.equal(w.settings.mode,'original');assert.equal(w.settings.notation,'staff');assert.doesNotThrow(()=>reopen(w));
});
test('shorter and longer PDF imports keep every existing part and their independent grids, tempos and source references',()=>{
  let w=createPartsWorkspace(fixture(),{source:{name:'Oorspronkelijk.pdf',bytes:new TextEncoder().encode('%PDF-original')}});const old=structuredClone(w.score.parts);
  for(const count of [1,9]){
    const imported={title:'Nieuwe PDF '+count,key:'F',tempo:120,tempoMap:[{beat:0,bpm:120}],measures:bars(count),origin:{filename:'Nieuw'+count+'.pdf'},parts:[createInstrumentPart({id:'g1',name:'Nieuwe partij',program:57,notes:[{beat:count*4-1,duration:1,midi:62}]})]};
    w=appendWorkspaceScore(w,imported,{source:{name:imported.origin.filename,bytes:new TextEncoder().encode('%PDF-'+count)}});
    const part=w.score.parts.find(p=>p.id===w.partId);assert.equal(part.measures.length,count);assert.equal(part.tempo,120);assert.equal(part.origin.filename,imported.origin.filename);
    assert.deepEqual(w.score.parts.slice(0,4),old);const rendered=arrangedWorkspacePart(w);assert.equal(rendered.score.measures.length,count);assert.equal(rendered.score.tempo,120);assert.equal(rendered.part.notes[0].midi,62);
  }
  const saved=reopen(w);assert.equal(Object.keys(saved.documents).length,3);assert.equal(getWorkspacePartSource(saved,'g1').name,'Oorspronkelijk.pdf');assert.equal(getWorkspacePartSource(saved).name,'Nieuw9.pdf');
});
test('one PDF is embedded once for several imported parts and standalone projects keep only their own part and source',()=>{
  const bytes=new TextEncoder().encode('%PDF-multiple'),w=createPartsWorkspace(fixture(),{source:{name:'Bron.pdf',bytes}});
  assert.equal(Object.keys(w.documents).length,1);assert.equal(new Set(w.score.parts.map(p=>p.sourceId)).size,1);
  const single=standalonePartProject(w,'v');assert.equal(single.score.parts.length,1);assert.equal(single.partId,'v');assert.deepEqual(Object.keys(single.partStates),['v']);assert.deepEqual(getWorkspacePartSource(reopen(single)).bytes,bytes);
  const extra={...w.documents,unused:{name:'Niet nodig',base64:btoa('unused')}};const saved=parseProject(projectBytes(w.score,w.partId,w.settings,w.practice,w.partStates,extra));assert.equal(Object.hasOwn(saved.documents,'unused'),false);
});

test('validating an in-memory workspace matches file validation and isolates embedded source metadata',()=>{
  const workspace=createPartsWorkspace(fixture(),{source:{name:'Bron.pdf',bytes:new TextEncoder().encode('%PDF-shared')}});
  const sourceId=workspace.score.parts[0].sourceId;
  const validated=validateWorkspaceProject(workspace);
  assert.deepEqual(validated,reopen(workspace));
  validated.documents[sourceId].name='Gewijzigde naam';
  assert.equal(workspace.documents[sourceId].name,'Bron.pdf');
  for(const invalid of [null,{...workspace.documents[sourceId],base64:'!' }]){
    const bad={...workspace,documents:{[sourceId]:invalid}};
    assert.throws(()=>validateWorkspaceProject(bad),/opgeslagen bronbestand is ongeldig/);
  }
});
test('importing another standalone project retains its own settings and practice despite ID collisions',()=>{
  const first=createPartsWorkspace(fixture());let other=createPartsWorkspace(fixture());other=storeActivePart(other,{settings:{...other.settings,margin:70},practice:{...other.practice,bpm:55}});
  const result=appendWorkspaceScore(first,standalonePartProject(other,'g1'));assert.notEqual(result.partId,'g1');assert.equal(result.settings.margin,70);assert.equal(result.practice.bpm,55);assert.equal(result.partStates.g1.settings.margin,first.partStates.g1.settings.margin);
});
test('original non-guitar pitches remain concert pitches without guitar fingering or pitch-range loss',()=>{
  const w=switchWorkspacePart(createPartsWorkspace(fixture()),'v'),arranged=arrangedWorkspacePart(w);assert.equal(arranged.part.instrument,'other');assert.equal(arranged.part.program,41);assert.equal(arranged.part.clef,'alto');
  assert.deepEqual(arranged.part.notes.map(n=>n.midi),[60,67]);assert.ok(arranged.part.notes.every(n=>n.string===undefined&&n.fret===undefined));assert.equal(arranged.transposition,0);
  const bass=addWorkspacePart(w,{name:'Contrabas',program:43,notes:[{beat:0,duration:1,midi:28}]});assert.equal(arrangedWorkspacePart(bass).part.notes[0].midi,28);
});
test('drums open, arrange, practice and roundtrip MusicXML/MIDI as exact GM keys on percussion channel ten',async()=>{
  const w=switchWorkspacePart(createPartsWorkspace(fixture()),'d'),arranged=arrangedWorkspacePart(w),plan=planPractice(arranged.score,{lastMeasure:1});
  assert.equal(plan.percussion,true);assert.equal(plan.channel,9);assert.equal(playbackPreset(plan.instrumentPreset).isDrum,true);assert.deepEqual(plan.notes.map(n=>n.midi),[36,38,42]);
  const xml=new TextDecoder().decode(scoreToXml(arranged.score));assert.match(xml,/<sign>percussion<\/sign>/);assert.equal((xml.match(/<unpitched>/g)||[]).length,3);assert.match(xml,/<midi-unpitched>39<\/midi-unpitched>/);
  const parsed=await parseMusicXml(xml);assert.equal(parsed.parts[0].instrument,'drums');assert.deepEqual(parsed.parts[0].notes.map(n=>n.midi),[36,38,42]);
  const midi=await parseMidi(scoreToMidi(arranged.score));assert.equal(midi.parts[0].instrument,'drums');assert.equal(midi.parts[0].channel,9);assert.deepEqual(midi.parts[0].notes.map(n=>n.midi),[36,38,42]);
});
test('tenor C-clef line four and an arbitrary GM program survive MusicXML without a guitar octave shift',async()=>{
  let w=createPartsWorkspace(fixture());w=addWorkspacePart(w,{name:'Trombone',program:57,clef:'tenor',notes:[{beat:0,duration:1,midi:60}]});
  const arranged=arrangedWorkspacePart(w),xml=new TextDecoder().decode(scoreToXml(arranged.score));assert.match(xml,/<sign>C<\/sign><line>4<\/line>/);assert.match(xml,/<midi-program>58<\/midi-program>/);assert.doesNotMatch(xml,/<transpose>/);
  const parsed=await parseMusicXml(xml);assert.equal(parsed.parts[0].program,57);assert.equal(parsed.parts[0].clefLine,4);assert.equal(instrumentDefinition(parsed.parts[0]).clef,'tenor');assert.equal(parsed.parts[0].notes[0].midi,60);
});
test('independent part tempo and route do not inherit the container route or truncate a longer part',()=>{
  const score=fixture();score.performanceOrder=[1,2,1,2,3,4];let w=createPartsWorkspace(score);
  const imported={title:'Los',tempo:60,key:'C',tempoMap:[{beat:0,bpm:60}],measures:bars(1),parts:[createInstrumentPart({id:'s',program:65,notes:[{beat:0,duration:4,midi:60}]})]};
  w=appendWorkspaceScore(w,imported);const single=standalonePartProject(w),arranged=arrangedWorkspacePart(w);assert.equal(single.score.performanceOrder,undefined);assert.equal(performedScoreTiming(arranged.score).beatLength,4);assert.equal(planPractice(arranged.score,{lastMeasure:1}).duration,4);assert.equal(w.score.measures.length,4);
});

test('frequent state capture shares immutable music and PDF storage instead of serializing either',()=>{
  const w=createPartsWorkspace(fixture(),{source:{name:'Bron.pdf',bytes:new TextEncoder().encode('%PDF-shared')}}),before=structuredClone(w);
  const saved=storeActivePart(w,{settings:{...w.settings,noteSize:120}});assert.equal(saved.score,w.score);assert.equal(saved.documents,w.documents);assert.notEqual(saved.partStates,w.partStates);assert.notEqual(saved.settings,w.settings);assert.deepEqual(w,before);
  assert.equal(saved.partStates.g1.settings.noteSize,120);assert.equal(Object.keys(saved.partStates).length,4);
});

test('unmapped percussion staff positions are preserved for review and never guessed as sounding GM keys',async()=>{
  const xml='<score-partwise><part-list><score-part id="D"><part-name>Drums</part-name><midi-instrument id="S"><midi-channel>10</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="D"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>percussion</sign></clef></attributes><note><unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched><duration>1</duration></note></measure></part></score-partwise>';
  const score=await parseMusicXml(xml),note=score.parts[0].notes[0];assert.equal(note.percussionKeyUnknown,true);assert.equal(note.displayStep,'C');assert.equal(note.displayOctave,5);
  assert.throws(()=>planPractice(score,{lastMeasure:1}),/GM-slagwerktoewijzing/);assert.throws(()=>scoreToMidi(score),/GM-slagwerktoewijzing/);
  const reopened=await parseMusicXml(new TextDecoder().decode(scoreToXml(score)));assert.equal(reopened.parts[0].notes[0].percussionKeyUnknown,true);
});

test('an explicit guitar derivative bakes the selected edition once while its original instrument remains untouched',()=>{
  const score=fixture();score.parts.find(p=>p.id==='v').instrumentType='gm:41';
  let w=switchWorkspacePart(createPartsWorkspace(score),'v');w=storeActivePart(w,{settings:{...w.settings,noteOverrides:[{id:'source:0',shift:2}]}});
  const before=structuredClone(w),derived=deriveGuitarWorkspacePart(w,'v'),rendered=arrangedWorkspacePart(derived);
  assert.equal(rendered.part.instrument,'guitar');assert.equal(rendered.part.instrumentType,'gm:24');assert.deepEqual(rendered.part.notes.map(n=>n.midi),[62,67]);assert.ok(rendered.part.notes.every(n=>Number.isInteger(n.string)&&Number.isInteger(n.fret)));
  assert.equal(derived.settings.noteOverrides.length,0);assert.deepEqual(derived.score.parts.find(p=>p.id==='v'),w.score.parts.find(p=>p.id==='v'));assert.deepEqual(w,before);assert.deepEqual(arrangedWorkspacePart(reopen(derived)).part.notes.map(n=>n.midi),[62,67]);
  assert.throws(()=>deriveGuitarWorkspacePart(w,'d'),/GM-klanken/);
});

test('an appended known score never inherits another part’s unverified timing or recognition claims',()=>{
  const original=fixture();original.rhythmUnknown=true;original.recognition={sourceVerified:true,reviewScope:'Alleen eerste bron'};let w=createPartsWorkspace(original);
  const known={title:'Eigen nieuwe bron',tempo:100,key:'C',measures:bars(1),parts:[createInstrumentPart({id:'fresh',program:65,notes:[{beat:0,duration:1,midi:60}]})]};
  w=appendWorkspaceScore(w,known);const arranged=arrangedWorkspacePart(w);assert.equal(arranged.score.title,'Eigen nieuwe bron');assert.equal(arranged.score.recognition,undefined);assert.equal(arranged.score.rhythmUnknown,false);assert.equal(planPractice(w.score,{partId:w.partId,lastMeasure:1}).mode,'score');
});
