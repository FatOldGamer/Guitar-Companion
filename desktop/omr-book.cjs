'use strict';
const {createRequire}=require('node:module');
const path=require('node:path');
const {MAX_PDF_BYTES,MAX_PDF_PAGES}=require('../src/pdf-limits.mjs');
function selectedOmrSheets(bytes,{requestedPages=[],runtimeHome}={}){
 if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>MAX_PDF_BYTES)throw Error('Het herkenningsboek is te groot of leeg.');
 const load=runtimeHome?createRequire(path.join(runtimeHome,'package.json')):require;
 const {unzipSync}=load('fflate'),{XMLParser,XMLValidator}=load('fast-xml-parser');
 let entries=0,matches=0;
 const files=unzipSync(bytes,{filter(entry){
  if(++entries>128+16*MAX_PDF_PAGES)throw Error('Het herkenningsboek bevat te veel bestanden.');
  if(entry.name!=='book.xml')return false;
  if(++matches>1||entry.originalSize>1024*1024)throw Error('Het herkenningsboek heeft ongeldige metadata.');
  return true;
 }});
 const data=files['book.xml'];if(!data||data.length>1024*1024)return null;
 const xml=new TextDecoder().decode(data);
 if(/<!DOCTYPE|<!ENTITY/i.test(xml)||XMLValidator.validate(xml)!==true)throw Error('Het herkenningsboek heeft ongeldige XML-metadata.');
 const value=new XMLParser({ignoreAttributes:false,parseTagValue:false,processEntities:false}).parse(xml);
 const list=value.book?.sheet,rows=Array.isArray(list)?list:list?[list]:[];
 if(!rows.length||rows.length>MAX_PDF_PAGES)return null;
 const sheets=new Map();
 for(const row of rows){
  const number=Number(row['@_number']),sourcePage=Number(row.input?.number??number);
  if(!Number.isInteger(number)||number<1||number>MAX_PDF_PAGES||sheets.has(number)||!Number.isInteger(sourcePage)||sourcePage<1||sourcePage>MAX_PDF_PAGES)return null;
  const invalid=row['@_invalid'];
  if(invalid!==undefined&&!['true','false','1','0'].includes(String(invalid)))return null;
  sheets.set(number,{number,sourcePage,invalid:invalid==='true'||invalid==='1',complete:String(row.steps??'').split(/\s+/).includes('PAGE')&&Boolean(row.page)});
 }
 const selected=requestedPages.length?[...new Set(requestedPages)].sort((a,b)=>a-b):[...sheets.keys()].sort((a,b)=>a-b);
 if(selected.some(number=>!Number.isInteger(number)||!sheets.has(number)))return null;
 const result=selected.map(number=>sheets.get(number));
 if(new Set(result.map(row=>row.sourcePage)).size!==selected.length)return null;
 return result;
}
/** Only explicitly invalid sheets may be omitted; every other selected sheet must have reached PAGE. */
function omrRecoveryPlan(bytes,options={}){
 const sheets=selectedOmrSheets(bytes,options);if(!sheets)return null;
 const valid=[],skipped=[];
 for(const sheet of sheets){if(sheet.invalid)skipped.push(sheet);else if(sheet.complete)valid.push(sheet);else return null;}
 if(!valid.length||!skipped.length)return null;
 return {validSheetIds:valid.map(row=>row.number),sourcePages:valid.map(row=>row.sourcePage),skippedPages:skipped.map(row=>row.sourcePage)};
}
function omrIncompletePages(bytes,options={}){
 return selectedOmrSheets(bytes,options)?.filter(sheet=>!sheet.invalid&&!sheet.complete).map(sheet=>sheet.sourcePage)??[];
}
function omrCompletedPages(bytes,options={}){
 const sheets=selectedOmrSheets(bytes,options);
 return sheets?.every(sheet=>!sheet.invalid&&sheet.complete)?sheets.map(sheet=>sheet.sourcePage):undefined;
}
module.exports={omrRecoveryPlan,omrIncompletePages,omrCompletedPages};

