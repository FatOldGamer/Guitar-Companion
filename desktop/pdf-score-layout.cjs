'use strict';

const {pairedTabRegions} = require('./pdf-tab-suppression.cjs');

const IDENTITY = [1, 0, 0, 1, 0, 0];
const RASTER_SIDE = 1600;
const MAX_OPERATORS = 100_000;
const DARK_LINE_INK = 130;
const FAINT_LINE_INK = 175;
// Chosen on the 15 manually counted Bladmuziek pages. Held-out scores are not used to fit it.
const PROFILE = {lineInk:.38};
const MUSIC_GLYPH = /[\uE000-\uF8FF\u{1D100}-\u{1D1FF}]/gu;
const CHORD_NAME = /^[A-G][#♯b♭]?(?:(?:maj|min|dim|aug|sus|add|m|M|Δ|°|ø|\+|-)?\d*(?:\([b#♭♯]?\d+\))?(?:\/[A-G][b#♭♯]?)?)$/u;

function multiply([a,b,c,d,e,f], [g,h,i,j,k,l]) {
  return [a*g+c*h, b*g+d*h, a*i+c*j, b*i+d*j, a*k+c*l+e, b*k+d*l+f];
}

function transformed([a,b,c,d,e,f], x, y) {
  return [a*x+c*y+e, b*x+d*y+f];
}

function lineSegment(lines, start, end, eccentricity = 0.25) {
  if (!start || !end || Math.abs(start[1]-end[1]) > eccentricity) return;
  const left = Math.min(start[0], end[0]);
  const right = Math.max(start[0], end[0]);
  if (right-left >= 4) lines.push({left,right,y:(start[1]+end[1])/2});
}

function drawnLines(sequence, matrix, {stroke,fill}, lines) {
  let first, previous, vertices = [], linear = true;
  const flush = () => {
    if (fill && !stroke && linear && vertices.length >= 3 && vertices.length <= 6) {
      const xs = vertices.map(point => point[0]);
      const ys = vertices.map(point => point[1]);
      const top = Math.min(...ys);
      const bottom = Math.max(...ys);
      if (bottom-top <= 0.95) lineSegment(lines,[Math.min(...xs),(top+bottom)/2],[Math.max(...xs),(top+bottom)/2]);
    }
    vertices = [];
    first = previous = undefined;
    linear = true;
  };
  for (let i=0; i<sequence.length;) {
    const command = sequence[i++];
    if (command === 0) {
      flush();
      first = previous = transformed(matrix,sequence[i++],sequence[i++]);
      vertices.push(first);
    } else if (command === 1) {
      const next = transformed(matrix,sequence[i++],sequence[i++]);
      if (stroke) lineSegment(lines,previous,next);
      previous = next;
      if (vertices.length <= 6) vertices.push(next);
    } else if (command === 2 || command === 3) {
      linear = false;
      i += command === 2 ? 4 : 2;
      previous = transformed(matrix,sequence[i++],sequence[i++]);
    } else if (command === 4) {
      if (stroke) lineSegment(lines,previous,first);
      previous = first;
    } else break;
  }
  flush();
}

function imageArea(matrix, width, height) {
  const corners = [[0,0],[1,0],[0,1],[1,1]].map(([x,y])=>transformed(matrix,x,y));
  const xs = corners.map(([x])=>x), ys = corners.map(([,y])=>y);
  const visible = (values, size)=>Math.max(0,Math.min(size,Math.max(...values))-Math.max(0,Math.min(...values)));
  return visible(xs,width)*visible(ys,height)/(width*height);
}

function updateTransform(stack, matrix, op, args, ops) {
  if (op === ops.save || op === ops.paintFormXObjectBegin) stack.push(matrix);
  if (op === ops.restore || op === ops.paintFormXObjectEnd) return stack.pop() ?? IDENTITY;
  if (op === ops.transform) return multiply(matrix,args);
  return op === ops.paintFormXObjectBegin && args?.[0] ? multiply(matrix,args[0]) : matrix;
}

function vectorGeometry(operations, ops, viewport) {
  let matrix = IDENTITY, imageCoverage = 0, images = 0, vectorPaths = 0;
  const stack = [], lines = [];
  const imageOps = new Set(['paintImageXObject','paintInlineImageXObject','paintImageXObjectRepeat',
    'paintInlineImageXObjectGroup','paintImageMaskXObject','paintImageMaskXObjectGroup',
    'paintImageMaskXObjectRepeat','paintSolidColorImageMask'].map(name=>ops[name]).filter(Number.isInteger));
  const strokeOps = new Set(['stroke','closeStroke','fillStroke','eoFillStroke','closeFillStroke','closeEOFillStroke'].map(name=>ops[name]));
  const fillOps = new Set(['fill','eoFill','fillStroke','eoFillStroke','closeFillStroke','closeEOFillStroke'].map(name=>ops[name]));
  const {width,height,transform} = viewport;
  for (const [index,op] of operations.fnArray.entries()) {
    const args = operations.argsArray[index];
    matrix = updateTransform(stack,matrix,op,args,ops);
    if (imageOps.has(op)) {
      images++;
      imageCoverage += imageArea(multiply(transform,matrix),width,height);
    }
    if (op !== ops.constructPath) continue;
    const stroke = strokeOps.has(args?.[0]), fill = fillOps.has(args?.[0]);
    if (!stroke && !fill) continue;
    vectorPaths++;
    const pathMatrix = multiply(transform,matrix);
    for (const sequence of args[1] ?? []) if (sequence) drawnLines(sequence,pathMatrix,{stroke,fill},lines);
  }
  return {images,vectorPaths,imageCoverage:Math.min(1,imageCoverage),lines};
}

function longestSpan(lines, width) {
  let best = null, range = null;
  for (const line of [...lines].sort((a,b)=>a.left-b.left)) {
    const left = Math.max(0,line.left), right = Math.min(width,line.right);
    if (right<=left) continue;
    if (!range || left>range.right+width*.015) range = {left,right,ink:right-left};
    else {
      range.ink += Math.max(0,right-Math.max(left,range.right));
      range.right = Math.max(range.right,right);
    }
    if (!best || range.ink>best.ink) best = {...range};
  }
  return best;
}

function vectorBands(lines, width, height) {
  const bands = [];
  for (const line of lines.filter(line=>line.y>=0&&line.y<height).sort((a,b)=>a.y-b.y)) {
    if (!bands.length || line.y-bands.at(-1)[0].y>.5) bands.push([]);
    bands.at(-1).push(line);
  }
  const result = [];
  for (const band of bands) {
    const span = longestSpan(band,width);
    if (span && span.right-span.left>=width*.26 && span.ink>=.70*(span.right-span.left)) {
      result.push({left:span.left,right:span.right,y:band.reduce((total,row)=>total+row.y,0)/band.length});
    }
  }
  return result;
}

function sharedWidth(a,b) {
  return Math.max(0, Math.min(a.right,b.right)-Math.max(a.left,b.left))/
    Math.min(a.right-a.left,b.right-b.left);
}

function collectStaff(bands, first, last, count, spacing, tolerance) {
  const chosen = [first];
  let drift = 0;
  for (let index=1; index<count-1;index++) {
    const goal = first.y+index*spacing;
    const match = bands.filter(band=>Math.abs(band.y-goal)<=tolerance&&sharedWidth(first,band)>=.76)
      .sort((a,b)=>Math.abs(a.y-goal)-Math.abs(b.y-goal))[0];
    if (!match) return null;
    chosen.push(match);
    drift += Math.abs(match.y-goal)/spacing;
  }
  chosen.push(last);
  return {chosen,drift};
}

function candidates(bands,minSpace,maxSpace,tolerance) {
  const results = [];
  for (const [start,first] of bands.entries()) {
    const nearby = bands.slice(start+1).filter(band=>band.y-first.y<=maxSpace*5);
    for (const last of nearby.slice(3)) {
      if (sharedWidth(first,last)<.76) continue;
      const height = last.y-first.y;
      for (const count of [5,6]) {
        const spacing = height/(count-1);
        if (spacing<minSpace||spacing>maxSpace) continue;
        const group = collectStaff(nearby,first,last,count,spacing,Math.min(spacing*.30,tolerance));
        if (!group || count===6&&group.drift>.32) continue;
        const {chosen,drift} = group;
        const x = Math.max(...chosen.map(band=>band.left));
        const width = Math.min(...chosen.map(band=>band.right))-x;
        if (width<minSpace*8) continue;
        const strength = chosen.reduce((sum,band)=>sum+(band.support??1),0)/count;
        const quality = strength*2-drift+width/(first.right-first.left)+(count===6?.18:0);
        results.push({staff:{x,y:first.y,width,height,spacing,lines:count},quality,chosen});
      }
    }
  }
  return results;
}

function detectStaves(bands,minSpace,maxSpace,tolerance) {
  const used = new Set(), found = [];
  for (const {staff,chosen} of candidates(bands,minSpace,maxSpace,tolerance).sort((a,b)=>b.quality-a.quality)) {
    if (chosen.some(band=>used.has(band) ||
      found.some(prior=>band.y>=prior.y&&band.y<=prior.y+prior.height))) continue;
    if (found.some(prior=>prior.y>=staff.y&&prior.y<=staff.y+staff.height)) continue;
    found.push(staff);
    chosen.forEach(band=>used.add(band));
  }
  return found.sort((a,b)=>a.y-b.y);
}

function scanColumns(data,width,height,maxInk) {
  const columns = [];
  const margin = Math.ceil(width*.05);
  let ink = 0;
  for (let x=margin; x<width-margin;x+=2) {
    const rows = [];
    for (let y=0;y<height;y++) {
      const i = 4*(y*width+x);
      if (data[i+3]>=150 && data[i]*.2126+data[i+1]*.7152+data[i+2]*.0722<=maxInk) rows.push(y);
    }
    ink += rows.length;
    columns.push({x,rows});
  }
  return {columns,inkFraction:ink/(height*columns.length)};
}

function rasterBands(columns, width, height, slope, profile) {
  const hit = new Uint16Array(height), left = new Int32Array(height).fill(width), right = new Int32Array(height);
  for (const {x,rows} of columns) {
    const shift = Math.round(slope*(x-width/2));
    for (const y of rows) {
      const at = y-shift;
      if (at<0||at>=height) continue;
      hit[at]++;
      left[at]=Math.min(left[at],x);
      right[at]=Math.max(right[at],x);
    }
  }
  const bands = [];
  const cutoff = Math.ceil(columns.length*profile.lineInk);
  for (let y=0;y<height;) {
    if (hit[y]<cutoff) {y++;continue;}
    let best = y, end = y;
    while (end<height && hit[end]>=cutoff) {
      if (hit[end]>hit[best]) best=end;
      end++;
    }
    if (end-y<=Math.max(4,height*.005) && right[best]-left[best]>=width*.28) {
      bands.push({left:left[best],right:right[best],y:best,support:hit[best]/columns.length});
    }
    y = end;
  }
  return bands;
}

function rasterGeometry({data,width,height},profile,maxInk) {
  const {columns,inkFraction} = scanColumns(data,width,height,maxInk);
  let best = {bands:[],staves:[],slope:0,inkFraction,quality:0};
  const maximumSpacing = Math.min(42,height*.025);
  for (const slope of [0,-.004,.004,-.008,.008,-.012,.012,-.018,.018,-.024,.024,-.032,.032]) {
    const bands = rasterBands(columns,width,height,slope,profile);
    const staves = detectStaves(bands,3.8,maximumSpacing,2.1);
    const quality = staves.length*20+staves.reduce((score,staff)=>score+staff.width/width,0);
    if (quality>best.quality || slope===0) best = {bands,staves,slope,inkFraction,quality};
  }
  return best;
}

function normalizedStaff(staff,width,height) {
  const fraction = (value,basis) => Math.round(value/basis*10000)/10000;
  return {x:fraction(staff.x,width),y:fraction(staff.y,height),width:fraction(staff.width,width),
    height:fraction(staff.height,height),spacing:fraction(staff.spacing,height),lines:staff.lines};
}

function precedingStaff(staff,prev) {
  return !!prev && prev.lines===5 && staff.y>=prev.y+prev.height &&
    staff.y-prev.y-prev.height<13*prev.spacing &&
    sharedWidth({left:staff.x,right:staff.x+staff.width},{left:prev.x,right:prev.x+prev.width})>.75;
}

function textFeatures(text,viewport,staves) {
  let musicGlyphs = 0, chordSymbols = 0;
  for (const item of text.items) {
    if (!item.str) continue;
    musicGlyphs += [...item.str.matchAll(MUSIC_GLYPH)].length;
    const symbol = item.str.trim();
    if (!CHORD_NAME.test(symbol)||symbol.length<2) continue;
    const [x,y] = transformed(viewport.transform,item.transform[4],item.transform[5]);
    if (staves.some(staff=>x>=staff.x&&x<=staff.x+staff.width&&y>=staff.y-7*staff.spacing&&
      y<=staff.y+staff.height+7*staff.spacing)) chordSymbols++;
  }
  return {musicGlyphs,chordSymbols};
}

function pageKind(vector,musicGlyphs,vectorStaves,hasText) {
  const vectorNotation = vectorStaves.length>0 || musicGlyphs>=4;
  if (vector.imageCoverage>=.12) return vectorNotation?'mixed':'raster';
  if (vector.images && (vectorNotation || hasText || vector.vectorPaths>4)) return 'mixed';
  if (vector.images) return 'raster';
  return hasText||vector.vectorPaths?'vector':'unknown';
}

function scoreNotation(staves,raster,bands,ambiguous) {
  if (staves.length) return 'likely';
  const rasterLines = raster?.bands.length ?? 0;
  // Dense horizontal marks can survive even when no regularly spaced staff does.
  if (ambiguous || bands.length>=3 || rasterLines>=9 || raster?.inkFraction>.35) return 'unknown';
  return raster || bands.length<2 ? 'none' : 'unknown';
}

function tabTextAtStaff(text,viewport,staff) {
  const {width,height,transform} = viewport;
  return text.items.some(item=>{
    if (!/^\s*T\s*A\s*B\s*$/i.test(item.str??'')) return false;
    const [x,y] = transformed(transform,item.transform[4],item.transform[5]);
    return Math.abs(x/width-staff.x)<.06 && y/height>=staff.y-.015 && y/height<=staff.y+staff.height+.015;
  });
}

function scoreProfile(profile) {
  const lineInk = profile?.lineInk;
  return Number.isFinite(lineInk)&&lineInk>0&&lineInk<=1 ? {lineInk} : PROFILE;
}

function pairedTabCount({data,width,height}) {
  const gray=new Uint8Array(width*height);
  for(let pixel=0,index=0;pixel<gray.length;pixel++,index+=4){
    gray[pixel]=data[index+3]>=150?Math.round(data[index]*.2126+data[index+1]*.7152+data[index+2]*.0722):255;
  }
  return pairedTabRegions({width,height,gray}).length;
}

async function pixelLayout(page,signal,rasterize,vectorStaves,profile) {
  const vectorPairs=vectorStaves.some((staff,index)=>staff.lines===6&&precedingStaff(staff,vectorStaves[index-1]));
  if (!rasterize || vectorStaves.length&&!vectorPairs) return {raster:null,staves:[]};
  const pixels = await rasterize(page,signal);
  signal?.throwIfAborted();
  if (!pixels) return {raster:null,staves:[]};
  const confirmedTab=pairedTabCount(pixels);
  if(vectorStaves.length)return {raster:null,staves:[],confirmedTab};
  const detectionProfile = scoreProfile(profile);
  const raster = rasterGeometry(pixels,detectionProfile,DARK_LINE_INK);
  const staves = raster.staves.map(staff=>normalizedStaff(staff,pixels.width,pixels.height));
  // Pale geometry can establish likely music, but can include partially visible
  // TAB. Keep staff counts and positions based on the stronger dark geometry.
  const faintStaves = !staves.length && rasterGeometry(pixels,detectionProfile,FAINT_LINE_INK).staves.length;
  return {raster,staves,faintStaves,confirmedTab};
}

function layoutGeometry(normalized,viewport,vector,text) {
  const tabCandidates = normalized.filter((staff,index)=>staff.lines===6&&precedingStaff(staff,normalized[index-1]));
  const tablatureCount = vector?tabCandidates.length:
    tabCandidates.filter(staff=>tabTextAtStaff(text,viewport,staff)).length;
  const staffCount = normalized.filter(staff=>staff.lines===5).length;
  const otherStaves = normalized.length-staffCount-tablatureCount;
  const space = normalized.filter(staff=>staff.lines===5).map(staff=>staff.spacing*viewport.height).sort((a,b)=>a-b);
  const staffSpace = space.length?Math.round(space[Math.floor(space.length/2)]*10)/10:null;
  return {staffCount,tablatureCount,staffSpace,tabCandidates:tabCandidates.length,...(otherStaves?{otherStaves}:{})};
}

async function inspectScorePage(page, ops, {signal,rasterize,profile} = {}) {
  const viewport = page.getViewport({scale:1});
  const {width,height} = viewport;
  const [operations,text] = await Promise.all([page.getOperatorList(),page.getTextContent({disableNormalization:true})]);
  signal?.throwIfAborted();
  const bounded = operations.fnArray.length<=MAX_OPERATORS;
  const vector = bounded?vectorGeometry(operations,ops,viewport):{images:0,vectorPaths:0,imageCoverage:0,lines:[]};
  const bands = vectorBands(vector.lines,width,height);
  const vectorStaves = detectStaves(bands,1.1,14,.62);
  const preliminaryText = textFeatures(text,viewport,vectorStaves);
  const kind = bounded?pageKind(vector,preliminaryText.musicGlyphs,vectorStaves,text.items.some(item=>item.str?.trim())):'unknown';
  const {raster,staves,faintStaves,confirmedTab=0} = await pixelLayout(page,signal,rasterize,vectorStaves,profile);
  const normalized = vectorStaves.length ? vectorStaves.map(staff=>normalizedStaff(staff,width,height)) : staves;
  const notation = faintStaves||confirmedTab ? 'likely' : scoreNotation(normalized,raster,bands,!bounded||!raster&&kind!=='vector'||preliminaryText.musicGlyphs>=4);
  const features = {vectorStaves:vectorStaves.length,pixelStaves:raster?.staves.length??0,vectorBands:bands.length,
    pixelBands:raster?.bands.length??0,imageCoverage:vector.imageCoverage,vectorPaths:vector.vectorPaths,
    musicGlyphs:preliminaryText.musicGlyphs,skew:raster?.slope??null,inkFraction:raster?.inkFraction??null};
  return {page:page.pageNumber,kind,notation,...layoutGeometry(normalized,viewport,vectorStaves.length>0,text),staves:normalized,
    musicFont:preliminaryText.musicGlyphs>=4,chordSymbols:preliminaryText.chordSymbols,confirmedTab,features};
}

function createScoreRasterizer(createCanvas) {
  return async (page,signal) => {
    const pageSize = page.getViewport({scale:1});
    const viewport = page.getViewport({scale:RASTER_SIDE/Math.max(pageSize.width,pageSize.height)});
    const width = Math.ceil(viewport.width), height = Math.ceil(viewport.height);
    if (!Number.isInteger(width)||!Number.isInteger(height)||width<12||height<12||width*height>RASTER_SIDE**2) return null;
    const canvas = createCanvas(width,height), context = canvas.getContext('2d');
    const task = page.render({canvasContext:context,viewport,background:'white'});
    const cancel = () => task.cancel();
    signal?.addEventListener('abort',cancel,{once:true});
    try {
      signal?.throwIfAborted();
      await task.promise;
      return {data:context.getImageData(0,0,width,height).data,width,height};
    } finally {
      signal?.removeEventListener('abort',cancel);
    }
  };
}

module.exports = {inspectScorePage,createScoreRasterizer};
