'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const { readOpeningPdfHeader } = require('./pdf-header.cjs');
const { createScanHeaderReader } = require('./pdf-header-raster.cjs');

const MAX_BYTES = 32 * 1024 * 1024;
const identity = [1,0,0,1,0,0];
const select = (rows,key) => rows?.find(row => Object.hasOwn(row,key));
const children = (rows,key) => select(rows,key)?.[key];
const attr = (row,key) => row?.[':@']?.[`@_${key}`];
const value = (rows,key) => children(rows,key)?.find(row => Object.hasOwn(row,'#text'))?.['#text'];
const EPS = 1e-7;

function simpleFragment(music) {
  const voices = new Set();
  for (const event of music) {
    if (event.note && !select(event.note,'grace') && !select(event.note,'chord')) voices.add(value(event.note,'voice') || '1');
    else if (event.direction && event.direction.every(row => row['direction-type']?.every(item => Object.hasOwn(item,'words')))) continue;
    else if (!event.harmony) return false;
  }
  return voices.size === 1;
}

function readMusicGeometry(bytes, load) {
  const { XMLParser } = load('fast-xml-parser');
  const parser = new XMLParser({ preserveOrder:true,ignoreAttributes:false,parseTagValue:false,processEntities:false });
  let xml;
  if (bytes[0] === 80 && bytes[1] === 75) {
    const { unzipSync } = load('fflate');
    const read = (name,limit) => unzipSync(bytes,{ filter:entry => entry.name === name && entry.originalSize <= limit })[name];
    const container = read('META-INF/container.xml',65536);
    if (!container) return null;
    const rootfile = select(children(children(parser.parse(new TextDecoder().decode(container)),'container'),'rootfiles'),'rootfile');
    const filename = attr(rootfile,'full-path');
    if (typeof filename !== 'string' || !/^[^\\]+\.(?:xml|musicxml)$/i.test(filename) || filename.split('/').some(piece => !piece || piece === '..')) return null;
    const contents = read(filename,MAX_BYTES);
    if (!contents) return null;
    xml = new TextDecoder().decode(contents);
  } else xml = new TextDecoder().decode(bytes);
  const root = children(parser.parse(xml),'score-partwise');
  const tracks = root?.filter(row => row.part) || [];
  if (tracks.length !== 1) return null;
  const [track] = tracks;
  const partId = attr(track,'id');
  if (!partId) return null;
  const systems = [];
  let page = 0, divisions = 1, duration = 4;
  for (const [measureIndex, row] of track.part.filter(row => row.measure).entries()) {
    const music = row.measure, width = Number(attr(row,'width'));
    const print = select(music,'print');
    if (!(width > 0) || music.some(event => event.attributes && Number(value(event.attributes,'staves')) > 1)) return null;
    if (measureIndex && attr(print,'new-page') === 'yes') page++;
    if (!systems.length || ['new-page','new-system'].some(name => attr(print,name) === 'yes')) systems.push({ page,measures:[],width:0 });
    const system = systems.at(-1), start = system.width, points = [];
    let beat = 0, previous = 0, end = 0;
    for (const event of music) {
      if (event.attributes) {
        const nextDivisions = Number(value(event.attributes,'divisions'));
        if (nextDivisions > 0) divisions = nextDivisions;
        const meter = children(event.attributes,'time');
        const nextDuration = 4 * Number(value(meter,'beats')) / Number(value(meter,'beat-type'));
        if (nextDuration > 0) duration = nextDuration;
      } else if (event.backup) beat -= (Number(value(event.backup,'duration')) || 0) / divisions;
      else if (event.forward) beat += (Number(value(event.forward,'duration')) || 0) / divisions;
      else if (event.note && !select(event.note,'grace')) {
        if (Number(value(event.note,'staff')) > 1) return null;
        const x = Number(attr(event,'default-x'));
        const chord = Boolean(select(event.note,'chord'));
        const offset = chord ? previous : beat;
        if (Number.isFinite(x) && offset >= 0) points.push({ x:start+x, offset, measureIndex });
        if (!chord) {
          previous = beat;
          beat += (Number(value(event.note,'duration')) || 0) / divisions;
        }
      }
      end = Math.max(end,beat);
    }
    const implicit = attr(row,'implicit') === 'yes';
    system.measures.push({ measureIndex,start,width,points,duration:implicit && end > 0 ? end : duration,used:end,simple:!implicit && simpleFragment(music) });
    system.width += width;
  }
  return systems.length ? { partId,systems } : null;
}

function multiply([a,b,c,d,e,f],[g,h,i,j,k,l]) {
  return [a*g+c*h,b*g+d*h,a*i+c*j,b*i+d*j,a*k+c*l+e,b*k+d*l+f];
}

function straightLines(operators, ops, top) {
  let matrix = identity;
  const stack = [], lines = [];
  const point = (x,y) => [matrix[0]*x+matrix[2]*y+matrix[4],top-(matrix[1]*x+matrix[3]*y+matrix[5])];
  for (const [index,op] of operators.fnArray.entries()) {
    const args = operators.argsArray[index];
    if (op === ops.save) stack.push(matrix);
    else if (op === ops.restore) matrix = stack.pop() || identity;
    else if (op === ops.transform || op === ops.paintFormXObjectBegin && args?.[0]) {
      if (op === ops.paintFormXObjectBegin) stack.push(matrix);
      matrix = multiply(matrix,op === ops.transform ? args : args[0]);
    } else if (op === ops.paintFormXObjectBegin) stack.push(matrix);
    else if (op === ops.paintFormXObjectEnd) matrix = stack.pop() || identity;
    else if (op === ops.constructPath && (args[0] === ops.stroke || args[0] === ops.closeStroke)) {
      for (const sequence of args[1] || []) {
        if (!sequence) continue;
        let previous, begin;
        for (let i = 0; i < sequence.length;) {
          const command = sequence[i++];
          if (command === 0) previous = begin = point(sequence[i++],sequence[i++]);
          else if (command === 1) {
            const next = point(sequence[i++],sequence[i++]);
            if (previous) lines.push([...previous,...next]);
            previous = next;
          } else if (command === 2) { i += 4; previous = point(sequence[i++],sequence[i++]); }
          else if (command === 3) { i += 2; previous = point(sequence[i++],sequence[i++]); }
          else if (command === 4) previous = begin;
          else break;
        }
      }
    }
  }
  return lines;
}

function staffSystems(lines) {
  const horizontal = lines.filter(([x,y,x2,y2]) => Math.abs(y-y2)<.15 && Math.abs(x-x2)>100)
    .map(([x,y,x2]) => ({ left:Math.min(x,x2),right:Math.max(x,x2),y })).sort((a,b) => a.y-b.y);
  const staves = [];
  for (let i = 0; i <= horizontal.length - 5; i++) {
    const five = horizontal.slice(i,i+5), first = five[0], spacing = (five[4].y-first.y)/4;
    if (spacing < 2 || spacing > 13 || five.some((line,k) => Math.abs(line.y-first.y-k*spacing)>.17*spacing ||
      Math.abs(line.left-first.left)>1 || Math.abs(line.right-first.right)>1)) continue;
    staves.push({ left:first.left,right:first.right,top:first.y,spacing });
    i += 4;
  }
  return staves;
}

function systemScale(stave,system) {
  const scale = (stave.right-stave.left)/system.width;
  return Number.isFinite(scale) && Math.abs(scale*10/stave.spacing-1) <= .07 ? scale : null;
}

function staffBarlines(stave, lines) {
  const bottom = stave.top + 4*stave.spacing, tolerance = stave.spacing*.25;
  return lines.filter(([x,y,x2,y2]) => Math.abs(x-x2) < .2 && Math.abs(Math.min(y,y2)-stave.top) < tolerance &&
    Math.abs(Math.max(y,y2)-bottom) < tolerance).map(([x]) => x);
}

function measurePositions(stave, system, lines, [x0,y0,x1,y1], page) {
  const scale = systemScale(stave,system);
  if (!scale) return [];
  const tolerance=stave.spacing*.45, width=x1-x0, height=y1-y0;
  const barlines=staffBarlines(stave,lines);
  const expected=system.measures.map(row => stave.left+row.start*scale).concat(stave.right);
  const edges=expected.map(x => barlines.filter(edge => Math.abs(x-edge)<=tolerance).sort((a,b) => Math.abs(a-x)-Math.abs(b-x))[0]);
  // The left edge can be the start of the actual staff. Every other edge must
  // match a drawn barline and there must be no unexplained internal barline.
  edges[0]??=stave.left;
  if(edges.some((edge,index)=>edge===undefined||index>0&&edge<=edges[index-1])||
    barlines.some(edge=>edge>stave.left+tolerance&&edge<stave.right-tolerance&&!expected.some(x=>Math.abs(x-edge)<=tolerance)))return [];
  return system.measures.map(({measureIndex}, index) => ({
    measureIndex,page,left:(edges[index]-x0)/width,right:(edges[index+1]-x0)/width,
    top:Math.max(0,stave.top-stave.spacing*3)/height,bottom:Math.min(height,stave.top+stave.spacing*5)/height,
  }));
}

function findVectorJoins(stave,system,lines) {
  const scale = systemScale(stave,system);
  if (!scale) return [];
  const tolerance = stave.spacing*.5;
  const barlines = staffBarlines(stave,lines);
  const isPrintedEdge = x => [stave.left,...barlines,stave.right].some(edge => Math.abs(edge-x) <= tolerance);
  const joins = [];
  for (let index=0; index<system.measures.length-1; index++) {
    const first = system.measures[index], next = system.measures[index+1], length = first.duration;
    if (!first.simple || !next.simple || first.duration !== next.duration || first.used <= 0 || next.used <= 0 || first.used >= length ||
      next.used >= length || Math.abs(first.used+next.used-length)>EPS) continue;
    const left = stave.left + first.start*scale;
    const middle = stave.left + next.start*scale;
    const right = stave.left + (next.start+next.width)*scale;
    if (!isPrintedEdge(left) || !isPrintedEdge(right) || isPrintedEdge(middle) ||
      barlines.some(edge => edge > left+tolerance && edge < right-tolerance)) continue;
    joins.push({ firstIndex:first.measureIndex,splitBeat:first.used,length });
    index++;
  }
  return joins;
}

function printedSystemNumber(text,stave,top) {
  const candidates = text.filter(entry => /^\d{1,4}$/.test(entry.str.trim()) && entry.height <= stave.spacing*2.2 &&
    Math.abs(entry.transform[1]) < .05 && Math.abs(entry.transform[2]) < .05 &&
    Math.abs(entry.transform[4]-stave.left) < stave.spacing*1.2 &&
    top-entry.transform[5] <= stave.top-stave.spacing*.6 && top-entry.transform[5] >= stave.top-stave.spacing*3.2);
  return candidates.length === 1 ? Number(candidates[0].str.trim()) : null;
}

const inlineAccidental = { '\uf062':'b','\uf023':'#','♭':'b','♯':'#' };
const quality = /^(?=.{1,28}$)(?:(?:maj|min|dim|aug|sus|add|omit|no|[mM+ø°△−Δ-]|[0-9#b()[\],])+|6\/9|\/[A-G][#b]{0,2})$/u;
const fullSymbol = /^([A-G])([#b]{0,2})([a-zA-Z0-9+ø°△−Δ#b()[\],/-]{0,36})$/u;
function normalized(text) {
  return text.trim().replaceAll('♭','b').replaceAll('♯','#').replace(/[\u2070\u00b9\u00b2\u00b3\u2074-\u2079]/g, character =>
    String('⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(character)));
}

function parsedSymbol(text) {
  const match = fullSymbol.exec(normalized(text));
  if (!match) return null;
  const suffix = match[3].replace(/\/[A-G][#b]{0,2}$/,'');
  return !suffix || quality.test(suffix) ? match[0] : null;
}

function pdfChordMarks(text, stave, top) {
  const lane = text.map((entry,index) => ({ ...entry,index,x:entry.transform[4],y:top-entry.transform[5],text:entry.str.trim() })).filter(entry => entry.text &&
    entry.x >= stave.left - 2 && entry.x < stave.right && entry.y <= stave.top - stave.spacing*.38 && entry.y >= stave.top - stave.spacing*9 &&
    Math.abs(entry.transform[1]) < .05 && Math.abs(entry.transform[2]) < .05 && entry.height > 7);
  const used = new Set(), qualityFonts = new Set(), marks = [];
  for (const [index,base] of lane.entries()) {
    if (used.has(index)) continue;
    let symbol = parsedSymbol(base.text);
    if (!symbol) continue;
    const rootLength = symbol.match(/^[A-G][#b]{0,2}/)[0].length;
    const rootWidth = Math.min(base.width,base.height*(.8+.33*(rootLength-1)));
    let right = base.x + base.width, accidentalWidth = 0;
    for (let i = index+1; i < lane.length && i <= index+4; i++) {
      const next = lane[i], accidental = inlineAccidental[next.text], part = normalized(next.text);
      const delta = next.x - right, height = base.height;
      if (next.index-base.index>8 || delta < -.4*height || delta > .4*height || used.has(i)) break;
      if (accidental && symbol.length===1 && Math.abs(next.y-base.y)<height*1.15) {
        symbol += accidental;
        accidentalWidth = next.width;
      } else if (quality.test(part) && Math.abs(next.y-base.y)<height*.60 && parsedSymbol(symbol+part)) {
        symbol += part;
        qualityFonts.add(next.fontName);
      } else break;
      used.add(i);
      right = next.x+next.width;
    }
    marks.push({ symbol,startX:base.x,x:base.x+(rootWidth+accidentalWidth)/2 });
  }
  return { marks,lane,used,qualityFonts };
}

function placeMark(mark, stave, system) {
  const scale = systemScale(stave,system);
  if (!scale) return null;
  const toPdf = x => stave.left+x*scale;
  const measures = system.measures;
  const nearest = measures.flatMap(measure => measure.points.map(point => ({ ...point,distance:Math.abs(toPdf(point.x)-mark.x) }))).sort((a,b)=>a.distance-b.distance)[0];
  const selected = measures.findLast(measure => toPdf(measure.start) <= mark.x+stave.spacing*1.25) || measures[0];
  const edge = toPdf(selected.start), width = selected.width*scale;
  const properties = { symbol:mark.symbol,...(mark.shorthand ? { shorthand:true } : {}) };
  if (Math.abs(mark.x-edge)<stave.spacing*1.5 && selected.start>0) return { measureIndex:selected.measureIndex,offset:0,...properties };
  if (nearest?.distance <= stave.spacing*2.35) return { measureIndex:nearest.measureIndex,offset:nearest.offset,...properties };
  if (mark.x < edge || mark.x > edge+width) return null;
  const estimate = (mark.startX-edge)/width*selected.duration;
  const offset = Math.min(Math.max(0,selected.duration-.25),Math.max(0,Math.round(estimate*2)/2));
  return { measureIndex:selected.measureIndex,offset,...properties,estimated:true };
}

async function recoverPdfChords({ inputPath, resultPath, selectedPages = [], signal, runtimeHome, audiverisHome } = {}) {
  if (path.extname(inputPath).toLowerCase() !== '.pdf') return { parts:[],warnings:[] };
  const load = runtimeHome ? createRequire(path.join(runtimeHome,'package.json')) : require;
  const read = async file => {
    if ((await fs.stat(file)).size > MAX_BYTES) throw new Error('Het bestand is te groot voor akkoordherkenning.');
    return new Uint8Array(await fs.readFile(file,{ signal }));
  };
  signal?.throwIfAborted();
  const geometry = readMusicGeometry(await read(resultPath),load);
  const modulePath = load.resolve('pdfjs-dist/legacy/build/pdf.mjs');
  const resource = path.resolve(path.dirname(modulePath),'../..');
  const factoryDir = name => path.join(resource,name).replaceAll('\\','/')+'/';
  const { getDocument,OPS } = await import(pathToFileURL(modulePath).href);
  const task = getDocument({ data:await read(inputPath),isEvalSupported:false,stopAtErrors:true,disableFontFace:true,useSystemFonts:false,useWorkerFetch:false,
    cMapUrl:factoryDir('cmaps'),cMapPacked:true,standardFontDataUrl:factoryDir('standard_fonts'),wasmUrl:factoryDir('wasm'),verbosity:0 });
  const abort = () => { void task.destroy().catch(()=>{}); };
  signal?.addEventListener('abort',abort,{ once:true });
  try {
    const document = await task.promise;
    const pages = selectedPages.length ? [...new Set(selectedPages)].sort((a,b)=>a-b) : Array.from({ length:document.numPages },(_,index)=>index+1);
    const header = await readOpeningPdfHeader(document,pages[0],{signal,ops:OPS,readScanHeader:createScanHeaderReader(audiverisHome,load)});
    if (!geometry || pages.length > 32 || geometry.systems.at(-1).page >= pages.length) return { parts:[],warnings:[],header };
    const recovered = [], warnings = [], joins = [], systemNumbers = [], positions = [];
    let matches = 0, partial = false;
    for (const [index,pageNumber] of pages.entries()) {
      signal?.throwIfAborted();
      const page = await document.getPage(pageNumber);
      if (page.rotate) { partial = true; continue; }
      const text = (await page.getTextContent({ disableNormalization:true })).items.filter(entry => typeof entry.str === 'string');
      if (text.length > 40000) { partial = true; continue; }
      const ops = await page.getOperatorList();
      if (ops.fnArray.length > 150000) { partial = true; continue; }
      const lines = straightLines(ops,OPS,page.view[3]);
      const staves = staffSystems(lines);
      const systems = geometry.systems.filter(system => system.page===index);
      if (!staves.length || systems.length!==staves.length) { partial = true; continue; }
      const evidence = staves.map(stave => pdfChordMarks(text,stave,page.view[3]));
      const fonts = new Set(evidence.flatMap(system=>[...system.qualityFonts]));
      for (const [i,entry] of evidence.entries()) {
        joins.push(...findVectorJoins(staves[i],systems[i],lines));
        positions.push(...measurePositions(staves[i],systems[i],lines,page.view,pageNumber));
        const number = printedSystemNumber(text,staves[i],page.view[3]);
        const first = systems[i].measures[0].measureIndex;
        if (first > 0 && number !== null) systemNumbers.push({ number,first });
        for (const [j,item] of entry.lane.entries()) {
          if (item.text === '7' && !entry.used.has(j) && fonts.has(item.fontName)) entry.marks.push({ symbol:'7',shorthand:true,startX:item.x,x:item.x+item.width/2 });
        }
        for (const mark of entry.marks.sort((a,b)=>a.x-b.x)) {
          const placed = placeMark(mark,staves[i],systems[i]);
          if (placed) { recovered.push(placed); matches++; }
          else partial = true;
        }
      }
    }
    if (matches && partial) warnings.push('Een gedeelte van de akkoordtekens uit de PDF-tekstlaag kon aan een maat worden gekoppeld.');
    if (recovered.some(chord => chord.estimated)) warnings.push('Bij enkele akkoordtekens is de tel uit de gedrukte positie geschat. Controleer de plaatsing in de originele PDF.');
    const starts = systemNumbers.map(({number,first}) => number-first+joins.filter(join=>join.firstIndex<first).length);
    const firstMeasureLabel = !partial && starts.length >= 2 && starts[0] >= 0 && starts.every(number=>number===starts[0]) ? starts[0] : undefined;
    return { parts:matches ? [{ partId:geometry.partId,chords:recovered,complete:false }] : [],warnings,header,...(joins.length ? { joins } : {}),
      ...(positions.length ? { positions: { partId:geometry.partId,measures:positions } } : {}),
      ...(firstMeasureLabel !== undefined ? { firstMeasureLabel } : {}) };
  } finally {
    signal?.removeEventListener('abort',abort);
    await task.destroy();
    signal?.throwIfAborted();
  }
}

module.exports = { recoverPdfChords };
