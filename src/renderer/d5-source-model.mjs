import { sourceReviewIssues } from '../source-review.mjs';

function documentKind(filename, mime) {
  const suffix = String(filename ?? '')
    .match(/\.(pdf|png|jpe?g|tiff?)$/i)?.[1]
    ?.toLowerCase();
  if (suffix === 'jpg') return 'jpeg';
  if (suffix === 'tif') return 'tiff';
  if (suffix) return suffix;
  return /^image\/(png|jpeg|tiff)$/.exec(mime ?? '')?.[1] ?? (mime === 'application/pdf' ? 'pdf' : null);
}

function groupIssues(issues, checked, measureCount) {
  const grouped = new Map();
  for (const { measure, reason } of issues) {
    if (measure < 0 || measure >= measureCount || checked.has(measure)) continue;
    const reasons = grouped.get(measure) ?? new Set();
    reasons.add(reason);
    grouped.set(measure, reasons);
  }
  return [...grouped]
    .sort(([first], [second]) => first - second)
    .map(([measure, reasons]) => ({ measure, reasons: [...reasons] }));
}

function sourceDocument(source, attached) {
  const filename = attached?.name || source.origin?.filename || '';
  return { filename, kind: documentKind(filename, attached?.mime) };
}

export function sourceWorkspaceSnapshot({ source, score, partId, measure, attached }, checked = new Set()) {
  const part = score.parts.find((candidate) => candidate.id === partId);
  const grid = part?.measures ?? score.measures;
  const selected = Math.max(0, Math.min(grid.length - 1, Number.isInteger(measure) ? measure : 0));
  const recognition = source.recognition;
  const { filename, kind } = sourceDocument(source, attached);
  const flagged = recognition ? sourceReviewIssues(score, partId) : [];
  const issues = groupIssues(flagged, checked, grid.length);
  const confirmed = [...checked].filter((index) => index >= 0 && index < grid.length);
  const verified = recognition?.sourceVerified === true;
  const printedCount = recognition?.printedMeasureCount;
  const measureMismatch =
    Number.isInteger(printedCount) && printedCount > 0 && printedCount !== grid.length
      ? { printed: printedCount, recognized: grid.length }
      : null;
  const needsReview = recognition && (!verified || issues.length > 0) && confirmed.length < grid.length;
  let stage = filename || recognition ? 4 : 1;
  if (needsReview) stage = 3;
  return {
    filename,
    kind,
    recognized: Boolean(recognition),
    verified,
    stage,
    selected,
    grid,
    confirmed,
    issues,
    measureMismatch,
    selectedIssue: issues.find((issue) => issue.measure === selected),
    measureLabel: (index) => grid[index]?.label ?? index + 1,
  };
}

export function originalDocumentIdentity({ source, attached, partId }) {
  const hash = attached?.sha256 ?? source.origin?.sourceSha256 ?? source.recognition?.sourceSha256;
  const { filename, kind } = sourceDocument(source, attached);
  return {
    hash,
    key: JSON.stringify([partId, filename, kind, hash ?? null]),
  };
}
