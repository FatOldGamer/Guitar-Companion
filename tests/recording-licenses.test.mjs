import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import test from 'node:test';
import { NOTATION_INSTRUMENTS } from '../src/instruments.mjs';
import { matchingInstruments } from '../src/new-score-ui.mjs';
import { instrumentsWithoutRecording } from '../src/recording-coverage.mjs';
import { recordingLicenseList, RECORDING_BANKS } from '../src/recording-library.mjs';
import { recordingLicense } from '../src/recording-licenses.mjs';

test('every shipped bank has a verifiable source, distribution scope and required credit', async () => {
  const rows = recordingLicenseList();
  assert.deepEqual(new Set(rows.map(({ id }) => id)), new Set([...RECORDING_BANKS.map(({ id }) => id), 'ms-basic']));
  for (const { source, license } of rows) {
    assert.equal(new URL(source.url).protocol, 'https:');
    assert.equal(new URL(license.termsUrl).protocol, 'https:');
    assert.equal(license.redistributionAllowed, true);
    assert.ok(license.credit.trim() && license.redistribution.trim());
    await access(new URL(`../public/soundfonts/${source.licenseFile}`, import.meta.url));
  }
  assert.equal(rows.find(({ id }) => id === 'ms-basic').license.creditRequired, true);
  assert.equal(rows.find(({ id }) => id === 'trumpet-c').license.creditRequired, true);
  assert.equal(rows.find(({ id }) => id === 'trumpet-bb').license.scope, 'adapted-in-app');
});

test('unverified terms and missing mandatory attribution cannot be used for a bank', () => {
  assert.throws(() => recordingLicense({ name: 'Onbekend', license: 'Free download' }), /duidelijke toestemming/);
  assert.throws(
    () => recordingLicense({ name: 'Andere maker', license: 'Unrestricted project use' }),
    /duidelijke toestemming/,
  );
  assert.throws(() => recordingLicense({ name: 'Geen vermelding', license: 'CC-BY-4.0' }), /bronvermelding/);
});

test('the inventory lists the same missing recordings as the instrument chooser', () => {
  const missing = instrumentsWithoutRecording();
  assert.deepEqual(
    new Set(missing.map(({ id }) => id)),
    new Set(NOTATION_INSTRUMENTS.filter((row) => !row.recorded).map(({ id }) => id)),
  );
  assert.deepEqual(
    new Set(missing.map(({ id }) => id)),
    new Set(matchingInstruments({ withoutRecording: true }).map(({ id }) => id)),
  );
  for (const id of ['cornet-bb', 'mandolin', 'english-horn']) assert.ok(missing.find((row) => row.id === id).proposal);
  assert.deepEqual(
    matchingInstruments({ query: 'cornet', withoutRecording: true }).map(({ id }) => id),
    ['cornet-bb'],
  );
  assert.equal(matchingInstruments({ query: 'guitar banjo', withoutRecording: true }).length, 0);
});
