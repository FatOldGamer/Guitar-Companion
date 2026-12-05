export { measureRhythmStatus, meterDuration } from './core/measure-rhythm.ts';

const EPS = 1e-7;
export const restFields = ['sourceRests', 'rhythmRests'];
export const partRest = (rest, partId) => !rest.partId || rest.partId === partId;
const idFor = (index, field, slot) => `rest:${index}:${field}:${slot}`;

export function writtenMeasureRests(measure, partId, measureIndex) {
  return restFields.flatMap(field => (measure[field] ?? []).flatMap((rest, slot) => {
    if (!partRest(rest, partId) || !Number.isFinite(rest.offset) || !Number.isFinite(rest.duration) ||
        rest.offset < 0 || rest.duration <= EPS || rest.offset + rest.duration > measure.length + EPS) return [];
    return [{ ...rest, id: idFor(measureIndex, field, slot), field, slot, measureIndex, beat: measure.start + rest.offset,
      staff: rest.staff ?? 1, voice: String(rest.voice ?? '1') }];
  }));
}

export function restForId(score, partId, id) {
  const identifier = /^rest:(\d+):(sourceRests|rhythmRests):(\d+)$/.exec(id);
  if (!identifier) return undefined;
  const [, index] = identifier, part = score.parts.find(row => row.id === partId);
  const measure = (part?.measures ?? score.measures)[Number(index)];
  return measure && writtenMeasureRests(measure, partId, Number(index)).find(rest => rest.id === id);
}

export function removePartRests(bar, partId) {
  for (const field of restFields) {
    if (!bar[field]) continue;
    const remaining = bar[field].filter(rest => !partRest(rest, partId));
    if (remaining.length) bar[field] = remaining;
    else delete bar[field];
  }
}

export function transferRestPart(grid, fromId, toId, { share = false } = {}) {
  for (const bar of grid) {
    for (const field of restFields) {
      if (!bar[field]) continue;
      const rows = share ? bar[field].filter(rest => rest.partId === fromId) : bar[field].filter(rest => partRest(rest, fromId));
      const mapped = rows.map(rest => rest.partId ? { ...rest, partId: toId } : rest);
      if (share) bar[field].push(...mapped);
      else if (mapped.length) bar[field] = mapped;
      else delete bar[field];
    }
    if (bar.rhythmDraftParts?.includes(fromId)) {
      bar.rhythmDraftParts = share ? [...bar.rhythmDraftParts, toId] : [toId];
    } else if (!share) delete bar.rhythmDraftParts;
  }
}

export function scaleMeasureRests(bar, { sourceLength, editedLength, strategy }) {
  if (!sourceLength || strategy === 'keep') return;
  const factor = editedLength / sourceLength;
  if (Math.abs(factor - 1) < EPS) return;
  const scale = value => Number((value * factor).toFixed(9));
  for (const field of restFields) {
    if (bar[field]) bar[field] = bar[field].map(rest => ({ ...rest, offset: scale(rest.offset), duration: scale(rest.duration) }));
  }
}
