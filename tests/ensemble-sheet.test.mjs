import test from 'node:test';
import assert from 'node:assert/strict';
import {ensembleSystems,matchingMeasureGrid} from '../src/ensemble-sheet.mjs';

const bar=(start,length,numerator=4,denominator=4)=>({start,length,numerator,denominator});

test('ensemble systems keep every written measure in order at each viewing width',()=>{
  assert.deepEqual(ensembleSystems(9,1100),[[0,1,2,3],[4,5,6,7],[8]]);
  assert.deepEqual(ensembleSystems(9,800),[[0,1,2],[3,4,5],[6,7,8]]);
  assert.deepEqual(ensembleSystems(5,400),[[0,1],[2,3],[4]]);
});

test('ensemble grid comparison distinguishes independent meter and measure boundaries',()=>{
  const active=[bar(0,4),bar(4,3,3),bar(7,3,6,8)];
  assert.ok(matchingMeasureGrid(active,[bar(0,4),{...active[1],label:'A'},bar(7.00000001,3,6,8)]));
  assert.ok(!matchingMeasureGrid(active,[bar(0,4),bar(4,3,3),bar(7,3,3,4)]));
  assert.ok(!matchingMeasureGrid(active,[bar(0,4),bar(4,4),bar(8,3,6,8)]));
  assert.ok(!matchingMeasureGrid(active,active.slice(0,2)));
});
