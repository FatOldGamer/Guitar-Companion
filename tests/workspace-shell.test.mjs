import test from 'node:test';
import assert from 'node:assert/strict';
import {blankWorkspaceScore,WORKSPACE_RIBBONS,partTabsMarkup,fileRibbonControls} from '../src/workspace-shell.mjs';
import {verifyScore} from '../src/project.mjs';
test('the first workspace is an editable empty document rather than prefilled sample music',()=>{
  const score=blankWorkspaceScore();verifyScore(score);assert.equal(score.measures.length,4);assert.equal(score.parts[0].composed,true);assert.deepEqual(score.parts[0].notes,[]);assert.deepEqual(score.parts[0].chords,[]);
  assert.equal(WORKSPACE_RIBBONS.compose,'Noten');assert.equal(WORKSPACE_RIBBONS.chords,'Akkoorden');
});
test('a new blank sheet retains the chosen instrument and its suggested or explicit clef',()=>{
  for(const [firstInstrument,clef,clefLine] of [
    [{name:'Altviool',program:41},'alto',3],
    [{name:'Trombone',program:57},'bass',4],
    [{name:'Fagot',program:70,clef:'tenor'},'tenor',4],
    [{name:'Drums',program:0,percussion:true},'percussion',2],
  ]){
    const score=blankWorkspaceScore({firstInstrument});verifyScore(score);
    const [part]=score.parts;
    assert.equal(score.parts.length,1);assert.equal(part.name,firstInstrument.name);
    assert.equal(part.program,firstInstrument.program);assert.equal(part.clef,clef);assert.equal(part.clefLine,clefLine);
    assert.equal(part.notes.length,0);assert.equal(part.chords.length,0);
  }
});
test('independent part tabs retain unique identifiers and escape source names',()=>{
  const html=partTabsMarkup([{id:'guitar:2',name:'Gitaar <2>'},{id:'d',name:'Drums',instrument:'drums'}],'d');
  assert.match(html,/guitar%3A2/);assert.match(html,/Gitaar &lt;2&gt;/);assert.match(html,/data-action="part-switch:d" aria-selected="true"/);
  assert.match(fileRibbonControls['library-search'],/data-action="library-search"/);
  assert.match(fileRibbonControls['part-import'],/data-action="part-import"/);
});

test('three or more parts keep the ensemble action outside the scrolling tabs and leave mixing to the mixer',()=>{
  const parts=['Gitaar 1','Gitaar 2','Gitaar 3'].map((name,index)=>({id:String(index+1),name}));
  const monitor=new Map([['1',{muted:true,solo:false,volume:50}]]);
  const html=partTabsMarkup(parts,'3',false,monitor);
  assert.match(html,/data-action="part-switch:3" aria-selected="true" data-current-part/);
  assert.match(html,/<\/div>\s*<div class="part-tab-actions"><button[^>]*data-action="ensemble-view"/);
  assert.doesNotMatch(html,/mix-mute:|mix-solo:|mix-volume:|part-symbol/);
  assert.match(partTabsMarkup(parts.slice(0,2),'1',false,monitor),/data-action="mix-mute:1"/);
});
