import test from 'node:test';
import assert from 'node:assert/strict';
import {findRibbonCommand,ribbonCommandIndex,searchRibbonCommands} from '../src/audit-c-workspace.mjs';

const button=(action,{label='',caption='',text='',group=''}={})=>({
  dataset:{action},
  getAttribute:name=>name==='aria-label'?label:null,
  querySelector:()=>caption?{textContent:caption}:null,
  textContent:text,
  closest:()=>group?{getAttribute:()=>group}:null,
});
const ribbon=(...buttons)=>({querySelectorAll:()=>buttons});

test('werkbalkzoekindex neemt echte opdrachten en hun tabblad over',()=>{
  const index=ribbonCommandIndex(ribbon(
    button('entry-delete',{label:'Geselecteerde noten verwijderen · Selecteer eerst een noot.',caption:'Noten wissen',group:'Verwijderen · geselecteerde noten'}),
    button('part-add',{text:'Partij toevoegen'}),
    button('without-label'),
  ),'compose','Noten');
  assert.deepEqual(index.map(row=>[row.label,row.action,row.tabLabel]),[
    ['Noten wissen','entry-delete','Noten'],
    ['Partij toevoegen','part-add','Noten'],
  ]);
  assert.equal(searchRibbonCommands(index,'Selecteer eerst').length,0);
  assert.equal(searchRibbonCommands(index,'noten wissen')[0].action,'entry-delete');
});

test('globaal zoeken vindt typefouten, dedupliceert acties en houdt een exacte naam bovenaan',()=>{
  const duplicate=button('composition-tool:crescendo',{label:'Crescendo',caption:'Crescendo'});
  const index=[
    ...ribbonCommandIndex(ribbon(button('guide',{label:'Crescendo uitleg'}),duplicate),'expression','Uitdrukking'),
    ...ribbonCommandIndex(ribbon(duplicate),'compose','Noten'),
  ];
  assert.deepEqual(searchRibbonCommands(index,'cresendo').map(row=>row.action),['guide','composition-tool:crescendo']);
  assert.deepEqual(searchRibbonCommands(index,'crescendo').map(row=>[row.action,row.tab]),[
    ['composition-tool:crescendo','expression'],['guide','expression'],
  ]);
  assert.deepEqual(searchRibbonCommands(index,'  '),[]);
});

test('Ctrl+K vindt zichtbare en toegankelijke toonlabels met beide voortekenschrijfwijzen',()=>{
  const index=ribbonCommandIndex(ribbon(
    button('transpose-sharp',{label:'Transponeer naar F♯ groot',caption:'Transponeren'}),
    button('compose-flat',{label:'Gebruik Bb groot'}),
    button('reset-key',{label:'Naar F groot'}),
  ),'compose','Noten');
  for (const spelling of ['F#','F♯']) assert.deepEqual(searchRibbonCommands(index,`naar ${spelling} groot`).map(row=>row.action),['transpose-sharp']);
  for (const spelling of ['Bb','B♭']) assert.deepEqual(searchRibbonCommands(index,`${spelling} groot`).map(row=>row.action),['compose-flat']);
});

test('een zoekresultaat maakt ook de opdracht onder Meer en een ingeklapte groep bereikbaar',()=>{
  const target=button('composition-tool:crescendo',{label:'Crescendo'});
  const root=ribbon(target);
  const details=node=>({matches:selector=>selector==='details',open:false,parentElement:node});
  const task=details(root);
  const more=details(task);
  target.parentElement=more;
  assert.equal(findRibbonCommand(root,'composition-tool:crescendo'),target);
  assert.equal(more.open,true);
  assert.equal(task.open,true);
  assert.equal(findRibbonCommand(root,'composition-tool:meter'),null);
});
