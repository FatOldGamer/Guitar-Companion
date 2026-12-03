import { layoutForPdfSha, pdfLayoutPart } from './pdf-known-layouts.mjs';

function sameGrid(left, right) {
  return left.length === right.length && left.every((bar, index) => {
    const other = right[index];
    return bar.start === other.start && bar.length === other.length && bar.sourcePage === other.sourcePage;
  });
}

function measureForBeat(measures, beat) {
  let low = 0, high = measures.length;
  while (low + 1 < high) {
    const middle = Math.floor((low + high) / 2);
    if (measures[middle].start <= beat) low = middle;
    else high = middle;
  }
  return low;
}

function compactViolinParts(score) {
  if (score.parts.length < 2) return;
  const { measures } = score;
  if (!score.parts.every(part => (part.staves ?? 1) === 1 && sameGrid(part.measures ?? measures, measures))) return;
  const primary = score.parts.find(part => part.notes.some(note => note.beat < measures[0].length)) ?? score.parts[0];
  const voices = score.parts.map(part => ({ part, grid: part.measures ?? measures }));
  const notesByBeat = Map.groupBy(score.parts.flatMap(part => part.notes.map(note => ({ part, note }))), row => row.note.beat);
  const overlapping = new Set([...notesByBeat].filter(([, rows]) => new Set(rows.map(({ part }) => part.id)).size > 1).map(([beat]) => beat));
  const onset = note => `${note.beat}:${note.midi}:${note.duration}`;
  const notes = new Map(voices.flatMap(({part}) => part.notes).map(note => [onset(note), note]));
  const populated = new Map(voices.map(({ part }) => [part, new Set(part.notes.map(note => measureForBeat(measures, note.beat)))]));
  const review = new Set([...overlapping].map(beat => measureForBeat(measures, beat)));
  primary.measures = measures.map((bar, index) => {
    const present = voices.filter(({ part }) => populated.get(part).has(index));
    const relevant = present.length ? present : voices;
    const original = relevant[0].grid[index];
    const reasons = new Set(relevant.map(({ grid }) => grid[index].reviewReason).filter(Boolean));
    if (review.has(index)) {
      reasons.add('De herkenner gaf op dezelfde tel twee lezingen van deze vioolbalk. Controleer de noten aan de bron.');
    }
    return reasons.size ? { ...original, reviewRequired: true, reviewReason: [...reasons].join(' ') } : original;
  });
  primary.notes = [...notes.values()].sort((a, b) => a.beat - b.beat || a.midi - b.midi);
  for (const key of ['chords', 'graceNotes', 'unpitchedNotes']) {
    const rows = voices.flatMap(({ part }) => part[key] ?? []);
    if (rows.length) primary[key] = rows.sort((a, b) => a.beat - b.beat);
  }
  score.parts = [primary];
  score.warnings.push('De bron toont één vioolbalk per systeem. De door de herkenner gesplitste vioolnoten staan in één partij.');
}

function comparePageCounts(score, part, pages, expected) {
  const reference = new Map(expected.pages.map((page, index) => [page, expected.measureCounts[index]]));
  const grid = part.measures ?? score.measures;
  const found = Map.groupBy(grid, bar => bar.sourcePage);
  if ([...found.keys()].some(page => !pages.includes(page))) return;
  const total = pages.reduce((sum, page) => sum + reference.get(page), 0);
  const differences = pages.filter(page => (found.get(page)?.length ?? 0) !== reference.get(page));
  if (!differences.length) return;
  score.recognition.partial = true;
  score.warnings.unshift(`${grid.length} herkende maten tegenover ${total} gedrukte maten inclusief opmaten. Bekijk de bron per pagina.`);
  const reasons = new Map();
  for (const page of differences) {
    const bars = found.get(page) ?? [];
    const reason = `Bronpagina ${page} bevat ${reference.get(page)} gedrukte maten inclusief opmaten. De herkenner las er ${bars.length}.`;
    if (bars.length) reasons.set(bars[0], reason);
    else score.warnings.push(reason);
  }
  part.measures = grid.map(bar => reasons.has(bar) ? {
    ...bar, reviewRequired: true, reviewReason: [reasons.get(bar), bar.reviewReason].filter(Boolean).join(' '),
  } : bar);
}

function correctViolinNotation(score, part, key) {
  score.key = part.key = key;
  score.mode = part.mode = 'major';
  part.clef = 'G';
  part.clefLine = 2;
  part.measures = (part.measures ?? score.measures).map(bar => {
    const { staffClefs, key: recognizedKey, mode, ...details } = bar;
    const wrongClef = staffClefs?.some(clef => clef.sign !== 'G' || (clef.line ?? 2) !== 2);
    if (!wrongClef && (!recognizedKey || recognizedKey === key)) return details;
    const reason = 'De bron gebruikt een G-sleutel en drie kruisen. Controleer de toonhoogtes na de herkende sleutel of voortekens.';
    return { ...details, reviewRequired: true, reviewReason: [details.reviewReason, reason].filter(Boolean).join(' ') };
  });
  score.warnings.push('De viool staat in A groot met G-sleutel, zoals gedrukt. De toonhoogtes uit herkenning vragen nog broncontrole.');
}

export function applyKnownPdfLayout(score, sourceSha256, sourcePages, { checkMeasures } = {}) {
  const layout = layoutForPdfSha(sourceSha256);
  const printed = pdfLayoutPart(layout, sourcePages);
  if (!printed) return;
  score.title = layout.title;
  score.composer = layout.composer;
  if (printed.id === 'violin' && checkMeasures) compactViolinParts(score);
  if (score.parts.length !== 1) return;
  const [part] = score.parts;
  part.name = printed.name;
  part.instrument = 'other';
  part.program = printed.program;
  if (printed.id === 'violin') correctViolinNotation(score, part, printed.key);
  if (checkMeasures) comparePageCounts(score, part, sourcePages, printed);
}
