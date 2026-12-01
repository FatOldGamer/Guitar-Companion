import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewFragment} from '../src/score-fragment.mjs';
import {planLines} from '../src/arrangement.mjs';
test('late source review rebases musical time and display anchors while retaining the active key',()=>{
 const measures=Array.from({length:81},(_,i)=>({start:i*4,length:4,numerator:4,denominator:4,label:String(i+1),...(i===40?{key:'Bb'}:{})}));
 const score={title:'Source',key:'Ab',tempo:90,parts:[{id:'g',notes:[{beat:260,duration:4,midi:60},{beat:264,duration:4,midi:62},{beat:268,duration:4,midi:64}],chords:[{beat:264,symbol:'D7'}]}],measures};
 const settings={lineOverrides:[{startMeasure:65,count:4}],lineBreaks:[65],pageOverrides:[{page:7,count:3}],annotations:[{measure:66,text:'break'},{measure:1,text:'outside'}],sections:[{measure:65,text:'B'}],fingeringOverrides:[{beat:264,fingers:[0,1,2,0,0,0]}]};
 const before=JSON.stringify({score,settings});
 const fragment=reviewFragment(score,'g',66,settings);
 assert.equal(fragment.score.key,'Bb');assert.equal(fragment.selectedIndex,1);
 assert.deepEqual(fragment.score.parts[0].notes.map(n=>n.beat),[0,4,8]);assert.equal(fragment.score.parts[0].chords[0].beat,4);
 assert.deepEqual(fragment.settings.annotations,[{measure:1,text:'break'}]);assert.deepEqual(fragment.settings.sections,[{measure:0,text:'B'}]);assert.equal(fragment.settings.fingeringOverrides[0].beat,4);
 assert.deepEqual(fragment.settings.lineBreaks,[]);assert.deepEqual(fragment.settings.lineOverrides,[]);assert.deepEqual(fragment.settings.pageOverrides,[]);
 assert.doesNotThrow(()=>planLines(fragment.score.measures,fragment.settings));assert.equal(JSON.stringify({score,settings}),before);
});
test('source review uses a chosen part grid and rejects an empty or nonexistent index',()=>{
 const grid=[{start:0,length:4,label:'0'},{start:4,length:4,label:'1'}],score={key:'C',tempo:90,measures:[...grid,{start:8,length:4}],parts:[{id:'x',notes:[],chords:[],measures:grid}]};
 assert.equal(reviewFragment(score,'x',0).score.measures.length,2);assert.throws(()=>reviewFragment(score,'x',-1));assert.throws(()=>reviewFragment(score,'x',2));assert.throws(()=>reviewFragment(score,'missing',0));
});
