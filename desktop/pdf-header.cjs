'use strict';

const controls = /[\u0000-\u001f\u007f]/g;
const notation = new Map([
  ['𝅝',4],['𝅗𝅥',2],['♩',1],['𝅘𝅥',1],['♪',.5],['𝅘𝅥𝅮',.5],['𝅘𝅥𝅯',.25],
  ['\uECA2',4],['\uECA3',2],['\uECA4',2],['\uECA5',1],['\uECA6',1],['\uECA7',.5],['\uECA8',.5],['\uECA9',.25],['\uECAA',.25],
]);
const tempoNumber = '(\\d{2,3}(?:[.,]\\d{1,2})?)';
const noteTempo = new RegExp(`([${[...notation.keys()].join('')}])\\s*([.·𝅭\\uECB7]?)\\s*=\\s*${tempoNumber}(?![\\d,.]|\\s*[-–—/])`, 'gu');
const wordTempo = new RegExp(`(?:\\b${tempoNumber}\\s*bpm\\b|\\btempo\\s*[:=]\\s*${tempoNumber}(?![\\d,.]|\\s*[-–—/]))`, 'giu');

function normalizedTitle(value) {
  if (typeof value !== 'string') return '';
  const title = value.normalize('NFC').replace(controls,' ').replace(/\s+/gu,' ').trim();
  return title.length >= 3 && title.length <= 160 && /\p{L}{2}/u.test(title) &&
    !/\b(?:bpm|copyright|all rights reserved)\b|(?:^|\s)[a-z]+:\/\/|[\\/]|\.(?:pdf|docx?)$/iu.test(title) &&
    !/^(?:untitled|ongetiteld|unknown|partituur|sheet music|scan|document|pdf)$/iu.test(title) ? title : '';
}

function headerLines(page, items) {
  const viewport = page.getViewport({scale:1});
  const boxes = items.flatMap(item=>{
    if (!Array.isArray(item.transform) || item.transform.length !== 6 || typeof item.str !== 'string' || !item.str.trim()) return [];
    const [x,y] = viewport.convertToViewportPoint(item.transform[4],item.transform[5]);
    const size = Math.hypot(item.transform[2],item.transform[3]);
    if (!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(size)||y<0||y>viewport.height*.28||size<=0) return [];
    return [{text:item.str.trim(),x,y,size}];
  }).sort((a,b)=>a.y-b.y);
  const lines=[];
  for (const box of boxes) {
    if (lines.at(-1)?.[0].y+4>=box.y) lines.at(-1).push(box);
    else lines.push([box]);
  }
  return lines.map(boxes=>({
    text:boxes.sort((a,b)=>a.x-b.x).map(box=>box.text).join(' '),
    size:Math.max(...boxes.map(box=>box.size)),
  }));
}

function openingTempo(lines) {
  const tempos = new Set();
  for (const {text} of lines) {
    if (/\d\s*[-–—/]\s*\d+(?:[.,]\d+)?\s*bpm\b/iu.test(text)) continue;
    const value = input => Number(input.replace(',','.'));
    for (const match of text.matchAll(noteTempo)) tempos.add(value(match[3])*notation.get(match[1])*(match[2]?1.5:1));
    for (const match of text.matchAll(wordTempo)) tempos.add(value(match[1]??match[2]));
  }
  const [bpm] = tempos;
  return tempos.size === 1 && bpm >= 15 && bpm <= 1000 ? bpm : undefined;
}

function titleEvidence(lines, number, pdfTitle) {
  if(number===1){
    const candidates=lines.flatMap(({text,size})=>{
      const title=normalizedTitle(text);
      return title&&size>=12?[{title,size}]:[];
    }).sort((a,b)=>b.size-a.size);
    const [first,second]=candidates;
    if(first&&(!second||first.size>=second.size*1.25))return {value:first.title,page:number,method:'page-text'};
  }
  const title=normalizedTitle(pdfTitle);
  return title?{value:title,method:'pdf-title'}:undefined;
}

function guitarLabelEvidence(lines, page) {
  const found=lines.some(({text})=>/^(?:Gitaar|Guitar|Guitare)\s*[·•]\s*[^·•]*[·•]\s*\d+(?:[.,]\d+)?\s*BPM\s*[·•]\s*\d+\/\d+(?:\s*[·•]|$)/iu.test(text));
  return found?{value:'Gitaar',page,method:'page-text'}:undefined;
}

async function scanEvidence(readScanHeader,options,number) {
  try{
    const scanned=await readScanHeader(options);
    return {
      ...(scanned.title?{title:{value:scanned.title,page:number,method:'scan-header'}}:{}),
      ...(scanned.tempo?{tempo:{value:scanned.tempo,page:number,method:'scan-header'}}:{}),
    };
  }catch{options.signal?.throwIfAborted();return {};}
}

async function readOpeningPdfHeader(document, number, {signal,readScanHeader,ops} = {}) {
  if (!Number.isInteger(number) || number<1 || number>document.numPages) return {};
  const page = await document.getPage(number);
  if (page.rotate) return {};
  const [content,metadata]=await Promise.all([
    page.getTextContent({disableNormalization:true}),
    Promise.resolve(document.getMetadata()).catch(()=>null),
  ]);
  signal?.throwIfAborted();
  if (content.items.length>40_000) return {};
  const lines=headerLines(page,content.items);
  const title=titleEvidence(lines,number,metadata?.info?.Title);
  if(readScanHeader&&number===1&&!content.items.some(item=>item.str?.trim())){
    return {...(title?{title}:{}),...await scanEvidence(readScanHeader,{page,ops,signal},number)};
  }
  const bpm=openingTempo(lines);
  const partName=guitarLabelEvidence(lines,number);
  return {
    ...(title?{title}:{}),
    ...(bpm!==undefined?{tempo:{value:bpm,page:number,method:'page-text'}}:{}),
    ...(partName?{partName}:{}),
  };
}

module.exports = {readOpeningPdfHeader,openingTempo,normalizedTitle};
