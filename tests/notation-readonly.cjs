'use strict';
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const assert=require('node:assert/strict');
const {build}=require('esbuild');
const base=path.resolve(__dirname,'..'),output=fs.mkdtempSync(path.join(base,'test-results','notation-readonly-'));
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'gc-readonly-')));app.disableHardwareAcceleration();
app.whenReady().then(async()=>{
  await build({stdin:{contents:"import {renderSheet} from './src/notation.mjs';window.renderSheet=renderSheet;",resolveDir:base},bundle:true,platform:'browser',outfile:path.join(output,'probe.js')});
  fs.copyFileSync(path.join(base,'src/studio.css'),path.join(output,'studio.css'));
  const index=path.join(output,'index.html');
  fs.writeFileSync(index,'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="studio.css"><div id="sheet" class="sheet-root"></div><script src="probe.js"></script>');
  const win=new BrowserWindow({show:false,width:1200,height:900,title:'Guitarist Companion · Alleen-lezen test',webPreferences:{sandbox:true,contextIsolation:true,offscreen:true}});
  const errors=[];win.webContents.on('console-message',event=>{if(event.level==='error')errors.push(event.message);});
  try{
    await win.loadFile(index);
    const result=await win.webContents.executeJavaScript(`(()=>{
      const target=document.querySelector('#sheet'),score={title:'Alleen-lezen contract',key:'C',tempo:90,measures:[0,4].map(start=>({start,length:4,numerator:4,denominator:4})),parts:[{id:'g',name:'Gitaar',instrument:'guitar',tuning:[40,45,50,55,59,64],chords:[{beat:0,symbol:'C',editId:'chord:0'},{beat:4,symbol:'G7',editId:'chord:1'}],notes:[{beat:0,duration:4,midi:64,string:1,fret:0,editId:'source:0'},{beat:4,duration:4,midi:67,string:1,fret:3,editId:'source:1'}]}]};
      const cases=[];
      for(const editable of [undefined,false,'true',true]){
        let actions=0;
        const result=window.renderSheet(target,score,{notation:'both',measuresPerLine:2,editable});
        const listener=event=>{if(event.target.closest('[data-select-measure],[data-chord-beat],[data-note-id],[data-action]'))actions++;};
        target.addEventListener('click',listener);
        const labels=[...target.querySelectorAll('.bar-index,.chord-symbol')];
        for(const label of labels)label.dispatchEvent(new MouseEvent('click',{bubbles:true}));
        for(const note of target.querySelectorAll('[data-render-note-id],[data-note-id]'))note.dispatchEvent(new MouseEvent('click',{bubbles:true}));
        target.removeEventListener('click',listener);
        cases.push({editable:editable===undefined?'omitted':editable,pages:result.pages,measures:result.measures,actions,
          nativeButtons:target.querySelectorAll('button').length,roles:target.querySelectorAll('[role="button"]').length,
          tabstops:target.querySelectorAll('button,input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])').length,
          handlers:target.querySelectorAll('[data-select-measure],[data-chord-beat],[data-note-id],[data-chord-id],[data-action]').length,
          noteMetadata:target.querySelectorAll('[data-render-note-id]').length,
          chordMetadata:target.querySelectorAll('[data-render-chord-beat]').length,
          labelTags:labels.map(node=>node.tagName),labelWidths:labels.map(node=>node.getBoundingClientRect().width),
          noteEvents:[...target.querySelectorAll('[data-rhythmic-positions]')].map(svg=>JSON.parse(svg.dataset.rhythmicPositions))});
      }
      return cases;
    })()`);
    fs.writeFileSync(path.join(output,'report.json'),JSON.stringify({cases:result,errors},null,2));
    const editable=result.at(-1);
    for(const readonly of result.slice(0,-1)){
      assert.equal(readonly.nativeButtons,0);assert.equal(readonly.roles,0);assert.equal(readonly.tabstops,0);assert.equal(readonly.handlers,0);assert.equal(readonly.actions,0);
      assert.equal(readonly.chordMetadata,2);assert.ok(readonly.noteMetadata>=4);
      assert.deepEqual(readonly.labelTags,['SPAN','SPAN','SPAN','SPAN']);
      assert.deepEqual(readonly.noteEvents,editable.noteEvents);assert.deepEqual(readonly.labelWidths,editable.labelWidths);assert.equal(readonly.pages,editable.pages);
    }
    assert.equal(editable.nativeButtons,4);assert.ok(editable.roles>=4);assert.ok(editable.actions>=8);assert.ok(editable.tabstops>=8);
    assert.deepEqual(errors,[]);
    console.log(output);
  }finally{win.destroy();}app.exit(0);
}).catch(error=>{console.error(output,error);app.exit(1);});
