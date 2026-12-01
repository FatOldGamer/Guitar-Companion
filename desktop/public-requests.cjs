'use strict';
const {randomUUID}=require('node:crypto');
const requestIdPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pneumaPdf='https://ae.vicfirth.com/wp-content/uploads/Danny_Carey-Pneuma_LTM_Music.pdf';
function publicUrl(input,redirect=false){
 const url=new URL(input);
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.hash)throw Error('Deze openbare bron wordt niet ondersteund.');
 const archive=url.hostname==='archive.org'&&/^\/(?:advancedsearch\.php|services\/search\/v1\/scrape|metadata\/[\w.-]+|download\/[\w.-]+\/.+)$/.test(url.pathname);
 const storage=redirect&&/^(?:ia|dn)\d{4,9}\.(?:us|ca|eu)\.archive\.org$/.test(url.hostname)&&/^\/(?:\d+\/)?items\/[\w.-]+\/.+/.test(url.pathname);
 if((!archive&&!storage&&url.href!==pneumaPdf)||/%(?:00|5c)/i.test(url.pathname))throw Error('Deze catalogusroute wordt niet ondersteund.');
 return url;
}
function createPublicRequests({fetcher=(...args)=>fetch(...args),limit=20*1024*1024,maxPending=8,timeoutMs=25000}={}){
 const active=new Map();
 async function request({url:input,type,requestId}={}){
  if(!['json','bytes'].includes(type))throw Error('Kies een toegestaan antwoordtype.');
  if(requestId!==undefined&&(typeof requestId!=='string'||!requestIdPattern.test(requestId)))throw Error('Kies een geldige aanvraagcode.');
  let url=publicUrl(input);
  if(url.href===pneumaPdf&&type!=='bytes')throw Error('Open deze bron als PDF.');
  const id=requestId?.toLowerCase()??randomUUID(),controller=new AbortController();
  if(active.has(id))throw Error('Deze bronaanvraag loopt al.');
  if(active.size>=maxPending)throw Error('Er lopen te veel bronaanvragen. Stop een zoekopdracht en probeer opnieuw.');
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(timeoutMs)]);active.set(id,controller);
  try{
   for(let count=0;count<6;count++){
    signal.throwIfAborted();
    const response=await fetcher(url,{redirect:'manual',signal,headers:{Accept:type==='json'?'application/json':'*/*','User-Agent':'Guitarist-Companion/0.2'}});
    if([301,302,303,307,308].includes(response.status)){
     const location=response.headers.get('location');await response.body?.cancel();
     if(url.href===pneumaPdf)throw Error('De officiële PDF is verplaatst. Controleer de bronwebsite.');
     if(!location)break;
     url=publicUrl(new URL(location,url).href,true);continue;
    }
    if(!response.ok||!response.body){await response.body?.cancel();throw Error('De bron antwoordde met HTTP '+response.status+'.');}
    let size=0;const chunks=[];
    for await(const chunk of response.body){signal.throwIfAborted();size+=chunk.byteLength;if(size>limit)throw Error('De openbare bron is groter dan 20 MB.');chunks.push(chunk);}
    signal.throwIfAborted();
    const bytes=Buffer.concat(chunks);
    return type==='json'?JSON.parse(bytes.toString('utf8')):new Uint8Array(bytes);
   }
   throw Error('De catalogus stuurde te veel doorverwijzingen.');
  }catch(error){
   if(controller.signal.aborted)throw Error('De bronaanvraag is geannuleerd.');
   if(signal.aborted)throw Error('De bronaanvraag duurde te lang. Probeer het opnieuw.');
   throw error;
  }finally{if(active.get(id)===controller)active.delete(id);}
 }
 function cancel(request={}){
  const requestId=request?.requestId;
  if(typeof requestId!=='string'||!requestIdPattern.test(requestId))throw Error('Kies een geldige aanvraagcode.');
  const controller=active.get(requestId.toLowerCase());if(!controller||controller.signal.aborted)return false;
  controller.abort();return true;
 }
 function cancelAll(){for(const controller of active.values())controller.abort();}
 return {request,cancel,cancelAll};
}
function musicSearchUrl({provider,query}={}){
 if(!['songsterr','imslp'].includes(provider)||typeof query!=='string')throw Error('Kies een ondersteunde muziekwebsite en zoekterm.');
 const text=query.replace(/[\u0000-\u001f\u007f]/g,' ').trim();
 if(!text||text.length>240)throw Error('Gebruik een zoekterm van één tot 240 tekens.');
 const url=new URL(provider==='songsterr'?'https://www.songsterr.com/':'https://imslp.org/wiki/Special:Search');
 url.searchParams.set(provider==='songsterr'?'pattern':'search',text);
 return url.href;
}
module.exports={publicUrl,createPublicRequests,musicSearchUrl};

