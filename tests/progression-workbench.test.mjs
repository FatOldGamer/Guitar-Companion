import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createProgressionSession,validateProgressionModel,editProgressionModel,progressionTimeline,proposeProgressions,materializeProgressionProposal,progressionGripOptions,arrangementGripGroups,arrangementCardGripGroups,arrangementGripApplicationGroups,arrangementGripImpact,arrangementGripReview,arrangementGripSuggestions,validateArrangementCustomGrip} from '../src/progression-model.mjs';
import {arrangeScore,createArrangementOptions} from '../src/arrangement.mjs';
import {verifyScore,parseProject,projectBytes} from '../src/project.mjs';
import {scoreToXml,scoreToMidi} from '../src/export.mjs';
import {parseMusicXml,parseMidi} from '../src/sources.mjs';
import {chordOverview} from '../src/notation.mjs';

const tuning=[40,45,50,55,59,64];
const fixture=(symbols=['C','Am','F','G7'])=>({title:'Expliciete oefenroute',key:'C',mode:'major',tempo:96,tempoMap:[{beat:0,bpm:96},{beat:8,bpm:80}],measures:symbols.map((_,i)=>({start:i*4,length:4,numerator:4,denominator:4,label:String(i+1),...(i===1?{section:'B',repeatStart:true}:{})})),parts:[{id:'g',name:'Gitaar',instrument:'guitar',tuning,notes:[],chords:symbols.map((symbol,i)=>({symbol,beat:i*4,duration:4}))},{id:'b',name:'Bas',instrument:'guitar',notes:[{beat:0,duration:4,midi:36}],chords:[]}]});
const context=(score,range={startBeat:0,endBeat:8},patch={})=>{const settings=createArrangementOptions(score,'g',{mode:'original',...patch});return {source:score,partId:'g',settings,edited:arrangeScore(score,'g',settings),range};};
const notesMusic=p=>p.notes.map(({midi,beat,duration,string,fret})=>({midi,beat,duration,string,fret}));

const namedGripRequest=(ctx,choices,options)=>{
  const {signature,range}=createProgressionSession(ctx);
  return {kind:'arrangement-grips',version:1,signature,range,choices,options};
};

test('grip review and materialization distinguish duplicate, empty and playable occurrences of one name',()=>{
  const score=fixture(['C','Am','F','G7','F','F']), guitar=score.parts[0];
  guitar.chords[4].duration=0;
  guitar.chords.splice(2,0,{symbol:'F',beat:8,duration:4});
  guitar.notes=score.measures.map(({start},index)=>({eventId:`lead-${index}`,beat:start,duration:1,midi:64,string:1,fret:0}));
  const ctx=context(score,{startBeat:0,endBeat:24}),groups=arrangementGripGroups(ctx),options={};
  const choices=groups.slice(0,3).map(group=>({id:group.id,frets:arrangementGripSuggestions(ctx,group,options).candidates[0].frets}));
  const review=arrangementGripReview(ctx,groups,new Map(choices.map(choice=>[choice.id,choice])),options);
  assert.equal(review.played,3);
  assert.equal(review.diagrams,3);
  assert.deepEqual(review.details.get(groups[2].id).skippedMeasures,[
    {index:2,label:'3',reasons:['Meerdere akkoorden op dezelfde tel.']},
    {index:4,label:'5',reasons:['Geen speelduur beschikbaar.']},
  ]);
  const request=namedGripRequest(ctx,choices,options), result=materializeProgressionProposal(ctx,request);
  assert.deepEqual(result.gripImpact,{played:3,diagrams:3,skippedMeasures:review.skippedMeasures});
  assert.deepEqual(result.affectedChordBeats,[0,4,8,16,20]);
  assert.match(result.label,/Overgeslagen voor noten: maten 3 en 5/);
  assert.deepEqual(result.score.parts[0].notes.filter(note=>note.harmonyRole!=='accompaniment').map(note=>note.beat),[8,12,16]);
  assert.deepEqual(result.score.parts[0].chords.filter(chord=>chord.authoredGrip).map(chord=>chord.beat),[0,4,8,8,16,20]);
  assert.deepEqual(result.score.parts[1],score.parts[1]);
  const diagrams=materializeProgressionProposal(ctx,{...request,applyMode:'diagrams'});
  assert.deepEqual(diagrams.gripImpact,{played:0,diagrams:6,skippedMeasures:[]});
  assert.deepEqual(diagrams.score.parts[0].notes,guitar.notes);
  assert.throws(()=>materializeProgressionProposal(ctx,{...request,applyMode:'bad'}),/alleen diagrammen/);
});

test('diagram-only apply keeps melody while saving pending card symbols',()=>{
  const score=fixture(['C','Am','F','G7']),guitar=score.parts[0];
  guitar.notes=[{eventId:'pending-melody',beat:0,duration:2,midi:67,string:1,fret:3}];
  const ctx=context(score),session=createProgressionSession(ctx),options={};
  const model=editProgressionModel(session,session.model,{type:'symbol',bar:0,chord:0,value:'D'});
  const {request:passage}=proposeProgressions(session,'cards',{model}).candidates[0];
  const card=arrangementCardGripGroups(session,model)[0],frets=[null,null,0,2,3,2];
  const edited=materializeProgressionProposal(ctx,{...namedGripRequest(ctx,[{id:card.id,frets}],options),passage,applyMode:'diagrams',scope:'cards'});
  assert.equal(edited.score.parts[0].chords[0].symbol,'D');
  assert.deepEqual(edited.score.parts[0].chords[0].authoredGrip.frets,frets);
  assert.deepEqual(notesMusic(edited.score.parts[0]),notesMusic(guitar));
  assert.doesNotThrow(()=>verifyScore(edited.score));
});

test('named chord gallery covers long arrangements, keeps slash basses distinct and ranks the fret region across all strings',()=>{
  const score=fixture(['Am','Am/C','Amin','B♭','Bb','A#','N.C.','C7alt',...Array(67).fill('Am')]);
  const ctx=context(score,{startBeat:0,endBeat:4}),groups=arrangementGripGroups(ctx);
  assert.deepEqual(groups.map(group=>[group.symbol,group.occurrences.length]),[['Am',69],['Am/C',1],['B♭',2],['A#',1],['C7alt',1]]);
  const options={neckPosition:8,family:'shell',bassMode:'any'};
  const am=arrangementGripSuggestions(ctx,groups[0],options);
  assert.equal(am.candidates[0].neckDistance,0);
  assert.ok(am.candidates.some(candidate=>candidate.notes.some(note=>note.string===4&&note.fret===7&&note.midi%12===9)));
  assert.ok(am.candidates.some(candidate=>candidate.notes.find(note=>note.midi===candidate.bass)?.fret!==8));
  assert.ok(arrangementGripSuggestions(ctx,groups[1],options).candidates.every(candidate=>candidate.bass%12===0));
  assert.match(arrangementGripSuggestions(ctx,groups[4],options).reason,/concrete gewijzigde tonen/);
});

test('the card gallery only proposes actual draft chords from the checked or loaded cards',()=>{
  const ctx=context(fixture(['C','Am','C','G'])),session=createProgressionSession(ctx);
  assert.deepEqual(arrangementCardGripGroups(session,session.model).map(group=>group.symbol),['C','Am']);
  const model=editProgressionModel(session,session.model,{type:'symbol',bar:1,chord:0,value:'Dm'});
  const groups=arrangementCardGripGroups(session,model,[1]);
  assert.deepEqual(groups.map(group=>[group.symbol,group.occurrences.map(item=>item.beat)]),[['Dm',[4]]]);
});

test('the selected-card review counts real chord onsets and commits the same scope',()=>{
  const score=fixture(['C','F7','C','C']);
  score.parts[0].notes=[{eventId:'head',beat:0,duration:2,midi:64,string:1,fret:0},{eventId:'held',beat:8,duration:6,midi:64,string:1,fret:0},{eventId:'last',beat:14,duration:.5,midi:67,string:1,fret:3}];
  const ctx=context(score,{startBeat:0,endBeat:16}),session=createProgressionSession(ctx),scope='cards';
  const options={neckPosition:7,family:'shell',bassMode:'any'};
  const cardMeasures=[2];
  const groups=arrangementGripApplicationGroups(ctx,session,session.model,cardMeasures,scope);
  assert.deepEqual(groups.map(group=>[group.symbol,group.occurrences.map(row=>[row.beat,row.endBeat])]),[['C',[[8,12]]]]);
  const group=groups[0],{frets}=arrangementGripSuggestions(ctx,group,options).candidates[0];
  const request={...namedGripRequest(ctx,[{id:group.id,frets}],options),cardMeasures,scope};
  assert.deepEqual(arrangementGripImpact(ctx,groups,new Map([[group.id,request.choices[0]]]),options),{played:1,diagrams:0});
  const result=materializeProgressionProposal(ctx,request);
  assert.deepEqual(result.score.parts[0].chords.flatMap(chord=>chord.authoredGrip?[chord.beat]:[]),[8]);
  assert.deepEqual(notesMusic(result.score.parts[0]).filter(note=>note.beat<8||note.beat>=12),[
    {beat:0,duration:2,midi:64,string:1,fret:0},
    {beat:12,duration:2,midi:64,string:1,fret:0},
    {beat:14,duration:.5,midi:67,string:1,fret:3},
  ]);
  assert.deepEqual(result.score.parts[1],score.parts[1]);
  const whole=materializeProgressionProposal(ctx,{...request,scope:'part'});
  assert.deepEqual(whole.score.parts[0].chords.flatMap(chord=>chord.authoredGrip?[chord.beat]:[]),[0,8,12]);
  assert.throws(()=>materializeProgressionProposal(ctx,{...request,scope:'all-files'}),/hele gitaarpartij/);
});

test('previously configured grip variants are preselected independently of the suggestion filter and stay intact',()=>{
  const score=fixture(['C','Am','C','Am']),options={neckPosition:14,family:'shell'};
  const low=[null,3,2,0,1,0],high=[null,null,10,9,8,8];
  score.parts[0].chords[0].authoredGrip={symbol:'C',frets:low,tuning,capo:0};
  score.parts[0].notes=high.flatMap((fret,i)=>fret===null?[]:[{beat:8,duration:4,midi:tuning[i]+fret,string:6-i,fret,harmonyRole:'accompaniment'}]);
  const ctx=context(score,{startBeat:0,endBeat:16}),session=createProgressionSession(ctx);
  const [c,am]=arrangementCardGripGroups(session,session.model).map(group=>arrangementGripSuggestions(session.context,group,options));
  assert.deepEqual(c.candidates.filter(grip=>grip.configuredCount).map(grip=>[grip.frets,grip.configuredCount]),[[low,1],[high,1]]);
  const visible=arrangementCardGripGroups(session,session.model,[2])[0];
  assert.deepEqual(arrangementGripSuggestions(session.context,visible,options).candidates.filter(grip=>grip.configuredCount).map(grip=>grip.frets),[high]);
  assert.equal(am.candidates.some(grip=>grip.configuredCount),false);
  assert.ok(proposeProgressions(session,'voice-leading',options).candidates.length,'Previously selected diagrams do not lock a new voice-leading calculation.');
  const empty=materializeProgressionProposal(ctx,{...namedGripRequest(ctx,[],options),cardMeasures:[]});
  assert.equal(empty.changed,false);
  assert.deepEqual(empty.score,score);
  const result=materializeProgressionProposal(ctx,{...namedGripRequest(ctx,[{id:am.id,frets:am.candidates[0].frets}],options),cardMeasures:[1]});
  assert.deepEqual(result.score.parts[0].chords.map(chord=>chord.authoredGrip?.frets),[low,am.candidates[0].frets,undefined,am.candidates[0].frets]);
  assert.deepEqual(notesMusic(result.score.parts[0]).filter(note=>note.beat===8),notesMusic(score.parts[0]));
});

test('a chord carried through the checked card is proposed and its accepted grip applies to every matching chord',()=>{
  const score=fixture(['C','Am','C','G']);
  score.parts[0].chords=[{symbol:'C',beat:0,duration:8},{symbol:'C',beat:8,duration:4},{symbol:'G',beat:12,duration:4}];
  score.parts[0].notes=[{beat:0,duration:8,midi:64,string:1,fret:0},{beat:8,duration:4,midi:64,string:1,fret:0},{beat:12,duration:4,midi:67,string:1,fret:3}];
  const ctx=context(score,{startBeat:0,endBeat:16}),session=createProgressionSession(ctx);
  const options={neckPosition:8,family:'shell'};
  const group=arrangementCardGripGroups(session,session.model,[1])[0];
  assert.deepEqual(group.occurrences.map(item=>item.beat),[4]);
  const frets=arrangementGripSuggestions(ctx,group,options).candidates[0].frets;
  const result=materializeProgressionProposal(ctx,{...namedGripRequest(ctx,[{id:group.id,frets}],options),cardMeasures:[1]});
  assert.deepEqual(result.score.parts[0].chords.map(chord=>[chord.beat,chord.duration,chord.authoredGrip?.frets]),[[0,8,frets],[8,4,frets],[12,4,undefined]]);
  assert.deepEqual(notesMusic(result.score.parts[0]).filter(note=>note.beat===12),notesMusic(score.parts[0]).filter(note=>note.beat===12));
  assert.deepEqual(result.score.parts[1],score.parts[1]);
});

test('a custom shape can depart from the suggestion family and still validates the chord and chosen bass',()=>{
  const score=fixture(['C7','F','C7']),ctx=context(score,{startBeat:0,endBeat:4});
  const group=arrangementGripGroups(ctx)[0],frets=[null,3,2,3,null,null];
  const options={neckPosition:8,family:'barre',bassMode:'root'};
  assert.deepEqual(validateArrangementCustomGrip(ctx,group,frets,options).candidate.frets,frets);
  assert.equal(validateArrangementCustomGrip(ctx,group,Array(6).fill(null),options).candidate,null);
  assert.equal(validateArrangementCustomGrip(ctx,group,[null,3,3,3,null,null],options).candidate,null);
  const result=materializeProgressionProposal(ctx,namedGripRequest(ctx,[{id:group.id,frets,custom:true}],options));
  const arranged=arrangeScore(result.score,result.partId,result.settings).part;
  assert.deepEqual(arranged.chords.map(chord=>chord.authoredGrip?.frets),[frets,undefined,frets]);
  for(const beat of [0,8])assert.deepEqual(tuning.map((_,i)=>arranged.notes.find(note=>note.beat===beat&&note.string===6-i)?.fret??null),frets);
  assert.deepEqual(result.score.parts[1],score.parts[1]);
});

test('one accepted grip applies to every matching chord only and survives save and reopen',()=>{
  const score=fixture(['Am','F','Amin','G7','Am/C','Am']),ctx=context(score,{startBeat:0,endBeat:4});
  const options={neckPosition:8,family:'shell',bassMode:'any'};
  const group=arrangementGripGroups(ctx)[0],choice=arrangementGripSuggestions(ctx,group,options).candidates[0];
  const request=namedGripRequest(ctx,[{id:group.id,frets:choice.frets}],options);
  const result=materializeProgressionProposal(ctx,request);
  const reopened=parseProject(projectBytes(result.score,result.partId,result.settings,{}));
  const guitar=arrangeScore(reopened.score,reopened.partId,reopened.settings).part;
  assert.deepEqual(guitar.chords.filter(chord=>chord.authoredGrip).map(chord=>chord.beat),[0,8,20]);
  assert.deepEqual(guitar.chords.filter(chord=>chord.authoredGrip).map(chord=>chord.authoredGrip.frets),Array(3).fill(choice.frets));
  for(const beat of [0,8,20])assert.deepEqual(tuning.map((_,i)=>guitar.notes.find(note=>note.beat===beat&&note.string===6-i)?.fret??null),choice.frets);
  assert.deepEqual(chordOverview(guitar).find(chord=>chord.symbol==='Am').frets,choice.frets);
  assert.deepEqual(reopened.score.parts[1],score.parts[1]);
  assert.deepEqual(reopened.score.measures,score.measures);
  assert.deepEqual(reopened.score.tempoMap,score.tempoMap);
  assert.throws(()=>materializeProgressionProposal({...ctx,settings:{...ctx.settings,neckPosition:3}},request),/intussen gewijzigd/);
  assert.throws(()=>materializeProgressionProposal(ctx,{...request,choices:[{id:group.id,frets:[0,0,0,0,0,0]}]}),/behoort niet tot de gekozen akkoord/);
});

test('a chosen shape replaces melody at all matching chord occurrences and is actually played',()=>{
  const score=fixture(['Am','F','Am']);
  score.parts[0].notes=[
    {eventId:'first-am',beat:0,duration:1,midi:64,string:1,fret:0},
    {eventId:'outside',beat:4,duration:1,midi:64,string:1,fret:0},
    ...tuning.map((midi,index)=>({eventId:`last-am-${index}`,beat:8,duration:4,midi,string:6-index,fret:0})),
  ];
  const ctx=context(score,{startBeat:0,endBeat:4});
  const options={neckPosition:8,family:'shell'};
  const group=arrangementGripGroups(ctx)[0],choice=arrangementGripSuggestions(ctx,group,options).candidates[0];
  assert.ok(choice);
  const result=materializeProgressionProposal(ctx,namedGripRequest(ctx,[{id:group.id,frets:choice.frets}],options));
  const guitar=arrangeScore(result.score,result.partId,result.settings).part;
  assert.deepEqual(guitar.notes.filter(note=>note.harmonyRole!=='accompaniment').map(note=>note.eventId),['outside']);
  for(const beat of [0,8])assert.deepEqual(tuning.map((_,i)=>guitar.notes.find(note=>note.beat===beat&&note.string===6-i)?.fret??null),choice.frets);
  assert.deepEqual(result.score.parts[1],score.parts[1]);
  assert.deepEqual(result.score.parts[0].chords.map(chord=>chord.authoredGrip?.frets),[choice.frets,undefined,choice.frets]);
  assert.equal(result.settings.chordGripDisplay,'inline');
  assert.deepEqual(chordOverview(result.score.parts[0]).find(item=>item.symbol==='Am').frets,choice.frets);
});

test('existing contiguous measure scope, exact rational cards, source and form are preserved',()=>{
  const score=fixture(),ctx=context(score),session=createProgressionSession(ctx),before=structuredClone(score);
  assert.equal(session.model.bars.length,2);assert.equal(validateProgressionModel(session,session.model).valid,true);
  let model=editProgressionModel(session,session.model,{type:'split',bar:0,chord:0});
  model=editProgressionModel(session,model,{type:'symbol',bar:0,chord:1,value:'C7#9'});
  const plan=proposeProgressions(session,'cards',{model,preserveMelody:true});assert.ok(plan.candidates.length,plan.rejected.map(r=>r.reason).join(';'));
  const result=materializeProgressionProposal(ctx,plan.candidates[0].request);
  assert.equal(result.score.parts[0].chords.find(c=>c.beat===2).symbol,'C7#9');
  assert.deepEqual(result.score.measures,score.measures);assert.deepEqual(result.score.tempoMap,score.tempoMap);assert.deepEqual(result.score.parts[1].notes,score.parts[1].notes);
  assert.deepEqual(score,before);assert.deepEqual(result.score.noteCompositionEdits.originalPart,score.parts[0]);
  const chordMusic=c=>({symbol:c.symbol,beat:c.beat,duration:c.duration});assert.deepEqual(result.score.parts[0].chords.filter(c=>c.beat>=8).map(chordMusic),score.parts[0].chords.filter(c=>c.beat>=8).map(chordMusic));
  assert.doesNotThrow(()=>verifyScore(result.score));assert.deepEqual(parseProject(projectBytes(result.score,'g',result.settings,{})).score,result.score);
});

test('rational duration validity, pickup and mixed meter scope reject silent timing changes',()=>{
  const score=fixture(['C','G']);score.measures[0].length=1;score.measures[1].start=1;score.parts[0].chords[0].duration=1;score.parts[0].chords[1].beat=1;
  const session=createProgressionSession(context(score,{startBeat:0,endBeat:5}));assert.equal(progressionTimeline(session,session.model)[0].duration,1);
  const invalid=editProgressionModel(session,session.model,{type:'duration',bar:0,chord:0,value:'half'});assert.equal(validateProgressionModel(session,invalid).valid,false);
  assert.throws(()=>editProgressionModel(session,session.model,{type:'move-bar',from:0,to:1}),/dezelfde tijdsruimte/);
  assert.throws(()=>createProgressionSession(context(score,{startBeat:.5,endBeat:5})),/volledige/);
});

test('dragging bar harmony and chord cards changes only harmonic content, with undoable immutable models',()=>{
  const session=createProgressionSession(context(fixture())),original=structuredClone(session.model);
  const moved=editProgressionModel(session,session.model,{type:'move-bar',from:1,to:0});
  assert.equal(moved.bars[0].chords[0].symbol,'Am');assert.equal(moved.bars[0].sourceMeasureIndex,0);assert.deepEqual(session.model,original);
  const split=editProgressionModel(session,moved,{type:'split',bar:0,chord:0});assert.deepEqual(split.bars[0].chords.map(c=>c.duration),[[2,1],[2,1]]);
  const removed=editProgressionModel(session,split,{type:'remove',bar:0,chord:0});assert.deepEqual(removed.bars[0].chords[0].duration,[4,1]);
});

test('voice leading preserves chord pitch identities, preview rows equal committed playable frets',()=>{
  const ctx=context(fixture()),session=createProgressionSession(ctx),plan=proposeProgressions(session,'voice-leading');
  assert.ok(plan.candidates.length);const chosen=plan.candidates.at(-1),result=materializeProgressionProposal(ctx,chosen.request);
  for(const row of chosen.rows){const actual=result.score.parts[0].notes.filter(n=>n.beat===row.beat);const frets=tuning.map((_,i)=>actual.find(n=>n.string===6-i)?.fret??null);assert.deepEqual(frets,row.frets);}
  assert.deepEqual(result.score.parts[0].chords.filter(c=>c.beat<8).map(c=>c.symbol),['C','Am']);
});

test('applying Cards replaces compatible and incompatible melody throughout the loaded passage',()=>{
  const score=fixture(['C','C','G7']);
  score.parts[0].notes=[
    {eventId:'held',midi:64,string:1,fret:0,beat:7,duration:2,voice:'1'},
    {eventId:'compatible',midi:57,string:3,fret:2,beat:1,duration:1,voice:'1'},
    {eventId:'next',midi:76,string:1,fret:12,beat:5,duration:2,voice:'1'},
    {eventId:'later',midi:72,string:1,fret:8,beat:10,duration:1,voice:'1'},
  ];
  const ctx=context(score),session=createProgressionSession(ctx),model=editProgressionModel(session,session.model,{type:'symbol',bar:0,chord:0,value:'Dm'});
  const plan=proposeProgressions(session,'cards',{model}),chosen=plan.candidates[0];assert.ok(chosen,plan.rejected.map(row=>row.reason).join(' '));
  assert.deepEqual(chosen.timeline.map(chord=>[chord.beat,chord.symbol]),[[0,'Dm'],[4,'C']]);
  assert.ok(progressionGripOptions(session,model,{},model.bars[0].chords[0].id).candidates.length);
  const result=materializeProgressionProposal(ctx,chosen.request),part=result.score.parts[0];
  assert.equal(part.chords[0].symbol,'Dm');
  assert.deepEqual(part.notes.filter(n=>n.harmonyRole!=='accompaniment').map(n=>[n.sourceEventId??n.eventId,n.beat,n.duration]),[['held',8,1],['later',10,1]]);
  for(const beat of [0,4])assert.ok(part.notes.some(n=>n.beat===beat&&n.harmonyRole==='accompaniment'));
  assert.deepEqual(result.score.parts[1],score.parts[1]);
  assert.deepEqual(materializeProgressionProposal(ctx,plan.original.request).score,score);
});

test('card and whole-part grip edits do not bake a filtered view into the authored notes',()=>{
  const score=fixture(['C7','F','C7']);
  delete score.tempoMap;
  delete score.mode;
  score.parts.push({id:'brass',name:'Trombone',instrument:'other',program:57,independent:true,measures:structuredClone(score.measures),notes:[],chords:[]});
  score.parts[0].notes=[
    {eventId:'first',midi:67,string:1,fret:3,beat:0,duration:1,voice:'1'},
    {eventId:'outside-low',midi:61,string:2,fret:2,beat:4,duration:1,voice:'2'},
    {eventId:'outside-high',midi:64,string:1,fret:0,beat:4,duration:1,voice:'1'},
    {eventId:'last',midi:67,string:1,fret:3,beat:8,duration:1,voice:'1'},
  ];
  for(const mode of ['melody','accompaniment']){
    const ctx=context(score,{startBeat:0,endBeat:4},{mode}),session=createProgressionSession(ctx);
    assert.equal(ctx.edited.part.notes.some(n=>n.eventId==='outside-low'),false);
    const model=editProgressionModel(session,session.model,{type:'split',bar:0,chord:0});
    const plan=proposeProgressions(session,'cards',{model}),chosen=plan.candidates[0];assert.ok(chosen,plan.rejected.map(row=>row.reason).join(' '));
    const card=materializeProgressionProposal(ctx,chosen.request),group=arrangementGripGroups(ctx)[0],frets=[null,3,2,3,null,null];
    const grips=materializeProgressionProposal(ctx,namedGripRequest(ctx,[{id:group.id,frets,custom:true}],{}));
    assert.ok(grips.score.parts[0].notes.some(n=>n.harmonyRole==='accompaniment'));
    const remainingLead=result=>result.score.parts[0].notes.filter(n=>n.harmonyRole!=='accompaniment').map(n=>n.eventId).sort();
    assert.deepEqual(remainingLead(card),['last','outside-high','outside-low']);
    assert.deepEqual(remainingLead(grips),['outside-high','outside-low']);
    for(const result of [card,grips]){
      assert.deepEqual(result.score.parts.slice(1),score.parts.slice(1));
      assert.equal(result.score.parts[0].independent,undefined);
    }
    const afterGrip=context(grips.score,ctx.range,grips.settings),afterSession=createProgressionSession(afterGrip);
    const changed=editProgressionModel(afterSession,afterSession.model,{type:'symbol',bar:0,chord:0,value:'Dm'});
    const next=proposeProgressions(afterSession,'cards',{model:changed}).candidates[0];assert.ok(next);
    assert.deepEqual(next.material.score.parts.slice(1),score.parts.slice(1));
  }
});

test('replacing a chord detaches the overbindings to removed notes and retains unrelated ties',()=>{
  const score=fixture(['C','F','Am']);
  score.parts[0].notes=[
    {eventId:'valid-start',midi:64,beat:0,duration:1,string:1,fret:0,tieStart:true},
    {eventId:'valid-end',midi:64,beat:1,duration:1,string:1,fret:0,tieEnd:true},
    {eventId:'before',midi:64,beat:3,duration:1,string:1,fret:0,tieStart:true},
    {eventId:'replaced-in',midi:64,beat:4,duration:1,string:1,fret:0,tieEnd:true},
    {eventId:'replaced-out',midi:69,beat:7,duration:1,string:1,fret:5,tieStart:true},
    {eventId:'after',midi:69,beat:8,duration:1,string:1,fret:5,tieEnd:true},
  ];
  const ctx=context(score,{startBeat:4,endBeat:8}),session=createProgressionSession(ctx);
  const model=editProgressionModel(session,session.model,{type:'symbol',bar:0,chord:0,value:'B'});
  const chosen=proposeProgressions(session,'cards',{model}).candidates[0];assert.ok(chosen);
  const result=materializeProgressionProposal(ctx,chosen.request);
  const lead=result.score.parts[0].notes.filter(note=>note.harmonyRole!=='accompaniment');
  assert.deepEqual(lead.map(note=>[note.eventId,note.tieStart??false,note.tieEnd??false]),[
    ['valid-start',true,false],['valid-end',false,true],['before',false,false],['after',false,false],
  ]);
});

test('full-party Cards applies a complete 110-measure route when any cards are edited',()=>{
  const score=fixture(Array(110).fill('C'));
  const melody={eventId:'melody',beat:200,duration:4,midi:64,string:1,fret:0};
  score.parts[0].notes=[melody];
  const ctx={...context(score,{startBeat:0,endBeat:440}),wholePart:true},session=createProgressionSession(ctx);
  assert.equal(session.model.bars.length,110);
  assert.deepEqual(proposeProgressions(session,'cards').candidates,[]);
  let model=editProgressionModel(session,session.model,{type:'symbol',bar:0,chord:0,value:'F'});
  model=editProgressionModel(session,model,{type:'symbol',bar:109,chord:0,value:'Dm'});
  const chosen=proposeProgressions(session,'cards',{model}).candidates[0];assert.ok(chosen);
  assert.deepEqual(chosen.timeline.map(chord=>chord.beat),score.measures.map(bar=>bar.start));
  const applied=materializeProgressionProposal(ctx,chosen.request).score;
  assert.deepEqual(applied.parts[0].chords.map(chord=>chord.symbol),['F',...Array(108).fill('C'),'Dm']);
  assert.ok(applied.parts[0].notes.every(note=>note.harmonyRole==='accompaniment'));
  assert.ok(applied.parts[0].notes.some(note=>note.beat===melody.beat));
  assert.deepEqual(applied.parts[1],score.parts[1]);
});

test('repartitioning keeps chord changes and applying quarter notes replaces held melody with each new attack',()=>{
  const score=fixture(['C','F']);
  score.parts[0].chords=[{beat:0,duration:2,symbol:'C'},{beat:2,duration:2,symbol:'F'},{beat:4,duration:4,symbol:'F'}];
  score.parts[0].notes=tuning.map((midi,index)=>({eventId:`held-${index}`,beat:0,duration:2,midi,string:6-index,fret:0,voice:'1'}));
  const ctx=context(score,{startBeat:0,endBeat:8}),session=createProgressionSession(ctx);
  const quarter=editProgressionModel(session,session.model,{type:'divide',bars:[0,1],value:'quarter'});
  const plan=proposeProgressions(session,'cards',{model:quarter}),chosen=plan.candidates[0];assert.ok(chosen,plan.rejected.map(item=>item.reason).join(' '));
  assert.ok(chosen.material.score.parts[0].notes.every(note=>note.harmonyRole==='accompaniment'&&note.duration===1));
  assert.deepEqual([...new Set(chosen.material.score.parts[0].notes.map(note=>note.beat))],[0,1,2,3,4,5,6,7]);
  const whole=editProgressionModel(session,quarter,{type:'divide',bars:[0,1],value:'whole'});
  assert.deepEqual(progressionTimeline(session,whole).map(chord=>[chord.beat,chord.duration,chord.symbol]),[[0,2,'C'],[2,2,'F'],[4,4,'F']]);
});

test('N.C. is genuinely silent and not a C-major fallback; original is a true no-op',()=>{
  const ctx=context(fixture()),session=createProgressionSession(ctx),model=editProgressionModel(session,session.model,{type:'symbol',bar:0,chord:0,value:'N.C.'});
  const plan=proposeProgressions(session,'cards',{model}),result=materializeProgressionProposal(ctx,plan.candidates[0].request);
  assert.equal(result.score.parts[0].notes.some(n=>n.beat<4),false);assert.equal(result.score.parts[0].chords[0].symbol,'N.C.');
  assert.deepEqual(materializeProgressionProposal(ctx,plan.original.request),{score:ctx.source,settings:ctx.settings,partId:'g',label:'Geen wijziging',changed:false});
});

test('stale source, malformed duration, ambiguous and unknown new chords cannot commit',()=>{
  const ctx=context(fixture()),session=createProgressionSession(ctx),plan=proposeProgressions(session,'cards');const stale=structuredClone(ctx);stale.source.tempo=123;
  assert.throws(()=>materializeProgressionProposal(stale,plan.candidates[0].request),/intussen gewijzigd/);
  for(const symbol of ['H??','C7alt']){const model=editProgressionModel(session,session.model,{type:'symbol',bar:0,chord:0,value:symbol});assert.equal(proposeProgressions(session,'cards',{model}).candidates.length,0);}
  assert.throws(()=>editProgressionModel(session,session.model,{type:'duration',bar:0,chord:0,value:'-1'}));
});

test('ii–V prepares an unchanged existing target within the original duration',()=>{
  const ctx=context(fixture(['C','F','G7']),{startBeat:0,endBeat:8}),session=createProgressionSession(ctx),plan=proposeProgressions(session,'dominants');
  const route=plan.candidates.find(c=>c.id==='ii-v-0');assert.ok(route,plan.rejected.map(r=>r.reason).join(';'));
  assert.deepEqual(route.timeline.map(c=>[c.symbol,c.beat,c.duration]),[['Gm7',0,2],['C7',2,2],['F',4,4]]);
  assert.equal(materializeProgressionProposal(ctx,route.request).score.measures.length,3);
});

test('common-tone and pedal choices are conditional, with an explicit unchanged alternative',()=>{
  const ctx=context(fixture(['C','Am'])),session=createProgressionSession(ctx),pedal=proposeProgressions(session,'pedal');
  assert.ok(pedal.candidates.some(c=>c.timeline.every(ch=>ch.symbol.endsWith('/E'))));
  const none=proposeProgressions(createProgressionSession(context(fixture(['C','F#']))),'pedal');assert.equal(none.candidates.length,0);assert.match(none.rejected[0].reason,/delen geen toon/);assert.equal(none.original.enabled,true);
});

test('rhythm rearticulation and anticipation preserve every measure boundary and total duration',()=>{
  const ctx=context(fixture()),session=createProgressionSession(ctx),plan=proposeProgressions(session,'rhythm');
  const eighth=plan.candidates.find(c=>c.id==='pulse-0.5');assert.ok(eighth);assert.equal(eighth.timeline.length,16);assert.equal(eighth.timeline.at(-1).beat+eighth.timeline.at(-1).duration,8);
  assert.deepEqual(materializeProgressionProposal(ctx,eighth.request).score.measures,ctx.source.measures);
});

test('real Dans les rues d’Antibes source section can be kept, rhythmically divided and exported as a valid project',async()=>{
  const score=JSON.parse(await readFile(new URL('./fixtures/dans-source-score.json',import.meta.url),'utf8'));const part=score.parts.find(p=>p.chords?.length);assert.ok(part);
  const settings=createArrangementOptions(score,part.id,{mode:'original'}),edited=arrangeScore(score,part.id,settings),range={startBeat:score.measures[0].start,endBeat:score.measures[1].start+score.measures[1].length},ctx={source:score,settings,edited,partId:part.id,range};
  const session=createProgressionSession(ctx),plan=proposeProgressions(session,'rhythm',{preserveMelody:false});assert.ok(plan.candidates.length,plan.rejected.map(c=>c.reason).join(';'));
  const result=materializeProgressionProposal(ctx,plan.candidates[0].request);assert.deepEqual(result.score.measures,score.measures);assert.deepEqual(result.score.origin,score.origin);assert.doesNotThrow(()=>verifyScore(result.score));assert.deepEqual(parseProject(projectBytes(result.score,part.id,result.settings,{})).score,result.score);
});

test('MusicXML and MIDI carry the same full proposed pitches, times and concrete guitar positions',async()=>{
  const ctx=context(fixture()),session=createProgressionSession(ctx),plan=proposeProgressions(session,'dominants'),chosen=plan.candidates[0],result=materializeProgressionProposal(ctx,chosen.request);
  const part=result.score.parts.find(p=>p.id==='g'),single={...result.score,parts:[part]};
  const xml=await parseMusicXml(new TextDecoder().decode(scoreToXml(single))),midi=await parseMidi(scoreToMidi(single));
  const events=notes=>notes.map(n=>[n.beat,n.duration,n.midi]).sort((a,b)=>a[0]-b[0]||a[2]-b[2]);assert.deepEqual(events(xml.parts[0].notes),events(part.notes));assert.deepEqual(events(midi.parts[0].notes),events(part.notes));
  assert.deepEqual(xml.parts[0].notes.map(n=>[n.beat,n.midi,n.string,n.fret]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]),part.notes.map(n=>[n.beat,n.midi,n.string,n.fret]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]));
});

test('a harmony carried across the section restores its suffix and held source notes outside it',()=>{
  const score=fixture(['C','C','C']);score.parts[0].chords=[{beat:0,duration:12,symbol:'C'}];score.parts[0].notes=[{beat:0,duration:12,midi:48,string:5,fret:3,harmonyRole:'accompaniment'}];
  const ctx=context(score,{startBeat:4,endBeat:8}),session=createProgressionSession(ctx),model=editProgressionModel(session,session.model,{type:'symbol',bar:0,chord:0,value:'Am'}),chosen=proposeProgressions(session,'cards',{model}).candidates[0];assert.ok(chosen);
  const result=materializeProgressionProposal(ctx,chosen.request),part=result.score.parts[0];assert.deepEqual(part.chords.map(c=>[c.beat,c.duration,c.symbol]),[[0,4,'C'],[4,4,'Am'],[8,4,'C']]);
  assert.deepEqual(part.notes.filter(n=>n.beat===0||n.beat===8).map(n=>[n.beat,n.duration,n.midi]),[[0,4,48],[8,4,48]]);assert.deepEqual(score.parts[0].notes[0].duration,12);
});

test('chosen bass line is materialized only after acceptance and is reproducible for atomic undo/redo',()=>{
  const ctx=context(fixture(['Bb','G','C']),{startBeat:0,endBeat:8}),source=structuredClone(ctx.source),session=createProgressionSession(ctx),plan=proposeProgressions(session,'walkdowns',{preserveMelody:false,connectionKind:'walkdown'});assert.ok(plan.candidates.length,plan.rejected.map(c=>c.reason).join(';'));
  assert.deepEqual(ctx.source,source);const chosen=plan.candidates[0],result=materializeProgressionProposal(ctx,chosen.request);assert.deepEqual(notesMusic(result.score.parts[0]),notesMusic(chosen.material.score.parts[0]));
  const undoStack=[structuredClone({score:ctx.source,settings:ctx.settings})];let active={score:result.score,settings:result.settings};const redo=structuredClone(active);active=undoStack.pop();assert.deepEqual(active.score,source);active=redo;assert.deepEqual(active.score,result.score);
  assert.ok(result.score.parts[0].notes.every(n=>n.beat>=0&&n.beat+n.duration<=8));assert.deepEqual(ctx.source,source);
});

test('fixed bass is the same actual MIDI pitch in each whole-route grip; diminished targets are not tonicized',()=>{
  const session=createProgressionSession(context(fixture(['C','Am']))),plan=proposeProgressions(session,'pedal');assert.ok(plan.candidates.length);
  for(const c of plan.candidates){const basses=c.timeline.map(ch=>Math.min(...c.notes.filter(n=>n.beat===ch.beat).map(n=>n.midi)));assert.equal(new Set(basses).size,1);assert.equal(basses[0],c.pedalMidi);}
  const dim=proposeProgressions(createProgressionSession(context(fixture(['C','Bdim']))),'dominants');assert.equal(dim.candidates.length,0);
});

test('non-guitar parts never silently receive a default six-string guitar accompaniment',()=>{
  const score=fixture(['C','G']);score.parts[0].instrument='other';delete score.parts[0].tuning;
  const session=createProgressionSession(context(score)),plan=proposeProgressions(session,'cards');assert.equal(plan.candidates.length,0);assert.match(plan.rejected[0].reason,/zessnarige gitaar/);assert.equal(plan.original.enabled,true);
});

test('explicit shell and power profiles explain omissions without inventing sevenths or erasing extended chord character',()=>{
  const shell=proposeProgressions(createProgressionSession(context(fixture(['C7','F7']))),'cards',{family:'shell'});assert.ok(shell.candidates.length,shell.rejected.map(c=>c.reason).join(';'));
  const first=shell.candidates[0],pcs=new Set(first.notes.filter(n=>n.beat===0).map(n=>n.midi%12));assert.deepEqual([...pcs].sort((a,b)=>a-b),[0,4,10]);assert.match(first.explanation,/5 niet in de gitaar/);
  const power=proposeProgressions(createProgressionSession(context(fixture(['C','Am']))),'cards',{family:'power'});assert.ok(power.candidates.length);assert.deepEqual([...new Set(power.candidates[0].notes.filter(n=>n.beat===0).map(n=>n.midi%12))].sort((a,b)=>a-b),[0,7]);assert.match(power.candidates[0].explanation,/3 niet in de gitaar/);
  const alternative=proposeProgressions(createProgressionSession(context(fixture(['C7','F7']))),'cards',{family:'power'}).candidates[0];
  assert.ok(alternative.notices.some(notice=>/Andere greepstijl.*C7.*F7/.test(notice)));
  const pitches=beat=>new Set(alternative.notes.filter(n=>n.beat===beat).map(n=>n.midi%12));
  assert.ok([0,4,10].every(pc=>pitches(0).has(pc)));
  assert.ok([3,5,9].every(pc=>pitches(4).has(pc)));
});

test('a chosen or manually entered shell grip near fret eight survives preview, apply and save',()=>{
  const ctx=context(fixture(['C7','F7'])),session=createProgressionSession(ctx),options={family:'shell',neckPosition:8,bassMode:'root'};
  const first=session.model.bars[0].chords[0],smart=proposeProgressions(session,'cards',{...options,gripMode:'smart'}).candidates[0];
  const choices=progressionGripOptions(session,session.model,options,first.id).candidates;
  const alternative=choices.find(grip=>JSON.stringify(grip.frets)!==JSON.stringify(smart.rows[0].frets));
  assert.ok(alternative);
  assert.ok(alternative.frets.some(fret=>Math.abs(fret-8)<=2&&fret>0));
  const model=editProgressionModel(session,session.model,{type:'grip',bar:0,chord:0,value:alternative.frets});
  for(const gripMode of ['suggest','manual']){
    const plan=proposeProgressions(session,'cards',{...options,gripMode,model});
    assert.ok(plan.candidates.length,plan.rejected[0]?.reason);
    const result=materializeProgressionProposal(ctx,plan.candidates[0].request);
    const reloaded=parseProject(projectBytes(result.score,'g',result.settings,{})).score;
    const played=reloaded.parts[0].notes.filter(note=>note.beat===0);
    assert.deepEqual(tuning.map((_,i)=>played.find(note=>note.string===6-i)?.fret??null),alternative.frets);
  }
  assert.deepEqual(proposeProgressions(session,'cards',{...options,gripMode:'smart',model}).candidates[0].rows[0].frets,smart.rows[0].frets);
  const refreshed=editProgressionModel(session,model,{type:'symbol',bar:0,chord:0,value:'D7'});
  assert.equal(refreshed.bars[0].chords[0].gripFrets,undefined);
});

test('the actual selected-measure key overrides stale global ribbon context; legacy Am is normalized',()=>{
  const score=fixture(['C','G','D7']);score.measures[1].key='G';
  const ctx={...context(score,{startBeat:4,endBeat:8}),key:'C',mode:'major'},session=createProgressionSession(ctx);assert.equal(session.key,'G');
  const plan=proposeProgressions(session,'substitutions');assert.ok(plan.candidates.length);assert.ok(plan.candidates.every(c=>['Bm','Em'].includes(c.timeline[0].symbol)),plan.candidates.map(c=>c.timeline[0].symbol).join(','));
  const minor=fixture(['Am','Dm']);minor.key='Am';const legacy={source:minor,edited:{score:minor,part:minor.parts[0]},partId:'g',settings:{mode:'original'},range:{startBeat:0,endBeat:8}},ms=createProgressionSession(legacy);assert.equal(ms.key,'A');assert.equal(ms.mode,'minor');assert.doesNotThrow(()=>proposeProgressions(ms,'substitutions'));
  const unknown=fixture(['C','F']);delete unknown.key;const us=createProgressionSession({source:unknown,edited:{score:unknown,part:unknown.parts[0]},partId:'g',settings:{},range:{startBeat:0,endBeat:8}});assert.equal(us.key,null);assert.equal(proposeProgressions(us,'substitutions').candidates.length,0);
});

test('a new grip keeps the previously configured grip on another chord through save and reopen',()=>{
  const oldFrets=[null,3,2,0,1,null],options={neckPosition:8,family:'shell'};
  for(const [mode,pending] of [['original',false],['original',true],['accompaniment',false],['combined',false]])for(const draft of [false,true]){
    const score=fixture(['C','Am','F','G7']);
    score.parts[0].notes=[{eventId:'lead',beat:0,duration:4,midi:64,string:1,fret:0}];
    if(pending)Object.assign(score.parts[0].chords[0],{duration:2,strummingMaterialized:false});
    const ctx=context(score,{startBeat:4,endBeat:8},{mode,voicingOverrides:[{beat:0,frets:oldFrets}]});
    const session=createProgressionSession(ctx);
    const model=draft?editProgressionModel(session,session.model,{type:'symbol',bar:0,chord:0,value:'Dm'}):session.model;
    const [group]=arrangementCardGripGroups(session,model);
    const [choice]=arrangementGripSuggestions(session.context,group,options).candidates;
    const passage=draft?proposeProgressions(session,'cards',{model}).candidates[0].request:undefined;
    const result=materializeProgressionProposal(ctx,{...namedGripRequest(ctx,[{id:group.id,frets:choice.frets}],options),cardMeasures:[0],passage});
    const reopened=parseProject(projectBytes(result.score,result.partId,result.settings,{}));
    const part=arrangeScore(reopened.score,reopened.partId,reopened.settings).part;
    assert.deepEqual(part.chords[0].authoredGrip.frets,oldFrets,mode);
    assert.deepEqual(notesMusic(part).filter(note=>note.beat===0),notesMusic(ctx.edited.part).filter(note=>note.beat===0),mode);
    assert.deepEqual(part.chords[1].authoredGrip.frets,choice.frets,mode);
    assert.deepEqual(result.score.parts[1],score.parts[1]);
  }
});
