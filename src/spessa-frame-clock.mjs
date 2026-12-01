/**
 * Render a Web Audio quantum, placing scheduled MIDI messages on the nearest
 * output sample. Spessa dispatches its MIDI queue at the start of process().
 * Splitting at message times keeps that behavior without rounding attacks up
 * to the next quantum. Its output offset applies to both the mix and channels.
 *
 * This function is bundled into the pinned Spessa worklet by the build script.
 */
export function renderSpessaQuantum(synth, outputs, channels, frame, rate, limitMix) {
  const [left, right] = outputs[0];
  const length = left.length;
  let offset = 0;
  while (offset < length) {
    const absoluteFrame = frame + offset;
    const time = absoluteFrame / rate;
    synth.currentTime = time;
    let end = length;
    for (const event of synth.eventQueue) {
      const eventFrame = Math.round(event.time * rate);
      if (eventFrame > absoluteFrame) {
        end = Math.min(end, eventFrame - frame);
        break;
      }
      // A fractional event rounded down to this frame is already due.
      if (event.time > time) event.time = time;
    }
    synth.process(left, right, offset, end - offset, channels);
    offset = end;
  }
  limitMix?.(outputs[0]);
}
