import test from 'node:test';
import assert from 'node:assert/strict';
import {materializeHarmonyEdit} from '../src/harmony-material.mjs';
import {arrangeScore,createArrangementOptions} from '../src/arrangement.mjs';
import {verifyScore,parseProject,projectBytes} from '../src/project.mjs';
import {planHarmonyConnections} from '../src/harmony-connections.mjs';
import {parseHarmonyChord} from '../src/harmony-theory.mjs';
import {effectiveChordPreferences} from '../src/harmony-preferences.mjs';
import {harmonyContext} from '../src/harmony-session.mjs';

const tuning=[40,45,50,55,59,64];
const fixture=()=>({title:'Exacte harmoniebewerking',key:'C',mode:'major',tempo:96,tempoMap:[{beat:0,bpm:96}],origin:{format:'PDF',filename:'echte-bron.pdf',sourceSha256:'a'.repeat(64)},recognition:{sourceVerified:true,engine:'fixture'},
  measures:[0,4,8].map((start,i)=>({start,length:4,numerator:4,denominator:4,label:String(i+1),sourcePage:1})),parts:[
    {id:'g',name:'Gitaar',instrument:'guitar',key:'C',tuning:[...tuning],capo:0,notes:[
      {midi:60,beat:0,duration:1,string:2,fret:1,voice:'1',spelling:{step:'C',alter:0,octave:4},expression:{dynamic:'p',grace:{midi:62,placement:'before',slash:true}},payload:{sourceIndex:0}},
      {midi:64,beat:2,duration:1,string:1,fret:0,voice:'1',payload:{sourceIndex:1}},
      {midi:67,beat:8,duration:1,string:1,fret:3,voice:'1',payload:{sourceIndex:2}}],chords:[{symbol:'C/E',beat:0,duration:4,printed:'keep'},{symbol:'G7',beat:4,duration:4},{symbol:'C',beat:8,duration:4}]},
    {id:'b',name:'Tweede partij',instrument:'guitar',notes:[{midi:50,beat:0,duration:4}],chords:[]}]});
const setup=(score,patch={})=>{const settings=createArrangementOptions(score,'g',{mode:'original',...patch});return {source:score,partId:'g',edited:arrangeScore(score,'g',settings),settings};};
const material=(state,request)=>materializeHarmonyEdit({...state,request});
const music=notes=>notes.map(n=>({midi:n.midi,beat:n.beat,duration:n.duration,string:n.string,fret:n.fret,expression:n.expression,voice:n.voice,payload:n.payload}));
const save=result=>parseProject(projectBytes(result.score,'g',result.settings,{}));

test('exact refingering edits only selected physical positions and preserves source, events, time and expression',()=>{
  const source=fixture(),sourceBefore=structuredClone(source),state=setup(source),before=music(state.edited.part.notes),chosen=state.edited.part.notes[0];
  const result=material(state,{kind:'refinger',notes:[chosen],positions:[{midi:60,string:3,fret:5}]});
  const part=result.score.parts[0];assert.equal(part.notes[0].string,3);assert.equal(part.notes[0].fret,5);
  assert.equal(part.notes[0].midi,60);assert.equal(part.notes[0].beat,0);assert.equal(part.notes[0].duration,1);assert.deepEqual(part.notes[0].expression,chosen.expression);
  assert.deepEqual(music(part.notes.slice(1)),before.slice(1));assert.deepEqual(music(state.edited.part.notes),before);assert.deepEqual(source,sourceBefore);
  assert.deepEqual(result.score.parts[1].notes,source.parts[1].notes);assert.equal(result.score.parts[1].key,'C');
  assert.deepEqual(result.score.origin,source.origin);assert.deepEqual(result.score.recognition,source.recognition);
  assert.deepEqual(result.score.noteCompositionEdits.originalPart,source.parts[0]);assert.equal(result.score.noteCompositionEdits.operations[0].type,'harmony-refinger');
  assert.deepEqual(result.score.noteCompositionEdits.operations[0].measures,[0]);assert.equal(result.score.noteCompositionEdits.operations[0].parameters.positions[0].fret,5);
  assert.ok(part.notes.every(n=>n.eventId&&n.editId===undefined&&n.role===undefined));
  assert.deepEqual(save(result).score,result.score);assert.doesNotThrow(()=>verifyScore(result.score));
});

test('rendered transposition and expression overrides are baked once while layout and preferences survive',()=>{
  const source=fixture(),state=setup(source,{targetKey:'D',noteOverrides:[{id:'source:0',shift:1}],expressionOverrides:[{id:'source:0',expression:{dynamic:'f'}}],
    titleSize:135,harmonyOverrides:[{startBeat:0,endBeat:0,family:'shell'}],voicingOverrides:[{beat:0,frets:[null,3,2,0,1,0]}],walkdownChoices:[{id:'old',action:'skip'}]});
  const chosen=state.edited.part.notes[0];assert.equal(chosen.midi,63);
  const result=material(state,{kind:'refinger',notes:[chosen],positions:[{midi:63,string:3,fret:8}]}),again=arrangeScore(result.score,'g',result.settings);
  assert.equal(again.part.notes[0].midi,63);assert.equal(again.part.notes[0].expression.dynamic,'f');assert.equal(again.part.notes[0].fret,8);
  assert.deepEqual(result.settings.noteOverrides,[]);assert.deepEqual(result.settings.expressionOverrides,[]);assert.deepEqual(result.settings.voicingOverrides,[]);assert.deepEqual(result.settings.walkdownChoices,[]);
  assert.deepEqual(result.settings.harmonyOverrides,state.settings.harmonyOverrides);assert.equal(result.settings.titleSize,135);
  assert.equal(result.settings.targetKey,'D');assert.equal(result.settings.mode,'original');assert.equal(result.settings.tuning,'source');
});

test('unisons remain separate identified events and new simultaneous string conflicts fail atomically',()=>{
  const source=fixture();source.parts[0].notes=[{midi:60,beat:0,duration:2,string:2,fret:1,voice:'1',expression:{dynamic:'p'}},{midi:60,beat:0,duration:2,string:3,fret:5,voice:'2',expression:{dynamic:'f'}}];
  const state=setup(source),[a,b]=state.edited.part.notes;
  const swapped=material(state,{kind:'refinger',notes:[a,b],positions:[{midi:60,string:3,fret:5,eventId:a.editId},{midi:60,string:2,fret:1,eventId:b.editId}]});
  assert.equal(swapped.score.parts[0].notes.length,2);assert.equal(new Set(swapped.score.parts[0].notes.map(n=>n.eventId)).size,2);
  assert.equal(swapped.score.parts[0].notes[0].voice,'1');assert.equal(swapped.score.parts[0].notes[0].expression.dynamic,'p');
  assert.throws(()=>material(state,{kind:'refinger',notes:[a],positions:[{midi:60,string:3,fret:5}]}),/tegelijk/);
  assert.equal(a.string,2);assert.equal(b.string,3);
});

const bassFixture=()=>{
  const source=fixture();source.parts[0].notes=[
    {midi:48,beat:0,duration:4,string:5,fret:3,role:'accompaniment',voice:'2'},
    {midi:52,beat:0,duration:8,string:4,fret:2,role:'accompaniment',voice:'2',expression:{dynamic:'mp'}},
    {midi:55,beat:0,duration:8,string:3,fret:0,role:'accompaniment',voice:'2'},
    {midi:60,beat:0,duration:8,string:2,fret:1,role:'melody',voice:'1',expression:{dynamic:'f'}},
    {midi:45,beat:4,duration:4,string:5,fret:0,role:'accompaniment',voice:'2'},
    {midi:65,beat:8,duration:4,string:1,fret:1,role:'melody',voice:'1'}];
  source.parts[0].chords=[{symbol:'C',beat:0,duration:4},{symbol:'Am',beat:4,duration:4},{symbol:'F',beat:8,duration:4}];return source;
};

test('bass-only connection replaces the bass while upper accompaniment and source melody retain their full durations',()=>{
  const source=bassFixture(),state=setup(source),before=structuredClone(source);
  const rows=planHarmonyConnections({chords:state.edited.part.chords.slice(0,2),notes:state.edited.part.notes,endBeat:8,division:1});
  const candidate=rows.candidates.find(c=>c.notes.map(n=>n.midi).join(',')==='48,47,46,45');assert.ok(candidate);
  const result=material(state,{kind:'connection',candidate,preserveMelody:true}),part=result.score.parts[0];
  assert.ok(part.notes.some(n=>n.midi===52&&n.beat===0&&n.duration===8&&n.expression.dynamic==='mp'));
  assert.ok(part.notes.some(n=>n.midi===55&&n.beat===0&&n.duration===8));
  assert.ok(part.notes.some(n=>n.midi===60&&n.beat===0&&n.duration===8&&n.harmonyRole==='melody'));
  assert.deepEqual(part.notes.filter(n=>n.beat>=8).map(n=>[n.midi,n.beat,n.duration]),[[65,8,4]]);
  assert.deepEqual(part.chords.map(c=>[c.symbol,c.beat,c.duration]),source.parts[0].chords.map(c=>[c.symbol,c.beat,c.duration]));
  assert.equal(part.notes.filter(n=>n.harmonyRole==='accompaniment'&&n.midi===48).length,1);
  assert.equal(result.score.measures.length,3);assert.deepEqual(source,before);assert.doesNotThrow(()=>save(result));
});

test('a local replacement clips only eligible bass tails, not the held upper voice or any measure',()=>{
  const source=bassFixture();source.parts[0].notes[0].duration=8;source.parts[0].notes=source.parts[0].notes.filter(n=>n.midi!==45);
  const state=setup(source),candidate={id:'local-bass',newHarmony:false,range:{startBeat:2,endBeat:4},replaceBassRange:{startBeat:2,endBeat:4},notes:[{midi:47,beat:2,duration:2,string:5,fret:2}]};
  const result=material(state,{kind:'connection',candidate,preserveMelody:true}),part=result.score.parts[0];
  assert.deepEqual(part.notes.filter(n=>n.midi===48).map(n=>[n.beat,n.duration]),[[0,2],[4,4]]);
  assert.ok(part.notes.some(n=>n.midi===52&&n.beat===0&&n.duration===8));assert.ok(part.notes.some(n=>n.midi===60&&n.beat===0&&n.duration===8));
  const fragments=part.notes.filter(n=>n.midi===48);assert.notEqual(fragments[0].eventId,fragments[1].eventId);assert.equal(fragments[1].sourceEventId,fragments[0].eventId);
  assert.equal(result.score.measures.length,source.measures.length);
});

test('minor line cliché materializes complete new harmony and keeps the fixed melody',()=>{
  const source=fixture();source.parts[0].notes=[{midi:45,beat:0,duration:4,string:5,fret:0,role:'accompaniment'},{midi:52,beat:0,duration:4,string:4,fret:2,role:'accompaniment'},
    {midi:57,beat:0,duration:4,string:3,fret:2,role:'accompaniment'},{midi:60,beat:0,duration:4,string:2,fret:1,role:'accompaniment'},
    {midi:64,beat:0,duration:4,string:1,fret:0,role:'melody',voice:'1',expression:{dynamic:'f'}},{midi:67,beat:8,duration:1,string:1,fret:3,role:'melody'}];
  source.parts[0].chords=[{symbol:'Am',beat:0,duration:4},{symbol:'C',beat:4,duration:4},{symbol:'G7',beat:8,duration:4}];
  const state=setup(source),plans=planHarmonyConnections({chords:state.edited.part.chords.slice(0,1),notes:state.edited.part.notes,kind:'line-cliche',endBeat:4});
  const candidate=plans.candidates.find(c=>c.bassLine[0].midi===45);assert.ok(candidate);
  const result=material(state,{kind:'connection',candidate,preserveMelody:true}),part=result.score.parts[0];
  assert.deepEqual(part.chords.filter(c=>c.beat<4).map(c=>c.symbol),['Am','Am(maj7)/G#','Am7/G','Am6/F#']);
  const leadingSeventh=part.notes.find(n=>n.beat===1&&n.midi%12===8);assert.equal(leadingSeventh.spelling.step,'G');assert.equal(leadingSeventh.spelling.alter,1);
  const preserved=part.notes.find(n=>n.midi===64&&n.beat===0&&n.duration===4);assert.ok(preserved);assert.equal(preserved.expression.dynamic,'f');
  for(const chord of part.chords.filter(c=>c.beat<4)){
    const classes=new Set(part.notes.filter(n=>n.beat<=chord.beat&&n.beat+n.duration>chord.beat).map(n=>n.midi%12));
    assert.ok(parseHarmonyChord(chord.symbol).requiredPitchClasses.every(pc=>classes.has(pc)));
  }
  assert.ok(part.notes.some(n=>n.beat===8&&n.midi===67));assert.doesNotThrow(()=>save(result));
});

test('partial interval transposition changes selected notes and both root/slash bass, preserving outside music',()=>{
  const source=fixture(),state=setup(source),before=structuredClone(source);
  const result=material(state,{kind:'transpose',semitones:2,diatonic:1,range:{startBeat:0,endBeat:4}}),part=result.score.parts[0];
  assert.deepEqual(part.notes.slice(0,2).map(n=>n.midi),[62,66]);assert.equal(part.notes[0].spelling.step,'D');assert.equal(part.notes[1].pitchName,'F#4');
  assert.equal(part.notes[0].expression.grace.midi,64);assert.equal(part.notes[0].expression.dynamic,'p');
  assert.equal(part.chords[0].symbol,'D/F#');assert.equal(part.chords[1].symbol,'G7');assert.equal(part.notes[2].midi,67);
  assert.equal(result.score.key,'C');assert.equal(part.notes[2].beat,8);assert.equal(result.score.measures.length,3);
  assert.deepEqual(source,before);assert.doesNotThrow(()=>save(result));
});

test('local chord spans split and restore at existing time boundaries without extending the score',()=>{
  const source=fixture();source.parts[0].chords=[{symbol:'C/E',beat:0,duration:8},{symbol:'G7',beat:8,duration:4}];
  const result=material(setup(source),{kind:'transpose',semitones:2,diatonic:1,range:{startBeat:0,endBeat:4}});
  assert.deepEqual(result.score.parts[0].chords.map(c=>[c.symbol,c.beat,c.duration]),[['D/F#',0,4],['C/E',4,4],['G7',8,4]]);
  assert.equal(result.score.measures.length,3);
});

test('overhanging and externally tied notes refuse transposition atomically',()=>{
  const source=fixture();source.parts[0].notes=[{midi:64,beat:0,duration:8}];const before=structuredClone(source),state=setup(source);
  assert.throws(()=>material(state,{kind:'transpose',semitones:2,diatonic:1,range:{startBeat:0,endBeat:4}}),/aangehouden.*selectiegrens/i);assert.deepEqual(source,before);
  const tied=fixture();tied.parts[0].notes=[{midi:64,beat:3,duration:1,tieStart:true,voice:'1'},{midi:64,beat:4,duration:1,tieEnd:true,voice:'1'}];
  assert.throws(()=>material(setup(tied),{kind:'transpose',semitones:2,diatonic:1,range:{startBeat:0,endBeat:4}}),/overbinding.*selectiegrens/i);
  const whole=material(setup(tied),{kind:'transpose',semitones:2,diatonic:1,range:{startBeat:0,endBeat:12}});assert.deepEqual(whole.score.parts[0].notes.map(n=>n.midi),[66,66]);
  assert.equal(whole.score.parts[0].notes[0].tieStart,true);assert.equal(whole.score.parts[0].notes[1].tieEnd,true);assert.equal(whole.score.key,'D');
});

test('sequential edits retain the real original and stable identities; a physical no-op creates no false derivative',()=>{
  const source=fixture(),state=setup(source),selected=state.edited.part.notes[0];
  const noOp=material(state,{kind:'refinger',notes:[selected],positions:[{midi:60,string:2,fret:1}]});assert.equal(noOp.changed,false);assert.equal(noOp.score,source);
  const first=material(state,{kind:'refinger',notes:[selected],positions:[{midi:60,string:3,fret:5}]});
  const next={source:first.score,partId:'g',settings:first.settings,edited:arrangeScore(first.score,'g',first.settings)},second=material(next,{kind:'transpose',semitones:2,diatonic:1,range:{startBeat:0,endBeat:4}});
  assert.deepEqual(second.score.noteCompositionEdits.originalPart,source.parts[0]);assert.equal(second.score.noteCompositionEdits.operations.length,2);
  assert.deepEqual(second.score.parts[0].notes.map(n=>n.eventId),first.score.parts[0].notes.map(n=>n.eventId));assert.doesNotThrow(()=>save(second));
});

test('Unicode roots, slash basses and leading alterations transpose without becoming different chord qualities',()=>{
  const source=fixture();source.parts[0].chords=[{symbol:'C♯6/9/E♯',beat:0,duration:4},{symbol:'C7alt',beat:4,duration:4},{symbol:'Ab#5',beat:8,duration:4}];
  const unicode=material(setup(source),{kind:'transpose',semitones:2,diatonic:1,range:{startBeat:0,endBeat:4}});
  assert.equal(unicode.score.parts[0].chords[0].symbol,'D#6/9/F##');
  const ambiguous=material(setup(source),{kind:'transpose',semitones:2,diatonic:1,range:{startBeat:4,endBeat:8}});
  assert.equal(ambiguous.score.parts[0].chords[1].symbol,'D7alt');
  const alteration=material(setup(source),{kind:'transpose',semitones:1,diatonic:0,range:{startBeat:8,endBeat:12}});
  assert.equal(alteration.score.parts[0].chords[2].symbol,'A(#5)');
  assert.deepEqual(parseHarmonyChord(alteration.score.parts[0].chords[2].symbol).formula,['1','3','#5']);
});

test('candidate IDs stay unique after the 200-operation history cap and capo is applied exactly once',()=>{
  const source=bassFixture();source.parts[0].notes[0].eventId='g:harmony:201:note:0';
  source.noteCompositionEdits={version:1,partId:'g',originalPart:structuredClone(source.parts[0]),originalParts:[],operations:Array.from({length:200},(_,i)=>({type:'fixture',partId:'g',parameters:{sequence:i+2},notes:1,measures:[0]}))};
  const state=setup(source),candidate={id:'late-note',range:{startBeat:8,endBeat:12},notes:[{midi:48,beat:8,duration:1,string:5,fret:3}]};
  const result=material(state,{kind:'connection',candidate,preserveMelody:true});
  assert.equal(result.score.noteCompositionEdits.operations.length,200);assert.equal(result.score.noteCompositionEdits.operations.at(-1).parameters.sequence,202);
  assert.equal(new Set(result.score.parts[0].notes.map(n=>n.eventId)).size,result.score.parts[0].notes.length);
  const withCapo=fixture();withCapo.parts[0].capo=2;withCapo.parts[0].notes=[{midi:62,beat:0,duration:1,string:2,fret:1}];
  const capostate=setup(withCapo,{capo:2}),capoedit=material(capostate,{kind:'refinger',notes:capostate.edited.part.notes,positions:[{midi:62,string:3,fret:5}]});
  assert.equal(capoedit.score.parts[0].notes[0].physicalFret,7);assert.equal(capoedit.score.parts[0].notes[0].fret,5);assert.equal(arrangeScore(capoedit.score,'g',capoedit.settings).part.notes[0].midi,62);
});

test('generated diminished seventh spelling is materialized before interval transposition',()=>{
  const source=fixture();source.parts[0].chords=[{symbol:'Cdim7',beat:0,duration:12}];
  const state=setup(source,{mode:'accompaniment'});
  assert.ok(state.edited.part.notes.some(n=>n.midi%12===9));
  const result=material(state,{kind:'transpose',semitones:2,diatonic:1,range:{startBeat:0,endBeat:12}});
  assert.equal(result.score.parts[0].chords[0].symbol,'Ddim7');
  const seventh=result.score.parts[0].notes.find(n=>n.midi%12===11);assert.ok(seventh);assert.equal(seventh.spelling.step,'C');assert.equal(seventh.spelling.alter,-1);
});

const separatedVoicings=()=>{
  const source=fixture();source.parts[0].notes=[
    {midi:72,beat:0,duration:4,string:1,fret:8,expression:{dynamic:'p'}},
    {midi:76,beat:4,duration:4,string:1,fret:12,expression:{dynamic:'mp'}},
    {midi:77,beat:8,duration:4,string:1,fret:13,expression:{dynamic:'f'}}];
  source.parts[0].chords=[{beat:0,duration:4,symbol:'C'},{beat:4,duration:4,symbol:'Am'},{beat:8,duration:4,symbol:'F'}];
  return {source,rows:[{beat:0,frets:[null,null,10,9,8,null]},{beat:8,frets:[null,null,15,14,13,null]}]};
};

test('noncontiguous chosen grips preserve the entire unselected middle chord after materialization and reopening',()=>{
  const {source,rows}=separatedVoicings(),before=structuredClone(source),state=setup(source,{titleSize:123});
  const result=material(state,{kind:'voicings',rows,mode:'combined'}),part=result.score.parts[0];
  assert.deepEqual(part.notes.filter(n=>n.beat===4).map(n=>[n.midi,n.duration,n.string,n.expression]),[[76,4,1,{dynamic:'mp'}]]);
  for(const beat of [0,8]){
    assert.equal(part.notes.filter(n=>n.beat===beat&&n.harmonyRole==='accompaniment').length,3);
    assert.ok(part.notes.filter(n=>n.beat===beat).every(n=>n.duration===4));
  }
  for(const original of source.parts[0].notes)assert.ok(part.notes.some(n=>n.midi===original.midi&&n.beat===original.beat&&n.duration===original.duration&&n.expression.dynamic===original.expression.dynamic));
  assert.deepEqual(part.chords.map(c=>[c.beat,c.symbol,c.duration]),source.parts[0].chords.map(c=>[c.beat,c.symbol,c.duration]));
  assert.equal(result.settings.mode,'original');assert.equal(result.settings.titleSize,123);
  assert.deepEqual(result.score.measures,source.measures);assert.deepEqual(result.score.parts[1].notes,source.parts[1].notes);assert.deepEqual(source,before);
  const opened=save(result),again=arrangeScore(opened.score,'g',opened.settings);
  assert.deepEqual(again.part.notes.filter(n=>n.beat===4).map(n=>[n.midi,n.duration]),[[76,4]]);
  assert.deepEqual(result.score.noteCompositionEdits.originalPart,source.parts[0]);
  assert.deepEqual(result.score.noteCompositionEdits.operations.at(-1).parameters.spans,[{startBeat:0,endBeat:4},{startBeat:8,endBeat:12}]);
});

test('selected grip preferences respect local exceptions and explicit global bulk resets only the supplied local fields',()=>{
  const {source,rows}=separatedVoicings(),old=[{startBeat:0,endBeat:12,family:'power',inversions:false},{startBeat:4,endBeat:4,family:'barre',neckPosition:5}];
  const state=setup(source,{family:'open',inversions:false,harmonyOverrides:old,titleSize:130});
  const local=material(state,{kind:'voicings',rows,preferences:{family:'shell',inversions:true},scope:'selection'});
  assert.equal(local.settings.family,'open');assert.deepEqual(effectiveChordPreferences(local.settings,{beat:0}),{family:'shell',inversions:true,neckPosition:'auto'});
  assert.deepEqual(effectiveChordPreferences(local.settings,{beat:4}),{family:'barre',inversions:false,neckPosition:5});
  const global=material(state,{kind:'voicings',rows,preferences:{family:'shell',inversions:true},scope:'global'});
  assert.equal(global.settings.family,'shell');assert.equal(global.settings.inversions,true);
  assert.deepEqual(effectiveChordPreferences(global.settings,{beat:0}),{family:'shell',inversions:true,neckPosition:'auto'});
  assert.deepEqual(effectiveChordPreferences(global.settings,{beat:4}),{family:'barre',inversions:false,neckPosition:5});
  assert.ok(global.settings.harmonyOverrides.find(r=>r.startBeat===0&&r.endBeat===0).inherit.includes('family'));
  assert.equal(global.settings.titleSize,130);assert.deepEqual(state.settings.harmonyOverrides,old);
});

test('grip contexts keep explicit external bass and fixed melody assumptions without creating an extra instrumental part',()=>{
  const {source,rows}=separatedVoicings(),state=setup(source,{harmonyContexts:[{beat:4,symbol:'Am',externalBass:45,melody:null,rootless:false,voicingType:'any',genre:'any',strictTones:false,exact:false}]});
  const voicingOptions={externalBass:36,fixedMelody:72,rootless:true,voicingType:'spread',genre:'jazz',strictTones:true,exact:false};
  const result=material(state,{kind:'voicings',rows:[rows[0]],voicingOptions});
  assert.deepEqual(result.settings.harmonyContexts.find(r=>r.beat===0),{beat:0,symbol:'C',externalBass:36,melody:72,rootless:true,voicingType:'spread',genre:'jazz',strictTones:true,exact:false});
  assert.deepEqual(result.settings.harmonyContexts.find(r=>r.beat===4),state.settings.harmonyContexts[0]);
  assert.equal(result.score.parts.length,source.parts.length);assert.ok(!result.score.parts[0].notes.some(n=>n.midi===36));
  assert.throws(()=>material(state,{kind:'voicings',rows:[rows[0]],voicingOptions:{externalBass:200}}),/aannamen/);
});

test('accompaniment-only clips source strictly inside selected spans while a combined source-string collision is atomic',()=>{
  const {source,rows}=separatedVoicings();source.parts[0].notes=[{midi:72,beat:0,duration:12,string:1,fret:8,expression:{dynamic:'p'}}];
  const state=setup(source),before=structuredClone(source);
  const result=material(state,{kind:'voicings',rows,mode:'accompaniment'}),notes=result.score.parts[0].notes;
  assert.deepEqual(notes.filter(n=>n.midi===72&&n.string===1).map(n=>[n.beat,n.duration]),[[4,4]]);
  assert.equal(result.score.measures.length,3);assert.deepEqual(source,before);
  assert.throws(()=>material(state,{kind:'voicings',rows:[{beat:0,frets:[null,null,null,null,null,8]}],mode:'combined'}),/tegelijk/);
  assert.deepEqual(source,before);assert.equal(state.edited.part.notes.length,1);
});

test('newly materialized accompaniment keeps selectable identities and supports an exact following refinger edit',()=>{
  const {source,rows}=separatedVoicings(),first=material(setup(source),{kind:'voicings',rows,mode:'combined'});
  const edited=arrangeScore(first.score,'g',first.settings),chosen=edited.part.notes.find(n=>n.beat===0&&n.midi===60&&n.harmonyRole==='accompaniment');
  assert.ok(chosen);assert.ok(chosen.editId);
  const context=harmonyContext({edited,settings:first.settings,noteIds:[chosen.editId]});
  assert.equal(context.notes.length,1);assert.equal(context.notes[0].editId,chosen.editId);assert.equal(context.notes[0].role,'accompaniment');
  const result=material({source:first.score,partId:'g',edited,settings:first.settings},{kind:'refinger',notes:context.notes,positions:[{midi:60,string:5,fret:15}]});
  const changed=result.score.parts[0].notes.find(n=>n.eventId===chosen.eventId);
  assert.equal(changed.string,5);assert.equal(changed.fret,15);assert.equal(changed.midi,60);assert.equal(changed.duration,4);
  assert.deepEqual(result.score.parts[0].notes.filter(n=>n.beat===4).map(n=>[n.midi,n.duration]),[[76,4]]);
  assert.equal(result.score.noteCompositionEdits.operations.length,2);assert.deepEqual(result.score.noteCompositionEdits.originalPart,source.parts[0]);assert.doesNotThrow(()=>save(result));
});

test('chosen grips use the actual tuning and capo once, preserving written chord-tone spellings',()=>{
  const {source}=separatedVoicings();source.parts[0].tuning=[38,45,50,55,59,64];source.parts[0].capo=2;
  source.parts[0].notes=[{midi:74,beat:0,duration:4,string:1,fret:8}];source.parts[0].chords=[{beat:0,duration:12,symbol:'D'}];
  const result=material(setup(source,{capo:2}),{kind:'voicings',rows:[{beat:0,frets:[null,3,2,0,1,null]}],mode:'combined'});
  const voices=result.score.parts[0].notes.filter(n=>n.harmonyRole==='accompaniment');
  assert.deepEqual(voices.map(n=>n.midi),[50,54,57,62]);
  assert.ok(voices.every(n=>n.physicalFret===n.fret+2&&n.duration===12));
  assert.equal(voices.find(n=>n.midi===54).spelling.step,'F');assert.equal(voices.find(n=>n.midi===54).spelling.alter,1);
  const reopened=save(result),again=arrangeScore(reopened.score,'g',reopened.settings);
  assert.deepEqual(again.part.notes.filter(n=>n.harmonyRole==='accompaniment').map(n=>n.midi),[50,54,57,62]);
});

test('choosing an exact alternative chord interpretation changes its name without reharmonizing any note or neighbouring chord',()=>{
  const source=fixture();source.parts[0].notes=[
    {midi:48,beat:0,duration:4,string:5,fret:3,voice:'2',expression:{dynamic:'mp'}},
    {midi:57,beat:0,duration:4,string:3,fret:2,voice:'2'},
    {midi:64,beat:0,duration:4,string:1,fret:0,voice:'1',expression:{techniques:['vibrato']}},
    {midi:67,beat:0,duration:4,string:2,fret:8,voice:'1'},
    {midi:65,beat:4,duration:1,string:1,fret:1}];source.parts[0].chords[0].symbol='Am7/C';
  const state=setup(source),before=structuredClone(source),beforePlayed=music(state.edited.part.notes);
  const result=material(state,{kind:'rename',beat:0,symbol:'C6'});
  assert.equal(result.score.parts[0].chords[0].symbol,'C6');assert.equal(result.score.parts[0].chords[1].symbol,'G7');
  assert.deepEqual(music(result.score.parts[0].notes),beforePlayed);assert.deepEqual(music(arrangeScore(result.score,'g',result.settings).part.notes),beforePlayed);
  assert.deepEqual(result.score.measures,source.measures);assert.deepEqual(source,before);assert.deepEqual(result.score.noteCompositionEdits.originalPart,source.parts[0]);
  assert.equal(result.score.noteCompositionEdits.operations.at(-1).type,'harmony-rename');assert.deepEqual(result.score.noteCompositionEdits.operations.at(-1).parameters.rename,{beat:0,previousSymbol:'Am7/C',symbol:'C6'});
  assert.deepEqual(save(result).score,result.score);
  assert.throws(()=>material(state,{kind:'rename',beat:0,symbol:'C7'}),/exact.*klinkende/);
  assert.throws(()=>material(state,{kind:'rename',beat:0,symbol:'Am7/E'}),/slashbas/);
  assert.throws(()=>material(state,{kind:'rename',beat:1,symbol:'C6'}),/akkoordinzet/);
  assert.throws(()=>material(state,{kind:'rename',beat:0,symbol:'C7alt'}),/bekende.*interpretatie/);
  const noOp=material(state,{kind:'rename',beat:0,symbol:'Am7/C'});assert.equal(noOp.changed,false);assert.equal(noOp.score,source);
});

test('explicit reharmonization materializes the chosen D7 notes and changed symbols with metadata preserved after reopening',()=>{
  const {source}=separatedVoicings();source.parts[0].notes[0]={midi:69,beat:0,duration:4,string:1,fret:5,expression:{dynamic:'p'}};
  const state=setup(source,{titleSize:132}),before=structuredClone(source),request={kind:'reharmonize',mode:'combined',scope:'selection',changes:[{beat:0,symbol:'D7'},{beat:8,symbol:'Fmaj7'}],
    rows:[{beat:0,frets:[null,5,4,5,null,null]},{beat:8,frets:[13,12,14,null,null,null]}],preferences:{family:'shell'},voicingOptions:{externalBass:null,melody:null,rootless:false,voicingType:'any',genre:'jazz',strictTones:false,exact:false}};
  const result=material(state,request),part=result.score.parts[0];
  assert.deepEqual(part.chords.map(c=>c.symbol),['D7','Am','Fmaj7']);
  assert.deepEqual(part.notes.filter(n=>n.beat===0&&n.harmonyRole==='accompaniment').map(n=>n.midi),[50,54,60]);
  assert.deepEqual(part.notes.filter(n=>n.beat===8&&n.harmonyRole==='accompaniment').map(n=>n.midi),[53,57,64]);
  const third=part.notes.find(n=>n.midi===54);assert.equal(third.spelling.step,'F');assert.equal(third.spelling.alter,1);
  assert.deepEqual(part.notes.filter(n=>n.beat===4).map(n=>[n.midi,n.duration,n.string,n.expression]),[[76,4,1,{dynamic:'mp'}]]);
  assert.ok(part.notes.some(n=>n.beat===0&&n.midi===69&&n.expression.dynamic==='p'));assert.deepEqual(result.score.measures,source.measures);assert.deepEqual(source,before);
  assert.equal(result.settings.harmonyContexts.find(row=>row.beat===0).symbol,'D7');assert.equal(result.settings.harmonyContexts.find(row=>row.beat===8).symbol,'Fmaj7');assert.equal(result.settings.titleSize,132);
  const restored=save(result),again=arrangeScore(restored.score,'g',restored.settings);assert.deepEqual(music(again.part.notes),music(part.notes));assert.deepEqual(again.part.chords.map(c=>c.symbol),['D7','Am','Fmaj7']);
  assert.deepEqual(result.score.noteCompositionEdits.originalPart,source.parts[0]);assert.equal(result.score.noteCompositionEdits.operations.at(-1).type,'harmony-reharmonize');
  assert.deepEqual(result.score.noteCompositionEdits.operations.at(-1).parameters.changes,[{beat:0,previousSymbol:'C',symbol:'D7'},{beat:8,previousSymbol:'F',symbol:'Fmaj7'}]);
});

test('notation-only editing preserves all actual notes and grips even in accompaniment mode, with no new grip assumptions',()=>{
  const source=fixture(),state=setup(source,{mode:'accompaniment',harmonyContexts:[{beat:0,symbol:'C/E',externalBass:40,melody:null}]});
  const before=music(state.edited.part.notes),result=material(state,{kind:'reharmonize',mode:'notation',changes:[{beat:0,symbol:'D7'}]});
  assert.equal(result.score.parts[0].chords[0].symbol,'D7');assert.deepEqual(music(result.score.parts[0].notes),before);
  assert.deepEqual(music(arrangeScore(result.score,'g',result.settings).part.notes),before);assert.deepEqual(result.settings.harmonyContexts,state.settings.harmonyContexts);
  assert.equal(result.score.noteCompositionEdits.operations.at(-1).parameters.rows,undefined);assert.equal(result.score.noteCompositionEdits.operations.at(-1).parameters.mode,'notation');assert.doesNotThrow(()=>save(result));
  const noOp=material(state,{kind:'reharmonize',mode:'notation',changes:[{beat:0,symbol:'C/E'}]});assert.equal(noOp.changed,false);assert.equal(noOp.score,source);
});

test('reharmonization mismatched anchors or collisions fail atomically and explicit N.C. silences only the chosen scope',()=>{
  const {source}=separatedVoicings(),state=setup(source),before=structuredClone(source),frets=[null,null,10,9,8,null];
  for(const request of [
    {kind:'reharmonize',mode:'combined',changes:[{beat:0,symbol:'D7'}],rows:[{beat:8,frets}]},
    {kind:'reharmonize',mode:'combined',changes:[{beat:0,symbol:'D7'},{beat:0,symbol:'C7'}],rows:[{beat:0,frets}]},
    {kind:'reharmonize',mode:'combined',changes:[{beat:0,symbol:'D7'}],rows:[{beat:0,frets:[null,null,null,null,null,8]}]},
  ]){assert.throws(()=>material(state,request));assert.deepEqual(source,before);}
  for(const mode of ['notation','combined','accompaniment']){
    const result=material(state,{kind:'reharmonize',mode,changes:[{beat:0,symbol:'N.C.'}],...(mode==='notation'?{}:{rows:[{beat:0,frets:Array(6).fill(null)}]})});
    assert.equal(result.score.parts[0].chords[0].symbol,'N.C.');assert.equal(result.score.parts[0].notes.filter(n=>n.beat===0).length,mode==='accompaniment'?0:1);
    assert.deepEqual(result.score.parts[0].notes.filter(n=>n.beat===4).map(n=>[n.midi,n.duration]),[[76,4]]);assert.doesNotThrow(()=>save(result));
  }
});
