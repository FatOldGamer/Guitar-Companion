import test from 'node:test';
import assert from 'node:assert/strict';
import {initialScanRange,scanCanvasBounds,scanDurationEstimate,scanPageIndex,scanPageRange,scanPreparationForSelection} from '../src/scan-preview.mjs';
import {layoutForPdfBytes,layoutForPdfSha,pdfLayoutPart} from '../src/pdf-known-layouts.mjs';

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

test('optional scan preparation targets only the pages that will be recognized',()=>{
  const selected=new Set([16,5,9]);
  assert.equal(scanPreparationForSelection('', 'page', selected, 16), null);
  assert.equal(scanPreparationForSelection('paper', 'page', selected, 15), null);
  assert.deepEqual(scanPreparationForSelection('grayscale', 'page', selected, 16), {mode:'grayscale',pages:[16]});
  assert.deepEqual(scanPreparationForSelection('paper', 'selected', selected, 15), {mode:'paper',pages:[5,9,16]});
  assert.equal(scanPreparationForSelection('paper', 'selected', new Set(), 1), null);
});

test('a long recognition job can prepare one page while keeping all selected pages eligible',()=>{
  const selected=new Set(Array.from({length:500},(_,index)=>index+1));
  assert.equal(scanPreparationForSelection('paper', 'selected', selected, 500), null);
  assert.deepEqual(scanPreparationForSelection('paper', 'page', selected, 500), {mode:'paper',pages:[500]});
  assert.equal(selected.size,500);
});

test('only large PDF selections get a rounded range estimate for the whole recognition',()=>{
  for(const count of [NaN,0,20,20.5,501])assert.equal(scanDurationEstimate(count),'');
  assert.equal(scanDurationEstimate(21),'Ruwe schatting 16 min tot 21 min.');
  assert.equal(scanDurationEstimate(220),'Ruwe schatting 2 uur 45 min tot 3 uur 40 min.');
});

test('only the exact Paganini edition prefills the solo violin range and keeps explicit retries',()=>{
  const layout=layoutForPdfSha('A37756B8880998F727A126D024AB42FC0BC9B68B0437F7FBC5834E24DEB3BCCE');
  assert.equal(layout.confidence,'verified');
  assert.equal(layoutForPdfSha('0'.repeat(64)),undefined);
  assert.equal(initialScanRange('', layout, 16),'5-16');
  assert.equal(initialScanRange('   ', layout, 16),'5-16');
  assert.equal(initialScanRange('3', layout, 16),'3');
  assert.equal(initialScanRange('1-16', layout, 16),'1-16');
  assert.equal(initialScanRange('', layout, 17),'');
  assert.equal(initialScanRange('', undefined, 16),'');
});

test('verified printed parts stay distinct and exclude cover and dedication',()=>{
  const layout=layoutForPdfSha('a37756b8880998f727a126d024ab42fc0bc9b68b0437f7fbc5834e24deb3bcce');
  assert.deepEqual(layout.nonMusicPages,[1,4]);
  assert.deepEqual(layout.parts.map(({pages,writtenMeasures,key})=>[pages.length,writtenMeasures,key]),[[12,367,'A'],[1,27,'Bb'],[1,27,'A']]);
  assert.equal(pdfLayoutPart(layout,[5,6,16]).program,40);
  assert.equal(pdfLayoutPart(layout,[2]).id,'piano-2');
  assert.equal(pdfLayoutPart(layout,[3]).id,'piano-3');
  for(const pages of [[],[1],[4],[2,3],[3,5],[5,17]])assert.equal(pdfLayoutPart(layout,pages),undefined);
});

test('a PDF of the same size without a matching checksum has no special page layout',async()=>{
  const fake=new Uint8Array(3_355_616);
  fake.set(new TextEncoder().encode('%PDF-'));
  assert.equal(await layoutForPdfBytes(fake),undefined);
});
