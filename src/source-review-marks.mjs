const reviewStatuses = new Set(['confirmed', 'later']);
const validIndex = (index) => Number.isInteger(index) && index >= 0 && index < 1500;

export function validSourceReview(value) {
  if (!value || typeof value.key !== 'string' || value.key.length > 2000 || !Array.isArray(value.marks)) return false;
  return (
    value.marks.length <= 1500 &&
    value.marks.every((mark) => mark && validIndex(mark.measure) && reviewStatuses.has(mark.status)) &&
    new Set(value.marks.map((mark) => mark.measure)).size === value.marks.length
  );
}

export function sourceReviewMeasureKey(bar, index) {
  if (!bar || bar.compositionInserted === true || bar.sourceMeasureIndex === null) return null;
  const key = bar.sourceMeasureIndex ?? index;
  return validIndex(key) ? key : null;
}

export function sourceReviewStatuses(grid, record, key) {
  const saved = new Map(
    record?.key === key && validSourceReview(record) ? record.marks.map((mark) => [mark.measure, mark.status]) : [],
  );
  return new Map(
    grid.flatMap((bar, index) => {
      const status = saved.get(sourceReviewMeasureKey(bar, index));
      return status ? [[index, status]] : [];
    }),
  );
}

export function changeSourceReview(grid, record, key, index, status) {
  const measure = sourceReviewMeasureKey(grid[index], index);
  if (measure === null || (status !== null && !reviewStatuses.has(status))) return undefined;
  const marks = record?.key === key && validSourceReview(record) ? record.marks : [];
  if ((marks.find((mark) => mark.measure === measure)?.status ?? null) === status) return undefined;
  const next = marks.filter((mark) => mark.measure !== measure);
  if (status !== null) next.push({ measure, status });
  return { key, marks: next.sort((a, b) => a.measure - b.measure) };
}
