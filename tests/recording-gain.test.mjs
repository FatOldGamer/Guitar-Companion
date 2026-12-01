import test from 'node:test';
import assert from 'node:assert/strict';
import {RECORDING_BANKS,recordingBank} from '../src/recording-library.mjs';
import gainsDb from '../src/recording-gain.json' with {type:'json'};
import {recordingGain} from '../src/recording-gain.mjs';

test('every recorded bank has a positive, bounded playback calibration',()=>{
  assert.deepEqual(Object.keys(gainsDb).sort(),RECORDING_BANKS.map(bank=>bank.id).sort());
  for(const bank of RECORDING_BANKS){
    assert.ok(Number.isFinite(gainsDb[bank.id])&&Math.abs(gainsDb[bank.id])<32,bank.id);
    assert.equal(recordingGain(bank),10**(gainsDb[bank.id]/20),bank.id);
  }
  assert.equal(recordingGain(),1);
});

test('nylon calibration retains the 0.5.7 reference level across preset aliases',()=>{
  const recorded=recordingBank('gc:classical-nylon-guitar');
  const standard=recordingBank('0:0:24:0');
  assert.equal(recordingGain(recorded),10**(16/20));
  assert.equal(recordingGain(recorded),recordingGain(standard));
});
