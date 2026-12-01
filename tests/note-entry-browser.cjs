'use strict';
const {app,BrowserWindow}=require('electron');
const {build}=require('esbuild');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const base=path.resolve(__dirname,'..'),output=fs.mkdtempSync(path.join(base,'test-results','note-entry-browser-'));
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'gc-note-entry-')));app.disableHardwareAcceleration();
const source=String.raw`
import {renderSheet} from './src/notation.mjs';
import {arrangeScore,createArrangementOptions} from './src/arrangement.mjs';
import {createNoteEntryController,entryCursorMatches} from './src/note-entry.mjs';
import {applyArrangedCompositionOperation} from './src/composition-session.mjs';
window.probe=async()=>{
 const root=document.querySelector('.sheet-root'),grid=[{start:0,length:4,numerator:4,denominator:4}],report={instruments:[]};
 for(const part of [
  {id:'g',name:'Gitaar',instrument:'guitar',tuning:[40,45,50,55,59,64],notes:[{beat:0,duration:1,midi:64,string:1,fret:0,editId:'n0'}]},
  {id:'b',name:'Bas',instrument:'bass',program:33,tuning:[28,33,38,43],clef:'bass',notes:[{beat:0,duration:1,midi:28,string:4,fret:0,editId:'n0'}]},
  {id:'a',name:'Altviool',instrument:'other',program:41,clef:'alto',notes:[{beat:0,duration:1,midi:60,editId:'n0'}]},
  {id:'t',name:'Tenorsleutel',instrument:'other',program:42,clef:'tenor',notes:[{beat:0,duration:1,midi:60,editId:'n0'}]},
  {id:'d',name:'Drums',instrument:'drums',notes:[{beat:0,duration:1,midi:38,unpitched:true,editId:'n0'}]},
 ]){
  const result=renderSheet(root,{title:part.name,key:'C',tempo:90,measures:grid,parts:[{...part,chords:[],composed:true}]},{notation:'both',editable:true});
  report.instruments.push({id:part.id,warnings:result.warnings,credit:root.querySelector('.paper-credit')?.textContent,staff:root.querySelectorAll('svg[data-entry-surface="staff"]').length,tab:root.querySelectorAll('svg[data-entry-surface="tab"]').length,clef:root.querySelector('svg[data-entry-surface="staff"]')?.dataset.entryClef,strings:root.querySelector('svg[data-entry-surface="tab"]')?.dataset.entryStringCount,noteTargets:root.querySelectorAll('[data-entry-note-id]').length,emptyTargets:root.querySelectorAll('[data-entry-grid] [data-entry-kind]').length,invalidSvg:[...root.querySelectorAll('svg')].some(svg=>/NaN|undefined/.test(svg.outerHTML))});
 }
 let score={title:'Lege invoer',key:'C',tempo:90,measures:grid,parts:[{id:'g',name:'Gitaar',instrument:'guitar',tuning:[40,45,50,55,59,64],notes:[],chords:[],composed:true}]},settings=createArrangementOptions(score,'g',{mode:'original'}),arranged=arrangeScore(score,'g',settings),errors=[];
 const draw=()=>renderSheet(root,arranged.score,{...settings,editable:true,notation:'both'});draw();
 const controller=createNoteEntryController({getContext:()=>({part:arranged.part,score:arranged.score,settings}),onError:e=>errors.push(e.message),onCursor:cursor=>{for(const el of root.querySelectorAll('[data-entry-kind]'))if(entryCursorMatches(el,cursor)){el.dataset.entryCursor='true';el.focus({preventScroll:true});break;}},apply:request=>{const result=applyArrangedCompositionOperation(score,'g',arranged,settings,request.selection,request.operation);if(result.changed){score=result.score;settings=result.settings;arranged=arrangeScore(score,'g',settings);draw();}return result;}});
 const empty=root.querySelector('[data-entry-kind="staff"]'),bounds=empty.getBoundingClientRect();controller.selectFromTarget(empty,{clientX:bounds.x+bounds.width/2,clientY:bounds.y+bounds.height/2});
 const press=async key=>{controller.handleKey({key,target:root,preventDefault(){}});await controller.idle();};
 await press('1');await press('ArrowUp');report.staffEntry={midi:score.parts[0].notes[0]?.midi,duration:score.parts[0].notes[0]?.duration,selected:root.querySelectorAll('[data-entry-cursor]').length};
 const tab=root.querySelector('[data-entry-kind="tab"][data-entry-string="2"]');controller.selectFromTarget(tab);await press('0');report.tabEntry={notes:score.parts[0].notes.map(n=>[n.midi,n.string,n.fret]),errors};
 return report;
};`;
app.whenReady().then(async()=>{
 await build({stdin:{contents:source,resolveDir:base},bundle:true,platform:'browser',outfile:path.join(output,'probe.js')});
 fs.copyFileSync(path.join(base,'src','studio.css'),path.join(output,'studio.css'));fs.writeFileSync(path.join(output,'index.html'),'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="studio.css"><div class="sheet-root"></div><script src="probe.js"></script>');
 const win=new BrowserWindow({show:false,width:1200,height:900,webPreferences:{sandbox:true,contextIsolation:true,offscreen:true}});await win.loadFile(path.join(output,'index.html'));
 const report=await win.webContents.executeJavaScript('window.probe()');fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2));
 for(const row of report.instruments){assert.equal(row.staff,1,row.id);assert.equal(row.tab,['g','b'].includes(row.id)?1:0,row.id);assert.equal(row.invalidSvg,false,row.id);assert.ok(row.noteTargets>0,row.id);assert.ok(row.emptyTargets>0,row.id);}
 assert.deepEqual(report.instruments.map(r=>r.clef),['treble','bass','alto','tenor','percussion']);assert.equal(report.instruments.find(r=>r.id==='b').strings,'4');assert.equal(report.staffEntry.midi,60);assert.equal(report.staffEntry.duration,1);assert.deepEqual(report.tabEntry.errors,[]);assert.ok(report.tabEntry.notes.some(n=>n[0]===59&&n[1]===2&&n[2]===0));
 for(const id of ['b','a','t'])assert.match(report.instruments.find(r=>r.id===id).credit,/Concertnotatie · klinkende tonen/);assert.match(report.instruments.find(r=>r.id==='g').credit,/Noten klinken een octaaf lager/);
 console.log(output);app.quit();
}).catch(error=>{console.error(output,error);app.exit(1);});
