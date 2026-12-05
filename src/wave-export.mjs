import { PracticeSession } from './practice.mjs';

const HEADER_BYTES = 44;
const BYTES_PER_FRAME = 4;
const MAX_BYTES = 64 * 1024 * 1024;
const formatLimit = 'De WAV zou groter zijn dan 64 MB. Exporteer een kortere passage of gebruik MIDI.';

export function createWaveFile(sampleRate, frames, limit = MAX_BYTES) {
  const dataLength = frames * BYTES_PER_FRAME;
  if (!Number.isSafeInteger(frames) || frames < 1 || dataLength + HEADER_BYTES > limit) {
    throw Error(formatLimit);
  }
  const bytes = new Uint8Array(HEADER_BYTES + dataLength), view = new DataView(bytes.buffer);
  const fourCC = (offset, tag) => bytes.set([...tag].map(char => char.charCodeAt(0)), offset);
  fourCC(0, 'RIFF');
  view.setUint32(4, bytes.length - 8, true);
  fourCC(8, 'WAVE');
  fourCC(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * BYTES_PER_FRAME, true);
  view.setUint16(32, BYTES_PER_FRAME, true);
  view.setUint16(34, 16, true);
  fourCC(36, 'data');
  view.setUint32(40, dataLength, true);
  let written = 0;
  return {
    bytes,
    append(pcm) {
      if (written + pcm.byteLength > dataLength) throw Error('De WAV-opname bevat meer audiogegevens dan verwacht.');
      for (let index = 0; index < pcm.length; index++) view.setInt16(HEADER_BYTES + written + 2 * index, pcm[index], true);
      written += pcm.byteLength;
      return written / dataLength;
    },
    get finished() { return written === dataLength; },
  };
}

function createCapture({ duration, onProgress, onError }) {
  let node, sampleRate, wave, finished = false, previousProgress = -1;
  return {
    async connect(context) {
      sampleRate = context.sampleRate;
      if (duration * sampleRate * BYTES_PER_FRAME + HEADER_BYTES > MAX_BYTES) throw Error(formatLimit);
      await context.audioWorklet.addModule(new URL('audio/gc-wave-capture.js', document.baseURI).href);
      node = new AudioWorkletNode(context, 'gc-wave-capture', {
        numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 2, channelCountMode: 'explicit',
      });
      node.connect(context.destination);
      node.onprocessorerror = () => onError(Error('De audio-opname is onverwacht gestopt.'));
      node.port.onmessage = ({ data: { pcm, done, late, incomplete } }) => {
        try {
          if (late) throw Error('De audio-opname kon niet op tijd starten. Probeer opnieuw.');
          if (incomplete) throw Error('De audio-opname is onderbroken. Probeer opnieuw.');
          const progress = wave.append(pcm);
          const percent = Math.floor(progress * 100);
          if (percent !== previousProgress) onProgress?.({ phase: 'capture', percent });
          previousProgress = percent;
          if (done && !wave.finished) throw Error('De WAV-opname eindigde te vroeg.');
          finished = done;
        } catch (error) { onError(error); }
      };
      return node;
    },
    start(firstTime, lastTime) {
      const start = Math.round(firstTime * sampleRate), end = Math.round(lastTime * sampleRate);
      wave = createWaveFile(sampleRate, end - start);
      node.port.postMessage({ start, end });
    },
    get finished() { return finished; },
    get bytes() { return wave.bytes; },
  };
}

/** Capture one finite configured performance through the existing sampler and mixer. */
export async function renderPracticeWave({
  plan, instrumentProgram, mix, click = false, signal, onProgress, onRangeNotice,
}) {
  if (!Number.isFinite(plan.duration) || plan.duration <= 0) throw Error('Kies een stuk met een eindige speelduur voor WAV.');
  signal?.throwIfAborted();
  const session = new PracticeSession();
  return new Promise((resolve, reject) => {
    let completed = false;
    const cleanup = () => {
      completed = true;
      signal?.removeEventListener('abort', abort);
      session.stop();
    };
    const fail = error => {
      if (completed) return;
      cleanup();
      reject(error);
    };
    const abort = () => fail(signal.reason);
    const capture = createCapture({ duration: plan.duration, onProgress, onError: fail });
    const finish = () => {
      if (completed) return;
      cleanup();
      resolve(capture.bytes);
    };
    signal?.addEventListener('abort', abort, { once: true });
    session.start(plan, {
      click, instrumentProgram, mix, capture, onRangeNotice,
      onLoadProgress: progress => onProgress?.({ phase: 'load', ...progress }),
      onComplete: finish, onError: fail,
    }).then(ready => {
      if (!ready && !completed) fail(Error('De audio-opname kon niet worden gestart.'));
    }).catch(fail);
  });
}
