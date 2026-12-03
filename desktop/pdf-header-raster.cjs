'use strict';

const { execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { promisify } = require('node:util');
const {inspectScorePage,createScoreRasterizer} = require('./pdf-score-layout.cjs');
const {normalizedTitle} = require('./pdf-header.cjs');

const exec = promisify(execFile);
const dependencies = {
  'leptonica-1.87.0-1.5.13-windows-x86_64.jar': ['libwinpthread-1.dll','libgcc_s_seh-1.dll','libgomp-1.dll','libstdc++-6.dll','libleptonica-6.dll'],
  'tesseract-5.5.2-1.5.13-windows-x86_64.jar': ['libtesseract55.dll'],
};
const confidence = { title:75, tempo:75 };

const inkAt = (pixels,x,y) => {
  const index=(y*pixels.width+x)*4;
  return pixels.data[index]+pixels.data[index+1]+pixels.data[index+2]<390;
};

function titleRegion(pixels, end, space) {
  const regions=[];
  const {width,height}=pixels;
  for(let y=Math.ceil(height*.035);y<end;y++) {
    let left=width,right=0,ink=0;
    for(let x=Math.ceil(width*.07);x<width*.93;x++) {
      if (!inkAt(pixels,x,y)) continue;
      left=Math.min(left,x);right=x;ink++;
    }
    if (ink<width*.014) continue;
    const prior=regions.at(-1);
    if (prior&&y-prior.bottom<=2) {
      prior.bottom=y;prior.left=Math.min(prior.left,left);prior.right=Math.max(prior.right,right);
    } else regions.push({left,right,top:y,bottom:y});
  }
  const ranked=regions.filter(region=>region.bottom-region.top>=2.4*space&&region.right-region.left>=width*.24&&
    region.right-region.left<=width*.83&&Math.abs((region.left+region.right)/2-width/2)<width*.19).sort((a,b)=>(b.bottom-b.top)-(a.bottom-a.top));
  const [first,second]=ranked;
  return first&&(!second||first.bottom-first.top>1.3*(second.bottom-second.top))?first:null;
}

function connectedInk(pixels, top, bottom) {
  const {width}=pixels,height=bottom-top;
  const occupied=new Uint8Array(width*height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)occupied[y*width+x]=inkAt(pixels,x,y+top);
  const stack=new Int32Array(occupied.length),result=[];
  for(let index=0;index<occupied.length;index++){
    if(!occupied[index])continue;
    let n=1,left=width,right=0,yMin=height,yMax=0,area=0;
    stack[0]=index;occupied[index]=0;
    while(n){
      const current=stack[--n],x=current%width,y=(current-x)/width;
      left=Math.min(left,x);right=Math.max(right,x);yMin=Math.min(yMin,y);yMax=Math.max(yMax,y);area++;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        const row=y+dy,column=x+dx,neighbor=row*width+column;
        if(row<0||row>=height||column<0||column>=width||!occupied[neighbor])continue;
        occupied[neighbor]=0;stack[n++]=neighbor;
      }
    }
    if(area>=3)result.push({left,right,top:yMin+top,bottom:yMax+top,width:right-left+1,height:yMax-yMin+1,area});
  }
  return result.sort((a,b)=>a.left-b.left);
}

function hasPlainQuarter(pixels, glyph) {
  const slice=(from,to)=>{
    let filled=0,width=0;
    for(let y=from;y<=to;y++){
      let row=0;
      for(let x=glyph.left;x<=glyph.right;x++)if(inkAt(pixels,x,y))row++;
      filled+=row;width=Math.max(width,row);
    }
    return {width,density:filled/(glyph.width*(to-from+1))};
  };
  const stem=slice(glyph.top+1,glyph.top+Math.ceil(glyph.height*.46));
  const head=slice(glyph.bottom-Math.floor(glyph.height*.19),glyph.bottom-1);
  let openRows=0;
  for(let y=glyph.bottom-Math.floor(glyph.height*.26);y<glyph.bottom;y++){
    const row=Array.from({length:glyph.width},(_,index)=>inkAt(pixels,glyph.left+index,y)?'1':'0').join('');
    if(/100+1/.test(row))openRows++;
  }
  // An up-stem with a solid head rules out flagged and open-head beat units.
  return stem.width<=Math.ceil(glyph.width*.35)&&head.density>=.57&&openRows<2;
}

function printedDigits(pieces,equal,space){
  const nearby=pieces.filter(part=>part.left>equal.right&&part.left<equal.right+space*5.2&&
    Math.abs(part.bottom-equal.bottom)<space*.38&&part.height>=space*.85&&part.height<=space*1.7&&part.width>=space*.52);
  const [first,...rest]=nearby;
  if(!first||first.left-equal.right>space*1.5)return null;
  const group=[first];
  for(const next of rest){
    if(next.left-group.at(-1).right>space*.65||next.height<.8*first.height||next.height>1.22*first.height)break;
    group.push(next);
  }
  if(group.length<2||group.length>3)return null;
  return {left:first.left,right:group.at(-1).right,top:Math.min(...group.map(row=>row.top)),bottom:Math.max(...group.map(row=>row.bottom))};
}

function tempoRegion(pixels, start, end, space) {
  if(end-start<2*space)return null;
  const pieces=connectedInk(pixels,start,end);
  const horizontal=pieces.filter(part=>part.width>=space*.64&&part.width<=space*2.7&&part.height<=space*.3&&part.area>=part.width*part.height*.5);
  const candidates=[];
  for(const upper of horizontal){
    const lower=horizontal.find(part=>Math.abs(part.left-upper.left)<space*.22&&Math.abs(part.right-upper.right)<space*.22&&
      part.top-upper.bottom>=space*.25&&part.top-upper.bottom<=space*.85);
    if(!lower)continue;
    const note=pieces.filter(part=>part.right<lower.left&&lower.left-part.right<space*1.3&&
      Math.abs(part.bottom-lower.bottom)<space*.42&&part.height>=space*2&&part.height<=space*4.8&&
      part.width>=space*.65&&part.width<=space*2.4).find(part=>hasPlainQuarter(pixels,part));
    if(!note||pieces.some(part=>part.left>note.right&&part.right<lower.left&&Math.abs(part.bottom-note.bottom)<space*.3))continue;
    const digits=printedDigits(pieces,lower,space);
    if(digits)candidates.push(digits);
  }
  return candidates.length===1?candidates[0]:null;
}

function cropImage(createCanvas, canvas, region, multiplier){
  const width=region.right-region.left+1,height=region.bottom-region.top+1;
  const padding=8,output=createCanvas(width*multiplier+padding*2,height*multiplier+padding*2);
  const context=output.getContext('2d');
  context.fillStyle='white';context.fillRect(0,0,output.width,output.height);
  context.drawImage(canvas,region.left,region.top,width,height,padding,padding,width*multiplier,height*multiplier);
  return output.toBuffer('image/png');
}

function scanRegions(pixels, firstStaff) {
  const staffLine=Math.floor(firstStaff.y*pixels.height),space=firstStaff.spacing*pixels.height;
  if(staffLine<pixels.height*.07||staffLine>pixels.height*.36||space<3)return {};
  const title=titleRegion(pixels,staffLine-Math.ceil(space*3),space);
  const start=Math.max(title?.bottom??0,staffLine-Math.ceil(space*14));
  const tempo=tempoRegion(pixels,start,staffLine-Math.ceil(space*1.4),space);
  return {title,tempo};
}

async function prepareLibraries(directory,home,load,signal) {
  const {unzipSync}=load('fflate');
  for(const [archive,names] of Object.entries(dependencies)){
    const file=path.join(home,'app',archive);
    if((await fs.stat(file)).size>20*1024*1024)throw Error('Ongeldige grootte van de lokale leesbibliotheek.');
    const unpacked=unzipSync(await fs.readFile(file,{signal}),{filter:entry=>names.includes(path.posix.basename(entry.name))&&entry.originalSize<=8*1024*1024});
    for(const name of names){
      const rows=Object.entries(unpacked).filter(([candidate])=>path.posix.basename(candidate)===name);
      if(rows.length!==1)throw Error('Een bibliotheek voor de lokale PDF-koptekst ontbreekt.');
      await fs.writeFile(path.join(directory,name),rows[0][1],{signal});
    }
  }
}

async function recognizeCrops(crops,{home,load,signal}) {
  const temporary=path.resolve(os.tmpdir());
  const directory=await fs.mkdtemp(path.join(temporary,'gc-pdf-header-'));
  try{
    await prepareLibraries(directory,home,load,signal);
    const manifest=[];
    for(const [index,{field,mode,data}] of crops.entries()){
      const file=`crop-${index}.png`;
      await fs.writeFile(path.join(directory,file),data,{signal});
      manifest.push({field,mode,file});
    }
    const manifestPath=path.join(directory,'crops.json'),helper=path.join(directory,'pdf-header-ocr.ps1');
    await fs.writeFile(manifestPath,JSON.stringify(manifest),{signal});
    await fs.writeFile(helper,await fs.readFile(path.join(__dirname,'pdf-header-ocr.ps1'),{signal}),{signal});
    const powershell=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
    const {stdout}=await exec(powershell,['-NoLogo','-NoProfile','-NonInteractive','-File',helper,'-Folder',directory,
      '-Tessdata',path.join(home,'tessdata'),'-Manifest',manifestPath],{signal,windowsHide:true,cwd:directory,maxBuffer:65_536});
    return JSON.parse(stdout);
  }finally{
    if(path.dirname(directory)===temporary&&/^gc-pdf-header-/.test(path.basename(directory)))await fs.rm(directory,{recursive:true,force:true,maxRetries:3});
  }
}

function agreeingReading(readings,field,validate){
  const values=readings.filter(row=>row.Field===field&&row.Confidence>=confidence[field]).map(row=>validate(row.Text.trim()));
  return values.length===2&&values[0]&&values[0]===values[1]?values[0]:undefined;
}

function createScanHeaderReader(home,load){
  return async ({page,ops,signal})=>{
    if(process.platform!=='win32'||!home)return {};
    const {createCanvas}=load('@napi-rs/canvas');
    const rasterize=createScoreRasterizer(createCanvas);
    let pixels;
    const layout=await inspectScorePage(page,ops,{signal,rasterize:async()=>pixels=await rasterize(page,signal)});
    if(!pixels||layout.features.imageCoverage<.35||layout.staves[0]?.lines!==5)return {};
    const regions=scanRegions(pixels,layout.staves[0]);
    const canvas=createCanvas(pixels.width,pixels.height),context=canvas.getContext('2d');
    const image=context.createImageData(pixels.width,pixels.height);image.data.set(pixels.data);context.putImageData(image,0,0);
    const crops=[];
    if(regions.title)for(const mode of [6,11])crops.push({field:'title',mode,data:cropImage(createCanvas,canvas,regions.title,1)});
    if(regions.tempo)for(const scale of [2,3])crops.push({field:'tempo',mode:7,data:cropImage(createCanvas,canvas,regions.tempo,scale)});
    if(!crops.length)return {};
    const readings=await recognizeCrops(crops,{home,load,signal});
    const title=agreeingReading(readings,'title',normalizedTitle);
    const tempo=agreeingReading(readings,'tempo',value=>/^\d{2,3}$/.test(value)&&Number(value)>=15&&Number(value)<=1000?Number(value):undefined);
    return {title,tempo};
  };
}

module.exports = {createScanHeaderReader,scanRegions};
