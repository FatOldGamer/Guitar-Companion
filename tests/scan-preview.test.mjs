import test from 'node:test';
import assert from 'node:assert/strict';
import {scanCanvasBounds,scanDurationEstimate,scanPageIndex,scanPageRange} from '../src/scan-preview.mjs';

test('PDF cursor accepts only nonempty existing integral pages of a bounded document',()=>{
  for(const value of ['',null,0,-1,2.1,NaN,Infinity,'1x',4])assert.equal(scanPageIndex(value,3),null);
  assert.equal(scanPageIndex('2',3),1);assert.equal(scanPageIndex(500,500),499);
  assert.equal(scanPageIndex(1,501),null);
});
test('PDF canvas is bounded after actual integer rounding for normal, huge and narrow pages',()=>{
  for(const [width,height]of [[595,842],[842,595],[5000.1,3200.1],[100000,100000],[1,1e6],[1e6,1],[.1,.1]]){
    const bounds=scanCanvasBounds(width,height);
    assert.ok(bounds.width*bounds.height<=16_000_000);
    assert.ok(bounds.width<=8192&&bounds.height<=8192);
    assert.ok(bounds.width>=1&&bounds.height>=1);
    assert.ok(bounds.width>=width*bounds.scale&&bounds.height>=height*bounds.scale,'No source-page edge is clipped by bitmap rounding.');
    assert.ok(Number.isFinite(bounds.scale)&&bounds.scale>0);
  }
  for(const [width,height]of [[0,1],[-1,1],[Infinity,1],[1,NaN],[1e8,1]])assert.throws(()=>scanCanvasBounds(width,height));
});
test('page selection keeps blank-all semantics while rejecting nonexistent or overlong ranges',()=>{
  assert.equal(scanPageRange('',4),'');assert.equal(scanPageRange(' 1-3, 4 ',4),'1-3, 4');
  for(const value of ['0','5','3-2','1-5','1,,2','1.5','1;2'])assert.throws(()=>scanPageRange(value,4));
  assert.equal(scanPageRange('2-220, 100-125',220),'2-220, 100-125');
  assert.equal(scanPageRange('1-500',500),'1-500');
  assert.throws(()=>scanPageRange('1-501',500));
});

test('only large PDF selections get a rounded range estimate for the whole recognition',()=>{
  for(const count of [NaN,0,20,20.5,501])assert.equal(scanDurationEstimate(count),'');
  assert.equal(scanDurationEstimate(21),'Ruwe schatting 16 min tot 21 min.');
  assert.equal(scanDurationEstimate(220),'Ruwe schatting 2 uur 45 min tot 3 uur 40 min.');
});
