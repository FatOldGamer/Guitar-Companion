'use strict';
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {build}=require('esbuild');
const base=path.resolve(__dirname,'..'),output=fs.mkdtempSync(path.join(base,'test-results','notation-review-'));
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'gc-notation-review-'));
app.setPath('userData',profile);app.setPath('sessionData',profile);app.disableHardwareAcceleration();
app.whenReady().then(async()=>{
  const source="import {renderSheet} from './src/notation.mjs';import {parseMusicXml} from './src/sources.mjs';import {arrangeScore} from './src/arrangement.mjs';Object.assign(window,{renderSheet,parseMusicXml,arrangeScore});";
  await build({stdin:{contents:source,resolveDir:base},bundle:true,platform:'browser',outfile:path.join(output,'probe.js')});
  fs.copyFileSync(path.join(base,'src/studio.css'),path.join(output,'studio.css'));
  const html=path.join(output,'index.html');
  fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="studio.css"><div id="sheet" class="sheet-root"></div><script src="probe.js"></script>');
  const win=new BrowserWindow({show:false,width:1200,height:950,title:'Guitarist Companion · Herkenningsgat drukproef',webPreferences:{sandbox:true,contextIsolation:true,offscreen:true}}),errors=[];
  win.webContents.on('console-message',event=>{if(event.level==='error')errors.push(event.message);});
  try{
    await win.loadFile(html);
    const result=await win.webContents.executeJavaScript(`(async()=>{
      const bar=(number,step,page=false)=>'<measure number="'+number+'">'+(page?'<print new-page="yes"/>':'')+'<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>'+step+'</step><octave>4</octave></pitch><duration>4</duration></note></measure>';
      const xml='<score-partwise><work><work-title>Herkenningsgat · drukproef</work-title></work><part-list><score-part id="A"><part-name>Melodie</part-name></score-part><score-part id="B"><part-name>Begeleiding</part-name></score-part></part-list><part id="A">'+bar(62,'C')+bar(62,'D',true)+bar(63,'E')+bar(64,'F')+'</part><part id="B">'+bar(62,'G')+bar(62,'A',true)+bar(64,'B')+'</part></score-partwise>';
      const score=await window.parseMusicXml(xml,{recognizedPdf:true,sourcePages:[6,7]}),target=document.querySelector('#sheet'),cases=[];
      const render=(partId,notation,editable)=>{
        const arranged=window.arrangeScore(score,partId,{mode:'original'}),before=JSON.stringify(arranged.part.notes),report=window.renderSheet(target,arranged.score,{notation,measuresPerLine:4,editable});
        const marks=[...target.querySelectorAll('.source-review-warning')].map(mark=>({text:mark.textContent,title:mark.title,aria:mark.getAttribute('aria-label'),measure:Number(mark.closest('.music-bar').dataset.measureIndex),display:getComputedStyle(mark).display,width:mark.getBoundingClientRect().width,inside:mark.getBoundingClientRect().right<=mark.closest('.music-bar').getBoundingClientRect().right+.1}));
        return {partId,notation,editable,marks,report,buttons:target.querySelectorAll('button,[role="button"]').length,notesUnchanged:before===JSON.stringify(arranged.part.notes),notes:arranged.part.notes.map(note=>[note.beat,note.midi]),reviewRequired:arranged.score.measures[2].reviewRequired};
      };
      for(const notation of ['both','tab','chords'])for(const editable of [false,true])cases.push(render('B',notation,editable));
      const unaffected=render('A','both',false);
      const strict=window.arrangeScore(score,'B',{mode:'original'});strict.score.measures[2].reviewRequired='true';window.renderSheet(target,strict.score,{notation:'both'});const stringFlagMarks=target.querySelectorAll('.source-review-warning').length;
      render('B','both',false);
      return {cases,unaffected,stringFlagMarks,sourceNotes:score.parts[1].notes.length,canonicalFlag:score.measures[2].reviewRequired??null};
    })()`);
    for(const item of result.cases){assert.equal(item.marks.length,1);const mark=item.marks[0];assert.equal(mark.measure,2);assert.equal(mark.text,'Controleer bron · p. 7');assert.match(mark.title,/maat 63.*Begeleiding.*bronpagina 7/);assert.match(mark.aria,/geen noten aangevuld/);assert.ok(mark.inside);assert.ok(mark.width>0);assert.ok(item.notesUnchanged);assert.equal(item.reviewRequired,true);assert.ok(item.report.warnings.some(message=>message.includes('geen noten aangevuld')));assert.equal(item.editable?item.buttons>0:item.buttons===0,true);}
    assert.equal(result.unaffected.marks.length,0);assert.equal(result.canonicalFlag,null);assert.equal(result.stringFlagMarks,0);assert.equal(result.sourceNotes,3);assert.deepEqual(result.cases[0].notes,[[0,67],[4,69],[12,71]]);
    win.webContents.debugger.attach('1.3');await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia',{media:'print'});
    const print=await win.webContents.executeJavaScript(`(()=>{const node=document.querySelector('.source-review-warning'),row=node.closest('.music-line'),page=node.closest('.paper');return {text:node.textContent,display:getComputedStyle(node).display,visibility:getComputedStyle(node).visibility,width:node.getBoundingClientRect().width,insideFooter:row.getBoundingClientRect().bottom<=page.querySelector('.paper-foot').getBoundingClientRect().top};})()`);
    assert.equal(print.display,'table');assert.equal(print.visibility,'visible');assert.ok(print.width>0);assert.ok(print.insideFooter);assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(output,'herkenningsgat.pdf'),await win.webContents.printToPDF({preferCSSPageSize:true,printBackground:true}));
    fs.writeFileSync(path.join(output,'preview.png'),(await win.webContents.capturePage()).toPNG());
    fs.writeFileSync(path.join(output,'report.json'),JSON.stringify({status:'passed',result,print,errors},null,2));console.log(output);
  }finally{win.destroy();}app.exit(0);
}).catch(error=>{console.error(output,error);app.exit(1);});
