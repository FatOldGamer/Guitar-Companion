'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { controls } = require('./audit-d9.cjs');
const { clickAt } = require('./audit-note-insertion.cjs');
const { installPlaybackCapture } = require('./multitrack-playback.cjs');

const scope = '#ensemble-sheet';
const bar = (measure) => `.ensemble-track-bar[data-measure="${measure}"]`;
const title = (measure) => `${scope} [data-ensemble-select-measure="${measure - 1}"]`;
const notice = '#notice.error.show';
const play = '#transport-play';
const stop = '#transport-stop';

async function openFile(c, name) {
  await clickAt(c, c.actions('d5-project-menu'));
  await clickAt(c, 'dialog[open] [value=open-project]');
  await c.until(`${c.get('.workspace-title h1')}?.textContent.trim()===${JSON.stringify(name)}`, `Project ${name} is geopend`);
  if (await c.read(`${c.get('#ensemble-view')}.hidden`)) await clickAt(c, c.actions('ensemble-view'));
  await c.until(`!${c.get('#ensemble-view')}.hidden && Boolean(${c.get(title(1))})`, 'De gezamenlijke partituur staat in beeld');
}

function preparePractice(practice) {
  Object.assign(practice, { countInBars: 0, click: true, loops: 1, loopLocked: false, mode: 'score', tempoPercent: 100 });
}

async function traceAudioClock(c) {
  await installPlaybackCapture(c.read);
  await c.read(`(() => {
    const RecorderContext = window.AudioContext;
    window.AudioContext = class extends RecorderContext {
      constructor(...args) {
        super(...args);
        window.gcSilenceClock = this;
        this.qaRun.clickGains = [];
      }
      createBufferSource() {
        const source = super.createBufferSource();
        const connect = source.connect.bind(source);
        source.connect = (destination, ...args) => {
          this.qaRun.clickGains.push(destination.gain?.value ?? null);
          return connect(destination, ...args);
        };
        return source;
      }
    };
  })()`);
}

async function prepareProjects(file, output) {
  const original = await fs.readFile(file);
  const project = JSON.parse(original);
  const { score } = project;
  assert.ok(score.parts.length > 1, 'De proef gebruikt meerdere herkende partijen.');
  assert.deepEqual(score.measures.slice(0, 2).map((measure) => [measure.numerator, measure.denominator]), [[6, 8], [6, 8]]);
  const lead = score.measures[0];
  assert.ok(lead.length > 0 && lead.length < 3, 'De eerste maat is de korte stille aanloop.');
  assert.ok(score.parts.every((part) => part.notes.every((note) => note.beat >= lead.length)));
  preparePractice(project.practice);
  for (const part of Object.values(project.partStates ?? {})) preparePractice(part.practice);
  const working = path.join(output, 'rock-6-8.guitarist');
  const silence = path.join(output, 'twee-lege-maten.guitarist');
  const synth = path.join(output, 'synth-lead.guitarist');
  const silent = {
    kind: 'guitarist-companion', version: 1, partId: 's1', settings: { notation: 'staff' }, practice: {},
    score: {
      title: 'Twee lege maten', tempo: 180, key: 'C', mode: 'major',
      measures: [0, 3].map((start) => ({ start, length: 3, numerator: 6, denominator: 8 })),
      parts: ['s1', 's2'].map((id) => ({ id, name: id, instrument: 'other', composed: true, notes: [], chords: [] })),
    },
  };
  preparePractice(silent.practice);
  const synthOnly = structuredClone(project);
  synthOnly.score.title = 'Synth lead apart';
  synthOnly.practice.click = false;
  for (const part of Object.values(synthOnly.partStates ?? {})) part.practice.click = false;
  await Promise.all([fs.writeFile(working, JSON.stringify(project)), fs.writeFile(silence, JSON.stringify(silent)),
    fs.writeFile(synth, JSON.stringify(synthOnly))]);
  return { original, title: score.title, working, silence, synth, parts: score.parts };
}

async function observePlayback(c) {
  return c.read(`(() => {
    const trace = window.gcSilentTrace = [];
    const sample = () => {
      if (window.gcSilentTrace !== trace || trace.length > 900) return;
      const line = ${c.get(`${scope} .score-playhead`)};
      if (line) {
        const measure = Number(line.parentNode.dataset.ensembleMeasure);
        const x = Number.parseFloat(line.style.transform.slice(11));
        const previous = trace.at(-1);
        if (previous?.measure !== measure || previous?.x !== x) trace.push({ measure, x, seconds: window.gcSilenceClock?.currentTime });
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
    return window.multitrackQa.runs.length;
  })()`);
}

async function audioResult(c, index) {
  return c.read(`(() => {
    const run = window.multitrackQa.runs[${index}];
    const notes = run.midi.filter(({kind,velocity}) => kind === 144 && velocity > 0);
    const firstNote = notes.reduce((earliest,event) => Math.min(earliest,event.time), Infinity);
    const [start, end] = [window.gcSilentTrace[0]?.seconds, window.gcSilentTrace.at(-1)?.seconds];
    let peak = 0, peakBeforeFirstNote = 0, samplesWhileCursor = 0;
    for (const {frame,data} of run.blocks) for (const [offset,sample] of data[5].entries()) {
      peak = Math.max(peak, Math.abs(sample));
      const time = (frame + offset) / run.rate;
      if (time >= start && time <= end) samplesWhileCursor++;
      if (time < firstNote - .025) peakBeforeFirstNote = Math.max(peakBeforeFirstNote, Math.abs(sample));
    }
    return { blocks: run.blocks.length, samplesWhileCursor, clicks:run.clicks, noteCount:notes.length, firstNote, peak,
      peakBeforeFirstNote, banks:run.banks, presets:run.presets, rendered:run.renderedNotes, clickGains:run.clickGains };
  })()`);
}

function verifyMovement(trace, measure) {
  const positions = trace.filter((row) => row.measure === measure).map(({ x }) => x);
  assert.ok(positions.length >= 2 && positions.at(-1) > positions[0] + 1, `De lijn beweegt naar rechts binnen maat ${measure}.`);
}

async function verifyIdle(c) {
  await c.until(`${c.get(stop)}.disabled`, 'Het afspelen is gestopt');
  assert.equal(await c.read(`Boolean(${c.get(notice)})`), false, 'De werkruimte toont geen foutmelding.');
  assert.equal(await c.read(`Boolean(${c.get('#app[inert]')})`), false, 'De werkruimte kan nog steeds worden bediend.');
}

async function silentRun(c, measures) {
  const run = await observePlayback(c);
  await clickAt(c, play);
  await c.until(`window.gcSilentTrace.some(row => row.measure === ${measures.at(-1)})`, 'De afspeellijn bereikt de lege maat');
  await verifyIdle(c);
  const trace = await c.read('window.gcSilentTrace');
  for (const measure of measures) verifyMovement(trace, measure);
  assert.deepEqual([...new Set(trace.map(({ measure }) => measure))], measures);
  const sound = await audioResult(c, run);
  assert.ok(sound.samplesWhileCursor > 0, 'De recorder heeft samples gemeten terwijl de afspeellijn bewoog.');
  assert.deepEqual(sound.clicks, [], 'De lege passage geeft geen metronoomklik.');
  assert.equal(sound.noteCount, 0);
  assert.equal(sound.peak, 0, 'Ook het gemeten gemengde signaal blijft nul.');
  return { trace, sound };
}

async function clearHighlight(c) {
  await c.key('Escape');
  const mark = `${scope} [aria-pressed="true"], ${scope} .ensemble-track-bar[data-selected]`;
  await c.until(`!${c.get(mark)}`, 'Escape haalt de selectie en markering weg');
}

async function playFrom(c, measure, reaching) {
  await clearHighlight(c);
  await c.until(`${c.get(play)}?.textContent.includes('Speel vanaf maat ${measure}')`, `De afspeelknop toont maat ${measure} als beginpunt`);
  const run = await observePlayback(c);
  await clickAt(c, play);
  await c.until(`window.gcSilentTrace.some(row => row.measure === ${reaching})`, `De afspeellijn bereikt maat ${reaching}`);
  await c.until(`multitrackQa.runs[${run}]?.blocks.some(block => block.data[5].some(sample => Math.abs(sample) > .0001))`, 'De recorder meet hoorbaar geluid na de aanloop');
  await c.until(`window.gcSilentTrace.some(row => row.measure === ${measure} && row.x > window.gcSilentTrace[0].x + 1)`, 'De lijn beweegt op de ingestelde startmaat');
  await clickAt(c, stop);
  await verifyIdle(c);
  const trace = await c.read('window.gcSilentTrace');
  assert.equal(trace[0].measure, measure, 'Escape laat het afspeelstartpunt staan.');
  verifyMovement(trace, measure);
  const sound = await audioResult(c, run);
  assert.ok(sound.noteCount > 0 && sound.peak > .0001, 'De echte herkende partijen spelen na de stilte.');
  return { trace, sound };
}

async function chooseEnsembleNote(c, measure, active) {
  const part = `${scope} .ensemble-track${active ? '[data-ensemble-active]' : ':not([data-ensemble-active])'}`;
  const note = `${part} ${bar(measure)} [data-note-id]`;
  await c.until(`Boolean(${c.get(note)})`, `De noten van maat ${measure} zijn zichtbaar`);
  const { partId, noteId } = await c.read(`(() => {
    const note = ${c.get(note)};
    return { partId: note.closest('[data-ensemble-part]').dataset.ensemblePart, noteId: note.dataset.noteId };
  })()`);
  await clickAt(c, note, [0.5, 0.3, 0.7]);
  const current = `${scope} .ensemble-track[data-ensemble-active][data-ensemble-part=${JSON.stringify(partId)}] [data-note-id=${JSON.stringify(noteId)}][aria-pressed="true"]`;
  await c.until(`Boolean(${c.get(current)})`, 'De aangeklikte noot wordt gemarkeerd in de gezamenlijke partituur');
}

async function boxSelectNotes(c, measure, partId) {
  const track = `${scope} .ensemble-track[data-ensemble-part=${JSON.stringify(partId)}]`;
  const staff = `${track} ${bar(measure)}`;
  const bounds = await c.read(`(() => {
    const bar = ${c.get(staff)};
    bar.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    const notes = [...bar.querySelectorAll('[data-note-id]')].slice(0, 3).map(note => note.getBoundingClientRect());
    const body = bar.getBoundingClientRect();
    const x = Math.max(body.left + 2, Math.min(...notes.map(rect => rect.left)) - 5);
    const y = Math.max(body.top + 2, Math.min(...notes.map(rect => rect.top)) - 5);
    const endX = Math.min(body.right - 2, Math.max(...notes.map(rect => rect.right)) + 5);
    const endY = Math.min(body.bottom - 2, Math.max(...notes.map(rect => rect.bottom)) + 5);
    return notes.length >= 2 ? { x, y, endX, endY } : null;
  })()`);
  assert.ok(bounds, 'De melodische partij bevat meerdere zichtbare noten.');
  const { x, y, endX, endY } = bounds;
  const send = (type, x, y, buttons) => c.wc.debugger.sendCommand('Input.dispatchMouseEvent', {
    type, x, y, buttons, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1,
  });
  await send('mousePressed', x, y, 1);
  await send('mouseMoved', endX, endY, 1);
  await send('mouseReleased', endX, endY, 0);
  const selected = `${track}[data-ensemble-active] [data-note-id][aria-pressed="true"]`;
  return c.until(`document.querySelectorAll(${JSON.stringify(selected)}).length >= 2 && document.querySelectorAll(${JSON.stringify(selected)}).length`,
    'Sleepselectie raakt meerdere noten van de betreffende partij');
}

async function verifySynthLead(c, parts) {
  const drumPart = parts.find((part) => part.instrument === 'drums');
  assert.ok(drumPart, 'De rockproef bevat een slagwerkpartij.');
  const muteDrums = c.actions(`mix-mute:${encodeURIComponent(drumPart.id)}`);
  await clickAt(c, muteDrums);
  await c.until(`${c.get(muteDrums)}?.getAttribute('aria-pressed')==='true'`, 'Slagwerk is gedempt');
  await clickAt(c, title(2));
  const result = await playFrom(c, 2, 2);
  assert.ok(result.sound.clickGains.length === result.sound.clicks.length && result.sound.clickGains.every((gain) => gain === 0),
    'De ingeplande metronoombronnen dragen door demping niets bij aan de synthmeting.');
  assert.ok(result.sound.banks.includes('square-lead-synth'),
    `De synthleadbank is daadwerkelijk geladen. Bankselectie: ${result.sound.banks}`);
  const patch = result.sound.presets.find(({ bankMSB, bankLSB, program }) => bankMSB === 111 && bankLSB === 0 && program === 80);
  assert.ok(patch, 'De synthesizer gebruikt het juiste programma uit de eigen opnamebank.');
  assert.ok(result.sound.rendered.some(({ midi, channel }) => midi < 40 && channel === patch.channel), 'De synthlead speelt ook de lage tonen.');
  const warning = await c.read(`${c.get('#notice')}?.textContent ?? ''`);
  assert.doesNotMatch(warning, /buiten.*(?:bereik|opname)|geen.*opname/i);
  return result;
}

async function runSilentPassage({ app, win, dialog, output }) {
  const c = controls(win, output);
  const flag = '--accept-silent-passage=';
  const file = process.argv.find((argument) => argument.startsWith(flag))?.slice(flag.length);
  const report = { status: 'running', version: app.getVersion(), packaged: app.isPackaged, visible: false };
  const originalOpen = dialog.showOpenDialog;
  try {
    assert.ok(path.isAbsolute(file ?? ''), 'Geef het opgeslagen 6/8-rockproject op.');
    const { original, title: rockTitle, working, silence, synth, parts } = await prepareProjects(file, output);
    let input = working;
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [input] });
    win.setContentSize(1424, 921);
    if (process.argv.includes('--visible-tool-windows')) win.show();
    report.visible = win.isVisible();
    c.wc.debugger.attach('1.3');
    await c.until(`Boolean(${c.get(play)})`, 'De werkruimte is geladen');
    await traceAudioClock(c);
    await openFile(c, rockTitle);
    await clickAt(c, `${scope} ${bar(1)}`);
    await c.until(`${c.get(title(1))}.getAttribute('aria-pressed')==='true'`, 'Een klik in de lege balk selecteert maat 1');
    report.selectedSilence = await silentRun(c, [1]);

    await clickAt(c, title(1));
    report.fromFirstAfterEscape = await playFrom(c, 1, 2);
    assert.ok(report.fromFirstAfterEscape.sound.clicks.every((time) => time >= report.fromFirstAfterEscape.sound.firstNote - .025));
    assert.equal(report.fromFirstAfterEscape.sound.peakBeforeFirstNote, 0);

    await clickAt(c, title(3));
    report.fromLaterAfterEscape = await playFrom(c, 3, 3);

    await chooseEnsembleNote(c, 2, true);
    report.fromActiveNoteAfterEscape = await playFrom(c, 2, 2);
    await chooseEnsembleNote(c, 3, false);
    report.fromOtherNoteAfterEscape = await playFrom(c, 3, 3);

    const boxSelected = await boxSelectNotes(c, 2, parts.find((part) => part.instrument !== 'drums').id);
    report.fromBoxAfterEscape = { selectedNotes: boxSelected, ...await playFrom(c, 2, 2) };

    input = silence;
    await openFile(c, 'Twee lege maten');
    report.fullSilence = await silentRun(c, [1, 2]);
    await c.screenshot('01-lege-maten');
    if (process.argv.includes('--silent-passage-synth')) {
      input = synth;
      await openFile(c, 'Synth lead apart');
      report.synthLead = await verifySynthLead(c, parts);
      await c.screenshot('02-synth-lead');
    }
    assert.deepEqual(await fs.readFile(file), original, 'De geteste bron bleef byte voor byte gelijk.');
    report.status = 'passed';
  } catch (error) {
    report.status = 'failed';
    report.error = error.stack || String(error);
    await c.screenshot('fout').catch(() => {});
  } finally {
    dialog.showOpenDialog = originalOpen;
    if (c.wc.debugger.isAttached()) c.wc.debugger.detach();
    await fs.writeFile(path.join(output, 'silent-passage.json'), JSON.stringify(report, null, 2) + '\n');
  }
  return report.status === 'passed' ? 0 : 1;
}

module.exports = { runSilentPassage };
