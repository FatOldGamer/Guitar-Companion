import test from 'node:test';
import assert from 'node:assert/strict';
import {phraseCurve} from '../src/phrase-marks.mjs';

test('phrasing curves fit the actual engraving height and keep both note endpoints',()=>{
  assert.equal(phraseCurve({x1:10,y1:50,x2:50,y2:60,below:true,limit:100}),
    'M10,50 C21.200000000000003,57 38.8,67 50,60');
  const clipped=phraseCurve({x1:10,y1:92,x2:100,y2:96,below:true,limit:100});
  assert.match(clipped,/M10,92/);assert.match(clipped,/100,96$/);
  assert.ok(!clipped.includes('NaN'));
});

test('zero-width or invalid curve endpoints never create damaged SVG',()=>{
  assert.equal(phraseCurve({x1:10,y1:20,x2:12,y2:30}),null);
  assert.equal(phraseCurve({x1:NaN,y1:20,x2:50,y2:30}),null);
});
