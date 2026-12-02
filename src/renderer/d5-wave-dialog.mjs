import { outputFileTitle } from '../output-dialog.mjs';
import { renderPracticeWave } from '../wave-export.mjs';

function downloadWave(bytes, title) {
  const file = new Blob([bytes], { type: 'audio/wav' });
  const url = URL.createObjectURL(file),
    download = document.createElement('a');
  download.href = url;
  download.download = `${title}.wav`;
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
  return { name: download.download };
}

function waveStatus(progress, message, value) {
  progress.value = value.percent ?? 0;
  message.textContent =
    value.phase === 'load'
      ? `Klanken laden · ${value.completed} van ${value.total}`
      : `Geluid opnemen · ${value.percent}%`;
}

function durationLabel(duration) {
  const seconds = Math.ceil(duration);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function waveDialogMarkup() {
  return `<form>
    <header class="score-export-head ui-panel-head"><h2 id="d5-wave-title">WAV exporteren</h2><button type="button" class="button" data-wave-cancel aria-label="Sluiten">×</button></header>
    <div class="d5-wave-options">
      <label data-wave-range hidden>Bereik <select name="range"><option value="all">Hele stuk</option><option value="selection">Geselecteerde passage</option></select></label>
      <p data-wave-length></p>
      <label><input type="checkbox" name="click"> Metronoom opnemen</label>
      <progress max="100" value="0" aria-label="Voortgang geluidsopname" hidden></progress>
      <p role="status" data-wave-status></p>
    </div>
    <footer class="score-export-footer"><div class="ui-dialog-foot"><button type="button" class="button" data-wave-cancel>Annuleren</button><button type="submit" class="button primary">Opnemen en exporteren</button></div></footer>
  </form>`;
}

async function saveWave(bytes, title, api) {
  const name = outputFileTitle(title, 'Mix');
  return api ? api.save({ kind: 'wav', title: name, bytes }) : downloadWave(bytes, name);
}

function bindDismissal(modal, { close, writing }) {
  function quit() {
    if (!writing()) modal.close();
  }
  modal.querySelectorAll('[data-wave-cancel]').forEach((button) => button.addEventListener('click', quit));
  modal.addEventListener('cancel', (event) => {
    event.preventDefault();
    quit();
  });
  modal.addEventListener(
    'close',
    () => {
      close();
      modal.remove();
    },
    { once: true },
  );
}

function updateRange(modal, prepare, report) {
  const submit = modal.querySelector('[type=submit]');
  submit.textContent = 'Opnemen en exporteren';
  try {
    const selection = prepare(modal.querySelector('select').value);
    modal.querySelector('[data-wave-length]').textContent =
      `Opname duurt ongeveer ${durationLabel(selection.plan.duration)}. Instrumenten volgen de huidige mix.`;
    submit.disabled = false;
    report('');
    return selection;
  } catch (error) {
    submit.disabled = true;
    report(error.message, true);
    return null;
  }
}

function wireWaveDialog(modal, { title, wav, api, onWavSaved, stop, hasSelection }) {
  const form = modal.querySelector('form'),
    { range, click } = form.elements;
  const status = modal.querySelector('[data-wave-status]'),
    progress = form.querySelector('progress');
  const submit = form.querySelector('[type=submit]');
  modal.querySelector('[data-wave-range]').hidden = !hasSelection;
  let controller,
    writing = false,
    disposed = false;
  let selection, recorded;
  const setStatus = (text, error = false) => {
    status.textContent = text;
    status.setAttribute('role', error ? 'alert' : 'status');
  };
  function showDuration() {
    recorded = null;
    selection = updateRange(modal, wav, setStatus);
  }
  bindDismissal(modal, {
    close: () => {
      disposed = true;
      controller?.abort();
    },
    writing: () => writing,
  });
  range.addEventListener('change', showDuration);
  click.addEventListener('change', showDuration);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (controller || !selection) return;
    submit.disabled = click.disabled = range.disabled = true;
    progress.hidden = false;
    progress.value = 0;
    controller = new globalThis.AbortController();
    try {
      if (!recorded) {
        setStatus('Geluid voorbereiden…');
        stop?.();
        let skipped;
        const bytes = await renderPracticeWave({
          ...selection,
          click: click.checked,
          signal: controller.signal,
          onProgress: (value) => waveStatus(progress, status, value),
          onRangeNotice: (outside) => {
            skipped = outside;
          },
        });
        recorded = { bytes, skipped };
      }
      if (disposed || !modal.open || controller.signal.aborted) return;
      writing = true;
      setStatus('Kies een locatie voor de WAV.');
      const file = await saveWave(recorded.bytes, title, api);
      if (file?.canceled) {
        submit.textContent = 'WAV opslaan';
        setStatus('Opslaan geannuleerd.');
        return;
      }
      modal.close();
      onWavSaved?.(file, recorded.skipped);
    } catch (error) {
      if (!disposed && !controller.signal.aborted) setStatus(error.message, true);
    } finally {
      writing = false;
      controller = null;
      submit.disabled = click.disabled = range.disabled = false;
    }
  });
  showDuration();
}

export function openWaveDialog(services) {
  const existing = document.querySelector('#d5-wave-dialog[open]');
  if (existing) {
    existing.querySelector('button').focus();
    return;
  }
  const modal = document.createElement('dialog');
  modal.id = 'd5-wave-dialog';
  modal.className = 'modal d5-wave-dialog';
  modal.setAttribute('aria-labelledby', 'd5-wave-title');
  modal.innerHTML = waveDialogMarkup();
  wireWaveDialog(modal, services);
  document.body.append(modal);
  modal.showModal();
}
