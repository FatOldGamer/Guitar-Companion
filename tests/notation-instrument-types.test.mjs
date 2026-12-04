import assert from 'node:assert/strict';
import test from 'node:test';
import { scoreToXml } from '../src/export.mjs';
import {
  INSTRUMENTS, NOTATION_INSTRUMENTS, createInstrumentPart, instrumentDefinition, instrumentPlaybackPreset,
  instrumentTypeForPart, notationInstrument, notationInstrumentFromName, playbackPreset,
} from '../src/instruments.mjs';
import { parseProject, projectBytes } from '../src/project.mjs';
import { recordingBank } from '../src/recording-library.mjs';
import { parseMusicXml } from '../src/sources.mjs';
import { scoreInWrittenPitch } from '../src/written-part.mjs';

const scoreWith = (part) => ({ title: 'Instrumentproef', tempo: 100, key: 'C',
  measures: [{ start: 0, length: 4, numerator: 4, denominator: 4 }], parts: [part] });
const node = (midi) => ({ beat: 0, duration: 1, midi });
const asXml = (score) => new TextDecoder().decode(scoreToXml(score));
const writtenNote = '<note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>';
const unpitchedNote = '<note><unpitched><display-step>A</display-step><display-octave>5</display-octave></unpitched><duration>1</duration><type>quarter</type></note>';
function musicXml(description, notation = writtenNote) {
  return `<score-partwise version="4.0"><part-list><score-part id="P1">${description}</score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>${notation}</measure></part></score-partwise>`;
}

test('notation choices retain GM programs while exact instruments can select a different tuning, clef or recording', () => {
  assert.equal(INSTRUMENTS.length, 128);
  assert.equal(new Set(NOTATION_INSTRUMENTS.map(({ id }) => id)).size, NOTATION_INSTRUMENTS.length);
  const uke = createInstrumentPart({ id: 'u', instrumentType: 'ukulele-tenor' });
  const nylon = createInstrumentPart({ id: 'g', instrumentType: 'gm:24' });
  assert.equal(uke.program, nylon.program);
  assert.deepEqual(uke.tuning, [67, 60, 64, 69]);
  assert.equal(instrumentDefinition(uke).guitarCapable, false);
  assert.equal(instrumentDefinition(uke).tabCapable, true);
  assert.equal(instrumentDefinition(nylon).guitarCapable, true);
  assert.equal(instrumentPlaybackPreset(uke), 'gc:ukulele-tenor');
  assert.equal(instrumentPlaybackPreset(nylon), 'gc:classical-nylon-guitar');
  assert.equal(createInstrumentPart({ id: 'v', instrumentType: 'gm:41' }).clef, 'alto');
  const ganjo = createInstrumentPart({ id: 'gb', instrumentType: 'guitar-banjo-sx' });
  assert.equal(ganjo.program, 105);
  assert.equal(ganjo.tuning.length, 6);
  assert.equal(instrumentDefinition(ganjo).writtenOctaveShift, 12);
  assert.equal(instrumentPlaybackPreset(ganjo), 'gc:guitar-banjo-sx');
  assert.equal(instrumentPlaybackPreset({ instrumentType: 'gm:32' }), 'gc:double-bass-pizzicato');
  assert.equal(instrumentTypeForPart({ name: 'Oud project', program: 43 }).id, 'gm:43');
});

test('specific missing sounds do not masquerade as another recording with the same GM program', () => {
  const type = notationInstrument('highland-bagpipe');
  assert.equal(type.program, 109);
  assert.equal(type.recorded, false);
  assert.equal(instrumentPlaybackPreset({ instrumentType: type.id }), 'gc:highland-bagpipe');
  assert.equal(recordingBank(playbackPreset('gc:highland-bagpipe')), undefined);
  assert.equal(recordingBank(playbackPreset('gc:bagpipe-g')).id, 'bagpipe-g');
  assert.equal(notationInstrumentFromName('Doedelzak in G').id, 'bagpipe-g');
  assert.equal(notationInstrumentFromName('Highland bagpipe').id, 'highland-bagpipe');
});

test('MusicXML uses exact names and standard sound tags even when several variants share a program', async () => {
  const bassFlute = await parseMusicXml(musicXml(
    '<part-name>Basfluit</part-name><score-instrument id="I1"><instrument-name>Flute</instrument-name></score-instrument><midi-instrument id="I1"><midi-program>74</midi-program></midi-instrument>',
  ));
  assert.equal(bassFlute.parts[0].instrumentType, 'bass-flute-c');
  assert.equal(bassFlute.parts[0].notes[0].midi, 60);
  assert.equal(bassFlute.parts[0].writtenOctaveShift, 0);
  assert.equal(instrumentPlaybackPreset(bassFlute.parts[0]), 'gc:bass-flute-c');
  const alto = await parseMusicXml(musicXml(
    '<part-name>Woodwind 1</part-name><score-instrument id="I1"><instrument-name>External sampler</instrument-name><instrument-sound>wind.flutes.flute.alto</instrument-sound></score-instrument><midi-instrument id="I1"><midi-program>1</midi-program></midi-instrument>',
  ));
  assert.equal(alto.parts[0].instrumentType, 'alto-flute-g');
  assert.equal(alto.parts[0].program, 73);
  assert.equal(alto.parts[0].notationTransposition, undefined);
  assert.equal(alto.parts[0].notes[0].midi, 60, 'Instrument names without a written transpose cannot change sounding source pitches');
  const keyed = await parseMusicXml(musicXml(
    '<part-name>Trompet C</part-name><score-instrument id="I1"><instrument-name>Trumpet</instrument-name></score-instrument><midi-instrument id="I1"><midi-program>57</midi-program></midi-instrument>',
  ));
  assert.equal(keyed.parts[0].instrumentType, 'trumpet-c');
});

test('a named triangle with unpitched notation but no MIDI map uses its exact original GM percussion identity', async () => {
  const raw = await parseMusicXml(musicXml('<part-name>Driehoek</part-name><score-instrument id="I1"><instrument-name>Triangle</instrument-name><instrument-sound>metal.triangle</instrument-sound></score-instrument>', unpitchedNote));
  const part = raw.parts[0];
  assert.deepEqual([part.instrumentType, part.program, part.defaultDrumPitch, part.percussion, part.channel],
    ['triangle', 0, 81, true, 9]);
  assert.equal(part.notes[0].midi, 81);
  assert.equal(part.notes[0].displayStep, 'A');
  assert.equal(part.notes[0].percussionKeyUnknown, undefined);
  assert.match(asXml(raw), /<midi-channel>10<\/midi-channel><midi-program>1<\/midi-program><midi-unpitched>82/);
  const reopened = await parseMusicXml(asXml(raw));
  assert.equal(reopened.parts[0].instrumentType, 'triangle');
  assert.equal(reopened.parts[0].notes[0].midi, 81);
});

test('written F/G and low B-flat/E-flat parts roundtrip exact model, octave and concert pitch', async () => {
  for (const [instrumentType, sounding, offset, writtenClass] of [
    ['french-horn-f', 53, -7, 'F'],
    ['alto-flute-g', 55, -5, 'G'],
    ['bass-clarinet-bb', 46, -14, 'Bb'],
    ['baritone-sax-eb', 39, -21, 'Eb'],
  ]) {
    const part = createInstrumentPart({ id: 'i', name: 'Mijn partij', instrumentType, notes: [node(sounding)] });
    const score = scoreWith(part), xml = asXml(score), desired = scoreInWrittenPitch(score).parts[0].notes[0];
    assert.equal(desired.midi, sounding - offset, writtenClass);
    const writtenOctave = offset <= -12 ? /<octave-change>-1<\/octave-change>/ : /<step>C<\/step>/;
    assert.match(xml, writtenOctave);
    const restored = await parseMusicXml(xml), active = restored.parts[0];
    assert.equal(active.name, 'Mijn partij');
    assert.equal(active.instrumentType, instrumentType);
    assert.equal(active.notationTransposition, part.notationTransposition);
    assert.equal(active.notes[0].midi, sounding);
    assert.equal(scoreInWrittenPitch(restored).parts[0].notes[0].midi, 60);
    const project = parseProject(projectBytes(score, part.id, {}));
    assert.equal(project.score.parts[0].instrumentType, instrumentType);
  }
});
