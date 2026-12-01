import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkspaceDocking} from '../src/workspace-docking.mjs';
import {DOCK_LAYOUT_STORAGE_KEY,DOCK_TOOLS} from '../src/dock-layout.mjs';

async function environment(work,storage=[]){
 const before={document:globalThis.document,localStorage:globalThis.localStorage},saved=new Map(storage),windows=new Map(),requests=[],activated=[];
 globalThis.document={addEventListener(){},querySelector(){return null;},querySelectorAll(){return[];}};
 globalThis.localStorage={getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,value)};
 const state=()=>DOCK_TOOLS.map(key=>({key,detached:windows.has(key),visible:windows.get(key)===true}));
 let receiver,notifyError;
 const hide=async key=>{if(windows.has(key))windows.set(key,false);await receiver({type:'state',windows:state(),key,hidden:true});};
 const api={onToolEvent(callback){receiver=callback;},async toolRequest(request){requests.push(structuredClone(request));if(['open','restore'].includes(request.op))windows.set(request.key,true);if(request.op==='hide')await hide(request.key);if(request.op==='dock')windows.delete(request.key);if(request.op==='reset')windows.clear();return state();}};
 const docking=createWorkspaceDocking({api,buildPanel:key=>({html:key,disabled:false}),context:()=> 'unchanged selection',activate:key=>activated.push(key),controls:()=>[],action:async()=>{},render(){},notify:message=>{notifyError=message;}});
 const render=async()=>{docking.rendered();await new Promise(resolve=>setImmediate(resolve));assert.equal(notifyError,undefined);};
 try{await work({docking,activated,requests,saved,state,render,hide});assert.equal(notifyError,undefined);}
 finally{if(before.document===undefined)delete globalThis.document;else globalThis.document=before.document;if(before.localStorage===undefined)delete globalThis.localStorage;else globalThis.localStorage=before.localStorage;}
}

test('bulk docking attaches every real tool and preserves the caller’s active tab',()=>environment(async({docking,activated,state,saved})=>{
 for(const key of DOCK_TOOLS)await docking.command('dock-open:'+key);
 assert(state().every(row=>row.detached));assert.deepEqual(activated,[]);
 await docking.command('dock-all');
 assert(state().every(row=>!row.detached));assert.deepEqual(activated,[],'Bulk placement must not jump through tools and end on Practice.');
 assert(Object.values(JSON.parse(saved.get(DOCK_LAYOUT_STORAGE_KEY)).tools).every(row=>!row.detached&&!row.visible));
}));

test('single placement and the default dock API still activate the tool being returned',()=>environment(async({docking,activated,state})=>{
 await docking.open('layout');await docking.open('chords');
 await docking.command('dock-place:layout:ribbon');assert.deepEqual(activated,['layout']);assert.equal(state().find(row=>row.key==='chords').detached,true);
 await docking.dock('chords','ribbon');assert.deepEqual(activated,['layout','chords']);assert(state().every(row=>!row.detached));
}));

test('bulk docking an already attached workspace does not issue spurious docking or activation',()=>environment(async({docking,activated,requests})=>{
 await docking.command('dock-all');assert.deepEqual(activated,[]);assert.deepEqual(requests,[]);
}));

test('old detached tools stay hidden at startup and can still be brought to the front',()=>environment(async({docking,requests,render,state})=>{
 await render();
 assert.equal(docking.isDetached('chords'),true);
 assert(state().every(row=>!row.visible));
 assert(!requests.some(request=>['open','restore'].includes(request.op)));
 await docking.command('dock-focus:chords');
 assert.equal(state().find(row=>row.key==='chords').visible,true);
 assert.equal(requests.at(-1).op,'open');
},[['guitarist:tool-layout:v2',JSON.stringify({version:2,tools:{chords:{detached:true,area:'ribbon'}}})]]));

test('only visible tools restore at startup, and hiding a tool persists across sessions',async()=>{
 let storage;
 await environment(async({docking,hide,saved})=>{
   await docking.open('chords');await docking.open('tempo');
   await hide('tempo');
   assert.equal(docking.isDetached('tempo'),true);
   assert.equal(docking.layout.tools.tempo.visible,false);
   storage=[...saved];
 });
 await environment(async({docking,requests,state,render,saved})=>{
   await render();await render();
   assert.deepEqual(requests.filter(request=>['open','restore'].includes(request.op)),[{op:'restore',key:'chords'}]);
   assert.equal(state().find(row=>row.key==='chords').visible,true);
   assert.equal(state().find(row=>row.key==='tempo').detached,false);
   assert.equal(docking.isDetached('tempo'),true);
   await docking.command('dock-hide:chords');
   await render();
   assert(state().every(row=>!row.visible));
   assert.equal(requests.filter(request=>request.op==='restore').length,1);
   assert.equal(JSON.parse(saved.get(DOCK_LAYOUT_STORAGE_KEY)).tools.chords.visible,false);
 },storage);
});
