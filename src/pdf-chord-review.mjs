import { parseChord } from './arrangement.mjs';
import { pitchClassName } from './harmony-theory.mjs';
import { validSourceRectangle } from './source-review.mjs';
import amazingGrace from './transcriptions/amazing-grace-printed-chords.json' with { type: 'json' };

const pitchClass = (midi) => ((midi % 12) + 12) % 12;
const attackKey = (beat) => Math.round(beat * 1_000_000);

function notesAtAttacks(notes) {
  const attacks = new Map();
  for (const note of notes) {
    if (note.unpitched || note.playbackMuted || note.tieEnd) continue;
    const key = attackKey(note.beat);
    if (!attacks.has(key)) attacks.set(key, new Map());
    const lanes = attacks.get(key);
    const lane = `${note.staff ?? 1}:${note.voice ?? '1'}`;
    if (!lanes.has(lane)) lanes.set(lane, new Set());
    lanes.get(lane).add(pitchClass(note.midi));
  }
  return attacks;
}

function chordConflict(symbol, lanes) {
  const chord = parseChord(symbol);
  if (!chord || !lanes) return null;
  const allowed = new Set(chord.intervals.map((interval) => pitchClass(chord.root + interval)));
  if (Number.isInteger(chord.bass)) allowed.add(pitchClass(chord.bass));
  for (const pitches of lanes.values()) {
    if (pitches.size < 3 || pitches.size > 6) continue;
    const sounding = [...pitches];
    if (sounding.filter((note) => !allowed.has(note)).length >= 2)
      return sounding.map((note) => pitchClassName(note, { preferFlats: false })).join('–');
  }
  return null;
}

function retainPrintedReturn(mark, bar, part, chords) {
  const position = attackKey(bar.start + mark.offset);
  const recognized = chords.get(position);
  if (
    mark.checkChange &&
    recognized?.symbol === mark.symbol &&
    part.chords.findLast((chord) => attackKey(chord.beat) < position)?.symbol === mark.symbol
  ) {
    recognized.printedSourceChange = true;
  }
}

function reviewReasons(mark, bar, { chords, attacks, numbered }) {
  const { offset, symbol } = mark;
  const position = attackKey(bar.start + offset);
  const conflict = chordConflict(symbol, attacks.get(position));
  const label = numbered ? `Gedrukte maat ${bar.label} heeft ${symbol}` : `De PDF vermeldt ${symbol}`;
  const reasons = [];
  if (mark.checkChange && !chords.has(position)) reasons.push(`${label}. Op deze tel ontbreekt een akkoord in de herkenning.`);
  if (conflict) reasons.push(`${label}. Op deze plek klinkt in de herkenning ${conflict}. Vergelijk het akkoord en de maatindeling met de PDF.`);
  return reasons;
}

export function reviewPrintedChordAttacks(score, part, marks, { numbered = false } = {}) {
  if (
    !marks.length ||
    !part ||
    part.percussion ||
    part.notationTransposition ||
    part.sourceNotation?.transpositions?.some((change) => change.chromatic % 12)
  )
    return;
  const grid = part.measures ?? score.measures;
  const attacks = notesAtAttacks(part.notes);
  const chords = new Map(part.chords.map((chord) => [attackKey(chord.beat), chord]));
  const context = { attacks, chords, numbered };
  const reviewed = new Map();
  for (const mark of marks) {
    const { measureIndex, offset } = mark;
    const bar = grid[measureIndex];
    if (!bar || !Number.isFinite(offset) || offset < 0 || offset >= bar.length) continue;
    retainPrintedReturn(mark, bar, part, chords);
    const additions = reviewReasons(mark, bar, context);
    if (additions.length) reviewed.set(measureIndex, new Set([...(reviewed.get(measureIndex) ?? []), ...additions]));
  }
  if (reviewed.size)
    part.measures = grid.map((bar, index) => {
      if (!reviewed.has(index)) return bar;
      const reason = [bar.reviewReason, ...reviewed.get(index)].filter(Boolean).join(' ');
      return { ...bar, reviewRequired: true, reviewReason: reason.slice(0, 1000) };
    });
}

function reviewKnownEdition(score) {
  const { sourceSha256, sourcePages } = score.recognition;
  if (sourceSha256 !== amazingGrace.sha256 || String(sourcePages) !== String(amazingGrace.pages)) return false;
  const parts = score.parts.filter((part) => part.notes.length && !part.percussion);
  if (parts.length !== 1) return false;
  const [part] = parts,
    grid = part.measures ?? score.measures;
  if (!grid.every((bar, index) => bar.label === String(index + 1))) return false;
  const symbols = amazingGrace.symbols;
  score.recognition.printedMeasureCount = symbols.length;
  if (grid.length !== symbols.length) {
    score.warnings.push(
      `De PDF telt ${symbols.length} gedrukte maten en de herkenning telt ${grid.length}. Lijn de bronmaten uit voordat je de akkoorden vergelijkt.`,
    );
    return true;
  }
  const marks = symbols.map((symbol, measureIndex) => ({
    symbol, measureIndex, offset: 0, checkChange: symbol !== symbols[measureIndex - 1],
  }));
  reviewPrintedChordAttacks(score, part, marks, { numbered: true });
  return true;
}

export function reviewRecognizedPdfChords(score, output) {
  if (score.recognition.sourceVerified || reviewKnownEdition(score) || output.pdfMeasureJoins?.length) return;
  const locations = output.pdfMeasurePositions;
  if (!Array.isArray(locations?.measures) || !Array.isArray(output.pdfChords)) return;
  const part = score.parts.find((part) => part.id === locations.partId);
  const evidence = output.pdfChords.find((entry) => entry?.partId === locations.partId);
  if (!part || !Array.isArray(evidence?.chords)) return;
  const located = new Set(locations.measures.filter((row) => validSourceRectangle(row)).map((row) => row.measureIndex));
  const marks = evidence.chords.filter(
    (row) => row && located.has(row.measureIndex) && !row.estimated && !row.shorthand,
  );
  reviewPrintedChordAttacks(score, part, marks);
}
