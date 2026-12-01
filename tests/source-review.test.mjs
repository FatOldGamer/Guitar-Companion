import test from 'node:test';
import assert from 'node:assert/strict';
import {sourceDigest,sourcePageForMeasure,sourceReviewIssues,rememberSource,loadSource,measureSourcePosition} from '../src/source-review.mjs';
test('source references are identified by content and never by a matching filename',async()=>{
 const bytes=new TextEncoder().encode('%PDF-test-source'),row=await rememberSource({name:'original.pdf',bytes});
 assert.equal((await loadSource(row.sha256)).sha256,await sourceDigest(bytes));
 assert.equal(await loadSource('different.pdf'),null);
 bytes[0]=0;assert.notDeepEqual((await loadSource(row.sha256)).bytes,bytes);
});
test('source page links only use known source positions',()=>{
 const score={measures:[{sourcePage:2},{}, {sourcePage:99}]};
 assert.equal(sourcePageForMeasure(score,0,3),2);assert.equal(sourcePageForMeasure(score,1,3),null);assert.equal(sourcePageForMeasure(score,2,3),null);
});
test('a PDF rectangle never marks an inserted measure, incompatible page, or out-of-range box',()=>{
 const box={page:2,left:.1,top:.2,right:.3,bottom:.4};
 const score={measures:[{sourceRectangle:box},
   {sourceRectangle:box,compositionInserted:true},{sourceRectangle:box,sourcePage:3},{sourceRectangle:{...box,right:1.5}}]};
 assert.equal(measureSourcePosition(score,0,3),box);
 assert.equal(sourcePageForMeasure(score,0,3),2);
 for(const index of [1,2,3])assert.equal(measureSourcePosition(score,index,3),null);
 assert.equal(measureSourcePosition(score,0,1),null);
 assert.equal(sourcePageForMeasure(score,2,3),3);
 assert.equal(sourcePageForMeasure(score,3,3),null);
});
test('review marks concrete estimated chords without pretending every measure is checked',()=>{
 const score={measures:[{start:0,length:4},{start:4,length:4}],parts:[{id:'a',notes:[],chords:[{beat:5,estimated:true},{beat:6,estimated:true}]}]};
 assert.deepEqual(sourceReviewIssues(score,'a'),[{measure:1,reason:'De telpositie van dit akkoord is benaderd.',kind:'chord'}]);assert.deepEqual(sourceReviewIssues(score,'other'),[]);
});
