'use strict';
const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const { build } = require('esbuild');

const base = path.resolve(__dirname,'..');
const artifacts = path.join(base,'test-results');
fs.mkdirSync(artifacts,{ recursive:true });
const output = fs.mkdtempSync(path.join(artifacts,'notation-browser-'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(),'guitarist-notation-'));
app.setPath('userData',profile);
app.setPath('sessionData',profile);
app.disableHardwareAcceleration();
const epsilon = .001;

const source = String.raw`
  import { renderSheet } from './src/notation.mjs';
  import { arrangeScore } from './src/arrangement.mjs';
  import { sheetSizeSettings } from './src/sheet-sizes.mjs';
  window.renderSheet = renderSheet;
  window.arrangeScore = arrangeScore;
  window.sheetSizeSettings = sheetSizeSettings;
`;
const probe = String.raw`(() => {
  const target = document.querySelector('.sheet-root');
  const measures = Array.from({length:12},(_,index)=>({start:index*4,length:4,numerator:4,denominator:4,label:index+1}));
  measures[0].section = 'A · Intro';
  measures.at(-1).finalBarline = true;
  measures[5].repeatStart = true;
  measures[5].key = 'F';
  Object.assign(measures[6],{ doubleBarline:true,sectionLetter:'B',sectionName:'Bridge',text:'Samen inzetten' });
  measures[7].volta = [1];
  measures[8].volta = [1];
  measures[9].key = 'C';
  measures[9].repeatEnd = 2;
  measures[9].volta = [1];
  measures[10].volta = [2];
  const note = (beat,duration,midi,string,fret,extra={})=>({beat,duration,midi,string,fret,...extra});
  const ratio = {actual:3,normal:2};
  const e7 = {role:'accompaniment',chord:'E7'}, g = {role:'accompaniment',chord:'G'};
  const notes = [note(0,1.5,40,6,0,e7),note(0,1.5,47,5,2,e7),note(0,1.5,50,4,0,e7),note(0,1.5,56,3,1,e7),note(0,1.5,59,2,0,e7),
    note(1.5,.5,45,5,0,{technique:'hammer-on'}),note(2,1,42,6,2,{spelling:{step:'F',alter:1,octave:2},accidental:'sharp'}),
    note(3,2,43,6,3,{technique:'vibrato'}),note(5,1/3,50,4,0,{tuplet:ratio}),note(5+1/3,1/3,52,4,2,{tuplet:ratio}),
    note(5+2/3,1/3,54,4,4,{tuplet:ratio}),note(6,2,55,3,0),note(8,4,52,4,2,{tieStart:true}),
    note(12,2,52,4,2,{tieEnd:true}),note(14,2,57,3,2,{technique:'slide'}),
    note(20,4,55,5,10,g),note(20,4,59,4,9,g),note(20,4,62,3,7,g),note(20,4,67,2,8,g),
    ...Array.from({length:8},(_,i)=>note(16+i*4,4,40,6,0)).filter(value=>value.beat!==20)];
  const chords = [{beat:0,symbol:'E7'},{beat:1.5,symbol:'A'},{beat:3,symbol:'G'},{beat:4,symbol:'G7(♭9)'},{beat:5,symbol:'D7'},{beat:6,symbol:'C'},{beat:20,symbol:'G'}];
  notes.forEach((note,index) => Object.defineProperty(note,'editId',{value:'source:'+index}));
  chords.forEach((chord,index) => Object.defineProperty(chord,'editId',{value:'chord:'+index}));
  const score = {title:'Drukproef – stippen, triolen en overbindingen',key:'Bb',tempo:90,measures,tempoMap:[{beat:4,bpm:104}],origin:{filename:'Chromium-fixture'},recognition:{sourceVerified:true},formText:'Intro · A · B',
    parts:[{id:'g',name:'Gitaar',instrument:'guitar',tuning:[40,45,50,55,59,64],notes,chords}]};
  const result = window.renderSheet(target,score,{notation:'both',measuresPerLine:2,rowsPerPage:6,orientation:'landscape',chordPosition:'above-tab',
    annotations:[{measure:0,text:'Deze uitvoeringsaanwijzing blijft zichtbaar.'},{measure:0,text:'Tweede aanwijzing alleen in maat één.'}],chordLegend:true,editable:true});
  const rect = node => { const { x,y,width,height,right,bottom } = node.getBoundingClientRect(); return {x,y,width,height,right,bottom}; };
  const first = target.querySelector('[data-measure-index="0"]');
  const tabs = [...target.querySelectorAll('.engraving svg')].map(svg=>({ inkTop:svg.getBBox().y,ink:svg.getBBox().y+svg.getBBox().height,height:Number(svg.getAttribute('height')) }));
  const rows = [...target.querySelectorAll('.paper')].flatMap(paper=>{
    const footer = rect(paper.querySelector('.paper-foot'));
    return [...paper.querySelectorAll('.music-line')].map(row=>({row:rect(row),footer}));
  });
  const bars = [...target.querySelectorAll('.music-bar')].map(bar=>({bar:rect(bar),chords:[...bar.querySelectorAll('.chord-symbol')].map(marker=>({label:marker.textContent,beat:Number(marker.dataset.chordBeat),anchor:Number(marker.dataset.onsetX),...rect(marker)}))}));
  const pairs = [...target.querySelectorAll('.music-bar')].map(bar=>[...bar.querySelectorAll('.engraving svg')].map(svg=>JSON.parse(svg.dataset.rhythmicPositions)));
  const staffY = [...target.querySelectorAll('.music-line')].map(row=>[...row.querySelectorAll('.engraving.staff')].map(engraving=>rect(engraving).y));
  const overview = [...target.querySelectorAll('[data-legend-chord]')].map(label=>{
    const grip = label.querySelector('svg');
    return {label:label.dataset.legendChord, frets:grip ? JSON.parse(grip.dataset.gripFrets) : null, base:grip ? Number(grip.dataset.baseFret) : null,
      open:grip?.querySelectorAll('[data-open-string]').length||0, muted:grip?.querySelectorAll('[data-muted-string]').length||0};
  });
  const signatures = [...target.querySelectorAll('[data-key-signature]')].map(bar=>({
    index:Number(bar.dataset.measureIndex), signature:bar.dataset.keySignature, printed:!!bar.querySelector('.engraving.staff .vf-keysignature'),
  }));
  const rhythm = document.createElement('div');
  rhythm.className = 'sheet-root';
  target.after(rhythm);
  window.renderSheet(rhythm,{...score,measures:[{...measures[0],section:undefined}],tempoMap:[],parts:[{
    ...score.parts[0],notes:[note(0,1.5,40,6,0),note(3,.5,45,5,0)],chords:[],
  }]},{notation:'tab',measuresPerLine:1});
  const rhythmSvg = rhythm.querySelector('.engraving.tab svg');
  const tabRests = { visible:rhythmSvg.querySelectorAll('.vf-stavenote').length,
    dotted:[...rhythmSvg.querySelectorAll('.vf-stavenote path')].some(path=>path.getAttribute('d')?.includes(' A')),
    events:JSON.parse(rhythmSvg.dataset.rhythmicPositions),
    top:rhythmSvg.getBBox().y, bottom:rhythmSvg.getBBox().y+rhythmSvg.getBBox().height, height:Number(rhythmSvg.getAttribute('height')) };
  const editedBar = target.querySelector('[data-double-barline]');
  const editTargets = [...target.querySelectorAll('[data-note-id="source:6"]')].map(mark=>[mark.getAttribute('role'),mark.getAttribute('tabindex'),mark.getBBox().width]);
  const structures = {
    sectionLetter:editedBar.querySelector('.section-letter').textContent, sectionName:editedBar.querySelector('.section-name').textContent,
    text:editedBar.querySelector('.measure-text').textContent, repeatEnd:target.querySelector('[data-repeat-end]').dataset.repeatEnd,
    endings:[...target.querySelectorAll('[data-volta]')].map(mark=>[mark.dataset.volta,mark.textContent,!!mark.dataset.voltaStart,!!mark.dataset.voltaEnd]),
  };
  const views = [];
  for (const [notation,showChords] of [['both',true],['both',false],['staff',true],['staff',false],['tab',true],['tab',false],['chords',true]]) {
    window.renderSheet(rhythm,{...score,measures:[measures[0]]},{notation,showChords,chordLegend:true});
    views.push([!!rhythm.querySelector('.staff'),!!rhythm.querySelector('.tab'),!!rhythm.querySelector('.chord-symbol'),!!rhythm.querySelector('.chord-legend')]);
  }
  const getLayoutSizes = (settings={}) => {
    window.renderSheet(rhythm,{...score,measures:[measures[0]]},settings);
    return [rect(rhythm.querySelector('.music-line')).width,rect(rhythm.querySelector('.staff svg')).height,
      parseFloat(getComputedStyle(rhythm.querySelector('.chord-symbol')).fontSize),parseFloat(getComputedStyle(rhythm.querySelector('.paper-head h2')).fontSize)];
  };
  const originalSizes = getLayoutSizes();
  const adjustedSizes = getLayoutSizes({staffWidth:80,noteSize:130,textSize:125});
  const sizeFields = ['titleSize','subtitleSize','headingSize','creditSize','chordSize','annotationSize','sectionSize',
    'sectionLetterSize','variationSize','measureNumberSize','pageNumberSize','sourceTextSize','techniqueSize','formSize','legendTitleSize'];
  const individualSizes = (overrides={}) => {
    window.renderSheet(rhythm,{...score,origin:{filename:'Baby brown C met modulaties.pdf'}},{
      staffHeight:100,tabHeight:100,tabNumberSize:100,noteSize:100,textSize:100,
      subtitle:'Ondertitel',chordGripDisplay:'both',rowsPerPage:2,...overrides,
    });
    const staff = rhythm.querySelector('.staff svg'), tab = rhythm.querySelector('.tab svg');
    const fonts = Object.fromEntries(sizeFields.map(key=>[key,parseFloat(getComputedStyle(rhythm.querySelector('[data-size="'+key+'"]')).fontSize)]));
    const notes = [...rhythm.querySelectorAll('.music-bar')].map(bar => [...bar.querySelectorAll('.engraving svg')].map(svg=>JSON.parse(svg.dataset.rhythmicPositions).map(event=>({beat:event.beat,duration:event.duration,notes:event.notes}))));
    const pages = [...rhythm.querySelectorAll('.paper')].map(page=>{
      const footer = page.querySelector('.paper-foot').getBoundingClientRect();
      return [...page.querySelectorAll('.music-line')].every(row=>row.getBoundingClientRect().bottom<=footer.top);
    });
    const footersFit = [...rhythm.querySelectorAll('.paper-foot')].every(footer=>{
      const source=footer.querySelector('.paper-source').getBoundingClientRect(), number=footer.querySelector('.paper-page-number').getBoundingClientRect(), bounds=footer.getBoundingClientRect();
      return source.right<=number.left+.1 && number.right<=bounds.right+.1 && source.left>=bounds.left-.1;
    });
    const legendsFit = [...rhythm.querySelectorAll('.chord-legend-item')].every(cell=>{
      const bounds=cell.getBoundingClientRect();
      return [...cell.children].every(item=>item.getBoundingClientRect().right<=bounds.right+.1);
    });
    return { fonts,notes,pages,
      footersFit,legendsFit,
      staffSpacing:Number(staff.dataset.lineSpacing),tabSpacing:Number(tab.dataset.lineSpacing),
      noteWidth:Math.max(...[...rhythm.querySelector('.staff .vf-notehead').querySelectorAll('path')].map(path=>path.getBoundingClientRect().height)),
      fretFont:parseFloat(getComputedStyle(rhythm.querySelector('.tab [data-size="tabNumberSize"]')).fontSize)*parseFloat(tab.style.width)/Number(tab.getAttribute('width')),
      inlineGrip:rhythm.querySelector('.inline-chord-grip').getBoundingClientRect().width,
      legendGrip:rhythm.querySelector('.chord-legend svg').getBoundingClientRect().width,
      inkInside:[...rhythm.querySelectorAll('.engraving svg')].every(svg=>{
        const ink=svg.getBBox();
        return ink.x>=-.1 && ink.y>=-.1 && ink.x+ink.width<=Number(svg.getAttribute('width'))+.1 && ink.y+ink.height<=Number(svg.getAttribute('height'))+.1;
      }),
      overflow:[...rhythm.querySelectorAll('.engraving svg')].flatMap(svg=>{
        const ink=svg.getBBox(),width=Number(svg.getAttribute('width')),height=Number(svg.getAttribute('height'));
        return ink.x<-.1 || ink.y<-.1 || ink.x+ink.width>width+.1 || ink.y+ink.height>height+.1
          ? [{measure:svg.closest('.music-bar').dataset.measure,kind:svg.parentElement.className,x:ink.x,y:ink.y,right:ink.x+ink.width,bottom:ink.y+ink.height,width,height}] : [];
      }),
    };
  };
  const sizeResults = {
    baseline:individualSizes(),staff:individualSizes({staffHeight:150}),tab:individualSizes({tabHeight:150}),
    notes:individualSizes({noteSize:150}),frets:individualSizes({tabNumberSize:150}),grips:individualSizes({gripSize:150,legendGripSize:150}),
    baseText:individualSizes({textSize:150,gripSize:100,legendGripSize:100}),
    text:individualSizes(Object.fromEntries(sizeFields.map(key=>[key,150]))),
    largest:individualSizes({...Object.fromEntries(sizeFields.map(key=>[key,200])),staffHeight:200,tabHeight:200,tabNumberSize:200,noteSize:150,gripSize:200,legendGripSize:200}),
    smallest:individualSizes({staffHeight:50,tabHeight:50,tabNumberSize:50,noteSize:50}),
    minimum:individualSizes({...Object.fromEntries(sizeFields.map(key=>[key,10])),staffHeight:10,tabHeight:10,tabNumberSize:10,noteSize:10,staffWidth:10,textSize:10,gripSize:10,legendGripSize:10}),
    smallGlyphs:individualSizes({noteSize:10,tabNumberSize:10}),
    shortStaves:individualSizes({staffHeight:10,tabHeight:10}),
    largeGlyphsOnShortStaves:individualSizes({staffHeight:10,tabHeight:10,noteSize:150,tabNumberSize:200}),
    narrowGrips:individualSizes({chordSize:200,gripSize:50,legendGripSize:50}),
    footer:individualSizes({textSize:160,sourceTextSize:200,pageNumberSize:200}),
    denseSymbols:individualSizes({staffHeight:50,tabHeight:50,noteSize:150,tabNumberSize:200}),
    broadStaff:individualSizes({staffHeight:200,tabHeight:200,noteSize:50,tabNumberSize:50}),
  };
  const fitResults = [1,2,3].map(target=>{
    const result = window.renderSheet(rhythm,score,{fitPages:target,chordLegend:true});
    return {result, measures:[...rhythm.querySelectorAll('.music-bar')].map(bar=>Number(bar.dataset.measure)),
      inside:[...rhythm.querySelectorAll('.paper')].every(page=>[...page.querySelectorAll('.music-line')].every(line=>rect(line).bottom<=rect(page.querySelector('.paper-foot')).top || rect(line).bottom<=rect(page.querySelector('.paper-foot')).y))};
  });
  const short = window.renderSheet(rhythm,{...score,measures:[measures[0]]},{fitPages:3});
  const gripScore = {...score, measures:measures.slice(0,1), parts:[{...score.parts[0],chords:[
    {beat:0,symbol:'E7'}, {beat:1.5,symbol:'Bbmaj7/D'}, {beat:3,symbol:'Am7'}
  ]}]};
  const gripModes = [['none','above'],['inline','above'],['inline','below'],['overview','above'],['both','below']].map(([display,placement])=>{
    window.renderSheet(rhythm,gripScore,{chordGripDisplay:display,chordGripPlacement:placement,sheetStyle:'jazz'});
    const diagrams = [...rhythm.querySelectorAll('.inline-chord-grip')];
    return {
      display,placement, overview:rhythm.querySelectorAll('.chord-legend svg').length,
      names:[...rhythm.querySelectorAll('.chord-symbol')].map(button=>[button.dataset.chordSymbol,button.textContent]),
      inline:diagrams.map(svg=>{
        const chord = svg.parentElement.querySelector('[data-render-chord-beat="'+svg.dataset.gripBeat+'"]');
        const bar = svg.closest('.music-bar');
        const fits = rect(svg).x >= rect(bar).x && rect(svg).right <= rect(bar).right && rect(svg).bottom <= rect(bar).bottom;
        return {above:rect(svg).bottom <= rect(chord).y,below:rect(svg).y >= rect(chord).bottom,
          fits,frets:JSON.parse(svg.dataset.gripFrets), source:svg.dataset.gripSource};
      })
    };
  });
  const themeResults = ['standard','rock','acoustic','jazz','blues','classical'].map(style=>{
    window.renderSheet(rhythm,gripScore,{sheetStyle:style});
    return {
      style:rhythm.querySelector('.paper').dataset.sheetStyle,
      titleFont:getComputedStyle(rhythm.querySelector('h2')).fontFamily,
      staffInk:rhythm.querySelector('.engraving.staff svg').dataset.staffInk,
      stroke:rhythm.querySelector('.vf-stave').getAttribute('stroke'),
      chordLabel:rhythm.querySelector('[data-chord-symbol="Bbmaj7/D"]').textContent,
    };
  });
  const breakScore = {...score,measures:[
    {...measures[0],endBarline:'none',toCoda:true,text:'To Coda'}, {...measures[1],breakMark:true},
    {...measures[2],beginBarline:'double',coda:true,sectionName:'Coda'},
  ]};
  window.renderSheet(rhythm,breakScore,{notation:'staff',measuresPerLine:3});
  const breakResult = [...rhythm.querySelectorAll('.music-bar')].map(bar=>({
    begin:bar.dataset.beginBarline,end:bar.dataset.endBarline,mark:bar.querySelector('.break-mark')?.textContent ?? null,
    strokes:[...bar.querySelectorAll('.vf-stavebarline')].map(line=>line.children.length)
  }));
  const coda = rhythm.querySelector('[data-coda="true"] .coda-symbol svg');
  const codaInk = coda.getBBox(), codaBox = coda.viewBox.baseVal;
  const toCoda = rhythm.querySelector('[data-to-coda="true"]');
  const toCodaLabel = toCoda.querySelector('.to-coda-label').getBoundingClientRect();
  const toCodaBar = toCoda.getBoundingClientRect();
  const codaResult = {
    paths:coda.querySelectorAll('path').length,ink:[codaInk.x,codaInk.y,codaInk.width,codaInk.height],
    bounds:[codaBox.width,codaBox.height],
    once:toCoda.querySelectorAll('[data-to-coda-mark]').length===1 && !toCoda.querySelector('.measure-text'),
    label:toCoda.querySelector('[data-to-coda-mark]').textContent,
    rightInset:toCodaBar.right-toCodaLabel.right,
    printedRight:toCodaLabel.right-toCoda.closest('.paper').getBoundingClientRect().left,
    rowsInside:[...rhythm.querySelectorAll('.paper')].every(page=>[...page.querySelectorAll('.music-line')].every(row=>
      row.getBoundingClientRect().bottom<=page.querySelector('.paper-foot').getBoundingClientRect().top)),
  };
  const boundaryScore = {...score,measures:measures.slice(0,8).map(measure=>{
    const {repeatStart,repeatEnd,doubleBarline,...plain} = measure;
    return plain;
  })};
  Object.assign(boundaryScore.measures[0],{repeatStart:true});
  Object.assign(boundaryScore.measures[2],{doubleBarline:true});
  Object.assign(boundaryScore.measures[3],{beginBarline:'single'});
  Object.assign(boundaryScore.measures[4],{beginBarline:'double'});
  Object.assign(boundaryScore.measures[6],{repeatEnd:2});
  Object.assign(boundaryScore.measures[7],{finalBarline:true});
  window.renderSheet(rhythm,boundaryScore,{notation:'both',orientation:'landscape',measuresPerLine:8,noteSize:60,staffHeight:60,tabHeight:60,tabNumberSize:60});
  const boundaryResult = [...rhythm.querySelectorAll('.music-bar')].map(bar=>{
    const previous=bar.previousElementSibling;
    return {begin:bar.dataset.beginBarline,end:bar.dataset.endBarline,
      staves:[...bar.querySelectorAll('.engraving')].map(engraving=>({
        strokes:[...engraving.querySelectorAll('.vf-stavebarline')].map(group=>({
          kind:group.dataset.barlineType,shapes:group.children.length,dots:group.querySelectorAll('[data-repeat-dot]').length,
        })),
        gap:previous && bar.dataset.beginBarline==='none'
          ? engraving.querySelector('.vf-stave').getBoundingClientRect().left-previous.querySelector(engraving.classList.contains('tab') ? '.tab .vf-stave' : '.staff .vf-stave').getBoundingClientRect().right : null,
      })),
    };
  });
  window.codaPrintScore = breakScore;
  window.gripPrintScore = gripScore;
  rhythm.remove();
  return {result,tabs,rows,bars,pairs,staffY,signatures,lowest:first.querySelector('.engraving.tab svg text')?.textContent,
    overview, tabRests, views, originalSizes, adjustedSizes, sizeResults,fitResults, short, structures,editTargets,gripModes,themeResults,breakResult,codaResult,boundaryResult,
    chordId:first.querySelector('[data-chord-id]').dataset.chordId,recognition:[...target.querySelectorAll('.paper-head')].every(header=>header.textContent.includes('Melodie gecontroleerd aan de bron')),
    form:target.querySelector('.paper-form')?.textContent,section:first.querySelector('.form-label')?.textContent,finalBarline:target.querySelector('[data-final-barline]')?.dataset.measureIndex,
    stems:first.querySelectorAll('.engraving.tab .vf-stem').length,
    tabDot:[...first.querySelector('.engraving.tab .vf-tabnote').querySelectorAll('path')].some(path=>path.getAttribute('d')?.includes(' A')),
    ties:[...target.querySelectorAll('.engraving.tab [data-tie]')].map(group=>({edge:group.dataset.tie,paths:group.querySelectorAll('path').length})),
    tuplets:[...target.querySelectorAll('.engraving.tab [data-tuplet]')].map(group=>group.dataset.tuplet),
    techniques:[...target.querySelectorAll('[data-technique-beat]')].map(mark=>mark.textContent),
    inside:[...target.querySelectorAll('.music-bar')].every(bar=>bar.querySelector('.engraving.staff').compareDocumentPosition(bar.querySelector('.harmony'))&Node.DOCUMENT_POSITION_FOLLOWING &&
      bar.querySelector('.harmony').compareDocumentPosition(bar.querySelector('.engraving.tab'))&Node.DOCUMENT_POSITION_FOLLOWING)};
})()`;

const insertionProbe = String.raw`(() => {
  const sheet = document.createElement('div');
  sheet.id = 'sheet';
  sheet.className = 'sheet-root';
  sheet.style.cssText = 'position:fixed;inset:0;z-index:10;overflow:auto;background:white';
  document.body.append(sheet);
  const measures = [
    {start:0,length:5,numerator:4,denominator:4,label:1,rhythmDraftParts:['g']},
    {start:5,length:4,numerator:4,denominator:4,label:2,rhythmDraftParts:['g'],sourceRests:[{offset:2,duration:1}]},
    {start:9,length:5,numerator:4,denominator:4,label:3},
  ];
  const notes = [[50,4,0],[52,4,2],[53,4,3],[55,3,0],[57,3,2],[52,4,2]]
    .map(([midi,string,fret],beat)=>({beat,duration:1,midi,string,fret,editId:'insert:'+beat}));
  const score = {title:'Tussennoten',key:'C',tempo:90,measures,parts:[
    {id:'g',name:'Gitaar',instrument:'guitar',tuning:[40,45,50,55,59,64],notes,chords:[]},
  ]};
  const settings = {notation:'both',measuresPerLine:3};
  window.renderSheet(sheet,score,{...settings,editable:true});
  const staff = sheet.querySelector('.engraving.staff');
  const gap = staff.querySelector('[data-note-insert-before="2"]'), caret = gap.nextElementSibling;
  const tabGap = sheet.querySelector('.engraving.tab [data-note-insert-before="2"]');
  const bounds = gap.getBoundingClientRect();
  const left = staff.querySelector('[data-note-id="insert:1"]').getBoundingClientRect();
  const right = staff.querySelector('[data-note-id="insert:2"]').getBoundingClientRect();
  const targetAtCenter = document.elementFromPoint(bounds.x+bounds.width/2,bounds.y+bounds.height/2) === gap;
  const beforeFocus = getComputedStyle(caret).opacity;
  gap.focus();
  const duringFocus = getComputedStyle(caret).opacity;
  const marks = [...sheet.querySelectorAll('.music-bar')].map(bar=>({
    kind:bar.dataset.measureRhythm, amount:bar.dataset.measureRhythmAmount, title:bar.title,
    description:bar.querySelector('.bar-index').getAttribute('aria-description'),
    border:getComputedStyle(bar,'::before').borderColor,
  }));
  const editPositions = [...sheet.querySelectorAll('.engraving svg')].map(svg=>svg.dataset.rhythmicPositions);
  window.renderSheet(sheet,score,{...settings,editable:false});
  const readOnly = {targets:sheet.querySelectorAll('[data-note-insert-gap],[data-measure-rhythm]').length,
    positions:[...sheet.querySelectorAll('.engraving svg')].map(svg=>svg.dataset.rhythmicPositions)};
  sheet.remove();
  return {staff:gap.dataset.noteInsertKind,staffNo:gap.dataset.noteInsertStaff,tab:tabGap?.dataset.noteInsertKind,
    clef:gap.dataset.noteInsertClef,role:gap.getAttribute('role'),targetAtCenter,
    between:bounds.x>=left.right&&bounds.right<=right.x,beforeFocus,duringFocus,marks,readOnly,editPositions};
})()`;

function assertInsertionLayout(insertion) {
  assert.deepEqual([insertion.staff,insertion.staffNo,insertion.tab,insertion.clef,insertion.role],['staff','1','tab','treble','button']);
  assert.ok(insertion.between&&insertion.targetAtCenter,'De tussenruimte is klikbaar en vangt de notenkoppen niet af');
  assert.deepEqual([insertion.beforeFocus,insertion.duringFocus],['0','1'],'De invoerlijn verschijnt bij toetsenbordfocus');
  assert.deepEqual(insertion.marks.map(mark=>[mark.kind,mark.amount,mark.title,mark.description]),[
    ['over','1','1 kwarttel te veel','1 kwarttel te veel'],
    ['under','2','2 kwarttellen te weinig','2 kwarttellen te weinig'],
    [undefined,undefined,'',null],
  ]);
  assert.equal(insertion.marks[0].border,insertion.marks[1].border,'Beide maatwaarschuwingen gebruiken dezelfde rode rol');
  assert.match(insertion.marks[0].border,/^rgb\(167, 57, 71\)$/);
  assert.equal(insertion.readOnly.targets,0,'Lees- en exportweergaven krijgen geen invoerhulpen of maatwaarschuwingen');
  assert.deepEqual(insertion.readOnly.positions,insertion.editPositions,'Invoerhulpen veranderen de ritmische plaatsing niet');
}

function projectProbe(project, fitPages) {
  const args = JSON.stringify({ project, fitPages });
  return `(({ project, fitPages }) => {
    const target = document.querySelector('.sheet-root');
    const score = window.arrangeScore(project.score,project.partId,project.settings).score;
    const result = window.renderSheet(target,score,{...project.settings,notation:'both',fitPages});
    const measures = [...target.querySelectorAll('.music-bar')];
    const pages = [...target.querySelectorAll('.paper')].map(paper => {
      const rows = [...paper.querySelectorAll('.music-line')];
      const footer = paper.querySelector('.paper-foot').getBoundingClientRect();
      const edge = paper.getBoundingClientRect();
      const gaps = rows.slice(1).map((row,index) => row.getBoundingClientRect().top - rows[index].getBoundingClientRect().bottom);
      return { rows:rows.length, inside:rows.every(row => {
        const bounds = row.getBoundingClientRect();
        return bounds.bottom <= footer.y && bounds.x >= edge.x && bounds.right <= edge.right;
      }), gaps };
    });
    const bar67 = target.querySelector('[data-measure-label="67"]');
    const rhythm67 = JSON.parse(bar67.querySelector('.tab svg').dataset.rhythmicPositions);
    const row = target.querySelector('.music-line[data-row-start="65"]');
    let manualRow;
    if (row && project.settings.lineOverrides?.some(item => item.startMeasure === 65)) {
      const paper = row.closest('.paper');
      const outer = paper.getBoundingClientRect(), bounds = row.getBoundingClientRect();
      manualRow = {
        page:[...target.querySelectorAll('.paper')].indexOf(paper)+1,
        measures:[...row.children].map(bar => Number(bar.dataset.measure)),
        widened:row.dataset.rowWidened === 'true', scale:row.dataset.rowScale ? Number(row.dataset.rowScale) : 1,
        withinMargins:bounds.left >= outer.left+project.settings.margin-.1 && bounds.right <= outer.right-project.settings.margin+.1,
        symbolsFit:[...row.children].every(bar => {
          const edge=bar.getBoundingClientRect();
          const chords=[...bar.querySelectorAll('.chord-symbol')].map(chord => chord.getBoundingClientRect());
          const covered=chords.every((chord,index) => chord.left>=edge.left-.1 && chord.right<=edge.right+.1 &&
            (!index || chords[index-1].right<chord.left));
          return covered && [...bar.querySelectorAll('.engraving svg')].every(svg => {
            const ink=svg.getBBox();
            const width=svg.viewBox.baseVal.width || Number(svg.getAttribute('width'));
            return ink.x >= -.1 && ink.x+ink.width <= width+.1;
          });
        }),
      };
    }
    return { result,pages,measures:measures.map(bar=>Number(bar.dataset.measure)),rhythm67,manualRow };
  })(${args})`;
}

function compactStaffProbe(project) {
  return `(project => {
    const target = document.querySelector('.sheet-root');
    const settings = { ...project.settings,notation:'staff',showChords:true,noteSize:67,staffWidth:67,textSize:89,
      staffHeight:67,tabHeight:67,tabNumberSize:67,chordGripDisplay:'none',chordLegend:false,sheetStyle:'standard',
      margin:50,systemGap:15,measuresPerLine:4,rowsPerPage:'auto',fitPages:0 };
    const score = window.arrangeScore(project.score,project.partId,settings).score;
    const result = window.renderSheet(target,score,settings);
    const pages = [...target.querySelectorAll('.paper')].map(paper=>{
      const { left,right } = paper.getBoundingClientRect();
      const { top } = paper.querySelector('.paper-foot').getBoundingClientRect();
      const rows = [...paper.querySelectorAll('.music-line')].map(row=>{
        const bounds = row.getBoundingClientRect();
        return { labels:[...row.querySelectorAll('.music-bar')].map(bar=>Number(bar.dataset.measureLabel)),
          withinPaper:bounds.left >= left + settings.margin - .01 && bounds.right <= right - settings.margin + .01 && bounds.bottom <= top };
      });
      return rows;
    });
    const bars = [...target.querySelectorAll('.music-bar')].map(bar=>{
      const svg = bar.querySelector('.engraving.staff svg');
      const bbox = svg.getBBox();
      const width = svg.viewBox.baseVal.width || Number(svg.getAttribute('width'));
      const bounds = bar.getBoundingClientRect();
      const chords = [...bar.querySelectorAll('.chord-symbol')].map(symbol=>symbol.getBoundingClientRect());
      return {
        measure:Number(bar.dataset.measure),
        notesFit:bbox.x >= -.1 && bbox.x + bbox.width <= width + .1,
        chordsFit:chords.every((item,index)=>item.left >= bounds.left && item.right <= bounds.right &&
          (!index || chords[index-1].right < item.left))
      };
    });
    return { result,pages,bars };
  })(${JSON.stringify(project)})`;
}

function legacySizesProbe(project) {
  return `(project => {
    const target=document.querySelector('.sheet-root');
    return [project.settings,{...project.settings,...window.sheetSizeSettings(project.settings)}].map(settings=>{
      const score=window.arrangeScore(project.score,project.partId,settings).score;
      const result=window.renderSheet(target,score,settings);
      return {
        pages:result.pages,measures:[...target.querySelectorAll('.music-bar')].map(bar=>Number(bar.dataset.measure)),
        rows:[...target.querySelectorAll('.music-line')].map(row=>({
          first:Number(row.dataset.rowStart),count:row.children.length,width:row.getBoundingClientRect().width,height:row.getBoundingClientRect().height,
        })),
        spacing:[...target.querySelectorAll('.engraving svg')].map(svg=>Number(svg.dataset.lineSpacing)),
        noteInk:[...target.querySelectorAll('.staff .vf-notehead')].map(head=>head.getBoundingClientRect().height),
        grips:[...target.querySelectorAll('.inline-chord-grip')].map(grip=>grip.getBoundingClientRect().width),
      };
    });
  })(${JSON.stringify(project)})`;
}

async function pdfMeasureRows(pdf, labels, pageNumber=1) {
  const { getDocument } = await import(pathToFileURL(require.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href);
  const task = getDocument({ data:new Uint8Array(pdf),disableFontFace:true,useSystemFonts:false,stopAtErrors:true,verbosity:0 });
  try {
    const document = await task.promise;
    const page = await document.getPage(pageNumber);
    const { items } = await page.getTextContent();
    const ys = labels.map(label=>Math.max(...items.filter(item=>item.str?.trim() === String(label))
      .map(item=>item.transform[5])));
    return {numPages:document.numPages,ys};
  } finally {
    await task.destroy();
  }
}

app.whenReady().then(async () => {
  await build({stdin:{ contents:source,resolveDir:base },bundle:true,platform:'browser',outfile:path.join(output,'probe.js')});
  fs.copyFileSync(path.join(base,'src','studio.css'),path.join(output,'studio.css'));
  fs.copyFileSync(path.join(base,'src','workspace040.css'),path.join(output,'workspace040.css'));
  fs.copyFileSync(path.join(base,'src','styles','colour-roles.css'),path.join(output,'colour-roles.css'));
  const index = path.join(output,'index.html');
  fs.writeFileSync(index,'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="studio.css"><link rel="stylesheet" href="workspace040.css"><link rel="stylesheet" href="colour-roles.css"><div class="sheet-root"></div><script src="probe.js"></script>');
  const win = new BrowserWindow({show:false,width:1200,height:900,webPreferences:{sandbox:true,contextIsolation:true,offscreen:true}});
  win.webContents.on('console-message',event=>{
    if (event.level === 'error') console.error(event.message);
  });
  await win.loadFile(index);
  try {
    const insertion = await win.webContents.executeJavaScript(insertionProbe);
    fs.writeFileSync(path.join(output,'insertion-layout.json'),JSON.stringify(insertion,null,2));
    assertInsertionLayout(insertion);
    if(process.argv.includes('--check-insertion-layout')){
      console.log(output);
      app.exit(0);
      return;
    }
    const result = await win.webContents.executeJavaScript(probe);
    fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(result,null,2));
    assert.equal(result.result.measures,12);
    assert.ok(result.result.pages>1);
    assert.ok(result.tabs.every(svg=>svg.inkTop>=-epsilon&&svg.ink<=svg.height+epsilon),'SVG bevat zichtbaar alle noten- en TAB-ink');
    assert.equal(result.lowest,'0','zesde snaar is gezet');
    assert.ok(result.stems>=3,'TAB heeft ritmestokken');
    assert.ok(result.tabDot,'TAB tekent een echte stip op de gepunte noot');
    assert.ok(result.rows.every(({row,footer})=>row.bottom<=footer.y),'alle regels boven voettekst');
    for (const [staff,tab] of result.pairs) assert.deepEqual(staff.map(({beat,x})=>[beat,x]),tab.map(({beat,x})=>[beat,x]));
    assert.ok(result.inside,'akkoordnamen tussen notenbalk en TAB');
    for (const {bar,chords} of result.bars) for (const [index,chord] of chords.entries()) {
      assert.ok(chord.x>=bar.x-epsilon&&chord.right<=bar.right+epsilon,'akkoordtekst binnen maat');
      if (index) assert.ok(chords[index-1].right<chord.x,'geen overlappende akkoordnamen');
    }
    assert.ok(result.ties.filter(tie=>tie.edge==='in'&&tie.paths).length>=2);
    assert.ok(result.ties.filter(tie=>tie.edge==='out'&&tie.paths).length>=2);
    assert.deepEqual(result.tuplets,['3:2']);
    assert.deepEqual(result.techniques,['H','vib.','gl.']);
    assert.ok(!result.result.warnings.some(warning=>warning.includes('onregelmatige duur')));
    assert.ok(result.staffY.every(line=>line.every(y=>y===line[0])),'maten in dezelfde regel hebben één basislijn');
    assert.deepEqual(result.overview.map(entry=>entry.label),['E7','A','G','G7(♭9)','D7','C']);
    assert.deepEqual(result.overview[0],{label:'E7',frets:[0,2,0,1,0,null],base:1,open:3,muted:1});
    assert.deepEqual(result.overview[2],{label:'G',frets:[null,10,9,7,8,null],base:7,open:0,muted:2});
    assert.equal(result.overview[1].frets,null);
    assert.ok(result.recognition,'Broncontrole staat op alle pagina’s');
    assert.equal(result.form,'Intro · A · B');
    assert.equal(result.section,'A · Intro');
    assert.equal(result.finalBarline,'11');
    assert.deepEqual(result.tabRests.events.filter(event=>!event.notes.length).map(event=>[event.beat,event.duration]),[[1.5,1.5],[3.5,.5]]);
    assert.equal(result.tabRests.visible,2,'TAB zonder notenbalk toont beide rusttekens.');
    assert.ok(result.tabRests.dotted,'De gepunte rust heeft daadwerkelijk een stip.');
    assert.ok(result.tabRests.top>=-epsilon&&result.tabRests.bottom<=result.tabRests.height+epsilon);
    assert.deepEqual(result.views,[[true,true,true,true],[true,true,false,false],[true,false,true,true],[true,false,false,false],[false,true,true,true],[false,true,false,false],[false,false,true,true]]);
    assert.ok(Math.abs(result.adjustedSizes[0]/result.originalSizes[0]-.8)<.002,'Systeembreedte volgt de instelling');
    assert.ok(Math.abs(result.adjustedSizes[1]/result.originalSizes[1]-1.3)<.002,'Notenbalk/SVG volgt de ingestelde grootte');
    assert.deepEqual(result.adjustedSizes.slice(2),result.originalSizes.slice(2).map(value=>value*1.25));
    const sizes = result.sizeResults, baseline = sizes.baseline;
    assert.equal(sizes.staff.staffSpacing,baseline.staffSpacing*1.5);
    assert.ok(Math.abs(sizes.staff.noteWidth-baseline.noteWidth)<.001,'Balkhoogte verandert de notenkoppen niet.');
    assert.equal(sizes.tab.tabSpacing,baseline.tabSpacing*1.5);
    assert.ok(Math.abs(sizes.tab.fretFont-baseline.fretFont)<.001,'TAB-hoogte verandert de fretcijfers niet.');
    assert.equal(sizes.notes.staffSpacing,baseline.staffSpacing,'Notengrootte verandert de lijnafstand niet.');
    assert.ok(Math.abs(sizes.notes.noteWidth/baseline.noteWidth-1.5)<.001);
    assert.ok(Math.abs(sizes.notes.fretFont-baseline.fretFont)<.001);
    assert.equal(sizes.frets.tabSpacing,baseline.tabSpacing);
    assert.ok(Math.abs(sizes.frets.fretFont-baseline.fretFont*1.5)<.001);
    assert.equal(sizes.grips.inlineGrip,baseline.inlineGrip*1.5);
    assert.equal(sizes.grips.legendGrip,baseline.legendGrip*1.5);
    assert.equal(sizes.baseText.inlineGrip,baseline.inlineGrip,'De basislettergrootte verandert de diagramgrootte niet.');
    assert.equal(sizes.baseText.legendGrip,baseline.legendGrip);
    assert.equal(sizes.minimum.staffSpacing,baseline.staffSpacing*.1);
    assert.equal(sizes.minimum.tabSpacing,baseline.tabSpacing*.1);
    assert.ok(Math.abs(sizes.minimum.noteWidth/baseline.noteWidth-.1)<.01);
    assert.ok(Math.abs(sizes.minimum.fretFont/baseline.fretFont-.1)<.01);
    assert.ok(Math.abs(sizes.minimum.inlineGrip/baseline.inlineGrip-.1)<.01);
    assert.ok(Math.abs(sizes.minimum.legendGrip/baseline.legendGrip-.1)<.01);
    for (const [key,value] of Object.entries(baseline.fonts)) assert.ok(Math.abs(sizes.text.fonts[key]-value*1.5)<.01,`${key} past zijn eigen gedrukte onderdeel aan.`);
    for (const [name,measurements] of Object.entries(sizes)) {
      assert.deepEqual(measurements.notes,baseline.notes,`${name} behoudt de toonhoogten en timing.`);
      assert.ok(measurements.inkInside,`${name} houdt alle notatie in de SVG. ${JSON.stringify(measurements.overflow.slice(0,3))}`);
      assert.ok(measurements.pages.every(Boolean),`${name} houdt de regels boven de voettekst.`);
      assert.ok(measurements.footersFit,`${name} houdt bronvermelding en paginanummer binnen de voettekst.`);
      assert.ok(measurements.legendsFit,`${name} houdt grepen en akkoordnamen binnen het akkoordoverzicht.`);
    }
    for (const [index,{result:fit,measures,inside}] of result.fitResults.entries()) {
      assert.equal(fit.pages,index+1);
      assert.equal(fit.fit.reached,true);
      assert.deepEqual(measures,Array.from({length:12},(_,i)=>i+1));
      assert.ok(inside,'Alle systemen passen boven de voettekst');
    }
    assert.deepEqual(result.short.fit,{target:3,scale:1,reached:false});
    assert.ok(result.short.warnings.some(warning=>warning.includes('genoeg muziekregels')));
    assert.ok(result.editTargets.length>=2,'Dezelfde bronnoot is afzonderlijk selecteerbaar op notenbalk en TAB');
    assert.ok(result.editTargets.every(([role,tabindex,width])=>role==='button'&&tabindex==='0'&&width>0));
    assert.equal(result.chordId,'chord:0');
    assert.deepEqual([result.structures.sectionLetter,result.structures.sectionName,result.structures.text,result.structures.repeatEnd],['B','Bridge','Samen inzetten','2']);
    assert.deepEqual(result.structures.endings.map(([label,,start,end])=>[label,start,end]),[['1',true,false],['1',false,false],['1',false,true],['2',true,true]]);
    const sharp = result.pairs[0][0].find(event=>event.beat===2);
    assert.deepEqual(sharp.written,['f#/3']);
    assert.deepEqual(sharp.accidentals,['#']);
    for (const [index,signature] of [[0,'Bb'],[5,'F'],[9,'C']])
      assert.deepEqual(result.signatures.find(entry=>entry.index===index),{index,signature,printed:true});
    assert.ok(result.signatures.some(entry=>entry.index>5&&entry.index<9&&entry.signature==='F'&&entry.printed));
    fs.writeFileSync(path.join(output,'preview.png'),(await win.webContents.capturePage()).toPNG());
    assert.deepEqual(result.gripModes.map(mode=>[mode.display,mode.placement,mode.inline.length,mode.overview]),
      [['none','above',0,0],['inline','above',3,0],['inline','below',3,0],['overview','above',0,3],['both','below',3,3]]);
    for (const mode of result.gripModes) {
      assert.deepEqual(mode.names,[['E7','E7'],['Bbmaj7/D','B♭Δ7/D'],['Am7','A−7']]);
      assert.ok(mode.inline.every(diagram=>diagram.fits && diagram[mode.placement]),'Greepdiagrammen passen boven of onder hun akkoordnaam.');
    }
    const [,inline] = result.gripModes;
    assert.equal(inline.inline[0].source,'played');
    assert.deepEqual(inline.inline[0].frets,[0,2,0,1,0,null]);
    assert.equal(inline.inline[1].source,'suggested');
    const tuning = [40,45,50,55,59,64];
    const suggestedPitches = inline.inline[1].frets.flatMap((fret,index)=>fret === null ? [] : [tuning[index]+fret]);
    assert.equal(Math.min(...suggestedPitches)%12,2,'Voorgestelde slashgreep heeft een D-bas.');
    assert.deepEqual([...new Set(suggestedPitches.map(pitch=>pitch%12))].sort((a,b)=>a-b),[2,5,9,10]);
    assert.equal(new Set(result.themeResults.map(theme=>theme.titleFont)).size,6);
    assert.equal(new Set(result.themeResults.map(theme=>theme.staffInk)).size,6);
    assert.ok(result.themeResults.slice(1).every(theme=>theme.stroke === theme.staffInk),'Thematische balkkleur wordt getekend in SVG.');
    assert.deepEqual(result.breakResult,[
      {begin:'single',end:'none',mark:null,strokes:[1,0]},
      {begin:'none',end:'none',mark:'Break',strokes:[0,0]},
      {begin:'double',end:'single',mark:null,strokes:[2,1]},
    ]);
    assert.ok(result.codaResult.paths>0 && result.codaResult.ink[2]>0 && result.codaResult.ink[3]>0,'Een codateken bevat het echte muziekfontpad.');
    const {ink,bounds} = result.codaResult;
    assert.ok(ink[0]>=-.1 && ink[1]>=-.1 && ink[0]+ink[2]<=bounds[0]+.1 && ink[1]+ink[3]<=bounds[1]+.1,'Het volledige codateken past binnen zijn SVG.');
    assert.equal(result.codaResult.label,'To Coda');
    assert.ok(Math.abs(result.codaResult.rightInset-4)<.1,'To Coda staat met de gewone tekstmarge tegen de rechtermaatkant.');
    assert.ok(result.codaResult.once && result.codaResult.rowsInside,'De navigatie staat één keer op het blad en past op de pagina.');
    assert.deepEqual(result.boundaryResult.map(bar=>[bar.begin,bar.end]),[
      ['repeat','single'],['none','single'],['none','double'],['none','none'],
      ['double','single'],['none','single'],['none','repeat'],['none','final'],
    ]);
    assert.ok(result.boundaryResult.flatMap(bar=>bar.staves).every(stave=>stave.gap===null || Math.abs(stave.gap)<.1),
      'Horizontale lijnen sluiten op beide balken aan over de maatgrenzen.');
    for(const notation of [0,1]){
      const barlines=result.boundaryResult.map(bar=>bar.staves[notation].strokes);
      assert.equal(barlines[0][0].dots,2);
      assert.equal(barlines[6][1].dots,2);
      assert.equal(barlines[0][1].shapes+barlines[1][0].shapes,1,'Een normale grens heeft één maatstreep.');
      assert.equal(barlines[1][1].shapes+barlines[2][0].shapes,1);
      assert.equal(barlines[2][1].shapes,2,'De gekozen dubbele streep blijft dubbel.');
      assert.equal(barlines[4][0].shapes,2);
      assert.equal(barlines[7][1].shapes,2,'De slotstreep blijft aanwezig.');
    }
    const themed = await win.webContents.executeJavaScript(`window.renderSheet(document.querySelector('.sheet-root'),window.gripPrintScore,
      {sheetStyle:'jazz',chordGripDisplay:'both',chordGripPlacement:'below'})`);
    const gripPdf = await win.webContents.printToPDF({preferCSSPageSize:true,printBackground:true});
    assert.equal((gripPdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length,themed.pages);
    fs.writeFileSync(path.join(output,'Jazz - akkoordgrepen.pdf'),gripPdf);
    const {getDocument,OPS} = await import(pathToFileURL(require.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href);
    const pdfTask = getDocument({data:new Uint8Array(gripPdf),disableFontFace:true,useSystemFonts:false,verbosity:0});
    try {
      const pdf = await pdfTask.promise;
      const page = await pdf.getPage(1);
      const {items} = await page.getTextContent();
      const printed = items.map(item=>item.str).join('').replace(/\s/g,'');
      assert.equal(printed.split('B♭Δ7/D').length-1,2,'De jazznaam en slash-bas staan zowel boven de maat als in het overzicht.');
      assert.ok(printed.includes('Akkoordoverzicht')&&printed.includes('×'),'De PDF bevat het overzicht en zichtbare diagrammarkeringen.');
      const {fnArray,argsArray} = await page.getOperatorList();
      assert.ok(fnArray.some((op,index)=>op===OPS.setStrokeRGBColor&&argsArray[index][0]==='#645c83'),'De gekleurde jazznotenbalk staat in de PDF.');
    } finally {
      await pdfTask.destroy();
    }
    const compactTitle = 'Kleine titel op tien procent';
    const compactReport = await win.webContents.executeJavaScript(`window.renderSheet(document.querySelector('.sheet-root'),window.gripPrintScore,{
      title:${JSON.stringify(compactTitle)},titleSize:10,staffHeight:10,tabHeight:10,tabNumberSize:10,noteSize:10,
      gripSize:10,legendGripSize:10,staffWidth:10,chordGripDisplay:'both'
    })`);
    const compactPrint = await win.webContents.printToPDF({preferCSSPageSize:true,printBackground:true});
    const compactTask = getDocument({data:new Uint8Array(compactPrint),disableFontFace:true,useSystemFonts:false,verbosity:0});
    try {
      const pdf = await compactTask.promise;
      assert.equal(pdf.numPages,compactReport.pages);
      const page = await pdf.getPage(1);
      const [{items},{fnArray}] = await Promise.all([page.getTextContent(),page.getOperatorList()]);
      const title = items.find(item=>item.str===compactTitle);
      assert.ok(title && Math.abs(title.height - 39*.1*.75)<.05,'In de PDF staat de titel op 10% van zijn gewone lettergrootte.');
      assert.ok(fnArray.includes(OPS.constructPath),'De 10%-drukproef bevat vectoren voor de muziek en de grepen.');
      fs.writeFileSync(path.join(output,'Afmetingen 10 procent.pdf'),compactPrint);
    } finally {
      await compactTask.destroy();
    }
    await win.webContents.executeJavaScript(`window.renderSheet(document.querySelector('.sheet-root'),window.codaPrintScore,{notation:'staff',measuresPerLine:3})`);
    const codaPdf = await win.webContents.printToPDF({preferCSSPageSize:true,printBackground:true});
    fs.writeFileSync(path.join(output,'Coda - drukproef.pdf'),codaPdf);
    const inspectNavigationPdf = async bytes => {
      const task = getDocument({data:new Uint8Array(bytes),disableFontFace:true,useSystemFonts:false,verbosity:0});
      try {
        const document = await task.promise;
        const page = await document.getPage(1);
        const [{items},{fnArray}] = await Promise.all([page.getTextContent(),page.getOperatorList()]);
        const toCoda=items.find(item=>item.str==='To Coda');
        return {text:items.map(item=>item.str).join(' '),paths:fnArray.filter(op=>op===OPS.constructPath).length,
          toCodaRight:toCoda ? toCoda.transform[4]+toCoda.width : null};
      } finally { await task.destroy(); }
    };
    const navigation = await inspectNavigationPdf(codaPdf);
    assert.equal((navigation.text.match(/To Coda/g)||[]).length,1,'De PDF bevat de aanwijzing één keer.');
    assert.ok(Math.abs(navigation.toCodaRight-result.codaResult.printedRight*.75)<1,
      'De PDF drukt To Coda op dezelfde rechtermaatpositie af als de voorvertoning.');
    await win.webContents.executeJavaScript(`window.renderSheet(document.querySelector('.sheet-root'),{
      ...window.codaPrintScore,measures:window.codaPrintScore.measures.map(measure=>({...measure,coda:false}))
    },{notation:'staff',measuresPerLine:3})`);
    const withoutCoda = await inspectNavigationPdf(await win.webContents.printToPDF({preferCSSPageSize:true,printBackground:true}));
    assert.ok(navigation.paths>withoutCoda.paths,'De PDF bevat extra vectorpaden voor het echte codateken.');
    const projectFile = process.argv.find(arg=>arg.startsWith('--baby-project='))?.slice('--baby-project='.length);
    if (projectFile) {
      const project = JSON.parse(fs.readFileSync(projectFile,'utf8'));
      const legacy = await win.webContents.executeJavaScript(legacySizesProbe(project));
      const [raw,migrated] = legacy;
      assert.equal(migrated.pages,raw.pages,'Een oud project behoudt het aantal pagina’s na het openen.');
      assert.deepEqual(migrated.measures,raw.measures);
      assert.deepEqual(migrated.rows.map(row=>[row.first,row.count]),raw.rows.map(row=>[row.first,row.count]));
      assert.deepEqual(migrated.spacing,raw.spacing);
      for (const key of ['noteInk','grips']) {
        assert.equal(migrated[key].length,raw[key].length);
        assert.ok(migrated[key].every((value,index)=>Math.abs(value-raw[key][index])<.1),`${key} behoudt de gedrukte grootte bij migratie.`);
      }
      assert.ok(migrated.rows.every((row,index)=>Math.abs(row.width-raw.rows[index].width)<.1 && Math.abs(row.height-raw.rows[index].height)<.1));
      fs.writeFileSync(path.join(output,'legacy-project-sizes.json'),JSON.stringify(legacy,null,2));
      const reports = [];
      for (const count of [1,2,3]) {
        const report = await win.webContents.executeJavaScript(projectProbe(project,count));
        assert.equal(report.result.pages,count);
        assert.equal(report.result.fit.reached,true);
        assert.deepEqual(report.measures,Array.from({length:81},(_,index)=>index+1));
        assert.ok(report.pages.every(page=>page.inside));
        assert.ok(report.pages.flatMap(page=>page.gaps).every(gap=>Math.abs(gap-(project.settings.systemGap ?? 15)) < .2),
          'De fysieke tussenruimte verandert niet door automatische paginavulling.');
        assert.deepEqual(report.rhythm67.flatMap(event=>event.notes),[[1,5],[2,7],[1,5],[3,7]]);
        const pdf = await win.webContents.printToPDF({preferCSSPageSize:true,printBackground:true});
        assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length,count,'PDF gebruikt hetzelfde aantal pagina’s');
        fs.writeFileSync(path.join(output,`Baby Brown - ${count} ${count===1?'pagina':'paginas'}.pdf`),pdf);
        reports.push(report);
      }
      fs.writeFileSync(path.join(output,'baby-brown-fit.json'),JSON.stringify(reports,null,2));

      const compact = await win.webContents.executeJavaScript(compactStaffProbe(project));
      const compactPath = path.join(output,'baby-brown-staff-67.json');
      fs.writeFileSync(compactPath,JSON.stringify(compact,null,2));
      assert.deepEqual(compact.bars.map(bar=>bar.measure),Array.from({length:81},(_,index)=>index+1));
      assert.deepEqual(compact.pages.flat().slice(0,4).map(row=>row.labels),[[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16]],
        'Gewenste vier maten per regel in het gefotografeerde bereik bij 67% notengrootte, 67% balkbreedte en 89% tekstgrootte.');
      assert.ok(compact.pages.flat().every(row=>row.withinPaper),'Regels passen binnen de paginamarges en boven de voettekst.');
      assert.ok(compact.bars.every(bar=>bar.notesFit && bar.chordsFit),'De muziek en akkoordnamen blijven binnen hun eigen maat.');
      const compactPdf = await win.webContents.printToPDF({preferCSSPageSize:true,printBackground:true});
      const printed = await pdfMeasureRows(compactPdf,[1,2,3,4]);
      assert.equal(printed.numPages,compact.result.pages);
      assert.ok(printed.ys.every(Number.isFinite)
        && Math.max(...printed.ys) - Math.min(...printed.ys) < 1,'PDF tekent de eerste vier maten op dezelfde regel.');
      fs.writeFileSync(path.join(output,'Baby Brown - vier maten per regel.pdf'),compactPdf);

      const manualProject = structuredClone(project);
      Object.assign(manualProject.settings,{
        orientation:'portrait',margin:50,staffWidth:100,noteSize:100,textSize:100,systemGap:15,
        showChords:true,chordGripDisplay:'none',measuresPerLine:4,rowsPerPage:'auto',pageOverrides:[],
        lineBreaks:[65],lineOverrides:[{startMeasure:65,count:4}],
      });
      const manual = await win.webContents.executeJavaScript(projectProbe(manualProject,0));
      assert.deepEqual(manual.measures,Array.from({length:81},(_,index)=>index+1));
      assert.deepEqual(manual.manualRow.measures,[66,67,68,69]);
      assert.ok(manual.manualRow.withinMargins && manual.manualRow.symbolsFit,'Alle noten, TAB en akkoorden passen in de regel.');
      assert.ok(manual.manualRow.scale >= .9 && manual.manualRow.scale < 1,'Deze regel benut de bladbreedte met beperkte lokale schaal.');
      assert.ok(manual.pages.every(page => page.inside));
      assert.ok(manual.pages.flatMap(page=>page.gaps).every(gap=>Math.abs(gap-15)<.2));
      assert.deepEqual(manual.rhythm67.flatMap(event=>event.notes),[[1,5],[2,7],[1,5],[3,7]]);
      const manualPdf = await win.webContents.printToPDF({preferCSSPageSize:true,printBackground:true});
      const printedManual = await pdfMeasureRows(manualPdf,[66,67,68,69],manual.manualRow.page);
      assert.equal(printedManual.numPages,manual.result.pages);
      assert.ok(printedManual.ys.every(Number.isFinite) && Math.max(...printedManual.ys)-Math.min(...printedManual.ys)<1);
      fs.writeFileSync(path.join(output,'Baby Brown - maten 66 tot 69.pdf'),manualPdf);
      fs.writeFileSync(path.join(output,'baby-brown-manual-row.json'),JSON.stringify(manual,null,2));

      const denseProject = structuredClone(project);
      Object.assign(denseProject.settings,{
        orientation:'landscape',margin:100,staffWidth:50,noteSize:150,textSize:160,
        annotations:[{measure:66,text:'Tijdens de drumfill rustig doorspelen tot aan de volgende maat.'}],
        measureOverrides:[{measure:66,sectionName:'Gitaar naar voren en begeleiding terugnemen bij de herhaling',
          text:'Hier speelt de leadgitaar rustig door. Houd in deze maat de eerste aanslag vast en zet voor het slot weer samen in.'}],
      });
      const dense = await win.webContents.executeJavaScript(projectProbe(denseProject,0));
      assert.deepEqual(dense.measures,Array.from({length:81},(_,index)=>index+1));
      assert.ok(dense.pages.every(page=>page.inside),'Ook met groot lettertype en smalle balken passen de regels binnen het papier');
      assert.ok(dense.result.warnings.some(warning=>warning.includes('zodat te hoge regels volledig binnen het papier passen')));
      assert.deepEqual(dense.rhythm67.flatMap(event=>event.notes),[[1,5],[2,7],[1,5],[3,7]]);
      const densePdf = await win.webContents.printToPDF({preferCSSPageSize:true,printBackground:true});
      assert.equal((densePdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length,dense.result.pages,'PDF en voorbeeld hebben evenveel liggende pagina’s');
      fs.writeFileSync(path.join(output,'baby-brown-dense-layout.json'),JSON.stringify(dense,null,2));
    }
  } finally { win.destroy(); }
  console.log(output);
  app.exit(0);
}).catch(error=>{ console.error(output,error); app.exit(1); });
