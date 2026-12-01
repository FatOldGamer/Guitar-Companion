import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gradePractice, planPractice, PracticeSession, practiceHarmonyAt, practicePosition } from '../src/practice.mjs';
import { createPracticeRoundClock } from '../src/practice-tempo-ladder.mjs';
import { parseProject, projectBytes } from '../src/project.mjs';
import { createD5Practice } from '../src/renderer/d5-practice.mjs';
import { createD5Output } from '../src/renderer/d5-output.mjs';

const song = {
  title: 'Ronde op de tel',
  tempo: 120,
  key: 'C',
  measures: [{ start: 0, length: 4, numerator: 4, denominator: 4 }],
  parts: [
    {
      id: 'g',
      name: 'Gitaar',
      instrument: 'guitar',
      program: 24,
      notes: [0, 1, 2, 3].map((beat) => ({ beat, duration: 0.5, midi: 64 })),
      chords: [
        { beat: 0, symbol: 'C' },
        { beat: 2, symbol: 'F' },
      ],
    },
  ],
};
const ladder = { enabled: true, every: 1, step: 10, limit: 80 };
const makePlan = (loops = 4) =>
  planPractice(song, { firstMeasure: 1, lastMeasure: 1, tempoPercent: 60, tempoLadder: ladder, loops, countInBars: 1 });
const near = (actual, expected, tolerance = 1e-8) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);

test('tempo ladder keeps visual positions, harmony and microphone assessment on the changing round clock', () => {
  const plan = makePlan(),
    clock = createPracticeRoundClock(plan);
  const lengths = [60, 70, 80, 80].map((percent) => 200 / percent);
  const total = lengths.reduce((sum, value) => sum + value, 0);
  near(plan.duration, total);
  for (const [index, length] of lengths.entries()) {
    const time = clock.timeForRound(index, plan.cycleDuration * 0.5);
    const progress = practicePosition(plan, time, clock);
    assert.equal(progress.loop, index + 1);
    assert.equal(progress.tempoPercent, [60, 70, 80, 80][index]);
    near(progress.beat, 2);
    near(progress.bpm, 1.2 * progress.tempoPercent);
    near(clock.timeForRound(index + 1) - clock.timeForRound(index), length);
    assert.equal(practiceHarmonyAt(plan, time + 1e-6).current, 'F');
  }
  const onsets = lengths.flatMap((_, round) =>
    plan.cues.map((cue) => ({ time: clock.timeForRound(round, cue.time), confidence: 1, midi: cue.midi })),
  );
  const grade = gradePractice(plan, onsets);
  assert.equal(grade.matched, 16);
  assert.equal(grade.results.at(-1).loop, 4);
  const infinite = makePlan(null),
    endless = createPracticeRoundClock(infinite);
  assert.equal(infinite.duration, Infinity);
  assert.equal(practicePosition(infinite, endless.timeForRound(9999) + 0.1).tempoPercent, 80);
});

test('one audio session schedules every click and note together as rounds accelerate', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  const clicks = [],
    notes = [],
    contexts = [];
  class ClockContext {
    constructor() {
      this.currentTime = 0;
      this.sampleRate = 48000;
      this.state = 'suspended';
      this.destination = {};
      contexts.push(this);
    }
    async resume() {
      this.state = 'running';
    }
    async close() {
      this.state = 'closed';
    }
    createGain() {
      return { gain: { value: 0 }, connect() {}, disconnect() {} };
    }
    createBuffer(_channels, length) {
      const data = new Float32Array(length);
      return {
        getChannelData() {
          return data;
        },
      };
    }
    createBufferSource() {
      return {
        start(time) {
          clicks.push(time);
        },
        stop() {},
        connect() {},
        disconnect() {},
      };
    }
  }
  const session = new PracticeSession({
    instrumentFactory: async () => ({
      schedule(_note, onset, _duration, end, scale) {
        notes.push({ onset, end, scale });
      },
      stop() {},
    }),
  });
  const errors = [];
  try {
    Object.defineProperty(globalThis, 'AudioContext', { value: ClockContext, configurable: true });
    const plan = makePlan(),
      clock = createPracticeRoundClock(plan);
    assert.equal(await session.start(plan, { onError: (error) => errors.push(error) }), true);
    const context = contexts[0];
    for (let time = 0.1; time < plan.duration + plan.countInDuration + 2; time += 0.1) {
      context.currentTime = time;
      session.active?.update();
    }
    assert.deepEqual(errors, []);
    assert.equal(contexts.length, 1);
    assert.equal(notes.length, 16);
    assert.equal(clicks.length, 20);
    for (const [index, note] of notes.entries()) {
      const round = Math.floor(index / 4);
      near(note.onset, clicks[index + 4], 1 / 48000);
      near(note.onset - notes[0].onset, clock.timeForRound(round, plan.notes[index % 4].time), 1 / 48000);
      near(note.end - note.onset, plan.notes[index % 4].duration * note.scale, 1 / 48000);
    }
    assert.equal(context.state, 'closed');
  } finally {
    session.stop();
    if (descriptor) Object.defineProperty(globalThis, 'AudioContext', descriptor);
    else delete globalThis.AudioContext;
  }
});

test('save and reload preserve the chosen paper size, theory layer and rehearsal settings', () => {
  const options = { paperSize: 'letter', printTheory: true, orientation: 'landscape' };
  const setting = { tempoPercent: 60, tempoLadder: ladder };
  const recovered = parseProject(projectBytes(song, 'g', options, setting));
  assert.deepEqual(recovered.settings, options);
  assert.deepEqual(recovered.practice, setting);
  assert.throws(() => parseProject(projectBytes(song, 'g', { paperSize: 'poster' }, setting)), /blad|instelling/i);
  assert.throws(
    () => parseProject(projectBytes(song, 'g', options, { tempoLadder: { ...ladder, every: 0 } })),
    /oefeninstelling/i,
  );
});

test('the practice workplace changes tempo ladder and locked range through registered actions', () => {
  const practice = { firstMeasure: 1, lastMeasure: 1, tempoPercent: 60, loops: 4 };
  const state = {
    score: song,
    edited: { score: { ...song, measures: [song.measures[0], { ...song.measures[0], start: 4 }] } },
    practice,
    partId: 'g',
  };
  const committed = [];
  const workplace = createD5Practice({
    state,
    readFields: () => practice,
    readDestination: () => practice,
    openingTempo: () => 120,
    mixerView: () => '<section>Gitaar</section>',
    practicePanel: () => '<form id="practice-form"></form>',
    tempoPanel: () => '',
    selectRange: (firstMeasure, lastMeasure) => Object.assign(practice, { firstMeasure, lastMeasure }),
    render() {},
    commit: (label) => committed.push(label),
  });
  const run = (name) =>
    workplace.routes
      .find((item) => item.ids?.includes(name) || item.prefixes?.some((prefix) => name.startsWith(prefix)))
      .run(name);
  assert.match(workplace.panel(), /72 van 120 BPM/);
  for (const percent of [50, 60, 70, 80, 90, 100]) {
    assert.match(
      workplace.panel(),
      new RegExp(`data-action="tempo-percent:${percent}"[^>]+aria-label="${percent}%">${percent}%</button>`),
    );
  }
  assert.equal((workplace.panel().match(/id="practice-form"/g) ?? []).length, 1);
  run('d5-practice-ladder');
  run('d5-practice-every:2');
  run('d5-practice-range:1');
  assert.deepEqual(practice.tempoLadder, { enabled: true, step: 5, every: 2, limit: 100 });
  assert.equal(practice.lastMeasure, 2);
  assert.equal(practice.loopLocked, true);
  assert.match(workplace.stage(), /Maten 1–2/);
  assert.equal(committed.length, 3);
});

test('the output workplace updates the real layout and invokes the native export routes', () => {
  const state = {
    settings: { notation: 'both', showChords: true, sheetStyle: 'standard', fitPages: 0 },
    edited: { part: song.parts[0] },
    exports: [],
    page: 1,
  };
  const output = createD5Output({
    state,
    readPages: () => [{
      dataset: { paperSize: 'letter' },
      parentElement: { classList: { contains: (name) => name === 'landscape' } },
      querySelectorAll: () => [],
    }],
    setOptions: (patch, options) => {
      assert.deepEqual(options, { layoutOnly: true });
      Object.assign(state.settings, patch);
    },
    openPage() {},
    exports: () => '',
  });
  const run = (name) =>
    output.routes
      .find((item) => item.ids?.includes(name) || item.prefixes?.some((prefix) => name.startsWith(prefix)))
      .run(name);
  run('d5-output-paper:letter');
  run('d5-output-fit');
  run('d5-output-style:chords');
  run('d5-output-theory');
  assert.deepEqual(state.settings, {
    notation: 'chords',
    showChords: true,
    sheetStyle: 'standard',
    fitPages: 1,
    paperSize: 'letter',
    printTheory: true,
  });
  assert.match(output.panel(), /data-action="d5-output-paper:letter" aria-pressed="true"/);
  assert.match(output.panel(), /data-action="export-dialog:pdf"/);
  assert.match(output.stage(), /aria-current="page"/);
  assert.match(output.stage(), /class="d5-page-thumbnail" data-paper-letter data-paper-landscape/);
});
