/* global AudioWorkletProcessor, currentFrame, registerProcessor */

// Capture the dry transport output at the shared Web Audio frame clock.
class GuitaristWaveCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.nextFrame = Infinity;
    this.end = Infinity;
    this.finished = false;
    this.chunk = new Int16Array(8192);
    this.used = 0;
    this.port.onmessage = ({ data: { start, end } }) => {
      this.nextFrame = start;
      this.end = end;
      if (currentFrame > start) {
        this.finished = true;
        this.port.postMessage({ late: true });
      }
    };
  }

  flush(done) {
    const pcm = this.used === this.chunk.length ? this.chunk : this.chunk.slice(0, this.used);
    this.port.postMessage({ pcm, done }, [pcm.buffer]);
    this.chunk = new Int16Array(8192);
    this.used = 0;
  }

  process(inputs, outputs) {
    if (this.finished) return false;
    const blockSize = outputs[0][0].length;
    if (currentFrame + blockSize <= this.nextFrame) return true;
    if (currentFrame > this.nextFrame) {
      this.finished = true;
      this.port.postMessage({ incomplete: true });
      return false;
    }
    const [left, right = left] = inputs[0] ?? [];
    const begin = this.nextFrame - currentFrame;
    const stop = Math.min(currentFrame + blockSize, this.end);
    const end = stop - currentFrame;
    for (let frame = begin; frame < end; frame++) {
      this.chunk[this.used++] = toInt16(left?.[frame]);
      this.chunk[this.used++] = toInt16(right?.[frame]);
      if (this.used === this.chunk.length) this.flush(false);
    }
    this.nextFrame = stop;
    if (this.nextFrame < this.end) return true;
    this.finished = true;
    this.flush(true);
    return false;
  }
}

function toInt16(input = 0) {
  return Math.round(Math.max(-1, Math.min(1, input)) * (input < 0 ? 32768 : 32767));
}

registerProcessor('gc-wave-capture', GuitaristWaveCapture);
