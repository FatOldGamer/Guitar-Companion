import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

const heads=new Map([['\uf0cf',1],['\uf0fa',2],['\uf077',4]]);
const rests=new Map([['\uf0ce',1],['\uf0e4',.5],['\uf0ee',2],['\uf0b7',4],['\uf0e5',.25],['\uf0c5',.25],['\uf0a8',.125]]);
const flags=new Map([['\uf06a',1],['\uf04a',1],['\uf072',2],['\uf052',2],['\uf06b',2],['\uf04b',2],['\uf06c',3],['\uf04c',3]]);
const accidentals=new Map([['\uf062',-1],['\uf023',1],['\uf06e',0],['\uf0dc',-2],['\uf0c4',2]]);
const pitches=[0,2,4,5,7,9,11];
const identity=[1,0,0,1,0,0];
const require=createRequire(import.meta.url);
const pdfRoot=path.resolve(path.dirname(require.resolve('pdfjs-dist/legacy/build/pdf.mjs')),'../..');
const resource=name=>path.join(pdfRoot,name).replaceAll('\\','/')+'/';
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');

function multiply([a,b,c,d,e,f],[g,h,i,j,k,l]) {
  return [a*g+c*h,b*g+d*h,a*i+c*j,b*i+d*j,a*k+c*l+e,b*k+d*l+f];
}

function readGeometry(operators) {
  let matrix=identity;
  const saved=[],lines=[],polygons=[];
  const point=(x,y)=>[matrix[0]*x+matrix[2]*y+matrix[4],matrix[1]*x+matrix[3]*y+matrix[5]];
  for(const [index,op] of operators.fnArray.entries()){
    const args=operators.argsArray[index];
    if(op===OPS.save || op===OPS.paintFormXObjectBegin) saved.push(matrix);
    if(op===OPS.restore || op===OPS.paintFormXObjectEnd) matrix=saved.pop()??identity;
    if(op===OPS.transform || op===OPS.paintFormXObjectBegin && args[0]) matrix=multiply(matrix,op===OPS.transform?args:args[0]);
    if(op!==OPS.constructPath)continue;
    const [paint,sequences]=args;
    const stroke=[OPS.stroke,OPS.closeStroke,OPS.fillStroke,OPS.closeFillStroke].includes(paint);
    const fill=[OPS.fill,OPS.eoFill,OPS.fillStroke,OPS.eoFillStroke,OPS.closeFillStroke,OPS.closeEOFillStroke].includes(paint);
    if(!stroke&&!fill)continue;
    for(const sequence of sequences??[]){
      if(!sequence)continue;
      let vertices=[],straight=true;
      const finish=()=>{
        if(fill&&straight&&vertices.length>=3){
          const xs=vertices.map(p=>p[0]),ys=vertices.map(p=>p[1]);
          const left=Math.min(...xs),right=Math.max(...xs),bottom=Math.min(...ys),top=Math.max(...ys);
          if(right-left<2.4 && top-bottom>6)lines.push([(left+right)/2,bottom,(left+right)/2,top]);
          else if(top-bottom<1 && right-left>20)lines.push([left,(bottom+top)/2,right,(bottom+top)/2]);
          else polygons.push({vertices,left,right});
        }
        vertices=[];
        straight=true;
      };
      for(let offset=0;offset<sequence.length;){
        const command=sequence[offset++];
        if(command===0)finish();
        if(command===2 || command===3){straight=false;offset+=command===2?4:2;}
        if(command>4)break;
        const next=command===4?vertices[0]:point(sequence[offset++],sequence[offset++]);
        const previous=vertices.at(-1);
        if(next&&previous&&stroke&&(command===1||command===4))lines.push([...previous,...next]);
        if(next)vertices.push(next);
      }
      finish();
    }
  }
  return {lines,polygons};
}

function near(values,tolerance) {
  const groups=[];
  for(const value of [...values].sort((a,b)=>a-b)){
    if(!groups.length||value-groups.at(-1).at(-1)>tolerance)groups.push([]);
    groups.at(-1).push(value);
  }
  return groups.map(group=>group.reduce((sum,value)=>sum+value,0)/group.length);
}

function staves(lines,width) {
  const horizontal=lines.filter(([x,y,x2,y2])=>Math.abs(y-y2)<.3&&Math.abs(x-x2)>width*.35);
  const ys=near(horizontal.map(([,y])=>y),.4).reverse();
  const found=[];
  for(let index=0;index+4<ys.length;index++){
    const five=ys.slice(index,index+5),top=five[0],bottom=five[4],spacing=(top-bottom)/4;
    if(spacing<=2||spacing>=12||five.some((y,step)=>Math.abs(y-top+step*spacing)>.45))continue;
    const xs=horizontal.filter(([,y])=>five.some(lineY=>Math.abs(y-lineY)<.4)).flatMap(([x,,x2])=>[x,x2]);
    found.push({top,bottom,spacing,left:Math.min(...xs),right:Math.max(...xs)});
    index+=4;
  }
  return found;
}

function duration(head,vertical,polygons,chars,{left,right,spacing}) {
  let value=heads.get(head.symbol)??rests.get(head.symbol);
  if(value===1&&heads.has(head.symbol)){
    const stems=vertical.filter(([x,y,,y2])=>Math.min(Math.abs(x-head.x),Math.abs(x-head.x-head.width))<1.4 &&
      Math.abs(y-y2)>spacing*2 && head.y>=Math.min(y,y2)-.5 && head.y<=Math.max(y,y2)+.5);
    const stem=stems.sort((a,b)=>Math.min(Math.abs(a[1]-head.y),Math.abs(a[3]-head.y))-Math.min(Math.abs(b[1]-head.y),Math.abs(b[3]-head.y)))[0];
    if(!stem)return null;
    const [x,y,,y2]=stem,up=Math.abs(x-head.x-head.width)<Math.abs(x-head.x),tip=up?Math.max(y,y2):Math.min(y,y2);
    const beams=[];
    for(const polygon of polygons){
      if(polygon.right-polygon.left<spacing*.7||polygon.right-polygon.left>(right-left)*.65 || x<polygon.left-.8||x>polygon.right+.8)continue;
      const crossings=[];
      for(const [index,a] of polygon.vertices.entries()){
        const b=polygon.vertices[(index+1)%polygon.vertices.length];
        if(x<Math.min(a[0],b[0])-.8 || x>Math.max(a[0],b[0])+.8)continue;
        const position=Math.abs(b[0]-a[0])>.01?Math.max(0,Math.min(1,(x-a[0])/(b[0]-a[0]))):.5;
        crossings.push(a[1]+position*(b[1]-a[1]));
      }
      if(!crossings.length)continue;
      const crossing=crossings.reduce((sum,n)=>sum+n,0)/crossings.length;
      if(Math.abs(crossing-tip)<spacing*2.4&&(crossing-head.y)*(up?1:-1)>spacing)beams.push(crossing);
    }
    const attached=beams.some(beam=>Math.abs(beam-tip)<spacing*.8)?near(beams,spacing*.15).length:0;
    const flag=chars.filter(glyph=>flags.has(glyph.symbol)&&Math.abs(glyph.x-x)<Math.max(1.2,spacing*.65)&&Math.abs(glyph.y-head.y)<spacing*6);
    value=1/2**Math.max(attached,...flag.map(glyph=>flags.get(glyph.symbol)));
  }
  const dots=chars.filter(glyph=>glyph.symbol==='\uf02e'&&glyph.x>head.x+head.width*.7&&glyph.x<head.x+head.width+spacing*1.7&&Math.abs(glyph.y-head.y)<spacing*.7);
  return value*(2-.5**dots.length);
}

function readSystem(staff,chars,geometry,previousMeter) {
  const {left,right,top,bottom,spacing}=staff;
  const systemGlyphs=chars.filter(glyph=>glyph.x>=left-3&&glyph.x<=right+2&&glyph.y>=bottom-spacing*3&&glyph.y<=top+spacing*3);
  const music=systemGlyphs.filter(glyph=>heads.has(glyph.symbol)||rests.has(glyph.symbol));
  const first=Math.min(right,...music.map(glyph=>glyph.x));
  const clefGlyph=systemGlyphs.find(glyph=>glyph.x<first&&['\uf026','\uf03f'].includes(glyph.symbol));
  const clef=clefGlyph?.symbol==='\uf03f'?'F':'G';
  const signs=systemGlyphs.filter(glyph=>glyph.x>(clefGlyph?.x+clefGlyph?.width||left)&&glyph.x<first-spacing*2.3&&['\uf062','\uf023'].includes(glyph.symbol)&&glyph.y>=bottom-spacing&&glyph.y<=top+spacing);
  const signature=new Map(signs.map((glyph,index)=>[(glyph.symbol==='\uf062'?'BEADGCF':'FCGDAEB')[index],accidentals.get(glyph.symbol)]));
  const meterGlyphs=systemGlyphs.filter(glyph=>glyph.x>left&&glyph.x<first&&glyph.y>bottom-spacing*.3&&glyph.y<top+spacing*.3&&/^[\uf030-\uf0392-9]$/u.test(glyph.symbol)).sort((a,b)=>b.y-a.y);
  const meter=meterGlyphs.length===2&&Math.abs(meterGlyphs[0].x-meterGlyphs[1].x)<1?
    meterGlyphs.map(glyph=>Number(glyph.symbol)||glyph.symbol.codePointAt(0)-0xf030):previousMeter;
  const vertical=geometry.lines.filter(([x,y,x2,y2])=>Math.abs(x-x2)<.3&&Math.abs(y-y2)>7);
  const bars=vertical.filter(([x,y,,y2])=>Math.abs(Math.max(y,y2)-top)<.25&&Math.abs(Math.min(y,y2)-bottom)<.25&&
    !music.some(glyph=>heads.has(glyph.symbol)&&(Math.abs(x-glyph.x)<1.2||Math.abs(x-glyph.x-glyph.width)<1.5)&&glyph.y>bottom-.5&&glyph.y<top+.5));
  const edges=near([...bars.map(([x])=>x),right],spacing*1.1);
  if(edges[0]>left+spacing*2)edges.unshift(left);
  else edges[0]=left;
  const contains=(glyph,x1,x2)=>x1-.2<=glyph.x&&glyph.x<x2-.2;
  for(let index=edges.length-2;index>=0;index--){
    const x1=edges[index],x2=edges[index+1];
    if(edges.length<=2 || music.some(glyph=>contains(glyph,x1,x2)))continue;
    const repeat=index===0&&systemGlyphs.some(glyph=>glyph.symbol==='\uf02e'&&glyph.x>x2&&glyph.x<x2+spacing*1.5);
    const courtesy=x2-x1<spacing*15&&systemGlyphs.some(glyph=>accidentals.has(glyph.symbol)&&contains(glyph,x1,x2));
    if(repeat||courtesy)edges.splice(index===edges.length-2?index:index+1,1);
  }
  const measures=edges.slice(0,-1).map((start,index)=>{
    const alterations=new Map(),end=edges[index+1],notes=[],events=[];
    let beat=0,group=null;
    for(const glyph of music.filter(glyph=>contains(glyph,start,end)).sort((a,b)=>a.x-b.x)){
      const length=duration(glyph,vertical,geometry.polygons,systemGlyphs,staff),rest=rests.has(glyph.symbol);
      if(!group||rest||group.rest||Math.abs(glyph.x-group.x)>=1.5){
        beat+=group?.duration??0;
        group={x:glyph.x,rest,duration:length};
      }else if(Number.isFinite(length))group.duration=Math.max(group.duration??0,length);
      events.push({beat,duration:length,rest});
      if(rest)continue;
      const step=Math.round((glyph.y-bottom)/(spacing/2))+(clef==='F'?18:30),octave=Math.floor(step/7),letter=(step%7+7)%7;
      const sign=systemGlyphs.filter(candidate=>accidentals.has(candidate.symbol)&&!signs.includes(candidate)&&candidate.x>=start-.2&&candidate.x<glyph.x&&glyph.x-candidate.x<spacing*2.8&&Math.abs(candidate.y-glyph.y)<spacing*.22).sort((a,b)=>b.x-a.x)[0];
      if(sign)alterations.set(step,accidentals.get(sign.symbol));
      notes.push({beat,duration:length,midi:12*(octave+1)+pitches[letter]+(alterations.get(step)??signature.get('CDEFGAB'[letter])??0)});
    }
    const clock=beat+(group?.duration??0),expected=meter?.[0]*4/meter?.[1];
    return {start,end,clock,expected:Number.isFinite(expected)?expected:null,closed:clock===expected&&events.every(event=>event.duration!==null),notes};
  });
  return {staff,clef,meter,measures};
}

async function readPdf(file) {
  const bytes=await fs.readFile(file);
  const loading=getDocument({data:new Uint8Array(bytes),verbosity:0,disableFontFace:true,useSystemFonts:false,useWorkerFetch:false,stopAtErrors:true,cMapPacked:true,
    cMapUrl:resource('cmaps'),standardFontDataUrl:resource('standard_fonts'),wasmUrl:resource('wasm')});
  try{
    const document=await loading.promise, pages=[];
    let meter=null;
    for(let pageNumber=1;pageNumber<=document.numPages;pageNumber++){
      const page=await document.getPage(pageNumber);
      const [operators,{items}]=await Promise.all([page.getOperatorList(),page.getTextContent({disableNormalization:true})]);
      const glyphs=items.filter(item=>item.str&&[...item.str.trim()].length===1).map(item=>({symbol:item.str.trim(),x:item.transform[4],y:item.transform[5],width:item.width,font:item.fontName}));
      const known=glyphs.filter(glyph=>heads.has(glyph.symbol)||rests.has(glyph.symbol));
      const geometry=readGeometry(operators);
      const staffs=staves(geometry.lines,page.view[2]-page.view[0]);
      const systems=[];
      if(known.length){for(const staff of staffs){const system=readSystem(staff,glyphs,geometry,meter);meter=system.meter;systems.push(system);}}
      pages.push({page:pageNumber,knownGlyphs:known.length,textOperators:operators.fnArray.filter(op=>op===OPS.showText).length,
        drawnPaths:operators.fnArray.filter(op=>op===OPS.constructPath).length,staffs:staffs.length,systems,
        ...(known.length?staffs.length?{}:{fallback:'Geen herkenbare notenbalk'}:{fallback:'Geen herkend muzieklettertype'})});
      page.cleanup();
    }
    return {sha256:sha256(bytes),pages,measures:pages.flatMap(page=>page.systems).flatMap(system=>system.measures)};
  }finally{await loading.destroy();}
}

const [a4,publicationFile,alternativeCases,destination]=process.argv.slice(2);
assert.ok(a4&&publicationFile&&alternativeCases&&destination);
const {files:published,sources}=JSON.parse(await fs.readFile(publicationFile,'utf8'));
const publishedSources=new Map(sources.map(source=>[source.name,source]));
const library=path.dirname(path.dirname(publicationFile));
const corpus=(await fs.readdir(a4)).filter(file=>file.toLowerCase().endsWith('.pdf')).sort((a,b)=>a.localeCompare(b,'nl'));
const external=(JSON.parse(await fs.readFile(alternativeCases,'utf8'))).filter(row=>['arabesque','mandoline'].includes(row.id));
const results=[];
for(const sample of [...corpus.map(name=>({name,file:path.join(a4,name),a4:true})),...external.map(item=>({...item,name:path.basename(item.file)}))]){
  let record;
  try{
    const started=performance.now();
    const {sha256:sourceSha256,pages,measures}=await readPdf(sample.file);
    const publication=publishedSources.get(sample.name);
    const referenceKey=publication?.parts[0]?.files.project;
    let sourceMeasures=null;
    if(sample.a4&&publication?.sha256===sourceSha256&&published[publication.source]===sourceSha256&&published[referenceKey]){
      const reference=await fs.readFile(path.join(library,referenceKey));
      if(sha256(reference)===published[referenceKey])sourceMeasures=JSON.parse(reference).score.measures.length;
    }
    record={...sample,sourceSha256,sourceMeasures,referenceKey,recognizedMeasures:measures.length,clockClosed:measures.filter(bar=>bar.closed).length,pages,
      durationMs:Math.round(performance.now()-started)};
  }catch(error){record={...sample,error:error.message};}
  results.push(record);
  if(results.length%10===0||results.length===corpus.length)console.log(`${results.length}/${corpus.length+external.length}`);
}
await fs.writeFile(destination,JSON.stringify({results},null,2)+'\n');
