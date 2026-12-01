'use strict';
const {app,BrowserWindow}=require('electron');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {build}=require('esbuild');
const base=path.resolve(__dirname,'..');
const output=fs.mkdtempSync(path.join(base,'test-results','grip-renderer-'));
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'gc-grip-renderer-'));
app.setPath('userData',profile);app.setPath('sessionData',profile);app.disableHardwareAcceleration();

app.whenReady().then(async()=>{
  const source=`import {renderSheet} from './src/notation.mjs';window.renderSheet=renderSheet;`;
  await build({stdin:{contents:source,resolveDir:base},bundle:true,platform:'browser',outfile:path.join(output,'probe.js')});
  fs.copyFileSync(path.join(base,'src','studio.css'),path.join(output,'studio.css'));
  const index=path.join(output,'index.html');
  fs.writeFileSync(index,'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="studio.css"><div id="sheet" class="sheet-root"></div><script src="probe.js"></script>');
  const win=new BrowserWindow({show:false,width:1200,height:950,title:'Guitarist Companion · Vingerzettingtest',webPreferences:{sandbox:true,contextIsolation:true,offscreen:true}});
  const errors=[];win.webContents.on('console-message',event=>{if(event.level==='error')errors.push(event.message);});
  try {
    await win.loadFile(index);
    const report=await win.webContents.executeJavaScript(`(()=>{
      const target=document.querySelector('#sheet'), tuning=[40,45,50,55,59,64],frets=[null,3,2,0,1,0];
      const score={title:'Vingerzetting · drukproef',key:'C',tempo:90,measures:[0,4,8].map(start=>({start,length:4,numerator:4,denominator:4})),parts:[{id:'g',name:'Gitaar',instrument:'guitar',tuning,chords:[{beat:0,symbol:'C'},{beat:4,symbol:'C'},{beat:8,symbol:'G7'}],notes:[0,4].flatMap(beat=>frets.flatMap((fret,index)=>fret===null?[]:[{beat,duration:4,midi:tuning[index]+fret,string:6-index,fret,role:'accompaniment',chord:'C'}]))}]};
      const settings={notation:'chords',chordGripDisplay:'both',chordGripPlacement:'above',measuresPerLine:3};
      const summarize=()=>({
        inline:[...target.querySelectorAll('.inline-chord-grip')].map(svg=>({source:svg.dataset.gripSource,beat:Number(svg.dataset.gripBeat),frets:JSON.parse(svg.dataset.gripFrets),fingers:svg.dataset.gripFingers?JSON.parse(svg.dataset.gripFingers):null,
          labels:[...svg.querySelectorAll('[data-grip-finger]')].map(text=>[Number(text.dataset.gripFingerString),text.textContent]),
          bounds:[svg.getBBox().y,svg.getBBox().height,Number(svg.getAttribute('viewBox').split(' ')[3])],inside:svg.getBBox().y>=-0.01&&svg.getBBox().y+svg.getBBox().height<=Number(svg.getAttribute('viewBox').split(' ')[3])+0.01})),
        legend:[...target.querySelectorAll('.chord-legend-item')].map(cell=>({symbol:cell.dataset.legendChord,label:cell.querySelector('.legend-grip-measure')?.textContent,fingers:cell.querySelector('[data-grip-fingers]')?.dataset.gripFingers})),
        key:target.querySelector('.paper-grip-fingers-key')?.textContent,
        pagesInside:[...target.querySelectorAll('.paper')].every(page=>[...page.querySelectorAll('.music-line')].every(row=>row.getBoundingClientRect().bottom<=page.querySelector('.paper-foot').getBoundingClientRect().top))
      });
      const baseline=window.renderSheet(target,score,settings),legacy=summarize();
      const fingeringOverrides=[{beat:0,fingers:[0,3,0,0,0,0]},{beat:4,fingers:[0,4,0,0,0,0]},{beat:8,fingers:[0,1,0,0,0,0]}];
      const result=window.renderSheet(target,score,{...settings,fingeringOverrides}),manual=summarize();
      const manualHtml=target.innerHTML;
      const invalidResult=window.renderSheet(target,score,{...settings,fingeringOverrides:[{beat:0,fingers:[0,1,0,0,4,0]}]}),invalid=summarize();
      target.innerHTML=manualHtml;
      return {baseline,legacy,result,manual,invalidResult,invalid};
    })()`);
    fs.writeFileSync(path.join(output,'report.json'),JSON.stringify({...report,errors,status:'running-checks'},null,2));
    assert.equal(report.legacy.inline.length,3);
    assert.ok(report.legacy.inline.every(row=>row.fingers===null));
    assert.equal(report.legacy.key,undefined);
    assert.equal(report.manual.inline.filter(row=>row.fingers).length,2);
    assert.deepEqual(report.manual.inline.slice(0,2).map(row=>row.fingers[1]),[3,4]);
    assert.deepEqual(report.manual.inline[0].frets,report.legacy.inline[0].frets);
    assert.deepEqual(report.manual.inline[1].frets,report.legacy.inline[1].frets);
    assert.equal(report.manual.inline[2].source,'suggested');
    assert.equal(report.manual.inline[2].fingers,null);
    assert.deepEqual(report.manual.legend.filter(row=>row.fingers).map(row=>row.label),['Maat 1','Maat 2']);
    assert.ok(report.manual.inline.every(row=>row.inside));
    assert.ok(report.manual.pagesInside);
    assert.match(report.manual.key,/cijfer links is de fret.*onder de snaren zijn vingers/);
    assert.ok(report.result.warnings.some(warning=>warning.includes('geen gelijktijdig gespeelde')));
    assert.ok(report.invalid.inline.every(row=>row.fingers===null));
    assert.ok(report.invalidResult.warnings.some(warning=>warning.includes('Handmatige vingerzetting')));
    assert.deepEqual(errors,[]);
    const pdf=await win.webContents.printToPDF({preferCSSPageSize:true,printBackground:true});
    fs.writeFileSync(path.join(output,'handmatige-vingers.pdf'),pdf);
    fs.writeFileSync(path.join(output,'preview.png'),(await win.webContents.capturePage()).toPNG());
    fs.writeFileSync(path.join(output,'report.json'),JSON.stringify({...report,errors,status:'passed'},null,2));
    console.log(output);
  }finally{win.destroy();}
  app.exit(0);
}).catch(error=>{console.error(output,error);app.exit(1);});
