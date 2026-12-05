import { sourcePageForMeasure, sourceReviewIssues } from '../source-review.mjs';
import { sourceReviewMeasureKey, sourceReviewStatuses } from '../source-review-marks.mjs';
import { MAX_PDF_PAGES } from '../pdf-limits.mjs';
import { usesLibraryTranscription, usesSampledLibraryReview } from '../pdf-known-layouts.mjs';
import { partDisplayNames } from '../workspace-shell.mjs';

function documentKind(filename, mime) {
  const suffix = String(filename ?? '')
    .match(/\.(pdf|png|jpe?g|tiff?)$/i)?.[1]
    ?.toLowerCase();
  if (suffix === 'jpg') return 'jpeg';
  if (suffix === 'tif') return 'tiff';
  if (suffix) return suffix;
  return /^image\/(png|jpeg|tiff)$/.exec(mime ?? '')?.[1] ?? (mime === 'application/pdf' ? 'pdf' : null);
}

function groupIssues(issues, statuses, measureCount) {
  const grouped = new Map();
  for (const [index, status] of statuses) if (status === 'later') grouped.set(index, new Set());
  for (const { measure, reason } of issues) {
    if (measure < 0 || measure >= measureCount || statuses.get(measure) === 'confirmed') continue;
    const reasons = grouped.get(measure) ?? new Set();
    reasons.add(reason);
    grouped.set(measure, reasons);
  }
  return [...grouped]
    .sort(([first], [second]) => first - second)
    .map(([measure, reasons]) => ({ measure, reasons: [...reasons], later: statuses.get(measure) === 'later' }));
}

function sourceDocument(source, attached) {
  const filename = attached?.name || source.origin?.filename || '';
  return { filename, kind: documentKind(filename, attached?.mime) };
}

export function recognizedPdfReview(source, attached) {
  return Boolean(source?.recognition && sourceDocument(source, attached).kind === 'pdf');
}

export function sourceWorkspaceSnapshot(context) {
  const { source, score, partId, measure, attached, review, partName } = context;
  const part = score.parts.find((candidate) => candidate.id === partId);
  const grid = part?.measures ?? score.measures;
  const selected = Math.max(0, Math.min(grid.length - 1, Number.isInteger(measure) ? measure : 0));
  const recognition = source.recognition;
  const { filename, kind } = sourceDocument(source, attached);
  const reviewKey = sourceReviewKey(context);
  const statuses = sourceReviewStatuses(grid, review, reviewKey);
  const flagged = recognition ? sourceReviewIssues(score, partId) : [];
  const issues = groupIssues(flagged, statuses, grid.length);
  const confirmed = [...statuses].flatMap(([index, status]) => (status === 'confirmed' ? [index] : []));
  const sampled = usesSampledLibraryReview(source);
  const verified = recognition?.sourceVerified === true && !sampled;
  const library = usesLibraryTranscription(source);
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
    library,
    sampled,
    stage,
    selected,
    grid,
    reviewKey,
    canMark: sourceReviewMeasureKey(grid[selected], selected) !== null,
    confirmed,
    issues,
    openCount: issues.filter((issue) => !issue.later).length,
    laterCount: issues.filter((issue) => issue.later).length,
    measureMismatch,
    selectedStatus: statuses.get(selected),
    selectedIssue: issues.find((issue) => issue.measure === selected),
    measureLabel: (index) => grid[index]?.label ?? index + 1,
    location(index) {
      const bar = grid[index];
      const page = sourcePageForMeasure({ ...score, origin: source.origin, recognition }, index, MAX_PDF_PAGES, partId);
      const system = page && bar?.sourcePage === page && Number.isInteger(bar?.sourceSystem) ? bar.sourceSystem : null;
      return [
        partName ?? part?.name ?? 'Partij',
        `Maat ${bar?.label ?? index + 1}`,
        ...(system ? [`${library ? 'regel' : 'herkende regel'} ${system}`] : []),
        ...(page ? [`bronpagina ${page}`] : []),
      ].join(' · ');
    },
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

export function sourceReviewKey(context) {
  const { hash } = originalDocumentIdentity(context);
  return JSON.stringify([context.partId, hash ?? sourceDocument(context.source, context.attached).filename]);
}

export function sourcePartReviewCounts({ originalScore, partId, partStates, documents }, current) {
  if (!originalScore || originalScore.parts.length < 2) return [];
  const names = partDisplayNames(originalScore.parts);
  return originalScore.parts.flatMap((part, index) => {
    if (part.id === partId)
      return [{ id: part.id, name: names[index], current: true, open: current.openCount, later: current.laterCount }];
    const source = part.independent ? part : originalScore;
    if (!source.recognition) return [];
    const other = sourceWorkspaceSnapshot({
      score: originalScore,
      source,
      partId: part.id,
      attached: documents?.[part.sourceId],
      review: partStates?.[part.id]?.settings?.sourceReview,
    });
    return [{ id: part.id, name: names[index], open: other.openCount, later: other.laterCount }];
  });
}
