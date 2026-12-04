import { playbackPreset, instrumentPlaybackPreset } from '../instruments.mjs';
import { recordingBank } from '../recording-library.mjs';
import { recordingSelector, bindRecordingSelector } from '../recording-selector.mjs';
import { practiceMix, monitoredPracticeMix } from '../practice-mix.mjs';
import { practiceEqView, bindPracticeEq, practiceEqSummary } from '../practice-eq-ui.mjs';
import { PracticeSession, planPractice } from '../practice.mjs';
import { harmonyAuditionScore } from '../harmony-session.mjs';
import { partDisplayNames, partSymbol } from '../workspace-shell.mjs';
import { uiIcon } from '../ui-icons.mjs';

function recordingDetails(preset, escape) {
  const recording = recordingBank(preset);
  if (preset.generic) return '<p class="hint">Algemene klank uit MS Basic.</p>';
  if (!recording) return `<p class="hint">Voor ${escape(preset.label)} is geen opname beschikbaar.</p>`;
  const noteName = (midi) =>
    `${['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'][midi % 12]}${Math.floor(midi / 12) - 1}`;
  return recording?.source
    ? `<details class="inspector-section recording-details"><summary>Speelwijze en opname</summary><p>${escape(recording.excitation)}</p><p class="hint">${escape([recording.pitch !== 'unpitched' ? `Opnamebereik ${recording.range.map(noteName).join('–')}` : '', recording.source.name].filter(Boolean).join(' · '))}</p></details>`
    : '';
}

function sampleScore(preset, bank) {
  const unpitched = bank?.pitch === 'unpitched' || preset.isDrum;
  const pitch = unpitched
    ? (bank?.playbackKey ?? bank?.keys?.[0] ?? 38)
    : Math.min(bank?.range[1] ?? 127, Math.max(bank?.range[0] ?? 0, 60));
  const notes =
    preset.generic && unpitched
      ? [38, 42, 49, 81].map((midi, index) => ({ midi, beat: index * 0.5, duration: 0.5 }))
      : [{ midi: pitch, beat: 0, duration: 1.2 }];
  const score = harmonyAuditionScore(notes, { tempo: 100 });
  if (unpitched) Object.assign(score.parts[0], { instrument: 'drums', percussion: true, channel: 9 });
  return score;
}

function bindSamplePreview({ state, escape }, modal) {
  const samplePlayer = new PracticeSession(),
    sampleStatus = modal.querySelector('[data-sample-status]'),
    sampleButton = modal.querySelector('[data-sample-play]');
  const selectedPreset = () =>
    playbackPreset(modal.querySelector('[data-recording-selector] [name="instrumentPreset"]').value);
  let version = 0;
  const showSampleState = (playing, message = '', preset = selectedPreset()) => {
    const label = playing
      ? 'Luistervoorbeeld stoppen'
      : preset.generic
        ? 'Beluister de geselecteerde klank'
        : 'Beluister de geselecteerde opname';
    sampleButton.setAttribute('aria-pressed', String(playing));
    sampleButton.setAttribute('aria-label', label);
    sampleButton.title = label;
    sampleButton.disabled = state.playing || (!preset.generic && !recordingBank(preset));
    sampleButton.innerHTML = uiIcon(playing ? 'stop' : 'volume');
    sampleStatus.textContent = message;
  };
  showSampleState(false);
  bindRecordingSelector(modal, {
    onPresetChange: (id) => {
      version++;
      samplePlayer.stop();
      const preset = playbackPreset(id);
      showSampleState(false, '', preset);
      modal.querySelector('[data-sample-details]').innerHTML = recordingDetails(preset, escape);
    },
  });
  sampleButton.addEventListener('click', async () => {
    if (state.playing || sampleButton.disabled) return;
    const request = ++version;
    if (samplePlayer.active) {
      samplePlayer.stop();
      showSampleState(false);
      return;
    }
    const preset = selectedPreset(),
      bank = recordingBank(preset);
    const score = sampleScore(preset, bank);
    showSampleState(true, bank?.name ?? preset.label, preset);
    const finish = (message) => {
      if (version === request && modal.open) showSampleState(false, message, preset);
    };
    try {
      await samplePlayer.start(planPractice(score), {
        click: false,
        instrumentProgram: preset.id,
        onComplete: () => finish(''),
        onError: (error) => finish(error.message),
        onRecordingNotice: (unavailable) => {
          if (!unavailable.size) return;
          samplePlayer.stop();
          finish([...unavailable.values()][0]);
        },
      });
    } catch (error) {
      finish(error.message);
    }
  });
  return () => {
    version++;
    samplePlayer.stop();
  };
}

function mixerPractice(services, partId) {
  const { state } = services;
  return partId === state.partId ? state.practice : state.partStates[partId]?.practice;
}

function partMonitoring(services) {
  const { state } = services;
  return new Map(
    state.score.parts.map((part) => {
      const raw = practiceMix(mixerPractice(services, part.id)?.mix),
        solo = state.soloParts.has(part.id);
      const suppressed = !raw.muted && monitoredPracticeMix(raw, part.id, state.soloParts).muted;
      return [part.id, { muted: raw.muted, volume: raw.volume, solo, suppressed }];
    }),
  );
}

function mixerPreset(services, part) {
  const p = mixerPractice(services, part.id);
  return playbackPreset(p?.instrumentPreset ?? p?.instrumentProgram ?? instrumentPlaybackPreset(part));
}

const panLabel = (value) => (value === 0 ? 'Midden' : `${value < 0 ? 'Links' : 'Rechts'} ${Math.abs(value)}%`);
function mixRange(id, kind, label, value, min, max, shown) {
  return `<label class="mixer-slider"><span>${label}</span><input type="range" min="${min}" max="${max}" step="1" value="${value}" data-mix-id="${id}" data-mix-field="${kind}" aria-label="${label}" aria-valuetext="${shown}"><output>${shown}</output></label>`;
}

function mixerView(services) {
  const { action, escape, iconAction, state } = services;
  const monitor = partMonitoring(services);
  const names = partDisplayNames(state.score.parts);
  return state.score.parts
    .map((part, index) => {
      const id = escape(encodeURIComponent(part.id)),
        name = escape(names[index]),
        preset = mixerPreset(services, part);
      const bank = recordingBank(preset),
        kind = preset.generic ? 'generic' : bank ? 'recording' : 'unavailable';
      const sample = escape(bank?.name ?? (preset.generic ? preset.label : 'Geen opname'));
      const { volume, pan, muted } = practiceMix(mixerPractice(services, part.id)?.mix);
      const { solo, suppressed } = monitor.get(part.id);
      return `<section class="mixer-row" data-mixer-row="${id}" data-mixer-tone-kind="${kind}" ${muted || suppressed ? 'data-muted' : ''} ${part.id === state.partId ? 'data-active-part' : ''}>
      <div class="mixer-row-heading">${partSymbol(part)}<div><strong title="${name}">${name}</strong><small title="${sample}">${sample}</small></div>
        ${iconAction('mix-mute:' + id, `Dempen · ${names[index]}`, muted || suppressed ? 'mute' : 'volume', `aria-pressed="${muted}"`)}
        <button type="button" class="button" data-action="mix-solo:${id}" aria-pressed="${solo}" aria-label="Solo · ${name}" title="Solo · ${name}">S</button>
      </div>
      ${mixRange(id, 'volume', 'Volume', volume, 0, 200, `${volume}%`)}${mixRange(id, 'pan', 'Balans', pan, -100, 100, panLabel(pan))}
      <div class="c-mixer-bottom">${action('mix-properties:' + id, 'Klank', '', 'settings')}<small>${muted ? 'Gedempt' : suppressed ? 'Stil door solo' : solo ? 'Solo' : ''}</small></div>
    </section>`;
    })
    .join('');
}

function updatePartMix(services, partId, patch, { commit = true, label = 'Instrumentmix wijzigen' } = {}) {
  const { player, setDirty, state, syncHistoryControls, workspaceSnapshot } = services;
  const p = mixerPractice(services, partId);
  if (!p) return;
  p.mix = { ...practiceMix(p.mix), ...patch };
  player.changePartMix(partId, monitoredPracticeMix(p.mix, partId, state.soloParts));
  if (commit) {
    services.editHistory?.commit(workspaceSnapshot(), { label });
    setDirty(true);
    syncHistoryControls();
  }
}

function mixSliderChanged(services, control, commit) {
  const { $, state } = services;
  const { mixId, mixField: key } = control.dataset,
    value = control.valueAsNumber;
  if (!mixId || state.busy || !Number.isFinite(value) || !['volume', 'pan'].includes(key)) return;
  const shown = key === 'volume' ? `${value}%` : panLabel(value);
  const id = CSS.escape(mixId);
  for (const field of document.querySelectorAll(`[data-mix-id="${id}"][data-mix-field="${key}"]`)) {
    if (field !== control) field.value = value;
    field.nextElementSibling.textContent = shown;
    field.setAttribute('aria-valuetext', shown);
  }
  if (key === 'volume') {
    const tab = $(`[data-part-volume="${id}"]`);
    if (tab) tab.textContent = shown;
  }
  updatePartMix(
    services,
    decodeURIComponent(mixId),
    { [key]: value },
    { commit, label: key === 'volume' ? 'Partijvolume wijzigen' : 'Balans wijzigen' },
  );
}

async function partVolume(services, partId) {
  const { dialog, escape, state } = services;
  const index = state.score.parts.findIndex((row) => row.id === partId);
  if (index < 0) return;
  const { volume, pan } = practiceMix(mixerPractice(services, partId)?.mix),
    id = escape(encodeURIComponent(partId));
  const waiting = dialog({
    title: `Volume en balans · ${partDisplayNames(state.score.parts)[index]}`,
    body: `<div class="c-part-volume">${mixRange(id, 'volume', 'Volume', volume, 0, 200, `${volume}%`)}${mixRange(id, 'pan', 'Balans', pan, -100, 100, panLabel(pan))}</div>`,
    buttons: [['cancel', 'Gereed', true]],
  });
  const modal = document.querySelector('dialog.modal:last-of-type');
  modal?.addEventListener('input', (event) => {
    if (event.target.matches('[data-mix-field]')) mixSliderChanged(services, event.target, false);
  });
  modal?.addEventListener('change', (event) => {
    if (event.target.matches('[data-mix-field]')) mixSliderChanged(services, event.target, true);
  });
  await waiting;
}

async function mixerProperties(services, partId) {
  const { dialog, escape, player, render, state } = services;
  const index = state.score.parts.findIndex((row) => row.id === partId);
  if (index < 0) return;
  const part = state.score.parts[index];
  const current = mixerPreset(services, part),
    mix = practiceMix(mixerPractice(services, partId)?.mix);
  const waiting = dialog({
    title: `Klank · ${partDisplayNames(state.score.parts)[index]}`,
    body: `<div data-mixer-properties>${recordingSelector(current.id, { details: recordingDetails(current, escape) })}<div class="sample-preview"><button type="button" class="button icon-button" data-sample-play aria-label="Beluister de geselecteerde opname" title="Beluister opname" ${state.playing ? 'disabled' : ''}>${uiIcon('volume')}</button><span data-sample-status role="status"></span></div><details class="eq-disclosure" data-eq-disclosure><summary><span data-eq-miniature>${practiceEqSummary(mix)}</span>Equalizer</summary>${practiceEqView(mix)}</details></div>`,
    buttons: [
      ['cancel', 'Annuleren'],
      ['apply', 'Toepassen', true],
    ],
  });
  const modal = document.querySelector('dialog.modal:last-of-type');
  modal.classList.add('mixer-properties-modal');
  const stopSample = bindSamplePreview(services, modal);
  const session = player.active;
  const editor = bindPracticeEq(modal, mix, {
    onPreview: (patch) => {
      modal.querySelector('[data-eq-miniature]').innerHTML = practiceEqSummary({ ...mix, ...patch });
      if (session && player.active === session) player.changePartMix(partId, patch);
    },
  });
  const result = await waiting;
  stopSample();
  editor.dispose();
  const patch = editor.patch();
  const restorePreview = () => {
    if (session && player.active === session && Object.keys(patch).length) {
      player.changePartMix(partId, { eq: mix.eq, preampDb: mix.preampDb });
    }
  };
  if (!result || state.score.parts.find((row) => row.id === partId) !== part) {
    restorePreview();
    return;
  }
  const preset = playbackPreset(result.fields.get('instrumentPreset'));
  if (preset.id === current.id && !Object.keys(patch).length) return;
  if (preset.id !== current.id) {
    try {
      await player.changePartProgram(partId, preset.id);
    } catch (error) {
      restorePreview();
      throw error;
    }
    if (state.score.parts.find((row) => row.id === partId) !== part) return;
    const p = mixerPractice(services, partId);
    if (!p) return;
    p.instrumentPreset = preset.id;
    if (Number.isInteger(preset.program)) p.instrumentProgram = preset.program;
    if (partId === state.partId) delete services.practiceDraft.instrumentPreset;
  }
  updatePartMix(services, partId, patch);
  render();
}

export function createWorkspaceMixer(services) {
  return {
    mixerPractice: (partId) => mixerPractice(services, partId),
    partMonitoring: () => partMonitoring(services),
    mixerPreset: (part) => mixerPreset(services, part),
    mixerView: () => mixerView(services),
    updatePartMix: (partId, patch, options) => updatePartMix(services, partId, patch, options),
    mixSliderChanged: (control, commit) => mixSliderChanged(services, control, commit),
    partVolume: (partId) => partVolume(services, partId),
    mixerProperties: (partId) => mixerProperties(services, partId),
  };
}
