'use strict';

const STAFF_INK = 210;
const LABEL_INK = 145;

function horizontalBands({width,height,gray}) {
  const bands = [];
  for (let y=0;y<height;y++) {
    let left=width, right=0, count=0;
    const start=y*width;
    for (let x=0;x<width;x++) {
      if (gray[start+x]>=STAFF_INK) continue;
      left=Math.min(left,x);
      right=x;
      count++;
    }
    if (count < width*.42 || count < (right-left+1)*.86) continue;
    const previous=bands.at(-1);
    if (previous?.bottom===y-1 && Math.abs(left-previous.left)<=3 && Math.abs(right-previous.right)<=3) {
      previous.bottom=y;
    } else bands.push({top:y,bottom:y,left,right});
  }
  return bands;
}

function staves(bands, height) {
  const result=[];
  for (let index=0;index<=bands.length-5;index++) {
    const start=bands[index];
    const spacing=(bands[index+4].top-start.top)/4;
    if (spacing<height*.002 || spacing>height*.025) continue;
    const coherent=(band,step) => band && Math.abs(band.top-start.top-spacing*step)<spacing*.13 &&
      Math.abs(band.left-start.left)<spacing*.26 && Math.abs(band.right-start.right)<spacing*.26;
    const firstFive=bands.slice(index,index+5);
    if (!firstFive.every(coherent)) continue;
    const rows=coherent(bands[index+5],5)?bands.slice(index,index+6):firstFive;
    result.push({top:start.top,bottom:rows.at(-1).bottom,left:start.left,right:start.right,spacing,rows});
    index+=rows.length-1;
  }
  return result;
}

function labelRows({width,height,gray}, stave) {
  const {left,top,spacing,rows}=stave;
  const from=Math.round(left+spacing*.27), to=Math.min(width,Math.round(left+spacing*2.4));
  const result=[];
  for (let y=top;y<Math.min(height,top+spacing*4.55);y++) {
    if (rows.some(row=>y>=row.top-1 && y<=row.bottom+1)) continue;
    let first=width,last=0,ink=0;
    for (let x=from;x<to;x++) {
      if (gray[y*width+x]>=LABEL_INK) continue;
      first=Math.min(first,x);
      last=x;
      ink++;
    }
    if (ink) result.push({step:(y-top)/spacing,first,last,width:last-first+1,ink});
  }
  return result;
}

function hasTabLabel(image, staff) {
  const {spacing}=staff;
  const rows=labelRows(image,staff);
  // The wide top of the T must turn into a narrow, centred stem.
  const top=rows.find(row=>row.step<.62 && row.width>spacing*.65 && row.ink>.88*row.width);
  if (!top) return false;
  const center=(top.first+top.last)/2;
  const stem=rows.filter(row=>row.step>.46 && row.step<1.53 && row.width<spacing*.32 &&
    Math.abs((row.first+row.last)/2-center)<spacing*.19);
  if (stem.length<spacing*.62) return false;
  // Open legs of the A, an intervening bar and the stable left side of B.
  const legs=rows.filter(row=>row.step>1.92 && row.step<3.25 && row.width>spacing*.42 && row.ink<row.width*.82);
  const crossbar=rows.some(row=>row.step>2.65 && row.step<3.05 && row.width>spacing*.56 && row.ink>row.width*.89);
  const bCap=rows.find(row=>row.step>3.32 && row.step<3.63 && row.width>spacing*.53 && row.ink>row.width*.9);
  if (legs.length<spacing*.38 || !crossbar || !bCap) return false;
  return rows.filter(row=>row.step>3.55 && row.step<4.4 && Math.abs(row.first-bCap.first)<spacing*.16).length>spacing*.29;
}

function pairedNotation(upper, lower) {
  return upper?.rows.length===5 && Math.abs(upper.left-lower.left)<lower.spacing*.33 && Math.abs(upper.right-lower.right)<lower.spacing*.33 &&
    lower.top-upper.bottom>4*lower.spacing && lower.top-upper.bottom<13*lower.spacing &&
    lower.spacing>=upper.spacing*.9 && lower.spacing<=upper.spacing*1.65;
}

function pairedTabRegions(image) {
  const {width,height,gray}=image;
  const systems=staves(horizontalBands(image),height), suppressed=[];
  for (const [index,system] of systems.entries()) {
    if (!pairedNotation(systems[index-1],system) || !hasTabLabel(image,system)) continue;
    const {spacing}=system;
    const area={left:Math.max(0,Math.floor(system.left-spacing*.34)),right:Math.min(width,Math.ceil(system.right+spacing*.4)),
      top:Math.max(0,Math.floor(system.top-spacing*.45)),bottom:Math.min(height,Math.ceil(system.bottom+spacing*1.1))};
    const next=systems[index+1];
    if (next && area.bottom>=next.top-2.5*next.spacing) continue;
    suppressed.push(area);
  }
  return suppressed;
}

// Only suppress identified TAB under a matching five-line notation staff. The
// original PDF, including all TAB and other page content, remains available.
function notationOnlyImage(image) {
  const {width,gray}=image;
  const suppressed=pairedTabRegions(image);
  if (!suppressed.length) return {gray,suppressed};
  const result=gray.slice();
  for (const {left,right,top,bottom} of suppressed) {
    for (let y=top;y<bottom;y++) result.fill(255,y*width+left,y*width+right);
  }
  return {gray:result,suppressed};
}

module.exports={notationOnlyImage,pairedTabRegions};
