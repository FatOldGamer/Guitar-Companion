import { writeFile } from 'node:fs/promises';
import ToneMidi from '@tonejs/midi';
import { rhythmForAudioScore, rhythmForViolinScore } from '../src/core/audio-rhythm.ts';
import { rockMeterMap, estimateRockTempo } from '../src/core/audio-rock-meter.ts';
import { importMusic } from '../src/sources.mjs';
const { Midi } = ToneMidi;
const createScore = (notes) => ({ title: 'Probe', tempo: 120, measures: [], parts: [{ id: 'm', name: 'Viool', program: 40, instrument: 'other', notes, chords: [] }] });
const notes = [{ beat: 0.02, duration: 0.04, midi: 60 }, { beat: 0.11, duration: 0.05, midi: 60 }, { beat: 1 / 3, duration: 1 / 3, midi: 62 }, { beat: 2 / 3, duration: 1 / 3, midi: 64 }];
const quantization = rhythmForAudioScore(createScore(notes), 120).parts[0].notes;
const heardSixEight = (openingCrash) => {
  const output = [];
  for (let bar = 0; bar < 12; bar++) {
    const base = 0.12 + bar * 1.5;
    for (let index = 0; index < 6; index++) {
      output.push({ seconds: base + index * 0.25, midi: 42, percussion: true });
      if (index === 0 || index === 3) output.push({ seconds: base + index * 0.25, midi: 36, percussion: true });
      if (index === 4) output.push({ seconds: base + index * 0.25, midi: 38, percussion: true });
    }
  }
  if (openingCrash) output.push({ seconds: 0.12, midi: 49, percussion: true });
  return output;
};
const midi = new Midi();
midi.header.setTempo(120);
const track = midi.addTrack();
track.instrument.number = 26;
track.addNote({ midi: 60, time: 0.14, duration: 0.1 });
track.addNote({ midi: 62, time: 1199, duration: 0.15 });
let formatLimit;
try {
  const score = await importMusic({ name: 'mock.mp3', bytes: new Uint8Array([0]) }, { transcribeAudio: async () => ({ name: 'mock.mid', bytes: midi.toArray(), settings: { tempo: 300, numerator: 7, denominator: 8, profile: 'rock' } }) });
  formatLimit = { bars: score.measures.length };
} catch(error) { formatLimit = error.message; }
const contamination = createScore([{ beat: 0.25, duration: 0.25, midi: 66 }]);
contamination.parts.push({ id: 'left', name: 'Trompet', program: 56, instrument: 'other', notes: [{ beat: 0.75,duration: 0.25,midi: 49 }], chords: [] });
const soloNotes = rhythmForViolinScore(contamination, { numerator: 3, denominator: 4, tempo: 120 }).parts[0].notes;
const result = {
  quantization: { expected: notes, output: quantization },
  compoundMeter: { expected: [6, 8], marked: rockMeterMap(heardSixEight(true), 120), noOpeningCrash: rockMeterMap(heardSixEight(false), 120), fittedTempo: estimateRockTempo(heardSixEight(true), 90) },
  formatLimit: { audioLengthSecs: 1199.15, bpm: 300, meter: [7, 8], outcome: formatLimit },
  soloContamination: { originalParts: contamination.parts.map(({name})=>name), violinPitches: soloNotes.map(({midi})=>midi) },
};
await writeFile(new URL('./mp3-audit-music-probes.json', import.meta.url), JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
