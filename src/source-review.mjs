import babyBrown from './transcriptions/baby-brown.json' with {type:'json'};
import bigButter from './transcriptions/big-butter-and-egg-man.json' with {type:'json'};
import {MAX_EMBEDDED_SOURCE_BYTES,MAX_PDF_BYTES,MAX_PDF_MB,MAX_PDF_PAGES,MAX_SOURCE_REFERENCE_BYTES} from './pdf-limits.mjs';
const reviewedPages=new Map([babyBrown,bigButter].map(edition=>[edition.sha256,new Map(edition.measures.map(bar=>[String(bar.number),bar.page]))]));
const memory=new Map();
const shaPattern=/^[a-f0-9]{64}$/;
export async function sourceDigest(bytes){
  if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>MAX_PDF_BYTES)throw Error(`Kies een bronbestand van maximaal ${MAX_PDF_MB} MB.`);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
}
export function sourceReviewIssues(score,partId){
  const part=score.parts.find(p=>p.id===partId),grid=part?.measures??score.measures;
  if(!part)return [];
  const result=[];
  const at=beat=>{let lo=0,hi=grid.length-1;while(lo<hi){const mid=(lo+hi+1)>>1;if(grid[mid].start<=beat+1e-7)lo=mid;else hi=mid-1;}return lo;};
  for(const chord of part.chords)if(chord.estimated)result.push({measure:at(chord.beat),reason:'De telpositie van dit akkoord is benaderd.',kind:'chord'});
  for(const [index,bar]of grid.entries()){
    if(bar.reviewRequired||bar.rhythmUncertain)result.push({measure:index,reason:typeof bar.reviewReason==='string'?bar.reviewReason.slice(0,1000):'De herkenner vraagt controle van deze maat.',kind:'measure'});
  }
  for(const note of part.notes){const index=at(note.beat),bar=grid[index];if(note.duration>bar.length*2&&!note.tieStart&&!note.tieEnd)result.push({measure:index,reason:'Een nootduur is langer dan twee maten. Controleer de bron.',kind:'note'});}
  return [...new Map(result.map(row=>[`${row.measure}:${row.kind}`,row])).values()];
}
function matchingSourceBar(score,index,partId){
  const grid=score.parts?.find(part=>part.id===partId)?.measures??score.measures;
  const bar=grid[index];
  return bar&&bar.compositionInserted!==true&&bar.sourceMeasureIndex!==null?bar:null;
}
export function sourcePageForMeasure(score,index,pageCount=1,partId){
  const bar=matchingSourceBar(score,index,partId);
  if(!bar)return null;
  const page=bar.sourcePage??measureSourcePosition(score,index,pageCount,partId)?.page??reviewedPages.get(score.origin?.sourceSha256??score.recognition?.sourceSha256)?.get(String(bar.label));
  // Unknown page coordinates are never invented from the layout of the result.
  return Number.isInteger(page)&&page>=1&&page<=pageCount?page:null;
}
export function validSourceRectangle(rect,pageCount=MAX_PDF_PAGES){
  if(!rect||typeof rect!=='object')return false;
  const {page,left,top,right,bottom}=rect;
  return Number.isInteger(page)&&page>=1&&page<=pageCount&&
    [left,top,right,bottom].every(value=>Number.isFinite(value)&&value>=0&&value<=1)&&left<right&&top<bottom;
}
export function measureSourcePosition(score,index,pageCount=1,partId){
  const bar=matchingSourceBar(score,index,partId);
  if(!bar)return null;
  const position=bar.sourceRectangle;
  return validSourceRectangle(position,pageCount)&&(!bar.sourcePage||bar.sourcePage===position.page)?position:null;
}
async function database(){
  if(!globalThis.indexedDB)return null;
  return new Promise((resolve,reject)=>{const request=indexedDB.open('guitarist-source-references',1);request.onupgradeneeded=()=>request.result.createObjectStore('documents',{keyPath:'sha256'});request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
}
function overflowReferences(items){
  let bytes=0;
  return items.filter((row,index)=>{bytes+=row.size;return index>=6||bytes>MAX_SOURCE_REFERENCE_BYTES;});
}
function saveReference(db,row){
  return new Promise((resolve,reject)=>{
    const transaction=db.transaction('documents','readwrite'), store=transaction.objectStore('documents');
    store.put(row);
    const entries=[], request=store.openCursor();
    request.onsuccess=()=>{
      const cursor=request.result;
      if(cursor){
        const {sha256,used,bytes}=cursor.value;
        entries.push({sha256,used,size:bytes?.byteLength??0});
        cursor.continue();
        return;
      }
      for(const old of overflowReferences(entries.sort((a,b)=>b.used-a.used)))store.delete(old.sha256);
    };
    transaction.oncomplete=resolve;
    transaction.onerror=transaction.onabort=()=>reject(transaction.error);
  });
}
export async function rememberSource(document){
  const input=document.bytes instanceof Uint8Array?document.bytes:new Uint8Array(document.bytes);
  if(!input.length||input.length>MAX_PDF_BYTES)throw Error(`Kies een bronbestand van maximaal ${MAX_PDF_MB} MB.`);
  const bytes=input.slice();
  const sha256=await sourceDigest(bytes);
  const row={sha256,name:String(document.name).slice(0,400),bytes,used:Date.now(),size:bytes.length};
  memory.delete(sha256);
  memory.set(sha256,row);
  for(const old of overflowReferences([...memory.values()].reverse()))memory.delete(old.sha256);
  let db;
  try{
    db=await database();
    if(db)await saveReference(db,row);
  }catch{/* The current source remains available even when local cache storage is full. */}
  finally{db?.close();}
  return {...row,bytes:row.bytes.slice()};
}
export function workspaceSource(source){
  if(!source||source.bytes?.byteLength<=MAX_EMBEDDED_SOURCE_BYTES||source.base64!==undefined)return source;
  if(!shaPattern.test(source.sha256??''))throw Error('De inhoud van deze PDF moet eerst worden gecontroleerd.');
  return {name:source.name,sha256:source.sha256,localReference:true};
}
export async function loadSource(sha256){
  if(!shaPattern.test(sha256??''))return null;
  let row=memory.get(sha256);
  if(!row){
    let db;
    try{db=await database();if(!db)return null;row=await new Promise((resolve,reject)=>{const request=db.transaction('documents').objectStore('documents').get(sha256);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
    catch{return null;}finally{db?.close();}
  }
  if(!row||row.sha256!==sha256||typeof row.name!=='string'||row.name.length>400||
    !(row.bytes instanceof Uint8Array||row.bytes instanceof ArrayBuffer))return null;
  if(!row.bytes.byteLength||row.bytes.byteLength>MAX_PDF_BYTES)return null;
  try{
    const bytes=row.bytes instanceof Uint8Array?row.bytes.slice():new Uint8Array(row.bytes.slice(0));
    if(await sourceDigest(bytes)!==sha256)return null;
    return {...row,bytes};
  }catch{return null;}
}
