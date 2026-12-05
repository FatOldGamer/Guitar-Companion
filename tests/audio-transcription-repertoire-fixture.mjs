import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import midiPackage from '@tonejs/midi';
import { renderFixture, scoreTranscription } from './audio-transcription-fixture.mjs';
import { scoreTempoPoints, tempoAt, tempoBeatAtSeconds, tempoSeconds } from '../src/core/tempo.ts';

const { Midi } = midiPackage;
const execute = promisify(execFile);
const mp3 = 'proefmix.mp3';
const digest = (data) => createHash('sha256').update(data).digest('hex');

function timeline(leadSeconds, signatures, tempos, pickupBeats = 0) {
  let written = 0;
  const bars = signatures.map(([numerator, denominator], index) => {
    const meter = [numerator, denominator];
    const partial = index === 0 && pickupBeats > 0;
    const length = partial ? pickupBeats : numerator * 4 / denominator;
    const bar = { index, startBeat: written, length, meter, partial };
    written += length;
    return bar;
  });
  const points = bars.map(({ startBeat }, index) => ({ beat: startBeat, bpm: tempos[index] ?? tempos.at(-1) }));
  points.push({ beat: written, bpm: tempos[bars.length] ?? tempos.at(-1) });
  const integration = (bpm, slope, beats) => slope ? 60 * Math.log1p(slope * beats / bpm) / slope : 60 * beats / bpm;
  function secondsAt(beat) {
    let seconds = leadSeconds;
    for (let i = 0; i < points.length - 1; i++) {
      const { beat: start, bpm } = points[i];
      const next = points[i + 1];
      const span = Math.max(0, Math.min(next.beat, beat) - start);
      seconds += integration(bpm, (next.bpm - bpm) / (next.beat - start), span);
      if (span < next.beat - start) break;
    }
    return seconds + Math.max(0, beat - written) * 60 / points.at(-1).bpm;
  }
  function bpmAt(beat) {
    const index = points.findIndex((point) => point.beat > beat);
    if (index < 1) return points.at(-1).bpm;
    const { beat: start, bpm } = points[index - 1];
    const next = points[index];
    return bpm + (next.bpm - bpm) * (beat - start) / (next.beat - start);
  }
  const measures = bars.map((bar) => ({
    ...bar, startSeconds: secondsAt(bar.startBeat), endSeconds: secondsAt(bar.startBeat + bar.length),
    quarterBpm: bpmAt(bar.startBeat),
    beatSeconds: Array.from({ length: Math.ceil(bar.length * bar.meter[1] / 4) }, (_, index) =>
      secondsAt(bar.startBeat + index * 4 / bar.meter[1])),
  }));
  const firstDownbeatSeconds = measures.find((bar) => !bar.partial).startSeconds;
  return {
    secondsAt, bpmAt, points, written, measures,
    rhythm: {
      leadSeconds, pickupBeats, firstDownbeatSeconds, measures,
      tempoMarkers: points.map((point) => ({ ...point, seconds: secondsAt(point.beat) })),
    },
  };
}

function part(name, family, bank, program, peak, pan = 0, percussion = false) {
  return { name, family, bank, program, pan, peak, percussion, notes: [] };
}

function note(grid, target, midi, beat, duration, velocity) {
  const time = grid.secondsAt(beat);
  target.notes.push({ midi, beat, writtenDuration: duration, time, duration: grid.secondsAt(beat + duration) - time, velocity: Math.round(velocity) });
}

function rock() {
  const grid = timeline(0.21, [...Array(4).fill([7, 8]), ...Array(4).fill([4, 4]), ...Array(4).fill([7, 8])], [152]);
  const riff = [40, 43, 41, 46, 40, 48, 47, 42, 40, 45, 43, 40];
  const guitar = part('Elektrische gitaar · vervormd', 'guitar', 'electric-guitar-fsbs-distortion-1', 30, 0.39, -0.15);
  const bass = part('Elektrische bas · plectrum', 'bass', 'electric-bass-rbx-pick', 34, 0.30);
  const drums = part('Akoestisch drumstel', 'drums', 'acoustic-jazz-drum-kit', 0, 0.32, 0.08, true);
  grid.measures.forEach(({ index: bar, startBeat: start, length }) => {
    const base = riff[bar];
    const odd = length === 3.5;
    const groups = odd ? [0, 1.5, 2.5] : [0, 1, 2, 3];
    const pitches = [base, base + 3 - (bar % 3), base + (bar % 2 ? 1 : -2), base];
    groups.forEach((onset, i) => {
      const strength = i === 0 ? 111 : 97;
      const pitch = pitches[i];
      const gap = (groups[i + 1] ?? length) - onset;
      for (const [step, delay] of [[0, 0], [7, 0.012], [12, 0.026]]) {
        note(grid, guitar, pitch + step, start + onset + delay, gap * 0.49, strength - step / 3);
      }
      if (gap > 0.66) note(grid, guitar, pitch + (i % 2 ? 2 : 0), start + onset + gap - 0.26, 0.17, 91);
      const low = Math.max(28, pitch - 12);
      note(grid, bass, low, start + onset, gap * 0.52, strength - 11);
      if ((bar + i) % 3 !== 2) note(grid, bass, Math.min(42, low + (i % 2 ? 5 : 0)), start + onset + gap * 0.58, gap * 0.35, 83);
      note(grid, drums, 36, start + onset, 0.15, strength);
      if (i || bar % 2) note(grid, drums, 38, start + onset + 0.5, 0.14, 109 - i * 2);
    });
    for (let half = 0; half < length * 2; half++) {
      const at = half / 2;
      const velocity = groups.includes(at) ? 92 : 69;
      note(grid, drums, bar % 4 === 3 && half === length * 2 - 1 ? 46 : 42, start + at, 0.21, velocity);
    }
    if (!bar || bar === 4 || bar === 8) note(grid, drums, 49, start, 0.52, 104);
  });
  return { grid, parts: [guitar, bass, drums], description: 'Eigen rockproef met 7/8 in 3+2+2, een middenstuk in 4/4 en een terugkeer naar 7/8.' };
}

function rockSixEight() {
  const grid = timeline(0.21, Array(8).fill([6, 8]), [120]);
  const guitar = part('Elektrische gitaar · vervormd', 'guitar', 'electric-guitar-fsbs-distortion-1', 30, 0.30, -0.22);
  const bass = part('Elektrische bas · plectrum', 'bass', 'electric-bass-rbx-pick', 34, 0.33);
  const drums = part('Akoestisch drumstel', 'drums', 'acoustic-jazz-drum-kit', 0, 0.35, 0.08, true);
  grid.measures.forEach(({ index: bar, startBeat: start }) => {
    const root = [43, 40, 45, 47, 43, 40, 45, 43][bar];
    for (const [step, pitch] of [[0, root], [3, root + 2]]) {
      const at = start + step / 2;
      note(grid, drums, 36, at, 0.18, step === 0 ? 116 : 105);
      note(grid, bass, pitch - 12, at, 1.15, 97);
      for (const [interval, delay] of [[0, 0], [7, 0.012], [12, 0.025]]) {
        note(grid, guitar, pitch + interval, at + delay, 0.84, 106 - interval / 4);
      }
    }
    for (let step = 0; step < 6; step++) {
      note(grid, drums, 42, start + step / 2, 0.16, step % 3 === 0 ? 94 : 65);
    }
    note(grid, drums, 38, start + 1.5, 0.17, 114);
    if (bar === 0) note(grid, drums, 49, start, 0.54, 105);
  });
  return { grid, parts: [guitar, bass, drums], description: 'Eigen 6/8-proef met acht maten in 3+3, klemtonen op de eerste en vierde achtste en één openingsbekken.' };
}

function orchestral() {
  const grid = timeline(0.16, Array(11).fill([3, 4]), [102]);
  const violin = part('Viool', 'violin', 'violin', 40, 0.29, -0.21);
  const cello = part('Cello', 'cello', 'cello', 42, 0.32, 0.2);
  const horn = part('Hoorn in F', 'horn', 'french-horn-f', 60, 0.24, 0.13);
  const flute = part('Dwarsfluit', 'flute', 'flute-c', 73, 0.26, -0.09);
  const clarinet = part('Klarinet in Bes', 'clarinet', 'clarinet-bb', 71, 0.21, 0.07);
  const timpani = part('Pauken', 'timpani', 'timpani', 47, 0.22, 0.05);
  const triads = [[50, 57, 65], [48, 55, 64], [46, 53, 62], [45, 52, 61], [50, 57, 65], [43, 50, 58], [47, 54, 62], [48, 55, 64], [46, 53, 62], [45, 52, 61], [50, 57, 65]];
  grid.measures.forEach(({ index: bar, startBeat: start }) => {
    const [root, fifth, high] = triads[bar];
    const swell = [68, 70, 76, 80, 84, 79, 76, 83, 91, 87, 67][bar];
    [0, 0.75, 1.25, 2, 2.5].forEach((at, i) => note(grid, violin, [high + 12, fifth + 12, high + 12, root + 24, high + 12][(i + bar) % 5], start + at, [0.71, 0.43, 0.64, 0.47, 0.41][i], swell + i));
    [0, 1.5, 2.25].forEach((at, i) => note(grid, cello, [root, fifth, high - 12][(i + bar) % 3], start + at, [1.32, 0.68, 0.68][i], swell - 3 + i * 4));
    if (bar !== 2) [0.26, 1.8].forEach((at, i) => note(grid, horn, i ? high - 12 : root, start + at, i ? 1.02 : 1.35, swell - 5 + i * 6));
    if (bar > 0) [0.5, 1, 1.75, 2.27].forEach((at, i) => note(grid, flute, [high + 19, fifth + 24, root + 24, fifth + 24][(bar + i) % 4], start + at, i === 1 ? 0.62 : 0.41, swell - 8 + i * 2));
    if (bar % 4 !== 0) [0, 1, 1.5, 2.5].forEach((at, i) => note(grid, clarinet, [fifth + 12, high, root + 12, high + 12][(bar + i) % 4], start + at, [0.9, 0.43, 0.9, 0.41][i], swell - 7));
    if (bar % 3 === 0 || bar >= 7) [0, 2.15].forEach((at, i) => note(grid, timpani, i ? Math.max(fifth - 12, 38) : root, start + at, 0.55, swell + 8));
  });
  return { grid, parts: [violin, cello, horn, flute, clarinet, timpani], description: 'Eigen orkestfragment met verweven strijkers, hout- en koperblazers en gestemde pauken.' };
}

function solo() {
  const grid = timeline(0.31, Array(11).fill([3, 4]), [76, 78, 82, 88, 96, 105, 109, 102, 92, 81, 73, 72], 1);
  const violin = part('Soloviool', 'violin', 'violin', 40, 0.78);
  note(grid, violin, 69, 0, 0.84, 71);
  const phrases = [
    [[0,72,.72,100],[.75,74,.22,76],[1,76,.43,82],[1.5,77,.46,83],[2,79,.78,91]],
    [[0,81,.94,90],[1,79,.46,76],[1.5,77,.46,73],[2,76,.68,72]],
    [[0,74,.68,87],[.75,76,.22,72],[1,77,.47,78],[1.5,76,.44,73],[2,72,.9,86]],
    [[0,69,.89,82],[1,71,.44,68],[1.5,72,.44,70],[2,74,.86,84]],
    [[0,76,.68,105],[.75,79,.22,85],[1,81,.44,90],[1.5,84,.43,96],[2,86,.86,104]],
    [[0,88,.93,100],[1,87,.43,88],[1.5,86,.46,86],[2,84,.49,78],[2.5,81,.42,78]],
    [[0,79,.69,91],[.75,77,.22,75],[1,76,.46,77],[1.5,74,.46,74],[2,72,.89,81]],
    [[0,71,.85,82],[1,69,.47,67],[1.5,71,.43,68],[2,76,.83,81]],
    [[0,81,.9,100],[1,79,.44,82],[1.5,76,.45,79],[2,74,.42,72],[2.5,72,.47,72]],
    [[0,72,2.38,91]],
  ];
  phrases.forEach((measure, i) => measure.forEach(([at, pitch, length, velocity]) =>
    note(grid, violin, pitch, grid.measures[i + 1].startBeat + at, length, velocity)));
  return { grid, parts: [violin], description: 'Eigen soloviool met stilte vóór een opmaat, tien maten in 3/4, een geleidelijke versnelling en daarna vertraging.' };
}

function referenceMidi(parts, grid) {
  const midi = new Midi();
  midi.header.name = 'Bronpartijen van de eigen proefmix';
  const firstBpm = grid.points[0].bpm;
  const pickupTicks = Math.round(grid.rhythm.leadSeconds * firstBpm / 60 * midi.header.ppq);
  const tickAt = (quarterBeat) => pickupTicks + Math.round(quarterBeat * midi.header.ppq);
  midi.header.tempos = [{ ticks: 0, bpm: firstBpm }];
  if (grid.points.some(({ bpm }) => bpm !== firstBpm)) {
    for (let beat = 0; beat < grid.written; beat += 1 / 8) {
      midi.header.tempos.push({ ticks: tickAt(beat), bpm: grid.bpmAt(beat + 1 / 16) });
    }
  }
  midi.header.timeSignatures = [{ ticks: 0, timeSignature: grid.measures[0].meter }];
  for (const [index, bar] of grid.measures.entries()) {
    if (index && String(bar.meter) !== String(grid.measures[index - 1].meter)) {
      midi.header.timeSignatures.push({ ticks: tickAt(bar.startBeat), timeSignature: bar.meter });
    }
  }
  midi.header.update();
  for (const [index, part] of parts.entries()) {
    const track = midi.addTrack();
    track.name = part.name;
    track.channel = part.percussion ? 9 : index;
    track.instrument.number = part.program;
    for (const event of part.notes) track.addNote({ midi: event.midi, time: event.time, duration: event.duration, velocity: event.velocity / 127 });
  }
  return midi.toArray();
}

const recipes = { rock, 'rock-68': rockSixEight, orkest: orchestral, viool: solo };

async function make(kind, folder) {
  assert.ok(Object.hasOwn(recipes, kind));
  const { grid, parts, description } = recipes[kind]();
  for (const part of parts) part.notes.sort((a, b) => a.time - b.time || a.midi - b.midi);
  const reference = await renderFixture(folder, {
    parts,
    seconds: grid.measures.at(-1).endSeconds + (kind === 'viool' ? 1.15 : 0.7),
    metadata: { description, tempo: grid.points[0].bpm, timeSignature: grid.measures[0].meter, rhythm: grid.rhythm },
    midiBytes: referenceMidi(parts, grid),
  });
  await execute('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', path.join(folder, reference.mix),
    '-map_metadata', '-1', '-codec:a', 'libmp3lame', '-b:a', '192k', path.join(folder, mp3)], { windowsHide: true });
  reference.audio = { file: mp3, sha256: digest(await readFile(path.join(folder, mp3))), rate: '192 kb/s' };
  await writeFile(path.join(folder, 'verwacht.json'), JSON.stringify(reference, null, 2) + '\n');
  return { kind, file: path.join(folder, mp3), duration: reference.duration, sha256: reference.audio.sha256,
    downbeat: grid.rhythm.firstDownbeatSeconds, measures: grid.measures.length, notes: Object.fromEntries(parts.map((part) => [part.name, part.notes.length])) };
}

function timingErrors(expected, detected, tolerance = 0.080) {
  const remaining = new Set(detected);
  const values = [];
  for (const seconds of expected) {
    const nearest = [...remaining].reduce((best, at) => Math.abs(at - seconds) < Math.abs(best - seconds) ? at : best, Infinity);
    if (Math.abs(nearest - seconds) <= tolerance) {
      remaining.delete(nearest);
      values.push(Math.abs(nearest - seconds) * 1000);
    }
  }
  return { expected: expected.length, detected: detected.length, matched: values.length,
    meanErrorMs: values.length ? values.reduce((total, value) => total + value, 0) / values.length : null };
}

function compareRhythm(reference, detected) {
  const expected = reference.rhythm;
  const expectedDownbeats = expected.measures.filter(({ partial }) => !partial).map(({ startSeconds }) => startSeconds);
  const detectedDownbeats = detected.measures?.filter(({ partial }) => !partial).map(({ startSeconds }) => startSeconds) ?? detected.downbeatSeconds ?? [];
  const expectedBeats = expected.measures.flatMap(({ beatSeconds }) => beatSeconds);
  const detectedBeats = detected.measures?.flatMap(({ beatSeconds = [] }) => beatSeconds) ?? detected.beatSeconds ?? [];
  const firstDownbeatErrorMs = Number.isFinite(detected.firstDownbeatSeconds)
    ? (detected.firstDownbeatSeconds - expected.firstDownbeatSeconds) * 1000 : null;
  const checkMeters = (detected.measures ?? []).map(({ startSeconds, meter }) => {
    const counterpart = expected.measures.find((bar) => Math.abs(bar.startSeconds - startSeconds) <= 0.080);
    return { startSeconds, meter, expected: counterpart?.meter ?? null, correct: String(counterpart?.meter) === String(meter) };
  });
  return {
    firstDownbeatErrorMs,
    downbeats: timingErrors(expectedDownbeats, detectedDownbeats),
    beats: timingErrors(expectedBeats, detectedBeats),
    pickupExpected: expected.pickupBeats,
    pickupDetected: detected.pickupBeats ?? null,
    meters: checkMeters,
    ...(detected.tempoAtReferenceMarkers ? { tempoAtReferenceMarkers: detected.tempoAtReferenceMarkers } : {}),
  };
}

function fromProject({ score }, reference) {
  const points = scoreTempoPoints(score);
  const timeAt = (beat) => tempoSeconds(points, 0, beat);
  const firstSounding = score.parts.reduce((first, part) => part.notes.reduce((earlier, note) => Math.min(earlier, note.beat), first), Infinity);
  const firstDownbeatSeconds = score.origin?.firstDownbeatSeconds ?? null;
  const tolerance = 0.001;
  const measures = score.measures.map((bar) => {
    const startSeconds = timeAt(bar.start);
    const partial = firstDownbeatSeconds !== null && startSeconds < firstDownbeatSeconds - tolerance;
    const step = 4 / bar.denominator;
    const first = partial ? Math.max(bar.start, firstSounding) : bar.start;
    const beatSeconds = [];
    for (let beat = first; beat < bar.start + bar.length - 1e-6; beat += step) beatSeconds.push(timeAt(beat));
    return { startSeconds, meter: [bar.numerator, bar.denominator], partial, beatSeconds };
  });
  const firstFull = score.measures[measures.findIndex((bar) => !bar.partial)];
  return {
    measures, firstDownbeatSeconds,
    pickupBeats: firstFull && Number.isFinite(firstSounding) ? Math.max(0, firstFull.start - firstSounding) : null,
    tempoAtReferenceMarkers: reference.rhythm.tempoMarkers.map(({ seconds, bpm }) => ({
      seconds, expectedBpm: bpm,
      detectedBpm: tempoAt(points, tempoBeatAtSeconds(points, 0, seconds)),
    })),
  };
}

const [action, input, target, reportPath, rhythmPath] = process.argv.slice(2);
if (action === 'make' && target) console.log(JSON.stringify(await make(input, target), null, 2));
else if (action === 'score' && reportPath) {
  const [reference, transcription] = await Promise.all([readFile(input, 'utf8').then(JSON.parse), readFile(target)]);
  const report = scoreTranscription(reference, transcription);
  if (rhythmPath) {
    const rhythm = JSON.parse(await readFile(rhythmPath, 'utf8'));
    report.rhythm = compareRhythm(reference, rhythm.score ? fromProject(rhythm, reference) : rhythm);
  }
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
} else throw Error('Gebruik make <rock|rock-68|orkest|viool> <map> of score <verwacht.json> <herkend.mid> <uitvoer.json> [ritme.json|project.guitarist].');
