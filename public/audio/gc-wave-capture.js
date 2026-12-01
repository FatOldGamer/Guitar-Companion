/* global AudioWorkletProcessor, currentFrame, registerProcessor */

// Capture the dry transport output at the shared Web Audio frame clock.
class GuitaristWaveCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.start = Infinity;
    this.end = Infinity;
    this.chunk = new Int16Array(8192);
    this.used = 0;
    this.port.onmessage = ({ data: { start, end } }) => {
      this.start = start;
      this.end = end;
      if (currentFrame > start) this.port.postMessage({ late: true });
    };
  }

  flush(done) {
    const pcm = this.used === this.chunk.length ? this.chunk : this.chunk.slice(0, this.used);
    this.port.postMessage({ pcm, done }, [pcm.buffer]);
    this.chunk = new Int16Array(8192);
    this.used = 0;
  }

  process(inputs, outputs) {
    const blockSize = outputs[0][0].length;
    if (currentFrame + blockSize <= this.start) return true;
    const [left, right = left] = inputs[0] ?? [];
    const begin = Math.max(0, this.start - currentFrame);
    const end = Math.min(blockSize, this.end - currentFrame);
    for (let frame = begin; frame < end; frame++) {
      this.chunk[this.used++] = toInt16(left?.[frame]);
      this.chunk[this.used++] = toInt16(right?.[frame]);
      if (this.used === this.chunk.length) this.flush(false);
    }
    if (currentFrame + blockSize < this.end) return true;
    this.flush(true);
    return false;
  }
}

function toInt16(input = 0) {
  return Math.round(Math.max(-1, Math.min(1, input)) * (input < 0 ? 32768 : 32767));
}

registerProcessor('gc-wave-capture', GuitaristWaveCapture);
