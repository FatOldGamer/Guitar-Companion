import test from 'node:test';
import assert from 'node:assert/strict';
import { sheetSizes, sheetSizeSettings, sheetSizeRatio } from '../src/sheet-sizes.mjs';

test('independent dimensions preserve older stave heights and fret numbers',()=>{
  const saved = {noteSize:72,textSize:80,staffWidth:67};
  const result = sheetSizeSettings(saved);
  assert.deepEqual([result.staffHeight,result.tabHeight,result.tabNumberSize],[72,72,72]);
  assert.equal(result.noteSize,72);
  assert.equal(result.titleSize,100);
  assert.equal(result.textSize,80);
  assert.equal(result.staffWidth,67);
  assert.equal(result.gripSize,80);
  assert.equal(result.legendGripSize,100);
  assert.deepEqual(saved,{noteSize:72,textSize:80,staffWidth:67});
});

test('opening older projects preserves the old inline diagram clamp and fixed overview',()=>{
  for (const textSize of [60,80,100,125,160]) {
    const values = sheetSizeSettings({textSize});
    assert.equal(60*values.gripSize/100,Math.max(42,Math.min(90,60*textSize/100)));
    assert.equal(values.legendGripSize,100);
  }
});

test('independent values survive reopening and remain within their declared ranges',()=>{
  const saved = Object.fromEntries(sheetSizes.map(({name,min,max},i)=>[name,Math.min(max,min+10+i)]));
  assert.deepEqual(sheetSizeSettings(saved),saved);
  assert.ok(Object.values(sheetSizeSettings()).every(value=>value===100));
  assert.equal(new Set(sheetSizes.map(({name})=>name)).size,sheetSizes.length);
  for (const {name,min,max} of sheetSizes) {
    assert.equal(min,10);
    assert.equal(sheetSizeRatio(name,min),.1);
    assert.equal(sheetSizeRatio(name,5),.1);
    assert.equal(sheetSizeRatio(name,max+1),max/100);
  }
  assert.ok(sheetSizes.filter(({name})=>['noteSize','staffWidth','textSize'].includes(name)).every(size=>size.step===1));
  assert.ok(sheetSizes.filter(({name})=>!['noteSize','staffWidth','textSize'].includes(name)).every(size=>size.step===.1));
});
