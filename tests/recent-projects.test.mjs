import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const {createRecentProjects} = require('../desktop/recent-projects.cjs');
const bytes = title=>Buffer.from(JSON.stringify({kind:'guitarist-companion',version:1,score:{title,parts:[]}}));
const projectPath = name=>path.resolve('test-results','recent-project-fixture',name+'.guitarist');

function fixture() {
  const directory = path.resolve('test-results','recent-project-user-data');
  const store = path.join(directory,'recent-projects.json');
  const files = new Map(),projects = new Map(),folders=new Set(),reads = [],deleted = [];
  let clock = 0,writeFailure = false;
  const missing = ()=>Object.assign(new Error('missing'),{code:'ENOENT'});
  const filesystem = {
    stat:async filename=>{
      if(folders.has(filename))return {isDirectory:()=>true,isFile:()=>false};
      const content = files.get(filename) ?? projects.get(filename);
      if (content === undefined) throw missing();
      return {size:Buffer.byteLength(content),isFile:()=>true};
    },
    readFile:async filename=>{if(!files.has(filename))throw missing();return files.get(filename);},
    writeFile:async(filename,content)=>{
      if(writeFailure)throw Object.assign(new Error('read only'),{code:'EACCES'});
      assert.equal(files.has(filename),false,'Atomic temporary files use unique names.');
      files.set(filename,content);
    },
    mkdir:async()=>{},
    rename:async(from,to)=>{if(!files.has(from))throw missing();files.set(to,files.get(from));files.delete(from);},
    unlink:async filename=>{deleted.push(filename);files.delete(filename);},
  };
  const options = {directory,filesystem,now:()=>new Date(Date.UTC(2026,10,21,12,0,clock++)).toISOString(),readProject:async filename=>{
    reads.push(filename);
    if(!projects.has(filename))throw missing();
    return projects.get(filename);
  }};
  return {create:()=>createRecentProjects(options),files,projects,folders,store,reads,deleted,
    failWrites:()=>{writeFailure=true;}};
}

test('chosen or saved projects reopen by opaque ID across application runs',async()=>{
  const f = fixture(),first = f.create(),filename = projectPath('Baby Brown');
  const original = bytes('Baby Brown');
  f.projects.set(filename,original);
  const saved = await first.remember(filename,original);
  assert.equal(saved.warning,null);
  const initial = await first.list();
  assert.deepEqual(initial.items[0],{...saved.item,missing:false});
  assert.equal(initial.items[0].title,'Baby Brown');
  assert.equal(initial.items[0].location,path.dirname(filename));
  assert.equal(Object.hasOwn(initial.items[0],'path'),false);
  const nextRun = f.create();
  const listed = await nextRun.list();
  assert.equal(listed.items[0].fileId,saved.item.fileId);
  const reopened = await nextRun.open({fileId:saved.item.fileId,path:projectPath('Unchosen')});
  assert.equal(reopened.name,'Baby Brown.guitarist');
  assert.deepEqual(reopened.bytes,original);
  assert.deepEqual(f.reads,[filename]);
  assert.deepEqual(f.projects.get(filename),original);
  await assert.rejects(()=>nextRun.open({fileId:filename}),/uit de lijst/);
  await assert.rejects(()=>nextRun.open(null),/uit de lijst/);
  await assert.rejects(()=>nextRun.remove(null),/uit de lijst/);
  assert.deepEqual(f.reads,[filename],'A renderer path cannot select another file.');
});

test('the file picker remembers the last accepted folder, including imported music and app restart',async()=>{
  const f=fixture(),recent=f.create();
  const initial=projectPath('Eerste werkmap'),data=bytes('Eerste werkmap');
  const music=path.resolve('test-results','andere-map','Muziek.musicxml');
  const initialFolder=path.dirname(initial),musicFolder=path.dirname(music);
  f.folders.add(initialFolder);f.folders.add(musicFolder);f.projects.set(initial,data);

  assert.equal(await recent.openFolder(),undefined);
  const saved=await recent.remember(initial,data);
  assert.equal(await recent.openFolder(),initialFolder,'Older stores can start in a known project folder.');
  await recent.openedFile(music);
  assert.equal(await f.create().openFolder(),musicFolder);
  const picked=await recent.open({fileId:saved.item.fileId},{deferRemember:true});
  assert.equal(await recent.openFolder(),musicFolder,'An unconfirmed recent choice did not move the picker.');
  await recent.openedFile(picked.filename,picked.title);
  assert.equal(await f.create().openFolder(),initialFolder);
  f.folders.delete(initialFolder);
  assert.equal(await f.create().openFolder(),undefined,'Missing folders fall back to the native default.');
});

test('recent cards and reopening use the edited display title without changing the raw source title',async()=>{
  const f=fixture(),recent=f.create(),filename=projectPath('Titelbewust bewerkt');
  const original={kind:'guitarist-companion',version:1,score:{title:'Ongewijzigde OCR-brontitel',parts:[]},settings:{title:'  Mijn eigen\nconcertpartij  '}};
  const data=Buffer.from(JSON.stringify(original));f.projects.set(filename,data);
  const saved=await recent.remember(filename,data);
  assert.equal(saved.item.title,'Mijn eigen concertpartij');
  const nextRun=f.create();assert.equal((await nextRun.list()).items[0].title,'Mijn eigen concertpartij');
  const reopened=await nextRun.open({fileId:saved.item.fileId});
  assert.deepEqual(reopened.bytes,data);assert.deepEqual(JSON.parse(reopened.bytes),original);
  assert.equal(JSON.parse(reopened.bytes).score.title,'Ongewijzigde OCR-brontitel');
  assert.equal((await nextRun.list()).items[0].title,'Mijn eigen concertpartij');
  for(const title of ['', ' \r\n ', null, 123, {title:'Geen titelstring'}]){
    const fallback=Buffer.from(JSON.stringify({...original,settings:{title}}));f.projects.set(filename,fallback);
    await nextRun.remember(filename,fallback);
    assert.equal((await nextRun.list()).items[0].title,'Ongewijzigde OCR-brontitel');
  }
});

test('at most twelve unique recent projects are kept through concurrent registrations',async()=>{
  const f = fixture(),recent = f.create();
  await Promise.all(Array.from({length:18},(_,index)=>{
    const filename = projectPath('Project '+index),data = bytes('Project '+index);
    f.projects.set(filename,data);
    return recent.remember(filename,data);
  }));
  const before = await recent.list();
  assert.equal(before.items.length,12);
  assert.equal(before.items[0].title,'Project 17');
  assert.equal(before.items.at(-1).title,'Project 6');
  const repeated = before.items.find(item=>item.title === 'Project 9');
  await recent.remember(projectPath('Project 9'),bytes('Hernoemde titel'));
  const after = await recent.list();
  assert.equal(after.items.length,12);
  assert.equal(after.items[0].fileId,repeated.fileId);
  assert.equal(after.items[0].title,'Hernoemde titel');
  assert.equal(JSON.parse(f.files.get(f.store)).items.length,12);
});

test('damaged history is recoverable and storage failure leaves the current project available',async()=>{
  const f = fixture();
  f.files.set(f.store,'{invalid json');
  const recent = f.create();
  const invalid = await recent.list();
  assert.deepEqual(invalid.items,[]);
  assert.match(invalid.warning,/opnieuw op te bouwen/);
  const filename = projectPath('Hersteld'),data = bytes('Hersteld');
  f.projects.set(filename,data);
  await recent.remember(filename,data);
  assert.equal((await recent.list()).warning,null);
  const persisted = f.files.get(f.store);
  f.failWrites();
  const other = projectPath('Niet bewaard');
  f.projects.set(other,bytes('Niet bewaard'));
  const current = await recent.remember(other,bytes('Niet bewaard'));
  assert.match(current.warning,/niet worden bewaard/);
  assert.ok((await recent.list()).items.some(item=>item.fileId === current.item.fileId));
  assert.equal(f.files.get(f.store),persisted,'A failed metadata write preserves the existing recent-project file.');
  assert.deepEqual(f.projects.get(filename),data);
});

test('missing or invalid projects explain recovery and removing a card never deletes music',async()=>{
  const f = fixture(),recent = f.create(),filename = projectPath('Verplaatst');
  const data = bytes('Verplaatst');
  f.projects.set(filename,data);
  const saved = await recent.remember(filename,data);
  f.projects.delete(filename);
  assert.equal((await recent.list()).items[0].missing,true);
  await assert.rejects(()=>recent.open({fileId:saved.item.fileId}),/verplaatst of verwijderd/);
  f.projects.set(filename,Buffer.from('{}'));
  await assert.rejects(()=>recent.open({fileId:saved.item.fileId}),/geen ondersteund/);
  f.projects.set(filename,data);
  const removed = await recent.remove({fileId:saved.item.fileId});
  assert.deepEqual(removed.items,[]);
  assert.deepEqual(f.projects.get(filename),data);
  assert.ok(f.deleted.every(deleted=>deleted.endsWith('.recent-pending')));
  assert.throws(()=>recent.remember(filename,Buffer.from('{}')),/geen ondersteund/);
  await assert.rejects(()=>recent.remember('relative.guitarist',data),/lokaal/);
});
