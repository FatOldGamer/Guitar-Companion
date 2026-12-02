import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const [previous, current, implementation, destination] = process.argv.slice(2);
assert.ok(previous && current && implementation && destination, 'Geef de nulmeting, eindmeting, uitvoering en uitvoer op.');
const [before, after, applied] = await Promise.all([previous, current, implementation].map(async file => JSON.parse(await readFile(file, 'utf8'))));
assert.equal(before.status, 'passed');
assert.equal(after.status, 'passed');
assert.deepEqual(before.viewport, after.viewport);
assert.equal(after.applications.length, applied.applications.length);

const allThemes = ['light', 'dark', 'contrast'];
function contrastIndex(report) {
  const found = new Map();
  for (const row of report.applications) for (const item of row.findings) {
    const key = [row.id, item.view, item.text].join('|');
    if (!found.has(key) || found.get(key).ratio > item.ratio) found.set(key, item);
  }
  return found;
}
const baseline = contrastIndex(before);
const measured = Object.fromEntries(allThemes.map(theme => [theme,new Set()]));
const changed = new Map();
const newSamples = new Map();

for (const row of after.applications) {
  row.values.forEach(value => measured[row.theme].add(value));
  for (const sample of row.findings) {
    const previousSample = baseline.get([row.id, sample.view, sample.text].join('|'));
    const key = [sample.view,sample.text,sample.color,sample.background].join('|');
    if (sample.ratio >= 4.5) continue;
    const entry = { ...sample, id:row.id, selector:row.selector, before:previousSample?.ratio ?? null };
    if (!previousSample) newSamples.set(key,entry);
    else if (previousSample.ratio >= 4.5 || sample.ratio < previousSample.ratio - 0.1) changed.set(key,entry);
  }
}

const result = {
  status:'passed', planSha256:applied.approvedPlanSha256,
  viewport:after.viewport,
  method:'Chromium computed paints on visible elements; colours used by a different cascade rule are reported separately from the specified role.',
  declared:applied.counts, before:before.counts, after:after.counts,
  earlierUnobservedOrUnknown:after.previouslyUnseenOrUnknown,
  unmatchedViews:after.unavailable,
  sampledValues:Object.fromEntries(allThemes.map(theme => [theme, [...measured[theme]].sort()])),
  contrastWorse:[...changed.values()].sort((a,b)=>a.ratio-b.ratio),
  contrastWithoutComparison:[...newSamples.values()].sort((a,b)=>a.ratio-b.ratio),
};
await writeFile(destination, JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({ views:after.views.length, colours:Object.fromEntries(allThemes.map(theme => [theme, measured[theme].size])),
  contrastWorse:result.contrastWorse.length, contrastWithoutComparison:result.contrastWithoutComparison.length, ...result.earlierUnobservedOrUnknown },null,2));
