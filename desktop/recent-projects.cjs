'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const {randomUUID} = require('node:crypto');

const maximum = 12;
const pathKey = filename => process.platform === 'win32' ? filename.toLowerCase() : filename;
const titleText = value => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,240);
const isProjectPath = filename => typeof filename === 'string' && path.isAbsolute(filename) &&
  ['.guitarist','.json'].includes(path.extname(filename).toLowerCase());

function projectTitle(bytes) {
  let project;
  try { project = JSON.parse(Buffer.from(bytes).toString('utf8')); } catch { /* Handled below. */ }
  if (project?.kind !== 'guitarist-companion' || project.version !== 1 ||
    !project.score || typeof project.score.title !== 'string' || !Array.isArray(project.score.parts)) {
    const error = new Error('Dit bestand is geen ondersteund Guitarist Companion-project.');
    error.code = 'INVALID_PROJECT';
    throw error;
  }
  const displayTitle=typeof project.settings?.title==='string'?titleText(project.settings.title):'';
  return displayTitle||titleText(project.score.title);
}

/** Only the trusted file picker and successful project saves register paths. */
function createRecentProjects({directory,readProject,filesystem = fs,now = ()=>new Date().toISOString()} = {}) {
  if (typeof directory !== 'string' || !path.isAbsolute(directory) || typeof readProject !== 'function') {
    throw new Error('De lokale projectgeschiedenis is niet beschikbaar.');
  }
  const store = path.join(directory,'recent-projects.json');
  let entries = [],lastOpenFolder,warning = null,loaded,queue = Promise.resolve();
  const publicItem = item => ({
    fileId:item.fileId,name:path.basename(item.path),title:item.title || path.basename(item.path,path.extname(item.path)),
    location:path.dirname(item.path),lastOpened:item.lastOpened,
  });
  const sorted = rows => {
    const unique = new Map();
    for (const item of [...rows].sort((a,b)=>Date.parse(b.lastOpened)-Date.parse(a.lastOpened))) {
      const key = pathKey(item.path);
      if (!unique.has(key)) unique.set(key,item);
    }
    return [...unique.values()].slice(0,maximum);
  };
  async function load() {
    loaded ??= (async()=>{
      try {
        const info = await filesystem.stat(store);
        if (!info.isFile() || info.size > 65536) throw new Error('Ongeldige projectgeschiedenis.');
        const data = JSON.parse(await filesystem.readFile(store,'utf8'));
        if (data.version !== 1 || !Array.isArray(data.items) || data.items.length > maximum ||
          data.items.some(item=>!item || !isProjectPath(item.path) ||
            typeof item.fileId !== 'string' || !/^[a-f0-9-]{36}$/i.test(item.fileId) ||
            typeof item.title !== 'string' || item.title.length > 240 ||
            typeof item.lastOpened !== 'string' || !Number.isFinite(Date.parse(item.lastOpened))) ||
          new Set(data.items.map(item=>item.fileId)).size !== data.items.length) throw new Error('Ongeldige projectgeschiedenis.');
        entries = sorted(data.items);
        if (typeof data.lastOpenFolder === 'string' && path.isAbsolute(data.lastOpenFolder)) lastOpenFolder = data.lastOpenFolder;
      } catch (error) {
        entries = [];
        if (error.code !== 'ENOENT') warning = 'De lijst met recente projecten kon niet worden gelezen. Open je project via Project openen om de lijst opnieuw op te bouwen.';
      }
    })();
    await loaded;
  }
  async function persist() {
    const pending = path.join(directory,`.${randomUUID()}.recent-pending`);
    try {
      await filesystem.mkdir(directory,{recursive:true});
      await filesystem.writeFile(pending,JSON.stringify({version:1,items:entries,lastOpenFolder}),{flag:'wx'});
      await filesystem.rename(pending,store);
      warning = null;
    } catch {
      warning = 'Je project is beschikbaar, maar de lijst met recente projecten kon niet worden bewaard.';
    } finally { await filesystem.unlink(pending).catch(()=>{}); }
  }
  function change(work) {
    const next = queue.then(async()=>{await load();return work();});
    queue = next.catch(()=>{});
    return next;
  }
  async function list() {
    await load();
    await queue;
    const items = await Promise.all(entries.map(async item=>{
      let missing = false;
      try { missing = !(await filesystem.stat(item.path)).isFile(); }
      catch { missing = true; }
      return {...publicItem(item),missing};
    }));
    return {items,warning};
  }
  function remember(filename,bytes) {
    if (!isProjectPath(filename)) return Promise.reject(new Error('Kies een lokaal Guitarist Companion-project.'));
    return recordProject(filename,projectTitle(bytes));
  }
  function recordProject(filename,title,{opened=false}={}) {
    const destination = path.normalize(filename);
    return change(async()=>{
      if (opened) lastOpenFolder = path.dirname(destination);
      const previous = entries.find(item=>pathKey(item.path) === pathKey(destination));
      const item = {fileId:previous?.fileId ?? randomUUID(),path:destination,title,lastOpened:now()};
      entries = sorted([item,...entries.filter(row=>pathKey(row.path) !== pathKey(destination))]);
      await persist();
      return {item:publicItem(item),warning};
    });
  }
  async function open(request = {}, {deferRemember=false}={}) {
    const fileId = request?.fileId;
    await load();
    await queue;
    const item = entries.find(item=>typeof fileId === 'string' && item.fileId === fileId);
    if (!item) throw new Error('Kies een project uit de lijst met recente projecten.');
    let bytes;
    try { bytes = await readProject(item.path); }
    catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') throw new Error('Dit recente project is verplaatst of verwijderd. Zoek het opnieuw via Project openen.');
      throw new Error('Dit recente project kon niet worden gelezen. Open het opnieuw via Project openen.');
    }
    const title=projectTitle(bytes);
    if(deferRemember)return {filename:item.path,bytes,title};
    const result = await recordProject(item.path,title,{opened:true});
    return {name:path.basename(item.path),bytes,recentWarning:result.warning};
  }
  function openedFile(filename,title) {
    if(title!==undefined&&isProjectPath(filename))return recordProject(filename,title,{opened:true});
    return change(async()=>{
      const folder=path.dirname(filename);
      if(lastOpenFolder===folder)return;
      lastOpenFolder=folder;
      await persist();
    });
  }
  async function openFolder() {
    await load();
    await queue;
    const folder=lastOpenFolder??(entries.length?path.dirname(entries[0].path):undefined);
    if(!folder)return undefined;
    try { return (await filesystem.stat(folder)).isDirectory() ? folder : undefined; }
    catch { return undefined; }
  }
  function remove(request = {}) {
    const fileId = request?.fileId;
    return change(async()=>{
      if (!entries.some(item=>typeof fileId === 'string' && item.fileId === fileId)) throw new Error('Kies een project uit de lijst met recente projecten.');
      entries = entries.filter(item=>item.fileId !== fileId);
      await persist();
      return {items:entries.map(publicItem),warning};
    });
  }
  return {list,remember,open,remove,openedFile,openFolder};
}

module.exports = {createRecentProjects,isProjectPath,projectTitle};
