/* Three drum-family classifiers, evaluated at supplied onset times. Experimental only. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import midiPackage from '@tonejs/midi';

const { Midi } = midiPackage;
const folder = process.argv[2] ?? import.meta.dirname;
const nativeHome = process.argv[3] && path.resolve(process.argv[3]);
const nativeFolder = path.resolve(folder, 'native-test');
const SAMPLE_RATE = 16000;
const classes = ['kick', 'snare', 'hihat'];
const cutoffs = [75, 150, 300, 650, 1400, 3000, 6000];
const windows = [[-0.037, -0.003], [0, 0.024], [0.024, 0.062], [0.062, 0.115]];
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const nativeRequests = [];

async function verifiedFile(entry) {
  const file = path.resolve(folder, entry.local);
  const content = await readFile(file);
  if (hash(content) !== entry.sha256) throw Error(`De datasetcontrole faalde voor ${entry.local}.`);
  return { file, content };
}

function hitClass(midi) {
  if (midi === 36) return 0;
  if ([37, 38, 40].includes(midi)) return 1;
  if ([22, 26, 42, 44, 46].includes(midi)) return 2;
  return -1;
}

function annotatedAttacks(bytes) {
  const notes = new Midi(bytes).tracks.flatMap((track) => track.notes).sort((a, b) => a.time - b.time);
  const attacks = [];
  for (const note of notes) {
    let attack = attacks.at(-1);
    if (!attack || note.time - attack.time > 0.016) {
      attack = { time: note.time, labels: [0, 0, 0] };
      attacks.push(attack);
    }
    const category = hitClass(note.midi);
    if (category !== -1) attack.labels[category] = 1;
  }
  return attacks;
}

function nativeDrumClass(midi) {
  if ([35, 36].includes(midi)) return 0;
  if ([37, 38, 40].includes(midi)) return 1;
  if ([42, 44, 46].includes(midi)) return 2;
  return -1;
}

function energySums(pcm) {
  const filter = cutoffs.map((hz) => 1 - Math.exp((-2 * Math.PI * hz) / SAMPLE_RATE));
  const history = new Float64Array(filter.length);
  const frames = pcm.length >> 1;
  const squares = Array.from({ length: filter.length + 1 }, () => new Float64Array(frames + 1));
  for (let frame = 0; frame < frames; frame++) {
    const value = pcm.readInt16LE(2 * frame) / 32768;
    let prior = 0;
    for (let band = 0; band < filter.length; band++) {
      history[band] += filter[band] * (value - history[band]);
      squares[band][frame + 1] = squares[band][frame] + (history[band] - prior) ** 2;
      prior = history[band];
    }
    squares.at(-1)[frame + 1] = squares.at(-1)[frame] + (value - prior) ** 2;
  }
  return squares;
}

function drumFeatures(sums, seconds) {
  const frames = sums[0].length - 1;
  const at = (offset) => Math.min(frames, Math.max(0, Math.round((seconds + offset) * SAMPLE_RATE)));
  const powers = windows.map(([from, to]) => sums.map((band) => (band[at(to)] - band[at(from)]) / Math.max(1, at(to) - at(from))));
  const relative = powers.slice(1).flatMap((moment) => {
    const total = moment.reduce((sum, power) => sum + power, 0);
    return moment.map((power) => Math.log((power + 1e-10) / (total + 1e-8)));
  });
  const change = powers[1].map((current, band) => Math.log((current + 1e-8) / (powers[0][band] + 1e-8)));
  return [...relative, ...change];
}

async function examples(clip, encodeMp3) {
  const [{ file }, { content }] = await Promise.all([verifiedFile(clip.audio), verifiedFile(clip.midi)]);
  const ffmpeg = (args, options = {}) => execFileSync('ffmpeg', ['-nostdin', '-hide_banner', '-loglevel', 'error', ...args],
    { maxBuffer: 8 * 1024 * 1024, windowsHide: true, ...options });
  const rawArgs = ['-ac', '1', '-ar', String(SAMPLE_RATE), '-f', 's16le', 'pipe:1'];
  const mp3 = encodeMp3 ? ffmpeg(['-i', file, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '192k', '-f', 'mp3', 'pipe:1']) : null;
  const pcm = mp3 ? ffmpeg(['-f', 'mp3', '-i', 'pipe:0', ...rawArgs], { input: mp3 }) : ffmpeg(['-i', file, ...rawArgs]);
  // The pipe MP3 has no gapless seek header. Measure the decoded leading delay on each clip.
  const ref = mp3 ? ffmpeg(['-i', file, ...rawArgs]) : pcm;
  const delaySeconds = mp3 ? alignmentDelay(ref, pcm) / SAMPLE_RATE : 0;
  const sums = energySums(pcm);
  const clipId = path.basename(clip.audio.local, '.wav');
  if (mp3 && nativeHome) {
    const audio = path.join(nativeFolder, `${clipId}.wav`);
    ffmpeg(['-y', '-f', 'mp3', '-i', 'pipe:0', '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le', audio], { input: mp3 });
    nativeRequests.push({ id: clipId, audio });
  }
  return annotatedAttacks(content).map((attack) => ({
    ...attack, clipId, drummer: clip.drummer, alignedTime: attack.time + delaySeconds,
    features: drumFeatures(sums, attack.time + delaySeconds),
  }));
}

function alignmentDelay(reference, mp3) {
  const frames = reference.length >> 1;
  const anchor = Math.max(0, Math.min(frames - 4000, 5000));
  let best = { frames: 0, correlation: -Infinity };
  for (let offset = -24; offset <= 800; offset++) {
    let sum = 0;
    for (let frame = anchor + 32; frame < anchor + 3500; frame += 4) {
      sum += reference.readInt16LE(frame * 2) * mp3.readInt16LE((frame + offset) * 2);
    }
    if (sum > best.correlation) best = { frames: offset, correlation: sum };
  }
  return best.frames;
}

const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const mean = (values) => values.reduce((total, x) => total + x, 0) / values.length;

function fitNormalizer(rows) {
  return rows[0].features.map((_, index) => {
    const center = mean(rows.map(({ features }) => features[index]));
    const stdev = Math.sqrt(mean(rows.map(({ features }) => (features[index] - center) ** 2)));
    return { center, scale: Math.max(0.001, stdev) };
  });
}

function normalize(rows, factors) {
  return rows.map(({ features, ...row }) => ({
    ...row, features: [1, ...features.map((value, i) => (value - factors[i].center) / factors[i].scale)],
  }));
}

const predict = (weights, features) => sigmoid(weights.reduce((logit, value, i) => logit + value * features[i], 0));

function train(rows, category) {
  const weights = new Float64Array(rows[0].features.length);
  const positives = rows.filter(({ labels }) => labels[category]).length;
  if (!positives || positives === rows.length) throw Error(`Te weinig variatie voor ${classes[category]}.`);
  for (let step = 0; step < 260; step++) {
    const gradient = new Float64Array(weights.length);
    for (const { labels, features } of rows) {
      const expected = labels[category];
      const balance = expected ? rows.length / (2 * positives) : rows.length / (2 * (rows.length - positives));
      const error = balance * (predict(weights, features) - expected);
      for (let i = 0; i < gradient.length; i++) gradient[i] += error * features[i];
    }
    for (let i = 0; i < weights.length; i++) weights[i] -= 0.21 * (gradient[i] / rows.length + (i ? 0.008 * weights[i] : 0));
  }
  return Array.from(weights);
}

function evaluate(rows, classifier) {
  return Object.fromEntries(classes.map((key, index) => {
    const output = rows.map((row) => [row.labels[index], Number(classifier(row, index))]);
    const truePos = output.filter(([truth, predicted]) => truth && predicted).length;
    const expected = output.filter(([truth]) => truth).length;
    const detected = output.filter(([, predicted]) => predicted).length;
    return [key, { truePos, expected, detected, precision: truePos / Math.max(1, detected), recall: truePos / Math.max(1, expected),
      f1: 2 * truePos / Math.max(1, expected + detected) }];
  }));
}

async function nativeBenchmark(test) {
  const requests = path.join(nativeFolder, 'requests.json');
  await writeFile(requests, JSON.stringify({ requests: nativeRequests }));
  const start = performance.now();
  const log = execFileSync(path.join(nativeHome, 'audiocpp_cli.exe'), [
    '--family', 'dettato', '--model', path.join(nativeHome, 'dettato-f16.gguf'), '--task', 'midi',
    '--backend', 'best', '--threads', '6', '--request-sequence', requests, '--out-dir', nativeFolder,
  ], { cwd: nativeHome, windowsHide: true, timeout: 240_000, maxBuffer: 8 * 1024 * 1024 });
  await writeFile(path.join(nativeFolder, 'engine.log'), log);
  const notesByClip = new Map();
  for (const { id } of nativeRequests) {
    const midi = new Midi(await readFile(path.join(nativeFolder, `${id}.mid`)));
    const notes = midi.tracks.filter(({ channel }) => channel === 9).flatMap(({ notes }) => notes);
    notesByClip.set(id, notes.map(({ midi, time }) => ({ category: nativeDrumClass(midi), time })));
  }
  const toleranceSeconds = 0.025;
  const rowsByClip = Object.groupBy(test, ({ clipId }) => clipId);
  const found = new Map();
  for (const [id, notes] of notesByClip) {
    for (const { category, time } of notes) {
      if (category < 0) continue;
      let nearest, error = toleranceSeconds;
      for (const row of rowsByClip[id]) {
        const distance = Math.abs(time - row.alignedTime);
        if (distance < error) { nearest = row; error = distance; }
      }
      if (!nearest) continue;
      const labels = found.get(nearest) ?? new Set();
      labels.add(category);
      found.set(nearest, labels);
    }
  }
  const result = evaluate(test, (row, index) => found.get(row)?.has(index) ?? false);
  return { toleranceSeconds, wallMs: performance.now() - start, ...result, macroF1: score(result) };
}

const corpus = JSON.parse(await readFile(path.join(folder, 'corpus.json'), 'utf8'));
const groups = Object.groupBy(corpus.clips, (clip) => clip.split);
const samples = { train: [], test: [] };
if (nativeHome) await mkdir(nativeFolder, { recursive: true });
for (const split of ['train', 'test']) {
  for (const clip of groups[split]) samples[split].push(...await examples(clip, split === 'test'));
}
const normalizer = fitNormalizer(samples.train);
const training = normalize(samples.train, normalizer), test = normalize(samples.test, normalizer);
const weights = classes.map((_, index) => train(training, index));
const predictions = evaluate(test, (row, index) => predict(weights[index], row.features) >= 0.5);
const baseline = evaluate(test, () => true);
const score = (result) => mean(Object.values(result).map(({ f1 }) => f1));
const result = {
  test: 'Classification at ground-truth onset, grouped within 16 ms. Test audio MP3 192 kbit/s round trip, globally aligned.',
  license: corpus.license, source: corpus.source,
  train: { clips: groups.train.length, drummers: [...new Set(groups.train.map(({ drummer }) => drummer))], attacks: training.length },
  holdout: { clips: groups.test.length, drummers: [...new Set(groups.test.map(({ drummer }) => drummer))], attacks: test.length },
  predictions, macroF1: score(predictions), allLabelsBaseline: baseline, allLabelsBaselineMacroF1: score(baseline),
  byTestDrummer: Object.fromEntries(Object.entries(Object.groupBy(test, ({ drummer }) => drummer)).map(([drummer, rows]) =>
    [drummer, evaluate(rows, (row, index) => predict(weights[index], row.features) >= 0.5)])),
};
if (nativeHome) {
  await writeFile(path.join(folder, 'training-meting.json'), JSON.stringify(result, null, 2) + '\n');
  result.native = await nativeBenchmark(test);
}
await writeFile(path.join(folder, 'training-meting.json'), JSON.stringify(result, null, 2) + '\n');
await writeFile(path.join(folder, 'drum-label-model.json'), JSON.stringify({ classes, weights, normalizer, cutoffs, windows, sampleRate: SAMPLE_RATE }) + '\n');
console.log(JSON.stringify(result, null, 2));
