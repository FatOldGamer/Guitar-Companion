import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const {createSavedOutputs} = require('../desktop/saved-outputs.cjs');
const output = path.resolve('test-results','saved-card.pdf');

test('saved file handles open only their main-process path and disclose the saved directory',async()=>{
  const calls = [];
  const shell = {
    openPath:async filename=>{calls.push(['open',filename]);return '';},
    showItemInFolder:filename=>calls.push(['folder',filename]),
  };
  const files = createSavedOutputs(shell,{stat:async filename=>{assert.equal(filename,output);return {isFile:()=>true};}});
  const saved = files.remember(output);
  assert.match(saved.fileId,/^[a-f0-9-]{36}$/);
  assert.equal(saved.name,'saved-card.pdf');
  assert.equal(saved.location,path.dirname(output));
  assert.deepEqual(await files.reveal({fileId:saved.fileId,action:'open',path:'https://example.com'}),{opened:true,action:'open'});
  await files.reveal({fileId:saved.fileId,action:'folder'});
  assert.deepEqual(calls,[['open',output],['folder',output]]);
  for (const request of [null,{},output,{fileId:output,action:'open'},{fileId:saved.fileId,action:'delete'}]) {
    await assert.rejects(()=>files.reveal(request),/tijdens deze sessie/);
  }
  assert.equal(calls.length,2);
  const anotherRun = createSavedOutputs(shell,{stat:async()=>({isFile:()=>true})});
  await assert.rejects(()=>anotherRun.reveal({fileId:saved.fileId,action:'open'}),/tijdens deze sessie/);
});

test('missing, replaced or inaccessible outputs never reach the shell and explain the next action',async()=>{
  let result;
  const calls = [];
  const files = createSavedOutputs({openPath:async filename=>calls.push(filename),showItemInFolder:filename=>calls.push(filename)},{
    stat:async()=>{if(result instanceof Error) throw result;return result;},
  });
  const {fileId} = files.remember(output);
  result = Object.assign(new Error('gone'),{code:'ENOENT'});
  await assert.rejects(()=>files.reveal({fileId,action:'open'}),/verplaatst of verwijderd/);
  result = {isFile:()=>false};
  await assert.rejects(()=>files.reveal({fileId,action:'folder'}),/vervangen/);
  result = Object.assign(new Error('denied'),{code:'EACCES'});
  await assert.rejects(()=>files.reveal({fileId,action:'open'}),/toegang/);
  assert.deepEqual(calls,[]);
});

test('a missing file association returns a visible error instead of reporting success',async()=>{
  const files = createSavedOutputs({openPath:async()=> 'No application is associated',showItemInFolder:()=>{}},{
    stat:async()=>({isFile:()=>true}),
  });
  const {fileId} = files.remember(output);
  await assert.rejects(()=>files.reveal({fileId,action:'open'}),/Open de map/);
  assert.deepEqual(await files.reveal({fileId,action:'folder'}),{opened:true,action:'folder'});
  assert.throws(()=>files.remember('relative.pdf'),/volledig bestandspad/);
});
