'use strict';
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),fsp=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const {build}=require('esbuild');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const output=path.resolve(process.argv.find(value=>value.startsWith('--output='))?.slice(9)??path.join(root,'test-results/a4-batch/beaming-render'));
fs.mkdirSync(output,{recursive:true});
const log=(...args)=>fs.appendFileSync(path.join(output,'render.log'),args.map(value=>value?.stack??String(value)).join(' ')+'\n');
console.log=log;console.error=log;
for(const stream of [process.stdout,process.stderr])stream.on('error',error=>{if(error.code!=='EPIPE')log(error);});
process.on('uncaughtException',error=>{log(error);app.exit(1);});
process.on('unhandledRejection',error=>{log(error);app.exit(1);});
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'gc-beam-proof-')));app.disableHardwareAcceleration();
app.whenReady().then(async()=>{
  const beam=(type,number=1)=>({number,type});
  const shapes=[
    {id:'meter-eighths',events:Array.from({length:8},(_,i)=>({at:i/2,duration:.5})),groups:4,source:0,flags:0},
    {id:'source-whole-bar',events:Array.from({length:8},(_,i)=>({at:i/2,duration:.5,beams:[beam(i===0?'begin':i===7?'end':'continue')]})),groups:1,source:1,flags:0},
    {id:'source-flags',events:Array.from({length:8},(_,i)=>({at:i/2,duration:.5,beams:[]})),groups:0,source:0,flags:8},
    {id:'secondary-pairs',events:Array.from({length:4},(_,i)=>({at:i/4,duration:.25,beams:[beam(i===0?'begin':i===3?'end':'continue'),beam(i%2?'end':'begin',2)]})),groups:1,source:1,flags:0,paths:3},
    {id:'source-hooks',events:[{at:0,duration:.75,beams:[beam('begin')]},{at:.75,duration:.25,beams:[beam('end'),beam('backward hook',2)]},{at:1,duration:.25,beams:[beam('begin'),beam('forward hook',2)]},{at:1.25,duration:.75,beams:[beam('end')]}],groups:2,source:2,flags:0,paths:4},
    {id:'source-over-rest',events:[{at:0,duration:.5,beams:[beam('begin')]},{at:1,duration:.5,beams:[beam('continue')]},{at:1.5,duration:.5,beams:[beam('end')]}],groups:1,source:1,flags:0},
    {id:'triplet-sixteenths',events:Array.from({length:6},(_,i)=>({at:i/6,duration:1/6,tuplet:{actual:3,normal:2}})),groups:2,source:0,flags:0},
    {id:'six-eight',numerator:6,denominator:8,events:Array.from({length:6},(_,i)=>({at:i/2,duration:.5})),groups:2,source:0,flags:0},
    {id:'fallback-rest-break',events:[{at:0,duration:.5},{at:1,duration:.5},{at:1.5,duration:.5}],groups:1,source:0,flags:1},
    {id:'source-primary-and-hook',events:[{at:0,duration:.5,beams:[beam('begin')]},{at:.5,duration:.25,beams:[beam('continue'),beam('forward hook',2)]},{at:.75,duration:.5,beams:[beam('continue')]},{at:1.25,duration:.25,beams:[beam('end'),beam('backward hook',2)]}],groups:1,source:1,flags:0,paths:3},
    {id:'phrase-different-pitches',events:[{at:0,duration:1,slurs:[{number:1,type:'start'}]},{at:1,duration:1,slurs:[{number:1,type:'stop'}]}],groups:0,source:0,flags:0,phrases:['slur']},
    {id:'phrase-open-to-rest',events:[{at:0,duration:1,openTieStart:true}],groups:0,source:0,flags:0,phrases:['open-tie']},
    {id:'phrase-repeat-target',events:[{at:0,duration:1,repeatTieTo:2}],groups:0,source:0,flags:0,phrases:['repeat-tie']},
  ];
  let start=0;const measures=[],notes=[];
  for(const [index,shape]of shapes.entries()){
    const numerator=shape.numerator??4,denominator=shape.denominator??4,length=numerator*4/denominator;
    measures.push({start,length,numerator,denominator,label:String(index+1),text:shape.id});
    shape.events.forEach((event,i)=>{const{at,...fields}=event;notes.push({beat:start+at,midi:60+[0,2,4,5,7,5,4,2][i%8],...fields});});start+=length;
  }
  const score={title:'Beam rendering proof',key:'C',tempo:90,measures,parts:[{id:'g',name:'Gitaar',instrument:'guitar',tuning:[40,45,50,55,59,64],notes,chords:[]}],warnings:[]};
  const {arrangeScore}=await import(pathToFileURL(path.join(root,'src/arrangement.mjs')).href);
  const arranged=arrangeScore(score,'g',{mode:'original',neckPosition:1,maxFret:24});
  await build({stdin:{contents:"import {renderSheet} from './src/notation.mjs'; window.renderSheet=renderSheet;",resolveDir:root},bundle:true,platform:'browser',outfile:path.join(output,'render.js')});
  const css=(await fsp.readdir(path.join(root,'dist/assets'))).find(name=>/^index-.*\.css$/.test(name));
  await fsp.writeFile(path.join(output,'index.html'),`<!doctype html><link rel="stylesheet" href="${pathToFileURL(path.join(root,'dist/assets',css))}"><div id="sheet" class="sheet-root"></div><script src="render.js"></script>`);
  const win=new BrowserWindow({show:false,width:1500,height:1100,webPreferences:{sandbox:true,contextIsolation:true,offscreen:true}}),errors=[];
  win.webContents.on('console-message',event=>{if(event.level==='error'||event.level===3)errors.push(event.message);});
  await win.loadFile(path.join(output,'index.html'));
  const report={status:'running',cases:[],errors};
  for(const scale of [75,100,140]){
    const settings={notation:'both',measuresPerLine:2,noteSize:scale,staffHeight:100,tabHeight:100,textSize:90,margin:35,systemGap:15};
    const result=await win.webContents.executeJavaScript(`(async()=>{window.renderSheet(document.querySelector('#sheet'),${JSON.stringify(arranged.score)},${JSON.stringify(settings)});await document.fonts.ready;const result=window.renderSheet(document.querySelector('#sheet'),${JSON.stringify(arranged.score)},${JSON.stringify(settings)});return{result,bars:[...document.querySelectorAll('.music-bar')].map(bar=>({measure:Number(bar.dataset.measure),engraving:[...bar.querySelectorAll('.engraving')].map(engraving=>{const svg=engraving.querySelector('svg');return{tab:engraving.classList.contains('tab'),rhythm:JSON.parse(svg.dataset.rhythmicPositions),phrases:[...svg.querySelectorAll('[data-phrase]')].map(mark=>mark.dataset.phrase),ties:svg.querySelectorAll('[data-tie]').length,groups:[...svg.querySelectorAll('.vf-gc-beam')].map(group=>{const b=group.getBBox();return{source:group.dataset.beamSource,indices:group.dataset.beamSegments,paths:group.querySelectorAll('.vf-beam path').length,bounds:{x:b.x,y:b.y,width:b.width,height:b.height},svgHeight:Number(svg.getAttribute('height')),svgWidth:Number(svg.getAttribute('width'))};})};})}))};})()`);
    for(const row of result.bars){
      const expected=shapes[row.measure-1];assert.ok(expected);
      for(const engraving of row.engraving){
        assert.equal(engraving.groups.length,expected.groups,`${expected.id}: groups at ${scale}%`);
        assert.equal(engraving.groups.filter(group=>group.source==='source').length,expected.source,`${expected.id}: source groups`);
        assert.equal(engraving.rhythm.filter(note=>note.notes.length&&note.flag).length,expected.flags,`${expected.id}: individual flags`);
        assert.ok(engraving.rhythm.every(note=>!note.beamed||!note.flag));
        assert.deepEqual(engraving.phrases,expected.phrases??[],`${expected.id}: articulation marks`);
        if(expected.phrases)assert.equal(engraving.ties,0,'Phrase/open/repeat marks never invent a linear sounding tie.');
        if(expected.paths!=null)assert.equal(engraving.groups.reduce((n,group)=>n+group.paths,0),expected.paths,`${expected.id}: exact primary, secondary and hook polygons`);
        for(const group of engraving.groups)assert.ok(group.bounds.x>=-.5&&group.bounds.y>=-.5&&group.bounds.x+group.bounds.width<=group.svgWidth+.5&&group.bounds.y+group.bounds.height<=group.svgHeight+.5,`${expected.id}: beam ink stays inside SVG at ${scale}% (${JSON.stringify(group)})`);
      }
    }
    await fsp.writeFile(path.join(output,`beams-${scale}.pdf`),await win.webContents.printToPDF({preferCSSPageSize:true,printBackground:true}));
    await fsp.writeFile(path.join(output,`beams-${scale}.html`),await win.webContents.executeJavaScript('document.documentElement.outerHTML'));
    report.cases.push({scale,status:'passed',...result});await fsp.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));
  }
  const sourceRoot=process.argv.find(value=>value.startsWith('--sources='))?.slice(10);
  if(sourceRoot){
    report.sources=[];
    for(const id of ['8c2a527cb51e','4660d2d8ef81','6271d354ee5c','1f8d28ff5a3a']){
      const source=JSON.parse(await fsp.readFile(path.join(sourceRoot,id,'score.json'),'utf8'));
      const overlay=JSON.parse(await fsp.readFile(path.join(sourceRoot,id,'overlay.json'),'utf8'));
      const model=arrangeScore(source,source.parts[0].id,{mode:'original',neckPosition:1,maxFret:24});
      const pitches=rows=>rows.map(note=>[note.beat,note.duration,note.midi,Boolean(note.tieStart),Boolean(note.tieEnd)]).sort((a,b)=>a[0]-b[0]||a[2]-b[2]);
      assert.deepEqual(pitches(model.part.notes),pitches(source.parts[0].notes),'Source beam rendering preserves every pitch, duration and tie.');
      const settings={notation:'both',measuresPerLine:4,noteSize:85,staffHeight:90,tabHeight:85,textSize:90,margin:35,systemGap:10};
      const result=await win.webContents.executeJavaScript(`(async()=>{const score=${JSON.stringify(model.score)},settings=${JSON.stringify(settings)};window.renderSheet(document.querySelector('#sheet'),score,settings);await document.fonts.ready;const result=window.renderSheet(document.querySelector('#sheet'),score,settings);return{result,engraving:[...document.querySelectorAll('.engraving')].map(engraving=>{const svg=engraving.querySelector('svg'),rhythm=JSON.parse(svg.dataset.rhythmicPositions);return{tab:engraving.classList.contains('tab'),rhythm,groups:[...svg.querySelectorAll('.vf-gc-beam')].map(group=>{const b=group.getBBox();return{source:group.dataset.beamSource,indices:group.dataset.beamSegments,paths:group.querySelectorAll('.vf-beam path').length,bounds:{x:b.x,y:b.y,width:b.width,height:b.height},svgHeight:Number(svg.getAttribute('height')),svgWidth:Number(svg.getAttribute('width'))};})};}),rowsFit:[...document.querySelectorAll('.music-line')].every(line=>line.getBoundingClientRect().bottom<=line.closest('.paper').querySelector('.paper-foot').getBoundingClientRect().top+1)};})()`);
      const primary=overlay.groups.filter(group=>group.level===1&&group.onsets.length>=2).length;
      for(const tab of [false,true]){
        const engraving=result.engraving.filter(item=>item.tab===tab);
        assert.equal(engraving.flatMap(item=>item.groups).filter(group=>group.source==='source').length,primary,`${source.title}: all source primary beams on ${tab?'TAB':'staff'}`);
        assert.equal(engraving.flatMap(item=>item.rhythm).filter(note=>note.beamed&&note.flag).length,0);
        for(const item of engraving)for(const group of item.groups)assert.ok(group.bounds.x>=-.5&&group.bounds.y>=-.5&&group.bounds.x+group.bounds.width<=group.svgWidth+.5&&group.bounds.y+group.bounds.height<=group.svgHeight+.5,`${source.title}: source beam ink inside SVG ${JSON.stringify(group)}`);
      }
      assert.ok(result.rowsFit,'Source notation remains above the page footer.');
      await fsp.writeFile(path.join(output,`${id}.pdf`),await win.webContents.printToPDF({preferCSSPageSize:true,printBackground:true}));
      await fsp.writeFile(path.join(output,`${id}.html`),await win.webContents.executeJavaScript('document.documentElement.outerHTML'));
      report.sources.push({id,title:source.title,status:'passed',sourceReview:source.sourceBeamReview,sourceNotes:source.parts[0].notes.length,expectedPrimaryBeams:primary,...result});
      await fsp.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));
    }
  }
  assert.deepEqual(errors,[]);report.status='passed';await fsp.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));app.exit(0);
}).catch(error=>{log(error);fs.writeFileSync(path.join(output,'failure.json'),JSON.stringify({status:'failed',error:error.stack},null,2));app.exit(1);});
