import test from 'node:test';
import assert from 'node:assert/strict';
import {zipSync} from 'fflate';
import {importMusic,parseMusicXml} from '../src/sources.mjs';
import {parseProject,projectBytes} from '../src/project.mjs';
import {sourceDigest,rememberSource,loadSource,sourcePageForMeasure,sourceReviewIssues} from '../src/source-review.mjs';
import {openSourceComparison,sourceComparisonIndex} from '../src/source-comparison.mjs';

const bytes=text=>new TextEncoder().encode(text);
const xml='<score-partwise><part-list><score-part id="G"><part-name>Guitar</part-name></score-part></part-list><part id="G"><measure number="1"><attributes><divisions>1</divisions></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note></measure></part></score-partwise>';
const grid=[{start:0,length:4,numerator:4,denominator:4},{start:4,length:4,numerator:4,denominator:4}];
const score=()=>({title:'Veilig vergelijken',tempo:90,measures:structuredClone(grid),parts:[{id:'G',name:'Gitaar',instrument:'guitar',notes:[{beat:0,duration:4,midi:60}],chords:[]}]});

test('estimated PDF chord positions remain attached to the actual imported measures and survive project reopening',async()=>{
  const imported=await importMusic({name:'estimated.pdf',bytes:bytes('%PDF-estimated-position')},{recognize:async()=>({
    name:'recognized.musicxml',bytes:bytes(xml),pdfChords:[{partId:'G',chords:[{measureIndex:0,offset:1,symbol:'C7',estimated:true}]}],
  })});
  assert.deepEqual(imported.parts[0].chords,[{beat:1,symbol:'C7',estimated:true}]);
  assert.deepEqual(sourceReviewIssues(imported,'G'),[{measure:0,reason:'De telpositie van dit akkoord is benaderd.',kind:'chord'}]);
  const reopened=parseProject(projectBytes(imported,'G',{}));
  assert.equal(reopened.score.parts[0].chords[0].estimated,true);
});

test('untrusted MusicXML rejects internal and external entity declarations while standard public DTD remains optional',async()=>{
  for(const declaration of [
    '<!DOCTYPE score-partwise [<!ENTITY file SYSTEM "file:///private.txt">]>',
    '<!DOCTYPE score-partwise [<!ENTITY network SYSTEM "https://example.invalid/private">]>',
    '<!ENTITY expansion "large">',
  ])await assert.rejects(parseMusicXml(declaration+xml),/entiteiten/);
  const parsed=await parseMusicXml('<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "https://example.invalid/unused.dtd">'+xml);
  assert.equal(parsed.parts[0].notes[0].midi,60);
});

test('MXL rejects traversal, excessive entries and a duplicate declared root instead of selecting ambiguous music',async()=>{
  const container=path=>bytes('<container><rootfiles><rootfile full-path="'+path+'" /></rootfiles></container>');
  for(const name of ['../score.xml','folder/../score.xml','/score.xml','C:/score.xml','folder\\score.xml']){
    const data=zipSync({'META-INF/container.xml':container(name),'score.xml':bytes(xml)});
    await assert.rejects(importMusic({name:'unsafe.mxl',bytes:data}),/geldige hoofdpartituur/);
  }
  const entries=Object.fromEntries(Array.from({length:2050},(_,i)=>['padding/'+i,new Uint8Array()]));
  const excessive=zipSync({...entries,'META-INF/container.xml':container('score.xml'),'score.xml':bytes(xml)});
  await assert.rejects(importMusic({name:'excessive.mxl',bytes:excessive}),/te veel archiefbestanden/);
  const duplicated=zipSync({'META-INF/container.xml':container('one.xml'),'one.xml':bytes(xml),'two.xml':bytes(xml)});
  const target=bytes('two.xml'),replacement=bytes('one.xml');
  for(let i=0;i<=duplicated.length-target.length;i++)if(target.every((n,k)=>duplicated[i+k]===n))duplicated.set(replacement,i);
  await assert.rejects(importMusic({name:'duplicate.mxl',bytes:duplicated}),/dubbele hoofdpartituur/);
});

test('MXL limits actual stored container bytes even when the ZIP header underreports its original size',async()=>{
  const container=bytes('<container>'+ ' '.repeat(70000) +'<rootfiles><rootfile full-path="score.xml"/></rootfiles></container>');
  const data=zipSync({'META-INF/container.xml':container,'score.xml':bytes(xml)},{level:0});
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
  for(let i=0;i<data.length-46;i++)if(view.getUint32(i,true)===0x02014b50){
    const name=new TextDecoder().decode(data.subarray(i+46,i+46+view.getUint16(i+28,true)));
    if(name==='META-INF/container.xml')view.setUint32(i+24,1,true);
  }
  await assert.rejects(importMusic({name:'underreported.mxl',bytes:data}),/uitgepakte MusicXML is te groot/);
});

test('null source measures are rejected with the normal project validation error',()=>{
  const source=score();source.measures[0]=null;
  assert.throws(()=>parseProject(projectBytes(source,'G',{})),/ongeldige maatindeling/);
});

test('cached source bytes are isolated from callers and damaged persisted references safely become missing',async t=>{
  const original=bytes('%PDF-source-cache-isolation'),row=await rememberSource({name:'origineel.pdf',bytes:original});
  row.bytes[0]=0;row.name='changed';
  assert.equal((await loadSource(row.sha256)).name,'origineel.pdf');
  assert.deepEqual((await loadSource(row.sha256)).bytes,original);
  const hash=await sourceDigest(bytes('not remembered in memory'));
  let closed=0,stored={sha256:hash,name:'broken.pdf',bytes:new Uint8Array()};
  const previous=globalThis.indexedDB;
  globalThis.indexedDB={open(){const request={};queueMicrotask(()=>{request.result={close(){closed++;},transaction(){return {objectStore(){return {get(){const get={};queueMicrotask(()=>{get.result=stored;get.onsuccess();});return get;}};}};}};request.onsuccess();});return request;}};
  t.after(()=>{if(previous===undefined)delete globalThis.indexedDB;else globalThis.indexedDB=previous;});
  assert.equal(await loadSource(hash),null);
  stored={sha256:hash,name:'broken.pdf',bytes:new Uint8Array(20*1024*1024+1)};
  assert.equal(await loadSource(hash),null);
  stored={sha256:hash,name:'wrong.pdf',bytes:bytes('different contents')};
  assert.equal(await loadSource(hash),null);
  assert.equal(closed,3);
  globalThis.indexedDB={open(){const request={};queueMicrotask(()=>{request.result={close(){closed++;},transaction(){throw Error('cache unavailable');}};request.onsuccess();});return request;}};
  const usable=await rememberSource({name:'still-usable.pdf',bytes:bytes('new local music')});
  assert.equal(usable.name,'still-usable.pdf');assert.equal(closed,4);
});

test('source page mapping follows the selected track grid and comparison rejects empty, fractional and out-of-range indexes',()=>{
  const source=score();source.measures[0].sourcePage=1;
  source.parts[0].measures=[{...grid[0],sourcePage:3}];
  assert.equal(sourcePageForMeasure(source,0,3,'G'),3);
  assert.equal(sourcePageForMeasure(source,0,3),1);
  for(const value of ['',null,undefined,' ',0,-1,.5,1.1,3,Infinity,'bad'])assert.equal(sourceComparisonIndex(value,2),null);
  assert.equal(sourceComparisonIndex('1',2),0);assert.equal(sourceComparisonIndex('2',2),1);
});

const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function until(check){
  const deadline=Date.now()+2000;
  while(!check()&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,5));
  assert.ok(check(),'asynchronous comparison reached its expected state');
}
class Control{
  listeners=new Map();value='1';disabled=false;hidden=false;dataset={};textContent='';
  addEventListener(type,fn){const rows=this.listeners.get(type)??[];rows.push(fn);this.listeners.set(type,rows);}
  async emit(type,event={}){await Promise.all((this.listeners.get(type)??[]).map(fn=>fn({preventDefault(){},...event})));}
  setAttribute(name,value){this[name]=value;}
  reportValidity(){return this.value!==''&&Number.isInteger(Number(this.value))&&Number(this.value)>=1;}
}
function comparisonDom(t){
  const previous=globalThis.document;let modal;
  globalThis.document={
    body:{append(node){modal=node;}},
    createElement(){
      const controls=new Map(['[data-review-status]','[data-review-page]','[data-review-measure]','[data-review-link]','[data-review-close]','[data-review-empty]','.source-review-music','canvas'].map(key=>[key,new Control()]));
      controls.get('canvas').getContext=()=>({});
      const result=new Control();
      result.querySelector=selector=>controls.get(selector);
      result.querySelectorAll=()=>[];
      result.showModal=()=>{};result.remove=()=>{result.removed=true;};
      result.close=()=>result.emit('close');
      return result;
    },
  };
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;});
  return ()=>modal;
}
function pdf(id,renders,{width=600,height=800}={}){
  return {id,numPages:2,destroyed:0,async destroy(){this.destroyed++;},async getPage(number){
    return {getViewport:({scale})=>({width:width*scale,height:height*scale}),render({viewport}){renders.push({id,number,viewport});return {promise:Promise.resolve(),cancel(){}};}};
  }};
}

test('comparison keeps the latest linked PDF when an earlier parser finishes late and disposes documents on close',async t=>{
  const current=comparisonDom(t),renders=[],loads=[],files=['A','B'].map(name=>({name:name+'.pdf',bytes:bytes('%PDF-'+name)}));
  const before=score(),snapshot=structuredClone(before),selected=[];
  await openSourceComparison({score:before,partId:'G',renderMusic(){},onSelect:index=>selected.push(index),chooseFile:async()=>files.shift(),pdfLoader:async(data,{signal})=>{
    const pending=deferred();loads.push({pending,signal});return pending.promise;
  }});
  const modal=current(),link=modal.querySelector('[data-review-link]');
  const first=link.emit('click');await until(()=>loads.length===1);
  const second=link.emit('click');await until(()=>loads.length===2);
  assert.equal(loads[0].signal.aborted,true);
  const newer=pdf('B',renders);loads[1].pending.resolve(newer);await second;
  const older=pdf('A',renders);loads[0].pending.resolve(older);await first;
  assert.deepEqual(renders.map(row=>row.id),['B']);assert.equal(older.destroyed,1);
  const measure=modal.querySelector('[data-review-measure]');measure.value='';await measure.emit('change');
  assert.deepEqual(selected,[0]);
  measure.value='2';await measure.emit('change');assert.deepEqual(selected,[0,1]);
  measure.value='1.5';await measure.emit('change');assert.deepEqual(selected,[0,1]);
  await modal.close();await tick();
  assert.equal(newer.destroyed,1);assert.equal(modal.removed,true);
  assert.deepEqual(before,snapshot,'linking and closing never replace or mutate the music');
});

test('comparison cancels pending PDF loading on close, rejects invalid page navigation and caps oversized canvas memory',async t=>{
  const current=comparisonDom(t),renders=[],pending=deferred();let signal;
  await openSourceComparison({score:score(),partId:'G',renderMusic(){},chooseFile:async()=>({name:'huge.pdf',bytes:bytes('%PDF-huge')}),pdfLoader:async(_bytes,options)=>{signal=options.signal;return pending.promise;}});
  const modal=current(),link=modal.querySelector('[data-review-link]'),loading=link.emit('click');
  await until(()=>signal);await modal.close();assert.equal(signal.aborted,true);
  const obsolete=pdf('closed',renders);pending.resolve(obsolete);await loading;
  assert.equal(obsolete.destroyed,1);assert.deepEqual(renders,[]);
  await openSourceComparison({score:score(),partId:'G',renderMusic(){},chooseFile:async()=>({name:'huge.pdf',bytes:bytes('%PDF-huge-2')}),pdfLoader:async()=>pdf('huge',renders,{width:1e8,height:1e8})});
  const second=current();await second.querySelector('[data-review-link]').emit('click');
  const canvas=second.querySelector('canvas');assert.ok(canvas.width<=8192&&canvas.height<=8192);assert.ok(canvas.width*canvas.height<=16010000);
  for(const invalid of ['',0,1.5,3]){second.querySelector('[data-review-page]').value=invalid;await second.querySelector('[data-review-page]').emit('change');}
  await tick();assert.equal(renders.length,1,'invalid page inputs never reach PDF.getPage');
  await second.close();await tick();
});

test('a superseded automatic source restore cannot replace the status of the newly linked source',async t=>{
  const current=comparisonDom(t),renders=[],loads=[];
  const original=bytes('%PDF-cached-restore-race'),reference=await rememberSource({name:'same.pdf',bytes:original});
  const source=score();source.origin={sourceSha256:reference.sha256};
  const opening=openSourceComparison({score:source,partId:'G',renderMusic(){},chooseFile:async()=>({name:'same.pdf',bytes:original}),pdfLoader:async()=>{
    const pending=deferred();loads.push(pending);return pending.promise;
  }});
  await until(()=>loads.length===1);
  const modal=current(),linking=modal.querySelector('[data-review-link]').emit('click');await until(()=>loads.length===2);
  loads[1].resolve(pdf('new verified source',renders));await linking;
  loads[0].reject(Error('obsolete worker aborted'));await opening;
  assert.match(modal.querySelector('[data-review-status]').textContent,/op inhoud gecontroleerd/);
  assert.deepEqual(renders.map(row=>row.id),['new verified source']);
  await modal.close();await tick();
});

test('a failing music renderer or measure callback stays inside the comparison dialog with visible feedback',async t=>{
  const current=comparisonDom(t),original=score(),snapshot=structuredClone(original);let renders=0,selects=0,failRender=true;
  await assert.doesNotReject(()=>openSourceComparison({score:original,partId:'G',chooseFile:async()=>null,
    renderMusic(){renders++;if(failRender)throw Error('Het muzieklettertype kan niet worden geladen.');},
    onSelect(){selects++;throw Error('Deze maat kan niet worden weergegeven.');},
  }));
  const modal=current(),status=modal.querySelector('[data-review-status]');
  assert.equal(renders,1);assert.equal(selects,0);assert.equal(status.role,'alert');assert.match(status.textContent,/muzieklettertype/);
  failRender=false;modal.querySelector('[data-review-measure]').value='2';
  await assert.doesNotReject(()=>modal.querySelector('[data-review-measure]').emit('change'));
  assert.equal(renders,2);assert.equal(selects,1);assert.match(status.textContent,/maat kan niet worden weergegeven/);
  assert.deepEqual(original,snapshot);await modal.close();await tick();assert.equal(modal.removed,true);
});

