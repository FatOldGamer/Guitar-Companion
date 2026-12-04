import assert from 'node:assert/strict';
import test from 'node:test';
import {COMPOSITION_TOOLS} from '../src/composition-tools.mjs';
import {HARMONY_TOOLS} from '../src/harmony-tools.mjs';
import {NEUTRAL_CONTEXTS,NEUTRAL_GLOBAL_ACTIONS,WORKSPACE_AREAS,neutralDestination,workspaceTasks} from '../src/neutral-navigation.mjs';
import {hasUiIcon} from '../src/ui-icons.mjs';
import {ribbonTaskMarkup} from '../src/workspace-shell.mjs';

test('all command catalogue entries have exactly one task in their work area',()=>{
  assert.deepEqual(WORKSPACE_AREAS.map(area=>area.label),['Muziek','Noten','Maten','Uitdrukking','Akkoorden','Afspelen','Blad','Uitvoer','Weergave']);
  assert.equal(WORKSPACE_AREAS.flatMap(area=>area.tasks).length,37);
  const commands=new Map();
  for(const area of WORKSPACE_AREAS){
    assert(hasUiIcon(area.icon),area.id);
    assert.equal(new Set(area.tasks.map(task=>task.id)).size,area.tasks.length);
    const groupIds=area.tasks.flatMap(task=>{
      assert(hasUiIcon(task.icon),`${area.id}:${task.id}`);
      for(const group of task.groups){
        assert(group.label);
        for(const action of group.actions){
          const sites=commands.get(action)??new Set();
          sites.add(`${area.id}:${task.id}:${group.id}`);
          commands.set(action,sites);
        }
      }
      return task.groups.map(group=>group.id);
    });
    assert.equal(new Set(groupIds).size,groupIds.length,area.id);
  }
  for(const tool of COMPOSITION_TOOLS)assert.equal(commands.get(`composition-tool:${tool.id}`)?.size,1,tool.id);
  for(const tool of HARMONY_TOOLS)assert.equal(commands.get(`harmony-tool:${tool.id}`)?.size,1,tool.id);
  assert.match([...commands.get('composition-tool:staff-clef')][0],/^measures:maat-toonsoort-en-tempo:/);
  assert.match([...commands.get('composition-tool:voice-1')][0],/^expression:notatie-en-tekst:/);
  assert.match([...commands.get('composition-tool:cards')][0],/^chords:kaarten-en-schema:/);
});

test('the 689 inventoried controls and new measure commands have one primary destination each',()=>{
  const workbars=WORKSPACE_AREAS.flatMap(area=>area.tasks.flatMap(task=>task.groups.flatMap(group=>group.items.map(item=>item.number))));
  const windows=NEUTRAL_CONTEXTS.flatMap(context=>context.items);
  const actual=[...workbars,...windows,...Object.keys(NEUTRAL_GLOBAL_ACTIONS)];
  const expected=Array.from({length:689},(_,index)=>'K'+String(index+1).padStart(3,'0'));
  expected.push('K901','K902');
  assert.deepEqual(actual.sort(),expected);
  for(const number of expected)assert(neutralDestination(number),number);
  assert.deepEqual(neutralDestination('K558'),{area:'measures',task:'maat-toonsoort-en-tempo',group:'sleutel',action:'composition-tool:staff-clef'});
  assert.equal(neutralDestination('K254').context,'eigen-greep');
  assert.equal(neutralDestination('K470').action,'undo');
  assert.equal(neutralDestination('K901').action,'composition-tool:insert-measure-before');
  assert.equal(neutralDestination('K902').action,'composition-tool:clear-measure-content');
});

test('task disclosures default to open with a text label and named visual groups',()=>{
  const task=workspaceTasks('measures').find(row=>row.id==='maat-toonsoort-en-tempo');
  const id='measures:maat-toonsoort-en-tempo';
  const groups=[{id:'measure',label:'Sleutels',body:'<button>G</button>',options:{compositionId:'measure'}},{id:'tempo',label:'Tempo',body:'<button>Tempo</button>'}];
  const html=ribbonTaskMarkup(id,task,groups);
  assert.equal([...html.matchAll(/<details\b/g)].length,1);
  assert.match(html,/<details[^>]* data-ribbon-task="measures:maat-toonsoort-en-tempo" open>/);
  assert.doesNotMatch(ribbonTaskMarkup(id,task,groups,{open:false}),/<details[^>]*\sopen[\s>]/);
  const summary=html.match(/<summary[^>]*>(.*?)<\/summary>/)?.[1];
  assert(summary?.includes(task.label));
  assert.deepEqual(Array.from(summary.matchAll(/data-icon="([^"]+)"/g),([,icon])=>icon),['next']);
  assert.doesNotMatch(html,/<h3\b/);
  assert.match(html,/<section[^>]* aria-label="Sleutels" data-ribbon-group="measures:measure" data-composition-group="measure"/);
  assert.match(html,/<section[^>]* aria-label="Tempo" data-ribbon-group="measures:tempo"/);
});

test('nootwaarden en dynamiek volgen muzikale volgorde in beide lintweergaven',()=>{
  const findGroup=(area,task,group)=>workspaceTasks(area).find(entry=>entry.id===task).groups.find(entry=>entry.id===group);
  const values=findGroup('compose','ritme','nootwaarde');
  const dynamics=findGroup('expression','dynamiek','dynamiekpalet');
  assert.equal(values.alwaysShow,true);
  assert.deepEqual(values.actions.slice(0,6),['whole','half','quarter','eighth','sixteenth','thirtysecond'].map(id=>'composition-tool:'+id));
  assert.equal(dynamics.alwaysShow,true);
  assert.deepEqual(dynamics.actions.slice(0,10),['pppp','ppp','pp','p','mp','mf','f','ff','fff','ffff'].map(level=>'composition-tool:dynamic-'+level));
});
