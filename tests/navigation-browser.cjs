'use strict';
const {app,BrowserWindow}=require('electron');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {build}=require('esbuild');
const base=path.resolve(__dirname,'..');
const output=fs.mkdtempSync(path.join(base,'test-results','navigation-browser-'));
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'gc-nav-'));
app.setPath('userData',profile);
app.setPath('sessionData',profile);
app.disableHardwareAcceleration();
app.whenReady().then(async()=>{
  const source=`import{renderSheet}from'./src/notation.mjs';import{arrangeScore}from'./src/arrangement.mjs';window.renderSheet=renderSheet;window.arrangeScore=arrangeScore;`;
  await build({stdin:{contents:source,resolveDir:base},bundle:true,platform:'browser',outfile:path.join(output,'probe.js')});
  fs.copyFileSync(path.join(base,'src/studio.css'),path.join(output,'studio.css'));
  fs.writeFileSync(path.join(output,'index.html'),'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="studio.css"><div class="sheet-root"></div><script src="probe.js"></script>');
  const win=new BrowserWindow({show:false,width:1200,height:900,webPreferences:{sandbox:true,contextIsolation:true,offscreen:true}});
  try{
    await win.loadFile(path.join(output,'index.html'));
    const result=await win.webContents.executeJavaScript(`(()=>{
      const marks=[{segno:true},{toCoda:true,toCodaText:'To Coda'},{dalSegno:'coda',navigationText:'D.S. AL CODA',text:'D.S. AL CODA'},{coda:true,fine:true,fineText:'FINE',text:'FINE'}];
      const score={title:'Bronroute',tempo:120,key:'C',measures:marks.map((m,i)=>({start:i*4,length:4,numerator:4,denominator:4,label:String(i+1),...m})),parts:[{id:'g',name:'Gitaar',instrument:'guitar',notes:marks.map((_,i)=>({beat:i*4,duration:4,midi:60+i})),chords:[]}]};
      const arranged=window.arrangeScore(score,'g',{mode:'original'});
      const target=document.querySelector('.sheet-root');
      const rendered=window.renderSheet(target,arranged.score,{notation:'both',measuresPerLine:4,editable:true});
      const segno=target.querySelector('[data-segno] svg[data-segno-glyph]');
      const ink=segno.getBBox(),view=segno.viewBox.baseVal;
      const marksResult=[...target.querySelectorAll('[data-navigation-mark]')].map(mark=>({kind:mark.dataset.navigationMark,text:mark.textContent,inside:mark.getBoundingClientRect().right<=mark.closest('.music-bar').getBoundingClientRect().right+.1}));
      return {pages:rendered.pages,segnoPaths:segno.querySelectorAll('path').length,segnoInk:[ink.x,ink.y,ink.width,ink.height],segnoView:[view.width,view.height],
        segnoInside:ink.x>=-.1&&ink.y>=-.1&&ink.x+ink.width<=view.width+.1&&ink.y+ink.height<=view.height+.1,
        coda:target.querySelectorAll('[data-coda] svg[data-coda-glyph]').length,marks:marksResult,
        duplicateText:target.querySelectorAll('.measure-text').length,
        toCoda:target.querySelector('[data-to-coda-mark]').textContent,notes:target.querySelectorAll('.engraving.tab .vf-tabnote').length};
    })()`);
    assert.ok(result.segnoPaths>0&&result.segnoInside,'Het echte segnoteken past volledig in zijn SVG.');
    assert.equal(result.coda,1);
    assert.deepEqual(result.marks.map(mark=>[mark.kind,mark.text]),[['navigation','D.S. AL CODA'],['fine','FINE']]);
    assert.ok(result.marks.every(mark=>mark.inside));
    assert.equal(result.duplicateText,0);
    assert.equal(result.toCoda,'To Coda');
    assert.equal(result.notes,4);
    const pdf=await win.webContents.printToPDF({preferCSSPageSize:true,printBackground:true});
    assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
    fs.writeFileSync(path.join(output,'Bronroute.pdf'),pdf);
    fs.writeFileSync(path.join(output,'report.json'),JSON.stringify({status:'passed',...result},null,2));
    console.log(output);
  }finally{win.destroy();}
  app.exit(0);
}).catch(error=>{console.error(output,error);app.exit(1);});
