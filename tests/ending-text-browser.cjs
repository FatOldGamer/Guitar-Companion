'use strict';
const {app,BrowserWindow}=require('electron');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {build}=require('esbuild');
const base=path.resolve(__dirname,'..');
const output=fs.mkdtempSync(path.join(base,'test-results','ending-text-browser-'));
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'gc-endings-'));
app.setPath('userData',profile);app.setPath('sessionData',profile);app.disableHardwareAcceleration();
app.whenReady().then(async()=>{
  await build({stdin:{contents:`import{renderSheet}from'./src/notation.mjs';window.renderSheet=renderSheet;`,resolveDir:base},bundle:true,platform:'browser',outfile:path.join(output,'probe.js')});
  fs.copyFileSync(path.join(base,'src/studio.css'),path.join(output,'studio.css'));
  fs.writeFileSync(path.join(output,'index.html'),'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="studio.css"><div class="sheet-root"></div><script src="probe.js"></script>');
  const win=new BrowserWindow({show:false,width:1200,height:1100,webPreferences:{sandbox:true,contextIsolation:true,offscreen:true}});
  try{
    await win.loadFile(path.join(output,'index.html'));
    const result=await win.webContents.executeJavaScript(`(()=>{
      const score={title:'Brongetrouwe eindes',key:'C',tempo:120,
        measures:Array.from({length:8},(_,i)=>({start:i*4,length:4,numerator:4,denominator:4,label:String(i+1),
          ...[{repeatStart:true},{},{volta:[1],endingText:''},{volta:[1],endingText:'',repeatEnd:2},
          {volta:[2],endingText:'Laatste maal'},{volta:[2],endingText:'Laatste maal'},
          {endingText:'Last time after collective TRP break; continue together'},{}][i]})),
        parts:[{id:'g',name:'Gitaar',instrument:'guitar',notes:Array.from({length:8},(_,i)=>({beat:i*4,duration:4,midi:60+i,string:2,fret:1+i})),chords:[]}]};
      const target=document.querySelector('.sheet-root');
      const result=window.renderSheet(target,score,{notation:'both',measuresPerLine:3,variationSize:150,margin:30});
      const marks=[...target.querySelectorAll('[data-ending-bracket]')].map(node=>{
        const rect=node.getBoundingClientRect(),text=node.querySelector('.ending-label'),box=text?.getBoundingClientRect(),row=node.closest('.music-line').getBoundingClientRect();
        return {measure:Number(node.closest('.music-bar').dataset.measure),text:node.textContent,label:node.dataset.endingText,
          border:getComputedStyle(node).borderTopWidth,start:node.dataset.voltaStart==='true',end:node.dataset.voltaEnd==='true',
          accessible:node.getAttribute('aria-hidden')!=='true',inside:!box||box.bottom<=rect.bottom+.5&&box.right<=row.right+.5};
      });
      return {pages:result.pages,marks,blankHiddenUnicode:target.textContent.includes('\\u200b'),
        falseBracket:target.querySelector('[data-measure="1"] [data-ending-bracket]')!==null,
        notes:target.querySelectorAll('.engraving.tab .vf-tabnote').length};
    })()`);
    assert.equal(result.marks.length,5);
    assert.deepEqual(result.marks.filter(m=>m.measure===3||m.measure===4).map(m=>m.text),['','']);
    assert.ok(result.marks.every(m=>m.border==='1px'&&m.accessible&&m.inside));
    assert.equal(result.falseBracket,false);assert.equal(result.blankHiddenUnicode,false);
    assert.ok(result.marks.some(m=>m.text==='Laatste maal'));
    assert.ok(result.marks.some(m=>m.text==='Last time after collective TRP break; continue together'));
    assert.equal(result.notes,8);
    const pdf=await win.webContents.printToPDF({preferCSSPageSize:true,printBackground:true});
    assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
    fs.writeFileSync(path.join(output,'Letterlijke eindes.pdf'),pdf);
    fs.writeFileSync(path.join(output,'screen.png'),(await win.webContents.capturePage()).toPNG());
    fs.writeFileSync(path.join(output,'report.json'),JSON.stringify({status:'passed',...result},null,2));
    console.log(output);
  }finally{win.destroy();}
  app.exit(0);
}).catch(error=>{console.error(output,error);app.exit(1);});
