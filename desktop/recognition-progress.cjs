'use strict';
const {randomUUID}=require('node:crypto');
const phases=new Set(['prepare','recognize','recover','done']);
const details={
 LOAD:'Bronpagina laden',BINARY:'Scan voorbereiden',SCALE:'Notenbalkgrootte bepalen',GRID:'Notenbalken en maatstrepen zoeken',
 HEADERS:'Sleutels en maatsoorten lezen',STEM_SEEDS:'Nootstokken zoeken',BEAMS:'Waardestrepen lezen',LEDGERS:'Hulplijnen lezen',
 HEADS:'Nootkoppen herkennen',STEMS:'Nootstokken verbinden',REDUCTION:'Herkende noten controleren',CUE_BEAMS:'Kleine noten controleren',
 TEXTS:'Teksten lezen',MEASURES:'Maten indelen',CHORDS:'Noten tot akkoorden groeperen',CURVES:'Bogen herkennen',
 SYMBOLS:'Muziektekens herkennen',LINKS:'Muziektekens verbinden',RHYTHMS:'Ritme en stemmen controleren',PAGE:'Pagina afronden',
};
const clean=value=>String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,240);
function createRecognitionProgress({send,jobId=randomUUID(),now=Date.now,every=setInterval,clear=clearInterval}={}){
 if(typeof send!=='function')throw Error('Voortgang heeft geen ontvanger.');
 const started=now();let current={phase:'prepare',state:'running',detail:'Bron voorbereiden'},closed=false,buffer='',elapsed=0;
 const publish=()=>{if(closed)return;elapsed=Math.max(elapsed,Math.round(now()-started));try{send({...current,jobId,elapsedMs:elapsed});}catch{/* A closed renderer cannot interrupt local cleanup. */}};
 function update(phase,detail,extra={}){
  if(closed||!phases.has(phase))return;
  current={...current,phase,detail:clean(detail)};
  for(const key of ['page','pageCount'])if(Number.isInteger(extra[key])&&extra[key]>0&&extra[key]<=5000)current[key]=extra[key];
  if(typeof extra.cancelRequested==='boolean')current.cancelRequested=extra.cancelRequested;
  publish();
 }
 function readLog(chunk){
  if(closed||current.phase!=='recognize')return;
  const lines=(buffer+String(chunk)).replace(/\x1b\[[0-9;]*m/g,'').split(/\r\n|\n|\r/);buffer=lines.pop().slice(-16000);
  for(const line of lines){
   const count=/\bBook(?:\.java)?\s*:?\s*\d+\s*\|\s*(\d+)\s+sheets?\b/.exec(line);
   const page=/\[[^\]\r\n]*#(\d+)\]/.exec(line)??/Loaded image #(\d+)\b/.exec(line);
   const step=/\bStepMonitoring(?:\.java)?\s*:?\s*\d+\s*\|\s*([A-Z_]+)\s*$/.exec(line);
   const extra={...(count?{pageCount:Number(count[1])}:{}),...(page?{page:Number(page[1])}:{})};
   if(step&&Object.hasOwn(details,step[1]))update('recognize',details[step[1]],extra);
   else if(count||page&&Number(page[1])!==current.page)update('recognize',current.detail,extra);
  }
 }
 function finish(state='completed',detail='Notenherkenning gereed'){
  if(closed)return;
  current={...current,phase:'done',state:['completed','canceled','failed'].includes(state)?state:'failed',detail:clean(detail)};
  publish();closed=true;clear(timer);
 }
 const timer=every(publish,1000);timer?.unref?.();
 return {jobId,update,readLog,finish,cancel:()=>update(current.phase,'Annuleren aangevraagd. De herkenner wordt gestopt.',{cancelRequested:true})};
}
module.exports={createRecognitionProgress};

