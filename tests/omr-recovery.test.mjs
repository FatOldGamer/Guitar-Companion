import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {zipSync} from 'fflate';
import {importMusic,parseMusicXml} from '../src/sources.mjs';
import {parseProject,projectBytes} from '../src/project.mjs';
import {sourceReviewIssues} from '../src/source-review.mjs';
const require=createRequire(import.meta.url),{omrRecoveryPlan,omrIncompletePages,omrCompletedPages,omrExportPages}=require('../desktop/omr-book.cjs');
const bytes=text=>new TextEncoder().encode(text);
const stub=(number,{invalid=false,complete=true,page=number}={})=>'<sheet number="'+number+'"'+(invalid?' invalid="true"':'')+'><input><number>'+page+'</number></input><steps>'+ (complete?'LOAD BINARY SCALE GRID PAGE':'LOAD BINARY')+'</steps>'+ (complete?'<page id="1"><system><part logical-id="1"/></system></page>':'')+'</sheet>';
const book=rows=>zipSync({'book.xml':bytes('<book>'+rows.join('')+'</book>')});
const movement=(...refs)=>'<score>'+refs.map(([sheet,id=1])=>`<page sheet-number="${sheet}" sheet-page-id="${id}"/>`).join('')+'</score>';

test('completed page links are backed by the recognition book and reject omitted or incomplete sheets', () => {
 assert.deepEqual(omrCompletedPages(book([stub(1),stub(2)])),[1,2]);
 assert.deepEqual(omrCompletedPages(book([stub(1),stub(2,{page:4})]),{requestedPages:[2]}),[4]);
 for (const second of [stub(2,{invalid:true}),stub(2,{complete:false}),stub(2,{page:1})])
   assert.equal(omrCompletedPages(book([stub(1),second])),undefined);
 assert.equal(omrCompletedPages(book([stub(1)]),{requestedPages:[1,2]}),undefined);
});

test('OMR recovery exports all completed selected sheets and excludes only explicitly invalid source pages',()=>{
 const input=book([stub(1,{invalid:true,complete:false}),stub(2,{invalid:true,complete:false}),...Array.from({length:5},(_,i)=>stub(i+3)),stub(8,{invalid:true,complete:false})]),before=input.slice();
 assert.deepEqual(omrRecoveryPlan(input),{validSheetIds:[3,4,5,6,7],sourcePages:[3,4,5,6,7],skippedPages:[1,2,8]});
 assert.deepEqual(omrRecoveryPlan(input,{requestedPages:[8,6,3,1]}),{validSheetIds:[3,6],sourcePages:[3,6],skippedPages:[1,8]});
 assert.equal(omrRecoveryPlan(input,{requestedPages:[3,4,5,6]}),null);
 assert.deepEqual(input,before);
});

test('split OMR exports preserve movement indices and physical pages shared by logical pages',()=>{
 const threePages=stub(2,{page:5}).replace('</sheet>','<page id="2" movement-start="true"/><page id="3"/></sheet>');
 const input=book([stub(1,{page:4}),threePages,stub(3,{page:6,invalid:true}),stub(4,{page:7}),
  movement([1],[2]),movement([2,2],[2,3]),movement([4])]);
 assert.deepEqual(omrExportPages(input),{
  movements:new Map([[1,[4,5]],[2,[5,5]],[3,[7]]]),skippedPages:[6],incompletePages:[],unmappedPages:[],
 });
 assert.deepEqual(omrExportPages(input,{requestedPages:[4,3,2]}),{
  movements:new Map([[2,[5,5]],[3,[7]]]),skippedPages:[6],incompletePages:[],unmappedPages:[5],
 });
});

test('OMR mapping separates skipped, incomplete and completed but unmapped source pages',()=>{
 const input=book([stub(1),stub(2,{invalid:true}),stub(3,{complete:false}),stub(4),movement([1])]);
 assert.deepEqual(omrExportPages(input),{
  movements:new Map([[1,[1]]]),skippedPages:[2],incompletePages:[3],unmappedPages:[4],
 });
 assert.deepEqual(omrExportPages(book([stub(1)])),{
  movements:new Map(),skippedPages:[],incompletePages:[],unmappedPages:[1],
 });
});

test('OMR mapping never guesses a source page from a duplicated, incomplete or missing logical reference',()=>{
 const sheets=[stub(1),stub(2),stub(3,{complete:false}),stub(4,{invalid:true})];
 for(const scores of [[movement([1]),movement([1])],[movement([1,2])],[movement([3])],[movement([4])],
  [movement([5])],[movement([2],[1])],[movement()]]){
  assert.equal(omrExportPages(book([...sheets,...scores])),null);
 }
});

test('recognized sparse parts align only by unique ordered source-page measure labels and mark the missing part for review',async()=>{
 const bar=(number,step,page=false)=>'<measure number="'+number+'">'+(page?'<print new-page="yes"/>':'')+'<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>'+step+'</step><octave>4</octave></pitch><duration>4</duration></note></measure>';
 const wrap=(a,b)=>'<score-partwise><part-list><score-part id="A"><part-name>Melodie</part-name></score-part><score-part id="B"><part-name>Begeleiding</part-name></score-part></part-list><part id="A">'+a+'</part><part id="B">'+b+'</part></score-partwise>';
 const complete=bar('62','C')+bar('62','D',true)+bar('63','E')+bar('64','F'),sparse=bar('62','G')+bar('62','A',true)+bar('64','B');
 const score=await parseMusicXml(wrap(complete,sparse),{recognizedPdf:true,sourcePages:[6,7]});
 assert.deepEqual(score.parts[1].notes.map(note=>[note.beat,note.midi]),[[0,67],[4,69],[12,71]]);
 assert.equal(score.parts[1].notes.length,3);assert.equal(score.parts[0].measures,undefined);
 assert.equal(score.measures[2].reviewRequired,undefined);assert.equal(score.parts[1].measures[2].reviewRequired,true);
 assert.equal(score.parts[1].measures[2].sourcePage,7);assert.match(score.parts[1].measures[2].reviewReason,/maat 63.*Begeleiding.*bronpagina 7/);
 assert.equal(sourceReviewIssues(score,'A').length,0);assert.equal(sourceReviewIssues(score,'B')[0].measure,2);
 assert.deepEqual(parseProject(projectBytes(score,'B',{})).score.parts[1].measures,score.parts[1].measures);
 await assert.rejects(()=>parseMusicXml(wrap(complete,sparse)),/Maatnummers/);
 await assert.rejects(()=>parseMusicXml(wrap(bar('1','C')+bar('1','D')+bar('2','E'),bar('1','G')+bar('2','A')),{recognizedPdf:true}),/niet eenduidig/);
 await assert.rejects(()=>parseMusicXml(wrap(bar('1','C')+bar('3','D'),bar('1','G')+bar('2','A')),{recognizedPdf:true}),/Maatnummers/);
});
test('OMR recovery refuses incomplete valid sheets, absent PAGE evidence, missing requests and ambiguous source numbering',()=>{
 assert.deepEqual(omrIncompletePages(book([stub(1,{invalid:true,complete:false}),stub(2),stub(6,{complete:false})])),[6]);
 assert.deepEqual(omrIncompletePages(book([stub(1,{invalid:true,complete:false}),stub(2),stub(6,{complete:false})]),{requestedPages:[1,2]}),[]);
 for(const rows of [
  [stub(1,{invalid:true}),stub(2,{complete:false})],
  [stub(1,{invalid:true}),stub(2).replace(/<page.*<\/page>/,'')],
  [stub(1,{invalid:true}),stub(2,{page:1})],
  [stub(1,{invalid:true}),stub(1)],
  [stub(1,{invalid:true})],
 ])assert.equal(omrRecoveryPlan(book(rows)),null);
 assert.equal(omrRecoveryPlan(book([stub(1,{invalid:true}),stub(2)]),{requestedPages:[3]}),null);
 assert.throws(()=>omrRecoveryPlan(zipSync({'book.xml':bytes('<!DOCTYPE book [<!ENTITY x SYSTEM "file:///secret">]><book/>')})),/ongeldige XML/);
 assert.throws(()=>omrRecoveryPlan(zipSync({'book.xml':new Uint8Array(1024*1024+1)})),/metadata/);
});

test('OMR fallback whole rests with no duration are flagged in their own part, while actual rests are not', async () => {
 const pitched='<note><pitch><step>G</step><octave>4</octave></pitch><duration>3</duration></note>';
 const placeholder='<attributes><staff-details print-object="no"/></attributes><note><rest measure="yes"/><duration>0</duration></note>';
 const actualRest='<note><rest measure="yes"/><duration>3</duration></note>';
 const first='<attributes><divisions>1</divisions><time><beats>3</beats><beat-type>4</beat-type></time></attributes>';
 const bars=middle=>[first+pitched,middle,actualRest].map((content,index)=>`<measure number="${index+1}">${content}</measure>`).join('');
 const xml=`<score-partwise><part-list><score-part id="A"><part-name>Gitaar</part-name></score-part><score-part id="B"><part-name>Melodie</part-name></score-part></part-list><part id="A">${bars(placeholder)}</part><part id="B">${bars(pitched)}</part></score-partwise>`;
 const result=await parseMusicXml(xml,{recognizedPdf:true,sourcePages:[2]});
 const [issue]=sourceReviewIssues(result,'A');
 assert.equal(issue.measure,1);
 assert.match(issue.reason,/rust zonder duur/);
 assert.deepEqual(result.parts[0].notes.map(n=>[n.beat,n.midi]),[[0,67]]);
 assert.equal(result.parts[0].measures[1].sourcePage,2);
 assert.equal(result.parts[0].measures[2].reviewRequired,undefined);
 assert.equal(sourceReviewIssues(result,'B').length,0);
 assert.deepEqual(sourceReviewIssues(parseProject(projectBytes(result,'A',{})).score,'A'),[issue]);
 assert.equal(sourceReviewIssues(await parseMusicXml(xml),'A').length,0);
});
test('recovered PDF import keeps actual original page numbers, skipped-page warnings and project roundtrip without invented music',async()=>{
 const measure=(number,step,print='')=>'<measure number="'+number+'">'+print+'<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>'+step+'</step><octave>4</octave></pitch><duration>4</duration></note></measure>';
 const xml='<score-partwise><part-list><score-part id="G"><part-name>Guitar</part-name></score-part></part-list><part id="G">'+measure(1,'C')+measure(2,'G','<print new-page="yes"/>')+'</part></score-partwise>';
 const output={name:'score.musicxml',bytes:bytes(xml),recognition:{recovered:true,sourcePages:[3,6],skippedPages:[1,2,8]},warnings:['De overige bronpagina’s zijn niet herkend.']};
 const result=await importMusic({name:'original.pdf',bytes:bytes('%PDF-origin')},{recognize:async()=>output});
 assert.deepEqual(result.measures.map(row=>row.sourcePage),[3,6]);
 assert.deepEqual(result.parts[0].notes.map(row=>[row.beat,row.duration,row.midi]),[[0,4,60],[4,4,67]]);
 assert.equal(result.recognition.partial,true);assert.equal(result.recognition.reviewRequired,true);
 assert.deepEqual(result.recognition.skippedPages,[1,2,8]);
 const reopened=parseProject(projectBytes(result,'G',{}));assert.deepEqual(reopened.score.recognition,result.recognition);
 for(const recognition of [
  {recovered:true,sourcePages:[],skippedPages:[1]}, {recovered:true,sourcePages:[3],skippedPages:[3]},
  {recovered:true,sourcePages:[3,3],skippedPages:[1]}, {recovered:true,sourcePages:[0],skippedPages:[1]},
 ])await assert.rejects(()=>importMusic({name:'original.pdf',bytes:bytes('%PDF-origin')},{recognize:async()=>({...output,recognition})}),/ongeldige bronpagina/);
});

