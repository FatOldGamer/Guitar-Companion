import test from 'node:test';
import assert from 'node:assert/strict';
import {harmonyContext,harmonyMoment,harmonySettingsPatch,soundingAt,harmonyAuditionScore,candidateCadences,harmonyPassageNotes} from '../src/harmony-session.mjs';
import {arrangeScore,createArrangementOptions,parseChord} from '../src/arrangement.mjs';
import {parseChordText} from '../src/sources.mjs';
import {projectBytes,parseProject} from '../src/project.mjs';

const edited={score:{key:'C',tempo:84,measures:[{start:0,length:4},{start:4,length:4}]},part:{tuning:[40,45,50,55,59,64],chords:[{beat:0,symbol:'C',editId:'chord:0'},{beat:4,symbol:'G7',editId:'chord:1'}],notes:[{beat:0,duration:2,midi:60,editId:'n0'},{beat:5,duration:1,midi:67,editId:'n1'}]},transposition:0};
test('a passage audition includes held voices, clips both boundaries and leaves the source unchanged',()=>{
  const source=[{eventId:'held',beat:0,duration:12,midi:60},{eventId:'new',beat:5,duration:1,midi:64},{eventId:'outside',beat:8,duration:1,midi:67}];
  const heard=harmonyPassageNotes(source,{startBeat:4,endBeat:8});assert.deepEqual(heard.map(n=>[n.eventId,n.beat,n.duration]),[['held',4,4],['new',5,1]]);assert.equal(source[0].duration,12);assert.equal(source[0].beat,0);
});
test('a selected late note determines the actual moment, including the held chord',()=>{
  const c=harmonyContext({edited,settings:{},noteIds:['n1']});
  assert.equal(harmonyMoment(c).beat,5);assert.equal(harmonyMoment(c).chord.symbol,'G7');assert.deepEqual(harmonyMoment(c).notes.map(n=>n.editId),['n1']);
});
test('normalizing a stored harmony role retains nonenumerable arranged note identities',()=>{
  const score={title:'Bewaarde begeleiding',tempo:84,key:'C',measures:[{start:0,length:4,numerator:4,denominator:4}],parts:[{id:'g',name:'Gitaar',instrument:'guitar',notes:[{midi:60,beat:0,duration:1,eventId:'persistent',harmonyRole:'accompaniment'}],chords:[]}]};
  const arranged=arrangeScore(score,'g',{mode:'original'}),id=arranged.part.notes[0].editId;
  const ctx=harmonyContext({edited:arranged,settings:{},noteIds:[id]});assert.equal(ctx.notes.length,1);assert.equal(ctx.notes[0].editId,id);assert.equal(ctx.notes[0].role,'accompaniment');
});
test('a passage beginning inside a held chord does not jump to the following chord',()=>{
  const c=harmonyContext({edited,settings:{},range:{startBeat:1,endBeat:2}});
  assert.equal(harmonyMoment(c).chord.symbol,'C');assert.equal(harmonyMoment(c).beat,1);
  assert.deepEqual(soundingAt(edited.part.notes,2),[]);
});
test('changing one chord retains the other selected chord and its chosen grip',()=>{
  const settings={voicingOverrides:[{beat:0,frets:[null,3,2,0,1,0]},{beat:4,frets:[3,2,0,0,0,1]}]};
  const c=harmonyContext({edited,settings,selection:[0,4]});
  const patch=harmonySettingsPatch(c,{kind:'symbols',scope:'selection',changes:[{beat:0,symbol:'C7#9'}]});
  assert.deepEqual(patch.voicingOverrides,[settings.voicingOverrides[1]]);assert.equal(patch.chordSymbolOverrides[0].id,'chord:0');assert.equal(settings.voicingOverrides.length,2);
});

test('saving neck and bass preferences preserves deliberately chosen inversions through reopen',()=>{
  const score=parseChordText('| Am | Dm | E7 |'),partId=score.parts[0].id;
  for(const scope of ['selection','global']){
    const settings=createArrangementOptions(score,partId,{mode:'accompaniment'});
    settings.voicingOverrides=[{beat:0,frets:[8,null,7,9,null,null]},{beat:4,frets:[null,null,0,2,3,1]}];
    const before=structuredClone(settings),arranged=arrangeScore(score,partId,settings);
    const context=harmonyContext({edited:arranged,settings,selection:[0]});
    const preferences={family:'auto',neckPosition:8,inversions:true};
    const patch=harmonySettingsPatch(context,{kind:'preferences',scope,preferences});
    assert.equal(Object.hasOwn(patch,'voicingOverrides'),false,'preferences do not erase an explicitly chosen grip');
    const restored=parseProject(projectBytes(score,partId,{...settings,...patch},{}));
    assert.deepEqual(restored.settings.voicingOverrides,settings.voicingOverrides);
    const after=arrangeScore(restored.score,restored.partId,restored.settings);
    const notes=after.part.notes.filter(n=>n.beat===0);
    assert.deepEqual(notes.map(n=>n.midi).sort((a,b)=>a-b),[48,57,64],'Am/C retains exactly C, A and E');
    assert.deepEqual(notes.map(n=>[n.str??n.string,n.fret]).sort((a,b)=>a[0]-b[0]),[[3,9],[4,7],[6,8]]);
    assert.equal(after.part.chords[0].symbol,'Am','the harmonic symbol is retained independently of the guitar bass');
    assert.deepEqual(settings,before);
  }
});

test('regular grip updates preserve explicit playing contexts per actual chord through save and reopen',()=>{
  const score=parseChordText('| Cmaj7 | Am7 | G7 |'),partId=score.parts[0].id,settings=createArrangementOptions(score,partId,{mode:'accompaniment'});
  settings.harmonyContexts=[{beat:4,symbol:'Am7',externalBass:33,melody:64,rootless:false,voicingType:'close',genre:'acoustic',strictTones:false,exact:false}];
  const before=structuredClone(settings),arranged=arrangeScore(score,partId,settings),context=harmonyContext({edited:arranged,settings,selection:[0,8]});
  const patch=harmonySettingsPatch(context,{kind:'voicings',scope:'selection',rows:[{beat:0,frets:[null,null,2,0,0,0]},{beat:8,frets:[3,null,3,4,3,null]}],voicingOptions:{externalBass:36,melody:64,rootless:true,voicingType:'spread',genre:'jazz',strictTones:true,exact:false}});
  assert.deepEqual(patch.harmonyContexts.map(row=>[row.beat,row.symbol]),[[0,'Cmaj7'],[4,'Am7'],[8,'G7']]);
  assert.deepEqual(patch.harmonyContexts[1],settings.harmonyContexts[0]);
  assert.deepEqual(patch.harmonyContexts[0],{beat:0,symbol:'Cmaj7',externalBass:36,melody:64,rootless:true,voicingType:'spread',genre:'jazz',strictTones:true,exact:false});
  const restored=parseProject(projectBytes(score,partId,{...settings,...patch},{}));assert.deepEqual(restored.settings.harmonyContexts,patch.harmonyContexts);assert.deepEqual(settings,before);
  const after=arrangeScore(score,partId,{...settings,...patch}),symbolPatch=harmonySettingsPatch(harmonyContext({edited:after,settings:{...settings,...patch},selection:[0]}),{kind:'symbols',changes:[{beat:0,symbol:'C7'}]});
  const changed=arrangeScore(score,partId,{...settings,...patch,...symbolPatch});
  assert.notEqual(changed.part.chords[0].symbol,restored.settings.harmonyContexts[0].symbol,'stored context is bound to its original interpretation, never relabelled automatically');
});
test('custom degree chords reach arrangement and survive save/reopen',()=>{
  const score=parseChordText('| C | Am | F | G7 |');const partId=score.parts[0].id,settings=createArrangementOptions(score,partId),before=arrangeScore(score,partId,settings);
  const c=harmonyContext({edited:before,settings,selection:[0]});
  const patch=harmonySettingsPatch(c,{kind:'symbols',symbol:'C[1,4,b7]',scope:'selection'});
  const after=arrangeScore(score,partId,{...settings,...patch});
  assert.equal(after.part.chords[0].symbol,'C[1,4,b7]');assert.deepEqual(new Set(after.part.notes.filter(n=>n.beat===0).map(n=>n.midi%12)),new Set([0,5,10]));
  const restored=parseProject(projectBytes(score,partId,{...settings,...patch},{}));assert.equal(restored.settings.chordSymbolOverrides[0].symbol,'C[1,4,b7]');
});
test('N.C. makes only the selected accompaniment silent',()=>{
  const score=parseChordText('| C | Am |');const partId=score.parts[0].id,settings=createArrangementOptions(score,partId),before=arrangeScore(score,partId,settings);
  const c=harmonyContext({edited:before,settings,selection:[0]});const patch=harmonySettingsPatch(c,{kind:'symbols',symbol:'N.C.',scope:'selection'});
  const after=arrangeScore(score,partId,{...settings,...patch});assert.equal(after.part.notes.filter(n=>n.beat<4).length,0);assert.ok(after.part.notes.some(n=>n.beat===4));
});
test('combined accompaniment preserves all written source voices',()=>{
  const score={title:'Polyfoon',tempo:84,key:'C',measures:[{start:0,length:4,numerator:4,denominator:4}],parts:[{id:'g',instrument:'guitar',name:'Gitaar',tuning:[40,45,50,55,59,64],notes:[{midi:67,string:1,fret:3,voice:'1',beat:0,duration:4},{midi:64,string:2,fret:5,voice:'2',beat:0,duration:4}],chords:[{symbol:'C',beat:0}]}]};
  const after=arrangeScore(score,'g',{mode:'combined'});assert.deepEqual(after.part.notes.filter(n=>n.role!=='accompaniment').map(n=>[n.midi,n.duration]).sort(),[[64,4],[67,4]]);
});
test('authentic cadence detection requires an unaltered major dominant',()=>{
  const c=(a,b)=>candidateCadences([{symbol:a},{symbol:b}],{key:'C',phraseEnd:true}).map(c=>c.label);
  assert.ok(c('G7','C').includes('Authentieke beweging'));assert.ok(!c('Gm','C').includes('Authentieke beweging'));assert.ok(!c('Gb','C').includes('Authentieke beweging'));
});
test('audition rejects unknown rhythm and preserves simultaneous notes',()=>{
  assert.throws(()=>harmonyAuditionScore([{midi:60,beat:0}]),/nootduren/);
  const score=harmonyAuditionScore([{midi:60,beat:8,duration:1},{midi:64,beat:8,duration:1}]);assert.deepEqual(score.parts[0].notes.map(n=>n.beat),[0,0]);
});
