import assert from 'node:assert/strict';
import test from 'node:test';
import headerReader from '../desktop/pdf-header.cjs';
import rasterReader from '../desktop/pdf-header-raster.cjs';
import { applyPdfHeader } from '../src/pdf-metadata.mjs';

const text = (str,size,x,y) => ({str,transform:[size,0,0,size,x,y]});

test('PDF text identifies the title, opening tempo and explicit guitar label above the music', async () => {
  const document = {
    numPages:2,
    getPage:async()=>({rotate:0,
      getViewport:()=>({height:840,convertToViewportPoint:(x,y)=>[x,840-y]}),
      getTextContent:async()=>({items:[
        text('Partituur Studio',7,40,805),text('Oefenblad',19,40,775),
        text('Gitaar · G majeur · 84 BPM · 3/4 · Shell voicings',8,40,737),
        text('102 BPM',8,40,454),
      ]}),
    }),
    getMetadata:async()=>({info:{Title:'Bestandsnaam uit de PDF-eigenschappen'}}),
  };
  assert.deepEqual(await headerReader.readOpeningPdfHeader(document,1), {
    title:{value:'Oefenblad',page:1,method:'page-text'},
    tempo:{value:84,page:1,method:'page-text'},
    partName:{value:'Gitaar',page:1,method:'page-text'},
  });
  assert.deepEqual((await headerReader.readOpeningPdfHeader(document,2)).title,
    {value:'Bestandsnaam uit de PDF-eigenschappen',method:'pdf-title'});
});

test('opening tempo uses the printed beat unit and ignores unresolved ranges and conflicting tempi', () => {
  const detect = (...strings)=>headerReader.openingTempo(strings.map(text=>({text})));
  assert.equal(detect('Très calme ( ♩ = 66 )'),66);
  assert.equal(detect('Andante ( \uECA7\uECB7 = 120 )'),90);
  assert.equal(detect('♪ = 88'),44);
  assert.equal(detect('Tempo = 69,5'),69.5);
  assert.equal(detect('66'),undefined);
  assert.equal(detect('♩ = 66–72'),undefined);
  assert.equal(detect('66–72 BPM'),undefined);
  assert.equal(detect('84 BPM','tempo = 66'),undefined);
});

function rasterWithTempo({unit='quarter',dot=false}={}) {
  const width=400,height=600;
  const data=new Uint8ClampedArray(width*height*4).fill(255);
  const paint=(x,y,w,h,value=0)=>{
    for(let i=y;i<y+h;i++)for(let j=x;j<x+w;j++){
      const offset=(i*width+j)*4;
      data.fill(value,offset,offset+3);
    }
  };
  if(unit!=='none'){
    paint(136,102,2,24);
    paint(127,121,11,6);
    if(unit==='eighth')paint(136,102,7,5);
    if(unit==='half')paint(130,123,4,2,255);
  }
  if(dot)paint(140,123,2,2);
  paint(145,119,10,2);
  paint(145,124,10,2);
  paint(159,115,8,11);
  paint(170,115,8,11);
  return {data,width,height};
}

test('raster digits are only offered for reading next to a solid, unflagged, undotted quarter symbol', () => {
  const staff={y:.24,spacing:.013};
  const region = (options)=>rasterReader.scanRegions(rasterWithTempo(options),staff).tempo;
  assert.deepEqual(region(),{left:159,right:177,top:115,bottom:125});
  assert.equal(region({unit:'none'}),null);
  assert.equal(region({unit:'half'}),null);
  assert.equal(region({unit:'eighth'}),null);
  assert.equal(region({dot:true}),null);
});

test('opening source metadata preserves later tempi and applies the printed label only to an unnamed solo part', () => {
  const score={title:'Verkeerd',tempo:90,tempoMap:[{beat:0,bpm:90},{beat:8,bpm:105}],
    parts:[{id:'P1',name:'Voice',instrument:'other',program:53,notes:[{midi:60}]}],recognition:{},warnings:[]};
  const printed={title:{value:'La fille',method:'scan-header',page:2},tempo:{value:66,method:'scan-header',page:2},
    partName:{value:'Gitaar',method:'page-text',page:2}};
  applyPdfHeader(score,printed,[1,2]);
  assert.equal(score.title,'Verkeerd');
  applyPdfHeader(score,printed,[2]);
  assert.equal(score.title,'La fille');
  assert.equal(score.tempo,66);
  assert.deepEqual(score.tempoMap,[{beat:0,bpm:66},{beat:8,bpm:105}]);
  assert.deepEqual(score.parts,[{id:'P1',name:'Gitaar',instrument:'other',program:53,notes:[{midi:60}]}]);
  assert.equal(score.recognition.pdfHeader.tempo.method,'scan-header');
  const named={...score,parts:[{name:'Trompet',instrument:'other'}],recognition:{},warnings:[]};
  applyPdfHeader(named,printed,[2]);
  assert.equal(named.parts[0].name,'Trompet');
  const checked={...score,tempo:102,recognition:{sourceVerified:true},warnings:[]};
  applyPdfHeader(checked,printed,[2]);
  assert.equal(checked.tempo,102);
});
