import { writtenMeasureRests } from './measure-rhythm.mjs';

export const xmlShift = (distance, direction = 'forward') => distance > 0
  ? `<${direction}><duration>${distance}</duration></${direction}>`
  : '';

/** Use cursor movement for unoccupied time and complete note elements for written rests. */
export function writeXmlMeasureVoices(contents, bar, index, fragments, partId, { tick, writeRest, writeNotes }) {
  const length = bar.endTick - bar.startTick;
  const rests = writtenMeasureRests(bar, partId, index).map(rest => {
    const start = tick(rest.beat), end = Math.min(bar.endTick, Math.max(start + 1, tick(rest.beat + rest.duration)));
    return { start, end, lane: { staff: rest.staff, voice: rest.voice }, rest };
  });
  const laneKey = ({ lane }) => `${lane.staff}:${lane.voice}`;
  const voices = [...Map.groupBy([...fragments, ...rests], laneKey).values()];
  if (!voices.length) contents.push(xmlShift(length));
  for (const [voiceIndex, events] of voices.entries()) {
    let cursor = 0;
    for (const event of events.toSorted((a, b) => a.start - b.start)) {
      const start = Math.max(event.start, bar.startTick), end = Math.min(event.end, bar.endTick);
      const offset = start - bar.startTick;
      contents.push(offset < cursor ? xmlShift(cursor - offset, 'backup') : xmlShift(offset - cursor));
      if (event.rest) contents.push(writeRest(event.rest, end - start, end - start === length));
      else writeNotes(event, start, end);
      cursor = end - bar.startTick;
    }
    contents.push(voiceIndex < voices.length - 1 ? xmlShift(cursor, 'backup') : xmlShift(length - cursor));
  }
}
