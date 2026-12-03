import assert from 'node:assert/strict';
import test from 'node:test';
import scoreLayout from '../desktop/pdf-score-layout.cjs';

const ops = {save:10,restore:11,transform:12,stroke:20,fill:22,constructPath:91,paintImageXObject:85};
const identity = [1,0,0,1,0,0];
const getRows = (start,count,space) => Array.from({length:count},(_,index)=>start+index*space);
const paths = (rows) => rows.map(y=>[ops.stroke,[Float32Array.from([0,5,y,1,89,y])]]);
function page(fnArray,argsArray,items = []) {
  return {pageNumber:1,getViewport:()=>({width:100,height:300,transform:identity}),
    getOperatorList:async()=>({fnArray,argsArray}),getTextContent:async()=>({items})};
}

test('score geometry combines transforms and distinguishes a paired six-line vector staff',async()=>{
  const drawing = paths([...getRows(5,5,4),...getRows(28,6,4),...getRows(83,5,4)]);
  const original = page([ops.save,ops.transform,...drawing.map(()=>ops.constructPath),ops.restore],
    [null,[1,0,0,1,6,34],...drawing,null],
    [{str:'\uE0A4\uE0A4\uE0A4\uE0A4',transform:[1,0,0,1,23,44]},
      {str:'B♭7',transform:[1,0,0,1,27,36]}]);
  const info = await scoreLayout.inspectScorePage(original,ops);
  assert.deepEqual([info.kind,info.notation,info.staffCount,info.tablatureCount,info.staffSpace,info.musicFont,info.chordSymbols],
    ['vector','likely',2,1,4,true,1]);
  assert.deepEqual(info.staves.map(row=>[row.x,row.y,row.lines]),[[.11,.13,5],[.11,.2067,6],[.11,.39,5]]);
  assert.equal(info.confirmedTab,0,'vector geometry alone does not turn TAB separation on');
});

test('staff preflight recognizes a raster score with a mild angle and conservatively treats a six-line candidate',async()=>{
  const original = page([ops.transform,ops.paintImageXObject],[[100,0,0,300,0,0],['scan',400,600]]);
  const width = 400, height = 600;
  const data = new Uint8ClampedArray(width*height*4).fill(255);
  for (const y of [...getRows(135,5,8),...getRows(211,6,8)]) {
    for (let x=54;x<353;x++) {
      const i = ((y+Math.round(.018*(x-width/2)))*width+x)*4;
      data.fill(0,i,i+3);
    }
  }
  const rasterize = async()=>({data,width,height});
  const info = await scoreLayout.inspectScorePage(original,ops,{rasterize});
  assert.deepEqual([info.kind,info.notation,info.staffCount,info.tablatureCount,info.tabCandidates,info.otherStaves],
    ['raster','likely',1,0,1,1]);
  assert.equal(info.features.skew,.018);
  assert.equal(info.features.pixelStaves,2);
  assert.equal(info.confirmedTab,0,'an unlabelled or slanted staff is not confirmed TAB');
  assert.deepEqual(await scoreLayout.inspectScorePage(original,ops,{rasterize,profile:{}}),info);
});

test('preview confirms the same labelled TAB geometry used by recognition, keeping notation independent',async()=>{
  const width=1250,height=1300,data=new Uint8ClampedArray(width*height*4).fill(255);
  const ink=(left,right,top,bottom,shade=0)=>{
    for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
      const offset=(y*width+x)*4;
      data.fill(shade,offset,offset+3);
    }
  };
  for(const y of [...getRows(40,5,25),...getRows(280,5,25)])ink(40,1001,y,y+1,195);
  ink(49,73,284,289);ink(59,63,292,319);
  ink(52,54,330,359);ink(68,70,330,359);ink(52,70,350,354);
  ink(50,67,367,370);ink(50,53,371,389);
  const original=page([ops.transform,ops.paintImageXObject],[[100,0,0,300,0,0],['scan',width,height]]);
  const rasterize=async()=>({data,width,height});
  const result=await scoreLayout.inspectScorePage(original,ops,{rasterize});
  assert.equal(result.confirmedTab,1);
  assert.equal(result.notation,'likely');
  data.fill(255,0,200*width*4);
  const standalone=await scoreLayout.inspectScorePage(original,ops,{rasterize});
  assert.equal(standalone.confirmedTab,0);
});

test('a PDF title without drawn staves and an unanalysed image page stay distinct',async()=>{
  const text = page([],[],[{str:'SONATE',transform:[1,0,0,1,20,20]}]);
  const image = page([ops.transform,ops.paintImageXObject],[[100,0,0,300,0,0],['scan',400,600]]);
  const title = await scoreLayout.inspectScorePage(text,ops);
  const unknown = await scoreLayout.inspectScorePage(image,ops);
  assert.deepEqual([title.kind,title.notation,unknown.kind,unknown.notation],['vector','none','raster','unknown']);
});

test('a raster with many long lines stays uncertain when regular staves could not be separated',async()=>{
  const original = page([ops.transform,ops.paintImageXObject],[[100,0,0,300,0,0],['scan',400,600]]);
  const width = 400, height = 600;
  const data = new Uint8ClampedArray(width*height*4).fill(255);
  for (const y of [42,68,95,126,160,197,237,281,332,390,453,524]) {
    for (let x=54;x<353;x++) {
      const i = (y*width+x)*4;
      data.fill(0,i,i+3);
    }
  }
  const info = await scoreLayout.inspectScorePage(original,ops,{rasterize:async()=>({data,width,height})});
  assert.equal(info.notation,'unknown');
  assert.equal(info.staffCount,0);
  assert.ok(info.features.pixelBands>=9);
});

test('faint raster staves indicate probable music without reporting an unverified staff count',async()=>{
  const original = page([ops.transform,ops.paintImageXObject],[[100,0,0,300,0,0],['scan',400,600]]);
  const width=400,height=600;
  const data=new Uint8ClampedArray(width*height*4).fill(255);
  for(const y of [...getRows(135,5,8),...getRows(203,5,8)]){
    for(let x=54;x<353;x++){
      const offset=(y*width+x)*4;
      data.fill(165,offset,offset+3);
    }
  }
  const info=await scoreLayout.inspectScorePage(original,ops,{rasterize:async()=>({data,width,height})});
  assert.equal(info.notation,'likely');
  assert.equal(info.staffCount,0);
  assert.equal(info.tablatureCount,0);
  assert.deepEqual(info.staves,[]);
});
