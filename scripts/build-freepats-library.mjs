import assert from 'node:assert/strict';
import { buildOpenInstruments } from './build-versilian-library.mjs';
import { freePatsInstruments } from './lib/freepats-instruments.mjs';

const requested = new Set(process.argv.slice(2));
const selected = requested.size
  ? freePatsInstruments.filter(({ instrument }) => requested.delete(instrument.id))
  : freePatsInstruments;
assert.deepEqual([...requested], [], 'Onbekende FreePats-instrumenten');

for (const { instrument, source } of selected) {
  await buildOpenInstruments([instrument], source);
}
