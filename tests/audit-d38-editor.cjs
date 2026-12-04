'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { controls } = require('./audit-d9.cjs');

const title = 'Proef · Maten en sneltoetsen';
const modifier = { control: 2, shift: 8 };
const bar = index => `#sheet .music-bar[data-measure-index="${index}"]`;

function fixture() {
  const measures = Array.from({length:4}, (_, index) => ({
    start:index*4, length:4, numerator:4, denominator:4, label:String(index+1),
  }));
  Object.assign(measures[1], {sectionLetter:'B',sectionName:'Brug',repeatStart:true});
  Object.assign(measures[2], {repeatEnd:2});
  const notes = (first, second) => measures.flatMap(({start},index) => [
    {beat:start,duration:1,midi:first+index},
    {beat:start+2,duration:1,midi:second+index},
  ]);
  const chords = symbols => symbols.map((symbol,index) => ({symbol,beat:index*4}));
  return {
    kind:'guitarist-companion',version:1,partId:'guitar',settings:{notation:'staff'},practice:{},
    score:{title,key:'C',mode:'major',tempo:96,measures,parts:[
      {id:'guitar',name:'Gitaar',instrument:'guitar',tuning:[40,45,50,55,59,64],
        notes:notes(60,64),chords:chords(['C','Dm','G7','C'])},
      {id:'piano',name:'Piano',instrument:'other',program:0,
        notes:notes(48,55),chords:chords(['C','F','G','C'])},
    ]},
  };
}

function summarize(project) {
  const {measures,parts} = project.score;
  return {
    measures:measures.map(({start,length,numerator,denominator,sectionLetter,sectionName,repeatStart,repeatEnd}) => ({
      start,length,numerator,denominator,sectionLetter,sectionName,repeatStart,repeatEnd,
    })),
    parts:Object.fromEntries(parts.map(({id,notes,chords}) => [id, {
      notes:notes.map(({beat,midi,duration}) => [beat,midi,duration]),
      chords:chords.map(({beat,symbol}) => [beat,symbol]),
    }])),
  };
}

async function clickSheet(c,selector,modifiers=0) {
  const point=await c.read(`(() => {
    const target=${c.get(selector)};
    if(!target) return null;
    target.scrollIntoView({block:'nearest',behavior:'instant'});
    const {x,y,width,height}=target.getBoundingClientRect();
    for (const fraction of [.5,.42,.58,.35,.65]) {
      const point={x:x+width/2,y:y+height*fraction};
      if (target.contains(document.elementFromPoint(point.x,point.y))) return point;
    }
    return null;
  })()`);
  assert.ok(point,`Geen klikbare plek voor ${selector}`);
  for(const type of ['mousePressed','mouseReleased']){
    await c.wc.debugger.sendCommand('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1,modifiers});
  }
  await c.frame();
}

const selected = c => c.read('[...document.querySelectorAll("#sheet .music-bar[data-selected]")].map(bar => Number(bar.dataset.measureIndex))');
const count = c => c.read('document.querySelectorAll("#sheet .music-bar").length');

async function selectMiddle(c) {
  await clickSheet(c,`${bar(1)} [data-select-measure="1"]`);
  await clickSheet(c,`${bar(2)} [data-select-measure="2"]`,modifier.shift);
  assert.deepEqual(await selected(c),[1,2]);
}

async function saveSnapshot(c,file) {
  await c.key('s','KeyS',modifier.control);
  await c.until(`${c.get('#project-state')}?.textContent.trim()==='Opgeslagen'`,'Toetsenbewerking is opgeslagen');
  return summarize(JSON.parse(await fs.readFile(file,'utf8')));
}

async function restore(c,file,baseline) {
  await c.key('z','KeyZ',modifier.control);
  assert.equal(await count(c),4);
  assert.deepEqual(await saveSnapshot(c,file),baseline,'Ctrl+Z herstelt beide partijen en alle maatkenmerken.');
}

async function checkInsert(c,file,baseline,before) {
  await selectMiddle(c);
  const index=before?1:3;
  await c.key(before?'B':'b','KeyB',modifier.control | (before?modifier.shift:0));
  assert.equal(await count(c),5);
  assert.deepEqual(await selected(c),[index]);
  const modified=await saveSnapshot(c,file);
  const restoredPositions=baseline.measures.map((measure,position)=>({...measure,start:(position+(position>=index?1:0))*4}));
  assert.deepEqual(modified.measures.filter((_,position)=>position!==index),restoredPositions);
  assert.deepEqual(modified.measures[index],{
    start:index*4,length:4,numerator:4,denominator:4,sectionLetter:undefined,sectionName:undefined,
    repeatStart:undefined,repeatEnd:undefined,
  });
  for(const [id,contents] of Object.entries(baseline.parts)){
    const slide=([beat,...values])=>[beat+(beat>=index*4?4:0),...values];
    assert.deepEqual(modified.parts[id],{notes:contents.notes.map(slide),chords:contents.chords.map(slide)});
  }
  const name=before?'lege-maat-ervoor':'lege-maat-erna';
  await c.screenshot(name);
  await restore(c,file,baseline);
  return {shortcut:before?'Ctrl+Shift+B':'Ctrl+B',insertedMeasure:index+1,partCount:2,undo:true};
}

async function checkClearAndRemove(c,file,baseline) {
  await selectMiddle(c);
  await c.key('Delete','Delete',modifier.shift);
  assert.equal(await count(c),4);
  assert.deepEqual(await selected(c),[1,2]);
  const cleared=await saveSnapshot(c,file);
  const outside=([beat])=>beat<4||beat>=12;
  assert.deepEqual(cleared.measures,baseline.measures);
  assert.deepEqual(cleared.parts.piano,baseline.parts.piano);
  assert.deepEqual(cleared.parts.guitar,{
    notes:baseline.parts.guitar.notes.filter(outside),
    chords:baseline.parts.guitar.chords.filter(outside),
  });
  await c.screenshot('maten-in-partij-leeggemaakt');
  await restore(c,file,baseline);

  await selectMiddle(c);
  await c.key('Delete','Delete',modifier.control);
  assert.equal(await count(c),2);
  const removed=await saveSnapshot(c,file);
  assert.deepEqual(removed.measures,[baseline.measures[0],{...baseline.measures[3],start:4}]);
  for(const [id,contents] of Object.entries(baseline.parts)){
    const slide=([beat,...values])=>[beat>=12?beat-8:beat,...values];
    assert.deepEqual(removed.parts[id],{notes:contents.notes.filter(outside).map(slide),chords:contents.chords.filter(outside).map(slide)});
  }
  await restore(c,file,baseline);
  return {cleared:[2,3],keptOtherPart:true,keptStructure:true,removed:[2,3],removedFromBothParts:true,undo:true};
}

async function checkStaffNote(c,file,baseline) {
  const slot = `${bar(0)} [data-entry-kind="staff"][data-entry-beat="1"]`;
  await clickSheet(c,slot);
  await c.key('1','Digit1');
  const inserted = await saveSnapshot(c,file);
  assert.equal(inserted.parts.guitar.notes.length,baseline.parts.guitar.notes.length+1);
  assert.deepEqual(inserted.measures,baseline.measures);
  assert.deepEqual(inserted.parts.piano,baseline.parts.piano);
  await clickSheet(c,`${slot}[data-entry-note-id]`);
  await c.key('Delete','Delete');
  const removed=await saveSnapshot(c,file);
  assert.deepEqual(removed,baseline,'Delete verwijdert alleen de zojuist ingevoegde noot.');
  await c.key('z','KeyZ',modifier.control);
  assert.deepEqual(await saveSnapshot(c,file),inserted,'De noot komt terug na Ctrl+Z.');
  return {insertedOneNote:true,deleteKeptStructure:true,keptOtherPart:true,undo:true};
}

async function runAuditD38Editor({app,win,dialog,output}) {
  const report={status:'running',version:app.getVersion(),packaged:app.isPackaged,visible:win.isVisible()};
  const c=controls(win,output),originalOpen=dialog.showOpenDialog;
  try{
    win.setContentSize(1424,921);
    if(process.argv.includes('--visible-tool-windows'))win.show();
    report.visible=win.isVisible();
    c.wc.debugger.attach('1.3');
    const file=path.join(output,'proef-maten.guitarist'),original=fixture();
    await fs.writeFile(file,JSON.stringify(original));
    dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});
    await c.click(c.actions('d5-project-menu'));
    await c.click('dialog[open] [value=open-project]');
    await c.until(`${c.get('.workspace-title h1')}?.textContent===${JSON.stringify(title)}`,'Het proefstuk is geopend');
    await c.click(c.actions('station:write'));
    const baseline=summarize(original);
    report.insertAfter=await checkInsert(c,file,baseline,false);
    report.insertBefore=await checkInsert(c,file,baseline,true);
    report.clearAndRemove=await checkClearAndRemove(c,file,baseline);
    report.staffNote=await checkStaffNote(c,file,baseline);
    report.status='passed';
  }catch(error){
    report.status='failed';
    report.error=error.stack;
    await c.screenshot('fout').catch(()=>{});
  }finally{
    dialog.showOpenDialog=originalOpen;
    if(c.wc.debugger.isAttached())c.wc.debugger.detach();
    await fs.writeFile(path.join(output,'audit-d38-editor.json'),JSON.stringify(report,null,2)+'\n');
  }
  return report.status==='passed'?0:1;
}

module.exports={runAuditD38Editor};
