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
  const reviewed = new Map();
  for (const { measureIndex, offset, symbol } of marks) {
    const bar = grid[measureIndex];
    if (!bar || !Number.isFinite(offset) || offset < 0 || offset >= bar.length) continue;
    const conflict = chordConflict(symbol, attacks.get(attackKey(bar.start + offset)));
    if (!conflict) continue;
    const label = numbered ? `Gedrukte maat ${bar.label} heeft ${symbol}` : `De PDF vermeldt ${symbol}`;
    const issue = `${label}. Op deze plek klinkt in de herkenning ${conflict}. Vergelijk het akkoord en de maatindeling met de PDF.`;
    const reasons = reviewed.get(measureIndex) ?? new Set();
    reasons.add(issue);
    reviewed.set(measureIndex, reasons);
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
  if (grid.length !== symbols.length)
    score.warnings.push(
      `De PDF telt ${symbols.length} gedrukte maten en de herkenning telt ${grid.length}. Vergelijk de maatindeling op gedrukt maatnummer.`,
    );
  const marks = symbols.map((symbol, measureIndex) => ({ symbol, measureIndex, offset: 0 }));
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
