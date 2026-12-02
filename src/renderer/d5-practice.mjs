import { isTempoLadder, ladderPercent, tempoLadderSettings } from '../practice-tempo-ladder.mjs';
import { uiIcon } from '../ui-icons.mjs';

const tempoSteps = [50, 60, 70, 80, 90, 100];
const escape = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );

function tile(id, label, icon, { pressed, text = false, disabled = false } = {}) {
  const picture = icon === 'minus' ? '<span class="d5-work-minus" aria-hidden="true">−</span>' : uiIcon(icon);
  return `<button type="button" class="d5-work-tile${pressed === undefined ? '' : ' ui-choice'}" data-action="${id}" ${pressed === undefined ? '' : `aria-pressed="${pressed}"`} ${disabled ? 'disabled' : ''} title="${escape(label)}" aria-label="${escape(label)}">${picture}${text ? `<span>${escape(label)}</span>` : ''}</button>`;
}

function tempoReadout(base, percent) {
  return `${Number(((base * percent) / 100).toFixed(2))} van ${Number(base.toFixed(2))} BPM · ${percent}%`;
}

function cycleMessage({ loop, loops, percent, ladder, initial }) {
  const round = Math.max(1, loop);
  const next = ladderPercent(initial, ladder, round);
  const marker =
    loop > 0
      ? `Herhaling ${loop}${loops === null ? '' : ` van ${loops}`}`
      : loops === null
        ? 'Doorlopend herhalen'
        : `${loops} ${loops === 1 ? 'herhaling' : 'herhalingen'}`;
  const nextLabel = (loops === null || round < loops) && next > percent ? `Daarna naar ${next}%` : '';
  return { marker, nextLabel };
}

function loopStage(state, fields, focused) {
  const { firstMeasure: first, lastMeasure: last } = fields;
  const count = state.edited.score.measures.length;
  const label = first === last ? `Maat ${first}` : `Maten ${first}–${last}`;
  return `<div class="d5-practice-range">${uiIcon('loop')}<strong>${label}</strong>
    ${tile('d5-practice-range:-1', 'Lus een maat korter', 'minus', { disabled: first >= last })}
    ${tile('d5-practice-range:1', 'Lus een maat langer', 'plus', { disabled: last >= count })}
    ${tile('loop-lock', state.loopLocked ? 'Lus loslaten' : 'Lus vastzetten', 'lock', { pressed: state.loopLocked === true })}
    ${tile('d5-practice-focus', focused ? 'Paneel tonen' : 'Focusweergave', 'view', { pressed: focused, text: true })}
  </div>`;
}

function ladderPanel(ladder) {
  return `<section class="d5-work-block"><h2 class="ui-section-title">Automatisch opvoeren</h2><div class="d5-ladder-controls">
    <button class="d5-ladder-switch" type="button" role="switch" aria-checked="${ladder.enabled}" aria-label="Automatisch opvoeren" data-action="d5-practice-ladder"><span></span></button>
    <span>+${ladder.step}% na ${ladder.every} ${ladder.every === 1 ? 'ronde' : 'rondes'}</span>
    ${tile('d5-practice-step:-1', 'Kleinere stap', 'minus', { disabled: !ladder.enabled || ladder.step <= 1 })}
    ${tile('d5-practice-step:1', 'Grotere stap', 'plus', { disabled: !ladder.enabled || ladder.step >= 25 })}
  </div>${ladder.enabled ? `<div class="d5-ladder-frequency"><span>Opvoeren na</span><div class="d5-preset-row" aria-label="Rondes per tempowissel">${[1, 2, 4, 8].map((every) => `<button class="d5-work-preset ui-choice" type="button" data-action="d5-practice-every:${every}" aria-pressed="${ladder.every === every}">${every}×</button>`).join('')}</div></div>` : ''}</section>`;
}

function accompaniment(fields, state) {
  const onlyBackers = state.score.parts.length > 1;
  const mute = `mix-mute:${escape(encodeURIComponent(state.partId))}`;
  return `<section class="d5-work-block"><h2 class="ui-section-title">Meespelen</h2><div class="d5-work-buttons">
    ${tile('d5-practice-mic', 'Meeluisteren', 'microphone', { pressed: fields.listen === true, disabled: state.playing })}
    ${tile('tempo-click', 'Metronoom', 'metronome', { pressed: fields.click === true })}
    ${tile('tempo-countin', 'Eerst één maat aftellen', 'countdown', { pressed: (fields.countInBars ?? 0) > 0 })}
    ${onlyBackers ? tile(mute, 'Alleen achtergrond horen', 'volume', { pressed: fields.mix?.muted === true }) : ''}
    </div><small data-d5-practice-mic-status role="status">${escape(state.practiceMicStatus)}</small></section>`;
}

function updateLadder(services, change) {
  const { state, stop, commit } = services;
  const current = tempoLadderSettings(state.practice.tempoLadder);
  const next = { ...current, ...change(current) };
  if (!isTempoLadder(next) || JSON.stringify(current) === JSON.stringify(next)) return;
  if (state.playing) stop();
  state.practice.tempoLadder = next;
  commit('Tempotrap wijzigen');
}

function changeLoopLength({ state, selectRange, stop, commit }, delta) {
  if (![-1, 1].includes(delta)) return;
  const { firstMeasure: first, lastMeasure: last } = state.practice;
  const end = Math.min(state.edited.score.measures.length, Math.max(first, last + delta));
  if (end === last) return;
  if (state.playing) stop();
  state.loopLocked = true;
  state.practice.loopLocked = true;
  selectRange(first, end);
  commit('Oefenbereik wijzigen');
}

function renderPracticeStage(state, fields, focused, value) {
  return `<section class="d5-practice-stage" aria-label="Oefenbereik" data-screen-only>
    ${loopStage(state, fields, focused)}
    <div class="d5-practice-progress"><strong data-d5-practice-round>${value.marker}</strong>
      <progress value="${value.loop}" max="${value.loops ?? 1}" data-d5-practice-meter ${value.loops === null ? 'hidden' : ''} aria-label="Herhalingen"></progress>
      <span data-d5-practice-next>${value.nextLabel}</span></div></section>`;
}

function renderPracticePanel({ state, readFields, mixerView, practicePanel, tempoPanel }, value) {
  const fields = readFields();
  const ladder = tempoLadderSettings(fields.tempoLadder);
  return `<div class="d5-work-panel d5-practice-panel" data-screen-only>
    <section class="d5-work-block"><h2 class="ui-section-title">Tempo</h2><div class="d5-tempo-presets" role="group" aria-label="Tempo in procenten">${tempoSteps.map((percent) => `<button class="d5-work-preset ui-choice" data-action="tempo-percent:${percent}" type="button" aria-pressed="${(fields.tempoPercent ?? 100) === percent}" aria-label="${percent}%">${percent}%</button>`).join('')}</div>
    <output data-d5-practice-tempo>${value.readout}</output></section>
    ${ladderPanel(ladder)}${accompaniment(fields, state)}
    <section class="d5-work-block"><h2 class="ui-section-title">Mixer</h2><div class="d5-practice-mixer">${mixerView()}</div></section>
    <details class="d5-work-details"><summary>Bereik en herhalingen</summary>${practicePanel()}</details>
    <details class="d5-work-details"><summary>Tempoverloop en metronoom</summary>${tempoPanel()}</details>
  </div>`;
}

function paintPracticeProgress(value) {
  for (const [selector, text] of [
    ['[data-d5-practice-round]', value.marker],
    ['[data-d5-practice-next]', value.nextLabel],
    ['[data-d5-practice-tempo]', value.readout],
  ]) {
    const field = document.querySelector(selector);
    if (field) field.textContent = text;
  }
  const meter = document.querySelector('[data-d5-practice-meter]');
  if (meter) meter.value = value.loop;
}

export function createD5Practice(services) {
  const { state, readFields, readDestination, openingTempo, render, setMic } = services;
  let focused = false;
  let frame = null;

  function summary() {
    const fields = readFields();
    const initial = fields.tempoPercent ?? 100;
    const ladder = tempoLadderSettings(fields.tempoLadder);
    const loops = readDestination().loops;
    const loop = frame?.loop || 0;
    const percent = frame?.tempoPercent ?? initial;
    const { marker, nextLabel } = cycleMessage({ loop, loops, percent, ladder, initial });
    return { loop, loops, marker, nextLabel, readout: tempoReadout(openingTempo(fields), percent) };
  }

  function syncFrame(next) {
    const changed = frame?.loop !== next?.loop || frame?.tempoPercent !== next?.tempoPercent;
    frame = next;
    if (!changed || !document.querySelector('.d5-practice-stage, .d5-practice-panel')) return;
    paintPracticeProgress(summary());
  }

  function syncMic() {
    const status = document.querySelector('[data-d5-practice-mic-status]');
    if (status) status.textContent = state.practiceMicStatus ?? '';
    const toggle = document.querySelector('[data-action="d5-practice-mic"]');
    if (toggle) {
      toggle.setAttribute('aria-pressed', String(readFields().listen === true));
      toggle.disabled = state.playing;
    }
  }

  return {
    stage: () => renderPracticeStage(state, readFields(), focused, summary()),
    panel: () => renderPracticePanel(services, summary()),
    syncFrame,
    syncMic,
    get focused() {
      return focused;
    },
    routes: [
      {
        ids: ['d5-practice-focus'],
        run: () => {
          focused = !focused;
          render();
        },
      },
      { ids: ['d5-practice-ladder'], run: () => updateLadder(services, (current) => ({ enabled: !current.enabled })) },
      {
        ids: ['d5-practice-mic'],
        run: () => {
          if (!state.playing) {
            setMic(!readFields().listen);
            render();
          }
        },
      },
      {
        prefixes: ['d5-practice-step:'],
        run: (name) =>
          updateLadder(services, (current) => ({
            step: Math.min(25, Math.max(1, current.step + Number(name.split(':')[1]))),
          })),
      },
      {
        prefixes: ['d5-practice-every:'],
        run: (name) => updateLadder(services, () => ({ every: Number(name.split(':')[1]) })),
      },
      { prefixes: ['d5-practice-range:'], run: (name) => changeLoopLength(services, Number(name.split(':')[1])) },
    ],
  };
}
